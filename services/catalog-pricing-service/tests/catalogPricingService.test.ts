import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import jwt from 'jsonwebtoken';
import { catalogConfig } from '../src/config';
import { createCatalogApp } from '../src/app';
import {
  applyCouponToFinancials,
  calculateCommissionFromFinancialInputs,
  calculatePlanPricing,
} from '../src/utils/commissionCalculator';

process.env.DATABASE_URL =
  process.env.DATABASE_URL || 'postgresql://svc_catalog:vitlojas_catalog_dev_pw@127.0.0.1:5432/db_catalog?schema=public';
process.env.REDIS_URL = process.env.REDIS_URL || 'redis://:vitlojas_redis_dev_pw@127.0.0.1:6379';

function signTestJwt(id: string, role: string, email = `${role.toLowerCase()}@vitlojas.in`) {
  return jwt.sign({ id, role, email }, catalogConfig.jwtSecret, { expiresIn: '1h' });
}

async function runTests() {
  console.log('\n=== MILESTONE 4 STEP 2: CATALOG & PRICING SERVICE TESTS ===\n');

  // 1. Unit tests for pure Commission & Coupon calculations
  const physioSingle = calculatePlanPricing({ category: 'physiotherapy', plan: 'SINGLE' });
  assert.equal(physioSingle.customerPricePerVisit, 450);
  assert.equal(physioSingle.platformCommissionPerVisit, 50);
  assert.equal(physioSingle.providerEarningPerVisit, 400);

  const otMonthly = calculatePlanPricing({ category: 'occupational-therapy', plan: 'MONTHLY' });
  assert.equal(otMonthly.customerPricePerVisit, 530);
  assert.equal(otMonthly.platformCommissionPerVisit, 20);
  assert.equal(otMonthly.providerEarningPerVisit, 510);

  const indepBad = calculateCommissionFromFinancialInputs({
    basePrice: 500,
    commissionType: 'INDEPENDENT',
    platformCommission: 100,
    providerPayout: 350,
  });
  assert.equal(indepBad.reconciled, false);

  const couponSplit = applyCouponToFinancials({
    customerPrice: 500,
    platformCommission: 100,
    providerPayout: 400,
    coupon: { code: 'TEST50', discountType: 'FIXED', discountValue: 50, financialAllocation: 'CAREPULSE' },
  });
  assert.equal(couponSplit.finalCustomerPrice, 450);
  assert.equal(couponSplit.adjustedCommission, 50);
  assert.equal(couponSplit.adjustedProviderPayout, 400);
  assert.equal(couponSplit.reconciled, true);
  console.log('  ✓ PASS: Commission calculator (5 Admin options) & Coupon reconciliation unit tests');

  const ctx = createCatalogApp();
  await ctx.cache.connect();
  const server = http.createServer(ctx.app);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${(server.address() as any).port}`;

  const adminId = crypto.randomUUID();
  const customerId = crypto.randomUUID();
  const adminToken = signTestJwt(adminId, 'ADMIN', 'admin@vitlojas.in');
  const custToken = signTestJwt(customerId, 'CUSTOMER', 'customer@vitlojas.in');

  const createdCatIds: string[] = [];
  const createdServiceIds: string[] = [];
  const createdCouponIds: string[] = [];
  const createdRuleIds: string[] = [];
  const priorActiveRules = await ctx.prisma.globalPricingRule.findMany({ where: { isActive: true } });

  try {
    // 2. Health check & RBAC checks
    const healthRes = await fetch(`${base}/health`);
    assert.equal(healthRes.status, 200);
    const healthJson: any = await healthRes.json();
    assert.equal(healthJson.db, 'connected');

    const unauthGlobal = await fetch(`${base}/api/v1/pricing/global`);
    assert.equal(unauthGlobal.status, 401);

    const custGlobal = await fetch(`${base}/api/v1/pricing/global`, {
      headers: { Authorization: `Bearer ${custToken}` },
    });
    assert.equal(custGlobal.status, 403);

    const noSecretInternal = await fetch(`${base}/api/v1/pricing/internal/quote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(noSecretInternal.status, 403);
    console.log('  ✓ PASS: Healthcheck, JWT RBAC (401/403), and internal-secret guard verified');

    // 3. Create Category & Lab Tests to validate ₹350 visiting threshold
    const catSlugSuffix = Date.now().toString().slice(-6);
    const catRes = await fetch(`${base}/api/v1/services/categories`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        name: `Lab Test_${catSlugSuffix}`,
        description: 'Automated test lab category',
        iconName: 'FlaskConical',
      }),
    });
    assert.equal(catRes.status, 201);
    const catJson: any = await catRes.json();
    const catId = catJson.category.id;
    createdCatIds.push(catId);

    // Override slug directly in DB only? No — test uses testCategory so smart pricing recognizes blood tests regardless!
    const createTestSrv = async (name: string, basePrice: number) => {
      const r = await fetch(`${base}/api/v1/services`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
          categoryId: catId,
          name,
          description: `${name} blood panel`,
          basePrice,
          testCategory: 'Pathology',
          visitChargeType: 'PAID',
          visitChargeAmount: 30,
          commissionType: 'PERCENTAGE',
          commissionValue: 20,
        }),
      });
      assert.equal(r.status, 201);
      const j: any = await r.json();
      createdServiceIds.push(j.service.id);
      return j.service;
    };

    const srv200 = await createTestSrv('CBC Panel 200', 200);
    const srv150 = await createTestSrv('Sugar Panel 150', 150);
    const srv151 = await createTestSrv('Lipid Panel 151', 151);

    // Invalid INDEPENDENT reconciliation must return 400
    const badIndepRes = await fetch(`${base}/api/v1/services`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        categoryId: catId,
        name: 'Broken Split Service',
        description: 'Must fail',
        basePrice: 500,
        commissionType: 'INDEPENDENT',
        platformCommission: 100,
        providerPayout: 300,
      }),
    });
    assert.equal(badIndepRes.status, 400);

    // Quote at exact ₹350 combined (200 + 150) => NOT strictly > 350 => ₹30 visiting charge
    const quote350 = await fetch(`${base}/api/v1/pricing/preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        multiTestItems: [{ serviceId: srv200.id }, { serviceId: srv150.id }],
      }),
    });
    assert.equal(quote350.status, 200);
    const q350Json: any = await quote350.json();
    assert.equal(q350Json.calculation.customerPrice, 350);
    assert.equal(q350Json.calculation.visitingCharges, 30);
    assert.equal(q350Json.calculation.visitingChargeWaived, false);
    assert.equal(q350Json.calculation.finalPayableAmount, 380);

    // Quote at ₹351 combined (200 + 151) => strictly > 350 => ₹0 visiting charge
    const quote351 = await fetch(`${base}/api/v1/pricing/preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        multiTestItems: [{ serviceId: srv200.id }, { serviceId: srv151.id }],
      }),
    });
    assert.equal(quote351.status, 200);
    const q351Json: any = await quote351.json();
    assert.equal(q351Json.calculation.customerPrice, 351);
    assert.equal(q351Json.calculation.visitingCharges, 0);
    assert.equal(q351Json.calculation.visitingChargeWaived, true);
    assert.equal(q351Json.calculation.finalPayableAmount, 351);
    console.log('  ✓ PASS: Authoritative ₹350 visiting-charge threshold (₹350 paid vs ₹351 waived) verified');

    // 4. Dynamic Admin GlobalPricingRule change updates pricing immediately
    const globalUpdate = await fetch(`${base}/api/v1/pricing/global`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        ruleName: 'E2E Threshold Test 500',
        freeVisitingThreshold: 500,
        defaultVisitCharge: 45,
        defaultCommissionValue: 20,
      }),
    });
    assert.equal(globalUpdate.status, 200);
    const gJson: any = await globalUpdate.json();
    createdRuleIds.push(gJson.rule.id);
    assert.equal(gJson.rule.freeVisitingThreshold, 500);

    const quoteAfterRule = await fetch(`${base}/api/v1/pricing/preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        multiTestItems: [{ serviceId: srv200.id }, { serviceId: srv151.id }],
      }),
    });
    const qAfterJson: any = await quoteAfterRule.json();
    assert.equal(qAfterJson.calculation.visitingChargeWaived, false);
    assert.equal(qAfterJson.calculation.visitingCharges, 30);

    // Verify PricingAuditLog & OutboxEvent captured mutations
    const auditRes = await fetch(`${base}/api/v1/services/audit-logs`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(auditRes.status, 200);
    const auditJson: any = await auditRes.json();
    assert.ok(auditJson.logs.some((l: any) => l.targetId === gJson.rule.id && l.targetType === 'GLOBAL_RULE'));

    const outboxCount = await ctx.prisma.outboxEvent.count({
      where: { aggregateId: { in: [catId, ...createdServiceIds, gJson.rule.id] } },
    });
    assert.ok(outboxCount >= 5);
    console.log('  ✓ PASS: Dynamic Admin GlobalPricingRule, PricingAuditLog, and OutboxEvent verified');

    // 5. Coupon CRUD, Validate, Atomic Redemption & Per-Customer Limit
    const couponCode = `VLT${catSlugSuffix}`;
    const cCreate = await fetch(`${base}/api/v1/coupons`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        code: couponCode,
        discountType: 'FIXED',
        discountValue: 50,
        minBookingAmount: 300,
        perCustomerLimit: 1,
        financialAllocation: 'CAREPULSE',
      }),
    });
    assert.equal(cCreate.status, 201);
    const cCreateJson: any = await cCreate.json();
    createdCouponIds.push(cCreateJson.coupon.id);

    const valRes = await fetch(`${base}/api/v1/coupons/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custToken}` },
      body: JSON.stringify({ code: couponCode, amount: 450 }),
    });
    assert.equal(valRes.status, 200);
    const valJson: any = await valRes.json();
    assert.equal(valJson.impact.discountAmount, 50);

    // Redeem atomically via internal endpoint
    const redeemRes = await fetch(`${base}/api/v1/coupons/internal/redeem`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-internal-service-secret': catalogConfig.internalServiceSecret,
      },
      body: JSON.stringify({ couponCode, customerId, bookingId: crypto.randomUUID() }),
    });
    assert.equal(redeemRes.status, 201);

    // Second validation by same customer must be rejected by perCustomerLimit=1
    const valAgain = await fetch(`${base}/api/v1/coupons/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custToken}` },
      body: JSON.stringify({ code: couponCode, amount: 450 }),
    });
    assert.equal(valAgain.status, 400);
    console.log('  ✓ PASS: Coupon validation, internal atomic redemption, and per-customer limit verified');

    // 6. Shadow Parity Regression: Physiotherapy catalog service without explicit commissionValue preserves ₹450/₹50/₹400 & accepts 24-hex legacyMongoId
    const migratedPhysio = await ctx.prisma.service.findFirst({
      where: { category: { slug: 'physiotherapy' }, isActive: true },
    });
    if (migratedPhysio) {
      const uuidQuote = await fetch(`${base}/api/v1/pricing/preview`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ serviceId: migratedPhysio.id, plan: 'SINGLE' }),
      });
      assert.equal(uuidQuote.status, 200);
      const uqJson: any = await uuidQuote.json();
      assert.equal(uqJson.calculation.customerPrice, 450);
      assert.equal(uqJson.calculation.platformCommission, 50);
      assert.equal(uqJson.calculation.providerEarnings, 400);

      if (migratedPhysio.legacyMongoId) {
        const legacyQuote = await fetch(`${base}/api/v1/pricing/preview`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ serviceId: migratedPhysio.legacyMongoId, plan: 'SINGLE' }),
        });
        assert.equal(legacyQuote.status, 200);
        const lqJson: any = await legacyQuote.json();
        assert.equal(lqJson.calculation.customerPrice, 450);
      }
      console.log('  ✓ PASS: Legacy MongoId lookup & Physiotherapy ₹450/₹50/₹400 shadow parity verified');
    }
  } finally {
    // Cleanup temporary test rows cleanly and restore original GlobalPricingRule state
    if (createdCouponIds.length > 0) {
      await ctx.prisma.couponRedemption.deleteMany({ where: { couponId: { in: createdCouponIds } } }).catch(() => {});
      await ctx.prisma.coupon.deleteMany({ where: { id: { in: createdCouponIds } } }).catch(() => {});
    }
    const allTargets = [...createdCatIds, ...createdServiceIds, ...createdRuleIds, ...createdCouponIds];
    if (allTargets.length > 0) {
      await ctx.prisma.pricingAuditLog.deleteMany({ where: { targetId: { in: allTargets } } }).catch(() => {});
      await ctx.prisma.outboxEvent.deleteMany({ where: { aggregateId: { in: allTargets } } }).catch(() => {});
    }
    if (createdServiceIds.length > 0) {
      await ctx.prisma.service.deleteMany({ where: { id: { in: createdServiceIds } } }).catch(() => {});
    }
    if (createdCatIds.length > 0) {
      await ctx.prisma.serviceCategory.deleteMany({ where: { id: { in: createdCatIds } } }).catch(() => {});
    }
    if (createdRuleIds.length > 0) {
      await ctx.prisma.globalPricingRule.deleteMany({ where: { id: { in: createdRuleIds } } }).catch(() => {});
    }
    for (const r of priorActiveRules) {
      await ctx.prisma.globalPricingRule.update({ where: { id: r.id }, data: { isActive: true } }).catch(() => {});
    }
    await ctx.cache.invalidateCatalog().catch(() => {});
    await ctx.cache.disconnect().catch(() => {});
    await ctx.prisma.$disconnect().catch(() => {});
    server.close();
  }

  console.log('\n====================================================================');
  console.log(' CATALOG & PRICING SERVICE TEST SUMMARY: ALL TESTS PASSED');
  console.log('====================================================================\n');
}

runTests().catch((err) => {
  console.error('[Catalog & Pricing Test Failure]:', err);
  process.exit(1);
});
