import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Info,
  Paperclip,
  Plus,
  RefreshCw,
  ShieldAlert,
  Upload,
  X,
} from 'lucide-react';
import api from '../api/client';
import { tokens } from '../theme/tokens';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  Select,
  SkeletonCard,
  focusFirstInvalidField,
  useToast,
} from '../components/ui';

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

export const ProviderComplaintsPage: React.FC = () => {
  const navigate = useNavigate();
  const toast = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [complaints, setComplaints] = useState<any[]>([]);
  const [reportableTargets, setReportableTargets] = useState<any[]>([]);

  const [showNewComplaintModal, setShowNewComplaintModal] = useState(false);
  const [category, setCategory] = useState(COMPLAINT_CATEGORIES[0]);
  const [selectedBookingId, setSelectedBookingId] = useState('');
  const [description, setDescription] = useState('');
  const [claimedAmount, setClaimedAmount] = useState<string>('');
  const [attachments, setAttachments] = useState<Array<{ name: string; url: string }>>([]);
  const [uploadingProof, setUploadingProof] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ description?: string; claimedAmount?: string }>({});

  const fetchData = useCallback(async () => {
    setErrorMsg(null);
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
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || 'Failed to load complaints. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const selectedTarget = reportableTargets.find((t) => t.bookingId === selectedBookingId);

  const handleUploadAttachment = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (attachments.length >= 3) {
      toast.error('You can attach up to 3 supporting images or documents.');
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
      toast.success(`Attached ${file.name}.`);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to upload attachment (PDF, JPG, PNG, WEBP under 10MB).');
    } finally {
      setUploadingProof(false);
      e.target.value = '';
    }
  };

  const validateForm = () => {
    const errs: { description?: string; claimedAmount?: string } = {};
    if (!description.trim()) {
      errs.description = 'Please describe the issue before submitting.';
    } else if (description.trim().length < 10) {
      errs.description = 'Please enter at least 10 characters explaining the issue.';
    }
    if (category.toLowerCase().includes('pay') && claimedAmount.trim()) {
      const amt = Number(claimedAmount);
      if (Number.isNaN(amt) || amt < 1) {
        errs.claimedAmount = 'Enter a valid unpaid amount (at least ₹1).';
      }
    }
    setFieldErrors(errs);
    return errs;
  };

  const handleSubmitComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = validateForm();
    if (Object.keys(errs).length > 0) {
      focusFirstInvalidField(formRef.current, ['claimed-amount', 'complaint-description']);
      return;
    }

    setSubmitting(true);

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
        toast.success(`Complaint submitted (Ref: ${refId}). Vitlojas Operations will review this case.`);
        await fetchData();
        setDescription('');
        setSelectedBookingId('');
        setClaimedAmount('');
        setAttachments([]);
        setFieldErrors({});
        setShowNewComplaintModal(false);
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to submit complaint. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const getStatusBadge = (status: string) => {
    const s = String(status || '').toUpperCase();
    if (s === 'RESOLVED' || s === 'CLOSED') {
      return <Badge variant="success">Resolved</Badge>;
    }
    if (s === 'REJECTED') {
      return <Badge variant="danger">Rejected</Badge>;
    }
    if (s === 'UNDER_REVIEW' || s === 'INVESTIGATING') {
      return <Badge variant="warning">Under review</Badge>;
    }
    return <Badge variant="info">Submitted</Badge>;
  };

  return (
    <div className="vit-page" style={{ maxWidth: '960px' }}>
      {/* Header */}
      <div
        className="vit-page-header"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: tokens.spacing[3],
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[3] }}>
          <button
            type="button"
            className="ui-icon-btn"
            aria-label="Back to provider menu"
            onClick={() => navigate('/provider/menu')}
          >
            <ArrowLeft size={18} aria-hidden="true" />
          </button>
          <div>
            <div className="vit-eyebrow">Vitlojas partner grievance redressal</div>
            <h1 className="vit-h1">Provider Complaints and Disputes</h1>
          </div>
        </div>

        <Button
          type="button"
          variant="primary"
          size="md"
          onClick={() => {
            setFieldErrors({});
            setShowNewComplaintModal(true);
          }}
          leftIcon={<Plus size={16} aria-hidden="true" />}
        >
          File new complaint
        </Button>
      </div>

      {/* Advisory Notice */}
      <Card
        padding="md"
        style={{
          backgroundColor: tokens.colors.surfaceSubtle,
          marginBottom: tokens.spacing[6],
          display: 'flex',
          alignItems: 'flex-start',
          gap: tokens.spacing[3],
        }}
      >
        <ShieldAlert size={20} color={tokens.colors.primary} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
        <p style={{ margin: 0, fontSize: tokens.fontSize.sm, color: tokens.colors.textSecondary, lineHeight: 1.55 }}>
          <strong>Vitlojas Partner Protection Policy:</strong> If a customer refuses to pay, behaves inappropriately, or breaches safety standards, submit a dispute here. Every claim is verified with booking snapshots and gateway logs without automated penalties.
        </p>
      </Card>

      {/* Complaints Section */}
      <Card padding="lg">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: tokens.spacing[3],
            marginBottom: tokens.spacing[4],
            paddingBottom: tokens.spacing[3],
            borderBottom: `1px solid ${tokens.colors.border}`,
            flexWrap: 'wrap',
          }}
        >
          <h2 className="vit-h2">My submitted complaints ({complaints.length})</h2>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={fetchData}
            leftIcon={<RefreshCw size={14} aria-hidden="true" />}
          >
            Refresh
          </Button>
        </div>

        {loading ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[3] }}>
            <SkeletonCard lines={2} />
            <SkeletonCard lines={2} />
          </div>
        ) : errorMsg ? (
          <EmptyState
            variant="error"
            title="Could not load complaints"
            description={errorMsg}
            actionLabel="Try again"
            onAction={fetchData}
          />
        ) : complaints.length === 0 ? (
          <EmptyState
            variant="empty"
            icon={<AlertTriangle size={28} aria-hidden="true" />}
            title="No complaints filed"
            description='Your record is clear. Click "File new complaint" if you experience payment refusal or misconduct.'
          />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[3] }}>
            {complaints.map((c) => {
              const refId = c.complaintNumber || `CP-${c._id.slice(-6).toUpperCase()}`;
              const createdDate = new Date(c.createdAt).toLocaleDateString('en-IN', {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              });

              return (
                <Card key={c._id} padding="md" style={{ backgroundColor: tokens.colors.surfaceSubtle }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      flexWrap: 'wrap',
                      gap: tokens.spacing[2],
                      marginBottom: tokens.spacing[2],
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
                        <span style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, color: tokens.colors.primary }}>
                          #{refId}
                        </span>
                        {getStatusBadge(c.status)}
                      </div>
                      <div style={{ fontSize: tokens.fontSize.base, fontWeight: 700, color: tokens.colors.text, marginTop: tokens.spacing[1] }}>
                        {c.category}
                      </div>
                    </div>
                    <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textSubtle }}>
                      Filed on {createdDate}
                    </div>
                  </div>

                  {c.bookingId && (
                    <div style={{ marginBottom: tokens.spacing[2] }}>
                      <Badge variant="info">
                        Booking #{c.bookingId?.bookingNumber || (typeof c.bookingId === 'string' ? c.bookingId : 'Linked')}
                      </Badge>
                    </div>
                  )}

                  <p style={{ fontSize: tokens.fontSize.sm, color: tokens.colors.textSecondary, lineHeight: 1.55, margin: 0 }}>
                    {c.description}
                  </p>

                  {c.resolutionNotes && (
                    <div
                      style={{
                        marginTop: tokens.spacing[3],
                        fontSize: tokens.fontSize.xs,
                        color: tokens.colors.successText,
                        backgroundColor: tokens.colors.successBg,
                        border: `1px solid ${tokens.colors.successBorder}`,
                        padding: `${tokens.spacing[2]} ${tokens.spacing[3]}`,
                        borderRadius: tokens.radius.sm,
                      }}
                    >
                      <strong>Vitlojas admin response:</strong> {c.resolutionNotes}
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </Card>

      {/* File New Complaint Modal */}
      <Modal
        open={showNewComplaintModal}
        onClose={() => !submitting && setShowNewComplaintModal(false)}
        title="Report customer or booking issue"
        description="Submit a dispute with supporting details or proof for administrative review"
        size="md"
      >
        <form
          ref={formRef}
          noValidate
          onSubmit={handleSubmitComplaint}
          style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}
        >
          <Select
            label="Complaint category"
            required
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            options={COMPLAINT_CATEGORIES.map((cat) => ({ value: cat, label: cat }))}
          />

          <Select
            label="Related booking (optional)"
            value={selectedBookingId}
            onChange={(e) => setSelectedBookingId(e.target.value)}
            options={[
              { value: '', label: 'General issue / no specific booking' },
              ...reportableTargets.map((t) => ({
                value: t.bookingId,
                label: `#${t.bookingNumber} • ${t.targetUser?.name || 'Customer'} • ${t.serviceName} (${t.bookingDate})`,
              })),
            ]}
          />

          {selectedTarget && (
            <div
              style={{
                backgroundColor: tokens.colors.surfaceSubtle,
                padding: tokens.spacing[3],
                borderRadius: tokens.radius.md,
                border: `1px solid ${tokens.colors.border}`,
                fontSize: tokens.fontSize.xs,
              }}
            >
              <div style={{ color: tokens.colors.text }}>
                <strong>Customer:</strong> {selectedTarget.targetUser?.name} ({selectedTarget.targetUser?.phone})
              </div>
              <div style={{ color: tokens.colors.textMuted, marginTop: '2px' }}>
                Service: {selectedTarget.serviceName} • Status: {selectedTarget.status}
              </div>
            </div>
          )}

          {category.toLowerCase().includes('pay') && (
            <div
              style={{
                backgroundColor: tokens.colors.warningBg,
                padding: tokens.spacing[3],
                borderRadius: tokens.radius.md,
                border: `1px solid ${tokens.colors.warningBorder}`,
              }}
            >
              <Input
                id="claimed-amount"
                label="Amount claimed unpaid (₹)"
                type="number"
                inputMode="numeric"
                min={1}
                placeholder="e.g. 450"
                value={claimedAmount}
                onChange={(e) => {
                  setClaimedAmount(e.target.value);
                  if (fieldErrors.claimedAmount) {
                    setFieldErrors((prev) => ({ ...prev, claimedAmount: undefined }));
                  }
                }}
                error={fieldErrors.claimedAmount}
              />
              <div
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: tokens.spacing[1],
                  fontSize: tokens.fontSize.xs,
                  color: tokens.colors.warningText,
                  marginTop: tokens.spacing[2],
                }}
              >
                <Info size={14} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
                <span>
                  Submitting a claim does not automatically adjust balances. Admin verifies with payment records.
                </span>
              </div>
            </div>
          )}

          <div className="ui-field">
            <label htmlFor="complaint-description" className="ui-label">
              Description of the issue
              <span className="ui-label__req" aria-hidden="true"> *</span>
            </label>
            <textarea
              id="complaint-description"
              name="complaint-description"
              rows={4}
              placeholder="Describe what happened, patient communication, or payment details..."
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                if (fieldErrors.description) {
                  setFieldErrors((prev) => ({ ...prev, description: undefined }));
                }
              }}
              onBlur={() => {
                if (!description.trim()) {
                  setFieldErrors((prev) => ({ ...prev, description: 'Please describe the issue before submitting.' }));
                } else if (description.trim().length < 10) {
                  setFieldErrors((prev) => ({ ...prev, description: 'Please enter at least 10 characters explaining the issue.' }));
                }
              }}
              aria-invalid={fieldErrors.description ? 'true' : undefined}
              aria-describedby={fieldErrors.description ? 'complaint-desc-err' : undefined}
              className={`ui-input${fieldErrors.description ? ' ui-input--error' : ''}`}
              style={{ minHeight: '110px', height: 'auto', padding: tokens.spacing[3], resize: 'vertical' }}
            />
            {fieldErrors.description && (
              <div id="complaint-desc-err" role="alert" className="ui-field-error">
                {fieldErrors.description}
              </div>
            )}
          </div>

          <div className="ui-field">
            <label htmlFor="complaint-attachment" className="ui-label">
              Supporting images or documents (optional, max 3)
            </label>
            <input
              ref={fileInputRef}
              id="complaint-attachment"
              type="file"
              accept="image/*,.pdf"
              disabled={uploadingProof || attachments.length >= 3}
              onChange={handleUploadAttachment}
              style={{ display: 'none' }}
            />
            <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                loading={uploadingProof}
                loadingText="Uploading..."
                disabled={attachments.length >= 3}
                onClick={() => fileInputRef.current?.click()}
                leftIcon={<Upload size={15} aria-hidden="true" />}
              >
                {attachments.length >= 3 ? 'Maximum 3 files attached' : 'Attach image or PDF'}
              </Button>
            </div>

            {attachments.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: tokens.spacing[2], marginTop: tokens.spacing[2] }}>
                {attachments.map((att, idx) => (
                  <span
                    key={idx}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: tokens.spacing[1],
                      fontSize: tokens.fontSize.xs,
                      fontWeight: 600,
                      backgroundColor: tokens.colors.primaryLight,
                      color: tokens.colors.primary,
                      padding: `${tokens.spacing[1]} ${tokens.spacing[3]}`,
                      borderRadius: tokens.radius.full,
                    }}
                  >
                    <Paperclip size={12} aria-hidden="true" />
                    <span>{att.name}</span>
                    <button
                      type="button"
                      aria-label={`Remove ${att.name}`}
                      onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                      style={{
                        border: 'none',
                        background: 'none',
                        color: tokens.colors.dangerText,
                        cursor: 'pointer',
                        padding: '2px',
                        display: 'inline-flex',
                        alignItems: 'center',
                      }}
                    >
                      <X size={13} aria-hidden="true" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: tokens.spacing[2], marginTop: tokens.spacing[2] }}>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setShowNewComplaintModal(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              loading={submitting}
              loadingText="Submitting..."
            >
              Submit complaint
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default ProviderComplaintsPage;
