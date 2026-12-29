import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { getProviderPhotoUrl } from '../utils/photoUtils';
import { Booking } from '../types';
import { StatusBadge } from '../components/StatusBadge';
import { RazorpayCheckoutModal } from '../components/payment/RazorpayCheckoutModal';
import { Badge, Button, Card, ConfirmDialog, EmptyState, SkeletonCard, useToast } from '../components/ui';
import { colors, fontSize, radius, spacing } from '../theme/tokens';
import {
  Calendar,
  Clock,
  MapPin,
  Key,
  RefreshCw,
  CreditCard,
  ExternalLink,
  Activity,
  Phone,
  User,
  ArrowRight,
  Lock,
} from 'lucide-react';

const ACTIVE_STATUSES = ['REQUESTED', 'SEARCHING', 'PENDING', 'ACCEPTED', 'IN_PROGRESS', 'PAYMENT_PENDING'];

export const CustomerCurrentBookingsPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [cancelTargetId, setCancelTargetId] = useState<string | null>(null);
  const [cancellingBookingId, setCancellingBookingId] = useState<string | null>(null);
  const [payingBooking, setPayingBooking] = useState<Booking | null>(null);
  const [showPaymentModal, setShowPaymentModal] = useState(false);

  const fetchCurrentBookings = useCallback(async () => {
    setErrorMsg(null);
    try {
      const res = await api.get('/bookings');
      if (res.data?.success) {
        const rawList: Booking[] = res.data.bookings || [];
        const activeList = rawList.filter((b) => {
          if (b.status === 'COMPLETED' && b.paymentStatus !== 'PAID') return true;
          return ACTIVE_STATUSES.includes(b.status);
        });

        const hydrated = await Promise.all(
          activeList.map(async (b) => {
            try {
              const liveRes = await api.get(`/bookings/${b._id}/live-status`);
              if (liveRes.data?.success && liveRes.data.booking) {
                return {
                  ...b,
                  ...liveRes.data.booking,
                  serviceOtp: liveRes.data.booking.serviceOtp || b.serviceOtp,
                };
              }
            } catch {
              // fallback to initial booking object
            }
            return b;
          })
        );

        setBookings(hydrated);
      }
    } catch (err: any) {
      console.error('Failed to load current bookings:', err);
      setErrorMsg(err.response?.data?.message || 'Unable to load active bookings.');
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
    void fetchCurrentBookings();

    const interval = setInterval(() => void fetchCurrentBookings(), 5000);
    return () => clearInterval(interval);
  }, [user, fetchCurrentBookings, navigate]);

  const handleConfirmCancel = async () => {
    if (!cancelTargetId) return;
    setCancellingBookingId(cancelTargetId);
    try {
      const res = await api.patch(`/bookings/${cancelTargetId}/cancel`, {
        cancellationReason: 'Cancelled by patient from Current Bookings page',
      });
      if (res.data?.success) {
        toast.success('Booking request cancelled.');
        await fetchCurrentBookings();
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Could not cancel booking.');
    } finally {
      setCancellingBookingId(null);
      setCancelTargetId(null);
    }
  };

  if (loading) {
    return (
      <div className="vit-page vit-page--narrow" style={{ maxWidth: '840px' }}>
        <SkeletonCard lines={4} />
        <div style={{ marginTop: spacing[4] }}>
          <SkeletonCard lines={4} />
        </div>
      </div>
    );
  }

  return (
    <div className="vit-page vit-page--narrow" style={{ maxWidth: '840px' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: spacing[3],
          marginBottom: spacing[6],
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2], flexWrap: 'wrap' }}>
            <h1 className="vit-h1" style={{ fontSize: fontSize.xl, margin: 0 }}>
              Current Bookings
            </h1>
            <Badge variant="info">{bookings.length} Active</Badge>
          </div>
          <p style={{ color: colors.textMuted, fontSize: fontSize.sm, margin: `${spacing[1]} 0 0 0` }}>
            Real-time status, doorstep OTP verification, and specialist details
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          loading={refreshing}
          loadingText="Refreshing..."
          leftIcon={<RefreshCw size={14} strokeWidth={2} />}
          onClick={() => {
            setRefreshing(true);
            void fetchCurrentBookings();
          }}
        >
          Refresh
        </Button>
      </div>

      {errorMsg ? (
        <EmptyState
          variant="error"
          title="Could not load active bookings"
          description={errorMsg}
          actionLabel="Retry"
          onAction={() => void fetchCurrentBookings()}
        />
      ) : bookings.length === 0 ? (
        <EmptyState
          variant="empty"
          icon={<Calendar size={26} strokeWidth={2} aria-hidden="true" />}
          title="No active bookings right now"
          description="You do not have any ongoing healthcare visits or pending requests."
          actionLabel="Book a Home Visit"
          onAction={() => navigate('/book')}
          secondaryActionLabel="View Past Bookings"
          onSecondaryAction={() => navigate('/customer/bookings/history')}
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[4] }}>
          {bookings.map((b) => (
            <ActiveBookingCard
              key={b._id}
              booking={b}
              cancelling={cancellingBookingId === b._id}
              onTrackLive={() => navigate(`/booking-live/${b._id}`)}
              onPayNow={() => {
                setPayingBooking(b);
                setShowPaymentModal(true);
              }}
              onCancelClick={() => setCancelTargetId(b._id)}
            />
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(cancelTargetId)}
        onClose={() => !cancellingBookingId && setCancelTargetId(null)}
        onConfirm={() => void handleConfirmCancel()}
        title="Cancel Booking Request?"
        message="Are you sure you want to cancel this booking request?"
        confirmLabel="Yes, Cancel"
        confirmVariant="danger"
        loading={Boolean(cancellingBookingId)}
      />

      {showPaymentModal && payingBooking ? (
        <RazorpayCheckoutModal
          bookingId={payingBooking._id}
          bookingNumber={payingBooking.bookingNumber || `BK-${payingBooking._id.slice(-6).toUpperCase()}`}
          totalAmount={payingBooking.pricing?.totalAmount || 450}
          onClose={() => setShowPaymentModal(false)}
          onSuccess={() => {
            setShowPaymentModal(false);
            void fetchCurrentBookings();
          }}
        />
      ) : null}
    </div>
  );
};

const ActiveBookingCard: React.FC<{
  booking: Booking;
  cancelling: boolean;
  onTrackLive: () => void;
  onPayNow: () => void;
  onCancelClick: () => void;
}> = ({ booking: b, cancelling, onTrackLive, onPayNow, onCancelClick }) => {
  const [photoFailed, setPhotoFailed] = useState(false);

  const isSearching = ['REQUESTED', 'SEARCHING', 'PENDING'].includes(b.status);
  const isAccepted = b.status === 'ACCEPTED';
  const isInProgress = b.status === 'IN_PROGRESS';
  const isPaymentPending = b.status === 'COMPLETED' || b.status === 'PAYMENT_PENDING';

  const providerObj: any = b.assignedProvider || b.providerId;
  const providerName = providerObj?.fullName || (b as any).providerContact?.name;
  const providerPhoto = getProviderPhotoUrl(providerObj?.photo || (b as any).providerContact?.photo);
  const providerPhone = providerObj?.phone || (b as any).providerContact?.phone;
  const serviceName = (b.serviceId as any)?.name || 'Healthcare Visit';
  const categoryName = (b.serviceCategoryId as any)?.name || 'Care Service';

  return (
    <Card
      padding="md"
      style={{
        borderColor: isAccepted
          ? colors.primaryBorder
          : isPaymentPending
          ? colors.warningBorder
          : undefined,
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          flexWrap: 'wrap',
          gap: spacing[2],
          marginBottom: spacing[3],
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2], flexWrap: 'wrap' }}>
            <Badge variant="neutral">{categoryName}</Badge>
            <span style={{ fontSize: fontSize.xs, fontWeight: 700, color: colors.primary }}>
              #{b.bookingNumber}
            </span>
            {b.bookingPlan && b.bookingPlan !== 'SINGLE' ? (
              <Badge variant="info">{b.bookingPlan} Plan</Badge>
            ) : null}
          </div>
          <h2 style={{ fontSize: fontSize.lg, fontWeight: 800, color: colors.text, margin: `${spacing[2]} 0 0 0` }}>
            {serviceName}
          </h2>
        </div>

        <StatusBadge status={b.status} />
      </div>

      {/* Date, Time & Address */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
          gap: spacing[2],
          padding: spacing[3],
          backgroundColor: colors.surfaceSubtle,
          borderRadius: radius.sm,
          marginBottom: spacing[4],
          fontSize: fontSize.sm,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2] }}>
          <Calendar size={15} strokeWidth={2} color={colors.primary} aria-hidden="true" />
          <span><strong>Date:</strong> {b.bookingDate}</span>
        </div>
        {b.timeSlot?.startTime ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2] }}>
            <Clock size={15} strokeWidth={2} color={colors.primary} aria-hidden="true" />
            <span><strong>Slot:</strong> {b.timeSlot.startTime} - {b.timeSlot.endTime}</span>
          </div>
        ) : null}
        {b.serviceAddress?.addressLine1 ? (
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: spacing[2], gridColumn: '1 / -1' }}>
            <MapPin size={15} strokeWidth={2} color={colors.danger} aria-hidden="true" style={{ flexShrink: 0, marginTop: '2px' }} />
            <span>
              <strong>Address:</strong> {b.serviceAddress.addressLine1}, {b.serviceAddress.city}
            </span>
          </div>
        ) : null}
      </div>

      {isSearching ? (
        <div
          style={{
            backgroundColor: colors.infoBg,
            border: `1px solid ${colors.infoBorder}`,
            padding: spacing[3],
            borderRadius: radius.md,
            marginBottom: spacing[4],
            display: 'flex',
            alignItems: 'center',
            gap: spacing[3],
          }}
        >
          <span className="ui-spinner" aria-hidden="true" style={{ width: '20px', height: '20px', color: colors.primary }} />
          <div>
            <div style={{ fontSize: fontSize.sm, fontWeight: 700, color: colors.infoText }}>
              Matching with nearby verified specialists
            </div>
            <p style={{ fontSize: fontSize.xs, color: colors.infoText, margin: `${spacing[1]} 0 0 0`, lineHeight: 1.4 }}>
              Request sent to healthcare professionals within 5 km.
            </p>
          </div>
        </div>
      ) : null}

      {isAccepted ? (
        <div style={{ marginBottom: spacing[4] }}>
          {providerName ? (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: spacing[3],
                flexWrap: 'wrap',
                padding: spacing[3],
                backgroundColor: colors.successBg,
                border: `1px solid ${colors.successBorder}`,
                borderRadius: radius.md,
                marginBottom: spacing[3],
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: spacing[3] }}>
                {providerPhoto && !photoFailed ? (
                  <img
                    src={providerPhoto}
                    alt={providerName}
                    onError={() => setPhotoFailed(true)}
                    style={{
                      width: '42px',
                      height: '42px',
                      borderRadius: radius.full,
                      objectFit: 'cover',
                      border: `2px solid ${colors.success}`,
                    }}
                  />
                ) : (
                  <div
                    style={{
                      width: '42px',
                      height: '42px',
                      borderRadius: radius.full,
                      backgroundColor: colors.surface,
                      color: colors.successText,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <User size={20} strokeWidth={2} aria-hidden="true" />
                  </div>
                )}
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2], flexWrap: 'wrap' }}>
                    <span style={{ fontSize: fontSize.sm, fontWeight: 800, color: colors.successText }}>
                      {providerName}
                    </span>
                    <Badge variant="success">Verified</Badge>
                  </div>
                  <span style={{ fontSize: fontSize.xs, color: colors.successText }}>
                    Specialist is on the way to your doorstep
                  </span>
                </div>
              </div>

              {providerPhone ? (
                <a
                  href={`tel:${providerPhone}`}
                  className="ui-btn ui-btn--secondary ui-btn--sm"
                  style={{ textDecoration: 'none' }}
                >
                  <Phone size={14} strokeWidth={2} aria-hidden="true" />
                  <span>Call</span>
                </a>
              ) : null}
            </div>
          ) : null}

          <div
            style={{
              backgroundColor: colors.infoBg,
              border: `2px dashed ${colors.primary}`,
              borderRadius: radius.md,
              padding: spacing[4],
              textAlign: 'center',
            }}
          >
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: spacing[1],
                color: colors.infoText,
                fontSize: fontSize.xs,
                fontWeight: 700,
                textTransform: 'uppercase',
              }}
            >
              <Key size={15} strokeWidth={2} aria-hidden="true" /> Doorstep Verification Start OTP
            </div>
            <div
              style={{
                fontSize: fontSize['2xl'],
                fontWeight: 800,
                letterSpacing: '0.25em',
                color: colors.primary,
                margin: `${spacing[1]} 0`,
              }}
            >
              {b.serviceOtp || '----'}
            </div>
            <p
              style={{
                fontSize: fontSize.xs,
                color: colors.infoText,
                fontWeight: 600,
                margin: 0,
                display: 'inline-flex',
                alignItems: 'center',
                gap: spacing[1],
              }}
            >
              <Lock size={13} strokeWidth={2} aria-hidden="true" />
              Share this 4-digit code only when the specialist reaches your doorstep.
            </p>
          </div>
        </div>
      ) : null}

      {isInProgress ? (
        <div
          style={{
            backgroundColor: colors.successBg,
            border: `1px solid ${colors.successBorder}`,
            padding: spacing[3],
            borderRadius: radius.md,
            marginBottom: spacing[4],
            display: 'flex',
            alignItems: 'center',
            gap: spacing[3],
          }}
        >
          <Activity size={20} strokeWidth={2} color={colors.success} aria-hidden="true" />
          <div>
            <div style={{ fontSize: fontSize.sm, fontWeight: 700, color: colors.successText }}>
              Service Session In Progress
            </div>
            <p style={{ fontSize: fontSize.xs, color: colors.successText, margin: 0 }}>
              OTP verified. The healthcare session is underway.
            </p>
          </div>
        </div>
      ) : null}

      {isPaymentPending ? (
        <div
          style={{
            backgroundColor: colors.warningBg,
            border: `1px solid ${colors.warningBorder}`,
            padding: spacing[3],
            borderRadius: radius.md,
            marginBottom: spacing[4],
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: spacing[3],
          }}
        >
          <div>
            <div style={{ fontSize: fontSize.sm, fontWeight: 700, color: colors.warningText }}>
              Service Completed • Payment Due
            </div>
            <p style={{ fontSize: fontSize.xs, color: colors.warningText, margin: `${spacing[1]} 0 0 0` }}>
              Total Payable: <strong>₹{b.pricing?.totalAmount || 450}</strong>
            </p>
          </div>
          <Button
            variant="primary"
            size="sm"
            leftIcon={<CreditCard size={15} strokeWidth={2} />}
            onClick={onPayNow}
          >
            Pay Now (₹{b.pricing?.totalAmount || 450})
          </Button>
        </div>
      ) : null}

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          borderTop: `1px solid ${colors.border}`,
          paddingTop: spacing[3],
          flexWrap: 'wrap',
          gap: spacing[3],
        }}
      >
        <div style={{ fontSize: fontSize.sm, color: colors.textMuted }}>
          Total: <strong style={{ color: colors.text, fontSize: fontSize.base }}>₹{b.pricing?.totalAmount || 450}</strong>
        </div>

        <div style={{ display: 'flex', gap: spacing[2], flexWrap: 'wrap' }}>
          <Button variant="primary" size="sm" leftIcon={<ExternalLink size={14} strokeWidth={2} />} onClick={onTrackLive}>
            Live Status
          </Button>

          <Link to={`/bookings/${b._id}`} className="ui-btn ui-btn--secondary ui-btn--sm" style={{ textDecoration: 'none' }}>
            <span>Details</span>
            <ArrowRight size={14} strokeWidth={2} aria-hidden="true" />
          </Link>

          {(isSearching || isAccepted) ? (
            <Button variant="danger" size="sm" loading={cancelling} loadingText="Cancelling..." onClick={onCancelClick}>
              Cancel
            </Button>
          ) : null}
        </div>
      </div>
    </Card>
  );
};

export default CustomerCurrentBookingsPage;
