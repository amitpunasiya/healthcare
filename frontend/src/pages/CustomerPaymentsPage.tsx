import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { PaymentRecord } from '../types';
import { StatusBadge } from '../components/StatusBadge';
import { Badge, Button, Card, EmptyState, SkeletonCard } from '../components/ui';
import { colors, fontSize, spacing } from '../theme/tokens';
import { ArrowLeft } from 'lucide-react';

const PAYMENT_FILTERS = ['ALL', 'PAID', 'PENDING', 'REFUNDED', 'PARTIALLY_REFUNDED', 'FAILED'];

export const CustomerPaymentsPage: React.FC = () => {
  const { user } = useAuth();
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [selectedFilter, setSelectedFilter] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const navigate = useNavigate();

  const fetchPayments = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await api.get('/payments');
      if (res.data.success) {
        setPayments(res.data.payments || []);
      }
    } catch (err: any) {
      console.error('Failed to load payments history', err);
      setErrorMsg(err.response?.data?.message || 'Unable to load payment transactions.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user) {
      navigate('/auth/login?redirect=/payments');
      return;
    }
    void fetchPayments();
  }, [user, navigate, fetchPayments]);

  const filteredPayments = payments.filter((p) => {
    if (selectedFilter === 'ALL') return true;
    return p.status === selectedFilter;
  });

  return (
    <div className="vit-page vit-page--narrow">
      <div style={{ marginBottom: spacing[4] }}>
        <Button variant="ghost" size="sm" leftIcon={<ArrowLeft size={16} strokeWidth={2} />} onClick={() => navigate(-1)}>
          Back
        </Button>
      </div>

      <div className="vit-page-header">
        <h1 className="vit-h1">My Payment &amp; Refund Ledger</h1>
        <p className="vit-subtitle">Complete audit history of your online and direct payment transactions</p>
      </div>

      {/* Filter Tabs */}
      <div className="vit-pill-row" style={{ marginBottom: spacing[6] }} role="group" aria-label="Filter payments">
        {PAYMENT_FILTERS.map((st) => (
          <Button
            key={st}
            size="sm"
            variant={selectedFilter === st ? 'primary' : 'secondary'}
            aria-pressed={selectedFilter === st}
            onClick={() => setSelectedFilter(st)}
          >
            {st.replace('_', ' ')}
          </Button>
        ))}
      </div>

      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[3] }}>
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
        </div>
      ) : errorMsg ? (
        <EmptyState
          variant="error"
          title="Could not load payment history"
          description={errorMsg}
          actionLabel="Retry"
          onAction={() => void fetchPayments()}
        />
      ) : filteredPayments.length === 0 ? (
        <EmptyState
          variant="empty"
          title="No payment transactions found"
          description="No transactions match the selected filter."
          actionLabel={selectedFilter !== 'ALL' ? 'Show All Payments' : undefined}
          onAction={selectedFilter !== 'ALL' ? () => setSelectedFilter('ALL') : undefined}
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[4] }}>
          {filteredPayments.map((p) => (
            <Card key={p._id} padding="md">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: spacing[3],
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2], flexWrap: 'wrap', marginBottom: spacing[1] }}>
                    <span style={{ fontWeight: 800, fontSize: fontSize.lg, color: colors.text }}>₹{p.amount}</span>
                    <StatusBadge status={p.status} />
                    <Badge variant="neutral">{p.paymentSource}</Badge>
                  </div>

                  <div style={{ fontSize: fontSize.sm, color: colors.text, fontWeight: 600 }}>
                    Booking: #{typeof p.bookingId === 'object' ? p.bookingId.bookingNumber : 'N/A'}
                  </div>

                  <div style={{ fontSize: fontSize.xs, color: colors.textMuted, marginTop: '2px' }}>
                    Method: {p.paymentMethod} • Date: {new Date(p.createdAt).toLocaleDateString()}
                    {p.gatewayPaymentId ? ` • Gateway ID: ${p.gatewayPaymentId}` : ''}
                  </div>
                </div>

                {typeof p.bookingId === 'object' && p.bookingId?._id ? (
                  <Link
                    to={`/bookings/${p.bookingId._id}`}
                    className="ui-btn ui-btn--secondary ui-btn--sm"
                    style={{ textDecoration: 'none' }}
                  >
                    View Booking Receipt
                  </Link>
                ) : null}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};
