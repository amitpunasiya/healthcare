import crypto from 'crypto';
import { BookingStatus } from '@prisma/client';
import { bookingConfig } from '../config';

export const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function toNum(val: unknown, fallback = 0): number {
  if (val === null || val === undefined) return fallback;
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

export function generateBookingNumber(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand = crypto.randomInt(1000, 9999);
  const tail = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `CP-${datePart}-${rand}${tail}`;
}

export function generateStartOtp(): string {
  return String(crypto.randomInt(1000, 9999));
}

export function todayISTDate(now: Date = new Date()): string {
  return now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

export function currentISTMinutes(now: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '0') % 24;
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  return hour * 60 + minute;
}

export function parseTimeSlotMinutes(rawTime: string): number | null {
  const trimmed = String(rawTime || '').trim();
  const m24 = trimmed.match(/^(\d{1,2}):(\d{2})$/);
  if (m24) {
    const h = Number(m24[1]);
    const min = Number(m24[2]);
    if (h >= 0 && h <= 23 && min >= 0 && min <= 59) return h * 60 + min;
    return null;
  }
  const m12 = trimmed.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (m12) {
    let h = Number(m12[1]);
    const min = Number(m12[2]);
    const period = m12[3].toUpperCase();
    if (h < 1 || h > 12 || min < 0 || min > 59) return null;
    if (period === 'PM' && h !== 12) h += 12;
    if (period === 'AM' && h === 12) h = 0;
    return h * 60 + min;
  }
  return null;
}

/**
 * Validates that bookingDate (YYYY-MM-DD) and startTime are not in the past in IST (Asia/Kolkata).
 */
export function validateBookingDateTimeIST(
  bookingDate: string,
  startTime: string,
  now: Date = new Date()
): { valid: true } | { valid: false; message: string } {
  const cleanDate = String(bookingDate || '').trim();
  const match = cleanDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) {
    return { valid: false, message: 'bookingDate must be a valid YYYY-MM-DD date.' };
  }
  const y = Number(match[1]);
  const mo = Number(match[2]);
  const d = Number(match[3]);
  const check = new Date(Date.UTC(y, mo - 1, d));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) {
    return { valid: false, message: 'bookingDate is not a valid calendar date.' };
  }

  const todayIst = todayISTDate(now);
  if (cleanDate < todayIst) {
    return { valid: false, message: 'Booking date cannot be in the past (IST).' };
  }

  const slotMinutes = parseTimeSlotMinutes(startTime);
  if (slotMinutes === null) {
    return { valid: false, message: 'timeSlot.startTime must be a valid time (HH:mm or h:mm AM/PM).' };
  }

  if (cleanDate === todayIst && slotMinutes <= currentISTMinutes(now)) {
    return { valid: false, message: 'Selected time slot has already passed today (IST). Please choose a future slot.' };
  }

  return { valid: true };
}

export function calculateDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (v: number) => (v * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export function formatDistanceLabel(meters: number): string {
  if (meters < 1000) return `${meters} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

export const ALLOWED_TRANSITIONS: Record<string, BookingStatus[]> = {
  REQUESTED: [BookingStatus.SEARCHING, BookingStatus.ACCEPTED, BookingStatus.ASSIGNED, BookingStatus.REJECTED, BookingStatus.CANCELLED, BookingStatus.NO_PROVIDER_FOUND],
  SEARCHING: [BookingStatus.ACCEPTED, BookingStatus.ASSIGNED, BookingStatus.REJECTED, BookingStatus.CANCELLED, BookingStatus.NO_PROVIDER_FOUND],
  PENDING: [BookingStatus.ACCEPTED, BookingStatus.ASSIGNED, BookingStatus.REJECTED, BookingStatus.CANCELLED],
  ACCEPTED: [BookingStatus.ON_THE_WAY, BookingStatus.IN_PROGRESS, BookingStatus.CANCELLED, BookingStatus.NO_SHOW],
  ASSIGNED: [BookingStatus.ON_THE_WAY, BookingStatus.ACCEPTED, BookingStatus.IN_PROGRESS, BookingStatus.SAMPLE_COLLECTED, BookingStatus.CANCELLED],
  ON_THE_WAY: [BookingStatus.IN_PROGRESS, BookingStatus.SAMPLE_COLLECTED, BookingStatus.CANCELLED],
  IN_PROGRESS: [BookingStatus.COMPLETED, BookingStatus.PAYMENT_PENDING, BookingStatus.SAMPLE_COLLECTED],
  SAMPLE_COLLECTED: [BookingStatus.REPORTS_PENDING, BookingStatus.COMPLETED, BookingStatus.PAYMENT_PENDING, BookingStatus.PAID],
  REPORTS_PENDING: [BookingStatus.COMPLETED, BookingStatus.PAYMENT_PENDING, BookingStatus.PAID],
  COMPLETED: [BookingStatus.PAYMENT_PENDING, BookingStatus.PAID],
  PAYMENT_PENDING: [BookingStatus.PAID],
  PAID: [],
  CANCELLED: [],
  REJECTED: [],
  NO_PROVIDER_FOUND: [],
  NO_SHOW: [],
};

export function serializeBooking(b: any, options?: { hideOtp?: boolean; hideFinancials?: boolean }) {
  if (!b) return null;
  const pricingObj = options?.hideFinancials
    ? undefined
    : {
        baseFee: toNum(b.baseFee),
        homeCollectionFee: toNum(b.homeCollectionFee),
        visitCharges: toNum(b.visitCharges),
        visitChargeType: b.visitChargeType,
        discountFee: toNum(b.discountFee),
        totalAmount: toNum(b.totalAmount),
        perVisitPrice: b.perVisitPrice != null ? toNum(b.perVisitPrice) : toNum(b.totalAmount),
        scheduledVisitsCount: b.scheduledVisitsCount ?? 1,
        discountPercent: toNum(b.discountPercent),
        platformFee: toNum(b.platformFee),
        platformCommission: toNum(b.platformCommission),
        providerAmount: toNum(b.providerAmount),
        commissionType: b.commissionType,
        commissionRate: toNum(b.commissionRate),
        commissionFixedAmount: toNum(b.commissionFixedAmount),
        couponCode: b.couponCode || null,
        couponDiscount: toNum(b.couponDiscount),
        couponAllocation: b.couponAllocation || 'CAREPULSE',
      };

  return {
    ...b,
    _id: b.id,
    baseFee: options?.hideFinancials ? undefined : toNum(b.baseFee),
    homeCollectionFee: options?.hideFinancials ? undefined : toNum(b.homeCollectionFee),
    visitCharges: options?.hideFinancials ? undefined : toNum(b.visitCharges),
    discountFee: options?.hideFinancials ? undefined : toNum(b.discountFee),
    totalAmount: options?.hideFinancials ? undefined : toNum(b.totalAmount),
    perVisitPrice: options?.hideFinancials ? undefined : b.perVisitPrice != null ? toNum(b.perVisitPrice) : null,
    discountPercent: options?.hideFinancials ? undefined : toNum(b.discountPercent),
    platformFee: options?.hideFinancials ? undefined : toNum(b.platformFee),
    platformCommission: options?.hideFinancials ? undefined : toNum(b.platformCommission),
    providerAmount: options?.hideFinancials ? undefined : toNum(b.providerAmount),
    couponDiscount: options?.hideFinancials ? undefined : toNum(b.couponDiscount),
    serviceOtp: options?.hideOtp ? undefined : b.serviceOtp,
    serviceOtpHash: undefined,
    digitalReports: Array.isArray(b.digitalReportsSnapshot) ? b.digitalReportsSnapshot : [],
    pricing: pricingObj,
    pricingRules: options?.hideFinancials ? undefined : b.pricingRules,
    timeSlot: {
      startTime: b.startTime,
      endTime: b.endTime,
    },
    items: Array.isArray(b.items)
      ? b.items.map((it: any) => ({
          ...it,
          _id: it.id,
          price: toNum(it.price),
          originalPrice: it.originalPrice != null ? toNum(it.originalPrice) : toNum(it.price),
          discountPercent: toNum(it.discountPercent),
        }))
      : [],
  };
}

export async function callInternalJson<T = any>(url: string, init: RequestInit = {}): Promise<{ ok: boolean; status: number; data: T | null }> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch(url, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        'x-internal-service-secret': bookingConfig.internalServiceSecret,
        ...(init.headers || {}),
      },
      signal: controller.signal,
    });
    clearTimeout(timer);
    const data = (await res.json().catch(() => null)) as T | null;
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 503, data: null };
  }
}

export async function fetchCatalogQuote(payload: {
  serviceId?: string;
  categoryId?: string;
  labId?: string;
  plan?: string;
  multiTestItems?: Array<{ serviceId: string }>;
  couponDiscount?: number;
  couponCode?: string;
}) {
  return callInternalJson<{ success: boolean; calculation?: any; message?: string }>(
    `${bookingConfig.catalogServiceUrl}/api/v1/pricing/internal/quote`,
    { method: 'POST', body: JSON.stringify(payload) }
  );
}

export async function fetchCatalogServicesByIds(ids: string[]) {
  return callInternalJson<{ success: boolean; services?: any[] }>(
    `${bookingConfig.catalogServiceUrl}/api/v1/services/internal/by-ids`,
    { method: 'POST', body: JSON.stringify({ ids }) }
  );
}

export async function redeemCouponInternal(payload: { couponCode: string; customerId: string; bookingId: string }) {
  return callInternalJson<{ success: boolean; message?: string }>(
    `${bookingConfig.catalogServiceUrl}/api/v1/coupons/internal/redeem`,
    { method: 'POST', body: JSON.stringify(payload) }
  );
}

export async function fetchPolicySnapshotFromCompliance(): Promise<Record<string, unknown>> {
  const res = await callInternalJson<{ success: boolean; snapshot?: Record<string, unknown> }>(
    `${bookingConfig.complianceServiceUrl}/api/v1/policies/internal/booking-snapshot`,
    { method: 'GET' }
  );
  if (res.ok && res.data?.snapshot) return res.data.snapshot;
  return {
    cancellationPolicyVersion: '1.0',
    refundPolicyVersion: '1.0',
    cancellationPolicyTitle: 'Cancellation Policy',
    summary: 'Free cancellation before provider acceptance. Clear charges apply after acceptance until provider arrival.',
    capturedAt: new Date().toISOString(),
  };
}
