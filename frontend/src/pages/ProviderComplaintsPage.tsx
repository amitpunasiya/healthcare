import React, { useState, useEffect } from 'react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { showValidationAlert } from '../utils/formValidationAlert';
import {
  AlertTriangle,
  FileText,
  Send,
  CheckCircle2,
  Clock,
  XCircle,
  HelpCircle,
  ShieldAlert,
  ArrowRight,
  User,
  Calendar,
  CreditCard,
  Plus,
  RefreshCw,
  Search,
  ChevronDown
} from 'lucide-react';

export const ProviderComplaintsPage: React.FC = () => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [complaints, setComplaints] = useState<any[]>([]);
  const [reportableTargets, setReportableTargets] = useState<any[]>([]);

  // Form State
  const [showNewComplaintModal, setShowNewComplaintModal] = useState(false);
  const [category, setCategory] = useState('Customer refusing to pay');
  const [selectedBookingId, setSelectedBookingId] = useState('');
  const [description, setDescription] = useState('');
  const [claimedAmount, setClaimedAmount] = useState<string>('');
  const [attachments, setAttachments] = useState<Array<{ name: string; url: string }>>([]);
  const [uploadingProof, setUploadingProof] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string; refId?: string } | null>(null);

  const COMPLAINT_CATEGORIES = [
    'Customer refusing to pay',
    'Customer collected service but payment is pending',
    'Customer behaving inappropriately',
    'Customer providing incorrect information',
    'Customer cancellation or booking misuse',
    'Safety-related issue',
    'Booking dispute',
    'Payment or settlement dispute',
    'Other',
  ];

  const fetchData = async () => {
    try {
      const [compRes, targetRes] = await Promise.all([
        api.get('/support/complaints'),
        api.get('/support/targets'),
      ]);

      if (compRes.data?.success) {
        setComplaints(compRes.data.complaints || []);
      }
      if (targetRes.data?.success) {
        setReportableTargets(targetRes.data.targets || []);
      }
    } catch (err) {
      console.error('Failed to load complaints or targets', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const selectedTarget = reportableTargets.find((t) => t.bookingId === selectedBookingId);

  const handleUploadAttachment = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (attachments.length >= 3) {
      setFeedback({ type: 'error', message: 'You can attach up to 3 supporting images or documents.' });
      return;
    }
    setUploadingProof(true);
    try {
      const formData = new FormData();
      formData.append('document', file);
      formData.append('documentType', 'OTHER_DOCUMENT');
      const res = await api.post('/documents/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const doc = res.data?.document;
      const docId = doc?.docId || doc?.id || doc?._id;
      const docUrl =
        doc?.viewUrl ||
        (docId ? `/api/v1/documents/view/${docId}` : null) ||
        res.data?.url ||
        file.name;
      setAttachments((prev) => [...prev, { name: file.name, url: docUrl }]);
    } catch (err: any) {
      const msg = err?.response?.data?.message || 'Failed to upload complaint attachment (PDF, JPG, PNG, WEBP under 10MB).';
      setFeedback({ type: 'error', message: msg });
      showValidationAlert([msg]);
    } finally {
      setUploadingProof(false);
      e.target.value = '';
    }
  };

  const handleSubmitComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!category || !description.trim()) {
      setFeedback({ type: 'error', message: 'Please select a category and provide description details.' });
      return;
    }

    setSubmitting(true);
    setFeedback(null);

    // Build description including payment claim details if applicable
    let finalDescription = description.trim();
    if (category.toLowerCase().includes('pay') && claimedAmount) {
      finalDescription += `\n[Provider Payment Dispute Claim: ₹${claimedAmount}]`;
    }

    try {
      const payload: any = {
        type: 'CUSTOMER_COMPLAINT',
        category,
        subject: `Provider Report: ${category}`,
        description: finalDescription,
        attachments: attachments.map((a) => a.url),
      };

      if (selectedBookingId) {
        payload.bookingId = selectedBookingId;
      }
      if (selectedTarget?.targetUser?.id) {
        payload.reportedUserId = selectedTarget.targetUser.id;
        payload.reportedUserRole = 'CUSTOMER';
      }

      const res = await api.post('/support/complaints', payload);
      if (res.data?.success) {
        const refId = res.data.complaint?.complaintNumber || 'VT-REF';
        setFeedback({
          type: 'success',
          message: `Your complaint has been submitted successfully (Ref: ${refId}). Vitlojas Administrative Compliance team will review and investigate this case promptly.`,
          refId,
        });
        await fetchData();
        // Reset form
        setDescription('');
        setSelectedBookingId('');
        setClaimedAmount('');
        setAttachments([]);
        setTimeout(() => {
          setShowNewComplaintModal(false);
          setFeedback(null);
        }, 2500);
      }
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Failed to submit complaint. Please try again.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const getStatusBadge = (status: string) => {
    const s = status.toUpperCase();
    if (s === 'RESOLVED' || s === 'CLOSED') {
      return (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', backgroundColor: '#dcfce7', color: '#15803d', fontSize: '0.72rem', fontWeight: 800, padding: '0.2rem 0.55rem', borderRadius: '999px' }}>
          <CheckCircle2 size={13} /> RESOLVED
        </span>
      );
    }
    if (s === 'REJECTED') {
      return (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', backgroundColor: '#fee2e2', color: '#b91c1c', fontSize: '0.72rem', fontWeight: 800, padding: '0.2rem 0.55rem', borderRadius: '999px' }}>
          <XCircle size={13} /> REJECTED
        </span>
      );
    }
    if (s === 'UNDER_REVIEW' || s === 'INVESTIGATING') {
      return (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', backgroundColor: '#fef3c7', color: '#b45309', fontSize: '0.72rem', fontWeight: 800, padding: '0.2rem 0.55rem', borderRadius: '999px' }}>
          <Clock size={13} /> UNDER REVIEW
        </span>
      );
    }
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', backgroundColor: '#e0f2fe', color: '#0369a1', fontSize: '0.72rem', fontWeight: 800, padding: '0.2rem 0.55rem', borderRadius: '999px' }}>
        <Clock size={13} /> SUBMITTED
      </span>
    );
  };

  return (
    <div className="container" style={{ maxWidth: '960px', margin: '0 auto', padding: '1.5rem 1rem 5rem' }}>
      {/* Top Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <span style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: 600 }}>Vitlojas Partner Portal • Grievance Redressal</span>
          <h1 style={{ fontSize: '1.65rem', fontWeight: 900, color: '#0f172a', margin: '0.2rem 0 0', letterSpacing: '-0.02em' }}>
            Provider Complaints & Disputes
          </h1>
        </div>
        <button
          onClick={() => {
            setShowNewComplaintModal(true);
            setFeedback(null);
          }}
          className="btn btn-primary"
          style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', padding: '0.55rem 1.15rem', fontSize: '0.85rem', fontWeight: 800, borderRadius: '10px' }}
        >
          <Plus size={16} /> File New Complaint
        </button>
      </div>

      {/* Advisory Notice */}
      <div style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '0.9rem 1.25rem', marginBottom: '1.75rem', display: 'flex', alignItems: 'flex-start', gap: '0.75rem', fontSize: '0.8rem', color: '#475569', lineHeight: 1.5 }}>
        <ShieldAlert size={20} color="#0284c7" style={{ flexShrink: 0, marginTop: '2px' }} />
        <div>
          <strong>Vitlojas Partner Protection Policy:</strong> If a customer refuses to pay, behaves inappropriately, or breaches safety standards, submit a grievance here. Every dispute is reviewed by Vitlojas Operations without automated penalties. Payment claims are cross-checked with booking snapshots and gateway logs.
        </div>
      </div>

      {/* COMPLAINTS LIST */}
      <div className="card" style={{ padding: '1.5rem', borderRadius: '16px', border: '1px solid #e2e8f0', backgroundColor: '#ffffff' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', borderBottom: '1px solid #f1f5f9', paddingBottom: '0.75rem' }}>
          <h2 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>
            My Submitted Complaints ({complaints.length})
          </h2>
          <button onClick={fetchData} className="btn btn-outline btn-sm" style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', borderRadius: '8px' }}>
            <RefreshCw size={13} /> Refresh
          </button>
        </div>

        {loading ? (
          <div style={{ padding: '3rem 1rem', textAlign: 'center', color: '#64748b' }}>
            <RefreshCw size={32} className="animate-spin" color="#0284c7" style={{ margin: '0 auto 0.75rem' }} />
            <div>Loading complaints...</div>
          </div>
        ) : complaints.length === 0 ? (
          <div style={{ padding: '3rem 1rem', textAlign: 'center', color: '#94a3b8' }}>
            <AlertTriangle size={38} color="#cbd5e1" style={{ margin: '0 auto 0.75rem' }} />
            <h3 style={{ fontSize: '1.05rem', fontWeight: 800, color: '#475569' }}>No complaints filed</h3>
            <p style={{ fontSize: '0.8rem', color: '#94a3b8', marginTop: '0.2rem' }}>
              Your record is clean! Click "File New Complaint" if you ever experience payment refusal or customer misconduct.
            </p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {complaints.map((c) => {
              const refId = c.complaintNumber || `CP-${c._id.slice(-6).toUpperCase()}`;
              const createdDate = new Date(c.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

              return (
                <div
                  key={c._id}
                  style={{
                    padding: '1.15rem 1.25rem',
                    borderRadius: '12px',
                    border: '1px solid #e2e8f0',
                    backgroundColor: '#f8fafc',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.5rem' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <span style={{ fontSize: '0.9rem', fontWeight: 900, color: '#0284c7' }}>#{refId}</span>
                        {getStatusBadge(c.status)}
                      </div>
                      <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#0f172a', marginTop: '0.2rem' }}>
                        {c.category}
                      </div>
                    </div>
                    <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                      Filed on {createdDate}
                    </div>
                  </div>

                  {c.bookingId && (
                    <div style={{ fontSize: '0.78rem', color: '#0369a1', fontWeight: 700, marginBottom: '0.4rem', backgroundColor: '#e0f2fe', padding: '0.2rem 0.55rem', borderRadius: '6px', display: 'inline-block' }}>
                      Booking Ref: #{c.bookingId?.bookingNumber || (typeof c.bookingId === 'string' ? c.bookingId : 'Linked')}
                    </div>
                  )}

                  <div style={{ fontSize: '0.82rem', color: '#475569', lineHeight: 1.5, margin: '0.4rem 0' }}>
                    {c.description}
                  </div>

                  {c.resolutionNotes && (
                    <div style={{ marginTop: '0.65rem', paddingTop: '0.65rem', borderTop: '1px dashed #cbd5e1', fontSize: '0.8rem', color: '#166534', backgroundColor: '#f0fdf4', padding: '0.5rem 0.75rem', borderRadius: '8px' }}>
                      <strong>Vitlojas Admin Response:</strong> {c.resolutionNotes}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* MODAL: FILE NEW COMPLAINT FORM */}
      {showNewComplaintModal && (
        <div className="modal-overlay" onClick={() => setShowNewComplaintModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '520px', padding: '1.75rem', borderRadius: '20px', width: '92%' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <div>
                <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#0284c7' }}>PROVIDER DISPUTE FORM</span>
                <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: '#0f172a', margin: '0.1rem 0' }}>
                  Report Customer or Booking Issue
                </h3>
              </div>
              <button onClick={() => setShowNewComplaintModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}>
                ✕
              </button>
            </div>

            {feedback && (
              <div
                style={{
                  padding: '0.75rem 1rem',
                  borderRadius: '10px',
                  marginBottom: '1rem',
                  fontSize: '0.82rem',
                  fontWeight: 600,
                  backgroundColor: feedback.type === 'success' ? '#f0fdf4' : '#fef2f2',
                  color: feedback.type === 'success' ? '#15803d' : '#b91c1c',
                  border: `1px solid ${feedback.type === 'success' ? '#bbf7d0' : '#fecaca'}`,
                }}
              >
                {feedback.message}
              </div>
            )}

            <form onSubmit={handleSubmitComplaint}>
              {/* Category Selection */}
              <div style={{ marginBottom: '1rem' }}>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, display: 'block', marginBottom: '0.35rem' }}>
                  1. Complaint Category *
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="form-input"
                  style={{ width: '100%', borderRadius: '10px', padding: '0.55rem', fontSize: '0.85rem' }}
                >
                  {COMPLAINT_CATEGORIES.map((cat, idx) => (
                    <option key={cat} value={cat}>
                      {idx + 1}. {cat}
                    </option>
                  ))}
                </select>
              </div>

              {/* Related Booking Dropdown */}
              <div style={{ marginBottom: '1rem' }}>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, display: 'block', marginBottom: '0.35rem' }}>
                  2. Select Related Booking (Authorized Only)
                </label>
                <select
                  value={selectedBookingId}
                  onChange={(e) => setSelectedBookingId(e.target.value)}
                  className="form-input"
                  style={{ width: '100%', borderRadius: '10px', padding: '0.55rem', fontSize: '0.85rem' }}
                >
                  <option value="">-- General Issue / No Specific Booking --</option>
                  {reportableTargets.map((t) => (
                    <option key={t.bookingId} value={t.bookingId}>
                      #{t.bookingNumber} • {t.targetUser?.name || 'Customer'} • {t.serviceName} ({t.bookingDate})
                    </option>
                  ))}
                </select>
              </div>

              {/* Auto-populated Customer Details Preview */}
              {selectedTarget && (
                <div style={{ backgroundColor: '#f8fafc', padding: '0.75rem 1rem', borderRadius: '10px', border: '1px solid #e2e8f0', marginBottom: '1rem', fontSize: '0.78rem' }}>
                  <div><strong>Customer:</strong> {selectedTarget.targetUser?.name} ({selectedTarget.targetUser?.phone})</div>
                  <div style={{ color: '#64748b', marginTop: '0.15rem' }}>
                    Service: {selectedTarget.serviceName} • Status: {selectedTarget.status}
                  </div>
                </div>
              )}

              {/* Payment Dispute Claim Amount Field */}
              {category.toLowerCase().includes('pay') && (
                <div style={{ marginBottom: '1rem', backgroundColor: '#fef3c7', padding: '0.85rem', borderRadius: '10px', border: '1px solid #fde68a' }}>
                  <label style={{ fontSize: '0.75rem', fontWeight: 800, color: '#92400e', display: 'block', marginBottom: '0.35rem' }}>
                    Amount Claimed Unpaid (₹):
                  </label>
                  <input
                    type="number"
                    min={1}
                    placeholder="e.g. 450"
                    value={claimedAmount}
                    onChange={(e) => setClaimedAmount(e.target.value)}
                    className="form-input"
                    style={{ width: '100%', borderRadius: '8px', padding: '0.45rem', fontSize: '0.85rem', backgroundColor: '#ffffff' }}
                  />
                  <div style={{ fontSize: '0.7rem', color: '#b45309', marginTop: '0.3rem' }}>
                    ℹ️ Note: Submitting does not automatically deduct or credit money. Vitlojas admin will verify with payment logs.
                  </div>
                </div>
              )}

              {/* Description */}
              <div style={{ marginBottom: '1rem' }}>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, display: 'block', marginBottom: '0.35rem' }}>
                  3. Description of the Issue *
                </label>
                <textarea
                  rows={4}
                  required
                  placeholder="Describe clearly what happened, patient communication, or payment issues..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="form-input"
                  style={{ width: '100%', borderRadius: '10px', padding: '0.55rem', fontSize: '0.85rem', resize: 'vertical' }}
                />
              </div>

              {/* Supporting Images / Documents Upload */}
              <div style={{ marginBottom: '1.25rem' }}>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, display: 'block', marginBottom: '0.35rem' }}>
                  4. Upload Supporting Images / Documents (Optional, max 3)
                </label>
                <input
                  type="file"
                  accept="image/*,.pdf"
                  disabled={uploadingProof || attachments.length >= 3}
                  onChange={handleUploadAttachment}
                  style={{ fontSize: '0.8rem', width: '100%' }}
                />
                {uploadingProof && (
                  <div style={{ fontSize: '0.75rem', color: '#0284c7', marginTop: '0.3rem', fontWeight: 700 }}>
                    Uploading supporting proof...
                  </div>
                )}
                {attachments.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginTop: '0.45rem' }}>
                    {attachments.map((att, idx) => (
                      <span
                        key={idx}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.35rem',
                          fontSize: '0.74rem',
                          fontWeight: 700,
                          backgroundColor: '#e0f2fe',
                          color: '#0369a1',
                          padding: '0.2rem 0.55rem',
                          borderRadius: '999px',
                        }}
                      >
                        📎 {att.name}
                        <button
                          type="button"
                          onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                          style={{ border: 'none', background: 'none', color: '#dc2626', fontWeight: 900, cursor: 'pointer', padding: 0 }}
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button type="button" onClick={() => setShowNewComplaintModal(false)} className="btn btn-outline btn-sm">
                  Cancel
                </button>
                <button type="submit" disabled={submitting} className="btn btn-primary btn-sm" style={{ fontWeight: 800 }}>
                  {submitting ? 'Submitting Report...' : 'Submit Complaint'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
