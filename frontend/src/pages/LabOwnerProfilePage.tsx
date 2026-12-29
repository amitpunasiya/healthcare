import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  Building2,
  Calendar,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Eye,
  FileCheck2,
  HelpCircle,
  Mail,
  MapPin,
  Navigation,
  Phone,
  PlusCircle,
  Save,
  Settings,
  ShieldCheck,
  Upload,
  User,
  Users,
  Wallet,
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
  Modal,
  Select,
  SkeletonCard,
  Table,
  TableColumn,
  focusFirstInvalidField,
  useToast,
} from '../components/ui';

type ProfileTab = 'personal' | 'business' | 'documents' | 'fleet' | 'financials' | 'registration';

export const LabOwnerProfilePage: React.FC = () => {
  const { refreshUser } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useToast();

  const personalFormRef = useRef<HTMLFormElement>(null);
  const businessFormRef = useRef<HTMLFormElement>(null);
  const staffFormRef = useRef<HTMLFormElement>(null);

  const initialTab = (searchParams.get('tab') as ProfileTab) || 'personal';
  const [activeTab, setActiveTab] = useState<ProfileTab>(
    ['personal', 'business', 'documents', 'fleet', 'financials', 'registration'].includes(initialTab)
      ? initialTab
      : 'personal'
  );

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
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

  const [saving, setSaving] = useState(false);
  const [photoUploading, setPhotoUploading] = useState(false);
  const [ownerPhotoFailed, setOwnerPhotoFailed] = useState(false);

  const [editOwnerName, setEditOwnerName] = useState('');
  const [editOwnerDob, setEditOwnerDob] = useState('');
  const [personalErrors, setPersonalErrors] = useState<Record<string, string>>({});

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
  const [businessErrors, setBusinessErrors] = useState<Record<string, string>>({});

  const [viewerDoc, setViewerDoc] = useState<{
    docId: string;
    docType: string;
    originalName: string;
    mimeType?: string | null;
  } | null>(null);
  const [uploadTarget, setUploadTarget] = useState<{ type: string; label: string } | null>(null);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadError, setUploadError] = useState('');
  const [uploadingDoc, setUploadingDoc] = useState(false);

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
  const [staffErrors, setStaffErrors] = useState<Record<string, string>>({});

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

  const loadAllData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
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
        setOwnerPhotoFailed(false);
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
    } catch (err: any) {
      setLoadError(err?.response?.data?.message || 'Unable to load Lab Owner profile.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAllData();
  }, [loadAllData]);

  const handleOwnerPhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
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
      toast.error('Please upload a JPG, JPEG, PNG, or WEBP photo.');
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
      if (docId) {
        await api.put('/owner/profile', { ownerPhotoDocId: docId });
        await loadAllData();
        if (refreshUser) await refreshUser();
        toast.success('Owner profile photo updated.');
      } else {
        toast.error('Profile photo upload did not return a valid document ID.');
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to upload profile photo. Use JPG, PNG, or WEBP.');
    } finally {
      setPhotoUploading(false);
      e.target.value = '';
    }
  };

  const handleSavePersonal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editOwnerName.trim()) {
      setPersonalErrors({ ownerName: 'Owner full name is required.' });
      focusFirstInvalidField(personalFormRef.current, ['owner-full-name']);
      return;
    }
    setPersonalErrors({});
    setSaving(true);
    try {
      await api.put('/owner/profile', {
        ownerFullName: editOwnerName.trim(),
        contactPerson: editOwnerName.trim(),
        ownerDob: editOwnerDob,
      });
      await loadAllData();
      if (refreshUser) await refreshUser();
      toast.success('Personal information saved.');
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Could not update personal details.');
    } finally {
      setSaving(false);
    }
  };

  const handleCaptureGps = () => {
    if (!navigator.geolocation) {
      toast.error('Geolocation is not supported by your browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setEditLat(pos.coords.latitude.toFixed(6));
        setEditLng(pos.coords.longitude.toFixed(6));
        toast.success('GPS coordinates captured. Click Save Business Info to persist.');
      },
      () => toast.error('Location access denied. Enter GPS coordinates manually.')
    );
  };

  const handleSaveBusiness = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!editLabName.trim()) errs.labName = 'Diagnostic centre name is required.';
    if (!editBizPhone.trim()) errs.bizPhone = 'Registered contact number is required.';
    if (!editBizEmail.trim()) errs.bizEmail = 'Business email is required.';
    if (!editAddress1.trim()) errs.address1 = 'Complete business address is required.';
    if (!editCity.trim()) errs.city = 'City is required.';
    if (!editState.trim()) errs.state = 'State is required.';
    if (!editPincode.trim()) errs.pincode = 'Pincode is required.';
    if (Object.keys(errs).length > 0) {
      setBusinessErrors(errs);
      focusFirstInvalidField(businessFormRef.current, [
        'biz-lab-name',
        'biz-phone',
        'biz-email',
        'biz-address1',
        'biz-city',
        'biz-state',
        'biz-pincode',
      ]);
      return;
    }
    setBusinessErrors({});
    setSaving(true);
    try {
      await api.put('/owner/profile', {
        labName: editLabName.trim(),
        businessType: editBusinessType,
        addressLine1: editAddress1.trim(),
        addressLine2: editAddress2,
        landmark: editLandmark,
        city: editCity.trim(),
        state: editState.trim(),
        pincode: editPincode.trim(),
        latitude: editLat ? Number(editLat) : undefined,
        longitude: editLng ? Number(editLng) : undefined,
        phone: editBizPhone.trim(),
        email: editBizEmail.trim(),
        gstNumber: editGst,
        labLicenseNumber: editLicenseNum,
      });
      await loadAllData();
      toast.success('Business information, address, and GPS updated.');
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to update business information.');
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
      toast.error('Failed to download document.');
    }
  };

  const handleDocumentUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadTarget) return;
    if (!uploadFile) {
      setUploadError('Select a PDF, JPG, PNG, or WEBP document file before uploading.');
      return;
    }
    setUploadError('');
    setUploadingDoc(true);
    try {
      const fd = new FormData();
      fd.append('document', uploadFile);
      fd.append('documentType', uploadTarget.type);
      const res = await api.post('/documents/upload', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      if (res.data?.success) {
        toast.success(`${uploadTarget.label} uploaded and sent for admin verification.`);
        setUploadTarget(null);
        setUploadFile(null);
        await loadAllData();
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Document upload failed.');
    } finally {
      setUploadingDoc(false);
    }
  };

  const handleStaffAssetUpload = async (
    file: File,
    docType: 'TEAM_PHOTO' | 'DMLT_CERT' | 'TEAM_QUALIFICATION' | 'TEAM_ID_PROOF'
  ) => {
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
          setStaffErrors((p) => ({ ...p, staffPhoto: '' }));
        } else if (docType === 'DMLT_CERT') {
          setStaffDmltDocId(docId);
        } else if (docType === 'TEAM_QUALIFICATION') {
          setStaffQualDocId(docId);
        } else {
          setStaffIdDocId(docId);
        }
        toast.success('Staff document attached.');
      } else {
        toast.error('Staff document upload failed without a valid document ID.');
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to upload staff document.');
    } finally {
      setUploadingStaffAsset(null);
    }
  };

  const handleAddPhlebotomist = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    const cleanPhone = staffPhone.replace(/\D/g, '').slice(-10);
    if (!staffName.trim()) errs.staffName = 'Staff full name is required.';
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      errs.staffPhone = 'Enter a valid 10-digit Indian mobile number.';
    }
    if (staffEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(staffEmail.trim())) {
      errs.staffEmail = 'Enter a valid email address.';
    }
    if (!staffQual.trim()) errs.staffQual = 'Qualification is required.';
    if (!staffPhotoDocId) errs.staffPhoto = 'Individual profile photograph is required.';
    if (Object.keys(errs).length > 0) {
      setStaffErrors(errs);
      focusFirstInvalidField(staffFormRef.current, [
        'staff-photo-input',
        'staff-name',
        'staff-phone',
        'staff-qual',
        'staff-email',
      ]);
      return;
    }

    setStaffErrors({});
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
        toast.success(res.data.message || 'Employee added and submitted for verification.');
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to add employee.');
    } finally {
      setSavingStaff(false);
    }
  };

  const handleToggleStaffStatus = async (empId: string, nextActive: boolean) => {
    try {
      const res = await api.put(`/owner/employees/${empId}/status`, { isActive: nextActive });
      if (res.data?.success) {
        await loadAllData();
        toast.success(res.data.message || 'Staff status updated.');
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to update staff status.');
    }
  };

  const renderDocStatusBadge = (status: string) => {
    switch (status) {
      case 'VERIFIED':
        return <Badge variant="success">Verified</Badge>;
      case 'UNDER_REVIEW':
        return <Badge variant="warning">Under review</Badge>;
      case 'UPLOADED':
        return <Badge variant="info">Uploaded</Badge>;
      case 'REJECTED':
        return <Badge variant="danger">Rejected</Badge>;
      default:
        return <Badge variant="neutral">Not uploaded</Badge>;
    }
  };

  const ownerPhotoUrl = getProviderPhotoUrl(personalInfo?.ownerPhoto);
  const ownerInitial = (personalInfo?.ownerFullName || businessInfo?.labName || 'L')
    .charAt(0)
    .toUpperCase();
  const isVerified = personalInfo?.verificationStatus === 'VERIFIED';

  const navTabs: Array<{ id: ProfileTab; label: string; icon: React.ReactNode }> = [
    { id: 'personal', label: 'Personal Information', icon: <User size={15} aria-hidden="true" /> },
    { id: 'business', label: 'Business Info & GPS', icon: <Building2 size={15} aria-hidden="true" /> },
    { id: 'documents', label: 'Documents & Verification', icon: <FileCheck2 size={15} aria-hidden="true" /> },
    { id: 'fleet', label: `Phlebotomist Fleet (${fleetSummary.totalStaff})`, icon: <Users size={15} aria-hidden="true" /> },
    { id: 'financials', label: 'Centre Financials', icon: <Wallet size={15} aria-hidden="true" /> },
    {
      id: 'registration',
      label: `Registration (${regProgress?.progressPercentage ?? 100}%)`,
      icon: <ClipboardCheck size={15} aria-hidden="true" />,
    },
  ];

  const finColumns: TableColumn<any>[] = [
    {
      key: 'booking',
      header: 'Booking',
      render: (tx) => <strong>#{tx.bookingNumber}</strong>,
    },
    {
      key: 'patient',
      header: 'Patient',
      render: (tx) => tx.patientName,
    },
    {
      key: 'date',
      header: 'Date',
      render: (tx) => tx.bookingDate,
    },
    {
      key: 'status',
      header: 'Status',
      hideOnMobile: true,
      render: (tx) => tx.status,
    },
    {
      key: 'gross',
      header: 'Gross',
      align: 'right',
      hideOnMobile: true,
      render: (tx) => `₹${tx.totalAmount}`,
    },
    {
      key: 'fee',
      header: 'Platform fee',
      align: 'right',
      hideOnMobile: true,
      render: (tx) => <span style={{ color: tokens.colors.dangerText }}>-₹{tx.platformCharge}</span>,
    },
    {
      key: 'net',
      header: 'Net earning',
      align: 'right',
      render: (tx) => <strong style={{ color: tokens.colors.successText }}>₹{tx.netEarning}</strong>,
    },
  ];

  return (
    <div className="vit-page" style={{ maxWidth: '1080px' }}>
      {/* Top Bar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: tokens.spacing[4],
          flexWrap: 'wrap',
          gap: tokens.spacing[2],
        }}
      >
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => navigate('/lab/menu')}
          leftIcon={<ArrowLeft size={15} aria-hidden="true" />}
        >
          Back to lab owner menu
        </Button>

        <div style={{ display: 'flex', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => navigate('/lab/settings')}
            leftIcon={<Settings size={14} aria-hidden="true" />}
          >
            Settings
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => navigate('/lab/help-support')}
            leftIcon={<HelpCircle size={14} aria-hidden="true" />}
          >
            Help and support
          </Button>
        </div>
      </div>

      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}>
          <SkeletonCard lines={3} />
          <SkeletonCard lines={4} />
        </div>
      ) : loadError ? (
        <EmptyState
          variant="error"
          title="Could not load Lab Owner profile"
          description={loadError}
          actionLabel="Try again"
          onAction={loadAllData}
        />
      ) : (
        <>
          {(!ownerPhotoUrl || ownerPhotoFailed) && (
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
                <span>Owner profile photograph is required. Please upload a clear owner photo.</span>
              </div>
              <label
                className="ui-btn ui-btn--primary ui-btn--sm"
                style={{ cursor: photoUploading ? 'wait' : 'pointer', display: 'inline-flex', alignItems: 'center', gap: tokens.spacing[1] }}
              >
                <Camera size={14} aria-hidden="true" />
                <span>{photoUploading ? 'Uploading...' : 'Upload owner photo'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/jpg,image/png,image/webp"
                  style={{ display: 'none' }}
                  disabled={photoUploading}
                  onChange={handleOwnerPhotoChange}
                />
              </label>
            </Card>
          )}

          {/* Profile Header Card */}
          <Card
            padding="lg"
            data-testid="lab-owner-profile-header"
            style={{ marginBottom: tokens.spacing[4] }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: tokens.spacing[4] }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[4], flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: tokens.spacing[2] }}>
                  <div style={{ position: 'relative' }}>
                    <div
                      style={{
                        width: '84px',
                        height: '84px',
                        borderRadius: tokens.radius.full,
                        border: `2px solid ${tokens.colors.primary}`,
                        backgroundColor: tokens.colors.primaryLight,
                        overflow: 'hidden',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {ownerPhotoUrl && !ownerPhotoFailed ? (
                        <img
                          data-testid="lab-owner-avatar-img"
                          src={ownerPhotoUrl}
                          alt={personalInfo?.ownerFullName || 'Lab Owner'}
                          onError={() => setOwnerPhotoFailed(true)}
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                      ) : (
                        <span style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, color: tokens.colors.primary }}>
                          {ownerInitial}
                        </span>
                      )}
                    </div>

                    <label
                      title="Update profile photo"
                      aria-label="Update profile photo"
                      style={{
                        position: 'absolute',
                        right: '-4px',
                        bottom: '-4px',
                        width: '32px',
                        height: '32px',
                        borderRadius: tokens.radius.full,
                        backgroundColor: tokens.colors.primary,
                        color: tokens.colors.textInverse,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: photoUploading ? 'wait' : 'pointer',
                        border: `2px solid ${tokens.colors.surface}`,
                      }}
                    >
                      <Camera size={14} aria-hidden="true" />
                      <input
                        type="file"
                        accept="image/jpeg,image/jpg,image/png,image/webp"
                        style={{ display: 'none' }}
                        disabled={photoUploading}
                        onChange={handleOwnerPhotoChange}
                      />
                    </label>
                  </div>
                  <label
                    className="ui-btn ui-btn--secondary ui-btn--sm"
                    style={{ cursor: photoUploading ? 'wait' : 'pointer', display: 'inline-flex', alignItems: 'center', gap: tokens.spacing[1] }}
                  >
                    <Camera size={13} aria-hidden="true" />
                    <span>{photoUploading ? 'Uploading...' : ownerPhotoUrl && !ownerPhotoFailed ? 'Update photo' : 'Upload photo (Required)'}</span>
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
                  <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
                    <h1 className="vit-h1" style={{ fontSize: tokens.fontSize.xl }}>
                      {personalInfo?.ownerFullName || 'Lab Owner'}
                    </h1>
                    <Badge variant={isVerified ? 'success' : 'warning'} hideIcon icon={<ShieldCheck size={13} aria-hidden="true" />}>
                      {isVerified ? 'Verified Partner' : personalInfo?.verificationStatus || 'Pending Verification'}
                    </Badge>
                  </div>
                  <div style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, color: tokens.colors.primary, marginTop: '2px' }}>
                    {businessInfo?.labName}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: tokens.spacing[4], marginTop: tokens.spacing[1], fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
                    <span>Partner ID: <strong style={{ color: tokens.colors.text }}>{personalInfo?.partnerId}</strong></span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <Phone size={12} aria-hidden="true" /> +91 {personalInfo?.phone}
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <Mail size={12} aria-hidden="true" /> {personalInfo?.email}
                    </span>
                  </div>
                </div>
              </div>

              {regProgress && !regProgress.isComplete && (
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => switchTab('registration')}
                >
                  Registration incomplete ({regProgress.progressPercentage}%) — Resume
                </Button>
              )}
            </div>
          </Card>

          {/* Navigation Tabs */}
          <div
            role="tablist"
            aria-label="Lab owner profile sections"
            className="vit-pill-row"
            style={{ marginBottom: tokens.spacing[4] }}
          >
            {navTabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={`lab-profile-tab-${tab.id}`}
                  onClick={() => switchTab(tab.id)}
                  style={{
                    minHeight: '44px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: tokens.spacing[2],
                    padding: `${tokens.spacing[2]} ${tokens.spacing[4]}`,
                    borderRadius: tokens.radius.md,
                    border: active ? `1.5px solid ${tokens.colors.primary}` : `1px solid ${tokens.colors.border}`,
                    backgroundColor: active ? tokens.colors.primary : tokens.colors.surface,
                    color: active ? tokens.colors.textInverse : tokens.colors.textSecondary,
                    fontWeight: 700,
                    fontSize: tokens.fontSize.xs,
                    whiteSpace: 'nowrap',
                    cursor: 'pointer',
                  }}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* SECTION A: PERSONAL INFORMATION */}
          {activeTab === 'personal' && (
            <Card padding="lg" data-testid="lab-section-personal">
              <h2 className="vit-h2" style={{ marginBottom: tokens.spacing[4], display: 'flex', alignItems: 'center', gap: tokens.spacing[2] }}>
                <User size={19} color={tokens.colors.primary} aria-hidden="true" />
                <span>Personal information</span>
              </h2>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
                  gap: tokens.spacing[3],
                  marginBottom: tokens.spacing[6],
                }}
              >
                <Card padding="md" style={{ backgroundColor: tokens.colors.surfaceSubtle }}>
                  <div className="vit-eyebrow">Vitlojas partner ID</div>
                  <div style={{ fontSize: tokens.fontSize.base, fontWeight: 700, color: tokens.colors.primary, marginTop: '2px' }}>
                    {personalInfo?.partnerId}
                  </div>
                </Card>
                <Card padding="md" style={{ backgroundColor: tokens.colors.surfaceSubtle }}>
                  <div className="vit-eyebrow">Registered mobile</div>
                  <div style={{ fontSize: tokens.fontSize.base, fontWeight: 700, color: tokens.colors.text, marginTop: '2px' }}>
                    +91 {personalInfo?.phone}
                  </div>
                </Card>
                <Card padding="md" style={{ backgroundColor: tokens.colors.surfaceSubtle }}>
                  <div className="vit-eyebrow">Email address</div>
                  <div style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, color: tokens.colors.text, marginTop: '2px', wordBreak: 'break-all' }}>
                    {personalInfo?.email}
                  </div>
                </Card>
                <Card padding="md" style={{ backgroundColor: tokens.colors.surfaceSubtle }}>
                  <div className="vit-eyebrow">Registration date</div>
                  <div style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, color: tokens.colors.text, marginTop: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Calendar size={13} aria-hidden="true" />
                    <span>
                      {personalInfo?.registrationDate
                        ? new Date(personalInfo.registrationDate).toLocaleDateString('en-IN')
                        : '—'}
                    </span>
                  </div>
                </Card>
                <Card padding="md" style={{ backgroundColor: tokens.colors.surfaceSubtle }}>
                  <div className="vit-eyebrow">Account status</div>
                  <div style={{ marginTop: tokens.spacing[1] }}>
                    {renderDocStatusBadge(personalInfo?.verificationStatus || 'PENDING_VERIFICATION')}
                  </div>
                </Card>
              </div>

              <form
                ref={personalFormRef}
                noValidate
                onSubmit={handleSavePersonal}
                style={{ borderTop: `1px solid ${tokens.colors.border}`, paddingTop: tokens.spacing[4] }}
              >
                <div className="vit-grid vit-grid--2" style={{ marginBottom: tokens.spacing[4] }}>
                  <Input
                    id="owner-full-name"
                    label="Owner full name"
                    type="text"
                    required
                    value={editOwnerName}
                    onChange={(e) => {
                      setEditOwnerName(e.target.value);
                      if (personalErrors.ownerName) setPersonalErrors({});
                    }}
                    error={personalErrors.ownerName}
                  />
                  <Input
                    label="Date of birth (optional)"
                    type="date"
                    value={editOwnerDob}
                    onChange={(e) => setEditOwnerDob(e.target.value)}
                  />
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  loading={saving}
                  loadingText="Saving..."
                  leftIcon={<Save size={15} aria-hidden="true" />}
                >
                  Save personal information
                </Button>
              </form>
            </Card>
          )}

          {/* SECTION B: BUSINESS INFO & GPS */}
          {activeTab === 'business' && (
            <Card padding="lg" data-testid="lab-section-business">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: tokens.spacing[3], marginBottom: tokens.spacing[4] }}>
                <h2 className="vit-h2" style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2] }}>
                  <Building2 size={19} color={tokens.colors.primary} aria-hidden="true" />
                  <span>Business information and registered address</span>
                </h2>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handleCaptureGps}
                  leftIcon={<Navigation size={14} aria-hidden="true" />}
                >
                  Detect current GPS
                </Button>
              </div>

              <form ref={businessFormRef} noValidate onSubmit={handleSaveBusiness}>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
                    gap: tokens.spacing[4],
                    marginBottom: tokens.spacing[4],
                  }}
                >
                  <Input
                    id="biz-lab-name"
                    label="Diagnostic centre name"
                    required
                    value={editLabName}
                    onChange={(e) => {
                      setEditLabName(e.target.value);
                      if (businessErrors.labName) setBusinessErrors((p) => ({ ...p, labName: '' }));
                    }}
                    error={businessErrors.labName}
                  />
                  <Input
                    label="Business type"
                    value={editBusinessType}
                    onChange={(e) => setEditBusinessType(e.target.value)}
                    placeholder="Diagnostic Pathology Laboratory"
                  />
                  <Input
                    id="biz-phone"
                    label="Registered contact number"
                    type="tel"
                    inputMode="tel"
                    required
                    value={editBizPhone}
                    onChange={(e) => {
                      setEditBizPhone(e.target.value);
                      if (businessErrors.bizPhone) setBusinessErrors((p) => ({ ...p, bizPhone: '' }));
                    }}
                    error={businessErrors.bizPhone}
                  />
                  <Input
                    id="biz-email"
                    label="Business email"
                    type="email"
                    required
                    value={editBizEmail}
                    onChange={(e) => {
                      setEditBizEmail(e.target.value);
                      if (businessErrors.bizEmail) setBusinessErrors((p) => ({ ...p, bizEmail: '' }));
                    }}
                    error={businessErrors.bizEmail}
                  />
                  <Input
                    id="biz-address1"
                    label="Complete business address (Line 1)"
                    required
                    value={editAddress1}
                    onChange={(e) => {
                      setEditAddress1(e.target.value);
                      if (businessErrors.address1) setBusinessErrors((p) => ({ ...p, address1: '' }));
                    }}
                    error={businessErrors.address1}
                  />
                  <Input
                    label="Street / locality (Line 2)"
                    value={editAddress2}
                    onChange={(e) => setEditAddress2(e.target.value)}
                  />
                  <Input
                    label="Landmark"
                    value={editLandmark}
                    onChange={(e) => setEditLandmark(e.target.value)}
                    placeholder="Near Hospital / Main Road"
                  />
                  <Input
                    id="biz-city"
                    label="City"
                    required
                    value={editCity}
                    onChange={(e) => {
                      setEditCity(e.target.value);
                      if (businessErrors.city) setBusinessErrors((p) => ({ ...p, city: '' }));
                    }}
                    error={businessErrors.city}
                  />
                  <Input
                    id="biz-state"
                    label="State"
                    required
                    value={editState}
                    onChange={(e) => {
                      setEditState(e.target.value);
                      if (businessErrors.state) setBusinessErrors((p) => ({ ...p, state: '' }));
                    }}
                    error={businessErrors.state}
                  />
                  <Input
                    id="biz-pincode"
                    label="Pincode"
                    inputMode="numeric"
                    required
                    value={editPincode}
                    onChange={(e) => {
                      setEditPincode(e.target.value);
                      if (businessErrors.pincode) setBusinessErrors((p) => ({ ...p, pincode: '' }));
                    }}
                    error={businessErrors.pincode}
                  />
                  <Input
                    label="GPS latitude"
                    value={editLat}
                    onChange={(e) => setEditLat(e.target.value)}
                    placeholder="e.g. 22.719568"
                  />
                  <Input
                    label="GPS longitude"
                    value={editLng}
                    onChange={(e) => setEditLng(e.target.value)}
                    placeholder="e.g. 75.857727"
                  />
                  <Input
                    label="Lab license number"
                    value={editLicenseNum}
                    onChange={(e) => setEditLicenseNum(e.target.value)}
                  />
                  <Input
                    label="GST number (optional)"
                    value={editGst}
                    onChange={(e) => setEditGst(e.target.value)}
                  />
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  loading={saving}
                  loadingText="Saving..."
                  leftIcon={<MapPin size={15} aria-hidden="true" />}
                >
                  Save business info and GPS address
                </Button>
              </form>
            </Card>
          )}

          {/* SECTION C: DOCUMENTS & VERIFICATION */}
          {activeTab === 'documents' && (
            <Card padding="lg" data-testid="lab-section-documents">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: tokens.spacing[4], flexWrap: 'wrap', gap: tokens.spacing[2] }}>
                <h2 className="vit-h2" style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2] }}>
                  <FileCheck2 size={19} color={tokens.colors.primary} aria-hidden="true" />
                  <span>Documents and verification</span>
                </h2>
                <Badge variant="neutral">
                  {documents.filter((d) => d.status !== 'NOT_UPLOADED').length} of {documents.length} slots uploaded
                </Badge>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[3] }}>
                {documents.map((doc, idx) => (
                  <Card
                    key={`${doc.documentType}-${doc.docId || idx}`}
                    padding="md"
                    style={{
                      borderColor: doc.status === 'REJECTED' ? tokens.colors.dangerBorder : tokens.colors.border,
                      backgroundColor: doc.status === 'REJECTED' ? tokens.colors.dangerBg : tokens.colors.surfaceSubtle,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: tokens.spacing[3],
                    }}
                  >
                    <div style={{ flex: 1, minWidth: '240px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: tokens.fontSize.sm, color: tokens.colors.text }}>
                          {doc.label}
                        </strong>
                        {doc.required && <Badge variant="info">Required</Badge>}
                        {renderDocStatusBadge(doc.status)}
                      </div>
                      <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, marginTop: tokens.spacing[1] }}>
                        {doc.docId
                          ? `${doc.originalName || 'Uploaded File'} • Uploaded ${
                              doc.uploadedAt ? new Date(doc.uploadedAt).toLocaleDateString('en-IN') : ''
                            }`
                          : 'Not uploaded yet — PDF, JPG, PNG, or WEBP (Max 10 MB)'}
                      </div>
                      {doc.rejectionReason && (
                        <div
                          style={{
                            marginTop: tokens.spacing[2],
                            fontSize: tokens.fontSize.xs,
                            color: tokens.colors.dangerText,
                            fontWeight: 600,
                            backgroundColor: tokens.colors.surface,
                            border: `1px solid ${tokens.colors.dangerBorder}`,
                            padding: `${tokens.spacing[1]} ${tokens.spacing[2]}`,
                            borderRadius: tokens.radius.xs,
                            display: 'inline-block',
                          }}
                        >
                          Admin rejection reason: {doc.rejectionReason}
                        </div>
                      )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
                      {doc.docId && (
                        <>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() =>
                              setViewerDoc({
                                docId: doc.docId,
                                docType: doc.label,
                                originalName: doc.originalName || doc.label,
                                mimeType: doc.mimeType,
                              })
                            }
                            leftIcon={<Eye size={14} aria-hidden="true" />}
                          >
                            View
                          </Button>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() =>
                              handleDocumentDownload(doc.docId, doc.originalName || `${doc.documentType}.pdf`)
                            }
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
                        onClick={() => {
                          setUploadTarget({ type: doc.documentType, label: doc.label });
                          setUploadFile(null);
                          setUploadError('');
                        }}
                        leftIcon={<Upload size={14} aria-hidden="true" />}
                      >
                        {doc.status === 'REJECTED' ? 'Re-upload' : doc.docId ? 'Replace' : 'Upload'}
                      </Button>
                    </div>
                  </Card>
                ))}
              </div>
            </Card>
          )}

          {/* SECTION D: PHLEBOTOMIST FLEET */}
          {activeTab === 'fleet' && (
            <Card padding="lg" data-testid="lab-section-fleet">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: tokens.spacing[3],
                  marginBottom: tokens.spacing[4],
                }}
              >
                <div>
                  <h2 className="vit-h2" style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2] }}>
                    <Users size={19} color={tokens.colors.primary} aria-hidden="true" />
                    <span>Phlebotomist fleet (Max {fleetSummary.maxLimit})</span>
                  </h2>
                  <p className="vit-subtitle" style={{ marginTop: '2px' }}>
                    Each phlebotomist requires an individual photograph and admin verification before assignment.
                  </p>
                </div>

                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  data-testid="add-new-employee-btn"
                  onClick={() => {
                    setStaffErrors({});
                    setShowAddStaff(true);
                  }}
                  disabled={fleetSummary.activeStaff >= fleetSummary.maxLimit}
                  leftIcon={<PlusCircle size={15} aria-hidden="true" />}
                >
                  Add new employee
                </Button>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
                  gap: tokens.spacing[3],
                  marginBottom: tokens.spacing[4],
                }}
              >
                <div style={{ backgroundColor: tokens.colors.primaryLight, border: `1px solid ${tokens.colors.primaryBorder}`, borderRadius: tokens.radius.md, padding: tokens.spacing[3] }}>
                  <div className="vit-eyebrow">Total employees</div>
                  <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, color: tokens.colors.text }}>{fleetSummary.totalStaff}</div>
                </div>
                <div style={{ backgroundColor: tokens.colors.successBg, border: `1px solid ${tokens.colors.successBorder}`, borderRadius: tokens.radius.md, padding: tokens.spacing[3] }}>
                  <div className="vit-eyebrow">Active employees</div>
                  <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, color: tokens.colors.successText }}>
                    {fleetSummary.activeStaff} / {fleetSummary.maxLimit}
                  </div>
                </div>
                <div style={{ backgroundColor: tokens.colors.warningBg, border: `1px solid ${tokens.colors.warningBorder}`, borderRadius: tokens.radius.md, padding: tokens.spacing[3] }}>
                  <div className="vit-eyebrow">Pending verification</div>
                  <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, color: tokens.colors.warningText }}>{fleetSummary.pendingStaff}</div>
                </div>
                <div style={{ backgroundColor: tokens.colors.infoBg, border: `1px solid ${tokens.colors.infoBorder}`, borderRadius: tokens.radius.md, padding: tokens.spacing[3] }}>
                  <div className="vit-eyebrow">Available</div>
                  <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, color: tokens.colors.infoText }}>{fleetSummary.availableEmployees}</div>
                </div>
                <div style={{ backgroundColor: tokens.colors.surfaceSubtle, border: `1px solid ${tokens.colors.border}`, borderRadius: tokens.radius.md, padding: tokens.spacing[3] }}>
                  <div className="vit-eyebrow">Assigned</div>
                  <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, color: tokens.colors.text }}>{fleetSummary.assignedEmployees}</div>
                </div>
              </div>

              {employees.length === 0 ? (
                <EmptyState
                  variant="empty"
                  icon={<Users size={28} aria-hidden="true" />}
                  title="No phlebotomists added yet"
                  description="Onboard your field sample collection team."
                  actionLabel="Add new employee"
                  onAction={() => setShowAddStaff(true)}
                />
              ) : (
                <div className="vit-grid vit-grid--2">
                  {employees.map((emp) => {
                    const empPhoto = getProviderPhotoUrl(emp.photo);
                    return (
                      <Card
                        key={emp._id}
                        padding="md"
                        style={{ opacity: emp.isActive ? 1 : 0.78 }}
                      >
                        <div style={{ display: 'flex', gap: tokens.spacing[3], alignItems: 'center' }}>
                          <div
                            style={{
                              width: '56px',
                              height: '56px',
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
                            {empPhoto ? (
                              <img src={empPhoto} alt={emp.fullName} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                            ) : (
                              <strong style={{ color: tokens.colors.primary }}>{emp.fullName?.charAt(0)}</strong>
                            )}
                          </div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontWeight: 700, color: tokens.colors.text, fontSize: tokens.fontSize.base }}>
                              {emp.fullName}
                            </div>
                            <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
                              ID: {emp.employeeId} • +91 {emp.phone}
                            </div>
                            <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.primary, fontWeight: 600, marginTop: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <Award size={12} aria-hidden="true" />
                              <span>{emp.qualification || 'DMLT / Phlebotomist'}</span>
                            </div>
                          </div>
                        </div>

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
                          <div style={{ display: 'flex', gap: tokens.spacing[1], alignItems: 'center', flexWrap: 'wrap' }}>
                            {renderDocStatusBadge(emp.verificationStatus || 'PENDING_VERIFICATION')}
                            <Badge variant={emp.assignedStatus === 'ON_DUTY' ? 'info' : 'neutral'}>
                              {emp.assignedStatus === 'ON_DUTY' ? `On Duty (${emp.activeAssignmentsCount})` : 'Available'}
                            </Badge>
                          </div>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => handleToggleStaffStatus(emp._id, !emp.isActive)}
                          >
                            {emp.isActive ? 'Deactivate' : 'Activate'}
                          </Button>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}
            </Card>
          )}

          {/* SECTION E: CENTRE FINANCIALS */}
          {activeTab === 'financials' && (
            <Card padding="lg" data-testid="lab-section-financials">
              <h2 className="vit-h2" style={{ marginBottom: tokens.spacing[4], display: 'flex', alignItems: 'center', gap: tokens.spacing[2] }}>
                <Wallet size={19} color={tokens.colors.successText} aria-hidden="true" />
                <span>Centre financials</span>
              </h2>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
                  gap: tokens.spacing[3],
                  marginBottom: tokens.spacing[6],
                }}
              >
                {[
                  { label: 'Total bookings', val: String(financials?.totalBookings ?? 0), bg: tokens.colors.primaryLight, col: tokens.colors.primary },
                  { label: 'Total revenue', val: `₹${Math.round(financials?.totalRevenue ?? 0)}`, bg: tokens.colors.surfaceSubtle, col: tokens.colors.text },
                  { label: 'Platform charges', val: `₹${Math.round(financials?.totalPlatformCommission ?? 0)}`, bg: tokens.colors.dangerBg, col: tokens.colors.dangerText },
                  { label: 'Net earnings', val: `₹${Math.round(financials?.netEarnings ?? 0)}`, bg: tokens.colors.successBg, col: tokens.colors.successText },
                  { label: 'Pending payments', val: `₹${Math.round(financials?.pendingPayments ?? 0)}`, bg: tokens.colors.warningBg, col: tokens.colors.warningText },
                  { label: 'Weekly earnings (7d)', val: `₹${Math.round(financials?.weeklyEarnings ?? 0)}`, bg: tokens.colors.infoBg, col: tokens.colors.infoText },
                  { label: 'Monthly earnings (30d)', val: `₹${Math.round(financials?.monthlyEarnings ?? 0)}`, bg: tokens.colors.successBg, col: tokens.colors.successText },
                ].map((stat) => (
                  <Card key={stat.label} padding="md" style={{ backgroundColor: stat.bg }}>
                    <div className="vit-eyebrow">{stat.label}</div>
                    <div style={{ fontSize: tokens.fontSize.lg, fontWeight: 700, color: stat.col, marginTop: tokens.spacing[1] }}>
                      {stat.val}
                    </div>
                  </Card>
                ))}
              </div>

              <h3 className="vit-h2" style={{ fontSize: tokens.fontSize.base, marginBottom: tokens.spacing[3] }}>
                Completed and pending transactions
              </h3>
              <Table
                columns={finColumns}
                data={financials?.transactions || []}
                rowKey={(tx) => tx.bookingId}
                caption="Centre diagnostic transactions"
                emptyState={
                  <EmptyState
                    variant="empty"
                    title="No diagnostic transactions recorded yet"
                    description="Completed and pending lab test orders will list here."
                  />
                }
              />
            </Card>
          )}

          {/* SECTION F: REGISTRATION PROGRESS */}
          {activeTab === 'registration' && (
            <Card padding="lg" data-testid="lab-section-registration">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: tokens.spacing[3], marginBottom: tokens.spacing[4] }}>
                <div>
                  <h2 className="vit-h2">Registration completion and resume</h2>
                  <p className="vit-subtitle" style={{ marginTop: '2px' }}>
                    Saved personal details, photographs, and documents are preserved automatically.
                  </p>
                </div>
                <Badge variant={regProgress?.isComplete ? 'success' : 'warning'}>
                  {regProgress?.progressPercentage ?? 100}% complete
                </Badge>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[3] }}>
                {(regProgress?.steps || []).map((st: any) => (
                  <Card
                    key={st.key}
                    padding="md"
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      backgroundColor: st.completed ? tokens.colors.successBg : tokens.colors.warningBg,
                      borderColor: st.completed ? tokens.colors.successBorder : tokens.colors.warningBorder,
                      gap: tokens.spacing[3],
                      flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2] }}>
                      {st.completed ? (
                        <CheckCircle2 size={18} color={tokens.colors.successText} aria-hidden="true" />
                      ) : (
                        <AlertTriangle size={18} color={tokens.colors.warningText} aria-hidden="true" />
                      )}
                      <div>
                        <div style={{ fontWeight: 700, color: tokens.colors.text, fontSize: tokens.fontSize.sm }}>
                          Step {st.stepNumber}: {st.label}
                        </div>
                        <div
                          style={{
                            fontSize: tokens.fontSize.xs,
                            color: st.completed ? tokens.colors.successText : tokens.colors.warningText,
                            fontWeight: 600,
                          }}
                        >
                          {st.completed ? 'Completed' : 'Pending — Resume directly'}
                        </div>
                      </div>
                    </div>
                    {!st.completed && st.key !== 'verification' && (
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={() =>
                          switchTab(
                            st.key === 'personal' ? 'personal' : st.key === 'business' ? 'business' : 'documents'
                          )
                        }
                      >
                        Continue registration
                      </Button>
                    )}
                  </Card>
                ))}
              </div>
            </Card>
          )}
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

      {/* Upload Document Modal */}
      <Modal
        open={Boolean(uploadTarget)}
        onClose={() => !uploadingDoc && setUploadTarget(null)}
        title={uploadTarget ? `Upload ${uploadTarget.label}` : 'Upload document'}
        description="PDF, JPG, PNG, or WEBP under 10 MB"
        size="sm"
      >
        <form onSubmit={handleDocumentUploadSubmit} style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}>
          <div className="ui-field">
            <label htmlFor="lab-doc-upload-file" className="ui-label">
              Select document file
              <span className="ui-label__req" aria-hidden="true"> *</span>
            </label>
            <input
              id="lab-doc-upload-file"
              type="file"
              accept=".pdf,image/jpeg,image/jpg,image/png,image/webp"
              onChange={(e) => {
                setUploadFile(e.target.files?.[0] || null);
                if (uploadError) setUploadError('');
              }}
            />
            {uploadError && (
              <div role="alert" className="ui-field-error">
                {uploadError}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: tokens.spacing[2] }}>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setUploadTarget(null)}
              disabled={uploadingDoc}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={!uploadFile}
              loading={uploadingDoc}
              loadingText="Uploading..."
            >
              Submit document
            </Button>
          </div>
        </form>
      </Modal>

      {/* Add Phlebotomist Modal */}
      <Modal
        open={showAddStaff}
        onClose={() => !savingStaff && setShowAddStaff(false)}
        title="Add phlebotomist or lab staff"
        description="Upload individual photo and credentials for administrative verification"
        size="md"
      >
        <form
          ref={staffFormRef}
          noValidate
          onSubmit={handleAddPhlebotomist}
          style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}
        >
          <div className="ui-field">
            <label htmlFor="staff-photo-input" className="ui-label">
              Individual real photograph
              <span className="ui-label__req" aria-hidden="true"> *</span>
            </label>
            <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[3], flexWrap: 'wrap' }}>
              {staffPhotoPreview && (
                <img
                  src={getProviderPhotoUrl(staffPhotoPreview)!}
                  alt="Preview"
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
                id="staff-photo-input"
                type="file"
                accept="image/jpeg,image/jpg,image/png,image/webp"
                onChange={(e) => e.target.files?.[0] && handleStaffAssetUpload(e.target.files[0], 'TEAM_PHOTO')}
              />
              {uploadingStaffAsset === 'TEAM_PHOTO' && (
                <span style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.primary }}>Uploading...</span>
              )}
            </div>
            {staffErrors.staffPhoto && (
              <div role="alert" className="ui-field-error">
                {staffErrors.staffPhoto}
              </div>
            )}
          </div>

          <div className="vit-grid vit-grid--2">
            <Input
              id="staff-name"
              label="Full name"
              required
              value={staffName}
              onChange={(e) => {
                setStaffName(e.target.value);
                if (staffErrors.staffName) setStaffErrors((p) => ({ ...p, staffName: '' }));
              }}
              error={staffErrors.staffName}
            />
            <Input
              id="staff-phone"
              label="Mobile number"
              type="tel"
              inputMode="numeric"
              required
              value={staffPhone}
              onChange={(e) => {
                setStaffPhone(e.target.value);
                if (staffErrors.staffPhone) setStaffErrors((p) => ({ ...p, staffPhone: '' }));
              }}
              error={staffErrors.staffPhone}
            />
          </div>

          <div className="vit-grid vit-grid--2">
            <Select
              label="Gender"
              value={staffGender}
              onChange={(e: any) => setStaffGender(e.target.value)}
              options={[
                { value: 'MALE', label: 'Male' },
                { value: 'FEMALE', label: 'Female' },
                { value: 'OTHER', label: 'Other' },
              ]}
            />
            <Input
              label="Experience (years)"
              type="number"
              inputMode="numeric"
              min={0}
              value={staffExp}
              onChange={(e) => setStaffExp(e.target.value)}
            />
          </div>

          <div className="vit-grid vit-grid--2">
            <Input
              id="staff-qual"
              label="Qualification"
              required
              value={staffQual}
              onChange={(e) => {
                setStaffQual(e.target.value);
                if (staffErrors.staffQual) setStaffErrors((p) => ({ ...p, staffQual: '' }));
              }}
              error={staffErrors.staffQual}
            />
            <Input
              label="Specialization"
              value={staffSpec}
              onChange={(e) => setStaffSpec(e.target.value)}
            />
          </div>

          <div className="vit-grid vit-grid--2">
            <Input
              id="staff-email"
              label="Email (optional)"
              type="email"
              value={staffEmail}
              onChange={(e) => {
                setStaffEmail(e.target.value);
                if (staffErrors.staffEmail) setStaffErrors((p) => ({ ...p, staffEmail: '' }));
              }}
              placeholder="rahul@gmail.com"
              error={staffErrors.staffEmail}
            />
            <Input
              label="Date of birth"
              type="date"
              value={staffDob}
              onChange={(e) => setStaffDob(e.target.value)}
            />
          </div>

          <div className="vit-grid vit-grid--2">
            <Select
              label="Professional category"
              value={staffCategory}
              onChange={(e) => setStaffCategory(e.target.value)}
              options={[
                { value: 'Phlebotomist', label: 'Phlebotomist' },
                { value: 'Lab Technician', label: 'Lab Technician' },
                { value: 'Sample Collector', label: 'Sample Collector' },
              ]}
            />
            <Input
              label="Previous work experience (optional)"
              value={staffPrevExp}
              onChange={(e) => setStaffPrevExp(e.target.value)}
              placeholder="e.g. 2 yrs at Apollo Diagnostics"
            />
          </div>

          <div className="ui-field">
            <label htmlFor="staff-dmlt-cert" className="ui-label">
              DMLT certificate (PDF/Image)
            </label>
            <input
              id="staff-dmlt-cert"
              type="file"
              accept=".pdf,image/jpeg,image/jpg,image/png,image/webp"
              onChange={(e) => e.target.files?.[0] && handleStaffAssetUpload(e.target.files[0], 'DMLT_CERT')}
            />
            {staffDmltDocId && (
              <span style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.successText, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '4px', marginTop: '4px' }}>
                <CheckCircle2 size={13} aria-hidden="true" /> DMLT certificate attached
              </span>
            )}
          </div>

          <div className="ui-field">
            <label htmlFor="staff-qual-cert" className="ui-label">
              Qualification certificate (PDF/Image)
            </label>
            <input
              id="staff-qual-cert"
              type="file"
              accept=".pdf,image/jpeg,image/jpg,image/png,image/webp"
              onChange={(e) => e.target.files?.[0] && handleStaffAssetUpload(e.target.files[0], 'TEAM_QUALIFICATION')}
            />
            {staffQualDocId && (
              <span style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.successText, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '4px', marginTop: '4px' }}>
                <CheckCircle2 size={13} aria-hidden="true" /> Certificate attached
              </span>
            )}
          </div>

          <div className="ui-field">
            <label htmlFor="staff-id-proof" className="ui-label">
              Identity proof (Aadhaar/PAN)
            </label>
            <input
              id="staff-id-proof"
              type="file"
              accept=".pdf,image/jpeg,image/jpg,image/png,image/webp"
              onChange={(e) => e.target.files?.[0] && handleStaffAssetUpload(e.target.files[0], 'TEAM_ID_PROOF')}
            />
            {staffIdDocId && (
              <span style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.successText, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '4px', marginTop: '4px' }}>
                <CheckCircle2 size={13} aria-hidden="true" /> ID proof attached
              </span>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: tokens.spacing[2] }}>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setShowAddStaff(false)}
              disabled={savingStaff}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              loading={savingStaff}
              loadingText="Submitting..."
            >
              Add and submit for verification
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default LabOwnerProfilePage;
