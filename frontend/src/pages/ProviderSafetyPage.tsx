import React, { useState, useEffect } from 'react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import {
  ShieldCheck,
  Key,
  AlertTriangle,
  Phone,
  UserCheck,
  CheckCircle2,
  FileText,
  Heart,
  Send,
  Eye,
  Lock,
  ShieldAlert,
  ArrowRight,
  X
} from 'lucide-react';

export const ProviderSafetyPage: React.FC = () => {
  const { user } = useAuth();
  const [supportPhone, setSupportPhone] = useState('+918120966578');
  const [showReportModal, setShowReportModal] = useState(false);
  const [safetyDescription, setSafetyDescription] = useState('');
  const [selectedBookingId, setSelectedBookingId] = useState('');
  const [reportableTargets, setReportableTargets] = useState<any[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [reportSuccess, setReportSuccess] = useState(false);
  const [complaintRef, setComplaintRef] = useState('');

  useEffect(() => {
    const fetchConfig = async () => {
      try {
        const [cfgRes, targetRes] = await Promise.all([
          api.get('/support/config'),
          api.get('/support/targets'),
        ]);
        if (cfgRes.data?.success && cfgRes.data.config?.supportPhoneNumber) {
          setSupportPhone(cfgRes.data.config.supportPhoneNumber);
        }
        if (targetRes.data?.success) {
          setReportableTargets(targetRes.data.targets || []);
        }
      } catch {
        // default fallback
      }
    };
    fetchConfig();
  }, []);

  const handleReportSafety = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!safetyDescription.trim()) return;

    setSubmitting(true);
    try {
      const payload: any = {
        type: 'SAFETY_EMERGENCY',
        category: 'SAFETY_CONCERN',
        subject: 'Urgent Provider Safety Report',
        description: safetyDescription.trim(),
        priority: 'CRITICAL',
      };

      if (selectedBookingId) {
        payload.bookingId = selectedBookingId;
        const target = reportableTargets.find((t) => t.bookingId === selectedBookingId);
        if (target?.targetUser?.id) {
          payload.reportedUserId = target.targetUser.id;
          payload.reportedUserRole = 'CUSTOMER';
        }
      }

      const res = await api.post('/support/complaints', payload);
      if (res.data?.success) {
        setComplaintRef(res.data.complaint?.complaintNumber || 'Report Logged');
        setReportSuccess(true);
        setTimeout(() => {
          setShowReportModal(false);
          setReportSuccess(false);
          setSafetyDescription('');
          setSelectedBookingId('');
        }, 2500);
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to submit safety report.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="container" style={{ maxWidth: '960px', margin: '0 auto', padding: '1.5rem 1rem 5rem' }}>
      {/* Top Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <span style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: 600 }}>Vitlojas Partner Portal • Safety & Security</span>
          <h1 style={{ fontSize: '1.65rem', fontWeight: 900, color: '#0f172a', margin: '0.2rem 0 0', letterSpacing: '-0.02em' }}>
            Provider Safety Guidelines
          </h1>
        </div>
        <button
          onClick={() => setShowReportModal(true)}
          className="btn btn-danger"
          style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', padding: '0.55rem 1.15rem', fontSize: '0.85rem', fontWeight: 800, borderRadius: '10px' }}
        >
          <AlertTriangle size={16} /> Report Safety Concern
        </button>
      </div>

      {/* Emergency Hotline Alert Banner */}
      <div
        style={{
          backgroundColor: '#fef2f2',
          border: '1.5px solid #fecaca',
          borderRadius: '16px',
          padding: '1.15rem 1.4rem',
          marginBottom: '1.75rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '1rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
          <div style={{ width: '42px', height: '42px', borderRadius: '50%', backgroundColor: '#fee2e2', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Phone size={22} color="#dc2626" />
          </div>
          <div>
            <div style={{ fontSize: '1rem', fontWeight: 900, color: '#991b1b' }}>
              Immediate Threat? Call National Emergency Services: 112
            </div>
            <div style={{ fontSize: '0.78rem', color: '#7f1d1d', marginTop: '0.15rem' }}>
              If you feel physically threatened or in danger, leave the location immediately and dial <strong>112</strong>. Vitlojas support is not a replacement for emergency police services.
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <a
            href="tel:112"
            className="btn btn-danger btn-sm"
            style={{ fontWeight: 800, padding: '0.45rem 0.95rem', borderRadius: '8px', textDecoration: 'none' }}
          >
            Call Police 112
          </a>
          <a
            href={`tel:${supportPhone}`}
            className="btn btn-outline btn-sm"
            style={{ fontWeight: 800, padding: '0.45rem 0.95rem', borderRadius: '8px', textDecoration: 'none', borderColor: '#fca5a5', color: '#b91c1c' }}
          >
            Vitlojas Partner Line
          </a>
        </div>
      </div>

      {/* CORE SAFETY PROTOCOLS */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.25rem', marginBottom: '1.75rem' }}>
        {/* Protocol 1: Doorstep OTP Verification */}
        <div className="card" style={{ padding: '1.35rem', borderRadius: '16px', border: '1px solid #e2e8f0', backgroundColor: '#ffffff' }}>
          <div style={{ width: '38px', height: '38px', borderRadius: '10px', backgroundColor: '#e0f2fe', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '0.75rem' }}>
            <Key size={20} color="#0284c7" />
          </div>
          <h3 style={{ fontSize: '1.05rem', fontWeight: 800, color: '#0f172a', marginBottom: '0.35rem' }}>
            1. Doorstep Start OTP Protocol
          </h3>
          <p style={{ fontSize: '0.82rem', color: '#64748b', lineHeight: 1.5 }}>
            Never initiate a clinical session without entering the patient's 4-digit OTP. The OTP verifies that you are at the correct authorized residence and logs your session arrival time on the Vitlojas servers.
          </p>
        </div>

        {/* Protocol 2: Identity & Destination Check */}
        <div className="card" style={{ padding: '1.35rem', borderRadius: '16px', border: '1px solid #e2e8f0', backgroundColor: '#ffffff' }}>
          <div style={{ width: '38px', height: '38px', borderRadius: '10px', backgroundColor: '#dcfce7', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '0.75rem' }}>
            <UserCheck size={20} color="#15803d" />
          </div>
          <h3 style={{ fontSize: '1.05rem', fontWeight: 800, color: '#0f172a', marginBottom: '0.35rem' }}>
            2. Verify Customer & Location
          </h3>
          <p style={{ fontSize: '0.82rem', color: '#64748b', lineHeight: 1.5 }}>
            Check the customer name and destination address in "My Bookings" before traveling. Do not accept service destination re-routing via phone calls outside the registered app address.
          </p>
        </div>

        {/* Protocol 3: Right to Refuse & Exit */}
        <div className="card" style={{ padding: '1.35rem', borderRadius: '16px', border: '1px solid #e2e8f0', backgroundColor: '#ffffff' }}>
          <div style={{ width: '38px', height: '38px', borderRadius: '10px', backgroundColor: '#fee2e2', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '0.75rem' }}>
            <ShieldAlert size={20} color="#dc2626" />
          </div>
          <h3 style={{ fontSize: '1.05rem', fontWeight: 800, color: '#0f172a', marginBottom: '0.35rem' }}>
            3. Right to Exit Unsafe Settings
          </h3>
          <p style={{ fontSize: '0.82rem', color: '#64748b', lineHeight: 1.5 }}>
            If a customer is intoxicated, verbally abusive, or exhibits inappropriate physical behavior, you have the unconditional right to terminate the visit and exit immediately. Report the incident below.
          </p>
        </div>
      </div>

      {/* DETAILED SAFETY GUIDELINES */}
      <div className="card" style={{ padding: '1.5rem', borderRadius: '16px', border: '1px solid #e2e8f0', backgroundColor: '#ffffff', marginBottom: '1.5rem' }}>
        <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0f172a', marginBottom: '0.85rem' }}>
          Step-by-Step Security Instructions
        </h3>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', fontSize: '0.82rem', color: '#475569', lineHeight: 1.5 }}>
          <div style={{ display: 'flex', gap: '0.65rem' }}>
            <span style={{ fontWeight: 800, color: '#0284c7' }}>A.</span>
            <span><strong>Pre-Visit Confirmation:</strong> Verify that the booking status is ACCEPTED on your portal. Only visit registered residential or clinic addresses displayed on your booking card.</span>
          </div>
          <div style={{ display: 'flex', gap: '0.65rem' }}>
            <span style={{ fontWeight: 800, color: '#0284c7' }}>B.</span>
            <span><strong>Doorstep Arrival:</strong> Politely introduce yourself as a CarePulse partner. Request the patient's 4-digit OTP and input it into the app before administering care.</span>
          </div>
          <div style={{ display: 'flex', gap: '0.65rem' }}>
            <span style={{ fontWeight: 800, color: '#0284c7' }}>C.</span>
            <span><strong>De-escalation:</strong> In the event of payment or scheduling disputes, remain professional. Do not argue. Inform the customer that the Vitlojas administrative desk will reconcile records directly.</span>
          </div>
          <div style={{ display: 'flex', gap: '0.65rem' }}>
            <span style={{ fontWeight: 800, color: '#0284c7' }}>D.</span>
            <span><strong>Post-Visit Reporting:</strong> Always mark the booking as COMPLETED upon finishing. If any safety violation occurred, use the "Report Safety Concern" button below immediately.</span>
          </div>
        </div>
      </div>

      {/* MODAL: REPORT SAFETY CONCERN */}
      {showReportModal && (
        <div className="modal-overlay" onClick={() => setShowReportModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '480px', padding: '1.75rem', borderRadius: '20px', width: '92%' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <div>
                <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#dc2626' }}>PRIORITY SAFETY ESCALATION</span>
                <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0f172a', margin: '0.1rem 0' }}>Report Safety Concern</h3>
              </div>
              <button onClick={() => setShowReportModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}>
                <X size={20} />
              </button>
            </div>

            {reportSuccess ? (
              <div style={{ backgroundColor: '#f0fdf4', padding: '1.25rem', borderRadius: '12px', border: '1px solid #bbf7d0', textAlign: 'center', margin: '1rem 0' }}>
                <CheckCircle2 size={36} color="#15803d" style={{ margin: '0 auto 0.5rem' }} />
                <h4 style={{ fontSize: '1.05rem', fontWeight: 800, color: '#166534', margin: '0 0 0.25rem' }}>
                  Safety Report Logged
                </h4>
                <p style={{ fontSize: '0.8rem', color: '#15803d', margin: 0 }}>
                  Reference Number: <strong>#{complaintRef}</strong>. Our incident response team has been alerted.
                </p>
              </div>
            ) : (
              <form onSubmit={handleReportSafety}>
                <div style={{ marginBottom: '1rem' }}>
                  <label style={{ fontSize: '0.78rem', fontWeight: 700, display: 'block', marginBottom: '0.35rem' }}>
                    Select Associated Booking (Optional)
                  </label>
                  <select
                    value={selectedBookingId}
                    onChange={(e) => setSelectedBookingId(e.target.value)}
                    className="form-input"
                    style={{ width: '100%', borderRadius: '10px', padding: '0.55rem', fontSize: '0.85rem' }}
                  >
                    <option value="">-- General Safety Issue --</option>
                    {reportableTargets.map((t) => (
                      <option key={t.bookingId} value={t.bookingId}>
                        #{t.bookingNumber} • {t.targetUser?.name || 'Customer'} ({t.bookingDate})
                      </option>
                    ))}
                  </select>
                </div>

                <div style={{ marginBottom: '1.25rem' }}>
                  <label style={{ fontSize: '0.78rem', fontWeight: 700, display: 'block', marginBottom: '0.35rem' }}>
                    Describe Safety Violation / Threat *
                  </label>
                  <textarea
                    rows={4}
                    required
                    placeholder="Provide details about the incident, location, customer behavior, and any safety concerns..."
                    value={safetyDescription}
                    onChange={(e) => setSafetyDescription(e.target.value)}
                    className="form-input"
                    style={{ width: '100%', borderRadius: '10px', padding: '0.55rem', fontSize: '0.85rem', resize: 'vertical' }}
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                  <button type="button" onClick={() => setShowReportModal(false)} className="btn btn-outline btn-sm">
                    Cancel
                  </button>
                  <button type="submit" disabled={submitting} className="btn btn-danger btn-sm" style={{ fontWeight: 800 }}>
                    {submitting ? 'Submitting Report...' : 'Submit Emergency Report'}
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
