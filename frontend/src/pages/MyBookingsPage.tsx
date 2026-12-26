import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Booking } from '../types';
import { StatusBadge } from '../components/StatusBadge';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Input,
  Modal,
  Select,
  SkeletonCard,
  focusFirstInvalidField,
  useToast,
} from '../components/ui';
import { colors, fontSize, spacing } from '../theme/tokens';
import { Calendar, Clock, Repeat, ArrowRight, Home } from 'lucide-react';

const BOOKING_FILTERS = [
  { id: 'ALL', label: 'All' },
  { id: 'PENDING', label: 'Pending' },
  { id: 'ACCEPTED', label: 'Accepted' },
  { id: 'IN_PROGRESS', label: 'In Progress' },
  { id: 'COMPLETED', label: 'Completed' },
  { id: 'CANCELLED', label: 'Cancelled' },
  { id: 'REJECTED', label: 'Declined' },
  { id: 'RECURRING_PLANS', label: 'Recurring' },
];

const RESCHEDULE_SLOTS = [
  '08:00 - 09:00',
  '09:00 - 10:00',
  '10:00 - 11:00',
  '11:00 - 12:00',
  '14:00 - 15:00',
  '16:00 - 17:00',
  '18:00 - 19:00',
].map((s) => ({ value: s, label: s }));

export const MyBookingsPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const rescheduleFormRef = useRef<HTMLFormElement>(null);

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [selectedFilter, setSelectedFilter] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [cancelTargetId, setCancelTargetId] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const [reschedulingBooking, setReschedulingBooking] = useState<Booking | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState<string>('');
  const [rescheduleDateError, setRescheduleDateError] = useState<string>('');
  const [rescheduleSlot, setRescheduleSlot] = useState<string>('10:00 - 11:00');
  const [rescheduleSubmitting, setRescheduleSubmitting] = useState(false);

  const fetchBookings = useCallback(async () => {
    setErrorMsg(null);
    try {
      const res = await api.get('/bookings');
      if (res.data.success) {
        setBookings(res.data.bookings || []);
      }
    } catch (err: any) {
      console.error('Failed to fetch bookings', err);
      setErrorMsg(err.response?.data?.message || 'Unable to load your bookings.');
    } finally {
      setLoading(false);
    }
  }, []);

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
    void fetchBookings();
  }, [user, navigate, fetchBookings]);

  const handleConfirmCancel = async () => {
    if (!cancelTargetId) return;
    setCancelling(true);
    try {
      const res = await api.patch(`/bookings/${cancelTargetId}/cancel`, {
        cancellationReason: 'Cancelled by customer',
      });
      if (res.data.success) {
        toast.success('Booking cancelled.');
        await fetchBookings();
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to cancel booking.');
    } finally {
      setCancelling(false);
      setCancelTargetId(null);
    }
  };

  const handleConfirmReschedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reschedulingBooking) return;
    if (!rescheduleDate.trim()) {
      setRescheduleDateError('Please select a new appointment date.');
      window.setTimeout(() => focusFirstInvalidField(rescheduleFormRef.current, ['rescheduleDate']), 0);
      return;
    }

    const [startTime, endTime] = rescheduleSlot.split(' - ');
    setRescheduleSubmitting(true);
    setRescheduleDateError('');
    try {
      const res = await api.patch(`/bookings/${reschedulingBooking._id}/reschedule`, {
        newDate: rescheduleDate,
        newTimeSlot: { startTime, endTime },
        rescheduleReason: 'Customer requested reschedule',
      });
      if (res.data.success) {
        toast.success('Booking rescheduled successfully.');
        setReschedulingBooking(null);
        await fetchBookings();
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to reschedule booking.');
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
    <div className="vit-page vit-page--narrow" style={{ maxWidth: '780px' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: spacing[3],
          flexWrap: 'wrap',
          marginBottom: spacing[4],
        }}
      >
        <div>
          <h1 className="vit-h1" style={{ fontSize: fontSize.xl, margin: 0 }}>
            My Appointments
          </h1>
          <p style={{ color: colors.textMuted, fontSize: fontSize.sm, margin: `${spacing[1]} 0 0 0` }}>
            {filteredBookings.length} booking{filteredBookings.length === 1 ? '' : 's'} shown
          </p>
        </div>

        <Link to="/book?mode=HOME_VISIT" className="ui-btn ui-btn--primary ui-btn--sm" style={{ textDecoration: 'none' }}>
          + Book Visit
        </Link>
      </div>

      {/* Horizontally Scrollable Filter Chips */}
      <div className="vit-pill-row" style={{ marginBottom: spacing[6] }} role="group" aria-label="Filter appointments">
        {BOOKING_FILTERS.map((st) => (
          <Button
            key={st.id}
            size="sm"
            variant={selectedFilter === st.id ? 'primary' : 'secondary'}
            aria-pressed={selectedFilter === st.id}
            onClick={() => setSelectedFilter(st.id)}
          >
            {st.label}
          </Button>
        ))}
      </div>

      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[3] }}>
          <SkeletonCard lines={3} />
          <SkeletonCard lines={3} />
        </div>
      ) : errorMsg ? (
        <EmptyState
          variant="error"
          title="Could not load appointments"
          description={errorMsg}
          actionLabel="Retry"
          onAction={() => void fetchBookings()}
        />
      ) : filteredBookings.length === 0 ? (
        <EmptyState
          variant="empty"
          icon={<Calendar size={26} strokeWidth={2} aria-hidden="true" />}
          title="No appointments found"
          description={
            selectedFilter === 'ALL'
              ? 'You have not booked any healthcare visits yet.'
              : `No appointments under the "${selectedFilter.replace('_', ' ')}" filter.`
          }
          actionLabel="Book Visit"
          onAction={() => navigate('/book?mode=HOME_VISIT')}
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[3] }}>
          {filteredBookings.map((b) => {
            const serviceTitle =
              (b as any).serviceName ||
              (typeof b.serviceId === 'object' ? b.serviceId?.name : undefined) ||
              (Array.isArray((b as any).items) && (b as any).items.length > 0
                ? (b as any).items.map((it: any) => it.name || it.serviceName).filter(Boolean).join(', ')
                : 'Healthcare Service');

            return (
              <Card
                key={b._id}
                padding="md"
                onClick={() => navigate(`/bookings/${b._id}`)}
                style={{
                  borderColor: b.isRecurringParent ? colors.primaryBorder : undefined,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: spacing[3],
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: spacing[2], flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2], flexWrap: 'wrap' }}>
                    <span style={{ fontSize: fontSize.xs, fontWeight: 700, color: colors.primary }}>
                      #{b.bookingNumber}
                    </span>
                    <Badge variant="neutral" icon={<Home size={12} strokeWidth={2} aria-hidden="true" />}>
                      Home Visit
                    </Badge>
                    {b.bookingPlan === 'WEEKLY' ? (
                      <Badge variant="info">Weekly Plan</Badge>
                    ) : b.bookingPlan === 'MONTHLY' ? (
                      <Badge variant="info">Monthly Plan</Badge>
                    ) : (
                      <Badge variant="neutral">Single Visit</Badge>
                    )}
                  </div>
                  <StatusBadge status={b.status} />
                </div>

                <h2 style={{ fontSize: fontSize.base, fontWeight: 800, color: colors.text, margin: 0, lineHeight: 1.3 }}>
                  {serviceTitle}
                </h2>

                <div style={{ display: 'flex', alignItems: 'center', gap: spacing[4], fontSize: fontSize.xs, color: colors.textMuted, flexWrap: 'wrap' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: spacing[1] }}>
                    <Calendar size={13} strokeWidth={2} color={colors.primary} aria-hidden="true" /> {b.bookingDate}
                  </span>
                  {b.timeSlot?.startTime ? (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: spacing[1] }}>
                      <Clock size={13} strokeWidth={2} color={colors.primary} aria-hidden="true" /> {b.timeSlot.startTime} - {b.timeSlot.endTime}
                    </span>
                  ) : null}
                </div>

                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    borderTop: `1px solid ${colors.border}`,
                    paddingTop: spacing[3],
                    gap: spacing[2],
                    flexWrap: 'wrap',
                  }}
                >
                  <div>
                    <span style={{ fontSize: fontSize.xs, color: colors.textMuted, fontWeight: 700, display: 'block' }}>
                      {b.bookingPlan && b.bookingPlan !== 'SINGLE' ? 'PER-VISIT PRICE' : 'TOTAL FARE'}
                    </span>
                    <span style={{ fontSize: fontSize.lg, fontWeight: 800, color: colors.text }}>
                      ₹{b.perVisitPrice || b.pricingRules?.perVisitCustomerPrice || b.pricing?.totalAmount || 450}
                      {b.bookingPlan && b.bookingPlan !== 'SINGLE' ? (
                        <span style={{ fontSize: fontSize.xs, color: colors.textMuted, fontWeight: 600 }}> / visit</span>
                      ) : null}
                    </span>
                  </div>

                  <div style={{ display: 'flex', gap: spacing[2], flexWrap: 'wrap', alignItems: 'center' }}>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      rightIcon={<ArrowRight size={13} strokeWidth={2} />}
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(`/bookings/${b._id}`);
                      }}
                    >
                      Details
                    </Button>

                    {['REQUESTED', 'SEARCHING', 'PENDING', 'ACCEPTED'].includes(b.status) ? (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          setReschedulingBooking(b);
                          setRescheduleDate(b.bookingDate);
                          setRescheduleDateError('');
                        }}
                      >
                        Reschedule
                      </Button>
                    ) : null}

                    {['COMPLETED', 'PAID', 'CANCELLED'].includes(b.status) ? (
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        leftIcon={<Repeat size={13} strokeWidth={2} />}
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
                      >
                        Book Again
                      </Button>
                    ) : null}

                    {['REQUESTED', 'SEARCHING', 'PENDING', 'ACCEPTED'].includes(b.status) ? (
                      <Button
                        type="button"
                        variant="danger"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          setCancelTargetId(b._id);
                        }}
                      >
                        Cancel
                      </Button>
                    ) : null}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Accessible Reschedule Modal */}
      <Modal
        open={Boolean(reschedulingBooking)}
        onClose={() => !rescheduleSubmitting && setReschedulingBooking(null)}
        closeOnBackdrop={!rescheduleSubmitting}
        title="Reschedule Visit"
        description={
          reschedulingBooking ? `Select a new date and slot for booking #${reschedulingBooking.bookingNumber}.` : ''
        }
        size="sm"
      >
        <form ref={rescheduleFormRef} onSubmit={handleConfirmReschedule} noValidate>
          <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[4] }}>
            <Input
              name="rescheduleDate"
              label="New Appointment Date"
              type="date"
              required
              min={new Date().toISOString().slice(0, 10)}
              value={rescheduleDate}
              error={rescheduleDateError}
              onChange={(e) => {
                setRescheduleDate(e.target.value);
                if (e.target.value) setRescheduleDateError('');
              }}
            />

            <Select
              label="Time Slot"
              value={rescheduleSlot}
              onChange={(e) => setRescheduleSlot(e.target.value)}
              options={RESCHEDULE_SLOTS}
            />

            <div style={{ display: 'flex', gap: spacing[2], justifyContent: 'flex-end', flexWrap: 'wrap' }}>
              <Button
                type="button"
                variant="secondary"
                disabled={rescheduleSubmitting}
                onClick={() => setReschedulingBooking(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                loading={rescheduleSubmitting}
                loadingText="Rescheduling..."
              >
                Confirm New Slot
              </Button>
            </div>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(cancelTargetId)}
        onClose={() => !cancelling && setCancelTargetId(null)}
        onConfirm={() => void handleConfirmCancel()}
        title="Cancel Booking?"
        message="Are you sure you want to cancel this booking?"
        confirmLabel="Yes, Cancel"
        confirmVariant="danger"
        loading={cancelling}
      />
    </div>
  );
};

export default MyBookingsPage;
