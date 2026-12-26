import assert from 'node:assert/strict';
import {
  isDevOtpBypassEnabled,
  resolveDevOtpCode,
  validateIdentityProductionConfig,
} from '../src/config';
import { AuthController } from '../src/controllers/authController';
import { OtpService } from '../src/services/otpService';
import { BlackSmsTransport, setSmsTransport } from '../src/services/smsService';

function createMemoryRedisStore() {
  const store = new Map<string, string>();
  const mockClient = {
    async get(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    async setEx(key: string, _ttl: number, value: string) {
      store.set(key, value);
    },
    async del(key: string) {
      store.delete(key);
    },
  };
  return {
    store,
    redisStore: {
      getClient: () => mockClient,
      safeGet: async (k: string) => mockClient.get(k),
      safeIncrWithTtl: async () => 1,
      safeDel: async (k: string) => mockClient.del(k),
    } as any,
  };
}

function makeMockRes() {
  return {
    statusCode: 200,
    payload: null as any,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(body: any) {
      this.payload = body;
      return this;
    },
  };
}

async function run() {
  console.log('\n=== DEV OTP BYPASS & PRODUCTION GUARD TESTS ===\n');

  const prevNodeEnv = process.env.NODE_ENV;
  const prevBypass = process.env.DEV_OTP_BYPASS;
  const prevCode = process.env.DEV_OTP_CODE;

  try {
    // 1. Env helpers strictly block production
    assert.equal(isDevOtpBypassEnabled({ NODE_ENV: 'development', DEV_OTP_BYPASS: 'true' }), true);
    assert.equal(isDevOtpBypassEnabled({ NODE_ENV: 'development', DEV_OTP_BYPASS: 'false' }), false);
    assert.equal(isDevOtpBypassEnabled({ NODE_ENV: 'production', DEV_OTP_BYPASS: 'true' }), false);

    assert.equal(resolveDevOtpCode({ NODE_ENV: 'development', DEV_OTP_BYPASS: 'true', DEV_OTP_CODE: '123456' }), '123456');
    assert.equal(resolveDevOtpCode({ NODE_ENV: 'development', DEV_OTP_BYPASS: 'true', DEV_OTP_CODE: '12ab' }), undefined);
    assert.equal(resolveDevOtpCode({ NODE_ENV: 'production', DEV_OTP_BYPASS: 'true', DEV_OTP_CODE: '123456' }), undefined);

    assert.throws(
      () =>
        validateIdentityProductionConfig({
          NODE_ENV: 'production',
          JWT_SECRET: '9f8e7d6c5b4a392817263544536271809f8e7d6c5b4a3928',
          INTERNAL_SERVICE_SECRET: '7c6b5a4938271605f4e3d2c1b0a98765',
          BLACKSMS_API_KEY: 'blacksms_live_token_12345',
          BLACKSMS_SENDER_ID: 'VITLJS',
          DEV_OTP_BYPASS: 'true',
        }),
      /DEV_OTP_BYPASS/
    );

    // 2. BlackSmsTransport bypasses SMS gateway ONLY in non-production with DEV_OTP_BYPASS=true
    const transport = new BlackSmsTransport();
    process.env.NODE_ENV = 'development';
    process.env.DEV_OTP_BYPASS = 'true';
    process.env.DEV_OTP_CODE = '123456';

    const devRes = await transport.sendOtpSms('9876543210', '123456', 'PHONE_LOGIN');
    assert.equal(devRes.delivered, true);
    assert.equal(devRes.provider, 'dev-bypass');

    // Production ignores DEV_OTP_BYPASS and requires BLACKSMS_API_KEY
    process.env.NODE_ENV = 'production';
    await assert.rejects(
      () => transport.sendOtpSms('9876543210', '123456', 'PHONE_LOGIN'),
      (err: any) => err?.statusCode === 503
    );

    // 3. OtpService + AuthController devOtp end-to-end (dev enabled vs disabled)
    process.env.NODE_ENV = 'development';
    process.env.DEV_OTP_BYPASS = 'true';
    process.env.DEV_OTP_CODE = '123456';
    setSmsTransport(new BlackSmsTransport());

    const { redisStore } = createMemoryRedisStore();
    const otpService = new OtpService(redisStore);

    const regSend = await otpService.sendPhoneOtp('9876500001', 'PHONE_REGISTRATION');
    assert.equal(regSend.delivered, true);
    assert.equal(regSend.provider, 'dev-bypass');
    assert.equal(regSend.devOtp, '123456');

    // Repeated dev send should not be blocked by 60s resend cooldown while testing UI
    const regResend = await otpService.sendPhoneOtp('9876500001', 'PHONE_REGISTRATION');
    assert.equal(regResend.devOtp, '123456');

    const regVerify = await otpService.verifyPhoneOtp('9876500001', '123456', 'PHONE_REGISTRATION');
    assert.equal(regVerify.verified, true);
    assert.ok(regVerify.verificationToken);

    // Mock AuthController endpoints for sendLoginOtp + sendRegisterPhoneOtp
    const fakePrisma = {
      user: {
        findFirst: async (args: any) => {
          if (args?.where?.isPhoneVerified) return null; // unregistered for signup test
          return { id: 'u-1', role: 'CUSTOMER', phone: '9876500002', isActive: true, isBlocked: false };
        },
      },
    } as any;
    const controller = new AuthController(fakePrisma, {} as any, otpService);

    const loginRes = makeMockRes();
    await controller.sendLoginOtp(
      { body: { phone: '9876500002' } } as any,
      loginRes as any,
      (err) => { throw err; }
    );
    assert.equal(loginRes.statusCode, 200);
    assert.equal(loginRes.payload.devOtp, '123456');
    assert.equal(loginRes.payload.provider, 'dev-bypass');

    const regCtrlRes = makeMockRes();
    await controller.sendRegisterPhoneOtp(
      { body: { phone: '9876500003' } } as any,
      regCtrlRes as any,
      (err) => { throw err; }
    );
    assert.equal(regCtrlRes.statusCode, 200);
    assert.equal(regCtrlRes.payload.devOtp, '123456');

    // When DEV_OTP_BYPASS is false, devOtp must NEVER be returned
    process.env.DEV_OTP_BYPASS = 'false';
    setSmsTransport({
      async sendOtpSms() {
        return { delivered: true, provider: 'mock-sms' };
      },
    });
    const nonBypassSend = await otpService.sendPhoneOtp('9876500004', 'PHONE_LOGIN');
    assert.equal(nonBypassSend.devOtp, undefined);

    console.log('  ✓ PASS: Dev OTP bypass, cooldown exemption, controller responses, and production guards verified\n');
  } finally {
    process.env.NODE_ENV = prevNodeEnv;
    process.env.DEV_OTP_BYPASS = prevBypass;
    process.env.DEV_OTP_CODE = prevCode;
  }
}

run().catch((err) => {
  console.error('[devOtpBypass.test failure]:', err);
  process.exit(1);
});
