import { identityConfig, isDevOtpBypassEnabled } from '../config';

export interface SmsDispatchResult {
  delivered: boolean;
  provider: string;
  messageId?: string;
  endpoint?: string;
}

export interface SmsTransport {
  sendOtpSms(phone: string, otp: string, purpose: string): Promise<SmsDispatchResult>;
}

export interface BlackSmsSendOptions {
  apiKey: string;
  senderId: string;
  baseUrl: string;
  phone: string;
  otp: string;
  templateId?: string;
  route?: string;
}

export function normalizeIndianPhone10(rawPhone: string): string {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  if (digits.length >= 10) return digits.slice(-10);
  return digits;
}

/**
 * Resolves BlackSMS endpoint:
 * - Explicit `/sms`, `/dlt-sms`, or `/quick-sms` suffixes are preserved.
 * - Legacy `https://blacksms.in/api` values normalize cleanly to `https://blacksms.in`.
 * - Routes to `/dlt-sms` when `templateId` is provided, otherwise `/sms`.
 */
export function resolveBlackSmsEndpoint(baseUrl: string, templateId?: string): string {
  const raw = (baseUrl || 'https://blacksms.in').trim().replace(/\/+$/, '');
  if (/\/(dlt-sms|quick-sms|sms)$/i.test(raw)) {
    return raw;
  }
  const normalizedBase = raw.replace(/\/api(?:\/send)?$/i, '');
  return `${normalizedBase}/${templateId?.trim() ? 'dlt-sms' : 'sms'}`;
}

export function buildBlackSmsPayload(opts: BlackSmsSendOptions): { endpoint: string; payload: Record<string, unknown> } {
  const cleanTemplateId = opts.templateId?.trim() || '';
  const endpoint = resolveBlackSmsEndpoint(opts.baseUrl, cleanTemplateId);
  const numbers = normalizeIndianPhone10(opts.phone);
  const parsedRoute = opts.route?.trim() ? Number(opts.route.trim()) : NaN;

  const payload: Record<string, unknown> = cleanTemplateId
    ? {
        sender_id: opts.senderId.trim(),
        message_id: cleanTemplateId,
        numbers,
        variables_values: opts.otp,
      }
    : {
        sender_id: opts.senderId.trim(),
        variables_values: opts.otp,
        numbers,
      };

  if (Number.isInteger(parsedRoute) && parsedRoute >= 1 && parsedRoute <= 9) {
    payload.route = parsedRoute;
  }

  return { endpoint, payload };
}

/**
 * Production BlackSMS gateway transport (supports `/sms` and `/dlt-sms`; never logs secrets).
 */
export class BlackSmsTransport implements SmsTransport {
  constructor(private readonly overrides: Partial<Omit<BlackSmsSendOptions, 'phone' | 'otp'>> = {}) {}

  async sendOtpSms(phone: string, otp: string, purpose: string): Promise<SmsDispatchResult> {
    // Allow non-production UI/UX testing without external SMS credits only when DEV_OTP_BYPASS=true
    if (this.overrides.apiKey === undefined && isDevOtpBypassEnabled()) {
      const normalizedPhone = normalizeIndianPhone10(phone);
      console.log(`[DEV OTP BYPASS] purpose=${purpose} phone=+91${normalizedPhone} otp=${otp}`);
      return {
        delivered: true,
        provider: 'dev-bypass',
        messageId: 'dev-bypass',
      };
    }

    const apiKey = (this.overrides.apiKey ?? identityConfig.blacksmsApiKey).trim();
    const senderId = (this.overrides.senderId ?? identityConfig.blacksmsSenderId).trim();
    const baseUrl = (this.overrides.baseUrl ?? identityConfig.blacksmsBaseUrl).trim();
    const templateId = (this.overrides.templateId ?? identityConfig.blacksmsTemplateId).trim();
    const route = (this.overrides.route ?? identityConfig.blacksmsRoute).trim();

    if (!apiKey) {
      const err: any = new Error('SMS provider (BLACKSMS_API_KEY) is not configured.');
      err.statusCode = 503;
      throw err;
    }

    const { endpoint, payload } = buildBlackSmsPayload({
      apiKey,
      senderId,
      baseUrl,
      phone,
      otp,
      templateId,
      route,
    });

    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: apiKey,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10_000),
    });

    const rawText = await resp.text().catch(() => '');
    let json: any = {};
    try {
      json = rawText ? JSON.parse(rawText) : {};
    } catch {
      json = {};
    }

    const explicitFailure =
      json?.success === false ||
      json?.return === false ||
      String(json?.status || '').toLowerCase() === 'error' ||
      String(json?.status || '').toLowerCase() === 'false';

    if (!resp.ok || explicitFailure) {
      const gatewayMsg =
        typeof json?.message === 'string' && json.message.trim() ? json.message.trim() : `HTTP ${resp.status}`;
      const err: any = new Error(`SMS gateway returned failure: ${gatewayMsg}`);
      err.statusCode = 502;
      throw err;
    }

    return {
      delivered: true,
      provider: 'blacksms',
      messageId: String(json?.message_id || json?.request_id || json?.messageId || 'blacksms'),
      endpoint,
    };
  }
}

let activeTransport: SmsTransport = new BlackSmsTransport();

export function setSmsTransport(transport: SmsTransport): void {
  activeTransport = transport;
}

export function getSmsTransport(): SmsTransport {
  return activeTransport;
}
