import React from 'react';
import {
  X,
  CalendarCheck,
  Wallet,
  Clock,
  AlertCircle,
  MapPin,
  CheckCircle,
  CreditCard,
  ArrowRight,
  User,
} from 'lucide-react';
import { Booking } from '../../types';
import { StatusBadge } from '../StatusBadge';
import { buildReadableAddress, calculateHaversineDistance } from '../../utils/location';
import { ProviderKpiModalType } from './ProviderSummaryCards';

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

const getSettlementStatusPill = (status: string) => {
  const s = String(status || 'PENDING').toUpperCase();
  if (s === 'PAID' || s === 'VERIFIED') {
    return { bg: '#dcfce7', color: '#15803d', label: s };
  }
  if (s === 'SUBMITTED') {
    return { bg: '#e0f2fe', color: '#0369a1', label: 'SUBMITTED' };
  }
  if (s === 'OVERDUE') {
    return { bg: '#fee2e2', color: '#b91c1c', label: 'OVERDUE' };
  }
  return { bg: '#fef3c7', color: '#b45309', label: s === 'DUE' ? 'PENDING' : s };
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
  if (!modalType) return null;

  const headerConfig: Record<
    ProviderKpiModalType,
    { title: string; subtitle: string; color: string; bg: string; icon: React.ReactNode }
  > = {
    today_bookings: {
      title: "Today's Bookings",
      subtitle: 'All healthcare visits scheduled for today (IST)',
      color: '#1d4ed8',
      bg: '#eff6ff',
      icon: <CalendarCheck size={20} color="#2563eb" />,
    },
    today_earnings: {
      title: "Today's Earnings Breakdown",
      subtitle: 'Completed visits, provider earnings, platform commission & payment status',
      color: '#047857',
      bg: '#ecfdf5',
      icon: <Wallet size={20} color="#059669" />,
    },
    pending_bookings: {
      title: 'Pending Booking Requests',
      subtitle: 'Review nearby patient requests and respond quickly',
      color: '#c2410c',
      bg: '#fff7ed',
      icon: <Clock size={20} color="#ea580c" />,
    },
    due_payment: {
      title: 'Due Payment & Platform Charges',
      subtitle: 'Booking-wise platform charges, due dates & settlement history',
      color: '#b91c1c',
      bg: '#fef2f2',
      icon: <AlertCircle size={20} color="#dc2626" />,
    },
  };

  const cfg = headerConfig[modalType];
  const todayCompletedItems = todayBookingsList.filter((b) => b.isCompleted || b.status === 'COMPLETED' || b.status === 'PAID');
  const totalDueAmount = cashSummary?.totalPlatformFeeDue ?? 0;

  return (
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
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
          borderRadius: '20px',
        }}
      >
        {/* Modal Header */}
        <div
          style={{
            padding: '1.15rem 1.35rem',
            backgroundColor: cfg.bg,
            borderBottom: '1px solid #e2e8f0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '12px',
                backgroundColor: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 2px 6px rgba(0,0,0,0.06)',
              }}
            >
              {cfg.icon}
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 900, color: '#0f172a' }}>{cfg.title}</h2>
              <p style={{ margin: '2px 0 0', fontSize: '0.76rem', color: '#475569' }}>{cfg.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close modal"
            data-testid="kpi-modal-close"
            onClick={onClose}
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '50%',
              backgroundColor: '#ffffff',
              border: '1px solid #e2e8f0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <X size={18} color="#475569" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div style={{ padding: '1.15rem 1.35rem', overflowY: 'auto', flex: 1 }}>
          {/* 1. TODAY'S BOOKINGS */}
          {modalType === 'today_bookings' && (
            <>
              {todayBookingsList.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '2.25rem 1rem', color: '#64748b' }}>
                  <CalendarCheck size={36} color="#93c5fd" style={{ margin: '0 auto 0.6rem' }} />
                  <div style={{ fontWeight: 800, color: '#1e293b', fontSize: '0.95rem' }}>No bookings scheduled for today</div>
                  <p style={{ fontSize: '0.8rem', marginTop: '0.25rem' }}>
                    Keep your availability ON to receive today&apos;s nearby home healthcare visits.
                  </p>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  {todayBookingsList.map((b: any) => {
                    const loc =
                      buildReadableAddress(b.serviceAddress || {}).singleLine ||
                      b.serviceAddress?.addressLine1 ||
                      b.serviceAddress?.city ||
                      'Indore';
                    return (
                      <div
                        key={b._id}
                        style={{
                          border: '1px solid #e2e8f0',
                          borderRadius: '14px',
                          padding: '0.9rem 1rem',
                          backgroundColor: '#ffffff',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                          <span style={{ fontWeight: 800, color: '#0f172a', fontSize: '0.92rem' }}>
                            {b.serviceName || b.serviceId?.name || 'Healthcare Service'}
                          </span>
                          <StatusBadge status={b.status} />
                        </div>
                        <div style={{ fontSize: '0.8rem', color: '#334155', fontWeight: 700, marginTop: '0.35rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                          <User size={13} color="#2563eb" />
                          <span>{b.customerName || b.customerDetails?.name || 'Patient'}</span>
                          <span style={{ color: '#94a3b8' }}>•</span>
                          <span style={{ color: '#64748b', fontWeight: 600 }}>#{b.bookingNumber}</span>
                        </div>
                        <div style={{ fontSize: '0.76rem', color: '#64748b', marginTop: '0.3rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                          <Clock size={12} color="#64748b" />
                          <span>{b.timeSlot?.startTime || 'Scheduled Today'}</span>
                        </div>
                        <div style={{ fontSize: '0.76rem', color: '#64748b', marginTop: '0.2rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                          <MapPin size={12} color="#0284c7" />
                          <span>{loc}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {/* 2. TODAY'S EARNINGS */}
          {modalType === 'today_earnings' && (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.65rem', marginBottom: '1rem' }}>
                <div style={{ backgroundColor: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: '12px', padding: '0.75rem', textAlign: 'center' }}>
                  <div style={{ fontSize: '0.68rem', fontWeight: 800, color: '#047857', textTransform: 'uppercase' }}>Provider Earning</div>
                  <div style={{ fontSize: '1.15rem', fontWeight: 900, color: '#059669', marginTop: '2px' }}>₹{Math.round(todayEarningsTotal)}</div>
                </div>
                <div style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '0.75rem', textAlign: 'center' }}>
                  <div style={{ fontSize: '0.68rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>Platform Fee</div>
                  <div style={{ fontSize: '1.15rem', fontWeight: 900, color: '#475569', marginTop: '2px' }}>₹{Math.round(todayPlatformCommission)}</div>
                </div>
                <div style={{ backgroundColor: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: '12px', padding: '0.75rem', textAlign: 'center' }}>
                  <div style={{ fontSize: '0.68rem', fontWeight: 800, color: '#1d4ed8', textTransform: 'uppercase' }}>Completed</div>
                  <div style={{ fontSize: '1.15rem', fontWeight: 900, color: '#2563eb', marginTop: '2px' }}>{todayCompletedItems.length}</div>
                </div>
              </div>

              {todayCompletedItems.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '1.75rem 1rem', color: '#64748b' }}>
                  <Wallet size={34} color="#6ee7b7" style={{ margin: '0 auto 0.5rem' }} />
                  <div style={{ fontWeight: 800, color: '#1e293b', fontSize: '0.92rem' }}>No completed earnings yet today</div>
                  <p style={{ fontSize: '0.78rem', marginTop: '0.2rem' }}>
                    Earnings appear here automatically once a visit is completed and paid.
                  </p>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                  {todayCompletedItems.map((b: any) => (
                    <div
                      key={b._id}
                      style={{
                        border: '1px solid #e2e8f0',
                        borderRadius: '12px',
                        padding: '0.85rem 1rem',
                        backgroundColor: '#ffffff',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontWeight: 800, fontSize: '0.9rem', color: '#0f172a' }}>{b.serviceName}</span>
                        <span style={{ fontWeight: 900, fontSize: '0.96rem', color: '#059669' }}>+₹{b.netEarning || 0}</span>
                      </div>
                      <div style={{ fontSize: '0.76rem', color: '#64748b', marginTop: '0.25rem' }}>
                        Patient: {b.customerName} • #{b.bookingNumber}
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.45rem', fontSize: '0.74rem', color: '#475569' }}>
                        <span>Gross: ₹{b.grossAmount || 0} • Commission: ₹{b.platformFee || 0}</span>
                        <span style={{ fontWeight: 800, color: b.paymentStatus === 'PAID' ? '#15803d' : '#b45309' }}>
                          {b.paymentStatus || 'PENDING'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {/* 3. PENDING BOOKINGS */}
          {modalType === 'pending_bookings' && (
            <>
              {pendingRequests.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '2.25rem 1rem', color: '#64748b' }}>
                  <Clock size={36} color="#fdba74" style={{ margin: '0 auto 0.6rem' }} />
                  <div style={{ fontWeight: 800, color: '#1e293b', fontSize: '0.95rem' }}>No pending booking requests</div>
                  <p style={{ fontSize: '0.8rem', marginTop: '0.25rem' }}>
                    All incoming patient requests have been responded to.
                  </p>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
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
                      <div
                        key={b._id}
                        style={{
                          border: '1.5px solid #fed7aa',
                          backgroundColor: '#fffbf5',
                          borderRadius: '14px',
                          padding: '0.95rem 1rem',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                          <span style={{ fontWeight: 800, color: '#0f172a', fontSize: '0.94rem' }}>
                            {b.serviceId?.name || 'Healthcare Service'}
                          </span>
                          <StatusBadge status={b.status} />
                        </div>
                        <div style={{ fontSize: '0.8rem', color: '#334155', fontWeight: 700, marginTop: '0.35rem' }}>
                          Patient: {b.customerDetails?.name || 'Patient'}
                          {(b.customerDetails as any)?.gender ? ` (${(b.customerDetails as any).gender})` : ''}
                        </div>
                        <div style={{ fontSize: '0.76rem', color: '#64748b', marginTop: '0.25rem', display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                          <span>📍 {addr}{dist !== undefined ? ` (${dist} km)` : ''}</span>
                          <span>🕒 {b.bookingDate} • {b.timeSlot?.startTime || 'Scheduled'}</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.7rem', gap: '0.5rem', flexWrap: 'wrap' }}>
                          <div style={{ fontSize: '0.84rem', fontWeight: 900, color: '#059669' }}>
                            Est. Earning: ₹{(b.pricing as any)?.providerAmount || (b.pricing as any)?.providerEarning || b.pricing?.totalAmount || 0}
                          </div>
                          <div style={{ display: 'flex', gap: '0.45rem' }}>
                            <button
                              type="button"
                              disabled={processingId === b._id}
                              onClick={() => onRejectRequest(b._id)}
                              className="btn btn-danger btn-sm"
                              style={{ minHeight: '34px', padding: '0.3rem 0.7rem', fontSize: '0.76rem', fontWeight: 700 }}
                            >
                              Reject
                            </button>
                            <button
                              type="button"
                              disabled={processingId === b._id || !isVerifiedProvider}
                              onClick={() => onAcceptRequest(b._id)}
                              className="btn btn-success btn-sm"
                              style={{ minHeight: '34px', padding: '0.3rem 0.85rem', fontSize: '0.76rem', fontWeight: 800 }}
                            >
                              <CheckCircle size={13} /> {isVerifiedProvider ? 'Accept' : 'Verify First'}
                            </button>
                          </div>
                        </div>
                      </div>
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
                  gap: '0.75rem',
                  backgroundColor: totalDueAmount > 0 ? '#fef2f2' : '#f0fdf4',
                  border: totalDueAmount > 0 ? '1px solid #fecaca' : '1px solid #bbf7d0',
                  borderRadius: '14px',
                  padding: '0.9rem 1rem',
                  marginBottom: '1rem',
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>
                    Outstanding Platform Charges
                  </div>
                  <div style={{ fontSize: '1.35rem', fontWeight: 900, color: totalDueAmount > 0 ? '#dc2626' : '#15803d' }}>
                    ₹{Math.round(totalDueAmount)}
                  </div>
                </div>
                {totalDueAmount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenPayDue();
                    }}
                    className="btn btn-danger btn-sm"
                    style={{ fontWeight: 800, borderRadius: '10px', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
                  >
                    <CreditCard size={15} /> Pay Due Now
                  </button>
                )}
              </div>

              {cashPayables.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '1.75rem 1rem', color: '#64748b' }}>
                  <CheckCircle size={34} color="#86efac" style={{ margin: '0 auto 0.5rem' }} />
                  <div style={{ fontWeight: 800, color: '#1e293b', fontSize: '0.92rem' }}>No pending platform charges</div>
                  <p style={{ fontSize: '0.78rem', marginTop: '0.2rem' }}>
                    Your cash settlement account is completely up to date.
                  </p>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                  {cashPayables.map((item: any) => {
                    const pill = getSettlementStatusPill(item.platformSettlementStatus);
                    const dueDateStr = item.paymentDeadline
                      ? new Date(item.paymentDeadline).toLocaleString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : '—';
                    return (
                      <div
                        key={item._id}
                        style={{
                          border: '1px solid #e2e8f0',
                          borderRadius: '12px',
                          padding: '0.85rem 1rem',
                          backgroundColor: '#ffffff',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                          <span style={{ fontWeight: 800, fontSize: '0.88rem', color: '#0f172a' }}>
                            {item.bookingId?.serviceId?.name || 'Cash Visit'} • #{item.bookingId?.bookingNumber || item.settlementId}
                          </span>
                          <span
                            style={{
                              fontSize: '0.68rem',
                              fontWeight: 800,
                              backgroundColor: pill.bg,
                              color: pill.color,
                              padding: '0.15rem 0.5rem',
                              borderRadius: '999px',
                            }}
                          >
                            {pill.label}
                          </span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', color: '#475569', marginTop: '0.35rem', flexWrap: 'wrap', gap: '0.35rem' }}>
                          <span>Platform Charge: <strong style={{ color: '#dc2626' }}>₹{item.platformPayableAmount || item.platformFee || 0}</strong></span>
                          <span>Due Date: <strong>{dueDateStr}</strong></span>
                        </div>
                        {item.platformPaymentTxnId && (
                          <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '0.25rem' }}>
                            Ref: {item.platformPaymentTxnId}
                          </div>
                        )}
                      </div>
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
            padding: '0.85rem 1.35rem',
            borderTop: '1px solid #f1f5f9',
            backgroundColor: '#f8fafc',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <button type="button" onClick={onClose} className="btn btn-outline btn-sm" style={{ borderRadius: '10px', fontWeight: 700 }}>
            Close
          </button>
          {modalType === 'today_earnings' || modalType === 'due_payment' ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onGoToEarnings();
              }}
              className="btn btn-primary btn-sm"
              style={{ borderRadius: '10px', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
            >
              Full Earnings Ledger <ArrowRight size={14} />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                onClose();
                onGoToBookings();
              }}
              className="btn btn-primary btn-sm"
              style={{ borderRadius: '10px', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
            >
              All Bookings <ArrowRight size={14} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
