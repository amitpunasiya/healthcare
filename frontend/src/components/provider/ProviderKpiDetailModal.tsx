import React, { useEffect } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CalendarCheck,
  CheckCircle,
  Clock,
  CreditCard,
  MapPin,
  User,
  Wallet,
  X,
} from 'lucide-react';
import { Booking } from '../../types';
import { StatusBadge } from '../StatusBadge';
import { buildReadableAddress, calculateHaversineDistance } from '../../utils/location';
import { ProviderKpiModalType } from './ProviderSummaryCards';
import { tokens } from '../../theme/tokens';
import { Badge, Button, Card, EmptyState } from '../ui';

interface ProviderKpiDetailModalProps {
  modalType: ProviderKpiModalType | null;
  onClose: () => void;
  todayBookingsList: any[];
  todayEarningsTotal: number;
  todayPlatformCommission: number;
  pendingRequests: Booking[];
  cashPayables: any[];
  cashSummary: any;
  providerCoords: { latitude: number; longitude: number } | null;
  isVerifiedProvider: boolean;
  processingId: string | null;
  onAcceptRequest: (bookingId: string) => void;
  onRejectRequest: (bookingId: string) => void;
  onOpenPayDue: () => void;
  onGoToEarnings: () => void;
  onGoToBookings: () => void;
}

const getSettlementBadgeVariant = (status: string): 'success' | 'info' | 'danger' | 'warning' => {
  const s = String(status || 'PENDING').toUpperCase();
  if (s === 'PAID' || s === 'VERIFIED') return 'success';
  if (s === 'SUBMITTED') return 'info';
  if (s === 'OVERDUE') return 'danger';
  return 'warning';
};

const getSettlementStatusLabel = (status: string): string => {
  const s = String(status || 'PENDING').toUpperCase();
  if (s === 'DUE') return 'PENDING';
  return s;
};

export const ProviderKpiDetailModal: React.FC<ProviderKpiDetailModalProps> = ({
  modalType,
  onClose,
  todayBookingsList,
  todayEarningsTotal,
  todayPlatformCommission,
  pendingRequests,
  cashPayables,
  cashSummary,
  providerCoords,
  isVerifiedProvider,
  processingId,
  onAcceptRequest,
  onRejectRequest,
  onOpenPayDue,
  onGoToEarnings,
  onGoToBookings,
}) => {
  useEffect(() => {
    if (!modalType) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalType, onClose]);

  if (!modalType) return null;

  const headerConfig: Record<
    ProviderKpiModalType,
    { title: string; subtitle: string; bg: string; icon: React.ReactNode }
  > = {
    today_bookings: {
      title: "Today's Bookings",
      subtitle: 'All healthcare visits scheduled for today (IST)',
      bg: tokens.colors.primaryLight,
      icon: <CalendarCheck size={20} color={tokens.colors.primary} aria-hidden="true" />,
    },
    today_earnings: {
      title: "Today's Earnings Breakdown",
      subtitle: 'Completed visits, provider earnings, platform fee, and payment status',
      bg: tokens.colors.successBg,
      icon: <Wallet size={20} color={tokens.colors.successText} aria-hidden="true" />,
    },
    pending_bookings: {
      title: 'Pending Booking Requests',
      subtitle: 'Review nearby patient requests and respond promptly',
      bg: tokens.colors.warningBg,
      icon: <Clock size={20} color={tokens.colors.warningText} aria-hidden="true" />,
    },
    due_payment: {
      title: 'Due Payment and Platform Charges',
      subtitle: 'Booking-wise platform charges, due dates, and settlement history',
      bg: tokens.colors.dangerBg,
      icon: <AlertCircle size={20} color={tokens.colors.dangerText} aria-hidden="true" />,
    },
  };

  const cfg = headerConfig[modalType];
  const todayCompletedItems = todayBookingsList.filter(
    (b) => b.isCompleted || b.status === 'COMPLETED' || b.status === 'PAID'
  );
  const totalDueAmount = cashSummary?.totalPlatformFeeDue ?? 0;

  return (
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="kpi-modal-heading"
      data-testid={`kpi-modal-${modalType}`}
      onClick={onClose}
      style={{ zIndex: 1500 }}
    >
      <div
        className="modal-content"
        onClick={(e) => e.stopPropagation()}
        style={{
          maxWidth: '640px',
          width: '100%',
          maxHeight: '86vh',
          padding: 0,
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          borderRadius: tokens.radius.lg,
          backgroundColor: tokens.colors.surface,
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: `${tokens.spacing[4]} ${tokens.spacing[6]}`,
            backgroundColor: cfg.bg,
            borderBottom: `1px solid ${tokens.colors.border}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: tokens.spacing[3],
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[3] }}>
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: tokens.radius.md,
                backgroundColor: tokens.colors.surface,
                border: `1px solid ${tokens.colors.border}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              {cfg.icon}
            </div>
            <div>
              <h2
                id="kpi-modal-heading"
                style={{ margin: 0, fontSize: tokens.fontSize.lg, fontWeight: 700, color: tokens.colors.text }}
              >
                {cfg.title}
              </h2>
              <p style={{ margin: '2px 0 0', fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
                {cfg.subtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            className="ui-icon-btn"
            aria-label="Close modal"
            data-testid="kpi-modal-close"
            onClick={onClose}
            style={{ backgroundColor: tokens.colors.surface }}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div style={{ padding: tokens.spacing[4], overflowY: 'auto', flex: 1 }}>
          {/* 1. TODAY'S BOOKINGS */}
          {modalType === 'today_bookings' && (
            <>
              {todayBookingsList.length === 0 ? (
                <EmptyState
                  variant="empty"
                  icon={<CalendarCheck size={28} aria-hidden="true" />}
                  title="No bookings scheduled for today"
                  description="Turn your availability toggle ON to receive nearby home healthcare visits today."
                />
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[3] }}>
                  {todayBookingsList.map((b: any) => {
                    const loc =
                      buildReadableAddress(b.serviceAddress || {}).singleLine ||
                      b.serviceAddress?.addressLine1 ||
                      b.serviceAddress?.city ||
                      'Indore';
                    return (
                      <Card key={b._id} padding="md">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
                          <span style={{ fontWeight: 700, color: tokens.colors.text, fontSize: tokens.fontSize.base }}>
                            {b.serviceName || b.serviceId?.name || 'Healthcare Service'}
                          </span>
                          <StatusBadge status={b.status} />
                        </div>
                        <div
                          style={{
                            fontSize: tokens.fontSize.sm,
                            color: tokens.colors.textSecondary,
                            fontWeight: 600,
                            marginTop: tokens.spacing[2],
                            display: 'flex',
                            alignItems: 'center',
                            gap: tokens.spacing[2],
                            flexWrap: 'wrap',
                          }}
                        >
                          <User size={14} color={tokens.colors.primary} aria-hidden="true" />
                          <span>{b.customerName || b.customerDetails?.name || 'Patient'}</span>
                          <span style={{ color: tokens.colors.textSubtle }}>#{b.bookingNumber}</span>
                        </div>
                        <div
                          style={{
                            fontSize: tokens.fontSize.xs,
                            color: tokens.colors.textMuted,
                            marginTop: tokens.spacing[2],
                            display: 'flex',
                            alignItems: 'center',
                            gap: tokens.spacing[2],
                          }}
                        >
                          <Clock size={13} aria-hidden="true" />
                          <span>{b.timeSlot?.startTime || 'Scheduled today'}</span>
                        </div>
                        <div
                          style={{
                            fontSize: tokens.fontSize.xs,
                            color: tokens.colors.textMuted,
                            marginTop: tokens.spacing[1],
                            display: 'flex',
                            alignItems: 'center',
                            gap: tokens.spacing[2],
                          }}
                        >
                          <MapPin size={13} color={tokens.colors.primary} aria-hidden="true" />
                          <span>{loc}</span>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {/* 2. TODAY'S EARNINGS */}
          {modalType === 'today_earnings' && (
            <>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
                  gap: tokens.spacing[3],
                  marginBottom: tokens.spacing[4],
                }}
              >
                <div
                  style={{
                    backgroundColor: tokens.colors.successBg,
                    border: `1px solid ${tokens.colors.successBorder}`,
                    borderRadius: tokens.radius.md,
                    padding: tokens.spacing[3],
                    textAlign: 'center',
                  }}
                >
                  <div className="vit-eyebrow" style={{ color: tokens.colors.successText }}>Provider earning</div>
                  <div style={{ fontSize: tokens.fontSize.lg, fontWeight: 700, color: tokens.colors.successText, marginTop: '2px' }}>
                    ₹{Math.round(todayEarningsTotal)}
                  </div>
                </div>
                <div
                  style={{
                    backgroundColor: tokens.colors.surfaceSubtle,
                    border: `1px solid ${tokens.colors.border}`,
                    borderRadius: tokens.radius.md,
                    padding: tokens.spacing[3],
                    textAlign: 'center',
                  }}
                >
                  <div className="vit-eyebrow">Platform fee</div>
                  <div style={{ fontSize: tokens.fontSize.lg, fontWeight: 700, color: tokens.colors.textSecondary, marginTop: '2px' }}>
                    ₹{Math.round(todayPlatformCommission)}
                  </div>
                </div>
                <div
                  style={{
                    backgroundColor: tokens.colors.primaryLight,
                    border: `1px solid ${tokens.colors.primaryBorder}`,
                    borderRadius: tokens.radius.md,
                    padding: tokens.spacing[3],
                    textAlign: 'center',
                  }}
                >
                  <div className="vit-eyebrow" style={{ color: tokens.colors.primary }}>Completed</div>
                  <div style={{ fontSize: tokens.fontSize.lg, fontWeight: 700, color: tokens.colors.primary, marginTop: '2px' }}>
                    {todayCompletedItems.length}
                  </div>
                </div>
              </div>

              {todayCompletedItems.length === 0 ? (
                <EmptyState
                  variant="empty"
                  icon={<Wallet size={28} aria-hidden="true" />}
                  title="No completed earnings yet today"
                  description="Earnings appear here automatically once a visit is completed and settled."
                />
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[3] }}>
                  {todayCompletedItems.map((b: any) => (
                    <Card key={b._id} padding="md">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: tokens.spacing[2] }}>
                        <span style={{ fontWeight: 700, fontSize: tokens.fontSize.base, color: tokens.colors.text }}>
                          {b.serviceName}
                        </span>
                        <span style={{ fontWeight: 700, fontSize: tokens.fontSize.base, color: tokens.colors.successText }}>
                          +₹{b.netEarning || 0}
                        </span>
                      </div>
                      <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, marginTop: tokens.spacing[1] }}>
                        Patient: {b.customerName} • #{b.bookingNumber}
                      </div>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          marginTop: tokens.spacing[2],
                          fontSize: tokens.fontSize.xs,
                          color: tokens.colors.textSecondary,
                        }}
                      >
                        <span>Gross: ₹{b.grossAmount || 0} • Commission: ₹{b.platformFee || 0}</span>
                        <Badge variant={b.paymentStatus === 'PAID' ? 'success' : 'warning'}>
                          {b.paymentStatus || 'PENDING'}
                        </Badge>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </>
          )}

          {/* 3. PENDING BOOKINGS */}
          {modalType === 'pending_bookings' && (
            <>
              {pendingRequests.length === 0 ? (
                <EmptyState
                  variant="empty"
                  icon={<Clock size={28} aria-hidden="true" />}
                  title="No pending booking requests"
                  description="All incoming patient requests have been responded to."
                />
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[3] }}>
                  {pendingRequests.map((b) => {
                    const addr =
                      buildReadableAddress(b.serviceAddress || {}).singleLine ||
                      b.serviceAddress?.addressLine1 ||
                      b.serviceAddress?.city ||
                      'Indore';
                    const dist =
                      providerCoords && b.serviceAddress?.latitude && b.serviceAddress?.longitude
                        ? calculateHaversineDistance(
                            providerCoords.latitude,
                            providerCoords.longitude,
                            b.serviceAddress.latitude,
                            b.serviceAddress.longitude
                          )
                        : (b as any).distanceKm;
                    return (
                      <Card
                        key={b._id}
                        padding="md"
                        style={{
                          borderColor: tokens.colors.warningBorder,
                          backgroundColor: tokens.colors.warningBg,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
                          <span style={{ fontWeight: 700, color: tokens.colors.text, fontSize: tokens.fontSize.base }}>
                            {b.serviceId?.name || 'Healthcare Service'}
                          </span>
                          <StatusBadge status={b.status} />
                        </div>
                        <div style={{ fontSize: tokens.fontSize.sm, color: tokens.colors.textSecondary, fontWeight: 600, marginTop: tokens.spacing[2] }}>
                          Patient: {b.customerDetails?.name || 'Patient'}
                          {(b.customerDetails as any)?.gender ? ` (${(b.customerDetails as any).gender})` : ''}
                        </div>
                        <div
                          style={{
                            fontSize: tokens.fontSize.xs,
                            color: tokens.colors.textMuted,
                            marginTop: tokens.spacing[2],
                            display: 'flex',
                            gap: tokens.spacing[3],
                            flexWrap: 'wrap',
                          }}
                        >
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: tokens.spacing[1] }}>
                            <MapPin size={12} aria-hidden="true" />
                            {addr}{dist !== undefined ? ` (${dist} km)` : ''}
                          </span>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: tokens.spacing[1] }}>
                            <Clock size={12} aria-hidden="true" />
                            {b.bookingDate} • {b.timeSlot?.startTime || 'Scheduled'}
                          </span>
                        </div>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            marginTop: tokens.spacing[3],
                            gap: tokens.spacing[2],
                            flexWrap: 'wrap',
                          }}
                        >
                          <div style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, color: tokens.colors.successText }}>
                            Est. earning: ₹{(b.pricing as any)?.providerAmount || (b.pricing as any)?.providerEarning || b.pricing?.totalAmount || 0}
                          </div>
                          <div style={{ display: 'flex', gap: tokens.spacing[2] }}>
                            <Button
                              type="button"
                              variant="danger"
                              size="sm"
                              disabled={processingId === b._id}
                              onClick={() => onRejectRequest(b._id)}
                            >
                              Reject
                            </Button>
                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              loading={processingId === b._id}
                              disabled={!isVerifiedProvider}
                              leftIcon={<CheckCircle size={14} aria-hidden="true" />}
                              onClick={() => onAcceptRequest(b._id)}
                            >
                              {isVerifiedProvider ? 'Accept' : 'Verify first'}
                            </Button>
                          </div>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {/* 4. DUE PAYMENT HISTORY */}
          {modalType === 'due_payment' && (
            <>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: tokens.spacing[3],
                  backgroundColor: totalDueAmount > 0 ? tokens.colors.dangerBg : tokens.colors.successBg,
                  border: `1px solid ${totalDueAmount > 0 ? tokens.colors.dangerBorder : tokens.colors.successBorder}`,
                  borderRadius: tokens.radius.md,
                  padding: tokens.spacing[4],
                  marginBottom: tokens.spacing[4],
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <div className="vit-eyebrow">Outstanding platform charges</div>
                  <div
                    style={{
                      fontSize: tokens.fontSize.xl,
                      fontWeight: 700,
                      color: totalDueAmount > 0 ? tokens.colors.dangerText : tokens.colors.successText,
                      marginTop: '2px',
                    }}
                  >
                    ₹{Math.round(totalDueAmount)}
                  </div>
                </div>
                {totalDueAmount > 0 && (
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    onClick={() => {
                      onClose();
                      onOpenPayDue();
                    }}
                    leftIcon={<CreditCard size={15} aria-hidden="true" />}
                  >
                    Pay due now
                  </Button>
                )}
              </div>

              {cashPayables.length === 0 ? (
                <EmptyState
                  variant="empty"
                  icon={<CheckCircle size={28} aria-hidden="true" />}
                  title="No pending platform charges"
                  description="Your cash settlement account is up to date."
                />
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[3] }}>
                  {cashPayables.map((item: any) => {
                    const variant = getSettlementBadgeVariant(item.platformSettlementStatus);
                    const label = getSettlementStatusLabel(item.platformSettlementStatus);
                    const dueDateStr = item.paymentDeadline
                      ? new Date(item.paymentDeadline).toLocaleString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : '—';
                    return (
                      <Card key={item._id} padding="md">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
                          <span style={{ fontWeight: 700, fontSize: tokens.fontSize.sm, color: tokens.colors.text }}>
                            {item.bookingId?.serviceId?.name || 'Cash Visit'} • #{item.bookingId?.bookingNumber || item.settlementId}
                          </span>
                          <Badge variant={variant}>{label}</Badge>
                        </div>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            fontSize: tokens.fontSize.xs,
                            color: tokens.colors.textSecondary,
                            marginTop: tokens.spacing[2],
                            flexWrap: 'wrap',
                            gap: tokens.spacing[2],
                          }}
                        >
                          <span>
                            Platform charge: <strong style={{ color: tokens.colors.dangerText }}>₹{item.platformPayableAmount || item.platformFee || 0}</strong>
                          </span>
                          <span>
                            Due date: <strong>{dueDateStr}</strong>
                          </span>
                        </div>
                        {item.platformPaymentTxnId && (
                          <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, marginTop: tokens.spacing[1] }}>
                            Ref: {item.platformPaymentTxnId}
                          </div>
                        )}
                      </Card>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer CTA */}
        <div
          style={{
            padding: `${tokens.spacing[3]} ${tokens.spacing[4]}`,
            borderTop: `1px solid ${tokens.colors.border}`,
            backgroundColor: tokens.colors.surfaceSubtle,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: tokens.spacing[3],
          }}
        >
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>
            Close
          </Button>
          {modalType === 'today_earnings' || modalType === 'due_payment' ? (
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => {
                onClose();
                onGoToEarnings();
              }}
              rightIcon={<ArrowRight size={14} aria-hidden="true" />}
            >
              Full earnings ledger
            </Button>
          ) : (
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => {
                onClose();
                onGoToBookings();
              }}
              rightIcon={<ArrowRight size={14} aria-hidden="true" />}
            >
              All bookings
            </Button>
          )}
        </div>
      </div>
    </div>
  );
};
