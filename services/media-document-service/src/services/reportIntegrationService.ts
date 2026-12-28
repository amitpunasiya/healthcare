import { mediaConfig } from '../config';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DISALLOWED_REPORT_BOOKING_STATUSES = new Set([
  'CANCELLED',
  'REJECTED',
  'NO_PROVIDER_FOUND',
  'NO_SHOW',
]);

export interface VerifiedBookingReportContext {
  bookingId: string;
  bookingNumber: string | null;
  customerId: string;
  patientCarePulseId: string | null;
  patientName: string | null;
  patientPhone: string | null;
  labId: string;
  labOwnerUserId: string | null;
  labName: string | null;
  items: Array<{ serviceId?: string; name?: string; serviceName?: string }>;
}

export interface ReportBookingVerifier {
  verifyBookingForUpload(params: {
    bookingId: string;
    customerId: string;
    actorUserId: string;
    actorRole: string;
    labId?: string;
  }): Promise<VerifiedBookingReportContext | null>;

  verifyBookingAccess(params: {
    bookingId: string;
    actorUserId: string;
    actorRole: string;
  }): Promise<boolean>;

  resolveActorLabProfileId?(actorUserId: string): Promise<string | null>;
}

async function fetchInternalJson<T = any>(url: string, timeoutMs = 4000): Promise<{ ok: boolean; status: number; data: T | null }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        'x-internal-service-secret': mediaConfig.internalServiceSecret,
      },
      signal: controller.signal,
    });
    const data = (await res.json().catch(() => null)) as T | null;
    return { ok: res.ok, status: res.status, data };
  } finally {
    clearTimeout(timer);
  }
}

export function createReportHttpError(statusCode: number, message: string): Error & { statusCode: number } {
  const err = new Error(message) as Error & { statusCode: number };
  err.statusCode = statusCode;
  return err;
}

export class HttpReportBookingVerifier implements ReportBookingVerifier {
  constructor(
    private readonly bookingBaseUrl = mediaConfig.bookingServiceUrl,
    private readonly directoryBaseUrl = mediaConfig.directoryServiceUrl,
    private readonly strict = mediaConfig.strictOwnershipCheck
  ) {}

  private shouldEnforce(): boolean {
    return Boolean(this.strict && this.bookingBaseUrl);
  }

  async verifyBookingForUpload(params: {
    bookingId: string;
    customerId: string;
    actorUserId: string;
    actorRole: string;
    labId?: string;
  }): Promise<VerifiedBookingReportContext | null> {
    if (!this.bookingBaseUrl) {
      return null;
    }

    let bookingResp: { ok: boolean; status: number; data: { success?: boolean; booking?: any } | null };
    try {
      bookingResp = await fetchInternalJson<{ success?: boolean; booking?: any }>(
        `${this.bookingBaseUrl}/api/v1/bookings/internal/${encodeURIComponent(params.bookingId)}`
      );
    } catch {
      if (this.shouldEnforce()) {
        throw createReportHttpError(503, 'Booking verification service temporarily unavailable.');
      }
      return null;
    }

    if (bookingResp.status === 404) {
      throw createReportHttpError(404, 'Diagnostic booking not found.');
    }
    if (!bookingResp.ok || !bookingResp.data?.booking) {
      if (this.shouldEnforce()) {
        throw createReportHttpError(503, 'Unable to verify diagnostic booking ownership.');
      }
      return null;
    }

    const booking = bookingResp.data.booking;
    if (String(booking.customerId) !== String(params.customerId)) {
      throw createReportHttpError(403, 'Selected patient ID does not match the patient associated with this booking.');
    }

    const statusUpper = String(booking.status || '').toUpperCase();
    if (DISALLOWED_REPORT_BOOKING_STATUSES.has(statusUpper)) {
      throw createReportHttpError(400, `Cannot upload reports for a ${statusUpper.toLowerCase()} booking.`);
    }

    let resolvedLabId = UUID_REGEX.test(String(booking.labId || ''))
      ? String(booking.labId)
      : UUID_REGEX.test(String(params.labId || ''))
        ? String(params.labId)
        : params.actorUserId;
    let resolvedLabOwnerUserId: string | null = UUID_REGEX.test(String(booking.labOwnerUserId || ''))
      ? String(booking.labOwnerUserId)
      : null;
    let resolvedLabName: string | null = null;

    if (this.directoryBaseUrl) {
      const lookupIds: string[] = [];
      if (UUID_REGEX.test(String(booking.labId || ''))) lookupIds.push(String(booking.labId));
      else if (resolvedLabOwnerUserId) lookupIds.push(resolvedLabOwnerUserId);
      else if (params.actorRole === 'LAB') lookupIds.push(params.actorUserId);

      for (const lookupId of lookupIds) {
        try {
          const labRes = await fetchInternalJson<{ success?: boolean; lab?: any }>(
            `${this.directoryBaseUrl}/api/v1/directory/internal/lab/${encodeURIComponent(lookupId)}`
          );
          if (labRes.ok && labRes.data?.lab) {
            resolvedLabId = String(labRes.data.lab.id || resolvedLabId);
            resolvedLabOwnerUserId = labRes.data.lab.userId
              ? String(labRes.data.lab.userId)
              : resolvedLabOwnerUserId;
            resolvedLabName = labRes.data.lab.labName ? String(labRes.data.lab.labName) : null;
            break;
          }
        } catch {
          // Non-fatal fallback below
        }
      }
    }

    if (params.actorRole !== 'ADMIN') {
      let actorLabId: string | null = null;
      if (this.directoryBaseUrl) {
        try {
          const actorRes = await fetchInternalJson<{ success?: boolean; lab?: any }>(
            `${this.directoryBaseUrl}/api/v1/directory/internal/actor-summary/${encodeURIComponent(params.actorUserId)}`
          );
          if (actorRes.ok && actorRes.data?.lab?.id) {
            actorLabId = String(actorRes.data.lab.id);
            if (!resolvedLabName && actorRes.data.lab.labName) {
              resolvedLabName = String(actorRes.data.lab.labName);
            }
          }
        } catch {
          // Checked strictly below
        }
      }

      const matchesOwner = Boolean(resolvedLabOwnerUserId && resolvedLabOwnerUserId === params.actorUserId);
      const matchesLabProfile = Boolean(actorLabId && booking.labId && String(booking.labId) === actorLabId);
      const matchesDirectLabId = Boolean(booking.labId && String(booking.labId) === params.actorUserId);

      if (!matchesOwner && !matchesLabProfile && !matchesDirectLabId) {
        throw createReportHttpError(403, 'Unauthorized: You can only upload reports for bookings belonging to your laboratory.');
      }

      if (!resolvedLabOwnerUserId) {
        resolvedLabOwnerUserId = params.actorUserId;
      }
    }

    const details = (booking.customerDetails || {}) as Record<string, any>;
    return {
      bookingId: String(booking.id),
      bookingNumber: booking.bookingNumber ? String(booking.bookingNumber) : null,
      customerId: String(booking.customerId),
      patientCarePulseId: booking.customerCarePulseId ? String(booking.customerCarePulseId) : null,
      patientName: details.name ? String(details.name) : null,
      patientPhone: details.phone ? String(details.phone) : null,
      labId: resolvedLabId,
      labOwnerUserId: resolvedLabOwnerUserId,
      labName: resolvedLabName,
      items: Array.isArray(booking.items) ? booking.items : [],
    };
  }

  async verifyBookingAccess(params: {
    bookingId: string;
    actorUserId: string;
    actorRole: string;
  }): Promise<boolean> {
    if (params.actorRole === 'ADMIN') return true;
    if (!this.bookingBaseUrl) return true;

    try {
      const bookingResp = await fetchInternalJson<{ success?: boolean; booking?: any }>(
        `${this.bookingBaseUrl}/api/v1/bookings/internal/${encodeURIComponent(params.bookingId)}`
      );
      if (!bookingResp.ok || !bookingResp.data?.booking) {
        return !this.shouldEnforce();
      }
      const b = bookingResp.data.booking;
      if (String(b.customerId) === params.actorUserId) return true;
      if (b.labOwnerUserId && String(b.labOwnerUserId) === params.actorUserId) return true;
      if (b.labId && String(b.labId) === params.actorUserId) return true;

      if (params.actorRole === 'LAB' && this.directoryBaseUrl && b.labId) {
        const actorRes = await fetchInternalJson<{ success?: boolean; lab?: any }>(
          `${this.directoryBaseUrl}/api/v1/directory/internal/actor-summary/${encodeURIComponent(params.actorUserId)}`
        ).catch(() => null);
        if (actorRes?.ok && actorRes.data?.lab?.id && String(actorRes.data.lab.id) === String(b.labId)) {
          return true;
        }
      }
      return false;
    } catch {
      return !this.shouldEnforce();
    }
  }

  async resolveActorLabProfileId(actorUserId: string): Promise<string | null> {
    if (!this.directoryBaseUrl || !UUID_REGEX.test(actorUserId)) return null;
    try {
      const actorRes = await fetchInternalJson<{ success?: boolean; lab?: any }>(
        `${this.directoryBaseUrl}/api/v1/directory/internal/actor-summary/${encodeURIComponent(actorUserId)}`
      );
      if (actorRes.ok && actorRes.data?.lab?.id && UUID_REGEX.test(String(actorRes.data.lab.id))) {
        return String(actorRes.data.lab.id);
      }
      return null;
    } catch {
      return null;
    }
  }
}
