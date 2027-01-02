import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../api/client';
import { enableWebPushNotifications, unregisterWebPushToken } from '../services/webPushService';
import { getProviderPhotoUrl } from '../utils/photoUtils';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Input,
  Modal,
  focusFirstInvalidField,
  useToast,
} from '../components/ui';
import { colors, fontSize, radius, spacing } from '../theme/tokens';
import {
  ArrowLeft,
  ChevronRight,
  Bell,
  HelpCircle,
  LogOut,
  Trash2,
  AlertTriangle,
  Smartphone,
  Mail,
  ShieldCheck,
  Laptop,
} from 'lucide-react';

export const CustomerSettingsPage: React.FC = () => {
  const { user, logout, updateUser } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const phoneFormRef = useRef<HTMLFormElement>(null);
  const otpFormRef = useRef<HTMLFormElement>(null);

  const [emailNotif, setEmailNotif] = useState(user?.preferences?.notifications?.email ?? true);
  const [smsNotif, setSmsNotif] = useState(user?.preferences?.notifications?.sms ?? true);
  const [pushNotif, setPushNotif] = useState(user?.preferences?.notifications?.push ?? true);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [photoFailed, setPhotoFailed] = useState(false);

  // Logout & Deactivate confirm dialogs
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [showDeactivateModal, setShowDeactivateModal] = useState(false);
  const [deactivating, setDeactivating] = useState(false);

  // Change Mobile Number Modal State
  const [showPhoneModal, setShowPhoneModal] = useState(false);
  const [newPhone, setNewPhone] = useState('');
  const [phoneOtp, setPhoneOtp] = useState('');
  const [phoneStep, setPhoneStep] = useState<'phone' | 'otp'>('phone');
  const [sendingPhoneOtp, setSendingPhoneOtp] = useState(false);
  const [verifyingPhoneOtp, setVerifyingPhoneOtp] = useState(false);
  const [phoneError, setPhoneError] = useState('');
  const [phoneSuccess, setPhoneSuccess] = useState('');
  const [resendTimer, setResendTimer] = useState(0);

  // Active Sessions Modal State
  const [showSessionsModal, setShowSessionsModal] = useState(false);
  const [sessionData, setSessionData] = useState<any>(null);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [loggingOutAll, setLoggingOutAll] = useState(false);

  useEffect(() => {
    let interval: any;
    if (resendTimer > 0) {
      interval = setInterval(() => {
        setResendTimer((prev) => (prev > 0 ? prev - 1 : 0));
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [resendTimer]);

  useEffect(() => {
    let cancelled = false;
    api
      .get('/notifications/preferences')
      .then((res) => {
        if (!cancelled && res.data?.success && res.data.preferences) {
          const prefs = res.data.preferences;
          setEmailNotif(Boolean(prefs.email ?? prefs.emailEnabled ?? true));
          setSmsNotif(Boolean(prefs.sms ?? prefs.smsEnabled ?? true));
          setPushNotif(Boolean(prefs.push ?? prefs.pushEnabled ?? true));
        }
      })
      .catch(() => {
        // Fallback to locally cached user preferences
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const loadSessions = async () => {
    setLoadingSessions(true);
    try {
      const res = await api.get('/auth/sessions');
      if (res.data?.success) {
        setSessionData(res.data);
      }
    } catch (err) {
      console.warn('Could not fetch active sessions:', err);
    } finally {
      setLoadingSessions(false);
    }
  };

  const handleOpenSessions = () => {
    setShowSessionsModal(true);
    void loadSessions();
  };

  const handleLogoutAllDevices = async () => {
    setLoggingOutAll(true);
    try {
      await api.post('/auth/logout-all');
      await logout();
      navigate('/');
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to log out from all devices.');
    } finally {
      setLoggingOutAll(false);
      setShowSessionsModal(false);
    }
  };

  const handleSendPhoneOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setPhoneError('');
    setPhoneSuccess('');
    const cleaned = newPhone.replace(/\D/g, '').slice(-10);
    if (cleaned.length !== 10) {
      setPhoneError('Enter a valid 10-digit Indian mobile number.');
      window.setTimeout(() => focusFirstInvalidField(phoneFormRef.current, ['newPhone']), 0);
      return;
    }
    if (cleaned === user?.phone) {
      setPhoneError('New number cannot match your current registered number.');
      window.setTimeout(() => focusFirstInvalidField(phoneFormRef.current, ['newPhone']), 0);
      return;
    }

    setSendingPhoneOtp(true);
    try {
      const res = await api.post('/auth/change-phone/send-otp', { newPhone: cleaned });
      if (res.data?.success) {
        setPhoneStep('otp');
        setPhoneSuccess(res.data.message || `OTP sent to +91 ${cleaned}`);
        setResendTimer(60);
      }
    } catch (err: any) {
      setPhoneError(err.response?.data?.message || 'Failed to send OTP. Please try again.');
    } finally {
      setSendingPhoneOtp(false);
    }
  };

  const handleVerifyPhoneOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setPhoneError('');
    setPhoneSuccess('');
    const cleaned = newPhone.replace(/\D/g, '').slice(-10);
    if (!phoneOtp || phoneOtp.trim().length < 4) {
      setPhoneError('Enter the 6-digit SMS OTP.');
      window.setTimeout(() => focusFirstInvalidField(otpFormRef.current, ['phoneOtp']), 0);
      return;
    }

    setVerifyingPhoneOtp(true);
    try {
      const res = await api.post('/auth/change-phone/verify-otp', {
        newPhone: cleaned,
        otp: phoneOtp.trim(),
      });
      if (res.data?.success) {
        setPhoneSuccess('Registered mobile number updated successfully.');
        updateUser({ phone: res.data.phone });
        toast.success('Mobile number updated.');
        setTimeout(() => {
          setShowPhoneModal(false);
          setPhoneStep('phone');
          setNewPhone('');
          setPhoneOtp('');
          setPhoneSuccess('');
        }, 1200);
      }
    } catch (err: any) {
      setPhoneError(err.response?.data?.message || 'Invalid or expired OTP.');
    } finally {
      setVerifyingPhoneOtp(false);
    }
  };

  const resetPhoneModal = () => {
    setShowPhoneModal(false);
    setPhoneStep('phone');
    setNewPhone('');
    setPhoneOtp('');
    setPhoneError('');
    setPhoneSuccess('');
  };

  const handleTogglePreference = async (key: 'email' | 'sms' | 'push') => {
    let nextEmail = emailNotif;
    let nextSms = smsNotif;
    let nextPush = pushNotif;

    if (key === 'email') {
      nextEmail = !emailNotif;
      setEmailNotif(nextEmail);
    } else if (key === 'sms') {
      nextSms = !smsNotif;
      setSmsNotif(nextSms);
    } else if (key === 'push') {
      nextPush = !pushNotif;
      setPushNotif(nextPush);
    }

    setSavingPrefs(true);
    try {
      const res = await api.patch('/notifications/preferences', {
        email: nextEmail,
        sms: nextSms,
        push: nextPush,
      });
      if (res.data?.success) {
        if (key === 'push') {
          if (nextPush) enableWebPushNotifications().catch(() => {});
          else unregisterWebPushToken().catch(() => {});
        }
        updateUser({
          preferences: {
            ...user?.preferences,
            notifications: { email: nextEmail, sms: nextSms, push: nextPush },
          },
        });
        toast.success('Notification preference saved.');
      }
    } catch (err) {
      console.warn('Failed to save notification preferences:', err);
      toast.error('Unable to save preference. Please retry.');
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleDeactivateAccount = async () => {
    setDeactivating(true);
    try {
      const res = await api.post('/auth/deactivate-account');
      if (res.data?.success) {
        await logout();
        navigate('/');
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Could not deactivate account. Contact support.');
    } finally {
      setDeactivating(false);
      setShowDeactivateModal(false);
    }
  };

  const displayName = user?.fullName || user?.profile?.fullName || 'Vitlojas Patient';
  const displayPhone = user?.phone || 'No phone added';
  const displayEmail = user?.email || '';
  const displayPhoto = getProviderPhotoUrl(user?.photo || user?.profile?.photo);

  return (
    <div className="vit-page vit-page--narrow" style={{ maxWidth: '660px' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: spacing[6],
          gap: spacing[3],
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: spacing[3] }}>
          <button
            type="button"
            className="ui-icon-btn"
            onClick={() => navigate('/customer/menu')}
            aria-label="Back to Menu"
            style={{ backgroundColor: colors.surface, border: `1px solid ${colors.border}` }}
          >
            <ArrowLeft size={19} strokeWidth={2} aria-hidden="true" />
          </button>
          <h1 className="vit-h1" style={{ fontSize: fontSize.xl, margin: 0 }}>Settings</h1>
        </div>

        <Link to="/help-support" className="ui-btn ui-btn--ghost ui-btn--sm" style={{ textDecoration: 'none' }}>
          <HelpCircle size={16} strokeWidth={2} aria-hidden="true" />
          <span>Help</span>
        </Link>
      </div>

      {/* General Profile Shortcut */}
      <div style={{ marginBottom: spacing[6] }}>
        <div style={{ fontSize: fontSize.xs, fontWeight: 700, color: colors.textMuted, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: spacing[2] }}>
          General
        </div>

        <Link
          to="/customer/profile"
          style={{
            textDecoration: 'none',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: spacing[4],
            backgroundColor: colors.surface,
            borderRadius: radius.lg,
            border: `1px solid ${colors.border}`,
            boxShadow: 'var(--shadow-xs)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: spacing[3], minWidth: 0 }}>
            {displayPhoto && !photoFailed ? (
              <img
                src={displayPhoto}
                alt={displayName}
                onError={() => setPhotoFailed(true)}
                style={{ width: '52px', height: '52px', borderRadius: radius.full, objectFit: 'cover', border: `2px solid ${colors.primaryBorder}` }}
              />
            ) : (
              <div
                style={{
                  width: '52px',
                  height: '52px',
                  borderRadius: radius.full,
                  backgroundColor: colors.primaryLight,
                  color: colors.primary,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 800,
                  fontSize: fontSize.lg,
                  flexShrink: 0,
                }}
              >
                {displayName.charAt(0).toUpperCase()}
              </div>
            )}

            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: fontSize.base, fontWeight: 700, color: colors.text }}>{displayName}</div>
              <div style={{ fontSize: fontSize.xs, color: colors.textMuted, marginTop: '2px' }}>
                {displayPhone} {displayEmail ? `• ${displayEmail}` : ''}
              </div>
              {user?.carePulseId ? (
                <div style={{ marginTop: spacing[1] }}>
                  <Badge variant="info">ID: {user.carePulseId}</Badge>
                </div>
              ) : null}
            </div>
          </div>

          <ChevronRight size={20} strokeWidth={2} color={colors.textMuted} aria-hidden="true" />
        </Link>
      </div>

      {/* Notifications */}
      <div style={{ marginBottom: spacing[6] }}>
        <div style={{ fontSize: fontSize.xs, fontWeight: 700, color: colors.textMuted, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: spacing[2] }}>
          Notification Preferences
        </div>

        <Card padding="sm" style={{ padding: 0, overflow: 'hidden' }}>
          {[
            {
              key: 'sms' as const,
              checked: smsNotif,
              icon: <Smartphone size={18} strokeWidth={2} color={colors.textMuted} aria-hidden="true" />,
              title: 'SMS & OTP Alerts',
              desc: 'Session OTP, arrival updates, and invoices',
            },
            {
              key: 'email' as const,
              checked: emailNotif,
              icon: <Mail size={18} strokeWidth={2} color={colors.textMuted} aria-hidden="true" />,
              title: 'Email Receipts',
              desc: 'Payment receipts and care summaries',
            },
            {
              key: 'push' as const,
              checked: pushNotif,
              icon: <Bell size={18} strokeWidth={2} color={colors.textMuted} aria-hidden="true" />,
              title: 'In-App & Push Notifications',
              desc: 'Specialist broadcast alerts and status updates',
            },
          ].map((pref, idx) => (
            <label
              key={pref.key}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: spacing[3],
                minHeight: '60px',
                padding: `${spacing[3]} ${spacing[4]}`,
                borderBottom: idx < 2 ? `1px solid ${colors.border}` : 'none',
                cursor: 'pointer',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: spacing[3] }}>
                {pref.icon}
                <div>
                  <div style={{ fontSize: fontSize.sm, fontWeight: 700, color: colors.text }}>{pref.title}</div>
                  <div style={{ fontSize: fontSize.xs, color: colors.textMuted }}>{pref.desc}</div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={pref.checked}
                disabled={savingPrefs}
                onChange={() => void handleTogglePreference(pref.key)}
                style={{ width: '20px', height: '20px', accentColor: colors.primary, cursor: 'pointer', flexShrink: 0 }}
              />
            </label>
          ))}
        </Card>
      </div>

      {/* Security & Support */}
      <div style={{ marginBottom: spacing[6] }}>
        <div style={{ fontSize: fontSize.xs, fontWeight: 700, color: colors.textMuted, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: spacing[2] }}>
          Security &amp; Support
        </div>

        <Card padding="sm" style={{ padding: 0, overflow: 'hidden' }}>
          <button
            type="button"
            onClick={() => {
              setShowPhoneModal(true);
              setPhoneStep('phone');
              setPhoneError('');
              setPhoneSuccess('');
            }}
            style={{
              width: '100%',
              minHeight: '60px',
              background: colors.surface,
              border: 'none',
              borderBottom: `1px solid ${colors.border}`,
              textAlign: 'left',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: `${spacing[3]} ${spacing[4]}`,
              cursor: 'pointer',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: spacing[3] }}>
              <Smartphone size={18} strokeWidth={2} color={colors.primary} aria-hidden="true" />
              <div>
                <div style={{ fontSize: fontSize.sm, fontWeight: 700, color: colors.text }}>Change Mobile Number</div>
                <div style={{ fontSize: fontSize.xs, color: colors.textMuted }}>
                  Current: +91 {user?.phone || 'Not registered'} (SMS OTP verified)
                </div>
              </div>
            </div>
            <ChevronRight size={18} strokeWidth={2} color={colors.textMuted} aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={handleOpenSessions}
            style={{
              width: '100%',
              minHeight: '60px',
              background: colors.surface,
              border: 'none',
              borderBottom: `1px solid ${colors.border}`,
              textAlign: 'left',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: `${spacing[3]} ${spacing[4]}`,
              cursor: 'pointer',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: spacing[3] }}>
              <Laptop size={18} strokeWidth={2} color={colors.textSecondary} aria-hidden="true" />
              <div>
                <div style={{ fontSize: fontSize.sm, fontWeight: 700, color: colors.text }}>Active Sessions &amp; Security</div>
                <div style={{ fontSize: fontSize.xs, color: colors.textMuted }}>View active login or log out from all devices</div>
              </div>
            </div>
            <ChevronRight size={18} strokeWidth={2} color={colors.textMuted} aria-hidden="true" />
          </button>

          <Link
            to="/safety"
            style={{
              textDecoration: 'none',
              minHeight: '56px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: `${spacing[3]} ${spacing[4]}`,
              borderBottom: `1px solid ${colors.border}`,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: spacing[3] }}>
              <ShieldCheck size={18} strokeWidth={2} color={colors.success} aria-hidden="true" />
              <span style={{ fontSize: fontSize.sm, fontWeight: 700, color: colors.text }}>Safety &amp; Doorstep Verification</span>
            </div>
            <ChevronRight size={18} strokeWidth={2} color={colors.textMuted} aria-hidden="true" />
          </Link>

          <Link
            to="/help-support"
            style={{
              textDecoration: 'none',
              minHeight: '56px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: `${spacing[3]} ${spacing[4]}`,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: spacing[3] }}>
              <HelpCircle size={18} strokeWidth={2} color={colors.primary} aria-hidden="true" />
              <span style={{ fontSize: fontSize.sm, fontWeight: 700, color: colors.text }}>Help Desk &amp; 24/7 Support</span>
            </div>
            <ChevronRight size={18} strokeWidth={2} color={colors.textMuted} aria-hidden="true" />
          </Link>
        </Card>
      </div>

      {/* Account Actions */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[3] }}>
        <Button
          variant="secondary"
          size="lg"
          fullWidth
          leftIcon={<LogOut size={16} strokeWidth={2} />}
          onClick={() => setShowLogoutConfirm(true)}
        >
          Logout
        </Button>

        <Button
          variant="danger"
          size="lg"
          fullWidth
          leftIcon={<Trash2 size={16} strokeWidth={2} />}
          onClick={() => setShowDeactivateModal(true)}
        >
          Delete / Deactivate Account
        </Button>
      </div>

      <ConfirmDialog
        open={showLogoutConfirm}
        onClose={() => setShowLogoutConfirm(false)}
        onConfirm={async () => {
          setShowLogoutConfirm(false);
          await logout();
          navigate('/');
        }}
        title="Logout?"
        message="Are you sure you want to log out of Vitlojas?"
        confirmLabel="Logout"
        confirmVariant="danger"
      />

      <ConfirmDialog
        open={showDeactivateModal}
        onClose={() => !deactivating && setShowDeactivateModal(false)}
        onConfirm={() => void handleDeactivateAccount()}
        title="Delete / Deactivate Account?"
        message="Deactivating your account cancels upcoming bookings and signs you out across devices."
        confirmLabel="Confirm Delete"
        cancelLabel="Keep Account"
        confirmVariant="danger"
        loading={deactivating}
      />

      {/* Change Mobile Number Modal */}
      <Modal
        open={showPhoneModal}
        onClose={resetPhoneModal}
        title="Change Mobile Number"
        description="SMS OTP Verification"
        size="sm"
      >
        {phoneError ? (
          <div
            role="alert"
            style={{
              backgroundColor: colors.dangerBg,
              border: `1px solid ${colors.dangerBorder}`,
              color: colors.dangerText,
              padding: spacing[3],
              borderRadius: radius.sm,
              fontSize: fontSize.sm,
              marginBottom: spacing[3],
            }}
          >
            {phoneError}
          </div>
        ) : null}

        {phoneSuccess ? (
          <div
            role="status"
            style={{
              backgroundColor: colors.successBg,
              border: `1px solid ${colors.successBorder}`,
              color: colors.successText,
              padding: spacing[3],
              borderRadius: radius.sm,
              fontSize: fontSize.sm,
              marginBottom: spacing[3],
            }}
          >
            {phoneSuccess}
          </div>
        ) : null}

        {phoneStep === 'phone' ? (
          <form ref={phoneFormRef} onSubmit={handleSendPhoneOtp} noValidate>
            <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[4] }}>
              <Input
                name="newPhone"
                label="New 10-Digit Mobile Number (+91)"
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                maxLength={10}
                autoFocus
                placeholder="9876543210"
                value={newPhone}
                helperText="We will send a 6-digit verification OTP to this mobile number via SMS."
                onChange={(e) => setNewPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
              />

              <div style={{ display: 'flex', gap: spacing[2], justifyContent: 'flex-end' }}>
                <Button type="button" variant="secondary" onClick={resetPhoneModal}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" loading={sendingPhoneOtp} loadingText="Sending OTP..." disabled={newPhone.length !== 10}>
                  Send OTP
                </Button>
              </div>
            </div>
          </form>
        ) : (
          <form ref={otpFormRef} onSubmit={handleVerifyPhoneOtp} noValidate>
            <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[4] }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: fontSize.xs, color: colors.textMuted }}>Sent to +91 {newPhone}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setPhoneStep('phone');
                    setPhoneOtp('');
                    setPhoneError('');
                  }}
                >
                  Change Number
                </Button>
              </div>

              <Input
                name="phoneOtp"
                label="Enter 6-Digit SMS OTP"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                autoFocus
                placeholder="••••••"
                value={phoneOtp}
                onChange={(e) => setPhoneOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                style={{ textAlign: 'center', fontSize: fontSize.xl, fontWeight: 800, letterSpacing: '0.3em' }}
              />

              <div style={{ textAlign: 'right' }}>
                {resendTimer > 0 ? (
                  <span style={{ fontSize: fontSize.xs, color: colors.textMuted }}>Resend in {resendTimer}s</span>
                ) : (
                  <Button type="button" variant="ghost" size="sm" disabled={sendingPhoneOtp} onClick={() => void handleSendPhoneOtp()}>
                    Resend OTP
                  </Button>
                )}
              </div>

              <div style={{ display: 'flex', gap: spacing[2], justifyContent: 'flex-end' }}>
                <Button type="button" variant="secondary" onClick={() => setPhoneStep('phone')}>
                  Back
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  loading={verifyingPhoneOtp}
                  loadingText="Verifying..."
                  disabled={phoneOtp.length < 4}
                >
                  Verify &amp; Update
                </Button>
              </div>
            </div>
          </form>
        )}
      </Modal>

      {/* Active Sessions Modal */}
      <Modal
        open={showSessionsModal}
        onClose={() => !loggingOutAll && setShowSessionsModal(false)}
        title="Active Sessions & Devices"
        description="Review your current login and revoke sessions across all devices."
        size="sm"
      >
        {loadingSessions ? (
          <div style={{ textAlign: 'center', padding: spacing[6], color: colors.textMuted }}>
            Loading active sessions...
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[4] }}>
            <Card padding="sm" variant="subtle">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing[2] }}>
                <strong style={{ fontSize: fontSize.sm, color: colors.text }}>
                  {sessionData?.currentSession?.deviceType || 'Current Browser'}
                </strong>
                <Badge variant="success">Active Now</Badge>
              </div>
              <div style={{ fontSize: fontSize.xs, color: colors.textMuted }}>
                IP Address: {sessionData?.currentSession?.ip || 'Current Device'}
              </div>
              <div
                style={{
                  fontSize: fontSize.xs,
                  color: colors.textMuted,
                  marginTop: spacing[1],
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {sessionData?.currentSession?.client || navigator.userAgent}
              </div>
            </Card>

            {sessionData?.lastLogoutAllAt ? (
              <div style={{ fontSize: fontSize.xs, color: colors.textMuted }}>
                Last logout from all devices: {new Date(sessionData.lastLogoutAllAt).toLocaleString('en-IN')}
              </div>
            ) : null}

            <div
              style={{
                padding: spacing[3],
                backgroundColor: colors.dangerBg,
                border: `1px solid ${colors.dangerBorder}`,
                borderRadius: radius.sm,
                fontSize: fontSize.xs,
                color: colors.dangerText,
              }}
            >
              <strong style={{ display: 'flex', alignItems: 'center', gap: spacing[1], marginBottom: spacing[1] }}>
                <AlertTriangle size={14} strokeWidth={2} aria-hidden="true" />
                Logout from all devices?
              </strong>
              <span>
                This revokes active session tokens on all phones, tablets, and computers.
              </span>
            </div>

            <div style={{ display: 'flex', gap: spacing[2], justifyContent: 'flex-end' }}>
              <Button variant="secondary" disabled={loggingOutAll} onClick={() => setShowSessionsModal(false)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                loading={loggingOutAll}
                loadingText="Logging Out..."
                leftIcon={<LogOut size={15} strokeWidth={2} />}
                onClick={() => void handleLogoutAllDevices()}
              >
                Logout All Devices
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default CustomerSettingsPage;
