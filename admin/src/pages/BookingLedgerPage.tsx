import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import adminApi, { getAdminApiBaseUrl } from '../api/adminClient';
import { Eye, ArrowRight, User, Stethoscope, MapPin, Search, CalendarCheck } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  Select,
  Table,
  TableColumn,
  useToast,
} from '../components/ui';
import type { BadgeVariant } from '../components/ui';
import { tokens } from '../theme/tokens';

const resolveLedgerPhotoUrl = (photo?: string | null): string | null => {
  if (!photo || typeof photo !== 'string') return null;
  const trimmed = photo.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('data:')) return trimmed;
  const origin = getAdminApiBaseUrl().replace(/\/api\/v1\/?$/, '');
  return `${origin}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
};

export const BookingLedgerPage: React.FC = () => {
  const toast = useToast();
  const [searchParams] = useSearchParams();
  const initialSource = searchParams.get('source') || 'ALL';
  const initialStatus = searchParams.get('status') || 'ALL';

  const [bookings, setBookings] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState(initialSource);
  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [modeFilter, setModeFilter] = useState('ALL');
  const [planFilter, setPlanFilter] = useState('ALL');
  const [dateFilter, setDateFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [selectedBooking, setSelectedBooking] = useState<any | null>(null);

  const fetchBookings = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.get('/bookings');
      if (res.data.success) {
        setBookings(res.data.bookings || []);
      }
    } catch (err: any) {
      console.error('Failed to load master ledger', err);
      const msg = err.response?.data?.message || 'Failed to load master booking ledger.';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBookings();
  }, []);

  useEffect(() => {
    if (searchParams.get('source')) setSourceFilter(searchParams.get('source')!);
    if (searchParams.get('status')) setStatusFilter(searchParams.get('status')!);
  }, [searchParams]);

  const filteredBookings = bookings.filter((b) => {
    if (sourceFilter !== 'ALL' && b.bookingSource !== sourceFilter) return false;
    if (statusFilter !== 'ALL' && b.status !== statusFilter) return false;
    if (modeFilter !== 'ALL' && b.serviceMode !== modeFilter) return false;
    if (planFilter !== 'ALL' && (b.bookingPlan || 'SINGLE') !== planFilter) return false;
    if (dateFilter && b.bookingDate !== dateFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchNumber = b.bookingNumber?.toLowerCase().includes(q);
      const matchName = b.customerDetails?.name?.toLowerCase().includes(q);
      const matchPhone = b.customerDetails?.phone?.toLowerCase().includes(q);
      const matchService = b.serviceId?.name?.toLowerCase().includes(q);
      if (!matchNumber && !matchName && !matchPhone && !matchService) return false;
    }
    return true;
  });

  const getBadgeVariant = (status?: string): BadgeVariant => {
    const s = String(status || '').toUpperCase();
    if (['COMPLETED', 'VERIFIED', 'ACCEPTED', 'PAID'].includes(s)) return 'success';
    if (['CANCELLED', 'REJECTED', 'FAILED', 'NO_PROVIDER_FOUND'].includes(s)) return 'danger';
    if (['IN_PROGRESS', 'ASSIGNED'].includes(s)) return 'info';
    return 'warning';
  };

  const columns: TableColumn<any>[] = [
    { key: 'num', header: 'Booking #', render: (b) => <strong>#{b.bookingNumber}</strong> },
    {
      key: 'source',
      header: 'Source',
      render: (b) => (
        <Badge variant={b.bookingSource === 'MANUAL' ? 'neutral' : 'info'}>
          {b.bookingSource}
        </Badge>
      ),
    },
    {
      key: 'plan',
      header: 'Plan',
      hideOnMobile: true,
      render: (b) => (
        <Badge variant={b.bookingPlan === 'WEEKLY' ? 'info' : b.bookingPlan === 'MONTHLY' ? 'warning' : 'neutral'} hideIcon>
          {b.bookingPlan || 'SINGLE'}
        </Badge>
      ),
    },
    {
      key: 'customer',
      header: 'Customer',
      render: (b) => (
        <div>
          <div style={{ fontWeight: 600 }}>{b.customerDetails?.name}</div>
          <div style={{ color: tokens.colors.textMuted, fontSize: tokens.fontSize.xs }}>{b.customerDetails?.phone}</div>
        </div>
      ),
    },
    {
      key: 'service',
      header: 'Service & Mode',
      render: (b) => (
        <div>
          <div>{b.serviceId?.name || 'Healthcare Service'}</div>
          <div style={{ color: tokens.colors.primary, fontSize: tokens.fontSize.xs }}>{b.serviceMode}</div>
        </div>
      ),
    },
    {
      key: 'assigned',
      header: 'Assigned Fulfillment',
      hideOnMobile: true,
      render: (b) => {
        if (b.assignedProfessional?.fullName) {
          const photoUrl = !failedImages[b._id] ? resolveLedgerPhotoUrl(b.assignedProfessional.photo) : null;
          return (
            <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2] }}>
              {photoUrl ? (
                <img
                  src={photoUrl}
                  alt={b.assignedProfessional.fullName}
                  onError={() => setFailedImages((prev) => ({ ...prev, [b._id]: true }))}
                  style={{
                    width: '28px',
                    height: '28px',
                    borderRadius: tokens.radius.full,
                    objectFit: 'cover',
                    border: `1px solid ${tokens.colors.primary}`,
                    flexShrink: 0,
                  }}
                />
              ) : null}
              <div>
                <div style={{ fontSize: tokens.fontSize.sm, fontWeight: 700 }}>{b.assignedProfessional.fullName}</div>
                <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.primary }}>
                  {b.assignedProfessional.category || b.assignedProfessional.qualification || 'Verified Specialist'}
                </div>
              </div>
            </div>
          );
        }
        if (b.assignedEmployeeDetails?.name) {
          return (
            <div>
              <div style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, color: tokens.colors.primary }}>
                {b.assignedEmployeeDetails.name}
              </div>
              <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
                Phlebotomist ({b.assignedEmployeeDetails.employeeId})
              </div>
            </div>
          );
        }
        if (b.providerId) {
          return <span style={{ fontWeight: 600 }}>{(b.providerId as any)?.fullName || 'Provider Assigned'}</span>;
        }
        if (b.labId) {
          return <span style={{ fontWeight: 600, color: tokens.colors.primary }}>Diagnostic Lab</span>;
        }
        if (b.clinicId) {
          return <span style={{ fontWeight: 600, color: tokens.colors.secondary }}>Medical Clinic</span>;
        }
        return <span style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.warningText, fontWeight: 600 }}>Unassigned</span>;
      },
    },
    {
      key: 'datetime',
      header: 'Date & Time',
      render: (b) => (
        <div>
          <div>{b.bookingDate}</div>
          <div style={{ color: tokens.colors.textMuted, fontSize: tokens.fontSize.xs }}>
            {b.timeSlot?.startTime} - {b.timeSlot?.endTime}
          </div>
        </div>
      ),
    },
    {
      key: 'amount',
      header: 'Amount',
      render: (b) => <strong>₹{b.pricing?.totalAmount}</strong>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (b) => <Badge variant={getBadgeVariant(b.status)}>{b.status}</Badge>,
    },
    {
      key: 'action',
      header: 'Action',
      render: (b) => (
        <Button
          variant="secondary"
          size="sm"
          onClick={() => setSelectedBooking(b)}
          leftIcon={<Eye size={14} strokeWidth={2} />}
        >
          Audit Flow
        </Button>
      ),
    },
  ];

  return (
    <div className="admin-page-container">
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Master Booking Ledger</h1>
          <p className="admin-page-subtitle">
            Complete audit ledger of online and manual bookings across all healthcare services.
          </p>
        </div>
      </div>

      <Card>
        <div className="admin-toolbar">
          <div style={{ flex: 1, minWidth: '220px' }}>
            <Input
              label="Search bookings"
              type="text"
              placeholder="Booking ID, Patient, Phone, or Service"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              leftAdornment={<Search size={18} strokeWidth={2} aria-hidden="true" />}
            />
          </div>

          <div style={{ minWidth: '140px' }}>
            <Select
              label="Source"
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              options={[
                { value: 'ALL', label: 'All Sources' },
                { value: 'ONLINE', label: 'ONLINE' },
                { value: 'MANUAL', label: 'MANUAL' },
              ]}
            />
          </div>

          <div style={{ minWidth: '175px' }}>
            <Select
              label="Status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              options={[
                { value: 'ALL', label: 'All Statuses' },
                { value: 'REQUESTED', label: 'REQUESTED' },
                { value: 'SEARCHING', label: 'SEARCHING' },
                { value: 'PENDING', label: 'PENDING' },
                { value: 'ACCEPTED', label: 'ACCEPTED' },
                { value: 'IN_PROGRESS', label: 'IN_PROGRESS' },
                { value: 'COMPLETED', label: 'COMPLETED' },
                { value: 'PAYMENT_PENDING', label: 'PAYMENT_PENDING' },
                { value: 'PAID', label: 'PAID' },
                { value: 'NO_PROVIDER_FOUND', label: 'NO_PROVIDER_FOUND' },
                { value: 'CANCELLED', label: 'CANCELLED' },
                { value: 'REJECTED', label: 'REJECTED' },
              ]}
            />
          </div>

          <div style={{ minWidth: '150px' }}>
            <Select
              label="Mode"
              value={modeFilter}
              onChange={(e) => setModeFilter(e.target.value)}
              options={[
                { value: 'ALL', label: 'All Modes' },
                { value: 'HOME_VISIT', label: 'HOME_VISIT' },
                { value: 'CLINIC_VISIT', label: 'CLINIC_VISIT' },
                { value: 'LAB_VISIT', label: 'LAB_VISIT' },
              ]}
            />
          </div>

          <div style={{ minWidth: '140px' }}>
            <Select
              label="Plan"
              value={planFilter}
              onChange={(e) => setPlanFilter(e.target.value)}
              options={[
                { value: 'ALL', label: 'All Plans' },
                { value: 'SINGLE', label: 'SINGLE' },
                { value: 'WEEKLY', label: 'WEEKLY' },
                { value: 'MONTHLY', label: 'MONTHLY' },
              ]}
            />
          </div>

          <div style={{ minWidth: '160px' }}>
            <Input
              label="Booking Date"
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
            />
          </div>

          {dateFilter ? (
            <Button variant="secondary" size="sm" onClick={() => setDateFilter('')}>
              Clear Date
            </Button>
          ) : null}
        </div>
      </Card>

      {error ? (
        <EmptyState
          variant="error"
          title="Unable to load bookings"
          description={error}
          actionLabel="Retry"
          onAction={fetchBookings}
        />
      ) : (
        <Table
          caption="Master booking ledger"
          columns={columns}
          data={filteredBookings}
          rowKey={(b) => b._id}
          loading={loading}
          emptyState={
            <EmptyState
              icon={<CalendarCheck size={24} strokeWidth={2} />}
              title="No bookings match filters"
              description="Adjust your search query or filters to inspect other orders."
            />
          }
        />
      )}

      <Modal
        open={Boolean(selectedBooking)}
        onClose={() => setSelectedBooking(null)}
        title="Booking Audit Lifecycle & Relationship Chain"
        description={selectedBooking ? `Booking #${selectedBooking.bookingNumber}` : undefined}
        size="lg"
        footer={
          <Button variant="secondary" onClick={() => setSelectedBooking(null)}>
            Close
          </Button>
        }
      >
        {selectedBooking ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}>
            <Card variant="subtle" padding="sm">
              <span
                style={{
                  fontSize: tokens.fontSize.xs,
                  fontWeight: 700,
                  color: tokens.colors.textMuted,
                  display: 'block',
                  marginBottom: tokens.spacing[2],
                }}
              >
                FULFILLMENT RELATIONSHIP CHAIN
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], flexWrap: 'wrap', fontSize: tokens.fontSize.sm, fontWeight: 600 }}>
                <div
                  style={{
                    background: tokens.colors.surface,
                    padding: `${tokens.spacing[2]} ${tokens.spacing[3]}`,
                    borderRadius: tokens.radius.sm,
                    border: `1px solid ${tokens.colors.border}`,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: tokens.spacing[1],
                  }}
                >
                  <User size={16} strokeWidth={2} color={tokens.colors.primary} aria-hidden="true" />
                  <span>{selectedBooking.customerDetails?.name} (Customer)</span>
                </div>
                <ArrowRight size={16} strokeWidth={2} color={tokens.colors.textMuted} aria-hidden="true" />
                <Badge variant="info" hideIcon>
                  #{selectedBooking.bookingNumber} ({selectedBooking.serviceMode})
                </Badge>
                <ArrowRight size={16} strokeWidth={2} color={tokens.colors.textMuted} aria-hidden="true" />
                <div
                  style={{
                    background: tokens.colors.surface,
                    padding: `${tokens.spacing[2]} ${tokens.spacing[3]}`,
                    borderRadius: tokens.radius.sm,
                    border: `1px solid ${tokens.colors.border}`,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: tokens.spacing[1],
                  }}
                >
                  <Stethoscope size={16} strokeWidth={2} color={tokens.colors.success} aria-hidden="true" />
                  <span>
                    {selectedBooking.providerId ? 'Assigned Provider' : selectedBooking.labId ? 'Diagnostic Lab' : 'Marketplace Broadcast'}
                  </span>
                </div>
              </div>
            </Card>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: tokens.spacing[3] }}>
              <Card padding="sm">
                <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.textMuted }}>SERVICE NAME</span>
                <p style={{ fontWeight: 700, marginTop: '4px', marginBottom: 0 }}>{selectedBooking.serviceId?.name || 'Healthcare Service'}</p>
              </Card>

              <Card padding="sm">
                <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.textMuted }}>PLAN &amp; PRICING</span>
                <p style={{ fontWeight: 700, color: tokens.colors.primary, marginTop: '4px', marginBottom: 0 }}>
                  {selectedBooking.bookingPlan || 'SINGLE'} &middot; ₹{selectedBooking.pricing?.totalAmount}
                </p>
                <p style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, marginTop: '4px', marginBottom: 0 }}>
                  Visit: ₹{selectedBooking.perVisitPrice || selectedBooking.pricingRules?.perVisitCustomerPrice || selectedBooking.pricing?.baseFee} &middot;
                  Comm: ₹{selectedBooking.pricingRules?.perVisitCommission || 50} &middot;
                  Prov: ₹{selectedBooking.pricingRules?.perVisitProviderEarning || 400}
                </p>
              </Card>

              <Card padding="sm">
                <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.textMuted }}>BOOKING DATE &amp; TIME</span>
                <p style={{ fontWeight: 700, marginTop: '4px', marginBottom: 0 }}>{selectedBooking.bookingDate}</p>
                <p style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, marginTop: '4px', marginBottom: 0 }}>
                  {selectedBooking.timeSlot?.startTime} - {selectedBooking.timeSlot?.endTime}
                </p>
              </Card>

              <Card padding="sm">
                <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.textMuted }}>PAYMENT STATUS</span>
                <div style={{ marginTop: tokens.spacing[1] }}>
                  <Badge variant={selectedBooking.paymentStatus === 'PAID' ? 'success' : 'warning'}>
                    {selectedBooking.paymentStatus || 'PENDING'}
                  </Badge>
                </div>
              </Card>
            </div>

            {selectedBooking.serviceAddress ? (
              <Card padding="sm">
                <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.textMuted, display: 'flex', alignItems: 'center', gap: tokens.spacing[1] }}>
                  <MapPin size={14} strokeWidth={2} color={tokens.colors.primary} aria-hidden="true" />
                  SERVICE DESTINATION ADDRESS
                </span>
                <p style={{ fontWeight: 600, fontSize: tokens.fontSize.sm, marginTop: tokens.spacing[1], marginBottom: 0 }}>
                  {[selectedBooking.serviceAddress.houseNumber, selectedBooking.serviceAddress.buildingName, selectedBooking.serviceAddress.street, selectedBooking.serviceAddress.addressLine1]
                    .filter(Boolean)
                    .join(', ')}
                </p>
                <p style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, marginTop: '4px', marginBottom: 0 }}>
                  {[selectedBooking.serviceAddress.area, selectedBooking.serviceAddress.city, selectedBooking.serviceAddress.state]
                    .filter(Boolean)
                    .join(', ')}{' '}
                  - {selectedBooking.serviceAddress.pincode}
                </p>
              </Card>
            ) : null}

            <Card variant="subtle" padding="md">
              <span
                style={{
                  fontSize: tokens.fontSize.xs,
                  fontWeight: 700,
                  color: tokens.colors.textMuted,
                  display: 'block',
                  marginBottom: tokens.spacing[3],
                  letterSpacing: '0.04em',
                }}
              >
                IDENTITY &amp; REBOOKING RELATIONSHIP AUDIT
              </span>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: tokens.spacing[3], fontSize: tokens.fontSize.sm }}>
                <div>
                  <span style={{ color: tokens.colors.textMuted, fontSize: tokens.fontSize.xs, fontWeight: 700 }}>BOOKING ID</span>
                  <p style={{ fontWeight: 700, margin: '4px 0 0' }}>#{selectedBooking.bookingNumber || selectedBooking._id}</p>
                </div>
                <div>
                  <span style={{ color: tokens.colors.textMuted, fontSize: tokens.fontSize.xs, fontWeight: 700 }}>CUSTOMER VITLOJAS ID</span>
                  <p style={{ fontWeight: 700, margin: '4px 0 0', color: tokens.colors.primary }}>
                    {selectedBooking.customerCarePulseId || selectedBooking.customerId?.carePulseId || 'N/A'}
                  </p>
                </div>
                <div>
                  <span style={{ color: tokens.colors.textMuted, fontSize: tokens.fontSize.xs, fontWeight: 700 }}>PROVIDER VITLOJAS ID</span>
                  <p style={{ fontWeight: 700, margin: '4px 0 0', color: tokens.colors.successText }}>
                    {selectedBooking.providerCarePulseId || selectedBooking.providerId?.carePulseId || (selectedBooking.providerId ? 'Assigned' : 'Unassigned')}
                  </p>
                </div>
                <div>
                  <span style={{ color: tokens.colors.textMuted, fontSize: tokens.fontSize.xs, fontWeight: 700 }}>REBOOKED VISIT</span>
                  <p style={{ fontWeight: 700, margin: '4px 0 0', color: selectedBooking.rebookedFromBookingId ? tokens.colors.primary : tokens.colors.textMuted }}>
                    {selectedBooking.rebookedFromBookingId ? 'Yes' : 'No'}
                  </p>
                </div>
              </div>

              {selectedBooking.rebookedFromBookingId ? (
                <div
                  style={{
                    marginTop: tokens.spacing[3],
                    padding: tokens.spacing[3],
                    backgroundColor: tokens.colors.infoBg,
                    borderRadius: tokens.radius.sm,
                    border: `1px solid ${tokens.colors.infoBorder}`,
                    fontSize: tokens.fontSize.xs,
                  }}
                >
                  <div style={{ fontWeight: 700, color: tokens.colors.infoText, marginBottom: '4px' }}>
                    Rebooking Lineage Link
                  </div>
                  <div>
                    <strong>Original Booking:</strong> #
                    {typeof selectedBooking.rebookedFromBookingId === 'object'
                      ? selectedBooking.rebookedFromBookingId.bookingNumber || selectedBooking.rebookedFromBookingId._id
                      : selectedBooking.rebookedFromBookingId}
                  </div>
                  <div>
                    <strong>New Booking:</strong> #{selectedBooking.bookingNumber || selectedBooking._id}
                  </div>
                </div>
              ) : null}
            </Card>

            {(selectedBooking.status === 'REJECTED' || selectedBooking.rejectedAt) ? (
              <Card
                padding="md"
                style={{
                  backgroundColor: tokens.colors.dangerBg,
                  borderColor: tokens.colors.dangerBorder,
                }}
              >
                <span
                  style={{
                    fontSize: tokens.fontSize.xs,
                    fontWeight: 700,
                    color: tokens.colors.dangerText,
                    display: 'block',
                    marginBottom: tokens.spacing[3],
                  }}
                >
                  PROVIDER REJECTION AUDIT
                </span>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: tokens.spacing[3], fontSize: tokens.fontSize.sm }}>
                  <div>
                    <span style={{ color: tokens.colors.textMuted, fontSize: tokens.fontSize.xs, fontWeight: 700 }}>STATUS</span>
                    <p style={{ fontWeight: 700, color: tokens.colors.dangerText, margin: '4px 0 0' }}>Rejected</p>
                  </div>
                  <div>
                    <span style={{ color: tokens.colors.textMuted, fontSize: tokens.fontSize.xs, fontWeight: 700 }}>REJECTION TIME</span>
                    <p style={{ fontWeight: 700, margin: '4px 0 0' }}>
                      {selectedBooking.rejectedAt ? new Date(selectedBooking.rejectedAt).toLocaleString('en-IN') : 'N/A'}
                    </p>
                  </div>
                  <div>
                    <span style={{ color: tokens.colors.textMuted, fontSize: tokens.fontSize.xs, fontWeight: 700 }}>REASON</span>
                    <p style={{ fontWeight: 600, color: tokens.colors.dangerText, margin: '4px 0 0' }}>
                      {selectedBooking.rejectionReason || 'No reason provided'}
                    </p>
                  </div>
                  <div>
                    <span style={{ color: tokens.colors.textMuted, fontSize: tokens.fontSize.xs, fontWeight: 700 }}>REJECTED BY</span>
                    <p style={{ fontWeight: 700, margin: '4px 0 0' }}>
                      {typeof selectedBooking.rejectedBy === 'object'
                        ? selectedBooking.rejectedBy?.fullName || selectedBooking.rejectedBy?.name || 'Assigned Specialist'
                        : 'Assigned Specialist'}
                    </p>
                  </div>
                </div>
              </Card>
            ) : null}

            <div>
              <h3 style={{ fontSize: tokens.fontSize.base, fontWeight: 700, marginBottom: tokens.spacing[2] }}>
                Audit Status Log History
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[2] }}>
                {selectedBooking.statusHistory?.map((hist: any, idx: number) => (
                  <div
                    key={idx}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: `${tokens.spacing[2]} ${tokens.spacing[3]}`,
                      backgroundColor: tokens.colors.surfaceSubtle,
                      borderRadius: tokens.radius.sm,
                      fontSize: tokens.fontSize.sm,
                    }}
                  >
                    <Badge variant={getBadgeVariant(hist.status)}>{hist.status}</Badge>
                    <span style={{ color: tokens.colors.textMuted, fontSize: tokens.fontSize.xs }}>
                      {new Date(hist.timestamp).toLocaleString('en-IN')}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
};
