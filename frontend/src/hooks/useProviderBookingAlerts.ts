import { useState, useEffect, useRef, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import { Booking } from '../types';
import { playBookingAlertChime } from '../utils/soundAlert';
import { showBrowserBookingNotification } from '../utils/browserNotification';
import { getApiBaseUrl } from '../api/client';

interface UseProviderBookingAlertsOptions {
  enabled?: boolean;
  onRefreshNeeded?: () => void;
}

export const useProviderBookingAlerts = ({
  enabled = true,
  onRefreshNeeded,
}: UseProviderBookingAlertsOptions = {}) => {
  const [activePopupRequest, setActivePopupRequest] = useState<Booking | null>(null);
  const [popupQueue, setPopupQueue] = useState<Booking[]>([]);

  const notifiedRequestIdsRef = useRef<Set<string>>(new Set());
  const socketRef = useRef<Socket | null>(null);
  const onRefreshNeededRef = useRef(onRefreshNeeded);

  useEffect(() => {
    onRefreshNeededRef.current = onRefreshNeeded;
  }, [onRefreshNeeded]);

  /**
   * Helper: Add a booking to the sequential popup queue and trigger alerts.
   */
  const enqueueBookingRequest = useCallback((request: any) => {
    if (!request || !request._id) return;
    const reqId = request._id.toString();

    // Check if request is already in a terminal/accepted status
    const status = request.status;
    if (status && !['REQUESTED', 'SEARCHING', 'PENDING'].includes(status)) {
      return;
    }

    const alreadyNotified = notifiedRequestIdsRef.current.has(reqId);
    notifiedRequestIdsRef.current.add(reqId);

    // Only play sound and trigger browser notification on the first discovery
    if (!alreadyNotified) {
      playBookingAlertChime();
      showBrowserBookingNotification(request);
    }

    // Add to queue or set as active popup
    setActivePopupRequest((currentActive) => {
      if (!currentActive) {
        return request;
      }
      if (currentActive._id === reqId) {
        return currentActive;
      }
      // If there is already an active popup, add to queue if not present
      setPopupQueue((prevQueue) => {
        if (prevQueue.some((q) => q._id === reqId)) {
          return prevQueue;
        }
        return [...prevQueue, request];
      });
      return currentActive;
    });
  }, []);

  /**
   * Helper: Remove a booking from both active popup and waiting queue (e.g., claimed or cancelled).
   */
  const removeBookingFromAlerts = useCallback((bookingId: string) => {
    if (!bookingId) return;

    setActivePopupRequest((currentActive) => {
      if (currentActive && currentActive._id === bookingId) {
        // Pop next from queue
        setPopupQueue((prevQueue) => {
          const remaining = prevQueue.filter((q) => q._id !== bookingId);
          if (remaining.length > 0) {
            const [nextReq, ...rest] = remaining;
            setActivePopupRequest(nextReq);
            return rest;
          }
          return [];
        });
        return null;
      }
      return currentActive;
    });

    setPopupQueue((prevQueue) => prevQueue.filter((q) => q._id !== bookingId));
  }, []);

  /**
   * Helper: Synchronize queue with freshly loaded bookings from REST API.
   * Clears out any requests that are no longer pending, and discovers new unhandled ones.
   */
  const syncPendingBookings = useCallback((bookingsList: Booking[]) => {
    if (!Array.isArray(bookingsList)) return;

    const currentPending = bookingsList.filter(
      (b) => b.status === 'REQUESTED' || b.status === 'SEARCHING' || b.status === 'PENDING'
    );
    const currentPendingIds = new Set(currentPending.map((b) => b._id));

    // Remove active popup if it is no longer pending in backend state
    setActivePopupRequest((active) => {
      if (active && !currentPendingIds.has(active._id)) {
        return null;
      }
      return active;
    });

    // Remove queue items that are no longer pending
    setPopupQueue((prevQueue) => prevQueue.filter((q) => currentPendingIds.has(q._id)));

    // Discover any unhandled pending bookings
    const unhandled = currentPending.filter((b) => !notifiedRequestIdsRef.current.has(b._id));
    if (unhandled.length > 0) {
      unhandled.forEach((b) => {
        enqueueBookingRequest(b);
      });
    }
  }, [enqueueBookingRequest]);

  /**
   * Dismiss the current active popup and serve the next item in the queue.
   */
  const dismissActiveRequest = useCallback(() => {
    setActivePopupRequest((current) => {
      setPopupQueue((prevQueue) => {
        if (prevQueue.length > 0) {
          const [nextReq, ...remaining] = prevQueue;
          setActivePopupRequest(nextReq);
          return remaining;
        }
        return [];
      });
      return null;
    });
  }, []);

  // Setup Socket.IO connection
  useEffect(() => {
    if (!enabled) return;

    const token = localStorage.getItem('token');
    if (!token) return;

    // Derive base URL for Socket.IO
    const apiBase = getApiBaseUrl();
    const socketUrl = apiBase.replace(/\/api(\/v1)?\/?$/, '');

    const socket: Socket = io(socketUrl, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 2000,
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      console.log('[Socket.IO Provider Alerts] Connected with id:', socket.id);
      // Re-sync with backend on reconnect to restore correct booking state
      if (onRefreshNeededRef.current) {
        onRefreshNeededRef.current();
      }
    });

    // Listen for incoming booking request
    socket.on('booking:new_request', (payload: any) => {
      console.log('[Socket.IO Provider Alerts] Received booking:new_request:', payload);
      enqueueBookingRequest(payload);
      if (onRefreshNeededRef.current) {
        onRefreshNeededRef.current();
      }
    });

    // Listen for booking claimed by another provider
    socket.on('booking:claimed', (data: { bookingId: string }) => {
      console.log('[Socket.IO Provider Alerts] Received booking:claimed:', data);
      if (data?.bookingId) {
        removeBookingFromAlerts(data.bookingId);
      }
      if (onRefreshNeededRef.current) {
        onRefreshNeededRef.current();
      }
    });

    // Listen for booking cancelled
    socket.on('booking:cancelled', (data: { bookingId: string }) => {
      console.log('[Socket.IO Provider Alerts] Received booking:cancelled:', data);
      if (data?.bookingId) {
        removeBookingFromAlerts(data.bookingId);
      }
      if (onRefreshNeededRef.current) {
        onRefreshNeededRef.current();
      }
    });

    socket.on('user:verification_updated', (data: any) => {
      window.dispatchEvent(new CustomEvent('vitlojas:verification-updated', { detail: data }));
      if (onRefreshNeededRef.current) {
        onRefreshNeededRef.current();
      }
    });

    socket.on('disconnect', (reason) => {
      console.log('[Socket.IO Provider Alerts] Disconnected:', reason);
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [enabled, enqueueBookingRequest, removeBookingFromAlerts]);

  return {
    activePopupRequest,
    popupQueue,
    dismissActiveRequest,
    removeBookingFromAlerts,
    syncPendingBookings,
    enqueueBookingRequest,
  };
};
