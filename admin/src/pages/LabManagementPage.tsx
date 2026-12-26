import React, { useEffect, useRef, useState } from 'react';
import adminApi, { getAdminApiBaseUrl } from '../api/adminClient';
import { DocumentViewerModal } from '../components/DocumentViewerModal';
import {
  Search,
  FlaskConical,
  CheckCircle2,
  XCircle,
  Ban,
  RefreshCw,
  ExternalLink,
  Calendar,
  Eye,
  Users,
  FileText,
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

export const LabManagementPage: React.FC = () => {
  const toast = useToast();
  const rejectFormRef = useRef<HTMLFormElement>(null);
  const rejectTextareaRef = useRef<HTMLTextAreaElement>(null);
  const blockReasonRef = useRef<HTMLTextAreaElement>(null);
  const empRejectInputRef = useRef<HTMLInputElement>(null);

  const [labs, setLabs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [verifFilter, setVerifFilter] = useState('ALL');
  const [activeFilter, setActiveFilter] = useState('ALL');
  const [selectedLabId, setSelectedLabId] = useState<string | null>(null);
  const [labDetail, setLabDetail] = useState<any | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [viewingDoc, setViewingDoc] = useState<{
    docId: string;
    docType: string;
    originalName: string;
  } | null>(null);

  const [rejectEmpTarget, setRejectEmpTarget] = useState<any | null>(null);
  const [empRejectReason, setEmpRejectReason] = useState('');
  const [empRejectError, setEmpRejectError] = useState('');
  const [empSubmitting, setEmpSubmitting] = useState(false);

  const [rejectionModalUser, setRejectionModalUser] = useState<any | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [rejectionError, setRejectionError] = useState('');
  const [rejectSubmitting, setRejectSubmitting] = useState(false);

  const [blockModalOpen, setBlockModalOpen] = useState(false);
  const [targetLab, setTargetLab] = useState<any | null>(null);
  const [isUnblocking, setIsUnblocking] = useState(false);
  const [blockReason, setBlockReason] = useState('');
  const [blockSubmitting, setBlockSubmitting] = useState(false);
  const [blockActionError, setBlockActionError] = useState<string | null>(null);

  const markImageFailed = (key: string) => {
    setFailedImages((prev) => ({ ...prev, [key]: true }));
  };

  const fetchLabs = async () => {
    setLoading(true);
    setError(null);
    try {
      let query = `search=${encodeURIComponent(searchQuery)}&`;
      if (verifFilter !== 'ALL') query += `verificationStatus=${verifFilter}&`;
      if (activeFilter === 'BLOCKED') {
        query += `status=BLOCKED&`;
      } else if (activeFilter !== 'ALL') {
        query += `isActive=${activeFilter === 'ACTIVE'}&`;
      }

      const res = await adminApi.get(`/admin/labs?${query}`);
      if (res.data.success) {
        setLabs(res.data.labs || []);
      }
    } catch (err: any) {
      console.error('Failed to load diagnostic labs', err);
      setError(err.response?.data?.message || 'Failed to load diagnostic labs.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLabs();
  }, [verifFilter, activeFilter]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchLabs();
  };

  const handleOpenDetail = async (labId: string) => {
    setSelectedLabId(labId);
    setLoadingDetail(true);
    setLabDetail(null);
    try {
      const res = await adminApi.get(`/admin/labs/${labId}`);
      if (res.data.success) {
        setLabDetail(res.data);
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to load lab profile.');
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleApprove = async (userId: string) => {
    try {
      const res = await adminApi.patch(`/verifications/${userId}`, { status: 'VERIFIED' });
      if (res.data.success) {
        toast.success('Diagnostic center verified successfully.');
        fetchLabs();
        if (selectedLabId === userId) handleOpenDetail(userId);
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
      setRejectionError('Enter a reason before rejecting this laboratory application.');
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
        toast.success('Laboratory application rejected.');
        setRejectionModalUser(null);
        setRejectionReason('');
        fetchLabs();
        if (selectedLabId) setSelectedLabId(null);
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Rejection failed.');
    } finally {
      setRejectSubmitting(false);
    }
  };

  const handleToggleActive = async (userId: string) => {
    try {
      const res = await adminApi.patch(`/admin/labs/${userId}/status`);
      if (res.data.success) {
        toast.success(res.data.message || 'Lab status updated.');
        fetchLabs();
        if (selectedLabId === userId) handleOpenDetail(userId);
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Status update failed.');
    }
  };

  const handleVerifyLabDocument = async (docId: string, status: 'VERIFIED' | 'REJECTED', reason?: string) => {
    try {
      await adminApi.post(`/admin/verify-document/${docId}`, { status, rejectionReason: reason });
      toast.success(`Document ${status === 'VERIFIED' ? 'verified' : 'rejected'}.`);
      if (selectedLabId) await handleOpenDetail(selectedLabId);
      fetchLabs();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Document verification update failed.');
    }
  };

  const handleVerifyLabEmployee = async (empId: string, status: 'VERIFIED' | 'REJECTED', reason?: string) => {
    setEmpSubmitting(true);
    try {
      await adminApi.patch(`/admin/lab-employees/${empId}/verify`, { status, rejectionReason: reason });
      toast.success(`Phlebotomist ${status === 'VERIFIED' ? 'approved' : 'rejected'}.`);
      setRejectEmpTarget(null);
      setEmpRejectReason('');
      setEmpRejectError('');
      if (selectedLabId) await handleOpenDetail(selectedLabId);
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Phlebotomist verification failed.');
    } finally {
      setEmpSubmitting(false);
    }
  };

  const handleOpenBlockModal = (lab: any) => {
    setTargetLab(lab);
    setIsUnblocking(false);
    setBlockReason('');
    setBlockActionError(null);
    setBlockModalOpen(true);
  };

  const handleOpenUnblockModal = (lab: any) => {
    setTargetLab(lab);
    setIsUnblocking(true);
    setBlockReason('');
    setBlockActionError(null);
    setBlockModalOpen(true);
  };

  const handleConfirmBlockAction = async () => {
    if (!targetLab) return;
    setBlockActionError(null);

    if (!isUnblocking && !blockReason.trim()) {
      setBlockActionError('Enter a reason before blocking this lab.');
      window.setTimeout(() => blockReasonRef.current?.focus(), 0);
      return;
    }

    setBlockSubmitting(true);
    try {
      const targetId = targetLab.userId || targetLab._id;
      if (isUnblocking) {
        const res = await adminApi.patch(`/admin/users/${targetId}/unblock`, {
          reason: blockReason || 'Unblocked by administrator',
        });
        if (res.data.success) {
          setLabs((prev) =>
            prev.map((l) =>
              l._id === targetLab._id
                ? { ...l, isBlocked: false, blockedAt: null, blockedReason: null }
                : l
            )
          );
          toast.success('Diagnostic lab unblocked.');
          setBlockModalOpen(false);
        }
      } else {
        const res = await adminApi.patch(`/admin/users/${targetId}/block`, {
          reason: blockReason.trim(),
        });
        if (res.data.success) {
          setLabs((prev) =>
            prev.map((l) =>
              l._id === targetLab._id
                ? { ...l, isBlocked: true, blockedAt: new Date().toISOString(), blockedReason: blockReason.trim() }
                : l
            )
          );
          toast.success('Diagnostic lab blocked.');
          setBlockModalOpen(false);
        }
      }
    } catch (err: any) {
      setBlockActionError(err.response?.data?.message || 'Block action failed. Please try again.');
    } finally {
      setBlockSubmitting(false);
    }
  };

  const getBadgeVariant = (status?: string): BadgeVariant => {
    const s = String(status || '').toUpperCase();
    if (['VERIFIED', 'COMPLETED', 'ACCEPTED'].includes(s)) return 'success';
    if (['REJECTED', 'CANCELLED', 'FAILED'].includes(s)) return 'danger';
    if (['IN_PROGRESS', 'ASSIGNED'].includes(s)) return 'info';
    return 'warning';
  };

  const columns: TableColumn<any>[] = [
    {
      key: 'lab',
      header: 'Diagnostic Lab',
      render: (l) => (
        <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2] }}>
          <div
            style={{
              width: '38px',
              height: '38px',
              borderRadius: tokens.radius.sm,
              backgroundColor: l.isBlocked ? tokens.colors.dangerBg : tokens.colors.primaryLight,
              color: l.isBlocked ? tokens.colors.dangerText : tokens.colors.primary,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <FlaskConical size={20} strokeWidth={2} aria-hidden="true" />
          </div>
          <div>
            <div style={{ fontWeight: 700 }}>{l.labName}</div>
            <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
              {l.testsOffered?.length || 0} Pathology Panels
            </div>
          </div>
        </div>
      ),
    },
    { key: 'contactPerson', header: 'Contact Person', hideOnMobile: true, render: (l) => <strong>{l.contactPerson}</strong> },
    {
      key: 'contact',
      header: 'Phone & Email',
      render: (l) => (
        <div>
          <div>{l.phone}</div>
          <div style={{ color: tokens.colors.textMuted, fontSize: tokens.fontSize.xs }}>{l.email}</div>
        </div>
      ),
    },
    {
      key: 'address',
      header: 'Address / City',
      hideOnMobile: true,
      render: (l) => (
        <div>
          <div>{l.addressLine1}</div>
          <div style={{ color: tokens.colors.textMuted, fontSize: tokens.fontSize.xs }}>
            {l.city}, {l.state} - {l.pincode}
          </div>
        </div>
      ),
    },
    {
      key: 'fees',
      header: 'Collection Fee',
      hideOnMobile: true,
      render: (l) => (
        <div>
          <strong style={{ color: tokens.colors.primary }}>₹{l.homeCollectionFee || 150}</strong>
          <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>Home Collection</div>
        </div>
      ),
    },
    {
      key: 'verification',
      header: 'Verification',
      render: (l) => (
        <Badge variant={getBadgeVariant(l.verificationStatus)}>
          {l.verificationStatus === 'VERIFIED' ? 'VERIFIED' : l.verificationStatus === 'REJECTED' ? 'REJECTED' : 'PENDING'}
        </Badge>
      ),
    },
    {
      key: 'account',
      header: 'Account',
      render: (l) => {
        if (l.isBlocked) {
          return (
            <div>
              <Badge variant="danger">BLOCKED</Badge>
              {l.blockedReason ? (
                <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.dangerText, marginTop: '4px', maxWidth: '170px' }}>
                  <strong>Reason:</strong> {l.blockedReason}
                </div>
              ) : null}
              {l.blockedAt ? (
                <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
                  {new Date(l.blockedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                </div>
              ) : null}
            </div>
          );
        }
        return <Badge variant={l.isActive ? 'success' : 'danger'}>{l.isActive ? 'ACTIVE' : 'SUSPENDED'}</Badge>;
      },
    },
    {
      key: 'orders',
      header: 'Orders',
      hideOnMobile: true,
      render: (l) => (
        <div>
          <strong style={{ color: tokens.colors.primary }}>{l.totalBookings}</strong> total
          <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.successText }}>{l.completedBookings} completed</div>
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (l) => (
        <div style={{ display: 'flex', gap: tokens.spacing[2], alignItems: 'center', flexWrap: 'wrap' }}>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => handleOpenDetail(l._id)}
            leftIcon={<ExternalLink size={14} strokeWidth={2} />}
          >
            Details
          </Button>
          {l.isBlocked ? (
            <Button
              variant="primary"
              size="sm"
              onClick={() => handleOpenUnblockModal(l)}
              leftIcon={<CheckCircle2 size={14} strokeWidth={2} />}
            >
              Unblock
            </Button>
          ) : (
            <Button
              variant="danger"
              size="sm"
              onClick={() => handleOpenBlockModal(l)}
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
          <h1 className="admin-page-title">Diagnostic Labs Directory</h1>
          <p className="admin-page-subtitle">
            Manage diagnostic centers, verify clinical pathology licenses, and inspect test orders.
          </p>
        </div>
      </div>

      <Card>
        <form onSubmit={handleSearchSubmit} noValidate className="admin-toolbar">
          <div style={{ flex: 1, minWidth: '240px' }}>
            <Input
              label="Search labs"
              type="text"
              placeholder="Lab Name, Director, Phone, or City"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              leftAdornment={<Search size={18} strokeWidth={2} aria-hidden="true" />}
            />
          </div>
          <Button type="submit" variant="primary" leftIcon={<Search size={16} strokeWidth={2} />}>
            Search
          </Button>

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
          title="Unable to load diagnostic labs"
          description={error}
          actionLabel="Retry"
          onAction={fetchLabs}
        />
      ) : (
        <Table
          caption="Diagnostic laboratories directory"
          columns={columns}
          data={labs}
          rowKey={(l) => l._id}
          loading={loading}
          emptyState={
            <EmptyState
              icon={<FlaskConical size={24} strokeWidth={2} />}
              title="No diagnostic labs found"
              description="No lab centers match your current search and status filters."
            />
          }
        />
      )}

      <Modal
        open={Boolean(selectedLabId)}
        onClose={() => setSelectedLabId(null)}
        title="Diagnostic Lab Dossier"
        description={selectedLabId ? `Lab User ID: ${selectedLabId}` : undefined}
        size="lg"
        footer={
          <Button variant="secondary" onClick={() => setSelectedLabId(null)}>
            Close
          </Button>
        }
      >
        {loadingDetail ? (
          <SkeletonCard lines={5} />
        ) : labDetail ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}>
            <Card variant="subtle" padding="md">
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: tokens.spacing[4], alignItems: 'center' }}>
                <div style={{ display: 'flex', gap: tokens.spacing[3], alignItems: 'center' }}>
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
                      overflow: 'hidden',
                      border: `2px solid ${tokens.colors.primary}`,
                      flexShrink: 0,
                    }}
                  >
                    {resolveAdminPhotoUrl(labDetail.lab.ownerPhoto) && !failedImages[`lab-${labDetail.lab._id}`] ? (
                      <img
                        src={resolveAdminPhotoUrl(labDetail.lab.ownerPhoto)!}
                        alt={labDetail.lab.ownerFullName || labDetail.lab.labName}
                        onError={() => markImageFailed(`lab-${labDetail.lab._id}`)}
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                    ) : (
                      <FlaskConical size={28} strokeWidth={2} aria-hidden="true" />
                    )}
                  </div>
                  <div>
                    <h3 style={{ fontSize: tokens.fontSize.lg, fontWeight: 700, margin: 0 }}>{labDetail.lab.labName}</h3>
                    <p style={{ color: tokens.colors.primary, fontWeight: 600, fontSize: tokens.fontSize.sm, margin: '4px 0' }}>
                      Owner: {labDetail.lab.ownerFullName || labDetail.lab.contactPerson}
                      {labDetail.lab.carePulseId ? ` (${labDetail.lab.carePulseId})` : ''}
                    </p>
                    <div style={{ color: tokens.colors.textMuted, fontSize: tokens.fontSize.xs, display: 'flex', flexWrap: 'wrap', gap: tokens.spacing[3] }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <Phone size={12} strokeWidth={2} aria-hidden="true" /> {labDetail.lab.phone}
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <Mail size={12} strokeWidth={2} aria-hidden="true" /> {labDetail.lab.email}
                      </span>
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: tokens.spacing[2], alignItems: 'center', flexWrap: 'wrap' }}>
                  {labDetail.lab.verificationStatus !== 'VERIFIED' ? (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => handleApprove(labDetail.lab._id)}
                      leftIcon={<CheckCircle2 size={16} strokeWidth={2} />}
                    >
                      Approve Lab
                    </Button>
                  ) : null}

                  {labDetail.lab.verificationStatus !== 'REJECTED' ? (
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() => {
                        setRejectionModalUser(labDetail.lab);
                        setRejectionReason('');
                        setRejectionError('');
                      }}
                      leftIcon={<XCircle size={16} strokeWidth={2} />}
                    >
                      Reject Application
                    </Button>
                  ) : null}

                  <Button
                    variant={labDetail.lab.isActive ? 'secondary' : 'primary'}
                    size="sm"
                    onClick={() => handleToggleActive(labDetail.lab._id)}
                    leftIcon={labDetail.lab.isActive ? <Ban size={16} strokeWidth={2} /> : <RefreshCw size={16} strokeWidth={2} />}
                  >
                    {labDetail.lab.isActive ? 'Suspend Lab' : 'Reactivate Lab'}
                  </Button>
                </div>
              </div>
            </Card>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: tokens.spacing[3] }}>
              <Card padding="sm">
                <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.textMuted }}>VERIFICATION</span>
                <div style={{ marginTop: tokens.spacing[1] }}>
                  <Badge variant={getBadgeVariant(labDetail.lab.verificationStatus)}>{labDetail.lab.verificationStatus}</Badge>
                </div>
              </Card>

              <Card padding="sm">
                <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.textMuted }}>COLLECTION FEES</span>
                <p style={{ fontWeight: 700, color: tokens.colors.primary, fontSize: tokens.fontSize.base, margin: '4px 0 0' }}>
                  ₹{labDetail.lab.homeCollectionFee} / visit
                </p>
                <p style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, marginTop: '4px' }}>
                  Home Collection: {labDetail.lab.homeSampleCollectionAvailable ? 'Yes' : 'No'}
                </p>
              </Card>

              <Card padding="sm">
                <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.textMuted }}>ADDRESS</span>
                <p style={{ fontWeight: 600, fontSize: tokens.fontSize.sm, margin: '4px 0 0' }}>
                  {labDetail.lab.addressLine1} {labDetail.lab.addressLine2}
                </p>
                <p style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
                  {labDetail.lab.city}, {labDetail.lab.state} - {labDetail.lab.pincode}
                </p>
              </Card>
            </div>

            <div>
              <h4 style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, marginBottom: tokens.spacing[2], display: 'flex', alignItems: 'center', gap: tokens.spacing[2] }}>
                <FileText size={16} strokeWidth={2} color={tokens.colors.primary} aria-hidden="true" />
                Uploaded Documents &amp; Compliance
              </h4>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: tokens.spacing[3] }}>
                {(labDetail.documents || []).map((doc: any, idx: number) => (
                  <Card key={`${doc.documentType}-${idx}`} variant="subtle" padding="sm">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: tokens.spacing[2] }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 700, fontSize: tokens.fontSize.sm }}>{doc.label}</div>
                        <div style={{ marginTop: '4px' }}>
                          <Badge variant={getBadgeVariant(doc.status)}>{doc.status}</Badge>
                        </div>
                      </div>
                      {doc.docId ? (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            setViewingDoc({
                              docId: doc.docId,
                              docType: doc.label,
                              originalName: doc.originalName || doc.label,
                            })
                          }
                          leftIcon={<Eye size={14} strokeWidth={2} />}
                        >
                          Review
                        </Button>
                      ) : null}
                    </div>
                  </Card>
                ))}
              </div>
            </div>

            <div>
              <h4 style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, marginBottom: tokens.spacing[2], display: 'flex', alignItems: 'center', gap: tokens.spacing[2] }}>
                <Users size={16} strokeWidth={2} color={tokens.colors.primary} aria-hidden="true" />
                Phlebotomist Fleet ({labDetail.employees?.length || 0})
              </h4>
              {!labDetail.employees?.length ? (
                <p style={{ color: tokens.colors.textMuted, fontSize: tokens.fontSize.sm }}>
                  No phlebotomists added by this diagnostic centre yet.
                </p>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: tokens.spacing[3] }}>
                  {labDetail.employees.map((emp: any) => {
                    const empPhoto = emp.photo && !failedImages[`emp-${emp._id}`] ? resolveAdminPhotoUrl(emp.photo) : null;
                    return (
                      <Card key={emp._id} padding="sm">
                        <div style={{ display: 'flex', gap: tokens.spacing[3], alignItems: 'center' }}>
                          <div
                            style={{
                              width: '48px',
                              height: '48px',
                              borderRadius: tokens.radius.full,
                              overflow: 'hidden',
                              backgroundColor: tokens.colors.primaryLight,
                              flexShrink: 0,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            {empPhoto ? (
                              <img
                                src={empPhoto}
                                alt={emp.fullName}
                                onError={() => markImageFailed(`emp-${emp._id}`)}
                                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                              />
                            ) : (
                              <strong>{emp.fullName?.charAt(0)}</strong>
                            )}
                          </div>

                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontWeight: 700, fontSize: tokens.fontSize.sm }}>{emp.fullName}</div>
                            <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
                              {emp.qualification || emp.role} &middot; {emp.phone}
                            </div>
                            <div style={{ marginTop: '4px' }}>
                              <Badge variant={getBadgeVariant(emp.verificationStatus)}>
                                {emp.verificationStatus || 'PENDING_VERIFICATION'}
                              </Badge>
                            </div>
                          </div>

                          <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[1] }}>
                            {emp.verificationStatus !== 'VERIFIED' ? (
                              <Button
                                type="button"
                                variant="primary"
                                size="sm"
                                disabled={empSubmitting}
                                onClick={() => handleVerifyLabEmployee(emp._id, 'VERIFIED')}
                              >
                                Approve
                              </Button>
                            ) : null}
                            {emp.verificationStatus !== 'REJECTED' ? (
                              <Button
                                type="button"
                                variant="danger"
                                size="sm"
                                disabled={empSubmitting}
                                onClick={() => {
                                  setRejectEmpTarget(emp);
                                  setEmpRejectReason('');
                                  setEmpRejectError('');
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
              <h4 style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, marginBottom: tokens.spacing[2] }}>
                Pathology &amp; Blood Tests Offered ({labDetail.lab.testsOffered?.length || 0})
              </h4>
              <div style={{ display: 'flex', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
                {labDetail.lab.testsOffered?.map((t: any) => (
                  <Badge key={t._id || t} variant="info" hideIcon>
                    {t.name || 'Pathology Test'} {t.basePrice ? `(₹${t.basePrice})` : ''}
                  </Badge>
                ))}
              </div>
            </div>

            <div>
              <h4 style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, marginBottom: tokens.spacing[2], display: 'flex', alignItems: 'center', gap: tokens.spacing[2] }}>
                <Calendar size={16} strokeWidth={2} color={tokens.colors.primary} aria-hidden="true" />
                Laboratory Test Bookings ({labDetail.bookings?.length || 0})
              </h4>
              <Table
                caption="Laboratory bookings"
                data={labDetail.bookings || []}
                rowKey={(b: any) => b._id}
                emptyState={<EmptyState title="No lab orders placed yet" />}
                columns={[
                  { key: 'num', header: 'Booking #', render: (b) => <strong>#{b.bookingNumber}</strong> },
                  {
                    key: 'patient',
                    header: 'Patient',
                    render: (b) => (
                      <div>
                        <div>{b.customerDetails?.name}</div>
                        <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>{b.customerDetails?.phone}</div>
                      </div>
                    ),
                  },
                  { key: 'test', header: 'Test Package', render: (b) => b.serviceId?.name || 'Laboratory Test' },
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
                  { key: 'status', header: 'Status', render: (b) => <Badge variant={getBadgeVariant(b.status)}>{b.status}</Badge> },
                ]}
              />
            </div>
          </div>
        ) : (
          <EmptyState variant="error" title="Failed to load lab profile details" />
        )}
      </Modal>

      {viewingDoc ? (
        <DocumentViewerModal
          docId={viewingDoc.docId}
          docType={viewingDoc.docType}
          originalName={viewingDoc.originalName}
          onClose={() => setViewingDoc(null)}
          onVerify={(docId) => handleVerifyLabDocument(docId, 'VERIFIED')}
          onReject={(docId, reason) => handleVerifyLabDocument(docId, 'REJECTED', reason)}
        />
      ) : null}

      <Modal
        open={Boolean(rejectEmpTarget)}
        onClose={() => {
          if (!empSubmitting) setRejectEmpTarget(null);
        }}
        title="Reject Phlebotomist"
        description={rejectEmpTarget ? `Enter rejection reason for ${rejectEmpTarget.fullName}` : undefined}
        size="sm"
        initialFocusRef={empRejectInputRef}
        footer={
          <>
            <Button variant="secondary" disabled={empSubmitting} onClick={() => setRejectEmpTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={empSubmitting}
              onClick={() => {
                if (!empRejectReason.trim()) {
                  setEmpRejectError('Enter a reason before rejecting this phlebotomist.');
                  window.setTimeout(() => empRejectInputRef.current?.focus(), 0);
                  return;
                }
                if (rejectEmpTarget) {
                  handleVerifyLabEmployee(rejectEmpTarget._id, 'REJECTED', empRejectReason.trim());
                }
              }}
            >
              Confirm Rejection
            </Button>
          </>
        }
      >
        <Input
          ref={empRejectInputRef}
          label="Rejection Reason"
          required
          value={empRejectReason}
          onChange={(e) => {
            setEmpRejectReason(e.target.value);
            if (empRejectError && e.target.value.trim()) setEmpRejectError('');
          }}
          error={empRejectError}
          placeholder="e.g., DMLT certificate or ID proof missing"
        />
      </Modal>

      <Modal
        open={Boolean(rejectionModalUser)}
        onClose={() => {
          if (!rejectSubmitting) setRejectionModalUser(null);
        }}
        title="Reject Lab License Application"
        description={rejectionModalUser ? `State rejection reason for ${rejectionModalUser.labName}` : undefined}
        size="sm"
        initialFocusRef={rejectTextareaRef}
      >
        <form ref={rejectFormRef} onSubmit={handleRejectSubmit} noValidate>
          <div className="form-group">
            <label htmlFor="labRejectReason" className="form-label">
              Rejection Reason <span style={{ color: tokens.colors.danger }}>*</span>
            </label>
            <textarea
              ref={rejectTextareaRef}
              id="labRejectReason"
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
              placeholder="e.g., Pathology lab license registration could not be verified."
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
        open={blockModalOpen && Boolean(targetLab)}
        onClose={() => {
          if (!blockSubmitting) setBlockModalOpen(false);
        }}
        title={isUnblocking ? 'Unblock Diagnostic Lab' : 'Block Diagnostic Lab'}
        description={targetLab ? `${targetLab.labName} (${targetLab.email})` : undefined}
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
              ? 'Are you sure you want to unblock this lab? Their diagnostic center and sample collection services will be restored to the platform.'
              : 'Are you sure you want to block this lab? Blocked labs cannot log in, active sessions are invalidated, and they cannot process tests.'}
          </p>

          {blockActionError ? (
            <div role="alert" className="ui-field__error">
              {blockActionError}
            </div>
          ) : null}

          {!isUnblocking ? (
            <div>
              <label htmlFor="labBlockReason" className="form-label">
                Reason for Blocking <span style={{ color: tokens.colors.danger }}>*</span>
              </label>
              <textarea
                ref={blockReasonRef}
                id="labBlockReason"
                rows={3}
                aria-invalid={Boolean(blockActionError) || undefined}
                value={blockReason}
                onChange={(e) => {
                  setBlockReason(e.target.value);
                  if (blockActionError && e.target.value.trim()) setBlockActionError(null);
                }}
                placeholder="Enter specific violation reason (e.g., Invalid clinical establishment license)..."
                className="form-textarea"
              />
            </div>
          ) : targetLab?.blockedReason ? (
            <Card variant="subtle" padding="sm">
              <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, fontWeight: 700 }}>
                Previous Block Reason:
              </div>
              <div style={{ fontSize: tokens.fontSize.sm, color: tokens.colors.dangerText, marginTop: '4px' }}>
                {targetLab.blockedReason}
              </div>
            </Card>
          ) : null}
        </div>
      </Modal>
    </div>
  );
};
