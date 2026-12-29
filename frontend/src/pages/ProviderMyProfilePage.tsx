import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Clock,
  Download,
  Edit2,
  Eye,
  FileText,
  GraduationCap,
  Info,
  MapPin,
  ShieldAlert,
  ShieldCheck,
  Upload,
  User,
  XCircle,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { DocumentStatus, ProviderDocumentItem } from '../types';
import { INDIAN_STATES_AND_UTS } from '../utils/location';
import { DocumentViewerModal } from '../components/DocumentViewerModal';
import { getProviderPhotoUrl } from '../utils/photoUtils';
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

export const ProviderMyProfilePage: React.FC = () => {
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const editFormRef = useRef<HTMLFormElement>(null);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [profileData, setProfileData] = useState<any>(null);
  const [documents, setDocuments] = useState<ProviderDocumentItem[]>([]);
  const [userData, setUserData] = useState<any>(null);
  const [photoFailed, setPhotoFailed] = useState(false);

  const [showEditModal, setShowEditModal] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editBio, setEditBio] = useState('');
  const [editCharges, setEditCharges] = useState<number>(450);
  const [editAddress, setEditAddress] = useState('');
  const [editCity, setEditCity] = useState('');
  const [editState, setEditState] = useState('');
  const [editPincode, setEditPincode] = useState('');
  const [editGender, setEditGender] = useState<'MALE' | 'FEMALE' | 'UNDISCLOSED'>('UNDISCLOSED');
  const [editErrors, setEditErrors] = useState<Record<string, string>>({});

  const [showUploadModal, setShowUploadModal] = useState(false);
  const [selectedDocType, setSelectedDocType] = useState<string>('');
  const [selectedDocLabel, setSelectedDocLabel] = useState<string>('');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadFeedback, setUploadFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const [previewDoc, setPreviewDoc] = useState<ProviderDocumentItem | null>(null);

  const fetchFullProfile = useCallback(async () => {
    setErrorMsg(null);
    try {
      const res = await api.get('/providers/me');
      if (res.data?.success) {
        setProfileData(res.data.profile);
        setPhotoFailed(false);
        setDocuments(res.data.documents || []);
        setUserData(res.data.user);

        const p = res.data.profile;
        setEditBio(p.bio || '');
        setEditCharges(p.chargesPerSession || 450);
        setEditAddress(p.address || p.houseNumber || '');
        setEditCity(p.city || '');
        setEditState(p.state || 'Madhya Pradesh');
        setEditPincode(p.pincode || '');
        setEditGender(p.gender || 'UNDISCLOSED');
      }
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || 'Unable to load provider profile. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchFullProfile();
  }, [fetchFullProfile]);

  const resolvedPortraitUrl = getProviderPhotoUrl(profileData?.photo);

  useEffect(() => {
    setPhotoFailed(false);
  }, [resolvedPortraitUrl]);

  const validateEditForm = () => {
    const errs: Record<string, string> = {};
    if (Number.isNaN(Number(editCharges)) || Number(editCharges) < 100 || Number(editCharges) > 5000) {
      errs.charges = 'Enter a session charge between ₹100 and ₹5,000.';
    }
    if (editPincode.trim() && !/^\d{6}$/.test(editPincode.trim())) {
      errs.pincode = 'Enter a valid 6-digit pincode.';
    }
    setEditErrors(errs);
    return errs;
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = validateEditForm();
    if (Object.keys(errs).length > 0) {
      focusFirstInvalidField(editFormRef.current, ['edit-charges', 'edit-pincode']);
      return;
    }

    setSavingEdit(true);
    try {
      const res = await api.put('/providers/me', {
        bio: editBio,
        chargesPerSession: Number(editCharges),
        address: editAddress,
        city: editCity,
        state: editState,
        pincode: editPincode,
        gender: editGender,
      });
      if (res.data?.success) {
        await fetchFullProfile();
        setShowEditModal(false);
        toast.success('Profile details updated.');
        if (refreshUser) refreshUser();
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to update profile details.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleOpenUploadModal = (docType: string, label: string) => {
    setSelectedDocType(docType);
    setSelectedDocLabel(label);
    setUploadFile(null);
    setUploadFeedback(null);
    setShowUploadModal(true);
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadFile) {
      setUploadFeedback({
        type: 'error',
        message: 'Please select a PDF, PNG, JPG, or WEBP document file to upload.',
      });
      return;
    }

    if (uploadFile.size > 10 * 1024 * 1024) {
      setUploadFeedback({
        type: 'error',
        message: 'File exceeds the maximum allowed 10 MB limit.',
      });
      return;
    }

    const isPhotoUpload = selectedDocType === 'PROFILE_PHOTO' || selectedDocType === 'SELFIE';
    const lowerName = (uploadFile.name || '').toLowerCase();
    const declaredMime = String(uploadFile.type || '').trim().toLowerCase();
    const allowedMimes = isPhotoUpload
      ? ['image/jpeg', 'image/jpg', 'image/png', 'image/webp']
      : ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    const validExt = isPhotoUpload
      ? /\.(jpe?g|png|webp)$/i.test(lowerName)
      : /\.(pdf|jpe?g|png|webp)$/i.test(lowerName);
    if (
      !validExt ||
      (declaredMime && declaredMime !== 'application/octet-stream' && !allowedMimes.includes(declaredMime))
    ) {
      setUploadFeedback({
        type: 'error',
        message: isPhotoUpload
          ? 'Invalid photo format. Upload a JPG, JPEG, PNG, or WEBP image.'
          : 'Invalid file format. Upload a PDF, JPG, JPEG, PNG, or WEBP file.',
      });
      return;
    }

    setUploading(true);
    setUploadFeedback(null);

    const formData = new FormData();
    formData.append('document', uploadFile);
    formData.append('documentType', selectedDocType);

    try {
      const res = await api.post('/documents/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const uploadedDoc = res.data?.document;
      const docId = uploadedDoc?.docId || uploadedDoc?.id || uploadedDoc?._id;
      if (res.data?.success && docId) {
        const updatePayload: any = {};
        if (selectedDocType === 'AADHAAR') updatePayload.aadhaarDocId = docId;
        else if (selectedDocType === 'PAN') updatePayload.panDocId = docId;
        else if (selectedDocType === 'DEGREE') updatePayload.degreeDocId = docId;
        else if (selectedDocType === 'STUDENT_ID') updatePayload.studentIdDocId = docId;
        else if (selectedDocType === 'EXPERIENCE_CERT') updatePayload.experienceCertDocId = docId;
        else if (selectedDocType === 'PROFILE_PHOTO') updatePayload.profilePhotoDocId = docId;
        else if (selectedDocType === 'SELFIE') updatePayload.selfieDocId = docId;
        else if (selectedDocType === 'LAB_CERT') updatePayload.labCertDocId = docId;
        else if (selectedDocType === 'NURSING_DEGREE') updatePayload.nursingDetails = { degreeDocId: docId };
        else if (selectedDocType === 'NURSING_REG') updatePayload.nursingDetails = { registrationDocId: docId };

        if (Object.keys(updatePayload).length > 0 && user?.role !== 'LAB') {
          await api.post('/providers/save-registration-progress', updatePayload);
          if (selectedDocType === 'PROFILE_PHOTO' || selectedDocType === 'SELFIE') {
            await api.put('/providers/me', {
              ...(selectedDocType === 'PROFILE_PHOTO' ? { profilePhotoDocId: docId } : { selfieDocId: docId }),
            });
            if (refreshUser) await refreshUser();
          }
        }

        const msg = 'Document uploaded and queued for Vitlojas administrative review.';
        setUploadFeedback({ type: 'success', message: msg });
        toast.success('Document uploaded successfully.');
        await fetchFullProfile();
        setTimeout(() => {
          setShowUploadModal(false);
        }, 1400);
      } else {
        setUploadFeedback({
          type: 'error',
          message: res.data?.message || 'Document upload failed without a valid document ID.',
        });
      }
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        'Failed to upload document. Ensure format is PDF, PNG, JPG, or WEBP under 10 MB.';
      setUploadFeedback({ type: 'error', message: msg });
    } finally {
      setUploading(false);
    }
  };

  const getStatusBadge = (status: DocumentStatus | string) => {
    switch (status) {
      case 'VERIFIED':
        return <Badge variant="success">Verified</Badge>;
      case 'UNDER_REVIEW':
        return <Badge variant="warning">Under review</Badge>;
      case 'REJECTED':
        return <Badge variant="danger">Rejected</Badge>;
      case 'UPLOADED':
        return <Badge variant="info">Uploaded</Badge>;
      default:
        return <Badge variant="neutral">Not uploaded</Badge>;
    }
  };

  const categoryName = profileData?.category?.name || 'Physiotherapy';
  const categorySlug = (profileData?.category?.slug || '').toLowerCase();
  const memberSince = userData?.createdAt
    ? new Date(userData.createdAt).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : '2026';

  const isPhysio =
    categorySlug.includes('physio') ||
    (!categorySlug.includes('occupational') && !categorySlug.includes('elder') && !categorySlug.includes('lab'));
  const isOT = categorySlug.includes('occupational');
  const isElder = categorySlug.includes('elder') || categorySlug.includes('nurse');
  const isLab = categorySlug.includes('lab');

  const requiredDocTypes: { type: string; label: string; desc: string }[] = [];
  if (isPhysio || isOT) {
    requiredDocTypes.push({
      type: 'DEGREE',
      label: `${isPhysio ? 'BPT / MPT' : 'BOT / MOT'} Degree Certificate`,
      desc: 'Recognized therapy degree certificate or diploma',
    });
    requiredDocTypes.push({
      type: 'STUDENT_ID',
      label: 'College Student ID / Proof',
      desc: 'College verification ID where applicable',
    });
    requiredDocTypes.push({
      type: 'EXPERIENCE_CERT',
      label: 'Clinical Experience Certificate',
      desc: 'Hospital, clinic, or center experience documentation',
    });
    requiredDocTypes.push({
      type: 'AADHAAR',
      label: 'Aadhaar Card (Front & Back)',
      desc: 'Government identity document',
    });
    requiredDocTypes.push({
      type: 'PAN',
      label: 'PAN Card',
      desc: 'Tax identification card',
    });
    requiredDocTypes.push({
      type: 'PROFILE_PHOTO',
      label: 'Verified Profile Photograph',
      desc: 'Clear professional headshot',
    });
  } else if (isElder) {
    requiredDocTypes.push({
      type: 'NURSING_DEGREE',
      label: 'Nursing Degree / GNM Diploma',
      desc: 'GNM, ANM, or B.Sc Nursing certificate',
    });
    requiredDocTypes.push({
      type: 'NURSING_REG',
      label: 'State Nursing Council Registration',
      desc: 'Active state council registration certificate',
    });
    requiredDocTypes.push({
      type: 'EXPERIENCE_CERT',
      label: 'Hospital / Clinic Experience Certificate',
      desc: 'Institutional care experience proof',
    });
    requiredDocTypes.push({
      type: 'AADHAAR',
      label: 'Aadhaar Card',
      desc: 'Identity verification card',
    });
    requiredDocTypes.push({
      type: 'PAN',
      label: 'PAN Card',
      desc: 'Tax identification card',
    });
  } else if (isLab) {
    requiredDocTypes.push({
      type: 'LAB_CERT',
      label: 'Clinical Lab Registration Certificate',
      desc: 'Government laboratory establishment license',
    });
    requiredDocTypes.push({
      type: 'DMLT_CERT',
      label: 'DMLT / Pathologist Qualification',
      desc: 'Certified medical lab technician certificate',
    });
    requiredDocTypes.push({
      type: 'OWNER_AADHAAR',
      label: 'Lab Owner Aadhaar Card',
      desc: 'Owner identity document',
    });
    requiredDocTypes.push({
      type: 'OWNER_PAN',
      label: 'Lab Business PAN Card',
      desc: 'Establishment tax identification',
    });
  }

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
            <div className="vit-eyebrow">Vitlojas partner credentials</div>
            <h1 className="vit-h1">Provider Profile and Documents</h1>
          </div>
        </div>

        {!loading && !errorMsg && (
          <Button
            type="button"
            variant="secondary"
            size="md"
            onClick={() => {
              setEditErrors({});
              setShowEditModal(true);
            }}
            leftIcon={<Edit2 size={16} aria-hidden="true" />}
          >
            Edit profile details
          </Button>
        )}
      </div>

      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}>
          <SkeletonCard lines={3} />
          <SkeletonCard lines={4} />
        </div>
      ) : errorMsg ? (
        <EmptyState
          variant="error"
          title="Could not load provider profile"
          description={errorMsg}
          actionLabel="Try again"
          onAction={fetchFullProfile}
        />
      ) : (
        <>
          {/* Verification Status Banner */}
          <Card
            padding="md"
            style={{
              backgroundColor:
                userData?.verificationStatus === 'VERIFIED'
                  ? tokens.colors.successBg
                  : userData?.verificationStatus === 'REJECTED'
                  ? tokens.colors.dangerBg
                  : tokens.colors.warningBg,
              borderColor:
                userData?.verificationStatus === 'VERIFIED'
                  ? tokens.colors.successBorder
                  : userData?.verificationStatus === 'REJECTED'
                  ? tokens.colors.dangerBorder
                  : tokens.colors.warningBorder,
              marginBottom: tokens.spacing[6],
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: tokens.spacing[4],
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[3], flex: 1, minWidth: '240px' }}>
              <div
                style={{
                  width: '42px',
                  height: '42px',
                  borderRadius: tokens.radius.full,
                  backgroundColor: tokens.colors.surface,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                {userData?.verificationStatus === 'VERIFIED' ? (
                  <ShieldCheck size={24} color={tokens.colors.successText} aria-hidden="true" />
                ) : userData?.verificationStatus === 'REJECTED' ? (
                  <XCircle size={24} color={tokens.colors.dangerText} aria-hidden="true" />
                ) : (
                  <Clock size={24} color={tokens.colors.warningText} aria-hidden="true" />
                )}
              </div>
              <div>
                <div style={{ fontSize: tokens.fontSize.base, fontWeight: 700, color: tokens.colors.text }}>
                  Verification status:{' '}
                  <span
                    style={{
                      color:
                        userData?.verificationStatus === 'VERIFIED'
                          ? tokens.colors.successText
                          : userData?.verificationStatus === 'REJECTED'
                          ? tokens.colors.dangerText
                          : tokens.colors.warningText,
                    }}
                  >
                    {userData?.verificationStatus || 'PENDING VERIFICATION'}
                  </span>
                </div>
                <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, marginTop: '2px' }}>
                  {userData?.verificationStatus === 'VERIFIED'
                    ? 'Your professional credentials and documents are verified by Vitlojas verification administrators.'
                    : userData?.verificationStatus === 'REJECTED'
                    ? `Verification rejected: ${userData?.rejectionReason || 'Please re-upload required credentials.'}`
                    : 'Your profile and credentials are under administrative review.'}
                </div>
              </div>
            </div>

            <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, fontWeight: 600 }}>
              Member since: <strong>{memberSince}</strong>
            </div>
          </Card>

          {(!resolvedPortraitUrl || photoFailed) && (
            <Card
              padding="md"
              style={{
                marginBottom: tokens.spacing[6],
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
                <span>Profile photograph is required. Please upload your photo so patients can verify your identity.</span>
              </div>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => handleOpenUploadModal('PROFILE_PHOTO', 'Profile Photograph')}
              >
                Upload photo
              </Button>
            </Card>
          )}

          {/* Personal Information */}
          <Card padding="lg" style={{ marginBottom: tokens.spacing[6] }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: tokens.spacing[2],
                marginBottom: tokens.spacing[4],
                paddingBottom: tokens.spacing[3],
                borderBottom: `1px solid ${tokens.colors.border}`,
              }}
            >
              <User size={20} color={tokens.colors.primary} aria-hidden="true" />
              <h2 className="vit-h2">Personal information</h2>
            </div>

            <div style={{ display: 'flex', gap: tokens.spacing[6], flexWrap: 'wrap', alignItems: 'flex-start' }}>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: tokens.spacing[2] }}>
                <div
                  style={{
                    width: '96px',
                    height: '96px',
                    borderRadius: tokens.radius.full,
                    backgroundColor: tokens.colors.primaryLight,
                    color: tokens.colors.primary,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: tokens.fontSize['2xl'],
                    fontWeight: 700,
                    overflow: 'hidden',
                    border: `2px solid ${tokens.colors.primary}`,
                  }}
                >
                  {resolvedPortraitUrl && !photoFailed ? (
                    <img
                      src={resolvedPortraitUrl}
                      alt={profileData.fullName || 'Provider portrait'}
                      onError={() => setPhotoFailed(true)}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  ) : (
                    <span>{(profileData?.fullName || user?.fullName || 'P')[0].toUpperCase()}</span>
                  )}
                </div>

                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => handleOpenUploadModal('PROFILE_PHOTO', 'Profile Photograph')}
                >
                  {resolvedPortraitUrl && !photoFailed ? 'Update photo' : 'Upload photo (Required)'}
                </Button>
              </div>

              <div
                style={{
                  flex: 1,
                  minWidth: '260px',
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
                  gap: tokens.spacing[4],
                }}
              >
                <div>
                  <div className="vit-eyebrow">Full name</div>
                  <div style={{ fontSize: tokens.fontSize.base, fontWeight: 700, color: tokens.colors.text, marginTop: '2px' }}>
                    {profileData?.fullName || user?.fullName || 'Healthcare Specialist'}
                  </div>
                </div>
                <div>
                  <div className="vit-eyebrow">Registered mobile</div>
                  <div style={{ fontSize: tokens.fontSize.base, fontWeight: 700, color: tokens.colors.text, marginTop: '2px' }}>
                    {userData?.phone || user?.phone || 'Not configured'}
                  </div>
                </div>
                <div>
                  <div className="vit-eyebrow">Email address</div>
                  <div style={{ fontSize: tokens.fontSize.base, fontWeight: 700, color: tokens.colors.text, marginTop: '2px' }}>
                    {userData?.email || user?.email || 'Not configured'}
                  </div>
                </div>
                <div>
                  <div className="vit-eyebrow">Gender</div>
                  <div style={{ fontSize: tokens.fontSize.base, fontWeight: 700, color: tokens.colors.text, marginTop: '2px' }}>
                    {profileData?.gender || 'UNDISCLOSED'}
                  </div>
                </div>
                <div>
                  <div className="vit-eyebrow">Provider category</div>
                  <div style={{ fontSize: tokens.fontSize.base, fontWeight: 700, color: tokens.colors.primary, marginTop: '2px' }}>
                    {categoryName}
                  </div>
                </div>
                <div>
                  <div className="vit-eyebrow">Clinical experience</div>
                  <div style={{ fontSize: tokens.fontSize.base, fontWeight: 700, color: tokens.colors.text, marginTop: '2px' }}>
                    {profileData?.experienceYears || 0} years
                  </div>
                </div>
                <div>
                  <div className="vit-eyebrow">Highest qualification</div>
                  <div style={{ fontSize: tokens.fontSize.base, fontWeight: 700, color: tokens.colors.text, marginTop: '2px' }}>
                    {profileData?.qualification || 'Certified Professional'}
                  </div>
                </div>
                <div>
                  <div className="vit-eyebrow">Session rate</div>
                  <div style={{ fontSize: tokens.fontSize.base, fontWeight: 700, color: tokens.colors.successText, marginTop: '2px' }}>
                    ₹{profileData?.chargesPerSession || 450} / session
                  </div>
                </div>
              </div>
            </div>

            <div
              style={{
                marginTop: tokens.spacing[4],
                paddingTop: tokens.spacing[4],
                borderTop: `1px solid ${tokens.colors.border}`,
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                gap: tokens.spacing[4],
              }}
            >
              <div>
                <div className="vit-eyebrow" style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[1] }}>
                  <MapPin size={13} color={tokens.colors.primary} aria-hidden="true" />
                  <span>Registered practice address</span>
                </div>
                <div style={{ fontSize: tokens.fontSize.sm, fontWeight: 600, color: tokens.colors.textSecondary, marginTop: tokens.spacing[1], lineHeight: 1.45 }}>
                  {[profileData?.houseNumber, profileData?.street, profileData?.landmark, profileData?.city, profileData?.state, profileData?.pincode]
                    .filter(Boolean)
                    .join(', ') || profileData?.address || 'Address registered on file'}
                </div>
              </div>

              <div>
                <div className="vit-eyebrow">Professional bio</div>
                <div style={{ fontSize: tokens.fontSize.sm, color: tokens.colors.textMuted, marginTop: tokens.spacing[1], lineHeight: 1.5 }}>
                  {profileData?.bio ||
                    'Dedicated healthcare specialist committed to restoring patient mobility and independence through quality therapeutic care.'}
                </div>
              </div>
            </div>
          </Card>

          {/* Professional Credentials */}
          <Card padding="lg" style={{ marginBottom: tokens.spacing[6] }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: tokens.spacing[2],
                marginBottom: tokens.spacing[4],
                paddingBottom: tokens.spacing[3],
                borderBottom: `1px solid ${tokens.colors.border}`,
              }}
            >
              <GraduationCap size={20} color={tokens.colors.secondary} aria-hidden="true" />
              <h2 className="vit-h2">Professional information: {categoryName}</h2>
            </div>

            {isPhysio && (
              <div className="vit-grid vit-grid--2">
                <Card padding="md" style={{ backgroundColor: tokens.colors.surfaceSubtle }}>
                  <div className="vit-eyebrow">Physiotherapy qualification</div>
                  <div style={{ fontSize: tokens.fontSize.base, fontWeight: 700, color: tokens.colors.text, marginTop: tokens.spacing[1] }}>
                    {profileData?.qualification || 'BPT (Bachelor of Physiotherapy)'}
                  </div>
                  <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, marginTop: tokens.spacing[1] }}>
                    Musculoskeletal, post-operative, and neurological rehabilitation
                  </div>
                </Card>

                <Card padding="md" style={{ backgroundColor: tokens.colors.surfaceSubtle }}>
                  <div className="vit-eyebrow">College and education</div>
                  <div style={{ fontSize: tokens.fontSize.base, fontWeight: 700, color: tokens.colors.text, marginTop: tokens.spacing[1] }}>
                    {profileData?.education?.collegeName || 'Recognized Medical / Paramedical College'}
                  </div>
                  <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, marginTop: tokens.spacing[1] }}>
                    Course status: {profileData?.education?.courseStatus || 'COMPLETED'}
                  </div>
                </Card>

                <Card padding="md" style={{ backgroundColor: tokens.colors.surfaceSubtle }}>
                  <div className="vit-eyebrow">Clinical experience</div>
                  <div style={{ fontSize: tokens.fontSize.base, fontWeight: 700, color: tokens.colors.text, marginTop: tokens.spacing[1] }}>
                    {profileData?.experienceYears || 0} years practical experience
                  </div>
                  <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, marginTop: tokens.spacing[1] }}>
                    Home visit and outpatient musculoskeletal assessment
                  </div>
                </Card>
              </div>
            )}

            {isOT && (
              <div className="vit-grid vit-grid--2">
                <Card padding="md" style={{ backgroundColor: tokens.colors.surfaceSubtle }}>
                  <div className="vit-eyebrow">Occupational therapy qualification</div>
                  <div style={{ fontSize: tokens.fontSize.base, fontWeight: 700, color: tokens.colors.text, marginTop: tokens.spacing[1] }}>
                    {profileData?.qualification || 'BOT (Bachelor of Occupational Therapy)'}
                  </div>
                  <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, marginTop: tokens.spacing[1] }}>
                    Pediatric, neurological, and daily living functional therapy
                  </div>
                </Card>

                <Card padding="md" style={{ backgroundColor: tokens.colors.surfaceSubtle }}>
                  <div className="vit-eyebrow">College and institution</div>
                  <div style={{ fontSize: tokens.fontSize.base, fontWeight: 700, color: tokens.colors.text, marginTop: tokens.spacing[1] }}>
                    {profileData?.education?.collegeName || 'Accredited Rehabilitation Institute'}
                  </div>
                  <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, marginTop: tokens.spacing[1] }}>
                    Course: {profileData?.education?.courseName || 'Occupational Therapy'}
                  </div>
                </Card>

                <Card padding="md" style={{ backgroundColor: tokens.colors.surfaceSubtle }}>
                  <div className="vit-eyebrow">Experience duration</div>
                  <div style={{ fontSize: tokens.fontSize.base, fontWeight: 700, color: tokens.colors.text, marginTop: tokens.spacing[1] }}>
                    {profileData?.experienceYears || 0} years experience
                  </div>
                  <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, marginTop: tokens.spacing[1] }}>
                    Sensory integration and developmental support
                  </div>
                </Card>
              </div>
            )}

            {isElder && (
              <div className="vit-grid vit-grid--2">
                <Card padding="md" style={{ backgroundColor: tokens.colors.surfaceSubtle }}>
                  <div className="vit-eyebrow">Nursing qualification</div>
                  <div style={{ fontSize: tokens.fontSize.base, fontWeight: 700, color: tokens.colors.text, marginTop: tokens.spacing[1] }}>
                    {profileData?.nursingDetails?.qualification || profileData?.qualification || 'B.Sc Nursing / GNM'}
                  </div>
                  <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, marginTop: tokens.spacing[1] }}>
                    Registration: {profileData?.nursingDetails?.registrationNumber || 'Registered Nurse'}
                  </div>
                </Card>

                <Card padding="md" style={{ backgroundColor: tokens.colors.surfaceSubtle }}>
                  <div className="vit-eyebrow">Hospital and clinic experience</div>
                  <div style={{ fontSize: tokens.fontSize.base, fontWeight: 700, color: tokens.colors.text, marginTop: tokens.spacing[1] }}>
                    {profileData?.experienceYears || 0} years geriatric care
                  </div>
                  <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, marginTop: tokens.spacing[1] }}>
                    Bedside monitoring, medication support, and assisted mobility
                  </div>
                </Card>
              </div>
            )}

            {isLab && (
              <div className="vit-grid vit-grid--2">
                <Card padding="md" style={{ backgroundColor: tokens.colors.surfaceSubtle }}>
                  <div className="vit-eyebrow">Lab details and owner</div>
                  <div style={{ fontSize: tokens.fontSize.base, fontWeight: 700, color: tokens.colors.text, marginTop: tokens.spacing[1] }}>
                    {profileData?.fullName || 'Vitlojas Diagnostic Center'}
                  </div>
                  <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, marginTop: tokens.spacing[1] }}>
                    Diagnostic pathology, sample collection, and reporting
                  </div>
                </Card>

                <Card padding="md" style={{ backgroundColor: tokens.colors.surfaceSubtle }}>
                  <div className="vit-eyebrow">DMLT qualification</div>
                  <div style={{ fontSize: tokens.fontSize.base, fontWeight: 700, color: tokens.colors.text, marginTop: tokens.spacing[1] }}>
                    {profileData?.qualification || 'Diploma in Medical Laboratory Technology (DMLT)'}
                  </div>
                  <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, marginTop: tokens.spacing[1] }}>
                    Certified phlebotomy and doorstep sample collection
                  </div>
                </Card>
              </div>
            )}
          </Card>

          {/* Documents & Verification */}
          <Card padding="lg">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: tokens.spacing[4],
                paddingBottom: tokens.spacing[3],
                borderBottom: `1px solid ${tokens.colors.border}`,
                flexWrap: 'wrap',
                gap: tokens.spacing[2],
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2] }}>
                <FileText size={20} color={tokens.colors.primary} aria-hidden="true" />
                <h2 className="vit-h2">Submitted documents and verification</h2>
              </div>
              <Badge variant="neutral">{documents.length} document(s) on file</Badge>
            </div>

            <div
              style={{
                backgroundColor: tokens.colors.surfaceSubtle,
                border: `1px solid ${tokens.colors.border}`,
                borderRadius: tokens.radius.md,
                padding: tokens.spacing[3],
                marginBottom: tokens.spacing[4],
                display: 'flex',
                alignItems: 'center',
                gap: tokens.spacing[2],
                fontSize: tokens.fontSize.xs,
                color: tokens.colors.textSecondary,
              }}
            >
              <ShieldAlert size={18} color={tokens.colors.primary} style={{ flexShrink: 0 }} aria-hidden="true" />
              <span>
                <strong>Security:</strong> Healthcare credentials are encrypted in transit and at rest. Only authorized Vitlojas verification administrators approve credentials.
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[3] }}>
              {requiredDocTypes.map((req) => {
                const uploadedDoc = documents.find((d) => d.documentType === req.type);
                const status: DocumentStatus = uploadedDoc ? uploadedDoc.status : 'NOT_UPLOADED';

                return (
                  <Card
                    key={req.type}
                    padding="md"
                    style={{
                      backgroundColor: status === 'REJECTED' ? tokens.colors.dangerBg : tokens.colors.surfaceSubtle,
                      borderColor: status === 'REJECTED' ? tokens.colors.dangerBorder : tokens.colors.border,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: tokens.spacing[3],
                    }}
                  >
                    <div style={{ flex: 1, minWidth: '240px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
                        <span style={{ fontSize: tokens.fontSize.base, fontWeight: 700, color: tokens.colors.text }}>
                          {req.label}
                        </span>
                        {getStatusBadge(status)}
                      </div>
                      <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, marginTop: tokens.spacing[1] }}>
                        {uploadedDoc
                          ? `Uploaded ${new Date(uploadedDoc.uploadedAt).toLocaleDateString('en-IN')}: ${uploadedDoc.originalName}`
                          : req.desc}
                      </div>
                      {uploadedDoc?.rejectionReason && (
                        <div
                          style={{
                            fontSize: tokens.fontSize.xs,
                            color: tokens.colors.dangerText,
                            fontWeight: 600,
                            marginTop: tokens.spacing[2],
                            backgroundColor: tokens.colors.surface,
                            border: `1px solid ${tokens.colors.dangerBorder}`,
                            padding: `${tokens.spacing[1]} ${tokens.spacing[2]}`,
                            borderRadius: tokens.radius.xs,
                          }}
                        >
                          Rejection reason: {uploadedDoc.rejectionReason}
                        </div>
                      )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
                      {uploadedDoc && (
                        <>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => setPreviewDoc(uploadedDoc)}
                            leftIcon={<Eye size={14} aria-hidden="true" />}
                          >
                            View file
                          </Button>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={async () => {
                              try {
                                const res = await api.get(`/documents/view/${uploadedDoc._id}?download=true`, {
                                  responseType: 'blob',
                                });
                                const url = URL.createObjectURL(res.data);
                                const a = document.createElement('a');
                                a.href = url;
                                a.download = uploadedDoc.originalName || `${req.type}.pdf`;
                                document.body.appendChild(a);
                                a.click();
                                document.body.removeChild(a);
                                setTimeout(() => URL.revokeObjectURL(url), 10000);
                              } catch {
                                toast.error('Failed to download document.');
                              }
                            }}
                            leftIcon={<Download size={14} aria-hidden="true" />}
                          >
                            Download
                          </Button>
                        </>
                      )}

                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={() => handleOpenUploadModal(req.type, req.label)}
                        leftIcon={<Upload size={14} aria-hidden="true" />}
                      >
                        {uploadedDoc ? 'Re-upload' : 'Upload'}
                      </Button>
                    </div>
                  </Card>
                );
              })}
            </div>
          </Card>
        </>
      )}

      {/* Edit Profile Modal */}
      <Modal
        open={showEditModal}
        onClose={() => !savingEdit && setShowEditModal(false)}
        title="Edit profile details"
        description="Update your practice address, session rate, and biography"
        size="md"
      >
        <form
          ref={editFormRef}
          noValidate
          onSubmit={handleEditSubmit}
          style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}
        >
          <Select
            label="Gender preference"
            value={editGender}
            onChange={(e: any) => setEditGender(e.target.value)}
            options={[
              { value: 'MALE', label: 'Male' },
              { value: 'FEMALE', label: 'Female' },
              { value: 'UNDISCLOSED', label: 'Prefer not to disclose' },
            ]}
          />

          <Input
            id="edit-charges"
            label="Standard charges per session (₹)"
            type="number"
            inputMode="numeric"
            min={100}
            max={5000}
            required
            value={editCharges}
            onChange={(e) => {
              setEditCharges(Number(e.target.value));
              if (editErrors.charges) setEditErrors((p) => ({ ...p, charges: '' }));
            }}
            onBlur={() => validateEditForm()}
            error={editErrors.charges}
          />

          <Input
            label="Address line / Street"
            type="text"
            value={editAddress}
            onChange={(e) => setEditAddress(e.target.value)}
            placeholder="e.g. 104, Malviya Nagar"
          />

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: tokens.spacing[3] }}>
            <Input
              label="City"
              type="text"
              value={editCity}
              onChange={(e) => setEditCity(e.target.value)}
              placeholder="Indore"
            />
            <Select
              label="State"
              value={editState}
              onChange={(e) => setEditState(e.target.value)}
              options={INDIAN_STATES_AND_UTS.map((st) => ({ value: st, label: st }))}
            />
            <Input
              id="edit-pincode"
              label="Pincode"
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={editPincode}
              onChange={(e) => {
                setEditPincode(e.target.value.replace(/\D/g, '').slice(0, 6));
                if (editErrors.pincode) setEditErrors((p) => ({ ...p, pincode: '' }));
              }}
              onBlur={() => validateEditForm()}
              placeholder="452001"
              error={editErrors.pincode}
            />
          </div>

          <div className="ui-field">
            <label htmlFor="edit-bio" className="ui-label">
              Professional bio
            </label>
            <textarea
              id="edit-bio"
              rows={3}
              value={editBio}
              onChange={(e) => setEditBio(e.target.value)}
              className="ui-input"
              style={{ minHeight: '96px', height: 'auto', padding: tokens.spacing[3], resize: 'vertical' }}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: tokens.spacing[2] }}>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setShowEditModal(false)}
              disabled={savingEdit}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              loading={savingEdit}
              loadingText="Saving..."
            >
              Save profile
            </Button>
          </div>
        </form>
      </Modal>

      {/* Document Upload / Re-upload Modal */}
      <Modal
        open={showUploadModal}
        onClose={() => !uploading && setShowUploadModal(false)}
        title={selectedDocLabel || 'Upload document'}
        description="Secure document upload (PDF, JPG, PNG, or WEBP under 10 MB)"
        size="sm"
      >
        {uploadFeedback && (
          <div
            role="alert"
            style={{
              padding: tokens.spacing[3],
              borderRadius: tokens.radius.md,
              marginBottom: tokens.spacing[4],
              fontSize: tokens.fontSize.xs,
              fontWeight: 600,
              backgroundColor: uploadFeedback.type === 'success' ? tokens.colors.successBg : tokens.colors.dangerBg,
              color: uploadFeedback.type === 'success' ? tokens.colors.successText : tokens.colors.dangerText,
              border: `1px solid ${uploadFeedback.type === 'success' ? tokens.colors.successBorder : tokens.colors.dangerBorder}`,
            }}
          >
            {uploadFeedback.message}
          </div>
        )}

        <form onSubmit={handleUploadSubmit} style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}>
          <button
            type="button"
            onClick={() => document.getElementById('doc-file-input')?.click()}
            style={{
              border: `2px dashed ${tokens.colors.borderStrong}`,
              borderRadius: tokens.radius.md,
              padding: tokens.spacing[6],
              textAlign: 'center',
              backgroundColor: tokens.colors.surfaceSubtle,
              cursor: 'pointer',
              width: '100%',
            }}
          >
            <Upload size={28} color={tokens.colors.primary} style={{ margin: `0 auto ${tokens.spacing[2]}` }} aria-hidden="true" />
            <div style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, color: tokens.colors.text }}>
              {uploadFile ? uploadFile.name : 'Click to select file'}
            </div>
            <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, marginTop: '2px' }}>
              {['PROFILE_PHOTO', 'SELFIE'].includes(selectedDocType)
                ? 'JPG, JPEG, PNG, WEBP (Max 10 MB)'
                : 'PDF, JPG, PNG, WEBP (Max 10 MB)'}
            </div>
          </button>

          <input
            id="doc-file-input"
            type="file"
            accept={
              ['PROFILE_PHOTO', 'SELFIE'].includes(selectedDocType)
                ? '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp'
                : '.pdf,image/png,image/jpeg,image/jpg,image/webp'
            }
            style={{ display: 'none' }}
            onChange={(e) => {
              if (e.target.files && e.target.files[0]) {
                setUploadFile(e.target.files[0]);
                setUploadFeedback(null);
              }
            }}
          />

          <div
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: tokens.spacing[2],
              fontSize: tokens.fontSize.xs,
              color: tokens.colors.textMuted,
              lineHeight: 1.45,
            }}
          >
            <Info size={14} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
            <span>
              Re-uploading a document sets its status to <strong>UNDER REVIEW</strong> for administrative audit.
            </span>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: tokens.spacing[2] }}>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setShowUploadModal(false)}
              disabled={uploading}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              loading={uploading}
              loadingText="Uploading..."
              disabled={!uploadFile}
            >
              Submit document
            </Button>
          </div>
        </form>
      </Modal>

      {previewDoc && (
        <DocumentViewerModal
          docId={previewDoc._id}
          docType={previewDoc.documentType}
          originalName={previewDoc.originalName || previewDoc.documentType}
          mimeTypeHint={previewDoc.mimeType}
          onClose={() => setPreviewDoc(null)}
        />
      )}
    </div>
  );
};

export default ProviderMyProfilePage;
