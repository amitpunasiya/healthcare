import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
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
  X
} from 'lucide-react';

export const ProviderSettingsPage: React.FC = () => {
  const { user, logout, updateUser } = useAuth();
  const navigate = useNavigate();

  const [emailNotif, setEmailNotif] = useState(user?.preferences?.notifications?.email ?? true);
  const [smsNotif, setSmsNotif] = useState(user?.preferences?.notifications?.sms ?? true);
  const [pushNotif, setPushNotif] = useState(user?.preferences?.notifications?.push ?? true);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefSuccess, setPrefSuccess] = useState(false);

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
    fetchPrefs();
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

          <Link
            to="/change-password"
            style={{
              padding: '0.85rem 0.5rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              textDecoration: 'none',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <Lock size={18} color="#64748b" />
              <div>
                <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0f172a' }}>Change Password</div>
                <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Update account password securely</div>
              </div>
            </div>
            <ChevronRight size={16} color="#94a3b8" />
          </Link>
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
    </div>
  );
};
