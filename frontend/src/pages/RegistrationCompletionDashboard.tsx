import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  FileText,
  GraduationCap,
  Languages,
  ShieldCheck,
  Upload,
  User,
  X,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { tokens } from '../theme/tokens';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Input,
  PasswordInput,
  Select,
  SkeletonCard,
  focusFirstInvalidField,
  useToast,
} from '../components/ui';

export const RegistrationCompletionDashboard: React.FC = () => {
  const { updateUser, refreshUser } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();

  const step1Ref = useRef<HTMLDivElement>(null);
  const step2Ref = useRef<HTMLDivElement>(null);
  const step4Ref = useRef<HTMLDivElement>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [loadFailed, setLoadFailed] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [data, setData] = useState<any>(null);
  const [stepErrors, setStepErrors] = useState<Record<string, string>>({});

  const [lang, setLang] = useState<'en' | 'hi'>('en');
  const [activeEditingStep, setActiveEditingStep] = useState<number | null>(null);

  const [formData, setFormData] = useState({
    fullName: '',
    gender: 'UNDISCLOSED',
    city: '',
    qualification: '',
    collegeName: '',
    courseName: '',
    experienceType: 'YEARS',
    experienceValue: 1,
    aadhaarDocId: '',
    panDocId: '',
    degreeDocId: '',
    profilePhotoDocId: '',
    accountHolderName: '',
    accountNumber: '',
    ifscCode: '',
    bankName: '',
  });

  const [uploadingDoc, setUploadingDoc] = useState<string | null>(null);

  const fetchProgress = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    setLoadFailed(false);
    try {
      const res = await api.get('/providers/registration-progress');
      if (res.data?.success) {
        setData(res.data);
        const p = res.data.profile || {};
        const b = res.data.breakdown?.sections?.bank || {};
        setFormData({
          fullName: p.fullName || '',
          gender: p.gender || 'UNDISCLOSED',
          city: p.city || '',
          qualification: p.qualification || '',
          collegeName: p.education?.collegeName || '',
          courseName: p.education?.courseName || '',
          experienceType: p.experienceType || 'YEARS',
          experienceValue: p.experienceValue || 1,
          aadhaarDocId: p.aadhaarDocId || '',
          panDocId: p.panDocId || '',
          degreeDocId: p.degreeDocId || '',
          profilePhotoDocId: p.profilePhotoDocId || p.selfieDocId || '',
          accountHolderName: b.accountHolderName || '',
          accountNumber: '',
          ifscCode: b.ifscCode || '',
          bankName: b.bankName || '',
        });
      }
    } catch (err: any) {
      setLoadFailed(true);
      setErrorMsg(err?.response?.data?.message || 'Failed to load registration progress.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProgress();
  }, [fetchProgress]);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const stepParam = params.get('step');
    if (stepParam) {
      const stepNum = parseInt(stepParam, 10);
      if (stepNum >= 1 && stepNum <= 5) {
        setActiveEditingStep(stepNum);
      }
    }
  }, [location.search]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, docType: string) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 10 * 1024 * 1024) {
      const msg = 'Document file size exceeds the 10 MB limit.';
      setErrorMsg(msg);
      toast.error(msg);
      e.target.value = '';
      return;
    }

    const lowerName = (file.name || '').toLowerCase();
    const declaredMime = String(file.type || '').trim().toLowerCase();
    const allowedMimes = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (
      !/\.(pdf|jpe?g|png|webp)$/i.test(lowerName) ||
      (declaredMime && declaredMime !== 'application/octet-stream' && !allowedMimes.includes(declaredMime))
    ) {
      const msg = 'Invalid file format. Please upload PDF, JPG, JPEG, PNG, or WEBP.';
      setErrorMsg(msg);
      toast.error(msg);
      e.target.value = '';
      return;
    }

    setUploadingDoc(docType);
    setErrorMsg('');
    try {
      const uploadForm = new FormData();
      uploadForm.append('document', file);
      uploadForm.append('documentType', docType);

      const res = await api.post('/documents/upload', uploadForm, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      const uploadedDoc = res.data?.document;
      const uploadedDocId = uploadedDoc?.docId || uploadedDoc?.id || uploadedDoc?._id;
      if (res.data?.success && uploadedDocId) {
        const updatePayload: any = { step: 3 };
        if (docType === 'AADHAAR') updatePayload.aadhaarDocId = uploadedDocId;
        else if (docType === 'PAN') updatePayload.panDocId = uploadedDocId;
        else if (docType === 'DEGREE') updatePayload.degreeDocId = uploadedDocId;
        else if (docType === 'PROFILE_PHOTO') updatePayload.profilePhotoDocId = uploadedDocId;

        await api.post('/providers/save-registration-progress', updatePayload);
        await fetchProgress();
        if (docType === 'PROFILE_PHOTO' && refreshUser) {
          void refreshUser();
        }
        const msg =
          lang === 'hi'
            ? 'दस्तावेज़ सफलतापूर्वक अपलोड और सेव किया गया!'
            : 'Document uploaded and progress saved.';
        setSuccessMsg(msg);
        toast.success(msg);
        setTimeout(() => setSuccessMsg(''), 3000);
      } else {
        const msg = res.data?.message || 'Document upload failed without a valid reference ID.';
        setErrorMsg(msg);
        toast.error(msg);
      }
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        'Failed to upload document. Check file format (PDF/JPG/PNG/WEBP under 10 MB).';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setUploadingDoc(null);
      e.target.value = '';
    }
  };

  const handleSaveStep = async (stepNum: number) => {
    const errs: Record<string, string> = {};
    if (stepNum === 1) {
      if (!formData.fullName.trim()) errs.fullName = 'Full name is required.';
      if (!formData.city.trim()) errs.city = 'Service city is required.';
    } else if (stepNum === 2) {
      if (!formData.qualification.trim()) errs.qualification = 'Qualification degree is required.';
    } else if (stepNum === 4) {
      if (!formData.accountHolderName.trim()) errs.accountHolderName = 'Account holder name is required.';
      if (!formData.ifscCode.trim() || !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(formData.ifscCode.trim())) {
        errs.ifscCode = 'Enter a valid 11-character IFSC code (e.g., SBIN0001234).';
      }
      if (!formData.bankName.trim()) errs.bankName = 'Bank name is required.';
    }

    if (Object.keys(errs).length > 0) {
      setStepErrors(errs);
      const container = stepNum === 1 ? step1Ref.current : stepNum === 2 ? step2Ref.current : step4Ref.current;
      focusFirstInvalidField(container);
      return;
    }

    setStepErrors({});
    setSaving(true);
    setErrorMsg('');
    try {
      const payload: any = { step: stepNum };

      if (stepNum === 1) {
        payload.fullName = formData.fullName;
        payload.gender = formData.gender;
        payload.city = formData.city;
      } else if (stepNum === 2) {
        payload.qualification = formData.qualification;
        payload.experienceType = formData.experienceType;
        payload.experienceValue = formData.experienceValue;
        payload.education = {
          collegeName: formData.collegeName,
          courseName: formData.courseName || formData.qualification,
        };
      } else if (stepNum === 4) {
        payload.bankDetails = {
          accountHolderName: formData.accountHolderName,
          accountNumber: formData.accountNumber,
          ifscCode: formData.ifscCode,
          bankName: formData.bankName,
        };
      }

      const res = await api.post('/providers/save-registration-progress', payload);
      if (res.data?.success) {
        await fetchProgress();
        setActiveEditingStep(null);
        const msg = lang === 'hi' ? 'विवरण सफलतापूर्वक सहेजा गया!' : 'Details saved successfully.';
        setSuccessMsg(msg);
        toast.success(msg);
        setTimeout(() => setSuccessMsg(''), 3000);
      }
    } catch (err: any) {
      const msg = err?.response?.data?.message || 'Failed to save progress.';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmSubmitFinal = async () => {
    setSubmitting(true);
    setErrorMsg('');
    try {
      const res = await api.post('/providers/submit-registration');
      if (res.data?.success) {
        const msg =
          lang === 'hi'
            ? 'आपका आवेदन सफलतापूर्वक जमा कर दिया गया है और एडमिन सत्यापन के अधीन है।'
            : 'Your application has been submitted and is pending admin verification.';
        setSuccessMsg(msg);
        toast.success(msg);
        setShowSubmitConfirm(false);
        if (updateUser) {
          updateUser({ verificationStatus: 'PENDING_VERIFICATION' as any });
        }
        await fetchProgress();
      }
    } catch (err: any) {
      const msg = err?.response?.data?.message || 'Failed to submit registration.';
      setErrorMsg(msg);
      toast.error(msg);
      setShowSubmitConfirm(false);
    } finally {
      setSubmitting(false);
    }
  };

  const breakdown = data?.breakdown || {};
  const sections = breakdown.sections || {};
  const progressPct = breakdown.progressPercentage || 0;
  const isComplete =
    progressPct === 100 ||
    breakdown.status === 'VERIFIED' ||
    breakdown.status === 'PENDING_VERIFICATION';

  const t = {
    title:
      lang === 'hi'
        ? 'प्रोवाइडर रजिस्ट्रेशन पूर्णता डैशबोर्ड'
        : 'Provider Registration Completion Dashboard',
    subtitle:
      lang === 'hi'
        ? 'विट्लोजास हेल्थकेयर प्लेटफॉर्म पर अपनी सेवाओं को लाइव करने के लिए सभी अनिवार्य चरणों को पूरा करें।'
        : 'Complete all mandatory sections to activate your healthcare profile on Vitlojas.',
    continueBtn: lang === 'hi' ? 'रजिस्ट्रेशन जारी रखें' : 'Continue registration',
    step1: lang === 'hi' ? 'व्यक्तिगत विवरण' : 'Personal Details',
    step2: lang === 'hi' ? 'व्यावसायिक विवरण' : 'Professional Details',
    step3: lang === 'hi' ? 'दस्तावेज़ और प्रमाणपत्र' : 'Documents & Certificates',
    step4: lang === 'hi' ? 'बैंक विवरण' : 'Bank Details',
    step5: lang === 'hi' ? 'अंतिम सबमिशन' : 'Final Submission',
    completed: lang === 'hi' ? 'पूर्ण' : 'Completed',
    incomplete: lang === 'hi' ? 'अधूरा' : 'Incomplete',
    underReview: lang === 'hi' ? 'समीक्षाधीन' : 'Under review',
    actionRequired: lang === 'hi' ? 'कार्रवाई आवश्यक (अस्वीकृत)' : 'Action required (Rejected)',
    notStarted: lang === 'hi' ? 'शुरू नहीं हुआ' : 'Not started',
    readyToSubmit: lang === 'hi' ? 'सबमिट करने के लिए तैयार' : 'Ready to submit',
    locked: lang === 'hi' ? 'अवरुद्ध (पहले पिछले चरण पूरे करें)' : 'Locked (Complete previous steps)',
  };

  const getStatusBadgeProps = (
    status: string
  ): { label: string; variant: 'success' | 'info' | 'danger' | 'warning' | 'neutral'; icon: React.ReactNode } => {
    switch (status) {
      case 'COMPLETED':
      case 'VERIFIED':
        return { label: t.completed, variant: 'success', icon: <CheckCircle2 size={13} aria-hidden="true" /> };
      case 'UNDER_REVIEW':
        return { label: t.underReview, variant: 'info', icon: <Clock size={13} aria-hidden="true" /> };
      case 'REJECTED':
      case 'ACTION_REQUIRED':
        return { label: t.actionRequired, variant: 'danger', icon: <AlertTriangle size={13} aria-hidden="true" /> };
      case 'READY_TO_SUBMIT':
        return { label: t.readyToSubmit, variant: 'warning', icon: <Check size={13} aria-hidden="true" /> };
      case 'INCOMPLETE':
        return { label: t.incomplete, variant: 'warning', icon: <AlertCircle size={13} aria-hidden="true" /> };
      case 'LOCKED':
        return { label: t.locked, variant: 'neutral', icon: <X size={13} aria-hidden="true" /> };
      default:
        return { label: t.notStarted, variant: 'neutral', icon: null };
    }
  };

  const renderBadge = (status: string) => {
    const b = getStatusBadgeProps(status);
    return (
      <Badge variant={b.variant} hideIcon icon={b.icon}>
        {b.label}
      </Badge>
    );
  };

  return (
    <div className="vit-page" style={{ maxWidth: '860px' }}>
      {/* Header */}
      <div
        className="vit-page-header"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          flexWrap: 'wrap',
          gap: tokens.spacing[4],
        }}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: tokens.spacing[3], flex: 1, minWidth: '240px' }}>
          <button
            type="button"
            className="ui-icon-btn"
            aria-label="Back to dashboard"
            onClick={() => navigate('/provider/dashboard')}
          >
            <ArrowLeft size={18} aria-hidden="true" />
          </button>
          <div>
            <div className="vit-eyebrow">
              Vitlojas onboarding • {breakdown.status || 'INCOMPLETE'}
            </div>
            <h1 className="vit-h1">{t.title}</h1>
            <p className="vit-subtitle">{t.subtitle}</p>
          </div>
        </div>

        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}
          leftIcon={<Languages size={15} aria-hidden="true" />}
        >
          {lang === 'en' ? 'हिंदी में बदलें (Hindi)' : 'Switch to English'}
        </Button>
      </div>

      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}>
          <SkeletonCard lines={3} />
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
        </div>
      ) : loadFailed ? (
        <EmptyState
          variant="error"
          title="Could not load registration progress"
          description={errorMsg}
          actionLabel="Try again"
          onAction={fetchProgress}
        />
      ) : (
        <>
          {successMsg && (
            <div
              role="status"
              style={{
                backgroundColor: tokens.colors.successBg,
                border: `1px solid ${tokens.colors.successBorder}`,
                color: tokens.colors.successText,
                padding: tokens.spacing[4],
                borderRadius: tokens.radius.md,
                marginBottom: tokens.spacing[4],
                fontWeight: 600,
                fontSize: tokens.fontSize.sm,
                display: 'flex',
                alignItems: 'center',
                gap: tokens.spacing[2],
              }}
            >
              <CheckCircle2 size={18} aria-hidden="true" />
              <span>{successMsg}</span>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              style={{
                backgroundColor: tokens.colors.dangerBg,
                border: `1px solid ${tokens.colors.dangerBorder}`,
                color: tokens.colors.dangerText,
                padding: tokens.spacing[4],
                borderRadius: tokens.radius.md,
                marginBottom: tokens.spacing[4],
                fontWeight: 600,
                fontSize: tokens.fontSize.sm,
                display: 'flex',
                alignItems: 'center',
                gap: tokens.spacing[2],
              }}
            >
              <AlertCircle size={18} aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Progress Banner */}
          <Card padding="lg" style={{ marginBottom: tokens.spacing[6] }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: tokens.spacing[3],
                marginBottom: tokens.spacing[3],
              }}
            >
              <div>
                <div className="vit-eyebrow">
                  {lang === 'hi' ? 'कुल पूर्णता प्रगति' : 'Total completion progress'}
                </div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: tokens.spacing[2], marginTop: '2px' }}>
                  <span
                    style={{
                      fontSize: tokens.fontSize['2xl'],
                      fontWeight: 700,
                      color: progressPct >= 80 ? tokens.colors.successText : tokens.colors.primary,
                    }}
                  >
                    {progressPct}%
                  </span>
                  <span style={{ fontSize: tokens.fontSize.sm, color: tokens.colors.textMuted }}>
                    ({breakdown.completedSections?.length || 0} / 5{' '}
                    {lang === 'hi' ? 'चरण पूर्ण' : 'sections completed'})
                  </span>
                </div>
              </div>

              {!isComplete && (
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  onClick={() => setActiveEditingStep(breakdown.firstIncompleteStep || 1)}
                  rightIcon={<ArrowRight size={16} aria-hidden="true" />}
                >
                  {t.continueBtn}
                </Button>
              )}
            </div>

            <div
              style={{
                height: '10px',
                backgroundColor: tokens.colors.surfaceSubtle,
                borderRadius: tokens.radius.full,
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  height: '100%',
                  width: `${progressPct}%`,
                  backgroundColor:
                    progressPct >= 80
                      ? tokens.colors.success
                      : progressPct >= 50
                      ? tokens.colors.warning
                      : tokens.colors.primary,
                  borderRadius: tokens.radius.full,
                }}
              />
            </div>

            {breakdown.missingRequirements?.length > 0 && (
              <div
                style={{
                  marginTop: tokens.spacing[4],
                  backgroundColor: tokens.colors.warningBg,
                  padding: tokens.spacing[3],
                  borderRadius: tokens.radius.md,
                  border: `1px solid ${tokens.colors.warningBorder}`,
                }}
              >
                <div style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.warningText, marginBottom: tokens.spacing[1] }}>
                  {lang === 'hi' ? 'बाकी अनिवार्य आवश्यकताएं:' : 'Pending mandatory requirements:'}
                </div>
                <ul style={{ margin: 0, paddingLeft: '1.25rem', fontSize: tokens.fontSize.xs, color: tokens.colors.warningText }}>
                  {breakdown.missingRequirements.map((req: string, idx: number) => (
                    <li key={idx}>{req}</li>
                  ))}
                </ul>
              </div>
            )}

            {breakdown.rejectedDocuments?.length > 0 && (
              <div
                style={{
                  marginTop: tokens.spacing[4],
                  backgroundColor: tokens.colors.dangerBg,
                  padding: tokens.spacing[3],
                  borderRadius: tokens.radius.md,
                  border: `1px solid ${tokens.colors.dangerBorder}`,
                }}
              >
                <div
                  style={{
                    fontSize: tokens.fontSize.xs,
                    fontWeight: 700,
                    color: tokens.colors.dangerText,
                    marginBottom: tokens.spacing[1],
                    display: 'flex',
                    alignItems: 'center',
                    gap: tokens.spacing[1],
                  }}
                >
                  <AlertTriangle size={15} aria-hidden="true" />
                  <span>
                    {lang === 'hi'
                      ? 'अस्वीकृत दस्तावेज़ (प्रतिस्थापन आवश्यक):'
                      : 'Rejected documents (replacement required):'}
                  </span>
                </div>
                <ul style={{ margin: 0, paddingLeft: '1.25rem', fontSize: tokens.fontSize.xs, color: tokens.colors.dangerText }}>
                  {breakdown.rejectedDocuments.map((doc: any, idx: number) => (
                    <li key={idx}>
                      <strong>{doc.documentType}</strong>: {doc.rejectionReason}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Card>

          {/* 5 Step Cards */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}>
            {/* Step 1: Personal Details */}
            <Card padding="lg">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: tokens.spacing[3] }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[3] }}>
                  <div
                    style={{
                      width: '40px',
                      height: '40px',
                      borderRadius: tokens.radius.md,
                      backgroundColor: tokens.colors.primaryLight,
                      color: tokens.colors.primary,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <User size={20} aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="vit-h2" style={{ fontSize: tokens.fontSize.base }}>{t.step1}</h2>
                    <span style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
                      {lang === 'hi' ? 'नाम, मोबाइल, ईमेल, लिंग और सेवा शहर' : 'Name, mobile, email, gender, and service city'}
                    </span>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2] }}>
                  {renderBadge(sections.personal?.status)}
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setStepErrors({});
                      setActiveEditingStep(activeEditingStep === 1 ? null : 1);
                    }}
                  >
                    {activeEditingStep === 1 ? 'Collapse' : 'Update'}
                  </Button>
                </div>
              </div>

              {activeEditingStep === 1 && (
                <div
                  ref={step1Ref}
                  style={{
                    marginTop: tokens.spacing[4],
                    paddingTop: tokens.spacing[4],
                    borderTop: `1px solid ${tokens.colors.border}`,
                  }}
                >
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                      gap: tokens.spacing[4],
                      marginBottom: tokens.spacing[4],
                    }}
                  >
                    <Input
                      id="reg-full-name"
                      label="Full name"
                      required
                      value={formData.fullName}
                      onChange={(e) => {
                        setFormData({ ...formData, fullName: e.target.value });
                        if (stepErrors.fullName) setStepErrors((p) => ({ ...p, fullName: '' }));
                      }}
                      placeholder="e.g. Dr. Ramesh Sharma"
                      error={stepErrors.fullName}
                    />
                    <Select
                      label="Gender"
                      value={formData.gender}
                      onChange={(e) => setFormData({ ...formData, gender: e.target.value })}
                      options={[
                        { value: 'MALE', label: 'Male' },
                        { value: 'FEMALE', label: 'Female' },
                        { value: 'UNDISCLOSED', label: 'Prefer not to say' },
                      ]}
                    />
                    <Input
                      id="reg-city"
                      label="Service city"
                      required
                      value={formData.city}
                      onChange={(e) => {
                        setFormData({ ...formData, city: e.target.value });
                        if (stepErrors.city) setStepErrors((p) => ({ ...p, city: '' }));
                      }}
                      placeholder="e.g. Indore"
                      error={stepErrors.city}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    loading={saving}
                    loadingText="Saving..."
                    onClick={() => handleSaveStep(1)}
                  >
                    Save personal details
                  </Button>
                </div>
              )}
            </Card>

            {/* Step 2: Professional Details */}
            <Card padding="lg">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: tokens.spacing[3] }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[3] }}>
                  <div
                    style={{
                      width: '40px',
                      height: '40px',
                      borderRadius: tokens.radius.md,
                      backgroundColor: tokens.colors.secondaryLight,
                      color: tokens.colors.secondary,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <GraduationCap size={20} aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="vit-h2" style={{ fontSize: tokens.fontSize.base }}>{t.step2}</h2>
                    <span style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
                      {lang === 'hi' ? 'योग्यता, कॉलेज का नाम और कार्य अनुभव' : 'Qualification, college, and experience'}
                    </span>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2] }}>
                  {renderBadge(sections.professional?.status)}
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setStepErrors({});
                      setActiveEditingStep(activeEditingStep === 2 ? null : 2);
                    }}
                  >
                    {activeEditingStep === 2 ? 'Collapse' : 'Update'}
                  </Button>
                </div>
              </div>

              {activeEditingStep === 2 && (
                <div
                  ref={step2Ref}
                  style={{
                    marginTop: tokens.spacing[4],
                    paddingTop: tokens.spacing[4],
                    borderTop: `1px solid ${tokens.colors.border}`,
                  }}
                >
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                      gap: tokens.spacing[4],
                      marginBottom: tokens.spacing[4],
                    }}
                  >
                    <Input
                      id="reg-qualification"
                      label="Qualification degree"
                      required
                      value={formData.qualification}
                      onChange={(e) => {
                        setFormData({ ...formData, qualification: e.target.value });
                        if (stepErrors.qualification) setStepErrors((p) => ({ ...p, qualification: '' }));
                      }}
                      placeholder="e.g. BPT / MPT / BSc Nursing"
                      error={stepErrors.qualification}
                    />
                    <Input
                      label="College or institute name"
                      value={formData.collegeName}
                      onChange={(e) => setFormData({ ...formData, collegeName: e.target.value })}
                      placeholder="e.g. MGM Medical College, Indore"
                    />
                    <Input
                      label="Total experience (years)"
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={50}
                      value={formData.experienceValue}
                      onChange={(e) =>
                        setFormData({ ...formData, experienceValue: parseInt(e.target.value, 10) || 0 })
                      }
                    />
                  </div>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    loading={saving}
                    loadingText="Saving..."
                    onClick={() => handleSaveStep(2)}
                  >
                    Save professional details
                  </Button>
                </div>
              )}
            </Card>

            {/* Step 3: Documents */}
            <Card padding="lg">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: tokens.spacing[3] }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[3] }}>
                  <div
                    style={{
                      width: '40px',
                      height: '40px',
                      borderRadius: tokens.radius.md,
                      backgroundColor: tokens.colors.warningBg,
                      color: tokens.colors.warningText,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <FileText size={20} aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="vit-h2" style={{ fontSize: tokens.fontSize.base }}>{t.step3}</h2>
                    <span style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
                      {lang === 'hi' ? 'आधार, पैन, डिग्री और प्रोफाइल फोटो' : 'Aadhaar, PAN, degree, and profile photo'}
                    </span>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2] }}>
                  {renderBadge(sections.documents?.status)}
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setActiveEditingStep(activeEditingStep === 3 ? null : 3)}
                  >
                    {activeEditingStep === 3 ? 'Collapse' : 'Upload / Replace'}
                  </Button>
                </div>
              </div>

              {activeEditingStep === 3 && (
                <div
                  style={{
                    marginTop: tokens.spacing[4],
                    paddingTop: tokens.spacing[4],
                    borderTop: `1px solid ${tokens.colors.border}`,
                  }}
                >
                  <p style={{ fontSize: tokens.fontSize.sm, color: tokens.colors.textMuted, margin: `0 0 ${tokens.spacing[4]}` }}>
                    {lang === 'hi'
                      ? 'स्पष्ट फोटो या पीडीएफ दस्तावेज अपलोड करें। अस्वीकृत दस्तावेजों के लिए स्पष्ट प्रति दोबारा अपलोड करें।'
                      : 'Upload clear image or PDF copies. For rejected documents, upload a readable replacement.'}
                  </p>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: tokens.spacing[4] }}>
                    {[
                      { type: 'PROFILE_PHOTO', title: 'Profile Photograph (Required)', id: formData.profilePhotoDocId, uploadLabel: 'Upload Photo', replaceLabel: 'Update Photo', accept: '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp' },
                      { type: 'AADHAAR', title: 'Aadhaar Card', id: formData.aadhaarDocId, uploadLabel: 'Upload Aadhaar', replaceLabel: 'Replace Aadhaar', accept: '.pdf,.jpg,.jpeg,.png,.webp' },
                      { type: 'PAN', title: 'PAN Card', id: formData.panDocId, uploadLabel: 'Upload PAN', replaceLabel: 'Replace PAN', accept: '.pdf,.jpg,.jpeg,.png,.webp' },
                      { type: 'DEGREE', title: 'Degree / Student ID', id: formData.degreeDocId, uploadLabel: 'Upload Degree', replaceLabel: 'Replace Degree', accept: '.pdf,.jpg,.jpeg,.png,.webp' },
                    ].map((doc) => (
                      <div
                        key={doc.type}
                        style={{
                          border: doc.id
                            ? `1px solid ${tokens.colors.successBorder}`
                            : `1px dashed ${tokens.colors.borderStrong}`,
                          backgroundColor: doc.id ? tokens.colors.successBg : tokens.colors.surfaceSubtle,
                          padding: tokens.spacing[4],
                          borderRadius: tokens.radius.md,
                          textAlign: 'center',
                        }}
                      >
                        <div style={{ fontWeight: 700, fontSize: tokens.fontSize.sm, marginBottom: tokens.spacing[2], color: tokens.colors.text }}>
                          {doc.title}
                        </div>
                        {doc.id && (
                          <div style={{ marginBottom: tokens.spacing[2] }}>
                            <Badge variant="success">Uploaded</Badge>
                          </div>
                        )}
                        <label
                          className="ui-btn ui-btn--secondary ui-btn--sm"
                          style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: tokens.spacing[1] }}
                        >
                          <Upload size={14} aria-hidden="true" />
                          <span>
                            {uploadingDoc === doc.type ? 'Uploading...' : doc.id ? doc.replaceLabel : doc.uploadLabel}
                          </span>
                          <input
                            type="file"
                            accept={doc.accept}
                            onChange={(e) => handleFileUpload(e, doc.type)}
                            style={{ display: 'none' }}
                          />
                        </label>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </Card>

            {/* Step 4: Bank Details */}
            <Card padding="lg">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: tokens.spacing[3] }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[3] }}>
                  <div
                    style={{
                      width: '40px',
                      height: '40px',
                      borderRadius: tokens.radius.md,
                      backgroundColor: tokens.colors.surfaceSubtle,
                      color: tokens.colors.textSecondary,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <CreditCard size={20} aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="vit-h2" style={{ fontSize: tokens.fontSize.base }}>{t.step4}</h2>
                    <span style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
                      {lang === 'hi' ? 'प्रत्यक्ष भुगतान और सेटलमेंट के लिए बैंक खाता' : 'Bank account for direct payouts and settlements'}
                    </span>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2] }}>
                  {renderBadge(sections.bank?.status)}
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setStepErrors({});
                      setActiveEditingStep(activeEditingStep === 4 ? null : 4);
                    }}
                  >
                    {activeEditingStep === 4 ? 'Collapse' : 'Update'}
                  </Button>
                </div>
              </div>

              {activeEditingStep === 4 && (
                <div
                  ref={step4Ref}
                  style={{
                    marginTop: tokens.spacing[4],
                    paddingTop: tokens.spacing[4],
                    borderTop: `1px solid ${tokens.colors.border}`,
                  }}
                >
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                      gap: tokens.spacing[4],
                      marginBottom: tokens.spacing[4],
                    }}
                  >
                    <Input
                      id="reg-bank-holder"
                      label="Account holder name"
                      required
                      value={formData.accountHolderName}
                      onChange={(e) => {
                        setFormData({ ...formData, accountHolderName: e.target.value });
                        if (stepErrors.accountHolderName) setStepErrors((p) => ({ ...p, accountHolderName: '' }));
                      }}
                      placeholder="As printed on bank passbook"
                      error={stepErrors.accountHolderName}
                    />
                    <PasswordInput
                      id="reg-bank-account"
                      label="Bank account number"
                      inputMode="numeric"
                      autoComplete="off"
                      value={formData.accountNumber}
                      onChange={(e) => setFormData({ ...formData, accountNumber: e.target.value })}
                      placeholder="Enter account number"
                      helperText={
                        sections.bank?.maskedAccountNumber
                          ? `Current on file: ${sections.bank.maskedAccountNumber}`
                          : undefined
                      }
                    />
                    <Input
                      id="reg-ifsc"
                      label="IFSC code"
                      required
                      maxLength={11}
                      value={formData.ifscCode}
                      onChange={(e) => {
                        setFormData({ ...formData, ifscCode: e.target.value.toUpperCase() });
                        if (stepErrors.ifscCode) setStepErrors((p) => ({ ...p, ifscCode: '' }));
                      }}
                      placeholder="e.g. SBIN0001234"
                      error={stepErrors.ifscCode}
                    />
                    <Input
                      id="reg-bank-name"
                      label="Bank name"
                      required
                      value={formData.bankName}
                      onChange={(e) => {
                        setFormData({ ...formData, bankName: e.target.value });
                        if (stepErrors.bankName) setStepErrors((p) => ({ ...p, bankName: '' }));
                      }}
                      placeholder="e.g. State Bank of India"
                      error={stepErrors.bankName}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    loading={saving}
                    loadingText="Saving..."
                    onClick={() => handleSaveStep(4)}
                  >
                    Save bank details
                  </Button>
                </div>
              )}
            </Card>

            {/* Step 5: Final Submission */}
            <Card padding="lg">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: tokens.spacing[3] }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[3] }}>
                  <div
                    style={{
                      width: '40px',
                      height: '40px',
                      borderRadius: tokens.radius.md,
                      backgroundColor: tokens.colors.successBg,
                      color: tokens.colors.successText,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <ShieldCheck size={20} aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="vit-h2" style={{ fontSize: tokens.fontSize.base }}>{t.step5}</h2>
                    <span style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
                      {lang === 'hi'
                        ? 'सत्यापन के लिए एडमिन को आवेदन जमा करें'
                        : 'Submit application to admin for verification'}
                    </span>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2] }}>
                  {renderBadge(sections.submission?.status)}
                  {sections.submission?.canSubmit && (
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      style={{ backgroundColor: tokens.colors.success, borderColor: tokens.colors.success }}
                      onClick={() => setShowSubmitConfirm(true)}
                    >
                      Submit profile now
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          </div>
        </>
      )}

      <ConfirmDialog
        open={showSubmitConfirm}
        onClose={() => !submitting && setShowSubmitConfirm(false)}
        onConfirm={handleConfirmSubmitFinal}
        title={lang === 'hi' ? 'प्रोफ़ाइल सबमिट करें?' : 'Submit profile for verification?'}
        message={
          lang === 'hi'
            ? 'क्या आप सुनिश्चित हैं कि आप अपनी प्रोफाइल एडमिन सत्यापन के लिए सबमिट करना चाहते हैं?'
            : 'Are you sure you want to submit your profile and credentials for administrative verification?'
        }
        confirmLabel={lang === 'hi' ? 'हाँ, सबमिट करें' : 'Submit profile'}
        cancelLabel={lang === 'hi' ? 'रद्द करें' : 'Review again'}
        loading={submitting}
      />
    </div>
  );
};

export default RegistrationCompletionDashboard;
