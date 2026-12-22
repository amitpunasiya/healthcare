import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { getProviderPhotoUrl } from '../utils/photoUtils';
import {
  Bike,
  MapPin,
  Phone,
  Clock,
  Calendar,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  FlaskConical,
  KeyRound,
  Navigation,
  Bell,
  User,
  HelpCircle,
  LogOut,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';

export const LabEmployeePortal: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [employee, setEmployee] = useState<any>(null);
  const [summary, setSummary] = useState({ todayCollections: 0, pendingCollections: 0, activeBookings: 0, completedCollections: 0 });
  const [bookings, setBookings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // OTP Modal
  const [otpModalBookingId, setOtpModalBookingId] = useState<string | null>(null);
  const [enteredOtp, setEnteredOtp] = useState('');
  const [collectionNotes, setCollectionNotes] = useState('');

  // Reject Modal
  const [rejectModalBookingId, setRejectModalBookingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const [processing, setProcessing] = useState(false);

  const fetchAssignedBookings = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/employee/bookings');
      if (res.data?.success) {
        setEmployee(res.data.employee || null);
        if (res.data.summary) setSummary(res.data.summary);
        setBookings(res.data.bookings || []);
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to load assigned tasks');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAssignedBookings();
  }, []);

  const flashSuccess = (msg: string) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(''), 4500);
  };

  const handleAcceptBooking = async (bookingId: string) => {
    setProcessing(true);
    try {
      const res = await api.post(`/employee/bookings/${bookingId}/accept`);
      if (res.data?.success) {
        flashSuccess(res.data.message || 'Booking accepted!');
        await fetchAssignedBookings();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Could not accept booking');
    } finally {
      setProcessing(false);
    }
  };

  const handleRejectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectModalBookingId || !rejectReason.trim()) return;
    setProcessing(true);
    try {
      const res = await api.post(`/employee/bookings/${rejectModalBookingId}/reject`, {
        reason: rejectReason.trim(),
      });
      if (res.data?.success) {
        setRejectModalBookingId(null);
        setRejectReason('');
        flashSuccess(res.data.message || 'Assignment rejected and Lab Owner notified.');
        await fetchAssignedBookings();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to reject assignment');
    } finally {
      setProcessing(false);
    }
  };

  const handleStartTrip = async (bookingId: string) => {
    setProcessing(true);
    try {
      const res = await api.patch(`/employee/bookings/${bookingId}/status`, { status: 'ON_THE_WAY' });
      if (res.data?.success) {
        flashSuccess('Status updated: You are now On The Way to the patient location.');
        await fetchAssignedBookings();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to update status');
    } finally {
      setProcessing(false);
    }
  };

  const handleConfirmCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpModalBookingId || !enteredOtp.trim()) return;
    setProcessing(true);
    try {
      const res = await api.patch(`/employee/bookings/${otpModalBookingId}/status`, {
        status: 'SAMPLE_COLLECTED',
        otp: enteredOtp.trim(),
        notes: collectionNotes.trim(),
      });
      if (res.data?.success) {
        setOtpModalBookingId(null);
        setEnteredOtp('');
        setCollectionNotes('');
        flashSuccess('Blood sample collected and patient OTP verified!');
        await fetchAssignedBookings();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Invalid OTP or failed to complete collection.');
    } finally {
      setProcessing(false);
    }
  };

  const handleLogout = async () => {
    if (!window.confirm('Are you sure you want to logout?')) return;
    await logout();
    navigate('/auth/login', { replace: true });
  };

  const openGoogleMaps = (addr: any) => {
    if (addr?.latitude && addr?.longitude) {
      window.open(`https://www.google.com/maps/dir/?api=1&destination=${addr.latitude},${addr.longitude}`, '_blank', 'noopener,noreferrer');
      return;
    }
    const q = [addr?.addressLine1, addr?.city, addr?.state, addr?.pincode].filter(Boolean).join(', ');
    window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q || 'Indore')}`, '_blank', 'noopener,noreferrer');
  };

  const displayName = employee?.fullName || user?.fullName || 'Lab Employee';
  const empPhoto = getProviderPhotoUrl(employee?.photo || user?.photo);
  const isVerified = employee?.verificationStatus === 'VERIFIED';
  const isRestricted = employee && (!isVerified || !employee.isActive || employee.isSuspended);

  const newAssignedBookings = bookings.filter(
    (b) => b.status === 'ASSIGNED' && b.employeeAcceptanceStatus !== 'ACCEPTED'
  );
  const activeBookings = bookings.filter(
    (b) =>
      (b.status === 'ASSIGNED' && b.employeeAcceptanceStatus === 'ACCEPTED') ||
      ['ON_THE_WAY', 'ACCEPTED', 'IN_PROGRESS'].includes(b.status)
  );
  const completedBookings = bookings.filter((b) =>
    ['SAMPLE_COLLECTED', 'REPORTS_PENDING', 'COMPLETED', 'PAID'].includes(b.status)
  );

  const renderBookingCard = (b: any, mode: 'NEW' | 'ACTIVE' | 'COMPLETED') => {
    const addr = b.serviceAddress || {};
    const custName = b.customerDetails?.name || b.customerId?.fullName || 'Patient';
    const custPhone = b.customerDetails?.phone || b.customerId?.phone || '';

    return (
      <div
        key={b._id}
        data-testid={`employee-booking-card-${mode.toLowerCase()}`}
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '14px',
          border: mode === 'NEW' ? '1.5px solid #93c5fd' : '1px solid #e2e8f0',
          padding: '1.2rem',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.75rem' }}>
          <div>
            <span style={{ fontSize: '0.76rem', fontWeight: 800, color: '#0284c7' }}>#{b.bookingNumber}</span>
            <h3 style={{ margin: '0.15rem 0 0', fontSize: '1.08rem', fontWeight: 900, color: '#0f172a' }}>
              Patient: {custName}
            </h3>
          </div>
          <span
            style={{
              fontSize: '0.72rem',
              fontWeight: 800,
              padding: '0.22rem 0.65rem',
              borderRadius: '999px',
              backgroundColor: mode === 'COMPLETED' ? '#dcfce7' : mode === 'ACTIVE' ? '#e0f2fe' : '#fef3c7',
              color: mode === 'COMPLETED' ? '#15803d' : mode === 'ACTIVE' ? '#0369a1' : '#b45309',
            }}
          >
            {String(b.status || '').replace(/_/g, ' ')}
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem', marginBottom: '0.85rem', fontSize: '0.84rem' }}>
          <div style={{ backgroundColor: '#f8fafc', padding: '0.75rem', borderRadius: '10px' }}>
            <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#64748b', marginBottom: '3px' }}>PATIENT ADDRESS &amp; GPS</div>
            <div style={{ display: 'flex', gap: '0.35rem', color: '#0f172a', fontWeight: 600 }}>
              <MapPin size={15} color="#0284c7" style={{ flexShrink: 0, marginTop: '2px' }} />
              <span>{[addr.addressLine1, addr.landmark, addr.city, addr.pincode].filter(Boolean).join(', ') || 'Home Visit Address'}</span>
            </div>
            <button
              type="button"
              onClick={() => openGoogleMaps(addr)}
              className="btn btn-outline btn-sm"
              style={{ marginTop: '0.5rem', fontSize: '0.74rem', padding: '0.25rem 0.6rem', display: 'inline-flex', alignItems: 'center', gap: '4px', backgroundColor: '#ffffff' }}
            >
              <Navigation size={13} color="#0284c7" /> Google Maps Navigation
            </button>
          </div>

          <div style={{ backgroundColor: '#f8fafc', padding: '0.75rem', borderRadius: '10px' }}>
            <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#64748b', marginBottom: '3px' }}>CONTACT &amp; SCHEDULE</div>
            {custPhone && (
              <div style={{ fontWeight: 800, marginBottom: '4px' }}>
                <a href={`tel:${custPhone}`} style={{ color: '#0369a1', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <Phone size={14} color="#16a34a" /> {custPhone}
                </a>
              </div>
            )}
            <div style={{ color: '#475569', display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.8rem' }}>
              <Calendar size={13} /> {b.bookingDate} • <Clock size={13} /> {b.timeSlot?.startTime || 'Scheduled'}
            </div>
            {b.notes && (
              <div style={{ fontSize: '0.76rem', color: '#b45309', marginTop: '4px', fontStyle: 'italic' }}>
                Patient Instructions: {b.notes}
              </div>
            )}
          </div>
        </div>

        {/* Blood Tests List */}
        {Array.isArray(b.items) && b.items.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '0.85rem' }}>
            {b.items.map((it: any, idx: number) => (
              <span key={idx} style={{ fontSize: '0.76rem', backgroundColor: '#eff6ff', color: '#1e40af', border: '1px solid #bfdbfe', padding: '0.2rem 0.55rem', borderRadius: '8px', fontWeight: 700 }}>
                🩸 {it.name || it.serviceName || 'Blood Test'}
              </span>
            ))}
          </div>
        )}

        {/* Workflow Actions */}
        {!isRestricted && mode === 'NEW' && (
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              disabled={processing}
              onClick={() => {
                setRejectModalBookingId(b._id);
                setRejectReason('');
              }}
              className="btn btn-outline btn-sm"
              style={{ color: '#dc2626', borderColor: '#fca5a5', display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 800 }}
            >
              <XCircle size={15} /> Reject Assignment
            </button>
            <button
              type="button"
              disabled={processing}
              onClick={() => handleAcceptBooking(b._id)}
              className="btn btn-primary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 800 }}
            >
              <CheckCircle2 size={15} /> Accept Booking
            </button>
          </div>
        )}

        {!isRestricted && mode === 'ACTIVE' && (
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', flexWrap: 'wrap' }}>
            {b.status === 'ASSIGNED' && (
              <button
                type="button"
                disabled={processing}
                onClick={() => handleStartTrip(b._id)}
                className="btn btn-primary btn-sm"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 800 }}
              >
                <Bike size={15} /> Start Trip (On The Way)
              </button>
            )}
            {b.status === 'ON_THE_WAY' && (
              <button
                type="button"
                disabled={processing}
                onClick={() => setOtpModalBookingId(b._id)}
                className="btn btn-primary btn-sm"
                style={{ backgroundColor: '#16a34a', borderColor: '#16a34a', display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 800 }}
              >
                <KeyRound size={15} /> Complete Sample Collection (OTP)
              </button>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div style={{ backgroundColor: '#f8fafc', minHeight: 'calc(100vh - 64px)', padding: '1.5rem 1rem 4rem' }}>
      <div className="container" style={{ maxWidth: '1040px', padding: 0 }}>
        {/* Dedicated Lab Employee Header */}
        <div
          data-testid="lab-employee-dashboard-header"
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '18px',
            border: '1px solid #e2e8f0',
            padding: '1.4rem',
            marginBottom: '1.25rem',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '1rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
            <div style={{ width: '68px', height: '68px', borderRadius: '50%', overflow: 'hidden', border: '3px solid #0284c7', backgroundColor: '#e0f2fe', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              {empPhoto ? (
                <img src={empPhoto} alt={displayName} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                <strong style={{ fontSize: '1.6rem', color: '#0369a1' }}>{displayName.charAt(0).toUpperCase()}</strong>
              )}
            </div>
            <div>
              <h1 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 900, color: '#0f172a' }}>
                Welcome, {displayName}
              </h1>
              <div style={{ fontSize: '0.86rem', fontWeight: 800, color: '#0284c7', marginTop: '0.15rem' }}>
                {employee?.employeeId || 'VIT-LAB'} • {employee?.labName || 'Diagnostic Laboratory'}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.3rem', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.76rem', color: '#475569', fontWeight: 700 }}>
                  {employee?.professionalCategory || 'Phlebotomist'}
                </span>
                <span
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: 800,
                    padding: '0.16rem 0.55rem',
                    borderRadius: '999px',
                    backgroundColor: isVerified ? '#dcfce7' : '#fef3c7',
                    color: isVerified ? '#15803d' : '#b45309',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '3px',
                  }}
                >
                  <ShieldCheck size={12} /> {employee?.verificationStatus || 'PENDING_VERIFICATION'}
                </span>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
            <button type="button" onClick={fetchAssignedBookings} className="btn btn-outline btn-sm" style={{ backgroundColor: '#ffffff' }}>
              <RefreshCw size={14} /> Refresh
            </button>
            <button type="button" onClick={() => navigate('/employee/profile')} className="btn btn-outline btn-sm" style={{ backgroundColor: '#ffffff', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              <User size={14} /> My Profile
            </button>
            <button type="button" onClick={() => navigate('/employee/notifications')} className="btn btn-outline btn-sm" style={{ backgroundColor: '#ffffff', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              <Bell size={14} /> Notifications
            </button>
            <button type="button" onClick={() => navigate('/employee/help-support')} className="btn btn-outline btn-sm" style={{ backgroundColor: '#ffffff', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              <HelpCircle size={14} /> Help &amp; Support
            </button>
            <button type="button" onClick={handleLogout} className="btn btn-outline btn-sm" style={{ backgroundColor: '#fef2f2', color: '#dc2626', borderColor: '#fecaca', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              <LogOut size={14} /> Logout
            </button>
          </div>
        </div>

        {/* Restriction Banner if Pending Verification or Inactive */}
        {isRestricted && (
          <div
            data-testid="employee-restriction-banner"
            style={{
              backgroundColor: '#fffbeb',
              border: '1.5px solid #fcd34d',
              color: '#92400e',
              padding: '1rem 1.2rem',
              borderRadius: '14px',
              marginBottom: '1.25rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.75rem',
              fontSize: '0.88rem',
              fontWeight: 700,
            }}
          >
            <AlertTriangle size={20} color="#d97706" style={{ flexShrink: 0 }} />
            <div>
              {employee?.verificationStatus !== 'VERIFIED'
                ? `Your account verification status is ${employee?.verificationStatus}. Booking acceptance and sample collection actions are restricted until Vitlojas Admin verifies your credentials.`
                : 'Your Lab Employee account is currently inactive or suspended. Contact your Lab Owner or Vitlojas Admin.'}
            </div>
          </div>
        )}

        {successMsg && (
          <div style={{ backgroundColor: '#dcfce7', border: '1px solid #86efac', color: '#166534', padding: '0.85rem 1.2rem', borderRadius: '12px', marginBottom: '1rem', fontWeight: 700 }}>
            {successMsg}
          </div>
        )}
        {error && (
          <div style={{ backgroundColor: '#fee2e2', border: '1px solid #fca5a5', color: '#991b1b', padding: '0.85rem 1.2rem', borderRadius: '12px', marginBottom: '1rem', fontWeight: 700 }}>
            {error}
          </div>
        )}

        {/* 4 Dashboard KPI Cards */}
        <div className="provider-kpi-grid-4" style={{ marginBottom: '1.5rem' }}>
          <div style={{ backgroundColor: '#eff6ff', border: '1.5px solid #bfdbfe', borderRadius: '14px', padding: '1rem' }}>
            <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#1d4ed8' }}>TODAY&apos;S COLLECTIONS</div>
            <div style={{ fontSize: '1.65rem', fontWeight: 900, color: '#1e3a8a', marginTop: '4px' }}>{summary.todayCollections}</div>
          </div>
          <div style={{ backgroundColor: '#fffbeb', border: '1.5px solid #fde68a', borderRadius: '14px', padding: '1rem' }}>
            <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#b45309' }}>PENDING COLLECTIONS</div>
            <div style={{ fontSize: '1.65rem', fontWeight: 900, color: '#78350f', marginTop: '4px' }}>{summary.pendingCollections}</div>
          </div>
          <div style={{ backgroundColor: '#f0f9ff', border: '1.5px solid #bae6fd', borderRadius: '14px', padding: '1rem' }}>
            <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#0369a1' }}>ACTIVE BOOKINGS</div>
            <div style={{ fontSize: '1.65rem', fontWeight: 900, color: '#0c4a6e', marginTop: '4px' }}>{summary.activeBookings}</div>
          </div>
          <div style={{ backgroundColor: '#f0fdf4', border: '1.5px solid #bbf7d0', borderRadius: '14px', padding: '1rem' }}>
            <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#15803d' }}>COMPLETED COLLECTIONS</div>
            <div style={{ fontSize: '1.65rem', fontWeight: 900, color: '#14532d', marginTop: '4px' }}>{summary.completedCollections}</div>
          </div>
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: '3rem', color: '#64748b' }}>Loading your assigned collections...</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            {/* Section 1: New Assigned Bookings */}
            <section>
              <h2 style={{ fontSize: '1.1rem', fontWeight: 900, color: '#0f172a', marginBottom: '0.75rem' }}>
                New Assigned Bookings ({newAssignedBookings.length})
              </h2>
              {newAssignedBookings.length === 0 ? (
                <div style={{ backgroundColor: '#ffffff', borderRadius: '14px', border: '1px dashed #cbd5e1', padding: '1.5rem', textAlign: 'center', color: '#64748b', fontSize: '0.88rem' }}>
                  No new assignments awaiting your response.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                  {newAssignedBookings.map((b) => renderBookingCard(b, 'NEW'))}
                </div>
              )}
            </section>

            {/* Section 2: Active Sample Collections */}
            <section>
              <h2 style={{ fontSize: '1.1rem', fontWeight: 900, color: '#0f172a', marginBottom: '0.75rem' }}>
                Active Sample Collections ({activeBookings.length})
              </h2>
              {activeBookings.length === 0 ? (
                <div style={{ backgroundColor: '#ffffff', borderRadius: '14px', border: '1px dashed #cbd5e1', padding: '1.5rem', textAlign: 'center', color: '#64748b', fontSize: '0.88rem' }}>
                  <FlaskConical size={24} color="#94a3b8" style={{ margin: '0 auto 0.4rem' }} />
                  <div>No active sample collections in progress.</div>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                  {activeBookings.map((b) => renderBookingCard(b, 'ACTIVE'))}
                </div>
              )}
            </section>

            {/* Section 3: Completed Collections */}
            <section>
              <h2 style={{ fontSize: '1.1rem', fontWeight: 900, color: '#0f172a', marginBottom: '0.75rem' }}>
                Completed Collections ({completedBookings.length})
              </h2>
              {completedBookings.length === 0 ? (
                <div style={{ backgroundColor: '#ffffff', borderRadius: '14px', border: '1px dashed #cbd5e1', padding: '1.5rem', textAlign: 'center', color: '#64748b', fontSize: '0.88rem' }}>
                  Completed sample collections will appear here.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                  {completedBookings.map((b) => renderBookingCard(b, 'COMPLETED'))}
                </div>
              )}
            </section>
          </div>
        )}
      </div>

      {/* Reject Assignment Modal */}
      {rejectModalBookingId && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15,23,42,0.6)', zIndex: 2200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }} onClick={() => setRejectModalBookingId(null)}>
          <div onClick={(e) => e.stopPropagation()} style={{ backgroundColor: '#ffffff', borderRadius: '16px', padding: '1.5rem', width: '100%', maxWidth: '420px' }}>
            <h3 style={{ margin: '0 0 0.5rem', fontSize: '1.1rem', fontWeight: 900 }}>Reject Assignment</h3>
            <p style={{ fontSize: '0.84rem', color: '#64748b', marginBottom: '0.9rem' }}>
              Provide a reason so your Lab Owner can reassign another verified phlebotomist immediately.
            </p>
            <form onSubmit={handleRejectSubmit}>
              <textarea
                rows={3}
                className="form-input"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="e.g. Currently on another collection in a different area"
                required
                style={{ width: '100%', marginBottom: '1rem' }}
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button type="button" onClick={() => setRejectModalBookingId(null)} className="btn btn-outline btn-sm">Cancel</button>
                <button type="submit" disabled={processing || !rejectReason.trim()} className="btn btn-sm" style={{ backgroundColor: '#dc2626', color: '#ffffff', border: 'none', fontWeight: 800 }}>
                  {processing ? 'Submitting...' : 'Confirm Reject'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Patient OTP Completion Modal */}
      {otpModalBookingId && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15,23,42,0.6)', zIndex: 2200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }} onClick={() => setOtpModalBookingId(null)}>
          <div onClick={(e) => e.stopPropagation()} style={{ backgroundColor: '#ffffff', borderRadius: '16px', padding: '1.5rem', width: '100%', maxWidth: '420px' }}>
            <h3 style={{ margin: '0 0 0.5rem', fontSize: '1.1rem', fontWeight: 900 }}>Confirm Blood Sample Collection</h3>
            <p style={{ fontSize: '0.84rem', color: '#64748b', marginBottom: '0.9rem' }}>
              Enter the 4-digit OTP shared by the patient to complete sample collection.
            </p>
            <form onSubmit={handleConfirmCollection}>
              <input
                type="text"
                maxLength={6}
                className="form-input"
                value={enteredOtp}
                onChange={(e) => setEnteredOtp(e.target.value.replace(/\D/g, ''))}
                placeholder="Enter 4-digit Patient OTP"
                required
                style={{ width: '100%', marginBottom: '0.75rem', fontSize: '1.1rem', fontWeight: 800, letterSpacing: '3px', textAlign: 'center' }}
              />
              <input
                type="text"
                className="form-input"
                value={collectionNotes}
                onChange={(e) => setCollectionNotes(e.target.value)}
                placeholder="Collection notes (optional)"
                style={{ width: '100%', marginBottom: '1rem' }}
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button type="button" onClick={() => setOtpModalBookingId(null)} className="btn btn-outline btn-sm">Cancel</button>
                <button type="submit" disabled={processing || !enteredOtp.trim()} className="btn btn-primary btn-sm" style={{ backgroundColor: '#16a34a', borderColor: '#16a34a', fontWeight: 800 }}>
                  {processing ? 'Verifying...' : 'Confirm Sample Collected'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
