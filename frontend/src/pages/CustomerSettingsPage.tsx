import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../api/client';
import { enableWebPushNotifications, unregisterWebPushToken } from '../services/webPushService';
import {
  ArrowLeft,
  User as UserIcon,
  ChevronRight,
  Bell,
  HelpCircle,
  Shield,
  LogOut,
  Trash2,
  Check,
  AlertTriangle,
  X,
  Smartphone,
  Mail,
  ShieldCheck,
  Laptop,
  RefreshCw,
} from 'lucide-react';

export const CustomerSettingsPage: React.FC = () => {
  const { user, logout, updateUser } = useAuth();
  const navigate = useNavigate();

  const [emailNotif, setEmailNotif] = useState(user?.preferences?.notifications?.email ?? true);
  const [smsNotif, setSmsNotif] = useState(user?.preferences?.notifications?.sms ?? true);
  const [pushNotif, setPushNotif] = useState(user?.preferences?.notifications?.push ?? true);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefSuccess, setPrefSuccess] = useState(false);

  // Deactivate modal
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

  // Timer countdown for OTP resend
  useEffect(() => {
    let interval: any;
    if (resendTimer > 0) {
      interval = setInterval(() => {
        setResendTimer((prev) => (prev > 0 ? prev - 1 : 0));
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [resendTimer]);

  // Hydrate persisted notification preferences from notification-realtime-service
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
    loadSessions();
  };

  const handleLogoutAllDevices = async () => {
    setLoggingOutAll(true);
    try {
      await api.post('/auth/logout-all');
      await logout();
      navigate('/');
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to logout from all devices. Please try again.');
    } finally {
      setLoggingOutAll(false);
      setShowSessionsModal(false);
    }
  };

  const handleSendPhoneOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setPhoneError('');
    setPhoneSuccess('');
    const cleaned = newPhone.replace(/\D/g, '').slice(-10);
    if (cleaned.length !== 10) {
      setPhoneError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (cleaned === user?.phone) {
      setPhoneError('New number cannot be the same as your current registered number.');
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
      setPhoneError(err.response?.data?.message || 'Failed to send OTP. Please check the number and try again.');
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
      setPhoneError('Please enter the 6-digit verification OTP received on SMS.');
      return;
    }

    setVerifyingPhoneOtp(true);
    try {
      const res = await api.post('/auth/change-phone/verify-otp', {
        newPhone: cleaned,
        otp: phoneOtp.trim(),
      });
      if (res.data?.success) {
        setPhoneSuccess('Registered mobile number updated successfully!');
        updateUser({ phone: res.data.phone });
        setTimeout(() => {
          setShowPhoneModal(false);
          setPhoneStep('phone');
          setNewPhone('');
          setPhoneOtp('');
          setPhoneSuccess('');
        }, 1500);
      }
    } catch (err: any) {
      setPhoneError(err.response?.data?.message || 'Invalid or expired OTP. Please try again.');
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

  // Toggle notification preferences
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
        updateUser({
          preferences: {
            ...user?.preferences,
            notifications: { email: nextEmail, sms: nextSms, push: nextPush },
          },
        });
        setTimeout(() => setPrefSuccess(false), 2000);
      }
    } catch (err) {
      console.warn('Failed to save notification preferences:', err);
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
      alert(err.response?.data?.message || 'Could not deactivate account. Please contact support.');
    } finally {
      setDeactivating(false);
      setShowDeactivateModal(false);
    }
  };

  const displayName = user?.fullName || user?.profile?.fullName || 'Vitlojas Patient';
  const displayPhone = user?.phone || 'No phone added';
  const displayEmail = user?.email || '';
  const displayPhoto = user?.photo || user?.profile?.photo;

  return (
    <div style={{ backgroundColor: '#f8fafc', minHeight: 'calc(100vh - 60px)', padding: '2rem 1rem' }}>
      <div className="container" style={{ maxWidth: '640px', margin: '0 auto' }}>
        {/* Top App-like Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <button
              onClick={() => navigate(-1)}
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '50%',
                border: '1px solid #e2e8f0',
                backgroundColor: 'white',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                color: '#334155',
              }}
              aria-label="Go Back"
            >
              <ArrowLeft size={18} />
            </button>
            <h1 style={{ fontSize: '1.5rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>
              Settings
            </h1>
          </div>

          <Link
            to="/help-support"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
              color: 'var(--primary)',
              textDecoration: 'none',
              fontWeight: 700,
              fontSize: '0.875rem',
            }}
          >
            <HelpCircle size={16} /> Help
          </Link>
        </div>

        {/* SECTION 1: GENERAL */}
        <div style={{ marginBottom: '1.75rem' }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.6rem', paddingLeft: '0.25rem' }}>
            General
          </div>

          {/* Profile Row Card */}
          <Link
            to="/customer/profile"
            style={{
              textDecoration: 'none',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '1.1rem 1.25rem',
              backgroundColor: 'white',
              borderRadius: '18px',
              border: '1px solid #e2e8f0',
              boxShadow: '0 2px 8px rgba(0,0,0,0.03)',
              transition: 'transform 0.15s ease',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
              {displayPhoto ? (
                <img
                  src={displayPhoto}
                  alt={displayName}
                  style={{ width: '52px', height: '52px', borderRadius: '50%', objectFit: 'cover', border: '2px solid #e0f2fe' }}
                />
              ) : (
                <div
                  style={{
                    width: '52px',
                    height: '52px',
                    borderRadius: '50%',
                    backgroundColor: '#e0f2fe',
                    color: 'var(--primary)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 900,
                    fontSize: '1.25rem',
                  }}
                >
                  {displayName.charAt(0).toUpperCase()}
                </div>
              )}

              <div>
                <div style={{ fontSize: '1.05rem', fontWeight: 800, color: '#0f172a' }}>
                  {displayName}
                </div>
                <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '0.15rem' }}>
                  {displayPhone} • {displayEmail}
                </div>
                {user?.carePulseId && (
                  <span style={{ fontSize: '0.68rem', fontWeight: 800, color: 'var(--primary)', backgroundColor: '#f0f9ff', padding: '0.1rem 0.45rem', borderRadius: '6px', display: 'inline-block', marginTop: '0.3rem' }}>
                    ID: {user.carePulseId}
                  </span>
                )}
              </div>
            </div>

            <ChevronRight size={20} color="#94a3b8" />
          </Link>
        </div>

        {/* SECTION 2: NOTIFICATIONS */}
        <div style={{ marginBottom: '1.75rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem', paddingLeft: '0.25rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Notification Preferences
            </span>
            {prefSuccess && (
              <span style={{ fontSize: '0.72rem', color: '#16a34a', fontWeight: 700 }}>
                Saved ✓
              </span>
            )}
          </div>

          <div
            style={{
              backgroundColor: 'white',
              borderRadius: '18px',
              border: '1px solid #e2e8f0',
              overflow: 'hidden',
              boxShadow: '0 2px 8px rgba(0,0,0,0.03)',
            }}
          >
            {/* SMS Notifications */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '1rem 1.25rem',
                borderBottom: '1px solid #f1f5f9',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <Smartphone size={18} color="#64748b" />
                <div>
                  <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0f172a' }}>SMS & OTP Alerts</div>
                  <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>Session OTP, arrival updates, and invoices</div>
                </div>
              </div>

              <input
                type="checkbox"
                checked={smsNotif}
                onChange={() => handleTogglePreference('sms')}
                disabled={savingPrefs}
                style={{ width: '18px', height: '18px', accentColor: 'var(--primary)', cursor: 'pointer' }}
              />
            </div>

            {/* Email Notifications */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '1rem 1.25rem',
                borderBottom: '1px solid #f1f5f9',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <Mail size={18} color="#64748b" />
                <div>
                  <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0f172a' }}>Email Receipts</div>
                  <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>Payment receipts and care summaries</div>
                </div>
              </div>

              <input
                type="checkbox"
                checked={emailNotif}
                onChange={() => handleTogglePreference('email')}
                disabled={savingPrefs}
                style={{ width: '18px', height: '18px', accentColor: 'var(--primary)', cursor: 'pointer' }}
              />
            </div>

            {/* Push Notifications */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '1rem 1.25rem',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <Bell size={18} color="#64748b" />
                <div>
                  <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0f172a' }}>In-App & Push Notifications</div>
                  <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>Specialist broadcast matching alerts</div>
                </div>
              </div>

              <input
                type="checkbox"
                checked={pushNotif}
                onChange={() => handleTogglePreference('push')}
                disabled={savingPrefs}
                style={{ width: '18px', height: '18px', accentColor: 'var(--primary)', cursor: 'pointer' }}
              />
            </div>
          </div>
        </div>

        {/* SECTION 3: SECURITY & PRIVACY */}
        <div style={{ marginBottom: '1.75rem' }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.6rem', paddingLeft: '0.25rem' }}>
            Security & Support
          </div>

          <div
            style={{
              backgroundColor: 'white',
              borderRadius: '18px',
              border: '1px solid #e2e8f0',
              overflow: 'hidden',
              boxShadow: '0 2px 8px rgba(0,0,0,0.03)',
            }}
          >
            {/* Change Registered Mobile Number */}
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
                background: 'none',
                border: 'none',
                textAlign: 'left',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '1rem 1.25rem',
                borderBottom: '1px solid #f1f5f9',
                cursor: 'pointer',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <Smartphone size={18} color="#0284c7" />
                <div>
                  <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0f172a' }}>Change Mobile Number</div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                    Current: +91 {user?.phone || 'Not registered'} (SMS OTP verified)
                  </div>
                </div>
              </div>
              <ChevronRight size={18} color="#94a3b8" />
            </button>

            {/* Active Sessions & Security */}
            <button
              type="button"
              onClick={handleOpenSessions}
              style={{
                width: '100%',
                background: 'none',
                border: 'none',
                textAlign: 'left',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '1rem 1.25rem',
                borderBottom: '1px solid #f1f5f9',
                cursor: 'pointer',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <Laptop size={18} color="#475569" />
                <div>
                  <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0f172a' }}>Active Sessions & Security</div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                    View current login & logout from all devices
                  </div>
                </div>
              </div>
              <ChevronRight size={18} color="#94a3b8" />
            </button>

            {/* Safety Page */}
            <Link
              to="/safety"
              style={{
                textDecoration: 'none',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '1rem 1.25rem',
                borderBottom: '1px solid #f1f5f9',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <ShieldCheck size={18} color="#16a34a" />
                <span style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0f172a' }}>Safety & Doorstep Verification</span>
              </div>
              <ChevronRight size={18} color="#94a3b8" />
            </Link>

            {/* Help & Support */}
            <Link
              to="/help-support"
              style={{
                textDecoration: 'none',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '1rem 1.25rem',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <HelpCircle size={18} color="#0284c7" />
                <span style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0f172a' }}>Help Desk & 24/7 Support</span>
              </div>
              <ChevronRight size={18} color="#94a3b8" />
            </Link>
          </div>
        </div>

        {/* SECTION 4: ACCOUNT ACTIONS */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '2.5rem' }}>
          {/* Logout Button */}
          <button
            onClick={async () => {
              if (window.confirm('Are you sure you want to log out?')) {
                await logout();
                navigate('/');
              }
            }}
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.5rem',
              padding: '0.85rem 1rem',
              borderRadius: '14px',
              backgroundColor: 'white',
              border: '1.5px solid #cbd5e1',
              color: '#334155',
              fontWeight: 800,
              fontSize: '0.925rem',
              cursor: 'pointer',
              transition: 'all 0.15s ease',
            }}
          >
            <LogOut size={16} /> Logout
          </button>

          {/* Delete Account */}
          <button
            onClick={() => setShowDeactivateModal(true)}
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.5rem',
              padding: '0.85rem 1rem',
              borderRadius: '14px',
              backgroundColor: '#fff5f5',
              border: '1px solid #fee2e2',
              color: '#dc2626',
              fontWeight: 700,
              fontSize: '0.875rem',
              cursor: 'pointer',
            }}
          >
            <Trash2 size={15} /> Delete Account
          </button>
        </div>

        {/* Deactivate / Delete Account Modal */}
        {showDeactivateModal && (
          <div className="modal-overlay" onClick={() => setShowDeactivateModal(false)}>
            <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '420px', borderRadius: '20px', textAlign: 'center', padding: '2rem 1.5rem' }}>
              <div style={{ width: '56px', height: '56px', borderRadius: '50%', backgroundColor: '#fee2e2', color: '#dc2626', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.25rem' }}>
                <AlertTriangle size={28} />
              </div>
              <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#991b1b', marginBottom: '0.5rem' }}>
                Delete / Deactivate Account?
              </h3>
              <p style={{ color: '#64748b', fontSize: '0.875rem', lineHeight: '1.5', marginBottom: '1.5rem' }}>
                Are you sure you want to deactivate your Vitlojas patient account? Your upcoming service bookings will be stopped, and you will be logged out.
              </p>

              <div style={{ display: 'flex', gap: '0.75rem' }}>
                <button
                  type="button"
                  onClick={() => setShowDeactivateModal(false)}
                  className="btn btn-outline"
                  style={{ flex: 1, borderRadius: '10px', fontWeight: 700 }}
                  disabled={deactivating}
                >
                  Keep Account
                </button>
                <button
                  type="button"
                  onClick={handleDeactivateAccount}
                  disabled={deactivating}
                  className="btn"
                  style={{ flex: 1, backgroundColor: '#dc2626', color: 'white', borderRadius: '10px', fontWeight: 800 }}
                >
                  {deactivating ? 'Deactivating...' : 'Confirm Delete'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Change Mobile Number Modal */}
        {showPhoneModal && (
          <div className="modal-overlay" onClick={resetPhoneModal}>
            <div
              className="modal-content"
              onClick={(e) => e.stopPropagation()}
              style={{ maxWidth: '440px', borderRadius: '20px', padding: '1.75rem' }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                  <div style={{ width: '38px', height: '38px', borderRadius: '10px', backgroundColor: '#e0f2fe', color: '#0284c7', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Smartphone size={20} />
                  </div>
                  <div>
                    <h3 style={{ fontSize: '1.1rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>
                      Change Mobile Number
                    </h3>
                    <p style={{ fontSize: '0.75rem', color: '#64748b', margin: 0 }}>
                      SMS OTP Verification
                    </p>
                  </div>
                </div>
                <button
                  onClick={resetPhoneModal}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}
                >
                  <X size={20} />
                </button>
              </div>

              {phoneError && (
                <div style={{ backgroundColor: '#fef2f2', border: '1px solid #fee2e2', color: '#dc2626', padding: '0.75rem', borderRadius: '10px', fontSize: '0.85rem', marginBottom: '1rem' }}>
                  {phoneError}
                </div>
              )}

              {phoneSuccess && (
                <div style={{ backgroundColor: '#f0fdf4', border: '1px solid #dcfce7', color: '#16a34a', padding: '0.75rem', borderRadius: '10px', fontSize: '0.85rem', marginBottom: '1rem' }}>
                  {phoneSuccess}
                </div>
              )}

              {phoneStep === 'phone' ? (
                <form onSubmit={handleSendPhoneOtp}>
                  <div style={{ marginBottom: '1.25rem' }}>
                    <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, color: '#334155', marginBottom: '0.4rem' }}>
                      New 10-Digit Mobile Number
                    </label>
                    <div style={{ display: 'flex', alignItems: 'center', border: '1.5px solid #cbd5e1', borderRadius: '12px', overflow: 'hidden' }}>
                      <span style={{ padding: '0.75rem 0.85rem', backgroundColor: '#f8fafc', color: '#64748b', fontWeight: 700, fontSize: '0.9rem', borderRight: '1px solid #cbd5e1' }}>
                        +91
                      </span>
                      <input
                        type="tel"
                        maxLength={10}
                        placeholder="Enter 10-digit number"
                        value={newPhone}
                        onChange={(e) => setNewPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                        style={{ flex: 1, border: 'none', padding: '0.75rem 1rem', fontSize: '0.95rem', fontWeight: 600, outline: 'none' }}
                        autoFocus
                      />
                    </div>
                    <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.4rem' }}>
                      We will send a 6-digit verification OTP to this mobile number via SMS.
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '0.75rem' }}>
                    <button
                      type="button"
                      onClick={resetPhoneModal}
                      className="btn btn-outline"
                      style={{ flex: 1, borderRadius: '12px', fontWeight: 700 }}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={sendingPhoneOtp || newPhone.length !== 10}
                      className="btn btn-primary"
                      style={{ flex: 1, borderRadius: '12px', fontWeight: 800 }}
                    >
                      {sendingPhoneOtp ? 'Sending OTP...' : 'Send OTP'}
                    </button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleVerifyPhoneOtp}>
                  <div style={{ marginBottom: '1.25rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                      <label style={{ fontSize: '0.85rem', fontWeight: 700, color: '#334155' }}>
                        Enter 6-Digit SMS OTP
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setPhoneStep('phone');
                          setPhoneOtp('');
                          setPhoneError('');
                        }}
                        style={{ background: 'none', border: 'none', color: '#0284c7', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer' }}
                      >
                        Change Number
                      </button>
                    </div>

                    <input
                      type="text"
                      maxLength={6}
                      placeholder="• • • • • •"
                      value={phoneOtp}
                      onChange={(e) => setPhoneOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      style={{
                        width: '100%',
                        textAlign: 'center',
                        fontSize: '1.5rem',
                        fontWeight: 800,
                        letterSpacing: '0.3em',
                        padding: '0.75rem',
                        border: '1.5px solid #cbd5e1',
                        borderRadius: '12px',
                        outline: 'none',
                      }}
                      autoFocus
                    />

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.5rem' }}>
                      <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                        Sent to +91 {newPhone}
                      </span>
                      {resendTimer > 0 ? (
                        <span style={{ fontSize: '0.75rem', color: '#94a3b8', fontWeight: 600 }}>
                          Resend in {resendTimer}s
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={handleSendPhoneOtp}
                          disabled={sendingPhoneOtp}
                          style={{ background: 'none', border: 'none', color: '#0284c7', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer' }}
                        >
                          Resend OTP
                        </button>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '0.75rem' }}>
                    <button
                      type="button"
                      onClick={() => setPhoneStep('phone')}
                      className="btn btn-outline"
                      style={{ flex: 1, borderRadius: '12px', fontWeight: 700 }}
                    >
                      Back
                    </button>
                    <button
                      type="submit"
                      disabled={verifyingPhoneOtp || phoneOtp.length < 4}
                      className="btn btn-primary"
                      style={{ flex: 1, borderRadius: '12px', fontWeight: 800 }}
                    >
                      {verifyingPhoneOtp ? 'Verifying...' : 'Verify & Update'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}

        {/* Active Sessions & Security Modal */}
        {showSessionsModal && (
          <div className="modal-overlay" onClick={() => setShowSessionsModal(false)}>
            <div
              className="modal-content"
              onClick={(e) => e.stopPropagation()}
              style={{ maxWidth: '460px', borderRadius: '20px', padding: '1.75rem' }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                  <div style={{ width: '38px', height: '38px', borderRadius: '10px', backgroundColor: '#f1f5f9', color: '#475569', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Laptop size={20} />
                  </div>
                  <div>
                    <h3 style={{ fontSize: '1.1rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>
                      Active Sessions & Devices
                    </h3>
                    <p style={{ fontSize: '0.75rem', color: '#64748b', margin: 0 }}>
                      Manage session tokens & connected devices
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowSessionsModal(false)}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}
                >
                  <X size={20} />
                </button>
              </div>

              {loadingSessions ? (
                <div style={{ textAlign: 'center', padding: '2rem', color: '#64748b' }}>
                  Loading active sessions...
                </div>
              ) : (
                <div>
                  <div style={{ backgroundColor: '#f8fafc', borderRadius: '14px', border: '1px solid #e2e8f0', padding: '1rem', marginBottom: '1.25rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                      <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#0f172a' }}>
                        {sessionData?.currentSession?.deviceType || 'Current Browser'}
                      </span>
                      <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#16a34a', backgroundColor: '#dcfce7', padding: '0.2rem 0.5rem', borderRadius: '6px' }}>
                        Active Now
                      </span>
                    </div>
                    <div style={{ fontSize: '0.75rem', color: '#64748b', lineHeight: 1.4 }}>
                      IP Address: {sessionData?.currentSession?.ip || '127.0.0.1'}
                    </div>
                    <div style={{ fontSize: '0.7rem', color: '#94a3b8', marginTop: '0.25rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {sessionData?.currentSession?.client || navigator.userAgent}
                    </div>
                  </div>

                  {sessionData?.lastLogoutAllAt && (
                    <div style={{ fontSize: '0.75rem', color: '#64748b', marginBottom: '1rem', padding: '0.5rem 0.75rem', backgroundColor: '#f1f5f9', borderRadius: '8px' }}>
                      Last logout from all devices: {new Date(sessionData.lastLogoutAllAt).toLocaleString('en-IN')}
                    </div>
                  )}

                  <div style={{ padding: '0.75rem', backgroundColor: '#fef2f2', border: '1px solid #fee2e2', borderRadius: '12px', marginBottom: '1.25rem' }}>
                    <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#991b1b', marginBottom: '0.25rem' }}>
                      Logout from all devices?
                    </div>
                    <div style={{ fontSize: '0.75rem', color: '#7f1d1d', lineHeight: 1.4 }}>
                      This will revoke active tokens on all phones, tablets, and computers. You will need to log in again using your registered mobile number and OTP.
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '0.75rem' }}>
                    <button
                      type="button"
                      onClick={() => setShowSessionsModal(false)}
                      className="btn btn-outline"
                      style={{ flex: 1, borderRadius: '12px', fontWeight: 700 }}
                      disabled={loggingOutAll}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleLogoutAllDevices}
                      disabled={loggingOutAll}
                      className="btn"
                      style={{
                        flex: 1,
                        backgroundColor: '#dc2626',
                        color: 'white',
                        borderRadius: '12px',
                        fontWeight: 800,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '0.4rem',
                      }}
                    >
                      <LogOut size={16} />
                      {loggingOutAll ? 'Logging Out...' : 'Logout All Devices'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
export default CustomerSettingsPage;
