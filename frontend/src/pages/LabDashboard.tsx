import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle,
  Clock,
  Eye,
  FileText,
  FlaskConical,
  Home,
  MapPin,
  Phone,
  Search,
  Upload,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import api from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import { getProviderPhotoUrl } from '../utils/photoUtils';
import { tokens } from '../theme/tokens';
import { formatReportFileSize, isBookingEligibleForReport, validateReportFile } from '../utils/reportHelpers';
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

export const LabDashboard: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();

  const assignFormRef = useRef<HTMLFormElement>(null);
  const addEmpFormRef = useRef<HTMLFormElement>(null);
  const reportFormRef = useRef<HTMLFormElement>(null);
  const profileFormRef = useRef<HTMLFormElement>(null);

  const sectionParam = (searchParams.get('section') || '').toLowerCase();

  const resolveTabFromSection = (
    sec: string
  ): 'ORDERS' | 'EMPLOYEES' | 'CATALOGUE' | 'FINANCIALS' | 'PROFILE' => {
    if (sec === 'fleet' || sec === 'employees') return 'EMPLOYEES';
    if (sec === 'financials') return 'FINANCIALS';
    if (sec === 'profile' || sec === 'address') return 'PROFILE';
    if (sec === 'catalogue') return 'CATALOGUE';
    return 'ORDERS';
  };

  const [activeTab, setActiveTab] = useState<
    'ORDERS' | 'EMPLOYEES' | 'CATALOGUE' | 'FINANCIALS' | 'PROFILE'
  >(() => resolveTabFromSection(sectionParam));
  const isProfileMenuSection = ['fleet', 'employees', 'financials', 'profile', 'address'].includes(
    sectionParam
  );

  useEffect(() => {
    setActiveTab(resolveTabFromSection(sectionParam));
  }, [sectionParam]);

  const [bookings, setBookings] = useState<any[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [ordersError, setOrdersError] = useState<string | null>(null);

  const [employees, setEmployees] = useState<any[]>([]);
  const [loadingEmployees, setLoadingEmployees] = useState(false);
  const [showAddEmployeeModal, setShowAddEmployeeModal] = useState(false);
  const [empName, setEmpName] = useState('');
  const [empPhone, setEmpPhone] = useState('');
  const [empEmail, setEmpEmail] = useState('');
  const [empPhoto, setEmpPhoto] = useState('');
  const [savingEmp, setSavingEmp] = useState(false);
  const [empErrors, setEmpErrors] = useState<Record<string, string>>({});
  const [failedEmpPhotos, setFailedEmpPhotos] = useState<Record<string, boolean>>({});

  const [tests, setTests] = useState<any[]>([]);
  const [loadingTests, setLoadingTests] = useState(false);
  const [testSearch, setTestSearch] = useState('');
  const [editingTestId, setEditingTestId] = useState<string | null>(null);
  const [customPriceVal, setCustomPriceVal] = useState<number>(0);

  const [financials, setFinancials] = useState<any>(null);

  const [profile, setProfile] = useState<any>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileErrors, setProfileErrors] = useState<Record<string, string>>({});

  const [assigningBookingId, setAssigningBookingId] = useState<string | null>(null);
  const [selectedEmpId, setSelectedEmpId] = useState('');
  const [assignError, setAssignError] = useState('');
  const [assigningEmp, setAssigningEmp] = useState(false);

  const [uploadReportBookingId, setUploadReportBookingId] = useState<string | null>(null);
  const [uploadReportCustomerId, setUploadReportCustomerId] = useState<string>('');
  const [uploadReportLabId, setUploadReportLabId] = useState<string>('');
  const [reportTitle, setReportTitle] = useState('Blood Test Pathology Report');
  const [reportFile, setReportFile] = useState<File | null>(null);
  const [reportPreviewUrl, setReportPreviewUrl] = useState<string | null>(null);
  const [reportNotes, setReportNotes] = useState('');
  const [uploadingReport, setUploadingReport] = useState(false);
  const [reportErrors, setReportErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!reportFile) {
      setReportPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(reportFile);
    setReportPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [reportFile]);

  const fetchBookings = useCallback(async () => {
    setLoadingOrders(true);
    setOrdersError(null);
    try {
      const res = await api.get('/owner/bookings');
      if (res.data?.success) {
        setBookings(res.data.bookings || []);
      }
    } catch (err: any) {
      setOrdersError(err?.response?.data?.message || 'Unable to load diagnostic orders.');
    } finally {
      setLoadingOrders(false);
    }
  }, []);

  const fetchEmployees = useCallback(async () => {
    setLoadingEmployees(true);
    try {
      const res = await api.get('/owner/employees');
      if (res.data?.success) {
        setEmployees(res.data.employees || []);
      }
    } catch (err) {
      console.error('Failed to load employees', err);
    } finally {
      setLoadingEmployees(false);
    }
  }, []);

  const fetchTests = useCallback(async () => {
    setLoadingTests(true);
    try {
      const res = await api.get('/owner/tests');
      if (res.data?.success) {
        setTests(res.data.tests || []);
      }
    } catch (err) {
      console.error('Failed to load tests', err);
    } finally {
      setLoadingTests(false);
    }
  }, []);

  const fetchFinancials = useCallback(async () => {
    try {
      const res = await api.get('/owner/financials');
      if (res.data?.success) {
        setFinancials(res.data);
      }
    } catch (err) {
      console.error('Failed to load financials', err);
    }
  }, []);

  const fetchProfile = useCallback(async () => {
    try {
      const res = await api.get('/owner/profile');
      if (res.data?.success) {
        setProfile(res.data.lab);
      }
    } catch (err) {
      console.error('Failed to load profile', err);
    }
  }, []);

  useEffect(() => {
    fetchBookings();
    fetchEmployees();
    fetchFinancials();
    fetchProfile();
  }, [fetchBookings, fetchEmployees, fetchFinancials, fetchProfile]);

  useEffect(() => {
    if (activeTab === 'ORDERS') fetchBookings();
    if (activeTab === 'EMPLOYEES') fetchEmployees();
    if (activeTab === 'CATALOGUE') fetchTests();
    if (activeTab === 'FINANCIALS') fetchFinancials();
    if (activeTab === 'PROFILE') fetchProfile();
  }, [activeTab, fetchBookings, fetchEmployees, fetchTests, fetchFinancials, fetchProfile]);

  const handleAssignEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assigningBookingId) return;
    if (!selectedEmpId.trim()) {
      setAssignError('Select a verified phlebotomist before assigning.');
      focusFirstInvalidField(assignFormRef.current, ['assign-phleb-select']);
      return;
    }

    setAssignError('');
    setAssigningEmp(true);
    try {
      const res = await api.post(`/owner/bookings/${assigningBookingId}/assign`, {
        employeeId: selectedEmpId,
      });
      if (res.data?.success) {
        toast.success('Phlebotomist assigned.');
        setAssigningBookingId(null);
        fetchBookings();
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to assign employee.');
    } finally {
      setAssigningEmp(false);
    }
  };

  const handleAddEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    const cleanPhone = empPhone.replace(/\D/g, '').slice(-10);
    if (!empName.trim()) errs.empName = 'Phlebotomist full name is required.';
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      errs.empPhone = 'Enter a valid 10-digit Indian phone number.';
    }
    if (empEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(empEmail.trim())) {
      errs.empEmail = 'Enter a valid email address.';
    }
    if (!empPhoto.trim()) errs.empPhoto = 'Phlebotomist photograph URL is required.';
    if (Object.keys(errs).length > 0) {
      setEmpErrors(errs);
      focusFirstInvalidField(addEmpFormRef.current, [
        'lab-emp-name',
        'lab-emp-phone',
        'lab-emp-email',
        'lab-emp-photo',
      ]);
      return;
    }

    setEmpErrors({});
    setSavingEmp(true);
    try {
      const res = await api.post('/owner/employees', {
        fullName: empName.trim(),
        phone: empPhone.trim(),
        email: empEmail.trim() || undefined,
        photo: empPhoto.trim(),
      });

      if (res.data?.success) {
        toast.success(
          `Phlebotomist added (Employee ID: ${res.data.employee.employeeId}).`
        );
        setShowAddEmployeeModal(false);
        setEmpName('');
        setEmpPhone('');
        setEmpEmail('');
        setEmpPhoto('');
        fetchEmployees();
      }
    } catch (err: any) {
      toast.error(
        err?.response?.data?.message ||
          'Failed to add employee. Maximum 10 active employees per diagnostic centre.'
      );
    } finally {
      setSavingEmp(false);
    }
  };

  const handleToggleEmployeeStatus = async (employeeId: string, currentActive: boolean) => {
    try {
      const res = await api.patch(`/owner/employees/${employeeId}`, {
        isActive: !currentActive,
      });
      if (res.data?.success) {
        toast.success(currentActive ? 'Phlebotomist deactivated.' : 'Phlebotomist activated.');
        fetchEmployees();
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to update employee status.');
    }
  };

  const handleSaveCustomPrice = async (serviceId: string) => {
    try {
      const res = await api.post(`/owner/tests/${serviceId}/pricing`, {
        customPrice: customPriceVal > 0 ? customPriceVal : undefined,
      });
      if (res.data?.success) {
        setEditingTestId(null);
        toast.success('Test price updated.');
        fetchTests();
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to update test price.');
    }
  };

  const handleUploadReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadReportBookingId) return;
    const errs: Record<string, string> = {};
    if (!reportTitle.trim()) errs.reportTitle = 'Test or report title is required.';
    const fileErr = validateReportFile(reportFile);
    if (fileErr) errs.reportFile = fileErr;
    if (Object.keys(errs).length > 0) {
      setReportErrors(errs);
      focusFirstInvalidField(reportFormRef.current, ['report-title-input', 'report-file-input']);
      return;
    }
    if (!reportFile) return;

    setReportErrors({});
    setUploadingReport(true);
    try {
      const formData = new FormData();
      formData.append('report', reportFile);
      formData.append('bookingId', uploadReportBookingId);
      if (uploadReportCustomerId) formData.append('customerId', uploadReportCustomerId);
      if (uploadReportLabId) formData.append('labId', uploadReportLabId);
      formData.append('testName', reportTitle.trim());
      formData.append('reportTitle', reportTitle.trim());
      if (reportNotes.trim()) formData.append('description', reportNotes.trim());

      const res = await api.post('/reports/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      if (res.data?.success) {
        toast.success('Digital report uploaded and shared with the patient.');
        setUploadReportBookingId(null);
        setUploadReportCustomerId('');
        setUploadReportLabId('');
        setReportFile(null);
        setReportNotes('');
        fetchBookings();
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to upload report.');
    } finally {
      setUploadingReport(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!String(profile?.labName || '').trim()) errs.labName = 'Diagnostic centre name is required.';
    if (!String(profile?.addressLine1 || '').trim()) errs.addressLine1 = 'Street address is required.';
    if (!String(profile?.city || '').trim()) errs.city = 'City is required.';
    if (!String(profile?.pincode || '').trim()) errs.pincode = 'Pincode is required.';
    if (Object.keys(errs).length > 0) {
      setProfileErrors(errs);
      focusFirstInvalidField(profileFormRef.current, [
        'lab-prof-name',
        'lab-prof-addr',
        'lab-prof-city',
        'lab-prof-pin',
      ]);
      return;
    }

    setProfileErrors({});
    setSavingProfile(true);
    try {
      const res = await api.put('/owner/profile', profile);
      if (res.data?.success) {
        toast.success('Diagnostic centre profile and address updated.');
        setProfile(res.data.lab);
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to update profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const activeEmployeesCount = employees.filter((e) => e.isActive).length;

  const todayIST = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const todaysSamples = bookings.filter((b) => {
    const bd =
      typeof b.bookingDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.bookingDate)
        ? b.bookingDate
        : b.bookingDate
        ? new Date(b.bookingDate).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
        : '';
    return bd === todayIST && b.status !== 'CANCELLED' && b.status !== 'REJECTED';
  });
  const pendingSamples = bookings.filter((b) =>
    ['REQUESTED', 'SEARCHING', 'PENDING', 'ASSIGNED', 'ACCEPTED', 'ON_THE_WAY'].includes(b.status)
  );
  const completedSamples = bookings.filter((b) =>
    ['SAMPLE_COLLECTED', 'REPORTS_PENDING', 'COMPLETED', 'PAID'].includes(b.status)
  );
  const todaysCentreEarnings = todaysSamples
    .filter((b) => ['COMPLETED', 'PAID'].includes(b.status))
    .reduce(
      (sum, b) => sum + (b.pricing?.providerAmount || Math.round((b.pricing?.totalAmount || 0) * 0.8)),
      0
    );

  return (
    <div className="vit-page" style={{ maxWidth: '1120px' }}>
      {isProfileMenuSection && (
        <div style={{ marginBottom: tokens.spacing[4] }}>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              setSearchParams({});
              navigate('/lab/menu');
            }}
            leftIcon={<ArrowLeft size={15} aria-hidden="true" />}
          >
            Back to lab owner menu
          </Button>
        </div>
      )}

      {/* Header */}
      <div
        className="vit-page-header"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: tokens.spacing[4],
        }}
      >
        <div>
          <div className="vit-eyebrow" style={{ color: tokens.colors.primary }}>
            {isProfileMenuSection
              ? 'Lab owner profile and management'
              : 'Blood sample collection • Diagnostic centre'}
          </div>
          <h1 className="vit-h1">{profile?.labName || 'Diagnostic Centre Dashboard'}</h1>
          <p className="vit-subtitle">
            {isProfileMenuSection
              ? 'Manage phlebotomist fleet, centre financials, and registered business address'
              : 'Track daily blood sample collections, assign phlebotomists, and upload certified lab reports'}
          </p>
        </div>

        <Button
          type="button"
          variant="secondary"
          size="md"
          onClick={() => navigate('/lab/menu')}
          leftIcon={<Users size={16} aria-hidden="true" />}
        >
          Lab menu ({activeEmployeesCount}/10 fleet)
        </Button>
      </div>

      {/* Summary KPI Cards + Operational Tabs (Home Only) */}
      {!isProfileMenuSection && (
        <>
          <section data-testid="lab-blood-sample-summary" style={{ marginBottom: tokens.spacing[6] }}>
            <div className="provider-kpi-grid-4">
              <button
                type="button"
                className="provider-kpi-card"
                onClick={() => setActiveTab('ORDERS')}
                style={{ backgroundColor: tokens.colors.surface, border: `1.5px solid ${tokens.colors.primaryBorder}` }}
              >
                <div
                  style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: tokens.radius.md,
                    backgroundColor: tokens.colors.primaryLight,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <FlaskConical size={19} color={tokens.colors.primary} aria-hidden="true" />
                </div>
                <div>
                  <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, color: tokens.colors.primary, lineHeight: 1.1 }}>
                    {todaysSamples.length}
                  </div>
                  <div style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, color: tokens.colors.text, marginTop: '3px' }}>
                    Today&apos;s Sample Collection
                  </div>
                </div>
                <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
                  Blood samples scheduled today
                </div>
              </button>

              <button
                type="button"
                className="provider-kpi-card"
                onClick={() => setActiveTab('ORDERS')}
                style={{ backgroundColor: tokens.colors.surface, border: `1.5px solid ${tokens.colors.warningBorder}` }}
              >
                <div
                  style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: tokens.radius.md,
                    backgroundColor: tokens.colors.warningBg,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Clock size={19} color={tokens.colors.warningText} aria-hidden="true" />
                </div>
                <div>
                  <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, color: tokens.colors.warningText, lineHeight: 1.1 }}>
                    {pendingSamples.length}
                  </div>
                  <div style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, color: tokens.colors.text, marginTop: '3px' }}>
                    Pending Sample Collection
                  </div>
                </div>
                <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
                  Awaiting assignment or pickup
                </div>
              </button>

              <button
                type="button"
                className="provider-kpi-card"
                onClick={() => setActiveTab('ORDERS')}
                style={{ backgroundColor: tokens.colors.surface, border: `1.5px solid ${tokens.colors.successBorder}` }}
              >
                <div
                  style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: tokens.radius.md,
                    backgroundColor: tokens.colors.successBg,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <CheckCircle size={19} color={tokens.colors.successText} aria-hidden="true" />
                </div>
                <div>
                  <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, color: tokens.colors.successText, lineHeight: 1.1 }}>
                    {completedSamples.length}
                  </div>
                  <div style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, color: tokens.colors.text, marginTop: '3px' }}>
                    Completed Sample Collection
                  </div>
                </div>
                <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
                  Collected and processed samples
                </div>
              </button>

              <button
                type="button"
                className="provider-kpi-card"
                onClick={() => navigate('/lab/dashboard?section=financials')}
                style={{ backgroundColor: tokens.colors.surface, border: `1.5px solid ${tokens.colors.successBorder}` }}
              >
                <div
                  style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: tokens.radius.md,
                    backgroundColor: tokens.colors.successBg,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Wallet size={19} color={tokens.colors.successText} aria-hidden="true" />
                </div>
                <div>
                  <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, color: tokens.colors.successText, lineHeight: 1.1 }}>
                    ₹{Math.round(todaysCentreEarnings)}
                  </div>
                  <div style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, color: tokens.colors.text, marginTop: '3px' }}>
                    Total Earnings Today
                  </div>
                </div>
                <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
                  View centre financials
                </div>
              </button>
            </div>
          </section>

          <div
            role="tablist"
            aria-label="Diagnostic centre sections"
            className="vit-pill-row"
            style={{
              borderBottom: `1px solid ${tokens.colors.border}`,
              marginBottom: tokens.spacing[6],
              paddingBottom: tokens.spacing[3],
            }}
          >
            <Button
              type="button"
              role="tab"
              aria-selected={activeTab === 'ORDERS'}
              variant={activeTab === 'ORDERS' ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => setActiveTab('ORDERS')}
              leftIcon={<Calendar size={15} aria-hidden="true" />}
            >
              Blood sample collection orders ({bookings.length})
            </Button>
            <Button
              type="button"
              role="tab"
              aria-selected={activeTab === 'CATALOGUE'}
              variant={activeTab === 'CATALOGUE' ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => setActiveTab('CATALOGUE')}
              leftIcon={<FlaskConical size={15} aria-hidden="true" />}
            >
              Test catalogue and pricing
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => navigate('/lab/reports')}
              leftIcon={<FileText size={15} aria-hidden="true" />}
            >
              Laboratory Reports
            </Button>
          </div>
        </>
      )}

      {/* TAB 1: ORDERS */}
      {activeTab === 'ORDERS' && (
        <div>
          {loadingOrders ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[3] }}>
              <SkeletonCard lines={3} />
              <SkeletonCard lines={3} />
            </div>
          ) : ordersError ? (
            <EmptyState
              variant="error"
              title="Could not load sample orders"
              description={ordersError}
              actionLabel="Try again"
              onAction={fetchBookings}
            />
          ) : bookings.length === 0 ? (
            <EmptyState
              variant="empty"
              icon={<FlaskConical size={28} aria-hidden="true" />}
              title="No diagnostic test bookings found"
              description="Home blood collection and lab walk-in orders appear here."
            />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}>
              {bookings.map((b) => {
                const isHomeVisit = b.serviceMode === 'HOME_VISIT';
                const hasAssigned = Boolean(b.assignedStaff);

                return (
                  <Card key={b._id} padding="lg">
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        flexWrap: 'wrap',
                        gap: tokens.spacing[3],
                        marginBottom: tokens.spacing[3],
                      }}
                    >
                      <div style={{ flex: 1, minWidth: '240px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
                          <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.textMuted }}>
                            #{b.bookingNumber}
                          </span>
                          {b.customerCarePulseId && (
                            <Badge variant="info">{b.customerCarePulseId}</Badge>
                          )}
                          <StatusBadge status={b.status} />
                          <Badge
                            variant={isHomeVisit ? 'info' : 'neutral'}
                            hideIcon
                            icon={
                              isHomeVisit ? (
                                <Home size={12} aria-hidden="true" />
                              ) : (
                                <Building2 size={12} aria-hidden="true" />
                              )
                            }
                          >
                            {isHomeVisit ? 'Home sample collection' : 'Diagnostic walk-in'}
                          </Badge>
                        </div>

                        <h2 className="vit-h2" style={{ margin: `${tokens.spacing[2]} 0 ${tokens.spacing[1]}` }}>
                          Patient: {b.customerDetails?.name || 'Customer'} ({b.customerDetails?.phone})
                        </h2>

                        {isHomeVisit && (
                          <p
                            style={{
                              color: tokens.colors.textMuted,
                              fontSize: tokens.fontSize.sm,
                              margin: 0,
                              display: 'flex',
                              alignItems: 'center',
                              gap: tokens.spacing[1],
                            }}
                          >
                            <MapPin size={14} color={tokens.colors.primary} aria-hidden="true" />
                            <span>
                              {b.serviceAddress?.addressLine1}, {b.serviceAddress?.city} ({b.serviceAddress?.pincode})
                            </span>
                          </p>
                        )}
                      </div>

                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, color: tokens.colors.primary }}>
                          ₹{b.pricing?.totalAmount}
                        </div>
                        <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.successText, fontWeight: 600 }}>
                          Centre earning: ₹{b.pricing?.providerAmount || Math.round((b.pricing?.totalAmount || 0) * 0.8)}
                        </div>
                      </div>
                    </div>

                    {b.items && b.items.length > 0 && (
                      <div
                        style={{
                          backgroundColor: tokens.colors.surfaceSubtle,
                          padding: tokens.spacing[3],
                          borderRadius: tokens.radius.md,
                          marginBottom: tokens.spacing[4],
                          border: `1px solid ${tokens.colors.border}`,
                        }}
                      >
                        <div className="vit-eyebrow" style={{ marginBottom: tokens.spacing[2] }}>
                          Ordered blood tests ({b.items.length})
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: tokens.spacing[2] }}>
                          {b.items.map((it: any, idx: number) => (
                            <span
                              key={idx}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: tokens.spacing[1],
                                fontSize: tokens.fontSize.xs,
                                backgroundColor: tokens.colors.surface,
                                border: `1px solid ${tokens.colors.border}`,
                                padding: `${tokens.spacing[1]} ${tokens.spacing[2]}`,
                                borderRadius: tokens.radius.xs,
                                fontWeight: 600,
                              }}
                            >
                              <FlaskConical size={12} color={tokens.colors.primary} aria-hidden="true" />
                              <span>{it.serviceName} (₹{it.finalPrice})</span>
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: tokens.spacing[3],
                        borderTop: `1px solid ${tokens.colors.border}`,
                        paddingTop: tokens.spacing[3],
                      }}
                    >
                      <div style={{ fontSize: tokens.fontSize.sm }}>
                        {hasAssigned ? (
                          <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
                            <span style={{ fontWeight: 700, color: tokens.colors.text }}>
                              Assigned staff: {b.assignedStaff.name} ({b.assignedStaff.employeeId})
                            </span>
                            <span style={{ color: tokens.colors.successText, fontSize: tokens.fontSize.xs, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                              <Phone size={12} aria-hidden="true" /> {b.assignedStaff.phone}
                            </span>
                          </div>
                        ) : (
                          <span style={{ color: tokens.colors.warningText, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: tokens.spacing[1] }}>
                            <AlertTriangle size={14} aria-hidden="true" /> No phlebotomist assigned yet
                          </span>
                        )}
                      </div>

                      <div style={{ display: 'flex', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            const verifiedEligible = employees.filter(
                              (e) => e.isActive && !e.isSuspended && e.verificationStatus === 'VERIFIED'
                            );
                            setAssignError('');
                            setAssigningBookingId(b._id);
                            setSelectedEmpId(verifiedEligible.length > 0 ? verifiedEligible[0]._id : '');
                          }}
                        >
                          {hasAssigned ? 'Reassign employee' : 'Assign employee'}
                        </Button>

                        {isBookingEligibleForReport(b.status) && (
                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            onClick={() => {
                              setReportErrors({});
                              setUploadReportBookingId(b._id);
                              setUploadReportCustomerId(String(b.customerId?._id || b.customerId || ''));
                              setUploadReportLabId(String(b.labId || profile?._id || profile?.id || ''));
                              setReportFile(null);
                              setReportNotes('');
                              setReportTitle(
                                b.items?.[0]?.serviceName ? `${b.items[0].serviceName} Report` : 'Pathology Report'
                              );
                            }}
                            leftIcon={<Upload size={14} aria-hidden="true" />}
                          >
                            Upload report
                          </Button>
                        )}
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: EMPLOYEES */}
      {activeTab === 'EMPLOYEES' && (
        <div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: tokens.spacing[4],
              flexWrap: 'wrap',
              gap: tokens.spacing[3],
            }}
          >
            <div>
              <h2 className="vit-h2">
                Diagnostic phlebotomist fleet ({activeEmployeesCount}/10 active)
              </h2>
              <p className="vit-subtitle" style={{ marginTop: '2px' }}>
                Register up to 10 active field sample collectors with required photographs.
              </p>
            </div>

            <Button
              type="button"
              variant="primary"
              size="md"
              disabled={activeEmployeesCount >= 10}
              onClick={() => {
                setEmpErrors({});
                setShowAddEmployeeModal(true);
              }}
              leftIcon={<UserPlus size={16} aria-hidden="true" />}
            >
              Add new phlebotomist
            </Button>
          </div>

          {activeEmployeesCount >= 10 && (
            <Card
              padding="md"
              style={{
                backgroundColor: tokens.colors.warningBg,
                borderColor: tokens.colors.warningBorder,
                color: tokens.colors.warningText,
                marginBottom: tokens.spacing[4],
                fontSize: tokens.fontSize.sm,
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                gap: tokens.spacing[2],
              }}
            >
              <AlertTriangle size={18} aria-hidden="true" />
              <span>
                Maximum fleet limit reached (10/10 active phlebotomists). Deactivate an existing employee to add another.
              </span>
            </Card>
          )}

          {loadingEmployees ? (
            <div className="vit-grid vit-grid--2">
              <SkeletonCard lines={2} />
              <SkeletonCard lines={2} />
            </div>
          ) : employees.length === 0 ? (
            <EmptyState
              variant="empty"
              icon={<Users size={28} aria-hidden="true" />}
              title="No phlebotomists added yet"
              description="Register field sample collectors to assign doorstep diagnostic collections."
              actionLabel="Add new phlebotomist"
              onAction={() => setShowAddEmployeeModal(true)}
            />
          ) : (
            <div className="vit-grid vit-grid--2">
              {employees.map((emp) => (
                <Card key={emp._id} padding="md">
                  <div style={{ display: 'flex', gap: tokens.spacing[3], alignItems: 'center', marginBottom: tokens.spacing[3] }}>
                    {getProviderPhotoUrl(emp.photo) && !failedEmpPhotos[emp._id] ? (
                      <img
                        src={getProviderPhotoUrl(emp.photo)!}
                        alt={emp.fullName}
                        onError={() => setFailedEmpPhotos((p) => ({ ...p, [emp._id]: true }))}
                        style={{
                          width: '56px',
                          height: '56px',
                          borderRadius: tokens.radius.full,
                          objectFit: 'cover',
                          border: `2px solid ${tokens.colors.primary}`,
                          flexShrink: 0,
                        }}
                      />
                    ) : (
                      <div
                        style={{
                          width: '56px',
                          height: '56px',
                          borderRadius: tokens.radius.full,
                          backgroundColor: tokens.colors.surfaceSubtle,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        <Users size={24} color={tokens.colors.textSubtle} aria-hidden="true" />
                      </div>
                    )}

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <h3 style={{ fontSize: tokens.fontSize.base, fontWeight: 700, margin: 0, color: tokens.colors.text }}>
                        {emp.fullName}
                      </h3>
                      <div style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.primary }}>
                        ID: {emp.employeeId}
                      </div>
                      <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <Phone size={12} aria-hidden="true" /> {emp.phone}
                      </div>
                    </div>

                    <Badge variant={emp.isActive ? 'success' : 'danger'}>
                      {emp.isActive ? 'Active' : 'Inactive'}
                    </Badge>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', borderTop: `1px solid ${tokens.colors.border}`, paddingTop: tokens.spacing[3] }}>
                    <Button
                      type="button"
                      variant={emp.isActive ? 'secondary' : 'primary'}
                      size="sm"
                      onClick={() => handleToggleEmployeeStatus(emp._id, emp.isActive)}
                    >
                      {emp.isActive ? 'Deactivate' : 'Activate (use slot)'}
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: TEST CATALOGUE & PRICING */}
      {activeTab === 'CATALOGUE' && (
        <div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-end',
              marginBottom: tokens.spacing[4],
              flexWrap: 'wrap',
              gap: tokens.spacing[3],
            }}
          >
            <div>
              <h2 className="vit-h2">Blood test catalogue and centre pricing</h2>
              <p className="vit-subtitle" style={{ marginTop: '2px' }}>
                Configure custom test prices or use marketplace baseline pricing
              </p>
            </div>

            <div style={{ width: '100%', maxWidth: '320px' }}>
              <Input
                label="Search blood tests"
                type="search"
                placeholder="Search by test name..."
                value={testSearch}
                onChange={(e) => setTestSearch(e.target.value)}
                leftAdornment={<Search size={16} aria-hidden="true" />}
                rightAdornment={
                  testSearch ? (
                    <button
                      type="button"
                      aria-label="Clear test search"
                      onClick={() => setTestSearch('')}
                      style={{
                        background: 'none',
                        border: 'none',
                        cursor: 'pointer',
                        color: tokens.colors.textSubtle,
                        padding: tokens.spacing[1],
                        display: 'inline-flex',
                      }}
                    >
                      <X size={15} aria-hidden="true" />
                    </button>
                  ) : undefined
                }
              />
            </div>
          </div>

          {loadingTests ? (
            <div className="vit-grid vit-grid--2">
              <SkeletonCard lines={2} />
              <SkeletonCard lines={2} />
            </div>
          ) : (
            <div className="vit-grid vit-grid--2">
              {tests
                .filter((t) => !testSearch.trim() || t.name.toLowerCase().includes(testSearch.toLowerCase()))
                .map((t) => (
                  <Card
                    key={t._id}
                    padding="md"
                    style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}
                  >
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: tokens.spacing[2], gap: tokens.spacing[2] }}>
                        <Badge variant="neutral">{t.testCategory || 'Blood Test'}</Badge>
                        <div style={{ textAlign: 'right' }}>
                          <span style={{ fontSize: tokens.fontSize.lg, fontWeight: 700, color: tokens.colors.primary }}>
                            ₹{t.effectivePrice || t.basePrice}
                          </span>
                          {t.customPrice && (
                            <span style={{ display: 'block', fontSize: tokens.fontSize.xs, color: tokens.colors.successText, fontWeight: 700 }}>
                              Custom centre price
                            </span>
                          )}
                        </div>
                      </div>

                      <h3 style={{ fontSize: tokens.fontSize.base, fontWeight: 700, margin: `0 0 ${tokens.spacing[1]}`, color: tokens.colors.text }}>
                        {t.name}
                      </h3>
                      <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
                        Marketplace baseline: ₹{t.basePrice}
                      </div>
                    </div>

                    <div style={{ borderTop: `1px solid ${tokens.colors.border}`, paddingTop: tokens.spacing[3], marginTop: tokens.spacing[3] }}>
                      {editingTestId === t._id ? (
                        <div style={{ display: 'flex', gap: tokens.spacing[2], alignItems: 'flex-end', flexWrap: 'wrap' }}>
                          <div style={{ flex: '1 1 120px' }}>
                            <Input
                              label="Centre price (₹)"
                              type="number"
                              inputMode="numeric"
                              value={customPriceVal}
                              onChange={(e) => setCustomPriceVal(Number(e.target.value))}
                            />
                          </div>
                          <Button type="button" variant="primary" size="sm" onClick={() => handleSaveCustomPrice(t._id)}>
                            Save
                          </Button>
                          <Button type="button" variant="secondary" size="sm" onClick={() => setEditingTestId(null)}>
                            Cancel
                          </Button>
                        </div>
                      ) : (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          fullWidth
                          onClick={() => {
                            setEditingTestId(t._id);
                            setCustomPriceVal(t.customPrice || t.basePrice);
                          }}
                        >
                          Edit centre price
                        </Button>
                      )}
                    </div>
                  </Card>
                ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: FINANCIALS */}
      {activeTab === 'FINANCIALS' && (
        <div>
          <h2 className="vit-h2" style={{ marginBottom: tokens.spacing[4] }}>
            Diagnostic centre earnings and settlements
          </h2>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
              gap: tokens.spacing[4],
              marginBottom: tokens.spacing[6],
            }}
          >
            <Card padding="lg">
              <div className="vit-eyebrow">Total gross bookings</div>
              <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, color: tokens.colors.text, marginTop: tokens.spacing[1] }}>
                ₹{financials?.totalGross || 0}
              </div>
            </Card>

            <Card padding="lg">
              <div className="vit-eyebrow">Net centre earnings</div>
              <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, color: tokens.colors.successText, marginTop: tokens.spacing[1] }}>
                ₹{financials?.netEarnings || 0}
              </div>
            </Card>

            <Card padding="lg">
              <div className="vit-eyebrow">Platform commission</div>
              <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, color: tokens.colors.warningText, marginTop: tokens.spacing[1] }}>
                ₹{financials?.platformFee || 0}
              </div>
            </Card>

            <Card padding="lg">
              <div className="vit-eyebrow">Total completed orders</div>
              <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, color: tokens.colors.primary, marginTop: tokens.spacing[1] }}>
                {financials?.completedOrdersCount || 0}
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* TAB 5: PROFILE & ADDRESS */}
      {activeTab === 'PROFILE' && (
        <Card padding="lg" style={{ maxWidth: '750px' }}>
          <h2 className="vit-h2" style={{ marginBottom: tokens.spacing[1] }}>
            Registered business address and GPS coordinates
          </h2>
          <p className="vit-subtitle" style={{ marginBottom: tokens.spacing[6] }}>
            Permanent registered business location for patient discovery and dispatch
          </p>

          <form
            ref={profileFormRef}
            noValidate
            onSubmit={handleSaveProfile}
            style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}
          >
            <Input
              id="lab-prof-name"
              label="Diagnostic centre name"
              type="text"
              required
              value={profile?.labName || ''}
              onChange={(e) => {
                setProfile({ ...profile, labName: e.target.value });
                if (profileErrors.labName) setProfileErrors((p) => ({ ...p, labName: '' }));
              }}
              error={profileErrors.labName}
            />

            <Input
              id="lab-prof-addr"
              label="Street address and landmark"
              type="text"
              required
              value={profile?.addressLine1 || ''}
              onChange={(e) => {
                setProfile({ ...profile, addressLine1: e.target.value });
                if (profileErrors.addressLine1) setProfileErrors((p) => ({ ...p, addressLine1: '' }));
              }}
              error={profileErrors.addressLine1}
            />

            <div className="vit-grid vit-grid--2">
              <Input
                id="lab-prof-city"
                label="City"
                type="text"
                required
                value={profile?.city || ''}
                onChange={(e) => {
                  setProfile({ ...profile, city: e.target.value });
                  if (profileErrors.city) setProfileErrors((p) => ({ ...p, city: '' }));
                }}
                error={profileErrors.city}
              />
              <Input
                id="lab-prof-pin"
                label="Pincode"
                type="text"
                inputMode="numeric"
                required
                value={profile?.pincode || ''}
                onChange={(e) => {
                  setProfile({ ...profile, pincode: e.target.value });
                  if (profileErrors.pincode) setProfileErrors((p) => ({ ...p, pincode: '' }));
                }}
                error={profileErrors.pincode}
              />
            </div>

            <div className="vit-grid vit-grid--2">
              <Input
                label="GPS latitude"
                type="number"
                step="0.0001"
                value={profile?.latitude || 22.7196}
                onChange={(e) => setProfile({ ...profile, latitude: Number(e.target.value) })}
              />
              <Input
                label="GPS longitude"
                type="number"
                step="0.0001"
                value={profile?.longitude || 75.8577}
                onChange={(e) => setProfile({ ...profile, longitude: Number(e.target.value) })}
              />
            </div>

            <div>
              <Button
                type="submit"
                variant="primary"
                size="md"
                loading={savingProfile}
                loadingText="Saving..."
              >
                Save registered address
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* Assign Phlebotomist Modal */}
      <Modal
        open={Boolean(assigningBookingId)}
        onClose={() => !assigningEmp && setAssigningBookingId(null)}
        title="Assign phlebotomist"
        description="Select a verified field phlebotomist to collect the sample for this order"
        size="sm"
      >
        <form
          ref={assignFormRef}
          noValidate
          onSubmit={handleAssignEmployee}
          style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}
        >
          {(() => {
            const verifiedEligible = employees.filter(
              (e) => e.isActive && !e.isSuspended && e.verificationStatus === 'VERIFIED'
            );
            if (verifiedEligible.length === 0) {
              return (
                <div
                  style={{
                    backgroundColor: tokens.colors.warningBg,
                    border: `1px solid ${tokens.colors.warningBorder}`,
                    borderRadius: tokens.radius.md,
                    padding: tokens.spacing[4],
                    fontSize: tokens.fontSize.sm,
                    color: tokens.colors.warningText,
                    fontWeight: 600,
                  }}
                >
                  No verified active employees are available for assignment. Add an employee in Phlebotomist Fleet and wait for admin verification.
                </div>
              );
            }
            return (
              <Select
                id="assign-phleb-select"
                label="Select verified employee"
                required
                value={selectedEmpId}
                onChange={(e) => {
                  setSelectedEmpId(e.target.value);
                  if (assignError) setAssignError('');
                }}
                error={assignError}
                options={verifiedEligible.map((emp) => ({
                  value: emp._id,
                  label: `${emp.fullName} (${emp.employeeId}) • ${emp.qualification || 'Phlebotomist'} • ${emp.phone}`,
                }))}
              />
            );
          })()}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: tokens.spacing[2] }}>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setAssigningBookingId(null)}
              disabled={assigningEmp}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={!selectedEmpId}
              loading={assigningEmp}
              loadingText="Assigning..."
            >
              Confirm assignment
            </Button>
          </div>
        </form>
      </Modal>

      {/* Add Employee Modal */}
      <Modal
        open={showAddEmployeeModal}
        onClose={() => !savingEmp && setShowAddEmployeeModal(false)}
        title={`Register phlebotomist (Fleet ${activeEmployeesCount + 1}/10)`}
        description="Field collectors require a photograph and phone number for patient verification"
        size="sm"
      >
        <form
          ref={addEmpFormRef}
          noValidate
          onSubmit={handleAddEmployee}
          style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}
        >
          <Input
            id="lab-emp-name"
            label="Full name"
            type="text"
            required
            placeholder="e.g. Ramesh Verma"
            value={empName}
            onChange={(e) => {
              setEmpName(e.target.value);
              if (empErrors.empName) setEmpErrors((p) => ({ ...p, empName: '' }));
            }}
            error={empErrors.empName}
          />

          <Input
            id="lab-emp-phone"
            label="Phone number"
            type="tel"
            inputMode="numeric"
            required
            placeholder="e.g. 9876543210"
            value={empPhone}
            onChange={(e) => {
              setEmpPhone(e.target.value);
              if (empErrors.empPhone) setEmpErrors((p) => ({ ...p, empPhone: '' }));
            }}
            error={empErrors.empPhone}
          />

          <Input
            id="lab-emp-email"
            label="Email address (optional)"
            type="email"
            placeholder="e.g. ramesh@pathology.test"
            value={empEmail}
            onChange={(e) => {
              setEmpEmail(e.target.value);
              if (empErrors.empEmail) setEmpErrors((p) => ({ ...p, empEmail: '' }));
            }}
            error={empErrors.empEmail}
          />

          <Input
            id="lab-emp-photo"
            label="Phlebotomist photo URL"
            type="url"
            required
            placeholder="https://... or /uploads/selfie.jpg"
            value={empPhoto}
            onChange={(e) => {
              setEmpPhoto(e.target.value);
              if (empErrors.empPhoto) setEmpErrors((p) => ({ ...p, empPhoto: '' }));
            }}
            error={empErrors.empPhoto}
          />

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: tokens.spacing[2] }}>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setShowAddEmployeeModal(false)}
              disabled={savingEmp}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              loading={savingEmp}
              loadingText="Saving..."
            >
              Register phlebotomist
            </Button>
          </div>
        </form>
      </Modal>

      {/* Upload Digital Report Modal */}
      <Modal
        open={Boolean(uploadReportBookingId)}
        onClose={() => !uploadingReport && setUploadReportBookingId(null)}
        title="Upload certified digital report"
        description="Attach pathology test result document (PDF, JPG, JPEG, or PNG — max 15 MB)"
        size="sm"
      >
        <form
          ref={reportFormRef}
          noValidate
          onSubmit={handleUploadReport}
          style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}
        >
          <Input
            id="report-title-input"
            label="Report document title"
            type="text"
            required
            value={reportTitle}
            onChange={(e) => {
              setReportTitle(e.target.value);
              if (reportErrors.reportTitle) setReportErrors((p) => ({ ...p, reportTitle: '' }));
            }}
            error={reportErrors.reportTitle}
          />

          <div className="ui-field">
            <label htmlFor="report-file-input" className="ui-field__label">
              Select report document (PDF / JPG / JPEG / PNG)
              <span className="ui-field__required" aria-hidden="true"> *</span>
            </label>
            <input
              id="report-file-input"
              type="file"
              accept=".pdf,.jpg,.jpeg,.png"
              onChange={(e) => {
                const file = e.target.files?.[0] || null;
                setReportFile(file);
                const err = file ? validateReportFile(file) : null;
                setReportErrors((p) => ({ ...p, reportFile: err || '' }));
              }}
            />
            {reportFile && (
              <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, marginTop: '4px' }}>
                {reportFile.name} ({formatReportFileSize(reportFile.size)})
              </div>
            )}
            {reportErrors.reportFile && (
              <div role="alert" className="ui-field__error">
                {reportErrors.reportFile}
              </div>
            )}
          </div>

          {reportPreviewUrl && reportFile && (
            <div style={{ border: `1px solid ${tokens.colors.border}`, borderRadius: tokens.radius.md, overflow: 'hidden' }}>
              <div style={{ padding: '6px 10px', fontSize: tokens.fontSize.xs, fontWeight: 700, backgroundColor: tokens.colors.surfaceSubtle, display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Eye size={13} aria-hidden="true" /> Preview
              </div>
              {reportFile.type === 'application/pdf' || reportFile.name.toLowerCase().endsWith('.pdf') ? (
                <iframe title="Report PDF preview" src={reportPreviewUrl} style={{ width: '100%', height: '180px', border: 'none' }} />
              ) : (
                <div style={{ padding: tokens.spacing[2], textAlign: 'center' }}>
                  <img src={reportPreviewUrl} alt="Selected report preview" style={{ maxWidth: '100%', maxHeight: '160px', objectFit: 'contain' }} />
                </div>
              )}
            </div>
          )}

          <Input
            label="Description / Pathologist notes (optional)"
            type="text"
            placeholder="e.g. Verified by Dr. Sharma (MD Pathology)"
            value={reportNotes}
            onChange={(e) => setReportNotes(e.target.value)}
          />

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setUploadReportBookingId(null);
                navigate('/lab/reports');
              }}
            >
              History & replace
            </Button>
            <div style={{ display: 'flex', gap: tokens.spacing[2] }}>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setUploadReportBookingId(null)}
                disabled={uploadingReport}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                loading={uploadingReport}
                loadingText="Sending..."
              >
                Send Report to Patient
              </Button>
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default LabDashboard;
