export interface NormalizedMobileReport {
  id: string;
  reportTitle: string;
  testName: string;
  description: string;
  labName: string;
  bookingId: string;
  bookingNumber: string;
  fileName: string;
  mimeType: string;
  isPdf: boolean;
  isImage: boolean;
  fileSizeBytes: number;
  fileSizeLabel: string;
  deliveryStatus: string;
  deliveryStatusLabel: string;
  status: 'ACTIVE' | 'SUPERSEDED' | string;
  version: number;
  createdAt: string;
  uploadedAt: string;
  viewedAt: string | null;
  isViewed: boolean;
  replacementReason: string;
  replacesReportId: string | null;
}

export function formatFileSize(bytes?: number | null): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatDeliveryStatusLabel(deliveryStatus?: string | null, status?: string | null): string {
  if (status === 'SUPERSEDED') return 'Replaced Version';
  const normalized = String(deliveryStatus || '').toUpperCase();
  switch (normalized) {
    case 'DELIVERED':
      return 'Delivered';
    case 'SENT':
      return 'Sent to Device';
    case 'FAILED':
      return 'Ready in App';
    case 'PENDING':
      return 'Available';
    default:
      return 'Available';
  }
}

export function normalizeMobileReport(raw: any): NormalizedMobileReport {
  const id = String(raw?.id || raw?._id || '');
  const bookingId = String(raw?.bookingId?._id || raw?.bookingId || '');
  const fileName = String(raw?.fileName || raw?.originalFilename || 'pathology-report');
  const mimeType = String(raw?.fileType || raw?.mimeType || '').toLowerCase();
  const isPdf = mimeType.includes('pdf') || fileName.toLowerCase().endsWith('.pdf');
  const isImage =
    !isPdf &&
    (mimeType.startsWith('image/') || /\.(jpe?g|png|webp)$/i.test(fileName));

  const viewedAt = raw?.viewedAt ? String(raw.viewedAt) : null;
  const isViewed = typeof raw?.isViewed === 'boolean' ? raw.isViewed : Boolean(viewedAt);
  const status = String(raw?.status || 'ACTIVE').toUpperCase();
  const deliveryStatus = String(raw?.deliveryStatus || 'PENDING').toUpperCase();
  const fileSizeBytes = Number(raw?.fileSize || 0);

  return {
    id,
    reportTitle: String(raw?.reportTitle || raw?.title || raw?.testName || 'Diagnostic Pathology Report'),
    testName: String(raw?.testName || raw?.reportTitle || raw?.title || 'Laboratory Test'),
    description: String(raw?.description || raw?.notes || ''),
    labName: String(raw?.labName || raw?.labId?.labName || 'Accredited Diagnostic Laboratory'),
    bookingId,
    bookingNumber: String(
      raw?.bookingNumber ||
        raw?.bookingId?.bookingId ||
        (bookingId ? bookingId.slice(-8).toUpperCase() : 'LAB')
    ),
    fileName,
    mimeType: mimeType || (isPdf ? 'application/pdf' : 'image/jpeg'),
    isPdf,
    isImage,
    fileSizeBytes,
    fileSizeLabel: formatFileSize(fileSizeBytes),
    deliveryStatus,
    deliveryStatusLabel: formatDeliveryStatusLabel(deliveryStatus, status),
    status,
    version: Number(raw?.version || 1),
    createdAt: String(raw?.createdAt || raw?.uploadedAt || ''),
    uploadedAt: String(raw?.uploadedAt || raw?.createdAt || ''),
    viewedAt,
    isViewed,
    replacementReason: String(raw?.replacementReason || ''),
    replacesReportId: raw?.replacesReportId ? String(raw.replacesReportId) : null,
  };
}

export function resolveAbsoluteReportUrl(rawSignedUrl: string, apiBaseUrl: string): string {
  const trimmed = String(rawSignedUrl || '').trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }

  const base = String(apiBaseUrl || '').trim().replace(/\/+$/, '');
  const originMatch = base.match(/^(https?:\/\/[^/]+)/i);
  const origin = originMatch ? originMatch[1] : '';

  if (trimmed.startsWith('/api/') && origin) {
    return `${origin}${trimmed}`;
  }
  if (trimmed.startsWith('/')) {
    return `${base}${trimmed}`;
  }
  return `${base}/${trimmed}`;
}

export function sanitizeSafeFilename(
  rawName: string,
  isPdf: boolean,
  reportId: string,
  mimeType?: string
): string {
  const fallbackExt = isPdf
    ? '.pdf'
    : mimeType?.includes('png')
      ? '.png'
      : '.jpg';
  const baseName = String(rawName || 'vitlojas-report').split(/[\\/]/).pop() || 'vitlojas-report';
  const cleaned = baseName
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[._]+|[._]+$/g, '');
  const extMatch = cleaned.match(/\.(pdf|jpe?g|png)$/i);
  const ext = extMatch ? extMatch[0].toLowerCase() : fallbackExt;
  const stemRaw = extMatch ? cleaned.slice(0, -extMatch[0].length) : cleaned;
  const stem = stemRaw.replace(/^[._]+|[._]+$/g, '') || 'vitlojas_report';
  const shortId = String(reportId || 'rep').replace(/[^a-zA-Z0-9]/g, '').slice(-8) || 'rep';
  return `${stem.slice(0, 48)}_${shortId}${ext}`;
}

export type ReportFilterMode = 'ALL' | 'NEW' | 'VIEWED';

export function filterAndSortMobileReports(
  rawReports: any[],
  options: {
    search?: string;
    filter?: ReportFilterMode;
    focusReportId?: string | null;
    bookingId?: string | null;
  } = {}
): NormalizedMobileReport[] {
  const q = String(options.search || '').trim().toLowerCase();
  const filter = options.filter || 'ALL';
  const focusReportId = options.focusReportId ? String(options.focusReportId) : null;
  const bookingId = options.bookingId ? String(options.bookingId) : null;

  const normalized = (rawReports || []).map(normalizeMobileReport).filter((rep) => {
    if (bookingId && rep.bookingId !== bookingId) return false;
    if (filter === 'NEW' && rep.isViewed) return false;
    if (filter === 'VIEWED' && !rep.isViewed) return false;
    if (!q) return true;
    const haystack = [
      rep.reportTitle,
      rep.testName,
      rep.labName,
      rep.bookingNumber,
      rep.bookingId,
      rep.description,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });

  return normalized.sort((a, b) => {
    if (focusReportId) {
      if (a.id === focusReportId && b.id !== focusReportId) return -1;
      if (b.id === focusReportId && a.id !== focusReportId) return 1;
    }
    const ta = new Date(a.uploadedAt || a.createdAt || 0).getTime();
    const tb = new Date(b.uploadedAt || b.createdAt || 0).getTime();
    return (Number.isFinite(tb) ? tb : 0) - (Number.isFinite(ta) ? ta : 0);
  });
}

export interface NotificationDeepLinkTarget {
  screen: 'MyLabReports' | 'ProviderBookingDetails' | 'BookingDetail' | 'Notifications';
  params?: Record<string, any>;
}

export function resolveNotificationDeepLink(
  data: any,
  userRole?: string | null
): NotificationDeepLinkTarget {
  if (!data || typeof data !== 'object') {
    return { screen: 'Notifications' };
  }

  const rawType = String(data.type || '').toUpperCase();
  const rawActionUrl = String(data.actionUrl || '').trim();
  const rawScreen = String(data.screen || '').trim();
  const reportId = data.reportId ? String(data.reportId) : extractQueryParam(rawActionUrl, 'reportId');
  const bookingId = data.bookingId ? String(data.bookingId) : undefined;

  const isLabReportNotification =
    Boolean(reportId) ||
    rawScreen === 'MyLabReports' ||
    rawType === 'LAB_REPORT_READY' ||
    rawType === 'LAB_REPORT_REPLACED' ||
    rawActionUrl.includes('/my-reports') ||
    rawActionUrl.includes('/reports');

  if (isLabReportNotification) {
    return {
      screen: 'MyLabReports',
      params: reportId ? { reportId, bookingId } : bookingId ? { bookingId } : undefined,
    };
  }

  if (bookingId) {
    if (String(userRole || '').toUpperCase() === 'PROVIDER') {
      return { screen: 'ProviderBookingDetails', params: { bookingId } };
    }
    return { screen: 'BookingDetail', params: { bookingId } };
  }

  return { screen: 'Notifications' };
}

function extractQueryParam(url: string, key: string): string | undefined {
  if (!url || !url.includes('?')) return undefined;
  const query = url.split('?')[1] || '';
  for (const part of query.split('&')) {
    const [k, v] = part.split('=');
    if (k === key && v) {
      try {
        return decodeURIComponent(v);
      } catch {
        return v;
      }
    }
  }
  return undefined;
}
