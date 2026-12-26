import React, { useCallback, useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import api, { getApiBaseUrl } from '../api/client';
import { io, Socket } from 'socket.io-client';
import { RazorpayCheckoutModal } from '../components/payment/RazorpayCheckoutModal';
import { AssignedProfessionalCard } from '../components/AssignedProfessionalCard';
import { Badge, Button, Card, EmptyState, Input, Modal, Select, SkeletonCard } from '../components/ui';
import { colors, fontSize, radius, spacing } from '../theme/tokens';
import {
  ShieldCheck,
  CheckCircle2,
  Clock,
  MapPin,
  AlertCircle,
  RefreshCw,
  CreditCard,
  Key,
  Play,
  ArrowRight,
  ArrowLeft,
  XCircle,
  HelpCircle,
  Check,
  Lock,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const CANCELLATION_REASONS = [
  { value: 'Changed my plans', label: 'Changed my plans' },
  { value: 'Need to reschedule', label: 'Need to reschedule' },
  { value: 'Booked by mistake', label: 'Booked by mistake' },
  { value: 'Waiting time too long', label: 'Waiting time too long' },
  { value: 'Found alternative care', label: 'Found alternative care' },
  { value: 'Other', label: 'Other' },
];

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
  const [cancelReasonChoice, setCancelReasonChoice] = useState('Changed my plans');
  const [customCancelReason, setCustomCancelReason] = useState('');

  const fetchLiveStatus = useCallback(async () => {
    if (!bookingId) return;
    try {
      const res = await api.get(`/bookings/${bookingId}/live-status`);
      if (res.data.success) {
        setBooking(res.data.booking);
        setErrorMsg('');
      }
    } catch (err: any) {
      console.error('Error fetching live status:', err);
      setErrorMsg(err.response?.data?.message || 'Could not load booking status');
    } finally {
      setLoading(false);
    }
  }, [bookingId]);

  const handleConfirmCancel = async () => {
    if (!bookingId) return;
    const finalReason =
      cancelReasonChoice === 'Other'
        ? customCancelReason.trim() || 'Other'
        : cancelReasonChoice.trim() || 'Cancelled by patient';

    setCancelling(true);
    setCancelError('');
    try {
      const res = await api.patch(`/bookings/${bookingId}/cancel`, {
        cancellationReason: finalReason,
        reason: finalReason,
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
    void fetchLiveStatus();
    const interval = setInterval(() => void fetchLiveStatus(), 3000);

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
        void fetchLiveStatus();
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
  }, [user, bookingId, navigate, fetchLiveStatus]);

  if (loading) {
    return (
      <div className="vit-page vit-page--narrow" style={{ maxWidth: '720px' }}>
        <SkeletonCard lines={4} />
      </div>
    );
  }

  if (errorMsg || !booking) {
    return (
      <div className="vit-page vit-page--narrow" style={{ maxWidth: '720px' }}>
        <EmptyState
          variant="error"
          title="Booking Status Unavailable"
          description={errorMsg || 'Booking record could not be found.'}
          actionLabel="Retry"
          onAction={() => void fetchLiveStatus()}
          secondaryActionLabel="Return Home"
          onSecondaryAction={() => navigate('/')}
        />
      </div>
    );
  }

  const {
    bookingNumber,
    status,
    paymentStatus,
    serviceId,
    serviceCategoryId,
    pricing,
    nearbyProviderCount = 0,
    acceptedCount = 0,
    waitingCount = 0,
    serviceOtp,
    serviceStartedAt,
    serviceCompletedAt,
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
    <div className="vit-page vit-page--narrow" style={{ maxWidth: '740px' }}>
      <div style={{ marginBottom: spacing[4] }}>
        <Button variant="ghost" size="sm" leftIcon={<ArrowLeft size={16} />} onClick={() => navigate('/my-bookings')}>
          My Bookings
        </Button>
      </div>

      {/* Top Header */}
      <div className="vit-page-header vit-page-header--center">
        <span className="vit-eyebrow">Live Service Dispatch</span>
        <h1 className="vit-h1">{serviceName} Request</h1>
        <p className="vit-subtitle" style={{ fontSize: fontSize.sm }}>
          Reference ID: <strong>#{bookingNumber}</strong>
        </p>
      </div>

      {/* STATE 1: SEARCHING */}
      {isSearching ? (
        <Card padding="lg" style={{ textAlign: 'center', borderColor: colors.primaryBorder }}>
          <div
            style={{
              width: '64px',
              height: '64px',
              borderRadius: radius.full,
              backgroundColor: colors.primaryLight,
              color: colors.primary,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: `0 auto ${spacing[4]}`,
            }}
          >
            <span className="ui-spinner" aria-hidden="true" style={{ width: '28px', height: '28px', borderWidth: '3px' }} />
          </div>

          <h2 className="vit-h2">Finding a {categoryName} Specialist Nearby</h2>
          <p className="vit-subtitle" style={{ fontSize: fontSize.sm, marginBottom: spacing[6] }}>
            Broadcasting your visit request to verified specialists within 5 km of your address.
          </p>

          {/* Status Counts */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))',
              gap: spacing[3],
              backgroundColor: colors.surfaceSubtle,
              padding: spacing[4],
              borderRadius: radius.md,
              border: `1px solid ${colors.border}`,
              marginBottom: spacing[6],
            }}
          >
            <div>
              <div style={{ fontSize: fontSize.xs, color: colors.textMuted, fontWeight: 700, textTransform: 'uppercase' }}>
                Nearby Found
              </div>
              <div style={{ fontSize: fontSize.xl, fontWeight: 800, color: colors.primary, marginTop: spacing[1] }}>
                {nearbyProviderCount}
              </div>
              <span style={{ fontSize: fontSize.xs, color: colors.textMuted, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <MapPin size={12} strokeWidth={2} aria-hidden="true" /> Within 5 km
              </span>
            </div>

            <div>
              <div style={{ fontSize: fontSize.xs, color: colors.textMuted, fontWeight: 700, textTransform: 'uppercase' }}>
                Accepted
              </div>
              <div style={{ fontSize: fontSize.xl, fontWeight: 800, color: colors.successText, marginTop: spacing[1] }}>
                {acceptedCount}
              </div>
              <span style={{ fontSize: fontSize.xs, color: colors.successText, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <Check size={12} strokeWidth={2} aria-hidden="true" /> Specialist Ready
              </span>
            </div>

            <div>
              <div style={{ fontSize: fontSize.xs, color: colors.textMuted, fontWeight: 700, textTransform: 'uppercase' }}>
                Waiting
              </div>
              <div style={{ fontSize: fontSize.xl, fontWeight: 800, color: colors.warningText, marginTop: spacing[1] }}>
                {waitingCount}
              </div>
              <span style={{ fontSize: fontSize.xs, color: colors.textMuted, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <Clock size={12} strokeWidth={2} aria-hidden="true" /> Responding
              </span>
            </div>
          </div>

          <div style={{ marginBottom: spacing[4] }}>
            <Button
              type="button"
              id="cancel-request-btn"
              variant="danger"
              fullWidth
              leftIcon={<XCircle size={18} strokeWidth={2} />}
              onClick={() => {
                setCancelReasonChoice('Changed my plans');
                setCustomCancelReason('');
                setCancelError('');
                setShowCancelModal(true);
              }}
            >
              Cancel Request
            </Button>
          </div>

          <div
            style={{
              backgroundColor: colors.successBg,
              border: `1px solid ${colors.successBorder}`,
              color: colors.successText,
              padding: `${spacing[3]} ${spacing[4]}`,
              borderRadius: radius.sm,
              fontSize: fontSize.sm,
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: spacing[2],
              textAlign: 'left',
            }}
          >
            <ShieldCheck size={18} strokeWidth={2} aria-hidden="true" style={{ flexShrink: 0 }} />
            <span>
              <strong>Post-Service Payment Protection:</strong> No upfront payment is required. You pay only after the visit completes.
            </span>
          </div>
        </Card>
      ) : null}

      {/* STATE 2: ACCEPTED */}
      {isAccepted ? (
        <Card padding="lg" style={{ borderColor: colors.successBorder }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: spacing[3], marginBottom: spacing[4], color: colors.successText }}>
            <CheckCircle2 size={28} strokeWidth={2} aria-hidden="true" />
            <div>
              <h2 className="vit-h2" style={{ color: colors.successText, margin: 0 }}>
                Specialist Assigned &amp; On The Way
              </h2>
              <p style={{ fontSize: fontSize.sm, color: colors.textMuted, margin: 0 }}>
                Your verified healthcare provider has accepted the request.
              </p>
            </div>
          </div>

          <AssignedProfessionalCard
            booking={{
              ...booking,
              providerId: booking.assignedProvider || booking.providerId,
            }}
          />

          {/* Fixed Start OTP Card */}
          <div
            style={{
              backgroundColor: colors.infoBg,
              border: `2px dashed ${colors.primary}`,
              padding: spacing[6],
              borderRadius: radius.md,
              textAlign: 'center',
              marginBottom: spacing[4],
            }}
          >
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: spacing[2],
                color: colors.infoText,
                fontWeight: 700,
                fontSize: fontSize.sm,
                marginBottom: spacing[2],
              }}
            >
              <Key size={18} strokeWidth={2} aria-hidden="true" />
              SERVICE START OTP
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
              {serviceOtp || '----'}
            </div>
            <p
              style={{
                fontSize: fontSize.sm,
                color: colors.infoText,
                fontWeight: 600,
                margin: 0,
                display: 'inline-flex',
                alignItems: 'center',
                gap: spacing[1],
              }}
            >
              <Lock size={14} strokeWidth={2} aria-hidden="true" />
              Share this 4-digit OTP with your specialist on arrival to start your session.
            </p>
          </div>

          <div style={{ fontSize: fontSize.sm, color: colors.textMuted, textAlign: 'center' }}>
            Status: <strong>Provider Arriving • Payment Due After Completion</strong>
          </div>

          <div style={{ marginTop: spacing[6], paddingTop: spacing[4], borderTop: `1px solid ${colors.border}` }}>
            <Button
              type="button"
              id="cancel-booking-btn"
              variant="danger"
              fullWidth
              leftIcon={<XCircle size={18} strokeWidth={2} />}
              onClick={() => {
                setCancelReasonChoice('Need to reschedule');
                setCustomCancelReason('');
                setCancelError('');
                setShowCancelModal(true);
              }}
            >
              Cancel Booking
            </Button>
          </div>
        </Card>
      ) : null}

      {/* STATE 3: SERVICE IN PROGRESS */}
      {isInProgress ? (
        <Card padding="lg" style={{ borderColor: colors.primaryBorder }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: spacing[3], marginBottom: spacing[4], color: colors.primary }}>
            <Play size={28} strokeWidth={2} aria-hidden="true" />
            <div>
              <h2 className="vit-h2" style={{ margin: 0 }}>Service Session In Progress</h2>
              <p style={{ fontSize: fontSize.sm, color: colors.textMuted, margin: 0 }}>
                Specialist verified your OTP and started the session.
              </p>
            </div>
          </div>

          <div
            style={{
              backgroundColor: colors.surfaceSubtle,
              padding: spacing[4],
              borderRadius: radius.md,
              border: `1px solid ${colors.border}`,
              marginBottom: spacing[4],
            }}
          >
            <div className="vit-kv-row">
              <span style={{ color: colors.textMuted }}>Requested Service</span>
              <strong>{serviceName}</strong>
            </div>
            <div className="vit-kv-row">
              <span style={{ color: colors.textMuted }}>Started At</span>
              <strong>{serviceStartedAt ? new Date(serviceStartedAt).toLocaleTimeString() : 'In Progress'}</strong>
            </div>
            <div className="vit-kv-row">
              <span style={{ color: colors.textMuted }}>Payment Status</span>
              <strong style={{ color: colors.warningText }}>Due After Completion (₹{pricing?.totalAmount})</strong>
            </div>
          </div>

          <div
            style={{
              backgroundColor: colors.warningBg,
              border: `1px solid ${colors.warningBorder}`,
              borderRadius: radius.md,
              padding: spacing[4],
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: spacing[3],
              flexWrap: 'wrap',
            }}
          >
            <div style={{ fontSize: fontSize.sm, color: colors.warningText, display: 'flex', alignItems: 'center', gap: spacing[2] }}>
              <Lock size={16} strokeWidth={2} aria-hidden="true" />
              <span>
                <strong>Active Session:</strong> Service started after OTP verification; direct cancellation is locked.
              </span>
            </div>
            <Link to="/support" className="ui-btn ui-btn--secondary ui-btn--sm" style={{ textDecoration: 'none' }}>
              <HelpCircle size={15} strokeWidth={2} aria-hidden="true" />
              <span>Contact Support</span>
            </Link>
          </div>
        </Card>
      ) : null}

      {/* STATE 4: COMPLETED -> PAYMENT DUE */}
      {isCompletedPendingPayment && !isPaid ? (
        <Card padding="lg" style={{ borderColor: colors.warningBorder }}>
          <div style={{ textAlign: 'center', marginBottom: spacing[6] }}>
            <CheckCircle2 size={44} strokeWidth={2} color={colors.warning} style={{ margin: `0 auto ${spacing[3]}` }} aria-hidden="true" />
            <h2 className="vit-h2" style={{ color: colors.warningText }}>Service Completed</h2>
            <p className="vit-subtitle" style={{ fontSize: fontSize.sm }}>
              Your specialist marked this session as complete. Complete your payment below.
            </p>
          </div>

          <div
            style={{
              backgroundColor: colors.warningBg,
              border: `1px solid ${colors.warningBorder}`,
              padding: spacing[4],
              borderRadius: radius.md,
              marginBottom: spacing[6],
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing[2] }}>
              <span style={{ fontWeight: 600, color: colors.warningText }}>Service Amount Due:</span>
              <span style={{ fontSize: fontSize.xl, fontWeight: 800, color: colors.warningText }}>
                ₹{pricing?.totalAmount}
              </span>
            </div>
            <div style={{ fontSize: fontSize.xs, color: colors.warningText, display: 'flex', alignItems: 'center', gap: spacing[1] }}>
              <ShieldCheck size={15} strokeWidth={2} aria-hidden="true" />
              <span>Secure checkout via Razorpay (UPI, Cards, NetBanking) or Cash</span>
            </div>
          </div>

          <Button
            variant="primary"
            size="lg"
            fullWidth
            leftIcon={<CreditCard size={20} strokeWidth={2} />}
            onClick={() => setShowPaymentModal(true)}
          >
            Pay ₹{pricing?.totalAmount} Now
          </Button>
        </Card>
      ) : null}

      {/* STATE 5: PAID */}
      {isPaid ? (
        <Card padding="lg" style={{ textAlign: 'center', borderColor: colors.successBorder }}>
          <CheckCircle2 size={48} strokeWidth={2} color={colors.success} style={{ margin: `0 auto ${spacing[3]}` }} aria-hidden="true" />
          <h2 className="vit-h2" style={{ color: colors.successText }}>Payment Successful &amp; Booking Closed</h2>
          <p className="vit-subtitle" style={{ fontSize: fontSize.sm, marginBottom: spacing[6] }}>
            Thank you for choosing Vitlojas. Your payment has been verified and settled.
          </p>

          <div
            style={{
              backgroundColor: colors.successBg,
              border: `1px solid ${colors.successBorder}`,
              padding: spacing[4],
              borderRadius: radius.md,
              textAlign: 'left',
              marginBottom: spacing[6],
            }}
          >
            <div className="vit-kv-row">
              <span>Total Amount Paid</span>
              <strong>₹{pricing?.totalAmount}</strong>
            </div>
            <div className="vit-kv-row">
              <span>Payment Status</span>
              <Badge variant="success">PAID</Badge>
            </div>
            <div className="vit-kv-row">
              <span>Completion Time</span>
              <strong>{serviceCompletedAt ? new Date(serviceCompletedAt).toLocaleString() : 'Completed'}</strong>
            </div>
          </div>

          <Link to="/customer/dashboard" className="ui-btn ui-btn--primary ui-btn--md" style={{ textDecoration: 'none' }}>
            <span>Go to My Dashboard</span>
            <ArrowRight size={16} strokeWidth={2} aria-hidden="true" />
          </Link>
        </Card>
      ) : null}

      {/* STATE 6: NO PROVIDER FOUND */}
      {isNoProvider ? (
        <Card padding="lg" style={{ textAlign: 'center' }}>
          <AlertCircle size={42} strokeWidth={2} color={colors.danger} style={{ margin: `0 auto ${spacing[3]}` }} aria-hidden="true" />
          <h2 className="vit-h2">No Available Specialist Nearby</h2>
          <p className="vit-subtitle" style={{ fontSize: fontSize.sm, marginBottom: spacing[6] }}>
            No verified {categoryName} specialist within 5 km accepted this slot. You were <strong>not charged</strong> any fee.
          </p>
          <Button
            variant="primary"
            leftIcon={<RefreshCw size={16} strokeWidth={2} />}
            onClick={() => navigate('/book?mode=HOME_VISIT')}
          >
            Try Again
          </Button>
        </Card>
      ) : null}

      {/* STATE 7: CANCELLED */}
      {isCancelled ? (
        <Card padding="lg" style={{ textAlign: 'center', borderColor: colors.dangerBorder }}>
          <XCircle size={44} strokeWidth={2} color={colors.danger} style={{ margin: `0 auto ${spacing[3]}` }} aria-hidden="true" />
          <h2 className="vit-h2" style={{ color: colors.dangerText }}>Booking Request Cancelled</h2>
          <p className="vit-subtitle" style={{ fontSize: fontSize.sm, marginBottom: spacing[6] }}>
            {cancellationReason ? `Reason: "${cancellationReason}"` : 'This booking request was cancelled.'}
          </p>

          <div
            style={{
              backgroundColor: colors.dangerBg,
              border: `1px solid ${colors.dangerBorder}`,
              padding: spacing[4],
              borderRadius: radius.md,
              textAlign: 'left',
              margin: `0 auto ${spacing[6]}`,
              maxWidth: '460px',
            }}
          >
            <div className="vit-kv-row">
              <span>Status</span>
              <Badge variant="danger">Cancelled</Badge>
            </div>
            {cancelledAt ? (
              <div className="vit-kv-row">
                <span>Cancelled At</span>
                <strong>{new Date(cancelledAt).toLocaleString()}</strong>
              </div>
            ) : null}
            <div className="vit-kv-row">
              <span>Cancellation Fee</span>
              <strong style={{ color: colors.successText }}>₹0</strong>
            </div>
          </div>

          <div style={{ display: 'flex', gap: spacing[3], justifyContent: 'center', flexWrap: 'wrap' }}>
            <Link to="/customer/dashboard" className="ui-btn ui-btn--secondary ui-btn--md" style={{ textDecoration: 'none' }}>
              <ArrowLeft size={16} strokeWidth={2} aria-hidden="true" />
              <span>Return to Home</span>
            </Link>
            <Button
              variant="primary"
              leftIcon={<RefreshCw size={16} strokeWidth={2} />}
              onClick={() => navigate('/book')}
            >
              Book Again
            </Button>
          </div>
        </Card>
      ) : null}

      {/* Accessible Cancellation Confirmation Modal */}
      <Modal
        open={showCancelModal}
        onClose={() => !cancelling && setShowCancelModal(false)}
        closeOnBackdrop={!cancelling}
        title={isAccepted ? 'Cancel Booking?' : 'Cancel Request?'}
        description={
          isAccepted
            ? 'Are you sure you want to cancel this booking? The assigned specialist will be notified immediately.'
            : 'Are you sure you want to cancel this request? We will stop searching for nearby specialists.'
        }
        size="sm"
        footer={
          <div style={{ display: 'flex', gap: spacing[2], justifyContent: 'flex-end', flexWrap: 'wrap' }}>
            <Button
              variant="secondary"
              disabled={cancelling}
              onClick={() => setShowCancelModal(false)}
            >
              {isAccepted ? 'Keep Booking' : 'Keep Request'}
            </Button>
            <Button
              id="confirm-cancel-btn"
              variant="danger"
              loading={cancelling}
              loadingText="Cancelling..."
              onClick={() => void handleConfirmCancel()}
            >
              {isAccepted ? 'Yes, Cancel Booking' : 'Yes, Cancel Request'}
            </Button>
          </div>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[3] }}>
          <Select
            label="Reason for cancellation (optional)"
            value={cancelReasonChoice}
            onChange={(e) => setCancelReasonChoice(e.target.value)}
            options={CANCELLATION_REASONS}
          />

          {cancelReasonChoice === 'Other' ? (
            <Input
              label="Specify cancellation reason"
              type="text"
              placeholder="Enter your reason..."
              value={customCancelReason}
              onChange={(e) => setCustomCancelReason(e.target.value)}
            />
          ) : null}

          {cancelError ? (
            <div
              role="alert"
              style={{
                backgroundColor: colors.dangerBg,
                border: `1px solid ${colors.dangerBorder}`,
                color: colors.dangerText,
                padding: `${spacing[2]} ${spacing[3]}`,
                borderRadius: radius.sm,
                fontSize: fontSize.xs,
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                gap: spacing[2],
              }}
            >
              <AlertCircle size={15} strokeWidth={2} aria-hidden="true" />
              <span>{cancelError}</span>
            </div>
          ) : null}
        </div>
      </Modal>

      {/* Post-Service Razorpay / Cash Checkout Modal */}
      {showPaymentModal ? (
        <RazorpayCheckoutModal
          bookingId={booking._id}
          bookingNumber={bookingNumber}
          totalAmount={pricing?.totalAmount || 0}
          onSuccess={() => {
            setShowPaymentModal(false);
            void fetchLiveStatus();
          }}
          onClose={() => setShowPaymentModal(false)}
        />
      ) : null}
    </div>
  );
};
