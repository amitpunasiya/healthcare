import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileText,
  FlaskConical,
  History,
  Phone,
  RefreshCw,
  Search,
  Send,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import api from '../api/client';
import { DocumentViewerModal } from '../components/DocumentViewerModal';
import { StatusBadge } from '../components/StatusBadge';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  Select,
  SkeletonCard,
  focusFirstInvalidField,
  useToast,
} from '../components/ui';
import { colors, fontSize, radius, spacing } from '../theme/tokens';
import {
  filterLabBookings,
  formatReportFileSize,
  isBookingEligibleForReport,
  validateReportFile,
} from '../utils/reportHelpers';

interface ReportPreviewState {
  id: string;
  title: string;
  fileName: string;
  fileType: string;
}

export const LabReportsPage: React.FC = () => {
  const navigate = useNavigate();
  const toast = useToast();

  const [bookings, setBookings] = useState<any[]>([]);
  const [reports, setReports] = useState<any[]>([]);
  const [labProfile, setLabProfile] = useState<any>(null);
  const [loadingBookings, setLoadingBookings] = useState(true);
  const [loadingReports, setLoadingReports] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  // Patient / booking lookup state
  const [patientSearch, setPatientSearch] = useState('');
  const [selectedBookingId, setSelectedBookingId] = useState<string>('');
  const [selectedServiceId, setSelectedServiceId] = useState<string>('');

  // Upload form state
  const uploadFormRef = useRef<HTMLFormElement>(null);
  const [reportTitle, setReportTitle] = useState('');
  const [description, setDescription] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [uploading, setUploading] = useState(false);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  // History list filters & modals
  const [historySearch, setHistorySearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'SUPERSEDED'>('ALL');
  const [previewReport, setPreviewReport] = useState<ReportPreviewState | null>(null);

  // Replace report modal
  const replaceFormRef = useRef<HTMLFormElement>(null);
  const [replacingReport, setReplacingReport] = useState<any | null>(null);
  const [replaceReason, setReplaceReason] = useState('');
  const [replaceNotes, setReplaceNotes] = useState('');
  const [replaceFile, setReplaceFile] = useState<File | null>(null);
  const [replacePreviewUrl, setReplacePreviewUrl] = useState<string | null>(null);
  const [replaceProgress, setReplaceProgress] = useState(0);
  const [replacing, setReplacing] = useState(false);
  const [replaceErrors, setReplaceErrors] = useState<Record<string, string>>({});

  // Revision chain audit modal
  const [auditModalReport, setAuditModalReport] = useState<any | null>(null);
  const [auditVersions, setAuditVersions] = useState<any[]>([]);
  const [loadingAudit, setLoadingAudit] = useState(false);

  const loadData = useCallback(async (searchOverride?: string) => {
    setErrorMsg('');
    setLoadingBookings(true);
    setLoadingReports(true);
    try {
      const q = (searchOverride !== undefined ? searchOverride : patientSearch).trim();
      const [bookingsRes, reportsRes, profileRes] = await Promise.all([
        api.get('/owner/bookings', { params: q ? { q } : undefined }),
        api.get('/reports/owner', { params: { status: 'ALL' } }),
        api.get('/owner/profile').catch(() => ({ data: { lab: null } })),
      ]);
      if (bookingsRes.data?.success) {
        setBookings(bookingsRes.data.bookings || []);
      }
      if (reportsRes.data?.success) {
        setReports(reportsRes.data.reports || []);
      }
      if (profileRes.data?.lab) {
        setLabProfile(profileRes.data.lab);
      }
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || 'Unable to load laboratory patients and reports.');
    } finally {
      setLoadingBookings(false);
      setLoadingReports(false);
    }
  }, [patientSearch]);

  useEffect(() => {
    void loadData('');
  }, [loadData]);

  useEffect(() => {
    if (!selectedFile) {
      setLocalPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(selectedFile);
    setLocalPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [selectedFile]);

  useEffect(() => {
    if (!replaceFile) {
      setReplacePreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(replaceFile);
    setReplacePreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [replaceFile]);

  const filteredBookings = useMemo(() => {
    return filterLabBookings(bookings, patientSearch);
  }, [bookings, patientSearch]);

  const selectedBooking = useMemo(() => {
    return bookings.find((b) => String(b._id || b.id) === selectedBookingId) || null;
  }, [bookings, selectedBookingId]);

  const selectedBookingActiveReports = useMemo(() => {
    if (!selectedBooking) return [];
    const bid = String(selectedBooking._id || selectedBooking.id);
    return reports.filter((r) => String(r.bookingId) === bid && r.status === 'ACTIVE');
  }, [reports, selectedBooking]);

  const handleSelectBooking = (booking: any) => {
    const bid = String(booking._id || booking.id);
    setSelectedBookingId(bid);
    setFormErrors({});
    setSelectedFile(null);
    setUploadProgress(0);

    const items = Array.isArray(booking.items) ? booking.items : [];
    if (items.length > 0) {
      const firstItem = items[0];
      const sid = String(firstItem.serviceId || '');
      const testLabel = String(firstItem.serviceName || firstItem.name || 'Diagnostic Test');
      setSelectedServiceId(sid);
      setReportTitle(`${testLabel} Report`);
    } else {
      setSelectedServiceId('');
      setReportTitle('Laboratory Diagnostic Report');
    }
  };

  const handleTestSelectionChange = (value: string) => {
    setSelectedServiceId(value);
    if (!selectedBooking) return;
    if (value === 'CUSTOM_PANEL' || !value) {
      setReportTitle('Complete Diagnostic Panel Report');
      return;
    }
    const matched = (selectedBooking.items || []).find((it: any) => String(it.serviceId) === value);
    if (matched) {
      setReportTitle(`${matched.serviceName || matched.name} Report`);
    }
  };

  const matchingExistingActiveReport = useMemo(() => {
    if (!selectedBooking) return null;
    const normalizedTitle = reportTitle.trim().toLowerCase();
    return (
      selectedBookingActiveReports.find(
        (rep) =>
          (selectedServiceId &&
            selectedServiceId !== 'CUSTOM_PANEL' &&
            rep.serviceId &&
            String(rep.serviceId) === selectedServiceId) ||
          String(rep.testName || '').trim().toLowerCase() === normalizedTitle ||
          String(rep.reportTitle || '').trim().toLowerCase() === normalizedTitle
      ) || null
    );
  }, [selectedBooking, selectedBookingActiveReports, selectedServiceId, reportTitle]);

  const handleSendReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBooking) {
      toast.error('Select a verified patient booking before uploading a report.');
      return;
    }
    if (!isBookingEligibleForReport(selectedBooking.status)) {
      toast.error(`Cannot upload a report when booking status is ${selectedBooking.status}.`);
      return;
    }

    const errs: Record<string, string> = {};
    const matchedItem = (selectedBooking.items || []).find(
      (it: any) => String(it.serviceId) === selectedServiceId
    );
    const resolvedTestName = String(
      matchedItem?.serviceName || matchedItem?.name || reportTitle || ''
    ).trim();

    if (!reportTitle.trim()) {
      errs.reportTitle = 'Report title is required.';
    }
    const fileError = validateReportFile(selectedFile);
    if (fileError) {
      errs.reportFile = fileError;
    }

    if (Object.keys(errs).length > 0) {
      setFormErrors(errs);
      focusFirstInvalidField(uploadFormRef.current, ['lab-report-title', 'lab-report-file']);
      return;
    }
    if (!selectedFile) return;

    const customerUuid = String(
      selectedBooking.customerId?._id || selectedBooking.customerId?.id || selectedBooking.customerId || ''
    );
    if (!customerUuid) {
      toast.error('Patient UUID is missing on this booking record.');
      return;
    }

    setUploading(true);
    setUploadProgress(0);
    setFormErrors({});
    try {
      const formData = new FormData();
      formData.append('report', selectedFile);
      formData.append('bookingId', String(selectedBooking._id || selectedBooking.id));
      formData.append('customerId', customerUuid);
      if (labProfile?._id || labProfile?.id || selectedBooking.labId) {
        formData.append('labId', String(selectedBooking.labId || labProfile?._id || labProfile?.id));
      }
      if (selectedServiceId && selectedServiceId !== 'CUSTOM_PANEL') {
        formData.append('serviceId', selectedServiceId);
      }
      formData.append('testName', resolvedTestName);
      formData.append('reportTitle', reportTitle.trim());
      if (description.trim()) {
        formData.append('description', description.trim());
      }

      const res = await api.post('/reports/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (evt) => {
          if (evt.total) {
            setUploadProgress(Math.min(99, Math.round((evt.loaded / evt.total) * 100)));
          }
        },
      });

      if (res.data?.success) {
        setUploadProgress(100);
        toast.success('Report sent to patient successfully.');
        setSelectedFile(null);
        setDescription('');
        await loadData();
      }
    } catch (err: any) {
      const message = err?.response?.data?.message || 'Failed to upload laboratory report.';
      toast.error(message);
      setFormErrors({ submit: message });
    } finally {
      setUploading(false);
    }
  };

  const openReplaceModal = (rep: any) => {
    setReplacingReport(rep);
    setReplaceReason('');
    setReplaceNotes(rep.description || rep.notes || '');
    setReplaceFile(null);
    setReplaceProgress(0);
    setReplaceErrors({});
  };

  const handleReplaceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replacingReport) return;

    const errs: Record<string, string> = {};
    if (!replaceReason.trim()) {
      errs.replaceReason = 'Audit reason is required to replace a published report.';
    }
    const fileErr = validateReportFile(replaceFile);
    if (fileErr) {
      errs.replaceFile = fileErr;
    }

    if (Object.keys(errs).length > 0) {
      setReplaceErrors(errs);
      focusFirstInvalidField(replaceFormRef.current, ['replace-reason-input', 'replace-file-input']);
      return;
    }
    if (!replaceFile) return;

    setReplacing(true);
    setReplaceProgress(0);
    try {
      const formData = new FormData();
      formData.append('report', replaceFile);
      formData.append('reason', replaceReason.trim());
      if (replaceNotes.trim()) formData.append('description', replaceNotes.trim());

      const res = await api.put(`/reports/${replacingReport.id || replacingReport._id}/replace`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (evt) => {
          if (evt.total) {
            setReplaceProgress(Math.min(99, Math.round((evt.loaded / evt.total) * 100)));
          }
        },
      });
      if (res.data?.success) {
        setReplaceProgress(100);
        toast.success(res.data.message || 'Replacement report published.');
        setReplacingReport(null);
        await loadData();
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to replace report.');
    } finally {
      setReplacing(false);
    }
  };

  const openAuditHistory = async (rep: any) => {
    setAuditModalReport(rep);
    setLoadingAudit(true);
    setAuditVersions([]);
    try {
      const res = await api.get(`/reports/${rep.id || rep._id}/history`);
      if (res.data?.success) {
        setAuditVersions(res.data.versions || []);
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Could not load report revision history.');
    } finally {
      setLoadingAudit(false);
    }
  };

  const handleDownloadReport = async (rep: any) => {
    try {
      const repId = rep.id || rep._id;
      const res = await api.get(`/reports/${repId}/download`, { responseType: 'blob' });
      const blobUrl = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = rep.fileName || `vitlojas_report_${repId}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 8000);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to download report.');
    }
  };

  const filteredReports = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return reports.filter((rep) => {
      if (statusFilter !== 'ALL' && rep.status !== statusFilter) return false;
      if (!q) return true;
      const fields = [
        rep.patientCarePulseId,
        rep.patientName,
        rep.patientPhone,
        rep.bookingNumber,
        rep.testName,
        rep.reportTitle,
        rep.fileName,
      ];
      return fields.some((val) => val && String(val).toLowerCase().includes(q));
    });
  }, [reports, historySearch, statusFilter]);

  return (
    <div className="vit-page">
      <div className="vit-page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: spacing[3] }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2], marginBottom: spacing[1] }}>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              leftIcon={<ArrowLeft size={15} aria-hidden="true" />}
              onClick={() => navigate('/lab/dashboard')}
            >
              Lab Dashboard
            </Button>
          </div>
          <h1 className="vit-h1" style={{ margin: 0 }}>Laboratory Reports</h1>
          <p className="vit-subtitle">
            Search verified patients by Patient ID, name, booking ID, or mobile, inspect tests, preview, and send certified diagnostic reports.
          </p>
        </div>

        <Button
          type="button"
          variant="secondary"
          size="sm"
          leftIcon={<RefreshCw size={15} aria-hidden="true" />}
          onClick={() => void loadData()}
        >
          Refresh records
        </Button>
      </div>

      {errorMsg ? (
        <div
          role="alert"
          style={{
            padding: `${spacing[3]} ${spacing[4]}`,
            backgroundColor: colors.dangerBg,
            border: `1px solid ${colors.dangerBorder}`,
            color: colors.dangerText,
            borderRadius: radius.md,
            marginBottom: spacing[4],
            display: 'flex',
            alignItems: 'center',
            gap: spacing[2],
            fontSize: fontSize.sm,
            fontWeight: 600,
          }}
        >
          <AlertCircle size={17} aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      ) : null}

      {/* Top Split: Left = Authorized Patient & Booking Lookup, Right = Report Upload & Preview */}
      <div className="vit-grid--split" style={{ marginBottom: spacing[8] }}>
        {/* Left Column: Patient & Booking Search */}
        <Card padding="lg">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: spacing[2], marginBottom: spacing[3], flexWrap: 'wrap' }}>
            <div>
              <h2 className="vit-h2" style={{ margin: 0 }}>1. Find Verified Patient & Booking</h2>
              <p style={{ margin: '2px 0 0', fontSize: fontSize.xs, color: colors.textMuted }}>
                Showing bookings authorized for {labProfile?.labName || 'your diagnostic centre'}
              </p>
            </div>
            <Badge variant="info">{filteredBookings.length} orders</Badge>
          </div>

          <div style={{ display: 'flex', gap: spacing[2], marginBottom: spacing[4], flexWrap: 'wrap' }}>
            <div style={{ position: 'relative', flex: '1 1 240px' }}>
              <Search
                size={16}
                color={colors.textMuted}
                aria-hidden="true"
                style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}
              />
              <input
                type="search"
                aria-label="Search lab patients by Patient ID, name, booking ID, or mobile"
                placeholder="Search Patient ID, Name, Booking ID, Mobile..."
                value={patientSearch}
                onChange={(e) => setPatientSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void loadData(patientSearch);
                  }
                }}
                style={{
                  width: '100%',
                  minHeight: '44px',
                  padding: `0 ${patientSearch ? '38px' : '12px'} 0 36px`,
                  borderRadius: radius.md,
                  border: `1px solid ${colors.borderStrong}`,
                  backgroundColor: colors.surface,
                  color: colors.text,
                  fontSize: fontSize.sm,
                }}
              />
              {patientSearch ? (
                <button
                  type="button"
                  aria-label="Clear patient search"
                  onClick={() => {
                    setPatientSearch('');
                    void loadData('');
                  }}
                  style={{
                    position: 'absolute',
                    right: '8px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: colors.textMuted,
                    padding: '4px',
                  }}
                >
                  <X size={15} />
                </button>
              ) : null}
            </div>
            <Button type="button" variant="secondary" size="sm" onClick={() => void loadData(patientSearch)}>
              Search
            </Button>
          </div>

          {loadingBookings ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[3] }}>
              <SkeletonCard lines={3} />
              <SkeletonCard lines={3} />
            </div>
          ) : filteredBookings.length === 0 ? (
            <EmptyState
              variant="empty"
              icon={<FlaskConical size={24} aria-hidden="true" />}
              title="No matching lab bookings"
              description={
                patientSearch
                  ? 'No authorized patients or bookings matched your search criteria.'
                  : 'Authorized laboratory bookings will appear here when patients book tests.'
              }
            />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[3], maxHeight: '540px', overflowY: 'auto', paddingRight: '2px' }}>
              {filteredBookings.map((b) => {
                const bid = String(b._id || b.id);
                const isSelected = bid === selectedBookingId;
                const eligible = isBookingEligibleForReport(b.status);
                const bookingReports = reports.filter((r) => String(r.bookingId) === bid && r.status === 'ACTIVE');
                const details = (b.customerDetails || {}) as Record<string, any>;

                return (
                  <div
                    key={bid}
                    style={{
                      border: `2px solid ${isSelected ? colors.primary : colors.border}`,
                      backgroundColor: isSelected ? colors.primaryLight : colors.surface,
                      borderRadius: radius.md,
                      padding: spacing[3],
                      transition: 'border-color 150ms ease',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: spacing[2], flexWrap: 'wrap' }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2], flexWrap: 'wrap' }}>
                          <span style={{ fontSize: fontSize.xs, fontWeight: 800, color: colors.primary }}>
                            #{b.bookingNumber}
                          </span>
                          <StatusBadge status={b.status} />
                          {b.customerCarePulseId ? (
                            <Badge variant="info">{b.customerCarePulseId}</Badge>
                          ) : null}
                        </div>

                        <div style={{ fontSize: fontSize.base, fontWeight: 700, color: colors.text, marginTop: spacing[1] }}>
                          {details.name || 'Patient'}
                        </div>
                        <div style={{ fontSize: fontSize.xs, color: colors.textMuted, display: 'flex', alignItems: 'center', gap: spacing[3], flexWrap: 'wrap', marginTop: '2px' }}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            <Phone size={12} aria-hidden="true" />
                            {details.phone || 'No mobile'}
                          </span>
                          <span>Date: {b.bookingDate}</span>
                        </div>
                      </div>

                      <Button
                        type="button"
                        variant={isSelected ? 'primary' : 'secondary'}
                        size="sm"
                        disabled={!eligible}
                        onClick={() => handleSelectBooking(b)}
                      >
                        {isSelected ? 'Selected' : eligible ? 'Select Patient' : 'Closed'}
                      </Button>
                    </div>

                    {/* Tests Included in Booking */}
                    <div style={{ marginTop: spacing[2], display: 'flex', flexWrap: 'wrap', gap: spacing[1] }}>
                      {Array.isArray(b.items) && b.items.length > 0 ? (
                        b.items.map((it: any, idx: number) => {
                          const tName = it.serviceName || it.name || 'Diagnostic Test';
                          const hasRep = bookingReports.some(
                            (r) =>
                              (it.serviceId && r.serviceId === it.serviceId) ||
                              String(r.testName || '').toLowerCase() === String(tName).toLowerCase()
                          );
                          return (
                            <span
                              key={idx}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                fontSize: '12px',
                                fontWeight: 600,
                                padding: '3px 8px',
                                borderRadius: radius.sm,
                                backgroundColor: hasRep ? colors.successBg : colors.surfaceSubtle,
                                color: hasRep ? colors.successText : colors.textSecondary,
                                border: `1px solid ${hasRep ? colors.successBorder : colors.border}`,
                              }}
                            >
                              {hasRep ? <CheckCircle2 size={12} aria-hidden="true" /> : null}
                              {tName}
                            </span>
                          );
                        })
                      ) : (
                        <span
                          style={{
                            fontSize: '12px',
                            color: colors.textSecondary,
                            backgroundColor: colors.surfaceSubtle,
                            padding: '3px 8px',
                            borderRadius: radius.sm,
                            border: `1px solid ${colors.border}`,
                          }}
                        >
                          Diagnostic Order ({bookingReports.length} report{bookingReports.length === 1 ? '' : 's'} uploaded)
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        {/* Right Column: Upload, Preview & Send */}
        <Card padding="lg">
          <h2 className="vit-h2" style={{ margin: `0 0 ${spacing[3]} 0` }}>2. Upload, Preview & Send Report</h2>

          {!selectedBooking ? (
            <EmptyState
              variant="empty"
              icon={<UserCheck size={24} aria-hidden="true" />}
              title="Select a patient booking first"
              description="Choose a patient order from the left list to verify their Patient ID, inspect ordered tests, preview the document, and send the report."
            />
          ) : (
            <form ref={uploadFormRef} noValidate onSubmit={handleSendReport} style={{ display: 'flex', flexDirection: 'column', gap: spacing[4] }}>
              {/* Verified Patient Summary Banner */}
              <div
                style={{
                  backgroundColor: colors.surfaceSubtle,
                  border: `1px solid ${colors.border}`,
                  borderRadius: radius.md,
                  padding: spacing[3],
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: spacing[2] }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2], fontWeight: 700, color: colors.text }}>
                    <CheckCircle2 size={16} color={colors.success} aria-hidden="true" />
                    <span>{selectedBooking.customerDetails?.name || 'Verified Patient'}</span>
                  </div>
                  <Badge variant="success">{selectedBooking.customerCarePulseId || 'Verified Patient ID'}</Badge>
                </div>
                <div style={{ fontSize: fontSize.xs, color: colors.textMuted, marginTop: spacing[1] }}>
                  Booking: <strong>#{selectedBooking.bookingNumber}</strong> • Mobile:{' '}
                  <strong>{selectedBooking.customerDetails?.phone || 'N/A'}</strong> • Included Tests:{' '}
                  <strong>{selectedBooking.items?.length || 1}</strong>
                </div>
              </div>

              {Array.isArray(selectedBooking.items) && selectedBooking.items.length > 0 ? (
                <Select
                  label="Select diagnostic test from booking"
                  value={selectedServiceId}
                  onChange={(e) => handleTestSelectionChange(e.target.value)}
                  options={[
                    ...selectedBooking.items.map((it: any) => ({
                      value: String(it.serviceId || ''),
                      label: `${it.serviceName || it.name}${it.price ? ` (₹${it.price})` : ''}`,
                    })),
                    { value: 'CUSTOM_PANEL', label: 'Combined / Full Booking Report' },
                  ]}
                />
              ) : null}

              <Input
                id="lab-report-title"
                label="Report title"
                required
                placeholder="e.g. Complete Blood Count Report"
                value={reportTitle}
                onChange={(e) => {
                  setReportTitle(e.target.value);
                  if (formErrors.reportTitle) setFormErrors((p) => ({ ...p, reportTitle: '' }));
                }}
                error={formErrors.reportTitle}
              />

              <Input
                label="Description / Pathologist remarks (optional)"
                placeholder="e.g. Fasting sample, reviewed by MD Pathologist"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />

              <div className="ui-field">
                <label htmlFor="lab-report-file" className="ui-field__label">
                  Report document (PDF, JPG, JPEG, or PNG — max 15 MB)
                  <span className="ui-field__required" aria-hidden="true"> *</span>
                </label>
                <input
                  id="lab-report-file"
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png"
                  onChange={(e) => {
                    const file = e.target.files?.[0] || null;
                    setSelectedFile(file);
                    const fileErr = file ? validateReportFile(file) : null;
                    setFormErrors((p) => ({ ...p, reportFile: fileErr || '', submit: '' }));
                  }}
                />
                {selectedFile ? (
                  <div style={{ fontSize: fontSize.xs, color: colors.textMuted, marginTop: '4px' }}>
                    Selected: <strong>{selectedFile.name}</strong> ({formatReportFileSize(selectedFile.size)})
                  </div>
                ) : null}
                {formErrors.reportFile ? (
                  <div role="alert" className="ui-field__error">
                    {formErrors.reportFile}
                  </div>
                ) : null}
              </div>

              {/* Pre-Send Local File Preview */}
              {localPreviewUrl && selectedFile ? (
                <div
                  style={{
                    border: `1px solid ${colors.borderStrong}`,
                    borderRadius: radius.md,
                    overflow: 'hidden',
                    backgroundColor: colors.surfaceSubtle,
                  }}
                >
                  <div
                    style={{
                      padding: `${spacing[2]} ${spacing[3]}`,
                      borderBottom: `1px solid ${colors.border}`,
                      fontSize: fontSize.xs,
                      fontWeight: 700,
                      color: colors.textSecondary,
                      display: 'flex',
                      alignItems: 'center',
                      gap: spacing[1],
                    }}
                  >
                    <Eye size={14} aria-hidden="true" />
                    Preview Before Sending
                  </div>
                  {selectedFile.type === 'application/pdf' || selectedFile.name.toLowerCase().endsWith('.pdf') ? (
                    <iframe
                      title="Selected PDF report preview"
                      src={localPreviewUrl}
                      style={{ width: '100%', height: '260px', border: 'none', display: 'block', backgroundColor: '#ffffff' }}
                    />
                  ) : (
                    <div style={{ padding: spacing[3], textAlign: 'center' }}>
                      <img
                        src={localPreviewUrl}
                        alt="Selected laboratory report preview"
                        style={{ maxWidth: '100%', maxHeight: '240px', borderRadius: radius.sm, objectFit: 'contain' }}
                      />
                    </div>
                  )}
                </div>
              ) : null}

              {matchingExistingActiveReport ? (
                <div
                  role="status"
                  style={{
                    padding: spacing[3],
                    borderRadius: radius.md,
                    backgroundColor: colors.warningBg,
                    border: `1px solid ${colors.warningBorder}`,
                    color: colors.warningText,
                    fontSize: fontSize.xs,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: spacing[2],
                    flexWrap: 'wrap',
                  }}
                >
                  <span>
                    An active v{matchingExistingActiveReport.version} report already exists for this test. To update it cleanly with audit history, use Replace Report.
                  </span>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => openReplaceModal(matchingExistingActiveReport)}
                  >
                    Replace Existing
                  </Button>
                </div>
              ) : null}

              {uploading ? (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: fontSize.xs, fontWeight: 600, marginBottom: '4px' }}>
                    <span>Uploading & verifying signature...</span>
                    <span>{uploadProgress}%</span>
                  </div>
                  <div style={{ height: '8px', backgroundColor: colors.surfaceSubtle, borderRadius: radius.full, overflow: 'hidden' }}>
                    <div
                      style={{
                        height: '100%',
                        width: `${uploadProgress}%`,
                        backgroundColor: colors.primary,
                        transition: 'width 150ms ease',
                      }}
                    />
                  </div>
                </div>
              ) : null}

              {formErrors.submit ? (
                <div role="alert" className="ui-field__error">
                  {formErrors.submit}
                </div>
              ) : null}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: spacing[2] }}>
                <Button
                  type="submit"
                  variant="primary"
                  loading={uploading}
                  loadingText="Sending report..."
                  disabled={Boolean(matchingExistingActiveReport)}
                  leftIcon={<Send size={15} aria-hidden="true" />}
                >
                  Send Report to Patient
                </Button>
              </div>
            </form>
          )}
        </Card>
      </div>

      {/* Bottom Section: Upload History, Replacement & Audit */}
      <Card padding="lg">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: spacing[3], marginBottom: spacing[4] }}>
          <div>
            <h2 className="vit-h2" style={{ margin: 0 }}>3. Uploaded Reports History & Corrections</h2>
            <p style={{ margin: '2px 0 0', fontSize: fontSize.xs, color: colors.textMuted }}>
              Track delivery status, patient views, preview files, or submit audited replacements.
            </p>
          </div>

          <div style={{ display: 'flex', gap: spacing[2], flexWrap: 'wrap', alignItems: 'center' }}>
            <input
              type="search"
              aria-label="Filter uploaded reports"
              placeholder="Filter history..."
              value={historySearch}
              onChange={(e) => setHistorySearch(e.target.value)}
              style={{
                minHeight: '40px',
                padding: '0 12px',
                borderRadius: radius.md,
                border: `1px solid ${colors.borderStrong}`,
                fontSize: fontSize.sm,
                backgroundColor: colors.surface,
                color: colors.text,
              }}
            />
            {(['ALL', 'ACTIVE', 'SUPERSEDED'] as const).map((statusKey) => (
              <Button
                key={statusKey}
                type="button"
                variant={statusFilter === statusKey ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => setStatusFilter(statusKey)}
              >
                {statusKey === 'ALL' ? 'All' : statusKey === 'ACTIVE' ? 'Active' : 'Superseded'}
              </Button>
            ))}
          </div>
        </div>

        {loadingReports ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[3] }}>
            <SkeletonCard lines={2} />
            <SkeletonCard lines={2} />
          </div>
        ) : filteredReports.length === 0 ? (
          <EmptyState
            variant="empty"
            icon={<FileText size={24} aria-hidden="true" />}
            title="No uploaded laboratory reports yet"
            description="Reports sent to patients from your centre will appear here with version and delivery tracking."
          />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[3] }}>
            {filteredReports.map((rep) => {
              const repId = String(rep.id || rep._id);
              const isActive = rep.status === 'ACTIVE';
              return (
                <div
                  key={repId}
                  style={{
                    border: `1px solid ${colors.border}`,
                    borderRadius: radius.md,
                    padding: spacing[4],
                    backgroundColor: isActive ? colors.surface : colors.surfaceSubtle,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: spacing[3],
                  }}
                >
                  <div style={{ flex: '1 1 320px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2], flexWrap: 'wrap', marginBottom: '4px' }}>
                      <strong style={{ fontSize: fontSize.base, color: colors.text }}>
                        {rep.reportTitle || rep.testName}
                      </strong>
                      <Badge variant={isActive ? 'success' : 'neutral'}>
                        v{rep.version} • {rep.status}
                      </Badge>
                      <Badge variant={rep.isViewed ? 'info' : 'warning'}>
                        {rep.isViewed ? 'Patient Viewed' : 'New / Unread'}
                      </Badge>
                      <Badge variant={rep.deliveryStatus === 'FAILED' ? 'danger' : 'neutral'}>
                        Notify: {rep.deliveryStatus || 'QUEUED'}
                      </Badge>
                    </div>

                    <div style={{ fontSize: fontSize.xs, color: colors.textMuted, display: 'flex', gap: spacing[3], flexWrap: 'wrap' }}>
                      <span>
                        Patient: <strong>{rep.patientName || 'Customer'}</strong> ({rep.patientCarePulseId || 'Verified'})
                      </span>
                      {rep.bookingNumber ? (
                        <span>
                          Booking: <strong>#{rep.bookingNumber}</strong>
                        </span>
                      ) : null}
                      <span>
                        {rep.fileName} ({formatReportFileSize(rep.fileSize)})
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <Clock size={12} aria-hidden="true" />
                        {new Date(rep.createdAt).toLocaleString()}
                      </span>
                    </div>

                    {rep.notes ? (
                      <div style={{ fontSize: fontSize.xs, color: colors.textSecondary, marginTop: '4px' }}>
                        Notes: {rep.notes}
                      </div>
                    ) : null}
                  </div>

                  <div style={{ display: 'flex', gap: spacing[2], flexWrap: 'wrap' }}>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      leftIcon={<Eye size={14} aria-hidden="true" />}
                      onClick={() =>
                        setPreviewReport({
                          id: repId,
                          title: rep.reportTitle || rep.testName,
                          fileName: rep.fileName,
                          fileType: rep.fileType,
                        })
                      }
                    >
                      Preview
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      leftIcon={<Download size={14} aria-hidden="true" />}
                      onClick={() => void handleDownloadReport(rep)}
                    >
                      Download
                    </Button>
                    {isActive ? (
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        leftIcon={<Upload size={14} aria-hidden="true" />}
                        onClick={() => openReplaceModal(rep)}
                      >
                        Replace
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      leftIcon={<History size={14} aria-hidden="true" />}
                      onClick={() => void openAuditHistory(rep)}
                    >
                      History
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Replace Report Modal */}
      <Modal
        open={Boolean(replacingReport)}
        onClose={() => !replacing && setReplacingReport(null)}
        title={`Replace report (${replacingReport?.reportTitle || replacingReport?.testName || ''})`}
        description="Marks the current version SUPERSEDED and notifies the patient with a corrected version while preserving audit history."
        size="md"
      >
        <form ref={replaceFormRef} noValidate onSubmit={handleReplaceSubmit} style={{ display: 'flex', flexDirection: 'column', gap: spacing[4] }}>
          <Input
            id="replace-reason-input"
            label="Reason for replacement / correction"
            required
            placeholder="e.g. Updated platelet count after quality check rerun"
            value={replaceReason}
            onChange={(e) => {
              setReplaceReason(e.target.value);
              if (replaceErrors.replaceReason) setReplaceErrors((p) => ({ ...p, replaceReason: '' }));
            }}
            error={replaceErrors.replaceReason}
          />

          <Input
            label="Updated remarks (optional)"
            value={replaceNotes}
            onChange={(e) => setReplaceNotes(e.target.value)}
          />

          <div className="ui-field">
            <label htmlFor="replace-file-input" className="ui-field__label">
              Corrected report file (PDF, JPG, JPEG, or PNG — max 15 MB)
              <span className="ui-field__required" aria-hidden="true"> *</span>
            </label>
            <input
              id="replace-file-input"
              type="file"
              accept=".pdf,.jpg,.jpeg,.png"
              onChange={(e) => {
                const file = e.target.files?.[0] || null;
                setReplaceFile(file);
                const err = file ? validateReportFile(file) : null;
                setReplaceErrors((p) => ({ ...p, replaceFile: err || '' }));
              }}
            />
            {replaceErrors.replaceFile ? (
              <div role="alert" className="ui-field__error">
                {replaceErrors.replaceFile}
              </div>
            ) : null}
          </div>

          {replacePreviewUrl && replaceFile ? (
            <div style={{ border: `1px solid ${colors.border}`, borderRadius: radius.md, overflow: 'hidden' }}>
              {replaceFile.type === 'application/pdf' || replaceFile.name.toLowerCase().endsWith('.pdf') ? (
                <iframe
                  title="Replacement PDF preview"
                  src={replacePreviewUrl}
                  style={{ width: '100%', height: '220px', border: 'none' }}
                />
              ) : (
                <div style={{ padding: spacing[2], textAlign: 'center' }}>
                  <img src={replacePreviewUrl} alt="Replacement preview" style={{ maxWidth: '100%', maxHeight: '200px', objectFit: 'contain' }} />
                </div>
              )}
            </div>
          ) : null}

          {replacing ? (
            <div style={{ fontSize: fontSize.xs, color: colors.primary, fontWeight: 600 }}>
              Uploading corrected report... {replaceProgress}%
            </div>
          ) : null}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: spacing[2] }}>
            <Button type="button" variant="secondary" size="sm" onClick={() => setReplacingReport(null)} disabled={replacing}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" loading={replacing} loadingText="Replacing...">
              Send Corrected Report
            </Button>
          </div>
        </form>
      </Modal>

      {/* Revision Chain Audit Modal */}
      <Modal
        open={Boolean(auditModalReport)}
        onClose={() => setAuditModalReport(null)}
        title="Report Revision & Audit History"
        description={auditModalReport ? `${auditModalReport.reportTitle || auditModalReport.testName} • #${auditModalReport.bookingNumber || ''}` : ''}
        size="md"
      >
        {loadingAudit ? (
          <SkeletonCard lines={3} />
        ) : auditVersions.length === 0 ? (
          <EmptyState variant="empty" title="No version history" description="No revisions recorded for this report." />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[3] }}>
            {auditVersions.map((ver) => (
              <div
                key={ver.id}
                style={{
                  border: `1px solid ${colors.border}`,
                  borderRadius: radius.md,
                  padding: spacing[3],
                  backgroundColor: ver.status === 'ACTIVE' ? colors.surface : colors.surfaceSubtle,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: spacing[2], flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2] }}>
                    <Badge variant={ver.status === 'ACTIVE' ? 'success' : 'neutral'}>v{ver.version} • {ver.status}</Badge>
                    <strong style={{ fontSize: fontSize.sm }}>{ver.fileName}</strong>
                  </div>
                  <span style={{ fontSize: fontSize.xs, color: colors.textMuted }}>
                    {new Date(ver.createdAt).toLocaleString()}
                  </span>
                </div>
                {ver.notes ? (
                  <div style={{ fontSize: fontSize.xs, color: colors.textSecondary, marginTop: spacing[1] }}>
                    {ver.notes}
                  </div>
                ) : null}
                {Array.isArray(ver.correctionHistory) && ver.correctionHistory.length > 0 ? (
                  <div style={{ marginTop: spacing[2], paddingTop: spacing[2], borderTop: `1px dashed ${colors.border}`, fontSize: fontSize.xs, color: colors.warningText }}>
                    Superseded reason: <strong>{ver.correctionHistory[0].reason}</strong> ({new Date(ver.correctionHistory[0].supersededAt).toLocaleString()})
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </Modal>

      {/* Secure Authenticated Document Viewer Modal */}
      {previewReport ? (
        <DocumentViewerModal
          docId={previewReport.id}
          docType={previewReport.title}
          originalName={previewReport.fileName}
          mimeTypeHint={previewReport.fileType}
          endpointPath={`/reports/${previewReport.id}/preview`}
          downloadEndpointPath={`/reports/${previewReport.id}/download`}
          onClose={() => setPreviewReport(null)}
        />
      ) : null}
    </div>
  );
};

export default LabReportsPage;
