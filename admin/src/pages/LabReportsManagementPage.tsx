import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileText,
  FlaskConical,
  History,
  RefreshCw,
  Search,
  ShieldAlert,
} from 'lucide-react';
import adminApi from '../api/adminClient';
import { DocumentViewerModal } from '../components/DocumentViewerModal';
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
import {
  AdminLabReport,
  findComplaintsForReport,
  formatBytes,
  getDeliveryBadgeMeta,
  getRecordStatusBadgeMeta,
  isReportRelatedComplaint,
  normalizeAdminReport,
} from '../utils/labReportAdminHelpers';

interface ReportSummary {
  totalActive: number;
  totalViewed: number;
  totalPendingView: number;
  totalSuperseded: number;
  totalFailedDelivery: number;
}

const DEFAULT_SUMMARY: ReportSummary = {
  totalActive: 0,
  totalViewed: 0,
  totalPendingView: 0,
  totalSuperseded: 0,
  totalFailedDelivery: 0,
};

export const LabReportsManagementPage: React.FC = () => {
  const toast = useToast();

  const [reports, setReports] = useState<AdminLabReport[]>([]);
  const [summary, setSummary] = useState<ReportSummary>(DEFAULT_SUMMARY);
  const [complaints, setComplaints] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [patientIdFilter, setPatientIdFilter] = useState('');
  const [bookingIdFilter, setBookingIdFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [deliveryFilter, setDeliveryFilter] = useState('ALL');
  const [viewedFilter, setViewedFilter] = useState('ALL');
  const [activeView, setActiveView] = useState<'REPORTS' | 'COMPLAINTS'>('REPORTS');

  // Preview, History, and Complaint Investigation Modals
  const [previewTarget, setPreviewTarget] = useState<AdminLabReport | null>(null);
  const [historyTarget, setHistoryTarget] = useState<{
    report: AdminLabReport;
    versions: AdminLabReport[];
    loading: boolean;
  } | null>(null);
  const [investigateReport, setInvestigateReport] = useState<AdminLabReport | null>(null);
  const [editingComplaint, setEditingComplaint] = useState<any | null>(null);
  const [complaintStatus, setComplaintStatus] = useState('INVESTIGATING');
  const [complaintPriority, setComplaintPriority] = useState('HIGH');
  const [complaintNotes, setComplaintNotes] = useState('');
  const [complaintResolution, setComplaintResolution] = useState('');
  const [savingComplaint, setSavingComplaint] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params: Record<string, string> = { limit: '150' };
      if (searchQuery.trim()) params.q = searchQuery.trim();
      if (patientIdFilter.trim()) params.patientId = patientIdFilter.trim();
      if (bookingIdFilter.trim()) params.bookingId = bookingIdFilter.trim();
      if (statusFilter !== 'ALL') params.status = statusFilter;
      if (deliveryFilter !== 'ALL') params.deliveryStatus = deliveryFilter;
      if (viewedFilter !== 'ALL') params.viewedStatus = viewedFilter;

      const [reportsRes, complaintsRes] = await Promise.all([
        adminApi.get('/reports/admin', { params }),
        adminApi.get('/support/admin/complaints').catch(() => null),
      ]);

      if (reportsRes.data?.success) {
        const list = Array.isArray(reportsRes.data.reports)
          ? reportsRes.data.reports.map(normalizeAdminReport)
          : [];
        setReports(list);
        setSummary(reportsRes.data.summary || DEFAULT_SUMMARY);
      }

      if (complaintsRes?.data?.success && Array.isArray(complaintsRes.data.complaints)) {
        setComplaints(complaintsRes.data.complaints);
      }
    } catch (err: any) {
      console.error('Failed to load admin lab reports monitoring data', err);
      setError(err?.response?.data?.message || 'Unable to load Laboratory Reports monitoring data.');
    } finally {
      setLoading(false);
    }
  }, [searchQuery, patientIdFilter, bookingIdFilter, statusFilter, deliveryFilter, viewedFilter]);

  useEffect(() => {
    loadData();
  }, [statusFilter, deliveryFilter, viewedFilter]);

  const knownBookingIds = useMemo(
    () => new Set(reports.map((r) => r.bookingId).filter(Boolean)),
    [reports]
  );

  const reportRelatedComplaints = useMemo(
    () => complaints.filter((c) => isReportRelatedComplaint(c, knownBookingIds)),
    [complaints, knownBookingIds]
  );

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loadData();
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setPatientIdFilter('');
    setBookingIdFilter('');
    setStatusFilter('ALL');
    setDeliveryFilter('ALL');
    setViewedFilter('ALL');
  };

  const handleDownloadReport = async (rep: AdminLabReport) => {
    try {
      const res = await adminApi.get(`/reports/${rep.id}/signed-url`, {
        params: { inline: false },
      });
      if (res.data?.signedUrl) {
        window.open(res.data.signedUrl, '_blank', 'noopener,noreferrer');
      } else {
        toast.error('Signed download URL was not returned.');
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to generate authorized download URL.');
    }
  };

  const handleOpenHistory = async (rep: AdminLabReport) => {
    setHistoryTarget({ report: rep, versions: [rep], loading: true });
    try {
      const res = await adminApi.get(`/reports/${rep.id}/history`);
      const list = Array.isArray(res.data?.versions)
        ? res.data.versions.map(normalizeAdminReport)
        : [rep];
      setHistoryTarget({ report: rep, versions: list, loading: false });
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Unable to load revision history.');
      setHistoryTarget({ report: rep, versions: [rep], loading: false });
    }
  };

  const startEditingComplaint = (complaint: any) => {
    setEditingComplaint(complaint);
    setComplaintStatus(complaint.status || 'INVESTIGATING');
    setComplaintPriority(complaint.priority || 'HIGH');
    setComplaintNotes(complaint.adminNotes || '');
    setComplaintResolution(complaint.resolutionNotes || '');
  };

  const handleSaveComplaintUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingComplaint) return;
    setSavingComplaint(true);
    try {
      const res = await adminApi.patch(`/support/admin/complaints/${editingComplaint._id}`, {
        status: complaintStatus,
        priority: complaintPriority,
        adminNotes: complaintNotes,
        resolutionNotes: complaintResolution,
      });
      if (res.data?.success) {
        toast.success('Report complaint investigation updated.');
        setEditingComplaint(null);
        await loadData();
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to update complaint.');
    } finally {
      setSavingComplaint(false);
    }
  };

  const getComplaintStatusVariant = (s: string): BadgeVariant => {
    const u = String(s || '').toUpperCase();
    if (u === 'RESOLVED') return 'success';
    if (u === 'REJECTED') return 'danger';
    if (u === 'INVESTIGATING' || u === 'UNDER_REVIEW') return 'info';
    return 'warning';
  };

  const reportColumns: TableColumn<AdminLabReport>[] = [
    {
      key: 'report',
      header: 'Report & Test',
      render: (r) => {
        const recMeta = getRecordStatusBadgeMeta(r.status);
        return (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
              <strong style={{ color: tokens.colors.text }}>{r.reportTitle}</strong>
              <Badge variant={recMeta.variant}>
                {recMeta.label} · v{r.version}
              </Badge>
            </div>
            <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textSecondary, marginTop: '2px' }}>
              Test: {r.testName} · {r.fileName} ({formatBytes(r.fileSize)})
            </div>
            {r.replacementReason ? (
              <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.warningText, marginTop: '2px' }}>
                Correction: {r.replacementReason}
              </div>
            ) : null}
          </div>
        );
      },
    },
    {
      key: 'patient',
      header: 'Patient',
      render: (r) => (
        <div>
          <div style={{ fontWeight: 700, color: tokens.colors.text }}>{r.patientName}</div>
          {r.patientCarePulseId ? (
            <span
              style={{
                display: 'inline-block',
                fontFamily: 'monospace',
                fontSize: tokens.fontSize.xs,
                fontWeight: 700,
                color: tokens.colors.primary,
                backgroundColor: tokens.colors.primaryLight,
                padding: '1px 6px',
                borderRadius: tokens.radius.xs,
                marginTop: '2px',
              }}
            >
              {r.patientCarePulseId}
            </span>
          ) : null}
          {r.patientPhone ? (
            <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>{r.patientPhone}</div>
          ) : null}
        </div>
      ),
    },
    {
      key: 'lab',
      header: 'Laboratory & Booking',
      hideOnMobile: true,
      render: (r) => (
        <div>
          <div style={{ fontWeight: 600, color: tokens.colors.text }}>{r.labName}</div>
          <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
            Booking: <strong>#{r.bookingNumber}</strong>
          </div>
        </div>
      ),
    },
    {
      key: 'timestamps',
      header: 'Uploaded & Viewed',
      hideOnMobile: true,
      render: (r) => (
        <div style={{ fontSize: tokens.fontSize.xs }}>
          <div>
            <strong>Uploaded:</strong>{' '}
            {r.uploadedAt ? new Date(r.uploadedAt).toLocaleString('en-IN') : '—'}
          </div>
          <div style={{ marginTop: '4px' }}>
            {r.isViewed && r.viewedAt ? (
              <Badge variant="success">
                Viewed {new Date(r.viewedAt).toLocaleString('en-IN')}
              </Badge>
            ) : (
              <Badge variant="neutral">Not Viewed Yet</Badge>
            )}
          </div>
        </div>
      ),
    },
    {
      key: 'delivery',
      header: 'Delivery Status',
      render: (r) => {
        const meta = getDeliveryBadgeMeta(r.deliveryStatus);
        return (
          <div>
            <Badge variant={meta.variant}>{meta.label}</Badge>
            {r.deliveredAt ? (
              <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, marginTop: '2px' }}>
                {new Date(r.deliveredAt).toLocaleTimeString('en-IN', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </div>
            ) : null}
          </div>
        );
      },
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => {
        const linkedComplaints = findComplaintsForReport(complaints, r);
        return (
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              leftIcon={<Eye size={14} strokeWidth={2} />}
              onClick={() => setPreviewTarget(r)}
            >
              Preview
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              leftIcon={<Download size={14} strokeWidth={2} />}
              onClick={() => handleDownloadReport(r)}
            >
              Download
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              leftIcon={<History size={14} strokeWidth={2} />}
              onClick={() => handleOpenHistory(r)}
            >
              History
            </Button>
            <Button
              type="button"
              variant={linkedComplaints.length > 0 ? 'danger' : 'ghost'}
              size="sm"
              leftIcon={<ShieldAlert size={14} strokeWidth={2} />}
              onClick={() => setInvestigateReport(r)}
            >
              {linkedComplaints.length > 0 ? `Complaints (${linkedComplaints.length})` : 'Complaints'}
            </Button>
          </div>
        );
      },
    },
  ];

  const complaintColumns: TableColumn<any>[] = [
    {
      key: 'ticket',
      header: 'Complaint #',
      render: (c) => (
        <div>
          <strong style={{ color: tokens.colors.primary }}>{c.complaintNumber}</strong>
          <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
            {new Date(c.createdAt).toLocaleString('en-IN')}
          </div>
        </div>
      ),
    },
    {
      key: 'booking',
      header: 'Booking & Reporter',
      render: (c) => (
        <div>
          <div style={{ fontWeight: 700 }}>{c.reporterId?.fullName || 'Patient'}</div>
          <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
            Booking: <strong>{c.bookingId?.bookingNumber || 'N/A'}</strong> ·{' '}
            {c.reporterCarePulseId || c.reporterId?.carePulseId || ''}
          </div>
        </div>
      ),
    },
    {
      key: 'details',
      header: 'Issue Description',
      render: (c) => (
        <div>
          <div style={{ fontWeight: 600 }}>{c.category}</div>
          <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textSecondary }}>{c.description}</div>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (c) => (
        <Badge variant={getComplaintStatusVariant(c.status)}>
          {String(c.status || 'OPEN').replace(/_/g, ' ')}
        </Badge>
      ),
    },
    {
      key: 'action',
      header: 'Investigate',
      align: 'right',
      render: (c) => (
        <Button
          type="button"
          variant="primary"
          size="sm"
          leftIcon={<ShieldAlert size={14} strokeWidth={2} />}
          onClick={() => startEditingComplaint(c)}
        >
          Investigate
        </Button>
      ),
    },
  ];

  const investigatedLinkedComplaints = investigateReport
    ? findComplaintsForReport(complaints, investigateReport)
    : [];

  return (
    <div className="admin-page-container">
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Laboratory Reports Management</h1>
          <p className="admin-page-subtitle">
            Audit uploaded pathology reports, track push delivery and patient viewed status, and investigate report complaints.
          </p>
        </div>
        <div style={{ display: 'flex', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
          <Button
            type="button"
            variant={activeView === 'REPORTS' ? 'primary' : 'secondary'}
            leftIcon={<FlaskConical size={16} strokeWidth={2} />}
            onClick={() => setActiveView('REPORTS')}
          >
            Uploaded Reports ({reports.length})
          </Button>
          <Button
            type="button"
            variant={activeView === 'COMPLAINTS' ? 'primary' : 'secondary'}
            leftIcon={<ShieldAlert size={16} strokeWidth={2} />}
            onClick={() => setActiveView('COMPLAINTS')}
          >
            Report Complaints ({reportRelatedComplaints.length})
          </Button>
          <Button
            type="button"
            variant="ghost"
            leftIcon={<RefreshCw size={16} strokeWidth={2} />}
            onClick={loadData}
          >
            Refresh
          </Button>
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="kpi-grid">
        <Card padding="md">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: tokens.colors.textMuted }}>
            <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, textTransform: 'uppercase' }}>Active Reports</span>
            <FileText size={18} strokeWidth={2} color={tokens.colors.primary} aria-hidden="true" />
          </div>
          <div style={{ fontSize: tokens.fontSize['2xl'], fontWeight: 700, color: tokens.colors.text, marginTop: tokens.spacing[2] }}>
            {summary.totalActive}
          </div>
        </Card>

        <Card padding="md">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: tokens.colors.textMuted }}>
            <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, textTransform: 'uppercase' }}>Patient Viewed</span>
            <CheckCircle2 size={18} strokeWidth={2} color={tokens.colors.success} aria-hidden="true" />
          </div>
          <div style={{ fontSize: tokens.fontSize['2xl'], fontWeight: 700, color: tokens.colors.success, marginTop: tokens.spacing[2] }}>
            {summary.totalViewed}
          </div>
        </Card>

        <Card padding="md">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: tokens.colors.textMuted }}>
            <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, textTransform: 'uppercase' }}>Awaiting View</span>
            <Clock size={18} strokeWidth={2} color={tokens.colors.info} aria-hidden="true" />
          </div>
          <div style={{ fontSize: tokens.fontSize['2xl'], fontWeight: 700, color: tokens.colors.info, marginTop: tokens.spacing[2] }}>
            {summary.totalPendingView}
          </div>
        </Card>

        <Card padding="md">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: tokens.colors.textMuted }}>
            <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, textTransform: 'uppercase' }}>Replaced Versions</span>
            <History size={18} strokeWidth={2} color={tokens.colors.warning} aria-hidden="true" />
          </div>
          <div style={{ fontSize: tokens.fontSize['2xl'], fontWeight: 700, color: tokens.colors.warning, marginTop: tokens.spacing[2] }}>
            {summary.totalSuperseded}
          </div>
        </Card>

        <Card
          padding="md"
          style={
            summary.totalFailedDelivery > 0
              ? { backgroundColor: tokens.colors.dangerBg, borderColor: tokens.colors.dangerBorder }
              : undefined
          }
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: tokens.colors.textMuted }}>
            <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, textTransform: 'uppercase' }}>Delivery Alerts</span>
            <ShieldAlert size={18} strokeWidth={2} color={tokens.colors.danger} aria-hidden="true" />
          </div>
          <div style={{ fontSize: tokens.fontSize['2xl'], fontWeight: 700, color: tokens.colors.danger, marginTop: tokens.spacing[2] }}>
            {summary.totalFailedDelivery}
          </div>
        </Card>
      </div>

      {/* Filters Toolbar */}
      <Card>
        <form onSubmit={handleSearchSubmit} noValidate className="admin-toolbar" style={{ flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: '210px' }}>
            <Input
              label="Patient ID / Name / Phone"
              type="text"
              placeholder="e.g. CP-CUS-0001 or patient name"
              value={patientIdFilter}
              onChange={(e) => setPatientIdFilter(e.target.value)}
            />
          </div>
          <div style={{ flex: 1, minWidth: '190px' }}>
            <Input
              label="Booking ID / Number"
              type="text"
              placeholder="e.g. CP-2026... or UUID"
              value={bookingIdFilter}
              onChange={(e) => setBookingIdFilter(e.target.value)}
            />
          </div>
          <div style={{ flex: 1, minWidth: '210px' }}>
            <Input
              label="Lab / Test / Keyword"
              type="text"
              placeholder="Lab name, test name, or title"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              leftAdornment={<Search size={16} strokeWidth={2} aria-hidden="true" />}
            />
          </div>
          <div style={{ minWidth: '150px' }}>
            <Select
              label="Record Status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              options={[
                { value: 'ALL', label: 'All Versions' },
                { value: 'ACTIVE', label: 'Active Only' },
                { value: 'SUPERSEDED', label: 'Replaced Only' },
              ]}
            />
          </div>
          <div style={{ minWidth: '160px' }}>
            <Select
              label="Push Delivery"
              value={deliveryFilter}
              onChange={(e) => setDeliveryFilter(e.target.value)}
              options={[
                { value: 'ALL', label: 'All Delivery' },
                { value: 'DELIVERED', label: 'Delivered' },
                { value: 'SENT', label: 'Sent' },
                { value: 'PENDING', label: 'Pending' },
                { value: 'FAILED', label: 'Failed' },
              ]}
            />
          </div>
          <div style={{ minWidth: '150px' }}>
            <Select
              label="Patient Viewed"
              value={viewedFilter}
              onChange={(e) => setViewedFilter(e.target.value)}
              options={[
                { value: 'ALL', label: 'All' },
                { value: 'VIEWED', label: 'Viewed' },
                { value: 'NEW', label: 'Not Viewed' },
              ]}
            />
          </div>
          <div style={{ display: 'flex', gap: tokens.spacing[2], alignItems: 'flex-end' }}>
            <Button type="submit" variant="primary" leftIcon={<Search size={16} strokeWidth={2} />}>
              Filter
            </Button>
            <Button type="button" variant="ghost" onClick={handleResetFilters}>
              Reset
            </Button>
          </div>
        </form>
      </Card>

      {error ? (
        <EmptyState
          variant="error"
          title="Unable to load lab reports"
          description={error}
          actionLabel="Retry"
          onAction={loadData}
        />
      ) : activeView === 'COMPLAINTS' ? (
        <Table
          caption="Laboratory report related complaints"
          columns={complaintColumns}
          data={reportRelatedComplaints}
          rowKey={(c) => c._id}
          loading={loading}
          emptyState={
            <EmptyState
              icon={<ShieldAlert size={24} strokeWidth={2} />}
              title="No report complaints found"
              description="No patient or lab complaints related to laboratory reports are currently open or recorded."
            />
          }
        />
      ) : (
        <Table
          caption="Laboratory reports monitoring table"
          columns={reportColumns}
          data={reports}
          rowKey={(r) => r.id}
          loading={loading}
          emptyState={
            <EmptyState
              icon={<FlaskConical size={24} strokeWidth={2} />}
              title="No laboratory reports found"
              description="Try clearing your search filters or wait for laboratories to upload patient reports."
            />
          }
        />
      )}

      {/* Report File Preview Modal */}
      {previewTarget ? (
        <DocumentViewerModal
          docId={previewTarget.id}
          docType={`${previewTarget.reportTitle} (#${previewTarget.bookingNumber})`}
          originalName={previewTarget.fileName}
          endpointPath={`/reports/${previewTarget.id}/preview`}
          onClose={() => setPreviewTarget(null)}
        />
      ) : null}

      {/* Version History Audit Modal */}
      <Modal
        open={Boolean(historyTarget)}
        onClose={() => setHistoryTarget(null)}
        title="Report Audit & Revision History"
        description={
          historyTarget
            ? `${historyTarget.report.reportTitle} · Booking #${historyTarget.report.bookingNumber} · Lab: ${historyTarget.report.labName}`
            : undefined
        }
        size="lg"
        footer={
          <Button type="button" variant="secondary" onClick={() => setHistoryTarget(null)}>
            Close
          </Button>
        }
      >
        {historyTarget?.loading ? (
          <SkeletonCard lines={3} />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[3] }}>
            {(historyTarget?.versions || []).map((ver) => {
              const recMeta = getRecordStatusBadgeMeta(ver.status);
              const delMeta = getDeliveryBadgeMeta(ver.deliveryStatus);
              return (
                <Card key={ver.id} variant="subtle" padding="sm">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: tokens.spacing[3], flexWrap: 'wrap' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
                        <strong>
                          Version {ver.version} · {ver.reportTitle}
                        </strong>
                        <Badge variant={recMeta.variant}>{recMeta.label}</Badge>
                        <Badge variant={delMeta.variant}>{delMeta.label}</Badge>
                      </div>
                      <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, marginTop: '4px' }}>
                        Uploaded: {ver.uploadedAt ? new Date(ver.uploadedAt).toLocaleString('en-IN') : '—'} · File: {ver.fileName} ({formatBytes(ver.fileSize)})
                      </div>
                      <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textSecondary, marginTop: '2px' }}>
                        Patient Viewed:{' '}
                        {ver.viewedAt ? new Date(ver.viewedAt).toLocaleString('en-IN') : 'Not viewed yet'}
                      </div>
                      {ver.replacementReason ? (
                        <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.warningText, marginTop: '4px' }}>
                          Replacement reason: {ver.replacementReason}
                        </div>
                      ) : null}
                    </div>
                    <div style={{ display: 'flex', gap: tokens.spacing[2] }}>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setHistoryTarget(null);
                          setPreviewTarget(ver);
                        }}
                      >
                        Preview
                      </Button>
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={() => handleDownloadReport(ver)}
                      >
                        Download
                      </Button>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </Modal>

      {/* Report Complaints Drawer Modal */}
      <Modal
        open={Boolean(investigateReport)}
        onClose={() => setInvestigateReport(null)}
        title="Investigate Report Complaints"
        description={
          investigateReport
            ? `Report: ${investigateReport.reportTitle} · Booking #${investigateReport.bookingNumber} · Patient: ${investigateReport.patientName} (${investigateReport.patientCarePulseId || 'Patient'})`
            : undefined
        }
        size="lg"
        footer={
          <Button type="button" variant="secondary" onClick={() => setInvestigateReport(null)}>
            Close
          </Button>
        }
      >
        {investigatedLinkedComplaints.length === 0 ? (
          <EmptyState
            icon={<ShieldAlert size={24} strokeWidth={2} />}
            title="No complaints linked to this report"
            description="No support tickets matched this booking or patient report. Switch to the Report Complaints tab to browse all report-related tickets."
          />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[3] }}>
            {investigatedLinkedComplaints.map((c) => (
              <Card key={c._id} variant="subtle" padding="sm">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: tokens.spacing[3] }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2] }}>
                      <strong>{c.complaintNumber}</strong>
                      <Badge variant={getComplaintStatusVariant(c.status)}>
                        {String(c.status || 'OPEN').replace(/_/g, ' ')}
                      </Badge>
                    </div>
                    <div style={{ fontSize: tokens.fontSize.sm, marginTop: '4px' }}>{c.description}</div>
                    {c.adminNotes ? (
                      <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, marginTop: '4px' }}>
                        Admin notes: {c.adminNotes}
                      </div>
                    ) : null}
                  </div>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() => startEditingComplaint(c)}
                  >
                    Update Investigation
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </Modal>

      {/* Complaint Status Update Modal */}
      <Modal
        open={Boolean(editingComplaint)}
        onClose={() => setEditingComplaint(null)}
        title={`Investigate Ticket ${editingComplaint?.complaintNumber || ''}`}
        description={editingComplaint?.description}
      >
        <form onSubmit={handleSaveComplaintUpdate} style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[3] }}>
          <Select
            label="Investigation Status"
            value={complaintStatus}
            onChange={(e) => setComplaintStatus(e.target.value)}
            options={[
              { value: 'OPEN', label: 'Open' },
              { value: 'UNDER_REVIEW', label: 'Under Review' },
              { value: 'INVESTIGATING', label: 'Investigating' },
              { value: 'RESOLVED', label: 'Resolved' },
              { value: 'REJECTED', label: 'Rejected' },
            ]}
          />
          <Select
            label="Priority"
            value={complaintPriority}
            onChange={(e) => setComplaintPriority(e.target.value)}
            options={[
              { value: 'LOW', label: 'Low' },
              { value: 'MEDIUM', label: 'Medium' },
              { value: 'HIGH', label: 'High' },
              { value: 'CRITICAL', label: 'Critical (Safety)' },
            ]}
          />
          <Input
            label="Admin Investigation Notes"
            value={complaintNotes}
            onChange={(e) => setComplaintNotes(e.target.value)}
            placeholder="Record verification findings with lab owner"
          />
          <Input
            label="Resolution Notes"
            value={complaintResolution}
            onChange={(e) => setComplaintResolution(e.target.value)}
            placeholder="Resolution shared with customer and lab"
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: tokens.spacing[2], marginTop: tokens.spacing[2] }}>
            <Button type="button" variant="secondary" onClick={() => setEditingComplaint(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={savingComplaint}>
              Save Investigation
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
