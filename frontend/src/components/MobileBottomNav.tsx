import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Home, CalendarCheck, Calendar, User, TrendingUp, LayoutDashboard } from 'lucide-react';

export const MobileBottomNav: React.FC = () => {
  const { user } = useAuth();
  const location = useLocation();

  const normalizedRole = String(user?.role || '').toUpperCase().trim();
  if (['LAB', 'LAB_EMPLOYEE', 'CLINIC', 'ADMIN'].includes(normalizedRole)) {
    return null;
  }

  const isProvider = location.pathname.startsWith('/provider') || normalizedRole === 'PROVIDER';

  const isActive = (path: string, exact = false) => {
    if (exact) {
      return location.pathname === path;
    }
    if (path === '/') {
      return location.pathname === '/';
    }
    return location.pathname.startsWith(path);
  };

  // Customer navigation items
  const customerTabs = [
    {
      label: 'Home',
      path: '/',
      icon: Home,
      active: isActive('/', true),
    },
    {
      label: 'Book Visit',
      path: '/book?mode=HOME_VISIT',
      icon: CalendarCheck,
      active: isActive('/book') || isActive('/services'),
    },
    {
      label: 'Bookings',
      path: user ? '/customer/bookings/current' : '/auth/login?redirect=/customer/bookings/current',
      icon: Calendar,
      active: isActive('/customer/bookings') || isActive('/bookings') || isActive('/booking-live') || isActive('/booking-success'),
    },
    {
      label: 'Profile',
      path: user ? '/customer/menu' : '/auth/login',
      icon: User,
      active: isActive('/customer/menu') || isActive('/settings') || isActive('/customer/profile') || isActive('/customer/ratings') || isActive('/refer-earn') || isActive('/customer/dashboard') || isActive('/auth') || isActive('/safety') || isActive('/complaints') || isActive('/notifications') || isActive('/help-support'),
    },
  ];

  // Provider navigation items
  const providerTabs = [
    {
      label: 'Dashboard',
      path: '/provider/dashboard',
      icon: LayoutDashboard,
      active: isActive('/provider/dashboard'),
    },
    {
      label: 'Requests',
      path: '/provider/bookings',
      icon: Calendar,
      active: isActive('/provider/bookings'),
    },
    {
      label: 'Earnings',
      path: '/provider/earnings',
      icon: TrendingUp,
      active: isActive('/provider/earnings'),
    },
    {
      label: 'Profile',
      path: '/provider/menu',
      icon: User,
      active: isActive('/provider/menu') || isActive('/provider/profile') || isActive('/provider/ratings') || isActive('/provider/settings'),
    },
  ];

  const tabs = isProvider ? providerTabs : customerTabs;

  return (
    <nav
      className="mobile-bottom-nav"
      aria-label="Mobile Navigation"
      style={{
        position: 'fixed',
        bottom: 0,
        left: 0,
        right: 0,
        backgroundColor: 'rgba(255, 255, 255, 0.96)',
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
        borderTop: '1px solid rgba(226, 232, 240, 0.9)',
        boxShadow: '0 -4px 20px rgba(15, 23, 42, 0.06)',
        zIndex: 999,
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        height: 'calc(64px + env(safe-area-inset-bottom, 0px))',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-around',
      }}
    >
      {tabs.map((tab) => {
        const IconComponent = tab.icon;
        const isCurrent = tab.active;

        return (
          <Link
            key={tab.label}
            to={tab.path}
            className={`mobile-nav-tab ${isCurrent ? 'active' : ''}`}
            style={{
              flex: 1,
              height: '100%',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              textDecoration: 'none',
              color: isCurrent ? '#0284c7' : '#64748b',
              position: 'relative',
              transition: 'all 0.18s ease-in-out',
              WebkitTapHighlightColor: 'transparent',
              touchAction: 'manipulation',
            }}
          >
            {/* Active Pill Indicator */}
            <div
              style={{
                width: isCurrent ? '40px' : '0px',
                height: '3px',
                backgroundColor: isCurrent ? '#0284c7' : 'transparent',
                borderRadius: '999px',
                position: 'absolute',
                top: 0,
                transition: 'width 0.2s ease',
              }}
            />

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '34px',
                height: '28px',
                borderRadius: '10px',
                backgroundColor: isCurrent ? '#e0f2fe' : 'transparent',
                transition: 'background-color 0.2s ease, transform 0.15s ease',
                transform: isCurrent ? 'scale(1.08)' : 'scale(1)',
                marginBottom: '2px',
              }}
            >
              <IconComponent size={20} strokeWidth={isCurrent ? 2.5 : 2} color={isCurrent ? '#0284c7' : '#64748b'} />
            </div>

            <span
              style={{
                fontSize: '0.72rem',
                fontWeight: isCurrent ? 800 : 600,
                letterSpacing: '-0.01em',
                lineHeight: 1,
                color: isCurrent ? '#0284c7' : '#64748b',
              }}
            >
              {tab.label}
            </span>
          </Link>
        );
      })}
    </nav>
  );
};
