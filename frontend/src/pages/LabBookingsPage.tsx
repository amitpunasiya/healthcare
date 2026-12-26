import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Building,
  Calendar,
  CheckCheck,
  CheckCircle,
  Clock,
  FlaskConical,
  Home,
  MapPin,
  Play,
  TestTube,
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

export const LabBookingsPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const rejectFormRef = useRef<HTMLFormElement>(null);

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [selectedFilter, setSelectedFilter] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [rejectingBookingId, setRejectingBookingId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState<string>('Lab kit/capacity unavailable');
  const [rejectionError, setRejectionError] = useState<string>('');
  const [processing, setProcessing] = useState(false);

  const fetchLabBookings = useCallback(async () => {
    setErrorMsg(null);
    try {
      const res = await api.get('/bookings/lab');
      if (res.data.success) {
        setBookings(res.data.bookings || []);
      }
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || 'Unable to load lab orders. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchLabBookings();
  }, [fetchLabBookings]);

  const handleAccept = async (id: string) => {
    setProcessing(true);
    try {
      const res = await api.patch(`/bookings/${id}/accept`);
      if (res.data.success) {
        toast.success('Lab order accepted.');
        fetchLabBookings();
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
      setRejectionError('Enter a reason for declining this lab order.');
      focusFirstInvalidField(rejectFormRef.current, ['lab-reject-reason']);
      return;
    }
    setRejectionError('');
    setProcessing(true);
    try {
      const res = await api.patch(`/bookings/${rejectingBookingId}/reject`, {
        rejectionReason: rejectionReason.trim(),
      });
      if (res.data.success) {
        toast.info('Lab order declined.');
        setRejectingBookingId(null);
        fetchLabBookings();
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
        toast.success('Sample collection or processing started.');
        fetchLabBookings();
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to start sample collection / lab processing.');
    } finally {
      setProcessing(false);
    }
  };

  const handleCompleteService = async (id: string) => {
    setProcessing(true);
    try {
      const res = await api.patch(`/bookings/${id}/complete`);
      if (res.data.success) {
        toast.success('Lab test marked completed.');
        fetchLabBookings();
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to complete lab test.');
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
    { id: 'ALL', label: `All orders (${bookings.length})` },
    { id: 'NEW_PENDING', label: pendingCount > 0 ? `Requests needed (${pendingCount})` : 'Requests needed' },
    { id: 'ACCEPTED', label: `Accepted (${acceptedCount})` },
    { id: 'IN_PROGRESS', label: `In progress (${inProgressCount})` },
    { id: 'COMPLETED', label: 'Completed / Results sent' },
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
          aria-label="Back to lab dashboard"
          onClick={() => navigate('/lab/dashboard')}
        >
          <ArrowLeft size={18} aria-hidden="true" />
        </button>
        <div
          style={{
            width: '44px',
            height: '44px',
            borderRadius: tokens.radius.md,
            backgroundColor: tokens.colors.primaryLight,
            color: tokens.colors.primary,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <TestTube size={22} aria-hidden="true" />
        </div>
        <div>
          <h1 className="vit-h1">Diagnostic Lab Orders and Sample Collection</h1>
          <p className="vit-subtitle">
            Manage lab test bookings, home sample collection requests, and test completions.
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
              Lab verification pending
            </h2>
            <p style={{ margin: '2px 0 0', fontSize: tokens.fontSize.xs, color: tokens.colors.warningText, lineHeight: 1.5 }}>
              Your lab profile is currently under review. Viewing lab orders is enabled; accepting new requests requires administrative verification.
            </p>
          </div>
        </Card>
      )}

      {/* Filter Tabs */}
      <div
        role="tablist"
        aria-label="Filter diagnostic lab orders"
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
                backgroundColor: active ? tokens.colors.primary : tokens.colors.surfaceSubtle,
                color: active ? tokens.colors.textInverse : tokens.colors.textSecondary,
                border: `1px solid ${active ? tokens.colors.primary : tokens.colors.border}`,
                cursor: 'pointer',
              }}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Orders List */}
      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}>
          <SkeletonCard lines={3} />
          <SkeletonCard lines={3} />
        </div>
      ) : errorMsg ? (
        <EmptyState
          variant="error"
          title="Could not load lab orders"
          description={errorMsg}
          actionLabel="Try again"
          onAction={fetchLabBookings}
        />
      ) : filteredBookings.length === 0 ? (
        <EmptyState
          variant="empty"
          icon={<FlaskConical size={28} aria-hidden="true" />}
          title="No matching lab orders"
          description="No lab orders match the selected filter tab."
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
                <div style={{ flex: 1, minWidth: '240px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], flexWrap: 'wrap', marginBottom: tokens.spacing[2] }}>
                    <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.textMuted }}>
                      ORDER #{b._id.substring(b._id.length - 8)}
                    </span>
                    <StatusBadge status={b.status} />
                    <Badge
                      variant="info"
                      hideIcon
                      icon={
                        b.visitType === 'LAB_VISIT' ? (
                          <Building size={12} aria-hidden="true" />
                        ) : (
                          <Home size={12} aria-hidden="true" />
                        )
                      }
                    >
                      {b.visitType === 'LAB_VISIT' ? 'Visit lab center' : 'Home sample collection'}
                    </Badge>
                  </div>

                  {b.items && b.items.length > 0 ? (
                    <div>
                      <h2 className="vit-h2" style={{ marginBottom: tokens.spacing[2] }}>
                        {typeof b.serviceId === 'object'
                          ? (b.serviceId as any).name
                          : b.items[0]?.name || b.items[0]?.serviceName || 'Diagnostic Panel'}
                        {b.items.length > 1 && (
                          <span style={{ marginLeft: tokens.spacing[2] }}>
                            <Badge variant="info">
                              +{b.items.length - 1} more ({b.items.length} total)
                            </Badge>
                          </span>
                        )}
                      </h2>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: tokens.spacing[2] }}>
                        {b.items.map((it: any, idx: number) => (
                          <span
                            key={idx}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: tokens.spacing[1],
                              fontSize: tokens.fontSize.xs,
                              fontWeight: 600,
                              padding: `${tokens.spacing[1]} ${tokens.spacing[3]}`,
                              borderRadius: tokens.radius.sm,
                              backgroundColor: tokens.colors.surfaceSubtle,
                              color: tokens.colors.text,
                              border: `1px solid ${tokens.colors.border}`,
                            }}
                          >
                            <FlaskConical size={12} color={tokens.colors.primary} aria-hidden="true" />
                            <span>{it.name || it.serviceName || 'Test'}</span>
                            <strong style={{ color: tokens.colors.primary }}>₹{it.price}</strong>
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <h2 className="vit-h2" style={{ margin: 0 }}>
                      {typeof b.serviceId === 'object' ? (b.serviceId as any).name : 'Diagnostic Laboratory Test'}
                    </h2>
                  )}
                </div>

                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, color: tokens.colors.primary }}>
                    ₹{b.totalPrice}
                  </div>
                  <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
                    Payment: <strong>{b.paymentStatus}</strong>
                  </div>
                </div>
              </div>

              {/* Customer, Slot & Address Grid */}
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
                    Patient / customer
                  </div>
                  <div style={{ fontWeight: 700, color: tokens.colors.text, fontSize: tokens.fontSize.sm }}>
                    {typeof b.customerId === 'object' ? (b.customerId as any).name : 'Customer'}
                  </div>
                  <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, marginTop: '2px' }}>
                    Phone: {typeof b.customerId === 'object' ? (b.customerId as any).phone || 'N/A' : 'N/A'}
                  </div>
                  <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
                    Email: {typeof b.customerId === 'object' ? (b.customerId as any).email : 'N/A'}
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
                    Collection slot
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
                    <Calendar size={15} color={tokens.colors.primary} aria-hidden="true" />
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
                    <Clock size={14} color={tokens.colors.primary} aria-hidden="true" />
                    <span>{b.scheduledTime}</span>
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
                    {b.visitType === 'LAB_VISIT' ? 'Center address' : 'Sample pickup address'}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: tokens.spacing[1], fontSize: tokens.fontSize.xs, color: tokens.colors.textSecondary }}>
                    <MapPin size={14} color={tokens.colors.dangerText} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
                    <span>
                      {b.address?.street
                        ? `${b.address.street}, ${b.address.city}, ${b.address.state} - ${b.address.zipCode}`
                        : 'At Lab Center'}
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
                      Decline order
                    </Button>
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      loading={processing}
                      disabled={user?.verificationStatus !== 'VERIFIED'}
                      title={
                        user?.verificationStatus !== 'VERIFIED'
                          ? 'Account must be verified by admin to accept lab orders'
                          : ''
                      }
                      onClick={() => handleAccept(b._id)}
                      leftIcon={<CheckCircle size={15} aria-hidden="true" />}
                    >
                      Accept order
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
                    Start sample collection / processing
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
                    Mark test completed
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Reject Order Modal */}
      <Modal
        open={Boolean(rejectingBookingId)}
        onClose={() => !processing && setRejectingBookingId(null)}
        title="Decline laboratory test order"
        description="State a reason for declining this lab order. This will be visible to the customer."
        size="sm"
      >
        <form
          ref={rejectFormRef}
          noValidate
          onSubmit={handleRejectSubmit}
          style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}
        >
          <div className="ui-field">
            <label htmlFor="lab-reject-reason" className="ui-label">
              Reason
              <span className="ui-label__req" aria-hidden="true"> *</span>
            </label>
            <textarea
              id="lab-reject-reason"
              value={rejectionReason}
              onChange={(e) => {
                setRejectionReason(e.target.value);
                if (rejectionError) setRejectionError('');
              }}
              rows={3}
              placeholder="e.g. Lab equipment under maintenance, home collection slot unavailable..."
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

export default LabBookingsPage;
