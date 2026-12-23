import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  User as UserIcon,
  LogOut,
  Home,
  Users,
  CalendarCheck,
  CalendarClock,
  Headphones,
  Wallet,
  ChevronRight,
} from 'lucide-react';
import { NotificationBell } from './NotificationBell';
import { VitlojasLogo } from './VitlojasLogo';
import { getAdminPortalUrl } from '../utils/adminUrl';

export const Navbar: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  // Lightweight dropdown ONLY for portal roles (LAB, LAB_EMPLOYEE, CLINIC) that don't have a /menu page
  const [portalMenuOpen, setPortalMenuOpen] = useState(false);
  const [showPortalLogoutConfirm, setShowPortalLogoutConfirm] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const profileButtonRef = useRef<HTMLButtonElement>(null);

  const isActive = (path: string) => location.pathname === path;

  const normalizedRole = String(user?.role || '').toUpperCase().trim();

  // Close portal dropdown on route change
  useEffect(() => {
    setPortalMenuOpen(false);
  }, [location.pathname]);

  // Close portal dropdown or confirm dialog on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPortalMenuOpen(false);
        setShowPortalLogoutConfirm(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Close portal dropdown on click outside
  useEffect(() => {
    if (!portalMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node) &&
        profileButtonRef.current &&
        !profileButtonRef.current.contains(e.target as Node)
      ) {
        setPortalMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [portalMenuOpen]);

  const handleBookNow = () => {
    setPortalMenuOpen(false);
    navigate('/book?mode=HOME_VISIT');
  };

  const getRoleHomePath = () => {
    if (normalizedRole === 'PROVIDER') return '/provider/dashboard';
    if (normalizedRole === 'LAB') return '/lab/dashboard';
    if (normalizedRole === 'LAB_EMPLOYEE') return '/employee/portal';
    if (normalizedRole === 'CLINIC') return '/clinic/dashboard';
    return '/';
  };

  const handleProfileIconClick = () => {
    if (!user) {
      navigate('/auth/login');
      return;
    }

    if (normalizedRole === 'CUSTOMER') {
      navigate('/customer/menu');
      return;
    }

    if (normalizedRole === 'PROVIDER') {
      navigate('/provider/menu');
      return;
    }

    if (normalizedRole === 'LAB') {
      navigate('/lab/menu');
      return;
    }

    if (normalizedRole === 'LAB_EMPLOYEE') {
      navigate('/employee/menu');
      return;
    }

    if (normalizedRole === 'ADMIN') {
      window.location.href = getAdminPortalUrl();
      return;
    }

    if (normalizedRole === 'CLINIC') {
      setPortalMenuOpen((prev) => !prev);
      return;
    }

    navigate('/customer/menu');
  };

  const handleConfirmPortalLogout = async () => {
    setShowPortalLogoutConfirm(false);
    setPortalMenuOpen(false);
    await logout();
    navigate('/auth/login', { replace: true });
  };

  const isProfileMenuActive =
    (normalizedRole === 'CUSTOMER' && location.pathname === '/customer/menu') ||
    (normalizedRole === 'PROVIDER' && location.pathname === '/provider/menu') ||
    (normalizedRole === 'LAB' && location.pathname === '/lab/menu') ||
    (normalizedRole === 'LAB_EMPLOYEE' && location.pathname === '/employee/menu') ||
    portalMenuOpen;

  const userPhoto = user?.profile?.photo || user?.photo;
  const userInitial = (user?.fullName || user?.profile?.fullName || user?.phone || 'V')[0].toUpperCase();

  return (
    <>
      <header
        style={{
          backgroundColor: '#ffffff',
          borderBottom: '1px solid var(--border)',
          boxShadow: '0 1px 4px rgba(15, 23, 42, 0.04)',
          position: 'sticky',
          top: 0,
          zIndex: 1000,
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
            to={getRoleHomePath()}
            onClick={() => setPortalMenuOpen(false)}
            style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', textDecoration: 'none' }}
          >
            <VitlojasLogo size="md" variant="icon" theme="light" />
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <div style={{ display: 'flex', alignItems: 'baseline', fontSize: '1.35rem', fontWeight: 900, letterSpacing: '0.02em', lineHeight: 1 }}>
                  <span style={{ color: '#0f172a', textTransform: 'uppercase' }}>VITLOJAS</span>
                </div>
                {(normalizedRole === 'PROVIDER' || location.pathname.startsWith('/provider')) && (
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
                style={{
                  fontSize: '0.68rem',
                  color: '#0284c7',
                  fontWeight: 700,
                  letterSpacing: '0.01em',
                  display: 'block',
                  marginTop: '1px',
                }}
              >
                Your Health, Our Care.
              </span>
            </div>
          </Link>

          {/* Desktop Navigation Links */}
          <nav className="hide-on-mobile" style={{ display: 'flex', alignItems: 'center', gap: '1.5rem' }}>
            {normalizedRole === 'PROVIDER' ? (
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
            ) : normalizedRole === 'LAB' ? (
              <>
                <Link
                  to="/lab/dashboard"
                  style={{
                    fontWeight: isActive('/lab/dashboard') ? 700 : 600,
                    color: isActive('/lab/dashboard') ? 'var(--primary)' : 'var(--text-main)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    fontSize: '0.9rem',
                    textDecoration: 'none',
                  }}
                >
                  <Home size={16} /> Lab Dashboard
                </Link>
                <Link
                  to="/lab/bookings"
                  style={{
                    fontWeight: isActive('/lab/bookings') ? 700 : 600,
                    color: isActive('/lab/bookings') ? 'var(--primary)' : 'var(--text-muted)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    fontSize: '0.9rem',
                    textDecoration: 'none',
                  }}
                >
                  <CalendarClock size={16} /> Lab Bookings
                </Link>
              </>
            ) : normalizedRole === 'LAB_EMPLOYEE' ? (
              <Link
                to="/employee/portal"
                style={{
                  fontWeight: 700,
                  color: 'var(--primary)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  fontSize: '0.9rem',
                  textDecoration: 'none',
                }}
              >
                <Home size={16} /> Employee Portal
              </Link>
            ) : normalizedRole === 'CLINIC' ? (
              <>
                <Link
                  to="/clinic/dashboard"
                  style={{
                    fontWeight: isActive('/clinic/dashboard') ? 700 : 600,
                    color: isActive('/clinic/dashboard') ? 'var(--primary)' : 'var(--text-main)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    fontSize: '0.9rem',
                    textDecoration: 'none',
                  }}
                >
                  <Home size={16} /> Clinic Dashboard
                </Link>
                <Link
                  to="/clinic/bookings"
                  style={{
                    fontWeight: isActive('/clinic/bookings') ? 700 : 600,
                    color: isActive('/clinic/bookings') ? 'var(--primary)' : 'var(--text-muted)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    fontSize: '0.9rem',
                    textDecoration: 'none',
                  }}
                >
                  <CalendarClock size={16} /> Bookings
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
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', position: 'relative', zIndex: 1002 }}>
            {/* Real-Time Notifications for Authenticated Users */}
            {user && <NotificationBell />}

            {/* Preserved BOOK NOW CTA Button (Strictly for Customers / Unauthenticated Visitors) */}
            {!location.pathname.startsWith('/provider') &&
              !location.pathname.startsWith('/lab') &&
              !location.pathname.startsWith('/employee') &&
              !location.pathname.startsWith('/clinic') &&
              (!user || normalizedRole === 'CUSTOMER') && (
                <button
                  type="button"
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

            {/* PROFILE AVATAR BUTTON — Directly opens /customer/menu or /provider/menu */}
            <div style={{ position: 'relative', zIndex: 1002 }}>
              <button
                ref={profileButtonRef}
                type="button"
                data-testid="navbar-profile-avatar"
                onClick={handleProfileIconClick}
                title={
                  !user
                    ? 'Sign in to Vitlojas'
                    : normalizedRole === 'PROVIDER'
                    ? 'Open Provider Profile Menu'
                    : normalizedRole === 'CUSTOMER'
                    ? 'Open Customer Profile Menu'
                    : 'Account Menu'
                }
                aria-label={
                  !user
                    ? 'Sign In'
                    : normalizedRole === 'PROVIDER'
                    ? 'Provider Profile Menu'
                    : 'Customer Profile Menu'
                }
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: '42px',
                  height: '42px',
                  borderRadius: '50%',
                  backgroundColor: isProfileMenuActive ? '#e0f2fe' : '#f8fafc',
                  border: isProfileMenuActive ? '2.5px solid #0284c7' : '1.5px solid #cbd5e1',
                  color: '#0284c7',
                  cursor: 'pointer',
                  padding: 0,
                  transition: 'transform 0.15s ease, box-shadow 0.15s ease, border-color 0.15s ease, background-color 0.15s ease',
                  overflow: 'hidden',
                  boxShadow: isProfileMenuActive
                    ? '0 0 0 3px rgba(2, 132, 199, 0.18)'
                    : '0 1px 3px rgba(0, 0, 0, 0.08)',
                  position: 'relative',
                  zIndex: 1002,
                  pointerEvents: 'auto',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.borderColor = '#0284c7';
                  e.currentTarget.style.backgroundColor = '#e0f2fe';
                  e.currentTarget.style.transform = 'scale(1.04)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.borderColor = isProfileMenuActive ? '#0284c7' : '#cbd5e1';
                  e.currentTarget.style.backgroundColor = isProfileMenuActive ? '#e0f2fe' : '#f8fafc';
                  e.currentTarget.style.transform = 'scale(1)';
                }}
                onMouseDown={(e) => {
                  e.currentTarget.style.transform = 'scale(0.95)';
                }}
                onMouseUp={(e) => {
                  e.currentTarget.style.transform = 'scale(1.04)';
                }}
              >
                {user ? (
                  userPhoto ? (
                    <img
                      src={userPhoto}
                      alt={user.fullName || (normalizedRole === 'PROVIDER' ? 'Provider Profile' : 'Customer Profile')}
                      style={{ width: '100%', height: '100%', objectFit: 'cover', pointerEvents: 'none' }}
                      onError={(e) => {
                        (e.target as HTMLImageElement).style.display = 'none';
                      }}
                    />
                  ) : (
                    <span style={{ fontWeight: 800, fontSize: '0.98rem', pointerEvents: 'none' }}>{userInitial}</span>
                  )
                ) : (
                  <UserIcon size={20} color="#475569" style={{ pointerEvents: 'none' }} />
                )}
              </button>

              {/* Lightweight Portal Menu for LAB / LAB_EMPLOYEE / CLINIC */}
              {portalMenuOpen && user && ['LAB', 'LAB_EMPLOYEE', 'CLINIC'].includes(normalizedRole) && (
                <div
                  ref={dropdownRef}
                  style={{
                    position: 'absolute',
                    top: 'calc(100% + 8px)',
                    right: 0,
                    width: '260px',
                    backgroundColor: '#ffffff',
                    borderRadius: '16px',
                    boxShadow: '0 15px 35px -5px rgba(0, 0, 0, 0.16), 0 5px 15px rgba(0,0,0,0.08)',
                    border: '1px solid #e2e8f0',
                    zIndex: 1100,
                    overflow: 'hidden',
                  }}
                >
                  <div style={{ padding: '0.95rem 1.1rem', backgroundColor: '#f8fafc', borderBottom: '1px solid #f1f5f9' }}>
                    <div style={{ fontSize: '0.92rem', fontWeight: 800, color: '#0f172a' }}>
                      {user.fullName || normalizedRole}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '2px' }}>
                      {user.phone ? `+91 ${user.phone}` : user.email}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPortalMenuOpen(false);
                      navigate(getRoleHomePath());
                    }}
                    style={{
                      width: '100%',
                      padding: '0.8rem 1.1rem',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      backgroundColor: '#ffffff',
                      border: 'none',
                      borderBottom: '1px solid #f1f5f9',
                      fontSize: '0.88rem',
                      fontWeight: 600,
                      color: '#0f172a',
                      cursor: 'pointer',
                    }}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                      <Home size={17} color="#0284c7" /> Dashboard
                    </span>
                    <ChevronRight size={15} color="#94a3b8" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPortalMenuOpen(false);
                      setShowPortalLogoutConfirm(true);
                    }}
                    style={{
                      width: '100%',
                      padding: '0.8rem 1.1rem',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      backgroundColor: '#ffffff',
                      border: 'none',
                      fontSize: '0.88rem',
                      fontWeight: 700,
                      color: '#dc2626',
                      cursor: 'pointer',
                    }}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                      <LogOut size={17} color="#dc2626" /> Logout
                    </span>
                    <ChevronRight size={15} color="#fca5a5" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Portal Logout Confirmation Dialog */}
      {showPortalLogoutConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setShowPortalLogoutConfirm(false)}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.55)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
            zIndex: 2000,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '380px',
              backgroundColor: '#ffffff',
              borderRadius: '20px',
              padding: '1.5rem',
              boxShadow: '0 20px 45px rgba(15, 23, 42, 0.22)',
              border: '1px solid #e2e8f0',
              textAlign: 'center',
            }}
          >
            <div
              style={{
                width: '52px',
                height: '52px',
                borderRadius: '50%',
                backgroundColor: '#fef2f2',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 0.9rem',
              }}
            >
              <LogOut size={24} color="#dc2626" />
            </div>
            <h2 style={{ fontSize: '1.12rem', fontWeight: 800, color: '#0f172a', margin: '0 0 0.4rem' }}>Logout</h2>
            <p style={{ fontSize: '0.9rem', color: '#475569', margin: '0 0 1.35rem' }}>
              Are you sure you want to logout?
            </p>
            <div style={{ display: 'flex', gap: '0.75rem' }}>
              <button
                type="button"
                onClick={() => setShowPortalLogoutConfirm(false)}
                style={{
                  flex: 1,
                  minHeight: '44px',
                  borderRadius: '12px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#ffffff',
                  color: '#334155',
                  fontSize: '0.92rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmPortalLogout}
                style={{
                  flex: 1,
                  minHeight: '44px',
                  borderRadius: '12px',
                  border: 'none',
                  backgroundColor: '#dc2626',
                  color: '#ffffff',
                  fontSize: '0.92rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                Logout
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
