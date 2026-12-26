import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Calendar, MessageSquare, Star } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { tokens } from '../theme/tokens';
import {
  Badge,
  Card,
  EmptyState,
  SkeletonCard,
} from '../components/ui';

export const MyRatingsPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const isProvider = String(user?.role || '').toUpperCase() === 'PROVIDER';

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [averageRating, setAverageRating] = useState<number | null>(null);
  const [totalReviews, setTotalReviews] = useState<number>(0);
  const [reviews, setReviews] = useState<any[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await api.get('/reviews/my-reviews');
      if (res.data?.success) {
        const count = Number(res.data.totalReviews ?? (res.data.reviews?.length || 0));
        setTotalReviews(count);
        setAverageRating(
          res.data.averageRating !== undefined && res.data.averageRating !== null
            ? Number(res.data.averageRating)
            : null
        );
        setReviews(Array.isArray(res.data.reviews) ? res.data.reviews : []);
      } else {
        setErrorMsg('Unable to load ratings and reviews.');
      }
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || 'Unable to load ratings. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const hasScore = totalReviews > 0 && averageRating !== null && !Number.isNaN(averageRating);

  return (
    <div className="vit-page vit-page--narrow">
      <div
        className="vit-page-header"
        style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[3] }}
      >
        <button
          type="button"
          className="ui-icon-btn"
          aria-label="Back to menu"
          onClick={() => navigate(isProvider ? '/provider/menu' : '/customer/menu')}
        >
          <ArrowLeft size={18} aria-hidden="true" />
        </button>
        <div>
          <h1 className="vit-h1">My ratings and reviews</h1>
          <p className="vit-subtitle">
            {isProvider
              ? 'Patient ratings and feedback received for your home visits'
              : 'Ratings and reviews you submitted for completed visits'}
          </p>
        </div>
      </div>

      {/* Summary Card */}
      <Card
        padding="md"
        style={{
          marginBottom: tokens.spacing[6],
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: tokens.spacing[4],
        }}
      >
        <div>
          <div className="vit-eyebrow">
            {isProvider ? 'Specialist average score' : 'Average rating submitted'}
          </div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: tokens.spacing[2],
              marginTop: tokens.spacing[1],
            }}
          >
            <span
              style={{
                fontSize: tokens.fontSize['2xl'],
                fontWeight: 700,
                color: tokens.colors.text,
              }}
            >
              {loading ? '...' : hasScore ? Number(averageRating).toFixed(1) : '—'}
            </span>
            <Star
              size={22}
              color={hasScore ? tokens.colors.warning : tokens.colors.borderStrong}
              fill={hasScore ? tokens.colors.warning : 'none'}
              aria-hidden="true"
            />
          </div>
        </div>

        <div style={{ textAlign: 'right' }}>
          <div
            style={{
              fontSize: tokens.fontSize.xl,
              fontWeight: 700,
              color: tokens.colors.primary,
            }}
          >
            {loading ? '...' : totalReviews}
          </div>
          <div
            style={{
              fontSize: tokens.fontSize.xs,
              color: tokens.colors.textMuted,
              fontWeight: 600,
            }}
          >
            {totalReviews === 1 ? 'Verified review' : 'Verified reviews'}
          </div>
        </div>
      </Card>

      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[3] }}>
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
        </div>
      ) : errorMsg ? (
        <EmptyState
          variant="error"
          title="Could not load reviews"
          description={errorMsg}
          actionLabel="Try again"
          onAction={load}
        />
      ) : reviews.length === 0 ? (
        <EmptyState
          variant="empty"
          icon={<MessageSquare size={28} aria-hidden="true" />}
          title="No reviews yet"
          description={
            isProvider
              ? 'Complete home healthcare sessions to receive verified patient ratings and feedback.'
              : 'After completing a visit, you can rate your specialist from your booking history.'
          }
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[3] }}>
          {reviews.map((r) => (
            <Card key={r._id} padding="md">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: tokens.spacing[3],
                  marginBottom: tokens.spacing[2],
                  flexWrap: 'wrap',
                }}
              >
                <div
                  style={{
                    fontWeight: 700,
                    fontSize: tokens.fontSize.base,
                    color: tokens.colors.text,
                  }}
                >
                  {isProvider
                    ? r.customerName || 'Verified Patient'
                    : r.bookingId?.bookingNumber || 'Completed Visit'}
                </div>
                <Badge
                  variant="warning"
                  hideIcon
                  icon={<Star size={13} fill={tokens.colors.warning} color={tokens.colors.warning} aria-hidden="true" />}
                >
                  {r.rating}.0 / 5
                </Badge>
              </div>

              {r.comment && (
                <p
                  style={{
                    fontSize: tokens.fontSize.sm,
                    color: tokens.colors.textSecondary,
                    lineHeight: 1.55,
                    margin: `0 0 ${tokens.spacing[2]}`,
                  }}
                >
                  {r.comment}
                </p>
              )}

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: tokens.spacing[1],
                  fontSize: tokens.fontSize.xs,
                  color: tokens.colors.textSubtle,
                }}
              >
                <Calendar size={13} aria-hidden="true" />
                <span>
                  {new Date(r.createdAt).toLocaleDateString('en-IN', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  })}
                </span>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};

export default MyRatingsPage;
