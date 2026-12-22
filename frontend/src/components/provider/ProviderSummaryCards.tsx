import React from 'react';
import { CalendarCheck, Wallet, Clock, AlertCircle, ChevronRight } from 'lucide-react';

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
    bg: string;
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
      description: 'Bookings scheduled for today.',
      cta: 'View schedule',
      bg: 'linear-gradient(180deg, #eff6ff 0%, #f8fbff 100%)',
      border: '#bfdbfe',
      iconBg: '#dbeafe',
      accentColor: '#2563eb',
      valueColor: '#1d4ed8',
      icon: <CalendarCheck size={20} color="#2563eb" />,
    },
    {
      type: 'today_earnings',
      testId: 'kpi-card-today-earnings',
      title: "Today's Earnings",
      value: `₹${Math.round(todayEarningsAmount || 0).toLocaleString('en-IN')}`,
      description: 'Your earnings today.',
      cta: 'View breakdown',
      bg: 'linear-gradient(180deg, #ecfdf5 0%, #f6fef9 100%)',
      border: '#a7f3d0',
      iconBg: '#d1fae5',
      accentColor: '#059669',
      valueColor: '#047857',
      icon: <Wallet size={20} color="#059669" />,
    },
    {
      type: 'pending_bookings',
      testId: 'kpi-card-pending-bookings',
      title: 'Pending Bookings',
      value: String(pendingRequestsCount),
      description: 'Requests waiting for your response.',
      cta: pendingRequestsCount > 0 ? 'Respond now' : 'View requests',
      bg: 'linear-gradient(180deg, #fff7ed 0%, #fffbf5 100%)',
      border: '#fed7aa',
      iconBg: '#ffedd5',
      accentColor: '#ea580c',
      valueColor: '#c2410c',
      icon: <Clock size={20} color="#ea580c" />,
    },
    {
      type: 'due_payment',
      testId: 'kpi-card-due-payment',
      title: 'Due Payment',
      value: `₹${Math.round(duePaymentAmount || 0).toLocaleString('en-IN')}`,
      description: isRestricted
        ? 'Overdue platform charges.'
        : countdownStr && duePaymentAmount > 0
        ? `Due in ${countdownStr}.`
        : 'Platform charges pending.',
      cta: duePaymentAmount > 0 ? 'Pay & history' : 'Payment history',
      bg: 'linear-gradient(180deg, #fef2f2 0%, #fff8f8 100%)',
      border: '#fecaca',
      iconBg: '#fee2e2',
      accentColor: '#dc2626',
      valueColor: '#b91c1c',
      icon: <AlertCircle size={20} color="#dc2626" />,
    },
  ];

  if (loading) {
    return (
      <section aria-label="Provider Summary Metrics" style={{ marginBottom: '1.35rem' }}>
        <div className="provider-kpi-grid-4">
          {cards.map((c) => (
            <div
              key={c.type}
              style={{
                borderRadius: '16px',
                padding: '1rem 1.05rem',
                background: c.bg,
                border: `1px solid ${c.border}`,
                minHeight: '132px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div className="vitlojas-skeleton" style={{ width: '38px', height: '38px', borderRadius: '12px', backgroundColor: c.iconBg }} />
                <div className="vitlojas-skeleton" style={{ width: '56px', height: '14px', backgroundColor: c.iconBg }} />
              </div>
              <div className="vitlojas-skeleton" style={{ width: '74px', height: '28px', backgroundColor: c.iconBg, margin: '6px 0' }} />
              <div className="vitlojas-skeleton" style={{ width: '85%', height: '12px', backgroundColor: c.iconBg }} />
            </div>
          ))}
        </div>
      </section>
    );
  }

  return (
    <section aria-label="Provider Summary Metrics" style={{ marginBottom: '1.35rem' }}>
      <div className="provider-kpi-grid-4">
        {cards.map((card) => (
          <button
            key={card.type}
            type="button"
            data-testid={card.testId}
            className="provider-kpi-card"
            onClick={() => onSelectCard(card.type)}
            style={{
              background: card.bg,
              border: `1.5px solid ${card.border}`,
            }}
          >
            {/* Top Row: Icon Badge & Chevron */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
              <div
                style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '12px',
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
                  fontSize: '0.72rem',
                  fontWeight: 800,
                  color: card.accentColor,
                }}
              >
                {card.cta}
                <ChevronRight size={14} />
              </span>
            </div>

            {/* Middle: Large Bold Value & Heading */}
            <div>
              <div
                style={{
                  fontSize: '1.65rem',
                  fontWeight: 900,
                  color: card.valueColor,
                  lineHeight: 1.12,
                  letterSpacing: '-0.03em',
                }}
              >
                {card.value}
              </div>
              <div
                style={{
                  fontSize: '0.88rem',
                  fontWeight: 800,
                  color: '#0f172a',
                  marginTop: '4px',
                  lineHeight: 1.25,
                }}
              >
                {card.title}
              </div>
            </div>

            {/* Bottom: Short Description */}
            <div
              style={{
                fontSize: '0.74rem',
                fontWeight: 500,
                color: '#475569',
                lineHeight: 1.35,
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
