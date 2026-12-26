import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  Eye,
  Phone,
  PlusCircle,
  ShieldCheck,
  Upload,
  Users,
} from 'lucide-react';
import api from '../api/client';
import { getProviderPhotoUrl } from '../utils/photoUtils';
import { DocumentViewerModal } from '../components/DocumentViewerModal';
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

export const ProviderTeamPage: React.FC = () => {
  const navigate = useNavigate();
  const toast = useToast();
  const formRef = useRef<HTMLFormElement>(null);

  const [members, setMembers] = useState<any[]>([]);
  const [summary, setSummary] = useState({
    totalMembers: 0,
    activeMembers: 0,
    verifiedMembers: 0,
    pendingMembers: 0,
    maxLimit: 10,
    canAddMore: true,
  });
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [viewerDoc, setViewerDoc] = useState<{
    docId: string;
    docType: string;
    originalName: string;
    mimeType?: string;
  } | null>(null);

  const [showModal, setShowModal] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [gender, setGender] = useState<'MALE' | 'FEMALE' | 'OTHER'>('MALE');
  const [category, setCategory] = useState('Physiotherapy');
  const [qualification, setQualification] = useState('');
  const [experienceYears, setExperienceYears] = useState('2');
  const [specialization, setSpecialization] = useState('');
  const [photoDocId, setPhotoDocId] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [qualDocId, setQualDocId] = useState('');
  const [idProofDocId, setIdProofDocId] = useState('');
  const [uploadingField, setUploadingField] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const loadTeam = useCallback(async () => {
    setErrorMsg(null);
    try {
      const res = await api.get('/providers/team');
      if (res.data?.success) {
        setMembers(res.data.members || []);
        if (res.data.summary) setSummary(res.data.summary);
      }
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || 'Failed to load team members. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTeam();
  }, [loadTeam]);

  const handleUploadAsset = async (
    file: File,
    docType: 'TEAM_PHOTO' | 'TEAM_QUALIFICATION' | 'TEAM_ID_PROOF'
  ) => {
    setUploadingField(docType);
    try {
      const fd = new FormData();
      fd.append('document', file);
      fd.append('documentType', docType);
      const res = await api.post('/documents/upload', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const doc = res.data?.document;
      const docId = doc?.docId || doc?.id || doc?._id;
      if (docId) {
        if (docType === 'TEAM_PHOTO') {
          setPhotoDocId(docId);
          setPhotoUrl(doc.photoUrl || `/api/v1/documents/profile-photo/${docId}`);
          setFieldErrors((prev) => {
            const next = { ...prev };
            delete next.photoDocId;
            return next;
          });
        } else if (docType === 'TEAM_QUALIFICATION') {
          setQualDocId(docId);
        } else {
          setIdProofDocId(docId);
        }
        toast.success('File uploaded successfully.');
      } else {
        toast.error('Document upload completed without a valid document ID.');
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'File upload failed.');
    } finally {
      setUploadingField(null);
    }
  };

  const validateMemberForm = () => {
    const errs: Record<string, string> = {};
    const cleanPhone = phone.replace(/\D/g, '').slice(-10);
    if (!fullName.trim()) errs.fullName = 'Full name is required.';
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      errs.phone = 'Enter a valid 10-digit Indian mobile number.';
    }
    if (!qualification.trim()) errs.qualification = 'Qualification is required.';
    if (!photoDocId) errs.photoDocId = 'Individual profile photograph is required.';
    setFieldErrors(errs);
    return errs;
  };

  const handleCreateMember = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = validateMemberForm();
    if (Object.keys(errs).length > 0) {
      focusFirstInvalidField(formRef.current, [
        'team-photo-input',
        'team-full-name',
        'team-phone',
        'team-qualification',
      ]);
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post('/providers/team', {
        fullName: fullName.trim(),
        phone: phone.trim(),
        gender,
        category,
        qualification: qualification.trim(),
        experienceYears: Number(experienceYears) || 0,
        specialization: specialization.trim(),
        photoDocId,
        qualificationDocIds: qualDocId ? [qualDocId] : [],
        idProofDocId: idProofDocId || undefined,
      });
      if (res.data?.success) {
        setShowModal(false);
        setFullName('');
        setPhone('');
        setQualification('');
        setSpecialization('');
        setPhotoDocId('');
        setPhotoUrl('');
        setQualDocId('');
        setIdProofDocId('');
        setFieldErrors({});
        await loadTeam();
        toast.success(res.data.message || 'Team member submitted for verification.');
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Could not add team member.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (memberId: string, nextActive: boolean) => {
    setTogglingId(memberId);
    try {
      const res = await api.patch(`/providers/team/${memberId}/status`, { isActive: nextActive });
      if (res.data?.success) {
        await loadTeam();
        toast.success(res.data.message || 'Team member status updated.');
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Could not update member status.');
    } finally {
      setTogglingId(null);
    }
  };

  const renderBadge = (status: string) => {
    if (status === 'VERIFIED') return <Badge variant="success">Verified</Badge>;
    if (status === 'REJECTED') return <Badge variant="danger">Rejected</Badge>;
    return <Badge variant="warning">Pending verification</Badge>;
  };

  return (
    <div className="vit-page" style={{ maxWidth: '1040px' }}>
      {/* Top Bar */}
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
            aria-label="Back to profile menu"
            onClick={() => navigate('/provider/menu')}
          >
            <ArrowLeft size={18} aria-hidden="true" />
          </button>
          <div>
            <div className="vit-eyebrow">Practice staff management</div>
            <h1 className="vit-h1">Healthcare Team</h1>
          </div>
        </div>

        <Button
          type="button"
          variant="primary"
          size="md"
          data-testid="add-team-member-btn"
          disabled={!summary.canAddMore}
          onClick={() => {
            setFieldErrors({});
            setShowModal(true);
          }}
          leftIcon={<PlusCircle size={16} aria-hidden="true" />}
        >
          Add team member ({summary.activeMembers}/{summary.maxLimit})
        </Button>
      </div>

      {/* Summary Stats Card */}
      <Card padding="lg" style={{ marginBottom: tokens.spacing[6] }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], marginBottom: tokens.spacing[2] }}>
          <Users size={20} color={tokens.colors.primary} aria-hidden="true" />
          <h2 className="vit-h2">Up to {summary.maxLimit} healthcare specialists</h2>
        </div>
        <p style={{ margin: `0 0 ${tokens.spacing[4]}`, fontSize: tokens.fontSize.sm, color: tokens.colors.textMuted, lineHeight: 1.55 }}>
          Add verified physiotherapists, occupational therapists, or elder care professionals with individual photographs and credentials. Verified staff can be assigned directly to patient visits.
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: tokens.spacing[3] }}>
          <div
            style={{
              backgroundColor: tokens.colors.primaryLight,
              borderRadius: tokens.radius.md,
              padding: tokens.spacing[3],
              border: `1px solid ${tokens.colors.primaryBorder}`,
            }}
          >
            <div className="vit-eyebrow" style={{ color: tokens.colors.primary }}>Total team</div>
            <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, color: tokens.colors.text, marginTop: '2px' }}>
              {summary.totalMembers}
            </div>
          </div>

          <div
            style={{
              backgroundColor: tokens.colors.successBg,
              borderRadius: tokens.radius.md,
              padding: tokens.spacing[3],
              border: `1px solid ${tokens.colors.successBorder}`,
            }}
          >
            <div className="vit-eyebrow" style={{ color: tokens.colors.successText }}>Verified and assignable</div>
            <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, color: tokens.colors.successText, marginTop: '2px' }}>
              {summary.verifiedMembers}
            </div>
          </div>

          <div
            style={{
              backgroundColor: tokens.colors.warningBg,
              borderRadius: tokens.radius.md,
              padding: tokens.spacing[3],
              border: `1px solid ${tokens.colors.warningBorder}`,
            }}
          >
            <div className="vit-eyebrow" style={{ color: tokens.colors.warningText }}>Pending approval</div>
            <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, color: tokens.colors.warningText, marginTop: '2px' }}>
              {summary.pendingMembers}
            </div>
          </div>
        </div>
      </Card>

      {loading ? (
        <div className="vit-grid vit-grid--2">
          <SkeletonCard lines={3} />
          <SkeletonCard lines={3} />
        </div>
      ) : errorMsg ? (
        <EmptyState
          variant="error"
          title="Could not load team members"
          description={errorMsg}
          actionLabel="Try again"
          onAction={loadTeam}
        />
      ) : members.length === 0 ? (
        <EmptyState
          variant="empty"
          icon={<Users size={28} aria-hidden="true" />}
          title="No team members added yet"
          description={`Add up to ${summary.maxLimit} healthcare specialists under your practice.`}
          actionLabel="Add first team member"
          onAction={() => setShowModal(true)}
        />
      ) : (
        <div className="vit-grid vit-grid--2">
          {members.map((m) => {
            const pUrl = getProviderPhotoUrl(m.photo);
            return (
              <Card
                key={m._id}
                padding="md"
                data-testid="team-member-card"
                style={{ opacity: m.isActive ? 1 : 0.72 }}
              >
                <div style={{ display: 'flex', gap: tokens.spacing[3], alignItems: 'center' }}>
                  <div
                    style={{
                      width: '60px',
                      height: '60px',
                      borderRadius: tokens.radius.full,
                      overflow: 'hidden',
                      backgroundColor: tokens.colors.primaryLight,
                      border: `2px solid ${tokens.colors.primary}`,
                      flexShrink: 0,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {pUrl ? (
                      <img src={pUrl} alt={m.fullName} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    ) : (
                      <strong style={{ color: tokens.colors.primary, fontSize: tokens.fontSize.lg }}>
                        {m.fullName?.charAt(0)}
                      </strong>
                    )}
                  </div>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: tokens.fontSize.base, color: tokens.colors.text }}>
                      {m.fullName}
                    </div>
                    <div style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.primary }}>
                      {m.category}
                    </div>
                    <div
                      style={{
                        fontSize: tokens.fontSize.xs,
                        color: tokens.colors.textSecondary,
                        marginTop: '2px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: tokens.spacing[1],
                      }}
                    >
                      <Award size={12} aria-hidden="true" />
                      <span>{m.qualification} | {m.experienceYears} yrs exp</span>
                    </div>
                    <div
                      style={{
                        fontSize: tokens.fontSize.xs,
                        color: tokens.colors.textMuted,
                        display: 'flex',
                        alignItems: 'center',
                        gap: tokens.spacing[1],
                      }}
                    >
                      <Phone size={11} aria-hidden="true" />
                      <span>+91 {m.phone} • {m.gender}</span>
                    </div>
                  </div>
                </div>

                {m.specialization && (
                  <div
                    style={{
                      fontSize: tokens.fontSize.xs,
                      color: tokens.colors.textSecondary,
                      marginTop: tokens.spacing[3],
                      backgroundColor: tokens.colors.surfaceSubtle,
                      padding: `${tokens.spacing[2]} ${tokens.spacing[3]}`,
                      borderRadius: tokens.radius.sm,
                    }}
                  >
                    Specialization: <strong>{m.specialization}</strong>
                  </div>
                )}

                {m.rejectionReason && (
                  <div
                    style={{
                      fontSize: tokens.fontSize.xs,
                      color: tokens.colors.dangerText,
                      fontWeight: 600,
                      marginTop: tokens.spacing[2],
                      backgroundColor: tokens.colors.dangerBg,
                      padding: `${tokens.spacing[2]} ${tokens.spacing[3]}`,
                      borderRadius: tokens.radius.sm,
                    }}
                  >
                    Rejection reason: {m.rejectionReason}
                  </div>
                )}

                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginTop: tokens.spacing[3],
                    paddingTop: tokens.spacing[3],
                    borderTop: `1px solid ${tokens.colors.border}`,
                    flexWrap: 'wrap',
                    gap: tokens.spacing[2],
                  }}
                >
                  {renderBadge(m.verificationStatus)}

                  <div style={{ display: 'flex', gap: tokens.spacing[2], alignItems: 'center', flexWrap: 'wrap' }}>
                    {Array.isArray(m.qualificationDocIds) && m.qualificationDocIds[0]?._id && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          setViewerDoc({
                            docId: m.qualificationDocIds[0]._id,
                            docType: `${m.fullName} — Qualification Certificate`,
                            originalName: m.qualificationDocIds[0].originalName || 'certificate',
                            mimeType: m.qualificationDocIds[0].mimeType,
                          })
                        }
                        leftIcon={<Eye size={13} aria-hidden="true" />}
                      >
                        Cert
                      </Button>
                    )}

                    {m.idProofDocId?._id && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          setViewerDoc({
                            docId: m.idProofDocId._id,
                            docType: `${m.fullName} — ID Proof`,
                            originalName: m.idProofDocId.originalName || 'id-proof',
                            mimeType: m.idProofDocId.mimeType,
                          })
                        }
                        leftIcon={<ShieldCheck size={13} aria-hidden="true" />}
                      >
                        ID
                      </Button>
                    )}

                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      loading={togglingId === m._id}
                      onClick={() => handleToggleStatus(m._id, !m.isActive)}
                    >
                      {m.isActive ? 'Deactivate' : 'Activate'}
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Add Team Member Modal */}
      <Modal
        open={showModal}
        onClose={() => !submitting && setShowModal(false)}
        title="Add healthcare professional"
        description="Submit staff credentials and real photograph for verification"
        size="md"
      >
        <form
          ref={formRef}
          noValidate
          onSubmit={handleCreateMember}
          style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}
        >
          <div className="ui-field">
            <label htmlFor="team-photo-input" className="ui-label">
              Individual profile photograph
              <span className="ui-label__req" aria-hidden="true"> *</span>
            </label>
            <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[3], flexWrap: 'wrap' }}>
              {photoUrl && (
                <img
                  src={getProviderPhotoUrl(photoUrl)!}
                  alt="Team member preview"
                  style={{
                    width: '48px',
                    height: '48px',
                    borderRadius: tokens.radius.full,
                    objectFit: 'cover',
                    border: `2px solid ${tokens.colors.primary}`,
                  }}
                />
              )}
              <input
                id="team-photo-input"
                type="file"
                accept="image/jpeg,image/jpg,image/png,image/webp"
                onChange={(e) => e.target.files?.[0] && handleUploadAsset(e.target.files[0], 'TEAM_PHOTO')}
              />
              {uploadingField === 'TEAM_PHOTO' && (
                <span style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.primary, fontWeight: 600 }}>
                  Uploading...
                </span>
              )}
            </div>
            {fieldErrors.photoDocId && (
              <div role="alert" className="ui-field-error">
                {fieldErrors.photoDocId}
              </div>
            )}
          </div>

          <div className="vit-grid vit-grid--2">
            <Input
              id="team-full-name"
              label="Full name"
              required
              value={fullName}
              onChange={(e) => {
                setFullName(e.target.value);
                if (fieldErrors.fullName) setFieldErrors((p) => ({ ...p, fullName: '' }));
              }}
              placeholder="e.g. Rahul Sharma"
              error={fieldErrors.fullName}
            />
            <Input
              id="team-phone"
              label="Mobile number"
              type="tel"
              inputMode="numeric"
              required
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                if (fieldErrors.phone) setFieldErrors((p) => ({ ...p, phone: '' }));
              }}
              placeholder="10-digit mobile"
              error={fieldErrors.phone}
            />
          </div>

          <div className="vit-grid vit-grid--2">
            <Select
              label="Gender"
              value={gender}
              onChange={(e: any) => setGender(e.target.value)}
              options={[
                { value: 'MALE', label: 'Male' },
                { value: 'FEMALE', label: 'Female' },
                { value: 'OTHER', label: 'Other' },
              ]}
            />
            <Select
              label="Professional category"
              required
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              options={[
                { value: 'Physiotherapy', label: 'Physiotherapy' },
                { value: 'Occupational Therapy', label: 'Occupational Therapy' },
                { value: 'Elder Care', label: 'Elder Care' },
                { value: 'Nursing Care', label: 'Nursing Care' },
              ]}
            />
          </div>

          <div className="vit-grid vit-grid--2">
            <Input
              id="team-qualification"
              label="Qualification"
              required
              value={qualification}
              onChange={(e) => {
                setQualification(e.target.value);
                if (fieldErrors.qualification) setFieldErrors((p) => ({ ...p, qualification: '' }));
              }}
              placeholder="e.g. BPT / MPT / BOT"
              error={fieldErrors.qualification}
            />
            <Input
              label="Experience (years)"
              type="number"
              inputMode="numeric"
              min={0}
              required
              value={experienceYears}
              onChange={(e) => setExperienceYears(e.target.value)}
            />
          </div>

          <Input
            label="Specialization"
            value={specialization}
            onChange={(e) => setSpecialization(e.target.value)}
            placeholder="e.g. Orthopedic Rehab, Stroke Recovery"
          />

          <div className="ui-field">
            <label htmlFor="team-qual-cert" className="ui-label">
              Qualification certificate (PDF or image)
            </label>
            <input
              id="team-qual-cert"
              type="file"
              accept=".pdf,image/jpeg,image/jpg,image/png,image/webp"
              onChange={(e) => e.target.files?.[0] && handleUploadAsset(e.target.files[0], 'TEAM_QUALIFICATION')}
            />
            {qualDocId && (
              <span
                style={{
                  fontSize: tokens.fontSize.xs,
                  color: tokens.colors.successText,
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: tokens.spacing[1],
                  marginTop: tokens.spacing[1],
                }}
              >
                <CheckCircle2 size={13} aria-hidden="true" /> Qualification certificate attached
              </span>
            )}
          </div>

          <div className="ui-field">
            <label htmlFor="team-id-proof" className="ui-label">
              Identity verification document (Aadhaar or PAN)
            </label>
            <input
              id="team-id-proof"
              type="file"
              accept=".pdf,image/jpeg,image/jpg,image/png,image/webp"
              onChange={(e) => e.target.files?.[0] && handleUploadAsset(e.target.files[0], 'TEAM_ID_PROOF')}
            />
            {idProofDocId && (
              <span
                style={{
                  fontSize: tokens.fontSize.xs,
                  color: tokens.colors.successText,
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: tokens.spacing[1],
                  marginTop: tokens.spacing[1],
                }}
              >
                <CheckCircle2 size={13} aria-hidden="true" /> ID proof attached
              </span>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: tokens.spacing[2], marginTop: tokens.spacing[2] }}>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setShowModal(false)}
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
              leftIcon={<Upload size={14} aria-hidden="true" />}
            >
              Submit for verification
            </Button>
          </div>
        </form>
      </Modal>

      {viewerDoc && (
        <DocumentViewerModal
          docId={viewerDoc.docId}
          docType={viewerDoc.docType}
          originalName={viewerDoc.originalName}
          mimeTypeHint={viewerDoc.mimeType}
          onClose={() => setViewerDoc(null)}
        />
      )}
    </div>
  );
};

export default ProviderTeamPage;
