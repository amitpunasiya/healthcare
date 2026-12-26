import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Banknote,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  CreditCard,
  Eye,
  Key,
  MapPin,
  Phone,
  RefreshCw,
  Search,
  User,
  X,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Booking } from '../types';
import { StatusBadge } from '../components/StatusBadge';
import { buildReadableAddress } from '../utils/location';
import { ProviderDestinationMap } from '../components/ProviderDestinationMap';
import { tokens } from '../theme/tokens';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Input,
  Modal,
  Select,
  SkeletonCard,
  focusFirstInvalidField,
  useToast,
} from '../components/ui';

export const ProviderBookingsPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const otpFormRef = useRef<HTMLFormElement>(null);
  const rejectFormRef = useRef<HTMLFormElement>(null);

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [datePreset, setDatePreset] = useState<
    'ALL' | 'TODAY' | 'YESTERDAY' | 'THIS_WEEK' | 'THIS_MONTH' | 'PREV_MONTH' | 'CUSTOM'
  >('ALL');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [paymentStatusFilter] = useState<string>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<'NEWEST' | 'OLDEST' | 'HIGHEST_EARNING' | 'LOWEST_EARNING'>('NEWEST');

  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  const [providerCoords, setProviderCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [locLoading, setLocLoading] = useState(false);

  const [selectedBookingModal, setSelectedBookingModal] = useState<Booking | null>(null);
  const [rejectingBookingId, setRejectingBookingId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState<string>('Schedule unavailable');
  const [rejectionError, setRejectionError] = useState<string>('');

  const [startingBookingId, setStartingBookingId] = useState<string | null>(null);
  const [otpInput, setOtpInput] = useState<string>('');
  const [otpError, setOtpError] = useState<string>('');
  const [confirmCompleteId, setConfirmCompleteId] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);

  const fetchProviderBookings = useCallback(async () => {
    setErrorMsg(null);
    try {
      const res = await api.get('/bookings/provider');
      if (res.data?.success) {
        setBookings(res.data.bookings || []);
      }
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || 'Unable to load assigned bookings. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProviderBookings();
    const interval = setInterval(fetchProviderBookings, 12000);
    return () => clearInterval(interval);
  }, [fetchProviderBookings]);

  const handleGetLocation = () => {
    if (!navigator.geolocation) {
      toast.error('Geolocation is not supported in your browser.');
      return;
    }
    setLocLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setProviderCoords({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
        setLocLoading(false);
        toast.success('GPS coordinates updated.');
      },
      () => {
        setLocLoading(false);
        toast.error('Could not retrieve current location. Please allow location access.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleAccept = async (id: string) => {
    if (user?.verificationStatus !== 'VERIFIED') {
      toast.warning(
        'Your account is currently pending verification. Admin approval is required before accepting patient requests.'
      );
      return;
    }
    setProcessing(true);
    try {
      const res = await api.patch(`/bookings/${id}/accept`);
      if (res.data?.success) {
        toast.success('Booking request accepted.');
        await fetchProviderBookings();
        if (selectedBookingModal?._id === id) setSelectedBookingModal(res.data.booking);
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to accept booking request.');
    } finally {
      setProcessing(false);
    }
  };

  const handleRejectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectingBookingId) return;
    if (!rejectionReason.trim()) {
      setRejectionError('Please choose or enter a reason for declining this booking.');
      focusFirstInvalidField(rejectFormRef.current, ['reject-reason']);
      return;
    }
    setRejectionError('');
    setProcessing(true);
    try {
      const res = await api.patch(`/bookings/${rejectingBookingId}/reject`, {
        reason: rejectionReason,
      });
      if (res.data?.success) {
        toast.info('Booking request declined.');
        setRejectingBookingId(null);
        await fetchProviderBookings();
        if (selectedBookingModal?._id === rejectingBookingId) setSelectedBookingModal(null);
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to reject booking.');
    } finally {
      setProcessing(false);
    }
  };

  const handleStartServiceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!startingBookingId || otpInput.trim().length !== 4) {
      setOtpError('Please enter the 4-digit OTP provided by the patient.');
      focusFirstInvalidField(otpFormRef.current, ['start-otp-input']);
      return;
    }
    setOtpError('');
    setProcessing(true);
    try {
      const res = await api.patch(`/bookings/${startingBookingId}/start`, { otp: otpInput.trim() });
      if (res.data?.success) {
        toast.success('OTP verified. Visit session started.');
        setStartingBookingId(null);
        setOtpInput('');
        await fetchProviderBookings();
        if (selectedBookingModal?._id === startingBookingId) setSelectedBookingModal(res.data.booking);
      }
    } catch (err: any) {
      setOtpError(err?.response?.data?.message || 'Invalid OTP code. Please ask the patient for the current 4-digit OTP.');
      focusFirstInvalidField(otpFormRef.current, ['start-otp-input']);
    } finally {
      setProcessing(false);
    }
  };

  const handleConfirmCompleteService = async () => {
    if (!confirmCompleteId) return;
    const id = confirmCompleteId;
    setProcessing(true);
    try {
      const res = await api.patch(`/bookings/${id}/complete`);
      if (res.data?.success) {
        toast.success('Booking marked as completed.');
        setConfirmCompleteId(null);
        await fetchProviderBookings();
        if (selectedBookingModal?._id === id) setSelectedBookingModal(res.data.booking);
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to complete booking.');
    } finally {
      setProcessing(false);
    }
  };

  const getProviderEarnings = (b: Booking): number => {
    if (b.pricingRules?.perVisitProviderEarning) return b.pricingRules.perVisitProviderEarning;
    if ((b.pricing as any)?.providerAmount) return (b.pricing as any).providerAmount;
    const gross = b.pricing?.totalAmount || 0;
    const fee = (b.pricing as any)?.platformFee || (b.pricing as any)?.platformCommission || gross * 0.1;
    return gross - fee;
  };

  const getPlatformFee = (b: Booking): number => {
    if (b.pricingRules?.perVisitCommission) return b.pricingRules.perVisitCommission;
    if ((b.pricing as any)?.platformFee) return (b.pricing as any).platformFee;
    if ((b.pricing as any)?.platformCommission) return (b.pricing as any).platformCommission;
    return (b.pricing?.totalAmount || 0) * 0.1;
  };

  const availableCategories = useMemo(() => {
    const set = new Set<string>();
    bookings.forEach((b) => {
      const c = b.serviceCategoryId?.name;
      if (c) set.add(c);
    });
    return Array.from(set);
  }, [bookings]);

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

        if (datePreset === 'TODAY' && bDate !== todayStr) return false;
        if (datePreset === 'YESTERDAY' && bDate !== yesterdayStr) return false;
        if (datePreset === 'THIS_WEEK' && bDate < weekAgoStr) return false;
        if (datePreset === 'THIS_MONTH' && !bDate.startsWith(monthPrefix)) return false;
        if (datePreset === 'PREV_MONTH' && !bDate.startsWith(prevMonthPrefix)) return false;
        if (datePreset === 'CUSTOM') {
          if (customStart && bDate < customStart) return false;
          if (customEnd && bDate > customEnd) return false;
        }

        if (statusFilter !== 'ALL' && b.status !== statusFilter) return false;

        if (paymentStatusFilter !== 'ALL') {
          const pStatus = b.paymentStatus || (b.status === 'COMPLETED' ? 'PAID' : 'PENDING');
          if (pStatus !== paymentStatusFilter) return false;
        }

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

  const totalPages = Math.ceil(filteredBookings.length / pageSize) || 1;
  const paginatedBookings = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredBookings.slice(start, start + pageSize);
  }, [filteredBookings, currentPage, pageSize]);

  return (
    <div className="vit-page" style={{ maxWidth: '1040px' }}>
      {/* Header */}
      <div
        className="vit-page-header"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: tokens.spacing[3],
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[3] }}>
          <button
            type="button"
            className="ui-icon-btn"
            aria-label="Back to provider menu"
            onClick={() => navigate('/provider/menu')}
          >
            <ArrowLeft size={18} aria-hidden="true" />
          </button>
          <div>
            <div className="vit-eyebrow">Vitlojas partner booking history</div>
            <h1 className="vit-h1">My Assigned Bookings</h1>
          </div>
        </div>

        <div style={{ display: 'flex', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            loading={locLoading}
            onClick={handleGetLocation}
            leftIcon={<Compass size={15} aria-hidden="true" />}
          >
            {providerCoords ? 'GPS Active' : 'Calibrate GPS'}
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={fetchProviderBookings}
            leftIcon={<RefreshCw size={15} aria-hidden="true" />}
          >
            Refresh
          </Button>
        </div>
      </div>

      {/* Filters Card */}
      <Card padding="md" style={{ marginBottom: tokens.spacing[6] }}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: tokens.spacing[3],
            alignItems: 'end',
            marginBottom: tokens.spacing[4],
          }}
        >
          <div style={{ gridColumn: '1 / -1' }}>
            <Input
              label="Search bookings"
              type="search"
              placeholder="Search by booking ID, customer name, service, or address"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              leftAdornment={<Search size={16} aria-hidden="true" />}
              rightAdornment={
                searchTerm ? (
                  <button
                    type="button"
                    aria-label="Clear booking search"
                    onClick={() => {
                      setSearchTerm('');
                      setCurrentPage(1);
                    }}
                    style={{
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      color: tokens.colors.textSubtle,
                      padding: tokens.spacing[1],
                      display: 'inline-flex',
                    }}
                  >
                    <X size={15} aria-hidden="true" />
                  </button>
                ) : undefined
              }
            />
          </div>

          <Select
            label="Status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setCurrentPage(1);
            }}
            options={[
              { value: 'ALL', label: 'All statuses' },
              { value: 'REQUESTED', label: 'Requested' },
              { value: 'ACCEPTED', label: 'Accepted' },
              { value: 'IN_PROGRESS', label: 'In progress' },
              { value: 'COMPLETED', label: 'Completed' },
              { value: 'CANCELLED', label: 'Cancelled' },
              { value: 'REJECTED', label: 'Rejected' },
              { value: 'PAYMENT_PENDING', label: 'Payment pending' },
            ]}
          />

          {availableCategories.length > 0 && (
            <Select
              label="Category"
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setCurrentPage(1);
              }}
              options={[
                { value: 'ALL', label: 'All categories' },
                ...availableCategories.map((c) => ({ value: c, label: c })),
              ]}
            />
          )}

          <Select
            label="Sort by"
            value={sortBy}
            onChange={(e: any) => setSortBy(e.target.value)}
            options={[
              { value: 'NEWEST', label: 'Newest first' },
              { value: 'OLDEST', label: 'Oldest first' },
              { value: 'HIGHEST_EARNING', label: 'Highest earning' },
              { value: 'LOWEST_EARNING', label: 'Lowest earning' },
            ]}
          />
        </div>

        {/* Date Filter Pills */}
        <div className="vit-pill-row" role="group" aria-label="Filter bookings by date">
          {[
            { id: 'ALL', label: 'All dates' },
            { id: 'TODAY', label: 'Today' },
            { id: 'YESTERDAY', label: 'Yesterday' },
            { id: 'THIS_WEEK', label: 'This week' },
            { id: 'THIS_MONTH', label: 'This month' },
            { id: 'PREV_MONTH', label: 'Previous month' },
            { id: 'CUSTOM', label: 'Custom range' },
          ].map((pill) => {
            const active = datePreset === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setDatePreset(pill.id as any);
                  setCurrentPage(1);
                  if (pill.id !== 'CUSTOM') {
                    setCustomStart('');
                    setCustomEnd('');
                  }
                }}
                style={{
                  minHeight: '44px',
                  fontSize: tokens.fontSize.xs,
                  fontWeight: active ? 700 : 600,
                  backgroundColor: active ? tokens.colors.primary : tokens.colors.surfaceSubtle,
                  color: active ? tokens.colors.textInverse : tokens.colors.textSecondary,
                  border: `1px solid ${active ? tokens.colors.primary : tokens.colors.border}`,
                  borderRadius: tokens.radius.full,
                  padding: `${tokens.spacing[2]} ${tokens.spacing[3]}`,
                  cursor: 'pointer',
                }}
              >
                {pill.label}
              </button>
            );
          })}
        </div>

        {datePreset === 'CUSTOM' && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: tokens.spacing[2],
              marginTop: tokens.spacing[3],
              flexWrap: 'wrap',
            }}
          >
            <Input
              label="From date"
              type="date"
              value={customStart}
              onChange={(e) => {
                setCustomStart(e.target.value);
                setCurrentPage(1);
              }}
            />
            <Input
              label="To date"
              type="date"
              value={customEnd}
              onChange={(e) => {
                setCustomEnd(e.target.value);
                setCurrentPage(1);
              }}
            />
          </div>
        )}
      </Card>

      {/* Bookings List */}
      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[3] }}>
          <SkeletonCard lines={3} />
          <SkeletonCard lines={3} />
          <SkeletonCard lines={3} />
        </div>
      ) : errorMsg ? (
        <EmptyState
          variant="error"
          title="Could not load bookings"
          description={errorMsg}
          actionLabel="Try again"
          onAction={fetchProviderBookings}
        />
      ) : paginatedBookings.length === 0 ? (
        <EmptyState
          variant="empty"
          icon={<Calendar size={28} aria-hidden="true" />}
          title="No matching bookings found"
          description="Try resetting your search query, status filter, or date range."
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}>
          {paginatedBookings.map((b) => {
            const bNum = b.bookingNumber || `CP-${b._id.slice(-6).toUpperCase()}`;
            const sName = b.serviceId?.name || 'Healthcare Visit';
            const catName = b.serviceCategoryId?.name || 'Home Healthcare';
            const cName = b.customerDetails?.name || b.customerId?.fullName || 'Patient';
            const cPhone = b.customerDetails?.phone || b.customerId?.phone;
            const fullAddr =
              buildReadableAddress(b.serviceAddress || {}).singleLine ||
              b.serviceAddress?.addressLine1 ||
              'Doorstep Visit Address';
            const gross = b.pricing?.totalAmount || 0;
            const fee = getPlatformFee(b);
            const net = getProviderEarnings(b);
            const isCash = (b.pricing as any)?.paymentMethod === 'CASH' || b.paymentStatus === 'CASH';

            return (
              <Card key={b._id} padding="md">
                {/* Header Row */}
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: tokens.spacing[3],
                    flexWrap: 'wrap',
                    gap: tokens.spacing[2],
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
                    <span style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, color: tokens.colors.primary }}>
                      #{bNum}
                    </span>
                    <Badge variant="neutral">{catName}</Badge>
                  </div>
                  <StatusBadge status={b.status} />
                </div>

                {/* Main Row */}
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    flexWrap: 'wrap',
                    gap: tokens.spacing[4],
                    marginBottom: tokens.spacing[3],
                  }}
                >
                  <div style={{ flex: 1, minWidth: '240px' }}>
                    <h2 style={{ fontSize: tokens.fontSize.base, fontWeight: 700, color: tokens.colors.text, margin: `0 0 ${tokens.spacing[1]}` }}>
                      {sName}
                    </h2>
                    <div
                      style={{
                        fontSize: tokens.fontSize.sm,
                        color: tokens.colors.textSecondary,
                        display: 'flex',
                        alignItems: 'center',
                        gap: tokens.spacing[2],
                        flexWrap: 'wrap',
                      }}
                    >
                      <User size={14} color={tokens.colors.primary} aria-hidden="true" />
                      <span>
                        <strong>Patient:</strong> {cName}
                      </span>
                      {cPhone && ['ACCEPTED', 'IN_PROGRESS'].includes(b.status) && (
                        <a
                          href={`tel:${cPhone}`}
                          style={{
                            color: tokens.colors.primary,
                            textDecoration: 'none',
                            fontWeight: 700,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: tokens.spacing[1],
                          }}
                        >
                          <Phone size={12} aria-hidden="true" /> {cPhone}
                        </a>
                      )}
                    </div>
                    <div
                      style={{
                        fontSize: tokens.fontSize.xs,
                        color: tokens.colors.textMuted,
                        marginTop: tokens.spacing[1],
                        display: 'flex',
                        alignItems: 'center',
                        gap: tokens.spacing[1],
                      }}
                    >
                      <MapPin size={13} color={tokens.colors.textSubtle} aria-hidden="true" />
                      <span>{fullAddr}</span>
                    </div>
                  </div>

                  {/* Payout Summary */}
                  <div
                    style={{
                      backgroundColor: tokens.colors.surfaceSubtle,
                      padding: `${tokens.spacing[2]} ${tokens.spacing[4]}`,
                      borderRadius: tokens.radius.md,
                      border: `1px solid ${tokens.colors.border}`,
                      textAlign: 'right',
                      minWidth: '150px',
                    }}
                  >
                    <div className="vit-eyebrow">Your payout</div>
                    <div style={{ fontSize: tokens.fontSize.lg, fontWeight: 700, color: tokens.colors.successText }}>
                      ₹{net}
                    </div>
                    <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
                      Gross: ₹{gross} • Fee: -₹{fee}
                    </div>
                  </div>
                </div>

                {/* Footer Row */}
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    borderTop: `1px solid ${tokens.colors.border}`,
                    paddingTop: tokens.spacing[3],
                    flexWrap: 'wrap',
                    gap: tokens.spacing[3],
                  }}
                >
                  <div
                    style={{
                      fontSize: tokens.fontSize.xs,
                      color: tokens.colors.textMuted,
                      display: 'flex',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: tokens.spacing[3],
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: tokens.spacing[1], fontWeight: 600 }}>
                      <Calendar size={13} aria-hidden="true" /> {b.bookingDate}
                    </span>
                    {b.timeSlot?.startTime && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: tokens.spacing[1] }}>
                        <Clock size={13} aria-hidden="true" /> {b.timeSlot.startTime} - {b.timeSlot.endTime}
                      </span>
                    )}
                    <Badge
                      variant={isCash ? 'warning' : 'info'}
                      hideIcon
                      icon={isCash ? <Banknote size={12} aria-hidden="true" /> : <CreditCard size={12} aria-hidden="true" />}
                    >
                      {isCash ? 'Cash' : 'Online'}
                    </Badge>
                  </div>

                  <div style={{ display: 'flex', gap: tokens.spacing[2], alignItems: 'center', flexWrap: 'wrap' }}>
                    {b.status === 'REQUESTED' && (
                      <>
                        <Button
                          type="button"
                          variant="danger"
                          size="sm"
                          onClick={() => {
                            setRejectionError('');
                            setRejectingBookingId(b._id);
                          }}
                        >
                          Reject
                        </Button>
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          loading={processing}
                          onClick={() => handleAccept(b._id)}
                        >
                          Accept visit
                        </Button>
                      </>
                    )}

                    {b.status === 'ACCEPTED' && (
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={() => {
                          setStartingBookingId(b._id);
                          setOtpInput('');
                          setOtpError('');
                        }}
                        leftIcon={<Key size={14} aria-hidden="true" />}
                      >
                        Enter Start OTP
                      </Button>
                    )}

                    {b.status === 'IN_PROGRESS' && (
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        style={{ backgroundColor: tokens.colors.success, borderColor: tokens.colors.success }}
                        disabled={processing}
                        onClick={() => setConfirmCompleteId(b._id)}
                      >
                        Complete visit
                      </Button>
                    )}

                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setSelectedBookingModal(b)}
                      leftIcon={<Eye size={14} aria-hidden="true" />}
                    >
                      View details
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}

          {totalPages > 1 && (
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: tokens.spacing[3],
                paddingTop: tokens.spacing[2],
              }}
            >
              <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
                Showing {(currentPage - 1) * pageSize + 1} to{' '}
                {Math.min(currentPage * pageSize, filteredBookings.length)} of {filteredBookings.length} bookings
              </div>
              <div style={{ display: 'flex', gap: tokens.spacing[2], alignItems: 'center' }}>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={currentPage === 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  leftIcon={<ChevronLeft size={14} aria-hidden="true" />}
                >
                  Previous
                </Button>
                <span style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, padding: `0 ${tokens.spacing[2]}` }}>
                  {currentPage} / {totalPages}
                </span>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={currentPage === totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  rightIcon={<ChevronRight size={14} aria-hidden="true" />}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modal: Start Service OTP */}
      <Modal
        open={Boolean(startingBookingId)}
        onClose={() => !processing && setStartingBookingId(null)}
        title="Enter patient Start OTP"
        description="Ask the patient for the 4-digit OTP shown on their live tracking screen to start the visit"
        size="sm"
      >
        <form
          ref={otpFormRef}
          noValidate
          onSubmit={handleStartServiceSubmit}
          style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}
        >
          <div style={{ textAlign: 'center' }}>
            <Key size={32} color={tokens.colors.primary} style={{ margin: `0 auto ${tokens.spacing[2]}` }} aria-hidden="true" />
          </div>

          {otpError && (
            <div
              role="alert"
              style={{
                backgroundColor: tokens.colors.dangerBg,
                border: `1px solid ${tokens.colors.dangerBorder}`,
                color: tokens.colors.dangerText,
                padding: tokens.spacing[3],
                borderRadius: tokens.radius.sm,
                fontSize: tokens.fontSize.xs,
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                gap: tokens.spacing[2],
              }}
            >
              <AlertTriangle size={15} aria-hidden="true" />
              <span>{otpError}</span>
            </div>
          )}

          <Input
            id="start-otp-input"
            label="4-digit Start OTP"
            type="text"
            inputMode="numeric"
            maxLength={4}
            required
            autoFocus
            placeholder="0000"
            value={otpInput}
            onChange={(e) => {
              setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 4));
              if (otpError) setOtpError('');
            }}
            style={{
              textAlign: 'center',
              fontSize: tokens.fontSize.xl,
              letterSpacing: '0.35em',
              fontWeight: 700,
            }}
          />

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: tokens.spacing[2] }}>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setStartingBookingId(null)}
              disabled={processing}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              loading={processing}
              loadingText="Verifying..."
            >
              Verify and start
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Reject Reason */}
      <Modal
        open={Boolean(rejectingBookingId)}
        onClose={() => !processing && setRejectingBookingId(null)}
        title="Decline booking request"
        description="Select why you cannot accept this booking request"
        size="sm"
      >
        <form
          ref={rejectFormRef}
          noValidate
          onSubmit={handleRejectSubmit}
          style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}
        >
          <Select
            id="reject-reason"
            label="Reason"
            required
            value={rejectionReason}
            onChange={(e) => {
              setRejectionReason(e.target.value);
              if (rejectionError) setRejectionError('');
            }}
            error={rejectionError}
            options={[
              { value: 'Schedule unavailable', label: 'Schedule unavailable' },
              { value: 'Location too far / Outside service radius', label: 'Location too far / Outside service radius' },
              { value: 'Emergency medical situation', label: 'Emergency medical situation' },
              { value: 'Specialized equipment unavailable', label: 'Specialized equipment unavailable' },
              { value: 'Other', label: 'Other' },
            ]}
          />

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: tokens.spacing[2] }}>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setRejectingBookingId(null)}
              disabled={processing}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="danger"
              size="sm"
              loading={processing}
              loadingText="Declining..."
            >
              Confirm decline
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Booking Details & Map */}
      <Modal
        open={Boolean(selectedBookingModal)}
        onClose={() => setSelectedBookingModal(null)}
        title={selectedBookingModal?.serviceId?.name || 'Healthcare Booking'}
        description={selectedBookingModal ? `Booking #${selectedBookingModal.bookingNumber}` : undefined}
        size="md"
        footer={
          <Button type="button" variant="secondary" size="sm" onClick={() => setSelectedBookingModal(null)}>
            Close
          </Button>
        }
      >
        {selectedBookingModal && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4], fontSize: tokens.fontSize.sm }}>
            <Card padding="sm" style={{ backgroundColor: tokens.colors.surfaceSubtle }}>
              <div>
                <strong>Patient:</strong>{' '}
                {selectedBookingModal.customerDetails?.name || selectedBookingModal.customerId?.fullName || 'Patient'}
              </div>
              {selectedBookingModal.customerDetails?.phone && (
                <div style={{ color: tokens.colors.primary, fontWeight: 700, marginTop: tokens.spacing[1], display: 'flex', alignItems: 'center', gap: tokens.spacing[1] }}>
                  <Phone size={14} aria-hidden="true" />
                  <span>{selectedBookingModal.customerDetails.phone}</span>
                </div>
              )}
              <div style={{ color: tokens.colors.textMuted, marginTop: tokens.spacing[1], display: 'flex', alignItems: 'center', gap: tokens.spacing[1] }}>
                <Calendar size={14} aria-hidden="true" />
                <span>
                  {selectedBookingModal.bookingDate}{' '}
                  {selectedBookingModal.timeSlot?.startTime
                    ? `(${selectedBookingModal.timeSlot.startTime} - ${selectedBookingModal.timeSlot.endTime})`
                    : ''}
                </span>
              </div>
            </Card>

            <div>
              <div className="vit-eyebrow" style={{ marginBottom: tokens.spacing[1] }}>
                Destination address
              </div>
              <Card padding="sm">
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: tokens.spacing[2], fontWeight: 600 }}>
                  <MapPin size={16} color={tokens.colors.primary} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
                  <span>
                    {buildReadableAddress(selectedBookingModal.serviceAddress || {}).singleLine ||
                      selectedBookingModal.serviceAddress?.addressLine1 ||
                      'Doorstep destination'}
                  </span>
                </div>
              </Card>
            </div>

            {selectedBookingModal.serviceAddress?.latitude && selectedBookingModal.serviceAddress?.longitude && (
              <div>
                <ProviderDestinationMap
                  customerLat={selectedBookingModal.serviceAddress.latitude}
                  customerLng={selectedBookingModal.serviceAddress.longitude}
                  customerAddressLabel={selectedBookingModal.customerDetails?.name || 'Patient Destination'}
                  providerLat={providerCoords?.latitude}
                  providerLng={providerCoords?.longitude}
                  height="180px"
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  fullWidth
                  style={{ marginTop: tokens.spacing[2] }}
                  onClick={() => {
                    const lat = selectedBookingModal.serviceAddress?.latitude;
                    const lng = selectedBookingModal.serviceAddress?.longitude;
                    window.open(`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`, '_blank');
                  }}
                  leftIcon={<Compass size={14} aria-hidden="true" />}
                >
                  Open navigation in Google Maps
                </Button>
              </div>
            )}

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, 1fr)',
                gap: tokens.spacing[2],
                backgroundColor: tokens.colors.successBg,
                border: `1px solid ${tokens.colors.successBorder}`,
                padding: tokens.spacing[3],
                borderRadius: tokens.radius.md,
              }}
            >
              <div>
                <div className="vit-eyebrow" style={{ color: tokens.colors.successText }}>Gross bill</div>
                <div style={{ fontSize: tokens.fontSize.base, fontWeight: 700, color: tokens.colors.successText }}>
                  ₹{selectedBookingModal.pricing?.totalAmount || 0}
                </div>
              </div>
              <div>
                <div className="vit-eyebrow" style={{ color: tokens.colors.warningText }}>Platform fee</div>
                <div style={{ fontSize: tokens.fontSize.base, fontWeight: 700, color: tokens.colors.warningText }}>
                  -₹{getPlatformFee(selectedBookingModal)}
                </div>
              </div>
              <div>
                <div className="vit-eyebrow" style={{ color: tokens.colors.successText }}>Net payout</div>
                <div style={{ fontSize: tokens.fontSize.base, fontWeight: 700, color: tokens.colors.successText }}>
                  ₹{getProviderEarnings(selectedBookingModal)}
                </div>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Confirm Complete Visit Dialog */}
      <ConfirmDialog
        open={Boolean(confirmCompleteId)}
        onClose={() => !processing && setConfirmCompleteId(null)}
        onConfirm={handleConfirmCompleteService}
        title="Complete visit session?"
        message="Confirm that you have completed this treatment session with the patient."
        confirmLabel="Mark completed"
        cancelLabel="Cancel"
        loading={processing}
      />
    </div>
  );
};

export default ProviderBookingsPage;
