import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import adminApi from '../api/adminClient';
import { ShieldAlert, CalendarCheck, Activity, Building2, IndianRupee, RefreshCw } from 'lucide-react';
import { Button, Card, EmptyState, SkeletonCard } from '../components/ui';
import { tokens } from '../theme/tokens';

export const AdminDashboard: React.FC = () => {
  const navigate = useNavigate();
  const [stats, setStats] = useState({
    pendingVerificationsCount: 0,
    totalBookingsCount: 0,
    manualBookingsCount: 0,
    onlineBookingsCount: 0,
  });
  const [financials, setFinancials] = useState({
    totalGross: 0,
    totalPlatformFees: 0,
    pendingPayable: 0,
    settledTotal: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchDashboardData = async () => {
    setLoading(true);
    setError(null);
    try {
      const verifRes = await adminApi.get('/verifications/pending');
      const bookRes = await adminApi.get('/bookings');
      const stlRes = await adminApi.get('/settlements/admin-ledger');

      if (verifRes.data.success && bookRes.data.success) {
        const bookings = bookRes.data.bookings || [];
        setStats({
          pendingVerificationsCount: verifRes.data.count || 0,
          totalBookingsCount: bookings.length,
          manualBookingsCount: bookings.filter((b: any) => b.bookingSource === 'MANUAL').length,
          onlineBookingsCount: bookings.filter((b: any) => b.bookingSource === 'ONLINE').length,
        });
      }
      if (stlRes.data.success && stlRes.data.summary) {
        setFinancials(stlRes.data.summary);
      }
    } catch (err: any) {
      console.error('Failed to load admin stats', err);
      setError(err.response?.data?.message || 'Failed to connect to backend server. Check your session or network connection.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const kpiCards = [
    {
      label: 'Pending Verifications',
      value: stats.pendingVerificationsCount,
      hint: 'Providers / Clinics / Labs waiting approval',
      path: '/verifications',
      accent: tokens.colors.warning,
      icon: <ShieldAlert size={20} strokeWidth={2} color={tokens.colors.warning} aria-hidden="true" />,
      ariaLabel: 'Pending Verifications Queue',
    },
    {
      label: 'Total Bookings',
      value: stats.totalBookingsCount,
      hint: 'All-time online and manual orders',
      path: '/bookings',
      accent: tokens.colors.primary,
      icon: <CalendarCheck size={20} strokeWidth={2} color={tokens.colors.primary} aria-hidden="true" />,
      ariaLabel: 'Total Bookings Master Ledger',
    },
    {
      label: 'Manual Bookings',
      value: stats.manualBookingsCount,
      hint: 'Created via Staff/Phone Desk',
      path: '/bookings?source=MANUAL',
      accent: tokens.colors.secondary,
      icon: <Building2 size={20} strokeWidth={2} color={tokens.colors.secondary} aria-hidden="true" />,
      ariaLabel: 'Manual Bookings Desk',
    },
    {
      label: 'Online Bookings',
      value: stats.onlineBookingsCount,
      hint: 'Created directly by customers',
      path: '/bookings?source=ONLINE',
      accent: tokens.colors.success,
      icon: <Activity size={20} strokeWidth={2} color={tokens.colors.success} aria-hidden="true" />,
      ariaLabel: 'Online Bookings Ledger',
    },
  ];

  const financialCards = [
    {
      label: 'Total Gross Volume',
      value: `₹${financials.totalGross}`,
      hint: 'View payment transactions',
      path: '/payments',
      accent: tokens.colors.primary,
      ariaLabel: 'Total Gross Volume Payment Ledger',
    },
    {
      label: 'Platform Revenue',
      value: `₹${financials.totalPlatformFees}`,
      hint: 'View commission records',
      path: '/payments',
      accent: tokens.colors.warning,
      ariaLabel: 'Platform Revenue Payment Analytics',
    },
    {
      label: 'Pending Payouts',
      value: `₹${financials.pendingPayable}`,
      hint: 'View pending settlements',
      path: '/settlements?status=PENDING',
      accent: tokens.colors.danger,
      ariaLabel: 'Pending Payouts Partner Settlements',
    },
    {
      label: 'Settled Payouts',
      value: `₹${financials.settledTotal}`,
      hint: 'View completed payouts',
      path: '/settlements?status=SETTLED',
      accent: tokens.colors.success,
      ariaLabel: 'Settled Payouts Partner Settlements',
    },
  ];

  return (
    <div className="admin-page-container">
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Admin Command Center</h1>
          <p className="admin-page-subtitle">
            Platform operations, partner verification queue, and financial metrics
          </p>
        </div>
        <div className="admin-page-actions">
          <Button
            variant="secondary"
            size="sm"
            onClick={fetchDashboardData}
            loading={loading}
            leftIcon={<RefreshCw size={16} strokeWidth={2} />}
          >
            Refresh
          </Button>
        </div>
      </div>

      {error ? (
        <EmptyState
          variant="error"
          title="Unable to load dashboard stats"
          description={error}
          actionLabel="Retry"
          onAction={fetchDashboardData}
        />
      ) : loading ? (
        <div className="kpi-grid">
          {[1, 2, 3, 4].map((idx) => (
            <SkeletonCard key={idx} lines={2} />
          ))}
        </div>
      ) : (
        <>
          <section aria-label="Operational metrics">
            <div className="kpi-grid">
              {kpiCards.map((item) => (
                <Card
                  key={item.label}
                  variant="interactive"
                  onClick={() => navigate(item.path)}
                  aria-label={item.ariaLabel}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: tokens.spacing[2] }}>
                    <span
                      style={{
                        color: tokens.colors.textMuted,
                        fontSize: tokens.fontSize.xs,
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.04em',
                      }}
                    >
                      {item.label}
                    </span>
                    {item.icon}
                  </div>
                  <div style={{ fontSize: tokens.fontSize['2xl'], fontWeight: 700, color: item.accent, lineHeight: 1.2 }}>
                    {item.value}
                  </div>
                  <p style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textSubtle, marginTop: tokens.spacing[2] }}>
                    {item.hint} &rarr;
                  </p>
                </Card>
              ))}
            </div>
          </section>

          <section aria-label="Financial analytics">
            <h2
              style={{
                fontSize: tokens.fontSize.lg,
                fontWeight: 700,
                color: tokens.colors.text,
                marginBottom: tokens.spacing[3],
              }}
            >
              Financial Analytics
            </h2>
            <div className="kpi-grid">
              {financialCards.map((item) => (
                <Card
                  key={item.label}
                  variant="interactive"
                  style={{ borderLeft: `4px solid ${item.accent}` }}
                  onClick={() => navigate(item.path)}
                  aria-label={item.ariaLabel}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: tokens.spacing[2] }}>
                    <span
                      style={{
                        color: tokens.colors.textMuted,
                        fontSize: tokens.fontSize.xs,
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.04em',
                      }}
                    >
                      {item.label}
                    </span>
                    <IndianRupee size={18} strokeWidth={2} color={item.accent} aria-hidden="true" />
                  </div>
                  <div style={{ fontSize: tokens.fontSize['2xl'], fontWeight: 700, color: item.accent, lineHeight: 1.2 }}>
                    {item.value}
                  </div>
                  <p style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textSubtle, marginTop: tokens.spacing[2] }}>
                    {item.hint} &rarr;
                  </p>
                </Card>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
};
