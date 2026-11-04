import React, { useEffect, useState, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Booking } from '../types';
import { StatusBadge } from '../components/StatusBadge';
import { buildReadableAddress, calculateHaversineDistance } from '../utils/location';
import { ProviderDestinationMap } from '../components/ProviderDestinationMap';
import { NewBookingRequestPopup } from '../components/provider/NewBookingRequestPopup';
import { useProviderBookingAlerts } from '../hooks/useProviderBookingAlerts';
import {
  CheckCircle,
  AlertTriangle,
  ShieldCheck,
  Clock,
  Calendar,
  MapPin,
  Navigation,
  Compass,
  Eye,
  RefreshCw,
  X,
  Key,
  CheckCheck,
  List,
  CreditCard,
  Bell,
  Phone,
} from 'lucide-react';

export const ProviderDashboard: React.FC = () => {
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);

  // Provider Location State
  const [providerCoords, setProviderCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [locLoading, setLocLoading] = useState(false);

  // Detail Modal State
  const [selectedBookingModal, setSelectedBookingModal] = useState<Booking | null>(null);

  // Start Service OTP Modal State
  const [startingBookingId, setStartingBookingId] = useState<string | null>(null);
  const [otpInput, setOtpInput] = useState<string>('');
  const [otpError, setOtpError] = useState<string>('');

  // Analytics / Settlement State
  const [analyticsData, setAnalyticsData] = useState<any>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);

  // Pay Platform Fee Modal State
  const [showPayPlatformModal, setShowPayPlatformModal] = useState(false);
  const [payTxnRef, setPayTxnRef] = useState('');
  const [payProcessing, setPayProcessing] = useState(false);

  // Ready to Work Availability State (persisted in backend database)
  const [isAvailable, setIsAvailable] = useState<boolean>(true);
  const [availabilityLoading, setAvailabilityLoading] = useState<boolean>(false);
  const [availabilityAdvisory, setAvailabilityAdvisory] = useState<string>('');

  const [newRequestNotification, setNewRequestNotification] = useState<Booking | null>(null);
  const prevPendingCountRef = useRef<number>(0);
  const requestsSectionRef = useRef<HTMLDivElement>(null);

  const [countdownStr, setCountdownStr] = useState<string>('');

  // 24-Hour Settlement Deadline Live Countdown Ticker
  useEffect(() => {
    const updateCountdown = () => {
      const deadlineVal = analyticsData?.summary?.earliestDeadline || analyticsData?.earliestDeadline;
      if (!deadlineVal) {
        setCountdownStr('');
        return;
      }
      const deadline = new Date(deadlineVal).getTime();
      const now = Date.now();
      const diff = Math.floor((deadline - now) / 1000);
      if (diff <= 0) {
        setCountdownStr('Overdue');
      } else {
        const h = Math.floor(diff / 3600);
        const m = Math.floor((diff % 3600) / 60);
        const s = diff % 60;
        setCountdownStr(`${h}h ${m}m ${s}s left`);
      }
    };

    updateCountdown();
    const timer = setInterval(updateCountdown, 1000);
    return () => clearInterval(timer);
  }, [analyticsData?.summary?.earliestDeadline, analyticsData?.earliestDeadline]);

  // Real-Time Socket Provider Booking Alerts Hook
  const {
    activePopupRequest,
    popupQueue,
    dismissActiveRequest,
    removeBookingFromAlerts,
    syncPendingBookings,
  } = useProviderBookingAlerts({
    enabled: Boolean(user && (user.role === 'PROVIDER' || user.role === 'ADMIN')),
    onRefreshNeeded: () => {
      fetchBookings();
      fetchAnalytics();
    },
  });

  // Load persisted provider availability from backend database
  useEffect(() => {
    const fetchAvailability = async () => {
      try {
        const res = await api.get('/provider/availability');
        if (res.data?.success && res.data.isAvailable !== undefined) {
          setIsAvailable(Boolean(res.data.isAvailable));
        }
      } catch (err) {
        console.warn('Failed to load provider availability from backend:', err);
      }
    };
    if (user && (user.role === 'PROVIDER' || user.role === 'ADMIN')) {
      fetchAvailability();
    }
  }, [user]);

  // Persist Ready to Work toggle update in database
  const handleToggleAvailability = async (newVal: boolean) => {
    setAvailabilityLoading(true);
    const prevVal = isAvailable;
    setIsAvailable(newVal);
    try {
      const res = await api.patch('/provider/availability', { isAvailable: newVal });
      if (res.data?.success) {
        const confirmedVal = res.data.isAvailable !== undefined ? Boolean(res.data.isAvailable) : newVal;
        setIsAvailable(confirmedVal);
        const msg = res.data.message || (confirmedVal ? 'Ready to Work is ON — You can receive nearby requests' : 'Ready to Work is OFF — Booking requests paused');
        setAvailabilityAdvisory(msg);
        setTimeout(() => setAvailabilityAdvisory(''), 4500);
        fetchBookings();
      } else {
        throw new Error(res.data?.message || 'Failed to update availability');
      }
    } catch (err: any) {
      setIsAvailable(prevVal);
      alert(err.response?.data?.message || 'Unable to update availability. Please try again.');
    } finally {
      setAvailabilityLoading(false);
    }
  };

  const handleVerifySelf = async () => {
    try {
      const res = await api.post('/auth/verify-self');
      if (res.data.success) {
        if (refreshUser) await refreshUser();
        fetchBookings();
        fetchAnalytics();
        alert('Account verified successfully! You can now accept patient requests.');
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Auto-verification failed');
    }
  };

  const fetchBookings = async () => {
    try {
      const res = await api.get('/bookings/provider');
      if (res.data.success) {
        const fetchedBookings: Booking[] = res.data.bookings || [];
        setBookings(fetchedBookings);
        syncPendingBookings(fetchedBookings);

        // Check for new incoming request to trigger app alert popup
        const currentPending = fetchedBookings.filter(
          (b) => b.status === 'REQUESTED' || b.status === 'SEARCHING' || b.status === 'PENDING'
        );
        if (currentPending.length > prevPendingCountRef.current && currentPending.length > 0) {
          setNewRequestNotification(currentPending[0]);
        }
        prevPendingCountRef.current = currentPending.length;
      }
    } catch (err) {
      console.error('Failed to load bookings', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchAnalytics = async () => {
    setAnalyticsLoading(true);
    try {
      const res = await api.get('/bookings/provider/analytics', { params: { range: 'today' } });
      if (res.data.success) {
        setAnalyticsData(res.data);
      }
    } catch (err) {
      console.error('Failed to load provider analytics', err);
    } finally {
      setAnalyticsLoading(false);
    }
  };

  useEffect(() => {
    if (!user || (user.role !== 'PROVIDER' && user.role !== 'ADMIN')) return;
    fetchBookings();
    fetchAnalytics();
    const interval = setInterval(() => {
      fetchBookings();
      fetchAnalytics();
    }, 12000);
    return () => clearInterval(interval);
  }, [user]);

  const handlePayPlatformFeeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPayProcessing(true);
    try {
      const res = await api.post('/settlements/pay-platform-fee', {
        txnReference: payTxnRef.trim() || `PAY-PLATFORM-${Date.now()}`,
      });

      if (res.data.success) {
        alert(res.data.message || `Platform fee payment of ₹${res.data.totalAmountPaid} processed successfully! Platform due cleared.`);
        setShowPayPlatformModal(false);
        setPayTxnRef('');
        fetchAnalytics();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to process platform fee payment');
    } finally {
      setPayProcessing(false);
    }
  };

  const handleGetProviderLocation = () => {
    if (!navigator.geolocation) {
      alert('Geolocation is not supported by your browser.');
      return;
    }
    setLocLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setProviderCoords({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        });
        setLocLoading(false);
      },
      () => {
        setLocLoading(false);
        alert('Could not retrieve current location. Please grant location permissions.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleAcceptRequest = async (bookingId: string) => {
    if (user?.verificationStatus !== 'VERIFIED') {
      alert('Your account is currently PENDING VERIFICATION. Account verification must be approved before accepting patient booking requests.');
      throw new Error('Account pending verification');
    }
    setProcessingId(bookingId);
    try {
      const res = await api.patch(`/bookings/${bookingId}/accept`);
      if (res.data.success) {
        removeBookingFromAlerts(bookingId);
        setNewRequestNotification(null);
        await Promise.all([fetchBookings(), fetchAnalytics()]);
        if (selectedBookingModal && selectedBookingModal._id === bookingId) {
          setSelectedBookingModal(res.data.booking);
        }
        return res.data.booking;
      }
    } catch (err: any) {
      removeBookingFromAlerts(bookingId);
      await fetchBookings();
      await fetchAnalytics();
      throw err;
    } finally {
      setProcessingId(null);
    }
  };

  const handleRejectRequest = async (bookingId: string) => {
    setProcessingId(bookingId);
    try {
      const res = await api.patch(`/bookings/${bookingId}/reject`, {
        rejectionReason: 'Provider declined request',
      });
      if (res.data.success) {
        removeBookingFromAlerts(bookingId);
        setNewRequestNotification(null);
        await Promise.all([fetchBookings(), fetchAnalytics()]);
        if (selectedBookingModal && selectedBookingModal._id === bookingId) {
          setSelectedBookingModal(null);
        }
        return res.data;
      }
    } catch (err: any) {
      removeBookingFromAlerts(bookingId);
      await fetchBookings();
      await fetchAnalytics();
      throw err;
    } finally {
      setProcessingId(null);
    }
  };

  const handleStartServiceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!startingBookingId) return;
    setOtpError('');

    if (!/^\d{4}$/.test(otpInput.trim())) {
      setOtpError('Please enter a valid 4-digit numeric OTP.');
      return;
    }

    setProcessingId(startingBookingId);
    try {
      const res = await api.patch(`/bookings/${startingBookingId}/start`, {
        otp: otpInput.trim(),
      });
      if (res.data.success) {
        setStartingBookingId(null);
        setOtpInput('');
        fetchBookings();
        fetchAnalytics();
        if (selectedBookingModal && selectedBookingModal._id === startingBookingId) {
          setSelectedBookingModal(res.data.booking);
        }
      }
    } catch (err: any) {
      setOtpError(err.response?.data?.message || 'Invalid OTP. Please check the 4-digit OTP provided by the patient.');
    } finally {
      setProcessingId(null);
    }
  };

  const handleCompleteService = async (id: string) => {
    if (!window.confirm('Are you sure you have finished all requested healthcare work for this session?')) return;
    setProcessingId(id);
    try {
      const res = await api.patch(`/bookings/${id}/complete`);
      if (res.data.success) {
        fetchBookings();
        fetchAnalytics();
        if (selectedBookingModal && selectedBookingModal._id === id) {
          setSelectedBookingModal(res.data.booking);
        }
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to complete service session.');
    } finally {
      setProcessingId(null);
    }
  };

  const openNavigation = (lat?: number, lng?: number, addressStr?: string) => {
    if (lat && lng) {
      window.open(`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`, '_blank');
    } else if (addressStr) {
      window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addressStr)}`, '_blank');
    } else {
      alert('Destination coordinates unavailable.');
    }
  };

  const summary = analyticsData?.summary || {};

  // Active / Operational requests only (exclude completed or cancelled)
  const activeBookings = bookings.filter((b) =>
    ['REQUESTED', 'SEARCHING', 'PENDING', 'ACCEPTED', 'IN_PROGRESS'].includes(b.status)
  );
  const pendingRequests = bookings.filter((b) =>
    ['REQUESTED', 'SEARCHING', 'PENDING'].includes(b.status)
  );

  return (
    <div className="container" style={{ padding: '1rem 1rem 5rem', maxWidth: '860px', margin: '0 auto' }}>
      {/* ==================================================
          1. PROVIDER DASHBOARD TOP BAR
          Provider Name, PARTNER badge, Online Status, Verified Professional,
          GPS, Refresh, Bookings Shortcut.
          (Duplicate small avatar/hamburger control removed)
          ================================================== */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '0.75rem',
          marginBottom: '1rem',
          paddingBottom: '0.85rem',
          borderBottom: '1px solid #e2e8f0',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <h1
              style={{
                fontSize: '1.3rem',
                fontWeight: 900,
                color: '#0f172a',
                letterSpacing: '-0.02em',
                margin: 0,
                lineHeight: 1.2,
              }}
            >
              {user?.fullName || 'Healthcare Provider'}
            </h1>
            <span
              style={{
                fontSize: '0.65rem',
                fontWeight: 800,
                backgroundColor: '#e0f2fe',
                color: '#0369a1',
                padding: '0.15rem 0.5rem',
                borderRadius: '999px',
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
              }}
            >
              PARTNER
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', marginTop: '0.35rem', flexWrap: 'wrap' }}>
            {/* Online / Ready to work status pill */}
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                backgroundColor: isAvailable ? '#f0fdf4' : '#f1f5f9',
                color: isAvailable ? '#15803d' : '#64748b',
                padding: '0.15rem 0.55rem',
                borderRadius: '999px',
                fontSize: '0.75rem',
                fontWeight: 700,
                border: isAvailable ? '1px solid #bbf7d0' : '1px solid #e2e8f0',
              }}
            >
              <span
                style={{
                  width: '7px',
                  height: '7px',
                  borderRadius: '50%',
                  backgroundColor: isAvailable ? '#16a34a' : '#94a3b8',
                  boxShadow: isAvailable ? '0 0 8px #22c55e' : 'none',
                }}
              />
              <span>{isAvailable ? 'Ready to Work' : 'Offline'}</span>
            </div>

            {/* Verification Status */}
            {user?.verificationStatus === 'VERIFIED' ? (
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  backgroundColor: '#f0fdf4',
                  border: '1px solid #bbf7d0',
                  padding: '0.15rem 0.55rem',
                  borderRadius: '999px',
                  fontSize: '0.75rem',
                  color: '#15803d',
                  fontWeight: 700,
                }}
              >
                <ShieldCheck size={14} color="#16a34a" /> Verified Professional
              </div>
            ) : (
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    backgroundColor: '#fffbeb',
                    border: '1px solid #fde68a',
                    padding: '0.15rem 0.55rem',
                    borderRadius: '999px',
                    fontSize: '0.75rem',
                    color: '#92400e',
                    fontWeight: 700,
                  }}
                >
                  <AlertTriangle size={13} color="#d97706" /> Verification Pending
                </span>
                {import.meta.env.DEV && (
                  <button
                    type="button"
                    onClick={handleVerifySelf}
                    style={{
                      border: 'none',
                      background: '#0284c7',
                      color: 'white',
                      borderRadius: '6px',
                      padding: '0.2rem 0.5rem',
                      fontSize: '0.7rem',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    ⚡ Instant Verify (Dev)
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Action Buttons: GPS, Refresh, Bookings Shortcut */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          <button
            type="button"
            onClick={handleGetProviderLocation}
            title="Update GPS Location"
            className="btn btn-outline btn-sm"
            style={{
              minHeight: '34px',
              padding: '0.3rem 0.65rem',
              fontSize: '0.78rem',
              borderRadius: '8px',
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
              fontWeight: 700,
            }}
          >
            <Navigation size={13} className={locLoading ? 'animate-spin' : ''} color="#0284c7" />
            <span>{providerCoords ? 'GPS Active' : 'GPS'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              fetchBookings();
              fetchAnalytics();
            }}
            title="Refresh Data"
            className="btn btn-outline btn-sm"
            style={{
              minHeight: '34px',
              padding: '0.3rem 0.6rem',
              borderRadius: '8px',
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
              fontSize: '0.78rem',
              fontWeight: 700,
            }}
          >
            <RefreshCw size={13} className={analyticsLoading ? 'animate-spin' : ''} color="#475569" />
            <span>Refresh</span>
          </button>

          <Link
            to="/provider/bookings"
            className="btn btn-outline btn-sm"
            style={{
              minHeight: '34px',
              padding: '0.3rem 0.75rem',
              fontSize: '0.78rem',
              borderRadius: '8px',
              textDecoration: 'none',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
              backgroundColor: '#f8fafc',
            }}
          >
            <List size={14} color="#0284c7" />
            <span>Bookings</span>
          </Link>
        </div>
      </div>

      {/* ==================================================
          2. RESTRICTION BANNER: OVERDUE CASH SETTLEMENT
          ================================================== */}
      {summary.isRestricted && (
        <div
          style={{
            backgroundColor: '#fef2f2',
            border: '2px solid #ef4444',
            borderRadius: '12px',
            padding: '0.85rem 1rem',
            marginBottom: '0.85rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem',
            boxShadow: '0 4px 6px -1px rgba(239, 68, 68, 0.1)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.65rem' }}>
            <AlertTriangle size={22} color="#dc2626" style={{ flexShrink: 0, marginTop: '2px' }} />
            <div>
              <div style={{ fontWeight: 800, color: '#991b1b', fontSize: '0.88rem' }}>
                Booking Requests Paused (Account Restricted)
              </div>
              <p style={{ margin: '0.15rem 0 0', fontSize: '0.76rem', color: '#b91c1c', lineHeight: 1.4 }}>
                {summary.restrictionReason ||
                  'Your platform cash settlement is overdue. Pay the outstanding amount to receive new booking requests again.'}
              </p>
              <div style={{ marginTop: '0.25rem', fontSize: '0.74rem', fontWeight: 700, color: '#7f1d1d' }}>
                Overdue Commission: ₹{summary.overdueAmount || summary.totalPlatformAmountDue || 0}
              </div>
            </div>
          </div>
          <button
            onClick={() => setShowPayPlatformModal(true)}
            className="btn btn-danger btn-sm"
            style={{ fontWeight: 800, whiteSpace: 'nowrap', padding: '0.45rem 0.9rem', fontSize: '0.78rem' }}
          >
            Pay Now
          </button>
        </div>
      )}

      {/* APPROACHING DEADLINE WARNING BANNER */}
      {!summary.isRestricted && summary.totalPlatformAmountDue > 0 && summary.earliestDeadline && (
        <div
          style={{
            backgroundColor: '#fffbeb',
            border: '1px solid #fde68a',
            borderRadius: '12px',
            padding: '0.75rem 1rem',
            marginBottom: '0.85rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <Clock size={19} color="#d97706" style={{ flexShrink: 0 }} />
            <div>
              <div style={{ fontWeight: 700, color: '#92400e', fontSize: '0.82rem' }}>
                24-Hour Cash Settlement Deadline Active
              </div>
              <p style={{ margin: '0.1rem 0 0', fontSize: '0.74rem', color: '#b45309' }}>
                Platform fee of ₹{summary.totalPlatformAmountDue} due in {countdownStr || '24 hours'}. Pay before expiry to avoid automatic booking restriction.
              </p>
            </div>
          </div>
          <button
            onClick={() => setShowPayPlatformModal(true)}
            className="btn btn-warning btn-sm"
            style={{ fontWeight: 700, whiteSpace: 'nowrap', fontSize: '0.75rem' }}
          >
            Pay Due
          </button>
        </div>
      )}

      {/* ==================================================
          3. PROMINENT AVAILABILITY STATUS CARD
          Ready to Work / Not Available toggle
          5 KM service radius indicator
          ================================================== */}
      <div
        style={{
          backgroundColor: 'white',
          borderRadius: '16px',
          padding: '1rem 1.25rem',
          marginBottom: '1rem',
          border: isAvailable ? '1.5px solid #86efac' : '1.5px solid #e2e8f0',
          boxShadow: isAvailable ? '0 4px 16px rgba(22, 163, 74, 0.08)' : '0 2px 8px rgba(0,0,0,0.04)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          transition: 'all 0.2s ease',
        }}
      >
        <div style={{ flex: 1, paddingRight: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <span
              style={{
                fontSize: '0.72rem',
                fontWeight: 800,
                color: '#64748b',
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
              }}
            >
              Availability Status
            </span>
            <span
              style={{
                fontSize: '0.68rem',
                fontWeight: 800,
                backgroundColor: isAvailable ? '#dcfce7' : '#f1f5f9',
                color: isAvailable ? '#15803d' : '#64748b',
                padding: '0.12rem 0.5rem',
                borderRadius: '999px',
              }}
            >
              📍 5 KM Service Radius Active
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.25rem' }}>
            <span
              style={{
                width: '10px',
                height: '10px',
                borderRadius: '50%',
                backgroundColor: isAvailable ? '#16a34a' : '#94a3b8',
                display: 'inline-block',
                boxShadow: isAvailable ? '0 0 10px #22c55e' : 'none',
              }}
            />
            <span
              style={{
                fontSize: '1.15rem',
                fontWeight: 800,
                color: isAvailable ? '#15803d' : '#475569',
              }}
            >
              {isAvailable ? 'Ready to Work' : 'Not Available (Offline)'}
            </span>
          </div>

          <p style={{ margin: '0.25rem 0 0', fontSize: '0.8rem', color: '#64748b' }}>
            {isAvailable
              ? 'When ON, you can receive nearby patient booking requests within your 5 KM service radius.'
              : 'When OFF, you will not receive new booking requests. Existing accepted bookings remain active.'}
          </p>

          {availabilityAdvisory && (
            <p style={{ margin: '0.35rem 0 0', fontSize: '0.75rem', color: '#0284c7', fontWeight: 700 }}>
              {availabilityAdvisory}
            </p>
          )}
        </div>

        {/* ON / OFF Switch */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.3rem' }}>
          <button
            type="button"
            role="switch"
            aria-checked={isAvailable}
            aria-label="Ready to Work"
            disabled={availabilityLoading}
            onClick={() => handleToggleAvailability(!isAvailable)}
            style={{
              position: 'relative',
              width: '60px',
              height: '32px',
              borderRadius: '999px',
              backgroundColor: isAvailable ? '#16a34a' : '#cbd5e1',
              border: 'none',
              cursor: availabilityLoading ? 'wait' : 'pointer',
              padding: '3px',
              transition: 'background-color 0.2s ease',
              display: 'flex',
              alignItems: 'center',
            }}
          >
            <span
              style={{
                display: 'block',
                width: '26px',
                height: '26px',
                borderRadius: '50%',
                backgroundColor: 'white',
                boxShadow: '0 2px 4px rgba(0,0,0,0.2)',
                transform: isAvailable ? 'translateX(28px)' : 'translateX(0)',
                transition: 'transform 0.2s ease',
              }}
            />
          </button>
          <span
            style={{
              fontSize: '0.78rem',
              fontWeight: 800,
              color: isAvailable ? '#16a34a' : '#64748b',
            }}
          >
            {isAvailable ? 'ON' : 'OFF'}
          </span>
        </div>
      </div>

      {/* ==================================================
          4. EXACTLY THREE COMPACT SUMMARY CARDS IN ONE ROW
          1. Today's Earnings (clicks to /provider/earnings)
          2. Pending Requests (clicks to view pending requests)
          3. Platform Due (clicks to open settlement details)
          ================================================== */}
      <section style={{ marginBottom: '1.25rem' }}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: '10px',
            width: '100%',
          }}
        >
          {/* CARD 1: TODAY'S EARNINGS */}
          <div
            onClick={() => navigate('/provider/earnings')}
            role="button"
            tabIndex={0}
            className="card"
            style={{
              padding: '0.85rem 0.65rem',
              borderRadius: '14px',
              backgroundColor: 'white',
              boxShadow: '0 2px 8px rgba(0,0,0,0.04)',
              border: '1px solid #e2e8f0',
              borderTop: '3px solid #0284c7',
              cursor: 'pointer',
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              minHeight: '88px',
              transition: 'transform 0.15s ease, box-shadow 0.15s ease',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.transform = 'translateY(-2px)';
              e.currentTarget.style.boxShadow = '0 4px 12px rgba(2, 132, 199, 0.12)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.transform = 'none';
              e.currentTarget.style.boxShadow = '0 2px 8px rgba(0,0,0,0.04)';
            }}
          >
            <span
              style={{
                fontSize: '0.68rem',
                fontWeight: 800,
                color: '#64748b',
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
              }}
            >
              Today's Earnings
            </span>
            <div
              style={{
                fontSize: '1.35rem',
                fontWeight: 900,
                color: '#0284c7',
                margin: '0.2rem 0',
                letterSpacing: '-0.02em',
                lineHeight: 1.1,
              }}
            >
              ₹{summary.todayEarnings || 0}
            </div>
            <span style={{ fontSize: '0.68rem', color: '#0284c7', fontWeight: 700 }}>
              View Earnings &rarr;
            </span>
          </div>

          {/* CARD 2: PENDING REQUESTS */}
          <div
            onClick={() => {
              requestsSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
            }}
            role="button"
            tabIndex={0}
            className="card"
            style={{
              padding: '0.85rem 0.65rem',
              borderRadius: '14px',
              backgroundColor: pendingRequests.length > 0 ? '#fffbeb' : 'white',
              boxShadow: '0 2px 8px rgba(0,0,0,0.04)',
              border: pendingRequests.length > 0 ? '1px solid #fde68a' : '1px solid #e2e8f0',
              borderTop: '3px solid #d97706',
              cursor: 'pointer',
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              minHeight: '88px',
              transition: 'transform 0.15s ease, box-shadow 0.15s ease',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.transform = 'translateY(-2px)';
              e.currentTarget.style.boxShadow = '0 4px 12px rgba(217, 119, 6, 0.12)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.transform = 'none';
              e.currentTarget.style.boxShadow = '0 2px 8px rgba(0,0,0,0.04)';
            }}
          >
            <span
              style={{
                fontSize: '0.68rem',
                fontWeight: 800,
                color: '#64748b',
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
              }}
            >
              Pending Requests
            </span>
            <div
              style={{
                fontSize: '1.35rem',
                fontWeight: 900,
                color: '#d97706',
                margin: '0.2rem 0',
                letterSpacing: '-0.02em',
                lineHeight: 1.1,
              }}
            >
              {pendingRequests.length}
            </div>
            <span style={{ fontSize: '0.68rem', color: '#d97706', fontWeight: 700 }}>
              {pendingRequests.length > 0 ? 'Review Requests &darr;' : 'All clear'}
            </span>
          </div>

          {/* CARD 3: PLATFORM DUE */}
          <div
            onClick={() => setShowPayPlatformModal(true)}
            role="button"
            tabIndex={0}
            className="card"
            style={{
              padding: '0.85rem 0.65rem',
              borderRadius: '14px',
              backgroundColor: summary.isRestricted
                ? '#fef2f2'
                : summary.totalPlatformAmountDue > 0
                ? '#fffbeb'
                : 'white',
              boxShadow: '0 2px 8px rgba(0,0,0,0.04)',
              border: summary.isRestricted
                ? '1px solid #fecaca'
                : summary.totalPlatformAmountDue > 0
                ? '1px solid #fde68a'
                : '1px solid #e2e8f0',
              borderTop: `3px solid ${
                summary.isRestricted
                  ? '#dc2626'
                  : summary.totalPlatformAmountDue > 0
                  ? '#d97706'
                  : '#16a34a'
              }`,
              cursor: 'pointer',
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              minHeight: '88px',
              transition: 'transform 0.15s ease, box-shadow 0.15s ease',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.transform = 'translateY(-2px)';
              e.currentTarget.style.boxShadow = '0 4px 12px rgba(0, 0, 0, 0.08)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.transform = 'none';
              e.currentTarget.style.boxShadow = '0 2px 8px rgba(0,0,0,0.04)';
            }}
          >
            <span
              style={{
                fontSize: '0.68rem',
                fontWeight: 800,
                color: summary.isRestricted
                  ? '#991b1b'
                  : summary.totalPlatformAmountDue > 0
                  ? '#92400e'
                  : '#64748b',
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
              }}
            >
              Platform Due {summary.isRestricted ? '(Overdue)' : ''}
            </span>
            <div
              style={{
                fontSize: '1.35rem',
                fontWeight: 900,
                color: summary.isRestricted
                  ? '#dc2626'
                  : summary.totalPlatformAmountDue > 0
                  ? '#d97706'
                  : '#16a34a',
                margin: '0.2rem 0',
                letterSpacing: '-0.02em',
                lineHeight: 1.1,
              }}
            >
              ₹{summary.totalPlatformAmountDue || 0}
            </div>
            <span
              style={{
                fontSize: '0.68rem',
                color: summary.isRestricted
                  ? '#dc2626'
                  : summary.totalPlatformAmountDue > 0
                  ? '#b45309'
                  : '#16a34a',
                fontWeight: 700,
              }}
            >
              {summary.isRestricted
                ? 'Restricted • Pay Now'
                : summary.totalPlatformAmountDue > 0
                ? (countdownStr ? `${countdownStr} • Pay` : 'Tap to Pay')
                : 'All Cleared ✅'}
            </span>
          </div>
        </div>
      </section>

      {/* ==================================================
          5. ACTIVE SERVICE QUEUE
          Only relevant active bookings (REQUESTED, ACCEPTED, IN_PROGRESS)
          Cards: ID, Home Visit badge, Service, Patient, Contact, Address, Fare, Status, Details, Arrived (OTP)
          ================================================== */}
      <section ref={requestsSectionRef} style={{ marginBottom: '1.5rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.65rem' }}>
          <h2 style={{ fontSize: '1rem', fontWeight: 800, color: '#0f172a', margin: 0, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <Calendar size={16} color="#0284c7" /> Active Service Queue
            <span
              style={{
                fontSize: '0.72rem',
                backgroundColor: '#e0f2fe',
                color: '#0369a1',
                padding: '0.1rem 0.45rem',
                borderRadius: '999px',
                fontWeight: 800,
              }}
            >
              {activeBookings.length}
            </span>
          </h2>
          <span style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 600 }}>
            {pendingRequests.length} Pending Acceptance
          </span>
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: '2.5rem', color: '#64748b', fontSize: '0.82rem', backgroundColor: 'white', borderRadius: '14px', border: '1px solid #e2e8f0' }}>
            <RefreshCw size={22} className="animate-spin" style={{ margin: '0 auto 0.5rem', color: '#0284c7' }} />
            Loading active appointments...
          </div>
        ) : activeBookings.length === 0 ? (
          <div
            className="card"
            style={{
              padding: '2.25rem 1.25rem',
              textAlign: 'center',
              backgroundColor: 'white',
              borderRadius: '16px',
              border: '1.5px dashed #cbd5e1',
              boxShadow: '0 2px 8px rgba(0,0,0,0.02)',
            }}
          >
            <ShieldCheck size={36} color="#16a34a" style={{ margin: '0 auto 0.5rem' }} />
            <h3 style={{ fontSize: '1rem', fontWeight: 800, color: '#1e293b', margin: 0 }}>
              {isAvailable ? 'You are Online & Ready to Work' : 'You are Currently Offline'}
            </h3>
            <p style={{ color: '#64748b', fontSize: '0.8rem', marginTop: '0.25rem', maxWidth: '420px', margin: '0.25rem auto 0' }}>
              {isAvailable
                ? 'No active patient visits in queue. New booking requests within your 5 KM radius will notify you immediately.'
                : 'Turn Availability ON above to start receiving patient booking requests in your service area.'}
            </p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {activeBookings.map((b) => {
              const isPending = b.status === 'REQUESTED' || b.status === 'SEARCHING' || b.status === 'PENDING';
              const isAccepted = b.status === 'ACCEPTED';
              const isInProgress = b.status === 'IN_PROGRESS';

              const destAddressText =
                buildReadableAddress(b.serviceAddress || {}).singleLine ||
                b.serviceAddress?.addressLine1 ||
                `${b.serviceAddress?.city || 'Customer Address'}`;
              const destLat = b.serviceAddress?.latitude;
              const destLng = b.serviceAddress?.longitude;

              const distanceKm =
                providerCoords && destLat && destLng
                  ? calculateHaversineDistance(providerCoords.latitude, providerCoords.longitude, destLat, destLng)
                  : undefined;

              return (
                <div
                  key={b._id}
                  className="card"
                  style={{
                    padding: '1rem 1.1rem',
                    borderRadius: '16px',
                    backgroundColor: isPending ? '#faf5ff' : 'white',
                    border: isPending ? '2px solid #0284c7' : '1px solid #e2e8f0',
                    boxShadow: '0 2px 10px rgba(0,0,0,0.04)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.5rem',
                  }}
                >
                  {/* Row 1: Header Badges & Booking Number */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '0.8rem', fontWeight: 800, color: '#0284c7' }}>
                        #{b.bookingNumber}
                      </span>
                      <span
                        style={{
                          fontSize: '0.68rem',
                          backgroundColor: '#f1f5f9',
                          color: '#334155',
                          padding: '0.12rem 0.45rem',
                          borderRadius: '6px',
                          fontWeight: 700,
                        }}
                      >
                        🏠 Home Visit
                      </span>
                      {b.bookingPlan && b.bookingPlan !== 'SINGLE' && (
                        <span
                          style={{
                            fontSize: '0.65rem',
                            backgroundColor: '#e0e7ff',
                            color: '#4338ca',
                            padding: '0.12rem 0.45rem',
                            borderRadius: '6px',
                            fontWeight: 700,
                          }}
                        >
                          {b.bookingPlan} Plan
                        </span>
                      )}
                    </div>
                    <StatusBadge status={b.status} />
                  </div>

                  {/* Row 2: Service Title & Category */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                    <h3 style={{ fontSize: '1.05rem', fontWeight: 800, color: '#0f172a', margin: 0, lineHeight: 1.3 }}>
                      {b.serviceId?.name || 'Healthcare Service'}
                    </h3>
                  </div>

                  {/* Row 3: Patient Name and Authorized Contact Number */}
                  <div style={{ fontSize: '0.82rem', color: '#1e293b', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                    <span>Patient: {b.customerDetails?.name || 'Patient'}</span>
                    {b.customerDetails?.phone && (
                      <span style={{ color: '#0284c7', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                        • <Phone size={12} /> {b.customerDetails.phone}
                      </span>
                    )}
                  </div>

                  {/* Row 4: Patient Address & Location */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      backgroundColor: '#f8fafc',
                      padding: '0.45rem 0.75rem',
                      borderRadius: '10px',
                      fontSize: '0.76rem',
                      gap: '0.5rem',
                      border: '1px solid #f1f5f9',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', overflow: 'hidden' }}>
                      <MapPin size={13} color="#0284c7" style={{ flexShrink: 0 }} />
                      <span style={{ color: '#475569', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {destAddressText}
                      </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexShrink: 0 }}>
                      {distanceKm !== undefined && (
                        <span style={{ fontSize: '0.68rem', backgroundColor: '#dcfce7', color: '#15803d', fontWeight: 800, padding: '0.12rem 0.4rem', borderRadius: '999px' }}>
                          📍 {distanceKm} km
                        </span>
                      )}
                      {destLat && destLng && (
                        <button
                          type="button"
                          onClick={() => openNavigation(destLat, destLng, destAddressText)}
                          style={{
                            border: 'none',
                            background: '#e0f2fe',
                            color: '#0284c7',
                            padding: '0.2rem 0.5rem',
                            borderRadius: '6px',
                            fontSize: '0.7rem',
                            fontWeight: 800,
                            cursor: 'pointer',
                          }}
                        >
                          Map ↗
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Row 5: Booking Fare & Action Buttons */}
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      borderTop: '1px solid #f1f5f9',
                      paddingTop: '0.55rem',
                      marginTop: '0.2rem',
                      gap: '0.5rem',
                      flexWrap: 'wrap',
                    }}
                  >
                    <div>
                      <span style={{ fontSize: '0.62rem', color: '#64748b', fontWeight: 800, textTransform: 'uppercase', display: 'block' }}>
                        Booking Fare
                      </span>
                      <span style={{ fontSize: '1.15rem', fontWeight: 900, color: '#0f172a' }}>
                        ₹{b.pricing?.totalAmount || 0}
                      </span>
                    </div>

                    <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={() => setSelectedBookingModal(b)}
                        className="btn btn-outline btn-sm"
                        style={{ borderRadius: '8px', fontSize: '0.75rem', padding: '0.3rem 0.65rem', minHeight: '32px', fontWeight: 700 }}
                      >
                        <Eye size={13} /> Details
                      </button>

                      {isPending && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleAcceptRequest(b._id)}
                            disabled={processingId === b._id}
                            className="btn btn-success btn-sm"
                            style={{ borderRadius: '8px', fontWeight: 800, fontSize: '0.75rem', padding: '0.3rem 0.75rem', minHeight: '32px' }}
                          >
                            <CheckCircle size={13} /> Accept
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRejectRequest(b._id)}
                            disabled={processingId === b._id}
                            className="btn btn-danger btn-sm"
                            style={{ borderRadius: '8px', fontWeight: 700, fontSize: '0.75rem', padding: '0.3rem 0.6rem', minHeight: '32px' }}
                          >
                            Decline
                          </button>
                        </>
                      )}

                      {isAccepted && (
                        <button
                          type="button"
                          onClick={() => {
                            setStartingBookingId(b._id);
                            setOtpInput('');
                            setOtpError('');
                          }}
                          disabled={processingId === b._id}
                          className="btn btn-primary btn-sm"
                          style={{ borderRadius: '8px', fontWeight: 800, fontSize: '0.75rem', padding: '0.3rem 0.8rem', minHeight: '32px' }}
                        >
                          <Key size={13} /> Arrived (OTP)
                        </button>
                      )}

                      {isInProgress && (
                        <button
                          type="button"
                          onClick={() => handleCompleteService(b._id)}
                          disabled={processingId === b._id}
                          className="btn btn-success btn-sm"
                          style={{ borderRadius: '8px', fontWeight: 800, fontSize: '0.75rem', padding: '0.3rem 0.8rem', minHeight: '32px' }}
                        >
                          <CheckCheck size={13} /> Complete Visit
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* ==================================================
          6. REAL-TIME BOOKING REQUEST POPUP MODAL
          Instant popup when new patient request arrives
          Displays service, distance, location, fare, patient details
          Accept and Reject buttons
          ================================================== */}
      <NewBookingRequestPopup
        request={activePopupRequest}
        queueCount={popupQueue.length}
        onAccept={handleAcceptRequest}
        onReject={handleRejectRequest}
        onClose={dismissActiveRequest}
        onViewDetails={(req) => setSelectedBookingModal(req)}
      />

      {/* PERSISTENT INCOMING REQUEST NOTIFICATION BANNER (When Popup is Closed/Deferred) */}
      {newRequestNotification && !activePopupRequest && (
        <div
          style={{
            backgroundColor: '#0f172a',
            color: 'white',
            borderRadius: '14px',
            padding: '0.75rem 1rem',
            marginBottom: '1rem',
            boxShadow: '0 8px 20px rgba(15, 23, 42, 0.25)',
            border: '2px solid #38bdf8',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', overflow: 'hidden' }}>
            <Bell size={18} color="#38bdf8" style={{ flexShrink: 0 }} />
            <div style={{ overflow: 'hidden' }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 800, color: '#38bdf8' }}>
                ⚡ NEW REQUEST #{newRequestNotification.bookingNumber}
              </div>
              <div style={{ fontSize: '0.74rem', color: '#cbd5e1', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {newRequestNotification.serviceId?.name || 'Healthcare Visit'} (₹{newRequestNotification.pricing?.totalAmount})
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '0.4rem', flexShrink: 0 }}>
            <button
              type="button"
              onClick={() => handleAcceptRequest(newRequestNotification._id)}
              disabled={processingId === newRequestNotification._id}
              className="btn btn-success btn-sm"
              style={{ borderRadius: '8px', fontWeight: 800, fontSize: '0.75rem', padding: '0.3rem 0.7rem' }}
            >
              Accept
            </button>
            <button
              type="button"
              onClick={() => setNewRequestNotification(null)}
              style={{ background: 'transparent', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: '0.3rem' }}
            >
              <X size={18} />
            </button>
          </div>
        </div>
      )}

      {/* ==================================================
          7. MODAL: PAY PLATFORM AMOUNT DUE
          Opens when clicking the Platform Due card
          ================================================== */}
      {showPayPlatformModal && (
        <div className="modal-overlay" onClick={() => setShowPayPlatformModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '420px', padding: '1.5rem', borderRadius: '20px', width: '92%' }}>
            <div style={{ textAlign: 'center', marginBottom: '1rem' }}>
              <CreditCard size={36} color="#dc2626" style={{ margin: '0 auto 0.4rem' }} />
              <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: '#0f172a' }}>Platform Fee Settlement</h3>
              <p style={{ color: '#64748b', fontSize: '0.78rem', marginTop: '0.2rem' }}>
                Outstanding Vitlojas commission accumulated from patient cash visits.
              </p>
            </div>

            <div style={{ backgroundColor: summary.isRestricted ? '#fef2f2' : '#fffbeb', border: summary.isRestricted ? '1px solid #fecaca' : '1px solid #fde68a', padding: '1rem', borderRadius: '14px', marginBottom: '1rem', textAlign: 'center' }}>
              <div style={{ display: 'flex', justifyContent: 'center', gap: '0.5rem', marginBottom: '0.35rem' }}>
                <span className={`badge ${summary.isRestricted ? 'badge-danger' : 'badge-warning'}`} style={{ fontSize: '0.68rem', fontWeight: 800 }}>
                  {summary.isRestricted ? 'STATUS: OVERDUE (RESTRICTED)' : 'STATUS: DUE (ACTIVE)'}
                </span>
                {countdownStr && (
                  <span className="badge" style={{ fontSize: '0.68rem', fontWeight: 700, backgroundColor: '#f1f5f9', color: '#475569' }}>
                    {countdownStr}
                  </span>
                )}
              </div>
              <span style={{ fontSize: '0.7rem', fontWeight: 800, color: summary.isRestricted ? '#991b1b' : '#92400e', textTransform: 'uppercase' }}>
                AMOUNT DUE TO CAREPULSE
              </span>
              <div style={{ fontSize: '2rem', fontWeight: 900, color: summary.isRestricted ? '#dc2626' : '#d97706', margin: '0.2rem 0' }}>
                ₹{summary.totalPlatformAmountDue || 0}
              </div>
              {summary.earliestDeadline && (
                <div style={{ fontSize: '0.74rem', color: '#64748b', marginTop: '0.25rem' }}>
                  Deadline: <strong style={{ color: summary.isRestricted ? '#dc2626' : '#334155' }}>{new Date(summary.earliestDeadline).toLocaleString()}</strong>
                </div>
              )}
              {summary.isRestricted && (
                <div style={{ fontSize: '0.75rem', color: '#b91c1c', fontWeight: 700, marginTop: '0.35rem', padding: '0.35rem', backgroundColor: '#fee2e2', borderRadius: '8px' }}>
                  Paying clears the overdue fee and restores booking eligibility immediately!
                </div>
              )}
            </div>

            <form onSubmit={handlePayPlatformFeeSubmit}>
              <div className="form-group" style={{ marginBottom: '1rem' }}>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, marginBottom: '0.3rem', display: 'block' }}>
                  UPI / Bank Transaction Reference (Optional):
                </label>
                <input
                  type="text"
                  placeholder="e.g. UPI-TXN-984712039"
                  value={payTxnRef}
                  onChange={(e) => setPayTxnRef(e.target.value)}
                  className="form-input"
                  style={{ borderRadius: '8px', fontSize: '0.82rem' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button type="button" onClick={() => setShowPayPlatformModal(false)} className="btn btn-outline btn-sm" style={{ borderRadius: '8px' }}>
                  Cancel
                </button>
                <button type="submit" disabled={payProcessing} className="btn btn-danger btn-sm" style={{ fontWeight: 800, borderRadius: '8px' }}>
                  {payProcessing ? 'Submitting...' : 'Pay & Clear Due'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================
          8. MODAL: START SERVICE OTP VERIFICATION
          Arrived (OTP) verification modal
          ================================================== */}
      {startingBookingId && (
        <div className="modal-overlay" onClick={() => setStartingBookingId(null)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '380px', padding: '1.5rem', borderRadius: '20px', width: '92%' }}>
            <div style={{ textAlign: 'center', marginBottom: '1rem' }}>
              <Key size={34} color="#0284c7" style={{ margin: '0 auto 0.4rem' }} />
              <h3 style={{ fontSize: '1.2rem', fontWeight: 800 }}>Enter Patient OTP</h3>
              <p style={{ color: '#64748b', fontSize: '0.78rem', marginTop: '0.2rem' }}>
                Enter the 4-digit OTP shown on the patient's live tracking screen upon your arrival.
              </p>
            </div>

            {otpError && (
              <div style={{ backgroundColor: '#fee2e2', color: '#991b1b', padding: '0.55rem', borderRadius: '8px', marginBottom: '0.85rem', fontSize: '0.78rem' }}>
                ⚠️ {otpError}
              </div>
            )}

            <form onSubmit={handleStartServiceSubmit}>
              <input
                type="text"
                maxLength={4}
                required
                autoFocus
                placeholder="4-digit OTP"
                value={otpInput}
                onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                className="form-input"
                style={{ textAlign: 'center', fontSize: '1.6rem', letterSpacing: '0.3em', fontWeight: 800, borderRadius: '12px', marginBottom: '1.1rem' }}
              />

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button type="button" onClick={() => setStartingBookingId(null)} className="btn btn-outline btn-sm" style={{ borderRadius: '8px' }}>
                  Cancel
                </button>
                <button type="submit" disabled={processingId === startingBookingId} className="btn btn-primary btn-sm" style={{ fontWeight: 800, borderRadius: '8px' }}>
                  Verify & Start Service
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================
          9. MODAL: BOOKING DETAILS & DESTINATION MAP
          ================================================== */}
      {selectedBookingModal && (
        <div className="modal-overlay" onClick={() => setSelectedBookingModal(null)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '520px', borderRadius: '20px', padding: '1.35rem', width: '92%' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
              <div>
                <span style={{ fontSize: '0.74rem', fontWeight: 800, color: '#0284c7' }}>#{selectedBookingModal.bookingNumber}</span>
                <h3 style={{ fontSize: '1.1rem', fontWeight: 800, color: '#0f172a', margin: '0.1rem 0' }}>
                  {selectedBookingModal.serviceId?.name || 'Healthcare Booking'}
                </h3>
              </div>
              <button type="button" onClick={() => setSelectedBookingModal(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}>
                <X size={20} />
              </button>
            </div>

            <div style={{ backgroundColor: '#f8fafc', padding: '0.85rem', borderRadius: '12px', marginBottom: '0.85rem', border: '1px solid #e2e8f0', fontSize: '0.8rem' }}>
              <div>
                <strong>Patient:</strong> {selectedBookingModal.customerDetails?.name} {selectedBookingModal.customerDetails?.phone ? `(${selectedBookingModal.customerDetails.phone})` : ''}
              </div>
              <div style={{ color: '#64748b', marginTop: '0.3rem' }}>
                📅 {selectedBookingModal.bookingDate} {selectedBookingModal.timeSlot?.startTime ? `(${selectedBookingModal.timeSlot.startTime} - ${selectedBookingModal.timeSlot.endTime})` : ''}
              </div>
              <div style={{ marginTop: '0.3rem', fontWeight: 700, color: '#0284c7' }}>
                Fare: ₹{selectedBookingModal.pricing?.totalAmount} ({(selectedBookingModal as any).paymentMethod || 'CASH'})
              </div>
            </div>

            <div style={{ marginBottom: '1rem' }}>
              <div style={{ fontSize: '0.75rem', fontWeight: 800, color: '#0284c7', marginBottom: '0.35rem' }}>
                📍 PATIENT DESTINATION
              </div>
              <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#0f172a', marginBottom: '0.5rem', backgroundColor: 'white', padding: '0.75rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                {buildReadableAddress(selectedBookingModal.serviceAddress || {}).singleLine || selectedBookingModal.serviceAddress?.addressLine1}
              </div>

              {selectedBookingModal.serviceAddress?.latitude && selectedBookingModal.serviceAddress?.longitude && (
                <div>
                  <ProviderDestinationMap
                    customerLat={selectedBookingModal.serviceAddress.latitude}
                    customerLng={selectedBookingModal.serviceAddress.longitude}
                    customerAddressLabel={selectedBookingModal.customerDetails?.name || 'Customer Destination'}
                    providerLat={providerCoords?.latitude}
                    providerLng={providerCoords?.longitude}
                    height="180px"
                  />
                  <button
                    type="button"
                    onClick={() => openNavigation(selectedBookingModal.serviceAddress?.latitude, selectedBookingModal.serviceAddress?.longitude)}
                    className="btn btn-outline btn-sm"
                    style={{ width: '100%', marginTop: '0.5rem', justifyContent: 'center', fontWeight: 700, borderRadius: '8px', fontSize: '0.78rem' }}
                  >
                    <Compass size={14} /> Open in Google Maps
                  </button>
                </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', borderTop: '1px solid #e2e8f0', paddingTop: '0.85rem', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => setSelectedBookingModal(null)}
                className="btn btn-outline btn-sm"
                style={{ borderRadius: '8px' }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ProviderDashboard;
