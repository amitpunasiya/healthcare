import crypto from 'crypto';
import { identityConfig, isDevOtpBypassEnabled, resolveDevOtpCode } from '../config';
import { hashSecret, verifySecret } from '../utils/passwordSecurity';
import { IdentityRedisStore } from './redisStore';
import { getSmsTransport } from './smsService';

export type OtpPurpose = 'PHONE_LOGIN' | 'PHONE_REGISTRATION' | 'PHONE_CHANGE' | 'ACCOUNT_SELECTION' | 'ACCOUNT_DELETION';

interface OtpChallengeRecord {
  otpHash: string;
  attempts: number;
  lastSentAt: number;
  verified?: boolean;
  verificationToken?: string;
}

export class OtpService {
  constructor(private readonly redis: IdentityRedisStore) {}

  private challengeKey(purpose: OtpPurpose, identifier: string): string {
    return `vitlojas:otp:${purpose}:${identifier}`;
  }

  private verifiedTokenKey(purpose: OtpPurpose, identifier: string, token: string): string {
    return `vitlojas:otp_verified:${purpose}:${identifier}:${token}`;
  }

  private authFailureKey(identifier: string): string {
    return `vitlojas:auth_fail:${identifier}`;
  }

  async checkLoginLockout(identifier: string): Promise<{ locked: boolean; waitSeconds?: number }> {
    const raw = await this.redis.safeGet(this.authFailureKey(identifier));
    if (!raw) return { locked: false };
    const failures = Number(raw);
    if (failures >= 5) {
      return { locked: true, waitSeconds: 15 * 60 };
    }
    return { locked: false };
  }

  async recordAuthFailure(identifier: string): Promise<number> {
    return (await this.redis.safeIncrWithTtl(this.authFailureKey(identifier), 15 * 60)) || 0;
  }

  async clearAuthFailures(identifier: string): Promise<void> {
    await this.redis.safeDel(this.authFailureKey(identifier));
  }

  async sendPhoneOtp(
    phone: string,
    purpose: 'PHONE_LOGIN' | 'PHONE_REGISTRATION' | 'PHONE_CHANGE' | 'ACCOUNT_DELETION'
  ): Promise<{ delivered: boolean; provider: string; devOtp?: string }> {
    const client = this.redis.getClient();
    if (!client) {
      const err: any = new Error('OTP cache service (Redis) is temporarily unavailable.');
      err.statusCode = 503;
      throw err;
    }

    const devBypass = isDevOtpBypassEnabled();
    const key = this.challengeKey(purpose, phone);
    const existingRaw = await client.get(key);
    if (existingRaw && !devBypass) {
      const existing = JSON.parse(existingRaw) as OtpChallengeRecord;
      const elapsedSec = Math.floor((Date.now() - existing.lastSentAt) / 1000);
      if (elapsedSec < identityConfig.otpCooldownSeconds) {
        const err: any = new Error(`Please wait ${identityConfig.otpCooldownSeconds - elapsedSec} seconds before requesting a new OTP.`);
        err.statusCode = 429;
        err.waitSeconds = identityConfig.otpCooldownSeconds - elapsedSec;
        throw err;
      }
    }

    const otp = (devBypass ? resolveDevOtpCode() : undefined) || String(crypto.randomInt(100000, 1000000));
    const otpHash = await hashSecret(otp);
    const record: OtpChallengeRecord = {
      otpHash,
      attempts: 0,
      lastSentAt: Date.now(),
      verified: false,
    };

    // Deliver via configured real SMS transport before trusting OTP state
    const dispatchResult = await getSmsTransport().sendOtpSms(phone, otp, purpose);
    await client.setEx(key, identityConfig.otpTtlSeconds, JSON.stringify(record));

    return {
      delivered: dispatchResult.delivered,
      provider: dispatchResult.provider,
      ...(devBypass ? { devOtp: otp } : {}),
    };
  }

  async verifyPhoneOtp(
    phone: string,
    otp: string,
    purpose: 'PHONE_LOGIN' | 'PHONE_REGISTRATION' | 'PHONE_CHANGE' | 'ACCOUNT_DELETION'
  ): Promise<{ verified: boolean; verificationToken?: string; remainingAttempts?: number; message?: string; statusCode?: number }> {
    const client = this.redis.getClient();
    if (!client) {
      return { verified: false, statusCode: 503, message: 'OTP verification service unavailable.' };
    }

    const key = this.challengeKey(purpose, phone);
    const raw = await client.get(key);
    if (!raw) {
      return { verified: false, statusCode: 400, message: 'OTP expired or not found. Please request a new OTP.' };
    }

    const record = JSON.parse(raw) as OtpChallengeRecord;
    if (record.attempts >= identityConfig.maxOtpAttempts) {
      await client.del(key);
      return {
        verified: false,
        statusCode: 429,
        message: 'Maximum OTP verification attempts exceeded. Please request a new OTP.',
      };
    }

    const { isValid } = await verifySecret(String(otp).trim(), record.otpHash);
    if (!isValid) {
      record.attempts += 1;
      const remaining = identityConfig.maxOtpAttempts - record.attempts;
      if (remaining <= 0) {
        await client.del(key);
        return {
          verified: false,
          statusCode: 429,
          message: 'Maximum OTP verification attempts exceeded. Please request a new OTP.',
        };
      }
      await client.setEx(key, identityConfig.otpTtlSeconds, JSON.stringify(record));
      return {
        verified: false,
        statusCode: 400,
        remainingAttempts: remaining,
        message: `Invalid OTP. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
      };
    }

    await client.del(key);

    if (purpose === 'PHONE_REGISTRATION') {
      const verificationToken = `vlt_reg_${crypto.randomBytes(24).toString('hex')}`;
      await client.setEx(this.verifiedTokenKey(purpose, phone, verificationToken), identityConfig.otpTtlSeconds, 'verified');
      return { verified: true, verificationToken };
    }

    return { verified: true };
  }

  async consumeRegistrationVerification(
    phone: string,
    verificationToken?: string,
    fallbackOtp?: string
  ): Promise<{ verified: boolean; statusCode?: number; message?: string }> {
    const client = this.redis.getClient();
    if (!client) {
      return { verified: false, statusCode: 503, message: 'Verification service unavailable.' };
    }

    if (verificationToken) {
      const tKey = this.verifiedTokenKey('PHONE_REGISTRATION', phone, verificationToken);
      const val = await client.get(tKey);
      if (val === 'verified') {
        await client.del(tKey);
        return { verified: true };
      }
    }

    if (fallbackOtp) {
      const otpRes = await this.verifyPhoneOtp(phone, fallbackOtp, 'PHONE_REGISTRATION');
      if (otpRes.verified) {
        if (otpRes.verificationToken) {
          await client.del(this.verifiedTokenKey('PHONE_REGISTRATION', phone, otpRes.verificationToken));
        }
        return { verified: true };
      }
      return { verified: false, statusCode: otpRes.statusCode || 400, message: otpRes.message };
    }

    return {
      verified: false,
      statusCode: 400,
      message: 'Mobile number must be verified via Phone SMS OTP before completing registration.',
    };
  }
}
