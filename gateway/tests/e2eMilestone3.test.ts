import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import { createGatewayApp } from '../src/app';

process.env.DATABASE_URL =
  process.env.DATABASE_URL || 'postgresql://svc_identity:vitlojas_identity_dev_pw@127.0.0.1:5432/db_identity?schema=public';
process.env.REDIS_URL = process.env.REDIS_URL || 'redis://:vitlojas_redis_dev_pw@127.0.0.1:6379';
process.env.S3_ENDPOINT = process.env.S3_ENDPOINT || 'http://127.0.0.1:9000';

// Load compiled service modules at runtime so each service resolves its own @prisma/client.
const { OutboxRelay, RabbitMqClient } = require('../../packages/shared-messaging/dist');
const { createIdentityApp } = require('../../services/identity-service/dist/app');
const { setSmsTransport } = require('../../services/identity-service/dist/services/smsService');
const { createMediaApp } = require('../../services/media-document-service/dist/app');

const RABBIT_URL = process.env.RABBITMQ_URL || 'amqp://vitlojas_rmq:vitlojas_rmq_dev_pw@127.0.0.1:5672';
const IDENTITY_DB_URL =
  'postgresql://svc_identity:vitlojas_identity_dev_pw@127.0.0.1:5432/db_identity?schema=public';
const MEDIA_DB_URL =
  'postgresql://svc_media:vitlojas_media_dev_pw@127.0.0.1:5432/db_media?schema=public';

const VALID_PNG = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex'
);

async function runE2E() {
  console.log('\n=== STEP 5: CROSS-SERVICE E2E INTEGRATION TEST (GATEWAY + IDENTITY + OUTBOX/RMQ + MEDIA/RUSTFS) ===\n');

  const otpSink = new Map<string, string>();
  setSmsTransport({
    async sendOtpSms(phone: string, otp: string) {
      otpSink.set(phone, otp);
      return { delivered: true, provider: 'e2e-sms-sink' };
    },
  });

  // Boot live Identity Service
  const idCtx = createIdentityApp();
  const idCountersBefore = await idCtx.prisma.idCounter.findMany();
  await idCtx.redis.connect();
  const idServer = http.createServer(idCtx.app);
  await new Promise<void>((r) => idServer.listen(0, '127.0.0.1', r));
  const idPort = (idServer.address() as any).port;

  // Boot live Media Document Service (with explicit db_media Prisma URL)
  const { PrismaClient: MediaPrisma } = require('../../services/media-document-service/node_modules/@prisma/client');
  const mediaPrisma = new MediaPrisma({ datasources: { db: { url: MEDIA_DB_URL } } });
  const mediaCtx = createMediaApp(mediaPrisma);
  const mediaServer = http.createServer(mediaCtx.app);
  await new Promise<void>((r) => mediaServer.listen(0, '127.0.0.1', r));
  const mediaPort = (mediaServer.address() as any).port;

  // Boot live API Gateway pointing to live Identity & Media services
  const gwCtx = createGatewayApp({
    port: 0,
    rateLimitEnabled: true,
    services: {
      identity: `http://127.0.0.1:${idPort}`,
      media: `http://127.0.0.1:${mediaPort}`,
      directory: `http://127.0.0.1:${idPort}`,
      catalog: `http://127.0.0.1:${idPort}`,
      booking: `http://127.0.0.1:${idPort}`,
      payment: `http://127.0.0.1:${idPort}`,
      notification: `http://127.0.0.1:${idPort}`,
      compliance: `http://127.0.0.1:${idPort}`,
    },
  });
  await gwCtx.redis.connect();
  const gwServer = http.createServer(gwCtx.app);
  await new Promise<void>((r) => gwServer.listen(0, '127.0.0.1', r));
  const gwBase = `http://127.0.0.1:${(gwServer.address() as any).port}`;

  // Setup live RabbitMQ consumer queue for identity.user.registered
  const rabbit = new RabbitMqClient({ url: RABBIT_URL });
  const ch = await rabbit.getChannel();
  const relay = new OutboxRelay({
    databaseUrl: IDENTITY_DB_URL,
    producerName: 'identity-service',
    rabbitClient: rabbit,
  });

  const qSuffix = crypto.randomUUID().slice(0, 6);
  const e2eQueue = `q.test.e2e.${qSuffix}`;
  const phoneA = `96${Math.floor(10000000 + Math.random() * 89999999)}`;
  const phoneB = `96${Math.floor(10000000 + Math.random() * 89999999)}`;
  const createdUserIds: string[] = [];
  const createdDocIds: string[] = [];
  const uploadedObjects: Array<{ bucket: string; key: string }> = [];

  try {
    await ch.assertQueue(e2eQueue, { durable: false, autoDelete: false });
    await ch.bindQueue(e2eQueue, 'vitlojas.events', 'identity.user.#');

    const receivedEvents: any[] = [];
    await rabbit.consumeWithRetryAndDlq({
      queueName: e2eQueue,
      handler: async (evt: any) => {
        receivedEvents.push(evt);
      },
    });

    // 1. Register Provider A & Provider B via API Gateway -> Identity -> PostgreSQL + Outbox
    for (const phone of [phoneA, phoneB]) {
      const sRes = await fetch(`${gwBase}/api/v1/auth/register/send-phone-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone }),
      });
      assert.equal(sRes.status, 200);

      const rRes = await fetch(`${gwBase}/api/v1/auth/register/provider`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Request-ID': `e2e_reg_${phone}` },
        body: JSON.stringify({
          email: `e2e.prv.${crypto.randomUUID().slice(0, 8)}@gmail.com`,
          phone,
          phoneOtp: otpSink.get(phone),
          profilePhotoDocId: crypto.randomUUID(),
        }),
      });
      assert.equal(rRes.status, 201);
      const rJson: any = await rRes.json();
      createdUserIds.push(rJson.user.id);
      otpSink.set(`token:${phone}`, rJson.accessToken);
    }

    const tokenA = otpSink.get(`token:${phoneA}`)!;
    const tokenB = otpSink.get(`token:${phoneB}`)!;
    const userAId = createdUserIds[0];

    // 2. Relay Outbox -> RabbitMQ vitlojas.events -> Consumer verifies Provider registration events arrived asynchronously
    const flushed = await relay.flushOnce();
    assert.ok(flushed >= 2);
    const deadline = Date.now() + 5000;
    while (receivedEvents.filter((e) => createdUserIds.includes(e.aggregateId)).length < 2 && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 80));
    }
    const matching = receivedEvents.filter((e) => createdUserIds.includes(e.aggregateId));
    assert.equal(matching.length, 2);
    assert.equal(matching[0].eventType, 'identity.user.registered');
    console.log('  ✓ PASS: Gateway -> Identity -> PostgreSQL Outbox -> RabbitMQ consumer flow verified');

    // 3. Gateway -> Media Multipart Upload -> RustFS Private Storage -> Presigned Download + IDOR Protection
    const form = new FormData();
    form.append('documentType', 'DEGREE');
    form.append('document', new Blob([VALID_PNG], { type: 'image/png' }), 'bpt-degree.png');
    const uploadRes = await fetch(`${gwBase}/api/v1/documents/upload`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenA}`,
        'X-User-Role': 'ADMIN', // Attempt spoof — Gateway must strip & enforce PROVIDER userAId
        'X-Request-ID': 'e2e_media_upload_01',
      },
      body: form,
    });
    assert.equal(uploadRes.status, 201);
    assert.equal(uploadRes.headers.get('x-request-id'), 'e2e_media_upload_01');
    const upJson: any = await uploadRes.json();
    const docId = upJson.document.id;
    createdDocIds.push(docId);

    const dbDoc = await mediaPrisma.document.findUnique({ where: { id: docId } });
    assert.equal(dbDoc.userId, userAId, 'Gateway-enforced identity owner must match Provider A');
    uploadedObjects.push({ bucket: dbDoc.s3Bucket, key: dbDoc.s3Key });

    // Provider B IDOR via Gateway -> blocked 403
    const idorViaGw = await fetch(`${gwBase}/api/v1/documents/${docId}/signed-url`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.equal(idorViaGw.status, 403);

    // Provider A Signed URL via Gateway -> downloads exact bytes from RustFS
    const signedViaGw = await fetch(`${gwBase}/api/v1/documents/${docId}/signed-url`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(signedViaGw.status, 200);
    const sJson: any = await signedViaGw.json();
    const dl = await fetch(sJson.signedUrl);
    assert.equal(dl.status, 200);
    assert.equal(Buffer.compare(Buffer.from(await dl.arrayBuffer()), VALID_PNG), 0);
    console.log('  ✓ PASS: Gateway -> Media multipart upload, RustFS presigned GET, and IDOR (403) verified');

    // 4. Redis Failure Resilience across Gateway -> Identity Introspection -> Media
    await gwCtx.redis.disconnect();
    const meWithRedisDown = await fetch(`${gwBase}/api/v1/auth/me`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(meWithRedisDown.status, 200);

    const mediaWithRedisDown = await fetch(`${gwBase}/api/v1/documents/${docId}/signed-url`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(mediaWithRedisDown.status, 200);
    console.log('  ✓ PASS: Cross-service Redis failure fallback (Gateway -> Identity introspect -> Media) verified');
  } finally {
    await idCtx.redis.connect().catch(() => {});
    const idRedisRaw = idCtx.redis.getClient();
    if (idRedisRaw) {
      await idRedisRaw.del([
        `vitlojas:otp:PHONE_REGISTRATION:${phoneA}`,
        `vitlojas:otp:PHONE_REGISTRATION:${phoneB}`,
      ]).catch(() => {});
      for (const uid of createdUserIds) {
        const ks = await idRedisRaw.keys(`vitlojas:auth:*:${uid}`).catch(() => []);
        if (ks.length > 0) await idRedisRaw.del(ks).catch(() => []);
      }
    }
    for (const obj of uploadedObjects) {
      await mediaCtx.s3.deleteObject(obj.bucket, obj.key).catch(() => {});
    }
    if (createdDocIds.length > 0) {
      await mediaPrisma.mediaAccessAuditLog.deleteMany({ where: { resourceId: { in: createdDocIds } } }).catch(() => {});
      await mediaPrisma.document.deleteMany({ where: { id: { in: createdDocIds } } }).catch(() => {});
    }
    if (createdUserIds.length > 0) {
      await idCtx.prisma.outboxEvent.deleteMany({ where: { aggregateId: { in: createdUserIds } } }).catch(() => {});
      await idCtx.prisma.user.deleteMany({ where: { id: { in: createdUserIds } } }).catch(() => {});
    }
    for (const c of idCountersBefore) {
      await idCtx.prisma.idCounter.update({ where: { key: c.key }, data: { seq: c.seq } }).catch(() => {});
    }
    if (createdUserIds.length > 0) {
      const amqp = require('../../packages/shared-messaging/node_modules/amqplib');
      const cleanupConn = await amqp.connect(RABBIT_URL).catch(() => null);
      if (cleanupConn) {
        const cleanupCh = await cleanupConn.createChannel().catch(() => null);
        if (cleanupCh) {
          const userSet = new Set(createdUserIds);
          for (const q of ['q.directory.events', 'q.audit.events']) {
            for (let i = 0; i < 100; i++) {
              const msg = await cleanupCh.get(q, { noAck: false }).catch(() => false);
              if (!msg) break;
              try {
                const evt = JSON.parse(msg.content.toString());
                if (userSet.has(evt?.aggregateId) || userSet.has(evt?.payload?.userId)) {
                  cleanupCh.ack(msg);
                }
              } catch {
                // ignore non-matching messages; closing cleanupCh requeues them
              }
            }
          }
          await cleanupCh.close().catch(() => {});
        }
        await cleanupConn.close().catch(() => {});
      }
    }
    await ch.deleteQueue(e2eQueue).catch(() => {});
    await relay.stop().catch(() => {});
    await rabbit.close().catch(() => {});
    gwServer.close();
    mediaServer.close();
    idServer.close();
    await gwCtx.redis.disconnect().catch(() => {});
    await idCtx.redis.disconnect().catch(() => {});
    await mediaPrisma.$disconnect().catch(() => {});
    await idCtx.prisma.$disconnect().catch(() => {});
  }

  console.log('\n====================================================================');
  console.log(' STEP 5 E2E SUMMARY: ALL CROSS-SERVICE INTEGRATION TESTS PASSED');
  console.log('====================================================================\n');
}

runE2E().catch((err) => {
  console.error('[Step 5 E2E Failure]:', err);
  process.exit(1);
});
