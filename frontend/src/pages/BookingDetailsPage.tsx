import React, { useCallback, useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Booking } from '../types';
import { StatusBadge } from '../components/StatusBadge';
import { RazorpayCheckoutModal } from '../components/payment/RazorpayCheckoutModal';
import { LiveTrackingWebCard } from '../components/LiveTrackingWebCard';
import { AssignedProfessionalCard } from '../components/AssignedProfessionalCard';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  Select,
  SkeletonCard,
  Table,
  TableColumn,
  useToast,
} from '../components/ui';
import { colors, fontSize, radius, spacing } from '../theme/tokens';
import { Repeat, ArrowLeft, XCircle, Lock, Check } from 'lucide-react';

export const BookingDetailsPage: React.FC = () => {
  const { user } = useAuth();
  const { bookingId } = useParams<{ bookingId: string }>();
  const navigate = useNavigate();
  const toast = useToast();

  const [booking, setBooking] = useState<Booking | null>(null);
  const [childSessions, setChildSessions] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [showCheckoutModal, setShowCheckoutModal] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelPreviewLoading, setCancelPreviewLoading] = useState(false);
  const [cancelPreview, setCancelPreview] = useState<any>(null);
  const [selectedCancelReason, setSelectedCancelReason] = useState('Change of plans / no longer needed');
  const [customCancelNote, setCustomCancelNote] = useState('');

  const fetchDetails = useCallback(async () => {
    if (!bookingId) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await api.get(`/bookings/${bookingId}`);
      if (res.data.success) {
        setBooking(res.data.booking);
        if (res.data.childSessions) {
          setChildSessions(res.data.childSessions);
        }
      } else {
        setBooking(null);
      }
    } catch (err: any) {
      console.error('Failed to load booking details', err);
      setErrorMsg(err.response?.data?.message || 'Unable to load booking record.');
    } finally {
      setLoading(false);
    }
  }, [bookingId]);

  useEffect(() => {
    if (!user) {
      navigate(`/auth/login?redirect=/bookings/${bookingId}`);
      return;
    }
    if (bookingId) void fetchDetails();
  }, [user, bookingId, navigate, fetchDetails]);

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
    } catch {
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
        toast.success('Booking cancelled.');
        setShowCancelModal(false);
        await fetchDetails();
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to cancel booking.');
    } finally {
      setCancelling(false);
    }
  };

  if (loading) {
    return (
      <div className="vit-page vit-page--narrow">
        <SkeletonCard lines={4} />
        <div className="vit-grid--split" style={{ marginTop: spacing[6] }}>
          <SkeletonCard lines={4} />
          <SkeletonCard lines={4} />
        </div>
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div className="vit-page vit-page--narrow">
        <EmptyState
          variant="error"
          title="Could not load booking details"
          description={errorMsg}
          actionLabel="Retry"
          onAction={() => void fetchDetails()}
          secondaryActionLabel="Back to Bookings"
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
          title="Booking not found"
          description="This booking record does not exist or access is restricted."
          actionLabel="My Bookings"
          onAction={() => navigate('/my-bookings')}
        />
      </div>
    );
  }

  const cancelReasonsList: string[] =
    cancelPreview?.cancellationReasons || [
      'Change of plans / no longer needed',
      'Booked by mistake or wrong time slot',
      'Need to reschedule to another date/time',
      'Provider delayed / taking too long',
      'Other reason',
    ];

  const childColumns: TableColumn<Booking>[] = [
    {
      key: 'session',
      header: 'Session #',
      render: (s) => <strong>#{s.bookingNumber}</strong>,
    },
    {
      key: 'date',
      header: 'Date',
      render: (s) => s.bookingDate,
    },
    {
      key: 'slot',
      header: 'Time Slot',
      render: (s) => `${s.timeSlot?.startTime || ''} - ${s.timeSlot?.endTime || ''}`,
    },
    {
      key: 'status',
      header: 'Status',
      render: (s) => <StatusBadge status={s.status} />,
    },
  ];

  return (
    <div className="vit-page vit-page--narrow">
      <div style={{ marginBottom: spacing[4] }}>
        <Button variant="ghost" size="sm" leftIcon={<ArrowLeft size={16} strokeWidth={2} />} onClick={() => navigate(-1)}>
          Back to Bookings
        </Button>
      </div>

      {/* Header Card */}
      <Card padding="lg" style={{ marginBottom: spacing[6] }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            flexWrap: 'wrap',
            gap: spacing[3],
            marginBottom: spacing[3],
          }}
        >
          <div>
            <span className="vit-eyebrow" style={{ color: colors.textMuted }}>BOOKING REFERENCE</span>
            <h1 className="vit-h1" style={{ margin: 0 }}>#{booking.bookingNumber}</h1>
          </div>

          <div style={{ display: 'flex', gap: spacing[2], flexWrap: 'wrap' }}>
            <StatusBadge status={booking.bookingSource} />
            <StatusBadge status={booking.status} />
            {booking.isRecurringParent ? (
              <Badge variant="info" icon={<Repeat size={12} strokeWidth={2} aria-hidden="true" />}>
                Recurring Plan ({booking.planStatus || 'ACTIVE'})
              </Badge>
            ) : null}
          </div>
        </div>

        <div style={{ display: 'flex', gap: spacing[6], flexWrap: 'wrap', fontSize: fontSize.sm, color: colors.textMuted }}>
          <span><strong>Service Mode:</strong> {booking.serviceMode.replace('_', ' ')}</span>
          <span><strong>Engagement:</strong> {booking.engagementType.replace('_', ' ')}</span>
          <span><strong>Created:</strong> {new Date(booking.createdAt).toLocaleDateString()}</span>
        </div>

        {booking.status === 'REJECTED' ? (
          <div
            role="status"
            style={{
              marginTop: spacing[4],
              backgroundColor: colors.dangerBg,
              border: `1px solid ${colors.dangerBorder}`,
              padding: spacing[4],
              borderRadius: radius.md,
            }}
          >
            <div style={{ color: colors.dangerText, fontWeight: 800, fontSize: fontSize.base, marginBottom: spacing[1] }}>
              Request Declined
            </div>
            <p style={{ color: colors.textSecondary, fontSize: fontSize.sm, margin: `0 0 ${spacing[3]} 0` }}>
              {typeof booking.providerId === 'object' && (booking.providerId as any)?.fullName
                ? `${(booking.providerId as any).fullName} could not accept this booking request.`
                : 'The specialist could not accept this booking request.'}
              {booking.rejectionReason ? (
                <span style={{ display: 'block', fontStyle: 'italic', color: colors.dangerText, marginTop: spacing[1] }}>
                  Reason: &ldquo;{booking.rejectionReason}&rdquo;
                </span>
              ) : null}
            </p>

            <div style={{ fontWeight: 700, fontSize: fontSize.sm, color: colors.text, marginBottom: spacing[2] }}>
              Choose how to proceed:
            </div>

            <div style={{ display: 'flex', gap: spacing[3], flexWrap: 'wrap' }}>
              <Button
                variant="primary"
                size="sm"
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
              >
                Find Available Provider (5 km)
              </Button>

              <Button
                variant="secondary"
                size="sm"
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
              >
                Choose From Previously Booked
              </Button>
            </div>
          </div>
        ) : null}

        {['COMPLETED', 'PAID', 'CANCELLED'].includes(booking.status) ? (
          <div style={{ marginTop: spacing[4] }}>
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Repeat size={15} strokeWidth={2} />}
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
            >
              Book Again
            </Button>
          </div>
        ) : null}
      </Card>

      {/* Real-time Tracking */}
      {['ACCEPTED', 'IN_PROGRESS'].includes(booking.status) ? (
        <LiveTrackingWebCard
          bookingId={booking._id}
          bookingStatus={booking.status}
          serviceOtp={booking.serviceOtp}
          destinationAddress={booking.serviceAddress}
        />
      ) : null}

      <div className="vit-grid--split">
        {/* Left Column */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[4] }}>
          <Card padding="md">
            <h2 className="vit-h2" style={{ fontSize: fontSize.lg, borderBottom: `1px solid ${colors.border}`, paddingBottom: spacing[2] }}>
              Service Details
            </h2>

            <div style={{ fontSize: fontSize.sm, display: 'flex', flexDirection: 'column', gap: spacing[2] }}>
              <div><strong>Service:</strong> {booking.serviceId?.name || 'Healthcare Service'}</div>
              <div><strong>Base Price:</strong> ₹{booking.pricing?.baseFee}</div>
              <div><strong>Duration:</strong> {booking.serviceId?.durationMinutes || 45} mins per session</div>
              {booking.serviceId?.prepInstructions ? (
                <div
                  style={{
                    backgroundColor: colors.warningBg,
                    border: `1px solid ${colors.warningBorder}`,
                    padding: spacing[3],
                    borderRadius: radius.sm,
                    color: colors.warningText,
                    fontSize: fontSize.xs,
                  }}
                >
                  <strong>Preparation:</strong> {booking.serviceId.prepInstructions}
                </div>
              ) : null}

              {(booking as any).items && (booking as any).items.length > 0 ? (
                <div style={{ marginTop: spacing[2], paddingTop: spacing[2], borderTop: `1px solid ${colors.border}` }}>
                  <span style={{ fontSize: fontSize.xs, fontWeight: 700, color: colors.textMuted, textTransform: 'uppercase' }}>
                    Ordered Diagnostic Tests ({(booking as any).items.length})
                  </span>
                  <div style={{ marginTop: spacing[1] }}>
                    {(booking as any).items.map((it: any, idx: number) => (
                      <div key={idx} className="vit-kv-row">
                        <span>{it.name}</span>
                        <strong>₹{it.price}</strong>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          </Card>

          <AssignedProfessionalCard booking={booking} />

          <Card padding="md">
            <h2 className="vit-h2" style={{ fontSize: fontSize.lg, borderBottom: `1px solid ${colors.border}`, paddingBottom: spacing[2] }}>
              Patient &amp; Delivery Address
            </h2>

            <div style={{ fontSize: fontSize.sm, display: 'flex', flexDirection: 'column', gap: spacing[2] }}>
              <div><strong>Patient Name:</strong> {booking.customerDetails?.name}</div>
              {booking.bookingFor ? (
                <div>
                  <strong>Booking For:</strong>{' '}
                  {booking.bookingFor === 'SELF' ? 'Myself' : 'Someone Else (Family Member / Other Person)'}
                </div>
              ) : null}
              {booking.patientType ? (
                <div>
                  <strong>Patient Profile:</strong>{' '}
                  <span style={{ fontWeight: 600, color: colors.primary }}>
                    {booking.patientType === 'CHILD'
                      ? 'Child Patient'
                      : booking.patientType === 'FEMALE'
                      ? 'Female Patient'
                      : 'Male Patient'}
                  </span>
                </div>
              ) : null}
              {booking.preferredProviderGender && booking.preferredProviderGender !== 'NO_PREFERENCE' ? (
                <div>
                  <strong>Required Provider:</strong>{' '}
                  <span style={{ fontWeight: 600, color: colors.secondary }}>
                    {booking.preferredProviderGender === 'FEMALE' ? 'Female Specialist' : 'Male Specialist'}
                  </span>
                </div>
              ) : null}
              <div><strong>Phone:</strong> {booking.customerDetails?.phone}</div>
              {booking.customerDetails?.email ? <div><strong>Email:</strong> {booking.customerDetails.email}</div> : null}

              {booking.serviceAddress ? (
                <div style={{ marginTop: spacing[2], paddingTop: spacing[2], borderTop: `1px solid ${colors.border}` }}>
                  <strong>Home Visit Address:</strong>
                  <p style={{ color: colors.textMuted, margin: `${spacing[1]} 0 0 0` }}>
                    {booking.serviceAddress.addressLine1}, {booking.serviceAddress.city}, {booking.serviceAddress.state} - {booking.serviceAddress.pincode}
                  </p>
                </div>
              ) : null}
            </div>
          </Card>
        </div>

        {/* Right Column */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[4] }}>
          <Card padding="md">
            <h2 className="vit-h2" style={{ fontSize: fontSize.lg, borderBottom: `1px solid ${colors.border}`, paddingBottom: spacing[2] }}>
              Financial Summary
            </h2>

            <div style={{ fontSize: fontSize.sm }}>
              <div className="vit-kv-row">
                <span>Service Fee</span>
                <span>₹{booking.pricing?.baseFee}</span>
              </div>
              {booking.pricing?.homeCollectionFee > 0 ? (
                <div className="vit-kv-row">
                  <span>Home Collection Fee</span>
                  <span>₹{booking.pricing.homeCollectionFee}</span>
                </div>
              ) : null}
              <div
                style={{
                  borderTop: `1px solid ${colors.borderStrong}`,
                  paddingTop: spacing[3],
                  marginTop: spacing[2],
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: fontSize.lg,
                  fontWeight: 800,
                }}
              >
                <span>Total Amount</span>
                <span style={{ color: colors.primary }}>₹{booking.pricing?.totalAmount}</span>
              </div>

              {booking.status === 'PENDING' ? (
                <Button
                  variant="primary"
                  fullWidth
                  onClick={() => setShowCheckoutModal(true)}
                  style={{ marginTop: spacing[4] }}
                >
                  Pay ₹{booking.pricing?.totalAmount} Now via Razorpay
                </Button>
              ) : null}
            </div>
          </Card>

          <Card padding="md">
            <h2 className="vit-h2" style={{ fontSize: fontSize.lg, borderBottom: `1px solid ${colors.border}`, paddingBottom: spacing[2] }}>
              Status History Timeline
            </h2>

            <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[2] }}>
              {booking.statusHistory?.map((h, idx) => (
                <div
                  key={idx}
                  style={{
                    padding: `${spacing[2]} ${spacing[3]}`,
                    backgroundColor: colors.surfaceSubtle,
                    borderRadius: radius.xs,
                    borderLeft: `3px solid ${colors.primary}`,
                    fontSize: fontSize.xs,
                  }}
                >
                  <div style={{ fontWeight: 700, color: colors.text }}>{h.status}</div>
                  <div style={{ color: colors.textMuted }}>
                    {new Date(h.timestamp).toLocaleString()} {h.notes ? `— ${h.notes}` : ''}
                  </div>
                </div>
              ))}
            </div>

            <div
              data-testid="booking-details-policy-box"
              style={{
                marginTop: spacing[4],
                padding: spacing[3],
                backgroundColor: colors.surfaceSubtle,
                border: `1px solid ${colors.border}`,
                borderRadius: radius.sm,
                fontSize: fontSize.xs,
                color: colors.textSecondary,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: spacing[2], marginBottom: spacing[1], flexWrap: 'wrap' }}>
                <strong style={{ color: colors.primary }}>Cancellation &amp; Refund Policy</strong>
                <Badge variant="info">
                  v{(booking as any).policySnapshot?.cancellationPolicyVersion || '1.0'}
                </Badge>
              </div>
              <p style={{ margin: `0 0 ${spacing[2]} 0`, color: colors.textMuted, lineHeight: 1.45 }}>
                {(booking as any).policySnapshot?.summary ||
                  'Free cancellation (₹0) before provider acceptance. Clear charges apply after acceptance until provider arrival.'}
              </p>
              <Link
                to={user?.role === 'PROVIDER' ? '/provider/policies' : '/customer/policies'}
                style={{ color: colors.primary, fontWeight: 700, textDecoration: 'underline' }}
              >
                View Full Vitlojas Policies
              </Link>
            </div>

            {['REQUESTED', 'SEARCHING', 'PENDING', 'ACCEPTED'].includes(booking.status) ? (
              (booking as any).providerArrivedAt && user?.role === 'CUSTOMER' ? (
                <div
                  data-testid="booking-arrived-cancel-disabled"
                  style={{
                    marginTop: spacing[4],
                    padding: spacing[3],
                    backgroundColor: colors.warningBg,
                    border: `1px solid ${colors.warningBorder}`,
                    borderRadius: radius.sm,
                    fontSize: fontSize.xs,
                    color: colors.warningText,
                  }}
                >
                  <strong>Provider Arrived at Location:</strong> Standard cancellation is disabled once your provider has arrived. If the provider did not actually arrive, raise a complaint and request a refund.
                  <div style={{ marginTop: spacing[2] }}>
                    <Link
                      to="/complaints"
                      className="ui-btn ui-btn--secondary ui-btn--sm ui-btn--full"
                      style={{ textDecoration: 'none' }}
                    >
                      Report Non-Arrival / Raise Complaint
                    </Link>
                  </div>
                </div>
              ) : (
                <Button
                  type="button"
                  data-testid="open-cancel-booking-modal-btn"
                  variant="danger"
                  size="sm"
                  fullWidth
                  loading={cancelling}
                  loadingText="Cancelling..."
                  leftIcon={<XCircle size={15} strokeWidth={2} />}
                  onClick={() => void openCancelModal()}
                  style={{ marginTop: spacing[4] }}
                >
                  Cancel Booking
                </Button>
              )
            ) : null}

            {booking.status === 'CANCELLED' ? (
              <div
                style={{
                  marginTop: spacing[4],
                  padding: spacing[4],
                  backgroundColor: colors.dangerBg,
                  border: `1px solid ${colors.dangerBorder}`,
                  borderRadius: radius.sm,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2], color: colors.dangerText, fontWeight: 700, marginBottom: spacing[1], fontSize: fontSize.sm }}>
                  <XCircle size={16} strokeWidth={2} aria-hidden="true" />
                  {booking.cancelledByRole === 'CUSTOMER' ? 'Cancelled by Patient' : 'Booking Cancelled'}
                </div>
                {booking.cancelledAt ? (
                  <div style={{ fontSize: fontSize.xs, color: colors.dangerText, marginBottom: spacing[1] }}>
                    Cancelled on: <strong>{new Date(booking.cancelledAt).toLocaleString()}</strong>
                  </div>
                ) : null}
                {booking.cancellationReason ? (
                  <div style={{ fontSize: fontSize.xs, color: colors.textSecondary, marginBottom: spacing[1] }}>
                    Reason: <em>{booking.cancellationReason}</em>
                  </div>
                ) : null}
                <div style={{ fontSize: fontSize.xs, color: colors.successText, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <Check size={13} strokeWidth={2} aria-hidden="true" />
                  ₹0 Cancellation Fee Charged
                </div>
              </div>
            ) : null}

            {booking.status === 'IN_PROGRESS' ? (
              <div
                style={{
                  marginTop: spacing[4],
                  padding: spacing[3],
                  backgroundColor: colors.warningBg,
                  border: `1px solid ${colors.warningBorder}`,
                  borderRadius: radius.sm,
                  fontSize: fontSize.xs,
                  color: colors.warningText,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: spacing[1], fontWeight: 700, marginBottom: spacing[2] }}>
                  <Lock size={14} strokeWidth={2} aria-hidden="true" />
                  Active Service Session: Cancellation locked after OTP start.
                </div>
                <Link to="/support" className="ui-btn ui-btn--secondary ui-btn--sm ui-btn--full" style={{ textDecoration: 'none' }}>
                  Contact Support
                </Link>
              </div>
            ) : null}
          </Card>
        </div>
      </div>

      {/* Recurring Child Sessions Table (Auto-stacks to mobile cards below 768px) */}
      {booking.isRecurringParent ? (
        <Card padding="md" style={{ marginTop: spacing[6] }}>
          <h2 className="vit-h2" style={{ display: 'flex', alignItems: 'center', gap: spacing[2] }}>
            <Repeat size={20} strokeWidth={2} color={colors.primary} aria-hidden="true" />
            <span>Scheduled Child Sessions ({childSessions.length})</span>
          </h2>
          <p style={{ color: colors.textMuted, fontSize: fontSize.sm, marginBottom: spacing[4] }}>
            Recurring Schedule: <strong>{booking.recurringConfig?.frequency}</strong> for{' '}
            <strong>{booking.recurringConfig?.durationWeeks} Weeks</strong>.
          </p>

          <Table
            columns={childColumns}
            data={childSessions}
            rowKey={(s) => s._id}
            caption="Recurring scheduled sessions"
            emptyState={
              <EmptyState
                variant="empty"
                title="No child sessions generated yet"
                description="Scheduled session visits will appear here once generated."
              />
            }
          />
        </Card>
      ) : null}

      {/* Accessible Cancellation Modal */}
      <Modal
        open={Boolean(showCancelModal && booking)}
        onClose={() => !cancelling && setShowCancelModal(false)}
        closeOnBackdrop={!cancelling}
        title="Cancellation Confirmation"
        size="md"
      >
        <div data-testid="cancel-confirmation-modal">
          {cancelPreviewLoading ? (
            <div style={{ padding: spacing[6], textAlign: 'center', color: colors.textMuted, fontSize: fontSize.sm }}>
              Checking cancellation charges &amp; refund eligibility...
            </div>
          ) : (
            <>
              <div
                style={{
                  backgroundColor: cancelPreview?.canCancelNormally === false ? colors.warningBg : colors.surfaceSubtle,
                  border: `1px solid ${cancelPreview?.canCancelNormally === false ? colors.warningBorder : colors.border}`,
                  borderRadius: radius.md,
                  padding: spacing[4],
                  marginBottom: spacing[4],
                  fontSize: fontSize.sm,
                }}
              >
                {cancelPreview?.canCancelNormally === false ? (
                  <div style={{ color: colors.warningText, lineHeight: 1.5 }}>
                    <strong>Normal Cancellation Unavailable:</strong> {cancelPreview.blockReason}
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[2] }}>
                    <div className="vit-kv-row">
                      <span style={{ color: colors.textMuted }}>Applicable Charge</span>
                      <strong style={{ color: (cancelPreview?.cancellationCharge || 0) === 0 ? colors.successText : colors.dangerText }}>
                        ₹{cancelPreview?.cancellationCharge ?? 0}
                        {cancelPreview?.beforeProviderAcceptance ? ' (Free before acceptance)' : ''}
                      </strong>
                    </div>
                    <div className="vit-kv-row">
                      <span style={{ color: colors.textMuted }}>Refund Eligibility</span>
                      <strong>
                        {cancelPreview?.isPaidOnline
                          ? cancelPreview?.refundEligible
                            ? `Eligible — ₹${cancelPreview.refundAmount} (${cancelPreview.refundPercentage}%)`
                            : 'Not Eligible'
                          : 'No advance paid (₹0 due)'}
                      </strong>
                    </div>
                    <div className="vit-kv-row">
                      <span style={{ color: colors.textMuted }}>Expected Refund Time</span>
                      <strong style={{ color: colors.primary }}>
                        {cancelPreview?.expectedRefundProcessingTime || '3–5 business days'}
                      </strong>
                    </div>
                    <p style={{ margin: `${spacing[2]} 0 0 0`, fontSize: fontSize.xs, color: colors.textMuted }}>
                      {cancelPreview?.policyNotes || 'Cancellation follows the Vitlojas Cancellation & Refund Policy active at booking time.'}
                    </p>
                  </div>
                )}
              </div>

              {cancelPreview?.canCancelNormally !== false ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[3] }}>
                  <Select
                    label="Select Cancellation Reason"
                    required
                    value={selectedCancelReason}
                    onChange={(e) => setSelectedCancelReason(e.target.value)}
                    options={cancelReasonsList.map((r) => ({ value: r, label: r }))}
                  />

                  <Input
                    label="Additional Details (Optional)"
                    type="text"
                    value={customCancelNote}
                    onChange={(e) => setCustomCancelNote(e.target.value)}
                    placeholder="Optional note for Vitlojas support..."
                  />

                  <div style={{ display: 'flex', gap: spacing[2], justifyContent: 'flex-end', flexWrap: 'wrap', marginTop: spacing[2] }}>
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={cancelling}
                      onClick={() => setShowCancelModal(false)}
                    >
                      Keep Booking
                    </Button>
                    <Button
                      type="button"
                      data-testid="confirm-cancel-booking-btn"
                      variant="danger"
                      loading={cancelling}
                      loadingText="Cancelling..."
                      onClick={() => void handleConfirmCancelBooking()}
                    >
                      Confirm Cancellation
                    </Button>
                  </div>
                </div>
              ) : (
                <div style={{ display: 'flex', gap: spacing[2], justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                  <Button type="button" variant="secondary" onClick={() => setShowCancelModal(false)}>
                    Close
                  </Button>
                  <Link to="/complaints" className="ui-btn ui-btn--primary ui-btn--sm" style={{ textDecoration: 'none' }}>
                    Report Non-Arrival / Raise Complaint
                  </Link>
                </div>
              )}

              <div
                style={{
                  marginTop: spacing[4],
                  paddingTop: spacing[3],
                  borderTop: `1px solid ${colors.border}`,
                  fontSize: fontSize.xs,
                  color: colors.textMuted,
                  display: 'flex',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: spacing[2],
                }}
              >
                <span>Provider did not arrive?</span>
                <Link to="/complaints" style={{ color: colors.primary, fontWeight: 700, textDecoration: 'underline' }}>
                  Raise Complaint &amp; Refund Request
                </Link>
              </div>
            </>
          )}
        </div>
      </Modal>

      {showCheckoutModal && booking ? (
        <RazorpayCheckoutModal
          bookingId={booking._id}
          bookingNumber={booking.bookingNumber}
          totalAmount={booking.pricing?.totalAmount || 0}
          onSuccess={() => {
            setShowCheckoutModal(false);
            void fetchDetails();
          }}
          onClose={() => setShowCheckoutModal(false)}
        />
      ) : null}
    </div>
  );
};
