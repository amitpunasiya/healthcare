import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  Calendar,
  CheckCheck,
  CheckCircle,
  Clock,
  MapPin,
  Play,
  Repeat,
  XCircle,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Booking } from '../types';
import { StatusBadge } from '../components/StatusBadge';
import { tokens } from '../theme/tokens';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Modal,
  SkeletonCard,
  focusFirstInvalidField,
  useToast,
} from '../components/ui';

export const ClinicBookingsPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const rejectFormRef = useRef<HTMLFormElement>(null);

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [selectedFilter, setSelectedFilter] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [rejectingBookingId, setRejectingBookingId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState<string>('Clinic schedule fully booked');
  const [rejectionError, setRejectionError] = useState<string>('');
  const [processing, setProcessing] = useState(false);

  const fetchClinicBookings = useCallback(async () => {
    setErrorMsg(null);
    try {
      const res = await api.get('/bookings/clinic');
      if (res.data.success) {
        setBookings(res.data.bookings || []);
      }
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || 'Unable to load clinic bookings. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchClinicBookings();
  }, [fetchClinicBookings]);

  const handleAccept = async (id: string) => {
    setProcessing(true);
    try {
      const res = await api.patch(`/bookings/${id}/accept`);
      if (res.data.success) {
        toast.success('Appointment accepted.');
        fetchClinicBookings();
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Accept booking failed.');
    } finally {
      setProcessing(false);
    }
  };

  const handleRejectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectingBookingId) return;
    if (!rejectionReason.trim()) {
      setRejectionError('Enter a reason for declining this clinic appointment.');
      focusFirstInvalidField(rejectFormRef.current, ['clinic-reject-reason']);
      return;
    }
    setRejectionError('');
    setProcessing(true);
    try {
      const res = await api.patch(`/bookings/${rejectingBookingId}/reject`, {
        rejectionReason: rejectionReason.trim(),
      });
      if (res.data.success) {
        toast.info('Appointment declined.');
        setRejectingBookingId(null);
        fetchClinicBookings();
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Rejection failed.');
    } finally {
      setProcessing(false);
    }
  };

  const handleStartService = async (id: string) => {
    setProcessing(true);
    try {
      const res = await api.patch(`/bookings/${id}/start`);
      if (res.data.success) {
        toast.success('Appointment marked in progress.');
        fetchClinicBookings();
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to start appointment.');
    } finally {
      setProcessing(false);
    }
  };

  const handleCompleteService = async (id: string) => {
    setProcessing(true);
    try {
      const res = await api.patch(`/bookings/${id}/complete`);
      if (res.data.success) {
        toast.success('Appointment marked completed.');
        fetchClinicBookings();
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to complete appointment.');
    } finally {
      setProcessing(false);
    }
  };

  const filteredBookings = bookings.filter((b) => {
    if (selectedFilter === 'ALL') return true;
    if (selectedFilter === 'NEW_PENDING') return b.status === 'PENDING';
    return b.status === selectedFilter;
  });

  const pendingCount = bookings.filter((b) => b.status === 'PENDING').length;
  const acceptedCount = bookings.filter((b) => b.status === 'ACCEPTED').length;
  const inProgressCount = bookings.filter((b) => b.status === 'IN_PROGRESS').length;

  const filterTabs = [
    { id: 'ALL', label: `All (${bookings.length})` },
    { id: 'NEW_PENDING', label: pendingCount > 0 ? `Requests needed (${pendingCount})` : 'Requests needed' },
    { id: 'ACCEPTED', label: `Confirmed (${acceptedCount})` },
    { id: 'IN_PROGRESS', label: `In progress (${inProgressCount})` },
    { id: 'COMPLETED', label: 'Completed' },
    { id: 'REJECTED', label: 'Rejected' },
    { id: 'CANCELLED', label: 'Cancelled' },
  ];

  return (
    <div className="vit-page">
      {/* Header */}
      <div className="vit-page-header" style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[3] }}>
        <button
          type="button"
          className="ui-icon-btn"
          aria-label="Back to clinic dashboard"
          onClick={() => navigate('/clinic/dashboard')}
        >
          <ArrowLeft size={18} aria-hidden="true" />
        </button>
        <div
          style={{
            width: '44px',
            height: '44px',
            borderRadius: tokens.radius.md,
            backgroundColor: tokens.colors.secondaryLight,
            color: tokens.colors.secondary,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <Building2 size={22} aria-hidden="true" />
        </div>
        <div>
          <h1 className="vit-h1">Clinic Appointments and Bookings</h1>
          <p className="vit-subtitle">
            Manage appointment requests, patient check-ins, and session completions for your clinic.
          </p>
        </div>
      </div>

      {/* Unverified Warning Banner */}
      {user?.verificationStatus !== 'VERIFIED' && (
        <Card
          padding="md"
          style={{
            backgroundColor: tokens.colors.warningBg,
            borderColor: tokens.colors.warningBorder,
            marginBottom: tokens.spacing[6],
            display: 'flex',
            alignItems: 'flex-start',
            gap: tokens.spacing[3],
          }}
        >
          <AlertTriangle size={20} color={tokens.colors.warningText} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
          <div>
            <h2 style={{ margin: 0, fontSize: tokens.fontSize.sm, fontWeight: 700, color: tokens.colors.warningText }}>
              Account verification pending
            </h2>
            <p style={{ margin: '2px 0 0', fontSize: tokens.fontSize.xs, color: tokens.colors.warningText, lineHeight: 1.5 }}>
              Your clinic profile is currently under review. Viewing requests is enabled; accepting appointments requires administrative verification.
            </p>
          </div>
        </Card>
      )}

      {/* Filter Tabs */}
      <div
        role="tablist"
        aria-label="Filter clinic bookings"
        className="vit-pill-row"
        style={{
          marginBottom: tokens.spacing[6],
          paddingBottom: tokens.spacing[4],
          borderBottom: `1px solid ${tokens.colors.border}`,
        }}
      >
        {filterTabs.map((tab) => {
          const active = selectedFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSelectedFilter(tab.id)}
              style={{
                minHeight: '44px',
                padding: `${tokens.spacing[2]} ${tokens.spacing[4]}`,
                borderRadius: tokens.radius.full,
                fontSize: tokens.fontSize.sm,
                fontWeight: active ? 700 : 600,
                backgroundColor: active ? tokens.colors.secondary : tokens.colors.surfaceSubtle,
                color: active ? tokens.colors.textInverse : tokens.colors.textSecondary,
                border: `1px solid ${active ? tokens.colors.secondary : tokens.colors.border}`,
                cursor: 'pointer',
              }}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Bookings List */}
      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}>
          <SkeletonCard lines={3} />
          <SkeletonCard lines={3} />
        </div>
      ) : errorMsg ? (
        <EmptyState
          variant="error"
          title="Could not load clinic bookings"
          description={errorMsg}
          actionLabel="Try again"
          onAction={fetchClinicBookings}
        />
      ) : filteredBookings.length === 0 ? (
        <EmptyState
          variant="empty"
          icon={<Calendar size={28} aria-hidden="true" />}
          title="No matching clinic bookings"
          description="No bookings match the selected status filter."
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}>
          {filteredBookings.map((b) => (
            <Card key={b._id} padding="lg">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  flexWrap: 'wrap',
                  gap: tokens.spacing[3],
                  borderBottom: `1px solid ${tokens.colors.border}`,
                  paddingBottom: tokens.spacing[4],
                  marginBottom: tokens.spacing[4],
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], flexWrap: 'wrap', marginBottom: tokens.spacing[1] }}>
                    <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.textMuted }}>
                      REF #{b._id.substring(b._id.length - 8)}
                    </span>
                    <StatusBadge status={b.status} />
                    {(b.isRecurringParent || b.engagementType === 'REGULAR_RECURRING') && (
                      <Badge variant="info" hideIcon icon={<Repeat size={12} aria-hidden="true" />}>
                        Recurring plan
                      </Badge>
                    )}
                  </div>
                  <h2 className="vit-h2" style={{ margin: 0 }}>
                    {typeof b.serviceId === 'object' ? (b.serviceId as any).name : 'Healthcare Service'}
                  </h2>
                  <p style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, margin: '2px 0 0' }}>
                    Visit type:{' '}
                    <strong>{(b.serviceMode || b.visitType || 'CLINIC_VISIT').replace('_', ' ')}</strong>
                  </p>
                </div>

                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, color: tokens.colors.secondary }}>
                    ₹{b.pricing?.totalAmount ?? b.totalPrice ?? 0}
                  </div>
                  <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
                    Payment: <strong>{b.paymentStatus || 'PENDING'}</strong>
                  </div>
                </div>
              </div>

              {/* Details Grid */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                  gap: tokens.spacing[4],
                  marginBottom: tokens.spacing[4],
                }}
              >
                <div
                  style={{
                    backgroundColor: tokens.colors.surfaceSubtle,
                    padding: tokens.spacing[3],
                    borderRadius: tokens.radius.md,
                    border: `1px solid ${tokens.colors.border}`,
                  }}
                >
                  <div className="vit-eyebrow" style={{ marginBottom: tokens.spacing[1] }}>
                    Patient details
                  </div>
                  <div style={{ fontWeight: 700, color: tokens.colors.text, fontSize: tokens.fontSize.sm }}>
                    {b.customerDetails?.name ||
                      (typeof b.customerId === 'object' ? (b.customerId as any).name : 'Patient')}
                  </div>
                  <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, marginTop: '2px' }}>
                    Phone:{' '}
                    {b.customerDetails?.phone ||
                      (typeof b.customerId === 'object' ? (b.customerId as any).phone || 'N/A' : 'N/A')}
                  </div>
                  <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
                    Email:{' '}
                    {b.customerDetails?.email ||
                      (typeof b.customerId === 'object' ? (b.customerId as any).email : 'N/A')}
                  </div>
                </div>

                <div
                  style={{
                    backgroundColor: tokens.colors.surfaceSubtle,
                    padding: tokens.spacing[3],
                    borderRadius: tokens.radius.md,
                    border: `1px solid ${tokens.colors.border}`,
                  }}
                >
                  <div className="vit-eyebrow" style={{ marginBottom: tokens.spacing[1] }}>
                    Schedule and slot
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: tokens.spacing[2],
                      fontSize: tokens.fontSize.sm,
                      fontWeight: 600,
                      color: tokens.colors.text,
                    }}
                  >
                    <Calendar size={15} color={tokens.colors.secondary} aria-hidden="true" />
                    <span>
                      {new Date(b.bookingDate || b.scheduledDate || Date.now()).toLocaleDateString('en-IN', {
                        weekday: 'short',
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                      })}
                    </span>
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: tokens.spacing[2],
                      fontSize: tokens.fontSize.xs,
                      color: tokens.colors.textMuted,
                      marginTop: tokens.spacing[1],
                    }}
                  >
                    <Clock size={14} color={tokens.colors.secondary} aria-hidden="true" />
                    <span>
                      {b.timeSlot ? `${b.timeSlot.startTime} - ${b.timeSlot.endTime}` : b.scheduledTime || 'Scheduled'}
                    </span>
                  </div>
                </div>

                <div
                  style={{
                    backgroundColor: tokens.colors.surfaceSubtle,
                    padding: tokens.spacing[3],
                    borderRadius: tokens.radius.md,
                    border: `1px solid ${tokens.colors.border}`,
                  }}
                >
                  <div className="vit-eyebrow" style={{ marginBottom: tokens.spacing[1] }}>
                    Location and address
                  </div>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: tokens.spacing[1], fontSize: tokens.fontSize.xs, color: tokens.colors.textSecondary }}>
                    <MapPin size={14} color={tokens.colors.dangerText} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
                    <span>
                      {b.serviceAddress?.addressLine1
                        ? `${b.serviceAddress.addressLine1}, ${b.serviceAddress.city}`
                        : b.address?.street
                        ? `${b.address.street}, ${b.address.city}`
                        : 'At Clinic'}
                    </span>
                  </div>
                  {b.notes && (
                    <div
                      style={{
                        marginTop: tokens.spacing[2],
                        fontSize: tokens.fontSize.xs,
                        color: tokens.colors.warningText,
                        backgroundColor: tokens.colors.warningBg,
                        padding: tokens.spacing[2],
                        borderRadius: tokens.radius.xs,
                      }}
                    >
                      Note: &ldquo;{b.notes}&rdquo;
                    </div>
                  )}
                </div>
              </div>

              {b.status === 'REJECTED' && b.rejectionReason && (
                <div
                  style={{
                    marginBottom: tokens.spacing[4],
                    backgroundColor: tokens.colors.dangerBg,
                    border: `1px solid ${tokens.colors.dangerBorder}`,
                    padding: tokens.spacing[3],
                    borderRadius: tokens.radius.sm,
                    fontSize: tokens.fontSize.xs,
                    color: tokens.colors.dangerText,
                  }}
                >
                  <strong>Rejection reason:</strong> {b.rejectionReason}
                </div>
              )}

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
                {b.status === 'PENDING' && (
                  <>
                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      disabled={processing}
                      onClick={() => {
                        setRejectionError('');
                        setRejectingBookingId(b._id);
                      }}
                      leftIcon={<XCircle size={15} aria-hidden="true" />}
                    >
                      Reject request
                    </Button>
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      style={{ backgroundColor: tokens.colors.success, borderColor: tokens.colors.success }}
                      loading={processing}
                      disabled={user?.verificationStatus !== 'VERIFIED'}
                      title={
                        user?.verificationStatus !== 'VERIFIED'
                          ? 'Account must be verified by admin to accept appointments'
                          : ''
                      }
                      onClick={() => handleAccept(b._id)}
                      leftIcon={<CheckCircle size={15} aria-hidden="true" />}
                    >
                      Accept appointment
                    </Button>
                  </>
                )}

                {b.status === 'ACCEPTED' && (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    loading={processing}
                    onClick={() => handleStartService(b._id)}
                    leftIcon={<Play size={15} aria-hidden="true" />}
                  >
                    Mark in-progress / checked-in
                  </Button>
                )}

                {b.status === 'IN_PROGRESS' && (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    style={{ backgroundColor: tokens.colors.success, borderColor: tokens.colors.success }}
                    loading={processing}
                    onClick={() => handleCompleteService(b._id)}
                    leftIcon={<CheckCheck size={15} aria-hidden="true" />}
                  >
                    Mark completed
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Reject Modal */}
      <Modal
        open={Boolean(rejectingBookingId)}
        onClose={() => !processing && setRejectingBookingId(null)}
        title="Reject appointment request"
        description="State a reason for declining this clinic appointment. This will be shared with the patient."
        size="sm"
      >
        <form
          ref={rejectFormRef}
          noValidate
          onSubmit={handleRejectSubmit}
          style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}
        >
          <div className="ui-field">
            <label htmlFor="clinic-reject-reason" className="ui-label">
              Reason
              <span className="ui-label__req" aria-hidden="true"> *</span>
            </label>
            <textarea
              id="clinic-reject-reason"
              value={rejectionReason}
              onChange={(e) => {
                setRejectionReason(e.target.value);
                if (rejectionError) setRejectionError('');
              }}
              rows={3}
              placeholder="e.g. Doctor unavailable at requested slot, clinic emergency..."
              aria-invalid={rejectionError ? 'true' : undefined}
              className={`ui-input${rejectionError ? ' ui-input--error' : ''}`}
              style={{ minHeight: '96px', height: 'auto', padding: tokens.spacing[3], resize: 'vertical' }}
            />
            {rejectionError && (
              <div role="alert" className="ui-field-error">
                {rejectionError}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: tokens.spacing[2] }}>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setRejectingBookingId(null)}
              disabled={processing}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="danger"
              size="sm"
              loading={processing}
              loadingText="Declining..."
            >
              Confirm rejection
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default ClinicBookingsPage;
