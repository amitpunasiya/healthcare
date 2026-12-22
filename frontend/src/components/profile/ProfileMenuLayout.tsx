import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ChevronRight, LogOut } from 'lucide-react';

export interface ProfileMenuItem {
  id: string;
  label: string;
  subtitle?: string;
  icon: React.ReactNode;
  iconBg?: string;
  badge?: string;
  badgeColor?: string;
  badgeBg?: string;
  onClick: () => void;
}

interface ProfileMenuLayoutProps {
  pageTitle: string;
  backPath: string;
  name: string;
  phone: string;
  photo?: string | null;
  statusBadge?: {
    label: string;
    color: string;
    bg: string;
    border?: string;
  };
  subtitleText?: string;
  onHeaderClick: () => void;
  summaryStrip?: React.ReactNode;
  items: ProfileMenuItem[];
  onLogout: () => void;
}

export const ProfileMenuLayout: React.FC<ProfileMenuLayoutProps> = ({
  pageTitle,
  backPath,
  name,
  phone,
  photo,
  statusBadge,
  subtitleText,
  onHeaderClick,
  summaryStrip,
  items,
  onLogout,
}) => {
  const navigate = useNavigate();
  const initial = (name || phone || 'V').charAt(0).toUpperCase();
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    if (!showLogoutConfirm) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loggingOut) {
        setShowLogoutConfirm(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [showLogoutConfirm, loggingOut]);

  const handleConfirmLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await onLogout();
    } finally {
      setLoggingOut(false);
      setShowLogoutConfirm(false);
    }
  };

  return (
    <div style={{ backgroundColor: '#f8fafc', minHeight: 'calc(100vh - 64px)', padding: '1.25rem 1rem 5.5rem' }}>
      <div style={{ maxWidth: '640px', margin: '0 auto' }}>
        {/* Top Bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.75rem',
            marginBottom: '1rem',
          }}
        >
          <button
            type="button"
            onClick={() => navigate(backPath)}
            aria-label="Go Back"
            style={{
              width: '38px',
              height: '38px',
              borderRadius: '50%',
              backgroundColor: '#ffffff',
              border: '1px solid #e2e8f0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              color: '#0f172a',
              boxShadow: '0 1px 2px rgba(0,0,0,0.04)',
            }}
          >
            <ArrowLeft size={19} />
          </button>
          <h1 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0f172a', margin: 0, letterSpacing: '-0.02em' }}>
            {pageTitle}
          </h1>
        </div>

        {/* Main White Rapido-Style Card */}
        <div
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '20px',
            border: '1px solid #e2e8f0',
            boxShadow: '0 4px 20px rgba(15, 23, 42, 0.05)',
            overflow: 'hidden',
          }}
        >
          {/* Large Clickable Profile Header */}
          <button
            type="button"
            onClick={onHeaderClick}
            style={{
              width: '100%',
              background: '#ffffff',
              border: 'none',
              borderBottom: '1px solid #f1f5f9',
              padding: '1.25rem 1.25rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '1rem',
              cursor: 'pointer',
              textAlign: 'left',
              transition: 'background-color 0.15s ease',
            }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#f8fafc')}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#ffffff')}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.95rem', minWidth: 0, flex: 1 }}>
              <div
                style={{
                  width: '58px',
                  height: '58px',
                  borderRadius: '50%',
                  backgroundColor: '#e0f2fe',
                  color: '#0284c7',
                  border: '2px solid #bae6fd',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '1.35rem',
                  fontWeight: 900,
                  overflow: 'hidden',
                  flexShrink: 0,
                }}
              >
                {photo ? (
                  <img
                    src={photo}
                    alt={name}
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    onError={(e) => {
                      (e.target as HTMLImageElement).style.display = 'none';
                    }}
                  />
                ) : (
                  <span>{initial}</span>
                )}
              </div>

              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <span
                    style={{
                      fontSize: '1.08rem',
                      fontWeight: 800,
                      color: '#0f172a',
                      lineHeight: 1.25,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {name}
                  </span>
                  {statusBadge && (
                    <span
                      style={{
                        fontSize: '0.68rem',
                        fontWeight: 800,
                        color: statusBadge.color,
                        backgroundColor: statusBadge.bg,
                        border: statusBadge.border || 'none',
                        padding: '0.15rem 0.5rem',
                        borderRadius: '999px',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {statusBadge.label}
                    </span>
                  )}
                </div>

                <div style={{ fontSize: '0.86rem', color: '#475569', fontWeight: 600, marginTop: '3px' }}>
                  {phone}
                </div>

                {subtitleText && (
                  <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '2px' }}>
                    {subtitleText}
                  </div>
                )}
              </div>
            </div>

            <ChevronRight size={20} color="#94a3b8" style={{ flexShrink: 0 }} />
          </button>

          {/* Optional Compact Metrics Strip (Provider Earnings/Dues/Bookings) */}
          {summaryStrip && (
            <div style={{ padding: '0.85rem 1.25rem', backgroundColor: '#f8fafc', borderBottom: '1px solid #f1f5f9' }}>
              {summaryStrip}
            </div>
          )}

          {/* Crisp Full-Width Menu Rows */}
          <div>
            {items.map((item, index) => (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                style={{
                  width: '100%',
                  minHeight: '60px',
                  padding: '0.85rem 1.25rem',
                  background: '#ffffff',
                  border: 'none',
                  borderBottom: index < items.length - 1 ? '1px solid #f1f5f9' : '1px solid #f1f5f9',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.85rem',
                  cursor: 'pointer',
                  textAlign: 'left',
                  transition: 'background-color 0.15s ease',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#f8fafc')}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#ffffff')}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.9rem', minWidth: 0, flex: 1 }}>
                  <div
                    style={{
                      width: '38px',
                      height: '38px',
                      borderRadius: '11px',
                      backgroundColor: item.iconBg || '#f1f5f9',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {item.icon}
                  </div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div
                      style={{
                        fontSize: '0.95rem',
                        fontWeight: 700,
                        color: '#0f172a',
                        lineHeight: 1.25,
                      }}
                    >
                      {item.label}
                    </div>
                    {item.subtitle && (
                      <div
                        style={{
                          fontSize: '0.76rem',
                          color: '#64748b',
                          marginTop: '2px',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {item.subtitle}
                      </div>
                    )}
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexShrink: 0 }}>
                  {item.badge && (
                    <span
                      style={{
                        fontSize: '0.72rem',
                        fontWeight: 800,
                        color: item.badgeColor || '#0284c7',
                        backgroundColor: item.badgeBg || '#e0f2fe',
                        padding: '0.2rem 0.55rem',
                        borderRadius: '999px',
                      }}
                    >
                      {item.badge}
                    </span>
                  )}
                  <ChevronRight size={18} color="#94a3b8" />
                </div>
              </button>
            ))}

            {/* Dedicated Logout Row */}
            <button
              type="button"
              data-testid="profile-menu-logout-btn"
              onClick={() => setShowLogoutConfirm(true)}
              style={{
                width: '100%',
                minHeight: '60px',
                padding: '0.9rem 1.25rem',
                background: '#ffffff',
                border: 'none',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                cursor: 'pointer',
                textAlign: 'left',
                transition: 'background-color 0.15s ease',
              }}
              onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#fef2f2')}
              onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#ffffff')}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.9rem' }}>
                <div
                  style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '11px',
                    backgroundColor: '#fef2f2',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <LogOut size={19} color="#dc2626" />
                </div>
                <div>
                  <div style={{ fontSize: '0.95rem', fontWeight: 700, color: '#dc2626' }}>Logout</div>
                  <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>Sign out of your Vitlojas account</div>
                </div>
              </div>
              <ChevronRight size={18} color="#fca5a5" />
            </button>
          </div>
        </div>

        {/* Vitlojas Brand Footer */}
        <div style={{ textAlign: 'center', marginTop: '1.25rem' }}>
          <div style={{ fontSize: '0.82rem', fontWeight: 900, letterSpacing: '0.06em', color: '#0f172a' }}>
            VITLOJAS
          </div>
          <div style={{ fontSize: '0.72rem', fontWeight: 600, color: '#0284c7', marginTop: '2px' }}>
            Your Health, Our Care.
          </div>
        </div>
      </div>

      {/* Logout Confirmation Dialog */}
      {showLogoutConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="logout-dialog-title"
          data-testid="logout-confirm-dialog"
          onClick={() => !loggingOut && setShowLogoutConfirm(false)}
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
            <h2
              id="logout-dialog-title"
              style={{ fontSize: '1.12rem', fontWeight: 800, color: '#0f172a', margin: '0 0 0.4rem' }}
            >
              Logout
            </h2>
            <p style={{ fontSize: '0.9rem', color: '#475569', margin: '0 0 1.35rem', lineHeight: 1.5 }}>
              Are you sure you want to logout?
            </p>
            <div style={{ display: 'flex', gap: '0.75rem' }}>
              <button
                type="button"
                data-testid="logout-cancel-btn"
                disabled={loggingOut}
                onClick={() => setShowLogoutConfirm(false)}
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
                data-testid="logout-confirm-btn"
                disabled={loggingOut}
                onClick={handleConfirmLogout}
                style={{
                  flex: 1,
                  minHeight: '44px',
                  borderRadius: '12px',
                  border: 'none',
                  backgroundColor: '#dc2626',
                  color: '#ffffff',
                  fontSize: '0.92rem',
                  fontWeight: 800,
                  cursor: loggingOut ? 'wait' : 'pointer',
                }}
              >
                {loggingOut ? 'Logging out...' : 'Logout'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
