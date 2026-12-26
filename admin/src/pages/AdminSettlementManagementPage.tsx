import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import adminApi from '../api/adminClient';
import { Banknote, Landmark } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  Select,
  Table,
  TableColumn,
  useToast,
} from '../components/ui';
import type { BadgeVariant } from '../components/ui';
import { tokens } from '../theme/tokens';

export const AdminSettlementManagementPage: React.FC = () => {
  const toast = useToast();
  const [searchParams] = useSearchParams();
  const initialStatus = searchParams.get('status') || 'ALL';
  const payoutRefInput = useRef<HTMLInputElement>(null);
  const cashTxnInput = useRef<HTMLInputElement>(null);

  const [activeTab, setActiveTab] = useState<'PAYOUTS' | 'CASH_PAYABLES'>('PAYOUTS');
  const [settlements, setSettlements] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [cashSettlements, setCashSettlements] = useState<any[]>([]);
  const [cashSummary, setCashSummary] = useState<any>(null);
  const [cashStatusFilter, setCashStatusFilter] = useState('ALL');

  const [payoutTarget, setPayoutTarget] = useState<any | null>(null);
  const [payoutRef, setPayoutRef] = useState('');
  const [payoutRefError, setPayoutRefError] = useState('');
  const [submittingAction, setSubmittingAction] = useState(false);

  const [cashTarget, setCashTarget] = useState<any | null>(null);
  const [cashNextStatus, setCashNextStatus] = useState('PAID');
  const [cashTxnRef, setCashTxnRef] = useState('');

  const fetchSettlements = async () => {
    setLoading(true);
    setError(null);
    try {
      let query = '';
      if (statusFilter !== 'ALL') query += `status=${statusFilter}&`;
      if (roleFilter !== 'ALL') query += `entityRole=${roleFilter}&`;

      const res = await adminApi.get(`/settlements/admin-ledger?${query}`);
      if (res.data.success) {
        setSettlements(res.data.settlements || []);
        setSummary(res.data.summary);
      }
    } catch (err: any) {
      console.error('Failed to load settlements ledger', err);
      setError(err.response?.data?.message || 'Failed to load settlements ledger.');
    } finally {
      setLoading(false);
    }
  };

  const fetchCashPayables = async () => {
    setLoading(true);
    setError(null);
    try {
      let query = '';
      if (cashStatusFilter !== 'ALL') query += `status=${cashStatusFilter}&`;

      const res = await adminApi.get(`/settlements/admin-cash-payables?${query}`);
      if (res.data.success) {
        setCashSettlements(res.data.settlements || []);
        setCashSummary(res.data.summary);
      }
    } catch (err: any) {
      console.error('Failed to load cash payables ledger', err);
      setError(err.response?.data?.message || 'Failed to load cash payables ledger.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'PAYOUTS') {
      fetchSettlements();
    } else {
      fetchCashPayables();
    }
  }, [activeTab, statusFilter, roleFilter, cashStatusFilter]);

  useEffect(() => {
    if (searchParams.get('status')) {
      setStatusFilter(searchParams.get('status')!);
    }
  }, [searchParams]);

  const handleOpenPayoutModal = (s: any) => {
    setPayoutTarget(s);
    setPayoutRef(`TXN-SETTLE-${Date.now()}`);
    setPayoutRefError('');
  };

  const handleConfirmPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payoutTarget) return;
    if (!payoutRef.trim()) {
      setPayoutRefError('Enter a bank payout or transaction reference ID.');
      window.setTimeout(() => payoutRefInput.current?.focus(), 0);
      return;
    }
    setPayoutRefError('');
    setSubmittingAction(true);
    try {
      const res = await adminApi.post(`/settlements/process/${payoutTarget._id}`, {
        settlementReference: payoutRef.trim(),
        notes: 'Payout processed by Admin',
      });
      if (res.data.success) {
        toast.success('Settlement payout processed successfully.');
        setPayoutTarget(null);
        fetchSettlements();
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Settlement processing failed.');
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleOpenCashVerifyModal = (s: any) => {
    setCashTarget(s);
    setCashNextStatus('PAID');
    setCashTxnRef(`VERIFY-ADMIN-${Date.now()}`);
  };

  const handleConfirmCashVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cashTarget) return;
    const upperStatus = cashNextStatus.trim().toUpperCase();
    setSubmittingAction(true);
    try {
      const res = await adminApi.post(`/settlements/admin-verify-cash/${cashTarget._id}`, {
        status: upperStatus,
        txnReference: cashTxnRef.trim() || undefined,
        notes: `Admin manually updated status to ${upperStatus}`,
      });
      if (res.data.success) {
        toast.success(`Cash settlement updated to ${upperStatus}.`);
        setCashTarget(null);
        fetchCashPayables();
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to update cash settlement status.');
    } finally {
      setSubmittingAction(false);
    }
  };

  const payoutColumns: TableColumn<any>[] = [
    {
      key: 'id',
      header: 'Settlement / Booking',
      render: (s) => (
        <div>
          <strong>#{s.settlementId}</strong>
          <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
            Booking: {s.bookingId?.bookingNumber || 'N/A'}
          </div>
        </div>
      ),
    },
    {
      key: 'partner',
      header: 'Partner Entity',
      render: (s) => (
        <div>
          <div style={{ fontWeight: 600 }}>
            {typeof s.entityUserId === 'object' ? s.entityUserId?.fullName || s.entityUserId?.email : 'Partner'}
          </div>
          <div style={{ color: tokens.colors.textMuted, fontSize: tokens.fontSize.xs }}>
            {typeof s.entityUserId === 'object' ? s.entityUserId?.phone : 'N/A'}
          </div>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Category & Plan',
      hideOnMobile: true,
      render: (s) => {
        const catName = s.categoryName || s.bookingId?.serviceCategoryId?.name || s.bookingId?.serviceId?.name || 'Healthcare';
        const effectivePlan = s.bookingPlan || s.bookingId?.bookingPlan || 'SINGLE';
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <Badge variant="neutral" hideIcon>{catName}</Badge>
            <Badge variant={effectivePlan === 'WEEKLY' ? 'info' : effectivePlan === 'MONTHLY' ? 'warning' : 'neutral'} hideIcon>
              {effectivePlan}
            </Badge>
          </div>
        );
      },
    },
    {
      key: 'method',
      header: 'Method',
      hideOnMobile: true,
      render: (s) => {
        const pMethod = s.paymentMethod || 'RAZORPAY';
        return <Badge variant={pMethod.includes('CASH') ? 'neutral' : 'success'}>{pMethod}</Badge>;
      },
    },
    { key: 'gross', header: 'Gross', render: (s) => <strong>₹{s.grossAmount}</strong> },
    {
      key: 'comm',
      header: 'Platform Fee',
      render: (s) => {
        const effectivePlan = s.bookingPlan || s.bookingId?.bookingPlan || 'SINGLE';
        const commRuleLabel =
          effectivePlan === 'WEEKLY'
            ? 'Weekly Rate'
            : effectivePlan === 'MONTHLY'
            ? 'Monthly Rate'
            : s.commissionType === 'FIXED'
            ? '₹50 Fixed'
            : '20%';
        return (
          <div>
            <strong style={{ color: tokens.colors.warningText }}>-₹{s.platformCommission || s.platformFee}</strong>
            <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>({commRuleLabel})</div>
          </div>
        );
      },
    },
    {
      key: 'earning',
      header: 'Provider Share',
      render: (s) => <strong style={{ color: tokens.colors.successText }}>₹{s.providerAmount || s.netEarning}</strong>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (s) => <Badge variant={s.status === 'SETTLED' ? 'success' : 'warning'}>{s.status}</Badge>,
    },
    {
      key: 'action',
      header: 'Action',
      render: (s) =>
        s.status === 'PENDING' ? (
          <Button variant="primary" size="sm" onClick={() => handleOpenPayoutModal(s)}>
            Process Payout
          </Button>
        ) : null,
    },
  ];

  const getCashBadgeVariant = (status?: string): BadgeVariant => {
    if (status === 'VERIFIED' || status === 'PAID') return 'success';
    if (status === 'OVERDUE' || status === 'DISPUTED') return 'danger';
    if (status === 'SUBMITTED') return 'info';
    return 'warning';
  };

  const cashColumns: TableColumn<any>[] = [
    {
      key: 'id',
      header: 'Settlement / Booking',
      render: (s) => (
        <div>
          <strong>#{s.settlementId}</strong>
          <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
            Booking #{s.bookingId?.bookingNumber || 'N/A'}
          </div>
          <div style={{ marginTop: '4px' }}>
            <Badge variant="neutral" hideIcon>CASH</Badge>
          </div>
        </div>
      ),
    },
    {
      key: 'provider',
      header: 'Provider & Vitlojas ID',
      render: (s) => {
        const pUser = typeof s.entityUserId === 'object' ? s.entityUserId : null;
        return (
          <div>
            <div style={{ fontWeight: 700 }}>{pUser?.fullName || 'Provider'}</div>
            <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.primary, fontWeight: 600 }}>
              ID: {pUser?.carePulseId || 'CP-PROV'}
            </div>
            <div style={{ color: tokens.colors.textMuted, fontSize: tokens.fontSize.xs }}>{pUser?.phone || 'N/A'}</div>
          </div>
        );
      },
    },
    {
      key: 'service',
      header: 'Category & Service',
      hideOnMobile: true,
      render: (s) => {
        const catName = s.categoryName || s.bookingId?.serviceCategoryId?.name || s.bookingId?.serviceId?.name || 'Healthcare';
        return (
          <div>
            <div style={{ fontWeight: 600 }}>{s.bookingId?.serviceId?.name || catName}</div>
            <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>{catName}</div>
          </div>
        );
      },
    },
    {
      key: 'collected',
      header: 'Cash Collected',
      render: (s) => (
        <div>
          <div style={{ fontSize: tokens.fontSize.xs }}>
            {new Date(s.cashRecordedAt || s.createdAt).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}
          </div>
          <strong style={{ color: tokens.colors.successText, fontSize: tokens.fontSize.xs }}>
            ₹{s.cashCollectedByProvider || s.grossAmount} Collected
          </strong>
        </div>
      ),
    },
    {
      key: 'deadline',
      header: '24-Hr Deadline',
      hideOnMobile: true,
      render: (s) => {
        if (!s.paymentDeadline) return <span style={{ color: tokens.colors.textMuted, fontSize: tokens.fontSize.xs }}>N/A</span>;
        const isPastDeadline = new Date(s.paymentDeadline).getTime() < Date.now();
        return (
          <div>
            <div style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: isPastDeadline ? tokens.colors.dangerText : tokens.colors.warningText }}>
              {new Date(s.paymentDeadline).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}
            </div>
            <span style={{ fontSize: tokens.fontSize.xs, color: isPastDeadline ? tokens.colors.dangerText : tokens.colors.warningText }}>
              {isPastDeadline ? 'Expired (Overdue)' : 'Active (24h)'}
            </span>
          </div>
        );
      },
    },
    {
      key: 'due',
      header: 'Platform Due',
      render: (s) => (
        <div>
          <strong style={{ color: tokens.colors.warningText }}>₹{s.platformPayableAmount || s.platformFee}</strong>
          <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
            ({s.commissionType === 'FIXED' ? '₹50 Fixed' : '20%'})
          </div>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Settlement Status',
      render: (s) => <Badge variant={getCashBadgeVariant(s.platformSettlementStatus)}>{s.platformSettlementStatus}</Badge>,
    },
    {
      key: 'eligibility',
      header: 'Eligibility',
      hideOnMobile: true,
      render: (s) => {
        const isRestricted = s.isProviderRestricted || s.platformSettlementStatus === 'OVERDUE';
        return <Badge variant={isRestricted ? 'danger' : 'success'}>{isRestricted ? 'RESTRICTED' : 'ELIGIBLE'}</Badge>;
      },
    },
    {
      key: 'txn',
      header: 'TXN Reference',
      hideOnMobile: true,
      render: (s) =>
        s.platformPaymentTxnId ? (
          <div style={{ fontSize: tokens.fontSize.xs }}>
            <strong style={{ color: tokens.colors.successText }}>Ref: {s.platformPaymentTxnId}</strong>
            {s.paidToPlatformAt ? <div style={{ color: tokens.colors.textMuted }}>{new Date(s.paidToPlatformAt).toLocaleDateString('en-IN')}</div> : null}
          </div>
        ) : (
          <span style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>Unpaid</span>
        ),
    },
    {
      key: 'action',
      header: 'Action',
      render: (s) => (
        <Button variant="secondary" size="sm" onClick={() => handleOpenCashVerifyModal(s)}>
          Verify / Status
        </Button>
      ),
    },
  ];

  return (
    <div className="admin-page-container">
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Settlement &amp; Platform Fee Ledger</h1>
          <p className="admin-page-subtitle">Manage partner payouts and cash payment platform dues.</p>
        </div>

        <div role="tablist" aria-label="Settlement ledger views" className="admin-tabs">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'PAYOUTS'}
            onClick={() => setActiveTab('PAYOUTS')}
            className={`admin-tab ${activeTab === 'PAYOUTS' ? 'admin-tab--active' : ''}`}
          >
            <Landmark size={16} strokeWidth={2} aria-hidden="true" />
            Partner Payouts (Online)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'CASH_PAYABLES'}
            onClick={() => setActiveTab('CASH_PAYABLES')}
            className={`admin-tab ${activeTab === 'CASH_PAYABLES' ? 'admin-tab--active' : ''}`}
          >
            <Banknote size={16} strokeWidth={2} aria-hidden="true" />
            Platform Payables (Cash Collections)
          </button>
        </div>
      </div>

      {activeTab === 'PAYOUTS' ? (
        <>
          <div className="kpi-grid">
            <Card padding="md" style={{ borderLeft: `4px solid ${tokens.colors.primary}` }}>
              <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.textMuted }}>TOTAL GROSS VOLUME</span>
              <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, marginTop: tokens.spacing[1] }}>
                ₹{summary?.totalGross || 0}
              </div>
            </Card>
            <Card padding="md" style={{ borderLeft: `4px solid ${tokens.colors.warning}` }}>
              <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.textMuted }}>PLATFORM REVENUE (FEES)</span>
              <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, marginTop: tokens.spacing[1], color: tokens.colors.warning }}>
                ₹{summary?.totalPlatformFees || 0}
              </div>
            </Card>
            <Card padding="md" style={{ borderLeft: `4px solid ${tokens.colors.danger}` }}>
              <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.textMuted }}>PENDING PAYOUTS</span>
              <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, marginTop: tokens.spacing[1], color: tokens.colors.danger }}>
                ₹{summary?.pendingPayable || 0}
              </div>
            </Card>
            <Card padding="md" style={{ borderLeft: `4px solid ${tokens.colors.success}` }}>
              <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.textMuted }}>SETTLED PAYOUTS</span>
              <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, marginTop: tokens.spacing[1], color: tokens.colors.success }}>
                ₹{summary?.settledTotal || 0}
              </div>
            </Card>
          </div>

          <Card>
            <div className="admin-toolbar">
              <div style={{ minWidth: '170px' }}>
                <Select
                  label="Role"
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                  options={[
                    { value: 'ALL', label: 'All Roles' },
                    { value: 'PROVIDER', label: 'PROVIDER' },
                    { value: 'CLINIC', label: 'CLINIC' },
                    { value: 'LAB', label: 'LAB' },
                  ]}
                />
              </div>

              <div style={{ minWidth: '180px' }}>
                <Select
                  label="Settlement Status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  options={[
                    { value: 'ALL', label: 'All Statuses' },
                    { value: 'PENDING', label: 'PENDING' },
                    { value: 'SETTLED', label: 'SETTLED' },
                  ]}
                />
              </div>
            </div>
          </Card>

          {error ? (
            <EmptyState variant="error" title="Unable to load settlements" description={error} actionLabel="Retry" onAction={fetchSettlements} />
          ) : (
            <Table
              caption="Online partner payouts"
              columns={payoutColumns}
              data={settlements}
              rowKey={(s) => s._id}
              loading={loading}
              emptyState={<EmptyState title="No settlement records" description="No settlement records match the selected status." />}
            />
          )}
        </>
      ) : (
        <>
          <div className="kpi-grid">
            <Card padding="md" style={{ borderLeft: `4px solid ${tokens.colors.success}` }}>
              <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.textMuted }}>TOTAL CASH COLLECTED</span>
              <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, marginTop: tokens.spacing[1], color: tokens.colors.success }}>
                ₹{cashSummary?.totalCashCollected || 0}
              </div>
            </Card>
            <Card padding="md" style={{ borderLeft: `4px solid ${tokens.colors.warning}` }}>
              <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.textMuted }}>PLATFORM FEE DUE</span>
              <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, marginTop: tokens.spacing[1], color: tokens.colors.warning }}>
                ₹{cashSummary?.totalPlatformFeeDue || 0}
              </div>
            </Card>
            <Card padding="md" style={{ borderLeft: `4px solid ${tokens.colors.success}` }}>
              <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.textMuted }}>PLATFORM FEE PAID</span>
              <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, marginTop: tokens.spacing[1], color: tokens.colors.successText }}>
                ₹{cashSummary?.totalPlatformFeePaid || 0}
              </div>
            </Card>
            <Card padding="md" style={{ borderLeft: `4px solid ${tokens.colors.primary}` }}>
              <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.textMuted }}>CASH BOOKINGS COUNT</span>
              <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, marginTop: tokens.spacing[1], color: tokens.colors.primary }}>
                {cashSummary?.count || 0}
              </div>
            </Card>
          </div>

          <Card>
            <div className="admin-toolbar">
              <div style={{ minWidth: '210px' }}>
                <Select
                  label="Platform Settlement Status"
                  value={cashStatusFilter}
                  onChange={(e) => setCashStatusFilter(e.target.value)}
                  options={[
                    { value: 'ALL', label: 'All Statuses' },
                    { value: 'DUE', label: 'DUE' },
                    { value: 'OVERDUE', label: 'OVERDUE' },
                    { value: 'SUBMITTED', label: 'SUBMITTED' },
                    { value: 'VERIFIED', label: 'VERIFIED' },
                    { value: 'PAID', label: 'PAID' },
                    { value: 'DISPUTED', label: 'DISPUTED' },
                  ]}
                />
              </div>
            </div>
          </Card>

          {error ? (
            <EmptyState variant="error" title="Unable to load cash payables" description={error} actionLabel="Retry" onAction={fetchCashPayables} />
          ) : (
            <Table
              caption="Cash collection platform payables"
              columns={cashColumns}
              data={cashSettlements}
              rowKey={(s) => s._id}
              loading={loading}
              emptyState={<EmptyState title="No cash platform payables" description="No cash payables match the selected status." />}
            />
          )}
        </>
      )}

      <Modal
        open={Boolean(payoutTarget)}
        onClose={() => {
          if (!submittingAction) setPayoutTarget(null);
        }}
        title="Process Partner Payout"
        description={payoutTarget ? `Settlement #${payoutTarget.settlementId}` : undefined}
        size="sm"
        initialFocusRef={payoutRefInput}
      >
        <form onSubmit={handleConfirmPayout} noValidate style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}>
          <Input
            ref={payoutRefInput}
            label="Bank Payout / Transaction Reference ID"
            required
            value={payoutRef}
            onChange={(e) => {
              setPayoutRef(e.target.value);
              if (payoutRefError && e.target.value.trim()) setPayoutRefError('');
            }}
            error={payoutRefError}
            placeholder="TXN-SETTLE-..."
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: tokens.spacing[3] }}>
            <Button type="button" variant="secondary" disabled={submittingAction} onClick={() => setPayoutTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={submittingAction} loadingText="Processing...">
              Confirm Payout
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(cashTarget)}
        onClose={() => {
          if (!submittingAction) setCashTarget(null);
        }}
        title="Update Cash Settlement Status"
        description={cashTarget ? `Settlement #${cashTarget.settlementId}` : undefined}
        size="sm"
        initialFocusRef={cashTxnInput}
      >
        <form onSubmit={handleConfirmCashVerify} noValidate style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}>
          <Select
            label="New Platform Payable Status"
            required
            value={cashNextStatus}
            onChange={(e) => setCashNextStatus(e.target.value)}
            options={[
              { value: 'PAID', label: 'PAID' },
              { value: 'VERIFIED', label: 'VERIFIED' },
              { value: 'DUE', label: 'DUE' },
              { value: 'DISPUTED', label: 'DISPUTED' },
            ]}
          />
          <Input
            ref={cashTxnInput}
            label="Bank / Payment Transaction ID (Optional)"
            value={cashTxnRef}
            onChange={(e) => setCashTxnRef(e.target.value)}
            placeholder="VERIFY-ADMIN-..."
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: tokens.spacing[3] }}>
            <Button type="button" variant="secondary" disabled={submittingAction} onClick={() => setCashTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={submittingAction} loadingText="Updating...">
              Save Status
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
