import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { io, Socket } from 'socket.io-client';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import api, { getApiBaseUrl } from '../api/client';
import { Badge, Button, Card } from './ui';
import { colors, fontSize, radius, spacing } from '../theme/tokens';
import {
  Phone,
  Navigation,
  Key,
  ShieldCheck,
  Star,
  Radio,
  Clock,
  AlertTriangle,
  RefreshCw,
  ExternalLink,
  MapPin,
} from 'lucide-react';
import { getProviderPhotoUrl } from '../utils/photoUtils';

interface LiveTrackingWebCardProps {
  bookingId: string;
  bookingStatus: string;
  serviceOtp?: string;
  destinationAddress?: any;
  providerProfilePath?: string | null;
  assignedProfessional?: any;
}

const createHomePinIcon = () =>
  L.divIcon({
    className: 'vit-home-pin',
    html: `<div style="width:28px;height:28px;background:#b91c1c;border:3px solid #fff;border-radius:50% 50% 50% 0;transform:rotate(-45deg);box-shadow:0 2px 6px rgba(15,23,42,.3);display:flex;align-items:center;justify-content:center;"><div style="width:8px;height:8px;background:#fff;border-radius:50%;transform:rotate(45deg);"></div></div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 28],
  });

const createProviderPinIcon = () =>
  L.divIcon({
    className: 'vit-provider-pin',
    html: `<div style="position:relative;width:30px;height:30px;display:flex;align-items:center;justify-content:center;"><div style="width:28px;height:28px;background:#15803d;border:3px solid #fff;border-radius:50% 50% 50% 0;transform:rotate(-45deg);box-shadow:0 2px 8px rgba(21,128,61,.45);display:flex;align-items:center;justify-content:center;"><div style="width:9px;height:9px;background:#fff;border-radius:50%;transform:rotate(45deg);"></div></div></div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 30],
  });

function getDestinationCoords(addr: any): { lat: number; lng: number } | null {
  if (!addr) return null;
  const lat = Number(addr.latitude ?? addr.lat ?? addr.location?.coordinates?.[1]);
  const lng = Number(addr.longitude ?? addr.lng ?? addr.location?.coordinates?.[0]);
  if (Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180 && (lat !== 0 || lng !== 0)) {
    return { lat, lng };
  }
  return null;
}

function estimateEtaMinutes(distanceMeters?: number | null): number | null {
  if (distanceMeters == null || !Number.isFinite(distanceMeters) || distanceMeters <= 0) return null;
  // ~20 km/h urban average speed
  return Math.max(1, Math.round((distanceMeters / 1000 / 20) * 60));
}

export const LiveTrackingWebCard: React.FC<LiveTrackingWebCardProps> = ({
  bookingId,
  bookingStatus,
  serviceOtp,
  destinationAddress,
  providerProfilePath,
  assignedProfessional,
}) => {
  const [contact, setContact] = useState<any>(null);
  const [distanceLabel, setDistanceLabel] = useState<string>('');
  const [distanceMeters, setDistanceMeters] = useState<number | null>(null);
  const [providerLocation, setProviderLocation] = useState<{
    latitude: number;
    longitude: number;
    recordedAt: string;
  } | null>(null);
  const [secondsAgo, setSecondsAgo] = useState<number>(0);
  const [socketConnected, setSocketConnected] = useState<boolean>(false);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [photoFailed, setPhotoFailed] = useState<boolean>(false);
  const [lastError, setLastError] = useState<string | null>(null);

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  const destCoords = useMemo(() => getDestinationCoords(destinationAddress), [destinationAddress]);

  const fetchContact = useCallback(async () => {
    try {
      const res = await api.get(`/bookings/${bookingId}/contact`);
      if (res.data?.success && res.data.contact) {
        const providerContact = res.data.contact.provider || res.data.contact;
        setContact(providerContact);
      }
    } catch {
      // non-critical contact fetch error
    }
  }, [bookingId]);

  const fetchLocation = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    try {
      const res = await api.get(`/bookings/${bookingId}/live-location`);
      setLastError(null);
      if (res.data?.success) {
        const loc = res.data.location || res.data.otherLocation || null;
        if (loc && Number.isFinite(Number(loc.latitude)) && Number.isFinite(Number(loc.longitude))) {
          const ts = loc.recordedAt || loc.updatedAt || new Date().toISOString();
          setProviderLocation({
            latitude: Number(loc.latitude),
            longitude: Number(loc.longitude),
            recordedAt: ts,
          });
          setDistanceMeters(loc.distanceMeters != null ? Number(loc.distanceMeters) : null);
          setDistanceLabel(loc.distanceLabel || res.data.distanceFormatted || '');
          const ms = Date.now() - new Date(ts).getTime();
          setSecondsAgo(Math.max(0, Math.floor(ms / 1000)));
        } else {
          setProviderLocation(null);
          setDistanceLabel('');
          setDistanceMeters(null);
        }
      }
    } catch {
      setLastError('Unable to refresh live location right now.');
    } finally {
      if (manual) setRefreshing(false);
    }
  }, [bookingId]);

  useEffect(() => {
    void fetchContact();
    void fetchLocation();

    const token = localStorage.getItem('token');
    const socketUrl = getApiBaseUrl().replace(/\/api(\/v1)?\/?$/, '');
    let socket: Socket | null = null;

    try {
      socket = io(socketUrl, {
        auth: { token: token || '' },
        transports: ['websocket', 'polling'],
      });

      socket.on('connect', () => {
        setSocketConnected(true);
        socket?.emit('join:booking', { bookingId });
      });

      socket.on('disconnect', () => {
        setSocketConnected(false);
      });

      socket.on('location:update', (data: any) => {
        if (data.bookingId === bookingId && Number.isFinite(Number(data.latitude)) && Number.isFinite(Number(data.longitude))) {
          setProviderLocation({
            latitude: Number(data.latitude),
            longitude: Number(data.longitude),
            recordedAt: data.recordedAt || data.timestamp || new Date().toISOString(),
          });
          if (data.distanceLabel || data.distanceFormatted) {
            setDistanceLabel(data.distanceLabel || data.distanceFormatted);
          }
          if (data.distanceMeters != null) {
            setDistanceMeters(Number(data.distanceMeters));
          }
          setSecondsAgo(0);
          setLastError(null);
        }
      });
    } catch {
      // fallback to polling
    }

    const pollInterval = setInterval(() => void fetchLocation(), 5000);
    const tickInterval = setInterval(() => {
      setSecondsAgo((prev) => (providerLocation ? prev + 1 : 0));
    }, 1000);

    return () => {
      clearInterval(pollInterval);
      clearInterval(tickInterval);
      if (socket) {
        socket.emit('leave:booking', { bookingId });
        socket.disconnect();
      }
    };
  }, [bookingId, fetchContact, fetchLocation]);

  // Keep secondsAgo synced cleanly when recordedAt changes
  useEffect(() => {
    if (!providerLocation?.recordedAt) return;
    const ms = Date.now() - new Date(providerLocation.recordedAt).getTime();
    setSecondsAgo(Math.max(0, Math.floor(ms / 1000)));
  }, [providerLocation?.recordedAt]);

  // Initialize & update Leaflet live map
  useEffect(() => {
    if (!mapContainerRef.current) return;
    const defaultCenter: [number, number] = destCoords
      ? [destCoords.lat, destCoords.lng]
      : providerLocation
      ? [providerLocation.latitude, providerLocation.longitude]
      : [22.7196, 75.8577]; // Indore fallback

    if (!mapInstanceRef.current) {
      const map = L.map(mapContainerRef.current, {
        center: defaultCenter,
        zoom: 14,
        zoomControl: true,
        scrollWheelZoom: false,
      });

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap',
      }).addTo(map);

      layerGroupRef.current = L.layerGroup().addTo(map);
      mapInstanceRef.current = map;
      setTimeout(() => map.invalidateSize(), 150);
    }

    const map = mapInstanceRef.current;
    const group = layerGroupRef.current!;
    group.clearLayers();

    const destLabel = destinationAddress?.addressLine1
      ? `${destinationAddress.addressLine1}${destinationAddress.city ? `, ${destinationAddress.city}` : ''}`
      : 'Visit Address';

    if (destCoords) {
      L.marker([destCoords.lat, destCoords.lng], { icon: createHomePinIcon() })
        .bindPopup(`<strong>Your Home</strong><br/>${destLabel}`)
        .addTo(group);
    }

    if (providerLocation) {
      const pMarker = L.marker([providerLocation.latitude, providerLocation.longitude], {
        icon: createProviderPinIcon(),
      })
        .bindPopup(`<strong>${contact?.name || assignedProfessional?.fullName || assignedProfessional?.name || 'Provider'}</strong><br/>Live location`)
        .addTo(group);

      if (destCoords) {
        L.polyline(
          [
            [providerLocation.latitude, providerLocation.longitude],
            [destCoords.lat, destCoords.lng],
          ],
          { color: '#0369a1', weight: 3, dashArray: '6, 8', opacity: 0.85 }
        ).addTo(group);

        const bounds = L.latLngBounds(
          [providerLocation.latitude, providerLocation.longitude],
          [destCoords.lat, destCoords.lng]
        );
        map.fitBounds(bounds, { padding: [36, 36], maxZoom: 16 });
      } else {
        map.setView([providerLocation.latitude, providerLocation.longitude], 15);
        pMarker.openPopup();
      }
    } else if (destCoords) {
      map.setView([destCoords.lat, destCoords.lng], 15);
    }
  }, [destCoords, providerLocation, destinationAddress, contact?.name, assignedProfessional]);

  useEffect(() => {
    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        layerGroupRef.current = null;
      }
    };
  }, []);

  const openGoogleMaps = () => {
    if (providerLocation) {
      const origin = `${providerLocation.latitude},${providerLocation.longitude}`;
      const dest = destCoords ? `&destination=${destCoords.lat},${destCoords.lng}` : `&destination=${origin}`;
      window.open(`https://www.google.com/maps/dir/?api=1&origin=${origin}${dest}`, '_blank', 'noopener,noreferrer');
      return;
    }
    if (destCoords) {
      window.open(`https://www.google.com/maps/search/?api=1&query=${destCoords.lat},${destCoords.lng}`, '_blank', 'noopener,noreferrer');
      return;
    }
    if (destinationAddress?.addressLine1) {
      const q = `${destinationAddress.addressLine1}, ${destinationAddress.city || 'Indore'}`;
      window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`, '_blank', 'noopener,noreferrer');
    }
  };

  const displayName = contact?.name || assignedProfessional?.fullName || assignedProfessional?.name || 'Verified Healthcare Specialist';
  const displayQual = contact?.qualification || assignedProfessional?.qualification || 'Verified Healthcare Specialist';
  const displayPhone = contact?.phone || assignedProfessional?.phone || '';
  const displayRating = contact?.rating ?? assignedProfessional?.rating ?? null;
  const displayId = contact?.carePulseId || assignedProfessional?.carePulseId || null;
  const photoUrl = !photoFailed ? getProviderPhotoUrl(contact?.photoUrl || assignedProfessional?.photo || assignedProfessional?.photoUrl) : null;
  const etaMins = estimateEtaMinutes(distanceMeters);
  const isStale = providerLocation ? secondsAgo > 120 : false;
  const profileLink =
    providerProfilePath ||
    (contact?.id || assignedProfessional?.professionalId || assignedProfessional?.userId
      ? `/providers/${contact?.id || assignedProfessional?.professionalId || assignedProfessional?.userId}`
      : null);

  return (
    <Card
      padding="sm"
      style={{
        marginBottom: spacing[3],
        borderColor: colors.successBorder,
        backgroundColor: colors.successBg,
      }}
    >
      {/* Compact Header Strip */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: spacing[2],
          marginBottom: spacing[2],
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2], minWidth: 0 }}>
          <Radio size={16} strokeWidth={2.5} color={colors.success} aria-hidden="true" />
          <div>
            <h3 style={{ margin: 0, fontSize: fontSize.sm, fontWeight: 800, color: colors.successText }}>
              {bookingStatus === 'IN_PROGRESS'
                ? 'Specialist In Session — Live View'
                : bookingStatus === 'ON_THE_WAY'
                ? 'Specialist On The Way — Live Tracking'
                : 'Live Tracking Map'}
            </h3>
            <span style={{ fontSize: '11px', color: colors.successText, fontWeight: 600 }}>
              {providerLocation
                ? `${socketConnected ? 'Live GPS' : 'Polling'}${etaMins ? ` · ETA ~${etaMins} min` : ''}`
                : 'Waiting for provider GPS signal'}
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: spacing[1], flexWrap: 'wrap' }}>
          {distanceLabel ? (
            <Badge variant="success">{distanceLabel} away</Badge>
          ) : null}
          <Button
            type="button"
            variant="secondary"
            size="sm"
            loading={refreshing}
            leftIcon={<RefreshCw size={13} strokeWidth={2} />}
            onClick={() => void fetchLocation(true)}
            aria-label="Refresh provider location"
          >
            Refresh
          </Button>
        </div>
      </div>

      {/* Embedded Interactive Leaflet Map */}
      <div
        style={{
          position: 'relative',
          width: '100%',
          height: '220px',
          borderRadius: radius.sm,
          overflow: 'hidden',
          border: `1px solid ${colors.successBorder}`,
          backgroundColor: colors.surfaceSubtle,
          marginBottom: spacing[2],
        }}
      >
        <div ref={mapContainerRef} style={{ width: '100%', height: '100%' }} />

        {!providerLocation ? (
          <div
            style={{
              position: 'absolute',
              top: spacing[2],
              left: spacing[2],
              right: spacing[2],
              zIndex: 900,
              backgroundColor: 'rgba(255, 255, 255, 0.94)',
              border: `1px solid ${colors.borderStrong}`,
              borderRadius: radius.sm,
              padding: `6px ${spacing[2]}`,
              fontSize: '11px',
              fontWeight: 600,
              color: colors.textSecondary,
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <MapPin size={13} color={colors.primary} aria-hidden="true" style={{ flexShrink: 0 }} />
            <span>
              {destCoords
                ? 'Showing your home location. Provider live pin appears once GPS sharing starts.'
                : 'Provider live pin will appear as soon as location sharing begins.'}
            </span>
          </div>
        ) : null}

        {/* Map Legend */}
        <div
          style={{
            position: 'absolute',
            bottom: spacing[2],
            right: spacing[2],
            backgroundColor: 'rgba(15, 23, 42, 0.88)',
            color: colors.textInverse,
            padding: '3px 8px',
            borderRadius: radius.xs,
            fontSize: '11px',
            fontWeight: 700,
            zIndex: 900,
            display: 'flex',
            alignItems: 'center',
            gap: spacing[2],
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <span style={{ width: '7px', height: '7px', borderRadius: '50%', backgroundColor: '#ef4444' }} />
            Home
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <span style={{ width: '7px', height: '7px', borderRadius: '50%', backgroundColor: '#22c55e' }} />
            Provider
          </span>
        </div>
      </div>

      {/* Provider Row + Actions + OTP */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: spacing[2],
          paddingTop: spacing[1],
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2], minWidth: 0 }}>
          <div
            style={{
              width: '40px',
              height: '40px',
              borderRadius: radius.full,
              backgroundColor: colors.surface,
              border: `2px solid ${colors.success}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
              flexShrink: 0,
            }}
          >
            {photoUrl ? (
              <img
                src={photoUrl}
                alt={displayName}
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                onError={() => setPhotoFailed(true)}
              />
            ) : (
              <ShieldCheck size={20} strokeWidth={2} color={colors.success} aria-hidden="true" />
            )}
          </div>

          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
              <strong style={{ fontSize: fontSize.sm, color: colors.text }}>{displayName}</strong>
              {displayRating && Number(displayRating) > 0 ? (
                <Badge variant="warning" icon={<Star size={10} strokeWidth={2} aria-hidden="true" />}>
                  {Number(displayRating).toFixed(1)}
                </Badge>
              ) : null}
            </div>
            <div style={{ fontSize: '11px', color: colors.textMuted, fontWeight: 600 }}>
              {displayQual}
              {displayId ? ` · ${displayId}` : ''}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: spacing[2], flexWrap: 'wrap', alignItems: 'center' }}>
          {displayPhone ? (
            <a
              href={`tel:${displayPhone}`}
              className="ui-btn ui-btn--primary ui-btn--sm"
              style={{ textDecoration: 'none' }}
            >
              <Phone size={14} strokeWidth={2} aria-hidden="true" />
              <span>Call</span>
            </a>
          ) : null}

          <Button
            type="button"
            variant="secondary"
            size="sm"
            leftIcon={<Navigation size={14} strokeWidth={2} />}
            onClick={openGoogleMaps}
          >
            Google Maps
          </Button>

          {profileLink ? (
            <Link to={profileLink} style={{ textDecoration: 'none' }}>
              <Button type="button" variant="secondary" size="sm" rightIcon={<ExternalLink size={13} aria-hidden="true" />}>
                Full Profile
              </Button>
            </Link>
          ) : null}

          {serviceOtp ? (
            <div
              style={{
                backgroundColor: colors.surface,
                border: `1px dashed ${colors.success}`,
                borderRadius: radius.xs,
                padding: `3px ${spacing[2]}`,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <Key size={14} strokeWidth={2} color={colors.success} aria-hidden="true" />
              <div>
                <span style={{ fontSize: '10px', color: colors.textMuted, display: 'block', textTransform: 'uppercase', fontWeight: 700, lineHeight: 1 }}>
                  Start OTP
                </span>
                <span style={{ fontSize: fontSize.sm, fontWeight: 800, letterSpacing: '1.5px', color: colors.successText, lineHeight: 1.2 }}>
                  {serviceOtp}
                </span>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* Compact Footer Status Line */}
      <div
        style={{
          marginTop: spacing[2],
          paddingTop: spacing[1],
          borderTop: `1px solid ${colors.successBorder}`,
          display: 'flex',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: spacing[2],
          fontSize: '11px',
          color: colors.textMuted,
        }}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
          {lastError ? (
            <>
              <AlertTriangle size={12} color={colors.danger} aria-hidden="true" />
              {lastError}
            </>
          ) : !providerLocation ? (
            <>
              <Clock size={12} aria-hidden="true" />
              Updates automatically every 5s
            </>
          ) : isStale ? (
            <>
              <AlertTriangle size={12} color={colors.warning} aria-hidden="true" />
              Location update paused ({secondsAgo}s ago)
            </>
          ) : (
            <>
              <Clock size={12} aria-hidden="true" />
              Updated {secondsAgo <= 2 ? 'just now' : `${secondsAgo}s ago`}
            </>
          )}
        </span>
        <span>Privacy-protected connection</span>
      </div>
    </Card>
  );
};
