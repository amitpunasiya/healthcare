import React, { useEffect, useState, useMemo } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Booking } from '../types';
import { StatusBadge } from '../components/StatusBadge';
import {
  Calendar,
  Clock,
  Search,
  Filter,
  Repeat,
  ArrowRight,
  ShieldCheck,
  RefreshCw,
  CheckCircle2,
  XCircle,
  FileText,
  User,
} from 'lucide-react';

export const CustomerBookingHistoryPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const HISTORICAL_STATUSES = ['COMPLETED', 'PAID', 'CANCELLED', 'REJECTED', 'NO_PROVIDER_FOUND'];

  const fetchHistory = async () => {
    try {
      setLoading(true);
      const res = await api.get('/bookings');
      if (res.data?.success) {
        const rawList: Booking[] = res.data.bookings || [];
        // Only include completed/paid or cancelled/rejected historical records
        const past = rawList.filter((b) => {
          if (b.paymentStatus === 'PAID') return true;
          return HISTORICAL_STATUSES.includes(b.status);
        });
        setBookings(past);
      }
    } catch (err) {
      console.error('Failed to load booking history:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!user) {
      navigate('/auth/login?redirect=/customer/bookings/history');
      return;
    }
    fetchHistory();
  }, [user, navigate]);

  const filteredBookings = useMemo(() => {
    return bookings.filter((b) => {
      // 1. Status Filter
      if (statusFilter === 'COMPLETED') {
        if (b.status !== 'COMPLETED' && b.status !== 'PAID') return false;
      } else if (statusFilter === 'CANCELLED') {
        if (b.status !== 'CANCELLED') return false;
      } else if (statusFilter === 'REJECTED') {
        if (b.status !== 'REJECTED' && b.status !== 'NO_PROVIDER_FOUND') return false;
      }

      // 2. Search Filter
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
      <div className="container" style={{ padding: '4rem 1.5rem', textAlign: 'center' }}>
        <RefreshCw size={32} className="spin" color="var(--primary)" style={{ margin: '0 auto 1rem' }} />
        <p style={{ color: 'var(--text-muted)', fontWeight: 600 }}>Loading your past appointments...</p>
      </div>
    );
  }

  return (
    <div className="container" style={{ padding: '2.5rem 1.25rem', maxWidth: '820px' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <h1 style={{ fontSize: '1.65rem', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>
              Booking History
            </h1>
            <span style={{ fontSize: '0.75rem', fontWeight: 800, backgroundColor: '#f1f5f9', color: '#475569', padding: '0.15rem 0.55rem', borderRadius: '999px' }}>
              {bookings.length} Records
            </span>
          </div>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginTop: '0.25rem' }}>
            View completed sessions, invoices, rebook your favorite specialists, and track refund statuses
          </p>
        </div>

        <Link to="/customer/bookings/current" className="btn btn-outline btn-sm" style={{ fontWeight: 700 }}>
          View Current Bookings →
        </Link>
      </div>

      {/* Search and Filters Bar */}
      <div style={{ display: 'flex', gap: '0.75rem', marginBottom: '1.5rem', flexWrap: 'wrap' }}>
        <div style={{ position: 'relative', flex: 1, minWidth: '240px' }}>
          <Search size={16} color="#94a3b8" style={{ position: 'absolute', left: '0.9rem', top: '50%', transform: 'translateY(-50%)' }} />
          <input
            type="text"
            placeholder="Search by service, specialist, or booking ID..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="form-input"
            style={{ paddingLeft: '2.4rem', height: '42px', borderRadius: '12px' }}
          />
        </div>

        {/* Filter Pills */}
        <div style={{ display: 'flex', gap: '0.35rem', overflowX: 'auto', paddingBottom: '0.25rem' }}>
          {[
            { id: 'ALL', label: 'All Past' },
            { id: 'COMPLETED', label: 'Completed / Paid' },
            { id: 'CANCELLED', label: 'Cancelled' },
            { id: 'REJECTED', label: 'Rejected' },
          ].map((pill) => (
            <button
              key={pill.id}
              onClick={() => setStatusFilter(pill.id)}
              style={{
                padding: '0.45rem 0.85rem',
                borderRadius: '10px',
                border: statusFilter === pill.id ? '2px solid var(--primary)' : '1px solid #cbd5e1',
                backgroundColor: statusFilter === pill.id ? '#f0f9ff' : 'white',
                color: statusFilter === pill.id ? 'var(--primary)' : '#475569',
                fontWeight: 700,
                fontSize: '0.8rem',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              {pill.label}
            </button>
          ))}
        </div>
      </div>

      {/* Records List */}
      {filteredBookings.length === 0 ? (
        <div className="card" style={{ padding: '3.5rem 1.5rem', textAlign: 'center', borderRadius: '20px', border: '1px dashed var(--border)' }}>
          <div style={{ width: '56px', height: '56px', borderRadius: '50%', backgroundColor: '#f8fafc', color: '#94a3b8', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1rem' }}>
            <FileText size={28} />
          </div>
          <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-main)', marginBottom: '0.35rem' }}>
            No Historical Records Found
          </h3>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', maxWidth: '380px', margin: '0 auto' }}>
            {searchQuery || statusFilter !== 'ALL'
              ? 'No bookings match your current search and status filter criteria.'
              : 'You have not completed any bookings yet.'}
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {filteredBookings.map((b) => {
            const providerObj: any = b.assignedProvider || b.providerId;
            const providerName = providerObj?.fullName || (b as any).providerContact?.name;
            const providerPhoto = providerObj?.photo || (b as any).providerContact?.photo;
            const serviceName = (b.serviceId as any)?.name || 'Healthcare Service';
            const categoryName = (b.serviceCategoryId as any)?.name || 'Care Service';

            const isPaid = b.paymentStatus === 'PAID' || b.status === 'PAID';
            const isCancelled = b.status === 'CANCELLED';

            return (
              <div
                key={b._id}
                className="card"
                style={{
                  borderRadius: '16px',
                  padding: '1.25rem',
                  backgroundColor: 'white',
                  border: '1px solid var(--border)',
                  boxShadow: '0 2px 8px rgba(0,0,0,0.03)',
                }}
              >
                {/* Row 1: Header tags & Status */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.65rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#0284c7' }}>
                      #{b.bookingNumber}
                    </span>
                    <span style={{ fontSize: '0.68rem', backgroundColor: '#f1f5f9', color: '#475569', padding: '0.1rem 0.45rem', borderRadius: '6px', fontWeight: 700 }}>
                      {categoryName}
                    </span>
                    {b.bookingPlan && b.bookingPlan !== 'SINGLE' && (
                      <span style={{ fontSize: '0.65rem', backgroundColor: '#f3e8ff', color: '#7c3aed', padding: '0.1rem 0.4rem', borderRadius: '6px', fontWeight: 800 }}>
                        {b.bookingPlan}
                      </span>
                    )}
                  </div>
                  <StatusBadge status={b.status} />
                </div>

                {/* Row 2: Service Title & Provider info */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.65rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <h3 style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>
                    {serviceName}
                  </h3>

                  {providerName && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                      {providerPhoto ? (
                        <img src={providerPhoto} alt={providerName} style={{ width: '26px', height: '26px', borderRadius: '50%', objectFit: 'cover' }} />
                      ) : (
                        <div style={{ width: '26px', height: '26px', borderRadius: '50%', backgroundColor: '#e2e8f0', color: '#475569', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          <User size={14} />
                        </div>
                      )}
                      <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#334155' }}>
                        {providerName}
                      </span>
                    </div>
                  )}
                </div>

                {/* Row 3: Date, Time & Payment info */}
                <div style={{ display: 'flex', gap: '1.25rem', fontSize: '0.78rem', color: '#64748b', marginBottom: '0.85rem', flexWrap: 'wrap' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <Calendar size={13} color="var(--primary)" /> {b.bookingDate}
                  </span>
                  {b.timeSlot?.startTime && (
                    <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                      <Clock size={13} color="var(--primary)" /> {b.timeSlot.startTime} - {b.timeSlot.endTime}
                    </span>
                  )}
                  {isCancelled && b.cancellationReason && (
                    <span style={{ color: '#dc2626' }}>
                      Reason: {b.cancellationReason}
                    </span>
                  )}
                </div>

                {/* Row 4: Price & Actions */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid #f1f5f9', paddingTop: '0.75rem' }}>
                  <div>
                    <span style={{ fontSize: '0.65rem', color: '#64748b', fontWeight: 700, display: 'block' }}>
                      AMOUNT PAID
                    </span>
                    <span style={{ fontSize: '1.1rem', fontWeight: 900, color: isPaid ? '#166534' : 'var(--text-main)' }}>
                      ₹{b.pricing?.totalAmount || 450}
                    </span>
                    <span style={{ fontSize: '0.68rem', marginLeft: '0.4rem', color: isPaid ? '#16a34a' : '#94a3b8', fontWeight: 700 }}>
                      {isPaid ? 'PAID ✓' : b.paymentStatus || 'UNPAID'}
                    </span>
                  </div>

                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    {/* Book Again Action */}
                    <button
                      type="button"
                      onClick={() => handleBookAgain(b)}
                      className="btn btn-primary btn-sm"
                      style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontWeight: 800, padding: '0.35rem 0.8rem', borderRadius: '8px' }}
                    >
                      <Repeat size={13} /> Book Again
                    </button>

                    {/* View Details / Receipt */}
                    <Link
                      to={`/bookings/${b._id}`}
                      className="btn btn-outline btn-sm"
                      style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', padding: '0.35rem 0.75rem', borderRadius: '8px' }}
                    >
                      Details <ArrowRight size={12} />
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
export default CustomerBookingHistoryPage;
