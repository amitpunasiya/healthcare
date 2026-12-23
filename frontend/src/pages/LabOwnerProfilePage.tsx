import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { getProviderPhotoUrl } from '../utils/photoUtils';
import { DocumentViewerModal } from '../components/DocumentViewerModal';
import { showValidationAlert } from '../utils/formValidationAlert';
import {
  User,
  Building2,
  FileCheck2,
  Users,
  Wallet,
  MapPin,
  ClipboardCheck,
  Settings,
  HelpCircle,
  Camera,
  ShieldCheck,
  Clock,
  XCircle,
  CheckCircle2,
  Eye,
  Download,
  Upload,
  PlusCircle,
  Save,
  ArrowLeft,
  Navigation,
  AlertTriangle,
  Phone,
  Mail,
  Calendar,
  Award,
  X,
} from 'lucide-react';

type ProfileTab = 'personal' | 'business' | 'documents' | 'fleet' | 'financials' | 'registration';

export const LabOwnerProfilePage: React.FC = () => {
  const { refreshUser } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab = (searchParams.get('tab') as ProfileTab) || 'personal';
  const [activeTab, setActiveTab] = useState<ProfileTab>(
    ['personal', 'business', 'documents', 'fleet', 'financials', 'registration'].includes(initialTab)
      ? initialTab
      : 'personal'
  );

  const [loading, setLoading] = useState(true);
  const [personalInfo, setPersonalInfo] = useState<any>(null);
  const [businessInfo, setBusinessInfo] = useState<any>(null);
  const [documents, setDocuments] = useState<any[]>([]);
  const [regProgress, setRegProgress] = useState<any>(null);
  const [employees, setEmployees] = useState<any[]>([]);
  const [fleetSummary, setFleetSummary] = useState<any>({
    totalStaff: 0,
    activeStaff: 0,
    pendingStaff: 0,
    verifiedStaff: 0,
    availableEmployees: 0,
    assignedEmployees: 0,
    maxLimit: 10,
  });
  const [financials, setFinancials] = useState<any>(null);

  const [statusBanner, setStatusBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [photoUploading, setPhotoUploading] = useState(false);

  // Editable Personal Form
  const [editOwnerName, setEditOwnerName] = useState('');
  const [editOwnerDob, setEditOwnerDob] = useState('');

  // Editable Business & GPS Form
  const [editLabName, setEditLabName] = useState('');
  const [editBusinessType, setEditBusinessType] = useState('');
  const [editAddress1, setEditAddress1] = useState('');
  const [editAddress2, setEditAddress2] = useState('');
  const [editLandmark, setEditLandmark] = useState('');
  const [editCity, setEditCity] = useState('');
  const [editState, setEditState] = useState('');
  const [editPincode, setEditPincode] = useState('');
  const [editLat, setEditLat] = useState('');
  const [editLng, setEditLng] = useState('');
  const [editBizPhone, setEditBizPhone] = useState('');
  const [editBizEmail, setEditBizEmail] = useState('');
  const [editGst, setEditGst] = useState('');
  const [editLicenseNum, setEditLicenseNum] = useState('');

  // Document Viewer & Upload Modal State
  const [viewerDoc, setViewerDoc] = useState<{ docId: string; docType: string; originalName: string; mimeType?: string | null } | null>(null);
  const [uploadTarget, setUploadTarget] = useState<{ type: string; label: string } | null>(null);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadingDoc, setUploadingDoc] = useState(false);

  // Add Phlebotomist / Lab Employee Modal State
  const [showAddStaff, setShowAddStaff] = useState(false);
  const [staffName, setStaffName] = useState('');
  const [staffPhone, setStaffPhone] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffDob, setStaffDob] = useState('');
  const [staffGender, setStaffGender] = useState<'MALE' | 'FEMALE' | 'OTHER'>('MALE');
  const [staffCategory, setStaffCategory] = useState('Phlebotomist');
  const [staffQual, setStaffQual] = useState('DMLT / Certified Phlebotomist');
  const [staffExp, setStaffExp] = useState('2');
  const [staffSpec, setStaffSpec] = useState('Home Blood Sample Collection');
  const [staffPrevExp, setStaffPrevExp] = useState('');
  const [staffPhotoDocId, setStaffPhotoDocId] = useState('');
  const [staffPhotoPreview, setStaffPhotoPreview] = useState('');
  const [staffDmltDocId, setStaffDmltDocId] = useState('');
  const [staffQualDocId, setStaffQualDocId] = useState('');
  const [staffIdDocId, setStaffIdDocId] = useState('');
  const [uploadingStaffAsset, setUploadingStaffAsset] = useState<string | null>(null);
  const [savingStaff, setSavingStaff] = useState(false);

  useEffect(() => {
    const t = searchParams.get('tab') as ProfileTab;
    if (t && ['personal', 'business', 'documents', 'fleet', 'financials', 'registration'].includes(t)) {
      setActiveTab(t);
    }
  }, [searchParams]);

  const switchTab = (tab: ProfileTab) => {
    setActiveTab(tab);
    setSearchParams({ tab });
  };

  const loadAllData = async () => {
    setLoading(true);
    try {
      const [profRes, empRes, finRes] = await Promise.all([
        api.get('/owner/profile'),
        api.get('/owner/employees').catch(() => null),
        api.get('/owner/financials').catch(() => null),
      ]);

      if (profRes.data?.success) {
        const pi = profRes.data.personalInfo;
        const bi = profRes.data.businessInfo;
        setPersonalInfo(pi);
        setBusinessInfo(bi);
        setDocuments(profRes.data.documents || []);
        setRegProgress(profRes.data.registrationProgress || null);

        setEditOwnerName(pi?.ownerFullName || '');
        setEditOwnerDob(pi?.dob || '');

        setEditLabName(bi?.labName || '');
        setEditBusinessType(bi?.businessType || 'Diagnostic Pathology Laboratory');
        setEditAddress1(bi?.addressLine1 || '');
        setEditAddress2(bi?.addressLine2 || '');
        setEditLandmark(bi?.landmark || '');
        setEditCity(bi?.city || '');
        setEditState(bi?.state || '');
        setEditPincode(bi?.pincode || '');
        setEditLat(bi?.latitude != null ? String(bi.latitude) : '');
        setEditLng(bi?.longitude != null ? String(bi.longitude) : '');
        setEditBizPhone(bi?.phone || '');
        setEditBizEmail(bi?.email || '');
        setEditGst(bi?.gstNumber || '');
        setEditLicenseNum(bi?.labLicenseNumber || '');
      }

      if (empRes?.data?.success) {
        setEmployees(empRes.data.employees || []);
        setFleetSummary({
          totalStaff: empRes.data.totalEmployees ?? empRes.data.totalStaff ?? (empRes.data.employees?.length || 0),
          activeStaff: empRes.data.activeEmployees ?? empRes.data.activeStaff ?? empRes.data.activeCount ?? 0,
          pendingStaff: empRes.data.pendingVerification ?? empRes.data.pendingStaff ?? 0,
          verifiedStaff: empRes.data.verifiedEmployees ?? empRes.data.verifiedStaff ?? 0,
          availableEmployees: empRes.data.availableEmployees ?? 0,
          assignedEmployees: empRes.data.assignedEmployees ?? 0,
          maxLimit: empRes.data.maxLimit ?? 10,
        });
      }

      if (finRes?.data?.success) {
        setFinancials(finRes.data);
      }
    } catch (err) {
      console.error('Failed to load Lab Owner profile', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAllData();
  }, []);

  const flashMessage = (type: 'success' | 'error', text: string) => {
    setStatusBanner({ type, text });
    setTimeout(() => setStatusBanner(null), 5000);
  };

  // Upload or Update Lab Owner Profile Photo
  const handleOwnerPhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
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
      if (docId) {
        await api.put('/owner/profile', { ownerPhotoDocId: docId });
        await loadAllData();
        if (refreshUser) await refreshUser();
        flashMessage('success', 'Owner profile photo updated and synced across Vitlojas.');
      } else {
        const msg = 'Profile photo upload did not return a valid document ID.';
        flashMessage('error', msg);
        showValidationAlert([msg]);
      }
    } catch (err: any) {
      const msg = err?.response?.data?.message || 'Failed to upload profile photo. Use JPG, PNG or WEBP.';
      flashMessage('error', msg);
      showValidationAlert([msg]);
    } finally {
      setPhotoUploading(false);
      e.target.value = '';
    }
  };

  const handleSavePersonal = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.put('/owner/profile', {
        ownerFullName: editOwnerName,
        contactPerson: editOwnerName,
        ownerDob: editOwnerDob,
      });
      await loadAllData();
      if (refreshUser) await refreshUser();
      flashMessage('success', 'Personal information saved successfully.');
    } catch (err: any) {
      flashMessage('error', err?.response?.data?.message || 'Could not update personal details.');
    } finally {
      setSaving(false);
    }
  };

  const handleCaptureGps = () => {
    if (!navigator.geolocation) {
      flashMessage('error', 'Geolocation is not supported by your browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setEditLat(pos.coords.latitude.toFixed(6));
        setEditLng(pos.coords.longitude.toFixed(6));
        flashMessage('success', 'GPS coordinates captured. Click Save Business Info to persist.');
      },
      () => flashMessage('error', 'Location access denied. Please enter GPS coordinates manually.')
    );
  };

  const handleSaveBusiness = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.put('/owner/profile', {
        labName: editLabName,
        businessType: editBusinessType,
        addressLine1: editAddress1,
        addressLine2: editAddress2,
        landmark: editLandmark,
        city: editCity,
        state: editState,
        pincode: editPincode,
        latitude: editLat ? Number(editLat) : undefined,
        longitude: editLng ? Number(editLng) : undefined,
        phone: editBizPhone,
        email: editBizEmail,
        gstNumber: editGst,
        labLicenseNumber: editLicenseNum,
      });
      await loadAllData();
      flashMessage('success', 'Business information, registered address & GPS coordinates updated.');
    } catch (err: any) {
      flashMessage('error', err?.response?.data?.message || 'Failed to update business information.');
    } finally {
      setSaving(false);
    }
  };

  const handleDocumentDownload = async (docId: string, originalName: string) => {
    try {
      const res = await api.get(`/documents/view/${docId}?download=true`, { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = originalName || `document_${docId}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch {
      flashMessage('error', 'Failed to download document.');
    }
  };

  const handleDocumentUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadTarget) return;
    if (!uploadFile) {
      flashMessage('error', 'Please select a document file (PDF, JPG, or PNG) before uploading.');
      alert('Please select a document file (PDF, JPG, or PNG) before uploading.');
      return;
    }
    setUploadingDoc(true);
    try {
      const fd = new FormData();
      fd.append('document', uploadFile);
      fd.append('documentType', uploadTarget.type);
      const res = await api.post('/documents/upload', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      if (res.data?.success) {
        setUploadTarget(null);
        setUploadFile(null);
        await loadAllData();
        flashMessage('success', `${uploadTarget.label} uploaded successfully and sent for Admin Verification.`);
      }
    } catch (err: any) {
      flashMessage('error', err?.response?.data?.message || 'Document upload failed.');
    } finally {
      setUploadingDoc(false);
    }
  };

  const handleStaffAssetUpload = async (file: File, docType: 'TEAM_PHOTO' | 'DMLT_CERT' | 'TEAM_QUALIFICATION' | 'TEAM_ID_PROOF') => {
    setUploadingStaffAsset(docType);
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
          setStaffPhotoDocId(docId);
          setStaffPhotoPreview(doc.photoUrl || `/api/v1/documents/profile-photo/${docId}`);
        } else if (docType === 'DMLT_CERT') {
          setStaffDmltDocId(docId);
        } else if (docType === 'TEAM_QUALIFICATION') {
          setStaffQualDocId(docId);
        } else {
          setStaffIdDocId(docId);
        }
      } else {
        const msg = 'Staff document upload failed without a valid document ID.';
        flashMessage('error', msg);
        showValidationAlert([msg]);
      }
    } catch (err: any) {
      const msg = err?.response?.data?.message || 'Failed to upload staff document.';
      flashMessage('error', msg);
      showValidationAlert([msg]);
    } finally {
      setUploadingStaffAsset(null);
    }
  };

  const handleAddPhlebotomist = async (e: React.FormEvent) => {
    e.preventDefault();
    const issues: string[] = [];
    const cleanPhone = staffPhone.replace(/\D/g, '').slice(-10);
    if (!staffName.trim()) issues.push('Staff Full Name is required.');
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) issues.push('Mobile Number must be a valid 10-digit Indian phone number.');
    if (staffEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(staffEmail.trim())) {
      issues.push('Email address format is invalid.');
    }
    if (!staffPhotoDocId) issues.push('Individual real photograph is mandatory.');
    if (issues.length > 0) {
      const msg = `Please fill in the mandatory staff fields:\n\n• ${issues.join('\n• ')}`;
      flashMessage('error', issues.join(' '));
      alert(msg);
      return;
    }
    setSavingStaff(true);
    try {
      const res = await api.post('/owner/employees', {
        fullName: staffName.trim(),
        phone: staffPhone.trim(),
        email: staffEmail.trim() || undefined,
        dob: staffDob.trim() || undefined,
        gender: staffGender,
        professionalCategory: staffCategory.trim() || 'Phlebotomist',
        qualification: staffQual.trim(),
        experienceYears: Number(staffExp) || 1,
        specialization: staffSpec.trim(),
        previousWorkExperience: staffPrevExp.trim() || undefined,
        photoDocId: staffPhotoDocId,
        dmltCertDocId: staffDmltDocId || undefined,
        qualificationDocId: staffQualDocId || undefined,
        idProofDocId: staffIdDocId || undefined,
      });
      if (res.data?.success) {
        setShowAddStaff(false);
        setStaffName('');
        setStaffPhone('');
        setStaffEmail('');
        setStaffDob('');
        setStaffPrevExp('');
        setStaffPhotoDocId('');
        setStaffPhotoPreview('');
        setStaffDmltDocId('');
        setStaffQualDocId('');
        setStaffIdDocId('');
        await loadAllData();
        flashMessage('success', res.data.message || 'Employee added and submitted for verification.');
      }
    } catch (err: any) {
      flashMessage('error', err?.response?.data?.message || 'Failed to add employee.');
    } finally {
      setSavingStaff(false);
    }
  };

  const handleToggleStaffStatus = async (empId: string, nextActive: boolean) => {
    try {
      const res = await api.put(`/owner/employees/${empId}/status`, { isActive: nextActive });
      if (res.data?.success) {
        await loadAllData();
        flashMessage('success', res.data.message);
      }
    } catch (err: any) {
      flashMessage('error', err?.response?.data?.message || 'Failed to update staff status.');
    }
  };

  const renderDocStatusBadge = (status: string) => {
    switch (status) {
      case 'VERIFIED':
        return (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', backgroundColor: '#dcfce7', color: '#15803d', fontSize: '0.72rem', fontWeight: 800, padding: '0.2rem 0.6rem', borderRadius: '999px' }}>
            <CheckCircle2 size={12} /> VERIFIED
          </span>
        );
      case 'UNDER_REVIEW':
      case 'UPLOADED':
        return (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', backgroundColor: '#fef3c7', color: '#b45309', fontSize: '0.72rem', fontWeight: 800, padding: '0.2rem 0.6rem', borderRadius: '999px' }}>
            <Clock size={12} /> {status === 'UPLOADED' ? 'UPLOADED' : 'UNDER REVIEW'}
          </span>
        );
      case 'REJECTED':
        return (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', backgroundColor: '#fee2e2', color: '#b91c1c', fontSize: '0.72rem', fontWeight: 800, padding: '0.2rem 0.6rem', borderRadius: '999px' }}>
            <XCircle size={12} /> REJECTED
          </span>
        );
      default:
        return (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', backgroundColor: '#f1f5f9', color: '#64748b', fontSize: '0.72rem', fontWeight: 800, padding: '0.2rem 0.6rem', borderRadius: '999px' }}>
            NOT UPLOADED
          </span>
        );
    }
  };

  if (loading) {
    return (
      <div className="container" style={{ padding: '4rem 1.5rem', textAlign: 'center', color: '#64748b' }}>
        Loading Lab Owner Profile...
      </div>
    );
  }

  const ownerPhotoUrl = getProviderPhotoUrl(personalInfo?.ownerPhoto);
  const ownerInitial = (personalInfo?.ownerFullName || businessInfo?.labName || 'L').charAt(0).toUpperCase();
  const isVerified = personalInfo?.verificationStatus === 'VERIFIED';

  const navTabs: Array<{ id: ProfileTab; label: string; icon: React.ReactNode }> = [
    { id: 'personal', label: 'Personal Information', icon: <User size={15} /> },
    { id: 'business', label: 'Business Info & GPS', icon: <Building2 size={15} /> },
    { id: 'documents', label: 'Documents & Verification', icon: <FileCheck2 size={15} /> },
    { id: 'fleet', label: `Phlebotomist Fleet (${fleetSummary.totalStaff})`, icon: <Users size={15} /> },
    { id: 'financials', label: 'Centre Financials', icon: <Wallet size={15} /> },
    { id: 'registration', label: `Registration (${regProgress?.progressPercentage ?? 100}%)`, icon: <ClipboardCheck size={15} /> },
  ];

  return (
    <div style={{ backgroundColor: '#f8fafc', minHeight: 'calc(100vh - 64px)', padding: '1.5rem 1rem 4rem' }}>
      <div className="container" style={{ maxWidth: '1080px', padding: 0 }}>
        {/* Top Back Navigation */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.6rem' }}>
          <button
            type="button"
            onClick={() => navigate('/lab/menu')}
            className="btn btn-outline btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', borderRadius: '10px', fontWeight: 700, backgroundColor: '#ffffff' }}
          >
            <ArrowLeft size={15} /> Back to Lab Owner Menu
          </button>

          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button
              type="button"
              onClick={() => navigate('/lab/settings')}
              className="btn btn-outline btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', borderRadius: '10px', backgroundColor: '#ffffff' }}
            >
              <Settings size={14} /> Settings
            </button>
            <button
              type="button"
              onClick={() => navigate('/lab/help-support')}
              className="btn btn-outline btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', borderRadius: '10px', backgroundColor: '#ffffff' }}
            >
              <HelpCircle size={14} /> Help &amp; Support
            </button>
          </div>
        </div>

        {/* Status Toast Banner */}
        {statusBanner && (
          <div
            style={{
              padding: '0.85rem 1.15rem',
              borderRadius: '12px',
              marginBottom: '1rem',
              fontWeight: 700,
              fontSize: '0.86rem',
              backgroundColor: statusBanner.type === 'success' ? '#dcfce7' : '#fee2e2',
              color: statusBanner.type === 'success' ? '#166534' : '#b91c1c',
              border: `1px solid ${statusBanner.type === 'success' ? '#86efac' : '#fca5a5'}`,
            }}
          >
            {statusBanner.text}
          </div>
        )}

        {/* LAB OWNER PROFILE HEADER CARD (Auto-loaded Registration Photo + Update Photo) */}
        <div
          data-testid="lab-owner-profile-header"
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '18px',
            border: '1px solid #e2e8f0',
            padding: '1.5rem',
            marginBottom: '1.25rem',
            boxShadow: '0 4px 14px rgba(15, 23, 42, 0.04)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1.25rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '1.1rem', flexWrap: 'wrap' }}>
              {/* Owner Real Photo Avatar */}
              <div style={{ position: 'relative' }}>
                <div
                  style={{
                    width: '84px',
                    height: '84px',
                    borderRadius: '50%',
                    border: '3px solid #0284c7',
                    backgroundColor: '#e0f2fe',
                    overflow: 'hidden',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {ownerPhotoUrl ? (
                    <img
                      data-testid="lab-owner-avatar-img"
                      src={ownerPhotoUrl}
                      alt={personalInfo?.ownerFullName || 'Lab Owner'}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  ) : (
                    <span style={{ fontSize: '2rem', fontWeight: 900, color: '#0369a1' }}>{ownerInitial}</span>
                  )}
                </div>

                <label
                  title="Update Profile Photo"
                  style={{
                    position: 'absolute',
                    right: '-2px',
                    bottom: '-2px',
                    width: '30px',
                    height: '30px',
                    borderRadius: '50%',
                    backgroundColor: '#0284c7',
                    color: '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: photoUploading ? 'wait' : 'pointer',
                    border: '2px solid #ffffff',
                    boxShadow: '0 2px 6px rgba(2, 132, 199, 0.35)',
                  }}
                >
                  <Camera size={14} />
                  <input
                    type="file"
                    accept="image/jpeg,image/jpg,image/png,image/webp"
                    style={{ display: 'none' }}
                    disabled={photoUploading}
                    onChange={handleOwnerPhotoChange}
                  />
                </label>
              </div>

              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <h1 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 900, color: '#0f172a' }}>
                    {personalInfo?.ownerFullName || 'Lab Owner'}
                  </h1>
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      fontSize: '0.72rem',
                      fontWeight: 800,
                      padding: '0.2rem 0.65rem',
                      borderRadius: '999px',
                      backgroundColor: isVerified ? '#dcfce7' : '#fef3c7',
                      color: isVerified ? '#15803d' : '#b45309',
                    }}
                  >
                    <ShieldCheck size={13} /> {isVerified ? 'Verified Partner' : personalInfo?.verificationStatus || 'Pending Verification'}
                  </span>
                </div>
                <div style={{ fontSize: '0.92rem', fontWeight: 700, color: '#0284c7', marginTop: '0.2rem' }}>
                  {businessInfo?.labName}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.9rem', marginTop: '0.35rem', fontSize: '0.8rem', color: '#64748b', fontWeight: 600 }}>
                  <span>Partner ID: <strong style={{ color: '#0f172a' }}>{personalInfo?.partnerId}</strong></span>
                  <span><Phone size={12} style={{ verticalAlign: 'middle' }} /> +91 {personalInfo?.phone}</span>
                  <span><Mail size={12} style={{ verticalAlign: 'middle' }} /> {personalInfo?.email}</span>
                </div>
              </div>
            </div>

            {regProgress && !regProgress.isComplete && (
              <button
                type="button"
                onClick={() => switchTab('registration')}
                className="btn btn-sm"
                style={{ backgroundColor: '#ea580c', color: '#ffffff', border: 'none', borderRadius: '10px', fontWeight: 800 }}
              >
                Registration Incomplete ({regProgress.progressPercentage}%) — Resume →
              </button>
            )}
          </div>
        </div>

        {/* Section Tabs */}
        <div
          style={{
            display: 'flex',
            gap: '0.45rem',
            overflowX: 'auto',
            paddingBottom: '0.5rem',
            marginBottom: '1.25rem',
          }}
        >
          {navTabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-testid={`lab-profile-tab-${tab.id}`}
                onClick={() => switchTab(tab.id)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  padding: '0.6rem 1rem',
                  borderRadius: '11px',
                  border: active ? '1.5px solid #0284c7' : '1px solid #e2e8f0',
                  backgroundColor: active ? '#0284c7' : '#ffffff',
                  color: active ? '#ffffff' : '#334155',
                  fontWeight: 800,
                  fontSize: '0.82rem',
                  whiteSpace: 'nowrap',
                  cursor: 'pointer',
                }}
              >
                {tab.icon}
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* SECTION A: PERSONAL INFORMATION */}
        {activeTab === 'personal' && (
          <section
            data-testid="lab-section-personal"
            style={{ backgroundColor: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0', padding: '1.5rem' }}
          >
            <h2 style={{ fontSize: '1.15rem', fontWeight: 900, color: '#0f172a', margin: '0 0 1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <User size={19} color="#0284c7" /> Personal Information
            </h2>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.85rem', marginBottom: '1.5rem' }}>
              <div style={{ backgroundColor: '#f8fafc', padding: '0.85rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>Vitlojas Partner ID</div>
                <div style={{ fontSize: '0.96rem', fontWeight: 800, color: '#0284c7', marginTop: '3px' }}>{personalInfo?.partnerId}</div>
              </div>
              <div style={{ backgroundColor: '#f8fafc', padding: '0.85rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>Registered Mobile Number</div>
                <div style={{ fontSize: '0.96rem', fontWeight: 800, color: '#0f172a', marginTop: '3px' }}>+91 {personalInfo?.phone}</div>
              </div>
              <div style={{ backgroundColor: '#f8fafc', padding: '0.85rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>Email Address</div>
                <div style={{ fontSize: '0.92rem', fontWeight: 700, color: '#0f172a', marginTop: '3px', wordBreak: 'break-all' }}>{personalInfo?.email}</div>
              </div>
              <div style={{ backgroundColor: '#f8fafc', padding: '0.85rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>Registration Date</div>
                <div style={{ fontSize: '0.92rem', fontWeight: 700, color: '#0f172a', marginTop: '3px' }}>
                  <Calendar size={13} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
                  {personalInfo?.registrationDate ? new Date(personalInfo.registrationDate).toLocaleDateString('en-IN') : '—'}
                </div>
              </div>
              <div style={{ backgroundColor: '#f8fafc', padding: '0.85rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>Account Verification Status</div>
                <div style={{ marginTop: '4px' }}>{renderDocStatusBadge(personalInfo?.verificationStatus || 'PENDING_VERIFICATION')}</div>
              </div>
            </div>

            <form onSubmit={handleSavePersonal} style={{ borderTop: '1px solid #f1f5f9', paddingTop: '1.25rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem', marginBottom: '1rem' }}>
                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 700, color: '#334155', display: 'block', marginBottom: '0.35rem' }}>
                    Owner Full Name
                  </label>
                  <input
                    type="text"
                    className="form-input"
                    value={editOwnerName}
                    onChange={(e) => setEditOwnerName(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 700, color: '#334155', display: 'block', marginBottom: '0.35rem' }}>
                    Date of Birth (Optional)
                  </label>
                  <input
                    type="date"
                    className="form-input"
                    value={editOwnerDob}
                    onChange={(e) => setEditOwnerDob(e.target.value)}
                  />
                </div>
              </div>

              <button type="submit" disabled={saving} className="btn btn-primary btn-sm" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontWeight: 800 }}>
                <Save size={15} /> {saving ? 'Saving...' : 'Save Personal Information'}
              </button>
            </form>
          </section>
        )}

        {/* SECTION B: BUSINESS INFORMATION + REGISTERED ADDRESS & GPS */}
        {activeTab === 'business' && (
          <section
            data-testid="lab-section-business"
            style={{ backgroundColor: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0', padding: '1.5rem' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
              <h2 style={{ fontSize: '1.15rem', fontWeight: 900, color: '#0f172a', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Building2 size={19} color="#0284c7" /> Business Information &amp; Registered Address
              </h2>
              <button
                type="button"
                onClick={handleCaptureGps}
                className="btn btn-outline btn-sm"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontWeight: 700 }}
              >
                <Navigation size={14} color="#0284c7" /> Detect Current GPS
              </button>
            </div>

            <form onSubmit={handleSaveBusiness}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem', marginBottom: '1rem' }}>
                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 700, display: 'block', marginBottom: '0.3rem' }}>Diagnostic Centre Name</label>
                  <input className="form-input" value={editLabName} onChange={(e) => setEditLabName(e.target.value)} required />
                </div>
                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 700, display: 'block', marginBottom: '0.3rem' }}>Business Type</label>
                  <input className="form-input" value={editBusinessType} onChange={(e) => setEditBusinessType(e.target.value)} placeholder="Diagnostic Pathology Laboratory" />
                </div>
                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 700, display: 'block', marginBottom: '0.3rem' }}>Registered Contact Number</label>
                  <input className="form-input" value={editBizPhone} onChange={(e) => setEditBizPhone(e.target.value)} required />
                </div>
                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 700, display: 'block', marginBottom: '0.3rem' }}>Business Email</label>
                  <input className="form-input" type="email" value={editBizEmail} onChange={(e) => setEditBizEmail(e.target.value)} required />
                </div>
                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 700, display: 'block', marginBottom: '0.3rem' }}>Complete Business Address (Line 1)</label>
                  <input className="form-input" value={editAddress1} onChange={(e) => setEditAddress1(e.target.value)} required />
                </div>
                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 700, display: 'block', marginBottom: '0.3rem' }}>Street / Locality (Line 2)</label>
                  <input className="form-input" value={editAddress2} onChange={(e) => setEditAddress2(e.target.value)} />
                </div>
                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 700, display: 'block', marginBottom: '0.3rem' }}>Landmark</label>
                  <input className="form-input" value={editLandmark} onChange={(e) => setEditLandmark(e.target.value)} placeholder="Near Hospital / Main Road" />
                </div>
                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 700, display: 'block', marginBottom: '0.3rem' }}>City</label>
                  <input className="form-input" value={editCity} onChange={(e) => setEditCity(e.target.value)} required />
                </div>
                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 700, display: 'block', marginBottom: '0.3rem' }}>State</label>
                  <input className="form-input" value={editState} onChange={(e) => setEditState(e.target.value)} required />
                </div>
                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 700, display: 'block', marginBottom: '0.3rem' }}>Pincode</label>
                  <input className="form-input" value={editPincode} onChange={(e) => setEditPincode(e.target.value)} required />
                </div>
                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 700, display: 'block', marginBottom: '0.3rem' }}>GPS Latitude</label>
                  <input className="form-input" value={editLat} onChange={(e) => setEditLat(e.target.value)} placeholder="e.g. 22.719568" />
                </div>
                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 700, display: 'block', marginBottom: '0.3rem' }}>GPS Longitude</label>
                  <input className="form-input" value={editLng} onChange={(e) => setEditLng(e.target.value)} placeholder="e.g. 75.857727" />
                </div>
                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 700, display: 'block', marginBottom: '0.3rem' }}>Lab License Number</label>
                  <input className="form-input" value={editLicenseNum} onChange={(e) => setEditLicenseNum(e.target.value)} />
                </div>
                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 700, display: 'block', marginBottom: '0.3rem' }}>GST Number (Optional)</label>
                  <input className="form-input" value={editGst} onChange={(e) => setEditGst(e.target.value)} />
                </div>
              </div>

              <button type="submit" disabled={saving} className="btn btn-primary btn-sm" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontWeight: 800 }}>
                <MapPin size={15} /> {saving ? 'Saving...' : 'Save Business Info & GPS Address'}
              </button>
            </form>
          </section>
        )}

        {/* SECTION C: DOCUMENTS & VERIFICATION */}
        {activeTab === 'documents' && (
          <section
            data-testid="lab-section-documents"
            style={{ backgroundColor: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0', padding: '1.5rem' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
              <h2 style={{ fontSize: '1.15rem', fontWeight: 900, color: '#0f172a', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <FileCheck2 size={19} color="#0284c7" /> Documents &amp; Verification
              </h2>
              <span style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: 700 }}>
                {documents.filter((d) => d.status !== 'NOT_UPLOADED').length} of {documents.length} Document Slots Uploaded
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
              {documents.map((doc, idx) => (
                <div
                  key={`${doc.documentType}-${doc.docId || idx}`}
                  style={{
                    padding: '1rem 1.15rem',
                    borderRadius: '12px',
                    border: doc.status === 'REJECTED' ? '1.5px solid #fca5a5' : '1px solid #e2e8f0',
                    backgroundColor: doc.status === 'REJECTED' ? '#fff5f5' : '#f8fafc',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '0.75rem',
                  }}
                >
                  <div style={{ flex: 1, minWidth: '240px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: '0.94rem', color: '#0f172a' }}>{doc.label}</strong>
                      {doc.required && (
                        <span style={{ fontSize: '0.68rem', fontWeight: 800, color: '#0284c7', backgroundColor: '#e0f2fe', padding: '0.1rem 0.45rem', borderRadius: '6px' }}>
                          Required
                        </span>
                      )}
                      {renderDocStatusBadge(doc.status)}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '0.25rem' }}>
                      {doc.docId
                        ? `${doc.originalName || 'Uploaded File'} • Uploaded ${doc.uploadedAt ? new Date(doc.uploadedAt).toLocaleDateString('en-IN') : ''}`
                        : 'Not uploaded yet — upload PDF, JPG, PNG or WEBP (Max 10MB)'}
                    </div>
                    {doc.rejectionReason && (
                      <div style={{ marginTop: '0.35rem', fontSize: '0.78rem', color: '#b91c1c', fontWeight: 700, backgroundColor: '#fee2e2', padding: '0.3rem 0.6rem', borderRadius: '6px', display: 'inline-block' }}>
                        Admin Rejection Reason: {doc.rejectionReason}
                      </div>
                    )}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                    {doc.docId && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            setViewerDoc({
                              docId: doc.docId,
                              docType: doc.label,
                              originalName: doc.originalName || doc.label,
                              mimeType: doc.mimeType,
                            })
                          }
                          className="btn btn-outline btn-sm"
                          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', backgroundColor: '#ffffff' }}
                        >
                          <Eye size={14} /> View
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDocumentDownload(doc.docId, doc.originalName || `${doc.documentType}.pdf`)}
                          className="btn btn-outline btn-sm"
                          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', backgroundColor: '#ffffff' }}
                        >
                          <Download size={14} /> Download
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setUploadTarget({ type: doc.documentType, label: doc.label });
                        setUploadFile(null);
                      }}
                      className="btn btn-primary btn-sm"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontWeight: 800 }}
                    >
                      <Upload size={14} /> {doc.status === 'REJECTED' ? 'Re-upload' : doc.docId ? 'Replace' : 'Upload'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* SECTION D: PHLEBOTOMIST FLEET (Max 10, Real Individual Photos & Verification Status) */}
        {activeTab === 'fleet' && (
          <section
            data-testid="lab-section-fleet"
            style={{ backgroundColor: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0', padding: '1.5rem' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1.15rem' }}>
              <div>
                <h2 style={{ fontSize: '1.15rem', fontWeight: 900, color: '#0f172a', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Users size={19} color="#0284c7" /> Phlebotomist Fleet (Max {fleetSummary.maxLimit})
                </h2>
                <p style={{ margin: '0.2rem 0 0', fontSize: '0.82rem', color: '#64748b' }}>
                  Every phlebotomist must have their own real photograph and Admin verification before home collection assignment.
                </p>
              </div>
              <button
                type="button"
                data-testid="add-new-employee-btn"
                onClick={() => setShowAddStaff(true)}
                disabled={fleetSummary.activeStaff >= fleetSummary.maxLimit}
                className="btn btn-primary btn-sm"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontWeight: 800 }}
              >
                <PlusCircle size={15} /> + Add New Employee
              </button>
            </div>

            {/* Fleet KPI Strip (5 Metrics) */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '0.7rem', marginBottom: '1.25rem' }}>
              <div style={{ backgroundColor: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: '12px', padding: '0.8rem' }}>
                <div style={{ fontSize: '0.68rem', fontWeight: 800, color: '#1d4ed8' }}>TOTAL EMPLOYEES</div>
                <div style={{ fontSize: '1.4rem', fontWeight: 900, color: '#1e3a8a' }}>{fleetSummary.totalStaff}</div>
              </div>
              <div style={{ backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '12px', padding: '0.8rem' }}>
                <div style={{ fontSize: '0.68rem', fontWeight: 800, color: '#15803d' }}>ACTIVE EMPLOYEES</div>
                <div style={{ fontSize: '1.4rem', fontWeight: 900, color: '#14532d' }}>{fleetSummary.activeStaff} / {fleetSummary.maxLimit}</div>
              </div>
              <div style={{ backgroundColor: '#fffbeb', border: '1px solid #fde68a', borderRadius: '12px', padding: '0.8rem' }}>
                <div style={{ fontSize: '0.68rem', fontWeight: 800, color: '#b45309' }}>PENDING VERIFICATION</div>
                <div style={{ fontSize: '1.4rem', fontWeight: 900, color: '#78350f' }}>{fleetSummary.pendingStaff}</div>
              </div>
              <div style={{ backgroundColor: '#f0f9ff', border: '1px solid #bae6fd', borderRadius: '12px', padding: '0.8rem' }}>
                <div style={{ fontSize: '0.68rem', fontWeight: 800, color: '#0369a1' }}>AVAILABLE EMPLOYEES</div>
                <div style={{ fontSize: '1.4rem', fontWeight: 900, color: '#0c4a6e' }}>{fleetSummary.availableEmployees}</div>
              </div>
              <div style={{ backgroundColor: '#f5f3ff', border: '1px solid #ddd6fe', borderRadius: '12px', padding: '0.8rem' }}>
                <div style={{ fontSize: '0.68rem', fontWeight: 800, color: '#6d28d9' }}>ASSIGNED EMPLOYEES</div>
                <div style={{ fontSize: '1.4rem', fontWeight: 900, color: '#4c1d95' }}>{fleetSummary.assignedEmployees}</div>
              </div>
            </div>

            {employees.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '2.5rem 1rem', color: '#64748b', backgroundColor: '#f8fafc', borderRadius: '12px', border: '1px dashed #cbd5e1' }}>
                No phlebotomists added yet. Click <strong>Add Phlebotomist</strong> to onboard your sample collection team.
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '0.95rem' }}>
                {employees.map((emp) => {
                  const empPhoto = getProviderPhotoUrl(emp.photo);
                  return (
                    <div
                      key={emp._id}
                      style={{
                        border: '1px solid #e2e8f0',
                        borderRadius: '14px',
                        padding: '1rem',
                        backgroundColor: emp.isActive ? '#ffffff' : '#f8fafc',
                        opacity: emp.isActive ? 1 : 0.78,
                      }}
                    >
                      <div style={{ display: 'flex', gap: '0.85rem', alignItems: 'center' }}>
                        <div
                          style={{
                            width: '58px',
                            height: '58px',
                            borderRadius: '50%',
                            overflow: 'hidden',
                            backgroundColor: '#e0f2fe',
                            border: '2px solid #0284c7',
                            flexShrink: 0,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          {empPhoto ? (
                            <img src={empPhoto} alt={emp.fullName} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          ) : (
                            <strong style={{ color: '#0369a1' }}>{emp.fullName?.charAt(0)}</strong>
                          )}
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontWeight: 800, color: '#0f172a', fontSize: '0.96rem' }}>{emp.fullName}</div>
                          <div style={{ fontSize: '0.76rem', color: '#64748b' }}>
                            ID: {emp.employeeId} • +91 {emp.phone}
                          </div>
                          <div style={{ fontSize: '0.76rem', color: '#0284c7', fontWeight: 700, marginTop: '2px' }}>
                            <Award size={12} style={{ verticalAlign: 'middle' }} /> {emp.qualification || 'DMLT / Phlebotomist'}
                          </div>
                        </div>
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.8rem', paddingTop: '0.7rem', borderTop: '1px solid #f1f5f9', flexWrap: 'wrap', gap: '0.4rem' }}>
                        <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                          {renderDocStatusBadge(emp.verificationStatus || 'PENDING_VERIFICATION')}
                          <span style={{ fontSize: '0.7rem', fontWeight: 800, padding: '0.18rem 0.5rem', borderRadius: '999px', backgroundColor: emp.assignedStatus === 'ON_DUTY' ? '#e0f2fe' : '#f1f5f9', color: emp.assignedStatus === 'ON_DUTY' ? '#0369a1' : '#475569' }}>
                            {emp.assignedStatus === 'ON_DUTY' ? `On Duty (${emp.activeAssignmentsCount})` : 'Available'}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleToggleStaffStatus(emp._id, !emp.isActive)}
                          className="btn btn-outline btn-sm"
                          style={{ fontSize: '0.74rem', padding: '0.25rem 0.6rem' }}
                        >
                          {emp.isActive ? 'Deactivate' : 'Activate'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* SECTION E: CENTRE FINANCIALS */}
        {activeTab === 'financials' && (
          <section
            data-testid="lab-section-financials"
            style={{ backgroundColor: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0', padding: '1.5rem' }}
          >
            <h2 style={{ fontSize: '1.15rem', fontWeight: 900, color: '#0f172a', margin: '0 0 1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Wallet size={19} color="#059669" /> Centre Financials
            </h2>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '0.85rem', marginBottom: '1.5rem' }}>
              {[
                { label: 'Total Bookings', val: String(financials?.totalBookings ?? 0), bg: '#eff6ff', col: '#1d4ed8' },
                { label: 'Total Revenue', val: `₹${Math.round(financials?.totalRevenue ?? 0)}`, bg: '#f8fafc', col: '#0f172a' },
                { label: 'Platform Charges', val: `₹${Math.round(financials?.totalPlatformCommission ?? 0)}`, bg: '#fef2f2', col: '#dc2626' },
                { label: 'Net Earnings', val: `₹${Math.round(financials?.netEarnings ?? 0)}`, bg: '#ecfdf5', col: '#059669' },
                { label: 'Pending Payments', val: `₹${Math.round(financials?.pendingPayments ?? 0)}`, bg: '#fffbeb', col: '#d97706' },
                { label: 'Weekly Earnings (7d)', val: `₹${Math.round(financials?.weeklyEarnings ?? 0)}`, bg: '#f0f9ff', col: '#0284c7' },
                { label: 'Monthly Earnings (30d)', val: `₹${Math.round(financials?.monthlyEarnings ?? 0)}`, bg: '#f0fdf4', col: '#15803d' },
              ].map((stat) => (
                <div key={stat.label} style={{ backgroundColor: stat.bg, borderRadius: '12px', padding: '0.9rem', border: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>{stat.label}</div>
                  <div style={{ fontSize: '1.35rem', fontWeight: 900, color: stat.col, marginTop: '4px' }}>{stat.val}</div>
                </div>
              ))}
            </div>

            <h3 style={{ fontSize: '0.98rem', fontWeight: 800, color: '#0f172a', marginBottom: '0.75rem' }}>
              Completed &amp; Pending Transactions
            </h3>
            {!financials?.transactions?.length ? (
              <div style={{ padding: '2rem', textAlign: 'center', color: '#64748b', backgroundColor: '#f8fafc', borderRadius: '12px' }}>
                No diagnostic transactions recorded yet.
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
                  <thead>
                    <tr style={{ backgroundColor: '#f8fafc', textAlign: 'left', borderBottom: '1px solid #e2e8f0' }}>
                      <th style={{ padding: '0.65rem' }}>Booking</th>
                      <th style={{ padding: '0.65rem' }}>Patient</th>
                      <th style={{ padding: '0.65rem' }}>Date</th>
                      <th style={{ padding: '0.65rem' }}>Status</th>
                      <th style={{ padding: '0.65rem' }}>Gross</th>
                      <th style={{ padding: '0.65rem' }}>Platform Fee</th>
                      <th style={{ padding: '0.65rem' }}>Net Earning</th>
                    </tr>
                  </thead>
                  <tbody>
                    {financials.transactions.map((tx: any) => (
                      <tr key={tx.bookingId} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '0.65rem', fontWeight: 700 }}>#{tx.bookingNumber}</td>
                        <td style={{ padding: '0.65rem' }}>{tx.patientName}</td>
                        <td style={{ padding: '0.65rem' }}>{tx.bookingDate}</td>
                        <td style={{ padding: '0.65rem' }}>{tx.status}</td>
                        <td style={{ padding: '0.65rem' }}>₹{tx.totalAmount}</td>
                        <td style={{ padding: '0.65rem', color: '#dc2626' }}>-₹{tx.platformCharge}</td>
                        <td style={{ padding: '0.65rem', fontWeight: 800, color: '#059669' }}>₹{tx.netEarning}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* SECTION F: REGISTRATION PROGRESS & RESUME */}
        {activeTab === 'registration' && (
          <section
            data-testid="lab-section-registration"
            style={{ backgroundColor: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0', padding: '1.5rem' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
              <div>
                <h2 style={{ fontSize: '1.15rem', fontWeight: 900, color: '#0f172a', margin: 0 }}>
                  Registration Completion &amp; Resume
                </h2>
                <p style={{ margin: '0.2rem 0 0', fontSize: '0.82rem', color: '#64748b' }}>
                  All saved personal details, photographs, and uploaded documents are preserved automatically.
                </p>
              </div>
              <span style={{ fontSize: '1.1rem', fontWeight: 900, color: regProgress?.isComplete ? '#15803d' : '#ea580c' }}>
                {regProgress?.progressPercentage ?? 100}% Complete
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
              {(regProgress?.steps || []).map((st: any) => (
                <div
                  key={st.key}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '0.9rem 1rem',
                    borderRadius: '12px',
                    border: '1px solid #e2e8f0',
                    backgroundColor: st.completed ? '#f0fdf4' : '#fffaf5',
                    gap: '0.75rem',
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                    {st.completed ? <CheckCircle2 size={18} color="#16a34a" /> : <AlertTriangle size={18} color="#ea580c" />}
                    <div>
                      <div style={{ fontWeight: 800, color: '#0f172a', fontSize: '0.92rem' }}>
                        Step {st.stepNumber}: {st.label}
                      </div>
                      <div style={{ fontSize: '0.76rem', color: st.completed ? '#15803d' : '#c2410c', fontWeight: 700 }}>
                        {st.completed ? 'Completed' : 'Pending — Resume directly'}
                      </div>
                    </div>
                  </div>
                  {!st.completed && st.key !== 'verification' && (
                    <button
                      type="button"
                      onClick={() => switchTab(st.key === 'personal' ? 'personal' : st.key === 'business' ? 'business' : 'documents')}
                      className="btn btn-primary btn-sm"
                      style={{ fontWeight: 800 }}
                    >
                      Continue Registration →
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Secure Authenticated Document Viewer Modal */}
      {viewerDoc && (
        <DocumentViewerModal
          docId={viewerDoc.docId}
          docType={viewerDoc.docType}
          originalName={viewerDoc.originalName}
          mimeTypeHint={viewerDoc.mimeType}
          onClose={() => setViewerDoc(null)}
        />
      )}

      {/* Upload / Re-upload Document Modal */}
      {uploadTarget && (
        <div
          style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15,23,42,0.6)', zIndex: 2200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}
          onClick={() => setUploadTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ backgroundColor: '#ffffff', borderRadius: '18px', padding: '1.5rem', width: '100%', maxWidth: '450px' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 900 }}>Upload {uploadTarget.label}</h3>
              <button type="button" onClick={() => setUploadTarget(null)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleDocumentUploadSubmit}>
              <input
                type="file"
                accept=".pdf,image/jpeg,image/jpg,image/png,image/webp"
                onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                required
                style={{ width: '100%', marginBottom: '1rem' }}
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button type="button" onClick={() => setUploadTarget(null)} className="btn btn-outline btn-sm">Cancel</button>
                <button type="submit" disabled={uploadingDoc || !uploadFile} className="btn btn-primary btn-sm">
                  {uploadingDoc ? 'Uploading...' : 'Submit Document'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Phlebotomist Modal */}
      {showAddStaff && (
        <div
          style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15,23,42,0.6)', zIndex: 2200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}
          onClick={() => setShowAddStaff(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ backgroundColor: '#ffffff', borderRadius: '18px', padding: '1.5rem', width: '100%', maxWidth: '520px', maxHeight: '90vh', overflowY: 'auto' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 900 }}>Add Phlebotomist / Lab Staff</h3>
              <button type="button" onClick={() => setShowAddStaff(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAddPhlebotomist} style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, display: 'block', marginBottom: '0.25rem' }}>
                  Individual Real Photograph (Mandatory)*
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  {staffPhotoPreview && (
                    <img src={getProviderPhotoUrl(staffPhotoPreview)!} alt="Preview" style={{ width: '48px', height: '48px', borderRadius: '50%', objectFit: 'cover', border: '2px solid #0284c7' }} />
                  )}
                  <input
                    type="file"
                    accept="image/jpeg,image/jpg,image/png,image/webp"
                    onChange={(e) => e.target.files?.[0] && handleStaffAssetUpload(e.target.files[0], 'TEAM_PHOTO')}
                  />
                  {uploadingStaffAsset === 'TEAM_PHOTO' && <span style={{ fontSize: '0.75rem', color: '#0284c7' }}>Uploading...</span>}
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 700 }}>Full Name*</label>
                  <input className="form-input" value={staffName} onChange={(e) => setStaffName(e.target.value)} required />
                </div>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 700 }}>Mobile Number*</label>
                  <input className="form-input" value={staffPhone} onChange={(e) => setStaffPhone(e.target.value)} required />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 700 }}>Gender</label>
                  <select className="form-input" value={staffGender} onChange={(e: any) => setStaffGender(e.target.value)}>
                    <option value="MALE">Male</option>
                    <option value="FEMALE">Female</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 700 }}>Experience (Years)</label>
                  <input className="form-input" type="number" min={0} value={staffExp} onChange={(e) => setStaffExp(e.target.value)} />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 700 }}>Qualification*</label>
                  <input className="form-input" value={staffQual} onChange={(e) => setStaffQual(e.target.value)} required />
                </div>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 700 }}>Specialization</label>
                  <input className="form-input" value={staffSpec} onChange={(e) => setStaffSpec(e.target.value)} />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 700 }}>Email (Optional)</label>
                  <input className="form-input" type="email" value={staffEmail} onChange={(e) => setStaffEmail(e.target.value)} placeholder="rahul@gmail.com" />
                </div>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 700 }}>Date of Birth</label>
                  <input className="form-input" type="date" value={staffDob} onChange={(e) => setStaffDob(e.target.value)} />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 700 }}>Professional Category</label>
                  <select className="form-input" value={staffCategory} onChange={(e) => setStaffCategory(e.target.value)}>
                    <option value="Phlebotomist">Phlebotomist</option>
                    <option value="Lab Technician">Lab Technician</option>
                    <option value="Sample Collector">Sample Collector</option>
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 700 }}>Previous Work Experience (Optional)</label>
                  <input className="form-input" value={staffPrevExp} onChange={(e) => setStaffPrevExp(e.target.value)} placeholder="e.g. 2 yrs at Apollo Diagnostics" />
                </div>
              </div>

              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, display: 'block' }}>DMLT Certificate (PDF/Image)</label>
                <input
                  type="file"
                  accept=".pdf,image/jpeg,image/jpg,image/png,image/webp"
                  onChange={(e) => e.target.files?.[0] && handleStaffAssetUpload(e.target.files[0], 'DMLT_CERT')}
                />
                {staffDmltDocId && <span style={{ fontSize: '0.72rem', color: '#15803d', fontWeight: 700 }}>✓ DMLT Certificate attached</span>}
              </div>

              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, display: 'block' }}>Qualification Certificate (PDF/Image)</label>
                <input
                  type="file"
                  accept=".pdf,image/jpeg,image/jpg,image/png,image/webp"
                  onChange={(e) => e.target.files?.[0] && handleStaffAssetUpload(e.target.files[0], 'TEAM_QUALIFICATION')}
                />
                {staffQualDocId && <span style={{ fontSize: '0.72rem', color: '#15803d', fontWeight: 700 }}>✓ Certificate attached</span>}
              </div>

              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, display: 'block' }}>Identity Proof (Aadhaar/PAN)</label>
                <input
                  type="file"
                  accept=".pdf,image/jpeg,image/jpg,image/png,image/webp"
                  onChange={(e) => e.target.files?.[0] && handleStaffAssetUpload(e.target.files[0], 'TEAM_ID_PROOF')}
                />
                {staffIdDocId && <span style={{ fontSize: '0.72rem', color: '#15803d', fontWeight: 700 }}>✓ ID Proof attached</span>}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem' }}>
                <button type="button" onClick={() => setShowAddStaff(false)} className="btn btn-outline btn-sm">Cancel</button>
                <button type="submit" disabled={savingStaff || !staffPhotoDocId} className="btn btn-primary btn-sm" style={{ fontWeight: 800 }}>
                  {savingStaff ? 'Submitting...' : 'Add & Submit for Verification'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
