import React, { useEffect, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Booking, BookingStatus, Service } from '../types';
import { StatusBadge } from '../components/StatusBadge';
import {
  FlaskConical,
  Users,
  Calendar,
  DollarSign,
  Building2,
  FileText,
  Upload,
  UserPlus,
  PlusCircle,
  AlertTriangle,
  CheckCircle,
  Search,
  MapPin,
  Clock,
  Navigation,
  Eye,
  Check,
  X,
  ArrowLeft,
  Wallet,
} from 'lucide-react';

export const LabDashboard: React.FC = () => {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const sectionParam = (searchParams.get('section') || '').toLowerCase();

  const resolveTabFromSection = (sec: string): 'ORDERS' | 'EMPLOYEES' | 'CATALOGUE' | 'FINANCIALS' | 'PROFILE' => {
    if (sec === 'fleet' || sec === 'employees') return 'EMPLOYEES';
    if (sec === 'financials') return 'FINANCIALS';
    if (sec === 'profile' || sec === 'address') return 'PROFILE';
    if (sec === 'catalogue') return 'CATALOGUE';
    return 'ORDERS';
  };

  const [activeTab, setActiveTab] = useState<'ORDERS' | 'EMPLOYEES' | 'CATALOGUE' | 'FINANCIALS' | 'PROFILE'>(() =>
    resolveTabFromSection(sectionParam)
  );
  const isProfileMenuSection = ['fleet', 'employees', 'financials', 'profile', 'address'].includes(sectionParam);

  useEffect(() => {
    setActiveTab(resolveTabFromSection(sectionParam));
  }, [sectionParam]);

  // Orders State
  const [bookings, setBookings] = useState<any[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(true);

  // Employees State
  const [employees, setEmployees] = useState<any[]>([]);
  const [loadingEmployees, setLoadingEmployees] = useState(false);
  const [showAddEmployeeModal, setShowAddEmployeeModal] = useState(false);
  const [empName, setEmpName] = useState('');
  const [empPhone, setEmpPhone] = useState('');
  const [empEmail, setEmpEmail] = useState('');
  const [empPhoto, setEmpPhoto] = useState('');
  const [empIdProof, setEmpIdProof] = useState('');
  const [savingEmp, setSavingEmp] = useState(false);

  // Test Catalogue State
  const [tests, setTests] = useState<any[]>([]);
  const [loadingTests, setLoadingTests] = useState(false);
  const [testSearch, setTestSearch] = useState('');
  const [editingTestId, setEditingTestId] = useState<string | null>(null);
  const [customPriceVal, setCustomPriceVal] = useState<number>(0);

  // Financials State
  const [financials, setFinancials] = useState<any>(null);
  const [loadingFinancials, setLoadingFinancials] = useState(false);

  // Profile State
  const [profile, setProfile] = useState<any>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  // Assignment Modal
  const [assigningBookingId, setAssigningBookingId] = useState<string | null>(null);
  const [selectedEmpId, setSelectedEmpId] = useState('');

  // Report Upload Modal
  const [uploadReportBookingId, setUploadReportBookingId] = useState<string | null>(null);
  const [uploadReportCustomerId, setUploadReportCustomerId] = useState<string>('');
  const [reportTitle, setReportTitle] = useState('Blood Test Pathology Report');
  const [reportFile, setReportFile] = useState<File | null>(null);
  const [reportNotes, setReportNotes] = useState('');
  const [uploadingReport, setUploadingReport] = useState(false);

  const [message, setMessage] = useState('');

  const fetchBookings = async () => {
    setLoadingOrders(true);
    try {
      const res = await api.get('/owner/bookings');
      if (res.data?.success) {
        setBookings(res.data.bookings || []);
      }
    } catch (err) {
      console.error('Failed to load owner bookings', err);
    } finally {
      setLoadingOrders(false);
    }
  };

  const fetchEmployees = async () => {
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
  };

  const fetchTests = async () => {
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
  };

  const fetchFinancials = async () => {
    setLoadingFinancials(true);
    try {
      const res = await api.get('/owner/financials');
      if (res.data?.success) {
        setFinancials(res.data);
      }
    } catch (err) {
      console.error('Failed to load financials', err);
    } finally {
      setLoadingFinancials(false);
    }
  };

  const fetchProfile = async () => {
    setLoadingProfile(true);
    try {
      const res = await api.get('/owner/profile');
      if (res.data?.success) {
        setProfile(res.data.lab);
      }
    } catch (err) {
      console.error('Failed to load profile', err);
    } finally {
      setLoadingProfile(false);
    }
  };

  useEffect(() => {
    fetchBookings();
    fetchEmployees();
    fetchFinancials();
    fetchProfile();
  }, []);

  useEffect(() => {
    if (activeTab === 'ORDERS') fetchBookings();
    if (activeTab === 'EMPLOYEES') fetchEmployees();
    if (activeTab === 'CATALOGUE') fetchTests();
    if (activeTab === 'FINANCIALS') fetchFinancials();
    if (activeTab === 'PROFILE') fetchProfile();
  }, [activeTab]);

  const handleAssignEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assigningBookingId) return;
    if (!selectedEmpId.trim()) {
      alert('Please select a phlebotomist before assigning.');
      return;
    }

    try {
      const res = await api.post(`/owner/bookings/${assigningBookingId}/assign`, {
        employeeId: selectedEmpId,
      });
      if (res.data?.success) {
        setMessage('Phlebotomist assigned successfully!');
        setAssigningBookingId(null);
        fetchBookings();
        setTimeout(() => setMessage(''), 3000);
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to assign employee');
    }
  };

  const handleAddEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    const issues: string[] = [];
    const cleanPhone = empPhone.replace(/\D/g, '').slice(-10);
    if (!empName.trim()) issues.push('Phlebotomist Full Name is required.');
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) issues.push('Mobile Number must be a valid 10-digit Indian phone number.');
    if (empEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(empEmail.trim())) {
      issues.push('Email address format is invalid.');
    }
    if (!empPhoto.trim()) issues.push('Mandatory Phlebotomist photograph is required.');
    if (issues.length > 0) {
      alert(`Please fix the following fields:\n\n• ${issues.join('\n• ')}`);
      return;
    }

    setSavingEmp(true);
    try {
      const res = await api.post('/owner/employees', {
        fullName: empName,
        phone: empPhone,
        email: empEmail,
        photo: empPhoto,
        idProofDocument: empIdProof,
      });

      if (res.data?.success) {
        setMessage(`Phlebotomist added successfully (Employee ID: ${res.data.employee.employeeId})!`);
        setShowAddEmployeeModal(false);
        setEmpName('');
        setEmpPhone('');
        setEmpEmail('');
        setEmpPhoto('');
        setEmpIdProof('');
        fetchEmployees();
        setTimeout(() => setMessage(''), 4000);
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to add employee. Note: Maximum 10 active employees limit per centre.');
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
        fetchEmployees();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to update employee status');
    }
  };

  const handleSaveCustomPrice = async (serviceId: string) => {
    try {
      const res = await api.post(`/owner/tests/${serviceId}/pricing`, {
        customPrice: customPriceVal > 0 ? customPriceVal : undefined,
      });
      if (res.data?.success) {
        setEditingTestId(null);
        fetchTests();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to update test price');
    }
  };

  const handleUploadReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadReportBookingId) return;
    const issues: string[] = [];
    if (!reportTitle.trim()) issues.push('Test / Report Name is required.');
    if (!reportFile) issues.push('Please select a report file (PDF, JPG, or PNG) before uploading.');
    if (issues.length > 0) {
      alert(`Please fix the following fields:\n\n• ${issues.join('\n• ')}`);
      return;
    }
    if (!reportFile) return;

    setUploadingReport(true);
    try {
      const formData = new FormData();
      formData.append('report', reportFile);
      formData.append('bookingId', uploadReportBookingId);
      if (uploadReportCustomerId) formData.append('customerId', uploadReportCustomerId);
      formData.append('testName', reportTitle);
      if (reportNotes.trim()) formData.append('notes', reportNotes.trim());

      const res = await api.post('/reports/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      if (res.data?.success) {
        setMessage('Certified Digital Report uploaded successfully! Patient can now view and download it.');
        setUploadReportBookingId(null);
        setUploadReportCustomerId('');
        setReportFile(null);
        setReportNotes('');
        fetchBookings();
        setTimeout(() => setMessage(''), 4000);
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to upload report');
    } finally {
      setUploadingReport(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await api.put('/owner/profile', profile);
      if (res.data?.success) {
        setMessage('Diagnostic Centre profile & permanent business address updated successfully!');
        setProfile(res.data.lab);
        setTimeout(() => setMessage(''), 4000);
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to update profile');
    } finally {
      setSavingProfile(false);
    }
  };

  const activeEmployeesCount = employees.filter((e) => e.isActive).length;

  // Blood Sample Collection Operational KPIs (Asia/Kolkata IST)
  const todayIST = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const todaysSamples = bookings.filter((b) => {
    const bd = typeof b.bookingDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.bookingDate)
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
    .reduce((sum, b) => sum + (b.pricing?.providerAmount || Math.round((b.pricing?.totalAmount || 0) * 0.8)), 0);

  return (
    <div className="container" style={{ padding: '2rem 1.25rem 5rem', maxWidth: '1120px' }}>
      {/* Profile-Menu Shifted Section Back Banner (Fleet / Financials / Address & GPS) */}
      {isProfileMenuSection && (
        <div style={{ marginBottom: '1rem' }}>
          <button
            type="button"
            onClick={() => {
              setSearchParams({});
              navigate('/lab/menu');
            }}
            className="btn btn-outline btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', borderRadius: '10px', fontWeight: 700 }}
          >
            <ArrowLeft size={15} /> Back to Lab Owner Menu
          </button>
        </div>
      )}

      {/* Top Banner */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.35rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <span style={{ fontSize: '0.78rem', color: 'var(--primary)', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
            {isProfileMenuSection ? 'Lab Owner Profile & Management' : 'Blood Sample Collection • Diagnostic Centre Home'}
          </span>
          <h1 style={{ fontSize: '1.85rem', fontWeight: 900, margin: '0.2rem 0', color: 'var(--text-main)' }}>
            {profile?.labName || 'Diagnostic Centre Dashboard'}
          </h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', margin: 0 }}>
            {isProfileMenuSection
              ? 'Manage phlebotomist fleet, centre financials, and registered business address'
              : 'Track daily blood sample collections, assign phlebotomists, and upload certified lab reports'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate('/lab/menu')}
          className="btn btn-outline btn-sm"
          style={{ borderRadius: '10px', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
        >
          <Users size={15} color="#0284c7" />
          <span>Lab Menu ({activeEmployeesCount}/10 Fleet)</span>
        </button>
      </div>

      {message && (
        <div style={{ backgroundColor: '#dcfce7', border: '1px solid #86efac', color: '#166534', padding: '0.85rem 1.25rem', borderRadius: '10px', marginBottom: '1.25rem', fontWeight: 700 }}>
          {message}
        </div>
      )}

      {/* BLOOD SAMPLE COLLECTION OPERATIONAL SUMMARY (LAB HOME ONLY — ZERO PHYSIO/ELDER CARE ITEMS) */}
      {!isProfileMenuSection && (
        <>
          <section data-testid="lab-blood-sample-summary" style={{ marginBottom: '1.5rem' }}>
            <div className="provider-kpi-grid-4">
              <div
                className="provider-kpi-card"
                onClick={() => setActiveTab('ORDERS')}
                style={{ background: 'linear-gradient(180deg, #eff6ff 0%, #f8fbff 100%)', border: '1.5px solid #bfdbfe' }}
              >
                <div style={{ width: '38px', height: '38px', borderRadius: '11px', backgroundColor: '#dbeafe', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <FlaskConical size={19} color="#2563eb" />
                </div>
                <div>
                  <div style={{ fontSize: '1.6rem', fontWeight: 900, color: '#1d4ed8', lineHeight: 1.1 }}>{todaysSamples.length}</div>
                  <div style={{ fontSize: '0.85rem', fontWeight: 800, color: '#0f172a', marginTop: '3px' }}>Today&apos;s Sample Collection</div>
                </div>
                <div style={{ fontSize: '0.73rem', color: '#475569' }}>Blood samples scheduled today.</div>
              </div>

              <div
                className="provider-kpi-card"
                onClick={() => setActiveTab('ORDERS')}
                style={{ background: 'linear-gradient(180deg, #fff7ed 0%, #fffbf5 100%)', border: '1.5px solid #fed7aa' }}
              >
                <div style={{ width: '38px', height: '38px', borderRadius: '11px', backgroundColor: '#ffedd5', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Clock size={19} color="#ea580c" />
                </div>
                <div>
                  <div style={{ fontSize: '1.6rem', fontWeight: 900, color: '#c2410c', lineHeight: 1.1 }}>{pendingSamples.length}</div>
                  <div style={{ fontSize: '0.85rem', fontWeight: 800, color: '#0f172a', marginTop: '3px' }}>Pending Sample Collection</div>
                </div>
                <div style={{ fontSize: '0.73rem', color: '#475569' }}>Awaiting assignment or pickup.</div>
              </div>

              <div
                className="provider-kpi-card"
                onClick={() => setActiveTab('ORDERS')}
                style={{ background: 'linear-gradient(180deg, #f0fdf4 0%, #f7fef9 100%)', border: '1.5px solid #bbf7d0' }}
              >
                <div style={{ width: '38px', height: '38px', borderRadius: '11px', backgroundColor: '#dcfce7', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <CheckCircle size={19} color="#16a34a" />
                </div>
                <div>
                  <div style={{ fontSize: '1.6rem', fontWeight: 900, color: '#15803d', lineHeight: 1.1 }}>{completedSamples.length}</div>
                  <div style={{ fontSize: '0.85rem', fontWeight: 800, color: '#0f172a', marginTop: '3px' }}>Completed Sample Collection</div>
                </div>
                <div style={{ fontSize: '0.73rem', color: '#475569' }}>Collected &amp; processed samples.</div>
              </div>

              <div
                className="provider-kpi-card"
                onClick={() => navigate('/lab/dashboard?section=financials')}
                style={{ background: 'linear-gradient(180deg, #ecfdf5 0%, #f6fef9 100%)', border: '1.5px solid #a7f3d0' }}
              >
                <div style={{ width: '38px', height: '38px', borderRadius: '11px', backgroundColor: '#d1fae5', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Wallet size={19} color="#059669" />
                </div>
                <div>
                  <div style={{ fontSize: '1.6rem', fontWeight: 900, color: '#047857', lineHeight: 1.1 }}>₹{Math.round(todaysCentreEarnings)}</div>
                  <div style={{ fontSize: '0.85rem', fontWeight: 800, color: '#0f172a', marginTop: '3px' }}>Total Earnings Today</div>
                </div>
                <div style={{ fontSize: '0.73rem', color: '#475569' }}>Tap for Centre Financials →</div>
              </div>
            </div>
          </section>

          {/* Operational Tabs ONLY on Home Dashboard (Fleet, Financials & Address shifted to Lab Owner Profile Menu) */}
          <div style={{ display: 'flex', gap: '0.5rem', borderBottom: '1px solid var(--border)', marginBottom: '1.5rem', overflowX: 'auto', paddingBottom: '0.4rem' }}>
            <button
              onClick={() => setActiveTab('ORDERS')}
              className={`btn btn-sm ${activeTab === 'ORDERS' ? 'btn-primary' : 'btn-outline'}`}
              style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', borderRadius: '8px' }}
            >
              <Calendar size={16} /> Blood Sample Collection Orders ({bookings.length})
            </button>
            <button
              onClick={() => setActiveTab('CATALOGUE')}
              className={`btn btn-sm ${activeTab === 'CATALOGUE' ? 'btn-primary' : 'btn-outline'}`}
              style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', borderRadius: '8px' }}
            >
              <FlaskConical size={16} /> Test Catalogue &amp; Pricing
            </button>
          </div>
        </>
      )}

      {/* TAB 1: ORDERS */}
      {activeTab === 'ORDERS' && (
        <div>
          {loadingOrders ? (
            <div style={{ padding: '3rem', textAlign: 'center' }}>Loading sample orders...</div>
          ) : bookings.length === 0 ? (
            <div className="card" style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-muted)' }}>
              No diagnostic test bookings found.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              {bookings.map((b) => {
                const isHomeVisit = b.serviceMode === 'HOME_VISIT';
                const hasAssigned = !!b.assignedStaff;

                return (
                  <div key={b._id} className="card" style={{ padding: '1.5rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.75rem' }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                          <span style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--text-muted)' }}>
                            #{b.bookingNumber}
                          </span>
                          <StatusBadge status={b.status} />
                          <span style={{ fontSize: '0.75rem', fontWeight: 700, backgroundColor: isHomeVisit ? '#e0f2fe' : '#f1f5f9', color: isHomeVisit ? '#0369a1' : '#475569', padding: '0.15rem 0.5rem', borderRadius: '4px' }}>
                            {isHomeVisit ? '🏠 Home Sample Collection' : '🏥 Diagnostic Walk-In'}
                          </span>
                        </div>
                        <h3 style={{ fontSize: '1.15rem', fontWeight: 800, margin: '0.4rem 0 0.2rem' }}>
                          Patient: {b.customerDetails?.name || 'Customer'} ({b.customerDetails?.phone})
                        </h3>
                        {isHomeVisit && (
                          <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', margin: 0 }}>
                            📍 {b.serviceAddress?.addressLine1}, {b.serviceAddress?.city} ({b.serviceAddress?.pincode})
                          </p>
                        )}
                      </div>

                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--primary)' }}>
                          ₹{b.pricing?.totalAmount}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: '#16a34a', fontWeight: 600 }}>
                          Centre Earning: ₹{b.pricing?.providerAmount || Math.round(b.pricing?.totalAmount * 0.8)}
                        </div>
                      </div>
                    </div>

                    {/* Multi-Test Items */}
                    {b.items && b.items.length > 0 && (
                      <div style={{ backgroundColor: '#f8fafc', padding: '0.75rem 1rem', borderRadius: '8px', marginBottom: '1rem', border: '1px solid #f1f5f9' }}>
                        <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', marginBottom: '0.3rem' }}>
                          Ordered Blood Tests ({b.items.length}):
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                          {b.items.map((it: any, idx: number) => (
                            <span key={idx} style={{ fontSize: '0.8rem', backgroundColor: '#fff', border: '1px solid #e2e8f0', padding: '0.2rem 0.5rem', borderRadius: '4px', fontWeight: 600 }}>
                              🩸 {it.serviceName} (₹{it.finalPrice})
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Assigned Phlebotomist Info or Assign Button */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', borderTop: '1px solid #f1f5f9', paddingTop: '0.75rem' }}>
                      <div style={{ fontSize: '0.85rem' }}>
                        {hasAssigned ? (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <span style={{ fontWeight: 700, color: 'var(--text-main)' }}>
                              Assigned Staff: {b.assignedStaff.name} ({b.assignedStaff.employeeId})
                            </span>
                            <span style={{ color: '#16a34a', fontSize: '0.75rem', fontWeight: 700 }}>
                              • Phone: {b.assignedStaff.phone}
                            </span>
                          </div>
                        ) : (
                          <span style={{ color: '#b45309', fontWeight: 600 }}>
                            ⚠️ No phlebotomist assigned yet
                          </span>
                        )}
                      </div>

                      <div style={{ display: 'flex', gap: '0.5rem' }}>
                        <button
                          onClick={() => {
                            const verifiedEligible = employees.filter(
                              (e) => e.isActive && !e.isSuspended && e.verificationStatus === 'VERIFIED'
                            );
                            setAssigningBookingId(b._id);
                            setSelectedEmpId(verifiedEligible.length > 0 ? verifiedEligible[0]._id : '');
                          }}
                          className="btn btn-outline btn-sm"
                        >
                          {hasAssigned ? 'Reassign Employee' : 'Assign Employee'}
                        </button>

                        <button
                          onClick={() => {
                            setUploadReportBookingId(b._id);
                            setUploadReportCustomerId(String(b.customerId?._id || b.customerId || ''));
                            setReportFile(null);
                            setReportTitle(b.items?.[0]?.serviceName ? `${b.items[0].serviceName} Report` : 'Pathology Report');
                          }}
                          className="btn btn-primary btn-sm"
                          style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}
                        >
                          <Upload size={14} /> Upload Report
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: EMPLOYEES (MAX 10 ENFORCED) */}
      {activeTab === 'EMPLOYEES' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
            <div>
              <h2 style={{ fontSize: '1.4rem', fontWeight: 800, margin: 0 }}>
                Diagnostic Phlebotomist Fleet ({activeEmployeesCount}/10 Active)
              </h2>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', margin: '0.2rem 0 0' }}>
                Each centre can register up to 10 active field sample collectors. Mandatory photo required.
              </p>
            </div>

            <button
              disabled={activeEmployeesCount >= 10}
              onClick={() => setShowAddEmployeeModal(true)}
              className="btn btn-primary"
              style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}
            >
              <UserPlus size={16} /> Add New Phlebotomist
            </button>
          </div>

          {activeEmployeesCount >= 10 && (
            <div style={{ backgroundColor: '#fffbeb', border: '1px solid #fde68a', color: '#92400e', padding: '0.75rem 1rem', borderRadius: '8px', marginBottom: '1.5rem', fontSize: '0.85rem', fontWeight: 600 }}>
              ⚠️ Maximum fleet limit reached (10/10 active phlebotomists). Deactivate an existing employee to add a new one.
            </div>
          )}

          {loadingEmployees ? (
            <div style={{ padding: '3rem', textAlign: 'center' }}>Loading phlebotomist team...</div>
          ) : employees.length === 0 ? (
            <div className="card" style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-muted)' }}>
              No phlebotomists added yet. Click &quot;Add New Phlebotomist&quot; to register your team.
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.25rem' }}>
              {employees.map((emp) => (
                <div key={emp._id} className="card" style={{ padding: '1.25rem' }}>
                  <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', marginBottom: '1rem' }}>
                    {emp.photo ? (
                      <img
                        src={emp.photo}
                        alt={emp.fullName}
                        style={{ width: '56px', height: '56px', borderRadius: '50%', objectFit: 'cover', border: '2px solid var(--primary)' }}
                      />
                    ) : (
                      <div style={{ width: '56px', height: '56px', borderRadius: '50%', backgroundColor: '#e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Users size={24} color="#64748b" />
                      </div>
                    )}

                    <div style={{ flex: 1 }}>
                      <h3 style={{ fontSize: '1.05rem', fontWeight: 800, margin: 0 }}>{emp.fullName}</h3>
                      <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--primary)' }}>
                        ID: {emp.employeeId}
                      </div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                        📞 {emp.phone}
                      </div>
                    </div>

                    <span
                      style={{
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        backgroundColor: emp.isActive ? '#dcfce7' : '#fee2e2',
                        color: emp.isActive ? '#15803d' : '#991b1b',
                        padding: '0.2rem 0.5rem',
                        borderRadius: '4px',
                      }}
                    >
                      {emp.isActive ? 'ACTIVE' : 'INACTIVE'}
                    </span>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', borderTop: '1px solid #f1f5f9', paddingTop: '0.75rem' }}>
                    <button
                      onClick={() => handleToggleEmployeeStatus(emp._id, emp.isActive)}
                      className={`btn btn-sm ${emp.isActive ? 'btn-outline' : 'btn-primary'}`}
                      style={{ fontSize: '0.75rem' }}
                    >
                      {emp.isActive ? 'Deactivate' : 'Activate (Use Slot)'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: TEST CATALOGUE & PRICING */}
      {activeTab === 'CATALOGUE' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
            <div>
              <h2 style={{ fontSize: '1.4rem', fontWeight: 800, margin: 0 }}>
                Blood Test Catalogue &amp; Centre Pricing
              </h2>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', margin: '0.2rem 0 0' }}>
                Set custom test prices or use global marketplace baseline prices
              </p>
            </div>

            <div style={{ position: 'relative', width: '100%', maxWidth: '320px' }}>
              <Search size={16} color="#94a3b8" style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)' }} />
              <input
                type="text"
                placeholder="Search blood tests..."
                value={testSearch}
                onChange={(e) => setTestSearch(e.target.value)}
                className="form-control"
                style={{ paddingLeft: '2.2rem', fontSize: '0.85rem' }}
              />
            </div>
          </div>

          {loadingTests ? (
            <div style={{ padding: '3rem', textAlign: 'center' }}>Loading blood tests catalogue...</div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1rem' }}>
              {tests
                .filter((t) => !testSearch.trim() || t.name.toLowerCase().includes(testSearch.toLowerCase()))
                .map((t) => (
                  <div key={t._id} className="card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.4rem' }}>
                        <span style={{ fontSize: '0.72rem', fontWeight: 700, backgroundColor: '#f1f5f9', color: '#475569', padding: '0.15rem 0.45rem', borderRadius: '4px' }}>
                          {t.testCategory || 'Blood Test'}
                        </span>
                        <div style={{ textAlign: 'right' }}>
                          <span style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--primary)' }}>
                            ₹{t.effectivePrice || t.basePrice}
                          </span>
                          {t.customPrice && (
                            <span style={{ display: 'block', fontSize: '0.7rem', color: '#16a34a', fontWeight: 700 }}>
                              Custom Centre Price
                            </span>
                          )}
                        </div>
                      </div>

                      <h4 style={{ fontSize: '1rem', fontWeight: 700, margin: '0.2rem 0', color: 'var(--text-main)' }}>
                        {t.name}
                      </h4>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        Marketplace Baseline: ₹{t.basePrice}
                      </div>
                    </div>

                    <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: '0.75rem', marginTop: '0.75rem' }}>
                      {editingTestId === t._id ? (
                        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                          <input
                            type="number"
                            placeholder="Price (₹)"
                            value={customPriceVal}
                            onChange={(e) => setCustomPriceVal(Number(e.target.value))}
                            className="form-control"
                            style={{ width: '100px', fontSize: '0.85rem' }}
                          />
                          <button onClick={() => handleSaveCustomPrice(t._id)} className="btn btn-primary btn-sm">
                            Save
                          </button>
                          <button onClick={() => setEditingTestId(null)} className="btn btn-outline btn-sm">
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => {
                            setEditingTestId(t._id);
                            setCustomPriceVal(t.customPrice || t.basePrice);
                          }}
                          className="btn btn-outline btn-sm"
                          style={{ width: '100%', justifyContent: 'center', fontSize: '0.8rem' }}
                        >
                          Edit Centre Price
                        </button>
                      )}
                    </div>
                  </div>
                ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: FINANCIALS */}
      {activeTab === 'FINANCIALS' && (
        <div>
          <h2 style={{ fontSize: '1.4rem', fontWeight: 800, marginBottom: '1.25rem' }}>
            Diagnostic Centre Earnings &amp; Settlements
          </h2>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1.25rem', marginBottom: '2rem' }}>
            <div className="card" style={{ padding: '1.5rem', borderLeft: '4px solid #0284c7' }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#64748b' }}>TOTAL GROSS BOOKINGS</div>
              <div style={{ fontSize: '1.8rem', fontWeight: 800, color: 'var(--text-main)', marginTop: '0.3rem' }}>
                ₹{financials?.totalGross || 0}
              </div>
            </div>

            <div className="card" style={{ padding: '1.5rem', borderLeft: '4px solid #16a34a' }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#64748b' }}>NET CENTRE EARNINGS</div>
              <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#16a34a', marginTop: '0.3rem' }}>
                ₹{financials?.netEarnings || 0}
              </div>
            </div>

            <div className="card" style={{ padding: '1.5rem', borderLeft: '4px solid #f59e0b' }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#64748b' }}>PLATFORM COMMISSION</div>
              <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#b45309', marginTop: '0.3rem' }}>
                ₹{financials?.platformFee || 0}
              </div>
            </div>

            <div className="card" style={{ padding: '1.5rem', borderLeft: '4px solid #6366f1' }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#64748b' }}>TOTAL COMPLETED ORDERS</div>
              <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#4338ca', marginTop: '0.3rem' }}>
                {financials?.completedOrdersCount || 0}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: PROFILE & PERMANENT ADDRESS */}
      {activeTab === 'PROFILE' && (
        <div className="card" style={{ padding: '2rem', maxWidth: '750px' }}>
          <h2 style={{ fontSize: '1.4rem', fontWeight: 800, marginBottom: '0.5rem' }}>
            Registered Business Address &amp; GPS Coordinates
          </h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: '1.5rem' }}>
            Permanent registered business location for patient discovery and dispatch
          </p>

          <form onSubmit={handleSaveProfile}>
            <div className="form-group" style={{ marginBottom: '1rem' }}>
              <label className="form-label">Diagnostic Centre Name</label>
              <input
                type="text"
                required
                value={profile?.labName || ''}
                onChange={(e) => setProfile({ ...profile, labName: e.target.value })}
                className="form-control"
              />
            </div>

            <div className="form-group" style={{ marginBottom: '1rem' }}>
              <label className="form-label">Street Address &amp; Landmark</label>
              <input
                type="text"
                required
                value={profile?.addressLine1 || ''}
                onChange={(e) => setProfile({ ...profile, addressLine1: e.target.value })}
                className="form-control"
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
              <div className="form-group">
                <label className="form-label">City</label>
                <input
                  type="text"
                  required
                  value={profile?.city || ''}
                  onChange={(e) => setProfile({ ...profile, city: e.target.value })}
                  className="form-control"
                />
              </div>

              <div className="form-group">
                <label className="form-label">Pincode</label>
                <input
                  type="text"
                  required
                  value={profile?.pincode || ''}
                  onChange={(e) => setProfile({ ...profile, pincode: e.target.value })}
                  className="form-control"
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1.5rem' }}>
              <div className="form-group">
                <label className="form-label">GPS Latitude</label>
                <input
                  type="number"
                  step="0.0001"
                  value={profile?.latitude || 22.7196}
                  onChange={(e) => setProfile({ ...profile, latitude: Number(e.target.value) })}
                  className="form-control"
                />
              </div>

              <div className="form-group">
                <label className="form-label">GPS Longitude</label>
                <input
                  type="number"
                  step="0.0001"
                  value={profile?.longitude || 75.8577}
                  onChange={(e) => setProfile({ ...profile, longitude: Number(e.target.value) })}
                  className="form-control"
                />
              </div>
            </div>

            <button type="submit" disabled={savingProfile} className="btn btn-primary" style={{ padding: '0.75rem 2rem' }}>
              {savingProfile ? 'Saving...' : 'Save Registered Address'}
            </button>
          </form>
        </div>
      )}

      {/* Assign Employee Modal */}
      {assigningBookingId && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem', zIndex: 10000 }}>
          <div className="card" style={{ maxWidth: '440px', width: '100%', padding: '2rem', backgroundColor: 'white', borderRadius: '16px' }}>
            <h3 style={{ fontSize: '1.25rem', fontWeight: 800, marginBottom: '0.5rem' }}>
              Assign Phlebotomist
            </h3>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: '1.25rem' }}>
              Select a field phlebotomist to collect sample for this order.
            </p>

            <form onSubmit={handleAssignEmployee}>
              {(() => {
                const verifiedEligible = employees.filter(
                  (e) => e.isActive && !e.isSuspended && e.verificationStatus === 'VERIFIED'
                );
                if (verifiedEligible.length === 0) {
                  return (
                    <div style={{ backgroundColor: '#fffbeb', border: '1px solid #fde68a', borderRadius: '10px', padding: '1rem', marginBottom: '1.25rem', fontSize: '0.85rem', color: '#92400e', fontWeight: 600 }}>
                      No verified and active employees are currently available for assignment. Please add an employee in Phlebotomist Fleet and wait for Vitlojas Admin verification.
                    </div>
                  );
                }
                return (
                  <div className="form-group" style={{ marginBottom: '1.5rem' }}>
                    <label className="form-label">Select Verified Employee</label>
                    <select
                      value={selectedEmpId}
                      onChange={(e) => setSelectedEmpId(e.target.value)}
                      className="form-control"
                      required
                    >
                      {verifiedEligible.map((emp) => (
                        <option key={emp._id} value={emp._id}>
                          {emp.fullName} ({emp.employeeId}) • {emp.qualification || 'Phlebotomist'} • 📞 {emp.phone}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })()}

              <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end' }}>
                <button type="button" onClick={() => setAssigningBookingId(null)} className="btn btn-outline">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!selectedEmpId}
                  className="btn btn-primary"
                >
                  Confirm Assignment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Employee Modal (Strictly Enforces Mandatory Photo) */}
      {showAddEmployeeModal && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem', zIndex: 10000 }}>
          <div className="card" style={{ maxWidth: '480px', width: '100%', padding: '2rem', backgroundColor: 'white', borderRadius: '16px' }}>
            <h3 style={{ fontSize: '1.25rem', fontWeight: 800, marginBottom: '0.5rem' }}>
              Register Phlebotomist (Fleet {activeEmployeesCount + 1}/10)
            </h3>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: '1.25rem' }}>
              Field collector requires mandatory photo and phone number for patient verification.
            </p>

            <form onSubmit={handleAddEmployee}>
              <div className="form-group" style={{ marginBottom: '1rem' }}>
                <label className="form-label">Full Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Ramesh Verma"
                  value={empName}
                  onChange={(e) => setEmpName(e.target.value)}
                  className="form-control"
                />
              </div>

              <div className="form-group" style={{ marginBottom: '1rem' }}>
                <label className="form-label">Phone Number *</label>
                <input
                  type="tel"
                  required
                  placeholder="e.g. 9876543210"
                  value={empPhone}
                  onChange={(e) => setEmpPhone(e.target.value)}
                  className="form-control"
                />
              </div>

              <div className="form-group" style={{ marginBottom: '1rem' }}>
                <label className="form-label">Email Address (Optional)</label>
                <input
                  type="email"
                  placeholder="e.g. ramesh@pathology.test"
                  value={empEmail}
                  onChange={(e) => setEmpEmail(e.target.value)}
                  className="form-control"
                />
              </div>

              <div className="form-group" style={{ marginBottom: '1.5rem' }}>
                <label className="form-label">Phlebotomist Photo / Selfie URL * (Mandatory)</label>
                <input
                  type="url"
                  required
                  placeholder="https://... or /uploads/selfie.jpg"
                  value={empPhoto}
                  onChange={(e) => setEmpPhoto(e.target.value)}
                  className="form-control"
                />
              </div>

              <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end' }}>
                <button type="button" onClick={() => setShowAddEmployeeModal(false)} className="btn btn-outline">
                  Cancel
                </button>
                <button type="submit" disabled={savingEmp} className="btn btn-primary">
                  {savingEmp ? 'Saving...' : 'Register Phlebotomist'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Upload Digital Report Modal */}
      {uploadReportBookingId && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem', zIndex: 10000 }}>
          <div className="card" style={{ maxWidth: '480px', width: '100%', padding: '2rem', backgroundColor: 'white', borderRadius: '16px' }}>
            <h3 style={{ fontSize: '1.25rem', fontWeight: 800, marginBottom: '0.5rem' }}>
              Upload Certified Digital Report
            </h3>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: '1.25rem' }}>
              Attach pathology test result document (PDF / JPG / PNG).
            </p>

            <form onSubmit={handleUploadReport}>
              <div className="form-group" style={{ marginBottom: '1rem' }}>
                <label className="form-label">Report Document Title *</label>
                <input
                  type="text"
                  required
                  value={reportTitle}
                  onChange={(e) => setReportTitle(e.target.value)}
                  className="form-control"
                />
              </div>

              <div className="form-group" style={{ marginBottom: '1rem' }}>
                <label className="form-label">Select Report Document (PDF / JPG / PNG / WEBP) *</label>
                <input
                  type="file"
                  required
                  accept=".pdf,.jpg,.jpeg,.png,.webp"
                  onChange={(e) => setReportFile(e.target.files?.[0] || null)}
                  className="form-control"
                />
              </div>

              <div className="form-group" style={{ marginBottom: '1.5rem' }}>
                <label className="form-label">Pathologist Notes (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Verified by Dr. Sharma (MD Pathology)"
                  value={reportNotes}
                  onChange={(e) => setReportNotes(e.target.value)}
                  className="form-control"
                />
              </div>

              <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end' }}>
                <button type="button" onClick={() => setUploadReportBookingId(null)} className="btn btn-outline">
                  Cancel
                </button>
                <button type="submit" disabled={uploadingReport} className="btn btn-primary">
                  {uploadingReport ? 'Uploading...' : 'Publish Report to Patient'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
export default LabDashboard;
