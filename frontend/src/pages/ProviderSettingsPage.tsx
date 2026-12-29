import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileText,
  GraduationCap,
  Headphones,
  Laptop,
  LogOut,
  Mail,
  MessageSquare,
  ShieldCheck,
  Smartphone,
  User,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { enableWebPushNotifications, unregisterWebPushToken } from '../services/webPushService';
import { getProviderPhotoUrl } from '../utils/photoUtils';
import { tokens } from '../theme/tokens';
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

export const ProviderSettingsPage: React.FC = () => {
  const { user, logout, updateUser } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const phoneFormRef = useRef<HTMLFormElement>(null);

  const [photoFailed, setPhotoFailed] = useState(false);

  const [emailNotif, setEmailNotif] = useState(user?.preferences?.notifications?.email ?? true);
  const [smsNotif, setSmsNotif] = useState(user?.preferences?.notifications?.sms ?? true);
  const [pushNotif, setPushNotif] = useState(user?.preferences?.notifications?.push ?? true);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefSuccess, setPrefSuccess] = useState(false);

  const [showPhoneModal, setShowPhoneModal] = useState(false);
  const [newPhone, setNewPhone] = useState('');
  const [phoneOtp, setPhoneOtp] = useState('');
  const [phoneStep, setPhoneStep] = useState<'phone' | 'otp'>('phone');
  const [sendingPhoneOtp, setSendingPhoneOtp] = useState(false);
  const [verifyingPhoneOtp, setVerifyingPhoneOtp] = useState(false);
  const [phoneError, setPhoneError] = useState('');
  const [phoneSuccess, setPhoneSuccess] = useState('');
  const [resendTimer, setResendTimer] = useState(0);

  const [showSessionsModal, setShowSessionsModal] = useState(false);
  const [showLogoutAllConfirm, setShowLogoutAllConfirm] = useState(false);
  const [sessionData, setSessionData] = useState<any>(null);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [loggingOutAll, setLoggingOutAll] = useState(false);

  const [regBreakdown, setRegBreakdown] = useState<any>(null);

  useEffect(() => {
    let interval: any;
    if (resendTimer > 0) {
      interval = setInterval(() => {
        setResendTimer((prev) => (prev > 0 ? prev - 1 : 0));
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [resendTimer]);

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
    loadSessions();
  };

  const handleLogoutAllDevices = async () => {
    setLoggingOutAll(true);
    try {
      await api.post('/auth/logout-all');
      await logout();
      toast.success('Logged out of all partner sessions.');
      navigate('/');
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to log out from all devices. Please try again.');
    } finally {
      setLoggingOutAll(false);
      setShowLogoutAllConfirm(false);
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
      focusFirstInvalidField(phoneFormRef.current, ['new-phone-input']);
      return;
    }
    if (cleaned === user?.phone) {
      setPhoneError('New number cannot match your current registered mobile number.');
      focusFirstInvalidField(phoneFormRef.current, ['new-phone-input']);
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
      setPhoneError(err?.response?.data?.message || 'Failed to send OTP. Check the number and try again.');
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
      setPhoneError('Enter the 6-digit verification OTP received via SMS.');
      focusFirstInvalidField(phoneFormRef.current, ['phone-otp-input']);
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
        toast.success('Registered mobile number updated.');
        setTimeout(() => {
          setShowPhoneModal(false);
          setPhoneStep('phone');
          setNewPhone('');
          setPhoneOtp('');
          setPhoneSuccess('');
        }, 1500);
      }
    } catch (err: any) {
      setPhoneError(err?.response?.data?.message || 'Invalid or expired OTP. Please try again.');
    } finally {
      setVerifyingPhoneOtp(false);
    }
  };

  const resetPhoneModal = () => {
    if (sendingPhoneOtp || verifyingPhoneOtp) return;
    setShowPhoneModal(false);
    setPhoneStep('phone');
    setNewPhone('');
    setPhoneOtp('');
    setPhoneError('');
    setPhoneSuccess('');
  };

  useEffect(() => {
    const fetchPrefs = async () => {
      try {
        const res = await api.get('/notifications/preferences');
        if (res.data?.success && res.data.preferences) {
          setEmailNotif(Boolean(res.data.preferences.email));
          setSmsNotif(Boolean(res.data.preferences.sms));
          setPushNotif(Boolean(res.data.preferences.push));
        }
      } catch {
        // Fallback to local user state
      }
    };

    const fetchRegProgress = async () => {
      try {
        const res = await api.get('/providers/registration-progress');
        if (res.data?.success) {
          setRegBreakdown(res.data.breakdown);
        }
      } catch {
        // Ignore fallback
      }
    };

    fetchPrefs();
    fetchRegProgress();
  }, []);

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
          if (nextPush) {
            enableWebPushNotifications().catch(() => {});
          } else {
            unregisterWebPushToken().catch(() => {});
          }
        }
        setPrefSuccess(true);
        if (updateUser) {
          updateUser({
            preferences: {
              ...user?.preferences,
              notifications: { email: nextEmail, sms: nextSms, push: nextPush },
            },
          });
        }
        setTimeout(() => setPrefSuccess(false), 2000);
      }
    } catch (err) {
      console.warn('Failed to update notification preferences', err);
      toast.error('Could not save notification preferences.');
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/auth/login');
  };

  const avatarSrc = getProviderPhotoUrl(user?.photo || user?.profile?.photo);

  return (
    <div className="vit-page vit-page--narrow">
      {/* Header */}
      <div
        className="vit-page-header"
        style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[3] }}
      >
        <button
          type="button"
          className="ui-icon-btn"
          aria-label="Back to provider menu"
          onClick={() => navigate('/provider/menu')}
        >
          <ArrowLeft size={18} aria-hidden="true" />
        </button>
        <div>
          <div className="vit-eyebrow">Vitlojas partner account</div>
          <h1 className="vit-h1">Provider Settings</h1>
        </div>
      </div>

      {/* Overview Card */}
      <Card
        padding="md"
        style={{
          marginBottom: tokens.spacing[6],
          display: 'flex',
          alignItems: 'center',
          gap: tokens.spacing[4],
        }}
      >
        <div
          style={{
            width: '56px',
            height: '56px',
            borderRadius: tokens.radius.full,
            backgroundColor: tokens.colors.primaryLight,
            color: tokens.colors.primary,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: tokens.fontSize.lg,
            fontWeight: 700,
            overflow: 'hidden',
            border: `2px solid ${tokens.colors.primaryBorder}`,
            flexShrink: 0,
          }}
        >
          {avatarSrc && !photoFailed ? (
            <img
              src={avatarSrc}
              alt={user?.fullName || 'Partner profile'}
              onError={() => setPhotoFailed(true)}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          ) : (
            <span>{(user?.fullName || 'P')[0].toUpperCase()}</span>
          )}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
            <span style={{ fontSize: tokens.fontSize.base, fontWeight: 700, color: tokens.colors.text }}>
              {user?.fullName || 'Healthcare Specialist'}
            </span>
            <Badge variant={user?.verificationStatus === 'VERIFIED' ? 'success' : 'warning'}>
              {user?.verificationStatus || 'VERIFIED'}
            </Badge>
          </div>
          <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.primary, fontWeight: 600, marginTop: '2px' }}>
            Vitlojas Partner Specialist
          </div>
          <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, marginTop: '2px' }}>
            {user?.phone || user?.email}
          </div>
        </div>
      </Card>

      {/* Complete Registration Progress Card */}
      {regBreakdown && (
        <Card
          padding="md"
          style={{
            marginBottom: tokens.spacing[6],
            borderColor: regBreakdown.progressPercentage === 100 ? tokens.colors.successBorder : tokens.colors.warningBorder,
            backgroundColor: regBreakdown.progressPercentage === 100 ? tokens.colors.successBg : tokens.colors.warningBg,
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: tokens.spacing[3],
              flexWrap: 'wrap',
              gap: tokens.spacing[3],
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2] }}>
                <ShieldCheck
                  size={20}
                  color={regBreakdown.progressPercentage === 100 ? tokens.colors.successText : tokens.colors.warningText}
                  aria-hidden="true"
                />
                <h2 className="vit-h2" style={{ fontSize: tokens.fontSize.base }}>
                  Complete your registration
                </h2>
              </div>
              <span style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textSecondary, display: 'block', marginTop: '2px' }}>
                Status: <strong>{regBreakdown.status}</strong> ({regBreakdown.progressPercentage}%)
              </span>
            </div>

            <Link
              to={`/provider/complete-registration?step=${regBreakdown.firstIncompleteStep || 1}`}
              className="ui-btn ui-btn--primary ui-btn--sm"
              style={{ textDecoration: 'none' }}
            >
              <span>Continue registration</span>
              <ChevronRight size={14} aria-hidden="true" />
            </Link>
          </div>

          <div
            style={{
              height: '8px',
              backgroundColor: tokens.colors.surface,
              borderRadius: tokens.radius.full,
              overflow: 'hidden',
              marginBottom: tokens.spacing[3],
            }}
          >
            <div
              style={{
                height: '100%',
                width: `${regBreakdown.progressPercentage}%`,
                backgroundColor: regBreakdown.progressPercentage >= 80 ? tokens.colors.success : tokens.colors.warning,
              }}
            />
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: tokens.spacing[2] }}>
            {['PERSONAL', 'PROFESSIONAL', 'DOCUMENTS', 'BANK', 'SUBMISSION'].map((stepKey) => {
              const isDone = regBreakdown.completedSections?.includes(stepKey);
              return (
                <Badge
                  key={stepKey}
                  variant={isDone ? 'success' : 'neutral'}
                  hideIcon
                  icon={isDone ? <CheckCircle2 size={12} aria-hidden="true" /> : <Clock size={12} aria-hidden="true" />}
                >
                  {stepKey}
                </Badge>
              );
            })}
          </div>

          {regBreakdown.missingRequirements?.length > 0 && (
            <div style={{ marginTop: tokens.spacing[2], fontSize: tokens.fontSize.xs, color: tokens.colors.warningText }}>
              <strong>Pending:</strong> {regBreakdown.missingRequirements.slice(0, 3).join(', ')}
              {regBreakdown.missingRequirements.length > 3 ? ` +${regBreakdown.missingRequirements.length - 3} more` : ''}
            </div>
          )}
        </Card>
      )}

      {/* General & Professional Profile Links */}
      <Card padding="md" style={{ marginBottom: tokens.spacing[6] }}>
        <h2 className="vit-eyebrow" style={{ marginBottom: tokens.spacing[3] }}>
          General and professional profile
        </h2>

        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {[
            {
              to: '/provider/profile',
              icon: <User size={18} color={tokens.colors.primary} aria-hidden="true" />,
              title: 'My profile details',
              subtitle: 'Full name, contact, clinic address, and session charges',
            },
            {
              to: '/provider/profile',
              icon: <GraduationCap size={18} color={tokens.colors.secondary} aria-hidden="true" />,
              title: 'Professional information',
              subtitle: 'Category qualifications, degrees, and college credentials',
            },
            {
              to: '/provider/profile',
              icon: <FileText size={18} color={tokens.colors.primary} aria-hidden="true" />,
              title: 'Documents and verification',
              subtitle: 'Upload or re-upload degree certificates and identity documents',
              isLast: true,
            },
          ].map((row) => (
            <Link
              key={row.title}
              to={row.to}
              style={{
                minHeight: '52px',
                padding: `${tokens.spacing[3]} ${tokens.spacing[2]}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                textDecoration: 'none',
                borderBottom: row.isLast ? 'none' : `1px solid ${tokens.colors.border}`,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[3] }}>
                {row.icon}
                <div>
                  <div style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, color: tokens.colors.text }}>
                    {row.title}
                  </div>
                  <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
                    {row.subtitle}
                  </div>
                </div>
              </div>
              <ChevronRight size={16} color={tokens.colors.textSubtle} aria-hidden="true" />
            </Link>
          ))}
        </div>
      </Card>

      {/* Notification Preferences */}
      <Card padding="md" style={{ marginBottom: tokens.spacing[6] }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: tokens.spacing[3],
          }}
        >
          <h2 className="vit-eyebrow" style={{ margin: 0 }}>Notification preferences</h2>
          {prefSuccess && (
            <Badge variant="success">Preferences saved</Badge>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {[
            {
              key: 'push' as const,
              icon: <Smartphone size={18} color={tokens.colors.primary} aria-hidden="true" />,
              title: 'Push notifications',
              subtitle: 'Immediate alerts for new booking requests',
              checked: pushNotif,
            },
            {
              key: 'email' as const,
              icon: <Mail size={18} color={tokens.colors.secondary} aria-hidden="true" />,
              title: 'Email notifications',
              subtitle: 'Weekly financial earnings summaries and statements',
              checked: emailNotif,
            },
            {
              key: 'sms' as const,
              icon: <MessageSquare size={18} color={tokens.colors.primary} aria-hidden="true" />,
              title: 'SMS notifications',
              subtitle: 'Doorstep OTP delivery alerts and urgent safety updates',
              checked: smsNotif,
              isLast: true,
            },
          ].map((pref) => (
            <label
              key={pref.key}
              style={{
                minHeight: '52px',
                padding: `${tokens.spacing[3]} ${tokens.spacing[2]}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: tokens.spacing[3],
                borderBottom: pref.isLast ? 'none' : `1px solid ${tokens.colors.border}`,
                cursor: savingPrefs ? 'wait' : 'pointer',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[3] }}>
                {pref.icon}
                <div>
                  <div style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, color: tokens.colors.text }}>
                    {pref.title}
                  </div>
                  <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
                    {pref.subtitle}
                  </div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={pref.checked}
                disabled={savingPrefs}
                onChange={() => handleTogglePreference(pref.key)}
                style={{ width: '20px', height: '20px', cursor: 'pointer', accentColor: tokens.colors.primary }}
              />
            </label>
          ))}
        </div>
      </Card>

      {/* Support & Security */}
      <Card padding="md" style={{ marginBottom: tokens.spacing[6] }}>
        <h2 className="vit-eyebrow" style={{ marginBottom: tokens.spacing[3] }}>
          Support and security
        </h2>

        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <Link
            to="/provider/help-support"
            style={{
              minHeight: '52px',
              padding: `${tokens.spacing[3]} ${tokens.spacing[2]}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              textDecoration: 'none',
              borderBottom: `1px solid ${tokens.colors.border}`,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[3] }}>
              <Headphones size={18} color={tokens.colors.primary} aria-hidden="true" />
              <div>
                <div style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, color: tokens.colors.text }}>
                  Help center and support
                </div>
                <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
                  Partner FAQs, operations guidance, and helpline
                </div>
              </div>
            </div>
            <ChevronRight size={16} color={tokens.colors.textSubtle} aria-hidden="true" />
          </Link>

          <Link
            to="/provider/safety"
            style={{
              minHeight: '52px',
              padding: `${tokens.spacing[3]} ${tokens.spacing[2]}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              textDecoration: 'none',
              borderBottom: `1px solid ${tokens.colors.border}`,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[3] }}>
              <ShieldCheck size={18} color={tokens.colors.successText} aria-hidden="true" />
              <div>
                <div style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, color: tokens.colors.text }}>
                  Safety protocols
                </div>
                <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
                  Doorstep OTP verification and safety guidelines
                </div>
              </div>
            </div>
            <ChevronRight size={16} color={tokens.colors.textSubtle} aria-hidden="true" />
          </Link>

          <Link
            to="/provider/complaints"
            style={{
              minHeight: '52px',
              padding: `${tokens.spacing[3]} ${tokens.spacing[2]}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              textDecoration: 'none',
              borderBottom: `1px solid ${tokens.colors.border}`,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[3] }}>
              <AlertTriangle size={18} color={tokens.colors.warningText} aria-hidden="true" />
              <div>
                <div style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, color: tokens.colors.text }}>
                  Complaints and disputes
                </div>
                <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
                  Report customer non-payment or conduct issues
                </div>
              </div>
            </div>
            <ChevronRight size={16} color={tokens.colors.textSubtle} aria-hidden="true" />
          </Link>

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
              minHeight: '52px',
              background: 'none',
              border: 'none',
              borderBottom: `1px solid ${tokens.colors.border}`,
              textAlign: 'left',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: `${tokens.spacing[3]} ${tokens.spacing[2]}`,
              cursor: 'pointer',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[3] }}>
              <Smartphone size={18} color={tokens.colors.primary} aria-hidden="true" />
              <div>
                <div style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, color: tokens.colors.text }}>
                  Change mobile number
                </div>
                <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
                  Current: +91 {user?.phone || 'Not registered'} (SMS OTP verified)
                </div>
              </div>
            </div>
            <ChevronRight size={16} color={tokens.colors.textSubtle} aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={handleOpenSessions}
            style={{
              width: '100%',
              minHeight: '52px',
              background: 'none',
              border: 'none',
              textAlign: 'left',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: `${tokens.spacing[3]} ${tokens.spacing[2]}`,
              cursor: 'pointer',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[3] }}>
              <Laptop size={18} color={tokens.colors.textSecondary} aria-hidden="true" />
              <div>
                <div style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, color: tokens.colors.text }}>
                  Active sessions and security
                </div>
                <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
                  View current login and log out across all devices
                </div>
              </div>
            </div>
            <ChevronRight size={16} color={tokens.colors.textSubtle} aria-hidden="true" />
          </button>
        </div>
      </Card>

      {/* Account Actions */}
      <Card padding="md">
        <h2 className="vit-eyebrow" style={{ marginBottom: tokens.spacing[3] }}>
          Account actions
        </h2>

        <button
          type="button"
          onClick={handleLogout}
          style={{
            width: '100%',
            minHeight: '52px',
            padding: `${tokens.spacing[3]} ${tokens.spacing[2]}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            textAlign: 'left',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[3] }}>
            <LogOut size={18} color={tokens.colors.dangerText} aria-hidden="true" />
            <div>
              <div style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, color: tokens.colors.dangerText }}>
                Logout of partner account
              </div>
              <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
                Sign out of this browser session
              </div>
            </div>
          </div>
          <ChevronRight size={16} color={tokens.colors.dangerText} aria-hidden="true" />
        </button>
      </Card>

      {/* Change Mobile Number Modal */}
      <Modal
        open={showPhoneModal}
        onClose={resetPhoneModal}
        title="Change mobile number"
        description="SMS OTP verification"
        size="sm"
      >
        {phoneError && (
          <div
            role="alert"
            style={{
              backgroundColor: tokens.colors.dangerBg,
              border: `1px solid ${tokens.colors.dangerBorder}`,
              color: tokens.colors.dangerText,
              padding: tokens.spacing[3],
              borderRadius: tokens.radius.md,
              fontSize: tokens.fontSize.sm,
              marginBottom: tokens.spacing[4],
            }}
          >
            {phoneError}
          </div>
        )}

        {phoneSuccess && (
          <div
            role="status"
            style={{
              backgroundColor: tokens.colors.successBg,
              border: `1px solid ${tokens.colors.successBorder}`,
              color: tokens.colors.successText,
              padding: tokens.spacing[3],
              borderRadius: tokens.radius.md,
              fontSize: tokens.fontSize.sm,
              marginBottom: tokens.spacing[4],
            }}
          >
            {phoneSuccess}
          </div>
        )}

        {phoneStep === 'phone' ? (
          <form
            ref={phoneFormRef}
            noValidate
            onSubmit={handleSendPhoneOtp}
            style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}
          >
            <Input
              id="new-phone-input"
              label="New 10-digit mobile number"
              type="tel"
              inputMode="numeric"
              maxLength={10}
              required
              autoFocus
              leftAdornment={<span>+91</span>}
              placeholder="Enter 10-digit number"
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
              helperText="We will send a 6-digit verification OTP via SMS."
            />

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: tokens.spacing[2] }}>
              <Button type="button" variant="secondary" size="sm" onClick={resetPhoneModal}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                loading={sendingPhoneOtp}
                loadingText="Sending OTP..."
              >
                Send OTP
              </Button>
            </div>
          </form>
        ) : (
          <form
            ref={phoneFormRef}
            noValidate
            onSubmit={handleVerifyPhoneOtp}
            style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}
          >
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: tokens.spacing[1] }}>
                <span style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, color: tokens.colors.text }}>
                  SMS verification code
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setPhoneStep('phone');
                    setPhoneOtp('');
                    setPhoneError('');
                  }}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: tokens.colors.primary,
                    fontSize: tokens.fontSize.xs,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Change number
                </button>
              </div>

              <Input
                id="phone-otp-input"
                label="Enter 6-digit SMS OTP"
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                autoFocus
                placeholder="000000"
                value={phoneOtp}
                onChange={(e) => setPhoneOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                style={{
                  textAlign: 'center',
                  fontSize: tokens.fontSize.lg,
                  fontWeight: 700,
                  letterSpacing: '0.25em',
                }}
              />

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginTop: tokens.spacing[2],
                }}
              >
                <span style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
                  Sent to +91 {newPhone}
                </span>
                {resendTimer > 0 ? (
                  <span style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textSubtle, fontWeight: 600 }}>
                    Resend in {resendTimer}s
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleSendPhoneOtp()}
                    disabled={sendingPhoneOtp}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: tokens.colors.primary,
                      fontSize: tokens.fontSize.xs,
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Resend OTP
                  </button>
                )}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: tokens.spacing[2] }}>
              <Button type="button" variant="secondary" size="sm" onClick={() => setPhoneStep('phone')}>
                Back
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                loading={verifyingPhoneOtp}
                loadingText="Verifying..."
              >
                Verify and update
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Active Sessions Modal */}
      <Modal
        open={showSessionsModal}
        onClose={() => !loggingOutAll && setShowSessionsModal(false)}
        title="Active sessions and devices"
        description="Manage connected sessions for your partner account"
        size="sm"
      >
        {loadingSessions ? (
          <div style={{ textAlign: 'center', padding: tokens.spacing[6], color: tokens.colors.textMuted }}>
            Loading active sessions...
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}>
            <Card padding="md" style={{ backgroundColor: tokens.colors.surfaceSubtle }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: tokens.spacing[2] }}>
                <span style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, color: tokens.colors.text }}>
                  {sessionData?.currentSession?.deviceType || 'Current Browser'}
                </span>
                <Badge variant="success">Active now</Badge>
              </div>
              <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
                IP Address: {sessionData?.currentSession?.ip || '127.0.0.1'}
              </div>
              <div
                style={{
                  fontSize: tokens.fontSize.xs,
                  color: tokens.colors.textSubtle,
                  marginTop: tokens.spacing[1],
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {sessionData?.currentSession?.client || navigator.userAgent}
              </div>
            </Card>

            {sessionData?.lastLogoutAllAt && (
              <div
                style={{
                  fontSize: tokens.fontSize.xs,
                  color: tokens.colors.textMuted,
                  padding: tokens.spacing[2],
                  backgroundColor: tokens.colors.surfaceSubtle,
                  borderRadius: tokens.radius.sm,
                }}
              >
                Last global logout: {new Date(sessionData.lastLogoutAllAt).toLocaleString('en-IN')}
              </div>
            )}

            <div
              style={{
                padding: tokens.spacing[3],
                backgroundColor: tokens.colors.dangerBg,
                border: `1px solid ${tokens.colors.dangerBorder}`,
                borderRadius: tokens.radius.md,
              }}
            >
              <div style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.dangerText, marginBottom: '2px' }}>
                Logout from all devices
              </div>
              <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.dangerText, lineHeight: 1.45 }}>
                This invalidates active partner sessions across all browsers and mobile apps.
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: tokens.spacing[2] }}>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setShowSessionsModal(false)}
                disabled={loggingOutAll}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="danger"
                size="sm"
                onClick={() => setShowLogoutAllConfirm(true)}
                leftIcon={<LogOut size={15} aria-hidden="true" />}
              >
                Logout all devices
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={showLogoutAllConfirm}
        onClose={() => !loggingOutAll && setShowLogoutAllConfirm(false)}
        onConfirm={handleLogoutAllDevices}
        title="Logout from all devices?"
        message="You will be signed out immediately across all browsers and mobile sessions."
        confirmLabel="Logout all devices"
        cancelLabel="Stay signed in"
        confirmVariant="danger"
        loading={loggingOutAll}
      />
    </div>
  );
};

export default ProviderSettingsPage;
