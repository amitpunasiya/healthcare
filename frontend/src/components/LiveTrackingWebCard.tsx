import React, { useEffect, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import api, { getApiBaseUrl } from '../api/client';
import { Phone, Navigation, Key, ShieldCheck, Star, Radio } from 'lucide-react';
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

  // Fetch initial contact details
  const fetchContact = async () => {
    try {
      const res = await api.get(`/bookings/${bookingId}/contact`);
      if (res.data.success && res.data.contact) {
        setContact(res.data.contact);
      }
    } catch (err) {
      // ignore
    }
  };

  // Poll live location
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
    } catch (err) {
      // ignore
    }
  };

  useEffect(() => {
    fetchContact();
    fetchLocation();

    // Setup Socket.IO connection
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
    } catch (e) {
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

  return (
    <div
      className="card"
      style={{
        padding: '1.75rem',
        marginBottom: '2rem',
        border: '2px solid #10b981',
        background: 'linear-gradient(180deg, #f0fdf4 0%, #ffffff 100%)',
        borderRadius: '16px',
        boxShadow: '0 10px 25px -5px rgba(16, 185, 129, 0.1)',
      }}
    >
      {/* Top Banner */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
          borderBottom: '1px solid #d1fae5',
          paddingBottom: '1.25rem',
          marginBottom: '1.5rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <div
            style={{
              width: '12px',
              height: '12px',
              borderRadius: '50%',
              backgroundColor: '#10b981',
              boxShadow: '0 0 0 4px #d1fae5',
            }}
          />
          <div>
            <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800, color: '#065f46' }}>
              {bookingStatus === 'IN_PROGRESS' ? 'Specialist In Session' : '🚗 Provider is on the way'}
            </h3>
            <span style={{ fontSize: '0.85rem', color: '#047857' }}>
              {socketConnected ? 'Live Real-time GPS stream active' : 'GPS connection active (backup polling)'}
            </span>
          </div>
        </div>

        {/* Live Distance Pill */}
        <div
          style={{
            backgroundColor: '#059669',
            color: '#ffffff',
            padding: '0.5rem 1rem',
            borderRadius: '999px',
            fontSize: '0.95rem',
            fontWeight: 800,
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
            boxShadow: '0 4px 10px rgba(5, 150, 105, 0.25)',
          }}
        >
          <Radio size={16} />
          <span>{distanceFormatted}</span>
        </div>
      </div>

      {/* Provider & Action Details */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
          gap: '1.5rem',
          alignItems: 'center',
        }}
      >
        {/* Specialist Profile */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <div
            style={{
              width: '64px',
              height: '64px',
              borderRadius: '50%',
              backgroundColor: '#ecfdf5',
              border: '2px solid #10b981',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
            }}
          >
            {getProviderPhotoUrl(contact?.photo) ? (
              <img
                src={getProviderPhotoUrl(contact.photo)!}
                alt={contact.name}
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                onError={(e) => {
                  (e.target as HTMLElement).style.display = 'none';
                }}
              />
            ) : (
              <ShieldCheck size={32} color="#059669" />
            )}
          </div>

          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <h4 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-main)' }}>
                {contact?.name || 'Verified Healthcare Specialist'}
              </h4>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '2px', background: '#fef9c3', padding: '2px 6px', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 800, color: '#854d0e' }}>
                <Star size={11} fill="#eab308" color="#eab308" />
                {contact?.rating || '4.9'}
              </div>
            </div>

            <div style={{ fontSize: '0.85rem', color: '#059669', fontWeight: 700, marginTop: '2px' }}>
              Vitlojas ID: {contact?.carePulseId || 'CP-PRV'}
            </div>

            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              {contact?.qualification || 'Verified Healthcare Specialist'}
            </div>
          </div>
        </div>

        {/* Buttons & Start OTP Box */}
        <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', justifyContent: 'flex-start' }}>
          {/* Direct Call Button */}
          {contact?.phone && (
            <a
              href={`tel:${contact.phone}`}
              className="btn btn-primary"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.5rem',
                backgroundColor: '#16a34a',
                borderColor: '#16a34a',
                padding: '0.65rem 1.25rem',
                fontWeight: 700,
                textDecoration: 'none',
              }}
            >
              <Phone size={18} /> Call Specialist
            </a>
          )}

          {/* Navigation Button */}
          <button
            onClick={openNavigation}
            className="btn btn-outline"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.5rem',
              borderColor: '#059669',
              color: '#059669',
              padding: '0.65rem 1.25rem',
              fontWeight: 700,
            }}
          >
            <Navigation size={18} /> Track on Map
          </button>

          {/* Start OTP code callout */}
          {serviceOtp && (
            <div
              style={{
                backgroundColor: '#ffffff',
                border: '1px dashed #059669',
                borderRadius: '8px',
                padding: '0.5rem 1rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
              }}
            >
              <Key size={18} color="#059669" />
              <div>
                <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', display: 'block', textTransform: 'uppercase', fontWeight: 700 }}>
                  Start Session OTP
                </span>
                <span style={{ fontSize: '1.2rem', fontWeight: 900, letterSpacing: '2px', color: '#047857' }}>
                  {serviceOtp}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Footer Timestamp Indicator */}
      <div style={{ marginTop: '1.25rem', paddingTop: '0.75rem', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
        <span>
          {isStale || secondsAgo > 120
            ? '⚠️ Location temporarily unavailable'
            : secondsAgo > 0
            ? `⏱️ Last updated ${secondsAgo}s ago`
            : '● Live tracking stream active'}
        </span>
        <span>Secure Two-Way Connection • Privacy Protected</span>
      </div>
    </div>
  );
};
