import React, { useEffect, useRef, useState } from 'react';
import adminApi, { getAdminApiBaseUrl } from '../api/adminClient';
import { DocumentViewerModal } from '../components/DocumentViewerModal';
import {
  Search,
  CheckCircle2,
  XCircle,
  Ban,
  RefreshCw,
  ExternalLink,
  Calendar,
  Users,
  Eye,
  Phone,
  Mail,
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

const resolveAdminPhotoUrl = (photo?: string | null): string | null => {
  if (!photo || typeof photo !== 'string') return null;
  const trimmed = photo.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('data:')) return trimmed;
  const origin = getAdminApiBaseUrl().replace(/\/api\/v1\/?$/, '');
  return `${origin}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
};

interface ProviderManagementPageProps {
  initialCategory?: string;
  title?: string;
  subtitle?: string;
}

export const ProviderManagementPage: React.FC<ProviderManagementPageProps> = ({
  initialCategory = '',
  title = 'Healthcare Providers Directory',
  subtitle = 'Manage registered specialists, verify credentials, monitor performance, and manage account statuses.',
}) => {
  const toast = useToast();
  const rejectFormRef = useRef<HTMLFormElement>(null);
  const rejectTextareaRef = useRef<HTMLTextAreaElement>(null);
  const blockReasonRef = useRef<HTMLTextAreaElement>(null);
  const teamRejectInputRef = useRef<HTMLInputElement>(null);

  const [providers, setProviders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState(initialCategory || 'ALL');
  const [verifFilter, setVerifFilter] = useState('ALL');
  const [activeFilter, setActiveFilter] = useState('ALL');
  const [selectedProviderId, setSelectedProviderId] = useState<string | null>(null);
  const [providerDetail, setProviderDetail] = useState<any | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [viewingTeamDoc, setViewingTeamDoc] = useState<{
    docId: string;
    docType: string;
    originalName: string;
  } | null>(null);

  const [rejectTeamMemberTarget, setRejectTeamMemberTarget] = useState<any | null>(null);
  const [teamRejectReason, setTeamRejectReason] = useState('');
  const [teamRejectError, setTeamRejectError] = useState('');
  const [teamVerifySubmitting, setTeamVerifySubmitting] = useState(false);

  const [rejectionModalUser, setRejectionModalUser] = useState<any | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [rejectionError, setRejectionError] = useState('');
  const [rejectSubmitting, setRejectSubmitting] = useState(false);

  const [blockModalOpen, setBlockModalOpen] = useState(false);
  const [targetProvider, setTargetProvider] = useState<any | null>(null);
  const [isUnblocking, setIsUnblocking] = useState(false);
  const [blockReason, setBlockReason] = useState('');
  const [blockSubmitting, setBlockSubmitting] = useState(false);
  const [blockActionError, setBlockActionError] = useState<string | null>(null);

  const markImageFailed = (key: string) => {
    setFailedImages((prev) => ({ ...prev, [key]: true }));
  };

  const fetchProviders = async () => {
    setLoading(true);
    setError(null);
    try {
      let query = `search=${encodeURIComponent(searchQuery)}&`;
      const cat = categoryFilter !== 'ALL' ? categoryFilter : initialCategory;
      if (cat) query += `category=${cat}&`;
      if (verifFilter !== 'ALL') query += `verificationStatus=${verifFilter}&`;
      if (activeFilter === 'BLOCKED') {
        query += `status=BLOCKED&`;
      } else if (activeFilter !== 'ALL') {
        query += `isActive=${activeFilter === 'ACTIVE'}&`;
      }

      const res = await adminApi.get(`/admin/providers?${query}`);
      if (res.data.success) {
        setProviders(res.data.providers || []);
      }
    } catch (err: any) {
      console.error('Failed to load providers', err);
      setError(err.response?.data?.message || 'Failed to load provider records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setCategoryFilter(initialCategory || 'ALL');
  }, [initialCategory]);

  useEffect(() => {
    fetchProviders();
  }, [categoryFilter, verifFilter, activeFilter]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchProviders();
  };

  const handleOpenDetail = async (providerId: string) => {
    setSelectedProviderId(providerId);
    setLoadingDetail(true);
    setProviderDetail(null);
    try {
      const res = await adminApi.get(`/admin/providers/${providerId}`);
      if (res.data.success) {
        setProviderDetail(res.data);
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to load provider details.');
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleApprove = async (userId: string) => {
    try {
      const res = await adminApi.patch(`/verifications/${userId}`, {
        status: 'VERIFIED',
      });
      if (res.data.success) {
        toast.success('Provider account verified successfully.');
        fetchProviders();
        if (selectedProviderId === userId) handleOpenDetail(userId);
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Verification failed.');
    }
  };

  const handleRejectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectionModalUser) return;
    const trimmed = rejectionReason.trim();
    if (!trimmed) {
      setRejectionError('Enter a reason before rejecting this application.');
      window.setTimeout(() => focusFirstInvalidField(rejectFormRef.current, ['rejectionReason']), 0);
      return;
    }

    setRejectionError('');
    setRejectSubmitting(true);
    try {
      const res = await adminApi.patch(`/verifications/${rejectionModalUser._id || rejectionModalUser.userId}`, {
        status: 'REJECTED',
        rejectionReason: trimmed,
      });
      if (res.data.success) {
        toast.success('Provider application rejected.');
        setRejectionModalUser(null);
        setRejectionReason('');
        fetchProviders();
        if (selectedProviderId) setSelectedProviderId(null);
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Rejection failed.');
    } finally {
      setRejectSubmitting(false);
    }
  };

  const handleToggleActive = async (userId: string) => {
    try {
      const res = await adminApi.patch(`/admin/providers/${userId}/status`);
      if (res.data.success) {
        toast.success(res.data.message || 'Provider status updated.');
        fetchProviders();
        if (selectedProviderId === userId) handleOpenDetail(userId);
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Status toggle failed.');
    }
  };

  const handleVerifyTeamMember = async (memberId: string, status: 'VERIFIED' | 'REJECTED', reason?: string) => {
    setTeamVerifySubmitting(true);
    try {
      await adminApi.patch(`/admin/team-members/${memberId}/verify`, { status, rejectionReason: reason });
      toast.success(`Team member ${status === 'VERIFIED' ? 'approved' : 'rejected'}.`);
      setRejectTeamMemberTarget(null);
      setTeamRejectReason('');
      setTeamRejectError('');
      if (selectedProviderId) await handleOpenDetail(selectedProviderId);
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Team member verification failed.');
    } finally {
      setTeamVerifySubmitting(false);
    }
  };

  const handleOpenBlockModal = (p: any) => {
    setTargetProvider(p);
    setIsUnblocking(false);
    setBlockReason('');
    setBlockActionError(null);
    setBlockModalOpen(true);
  };

  const handleOpenUnblockModal = (p: any) => {
    setTargetProvider(p);
    setIsUnblocking(true);
    setBlockReason('');
    setBlockActionError(null);
    setBlockModalOpen(true);
  };

  const handleConfirmBlockAction = async () => {
    if (!targetProvider) return;
    setBlockActionError(null);

    if (!isUnblocking && !blockReason.trim()) {
      setBlockActionError('Enter a reason before blocking this provider.');
      window.setTimeout(() => blockReasonRef.current?.focus(), 0);
      return;
    }

    setBlockSubmitting(true);
    try {
      const targetId = targetProvider.userId || targetProvider._id;
      if (isUnblocking) {
        const res = await adminApi.patch(`/admin/users/${targetId}/unblock`, {
          reason: blockReason || 'Unblocked by administrator',
        });
        if (res.data.success) {
          setProviders((prev) =>
            prev.map((p) =>
              p._id === targetProvider._id
                ? { ...p, isBlocked: false, blockedAt: null, blockedReason: null }
                : p
            )
          );
          toast.success('Healthcare provider unblocked.');
          setBlockModalOpen(false);
        }
      } else {
        const res = await adminApi.patch(`/admin/users/${targetId}/block`, {
          reason: blockReason.trim(),
        });
        if (res.data.success) {
          setProviders((prev) =>
            prev.map((p) =>
              p._id === targetProvider._id
                ? { ...p, isBlocked: true, blockedAt: new Date().toISOString(), blockedReason: blockReason.trim() }
                : p
            )
          );
          toast.success('Healthcare provider blocked.');
          setBlockModalOpen(false);
        }
      }
    } catch (err: any) {
      setBlockActionError(err.response?.data?.message || 'Block action failed. Please try again.');
    } finally {
      setBlockSubmitting(false);
    }
  };

  const getStatusBadgeVariant = (status?: string): BadgeVariant => {
    const s = String(status || '').toUpperCase();
    if (['VERIFIED', 'COMPLETED', 'ACCEPTED'].includes(s)) return 'success';
    if (['REJECTED', 'CANCELLED', 'FAILED'].includes(s)) return 'danger';
    if (['IN_PROGRESS', 'ASSIGNED'].includes(s)) return 'info';
    return 'warning';
  };

  const columns: TableColumn<any>[] = [
    {
      key: 'provider',
      header: 'Provider',
      render: (p) => {
        const photoUrl = p.photo && !failedImages[`row-${p._id}`] ? resolveAdminPhotoUrl(p.photo) : null;
        return (
          <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2] }}>
            {photoUrl ? (
              <img
                src={photoUrl}
                alt={p.fullName}
                onError={() => markImageFailed(`row-${p._id}`)}
                style={{ width: '38px', height: '38px', borderRadius: tokens.radius.full, objectFit: 'cover', flexShrink: 0 }}
              />
            ) : (
              <div
                style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: tokens.radius.full,
                  backgroundColor: p.isBlocked ? tokens.colors.dangerBg : tokens.colors.warningBg,
                  color: p.isBlocked ? tokens.colors.dangerText : tokens.colors.warningText,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 700,
                  flexShrink: 0,
                }}
              >
                {p.fullName ? p.fullName.charAt(0).toUpperCase() : 'P'}
              </div>
            )}
            <div>
              <div style={{ fontWeight: 700, color: tokens.colors.text }}>{p.fullName}</div>
              <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.primary, fontWeight: 600 }}>
                ₹{p.chargesPerSession}/session
              </div>
            </div>
          </div>
        );
      },
    },
    {
      key: 'category',
      header: 'Category & Qualification',
      render: (p) => (
        <div>
          <div style={{ fontWeight: 600 }}>{p.categoryName}</div>
          <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>{p.qualification}</div>
        </div>
      ),
    },
    {
      key: 'experience',
      header: 'Experience',
      hideOnMobile: true,
      render: (p) => <strong>{p.experienceYears} yrs</strong>,
    },
    {
      key: 'contact',
      header: 'Contact Details',
      render: (p) => (
        <div>
          <div>{p.phone}</div>
          <div style={{ color: tokens.colors.textMuted, fontSize: tokens.fontSize.xs }}>{p.email}</div>
        </div>
      ),
    },
    {
      key: 'location',
      header: 'Location',
      hideOnMobile: true,
      render: (p) => (
        <div>
          <div>{p.city || 'N/A'}</div>
          <div style={{ color: tokens.colors.textMuted, fontSize: tokens.fontSize.xs }}>
            {p.pincode ? `PIN: ${p.pincode}` : 'India'}
          </div>
        </div>
      ),
    },
    {
      key: 'verification',
      header: 'Verification',
      render: (p) => (
        <Badge variant={getStatusBadgeVariant(p.verificationStatus)}>
          {p.verificationStatus === 'VERIFIED' ? 'VERIFIED' : p.verificationStatus === 'REJECTED' ? 'REJECTED' : 'PENDING'}
        </Badge>
      ),
    },
    {
      key: 'account',
      header: 'Account',
      render: (p) => {
        if (p.isBlocked) {
          return (
            <div>
              <Badge variant="danger">BLOCKED</Badge>
              {p.blockedReason ? (
                <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.dangerText, marginTop: '4px', maxWidth: '170px' }}>
                  <strong>Reason:</strong> {p.blockedReason}
                </div>
              ) : null}
              {p.blockedAt ? (
                <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
                  {new Date(p.blockedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                </div>
              ) : null}
            </div>
          );
        }
        return <Badge variant={p.isActive ? 'success' : 'danger'}>{p.isActive ? 'ACTIVE' : 'SUSPENDED'}</Badge>;
      },
    },
    {
      key: 'bookings',
      header: 'Bookings',
      hideOnMobile: true,
      render: (p) => (
        <div>
          <strong style={{ color: tokens.colors.primary }}>{p.totalBookings}</strong> total
          <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.successText }}>{p.completedBookings} done</div>
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (p) => (
        <div style={{ display: 'flex', gap: tokens.spacing[2], alignItems: 'center', flexWrap: 'wrap' }}>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => handleOpenDetail(p._id)}
            leftIcon={<ExternalLink size={14} strokeWidth={2} />}
          >
            Details
          </Button>
          {p.isBlocked ? (
            <Button
              variant="primary"
              size="sm"
              onClick={() => handleOpenUnblockModal(p)}
              leftIcon={<CheckCircle2 size={14} strokeWidth={2} />}
            >
              Unblock
            </Button>
          ) : (
            <Button
              variant="danger"
              size="sm"
              onClick={() => handleOpenBlockModal(p)}
              leftIcon={<Ban size={14} strokeWidth={2} />}
            >
              Block
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="admin-page-container">
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">{title}</h1>
          <p className="admin-page-subtitle">{subtitle}</p>
        </div>
      </div>

      <Card>
        <form onSubmit={handleSearchSubmit} noValidate className="admin-toolbar">
          <div style={{ flex: 1, minWidth: '220px' }}>
            <Input
              label="Search providers"
              type="text"
              placeholder="Name, Qualification, Phone, or City"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              leftAdornment={<Search size={18} strokeWidth={2} aria-hidden="true" />}
            />
          </div>
          <Button type="submit" variant="primary" leftIcon={<Search size={16} strokeWidth={2} />}>
            Search
          </Button>

          {!initialCategory ? (
            <div style={{ minWidth: '190px' }}>
              <Select
                label="Category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                options={[
                  { value: 'ALL', label: 'All Categories' },
                  { value: 'physiotherapy', label: 'Physiotherapy' },
                  { value: 'occupational-therapy', label: 'Occupational Therapy' },
                  { value: 'elder-care', label: 'Elder Care' },
                ]}
              />
            </div>
          ) : null}

          <div style={{ minWidth: '180px' }}>
            <Select
              label="Verification"
              value={verifFilter}
              onChange={(e) => setVerifFilter(e.target.value)}
              options={[
                { value: 'ALL', label: 'All Statuses' },
                { value: 'PENDING_VERIFICATION', label: 'Pending Approval' },
                { value: 'VERIFIED', label: 'Verified' },
                { value: 'REJECTED', label: 'Rejected' },
              ]}
            />
          </div>

          <div style={{ minWidth: '160px' }}>
            <Select
              label="Account"
              value={activeFilter}
              onChange={(e) => setActiveFilter(e.target.value)}
              options={[
                { value: 'ALL', label: 'All Accounts' },
                { value: 'ACTIVE', label: 'Active' },
                { value: 'BLOCKED', label: 'Blocked' },
                { value: 'INACTIVE', label: 'Suspended' },
              ]}
            />
          </div>
        </form>
      </Card>

      {error ? (
        <EmptyState
          variant="error"
          title="Unable to load healthcare providers"
          description={error}
          actionLabel="Retry"
          onAction={fetchProviders}
        />
      ) : (
        <Table
          caption={title}
          columns={columns}
          data={providers}
          rowKey={(p) => p._id}
          loading={loading}
          emptyState={
            <EmptyState
              icon={<Users size={24} strokeWidth={2} />}
              title="No healthcare providers found"
              description="No registered providers match the selected search and filters."
            />
          }
        />
      )}

      <Modal
        open={Boolean(selectedProviderId)}
        onClose={() => setSelectedProviderId(null)}
        title="Healthcare Provider Dossier"
        description={selectedProviderId ? `Provider User ID: ${selectedProviderId}` : undefined}
        size="lg"
        footer={
          <Button variant="secondary" onClick={() => setSelectedProviderId(null)}>
            Close
          </Button>
        }
      >
        {loadingDetail ? (
          <SkeletonCard lines={5} />
        ) : providerDetail ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}>
            <Card variant="subtle" padding="md">
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: tokens.spacing[4], alignItems: 'center' }}>
                <div style={{ display: 'flex', gap: tokens.spacing[3], alignItems: 'center' }}>
                  {resolveAdminPhotoUrl(providerDetail.provider.photo) && !failedImages[`detail-${providerDetail.provider._id}`] ? (
                    <img
                      src={resolveAdminPhotoUrl(providerDetail.provider.photo)!}
                      alt={providerDetail.provider.fullName}
                      onError={() => markImageFailed(`detail-${providerDetail.provider._id}`)}
                      style={{
                        width: '64px',
                        height: '64px',
                        borderRadius: tokens.radius.full,
                        objectFit: 'cover',
                        border: `2px solid ${tokens.colors.primary}`,
                      }}
                    />
                  ) : (
                    <div
                      style={{
                        width: '64px',
                        height: '64px',
                        borderRadius: tokens.radius.full,
                        backgroundColor: tokens.colors.primary,
                        color: tokens.colors.textInverse,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: tokens.fontSize.xl,
                        fontWeight: 700,
                      }}
                    >
                      {providerDetail.provider.fullName?.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div>
                    <h3 style={{ fontSize: tokens.fontSize.lg, fontWeight: 700, margin: 0 }}>{providerDetail.provider.fullName}</h3>
                    <p style={{ color: tokens.colors.primary, fontWeight: 600, fontSize: tokens.fontSize.sm, margin: '4px 0' }}>
                      {providerDetail.provider.category?.name || 'Healthcare Specialist'} &middot; {providerDetail.provider.qualification} ({providerDetail.provider.experienceYears} yrs exp)
                    </p>
                    <div style={{ color: tokens.colors.textMuted, fontSize: tokens.fontSize.xs, display: 'flex', flexWrap: 'wrap', gap: tokens.spacing[3] }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <Phone size={12} strokeWidth={2} aria-hidden="true" /> {providerDetail.provider.phone}
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <Mail size={12} strokeWidth={2} aria-hidden="true" /> {providerDetail.provider.email}
                      </span>
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: tokens.spacing[2], alignItems: 'center', flexWrap: 'wrap' }}>
                  {providerDetail.provider.verificationStatus !== 'VERIFIED' ? (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => handleApprove(providerDetail.provider._id)}
                      leftIcon={<CheckCircle2 size={16} strokeWidth={2} />}
                    >
                      Approve Credentials
                    </Button>
                  ) : null}

                  {providerDetail.provider.verificationStatus !== 'REJECTED' ? (
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() => {
                        setRejectionModalUser(providerDetail.provider);
                        setRejectionReason('');
                        setRejectionError('');
                      }}
                      leftIcon={<XCircle size={16} strokeWidth={2} />}
                    >
                      Reject Application
                    </Button>
                  ) : null}

                  <Button
                    variant={providerDetail.provider.isActive ? 'secondary' : 'primary'}
                    size="sm"
                    onClick={() => handleToggleActive(providerDetail.provider._id)}
                    leftIcon={providerDetail.provider.isActive ? <Ban size={16} strokeWidth={2} /> : <RefreshCw size={16} strokeWidth={2} />}
                  >
                    {providerDetail.provider.isActive ? 'Suspend Account' : 'Reactivate Account'}
                  </Button>
                </div>
              </div>
            </Card>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: tokens.spacing[3] }}>
              <Card padding="sm">
                <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.textMuted }}>VERIFICATION</span>
                <div style={{ marginTop: tokens.spacing[1] }}>
                  <Badge variant={getStatusBadgeVariant(providerDetail.provider.verificationStatus)}>
                    {providerDetail.provider.verificationStatus}
                  </Badge>
                </div>
                {providerDetail.provider.rejectionReason ? (
                  <p style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.dangerText, marginTop: tokens.spacing[2] }}>
                    Reason: {providerDetail.provider.rejectionReason}
                  </p>
                ) : null}
              </Card>

              <Card padding="sm">
                <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.textMuted }}>SERVICE RATES</span>
                <p style={{ fontWeight: 700, color: tokens.colors.primary, fontSize: tokens.fontSize.base, margin: '4px 0 0' }}>
                  ₹{providerDetail.provider.chargesPerSession} / session
                </p>
                <p style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, marginTop: '4px' }}>
                  Home: {providerDetail.provider.homeVisitAvailable ? 'Yes' : 'No'} &middot; Clinic: {providerDetail.provider.clinicVisitAvailable ? 'Yes' : 'No'}
                </p>
              </Card>

              <Card padding="sm">
                <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.textMuted }}>LOCATION</span>
                <p style={{ fontWeight: 600, fontSize: tokens.fontSize.sm, margin: '4px 0 0' }}>
                  {providerDetail.provider.address || 'Address registered'}
                </p>
                <p style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
                  {providerDetail.provider.city}, {providerDetail.provider.pincode}
                </p>
              </Card>

              <Card padding="sm">
                <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.textMuted }}>EARNINGS &amp; PAYOUTS</span>
                <p style={{ fontWeight: 700, color: tokens.colors.successText, fontSize: tokens.fontSize.base, margin: '4px 0 0' }}>
                  ₹{providerDetail.earningsSummary?.netEarnings || 0} Net
                </p>
                <p style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, marginTop: '4px' }}>
                  Gross: ₹{providerDetail.earningsSummary?.grossTotal || 0} &middot; Fee: ₹{providerDetail.earningsSummary?.platformFees || 0}
                </p>
              </Card>
            </div>

            <div>
              <h4 style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, marginBottom: tokens.spacing[2] }}>
                Offered Services / Treatments
              </h4>
              <div style={{ display: 'flex', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
                {providerDetail.provider.servicesOffered?.length ? (
                  providerDetail.provider.servicesOffered.map((srv: any) => (
                    <Badge key={srv._id || srv} variant="neutral" hideIcon>
                      {srv.name || 'Treatment Service'}
                    </Badge>
                  ))
                ) : (
                  <span style={{ fontSize: tokens.fontSize.sm, color: tokens.colors.textMuted }}>No services mapped yet.</span>
                )}
              </div>
            </div>

            <div>
              <h4 style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, marginBottom: tokens.spacing[2], display: 'flex', alignItems: 'center', gap: tokens.spacing[2] }}>
                <Users size={16} strokeWidth={2} color={tokens.colors.primary} aria-hidden="true" />
                Healthcare Team Members ({providerDetail.teamMembers?.length || 0}/10)
              </h4>
              {!providerDetail.teamMembers?.length ? (
                <p style={{ color: tokens.colors.textMuted, fontSize: tokens.fontSize.sm }}>
                  Individual provider (no sub-team members added).
                </p>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: tokens.spacing[3] }}>
                  {providerDetail.teamMembers.map((tm: any) => {
                    const tmPhoto = tm.photo && !failedImages[`tm-${tm._id}`] ? resolveAdminPhotoUrl(tm.photo) : null;
                    return (
                      <Card key={tm._id} variant="subtle" padding="sm">
                        <div style={{ display: 'flex', gap: tokens.spacing[3], alignItems: 'center' }}>
                          <div
                            style={{
                              width: '48px',
                              height: '48px',
                              borderRadius: tokens.radius.full,
                              overflow: 'hidden',
                              backgroundColor: tokens.colors.primaryLight,
                              border: `2px solid ${tokens.colors.primaryBorder}`,
                              flexShrink: 0,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            {tmPhoto ? (
                              <img
                                src={tmPhoto}
                                alt={tm.fullName}
                                onError={() => markImageFailed(`tm-${tm._id}`)}
                                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                              />
                            ) : (
                              <strong>{tm.fullName?.charAt(0)}</strong>
                            )}
                          </div>

                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontWeight: 700, fontSize: tokens.fontSize.sm }}>{tm.fullName}</div>
                            <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
                              {tm.category} &middot; {tm.qualification} ({tm.experienceYears} Yrs)
                            </div>
                            <div style={{ marginTop: '4px' }}>
                              <Badge variant={getStatusBadgeVariant(tm.verificationStatus)}>{tm.verificationStatus}</Badge>
                            </div>
                            <div style={{ display: 'flex', gap: tokens.spacing[1], marginTop: tokens.spacing[2], flexWrap: 'wrap' }}>
                              {tm.qualificationDocIds?.[0]?._id ? (
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  onClick={() =>
                                    setViewingTeamDoc({
                                      docId: tm.qualificationDocIds[0]._id,
                                      docType: `${tm.fullName} Qualification`,
                                      originalName: tm.qualificationDocIds[0].originalName || 'certificate',
                                    })
                                  }
                                  leftIcon={<Eye size={12} strokeWidth={2} />}
                                >
                                  Cert
                                </Button>
                              ) : null}
                              {tm.idProofDocId?._id ? (
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  onClick={() =>
                                    setViewingTeamDoc({
                                      docId: tm.idProofDocId._id,
                                      docType: `${tm.fullName} ID Proof`,
                                      originalName: tm.idProofDocId.originalName || 'id-proof',
                                    })
                                  }
                                  leftIcon={<Eye size={12} strokeWidth={2} />}
                                >
                                  ID
                                </Button>
                              ) : null}
                            </div>
                          </div>

                          <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[1] }}>
                            {tm.verificationStatus !== 'VERIFIED' ? (
                              <Button
                                type="button"
                                variant="primary"
                                size="sm"
                                disabled={teamVerifySubmitting}
                                onClick={() => handleVerifyTeamMember(tm._id, 'VERIFIED')}
                              >
                                Approve
                              </Button>
                            ) : null}
                            {tm.verificationStatus !== 'REJECTED' ? (
                              <Button
                                type="button"
                                variant="danger"
                                size="sm"
                                disabled={teamVerifySubmitting}
                                onClick={() => {
                                  setRejectTeamMemberTarget(tm);
                                  setTeamRejectReason('');
                                  setTeamRejectError('');
                                }}
                              >
                                Reject
                              </Button>
                            ) : null}
                          </div>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <h4 style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, marginBottom: tokens.spacing[2], display: 'flex', alignItems: 'center', gap: tokens.spacing[2] }}>
                <Calendar size={16} strokeWidth={2} color={tokens.colors.primary} aria-hidden="true" />
                Patient Appointments History ({providerDetail.bookings?.length || 0})
              </h4>
              <Table
                caption="Provider appointment history"
                data={providerDetail.bookings || []}
                rowKey={(b: any) => b._id}
                emptyState={<EmptyState title="No bookings yet" description="No booking records linked to this provider." />}
                columns={[
                  { key: 'num', header: 'Booking #', render: (b) => <strong>#{b.bookingNumber}</strong> },
                  {
                    key: 'customer',
                    header: 'Customer',
                    render: (b) => (
                      <div>
                        <div>{b.customerDetails?.name}</div>
                        <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>{b.customerDetails?.phone}</div>
                      </div>
                    ),
                  },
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
                  {
                    key: 'date',
                    header: 'Date & Slot',
                    hideOnMobile: true,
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
                  { key: 'status', header: 'Status', render: (b) => <Badge variant={getStatusBadgeVariant(b.status)}>{b.status}</Badge> },
                ]}
              />
            </div>
          </div>
        ) : (
          <EmptyState variant="error" title="Failed to load provider details" />
        )}
      </Modal>

      {viewingTeamDoc ? (
        <DocumentViewerModal
          docId={viewingTeamDoc.docId}
          docType={viewingTeamDoc.docType}
          originalName={viewingTeamDoc.originalName}
          onClose={() => setViewingTeamDoc(null)}
        />
      ) : null}

      <Modal
        open={Boolean(rejectTeamMemberTarget)}
        onClose={() => {
          if (!teamVerifySubmitting) setRejectTeamMemberTarget(null);
        }}
        title="Reject Team Member"
        description={rejectTeamMemberTarget ? `Reject credentials for ${rejectTeamMemberTarget.fullName}` : undefined}
        size="sm"
        initialFocusRef={teamRejectInputRef}
        footer={
          <>
            <Button variant="secondary" disabled={teamVerifySubmitting} onClick={() => setRejectTeamMemberTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={teamVerifySubmitting}
              onClick={() => {
                if (!teamRejectReason.trim()) {
                  setTeamRejectError('Enter a reason for rejecting this team member.');
                  window.setTimeout(() => teamRejectInputRef.current?.focus(), 0);
                  return;
                }
                if (rejectTeamMemberTarget) {
                  handleVerifyTeamMember(rejectTeamMemberTarget._id, 'REJECTED', teamRejectReason.trim());
                }
              }}
            >
              Confirm Rejection
            </Button>
          </>
        }
      >
        <Input
          ref={teamRejectInputRef}
          label="Rejection Reason"
          required
          value={teamRejectReason}
          onChange={(e) => {
            setTeamRejectReason(e.target.value);
            if (teamRejectError && e.target.value.trim()) setTeamRejectError('');
          }}
          error={teamRejectError}
          placeholder="e.g., Qualification certificate is unclear or expired"
        />
      </Modal>

      <Modal
        open={Boolean(rejectionModalUser)}
        onClose={() => {
          if (!rejectSubmitting) setRejectionModalUser(null);
        }}
        title="Reject Provider Credentials"
        description={
          rejectionModalUser
            ? `State the reason for rejecting ${rejectionModalUser.fullName || rejectionModalUser.name}`
            : undefined
        }
        size="sm"
        initialFocusRef={rejectTextareaRef}
      >
        <form ref={rejectFormRef} onSubmit={handleRejectSubmit} noValidate>
          <div className="form-group">
            <label htmlFor="providerRejectReason" className="form-label">
              Rejection Reason <span style={{ color: tokens.colors.danger }}>*</span>
            </label>
            <textarea
              ref={rejectTextareaRef}
              id="providerRejectReason"
              name="rejectionReason"
              rows={3}
              required
              aria-invalid={Boolean(rejectionError) || undefined}
              value={rejectionReason}
              onChange={(e) => {
                setRejectionReason(e.target.value);
                if (rejectionError && e.target.value.trim()) setRejectionError('');
              }}
              className="form-textarea"
              placeholder="e.g., Council registration certificate expired or unreadable."
            />
            {rejectionError ? (
              <div role="alert" className="ui-field__error" style={{ marginTop: tokens.spacing[1] }}>
                {rejectionError}
              </div>
            ) : null}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: tokens.spacing[3] }}>
            <Button type="button" variant="secondary" disabled={rejectSubmitting} onClick={() => setRejectionModalUser(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" loading={rejectSubmitting}>
              Confirm Rejection
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={blockModalOpen && Boolean(targetProvider)}
        onClose={() => {
          if (!blockSubmitting) setBlockModalOpen(false);
        }}
        title={isUnblocking ? 'Unblock Healthcare Provider' : 'Block Healthcare Provider'}
        description={targetProvider ? `${targetProvider.fullName} (${targetProvider.email})` : undefined}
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
              ? 'Are you sure you want to unblock this provider? Their account will be restored so they appear in searches and can accept bookings.'
              : 'Are you sure you want to block this provider? Blocked providers cannot log in, active sessions are invalidated, and they are hidden from public directories.'}
          </p>

          {blockActionError ? (
            <div role="alert" className="ui-field__error">
              {blockActionError}
            </div>
          ) : null}

          {!isUnblocking ? (
            <div>
              <label htmlFor="providerBlockReason" className="form-label">
                Reason for Blocking <span style={{ color: tokens.colors.danger }}>*</span>
              </label>
              <textarea
                ref={blockReasonRef}
                id="providerBlockReason"
                rows={3}
                aria-invalid={Boolean(blockActionError) || undefined}
                value={blockReason}
                onChange={(e) => {
                  setBlockReason(e.target.value);
                  if (blockActionError && e.target.value.trim()) setBlockActionError(null);
                }}
                placeholder="Enter specific violation reason (e.g., Unverified credentials, patient safety complaint)..."
                className="form-textarea"
              />
            </div>
          ) : targetProvider?.blockedReason ? (
            <Card variant="subtle" padding="sm">
              <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, fontWeight: 700 }}>
                Previous Block Reason:
              </div>
              <div style={{ fontSize: tokens.fontSize.sm, color: tokens.colors.dangerText, marginTop: '4px' }}>
                {targetProvider.blockedReason}
              </div>
            </Card>
          ) : null}
        </div>
      </Modal>
    </div>
  );
};
