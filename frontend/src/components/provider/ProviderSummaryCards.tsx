import React from 'react';
import { AlertCircle, CalendarCheck, ChevronRight, Clock, Wallet } from 'lucide-react';
import { tokens } from '../../theme/tokens';
import { Skeleton } from '../ui';

export type ProviderKpiModalType = 'today_bookings' | 'today_earnings' | 'pending_bookings' | 'due_payment';

interface ProviderSummaryCardsProps {
  loading: boolean;
  todayBookingsCount: number;
  todayEarningsAmount: number;
  pendingRequestsCount: number;
  duePaymentAmount: number;
  isRestricted?: boolean;
  countdownStr?: string;
  onSelectCard: (type: ProviderKpiModalType) => void;
}

export const ProviderSummaryCards: React.FC<ProviderSummaryCardsProps> = ({
  loading,
  todayBookingsCount,
  todayEarningsAmount,
  pendingRequestsCount,
  duePaymentAmount,
  isRestricted,
  countdownStr,
  onSelectCard,
}) => {
  const cards: Array<{
    type: ProviderKpiModalType;
    testId: string;
    title: string;
    value: string;
    description: string;
    cta: string;
    border: string;
    iconBg: string;
    accentColor: string;
    valueColor: string;
    icon: React.ReactNode;
  }> = [
    {
      type: 'today_bookings',
      testId: 'kpi-card-today-bookings',
      title: "Today's Bookings",
      value: String(todayBookingsCount),
      description: 'Visits scheduled for today',
      cta: 'View schedule',
      border: tokens.colors.primaryBorder,
      iconBg: tokens.colors.primaryLight,
      accentColor: tokens.colors.primary,
      valueColor: tokens.colors.text,
      icon: <CalendarCheck size={20} color={tokens.colors.primary} aria-hidden="true" />,
    },
    {
      type: 'today_earnings',
      testId: 'kpi-card-today-earnings',
      title: "Today's Earnings",
      value: `₹${Math.round(todayEarningsAmount || 0).toLocaleString('en-IN')}`,
      description: 'Net earnings credited today',
      cta: 'View breakdown',
      border: tokens.colors.successBorder,
      iconBg: tokens.colors.successBg,
      accentColor: tokens.colors.successText,
      valueColor: tokens.colors.successText,
      icon: <Wallet size={20} color={tokens.colors.successText} aria-hidden="true" />,
    },
    {
      type: 'pending_bookings',
      testId: 'kpi-card-pending-bookings',
      title: 'Pending Bookings',
      value: String(pendingRequestsCount),
      description: 'Requests awaiting response',
      cta: pendingRequestsCount > 0 ? 'Respond now' : 'View requests',
      border: tokens.colors.warningBorder,
      iconBg: tokens.colors.warningBg,
      accentColor: tokens.colors.warningText,
      valueColor: tokens.colors.warningText,
      icon: <Clock size={20} color={tokens.colors.warningText} aria-hidden="true" />,
    },
    {
      type: 'due_payment',
      testId: 'kpi-card-due-payment',
      title: 'Due Payment',
      value: `₹${Math.round(duePaymentAmount || 0).toLocaleString('en-IN')}`,
      description: isRestricted
        ? 'Overdue platform charges'
        : countdownStr && duePaymentAmount > 0
        ? `Due in ${countdownStr}`
        : 'Platform charges pending',
      cta: duePaymentAmount > 0 ? 'Pay and history' : 'Payment history',
      border: duePaymentAmount > 0 ? tokens.colors.dangerBorder : tokens.colors.border,
      iconBg: duePaymentAmount > 0 ? tokens.colors.dangerBg : tokens.colors.surfaceSubtle,
      accentColor: duePaymentAmount > 0 ? tokens.colors.dangerText : tokens.colors.primary,
      valueColor: duePaymentAmount > 0 ? tokens.colors.dangerText : tokens.colors.text,
      icon: (
        <AlertCircle
          size={20}
          color={duePaymentAmount > 0 ? tokens.colors.dangerText : tokens.colors.textMuted}
          aria-hidden="true"
        />
      ),
    },
  ];

  if (loading) {
    return (
      <section aria-label="Provider Summary Metrics" style={{ marginBottom: tokens.spacing[6] }}>
        <div className="provider-kpi-grid-4">
          {cards.map((c) => (
            <div
              key={c.type}
              style={{
                borderRadius: tokens.radius.lg,
                padding: tokens.spacing[4],
                backgroundColor: tokens.colors.surface,
                border: `1px solid ${tokens.colors.border}`,
                minHeight: '132px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: tokens.spacing[2],
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <Skeleton width="38px" height="38px" />
                <Skeleton width="64px" height="14px" />
              </div>
              <Skeleton width="84px" height="28px" />
              <Skeleton width="80%" height="14px" />
            </div>
          ))}
        </div>
      </section>
    );
  }

  return (
    <section aria-label="Provider Summary Metrics" style={{ marginBottom: tokens.spacing[6] }}>
      <div className="provider-kpi-grid-4">
        {cards.map((card) => (
          <button
            key={card.type}
            type="button"
            data-testid={card.testId}
            className="provider-kpi-card"
            onClick={() => onSelectCard(card.type)}
            style={{
              backgroundColor: tokens.colors.surface,
              border: `1.5px solid ${card.border}`,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
              <div
                style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: tokens.radius.md,
                  backgroundColor: card.iconBg,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                {card.icon}
              </div>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '2px',
                  fontSize: tokens.fontSize.xs,
                  fontWeight: 700,
                  color: card.accentColor,
                }}
              >
                {card.cta}
                <ChevronRight size={14} aria-hidden="true" />
              </span>
            </div>

            <div>
              <div
                style={{
                  fontSize: tokens.fontSize.xl,
                  fontWeight: 700,
                  color: card.valueColor,
                  lineHeight: 1.15,
                  letterSpacing: '-0.02em',
                }}
              >
                {card.value}
              </div>
              <div
                style={{
                  fontSize: tokens.fontSize.sm,
                  fontWeight: 700,
                  color: tokens.colors.text,
                  marginTop: tokens.spacing[1],
                  lineHeight: 1.3,
                }}
              >
                {card.title}
              </div>
            </div>

            <div
              style={{
                fontSize: tokens.fontSize.xs,
                fontWeight: 500,
                color: tokens.colors.textMuted,
                lineHeight: 1.4,
              }}
            >
              {card.description}
            </div>
          </button>
        ))}
      </div>
    </section>
  );
};
