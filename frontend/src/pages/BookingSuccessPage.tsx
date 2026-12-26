import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api from '../api/client';
import { Booking } from '../types';
import { StatusBadge } from '../components/StatusBadge';
import { Button, Card, EmptyState, SkeletonCard } from '../components/ui';
import { colors, fontSize, radius, spacing } from '../theme/tokens';
import { CheckCircle, Calendar, Clock, Repeat, ArrowRight, Home, ListFilter } from 'lucide-react';

export const BookingSuccessPage: React.FC = () => {
  const { bookingId } = useParams<{ bookingId: string }>();
  const navigate = useNavigate();
  const [booking, setBooking] = useState<Booking | null>(null);
  const [childSessions, setChildSessions] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchBookingDetails = useCallback(async () => {
    if (!bookingId) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await api.get(`/bookings/${bookingId}`);
      if (res.data?.success && res.data.booking) {
        setBooking(res.data.booking);
        if (res.data.childSessions) {
          setChildSessions(res.data.childSessions);
        }
      } else {
        setBooking(null);
      }
    } catch (err: any) {
      console.error('Failed to load booking success details', err);
      setErrorMsg(err.response?.data?.message || 'Unable to load booking confirmation. Please retry.');
    } finally {
      setLoading(false);
    }
  }, [bookingId]);

  useEffect(() => {
    void fetchBookingDetails();
  }, [fetchBookingDetails]);

  if (loading) {
    return (
      <div className="vit-page vit-page--narrow">
        <SkeletonCard lines={4} />
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div className="vit-page vit-page--narrow">
        <EmptyState
          variant="error"
          title="Could not load confirmation"
          description={errorMsg}
          actionLabel="Retry"
          onAction={() => void fetchBookingDetails()}
          secondaryActionLabel="My Bookings"
          onSecondaryAction={() => navigate('/my-bookings')}
        />
      </div>
    );
  }

  if (!booking) {
    return (
      <div className="vit-page vit-page--narrow">
        <EmptyState
          variant="empty"
          title="Booking record not found"
          description="We could not locate this booking reference."
          actionLabel="Go Home"
          onAction={() => navigate('/')}
        />
      </div>
    );
  }

  return (
    <div className="vit-page vit-page--narrow" style={{ maxWidth: '760px' }}>
      <Card padding="lg" style={{ textAlign: 'center' }}>
        <div
          style={{
            width: '64px',
            height: '64px',
            borderRadius: radius.full,
            backgroundColor: colors.successBg,
            color: colors.success,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: `0 auto ${spacing[4]}`,
          }}
        >
          <CheckCircle size={36} strokeWidth={2} aria-hidden="true" />
        </div>

        <span className="vit-eyebrow" style={{ color: colors.successText }}>
          Booking Request Confirmed
        </span>

        <h1 className="vit-h1" style={{ marginTop: spacing[1] }}>
          Thank You for Booking
        </h1>
        <p className="vit-subtitle" style={{ marginBottom: spacing[6] }}>
          Your appointment request <strong>#{booking.bookingNumber}</strong> has been submitted successfully.
        </p>

        {/* Core Summary Card */}
        <div
          style={{
            backgroundColor: colors.surfaceSubtle,
            borderRadius: radius.md,
            padding: spacing[4],
            border: `1px solid ${colors.border}`,
            textAlign: 'left',
            marginBottom: spacing[6],
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
              gap: spacing[3],
              flexWrap: 'wrap',
              marginBottom: spacing[4],
              borderBottom: `1px solid ${colors.border}`,
              paddingBottom: spacing[3],
            }}
          >
            <div>
              <h2 style={{ fontSize: fontSize.lg, fontWeight: 700, color: colors.text, margin: 0 }}>
                {booking.serviceId?.name}
              </h2>
              <p style={{ fontSize: fontSize.xs, color: colors.primary, fontWeight: 700, margin: `${spacing[1]} 0 0 0` }}>
                {booking.serviceMode.replace('_', ' ')} • {booking.engagementType.replace('_', ' ')}
              </p>
            </div>
            <StatusBadge status={booking.status} />
          </div>

          <div className="vit-grid--2" style={{ fontSize: fontSize.sm, marginBottom: spacing[4] }}>
            <div>
              <span style={{ color: colors.textMuted, display: 'block', fontSize: fontSize.xs }}>Date / Start Date</span>
              <strong style={{ display: 'inline-flex', alignItems: 'center', gap: spacing[1], marginTop: '2px' }}>
                <Calendar size={16} strokeWidth={2} color={colors.primary} aria-hidden="true" />
                {booking.bookingDate}
              </strong>
            </div>

            <div>
              <span style={{ color: colors.textMuted, display: 'block', fontSize: fontSize.xs }}>Preferred Time Slot</span>
              <strong style={{ display: 'inline-flex', alignItems: 'center', gap: spacing[1], marginTop: '2px' }}>
                <Clock size={16} strokeWidth={2} color={colors.primary} aria-hidden="true" />
                {booking.timeSlot?.startTime} - {booking.timeSlot?.endTime}
              </strong>
            </div>
          </div>

          {booking.serviceAddress ? (
            <div style={{ fontSize: fontSize.sm, marginBottom: spacing[4] }}>
              <span style={{ color: colors.textMuted, display: 'block', fontSize: fontSize.xs }}>Home Visit Location</span>
              <strong>
                {booking.serviceAddress.addressLine1}, {booking.serviceAddress.city}
              </strong>
            </div>
          ) : null}

          <div
            style={{
              borderTop: `1px solid ${colors.border}`,
              paddingTop: spacing[3],
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: fontSize.lg,
              fontWeight: 800,
            }}
          >
            <span>Total Fee:</span>
            <span style={{ color: colors.primary }}>₹{booking.pricing?.totalAmount}</span>
          </div>
        </div>

        {/* Recurring Plan Details */}
        {booking.isRecurringParent ? (
          <div
            style={{
              backgroundColor: colors.successBg,
              border: `1px solid ${colors.successBorder}`,
              borderRadius: radius.md,
              padding: spacing[4],
              textAlign: 'left',
              marginBottom: spacing[6],
            }}
          >
            <h3
              style={{
                color: colors.successText,
                fontSize: fontSize.base,
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                gap: spacing[2],
                margin: `0 0 ${spacing[2]} 0`,
              }}
            >
              <Repeat size={18} strokeWidth={2} aria-hidden="true" />
              Regular Care Schedule
            </h3>
            <p style={{ fontSize: fontSize.sm, color: colors.successText, margin: `0 0 ${spacing[2]} 0` }}>
              Frequency: <strong>{booking.recurringConfig?.frequency}</strong> for{' '}
              <strong>{booking.recurringConfig?.durationWeeks} Weeks</strong>.
            </p>
            <p style={{ fontSize: fontSize.sm, color: colors.successText, margin: 0 }}>
              Scheduled Sessions: <strong>{childSessions.length} sessions</strong>. Track each visit individually.
            </p>
          </div>
        ) : null}

        {/* Action Buttons */}
        <div style={{ display: 'flex', gap: spacing[3], justifyContent: 'center', flexWrap: 'wrap' }}>
          <Button
            variant="primary"
            rightIcon={<ArrowRight size={16} strokeWidth={2} />}
            onClick={() => navigate(`/bookings/${booking._id}`)}
          >
            View Booking Details
          </Button>
          <Link to="/bookings" className="ui-btn ui-btn--secondary ui-btn--md" style={{ textDecoration: 'none' }}>
            <ListFilter size={16} strokeWidth={2} aria-hidden="true" />
            <span>My Bookings</span>
          </Link>
          <Link to="/" className="ui-btn ui-btn--ghost ui-btn--md" style={{ textDecoration: 'none' }}>
            <Home size={16} strokeWidth={2} aria-hidden="true" />
            <span>Go Home</span>
          </Link>
        </div>
      </Card>
    </div>
  );
};
