import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Star,
  HelpCircle,
  Wallet,
  CalendarClock,
  ShieldCheck,
  Bell,
  AlertTriangle,
  ClipboardCheck,
  FileCheck2,
  FileText,
  Landmark,
  Settings,
  HeartPulse,
  CheckCircle2,
  Clock,
  ChevronRight,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import api from '../api/client';
import { ProfileMenuLayout, ProfileMenuItem } from '../components/profile/ProfileMenuLayout';

export const ProviderProfileMenuPage: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [providerMeta, setProviderMeta] = useState<{
    totalBookingsTillDate: number;
    totalCompletedBookings: number;
    totalEarningsTillDate: number;
    totalPlatformChargesDeducted: number;
    netEarnings: number;
    platformDue: number;
    upcomingCount: number;
    registrationProgress: number;
    regBreakdown: any;
    averageRating: number;
    totalReviews: number;
    maskedBankAccount: string;
    unreadNotifs: number;
    policyUpdateCount: number;
    specialization: string;
    verificationStatus: string;
    photo: string | null;
  }>({
    totalBookingsTillDate: 0,
    totalCompletedBookings: 0,
    totalEarningsTillDate: 0,
    totalPlatformChargesDeducted: 0,
    netEarnings: 0,
    platformDue: 0,
    upcomingCount: 0,
    registrationProgress: 0,
    regBreakdown: null,
    averageRating: 5.0,
    totalReviews: 0,
    maskedBankAccount: '',
    unreadNotifs: 0,
    policyUpdateCount: 0,
    specialization: 'Healthcare Specialist',
    verificationStatus: user?.verificationStatus || 'PENDING_VERIFICATION',
    photo: user?.profile?.photo || user?.photo || null,
  });

  useEffect(() => {
    const loadProviderSummary = async () => {
      try {
        const [meRes, regRes, analyticsRes, bookingsRes, revRes, notifRes, policyRes] = await Promise.all([
          api.get('/providers/me').catch(() => null),
          api.get('/providers/registration-progress').catch(() => null),
          api.get('/bookings/provider/analytics').catch(() => null),
          api.get('/bookings/provider').catch(() => null),
          api.get('/reviews/my-reviews').catch(() => null),
          api.get('/notifications').catch(() => null),
          api.get('/policies/my').catch(() => null),
        ]);

        const bookings = bookingsRes?.data?.bookings || [];
        const upcomingCount = bookings.filter((b: any) => ['ACCEPTED', 'IN_PROGRESS', 'PAYMENT_PENDING'].includes(b.status)).length;
        const completedBookings = bookings.filter((b: any) => ['COMPLETED', 'PAID'].includes(b.status));

        const summary = analyticsRes?.data?.summary || {};
        const totalBookingsTillDate = summary.totalBookingsTillDate ?? summary.totalBookings ?? bookings.length;
        const totalCompletedBookings = summary.totalCompletedBookings ?? summary.completedBookingsCount ?? completedBookings.length;
        const totalEarningsTillDate = summary.totalEarningsTillDate ?? summary.totalGrossEarnings ?? 0;
        const totalPlatformChargesDeducted = summary.totalPlatformChargesDeducted ?? 0;
        const netEarnings =
          summary.netEarnings ??
          summary.totalEarnings ??
          Math.max(0, totalEarningsTillDate - totalPlatformChargesDeducted);

        const platformDue = summary.totalPlatformAmountDue ?? 0;
        const breakdown = regRes?.data?.breakdown || null;
        const regPct = breakdown?.progressPercentage ?? meRes?.data?.profile?.registrationProgress ?? 0;
        const maskedBank = breakdown?.sections?.bank?.maskedAccountNumber || '';
        const spec =
          meRes?.data?.profile?.category?.name ||
          meRes?.data?.profile?.qualification ||
          'Healthcare Specialist';
        const verStatus = meRes?.data?.user?.verificationStatus || user?.verificationStatus || 'PENDING_VERIFICATION';

        setProviderMeta({
          totalBookingsTillDate,
          totalCompletedBookings,
          totalEarningsTillDate,
          totalPlatformChargesDeducted,
          netEarnings,
          platformDue,
          upcomingCount,
          registrationProgress: regPct,
          regBreakdown: breakdown,
          averageRating: revRes?.data?.averageRating ?? 5.0,
          totalReviews: revRes?.data?.totalReviews ?? 0,
          maskedBankAccount: maskedBank,
          unreadNotifs: notifRes?.data?.unreadCount ?? 0,
          policyUpdateCount: policyRes?.data?.summary?.pendingReacceptanceCount ?? 0,
          specialization: spec,
          verificationStatus: verStatus,
          photo: meRes?.data?.profile?.photo || user?.profile?.photo || user?.photo || null,
        });
      } catch (_) {
        // non-blocking metadata
      }
    };
    loadProviderSummary();
  }, [user?.verificationStatus, user?.photo, user?.profile?.photo]);

  const handleLogout = async () => {
    await logout();
    navigate('/auth/login', { replace: true });
  };

  const isVerified = providerMeta.verificationStatus === 'VERIFIED';
  const sections = providerMeta.regBreakdown?.sections || {};
  const showContinueRegistration =
    providerMeta.regBreakdown && providerMeta.registrationProgress < 100;

  const providerItems: ProfileMenuItem[] = [
    {
      id: 'provider-bookings-earnings',
      label: 'My Bookings & Earnings',
      subtitle: `${providerMeta.totalCompletedBookings} Completed • Net ₹${Math.round(providerMeta.netEarnings)} • Platform Fee ₹${Math.round(providerMeta.totalPlatformChargesDeducted)}`,
      icon: <Wallet size={19} color="#059669" />,
      iconBg: '#d1fae5',
      badge: `Net ₹${Math.round(providerMeta.netEarnings)}`,
      badgeColor: '#047857',
      badgeBg: '#d1fae5',
      onClick: () => navigate('/provider/earnings'),
    },
    {
      id: 'provider-bookings',
      label: 'My Bookings Schedule',
      subtitle: `${providerMeta.upcomingCount} Active • ${providerMeta.totalBookingsTillDate} Lifetime Bookings`,
      icon: <CalendarClock size={19} color="#0d9488" />,
      iconBg: '#ccfbf1',
      badge: `${providerMeta.totalBookingsTillDate} Total`,
      badgeColor: '#0f766e',
      badgeBg: '#ccfbf1',
      onClick: () => navigate('/provider/bookings'),
    },
    {
      id: 'provider-ratings',
      label: 'My Ratings & Reviews',
      subtitle: 'Patient feedback and verified specialist score',
      icon: <Star size={19} color="#d97706" />,
      iconBg: '#fef3c7',
      badge: `★ ${Number(providerMeta.averageRating || 5).toFixed(1)} (${providerMeta.totalReviews})`,
      badgeColor: '#b45309',
      badgeBg: '#fef3c7',
      onClick: () => navigate('/provider/ratings'),
    },
    {
      id: 'provider-help',
      label: 'Help & Support',
      subtitle: 'Vitlojas AI Chatbot, previous chats, FAQs & helpline',
      icon: <HelpCircle size={19} color="#2563eb" />,
      iconBg: '#dbeafe',
      badge: 'AI Chat',
      badgeColor: '#1d4ed8',
      badgeBg: '#dbeafe',
      onClick: () => navigate('/provider/help-support'),
    },
    {
      id: 'provider-complaints',
      label: 'Complaints & Disputes',
      subtitle: 'Report patient issues, attach proof & track status',
      icon: <AlertTriangle size={19} color="#ea580c" />,
      iconBg: '#ffedd5',
      onClick: () => navigate('/provider/complaints'),
    },
    {
      id: 'provider-safety',
      label: 'Safety',
      subtitle: 'Emergency 112, safety guidelines & incident reporting',
      icon: <ShieldCheck size={19} color="#16a34a" />,
      iconBg: '#dcfce7',
      onClick: () => navigate('/provider/safety'),
    },
    {
      id: 'provider-notifications',
      label: 'Notifications',
      subtitle: 'Booking alerts, payment, verification & admin updates',
      icon: <Bell size={19} color="#7c3aed" />,
      iconBg: '#ede9fe',
      badge: providerMeta.unreadNotifs > 0 ? `${providerMeta.unreadNotifs} New` : undefined,
      badgeColor: '#6d28d9',
      badgeBg: '#ede9fe',
      onClick: () => navigate('/provider/notifications'),
    },
    {
      id: 'provider-policies',
      label: 'Policies',
      subtitle: 'Acceptance, Cancellation, Commission, Safety & Partner Rules',
      icon: <FileText size={19} color="#0284c7" />,
      iconBg: '#e0f2fe',
      badge: providerMeta.policyUpdateCount > 0 ? 'Updated' : undefined,
      badgeColor: '#b45309',
      badgeBg: '#fef3c7',
      onClick: () => navigate('/provider/policies'),
    },
    {
      id: 'provider-settings',
      label: 'Settings',
      subtitle: 'Personal info, professional details, documents & registration',
      icon: <Settings size={19} color="#475569" />,
      iconBg: '#f1f5f9',
      onClick: () => navigate('/provider/settings'),
    },
    {
      id: 'provider-team',
      label: 'My Healthcare Team (Max 10)',
      subtitle: 'Add verified staff with individual photos & assign them to visits',
      icon: <Users size={19} color="#0284c7" />,
      iconBg: '#e0f2fe',
      badge: 'Team',
      badgeColor: '#0369a1',
      badgeBg: '#e0f2fe',
      onClick: () => navigate('/provider/team'),
    },
    {
      id: 'provider-documents',
      label: 'Documents & Verification',
      subtitle: 'Preview uploaded documents, status & replace rejected files',
      icon: <FileCheck2 size={19} color="#4f46e5" />,
      iconBg: '#e0e7ff',
      badge: isVerified ? 'Verified' : 'Under Review',
      badgeColor: isVerified ? '#15803d' : '#b45309',
      badgeBg: isVerified ? '#dcfce7' : '#fef3c7',
      onClick: () => navigate('/provider/profile'),
    },
    {
      id: 'provider-registration',
      label: 'Registration Progress',
      subtitle: 'Continue incomplete onboarding steps without losing data',
      icon: <ClipboardCheck size={19} color="#0284c7" />,
      iconBg: '#e0f2fe',
      badge: `${providerMeta.registrationProgress}%`,
      badgeColor: providerMeta.registrationProgress >= 100 ? '#15803d' : '#c2410c',
      badgeBg: providerMeta.registrationProgress >= 100 ? '#dcfce7' : '#ffedd5',
      onClick: () =>
        navigate(`/provider/complete-registration?step=${providerMeta.regBreakdown?.firstIncompleteStep || 1}`),
    },
    {
      id: 'provider-bank',
      label: 'Bank Details',
      subtitle: providerMeta.maskedBankAccount
        ? `Settlement account ${providerMeta.maskedBankAccount} (Encrypted)`
        : 'Add or review your encrypted payout bank account',
      icon: <Landmark size={19} color="#0f766e" />,
      iconBg: '#ccfbf1',
      badge: providerMeta.maskedBankAccount || 'Add Bank',
      badgeColor: providerMeta.maskedBankAccount ? '#0f766e' : '#c2410c',
      badgeBg: providerMeta.maskedBankAccount ? '#ccfbf1' : '#ffedd5',
      onClick: () => navigate('/provider/complete-registration?step=4'),
    },
    {
      id: 'provider-book-service',
      label: 'Book Healthcare Services',
      subtitle: 'Book Physiotherapy, OT, Elder Care or Laboratory Test for yourself',
      icon: <HeartPulse size={19} color="#e11d48" />,
      iconBg: '#ffe4e6',
      badge: 'Personal',
      badgeColor: '#be123c',
      badgeBg: '#ffe4e6',
      onClick: () => navigate('/book?mode=HOME_VISIT'),
    },
  ];

  const summaryStrip = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
      {/* Lifetime Bookings & Net Earnings Card */}
      <div
        onClick={() => navigate('/provider/earnings')}
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: '14px',
          padding: '0.85rem',
          cursor: 'pointer',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.55rem' }}>
          <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#0f172a', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Lifetime Bookings &amp; Earnings
          </span>
          <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#0284c7', display: 'inline-flex', alignItems: 'center', gap: '2px' }}>
            Detailed Report <ChevronRight size={13} />
          </span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem' }}>
          <div style={{ backgroundColor: '#f8fafc', borderRadius: '10px', padding: '0.5rem', textAlign: 'center' }}>
            <div style={{ fontSize: '0.62rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>Total Bookings</div>
            <div style={{ fontSize: '0.96rem', fontWeight: 900, color: '#0f172a', marginTop: '2px' }}>{providerMeta.totalBookingsTillDate}</div>
          </div>
          <div style={{ backgroundColor: '#f0fdf4', borderRadius: '10px', padding: '0.5rem', textAlign: 'center' }}>
            <div style={{ fontSize: '0.62rem', fontWeight: 800, color: '#15803d', textTransform: 'uppercase' }}>Completed</div>
            <div style={{ fontSize: '0.96rem', fontWeight: 900, color: '#15803d', marginTop: '2px' }}>{providerMeta.totalCompletedBookings}</div>
          </div>
          <div style={{ backgroundColor: '#ecfdf5', borderRadius: '10px', padding: '0.5rem', textAlign: 'center' }}>
            <div style={{ fontSize: '0.62rem', fontWeight: 800, color: '#047857', textTransform: 'uppercase' }}>Net Earnings</div>
            <div style={{ fontSize: '0.96rem', fontWeight: 900, color: '#059669', marginTop: '2px' }}>₹{Math.round(providerMeta.netEarnings)}</div>
          </div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '0.55rem', paddingTop: '0.45rem', borderTop: '1px solid #f1f5f9', fontSize: '0.73rem', color: '#475569', flexWrap: 'wrap', gap: '0.35rem' }}>
          <span>Gross Till Date: <strong style={{ color: '#0f172a' }}>₹{Math.round(providerMeta.totalEarningsTillDate)}</strong></span>
          <span>Platform Charges Deducted: <strong style={{ color: '#dc2626' }}>₹{Math.round(providerMeta.totalPlatformChargesDeducted)}</strong></span>
        </div>
      </div>

      {/* CONTINUE YOUR REGISTRATION (shown whenever onboarding is incomplete) */}
      {showContinueRegistration && (
        <div
          data-testid="provider-menu-continue-registration"
          style={{
            backgroundColor: '#fffaf5',
            border: '1.5px solid #fed7aa',
            borderRadius: '14px',
            padding: '0.85rem',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
            <span style={{ fontSize: '0.74rem', fontWeight: 900, color: '#c2410c', letterSpacing: '0.03em' }}>
              CONTINUE YOUR REGISTRATION ({providerMeta.registrationProgress}%)
            </span>
            <button
              type="button"
              onClick={() =>
                navigate(`/provider/complete-registration?step=${providerMeta.regBreakdown?.firstIncompleteStep || 1}`)
              }
              style={{
                backgroundColor: '#ea580c',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                padding: '0.3rem 0.65rem',
                fontSize: '0.72rem',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              Continue Registration →
            </button>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
            {[
              { label: 'Personal Details', done: Boolean(sections.personal?.completed) },
              { label: 'Professional Details', done: Boolean(sections.professional?.completed) },
              { label: 'Documents', done: Boolean(sections.documents?.completed) },
              { label: 'Bank Details', done: Boolean(sections.bank?.completed) },
              { label: 'Final Submission', done: providerMeta.registrationProgress >= 100 },
            ].map((step) => (
              <span
                key={step.label}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '3px',
                  fontSize: '0.68rem',
                  fontWeight: 700,
                  padding: '0.18rem 0.48rem',
                  borderRadius: '999px',
                  backgroundColor: step.done ? '#dcfce7' : '#ffedd5',
                  color: step.done ? '#15803d' : '#c2410c',
                }}
              >
                {step.done ? <CheckCircle2 size={11} /> : <Clock size={11} />}
                {step.label}: {step.done ? 'Completed' : 'Pending'}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <ProfileMenuLayout
      pageTitle="Provider Menu"
      backPath="/provider/dashboard"
      name={user?.fullName || user?.profile?.fullName || 'Vitlojas Specialist'}
      phone={user?.phone ? `+91 ${user.phone}` : user?.email || 'Registered Partner'}
      photo={providerMeta.photo}
      statusBadge={{
        label: isVerified ? 'Verified Partner' : 'Pending Verification',
        color: isVerified ? '#15803d' : '#b45309',
        bg: isVerified ? '#dcfce7' : '#fef3c7',
        border: isVerified ? '1px solid #bbf7d0' : '1px solid #fde68a',
      }}
      subtitleText={`Vitlojas ID: ${user?.carePulseId || 'VT-PROVIDER'} • ${providerMeta.specialization}`}
      onHeaderClick={() => navigate('/provider/profile')}
      summaryStrip={summaryStrip}
      items={providerItems}
      onLogout={handleLogout}
    />
  );
};
