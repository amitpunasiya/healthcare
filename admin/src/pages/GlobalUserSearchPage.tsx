import React, { useState, useEffect } from 'react';
import adminApi from '../api/adminClient';
import {
  Search,
  Phone,
  Mail,
  Eye,
  Lock,
  Unlock,
  RefreshCw,
  Copy,
  Check,
  Star,
  Users,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Input,
  Modal,
  SkeletonCard,
  Table,
  TableColumn,
  useToast,
} from '../components/ui';
import type { BadgeVariant } from '../components/ui';
import { tokens } from '../theme/tokens';

export const GlobalUserSearchPage: React.FC = () => {
  const toast = useToast();
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [selectedUser, setSelectedUser] = useState<any | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailData, setDetailData] = useState<any | null>(null);
  const [blockLoading, setBlockLoading] = useState(false);
  const [confirmBlockOpen, setConfirmBlockOpen] = useState(false);

  const fetchUsers = async (query = searchTerm, role = roleFilter, status = statusFilter) => {
    setLoading(true);
    setError(null);
    try {
      const params: any = {};
      if (query.trim()) params.q = query.trim();
      if (role !== 'ALL') params.role = role;
      if (status !== 'ALL') params.status = status;

      const res = await adminApi.get('/users/search', { params });
      if (res.data.success) {
        setUsers(res.data.users || []);
        setTotal(res.data.total || 0);
      }
    } catch (err: any) {
      console.error('Failed to search users:', err);
      setError(err.response?.data?.message || 'Failed to load user records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers(searchTerm, roleFilter, statusFilter);
  }, [roleFilter, statusFilter]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchUsers(searchTerm, roleFilter, statusFilter);
  };

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(text);
    toast.success(`Copied ${text}`);
    window.setTimeout(() => setCopiedId(null), 2000);
  };

  const openUserDetails = async (identifier: string) => {
    setDetailLoading(true);
    setSelectedUser(null);
    setDetailData(null);
    try {
      const res = await adminApi.get(`/users/${identifier}`);
      if (res.data.success) {
        setDetailData(res.data);
        setSelectedUser(res.data.user);
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to fetch user details.');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleConfirmToggleBlock = async () => {
    if (!selectedUser) return;
    const isCurrentlyActive = selectedUser.status === 'ACTIVE';
    const newStatus = isCurrentlyActive ? 'BLOCKED' : 'ACTIVE';

    setBlockLoading(true);
    try {
      const res = await adminApi.patch(`/users/${selectedUser.carePulseId || selectedUser._id}/status`, {
        status: newStatus,
        reason: 'Admin manual status toggle via Global User Search Console',
      });

      if (res.data.success) {
        toast.success(`User status updated to ${newStatus}.`);
        setConfirmBlockOpen(false);
        openUserDetails(selectedUser.carePulseId || selectedUser._id);
        fetchUsers();
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to update user status.');
    } finally {
      setBlockLoading(false);
    }
  };

  const getRoleBadge = (role: string): { label: string; variant: BadgeVariant } => {
    switch (role) {
      case 'CUSTOMER':
        return { label: 'Customer', variant: 'info' };
      case 'PROVIDER':
        return { label: 'Provider', variant: 'success' };
      case 'LAB':
        return { label: 'Lab Partner', variant: 'neutral' };
      case 'CLINIC':
        return { label: 'Clinic Partner', variant: 'warning' };
      case 'ADMIN':
        return { label: 'Admin', variant: 'danger' };
      default:
        return { label: role, variant: 'neutral' };
    }
  };

  const columns: TableColumn<any>[] = [
    {
      key: 'id',
      header: 'Vitlojas ID',
      render: (u) => (
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2] }}>
            <span
              style={{
                fontFamily: 'monospace',
                fontWeight: 700,
                fontSize: tokens.fontSize.sm,
                color: tokens.colors.primary,
                backgroundColor: tokens.colors.primaryLight,
                padding: '2px 6px',
                borderRadius: tokens.radius.xs,
                border: `1px solid ${tokens.colors.primaryBorder}`,
              }}
            >
              {u.carePulseId || 'N/A'}
            </span>
            {u.carePulseId ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={(e) => {
                  e.stopPropagation();
                  handleCopy(u.carePulseId);
                }}
                aria-label={`Copy Vitlojas ID ${u.carePulseId}`}
                style={{ minHeight: '36px', padding: tokens.spacing[1] }}
              >
                {copiedId === u.carePulseId ? (
                  <Check size={14} strokeWidth={2} color={tokens.colors.success} />
                ) : (
                  <Copy size={14} strokeWidth={2} />
                )}
              </Button>
            ) : null}
          </div>
          <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textSubtle, fontFamily: 'monospace', marginTop: '2px' }}>
            {u._id}
          </div>
        </div>
      ),
    },
    {
      key: 'contact',
      header: 'Name & Contact',
      render: (u) => (
        <div>
          <div style={{ fontWeight: 700, color: tokens.colors.text }}>{u.fullName || 'Unnamed User'}</div>
          <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, display: 'flex', flexWrap: 'wrap', gap: tokens.spacing[3], marginTop: '2px' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              <Phone size={12} strokeWidth={2} aria-hidden="true" /> {u.phone}
            </span>
            {u.email ? (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <Mail size={12} strokeWidth={2} aria-hidden="true" /> {u.email}
              </span>
            ) : null}
          </div>
        </div>
      ),
    },
    {
      key: 'role',
      header: 'Role',
      render: (u) => {
        const rb = getRoleBadge(u.role);
        return <Badge variant={rb.variant}>{rb.label}</Badge>;
      },
    },
    {
      key: 'status',
      header: 'Status',
      render: (u) => (
        <Badge variant={u.status === 'ACTIVE' ? 'success' : 'danger'}>{u.status}</Badge>
      ),
    },
    {
      key: 'verification',
      header: 'Verification',
      hideOnMobile: true,
      render: (u) => (
        <Badge
          variant={
            u.verificationStatus === 'APPROVED' || u.verificationStatus === 'VERIFIED'
              ? 'success'
              : u.verificationStatus === 'PENDING'
              ? 'warning'
              : 'neutral'
          }
        >
          {u.verificationStatus || 'N/A'}
        </Badge>
      ),
    },
    {
      key: 'created',
      header: 'Joined',
      hideOnMobile: true,
      render: (u) => (
        <span style={{ color: tokens.colors.textMuted, fontSize: tokens.fontSize.xs }}>
          {u.createdAt ? new Date(u.createdAt).toLocaleDateString('en-IN') : 'N/A'}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (u) => (
        <Button
          variant="primary"
          size="sm"
          onClick={() => openUserDetails(u.carePulseId || u._id)}
          leftIcon={<Eye size={14} strokeWidth={2} />}
        >
          View Profile
        </Button>
      ),
    },
  ];

  return (
    <div className="admin-page-container">
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Global User Search Console</h1>
          <p className="admin-page-subtitle">
            Search across Vitlojas IDs, user UUIDs, names, phones, emails, and full activity history.
          </p>
        </div>
        <div className="admin-page-actions">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => fetchUsers()}
            loading={loading}
            leftIcon={<RefreshCw size={16} strokeWidth={2} />}
          >
            Refresh
          </Button>
        </div>
      </div>

      <Card>
        <form
          onSubmit={handleSearchSubmit}
          noValidate
          style={{ display: 'flex', gap: tokens.spacing[3], flexWrap: 'wrap', alignItems: 'flex-end' }}
        >
          <div style={{ flex: 1, minWidth: '260px' }}>
            <Input
              label="Search users"
              type="text"
              placeholder="Vitlojas ID (CP-CUS-...), UUID, Name, Phone, or Email"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              leftAdornment={<Search size={18} strokeWidth={2} aria-hidden="true" />}
            />
          </div>
          <Button type="submit" variant="primary" leftIcon={<Search size={16} strokeWidth={2} />}>
            Search
          </Button>
        </form>

        <div
          style={{
            display: 'flex',
            gap: tokens.spacing[4],
            marginTop: tokens.spacing[4],
            paddingTop: tokens.spacing[4],
            borderTop: `1px solid ${tokens.colors.border}`,
            alignItems: 'center',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
            <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.textMuted, textTransform: 'uppercase' }}>
              Role:
            </span>
            {['ALL', 'CUSTOMER', 'PROVIDER', 'LAB', 'CLINIC'].map((role) => (
              <button
                key={role}
                type="button"
                onClick={() => setRoleFilter(role)}
                className={`admin-tab ${roleFilter === role ? 'admin-tab--active' : ''}`}
              >
                {role === 'ALL' ? 'All Roles' : role}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
            <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.textMuted, textTransform: 'uppercase' }}>
              Status:
            </span>
            {['ALL', 'ACTIVE', 'BLOCKED'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`admin-tab ${statusFilter === st ? 'admin-tab--active' : ''}`}
              >
                {st === 'ALL' ? 'All Status' : st}
              </button>
            ))}
          </div>

          <div style={{ marginLeft: 'auto', fontSize: tokens.fontSize.sm, color: tokens.colors.textMuted, fontWeight: 600 }}>
            {total} user{total !== 1 ? 's' : ''} found
          </div>
        </div>
      </Card>

      {error ? (
        <EmptyState
          variant="error"
          title="Unable to search users"
          description={error}
          actionLabel="Retry"
          onAction={() => fetchUsers()}
        />
      ) : (
        <Table
          caption="Global user directory"
          columns={columns}
          data={users}
          rowKey={(u) => u._id}
          loading={loading}
          emptyState={
            <EmptyState
              icon={<Users size={24} strokeWidth={2} />}
              title="No users found"
              description="Try searching by full Vitlojas ID (e.g., CP-CUS-000001), phone number, or email."
            />
          }
        />
      )}

      <Modal
        open={Boolean(selectedUser || detailLoading)}
        onClose={() => {
          setSelectedUser(null);
          setDetailData(null);
        }}
        title={selectedUser ? `${selectedUser.fullName} (${selectedUser.carePulseId || 'User'})` : 'Loading User Profile'}
        description={
          selectedUser
            ? `Role: ${selectedUser.role} · Joined ${new Date(selectedUser.createdAt).toLocaleDateString('en-IN')}`
            : undefined
        }
        size="lg"
        footer={
          selectedUser ? (
            <>
              <Button
                variant={selectedUser.status === 'ACTIVE' ? 'danger' : 'primary'}
                onClick={() => setConfirmBlockOpen(true)}
                loading={blockLoading}
                leftIcon={selectedUser.status === 'ACTIVE' ? <Lock size={16} strokeWidth={2} /> : <Unlock size={16} strokeWidth={2} />}
              >
                {selectedUser.status === 'ACTIVE' ? 'Block Account' : 'Activate Account'}
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  setSelectedUser(null);
                  setDetailData(null);
                }}
              >
                Close
              </Button>
            </>
          ) : null
        }
      >
        {detailLoading ? (
          <SkeletonCard lines={4} />
        ) : selectedUser && detailData ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}>
            <div className="kpi-grid">
              <Card variant="subtle" padding="sm">
                <div style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.textMuted }}>TOTAL BOOKINGS</div>
                <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, color: tokens.colors.text, marginTop: tokens.spacing[1] }}>
                  {detailData.stats?.totalBookings || 0}
                </div>
                <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.successText }}>
                  {detailData.stats?.completedBookings || 0} completed
                </div>
              </Card>

              <Card variant="subtle" padding="sm">
                <div style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.textMuted }}>CANCELLED</div>
                <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, color: tokens.colors.danger, marginTop: tokens.spacing[1] }}>
                  {detailData.stats?.cancelledBookings || 0}
                </div>
                <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>booking drop-offs</div>
              </Card>

              <Card variant="subtle" padding="sm">
                <div style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.textMuted }}>
                  {selectedUser.role === 'PROVIDER' ? 'TOTAL EARNINGS' : 'LIFETIME SPEND'}
                </div>
                <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, color: tokens.colors.primary, marginTop: tokens.spacing[1] }}>
                  ₹{detailData.stats?.totalSpendOrEarnings?.toLocaleString() || 0}
                </div>
                <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>verified settled volume</div>
              </Card>

              <Card variant="subtle" padding="sm">
                <div style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.textMuted }}>COMPLAINTS</div>
                <div
                  style={{
                    fontSize: tokens.fontSize.xl,
                    fontWeight: 700,
                    color: detailData.stats?.totalComplaints > 0 ? tokens.colors.danger : tokens.colors.success,
                    marginTop: tokens.spacing[1],
                  }}
                >
                  {detailData.stats?.totalComplaints || 0}
                </div>
                <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>reported incidents</div>
              </Card>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: tokens.spacing[4] }}>
              <Card padding="sm">
                <h3 style={{ margin: `0 0 ${tokens.spacing[3]} 0`, fontSize: tokens.fontSize.base, fontWeight: 700 }}>
                  Account Credentials
                </h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[2], fontSize: tokens.fontSize.sm }}>
                  <div>
                    <strong style={{ color: tokens.colors.textMuted }}>Vitlojas ID:</strong>{' '}
                    <span style={{ fontFamily: 'monospace', fontWeight: 700, color: tokens.colors.primary }}>
                      {selectedUser.carePulseId || 'N/A'}
                    </span>
                  </div>
                  <div>
                    <strong style={{ color: tokens.colors.textMuted }}>Record UUID:</strong>{' '}
                    <span style={{ fontFamily: 'monospace', fontSize: tokens.fontSize.xs, wordBreak: 'break-all' }}>{selectedUser._id}</span>
                  </div>
                  <div>
                    <strong style={{ color: tokens.colors.textMuted }}>Phone:</strong> {selectedUser.phone}
                  </div>
                  <div>
                    <strong style={{ color: tokens.colors.textMuted }}>Email:</strong> {selectedUser.email || 'Not provided'}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2] }}>
                    <strong style={{ color: tokens.colors.textMuted }}>Status:</strong>
                    <Badge variant={selectedUser.status === 'ACTIVE' ? 'success' : 'danger'}>{selectedUser.status}</Badge>
                  </div>
                  <div>
                    <strong style={{ color: tokens.colors.textMuted }}>Verification:</strong> {selectedUser.verificationStatus || 'N/A'}
                  </div>
                </div>
              </Card>

              <Card padding="sm">
                <h3 style={{ margin: `0 0 ${tokens.spacing[3]} 0`, fontSize: tokens.fontSize.base, fontWeight: 700 }}>
                  Role Profile
                </h3>
                {selectedUser.role === 'PROVIDER' ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[2], fontSize: tokens.fontSize.sm }}>
                    <div>
                      <strong style={{ color: tokens.colors.textMuted }}>Category:</strong> {detailData.profile?.category || 'General'}
                    </div>
                    <div>
                      <strong style={{ color: tokens.colors.textMuted }}>Experience:</strong> {detailData.profile?.experienceYears || 0} years
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[1] }}>
                      <strong style={{ color: tokens.colors.textMuted }}>Rating:</strong>
                      {detailData.profile?.rating?.count > 0 ? (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <Star size={14} strokeWidth={2} color={tokens.colors.warning} aria-hidden="true" />
                          {detailData.profile.rating.average} ({detailData.profile.rating.count} reviews)
                        </span>
                      ) : (
                        <span>No reviews yet</span>
                      )}
                    </div>
                    <div>
                      <strong style={{ color: tokens.colors.textMuted }}>Service Area:</strong>{' '}
                      {detailData.profile?.serviceArea || detailData.profile?.city || 'Default'}
                    </div>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[2], fontSize: tokens.fontSize.sm }}>
                    <div>
                      <strong style={{ color: tokens.colors.textMuted }}>Customer Tier:</strong> Standard Member
                    </div>
                    <div>
                      <strong style={{ color: tokens.colors.textMuted }}>Referral Source:</strong> Organic
                    </div>
                    <div>
                      <strong style={{ color: tokens.colors.textMuted }}>Saved Addresses:</strong>{' '}
                      {detailData.profile?.addresses?.length || 1} address(es)
                    </div>
                  </div>
                )}
              </Card>
            </div>

            <div>
              <h3 style={{ margin: `0 0 ${tokens.spacing[2]} 0`, fontSize: tokens.fontSize.base, fontWeight: 700 }}>
                Recent Associated Bookings ({detailData.recentBookings?.length || 0})
              </h3>
              <Table
                caption="Recent associated bookings"
                data={detailData.recentBookings || []}
                rowKey={(b: any) => b._id}
                emptyState={<EmptyState title="No bookings yet" description="No bookings associated with this user." />}
                columns={[
                  {
                    key: 'number',
                    header: 'Booking #',
                    render: (b) => <strong style={{ color: tokens.colors.primary }}>{b.bookingNumber}</strong>,
                  },
                  {
                    key: 'customer',
                    header: 'Customer',
                    render: (b) => (
                      <div>
                        <div>{b.customerId?.fullName || 'N/A'}</div>
                        <div style={{ fontFamily: 'monospace', fontSize: tokens.fontSize.xs, color: tokens.colors.primary }}>
                          {b.customerCarePulseId || b.customerId?.carePulseId}
                        </div>
                      </div>
                    ),
                  },
                  {
                    key: 'provider',
                    header: 'Provider',
                    hideOnMobile: true,
                    render: (b) => (
                      <div>
                        <div>{b.providerId?.fullName || 'Unassigned'}</div>
                        <div style={{ fontFamily: 'monospace', fontSize: tokens.fontSize.xs, color: tokens.colors.successText }}>
                          {b.providerCarePulseId || b.providerId?.carePulseId}
                        </div>
                      </div>
                    ),
                  },
                  {
                    key: 'service',
                    header: 'Service',
                    render: (b) => b.serviceId?.title || b.serviceCategory,
                  },
                  {
                    key: 'status',
                    header: 'Status',
                    render: (b) => <Badge variant="neutral">{b.status}</Badge>,
                  },
                  {
                    key: 'amount',
                    header: 'Amount',
                    align: 'right',
                    render: (b) => <strong>₹{b.pricing?.totalAmount || 0}</strong>,
                  },
                ]}
              />
            </div>

            <div>
              <h3 style={{ margin: `0 0 ${tokens.spacing[2]} 0`, fontSize: tokens.fontSize.base, fontWeight: 700 }}>
                Associated Complaints / Support Tickets ({detailData.complaints?.length || 0})
              </h3>
              <Table
                caption="Associated complaints"
                data={detailData.complaints || []}
                rowKey={(c: any) => c._id}
                emptyState={<EmptyState title="No complaints" description="Zero complaints registered against or filed by this user." />}
                columns={[
                  {
                    key: 'ticket',
                    header: 'Ticket #',
                    render: (c) => <strong style={{ color: tokens.colors.primary }}>{c.complaintNumber}</strong>,
                  },
                  {
                    key: 'reporter',
                    header: 'Reporter ID',
                    render: (c) => (
                      <span style={{ fontFamily: 'monospace', fontSize: tokens.fontSize.xs }}>
                        {c.reporterCarePulseId || c.reporterId?.carePulseId || 'N/A'}
                      </span>
                    ),
                  },
                  {
                    key: 'reported',
                    header: 'Reported ID',
                    hideOnMobile: true,
                    render: (c) => (
                      <span style={{ fontFamily: 'monospace', fontSize: tokens.fontSize.xs }}>
                        {c.reportedUserCarePulseId || c.reportedUserId?.carePulseId || 'N/A'}
                      </span>
                    ),
                  },
                  {
                    key: 'category',
                    header: 'Category',
                    render: (c) => c.category,
                  },
                  {
                    key: 'status',
                    header: 'Status',
                    render: (c) => <Badge variant="neutral">{c.status}</Badge>,
                  },
                  {
                    key: 'created',
                    header: 'Created',
                    hideOnMobile: true,
                    render: (c) => new Date(c.createdAt).toLocaleDateString('en-IN'),
                  },
                ]}
              />
            </div>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={confirmBlockOpen && Boolean(selectedUser)}
        onClose={() => setConfirmBlockOpen(false)}
        onConfirm={handleConfirmToggleBlock}
        loading={blockLoading}
        confirmVariant={selectedUser?.status === 'ACTIVE' ? 'danger' : 'primary'}
        confirmLabel={selectedUser?.status === 'ACTIVE' ? 'Block Account' : 'Activate Account'}
        title={selectedUser?.status === 'ACTIVE' ? 'Block user account?' : 'Activate user account?'}
        message={
          selectedUser
            ? `Are you sure you want to ${selectedUser.status === 'ACTIVE' ? 'block' : 'activate'} ${selectedUser.fullName} (${selectedUser.carePulseId || selectedUser._id})?`
            : ''
        }
      />
    </div>
  );
};

export default GlobalUserSearchPage;
