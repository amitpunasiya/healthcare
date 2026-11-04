import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  Activity,
  User as UserIcon,
  LogOut,
  Calendar,
  Home,
  Users,
  CalendarCheck,
  CalendarClock,
  History,
  Headphones,
  ShieldCheck,
  AlertTriangle,
  Bell,
  Settings,
  ChevronRight,
  Shield,
  CheckCircle2,
  Wallet
} from 'lucide-react';
import { NotificationBell } from './NotificationBell';
import { VitlojasLogo } from './VitlojasLogo';

export const Navbar: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const profileButtonRef = useRef<HTMLButtonElement>(null);

  const isActive = (path: string) => location.pathname === path;

  // Close profile dropdown on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && profileDropdownOpen) {
        setProfileDropdownOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [profileDropdownOpen]);

  // Close profile dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        profileDropdownOpen &&
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node) &&
        profileButtonRef.current &&
        !profileButtonRef.current.contains(e.target as Node)
      ) {
        setProfileDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [profileDropdownOpen]);

  const handleBookNow = () => {
    setProfileDropdownOpen(false);
    navigate('/book?mode=HOME_VISIT');
  };

  const handleProfileIconClick = () => {
    if (!user) {
      navigate('/auth/login');
      return;
    }
    if (user.role === 'CUSTOMER' || user.role === 'PROVIDER') {
      setProfileDropdownOpen(!profileDropdownOpen);
    } else if (user.role === 'ADMIN') {
      window.location.href = 'http://localhost:5174';
    } else {
      navigate('/customer/dashboard');
    }
  };

  const handleMenuItemClick = (path: string) => {
    setProfileDropdownOpen(false);
    navigate(path);
  };

  const handleLogoutClick = () => {
    setProfileDropdownOpen(false);
    logout();
    navigate(user?.role === 'PROVIDER' ? '/auth/login' : '/');
  };

  // 8 Specific Profile Options for Customer in strict order:
  // 1. Current Bookings
  // 2. Booking History
  // 3. Help & Support
  // 4. Safety
  // 5. Complaints
  // 6. Notifications
  // 7. Settings
  // 8. Logout
  const customerMenuItems = [
    {
      id: 'current-bookings',
      label: 'Current Bookings',
      path: '/customer/bookings/current',
      icon: <CalendarClock size={18} color="#0284c7" />,
      badge: 'Active',
      badgeColor: '#0284c7',
    },
    {
      id: 'booking-history',
      label: 'Booking History',
      path: '/customer/bookings/history',
      icon: <History size={18} color="#0d9488" />,
    },
    {
      id: 'help-support',
      label: 'Help & Support',
      path: '/help-support',
      icon: <Headphones size={18} color="#3b82f6" />,
    },
    {
      id: 'safety',
      label: 'Safety',
      path: '/safety',
      icon: <ShieldCheck size={18} color="#16a34a" />,
    },
    {
      id: 'complaints',
      label: 'Complaints',
      path: '/complaints',
      icon: <AlertTriangle size={18} color="#f59e0b" />,
    },
    {
      id: 'notifications',
      label: 'Notifications',
      path: '/notifications',
      icon: <Bell size={18} color="#8b5cf6" />,
    },
    {
      id: 'settings',
      label: 'Settings',
      path: '/settings',
      icon: <Settings size={18} color="#475569" />,
    },
  ];

  // 9 Specific Profile Options for Provider in strict order:
  // 1. My Profile
  // 2. Payments & Earnings
  // 3. My Bookings
  // 4. Complaints
  // 5. Help Center
  // 6. Safety
  // 7. Notifications
  // 8. Settings
  // 9. Logout
  const providerMenuItems = [
    {
      id: 'provider-profile',
      label: 'My Profile',
      path: '/provider/profile',
      icon: <UserIcon size={18} color="#0284c7" />,
    },
    {
      id: 'provider-earnings',
      label: 'Payments & Earnings',
      path: '/provider/earnings',
      icon: <Wallet size={18} color="#16a34a" />,
      badge: 'Payouts',
      badgeColor: '#16a34a',
    },
    {
      id: 'provider-bookings',
      label: 'My Bookings',
      path: '/provider/bookings',
      icon: <CalendarClock size={18} color="#0d9488" />,
    },
    {
      id: 'provider-complaints',
      label: 'Complaints',
      path: '/provider/complaints',
      icon: <AlertTriangle size={18} color="#f59e0b" />,
    },
    {
      id: 'provider-help',
      label: 'Help Center',
      path: '/provider/help-support',
      icon: <Headphones size={18} color="#3b82f6" />,
    },
    {
      id: 'provider-safety',
      label: 'Safety',
      path: '/provider/safety',
      icon: <ShieldCheck size={18} color="#10b981" />,
    },
    {
      id: 'provider-notifications',
      label: 'Notifications',
      path: '/provider/notifications',
      icon: <Bell size={18} color="#8b5cf6" />,
    },
    {
      id: 'provider-settings',
      label: 'Settings',
      path: '/provider/settings',
      icon: <Settings size={18} color="#475569" />,
    },
  ];

  // Customer photo or fallback
  const userPhoto = user?.profile?.photo || user?.photo;
  const userInitial = (user?.fullName || user?.phone || 'C')[0].toUpperCase();

  return (
    <>
      <header
        style={{
          backgroundColor: 'rgba(255, 255, 255, 0.96)',
          backdropFilter: 'blur(12px)',
          borderBottom: '1px solid var(--border)',
          position: 'sticky',
          top: 0,
          zIndex: 100,
        }}
      >
        <div
          className="container"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            height: '62px',
          }}
        >
          {/* Vitlojas Brand Logo */}
          <Link
            to={user?.role === 'PROVIDER' ? "/provider/dashboard" : "/"}
            onClick={() => setProfileDropdownOpen(false)}
            style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', textDecoration: 'none' }}
          >
            <VitlojasLogo size="md" variant="icon" theme="light" />
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <div style={{ display: 'flex', alignItems: 'baseline', fontSize: '1.35rem', fontWeight: 900, letterSpacing: '-0.02em', lineHeight: 1 }}>
                  <span style={{ color: '#0f172a' }}>Vit</span>
                  <span style={{ color: '#ca8a04', textShadow: '0 0 1px rgba(0,0,0,0.2)' }}>lojas</span>
                </div>
                {(user?.role === 'PROVIDER' || location.pathname.startsWith('/provider')) && (
                  <span
                    style={{
                      fontSize: '0.65rem',
                      fontWeight: 800,
                      backgroundColor: '#0b0f17',
                      color: '#EFF76E',
                      padding: '0.15rem 0.45rem',
                      borderRadius: '4px',
                      textTransform: 'uppercase',
                      letterSpacing: '0.05em',
                    }}
                  >
                    PARTNER
                  </span>
                )}
              </div>
              <span
                className="hide-on-mobile"
                style={{
                  fontSize: '0.65rem',
                  color: '#64748b',
                  fontWeight: 700,
                  letterSpacing: '0.05em',
                }}
              >
                HOME VISIT HEALTHCARE • INDIA 🇮🇳
              </span>
            </div>
          </Link>

          {/* Desktop Navigation Links */}
          <nav className="hide-on-mobile" style={{ display: 'flex', alignItems: 'center', gap: '1.5rem' }}>
            {user?.role === 'PROVIDER' ? (
              <>
                <Link
                  to="/provider/dashboard"
                  style={{
                    fontWeight: isActive('/provider/dashboard') ? 700 : 600,
                    color: isActive('/provider/dashboard') ? 'var(--primary)' : 'var(--text-main)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    fontSize: '0.9rem',
                    textDecoration: 'none',
                  }}
                >
                  <Home size={16} /> Dashboard
                </Link>
                <Link
                  to="/provider/bookings"
                  style={{
                    fontWeight: isActive('/provider/bookings') ? 700 : 600,
                    color: isActive('/provider/bookings') ? 'var(--primary)' : 'var(--text-muted)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    fontSize: '0.9rem',
                    textDecoration: 'none',
                  }}
                >
                  <CalendarClock size={16} /> My Bookings
                </Link>
                <Link
                  to="/provider/earnings"
                  style={{
                    fontWeight: isActive('/provider/earnings') ? 700 : 600,
                    color: isActive('/provider/earnings') ? 'var(--primary)' : 'var(--text-muted)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    fontSize: '0.9rem',
                    textDecoration: 'none',
                  }}
                >
                  <Wallet size={16} /> Earnings
                </Link>
                <Link
                  to="/provider/help-support"
                  style={{
                    fontWeight: isActive('/provider/help-support') ? 700 : 600,
                    color: isActive('/provider/help-support') ? 'var(--primary)' : 'var(--text-muted)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    fontSize: '0.9rem',
                    textDecoration: 'none',
                  }}
                >
                  <Headphones size={16} /> Support
                </Link>
              </>
            ) : (
              <>
                <Link
                  to="/"
                  style={{
                    fontWeight: isActive('/') ? 700 : 600,
                    color: isActive('/') ? 'var(--primary)' : 'var(--text-main)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    fontSize: '0.9rem',
                    textDecoration: 'none',
                  }}
                >
                  <Home size={16} /> Home
                </Link>
                <Link
                  to="/services"
                  style={{
                    fontWeight: isActive('/services') ? 700 : 600,
                    color: isActive('/services') ? 'var(--primary)' : 'var(--text-muted)',
                    fontSize: '0.9rem',
                    textDecoration: 'none',
                  }}
                >
                  Services
                </Link>
                <Link
                  to="/providers"
                  style={{
                    fontWeight: isActive('/providers') ? 700 : 600,
                    color: isActive('/providers') ? 'var(--primary)' : 'var(--text-muted)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    fontSize: '0.9rem',
                    textDecoration: 'none',
                  }}
                >
                  <Users size={16} /> Professionals
                </Link>
              </>
            )}
          </nav>

          {/* Right Header Actions */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            {/* Real-Time Notifications for Authenticated Users */}
            {user && <NotificationBell />}

            {/* Preserved BOOK NOW CTA Button (Only for Non-Providers) */}
            {!location.pathname.startsWith('/provider') && user?.role !== 'PROVIDER' && (
              <button
                onClick={handleBookNow}
                className="btn btn-primary"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  padding: '0.45rem 1rem',
                  fontSize: '0.85rem',
                  fontWeight: 800,
                  borderRadius: '999px',
                  minHeight: '38px',
                  boxShadow: '0 4px 12px rgba(2, 132, 199, 0.28)',
                  cursor: 'pointer',
                }}
              >
                <CalendarCheck size={15} /> BOOK NOW
              </button>
            )}

            {/* PROFILE ICON (Replaces hamburger menu for Customer & Provider) */}
            <div style={{ position: 'relative' }}>
              <button
                ref={profileButtonRef}
                onClick={handleProfileIconClick}
                aria-label={user?.role === 'PROVIDER' ? 'Provider Profile Menu' : 'Customer Profile Menu'}
                aria-expanded={profileDropdownOpen}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: '40px',
                  height: '40px',
                  borderRadius: '50%',
                  backgroundColor: profileDropdownOpen ? '#e0f2fe' : '#f8fafc',
                  border: profileDropdownOpen ? '2px solid #0284c7' : '1.5px solid #cbd5e1',
                  color: '#0284c7',
                  cursor: 'pointer',
                  padding: 0,
                  transition: 'all 0.2s ease',
                  overflow: 'hidden',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
                }}
              >
                {user ? (
                  userPhoto ? (
                    <img
                      src={userPhoto}
                      alt={user.fullName || (user.role === 'PROVIDER' ? 'Provider Profile' : 'Customer Profile')}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      onError={(e) => {
                        (e.target as HTMLImageElement).style.display = 'none';
                      }}
                    />
                  ) : (
                    <span style={{ fontWeight: 800, fontSize: '0.95rem' }}>{userInitial}</span>
                  )
                ) : (
                  <UserIcon size={20} color="#475569" />
                )}
              </button>

              {/* CUSTOMER PROFILE DROPDOWN MENU */}
              {profileDropdownOpen && user && user.role === 'CUSTOMER' && (
                <>
                  {/* Backdrop for click outside on small screens */}
                  <div
                    style={{
                      position: 'fixed',
                      top: 0,
                      left: 0,
                      right: 0,
                      bottom: 0,
                      backgroundColor: 'rgba(15, 23, 42, 0.2)',
                      zIndex: 998,
                    }}
                    onClick={() => setProfileDropdownOpen(false)}
                  />

                  <div
                    ref={dropdownRef}
                    style={{
                      position: 'absolute',
                      top: 'calc(100% + 8px)',
                      right: 0,
                      width: '300px',
                      backgroundColor: '#ffffff',
                      borderRadius: '16px',
                      boxShadow: '0 15px 35px -5px rgba(0, 0, 0, 0.15), 0 5px 15px rgba(0,0,0,0.07)',
                      border: '1px solid #e2e8f0',
                      zIndex: 999,
                      overflow: 'hidden',
                      animation: 'fadeIn 0.15s ease-out',
                    }}
                  >
                    {/* Header: Customer Card */}
                    <div
                      style={{
                        padding: '1.1rem 1.25rem',
                        backgroundColor: '#f8fafc',
                        borderBottom: '1px solid #f1f5f9',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.75rem',
                      }}
                    >
                      <div
                        style={{
                          width: '44px',
                          height: '44px',
                          borderRadius: '50%',
                          backgroundColor: '#e0f2fe',
                          color: '#0284c7',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '1.1rem',
                          fontWeight: 800,
                          overflow: 'hidden',
                          border: '2px solid #ffffff',
                          boxShadow: '0 2px 4px rgba(0,0,0,0.06)',
                          flexShrink: 0,
                        }}
                      >
                        {userPhoto ? (
                          <img
                            src={userPhoto}
                            alt={user.fullName || 'Profile'}
                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                            onError={(e) => {
                              (e.target as HTMLImageElement).style.display = 'none';
                            }}
                          />
                        ) : (
                          <span>{userInitial}</span>
                        )}
                      </div>
                      <div style={{ flex: 1, overflow: 'hidden' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                          <span
                            style={{
                              fontSize: '0.95rem',
                              fontWeight: 700,
                              color: '#0f172a',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              maxWidth: '140px',
                            }}
                          >
                            {user.fullName || 'Customer'}
                          </span>
                          <span title="Verified Customer" style={{ display: 'flex' }}>
                            <CheckCircle2 size={14} color="#16a34a" />
                          </span>
                        </div>
                        <div
                          style={{
                            fontSize: '0.78rem',
                            color: '#64748b',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {user.phone || user.email || 'Vitlojas Customer'}
                        </div>
                      </div>
                    </div>

                    {/* Menu Options (1 through 7) */}
                    <div style={{ padding: '0.45rem 0' }}>
                      {customerMenuItems.map((item, idx) => {
                        const active = location.pathname === item.path;
                        return (
                          <button
                            key={item.id}
                            onClick={() => handleMenuItemClick(item.path)}
                            style={{
                              width: '100%',
                              padding: '0.7rem 1.25rem',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              background: active ? '#f0fdf4' : 'transparent',
                              border: 'none',
                              color: active ? '#166534' : '#1e293b',
                              fontSize: '0.9rem',
                              fontWeight: active ? 700 : 500,
                              cursor: 'pointer',
                              textAlign: 'left',
                              transition: 'background 0.15s ease',
                            }}
                            onMouseEnter={(e) => {
                              if (!active) (e.currentTarget.style.backgroundColor = '#f8fafc');
                            }}
                            onMouseLeave={(e) => {
                              if (!active) (e.currentTarget.style.backgroundColor = 'transparent');
                            }}
                          >
                            <span style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                              {item.icon}
                              <span>
                                <span style={{ color: '#94a3b8', fontSize: '0.78rem', marginRight: '0.4rem', fontWeight: 600 }}>
                                  {idx + 1}.
                                </span>
                                {item.label}
                              </span>
                            </span>
                            {item.badge ? (
                              <span
                                style={{
                                  fontSize: '0.7rem',
                                  fontWeight: 700,
                                  backgroundColor: '#e0f2fe',
                                  color: item.badgeColor,
                                  padding: '0.15rem 0.45rem',
                                  borderRadius: '999px',
                                }}
                              >
                                {item.badge}
                              </span>
                            ) : (
                              <ChevronRight size={14} color="#cbd5e1" />
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {/* Option 8: Logout */}
                    <div
                      style={{
                        borderTop: '1px solid #f1f5f9',
                        padding: '0.45rem 0',
                        backgroundColor: '#fff',
                      }}
                    >
                      <button
                        onClick={handleLogoutClick}
                        style={{
                          width: '100%',
                          padding: '0.75rem 1.25rem',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.75rem',
                          background: 'none',
                          border: 'none',
                          color: '#dc2626',
                          fontSize: '0.9rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                          textAlign: 'left',
                          transition: 'background 0.15s ease',
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.backgroundColor = '#fef2f2';
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.backgroundColor = 'transparent';
                        }}
                      >
                        <LogOut size={18} color="#dc2626" />
                        <span>
                          <span style={{ color: '#f87171', fontSize: '0.78rem', marginRight: '0.4rem', fontWeight: 600 }}>
                            8.
                          </span>
                          Logout
                        </span>
                      </button>
                    </div>
                  </div>
                </>
              )}

              {/* PROVIDER PROFILE DROPDOWN MENU */}
              {profileDropdownOpen && user && user.role === 'PROVIDER' && (
                <>
                  {/* Backdrop for click outside on small screens */}
                  <div
                    style={{
                      position: 'fixed',
                      top: 0,
                      left: 0,
                      right: 0,
                      bottom: 0,
                      backgroundColor: 'rgba(15, 23, 42, 0.2)',
                      zIndex: 998,
                    }}
                    onClick={() => setProfileDropdownOpen(false)}
                  />

                  <div
                    ref={dropdownRef}
                    style={{
                      position: 'absolute',
                      top: 'calc(100% + 8px)',
                      right: 0,
                      width: '310px',
                      backgroundColor: '#ffffff',
                      borderRadius: '16px',
                      boxShadow: '0 15px 35px -5px rgba(0, 0, 0, 0.15), 0 5px 15px rgba(0,0,0,0.07)',
                      border: '1px solid #e2e8f0',
                      zIndex: 999,
                      overflow: 'hidden',
                      animation: 'fadeIn 0.15s ease-out',
                    }}
                  >
                    {/* Header: Provider Card */}
                    <div
                      style={{
                        padding: '1.1rem 1.25rem',
                        backgroundColor: '#f8fafc',
                        borderBottom: '1px solid #f1f5f9',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.75rem',
                      }}
                    >
                      <div
                        style={{
                          width: '46px',
                          height: '46px',
                          borderRadius: '50%',
                          backgroundColor: '#e0f2fe',
                          color: '#0284c7',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '1.15rem',
                          fontWeight: 800,
                          overflow: 'hidden',
                          border: '2px solid #ffffff',
                          boxShadow: '0 2px 4px rgba(0,0,0,0.06)',
                          flexShrink: 0,
                        }}
                      >
                        {userPhoto ? (
                          <img
                            src={userPhoto}
                            alt={user.fullName || 'Provider Profile'}
                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                            onError={(e) => {
                              (e.target as HTMLImageElement).style.display = 'none';
                            }}
                          />
                        ) : (
                          <span>{userInitial}</span>
                        )}
                      </div>
                      <div style={{ flex: 1, overflow: 'hidden' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                          <span
                            style={{
                              fontSize: '0.95rem',
                              fontWeight: 700,
                              color: '#0f172a',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              maxWidth: '140px',
                            }}
                          >
                            {user.fullName || 'Healthcare Provider'}
                          </span>
                          <span title="Vitlojas Partner" style={{ display: 'flex' }}>
                            <CheckCircle2 size={14} color="#16a34a" />
                          </span>
                        </div>
                        <div
                          style={{
                            fontSize: '0.75rem',
                            color: '#0284c7',
                            fontWeight: 700,
                            marginTop: '1px',
                          }}
                        >
                          {user.verificationStatus === 'VERIFIED' ? 'Verified Specialist' : 'Pending Verification'}
                        </div>
                        <div
                          style={{
                            fontSize: '0.75rem',
                            color: '#64748b',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {user.phone || user.email || 'Partner Account'}
                        </div>
                      </div>
                    </div>

                    {/* Menu Options (1 through 8) */}
                    <div style={{ padding: '0.45rem 0', maxHeight: '360px', overflowY: 'auto' }}>
                      {providerMenuItems.map((item, idx) => {
                        const active = location.pathname === item.path;
                        return (
                          <button
                            key={item.id}
                            onClick={() => handleMenuItemClick(item.path)}
                            style={{
                              width: '100%',
                              padding: '0.68rem 1.25rem',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              background: active ? '#f0fdf4' : 'transparent',
                              border: 'none',
                              color: active ? '#166534' : '#1e293b',
                              fontSize: '0.88rem',
                              fontWeight: active ? 700 : 500,
                              cursor: 'pointer',
                              textAlign: 'left',
                              transition: 'background 0.15s ease',
                            }}
                            onMouseEnter={(e) => {
                              if (!active) (e.currentTarget.style.backgroundColor = '#f8fafc');
                            }}
                            onMouseLeave={(e) => {
                              if (!active) (e.currentTarget.style.backgroundColor = 'transparent');
                            }}
                          >
                            <span style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                              {item.icon}
                              <span>
                                <span style={{ color: '#94a3b8', fontSize: '0.78rem', marginRight: '0.4rem', fontWeight: 600 }}>
                                  {idx + 1}.
                                </span>
                                {item.label}
                              </span>
                            </span>
                            {item.badge ? (
                              <span
                                style={{
                                  fontSize: '0.68rem',
                                  fontWeight: 700,
                                  backgroundColor: '#dcfce7',
                                  color: item.badgeColor,
                                  padding: '0.12rem 0.45rem',
                                  borderRadius: '999px',
                                }}
                              >
                                {item.badge}
                              </span>
                            ) : (
                              <ChevronRight size={14} color="#cbd5e1" />
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {/* Option 9: Logout */}
                    <div
                      style={{
                        borderTop: '1px solid #f1f5f9',
                        padding: '0.45rem 0',
                        backgroundColor: '#fff',
                      }}
                    >
                      <button
                        onClick={handleLogoutClick}
                        style={{
                          width: '100%',
                          padding: '0.75rem 1.25rem',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.75rem',
                          background: 'none',
                          border: 'none',
                          color: '#dc2626',
                          fontSize: '0.9rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                          textAlign: 'left',
                          transition: 'background 0.15s ease',
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.backgroundColor = '#fef2f2';
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.backgroundColor = 'transparent';
                        }}
                      >
                        <LogOut size={18} color="#dc2626" />
                        <span>
                          <span style={{ color: '#f87171', fontSize: '0.78rem', marginRight: '0.4rem', fontWeight: 600 }}>
                            9.
                          </span>
                          Logout
                        </span>
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </header>
    </>
  );
};
