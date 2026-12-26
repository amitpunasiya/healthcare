import React, { useEffect, useState } from 'react';
import adminApi from '../api/adminClient';
import { CreditCard, Search } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Input,
  Select,
  Table,
  TableColumn,
  useToast,
} from '../components/ui';
import type { BadgeVariant } from '../components/ui';
import { tokens } from '../theme/tokens';

export const AdminPaymentLedgerPage: React.FC = () => {
  const toast = useToast();
  const [payments, setPayments] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmPaidBookingId, setConfirmPaidBookingId] = useState<string | null>(null);
  const [markingPaid, setMarkingPaid] = useState(false);

  const fetchPayments = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.get('/payments');
      if (res.data.success) {
        setPayments(res.data.payments || []);
      }
    } catch (err: any) {
      console.error('Failed to load payment ledger', err);
      setError(err.response?.data?.message || 'Failed to load payment ledger.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPayments();
  }, []);

  const handleConfirmMarkPaid = async () => {
    if (!confirmPaidBookingId) return;
    setMarkingPaid(true);
    try {
      const res = await adminApi.patch(`/payments/manual/${confirmPaidBookingId}`, {
        paymentStatus: 'PAID',
        notes: 'Marked PAID by Admin offline desk',
      });
      if (res.data.success) {
        toast.success('Manual payment marked as PAID.');
        setConfirmPaidBookingId(null);
        fetchPayments();
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to update payment status.');
    } finally {
      setMarkingPaid(false);
    }
  };

  const filteredPayments = payments.filter((p) => {
    if (sourceFilter !== 'ALL' && p.paymentSource !== sourceFilter) return false;
    if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchOrder = p.gatewayOrderId?.toLowerCase().includes(q);
      const matchPayment = p.gatewayPaymentId?.toLowerCase().includes(q);
      const matchBooking = (typeof p.bookingId === 'object' ? p.bookingId.bookingNumber : '').toLowerCase().includes(q);
      if (!matchOrder && !matchPayment && !matchBooking) return false;
    }
    return true;
  });

  const getStatusVariant = (status: string): BadgeVariant => {
    if (status === 'PAID') return 'success';
    if (status === 'FAILED') return 'danger';
    if (status === 'REFUNDED') return 'info';
    return 'warning';
  };

  const columns: TableColumn<any>[] = [
    {
      key: 'booking',
      header: 'Booking #',
      render: (p) => <strong>#{typeof p.bookingId === 'object' ? p.bookingId.bookingNumber : 'N/A'}</strong>,
    },
    {
      key: 'source',
      header: 'Source',
      render: (p) => (
        <Badge variant={p.paymentSource === 'MANUAL' ? 'neutral' : 'info'}>{p.paymentSource}</Badge>
      ),
    },
    { key: 'method', header: 'Method', render: (p) => p.paymentMethod },
    {
      key: 'gateway',
      header: 'Gateway Payment ID',
      hideOnMobile: true,
      render: (p) => (
        <span style={{ fontFamily: 'monospace', fontSize: tokens.fontSize.xs }}>{p.gatewayPaymentId || 'N/A'}</span>
      ),
    },
    { key: 'amount', header: 'Amount', render: (p) => <strong>₹{p.amount}</strong> },
    {
      key: 'status',
      header: 'Status',
      render: (p) => <Badge variant={getStatusVariant(p.status)}>{p.status}</Badge>,
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (p) =>
        p.paymentSource === 'MANUAL' && p.status === 'PENDING' ? (
          <Button
            variant="primary"
            size="sm"
            onClick={() => setConfirmPaidBookingId(typeof p.bookingId === 'object' ? p.bookingId._id : p.bookingId)}
          >
            Mark Paid
          </Button>
        ) : null,
    },
  ];

  return (
    <div className="admin-page-container">
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Master Payment Ledger</h1>
          <p className="admin-page-subtitle">Audit ledger of online gateway and offline manual payments.</p>
        </div>
      </div>

      <Card>
        <div className="admin-toolbar">
          <div style={{ flex: 1, minWidth: '220px' }}>
            <Input
              label="Search payments"
              type="text"
              placeholder="Order ID, Payment ID, or Booking #"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              leftAdornment={<Search size={18} strokeWidth={2} aria-hidden="true" />}
            />
          </div>

          <div style={{ minWidth: '150px' }}>
            <Select
              label="Source"
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              options={[
                { value: 'ALL', label: 'All Sources' },
                { value: 'ONLINE', label: 'ONLINE' },
                { value: 'MANUAL', label: 'MANUAL' },
              ]}
            />
          </div>

          <div style={{ minWidth: '160px' }}>
            <Select
              label="Status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              options={[
                { value: 'ALL', label: 'All Statuses' },
                { value: 'PAID', label: 'PAID' },
                { value: 'PENDING', label: 'PENDING' },
                { value: 'FAILED', label: 'FAILED' },
                { value: 'REFUNDED', label: 'REFUNDED' },
              ]}
            />
          </div>
        </div>
      </Card>

      {error ? (
        <EmptyState
          variant="error"
          title="Unable to load payments"
          description={error}
          actionLabel="Retry"
          onAction={fetchPayments}
        />
      ) : (
        <Table
          caption="Master payment ledger"
          columns={columns}
          data={filteredPayments}
          rowKey={(p) => p._id}
          loading={loading}
          emptyState={
            <EmptyState
              icon={<CreditCard size={24} strokeWidth={2} />}
              title="No payments found"
              description="No payment records match your search and filter criteria."
            />
          }
        />
      )}

      <ConfirmDialog
        open={Boolean(confirmPaidBookingId)}
        onClose={() => setConfirmPaidBookingId(null)}
        onConfirm={handleConfirmMarkPaid}
        loading={markingPaid}
        confirmVariant="primary"
        confirmLabel="Mark as Paid"
        title="Mark manual booking as PAID?"
        message="This records an offline payment as collected and updates the booking settlement status."
      />
    </div>
  );
};
