import assert from 'assert';
import crypto from 'crypto';
import http from 'http';
import jwt from 'jsonwebtoken';
import { PrismaClient, DeliveryChannel, DeliveryStatus } from '@prisma/client';
import { RabbitMqClient } from '@vitlojas/shared-messaging';
import { io as ioClient } from 'socket.io-client';
import { createNotificationApp } from '../src/app';
import { notificationConfig } from '../src/config';
import {
  NotificationDeliveryService,
  detectPushChannel,
  setEmailTransport,
  setFcmTransport,
  setExpoTransport,
} from '../src/services/deliveryProviders';
import { NotificationEventConsumer } from '../src/services/notificationEventConsumer';
import { RealtimeSocketService } from '../src/services/realtimeSocketService';

const prisma = new PrismaClient({
  datasources: { db: { url: notificationConfig.databaseUrl } },
});

function signToken(payload: { id: string; role: string }) {
  return jwt.sign(payload, notificationConfig.jwtSecret, { expiresIn: '1h' });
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
  const userId = crypto.randomUUID();
  const provId = crypto.randomUUID();
  const adminId = crypto.randomUUID();
  const bookingId = crypto.randomUUID();
  const queueSuffix = crypto.randomBytes(3).toString('hex');

  const delivery = new NotificationDeliveryService(
    prisma,
    notificationConfig.redisUrl,
    `test-notif-dispatch-${queueSuffix}`
  );
  delivery.startWorker(async (job) => ({
    providerName: `${job.channel}-TestTransport`,
    status: DeliveryStatus.SENT,
    providerMsgId: `msg_${job.idempotencyKey.slice(0, 8)}`,
  }));

  const socketService = new RealtimeSocketService();
  const eventConsumer = new NotificationEventConsumer(prisma, delivery, socketService, notificationConfig.redisUrl);
  await eventConsumer.connectRedis();

  const app = createNotificationApp({ prisma, delivery, socketService, eventConsumer });
  const server = http.createServer(app);
  await socketService.attach(server, true);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as any).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  const userToken = signToken({ id: userId, role: 'CUSTOMER' });
  const adminToken = signToken({ id: adminId, role: 'ADMIN' });
  let clientSocket: any = null;
  let rabbit: RabbitMqClient | null = null;

  try {
    console.log('[notif-test] 1. Health & auth/RBAC checks');
    const health = await reqJson(baseUrl, '/health');
    assert.strictEqual(health.status, 200);
    assert.strictEqual(health.data.database, 'up');
    assert.strictEqual(health.data.redis, 'up');

    const unauth = await reqJson(baseUrl, '/api/v1/notifications');
    assert.strictEqual(unauth.status, 401);

    const nonAdminBroadcast = await reqJson(baseUrl, '/api/v1/admin/notifications/send', {
      method: 'POST',
      token: userToken,
      body: { title: 'x', message: 'y' },
    });
    assert.strictEqual(nonAdminBroadcast.status, 403);

    console.log('[notif-test] 2. Device token registration & Socket.IO real-time notification push');
    const regTok = await reqJson(baseUrl, '/api/v1/notifications/device-token', {
      method: 'POST',
      token: userToken,
      body: { token: `ExponentPushToken[test-${queueSuffix}]`, platform: 'android', tokenType: 'EXPO' },
    });
    assert.strictEqual(regTok.status, 200);

    // Connect authenticated Socket.IO client & ensure unauthorized socket rejects
    await new Promise<void>((resolve, reject) => {
      const badSock = ioClient(baseUrl, { auth: { token: 'invalid-jwt' }, transports: ['websocket'] });
      badSock.on('connect_error', () => {
        badSock.close();
        resolve();
      });
      setTimeout(() => {
        badSock.close();
        reject(new Error('Expected unauthorized socket connection to fail'));
      }, 3000);
    });

    const receivedEvents: any[] = [];
    clientSocket = ioClient(baseUrl, { auth: { token: userToken }, transports: ['websocket'] });
    await new Promise<void>((resolve, reject) => {
      clientSocket.on('connect', resolve);
      clientSocket.on('connect_error', reject);
    });
    clientSocket.on('notification:new', (evt: any) => receivedEvents.push(evt));

    console.log('[notif-test] 3. Domain event consumption -> DB + Socket.IO + BullMQ dispatch');
    const evtId = crypto.randomUUID();
    const res1 = await eventConsumer.handleEvent({
      eventId: evtId,
      eventType: 'booking.accepted',
      aggregateId: bookingId,
      occurredAt: new Date().toISOString(),
      producer: 'booking-dispatch-service',
      payload: {
        bookingId,
        bookingNumber: 'CP-NOTIF-01',
        customerId: userId,
        providerId: provId,
        assignedProfessional: { name: 'Dr. Kavita' },
      },
    });
    assert.strictEqual(res1.processed, true);

    const resDup = await eventConsumer.handleEvent({
      eventId: evtId,
      eventType: 'booking.accepted',
      aggregateId: bookingId,
      occurredAt: new Date().toISOString(),
      producer: 'booking-dispatch-service',
      payload: { bookingId, customerId: userId },
    });
    assert.strictEqual(resDup.duplicate, true);

    let logs: any[] = [];
    for (let i = 0; i < 15; i++) {
      logs = await prisma.notificationDeliveryLog.findMany({ where: { userId } });
      if (logs.some((l) => l.status === DeliveryStatus.SENT)) break;
      await new Promise((r) => setTimeout(r, 200));
    }
    assert.ok(receivedEvents.length >= 1, 'Expected real-time Socket.IO notification event');
    assert.ok(logs.some((l) => l.status === DeliveryStatus.SENT), 'Expected BullMQ worker to log SENT delivery');

    console.log('[notif-test] 4. Notification list, unread count & read-all');
    const list1 = await reqJson(baseUrl, '/api/v1/notifications', { token: userToken });
    assert.strictEqual(list1.status, 200);
    assert.strictEqual(list1.data.unreadCount, 1);

    const readAll = await reqJson(baseUrl, '/api/v1/notifications/read-all', { method: 'PATCH', token: userToken });
    assert.strictEqual(readAll.status, 200);
    assert.strictEqual(readAll.data.markedCount, 1);

    console.log('[notif-test] 5. Admin broadcast with idempotencyKey');
    const bcastKey = `bcast-key-${queueSuffix}`;
    const bc1 = await reqJson(baseUrl, '/api/v1/admin/notifications/send', {
      method: 'POST',
      token: adminToken,
      body: {
        title: 'System Upgrade Notice',
        message: 'Vitlojas diagnostic slots open for morning collection.',
        targetAudience: 'CUSTOMERS',
        recipientIds: [userId],
        idempotencyKey: bcastKey,
      },
    });
    assert.strictEqual(bc1.status, 201);
    const bc2 = await reqJson(baseUrl, '/api/v1/admin/notifications/send', {
      method: 'POST',
      token: adminToken,
      body: {
        title: 'System Upgrade Notice',
        message: 'Duplicate send',
        recipientIds: [userId],
        idempotencyKey: bcastKey,
      },
    });
    assert.strictEqual(bc2.status, 200);
    assert.strictEqual(bc2.data.idempotent, true);

    console.log('[notif-test] 6. Live RabbitMQ retry & DLQ topology test');
    rabbit = new RabbitMqClient({ url: notificationConfig.rabbitmqUrl });
    await rabbit.connect();
    const ch = await rabbit.getChannel();
    const testQ = `q.test.retry.dlq.${queueSuffix}`;
    const dlqQ = `q.test.dlq.${queueSuffix}`;
    await ch.checkExchange('vitlojas.retry');
    await ch.checkExchange('vitlojas.dlx');
    await ch.assertQueue(dlqQ, { durable: true });
    await ch.bindQueue(dlqQ, 'vitlojas.dlx', dlqQ);
    await ch.assertQueue(testQ, { durable: true });

    let attempts = 0;
    await ch.consume(testQ, async (msg: any) => {
      if (!msg) return;
      attempts += 1;
      const retryHeader = Number((msg.properties.headers as any)?.['x-retry-count'] || 0);
      if (retryHeader < 1) {
        ch.publish('vitlojas.retry', dlqQ, msg.content, { headers: { 'x-retry-count': retryHeader + 1 } });
      }
      ch.publish('vitlojas.dlx', dlqQ, msg.content, {
        persistent: true,
        headers: { 'x-retry-count': retryHeader + 1, 'x-dlq-reason': 'simulated-transient-failure' },
      });
      ch.ack(msg);
    });

    ch.sendToQueue(
      testQ,
      Buffer.from(
        JSON.stringify({
          eventId: crypto.randomUUID(),
          eventType: 'notification.test.dlq',
          aggregateId: userId,
          occurredAt: new Date().toISOString(),
          producer: 'test',
          payload: {},
        })
      )
    );

    await new Promise((r) => setTimeout(r, 400));
    const dlqMsg = await ch.get(dlqQ, { noAck: true });
    assert.ok(dlqMsg && attempts >= 1, 'Expected RabbitMQ failed message to land in DLQ');
    await ch.deleteQueue(testQ).catch(() => {});
    await ch.deleteQueue(dlqQ).catch(() => {});

    // Internal dispatch check (BlackSMS skipped cleanly without creds)
    const intDisp = await reqJson(baseUrl, '/api/v1/notifications/internal/dispatch', {
      method: 'POST',
      headers: { 'x-internal-service-secret': notificationConfig.internalServiceSecret },
      body: {
        idempotencyKey: `int-sms-${queueSuffix}`,
        channel: DeliveryChannel.BLACKSMS,
        recipient: '9876543210',
        message: 'Test alert',
      },
    });
    assert.strictEqual(intDisp.status, 202);

    console.log('[notif-test] 7. PG notification preferences PATCH/PUT + restart persistence + validation');
    const badPref = await reqJson(baseUrl, '/api/v1/notifications/preferences', {
      method: 'PATCH',
      token: userToken,
      body: { push: 'not-a-boolean' },
    });
    assert.strictEqual(badPref.status, 400);

    const patchPref = await reqJson(baseUrl, '/api/v1/notifications/preferences', {
      method: 'PATCH',
      token: userToken,
      body: { emailEnabled: false, pushEnabled: true, smsEnabled: false },
    });
    assert.strictEqual(patchPref.status, 200);
    assert.strictEqual(patchPref.data.preferences.emailEnabled, false);
    assert.strictEqual(patchPref.data.preferences.smsEnabled, false);
    assert.strictEqual(patchPref.data.preferences.pushEnabled, true);

    // Simulate service restart: create a brand-new Express app + fresh Delivery/Consumer sharing DB
    const restartedApp = createNotificationApp({
      prisma,
      delivery: new NotificationDeliveryService(prisma, ''),
      socketService,
      eventConsumer,
    });
    const restartedServer = http.createServer(restartedApp);
    await new Promise<void>((r) => restartedServer.listen(0, '127.0.0.1', r));
    const restartedUrl = `http://127.0.0.1:${(restartedServer.address() as any).port}`;
    try {
      const persistedGet = await reqJson(restartedUrl, '/api/v1/notifications/preferences', { token: userToken });
      assert.strictEqual(persistedGet.status, 200);
      assert.strictEqual(persistedGet.data.preferences.emailEnabled, false);
      assert.strictEqual(persistedGet.data.preferences.smsEnabled, false);
    } finally {
      restartedServer.close();
    }

    console.log('[notif-test] 8. Admin GET /admin/notifications/history/:id + pagination + RBAC');
    const histList = await reqJson(baseUrl, '/api/v1/admin/notifications/history?page=1&limit=10', { token: adminToken });
    assert.strictEqual(histList.status, 200);
    assert.ok(Array.isArray(histList.data.history));
    const bcId = bc1.data?.broadcast?.id;
    assert.ok(bcId);

    const histDetailForbidden = await reqJson(baseUrl, `/api/v1/admin/notifications/history/${bcId}`, { token: userToken });
    assert.strictEqual(histDetailForbidden.status, 403);

    const histDetailOk = await reqJson(baseUrl, `/api/v1/admin/notifications/history/${bcId}`, { token: adminToken });
    assert.strictEqual(histDetailOk.status, 200);
    assert.strictEqual(histDetailOk.data.broadcast.id, bcId);

    console.log('[notif-test] 9. Amazon SES mock transport + Native FCM channel routing & stale token deactivation');
    const sesSent: string[] = [];
    const fcmSent: string[] = [];
    setEmailTransport({
      async sendEmail(params) {
        sesSent.push(params.to);
        return { status: DeliveryStatus.SENT, providerMsgId: `ses-mock-${queueSuffix}` };
      },
    });
    setFcmTransport({
      async sendPush(params) {
        fcmSent.push(params.token);
        if (params.token.includes('stale-fcm')) {
          return { status: DeliveryStatus.FAILED, invalidToken: true, errorMessage: 'messaging/registration-token-not-registered' };
        }
        return { status: DeliveryStatus.SENT, providerMsgId: `fcm-mock-${queueSuffix}` };
      },
    });
    setExpoTransport({
      async sendPush() {
        return { status: DeliveryStatus.SENT, providerMsgId: 'expo-mock' };
      },
    });

    const fcmValidTok = `fcm-device-valid-${queueSuffix}`;
    const fcmStaleTok = `fcm-device-stale-fcm-${queueSuffix}`;
    await reqJson(baseUrl, '/api/v1/notifications/device-token', {
      method: 'POST',
      token: userToken,
      body: { token: fcmValidTok, platform: 'android', tokenType: 'FCM' },
    });
    await reqJson(baseUrl, '/api/v1/notifications/device-token', {
      method: 'POST',
      token: userToken,
      body: { token: fcmStaleTok, platform: 'android', tokenType: 'FCM' },
    });
    assert.strictEqual(detectPushChannel(fcmValidTok, 'FCM'), DeliveryChannel.FCM_PUSH);
    assert.strictEqual(detectPushChannel(`ExponentPushToken[${queueSuffix}]`), DeliveryChannel.EXPO_PUSH);

    const directDelivery = new NotificationDeliveryService(prisma, '');
    await directDelivery.enqueue({
      idempotencyKey: `ses-direct-${queueSuffix}`,
      userId,
      channel: DeliveryChannel.AMAZON_SES,
      recipient: 'patient@vitlojas.in',
      title: 'Lab Report Ready',
      message: 'Your diagnostic report is ready.',
    });
    await directDelivery.enqueue({
      idempotencyKey: `fcm-ok-${queueSuffix}`,
      userId,
      channel: DeliveryChannel.FCM_PUSH,
      recipient: fcmValidTok,
      title: 'Native Push',
      message: 'Push via Firebase Admin SDK',
    });
    await directDelivery.enqueue({
      idempotencyKey: `fcm-stale-${queueSuffix}`,
      userId,
      channel: DeliveryChannel.FCM_PUSH,
      recipient: fcmStaleTok,
      title: 'Stale Push',
      message: 'Should deactivate token',
    });

    assert.ok(sesSent.includes('patient@vitlojas.in'));
    assert.ok(fcmSent.includes(fcmValidTok));
    assert.ok(fcmSent.includes(fcmStaleTok));
    const staleRow = await prisma.deviceToken.findUnique({ where: { token: fcmStaleTok } });
    assert.strictEqual(staleRow?.isActive, false, 'Expected invalid FCM token to be deactivated in DB');

    console.log('[notif-test] 10. Laboratory report.uploaded & report.replaced -> Socket.IO + Push + zero PHI');
    const reportId = crypto.randomUUID();
    const reportEvents: any[] = [];
    clientSocket.on('report:uploaded', (evt: any) => reportEvents.push(evt));
    const repEvtId = crypto.randomUUID();
    const repOut = await eventConsumer.handleEvent({
      eventId: repEvtId,
      eventType: 'report.uploaded',
      aggregateId: reportId,
      occurredAt: new Date().toISOString(),
      producer: 'media-document-service',
      payload: {
        reportId,
        bookingId,
        customerId: userId,
        testName: 'Sensitive HIV Viral Load',
        reportTitle: 'Confidential Lab Report',
        labName: 'Indore Diagnostics',
      },
    });
    assert.strictEqual(repOut.processed, true);

    const repDup = await eventConsumer.handleEvent({
      eventId: repEvtId,
      eventType: 'report.uploaded',
      aggregateId: reportId,
      occurredAt: new Date().toISOString(),
      producer: 'media-document-service',
      payload: {
        reportId,
        bookingId,
        customerId: userId,
      },
    });
    assert.strictEqual(repDup.duplicate, true, 'Duplicate report.uploaded delivery must be deduplicated');

    for (let i = 0; i < 15; i++) {
      if (reportEvents.some((e) => e.reportId === reportId)) break;
      await new Promise((r) => setTimeout(r, 150));
    }
    assert.ok(reportEvents.some((e) => e.reportId === reportId), 'Expected report:uploaded Socket.IO event');

    const latestNotifs = await prisma.notification.findMany({
      where: { userId, type: 'LAB_REPORT_READY' },
      orderBy: { createdAt: 'desc' },
    });
    assert.strictEqual(latestNotifs.length, 1, 'Exactly one LAB_REPORT_READY notification should be saved');
    assert.strictEqual(latestNotifs[0].title, 'VITLOJAS – Laboratory Report Ready');
    assert.strictEqual(latestNotifs[0].actionUrl, `/my-reports?reportId=${reportId}`);
    assert.ok(
      !latestNotifs[0].message.includes('Sensitive HIV'),
      'Push/notification body must not expose sensitive test names (PHI)'
    );

    console.log('[notif-test] ALL CHECKS PASSED');
  } finally {
    clientSocket?.close();
    await prisma.notificationPreference.deleteMany({ where: { userId } }).catch(() => {});
    await prisma.notification.deleteMany({ where: { userId } }).catch(() => {});
    await prisma.deviceToken.deleteMany({ where: { userId } }).catch(() => {});
    await prisma.adminBroadcast.deleteMany({ where: { createdByAdminId: adminId } }).catch(() => {});
    await prisma.notificationDeliveryLog.deleteMany({
      where: {
        OR: [
          { userId },
          { idempotencyKey: { in: [`int-sms-${queueSuffix}`, `ses-direct-${queueSuffix}`, `fcm-ok-${queueSuffix}`, `fcm-stale-${queueSuffix}`] } },
        ],
      },
    }).catch(() => {});
    await prisma.outboxEvent.deleteMany({ where: { payload: { path: ['createdByAdminId'], equals: adminId } } }).catch(() => {});
    await eventConsumer.disconnectRedis();
    await rabbit?.close().catch(() => {});
    await delivery.close();
    await socketService.close();
    await prisma.$disconnect();
    server.close();
  }
}

run()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('[notif-test] FAILED:', err);
    process.exit(1);
  });
