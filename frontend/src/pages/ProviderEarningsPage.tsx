import React, { useEffect, useState, useMemo } from 'react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { SettlementRecord } from '../types';
import {
  Wallet,
  TrendingUp,
  CreditCard,
  AlertTriangle,
  Clock,
  CheckCircle2,
  Calendar,
  Search,
  Filter,
  ArrowUpRight,
  Info,
  DollarSign,
  ChevronLeft,
  ChevronRight,
  X,
  FileText,
  BadgeAlert,
  ShieldAlert,
  Building2,
  RefreshCw,
  ExternalLink
} from 'lucide-react';

export const ProviderEarningsPage: React.FC = () => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [settlements, setSettlements] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>(null);

  // Search & Filter State
  const [searchTerm, setSearchTerm] = useState('');
  const [datePresetFilter, setDatePresetFilter] = useState<'ALL' | 'TODAY' | 'YESTERDAY' | '7DAYS' | 'THIS_MONTH' | 'PREV_MONTH' | 'THIS_YEAR' | 'CUSTOM'>('ALL');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<'ALL' | 'PAID' | 'PENDING'>('ALL');
  const [paymentMethodFilter, setPaymentMethodFilter] = useState<'ALL' | 'CASH' | 'ONLINE'>('ALL');

  // Selected Day Drilldown State
  const [selectedDayDate, setSelectedDayDate] = useState<string | null>(null);

  // Monthly View Navigation State
  const [monthlyYear, setMonthlyYear] = useState<number>(new Date().getFullYear());
  const [monthlyData, setMonthlyData] = useState<any[]>([]);
  const [loadingMonthly, setLoadingMonthly] = useState(false);

  // Pay Platform Fee Modal
  const [showPayModal, setShowPayModal] = useState(false);
  const [payTxnRef, setPayTxnRef] = useState('');
  const [submittingPay, setSubmittingPay] = useState(false);
  const [paySuccess, setPaySuccess] = useState(false);

  // Selected Transaction Modal
  const [selectedTxn, setSelectedTxn] = useState<any | null>(null);

  const fetchEarningsData = async () => {
    try {
      const res = await api.get('/settlements/my-earnings');
      if (res.data?.success) {
        setSettlements(res.data.settlements || []);
        setSummary(res.data.summary || {});
      }
    } catch (err) {
      console.error('Failed to load earnings dashboard', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchMonthlyBreakdown = async (year: number) => {
    setLoadingMonthly(true);
    try {
      const res = await api.get(`/providers/earnings/monthly?year=${year}`);
      if (res.data?.success) {
        setMonthlyData(res.data.months || []);
      }
    } catch (err) {
      console.error('Failed to load monthly earnings', err);
    } finally {
      setLoadingMonthly(false);
    }
  };

  useEffect(() => {
    fetchEarningsData();
    fetchMonthlyBreakdown(monthlyYear);
  }, []);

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
        await fetchEarningsData();
        setTimeout(() => {
          setPaySuccess(false);
          setShowPayModal(false);
          setPayTxnRef('');
        }, 2000);
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to submit platform fee settlement.');
    } finally {
      setSubmittingPay(false);
    }
  };

  // Helper date extractors
  const getRecordDate = (s: any): string => {
    if (s.bookingId?.bookingDate) return s.bookingId.bookingDate;
    if (s.createdAt) return new Date(s.createdAt).toISOString().split('T')[0];
    return '';
  };

  // 1. FILTER TRANSACTIONS
  const filteredSettlements = useMemo(() => {
    return settlements.filter((s) => {
      const recDate = getRecordDate(s);
      const bNumber = s.bookingId?.bookingNumber || s.settlementId || '';
      const sName = s.bookingId?.serviceId?.name || s.categoryName || '';
      const cName = s.bookingId?.customerDetails?.name || s.bookingId?.customerId?.name || '';
      const txnRef = s.settlementReference || s.paymentId?.gatewayPaymentId || '';

      // Text search
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const match =
          bNumber.toLowerCase().includes(q) ||
          sName.toLowerCase().includes(q) ||
          cName.toLowerCase().includes(q) ||
          txnRef.toLowerCase().includes(q);
        if (!match) return false;
      }

      // Date Preset Filter (Asia/Kolkata IST)
      const now = new Date();
      const todayStr = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
      if (datePresetFilter === 'TODAY') {
        if (recDate !== todayStr) return false;
      } else if (datePresetFilter === 'YESTERDAY') {
        const yDate = new Date(now.getTime() - 86400000).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
        if (recDate !== yDate) return false;
      } else if (datePresetFilter === '7DAYS') {
        const sevenStr = new Date(now.getTime() - 7 * 86400000).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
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

      // Selected Day filter (from daily table click)
      if (selectedDayDate && recDate !== selectedDayDate) {
        return false;
      }

      // Payment Status Filter
      const isPaid = s.status === 'SETTLED' || s.bookingId?.paymentStatus === 'PAID';
      if (paymentStatusFilter === 'PAID' && !isPaid) return false;
      if (paymentStatusFilter === 'PENDING' && isPaid) return false;

      // Payment Method Filter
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

  // 2. DAILY EARNINGS AGGREGATION
  const dailyEarnings = useMemo(() => {
    const map = new Map<string, { date: string; bookingsCount: number; gross: number; platformCharges: number; netEarnings: number; received: number; pending: number }>();

    settlements.forEach((s) => {
      const d = getRecordDate(s);
      if (!d) return;

      const gross = s.grossAmount || 0;
      const fee = s.platformFee || 0;
      const net = s.netEarning || (gross - fee);
      const isSettled = s.status === 'SETTLED';
      const isCash = s.paymentMethod === 'CASH' || s.paymentMethod === 'CASH_OFFLINE';

      // For cash, provider received gross on the spot, but owes platform fee
      const amountReceived = isSettled ? net : (isCash ? gross : 0);
      const amountPending = isSettled ? 0 : (isCash ? 0 : net);

      if (!map.has(d)) {
        map.set(d, {
          date: d,
          bookingsCount: 1,
          gross,
          platformCharges: fee,
          netEarnings: net,
          received: amountReceived,
          pending: amountPending,
        });
      } else {
        const item = map.get(d)!;
        item.bookingsCount += 1;
        item.gross += gross;
        item.platformCharges += fee;
        item.netEarnings += net;
        item.received += amountReceived;
        item.pending += amountPending;
      }
    });

    return Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date));
  }, [settlements]);

  // Total reconciled numbers from backend records
  const totalGrossValue = summary?.totalGross || 0;
  const totalPlatformCharges = summary?.totalPlatformFee || 0;
  const netProviderEarnings = summary?.totalNetEarnings || (totalGrossValue - totalPlatformCharges);
  const totalAmountReceived = (summary?.settledAmount || 0) + (summary?.totalCashCollected || 0);
  const pendingPayments = summary?.pendingSettlementAmount || 0;
  const outstandingDues = summary?.totalPlatformFeeDue || 0;

  if (loading) {
    return (
      <div className="container" style={{ padding: '4rem 1rem', textAlign: 'center' }}>
        <RefreshCw size={36} className="animate-spin" color="#0284c7" style={{ margin: '0 auto 1rem' }} />
        <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#0f172a' }}>Loading Financial Records...</h3>
      </div>
    );
  }

  return (
    <div className="container" style={{ maxWidth: '1040px', margin: '0 auto', padding: '1.5rem 1rem 5rem' }}>
      {/* Top Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <span style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: 600 }}>Vitlojas Partner Portal • Financial Dashboard</span>
          <h1 style={{ fontSize: '1.65rem', fontWeight: 900, color: '#0f172a', margin: '0.2rem 0 0', letterSpacing: '-0.02em' }}>
            Payments & Earnings
          </h1>
        </div>
        {outstandingDues > 0 && (
          <button
            onClick={() => setShowPayModal(true)}
            className="btn btn-primary"
            style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', padding: '0.55rem 1.15rem', fontSize: '0.85rem', fontWeight: 800, borderRadius: '10px' }}
          >
            <CreditCard size={16} /> Pay Outstanding Dues (₹{outstandingDues})
          </button>
        )}
      </div>

      {/* 24-Hour Cash Platform Fee Overdue Warning Banner */}
      {summary?.isRestricted && (
        <div
          style={{
            backgroundColor: '#fee2e2',
            border: '1.5px solid #f87171',
            borderRadius: '16px',
            padding: '1.1rem 1.35rem',
            marginBottom: '1.5rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.75rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            <BadgeAlert size={28} color="#b91c1c" />
            <div>
              <div style={{ fontSize: '0.95rem', fontWeight: 900, color: '#991b1b' }}>
                Account Overdue Alert — Platform Fee Settlement Required
              </div>
              <div style={{ fontSize: '0.8rem', color: '#7f1d1d', marginTop: '0.15rem' }}>
                You have overdue cash platform dues of ₹{summary.overdueAmount || outstandingDues}. In accordance with Vitlojas 24-hour settlement rules, new booking requests are temporarily paused until outstanding dues are settled. (Active in-progress bookings remain unaffected.)
              </div>
            </div>
          </div>
          <button
            onClick={() => setShowPayModal(true)}
            className="btn btn-danger btn-sm"
            style={{ fontWeight: 800, padding: '0.45rem 1rem', borderRadius: '8px' }}
          >
            Settle ₹{summary.overdueAmount || outstandingDues} Now
          </button>
        </div>
      )}

      {/* SECTION A: 6 EARNINGS SUMMARY CARDS */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(155px, 1fr))',
          gap: '0.85rem',
          marginBottom: '1.75rem',
        }}
      >
        {/* Card 1: Total Gross Service Value */}
        <div className="card" style={{ padding: '1rem 1.15rem', borderRadius: '16px', border: '1px solid #e2e8f0', borderTop: '4px solid #0284c7', backgroundColor: '#ffffff' }}>
          <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>1. GROSS SERVICE VALUE</div>
          <div style={{ fontSize: '1.45rem', fontWeight: 900, color: '#0f172a', margin: '0.35rem 0 0.15rem' }}>
            ₹{totalGrossValue.toLocaleString('en-IN')}
          </div>
          <div style={{ fontSize: '0.68rem', color: '#64748b' }}>Total patient billings</div>
        </div>

        {/* Card 2: Total Vitlojas Platform Charges */}
        <div className="card" style={{ padding: '1rem 1.15rem', borderRadius: '16px', border: '1px solid #e2e8f0', borderTop: '4px solid #d97706', backgroundColor: '#ffffff' }}>
          <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>2. PLATFORM CHARGES</div>
          <div style={{ fontSize: '1.45rem', fontWeight: 900, color: '#d97706', margin: '0.35rem 0 0.15rem' }}>
            -₹{totalPlatformCharges.toLocaleString('en-IN')}
          </div>
          <div style={{ fontSize: '0.68rem', color: '#64748b' }}>Vitlojas commission</div>
        </div>

        {/* Card 3: Net Provider Earnings */}
        <div className="card" style={{ padding: '1rem 1.15rem', borderRadius: '16px', border: '1px solid #e2e8f0', borderTop: '4px solid #16a34a', backgroundColor: '#ffffff' }}>
          <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>3. NET PROVIDER EARNINGS</div>
          <div style={{ fontSize: '1.45rem', fontWeight: 900, color: '#16a34a', margin: '0.35rem 0 0.15rem' }}>
            ₹{netProviderEarnings.toLocaleString('en-IN')}
          </div>
          <div style={{ fontSize: '0.68rem', color: '#64748b' }}>Actual earnings after fee</div>
        </div>

        {/* Card 4: Total Amount Received */}
        <div className="card" style={{ padding: '1rem 1.15rem', borderRadius: '16px', border: '1px solid #e2e8f0', borderTop: '4px solid #0d9488', backgroundColor: '#ffffff' }}>
          <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>4. AMOUNT RECEIVED</div>
          <div style={{ fontSize: '1.45rem', fontWeight: 900, color: '#0d9488', margin: '0.35rem 0 0.15rem' }}>
            ₹{totalAmountReceived.toLocaleString('en-IN')}
          </div>
          <div style={{ fontSize: '0.68rem', color: '#64748b' }}>Bank settled + Cash collected</div>
        </div>

        {/* Card 5: Pending Provider Payments */}
        <div className="card" style={{ padding: '1rem 1.15rem', borderRadius: '16px', border: '1px solid #e2e8f0', borderTop: '4px solid #8b5cf6', backgroundColor: '#ffffff' }}>
          <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>5. PENDING PAYOUTS</div>
          <div style={{ fontSize: '1.45rem', fontWeight: 900, color: '#8b5cf6', margin: '0.35rem 0 0.15rem' }}>
            ₹{pendingPayments.toLocaleString('en-IN')}
          </div>
          <div style={{ fontSize: '0.68rem', color: '#64748b' }}>In weekly settlement cycle</div>
        </div>

        {/* Card 6: Outstanding Platform Dues */}
        <div className="card" style={{ padding: '1rem 1.15rem', borderRadius: '16px', border: '1px solid #e2e8f0', borderTop: `4px solid ${outstandingDues > 0 ? '#dc2626' : '#10b981'}`, backgroundColor: '#ffffff' }}>
          <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>6. PLATFORM DUES</div>
          <div style={{ fontSize: '1.45rem', fontWeight: 900, color: outstandingDues > 0 ? '#dc2626' : '#10b981', margin: '0.35rem 0 0.15rem' }}>
            ₹{outstandingDues.toLocaleString('en-IN')}
          </div>
          <div style={{ fontSize: '0.68rem', color: '#64748b' }}>
            {outstandingDues > 0 ? 'Payable for cash visits' : 'All platform dues clear'}
          </div>
        </div>
      </div>

      {/* Explanatory Advisory Note on Cash vs Online Settlements */}
      <div style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '0.85rem 1.15rem', marginBottom: '1.75rem', display: 'flex', alignItems: 'flex-start', gap: '0.75rem', fontSize: '0.78rem', color: '#475569', lineHeight: 1.5 }}>
        <Info size={18} color="#0284c7" style={{ flexShrink: 0, marginTop: '2px' }} />
        <div>
          <strong>Reconciliation Guide:</strong> Net Provider Earnings represents your true historical entitlement (Actual Provider Payout recorded on each booking). For <em>Online Bookings</em>, CarePulse remits your net payout directly to your registered bank account in regular settlement cycles. For <em>Cash Bookings</em>, you collect 100% of the patient price at doorstep and remit CarePulse's fixed platform charge within 24 hours.
        </div>
      </div>

      {/* SECTION B & C: DAILY & MONTHLY EARNINGS ACCORDION / TABS */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.25rem', marginBottom: '1.75rem' }}>
        {/* DAILY EARNINGS SECTION */}
        <div className="card" style={{ padding: '1.25rem', borderRadius: '16px', border: '1px solid #e2e8f0', backgroundColor: '#ffffff' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
            <div>
              <h3 style={{ fontSize: '1.05rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>Daily Earnings</h3>
              <p style={{ fontSize: '0.72rem', color: '#64748b', margin: '0.1rem 0 0' }}>Click any date to inspect transactions</p>
            </div>
            {selectedDayDate && (
              <button
                onClick={() => setSelectedDayDate(null)}
                style={{ fontSize: '0.72rem', fontWeight: 700, color: '#0284c7', background: 'none', border: 'none', cursor: 'pointer' }}
              >
                Clear Day Filter ({selectedDayDate})
              </button>
            )}
          </div>

          <div style={{ maxHeight: '280px', overflowY: 'auto' }}>
            {dailyEarnings.length === 0 ? (
              <div style={{ padding: '2rem 1rem', textAlign: 'center', color: '#94a3b8', fontSize: '0.8rem' }}>
                No completed service transactions yet.
              </div>
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid #e2e8f0', color: '#64748b', textAlign: 'left' }}>
                    <th style={{ padding: '0.45rem 0.25rem' }}>Date</th>
                    <th style={{ padding: '0.45rem 0.25rem', textAlign: 'center' }}>Visits</th>
                    <th style={{ padding: '0.45rem 0.25rem', textAlign: 'right' }}>Gross</th>
                    <th style={{ padding: '0.45rem 0.25rem', textAlign: 'right' }}>Charges</th>
                    <th style={{ padding: '0.45rem 0.25rem', textAlign: 'right' }}>Net</th>
                  </tr>
                </thead>
                <tbody>
                  {dailyEarnings.map((d) => {
                    const isSelected = selectedDayDate === d.date;
                    return (
                      <tr
                        key={d.date}
                        onClick={() => setSelectedDayDate(isSelected ? null : d.date)}
                        style={{
                          borderBottom: '1px solid #f1f5f9',
                          backgroundColor: isSelected ? '#f0fdf4' : 'transparent',
                          cursor: 'pointer',
                          fontWeight: isSelected ? 800 : 500,
                          transition: 'background 0.15s ease',
                        }}
                      >
                        <td style={{ padding: '0.6rem 0.25rem', color: '#0f172a' }}>
                          📅 {new Date(d.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                        </td>
                        <td style={{ padding: '0.6rem 0.25rem', textAlign: 'center', color: '#64748b' }}>
                          {d.bookingsCount}
                        </td>
                        <td style={{ padding: '0.6rem 0.25rem', textAlign: 'right', color: '#0f172a' }}>
                          ₹{d.gross}
                        </td>
                        <td style={{ padding: '0.6rem 0.25rem', textAlign: 'right', color: '#d97706' }}>
                          -₹{d.platformCharges}
                        </td>
                        <td style={{ padding: '0.6rem 0.25rem', textAlign: 'right', fontWeight: 800, color: '#16a34a' }}>
                          ₹{d.netEarnings}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* MONTHLY EARNINGS SECTION */}
        <div className="card" style={{ padding: '1.25rem', borderRadius: '16px', border: '1px solid #e2e8f0', backgroundColor: '#ffffff' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
            <div>
              <h3 style={{ fontSize: '1.05rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>Monthly Earnings</h3>
              <p style={{ fontSize: '0.72rem', color: '#64748b', margin: '0.1rem 0 0' }}>12-month aggregated breakdown</p>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <button
                onClick={() => {
                  const newY = monthlyYear - 1;
                  setMonthlyYear(newY);
                  fetchMonthlyBreakdown(newY);
                }}
                className="btn btn-outline btn-sm"
                style={{ padding: '0.2rem 0.45rem', borderRadius: '6px' }}
              >
                <ChevronLeft size={14} />
              </button>
              <span style={{ fontSize: '0.82rem', fontWeight: 800, color: '#0f172a' }}>{monthlyYear}</span>
              <button
                onClick={() => {
                  const newY = monthlyYear + 1;
                  setMonthlyYear(newY);
                  fetchMonthlyBreakdown(newY);
                }}
                className="btn btn-outline btn-sm"
                style={{ padding: '0.2rem 0.45rem', borderRadius: '6px' }}
              >
                <ChevronRight size={14} />
              </button>
            </div>
          </div>

          <div style={{ maxHeight: '280px', overflowY: 'auto' }}>
            {loadingMonthly ? (
              <div style={{ padding: '2rem 1rem', textAlign: 'center', color: '#94a3b8', fontSize: '0.8rem' }}>
                Loading monthly summary...
              </div>
            ) : monthlyData.length === 0 ? (
              <div style={{ padding: '2rem 1rem', textAlign: 'center', color: '#94a3b8', fontSize: '0.8rem' }}>
                No completed records for {monthlyYear}.
              </div>
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid #e2e8f0', color: '#64748b', textAlign: 'left' }}>
                    <th style={{ padding: '0.45rem 0.25rem' }}>Month</th>
                    <th style={{ padding: '0.45rem 0.25rem', textAlign: 'center' }}>Bookings</th>
                    <th style={{ padding: '0.45rem 0.25rem', textAlign: 'right' }}>Gross</th>
                    <th style={{ padding: '0.45rem 0.25rem', textAlign: 'right' }}>Charges</th>
                    <th style={{ padding: '0.45rem 0.25rem', textAlign: 'right' }}>Net</th>
                  </tr>
                </thead>
                <tbody>
                  {monthlyData.filter(m => m.totalBookings > 0).length === 0 ? (
                    <tr>
                      <td colSpan={5} style={{ padding: '1.5rem', textAlign: 'center', color: '#94a3b8' }}>
                        No transactions completed in {monthlyYear}.
                      </td>
                    </tr>
                  ) : (
                    monthlyData.filter(m => m.totalBookings > 0).map((m) => (
                      <tr key={m.monthIndex} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '0.6rem 0.25rem', fontWeight: 700, color: '#0f172a' }}>
                          {m.monthName}
                        </td>
                        <td style={{ padding: '0.6rem 0.25rem', textAlign: 'center', color: '#64748b' }}>
                          {m.totalBookings}
                        </td>
                        <td style={{ padding: '0.6rem 0.25rem', textAlign: 'right', color: '#0f172a' }}>
                          ₹{m.totalServiceAmount}
                        </td>
                        <td style={{ padding: '0.6rem 0.25rem', textAlign: 'right', color: '#d97706' }}>
                          -₹{m.platformFee}
                        </td>
                        <td style={{ padding: '0.6rem 0.25rem', textAlign: 'right', fontWeight: 800, color: '#16a34a' }}>
                          ₹{m.netEarnings}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {/* SECTION D: SEARCH AND FILTERS */}
      <div className="card" style={{ padding: '1.25rem', borderRadius: '16px', border: '1px solid #e2e8f0', marginBottom: '1.5rem', backgroundColor: '#ffffff' }}>
        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center', marginBottom: '0.85rem' }}>
          {/* Instant Search Bar */}
          <div style={{ flex: '1 1 260px', position: 'relative' }}>
            <Search size={16} color="#94a3b8" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
            <input
              type="text"
              placeholder="Search by Booking ID, service name, customer, or txn ref..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="form-input"
              style={{ width: '100%', paddingLeft: '36px', borderRadius: '10px', fontSize: '0.85rem' }}
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* Payment Status Dropdown */}
          <select
            value={paymentStatusFilter}
            onChange={(e: any) => setPaymentStatusFilter(e.target.value)}
            className="form-input"
            style={{ borderRadius: '10px', padding: '0.5rem 0.75rem', fontSize: '0.82rem', flex: '0 1 140px' }}
          >
            <option value="ALL">All Status</option>
            <option value="PAID">Paid / Settled</option>
            <option value="PENDING">Pending</option>
          </select>

          {/* Payment Method Dropdown */}
          <select
            value={paymentMethodFilter}
            onChange={(e: any) => setPaymentMethodFilter(e.target.value)}
            className="form-input"
            style={{ borderRadius: '10px', padding: '0.5rem 0.75rem', fontSize: '0.82rem', flex: '0 1 140px' }}
          >
            <option value="ALL">All Methods</option>
            <option value="CASH">Cash / Doorstep</option>
            <option value="ONLINE">Online (UPI / Card)</option>
          </select>
        </div>

        {/* Date Preset Filter Pills */}
        <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', alignItems: 'center' }}>
          {[
            { id: 'ALL', label: 'All Time' },
            { id: 'TODAY', label: 'Today' },
            { id: 'YESTERDAY', label: 'Yesterday' },
            { id: '7DAYS', label: 'This Week' },
            { id: 'THIS_MONTH', label: 'This Month' },
            { id: 'PREV_MONTH', label: 'Last Month' },
            { id: 'THIS_YEAR', label: 'Yearly' },
            { id: 'CUSTOM', label: 'Custom Range' },
          ].map((pill) => (
            <button
              key={pill.id}
              onClick={() => {
                setDatePresetFilter(pill.id as any);
                if (pill.id !== 'CUSTOM') {
                  setCustomStartDate('');
                  setCustomEndDate('');
                }
              }}
              style={{
                fontSize: '0.75rem',
                fontWeight: datePresetFilter === pill.id ? 800 : 600,
                backgroundColor: datePresetFilter === pill.id ? '#0284c7' : '#f1f5f9',
                color: datePresetFilter === pill.id ? '#ffffff' : '#475569',
                border: 'none',
                borderRadius: '999px',
                padding: '0.35rem 0.85rem',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
            >
              {pill.label}
            </button>
          ))}

          {/* Custom Date Pickers */}
          {datePresetFilter === 'CUSTOM' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginLeft: '0.5rem' }}>
              <input
                type="date"
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
                className="form-input"
                style={{ borderRadius: '8px', padding: '0.3rem 0.5rem', fontSize: '0.75rem' }}
              />
              <span style={{ fontSize: '0.75rem', color: '#64748b' }}>to</span>
              <input
                type="date"
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
                className="form-input"
                style={{ borderRadius: '8px', padding: '0.3rem 0.5rem', fontSize: '0.75rem' }}
              />
            </div>
          )}
        </div>
      </div>

      {/* SECTION E: TRANSACTION HISTORY */}
      <div className="card" style={{ padding: '1.25rem', borderRadius: '16px', border: '1px solid #e2e8f0', backgroundColor: '#ffffff' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
          <div>
            <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>
              Transaction History ({filteredSettlements.length})
            </h3>
            <p style={{ fontSize: '0.75rem', color: '#64748b', margin: '0.1rem 0 0' }}>
              Individual service payouts, platform commissions, and settlement status
            </p>
          </div>
        </div>

        {filteredSettlements.length === 0 ? (
          <div style={{ padding: '3rem 1rem', textAlign: 'center', color: '#94a3b8' }}>
            <Wallet size={36} color="#cbd5e1" style={{ margin: '0 auto 0.75rem' }} />
            <div style={{ fontSize: '0.95rem', fontWeight: 700, color: '#475569' }}>No matching transactions found</div>
            <div style={{ fontSize: '0.78rem', color: '#94a3b8', marginTop: '0.2rem' }}>
              Try adjusting your search query, date preset, or status filter.
            </div>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
              <thead>
                <tr style={{ borderBottom: '1.5px solid #e2e8f0', color: '#64748b', textAlign: 'left', backgroundColor: '#f8fafc' }}>
                  <th style={{ padding: '0.75rem 0.65rem' }}>Booking ID</th>
                  <th style={{ padding: '0.75rem 0.65rem' }}>Service & Category</th>
                  <th style={{ padding: '0.75rem 0.65rem' }}>Service Date</th>
                  <th style={{ padding: '0.75rem 0.65rem', textAlign: 'right' }}>Gross Amount</th>
                  <th style={{ padding: '0.75rem 0.65rem', textAlign: 'right' }}>Platform Fee</th>
                  <th style={{ padding: '0.75rem 0.65rem', textAlign: 'right' }}>Net Earning</th>
                  <th style={{ padding: '0.75rem 0.65rem', textAlign: 'center' }}>Method</th>
                  <th style={{ padding: '0.75rem 0.65rem', textAlign: 'center' }}>Settlement</th>
                  <th style={{ padding: '0.75rem 0.65rem', textAlign: 'center' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredSettlements.map((txn) => {
                  const bNumber = txn.bookingId?.bookingNumber || `CP-${txn._id.slice(-6).toUpperCase()}`;
                  const sName = txn.bookingId?.serviceId?.name || txn.categoryName || 'Home Healthcare';
                  const sDate = getRecordDate(txn);
                  const gross = txn.grossAmount || 0;
                  const fee = txn.platformFee || 0;
                  const net = txn.netEarning || (gross - fee);
                  const isCash = txn.paymentMethod === 'CASH' || txn.paymentMethod === 'CASH_OFFLINE';
                  const isSettled = txn.status === 'SETTLED';

                  return (
                    <tr
                      key={txn._id}
                      style={{
                        borderBottom: '1px solid #f1f5f9',
                        transition: 'background 0.15s ease',
                      }}
                      onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#f8fafc')}
                      onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
                    >
                      <td style={{ padding: '0.75rem 0.65rem', fontWeight: 800, color: '#0284c7' }}>
                        #{bNumber}
                      </td>
                      <td style={{ padding: '0.75rem 0.65rem', color: '#0f172a' }}>
                        <div style={{ fontWeight: 700 }}>{sName}</div>
                        <div style={{ fontSize: '0.7rem', color: '#64748b' }}>
                          {txn.bookingId?.customerDetails?.name || 'Authorized Customer'}
                        </div>
                      </td>
                      <td style={{ padding: '0.75rem 0.65rem', color: '#64748b', whiteSpace: 'nowrap' }}>
                        📅 {sDate ? new Date(sDate).toLocaleDateString('en-IN') : 'Completed'}
                      </td>
                      <td style={{ padding: '0.75rem 0.65rem', textAlign: 'right', fontWeight: 700, color: '#0f172a' }}>
                        ₹{gross}
                      </td>
                      <td style={{ padding: '0.75rem 0.65rem', textAlign: 'right', fontWeight: 700, color: '#d97706' }}>
                        -₹{fee}
                      </td>
                      <td style={{ padding: '0.75rem 0.65rem', textAlign: 'right', fontWeight: 900, color: '#16a34a' }}>
                        ₹{net}
                      </td>
                      <td style={{ padding: '0.75rem 0.65rem', textAlign: 'center' }}>
                        <span
                          style={{
                            fontSize: '0.7rem',
                            fontWeight: 800,
                            padding: '0.15rem 0.45rem',
                            borderRadius: '999px',
                            backgroundColor: isCash ? '#fef3c7' : '#e0f2fe',
                            color: isCash ? '#b45309' : '#0369a1',
                          }}
                        >
                          {isCash ? '💵 CASH' : '💳 ONLINE'}
                        </span>
                      </td>
                      <td style={{ padding: '0.75rem 0.65rem', textAlign: 'center' }}>
                        <span
                          style={{
                            fontSize: '0.7rem',
                            fontWeight: 800,
                            padding: '0.15rem 0.45rem',
                            borderRadius: '999px',
                            backgroundColor: isSettled ? '#dcfce7' : '#fee2e2',
                            color: isSettled ? '#15803d' : '#b91c1c',
                          }}
                        >
                          {isSettled ? 'SETTLED' : 'PENDING'}
                        </span>
                      </td>
                      <td style={{ padding: '0.75rem 0.65rem', textAlign: 'center' }}>
                        <button
                          onClick={() => setSelectedTxn(txn)}
                          className="btn btn-outline btn-sm"
                          style={{ fontSize: '0.72rem', padding: '0.25rem 0.55rem', borderRadius: '6px' }}
                        >
                          Details
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* MODAL: TRANSACTION DETAILS */}
      {selectedTxn && (
        <div className="modal-overlay" onClick={() => setSelectedTxn(null)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '480px', padding: '1.75rem', borderRadius: '20px', width: '92%' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', borderBottom: '1px solid #f1f5f9', paddingBottom: '0.75rem' }}>
              <div>
                <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#0284c7' }}>TRANSACTION BREAKDOWN</span>
                <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0f172a', margin: '0.1rem 0' }}>
                  #{selectedTxn.bookingId?.bookingNumber || selectedTxn.settlementId}
                </h3>
              </div>
              <button onClick={() => setSelectedTxn(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}>
                <X size={20} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', fontSize: '0.85rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.5rem 0', borderBottom: '1px solid #f1f5f9' }}>
                <span style={{ color: '#64748b' }}>Service Name:</span>
                <span style={{ fontWeight: 700, color: '#0f172a' }}>{selectedTxn.bookingId?.serviceId?.name || selectedTxn.categoryName || 'Healthcare Session'}</span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.5rem 0', borderBottom: '1px solid #f1f5f9' }}>
                <span style={{ color: '#64748b' }}>Service Date:</span>
                <span style={{ fontWeight: 700 }}>{getRecordDate(selectedTxn)}</span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.5rem 0', borderBottom: '1px solid #f1f5f9' }}>
                <span style={{ color: '#64748b' }}>Customer Payment (Gross):</span>
                <span style={{ fontWeight: 800, color: '#0f172a' }}>₹{selectedTxn.grossAmount}</span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.5rem 0', borderBottom: '1px solid #f1f5f9' }}>
                <span style={{ color: '#64748b' }}>Vitlojas Platform Fee:</span>
                <span style={{ fontWeight: 800, color: '#d97706' }}>-₹{selectedTxn.platformFee}</span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.65rem 0.75rem', backgroundColor: '#f0fdf4', borderRadius: '10px' }}>
                <span style={{ fontWeight: 800, color: '#166534' }}>Net Provider Payout:</span>
                <span style={{ fontWeight: 900, color: '#166534', fontSize: '1.1rem' }}>₹{selectedTxn.netEarning}</span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.5rem 0', borderBottom: '1px solid #f1f5f9' }}>
                <span style={{ color: '#64748b' }}>Payment Method:</span>
                <span style={{ fontWeight: 700 }}>{selectedTxn.paymentMethod}</span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.5rem 0', borderBottom: '1px solid #f1f5f9' }}>
                <span style={{ color: '#64748b' }}>Settlement Status:</span>
                <span style={{ fontWeight: 800, color: selectedTxn.status === 'SETTLED' ? '#15803d' : '#b91c1c' }}>{selectedTxn.status}</span>
              </div>

              {selectedTxn.settledAt && (
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.5rem 0', borderBottom: '1px solid #f1f5f9' }}>
                  <span style={{ color: '#64748b' }}>Settled On:</span>
                  <span style={{ fontWeight: 700 }}>{new Date(selectedTxn.settledAt).toLocaleDateString('en-IN')}</span>
                </div>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1.25rem' }}>
              <button onClick={() => setSelectedTxn(null)} className="btn btn-outline btn-sm" style={{ borderRadius: '8px' }}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: PAY OUTSTANDING PLATFORM FEES */}
      {showPayModal && (
        <div className="modal-overlay" onClick={() => setShowPayModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '440px', padding: '1.75rem', borderRadius: '20px', width: '92%' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <div>
                <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#0284c7' }}>CAREPULSE PLATFORM FEE SETTLEMENT</span>
                <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0f172a', margin: '0.1rem 0' }}>Settle Platform Dues</h3>
              </div>
              <button onClick={() => setShowPayModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}>
                <X size={20} />
              </button>
            </div>

            {paySuccess && (
              <div style={{ padding: '0.75rem 1rem', borderRadius: '10px', backgroundColor: '#f0fdf4', color: '#15803d', border: '1px solid #bbf7d0', marginBottom: '1rem', fontSize: '0.82rem', fontWeight: 700 }}>
                ✓ Payment recorded successfully! Platform dues updated.
              </div>
            )}

            <div style={{ backgroundColor: '#f8fafc', padding: '1rem', borderRadius: '12px', border: '1px solid #e2e8f0', marginBottom: '1.25rem' }}>
              <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Total Platform Dues Payable:</div>
              <div style={{ fontSize: '1.5rem', fontWeight: 900, color: '#dc2626', margin: '0.2rem 0' }}>
                ₹{outstandingDues}
              </div>
              <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                UPI ID: <strong>vitlojas.pay@icici</strong>
              </div>
            </div>

            <form onSubmit={handlePayPlatformFeeSubmit}>
              <div style={{ marginBottom: '1.25rem' }}>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, display: 'block', marginBottom: '0.35rem' }}>
                  UPI Reference / Bank Transaction ID (Optional):
                </label>
                <input
                  type="text"
                  placeholder="e.g. UPI-TXN-984712039"
                  value={payTxnRef}
                  onChange={(e) => setPayTxnRef(e.target.value)}
                  className="form-input"
                  style={{ width: '100%', borderRadius: '8px', padding: '0.5rem', fontSize: '0.85rem' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button type="button" onClick={() => setShowPayModal(false)} className="btn btn-outline btn-sm">
                  Cancel
                </button>
                <button type="submit" disabled={submittingPay} className="btn btn-primary btn-sm" style={{ fontWeight: 800 }}>
                  {submittingPay ? 'Recording...' : 'Submit Settlement'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
