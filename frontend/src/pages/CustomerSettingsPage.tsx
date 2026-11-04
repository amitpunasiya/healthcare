import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../api/client';
import {
  ArrowLeft,
  User as UserIcon,
  ChevronRight,
  Bell,
  Lock,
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
            {/* Change Password */}
            <Link
              to="/auth/change-password"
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
                <Lock size={18} color="#64748b" />
                <span style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0f172a' }}>Change Password</span>
              </div>
              <ChevronRight size={18} color="#94a3b8" />
            </Link>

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
      </div>
    </div>
  );
};
export default CustomerSettingsPage;
