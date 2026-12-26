import React, { useEffect, useRef, useState } from 'react';
import adminApi from '../api/adminClient';
import { RotateCcw } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Select,
  Table,
  TableColumn,
  focusFirstInvalidField,
  useToast,
} from '../components/ui';
import { tokens } from '../theme/tokens';

export const AdminRefundManagementPage: React.FC = () => {
  const toast = useToast();
  const formRef = useRef<HTMLFormElement>(null);

  const [refunds, setRefunds] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedPaymentId, setSelectedPaymentId] = useState('');
  const [refundAmount, setRefundAmount] = useState<string>('');
  const [refundReason, setRefundReason] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const fetchRefunds = async () => {
    setLoading(true);
    setError(null);
    try {
      const [rRes, pRes] = await Promise.all([
        adminApi.get('/refunds'),
        adminApi.get('/payments'),
      ]);
      if (rRes.data.success) setRefunds(rRes.data.refunds || []);
      if (pRes.data.success) {
        setPayments((pRes.data.payments || []).filter((p: any) => p.status === 'PAID'));
      }
    } catch (err: any) {
      console.error('Failed to load refunds data', err);
      setError(err.response?.data?.message || 'Failed to load refund records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRefunds();
  }, []);

  const validateField = (field: string, value: string) => {
    if (field === 'selectedPaymentId' && !value.trim()) {
      return 'Select a paid transaction to refund.';
    }
    if (field === 'refundAmount') {
      const num = Number(value);
      if (!value || !Number.isFinite(num) || num <= 0) {
        return 'Enter a refund amount greater than ₹0.';
      }
    }
    if (field === 'refundReason' && !value.trim()) {
      return 'Enter a reason for this refund.';
    }
    return '';
  };

  const handleInitiateRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {
      selectedPaymentId: validateField('selectedPaymentId', selectedPaymentId),
      refundAmount: validateField('refundAmount', refundAmount),
      refundReason: validateField('refundReason', refundReason),
    };
    setErrors(nextErrors);

    if (Object.values(nextErrors).some(Boolean)) {
      window.setTimeout(() => {
        focusFirstInvalidField(formRef.current, ['selectedPaymentId', 'refundAmount', 'refundReason']);
      }, 0);
      return;
    }

    setSubmitting(true);
    try {
      const amt = Number(refundAmount);
      const res = await adminApi.post('/refunds/initiate', {
        paymentId: selectedPaymentId,
        amount: amt,
        reason: refundReason.trim(),
      });

      if (res.data.success) {
        toast.success(`Refund of ₹${amt} processed successfully.`);
        setSelectedPaymentId('');
        setRefundReason('');
        setRefundAmount('');
        setErrors({});
        fetchRefunds();
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Refund processing failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetryRefund = async (refundId: string) => {
    try {
      const res = await adminApi.post(`/refunds/${refundId}/retry`);
      if (res.data.success) {
        toast.success('Refund retry initiated.');
        fetchRefunds();
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Retry failed.');
    }
  };

  const columns: TableColumn<any>[] = [
    { key: 'refundId', header: 'Refund #', render: (r) => <strong>#{r.refundId}</strong> },
    {
      key: 'bookingId',
      header: 'Booking #',
      render: (r) => `#${typeof r.bookingId === 'object' ? r.bookingId.bookingNumber : 'N/A'}`,
    },
    {
      key: 'amount',
      header: 'Amount',
      render: (r) => <strong style={{ color: tokens.colors.dangerText }}>₹{r.amount}</strong>,
    },
    { key: 'by', header: 'Initiated By', hideOnMobile: true, render: (r) => r.initiatedBy },
    { key: 'reason', header: 'Reason', render: (r) => r.reason },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <Badge variant={r.status === 'PROCESSED' ? 'success' : r.status === 'FAILED' ? 'danger' : 'warning'}>
          {r.status}
        </Badge>
      ),
    },
    {
      key: 'action',
      header: 'Action',
      render: (r) =>
        r.status === 'FAILED' ? (
          <Button variant="primary" size="sm" onClick={() => handleRetryRefund(r._id)}>
            Retry
          </Button>
        ) : null,
    },
  ];

  return (
    <div className="admin-page-container">
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Admin Refund Console</h1>
          <p className="admin-page-subtitle">
            Initiate authorized customer refunds, review refund logs, and retry failed transactions.
          </p>
        </div>
      </div>

      <Card padding="lg">
        <h2
          style={{
            fontSize: tokens.fontSize.base,
            fontWeight: 700,
            marginBottom: tokens.spacing[4],
            paddingBottom: tokens.spacing[2],
            borderBottom: `1px solid ${tokens.colors.border}`,
          }}
        >
          Initiate Authorized Refund
        </h2>

        <form
          ref={formRef}
          onSubmit={handleInitiateRefund}
          noValidate
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: tokens.spacing[4],
            alignItems: 'end',
          }}
        >
          <Select
            name="selectedPaymentId"
            label="Paid Transaction"
            required
            placeholder="Choose a paid transaction"
            value={selectedPaymentId}
            onChange={(e) => {
              const val = e.target.value;
              setSelectedPaymentId(val);
              const found = payments.find((p) => p._id === val);
              if (found) setRefundAmount(String(found.amount));
              setErrors((prev) => ({ ...prev, selectedPaymentId: validateField('selectedPaymentId', val) }));
            }}
            onBlur={() =>
              setErrors((prev) => ({ ...prev, selectedPaymentId: validateField('selectedPaymentId', selectedPaymentId) }))
            }
            error={errors.selectedPaymentId}
            options={payments.map((p) => ({
              value: p._id,
              label: `#${typeof p.bookingId === 'object' ? p.bookingId.bookingNumber : p.bookingId} — ₹${p.amount} (${p.paymentSource})`,
            }))}
          />

          <Input
            name="refundAmount"
            label="Refund Amount (₹)"
            type="number"
            min={1}
            required
            value={refundAmount}
            onChange={(e) => {
              setRefundAmount(e.target.value);
              if (errors.refundAmount) {
                setErrors((prev) => ({ ...prev, refundAmount: validateField('refundAmount', e.target.value) }));
              }
            }}
            onBlur={() => setErrors((prev) => ({ ...prev, refundAmount: validateField('refundAmount', refundAmount) }))}
            error={errors.refundAmount}
            placeholder="0"
          />

          <Input
            name="refundReason"
            label="Reason for Refund"
            type="text"
            required
            value={refundReason}
            onChange={(e) => {
              setRefundReason(e.target.value);
              if (errors.refundReason) {
                setErrors((prev) => ({ ...prev, refundReason: validateField('refundReason', e.target.value) }));
              }
            }}
            onBlur={() => setErrors((prev) => ({ ...prev, refundReason: validateField('refundReason', refundReason) }))}
            error={errors.refundReason}
            placeholder="e.g., Patient medical cancellation"
          />

          <Button
            type="submit"
            variant="primary"
            size="md"
            loading={submitting}
            loadingText="Processing..."
          >
            Issue Refund
          </Button>
        </form>
      </Card>

      <div>
        <h2 style={{ fontSize: tokens.fontSize.lg, fontWeight: 700, marginBottom: tokens.spacing[3] }}>
          Master Refund Audit Log
        </h2>

        {error ? (
          <EmptyState
            variant="error"
            title="Unable to load refunds"
            description={error}
            actionLabel="Retry"
            onAction={fetchRefunds}
          />
        ) : (
          <Table
            caption="Refund audit log"
            columns={columns}
            data={refunds}
            rowKey={(r) => r._id}
            loading={loading}
            emptyState={
              <EmptyState
                icon={<RotateCcw size={24} strokeWidth={2} />}
                title="No refund records found"
                description="Processed or failed refunds will appear here."
              />
            }
          />
        )}
      </div>
    </div>
  );
};
