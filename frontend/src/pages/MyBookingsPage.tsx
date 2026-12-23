import React, { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Booking } from '../types';
import { StatusBadge } from '../components/StatusBadge';
import { Calendar, Clock, Eye, XCircle, Repeat, ArrowRight, ShieldCheck } from 'lucide-react';

export const MyBookingsPage: React.FC = () => {
  const { user } = useAuth();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [selectedFilter, setSelectedFilter] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  const fetchBookings = async () => {
    try {
      const res = await api.get('/bookings');
      if (res.data.success) {
        setBookings(res.data.bookings || []);
      }
    } catch (err) {
      console.error('Failed to fetch bookings', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!user) {
      navigate('/auth/login?redirect=/my-bookings');
      return;
    }
    if (user.role === 'PROVIDER') {
      navigate('/provider/bookings');
      return;
    }
    if (user.role === 'CLINIC') {
      navigate('/clinic/bookings');
      return;
    }
    if (user.role === 'LAB') {
      navigate('/lab/bookings');
      return;
    }
    fetchBookings();
  }, [user]);

  const [reschedulingBooking, setReschedulingBooking] = useState<Booking | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState<string>('');
  const [rescheduleSlot, setRescheduleSlot] = useState<string>('10:00 - 11:00');
  const [rescheduleSubmitting, setRescheduleSubmitting] = useState(false);

  const handleCancelBooking = async (e: React.MouseEvent, bookingId: string) => {
    e.stopPropagation();
    if (!window.confirm('Are you sure you want to cancel this booking?')) return;
    try {
      const res = await api.patch(`/bookings/${bookingId}/cancel`, {
        cancellationReason: 'Cancelled by customer',
      });
      if (res.data.success) {
        fetchBookings();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to cancel booking');
    }
  };

  const handleConfirmReschedule = async () => {
    if (!reschedulingBooking || !rescheduleDate) {
      alert('Please select a new date');
      return;
    }
    const [startTime, endTime] = rescheduleSlot.split(' - ');
    setRescheduleSubmitting(true);
    try {
      const res = await api.patch(`/bookings/${reschedulingBooking._id}/reschedule`, {
        newDate: rescheduleDate,
        newTimeSlot: { startTime, endTime },
        rescheduleReason: 'Customer requested reschedule',
      });
      if (res.data.success) {
        alert('Booking rescheduled successfully!');
        setReschedulingBooking(null);
        fetchBookings();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to reschedule booking');
    } finally {
      setRescheduleSubmitting(false);
    }
  };

  const filteredBookings = bookings.filter((b) => {
    if (selectedFilter === 'ALL') return true;
    if (selectedFilter === 'PENDING') return ['PENDING', 'REQUESTED', 'SEARCHING'].includes(b.status);
    if (selectedFilter === 'RECURRING_PLANS') return b.isRecurringParent;
    return b.status === selectedFilter;
  });

  return (
    <div className="container" style={{ maxWidth: '720px', margin: '0 auto', padding: '0.75rem 0.75rem 5rem' }}>
      {/* Mobile-Friendly Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '0.5rem 0 0.85rem' }}>
        <div>
          <h1 style={{ fontSize: '1.25rem', fontWeight: 900, color: 'var(--text-main)', margin: 0, letterSpacing: '-0.02em' }}>
            My Appointments
          </h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.75rem', margin: '0.1rem 0 0' }}>
            {filteredBookings.length} booking{filteredBookings.length === 1 ? '' : 's'} recorded
          </p>
        </div>

        <Link
          to="/book?mode=HOME_VISIT"
          className="btn btn-primary btn-sm"
          style={{ fontSize: '0.75rem', fontWeight: 800, borderRadius: '999px', padding: '0.35rem 0.8rem' }}
        >
          + Book Visit
        </Link>
      </div>

      {/* Horizontally Scrollable Filter Chips */}
      <div className="chip-scroll-row" style={{ marginBottom: '0.85rem' }}>
        {[
          { id: 'ALL', label: 'All' },
          { id: 'PENDING', label: 'Pending' },
          { id: 'ACCEPTED', label: 'Accepted' },
          { id: 'IN_PROGRESS', label: 'In Progress' },
          { id: 'COMPLETED', label: 'Completed' },
          { id: 'CANCELLED', label: 'Cancelled' },
          { id: 'REJECTED', label: 'Declined' },
          { id: 'RECURRING_PLANS', label: 'Recurring' },
        ].map((st) => (
          <button
            key={st.id}
            onClick={() => setSelectedFilter(st.id)}
            className={`btn btn-sm ${selectedFilter === st.id ? 'btn-primary' : 'btn-outline'}`}
            style={{
              borderRadius: '999px',
              fontSize: '0.75rem',
              fontWeight: 700,
              padding: '0.35rem 0.75rem',
              whiteSpace: 'nowrap',
              minHeight: '34px',
            }}
          >
            {st.label}
          </button>
        ))}
      </div>

      {/* Bookings List */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: '3rem 1rem', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
          Loading your appointments...
        </div>
      ) : filteredBookings.length === 0 ? (
        <div
          className="card"
          style={{
            textAlign: 'center',
            padding: '2.5rem 1.5rem',
            borderRadius: '16px',
            backgroundColor: 'white',
            border: '1px dashed #cbd5e1',
          }}
        >
          <Calendar size={36} color="#94a3b8" style={{ margin: '0 auto 0.5rem' }} />
          <h3 style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>
            No appointments found
          </h3>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.78rem', margin: '0.3rem 0 1rem' }}>
            {selectedFilter === 'ALL'
              ? 'You have not booked any healthcare visits yet.'
              : `No appointments under the "${selectedFilter.replace('_', ' ')}" filter.`}
          </p>
          <Link to="/book?mode=HOME_VISIT" className="btn btn-primary btn-sm" style={{ borderRadius: '10px', fontWeight: 800 }}>
            Book Doorstep Care Now
          </Link>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {filteredBookings.map((b) => (
            <div
              key={b._id}
              className="card"
              onClick={() => navigate(`/bookings/${b._id}`)}
              style={{
                padding: '0.9rem',
                borderRadius: '14px',
                backgroundColor: 'white',
                border: b.isRecurringParent ? '2px solid var(--primary)' : '1px solid #e2e8f0',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.45rem',
                boxShadow: '0 1px 4px rgba(0,0,0,0.03)',
                transition: 'transform 0.15s ease',
              }}
            >
              {/* Row 1: Booking Number, Mode & Status */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#0284c7' }}>
                    #{b.bookingNumber}
                  </span>
                  <span
                    style={{
                      fontSize: '0.65rem',
                      backgroundColor: '#f1f5f9',
                      color: '#475569',
                      padding: '0.1rem 0.4rem',
                      borderRadius: '6px',
                      fontWeight: 700,
                    }}
                  >
                    🏠 Home Visit
                  </span>
                  {b.bookingPlan === 'WEEKLY' ? (
                    <span style={{ fontSize: '0.65rem', backgroundColor: '#e0f2fe', color: '#0369a1', padding: '0.1rem 0.45rem', borderRadius: '6px', fontWeight: 800 }}>
                      Weekly Plan
                    </span>
                  ) : b.bookingPlan === 'MONTHLY' ? (
                    <span style={{ fontSize: '0.65rem', backgroundColor: '#f3e8ff', color: '#7c3aed', padding: '0.1rem 0.45rem', borderRadius: '6px', fontWeight: 800 }}>
                      Monthly Plan
                    </span>
                  ) : (
                    <span style={{ fontSize: '0.65rem', backgroundColor: '#f1f5f9', color: '#475569', padding: '0.1rem 0.45rem', borderRadius: '6px', fontWeight: 700 }}>
                      Single Visit
                    </span>
                  )}
                </div>
                <StatusBadge status={b.status} />
              </div>

              {/* Row 2: Service Name */}
              <h3 style={{ fontSize: '0.95rem', fontWeight: 800, color: 'var(--text-main)', margin: 0, lineHeight: 1.3 }}>
                {(b as any).serviceName ||
                  (typeof b.serviceId === 'object' ? b.serviceId?.name : undefined) ||
                  (Array.isArray((b as any).items) && (b as any).items.length > 0
                    ? (b as any).items.map((it: any) => it.name || it.serviceName).filter(Boolean).join(', ')
                    : 'Healthcare Service')}
              </h3>

              {/* Row 3: Date & Time */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                  <Calendar size={13} color="#0284c7" /> {b.bookingDate}
                </span>
                {b.timeSlot?.startTime && (
                  <span style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                    <Clock size={13} color="#0284c7" /> {b.timeSlot.startTime} - {b.timeSlot.endTime}
                  </span>
                )}
              </div>

              {/* Row 4: Price & Action Buttons */}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  borderTop: '1px solid #f1f5f9',
                  paddingTop: '0.5rem',
                  marginTop: '0.2rem',
                }}
              >
                <div>
                  <span style={{ fontSize: '0.62rem', color: '#64748b', fontWeight: 700, display: 'block' }}>
                    {b.bookingPlan && b.bookingPlan !== 'SINGLE' ? 'PER-VISIT PRICE' : 'TOTAL FARE'}
                  </span>
                  <span style={{ fontSize: '1.05rem', fontWeight: 900, color: 'var(--text-main)' }}>
                    ₹{b.perVisitPrice || b.pricingRules?.perVisitCustomerPrice || b.pricing?.totalAmount || 450}
                    {b.bookingPlan && b.bookingPlan !== 'SINGLE' && <span style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 600 }}> / visit</span>}
                  </span>
                </div>

                <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      navigate(`/bookings/${b._id}`);
                    }}
                    className="btn btn-outline btn-sm"
                    style={{ fontSize: '0.72rem', padding: '0.3rem 0.65rem', borderRadius: '8px', minHeight: '32px' }}
                  >
                    Details <ArrowRight size={12} style={{ display: 'inline', marginLeft: '0.15rem' }} />
                  </button>

                  {['REQUESTED', 'SEARCHING', 'PENDING', 'ACCEPTED'].includes(b.status) && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setReschedulingBooking(b);
                        setRescheduleDate(b.bookingDate);
                      }}
                      className="btn btn-outline btn-sm"
                      style={{ fontSize: '0.72rem', padding: '0.3rem 0.6rem', borderRadius: '8px', minHeight: '32px', color: '#0284c7', borderColor: '#0284c7', fontWeight: 700 }}
                    >
                      Reschedule
                    </button>
                  )}

                  {['COMPLETED', 'PAID', 'CANCELLED'].includes(b.status) && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        const srvId = typeof b.serviceId === 'object' ? (b.serviceId as any)?._id : b.serviceId;
                        navigate(`/book/${srvId}`, {
                          state: {
                            rebookedFromBookingId: b._id,
                            preselectedProviderId: typeof b.providerId === 'object' ? (b.providerId as any)?._id : b.providerId,
                            bookingFor: b.bookingFor,
                            patientType: b.patientType,
                            preferredProviderGender: b.preferredProviderGender,
                          },
                        });
                      }}
                      className="btn btn-primary btn-sm"
                      style={{ fontSize: '0.72rem', padding: '0.3rem 0.65rem', borderRadius: '8px', minHeight: '32px', fontWeight: 800 }}
                    >
                      <Repeat size={12} /> Book Again
                    </button>
                  )}

                  {['REQUESTED', 'SEARCHING', 'PENDING', 'ACCEPTED'].includes(b.status) && (
                    <button
                      type="button"
                      onClick={(e) => handleCancelBooking(e, b._id)}
                      className="btn btn-danger btn-sm"
                      style={{ fontSize: '0.72rem', padding: '0.3rem 0.6rem', borderRadius: '8px', minHeight: '32px' }}
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Reschedule Modal */}
      {reschedulingBooking && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0,0,0,0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '1rem',
          }}
          onClick={() => setReschedulingBooking(null)}
        >
          <div
            style={{
              backgroundColor: 'white',
              borderRadius: '16px',
              maxWidth: '420px',
              width: '100%',
              padding: '1.5rem',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 style={{ fontSize: '1.15rem', fontWeight: 800, margin: '0 0 0.5rem', color: '#0f172a' }}>
              Reschedule Visit
            </h3>
            <p style={{ fontSize: '0.82rem', color: '#64748b', margin: '0 0 1.25rem' }}>
              Select a new date and time slot for booking #{reschedulingBooking.bookingNumber}.
            </p>

            <div style={{ marginBottom: '1rem' }}>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>
                New Appointment Date
              </label>
              <input
                type="date"
                min={new Date().toISOString().slice(0, 10)}
                value={rescheduleDate}
                onChange={(e) => setRescheduleDate(e.target.value)}
                className="form-input"
                style={{ width: '100%' }}
              />
            </div>

            <div style={{ marginBottom: '1.25rem' }}>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>
                Select Time Slot
              </label>
              <select
                value={rescheduleSlot}
                onChange={(e) => setRescheduleSlot(e.target.value)}
                className="form-select"
                style={{ width: '100%' }}
              >
                {['08:00 - 09:00', '09:00 - 10:00', '10:00 - 11:00', '11:00 - 12:00', '14:00 - 15:00', '16:00 - 17:00', '18:00 - 19:00'].map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => setReschedulingBooking(null)}
                className="btn btn-outline btn-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={rescheduleSubmitting}
                onClick={handleConfirmReschedule}
                className="btn btn-primary btn-sm"
                style={{ fontWeight: 800 }}
              >
                {rescheduleSubmitting ? 'Rescheduling...' : 'Confirm New Slot'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MyBookingsPage;
