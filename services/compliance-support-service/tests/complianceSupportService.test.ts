import assert from 'assert';
import crypto from 'crypto';
import http from 'http';
import jwt from 'jsonwebtoken';
import { PrismaClient } from '@prisma/client';
import { RabbitMqClient } from '@vitlojas/shared-messaging';
import { createComplianceApp } from '../src/app';
import { complianceConfig } from '../src/config';
import { AuditEventConsumer } from '../src/services/auditEventConsumer';

const prisma = new PrismaClient({
  datasources: { db: { url: complianceConfig.databaseUrl } },
});

function signToken(payload: { id: string; role: string; carePulseId?: string }) {
  return jwt.sign(payload, complianceConfig.jwtSecret, { expiresIn: '1h' });
}

async function reqJson(baseUrl: string, path: string, options: { method?: string; token?: string; headers?: Record<string, string>; body?: any } = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method || 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      ...(options.headers || {}),
    },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch(() => null);
  return { status: res.status, data };
}

async function run() {
  const customerId = crypto.randomUUID();
  const providerId = crypto.randomUUID();
  const labId = crypto.randomUUID();
  const outsiderId = crypto.randomUUID();
  const adminId = crypto.randomUUID();
  const bookingId = crypto.randomUUID();
  const createdPolicyIds: string[] = [];
  const createdComplaintIds: string[] = [];

  const mockBookingServer = http.createServer((req, res) => {
    const url = req.url || '';
    res.setHeader('Content-Type', 'application/json');
    if (url.includes(`/internal/${bookingId}`)) {
      return res.end(
        JSON.stringify({
          success: true,
          booking: {
            id: bookingId,
            customerId,
            providerId,
            labId,
          },
        })
      );
    }
    if (url.includes('/internal/support/targets')) {
      return res.end(
        JSON.stringify({
          success: true,
          targets: [{ bookingId, bookingNumber: 'CP-CMP-01', customerId, providerId }],
        })
      );
    }
    return res.end(JSON.stringify({ success: true }));
  });

  await new Promise<void>((resolve) => mockBookingServer.listen(0, '127.0.0.1', resolve));
  complianceConfig.bookingServiceUrl = `http://127.0.0.1:${(mockBookingServer.address() as any).port}`;

  const app = createComplianceApp({ prisma });
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${(server.address() as any).port}`;

  const custToken = signToken({ id: customerId, role: 'CUSTOMER', carePulseId: 'CUS-CMP-1' });
  const provToken = signToken({ id: providerId, role: 'PROVIDER', carePulseId: 'PRV-CMP-1' });
  const labToken = signToken({ id: labId, role: 'LAB', carePulseId: 'LAB-CMP-1' });
  const outsiderToken = signToken({ id: outsiderId, role: 'CUSTOMER' });
  const adminToken = signToken({ id: adminId, role: 'ADMIN' });

  try {
    console.log('[compliance-test] 1. Health & Auth guards');
    const health = await reqJson(baseUrl, '/health');
    assert.strictEqual(health.status, 200);
    assert.strictEqual(health.data.database, 'up');

    const unauth = await reqJson(baseUrl, '/api/v1/policies');
    assert.strictEqual(unauth.status, 401);

    const badInternal = await reqJson(baseUrl, '/api/v1/policies/internal/booking-snapshot');
    assert.strictEqual(badInternal.status, 403);

    console.log('[compliance-test] 2. Strict Customer / Provider / Lab policy isolation');
    const policyCountBeforeRead = await prisma.policy.count();
    const custPol = await reqJson(baseUrl, '/api/v1/policies', { token: custToken });
    assert.strictEqual(custPol.status, 200);
    assert.ok(custPol.data.policies.every((p: any) => ['CUSTOMER', 'PATIENT', 'ALL'].includes(p.audience)));
    if (policyCountBeforeRead > 0) {
      assert.strictEqual(
        await prisma.policy.count(),
        policyCountBeforeRead,
        'GET /policies must remain read-only when canonical policies already exist'
      );
    }

    const custLeakAttempt = await reqJson(baseUrl, '/api/v1/policies?audience=PROVIDER', { token: custToken });
    assert.strictEqual(custLeakAttempt.status, 403);
    assert.strictEqual(custLeakAttempt.data.code, 'POLICY_ROLE_ISOLATION');

    const provPol = await reqJson(baseUrl, '/api/v1/policies', { token: provToken });
    assert.strictEqual(provPol.status, 200);
    assert.ok(provPol.data.policies.every((p: any) => ['PROVIDER', 'ALL'].includes(p.audience)));

    const labPol = await reqJson(baseUrl, '/api/v1/policies', { token: labToken });
    assert.strictEqual(labPol.status, 200);
    assert.ok(labPol.data.policies.every((p: any) => ['LAB', 'ALL'].includes(p.audience)));

    console.log('[compliance-test] 3. Policy versioning, acceptance & Admin policy CRUD');
    const pending1 = await reqJson(baseUrl, '/api/v1/policies/pending-updates', { token: custToken });
    assert.strictEqual(pending1.status, 200);
    assert.strictEqual(pending1.data.hasPending, true);

    const acceptRes = await reqJson(baseUrl, '/api/v1/policies/accept', {
      method: 'POST',
      token: custToken,
      body: { policySlugs: pending1.data.pendingPolicies.map((p: any) => p.slug) },
    });
    assert.strictEqual(acceptRes.status, 200);
    assert.ok(acceptRes.data.acceptedCount >= 1);

    const pending2 = await reqJson(baseUrl, '/api/v1/policies/pending-updates', { token: custToken });
    assert.strictEqual(pending2.data.hasPending, false);

    const adminNewPol = await reqJson(baseUrl, '/api/v1/policies/admin', {
      method: 'POST',
      token: adminToken,
      body: {
        audience: 'CUSTOMER',
        slug: `test-policy-${Date.now()}`,
        title: 'Test Home Safety Protocol',
        summary: 'Short test summary',
        content: 'Detailed policy body',
        version: '1.0',
      },
    });
    assert.strictEqual(adminNewPol.status, 201);
    createdPolicyIds.push(adminNewPol.data.policy.id);

    console.log('[compliance-test] 4. Deterministic AI Chatbot + strict per-user session isolation');
    const chatCust = await reqJson(baseUrl, '/api/v1/support/chat', {
      method: 'POST',
      token: custToken,
      body: { message: 'How does booking cancellation and refund work?' },
    });
    assert.strictEqual(chatCust.status, 200);
    assert.ok(chatCust.data.reply.toLowerCase().includes('free cancellation'));
    const sessionId = chatCust.data.session.id;

    const chatProv = await reqJson(baseUrl, '/api/v1/support/chat', {
      method: 'POST',
      token: provToken,
      body: { message: 'When is cash settlement due?' },
    });
    assert.strictEqual(chatProv.status, 200);
    assert.ok(chatProv.data.reply.includes('24 hours'));

    const crossRead = await reqJson(baseUrl, `/api/v1/support/chat/sessions/${sessionId}`, { token: provToken });
    assert.strictEqual(crossRead.status, 403);
    assert.strictEqual(crossRead.data.code, 'CHAT_SESSION_ISOLATION');

    const crossWrite = await reqJson(baseUrl, '/api/v1/support/chat', {
      method: 'POST',
      token: provToken,
      body: { sessionId, message: 'Hijack attempt' },
    });
    assert.strictEqual(crossWrite.status, 403);

    console.log('[compliance-test] 5. Booking-verified complaints + Provider complaining against Patient + Admin resolve');
    const outsiderCmp = await reqJson(baseUrl, '/api/v1/support/complaints', {
      method: 'POST',
      token: outsiderToken,
      body: {
        bookingId,
        subject: 'Unauthorized dispute',
        description: 'Should fail booking participation check',
      },
    });
    assert.strictEqual(outsiderCmp.status, 403);
    assert.strictEqual(outsiderCmp.data.code, 'COMPLAINT_BOOKING_OWNERSHIP_DENIED');

    const provCmp = await reqJson(baseUrl, '/api/v1/support/complaints', {
      method: 'POST',
      token: provToken,
      body: {
        bookingId,
        reportedUserId: customerId,
        reportedUserRole: 'CUSTOMER',
        category: 'Safety / Address Issue',
        subject: 'Wrong address & hostile behaviour',
        description: 'Patient gave wrong pin location and refused OTP verification.',
        priority: 'HIGH',
      },
    });
    assert.strictEqual(provCmp.status, 201);
    createdComplaintIds.push(provCmp.data.complaint.id);

    const resolveRes = await reqJson(baseUrl, `/api/v1/support/admin/complaints/${provCmp.data.complaint.id}`, {
      method: 'PATCH',
      token: adminToken,
      body: { status: 'RESOLVED', adminNotes: 'Reviewed and compensated travel charge.' },
    });
    assert.strictEqual(resolveRes.status, 200);
    assert.strictEqual(resolveRes.data.complaint.status, 'RESOLVED');

    console.log('[compliance-test] 5. Legacy/mobile compatibility routes (/policies/my|patient, accept-all, /support/config, sessions)');
    const [myPolRes, patPolRes, provBlockedPatRes, cfgRes, sessRes, cmpDetailRes, repRes] = await Promise.all([
      reqJson(baseUrl, '/api/v1/policies/my', { token: custToken }),
      reqJson(baseUrl, '/api/v1/policies/patient', { token: custToken }),
      reqJson(baseUrl, '/api/v1/policies/patient', { token: provToken }),
      reqJson(baseUrl, '/api/v1/support/config', {}),
      reqJson(baseUrl, '/api/v1/support/chat/sessions', { method: 'POST', token: custToken, body: { title: 'Test Chat' } }),
      reqJson(baseUrl, `/api/v1/support/complaints/${provCmp.data.complaint.id}`, { token: provToken }),
      reqJson(baseUrl, '/api/v1/policies/admin/acceptance-report', { token: adminToken }),
    ]);
    assert.strictEqual(myPolRes.status, 200);
    assert.strictEqual(patPolRes.status, 200);
    assert.strictEqual(provBlockedPatRes.status, 403);
    assert.strictEqual(cfgRes.status, 200);
    assert.strictEqual(sessRes.status, 201);
    assert.strictEqual(cmpDetailRes.status, 200);
    assert.strictEqual(repRes.status, 200);

    const accAllRes = await reqJson(baseUrl, '/api/v1/policies/accept-all', { method: 'POST', token: custToken, body: {} });
    assert.strictEqual(accAllRes.status, 200);

    console.log('[compliance-test] 6. AuditEventConsumer idempotency + RabbitMQ consumer & DLQ routing');
    const auditConsumer = new AuditEventConsumer(prisma, complianceConfig.redisUrl);
    await auditConsumer.connectRedis();
    const auditEvtId = crypto.randomUUID();
    const sampleAuditEvt = {
      eventId: auditEvtId,
      eventType: 'payment.verified',
      aggregateId: bookingId,
      producer: 'payment-ledger-service',
      occurredAt: new Date().toISOString(),
      payload: {
        actorUserId: customerId,
        actorRole: 'CUSTOMER',
        status: 'VERIFIED',
      },
    };
    const firstAudit = await auditConsumer.handleEvent(sampleAuditEvt);
    const secondAudit = await auditConsumer.handleEvent(sampleAuditEvt);
    assert.strictEqual(firstAudit.auditId, secondAudit.auditId);
    const auditRows = await prisma.complianceAuditLog.findMany({ where: { id: firstAudit.auditId } });
    assert.strictEqual(auditRows.length, 1);

    // Verify malformed message routes to DLQ on a temporary isolated queue + DLQ bound cleanly
    const rabbit = new RabbitMqClient({ url: complianceConfig.rabbitmqUrl });
    const ch = await rabbit.connect();
    const suffix = crypto.randomUUID().slice(0, 8);
    const testQueue = `q.audit.test.${suffix}`;
    const testDlq = `dlq.audit.test.${suffix}`;
    await ch.assertQueue(testDlq, { durable: false, autoDelete: true });
    await ch.bindQueue(testDlq, 'vitlojas.dlx', testDlq);
    await ch.assertQueue(testQueue, {
      durable: false,
      autoDelete: true,
      arguments: { 'x-dead-letter-exchange': 'vitlojas.dlx', 'x-dead-letter-routing-key': testDlq },
    });
    const { consumerTag } = await auditConsumer.startRabbitConsumer(rabbit, {
      queueName: testQueue,
      dlqRoutingKey: testDlq,
      maxRetries: 1,
      baseDelayMs: 50,
    });
    await new Promise<void>((resolve, reject) => {
      ch.sendToQueue(testQueue, Buffer.from('{invalid-json'), { persistent: false }, (err) => (err ? reject(err) : resolve()));
    });
    let dlqMsg: any = null;
    for (let i = 0; i < 20; i++) {
      dlqMsg = await ch.get(testDlq, { noAck: true });
      if (dlqMsg) break;
      await new Promise((r) => setTimeout(r, 100));
    }
    assert.ok(dlqMsg, 'Malformed audit message must route cleanly to DLQ');
    await ch.cancel(consumerTag);
    await ch.deleteQueue(testQueue).catch(() => {});
    await ch.deleteQueue(testDlq).catch(() => {});
    await rabbit.close();
    await auditConsumer.disconnectRedis();

    console.log('[compliance-test] ALL CHECKS PASSED');
  } finally {
    await prisma.policyAcceptance.deleteMany({ where: { userId: { in: [customerId, providerId, labId] } } }).catch(() => {});
    if (createdPolicyIds.length > 0) {
      await prisma.policy.deleteMany({ where: { id: { in: createdPolicyIds } } }).catch(() => {});
    }
    await prisma.supportChatSession.deleteMany({ where: { userId: { in: [customerId, providerId, labId] } } }).catch(() => {});
    if (createdComplaintIds.length > 0) {
      await prisma.complaint.deleteMany({ where: { id: { in: createdComplaintIds } } }).catch(() => {});
    }
    await prisma.complianceAuditLog.deleteMany({
      where: { actorUserId: { in: [customerId, providerId, labId, adminId] } },
    }).catch(() => {});
    await prisma.outboxEvent.deleteMany({
      where: { aggregateId: { in: [...createdPolicyIds, ...createdComplaintIds] } },
    }).catch(() => {});
    await prisma.$disconnect();
    server.close();
    mockBookingServer.close();
  }
}

run().catch((err) => {
  console.error('[compliance-test] FAILED:', err);
  process.exit(1);
});
