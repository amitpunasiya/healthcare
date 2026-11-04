import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Booking } from '../types';
import { StatusBadge } from '../components/StatusBadge';
import {
  Calendar,
  Clock,
  MapPin,
  Key,
  ShieldCheck,
  RefreshCw,
  CreditCard,
  XCircle,
  ExternalLink,
  Activity,
  AlertCircle,
  Phone,
  User,
  ArrowRight,
} from 'lucide-react';
import { RazorpayCheckoutModal } from '../components/payment/RazorpayCheckoutModal';

export const CustomerCurrentBookingsPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [cancellingBookingId, setCancellingBookingId] = useState<string | null>(null);
  const [payingBooking, setPayingBooking] = useState<Booking | null>(null);
  const [showPaymentModal, setShowPaymentModal] = useState(false);

  // Active non-terminal statuses
  const ACTIVE_STATUSES = ['REQUESTED', 'SEARCHING', 'PENDING', 'ACCEPTED', 'IN_PROGRESS', 'PAYMENT_PENDING'];

  const fetchCurrentBookings = useCallback(async () => {
    try {
      // 1. Fetch from /bookings
      const res = await api.get('/bookings');
      if (res.data?.success) {
        const rawList: Booking[] = res.data.bookings || [];
        const activeList = rawList.filter((b) => {
          if (b.status === 'COMPLETED' && b.paymentStatus !== 'PAID') return true;
          return ACTIVE_STATUSES.includes(b.status);
        });

        // 2. Authoritatively fetch live status for any accepted or searching bookings to guarantee fresh OTP
        const hydrated = await Promise.all(
          activeList.map(async (b) => {
            try {
              const liveRes = await api.get(`/bookings/${b._id}/live-status`);
              if (liveRes.data?.success && liveRes.data.booking) {
                return {
                  ...b,
                  ...liveRes.data.booking,
                  // Preserve serviceOtp from live-status response
                  serviceOtp: liveRes.data.booking.serviceOtp || b.serviceOtp,
                };
              }
            } catch {
              // fallback to original booking
            }
            return b;
          })
        );

        setBookings(hydrated);
      }
    } catch (err) {
      console.error('Failed to load current bookings:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (!user) {
      navigate('/auth/login?redirect=/customer/bookings/current');
      return;
    }
    fetchCurrentBookings();

    // Auto-poll every 5 seconds for status synchronization
    const interval = setInterval(fetchCurrentBookings, 5000);
    return () => clearInterval(interval);
  }, [user, fetchCurrentBookings, navigate]);

  const handleCancel = async (bookingId: string) => {
    if (!window.confirm('Are you sure you want to cancel this booking request?')) return;
    setCancellingBookingId(bookingId);
    try {
      const res = await api.patch(`/bookings/${bookingId}/cancel`, {
        cancellationReason: 'Cancelled by patient from Current Bookings page',
      });
      if (res.data?.success) {
        await fetchCurrentBookings();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Could not cancel booking.');
    } finally {
      setCancellingBookingId(null);
    }
  };

  if (loading) {
    return (
      <div className="container" style={{ padding: '4rem 1.5rem', textAlign: 'center' }}>
        <RefreshCw size={32} className="spin" color="var(--primary)" style={{ margin: '0 auto 1rem' }} />
        <p style={{ color: 'var(--text-muted)', fontWeight: 600 }}>Loading your active appointments...</p>
      </div>
    );
  }

  return (
    <div className="container" style={{ padding: '2.5rem 1.25rem', maxWidth: '820px' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.75rem' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <h1 style={{ fontSize: '1.65rem', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>
              Current Bookings
            </h1>
            <span style={{ fontSize: '0.75rem', fontWeight: 800, backgroundColor: '#e0f2fe', color: '#0369a1', padding: '0.15rem 0.55rem', borderRadius: '999px' }}>
              {bookings.length} Active
            </span>
          </div>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginTop: '0.25rem' }}>
            Real-time status, doorstep verification OTP, and specialist details for ongoing sessions
          </p>
        </div>

        <button
          onClick={() => {
            setRefreshing(true);
            fetchCurrentBookings();
          }}
          className="btn btn-outline btn-sm"
          style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontWeight: 700 }}
          title="Refresh bookings"
        >
          <RefreshCw size={14} className={refreshing ? 'spin' : ''} /> Refresh
        </button>
      </div>

      {/* Empty State */}
      {bookings.length === 0 ? (
        <div className="card" style={{ padding: '3.5rem 1.5rem', textAlign: 'center', borderRadius: '20px', border: '1px dashed var(--border)' }}>
          <div style={{ width: '64px', height: '64px', borderRadius: '50%', backgroundColor: '#f0fdf4', color: '#16a34a', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1rem' }}>
            <Calendar size={32} />
          </div>
          <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-main)', marginBottom: '0.5rem' }}>
            No Active Bookings Right Now
          </h3>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', maxWidth: '420px', margin: '0 auto 1.5rem', lineHeight: '1.5' }}>
            You do not have any ongoing healthcare visits or pending service requests. Book a home visit specialist anytime!
          </p>
          <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center' }}>
            <Link to="/book" className="btn btn-primary" style={{ fontWeight: 800, padding: '0.65rem 1.25rem', borderRadius: '10px' }}>
              Book a Home Visit
            </Link>
            <Link to="/customer/bookings/history" className="btn btn-outline" style={{ fontWeight: 700, padding: '0.65rem 1.25rem', borderRadius: '10px' }}>
              View Past Bookings
            </Link>
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {bookings.map((b) => {
            const isSearching = ['REQUESTED', 'SEARCHING', 'PENDING'].includes(b.status);
            const isAccepted = b.status === 'ACCEPTED';
            const isInProgress = b.status === 'IN_PROGRESS';
            const isPaymentPending = b.status === 'COMPLETED' || b.status === 'PAYMENT_PENDING';

            const providerObj: any = b.assignedProvider || b.providerId;
            const providerName = providerObj?.fullName || (b as any).providerContact?.name;
            const providerPhoto = providerObj?.photo || (b as any).providerContact?.photo;
            const providerPhone = providerObj?.phone || (b as any).providerContact?.phone;
            const serviceName = (b.serviceId as any)?.name || 'Healthcare Visit';
            const categoryName = (b.serviceCategoryId as any)?.name || 'Care Service';

            return (
              <div
                key={b._id}
                className="card"
                style={{
                  borderRadius: '18px',
                  padding: '1.35rem',
                  border: isAccepted ? '2px solid #3b82f6' : isPaymentPending ? '2px solid #f59e0b' : '1px solid var(--border)',
                  backgroundColor: 'white',
                  boxShadow: '0 4px 14px rgba(0,0,0,0.04)',
                }}
              >
                {/* Header row: Service & Booking ID & Status */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.85rem' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '0.7rem', fontWeight: 800, backgroundColor: '#f1f5f9', color: '#475569', padding: '0.15rem 0.5rem', borderRadius: '6px' }}>
                        {categoryName}
                      </span>
                      <span style={{ fontSize: '0.8rem', fontWeight: 800, color: '#0284c7' }}>
                        #{b.bookingNumber}
                      </span>
                      {b.bookingPlan && b.bookingPlan !== 'SINGLE' && (
                        <span style={{ fontSize: '0.68rem', fontWeight: 800, backgroundColor: '#f3e8ff', color: '#7c3aed', padding: '0.1rem 0.45rem', borderRadius: '6px' }}>
                          {b.bookingPlan} PLAN
                        </span>
                      )}
                    </div>
                    <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--text-main)', marginTop: '0.35rem', marginBottom: 0 }}>
                      {serviceName}
                    </h3>
                  </div>

                  <StatusBadge status={b.status} />
                </div>

                {/* Details row: Date, Time & Address */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.65rem', padding: '0.85rem', backgroundColor: '#f8fafc', borderRadius: '12px', marginBottom: '1rem', fontSize: '0.825rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                    <Calendar size={15} color="var(--primary)" />
                    <span><strong>Date:</strong> {b.bookingDate}</span>
                  </div>
                  {b.timeSlot?.startTime && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                      <Clock size={15} color="var(--primary)" />
                      <span><strong>Slot:</strong> {b.timeSlot.startTime} - {b.timeSlot.endTime}</span>
                    </div>
                  )}
                  {b.serviceAddress?.addressLine1 && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', gridColumn: '1 / -1' }}>
                      <MapPin size={15} color="#ef4444" style={{ flexShrink: 0 }} />
                      <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        <strong>Address:</strong> {b.serviceAddress.addressLine1}, {b.serviceAddress.city}
                      </span>
                    </div>
                  )}
                </div>

                {/* SEARCHING WAITING STATE */}
                {isSearching && (
                  <div style={{ backgroundColor: '#f0f9ff', border: '1px solid #bae6fd', padding: '1rem 1.15rem', borderRadius: '14px', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                    <div style={{ width: '38px', height: '38px', borderRadius: '50%', backgroundColor: '#e0f2fe', color: '#0284c7', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, animation: 'pulse 1.8s infinite' }}>
                      <RefreshCw size={20} className="spin" />
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: '0.9rem', fontWeight: 800, color: '#0369a1' }}>
                        Matching with nearby verified specialists...
                      </div>
                      <p style={{ fontSize: '0.78rem', color: '#0284c7', margin: '0.15rem 0 0', lineHeight: 1.4 }}>
                        Request sent to healthcare professionals within 5 KM. You will be notified the second a specialist accepts.
                      </p>
                    </div>
                  </div>
                )}

                {/* ACCEPTED STATE WITH CRITICAL START OTP PERSISTENCE */}
                {isAccepted && (
                  <div style={{ marginBottom: '1rem' }}>
                    {/* Provider Info Card */}
                    {providerName && (
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.75rem 1rem', backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '12px', marginBottom: '0.75rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                          {providerPhoto ? (
                            <img src={providerPhoto} alt={providerName} style={{ width: '42px', height: '42px', borderRadius: '50%', objectFit: 'cover', border: '2px solid #16a34a' }} />
                          ) : (
                            <div style={{ width: '42px', height: '42px', borderRadius: '50%', backgroundColor: '#dcfce7', color: '#16a34a', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800 }}>
                              <User size={20} />
                            </div>
                          )}
                          <div>
                            <div style={{ fontSize: '0.92rem', fontWeight: 800, color: '#14532d', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                              <span>{providerName}</span>
                              <span style={{ fontSize: '0.65rem', backgroundColor: '#bbf7d0', color: '#166534', padding: '0.1rem 0.35rem', borderRadius: '4px' }}>VERIFIED ✓</span>
                            </div>
                            <span style={{ fontSize: '0.75rem', color: '#15803d' }}>
                              Specialist is on the way to your doorstep
                            </span>
                          </div>
                        </div>

                        {providerPhone && (
                          <a
                            href={`tel:${providerPhone}`}
                            className="btn btn-outline btn-sm"
                            style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', color: '#16a34a', borderColor: '#16a34a', fontWeight: 700 }}
                          >
                            <Phone size={13} /> Call
                          </a>
                        )}
                      </div>
                    )}

                    {/* High-Visibility Authoritative OTP Box */}
                    <div
                      style={{
                        backgroundColor: '#eff6ff',
                        border: '2px dashed #2563eb',
                        borderRadius: '14px',
                        padding: '1.25rem 1.5rem',
                        textAlign: 'center',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem', color: '#1d4ed8', fontSize: '0.8rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                        <Key size={16} /> Doorstep Verification Start OTP
                      </div>
                      <div style={{ fontSize: '2.5rem', fontWeight: 900, letterSpacing: '0.25em', color: '#1e40af', margin: '0.2rem 0' }}>
                        {b.serviceOtp || '----'}
                      </div>
                      <p style={{ fontSize: '0.78rem', color: '#1e40af', fontWeight: 600, margin: 0 }}>
                        🔒 Share this 4-digit code ONLY when the specialist reaches your doorstep to start the treatment.
                      </p>
                    </div>
                  </div>
                )}

                {/* IN PROGRESS STATE */}
                {isInProgress && (
                  <div style={{ backgroundColor: '#ecfdf5', border: '1px solid #a7f3d0', padding: '1rem', borderRadius: '12px', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <div style={{ width: '36px', height: '36px', borderRadius: '50%', backgroundColor: '#d1fae5', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Activity size={20} />
                    </div>
                    <div>
                      <div style={{ fontSize: '0.9rem', fontWeight: 800, color: '#065f46' }}>
                        Service Session In Progress
                      </div>
                      <p style={{ fontSize: '0.78rem', color: '#047857', margin: 0 }}>
                        OTP was verified successfully. The healthcare session is actively being delivered.
                      </p>
                    </div>
                  </div>
                )}

                {/* PAYMENT PENDING STATE */}
                {isPaymentPending && (
                  <div style={{ backgroundColor: '#fffbeb', border: '1px solid #fde68a', padding: '1rem', borderRadius: '12px', marginBottom: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
                    <div>
                      <div style={{ fontSize: '0.9rem', fontWeight: 800, color: '#92400e' }}>
                        Service Completed • Payment Due
                      </div>
                      <p style={{ fontSize: '0.78rem', color: '#b45309', margin: '0.15rem 0 0' }}>
                        Total Payable: <strong>₹{b.pricing?.totalAmount || 450}</strong>
                      </p>
                    </div>
                    <button
                      onClick={() => {
                        setPayingBooking(b);
                        setShowPaymentModal(true);
                      }}
                      className="btn btn-primary btn-sm"
                      style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontWeight: 800, backgroundColor: '#d97706', borderColor: '#d97706' }}
                    >
                      <CreditCard size={15} /> Pay Now (₹{b.pricing?.totalAmount || 450})
                    </button>
                  </div>
                )}

                {/* Card Actions Footer */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid #f1f5f9', paddingTop: '0.85rem', marginTop: '0.5rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div style={{ fontSize: '0.825rem', color: '#64748b' }}>
                    Total Amount: <strong style={{ color: 'var(--text-main)', fontSize: '1rem' }}>₹{b.pricing?.totalAmount || 450}</strong>
                  </div>

                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    {/* Live Dispatch / Tracking Button */}
                    <button
                      onClick={() => navigate(`/booking-live/${b._id}`)}
                      className="btn btn-primary btn-sm"
                      style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontWeight: 700 }}
                    >
                      <ExternalLink size={14} /> Live Status / Radar
                    </button>

                    {/* Details Page Link */}
                    <Link
                      to={`/bookings/${b._id}`}
                      className="btn btn-outline btn-sm"
                      style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}
                    >
                      Details <ArrowRight size={13} />
                    </Link>

                    {/* Cancel Request (allowed before service starts) */}
                    {(isSearching || isAccepted) && (
                      <button
                        onClick={() => handleCancel(b._id)}
                        disabled={cancellingBookingId === b._id}
                        className="btn btn-outline btn-sm"
                        style={{ color: '#dc2626', borderColor: '#fee2e2', backgroundColor: '#fff5f5', fontWeight: 700 }}
                      >
                        {cancellingBookingId === b._id ? 'Cancelling...' : 'Cancel'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Razorpay Payment Modal */}
      {showPaymentModal && payingBooking && (
        <RazorpayCheckoutModal
          bookingId={payingBooking._id}
          bookingNumber={payingBooking.bookingNumber || `BK-${payingBooking._id.slice(-6).toUpperCase()}`}
          totalAmount={payingBooking.pricing?.totalAmount || 450}
          onClose={() => setShowPaymentModal(false)}
          onSuccess={() => {
            setShowPaymentModal(false);
            fetchCurrentBookings();
          }}
        />
      )}
    </div>
  );
};
export default CustomerCurrentBookingsPage;
