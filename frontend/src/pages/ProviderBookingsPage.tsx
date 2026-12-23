import React, { useEffect, useState, useMemo } from 'react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Booking } from '../types';
import { StatusBadge } from '../components/StatusBadge';
import { buildReadableAddress, calculateHaversineDistance } from '../utils/location';
import { ProviderDestinationMap } from '../components/ProviderDestinationMap';
import {
  Calendar,
  Clock,
  MapPin,
  Search,
  Filter,
  ArrowUpDown,
  CheckCircle,
  XCircle,
  Play,
  Key,
  Compass,
  X,
  Phone,
  Mail,
  User,
  ShieldCheck,
  RefreshCw,
  Eye,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
  CreditCard
} from 'lucide-react';

export const ProviderBookingsPage: React.FC = () => {
  const { user } = useAuth();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);

  // Search & Filter States
  const [searchTerm, setSearchTerm] = useState('');
  const [datePreset, setDatePreset] = useState<'ALL' | 'TODAY' | 'YESTERDAY' | 'THIS_WEEK' | 'THIS_MONTH' | 'PREV_MONTH' | 'CUSTOM'>('ALL');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<string>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<'NEWEST' | 'OLDEST' | 'HIGHEST_EARNING' | 'LOWEST_EARNING'>('NEWEST');

  // Pagination State
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  // Provider Location State
  const [providerCoords, setProviderCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [locLoading, setLocLoading] = useState(false);

  // Modals
  const [selectedBookingModal, setSelectedBookingModal] = useState<Booking | null>(null);
  const [rejectingBookingId, setRejectingBookingId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState<string>('Schedule unavailable');

  // Start Service OTP Modal State
  const [startingBookingId, setStartingBookingId] = useState<string | null>(null);
  const [otpInput, setOtpInput] = useState<string>('');
  const [otpError, setOtpError] = useState<string>('');
  const [processing, setProcessing] = useState(false);

  const fetchProviderBookings = async () => {
    try {
      const res = await api.get('/bookings/provider');
      if (res.data?.success) {
        setBookings(res.data.bookings || []);
      }
    } catch (err) {
      console.error('Failed to load provider bookings', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProviderBookings();
    const interval = setInterval(fetchProviderBookings, 12000);
    return () => clearInterval(interval);
  }, []);

  const handleGetLocation = () => {
    if (!navigator.geolocation) return;
    setLocLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setProviderCoords({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
        setLocLoading(false);
      },
      () => setLocLoading(false),
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleAccept = async (id: string) => {
    if (user?.verificationStatus !== 'VERIFIED') {
      alert('Your account is currently PENDING VERIFICATION. Admin approval is required before accepting patient booking requests.');
      return;
    }
    setProcessing(true);
    try {
      const res = await api.patch(`/bookings/${id}/accept`);
      if (res.data?.success) {
        await fetchProviderBookings();
        if (selectedBookingModal?._id === id) setSelectedBookingModal(res.data.booking);
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to accept booking request.');
    } finally {
      setProcessing(false);
    }
  };

  const handleRejectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectingBookingId) return;
    if (!rejectionReason.trim()) {
      alert('Please enter a reason for rejecting this booking.');
      return;
    }
    setProcessing(true);
    try {
      const res = await api.patch(`/bookings/${rejectingBookingId}/reject`, { reason: rejectionReason });
      if (res.data?.success) {
        setRejectingBookingId(null);
        await fetchProviderBookings();
        if (selectedBookingModal?._id === rejectingBookingId) setSelectedBookingModal(null);
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to reject booking.');
    } finally {
      setProcessing(false);
    }
  };

  const handleStartServiceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!startingBookingId || otpInput.trim().length !== 4) {
      setOtpError('Please enter the 4-digit OTP provided by the patient.');
      return;
    }
    setOtpError('');
    setProcessing(true);
    try {
      const res = await api.patch(`/bookings/${startingBookingId}/start`, { otp: otpInput.trim() });
      if (res.data?.success) {
        setStartingBookingId(null);
        setOtpInput('');
        await fetchProviderBookings();
        if (selectedBookingModal?._id === startingBookingId) setSelectedBookingModal(res.data.booking);
      }
    } catch (err: any) {
      setOtpError(err.response?.data?.message || 'Invalid OTP code. Please ask patient for the correct OTP.');
    } finally {
      setProcessing(false);
    }
  };

  const handleCompleteService = async (id: string) => {
    if (!window.confirm('Are you sure you have completed this treatment session?')) return;
    setProcessing(true);
    try {
      const res = await api.patch(`/bookings/${id}/complete`);
      if (res.data?.success) {
        await fetchProviderBookings();
        if (selectedBookingModal?._id === id) setSelectedBookingModal(res.data.booking);
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to complete booking.');
    } finally {
      setProcessing(false);
    }
  };

  // Helper calculation for provider payout
  const getProviderEarnings = (b: Booking): number => {
    if (b.pricingRules?.perVisitProviderEarning) return b.pricingRules.perVisitProviderEarning;
    if ((b.pricing as any)?.providerAmount) return (b.pricing as any).providerAmount;
    const gross = b.pricing?.totalAmount || 0;
    const fee = (b.pricing as any)?.platformFee || (b.pricing as any)?.platformCommission || (gross * 0.1);
    return gross - fee;
  };

  const getPlatformFee = (b: Booking): number => {
    if (b.pricingRules?.perVisitCommission) return b.pricingRules.perVisitCommission;
    if ((b.pricing as any)?.platformFee) return (b.pricing as any).platformFee;
    if ((b.pricing as any)?.platformCommission) return (b.pricing as any).platformCommission;
    return (b.pricing?.totalAmount || 0) * 0.1;
  };

  // Unique categories in list
  const availableCategories = useMemo(() => {
    const set = new Set<string>();
    bookings.forEach((b) => {
      const c = b.serviceCategoryId?.name;
      if (c) set.add(c);
    });
    return Array.from(set);
  }, [bookings]);

  // Filtered & Sorted Bookings
  const filteredBookings = useMemo(() => {
    const today = new Date();
    const todayStr = today.toISOString().split('T')[0];

    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = yesterday.toISOString().split('T')[0];

    const weekAgo = new Date();
    weekAgo.setDate(weekAgo.getDate() - 7);
    const weekAgoStr = weekAgo.toISOString().split('T')[0];

    const monthPrefix = todayStr.slice(0, 7);
    const prevMonthDate = new Date();
    prevMonthDate.setMonth(prevMonthDate.getMonth() - 1);
    const prevMonthPrefix = prevMonthDate.toISOString().split('T')[0].slice(0, 7);

    return bookings
      .filter((b) => {
        const bDate = b.bookingDate || (b.createdAt ? new Date(b.createdAt).toISOString().split('T')[0] : '');
        const bNum = b.bookingNumber || b._id || '';
        const sName = b.serviceId?.name || '';
        const cName = b.customerDetails?.name || b.customerId?.fullName || '';
        const catName = b.serviceCategoryId?.name || '';
        const addr = buildReadableAddress(b.serviceAddress || {}).singleLine || b.serviceAddress?.addressLine1 || '';

        // Search match
        if (searchTerm.trim()) {
          const q = searchTerm.toLowerCase();
          const match =
            bNum.toLowerCase().includes(q) ||
            sName.toLowerCase().includes(q) ||
            cName.toLowerCase().includes(q) ||
            catName.toLowerCase().includes(q) ||
            addr.toLowerCase().includes(q);
          if (!match) return false;
        }

        // Date Preset Filter
        if (datePreset === 'TODAY' && bDate !== todayStr) return false;
        if (datePreset === 'YESTERDAY' && bDate !== yesterdayStr) return false;
        if (datePreset === 'THIS_WEEK' && bDate < weekAgoStr) return false;
        if (datePreset === 'THIS_MONTH' && !bDate.startsWith(monthPrefix)) return false;
        if (datePreset === 'PREV_MONTH' && !bDate.startsWith(prevMonthPrefix)) return false;
        if (datePreset === 'CUSTOM') {
          if (customStart && bDate < customStart) return false;
          if (customEnd && bDate > customEnd) return false;
        }

        // Status filter
        if (statusFilter !== 'ALL' && b.status !== statusFilter) return false;

        // Payment status filter
        if (paymentStatusFilter !== 'ALL') {
          const pStatus = b.paymentStatus || (b.status === 'COMPLETED' ? 'PAID' : 'PENDING');
          if (pStatus !== paymentStatusFilter) return false;
        }

        // Category filter
        if (categoryFilter !== 'ALL' && catName !== categoryFilter) return false;

        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'NEWEST') {
          return (b.bookingDate || b.createdAt || '').localeCompare(a.bookingDate || a.createdAt || '');
        }
        if (sortBy === 'OLDEST') {
          return (a.bookingDate || a.createdAt || '').localeCompare(b.bookingDate || b.createdAt || '');
        }
        if (sortBy === 'HIGHEST_EARNING') {
          return getProviderEarnings(b) - getProviderEarnings(a);
        }
        if (sortBy === 'LOWEST_EARNING') {
          return getProviderEarnings(a) - getProviderEarnings(b);
        }
        return 0;
      });
  }, [
    bookings,
    searchTerm,
    datePreset,
    customStart,
    customEnd,
    statusFilter,
    paymentStatusFilter,
    categoryFilter,
    sortBy,
  ]);

  // Paginated Slices
  const totalPages = Math.ceil(filteredBookings.length / pageSize) || 1;
  const paginatedBookings = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredBookings.slice(start, start + pageSize);
  }, [filteredBookings, currentPage, pageSize]);

  return (
    <div className="container" style={{ maxWidth: '1040px', margin: '0 auto', padding: '1.5rem 1rem 5rem' }}>
      {/* Top Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <span style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: 600 }}>Vitlojas Partner Portal • Booking History</span>
          <h1 style={{ fontSize: '1.65rem', fontWeight: 900, color: '#0f172a', margin: '0.2rem 0 0', letterSpacing: '-0.02em' }}>
            My Assigned Bookings
          </h1>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button
            onClick={handleGetLocation}
            className="btn btn-outline btn-sm"
            style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', borderRadius: '8px', fontSize: '0.8rem', fontWeight: 700 }}
          >
            <Compass size={14} color="#0284c7" /> {locLoading ? 'Locating...' : providerCoords ? 'Location Active' : 'Calibrate GPS'}
          </button>
          <button
            onClick={fetchProviderBookings}
            className="btn btn-outline btn-sm"
            style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', borderRadius: '8px', fontSize: '0.8rem', fontWeight: 700 }}
          >
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
      </div>

      {/* SEARCH AND FILTERS CARD */}
      <div className="card" style={{ padding: '1.25rem', borderRadius: '16px', border: '1px solid #e2e8f0', marginBottom: '1.5rem', backgroundColor: '#ffffff' }}>
        {/* Search Bar + Dropdown Row */}
        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center', marginBottom: '0.85rem' }}>
          <div style={{ flex: '1 1 260px', position: 'relative' }}>
            <Search size={16} color="#94a3b8" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
            <input
              type="text"
              placeholder="Search by Booking ID, customer name, service, or address..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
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

          {/* Status Filter */}
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="form-input"
            style={{ borderRadius: '10px', padding: '0.5rem 0.75rem', fontSize: '0.82rem', flex: '0 1 140px' }}
          >
            <option value="ALL">All Statuses</option>
            <option value="REQUESTED">Requested</option>
            <option value="ACCEPTED">Accepted</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="COMPLETED">Completed</option>
            <option value="CANCELLED">Cancelled</option>
            <option value="REJECTED">Rejected</option>
            <option value="PAYMENT_PENDING">Payment Pending</option>
          </select>

          {/* Category Filter */}
          {availableCategories.length > 0 && (
            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="form-input"
              style={{ borderRadius: '10px', padding: '0.5rem 0.75rem', fontSize: '0.82rem', flex: '0 1 150px' }}
            >
              <option value="ALL">All Categories</option>
              {availableCategories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          )}

          {/* Sort By Dropdown */}
          <select
            value={sortBy}
            onChange={(e: any) => setSortBy(e.target.value)}
            className="form-input"
            style={{ borderRadius: '10px', padding: '0.5rem 0.75rem', fontSize: '0.82rem', flex: '0 1 160px' }}
          >
            <option value="NEWEST">Newest First</option>
            <option value="OLDEST">Oldest First</option>
            <option value="HIGHEST_EARNING">Highest Earning</option>
            <option value="LOWEST_EARNING">Lowest Earning</option>
          </select>
        </div>

        {/* Date Filter Pills */}
        <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', alignItems: 'center' }}>
          {[
            { id: 'ALL', label: 'All Dates' },
            { id: 'TODAY', label: 'Today' },
            { id: 'YESTERDAY', label: 'Yesterday' },
            { id: 'THIS_WEEK', label: 'This Week' },
            { id: 'THIS_MONTH', label: 'This Month' },
            { id: 'PREV_MONTH', label: 'Previous Month' },
            { id: 'CUSTOM', label: 'Custom Range' },
          ].map((pill) => (
            <button
              key={pill.id}
              onClick={() => {
                setDatePreset(pill.id as any);
                setCurrentPage(1);
                if (pill.id !== 'CUSTOM') {
                  setCustomStart('');
                  setCustomEnd('');
                }
              }}
              style={{
                fontSize: '0.75rem',
                fontWeight: datePreset === pill.id ? 800 : 600,
                backgroundColor: datePreset === pill.id ? '#0284c7' : '#f1f5f9',
                color: datePreset === pill.id ? '#ffffff' : '#475569',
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
          {datePreset === 'CUSTOM' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginLeft: '0.5rem' }}>
              <input
                type="date"
                value={customStart}
                onChange={(e) => {
                  setCustomStart(e.target.value);
                  setCurrentPage(1);
                }}
                className="form-input"
                style={{ borderRadius: '8px', padding: '0.3rem 0.5rem', fontSize: '0.75rem' }}
              />
              <span style={{ fontSize: '0.75rem', color: '#64748b' }}>to</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => {
                  setCustomEnd(e.target.value);
                  setCurrentPage(1);
                }}
                className="form-input"
                style={{ borderRadius: '8px', padding: '0.3rem 0.5rem', fontSize: '0.75rem' }}
              />
            </div>
          )}
        </div>
      </div>

      {/* BOOKINGS LIST */}
      {loading ? (
        <div style={{ padding: '3rem 1rem', textAlign: 'center' }}>
          <RefreshCw size={32} className="animate-spin" color="#0284c7" style={{ margin: '0 auto 1rem' }} />
          <div style={{ fontSize: '0.9rem', color: '#64748b' }}>Loading your booking history...</div>
        </div>
      ) : paginatedBookings.length === 0 ? (
        <div className="card" style={{ padding: '3.5rem 1rem', textAlign: 'center', borderRadius: '16px', border: '1px solid #e2e8f0', backgroundColor: '#ffffff' }}>
          <Calendar size={42} color="#cbd5e1" style={{ margin: '0 auto 0.75rem' }} />
          <h3 style={{ fontSize: '1.1rem', fontWeight: 800, color: '#0f172a' }}>No matching bookings found</h3>
          <p style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '0.25rem' }}>
            Try resetting your search query, status filter, or date range.
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {paginatedBookings.map((b) => {
            const bNum = b.bookingNumber || `CP-${b._id.slice(-6).toUpperCase()}`;
            const sName = b.serviceId?.name || 'Healthcare Visit';
            const catName = b.serviceCategoryId?.name || 'Home Healthcare';
            const cName = b.customerDetails?.name || b.customerId?.fullName || 'Patient';
            const cPhone = b.customerDetails?.phone || b.customerId?.phone;
            const fullAddr = buildReadableAddress(b.serviceAddress || {}).singleLine || b.serviceAddress?.addressLine1 || 'Doorstep Visit Address';
            const gross = b.pricing?.totalAmount || 0;
            const fee = getPlatformFee(b);
            const net = getProviderEarnings(b);
            const isCash = (b.pricing as any)?.paymentMethod === 'CASH' || b.paymentStatus === 'CASH';

            return (
              <div
                key={b._id}
                className="card"
                style={{
                  padding: '1.25rem 1.4rem',
                  borderRadius: '16px',
                  border: '1px solid #e2e8f0',
                  backgroundColor: '#ffffff',
                  boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
                  transition: 'transform 0.15s ease, box-shadow 0.15s ease',
                }}
              >
                {/* Header Row: ID, Category, Status Badge */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                    <span style={{ fontSize: '0.85rem', fontWeight: 900, color: '#0284c7' }}>#{bNum}</span>
                    <span style={{ fontSize: '0.72rem', fontWeight: 700, backgroundColor: '#f1f5f9', color: '#475569', padding: '0.15rem 0.55rem', borderRadius: '999px' }}>
                      {catName}
                    </span>
                  </div>
                  <StatusBadge status={b.status} />
                </div>

                {/* Service & Patient Info */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem', marginBottom: '0.85rem' }}>
                  <div style={{ flex: 1, minWidth: '240px' }}>
                    <h3 style={{ fontSize: '1.1rem', fontWeight: 800, color: '#0f172a', margin: '0 0 0.25rem' }}>
                      {sName}
                    </h3>
                    <div style={{ fontSize: '0.82rem', color: '#475569', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      <User size={14} color="#0284c7" />
                      <strong>Patient:</strong> {cName}
                      {cPhone && ['ACCEPTED', 'IN_PROGRESS'].includes(b.status) && (
                        <a href={`tel:${cPhone}`} style={{ color: '#0284c7', textDecoration: 'none', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '0.2rem', marginLeft: '0.4rem' }}>
                          <Phone size={12} /> {cPhone}
                        </a>
                      )}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '0.25rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                      <MapPin size={13} color="#94a3b8" />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '420px' }}>
                        {fullAddr}
                      </span>
                    </div>
                  </div>

                  {/* Financial Snapshot */}
                  <div style={{ backgroundColor: '#f8fafc', padding: '0.65rem 0.95rem', borderRadius: '12px', border: '1px solid #e2e8f0', textAlign: 'right', minWidth: '150px' }}>
                    <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>
                      YOUR PAYOUT
                    </div>
                    <div style={{ fontSize: '1.25rem', fontWeight: 900, color: '#16a34a' }}>
                      ₹{net}
                    </div>
                    <div style={{ fontSize: '0.68rem', color: '#64748b' }}>
                      Gross: ₹{gross} • Fee: -₹{fee}
                    </div>
                  </div>
                </div>

                {/* Footer Row: Timing, Payment Status, and Action Buttons */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid #f1f5f9', paddingTop: '0.75rem', flexWrap: 'wrap', gap: '0.65rem' }}>
                  <div style={{ fontSize: '0.78rem', color: '#64748b', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <span>
                      📅 <strong>{b.bookingDate}</strong>
                    </span>
                    {b.timeSlot?.startTime && (
                      <span>
                        ⏰ {b.timeSlot.startTime} - {b.timeSlot.endTime}
                      </span>
                    )}
                    <span style={{ fontWeight: 700, color: isCash ? '#b45309' : '#0369a1' }}>
                      {isCash ? '💵 Cash' : '💳 Online'}
                    </span>
                  </div>

                  {/* Action Buttons based on status */}
                  <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center' }}>
                    {b.status === 'REQUESTED' && (
                      <>
                        <button
                          onClick={() => setRejectingBookingId(b._id)}
                          className="btn btn-outline btn-sm"
                          style={{ color: '#dc2626', borderColor: '#fca5a5', fontSize: '0.75rem', borderRadius: '8px' }}
                        >
                          Reject
                        </button>
                        <button
                          onClick={() => handleAccept(b._id)}
                          disabled={processing}
                          className="btn btn-primary btn-sm"
                          style={{ fontSize: '0.75rem', fontWeight: 800, borderRadius: '8px' }}
                        >
                          Accept Visit
                        </button>
                      </>
                    )}

                    {b.status === 'ACCEPTED' && (
                      <button
                        onClick={() => {
                          setStartingBookingId(b._id);
                          setOtpInput('');
                          setOtpError('');
                        }}
                        className="btn btn-primary btn-sm"
                        style={{ fontSize: '0.75rem', fontWeight: 800, borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '0.3rem' }}
                      >
                        <Key size={13} /> Enter Start OTP
                      </button>
                    )}

                    {b.status === 'IN_PROGRESS' && (
                      <button
                        onClick={() => handleCompleteService(b._id)}
                        disabled={processing}
                        className="btn btn-success btn-sm"
                        style={{ fontSize: '0.75rem', fontWeight: 800, borderRadius: '8px', backgroundColor: '#16a34a', color: 'white' }}
                      >
                        Complete Visit
                      </button>
                    )}

                    <button
                      onClick={() => setSelectedBookingModal(b)}
                      className="btn btn-outline btn-sm"
                      style={{ fontSize: '0.75rem', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '0.3rem' }}
                    >
                      <Eye size={13} /> View Details
                    </button>
                  </div>
                </div>
              </div>
            );
          })}

          {/* Pagination Controls */}
          {totalPages > 1 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1.25rem', padding: '0.75rem 0' }}>
              <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                Showing {(currentPage - 1) * pageSize + 1} to {Math.min(currentPage * pageSize, filteredBookings.length)} of {filteredBookings.length} bookings
              </div>
              <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                <button
                  disabled={currentPage === 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="btn btn-outline btn-sm"
                  style={{ borderRadius: '8px' }}
                >
                  <ChevronLeft size={14} /> Previous
                </button>
                <span style={{ fontSize: '0.82rem', fontWeight: 800, padding: '0 0.5rem' }}>
                  {currentPage} / {totalPages}
                </span>
                <button
                  disabled={currentPage === totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="btn btn-outline btn-sm"
                  style={{ borderRadius: '8px' }}
                >
                  Next <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* MODAL: START SERVICE OTP VERIFICATION */}
      {startingBookingId && (
        <div className="modal-overlay" onClick={() => setStartingBookingId(null)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '400px', padding: '1.75rem', borderRadius: '20px', width: '92%' }}>
            <div style={{ textAlign: 'center', marginBottom: '1.25rem' }}>
              <Key size={36} color="#0284c7" style={{ margin: '0 auto 0.5rem' }} />
              <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: '#0f172a' }}>Enter Patient Start OTP</h3>
              <p style={{ color: '#64748b', fontSize: '0.78rem', marginTop: '0.2rem' }}>
                Ask the patient for the 4-digit OTP shown on their tracking screen to initiate the clinical visit.
              </p>
            </div>

            {otpError && (
              <div style={{ backgroundColor: '#fee2e2', color: '#991b1b', padding: '0.65rem', borderRadius: '10px', marginBottom: '1rem', fontSize: '0.78rem', fontWeight: 600 }}>
                ⚠️ {otpError}
              </div>
            )}

            <form onSubmit={handleStartServiceSubmit}>
              <input
                type="text"
                maxLength={4}
                required
                autoFocus
                placeholder="4-digit OTP"
                value={otpInput}
                onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                className="form-input"
                style={{ textAlign: 'center', fontSize: '1.75rem', letterSpacing: '0.3em', fontWeight: 900, borderRadius: '12px', marginBottom: '1.25rem' }}
              />

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button type="button" onClick={() => setStartingBookingId(null)} className="btn btn-outline btn-sm">
                  Cancel
                </button>
                <button type="submit" disabled={processing} className="btn btn-primary btn-sm" style={{ fontWeight: 800 }}>
                  {processing ? 'Verifying...' : 'Verify & Start'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: REJECT REASON */}
      {rejectingBookingId && (
        <div className="modal-overlay" onClick={() => setRejectingBookingId(null)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '420px', padding: '1.75rem', borderRadius: '20px', width: '92%' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>Decline Booking Request</h3>
              <button onClick={() => setRejectingBookingId(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleRejectSubmit}>
              <div style={{ marginBottom: '1.25rem' }}>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, display: 'block', marginBottom: '0.35rem' }}>Select Reason</label>
                <select
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  className="form-input"
                  style={{ width: '100%', borderRadius: '8px', padding: '0.5rem', fontSize: '0.85rem' }}
                >
                  <option value="Schedule unavailable">Schedule unavailable</option>
                  <option value="Location too far / Outside service radius">Location too far / Outside service radius</option>
                  <option value="Emergency medical situation">Emergency medical situation</option>
                  <option value="Specialized equipment unavailable">Specialized equipment unavailable</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button type="button" onClick={() => setRejectingBookingId(null)} className="btn btn-outline btn-sm">
                  Cancel
                </button>
                <button type="submit" disabled={processing} className="btn btn-danger btn-sm" style={{ fontWeight: 800 }}>
                  Confirm Decline
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: FULL BOOKING DETAILS & MAP */}
      {selectedBookingModal && (
        <div className="modal-overlay" onClick={() => setSelectedBookingModal(null)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '540px', borderRadius: '20px', padding: '1.5rem', width: '92%' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', borderBottom: '1px solid #f1f5f9', paddingBottom: '0.75rem' }}>
              <div>
                <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#0284c7' }}>#{selectedBookingModal.bookingNumber}</span>
                <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0f172a', margin: '0.1rem 0' }}>
                  {selectedBookingModal.serviceId?.name || 'Healthcare Booking'}
                </h3>
              </div>
              <button onClick={() => setSelectedBookingModal(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}>
                <X size={20} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', fontSize: '0.82rem', marginBottom: '1.25rem' }}>
              <div style={{ backgroundColor: '#f8fafc', padding: '0.85rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                <div><strong>Patient:</strong> {selectedBookingModal.customerDetails?.name || selectedBookingModal.customerId?.fullName || 'Patient'}</div>
                {selectedBookingModal.customerDetails?.phone && (
                  <div style={{ color: '#0284c7', fontWeight: 700, marginTop: '0.2rem' }}>
                    📞 {selectedBookingModal.customerDetails.phone}
                  </div>
                )}
                <div style={{ color: '#64748b', marginTop: '0.2rem' }}>
                  📅 {selectedBookingModal.bookingDate} {selectedBookingModal.timeSlot?.startTime ? `(${selectedBookingModal.timeSlot.startTime} - ${selectedBookingModal.timeSlot.endTime})` : ''}
                </div>
              </div>

              <div>
                <div style={{ fontSize: '0.75rem', fontWeight: 800, color: '#0284c7', marginBottom: '0.25rem' }}>📍 DESTINATION ADDRESS</div>
                <div style={{ padding: '0.65rem', borderRadius: '8px', border: '1px solid #e2e8f0', backgroundColor: '#ffffff', fontWeight: 600 }}>
                  {buildReadableAddress(selectedBookingModal.serviceAddress || {}).singleLine || selectedBookingModal.serviceAddress?.addressLine1 || 'Doorstep destination'}
                </div>
              </div>

              {/* Map Preview if coordinates present */}
              {selectedBookingModal.serviceAddress?.latitude && selectedBookingModal.serviceAddress?.longitude && (
                <div>
                  <ProviderDestinationMap
                    customerLat={selectedBookingModal.serviceAddress.latitude}
                    customerLng={selectedBookingModal.serviceAddress.longitude}
                    customerAddressLabel={selectedBookingModal.customerDetails?.name || 'Patient Destination'}
                    providerLat={providerCoords?.latitude}
                    providerLng={providerCoords?.longitude}
                    height="160px"
                  />
                  <button
                    onClick={() => {
                      const lat = selectedBookingModal.serviceAddress?.latitude;
                      const lng = selectedBookingModal.serviceAddress?.longitude;
                      window.open(`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`, '_blank');
                    }}
                    className="btn btn-outline btn-sm"
                    style={{ width: '100%', marginTop: '0.4rem', justifyContent: 'center', fontWeight: 700, borderRadius: '8px', fontSize: '0.75rem' }}
                  >
                    <Compass size={14} /> Open Navigation in Google Maps
                  </button>
                </div>
              )}

              {/* Financial Snapshot */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem', backgroundColor: '#f0fdf4', padding: '0.75rem', borderRadius: '10px' }}>
                <div>
                  <div style={{ fontSize: '0.65rem', color: '#166534', fontWeight: 700 }}>GROSS BILL</div>
                  <div style={{ fontSize: '1rem', fontWeight: 900, color: '#166534' }}>₹{selectedBookingModal.pricing?.totalAmount || 0}</div>
                </div>
                <div>
                  <div style={{ fontSize: '0.65rem', color: '#166534', fontWeight: 700 }}>PLATFORM FEE</div>
                  <div style={{ fontSize: '1rem', fontWeight: 900, color: '#d97706' }}>-₹{getPlatformFee(selectedBookingModal)}</div>
                </div>
                <div>
                  <div style={{ fontSize: '0.65rem', color: '#166534', fontWeight: 700 }}>YOUR NET PAYOUT</div>
                  <div style={{ fontSize: '1rem', fontWeight: 900, color: '#15803d' }}>₹{getProviderEarnings(selectedBookingModal)}</div>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', borderTop: '1px solid #f1f5f9', paddingTop: '0.75rem' }}>
              <button onClick={() => setSelectedBookingModal(null)} className="btn btn-outline btn-sm" style={{ borderRadius: '8px' }}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
