import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { VitlojasLogo } from '../components/VitlojasLogo';
import { Trash2, AlertTriangle, CheckCircle2, ShieldCheck, ArrowLeft, Send, Lock } from 'lucide-react';
import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1';

export const DeleteAccountPage: React.FC = () => {
  const [step, setStep] = useState<'REQUEST' | 'VERIFY' | 'SUCCESS'>('REQUEST');
  const [identifier, setIdentifier] = useState('');
  const [otp, setOtp] = useState('');
  const [reason, setReason] = useState('No longer need service');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [maskedTarget, setMaskedTarget] = useState('');
  const [referenceId, setReferenceId] = useState('');

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!identifier.trim()) {
      setErrorMsg('Please enter your registered 10-digit mobile number or email.');
      return;
    }

    setLoading(true);
    try {
      const res = await axios.post(`${API_BASE_URL}/auth/public-deletion-request`, {
        identifier: identifier.trim(),
      });

      if (res.data.success) {
        setMaskedTarget(res.data.target || identifier);
        setStep('VERIFY');
      } else {
        setErrorMsg(res.data.message || 'Unable to process deletion request.');
      }
    } catch (err: any) {
      setErrorMsg(err.response?.data?.message || 'Server error. Please verify your connection.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmDeletion = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!otp.trim()) {
      setErrorMsg('Please enter the 6-digit verification code.');
      return;
    }

    setLoading(true);
    try {
      const res = await axios.post(`${API_BASE_URL}/auth/public-deletion-confirm`, {
        identifier: identifier.trim(),
        otp: otp.trim(),
        reason,
      });

      if (res.data.success) {
        setReferenceId(res.data.referenceId || `VTL-DEL-${Date.now().toString(36).toUpperCase()}`);
        setStep('SUCCESS');
      } else {
        setErrorMsg(res.data.message || 'Verification failed.');
      }
    } catch (err: any) {
      setErrorMsg(err.response?.data?.message || 'Deletion failed. Check verification code and try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#0b0f17', color: '#e2e8f0', fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif' }}>
      {/* Header */}
      <header style={{ borderBottom: '1px solid #1e293b', backgroundColor: 'rgba(15, 23, 42, 0.9)', backdropFilter: 'blur(12px)', position: 'sticky', top: 0, zIndex: 50 }}>
        <div style={{ maxWidth: '1000px', margin: '0 auto', padding: '1rem 1.5rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Link to="/" style={{ textDecoration: 'none' }}>
            <VitlojasLogo size="sm" variant="full" theme="dark" />
          </Link>
          <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
            <Link to="/privacy" style={{ color: '#94a3b8', fontSize: '0.85rem', fontWeight: 600, textDecoration: 'none' }}>
              Privacy Policy
            </Link>
            <Link to="/" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#EFF76E', fontSize: '0.85rem', fontWeight: 700, textDecoration: 'none' }}>
              <ArrowLeft size={16} /> Return to Vitlojas
            </Link>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main style={{ maxWidth: '640px', margin: '0 auto', padding: '3rem 1.5rem 5rem' }}>
        <div style={{ textAlign: 'center', marginBottom: '2.5rem' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '56px', height: '56px', borderRadius: '16px', backgroundColor: 'rgba(239, 68, 68, 0.15)', border: '1px solid #ef4444', color: '#ef4444', marginBottom: '1.25rem' }}>
            <Trash2 size={28} />
          </div>
          <h1 style={{ color: '#ffffff', fontSize: '2rem', fontWeight: 900, margin: '0 0 0.5rem', letterSpacing: '-0.02em' }}>
            Delete Your Vitlojas Account
          </h1>
          <p style={{ color: '#94a3b8', fontSize: '0.9rem', margin: 0, lineHeight: 1.5 }}>
            Public Account & Personal Data Deletion Request Portal (Google Play & Privacy Regulation Compliant)
          </p>
        </div>

        {/* Informational Disclosure Card */}
        <div style={{ backgroundColor: 'rgba(30, 41, 59, 0.6)', border: '1px solid #334155', borderRadius: '12px', padding: '1.25rem', marginBottom: '2rem' }}>
          <h3 style={{ margin: '0 0 0.75rem', fontSize: '0.95rem', fontWeight: 800, color: '#EFF76E', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <ShieldCheck size={18} /> What happens when you delete your account:
          </h3>
          <ul style={{ margin: 0, paddingLeft: '1.25rem', fontSize: '0.85rem', lineHeight: 1.6, color: '#cbd5e1' }}>
            <li><strong>Permanently Purged Immediately:</strong> Your full name, phone number, email address, saved home visit addresses, emergency contacts, profile photo, live location history, and Firebase notification tokens.</li>
            <li><strong>Practitioner Records:</strong> Professional certificates, government IDs, and selfie verification documents are unlinked and permanently deleted.</li>
            <li><strong>Statutory Financial Ledger Retention:</strong> Past booking invoices, payment transaction IDs, and settlement records are retained in an anonymized state for up to 8 years strictly for statutory tax and financial audit obligations under Section 44AA of the Indian Income Tax Act and GST regulations.</li>
            <li><strong>Active Bookings:</strong> Accounts with an active, ongoing booking cannot be deleted until the appointment is completed or cancelled.</li>
          </ul>
        </div>

        {/* Error Alert */}
        {errorMsg && (
          <div style={{ backgroundColor: 'rgba(239, 68, 68, 0.15)', border: '1px solid #ef4444', color: '#f87171', padding: '0.85rem 1rem', borderRadius: '8px', marginBottom: '1.5rem', fontSize: '0.875rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <AlertTriangle size={18} style={{ flexShrink: 0 }} />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Step 1: Request Deletion OTP */}
        {step === 'REQUEST' && (
          <form onSubmit={handleRequestOtp} style={{ backgroundColor: '#1e293b', border: '1px solid #334155', borderRadius: '14px', padding: '2rem' }}>
            <div style={{ marginBottom: '1.5rem' }}>
              <label style={{ display: 'block', color: '#cbd5e1', fontSize: '0.875rem', fontWeight: 700, marginBottom: '0.5rem' }}>
                Registered Mobile Number or Email
              </label>
              <input
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="e.g. 9876543210 or yourname@gmail.com"
                style={{ width: '100%', padding: '0.75rem 1rem', backgroundColor: '#0f172a', border: '1px solid #334155', borderRadius: '8px', color: '#ffffff', fontSize: '0.95rem', boxSizing: 'border-box' }}
              />
              <span style={{ display: 'block', fontSize: '0.75rem', color: '#94a3b8', marginTop: '0.35rem' }}>
                Enter the mobile number or Gmail ID you used to register on Vitlojas.
              </span>
            </div>

            <div style={{ marginBottom: '1.5rem' }}>
              <label style={{ display: 'block', color: '#cbd5e1', fontSize: '0.875rem', fontWeight: 700, marginBottom: '0.5rem' }}>
                Reason for Leaving (Optional)
              </label>
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                style={{ width: '100%', padding: '0.75rem 1rem', backgroundColor: '#0f172a', border: '1px solid #334155', borderRadius: '8px', color: '#ffffff', fontSize: '0.9rem', boxSizing: 'border-box' }}
              >
                <option value="No longer need service">No longer need healthcare service</option>
                <option value="Moving to another city">Moving to another city / state</option>
                <option value="Privacy concerns">Privacy concerns</option>
                <option value="Created duplicate account">Created duplicate account</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <button
              type="submit"
              disabled={loading}
              style={{ width: '100%', padding: '0.85rem', backgroundColor: '#ef4444', color: '#ffffff', border: 'none', borderRadius: '8px', fontWeight: 800, fontSize: '0.95rem', cursor: loading ? 'not-allowed' : 'pointer', opacity: loading ? 0.7 : 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}
            >
              {loading ? 'Sending Code...' : <><Send size={16} /> Send Deletion Verification Code</>}
            </button>
          </form>
        )}

        {/* Step 2: Confirm OTP */}
        {step === 'VERIFY' && (
          <form onSubmit={handleConfirmDeletion} style={{ backgroundColor: '#1e293b', border: '1px solid #334155', borderRadius: '14px', padding: '2rem' }}>
            <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
              <Lock size={32} color="#EFF76E" style={{ marginBottom: '0.5rem' }} />
              <h3 style={{ margin: '0 0 0.5rem', color: '#ffffff', fontSize: '1.15rem', fontWeight: 800 }}>
                Enter 6-Digit Verification Code
              </h3>
              <p style={{ margin: 0, fontSize: '0.85rem', color: '#94a3b8' }}>
                We sent a 6-digit confirmation code to <strong>{maskedTarget}</strong>.
              </p>
            </div>

            <div style={{ marginBottom: '1.75rem' }}>
              <input
                type="text"
                required
                maxLength={6}
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                placeholder="123456"
                style={{ width: '100%', padding: '0.85rem', textAlign: 'center', letterSpacing: '0.4em', fontSize: '1.5rem', fontWeight: 900, backgroundColor: '#0f172a', border: '2px solid #ef4444', borderRadius: '8px', color: '#ffffff', boxSizing: 'border-box' }}
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              style={{ width: '100%', padding: '0.85rem', backgroundColor: '#ef4444', color: '#ffffff', border: 'none', borderRadius: '8px', fontWeight: 900, fontSize: '0.95rem', cursor: loading ? 'not-allowed' : 'pointer', opacity: loading ? 0.7 : 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', marginBottom: '1rem' }}
            >
              {loading ? 'Permanently Deleting...' : <><Trash2 size={16} /> Permanently Delete My Account & Data</>}
            </button>

            <button
              type="button"
              onClick={() => { setStep('REQUEST'); setOtp(''); }}
              style={{ width: '100%', padding: '0.65rem', backgroundColor: 'transparent', color: '#94a3b8', border: '1px solid #334155', borderRadius: '8px', fontWeight: 600, fontSize: '0.85rem', cursor: 'pointer' }}
            >
              Back / Use different number
            </button>
          </form>
        )}

        {/* Step 3: Deletion Success Confirmation */}
        {step === 'SUCCESS' && (
          <div style={{ backgroundColor: '#1e293b', border: '1px solid #10b981', borderRadius: '14px', padding: '2.5rem', textAlign: 'center' }}>
            <CheckCircle2 size={48} color="#10b981" style={{ marginBottom: '1rem' }} />
            <h2 style={{ color: '#ffffff', fontSize: '1.5rem', fontWeight: 800, margin: '0 0 0.5rem' }}>
              Account Successfully Deleted
            </h2>
            <p style={{ color: '#cbd5e1', fontSize: '0.9rem', lineHeight: 1.6, margin: '0 0 1.5rem' }}>
              Your Vitlojas account, personal details, contact information, profile photos, and notification tokens have been permanently removed from our active systems.
            </p>

            <div style={{ backgroundColor: '#0f172a', border: '1px solid #334155', borderRadius: '8px', padding: '1rem', marginBottom: '1.5rem' }}>
              <span style={{ display: 'block', fontSize: '0.75rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Deletion Reference ID
              </span>
              <strong style={{ fontSize: '1.15rem', color: '#EFF76E', letterSpacing: '0.05em' }}>
                {referenceId}
              </strong>
            </div>

            <Link
              to="/"
              style={{ display: 'inline-block', padding: '0.75rem 1.75rem', backgroundColor: '#EFF76E', color: '#0b0f17', borderRadius: '8px', fontWeight: 800, fontSize: '0.9rem', textDecoration: 'none' }}
            >
              Return to Homepage
            </Link>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer style={{ borderTop: '1px solid #1e293b', padding: '2rem 1.5rem', textAlign: 'center', color: '#64748b', fontSize: '0.85rem' }}>
        <p style={{ margin: '0 0 0.5rem' }}>© 2026 Vitlojas Healthcare Marketplace. All rights reserved.</p>
        <p style={{ margin: 0 }}>Google Play Account Deletion URL: vitlojas.com/delete-account</p>
      </footer>
    </div>
  );
};

