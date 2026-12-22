import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import express from 'express';
import http from 'node:http';
import { z } from 'zod';
import { createGatewayApp } from '../src/app';
import { createRedisRateLimiter } from '../src/middlewares/rateLimiter';
import { validateBody } from '../src/proxy/httpProxy';

// Import Identity app via relative path to test live Gateway -> Identity HTTP integration
import { createIdentityApp } from '../../services/identity-service/src/app';
import { setSmsTransport } from '../../services/identity-service/src/services/smsService';

const uuidv4 = () => crypto.randomUUID();

process.env.DATABASE_URL =
  process.env.DATABASE_URL || 'postgresql://svc_identity:vitlojas_identity_dev_pw@127.0.0.1:5432/db_identity?schema=public';
process.env.REDIS_URL = process.env.REDIS_URL || 'redis://:vitlojas_redis_dev_pw@127.0.0.1:6379';

async function run() {
  console.log('\n=== STEP 3: API GATEWAY TESTS (AUTH, RBAC, REDIS RATE LIMIT, PROXY) ===\n');

  // 1. Unit: validateBody standardized error
  let nextCalled = false;
  const mockRes: any = { statusCode: 200, payload: null, status(c: number) { this.statusCode = c; return this; }, json(b: any) { this.payload = b; return this; } };
  validateBody(z.object({ phone: z.string().min(10) }))({ requestId: 'req-1', body: { phone: '123' } } as any, mockRes, () => { nextCalled = true; });
  assert.equal(nextCalled, false);
  assert.equal(mockRes.statusCode, 400);
  assert.equal(mockRes.payload.error, 'VALIDATION_ERROR');
  assert.equal(mockRes.payload.requestId, 'req-1');
  console.log('  ✓ PASS: Request validation returns standardized VALIDATION_ERROR payload with requestId');

  // Boot live Identity Service on ephemeral port + downstream dummy echo service to verify header forwarding
  const otpSink = new Map<string, string>();
  setSmsTransport({
    async sendOtpSms(phone, otp) {
      otpSink.set(phone, otp);
      return { delivered: true, provider: 'gateway-test-sink' };
    },
  });

  const idCtx = createIdentityApp();
  const prisma = idCtx.prisma;
  const countersBefore = await prisma.idCounter.findMany();
  await idCtx.redis.connect();
  const idServer = http.createServer(idCtx.app);
  await new Promise<void>((resolve) => idServer.listen(0, '127.0.0.1', resolve));
  const idPort = (idServer.address() as any).port;

  // Ephemeral downstream directory mock checking X-User-* & X-Request-ID propagation
  let lastForwardedHeaders: Record<string, any> = {};
  const mockDirServer = http.createServer((req, res) => {
    lastForwardedHeaders = req.headers;
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, forwardedRole: req.headers['x-user-role'], forwardedUserId: req.headers['x-user-id'] }));
  });
  await new Promise<void>((resolve) => mockDirServer.listen(0, '127.0.0.1', resolve));
  const dirPort = (mockDirServer.address() as any).port;

  const gwCtx = createGatewayApp({
    port: 0,
    rateLimitEnabled: true,
    services: {
      identity: `http://127.0.0.1:${idPort}`,
      directory: `http://127.0.0.1:${dirPort}`,
      catalog: `http://127.0.0.1:${dirPort}`,
      booking: `http://127.0.0.1:${dirPort}`,
      payment: `http://127.0.0.1:${dirPort}`,
      media: `http://127.0.0.1:${dirPort}`,
      notification: `http://127.0.0.1:${dirPort}`,
      compliance: `http://127.0.0.1:${dirPort}`,
    },
  });
  await gwCtx.redis.connect();

  // Isolated Express server testing Redis rate limiter (429 + Retry-After + Redis outage fallback)
  const rlApp = express();
  rlApp.get(
    '/rl',
    createRedisRateLimiter(gwCtx.redis, {
      tierName: `test_tier_${uuidv4().slice(0, 6)}`,
      windowMs: 10_000,
      max: 3,
      enabled: true,
    }),
    (_req, res) => res.json({ ok: true })
  );
  const rlServer = http.createServer(rlApp);
  await new Promise<void>((resolve) => rlServer.listen(0, '127.0.0.1', resolve));
  const rlBase = `http://127.0.0.1:${(rlServer.address() as any).port}`;

  const gwServer = http.createServer(gwCtx.app);
  await new Promise<void>((resolve) => gwServer.listen(0, '127.0.0.1', resolve));
  const gwBase = `http://127.0.0.1:${(gwServer.address() as any).port}`;

  const createdUserIds: string[] = [];
  const phone = `97${Math.floor(10000000 + Math.random() * 89999999)}`;

  try {
    // 2. Gateway Health + X-Request-ID + Security Headers + CORS rejection
    const healthRes = await fetch(`${gwBase}/api/v1/health`, { headers: { 'X-Request-ID': 'trace_gw_001' } });
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get('x-request-id'), 'trace_gw_001');
    assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(healthRes.headers.get('x-frame-options'), 'SAMEORIGIN');
    assert.equal(healthRes.headers.get('x-powered-by'), null);
    const hJson: any = await healthRes.json();
    assert.equal(hJson.redis, 'connected');

    const badCors = await fetch(`${gwBase}/api/v1/health`, { headers: { Origin: 'https://evil-attacker.example' } });
    assert.equal(badCors.status, 403);
    console.log('  ✓ PASS: Gateway health, security headers, X-Request-ID propagation, and CORS denial verified');

    // 3. Blocked Legacy Webhook & Internal Introspect
    const blockedWebhook = await fetch(`${gwBase}/api/v1/webhooks/auth-events`, { method: 'POST' });
    assert.equal(blockedWebhook.status, 403);
    const blockedInternal = await fetch(`${gwBase}/api/v1/auth/internal/introspect`, { method: 'POST' });
    assert.equal(blockedInternal.status, 403);
    console.log('  ✓ PASS: External access to /webhooks/auth-events and /auth/internal/introspect blocked (403)');

    // 4. Gateway -> Identity Service End-to-End OTP Registration + Auth + Header Spoof Prevention + RBAC
    await fetch(`${gwBase}/api/v1/auth/register/send-phone-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone }),
    });
    const regRes = await fetch(`${gwBase}/api/v1/auth/register/customer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `gw.cust.${uuidv4().slice(0, 8)}@gmail.com`,
        phone,
        phoneOtp: otpSink.get(phone),
      }),
    });
    assert.equal(regRes.status, 201);
    const regJson: any = await regRes.json();
    createdUserIds.push(regJson.user.id);
    const customerToken = regJson.accessToken;

    // Customer accessing /api/v1/auth/me with spoofed X-User-Role: ADMIN header -> Gateway strips spoofed header & injects verified CUSTOMER
    const meRes = await fetch(`${gwBase}/api/v1/auth/me`, {
      headers: {
        Authorization: `Bearer ${customerToken}`,
        'X-User-Role': 'ADMIN',
        'X-Request-ID': 'trace_e2e_me',
      },
    });
    assert.equal(meRes.status, 200);
    assert.equal(meRes.headers.get('x-request-id'), 'trace_e2e_me');

    // Customer hitting ADMIN route (/api/v1/verifications/pending) -> Gateway RBAC rejects 403 before proxying!
    const forbiddenAdmin = await fetch(`${gwBase}/api/v1/verifications/pending`, {
      headers: { Authorization: `Bearer ${customerToken}` },
    });
    assert.equal(forbiddenAdmin.status, 403);

    // Customer hitting authorized /api/v1/cart -> proxies cleanly with verified X-User-* headers
    const cartRes = await fetch(`${gwBase}/api/v1/cart`, {
      headers: {
        Authorization: `Bearer ${customerToken}`,
        'X-User-Role': 'ADMIN', // spoof attempt
        'X-Request-ID': 'trace_cart_fwd',
      },
    });
    assert.equal(cartRes.status, 200);
    assert.equal(lastForwardedHeaders['x-user-role'], 'CUSTOMER');
    assert.equal(lastForwardedHeaders['x-user-id'], regJson.user.id);
    assert.equal(lastForwardedHeaders['x-request-id'], 'trace_cart_fwd');

    // Verify Gateway requires JWT for DELETE /api/v1/auth/delete-account and proxies public deletion validation
    const unauthGwDel = await fetch(`${gwBase}/api/v1/auth/delete-account`, { method: 'DELETE' });
    assert.equal(unauthGwDel.status, 401);
    const pubDelGwValidation = await fetch(`${gwBase}/api/v1/auth/public-deletion-confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: phone }),
    });
    assert.equal(pubDelGwValidation.status, 400);
    console.log('  ✓ PASS: Gateway -> Identity & Downstream routing, delete-account auth guard, spoof stripping, and RBAC (403) verified');

    // 5. Gateway Logout-All tokenVersion propagation
    const logoutAllRes = await fetch(`${gwBase}/api/v1/auth/logout-all`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${customerToken}` },
    });
    assert.equal(logoutAllRes.status, 200);

    const revokedAfterLogout = await fetch(`${gwBase}/api/v1/cart`, {
      headers: { Authorization: `Bearer ${customerToken}` },
    });
    assert.equal(revokedAfterLogout.status, 401);
    console.log('  ✓ PASS: Gateway immediately rejects revoked JWT after logout-all');

    // 6. Redis Rate Limiter Enforcement (429) & Redis Failure Fallback + /api/health alias
    const rootHealth = await fetch(`${gwBase}/api/health`);
    assert.equal(rootHealth.status, 200);
    for (let i = 0; i < 3; i++) {
      const ok = await fetch(`${rlBase}/rl`);
      assert.equal(ok.status, 200);
    }
    const limited = await fetch(`${rlBase}/rl`);
    assert.equal(limited.status, 429);
    assert.ok(limited.headers.get('retry-after'));

    await gwCtx.redis.disconnect();
    const fallbackOk = await fetch(`${gwBase}/api/v1/health`);
    assert.equal(fallbackOk.status, 200);
    const fbJson: any = await fallbackOk.json();
    assert.equal(fbJson.redis, 'degraded');
    console.log('  ✓ PASS: Redis rate limiter enforces 429 & degrades gracefully to in-memory limiter if Redis drops');
  } finally {
    rlServer.close();
    await idCtx.redis.connect().catch(() => {});
    const idRedisRaw = idCtx.redis.getClient();
    if (idRedisRaw) {
      await idRedisRaw.del([`vitlojas:otp:PHONE_REGISTRATION:${phone}`, `vitlojas:auth:token_version:${createdUserIds[0] || ''}`]).catch(() => {});
      for (const uid of createdUserIds) {
        const ks = await idRedisRaw.keys(`vitlojas:auth:*:${uid}`).catch(() => []);
        if (ks.length > 0) await idRedisRaw.del(ks).catch(() => {});
      }
    }
    if (createdUserIds.length > 0) {
      await prisma.outboxEvent.deleteMany({ where: { aggregateId: { in: createdUserIds } } });
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    for (const c of countersBefore) {
      await prisma.idCounter.update({ where: { key: c.key }, data: { seq: c.seq } }).catch(() => {});
    }
    gwServer.close();
    idServer.close();
    mockDirServer.close();
    await gwCtx.redis.disconnect().catch(() => {});
    await idCtx.redis.disconnect().catch(() => {});
    await prisma.$disconnect();
  }

  console.log('\n====================================================================');
  console.log(' STEP 3 TEST SUMMARY: ALL API GATEWAY INTEGRATION TESTS PASSED');
  console.log('====================================================================\n');
}

run().catch((err) => {
  console.error('[Step 3 Test Failure]:', err);
  process.exit(1);
});
