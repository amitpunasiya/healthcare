import React, { useEffect, useState } from 'react';
import adminApi from '../api/adminClient';
import {
  CheckCircle2,
  Clock,
  ShieldAlert,
  Search,
  Eye,
  FileText,
  AlertTriangle,
  Check,
} from 'lucide-react';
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

export const ComplaintsSupportPage: React.FC = () => {
  const toast = useToast();
  const [complaints, setComplaints] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState('ALL');
  const [priorityFilter, setPriorityFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const [kpis, setKpis] = useState({
    totalAll: 0,
    open: 0,
    investigating: 0,
    resolved: 0,
    criticalSafety: 0,
  });

  const [selectedComplaint, setSelectedComplaint] = useState<any | null>(null);
  const [actionStatus, setActionStatus] = useState<string>('');
  const [actionPriority, setActionPriority] = useState<string>('');
  const [actionAdminNotes, setActionAdminNotes] = useState<string>('');
  const [actionResolutionNotes, setActionResolutionNotes] = useState<string>('');
  const [updating, setUpdating] = useState(false);

  const fetchComplaints = async () => {
    setLoading(true);
    setError(null);
    try {
      const params: any = {};
      if (statusFilter !== 'ALL') params.status = statusFilter;
      if (priorityFilter !== 'ALL') params.priority = priorityFilter;
      if (searchQuery.trim()) params.search = searchQuery.trim();

      const res = await adminApi.get('/support/admin/complaints', { params });
      if (res.data.success) {
        setComplaints(res.data.complaints || []);
        if (res.data.kpis) {
          setKpis(res.data.kpis);
        }
      }
    } catch (err: any) {
      console.error('Failed to load complaints', err);
      setError(err.response?.data?.message || 'Failed to load complaints list.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchComplaints();
  }, [statusFilter, priorityFilter]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchComplaints();
  };

  const handleOpenModal = (complaint: any) => {
    setSelectedComplaint(complaint);
    setActionStatus(complaint.status || 'OPEN');
    setActionPriority(complaint.priority || 'MEDIUM');
    setActionAdminNotes(complaint.adminNotes || '');
    setActionResolutionNotes(complaint.resolutionNotes || '');
  };

  const handleUpdateComplaint = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!selectedComplaint) return;

    setUpdating(true);
    try {
      const res = await adminApi.patch(`/support/admin/complaints/${selectedComplaint._id}`, {
        status: actionStatus,
        priority: actionPriority,
        adminNotes: actionAdminNotes,
        resolutionNotes: actionResolutionNotes,
      });

      if (res.data.success) {
        toast.success('Complaint updated successfully.');
        setSelectedComplaint(null);
        fetchComplaints();
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to update complaint.');
    } finally {
      setUpdating(false);
    }
  };

  const getPriorityBadgeVariant = (priority: string): BadgeVariant => {
    switch (priority) {
      case 'CRITICAL':
        return 'danger';
      case 'HIGH':
        return 'warning';
      case 'LOW':
        return 'neutral';
      default:
        return 'info';
    }
  };

  const getStatusBadgeVariant = (status: string): BadgeVariant => {
    switch (status) {
      case 'OPEN':
        return 'warning';
      case 'INVESTIGATING':
      case 'UNDER_REVIEW':
        return 'info';
      case 'RESOLVED':
        return 'success';
      case 'REJECTED':
        return 'danger';
      default:
        return 'neutral';
    }
  };

  const columns: TableColumn<any>[] = [
    {
      key: 'ticket',
      header: 'Ticket #',
      render: (item) => <strong style={{ color: tokens.colors.primary }}>{item.complaintNumber}</strong>,
    },
    {
      key: 'date',
      header: 'Date',
      hideOnMobile: true,
      render: (item) => (
        <span style={{ color: tokens.colors.textMuted, fontSize: tokens.fontSize.xs }}>
          {new Date(item.createdAt).toLocaleDateString('en-IN')}{' '}
          {new Date(item.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
        </span>
      ),
    },
    {
      key: 'reporter',
      header: 'Reporter',
      render: (item) => (
        <div>
          <div style={{ fontWeight: 700 }}>{item.reporterId?.fullName || 'User'}</div>
          <div style={{ fontSize: tokens.fontSize.xs, display: 'flex', alignItems: 'center', gap: tokens.spacing[1], marginTop: '2px', flexWrap: 'wrap' }}>
            <strong style={{ color: item.reporterRole === 'CUSTOMER' ? tokens.colors.primary : tokens.colors.successText }}>
              {item.reporterRole}
            </strong>
            {(item.reporterCarePulseId || item.reporterId?.carePulseId) ? (
              <span
                style={{
                  fontFamily: 'monospace',
                  fontWeight: 700,
                  color: tokens.colors.primary,
                  backgroundColor: tokens.colors.primaryLight,
                  padding: '1px 4px',
                  borderRadius: tokens.radius.xs,
                }}
              >
                {item.reporterCarePulseId || item.reporterId?.carePulseId}
              </span>
            ) : null}
          </div>
          {item.reporterId?.phone ? (
            <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>{item.reporterId.phone}</div>
          ) : null}
        </div>
      ),
    },
    {
      key: 'reported',
      header: 'Reported Counterparty',
      hideOnMobile: true,
      render: (item) => (
        <div>
          <div style={{ fontWeight: 600 }}>{item.reportedUserId?.fullName || 'N/A'}</div>
          {(item.reportedUserCarePulseId || item.reportedUserId?.carePulseId) ? (
            <div
              style={{
                fontFamily: 'monospace',
                fontWeight: 700,
                fontSize: tokens.fontSize.xs,
                color: tokens.colors.successText,
                backgroundColor: tokens.colors.successBg,
                padding: '1px 4px',
                borderRadius: tokens.radius.xs,
                display: 'inline-block',
                marginTop: '2px',
              }}
            >
              {item.reportedUserCarePulseId || item.reportedUserId?.carePulseId}
            </div>
          ) : null}
          <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, marginTop: '2px' }}>
            Ref: <strong>{item.bookingId?.bookingNumber || 'General'}</strong>
          </div>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      render: (item) => (
        <div>
          <div style={{ fontWeight: 600 }}>{item.category}</div>
          <div
            style={{
              fontSize: tokens.fontSize.xs,
              color: tokens.colors.textMuted,
              maxWidth: '220px',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {item.description}
          </div>
        </div>
      ),
    },
    {
      key: 'priority',
      header: 'Priority',
      render: (item) => <Badge variant={getPriorityBadgeVariant(item.priority)}>{item.priority}</Badge>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (item) => (
        <Badge variant={getStatusBadgeVariant(item.status)}>{String(item.status || '').replace(/_/g, ' ')}</Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (item) => (
        <Button variant="primary" size="sm" onClick={() => handleOpenModal(item)} leftIcon={<Eye size={14} strokeWidth={2} />}>
          Review
        </Button>
      ),
    },
  ];

  return (
    <div className="admin-page-container">
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Complaints &amp; Helpdesk Console</h1>
          <p className="admin-page-subtitle">
            Review, investigate, and resolve user complaints, partner grievances, and safety tickets.
          </p>
        </div>
      </div>

      <div className="kpi-grid">
        <Card padding="md">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: tokens.colors.textMuted }}>
            <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, textTransform: 'uppercase' }}>Total Complaints</span>
            <FileText size={18} strokeWidth={2} color={tokens.colors.primary} aria-hidden="true" />
          </div>
          <div style={{ fontSize: tokens.fontSize['2xl'], fontWeight: 700, color: tokens.colors.text, marginTop: tokens.spacing[2] }}>
            {kpis.totalAll}
          </div>
        </Card>

        <Card padding="md">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: tokens.colors.textMuted }}>
            <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, textTransform: 'uppercase' }}>Open &amp; Pending</span>
            <Clock size={18} strokeWidth={2} color={tokens.colors.warning} aria-hidden="true" />
          </div>
          <div style={{ fontSize: tokens.fontSize['2xl'], fontWeight: 700, color: tokens.colors.warning, marginTop: tokens.spacing[2] }}>
            {kpis.open}
          </div>
        </Card>

        <Card padding="md">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: tokens.colors.textMuted }}>
            <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, textTransform: 'uppercase' }}>Investigating</span>
            <AlertTriangle size={18} strokeWidth={2} color={tokens.colors.info} aria-hidden="true" />
          </div>
          <div style={{ fontSize: tokens.fontSize['2xl'], fontWeight: 700, color: tokens.colors.info, marginTop: tokens.spacing[2] }}>
            {kpis.investigating}
          </div>
        </Card>

        <Card padding="md">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: tokens.colors.textMuted }}>
            <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, textTransform: 'uppercase' }}>Resolved</span>
            <CheckCircle2 size={18} strokeWidth={2} color={tokens.colors.success} aria-hidden="true" />
          </div>
          <div style={{ fontSize: tokens.fontSize['2xl'], fontWeight: 700, color: tokens.colors.success, marginTop: tokens.spacing[2] }}>
            {kpis.resolved}
          </div>
        </Card>

        <Card
          padding="md"
          style={{
            backgroundColor: tokens.colors.dangerBg,
            borderColor: tokens.colors.dangerBorder,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: tokens.colors.dangerText }}>
            <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, textTransform: 'uppercase' }}>Critical Safety</span>
            <ShieldAlert size={18} strokeWidth={2} color={tokens.colors.danger} aria-hidden="true" />
          </div>
          <div style={{ fontSize: tokens.fontSize['2xl'], fontWeight: 700, color: tokens.colors.danger, marginTop: tokens.spacing[2] }}>
            {kpis.criticalSafety}
          </div>
        </Card>
      </div>

      <Card>
        <form onSubmit={handleSearchSubmit} noValidate className="admin-toolbar">
          <div style={{ flex: 1, minWidth: '240px' }}>
            <Input
              label="Search tickets"
              type="text"
              placeholder="Ticket #, Vitlojas ID (CP-PRV-..., CP-CUS-...), Name, or Phone"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              leftAdornment={<Search size={18} strokeWidth={2} aria-hidden="true" />}
            />
          </div>
          <Button type="submit" variant="primary" leftIcon={<Search size={16} strokeWidth={2} />}>
            Search
          </Button>

          <div style={{ minWidth: '175px' }}>
            <Select
              label="Status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              options={[
                { value: 'ALL', label: 'All Statuses' },
                { value: 'OPEN', label: 'Open' },
                { value: 'UNDER_REVIEW', label: 'Under Review' },
                { value: 'INVESTIGATING', label: 'Investigating' },
                { value: 'RESOLVED', label: 'Resolved' },
                { value: 'REJECTED', label: 'Rejected' },
              ]}
            />
          </div>

          <div style={{ minWidth: '175px' }}>
            <Select
              label="Priority"
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              options={[
                { value: 'ALL', label: 'All Priorities' },
                { value: 'CRITICAL', label: 'Critical (Safety)' },
                { value: 'HIGH', label: 'High' },
                { value: 'MEDIUM', label: 'Medium' },
                { value: 'LOW', label: 'Low' },
              ]}
            />
          </div>
        </form>
      </Card>

      {error ? (
        <EmptyState
          variant="error"
          title="Unable to load complaints"
          description={error}
          actionLabel="Retry"
          onAction={fetchComplaints}
        />
      ) : (
        <Table
          caption="Complaints and support tickets"
          columns={columns}
          data={complaints}
          rowKey={(item) => item._id}
          loading={loading}
          emptyState={
            <EmptyState
              icon={<CheckCircle2 size={24} strokeWidth={2} color={tokens.colors.success} />}
              title="No complaints found"
              description="There are no reports matching your current filters."
            />
          }
        />
      )}

      <Modal
        open={Boolean(selectedComplaint)}
        onClose={() => {
          if (!updating) setSelectedComplaint(null);
        }}
        title={selectedComplaint ? `Complaint #${selectedComplaint.complaintNumber}` : 'Complaint Details'}
        description={
          selectedComplaint
            ? `Category: ${selectedComplaint.category} · Filed on ${new Date(selectedComplaint.createdAt).toLocaleString('en-IN')}`
            : undefined
        }
        size="lg"
      >
        {selectedComplaint ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: tokens.spacing[3] }}>
              <Card variant="subtle" padding="sm">
                <div style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.textMuted, textTransform: 'uppercase' }}>
                  Filing Reporter
                </div>
                <div style={{ fontWeight: 700, color: tokens.colors.text, marginTop: '4px' }}>
                  {selectedComplaint.reporterId?.fullName} ({selectedComplaint.reporterRole})
                </div>
                <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.primary, fontFamily: 'monospace', fontWeight: 700, marginTop: '4px' }}>
                  Vitlojas ID: {selectedComplaint.reporterCarePulseId || selectedComplaint.reporterId?.carePulseId || 'N/A'}
                </div>
                <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textSecondary, marginTop: '4px' }}>
                  Phone: {selectedComplaint.reporterId?.phone || 'N/A'} &middot; Email: {selectedComplaint.reporterId?.email || 'N/A'}
                </div>
              </Card>

              <Card variant="subtle" padding="sm">
                <div style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.textMuted, textTransform: 'uppercase' }}>
                  Reported Party
                </div>
                <div style={{ fontWeight: 700, color: tokens.colors.text, marginTop: '4px' }}>
                  {selectedComplaint.reportedUserId?.fullName || 'Not specified'} ({selectedComplaint.reportedUserRole || 'PROVIDER'})
                </div>
                <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.successText, fontFamily: 'monospace', fontWeight: 700, marginTop: '4px' }}>
                  Vitlojas ID: {selectedComplaint.reportedUserCarePulseId || selectedComplaint.reportedUserId?.carePulseId || 'N/A'}
                </div>
                <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textSecondary, marginTop: '4px' }}>
                  Booking ID: {selectedComplaint.bookingId?.bookingNumber || selectedComplaint.bookingId?._id || 'N/A'}
                </div>
              </Card>
            </div>

            <div>
              <div style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, color: tokens.colors.text, marginBottom: tokens.spacing[1] }}>
                Complaint Description
              </div>
              <Card variant="subtle" padding="sm">
                <p style={{ margin: 0, fontSize: tokens.fontSize.sm, color: tokens.colors.textSecondary, lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
                  {selectedComplaint.description}
                </p>
              </Card>
            </div>

            {selectedComplaint.attachments && selectedComplaint.attachments.length > 0 ? (
              <div>
                <div style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, color: tokens.colors.text, marginBottom: tokens.spacing[2] }}>
                  Evidence &amp; Uploaded Attachments ({selectedComplaint.attachments.length})
                </div>
                <div style={{ display: 'flex', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
                  {selectedComplaint.attachments.map((att: string, idx: number) => (
                    <a
                      key={idx}
                      href={att}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ui-btn ui-btn--secondary ui-btn--sm"
                      style={{ textDecoration: 'none' }}
                    >
                      <FileText size={14} strokeWidth={2} aria-hidden="true" />
                      <span>Attachment {idx + 1}</span>
                    </a>
                  ))}
                </div>
              </div>
            ) : null}

            <form
              onSubmit={handleUpdateComplaint}
              noValidate
              style={{
                borderTop: `1px solid ${tokens.colors.border}`,
                paddingTop: tokens.spacing[4],
                display: 'flex',
                flexDirection: 'column',
                gap: tokens.spacing[4],
              }}
            >
              <div style={{ fontSize: tokens.fontSize.base, fontWeight: 700, color: tokens.colors.text }}>
                Admin Action &amp; Resolution Desk
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: tokens.spacing[4] }}>
                <Select
                  label="Complaint Status"
                  value={actionStatus}
                  onChange={(e) => setActionStatus(e.target.value)}
                  options={[
                    { value: 'OPEN', label: 'OPEN (Awaiting Review)' },
                    { value: 'UNDER_REVIEW', label: 'UNDER REVIEW' },
                    { value: 'INVESTIGATING', label: 'INVESTIGATING (Contacting Parties)' },
                    { value: 'RESOLVED', label: 'RESOLVED (Action Taken)' },
                    { value: 'REJECTED', label: 'REJECTED (Unsubstantiated)' },
                  ]}
                />

                <Select
                  label="Priority Level"
                  value={actionPriority}
                  onChange={(e) => setActionPriority(e.target.value)}
                  options={[
                    { value: 'LOW', label: 'LOW' },
                    { value: 'MEDIUM', label: 'MEDIUM' },
                    { value: 'HIGH', label: 'HIGH' },
                    { value: 'CRITICAL', label: 'CRITICAL (Immediate Safety)' },
                  ]}
                />
              </div>

              <div>
                <label htmlFor="resolutionNotesInput" className="form-label">
                  Resolution Notes (Visible to Customer/Provider)
                </label>
                <textarea
                  id="resolutionNotesInput"
                  rows={3}
                  value={actionResolutionNotes}
                  onChange={(e) => setActionResolutionNotes(e.target.value)}
                  placeholder="e.g., Spoke with the specialist. Corrective action taken and refund issued where applicable."
                  className="form-textarea"
                />
              </div>

              <div>
                <label htmlFor="adminInvestigationNotes" className="form-label">
                  Internal Admin Investigation Notes (Staff Only)
                </label>
                <textarea
                  id="adminInvestigationNotes"
                  rows={2}
                  value={actionAdminNotes}
                  onChange={(e) => setActionAdminNotes(e.target.value)}
                  placeholder="Internal investigation notes..."
                  className="form-textarea"
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: tokens.spacing[3] }}>
                <Button type="button" variant="secondary" disabled={updating} onClick={() => setSelectedComplaint(null)}>
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  loading={updating}
                  loadingText="Saving changes..."
                  leftIcon={<Check size={16} strokeWidth={2} />}
                >
                  Save &amp; Update Status
                </Button>
              </div>
            </form>
          </div>
        ) : null}
      </Modal>
    </div>
  );
};
