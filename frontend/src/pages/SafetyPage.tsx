import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import {
  ShieldCheck,
  Lock,
  Key,
  AlertTriangle,
  Phone,
  UserCheck,
  CheckCircle2,
  FileText,
  Heart,
  ArrowRight,
  Send,
  Eye,
  BadgeCheck,
} from 'lucide-react';

export const SafetyPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [supportPhone, setSupportPhone] = useState('+918120966578');
  const [showReportModal, setShowReportModal] = useState(false);
  const [safetyDescription, setSafetyDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [reportSuccess, setReportSuccess] = useState(false);
  const [complaintRef, setComplaintRef] = useState('');

  useEffect(() => {
    const fetchConfig = async () => {
      try {
        const res = await api.get('/support/config');
        if (res.data?.success && res.data.config?.supportPhoneNumber) {
          setSupportPhone(res.data.config.supportPhoneNumber);
        }
      } catch {
        // use default
      }
    };
    fetchConfig();
  }, []);

  const handleReportSafety = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!safetyDescription.trim()) return;

    setSubmitting(true);
    try {
      const res = await api.post('/support/complaints', {
        category: 'SAFETY_CONCERN',
        subject: 'Urgent Safety Report from Safety Page',
        description: safetyDescription.trim(),
        priority: 'CRITICAL',
      });
      if (res.data?.success) {
        setComplaintRef(res.data.complaint?.complaintNumber || 'Report Logged');
        setReportSuccess(true);
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Could not submit safety report. Please call support.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="container" style={{ padding: '2.5rem 1.25rem', maxWidth: '820px' }}>
      {/* Top Header */}
      <div style={{ textAlign: 'center', marginBottom: '2.5rem' }}>
        <div style={{ width: '56px', height: '56px', borderRadius: '50%', backgroundColor: '#e0f2fe', color: '#0284c7', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1rem', boxShadow: '0 4px 12px rgba(2,132,199,0.2)' }}>
          <ShieldCheck size={32} />
        </div>
        <h1 style={{ fontSize: '2rem', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>
          Patient Trust & Safety
        </h1>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.95rem', maxWidth: '540px', margin: '0.5rem auto 0', lineHeight: 1.5 }}>
          Your security and clinical well-being are our highest priorities. Learn about our verification standards and doorstep safety protocols.
        </p>
      </div>

      {/* Emergency Notice */}
      <div
        style={{
          backgroundColor: '#fef2f2',
          border: '1px solid #fecaca',
          borderRadius: '16px',
          padding: '1.25rem 1.5rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '1rem',
          marginBottom: '2rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
          <div style={{ width: '42px', height: '42px', borderRadius: '50%', backgroundColor: '#fee2e2', color: '#dc2626', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <AlertTriangle size={22} />
          </div>
          <div>
            <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#991b1b' }}>
              Immediate Medical or Physical Emergency?
            </div>
            <div style={{ fontSize: '0.8rem', color: '#b91c1c', marginTop: '0.15rem' }}>
              Vitlojas is not a replacement for national emergency responders. If you are in immediate danger, dial 112 immediately.
            </div>
          </div>
        </div>

        <a
          href="tel:112"
          className="btn"
          style={{ backgroundColor: '#dc2626', color: 'white', fontWeight: 800, padding: '0.55rem 1.15rem', borderRadius: '10px' }}
        >
          🚨 Call 112
        </a>
      </div>

      {/* Core Safety Pillars */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1.25rem', marginBottom: '2.5rem' }}>
        {/* Pillar 1: Verified Professionals */}
        <div className="card" style={{ padding: '1.5rem', borderRadius: '18px', border: '1px solid var(--border)' }}>
          <div style={{ width: '42px', height: '42px', borderRadius: '12px', backgroundColor: '#e0f2fe', color: '#0284c7', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '1rem' }}>
            <BadgeCheck size={24} />
          </div>
          <h3 style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-main)', marginBottom: '0.4rem' }}>
            Rigorous Verification
          </h3>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', lineHeight: 1.5, margin: 0 }}>
            Every specialist submits government ID (Aadhaar & PAN), academic degree certifications, and live photo audit before they can receive booking requests.
          </p>
        </div>

        {/* Pillar 2: Start OTP Security */}
        <div className="card" style={{ padding: '1.5rem', borderRadius: '18px', border: '1px solid var(--border)' }}>
          <div style={{ width: '42px', height: '42px', borderRadius: '12px', backgroundColor: '#eff6ff', color: '#2563eb', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '1rem' }}>
            <Key size={24} />
          </div>
          <h3 style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-main)', marginBottom: '0.4rem' }}>
            Doorstep Start OTP
          </h3>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', lineHeight: 1.5, margin: 0 }}>
            Specialists cannot start a home session without your 4-digit Start OTP. Share this code only after verifying the specialist in person at your door.
          </p>
        </div>

        {/* Pillar 3: Post-Service Payment */}
        <div className="card" style={{ padding: '1.5rem', borderRadius: '18px', border: '1px solid var(--border)' }}>
          <div style={{ width: '42px', height: '42px', borderRadius: '12px', backgroundColor: '#f0fdf4', color: '#16a34a', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '1rem' }}>
            <Lock size={24} />
          </div>
          <h3 style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-main)', marginBottom: '0.4rem' }}>
            No Upfront Cash Risk
          </h3>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', lineHeight: 1.5, margin: 0 }}>
            Home visits require zero advance payments. You pay online or via cash only after the treatment session has been completed to your satisfaction.
          </p>
        </div>
      </div>

      {/* Safety Protocol Guide */}
      <div className="card" style={{ padding: '1.75rem', borderRadius: '18px', border: '1px solid var(--border)', marginBottom: '2rem' }}>
        <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-main)', marginBottom: '1.25rem' }}>
          4-Step Doorstep Safety Checklist
        </h3>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {[
            {
              step: '1',
              title: 'Check Specialist Badge & Photo',
              desc: 'Confirm the specialist photo, name, and Vitlojas ID on your Current Bookings page matches the person at your door.',
            },
            {
              step: '2',
              title: 'Keep Treatment Area Comfortable & Visible',
              desc: 'For home physiotherapy or elder care, choose a well-lit living room or designated family room with a companion present.',
            },
            {
              step: '3',
              title: 'Share the 4-Digit OTP Only in Person',
              desc: 'Never share your session OTP over WhatsApp or phone calls prior to the specialist arriving inside.',
            },
            {
              step: '4',
              title: 'Report Any Misconduct Immediately',
              desc: 'If a specialist requests unrecorded cash fees or behaves inappropriately, decline and report immediately via our 24/7 hotline.',
            },
          ].map((item) => (
            <div key={item.step} style={{ display: 'flex', gap: '1rem', alignItems: 'flex-start' }}>
              <div style={{ width: '32px', height: '32px', borderRadius: '50%', backgroundColor: '#0284c7', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: '0.85rem', flexShrink: 0 }}>
                {item.step}
              </div>
              <div>
                <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#0f172a' }}>
                  {item.title}
                </div>
                <p style={{ fontSize: '0.85rem', color: '#64748b', margin: '0.2rem 0 0', lineHeight: 1.45 }}>
                  {item.desc}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Report Suspicious Activity CTA Banner */}
      <div
        style={{
          backgroundColor: '#0f172a',
          color: 'white',
          borderRadius: '18px',
          padding: '1.75rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1.25rem',
        }}
      >
        <div>
          <div style={{ fontSize: '1.2rem', fontWeight: 800 }}>
            Notice Something Suspicious?
          </div>
          <p style={{ color: '#94a3b8', fontSize: '0.875rem', margin: '0.35rem 0 0', maxWidth: '460px' }}>
            Report provider misconduct, safety violations, or suspicious activity. Our operations trust supervisor investigates all reports promptly.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
          <button
            onClick={() => setShowReportModal(true)}
            className="btn btn-primary"
            style={{ fontWeight: 800, padding: '0.65rem 1.25rem', borderRadius: '10px' }}
          >
            Report Safety Concern
          </button>
          <a
            href={`tel:${supportPhone}`}
            className="btn btn-outline"
            style={{ color: 'white', borderColor: '#475569', fontWeight: 700, padding: '0.65rem 1.25rem', borderRadius: '10px' }}
          >
            <Phone size={14} style={{ display: 'inline', marginRight: '0.35rem' }} /> Call Trust Desk
          </a>
        </div>
      </div>

      {/* Report Safety Concern Modal */}
      {showReportModal && (
        <div className="modal-overlay" onClick={() => setShowReportModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '480px', borderRadius: '20px' }}>
            <h3 style={{ fontSize: '1.3rem', fontWeight: 800, marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <ShieldCheck size={22} color="#dc2626" /> Report Safety Concern
            </h3>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginBottom: '1.25rem' }}>
              Your report will be treated confidentially by our Safety & Operations team.
            </p>

            {reportSuccess ? (
              <div style={{ textAlign: 'center', padding: '1.5rem 0' }}>
                <CheckCircle2 size={48} color="#16a34a" style={{ margin: '0 auto 1rem' }} />
                <h4 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#166534', marginBottom: '0.35rem' }}>
                  Safety Report Received
                </h4>
                <p style={{ color: '#475569', fontSize: '0.875rem', marginBottom: '1rem' }}>
                  Reference ID: <strong>{complaintRef}</strong>. Our supervisor is reviewing this report.
                </p>
                <button
                  onClick={() => {
                    setShowReportModal(false);
                    setReportSuccess(false);
                    setSafetyDescription('');
                  }}
                  className="btn btn-primary"
                  style={{ fontWeight: 800 }}
                >
                  Close
                </button>
              </div>
            ) : (
              <form onSubmit={handleReportSafety}>
                <div className="form-group" style={{ marginBottom: '1.25rem' }}>
                  <label className="form-label">Describe the Concern or Incident</label>
                  <textarea
                    rows={4}
                    required
                    placeholder="Provide details about the specialist, booking, or unsafe situation..."
                    value={safetyDescription}
                    onChange={(e) => setSafetyDescription(e.target.value)}
                    className="form-textarea"
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                  <button
                    type="button"
                    onClick={() => setShowReportModal(false)}
                    className="btn btn-outline"
                    disabled={submitting}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || !safetyDescription.trim()}
                    className="btn"
                    style={{ backgroundColor: '#dc2626', color: 'white', fontWeight: 800 }}
                  >
                    {submitting ? 'Submitting...' : 'Submit Confidential Report'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
export default SafetyPage;
