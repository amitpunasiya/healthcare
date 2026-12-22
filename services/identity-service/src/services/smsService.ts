import { identityConfig } from '../config';

export interface SmsDispatchResult {
  delivered: boolean;
  provider: string;
  messageId?: string;
}

export interface SmsTransport {
  sendOtpSms(phone: string, otp: string, purpose: string): Promise<SmsDispatchResult>;
}

/**
 * Production BlackSMS gateway transport (no secrets logged).
 */
export class BlackSmsTransport implements SmsTransport {
  async sendOtpSms(phone: string, otp: string, purpose: string): Promise<SmsDispatchResult> {
    if (!identityConfig.blacksmsApiKey) {
      const err: any = new Error('SMS provider (BLACKSMS_API_KEY) is not configured.');
      err.statusCode = 503;
      throw err;
    }

    const body = JSON.stringify({
      sender_id: identityConfig.blacksmsSenderId,
      variables_values: otp,
      route: 'otp',
      numbers: phone,
      purpose,
    });

    const resp = await fetch(`${identityConfig.blacksmsBaseUrl}/send`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        authorization: identityConfig.blacksmsApiKey,
      },
      body,
    });

    if (!resp.ok) {
      const err: any = new Error(`SMS gateway returned HTTP ${resp.status}`);
      err.statusCode = 502;
      throw err;
    }

    const json: any = await resp.json().catch(() => ({}));
    return {
      delivered: true,
      provider: 'blacksms',
      messageId: json?.request_id || json?.messageId,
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
