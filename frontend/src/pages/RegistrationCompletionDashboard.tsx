import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { showValidationAlert } from '../utils/formValidationAlert';
import {
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  FileText,
  CreditCard,
  User,
  GraduationCap,
  Upload,
  ShieldCheck,
  ArrowRight,
  ChevronRight,
  Clock,
  Languages,
  RotateCw,
  Building2,
  Check,
  X,
} from 'lucide-react';

export const RegistrationCompletionDashboard: React.FC = () => {
  const { user, updateUser } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [data, setData] = useState<any>(null);

  // Localization Language (English / Hindi)
  const [lang, setLang] = useState<'en' | 'hi'>('en');

  // Active step / modal for editing
  const [activeEditingStep, setActiveEditingStep] = useState<number | null>(null);

  // Form State for editing / completing steps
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
    accountHolderName: '',
    accountNumber: '',
    ifscCode: '',
    bankName: '',
  });

  const [uploadingDoc, setUploadingDoc] = useState<string | null>(null);

  const fetchProgress = async () => {
    setLoading(true);
    setErrorMsg('');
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
          accountHolderName: b.accountHolderName || '',
          accountNumber: '',
          ifscCode: b.ifscCode || '',
          bankName: b.bankName || '',
        });
      }
    } catch (err: any) {
      console.error('Failed to load registration progress', err);
      setErrorMsg(err.response?.data?.message || 'Failed to load registration progress');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProgress();
  }, []);

  // Check URL query parameters for step to jump to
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
      showValidationAlert([msg]);
      e.target.value = '';
      return;
    }

    const lowerName = (file.name || '').toLowerCase();
    const declaredMime = String(file.type || '').trim().toLowerCase();
    const allowedMimes = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!/\.(pdf|jpe?g|png|webp)$/i.test(lowerName) || (declaredMime && declaredMime !== 'application/octet-stream' && !allowedMimes.includes(declaredMime))) {
      const msg = 'Invalid file format. Please upload PDF, JPG, JPEG, PNG, or WEBP.';
      setErrorMsg(msg);
      showValidationAlert([msg]);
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
        // Save to backend immediately
        const updatePayload: any = { step: 3 };
        if (docType === 'AADHAAR') updatePayload.aadhaarDocId = uploadedDocId;
        else if (docType === 'PAN') updatePayload.panDocId = uploadedDocId;
        else if (docType === 'DEGREE') updatePayload.degreeDocId = uploadedDocId;
        else if (docType === 'PROFILE_PHOTO') updatePayload.profilePhotoDocId = uploadedDocId;

        await api.post('/providers/save-registration-progress', updatePayload);
        await fetchProgress();
        setSuccessMsg(
          lang === 'hi'
            ? 'दस्तावेज़ सफलतापूर्वक अपलोड और सेव किया गया!'
            : 'Document uploaded and progress saved successfully!'
        );
        setTimeout(() => setSuccessMsg(''), 3000);
      } else {
        const msg = res.data?.message || 'Document upload failed without a valid reference ID.';
        setErrorMsg(msg);
        showValidationAlert([msg]);
      }
    } catch (err: any) {
      const msg = err.response?.data?.message || 'Failed to upload document. Please check file format (PDF/JPG/PNG/WEBP under 10MB).';
      setErrorMsg(msg);
      showValidationAlert([msg]);
    } finally {
      setUploadingDoc(null);
      e.target.value = '';
    }
  };

  const handleSaveStep = async (stepNum: number) => {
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
        setSuccessMsg(
          lang === 'hi' ? 'विवरण सफलतापूर्वक सहेजा गया!' : 'Details saved successfully!'
        );
        setTimeout(() => setSuccessMsg(''), 3000);
      }
    } catch (err: any) {
      setErrorMsg(err.response?.data?.message || 'Failed to save progress');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitFinal = async () => {
    if (!window.confirm(
      lang === 'hi'
        ? 'क्या आप सुनिश्चित हैं कि आप अपनी प्रोफाइल एडमिन सत्यापन के लिए सबमिट करना चाहते हैं?'
        : 'Are you sure you want to submit your profile for Admin Verification?'
    )) return;

    setSubmitting(true);
    setErrorMsg('');
    try {
      const res = await api.post('/providers/submit-registration');
      if (res.data?.success) {
        setSuccessMsg(
          lang === 'hi'
            ? 'बधाई हो! आपका आवेदन सफलतापूर्वक जमा कर दिया गया है। आपका खाता एडमिन सत्यापन के अधीन है।'
            : 'Congratulations! Your application has been submitted successfully and is pending Admin Verification.'
        );
        if (updateUser) {
          updateUser({ verificationStatus: 'PENDING_VERIFICATION' as any });
        }
        await fetchProgress();
      }
    } catch (err: any) {
      setErrorMsg(err.response?.data?.message || 'Failed to submit registration');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="container" style={{ maxWidth: '840px', margin: '4rem auto', textAlign: 'center' }}>
        <RotateCw className="animate-spin" size={36} color="#0284c7" style={{ margin: '0 auto 1rem' }} />
        <p style={{ fontWeight: 700, color: '#64748b' }}>
          {lang === 'hi' ? 'रजिस्ट्रेशन डैशबोर्ड लोड हो रहा है...' : 'Loading registration dashboard...'}
        </p>
      </div>
    );
  }

  const breakdown = data?.breakdown || {};
  const sections = breakdown.sections || {};
  const progressPct = breakdown.progressPercentage || 0;
  const isComplete = progressPct === 100 || breakdown.status === 'VERIFIED' || breakdown.status === 'PENDING_VERIFICATION';

  const t = {
    title: lang === 'hi' ? 'प्रोवाइडर रजिस्ट्रेशन पूर्णता डैशबोर्ड' : 'Provider Registration Completion Dashboard',
    subtitle:
      lang === 'hi'
        ? 'विट्लोजास हेल्थकेयर प्लेटफॉर्म पर अपनी सेवाओं को लाइव करने के लिए सभी अनिवार्य चरणों को पूरा करें।'
        : 'Complete all mandatory sections to activate your healthcare profile on the Vitlojas marketplace.',
    continueBtn: lang === 'hi' ? 'रजिस्ट्रेशन जारी रखें' : 'Continue Registration',
    step1: lang === 'hi' ? '1. व्यक्तिगत विवरण' : '1. Personal Details',
    step2: lang === 'hi' ? '2. व्यावसायिक विवरण' : '2. Professional Details',
    step3: lang === 'hi' ? '3. दस्तावेज़ और प्रमाणपत्र' : '3. Documents & Certificates',
    step4: lang === 'hi' ? '4. बैंक विवरण' : '4. Bank Details',
    step5: lang === 'hi' ? '5. अंतिम सबमिशन' : '5. Final Submission',
    completed: lang === 'hi' ? 'पूर्ण' : 'Completed',
    incomplete: lang === 'hi' ? 'अधूरा' : 'Incomplete',
    underReview: lang === 'hi' ? 'समीक्षाधीन' : 'Under Review',
    actionRequired: lang === 'hi' ? 'कार्रवाई आवश्यक (अस्वीकृत)' : 'Action Required (Rejected)',
    notStarted: lang === 'hi' ? 'शुरू नहीं हुआ' : 'Not Started',
    readyToSubmit: lang === 'hi' ? 'सबमिट करने के लिए तैयार' : 'Ready to Submit',
    locked: lang === 'hi' ? 'अवरुद्ध (पहले पिछले चरण पूरे करें)' : 'Locked (Complete previous steps first)',
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'COMPLETED':
      case 'VERIFIED':
        return { label: t.completed, bg: '#dcfce7', color: '#166534', icon: <CheckCircle2 size={14} /> };
      case 'UNDER_REVIEW':
        return { label: t.underReview, bg: '#dbeafe', color: '#1e40af', icon: <Clock size={14} /> };
      case 'REJECTED':
      case 'ACTION_REQUIRED':
        return { label: t.actionRequired, bg: '#fee2e2', color: '#991b1b', icon: <AlertTriangle size={14} /> };
      case 'READY_TO_SUBMIT':
        return { label: t.readyToSubmit, bg: '#fef3c7', color: '#92400e', icon: <Check size={14} /> };
      case 'INCOMPLETE':
        return { label: t.incomplete, bg: '#ffedd5', color: '#c2410c', icon: <AlertCircle size={14} /> };
      case 'LOCKED':
        return { label: t.locked, bg: '#f1f5f9', color: '#64748b', icon: <X size={14} /> };
      default:
        return { label: t.notStarted, bg: '#f1f5f9', color: '#94a3b8', icon: null };
    }
  };

  return (
    <div className="container" style={{ maxWidth: '860px', margin: '0 auto', padding: '1.5rem 1rem 5rem' }}>
      {/* Top Header & Language Toggle */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
          marginBottom: '1.5rem',
        }}
      >
        <div>
          <span style={{ fontSize: '0.8rem', color: '#0284c7', fontWeight: 800 }}>
            VITLOJAS ONBOARDING • {breakdown.status || 'INCOMPLETE'}
          </span>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 900, color: '#0f172a', margin: '0.2rem 0' }}>
            {t.title}
          </h1>
          <p style={{ color: '#64748b', fontSize: '0.88rem', margin: 0 }}>{t.subtitle}</p>
        </div>

        {/* English / Hindi Toggle */}
        <button
          type="button"
          onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}
          className="btn btn-outline btn-sm"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
            fontWeight: 800,
            borderRadius: '10px',
            borderColor: '#cbd5e1',
          }}
        >
          <Languages size={15} color="#0284c7" />
          <span>{lang === 'en' ? 'हिंदी में बदलें (Hindi)' : 'Switch to English'}</span>
        </button>
      </div>

      {/* Success / Error Messages */}
      {successMsg && (
        <div
          style={{
            backgroundColor: '#f0fdf4',
            border: '1px solid #bbf7d0',
            color: '#166534',
            padding: '1rem',
            borderRadius: '12px',
            marginBottom: '1.25rem',
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
          }}
        >
          <CheckCircle2 size={18} /> {successMsg}
        </div>
      )}

      {errorMsg && (
        <div
          style={{
            backgroundColor: '#fef2f2',
            border: '1px solid #fca5a5',
            color: '#991b1b',
            padding: '1rem',
            borderRadius: '12px',
            marginBottom: '1.25rem',
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
          }}
        >
          <AlertCircle size={18} /> {errorMsg}
        </div>
      )}

      {/* Prominent Progress Header Banner */}
      <div
        className="card"
        style={{
          padding: '1.5rem',
          borderRadius: '18px',
          border: '1px solid #e2e8f0',
          backgroundColor: '#ffffff',
          marginBottom: '1.5rem',
          boxShadow: '0 4px 12px rgba(0,0,0,0.03)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
          <div>
            <span style={{ fontSize: '0.82rem', color: '#64748b', fontWeight: 700 }}>
              {lang === 'hi' ? 'कुल पूर्णता प्रगति' : 'Total Completion Progress'}
            </span>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem' }}>
              <span style={{ fontSize: '2rem', fontWeight: 900, color: progressPct >= 80 ? '#16a34a' : '#0284c7' }}>
                {progressPct}%
              </span>
              <span style={{ fontSize: '0.85rem', color: '#64748b' }}>
                ({breakdown.completedSections?.length || 0} / 5 {lang === 'hi' ? 'चरण पूर्ण' : 'sections completed'})
              </span>
            </div>
          </div>

          {!isComplete && (
            <button
              type="button"
              onClick={() => setActiveEditingStep(breakdown.firstIncompleteStep || 1)}
              className="btn btn-primary"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                fontWeight: 800,
                padding: '0.65rem 1.25rem',
                borderRadius: '12px',
              }}
            >
              <span>{t.continueBtn}</span>
              <ArrowRight size={16} />
            </button>
          )}
        </div>

        {/* Dynamic Progress Bar */}
        <div
          style={{
            height: '10px',
            backgroundColor: '#e2e8f0',
            borderRadius: '999px',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              height: '100%',
              width: `${progressPct}%`,
              backgroundColor: progressPct >= 80 ? '#16a34a' : progressPct >= 50 ? '#f59e0b' : '#0284c7',
              borderRadius: '999px',
              transition: 'width 0.4s ease',
            }}
          />
        </div>

        {/* Missing Requirements List */}
        {breakdown.missingRequirements?.length > 0 && (
          <div style={{ marginTop: '1rem', backgroundColor: '#fffbeb', padding: '0.75rem 1rem', borderRadius: '10px', border: '1px solid #fef3c7' }}>
            <div style={{ fontSize: '0.8rem', fontWeight: 800, color: '#92400e', marginBottom: '0.25rem' }}>
              {lang === 'hi' ? 'बाकी अनिवार्य आवश्यकताएं:' : 'Pending Mandatory Requirements:'}
            </div>
            <ul style={{ margin: 0, paddingLeft: '1.2rem', fontSize: '0.78rem', color: '#b45309' }}>
              {breakdown.missingRequirements.map((req: string, idx: number) => (
                <li key={idx}>{req}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Rejected Documents Alert */}
        {breakdown.rejectedDocuments?.length > 0 && (
          <div style={{ marginTop: '1rem', backgroundColor: '#fef2f2', padding: '0.75rem 1rem', borderRadius: '10px', border: '1px solid #fca5a5' }}>
            <div style={{ fontSize: '0.82rem', fontWeight: 800, color: '#991b1b', marginBottom: '0.35rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <AlertTriangle size={16} />
              {lang === 'hi' ? 'अस्वीकृत दस्तावेज़ (प्रतिस्थापन आवश्यक):' : 'Rejected Documents (Replacement Required):'}
            </div>
            {breakdown.rejectedDocuments.map((doc: any, idx: number) => (
              <div key={idx} style={{ fontSize: '0.8rem', color: '#7f1d1d', marginBottom: '0.25rem' }}>
                • <strong>{doc.documentType}</strong>: {doc.rejectionReason}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 5 CHECKLIST CARDS */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        {/* CARD 1: PERSONAL DETAILS */}
        <div
          className="card"
          style={{
            padding: '1.25rem 1.5rem',
            borderRadius: '16px',
            border: '1px solid #e2e8f0',
            backgroundColor: '#ffffff',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <div style={{ width: '40px', height: '40px', borderRadius: '10px', backgroundColor: '#e0f2fe', color: '#0284c7', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <User size={20} />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>{t.step1}</h3>
                <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                  {lang === 'hi' ? 'नाम, मोबाइल, ईमेल, लिंग और सेवा शहर' : 'Name, Mobile, Gmail, Gender & Service City'}
                </span>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              {(() => {
                const b = getStatusBadge(sections.personal?.status);
                return (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', backgroundColor: b.bg, color: b.color, padding: '4px 10px', borderRadius: '8px', fontSize: '0.78rem', fontWeight: 800 }}>
                    {b.icon} {b.label}
                  </span>
                );
              })()}
              <button
                type="button"
                onClick={() => setActiveEditingStep(activeEditingStep === 1 ? null : 1)}
                className="btn btn-outline btn-sm"
                style={{ fontWeight: 700 }}
              >
                {activeEditingStep === 1 ? 'Collapse' : 'Update'}
              </button>
            </div>
          </div>

          {activeEditingStep === 1 && (
            <div style={{ marginTop: '1.25rem', paddingTop: '1.25rem', borderTop: '1px solid #f1f5f9' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem', marginBottom: '1rem' }}>
                <div>
                  <label className="form-label" style={{ fontSize: '0.82rem', fontWeight: 700 }}>Full Name</label>
                  <input
                    type="text"
                    value={formData.fullName}
                    onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                    className="form-input"
                    placeholder="e.g. Dr. Ramesh Sharma"
                  />
                </div>
                <div>
                  <label className="form-label" style={{ fontSize: '0.82rem', fontWeight: 700 }}>Gender</label>
                  <select
                    value={formData.gender}
                    onChange={(e) => setFormData({ ...formData, gender: e.target.value })}
                    className="form-select"
                  >
                    <option value="MALE">Male</option>
                    <option value="FEMALE">Female</option>
                    <option value="UNDISCLOSED">Prefer not to say</option>
                  </select>
                </div>
                <div>
                  <label className="form-label" style={{ fontSize: '0.82rem', fontWeight: 700 }}>Service City / Location</label>
                  <input
                    type="text"
                    value={formData.city}
                    onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                    className="form-input"
                    placeholder="e.g. Indore"
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleSaveStep(1)}
                disabled={saving}
                className="btn btn-primary btn-sm"
                style={{ fontWeight: 800 }}
              >
                {saving ? 'Saving...' : 'Save Personal Details'}
              </button>
            </div>
          )}
        </div>

        {/* CARD 2: PROFESSIONAL DETAILS */}
        <div
          className="card"
          style={{
            padding: '1.25rem 1.5rem',
            borderRadius: '16px',
            border: '1px solid #e2e8f0',
            backgroundColor: '#ffffff',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <div style={{ width: '40px', height: '40px', borderRadius: '10px', backgroundColor: '#ccfbf1', color: '#0d9488', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <GraduationCap size={20} />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>{t.step2}</h3>
                <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                  {lang === 'hi' ? 'योग्यता, कॉलेज का नाम और कार्य अनुभव' : 'Qualification, College & Experience'}
                </span>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              {(() => {
                const b = getStatusBadge(sections.professional?.status);
                return (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', backgroundColor: b.bg, color: b.color, padding: '4px 10px', borderRadius: '8px', fontSize: '0.78rem', fontWeight: 800 }}>
                    {b.icon} {b.label}
                  </span>
                );
              })()}
              <button
                type="button"
                onClick={() => setActiveEditingStep(activeEditingStep === 2 ? null : 2)}
                className="btn btn-outline btn-sm"
                style={{ fontWeight: 700 }}
              >
                {activeEditingStep === 2 ? 'Collapse' : 'Update'}
              </button>
            </div>
          </div>

          {activeEditingStep === 2 && (
            <div style={{ marginTop: '1.25rem', paddingTop: '1.25rem', borderTop: '1px solid #f1f5f9' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem', marginBottom: '1rem' }}>
                <div>
                  <label className="form-label" style={{ fontSize: '0.82rem', fontWeight: 700 }}>Qualification Degree</label>
                  <input
                    type="text"
                    value={formData.qualification}
                    onChange={(e) => setFormData({ ...formData, qualification: e.target.value })}
                    className="form-input"
                    placeholder="e.g. BPT / MPT / BSc Nursing"
                  />
                </div>
                <div>
                  <label className="form-label" style={{ fontSize: '0.82rem', fontWeight: 700 }}>College / Institute Name</label>
                  <input
                    type="text"
                    value={formData.collegeName}
                    onChange={(e) => setFormData({ ...formData, collegeName: e.target.value })}
                    className="form-input"
                    placeholder="e.g. MGM Medical College, Indore"
                  />
                </div>
                <div>
                  <label className="form-label" style={{ fontSize: '0.82rem', fontWeight: 700 }}>Total Experience (Years)</label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={formData.experienceValue}
                    onChange={(e) => setFormData({ ...formData, experienceValue: parseInt(e.target.value, 10) || 0 })}
                    className="form-input"
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleSaveStep(2)}
                disabled={saving}
                className="btn btn-primary btn-sm"
                style={{ fontWeight: 800 }}
              >
                {saving ? 'Saving...' : 'Save Professional Details'}
              </button>
            </div>
          )}
        </div>

        {/* CARD 3: DOCUMENTS */}
        <div
          className="card"
          style={{
            padding: '1.25rem 1.5rem',
            borderRadius: '16px',
            border: '1px solid #e2e8f0',
            backgroundColor: '#ffffff',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <div style={{ width: '40px', height: '40px', borderRadius: '10px', backgroundColor: '#fef3c7', color: '#b45309', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <FileText size={20} />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>{t.step3}</h3>
                <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                  {lang === 'hi' ? 'आधार, पैन, डिग्री और प्रोफाइल फोटो' : 'Aadhaar, PAN, Degree & Profile Photo'}
                </span>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              {(() => {
                const b = getStatusBadge(sections.documents?.status);
                return (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', backgroundColor: b.bg, color: b.color, padding: '4px 10px', borderRadius: '8px', fontSize: '0.78rem', fontWeight: 800 }}>
                    {b.icon} {b.label}
                  </span>
                );
              })()}
              <button
                type="button"
                onClick={() => setActiveEditingStep(activeEditingStep === 3 ? null : 3)}
                className="btn btn-outline btn-sm"
                style={{ fontWeight: 700 }}
              >
                {activeEditingStep === 3 ? 'Collapse' : 'Upload / Replace'}
              </button>
            </div>
          </div>

          {activeEditingStep === 3 && (
            <div style={{ marginTop: '1.25rem', paddingTop: '1.25rem', borderTop: '1px solid #f1f5f9' }}>
              <p style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: '1rem' }}>
                {lang === 'hi'
                  ? 'स्पष्ट फोटो या पीडीएफ दस्तावेज अपलोड करें। अस्वीकृत दस्तावेजों के लिए कृपया स्पष्ट प्रति दोबारा अपलोड करें।'
                  : 'Upload clear image or PDF copies. For any rejected documents, please re-upload a clear readable replacement.'}
              </p>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem' }}>
                {/* Aadhaar Upload */}
                <div style={{ border: `1px ${formData.aadhaarDocId ? 'solid #86efac' : 'dashed #cbd5e1'}`, backgroundColor: formData.aadhaarDocId ? '#f0fdf4' : 'transparent', padding: '1rem', borderRadius: '12px', textAlign: 'center' }}>
                  <div style={{ fontWeight: 700, fontSize: '0.85rem', marginBottom: '0.5rem' }}>
                    Aadhaar Card {formData.aadhaarDocId && <span style={{ color: '#15803d' }}>✓ Uploaded</span>}
                  </div>
                  <label className="btn btn-outline btn-sm" style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    <Upload size={14} />
                    <span>{uploadingDoc === 'AADHAAR' ? 'Uploading...' : formData.aadhaarDocId ? 'Replace Aadhaar' : 'Upload Aadhaar'}</span>
                    <input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" onChange={(e) => handleFileUpload(e, 'AADHAAR')} style={{ display: 'none' }} />
                  </label>
                </div>

                {/* PAN Upload */}
                <div style={{ border: `1px ${formData.panDocId ? 'solid #86efac' : 'dashed #cbd5e1'}`, backgroundColor: formData.panDocId ? '#f0fdf4' : 'transparent', padding: '1rem', borderRadius: '12px', textAlign: 'center' }}>
                  <div style={{ fontWeight: 700, fontSize: '0.85rem', marginBottom: '0.5rem' }}>
                    PAN Card {formData.panDocId && <span style={{ color: '#15803d' }}>✓ Uploaded</span>}
                  </div>
                  <label className="btn btn-outline btn-sm" style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    <Upload size={14} />
                    <span>{uploadingDoc === 'PAN' ? 'Uploading...' : formData.panDocId ? 'Replace PAN' : 'Upload PAN'}</span>
                    <input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" onChange={(e) => handleFileUpload(e, 'PAN')} style={{ display: 'none' }} />
                  </label>
                </div>

                {/* Degree Upload */}
                <div style={{ border: `1px ${formData.degreeDocId ? 'solid #86efac' : 'dashed #cbd5e1'}`, backgroundColor: formData.degreeDocId ? '#f0fdf4' : 'transparent', padding: '1rem', borderRadius: '12px', textAlign: 'center' }}>
                  <div style={{ fontWeight: 700, fontSize: '0.85rem', marginBottom: '0.5rem' }}>
                    Degree / Student ID {formData.degreeDocId && <span style={{ color: '#15803d' }}>✓ Uploaded</span>}
                  </div>
                  <label className="btn btn-outline btn-sm" style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    <Upload size={14} />
                    <span>{uploadingDoc === 'DEGREE' ? 'Uploading...' : formData.degreeDocId ? 'Replace Degree' : 'Upload Degree'}</span>
                    <input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" onChange={(e) => handleFileUpload(e, 'DEGREE')} style={{ display: 'none' }} />
                  </label>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* CARD 4: BANK DETAILS */}
        <div
          className="card"
          style={{
            padding: '1.25rem 1.5rem',
            borderRadius: '16px',
            border: '1px solid #e2e8f0',
            backgroundColor: '#ffffff',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <div style={{ width: '40px', height: '40px', borderRadius: '10px', backgroundColor: '#f1f5f9', color: '#475569', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <CreditCard size={20} />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>{t.step4}</h3>
                <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                  {lang === 'hi' ? 'प्रत्यक्ष भुगतान और सेटलमेंट के लिए बैंक खाता' : 'Bank Account for Direct Payouts & Settlements'}
                </span>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              {(() => {
                const b = getStatusBadge(sections.bank?.status);
                return (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', backgroundColor: b.bg, color: b.color, padding: '4px 10px', borderRadius: '8px', fontSize: '0.78rem', fontWeight: 800 }}>
                    {b.icon} {b.label}
                  </span>
                );
              })()}
              <button
                type="button"
                onClick={() => setActiveEditingStep(activeEditingStep === 4 ? null : 4)}
                className="btn btn-outline btn-sm"
                style={{ fontWeight: 700 }}
              >
                {activeEditingStep === 4 ? 'Collapse' : 'Update'}
              </button>
            </div>
          </div>

          {activeEditingStep === 4 && (
            <div style={{ marginTop: '1.25rem', paddingTop: '1.25rem', borderTop: '1px solid #f1f5f9' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem', marginBottom: '1rem' }}>
                <div>
                  <label className="form-label" style={{ fontSize: '0.82rem', fontWeight: 700 }}>Account Holder Name</label>
                  <input
                    type="text"
                    value={formData.accountHolderName}
                    onChange={(e) => setFormData({ ...formData, accountHolderName: e.target.value })}
                    className="form-input"
                    placeholder="As printed on bank passbook"
                  />
                </div>
                <div>
                  <label className="form-label" style={{ fontSize: '0.82rem', fontWeight: 700 }}>
                    Bank Account Number {sections.bank?.maskedAccountNumber ? `(Current: ${sections.bank.maskedAccountNumber})` : ''}
                  </label>
                  <input
                    type="password"
                    value={formData.accountNumber}
                    onChange={(e) => setFormData({ ...formData, accountNumber: e.target.value })}
                    className="form-input"
                    placeholder="Enter account number"
                  />
                </div>
                <div>
                  <label className="form-label" style={{ fontSize: '0.82rem', fontWeight: 700 }}>IFSC Code</label>
                  <input
                    type="text"
                    maxLength={11}
                    value={formData.ifscCode}
                    onChange={(e) => setFormData({ ...formData, ifscCode: e.target.value.toUpperCase() })}
                    className="form-input"
                    placeholder="e.g. SBIN0001234"
                  />
                </div>
                <div>
                  <label className="form-label" style={{ fontSize: '0.82rem', fontWeight: 700 }}>Bank Name</label>
                  <input
                    type="text"
                    value={formData.bankName}
                    onChange={(e) => setFormData({ ...formData, bankName: e.target.value })}
                    className="form-input"
                    placeholder="e.g. State Bank of India"
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleSaveStep(4)}
                disabled={saving}
                className="btn btn-primary btn-sm"
                style={{ fontWeight: 800 }}
              >
                {saving ? 'Saving...' : 'Save Bank Details'}
              </button>
            </div>
          )}
        </div>

        {/* CARD 5: FINAL SUBMISSION */}
        <div
          className="card"
          style={{
            padding: '1.25rem 1.5rem',
            borderRadius: '16px',
            border: '1px solid #e2e8f0',
            backgroundColor: '#ffffff',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <div style={{ width: '40px', height: '40px', borderRadius: '10px', backgroundColor: '#ecfdf5', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <ShieldCheck size={20} />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>{t.step5}</h3>
                <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                  {lang === 'hi' ? 'सत्यापन के लिए एडमिन को आवेदन जमा करें' : 'Submit Application to Admin for Verification'}
                </span>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              {(() => {
                const b = getStatusBadge(sections.submission?.status);
                return (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', backgroundColor: b.bg, color: b.color, padding: '4px 10px', borderRadius: '8px', fontSize: '0.78rem', fontWeight: 800 }}>
                    {b.icon} {b.label}
                  </span>
                );
              })()}

              {sections.submission?.canSubmit && (
                <button
                  type="button"
                  onClick={handleSubmitFinal}
                  disabled={submitting}
                  className="btn btn-success btn-sm"
                  style={{ fontWeight: 800 }}
                >
                  {submitting ? 'Submitting...' : 'Submit Profile Now'}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

