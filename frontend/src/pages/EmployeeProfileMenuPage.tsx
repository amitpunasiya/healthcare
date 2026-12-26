import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  FlaskConical,
  HeartPulse,
  HelpCircle,
  Lock,
  ShieldCheck,
  User,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import api from '../api/client';
import { ProfileMenuLayout, ProfileMenuItem } from '../components/profile/ProfileMenuLayout';
import { tokens } from '../theme/tokens';

export const EmployeeProfileMenuPage: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [unreadNotifs, setUnreadNotifs] = useState(0);

  useEffect(() => {
    api
      .get('/notifications')
      .then((res) => {
        if (res.data?.success && typeof res.data.unreadCount === 'number') {
          setUnreadNotifs(res.data.unreadCount);
        }
      })
      .catch(() => {});
  }, []);

  const handleLogout = async () => {
    await logout();
    navigate('/auth/login', { replace: true });
  };

  const employeeItems: ProfileMenuItem[] = [
    {
      id: 'emp-profile',
      label: 'My Employee Profile',
      subtitle: 'Personal info, Employee ID, qualifications, documents & lab info',
      icon: <User size={19} color={tokens.colors.primary} aria-hidden="true" />,
      iconBg: tokens.colors.primaryLight,
      onClick: () => navigate('/employee/profile'),
    },
    {
      id: 'emp-tasks',
      label: 'My Assigned Sample Collections',
      subtitle: 'Active home blood sample collection tasks & OTP verification',
      icon: <FlaskConical size={19} color={tokens.colors.primary} aria-hidden="true" />,
      iconBg: tokens.colors.primaryLight,
      onClick: () => navigate('/employee/portal'),
    },
    {
      id: 'emp-notifications',
      label: 'Notifications',
      subtitle: 'New collection assignments & centre updates',
      icon: <Bell size={19} color={tokens.colors.primary} aria-hidden="true" />,
      iconBg: tokens.colors.primaryLight,
      badge: unreadNotifs > 0 ? `${unreadNotifs} New` : undefined,
      badgeColor: tokens.colors.primary,
      badgeBg: tokens.colors.primaryLight,
      onClick: () => navigate('/employee/notifications'),
    },
    {
      id: 'emp-help',
      label: 'Help & Support',
      subtitle: 'Support assistant & field phlebotomist helpline',
      icon: <HelpCircle size={19} color={tokens.colors.primary} aria-hidden="true" />,
      iconBg: tokens.colors.primaryLight,
      badge: 'Support',
      badgeColor: tokens.colors.primary,
      badgeBg: tokens.colors.primaryLight,
      onClick: () => navigate('/employee/help-support'),
    },
    {
      id: 'emp-safety',
      label: 'Safety & Emergency 112',
      subtitle: 'Field visit safety protocols & emergency support',
      icon: <ShieldCheck size={19} color={tokens.colors.successText} aria-hidden="true" />,
      iconBg: tokens.colors.successBg,
      onClick: () => navigate('/employee/safety'),
    },
    {
      id: 'emp-password',
      label: 'Account Security',
      subtitle: 'Update your account password',
      icon: <Lock size={19} color={tokens.colors.textSecondary} aria-hidden="true" />,
      iconBg: tokens.colors.surfaceSubtle,
      onClick: () => navigate('/auth/change-password'),
    },
    {
      id: 'emp-book-service',
      label: 'Book Healthcare Services',
      subtitle: 'Book personal home healthcare visits or tests',
      icon: <HeartPulse size={19} color={tokens.colors.dangerText} aria-hidden="true" />,
      iconBg: tokens.colors.dangerBg,
      onClick: () => navigate('/book?mode=HOME_VISIT'),
    },
  ];

  return (
    <ProfileMenuLayout
      pageTitle="Employee Menu"
      backPath="/employee/portal"
      name={user?.fullName || 'Lab Phlebotomist'}
      phone={user?.phone ? `+91 ${user.phone}` : user?.email || 'Field Phlebotomist'}
      photo={user?.profile?.photo || user?.photo}
      statusBadge={{
        label: 'Field Phlebotomist',
        color: tokens.colors.infoText,
        bg: tokens.colors.infoBg,
        border: `1px solid ${tokens.colors.infoBorder}`,
      }}
      subtitleText={`Employee ID: ${(user as any)?.employeeId || user?.carePulseId || 'VIT-LAB'}`}
      onHeaderClick={() => navigate('/employee/profile')}
      items={employeeItems}
      onLogout={handleLogout}
    />
  );
};

export default EmployeeProfileMenuPage;
