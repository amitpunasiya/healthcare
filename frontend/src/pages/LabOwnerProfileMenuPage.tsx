import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Bell,
  Building2,
  FileCheck2,
  FileText,
  HeartPulse,
  HelpCircle,
  MapPin,
  Settings,
  Shield,
  Star,
  Users,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import api from '../api/client';
import { ProfileMenuLayout, ProfileMenuItem } from '../components/profile/ProfileMenuLayout';
import { tokens } from '../theme/tokens';

export const LabOwnerProfileMenuPage: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [labMeta, setLabMeta] = useState<{
    labName: string;
    ownerName: string;
    ownerPhoto: string | null;
    activeStaff: number;
    totalStaff: number;
    netCentreEarnings: number;
    averageRating: number | null;
    totalReviews: number;
    unreadNotifs: number;
    addressSummary: string;
    verificationStatus: string;
  }>({
    labName: user?.fullName || 'Vitlojas Diagnostic Centre',
    ownerName: user?.fullName || 'Lab Owner',
    ownerPhoto: user?.photo || (user?.profile as any)?.ownerPhoto || null,
    activeStaff: 0,
    totalStaff: 0,
    netCentreEarnings: 0,
    averageRating: null,
    totalReviews: 0,
    unreadNotifs: 0,
    addressSummary: 'Manage permanent centre address & GPS coordinates',
    verificationStatus: user?.verificationStatus || 'PENDING_VERIFICATION',
  });

  useEffect(() => {
    const loadLabSummary = async () => {
      try {
        const [profRes, empRes, finRes, revRes, notifRes] = await Promise.all([
          api.get('/owner/profile').catch(() => null),
          api.get('/owner/employees').catch(() => null),
          api.get('/owner/financials').catch(() => null),
          api.get('/reviews/my-reviews').catch(() => null),
          api.get('/notifications').catch(() => null),
        ]);

        const lab = profRes?.data?.lab;
        const pi = profRes?.data?.personalInfo;
        const bi = profRes?.data?.businessInfo;
        const emps = empRes?.data?.employees || [];
        const activeStaff = emps.filter((e: any) => e.isActive).length;
        const fin = finRes?.data?.summary || finRes?.data || {};
        const addrLine = bi?.addressLine1 || lab?.addressLine1 || lab?.address?.addressLine1;
        const addrCity = bi?.city || lab?.city || lab?.address?.city || 'Indore';
        const addr = addrLine
          ? `${addrLine}, ${addrCity}`
          : 'Configure business address & GPS location';

        setLabMeta({
          labName: lab?.labName || bi?.labName || user?.fullName || 'Vitlojas Diagnostic Centre',
          ownerName: pi?.ownerFullName || lab?.ownerFullName || lab?.labName || user?.fullName || 'Lab Owner',
          ownerPhoto: pi?.ownerPhoto || lab?.ownerPhoto || user?.photo || null,
          activeStaff,
          totalStaff: emps.length,
          netCentreEarnings: fin.netEarnings ?? fin.totalCentreEarnings ?? fin.totalRevenue ?? 0,
          averageRating:
            revRes?.data?.averageRating !== undefined && revRes?.data?.averageRating !== null
              ? Number(revRes.data.averageRating)
              : null,
          totalReviews: Number(revRes?.data?.totalReviews ?? 0),
          unreadNotifs: notifRes?.data?.unreadCount ?? 0,
          addressSummary: addr,
          verificationStatus: pi?.verificationStatus || user?.verificationStatus || 'PENDING_VERIFICATION',
        });
      } catch (_) {}
    };
    loadLabSummary();
  }, [user?.fullName, user?.verificationStatus, user?.photo]);

  const handleLogout = async () => {
    await logout();
    navigate('/auth/login', { replace: true });
  };

  const isVerified = labMeta.verificationStatus === 'VERIFIED';

  const labItems: ProfileMenuItem[] = [
    {
      id: 'lab-profile',
      label: 'My Lab Profile',
      subtitle: 'Personal info, owner photo, business info & registration details',
      icon: <Building2 size={19} color={tokens.colors.primary} aria-hidden="true" />,
      iconBg: tokens.colors.primaryLight,
      onClick: () => navigate('/lab/profile?tab=personal'),
    },
    {
      id: 'lab-reports',
      label: 'Laboratory Reports',
      subtitle: 'Search patients, preview & send certified PDF/image reports, replace versions',
      icon: <FileText size={19} color={tokens.colors.primary} aria-hidden="true" />,
      iconBg: tokens.colors.primaryLight,
      badge: 'Reports',
      badgeColor: tokens.colors.primary,
      badgeBg: tokens.colors.primaryLight,
      onClick: () => navigate('/lab/reports'),
    },
    {
      id: 'lab-verification',
      label: 'Lab Details & Verification',
      subtitle: 'Aadhaar, PAN, Lab Registration, License, DMLT & compliance docs',
      icon: <FileCheck2 size={19} color={tokens.colors.primary} aria-hidden="true" />,
      iconBg: tokens.colors.primaryLight,
      badge: isVerified ? 'Verified' : 'Under Review',
      badgeColor: isVerified ? tokens.colors.successText : tokens.colors.warningText,
      badgeBg: isVerified ? tokens.colors.successBg : tokens.colors.warningBg,
      onClick: () => navigate('/lab/profile?tab=documents'),
    },
    {
      id: 'lab-ratings',
      label: 'My Ratings & Reviews',
      subtitle: 'Patient feedback for sample collection & pathology reports',
      icon: <Star size={19} color={tokens.colors.warningText} aria-hidden="true" />,
      iconBg: tokens.colors.warningBg,
      badge:
        labMeta.totalReviews > 0 && labMeta.averageRating !== null
          ? `${Number(labMeta.averageRating).toFixed(1)} (${labMeta.totalReviews})`
          : 'No reviews yet',
      badgeColor: labMeta.totalReviews > 0 ? tokens.colors.warningText : tokens.colors.textMuted,
      badgeBg: labMeta.totalReviews > 0 ? tokens.colors.warningBg : tokens.colors.surfaceSubtle,
      onClick: () => navigate('/lab/ratings'),
    },
    {
      id: 'lab-help',
      label: 'Help & Support',
      subtitle: 'Support assistant, chat history & partner helpline',
      icon: <HelpCircle size={19} color={tokens.colors.primary} aria-hidden="true" />,
      iconBg: tokens.colors.primaryLight,
      badge: 'Support',
      badgeColor: tokens.colors.primary,
      badgeBg: tokens.colors.primaryLight,
      onClick: () => navigate('/lab/help-support'),
    },
    {
      id: 'lab-policies',
      label: 'Policies',
      subtitle: 'Diagnostic centre terms, phlebotomist guidelines, pricing & report policies',
      icon: <Shield size={19} color={tokens.colors.successText} aria-hidden="true" />,
      iconBg: tokens.colors.successBg,
      badge: 'Policies',
      badgeColor: tokens.colors.successText,
      badgeBg: tokens.colors.successBg,
      onClick: () => navigate('/lab/policies'),
    },
    {
      id: 'lab-financials',
      label: 'Centre Financials',
      subtitle: 'Total bookings, revenue, platform charges, weekly & monthly earnings',
      icon: <Wallet size={19} color={tokens.colors.successText} aria-hidden="true" />,
      iconBg: tokens.colors.successBg,
      badge: `₹${Math.round(labMeta.netCentreEarnings)}`,
      badgeColor: tokens.colors.successText,
      badgeBg: tokens.colors.successBg,
      onClick: () => navigate('/lab/profile?tab=financials'),
    },
    {
      id: 'lab-fleet',
      label: 'Phlebotomist Fleet',
      subtitle: 'Add, verify & manage up to 10 phlebotomists with real photos',
      icon: <Users size={19} color={tokens.colors.secondary} aria-hidden="true" />,
      iconBg: tokens.colors.secondaryLight,
      badge: `${labMeta.activeStaff}/10 Active`,
      badgeColor: tokens.colors.secondary,
      badgeBg: tokens.colors.secondaryLight,
      onClick: () => navigate('/lab/profile?tab=fleet'),
    },
    {
      id: 'lab-address',
      label: 'Registered Business Address & GPS',
      subtitle: labMeta.addressSummary,
      icon: <MapPin size={19} color={tokens.colors.primary} aria-hidden="true" />,
      iconBg: tokens.colors.primaryLight,
      onClick: () => navigate('/lab/profile?tab=business'),
    },
    {
      id: 'lab-notifications',
      label: 'Notifications',
      subtitle: 'New blood test orders, report alerts & settlement updates',
      icon: <Bell size={19} color={tokens.colors.primary} aria-hidden="true" />,
      iconBg: tokens.colors.primaryLight,
      badge: labMeta.unreadNotifs > 0 ? `${labMeta.unreadNotifs} New` : undefined,
      badgeColor: tokens.colors.primary,
      badgeBg: tokens.colors.primaryLight,
      onClick: () => navigate('/lab/notifications'),
    },
    {
      id: 'lab-complaints',
      label: 'Complaints',
      subtitle: 'File booking/payment disputes & track admin resolution',
      icon: <AlertTriangle size={19} color={tokens.colors.warningText} aria-hidden="true" />,
      iconBg: tokens.colors.warningBg,
      onClick: () => navigate('/lab/complaints'),
    },
    {
      id: 'lab-settings',
      label: 'Settings',
      subtitle: 'Centre notification preferences & account security',
      icon: <Settings size={19} color={tokens.colors.textSecondary} aria-hidden="true" />,
      iconBg: tokens.colors.surfaceSubtle,
      onClick: () => navigate('/lab/settings'),
    },
    {
      id: 'lab-book-service',
      label: 'Book Healthcare Services',
      subtitle: 'Book Physiotherapy, OT, Elder Care or Laboratory Test personally',
      icon: <HeartPulse size={19} color={tokens.colors.dangerText} aria-hidden="true" />,
      iconBg: tokens.colors.dangerBg,
      badge: 'Personal',
      badgeColor: tokens.colors.dangerText,
      badgeBg: tokens.colors.dangerBg,
      onClick: () => navigate('/book?mode=HOME_VISIT'),
    },
  ];

  return (
    <ProfileMenuLayout
      pageTitle="Lab Owner Menu"
      backPath="/lab/dashboard"
      name={labMeta.ownerName}
      phone={user?.phone ? `+91 ${user.phone}` : user?.email || 'Diagnostic Centre Owner'}
      photo={labMeta.ownerPhoto || user?.profile?.photo || user?.photo}
      statusBadge={{
        label: isVerified ? 'Verified Lab' : 'Pending Verification',
        color: isVerified ? tokens.colors.successText : tokens.colors.warningText,
        bg: isVerified ? tokens.colors.successBg : tokens.colors.warningBg,
        border: `1px solid ${isVerified ? tokens.colors.successBorder : tokens.colors.warningBorder}`,
      }}
      subtitleText={`${labMeta.labName} • Partner ID: ${user?.carePulseId || 'VT-LAB'}`}
      onHeaderClick={() => navigate('/lab/profile?tab=personal')}
      items={labItems}
      onLogout={handleLogout}
    />
  );
};

export default LabOwnerProfileMenuPage;
