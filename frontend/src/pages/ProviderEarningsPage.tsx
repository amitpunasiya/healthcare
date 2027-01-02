import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  BadgeAlert,
  Banknote,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Info,
  Search,
  Wallet,
  X,
} from 'lucide-react';
import api from '../api/client';
import { tokens } from '../theme/tokens';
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

interface DailyEarningRow {
  date: string;
  bookingsCount: number;
  gross: number;
  platformCharges: number;
  netEarnings: number;
}

interface MonthlyEarningRow {
  monthIndex: number;
  monthName: string;
  totalBookings: number;
  totalServiceAmount: number;
  platformFee: number;
  netEarnings: number;
}

export const ProviderEarningsPage: React.FC = () => {
  const navigate = useNavigate();
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [settlements, setSettlements] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [datePresetFilter, setDatePresetFilter] = useState<
    'ALL' | 'TODAY' | 'YESTERDAY' | '7DAYS' | 'THIS_MONTH' | 'PREV_MONTH' | 'THIS_YEAR' | 'CUSTOM'
  >('ALL');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<'ALL' | 'PAID' | 'PENDING'>('ALL');
  const [paymentMethodFilter, setPaymentMethodFilter] = useState<'ALL' | 'CASH' | 'ONLINE'>('ALL');

  const [selectedDayDate, setSelectedDayDate] = useState<string | null>(null);

  const [monthlyYear, setMonthlyYear] = useState<number>(new Date().getFullYear());
  const [monthlyData, setMonthlyData] = useState<MonthlyEarningRow[]>([]);
  const [loadingMonthly, setLoadingMonthly] = useState(false);

  const [showPayModal, setShowPayModal] = useState(false);
  const [payTxnRef, setPayTxnRef] = useState('');
  const [submittingPay, setSubmittingPay] = useState(false);
  const [paySuccess, setPaySuccess] = useState(false);

  const [selectedTxn, setSelectedTxn] = useState<any | null>(null);

  const fetchEarningsData = useCallback(async () => {
    setErrorMsg(null);
    try {
      const res = await api.get('/settlements/my-earnings');
      if (res.data?.success) {
        setSettlements(res.data.settlements || []);
        setSummary(res.data.summary || {});
      }
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || 'Unable to load earnings records. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchMonthlyBreakdown = useCallback(async (year: number) => {
    setLoadingMonthly(true);
    try {
      const res = await api.get(`/providers/earnings/monthly?year=${year}`);
      if (res.data?.success) {
        if (Array.isArray(res.data.months)) {
          setMonthlyData(res.data.months);
        } else if (Array.isArray(res.data.monthlyBreakdown)) {
          const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
          setMonthlyData(
            res.data.monthlyBreakdown
              .filter((m: any) => String(m.month || '').startsWith(String(year)))
              .map((m: any) => {
                const idx = Math.max(0, Math.min(11, Number(String(m.month).slice(5, 7)) - 1));
                return {
                  monthIndex: idx,
                  monthName: MONTH_NAMES[idx] || m.month,
                  totalBookings: Number(m.bookings || 0),
                  totalServiceAmount: Number(m.gross || 0),
                  platformFee: Number(m.platformCommission || 0),
                  netEarnings: Number(m.net || 0),
                };
              })
          );
        } else {
          setMonthlyData([]);
        }
      }
    } catch (err) {
      console.error('Failed to load monthly earnings', err);
    } finally {
      setLoadingMonthly(false);
    }
  }, []);

  useEffect(() => {
    fetchEarningsData();
    fetchMonthlyBreakdown(monthlyYear);
  }, [fetchEarningsData, fetchMonthlyBreakdown, monthlyYear]);

  const handlePayPlatformFeeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingPay(true);
    try {
      const res = await api.post('/settlements/pay-platform-fee', {
        transactionReference: payTxnRef.trim() || undefined,
        amount: summary?.totalPlatformFeeDue || 0,
      });
      if (res.data?.success) {
        setPaySuccess(true);
        toast.success('Platform fee settlement recorded.');
        await fetchEarningsData();
        setTimeout(() => {
          setPaySuccess(false);
          setShowPayModal(false);
          setPayTxnRef('');
        }, 2000);
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to submit platform fee settlement.');
    } finally {
      setSubmittingPay(false);
    }
  };

  const getRecordDate = (s: any): string => {
    if (s.bookingId?.bookingDate) return s.bookingId.bookingDate;
    if (s.createdAt) return new Date(s.createdAt).toISOString().split('T')[0];
    return '';
  };

  const filteredSettlements = useMemo(() => {
    return settlements.filter((s) => {
      const recDate = getRecordDate(s);
      const bNumber = s.bookingId?.bookingNumber || s.settlementId || '';
      const sName = s.bookingId?.serviceId?.name || s.categoryName || '';
      const cName = s.bookingId?.customerDetails?.name || s.bookingId?.customerId?.name || '';
      const txnRef = s.settlementReference || s.paymentId?.gatewayPaymentId || '';

      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const match =
          bNumber.toLowerCase().includes(q) ||
          sName.toLowerCase().includes(q) ||
          cName.toLowerCase().includes(q) ||
          txnRef.toLowerCase().includes(q);
        if (!match) return false;
      }

      const now = new Date();
      const todayStr = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
      if (datePresetFilter === 'TODAY') {
        if (recDate !== todayStr) return false;
      } else if (datePresetFilter === 'YESTERDAY') {
        const yDate = new Date(now.getTime() - 86400000).toLocaleDateString('en-CA', {
          timeZone: 'Asia/Kolkata',
        });
        if (recDate !== yDate) return false;
      } else if (datePresetFilter === '7DAYS') {
        const sevenStr = new Date(now.getTime() - 7 * 86400000).toLocaleDateString('en-CA', {
          timeZone: 'Asia/Kolkata',
        });
        if (recDate < sevenStr) return false;
      } else if (datePresetFilter === 'THIS_MONTH') {
        const curPrefix = todayStr.slice(0, 7);
        if (!recDate.startsWith(curPrefix)) return false;
      } else if (datePresetFilter === 'PREV_MONTH') {
        const [yr, mo] = todayStr.split('-').map(Number);
        const prevYr = mo === 1 ? yr - 1 : yr;
        const prevMo = mo === 1 ? 12 : mo - 1;
        const prevPrefix = `${prevYr}-${String(prevMo).padStart(2, '0')}`;
        if (!recDate.startsWith(prevPrefix)) return false;
      } else if (datePresetFilter === 'THIS_YEAR') {
        const yearPrefix = todayStr.slice(0, 4);
        if (!recDate.startsWith(yearPrefix)) return false;
      } else if (datePresetFilter === 'CUSTOM') {
        if (customStartDate && recDate < customStartDate) return false;
        if (customEndDate && recDate > customEndDate) return false;
      }

      if (selectedDayDate && recDate !== selectedDayDate) {
        return false;
      }

      const isPaid = s.status === 'SETTLED' || s.bookingId?.paymentStatus === 'PAID';
      if (paymentStatusFilter === 'PAID' && !isPaid) return false;
      if (paymentStatusFilter === 'PENDING' && isPaid) return false;

      const isCash = s.paymentMethod === 'CASH' || s.paymentMethod === 'CASH_OFFLINE';
      if (paymentMethodFilter === 'CASH' && !isCash) return false;
      if (paymentMethodFilter === 'ONLINE' && isCash) return false;

      return true;
    });
  }, [
    settlements,
    searchTerm,
    datePresetFilter,
    customStartDate,
    customEndDate,
    selectedDayDate,
    paymentStatusFilter,
    paymentMethodFilter,
  ]);

  const dailyEarnings: DailyEarningRow[] = useMemo(() => {
    const map = new Map<string, DailyEarningRow>();

    settlements.forEach((s) => {
      const d = getRecordDate(s);
      if (!d) return;

      const gross = s.grossAmount || 0;
      const fee = s.platformFee || 0;
      const net = s.netEarning || gross - fee;

      if (!map.has(d)) {
        map.set(d, {
          date: d,
          bookingsCount: 1,
          gross,
          platformCharges: fee,
          netEarnings: net,
        });
      } else {
        const item = map.get(d)!;
        item.bookingsCount += 1;
        item.gross += gross;
        item.platformCharges += fee;
        item.netEarnings += net;
      }
    });

    return Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date));
  }, [settlements]);

  const derivedTotals = useMemo(() => {
    let gross = 0;
    let fee = 0;
    let net = 0;
    let cash = 0;
    let settledOnline = 0;
    let pendingOnline = 0;
    let feeDue = 0;

    settlements.forEach((s) => {
      const g = Number(s.grossAmount || 0);
      const f = Number(s.platformFee || s.platformCommission || 0);
      const n = Number(s.netEarning ?? Math.max(0, g - f));
      gross += g;
      fee += f;
      net += n;
      const isCash = s.paymentMethod === 'CASH' || s.paymentMethod === 'CASH_OFFLINE';
      if (isCash) {
        cash += Number(s.cashCollectedByProvider || g);
        if (s.platformSettlementStatus === 'DUE' || s.platformSettlementStatus === 'OVERDUE') {
          feeDue += Number(s.platformPayableAmount || f);
        }
      } else if (s.status === 'SETTLED') {
        settledOnline += n;
      } else {
        pendingOnline += n;
      }
    });

    return { gross, fee, net, cash, settledOnline, pendingOnline, feeDue };
  }, [settlements]);

  const totalGrossValue = Number(summary?.totalGross ?? 0) || derivedTotals.gross;
  const totalPlatformCharges = Number(summary?.totalPlatformFee ?? 0) || derivedTotals.fee;
  const netProviderEarnings = Number(summary?.totalNetEarnings ?? 0) || derivedTotals.net || totalGrossValue - totalPlatformCharges;
  const totalAmountReceived =
    (Number(summary?.settledAmount ?? 0) || derivedTotals.settledOnline) +
    (Number(summary?.totalCashCollected ?? 0) || derivedTotals.cash);
  const pendingPayments = Number(summary?.pendingSettlementAmount ?? 0) || derivedTotals.pendingOnline;
  const outstandingDues = Number(summary?.totalPlatformFeeDue ?? summary?.totalPlatformDue ?? 0) || derivedTotals.feeDue;

  const dailyColumns: TableColumn<DailyEarningRow>[] = [
    {
      key: 'date',
      header: 'Date',
      render: (d) => (
        <span style={{ fontWeight: selectedDayDate === d.date ? 700 : 600, display: 'inline-flex', alignItems: 'center', gap: tokens.spacing[1] }}>
          <Calendar size={13} color={tokens.colors.primary} aria-hidden="true" />
          {new Date(d.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
        </span>
      ),
    },
    {
      key: 'visits',
      header: 'Visits',
      align: 'center',
      render: (d) => d.bookingsCount,
    },
    {
      key: 'gross',
      header: 'Gross',
      align: 'right',
      hideOnMobile: true,
      render: (d) => `₹${d.gross}`,
    },
    {
      key: 'charges',
      header: 'Charges',
      align: 'right',
      hideOnMobile: true,
      render: (d) => <span style={{ color: tokens.colors.warningText }}>-₹{d.platformCharges}</span>,
    },
    {
      key: 'net',
      header: 'Net',
      align: 'right',
      render: (d) => <strong style={{ color: tokens.colors.successText }}>₹{d.netEarnings}</strong>,
    },
  ];

  const visibleMonthlyRows = useMemo(
    () => monthlyData.filter((m) => m.totalBookings > 0),
    [monthlyData]
  );

  const monthlyColumns: TableColumn<MonthlyEarningRow>[] = [
    {
      key: 'month',
      header: 'Month',
      render: (m) => <strong>{m.monthName}</strong>,
    },
    {
      key: 'bookings',
      header: 'Bookings',
      align: 'center',
      render: (m) => m.totalBookings,
    },
    {
      key: 'gross',
      header: 'Gross',
      align: 'right',
      hideOnMobile: true,
      render: (m) => `₹${m.totalServiceAmount}`,
    },
    {
      key: 'charges',
      header: 'Charges',
      align: 'right',
      hideOnMobile: true,
      render: (m) => <span style={{ color: tokens.colors.warningText }}>-₹{m.platformFee}</span>,
    },
    {
      key: 'net',
      header: 'Net',
      align: 'right',
      render: (m) => <strong style={{ color: tokens.colors.successText }}>₹{m.netEarnings}</strong>,
    },
  ];

  const transactionColumns: TableColumn<any>[] = [
    {
      key: 'bookingId',
      header: 'Booking ID',
      render: (txn) => {
        const bNumber = txn.bookingId?.bookingNumber || `CP-${txn._id.slice(-6).toUpperCase()}`;
        return <span style={{ fontWeight: 700, color: tokens.colors.primary }}>#{bNumber}</span>;
      },
    },
    {
      key: 'service',
      header: 'Service & Patient',
      render: (txn) => (
        <div>
          <div style={{ fontWeight: 600, color: tokens.colors.text }}>
            {txn.bookingId?.serviceId?.name || txn.categoryName || 'Home Healthcare'}
          </div>
          <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
            {txn.bookingId?.customerDetails?.name || 'Authorized Customer'}
          </div>
        </div>
      ),
    },
    {
      key: 'date',
      header: 'Date',
      render: (txn) => {
        const sDate = getRecordDate(txn);
        return sDate ? new Date(sDate).toLocaleDateString('en-IN') : 'Completed';
      },
    },
    {
      key: 'gross',
      header: 'Gross',
      align: 'right',
      hideOnMobile: true,
      render: (txn) => `₹${txn.grossAmount || 0}`,
    },
    {
      key: 'fee',
      header: 'Platform Fee',
      align: 'right',
      hideOnMobile: true,
      render: (txn) => <span style={{ color: tokens.colors.warningText }}>-₹{txn.platformFee || 0}</span>,
    },
    {
      key: 'net',
      header: 'Net Earning',
      align: 'right',
      render: (txn) => {
        const gross = txn.grossAmount || 0;
        const fee = txn.platformFee || 0;
        const net = txn.netEarning || gross - fee;
        return <strong style={{ color: tokens.colors.successText }}>₹{net}</strong>;
      },
    },
    {
      key: 'method',
      header: 'Method',
      align: 'center',
      render: (txn) => {
        const isCash = txn.paymentMethod === 'CASH' || txn.paymentMethod === 'CASH_OFFLINE';
        return (
          <Badge
            variant={isCash ? 'warning' : 'info'}
            hideIcon
            icon={isCash ? <Banknote size={12} aria-hidden="true" /> : <CreditCard size={12} aria-hidden="true" />}
          >
            {isCash ? 'CASH' : 'ONLINE'}
          </Badge>
        );
      },
    },
    {
      key: 'settlement',
      header: 'Settlement',
      align: 'center',
      render: (txn) => {
        const isSettled = txn.status === 'SETTLED';
        return <Badge variant={isSettled ? 'success' : 'danger'}>{isSettled ? 'SETTLED' : 'PENDING'}</Badge>;
      },
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'center',
      render: (txn) => (
        <Button type="button" variant="secondary" size="sm" onClick={() => setSelectedTxn(txn)}>
          Details
        </Button>
      ),
    },
  ];

  return (
    <div className="vit-page" style={{ maxWidth: '1120px' }}>
      {/* Header */}
      <div
        className="vit-page-header"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: tokens.spacing[3],
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[3] }}>
          <button
            type="button"
            className="ui-icon-btn"
            aria-label="Back to provider menu"
            onClick={() => navigate('/provider/menu')}
          >
            <ArrowLeft size={18} aria-hidden="true" />
          </button>
          <div>
            <div className="vit-eyebrow">Vitlojas partner ledger</div>
            <h1 className="vit-h1">Payments and Earnings</h1>
          </div>
        </div>

        {outstandingDues > 0 && (
          <Button
            type="button"
            variant="primary"
            size="md"
            onClick={() => setShowPayModal(true)}
            leftIcon={<CreditCard size={16} aria-hidden="true" />}
          >
            Pay outstanding dues (₹{outstandingDues})
          </Button>
        )}
      </div>

      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}>
          <SkeletonCard lines={3} />
          <SkeletonCard lines={4} />
        </div>
      ) : errorMsg ? (
        <EmptyState
          variant="error"
          title="Could not load financial records"
          description={errorMsg}
          actionLabel="Try again"
          onAction={fetchEarningsData}
        />
      ) : (
        <>
          {/* Overdue Warning Banner */}
          {summary?.isRestricted && (
            <Card
              padding="md"
              style={{
                backgroundColor: tokens.colors.dangerBg,
                borderColor: tokens.colors.dangerBorder,
                marginBottom: tokens.spacing[6],
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: tokens.spacing[3],
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[3], flex: 1, minWidth: '240px' }}>
                <BadgeAlert size={26} color={tokens.colors.dangerText} aria-hidden="true" />
                <div>
                  <div style={{ fontSize: tokens.fontSize.base, fontWeight: 700, color: tokens.colors.dangerText }}>
                    Account overdue alert — platform fee settlement required
                  </div>
                  <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.dangerText, marginTop: '2px', lineHeight: 1.5 }}>
                    You have overdue cash platform dues of ₹{summary.overdueAmount || outstandingDues}. New requests are paused until settled; active visits continue normally.
                  </div>
                </div>
              </div>
              <Button type="button" variant="danger" size="sm" onClick={() => setShowPayModal(true)}>
                Settle ₹{summary.overdueAmount || outstandingDues} now
              </Button>
            </Card>
          )}

          {/* 6 KPI Summary Cards */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))',
              gap: tokens.spacing[3],
              marginBottom: tokens.spacing[6],
            }}
          >
            <Card padding="md">
              <div className="vit-eyebrow">Gross service value</div>
              <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, color: tokens.colors.text, margin: `${tokens.spacing[2]} 0 2px` }}>
                ₹{totalGrossValue.toLocaleString('en-IN')}
              </div>
              <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>Total patient billings</div>
            </Card>

            <Card padding="md">
              <div className="vit-eyebrow">Platform charges</div>
              <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, color: tokens.colors.warningText, margin: `${tokens.spacing[2]} 0 2px` }}>
                -₹{totalPlatformCharges.toLocaleString('en-IN')}
              </div>
              <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>Vitlojas commission</div>
            </Card>

            <Card padding="md">
              <div className="vit-eyebrow">Net provider earnings</div>
              <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, color: tokens.colors.successText, margin: `${tokens.spacing[2]} 0 2px` }}>
                ₹{netProviderEarnings.toLocaleString('en-IN')}
              </div>
              <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>Actual earnings after fee</div>
            </Card>

            <Card padding="md">
              <div className="vit-eyebrow">Amount received</div>
              <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, color: tokens.colors.secondary, margin: `${tokens.spacing[2]} 0 2px` }}>
                ₹{totalAmountReceived.toLocaleString('en-IN')}
              </div>
              <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>Bank settled and cash</div>
            </Card>

            <Card padding="md">
              <div className="vit-eyebrow">Pending payouts</div>
              <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, color: tokens.colors.primary, margin: `${tokens.spacing[2]} 0 2px` }}>
                ₹{pendingPayments.toLocaleString('en-IN')}
              </div>
              <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>In settlement cycle</div>
            </Card>

            <Card padding="md" style={{ borderColor: outstandingDues > 0 ? tokens.colors.dangerBorder : tokens.colors.border }}>
              <div className="vit-eyebrow">Platform dues</div>
              <div
                style={{
                  fontSize: tokens.fontSize.xl,
                  fontWeight: 700,
                  color: outstandingDues > 0 ? tokens.colors.dangerText : tokens.colors.successText,
                  margin: `${tokens.spacing[2]} 0 2px`,
                }}
              >
                ₹{outstandingDues.toLocaleString('en-IN')}
              </div>
              <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
                {outstandingDues > 0 ? 'Payable for cash visits' : 'All platform dues clear'}
              </div>
            </Card>
          </div>

          {/* Reconciliation Note */}
          <Card
            padding="md"
            style={{
              backgroundColor: tokens.colors.surfaceSubtle,
              marginBottom: tokens.spacing[6],
              display: 'flex',
              alignItems: 'flex-start',
              gap: tokens.spacing[3],
            }}
          >
            <Info size={18} color={tokens.colors.primary} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
            <p style={{ margin: 0, fontSize: tokens.fontSize.xs, color: tokens.colors.textSecondary, lineHeight: 1.55 }}>
              <strong>Reconciliation guide:</strong> Net Provider Earnings reflects your earned payout recorded on each booking. For <em>Online Bookings</em>, Vitlojas remits your net payout to your verified bank account. For <em>Cash Bookings</em>, you collect the full bill at the doorstep and remit the fixed platform charge within 24 hours.
            </p>
          </Card>

          {/* Daily & Monthly Tables */}
          <div className="vit-grid vit-grid--2" style={{ marginBottom: tokens.spacing[6] }}>
            <Card padding="md">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: tokens.spacing[3], gap: tokens.spacing[2], flexWrap: 'wrap' }}>
                <div>
                  <h2 className="vit-h2" style={{ fontSize: tokens.fontSize.base }}>Daily earnings</h2>
                  <p style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, margin: '2px 0 0' }}>
                    Select a date row to filter transactions below
                  </p>
                </div>
                {selectedDayDate && (
                  <Button type="button" variant="secondary" size="sm" onClick={() => setSelectedDayDate(null)}>
                    Clear ({selectedDayDate})
                  </Button>
                )}
              </div>

              <div style={{ maxHeight: '320px', overflowY: 'auto' }}>
                <Table
                  columns={dailyColumns}
                  data={dailyEarnings}
                  rowKey={(d) => d.date}
                  caption="Daily provider earnings breakdown"
                  onRowClick={(d) => setSelectedDayDate(selectedDayDate === d.date ? null : d.date)}
                  emptyState={
                    <EmptyState
                      variant="empty"
                      title="No daily records"
                      description="Completed visits will populate your daily earnings table."
                    />
                  }
                />
              </div>
            </Card>

            <Card padding="md">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: tokens.spacing[3], gap: tokens.spacing[2], flexWrap: 'wrap' }}>
                <div>
                  <h2 className="vit-h2" style={{ fontSize: tokens.fontSize.base }}>Monthly earnings</h2>
                  <p style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, margin: '2px 0 0' }}>
                    12-month summary by year
                  </p>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2] }}>
                  <button
                    type="button"
                    className="ui-icon-btn"
                    aria-label={`Previous year (${monthlyYear - 1})`}
                    onClick={() => setMonthlyYear((y) => y - 1)}
                  >
                    <ChevronLeft size={16} aria-hidden="true" />
                  </button>
                  <span style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, minWidth: '48px', textAlign: 'center' }}>
                    {monthlyYear}
                  </span>
                  <button
                    type="button"
                    className="ui-icon-btn"
                    aria-label={`Next year (${monthlyYear + 1})`}
                    onClick={() => setMonthlyYear((y) => y + 1)}
                  >
                    <ChevronRight size={16} aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div style={{ maxHeight: '320px', overflowY: 'auto' }}>
                <Table
                  columns={monthlyColumns}
                  data={visibleMonthlyRows}
                  rowKey={(m) => String(m.monthIndex)}
                  loading={loadingMonthly}
                  caption={`Monthly earnings for ${monthlyYear}`}
                  emptyState={
                    <EmptyState
                      variant="empty"
                      title={`No records in ${monthlyYear}`}
                      description="No completed transactions recorded for this year."
                    />
                  }
                />
              </div>
            </Card>
          </div>

          {/* Search & Filters Card */}
          <Card padding="md" style={{ marginBottom: tokens.spacing[6] }}>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                gap: tokens.spacing[3],
                alignItems: 'end',
                marginBottom: tokens.spacing[4],
              }}
            >
              <div style={{ gridColumn: '1 / -1' }}>
                <Input
                  label="Search transactions"
                  type="search"
                  placeholder="Search by booking ID, service name, customer, or reference"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  leftAdornment={<Search size={16} aria-hidden="true" />}
                  rightAdornment={
                    searchTerm ? (
                      <button
                        type="button"
                        aria-label="Clear transaction search"
                        onClick={() => setSearchTerm('')}
                        style={{
                          background: 'none',
                          border: 'none',
                          cursor: 'pointer',
                          color: tokens.colors.textSubtle,
                          padding: tokens.spacing[1],
                          display: 'inline-flex',
                        }}
                      >
                        <X size={15} aria-hidden="true" />
                      </button>
                    ) : undefined
                  }
                />
              </div>

              <Select
                label="Payment status"
                value={paymentStatusFilter}
                onChange={(e: any) => setPaymentStatusFilter(e.target.value)}
                options={[
                  { value: 'ALL', label: 'All statuses' },
                  { value: 'PAID', label: 'Paid / Settled' },
                  { value: 'PENDING', label: 'Pending' },
                ]}
              />

              <Select
                label="Payment method"
                value={paymentMethodFilter}
                onChange={(e: any) => setPaymentMethodFilter(e.target.value)}
                options={[
                  { value: 'ALL', label: 'All methods' },
                  { value: 'CASH', label: 'Cash / Doorstep' },
                  { value: 'ONLINE', label: 'Online (UPI / Card)' },
                ]}
              />
            </div>

            <div className="vit-pill-row" role="group" aria-label="Filter transactions by date">
              {[
                { id: 'ALL', label: 'All time' },
                { id: 'TODAY', label: 'Today' },
                { id: 'YESTERDAY', label: 'Yesterday' },
                { id: '7DAYS', label: 'This week' },
                { id: 'THIS_MONTH', label: 'This month' },
                { id: 'PREV_MONTH', label: 'Last month' },
                { id: 'THIS_YEAR', label: 'Yearly' },
                { id: 'CUSTOM', label: 'Custom range' },
              ].map((pill) => {
                const active = datePresetFilter === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setDatePresetFilter(pill.id as any);
                      if (pill.id !== 'CUSTOM') {
                        setCustomStartDate('');
                        setCustomEndDate('');
                      }
                    }}
                    style={{
                      minHeight: '44px',
                      fontSize: tokens.fontSize.xs,
                      fontWeight: active ? 700 : 600,
                      backgroundColor: active ? tokens.colors.primary : tokens.colors.surfaceSubtle,
                      color: active ? tokens.colors.textInverse : tokens.colors.textSecondary,
                      border: `1px solid ${active ? tokens.colors.primary : tokens.colors.border}`,
                      borderRadius: tokens.radius.full,
                      padding: `${tokens.spacing[2]} ${tokens.spacing[3]}`,
                      cursor: 'pointer',
                    }}
                  >
                    {pill.label}
                  </button>
                );
              })}
            </div>

            {datePresetFilter === 'CUSTOM' && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: tokens.spacing[2],
                  marginTop: tokens.spacing[3],
                  flexWrap: 'wrap',
                }}
              >
                <Input label="From" type="date" value={customStartDate} onChange={(e) => setCustomStartDate(e.target.value)} />
                <Input label="To" type="date" value={customEndDate} onChange={(e) => setCustomEndDate(e.target.value)} />
              </div>
            )}
          </Card>

          {/* Transaction History */}
          <Card padding="md">
            <div style={{ marginBottom: tokens.spacing[4] }}>
              <h2 className="vit-h2">Transaction history ({filteredSettlements.length})</h2>
              <p className="vit-subtitle" style={{ marginTop: '2px' }}>
                Individual service payouts, platform charges, and settlement statuses
              </p>
            </div>

            <Table
              columns={transactionColumns}
              data={filteredSettlements}
              rowKey={(txn) => txn._id}
              caption="Provider transaction history"
              emptyState={
                <EmptyState
                  variant="empty"
                  icon={<Wallet size={28} aria-hidden="true" />}
                  title="No matching transactions found"
                  description="Try adjusting your search query, date preset, or payment filters."
                />
              }
            />
          </Card>
        </>
      )}

      {/* Transaction Detail Modal */}
      <Modal
        open={Boolean(selectedTxn)}
        onClose={() => setSelectedTxn(null)}
        title={
          selectedTxn
            ? `Transaction #${selectedTxn.bookingId?.bookingNumber || selectedTxn.settlementId}`
            : 'Transaction breakdown'
        }
        description="Settlement and commission breakdown"
        size="sm"
        footer={
          <Button type="button" variant="secondary" size="sm" onClick={() => setSelectedTxn(null)}>
            Close
          </Button>
        }
      >
        {selectedTxn && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[3], fontSize: tokens.fontSize.sm }}>
            <div className="vit-kv-row">
              <span>Service</span>
              <strong>{selectedTxn.bookingId?.serviceId?.name || selectedTxn.categoryName || 'Healthcare Session'}</strong>
            </div>
            <div className="vit-kv-row">
              <span>Service date</span>
              <strong>{getRecordDate(selectedTxn)}</strong>
            </div>
            <div className="vit-kv-row">
              <span>Customer payment (Gross)</span>
              <strong>₹{selectedTxn.grossAmount}</strong>
            </div>
            <div className="vit-kv-row">
              <span>Vitlojas platform fee</span>
              <strong style={{ color: tokens.colors.warningText }}>-₹{selectedTxn.platformFee}</strong>
            </div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                padding: tokens.spacing[3],
                backgroundColor: tokens.colors.successBg,
                border: `1px solid ${tokens.colors.successBorder}`,
                borderRadius: tokens.radius.md,
              }}
            >
              <strong style={{ color: tokens.colors.successText }}>Net provider payout</strong>
              <strong style={{ color: tokens.colors.successText, fontSize: tokens.fontSize.base }}>
                ₹{selectedTxn.netEarning}
              </strong>
            </div>
            <div className="vit-kv-row">
              <span>Payment method</span>
              <strong>{selectedTxn.paymentMethod}</strong>
            </div>
            <div className="vit-kv-row">
              <span>Settlement status</span>
              <Badge variant={selectedTxn.status === 'SETTLED' ? 'success' : 'danger'}>
                {selectedTxn.status}
              </Badge>
            </div>
            {selectedTxn.settledAt && (
              <div className="vit-kv-row">
                <span>Settled on</span>
                <strong>{new Date(selectedTxn.settledAt).toLocaleDateString('en-IN')}</strong>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Pay Platform Fee Modal */}
      <Modal
        open={showPayModal}
        onClose={() => !submittingPay && setShowPayModal(false)}
        title="Settle platform dues"
        description="Remit outstanding Vitlojas commission for doorstep cash visits"
        size="sm"
      >
        {paySuccess && (
          <div
            role="status"
            style={{
              padding: tokens.spacing[3],
              borderRadius: tokens.radius.md,
              backgroundColor: tokens.colors.successBg,
              color: tokens.colors.successText,
              border: `1px solid ${tokens.colors.successBorder}`,
              marginBottom: tokens.spacing[4],
              fontSize: tokens.fontSize.sm,
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: tokens.spacing[2],
            }}
          >
            <CheckCircle2 size={16} aria-hidden="true" />
            <span>Payment recorded successfully. Platform dues updated.</span>
          </div>
        )}

        <Card padding="md" style={{ backgroundColor: tokens.colors.surfaceSubtle, marginBottom: tokens.spacing[4] }}>
          <div className="vit-eyebrow">Total platform dues payable</div>
          <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, color: tokens.colors.dangerText, margin: '4px 0' }}>
            ₹{outstandingDues}
          </div>
          <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
            UPI ID: <strong>vitlojas.pay@icici</strong>
          </div>
        </Card>

        <form onSubmit={handlePayPlatformFeeSubmit} style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}>
          <Input
            label="UPI reference or transaction ID (optional)"
            type="text"
            placeholder="e.g. UPI-TXN-984712039"
            value={payTxnRef}
            onChange={(e) => setPayTxnRef(e.target.value)}
          />

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: tokens.spacing[2] }}>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setShowPayModal(false)}
              disabled={submittingPay}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              loading={submittingPay}
              loadingText="Recording..."
            >
              Submit settlement
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default ProviderEarningsPage;
