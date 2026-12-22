import crypto from 'crypto';
import { paymentConfig } from '../config';
import { toNum } from '../services/cashSettlementService';

export const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function timingSafeHexEqual(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
  } catch {
    return false;
  }
}

export function getRazorpayVerificationSecret(): string {
  if (paymentConfig.razorpayKeySecret) return paymentConfig.razorpayKeySecret;
  if (paymentConfig.nodeEnv === 'production') {
    throw new Error('[payment-ledger-service] RAZORPAY_KEY_SECRET is required in production');
  }
  return 'rzp_test_dev_secret_key';
}

export function computeRazorpayOrderSignature(orderId: string, paymentId: string, secret = getRazorpayVerificationSecret()): string {
  return crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');
}

export function verifyRazorpayPaymentSignature(orderId: string, paymentId: string, signature: string): boolean {
  const secret = getRazorpayVerificationSecret();
  const expected = computeRazorpayOrderSignature(orderId, paymentId, secret);
  return timingSafeHexEqual(expected, String(signature || '').trim());
}

export function verifyRazorpayWebhookSignature(rawBody: string | Buffer, signature: string): boolean {
  const secret = paymentConfig.razorpayWebhookSecret || getRazorpayVerificationSecret();
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  return timingSafeHexEqual(expected, String(signature || '').trim());
}

export async function callInternalJson<T = any>(
  url: string,
  init: RequestInit = {}
): Promise<{ ok: boolean; status: number; data: T | null }> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(url, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        'x-internal-service-secret': paymentConfig.internalServiceSecret,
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

export async function fetchInternalBooking(bookingId: string) {
  return callInternalJson<{ success: boolean; booking?: any; message?: string }>(
    `${paymentConfig.bookingServiceUrl}/api/v1/bookings/internal/${encodeURIComponent(bookingId)}`
  );
}

export async function notifyBookingPaymentPaid(bookingId: string, gatewayOrderId: string, gatewayPaymentId: string) {
  return callInternalJson<{ success: boolean }>(
    `${paymentConfig.bookingServiceUrl}/api/v1/bookings/internal/${encodeURIComponent(bookingId)}/payment-status`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        paymentStatus: 'PAID',
        markPaid: true,
        gatewayOrderId,
        gatewayPaymentId,
      }),
    }
  );
}

export function serializePayment(p: any) {
  if (!p) return null;
  return {
    ...p,
    _id: p.id,
    amount: toNum(p.amount),
    baseFee: toNum(p.baseFee),
    homeCollectionFee: toNum(p.homeCollectionFee),
    platformFee: toNum(p.platformFee),
    platformCommission: toNum(p.platformCommission),
    providerAmount: toNum(p.providerAmount),
    commissionRate: toNum(p.commissionRate),
    commissionFixedAmount: toNum(p.commissionFixedAmount),
    taxAmount: toNum(p.taxAmount),
    discountFee: toNum(p.discountFee),
    totalAmount: toNum(p.totalAmount),
  };
}

export function serializeRefund(r: any) {
  if (!r) return null;
  return {
    ...r,
    _id: r.id,
    amount: toNum(r.amount),
  };
}
