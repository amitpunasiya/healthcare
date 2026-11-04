import { useState, useEffect, useRef, useCallback } from 'react';
import * as Location from 'expo-location';
import {
  connectSocket,
  joinBookingRoom,
  leaveBookingRoom,
  emitLocationUpdate,
  subscribeSocketStatus,
  SocketConnectionStatus,
  getSocket,
} from '../api/socket';
import api from '../api/client';

export interface UseLiveLocationTrackingOptions {
  bookingId: string;
  userRole: 'CUSTOMER' | 'PROVIDER';
  initialStatus: string;
  enabled?: boolean;
}

export const useLiveLocationTracking = ({
  bookingId,
  userRole,
  initialStatus,
  enabled = true,
}: UseLiveLocationTrackingOptions) => {
  const [status, setStatus] = useState<string>(initialStatus);
  const [connectionStatus, setConnectionStatus] = useState<SocketConnectionStatus>('CONNECTING');
  const [permissionDenied, setPermissionDenied] = useState<boolean>(false);

  const [myLocation, setMyLocation] = useState<any>(null);
  const [otherLocation, setOtherLocation] = useState<any>(null);
  const [distanceFormatted, setDistanceFormatted] = useState<string>('Calculating...');
  const [distanceMeters, setDistanceMeters] = useState<number | undefined>(undefined);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date | null>(null);
  const [isStale, setIsStale] = useState<boolean>(false);

  const [contact, setContact] = useState<any>(null);

  const watchSubscriptionRef = useRef<Location.LocationSubscription | null>(null);
  const isTrackingActive = ['ACCEPTED', 'IN_PROGRESS'].includes(status) && enabled;

  // Request location permissions
  const requestPermission = useCallback(async () => {
    try {
      const { status: permStatus } = await Location.requestForegroundPermissionsAsync();
      if (permStatus !== 'granted') {
        setPermissionDenied(true);
        return false;
      }
      setPermissionDenied(false);
      return true;
    } catch (e) {
      console.warn('Location permission request error:', e);
      setPermissionDenied(true);
      return false;
    }
  }, []);

  // Fetch secure contact details (phone, name, carePulseId, photo)
  const fetchContact = useCallback(async () => {
    if (!bookingId || !isTrackingActive) return;
    try {
      const res = await api.get(`/bookings/${bookingId}/contact`);
      if (res.data.success && res.data.contact) {
        setContact(res.data.contact);
      }
    } catch (err: any) {
      // 403 means booking is no longer in accepted state
      console.warn('Failed to fetch contact:', err.response?.data?.message || err.message);
    }
  }, [bookingId, isTrackingActive]);

  // Polling fallback for live location & distance
  const pollLiveLocation = useCallback(async () => {
    if (!bookingId || !isTrackingActive) return;
    try {
      const res = await api.get(`/bookings/${bookingId}/live-location`);
      if (res.data.success) {
        if (res.data.otherLocation) {
          setOtherLocation(res.data.otherLocation);
          setLastUpdatedAt(new Date(res.data.otherLocation.updatedAt || Date.now()));
        }
        if (res.data.distanceFormatted) {
          setDistanceFormatted(res.data.distanceFormatted);
        }
        if (res.data.distanceMeters !== undefined) {
          setDistanceMeters(res.data.distanceMeters);
        }
        if (res.data.isStale !== undefined) {
          setIsStale(res.data.isStale);
        }
      }
    } catch (err: any) {
      // ignore
    }
  }, [bookingId, isTrackingActive]);

  // Handle GPS location update sending
  const sendLocationUpdate = useCallback(
    async (coords: Location.LocationObjectCoords) => {
      if (!bookingId || !isTrackingActive) return;

      const payload = {
        bookingId,
        latitude: coords.latitude,
        longitude: coords.longitude,
        accuracy: coords.accuracy || undefined,
        heading: coords.heading || undefined,
        speed: coords.speed || undefined,
        timestamp: new Date().toISOString(),
      };

      setMyLocation({
        latitude: coords.latitude,
        longitude: coords.longitude,
        updatedAt: new Date(),
      });

      // 1. Send via Socket for instant real-time streaming
      emitLocationUpdate(payload);

      // 2. Also send via HTTP POST for guaranteed database persistence & fallback
      try {
        await api.post(`/bookings/${bookingId}/location`, payload);
      } catch (e) {
        // ignore fallback errors
      }
    },
    [bookingId, isTrackingActive]
  );

  // Setup GPS Location Watching (both Customer and Provider)
  useEffect(() => {
    if (!isTrackingActive) {
      if (watchSubscriptionRef.current) {
        watchSubscriptionRef.current.remove();
        watchSubscriptionRef.current = null;
      }
      return;
    }

    let isMounted = true;

    const startLocationWatch = async () => {
      const granted = await requestPermission();
      if (!granted || !isMounted) return;

      try {
        // Fetch current position once immediately
        const currentLoc = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        if (isMounted) {
          sendLocationUpdate(currentLoc.coords);
        }

        // Start continuous position watching every 4 seconds or 10 meters
        const sub = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.Balanced,
            timeInterval: 4000,
            distanceInterval: 10,
          },
          (loc) => {
            if (isMounted) {
              sendLocationUpdate(loc.coords);
            }
          }
        );

        watchSubscriptionRef.current = sub;
      } catch (err: any) {
        console.warn('Failed to start location watch:', err.message);
      }
    };

    startLocationWatch();

    return () => {
      isMounted = false;
      if (watchSubscriptionRef.current) {
        watchSubscriptionRef.current.remove();
        watchSubscriptionRef.current = null;
      }
    };
  }, [isTrackingActive, requestPermission, sendLocationUpdate]);

  // Setup Socket Connection and Room Listeners
  useEffect(() => {
    if (!bookingId || !isTrackingActive) return;

    const unsubStatus = subscribeSocketStatus(setConnectionStatus);

    let socketObj: any = null;

    connectSocket().then((s) => {
      socketObj = s;
      joinBookingRoom(bookingId, (res) => {
        if (res?.liveTracking) {
          if (res.liveTracking.distanceFormatted) {
            setDistanceFormatted(res.liveTracking.distanceFormatted);
          }
          if (res.liveTracking.distanceMeters) {
            setDistanceMeters(res.liveTracking.distanceMeters);
          }
        }
      });

      // Listen for other participant's location updates
      s.on('location:update', (data: any) => {
        if (data.bookingId === bookingId) {
          setOtherLocation({
            latitude: data.latitude,
            longitude: data.longitude,
            accuracy: data.accuracy,
            heading: data.heading,
            speed: data.speed,
            updatedAt: data.timestamp,
          });
          if (data.distanceFormatted) {
            setDistanceFormatted(data.distanceFormatted);
          }
          if (data.distanceMeters !== undefined) {
            setDistanceMeters(data.distanceMeters);
          }
          setLastUpdatedAt(new Date());
          setIsStale(false);
        }
      });

      // Listen for status events
      s.on('booking:started', (data: any) => {
        if (data.bookingId === bookingId) {
          setStatus('IN_PROGRESS');
        }
      });

      s.on('booking:completed', (data: any) => {
        if (data.bookingId === bookingId) {
          setStatus('PAYMENT_PENDING');
        }
      });

      s.on('booking:cancelled', (data: any) => {
        if (data.bookingId === bookingId) {
          setStatus('CANCELLED');
        }
      });
    });

    // Initial Contact & Location Fetch
    fetchContact();
    pollLiveLocation();

    // Fallback polling every 5 seconds
    const pollInterval = setInterval(() => {
      pollLiveLocation();
    }, 5000);

    return () => {
      unsubStatus();
      clearInterval(pollInterval);
      leaveBookingRoom(bookingId);
      if (socketObj) {
        socketObj.off('location:update');
        socketObj.off('booking:started');
        socketObj.off('booking:completed');
        socketObj.off('booking:cancelled');
      }
    };
  }, [bookingId, isTrackingActive, fetchContact, pollLiveLocation]);

  return {
    status,
    connectionStatus,
    permissionDenied,
    myLocation,
    otherLocation,
    distanceFormatted,
    distanceMeters,
    lastUpdatedAt,
    isStale,
    contact,
    requestPermission,
    refetchContact: fetchContact,
  };
};
