import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Building2,
  FileCheck2,
  Star,
  HelpCircle,
  Wallet,
  Users,
  MapPin,
  Bell,
  AlertTriangle,
  Settings,
  HeartPulse,
  Shield,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import api from '../api/client';
import { ProfileMenuLayout, ProfileMenuItem } from '../components/profile/ProfileMenuLayout';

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
    averageRating: number;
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
    averageRating: 5.0,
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
          averageRating: revRes?.data?.averageRating ?? 5.0,
          totalReviews: revRes?.data?.totalReviews ?? 0,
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

  // Strictly 12 Lab Owner Profile Menu Options (11 items + Logout) — Zero Physiotherapy/Elder Care clutter
  const labItems: ProfileMenuItem[] = [
    {
      id: 'lab-profile',
      label: 'My Lab Profile',
      subtitle: 'Personal info, owner photo, business info & registration details',
      icon: <Building2 size={19} color="#0284c7" />,
      iconBg: '#e0f2fe',
      onClick: () => navigate('/lab/profile?tab=personal'),
    },
    {
      id: 'lab-verification',
      label: 'Lab Details & Verification',
      subtitle: 'Aadhaar, PAN, Lab Registration, License, DMLT & compliance docs',
      icon: <FileCheck2 size={19} color="#4f46e5" />,
      iconBg: '#e0e7ff',
      badge: isVerified ? 'Verified' : 'Under Review',
      badgeColor: isVerified ? '#15803d' : '#b45309',
      badgeBg: isVerified ? '#dcfce7' : '#fef3c7',
      onClick: () => navigate('/lab/profile?tab=documents'),
    },
    {
      id: 'lab-ratings',
      label: 'My Ratings & Reviews',
      subtitle: 'Patient feedback for sample collection & pathology reports',
      icon: <Star size={19} color="#d97706" />,
      iconBg: '#fef3c7',
      badge: `★ ${Number(labMeta.averageRating || 5).toFixed(1)} (${labMeta.totalReviews})`,
      badgeColor: '#b45309',
      badgeBg: '#fef3c7',
      onClick: () => navigate('/lab/ratings'),
    },
    {
      id: 'lab-help',
      label: 'Help & Support',
      subtitle: 'Vitlojas AI Support Chatbot, chat history & partner helpline',
      icon: <HelpCircle size={19} color="#2563eb" />,
      iconBg: '#dbeafe',
      badge: 'AI Chat',
      badgeColor: '#1d4ed8',
      badgeBg: '#dbeafe',
      onClick: () => navigate('/lab/help-support'),
    },
    {
      id: 'lab-policies',
      label: 'Policies',
      subtitle: 'Diagnostic centre terms, phlebotomist guidelines, pricing & report policies',
      icon: <Shield size={19} color="#059669" />,
      iconBg: '#d1fae5',
      badge: '17 Policies',
      badgeColor: '#047857',
      badgeBg: '#d1fae5',
      onClick: () => navigate('/lab/policies'),
    },
    {
      id: 'lab-financials',
      label: 'Centre Financials',
      subtitle: 'Total bookings, revenue, platform charges, weekly & monthly earnings',
      icon: <Wallet size={19} color="#059669" />,
      iconBg: '#d1fae5',
      badge: `₹${Math.round(labMeta.netCentreEarnings)}`,
      badgeColor: '#047857',
      badgeBg: '#d1fae5',
      onClick: () => navigate('/lab/profile?tab=financials'),
    },
    {
      id: 'lab-fleet',
      label: 'Phlebotomist Fleet',
      subtitle: 'Add, verify & manage up to 10 phlebotomists with real photos',
      icon: <Users size={19} color="#0d9488" />,
      iconBg: '#ccfbf1',
      badge: `${labMeta.activeStaff}/10 Active`,
      badgeColor: '#0f766e',
      badgeBg: '#ccfbf1',
      onClick: () => navigate('/lab/profile?tab=fleet'),
    },
    {
      id: 'lab-address',
      label: 'Registered Business Address & GPS',
      subtitle: labMeta.addressSummary,
      icon: <MapPin size={19} color="#0284c7" />,
      iconBg: '#e0f2fe',
      onClick: () => navigate('/lab/profile?tab=business'),
    },
    {
      id: 'lab-notifications',
      label: 'Notifications',
      subtitle: 'New blood test orders, report alerts & settlement updates',
      icon: <Bell size={19} color="#7c3aed" />,
      iconBg: '#ede9fe',
      badge: labMeta.unreadNotifs > 0 ? `${labMeta.unreadNotifs} New` : undefined,
      badgeColor: '#6d28d9',
      badgeBg: '#ede9fe',
      onClick: () => navigate('/lab/notifications'),
    },
    {
      id: 'lab-complaints',
      label: 'Complaints',
      subtitle: 'File booking/payment disputes & track admin resolution',
      icon: <AlertTriangle size={19} color="#ea580c" />,
      iconBg: '#ffedd5',
      onClick: () => navigate('/lab/complaints'),
    },
    {
      id: 'lab-settings',
      label: 'Settings',
      subtitle: 'Centre notification preferences & account security',
      icon: <Settings size={19} color="#475569" />,
      iconBg: '#f1f5f9',
      onClick: () => navigate('/lab/settings'),
    },
    {
      id: 'lab-book-service',
      label: 'Book Healthcare Services',
      subtitle: 'Book Physiotherapy, OT, Elder Care or Laboratory Test personally',
      icon: <HeartPulse size={19} color="#e11d48" />,
      iconBg: '#ffe4e6',
      badge: 'Personal',
      badgeColor: '#be123c',
      badgeBg: '#ffe4e6',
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
        color: isVerified ? '#15803d' : '#b45309',
        bg: isVerified ? '#dcfce7' : '#fef3c7',
        border: isVerified ? '1px solid #bbf7d0' : '1px solid #fde68a',
      }}
      subtitleText={`${labMeta.labName} • Partner ID: ${user?.carePulseId || 'VT-LAB'}`}
      onHeaderClick={() => navigate('/lab/profile?tab=personal')}
      items={labItems}
      onLogout={handleLogout}
    />
  );
};
