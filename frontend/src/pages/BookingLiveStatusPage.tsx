import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import api, { getApiBaseUrl } from '../api/client';
import { io, Socket } from 'socket.io-client';
import { RazorpayCheckoutModal } from '../components/payment/RazorpayCheckoutModal';
import {
  ShieldCheck,
  CheckCircle2,
  Clock,
  MapPin,
  AlertCircle,
  Phone,
  RefreshCw,
  Home,
  User,
  CreditCard,
  Key,
  Play,
  ArrowRight,
  ArrowLeft,
  XCircle,
  HelpCircle,
} from 'lucide-react';

import { useAuth } from '../context/AuthContext';
import { getProviderPhotoUrl } from '../utils/photoUtils';

export const BookingLiveStatusPage: React.FC = () => {
  const { user } = useAuth();
  const { bookingId } = useParams<{ bookingId: string }>();
  const navigate = useNavigate();

  const [booking, setBooking] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState('');
  const [cancellationReasonInput, setCancellationReasonInput] = useState('Changed my plans');

  const fetchLiveStatus = async () => {
    if (!bookingId) return;
    try {
      const res = await api.get(`/bookings/${bookingId}/live-status`);
      if (res.data.success) {
        setBooking(res.data.booking);
      }
    } catch (err: any) {
      console.error('Error fetching live status:', err);
      setErrorMsg(err.response?.data?.message || 'Could not load booking status');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmCancel = async () => {
    if (!bookingId) return;
    setCancelling(true);
    setCancelError('');
    try {
      const res = await api.patch(`/bookings/${bookingId}/cancel`, {
        cancellationReason: cancellationReasonInput.trim() || 'Cancelled by patient',
        reason: cancellationReasonInput.trim() || 'Cancelled by patient',
      });
      if (res.data.success) {
        setShowCancelModal(false);
        setBooking(res.data.booking);
      }
    } catch (err: any) {
      setCancelError(err.response?.data?.message || 'Could not cancel booking request. Please try again.');
    } finally {
      setCancelling(false);
    }
  };

  useEffect(() => {
    if (!user) {
      navigate(`/auth/login?redirect=/booking-live/${bookingId}`);
      return;
    }
    fetchLiveStatus();
    // Real-Time Polling every 3 seconds as resilient fallback
    const interval = setInterval(fetchLiveStatus, 3000);

    // Real-Time Socket Connection for immediate state transitions
    const token = localStorage.getItem('token');
    let socket: Socket | null = null;
    if (token && bookingId) {
      const apiBase = getApiBaseUrl();
      const socketUrl = apiBase.replace(/\/api(\/v1)?\/?$/, '');
      socket = io(socketUrl, {
        auth: { token },
        transports: ['websocket', 'polling'],
      });

      socket.on('connect', () => {
        socket?.emit('join:booking', { bookingId });
      });

      const handleLiveEvent = () => {
        fetchLiveStatus();
      };

      socket.on('booking:accepted', handleLiveEvent);
      socket.on('booking:started', handleLiveEvent);
      socket.on('booking:completed', handleLiveEvent);
      socket.on('booking:cancelled', handleLiveEvent);
    }

    return () => {
      clearInterval(interval);
      if (socket) {
        socket.emit('leave:booking', { bookingId });
        socket.disconnect();
      }
    };
  }, [user, bookingId]);

  if (loading) {
    return (
      <div className="container" style={{ padding: '5rem 1.5rem', textAlign: 'center' }}>
        <RefreshCw size={36} className="spin" style={{ color: 'var(--primary)', marginBottom: '1rem' }} />
        <h2 style={{ fontSize: '1.25rem', fontWeight: 700 }}>Connecting to Live Specialist Dispatch...</h2>
      </div>
    );
  }

  if (errorMsg || !booking) {
    return (
      <div className="container" style={{ padding: '4rem 1.5rem', maxWidth: '600px', textAlign: 'center' }}>
        <AlertCircle size={48} color="#dc2626" style={{ margin: '0 auto 1rem' }} />
        <h2 style={{ fontSize: '1.5rem', fontWeight: 800 }}>Booking Request Error</h2>
        <p style={{ color: 'var(--text-muted)', marginTop: '0.5rem' }}>{errorMsg || 'Booking not found'}</p>
        <Link to="/" className="btn btn-primary" style={{ marginTop: '1.5rem', display: 'inline-flex' }}>
          Return to Home
        </Link>
      </div>
    );
  }

  const {
    bookingNumber,
    status,
    paymentStatus,
    serviceId,
    serviceCategoryId,
    serviceAddress,
    pricing,
    nearbyProviderCount = 0,
    acceptedCount = 0,
    rejectedCount = 0,
    waitingCount = 0,
    assignedProvider,
    serviceOtp,
    serviceStartedAt,
    serviceCompletedAt,
    paidAt,
    cancelledAt,
    cancellationReason,
  } = booking;

  const isSearching = status === 'REQUESTED' || status === 'SEARCHING' || status === 'PENDING';
  const isAccepted = status === 'ACCEPTED';
  const isInProgress = status === 'IN_PROGRESS';
  const isCompletedPendingPayment = status === 'COMPLETED' || status === 'PAYMENT_PENDING';
  const isPaid = status === 'PAID' || paymentStatus === 'PAID';
  const isNoProvider = status === 'NO_PROVIDER_FOUND';
  const isCancelled = status === 'CANCELLED';

  const serviceName = serviceId?.name || 'Healthcare Service';
  const categoryName = serviceCategoryId?.name || 'Healthcare';

  return (
    <div className="container" style={{ padding: '3.5rem 1.5rem', maxWidth: '720px' }}>
      {/* Top Header Card */}
      <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
        <span style={{ fontSize: '0.85rem', color: 'var(--primary)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          Live Service Dispatch • India 🇮🇳
        </span>
        <h1 style={{ fontSize: '2rem', fontWeight: 800, color: 'var(--text-main)', marginTop: '0.25rem' }}>
          {serviceName} Request
        </h1>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.925rem' }}>
          Reference ID: <strong>#{bookingNumber}</strong>
        </p>
      </div>

      {/* =========================================================================
          STATE 1: SEARCHING FOR NEARBY PROVIDERS (0 upfront payment)
         ========================================================================= */}
      {isSearching && (
        <div className="card" style={{ padding: '2.5rem', textAlign: 'center', border: '2px solid var(--primary-light)' }}>
          <div
            style={{
              width: '72px',
              height: '72px',
              borderRadius: '50%',
              backgroundColor: 'var(--primary-light)',
              color: 'var(--primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 1.25rem',
              animation: 'pulse 1.8s infinite ease-in-out',
            }}
          >
            <RefreshCw size={36} className="spin" />
          </div>

          <h2 style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-main)', marginBottom: '0.4rem' }}>
            Finding a {categoryName} Specialist near you...
          </h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.95rem', marginBottom: '1.75rem' }}>
            Broadcasting request to verified specialists within 5 KM radius of your address.
          </p>

          {/* Live Request Status Counts */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(90px, 1fr))',
              gap: '0.75rem',
              backgroundColor: '#f8fafc',
              padding: '1rem',
              borderRadius: '16px',
              border: '1px solid var(--border)',
              marginBottom: '1.75rem',
            }}
          >
            <div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase' }}>Nearby Found</div>
              <div style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--primary)', marginTop: '0.2rem' }}>
                {nearbyProviderCount}
              </div>
              <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>📍 Within 5 KM</span>
            </div>
            <div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase' }}>Accepted</div>
              <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#16a34a', marginTop: '0.2rem' }}>
                {acceptedCount}
              </div>
              <span style={{ fontSize: '0.7rem', color: '#16a34a' }}>✓ Specialist Ready</span>
            </div>
            <div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase' }}>Waiting</div>
              <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#eab308', marginTop: '0.2rem' }}>
                {waitingCount}
              </div>
              <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>⌛ Responding...</span>
            </div>
          </div>

          {/* Cancel Request Button — below status card and above payment protection */}
          <div style={{ marginBottom: '1.25rem' }}>
            <button
              type="button"
              id="cancel-request-btn"
              onClick={() => {
                setCancellationReasonInput('Changed my plans');
                setCancelError('');
                setShowCancelModal(true);
              }}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.5rem',
                padding: '0.75rem 1rem',
                borderRadius: '12px',
                fontWeight: 700,
                fontSize: '0.925rem',
                border: '1.5px solid #ef4444',
                color: '#dc2626',
                backgroundColor: '#fef2f2',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
            >
              <XCircle size={18} /> Cancel Request
            </button>
          </div>

          <div style={{ backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0', color: '#166534', padding: '0.75rem 1rem', borderRadius: '10px', fontSize: '0.875rem', fontWeight: 600 }}>
            🛡️ <strong>Post-Service Payment Protection:</strong> No payment is required right now. You pay only after the specialist completes your service session.
          </div>
        </div>
      )}

      {/* =========================================================================
          STATE 2: PROVIDER ACCEPTED & FIXED OTP GENERATED
         ========================================================================= */}
      {isAccepted && (
        <div className="card" style={{ padding: '2.5rem', border: '2px solid #16a34a' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.5rem', color: '#15803d' }}>
            <CheckCircle2 size={32} />
            <div>
              <h2 style={{ fontSize: '1.35rem', fontWeight: 800 }}>Specialist Assigned & On The Way!</h2>
              <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', margin: 0 }}>Your verified healthcare provider has accepted the request.</p>
            </div>
          </div>

          {/* Assigned Provider Card */}
          {assignedProvider && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '1.25rem',
                backgroundColor: '#f8fafc',
                padding: '1.25rem',
                borderRadius: '16px',
                border: '1px solid var(--border)',
                marginBottom: '1.75rem',
              }}
            >
              <div
                style={{
                  width: '64px',
                  height: '64px',
                  borderRadius: '50%',
                  backgroundColor: 'var(--primary-light)',
                  border: '2px solid #0284c7',
                  color: 'var(--primary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '1.5rem',
                  fontWeight: 800,
                  flexShrink: 0,
                  overflow: 'hidden',
                }}
              >
                {getProviderPhotoUrl(assignedProvider.photo) ? (
                  <img
                    src={getProviderPhotoUrl(assignedProvider.photo)!}
                    alt={assignedProvider.fullName}
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    onError={(e) => {
                      (e.target as HTMLElement).style.display = 'none';
                    }}
                  />
                ) : (
                  <span>{assignedProvider.fullName ? assignedProvider.fullName.charAt(0) : <User size={32} />}</span>
                )}
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <h3 style={{ fontSize: '1.1rem', fontWeight: 700 }}>{assignedProvider.fullName}</h3>
                  <span style={{ fontSize: '0.7rem', backgroundColor: '#dcfce7', color: '#15803d', padding: '0.15rem 0.45rem', borderRadius: '4px', fontWeight: 700 }}>
                    VERIFIED ✓
                  </span>
                </div>
                <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                  {assignedProvider.qualification || 'Certified Specialist'} • {assignedProvider.experienceYears || 3}+ Yrs Experience
                </p>
              </div>
            </div>
          )}

          {/* Fixed Single-Booking OTP Card */}
          <div
            style={{
              backgroundColor: '#eff6ff',
              border: '2px dashed #3b82f6',
              padding: '1.75rem',
              borderRadius: '16px',
              textAlign: 'center',
              marginBottom: '1.5rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', color: '#1d4ed8', fontWeight: 700, fontSize: '0.9rem', marginBottom: '0.5rem' }}>
              <Key size={20} /> YOUR SERVICE START OTP
            </div>
            <div style={{ fontSize: '3rem', fontWeight: 900, letterSpacing: '0.25em', color: '#1e40af', margin: '0.25rem 0' }}>
              {serviceOtp || '----'}
            </div>
            <p style={{ fontSize: '0.85rem', color: '#1e40af', fontWeight: 600, margin: 0 }}>
              🔒 Share this 4-digit OTP with your specialist when they arrive at your home to start your session.
            </p>
          </div>

          <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', textAlign: 'center' }}>
            Status: <strong>Provider Arriving • Payment Pending After Completion</strong>
          </div>

          {/* Cancel Booking Button for Accepted booking */}
          <div style={{ marginTop: '1.5rem', paddingTop: '1.25rem', borderTop: '1px solid var(--border)' }}>
            <button
              type="button"
              id="cancel-booking-btn"
              onClick={() => {
                setCancellationReasonInput('Need to reschedule');
                setCancelError('');
                setShowCancelModal(true);
              }}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.5rem',
                padding: '0.75rem 1rem',
                borderRadius: '12px',
                fontWeight: 700,
                fontSize: '0.925rem',
                border: '1.5px solid #ef4444',
                color: '#dc2626',
                backgroundColor: '#fef2f2',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
            >
              <XCircle size={18} /> Cancel Booking
            </button>
          </div>
        </div>
      )}

      {/* =========================================================================
          STATE 3: SERVICE IN PROGRESS
         ========================================================================= */}
      {isInProgress && (
        <div className="card" style={{ padding: '2.5rem', border: '2px solid #0284c7' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.5rem', color: '#0369a1' }}>
            <Play size={32} />
            <div>
              <h2 style={{ fontSize: '1.35rem', fontWeight: 800 }}>Service Session In Progress</h2>
              <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', margin: 0 }}>Specialist verified OTP and started your session.</p>
            </div>
          </div>

          <div style={{ backgroundColor: '#f0f9ff', padding: '1.25rem', borderRadius: '12px', border: '1px solid #bae6fd', marginBottom: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem', fontSize: '0.9rem' }}>
              <span>Requested Service:</span>
              <strong>{serviceName}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem', fontSize: '0.9rem' }}>
              <span>Started Timestamp:</span>
              <strong>{serviceStartedAt ? new Date(serviceStartedAt).toLocaleTimeString() : 'In Progress'}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem' }}>
              <span>Payment Status:</span>
              <strong style={{ color: '#d97706' }}>Due After Service Completion (₹{pricing?.totalAmount})</strong>
            </div>
          </div>

          <div style={{ backgroundColor: '#fffbeb', border: '1px solid #fde68a', borderRadius: '12px', padding: '0.85rem 1rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap' }}>
            <div style={{ fontSize: '0.85rem', color: '#92400e' }}>
              <strong>🔒 Active Service Session:</strong> Service has started after OTP verification. Direct cancellation is locked.
            </div>
            <Link
              to="/support"
              className="btn btn-outline btn-sm"
              style={{ fontSize: '0.75rem', fontWeight: 700, borderColor: '#d97706', color: '#b45309' }}
            >
              <HelpCircle size={14} style={{ display: 'inline', marginRight: '0.25rem' }} /> Contact Support
            </Link>
          </div>
        </div>
      )}

      {/* =========================================================================
          STATE 4: SERVICE COMPLETED -> PAYMENT DUE (Pay Now button)
         ========================================================================= */}
      {isCompletedPendingPayment && !isPaid && (
        <div className="card" style={{ padding: '2.5rem', border: '2px solid #eab308' }}>
          <div style={{ textAlign: 'center', marginBottom: '1.75rem' }}>
            <CheckCircle2 size={52} color="#ca8a04" style={{ margin: '0 auto 0.75rem' }} />
            <h2 style={{ fontSize: '1.5rem', fontWeight: 800, color: '#854d0e' }}>Service Completed!</h2>
            <p style={{ fontSize: '0.95rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
              Your specialist has marked the service session as finished. Please complete your payment below.
            </p>
          </div>

          <div style={{ backgroundColor: '#fffbeb', border: '1px solid #fde68a', padding: '1.5rem', borderRadius: '16px', marginBottom: '1.75rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
              <span style={{ fontWeight: 600, color: '#92400e' }}>Service Amount Due:</span>
              <span style={{ fontSize: '1.75rem', fontWeight: 900, color: '#b45309' }}>₹{pricing?.totalAmount}</span>
            </div>
            <div style={{ fontSize: '0.8rem', color: '#92400e', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <ShieldCheck size={16} /> 100% Secure Payment via Razorpay Gateway (UPI, Cards, NetBanking)
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowPaymentModal(true)}
            className="btn btn-primary btn-lg"
            style={{ width: '100%', fontSize: '1.1rem', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', boxShadow: '0 4px 14px rgba(2, 132, 199, 0.4)' }}
          >
            <CreditCard size={22} /> PAY ₹{pricing?.totalAmount} NOW
          </button>
        </div>
      )}

      {/* =========================================================================
          STATE 5: PAYMENT COMPLETED & CLOSED
         ========================================================================= */}
      {isPaid && (
        <div className="card" style={{ padding: '2.5rem', textAlign: 'center', border: '2px solid #16a34a' }}>
          <CheckCircle2 size={56} color="#16a34a" style={{ margin: '0 auto 1rem' }} />
          <h2 style={{ fontSize: '1.6rem', fontWeight: 800, color: '#15803d' }}>Payment Successful & Booking Closed!</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.95rem', marginTop: '0.35rem', marginBottom: '1.75rem' }}>
            Thank you for using Vitlojas. Your payment has been verified and settled.
          </p>

          <div style={{ backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0', padding: '1.25rem', borderRadius: '12px', textAlign: 'left', marginBottom: '1.75rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.4rem', fontSize: '0.9rem' }}>
              <span>Total Amount Paid:</span>
              <strong>₹{pricing?.totalAmount}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.4rem', fontSize: '0.9rem' }}>
              <span>Payment Status:</span>
              <strong style={{ color: '#15803d' }}>PAID ✓</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem' }}>
              <span>Completion Time:</span>
              <strong>{serviceCompletedAt ? new Date(serviceCompletedAt).toLocaleString() : 'Completed'}</strong>
            </div>
          </div>

          <Link to="/customer/dashboard" className="btn btn-primary">
            Go to My Dashboard <ArrowRight size={18} />
          </Link>
        </div>
      )}

      {/* =========================================================================
          STATE 6: NO PROVIDERS FOUND / ALL REJECTED
         ========================================================================= */}
      {isNoProvider && (
        <div className="card" style={{ padding: '2.5rem', textAlign: 'center' }}>
          <AlertCircle size={48} color="#dc2626" style={{ margin: '0 auto 1rem' }} />
          <h2 style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-main)' }}>
            No Available Specialist Nearby
          </h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.95rem', marginTop: '0.4rem', marginBottom: '1.75rem' }}>
            We could not find an available verified {categoryName} specialist within 5 km right now. You were <strong>not charged</strong> any fee.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', maxWidth: '360px', margin: '0 auto' }}>
            <button onClick={() => navigate('/book?mode=HOME_VISIT')} className="btn btn-primary">
              🔄 Try Again (Search Home Visit)
            </button>
          </div>
        </div>
      )}

      {/* =========================================================================
          STATE 7: BOOKING CANCELLED BY PATIENT
         ========================================================================= */}
      {isCancelled && (
        <div className="card" style={{ padding: '2.5rem', textAlign: 'center', border: '2px solid #ef4444' }}>
          <div
            style={{
              width: '68px',
              height: '68px',
              borderRadius: '50%',
              backgroundColor: '#fee2e2',
              color: '#dc2626',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 1.25rem',
            }}
          >
            <XCircle size={40} />
          </div>
          <h2 style={{ fontSize: '1.5rem', fontWeight: 800, color: '#991b1b', marginBottom: '0.4rem' }}>
            Your booking request has been cancelled.
          </h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.95rem', marginBottom: '1.75rem' }}>
            {cancellationReason ? `Reason: "${cancellationReason}"` : 'This booking request was cancelled by you.'}
          </p>

          <div
            style={{
              backgroundColor: '#fef2f2',
              border: '1px solid #fecaca',
              padding: '1.25rem',
              borderRadius: '14px',
              textAlign: 'left',
              marginBottom: '2rem',
              maxWidth: '460px',
              margin: '0 auto 2rem',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem', fontSize: '0.9rem' }}>
              <span style={{ color: '#7f1d1d' }}>Status:</span>
              <strong style={{ color: '#dc2626', fontWeight: 700 }}>Cancelled by Patient</strong>
            </div>
            {cancelledAt && (
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem', fontSize: '0.9rem' }}>
                <span style={{ color: '#7f1d1d' }}>Cancelled At:</span>
                <strong style={{ color: '#1f2937' }}>{new Date(cancelledAt).toLocaleString()}</strong>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem' }}>
              <span style={{ color: '#7f1d1d' }}>Cancellation Fee:</span>
              <strong style={{ color: '#16a34a' }}>₹0 (No Charges Incurred)</strong>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '0.85rem', justifyContent: 'center', flexWrap: 'wrap' }}>
            <Link
              to="/customer/dashboard"
              className="btn btn-outline"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700 }}
            >
              <ArrowLeft size={18} /> Return to Home
            </Link>
            <button
              type="button"
              onClick={() => navigate('/book')}
              className="btn btn-primary"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700 }}
            >
              🔄 Book Again
            </button>
          </div>
        </div>
      )}

      {/* Cancellation Confirmation Modal */}
      {showCancelModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: '1rem',
          }}
        >
          <div
            className="card"
            style={{
              maxWidth: '460px',
              width: '100%',
              padding: '2rem',
              borderRadius: '20px',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.2)',
              animation: 'modalSlideUp 0.2s ease-out',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem', color: '#dc2626' }}>
              <div
                style={{
                  width: '42px',
                  height: '42px',
                  borderRadius: '50%',
                  backgroundColor: '#fee2e2',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <AlertCircle size={24} />
              </div>
              <h3 style={{ fontSize: '1.25rem', fontWeight: 800, margin: 0, color: '#111827' }}>
                {isAccepted ? 'Cancel Booking' : 'Cancel Request'}
              </h3>
            </div>

            <p style={{ fontSize: '0.95rem', color: '#4b5563', lineHeight: 1.5, marginBottom: '1.25rem' }}>
              {isAccepted
                ? 'Are you sure you want to cancel this booking? The assigned specialist will be notified immediately.'
                : 'Are you sure you want to cancel this request? We will stop searching for nearby specialists.'}
            </p>

            <div style={{ marginBottom: '1.25rem' }}>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, color: '#374151', marginBottom: '0.4rem' }}>
                Reason for Cancellation (optional):
              </label>
              <select
                value={cancellationReasonInput}
                onChange={(e) => setCancellationReasonInput(e.target.value)}
                style={{
                  width: '100%',
                  padding: '0.65rem 0.75rem',
                  borderRadius: '10px',
                  border: '1px solid #d1d5db',
                  fontSize: '0.875rem',
                  backgroundColor: '#fff',
                  marginBottom: '0.5rem',
                }}
              >
                <option value="Changed my plans">Changed my plans</option>
                <option value="Need to reschedule">Need to reschedule</option>
                <option value="Booked by mistake">Booked by mistake</option>
                <option value="Waiting time too long">Waiting time too long</option>
                <option value="Found alternative care">Found alternative care</option>
                <option value="Other">Other</option>
              </select>

              {cancellationReasonInput === 'Other' && (
                <input
                  type="text"
                  placeholder="Please specify your reason..."
                  onChange={(e) => setCancellationReasonInput(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '0.65rem 0.75rem',
                    borderRadius: '10px',
                    border: '1px solid #d1d5db',
                    fontSize: '0.875rem',
                    marginTop: '0.25rem',
                  }}
                />
              )}
            </div>

            {cancelError && (
              <div
                style={{
                  backgroundColor: '#fef2f2',
                  border: '1px solid #fecaca',
                  color: '#dc2626',
                  padding: '0.65rem 0.85rem',
                  borderRadius: '10px',
                  fontSize: '0.825rem',
                  marginBottom: '1.25rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                }}
              >
                <AlertCircle size={16} /> {cancelError}
              </div>
            )}

            <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => setShowCancelModal(false)}
                disabled={cancelling}
                className="btn btn-outline"
                style={{
                  flex: 1,
                  padding: '0.7rem 1rem',
                  fontWeight: 700,
                  fontSize: '0.9rem',
                }}
              >
                {isAccepted ? 'Keep Booking' : 'Keep Request'}
              </button>
              <button
                type="button"
                id="confirm-cancel-btn"
                onClick={handleConfirmCancel}
                disabled={cancelling}
                style={{
                  flex: 1,
                  padding: '0.7rem 1rem',
                  borderRadius: '10px',
                  backgroundColor: '#dc2626',
                  color: '#fff',
                  border: 'none',
                  fontWeight: 700,
                  fontSize: '0.9rem',
                  cursor: cancelling ? 'not-allowed' : 'pointer',
                  opacity: cancelling ? 0.7 : 1,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.4rem',
                  boxShadow: '0 2px 8px rgba(220, 38, 38, 0.3)',
                }}
              >
                {cancelling ? (
                  <>
                    <RefreshCw size={16} className="spin" /> Cancelling...
                  </>
                ) : isAccepted ? (
                  'Yes, Cancel Booking'
                ) : (
                  'Yes, Cancel Request'
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Razorpay Checkout Modal for Post-Service Payment */}
      {showPaymentModal && (
        <RazorpayCheckoutModal
          bookingId={booking._id}
          bookingNumber={bookingNumber}
          totalAmount={pricing?.totalAmount || 0}
          onSuccess={() => {
            setShowPaymentModal(false);
            fetchLiveStatus();
          }}
          onClose={() => setShowPaymentModal(false)}
        />
      )}
    </div>
  );
};

