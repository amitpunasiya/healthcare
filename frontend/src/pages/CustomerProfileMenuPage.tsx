import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  User,
  Star,
  HelpCircle,
  CreditCard,
  CalendarClock,
  ShieldCheck,
  Gift,
  Bell,
  AlertTriangle,
  FileText,
  Settings,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import api from '../api/client';
import { ProfileMenuLayout, ProfileMenuItem } from '../components/profile/ProfileMenuLayout';

export const CustomerProfileMenuPage: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [reviewSummary, setReviewSummary] = useState<{ totalReviews: number; averageRating: number }>({
    totalReviews: 0,
    averageRating: 0,
  });
  const [unreadNotifs, setUnreadNotifs] = useState<number>(0);
  const [policyUpdateCount, setPolicyUpdateCount] = useState<number>(0);

  useEffect(() => {
    const loadMeta = async () => {
      try {
        const [revRes, notifRes, policyRes] = await Promise.all([
          api.get('/reviews/my-reviews').catch(() => null),
          api.get('/notifications').catch(() => null),
          api.get('/policies/my').catch(() => null),
        ]);
        if (revRes?.data?.success) {
          setReviewSummary({
            totalReviews: revRes.data.totalReviews || 0,
            averageRating: revRes.data.averageRating || 0,
          });
        }
        if (notifRes?.data?.success && typeof notifRes.data.unreadCount === 'number') {
          setUnreadNotifs(notifRes.data.unreadCount);
        }
        if (policyRes?.data?.success && policyRes.data.summary?.pendingReacceptanceCount > 0) {
          setPolicyUpdateCount(policyRes.data.summary.pendingReacceptanceCount);
        }
      } catch (_) {
        // non-blocking metadata
      }
    };
    loadMeta();
  }, []);

  const handleLogout = async () => {
    await logout();
    navigate('/auth/login', { replace: true });
  };

  const customerItems: ProfileMenuItem[] = [
    {
      id: 'my-profile',
      label: 'My Profile',
      subtitle: 'Personal info, doorstep addresses & emergency contact',
      icon: <User size={19} color="#0284c7" />,
      iconBg: '#e0f2fe',
      onClick: () => navigate('/customer/profile'),
    },
    {
      id: 'my-ratings',
      label: 'My Ratings & Reviews',
      subtitle: 'Reviews you shared for healthcare specialists',
      icon: <Star size={19} color="#d97706" />,
      iconBg: '#fef3c7',
      badge: reviewSummary.totalReviews > 0 ? `${reviewSummary.totalReviews} Reviews` : undefined,
      badgeColor: '#b45309',
      badgeBg: '#fef3c7',
      onClick: () => navigate('/customer/ratings'),
    },
    {
      id: 'help-support',
      label: 'Help & Support',
      subtitle: 'Vitlojas AI Chatbot, previous chats, FAQs & 24/7 helpline',
      icon: <HelpCircle size={19} color="#2563eb" />,
      iconBg: '#dbeafe',
      badge: 'AI Chat',
      badgeColor: '#1d4ed8',
      badgeBg: '#dbeafe',
      onClick: () => navigate('/help-support'),
    },
    {
      id: 'payments',
      label: 'Payment & Transactions',
      subtitle: 'Invoices, UPI/card receipts & payment history',
      icon: <CreditCard size={19} color="#059669" />,
      iconBg: '#d1fae5',
      onClick: () => navigate('/payments'),
    },
    {
      id: 'my-bookings',
      label: 'My Bookings',
      subtitle: 'Active visits, lab bookings & appointment history',
      icon: <CalendarClock size={19} color="#0d9488" />,
      iconBg: '#ccfbf1',
      onClick: () => navigate('/customer/bookings/current'),
    },
    {
      id: 'safety',
      label: 'Safety',
      subtitle: 'Verified specialists, 4-digit Start OTP & emergency SOS',
      icon: <ShieldCheck size={19} color="#16a34a" />,
      iconBg: '#dcfce7',
      onClick: () => navigate('/safety'),
    },
    {
      id: 'refer-earn',
      label: 'Refer & Earn',
      subtitle: 'Invite family & friends to Vitlojas home healthcare',
      icon: <Gift size={19} color="#9333ea" />,
      iconBg: '#f3e8ff',
      onClick: () => navigate('/refer-earn'),
    },
    {
      id: 'notifications',
      label: 'Notifications',
      subtitle: 'Booking updates, specialist arrival & report alerts',
      icon: <Bell size={19} color="#7c3aed" />,
      iconBg: '#ede9fe',
      badge: unreadNotifs > 0 ? `${unreadNotifs} New` : undefined,
      badgeColor: '#6d28d9',
      badgeBg: '#ede9fe',
      onClick: () => navigate('/notifications'),
    },
    {
      id: 'complaints',
      label: 'Complaints',
      subtitle: 'Track support tickets or report a service issue',
      icon: <AlertTriangle size={19} color="#ea580c" />,
      iconBg: '#ffedd5',
      onClick: () => navigate('/complaints'),
    },
    {
      id: 'policies',
      label: 'Policies',
      subtitle: 'Cancellation, Refund, Rescheduling, Privacy & Patient Terms',
      icon: <FileText size={19} color="#0284c7" />,
      iconBg: '#e0f2fe',
      badge: policyUpdateCount > 0 ? 'Updated' : undefined,
      badgeColor: '#b45309',
      badgeBg: '#fef3c7',
      onClick: () => navigate('/customer/policies'),
    },
    {
      id: 'settings',
      label: 'Settings',
      subtitle: 'Account security, preferences & privacy controls',
      icon: <Settings size={19} color="#475569" />,
      iconBg: '#f1f5f9',
      onClick: () => navigate('/settings'),
    },
  ];

  return (
    <ProfileMenuLayout
      pageTitle="Customer Menu"
      backPath="/"
      name={user?.fullName || user?.profile?.fullName || 'Vitlojas Customer'}
      phone={user?.phone ? `+91 ${user.phone}` : user?.email || 'Verified Patient'}
      photo={user?.profile?.photo || user?.photo}
      statusBadge={{
        label: 'Verified Patient',
        color: '#15803d',
        bg: '#dcfce7',
        border: '1px solid #bbf7d0',
      }}
      subtitleText={user?.carePulseId ? `Vitlojas ID: ${user.carePulseId}` : 'Tap to edit your customer profile'}
      onHeaderClick={() => navigate('/customer/profile')}
      items={customerItems}
      onLogout={handleLogout}
    />
  );
};
