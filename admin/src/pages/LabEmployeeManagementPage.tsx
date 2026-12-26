import React, { useEffect, useRef, useState } from 'react';
import adminApi, { getAdminApiBaseUrl } from '../api/adminClient';
import { DocumentViewerModal } from '../components/DocumentViewerModal';
import {
  Search,
  CheckCircle2,
  XCircle,
  Ban,
  RefreshCw,
  Eye,
  FileText,
  Calendar,
  Phone,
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

export const LabEmployeeManagementPage: React.FC = () => {
  const toast = useToast();
  const rejectReasonRef = useRef<HTMLInputElement>(null);

  const [employees, setEmployees] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<any | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [viewingDoc, setViewingDoc] = useState<{
    docId: string;
    docType: string;
    originalName: string;
  } | null>(null);

  const [rejectTarget, setRejectTarget] = useState<any | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectError, setRejectError] = useState('');
  const [actionSubmitting, setActionSubmitting] = useState(false);

  const markImageFailed = (key: string) => {
    setFailedImages((prev) => ({ ...prev, [key]: true }));
  };

  const fetchEmployees = async () => {
    setLoading(true);
    setError(null);
    try {
      const q = new URLSearchParams();
      if (search.trim()) q.set('search', search.trim());
      if (statusFilter !== 'ALL') q.set('verificationStatus', statusFilter);
      const res = await adminApi.get(`/admin/lab-employees?${q.toString()}`);
      if (res.data?.success) {
        setEmployees(res.data.employees || []);
      }
    } catch (err: any) {
      console.error('Failed to load lab employees', err);
      setError(err.response?.data?.message || 'Failed to load lab employees.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEmployees();
  }, [statusFilter]);

  const openDetail = async (id: string) => {
    setSelectedId(id);
    setLoadingDetail(true);
    setDetail(null);
    try {
      const res = await adminApi.get(`/admin/lab-employees/${id}`);
      if (res.data?.success) {
        setDetail(res.data);
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to load employee dossier.');
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleVerify = async (empId: string, status: 'VERIFIED' | 'REJECTED', reason?: string) => {
    setActionSubmitting(true);
    try {
      await adminApi.patch(`/admin/lab-employees/${empId}/verify`, { status, rejectionReason: reason });
      toast.success(`Employee ${status === 'VERIFIED' ? 'verified' : 'rejected'}.`);
      setRejectTarget(null);
      setRejectReason('');
      setRejectError('');
      await fetchEmployees();
      if (selectedId === empId) await openDetail(empId);
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Verification action failed.');
    } finally {
      setActionSubmitting(false);
    }
  };

  const handleToggleSuspend = async (emp: any) => {
    try {
      await adminApi.patch(`/admin/lab-employees/${emp._id}/status`, { isSuspended: !emp.isSuspended });
      toast.success(`Employee ${emp.isSuspended ? 'activated' : 'suspended'}.`);
      await fetchEmployees();
      if (selectedId === emp._id) await openDetail(emp._id);
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Status update failed.');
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
      key: 'employee',
      header: 'Employee',
      render: (emp) => {
        const photoUrl = !failedImages[`row-${emp._id}`] ? resolveAdminPhotoUrl(emp.photo) : null;
        return (
          <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2] }}>
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: tokens.radius.full,
                overflow: 'hidden',
                backgroundColor: tokens.colors.primaryLight,
                border: `1px solid ${tokens.colors.primaryBorder}`,
                flexShrink: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {photoUrl ? (
                <img
                  src={photoUrl}
                  alt={emp.fullName}
                  onError={() => markImageFailed(`row-${emp._id}`)}
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              ) : (
                <strong>{emp.fullName?.charAt(0)}</strong>
              )}
            </div>
            <div>
              <div style={{ fontWeight: 700, color: tokens.colors.text }}>{emp.fullName}</div>
              <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <Phone size={12} strokeWidth={2} aria-hidden="true" /> {emp.phone}
              </div>
            </div>
          </div>
        );
      },
    },
    {
      key: 'employeeId',
      header: 'Employee ID',
      render: (emp) => <strong style={{ color: tokens.colors.primary }}>{emp.employeeId}</strong>,
    },
    {
      key: 'lab',
      header: 'Laboratory & Owner',
      render: (emp) => (
        <div>
          <div style={{ fontWeight: 700 }}>{emp.labName}</div>
          <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>Owner: {emp.labOwnerName}</div>
        </div>
      ),
    },
    {
      key: 'qualification',
      header: 'Qualification',
      hideOnMobile: true,
      render: (emp) => (
        <div>
          <div style={{ fontWeight: 600 }}>{emp.qualification || 'Phlebotomist'}</div>
          <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
            {emp.experienceYears ?? 1} yrs &middot; {emp.professionalCategory || emp.role}
          </div>
        </div>
      ),
    },
    {
      key: 'verification',
      header: 'Verification',
      render: (emp) => (
        <Badge variant={getBadgeVariant(emp.verificationStatus)}>
          {emp.verificationStatus || 'PENDING_VERIFICATION'}
        </Badge>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (emp) => {
        const active = emp.isActive && !emp.isSuspended;
        return <Badge variant={active ? 'success' : 'danger'}>{active ? 'ACTIVE' : 'SUSPENDED'}</Badge>;
      },
    },
    {
      key: 'bookings',
      header: 'Bookings',
      hideOnMobile: true,
      render: (emp) => (
        <div>
          <strong>{emp.totalAssignedBookings || 0} Assigned</strong>
          <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.successText }}>
            {emp.completedCollections || 0} Done
          </div>
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (emp) => (
        <div style={{ display: 'flex', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => openDetail(emp._id)}
            leftIcon={<Eye size={14} strokeWidth={2} />}
          >
            Dossier
          </Button>
          {emp.verificationStatus !== 'VERIFIED' ? (
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={actionSubmitting}
              onClick={() => handleVerify(emp._id, 'VERIFIED')}
              leftIcon={<CheckCircle2 size={14} strokeWidth={2} />}
            >
              Approve
            </Button>
          ) : null}
          {emp.verificationStatus !== 'REJECTED' ? (
            <Button
              type="button"
              variant="danger"
              size="sm"
              disabled={actionSubmitting}
              onClick={() => {
                setRejectTarget(emp);
                setRejectReason('');
                setRejectError('');
              }}
              leftIcon={<XCircle size={14} strokeWidth={2} />}
            >
              Reject
            </Button>
          ) : null}
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => handleToggleSuspend(emp)}
            leftIcon={<Ban size={14} strokeWidth={2} />}
          >
            {emp.isSuspended || !emp.isActive ? 'Activate' : 'Suspend'}
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="admin-page-container">
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Lab Employee &amp; Phlebotomist Management</h1>
          <p className="admin-page-subtitle">
            Review employee photos, DMLT certificates, verify credentials, suspend or activate staff, and audit collections.
          </p>
        </div>
        <div className="admin-page-actions">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={fetchEmployees}
            loading={loading}
            leftIcon={<RefreshCw size={16} strokeWidth={2} />}
          >
            Refresh
          </Button>
        </div>
      </div>

      <Card>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            fetchEmployees();
          }}
          noValidate
          className="admin-toolbar"
        >
          <div style={{ flex: 1, minWidth: '240px' }}>
            <Input
              label="Search lab employees"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Name, Employee ID (VIT-LAB-0001), Phone, or Lab Name"
              leftAdornment={<Search size={18} strokeWidth={2} aria-hidden="true" />}
            />
          </div>
          <Button type="submit" variant="primary" leftIcon={<Search size={16} strokeWidth={2} />}>
            Search
          </Button>

          <div style={{ minWidth: '220px' }}>
            <Select
              label="Verification Status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              options={[
                { value: 'ALL', label: 'All Verification Statuses' },
                { value: 'PENDING_VERIFICATION', label: 'Pending Verification' },
                { value: 'VERIFIED', label: 'Verified' },
                { value: 'REJECTED', label: 'Rejected' },
              ]}
            />
          </div>
        </form>
      </Card>

      {error ? (
        <EmptyState
          variant="error"
          title="Unable to load lab employees"
          description={error}
          actionLabel="Retry"
          onAction={fetchEmployees}
        />
      ) : (
        <Table
          caption="Lab employees directory"
          columns={columns}
          data={employees}
          rowKey={(emp) => emp._id}
          loading={loading}
          emptyState={
            <EmptyState
              icon={<Users size={24} strokeWidth={2} />}
              title="No lab employees found"
              description="No lab employees match your current filters."
            />
          }
        />
      )}

      <Modal
        open={Boolean(selectedId)}
        onClose={() => setSelectedId(null)}
        title="Lab Employee Dossier"
        size="lg"
        footer={
          <Button variant="secondary" onClick={() => setSelectedId(null)}>
            Close
          </Button>
        }
      >
        {loadingDetail ? (
          <SkeletonCard lines={4} />
        ) : detail?.employee ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}>
            <Card variant="subtle" padding="md">
              <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[4], flexWrap: 'wrap' }}>
                <div
                  style={{
                    width: '68px',
                    height: '68px',
                    borderRadius: tokens.radius.full,
                    overflow: 'hidden',
                    border: `2px solid ${tokens.colors.primary}`,
                    backgroundColor: tokens.colors.primaryLight,
                    flexShrink: 0,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {resolveAdminPhotoUrl(detail.employee.photo) && !failedImages[`detail-${detail.employee._id}`] ? (
                    <img
                      src={resolveAdminPhotoUrl(detail.employee.photo)!}
                      alt={detail.employee.fullName}
                      onError={() => markImageFailed(`detail-${detail.employee._id}`)}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  ) : (
                    <strong>{detail.employee.fullName?.charAt(0)}</strong>
                  )}
                </div>

                <div style={{ flex: 1, minWidth: '200px' }}>
                  <h3 style={{ margin: 0, fontWeight: 700, fontSize: tokens.fontSize.lg }}>
                    {detail.employee.fullName} ({detail.employee.employeeId})
                  </h3>
                  <div style={{ fontSize: tokens.fontSize.sm, color: tokens.colors.primary, fontWeight: 600, margin: '4px 0' }}>
                    {detail.employee.professionalCategory || detail.employee.role} &middot; {detail.employee.qualification} ({detail.employee.experienceYears} yrs)
                  </div>
                  <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
                    Lab: <strong>{detail.employee.labId?.labName}</strong> &middot; Owner:{' '}
                    {detail.employee.labId?.ownerFullName || detail.employee.labId?.contactPerson} &middot;{' '}
                    {detail.employee.phone}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: tokens.spacing[2] }}>
                  {detail.employee.verificationStatus !== 'VERIFIED' ? (
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={actionSubmitting}
                      onClick={() => handleVerify(detail.employee._id, 'VERIFIED')}
                    >
                      Approve
                    </Button>
                  ) : null}
                  {detail.employee.verificationStatus !== 'REJECTED' ? (
                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      disabled={actionSubmitting}
                      onClick={() => {
                        setRejectTarget(detail.employee);
                        setRejectReason('');
                        setRejectError('');
                      }}
                    >
                      Reject
                    </Button>
                  ) : null}
                </div>
              </div>
            </Card>

            <div>
              <h4 style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, marginBottom: tokens.spacing[2], display: 'flex', alignItems: 'center', gap: tokens.spacing[2] }}>
                <FileText size={16} strokeWidth={2} color={tokens.colors.primary} aria-hidden="true" />
                Verification Certificates &amp; Identity Documents
              </h4>
              <div style={{ display: 'flex', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
                {[
                  { doc: detail.employee.dmltCertDocId, label: 'DMLT Certificate' },
                  { doc: detail.employee.qualificationDocId, label: 'Qualification Certificate' },
                  { doc: detail.employee.idProofDocId, label: 'Identity Proof (Aadhaar/PAN)' },
                ].map((item) =>
                  item.doc?._id ? (
                    <Button
                      key={item.label}
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        setViewingDoc({
                          docId: item.doc._id,
                          docType: `${detail.employee.fullName} - ${item.label}`,
                          originalName: item.doc.originalName || item.label,
                        })
                      }
                      leftIcon={<Eye size={14} strokeWidth={2} />}
                    >
                      View {item.label}
                    </Button>
                  ) : (
                    <Badge key={item.label} variant="neutral" hideIcon>
                      {item.label}: Not Uploaded
                    </Badge>
                  )
                )}
              </div>
            </div>

            <div>
              <h4 style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, marginBottom: tokens.spacing[2], display: 'flex', alignItems: 'center', gap: tokens.spacing[2] }}>
                <Calendar size={16} strokeWidth={2} color={tokens.colors.primary} aria-hidden="true" />
                Assigned Booking History ({detail.bookings?.length || 0})
              </h4>
              <Table
                caption="Assigned bookings"
                data={detail.bookings || []}
                rowKey={(b: any) => b._id}
                emptyState={<EmptyState title="No bookings assigned" description="No bookings assigned to this employee yet." />}
                columns={[
                  { key: 'num', header: 'Booking #', render: (b) => <strong>#{b.bookingNumber}</strong> },
                  {
                    key: 'patient',
                    header: 'Patient',
                    render: (b) => `${b.customerDetails?.name || ''} (${b.customerDetails?.phone || ''})`,
                  },
                  {
                    key: 'date',
                    header: 'Date & Slot',
                    render: (b) => `${b.bookingDate} - ${b.timeSlot?.startTime || ''}`,
                  },
                  {
                    key: 'status',
                    header: 'Status',
                    render: (b) => <Badge variant={getBadgeVariant(b.status)}>{b.status}</Badge>,
                  },
                ]}
              />
            </div>
          </div>
        ) : (
          <EmptyState variant="error" title="Could not load employee details" />
        )}
      </Modal>

      <Modal
        open={Boolean(rejectTarget)}
        onClose={() => {
          if (!actionSubmitting) setRejectTarget(null);
        }}
        title="Reject Lab Employee"
        description={rejectTarget ? `Enter rejection reason for ${rejectTarget.fullName}` : undefined}
        size="sm"
        initialFocusRef={rejectReasonRef}
        footer={
          <>
            <Button variant="secondary" disabled={actionSubmitting} onClick={() => setRejectTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={actionSubmitting}
              onClick={() => {
                if (!rejectReason.trim()) {
                  setRejectError('Enter a reason before rejecting this employee.');
                  window.setTimeout(() => rejectReasonRef.current?.focus(), 0);
                  return;
                }
                if (rejectTarget) {
                  handleVerify(rejectTarget._id, 'REJECTED', rejectReason.trim());
                }
              }}
            >
              Confirm Rejection
            </Button>
          </>
        }
      >
        <Input
          ref={rejectReasonRef}
          label="Rejection Reason"
          required
          value={rejectReason}
          onChange={(e) => {
            setRejectReason(e.target.value);
            if (rejectError && e.target.value.trim()) setRejectError('');
          }}
          error={rejectError}
          placeholder="e.g., DMLT certificate expired or identity proof illegible"
        />
      </Modal>

      {viewingDoc ? (
        <DocumentViewerModal
          docId={viewingDoc.docId}
          docType={viewingDoc.docType}
          originalName={viewingDoc.originalName}
          onClose={() => setViewingDoc(null)}
        />
      ) : null}
    </div>
  );
};
