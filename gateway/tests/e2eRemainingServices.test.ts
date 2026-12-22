import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import jwt from 'jsonwebtoken';

process.env.DATABASE_URL =
  process.env.DATABASE_URL || 'postgresql://svc_identity:vitlojas_identity_dev_pw@127.0.0.1:5432/db_identity?schema=public';
process.env.REDIS_URL = process.env.REDIS_URL || 'redis://:vitlojas_redis_dev_pw@127.0.0.1:6379';

const IDENTITY_DB_URL =
  'postgresql://svc_identity:vitlojas_identity_dev_pw@127.0.0.1:5432/db_identity?schema=public';
const DIRECTORY_DB_URL =
  'postgresql://svc_directory:vitlojas_directory_dev_pw@127.0.0.1:5432/db_directory?schema=public';
const CATALOG_DB_URL =
  'postgresql://svc_catalog:vitlojas_catalog_dev_pw@127.0.0.1:5432/db_catalog?schema=public';
const BOOKING_DB_URL =
  'postgresql://svc_booking:vitlojas_booking_dev_pw@127.0.0.1:5432/db_booking?schema=public';
const PAYMENT_DB_URL =
  'postgresql://svc_payment:vitlojas_payment_dev_pw@127.0.0.1:5432/db_payment?schema=public';
const NOTIFICATION_DB_URL =
  'postgresql://svc_notification:vitlojas_notification_dev_pw@127.0.0.1:5432/db_notification?schema=public';
const MEDIA_DB_URL =
  'postgresql://svc_media:vitlojas_media_dev_pw@127.0.0.1:5432/db_media?schema=public';
const COMPLIANCE_DB_URL =
  'postgresql://svc_compliance:vitlojas_compliance_dev_pw@127.0.0.1:5432/db_compliance?schema=public';
const RABBIT_URL = process.env.RABBITMQ_URL || 'amqp://vitlojas_rmq:vitlojas_rmq_dev_pw@127.0.0.1:5672';

const { createGatewayApp } = require('../src/app');
const { loadGatewayConfig } = require('../src/config');
const { attachSocketUpgradeProxy } = require('../src/proxy/httpProxy');
const { OutboxRelay, RabbitMqClient } = require('../../packages/shared-messaging/dist');
const { io: ioClient } = require('../../services/notification-realtime-service/node_modules/socket.io-client');

const { createIdentityApp } = require('../../services/identity-service/dist/app');
const { setSmsTransport } = require('../../services/identity-service/dist/services/smsService');
const { directoryConfig } = require('../../services/directory-service/dist/config');
const { createDirectoryApp } = require('../../services/directory-service/dist/app');
const { catalogConfig } = require('../../services/catalog-pricing-service/dist/config');
const { createCatalogApp } = require('../../services/catalog-pricing-service/dist/app');

const { bookingConfig } = require('../../services/booking-dispatch-service/dist/config');
const { createBookingApp } = require('../../services/booking-dispatch-service/dist/app');
const { BookingEventConsumer } = require('../../services/booking-dispatch-service/dist/services/eventConsumerService');

const { paymentConfig } = require('../../services/payment-ledger-service/dist/config');
const { createPaymentApp } = require('../../services/payment-ledger-service/dist/app');
const { PaymentEventConsumer } = require('../../services/payment-ledger-service/dist/services/paymentEventConsumer');
const { computeRazorpayOrderSignature } = require('../../services/payment-ledger-service/dist/utils/paymentUtils');

const { notificationConfig } = require('../../services/notification-realtime-service/dist/config');
const { createNotificationApp } = require('../../services/notification-realtime-service/dist/app');
const { NotificationDeliveryService } = require('../../services/notification-realtime-service/dist/services/deliveryProviders');
const { NotificationEventConsumer } = require('../../services/notification-realtime-service/dist/services/notificationEventConsumer');
const { RealtimeSocketService } = require('../../services/notification-realtime-service/dist/services/realtimeSocketService');

const { complianceConfig } = require('../../services/compliance-support-service/dist/config');
const { createComplianceApp } = require('../../services/compliance-support-service/dist/app');
const { createMediaApp } = require('../../services/media-document-service/dist/app');

async function waitFor(fn: () => Promise<boolean>, timeoutMs = 8000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await fn()) return true;
    await new Promise((r) => setTimeout(r, 150));
  }
  return false;
}

async function runE2E() {
  console.log('\n=== FULL VITLOJAS PHASE 2 CROSS-SERVICE E2E (GATEWAY + ALL 7 DOMAIN SERVICES) ===\n');

  const otpSink = new Map<string, string>();
  setSmsTransport({
    async sendOtpSms(phone: string, otp: string) {
      otpSink.set(phone, otp);
      return { delivered: true, provider: 'e2e-full-sms-sink' };
    },
  });

  // Boot Identity, Catalog, Directory
  const idCtx = createIdentityApp();
  await idCtx.redis.connect();
  const idServer = http.createServer(idCtx.app);
  await new Promise<void>((r) => idServer.listen(0, '127.0.0.1', r));
  const idUrl = `http://127.0.0.1:${(idServer.address() as any).port}`;

  const { PrismaClient: CatalogPrisma } = require('../../services/catalog-pricing-service/node_modules/@prisma/client');
  const catalogPrisma = new CatalogPrisma({ datasources: { db: { url: CATALOG_DB_URL } } });
  const catalogCtx = createCatalogApp(catalogPrisma);
  await catalogCtx.cache.connect();
  const catServer = http.createServer(catalogCtx.app);
  await new Promise<void>((r) => catServer.listen(0, '127.0.0.1', r));
  const catUrl = `http://127.0.0.1:${(catServer.address() as any).port}`;

  directoryConfig.identityServiceUrl = idUrl;
  directoryConfig.catalogServiceUrl = catUrl;
  const { PrismaClient: DirectoryPrisma } = require('../../services/directory-service/node_modules/@prisma/client');
  const dirPrisma = new DirectoryPrisma({ datasources: { db: { url: DIRECTORY_DB_URL } } });
  const dirCtx = createDirectoryApp(dirPrisma);
  await dirCtx.identitySync.connectRedis();
  const dirServer = http.createServer(dirCtx.app);
  await new Promise<void>((r) => dirServer.listen(0, '127.0.0.1', r));
  const dirUrl = `http://127.0.0.1:${(dirServer.address() as any).port}`;
  catalogConfig.directoryServiceUrl = dirUrl;

  // Boot Booking Dispatch
  const { PrismaClient: BookingPrisma } = require('../../services/booking-dispatch-service/node_modules/@prisma/client');
  const bookPrisma = new BookingPrisma({ datasources: { db: { url: BOOKING_DB_URL } } });
  const bookConsumer = new BookingEventConsumer(bookPrisma, bookingConfig.redisUrl);
  await bookConsumer.connectRedis();
  const bookApp = createBookingApp({ prisma: bookPrisma, eventConsumer: bookConsumer });
  const bookServer = http.createServer(bookApp);
  await new Promise<void>((r) => bookServer.listen(0, '127.0.0.1', r));
  const bookUrl = `http://127.0.0.1:${(bookServer.address() as any).port}`;

  // Boot Payment Ledger
  const { PrismaClient: PaymentPrisma } = require('../../services/payment-ledger-service/node_modules/@prisma/client');
  const payPrisma = new PaymentPrisma({ datasources: { db: { url: PAYMENT_DB_URL } } });
  const payConsumer = new PaymentEventConsumer(payPrisma, paymentConfig.redisUrl);
  await payConsumer.connectRedis();
  const payApp = createPaymentApp({ prisma: payPrisma, eventConsumer: payConsumer });
  const payServer = http.createServer(payApp);
  await new Promise<void>((r) => payServer.listen(0, '127.0.0.1', r));
  const payUrl = `http://127.0.0.1:${(payServer.address() as any).port}`;

  // Boot Notification Realtime
  const { PrismaClient: NotifPrisma } = require('../../services/notification-realtime-service/node_modules/@prisma/client');
  const notifPrisma = new NotifPrisma({ datasources: { db: { url: NOTIFICATION_DB_URL } } });
  const delivery = new NotificationDeliveryService(
    notifPrisma,
    notificationConfig.redisUrl,
    `e2e-notif-${crypto.randomBytes(3).toString('hex')}`
  );
  delivery.startWorker(async (job: any) => ({
    providerName: `${job.channel}-E2E`,
    status: 'SENT',
    providerMsgId: `e2e_${Date.now()}`,
  }));
  const socketService = new RealtimeSocketService();
  const notifConsumer = new NotificationEventConsumer(notifPrisma, delivery, socketService, notificationConfig.redisUrl);
  await notifConsumer.connectRedis();
  const notifApp = createNotificationApp({ prisma: notifPrisma, delivery, socketService, eventConsumer: notifConsumer });
  const notifServer = http.createServer(notifApp);
  await socketService.attach(notifServer, true);
  await new Promise<void>((r) => notifServer.listen(0, '127.0.0.1', r));
  const notifUrl = `http://127.0.0.1:${(notifServer.address() as any).port}`;

  // Boot Compliance Support
  const { PrismaClient: CompPrisma } = require('../../services/compliance-support-service/node_modules/@prisma/client');
  const compPrisma = new CompPrisma({ datasources: { db: { url: COMPLIANCE_DB_URL } } });
  const compApp = createComplianceApp({ prisma: compPrisma });
  const compServer = http.createServer(compApp);
  await new Promise<void>((r) => compServer.listen(0, '127.0.0.1', r));
  const compUrl = `http://127.0.0.1:${(compServer.address() as any).port}`;

  // Boot Media Document Service
  const { PrismaClient: MediaPrisma } = require('../../services/media-document-service/node_modules/@prisma/client');
  const mediaPrisma = new MediaPrisma({ datasources: { db: { url: MEDIA_DB_URL } } });
  const mediaCtx = createMediaApp(mediaPrisma);
  const mediaServer = http.createServer(mediaCtx.app);
  await new Promise<void>((r) => mediaServer.listen(0, '127.0.0.1', r));
  const mediaUrl = `http://127.0.0.1:${(mediaServer.address() as any).port}`;

  // Cross-wire internal URLs
  bookingConfig.directoryServiceUrl = dirUrl;
  bookingConfig.catalogServiceUrl = catUrl;
  bookingConfig.paymentServiceUrl = payUrl;
  bookingConfig.complianceServiceUrl = compUrl;
  paymentConfig.bookingServiceUrl = bookUrl;
  paymentConfig.directoryServiceUrl = dirUrl;
  paymentConfig.complianceServiceUrl = compUrl;
  notificationConfig.identityServiceUrl = idUrl;
  notificationConfig.directoryServiceUrl = dirUrl;
  complianceConfig.bookingServiceUrl = bookUrl;
  complianceConfig.directoryServiceUrl = dirUrl;

  // Boot API Gateway
  const gwCtx = createGatewayApp({
    port: 0,
    rateLimitEnabled: false,
    services: {
      identity: idUrl,
      directory: dirUrl,
      catalog: catUrl,
      media: mediaUrl,
      booking: bookUrl,
      payment: payUrl,
      notification: notifUrl,
      compliance: compUrl,
    },
  });
  await gwCtx.redis.connect();
  const gwServer = http.createServer(gwCtx.app);
  attachSocketUpgradeProxy(gwServer, gwCtx.config);
  await new Promise<void>((r) => gwServer.listen(0, '127.0.0.1', r));
  const gwBase = `http://127.0.0.1:${(gwServer.address() as any).port}`;

  // Wire paymentServiceUrl, bookingServiceUrl & complianceServiceUrl for cross-service compatibility endpoints
  directoryConfig.paymentServiceUrl = payUrl;
  directoryConfig.bookingServiceUrl = bookUrl;
  directoryConfig.complianceServiceUrl = compUrl;
  complianceConfig.paymentServiceUrl = payUrl;

  // Wire OutboxRelays + RabbitMQ Consumers
  const rabbit = new RabbitMqClient({ url: RABBIT_URL });
  await rabbit.getChannel();
  await dirCtx.identitySync.startRabbitConsumer(rabbit);
  await bookConsumer.startRabbitConsumer(rabbit);
  await payConsumer.startRabbitConsumer(rabbit);
  await notifConsumer.startRabbitConsumer(rabbit);

  const idRelay = new OutboxRelay({ databaseUrl: IDENTITY_DB_URL, producerName: 'identity-service', rabbitClient: rabbit });
  const bookRelay = new OutboxRelay({ databaseUrl: BOOKING_DB_URL, producerName: 'booking-dispatch-service', rabbitClient: rabbit });
  const payRelay = new OutboxRelay({ databaseUrl: PAYMENT_DB_URL, producerName: 'payment-ledger-service', rabbitClient: rabbit });
  const compRelay = new OutboxRelay({ databaseUrl: COMPLIANCE_DB_URL, producerName: 'compliance-support-service', rabbitClient: rabbit });

  const flushAllOutboxes = async () => {
    await Promise.all([idRelay.flushOnce(), bookRelay.flushOnce(), payRelay.flushOnce(), compRelay.flushOnce()]);
  };

  const gwConfig = loadGatewayConfig();
  const suffix = Date.now().toString().slice(-6);
  const custPhone = `97${Math.floor(10000000 + Math.random() * 89999999)}`;
  const provPhone = `96${Math.floor(10000000 + Math.random() * 89999999)}`;
  const labPhone = `98${Math.floor(10000000 + Math.random() * 89999999)}`;

  const createdUserIds: string[] = [];
  const createdCatIds: string[] = [];
  const createdServiceIds: string[] = [];
  const createdBookingIds: string[] = [];
  const createdComplaintIds: string[] = [];
  const idCountersBefore = await idCtx.prisma.idCounter.findMany();
  let custSocket: any = null;

  try {
    // Seed Admin
    const adminUser = await idCtx.prisma.user.create({
      data: {
        carePulseId: `CP-ADM-E2E${suffix}`,
        email: `e2e_rem_admin_${suffix}@vitlojas.in`,
        phone: `99${Math.floor(10000000 + Math.random() * 89999999)}`,
        role: 'ADMIN',
        verificationStatus: 'VERIFIED',
        isActive: true,
      },
    });
    createdUserIds.push(adminUser.id);
    const adminToken = jwt.sign(
      { id: adminUser.id, role: 'ADMIN', email: adminUser.email, tokenVersion: 0, jti: crypto.randomUUID() },
      gwConfig.jwtSecret,
      { expiresIn: '1h' }
    );

    // 1. Gateway security blocks internal endpoints externally
    for (const p of ['/api/v1/bookings/internal/abc', '/api/v1/settlements/internal/restriction/abc', '/api/v1/policies/internal/booking-snapshot', '/api/v1/notifications/internal/dispatch', '/api/v1/directory/internal/actor-summary/abc']) {
      const blocked = await fetch(`${gwBase}${p}`);
      assert.equal(blocked.status, 403, `Expected Gateway to block external access to ${p}`);
    }
    console.log('  ✓ PASS: Gateway blocks all new internal cross-service endpoints (403)');

    // 2. Catalog Setup (Physio Category + 2 Blood Tests)
    const physioCatRes = await fetch(`${gwBase}/api/v1/services/categories`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        name: `Physiotherapy_${suffix}`,
        description: 'Home visit physiotherapy',
        basePrice: 1000,
        commissionType: 'PERCENTAGE',
        commissionRate: 20,
      }),
    });
    assert.equal(physioCatRes.status, 201);
    const physioCat = ((await physioCatRes.json()) as any).category;
    createdCatIds.push(physioCat.id);

    const labCatRes = await fetch(`${gwBase}/api/v1/services/categories`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ name: `Pathology_${suffix}`, description: 'Diagnostic blood tests' }),
    });
    const labCat = ((await labCatRes.json()) as any).category;
    createdCatIds.push(labCat.id);

    const createSvc = async (categoryId: string, name: string, basePrice: number, testCategory?: string) => {
      const r = await fetch(`${gwBase}/api/v1/services`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
          categoryId,
          name,
          description: name,
          basePrice,
          testCategory: testCategory || 'Physiotherapy',
          visitChargeType: testCategory ? 'PAID' : 'FREE',
          visitChargeAmount: testCategory ? 75 : 0,
        }),
      });
      assert.equal(r.status, 201);
      const s = ((await r.json()) as any).service;
      createdServiceIds.push(s.id);
      return s;
    };
    const physioSvc = await createSvc(physioCat.id, `Ortho Session ${suffix}`, 1000);
    const bt1 = await createSvc(labCat.id, `CBC Test ${suffix}`, 200, 'Blood Test');
    const btExact150 = await createSvc(labCat.id, `Lipid Addon ${suffix}`, 150, 'Blood Test');
    const bt2 = await createSvc(labCat.id, `Sugar Test ${suffix}`, 200, 'Blood Test');

    // 3. Register Customer, Provider & Lab Owner through Gateway -> Outbox -> Directory
    const registerUser = async (role: 'customer' | 'provider' | 'lab', phone: string, email: string, extra: any) => {
      const s = await fetch(`${gwBase}/api/v1/auth/register/send-phone-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone }),
      });
      assert.equal(s.status, 200);
      const r = await fetch(`${gwBase}/api/v1/auth/register/${role}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, email, phoneOtp: otpSink.get(phone), ...extra }),
      });
      assert.equal(r.status, 201);
      const d: any = await r.json();
      createdUserIds.push(d.user.id);
      return d;
    };

    const custReg = await registerUser('customer', custPhone, `e2ecus_${suffix}@gmail.com`, { fullName: 'Patient One' });
    const provReg = await registerUser('provider', provPhone, `e2eprv_${suffix}@gmail.com`, {
      fullName: 'Dr. Vikram Physio',
      categoryId: physioCat.id,
      qualification: 'MPT',
      experienceYears: 5,
    });
    const labReg = await registerUser('lab', labPhone, `e2elab_${suffix}@gmail.com`, {
      fullName: 'Lab Director',
      labName: `City Diagnostics ${suffix}`,
      city: 'Jaipur',
    });

    await flushAllOutboxes();
    const synced = await waitFor(async () => {
      const [c, p, l] = await Promise.all([
        dirPrisma.customerProfile.findUnique({ where: { userId: custReg.user.id } }),
        dirPrisma.providerProfile.findUnique({ where: { userId: provReg.user.id } }),
        dirPrisma.labProfile.findUnique({ where: { userId: labReg.user.id } }),
      ]);
      return Boolean(c && p && l);
    });
    assert.equal(synced, true);

    // Admin verifies Provider & Lab
    for (const uid of [provReg.user.id, labReg.user.id]) {
      const vr = await fetch(`${gwBase}/api/v1/verifications/${uid}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ status: 'VERIFIED' }),
      });
      assert.equal(vr.status, 200);
    }

    // 4. Customer connects live Socket.IO through Gateway WebSocket upgrade proxy!
    const liveSocketEvents: any[] = [];
    custSocket = ioClient(gwBase, { auth: { token: custReg.token }, transports: ['websocket'] });
    await new Promise<void>((res, rej) => {
      custSocket.on('connect', res);
      custSocket.on('connect_error', rej);
    });
    custSocket.on('notification:new', (evt: any) => liveSocketEvents.push(evt));

    // 5. Blood Test Cart strict > ₹350 rule check (200 + 150 = ₹350 -> charged; 200 + 200 = ₹400 -> FREE) & checkout
    const labProf = await dirPrisma.labProfile.findUniqueOrThrow({ where: { userId: labReg.user.id } });
    const addBt1 = await fetch(`${gwBase}/api/v1/cart/add`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custReg.token}` },
      body: JSON.stringify({ serviceId: bt1.id, labId: labProf.id }),
    });
    assert.equal(addBt1.status, 200);
    assert.equal(((await addBt1.json()) as any).cart.visitingCharge, 75);

    const addExact350 = await fetch(`${gwBase}/api/v1/cart/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custReg.token}` },
      body: JSON.stringify({ serviceId: btExact150.id, labId: labProf.id }),
    });
    assert.equal(addExact350.status, 200);
    const exactCartJson: any = await addExact350.json();
    assert.equal(exactCartJson.cart.subtotal, 350);
    assert.equal(exactCartJson.cart.visitingCharge, 75, 'Subtotal === 350 must STILL incur visiting charge');

    await fetch(`${gwBase}/api/v1/cart/items/${btExact150.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${custReg.token}` },
    });

    const addBt2 = await fetch(`${gwBase}/api/v1/cart/add`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custReg.token}` },
      body: JSON.stringify({ serviceId: bt2.id, labId: labProf.id }),
    });
    assert.equal(addBt2.status, 200);
    assert.equal(((await addBt2.json()) as any).cart.visitingCharge, 0);

    const cartCheckout = await fetch(`${gwBase}/api/v1/cart/checkout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custReg.token}` },
      body: JSON.stringify({
        bookingDate: '2026-12-22',
        timeSlot: { startTime: '08:00', endTime: '09:00' },
        serviceAddress: { street: 'Bapu Nagar', city: 'Jaipur' },
      }),
    });
    assert.equal(cartCheckout.status, 201);
    const labBooking = ((await cartCheckout.json()) as any).booking;
    createdBookingIds.push(labBooking.id);
    console.log('  ✓ PASS: Blood test ₹350 multi-test cart + checkout through Gateway verified');

    // 6. Online Physiotherapy Booking -> Accept -> GPS -> Start OTP -> Complete (no 2nd OTP) -> Payment HMAC -> Outbox Paid Sync
    const createBookRes = await fetch(`${gwBase}/api/v1/bookings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custReg.token}` },
      body: JSON.stringify({
        serviceCategoryId: physioCat.id,
        serviceId: physioSvc.id,
        bookingDate: new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }),
        timeSlot: { startTime: '10:00', endTime: '11:00' },
        serviceAddress: { street: 'Malviya Nagar', city: 'Jaipur', latitude: 26.85, longitude: 75.81 },
      }),
    });
    assert.equal(createBookRes.status, 201);
    const onlineBooking = ((await createBookRes.json()) as any).booking;
    createdBookingIds.push(onlineBooking.id);
    assert.equal(onlineBooking.totalAmount, 1000);
    assert.equal(onlineBooking.platformCommission, 200);
    assert.equal(onlineBooking.providerAmount, 800);

    const accRes = await fetch(`${gwBase}/api/v1/bookings/${onlineBooking.id}/accept`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${provReg.token}` },
    });
    assert.equal(accRes.status, 200);
    await flushAllOutboxes();
    assert.equal(await waitFor(async () => liveSocketEvents.some((e) => e.type === 'BOOKING_ACCEPTED')), true);

    await fetch(`${gwBase}/api/v1/bookings/${onlineBooking.id}/location`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${provReg.token}` },
      body: JSON.stringify({ latitude: 26.86, longitude: 75.82 }),
    });
    const liveLoc = await fetch(`${gwBase}/api/v1/bookings/${onlineBooking.id}/live-location`, {
      headers: { Authorization: `Bearer ${custReg.token}` },
    });
    assert.equal(((await liveLoc.json()) as any).location.latitude, 26.86);

    const startRes = await fetch(`${gwBase}/api/v1/bookings/${onlineBooking.id}/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${provReg.token}` },
      body: JSON.stringify({ otp: onlineBooking.serviceOtp }),
    });
    assert.equal(startRes.status, 200);

    const completeRes = await fetch(`${gwBase}/api/v1/bookings/${onlineBooking.id}/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${provReg.token}` },
      body: JSON.stringify({ cashCollected: false }),
    });
    assert.equal(completeRes.status, 200);
    await flushAllOutboxes();

    const payInit = await fetch(`${gwBase}/api/v1/payments/initiate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custReg.token}` },
      body: JSON.stringify({ bookingId: onlineBooking.id }),
    });
    assert.equal(payInit.status, 201);
    const payOrder = ((await payInit.json()) as any).order;

    const sig = computeRazorpayOrderSignature(payOrder.id, `pay_e2e_${suffix}`);
    const payVer = await fetch(`${gwBase}/api/v1/payments/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custReg.token}` },
      body: JSON.stringify({
        bookingId: onlineBooking.id,
        razorpay_order_id: payOrder.id,
        razorpay_payment_id: `pay_e2e_${suffix}`,
        razorpay_signature: sig,
      }),
    });
    assert.equal(payVer.status, 200);
    await flushAllOutboxes();

    const syncedPaidBooking = await waitFor(async () => {
      const b = await bookPrisma.booking.findUnique({ where: { id: onlineBooking.id } });
      return b?.paymentStatus === 'PAID' && b?.status === 'PAID';
    });
    assert.equal(syncedPaidBooking, true);
    console.log('  ✓ PASS: Online booking lifecycle + Socket.IO push + Razorpay HMAC + RabbitMQ payment sync verified');

    // 7. Cash Settlement Overdue Restriction -> Admin Verify Restores Access
    const cashBookCreate = await fetch(`${gwBase}/api/v1/bookings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custReg.token}` },
      body: JSON.stringify({
        serviceCategoryId: physioCat.id,
        serviceId: physioSvc.id,
        bookingDate: '2026-12-23',
        timeSlot: { startTime: '15:00', endTime: '16:00' },
        serviceAddress: { street: 'Tonk Road', city: 'Jaipur' },
      }),
    });
    const cashBooking = ((await cashBookCreate.json()) as any).booking;
    createdBookingIds.push(cashBooking.id);

    await fetch(`${gwBase}/api/v1/bookings/${cashBooking.id}/accept`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${provReg.token}` },
    });
    await fetch(`${gwBase}/api/v1/bookings/${cashBooking.id}/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${provReg.token}` },
      body: JSON.stringify({ otp: cashBooking.serviceOtp }),
    });
    await fetch(`${gwBase}/api/v1/bookings/${cashBooking.id}/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${provReg.token}` },
      body: JSON.stringify({ cashCollected: true }),
    });
    await flushAllOutboxes();

    const settleCreated = await waitFor(async () => {
      const s = await payPrisma.settlement.findUnique({ where: { bookingId: cashBooking.id } });
      return Boolean(s && Number(s.platformPayableAmount) === 200);
    });
    assert.equal(settleCreated, true);

    await payPrisma.settlement.update({
      where: { bookingId: cashBooking.id },
      data: { paymentDeadline: new Date(Date.now() - 60_000) },
    });

    const thirdBookingCreate = await fetch(`${gwBase}/api/v1/bookings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custReg.token}` },
      body: JSON.stringify({
        serviceCategoryId: physioCat.id,
        serviceId: physioSvc.id,
        bookingDate: '2026-12-24',
        timeSlot: { startTime: '17:00', endTime: '18:00' },
        serviceAddress: { street: 'Mansarovar', city: 'Jaipur' },
      }),
    });
    const thirdBooking = ((await thirdBookingCreate.json()) as any).booking;
    createdBookingIds.push(thirdBooking.id);

    const blockedAccept = await fetch(`${gwBase}/api/v1/bookings/${thirdBooking.id}/accept`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${provReg.token}` },
    });
    assert.equal(blockedAccept.status, 403);
    assert.equal(((await blockedAccept.json()) as any).code, 'CASH_SETTLEMENT_OVERDUE');

    await fetch(`${gwBase}/api/v1/settlements/pay-platform`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${provReg.token}` },
      body: JSON.stringify({ transactionId: `UTR_E2E_${suffix}` }),
    });
    const cashStlRow = await payPrisma.settlement.findUniqueOrThrow({ where: { bookingId: cashBooking.id } });
    const admVerifyStl = await fetch(`${gwBase}/api/v1/settlements/${cashStlRow.id}/verify`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ approved: true }),
    });
    assert.equal(admVerifyStl.status, 200);
    await flushAllOutboxes();

    const restoredAccept = await fetch(`${gwBase}/api/v1/bookings/${thirdBooking.id}/accept`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${provReg.token}` },
    });
    assert.equal(restoredAccept.status, 200);
    console.log('  ✓ PASS: 24h cash settlement restriction & Admin verification restoration verified');

    // 8. Review sync to Directory rating
    const revRes = await fetch(`${gwBase}/api/v1/reviews`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custReg.token}` },
      body: JSON.stringify({ bookingId: onlineBooking.id, rating: 5, comment: 'Top care!' }),
    });
    assert.equal(revRes.status, 201);
    await flushAllOutboxes();
    const ratingSynced = await waitFor(async () => {
      const p = await dirPrisma.providerProfile.findUnique({ where: { userId: provReg.user.id } });
      return Number(p?.reviewCount || 0) >= 1 && Number(p?.rating || 0) === 5;
    });
    assert.equal(ratingSynced, true);
    console.log('  ✓ PASS: Review -> Outbox -> RabbitMQ -> Provider rating update verified');

    // 9. Compliance Policies, Chatbot isolation & Complaint verification
    const custPolRes = await fetch(`${gwBase}/api/v1/policies`, { headers: { Authorization: `Bearer ${custReg.token}` } });
    assert.equal(custPolRes.status, 200);
    const crossPolRes = await fetch(`${gwBase}/api/v1/policies?audience=PROVIDER`, { headers: { Authorization: `Bearer ${custReg.token}` } });
    assert.equal(crossPolRes.status, 403);

    const chatRes = await fetch(`${gwBase}/api/v1/support/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custReg.token}` },
      body: JSON.stringify({ message: 'Explain refund policy' }),
    });
    assert.equal(chatRes.status, 200);
    const chatSessionId = ((await chatRes.json()) as any).session.id;

    const hijackChat = await fetch(`${gwBase}/api/v1/support/chat/sessions/${chatSessionId}`, {
      headers: { Authorization: `Bearer ${provReg.token}` },
    });
    assert.equal(hijackChat.status, 403);

    const cmpRes = await fetch(`${gwBase}/api/v1/support/complaints`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${provReg.token}` },
      body: JSON.stringify({
        bookingId: cashBooking.id,
        reportedUserId: custReg.user.id,
        reportedUserRole: 'CUSTOMER',
        subject: 'Patient gate locked on arrival',
        description: 'Waited 15 mins before OTP verification.',
      }),
    });
    assert.equal(cmpRes.status, 201);
    createdComplaintIds.push(((await cmpRes.json()) as any).complaint.id);
    console.log('  ✓ PASS: Compliance policy isolation, chatbot session isolation & booking-verified complaints passed');

    // 10. Multi-client compatibility checks through Gateway (/api/health, Provider self-cart, owner/financials, invites, monthly earnings)
    const [apiHealth, provCartRes, ownerFinRes, monthlyRes, myInviteRes, pendingCountRes, refundsRes, retiredPwdRes] = await Promise.all([
      fetch(`${gwBase}/api/health`),
      fetch(`${gwBase}/api/v1/cart`, { headers: { Authorization: `Bearer ${provReg.token}` } }),
      fetch(`${gwBase}/api/v1/owner/financials`, { headers: { Authorization: `Bearer ${labReg.token}` } }),
      fetch(`${gwBase}/api/v1/providers/earnings/monthly`, { headers: { Authorization: `Bearer ${provReg.token}` } }),
      fetch(`${gwBase}/api/v1/invites/my-info`, { headers: { Authorization: `Bearer ${custReg.token}` } }),
      fetch(`${gwBase}/api/v1/provider/pending-count`, { headers: { Authorization: `Bearer ${provReg.token}` } }),
      fetch(`${gwBase}/api/v1/refunds`, { headers: { Authorization: `Bearer ${adminToken}` } }),
      fetch(`${gwBase}/api/v1/auth/change-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custReg.token}` },
        body: JSON.stringify({ currentPassword: 'x', newPassword: 'y' }),
      }),
    ]);
    assert.equal(apiHealth.status, 200);
    assert.equal(provCartRes.status, 200);
    assert.equal(ownerFinRes.status, 200);
    assert.equal(monthlyRes.status, 200);
    assert.equal(myInviteRes.status, 200);
    assert.equal(pendingCountRes.status, 200);
    assert.equal(refundsRes.status, 200);
    assert.equal(retiredPwdRes.status, 410);
    console.log('  ✓ PASS: Multi-client API compatibility routes (/api/health, pending-count, refunds, provider cart, owner financials, invites, 410 password) verified');

    // 11. Clinic manual booking & Report/Document Verify compatibility through Gateway
    const clinicManualDeniedForCustomer = await fetch(`${gwBase}/api/v1/bookings/manual`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custReg.token}` },
      body: JSON.stringify({
        serviceCategoryId: physioCat.id,
        bookingDate: '2026-12-26',
        timeSlot: { startTime: '11:00', endTime: '12:00' },
      }),
    });
    assert.equal(clinicManualDeniedForCustomer.status, 403);

    const adminVerifyMissingDoc = await fetch(`${gwBase}/api/v1/admin/verify-document/${crypto.randomUUID()}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ status: 'VERIFIED' }),
    });
    assert.equal(adminVerifyMissingDoc.status, 404);

    const myRepGw = await fetch(`${gwBase}/api/v1/reports/my-reports`, {
      headers: { Authorization: `Bearer ${custReg.token}` },
    });
    assert.equal(myRepGw.status, 200);

    // 12. Phase 6.1 Gateway E2E parity checks: PATCH notifications/preferences, unauth settlements/webhook pass-through, admin user bookings/complaints, reports/:id/download auth
    const patchPrefGw = await fetch(`${gwBase}/api/v1/notifications/preferences`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custReg.token}` },
      body: JSON.stringify({ emailEnabled: true, smsEnabled: false, pushEnabled: true }),
    });
    assert.equal(patchPrefGw.status, 200);
    assert.equal(((await patchPrefGw.json()) as any).preferences.smsEnabled, false);

    // Unauthenticated POST /settlements/webhook reaches payment service (returns 400 from HMAC check, NOT Gateway 401 'Authentication token missing')
    const whGw = await fetch(`${gwBase}/api/v1/settlements/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': 'bad_sig' },
      body: JSON.stringify({ event: 'payment.captured' }),
    });
    assert.equal(whGw.status, 400);
    const whGwJson: any = await whGw.json();
    assert.ok(String(whGwJson.message || '').toLowerCase().includes('signature'));

    // Reports download requires JWT through Gateway
    const unauthRepDl = await fetch(`${gwBase}/api/v1/reports/${crypto.randomUUID()}/download`);
    assert.equal(unauthRepDl.status, 401);
    const authMissingRepDl = await fetch(`${gwBase}/api/v1/reports/${crypto.randomUUID()}/download`, {
      headers: { Authorization: `Bearer ${custReg.token}` },
    });
    assert.equal(authMissingRepDl.status, 404);

    // Admin user bookings & complaints parity aliases through Gateway
    const [admBookGw, admCompGw] = await Promise.all([
      fetch(`${gwBase}/api/v1/admin/users/${custReg.user.carePulseId}/bookings`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      }),
      fetch(`${gwBase}/api/v1/admin/users/${custReg.user.carePulseId}/complaints`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      }),
    ]);
    assert.equal(admBookGw.status, 200);
    assert.ok(Array.isArray(((await admBookGw.json()) as any).bookings));
    assert.equal(admCompGw.status, 200);
    assert.ok(Array.isArray(((await admCompGw.json()) as any).complaints));

    console.log('  ✓ PASS: Gateway routes /bookings/manual RBAC, /admin/verify-document -> Media, /reports/*, /notifications/preferences, /settlements/webhook & /admin/users/:id/bookings|complaints verified');
  } finally {
    custSocket?.close();
    if (createdComplaintIds.length > 0) {
      await compPrisma.complaint.deleteMany({ where: { id: { in: createdComplaintIds } } }).catch(() => {});
    }
    await compPrisma.policyAcceptance.deleteMany({ where: { userId: { in: createdUserIds } } }).catch(() => {});
    await compPrisma.supportChatSession.deleteMany({ where: { userId: { in: createdUserIds } } }).catch(() => {});
    await compPrisma.complianceAuditLog.deleteMany({ where: { actorUserId: { in: createdUserIds } } }).catch(() => {});
    await compPrisma.outboxEvent.deleteMany({ where: { aggregateId: { in: [...createdComplaintIds, ...createdUserIds] } } }).catch(() => {});

    await notifPrisma.notificationPreference.deleteMany({ where: { userId: { in: createdUserIds } } }).catch(() => {});
    await notifPrisma.notification.deleteMany({ where: { userId: { in: createdUserIds } } }).catch(() => {});
    await notifPrisma.deviceToken.deleteMany({ where: { userId: { in: createdUserIds } } }).catch(() => {});
    await notifPrisma.notificationDeliveryLog.deleteMany({ where: { userId: { in: createdUserIds } } }).catch(() => {});

    if (createdBookingIds.length > 0) {
      await payPrisma.refund.deleteMany({ where: { bookingId: { in: createdBookingIds } } }).catch(() => {});
      await payPrisma.settlement.deleteMany({ where: { bookingId: { in: createdBookingIds } } }).catch(() => {});
      await payPrisma.payment.deleteMany({ where: { bookingId: { in: createdBookingIds } } }).catch(() => {});
      await payPrisma.paymentAuditLog.deleteMany({ where: { actorUserId: { in: createdUserIds } } }).catch(() => {});
      await payPrisma.outboxEvent.deleteMany({ where: { aggregateId: { in: [...createdBookingIds, ...createdUserIds] } } }).catch(() => {});

      await bookPrisma.review.deleteMany({ where: { bookingId: { in: createdBookingIds } } }).catch(() => {});
      await bookPrisma.outboxEvent.deleteMany({ where: { aggregateId: { in: createdBookingIds } } }).catch(() => {});
      await bookPrisma.booking.deleteMany({ where: { id: { in: createdBookingIds } } }).catch(() => {});
    }
    await bookPrisma.diagnosticCart.deleteMany({ where: { customerId: { in: createdUserIds } } }).catch(() => {});

    await dirPrisma.providerProfile.deleteMany({ where: { userId: { in: createdUserIds } } }).catch(() => {});
    await dirPrisma.labProfile.deleteMany({ where: { userId: { in: createdUserIds } } }).catch(() => {});
    await dirPrisma.customerProfile.deleteMany({ where: { userId: { in: createdUserIds } } }).catch(() => {});
    await dirPrisma.directoryAuditLog.deleteMany({ where: { actorUserId: { in: createdUserIds } } }).catch(() => {});
    await dirPrisma.outboxEvent.deleteMany({ where: { aggregateId: { in: createdUserIds } } }).catch(() => {});
    await dirPrisma.directoryUserRef.deleteMany({ where: { userId: { in: createdUserIds } } }).catch(() => {});

    if (createdServiceIds.length > 0) await catalogPrisma.service.deleteMany({ where: { id: { in: createdServiceIds } } }).catch(() => {});
    if (createdCatIds.length > 0) await catalogPrisma.serviceCategory.deleteMany({ where: { id: { in: createdCatIds } } }).catch(() => {});
    await catalogPrisma.pricingAuditLog.deleteMany({ where: { adminId: { in: createdUserIds } } }).catch(() => {});
    await catalogPrisma.outboxEvent.deleteMany({ where: { aggregateId: { in: [...createdCatIds, ...createdServiceIds] } } }).catch(() => {});

    await idCtx.prisma.outboxEvent.deleteMany({ where: { aggregateId: { in: createdUserIds } } }).catch(() => {});
    await idCtx.prisma.auditLog.deleteMany({ where: { adminId: { in: createdUserIds } } }).catch(() => {});
    await idCtx.prisma.user.deleteMany({ where: { id: { in: createdUserIds } } }).catch(() => {});
    for (const c of idCountersBefore) {
      await idCtx.prisma.idCounter.update({ where: { key: c.key }, data: { seq: c.seq } }).catch(() => {});
    }

    await Promise.all([
      idRelay.stop().catch(() => {}),
      bookRelay.stop().catch(() => {}),
      payRelay.stop().catch(() => {}),
      compRelay.stop().catch(() => {}),
    ]);
    await rabbit.close().catch(() => {});
    await delivery.close().catch(() => {});
    await socketService.close().catch(() => {});
    gwServer.close();
    mediaServer.close();
    compServer.close();
    notifServer.close();
    payServer.close();
    bookServer.close();
    dirServer.close();
    catServer.close();
    idServer.close();
    await gwCtx.redis.disconnect().catch(() => {});
    await notifConsumer.disconnectRedis().catch(() => {});
    await payConsumer.disconnectRedis().catch(() => {});
    await bookConsumer.disconnectRedis().catch(() => {});
    await dirCtx.identitySync.disconnectRedis().catch(() => {});
    await catalogCtx.cache.disconnect().catch(() => {});
    await idCtx.redis.disconnect().catch(() => {});
    await compPrisma.$disconnect().catch(() => {});
    await mediaPrisma.$disconnect().catch(() => {});
    await notifPrisma.$disconnect().catch(() => {});
    await payPrisma.$disconnect().catch(() => {});
    await bookPrisma.$disconnect().catch(() => {});
    await dirPrisma.$disconnect().catch(() => {});
    await catalogPrisma.$disconnect().catch(() => {});
    await idCtx.prisma.$disconnect().catch(() => {});
  }

  console.log('\n====================================================================');
  console.log(' FULL CROSS-SERVICE E2E SUMMARY: ALL 7 SERVICES + GATEWAY PASSED');
  console.log('====================================================================\n');
}

runE2E()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('[Full Cross-Service E2E Failure]:', err);
    process.exit(1);
  });
