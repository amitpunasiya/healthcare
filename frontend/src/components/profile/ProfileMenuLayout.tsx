import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Modal } from '../ui';
import { colors, fontSize, radius, spacing } from '../../theme/tokens';
import { ArrowLeft, ChevronRight, LogOut } from 'lucide-react';
import { getUserAvatarPhoto, getUserInitial } from '../../utils/userDisplay';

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
  const initial = getUserInitial(name);
  const cleanPhoto = getUserAvatarPhoto({ photo: photo ?? undefined });
  const [photoFailed, setPhotoFailed] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    setPhotoFailed(false);
  }, [cleanPhoto]);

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
    <div className="vit-page vit-page--narrow" style={{ maxWidth: '660px' }}>
      {/* Top Bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: spacing[3],
          marginBottom: spacing[4],
        }}
      >
        <button
          type="button"
          className="ui-icon-btn"
          onClick={() => navigate(backPath)}
          aria-label="Go Back"
          title="Go Back"
          style={{
            backgroundColor: colors.surface,
            border: `1px solid ${colors.border}`,
          }}
        >
          <ArrowLeft size={19} strokeWidth={2} aria-hidden="true" />
        </button>
        <h1 className="vit-h1" style={{ fontSize: fontSize.xl, margin: 0 }}>
          {pageTitle}
        </h1>
      </div>

      {/* Main Profile Menu Card */}
      <div
        style={{
          backgroundColor: colors.surface,
          borderRadius: radius.lg,
          border: `1px solid ${colors.border}`,
          boxShadow: 'var(--shadow-sm)',
          overflow: 'hidden',
        }}
      >
        {/* Profile Header Row */}
        <button
          type="button"
          onClick={onHeaderClick}
          style={{
            width: '100%',
            background: colors.surface,
            border: 'none',
            borderBottom: `1px solid ${colors.border}`,
            padding: spacing[4],
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: spacing[3],
            cursor: 'pointer',
            textAlign: 'left',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: spacing[3], minWidth: 0, flex: 1 }}>
            <div
              style={{
                width: '56px',
                height: '56px',
                borderRadius: radius.full,
                backgroundColor: colors.primaryLight,
                color: colors.primary,
                border: `1px solid ${colors.primaryBorder}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: fontSize.xl,
                fontWeight: 800,
                overflow: 'hidden',
                flexShrink: 0,
              }}
            >
              {cleanPhoto && !photoFailed ? (
                <img
                  src={cleanPhoto}
                  alt={name}
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  onError={() => setPhotoFailed(true)}
                />
              ) : (
                <span>{initial}</span>
              )}
            </div>

            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2], flexWrap: 'wrap' }}>
                <span
                  style={{
                    fontSize: fontSize.base,
                    fontWeight: 800,
                    color: colors.text,
                    lineHeight: 1.25,
                  }}
                >
                  {name}
                </span>
                {statusBadge ? (
                  <span
                    style={{
                      fontSize: fontSize.xs,
                      fontWeight: 700,
                      color: statusBadge.color,
                      backgroundColor: statusBadge.bg,
                      border: statusBadge.border || `1px solid ${colors.border}`,
                      padding: `2px ${spacing[2]}`,
                      borderRadius: radius.full,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {statusBadge.label}
                  </span>
                ) : null}
              </div>

              <div style={{ fontSize: fontSize.sm, color: colors.textSecondary, fontWeight: 600, marginTop: '2px' }}>
                {phone}
              </div>

              {subtitleText ? (
                <div style={{ fontSize: fontSize.xs, color: colors.textMuted, marginTop: '2px' }}>
                  {subtitleText}
                </div>
              ) : null}
            </div>
          </div>

          <ChevronRight size={20} strokeWidth={2} color={colors.textMuted} aria-hidden="true" style={{ flexShrink: 0 }} />
        </button>

        {summaryStrip ? (
          <div style={{ padding: spacing[4], backgroundColor: colors.surfaceSubtle, borderBottom: `1px solid ${colors.border}` }}>
            {summaryStrip}
          </div>
        ) : null}

        {/* Menu Rows */}
        <div>
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              style={{
                width: '100%',
                minHeight: '60px',
                padding: `${spacing[3]} ${spacing[4]}`,
                background: colors.surface,
                border: 'none',
                borderBottom: `1px solid ${colors.border}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: spacing[3],
                cursor: 'pointer',
                textAlign: 'left',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: spacing[3], minWidth: 0, flex: 1 }}>
                <div
                  style={{
                    width: '40px',
                    height: '40px',
                    borderRadius: radius.sm,
                    backgroundColor: item.iconBg || colors.surfaceSubtle,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  {item.icon}
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: fontSize.sm, fontWeight: 700, color: colors.text, lineHeight: 1.3 }}>
                    {item.label}
                  </div>
                  {item.subtitle ? (
                    <div style={{ fontSize: fontSize.xs, color: colors.textMuted, marginTop: '2px', lineHeight: 1.35 }}>
                      {item.subtitle}
                    </div>
                  ) : null}
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2], flexShrink: 0 }}>
                {item.badge ? (
                  <span
                    style={{
                      fontSize: fontSize.xs,
                      fontWeight: 700,
                      color: item.badgeColor || colors.primary,
                      backgroundColor: item.badgeBg || colors.primaryLight,
                      padding: `2px ${spacing[2]}`,
                      borderRadius: radius.full,
                    }}
                  >
                    {item.badge}
                  </span>
                ) : null}
                <ChevronRight size={18} strokeWidth={2} color={colors.textMuted} aria-hidden="true" />
              </div>
            </button>
          ))}

          {/* Logout Row */}
          <button
            type="button"
            data-testid="profile-menu-logout-btn"
            onClick={() => setShowLogoutConfirm(true)}
            style={{
              width: '100%',
              minHeight: '60px',
              padding: `${spacing[3]} ${spacing[4]}`,
              background: colors.surface,
              border: 'none',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              cursor: 'pointer',
              textAlign: 'left',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: spacing[3] }}>
              <div
                style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: radius.sm,
                  backgroundColor: colors.dangerBg,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <LogOut size={18} strokeWidth={2} color={colors.dangerText} aria-hidden="true" />
              </div>
              <div>
                <div style={{ fontSize: fontSize.sm, fontWeight: 700, color: colors.dangerText }}>Logout</div>
                <div style={{ fontSize: fontSize.xs, color: colors.textMuted }}>
                  Sign out of your Vitlojas account
                </div>
              </div>
            </div>
            <ChevronRight size={18} strokeWidth={2} color={colors.dangerText} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Accessible Logout Confirmation Dialog */}
      <Modal
        open={showLogoutConfirm}
        onClose={() => !loggingOut && setShowLogoutConfirm(false)}
        closeOnBackdrop={!loggingOut}
        title="Logout"
        description="Are you sure you want to sign out of your Vitlojas account?"
        size="sm"
        footer={
          <div style={{ display: 'flex', gap: spacing[3], justifyContent: 'flex-end' }} data-testid="logout-confirm-dialog">
            <Button
              type="button"
              variant="secondary"
              data-testid="logout-cancel-btn"
              disabled={loggingOut}
              onClick={() => setShowLogoutConfirm(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              data-testid="logout-confirm-btn"
              loading={loggingOut}
              loadingText="Logging out..."
              onClick={() => void handleConfirmLogout()}
            >
              Logout
            </Button>
          </div>
        }
      >
        <p style={{ margin: 0, fontSize: fontSize.sm, color: colors.textSecondary, lineHeight: 1.55 }}>
          You will need to verify your mobile number OTP again to sign back in.
        </p>
      </Modal>
    </div>
  );
};
