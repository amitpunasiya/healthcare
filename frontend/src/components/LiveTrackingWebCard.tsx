import React, { useEffect, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import api, { getApiBaseUrl } from '../api/client';
import { Badge, Button, Card } from './ui';
import { colors, fontSize, radius, spacing } from '../theme/tokens';
import { Phone, Navigation, Key, ShieldCheck, Star, Radio, Clock, AlertTriangle } from 'lucide-react';
import { getProviderPhotoUrl } from '../utils/photoUtils';

interface LiveTrackingWebCardProps {
  bookingId: string;
  bookingStatus: string;
  serviceOtp?: string;
  destinationAddress?: any;
}

export const LiveTrackingWebCard: React.FC<LiveTrackingWebCardProps> = ({
  bookingId,
  bookingStatus,
  serviceOtp,
  destinationAddress,
}) => {
  const [contact, setContact] = useState<any>(null);
  const [distanceFormatted, setDistanceFormatted] = useState<string>('Connecting...');
  const [providerLocation, setProviderLocation] = useState<any>(null);
  const [isStale, setIsStale] = useState<boolean>(false);
  const [secondsAgo, setSecondsAgo] = useState<number>(0);
  const [socketConnected, setSocketConnected] = useState<boolean>(false);
  const [photoFailed, setPhotoFailed] = useState<boolean>(false);

  const fetchContact = async () => {
    try {
      const res = await api.get(`/bookings/${bookingId}/contact`);
      if (res.data.success && res.data.contact) {
        setContact(res.data.contact);
      }
    } catch {
      // ignore non-critical contact fetch error
    }
  };

  const fetchLocation = async () => {
    try {
      const res = await api.get(`/bookings/${bookingId}/live-location`);
      if (res.data.success) {
        if (res.data.distanceFormatted) {
          setDistanceFormatted(res.data.distanceFormatted);
        }
        if (res.data.otherLocation) {
          setProviderLocation(res.data.otherLocation);
          const ms = Date.now() - new Date(res.data.otherLocation.updatedAt || Date.now()).getTime();
          setSecondsAgo(Math.max(0, Math.floor(ms / 1000)));
        }
        if (res.data.isStale !== undefined) {
          setIsStale(res.data.isStale);
        }
      }
    } catch {
      // ignore polling hiccup
    }
  };

  useEffect(() => {
    fetchContact();
    fetchLocation();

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
        if (data.bookingId === bookingId) {
          if (data.distanceFormatted) {
            setDistanceFormatted(data.distanceFormatted);
          }
          setProviderLocation({
            latitude: data.latitude,
            longitude: data.longitude,
            updatedAt: data.timestamp,
          });
          setSecondsAgo(0);
          setIsStale(false);
        }
      });
    } catch {
      // fallback to polling
    }

    const interval = setInterval(fetchLocation, 5000);

    return () => {
      clearInterval(interval);
      if (socket) {
        socket.emit('leave:booking', { bookingId });
        socket.disconnect();
      }
    };
  }, [bookingId]);

  const openNavigation = () => {
    if (providerLocation?.latitude && providerLocation?.longitude) {
      window.open(
        `https://www.google.com/maps/dir/?api=1&destination=${providerLocation.latitude},${providerLocation.longitude}`,
        '_blank'
      );
      return;
    }
    if (destinationAddress) {
      const q = `${destinationAddress.addressLine1 || ''}, ${destinationAddress.city || 'Indore'}`;
      window.open(`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(q)}`, '_blank');
    }
  };

  const photoUrl = !photoFailed ? getProviderPhotoUrl(contact?.photo) : null;

  return (
    <Card
      padding="md"
      style={{
        marginBottom: spacing[6],
        borderColor: colors.successBorder,
        backgroundColor: colors.successBg,
      }}
    >
      {/* Top Banner */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: spacing[3],
          borderBottom: `1px solid ${colors.successBorder}`,
          paddingBottom: spacing[3],
          marginBottom: spacing[4],
        }}
      >
        <div>
          <h3 style={{ margin: 0, fontSize: fontSize.lg, fontWeight: 800, color: colors.successText }}>
            {bookingStatus === 'IN_PROGRESS' ? 'Specialist In Session' : 'Specialist On The Way'}
          </h3>
          <span style={{ fontSize: fontSize.xs, color: colors.successText, fontWeight: 600 }}>
            {socketConnected ? 'Real-time GPS tracking active' : 'Location polling active'}
          </span>
        </div>

        <Badge variant="success" icon={<Radio size={14} strokeWidth={2} aria-hidden="true" />}>
          {distanceFormatted}
        </Badge>
      </div>

      {/* Provider & Action Details */}
      <div className="vit-grid">
        {/* Specialist Profile */}
        <div style={{ display: 'flex', alignItems: 'center', gap: spacing[3] }}>
          <div
            style={{
              width: '56px',
              height: '56px',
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
                alt={contact?.name || 'Healthcare specialist'}
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                onError={() => setPhotoFailed(true)}
              />
            ) : (
              <ShieldCheck size={28} strokeWidth={2} color={colors.success} aria-hidden="true" />
            )}
          </div>

          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2], flexWrap: 'wrap' }}>
              <h4 style={{ margin: 0, fontSize: fontSize.base, fontWeight: 800, color: colors.text }}>
                {contact?.name || 'Verified Healthcare Specialist'}
              </h4>
              {contact?.rating ? (
                <Badge variant="warning" icon={<Star size={11} strokeWidth={2} aria-hidden="true" />}>
                  {Number(contact.rating).toFixed(1)}
                </Badge>
              ) : null}
            </div>

            <div style={{ fontSize: fontSize.xs, color: colors.successText, fontWeight: 700, marginTop: spacing[1] }}>
              Vitlojas ID: {contact?.carePulseId || 'Verified Partner'}
            </div>

            <div style={{ fontSize: fontSize.xs, color: colors.textMuted }}>
              {contact?.qualification || 'Verified Healthcare Specialist'}
            </div>
          </div>
        </div>

        {/* Actions & Start OTP Box */}
        <div style={{ display: 'flex', gap: spacing[3], flexWrap: 'wrap', alignItems: 'center' }}>
          {contact?.phone ? (
            <a
              href={`tel:${contact.phone}`}
              className="ui-btn ui-btn--primary ui-btn--sm"
              style={{ textDecoration: 'none' }}
            >
              <Phone size={16} strokeWidth={2} aria-hidden="true" />
              <span>Call Specialist</span>
            </a>
          ) : null}

          <Button
            variant="secondary"
            size="sm"
            leftIcon={<Navigation size={16} strokeWidth={2} />}
            onClick={openNavigation}
          >
            Track on Map
          </Button>

          {serviceOtp ? (
            <div
              style={{
                backgroundColor: colors.surface,
                border: `1px dashed ${colors.success}`,
                borderRadius: radius.sm,
                padding: `${spacing[2]} ${spacing[3]}`,
                display: 'inline-flex',
                alignItems: 'center',
                gap: spacing[2],
              }}
            >
              <Key size={16} strokeWidth={2} color={colors.success} aria-hidden="true" />
              <div>
                <span
                  style={{
                    fontSize: fontSize.xs,
                    color: colors.textMuted,
                    display: 'block',
                    textTransform: 'uppercase',
                    fontWeight: 700,
                  }}
                >
                  Start Session OTP
                </span>
                <span style={{ fontSize: fontSize.lg, fontWeight: 800, letterSpacing: '2px', color: colors.successText }}>
                  {serviceOtp}
                </span>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* Footer Timestamp */}
      <div
        style={{
          marginTop: spacing[4],
          paddingTop: spacing[3],
          borderTop: `1px solid ${colors.successBorder}`,
          display: 'flex',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: spacing[2],
          fontSize: fontSize.xs,
          color: colors.textMuted,
        }}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: spacing[1] }}>
          {isStale || secondsAgo > 120 ? (
            <>
              <AlertTriangle size={13} strokeWidth={2} color={colors.warning} aria-hidden="true" />
              Location update paused
            </>
          ) : secondsAgo > 0 ? (
            <>
              <Clock size={13} strokeWidth={2} aria-hidden="true" />
              Last updated {secondsAgo}s ago
            </>
          ) : (
            'Live tracking connected'
          )}
        </span>
        <span>Privacy-protected connection</span>
      </div>
    </Card>
  );
};
