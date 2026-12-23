import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { ProviderDocumentItem, DocumentStatus } from '../types';
import { INDIAN_STATES_AND_UTS } from '../utils/location';
import { DocumentViewerModal } from '../components/DocumentViewerModal';
import { showValidationAlert } from '../utils/formValidationAlert';
import {
  User,
  ShieldCheck,
  Award,
  Clock,
  MapPin,
  Calendar,
  Phone,
  Mail,
  FileText,
  Upload,
  Download,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Eye,
  Edit2,
  X,
  Building2,
  GraduationCap,
  Briefcase,
  Layers,
  ChevronRight,
  ExternalLink,
  ShieldAlert,
  Save,
  RotateCw
} from 'lucide-react';

export const ProviderMyProfilePage: React.FC = () => {
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [profileData, setProfileData] = useState<any>(null);
  const [documents, setDocuments] = useState<ProviderDocumentItem[]>([]);
  const [userData, setUserData] = useState<any>(null);

  // Edit Modal State
  const [showEditModal, setShowEditModal] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editBio, setEditBio] = useState('');
  const [editCharges, setEditCharges] = useState<number>(450);
  const [editAddress, setEditAddress] = useState('');
  const [editCity, setEditCity] = useState('');
  const [editState, setEditState] = useState('');
  const [editPincode, setEditPincode] = useState('');
  const [editGender, setEditGender] = useState<'MALE' | 'FEMALE' | 'UNDISCLOSED'>('UNDISCLOSED');

  // Re-upload Modal State
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [selectedDocType, setSelectedDocType] = useState<string>('');
  const [selectedDocLabel, setSelectedDocLabel] = useState<string>('');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadFeedback, setUploadFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Document Preview Modal State
  const [previewDoc, setPreviewDoc] = useState<ProviderDocumentItem | null>(null);

  const fetchFullProfile = async () => {
    try {
      const res = await api.get('/providers/me');
      if (res.data?.success) {
        setProfileData(res.data.profile);
        setDocuments(res.data.documents || []);
        setUserData(res.data.user);

        // Prepopulate edit fields
        const p = res.data.profile;
        setEditBio(p.bio || '');
        setEditCharges(p.chargesPerSession || 450);
        setEditAddress(p.address || p.houseNumber || '');
        setEditCity(p.city || '');
        setEditState(p.state || 'Madhya Pradesh');
        setEditPincode(p.pincode || '');
        setEditGender(p.gender || 'UNDISCLOSED');
      }
    } catch (err) {
      console.error('Failed to load full provider profile', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFullProfile();
  }, []);

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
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
        if (refreshUser) refreshUser();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to update profile details.');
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
      const msg = 'Please select a PDF, PNG, JPG, or WEBP document file to upload.';
      setUploadFeedback({ type: 'error', message: msg });
      showValidationAlert([msg]);
      return;
    }

    if (uploadFile.size > 10 * 1024 * 1024) {
      const msg = 'File exceeds maximum allowed 10 MB limit.';
      setUploadFeedback({ type: 'error', message: msg });
      showValidationAlert([msg]);
      return;
    }

    const lowerName = (uploadFile.name || '').toLowerCase();
    const declaredMime = String(uploadFile.type || '').trim().toLowerCase();
    const allowedMimes = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!/\.(pdf|jpe?g|png|webp)$/i.test(lowerName) || (declaredMime && declaredMime !== 'application/octet-stream' && !allowedMimes.includes(declaredMime))) {
      const msg = 'Invalid file format. Please upload PDF, JPG, JPEG, PNG, or WEBP.';
      setUploadFeedback({ type: 'error', message: msg });
      showValidationAlert([msg]);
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
        }

        setUploadFeedback({
          type: 'success',
          message: 'Document uploaded successfully! It is now UNDER REVIEW by Vitlojas compliance administrators.',
        });
        await fetchFullProfile();
        setTimeout(() => {
          setShowUploadModal(false);
        }, 1400);
      } else {
        const msg = res.data?.message || 'Document upload failed without a valid document ID.';
        setUploadFeedback({ type: 'error', message: msg });
        showValidationAlert([msg]);
      }
    } catch (err: any) {
      const msg =
        err.response?.data?.message ||
        'Failed to upload document. Please ensure format is PDF, PNG, JPG, or WEBP under 10MB.';
      setUploadFeedback({
        type: 'error',
        message: msg,
      });
      showValidationAlert([msg]);
    } finally {
      setUploading(false);
    }
  };

  const getStatusBadge = (status: DocumentStatus | string) => {
    switch (status) {
      case 'VERIFIED':
        return (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', backgroundColor: '#dcfce7', color: '#15803d', fontSize: '0.72rem', fontWeight: 800, padding: '0.2rem 0.55rem', borderRadius: '999px' }}>
            <CheckCircle2 size={13} color="#15803d" /> VERIFIED
          </span>
        );
      case 'UNDER_REVIEW':
        return (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', backgroundColor: '#fef3c7', color: '#b45309', fontSize: '0.72rem', fontWeight: 800, padding: '0.2rem 0.55rem', borderRadius: '999px' }}>
            <Clock size={13} color="#b45309" /> UNDER REVIEW
          </span>
        );
      case 'REJECTED':
        return (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', backgroundColor: '#fee2e2', color: '#b91c1c', fontSize: '0.72rem', fontWeight: 800, padding: '0.2rem 0.55rem', borderRadius: '999px' }}>
            <XCircle size={13} color="#b91c1c" /> REJECTED
          </span>
        );
      case 'UPLOADED':
        return (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', backgroundColor: '#e0f2fe', color: '#0369a1', fontSize: '0.72rem', fontWeight: 800, padding: '0.2rem 0.55rem', borderRadius: '999px' }}>
            <FileText size={13} color="#0369a1" /> UPLOADED
          </span>
        );
      default:
        return (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', backgroundColor: '#f1f5f9', color: '#64748b', fontSize: '0.72rem', fontWeight: 700, padding: '0.2rem 0.55rem', borderRadius: '999px' }}>
            <AlertTriangle size={13} color="#64748b" /> NOT UPLOADED
          </span>
        );
    }
  };

  if (loading) {
    return (
      <div className="container" style={{ padding: '4rem 1rem', textAlign: 'center' }}>
        <RotateCw size={36} className="animate-spin" color="#0284c7" style={{ margin: '0 auto 1rem' }} />
        <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#0f172a' }}>Loading Provider Profile...</h3>
      </div>
    );
  }

  const categoryName = profileData?.category?.name || 'Physiotherapy';
  const categorySlug = (profileData?.category?.slug || '').toLowerCase();
  const memberSince = userData?.createdAt
    ? new Date(userData.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })
    : '2026';

  // Category Document Checklist definitions
  const isPhysio = categorySlug.includes('physio') || (!categorySlug.includes('occupational') && !categorySlug.includes('elder') && !categorySlug.includes('lab'));
  const isOT = categorySlug.includes('occupational');
  const isElder = categorySlug.includes('elder') || categorySlug.includes('nurse');
  const isLab = categorySlug.includes('lab');

  // Determine standard required documents based on category
  const requiredDocTypes: { type: string; label: string; desc: string }[] = [];
  if (isPhysio || isOT) {
    requiredDocTypes.push({ type: 'DEGREE', label: `${isPhysio ? 'BPT / MPT' : 'BOT / MOT'} Degree Certificate`, desc: 'Recognized physiotherapy degree certificate or diploma' });
    requiredDocTypes.push({ type: 'STUDENT_ID', label: 'College Student ID / Proof', desc: 'College verification ID where applicable' });
    requiredDocTypes.push({ type: 'EXPERIENCE_CERT', label: 'Clinical Experience Certificate', desc: 'Hospital, clinic or center experience documentation' });
    requiredDocTypes.push({ type: 'AADHAAR', label: 'Aadhaar Card (Front & Back)', desc: 'Government verified citizen identity document' });
    requiredDocTypes.push({ type: 'PAN', label: 'PAN Card', desc: 'Tax identification card' });
    requiredDocTypes.push({ type: 'PROFILE_PHOTO', label: 'Verified Profile Photograph', desc: 'High-contrast professional profile headshot' });
  } else if (isElder) {
    requiredDocTypes.push({ type: 'NURSING_DEGREE', label: 'Nursing Degree / GNM Diploma', desc: 'GNM / ANM / B.Sc Nursing certificate' });
    requiredDocTypes.push({ type: 'NURSING_REG', label: 'State Nursing Council Registration', desc: 'Active state council registration certificate' });
    requiredDocTypes.push({ type: 'EXPERIENCE_CERT', label: 'Hospital/Clinic Experience Certificate', desc: 'Institutional care experience proof' });
    requiredDocTypes.push({ type: 'AADHAAR', label: 'Aadhaar Card', desc: 'Identity verification card' });
    requiredDocTypes.push({ type: 'PAN', label: 'PAN Card', desc: 'Tax identification card' });
  } else if (isLab) {
    requiredDocTypes.push({ type: 'LAB_CERT', label: 'Clinical Lab Registration Certificate', desc: 'Government certified laboratory establishment license' });
    requiredDocTypes.push({ type: 'DMLT_CERT', label: 'DMLT / Pathologist Qualification', desc: 'Certified medical lab technician certificate' });
    requiredDocTypes.push({ type: 'OWNER_AADHAAR', label: 'Lab Owner Aadhaar Card', desc: 'Owner identity document' });
    requiredDocTypes.push({ type: 'OWNER_PAN', label: 'Lab Business PAN Card', desc: 'Establishment tax identification' });
  }

  return (
    <div className="container" style={{ maxWidth: '960px', margin: '0 auto', padding: '1.5rem 1rem 5rem' }}>
      {/* Top Breadcrumb & Edit Action */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <span style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: 600 }}>Vitlojas Partner Portal • Profile</span>
          <h1 style={{ fontSize: '1.65rem', fontWeight: 900, color: '#0f172a', margin: '0.2rem 0 0', letterSpacing: '-0.02em' }}>
            Provider Profile & Documents
          </h1>
        </div>
        <button
          onClick={() => setShowEditModal(true)}
          className="btn btn-outline"
          style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', padding: '0.55rem 1rem', fontSize: '0.85rem', fontWeight: 800, borderRadius: '10px' }}
        >
          <Edit2 size={16} color="#0284c7" /> Edit Profile Details
        </button>
      </div>

      {/* Verification Status Banner */}
      <div
        style={{
          backgroundColor: userData?.verificationStatus === 'VERIFIED' ? '#f0fdf4' : userData?.verificationStatus === 'REJECTED' ? '#fef2f2' : '#fefce8',
          border: `1.5px solid ${userData?.verificationStatus === 'VERIFIED' ? '#bbf7d0' : userData?.verificationStatus === 'REJECTED' ? '#fecaca' : '#fef08a'}`,
          borderRadius: '16px',
          padding: '1.15rem 1.4rem',
          marginBottom: '1.75rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '1rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
          {userData?.verificationStatus === 'VERIFIED' ? (
            <div style={{ width: '42px', height: '42px', borderRadius: '50%', backgroundColor: '#dcfce7', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <ShieldCheck size={26} color="#15803d" />
            </div>
          ) : userData?.verificationStatus === 'REJECTED' ? (
            <div style={{ width: '42px', height: '42px', borderRadius: '50%', backgroundColor: '#fee2e2', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <XCircle size={26} color="#b91c1c" />
            </div>
          ) : (
            <div style={{ width: '42px', height: '42px', borderRadius: '50%', backgroundColor: '#fef3c7', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Clock size={26} color="#b45309" />
            </div>
          )}
          <div>
            <div style={{ fontSize: '1rem', fontWeight: 800, color: '#0f172a' }}>
              Verification Status:{' '}
              <span style={{ color: userData?.verificationStatus === 'VERIFIED' ? '#15803d' : userData?.verificationStatus === 'REJECTED' ? '#b91c1c' : '#b45309' }}>
                {userData?.verificationStatus || 'PENDING VERIFICATION'}
              </span>
            </div>
            <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '0.15rem' }}>
              {userData?.verificationStatus === 'VERIFIED'
                ? 'Your professional credentials and documents are verified by CarePulse Compliance Administrators.'
                : userData?.verificationStatus === 'REJECTED'
                ? `Verification rejected: ${userData?.rejectionReason || 'Please re-upload required credentials.'}`
                : 'Your profile and credentials are currently under administrative review.'}
            </div>
          </div>
        </div>
        <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 600 }}>
          Member Since: <strong>{memberSince}</strong>
        </div>
      </div>

      {/* SECTION 1: PERSONAL INFORMATION */}
      <div className="card" style={{ padding: '1.75rem', borderRadius: '18px', border: '1px solid #e2e8f0', marginBottom: '1.75rem', backgroundColor: '#ffffff' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1.25rem', borderBottom: '1px solid #f1f5f9', paddingBottom: '0.75rem' }}>
          <User size={20} color="#0284c7" />
          <h2 style={{ fontSize: '1.2rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>Personal Information</h2>
        </div>

        <div style={{ display: 'flex', gap: '2rem', flexWrap: 'wrap', alignItems: 'flex-start' }}>
          {/* Avatar / Photo with Re-upload button */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.65rem' }}>
            <div
              style={{
                width: '100px',
                height: '100px',
                borderRadius: '50%',
                backgroundColor: '#e0f2fe',
                color: '#0284c7',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '2.5rem',
                fontWeight: 900,
                overflow: 'hidden',
                border: '3px solid #0284c7',
                boxShadow: '0 4px 12px rgba(2, 132, 199, 0.15)',
              }}
            >
              {profileData?.photo ? (
                <img src={profileData.photo} alt={profileData.fullName} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                <span>{(profileData?.fullName || user?.fullName || 'P')[0].toUpperCase()}</span>
              )}
            </div>
            <button
              onClick={() => handleOpenUploadModal('PROFILE_PHOTO', 'Profile Photograph')}
              style={{
                fontSize: '0.75rem',
                fontWeight: 700,
                color: '#0284c7',
                background: 'none',
                border: '1px solid #bae6fd',
                borderRadius: '999px',
                padding: '0.25rem 0.65rem',
                cursor: 'pointer',
              }}
            >
              Change Photo
            </button>
          </div>

          {/* Details Grid */}
          <div style={{ flex: 1, minWidth: '280px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
            <div>
              <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b' }}>Full Name</div>
              <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#0f172a', marginTop: '0.1rem' }}>
                {profileData?.fullName || user?.fullName || 'Healthcare Specialist'}
              </div>
            </div>

            <div>
              <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b' }}>Registered Mobile</div>
              <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#0f172a', marginTop: '0.1rem' }}>
                {userData?.phone || user?.phone || 'Not configured'}
              </div>
            </div>

            <div>
              <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b' }}>Email Address</div>
              <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#0f172a', marginTop: '0.1rem' }}>
                {userData?.email || user?.email || 'Not configured'}
              </div>
            </div>

            <div>
              <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b' }}>Gender Preference</div>
              <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#0f172a', marginTop: '0.1rem' }}>
                {profileData?.gender || 'UNDISCLOSED'}
              </div>
            </div>

            <div>
              <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b' }}>Provider Category</div>
              <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#0284c7', marginTop: '0.1rem' }}>
                {categoryName}
              </div>
            </div>

            <div>
              <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b' }}>Clinical Experience</div>
              <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#0f172a', marginTop: '0.1rem' }}>
                {profileData?.experienceYears || 0} Years Experience
              </div>
            </div>

            <div>
              <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b' }}>Highest Qualification</div>
              <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#0f172a', marginTop: '0.1rem' }}>
                {profileData?.qualification || 'Certified Professional'}
              </div>
            </div>

            <div>
              <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b' }}>Standard Session Rate</div>
              <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#16a34a', marginTop: '0.1rem' }}>
                ₹{profileData?.chargesPerSession || 450} / session
              </div>
            </div>
          </div>
        </div>

        {/* Address & Bio details */}
        <div style={{ marginTop: '1.25rem', paddingTop: '1rem', borderTop: '1px solid #f1f5f9', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem' }}>
          <div>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
              <MapPin size={14} color="#0284c7" /> Registered Practice Address
            </div>
            <div style={{ fontSize: '0.88rem', fontWeight: 600, color: '#1e293b', marginTop: '0.2rem', lineHeight: 1.4 }}>
              {[profileData?.houseNumber, profileData?.street, profileData?.landmark, profileData?.city, profileData?.state, profileData?.pincode]
                .filter(Boolean)
                .join(', ') || profileData?.address || 'Address registered on file'}
            </div>
          </div>

          <div>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b' }}>Professional Bio</div>
            <div style={{ fontSize: '0.85rem', color: '#475569', marginTop: '0.2rem', lineHeight: 1.5 }}>
              {profileData?.bio || 'Dedicated healthcare specialist committed to restoring patient mobility and independence through quality therapeutic care.'}
            </div>
          </div>
        </div>
      </div>

      {/* SECTION 2: CATEGORY-SPECIFIC PROFESSIONAL INFORMATION */}
      <div className="card" style={{ padding: '1.75rem', borderRadius: '18px', border: '1px solid #e2e8f0', marginBottom: '1.75rem', backgroundColor: '#ffffff' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1.25rem', borderBottom: '1px solid #f1f5f9', paddingBottom: '0.75rem' }}>
          <GraduationCap size={20} color="#0d9488" />
          <h2 style={{ fontSize: '1.2rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>
            Professional Information: {categoryName}
          </h2>
        </div>

        {isPhysio && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1.25rem' }}>
            <div style={{ backgroundColor: '#f8fafc', padding: '1rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#0369a1', textTransform: 'uppercase' }}>PHYSIOTHERAPY QUALIFICATION</div>
              <div style={{ fontSize: '1.05rem', fontWeight: 800, color: '#0f172a', marginTop: '0.2rem' }}>
                {profileData?.qualification || 'BPT (Bachelor of Physiotherapy)'}
              </div>
              <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '0.2rem' }}>
                Specialized in musculoskeletal, post-operative, and neurological rehabilitation
              </div>
            </div>

            <div style={{ backgroundColor: '#f8fafc', padding: '1rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#0369a1', textTransform: 'uppercase' }}>COLLEGE & EDUCATION</div>
              <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#0f172a', marginTop: '0.2rem' }}>
                {profileData?.education?.collegeName || 'Recognized Medical / Paramedical College'}
              </div>
              <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '0.2rem' }}>
                Course Status: {profileData?.education?.courseStatus || 'COMPLETED'}
              </div>
            </div>

            <div style={{ backgroundColor: '#f8fafc', padding: '1rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#0369a1', textTransform: 'uppercase' }}>CLINICAL EXPERIENCE</div>
              <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#0f172a', marginTop: '0.2rem' }}>
                {profileData?.experienceYears || 0} Years Practical Experience
              </div>
              <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '0.2rem' }}>
                Home visit & outpatient musculoskeletal assessment
              </div>
            </div>
          </div>
        )}

        {isOT && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1.25rem' }}>
            <div style={{ backgroundColor: '#f8fafc', padding: '1rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#0369a1', textTransform: 'uppercase' }}>OCCUPATIONAL THERAPY QUALIFICATION</div>
              <div style={{ fontSize: '1.05rem', fontWeight: 800, color: '#0f172a', marginTop: '0.2rem' }}>
                {profileData?.qualification || 'BOT (Bachelor of Occupational Therapy)'}
              </div>
              <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '0.2rem' }}>
                Pediatric, neurological, and activities of daily living therapy
              </div>
            </div>

            <div style={{ backgroundColor: '#f8fafc', padding: '1rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#0369a1', textTransform: 'uppercase' }}>COLLEGE & INSTITUTION</div>
              <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#0f172a', marginTop: '0.2rem' }}>
                {profileData?.education?.collegeName || 'Accredited Rehabilitation Institute'}
              </div>
              <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '0.2rem' }}>
                Course: {profileData?.education?.courseName || 'Occupational Therapy'}
              </div>
            </div>

            <div style={{ backgroundColor: '#f8fafc', padding: '1rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#0369a1', textTransform: 'uppercase' }}>EXPERIENCE DURATION</div>
              <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#0f172a', marginTop: '0.2rem' }}>
                {profileData?.experienceYears || 0} Years Experience
              </div>
              <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '0.2rem' }}>
                Sensory integration and developmental support
              </div>
            </div>
          </div>
        )}

        {isElder && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1.25rem' }}>
            <div style={{ backgroundColor: '#f8fafc', padding: '1rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#0369a1', textTransform: 'uppercase' }}>NURSING QUALIFICATION</div>
              <div style={{ fontSize: '1.05rem', fontWeight: 800, color: '#0f172a', marginTop: '0.2rem' }}>
                {profileData?.nursingDetails?.qualification || profileData?.qualification || 'B.Sc Nursing / GNM'}
              </div>
              <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '0.2rem' }}>
                Registration No: {profileData?.nursingDetails?.registrationNumber || 'Registered Nurse'}
              </div>
            </div>

            <div style={{ backgroundColor: '#f8fafc', padding: '1rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#0369a1', textTransform: 'uppercase' }}>HOSPITAL / CLINIC EXPERIENCE</div>
              <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#0f172a', marginTop: '0.2rem' }}>
                {profileData?.experienceYears || 0} Years Geriatric Care
              </div>
              <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '0.2rem' }}>
                Bedside monitoring, medication, and assisted mobility
              </div>
            </div>
          </div>
        )}

        {isLab && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1.25rem' }}>
            <div style={{ backgroundColor: '#f8fafc', padding: '1rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#0369a1', textTransform: 'uppercase' }}>LAB DETAILS & OWNER</div>
              <div style={{ fontSize: '1.05rem', fontWeight: 800, color: '#0f172a', marginTop: '0.2rem' }}>
                {profileData?.fullName || 'Vitlojas Diagnostic Center'}
              </div>
              <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '0.2rem' }}>
                Diagnostic pathology, sample collection & reporting
              </div>
            </div>

            <div style={{ backgroundColor: '#f8fafc', padding: '1rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#0369a1', textTransform: 'uppercase' }}>DMLT QUALIFICATION</div>
              <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#0f172a', marginTop: '0.2rem' }}>
                {profileData?.qualification || 'Diploma in Medical Laboratory Technology (DMLT)'}
              </div>
              <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '0.2rem' }}>
                Certified phlebotomy and doorstep blood testing
              </div>
            </div>
          </div>
        )}
      </div>

      {/* SECTION 3: DOCUMENTS & VERIFICATION */}
      <div className="card" style={{ padding: '1.75rem', borderRadius: '18px', border: '1px solid #e2e8f0', backgroundColor: '#ffffff' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', borderBottom: '1px solid #f1f5f9', paddingBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <FileText size={20} color="#0284c7" />
            <h2 style={{ fontSize: '1.2rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>
              Submitted Documents & Verification
            </h2>
          </div>
          <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 600 }}>
            {documents.length} Document(s) on file
          </div>
        </div>

        {/* Security Warning Notice */}
        <div style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '0.75rem 1rem', marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.65rem', fontSize: '0.78rem', color: '#475569' }}>
          <ShieldAlert size={18} color="#0284c7" style={{ flexShrink: 0 }} />
          <span>
            <strong>Security & Trust:</strong> All sensitive healthcare credentials are encrypted and stored in compliance with Indian healthcare regulations. Only Vitlojas verification administrators can review and approve credentials. Self-verification is strictly prohibited.
          </span>
        </div>

        {/* Required Documents List */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          {requiredDocTypes.map((req) => {
            const uploadedDoc = documents.find((d) => d.documentType === req.type);
            const status: DocumentStatus = uploadedDoc ? uploadedDoc.status : 'NOT_UPLOADED';

            return (
              <div
                key={req.type}
                style={{
                  padding: '1rem 1.25rem',
                  borderRadius: '12px',
                  border: status === 'REJECTED' ? '1.5px solid #fca5a5' : '1px solid #e2e8f0',
                  backgroundColor: status === 'REJECTED' ? '#fff5f5' : '#f8fafc',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '0.75rem',
                }}
              >
                <div style={{ flex: 1, minWidth: '240px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span style={{ fontSize: '0.95rem', fontWeight: 800, color: '#0f172a' }}>{req.label}</span>
                    {getStatusBadge(status)}
                  </div>
                  <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '0.2rem' }}>
                    {uploadedDoc ? `Uploaded on ${new Date(uploadedDoc.uploadedAt).toLocaleDateString('en-IN')}: ${uploadedDoc.originalName}` : req.desc}
                  </div>
                  {uploadedDoc?.rejectionReason && (
                    <div style={{ fontSize: '0.78rem', color: '#b91c1c', fontWeight: 700, marginTop: '0.3rem', backgroundColor: '#fee2e2', padding: '0.3rem 0.6rem', borderRadius: '6px' }}>
                      Rejection Reason: {uploadedDoc.rejectionReason}
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  {uploadedDoc && (
                    <>
                      <button
                        type="button"
                        onClick={() => setPreviewDoc(uploadedDoc)}
                        className="btn btn-outline btn-sm"
                        style={{ fontSize: '0.78rem', fontWeight: 700, borderRadius: '8px', padding: '0.35rem 0.75rem', display: 'flex', alignItems: 'center', gap: '0.3rem', backgroundColor: '#ffffff' }}
                      >
                        <Eye size={14} /> View File
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const res = await api.get(`/documents/view/${uploadedDoc._id}?download=true`, { responseType: 'blob' });
                            const url = URL.createObjectURL(res.data);
                            const a = document.createElement('a');
                            a.href = url;
                            a.download = uploadedDoc.originalName || `${req.type}.pdf`;
                            document.body.appendChild(a);
                            a.click();
                            document.body.removeChild(a);
                            setTimeout(() => URL.revokeObjectURL(url), 10000);
                          } catch {
                            alert('Failed to download document.');
                          }
                        }}
                        className="btn btn-outline btn-sm"
                        style={{ fontSize: '0.78rem', fontWeight: 700, borderRadius: '8px', padding: '0.35rem 0.65rem', display: 'flex', alignItems: 'center', gap: '0.3rem', backgroundColor: '#ffffff' }}
                      >
                        <Download size={14} /> Download
                      </button>
                    </>
                  )}

                  {/* Re-upload / Upload action */}
                  <button
                    onClick={() => handleOpenUploadModal(req.type, req.label)}
                    className="btn btn-primary btn-sm"
                    style={{ fontSize: '0.78rem', fontWeight: 800, borderRadius: '8px', padding: '0.35rem 0.75rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}
                  >
                    <Upload size={14} /> {uploadedDoc ? 'Re-upload' : 'Upload'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* MODAL: EDIT PROFILE DETAILS */}
      {showEditModal && (
        <div className="modal-overlay" onClick={() => setShowEditModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '540px', padding: '1.75rem', borderRadius: '20px', width: '92%' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>Edit Profile Details</h3>
              <button onClick={() => setShowEditModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleEditSubmit}>
              <div style={{ marginBottom: '1rem' }}>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, display: 'block', marginBottom: '0.35rem' }}>Gender Preference</label>
                <select
                  value={editGender}
                  onChange={(e: any) => setEditGender(e.target.value)}
                  className="form-input"
                  style={{ width: '100%', borderRadius: '8px', padding: '0.5rem', fontSize: '0.85rem' }}
                >
                  <option value="MALE">Male</option>
                  <option value="FEMALE">Female</option>
                  <option value="UNDISCLOSED">Prefer Not to Disclose</option>
                </select>
              </div>

              <div style={{ marginBottom: '1rem' }}>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, display: 'block', marginBottom: '0.35rem' }}>Standard Charges Per Session (₹)</label>
                <input
                  type="number"
                  min={100}
                  max={5000}
                  value={editCharges}
                  onChange={(e) => setEditCharges(Number(e.target.value))}
                  className="form-input"
                  style={{ width: '100%', borderRadius: '8px', padding: '0.5rem', fontSize: '0.85rem' }}
                />
              </div>

              <div style={{ marginBottom: '1rem' }}>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, display: 'block', marginBottom: '0.35rem' }}>Address Line / Street</label>
                <input
                  type="text"
                  value={editAddress}
                  onChange={(e) => setEditAddress(e.target.value)}
                  className="form-input"
                  placeholder="e.g. 104, Malviya Nagar"
                  style={{ width: '100%', borderRadius: '8px', padding: '0.5rem', fontSize: '0.85rem' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.65rem', marginBottom: '1rem' }}>
                <div>
                  <label style={{ fontSize: '0.75rem', fontWeight: 700, display: 'block', marginBottom: '0.25rem' }}>City</label>
                  <input
                    type="text"
                    value={editCity}
                    onChange={(e) => setEditCity(e.target.value)}
                    className="form-input"
                    placeholder="Indore"
                    style={{ width: '100%', borderRadius: '8px', padding: '0.5rem', fontSize: '0.85rem' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.75rem', fontWeight: 700, display: 'block', marginBottom: '0.25rem' }}>State</label>
                  <select
                    value={editState}
                    onChange={(e) => setEditState(e.target.value)}
                    className="form-input"
                    style={{ width: '100%', borderRadius: '8px', padding: '0.5rem', fontSize: '0.85rem' }}
                  >
                    {INDIAN_STATES_AND_UTS.map((st) => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: '0.75rem', fontWeight: 700, display: 'block', marginBottom: '0.25rem' }}>Pincode</label>
                  <input
                    type="text"
                    maxLength={6}
                    value={editPincode}
                    onChange={(e) => setEditPincode(e.target.value)}
                    className="form-input"
                    placeholder="452001"
                    style={{ width: '100%', borderRadius: '8px', padding: '0.5rem', fontSize: '0.85rem' }}
                  />
                </div>
              </div>

              <div style={{ marginBottom: '1.25rem' }}>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, display: 'block', marginBottom: '0.35rem' }}>Professional Bio</label>
                <textarea
                  rows={3}
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value)}
                  className="form-input"
                  style={{ width: '100%', borderRadius: '8px', padding: '0.5rem', fontSize: '0.85rem', resize: 'vertical' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button type="button" onClick={() => setShowEditModal(false)} className="btn btn-outline btn-sm">
                  Cancel
                </button>
                <button type="submit" disabled={savingEdit} className="btn btn-primary btn-sm" style={{ fontWeight: 800 }}>
                  {savingEdit ? 'Saving...' : 'Save Profile'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: DOCUMENT UPLOAD / RE-UPLOAD */}
      {showUploadModal && (
        <div className="modal-overlay" onClick={() => setShowUploadModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '480px', padding: '1.75rem', borderRadius: '20px', width: '92%' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <div>
                <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#0284c7' }}>SECURE DOCUMENT UPLOAD</span>
                <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0f172a', margin: '0.1rem 0' }}>{selectedDocLabel}</h3>
              </div>
              <button onClick={() => setShowUploadModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}>
                <X size={20} />
              </button>
            </div>

            {uploadFeedback && (
              <div
                style={{
                  padding: '0.75rem 1rem',
                  borderRadius: '10px',
                  marginBottom: '1rem',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  backgroundColor: uploadFeedback.type === 'success' ? '#f0fdf4' : '#fef2f2',
                  color: uploadFeedback.type === 'success' ? '#15803d' : '#b91c1c',
                  border: `1px solid ${uploadFeedback.type === 'success' ? '#bbf7d0' : '#fecaca'}`,
                }}
              >
                {uploadFeedback.message}
              </div>
            )}

            <form onSubmit={handleUploadSubmit}>
              <div
                style={{
                  border: '2px dashed #cbd5e1',
                  borderRadius: '12px',
                  padding: '2rem 1.5rem',
                  textAlign: 'center',
                  backgroundColor: '#f8fafc',
                  cursor: 'pointer',
                  marginBottom: '1.25rem',
                }}
                onClick={() => document.getElementById('doc-file-input')?.click()}
              >
                <Upload size={32} color="#0284c7" style={{ margin: '0 auto 0.5rem' }} />
                <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0f172a' }}>
                  {uploadFile ? uploadFile.name : 'Click to select document file'}
                </div>
                <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.2rem' }}>
                  Supported Formats: PDF, JPG, PNG, WEBP (Max 10 MB)
                </div>
                <input
                  id="doc-file-input"
                  type="file"
                  accept=".pdf,image/png,image/jpeg,image/jpg,image/webp"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    if (e.target.files && e.target.files[0]) {
                      setUploadFile(e.target.files[0]);
                      setUploadFeedback(null);
                    }
                  }}
                />
              </div>

              <div style={{ fontSize: '0.75rem', color: '#64748b', marginBottom: '1.25rem', lineHeight: 1.4 }}>
                ℹ️ Note: Re-uploading a document automatically changes its verification status to <strong>UNDER REVIEW</strong> for administrative audit.
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button type="button" onClick={() => setShowUploadModal(false)} className="btn btn-outline btn-sm">
                  Cancel
                </button>
                <button type="submit" disabled={uploading || !uploadFile} className="btn btn-primary btn-sm" style={{ fontWeight: 800 }}>
                  {uploading ? 'Uploading & Verifying...' : 'Submit Document'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SECURE AUTHENTICATED DOCUMENT VIEWER MODAL (Fixes Blank/Black Page Issue) */}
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
