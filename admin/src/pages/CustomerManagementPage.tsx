import React, { useEffect, useRef, useState } from 'react';
import adminApi from '../api/adminClient';
import {
  Search,
  MapPin,
  Calendar,
  ExternalLink,
  Ban,
  CheckCircle2,
  Users,
} from 'lucide-react';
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
import type { BadgeVariant } from '../components/ui';
import { tokens } from '../theme/tokens';

export const CustomerManagementPage: React.FC = () => {
  const toast = useToast();
  const blockReasonRef = useRef<HTMLTextAreaElement>(null);

  const [customers, setCustomers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [customerDetail, setCustomerDetail] = useState<any | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [blockModalOpen, setBlockModalOpen] = useState(false);
  const [targetCustomer, setTargetCustomer] = useState<any | null>(null);
  const [isUnblocking, setIsUnblocking] = useState(false);
  const [blockReason, setBlockReason] = useState('');
  const [blockSubmitting, setBlockSubmitting] = useState(false);
  const [blockActionError, setBlockActionError] = useState<string | null>(null);

  const fetchCustomers = async () => {
    setLoading(true);
    setError(null);
    try {
      let query = `search=${encodeURIComponent(searchQuery)}&`;
      if (statusFilter !== 'ALL') query += `status=${statusFilter}&`;
      const res = await adminApi.get(`/admin/customers?${query}`);
      if (res.data.success) {
        setCustomers(res.data.customers || []);
      }
    } catch (err: any) {
      console.error('Failed to load customers', err);
      setError(err.response?.data?.message || 'Failed to load customer directory.');
    } finally {
      setLoading(false);
    }
  };

  const handleOpenBlockModal = (customer: any) => {
    setTargetCustomer(customer);
    setIsUnblocking(false);
    setBlockReason('');
    setBlockActionError(null);
    setBlockModalOpen(true);
  };

  const handleOpenUnblockModal = (customer: any) => {
    setTargetCustomer(customer);
    setIsUnblocking(true);
    setBlockReason('');
    setBlockActionError(null);
    setBlockModalOpen(true);
  };

  const handleConfirmBlockAction = async () => {
    if (!targetCustomer) return;
    setBlockActionError(null);

    if (!isUnblocking && !blockReason.trim()) {
      setBlockActionError('Enter a reason before blocking this user.');
      window.setTimeout(() => focusFirstInvalidField(blockReasonRef.current?.parentElement || null, ['blockReason']), 0);
      return;
    }

    setBlockSubmitting(true);
    try {
      const targetId = targetCustomer.userId || targetCustomer._id;
      if (isUnblocking) {
        const res = await adminApi.patch(`/admin/users/${targetId}/unblock`, {
          reason: blockReason || 'Unblocked by administrator',
        });
        if (res.data.success) {
          setCustomers((prev) =>
            prev.map((c) =>
              c._id === targetCustomer._id
                ? { ...c, isBlocked: false, blockedAt: null, blockedReason: null }
                : c
            )
          );
          toast.success('Customer account unblocked.');
          setBlockModalOpen(false);
        }
      } else {
        const res = await adminApi.patch(`/admin/users/${targetId}/block`, {
          reason: blockReason.trim(),
        });
        if (res.data.success) {
          setCustomers((prev) =>
            prev.map((c) =>
              c._id === targetCustomer._id
                ? { ...c, isBlocked: true, blockedAt: new Date().toISOString(), blockedReason: blockReason.trim() }
                : c
            )
          );
          toast.success('Customer account blocked.');
          setBlockModalOpen(false);
        }
      }
    } catch (err: any) {
      setBlockActionError(err.response?.data?.message || 'Block action failed. Please try again.');
    } finally {
      setBlockSubmitting(false);
    }
  };

  useEffect(() => {
    fetchCustomers();
  }, [statusFilter]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchCustomers();
  };

  const handleOpenDetail = async (customerId: string) => {
    setSelectedCustomerId(customerId);
    setLoadingDetail(true);
    setCustomerDetail(null);
    try {
      const res = await adminApi.get(`/admin/customers/${customerId}`);
      if (res.data.success) {
        setCustomerDetail(res.data);
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to load customer profile.');
    } finally {
      setLoadingDetail(false);
    }
  };

  const columns: TableColumn<any>[] = [
    {
      key: 'name',
      header: 'Customer',
      render: (c) => (
        <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2] }}>
          <div
            style={{
              width: '36px',
              height: '36px',
              borderRadius: tokens.radius.full,
              backgroundColor: c.isBlocked ? tokens.colors.dangerBg : tokens.colors.primaryLight,
              color: c.isBlocked ? tokens.colors.dangerText : tokens.colors.primary,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 700,
              flexShrink: 0,
            }}
          >
            {c.fullName ? c.fullName.charAt(0).toUpperCase() : 'C'}
          </div>
          <div>
            <div style={{ fontWeight: 700, color: tokens.colors.text }}>{c.fullName}</div>
            <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textSubtle, fontFamily: 'monospace' }}>
              ID: {c._id.substring(0, 10)}...
            </div>
          </div>
        </div>
      ),
    },
    {
      key: 'contact',
      header: 'Contact Details',
      render: (c) => (
        <div>
          <div style={{ fontWeight: 600 }}>{c.phone}</div>
          <div style={{ color: tokens.colors.textMuted, fontSize: tokens.fontSize.xs }}>{c.email}</div>
        </div>
      ),
    },
    {
      key: 'location',
      header: 'Location',
      hideOnMobile: true,
      render: (c) => (
        <div>
          <div>{c.city || 'N/A'}</div>
          <div style={{ color: tokens.colors.textMuted, fontSize: tokens.fontSize.xs }}>
            {c.state ? `${c.state}${c.pincode ? ` - ${c.pincode}` : ''}` : 'India'}
          </div>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Account Status',
      render: (c) => {
        if (c.isBlocked) {
          return (
            <div>
              <Badge variant="danger">BLOCKED</Badge>
              {c.blockedReason ? (
                <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.dangerText, marginTop: '4px', maxWidth: '180px' }}>
                  <strong>Reason:</strong> {c.blockedReason}
                </div>
              ) : null}
              {c.blockedAt ? (
                <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
                  {new Date(c.blockedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                </div>
              ) : null}
            </div>
          );
        }
        if (c.isGuest) return <Badge variant="warning">GUEST</Badge>;
        if (c.isActive) return <Badge variant="success">ACTIVE</Badge>;
        return <Badge variant="danger">SUSPENDED</Badge>;
      },
    },
    {
      key: 'bookings',
      header: 'Bookings',
      render: (c) => (
        <div>
          <strong style={{ color: tokens.colors.primary }}>{c.totalBookings}</strong> total{' '}
          <span style={{ color: tokens.colors.successText, fontSize: tokens.fontSize.xs }}>({c.completedBookings} done)</span>
        </div>
      ),
    },
    {
      key: 'spent',
      header: 'Total Spent',
      render: (c) => <strong>₹{c.totalAmountSpent || 0}</strong>,
    },
    {
      key: 'joined',
      header: 'Joined',
      hideOnMobile: true,
      render: (c) => (
        <span style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
          {c.createdAt ? new Date(c.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : 'N/A'}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (c) => (
        <div style={{ display: 'flex', gap: tokens.spacing[2], alignItems: 'center', flexWrap: 'wrap' }}>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => handleOpenDetail(c._id)}
            leftIcon={<ExternalLink size={14} strokeWidth={2} />}
          >
            Details
          </Button>
          {c.isBlocked ? (
            <Button
              variant="primary"
              size="sm"
              onClick={() => handleOpenUnblockModal(c)}
              leftIcon={<CheckCircle2 size={14} strokeWidth={2} />}
            >
              Unblock
            </Button>
          ) : (
            <Button
              variant="danger"
              size="sm"
              onClick={() => handleOpenBlockModal(c)}
              leftIcon={<Ban size={14} strokeWidth={2} />}
            >
              Block
            </Button>
          )}
        </div>
      ),
    },
  ];

  const getBookingBadgeVariant = (status?: string): BadgeVariant => {
    const s = String(status || '').toUpperCase();
    if (['COMPLETED', 'VERIFIED', 'ACCEPTED'].includes(s)) return 'success';
    if (['CANCELLED', 'REJECTED', 'FAILED'].includes(s)) return 'danger';
    if (['IN_PROGRESS', 'ASSIGNED'].includes(s)) return 'info';
    return 'warning';
  };

  return (
    <div className="admin-page-container">
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Customer Directory & Accounts</h1>
          <p className="admin-page-subtitle">
            Complete directory of registered healthcare platform patients and service buyers.
          </p>
        </div>
      </div>

      <Card>
        <form onSubmit={handleSearchSubmit} noValidate className="admin-toolbar">
          <div style={{ flex: 1, minWidth: '240px' }}>
            <Input
              label="Search customers"
              type="text"
              placeholder="Search by Name, Phone, Email, or City"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              leftAdornment={<Search size={18} strokeWidth={2} aria-hidden="true" />}
            />
          </div>
          <Button type="submit" variant="primary" leftIcon={<Search size={16} strokeWidth={2} />}>
            Search
          </Button>
          <div style={{ minWidth: '200px' }}>
            <Select
              label="Account Status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              options={[
                { value: 'ALL', label: 'All Accounts' },
                { value: 'ACTIVE', label: 'Active Users' },
                { value: 'BLOCKED', label: 'Blocked Users' },
                { value: 'INACTIVE', label: 'Suspended' },
                { value: 'GUEST', label: 'Guest Users' },
              ]}
            />
          </div>
        </form>
      </Card>

      {error ? (
        <EmptyState
          variant="error"
          title="Unable to load customers"
          description={error}
          actionLabel="Retry"
          onAction={fetchCustomers}
        />
      ) : (
        <Table
          caption="Customer accounts directory"
          columns={columns}
          data={customers}
          rowKey={(c) => c._id}
          loading={loading}
          emptyState={
            <EmptyState
              icon={<Users size={24} strokeWidth={2} />}
              title="No customer accounts found"
              description="No customer records match your current search and status filters."
            />
          }
        />
      )}

      <Modal
        open={Boolean(selectedCustomerId)}
        onClose={() => setSelectedCustomerId(null)}
        title="Customer Profile & Booking History"
        description={selectedCustomerId ? `Account ID: ${selectedCustomerId}` : undefined}
        size="lg"
        footer={
          <Button variant="secondary" onClick={() => setSelectedCustomerId(null)}>
            Close
          </Button>
        }
      >
        {loadingDetail ? (
          <SkeletonCard lines={4} />
        ) : customerDetail ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}>
            <Card variant="subtle" padding="md">
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: tokens.spacing[3] }}>
                <div>
                  <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.textMuted }}>FULL NAME</span>
                  <p style={{ fontWeight: 700, fontSize: tokens.fontSize.base, color: tokens.colors.text, margin: '4px 0 0' }}>
                    {customerDetail.customer.fullName}
                  </p>
                </div>
                <div>
                  <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.textMuted }}>PHONE</span>
                  <p style={{ fontWeight: 600, margin: '4px 0 0' }}>{customerDetail.customer.phone}</p>
                </div>
                <div>
                  <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.textMuted }}>EMAIL</span>
                  <p style={{ fontWeight: 600, margin: '4px 0 0' }}>{customerDetail.customer.email}</p>
                </div>
                <div>
                  <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.textMuted }}>GENDER / DOB</span>
                  <p style={{ fontWeight: 600, margin: '4px 0 0' }}>
                    {[customerDetail.customer.gender, customerDetail.customer.dob].filter(Boolean).join(' · ') || 'Not specified'}
                  </p>
                </div>
                <div>
                  <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.textMuted }}>EMERGENCY CONTACT</span>
                  <p style={{ fontWeight: 600, margin: '4px 0 0' }}>{customerDetail.customer.emergencyContact || 'N/A'}</p>
                </div>
                <div>
                  <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.textMuted }}>ACCOUNT CREATED</span>
                  <p style={{ fontWeight: 600, margin: '4px 0 0' }}>
                    {new Date(customerDetail.customer.createdAt).toLocaleDateString('en-IN')}
                  </p>
                </div>
              </div>
            </Card>

            <div>
              <h3 style={{ fontSize: tokens.fontSize.base, fontWeight: 700, marginBottom: tokens.spacing[2], display: 'flex', alignItems: 'center', gap: tokens.spacing[2] }}>
                <MapPin size={18} strokeWidth={2} color={tokens.colors.primary} aria-hidden="true" />
                Saved Addresses ({customerDetail.customer.addresses?.length || 0})
              </h3>
              {!customerDetail.customer.addresses?.length ? (
                <p style={{ color: tokens.colors.textMuted, fontSize: tokens.fontSize.sm }}>No saved addresses found.</p>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: tokens.spacing[3] }}>
                  {(customerDetail.customer.addresses || []).map((addr: any, idx: number) => (
                    <Card key={idx} padding="sm">
                      <Badge variant="info" hideIcon>{addr.label || 'Home'}</Badge>
                      <p style={{ fontSize: tokens.fontSize.sm, fontWeight: 600, marginTop: tokens.spacing[2] }}>{addr.addressLine1}</p>
                      {addr.addressLine2 ? <p style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>{addr.addressLine2}</p> : null}
                      <p style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>{addr.city}, {addr.state} - {addr.pincode}</p>
                    </Card>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h3 style={{ fontSize: tokens.fontSize.base, fontWeight: 700, marginBottom: tokens.spacing[2], display: 'flex', alignItems: 'center', gap: tokens.spacing[2] }}>
                <Calendar size={18} strokeWidth={2} color={tokens.colors.primary} aria-hidden="true" />
                Booking History ({customerDetail.bookings?.length || 0})
              </h3>
              <Table
                caption="Customer booking history"
                data={customerDetail.bookings || []}
                rowKey={(b: any) => b._id}
                emptyState={<EmptyState title="No bookings yet" description="No bookings created by this customer." />}
                columns={[
                  { key: 'num', header: 'Booking #', render: (b) => <strong>#{b.bookingNumber}</strong> },
                  {
                    key: 'service',
                    header: 'Service & Mode',
                    render: (b) => (
                      <div>
                        <div>{b.serviceId?.name || 'Service'}</div>
                        <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.primary }}>{b.serviceMode}</div>
                      </div>
                    ),
                  },
                  { key: 'provider', header: 'Assigned Provider / Lab', hideOnMobile: true, render: (b) => <strong>{b.providerName}</strong> },
                  {
                    key: 'date',
                    header: 'Date & Slot',
                    render: (b) => (
                      <div>
                        <div>{b.bookingDate}</div>
                        <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
                          {b.timeSlot?.startTime} - {b.timeSlot?.endTime}
                        </div>
                      </div>
                    ),
                  },
                  { key: 'amount', header: 'Amount', render: (b) => <strong>₹{b.pricing?.totalAmount}</strong> },
                  { key: 'status', header: 'Status', render: (b) => <Badge variant={getBookingBadgeVariant(b.status)}>{b.status}</Badge> },
                ]}
              />
            </div>
          </div>
        ) : (
          <EmptyState variant="error" title="Failed to load customer profile" />
        )}
      </Modal>

      <Modal
        open={blockModalOpen && Boolean(targetCustomer)}
        onClose={() => {
          if (!blockSubmitting) setBlockModalOpen(false);
        }}
        title={isUnblocking ? 'Unblock Customer Account' : 'Block Customer Account'}
        description={targetCustomer ? `${targetCustomer.fullName} (${targetCustomer.email})` : undefined}
        size="sm"
        initialFocusRef={blockReasonRef}
        footer={
          <>
            <Button variant="secondary" onClick={() => setBlockModalOpen(false)} disabled={blockSubmitting}>
              Cancel
            </Button>
            <Button
              variant={isUnblocking ? 'primary' : 'danger'}
              onClick={handleConfirmBlockAction}
              loading={blockSubmitting}
            >
              {isUnblocking ? 'Confirm Unblock' : 'Confirm Block'}
            </Button>
          </>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[3] }}>
          <p style={{ fontSize: tokens.fontSize.sm, color: tokens.colors.textSecondary, margin: 0 }}>
            {isUnblocking
              ? 'Are you sure you want to unblock this user? Their account will be restored so they can log in and book services again.'
              : 'Are you sure you want to block this user? Blocked users cannot log in, active sessions are invalidated immediately, and new bookings are prevented.'}
          </p>

          {blockActionError ? (
            <div role="alert" className="ui-field__error">
              {blockActionError}
            </div>
          ) : null}

          {!isUnblocking ? (
            <div>
              <label htmlFor="customerBlockReason" className="form-label">
                Reason for Blocking <span style={{ color: tokens.colors.danger }}>*</span>
              </label>
              <textarea
                ref={blockReasonRef}
                id="customerBlockReason"
                name="blockReason"
                rows={3}
                aria-invalid={Boolean(blockActionError) || undefined}
                value={blockReason}
                onChange={(e) => {
                  setBlockReason(e.target.value);
                  if (blockActionError && e.target.value.trim()) setBlockActionError(null);
                }}
                placeholder="Enter specific reason (e.g., Terms violation, payment fraud, abusive behavior)..."
                className="form-textarea"
              />
            </div>
          ) : targetCustomer?.blockedReason ? (
            <Card variant="subtle" padding="sm">
              <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, fontWeight: 700 }}>
                Previous Block Reason:
              </div>
              <div style={{ fontSize: tokens.fontSize.sm, color: tokens.colors.dangerText, marginTop: '4px' }}>
                {targetCustomer.blockedReason}
              </div>
            </Card>
          ) : null}
        </div>
      </Modal>
    </div>
  );
};
