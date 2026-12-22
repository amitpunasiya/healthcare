import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Booking } from '../types';
import { StatusBadge } from '../components/StatusBadge';
import { RazorpayCheckoutModal } from '../components/payment/RazorpayCheckoutModal';
import { LiveTrackingWebCard } from '../components/LiveTrackingWebCard';
import { AssignedProfessionalCard } from '../components/AssignedProfessionalCard';
import { Calendar, Clock, MapPin, Repeat, ArrowLeft, XCircle, ShieldCheck, UserCheck, Activity, Star, User } from 'lucide-react';
import { getProviderPhotoUrl } from '../utils/photoUtils';

export const BookingDetailsPage: React.FC = () => {
  const { user } = useAuth();
  const { bookingId } = useParams<{ bookingId: string }>();
  const [booking, setBooking] = useState<Booking | null>(null);
  const [childSessions, setChildSessions] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState(false);
  const [showCheckoutModal, setShowCheckoutModal] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelPreviewLoading, setCancelPreviewLoading] = useState(false);
  const [cancelPreview, setCancelPreview] = useState<any>(null);
  const [selectedCancelReason, setSelectedCancelReason] = useState('Change of plans / no longer needed');
  const [customCancelNote, setCustomCancelNote] = useState('');
  const navigate = useNavigate();

  const fetchDetails = async () => {
    try {
      const res = await api.get(`/bookings/${bookingId}`);
      if (res.data.success) {
        setBooking(res.data.booking);
        if (res.data.childSessions) {
          setChildSessions(res.data.childSessions);
        }
      }
    } catch (err) {
      console.error('Failed to load booking details', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!user) {
      navigate(`/auth/login?redirect=/bookings/${bookingId}`);
      return;
    }
    if (bookingId) fetchDetails();
  }, [user, bookingId]);

  const openCancelModal = async () => {
    setShowCancelModal(true);
    setCancelPreviewLoading(true);
    try {
      const res = await api.get(`/policies/booking/${bookingId}/cancellation-preview`);
      if (res.data?.success) {
        setCancelPreview(res.data);
        if (Array.isArray(res.data.cancellationReasons) && res.data.cancellationReasons.length > 0) {
          setSelectedCancelReason(res.data.cancellationReasons[0]);
        }
      }
    } catch (err) {
      setCancelPreview(null);
    } finally {
      setCancelPreviewLoading(false);
    }
  };

  const handleConfirmCancelBooking = async () => {
    const finalReason =
      selectedCancelReason === 'Other reason' && customCancelNote.trim()
        ? customCancelNote.trim()
        : customCancelNote.trim()
        ? `${selectedCancelReason} — ${customCancelNote.trim()}`
        : selectedCancelReason;

    setCancelling(true);
    try {
      const res = await api.patch(`/bookings/${bookingId}/cancel`, {
        cancellationReason: finalReason || 'Cancelled by user from booking details page',
      });
      if (res.data.success) {
        setShowCancelModal(false);
        fetchDetails();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to cancel booking');
    } finally {
      setCancelling(false);
    }
  };

  if (loading) {
    return <div className="container" style={{ padding: '4rem 1.5rem', textAlign: 'center' }}>Loading appointment record...</div>;
  }

  if (!booking) {
    return <div className="container" style={{ padding: '4rem 1.5rem', textAlign: 'center' }}>Booking record not found or access denied.</div>;
  }

  return (
    <div className="container" style={{ padding: '3.5rem 1.5rem', maxWidth: '950px' }}>
      <button onClick={() => navigate(-1)} className="btn btn-outline btn-sm" style={{ marginBottom: '1.5rem', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
        <ArrowLeft size={16} /> Back to Bookings
      </button>

      {/* Header Banner */}
      <div className="card" style={{ padding: '2rem', marginBottom: '2rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem', marginBottom: '1rem' }}>
          <div>
            <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: 700 }}>
              BOOKING REFERENCE
            </span>
            <h1 style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--text-main)', marginTop: '0.1rem' }}>
              #{booking.bookingNumber}
            </h1>
          </div>

          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <StatusBadge status={booking.bookingSource} />
            <StatusBadge status={booking.status} />
            {booking.isRecurringParent && (
              <span className="badge badge-manual" style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                <Repeat size={12} /> RECURRING PLAN ({booking.planStatus || 'ACTIVE'})
              </span>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', gap: '2rem', flexWrap: 'wrap', fontSize: '0.9rem', color: 'var(--text-muted)' }}>
          <span><strong>Service Mode:</strong> {booking.serviceMode.replace('_', ' ')}</span>
          <span><strong>Engagement Type:</strong> {booking.engagementType.replace('_', ' ')}</span>
          <span><strong>Created On:</strong> {new Date(booking.createdAt).toLocaleDateString()}</span>
        </div>

        {booking.status === 'REJECTED' && (
          <div style={{ marginTop: '1.25rem', backgroundColor: '#fff1f2', border: '1.5px solid #fecdd3', padding: '1.25rem', borderRadius: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', color: '#dc2626', fontWeight: 800, fontSize: '1.1rem', marginBottom: '0.35rem' }}>
              ❌ Request Rejected
            </div>
            <p style={{ color: '#475569', fontSize: '0.95rem', margin: '0.25rem 0 0.75rem 0' }}>
              {typeof booking.providerId === 'object' && (booking.providerId as any)?.fullName
                ? `${(booking.providerId as any).fullName} has rejected your booking request.`
                : 'The specialist has rejected your booking request.'}
              {booking.rejectionReason && (
                <span style={{ display: 'block', fontStyle: 'italic', color: '#b91c1c', marginTop: '0.25rem' }}>
                  Reason: "{booking.rejectionReason}"
                </span>
              )}
            </p>

            <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-main)', marginBottom: '0.75rem' }}>
              What would you like to do?
            </div>

            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
              <button
                onClick={() => {
                  const srvId = typeof booking.serviceId === 'object' ? (booking.serviceId as any)?._id : booking.serviceId;
                  const rejProvId = typeof booking.providerId === 'object' ? (booking.providerId as any)?._id : booking.providerId;
                  navigate(`/book/${srvId}`, {
                    state: {
                      excludeProviderIds: rejProvId ? [rejProvId] : [],
                      rebookedFromBookingId: booking._id,
                      bookingFor: booking.bookingFor,
                      patientType: booking.patientType,
                      preferredProviderGender: booking.preferredProviderGender,
                    },
                  });
                }}
                className="btn btn-primary"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.875rem' }}
              >
                Find Available Provider (5 KM)
              </button>

              <button
                onClick={() => {
                  const srvId = typeof booking.serviceId === 'object' ? (booking.serviceId as any)?._id : booking.serviceId;
                  navigate(`/book/${srvId}?showPrevious=true`, {
                    state: {
                      rebookedFromBookingId: booking._id,
                      bookingFor: booking.bookingFor,
                      patientType: booking.patientType,
                      preferredProviderGender: booking.preferredProviderGender,
                    },
                  });
                }}
                className="btn btn-outline"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.875rem' }}
              >
                Choose From Previously Booked
              </button>
            </div>
          </div>
        )}

        {['COMPLETED', 'PAID', 'CANCELLED'].includes(booking.status) && (
          <div style={{ marginTop: '1.25rem' }}>
            <button
              onClick={() => {
                const srvId = typeof booking.serviceId === 'object' ? (booking.serviceId as any)?._id : booking.serviceId;
                const provId = typeof booking.providerId === 'object' ? (booking.providerId as any)?._id : booking.providerId;
                navigate(`/book/${srvId}`, {
                  state: {
                    rebookedFromBookingId: booking._id,
                    preselectedProviderId: provId,
                    bookingFor: booking.bookingFor,
                    patientType: booking.patientType,
                    preferredProviderGender: booking.preferredProviderGender,
                  },
                });
              }}
              className="btn btn-primary"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.9rem' }}
            >
              <Repeat size={16} /> Book Again
            </button>
          </div>
        )}
      </div>

      {/* Real-time Specialist Tracking Card */}
      {['ACCEPTED', 'IN_PROGRESS'].includes(booking.status) && (
        <LiveTrackingWebCard
          bookingId={booking._id}
          bookingStatus={booking.status}
          serviceOtp={booking.serviceOtp}
          destinationAddress={booking.serviceAddress}
        />
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '2rem' }}>
        {/* Left Column: Service, Provider/Clinic & Location */}
        <div>
          <div className="card" style={{ marginBottom: '1.5rem' }}>
            <h3 style={{ fontSize: '1.15rem', fontWeight: 700, marginBottom: '1rem', borderBottom: '1px solid var(--border)', paddingBottom: '0.5rem' }}>
              Service Details
            </h3>

            <div style={{ fontSize: '0.925rem', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
              <div><strong>Service Name:</strong> {booking.serviceId?.name || 'Healthcare Service'}</div>
              <div><strong>Base Price:</strong> ₹{booking.pricing?.baseFee}</div>
              <div><strong>Duration:</strong> {booking.serviceId?.durationMinutes || 45} mins per session</div>
              {booking.serviceId?.prepInstructions && (
                <div style={{ background: '#fffbeb', padding: '0.65rem', borderRadius: '6px', color: '#92400e', fontSize: '0.825rem' }}>
                  <strong>Prep:</strong> {booking.serviceId.prepInstructions}
                </div>
              )}

              {/* Multi-Test Diagnostic Items Breakdown */}
              {(booking as any).items && (booking as any).items.length > 0 && (
                <div style={{ marginTop: '0.5rem', paddingTop: '0.5rem', borderTop: '1px solid #f1f5f9' }}>
                  <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                    Ordered Diagnostic Tests ({(booking as any).items.length}):
                  </span>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '4px' }}>
                    {(booking as any).items.map((it: any, idx: number) => (
                      <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', padding: '2px 0' }}>
                        <span>• {it.name}</span>
                        <strong>₹{it.price}</strong>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* WHO IS COMING — Verified Assigned Healthcare Professional (Individual Provider, Team Member, or Lab Phlebotomist) */}
          <AssignedProfessionalCard booking={booking} />

          <div className="card" style={{ marginBottom: '1.5rem' }}>
            <h3 style={{ fontSize: '1.15rem', fontWeight: 700, marginBottom: '1rem', borderBottom: '1px solid var(--border)', paddingBottom: '0.5rem' }}>
              Patient & Delivery Address
            </h3>

            <div style={{ fontSize: '0.9rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <div><strong>Patient Name:</strong> {booking.customerDetails?.name}</div>
              {booking.bookingFor && (
                <div>
                  <strong>Booking For:</strong>{' '}
                  <span style={{ fontWeight: 600, color: 'var(--text-main)' }}>
                    {booking.bookingFor === 'SELF' ? 'Myself' : 'Someone Else (Family Member / Other Person)'}
                  </span>
                </div>
              )}
              {booking.patientType && (
                <div>
                  <strong>Patient's Gender:</strong>{' '}
                  <span style={{ fontWeight: 600, color: '#0284c7' }}>
                    {booking.patientType === 'CHILD' ? 'Child Patient 🧒' : booking.patientType === 'FEMALE' ? 'Female Patient 👩' : 'Male Patient 👨'}
                  </span>
                </div>
              )}
              {booking.preferredProviderGender && booking.preferredProviderGender !== 'NO_PREFERENCE' && (
                <div>
                  <strong>Required Provider:</strong>{' '}
                  <span style={{ fontWeight: 600, color: '#0d9488' }}>
                    {booking.preferredProviderGender === 'FEMALE' ? 'Female Provider 👩‍⚕️' : 'Male Provider 👨‍⚕️'}
                  </span>
                </div>
              )}
              <div><strong>Contact Phone:</strong> {booking.customerDetails?.phone}</div>
              {booking.customerDetails?.email && <div><strong>Email:</strong> {booking.customerDetails.email}</div>}

              {booking.serviceAddress && (
                <div style={{ marginTop: '0.5rem', paddingTop: '0.5rem', borderTop: '1px solid var(--border)' }}>
                  <strong>Home Visit Address:</strong>
                  <p style={{ color: 'var(--text-muted)' }}>
                    {booking.serviceAddress.addressLine1}, {booking.serviceAddress.city}, {booking.serviceAddress.state} - {booking.serviceAddress.pincode}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Pricing & Status Timeline */}
        <div>
          <div className="card" style={{ marginBottom: '1.5rem' }}>
            <h3 style={{ fontSize: '1.15rem', fontWeight: 700, marginBottom: '1rem', borderBottom: '1px solid var(--border)', paddingBottom: '0.5rem' }}>
              Financial Summary
            </h3>

            <div style={{ fontSize: '0.9rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Service Fee:</span>
                <span>₹{booking.pricing?.baseFee}</span>
              </div>
              {booking.pricing?.homeCollectionFee > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Home Collection Fee:</span>
                  <span>₹{booking.pricing.homeCollectionFee}</span>
                </div>
              )}
              <div style={{ borderTop: '1px solid var(--border)', paddingTop: '0.5rem', display: 'flex', justifyContent: 'space-between', fontSize: '1.15rem', fontWeight: 800 }}>
                <span>Total Amount:</span>
                <span style={{ color: 'var(--primary)' }}>₹{booking.pricing?.totalAmount}</span>
              </div>

              {booking.status === 'PENDING' && (
                <button
                  onClick={() => setShowCheckoutModal(true)}
                  className="btn btn-primary"
                  style={{ marginTop: '1rem', width: '100%' }}
                >
                  Pay ₹{booking.pricing?.totalAmount} Now via Razorpay
                </button>
              )}
            </div>
          </div>

          <div className="card">
            <h3 style={{ fontSize: '1.15rem', fontWeight: 700, marginBottom: '1rem', borderBottom: '1px solid var(--border)', paddingBottom: '0.5rem' }}>
              Status History Timeline
            </h3>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {booking.statusHistory?.map((h, idx) => (
                <div key={idx} style={{ padding: '0.5rem 0.75rem', backgroundColor: '#f8fafc', borderRadius: '6px', borderLeft: '3px solid var(--primary)', fontSize: '0.85rem' }}>
                  <div style={{ fontWeight: 700 }}>{h.status}</div>
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.775rem' }}>
                    {new Date(h.timestamp).toLocaleString()} {h.notes && `— ${h.notes}`}
                  </div>
                </div>
              ))}
            </div>

            {/* Booking Policy Snapshot Info */}
            <div
              data-testid="booking-details-policy-box"
              style={{
                marginTop: '1.25rem',
                padding: '0.85rem 1rem',
                backgroundColor: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '10px',
                fontSize: '0.78rem',
                color: '#334155',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', marginBottom: '0.35rem', flexWrap: 'wrap' }}>
                <strong style={{ color: '#0369a1' }}>Applicable Cancellation &amp; Refund Policy</strong>
                <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#0369a1', backgroundColor: '#e0f2fe', padding: '0.1rem 0.45rem', borderRadius: '999px' }}>
                  v{(booking as any).policySnapshot?.cancellationPolicyVersion || '1.0'}
                </span>
              </div>
              <p style={{ margin: '0 0 0.45rem', color: '#475569', lineHeight: 1.45 }}>
                {(booking as any).policySnapshot?.summary ||
                  'Free cancellation (₹0) before provider acceptance. Clear charges apply after acceptance until provider arrival.'}
              </p>
              <Link
                to={user?.role === 'PROVIDER' ? '/provider/policies' : '/customer/policies'}
                style={{ color: '#0284c7', fontWeight: 700, textDecoration: 'underline', fontSize: '0.76rem' }}
              >
                View Full Vitlojas Policies →
              </Link>
            </div>

            {['REQUESTED', 'SEARCHING', 'PENDING', 'ACCEPTED'].includes(booking.status) && (
              (booking as any).providerArrivedAt && user?.role === 'CUSTOMER' ? (
                <div
                  data-testid="booking-arrived-cancel-disabled"
                  style={{
                    marginTop: '1rem',
                    padding: '0.9rem 1rem',
                    backgroundColor: '#fffbeb',
                    border: '1px solid #fcd34d',
                    borderRadius: '10px',
                    fontSize: '0.82rem',
                    color: '#92400e',
                  }}
                >
                  <strong>Provider Arrived at Location:</strong> Normal cancellation is disabled once your provider has arrived. If the provider did not actually arrive or you face any issue, you can still raise a complaint and request a refund.
                  <div style={{ marginTop: '0.6rem' }}>
                    <Link
                      to="/complaints"
                      className="btn btn-outline btn-sm"
                      style={{ borderColor: '#d97706', color: '#b45309', fontSize: '0.78rem', width: '100%', justifyContent: 'center' }}
                    >
                      Report Non-Arrival / Raise Complaint
                    </Link>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  data-testid="open-cancel-booking-modal-btn"
                  onClick={openCancelModal}
                  disabled={cancelling}
                  className="btn btn-danger btn-sm"
                  style={{ width: '100%', marginTop: '1rem', justifyContent: 'center' }}
                >
                  <XCircle size={16} /> {cancelling ? 'Cancelling...' : 'Cancel Booking'}
                </button>
              )
            )}

            {booking.status === 'CANCELLED' && (
              <div style={{ marginTop: '1.5rem', padding: '1rem', backgroundColor: '#fef2f2', border: '1px solid #fecaca', borderRadius: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#dc2626', fontWeight: 700, marginBottom: '0.4rem', fontSize: '0.9rem' }}>
                  <XCircle size={18} /> {booking.cancelledByRole === 'CUSTOMER' ? 'Cancelled by Patient' : 'Booking Cancelled'}
                </div>
                {booking.cancelledAt && (
                  <div style={{ fontSize: '0.8rem', color: '#7f1d1d', marginBottom: '0.25rem' }}>
                    Cancelled on: <strong>{new Date(booking.cancelledAt).toLocaleString()}</strong>
                  </div>
                )}
                {booking.cancellationReason && (
                  <div style={{ fontSize: '0.8rem', color: '#4b5563', marginBottom: '0.25rem' }}>
                    Reason: <em>{booking.cancellationReason}</em>
                  </div>
                )}
                <div style={{ fontSize: '0.78rem', color: '#16a34a', fontWeight: 600 }}>
                  ✓ ₹0 Cancellation Fee Charged
                </div>
              </div>
            )}

            {booking.status === 'IN_PROGRESS' && (
              <div style={{ marginTop: '1.5rem', padding: '0.85rem 1rem', backgroundColor: '#fffbeb', border: '1px solid #fde68a', borderRadius: '10px', fontSize: '0.825rem', color: '#92400e' }}>
                🔒 <strong>Active Service Session:</strong> Service has started after OTP verification. Direct cancellation is locked.
                <div style={{ marginTop: '0.5rem' }}>
                  <Link to="/support" className="btn btn-outline btn-sm" style={{ borderColor: '#d97706', color: '#b45309', fontSize: '0.75rem', width: '100%', justifyContent: 'center' }}>
                    Contact Support
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* If Master Recurring Plan: Child Sessions Table */}
      {booking.isRecurringParent && (
        <div className="card" style={{ marginTop: '2rem' }}>
          <h3 style={{ fontSize: '1.25rem', fontWeight: 700, marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Repeat size={20} color="var(--primary)" /> Scheduled Child Sessions ({childSessions.length})
          </h3>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginBottom: '1.25rem' }}>
            Recurring Schedule: <strong>{booking.recurringConfig?.frequency}</strong> for <strong>{booking.recurringConfig?.durationWeeks} Weeks</strong>.
          </p>

          {childSessions.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>No child sessions generated yet.</div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
                <thead>
                  <tr style={{ backgroundColor: '#f1f5f9', textAlign: 'left' }}>
                    <th style={{ padding: '0.65rem 1rem' }}>Session #</th>
                    <th style={{ padding: '0.65rem 1rem' }}>Date</th>
                    <th style={{ padding: '0.65rem 1rem' }}>Time Slot</th>
                    <th style={{ padding: '0.65rem 1rem' }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {childSessions.map((s) => (
                    <tr key={s._id} style={{ borderBottom: '1px solid var(--border)' }}>
                      <td style={{ padding: '0.65rem 1rem', fontWeight: 700 }}>#{s.bookingNumber}</td>
                      <td style={{ padding: '0.65rem 1rem' }}>{s.bookingDate}</td>
                      <td style={{ padding: '0.65rem 1rem' }}>{s.timeSlot?.startTime} - {s.timeSlot?.endTime}</td>
                      <td style={{ padding: '0.65rem 1rem' }}>
                        <StatusBadge status={s.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {showCancelModal && booking && (
        <div
          className="modal-overlay"
          data-testid="cancel-confirmation-modal"
          onClick={() => !cancelling && setShowCancelModal(false)}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.55)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
            zIndex: 1000,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '18px',
              maxWidth: '520px',
              width: '100%',
              padding: '1.5rem',
              maxHeight: '90vh',
              overflowY: 'auto',
              boxShadow: '0 20px 50px rgba(15, 23, 42, 0.25)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 900, color: '#0f172a' }}>
                Cancellation Confirmation
              </h3>
              <button
                type="button"
                onClick={() => setShowCancelModal(false)}
                style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: '#64748b' }}
              >
                ✕
              </button>
            </div>

            {cancelPreviewLoading ? (
              <div style={{ padding: '2rem', textAlign: 'center', color: '#64748b', fontSize: '0.88rem' }}>
                Checking cancellation charges &amp; refund eligibility...
              </div>
            ) : (
              <>
                {/* Charge & Refund Breakdown Box */}
                <div
                  style={{
                    backgroundColor: cancelPreview?.canCancelNormally === false ? '#fffbeb' : '#f8fafc',
                    border: `1px solid ${cancelPreview?.canCancelNormally === false ? '#fcd34d' : '#e2e8f0'}`,
                    borderRadius: '12px',
                    padding: '1rem',
                    marginBottom: '1rem',
                    fontSize: '0.84rem',
                  }}
                >
                  {cancelPreview?.canCancelNormally === false ? (
                    <div style={{ color: '#92400e', lineHeight: 1.5 }}>
                      <strong>Normal Cancellation Unavailable:</strong>{' '}
                      {cancelPreview.blockReason}
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span style={{ color: '#475569' }}>Applicable Cancellation Charge:</span>
                        <strong style={{ color: (cancelPreview?.cancellationCharge || 0) === 0 ? '#15803d' : '#dc2626' }}>
                          ₹{cancelPreview?.cancellationCharge ?? 0}
                          {cancelPreview?.beforeProviderAcceptance ? ' (Free before acceptance)' : ''}
                        </strong>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span style={{ color: '#475569' }}>Refund Eligibility:</span>
                        <strong style={{ color: '#0f172a' }}>
                          {cancelPreview?.isPaidOnline
                            ? cancelPreview?.refundEligible
                              ? `Eligible — ₹${cancelPreview.refundAmount} (${cancelPreview.refundPercentage}%)`
                              : 'Not Eligible'
                            : 'No advance paid (₹0 due)'}
                        </strong>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
                        <span style={{ color: '#475569' }}>Expected Refund Time:</span>
                        <strong style={{ color: '#0369a1', textAlign: 'right' }}>
                          {cancelPreview?.expectedRefundProcessingTime || '3–5 business days'}
                        </strong>
                      </div>
                      <p style={{ margin: '0.35rem 0 0', fontSize: '0.78rem', color: '#475569', borderTop: '1px dashed #cbd5e1', paddingTop: '0.45rem' }}>
                        {cancelPreview?.policyNotes || 'Cancellation follows the Vitlojas Cancellation & Refund Policy active at booking time.'}
                      </p>
                    </div>
                  )}
                </div>

                {cancelPreview?.canCancelNormally !== false ? (
                  <>
                    <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 800, color: '#0f172a', marginBottom: '0.4rem' }}>
                      Select Cancellation Reason *
                    </label>
                    <select
                      value={selectedCancelReason}
                      onChange={(e) => setSelectedCancelReason(e.target.value)}
                      className="form-input"
                      style={{ marginBottom: '0.75rem', width: '100%' }}
                    >
                      {(
                        cancelPreview?.cancellationReasons || [
                          'Change of plans / no longer needed',
                          'Booked by mistake or wrong time slot',
                          'Need to reschedule to another date/time',
                          'Provider delayed / taking too long',
                          'Other reason',
                        ]
                      ).map((r: string) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>

                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#475569', marginBottom: '0.35rem' }}>
                      Additional Details (Optional)
                    </label>
                    <textarea
                      rows={2}
                      value={customCancelNote}
                      onChange={(e) => setCustomCancelNote(e.target.value)}
                      placeholder="Optional note for Vitlojas support..."
                      className="form-input"
                      style={{ width: '100%', marginBottom: '1rem' }}
                    />

                    <div style={{ display: 'flex', gap: '0.65rem', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={() => setShowCancelModal(false)}
                        className="btn btn-outline btn-sm"
                        disabled={cancelling}
                      >
                        Keep Booking
                      </button>
                      <button
                        type="button"
                        data-testid="confirm-cancel-booking-btn"
                        onClick={handleConfirmCancelBooking}
                        disabled={cancelling}
                        className="btn btn-danger btn-sm"
                      >
                        {cancelling ? 'Cancelling...' : 'Confirm Cancellation'}
                      </button>
                    </div>
                  </>
                ) : (
                  <div style={{ display: 'flex', gap: '0.65rem', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      onClick={() => setShowCancelModal(false)}
                      className="btn btn-outline btn-sm"
                    >
                      Close
                    </button>
                    <Link to="/complaints" className="btn btn-primary btn-sm">
                      Report Non-Arrival / Raise Complaint
                    </Link>
                  </div>
                )}

                <div style={{ marginTop: '0.9rem', paddingTop: '0.75rem', borderTop: '1px solid #f1f5f9', fontSize: '0.76rem', color: '#64748b', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <span>Provider did not arrive?</span>
                  <Link to="/complaints" style={{ color: '#0284c7', fontWeight: 700, textDecoration: 'underline' }}>
                    Raise Complaint &amp; Refund Request →
                  </Link>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {showCheckoutModal && booking && (
        <RazorpayCheckoutModal
          bookingId={booking._id}
          bookingNumber={booking.bookingNumber}
          totalAmount={booking.pricing?.totalAmount || 0}
          onSuccess={() => {
            setShowCheckoutModal(false);
            fetchDetails();
          }}
          onClose={() => setShowCheckoutModal(false)}
        />
      )}
    </div>
  );
};
