import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Bell,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Clock,
  FileCheck2,
  FileText,
  HeartPulse,
  HelpCircle,
  Landmark,
  Settings,
  ShieldCheck,
  Star,
  Users,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import api from '../api/client';
import { ProfileMenuLayout, ProfileMenuItem } from '../components/profile/ProfileMenuLayout';
import { tokens } from '../theme/tokens';
import { Badge, Button, Card } from '../components/ui';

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
    averageRating: number | null;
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
    averageRating: null,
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
        const upcomingCount = bookings.filter((b: any) =>
          ['ACCEPTED', 'IN_PROGRESS', 'PAYMENT_PENDING'].includes(b.status)
        ).length;
        const completedBookings = bookings.filter((b: any) =>
          ['COMPLETED', 'PAID'].includes(b.status)
        );

        const summary = analyticsRes?.data?.summary || {};
        const totalBookingsTillDate =
          summary.totalBookingsTillDate ?? summary.totalBookings ?? bookings.length;
        const totalCompletedBookings =
          summary.totalCompletedBookings ??
          summary.completedBookingsCount ??
          completedBookings.length;
        const totalEarningsTillDate =
          summary.totalEarningsTillDate ?? summary.totalGrossEarnings ?? 0;
        const totalPlatformChargesDeducted =
          summary.totalPlatformChargesDeducted ?? 0;
        const netEarnings =
          summary.netEarnings ??
          summary.totalEarnings ??
          Math.max(0, totalEarningsTillDate - totalPlatformChargesDeducted);

        const platformDue = summary.totalPlatformAmountDue ?? 0;
        const breakdown = regRes?.data?.breakdown || null;
        const regPct =
          breakdown?.progressPercentage ?? meRes?.data?.profile?.registrationProgress ?? 0;
        const maskedBank = breakdown?.sections?.bank?.maskedAccountNumber || '';
        const spec =
          meRes?.data?.profile?.category?.name ||
          meRes?.data?.profile?.qualification ||
          'Healthcare Specialist';
        const verStatus =
          meRes?.data?.user?.verificationStatus ||
          user?.verificationStatus ||
          'PENDING_VERIFICATION';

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
          averageRating:
            revRes?.data?.averageRating !== undefined && revRes?.data?.averageRating !== null
              ? Number(revRes.data.averageRating)
              : null,
          totalReviews: Number(revRes?.data?.totalReviews ?? 0),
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
      icon: <Wallet size={19} color={tokens.colors.successText} aria-hidden="true" />,
      iconBg: tokens.colors.successBg,
      badge: `Net ₹${Math.round(providerMeta.netEarnings)}`,
      badgeColor: tokens.colors.successText,
      badgeBg: tokens.colors.successBg,
      onClick: () => navigate('/provider/earnings'),
    },
    {
      id: 'provider-bookings',
      label: 'My Bookings Schedule',
      subtitle: `${providerMeta.upcomingCount} Active • ${providerMeta.totalBookingsTillDate} Lifetime Bookings`,
      icon: <CalendarClock size={19} color={tokens.colors.secondary} aria-hidden="true" />,
      iconBg: tokens.colors.secondaryLight,
      badge: `${providerMeta.totalBookingsTillDate} Total`,
      badgeColor: tokens.colors.secondary,
      badgeBg: tokens.colors.secondaryLight,
      onClick: () => navigate('/provider/bookings'),
    },
    {
      id: 'provider-ratings',
      label: 'My Ratings & Reviews',
      subtitle: 'Patient feedback and verified specialist score',
      icon: <Star size={19} color={tokens.colors.warningText} aria-hidden="true" />,
      iconBg: tokens.colors.warningBg,
      badge:
        providerMeta.totalReviews > 0 && providerMeta.averageRating !== null
          ? `${Number(providerMeta.averageRating).toFixed(1)} (${providerMeta.totalReviews})`
          : 'No reviews yet',
      badgeColor: providerMeta.totalReviews > 0 ? tokens.colors.warningText : tokens.colors.textMuted,
      badgeBg: providerMeta.totalReviews > 0 ? tokens.colors.warningBg : tokens.colors.surfaceSubtle,
      onClick: () => navigate('/provider/ratings'),
    },
    {
      id: 'provider-help',
      label: 'Help & Support',
      subtitle: 'Support assistant, previous chats, FAQs & helpline',
      icon: <HelpCircle size={19} color={tokens.colors.primary} aria-hidden="true" />,
      iconBg: tokens.colors.primaryLight,
      badge: 'Support',
      badgeColor: tokens.colors.primary,
      badgeBg: tokens.colors.primaryLight,
      onClick: () => navigate('/provider/help-support'),
    },
    {
      id: 'provider-complaints',
      label: 'Complaints & Disputes',
      subtitle: 'Report patient issues, attach proof & track status',
      icon: <AlertTriangle size={19} color={tokens.colors.warningText} aria-hidden="true" />,
      iconBg: tokens.colors.warningBg,
      onClick: () => navigate('/provider/complaints'),
    },
    {
      id: 'provider-safety',
      label: 'Safety',
      subtitle: 'Emergency 112, safety guidelines & incident reporting',
      icon: <ShieldCheck size={19} color={tokens.colors.successText} aria-hidden="true" />,
      iconBg: tokens.colors.successBg,
      onClick: () => navigate('/provider/safety'),
    },
    {
      id: 'provider-notifications',
      label: 'Notifications',
      subtitle: 'Booking alerts, payment, verification & admin updates',
      icon: <Bell size={19} color={tokens.colors.primary} aria-hidden="true" />,
      iconBg: tokens.colors.primaryLight,
      badge: providerMeta.unreadNotifs > 0 ? `${providerMeta.unreadNotifs} New` : undefined,
      badgeColor: tokens.colors.primary,
      badgeBg: tokens.colors.primaryLight,
      onClick: () => navigate('/provider/notifications'),
    },
    {
      id: 'provider-policies',
      label: 'Policies',
      subtitle: 'Acceptance, cancellation, commission, safety & partner rules',
      icon: <FileText size={19} color={tokens.colors.primary} aria-hidden="true" />,
      iconBg: tokens.colors.primaryLight,
      badge: providerMeta.policyUpdateCount > 0 ? 'Updated' : undefined,
      badgeColor: tokens.colors.warningText,
      badgeBg: tokens.colors.warningBg,
      onClick: () => navigate('/provider/policies'),
    },
    {
      id: 'provider-settings',
      label: 'Settings',
      subtitle: 'Personal info, professional details, documents & registration',
      icon: <Settings size={19} color={tokens.colors.textSecondary} aria-hidden="true" />,
      iconBg: tokens.colors.surfaceSubtle,
      onClick: () => navigate('/provider/settings'),
    },
    {
      id: 'provider-team',
      label: 'My Healthcare Team (Max 10)',
      subtitle: 'Add verified staff with individual photos & assign them to visits',
      icon: <Users size={19} color={tokens.colors.primary} aria-hidden="true" />,
      iconBg: tokens.colors.primaryLight,
      badge: 'Team',
      badgeColor: tokens.colors.primary,
      badgeBg: tokens.colors.primaryLight,
      onClick: () => navigate('/provider/team'),
    },
    {
      id: 'provider-documents',
      label: 'Documents & Verification',
      subtitle: 'Preview uploaded documents, status & replace rejected files',
      icon: <FileCheck2 size={19} color={tokens.colors.primary} aria-hidden="true" />,
      iconBg: tokens.colors.primaryLight,
      badge: isVerified ? 'Verified' : 'Under Review',
      badgeColor: isVerified ? tokens.colors.successText : tokens.colors.warningText,
      badgeBg: isVerified ? tokens.colors.successBg : tokens.colors.warningBg,
      onClick: () => navigate('/provider/profile'),
    },
    {
      id: 'provider-registration',
      label: 'Registration Progress',
      subtitle: 'Continue incomplete onboarding steps without losing data',
      icon: <ClipboardCheck size={19} color={tokens.colors.primary} aria-hidden="true" />,
      iconBg: tokens.colors.primaryLight,
      badge: `${providerMeta.registrationProgress}%`,
      badgeColor: providerMeta.registrationProgress >= 100 ? tokens.colors.successText : tokens.colors.warningText,
      badgeBg: providerMeta.registrationProgress >= 100 ? tokens.colors.successBg : tokens.colors.warningBg,
      onClick: () =>
        navigate(`/provider/complete-registration?step=${providerMeta.regBreakdown?.firstIncompleteStep || 1}`),
    },
    {
      id: 'provider-bank',
      label: 'Bank Details',
      subtitle: providerMeta.maskedBankAccount
        ? `Settlement account ${providerMeta.maskedBankAccount} (Encrypted)`
        : 'Add or review your encrypted payout bank account',
      icon: <Landmark size={19} color={tokens.colors.secondary} aria-hidden="true" />,
      iconBg: tokens.colors.secondaryLight,
      badge: providerMeta.maskedBankAccount || 'Add Bank',
      badgeColor: providerMeta.maskedBankAccount ? tokens.colors.secondary : tokens.colors.warningText,
      badgeBg: providerMeta.maskedBankAccount ? tokens.colors.secondaryLight : tokens.colors.warningBg,
      onClick: () => navigate('/provider/complete-registration?step=4'),
    },
    {
      id: 'provider-book-service',
      label: 'Book Healthcare Services',
      subtitle: 'Book Physiotherapy, OT, Elder Care or Laboratory Test for yourself',
      icon: <HeartPulse size={19} color={tokens.colors.dangerText} aria-hidden="true" />,
      iconBg: tokens.colors.dangerBg,
      badge: 'Personal',
      badgeColor: tokens.colors.dangerText,
      badgeBg: tokens.colors.dangerBg,
      onClick: () => navigate('/book?mode=HOME_VISIT'),
    },
  ];

  const summaryStrip = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[3] }}>
      {/* Lifetime Bookings & Net Earnings Card */}
      <Card
        padding="md"
        variant="interactive"
        onClick={() => navigate('/provider/earnings')}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: tokens.spacing[2] }}>
          <span className="vit-eyebrow">Lifetime bookings and earnings</span>
          <span
            style={{
              fontSize: tokens.fontSize.xs,
              fontWeight: 700,
              color: tokens.colors.primary,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '2px',
            }}
          >
            Detailed report <ChevronRight size={13} aria-hidden="true" />
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: tokens.spacing[2] }}>
          <div style={{ backgroundColor: tokens.colors.surfaceSubtle, borderRadius: tokens.radius.md, padding: tokens.spacing[2], textAlign: 'center' }}>
            <div style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.textMuted }}>
              Total
            </div>
            <div style={{ fontSize: tokens.fontSize.base, fontWeight: 700, color: tokens.colors.text, marginTop: '2px' }}>
              {providerMeta.totalBookingsTillDate}
            </div>
          </div>

          <div style={{ backgroundColor: tokens.colors.successBg, borderRadius: tokens.radius.md, padding: tokens.spacing[2], textAlign: 'center' }}>
            <div style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.successText }}>
              Completed
            </div>
            <div style={{ fontSize: tokens.fontSize.base, fontWeight: 700, color: tokens.colors.successText, marginTop: '2px' }}>
              {providerMeta.totalCompletedBookings}
            </div>
          </div>

          <div style={{ backgroundColor: tokens.colors.successBg, borderRadius: tokens.radius.md, padding: tokens.spacing[2], textAlign: 'center' }}>
            <div style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.successText }}>
              Net earned
            </div>
            <div style={{ fontSize: tokens.fontSize.base, fontWeight: 700, color: tokens.colors.successText, marginTop: '2px' }}>
              ₹{Math.round(providerMeta.netEarnings)}
            </div>
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            marginTop: tokens.spacing[2],
            paddingTop: tokens.spacing[2],
            borderTop: `1px solid ${tokens.colors.border}`,
            fontSize: tokens.fontSize.xs,
            color: tokens.colors.textMuted,
            flexWrap: 'wrap',
            gap: tokens.spacing[2],
          }}
        >
          <span>
            Gross till date: <strong style={{ color: tokens.colors.text }}>₹{Math.round(providerMeta.totalEarningsTillDate)}</strong>
          </span>
          <span>
            Platform fee deducted: <strong style={{ color: tokens.colors.dangerText }}>₹{Math.round(providerMeta.totalPlatformChargesDeducted)}</strong>
          </span>
        </div>
      </Card>

      {/* Continue Registration Card */}
      {showContinueRegistration && (
        <Card
          padding="md"
          data-testid="provider-menu-continue-registration"
          style={{
            backgroundColor: tokens.colors.warningBg,
            borderColor: tokens.colors.warningBorder,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: tokens.spacing[2], flexWrap: 'wrap', marginBottom: tokens.spacing[2] }}>
            <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.warningText }}>
              CONTINUE YOUR REGISTRATION ({providerMeta.registrationProgress}%)
            </span>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() =>
                navigate(`/provider/complete-registration?step=${providerMeta.regBreakdown?.firstIncompleteStep || 1}`)
              }
              rightIcon={<ChevronRight size={14} aria-hidden="true" />}
            >
              Continue registration
            </Button>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: tokens.spacing[1] }}>
            {[
              { label: 'Personal Details', done: Boolean(sections.personal?.completed) },
              { label: 'Professional Details', done: Boolean(sections.professional?.completed) },
              { label: 'Documents', done: Boolean(sections.documents?.completed) },
              { label: 'Bank Details', done: Boolean(sections.bank?.completed) },
              { label: 'Final Submission', done: providerMeta.registrationProgress >= 100 },
            ].map((step) => (
              <Badge
                key={step.label}
                variant={step.done ? 'success' : 'warning'}
                hideIcon
                icon={step.done ? <CheckCircle2 size={11} aria-hidden="true" /> : <Clock size={11} aria-hidden="true" />}
              >
                {step.label}: {step.done ? 'Completed' : 'Pending'}
              </Badge>
            ))}
          </div>
        </Card>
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
        color: isVerified ? tokens.colors.successText : tokens.colors.warningText,
        bg: isVerified ? tokens.colors.successBg : tokens.colors.warningBg,
        border: `1px solid ${isVerified ? tokens.colors.successBorder : tokens.colors.warningBorder}`,
      }}
      subtitleText={`Vitlojas ID: ${user?.carePulseId || 'VT-PROVIDER'} • ${providerMeta.specialization}`}
      onHeaderClick={() => navigate('/provider/profile')}
      summaryStrip={summaryStrip}
      items={providerItems}
      onLogout={handleLogout}
    />
  );
};

export default ProviderProfileMenuPage;
