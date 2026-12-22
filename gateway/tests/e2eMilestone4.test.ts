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
const RABBIT_URL = process.env.RABBITMQ_URL || 'amqp://vitlojas_rmq:vitlojas_rmq_dev_pw@127.0.0.1:5672';

const { createGatewayApp } = require('../src/app');
const { loadGatewayConfig } = require('../src/config');
const { OutboxRelay, RabbitMqClient } = require('../../packages/shared-messaging/dist');
const { createIdentityApp } = require('../../services/identity-service/dist/app');
const { setSmsTransport } = require('../../services/identity-service/dist/services/smsService');
const { directoryConfig } = require('../../services/directory-service/dist/config');
const { createDirectoryApp } = require('../../services/directory-service/dist/app');
const { catalogConfig } = require('../../services/catalog-pricing-service/dist/config');
const { createCatalogApp } = require('../../services/catalog-pricing-service/dist/app');

async function waitFor(fn: () => Promise<boolean>, timeoutMs = 6000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await fn()) return true;
    await new Promise((r) => setTimeout(r, 120));
  }
  return false;
}

async function runE2E() {
  console.log('\n=== MILESTONE 4 CROSS-SERVICE E2E TEST (GATEWAY + IDENTITY + OUTBOX/RMQ + DIRECTORY + CATALOG) ===\n');

  const otpSink = new Map<string, string>();
  setSmsTransport({
    async sendOtpSms(phone: string, otp: string) {
      otpSink.set(phone, otp);
      return { delivered: true, provider: 'e2e-m4-sms-sink' };
    },
  });

  // Boot Identity Service
  const idCtx = createIdentityApp();
  const idCountersBefore = await idCtx.prisma.idCounter.findMany();
  await idCtx.redis.connect();
  const idServer = http.createServer(idCtx.app);
  await new Promise<void>((r) => idServer.listen(0, '127.0.0.1', r));
  const idUrl = `http://127.0.0.1:${(idServer.address() as any).port}`;

  // Boot Catalog Service
  const { PrismaClient: CatalogPrisma } = require('../../services/catalog-pricing-service/node_modules/@prisma/client');
  const catalogPrisma = new CatalogPrisma({ datasources: { db: { url: CATALOG_DB_URL } } });
  const catalogCtx = createCatalogApp(catalogPrisma);
  await catalogCtx.cache.connect();
  const catServer = http.createServer(catalogCtx.app);
  await new Promise<void>((r) => catServer.listen(0, '127.0.0.1', r));
  const catUrl = `http://127.0.0.1:${(catServer.address() as any).port}`;

  // Wire Directory <-> Identity & Catalog runtime URLs
  directoryConfig.identityServiceUrl = idUrl;
  directoryConfig.catalogServiceUrl = catUrl;

  const { PrismaClient: DirectoryPrisma } = require('../../services/directory-service/node_modules/@prisma/client');
  const dirPrisma = new DirectoryPrisma({ datasources: { db: { url: DIRECTORY_DB_URL } } });
  const dirCtx = createDirectoryApp(dirPrisma);
  await dirCtx.identitySync.connectRedis();
  const dirServer = http.createServer(dirCtx.app);
  await new Promise<void>((r) => dirServer.listen(0, '127.0.0.1', r));
  const dirUrl = `http://127.0.0.1:${(dirServer.address() as any).port}`;

  // Wire Catalog -> Directory URL for Lab Centre Custom Pricing lookup
  catalogConfig.directoryServiceUrl = dirUrl;

  // Boot API Gateway
  const gwCtx = createGatewayApp({
    port: 0,
    rateLimitEnabled: false,
    services: {
      identity: idUrl,
      directory: dirUrl,
      catalog: catUrl,
      media: idUrl,
      booking: dirUrl,
      payment: dirUrl,
      notification: dirUrl,
      compliance: dirUrl,
    },
  });
  await gwCtx.redis.connect();
  const gwServer = http.createServer(gwCtx.app);
  await new Promise<void>((r) => gwServer.listen(0, '127.0.0.1', r));
  const gwBase = `http://127.0.0.1:${(gwServer.address() as any).port}`;

  // Wire RabbitMQ OutboxRelay (Identity) + Consumer (Directory)
  const rabbit = new RabbitMqClient({ url: RABBIT_URL });
  await rabbit.getChannel();
  await dirCtx.identitySync.startRabbitConsumer(rabbit);
  const idRelay = new OutboxRelay({
    databaseUrl: IDENTITY_DB_URL,
    producerName: 'identity-service',
    rabbitClient: rabbit,
  });

  const gwConfig = loadGatewayConfig();
  const suffix = Date.now().toString().slice(-6);
  const custPhone = `97${Math.floor(10000000 + Math.random() * 89999999)}`;
  const labPhone = `98${Math.floor(10000000 + Math.random() * 89999999)}`;
  const empPhone = `95${Math.floor(10000000 + Math.random() * 89999999)}`;

  const createdUserIds: string[] = [];
  const createdCatIds: string[] = [];
  const createdServiceIds: string[] = [];

  try {
    // Seed temporary Admin in db_identity so Gateway token introspection validates
    const adminUser = await idCtx.prisma.user.create({
      data: {
        carePulseId: `CP-ADM-T${suffix}`,
        email: `e2e_admin_${suffix}@vitlojas.in`,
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

    // 1. Gateway security checks: block external internal routes + enforce RBAC
    const blockedInternal = await fetch(`${gwBase}/api/v1/services/internal/by-ids`, { method: 'POST' });
    assert.equal(blockedInternal.status, 403);
    const blockedLabInt = await fetch(`${gwBase}/api/v1/labs/internal/123/pricing`);
    assert.equal(blockedLabInt.status, 403);

    // 2. Admin creates Lab Test category & blood tests via Gateway
    const catRes = await fetch(`${gwBase}/api/v1/services/categories`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ name: `E2E Pathology_${suffix}`, description: 'Diagnostic tests' }),
    });
    assert.equal(catRes.status, 201);
    const catJson: any = await catRes.json();
    createdCatIds.push(catJson.category.id);

    const makeBloodTest = async (name: string, price: number) => {
      const r = await fetch(`${gwBase}/api/v1/services`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
          categoryId: catJson.category.id,
          name,
          description: `${name} diagnostic test`,
          basePrice: price,
          testCategory: 'Blood Test',
          visitChargeType: 'PAID',
          visitChargeAmount: 30,
        }),
      });
      assert.equal(r.status, 201);
      const j: any = await r.json();
      createdServiceIds.push(j.service.id);
      return j.service;
    };

    const test1 = await makeBloodTest(`CBC E2E ${suffix}`, 200);
    const test2 = await makeBloodTest(`Thyroid E2E ${suffix}`, 200);

    // Verify ₹350 rule through Gateway
    const quoteSingle = await fetch(`${gwBase}/api/v1/pricing/preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ serviceId: test1.id }),
    });
    const qsJson: any = await quoteSingle.json();
    assert.equal(qsJson.calculation.visitingCharges, 30);
    assert.equal(qsJson.calculation.finalPayableAmount, 230);

    const quoteMulti = await fetch(`${gwBase}/api/v1/pricing/preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ multiTestItems: [{ serviceId: test1.id }, { serviceId: test2.id }] }),
    });
    const qmJson: any = await quoteMulti.json();
    assert.equal(qmJson.calculation.customerPrice, 400);
    assert.equal(qmJson.calculation.visitingCharges, 0);
    assert.equal(qmJson.calculation.visitingChargeWaived, true);
    console.log('  ✓ PASS: Gateway -> Catalog Service CRUD & ₹350 visiting threshold verified');

    // 3. Register Customer & Lab Owner via Gateway -> Identity Outbox -> RabbitMQ -> Directory Sync
    const registerViaGateway = async (role: 'customer' | 'lab', phone: string, email: string, bodyExtra: any) => {
      const s = await fetch(`${gwBase}/api/v1/auth/register/send-phone-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone }),
      });
      assert.equal(s.status, 200);
      const r = await fetch(`${gwBase}/api/v1/auth/register/${role}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, email, phoneOtp: otpSink.get(phone), ...bodyExtra }),
      });
      assert.equal(r.status, 201);
      return r.json() as Promise<any>;
    };

    const custReg = await registerViaGateway('customer', custPhone, `e2ecus${suffix}@gmail.com`, {
      fullName: 'E2E Customer',
    });
    createdUserIds.push(custReg.user.id);

    const labReg = await registerViaGateway('lab', labPhone, `e2elab${suffix}@gmail.com`, {
      fullName: 'E2E Lab Owner',
      labName: `Vitlojas Lab ${suffix}`,
      city: 'Indore',
    });
    createdUserIds.push(labReg.user.id);

    // Flush Outbox -> RabbitMQ -> Directory consumer creates profiles in db_directory
    await idRelay.flushOnce();
    const synced = await waitFor(async () => {
      const c = await dirPrisma.customerProfile.findUnique({ where: { userId: custReg.user.id } });
      const l = await dirPrisma.labProfile.findUnique({ where: { userId: labReg.user.id } });
      return Boolean(c && l);
    });
    assert.equal(synced, true, 'Directory Service did not materialize registered Customer/Lab profiles from RabbitMQ');

    // Customer updates profile via Gateway (`/api/v1/auth/customer-profile` routed to directory-service!)
    const custProfUpd = await fetch(`${gwBase}/api/v1/auth/customer-profile`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custReg.token}` },
      body: JSON.stringify({ fullName: 'E2E Customer Updated', gender: 'FEMALE' }),
    });
    assert.equal(custProfUpd.status, 200);

    // Customer must be denied Admin catalog & search routes
    const deniedCustCatalog = await fetch(`${gwBase}/api/v1/services`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custReg.token}` },
      body: JSON.stringify({ name: 'Hack' }),
    });
    assert.equal(deniedCustCatalog.status, 403);
    const deniedUserSearch = await fetch(`${gwBase}/api/v1/users/search`, {
      headers: { Authorization: `Bearer ${custReg.token}` },
    });
    assert.equal(deniedUserSearch.status, 403);
    console.log('  ✓ PASS: Identity -> Outbox -> RabbitMQ -> Directory profile sync & Customer Gateway RBAC verified');

    // 4. Admin verifies Lab -> Lab Owner creates Phlebotomist (VIT-LAB-XXXX) -> Phlebotomist logs in via OTP
    const verLabRes = await fetch(`${gwBase}/api/v1/verifications/${labReg.user.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ status: 'VERIFIED' }),
    });
    assert.equal(verLabRes.status, 200);

    // Set owner photo and add phlebotomist
    await fetch(`${gwBase}/api/v1/owner/profile`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${labReg.token}` },
      body: JSON.stringify({ ownerPhoto: '/api/v1/documents/profile-photo/55555555-5555-5555-5555-555555555555' }),
    });

    const addEmpRes = await fetch(`${gwBase}/api/v1/owner/employees`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${labReg.token}` },
      body: JSON.stringify({
        fullName: 'Rahul E2E Phlebotomist',
        phone: empPhone,
        photo: '/api/v1/documents/profile-photo/66666666-6666-6666-6666-666666666666',
        qualification: 'DMLT',
      }),
    });
    assert.equal(addEmpRes.status, 201);
    const addEmpJson: any = await addEmpRes.json();
    assert.ok(addEmpJson.employeeId.startsWith('VIT-LAB-'));
    createdUserIds.push(addEmpJson.employee.userId);

    // Phlebotomist logs in via existing OTP flow in Identity Service and reads /employee/profile via Gateway!
    const empSendOtp = await fetch(`${gwBase}/api/v1/auth/login/send-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: empPhone, expectedRole: 'LAB_EMPLOYEE' }),
    });
    assert.equal(empSendOtp.status, 200);
    const empVerifyOtp = await fetch(`${gwBase}/api/v1/auth/login/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: empPhone, otp: otpSink.get(empPhone), expectedRole: 'LAB_EMPLOYEE' }),
    });
    assert.equal(empVerifyOtp.status, 200);
    const empAuthJson: any = await empVerifyOtp.json();
    assert.equal(empAuthJson.user.role, 'LAB_EMPLOYEE');

    const empProfileRes = await fetch(`${gwBase}/api/v1/employee/profile`, {
      headers: { Authorization: `Bearer ${empAuthJson.token}` },
    });
    assert.equal(empProfileRes.status, 200);
    const empProfJson: any = await empProfileRes.json();
    assert.equal(empProfJson.employee.employeeId, addEmpJson.employeeId);

    // 5. Cross-service Diagnostic Centre Custom Price Override (`Directory` <-> `Catalog`)
    const ownerCatRes = await fetch(`${gwBase}/api/v1/owner/catalogue`, {
      headers: { Authorization: `Bearer ${labReg.token}` },
    });
    assert.equal(ownerCatRes.status, 200);
    const ownerCatJson: any = await ownerCatRes.json();
    assert.ok(ownerCatJson.catalogue.some((t: any) => t.id === test1.id));

    const overrideRes = await fetch(`${gwBase}/api/v1/owner/catalogue/pricing`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${labReg.token}` },
      body: JSON.stringify({ serviceId: test1.id, customPrice: 360, isEnabled: true }),
    });
    assert.equal(overrideRes.status, 200);

    const labProfileRow = await dirPrisma.labProfile.findUniqueOrThrow({ where: { userId: labReg.user.id } });
    const quoteWithLabOverride = await fetch(`${gwBase}/api/v1/pricing/preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ serviceId: test1.id, labId: labProfileRow.id }),
    });
    assert.equal(quoteWithLabOverride.status, 200);
    const qLabJson: any = await quoteWithLabOverride.json();
    assert.equal(qLabJson.calculation.customerPrice, 360);
    assert.equal(qLabJson.calculation.visitingCharges, 0);
    assert.equal(qLabJson.calculation.visitingChargeWaived, true);
    assert.equal(qLabJson.calculation.pricingRuleApplied.level, 'CENTRE');
    console.log('  ✓ PASS: Lab Owner -> Employee OTP login -> Cross-service CENTRE pricing override (>₹350 FREE) verified');
  } finally {
    await idRelay.stop().catch(() => {});
    await dirPrisma.diagnosticEmployee.deleteMany({ where: { userId: { in: createdUserIds } } }).catch(() => {});
    await dirPrisma.labProfile.deleteMany({ where: { userId: { in: createdUserIds } } }).catch(() => {});
    await dirPrisma.customerProfile.deleteMany({ where: { userId: { in: createdUserIds } } }).catch(() => {});
    await dirPrisma.directoryAuditLog.deleteMany({ where: { actorUserId: { in: createdUserIds } } }).catch(() => {});
    await dirPrisma.outboxEvent.deleteMany({ where: { aggregateId: { in: createdUserIds } } }).catch(() => {});
    await dirPrisma.directoryUserRef.deleteMany({ where: { userId: { in: createdUserIds } } }).catch(() => {});

    if (createdServiceIds.length > 0) {
      await catalogPrisma.service.deleteMany({ where: { id: { in: createdServiceIds } } }).catch(() => {});
    }
    if (createdCatIds.length > 0) {
      await catalogPrisma.serviceCategory.deleteMany({ where: { id: { in: createdCatIds } } }).catch(() => {});
    }
    await catalogPrisma.pricingAuditLog.deleteMany({ where: { adminId: { in: createdUserIds } } }).catch(() => {});
    await catalogPrisma.outboxEvent.deleteMany({
      where: { aggregateId: { in: [...createdCatIds, ...createdServiceIds] } },
    }).catch(() => {});

    await idCtx.prisma.outboxEvent.deleteMany({ where: { aggregateId: { in: createdUserIds } } }).catch(() => {});
    await idCtx.prisma.auditLog.deleteMany({ where: { adminId: { in: createdUserIds } } }).catch(() => {});
    await idCtx.prisma.user.deleteMany({ where: { id: { in: createdUserIds } } }).catch(() => {});
    for (const c of idCountersBefore) {
      await idCtx.prisma.idCounter.update({ where: { key: c.key }, data: { seq: c.seq } }).catch(() => {});
    }

    await rabbit.close().catch(() => {});
    gwServer.close();
    dirServer.close();
    catServer.close();
    idServer.close();
    await gwCtx.redis.disconnect().catch(() => {});
    await dirCtx.identitySync.disconnectRedis().catch(() => {});
    await catalogCtx.cache.disconnect().catch(() => {});
    await idCtx.redis.disconnect().catch(() => {});
    await dirPrisma.$disconnect().catch(() => {});
    await catalogPrisma.$disconnect().catch(() => {});
    await idCtx.prisma.$disconnect().catch(() => {});
  }

  console.log('\n====================================================================');
  console.log(' MILESTONE 4 E2E SUMMARY: ALL CROSS-SERVICE FLOWS PASSED');
  console.log('====================================================================\n');
}

runE2E().catch((err) => {
  console.error('[Milestone 4 E2E Failure]:', err);
  process.exit(1);
});
