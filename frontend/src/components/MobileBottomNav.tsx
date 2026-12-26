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
      active:
        isActive('/customer/bookings') ||
        isActive('/bookings') ||
        isActive('/booking-live') ||
        isActive('/booking-success'),
    },
    {
      label: 'Profile',
      path: user ? '/customer/menu' : '/auth/login',
      icon: User,
      active:
        isActive('/customer/menu') ||
        isActive('/settings') ||
        isActive('/customer/profile') ||
        isActive('/customer/ratings') ||
        isActive('/refer-earn') ||
        isActive('/customer/dashboard') ||
        isActive('/auth') ||
        isActive('/safety') ||
        isActive('/complaints') ||
        isActive('/notifications') ||
        isActive('/help-support'),
    },
  ];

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
      active:
        isActive('/provider/menu') ||
        isActive('/provider/profile') ||
        isActive('/provider/ratings') ||
        isActive('/provider/settings'),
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
        backgroundColor: 'var(--color-surface)',
        borderTop: '1px solid var(--color-border)',
        boxShadow: 'var(--shadow-md)',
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
            aria-current={isCurrent ? 'page' : undefined}
            className={`mobile-nav-tab ${isCurrent ? 'active' : ''}`}
            style={{
              flex: 1,
              minHeight: 'var(--touch-min)',
              height: '100%',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 'var(--space-1)',
              textDecoration: 'none',
              color: isCurrent ? 'var(--color-primary)' : 'var(--color-text-muted)',
              fontSize: 'var(--text-xs)',
              fontWeight: isCurrent ? 700 : 600,
              position: 'relative',
              transition: 'color var(--transition-fast)',
            }}
          >
            {isCurrent && (
              <span
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  top: 0,
                  width: '28px',
                  height: '3px',
                  backgroundColor: 'var(--color-primary)',
                  borderRadius: '0 0 4px 4px',
                }}
              />
            )}
            <IconComponent size={20} strokeWidth={2} aria-hidden="true" />
            <span>{tab.label}</span>
          </Link>
        );
      })}
    </nav>
  );
};
