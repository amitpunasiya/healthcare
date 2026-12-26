import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Complaint } from '../types';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Select,
  SkeletonCard,
  focusFirstInvalidField,
  useToast,
} from '../components/ui';
import { colors, fontSize, radius, spacing } from '../theme/tokens';
import { AlertCircle, CheckCircle2, FileText, Mail, Phone } from 'lucide-react';

const COMPLAINT_CATEGORIES = [
  { value: 'PROVIDER_MISCONDUCT', label: 'Specialist Misconduct / Unprofessional Behavior' },
  { value: 'POOR_SERVICE_QUALITY', label: 'Poor Service Quality / Treatment Standard' },
  { value: 'PAYMENT_DISPUTE', label: 'Payment / Extra Cash Demand Dispute' },
  { value: 'LATE_ARRIVAL', label: 'Specialist was Late or Did Not Arrive' },
  { value: 'SAFETY_CONCERN', label: 'Safety Concern / Unsafe Practice' },
  { value: 'BOOKING_ISSUE', label: 'Booking / Rescheduling Dispute' },
  { value: 'OTHER', label: 'Other Issues' },
];

export const ComplaintsPage: React.FC = () => {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();
  const formRef = useRef<HTMLFormElement>(null);

  const stateData: any = location.state || {};

  const [activeTab, setActiveTab] = useState<'NEW' | 'MY_COMPLAINTS'>('NEW');
  const [reportableTargets, setReportableTargets] = useState<any[]>([]);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  // Form Fields
  const [category, setCategory] = useState<string>(stateData.category || 'PROVIDER_MISCONDUCT');
  const [selectedBookingId, setSelectedBookingId] = useState<string>(stateData.bookingId || '');
  const [subject, setSubject] = useState<string>(stateData.subject || '');
  const [description, setDescription] = useState<string>(stateData.description || '');
  const [descError, setDescError] = useState('');
  const [contactPreference, setContactPreference] = useState<'PHONE' | 'EMAIL'>('PHONE');
  const [submitting, setSubmitting] = useState(false);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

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

    void fetchTargets();
  }, [user, navigate]);

  const fetchMyComplaints = useCallback(async () => {
    setLoadingHistory(true);
    setHistoryError(null);
    try {
      const res = await api.get('/support/complaints');
      if (res.data?.success && Array.isArray(res.data.complaints)) {
        setComplaints(res.data.complaints);
      }
    } catch (err: any) {
      console.warn('Could not load complaints history:', err);
      setHistoryError(err.response?.data?.message || 'Unable to load complaints history.');
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'MY_COMPLAINTS') {
      void fetchMyComplaints();
    }
  }, [activeTab, fetchMyComplaints]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!description.trim()) {
      setDescError('Please describe the issue in detail.');
      window.setTimeout(() => focusFirstInvalidField(formRef.current, ['complaint-description']), 0);
      return;
    }

    setDescError('');
    setSubmitting(true);
    try {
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
        toast.success('Complaint submitted.');
      }
    } catch (err: any) {
      const msg = err.response?.data?.message || 'Failed to submit complaint. Please try again.';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const renderStatusBadge = (status: string) => {
    switch (status) {
      case 'OPEN':
      case 'SUBMITTED':
        return <Badge variant="info">Submitted</Badge>;
      case 'UNDER_REVIEW':
      case 'INVESTIGATING':
        return <Badge variant="warning">Under Review</Badge>;
      case 'RESOLVED':
      case 'CLOSED':
        return <Badge variant="success">Resolved</Badge>;
      case 'REJECTED':
        return <Badge variant="danger">Rejected</Badge>;
      default:
        return <Badge variant="neutral">{status}</Badge>;
    }
  };

  return (
    <div className="vit-page vit-page--narrow" style={{ maxWidth: '820px' }}>
      <div className="vit-page-header">
        <h1 className="vit-h1">Complaints &amp; Provider Reporting</h1>
        <p className="vit-subtitle">
          Report service quality disputes, provider misconduct, or safety issues
        </p>
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Complaints sections"
        style={{
          display: 'flex',
          gap: spacing[2],
          borderBottom: `1px solid ${colors.border}`,
          marginBottom: spacing[6],
        }}
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'NEW'}
          onClick={() => {
            setActiveTab('NEW');
            setSubmittedRef(null);
          }}
          style={{
            minHeight: '44px',
            padding: `${spacing[2]} ${spacing[4]}`,
            fontWeight: 700,
            fontSize: fontSize.sm,
            border: 'none',
            background: 'none',
            borderBottom: activeTab === 'NEW' ? `3px solid ${colors.primary}` : '3px solid transparent',
            color: activeTab === 'NEW' ? colors.primary : colors.textMuted,
            cursor: 'pointer',
          }}
        >
          Submit a Complaint
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'MY_COMPLAINTS'}
          onClick={() => setActiveTab('MY_COMPLAINTS')}
          style={{
            minHeight: '44px',
            padding: `${spacing[2]} ${spacing[4]}`,
            fontWeight: 700,
            fontSize: fontSize.sm,
            border: 'none',
            background: 'none',
            borderBottom: activeTab === 'MY_COMPLAINTS' ? `3px solid ${colors.primary}` : '3px solid transparent',
            color: activeTab === 'MY_COMPLAINTS' ? colors.primary : colors.textMuted,
            cursor: 'pointer',
          }}
        >
          My Complaints {complaints.length > 0 ? `(${complaints.length})` : ''}
        </button>
      </div>

      {activeTab === 'NEW' ? (
        submittedRef ? (
          <Card padding="lg" style={{ textAlign: 'center', borderColor: colors.successBorder, backgroundColor: colors.successBg }}>
            <CheckCircle2 size={44} strokeWidth={2} color={colors.success} style={{ margin: `0 auto ${spacing[3]}` }} aria-hidden="true" />
            <h2 className="vit-h2" style={{ color: colors.successText }}>Complaint Registered</h2>
            <p style={{ color: colors.textSecondary, fontSize: fontSize.sm, maxWidth: '440px', margin: `0 auto ${spacing[6]}`, lineHeight: 1.5 }}>
              Official reference: <strong>#{submittedRef}</strong>. Our operations supervisor will review it within 2 business hours.
            </p>
            <div style={{ display: 'flex', gap: spacing[3], justifyContent: 'center', flexWrap: 'wrap' }}>
              <Button
                variant="primary"
                onClick={() => {
                  setActiveTab('MY_COMPLAINTS');
                  setSubmittedRef(null);
                }}
              >
                Track in My Complaints
              </Button>
              <Button variant="secondary" onClick={() => setSubmittedRef(null)}>
                File Another Complaint
              </Button>
            </div>
          </Card>
        ) : (
          <form ref={formRef} onSubmit={handleSubmit} noValidate>
            <Card padding="lg">
              {errorMsg ? (
                <div
                  role="alert"
                  style={{
                    backgroundColor: colors.dangerBg,
                    border: `1px solid ${colors.dangerBorder}`,
                    color: colors.dangerText,
                    padding: `${spacing[3]} ${spacing[4]}`,
                    borderRadius: radius.sm,
                    marginBottom: spacing[4],
                    fontSize: fontSize.sm,
                    display: 'flex',
                    alignItems: 'center',
                    gap: spacing[2],
                  }}
                >
                  <AlertCircle size={17} strokeWidth={2} aria-hidden="true" />
                  <span>{errorMsg}</span>
                </div>
              ) : null}

              <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[4] }}>
                <Select
                  label="Complaint Category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  options={COMPLAINT_CATEGORIES}
                />

                {reportableTargets.length > 0 ? (
                  <Select
                    label="Related Booking / Specialist"
                    value={selectedBookingId}
                    onChange={(e) => setSelectedBookingId(e.target.value)}
                    options={[
                      { value: '', label: 'General (Not related to a specific booking)' },
                      ...reportableTargets.map((t) => ({
                        value: t.bookingId,
                        label: `#${t.bookingNumber} • ${t.serviceName} (${t.bookingDate}) — ${t.targetUser?.name || 'Assigned'}`,
                      })),
                    ]}
                  />
                ) : null}

                <Input
                  label="Subject / Summary"
                  type="text"
                  placeholder="Brief summary (e.g. Specialist demanded extra cash)"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                />

                <div className="ui-field">
                  <label htmlFor="complaint-description" className="ui-field__label">
                    <span>Detailed Description</span>
                    <span className="ui-field__required" aria-hidden="true">*</span>
                  </label>
                  <textarea
                    id="complaint-description"
                    rows={4}
                    required
                    aria-invalid={Boolean(descError) || undefined}
                    placeholder="Explain what happened, including time, specialist conduct, and details..."
                    value={description}
                    onChange={(e) => {
                      setDescription(e.target.value);
                      if (descError && e.target.value.trim()) setDescError('');
                    }}
                    onBlur={(e) => {
                      if (!e.target.value.trim()) setDescError('Please describe the issue in detail.');
                    }}
                    style={{
                      width: '100%',
                      padding: spacing[3],
                      borderRadius: radius.sm,
                      border: `1.5px solid ${descError ? colors.danger : colors.borderStrong}`,
                      fontSize: fontSize.base,
                      fontFamily: 'inherit',
                      color: colors.text,
                      backgroundColor: colors.surface,
                    }}
                  />
                  {descError ? (
                    <div role="alert" className="ui-field__error">
                      <AlertCircle size={14} strokeWidth={2} aria-hidden="true" />
                      <span>{descError}</span>
                    </div>
                  ) : null}
                </div>

                <div>
                  <div style={{ fontSize: fontSize.sm, fontWeight: 600, color: colors.text, marginBottom: spacing[2] }}>
                    Contact Preference for Follow-up
                  </div>
                  <div style={{ display: 'flex', gap: spacing[2], flexWrap: 'wrap' }}>
                    <Button
                      type="button"
                      size="sm"
                      variant={contactPreference === 'PHONE' ? 'primary' : 'secondary'}
                      leftIcon={<Phone size={15} strokeWidth={2} />}
                      onClick={() => setContactPreference('PHONE')}
                    >
                      Phone Call Follow-up
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={contactPreference === 'EMAIL' ? 'primary' : 'secondary'}
                      leftIcon={<Mail size={15} strokeWidth={2} />}
                      onClick={() => setContactPreference('EMAIL')}
                    >
                      Email Response
                    </Button>
                  </div>
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  fullWidth
                  loading={submitting}
                  loadingText="Submitting Complaint..."
                >
                  Submit Complaint
                </Button>
              </div>
            </Card>
          </form>
        )
      ) : loadingHistory ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[3] }}>
          <SkeletonCard lines={3} />
          <SkeletonCard lines={3} />
        </div>
      ) : historyError ? (
        <EmptyState
          variant="error"
          title="Could not load filed complaints"
          description={historyError}
          actionLabel="Retry"
          onAction={() => void fetchMyComplaints()}
        />
      ) : complaints.length === 0 ? (
        <EmptyState
          variant="empty"
          icon={<FileText size={26} strokeWidth={2} aria-hidden="true" />}
          title="No complaints filed"
          description="You have not filed any complaints. Report any service issue whenever needed."
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[4] }}>
          {complaints.map((c) => (
            <Card key={c._id} padding="md">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: spacing[2],
                  flexWrap: 'wrap',
                  marginBottom: spacing[2],
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2], flexWrap: 'wrap' }}>
                  <span style={{ fontSize: fontSize.xs, fontWeight: 800, color: colors.primary }}>
                    #{c.complaintNumber}
                  </span>
                  <Badge variant="neutral">{c.category.replace(/_/g, ' ')}</Badge>
                </div>
                {renderStatusBadge(c.status)}
              </div>

              <h2 style={{ fontSize: fontSize.base, fontWeight: 800, color: colors.text, margin: `0 0 ${spacing[2]} 0` }}>
                {c.subject || 'Complaint Report'}
              </h2>

              <p
                style={{
                  fontSize: fontSize.sm,
                  color: colors.textSecondary,
                  lineHeight: 1.5,
                  margin: `0 0 ${spacing[3]} 0`,
                  backgroundColor: colors.surfaceSubtle,
                  padding: spacing[3],
                  borderRadius: radius.sm,
                }}
              >
                {c.description}
              </p>

              {c.resolutionNotes ? (
                <div
                  style={{
                    backgroundColor: colors.successBg,
                    border: `1px solid ${colors.successBorder}`,
                    padding: spacing[3],
                    borderRadius: radius.sm,
                    marginBottom: spacing[3],
                    fontSize: fontSize.xs,
                    color: colors.successText,
                  }}
                >
                  <strong>Admin Resolution Note:</strong>
                  <p style={{ margin: `${spacing[1]} 0 0 0` }}>{c.resolutionNotes}</p>
                </div>
              ) : null}

              <div style={{ fontSize: fontSize.xs, color: colors.textMuted }}>
                Filed on {new Date(c.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};

export default ComplaintsPage;
