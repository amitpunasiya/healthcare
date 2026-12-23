import React, { useEffect, useState, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Booking } from '../types';
import { StatusBadge } from '../components/StatusBadge';
import { buildReadableAddress, calculateHaversineDistance } from '../utils/location';
import { ProviderDestinationMap } from '../components/ProviderDestinationMap';
import { NewBookingRequestPopup } from '../components/provider/NewBookingRequestPopup';
import { ProviderKpiModalType } from '../components/provider/ProviderSummaryCards';
import { ProviderKpiDetailModal } from '../components/provider/ProviderKpiDetailModal';
import { useProviderBookingAlerts } from '../hooks/useProviderBookingAlerts';
import {
  CheckCircle,
  AlertTriangle,
  ShieldCheck,
  Clock,
  Calendar,
  MapPin,
  Navigation,
  Compass,
  Eye,
  RefreshCw,
  X,
  Key,
  CheckCheck,
  List,
  CreditCard,
  Bell,
  Phone,
  ChevronRight,
  Wallet,
  Activity,
} from 'lucide-react';

export const ProviderDashboard: React.FC = () => {
  const { user, refreshUser, updateUser } = useAuth();
  const navigate = useNavigate();

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);

  // Provider Location State
  const [providerCoords, setProviderCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [locLoading, setLocLoading] = useState(false);

  // Detail Modal State
  const [selectedBookingModal, setSelectedBookingModal] = useState<Booking | null>(null);

  // Start Service OTP Modal State
  const [startingBookingId, setStartingBookingId] = useState<string | null>(null);
  const [otpInput, setOtpInput] = useState<string>('');
  const [otpError, setOtpError] = useState<string>('');

  // Analytics / Settlement State
  const [analyticsData, setAnalyticsData] = useState<any>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [cashPayables, setCashPayables] = useState<any[]>([]);
  const [cashSummary, setCashSummary] = useState<any>(null);
  const [activeKpiModal, setActiveKpiModal] = useState<ProviderKpiModalType | null>(null);

  // Pay Platform Fee Modal State
  const [showPayPlatformModal, setShowPayPlatformModal] = useState(false);
  const [payTxnRef, setPayTxnRef] = useState('');
  const [payProcessing, setPayProcessing] = useState(false);

  // Ready to Work Availability State (persisted in backend database)
  const [isAvailable, setIsAvailable] = useState<boolean>(true);
  const [availabilityLoading, setAvailabilityLoading] = useState<boolean>(false);
  const [availabilityAdvisory, setAvailabilityAdvisory] = useState<string>('');

  // Registration Progress & Verified Team Members State
  const [regBreakdown, setRegBreakdown] = useState<any>(null);
  const [verifiedTeamMembers, setVerifiedTeamMembers] = useState<any[]>([]);
  const [assigningBookingId, setAssigningBookingId] = useState<string | null>(null);

  useEffect(() => {
    const fetchRegBreakdown = async () => {
      try {
        const [regRes, teamRes] = await Promise.all([
          api.get('/providers/registration-progress').catch(() => null),
          api.get('/providers/team').catch(() => null),
        ]);
        if (regRes?.data?.success) {
          setRegBreakdown(regRes.data.breakdown);
        }
        if (teamRes?.data?.success) {
          const eligible = (teamRes.data.members || []).filter(
            (m: any) => m.isActive && m.verificationStatus === 'VERIFIED'
          );
          setVerifiedTeamMembers(eligible);
        }
      } catch (_) {}
    };
    fetchRegBreakdown();
  }, []);

  const handleAssignTeamMember = async (bookingId: string, teamMemberId: string) => {
    setAssigningBookingId(bookingId);
    try {
      const res = await api.post(`/bookings/${bookingId}/assign-team-member`, {
        teamMemberId: teamMemberId || 'SELF',
      });
      if (res.data?.success) {
        setBookings((prev) =>
          prev.map((bk) =>
            bk._id === bookingId
              ? { ...bk, assignedProfessional: res.data.assignedProfessional, assignedTeamMemberId: res.data.booking?.assignedTeamMemberId }
              : bk
          )
        );
      }
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to assign specialist');
    } finally {
      setAssigningBookingId(null);
    }
  };

  const [newRequestNotification, setNewRequestNotification] = useState<Booking | null>(null);
  const prevPendingCountRef = useRef<number>(0);
  const requestsSectionRef = useRef<HTMLDivElement>(null);

  const [countdownStr, setCountdownStr] = useState<string>('');

  // 24-Hour Settlement Deadline Live Countdown Ticker
  useEffect(() => {
    const updateCountdown = () => {
      const deadlineVal = analyticsData?.summary?.earliestDeadline || analyticsData?.earliestDeadline;
      if (!deadlineVal) {
        setCountdownStr('');
        return;
      }
      const deadline = new Date(deadlineVal).getTime();
      const now = Date.now();
      const diff = Math.floor((deadline - now) / 1000);
      if (diff <= 0) {
        setCountdownStr('Overdue');
      } else {
        const h = Math.floor(diff / 3600);
        const m = Math.floor((diff % 3600) / 60);
        const s = diff % 60;
        setCountdownStr(`${h}h ${m}m ${s}s left`);
      }
    };

    updateCountdown();
    const timer = setInterval(updateCountdown, 1000);
    return () => clearInterval(timer);
  }, [analyticsData?.summary?.earliestDeadline, analyticsData?.earliestDeadline]);

  const fetchAvailability = async () => {
    try {
      const res = await api.get('/provider/availability');
      if (res.data?.success) {
        if (res.data.isAvailable !== undefined) {
          setIsAvailable(Boolean(res.data.isAvailable));
        }
        if (res.data.verificationStatus && res.data.verificationStatus !== user?.verificationStatus) {
          updateUser({ verificationStatus: res.data.verificationStatus });
          if (refreshUser) refreshUser().catch(() => {});
        }
      }
    } catch (err) {
      console.warn('Failed to load provider availability from backend:', err);
    }
  };

  // Real-Time Socket Provider Booking Alerts Hook
  const {
    activePopupRequest,
    popupQueue,
    dismissActiveRequest,
    removeBookingFromAlerts,
    syncPendingBookings,
  } = useProviderBookingAlerts({
    enabled: Boolean(user && (user.role === 'PROVIDER' || user.role === 'ADMIN')),
    onRefreshNeeded: () => {
      fetchBookings();
      fetchAnalytics();
      fetchAvailability();
      if (refreshUser) refreshUser().catch(() => {});
    },
  });

  // Load persisted provider availability from backend database
  useEffect(() => {
    if (user && (user.role === 'PROVIDER' || user.role === 'ADMIN')) {
      fetchAvailability();
    }
  }, [user?.id, user?.verificationStatus]);

  // Persist Ready to Work toggle update in database
  const handleToggleAvailability = async (newVal: boolean) => {
    setAvailabilityLoading(true);
    const prevVal = isAvailable;
    setIsAvailable(newVal);
    try {
      const res = await api.patch('/provider/availability', { isAvailable: newVal });
      if (res.data?.success) {
        const confirmedVal = res.data.isAvailable !== undefined ? Boolean(res.data.isAvailable) : newVal;
        setIsAvailable(confirmedVal);
        const msg = res.data.message || (confirmedVal ? 'Ready to Work is ON — You can receive nearby requests' : 'Ready to Work is OFF — Booking requests paused');
        setAvailabilityAdvisory(msg);
        setTimeout(() => setAvailabilityAdvisory(''), 4500);
        fetchBookings();
      } else {
        throw new Error(res.data?.message || 'Failed to update availability');
      }
    } catch (err: any) {
      setIsAvailable(prevVal);
      alert(err.response?.data?.message || 'Unable to update availability. Please try again.');
    } finally {
      setAvailabilityLoading(false);
    }
  };

  const handleVerifySelf = async () => {
    try {
      const res = await api.post('/auth/verify-self');
      if (res.data.success) {
        if (refreshUser) await refreshUser();
        fetchBookings();
        fetchAnalytics();
        alert('Account verified successfully! You can now accept patient requests.');
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Auto-verification failed');
    }
  };

  const fetchBookings = async () => {
    try {
      const res = await api.get('/bookings/provider');
      if (res.data.success) {
        const fetchedBookings: Booking[] = res.data.bookings || [];
        setBookings(fetchedBookings);
        syncPendingBookings(fetchedBookings);

        // Check for new incoming request to trigger app alert popup
        const currentPending = fetchedBookings.filter(
          (b) => b.status === 'REQUESTED' || b.status === 'SEARCHING' || b.status === 'PENDING'
        );
        if (currentPending.length > prevPendingCountRef.current && currentPending.length > 0) {
          setNewRequestNotification(currentPending[0]);
        }
        prevPendingCountRef.current = currentPending.length;
      }
    } catch (err) {
      console.error('Failed to load bookings', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchAnalytics = async () => {
    setAnalyticsLoading(true);
    try {
      const [analyticsRes, payablesRes] = await Promise.all([
        api.get('/bookings/provider/analytics', { params: { range: 'today' } }),
        api.get('/settlements/cash-payables').catch(() => null),
      ]);
      if (analyticsRes.data?.success) {
        setAnalyticsData(analyticsRes.data);
      }
      if (payablesRes?.data?.success) {
        setCashPayables(payablesRes.data.cashSettlements || []);
        setCashSummary(payablesRes.data.summary || null);
      }
    } catch (err) {
      console.error('Failed to load provider analytics', err);
    } finally {
      setAnalyticsLoading(false);
    }
  };

  useEffect(() => {
    if (!user || (user.role !== 'PROVIDER' && user.role !== 'ADMIN')) return;
    fetchBookings();
    fetchAnalytics();
    const interval = setInterval(() => {
      fetchBookings();
      fetchAnalytics();
      if (user.verificationStatus !== 'VERIFIED') {
        fetchAvailability();
        if (refreshUser) refreshUser().catch(() => {});
      }
    }, 12000);
    return () => clearInterval(interval);
  }, [user?.id, user?.role, user?.verificationStatus]);

  const handlePayPlatformFeeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPayProcessing(true);
    try {
      const res = await api.post('/settlements/pay-platform-fee', {
        txnReference: payTxnRef.trim() || `PAY-PLATFORM-${Date.now()}`,
      });

      if (res.data.success) {
        alert(res.data.message || `Platform fee payment of ₹${res.data.totalAmountPaid} processed successfully! Platform due cleared.`);
        setShowPayPlatformModal(false);
        setPayTxnRef('');
        fetchAnalytics();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to process platform fee payment');
    } finally {
      setPayProcessing(false);
    }
  };

  const handleGetProviderLocation = () => {
    if (!navigator.geolocation) {
      alert('Geolocation is not supported by your browser.');
      return;
    }
    setLocLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setProviderCoords({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        });
        setLocLoading(false);
      },
      () => {
        setLocLoading(false);
        alert('Could not retrieve current location. Please grant location permissions.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleAcceptRequest = async (bookingId: string) => {
    if (user?.verificationStatus !== 'VERIFIED') {
      if (refreshUser) await refreshUser();
      await fetchAvailability();
      let latestStatus: string | undefined = user?.verificationStatus;
      try {
        const stored = localStorage.getItem('user');
        if (stored) latestStatus = JSON.parse(stored)?.verificationStatus || latestStatus;
      } catch {
        // ignore storage parse fallback
      }
      if (latestStatus !== 'VERIFIED') {
        alert('Your account is currently PENDING VERIFICATION. Account verification must be approved before accepting patient booking requests.');
        return null;
      }
    }
    setProcessingId(bookingId);
    try {
      const res = await api.patch(`/bookings/${bookingId}/accept`);
      if (res.data.success) {
        removeBookingFromAlerts(bookingId);
        setNewRequestNotification(null);
        await Promise.all([fetchBookings(), fetchAnalytics()]);
        if (selectedBookingModal && selectedBookingModal._id === bookingId) {
          setSelectedBookingModal(res.data.booking);
        }
        return res.data.booking;
      }
    } catch (err: any) {
      removeBookingFromAlerts(bookingId);
      await fetchBookings();
      await fetchAnalytics();
      throw err;
    } finally {
      setProcessingId(null);
    }
  };

  const handleMarkArrived = async (bookingId: string) => {
    setProcessingId(bookingId);
    try {
      const res = await api.patch(`/bookings/${bookingId}/arrived`);
      if (res.data?.success) {
        await fetchBookings();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Could not mark arrival.');
    } finally {
      setProcessingId(null);
    }
  };

  const handleRejectRequest = async (bookingId: string) => {
    setProcessingId(bookingId);
    try {
      const res = await api.patch(`/bookings/${bookingId}/reject`, {
        rejectionReason: 'Provider declined request',
      });
      if (res.data.success) {
        removeBookingFromAlerts(bookingId);
        setNewRequestNotification(null);
        await Promise.all([fetchBookings(), fetchAnalytics()]);
        if (selectedBookingModal && selectedBookingModal._id === bookingId) {
          setSelectedBookingModal(null);
        }
        return res.data;
      }
    } catch (err: any) {
      removeBookingFromAlerts(bookingId);
      await fetchBookings();
      await fetchAnalytics();
      throw err;
    } finally {
      setProcessingId(null);
    }
  };

  const handleStartServiceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!startingBookingId) return;
    setOtpError('');

    if (!/^\d{4}$/.test(otpInput.trim())) {
      const msg = 'Please enter a valid 4-digit numeric OTP.';
      setOtpError(msg);
      alert(msg);
      return;
    }

    setProcessingId(startingBookingId);
    try {
      const res = await api.patch(`/bookings/${startingBookingId}/start`, {
        otp: otpInput.trim(),
      });
      if (res.data.success) {
        setStartingBookingId(null);
        setOtpInput('');
        fetchBookings();
        fetchAnalytics();
        if (selectedBookingModal && selectedBookingModal._id === startingBookingId) {
          setSelectedBookingModal(res.data.booking);
        }
      }
    } catch (err: any) {
      setOtpError(err.response?.data?.message || 'Invalid OTP. Please check the 4-digit OTP provided by the patient.');
    } finally {
      setProcessingId(null);
    }
  };

  const handleCompleteService = async (id: string) => {
    if (!window.confirm('Are you sure you have finished all requested healthcare work for this session?')) return;
    setProcessingId(id);
    try {
      const res = await api.patch(`/bookings/${id}/complete`);
      if (res.data.success) {
        fetchBookings();
        fetchAnalytics();
        if (selectedBookingModal && selectedBookingModal._id === id) {
          setSelectedBookingModal(res.data.booking);
        }
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to complete service session.');
    } finally {
      setProcessingId(null);
    }
  };

  const openNavigation = (lat?: number, lng?: number, addressStr?: string) => {
    if (lat && lng) {
      window.open(`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`, '_blank');
    } else if (addressStr) {
      window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addressStr)}`, '_blank');
    } else {
      alert('Destination coordinates unavailable.');
    }
  };

  const summary = analyticsData?.summary || {};
  const filteredTodayList: any[] = analyticsData?.filteredAnalytics?.bookingsList || [];

  // Deduplicate bookings by _id and partition strictly into non-overlapping buckets
  const uniqueBookingsMap = new Map<string, Booking>();
  bookings.forEach((b) => {
    if (b?._id) uniqueBookingsMap.set(b._id, b);
  });
  const uniqueBookings = Array.from(uniqueBookingsMap.values());

  // 1. Incoming Booking Requests (ONLY pending/unaccepted requests)
  const pendingRequests = uniqueBookings.filter((b) =>
    ['REQUESTED', 'SEARCHING', 'PENDING'].includes(b.status)
  );

  // 2. Active Bookings (ONLY accepted/in-progress/payment-pending — NEVER completed/paid or pending)
  const ongoingActiveBookings = uniqueBookings.filter((b) =>
    ['ACCEPTED', 'IN_PROGRESS', 'PAYMENT_PENDING'].includes(b.status)
  );

  // 3. Completed Bookings (ONLY completed/paid — zero overlap with Active)
  const completedBookings = uniqueBookings.filter((b) =>
    ['COMPLETED', 'PAID'].includes(b.status)
  );

  const todayBookingsCount =
    typeof summary.todayBookings === 'number'
      ? summary.todayBookings
      : filteredTodayList.filter((b) => !b.isCancelled).length;

  const todayEarningsAmount =
    typeof summary.todayEarnings === 'number'
      ? summary.todayEarnings
      : analyticsData?.todayEarnings || 0;

  const todayPlatformCommission = analyticsData?.filteredAnalytics?.totalPlatformFee || 0;

  const totalPlatformDue =
    cashSummary?.totalPlatformFeeDue ??
    summary.totalPlatformAmountDue ??
    analyticsData?.totalPlatformAmountDue ??
    0;

  const isVerifiedProvider = user?.verificationStatus === 'VERIFIED';
  const specializationLabel =
    (typeof user?.profile?.category === 'object' ? user?.profile?.category?.name : '') ||
    user?.profile?.qualification ||
    'Healthcare Specialist';

  // Service-Specific Operational Labels (Part 3 Section 1)
  const resolveServiceSpecificConfig = (rawLabel: string) => {
    const norm = rawLabel.toLowerCase();
    if (norm.includes('physio')) {
      return {
        sectionTitle: 'Physiotherapy Operations',
        todayLabel: "Today's Physiotherapy Bookings",
        pendingLabel: 'Pending Physiotherapy Requests',
        activeLabel: 'Active Physiotherapy Sessions',
      };
    }
    if (norm.includes('occupational') || norm === 'ot' || norm.includes(' ot ')) {
      return {
        sectionTitle: 'Occupational Therapy Operations',
        todayLabel: "Today's OT Bookings",
        pendingLabel: 'Pending OT Requests',
        activeLabel: 'Active OT Sessions',
      };
    }
    if (norm.includes('elder') || norm.includes('caregiver') || norm.includes('adult')) {
      return {
        sectionTitle: 'Elder Care Operations',
        todayLabel: "Today's Elder Care Bookings",
        pendingLabel: 'Pending Elder Care Requests',
        activeLabel: 'Active Elder Care Services',
      };
    }
    return {
      sectionTitle: `${rawLabel} Operations`,
      todayLabel: "Today's Bookings",
      pendingLabel: 'Pending Requests',
      activeLabel: 'Active Sessions',
    };
  };

  const serviceConfig = resolveServiceSpecificConfig(specializationLabel);
  const todayCompletedCount = summary.todayCompletedBookings ?? filteredTodayList.filter((b) => b.isCompleted).length;
  const submittedPlatformAmount = cashSummary?.totalPlatformFeeSubmitted ?? summary.totalPlatformAmountSubmitted ?? 0;
  const verifiedPlatformAmount = cashSummary?.totalPlatformFeePaid ?? summary.totalPlatformAmountVerified ?? summary.totalPlatformAmountPaid ?? 0;
  const earliestDueDateText =
    cashSummary?.earliestDeadline || summary.earliestDeadline
      ? new Date(cashSummary?.earliestDeadline || summary.earliestDeadline).toLocaleString('en-IN', {
          day: 'numeric',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        })
      : 'No pending deadline';

  return (
    <div className="container" style={{ padding: '1rem 1rem 5rem', maxWidth: '1040px', margin: '0 auto' }}>
      {/* ==================================================
          1. PROVIDER DASHBOARD TOP BAR
          Provider Dashboard Heading, Provider Name, Specialization, PARTNER badge,
          Interactive ONLINE/OFFLINE Toggle, Verified Professional,
          GPS, Refresh, Bookings Shortcut.
          ================================================== */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '0.75rem',
          marginBottom: '1rem',
          paddingBottom: '0.85rem',
          borderBottom: '1px solid #e2e8f0',
        }}
      >
        <div>
          <div style={{ fontSize: '0.68rem', fontWeight: 800, color: '#0284c7', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '2px' }}>
            Provider Dashboard • {specializationLabel}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <h1
              style={{
                fontSize: '1.3rem',
                fontWeight: 900,
                color: '#0f172a',
                letterSpacing: '-0.02em',
                margin: 0,
                lineHeight: 1.2,
              }}
            >
              {user?.fullName || 'Healthcare Provider'}
            </h1>
            <span
              style={{
                fontSize: '0.65rem',
                fontWeight: 800,
                backgroundColor: '#e0f2fe',
                color: '#0369a1',
                padding: '0.15rem 0.5rem',
                borderRadius: '999px',
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
              }}
            >
              PARTNER
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', marginTop: '0.35rem', flexWrap: 'wrap' }}>
            {/* Prominent Interactive Online / Offline Availability Toggle */}
            <button
              type="button"
              onClick={() => handleToggleAvailability(!isAvailable)}
              disabled={availabilityLoading}
              title={isAvailable ? 'Click to switch to Offline' : 'Click to switch to Online (Ready to Work)'}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.5rem',
                backgroundColor: isAvailable ? '#16a34a' : '#475569',
                color: '#ffffff',
                padding: '0.35rem 0.85rem',
                borderRadius: '999px',
                fontSize: '0.8rem',
                fontWeight: 800,
                border: 'none',
                cursor: availabilityLoading ? 'wait' : 'pointer',
                boxShadow: isAvailable ? '0 0 12px rgba(22, 163, 74, 0.45)' : 'none',
                transition: 'all 0.2s ease',
              }}
            >
              <span
                style={{
                  width: '8px',
                  height: '8px',
                  borderRadius: '50%',
                  backgroundColor: isAvailable ? '#86efac' : '#cbd5e1',
                  boxShadow: isAvailable ? '0 0 6px #ffffff' : 'none',
                }}
              />
              <span>{availabilityLoading ? 'Updating...' : isAvailable ? '🟢 ONLINE (Ready to Work)' : '⚪ OFFLINE'}</span>
              <span style={{ fontSize: '0.7rem', opacity: 0.9, textDecoration: 'underline', marginLeft: '0.2rem' }}>
                {isAvailable ? 'Switch Offline' : 'Switch Online'}
              </span>
            </button>

            {/* Verification Status */}
            {user?.verificationStatus === 'VERIFIED' ? (
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  backgroundColor: '#f0fdf4',
                  border: '1px solid #bbf7d0',
                  padding: '0.15rem 0.55rem',
                  borderRadius: '999px',
                  fontSize: '0.75rem',
                  color: '#15803d',
                  fontWeight: 700,
                }}
              >
                <ShieldCheck size={14} color="#16a34a" /> Verified Professional
              </div>
            ) : (
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    backgroundColor: '#fffbeb',
                    border: '1px solid #fde68a',
                    padding: '0.15rem 0.55rem',
                    borderRadius: '999px',
                    fontSize: '0.75rem',
                    color: '#92400e',
                    fontWeight: 700,
                  }}
                >
                  <AlertTriangle size={13} color="#d97706" /> Verification Pending
                </span>
                {import.meta.env.DEV && (
                  <button
                    type="button"
                    onClick={handleVerifySelf}
                    style={{
                      border: 'none',
                      background: '#0284c7',
                      color: 'white',
                      borderRadius: '6px',
                      padding: '0.2rem 0.5rem',
                      fontSize: '0.7rem',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    ⚡ Instant Verify (Dev)
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Action Buttons: GPS, Refresh, Bookings Shortcut */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          <button
            type="button"
            onClick={handleGetProviderLocation}
            title="Update GPS Location"
            className="btn btn-outline btn-sm"
            style={{
              minHeight: '34px',
              padding: '0.3rem 0.65rem',
              fontSize: '0.78rem',
              borderRadius: '8px',
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
              fontWeight: 700,
            }}
          >
            <Navigation size={13} className={locLoading ? 'animate-spin' : ''} color="#0284c7" />
            <span>{providerCoords ? 'GPS Active' : 'GPS'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              fetchBookings();
              fetchAnalytics();
              fetchAvailability();
              if (refreshUser) refreshUser().catch(() => {});
            }}
            title="Refresh Data"
            className="btn btn-outline btn-sm"
            style={{
              minHeight: '34px',
              padding: '0.3rem 0.6rem',
              borderRadius: '8px',
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
              fontSize: '0.78rem',
              fontWeight: 700,
            }}
          >
            <RefreshCw size={13} className={analyticsLoading ? 'animate-spin' : ''} color="#475569" />
            <span>Refresh</span>
          </button>

          <Link
            to="/provider/bookings"
            className="btn btn-outline btn-sm"
            style={{
              minHeight: '34px',
              padding: '0.3rem 0.75rem',
              fontSize: '0.78rem',
              borderRadius: '8px',
              textDecoration: 'none',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
              backgroundColor: '#f8fafc',
            }}
          >
            <List size={14} color="#0284c7" />
            <span>Bookings</span>
          </Link>
        </div>
      </div>

      {/* ==================================================
          1.5. INCOMPLETE REGISTRATION PROMPT BANNER
          ================================================== */}
      {regBreakdown && (regBreakdown.progressPercentage < 100 || user?.verificationStatus !== 'VERIFIED') && (
        <div
          style={{
            backgroundColor: regBreakdown.progressPercentage === 100 ? '#f0fdf4' : '#fffaf5',
            border: regBreakdown.progressPercentage === 100 ? '1px solid #bbf7d0' : '1px solid #fed7aa',
            borderRadius: '12px',
            padding: '0.85rem 1.25rem',
            marginBottom: '0.85rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <ShieldCheck size={24} color={regBreakdown.progressPercentage === 100 ? '#16a34a' : '#ea580c'} />
            <div>
              <div style={{ fontWeight: 800, color: '#0f172a', fontSize: '0.9rem' }}>
                Complete Your Provider Registration ({regBreakdown.progressPercentage}%)
              </div>
              <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '1px' }}>
                {regBreakdown.progressPercentage === 100
                  ? 'Your profile is awaiting Admin Verification approval.'
                  : 'Complete the remaining steps to finish setting up your account and start accepting bookings.'}
              </div>
            </div>
          </div>

          <Link
            to={`/provider/complete-registration?step=${regBreakdown.firstIncompleteStep || 1}`}
            className="btn btn-primary btn-sm"
            style={{ fontWeight: 800, borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '4px' }}
          >
            <span>{regBreakdown.progressPercentage === 100 ? 'View Status' : 'Continue Registration'}</span>
            <ChevronRight size={14} />
          </Link>
        </div>
      )}

      {/* ==================================================
          2. RESTRICTION BANNER: OVERDUE CASH SETTLEMENT
          ================================================== */}
      {summary.isRestricted && (
        <div
          style={{
            backgroundColor: '#fef2f2',
            border: '2px solid #ef4444',
            borderRadius: '12px',
            padding: '0.85rem 1rem',
            marginBottom: '0.85rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem',
            boxShadow: '0 4px 6px -1px rgba(239, 68, 68, 0.1)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.65rem' }}>
            <AlertTriangle size={22} color="#dc2626" style={{ flexShrink: 0, marginTop: '2px' }} />
            <div>
              <div style={{ fontWeight: 800, color: '#991b1b', fontSize: '0.88rem' }}>
                Booking Requests Paused (Account Restricted)
              </div>
              <p style={{ margin: '0.15rem 0 0', fontSize: '0.76rem', color: '#b91c1c', lineHeight: 1.4 }}>
                {summary.restrictionReason ||
                  'Your platform cash settlement is overdue. Pay the outstanding amount to receive new booking requests again.'}
              </p>
              <div style={{ marginTop: '0.25rem', fontSize: '0.74rem', fontWeight: 700, color: '#7f1d1d' }}>
                Overdue Commission: ₹{summary.overdueAmount || summary.totalPlatformAmountDue || 0}
              </div>
            </div>
          </div>
          <button
            onClick={() => setShowPayPlatformModal(true)}
            className="btn btn-danger btn-sm"
            style={{ fontWeight: 800, whiteSpace: 'nowrap', padding: '0.45rem 0.9rem', fontSize: '0.78rem' }}
          >
            Pay Now
          </button>
        </div>
      )}

      {/* APPROACHING DEADLINE WARNING BANNER */}
      {!summary.isRestricted && summary.totalPlatformAmountDue > 0 && summary.earliestDeadline && (
        <div
          style={{
            backgroundColor: '#fffbeb',
            border: '1px solid #fde68a',
            borderRadius: '12px',
            padding: '0.75rem 1rem',
            marginBottom: '0.85rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <Clock size={19} color="#d97706" style={{ flexShrink: 0 }} />
            <div>
              <div style={{ fontWeight: 700, color: '#92400e', fontSize: '0.82rem' }}>
                24-Hour Cash Settlement Deadline Active
              </div>
              <p style={{ margin: '0.1rem 0 0', fontSize: '0.74rem', color: '#b45309' }}>
                Platform fee of ₹{summary.totalPlatformAmountDue} due in {countdownStr || '24 hours'}. Pay before expiry to avoid automatic booking restriction.
              </p>
            </div>
          </div>
          <button
            onClick={() => setShowPayPlatformModal(true)}
            className="btn btn-warning btn-sm"
            style={{ fontWeight: 700, whiteSpace: 'nowrap', fontSize: '0.75rem' }}
          >
            Pay Due
          </button>
        </div>
      )}

      {/* ==================================================
          3. PROMINENT AVAILABILITY STATUS CARD
          Ready to Work / Not Available toggle
          5 KM service radius indicator
          ================================================== */}
      <div
        style={{
          backgroundColor: 'white',
          borderRadius: '16px',
          padding: '1rem 1.25rem',
          marginBottom: '1rem',
          border: isAvailable ? '1.5px solid #86efac' : '1.5px solid #e2e8f0',
          boxShadow: isAvailable ? '0 4px 16px rgba(22, 163, 74, 0.08)' : '0 2px 8px rgba(0,0,0,0.04)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          transition: 'all 0.2s ease',
        }}
      >
        <div style={{ flex: 1, paddingRight: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <span
              style={{
                fontSize: '0.72rem',
                fontWeight: 800,
                color: '#64748b',
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
              }}
            >
              Availability Status
            </span>
            <span
              style={{
                fontSize: '0.68rem',
                fontWeight: 800,
                backgroundColor: isAvailable ? '#dcfce7' : '#f1f5f9',
                color: isAvailable ? '#15803d' : '#64748b',
                padding: '0.12rem 0.5rem',
                borderRadius: '999px',
              }}
            >
              📍 5 KM Service Radius Active
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.25rem' }}>
            <span
              style={{
                width: '10px',
                height: '10px',
                borderRadius: '50%',
                backgroundColor: isAvailable ? '#16a34a' : '#94a3b8',
                display: 'inline-block',
                boxShadow: isAvailable ? '0 0 10px #22c55e' : 'none',
              }}
            />
            <span
              style={{
                fontSize: '1.15rem',
                fontWeight: 800,
                color: isAvailable ? '#15803d' : '#475569',
              }}
            >
              {isAvailable ? 'Ready to Work' : 'Not Available (Offline)'}
            </span>
          </div>

          <p style={{ margin: '0.25rem 0 0', fontSize: '0.8rem', color: '#64748b' }}>
            {isAvailable
              ? 'When ON, you can receive nearby patient booking requests within your 5 KM service radius.'
              : 'When OFF, you will not receive new booking requests. Existing accepted bookings remain active.'}
          </p>

          {availabilityAdvisory && (
            <p style={{ margin: '0.35rem 0 0', fontSize: '0.75rem', color: '#0284c7', fontWeight: 700 }}>
              {availabilityAdvisory}
            </p>
          )}
        </div>

        {/* ON / OFF Switch */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.3rem' }}>
          <button
            type="button"
            role="switch"
            aria-checked={isAvailable}
            aria-label="Ready to Work"
            disabled={availabilityLoading}
            onClick={() => handleToggleAvailability(!isAvailable)}
            style={{
              position: 'relative',
              width: '60px',
              height: '32px',
              borderRadius: '999px',
              backgroundColor: isAvailable ? '#16a34a' : '#cbd5e1',
              border: 'none',
              cursor: availabilityLoading ? 'wait' : 'pointer',
              padding: '3px',
              transition: 'background-color 0.2s ease',
              display: 'flex',
              alignItems: 'center',
            }}
          >
            <span
              style={{
                display: 'block',
                width: '26px',
                height: '26px',
                borderRadius: '50%',
                backgroundColor: 'white',
                boxShadow: '0 2px 4px rgba(0,0,0,0.2)',
                transform: isAvailable ? 'translateX(28px)' : 'translateX(0)',
                transition: 'transform 0.2s ease',
              }}
            />
          </button>
          <span
            style={{
              fontSize: '0.78rem',
              fontWeight: 800,
              color: isAvailable ? '#16a34a' : '#64748b',
            }}
          >
            {isAvailable ? 'ON' : 'OFF'}
          </span>
        </div>
      </div>

      {/* ==================================================
          1. SERVICE-SPECIFIC SECTION (Physiotherapy / OT / Elder Care)
          Strictly matches Provider's registered service category
          ================================================== */}
      <section data-testid="section-service-specific" style={{ marginBottom: '1.25rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem' }}>
          <h2 style={{ fontSize: '0.96rem', fontWeight: 900, color: '#0f172a', margin: 0, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <Activity size={16} color="#2563eb" /> {serviceConfig.sectionTitle}
          </h2>
          <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#64748b' }}>Today (IST)</span>
        </div>
        <div className="provider-service-grid-3">
          <button
            type="button"
            data-testid="kpi-card-today-bookings"
            className="provider-kpi-card"
            onClick={() => setActiveKpiModal('today_bookings')}
            style={{ background: 'linear-gradient(180deg, #eff6ff 0%, #f8fbff 100%)', border: '1.5px solid #bfdbfe' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
              <div style={{ width: '36px', height: '36px', borderRadius: '10px', backgroundColor: '#dbeafe', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Calendar size={18} color="#2563eb" />
              </div>
              <ChevronRight size={15} color="#2563eb" />
            </div>
            <div>
              <div style={{ fontSize: '1.55rem', fontWeight: 900, color: '#1d4ed8', lineHeight: 1.1 }}>{todayBookingsCount}</div>
              <div style={{ fontSize: '0.82rem', fontWeight: 800, color: '#0f172a', marginTop: '4px', lineHeight: 1.25 }}>{serviceConfig.todayLabel}</div>
            </div>
          </button>

          <button
            type="button"
            data-testid="kpi-card-pending-bookings"
            className="provider-kpi-card"
            onClick={() => setActiveKpiModal('pending_bookings')}
            style={{ background: 'linear-gradient(180deg, #fff7ed 0%, #fffbf5 100%)', border: '1.5px solid #fed7aa' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
              <div style={{ width: '36px', height: '36px', borderRadius: '10px', backgroundColor: '#ffedd5', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Clock size={18} color="#ea580c" />
              </div>
              <ChevronRight size={15} color="#ea580c" />
            </div>
            <div>
              <div style={{ fontSize: '1.55rem', fontWeight: 900, color: '#c2410c', lineHeight: 1.1 }}>{pendingRequests.length}</div>
              <div style={{ fontSize: '0.82rem', fontWeight: 800, color: '#0f172a', marginTop: '4px', lineHeight: 1.25 }}>{serviceConfig.pendingLabel}</div>
            </div>
          </button>

          <button
            type="button"
            data-testid="kpi-card-active-sessions"
            className="provider-kpi-card"
            onClick={() => navigate('/provider/bookings')}
            style={{ background: 'linear-gradient(180deg, #f0f9ff 0%, #f8fcff 100%)', border: '1.5px solid #bae6fd' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
              <div style={{ width: '36px', height: '36px', borderRadius: '10px', backgroundColor: '#e0f2fe', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <ShieldCheck size={18} color="#0284c7" />
              </div>
              <ChevronRight size={15} color="#0284c7" />
            </div>
            <div>
              <div style={{ fontSize: '1.55rem', fontWeight: 900, color: '#0369a1', lineHeight: 1.1 }}>{ongoingActiveBookings.length}</div>
              <div style={{ fontSize: '0.82rem', fontWeight: 800, color: '#0f172a', marginTop: '4px', lineHeight: 1.25 }}>{serviceConfig.activeLabel}</div>
            </div>
          </button>
        </div>
      </section>

      {/* ==================================================
          2. TOTAL EARNINGS TODAY (PROMINENT GREEN CARD)
          Today's Total Earnings, Completed Bookings, Net Provider Earnings
          Click opens full Earnings Dashboard (/provider/earnings)
          ================================================== */}
      <section data-testid="section-today-earnings" style={{ marginBottom: '1.35rem' }}>
        <button
          type="button"
          data-testid="kpi-card-today-earnings"
          className="provider-kpi-card"
          onClick={() => navigate('/provider/earnings')}
          style={{
            background: 'linear-gradient(135deg, #ecfdf5 0%, #f0fdf4 60%, #dcfce7 100%)',
            border: '1.5px solid #86efac',
            padding: '1.15rem 1.25rem',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '1rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.95rem' }}>
            <div style={{ width: '48px', height: '48px', borderRadius: '14px', backgroundColor: '#16a34a', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, boxShadow: '0 4px 12px rgba(22, 163, 74, 0.25)' }}>
              <Wallet size={24} color="#ffffff" />
            </div>
            <div>
              <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#15803d', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Total Earnings Today
              </div>
              <div style={{ fontSize: '1.8rem', fontWeight: 900, color: '#047857', lineHeight: 1.1, marginTop: '2px' }}>
                ₹{Math.round(todayEarningsAmount).toLocaleString('en-IN')}
              </div>
              <div style={{ fontSize: '0.78rem', color: '#166534', fontWeight: 600, marginTop: '3px' }}>
                Net provider earnings after platform charges • {todayCompletedCount} Completed Booking{todayCompletedCount === 1 ? '' : 's'} Today
              </div>
            </div>
          </div>

          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', backgroundColor: '#ffffff', color: '#047857', padding: '0.5rem 0.9rem', borderRadius: '10px', fontSize: '0.8rem', fontWeight: 800, border: '1px solid #bbf7d0' }}>
            <span>Detailed Earnings</span>
            <ChevronRight size={15} />
          </div>
        </button>
      </section>

      {/* ==================================================
          3. CURRENT BOOKINGS (STRICTLY ACCEPTED / IN_PROGRESS / PAYMENT_PENDING)
          NEVER displays Completed/Paid bookings
          ================================================== */}
      <section data-testid="section-current-bookings" style={{ marginBottom: '1.4rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.7rem' }}>
          <h2 style={{ fontSize: '1.05rem', fontWeight: 900, color: '#0f172a', margin: 0, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Calendar size={17} color="#2563eb" /> Current Bookings
            <span
              style={{
                fontSize: '0.72rem',
                backgroundColor: '#dbeafe',
                color: '#1d4ed8',
                padding: '0.12rem 0.55rem',
                borderRadius: '999px',
                fontWeight: 800,
              }}
            >
              {ongoingActiveBookings.length} Active
            </span>
          </h2>
          <Link to="/provider/bookings" style={{ fontSize: '0.76rem', color: '#0284c7', fontWeight: 700, textDecoration: 'none' }}>
            All Bookings &rarr;
          </Link>
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: '1.75rem', color: '#64748b', fontSize: '0.82rem', backgroundColor: 'white', borderRadius: '16px', border: '1px solid #e2e8f0' }}>
            <RefreshCw size={20} className="animate-spin" style={{ margin: '0 auto 0.45rem', color: '#0284c7' }} />
            Loading current bookings...
          </div>
        ) : ongoingActiveBookings.length === 0 ? (
          <div
            className="card"
            style={{
              padding: '1.5rem 1.25rem',
              textAlign: 'center',
              backgroundColor: 'white',
              borderRadius: '16px',
              border: '1.5px dashed #cbd5e1',
              boxShadow: '0 2px 8px rgba(0,0,0,0.02)',
            }}
          >
            <ShieldCheck size={32} color="#16a34a" style={{ margin: '0 auto 0.45rem' }} />
            <h3 style={{ fontSize: '0.95rem', fontWeight: 800, color: '#1e293b', margin: 0 }}>
              No Current Active Visits
            </h3>
            <p style={{ color: '#64748b', fontSize: '0.78rem', margin: '0.25rem auto 0', maxWidth: '440px' }}>
              Accepted bookings and sessions currently in progress appear here with Google Maps navigation, OTP verification, and Start/Complete controls.
            </p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
            {ongoingActiveBookings.map((b) => {
              const isAccepted = b.status === 'ACCEPTED';
              const isInProgress = b.status === 'IN_PROGRESS';
              const isPaymentPending = b.status === 'PAYMENT_PENDING';

              const destAddressText =
                buildReadableAddress(b.serviceAddress || {}).singleLine ||
                b.serviceAddress?.addressLine1 ||
                `${b.serviceAddress?.city || 'Customer Address'}`;
              const destLat = b.serviceAddress?.latitude;
              const destLng = b.serviceAddress?.longitude;

              const distanceKm =
                providerCoords && destLat && destLng
                  ? calculateHaversineDistance(providerCoords.latitude, providerCoords.longitude, destLat, destLng)
                  : (b as any).distanceKm;

              return (
                <div
                  key={b._id}
                  className="card"
                  style={{
                    padding: '1.05rem 1.15rem',
                    borderRadius: '16px',
                    backgroundColor: 'white',
                    border: '1.5px solid #bfdbfe',
                    boxShadow: '0 4px 14px rgba(37, 99, 235, 0.06)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.55rem',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.45rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '0.8rem', fontWeight: 800, color: '#0284c7' }}>#{b.bookingNumber}</span>
                      <span style={{ fontSize: '0.68rem', backgroundColor: '#eff6ff', color: '#1d4ed8', padding: '0.12rem 0.45rem', borderRadius: '6px', fontWeight: 700 }}>
                        🏠 Home Visit
                      </span>
                      <span style={{ fontSize: '0.72rem', color: '#475569', fontWeight: 700 }}>
                        🕒 {b.bookingDate || 'Today'} • {b.timeSlot?.startTime || 'Scheduled'}
                      </span>
                    </div>
                    <StatusBadge status={b.status} />
                  </div>

                  <h3 style={{ fontSize: '1.05rem', fontWeight: 900, color: '#0f172a', margin: 0 }}>
                    {b.serviceId?.name || 'Healthcare Service'}
                  </h3>

                  <div style={{ fontSize: '0.84rem', color: '#1e293b', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <span>Patient: {b.customerDetails?.name || 'Patient'}</span>
                    {b.customerDetails?.phone && (
                      <a
                        href={`tel:${b.customerDetails.phone}`}
                        style={{ color: '#0284c7', display: 'inline-flex', alignItems: 'center', gap: '0.25rem', textDecoration: 'none' }}
                      >
                        • <Phone size={12} /> {b.customerDetails.phone}
                      </a>
                    )}
                  </div>

                  {/* Verified Team Member Assignment Bar (when Provider has verified team members) */}
                  {verifiedTeamMembers.length > 0 && ['ACCEPTED', 'IN_PROGRESS'].includes(b.status) && (
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '0.5rem',
                        flexWrap: 'wrap',
                        backgroundColor: '#f0f9ff',
                        border: '1px solid #bae6fd',
                        borderRadius: '10px',
                        padding: '0.5rem 0.75rem',
                        fontSize: '0.78rem',
                      }}
                    >
                      <span style={{ fontWeight: 800, color: '#0369a1' }}>
                        Visiting Specialist: {(b as any).assignedProfessional?.fullName || 'Myself (Primary Provider)'}
                      </span>
                      <select
                        disabled={assigningBookingId === b._id}
                        value={(b as any).assignedTeamMemberId || 'SELF'}
                        onChange={(e) => handleAssignTeamMember(b._id, e.target.value)}
                        style={{
                          padding: '0.28rem 0.55rem',
                          borderRadius: '8px',
                          border: '1px solid #7dd3fc',
                          backgroundColor: '#ffffff',
                          fontSize: '0.76rem',
                          fontWeight: 700,
                          color: '#0f172a',
                        }}
                      >
                        <option value="SELF">Myself (Primary Provider)</option>
                        {verifiedTeamMembers.map((tm) => (
                          <option key={tm._id} value={tm._id}>
                            {tm.fullName} — {tm.qualification} ({tm.category})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      backgroundColor: '#f8fafc',
                      padding: '0.5rem 0.75rem',
                      borderRadius: '10px',
                      fontSize: '0.78rem',
                      gap: '0.5rem',
                      border: '1px solid #e2e8f0',
                      flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flex: 1, minWidth: '180px' }}>
                      <MapPin size={14} color="#0284c7" style={{ flexShrink: 0 }} />
                      <span style={{ color: '#475569' }}>{destAddressText}</span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexShrink: 0 }}>
                      {distanceKm !== undefined && (
                        <span style={{ fontSize: '0.7rem', backgroundColor: '#dcfce7', color: '#15803d', fontWeight: 800, padding: '0.14rem 0.45rem', borderRadius: '999px' }}>
                          📍 {distanceKm} km
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => openNavigation(destLat, destLng, destAddressText)}
                        style={{
                          border: 'none',
                          background: '#0284c7',
                          color: '#ffffff',
                          padding: '0.28rem 0.65rem',
                          borderRadius: '8px',
                          fontSize: '0.72rem',
                          fontWeight: 800,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.25rem',
                        }}
                      >
                        <Navigation size={12} /> Google Maps
                      </button>
                    </div>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      borderTop: '1px solid #f1f5f9',
                      paddingTop: '0.6rem',
                      gap: '0.5rem',
                      flexWrap: 'wrap',
                    }}
                  >
                    <div>
                      <span style={{ fontSize: '0.62rem', color: '#64748b', fontWeight: 800, textTransform: 'uppercase', display: 'block' }}>
                        Booking Fare
                      </span>
                      <span style={{ fontSize: '1.12rem', fontWeight: 900, color: '#0f172a' }}>
                        ₹{b.pricing?.totalAmount || 0}
                      </span>
                    </div>

                    <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={() => setSelectedBookingModal(b)}
                        className="btn btn-outline btn-sm"
                        style={{ borderRadius: '9px', fontSize: '0.76rem', padding: '0.32rem 0.7rem', minHeight: '34px', fontWeight: 700 }}
                      >
                        <Eye size={13} /> Details
                      </button>

                      {isAccepted && !(b as any).providerArrivedAt && (
                        <button
                          type="button"
                          onClick={() => handleMarkArrived(b._id)}
                          disabled={processingId === b._id}
                          className="btn btn-outline btn-sm"
                          style={{ borderRadius: '9px', fontWeight: 800, fontSize: '0.76rem', padding: '0.32rem 0.75rem', minHeight: '34px', borderColor: '#0284c7', color: '#0369a1' }}
                        >
                          <MapPin size={13} /> Mark Arrived
                        </button>
                      )}

                      {isAccepted && (b as any).providerArrivedAt && (
                        <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#15803d', backgroundColor: '#dcfce7', padding: '0.26rem 0.6rem', borderRadius: '8px' }}>
                          ✓ Arrived at Location
                        </span>
                      )}

                      {isAccepted && (
                        <button
                          type="button"
                          onClick={() => {
                            setStartingBookingId(b._id);
                            setOtpInput('');
                            setOtpError('');
                          }}
                          disabled={processingId === b._id}
                          className="btn btn-primary btn-sm"
                          style={{ borderRadius: '9px', fontWeight: 800, fontSize: '0.76rem', padding: '0.32rem 0.85rem', minHeight: '34px' }}
                        >
                          <Key size={13} /> Verify OTP & Start Service
                        </button>
                      )}

                      {isInProgress && (
                        <button
                          type="button"
                          onClick={() => handleCompleteService(b._id)}
                          disabled={processingId === b._id}
                          className="btn btn-success btn-sm"
                          style={{ borderRadius: '9px', fontWeight: 800, fontSize: '0.76rem', padding: '0.32rem 0.85rem', minHeight: '34px' }}
                        >
                          <CheckCheck size={13} /> Complete Service
                        </button>
                      )}

                      {isPaymentPending && (
                        <span style={{ fontSize: '0.74rem', fontWeight: 800, color: '#ea580c', backgroundColor: '#ffedd5', padding: '0.28rem 0.65rem', borderRadius: '8px' }}>
                          Awaiting Patient Payment
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* ==================================================
          4. PAYMENT DUE (PROMINENT RED/ORANGE CARD)
          Total Platform Charges Due, Pending, Submitted, Verified & Due Date
          Click opens complete due payment history & settlement modal
          ================================================== */}
      <section data-testid="section-payment-due" style={{ marginBottom: '1.4rem' }}>
        <button
          type="button"
          data-testid="kpi-card-due-payment"
          className="provider-kpi-card"
          onClick={() => setActiveKpiModal('due_payment')}
          style={{
            background: totalPlatformDue > 0
              ? 'linear-gradient(135deg, #fef2f2 0%, #fff7ed 100%)'
              : 'linear-gradient(135deg, #fffaf5 0%, #fef2f2 100%)',
            border: totalPlatformDue > 0 ? '1.5px solid #fca5a5' : '1.5px solid #fed7aa',
            padding: '1.05rem 1.25rem',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', flexWrap: 'wrap', gap: '0.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
              <div style={{ width: '44px', height: '44px', borderRadius: '12px', backgroundColor: totalPlatformDue > 0 ? '#dc2626' : '#ea580c', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <CreditCard size={22} color="#ffffff" />
              </div>
              <div>
                <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#b91c1c', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Payment Due (Platform Charges)
                </div>
                <div style={{ fontSize: '1.55rem', fontWeight: 900, color: totalPlatformDue > 0 ? '#dc2626' : '#0f172a', lineHeight: 1.15 }}>
                  ₹{Math.round(totalPlatformDue).toLocaleString('en-IN')}
                </div>
              </div>
            </div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', backgroundColor: '#ffffff', color: '#dc2626', padding: '0.45rem 0.85rem', borderRadius: '10px', fontSize: '0.78rem', fontWeight: 800, border: '1px solid #fecaca' }}>
              <span>{totalPlatformDue > 0 ? 'Pay & History' : 'Payment History'}</span>
              <ChevronRight size={15} />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '0.5rem', width: '100%', marginTop: '0.4rem' }}>
            <div style={{ backgroundColor: '#ffffff', borderRadius: '10px', padding: '0.5rem 0.65rem', border: '1px solid #fee2e2' }}>
              <div style={{ fontSize: '0.64rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>Pending</div>
              <div style={{ fontSize: '0.9rem', fontWeight: 900, color: '#dc2626' }}>₹{Math.round(totalPlatformDue)}</div>
            </div>
            <div style={{ backgroundColor: '#ffffff', borderRadius: '10px', padding: '0.5rem 0.65rem', border: '1px solid #e0f2fe' }}>
              <div style={{ fontSize: '0.64rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>Submitted</div>
              <div style={{ fontSize: '0.9rem', fontWeight: 900, color: '#0369a1' }}>₹{Math.round(submittedPlatformAmount)}</div>
            </div>
            <div style={{ backgroundColor: '#ffffff', borderRadius: '10px', padding: '0.5rem 0.65rem', border: '1px solid #dcfce7' }}>
              <div style={{ fontSize: '0.64rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>Verified</div>
              <div style={{ fontSize: '0.9rem', fontWeight: 900, color: '#15803d' }}>₹{Math.round(verifiedPlatformAmount)}</div>
            </div>
            <div style={{ backgroundColor: '#ffffff', borderRadius: '10px', padding: '0.5rem 0.65rem', border: '1px solid #fed7aa' }}>
              <div style={{ fontSize: '0.64rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>Due Date</div>
              <div style={{ fontSize: '0.76rem', fontWeight: 800, color: '#c2410c', marginTop: '2px' }}>{earliestDueDateText}</div>
            </div>
          </div>
        </button>
      </section>

      {/* ==================================================
          5. INCOMING BOOKING REQUESTS
          Patient Name, Service, Distance, Requested Time, Estimated Provider Earning, Accept & Reject
          ================================================== */}
      <section ref={requestsSectionRef} data-testid="section-incoming-requests" style={{ marginBottom: '1.5rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.7rem' }}>
          <h2 style={{ fontSize: '1.05rem', fontWeight: 900, color: '#0f172a', margin: 0, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Bell size={17} color="#ea580c" /> Incoming Booking Requests
            <span
              style={{
                fontSize: '0.72rem',
                backgroundColor: pendingRequests.length > 0 ? '#ffedd5' : '#f1f5f9',
                color: pendingRequests.length > 0 ? '#c2410c' : '#64748b',
                padding: '0.12rem 0.55rem',
                borderRadius: '999px',
                fontWeight: 800,
              }}
            >
              {pendingRequests.length} Pending
            </span>
          </h2>
          {pendingRequests.length > 0 && (
            <button
              type="button"
              onClick={() => setActiveKpiModal('pending_bookings')}
              style={{ fontSize: '0.76rem', fontWeight: 800, color: '#ea580c', cursor: 'pointer', background: 'none', border: 'none' }}
            >
              View All &rarr;
            </button>
          )}
        </div>

        {/* Provider Acceptance & Visit Policy Reminder */}
        <div
          data-testid="provider-booking-policy-strip"
          style={{
            backgroundColor: '#f8fafc',
            border: '1px solid #cbd5e1',
            borderRadius: '12px',
            padding: '0.7rem 0.95rem',
            marginBottom: '0.75rem',
            fontSize: '0.77rem',
            color: '#334155',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.5rem',
          }}
        >
          <span>
            <strong>Partner Policy Reminder:</strong> Accept only bookings you can fulfill on time, arrive at the patient’s registered location, verify Start OTP, and never mark service completed early.
          </span>
          <Link to="/provider/policies" style={{ color: '#0284c7', fontWeight: 800, textDecoration: 'underline', whiteSpace: 'nowrap' }}>
            Provider Policies →
          </Link>
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: '1.75rem', color: '#64748b', fontSize: '0.82rem', backgroundColor: 'white', borderRadius: '16px', border: '1px solid #e2e8f0' }}>
            <RefreshCw size={20} className="animate-spin" style={{ margin: '0 auto 0.45rem', color: '#ea580c' }} />
            Checking incoming booking requests...
          </div>
        ) : pendingRequests.length === 0 ? (
          <div
            className="card"
            style={{
              padding: '1.5rem 1.25rem',
              textAlign: 'center',
              backgroundColor: 'white',
              borderRadius: '16px',
              border: '1.5px dashed #fed7aa',
              boxShadow: '0 2px 8px rgba(0,0,0,0.02)',
            }}
          >
            <Clock size={30} color={isAvailable ? '#ea580c' : '#94a3b8'} style={{ margin: '0 auto 0.45rem' }} />
            <h3 style={{ fontSize: '0.95rem', fontWeight: 800, color: '#1e293b', margin: 0 }}>
              {isAvailable ? 'No Pending Incoming Requests' : 'You are Currently Offline'}
            </h3>
            <p style={{ color: '#64748b', fontSize: '0.78rem', margin: '0.25rem auto 0', maxWidth: '460px' }}>
              {isAvailable
                ? 'New patient booking requests within your 5 KM radius will appear here instantly in real time.'
                : 'Turn your ONLINE / Ready to Work switch ON above to receive new patient requests.'}
            </p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
            {pendingRequests.map((b) => {
              const destAddressText =
                buildReadableAddress(b.serviceAddress || {}).singleLine ||
                b.serviceAddress?.addressLine1 ||
                `${b.serviceAddress?.city || 'Patient Location'}`;
              const destLat = b.serviceAddress?.latitude;
              const destLng = b.serviceAddress?.longitude;
              const distanceKm =
                providerCoords && destLat && destLng
                  ? calculateHaversineDistance(providerCoords.latitude, providerCoords.longitude, destLat, destLng)
                  : (b as any).distanceKm;
              const patientGender = (b.customerDetails as any)?.gender || (b as any).patientGender;
              const estEarning =
                (b.pricing as any)?.providerAmount ||
                (b.pricing as any)?.providerEarning ||
                Math.round((b.pricing?.totalAmount || 0) * 0.9);

              return (
                <div
                  key={b._id}
                  className="card"
                  style={{
                    padding: '1rem 1.15rem',
                    borderRadius: '16px',
                    backgroundColor: '#fffcf7',
                    border: '1.5px solid #fed7aa',
                    boxShadow: '0 4px 14px rgba(234, 88, 12, 0.08)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.55rem',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '0.74rem', fontWeight: 900, backgroundColor: '#ffedd5', color: '#c2410c', padding: '0.15rem 0.5rem', borderRadius: '6px' }}>
                        NEW REQUEST
                      </span>
                      <span style={{ fontSize: '0.78rem', fontWeight: 800, color: '#0284c7' }}>#{b.bookingNumber}</span>
                    </div>
                    <StatusBadge status={b.status} />
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem', flexWrap: 'wrap' }}>
                    <div>
                      <h3 style={{ fontSize: '1.05rem', fontWeight: 900, color: '#0f172a', margin: 0 }}>
                        {b.serviceId?.name || 'Healthcare Service'}
                      </h3>
                      <div style={{ fontSize: '0.82rem', color: '#334155', fontWeight: 700, marginTop: '0.2rem', display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                        <span>Patient: {b.customerDetails?.name || 'Patient'}</span>
                        {patientGender && (
                          <span style={{ fontSize: '0.72rem', backgroundColor: '#f1f5f9', color: '#475569', padding: '0.1rem 0.45rem', borderRadius: '999px', fontWeight: 700 }}>
                            {patientGender}
                          </span>
                        )}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <span style={{ fontSize: '0.64rem', fontWeight: 800, color: '#047857', textTransform: 'uppercase', display: 'block' }}>
                        Est. Earning
                      </span>
                      <span style={{ fontSize: '1.2rem', fontWeight: 900, color: '#059669' }}>₹{estEarning}</span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', fontSize: '0.78rem', color: '#475569', backgroundColor: '#ffffff', padding: '0.55rem 0.75rem', borderRadius: '10px', border: '1px solid #f1f5f9' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', flex: '1 1 220px' }}>
                      <MapPin size={13} color="#0284c7" style={{ flexShrink: 0 }} />
                      <span>{destAddressText}</span>
                    </span>
                    {distanceKm !== undefined && (
                      <span style={{ fontSize: '0.72rem', backgroundColor: '#dcfce7', color: '#15803d', fontWeight: 800, padding: '0.12rem 0.5rem', borderRadius: '999px' }}>
                        📍 {distanceKm} km
                      </span>
                    )}
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontWeight: 700, color: '#334155' }}>
                      <Calendar size={13} color="#ea580c" />
                      {b.bookingDate || 'Today'} • {b.timeSlot?.startTime || 'Scheduled'}
                    </span>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.15rem', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      onClick={() => setSelectedBookingModal(b)}
                      className="btn btn-outline btn-sm"
                      style={{ borderRadius: '10px', fontSize: '0.78rem', minHeight: '36px', fontWeight: 700 }}
                    >
                      <Eye size={14} /> Details
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRejectRequest(b._id)}
                      disabled={processingId === b._id}
                      className="btn btn-danger btn-sm"
                      style={{ borderRadius: '10px', fontWeight: 800, fontSize: '0.78rem', minHeight: '36px', padding: '0.35rem 0.9rem' }}
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAcceptRequest(b._id)}
                      disabled={processingId === b._id || !isVerifiedProvider}
                      title={!isVerifiedProvider ? 'Admin verification is required before accepting bookings' : 'Accept booking request'}
                      className="btn btn-success btn-sm"
                      style={{
                        borderRadius: '10px',
                        fontWeight: 800,
                        fontSize: '0.78rem',
                        minHeight: '36px',
                        padding: '0.35rem 1.05rem',
                        opacity: !isVerifiedProvider ? 0.55 : 1,
                        cursor: !isVerifiedProvider ? 'not-allowed' : 'pointer',
                      }}
                    >
                      <CheckCircle size={14} /> {isVerifiedProvider ? 'Accept Request' : 'Verify to Accept'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* KPI Click Detail Modal (Today's Bookings, Today's Earnings, Pending Requests, Due Payment) */}
      <ProviderKpiDetailModal
        modalType={activeKpiModal}
        onClose={() => setActiveKpiModal(null)}
        todayBookingsList={filteredTodayList}
        todayEarningsTotal={todayEarningsAmount}
        todayPlatformCommission={todayPlatformCommission}
        pendingRequests={pendingRequests}
        cashPayables={cashPayables}
        cashSummary={cashSummary}
        providerCoords={providerCoords}
        isVerifiedProvider={isVerifiedProvider}
        processingId={processingId}
        onAcceptRequest={handleAcceptRequest}
        onRejectRequest={handleRejectRequest}
        onOpenPayDue={() => setShowPayPlatformModal(true)}
        onGoToEarnings={() => navigate('/provider/earnings')}
        onGoToBookings={() => navigate('/provider/bookings')}
      />

      {/* ==================================================
          5.5. RECENT COMPLETED BOOKINGS
          ================================================== */}
      {completedBookings.length > 0 && (
        <section style={{ marginBottom: '1.5rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.65rem' }}>
            <h2 style={{ fontSize: '1rem', fontWeight: 800, color: '#0f172a', margin: 0, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <CheckCheck size={16} color="#16a34a" /> Recent Completed Bookings
              <span style={{ fontSize: '0.72rem', backgroundColor: '#dcfce7', color: '#15803d', padding: '0.1rem 0.45rem', borderRadius: '999px', fontWeight: 800 }}>
                {completedBookings.length}
              </span>
            </h2>
            <Link to="/provider/bookings" style={{ fontSize: '0.76rem', color: '#0284c7', fontWeight: 700, textDecoration: 'none' }}>
              View All &rarr;
            </Link>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
            {completedBookings.slice(0, 5).map((b) => (
              <div
                key={b._id}
                className="card"
                onClick={() => setSelectedBookingModal(b)}
                style={{
                  padding: '0.75rem 1rem',
                  borderRadius: '12px',
                  backgroundColor: 'white',
                  border: '1px solid #e2e8f0',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '0.75rem',
                  cursor: 'pointer',
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '0.88rem', fontWeight: 800, color: '#0f172a' }}>
                    {b.serviceId?.name || 'Healthcare Service'}
                  </div>
                  <div style={{ fontSize: '0.76rem', color: '#64748b' }}>
                    Patient: {b.customerDetails?.name || 'Patient'} • #{b.bookingNumber}
                  </div>
                </div>
                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                  <div style={{ fontSize: '0.92rem', fontWeight: 900, color: '#15803d' }}>
                    ₹{(b.pricing as any)?.providerEarning || b.pricing?.totalAmount || 0}
                  </div>
                  <StatusBadge status={b.status} />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ==================================================
          6. REAL-TIME BOOKING REQUEST POPUP MODAL
          Instant popup when new patient request arrives
          Displays service, distance, location, fare, patient details
          Accept and Reject buttons
          ================================================== */}
      <NewBookingRequestPopup
        request={activePopupRequest}
        queueCount={popupQueue.length}
        onAccept={handleAcceptRequest}
        onReject={handleRejectRequest}
        onClose={dismissActiveRequest}
        onViewDetails={(req) => setSelectedBookingModal(req)}
      />

      {/* PERSISTENT INCOMING REQUEST NOTIFICATION BANNER (When Popup is Closed/Deferred) */}
      {newRequestNotification && !activePopupRequest && (
        <div
          style={{
            backgroundColor: '#0f172a',
            color: 'white',
            borderRadius: '14px',
            padding: '0.75rem 1rem',
            marginBottom: '1rem',
            boxShadow: '0 8px 20px rgba(15, 23, 42, 0.25)',
            border: '2px solid #38bdf8',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', overflow: 'hidden' }}>
            <Bell size={18} color="#38bdf8" style={{ flexShrink: 0 }} />
            <div style={{ overflow: 'hidden' }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 800, color: '#38bdf8' }}>
                ⚡ NEW REQUEST #{newRequestNotification.bookingNumber}
              </div>
              <div style={{ fontSize: '0.74rem', color: '#cbd5e1', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {newRequestNotification.serviceId?.name || 'Healthcare Visit'} (₹{newRequestNotification.pricing?.totalAmount})
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '0.4rem', flexShrink: 0 }}>
            <button
              type="button"
              onClick={() => handleAcceptRequest(newRequestNotification._id)}
              disabled={processingId === newRequestNotification._id}
              className="btn btn-success btn-sm"
              style={{ borderRadius: '8px', fontWeight: 800, fontSize: '0.75rem', padding: '0.3rem 0.7rem' }}
            >
              Accept
            </button>
            <button
              type="button"
              onClick={() => setNewRequestNotification(null)}
              style={{ background: 'transparent', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: '0.3rem' }}
            >
              <X size={18} />
            </button>
          </div>
        </div>
      )}

      {/* ==================================================
          7. MODAL: PAY PLATFORM AMOUNT DUE
          Opens when clicking the Platform Due card
          ================================================== */}
      {showPayPlatformModal && (
        <div className="modal-overlay" onClick={() => setShowPayPlatformModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '420px', padding: '1.5rem', borderRadius: '20px', width: '92%' }}>
            <div style={{ textAlign: 'center', marginBottom: '1rem' }}>
              <CreditCard size={36} color="#dc2626" style={{ margin: '0 auto 0.4rem' }} />
              <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: '#0f172a' }}>Platform Fee Settlement</h3>
              <p style={{ color: '#64748b', fontSize: '0.78rem', marginTop: '0.2rem' }}>
                Outstanding Vitlojas commission accumulated from patient cash visits.
              </p>
            </div>

            <div style={{ backgroundColor: summary.isRestricted ? '#fef2f2' : '#fffbeb', border: summary.isRestricted ? '1px solid #fecaca' : '1px solid #fde68a', padding: '1rem', borderRadius: '14px', marginBottom: '1rem', textAlign: 'center' }}>
              <div style={{ display: 'flex', justifyContent: 'center', gap: '0.5rem', marginBottom: '0.35rem' }}>
                <span className={`badge ${summary.isRestricted ? 'badge-danger' : 'badge-warning'}`} style={{ fontSize: '0.68rem', fontWeight: 800 }}>
                  {summary.isRestricted ? 'STATUS: OVERDUE (RESTRICTED)' : 'STATUS: DUE (ACTIVE)'}
                </span>
                {countdownStr && (
                  <span className="badge" style={{ fontSize: '0.68rem', fontWeight: 700, backgroundColor: '#f1f5f9', color: '#475569' }}>
                    {countdownStr}
                  </span>
                )}
              </div>
              <span style={{ fontSize: '0.7rem', fontWeight: 800, color: summary.isRestricted ? '#991b1b' : '#92400e', textTransform: 'uppercase' }}>
                AMOUNT DUE TO CAREPULSE
              </span>
              <div style={{ fontSize: '2rem', fontWeight: 900, color: summary.isRestricted ? '#dc2626' : '#d97706', margin: '0.2rem 0' }}>
                ₹{summary.totalPlatformAmountDue || 0}
              </div>
              {summary.earliestDeadline && (
                <div style={{ fontSize: '0.74rem', color: '#64748b', marginTop: '0.25rem' }}>
                  Deadline: <strong style={{ color: summary.isRestricted ? '#dc2626' : '#334155' }}>{new Date(summary.earliestDeadline).toLocaleString()}</strong>
                </div>
              )}
              {summary.isRestricted && (
                <div style={{ fontSize: '0.75rem', color: '#b91c1c', fontWeight: 700, marginTop: '0.35rem', padding: '0.35rem', backgroundColor: '#fee2e2', borderRadius: '8px' }}>
                  Paying clears the overdue fee and restores booking eligibility immediately!
                </div>
              )}
            </div>

            <form onSubmit={handlePayPlatformFeeSubmit}>
              <div className="form-group" style={{ marginBottom: '1rem' }}>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, marginBottom: '0.3rem', display: 'block' }}>
                  UPI / Bank Transaction Reference (Optional):
                </label>
                <input
                  type="text"
                  placeholder="e.g. UPI-TXN-984712039"
                  value={payTxnRef}
                  onChange={(e) => setPayTxnRef(e.target.value)}
                  className="form-input"
                  style={{ borderRadius: '8px', fontSize: '0.82rem' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button type="button" onClick={() => setShowPayPlatformModal(false)} className="btn btn-outline btn-sm" style={{ borderRadius: '8px' }}>
                  Cancel
                </button>
                <button type="submit" disabled={payProcessing} className="btn btn-danger btn-sm" style={{ fontWeight: 800, borderRadius: '8px' }}>
                  {payProcessing ? 'Submitting...' : 'Pay & Clear Due'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================
          8. MODAL: START SERVICE OTP VERIFICATION
          Arrived (OTP) verification modal
          ================================================== */}
      {startingBookingId && (
        <div className="modal-overlay" onClick={() => setStartingBookingId(null)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '380px', padding: '1.5rem', borderRadius: '20px', width: '92%' }}>
            <div style={{ textAlign: 'center', marginBottom: '1rem' }}>
              <Key size={34} color="#0284c7" style={{ margin: '0 auto 0.4rem' }} />
              <h3 style={{ fontSize: '1.2rem', fontWeight: 800 }}>Enter Patient OTP</h3>
              <p style={{ color: '#64748b', fontSize: '0.78rem', marginTop: '0.2rem' }}>
                Enter the 4-digit OTP shown on the patient's live tracking screen upon your arrival.
              </p>
            </div>

            {otpError && (
              <div style={{ backgroundColor: '#fee2e2', color: '#991b1b', padding: '0.55rem', borderRadius: '8px', marginBottom: '0.85rem', fontSize: '0.78rem' }}>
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
                style={{ textAlign: 'center', fontSize: '1.6rem', letterSpacing: '0.3em', fontWeight: 800, borderRadius: '12px', marginBottom: '1.1rem' }}
              />

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button type="button" onClick={() => setStartingBookingId(null)} className="btn btn-outline btn-sm" style={{ borderRadius: '8px' }}>
                  Cancel
                </button>
                <button type="submit" disabled={processingId === startingBookingId} className="btn btn-primary btn-sm" style={{ fontWeight: 800, borderRadius: '8px' }}>
                  Verify & Start Service
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================
          9. MODAL: BOOKING DETAILS & DESTINATION MAP
          ================================================== */}
      {selectedBookingModal && (
        <div className="modal-overlay" onClick={() => setSelectedBookingModal(null)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '520px', borderRadius: '20px', padding: '1.35rem', width: '92%' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
              <div>
                <span style={{ fontSize: '0.74rem', fontWeight: 800, color: '#0284c7' }}>#{selectedBookingModal.bookingNumber}</span>
                <h3 style={{ fontSize: '1.1rem', fontWeight: 800, color: '#0f172a', margin: '0.1rem 0' }}>
                  {selectedBookingModal.serviceId?.name || 'Healthcare Booking'}
                </h3>
              </div>
              <button type="button" onClick={() => setSelectedBookingModal(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}>
                <X size={20} />
              </button>
            </div>

            <div style={{ backgroundColor: '#f8fafc', padding: '0.85rem', borderRadius: '12px', marginBottom: '0.85rem', border: '1px solid #e2e8f0', fontSize: '0.8rem' }}>
              <div>
                <strong>Patient:</strong> {selectedBookingModal.customerDetails?.name} {selectedBookingModal.customerDetails?.phone ? `(${selectedBookingModal.customerDetails.phone})` : ''}
              </div>
              <div style={{ color: '#64748b', marginTop: '0.3rem' }}>
                📅 {selectedBookingModal.bookingDate} {selectedBookingModal.timeSlot?.startTime ? `(${selectedBookingModal.timeSlot.startTime} - ${selectedBookingModal.timeSlot.endTime})` : ''}
              </div>
              <div style={{ marginTop: '0.3rem', fontWeight: 700, color: '#0284c7' }}>
                Fare: ₹{selectedBookingModal.pricing?.totalAmount} ({(selectedBookingModal as any).paymentMethod || 'CASH'})
              </div>
            </div>

            <div style={{ marginBottom: '1rem' }}>
              <div style={{ fontSize: '0.75rem', fontWeight: 800, color: '#0284c7', marginBottom: '0.35rem' }}>
                📍 PATIENT DESTINATION
              </div>
              <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#0f172a', marginBottom: '0.5rem', backgroundColor: 'white', padding: '0.75rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                {buildReadableAddress(selectedBookingModal.serviceAddress || {}).singleLine || selectedBookingModal.serviceAddress?.addressLine1}
              </div>

              {selectedBookingModal.serviceAddress?.latitude && selectedBookingModal.serviceAddress?.longitude && (
                <div>
                  <ProviderDestinationMap
                    customerLat={selectedBookingModal.serviceAddress.latitude}
                    customerLng={selectedBookingModal.serviceAddress.longitude}
                    customerAddressLabel={selectedBookingModal.customerDetails?.name || 'Customer Destination'}
                    providerLat={providerCoords?.latitude}
                    providerLng={providerCoords?.longitude}
                    height="180px"
                  />
                  <button
                    type="button"
                    onClick={() => openNavigation(selectedBookingModal.serviceAddress?.latitude, selectedBookingModal.serviceAddress?.longitude)}
                    className="btn btn-outline btn-sm"
                    style={{ width: '100%', marginTop: '0.5rem', justifyContent: 'center', fontWeight: 700, borderRadius: '8px', fontSize: '0.78rem' }}
                  >
                    <Compass size={14} /> Open in Google Maps
                  </button>
                </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', borderTop: '1px solid #e2e8f0', paddingTop: '0.85rem', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => setSelectedBookingModal(null)}
                className="btn btn-outline btn-sm"
                style={{ borderRadius: '8px' }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ProviderDashboard;
