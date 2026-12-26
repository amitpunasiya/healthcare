import React, { useEffect, useRef, useState } from 'react';
import adminApi from '../api/adminClient';
import {
  CheckCircle2,
  XCircle,
  FileText,
  Eye,
  Mail,
  Phone,
  FlaskConical,
  GraduationCap,
  FolderOpen,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';
import { DocumentViewerModal } from '../components/DocumentViewerModal';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Modal,
  SkeletonCard,
  focusFirstInvalidField,
  useToast,
} from '../components/ui';
import type { BadgeVariant } from '../components/ui';
import { tokens } from '../theme/tokens';

export const VerificationQueuePage: React.FC = () => {
  const toast = useToast();
  const rejectFormRef = useRef<HTMLFormElement>(null);
  const rejectTextareaRef = useRef<HTMLTextAreaElement>(null);

  const [pendingList, setPendingList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');

  const [approveTargetUserId, setApproveTargetUserId] = useState<string | null>(null);
  const [approving, setApproving] = useState(false);

  const [rejectionModalUser, setRejectionModalUser] = useState<any | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [rejectionError, setRejectionError] = useState('');
  const [rejectSubmitting, setRejectSubmitting] = useState(false);

  const [selectedDocModal, setSelectedDocModal] = useState<{
    docId: string;
    docType: string;
    originalName?: string;
    mimeType?: string;
  } | null>(null);

  const fetchPendingQueue = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.get('/verifications/pending');
      if (res.data.success) {
        setPendingList(res.data.pendingVerifications || []);
      }
    } catch (err: any) {
      console.error('Failed to load pending queue', err);
      setError(err.response?.data?.message || 'Failed to load pending verification queue.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPendingQueue();
  }, []);

  const handleConfirmApproveUser = async () => {
    if (!approveTargetUserId) return;
    setApproving(true);
    try {
      const res = await adminApi.patch(`/verifications/${approveTargetUserId}`, {
        status: 'VERIFIED',
      });
      if (res.data.success) {
        toast.success('Healthcare account verified and approved.');
        setApproveTargetUserId(null);
        fetchPendingQueue();
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Verification approval failed.');
    } finally {
      setApproving(false);
    }
  };

  const handleRejectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectionModalUser) return;

    const trimmed = rejectionReason.trim();
    if (!trimmed) {
      setRejectionError('Enter a clear rejection reason so the applicant knows what to fix.');
      window.setTimeout(() => focusFirstInvalidField(rejectFormRef.current, ['rejectionReason']), 0);
      return;
    }

    setRejectionError('');
    setRejectSubmitting(true);
    try {
      const res = await adminApi.patch(`/verifications/${rejectionModalUser.user._id}`, {
        status: 'REJECTED',
        rejectionReason: trimmed,
      });
      if (res.data.success) {
        toast.success('Applicant rejected and notified.');
        setRejectionModalUser(null);
        setRejectionReason('');
        fetchPendingQueue();
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Rejection failed.');
    } finally {
      setRejectSubmitting(false);
    }
  };

  const handleVerifyDocument = async (docId: string, status: 'VERIFIED' | 'REJECTED', reason?: string) => {
    try {
      const res = await adminApi.post(`/admin/verify-document/${docId}`, {
        status,
        rejectionReason: reason,
      });
      if (res.data.success) {
        toast.success(`Document ${status === 'VERIFIED' ? 'verified' : 'rejected'}.`);
        setSelectedDocModal(null);
        fetchPendingQueue();
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Document verification update failed.');
    }
  };

  const filteredQueue = pendingList.filter((item) => {
    if (categoryFilter === 'ALL') return true;
    const role = item.user?.role;
    const catName = (item.profile?.category?.name || '').toLowerCase();
    const catSlug = (item.profile?.category?.slug || '').toLowerCase();

    if (categoryFilter === 'LAB_TEST') return role === 'LAB';
    if (categoryFilter === 'PHYSIOTHERAPY') return catSlug.includes('physio') || catName.includes('physio');
    if (categoryFilter === 'OCCUPATIONAL_THERAPY') return catSlug.includes('occupational') || catName.includes('occupational');
    if (categoryFilter === 'ELDER_CARE') return catSlug.includes('elder') || catName.includes('elder');

    return true;
  });

  const renderDocRow = (docObj: any, label: string) => {
    if (!docObj) {
      return (
        <div
          key={label}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: tokens.spacing[2],
            padding: `${tokens.spacing[2]} ${tokens.spacing[3]}`,
            backgroundColor: tokens.colors.surfaceSubtle,
            borderRadius: tokens.radius.sm,
            fontSize: tokens.fontSize.xs,
            color: tokens.colors.textMuted,
          }}
        >
          <FileText size={14} strokeWidth={2} aria-hidden="true" />
          <span>{label}:</span>
          <em>Not provided</em>
        </div>
      );
    }

    const docId = typeof docObj === 'object' ? docObj._id : docObj;
    const docStatus = typeof docObj === 'object' ? docObj.status : 'UNDER_REVIEW';
    const docName = typeof docObj === 'object' ? docObj.originalName || label : label;
    const isRejected = docStatus === 'REJECTED';
    const isVerified = docStatus === 'VERIFIED';
    const badgeVariant: BadgeVariant = isVerified ? 'success' : isRejected ? 'danger' : 'info';

    return (
      <div
        key={docId}
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          padding: `${tokens.spacing[2]} ${tokens.spacing[3]}`,
          backgroundColor: isVerified
            ? tokens.colors.successBg
            : isRejected
            ? tokens.colors.dangerBg
            : tokens.colors.infoBg,
          border: `1px solid ${
            isVerified
              ? tokens.colors.successBorder
              : isRejected
              ? tokens.colors.dangerBorder
              : tokens.colors.infoBorder
          }`,
          borderRadius: tokens.radius.sm,
          fontSize: tokens.fontSize.sm,
          gap: tokens.spacing[2],
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], minWidth: 0, flex: 1 }}>
          <FileText
            size={16}
            strokeWidth={2}
            color={isVerified ? tokens.colors.success : isRejected ? tokens.colors.danger : tokens.colors.info}
            aria-hidden="true"
          />
          <span
            style={{
              fontWeight: 600,
              color: tokens.colors.text,
              whiteSpace: 'nowrap',
              textOverflow: 'ellipsis',
              overflow: 'hidden',
            }}
          >
            {label} ({docName})
          </span>
        </div>

        <div style={{ display: 'flex', gap: tokens.spacing[2], alignItems: 'center' }}>
          <Badge variant={badgeVariant}>{docStatus}</Badge>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setSelectedDocModal({ docId, docType: label, originalName: docName })}
            leftIcon={<Eye size={14} strokeWidth={2} />}
          >
            Inspect
          </Button>
        </div>
      </div>
    );
  };

  const tabs = [
    { key: 'ALL', label: `All Categories (${pendingList.length})` },
    { key: 'PHYSIOTHERAPY', label: 'Physiotherapy' },
    { key: 'OCCUPATIONAL_THERAPY', label: 'Occupational Therapy' },
    { key: 'LAB_TEST', label: 'Laboratory Test' },
    { key: 'ELDER_CARE', label: 'Elder Care' },
  ];

  return (
    <div className="admin-page-container">
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Document Verification Queue</h1>
          <p className="admin-page-subtitle">
            Inspect degrees, identity documents, and lab certificates before approving applicants.
          </p>
        </div>

        <div role="tablist" aria-label="Filter applications by category" className="admin-tabs">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={categoryFilter === tab.key}
              onClick={() => setCategoryFilter(tab.key)}
              className={`admin-tab ${categoryFilter === tab.key ? 'admin-tab--active' : ''}`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}>
          {[1, 2].map((i) => (
            <SkeletonCard key={i} lines={4} />
          ))}
        </div>
      ) : error ? (
        <EmptyState
          variant="error"
          title="Unable to load verification queue"
          description={error}
          actionLabel="Retry Loading Queue"
          onAction={fetchPendingQueue}
        />
      ) : filteredQueue.length === 0 ? (
        <EmptyState
          icon={<ShieldCheck size={24} strokeWidth={2} color={tokens.colors.success} />}
          title="No pending applications"
          description="All submitted applications in this category have been processed."
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}>
          {filteredQueue.map((item) => {
            const u = item.user;
            const p = item.profile || {};
            const isLab = u.role === 'LAB';

            return (
              <Card key={u._id} padding="lg">
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    flexWrap: 'wrap',
                    gap: tokens.spacing[4],
                    marginBottom: tokens.spacing[4],
                    paddingBottom: tokens.spacing[4],
                    borderBottom: `1px solid ${tokens.colors.border}`,
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], flexWrap: 'wrap', marginBottom: tokens.spacing[2] }}>
                      <Badge variant="warning">{u.role}</Badge>
                      {p.category?.name ? <Badge variant="info">Category: {p.category.name}</Badge> : null}
                    </div>
                    <h2 style={{ fontSize: tokens.fontSize.lg, fontWeight: 700, color: tokens.colors.text, margin: 0 }}>
                      {p.fullName || p.labName || p.clinicName || 'Applicant'}
                    </h2>
                    <div
                      style={{
                        color: tokens.colors.textMuted,
                        fontSize: tokens.fontSize.sm,
                        marginTop: tokens.spacing[1],
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: tokens.spacing[3],
                      }}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <Mail size={14} strokeWidth={2} aria-hidden="true" /> {u.email}
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <Phone size={14} strokeWidth={2} aria-hidden="true" /> {u.phone}
                      </span>
                      <span>
                        Registered: {new Date(u.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                      </span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
                    <Button
                      variant="primary"
                      onClick={() => setApproveTargetUserId(u._id)}
                      leftIcon={<CheckCircle2 size={16} strokeWidth={2} />}
                    >
                      Verify & Approve Account
                    </Button>
                    <Button
                      variant="danger"
                      onClick={() => {
                        setRejectionModalUser(item);
                        setRejectionReason('');
                        setRejectionError('');
                      }}
                      leftIcon={<XCircle size={16} strokeWidth={2} />}
                    >
                      Reject Account
                    </Button>
                  </div>
                </div>

                {item.registrationBreakdown ? (
                  <Card variant="subtle" padding="sm" style={{ marginBottom: tokens.spacing[4] }}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: tokens.spacing[2],
                        marginBottom: tokens.spacing[2],
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 700, fontSize: tokens.fontSize.sm, color: tokens.colors.text }}>
                          Registration Completion:
                        </span>
                        <Badge
                          variant={
                            item.registrationBreakdown.progressPercentage >= 80
                              ? 'success'
                              : item.registrationBreakdown.progressPercentage >= 50
                              ? 'warning'
                              : 'danger'
                          }
                        >
                          {item.registrationBreakdown.progressPercentage}%
                        </Badge>
                        <span style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
                          Status: {item.registrationBreakdown.status}
                        </span>
                      </div>
                      <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
                        Last activity:{' '}
                        {new Date(item.registrationBreakdown.lastActivityAt).toLocaleString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </div>
                    </div>

                    <div
                      style={{
                        height: '8px',
                        backgroundColor: tokens.colors.border,
                        borderRadius: tokens.radius.full,
                        overflow: 'hidden',
                        marginBottom: tokens.spacing[3],
                      }}
                    >
                      <div
                        style={{
                          height: '100%',
                          width: `${item.registrationBreakdown.progressPercentage}%`,
                          backgroundColor:
                            item.registrationBreakdown.progressPercentage >= 80
                              ? tokens.colors.success
                              : item.registrationBreakdown.progressPercentage >= 50
                              ? tokens.colors.warning
                              : tokens.colors.danger,
                        }}
                      />
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: tokens.spacing[2], alignItems: 'center' }}>
                      <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.textSecondary }}>
                        Sections:
                      </span>
                      {['PERSONAL', 'PROFESSIONAL', 'DOCUMENTS', 'BANK', 'SUBMISSION'].map((sec) => {
                        const isDone = item.registrationBreakdown.completedSections?.includes(sec);
                        return (
                          <Badge key={sec} variant={isDone ? 'success' : 'neutral'} hideIcon>
                            {isDone ? 'Done: ' : 'Pending: '}
                            {sec}
                          </Badge>
                        );
                      })}
                    </div>

                    {item.registrationBreakdown.missingRequirements?.length > 0 ? (
                      <div style={{ marginTop: tokens.spacing[2], fontSize: tokens.fontSize.xs, color: tokens.colors.warningText }}>
                        <strong>Missing Items:</strong> {item.registrationBreakdown.missingRequirements.join(', ')}
                      </div>
                    ) : null}

                    {item.registrationBreakdown.rejectedDocuments?.length > 0 ? (
                      <div style={{ marginTop: tokens.spacing[1], fontSize: tokens.fontSize.xs, color: tokens.colors.dangerText }}>
                        <strong>Rejected Documents:</strong>{' '}
                        {item.registrationBreakdown.rejectedDocuments
                          .map((d: any) => `${d.documentType}: "${d.rejectionReason}"`)
                          .join('; ')}
                      </div>
                    ) : null}
                  </Card>
                ) : null}

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: tokens.spacing[4] }}>
                  <Card variant="subtle" padding="md">
                    <h3
                      style={{
                        fontSize: tokens.fontSize.sm,
                        fontWeight: 700,
                        color: tokens.colors.text,
                        marginBottom: tokens.spacing[3],
                        display: 'flex',
                        alignItems: 'center',
                        gap: tokens.spacing[2],
                        textTransform: 'uppercase',
                        letterSpacing: '0.04em',
                      }}
                    >
                      {isLab ? (
                        <FlaskConical size={16} strokeWidth={2} aria-hidden="true" />
                      ) : (
                        <GraduationCap size={16} strokeWidth={2} aria-hidden="true" />
                      )}
                      {isLab ? 'Diagnostic Laboratory Info' : 'Education & Experience'}
                    </h3>

                    {isLab ? (
                      <div style={{ fontSize: tokens.fontSize.sm, display: 'flex', flexDirection: 'column', gap: tokens.spacing[2] }}>
                        <div><strong>Lab Name:</strong> {p.labName}</div>
                        <div><strong>License/Cert #:</strong> {p.labCertNumber || 'Not specified'}</div>
                        <div><strong>Owner Name:</strong> {p.ownerFullName || p.contactPerson}</div>
                        <div><strong>DMLT Qualification:</strong> {p.dmltQualification || 'DMLT Practitioner'} (Cert #: {p.dmltCertNumber || 'N/A'})</div>
                        <div><strong>Lab Address:</strong> {p.addressLine1}, {p.city}, {p.district ? `${p.district}, ` : ''}{p.state} - {p.pincode}</div>
                      </div>
                    ) : (
                      <div style={{ fontSize: tokens.fontSize.sm, display: 'flex', flexDirection: 'column', gap: tokens.spacing[2] }}>
                        <div><strong>College / University:</strong> {p.education?.collegeName || 'N/A'} (Student ID: {p.education?.studentIdNumber || 'N/A'})</div>
                        <div><strong>Course & Status:</strong> {p.education?.courseName || p.qualification} ({p.education?.courseStatus === 'CURRENTLY_STUDYING' ? 'Currently Studying' : 'Completed'})</div>
                        <div><strong>Total Experience:</strong> {p.experienceValue || p.experienceYears || 0} {p.experienceType || 'Years'}</div>
                        {p.isNurse ? (
                          <div style={{ color: tokens.colors.successText, fontWeight: 700, display: 'flex', alignItems: 'center', gap: tokens.spacing[1] }}>
                            <Stethoscope size={15} strokeWidth={2} aria-hidden="true" />
                            <span>
                              Certified Nurse (Qualification: {p.nursingDetails?.qualification || 'N/A'}, Reg #: {p.nursingDetails?.registrationNumber || 'N/A'})
                            </span>
                          </div>
                        ) : null}

                        {Array.isArray(p.experienceWorkplaces) && p.experienceWorkplaces.length > 0 ? (
                          <div style={{ marginTop: tokens.spacing[2], paddingTop: tokens.spacing[2], borderTop: `1px dashed ${tokens.colors.borderStrong}` }}>
                            <strong style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>Workplace History:</strong>
                            {p.experienceWorkplaces.map((wp: any, wIdx: number) => (
                              <div key={wIdx} style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textSecondary, marginTop: '4px' }}>
                                {wp.facilityName} ({wp.fromYear} - {wp.toYear})
                              </div>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    )}
                  </Card>

                  <Card variant="subtle" padding="md">
                    <h3
                      style={{
                        fontSize: tokens.fontSize.sm,
                        fontWeight: 700,
                        color: tokens.colors.text,
                        marginBottom: tokens.spacing[3],
                        display: 'flex',
                        alignItems: 'center',
                        gap: tokens.spacing[2],
                        textTransform: 'uppercase',
                        letterSpacing: '0.04em',
                      }}
                    >
                      <FolderOpen size={16} strokeWidth={2} aria-hidden="true" />
                      Mandatory Category Documents
                    </h3>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[2] }}>
                      {isLab ? (
                        <>
                          {renderDocRow(p.labCertDocId, 'Laboratory Registration Certificate')}
                          {renderDocRow(p.ownerAadhaarDocId, 'Owner Aadhaar Card')}
                          {renderDocRow(p.ownerPanDocId, 'Owner PAN Card')}
                          {renderDocRow(p.dmltCertDocId, 'DMLT Qualification Certificate')}
                        </>
                      ) : (
                        <>
                          {renderDocRow(p.selfieDocId || p.profilePhotoDocId, 'Provider Live Selfie')}
                          {p.education?.courseStatus === 'CURRENTLY_STUDYING'
                            ? renderDocRow(p.studentIdDocId, 'College / Student ID Card')
                            : renderDocRow(p.degreeDocId, 'Degree / Diploma Certificate')}
                          {renderDocRow(p.aadhaarDocId, 'Aadhaar Card Document')}
                          {renderDocRow(p.panDocId, 'PAN Card Document')}
                          {p.isNurse ? (
                            <>
                              {renderDocRow(p.nursingDetails?.degreeDocId, 'Nursing Degree / Diploma')}
                              {renderDocRow(p.nursingDetails?.registrationDocId, 'Nursing Registration Certificate')}
                            </>
                          ) : null}
                          {Array.isArray(p.experienceWorkplaces)
                            ? p.experienceWorkplaces.map((wp: any, wIdx: number) =>
                                renderDocRow(wp.certificateDocId, `Workplace #${wIdx + 1} (${wp.facilityName}) Certificate`)
                              )
                            : null}
                        </>
                      )}
                    </div>
                  </Card>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {selectedDocModal ? (
        <DocumentViewerModal
          docId={selectedDocModal.docId}
          docType={selectedDocModal.docType}
          originalName={selectedDocModal.originalName}
          onClose={() => setSelectedDocModal(null)}
          onVerify={(docId) => handleVerifyDocument(docId, 'VERIFIED')}
          onReject={(docId, reason) => handleVerifyDocument(docId, 'REJECTED', reason)}
        />
      ) : null}

      <ConfirmDialog
        open={Boolean(approveTargetUserId)}
        onClose={() => setApproveTargetUserId(null)}
        onConfirm={handleConfirmApproveUser}
        loading={approving}
        confirmVariant="primary"
        confirmLabel="Verify & Approve"
        title="Approve healthcare account?"
        message="This applicant will be marked VERIFIED and allowed to receive bookings immediately."
      />

      <Modal
        open={Boolean(rejectionModalUser)}
        onClose={() => {
          if (!rejectSubmitting) {
            setRejectionModalUser(null);
            setRejectionReason('');
            setRejectionError('');
          }
        }}
        title="Reject Application"
        description={
          rejectionModalUser
            ? `Specify rejection reason for ${rejectionModalUser.profile?.fullName || rejectionModalUser.profile?.labName || 'applicant'}`
            : undefined
        }
        size="sm"
        initialFocusRef={rejectTextareaRef}
      >
        <form ref={rejectFormRef} onSubmit={handleRejectSubmit} noValidate>
          <div className="form-group">
            <label htmlFor="rejectionReasonInput" className="form-label">
              Rejection Reason <span style={{ color: tokens.colors.danger }}>*</span>
            </label>
            <textarea
              ref={rejectTextareaRef}
              id="rejectionReasonInput"
              name="rejectionReason"
              rows={3}
              required
              aria-invalid={Boolean(rejectionError) || undefined}
              value={rejectionReason}
              onChange={(e) => {
                setRejectionReason(e.target.value);
                if (rejectionError && e.target.value.trim()) setRejectionError('');
              }}
              className="form-textarea"
              placeholder="e.g., Mandatory degree and identity documents missing or blurry."
            />
            {rejectionError ? (
              <div role="alert" className="ui-field__error" style={{ marginTop: tokens.spacing[1] }}>
                {rejectionError}
              </div>
            ) : null}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: tokens.spacing[3], marginTop: tokens.spacing[4] }}>
            <Button
              type="button"
              variant="secondary"
              disabled={rejectSubmitting}
              onClick={() => {
                setRejectionModalUser(null);
                setRejectionReason('');
                setRejectionError('');
              }}
            >
              Cancel
            </Button>
            <Button type="submit" variant="danger" loading={rejectSubmitting} loadingText="Rejecting...">
              Confirm Rejection
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
