import assert from 'node:assert/strict';
import http from 'node:http';
import { PrismaClient, UserRole } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';
import { createIdentityApp } from '../src/app';
import { setSmsTransport } from '../src/services/smsService';
import { getBcryptCost, hashSecret, verifySecret } from '../src/utils/passwordSecurity';

process.env.DATABASE_URL =
  process.env.DATABASE_URL || 'postgresql://svc_identity:vitlojas_identity_dev_pw@127.0.0.1:5432/db_identity?schema=public';
process.env.REDIS_URL = process.env.REDIS_URL || 'redis://:vitlojas_redis_dev_pw@127.0.0.1:6379';

async function httpJson(
  baseUrl: string,
  method: string,
  urlPath: string,
  body?: Record<string, unknown>,
  headers: Record<string, string> = {}
): Promise<{ status: number; json: any }> {
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

async function run() {
  console.log('\n=== STEP 2: IDENTITY SERVICE TESTS (POSTGRES + REDIS + RBAC) ===\n');

  // 1. Unit: Bcrypt Cost >= 12 + Verification
  const hashed = await hashSecret('VitlojasAdmin#2026');
  assert.ok((getBcryptCost(hashed) || 0) >= 12, 'Bcrypt cost must be >= 12');
  assert.equal((await verifySecret('VitlojasAdmin#2026', hashed)).isValid, true);
  assert.equal((await verifySecret('wrong-pass', hashed)).isValid, false);
  console.log('  ✓ PASS: Password hashing uses bcrypt cost >= 12 with constant-time check');

  // Capture OTPs strictly through injected test SmsTransport (never via HTTP response)
  const otpSink = new Map<string, string>();
  setSmsTransport({
    async sendOtpSms(phone, otp) {
      otpSink.set(phone, otp);
      return { delivered: true, provider: 'test-sms-sink' };
    },
  });

  const prisma = new PrismaClient();
  const ctx = createIdentityApp(prisma);
  await ctx.redis.connect();

  const server = http.createServer(ctx.app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as any;
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  const createdUserIds: string[] = [];
  const testPhones: string[] = [];
  const countersBefore = await prisma.idCounter.findMany();
  const randSuffix = Math.floor(100000 + Math.random() * 899999);
  const custPhone = `98${String(randSuffix).slice(0, 6)}01`;
  const provPhone = `98${String(randSuffix).slice(0, 6)}02`;
  const labPhone = `98${String(randSuffix).slice(0, 6)}03`;
  const adminEmail = `test-admin-${uuidv4().slice(0, 8)}@vitlojas.com`;
  testPhones.push(custPhone, provPhone, labPhone);

  try {
    // 2. Customer OTP Registration + Atomic CarePulse ID + Outbox
    const badReg = await httpJson(baseUrl, 'POST', '/api/v1/auth/register/customer', {
      email: 'notgmail@yahoo.com',
      phone: custPhone,
    });
    assert.equal(badReg.status, 400);

    const otpSend = await httpJson(baseUrl, 'POST', '/api/v1/auth/register/send-phone-otp', { phone: custPhone });
    assert.equal(otpSend.status, 200);
    assert.equal((otpSend.json as any).devOtp, undefined, 'Never leak OTP in response JSON');
    const custRegOtp = otpSink.get(custPhone)!;
    assert.match(custRegOtp, /^\d{6}$/);

    // Resend cooldown must block immediate second send
    const cooldownRes = await httpJson(baseUrl, 'POST', '/api/v1/auth/register/send-phone-otp', { phone: custPhone });
    assert.equal(cooldownRes.status, 429);

    const otpVer = await httpJson(baseUrl, 'POST', '/api/v1/auth/register/verify-phone-otp', {
      phone: custPhone,
      otp: custRegOtp,
    });
    assert.equal(otpVer.status, 200);
    const verToken = otpVer.json.phoneVerificationToken;
    assert.ok(verToken);

    const custReg = await httpJson(baseUrl, 'POST', '/api/v1/auth/register/customer', {
      email: `cust.${uuidv4().slice(0, 8)}@gmail.com`,
      phone: custPhone,
      fullName: 'Test Customer',
      phoneVerificationToken: verToken,
    });
    assert.equal(custReg.status, 201);
    assert.ok(custReg.json.token && custReg.json.refreshToken);
    assert.ok(String(custReg.json.user.carePulseId).startsWith('CP-CUS-'));
    createdUserIds.push(custReg.json.user.id);

    // 3. Mandatory Partner Photo Enforcement & Provider / Lab / Clinic Registration
    for (const [role, phone, endpoint, prefix, photoPayload] of [
      [UserRole.PROVIDER, provPhone, '/api/v1/auth/register/provider', 'CP-PRV-', { profilePhotoDocId: uuidv4() }],
      [UserRole.LAB, labPhone, '/api/v1/auth/register/lab', 'CP-LAB-', { ownerPhotoDocId: uuidv4() }],
    ] as const) {
      await httpJson(baseUrl, 'POST', '/api/v1/auth/register/send-phone-otp', { phone });
      const missingPhotoRes = await httpJson(baseUrl, 'POST', endpoint, {
        email: `${role.toLowerCase()}.nophoto.${uuidv4().slice(0, 8)}@gmail.com`,
        phone,
        phoneOtp: otpSink.get(phone),
      });
      assert.equal(missingPhotoRes.status, 400, `${role} registration without photo must be rejected`);

      const regRes = await httpJson(baseUrl, 'POST', endpoint, {
        email: `${role.toLowerCase()}.${uuidv4().slice(0, 8)}@gmail.com`,
        phone,
        phoneOtp: otpSink.get(phone),
        ...photoPayload,
      });
      assert.equal(regRes.status, 201);
      assert.equal(regRes.json.user.role, role);
      assert.ok(String(regRes.json.user.carePulseId).startsWith(prefix));
      createdUserIds.push(regRes.json.user.id);
    }

    const clinicMissingPhotoRes = await httpJson(baseUrl, 'POST', '/api/v1/auth/register/clinic', {
      email: `clinic.nophoto.${uuidv4().slice(0, 8)}@gmail.com`,
      phone: `+919826${Math.floor(100000 + Math.random() * 899999)}`,
      phoneOtp: '000000',
    });
    assert.equal(clinicMissingPhotoRes.status, 400, 'CLINIC registration without photo must be rejected');

    const outboxCnt = await prisma.outboxEvent.count({
      where: { aggregateId: { in: createdUserIds }, eventType: 'identity.user.registered' },
    });
    assert.equal(outboxCnt, 3);
    console.log('  ✓ PASS: Customer, Provider, Lab OTP registration + atomic IDs + Outbox events verified');

    // 4. Phone OTP Login + expectedRole Enforcement + Refresh Rotation + Logout-All tokenVersion
    const sendLogin = await httpJson(baseUrl, 'POST', '/api/v1/auth/login/send-otp', {
      phone: custPhone,
      expectedRole: 'PROVIDER',
    });
    assert.equal(sendLogin.status, 400, 'Wrong expectedRole must be rejected');

    const sendLoginOk = await httpJson(baseUrl, 'POST', '/api/v1/auth/login/send-otp', {
      phone: custPhone,
      expectedRole: 'CUSTOMER',
    });
    assert.equal(sendLoginOk.status, 200);

    const loginRes = await httpJson(baseUrl, 'POST', '/api/v1/auth/login/verify-otp', {
      phone: custPhone,
      otp: otpSink.get(custPhone),
      expectedRole: 'CUSTOMER',
    });
    assert.equal(loginRes.status, 200);
    const access1 = loginRes.json.accessToken;
    const refresh1 = loginRes.json.refreshToken;

    const refreshRes = await httpJson(baseUrl, 'POST', '/api/v1/auth/refresh', { refreshToken: refresh1 });
    assert.equal(refreshRes.status, 200);
    const access2 = refreshRes.json.accessToken;
    const refresh2 = refreshRes.json.refreshToken;
    assert.notEqual(refresh1, refresh2);

    // Replay old single-use refresh token must fail
    const replayRefresh = await httpJson(baseUrl, 'POST', '/api/v1/auth/refresh', { refreshToken: refresh1 });
    assert.equal(replayRefresh.status, 401);

    // Active sessions & Logout-All
    const sessionsRes = await httpJson(baseUrl, 'GET', '/api/v1/auth/sessions', undefined, {
      Authorization: `Bearer ${access2}`,
    });
    assert.equal(sessionsRes.status, 200);
    assert.ok(sessionsRes.json.activeSessionsCount >= 1);

    const logoutAllRes = await httpJson(baseUrl, 'POST', '/api/v1/auth/logout-all', undefined, {
      Authorization: `Bearer ${access2}`,
    });
    assert.equal(logoutAllRes.status, 200);

    // Old access token must now fail immediately due to tokenVersion increment
    const afterLogoutAll = await httpJson(baseUrl, 'GET', '/api/v1/auth/me', undefined, {
      Authorization: `Bearer ${access1}`,
    });
    assert.equal(afterLogoutAll.status, 401);

    // Old refresh token from before logout-all must also fail
    const staleRefresh = await httpJson(baseUrl, 'POST', '/api/v1/auth/refresh', { refreshToken: refresh2 });
    assert.equal(staleRefresh.status, 401);
    console.log('  ✓ PASS: Phone OTP login, refresh rotation, replay block, and logout-all tokenVersion invalidation verified');

    // 5. Admin Password Login + Brute-Force Lockout + RBAC Block/Unblock + AuditLog
    const adminPasswordHash = await hashSecret('StrongAdmin!2026');
    const adminUser = await prisma.user.create({
      data: {
        email: adminEmail,
        carePulseId: `CP-ADM-T${uuidv4().slice(0, 4)}`,
        role: UserRole.ADMIN,
        verificationStatus: 'VERIFIED',
        isActive: true,
        isEmailVerified: true,
        passwordHash: adminPasswordHash,
      },
    });
    createdUserIds.push(adminUser.id);

    // Customer cannot login by password
    const custPassAttempt = await httpJson(baseUrl, 'POST', '/api/v1/auth/login', {
      email: custReg.json.user.email,
      password: 'Password123',
    });
    assert.equal(custPassAttempt.status, 400);

    // Trigger 5 failed Admin password attempts -> lockout 429
    for (let i = 0; i < 5; i++) {
      const failLogin = await httpJson(baseUrl, 'POST', '/api/v1/auth/login', {
        email: adminEmail,
        password: 'wrong-password',
      });
      assert.equal(failLogin.status, 401);
    }
    const lockedOut = await httpJson(baseUrl, 'POST', '/api/v1/auth/login', {
      email: adminEmail,
      password: 'StrongAdmin!2026',
    });
    assert.equal(lockedOut.status, 429);
    await ctx.otpService.clearAuthFailures(`admin:${adminEmail}`);

    const adminLoginOk = await httpJson(baseUrl, 'POST', '/api/v1/auth/login', {
      email: adminEmail,
      password: 'StrongAdmin!2026',
    });
    assert.equal(adminLoginOk.status, 200);
    const adminToken = adminLoginOk.json.accessToken;

    // RBAC: Provider cannot call admin block endpoint (403)
    const providerToken = (
      await ctx.tokenService.issueTokenPair({
        id: createdUserIds[1],
        role: UserRole.PROVIDER,
        email: 'p@gmail.com',
        tokenVersion: 0,
      })
    ).accessToken;
    const forbiddenBlock = await httpJson(
      baseUrl,
      'PATCH',
      `/api/v1/auth/admin/users/${createdUserIds[0]}/block`,
      { reason: 'Unauthorized attempt' },
      { Authorization: `Bearer ${providerToken}` }
    );
    assert.equal(forbiddenBlock.status, 403);

    // Admin blocks Customer -> AuditLog written + OutboxEvent written + Customer rejected 403
    const blockOk = await httpJson(
      baseUrl,
      'PATCH',
      `/api/v1/auth/admin/users/${createdUserIds[0]}/block`,
      { reason: 'Verification dispute test' },
      { Authorization: `Bearer ${adminToken}` }
    );
    assert.equal(blockOk.status, 200);

    const blockedAccess = await httpJson(baseUrl, 'GET', '/api/v1/auth/me', undefined, {
      Authorization: `Bearer ${
        (
          await ctx.tokenService.issueTokenPair({
            id: createdUserIds[0],
            role: UserRole.CUSTOMER,
            email: custReg.json.user.email,
            tokenVersion: blockOk.json.user.tokenVersion ?? 1,
          })
        ).accessToken
      }`,
    });
    assert.equal(blockedAccess.status, 403);

    const auditCount = await prisma.auditLog.count({
      where: { adminId: adminUser.id, targetUserId: createdUserIds[0], action: 'BLOCK' },
    });
    assert.equal(auditCount, 1);
    console.log('  ✓ PASS: Admin bcrypt login, 5-failure lockout, RBAC (403), and AuditLog persistence verified');

    // 6. Redis Failure Resilience: /me falls back to PostgreSQL, OTP fails closed (503)
    await ctx.redis.disconnect();
    const meDuringRedisDown = await httpJson(baseUrl, 'GET', '/api/v1/auth/me', undefined, {
      Authorization: `Bearer ${adminToken}`,
    });
    assert.equal(meDuringRedisDown.status, 200);

    const otpDuringRedisDown = await httpJson(baseUrl, 'POST', '/api/v1/auth/login/send-otp', {
      phone: labPhone,
    });
    assert.equal(otpDuringRedisDown.status, 503);
    console.log('  ✓ PASS: Redis outage degrades safely (Postgres auth fallback passes; OTP fails closed 503)');

    // 7. Compatibility & Security Hardening: email OTP disabled, password auth retired (410), verify-self guard, deactivate-account & invites
    await ctx.redis.connect().catch(() => {});
    const emailOtpDisabled = await httpJson(baseUrl, 'POST', '/api/v1/auth/register/send-email-otp', {
      email: 'test@gmail.com',
    });
    assert.equal(emailOtpDisabled.status, 400);
    assert.equal(emailOtpDisabled.json.code, 'EMAIL_OTP_DISABLED');

    const retiredPwd = await httpJson(baseUrl, 'POST', '/api/v1/auth/forgot-password', { email: adminEmail });
    assert.equal(retiredPwd.status, 410);
    assert.equal(retiredPwd.json.code, 'PASSWORD_AUTH_RETIRED');

    // Re-activate or create clean test customer to verify verify-self guard + deactivate-account session revocation + invites
    const cust2Phone = `94${Math.floor(10000000 + Math.random() * 89999999)}`;
    testPhones.push(cust2Phone);
    await httpJson(baseUrl, 'POST', '/api/v1/auth/register/send-phone-otp', { phone: cust2Phone });
    const cust2Reg = await httpJson(baseUrl, 'POST', '/api/v1/auth/register/customer', {
      phone: cust2Phone,
      email: `cust_deact_${uuidv4().slice(0, 6)}@gmail.com`,
      phoneOtp: otpSink.get(cust2Phone),
      fullName: 'Deactivate Test User',
    });
    assert.equal(cust2Reg.status, 201);
    createdUserIds.push(cust2Reg.json.user.id);
    const cust2Token = cust2Reg.json.token;

    const custVerifySelf = await httpJson(baseUrl, 'POST', '/api/v1/auth/verify-self', {}, { Authorization: `Bearer ${cust2Token}` });
    assert.equal(custVerifySelf.status, 403);

    const inviteRes = await httpJson(baseUrl, 'GET', '/api/v1/invites/my-info', undefined, { Authorization: `Bearer ${cust2Token}` });
    assert.equal(inviteRes.status, 200);
    assert.ok(inviteRes.json.data.referralCode);

    const valInvite = await httpJson(baseUrl, 'GET', `/api/v1/invites/validate/${inviteRes.json.data.referralCode}`);
    assert.equal(valInvite.status, 200);
    assert.equal(valInvite.json.valid, true);

    const deactRes = await httpJson(baseUrl, 'POST', '/api/v1/auth/deactivate-account', {}, { Authorization: `Bearer ${cust2Token}` });
    assert.equal(deactRes.status, 200);

    const revAfterDeact = await httpJson(baseUrl, 'GET', '/api/v1/auth/me', undefined, { Authorization: `Bearer ${cust2Token}` });
    assert.equal(revAfterDeact.status, 401);
    console.log('  ✓ PASS: Identity email-OTP 400, password 410, verify-self 403, invites & deactivate-account revocation verified');

    // 8. Account Deletion: public OTP request/confirm + active-booking block + authenticated delete-account tombstoning
    const delPhone = `93${Math.floor(10000000 + Math.random() * 89999999)}`;
    testPhones.push(delPhone);
    const delUser = await prisma.user.create({
      data: {
        carePulseId: `CP-DEL-${uuidv4().slice(0, 6).toUpperCase()}`,
        email: `del_${uuidv4().slice(0, 6)}@gmail.com`,
        phone: delPhone,
        role: UserRole.CUSTOMER,
        verificationStatus: 'VERIFIED',
        isActive: true,
        isPhoneVerified: true,
      },
    });
    createdUserIds.push(delUser.id);
    const delToken = (
      await ctx.tokenService.issueTokenPair({
        id: delUser.id,
        role: UserRole.CUSTOMER,
        email: delUser.email,
        tokenVersion: 0,
      })
    ).accessToken;

    const pubDelReq = await httpJson(baseUrl, 'POST', '/api/v1/auth/public-deletion-request', { identifier: delPhone });
    assert.equal(pubDelReq.status, 200);
    const delOtp = otpSink.get(delPhone);
    assert.ok(delOtp && /^\d{6}$/.test(delOtp), 'Expected ACCOUNT_DELETION OTP');

    const badOtpConfirm = await httpJson(baseUrl, 'POST', '/api/v1/auth/public-deletion-confirm', {
      identifier: delPhone,
      otp: delOtp === '000000' ? '999999' : '000000',
    });
    assert.equal(badOtpConfirm.status, 400);

    // Mock booking service returning active booking -> must block deletion cleanly
    let mockActiveCount = 1;
    const prevBookingUrl = process.env.BOOKING_SERVICE_URL;
    const mockBookCountSrv = http.createServer((_req, res) => {
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ success: true, activeCount: mockActiveCount }));
    });
    await new Promise<void>((r) => mockBookCountSrv.listen(0, '127.0.0.1', r));
    process.env.BOOKING_SERVICE_URL = `http://127.0.0.1:${(mockBookCountSrv.address() as any).port}`;

    try {
      const blockedByActive = await httpJson(baseUrl, 'POST', '/api/v1/auth/public-deletion-confirm', {
        identifier: delPhone,
        otp: delOtp,
      });
      assert.equal(blockedByActive.status, 400);

      // Re-issue OTP since verifyPhoneOtp consumed/checked or keep fresh for valid confirm
      await ctx.redis.getClient()?.del(`vitlojas:otp:cooldown:ACCOUNT_DELETION:${delPhone}`).catch(() => {});
      const pubDelReqRetry = await httpJson(baseUrl, 'POST', '/api/v1/auth/public-deletion-request', { identifier: delPhone });
      assert.equal(pubDelReqRetry.status, 200);
      const delOtpValid = otpSink.get(delPhone)!;

      mockActiveCount = 0;
      const okConfirmDel = await httpJson(baseUrl, 'POST', '/api/v1/auth/public-deletion-confirm', {
        identifier: delPhone,
        otp: delOtpValid,
      });
      assert.equal(okConfirmDel.status, 200);
      assert.ok(okConfirmDel.json.referenceId);

      const tombstoned = await prisma.user.findUnique({ where: { id: delUser.id } });
      assert.equal(tombstoned?.isDeleted, true);
      assert.ok(String(tombstoned?.phone || '').startsWith('del_'), 'Phone PII must be anonymized');
      assert.ok(String(tombstoned?.email || '').endsWith('@deleted.vitlojas.com'), 'Email PII must be anonymized');
      assert.equal(tombstoned?.carePulseId, delUser.carePulseId, 'Ledger CarePulse ID must be preserved');

      const revokedDelToken = await httpJson(baseUrl, 'GET', '/api/v1/auth/me', undefined, {
        Authorization: `Bearer ${delToken}`,
      });
      assert.equal(revokedDelToken.status, 401);

      // Authenticated DELETE /delete-account flow (blocked when active booking exists, succeeds when clear)
      const delPhone2 = `92${Math.floor(10000000 + Math.random() * 89999999)}`;
      testPhones.push(delPhone2);
      const delUser2 = await prisma.user.create({
        data: {
          carePulseId: `CP-DEL2-${uuidv4().slice(0, 6).toUpperCase()}`,
          email: `del2_${uuidv4().slice(0, 6)}@gmail.com`,
          phone: delPhone2,
          role: UserRole.CUSTOMER,
          verificationStatus: 'VERIFIED',
          isActive: true,
          isPhoneVerified: true,
        },
      });
      createdUserIds.push(delUser2.id);
      const delToken2 = (
        await ctx.tokenService.issueTokenPair({
          id: delUser2.id,
          role: UserRole.CUSTOMER,
          email: delUser2.email,
          tokenVersion: 0,
        })
      ).accessToken;

      mockActiveCount = 1;
      const blockedDel2 = await httpJson(
        baseUrl,
        'DELETE',
        '/api/v1/auth/delete-account',
        { reason: 'Blocked by active visit' },
        { Authorization: `Bearer ${delToken2}` }
      );
      assert.equal(blockedDel2.status, 400);

      mockActiveCount = 0;
      const confirmDel2 = await httpJson(
        baseUrl,
        'DELETE',
        '/api/v1/auth/delete-account',
        { reason: 'No longer needed' },
        { Authorization: `Bearer ${delToken2}` }
      );
      assert.equal(confirmDel2.status, 200);
      assert.ok(confirmDel2.json.referenceId);
      const tomb2 = await prisma.user.findUnique({ where: { id: delUser2.id } });
      assert.equal(tomb2?.isDeleted, true);
      console.log('  ✓ PASS: Public & authenticated OTP account deletion, active-booking guard (400), PII tombstoning & session revocation verified');
    } finally {
      mockBookCountSrv.close();
      if (prevBookingUrl === undefined) delete process.env.BOOKING_SERVICE_URL;
      else process.env.BOOKING_SERVICE_URL = prevBookingUrl;
    }
  } finally {
    await ctx.redis.connect().catch(() => {});
    const redisRaw = ctx.redis.getClient();
    if (redisRaw) {
      for (const p of testPhones) {
        await redisRaw.del([
          `vitlojas:otp:PHONE_REGISTRATION:${p}`,
          `vitlojas:otp:PHONE_LOGIN:${p}`,
          `vitlojas:otp:ACCOUNT_DELETION:${p}`,
          `vitlojas:auth_fail:phone:${p}`,
        ]).catch(() => {});
      }
      await redisRaw.del(`vitlojas:auth_fail:admin:${adminEmail}`).catch(() => {});
      for (const uid of createdUserIds) {
        const sKeys = await redisRaw.keys(`vitlojas:auth:*:${uid}`).catch(() => []);
        if (sKeys.length > 0) await redisRaw.del(sKeys).catch(() => {});
      }
    }
    if (createdUserIds.length > 0) {
      await prisma.auditLog.deleteMany({ where: { OR: [{ adminId: { in: createdUserIds } }, { targetUserId: { in: createdUserIds } }] } });
      await prisma.invite.deleteMany({ where: { invitedUserId: { in: createdUserIds } } });
      await prisma.outboxEvent.deleteMany({ where: { aggregateId: { in: createdUserIds } } });
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    for (const c of countersBefore) {
      await prisma.idCounter.update({ where: { key: c.key }, data: { seq: c.seq } }).catch(() => {});
    }
    server.close();
    await ctx.redis.disconnect();
    await prisma.$disconnect();
  }

  console.log('\n====================================================================');
  console.log(' STEP 2 TEST SUMMARY: ALL IDENTITY SERVICE TESTS PASSED');
  console.log('====================================================================\n');
}

run().catch((err) => {
  console.error('[Step 2 Test Failure]:', err);
  process.exit(1);
});
