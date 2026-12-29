import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Briefcase,
  Building2,
  Calendar,
  Eye,
  FileCheck2,
  Mail,
  Phone,
  Save,
  ShieldCheck,
  Upload,
  User,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { getProviderPhotoUrl } from '../utils/photoUtils';
import { DocumentViewerModal } from '../components/DocumentViewerModal';
import { tokens } from '../theme/tokens';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  SkeletonCard,
  focusFirstInvalidField,
  useToast,
} from '../components/ui';

export const EmployeeProfilePage: React.FC = () => {
  const { refreshUser } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const formRef = useRef<HTMLFormElement>(null);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [photoUploading, setPhotoUploading] = useState(false);
  const [photoFailed, setPhotoFailed] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const [personalInfo, setPersonalInfo] = useState<any>(null);
  const [professionalInfo, setProfessionalInfo] = useState<any>(null);
  const [documents, setDocuments] = useState<any[]>([]);
  const [employmentInfo, setEmploymentInfo] = useState<any>(null);

  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editDob, setEditDob] = useState('');
  const [editAvailable, setEditAvailable] = useState(true);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [viewerDoc, setViewerDoc] = useState<{
    docId: string;
    docType: string;
    originalName: string;
    mimeType?: string;
  } | null>(null);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await api.get('/employee/profile');
      if (res.data?.success) {
        setPersonalInfo(res.data.personalInfo);
        setPhotoFailed(false);
        setProfessionalInfo(res.data.professionalInfo);
        setDocuments(res.data.documents || []);
        setEmploymentInfo(res.data.employmentInfo);

        setEditName(res.data.personalInfo?.fullName || '');
        setEditEmail(res.data.personalInfo?.email || '');
        setEditDob(res.data.personalInfo?.dob || '');
        setEditAvailable(res.data.employee?.isAvailable !== false);
      }
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || 'Unable to load employee profile.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const handleSavePersonal = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!editName.trim()) errs.fullName = 'Full name is required.';
    if (editEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(editEmail.trim())) {
      errs.email = 'Enter a valid email address.';
    }
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      focusFirstInvalidField(formRef.current, ['emp-full-name', 'emp-email']);
      return;
    }

    setFieldErrors({});
    setSaving(true);
    try {
      const res = await api.put('/employee/profile', {
        fullName: editName.trim(),
        email: editEmail.trim(),
        dob: editDob.trim(),
        isAvailable: editAvailable,
      });
      if (res.data?.success) {
        toast.success('Personal details updated.');
        await loadProfile();
        void refreshUser();
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleEmployeePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      toast.error('Photo exceeds the 10 MB size limit.');
      e.target.value = '';
      return;
    }
    const lowerName = (file.name || '').toLowerCase();
    const mime = String(file.type || '').trim().toLowerCase();
    const allowedMimes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!/\.(jpe?g|png|webp)$/i.test(lowerName) || (mime && mime !== 'application/octet-stream' && !allowedMimes.includes(mime))) {
      toast.error('Please upload a JPG, JPEG, PNG, or WEBP image.');
      e.target.value = '';
      return;
    }
    setPhotoUploading(true);
    try {
      const fd = new FormData();
      fd.append('document', file);
      fd.append('documentType', 'PROFILE_PHOTO');
      const upRes = await api.post('/documents/upload', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const doc = upRes.data?.document;
      const docId = doc?.docId || doc?.id || doc?._id;
      if (!upRes.data?.success || !docId) {
        toast.error(upRes.data?.message || 'Photo upload failed.');
        return;
      }
      const updRes = await api.put('/employee/profile', { photoDocId: docId });
      if (updRes.data?.success) {
        toast.success('Profile photograph updated.');
        await loadProfile();
        void refreshUser();
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to update profile photograph.');
    } finally {
      setPhotoUploading(false);
      e.target.value = '';
    }
  };

  const renderBadge = (status: string) => {
    if (status === 'VERIFIED') return <Badge variant="success">Verified</Badge>;
    if (status === 'REJECTED') return <Badge variant="danger">Rejected</Badge>;
    return <Badge variant="warning">{status || 'Pending verification'}</Badge>;
  };

  const photoUrl = getProviderPhotoUrl(personalInfo?.photo);

  return (
    <div className="vit-page" style={{ maxWidth: '940px' }}>
      <div style={{ marginBottom: tokens.spacing[4] }}>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => navigate('/employee/portal')}
          leftIcon={<ArrowLeft size={15} aria-hidden="true" />}
        >
          Back to employee dashboard
        </Button>
      </div>

      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}>
          <SkeletonCard lines={3} />
          <SkeletonCard lines={3} />
        </div>
      ) : errorMsg ? (
        <EmptyState
          variant="error"
          title="Could not load employee profile"
          description={errorMsg}
          actionLabel="Try again"
          onAction={loadProfile}
        />
      ) : (
        <>
          {(!photoUrl || photoFailed) && (
            <Card
              padding="md"
              style={{
                marginBottom: tokens.spacing[4],
                backgroundColor: tokens.colors.warningBg,
                borderColor: tokens.colors.warningBorder,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: tokens.spacing[3],
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], color: tokens.colors.warningText, fontSize: tokens.fontSize.sm, fontWeight: 600 }}>
                <AlertTriangle size={18} style={{ flexShrink: 0 }} aria-hidden="true" />
                <span>Profile photograph is required. Upload your image for patient home sample collection verification.</span>
              </div>
              <Button
                type="button"
                variant="primary"
                size="sm"
                loading={photoUploading}
                onClick={() => photoInputRef.current?.click()}
                leftIcon={<Upload size={14} aria-hidden="true" />}
              >
                Upload photo
              </Button>
            </Card>
          )}

          {/* Header */}
          <Card
            padding="lg"
            style={{
              marginBottom: tokens.spacing[4],
              display: 'flex',
              alignItems: 'center',
              gap: tokens.spacing[4],
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: tokens.spacing[2], flexShrink: 0 }}>
              <div
                style={{
                  width: '76px',
                  height: '76px',
                  borderRadius: tokens.radius.full,
                  overflow: 'hidden',
                  border: `2px solid ${tokens.colors.primary}`,
                  backgroundColor: tokens.colors.primaryLight,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                {photoUrl && !photoFailed ? (
                  <img
                    src={photoUrl}
                    alt={personalInfo?.fullName}
                    onError={() => setPhotoFailed(true)}
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                ) : (
                  <strong style={{ fontSize: tokens.fontSize.xl, color: tokens.colors.primary }}>
                    {(personalInfo?.fullName || 'E').charAt(0)}
                  </strong>
                )}
              </div>
              <input
                ref={photoInputRef}
                type="file"
                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                onChange={handleEmployeePhotoChange}
                style={{ display: 'none' }}
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                loading={photoUploading}
                loadingText="Uploading..."
                onClick={() => photoInputRef.current?.click()}
                leftIcon={<Upload size={13} aria-hidden="true" />}
              >
                {photoUrl && !photoFailed ? 'Update photo' : 'Upload photo (Required)'}
              </Button>
            </div>

            <div style={{ flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
                <h1 className="vit-h1" style={{ fontSize: tokens.fontSize.xl }}>
                  {personalInfo?.fullName}
                </h1>
                {renderBadge(employmentInfo?.verificationStatus)}
              </div>
              <div style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, color: tokens.colors.primary, marginTop: '2px' }}>
                Employee ID: {personalInfo?.employeeId} • {professionalInfo?.professionalCategory}
              </div>
              <div
                style={{
                  fontSize: tokens.fontSize.xs,
                  color: tokens.colors.textMuted,
                  marginTop: tokens.spacing[1],
                  display: 'flex',
                  alignItems: 'center',
                  gap: tokens.spacing[3],
                  flexWrap: 'wrap',
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <Phone size={12} aria-hidden="true" /> +91 {personalInfo?.phone}
                </span>
                {personalInfo?.email && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    <Mail size={12} aria-hidden="true" /> {personalInfo.email}
                  </span>
                )}
              </div>
            </div>
          </Card>

          {/* 1. Personal Information */}
          <Card padding="lg" style={{ marginBottom: tokens.spacing[4] }}>
            <h2 className="vit-h2" style={{ marginBottom: tokens.spacing[4], display: 'flex', alignItems: 'center', gap: tokens.spacing[2] }}>
              <User size={18} color={tokens.colors.primary} aria-hidden="true" />
              <span>Personal information</span>
            </h2>

            <form ref={formRef} noValidate onSubmit={handleSavePersonal}>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                  gap: tokens.spacing[4],
                  marginBottom: tokens.spacing[4],
                }}
              >
                <Input
                  id="emp-full-name"
                  label="Full name"
                  required
                  value={editName}
                  onChange={(e) => {
                    setEditName(e.target.value);
                    if (fieldErrors.fullName) setFieldErrors((p) => ({ ...p, fullName: '' }));
                  }}
                  error={fieldErrors.fullName}
                />
                <Input
                  id="emp-email"
                  label="Email (optional)"
                  type="email"
                  value={editEmail}
                  onChange={(e) => {
                    setEditEmail(e.target.value);
                    if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: '' }));
                  }}
                  error={fieldErrors.email}
                />
                <Input
                  label="Date of birth"
                  type="date"
                  value={editDob}
                  onChange={(e) => setEditDob(e.target.value)}
                />
                <label
                  htmlFor="emp-avail"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: tokens.spacing[2],
                    minHeight: '44px',
                    cursor: 'pointer',
                    fontSize: tokens.fontSize.sm,
                    fontWeight: 600,
                    color: tokens.colors.text,
                  }}
                >
                  <input
                    id="emp-avail"
                    type="checkbox"
                    checked={editAvailable}
                    onChange={(e) => setEditAvailable(e.target.checked)}
                    style={{ width: '18px', height: '18px', accentColor: tokens.colors.primary }}
                  />
                  <span>Available for home sample assignments</span>
                </label>
              </div>

              <Button
                type="submit"
                variant="primary"
                size="sm"
                loading={saving}
                loadingText="Saving..."
                leftIcon={<Save size={14} aria-hidden="true" />}
              >
                Save personal details
              </Button>
            </form>
          </Card>

          {/* 2. Professional Information */}
          <Card padding="lg" style={{ marginBottom: tokens.spacing[4] }}>
            <h2 className="vit-h2" style={{ marginBottom: tokens.spacing[4], display: 'flex', alignItems: 'center', gap: tokens.spacing[2] }}>
              <Briefcase size={18} color={tokens.colors.primary} aria-hidden="true" />
              <span>Professional information</span>
            </h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: tokens.spacing[3], fontSize: tokens.fontSize.sm }}>
              <Card padding="sm" style={{ backgroundColor: tokens.colors.surfaceSubtle }}>
                <strong>Category:</strong> {professionalInfo?.professionalCategory}
              </Card>
              <Card padding="sm" style={{ backgroundColor: tokens.colors.surfaceSubtle }}>
                <strong>Qualification:</strong> {professionalInfo?.qualification}
              </Card>
              <Card padding="sm" style={{ backgroundColor: tokens.colors.surfaceSubtle }}>
                <strong>Experience:</strong> {professionalInfo?.experienceYears} Years
              </Card>
              <Card padding="sm" style={{ backgroundColor: tokens.colors.surfaceSubtle }}>
                <strong>Specialization:</strong> {professionalInfo?.specialization}
              </Card>
            </div>
          </Card>

          {/* 3. Documents & Verification */}
          <Card padding="lg" style={{ marginBottom: tokens.spacing[4] }}>
            <h2 className="vit-h2" style={{ marginBottom: tokens.spacing[4], display: 'flex', alignItems: 'center', gap: tokens.spacing[2] }}>
              <FileCheck2 size={18} color={tokens.colors.primary} aria-hidden="true" />
              <span>Documents and verification</span>
            </h2>
            {documents.length === 0 ? (
              <p style={{ color: tokens.colors.textMuted, fontSize: tokens.fontSize.sm, margin: 0 }}>
                No verification documents on file yet. Contact your lab owner to upload certificates.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[3] }}>
                {documents.map((d) => (
                  <Card
                    key={d.docId}
                    padding="md"
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      backgroundColor: tokens.colors.surfaceSubtle,
                      flexWrap: 'wrap',
                      gap: tokens.spacing[2],
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: tokens.fontSize.sm, color: tokens.colors.text }}>
                        {d.documentType.replace(/_/g, ' ')} — {d.originalName}
                      </div>
                      <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
                        Status: {d.status}
                      </div>
                      {d.rejectionReason && (
                        <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.dangerText, fontWeight: 600 }}>
                          Reason: {d.rejectionReason}
                        </div>
                      )}
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        setViewerDoc({
                          docId: d.docId,
                          docType: d.documentType,
                          originalName: d.originalName,
                          mimeType: d.mimeType,
                        })
                      }
                      leftIcon={<Eye size={14} aria-hidden="true" />}
                    >
                      View
                    </Button>
                  </Card>
                ))}
              </div>
            )}
          </Card>

          {/* 4. Employment Information */}
          <Card padding="lg">
            <h2 className="vit-h2" style={{ marginBottom: tokens.spacing[4], display: 'flex', alignItems: 'center', gap: tokens.spacing[2] }}>
              <Building2 size={18} color={tokens.colors.primary} aria-hidden="true" />
              <span>Employment information</span>
            </h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: tokens.spacing[3], fontSize: tokens.fontSize.sm }}>
              <Card padding="sm" style={{ backgroundColor: tokens.colors.surfaceSubtle }}>
                <strong>Laboratory:</strong> {employmentInfo?.labName}
              </Card>
              <Card padding="sm" style={{ backgroundColor: tokens.colors.surfaceSubtle }}>
                <strong>Lab owner:</strong> {employmentInfo?.labOwnerName}
              </Card>
              <Card padding="sm" style={{ backgroundColor: tokens.colors.surfaceSubtle, display: 'flex', alignItems: 'center', gap: '4px' }}>
                <Calendar size={13} aria-hidden="true" />
                <span>
                  <strong>Joining date:</strong>{' '}
                  {employmentInfo?.joiningDate
                    ? new Date(employmentInfo.joiningDate).toLocaleDateString('en-IN')
                    : '—'}
                </span>
              </Card>
              <Card padding="sm" style={{ backgroundColor: tokens.colors.surfaceSubtle, display: 'flex', alignItems: 'center', gap: '4px' }}>
                <ShieldCheck size={13} aria-hidden="true" />
                <span>
                  <strong>Status:</strong>{' '}
                  {employmentInfo?.isActive && !employmentInfo?.isSuspended ? 'Active' : 'Inactive / Suspended'}
                </span>
              </Card>
            </div>
            <p style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, marginTop: tokens.spacing[3], marginBottom: 0 }}>
              Laboratory association is managed exclusively by your lab owner and Vitlojas administration.
            </p>
          </Card>
        </>
      )}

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

export default EmployeeProfilePage;
