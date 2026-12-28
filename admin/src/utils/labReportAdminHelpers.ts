import type { BadgeVariant } from '../components/ui';

export interface AdminLabReport {
  id: string;
  bookingId: string;
  bookingNumber: string;
  customerId: string;
  patientCarePulseId: string;
  patientName: string;
  patientPhone: string;
  labId: string;
  labOwnerUserId: string;
  labName: string;
  serviceId: string | null;
  testName: string;
  reportTitle: string;
  description: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  status: string;
  version: number;
  deliveryStatus: string;
  deliveredAt: string | null;
  viewedAt: string | null;
  isViewed: boolean;
  replacementReason: string;
  uploadedAt: string;
  createdAt: string;
  correctionHistory: any[];
}

export function normalizeAdminReport(raw: any): AdminLabReport {
  const viewedAt = raw?.viewedAt ? String(raw.viewedAt) : null;
  return {
    id: String(raw?.id || raw?._id || ''),
    bookingId: String(raw?.bookingId || ''),
    bookingNumber: String(raw?.bookingNumber || String(raw?.bookingId || '').slice(-8).toUpperCase()),
    customerId: String(raw?.customerId || ''),
    patientCarePulseId: String(raw?.patientCarePulseId || ''),
    patientName: String(raw?.patientName || 'Patient'),
    patientPhone: String(raw?.patientPhone || ''),
    labId: String(raw?.labId || ''),
    labOwnerUserId: String(raw?.labOwnerUserId || ''),
    labName: String(raw?.labName || 'Diagnostic Laboratory'),
    serviceId: raw?.serviceId ? String(raw.serviceId) : null,
    testName: String(raw?.testName || raw?.reportTitle || raw?.title || 'Laboratory Test'),
    reportTitle: String(raw?.reportTitle || raw?.title || raw?.testName || 'Laboratory Report'),
    description: String(raw?.description || raw?.notes || ''),
    fileName: String(raw?.fileName || raw?.originalFilename || 'report'),
    fileType: String(raw?.fileType || raw?.mimeType || ''),
    fileSize: Number(raw?.fileSize || 0),
    status: String(raw?.status || 'ACTIVE').toUpperCase(),
    version: Number(raw?.version || 1),
    deliveryStatus: String(raw?.deliveryStatus || 'PENDING').toUpperCase(),
    deliveredAt: raw?.deliveredAt ? String(raw.deliveredAt) : null,
    viewedAt,
    isViewed: typeof raw?.isViewed === 'boolean' ? raw.isViewed : Boolean(viewedAt),
    replacementReason: String(raw?.replacementReason || ''),
    uploadedAt: String(raw?.uploadedAt || raw?.createdAt || ''),
    createdAt: String(raw?.createdAt || raw?.uploadedAt || ''),
    correctionHistory: Array.isArray(raw?.correctionHistory) ? raw.correctionHistory : [],
  };
}

export function getDeliveryBadgeMeta(deliveryStatus: string): { label: string; variant: BadgeVariant } {
  const s = String(deliveryStatus || '').toUpperCase();
  switch (s) {
    case 'DELIVERED':
      return { label: 'Delivered', variant: 'success' };
    case 'SENT':
      return { label: 'Push Sent', variant: 'info' };
    case 'FAILED':
      return { label: 'Delivery Failed', variant: 'danger' };
    default:
      return { label: 'Pending Push', variant: 'warning' };
  }
}

export function getRecordStatusBadgeMeta(status: string): { label: string; variant: BadgeVariant } {
  const s = String(status || '').toUpperCase();
  switch (s) {
    case 'ACTIVE':
      return { label: 'Active', variant: 'success' };
    case 'SUPERSEDED':
      return { label: 'Replaced', variant: 'warning' };
    case 'ARCHIVED':
      return { label: 'Archived', variant: 'neutral' };
    default:
      return { label: s || 'Active', variant: 'neutral' };
  }
}

export function isReportRelatedComplaint(complaint: any, knownReportBookingIds?: Set<string>): boolean {
  if (!complaint || typeof complaint !== 'object') return false;
  const bookingUuid = String(complaint.bookingId?._id || complaint.bookingId || '').trim();
  if (bookingUuid && knownReportBookingIds?.has(bookingUuid)) {
    return true;
  }
  const text = `${complaint.category || ''} ${complaint.description || ''}`.toLowerCase();
  return /\b(report|pathology|lab result|blood test|diagnostic result|wrong report|missing report)\b/.test(
    text
  );
}

export function findComplaintsForReport(complaints: any[], report: AdminLabReport): any[] {
  if (!Array.isArray(complaints) || !report) return [];
  return complaints.filter((c) => {
    const cBookingId = String(c?.bookingId?._id || c?.bookingId || '').trim();
    const cBookingNum = String(c?.bookingId?.bookingNumber || '').trim();
    const cReporterId = String(c?.reporterId?._id || c?.reporterId || '').trim();
    const cReporterCpId = String(c?.reporterCarePulseId || c?.reporterId?.carePulseId || '').trim();
    const desc = String(c?.description || '').toLowerCase();

    if (report.bookingId && cBookingId && cBookingId === report.bookingId) return true;
    if (report.bookingNumber && cBookingNum && cBookingNum === report.bookingNumber) return true;
    if (report.bookingNumber && desc.includes(report.bookingNumber.toLowerCase())) return true;
    if (
      (report.customerId && cReporterId === report.customerId) ||
      (report.patientCarePulseId && cReporterCpId === report.patientCarePulseId)
    ) {
      return isReportRelatedComplaint(c);
    }
    return false;
  });
}

export function formatBytes(bytes: number): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
