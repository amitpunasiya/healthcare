import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Star, MessageSquare, Calendar } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';

export const MyRatingsPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const isProvider = String(user?.role || '').toUpperCase() === 'PROVIDER';

  const [loading, setLoading] = useState(true);
  const [averageRating, setAverageRating] = useState<number>(isProvider ? 5.0 : 0);
  const [totalReviews, setTotalReviews] = useState<number>(0);
  const [reviews, setReviews] = useState<any[]>([]);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await api.get('/reviews/my-reviews');
        if (res.data?.success) {
          setAverageRating(res.data.averageRating ?? (isProvider ? 5.0 : 0));
          setTotalReviews(res.data.totalReviews ?? 0);
          setReviews(res.data.reviews || []);
        }
      } catch (err) {
        console.error('Failed to fetch ratings:', err);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [isProvider]);

  return (
    <div style={{ backgroundColor: '#f8fafc', minHeight: 'calc(100vh - 64px)', padding: '1.5rem 1rem 5rem' }}>
      <div style={{ maxWidth: '680px', margin: '0 auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.25rem' }}>
          <button
            type="button"
            onClick={() => navigate(isProvider ? '/provider/menu' : '/customer/menu')}
            style={{
              width: '38px',
              height: '38px',
              borderRadius: '50%',
              backgroundColor: '#ffffff',
              border: '1px solid #e2e8f0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <ArrowLeft size={18} />
          </button>
          <div>
            <h1 style={{ fontSize: '1.3rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>
              My Ratings & Reviews
            </h1>
            <p style={{ fontSize: '0.8rem', color: '#64748b', margin: 0 }}>
              {isProvider ? 'Patient ratings and feedback received for your home visits' : 'Ratings and reviews you submitted for completed visits'}
            </p>
          </div>
        </div>

        {/* Hero Summary Card */}
        <div
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '18px',
            border: '1px solid #e2e8f0',
            padding: '1.5rem',
            marginBottom: '1.25rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '1rem',
          }}
        >
          <div>
            <div style={{ fontSize: '0.75rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>
              {isProvider ? 'Specialist Average Score' : 'Reviews Submitted'}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.3rem' }}>
              <span style={{ fontSize: '2rem', fontWeight: 900, color: '#0f172a' }}>
                {totalReviews > 0 || isProvider ? Number(averageRating).toFixed(1) : '—'}
              </span>
              <Star size={26} color="#f59e0b" fill="#f59e0b" />
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '1.35rem', fontWeight: 900, color: '#0284c7' }}>{totalReviews}</div>
            <div style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: 600 }}>
              {totalReviews === 1 ? 'Verified Review' : 'Verified Reviews'}
            </div>
          </div>
        </div>

        {/* Reviews List */}
        {loading ? (
          <div style={{ textAlign: 'center', padding: '2.5rem', color: '#64748b' }}>Loading ratings...</div>
        ) : reviews.length === 0 ? (
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '18px',
              border: '1px solid #e2e8f0',
              padding: '2.5rem 1.5rem',
              textAlign: 'center',
            }}
          >
            <MessageSquare size={36} color="#cbd5e1" style={{ margin: '0 auto 0.75rem' }} />
            <h3 style={{ fontSize: '1rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>No reviews yet</h3>
            <p style={{ fontSize: '0.84rem', color: '#64748b', marginTop: '0.35rem' }}>
              {isProvider
                ? 'Complete home healthcare sessions to receive verified patient ratings and feedback.'
                : 'After completing a visit, you can rate your specialist from your Booking History.'}
            </p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {reviews.map((r) => (
              <div
                key={r._id}
                style={{
                  backgroundColor: '#ffffff',
                  borderRadius: '16px',
                  border: '1px solid #e2e8f0',
                  padding: '1rem 1.2rem',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.45rem' }}>
                  <div style={{ fontWeight: 800, fontSize: '0.92rem', color: '#0f172a' }}>
                    {isProvider ? r.customerName || 'Verified Patient' : r.bookingId?.bookingNumber || 'Completed Visit'}
                  </div>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', backgroundColor: '#fef3c7', color: '#b45309', padding: '0.2rem 0.55rem', borderRadius: '999px', fontSize: '0.76rem', fontWeight: 800 }}>
                    <Star size={13} fill="#f59e0b" color="#f59e0b" /> {r.rating}.0
                  </div>
                </div>
                {r.comment && (
                  <p style={{ fontSize: '0.86rem', color: '#334155', lineHeight: 1.5, margin: '0 0 0.5rem' }}>
                    “{r.comment}”
                  </p>
                )}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.73rem', color: '#94a3b8' }}>
                  <Calendar size={12} /> {new Date(r.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
