import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Bell,
  Bike,
  Calendar,
  CheckCircle2,
  Clock,
  FlaskConical,
  HelpCircle,
  KeyRound,
  LogOut,
  MapPin,
  Navigation,
  Phone,
  RefreshCw,
  ShieldCheck,
  User,
  XCircle,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { getProviderPhotoUrl } from '../utils/photoUtils';
import { tokens } from '../theme/tokens';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Input,
  Modal,
  SkeletonCard,
  focusFirstInvalidField,
  useToast,
} from '../components/ui';

export const LabEmployeePortal: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const otpFormRef = useRef<HTMLFormElement>(null);
  const rejectFormRef = useRef<HTMLFormElement>(null);

  const [employee, setEmployee] = useState<any>(null);
  const [summary, setSummary] = useState({
    todayCollections: 0,
    pendingCollections: 0,
    activeBookings: 0,
    completedCollections: 0,
  });
  const [bookings, setBookings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [photoFailed, setPhotoFailed] = useState(false);

  const [otpModalBookingId, setOtpModalBookingId] = useState<string | null>(null);
  const [enteredOtp, setEnteredOtp] = useState('');
  const [collectionNotes, setCollectionNotes] = useState('');
  const [otpError, setOtpError] = useState('');

  const [rejectModalBookingId, setRejectModalBookingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectError, setRejectError] = useState('');

  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [processing, setProcessing] = useState(false);

  const fetchAssignedBookings = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/employee/bookings');
      if (res.data?.success) {
        setEmployee(res.data.employee || null);
        setPhotoFailed(false);
        if (res.data.summary) setSummary(res.data.summary);
        setBookings(res.data.bookings || []);
      }
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Failed to load assigned tasks.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAssignedBookings();
  }, [fetchAssignedBookings]);

  const handleAcceptBooking = async (bookingId: string) => {
    setProcessing(true);
    try {
      const res = await api.post(`/employee/bookings/${bookingId}/accept`);
      if (res.data?.success) {
        toast.success(res.data.message || 'Booking accepted.');
        await fetchAssignedBookings();
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Could not accept booking.');
    } finally {
      setProcessing(false);
    }
  };

  const handleRejectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectModalBookingId) return;
    if (!rejectReason.trim()) {
      setRejectError('Provide a reason so your lab owner can reassign immediately.');
      focusFirstInvalidField(rejectFormRef.current, ['emp-reject-reason']);
      return;
    }
    setRejectError('');
    setProcessing(true);
    try {
      const res = await api.post(`/employee/bookings/${rejectModalBookingId}/reject`, {
        reason: rejectReason.trim(),
      });
      if (res.data?.success) {
        setRejectModalBookingId(null);
        setRejectReason('');
        toast.info(res.data.message || 'Assignment rejected and lab owner notified.');
        await fetchAssignedBookings();
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to reject assignment.');
    } finally {
      setProcessing(false);
    }
  };

  const handleStartTrip = async (bookingId: string) => {
    setProcessing(true);
    try {
      const res = await api.patch(`/employee/bookings/${bookingId}/status`, { status: 'ON_THE_WAY' });
      if (res.data?.success) {
        toast.success('Status updated: You are now on the way.');
        await fetchAssignedBookings();
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to update status.');
    } finally {
      setProcessing(false);
    }
  };

  const handleConfirmCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpModalBookingId) return;
    if (!enteredOtp.trim()) {
      setOtpError('Enter the patient OTP to confirm sample collection.');
      focusFirstInvalidField(otpFormRef.current, ['emp-sample-otp']);
      return;
    }
    setOtpError('');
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
        toast.success('Blood sample collected and patient OTP verified.');
        await fetchAssignedBookings();
      }
    } catch (err: any) {
      const msg = err?.response?.data?.message || 'Invalid OTP or failed to complete collection.';
      setOtpError(msg);
      focusFirstInvalidField(otpFormRef.current, ['emp-sample-otp']);
    } finally {
      setProcessing(false);
    }
  };

  const handleConfirmLogout = async () => {
    setShowLogoutConfirm(false);
    await logout();
    navigate('/auth/login', { replace: true });
  };

  const openGoogleMaps = (addr: any) => {
    if (addr?.latitude && addr?.longitude) {
      window.open(
        `https://www.google.com/maps/dir/?api=1&destination=${addr.latitude},${addr.longitude}`,
        '_blank',
        'noopener,noreferrer'
      );
      return;
    }
    const q = [addr?.addressLine1, addr?.city, addr?.state, addr?.pincode].filter(Boolean).join(', ');
    window.open(
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q || 'Indore')}`,
      '_blank',
      'noopener,noreferrer'
    );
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
      <Card
        key={b._id}
        padding="md"
        data-testid={`employee-booking-card-${mode.toLowerCase()}`}
        style={{
          borderColor: mode === 'NEW' ? tokens.colors.primaryBorder : tokens.colors.border,
          borderWidth: mode === 'NEW' ? '1.5px' : '1px',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            flexWrap: 'wrap',
            gap: tokens.spacing[2],
            marginBottom: tokens.spacing[3],
          }}
        >
          <div>
            <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.primary }}>
              #{b.bookingNumber}
            </span>
            <h3 style={{ margin: '2px 0 0', fontSize: tokens.fontSize.base, fontWeight: 700, color: tokens.colors.text }}>
              Patient: {custName}
            </h3>
          </div>
          <Badge variant={mode === 'COMPLETED' ? 'success' : mode === 'ACTIVE' ? 'info' : 'warning'}>
            {String(b.status || '').replace(/_/g, ' ')}
          </Badge>
        </div>

        <div className="vit-grid vit-grid--2" style={{ marginBottom: tokens.spacing[3], fontSize: tokens.fontSize.sm }}>
          <Card padding="sm" style={{ backgroundColor: tokens.colors.surfaceSubtle }}>
            <div className="vit-eyebrow" style={{ marginBottom: '4px' }}>Patient address and GPS</div>
            <div style={{ display: 'flex', gap: tokens.spacing[1], color: tokens.colors.text, fontWeight: 600, fontSize: tokens.fontSize.xs }}>
              <MapPin size={14} color={tokens.colors.primary} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
              <span>
                {[addr.addressLine1, addr.landmark, addr.city, addr.pincode].filter(Boolean).join(', ') ||
                  'Home Visit Address'}
              </span>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              style={{ marginTop: tokens.spacing[2] }}
              onClick={() => openGoogleMaps(addr)}
              leftIcon={<Navigation size={13} aria-hidden="true" />}
            >
              Google Maps navigation
            </Button>
          </Card>

          <Card padding="sm" style={{ backgroundColor: tokens.colors.surfaceSubtle }}>
            <div className="vit-eyebrow" style={{ marginBottom: '4px' }}>Contact and schedule</div>
            {custPhone && (
              <div style={{ fontWeight: 700, marginBottom: '4px', fontSize: tokens.fontSize.sm }}>
                <a
                  href={`tel:${custPhone}`}
                  style={{
                    color: tokens.colors.primary,
                    textDecoration: 'none',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                >
                  <Phone size={13} color={tokens.colors.successText} aria-hidden="true" /> {custPhone}
                </a>
              </div>
            )}
            <div
              style={{
                color: tokens.colors.textSecondary,
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: tokens.fontSize.xs,
              }}
            >
              <Calendar size={13} aria-hidden="true" /> {b.bookingDate} •{' '}
              <Clock size={13} aria-hidden="true" /> {b.timeSlot?.startTime || 'Scheduled'}
            </div>
            {b.notes && (
              <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.warningText, marginTop: '4px' }}>
                Note: {b.notes}
              </div>
            )}
          </Card>
        </div>

        {Array.isArray(b.items) && b.items.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: tokens.spacing[2], marginBottom: tokens.spacing[3] }}>
            {b.items.map((it: any, idx: number) => (
              <Badge
                key={idx}
                variant="info"
                hideIcon
                icon={<FlaskConical size={12} aria-hidden="true" />}
              >
                {it.name || it.serviceName || 'Blood Test'}
              </Badge>
            ))}
          </div>
        )}

        {!isRestricted && mode === 'NEW' && (
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
            <Button
              type="button"
              variant="danger"
              size="sm"
              disabled={processing}
              onClick={() => {
                setRejectModalBookingId(b._id);
                setRejectReason('');
                setRejectError('');
              }}
              leftIcon={<XCircle size={15} aria-hidden="true" />}
            >
              Reject assignment
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              loading={processing}
              onClick={() => handleAcceptBooking(b._id)}
              leftIcon={<CheckCircle2 size={15} aria-hidden="true" />}
            >
              Accept booking
            </Button>
          </div>
        )}

        {!isRestricted && mode === 'ACTIVE' && (
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
            {b.status === 'ASSIGNED' && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                loading={processing}
                onClick={() => handleStartTrip(b._id)}
                leftIcon={<Bike size={15} aria-hidden="true" />}
              >
                Start trip (On the way)
              </Button>
            )}
            {b.status === 'ON_THE_WAY' && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                style={{ backgroundColor: tokens.colors.success, borderColor: tokens.colors.success }}
                disabled={processing}
                onClick={() => {
                  setOtpModalBookingId(b._id);
                  setEnteredOtp('');
                  setCollectionNotes('');
                  setOtpError('');
                }}
                leftIcon={<KeyRound size={15} aria-hidden="true" />}
              >
                Complete sample collection (OTP)
              </Button>
            )}
          </div>
        )}
      </Card>
    );
  };

  return (
    <div className="vit-page" style={{ maxWidth: '1040px' }}>
      {/* Header */}
      <Card
        padding="md"
        data-testid="lab-employee-dashboard-header"
        style={{
          marginBottom: tokens.spacing[4],
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: tokens.spacing[4],
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[4], flexWrap: 'wrap' }}>
          <div
            style={{
              width: '68px',
              height: '68px',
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
            {empPhoto && !photoFailed ? (
              <img
                src={empPhoto}
                alt={displayName}
                onError={() => setPhotoFailed(true)}
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
            ) : (
              <strong style={{ fontSize: tokens.fontSize.xl, color: tokens.colors.primary }}>
                {displayName.charAt(0).toUpperCase()}
              </strong>
            )}
          </div>

          <div>
            <h1 className="vit-h1" style={{ fontSize: tokens.fontSize.xl }}>
              Welcome, {displayName}
            </h1>
            <div style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, color: tokens.colors.primary, marginTop: '2px' }}>
              {employee?.employeeId || 'VIT-LAB'} • {employee?.labName || 'Diagnostic Laboratory'}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], marginTop: tokens.spacing[1], flexWrap: 'wrap' }}>
              <span style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textSecondary, fontWeight: 600 }}>
                {employee?.professionalCategory || 'Phlebotomist'}
              </span>
              <Badge
                variant={isVerified ? 'success' : 'warning'}
                hideIcon
                icon={<ShieldCheck size={12} aria-hidden="true" />}
              >
                {employee?.verificationStatus || 'PENDING_VERIFICATION'}
              </Badge>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={fetchAssignedBookings}
            leftIcon={<RefreshCw size={14} aria-hidden="true" />}
          >
            Refresh
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => navigate('/employee/profile')}
            leftIcon={<User size={14} aria-hidden="true" />}
          >
            My profile
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => navigate('/employee/notifications')}
            leftIcon={<Bell size={14} aria-hidden="true" />}
          >
            Notifications
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => navigate('/employee/help-support')}
            leftIcon={<HelpCircle size={14} aria-hidden="true" />}
          >
            Help and support
          </Button>
          <Button
            type="button"
            variant="danger"
            size="sm"
            onClick={() => setShowLogoutConfirm(true)}
            leftIcon={<LogOut size={14} aria-hidden="true" />}
          >
            Logout
          </Button>
        </div>
      </Card>

      {isRestricted && (
        <Card
          padding="md"
          data-testid="employee-restriction-banner"
          style={{
            backgroundColor: tokens.colors.warningBg,
            borderColor: tokens.colors.warningBorder,
            color: tokens.colors.warningText,
            marginBottom: tokens.spacing[4],
            display: 'flex',
            alignItems: 'center',
            gap: tokens.spacing[3],
            fontSize: tokens.fontSize.sm,
            fontWeight: 600,
          }}
        >
          <AlertTriangle size={20} style={{ flexShrink: 0 }} aria-hidden="true" />
          <div>
            {employee?.verificationStatus !== 'VERIFIED'
              ? `Verification status is ${employee?.verificationStatus}. Sample collection actions unlock after Vitlojas admin verifies your credentials.`
              : 'Your Lab Employee account is inactive or suspended. Contact your lab owner or Vitlojas support.'}
          </div>
        </Card>
      )}

      {/* 4 KPI Cards */}
      <div className="provider-kpi-grid-4" style={{ marginBottom: tokens.spacing[6] }}>
        <Card padding="md" style={{ backgroundColor: tokens.colors.primaryLight, borderColor: tokens.colors.primaryBorder }}>
          <div className="vit-eyebrow">Today&apos;s collections</div>
          <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, color: tokens.colors.primary, marginTop: '4px' }}>
            {summary.todayCollections}
          </div>
        </Card>
        <Card padding="md" style={{ backgroundColor: tokens.colors.warningBg, borderColor: tokens.colors.warningBorder }}>
          <div className="vit-eyebrow">Pending collections</div>
          <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, color: tokens.colors.warningText, marginTop: '4px' }}>
            {summary.pendingCollections}
          </div>
        </Card>
        <Card padding="md" style={{ backgroundColor: tokens.colors.infoBg, borderColor: tokens.colors.infoBorder }}>
          <div className="vit-eyebrow">Active bookings</div>
          <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, color: tokens.colors.infoText, marginTop: '4px' }}>
            {summary.activeBookings}
          </div>
        </Card>
        <Card padding="md" style={{ backgroundColor: tokens.colors.successBg, borderColor: tokens.colors.successBorder }}>
          <div className="vit-eyebrow">Completed collections</div>
          <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, color: tokens.colors.successText, marginTop: '4px' }}>
            {summary.completedCollections}
          </div>
        </Card>
      </div>

      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[3] }}>
          <SkeletonCard lines={3} />
          <SkeletonCard lines={3} />
        </div>
      ) : error ? (
        <EmptyState
          variant="error"
          title="Could not load assigned collections"
          description={error}
          actionLabel="Try again"
          onAction={fetchAssignedBookings}
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[6] }}>
          <section>
            <h2 className="vit-h2" style={{ marginBottom: tokens.spacing[3] }}>
              New assigned bookings ({newAssignedBookings.length})
            </h2>
            {newAssignedBookings.length === 0 ? (
              <EmptyState
                variant="empty"
                title="No new assignments"
                description="No new sample collection assignments awaiting your response."
              />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[3] }}>
                {newAssignedBookings.map((b) => renderBookingCard(b, 'NEW'))}
              </div>
            )}
          </section>

          <section>
            <h2 className="vit-h2" style={{ marginBottom: tokens.spacing[3] }}>
              Active sample collections ({activeBookings.length})
            </h2>
            {activeBookings.length === 0 ? (
              <EmptyState
                variant="empty"
                icon={<FlaskConical size={24} aria-hidden="true" />}
                title="No active sample collections"
                description="Accepted sample collections appear here once active."
              />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[3] }}>
                {activeBookings.map((b) => renderBookingCard(b, 'ACTIVE'))}
              </div>
            )}
          </section>

          <section>
            <h2 className="vit-h2" style={{ marginBottom: tokens.spacing[3] }}>
              Completed collections ({completedBookings.length})
            </h2>
            {completedBookings.length === 0 ? (
              <EmptyState
                variant="empty"
                title="No completed collections yet"
                description="Completed sample collections will appear here."
              />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[3] }}>
                {completedBookings.map((b) => renderBookingCard(b, 'COMPLETED'))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Reject Assignment Modal */}
      <Modal
        open={Boolean(rejectModalBookingId)}
        onClose={() => !processing && setRejectModalBookingId(null)}
        title="Reject assignment"
        description="Provide a reason so your lab owner can reassign another verified phlebotomist immediately"
        size="sm"
      >
        <form
          ref={rejectFormRef}
          noValidate
          onSubmit={handleRejectSubmit}
          style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}
        >
          <div className="ui-field">
            <label htmlFor="emp-reject-reason" className="ui-label">
              Reason
              <span className="ui-label__req" aria-hidden="true"> *</span>
            </label>
            <textarea
              id="emp-reject-reason"
              rows={3}
              value={rejectReason}
              onChange={(e) => {
                setRejectReason(e.target.value);
                if (rejectError) setRejectError('');
              }}
              placeholder="e.g. Currently on another collection in a different area"
              aria-invalid={rejectError ? 'true' : undefined}
              className={`ui-input${rejectError ? ' ui-input--error' : ''}`}
              style={{ minHeight: '96px', height: 'auto', padding: tokens.spacing[3], resize: 'vertical' }}
            />
            {rejectError && (
              <div role="alert" className="ui-field-error">
                {rejectError}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: tokens.spacing[2] }}>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setRejectModalBookingId(null)}
              disabled={processing}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="danger"
              size="sm"
              loading={processing}
              loadingText="Submitting..."
            >
              Confirm reject
            </Button>
          </div>
        </form>
      </Modal>

      {/* Patient OTP Completion Modal */}
      <Modal
        open={Boolean(otpModalBookingId)}
        onClose={() => !processing && setOtpModalBookingId(null)}
        title="Confirm blood sample collection"
        description="Enter the 4-digit OTP shared by the patient to complete collection"
        size="sm"
      >
        <form
          ref={otpFormRef}
          noValidate
          onSubmit={handleConfirmCollection}
          style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}
        >
          <Input
            id="emp-sample-otp"
            label="4-digit patient OTP"
            type="text"
            inputMode="numeric"
            maxLength={6}
            required
            autoFocus
            value={enteredOtp}
            onChange={(e) => {
              setEnteredOtp(e.target.value.replace(/\D/g, ''));
              if (otpError) setOtpError('');
            }}
            placeholder="0000"
            error={otpError}
            style={{
              fontSize: tokens.fontSize.lg,
              fontWeight: 700,
              letterSpacing: '0.25em',
              textAlign: 'center',
            }}
          />

          <Input
            label="Collection notes (optional)"
            type="text"
            value={collectionNotes}
            onChange={(e) => setCollectionNotes(e.target.value)}
            placeholder="Collection notes (optional)"
          />

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: tokens.spacing[2] }}>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setOtpModalBookingId(null)}
              disabled={processing}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              style={{ backgroundColor: tokens.colors.success, borderColor: tokens.colors.success }}
              loading={processing}
              loadingText="Verifying..."
            >
              Confirm sample collected
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={showLogoutConfirm}
        onClose={() => setShowLogoutConfirm(false)}
        onConfirm={handleConfirmLogout}
        title="Logout of employee account?"
        message="Are you sure you want to log out of your field phlebotomist portal?"
        confirmLabel="Logout"
        cancelLabel="Stay signed in"
        confirmVariant="danger"
      />
    </div>
  );
};

export default LabEmployeePortal;
