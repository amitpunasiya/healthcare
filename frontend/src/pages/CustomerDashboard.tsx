import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Booking } from '../types';
import { StatusBadge } from '../components/StatusBadge';
import { Badge, Button, Card, ConfirmDialog, EmptyState, Modal, SkeletonCard, useToast } from '../components/ui';
import { colors, fontSize, radius, spacing } from '../theme/tokens';
import { Calendar, Clock, Eye, XCircle, Repeat } from 'lucide-react';

const STATUS_FILTERS = ['ALL', 'RECURRING_PLANS', 'PENDING', 'ACCEPTED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'];

export const CustomerDashboard: React.FC = () => {
  const { user } = useAuth();
  const toast = useToast();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [selectedFilter, setSelectedFilter] = useState<string>('ALL');
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [childSessions, setChildSessions] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [cancelTargetId, setCancelTargetId] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const fetchBookings = useCallback(async () => {
    setErrorMsg(null);
    try {
      const res = await api.get('/bookings');
      if (res.data.success) {
        setBookings(res.data.bookings || []);
      }
    } catch (err: any) {
      console.error('Failed to fetch bookings', err);
      setErrorMsg(err.response?.data?.message || 'Unable to load your bookings right now.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    void fetchBookings();
  }, [user, fetchBookings]);

  const handleOpenDetails = async (b: Booking) => {
    setSelectedBooking(b);
    setChildSessions([]);
    if (b.isRecurringParent) {
      try {
        const res = await api.get(`/bookings/${b._id}`);
        if (res.data.success && res.data.childSessions) {
          setChildSessions(res.data.childSessions);
        }
      } catch (err) {
        console.error('Failed to load child sessions', err);
      }
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelTargetId) return;
    setCancelling(true);
    try {
      const res = await api.patch(`/bookings/${cancelTargetId}/status`, {
        status: 'CANCELLED',
        notes: 'Cancelled by customer',
      });
      if (res.data.success) {
        toast.success('Booking cancelled.');
        await fetchBookings();
        if (selectedBooking?._id === cancelTargetId) {
          setSelectedBooking(res.data.booking);
        }
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to cancel booking.');
    } finally {
      setCancelling(false);
      setCancelTargetId(null);
    }
  };

  const filteredBookings = bookings.filter((b) => {
    if (selectedFilter === 'ALL') return true;
    if (selectedFilter === 'RECURRING_PLANS') return b.isRecurringParent;
    return b.status === selectedFilter;
  });

  return (
    <div className="vit-page">
      <div className="vit-page-header">
        <h1 className="vit-h1">Patient Portal</h1>
        <p className="vit-subtitle">
          Manage your appointments and recurring care plans
        </p>
      </div>

      {bookings.some((b) => b.status === 'REQUESTED') ? (
        <Card
          padding="md"
          style={{
            marginBottom: spacing[6],
            borderColor: colors.infoBorder,
            backgroundColor: colors.infoBg,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: spacing[3],
              flexWrap: 'wrap',
            }}
          >
            <div style={{ fontSize: fontSize.sm, color: colors.infoText, fontWeight: 600 }}>
              <strong>Request Status:</strong> Pending bookings with status <strong>REQUESTED</strong> have been sent to nearby verified healthcare specialists.
            </div>
            <Link to="/auth/login" className="ui-btn ui-btn--secondary ui-btn--sm" style={{ textDecoration: 'none' }}>
              Switch Account
            </Link>
          </div>
        </Card>
      ) : null}

      {/* Filter Tabs */}
      <div className="vit-pill-row" style={{ marginBottom: spacing[6] }} role="group" aria-label="Filter bookings by status">
        {STATUS_FILTERS.map((st) => (
          <Button
            key={st}
            size="sm"
            variant={selectedFilter === st ? 'primary' : 'secondary'}
            aria-pressed={selectedFilter === st}
            onClick={() => setSelectedFilter(st)}
          >
            {st.replace('_', ' ')}
          </Button>
        ))}
      </div>

      {/* Bookings List */}
      {loading ? (
        <div className="vit-grid">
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
          title="No bookings found"
          description="No appointments match the selected filter."
          actionLabel={selectedFilter !== 'ALL' ? 'Show All Bookings' : 'Book a Visit'}
          onAction={selectedFilter !== 'ALL' ? () => setSelectedFilter('ALL') : undefined}
        />
      ) : (
        <div className="vit-grid">
          {filteredBookings.map((b) => (
            <Card
              key={b._id}
              padding="md"
              style={{
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: spacing[3],
                borderColor: b.isRecurringParent ? colors.primaryBorder : undefined,
              }}
            >
              <div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: spacing[2],
                    flexWrap: 'wrap',
                    marginBottom: spacing[2],
                  }}
                >
                  <span style={{ fontSize: fontSize.xs, fontWeight: 700, color: colors.textMuted }}>
                    #{b.bookingNumber}
                  </span>
                  <div style={{ display: 'flex', gap: spacing[1], flexWrap: 'wrap' }}>
                    {b.isRecurringParent ? (
                      <Badge variant="info" icon={<Repeat size={12} strokeWidth={2} aria-hidden="true" />}>
                        Recurring Plan
                      </Badge>
                    ) : null}
                    <StatusBadge status={b.status} />
                  </div>
                </div>

                <h2 style={{ fontSize: fontSize.base, fontWeight: 700, color: colors.text, margin: `0 0 ${spacing[1]} 0` }}>
                  {b.serviceId?.name || 'Healthcare Service'}
                </h2>

                <p style={{ fontSize: fontSize.xs, color: colors.primary, fontWeight: 600, margin: `0 0 ${spacing[3]} 0` }}>
                  {b.serviceMode.replace('_', ' ')} • {b.engagementType.replace('_', ' ')}
                </p>

                <div
                  style={{
                    fontSize: fontSize.sm,
                    color: colors.textMuted,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: spacing[1],
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: spacing[2] }}>
                    <Calendar size={15} strokeWidth={2} aria-hidden="true" /> Date / Start: {b.bookingDate}
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: spacing[2] }}>
                    <Clock size={15} strokeWidth={2} aria-hidden="true" /> Time Slot: {b.timeSlot?.startTime} - {b.timeSlot?.endTime}
                  </span>
                </div>

                {b.status === 'REJECTED' && b.rejectionReason ? (
                  <div
                    role="status"
                    style={{
                      backgroundColor: colors.dangerBg,
                      border: `1px solid ${colors.dangerBorder}`,
                      padding: `${spacing[2]} ${spacing[3]}`,
                      borderRadius: radius.sm,
                      fontSize: fontSize.xs,
                      color: colors.dangerText,
                      marginTop: spacing[3],
                    }}
                  >
                    <strong>Rejection Reason:</strong> {b.rejectionReason}
                  </div>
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
                <span style={{ fontSize: fontSize.lg, fontWeight: 800, color: colors.text }}>
                  ₹{b.pricing?.totalAmount}
                </span>
                <div style={{ display: 'flex', gap: spacing[2] }}>
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<Eye size={14} strokeWidth={2} />}
                    onClick={() => void handleOpenDetails(b)}
                  >
                    Details
                  </Button>
                  {['PENDING', 'ACCEPTED'].includes(b.status) ? (
                    <Button
                      variant="danger"
                      size="sm"
                      leftIcon={<XCircle size={14} strokeWidth={2} />}
                      onClick={() => setCancelTargetId(b._id)}
                    >
                      Cancel
                    </Button>
                  ) : null}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Details Modal */}
      <Modal
        open={Boolean(selectedBooking)}
        onClose={() => setSelectedBooking(null)}
        title={
          selectedBooking
            ? `${selectedBooking.isRecurringParent ? 'Recurring Plan Details' : 'Booking Details'} #${selectedBooking.bookingNumber}`
            : ''
        }
        size="md"
        footer={
          <Button variant="secondary" fullWidth onClick={() => setSelectedBooking(null)}>
            Close
          </Button>
        }
      >
        {selectedBooking ? (
          <div>
            <div style={{ display: 'flex', gap: spacing[2], flexWrap: 'wrap', marginBottom: spacing[4] }}>
              <StatusBadge status={selectedBooking.status} />
              <StatusBadge status={selectedBooking.bookingSource} />
              {selectedBooking.isRecurringParent ? <Badge variant="info">Recurring Master Plan</Badge> : null}
            </div>

            <div style={{ fontSize: fontSize.sm, display: 'flex', flexDirection: 'column', gap: spacing[2], marginBottom: spacing[4] }}>
              <div><strong>Service:</strong> {selectedBooking.serviceId?.name}</div>
              <div><strong>Service Mode:</strong> {selectedBooking.serviceMode}</div>
              <div>
                <strong>Start Date &amp; Time:</strong> {selectedBooking.bookingDate} ({selectedBooking.timeSlot?.startTime} - {selectedBooking.timeSlot?.endTime})
              </div>
              <div><strong>Total Amount:</strong> ₹{selectedBooking.pricing?.totalAmount}</div>
              {selectedBooking.serviceAddress ? (
                <div>
                  <strong>Address:</strong> {selectedBooking.serviceAddress.addressLine1}, {selectedBooking.serviceAddress.city}
                </div>
              ) : null}
              {selectedBooking.status === 'REJECTED' && selectedBooking.rejectionReason ? (
                <div
                  style={{
                    backgroundColor: colors.dangerBg,
                    border: `1px solid ${colors.dangerBorder}`,
                    padding: spacing[3],
                    borderRadius: radius.sm,
                    color: colors.dangerText,
                    marginTop: spacing[2],
                  }}
                >
                  <strong>Rejection Reason:</strong> {selectedBooking.rejectionReason}
                </div>
              ) : null}
            </div>

            {selectedBooking.isRecurringParent ? (
              <div style={{ marginTop: spacing[4], borderTop: `1px solid ${colors.border}`, paddingTop: spacing[4] }}>
                <h3 style={{ fontSize: fontSize.base, fontWeight: 700, margin: `0 0 ${spacing[3]} 0` }}>
                  Scheduled Sessions ({childSessions.length})
                </h3>

                {childSessions.length === 0 ? (
                  <div style={{ fontSize: fontSize.sm, color: colors.textMuted }}>No child sessions generated yet.</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[2], maxHeight: '220px', overflowY: 'auto' }}>
                    {childSessions.map((s) => (
                      <div
                        key={s._id}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          padding: `${spacing[2]} ${spacing[3]}`,
                          backgroundColor: colors.surfaceSubtle,
                          borderRadius: radius.sm,
                          fontSize: fontSize.sm,
                        }}
                      >
                        <div>
                          <strong>#{s.bookingNumber}</strong> — {s.bookingDate} ({s.timeSlot?.startTime})
                        </div>
                        <StatusBadge status={s.status} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>

      {/* Cancel Confirmation */}
      <ConfirmDialog
        open={Boolean(cancelTargetId)}
        onClose={() => !cancelling && setCancelTargetId(null)}
        onConfirm={() => void handleConfirmCancel()}
        title="Cancel Booking?"
        message="Are you sure you want to cancel this booking or recurring plan?"
        confirmLabel="Yes, Cancel"
        confirmVariant="danger"
        loading={cancelling}
      />
    </div>
  );
};
