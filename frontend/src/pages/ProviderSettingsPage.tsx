import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { enableWebPushNotifications, unregisterWebPushToken } from '../services/webPushService';
import {
  User,
  GraduationCap,
  FileText,
  Bell,
  Lock,
  Headphones,
  ShieldCheck,
  AlertTriangle,
  LogOut,
  ChevronRight,
  Smartphone,
  Mail,
  MessageSquare,
  ShieldAlert,
  CheckCircle2,
  X,
  Laptop,
} from 'lucide-react';

export const ProviderSettingsPage: React.FC = () => {
  const { user, logout, updateUser } = useAuth();
  const navigate = useNavigate();

  const [emailNotif, setEmailNotif] = useState(user?.preferences?.notifications?.email ?? true);
  const [smsNotif, setSmsNotif] = useState(user?.preferences?.notifications?.sms ?? true);
  const [pushNotif, setPushNotif] = useState(user?.preferences?.notifications?.push ?? true);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefSuccess, setPrefSuccess] = useState(false);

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

  // Registration Progress State
  const [regBreakdown, setRegBreakdown] = useState<any>(null);
  const [loadingReg, setLoadingReg] = useState(true);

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

  // Fetch current notification preferences from backend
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
      } finally {
        setLoadingReg(false);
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
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/auth/login');
  };

  return (
    <div className="container" style={{ maxWidth: '820px', margin: '0 auto', padding: '1.5rem 1rem 5rem' }}>
      {/* Top Header */}
      <div style={{ marginBottom: '1.5rem' }}>
        <span style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: 600 }}>Vitlojas Partner Portal • Account</span>
        <h1 style={{ fontSize: '1.65rem', fontWeight: 900, color: '#0f172a', margin: '0.2rem 0 0', letterSpacing: '-0.02em' }}>
          Provider Settings
        </h1>
      </div>

      {/* Profile Overview Card */}
      <div
        className="card"
        style={{
          padding: '1.25rem 1.5rem',
          borderRadius: '16px',
          border: '1px solid #e2e8f0',
          backgroundColor: '#ffffff',
          marginBottom: '1.5rem',
          display: 'flex',
          alignItems: 'center',
          gap: '1rem',
        }}
      >
        <div
          style={{
            width: '54px',
            height: '54px',
            borderRadius: '50%',
            backgroundColor: '#e0f2fe',
            color: '#0284c7',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '1.4rem',
            fontWeight: 900,
            overflow: 'hidden',
            border: '2px solid #ffffff',
            boxShadow: '0 3px 8px rgba(0,0,0,0.06)',
            flexShrink: 0,
          }}
        >
          {user?.photo || user?.profile?.photo ? (
            <img src={user.photo || user.profile.photo} alt="Profile" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          ) : (
            <span>{(user?.fullName || 'P')[0].toUpperCase()}</span>
          )}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <span style={{ fontSize: '1.1rem', fontWeight: 800, color: '#0f172a' }}>
              {user?.fullName || 'Healthcare Specialist'}
            </span>
            <CheckCircle2 size={16} color="#16a34a" />
          </div>
          <div style={{ fontSize: '0.8rem', color: '#0284c7', fontWeight: 700, marginTop: '2px' }}>
            Vitlojas Partner Specialist • {user?.verificationStatus || 'VERIFIED'}
          </div>
          <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '1px' }}>
            {user?.phone || user?.email}
          </div>
        </div>
      </div>

      {/* COMPLETE YOUR REGISTRATION SECTION */}
      {regBreakdown && (
        <div
          className="card"
          style={{
            padding: '1.25rem 1.5rem',
            borderRadius: '16px',
            border: regBreakdown.progressPercentage === 100 ? '1px solid #bbf7d0' : '1px solid #fed7aa',
            backgroundColor: regBreakdown.progressPercentage === 100 ? '#f0fdf4' : '#fffaf5',
            marginBottom: '1.5rem',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <ShieldCheck size={20} color={regBreakdown.progressPercentage === 100 ? '#16a34a' : '#ea580c'} />
                <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: '#0f172a' }}>
                  Complete Your Registration
                </h3>
              </div>
              <span style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '2px', display: 'block' }}>
                Status:{' '}
                <strong
                  style={{
                    color:
                      regBreakdown.status === 'VERIFIED'
                        ? '#16a34a'
                        : regBreakdown.status === 'ACTION_REQUIRED'
                        ? '#dc2626'
                        : '#ea580c',
                  }}
                >
                  {regBreakdown.status}
                </strong>
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <span
                style={{
                  fontSize: '1.15rem',
                  fontWeight: 900,
                  color: regBreakdown.progressPercentage >= 80 ? '#16a34a' : '#ea580c',
                }}
              >
                {regBreakdown.progressPercentage}%
              </span>
              <Link
                to={`/provider/complete-registration?step=${regBreakdown.firstIncompleteStep || 1}`}
                className="btn btn-primary btn-sm"
                style={{
                  fontWeight: 800,
                  borderRadius: '10px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                }}
              >
                <span>Continue Registration</span>
                <ChevronRight size={14} />
              </Link>
            </div>
          </div>

          {/* Progress Bar */}
          <div
            style={{
              height: '8px',
              backgroundColor: '#e2e8f0',
              borderRadius: '999px',
              overflow: 'hidden',
              marginBottom: '0.75rem',
            }}
          >
            <div
              style={{
                height: '100%',
                width: `${regBreakdown.progressPercentage}%`,
                backgroundColor: regBreakdown.progressPercentage >= 80 ? '#16a34a' : '#ea580c',
                transition: 'width 0.3s ease',
              }}
            />
          </div>

          {/* Completed and Remaining Steps */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', fontSize: '0.75rem' }}>
            {['PERSONAL', 'PROFESSIONAL', 'DOCUMENTS', 'BANK', 'SUBMISSION'].map((stepKey) => {
              const isDone = regBreakdown.completedSections?.includes(stepKey);
              return (
                <span
                  key={stepKey}
                  style={{
                    padding: '3px 8px',
                    borderRadius: '6px',
                    fontWeight: 700,
                    backgroundColor: isDone ? '#dcfce7' : '#ffffff',
                    color: isDone ? '#166534' : '#94a3b8',
                    border: `1px solid ${isDone ? '#bbf7d0' : '#e2e8f0'}`,
                  }}
                >
                  {isDone ? '✓ ' : '○ '}
                  {stepKey}
                </span>
              );
            })}
          </div>

          {regBreakdown.missingRequirements?.length > 0 && (
            <div style={{ marginTop: '0.6rem', fontSize: '0.78rem', color: '#c2410c' }}>
              <strong>Pending:</strong> {regBreakdown.missingRequirements.slice(0, 3).join(', ')}
              {regBreakdown.missingRequirements.length > 3 ? ` +${regBreakdown.missingRequirements.length - 3} more` : ''}
            </div>
          )}
        </div>
      )}

      {/* SECTION 1: GENERAL */}
      <div className="card" style={{ padding: '1.25rem', borderRadius: '16px', border: '1px solid #e2e8f0', backgroundColor: '#ffffff', marginBottom: '1.25rem' }}>
        <h3 style={{ fontSize: '0.95rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '0.75rem' }}>
          General & Professional Profile
        </h3>

        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <Link
            to="/provider/profile"
            style={{
              padding: '0.85rem 0.5rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              textDecoration: 'none',
              borderBottom: '1px solid #f1f5f9',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <User size={18} color="#0284c7" />
              <div>
                <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0f172a' }}>My Profile Details</div>
                <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Full name, contact, clinic address, and session charges</div>
              </div>
            </div>
            <ChevronRight size={16} color="#94a3b8" />
          </Link>

          <Link
            to="/provider/profile"
            style={{
              padding: '0.85rem 0.5rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              textDecoration: 'none',
              borderBottom: '1px solid #f1f5f9',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <GraduationCap size={18} color="#0d9488" />
              <div>
                <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0f172a' }}>Professional Information</div>
                <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Category qualifications, degrees, and college credentials</div>
              </div>
            </div>
            <ChevronRight size={16} color="#94a3b8" />
          </Link>

          <Link
            to="/provider/profile"
            style={{
              padding: '0.85rem 0.5rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              textDecoration: 'none',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <FileText size={18} color="#8b5cf6" />
              <div>
                <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0f172a' }}>Documents & Verification</div>
                <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Upload or re-upload degree certificates and identity documents</div>
              </div>
            </div>
            <ChevronRight size={16} color="#94a3b8" />
          </Link>
        </div>
      </div>

      {/* SECTION 2: NOTIFICATION PREFERENCES */}
      <div className="card" style={{ padding: '1.25rem', borderRadius: '16px', border: '1px solid #e2e8f0', backgroundColor: '#ffffff', marginBottom: '1.25rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
          <h3 style={{ fontSize: '0.95rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em', margin: 0 }}>
            Notification Preferences
          </h3>
          {prefSuccess && (
            <span style={{ fontSize: '0.72rem', color: '#15803d', fontWeight: 700 }}>
              ✓ Preferences Saved
            </span>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {/* Push Notifications */}
          <div style={{ padding: '0.85rem 0.5rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid #f1f5f9' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <Smartphone size={18} color="#0284c7" />
              <div>
                <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0f172a' }}>Push Notifications</div>
                <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Immediate alert chimes for new booking requests</div>
              </div>
            </div>
            <input
              type="checkbox"
              checked={pushNotif}
              disabled={savingPrefs}
              onChange={() => handleTogglePreference('push')}
              style={{ width: '18px', height: '18px', cursor: 'pointer', accentColor: '#0284c7' }}
            />
          </div>

          {/* Email Notifications */}
          <div style={{ padding: '0.85rem 0.5rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid #f1f5f9' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <Mail size={18} color="#0d9488" />
              <div>
                <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0f172a' }}>Email Notifications</div>
                <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Weekly financial earnings summaries and statements</div>
              </div>
            </div>
            <input
              type="checkbox"
              checked={emailNotif}
              disabled={savingPrefs}
              onChange={() => handleTogglePreference('email')}
              style={{ width: '18px', height: '18px', cursor: 'pointer', accentColor: '#0284c7' }}
            />
          </div>

          {/* SMS Notifications */}
          <div style={{ padding: '0.85rem 0.5rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <MessageSquare size={18} color="#8b5cf6" />
              <div>
                <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0f172a' }}>SMS Notifications</div>
                <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Doorstep OTP delivery alerts & urgent safety updates</div>
              </div>
            </div>
            <input
              type="checkbox"
              checked={smsNotif}
              disabled={savingPrefs}
              onChange={() => handleTogglePreference('sms')}
              style={{ width: '18px', height: '18px', cursor: 'pointer', accentColor: '#0284c7' }}
            />
          </div>
        </div>
      </div>

      {/* SECTION 3: SUPPORT AND SECURITY */}
      <div className="card" style={{ padding: '1.25rem', borderRadius: '16px', border: '1px solid #e2e8f0', backgroundColor: '#ffffff', marginBottom: '1.25rem' }}>
        <h3 style={{ fontSize: '0.95rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '0.75rem' }}>
          Support and Security
        </h3>

        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <Link
            to="/provider/help-support"
            style={{
              padding: '0.85rem 0.5rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              textDecoration: 'none',
              borderBottom: '1px solid #f1f5f9',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <Headphones size={18} color="#3b82f6" />
              <div>
                <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0f172a' }}>Help Center & Chatbot</div>
                <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Partner FAQs, operations guidance, and phone support</div>
              </div>
            </div>
            <ChevronRight size={16} color="#94a3b8" />
          </Link>

          <Link
            to="/provider/safety"
            style={{
              padding: '0.85rem 0.5rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              textDecoration: 'none',
              borderBottom: '1px solid #f1f5f9',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <ShieldCheck size={18} color="#16a34a" />
              <div>
                <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0f172a' }}>Safety Protocols</div>
                <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Doorstep OTP verification & safety guidelines</div>
              </div>
            </div>
            <ChevronRight size={16} color="#94a3b8" />
          </Link>

          <Link
            to="/provider/complaints"
            style={{
              padding: '0.85rem 0.5rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              textDecoration: 'none',
              borderBottom: '1px solid #f1f5f9',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <AlertTriangle size={18} color="#f59e0b" />
              <div>
                <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0f172a' }}>Complaints & Disputes</div>
                <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Report customer non-payment or inappropriate conduct</div>
              </div>
            </div>
            <ChevronRight size={16} color="#94a3b8" />
          </Link>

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
              padding: '0.85rem 0.5rem',
              cursor: 'pointer',
              borderBottom: '1px solid #f1f5f9',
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
            <ChevronRight size={16} color="#94a3b8" />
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
              padding: '0.85rem 0.5rem',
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
            <ChevronRight size={16} color="#94a3b8" />
          </button>
        </div>
      </div>

      {/* SECTION 4: ACCOUNT ACTIONS */}
      <div className="card" style={{ padding: '1.25rem', borderRadius: '16px', border: '1px solid #e2e8f0', backgroundColor: '#ffffff' }}>
        <h3 style={{ fontSize: '0.95rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '0.75rem' }}>
          Account Actions
        </h3>

        <button
          onClick={handleLogout}
          style={{
            width: '100%',
            padding: '0.85rem 0.5rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            textAlign: 'left',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <LogOut size={18} color="#dc2626" />
            <div>
              <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#dc2626' }}>Logout of Partner Account</div>
              <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Securely log out of this browser session</div>
            </div>
          </div>
          <ChevronRight size={16} color="#fca5a5" />
        </button>
      </div>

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
                    This will invalidate active partner sessions across all browsers and apps. You will need to log in again using your registered mobile number and OTP.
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
  );
};
