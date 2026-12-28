export const REPORT_ALLOWED_EXTENSIONS = ['.pdf', '.jpg', '.jpeg', '.png'] as const;
export const REPORT_ALLOWED_MIMES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
]);
export const REPORT_MAX_BYTES = 15 * 1024 * 1024;

const INELIGIBLE_BOOKING_STATUSES = new Set([
  'CANCELLED',
  'REJECTED',
  'NO_PROVIDER_FOUND',
  'NO_SHOW',
]);

export interface ReportFileCandidate {
  name: string;
  type?: string;
  size: number;
}

/** Validates report file format (PDF, JPG, JPEG, PNG) and 15 MB size cap before upload. */
export function validateReportFile(file: ReportFileCandidate | null): string | null {
  if (!file) {
    return 'Select a report file (PDF, JPG, JPEG, or PNG).';
  }
  const lower = String(file.name || '').trim().toLowerCase();
  const hasValidExt = REPORT_ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext));
  if (!hasValidExt) {
    return 'Unsupported format. Please upload a PDF, JPG, JPEG, or PNG file.';
  }
  const mime = String(file.type || '').trim().toLowerCase();
  if (mime && mime !== 'application/octet-stream' && !REPORT_ALLOWED_MIMES.has(mime)) {
    return 'Invalid file MIME type. Only PDF, JPG, JPEG, or PNG files are allowed.';
  }
  if (file.size <= 0) {
    return 'Selected file is empty (0 bytes).';
  }
  if (file.size > REPORT_MAX_BYTES) {
    return 'Report file exceeds the 15 MB size limit.';
  }
  return null;
}

export function isBookingEligibleForReport(status: string | undefined | null): boolean {
  const normalized = String(status || '').trim().toUpperCase();
  return !INELIGIBLE_BOOKING_STATUSES.has(normalized);
}

export function formatReportFileSize(bytes: number | undefined | null): string {
  const size = Number(bytes || 0);
  if (!Number.isFinite(size) || size <= 0) return '0 KB';
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(2)} MB`;
}

/** Filters laboratory bookings by Patient ID, Patient Name, Booking ID, Mobile Number, or test names. */
export function filterLabBookings<T extends Record<string, any>>(bookings: readonly T[], rawQuery: string): T[] {
  const q = String(rawQuery || '').trim().toLowerCase();
  if (!q) return [...bookings];

  return bookings.filter((b) => {
    const details = (b.customerDetails || {}) as Record<string, any>;
    const testNames = Array.isArray(b.items)
      ? b.items.map((it: any) => String(it?.serviceName || it?.name || ''))
      : [];
    const fields = [
      b.customerCarePulseId,
      typeof b.customerId === 'object' ? b.customerId?._id || b.customerId?.id : b.customerId,
      details.carePulseId,
      details.name,
      details.fullName,
      details.phone,
      details.mobile,
      b.bookingNumber,
      b.id,
      b._id,
      ...testNames,
    ];
    return fields.some((value) => value && String(value).toLowerCase().includes(q));
  });
}
