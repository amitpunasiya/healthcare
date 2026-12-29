import React, { useCallback, useEffect, useState, useMemo } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { getProviderPhotoUrl } from '../utils/photoUtils';
import { Booking } from '../types';
import { StatusBadge } from '../components/StatusBadge';
import { Badge, Button, Card, EmptyState, Input, SkeletonCard } from '../components/ui';
import { colors, fontSize, radius, spacing } from '../theme/tokens';
import {
  Calendar,
  Clock,
  Search,
  Repeat,
  ArrowRight,
  User,
  X,
} from 'lucide-react';

const HISTORICAL_STATUSES = ['COMPLETED', 'PAID', 'CANCELLED', 'REJECTED', 'NO_PROVIDER_FOUND'];

export const CustomerBookingHistoryPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const fetchHistory = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await api.get('/bookings');
      if (res.data?.success) {
        const rawList: Booking[] = res.data.bookings || [];
        const past = rawList.filter((b) => {
          if (b.paymentStatus === 'PAID') return true;
          return HISTORICAL_STATUSES.includes(b.status);
        });
        setBookings(past);
      }
    } catch (err: any) {
      console.error('Failed to load booking history:', err);
      setErrorMsg(err.response?.data?.message || 'Unable to load booking history.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user) {
      navigate('/auth/login?redirect=/customer/bookings/history');
      return;
    }
    void fetchHistory();
  }, [user, navigate, fetchHistory]);

  const filteredBookings = useMemo(() => {
    return bookings.filter((b) => {
      if (statusFilter === 'COMPLETED') {
        if (b.status !== 'COMPLETED' && b.status !== 'PAID') return false;
      } else if (statusFilter === 'CANCELLED') {
        if (b.status !== 'CANCELLED') return false;
      } else if (statusFilter === 'REJECTED') {
        if (b.status !== 'REJECTED' && b.status !== 'NO_PROVIDER_FOUND') return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const serviceName = ((b.serviceId as any)?.name || '').toLowerCase();
        const bookingNum = (b.bookingNumber || '').toLowerCase();
        const providerName = ((b.assignedProvider as any)?.fullName || (b.providerId as any)?.fullName || '').toLowerCase();
        const catName = ((b.serviceCategoryId as any)?.name || '').toLowerCase();

        return (
          serviceName.includes(q) ||
          bookingNum.includes(q) ||
          providerName.includes(q) ||
          catName.includes(q)
        );
      }

      return true;
    });
  }, [bookings, statusFilter, searchQuery]);

  const handleBookAgain = (b: Booking) => {
    const srvId = typeof b.serviceId === 'object' ? (b.serviceId as any)?._id : b.serviceId;
    const provId = typeof b.providerId === 'object' ? (b.providerId as any)?._id : b.providerId;
    navigate(`/book/${srvId}`, {
      state: {
        rebookedFromBookingId: b._id,
        preferredProviderId: provId,
        bookingFor: b.bookingFor,
        patientType: b.patientType,
        preferredProviderGender: b.preferredProviderGender,
      },
    });
  };

  if (loading) {
    return (
      <div className="vit-page vit-page--narrow" style={{ maxWidth: '840px' }}>
        <SkeletonCard lines={3} />
        <div style={{ marginTop: spacing[4] }}>
          <SkeletonCard lines={3} />
        </div>
      </div>
    );
  }

  return (
    <div className="vit-page vit-page--narrow" style={{ maxWidth: '840px' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: spacing[6],
          flexWrap: 'wrap',
          gap: spacing[3],
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2], flexWrap: 'wrap' }}>
            <h1 className="vit-h1" style={{ fontSize: fontSize.xl, margin: 0 }}>
              Booking History
            </h1>
            <Badge variant="neutral">{bookings.length} Records</Badge>
          </div>
          <p style={{ color: colors.textMuted, fontSize: fontSize.sm, margin: `${spacing[1]} 0 0 0` }}>
            View completed sessions, invoices, rebook specialists, and track refunds
          </p>
        </div>

        <Link to="/customer/bookings/current" className="ui-btn ui-btn--secondary ui-btn--sm" style={{ textDecoration: 'none' }}>
          View Current Bookings
        </Link>
      </div>

      {/* Search and Filters */}
      <div className="vit-filter-bar">
        <div style={{ display: 'flex', gap: spacing[3], flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div style={{ flex: 1, minWidth: '220px' }}>
            <Input
              label="Search bookings"
              type="search"
              placeholder="Service, specialist, or booking ID..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              leftAdornment={<Search size={18} strokeWidth={2} aria-hidden="true" />}
              rightAdornment={
                searchQuery ? (
                  <button
                    type="button"
                    className="ui-icon-btn"
                    aria-label="Clear search"
                    onClick={() => setSearchQuery('')}
                  >
                    <X size={16} strokeWidth={2} aria-hidden="true" />
                  </button>
                ) : null
              }
            />
          </div>

          <div className="vit-pill-row" role="group" aria-label="Filter past bookings">
            {[
              { id: 'ALL', label: 'All Past' },
              { id: 'COMPLETED', label: 'Completed / Paid' },
              { id: 'CANCELLED', label: 'Cancelled' },
              { id: 'REJECTED', label: 'Rejected' },
            ].map((pill) => (
              <Button
                key={pill.id}
                size="sm"
                variant={statusFilter === pill.id ? 'primary' : 'secondary'}
                aria-pressed={statusFilter === pill.id}
                onClick={() => setStatusFilter(pill.id)}
              >
                {pill.label}
              </Button>
            ))}
          </div>
        </div>
      </div>

      {errorMsg ? (
        <EmptyState
          variant="error"
          title="Could not load booking history"
          description={errorMsg}
          actionLabel="Retry"
          onAction={() => void fetchHistory()}
        />
      ) : filteredBookings.length === 0 ? (
        <EmptyState
          variant="empty"
          title="No historical records found"
          description={
            searchQuery || statusFilter !== 'ALL'
              ? 'No bookings match your search and status filter criteria.'
              : 'You have not completed any bookings yet.'
          }
          actionLabel={searchQuery || statusFilter !== 'ALL' ? 'Reset Filters' : 'Book a Visit'}
          onAction={
            searchQuery || statusFilter !== 'ALL'
              ? () => {
                  setSearchQuery('');
                  setStatusFilter('ALL');
                }
              : () => navigate('/book')
          }
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[4] }}>
          {filteredBookings.map((b) => (
            <HistoryBookingCard key={b._id} booking={b} onBookAgain={() => handleBookAgain(b)} />
          ))}
        </div>
      )}
    </div>
  );
};

const HistoryBookingCard: React.FC<{
  booking: Booking;
  onBookAgain: () => void;
}> = ({ booking: b, onBookAgain }) => {
  const [photoFailed, setPhotoFailed] = useState(false);

  const providerObj: any = b.assignedProvider || b.providerId;
  const providerName = providerObj?.fullName || (b as any).providerContact?.name;
  const providerPhoto = getProviderPhotoUrl(providerObj?.photo || (b as any).providerContact?.photo);
  const serviceName = (b.serviceId as any)?.name || 'Healthcare Service';
  const categoryName = (b.serviceCategoryId as any)?.name || 'Care Service';

  const isPaid = b.paymentStatus === 'PAID' || b.status === 'PAID';
  const isCancelled = b.status === 'CANCELLED';

  return (
    <Card padding="md">
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: spacing[2],
          flexWrap: 'wrap',
          marginBottom: spacing[2],
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2], flexWrap: 'wrap' }}>
          <span style={{ fontSize: fontSize.xs, fontWeight: 700, color: colors.primary }}>#{b.bookingNumber}</span>
          <Badge variant="neutral">{categoryName}</Badge>
          {b.bookingPlan && b.bookingPlan !== 'SINGLE' ? <Badge variant="info">{b.bookingPlan}</Badge> : null}
        </div>
        <StatusBadge status={b.status} />
      </div>

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: spacing[2],
          flexWrap: 'wrap',
          gap: spacing[2],
        }}
      >
        <h2 style={{ fontSize: fontSize.base, fontWeight: 800, color: colors.text, margin: 0 }}>{serviceName}</h2>

        {providerName ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2] }}>
            {providerPhoto && !photoFailed ? (
              <img
                src={providerPhoto}
                alt={providerName}
                onError={() => setPhotoFailed(true)}
                style={{ width: '26px', height: '26px', borderRadius: radius.full, objectFit: 'cover' }}
              />
            ) : (
              <div
                style={{
                  width: '26px',
                  height: '26px',
                  borderRadius: radius.full,
                  backgroundColor: colors.surfaceSubtle,
                  color: colors.textSecondary,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <User size={14} strokeWidth={2} aria-hidden="true" />
              </div>
            )}
            <span style={{ fontSize: fontSize.xs, fontWeight: 700, color: colors.textSecondary }}>{providerName}</span>
          </div>
        ) : null}
      </div>

      <div style={{ display: 'flex', gap: spacing[4], fontSize: fontSize.xs, color: colors.textMuted, marginBottom: spacing[3], flexWrap: 'wrap' }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: spacing[1] }}>
          <Calendar size={13} strokeWidth={2} color={colors.primary} aria-hidden="true" /> {b.bookingDate}
        </span>
        {b.timeSlot?.startTime ? (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: spacing[1] }}>
            <Clock size={13} strokeWidth={2} color={colors.primary} aria-hidden="true" /> {b.timeSlot.startTime} - {b.timeSlot.endTime}
          </span>
        ) : null}
        {isCancelled && b.cancellationReason ? (
          <span style={{ color: colors.dangerText }}>Reason: {b.cancellationReason}</span>
        ) : null}
      </div>

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          borderTop: `1px solid ${colors.border}`,
          paddingTop: spacing[3],
          flexWrap: 'wrap',
          gap: spacing[3],
        }}
      >
        <div>
          <span style={{ fontSize: fontSize.xs, color: colors.textMuted, fontWeight: 700, display: 'block' }}>
            AMOUNT
          </span>
          <span style={{ fontSize: fontSize.lg, fontWeight: 800, color: isPaid ? colors.successText : colors.text }}>
            ₹{b.pricing?.totalAmount || 450}
          </span>
          <span
            style={{
              fontSize: fontSize.xs,
              marginLeft: spacing[2],
              color: isPaid ? colors.successText : colors.textMuted,
              fontWeight: 700,
            }}
          >
            {isPaid ? 'PAID' : b.paymentStatus || 'UNPAID'}
          </span>
        </div>

        <div style={{ display: 'flex', gap: spacing[2] }}>
          <Button variant="primary" size="sm" leftIcon={<Repeat size={14} strokeWidth={2} />} onClick={onBookAgain}>
            Book Again
          </Button>
          <Link to={`/bookings/${b._id}`} className="ui-btn ui-btn--secondary ui-btn--sm" style={{ textDecoration: 'none' }}>
            <span>Details</span>
            <ArrowRight size={14} strokeWidth={2} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </Card>
  );
};

export default CustomerBookingHistoryPage;
