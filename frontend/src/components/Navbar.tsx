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
  FileText,
  Headphones,
  Wallet,
  ChevronRight,
} from 'lucide-react';
import { NotificationBell } from './NotificationBell';
import { VitlojasLogo } from './VitlojasLogo';
import { Button, ConfirmDialog } from './ui';
import { getAdminPortalUrl } from '../utils/adminUrl';
import { getUserAvatarPhoto, getUserDisplayName, getUserInitial } from '../utils/userDisplay';

export const Navbar: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [portalMenuOpen, setPortalMenuOpen] = useState(false);
  const [showPortalLogoutConfirm, setShowPortalLogoutConfirm] = useState(false);
  const [photoFailed, setPhotoFailed] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const profileButtonRef = useRef<HTMLButtonElement>(null);

  const isActive = (path: string) => location.pathname === path;
  const normalizedRole = String(user?.role || '').toUpperCase().trim();

  useEffect(() => {
    setPortalMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPortalMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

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

  const userPhoto = getUserAvatarPhoto(user);
  const userDisplayName = getUserDisplayName(user);
  const userInitial = getUserInitial(user);
  const showInitialAvatar = Boolean(user && (!userPhoto || photoFailed));

  useEffect(() => {
    setPhotoFailed(false);
  }, [userPhoto]);

  const navLinkStyle = (active: boolean): React.CSSProperties => ({
    fontWeight: active ? 700 : 600,
    color: active ? 'var(--color-primary)' : 'var(--color-text-secondary)',
    display: 'inline-flex',
    alignItems: 'center',
    gap: 'var(--space-1)',
    fontSize: 'var(--text-sm)',
    textDecoration: 'none',
    minHeight: 'var(--touch-min)',
    padding: '0 var(--space-2)',
    borderRadius: 'var(--radius-sm)',
  });

  return (
    <>
      <header
        style={{
          backgroundColor: 'var(--color-surface)',
          borderBottom: '1px solid var(--color-border)',
          boxShadow: 'var(--shadow-xs)',
          position: 'sticky',
          top: 0,
          zIndex: 1000,
        }}
      >
        <div
          className="container vit-header-inner"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            minHeight: '64px',
            gap: 'var(--space-3)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
            <Link
              to={getRoleHomePath()}
              onClick={() => setPortalMenuOpen(false)}
              style={{ display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }}
            >
              <VitlojasLogo size="md" variant="full" theme="light" tagline="" />
            </Link>
            {(normalizedRole === 'PROVIDER' || location.pathname === '/provider' || location.pathname.startsWith('/provider/')) && (
              <span
                style={{
                  fontSize: 'var(--text-xs)',
                  fontWeight: 700,
                  backgroundColor: 'var(--color-brand-obsidian)',
                  color: 'var(--color-brand-accent-on-dark)',
                  padding: 'var(--space-1) var(--space-2)',
                  borderRadius: 'var(--radius-xs)',
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                }}
              >
                Partner
              </span>
            )}
          </div>

          <nav className="hide-on-mobile" aria-label="Primary Navigation" style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-4)' }}>
            {normalizedRole === 'PROVIDER' ? (
              <>
                <Link to="/provider/dashboard" style={navLinkStyle(isActive('/provider/dashboard'))}>
                  <Home size={16} strokeWidth={2} aria-hidden="true" /> Dashboard
                </Link>
                <Link to="/provider/bookings" style={navLinkStyle(isActive('/provider/bookings'))}>
                  <CalendarClock size={16} strokeWidth={2} aria-hidden="true" /> My Bookings
                </Link>
                <Link to="/provider/earnings" style={navLinkStyle(isActive('/provider/earnings'))}>
                  <Wallet size={16} strokeWidth={2} aria-hidden="true" /> Earnings
                </Link>
                <Link to="/provider/help-support" style={navLinkStyle(isActive('/provider/help-support'))}>
                  <Headphones size={16} strokeWidth={2} aria-hidden="true" /> Support
                </Link>
              </>
            ) : normalizedRole === 'LAB' ? (
              <>
                <Link to="/lab/dashboard" style={navLinkStyle(isActive('/lab/dashboard'))}>
                  <Home size={16} strokeWidth={2} aria-hidden="true" /> Lab Dashboard
                </Link>
                <Link to="/lab/bookings" style={navLinkStyle(isActive('/lab/bookings'))}>
                  <CalendarClock size={16} strokeWidth={2} aria-hidden="true" /> Lab Bookings
                </Link>
                <Link to="/lab/reports" style={navLinkStyle(isActive('/lab/reports'))}>
                  <FileText size={16} strokeWidth={2} aria-hidden="true" /> Laboratory Reports
                </Link>
              </>
            ) : normalizedRole === 'LAB_EMPLOYEE' ? (
              <Link to="/employee/portal" style={navLinkStyle(true)}>
                <Home size={16} strokeWidth={2} aria-hidden="true" /> Employee Portal
              </Link>
            ) : normalizedRole === 'CLINIC' ? (
              <>
                <Link to="/clinic/dashboard" style={navLinkStyle(isActive('/clinic/dashboard'))}>
                  <Home size={16} strokeWidth={2} aria-hidden="true" /> Clinic Dashboard
                </Link>
                <Link to="/clinic/bookings" style={navLinkStyle(isActive('/clinic/bookings'))}>
                  <CalendarClock size={16} strokeWidth={2} aria-hidden="true" /> Bookings
                </Link>
              </>
            ) : (
              <>
                <Link to="/" style={navLinkStyle(isActive('/'))}>
                  <Home size={16} strokeWidth={2} aria-hidden="true" /> Home
                </Link>
                <Link to="/services" style={navLinkStyle(isActive('/services'))}>
                  Services
                </Link>
                <Link to="/providers" style={navLinkStyle(isActive('/providers'))}>
                  <Users size={16} strokeWidth={2} aria-hidden="true" /> Professionals
                </Link>
              </>
            )}
          </nav>

          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', position: 'relative', zIndex: 1002 }}>
            {user && <NotificationBell />}

            {!location.pathname.startsWith('/provider') &&
              !location.pathname.startsWith('/lab') &&
              !location.pathname.startsWith('/employee') &&
              !location.pathname.startsWith('/clinic') &&
              (!user || normalizedRole === 'CUSTOMER') && (
                <div className="hide-on-mobile">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={handleBookNow}
                    leftIcon={<CalendarCheck size={16} strokeWidth={2} />}
                  >
                    Book Visit
                  </Button>
                </div>
              )}

            <div style={{ position: 'relative', zIndex: 1002 }}>
              <button
                ref={profileButtonRef}
                type="button"
                data-testid="navbar-profile-avatar"
                onClick={handleProfileIconClick}
                aria-expanded={normalizedRole === 'CLINIC' ? portalMenuOpen : undefined}
                aria-haspopup={normalizedRole === 'CLINIC' ? 'menu' : undefined}
                title={
                  !user
                    ? 'Sign in to Vitlojas'
                    : userDisplayName
                    ? `${userDisplayName} — Account Menu`
                    : normalizedRole === 'PROVIDER'
                    ? 'Open Provider Profile Menu'
                    : normalizedRole === 'CUSTOMER'
                    ? 'Open Customer Profile Menu'
                    : 'Account Menu'
                }
                aria-label={
                  !user
                    ? 'Sign In'
                    : userDisplayName
                    ? `${userDisplayName} account menu`
                    : normalizedRole === 'PROVIDER'
                    ? 'Provider Profile Menu'
                    : 'Customer Profile Menu'
                }
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: 'var(--touch-min)',
                  height: 'var(--touch-min)',
                  borderRadius: 'var(--radius-full)',
                  backgroundColor: showInitialAvatar
                    ? isProfileMenuActive
                      ? 'var(--color-primary-hover)'
                      : 'var(--color-primary)'
                    : isProfileMenuActive
                    ? 'var(--color-primary-light)'
                    : 'var(--color-surface-subtle)',
                  border: showInitialAvatar
                    ? isProfileMenuActive
                      ? '2px solid var(--color-primary-border)'
                      : '2px solid var(--color-surface)'
                    : isProfileMenuActive
                    ? '2px solid var(--color-primary)'
                    : '1px solid var(--color-border-strong)',
                  boxShadow: showInitialAvatar && isProfileMenuActive ? 'var(--focus-ring)' : undefined,
                  color: showInitialAvatar ? 'var(--color-text-inverse)' : 'var(--color-primary)',
                  cursor: 'pointer',
                  padding: 0,
                  overflow: 'hidden',
                  transition: 'border-color var(--transition-fast), background-color var(--transition-fast)',
                }}
              >
                {user ? (
                  userPhoto && !photoFailed ? (
                    <img
                      src={userPhoto}
                      alt={userDisplayName || 'Account profile'}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      onError={() => setPhotoFailed(true)}
                    />
                  ) : (
                    <span
                      style={{
                        fontWeight: 700,
                        fontSize: 'var(--text-base)',
                        lineHeight: 1,
                        letterSpacing: 0,
                      }}
                    >
                      {userInitial}
                    </span>
                  )
                ) : (
                  <UserIcon size={20} strokeWidth={2} color="var(--color-text-secondary)" aria-hidden="true" />
                )}
              </button>

              {portalMenuOpen && user && ['LAB', 'LAB_EMPLOYEE', 'CLINIC'].includes(normalizedRole) && (
                <div
                  ref={dropdownRef}
                  role="menu"
                  style={{
                    position: 'absolute',
                    top: 'calc(100% + var(--space-2))',
                    right: 0,
                    width: '260px',
                    backgroundColor: 'var(--color-surface)',
                    borderRadius: 'var(--radius-md)',
                    boxShadow: 'var(--shadow-md)',
                    border: '1px solid var(--color-border)',
                    zIndex: 1100,
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      padding: 'var(--space-3) var(--space-4)',
                      backgroundColor: 'var(--color-surface-subtle)',
                      borderBottom: '1px solid var(--color-border)',
                    }}
                  >
                    <div style={{ fontSize: 'var(--text-sm)', fontWeight: 700, color: 'var(--color-text)' }}>
                      {userDisplayName || normalizedRole}
                    </div>
                    <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)', marginTop: '2px' }}>
                      {user.phone ? `+91 ${user.phone}` : user.email}
                    </div>
                  </div>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setPortalMenuOpen(false);
                      navigate(getRoleHomePath());
                    }}
                    style={{
                      width: '100%',
                      minHeight: 'var(--touch-min)',
                      padding: 'var(--space-3) var(--space-4)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      backgroundColor: 'var(--color-surface)',
                      border: 'none',
                      borderBottom: '1px solid var(--color-border)',
                      fontSize: 'var(--text-sm)',
                      fontWeight: 600,
                      color: 'var(--color-text)',
                      cursor: 'pointer',
                    }}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                      <Home size={16} strokeWidth={2} color="var(--color-primary)" aria-hidden="true" /> Dashboard
                    </span>
                    <ChevronRight size={16} strokeWidth={2} color="var(--color-text-muted)" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setPortalMenuOpen(false);
                      setShowPortalLogoutConfirm(true);
                    }}
                    style={{
                      width: '100%',
                      minHeight: 'var(--touch-min)',
                      padding: 'var(--space-3) var(--space-4)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      backgroundColor: 'var(--color-surface)',
                      border: 'none',
                      fontSize: 'var(--text-sm)',
                      fontWeight: 700,
                      color: 'var(--color-danger-text)',
                      cursor: 'pointer',
                    }}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                      <LogOut size={16} strokeWidth={2} color="var(--color-danger)" aria-hidden="true" /> Logout
                    </span>
                    <ChevronRight size={16} strokeWidth={2} color="var(--color-danger)" aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <ConfirmDialog
        open={showPortalLogoutConfirm}
        onClose={() => setShowPortalLogoutConfirm(false)}
        onConfirm={handleConfirmPortalLogout}
        title="Confirm Logout"
        message="Are you sure you want to log out of your portal account?"
        confirmLabel="Logout"
        confirmVariant="danger"
      />
    </>
  );
};
