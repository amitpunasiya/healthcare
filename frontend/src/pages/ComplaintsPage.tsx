import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Complaint } from '../types';
import {
  AlertTriangle,
  FileText,
  CheckCircle2,
  Clock,
  ShieldAlert,
  Send,
  User,
  Calendar,
  MessageSquare,
  HelpCircle,
  RefreshCw,
} from 'lucide-react';

export const ComplaintsPage: React.FC = () => {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const stateData: any = location.state || {};

  const [activeTab, setActiveTab] = useState<'NEW' | 'MY_COMPLAINTS'>('NEW');
  const [reportableTargets, setReportableTargets] = useState<any[]>([]);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Form Fields
  const [category, setCategory] = useState<string>(stateData.category || 'PROVIDER_MISCONDUCT');
  const [selectedBookingId, setSelectedBookingId] = useState<string>(stateData.bookingId || '');
  const [subject, setSubject] = useState<string>(stateData.subject || '');
  const [description, setDescription] = useState<string>(stateData.description || '');
  const [contactPreference, setContactPreference] = useState<'PHONE' | 'EMAIL'>('PHONE');
  const [submitting, setSubmitting] = useState(false);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  // Fetch reportable booking targets
  useEffect(() => {
    if (!user) {
      navigate('/auth/login?redirect=/complaints');
      return;
    }

    const fetchTargets = async () => {
      try {
        const res = await api.get('/support/targets');
        if (res.data?.success && Array.isArray(res.data.targets)) {
          setReportableTargets(res.data.targets);
          if (res.data.targets.length > 0 && !selectedBookingId && !stateData.bookingId) {
            setSelectedBookingId(res.data.targets[0].bookingId);
          }
        }
      } catch (err) {
        console.warn('Could not load reportable booking targets:', err);
      }
    };

    fetchTargets();
  }, [user, navigate]);

  // Fetch user's complaints history
  const fetchMyComplaints = async () => {
    try {
      setLoadingHistory(true);
      const res = await api.get('/support/complaints');
      if (res.data?.success && Array.isArray(res.data.complaints)) {
        setComplaints(res.data.complaints);
      }
    } catch (err) {
      console.warn('Could not load complaints history:', err);
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'MY_COMPLAINTS') {
      fetchMyComplaints();
    }
  }, [activeTab]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!description.trim()) {
      setErrorMsg('Please describe the issue in detail.');
      return;
    }

    setSubmitting(true);
    try {
      // Find selected booking target
      const chosenTarget = reportableTargets.find((t) => t.bookingId === selectedBookingId);

      const payload: any = {
        category,
        subject: subject.trim() || `Complaint regarding ${chosenTarget?.serviceName || 'Healthcare visit'}`,
        description: description.trim(),
        bookingId: selectedBookingId || undefined,
        reportedUserId: chosenTarget?.targetUser?.id || undefined,
        priority: category === 'SAFETY_CONCERN' || category === 'PROVIDER_MISCONDUCT' ? 'HIGH' : 'MEDIUM',
      };

      const res = await api.post('/support/complaints', payload);
      if (res.data?.success) {
        setSubmittedRef(res.data.complaint?.complaintNumber || 'Logged');
        setDescription('');
        setSubject('');
      }
    } catch (err: any) {
      setErrorMsg(err.response?.data?.message || 'Failed to submit complaint. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'OPEN':
      case 'SUBMITTED':
        return <span style={{ fontSize: '0.72rem', backgroundColor: '#e0f2fe', color: '#0369a1', padding: '0.15rem 0.5rem', borderRadius: '6px', fontWeight: 800 }}>Submitted</span>;
      case 'UNDER_REVIEW':
      case 'INVESTIGATING':
        return <span style={{ fontSize: '0.72rem', backgroundColor: '#fef3c7', color: '#b45309', padding: '0.15rem 0.5rem', borderRadius: '6px', fontWeight: 800 }}>Under Review</span>;
      case 'RESOLVED':
      case 'CLOSED':
        return <span style={{ fontSize: '0.72rem', backgroundColor: '#dcfce7', color: '#166534', padding: '0.15rem 0.5rem', borderRadius: '6px', fontWeight: 800 }}>Resolved ✓</span>;
      case 'REJECTED':
        return <span style={{ fontSize: '0.72rem', backgroundColor: '#fee2e2', color: '#991b1b', padding: '0.15rem 0.5rem', borderRadius: '6px', fontWeight: 800 }}>Rejected</span>;
      default:
        return <span style={{ fontSize: '0.72rem', backgroundColor: '#f1f5f9', color: '#475569', padding: '0.15rem 0.5rem', borderRadius: '6px', fontWeight: 700 }}>{status}</span>;
    }
  };

  return (
    <div className="container" style={{ padding: '2.5rem 1.25rem', maxWidth: '820px' }}>
      {/* Top Header */}
      <div style={{ marginBottom: '1.75rem' }}>
        <h1 style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>
          Complaints & Provider Reporting
        </h1>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginTop: '0.25rem' }}>
          Official reporting channel for service quality disputes, provider misconduct, and safety issues
        </p>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '0.5rem', borderBottom: '1px solid var(--border)', marginBottom: '1.75rem' }}>
        <button
          onClick={() => {
            setActiveTab('NEW');
            setSubmittedRef(null);
          }}
          style={{
            padding: '0.75rem 1.25rem',
            fontWeight: 800,
            fontSize: '0.9rem',
            border: 'none',
            background: 'none',
            borderBottom: activeTab === 'NEW' ? '2.5px solid var(--primary)' : '2.5px solid transparent',
            color: activeTab === 'NEW' ? 'var(--primary)' : 'var(--text-muted)',
            cursor: 'pointer',
          }}
        >
          Submit a Complaint
        </button>
        <button
          onClick={() => setActiveTab('MY_COMPLAINTS')}
          style={{
            padding: '0.75rem 1.25rem',
            fontWeight: 800,
            fontSize: '0.9rem',
            border: 'none',
            background: 'none',
            borderBottom: activeTab === 'MY_COMPLAINTS' ? '2.5px solid var(--primary)' : '2.5px solid transparent',
            color: activeTab === 'MY_COMPLAINTS' ? 'var(--primary)' : 'var(--text-muted)',
            cursor: 'pointer',
          }}
        >
          My Complaints {complaints.length > 0 && `(${complaints.length})`}
        </button>
      </div>

      {activeTab === 'NEW' ? (
        submittedRef ? (
          <div className="card" style={{ padding: '3rem 1.5rem', textAlign: 'center', borderRadius: '20px' }}>
            <div style={{ width: '64px', height: '64px', borderRadius: '50%', backgroundColor: '#f0fdf4', color: '#16a34a', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.25rem' }}>
              <CheckCircle2 size={36} />
            </div>
            <h2 style={{ fontSize: '1.4rem', fontWeight: 800, color: '#14532d', marginBottom: '0.4rem' }}>
              Complaint Registered Successfully
            </h2>
            <p style={{ color: '#475569', fontSize: '0.925rem', maxWidth: '440px', margin: '0 auto 1.5rem', lineHeight: 1.5 }}>
              Your complaint has been submitted with official reference: <strong>#{submittedRef}</strong>. An operations supervisor will review it within 2 business hours.
            </p>
            <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center' }}>
              <button
                onClick={() => {
                  setActiveTab('MY_COMPLAINTS');
                  setSubmittedRef(null);
                }}
                className="btn btn-primary"
                style={{ fontWeight: 800, borderRadius: '10px' }}
              >
                Track in My Complaints
              </button>
              <button
                onClick={() => setSubmittedRef(null)}
                className="btn btn-outline"
                style={{ fontWeight: 700, borderRadius: '10px' }}
              >
                File Another Complaint
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="card" style={{ padding: '1.75rem', borderRadius: '18px', border: '1px solid var(--border)' }}>
            {errorMsg && (
              <div style={{ backgroundColor: '#fee2e2', color: '#991b1b', padding: '0.75rem 1rem', borderRadius: '10px', marginBottom: '1.25rem', fontSize: '0.85rem' }}>
                ⚠️ {errorMsg}
              </div>
            )}

            {/* Category Selector */}
            <div className="form-group" style={{ marginBottom: '1.25rem' }}>
              <label className="form-label">Complaint Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="form-select"
                style={{ height: '44px', borderRadius: '10px' }}
              >
                <option value="PROVIDER_MISCONDUCT">Specialist Misconduct / Unprofessional Behavior</option>
                <option value="POOR_SERVICE_QUALITY">Poor Service Quality / Treatment Standard</option>
                <option value="PAYMENT_DISPUTE">Payment / Extra Cash Demand Dispute</option>
                <option value="LATE_ARRIVAL">Specialist was Late or Did Not Arrive</option>
                <option value="SAFETY_CONCERN">Safety Concern / Unsafe Practice</option>
                <option value="BOOKING_ISSUE">Booking / Rescheduling Dispute</option>
                <option value="OTHER">Other Issues</option>
              </select>
            </div>

            {/* Related Booking Selector */}
            {reportableTargets.length > 0 && (
              <div className="form-group" style={{ marginBottom: '1.25rem' }}>
                <label className="form-label">Related Booking / Specialist</label>
                <select
                  value={selectedBookingId}
                  onChange={(e) => setSelectedBookingId(e.target.value)}
                  className="form-select"
                  style={{ height: '44px', borderRadius: '10px' }}
                >
                  <option value="">General (Not related to a specific booking)</option>
                  {reportableTargets.map((t) => (
                    <option key={t.bookingId} value={t.bookingId}>
                      #{t.bookingNumber} • {t.serviceName} ({t.bookingDate}) — Specialist: {t.targetUser?.name || 'Assigned'}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Subject */}
            <div className="form-group" style={{ marginBottom: '1.25rem' }}>
              <label className="form-label">Subject / Summary</label>
              <input
                type="text"
                placeholder="Brief summary of the issue (e.g. Specialist demanded offline cash)"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="form-input"
                style={{ height: '44px', borderRadius: '10px' }}
              />
            </div>

            {/* Description */}
            <div className="form-group" style={{ marginBottom: '1.25rem' }}>
              <label className="form-label">Detailed Description of the Issue *</label>
              <textarea
                rows={4}
                required
                placeholder="Explain what happened, including time, specialist behavior, and any statements made..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="form-textarea"
                style={{ borderRadius: '10px', fontSize: '0.875rem' }}
              />
            </div>

            {/* Contact Preference */}
            <div className="form-group" style={{ marginBottom: '1.5rem' }}>
              <label className="form-label">Contact Preference for Follow-up</label>
              <div style={{ display: 'flex', gap: '0.75rem' }}>
                <button
                  type="button"
                  onClick={() => setContactPreference('PHONE')}
                  style={{
                    padding: '0.5rem 1rem',
                    borderRadius: '8px',
                    border: contactPreference === 'PHONE' ? '2px solid var(--primary)' : '1px solid #cbd5e1',
                    backgroundColor: contactPreference === 'PHONE' ? '#f0f9ff' : 'white',
                    color: contactPreference === 'PHONE' ? 'var(--primary)' : '#475569',
                    fontWeight: 700,
                    fontSize: '0.825rem',
                    cursor: 'pointer',
                  }}
                >
                  📞 Phone Call Follow-up
                </button>
                <button
                  type="button"
                  onClick={() => setContactPreference('EMAIL')}
                  style={{
                    padding: '0.5rem 1rem',
                    borderRadius: '8px',
                    border: contactPreference === 'EMAIL' ? '2px solid var(--primary)' : '1px solid #cbd5e1',
                    backgroundColor: contactPreference === 'EMAIL' ? '#f0f9ff' : 'white',
                    color: contactPreference === 'EMAIL' ? 'var(--primary)' : '#475569',
                    fontWeight: 700,
                    fontSize: '0.825rem',
                    cursor: 'pointer',
                  }}
                >
                  ✉️ Email Response
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || !description.trim()}
              className="btn btn-primary btn-lg"
              style={{ width: '100%', justifyContent: 'center', fontWeight: 800, borderRadius: '12px' }}
            >
              {submitting ? 'Submitting Official Complaint...' : 'Submit Complaint'}
            </button>
          </form>
        )
      ) : (
        /* MY COMPLAINTS TAB */
        <div>
          {loadingHistory ? (
            <div style={{ textAlign: 'center', padding: '3rem' }}>
              <RefreshCw size={28} className="spin" color="var(--primary)" style={{ margin: '0 auto 0.75rem' }} />
              <p style={{ color: 'var(--text-muted)' }}>Loading your filed complaints...</p>
            </div>
          ) : complaints.length === 0 ? (
            <div className="card" style={{ padding: '3.5rem 1.5rem', textAlign: 'center', borderRadius: '20px', border: '1px dashed var(--border)' }}>
              <div style={{ width: '56px', height: '56px', borderRadius: '50%', backgroundColor: '#f8fafc', color: '#94a3b8', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1rem' }}>
                <FileText size={28} />
              </div>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-main)', marginBottom: '0.35rem' }}>
                No Complaints Filed
              </h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', maxWidth: '380px', margin: '0 auto' }}>
                You have not filed any complaints. If you ever experience any service issue, you can report it here anytime.
              </p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {complaints.map((c) => (
                <div
                  key={c._id}
                  className="card"
                  style={{
                    borderRadius: '16px',
                    padding: '1.25rem',
                    backgroundColor: 'white',
                    border: '1px solid var(--border)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                      <span style={{ fontSize: '0.8rem', fontWeight: 800, color: '#0284c7' }}>
                        #{c.complaintNumber}
                      </span>
                      <span style={{ fontSize: '0.68rem', backgroundColor: '#f1f5f9', color: '#475569', padding: '0.1rem 0.45rem', borderRadius: '6px', fontWeight: 700 }}>
                        {c.category.replace(/_/g, ' ')}
                      </span>
                    </div>

                    {getStatusBadge(c.status)}
                  </div>

                  <h3 style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-main)', margin: '0.35rem 0 0.5rem' }}>
                    {c.subject || 'Complaint Report'}
                  </h3>

                  <p style={{ fontSize: '0.85rem', color: '#475569', lineHeight: 1.5, margin: '0 0 0.75rem', backgroundColor: '#f8fafc', padding: '0.75rem', borderRadius: '10px' }}>
                    {c.description}
                  </p>

                  {/* Resolution notes if resolved */}
                  {c.resolutionNotes && (
                    <div style={{ backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0', padding: '0.75rem', borderRadius: '10px', marginBottom: '0.75rem', fontSize: '0.825rem' }}>
                      <strong style={{ color: '#166534' }}>Admin Resolution Note:</strong>
                      <p style={{ color: '#15803d', margin: '0.2rem 0 0' }}>{c.resolutionNotes}</p>
                    </div>
                  )}

                  <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                    Filed on {new Date(c.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
export default ComplaintsPage;
