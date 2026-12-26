import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Bell,
  Calendar,
  CheckCheck,
  CheckCircle,
  ChevronRight,
  Clock,
  Compass,
  CreditCard,
  Eye,
  Home,
  Key,
  List,
  MapPin,
  Navigation,
  Phone,
  RefreshCw,
  ShieldCheck,
  Wallet,
  X,
} from 'lucide-react';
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
import { tokens } from '../theme/tokens';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Input,
  Modal,
  SkeletonCard,
  focusFirstInvalidField,
  useToast,
} from '../components/ui';

export const ProviderDashboard: React.FC = () => {
  const { user, refreshUser, updateUser } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const otpFormRef = useRef<HTMLFormElement>(null);

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [bookingsError, setBookingsError] = useState<string | null>(null);
  const [processingId, setProcessingId] = useState<string | null>(null);

  const [providerCoords, setProviderCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [locLoading, setLocLoading] = useState(false);

  const [selectedBookingModal, setSelectedBookingModal] = useState<Booking | null>(null);

  const [startingBookingId, setStartingBookingId] = useState<string | null>(null);
  const [otpInput, setOtpInput] = useState<string>('');
  const [otpError, setOtpError] = useState<string>('');
  const [confirmCompleteId, setConfirmCompleteId] = useState<string | null>(null);

  const [analyticsData, setAnalyticsData] = useState<any>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [cashPayables, setCashPayables] = useState<any[]>([]);
  const [cashSummary, setCashSummary] = useState<any>(null);
  const [activeKpiModal, setActiveKpiModal] = useState<ProviderKpiModalType | null>(null);

  const [showPayPlatformModal, setShowPayPlatformModal] = useState(false);
  const [payTxnRef, setPayTxnRef] = useState('');
  const [payProcessing, setPayProcessing] = useState(false);

  const [isAvailable, setIsAvailable] = useState<boolean>(true);
  const [availabilityLoading, setAvailabilityLoading] = useState<boolean>(false);
  const [availabilityAdvisory, setAvailabilityAdvisory] = useState<string>('');

  const [regBreakdown, setRegBreakdown] = useState<any>(null);
  const [verifiedTeamMembers, setVerifiedTeamMembers] = useState<any[]>([]);
  const [assigningBookingId, setAssigningBookingId] = useState<string | null>(null);

  const [newRequestNotification, setNewRequestNotification] = useState<Booking | null>(null);
  const prevPendingCountRef = useRef<number>(0);
  const requestsSectionRef = useRef<HTMLDivElement>(null);

  const [countdownStr, setCountdownStr] = useState<string>('');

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
              ? {
                  ...bk,
                  assignedProfessional: res.data.assignedProfessional,
                  assignedTeamMemberId: res.data.booking?.assignedTeamMemberId,
                }
              : bk
          )
        );
        toast.success('Assigned specialist updated.');
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to assign specialist.');
    } finally {
      setAssigningBookingId(null);
    }
  };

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

  const fetchAvailability = useCallback(async () => {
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
  }, [user?.verificationStatus, updateUser, refreshUser]);

  const fetchAnalytics = useCallback(async () => {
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
  }, []);

  const fetchBookingsRef = useRef<() => Promise<void>>(async () => {});

  const {
    activePopupRequest,
    popupQueue,
    dismissActiveRequest,
    removeBookingFromAlerts,
    syncPendingBookings,
  } = useProviderBookingAlerts({
    enabled: Boolean(user && (user.role === 'PROVIDER' || user.role === 'ADMIN')),
    onRefreshNeeded: () => {
      fetchBookingsRef.current();
      fetchAnalytics();
      fetchAvailability();
      if (refreshUser) refreshUser().catch(() => {});
    },
  });

  const fetchBookings = useCallback(async () => {
    setBookingsError(null);
    try {
      const res = await api.get('/bookings/provider');
      if (res.data.success) {
        const fetchedBookings: Booking[] = res.data.bookings || [];
        setBookings(fetchedBookings);
        syncPendingBookings(fetchedBookings);

        const currentPending = fetchedBookings.filter(
          (b) => b.status === 'REQUESTED' || b.status === 'SEARCHING' || b.status === 'PENDING'
        );
        if (currentPending.length > prevPendingCountRef.current && currentPending.length > 0) {
          setNewRequestNotification(currentPending[0]);
        }
        prevPendingCountRef.current = currentPending.length;
      }
    } catch (err: any) {
      setBookingsError(err?.response?.data?.message || 'Unable to load provider bookings.');
    } finally {
      setLoading(false);
    }
  }, [syncPendingBookings]);

  fetchBookingsRef.current = fetchBookings;

  useEffect(() => {
    if (user && (user.role === 'PROVIDER' || user.role === 'ADMIN')) {
      fetchAvailability();
    }
  }, [user?.id, user?.verificationStatus, fetchAvailability]);

  const handleToggleAvailability = async (newVal: boolean) => {
    setAvailabilityLoading(true);
    const prevVal = isAvailable;
    setIsAvailable(newVal);
    try {
      const res = await api.patch('/provider/availability', { isAvailable: newVal });
      if (res.data?.success) {
        const confirmedVal = res.data.isAvailable !== undefined ? Boolean(res.data.isAvailable) : newVal;
        setIsAvailable(confirmedVal);
        const msg =
          res.data.message ||
          (confirmedVal
            ? 'Ready to Work is ON — you can receive nearby requests.'
            : 'Ready to Work is OFF — new booking requests are paused.');
        setAvailabilityAdvisory(msg);
        toast.success(msg);
        setTimeout(() => setAvailabilityAdvisory(''), 4500);
        fetchBookings();
      } else {
        throw new Error(res.data?.message || 'Failed to update availability');
      }
    } catch (err: any) {
      setIsAvailable(prevVal);
      toast.error(err?.response?.data?.message || 'Unable to update availability. Please try again.');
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
        toast.success('Account verified. You can now accept patient requests.');
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Auto-verification failed.');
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
  }, [user?.id, user?.role, user?.verificationStatus, fetchBookings, fetchAnalytics, fetchAvailability, refreshUser]);

  const handlePayPlatformFeeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPayProcessing(true);
    try {
      const res = await api.post('/settlements/pay-platform-fee', {
        txnReference: payTxnRef.trim() || `PAY-PLATFORM-${Date.now()}`,
      });
      if (res.data.success) {
        toast.success(
          res.data.message ||
            `Platform fee payment of ₹${res.data.totalAmountPaid} recorded. Platform due cleared.`
        );
        setShowPayPlatformModal(false);
        setPayTxnRef('');
        fetchAnalytics();
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to process platform fee payment.');
    } finally {
      setPayProcessing(false);
    }
  };

  const handleGetProviderLocation = () => {
    if (!navigator.geolocation) {
      toast.error('Geolocation is not supported by your browser.');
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
        toast.success('GPS location updated.');
      },
      () => {
        setLocLoading(false);
        toast.error('Could not retrieve current location. Please grant location permissions.');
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
        // ignore fallback
      }
      if (latestStatus !== 'VERIFIED') {
        toast.warning(
          'Your account is pending verification. Admin verification must be approved before accepting booking requests.'
        );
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
        toast.success('Booking request accepted.');
        return res.data.booking;
      }
    } catch (err: any) {
      removeBookingFromAlerts(bookingId);
      await fetchBookings();
      await fetchAnalytics();
      toast.error(err?.response?.data?.message || 'Could not accept booking request.');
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
        toast.success('Arrival status shared with patient.');
        await fetchBookings();
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Could not mark arrival.');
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
        toast.info('Booking request declined.');
        return res.data;
      }
    } catch (err: any) {
      removeBookingFromAlerts(bookingId);
      await fetchBookings();
      await fetchAnalytics();
      toast.error(err?.response?.data?.message || 'Could not decline booking request.');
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
      const msg = 'Enter the valid 4-digit numeric OTP from the patient.';
      setOtpError(msg);
      focusFirstInvalidField(otpFormRef.current, ['dashboard-start-otp']);
      return;
    }

    setProcessingId(startingBookingId);
    try {
      const res = await api.patch(`/bookings/${startingBookingId}/start`, {
        otp: otpInput.trim(),
      });
      if (res.data.success) {
        toast.success('OTP verified. Session started.');
        setStartingBookingId(null);
        setOtpInput('');
        fetchBookings();
        fetchAnalytics();
        if (selectedBookingModal && selectedBookingModal._id === startingBookingId) {
          setSelectedBookingModal(res.data.booking);
        }
      }
    } catch (err: any) {
      setOtpError(
        err?.response?.data?.message || 'Invalid OTP. Check the 4-digit code shown on the patient screen.'
      );
      focusFirstInvalidField(otpFormRef.current, ['dashboard-start-otp']);
    } finally {
      setProcessingId(null);
    }
  };

  const handleConfirmCompleteService = async () => {
    if (!confirmCompleteId) return;
    const id = confirmCompleteId;
    setProcessingId(id);
    try {
      const res = await api.patch(`/bookings/${id}/complete`);
      if (res.data.success) {
        toast.success('Session marked as completed.');
        setConfirmCompleteId(null);
        fetchBookings();
        fetchAnalytics();
        if (selectedBookingModal && selectedBookingModal._id === id) {
          setSelectedBookingModal(res.data.booking);
        }
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to complete service session.');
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
      toast.warning('Destination coordinates are unavailable for this booking.');
    }
  };

  const summary = analyticsData?.summary || {};
  const filteredTodayList: any[] = analyticsData?.filteredAnalytics?.bookingsList || [];

  const uniqueBookingsMap = new Map<string, Booking>();
  bookings.forEach((b) => {
    if (b?._id) uniqueBookingsMap.set(b._id, b);
  });
  const uniqueBookings = Array.from(uniqueBookingsMap.values());

  const pendingRequests = uniqueBookings.filter((b) =>
    ['REQUESTED', 'SEARCHING', 'PENDING'].includes(b.status)
  );
  const ongoingActiveBookings = uniqueBookings.filter((b) =>
    ['ACCEPTED', 'IN_PROGRESS', 'PAYMENT_PENDING'].includes(b.status)
  );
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
  const todayCompletedCount =
    summary.todayCompletedBookings ?? filteredTodayList.filter((b) => b.isCompleted).length;
  const submittedPlatformAmount =
    cashSummary?.totalPlatformFeeSubmitted ?? summary.totalPlatformAmountSubmitted ?? 0;
  const verifiedPlatformAmount =
    cashSummary?.totalPlatformFeePaid ??
    summary.totalPlatformAmountVerified ??
    summary.totalPlatformAmountPaid ??
    0;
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
    <div className="vit-page" style={{ maxWidth: '1040px' }}>
      {/* Top Bar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: tokens.spacing[3],
          marginBottom: tokens.spacing[4],
          paddingBottom: tokens.spacing[4],
          borderBottom: `1px solid ${tokens.colors.border}`,
        }}
      >
        <div>
          <div className="vit-eyebrow" style={{ color: tokens.colors.primary }}>
            Provider Dashboard • {specializationLabel}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], flexWrap: 'wrap', marginTop: '2px' }}>
            <h1 className="vit-h1">{user?.fullName || 'Healthcare Provider'}</h1>
            <Badge variant="info">Partner</Badge>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], marginTop: tokens.spacing[2], flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => handleToggleAvailability(!isAvailable)}
              disabled={availabilityLoading}
              title={isAvailable ? 'Switch to Offline' : 'Switch to Online (Ready to Work)'}
              style={{
                minHeight: '44px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: tokens.spacing[2],
                backgroundColor: isAvailable ? tokens.colors.success : tokens.colors.textMuted,
                color: tokens.colors.textInverse,
                padding: `${tokens.spacing[2]} ${tokens.spacing[4]}`,
                borderRadius: tokens.radius.full,
                fontSize: tokens.fontSize.xs,
                fontWeight: 700,
                border: 'none',
                cursor: availabilityLoading ? 'wait' : 'pointer',
              }}
            >
              <span
                style={{
                  width: '8px',
                  height: '8px',
                  borderRadius: tokens.radius.full,
                  backgroundColor: isAvailable ? '#bbf7d0' : tokens.colors.border,
                }}
              />
              <span>
                {availabilityLoading
                  ? 'Updating...'
                  : isAvailable
                  ? 'ONLINE (Ready to Work)'
                  : 'OFFLINE'}
              </span>
            </button>

            {user?.verificationStatus === 'VERIFIED' ? (
              <Badge variant="success" hideIcon icon={<ShieldCheck size={13} aria-hidden="true" />}>
                Verified Professional
              </Badge>
            ) : (
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
                <Badge variant="warning" hideIcon icon={<AlertTriangle size={13} aria-hidden="true" />}>
                  Verification pending
                </Badge>
                {import.meta.env.DEV && (
                  <Button type="button" variant="primary" size="sm" onClick={handleVerifySelf}>
                    Instant verify (Dev)
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Actions */}
        <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            loading={locLoading}
            onClick={handleGetProviderLocation}
            leftIcon={<Navigation size={14} aria-hidden="true" />}
          >
            {providerCoords ? 'GPS Active' : 'GPS'}
          </Button>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            loading={analyticsLoading}
            onClick={() => {
              fetchBookings();
              fetchAnalytics();
              fetchAvailability();
              if (refreshUser) refreshUser().catch(() => {});
            }}
            leftIcon={<RefreshCw size={14} aria-hidden="true" />}
          >
            Refresh
          </Button>

          <Link
            to="/provider/bookings"
            className="ui-btn ui-btn--secondary ui-btn--sm"
            style={{ textDecoration: 'none' }}
          >
            <List size={14} aria-hidden="true" />
            <span>Bookings</span>
          </Link>
        </div>
      </div>

      {/* Incomplete Registration Banner */}
      {regBreakdown && (regBreakdown.progressPercentage < 100 || user?.verificationStatus !== 'VERIFIED') && (
        <Card
          padding="md"
          style={{
            backgroundColor:
              regBreakdown.progressPercentage === 100 ? tokens.colors.successBg : tokens.colors.warningBg,
            borderColor:
              regBreakdown.progressPercentage === 100 ? tokens.colors.successBorder : tokens.colors.warningBorder,
            marginBottom: tokens.spacing[4],
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: tokens.spacing[3],
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[3], flex: 1, minWidth: '240px' }}>
            <ShieldCheck
              size={22}
              color={regBreakdown.progressPercentage === 100 ? tokens.colors.successText : tokens.colors.warningText}
              aria-hidden="true"
            />
            <div>
              <div style={{ fontWeight: 700, color: tokens.colors.text, fontSize: tokens.fontSize.sm }}>
                Complete your provider registration ({regBreakdown.progressPercentage}%)
              </div>
              <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, marginTop: '2px' }}>
                {regBreakdown.progressPercentage === 100
                  ? 'Your profile is awaiting administrative verification.'
                  : 'Complete the remaining onboarding steps to begin accepting bookings.'}
              </div>
            </div>
          </div>

          <Link
            to={`/provider/complete-registration?step=${regBreakdown.firstIncompleteStep || 1}`}
            className="ui-btn ui-btn--primary ui-btn--sm"
            style={{ textDecoration: 'none' }}
          >
            <span>{regBreakdown.progressPercentage === 100 ? 'View status' : 'Continue registration'}</span>
            <ChevronRight size={14} aria-hidden="true" />
          </Link>
        </Card>
      )}

      {/* Overdue Cash Settlement Banner */}
      {summary.isRestricted && (
        <Card
          padding="md"
          style={{
            backgroundColor: tokens.colors.dangerBg,
            borderColor: tokens.colors.dangerBorder,
            marginBottom: tokens.spacing[4],
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: tokens.spacing[3],
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: tokens.spacing[3], flex: 1, minWidth: '240px' }}>
            <AlertTriangle size={20} color={tokens.colors.dangerText} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
            <div>
              <div style={{ fontWeight: 700, color: tokens.colors.dangerText, fontSize: tokens.fontSize.sm }}>
                Booking requests paused (account restricted)
              </div>
              <p style={{ margin: '2px 0 0', fontSize: tokens.fontSize.xs, color: tokens.colors.dangerText, lineHeight: 1.45 }}>
                {summary.restrictionReason ||
                  'Your cash platform settlement is overdue. Settle the outstanding charge to resume receiving requests.'}
              </p>
              <div style={{ marginTop: tokens.spacing[1], fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.dangerText }}>
                Overdue commission: ₹{summary.overdueAmount || summary.totalPlatformAmountDue || 0}
              </div>
            </div>
          </div>
          <Button type="button" variant="danger" size="sm" onClick={() => setShowPayPlatformModal(true)}>
            Pay now
          </Button>
        </Card>
      )}

      {/* Approaching Deadline Warning */}
      {!summary.isRestricted && summary.totalPlatformAmountDue > 0 && summary.earliestDeadline && (
        <Card
          padding="md"
          style={{
            backgroundColor: tokens.colors.warningBg,
            borderColor: tokens.colors.warningBorder,
            marginBottom: tokens.spacing[4],
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: tokens.spacing[3],
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[3], flex: 1, minWidth: '240px' }}>
            <Clock size={18} color={tokens.colors.warningText} style={{ flexShrink: 0 }} aria-hidden="true" />
            <div>
              <div style={{ fontWeight: 700, color: tokens.colors.warningText, fontSize: tokens.fontSize.sm }}>
                24-hour cash settlement deadline active
              </div>
              <p style={{ margin: '2px 0 0', fontSize: tokens.fontSize.xs, color: tokens.colors.warningText }}>
                Platform fee of ₹{summary.totalPlatformAmountDue} due in {countdownStr || '24 hours'}. Pay before expiry to avoid restriction.
              </p>
            </div>
          </div>
          <Button type="button" variant="secondary" size="sm" onClick={() => setShowPayPlatformModal(true)}>
            Pay due
          </Button>
        </Card>
      )}

      {/* Availability Card */}
      <Card
        padding="md"
        style={{
          marginBottom: tokens.spacing[6],
          borderColor: isAvailable ? tokens.colors.successBorder : tokens.colors.border,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: tokens.spacing[4],
          flexWrap: 'wrap',
        }}
      >
        <div style={{ flex: 1, minWidth: '240px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
            <span className="vit-eyebrow">Availability status</span>
            <Badge variant={isAvailable ? 'success' : 'neutral'}>
              5 km service radius active
            </Badge>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], marginTop: tokens.spacing[1] }}>
            <span
              style={{
                width: '10px',
                height: '10px',
                borderRadius: tokens.radius.full,
                backgroundColor: isAvailable ? tokens.colors.success : tokens.colors.textSubtle,
                display: 'inline-block',
              }}
            />
            <span
              style={{
                fontSize: tokens.fontSize.lg,
                fontWeight: 700,
                color: isAvailable ? tokens.colors.successText : tokens.colors.textSecondary,
              }}
            >
              {isAvailable ? 'Ready to Work' : 'Not Available (Offline)'}
            </span>
          </div>

          <p style={{ margin: `${tokens.spacing[1]} 0 0`, fontSize: tokens.fontSize.sm, color: tokens.colors.textMuted }}>
            {isAvailable
              ? 'You can receive nearby patient booking requests within your 5 km service radius.'
              : 'You will not receive new booking requests. Accepted bookings remain active.'}
          </p>

          {availabilityAdvisory && (
            <p style={{ margin: `${tokens.spacing[2]} 0 0`, fontSize: tokens.fontSize.xs, color: tokens.colors.primary, fontWeight: 700 }}>
              {availabilityAdvisory}
            </p>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: tokens.spacing[1] }}>
          <button
            type="button"
            role="switch"
            aria-checked={isAvailable}
            aria-label="Ready to Work"
            disabled={availabilityLoading}
            onClick={() => handleToggleAvailability(!isAvailable)}
            style={{
              position: 'relative',
              width: '64px',
              height: '44px',
              borderRadius: tokens.radius.full,
              backgroundColor: 'transparent',
              border: 'none',
              cursor: availabilityLoading ? 'wait' : 'pointer',
              padding: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <span
              style={{
                position: 'relative',
                width: '58px',
                height: '32px',
                borderRadius: tokens.radius.full,
                backgroundColor: isAvailable ? tokens.colors.success : tokens.colors.borderStrong,
                padding: '3px',
                display: 'flex',
                alignItems: 'center',
              }}
            >
              <span
                style={{
                  display: 'block',
                  width: '26px',
                  height: '26px',
                  borderRadius: tokens.radius.full,
                  backgroundColor: tokens.colors.surface,
                  boxShadow: tokens.shadow.xs,
                  transform: isAvailable ? 'translateX(26px)' : 'translateX(0)',
                  transition: 'transform 0.2s ease',
                }}
              />
            </span>
          </button>
          <span
            style={{
              fontSize: tokens.fontSize.xs,
              fontWeight: 700,
              color: isAvailable ? tokens.colors.successText : tokens.colors.textMuted,
            }}
          >
            {isAvailable ? 'ON' : 'OFF'}
          </span>
        </div>
      </Card>

      {/* 1. Service-Specific Operations Section */}
      <section data-testid="section-service-specific" style={{ marginBottom: tokens.spacing[6] }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: tokens.spacing[3] }}>
          <h2 className="vit-h2" style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2] }}>
            <Activity size={18} color={tokens.colors.primary} aria-hidden="true" />
            <span>{serviceConfig.sectionTitle}</span>
          </h2>
          <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.textMuted }}>
            Today (IST)
          </span>
        </div>

        <div className="provider-service-grid-3">
          <button
            type="button"
            data-testid="kpi-card-today-bookings"
            className="provider-kpi-card"
            onClick={() => setActiveKpiModal('today_bookings')}
            style={{ backgroundColor: tokens.colors.surface, border: `1.5px solid ${tokens.colors.primaryBorder}` }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
              <div
                style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: tokens.radius.md,
                  backgroundColor: tokens.colors.primaryLight,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Calendar size={18} color={tokens.colors.primary} aria-hidden="true" />
              </div>
              <ChevronRight size={15} color={tokens.colors.primary} aria-hidden="true" />
            </div>
            <div>
              <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, color: tokens.colors.primary, lineHeight: 1.1 }}>
                {todayBookingsCount}
              </div>
              <div style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, color: tokens.colors.text, marginTop: tokens.spacing[1] }}>
                {serviceConfig.todayLabel}
              </div>
            </div>
          </button>

          <button
            type="button"
            data-testid="kpi-card-pending-bookings"
            className="provider-kpi-card"
            onClick={() => setActiveKpiModal('pending_bookings')}
            style={{ backgroundColor: tokens.colors.surface, border: `1.5px solid ${tokens.colors.warningBorder}` }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
              <div
                style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: tokens.radius.md,
                  backgroundColor: tokens.colors.warningBg,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Clock size={18} color={tokens.colors.warningText} aria-hidden="true" />
              </div>
              <ChevronRight size={15} color={tokens.colors.warningText} aria-hidden="true" />
            </div>
            <div>
              <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, color: tokens.colors.warningText, lineHeight: 1.1 }}>
                {pendingRequests.length}
              </div>
              <div style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, color: tokens.colors.text, marginTop: tokens.spacing[1] }}>
                {serviceConfig.pendingLabel}
              </div>
            </div>
          </button>

          <button
            type="button"
            data-testid="kpi-card-active-sessions"
            className="provider-kpi-card"
            onClick={() => navigate('/provider/bookings')}
            style={{ backgroundColor: tokens.colors.surface, border: `1.5px solid ${tokens.colors.infoBorder}` }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
              <div
                style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: tokens.radius.md,
                  backgroundColor: tokens.colors.infoBg,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <ShieldCheck size={18} color={tokens.colors.infoText} aria-hidden="true" />
              </div>
              <ChevronRight size={15} color={tokens.colors.infoText} aria-hidden="true" />
            </div>
            <div>
              <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, color: tokens.colors.infoText, lineHeight: 1.1 }}>
                {ongoingActiveBookings.length}
              </div>
              <div style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, color: tokens.colors.text, marginTop: tokens.spacing[1] }}>
                {serviceConfig.activeLabel}
              </div>
            </div>
          </button>
        </div>
      </section>

      {/* 2. Total Earnings Today */}
      <section data-testid="section-today-earnings" style={{ marginBottom: tokens.spacing[6] }}>
        <button
          type="button"
          data-testid="kpi-card-today-earnings"
          className="provider-kpi-card"
          onClick={() => navigate('/provider/earnings')}
          style={{
            backgroundColor: tokens.colors.successBg,
            border: `1.5px solid ${tokens.colors.successBorder}`,
            padding: tokens.spacing[4],
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: tokens.spacing[4],
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[4] }}>
            <div
              style={{
                width: '48px',
                height: '48px',
                borderRadius: tokens.radius.md,
                backgroundColor: tokens.colors.success,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Wallet size={22} color={tokens.colors.textInverse} aria-hidden="true" />
            </div>
            <div>
              <div className="vit-eyebrow" style={{ color: tokens.colors.successText }}>
                Total earnings today
              </div>
              <div style={{ fontSize: tokens.fontSize['2xl'], fontWeight: 700, color: tokens.colors.successText, lineHeight: 1.1, marginTop: '2px' }}>
                ₹{Math.round(todayEarningsAmount).toLocaleString('en-IN')}
              </div>
              <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.successText, fontWeight: 600, marginTop: '2px' }}>
                Net provider earnings after platform charges • {todayCompletedCount} completed booking{todayCompletedCount === 1 ? '' : 's'} today
              </div>
            </div>
          </div>

          <span
            className="ui-btn ui-btn--secondary ui-btn--sm"
            style={{ color: tokens.colors.successText, borderColor: tokens.colors.successBorder }}
          >
            <span>Detailed earnings</span>
            <ChevronRight size={15} aria-hidden="true" />
          </span>
        </button>
      </section>

      {/* 3. Current Bookings */}
      <section data-testid="section-current-bookings" style={{ marginBottom: tokens.spacing[6] }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: tokens.spacing[3], flexWrap: 'wrap', gap: tokens.spacing[2] }}>
          <h2 className="vit-h2" style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
            <Calendar size={18} color={tokens.colors.primary} aria-hidden="true" />
            <span>Current Bookings</span>
            <Badge variant="info">{ongoingActiveBookings.length} Active</Badge>
          </h2>
          <Link
            to="/provider/bookings"
            style={{ fontSize: tokens.fontSize.sm, color: tokens.colors.primary, fontWeight: 700, textDecoration: 'none' }}
          >
            All bookings
          </Link>
        </div>

        {loading ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[3] }}>
            <SkeletonCard lines={3} />
            <SkeletonCard lines={3} />
          </div>
        ) : bookingsError ? (
          <EmptyState
            variant="error"
            title="Could not load current bookings"
            description={bookingsError}
            actionLabel="Try again"
            onAction={fetchBookings}
          />
        ) : ongoingActiveBookings.length === 0 ? (
          <EmptyState
            variant="empty"
            icon={<ShieldCheck size={28} aria-hidden="true" />}
            title="No current active visits"
            description="Accepted bookings and sessions in progress appear here with Google Maps directions and Start OTP controls."
          />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[3] }}>
            {ongoingActiveBookings.map((b) => {
              const isAccepted = b.status === 'ACCEPTED';
              const isInProgress = b.status === 'IN_PROGRESS';
              const isPaymentPending = b.status === 'PAYMENT_PENDING';

              const destAddressText =
                buildReadableAddress(b.serviceAddress || {}).singleLine ||
                b.serviceAddress?.addressLine1 ||
                b.serviceAddress?.city ||
                'Customer Address';
              const destLat = b.serviceAddress?.latitude;
              const destLng = b.serviceAddress?.longitude;

              const distanceKm =
                providerCoords && destLat && destLng
                  ? calculateHaversineDistance(providerCoords.latitude, providerCoords.longitude, destLat, destLng)
                  : (b as any).distanceKm;

              return (
                <Card
                  key={b._id}
                  padding="md"
                  style={{
                    borderColor: tokens.colors.primaryBorder,
                    borderWidth: '1.5px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: tokens.spacing[3],
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: tokens.spacing[2] }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
                      <span style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, color: tokens.colors.primary }}>
                        #{b.bookingNumber}
                      </span>
                      <Badge variant="info" hideIcon icon={<Home size={12} aria-hidden="true" />}>
                        Home visit
                      </Badge>
                      <span style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textSecondary, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: tokens.spacing[1] }}>
                        <Clock size={12} aria-hidden="true" />
                        {b.bookingDate || 'Today'} • {b.timeSlot?.startTime || 'Scheduled'}
                      </span>
                    </div>
                    <StatusBadge status={b.status} />
                  </div>

                  <h3 style={{ fontSize: tokens.fontSize.base, fontWeight: 700, color: tokens.colors.text, margin: 0 }}>
                    {b.serviceId?.name || 'Healthcare Service'}
                  </h3>

                  <div style={{ fontSize: tokens.fontSize.sm, color: tokens.colors.textSecondary, fontWeight: 600, display: 'flex', alignItems: 'center', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
                    <span>Patient: {b.customerDetails?.name || 'Patient'}</span>
                    {b.customerDetails?.phone && (
                      <a
                        href={`tel:${b.customerDetails.phone}`}
                        style={{
                          color: tokens.colors.primary,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: tokens.spacing[1],
                          textDecoration: 'none',
                        }}
                      >
                        <Phone size={13} aria-hidden="true" /> {b.customerDetails.phone}
                      </a>
                    )}
                  </div>

                  {verifiedTeamMembers.length > 0 && ['ACCEPTED', 'IN_PROGRESS'].includes(b.status) && (
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: tokens.spacing[2],
                        flexWrap: 'wrap',
                        backgroundColor: tokens.colors.primaryLight,
                        border: `1px solid ${tokens.colors.primaryBorder}`,
                        borderRadius: tokens.radius.md,
                        padding: `${tokens.spacing[2]} ${tokens.spacing[3]}`,
                        fontSize: tokens.fontSize.xs,
                      }}
                    >
                      <span style={{ fontWeight: 700, color: tokens.colors.infoText }}>
                        Visiting specialist: {(b as any).assignedProfessional?.fullName || 'Myself (Primary Provider)'}
                      </span>
                      <select
                        aria-label="Assign visiting specialist"
                        disabled={assigningBookingId === b._id}
                        value={(b as any).assignedTeamMemberId || 'SELF'}
                        onChange={(e) => handleAssignTeamMember(b._id, e.target.value)}
                        className="ui-select"
                        style={{ minHeight: '44px', fontSize: tokens.fontSize.xs, width: 'auto' }}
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
                      backgroundColor: tokens.colors.surfaceSubtle,
                      padding: tokens.spacing[3],
                      borderRadius: tokens.radius.md,
                      fontSize: tokens.fontSize.xs,
                      gap: tokens.spacing[2],
                      border: `1px solid ${tokens.colors.border}`,
                      flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], flex: 1, minWidth: '180px' }}>
                      <MapPin size={14} color={tokens.colors.primary} style={{ flexShrink: 0 }} aria-hidden="true" />
                      <span style={{ color: tokens.colors.textSecondary }}>{destAddressText}</span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], flexShrink: 0 }}>
                      {distanceKm !== undefined && (
                        <Badge variant="success">{distanceKm} km</Badge>
                      )}
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={() => openNavigation(destLat, destLng, destAddressText)}
                        leftIcon={<Navigation size={13} aria-hidden="true" />}
                      >
                        Google Maps
                      </Button>
                    </div>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      borderTop: `1px solid ${tokens.colors.border}`,
                      paddingTop: tokens.spacing[3],
                      gap: tokens.spacing[3],
                      flexWrap: 'wrap',
                    }}
                  >
                    <div>
                      <div className="vit-eyebrow">Booking fare</div>
                      <span style={{ fontSize: tokens.fontSize.lg, fontWeight: 700, color: tokens.colors.text }}>
                        ₹{b.pricing?.totalAmount || 0}
                      </span>
                    </div>

                    <div style={{ display: 'flex', gap: tokens.spacing[2], alignItems: 'center', flexWrap: 'wrap' }}>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => setSelectedBookingModal(b)}
                        leftIcon={<Eye size={14} aria-hidden="true" />}
                      >
                        Details
                      </Button>

                      {isAccepted && !(b as any).providerArrivedAt && (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          loading={processingId === b._id}
                          onClick={() => handleMarkArrived(b._id)}
                          leftIcon={<MapPin size={14} aria-hidden="true" />}
                        >
                          Mark arrived
                        </Button>
                      )}

                      {isAccepted && (b as any).providerArrivedAt && (
                        <Badge variant="success">Arrived at location</Badge>
                      )}

                      {isAccepted && (
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          disabled={processingId === b._id}
                          onClick={() => {
                            setStartingBookingId(b._id);
                            setOtpInput('');
                            setOtpError('');
                          }}
                          leftIcon={<Key size={14} aria-hidden="true" />}
                        >
                          Verify OTP and start
                        </Button>
                      )}

                      {isInProgress && (
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          style={{ backgroundColor: tokens.colors.success, borderColor: tokens.colors.success }}
                          disabled={processingId === b._id}
                          onClick={() => setConfirmCompleteId(b._id)}
                          leftIcon={<CheckCheck size={14} aria-hidden="true" />}
                        >
                          Complete service
                        </Button>
                      )}

                      {isPaymentPending && (
                        <Badge variant="warning">Awaiting patient payment</Badge>
                      )}
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* 4. Payment Due Section */}
      <section data-testid="section-payment-due" style={{ marginBottom: tokens.spacing[6] }}>
        <button
          type="button"
          data-testid="kpi-card-due-payment"
          className="provider-kpi-card"
          onClick={() => setActiveKpiModal('due_payment')}
          style={{
            backgroundColor: totalPlatformDue > 0 ? tokens.colors.dangerBg : tokens.colors.warningBg,
            border: `1.5px solid ${totalPlatformDue > 0 ? tokens.colors.dangerBorder : tokens.colors.warningBorder}`,
            padding: tokens.spacing[4],
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', flexWrap: 'wrap', gap: tokens.spacing[3] }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[3] }}>
              <div
                style={{
                  width: '44px',
                  height: '44px',
                  borderRadius: tokens.radius.md,
                  backgroundColor: totalPlatformDue > 0 ? tokens.colors.danger : tokens.colors.warning,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <CreditCard size={20} color={tokens.colors.textInverse} aria-hidden="true" />
              </div>
              <div>
                <div className="vit-eyebrow" style={{ color: tokens.colors.dangerText }}>
                  Payment due (platform charges)
                </div>
                <div
                  style={{
                    fontSize: tokens.fontSize.xl,
                    fontWeight: 700,
                    color: totalPlatformDue > 0 ? tokens.colors.dangerText : tokens.colors.text,
                    lineHeight: 1.15,
                  }}
                >
                  ₹{Math.round(totalPlatformDue).toLocaleString('en-IN')}
                </div>
              </div>
            </div>

            <span
              className="ui-btn ui-btn--secondary ui-btn--sm"
              style={{ color: tokens.colors.dangerText, borderColor: tokens.colors.dangerBorder }}
            >
              <span>{totalPlatformDue > 0 ? 'Pay and history' : 'Payment history'}</span>
              <ChevronRight size={15} aria-hidden="true" />
            </span>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
              gap: tokens.spacing[2],
              width: '100%',
              marginTop: tokens.spacing[2],
            }}
          >
            <div style={{ backgroundColor: tokens.colors.surface, borderRadius: tokens.radius.sm, padding: tokens.spacing[2], border: `1px solid ${tokens.colors.dangerBorder}` }}>
              <div className="vit-eyebrow">Pending</div>
              <div style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, color: tokens.colors.dangerText }}>
                ₹{Math.round(totalPlatformDue)}
              </div>
            </div>
            <div style={{ backgroundColor: tokens.colors.surface, borderRadius: tokens.radius.sm, padding: tokens.spacing[2], border: `1px solid ${tokens.colors.primaryBorder}` }}>
              <div className="vit-eyebrow">Submitted</div>
              <div style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, color: tokens.colors.primary }}>
                ₹{Math.round(submittedPlatformAmount)}
              </div>
            </div>
            <div style={{ backgroundColor: tokens.colors.surface, borderRadius: tokens.radius.sm, padding: tokens.spacing[2], border: `1px solid ${tokens.colors.successBorder}` }}>
              <div className="vit-eyebrow">Verified</div>
              <div style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, color: tokens.colors.successText }}>
                ₹{Math.round(verifiedPlatformAmount)}
              </div>
            </div>
            <div style={{ backgroundColor: tokens.colors.surface, borderRadius: tokens.radius.sm, padding: tokens.spacing[2], border: `1px solid ${tokens.colors.warningBorder}` }}>
              <div className="vit-eyebrow">Due date</div>
              <div style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.warningText, marginTop: '2px' }}>
                {earliestDueDateText}
              </div>
            </div>
          </div>
        </button>
      </section>

      {/* 5. Incoming Booking Requests */}
      <section ref={requestsSectionRef} data-testid="section-incoming-requests" style={{ marginBottom: tokens.spacing[6] }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: tokens.spacing[3], flexWrap: 'wrap', gap: tokens.spacing[2] }}>
          <h2 className="vit-h2" style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
            <Bell size={18} color={tokens.colors.warningText} aria-hidden="true" />
            <span>Incoming Booking Requests</span>
            <Badge variant={pendingRequests.length > 0 ? 'warning' : 'neutral'}>
              {pendingRequests.length} Pending
            </Badge>
          </h2>
          {pendingRequests.length > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setActiveKpiModal('pending_bookings')}
            >
              View all
            </Button>
          )}
        </div>

        <Card
          padding="sm"
          data-testid="provider-booking-policy-strip"
          style={{
            backgroundColor: tokens.colors.surfaceSubtle,
            marginBottom: tokens.spacing[3],
            fontSize: tokens.fontSize.xs,
            color: tokens.colors.textSecondary,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: tokens.spacing[2],
          }}
        >
          <span>
            <strong>Partner policy reminder:</strong> Accept only bookings you can fulfill on time, arrive at the registered address, verify Start OTP, and never mark completion early.
          </span>
          <Link
            to="/provider/policies"
            style={{ color: tokens.colors.primary, fontWeight: 700, textDecoration: 'underline', whiteSpace: 'nowrap' }}
          >
            Provider policies
          </Link>
        </Card>

        {loading ? (
          <SkeletonCard lines={3} />
        ) : pendingRequests.length === 0 ? (
          <EmptyState
            variant="empty"
            icon={<Clock size={28} aria-hidden="true" />}
            title={isAvailable ? 'No pending incoming requests' : 'You are currently offline'}
            description={
              isAvailable
                ? 'New patient booking requests within your 5 km radius appear here in real time.'
                : 'Switch Ready to Work ON above to receive new patient requests.'
            }
          />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[3] }}>
            {pendingRequests.map((b) => {
              const destAddressText =
                buildReadableAddress(b.serviceAddress || {}).singleLine ||
                b.serviceAddress?.addressLine1 ||
                b.serviceAddress?.city ||
                'Patient Location';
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
                <Card
                  key={b._id}
                  padding="md"
                  style={{
                    backgroundColor: tokens.colors.warningBg,
                    borderColor: tokens.colors.warningBorder,
                    borderWidth: '1.5px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: tokens.spacing[3],
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
                      <Badge variant="warning">New request</Badge>
                      <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.primary }}>
                        #{b.bookingNumber}
                      </span>
                    </div>
                    <StatusBadge status={b.status} />
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: tokens.spacing[3], flexWrap: 'wrap' }}>
                    <div>
                      <h3 style={{ fontSize: tokens.fontSize.base, fontWeight: 700, color: tokens.colors.text, margin: 0 }}>
                        {b.serviceId?.name || 'Healthcare Service'}
                      </h3>
                      <div style={{ fontSize: tokens.fontSize.sm, color: tokens.colors.textSecondary, fontWeight: 600, marginTop: tokens.spacing[1], display: 'flex', alignItems: 'center', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
                        <span>Patient: {b.customerDetails?.name || 'Patient'}</span>
                        {patientGender && <Badge variant="neutral">{patientGender}</Badge>}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div className="vit-eyebrow" style={{ color: tokens.colors.successText }}>
                        Est. earning
                      </div>
                      <span style={{ fontSize: tokens.fontSize.lg, fontWeight: 700, color: tokens.colors.successText }}>
                        ₹{estEarning}
                      </span>
                    </div>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      gap: tokens.spacing[3],
                      flexWrap: 'wrap',
                      fontSize: tokens.fontSize.xs,
                      color: tokens.colors.textSecondary,
                      backgroundColor: tokens.colors.surface,
                      padding: tokens.spacing[3],
                      borderRadius: tokens.radius.md,
                      border: `1px solid ${tokens.colors.border}`,
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: tokens.spacing[1], flex: '1 1 220px' }}>
                      <MapPin size={13} color={tokens.colors.primary} style={{ flexShrink: 0 }} aria-hidden="true" />
                      <span>{destAddressText}</span>
                    </span>
                    {distanceKm !== undefined && <Badge variant="success">{distanceKm} km</Badge>}
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: tokens.spacing[1], fontWeight: 700 }}>
                      <Calendar size={13} color={tokens.colors.warningText} aria-hidden="true" />
                      {b.bookingDate || 'Today'} • {b.timeSlot?.startTime || 'Scheduled'}
                    </span>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setSelectedBookingModal(b)}
                      leftIcon={<Eye size={14} aria-hidden="true" />}
                    >
                      Details
                    </Button>
                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      disabled={processingId === b._id}
                      onClick={() => handleRejectRequest(b._id)}
                    >
                      Reject
                    </Button>
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      style={{ backgroundColor: tokens.colors.success, borderColor: tokens.colors.success }}
                      loading={processingId === b._id}
                      disabled={!isVerifiedProvider}
                      title={!isVerifiedProvider ? 'Admin verification is required before accepting bookings' : 'Accept booking request'}
                      onClick={() => handleAcceptRequest(b._id)}
                      leftIcon={<CheckCircle size={14} aria-hidden="true" />}
                    >
                      {isVerifiedProvider ? 'Accept request' : 'Verify to accept'}
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>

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

      {/* Recent Completed Bookings */}
      {completedBookings.length > 0 && (
        <section style={{ marginBottom: tokens.spacing[6] }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: tokens.spacing[3] }}>
            <h2 className="vit-h2" style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2] }}>
              <CheckCheck size={17} color={tokens.colors.successText} aria-hidden="true" />
              <span>Recent Completed Bookings</span>
              <Badge variant="success">{completedBookings.length}</Badge>
            </h2>
            <Link
              to="/provider/bookings"
              style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.primary, fontWeight: 700, textDecoration: 'none' }}
            >
              View all
            </Link>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[2] }}>
            {completedBookings.slice(0, 5).map((b) => (
              <Card
                key={b._id}
                padding="md"
                variant="interactive"
                onClick={() => setSelectedBookingModal(b)}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: tokens.spacing[3],
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, color: tokens.colors.text }}>
                    {b.serviceId?.name || 'Healthcare Service'}
                  </div>
                  <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
                    Patient: {b.customerDetails?.name || 'Patient'} • #{b.bookingNumber}
                  </div>
                </div>
                <div style={{ textAlign: 'right', flexShrink: 0, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px' }}>
                  <div style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, color: tokens.colors.successText }}>
                    ₹{(b.pricing as any)?.providerEarning || b.pricing?.totalAmount || 0}
                  </div>
                  <StatusBadge status={b.status} />
                </div>
              </Card>
            ))}
          </div>
        </section>
      )}

      {/* Real-time Incoming Request Popup */}
      <NewBookingRequestPopup
        request={selectedBookingModal ? null : activePopupRequest}
        queueCount={popupQueue.length}
        onAccept={handleAcceptRequest}
        onReject={handleRejectRequest}
        onClose={dismissActiveRequest}
        onViewDetails={(req) => {
          setNewRequestNotification(req);
          dismissActiveRequest();
          setSelectedBookingModal(req);
        }}
      />

      {/* Persistent Notification Bar when Popup Closed */}
      {newRequestNotification && !activePopupRequest && (
        <Card
          padding="md"
          style={{
            backgroundColor: tokens.colors.brandDark,
            color: tokens.colors.textInverse,
            borderColor: tokens.colors.primaryBorder,
            borderWidth: '1.5px',
            marginBottom: tokens.spacing[4],
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: tokens.spacing[3],
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], overflow: 'hidden', flex: 1 }}>
            <Bell size={18} color={tokens.colors.primaryBorder} style={{ flexShrink: 0 }} aria-hidden="true" />
            <div style={{ overflow: 'hidden' }}>
              <div style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.primaryBorder }}>
                New request #{newRequestNotification.bookingNumber}
              </div>
              <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textInverse, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {newRequestNotification.serviceId?.name || 'Healthcare Visit'} (₹{newRequestNotification.pricing?.totalAmount})
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: tokens.spacing[2], alignItems: 'center', flexShrink: 0 }}>
            <Button
              type="button"
              variant="primary"
              size="sm"
              style={{ backgroundColor: tokens.colors.success, borderColor: tokens.colors.success }}
              loading={processingId === newRequestNotification._id}
              onClick={() => handleAcceptRequest(newRequestNotification._id)}
            >
              Accept
            </Button>
            <button
              type="button"
              className="ui-icon-btn"
              aria-label="Dismiss incoming request banner"
              onClick={() => setNewRequestNotification(null)}
              style={{ color: tokens.colors.textInverse, borderColor: 'rgba(255,255,255,0.28)', backgroundColor: 'transparent' }}
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        </Card>
      )}

      {/* Modal: Pay Platform Amount Due */}
      <Modal
        open={showPayPlatformModal}
        onClose={() => !payProcessing && setShowPayPlatformModal(false)}
        title="Platform fee settlement"
        description="Outstanding Vitlojas commission accumulated from patient cash visits"
        size="sm"
      >
        <div
          style={{
            backgroundColor: summary.isRestricted ? tokens.colors.dangerBg : tokens.colors.warningBg,
            border: `1px solid ${summary.isRestricted ? tokens.colors.dangerBorder : tokens.colors.warningBorder}`,
            padding: tokens.spacing[4],
            borderRadius: tokens.radius.md,
            marginBottom: tokens.spacing[4],
            textAlign: 'center',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'center', gap: tokens.spacing[2], marginBottom: tokens.spacing[2], flexWrap: 'wrap' }}>
            <Badge variant={summary.isRestricted ? 'danger' : 'warning'}>
              {summary.isRestricted ? 'Status: overdue (restricted)' : 'Status: due (active)'}
            </Badge>
            {countdownStr && <Badge variant="neutral">{countdownStr}</Badge>}
          </div>
          <div className="vit-eyebrow">Amount due to Vitlojas</div>
          <div
            style={{
              fontSize: tokens.fontSize['2xl'],
              fontWeight: 700,
              color: summary.isRestricted ? tokens.colors.dangerText : tokens.colors.warningText,
              margin: `${tokens.spacing[1]} 0`,
            }}
          >
            ₹{summary.totalPlatformAmountDue || 0}
          </div>
          {summary.earliestDeadline && (
            <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
              Deadline: <strong>{new Date(summary.earliestDeadline).toLocaleString()}</strong>
            </div>
          )}
          {summary.isRestricted && (
            <div
              style={{
                fontSize: tokens.fontSize.xs,
                color: tokens.colors.dangerText,
                fontWeight: 700,
                marginTop: tokens.spacing[2],
              }}
            >
              Settling clears overdue charges and restores booking eligibility immediately.
            </div>
          )}
        </div>

        <form onSubmit={handlePayPlatformFeeSubmit} style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}>
          <Input
            label="UPI or bank transaction reference (optional)"
            type="text"
            placeholder="e.g. UPI-TXN-984712039"
            value={payTxnRef}
            onChange={(e) => setPayTxnRef(e.target.value)}
          />

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: tokens.spacing[2] }}>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setShowPayPlatformModal(false)}
              disabled={payProcessing}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="danger"
              size="sm"
              loading={payProcessing}
              loadingText="Submitting..."
            >
              Pay and clear due
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Start Service OTP */}
      <Modal
        open={Boolean(startingBookingId)}
        onClose={() => !processingId && setStartingBookingId(null)}
        title="Enter patient Start OTP"
        description="Enter the 4-digit OTP shown on the patient's tracking screen upon arrival"
        size="sm"
      >
        <form
          ref={otpFormRef}
          noValidate
          onSubmit={handleStartServiceSubmit}
          style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}
        >
          <div style={{ textAlign: 'center' }}>
            <Key size={30} color={tokens.colors.primary} style={{ margin: '0 auto' }} aria-hidden="true" />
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
              }}
            >
              {otpError}
            </div>
          )}

          <Input
            id="dashboard-start-otp"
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
              letterSpacing: '0.3em',
              fontWeight: 700,
            }}
          />

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: tokens.spacing[2] }}>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setStartingBookingId(null)}
              disabled={processingId === startingBookingId}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              loading={processingId === startingBookingId}
              loadingText="Verifying..."
            >
              Verify and start service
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
                <strong>Patient:</strong> {selectedBookingModal.customerDetails?.name}{' '}
                {selectedBookingModal.customerDetails?.phone ? `(${selectedBookingModal.customerDetails.phone})` : ''}
              </div>
              <div style={{ color: tokens.colors.textMuted, marginTop: tokens.spacing[1], display: 'flex', alignItems: 'center', gap: tokens.spacing[1] }}>
                <Calendar size={14} aria-hidden="true" />
                <span>
                  {selectedBookingModal.bookingDate}{' '}
                  {selectedBookingModal.timeSlot?.startTime
                    ? `(${selectedBookingModal.timeSlot.startTime} - ${selectedBookingModal.timeSlot.endTime})`
                    : ''}
                </span>
              </div>
              <div style={{ marginTop: tokens.spacing[1], fontWeight: 700, color: tokens.colors.primary }}>
                Fare: ₹{selectedBookingModal.pricing?.totalAmount} ({(selectedBookingModal as any).paymentMethod || 'CASH'})
              </div>
            </Card>

            <div>
              <div className="vit-eyebrow" style={{ marginBottom: tokens.spacing[1] }}>
                Patient destination
              </div>
              <Card padding="sm" style={{ marginBottom: tokens.spacing[2] }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: tokens.spacing[2], fontWeight: 600 }}>
                  <MapPin size={15} color={tokens.colors.primary} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
                  <span>
                    {buildReadableAddress(selectedBookingModal.serviceAddress || {}).singleLine ||
                      selectedBookingModal.serviceAddress?.addressLine1}
                  </span>
                </div>
              </Card>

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
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    fullWidth
                    style={{ marginTop: tokens.spacing[2] }}
                    onClick={() =>
                      openNavigation(
                        selectedBookingModal.serviceAddress?.latitude,
                        selectedBookingModal.serviceAddress?.longitude
                      )
                    }
                    leftIcon={<Compass size={14} aria-hidden="true" />}
                  >
                    Open in Google Maps
                  </Button>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmCompleteId)}
        onClose={() => !processingId && setConfirmCompleteId(null)}
        onConfirm={handleConfirmCompleteService}
        title="Complete service session?"
        message="Are you sure you have completed all requested healthcare care for this session?"
        confirmLabel="Mark completed"
        cancelLabel="Cancel"
        loading={Boolean(processingId && confirmCompleteId === processingId)}
      />
    </div>
  );
};

export default ProviderDashboard;
