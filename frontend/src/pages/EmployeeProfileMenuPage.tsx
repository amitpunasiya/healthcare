import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FlaskConical,
  HelpCircle,
  ShieldCheck,
  Bell,
  HeartPulse,
  Lock,
  User,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import api from '../api/client';
import { ProfileMenuLayout, ProfileMenuItem } from '../components/profile/ProfileMenuLayout';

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

  // Strictly isolated Lab Employee Menu (no Centre Financials, Fleet, or Provider items)
  const employeeItems: ProfileMenuItem[] = [
    {
      id: 'emp-profile',
      label: 'My Employee Profile',
      subtitle: 'Personal info, Employee ID, qualifications, documents & lab info',
      icon: <User size={19} color="#0284c7" />,
      iconBg: '#e0f2fe',
      onClick: () => navigate('/employee/profile'),
    },
    {
      id: 'emp-tasks',
      label: 'My Assigned Sample Collections',
      subtitle: 'Active home blood sample collection tasks & OTP verification',
      icon: <FlaskConical size={19} color="#0284c7" />,
      iconBg: '#e0f2fe',
      onClick: () => navigate('/employee/portal'),
    },
    {
      id: 'emp-notifications',
      label: 'Notifications',
      subtitle: 'New collection assignments & centre updates',
      icon: <Bell size={19} color="#7c3aed" />,
      iconBg: '#ede9fe',
      badge: unreadNotifs > 0 ? `${unreadNotifs} New` : undefined,
      badgeColor: '#6d28d9',
      badgeBg: '#ede9fe',
      onClick: () => navigate('/employee/notifications'),
    },
    {
      id: 'emp-help',
      label: 'Help & Support',
      subtitle: 'Vitlojas AI Assistant & field phlebotomist helpline',
      icon: <HelpCircle size={19} color="#2563eb" />,
      iconBg: '#dbeafe',
      badge: 'AI Chat',
      badgeColor: '#1d4ed8',
      badgeBg: '#dbeafe',
      onClick: () => navigate('/employee/help-support'),
    },
    {
      id: 'emp-safety',
      label: 'Safety & Emergency 112',
      subtitle: 'Field visit safety protocols & emergency SOS support',
      icon: <ShieldCheck size={19} color="#16a34a" />,
      iconBg: '#dcfce7',
      onClick: () => navigate('/employee/safety'),
    },
    {
      id: 'emp-password',
      label: 'Account Security',
      subtitle: 'Update your account password',
      icon: <Lock size={19} color="#475569" />,
      iconBg: '#f1f5f9',
      onClick: () => navigate('/auth/change-password'),
    },
    {
      id: 'emp-book-service',
      label: 'Book Healthcare Services',
      subtitle: 'Book personal home healthcare visits or tests',
      icon: <HeartPulse size={19} color="#e11d48" />,
      iconBg: '#ffe4e6',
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
        color: '#0369a1',
        bg: '#e0f2fe',
        border: '1px solid #bae6fd',
      }}
      subtitleText={`Employee ID: ${(user as any)?.employeeId || user?.carePulseId || 'VIT-LAB'}`}
      onHeaderClick={() => navigate('/employee/profile')}
      items={employeeItems}
      onLogout={handleLogout}
    />
  );
};
