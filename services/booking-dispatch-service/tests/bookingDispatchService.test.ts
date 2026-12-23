import assert from 'assert';
import crypto from 'crypto';
import http from 'http';
import jwt from 'jsonwebtoken';
import { PrismaClient } from '@prisma/client';
import { createBookingApp } from '../src/app';
import { bookingConfig } from '../src/config';
import { BookingEventConsumer } from '../src/services/eventConsumerService';

const prisma = new PrismaClient({
  datasources: { db: { url: bookingConfig.databaseUrl } },
});

function signToken(payload: { id: string; role: string; email?: string; carePulseId?: string }) {
  return jwt.sign(payload, bookingConfig.jwtSecret, { expiresIn: '1h' });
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
  const regressCustId = crypto.randomUUID();
  const provider1Id = crypto.randomUUID();
  const provider2Id = crypto.randomUUID();
  const labId1 = crypto.randomUUID();
  const labId2 = crypto.randomUUID();
  const labOwnerUserId = crypto.randomUUID();
  const employeeUserId = crypto.randomUUID();
  const catId = crypto.randomUUID();
  const svcId1 = crypto.randomUUID();
  const svcId150 = crypto.randomUUID();
  const svcId2 = crypto.randomUUID();
  const svcIdOtherLab = crypto.randomUUID();
  const createdBookingIds: string[] = [];

  // Mock Catalog + Directory + Payment internal endpoints
  const mockServer = http.createServer((req, res) => {
    const url = req.url || '';
    let bodyStr = '';
    req.on('data', (c) => (bodyStr += c));
    req.on('end', () => {
      res.setHeader('Content-Type', 'application/json');
      const body = bodyStr ? JSON.parse(bodyStr) : {};
      if (url.startsWith('/api/v1/services/internal/by-ids')) {
        const ids: string[] = body.ids || [];
        const all = [
          { id: svcId1, name: 'CBC Complete', basePrice: 250, customerPrice: 200, discountedPrice: 200, discountPercent: 20, labId: labId1, testCategory: 'HEMATOLOGY' },
          { id: svcId150, name: 'Glucose Fasting', basePrice: 150, customerPrice: 150, discountedPrice: 150, discountPercent: 0, labId: labId1, testCategory: 'BIOCHEMISTRY' },
          { id: svcId2, name: 'Lipid Profile', basePrice: 250, customerPrice: 200, discountedPrice: 200, discountPercent: 20, labId: labId1, testCategory: 'BIOCHEMISTRY' },
          { id: svcIdOtherLab, name: 'Thyroid Panel', basePrice: 300, customerPrice: 250, discountedPrice: 250, labId: labId2, testCategory: 'HORMONES' },
        ];
        return res.end(JSON.stringify({ success: true, services: all.filter((s) => ids.includes(s.id)) }));
      }
      if (url.startsWith('/api/v1/pricing/internal/quote')) {
        const items = Array.isArray(body.multiTestItems) ? body.multiTestItems : [];
        const priceMap: Record<string, number> = { [svcId1]: 200, [svcId150]: 150, [svcId2]: 200, [svcIdOtherLab]: 250 };
        const subtotal = items.length > 0 ? items.reduce((s: number, it: any) => s + (priceMap[it.serviceId] || 200), 0) : 1200;
        const visitingCharges = items.length > 0 ? (subtotal > 350 ? 0 : 75) : 0;
        const finalPayable = subtotal + visitingCharges - Number(body.couponDiscount || 0);
        const platformCommission = Math.round(subtotal * 0.2);
        return res.end(
          JSON.stringify({
            success: true,
            calculation: {
              categoryId: catId,
              customerPrice: subtotal,
              basePrice: subtotal,
              visitingCharges,
              discountAmount: 0,
              discountPercent: 0,
              finalPayableAmount: finalPayable,
              perVisitPrice: finalPayable,
              scheduledVisitsCount: 1,
              platformCommission,
              providerEarnings: finalPayable - platformCommission,
              commissionType: 'PERCENTAGE',
              commissionRate: 20,
              couponDiscount: Number(body.couponDiscount || 0),
            },
          })
        );
      }
      if (url.startsWith(`/api/v1/labs/${labId1}`)) {
        return res.end(JSON.stringify({ success: true, lab: { id: labId1, userId: labOwnerUserId, labName: 'Vitlojas Diagnostics' } }));
      }
      if (url.startsWith('/api/v1/directory/internal/actor-summary/')) {
        return res.end(
          JSON.stringify({
            success: true,
            provider: {
              userId: provider1Id,
              name: 'Dr. Aarti Sharma',
              qualification: 'MPT',
              experienceYears: 6,
              rating: 4.9,
              isVerified: true,
              phone: '9999900001',
            },
          })
        );
      }
      if (url.startsWith('/api/v1/settlements/internal/restriction/')) {
        return res.end(JSON.stringify({ success: true, isRestricted: false, totalPlatformDue: 0, overdueAmount: 0 }));
      }
      if (url.startsWith('/api/v1/policies/internal/booking-snapshot')) {
        return res.end(
          JSON.stringify({
            success: true,
            snapshot: { cancellationPolicyVersion: '1.0', refundPolicyVersion: '1.0', capturedAt: new Date().toISOString() },
          })
        );
      }
      return res.end(JSON.stringify({ success: true }));
    });
  });

  await new Promise<void>((resolve) => mockServer.listen(0, '127.0.0.1', resolve));
  const mockPort = (mockServer.address() as any).port;
  const mockUrl = `http://127.0.0.1:${mockPort}`;
  bookingConfig.catalogServiceUrl = mockUrl;
  bookingConfig.directoryServiceUrl = mockUrl;
  bookingConfig.paymentServiceUrl = mockUrl;
  bookingConfig.complianceServiceUrl = mockUrl;

  const eventConsumer = new BookingEventConsumer(prisma, bookingConfig.redisUrl);
  await eventConsumer.connectRedis();
  const app = createBookingApp({ prisma, eventConsumer });
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${(server.address() as any).port}`;

  const customerToken = signToken({ id: customerId, role: 'CUSTOMER', carePulseId: 'CUS-TEST-01' });
  const provider1Token = signToken({ id: provider1Id, role: 'PROVIDER' });
  const provider2Token = signToken({ id: provider2Id, role: 'PROVIDER' });
  const employeeToken = signToken({ id: employeeUserId, role: 'LAB_EMPLOYEE' });

  try {
    console.log('[booking-test] 1. Health & Auth guards');
    const health = await reqJson(baseUrl, '/health');
    assert.strictEqual(health.status, 200);
    assert.strictEqual(health.data.database, 'up');

    const unauth = await reqJson(baseUrl, '/api/v1/bookings');
    assert.strictEqual(unauth.status, 401);

    const internalForbidden = await reqJson(baseUrl, `/api/v1/bookings/internal/${customerId}`);
    assert.strictEqual(internalForbidden.status, 403);

    console.log('[booking-test] 2. Diagnostic Cart ₹350 rule + 409 different lab + checkout');
    const add1 = await reqJson(baseUrl, '/api/v1/cart/add', {
      method: 'POST',
      token: customerToken,
      body: { serviceId: svcId1, labId: labId1 },
    });
    assert.strictEqual(add1.status, 200);
    assert.strictEqual(add1.data.cart.subtotal, 200);
    assert.strictEqual(add1.data.cart.visitingCharge, 75, 'Subtotal < 350 must add ₹75 visiting charge');

    const diffLab = await reqJson(baseUrl, '/api/v1/cart/add', {
      method: 'POST',
      token: customerToken,
      body: { serviceId: svcIdOtherLab, labId: labId2 },
    });
    assert.strictEqual(diffLab.status, 409);
    assert.strictEqual(diffLab.data.conflict, 'DIFFERENT_CENTRE');

    const addExact350 = await reqJson(baseUrl, '/api/v1/cart/add', {
      method: 'POST',
      token: customerToken,
      body: { serviceId: svcId150, labId: labId1 },
    });
    assert.strictEqual(addExact350.status, 200);
    assert.strictEqual(addExact350.data.cart.subtotal, 350);
    assert.strictEqual(addExact350.data.cart.visitingCharge, 75, 'Exact ₹350 (<= 350) MUST still apply visiting charge');

    const delCartItem = await reqJson(baseUrl, `/api/v1/cart/item/${svcId150}`, {
      method: 'DELETE',
      token: customerToken,
    });
    assert.strictEqual(delCartItem.status, 200, `Unexpected cart item DELETE failure: ${JSON.stringify(delCartItem.data)}`);

    const add2 = await reqJson(baseUrl, '/api/v1/cart/add', {
      method: 'POST',
      token: customerToken,
      body: { serviceId: svcId2, labId: labId1 },
    });
    assert.strictEqual(add2.status, 200);
    assert.strictEqual(add2.data.cart.subtotal, 400);
    assert.strictEqual(add2.data.cart.visitingCharge, 0, 'Subtotal > 350 must waive visiting charge');

    const checkout = await reqJson(baseUrl, '/api/v1/cart/checkout', {
      method: 'POST',
      token: customerToken,
      body: {
        bookingDate: '2026-12-20',
        timeSlot: { startTime: '09:00', endTime: '10:00' },
        serviceAddress: { street: 'MG Road 12', city: 'Jaipur', latitude: 26.9124, longitude: 75.7873 },
      },
    });
    assert.strictEqual(checkout.status, 201, `Checkout failed (${checkout.status}): ${JSON.stringify(checkout.data)}`);
    createdBookingIds.push(checkout.data.booking.id);
    assert.strictEqual(checkout.data.booking.totalAmount, 400);

    console.log('[booking-test] 3. Online booking + concurrent accept 409 race guard');
    const createOnline = await reqJson(baseUrl, '/api/v1/bookings', {
      method: 'POST',
      token: customerToken,
      body: {
        serviceCategoryId: catId,
        bookingDate: new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }),
        timeSlot: { startTime: '11:00', endTime: '12:00' },
        serviceAddress: { street: 'C-Scheme', city: 'Jaipur', latitude: 26.9124, longitude: 75.7873 },
        customerDetails: { name: 'Rohan Mehta', phone: '9876543210' },
      },
    });
    assert.strictEqual(createOnline.status, 201);
    const b1Id = createOnline.data.booking.id;
    const b1Otp = createOnline.data.booking.serviceOtp;
    createdBookingIds.push(b1Id);
    assert.strictEqual(String(b1Otp).length, 4);

    const [acc1, acc2] = await Promise.all([
      reqJson(baseUrl, `/api/v1/bookings/${b1Id}/accept`, { method: 'POST', token: provider1Token }),
      reqJson(baseUrl, `/api/v1/bookings/${b1Id}/accept`, { method: 'POST', token: provider2Token }),
    ]);
    const statuses = [acc1.status, acc2.status].sort();
    assert.deepStrictEqual(statuses, [200, 409], 'Concurrent accept must let exactly one provider win and reject loser with 409');

    const winnerToken = acc1.status === 200 ? provider1Token : provider2Token;

    console.log('[booking-test] 4. Contact privacy (ACCEPTED only) + Live tracking + Start OTP + No second OTP Complete');
    const contactOk = await reqJson(baseUrl, `/api/v1/bookings/${b1Id}/contact`, { token: customerToken });
    assert.strictEqual(contactOk.status, 200);
    assert.strictEqual(contactOk.data.contact.customer.phone, '9876543210');

    const pingLoc = await reqJson(baseUrl, `/api/v1/bookings/${b1Id}/location`, {
      method: 'PATCH',
      token: winnerToken,
      body: { latitude: 26.915, longitude: 75.789, speed: 12 },
    });
    assert.strictEqual(pingLoc.status, 200);

    const liveLoc = await reqJson(baseUrl, `/api/v1/bookings/${b1Id}/live-location`, { token: customerToken });
    assert.strictEqual(liveLoc.status, 200);
    assert.strictEqual(liveLoc.data.location.latitude, 26.915);

    const badOtp = await reqJson(baseUrl, `/api/v1/bookings/${b1Id}/start`, {
      method: 'POST',
      token: winnerToken,
      body: { otp: '0000' === b1Otp ? '9999' : '0000' },
    });
    assert.strictEqual(badOtp.status, 400);

    const started = await reqJson(baseUrl, `/api/v1/bookings/${b1Id}/start`, {
      method: 'POST',
      token: winnerToken,
      body: { otp: b1Otp },
    });
    assert.strictEqual(started.status, 200);
    assert.strictEqual(started.data.booking.status, 'IN_PROGRESS');

    const completed = await reqJson(baseUrl, `/api/v1/bookings/${b1Id}/complete`, {
      method: 'POST',
      token: winnerToken,
      body: { cashCollected: false },
    });
    assert.strictEqual(completed.status, 200);
    assert.strictEqual(completed.data.booking.status, 'PAYMENT_PENDING');

    const contactDeniedAfterComplete = await reqJson(baseUrl, `/api/v1/bookings/${b1Id}/contact`, { token: customerToken });
    assert.strictEqual(contactDeniedAfterComplete.status, 403);

    console.log('[booking-test] 5. Event consumer idempotency (payment.verified)');
    const evtId = crypto.randomUUID();
    const firstHandle = await eventConsumer.handleEvent({
      eventId: evtId,
      eventType: 'payment.verified',
      aggregateId: b1Id,
      occurredAt: new Date().toISOString(),
      producer: 'payment-ledger-service',
      payload: { bookingId: b1Id, gatewayOrderId: 'order_test', gatewayPaymentId: 'pay_test' },
    });
    assert.strictEqual(firstHandle.processed, true);
    const dupHandle = await eventConsumer.handleEvent({
      eventId: evtId,
      eventType: 'payment.verified',
      aggregateId: b1Id,
      occurredAt: new Date().toISOString(),
      producer: 'payment-ledger-service',
      payload: { bookingId: b1Id },
    });
    assert.strictEqual(dupHandle.duplicate, true);

    console.log('[booking-test] 6. Reviews + duplicate prevention + Provider analytics');
    const rev1 = await reqJson(baseUrl, '/api/v1/reviews', {
      method: 'POST',
      token: customerToken,
      body: { bookingId: b1Id, rating: 5, comment: 'Excellent physiotherapist' },
    });
    assert.strictEqual(rev1.status, 201);
    const revDup = await reqJson(baseUrl, '/api/v1/reviews', {
      method: 'POST',
      token: customerToken,
      body: { bookingId: b1Id, rating: 4, comment: 'Again' },
    });
    assert.strictEqual(revDup.status, 409);

    const analytics = await reqJson(baseUrl, '/api/v1/bookings/provider/analytics', {
      token: winnerToken,
    });
    assert.strictEqual(analytics.status, 200);
    assert.ok(analytics.data.summary.totalCompletedBookings >= 1);

    console.log('[booking-test] 7. Arrival-lock cancellation + employee privacy');
    const b2Create = await reqJson(baseUrl, '/api/v1/bookings', {
      method: 'POST',
      token: customerToken,
      body: {
        serviceCategoryId: catId,
        bookingDate: '2026-12-21',
        timeSlot: { startTime: '14:00', endTime: '15:00' },
        serviceAddress: { street: 'Vaishali Nagar', city: 'Jaipur' },
      },
    });
    const b2Id = b2Create.data.booking.id;
    createdBookingIds.push(b2Id);

    await reqJson(baseUrl, `/api/v1/bookings/${b2Id}/accept`, { method: 'POST', token: provider1Token });
    await reqJson(baseUrl, `/api/v1/bookings/${b2Id}/arrived`, { method: 'POST', token: provider1Token });
    const blockedCancel = await reqJson(baseUrl, `/api/v1/bookings/${b2Id}/cancel`, {
      method: 'POST',
      token: customerToken,
      body: { reason: 'Changed mind late' },
    });
    assert.strictEqual(blockedCancel.status, 400);
    assert.strictEqual(blockedCancel.data.code, 'PROVIDER_ARRIVED_USE_DISPUTE');

    // Assign employee directly in DB for isolation check
    await prisma.booking.update({
      where: { id: checkout.data.booking.id },
      data: { assignedEmployeeId: employeeUserId },
    });
    const empBookings = await reqJson(baseUrl, '/api/v1/employee/bookings', { token: employeeToken });
    assert.strictEqual(empBookings.status, 200);
    assert.strictEqual(empBookings.data.bookings[0].totalAmount, undefined, 'Employee response must hide financials');
    assert.strictEqual(empBookings.data.bookings[0].serviceOtp, undefined, 'Employee response must hide customer OTP');

    console.log('[booking-test] 8. Provider/Clinic pending-count & CLINIC manual booking RBAC');
    const clinicId = crypto.randomUUID();
    const otherClinicId = crypto.randomUUID();
    const clinicToken = signToken({ id: clinicId, role: 'CLINIC', email: 'clinic@test.vitlojas.com' });

    const pendProv = await reqJson(baseUrl, '/api/v1/provider/pending-count', { token: provider1Token });
    assert.strictEqual(pendProv.status, 200);
    assert.ok(typeof pendProv.data.count === 'number');

    const pendCustBlocked = await reqJson(baseUrl, '/api/v1/provider/pending-count', { token: customerToken });
    assert.strictEqual(pendCustBlocked.status, 403);

    const clinicManualOk = await reqJson(baseUrl, '/api/v1/bookings/manual', {
      method: 'POST',
      token: clinicToken,
      body: {
        customerName: 'Walk-in Patient',
        customerPhone: '9888811223',
        clinicId,
        serviceCategoryId: catId,
        serviceId: svcId1,
        serviceMode: 'CLINIC_VISIT',
        bookingDate: '2026-12-25',
        timeSlot: { startTime: '11:00', endTime: '12:00' },
      },
    });
    assert.strictEqual(clinicManualOk.status, 201);
    assert.strictEqual(clinicManualOk.data.booking.clinicId, clinicId);
    createdBookingIds.push(clinicManualOk.data.booking.id);

    const clinicSpoofOther = await reqJson(baseUrl, '/api/v1/bookings/manual', {
      method: 'POST',
      token: clinicToken,
      body: {
        clinicId: otherClinicId,
        serviceCategoryId: catId,
        bookingDate: '2026-12-25',
        timeSlot: { startTime: '11:00', endTime: '12:00' },
      },
    });
    assert.strictEqual(clinicSpoofOther.status, 403);

    const clinicSpoofLab = await reqJson(baseUrl, '/api/v1/bookings/manual', {
      method: 'POST',
      token: clinicToken,
      body: {
        clinicId,
        labId: labId1,
        serviceCategoryId: catId,
        bookingDate: '2026-12-25',
        timeSlot: { startTime: '11:00', endTime: '12:00' },
      },
    });
    assert.strictEqual(clinicSpoofLab.status, 403);

    const custManualBlocked = await reqJson(baseUrl, '/api/v1/bookings/manual', {
      method: 'POST',
      token: customerToken,
      body: { serviceCategoryId: catId, bookingDate: '2026-12-25', timeSlot: { startTime: '11:00', endTime: '12:00' } },
    });
    assert.strictEqual(custManualBlocked.status, 403);

    console.log('[booking-test] 9. WEEKLY & MONTHLY recurring child visits generation, duplicate/conflict prevention & cancel cascade');
    const weeklyRes = await reqJson(baseUrl, '/api/v1/bookings', {
      method: 'POST',
      token: customerToken,
      body: {
        serviceCategoryId: catId,
        providerId: provider2Id,
        bookingPlan: 'WEEKLY',
        frequency: 'WEEKLY',
        daysOfWeek: [1, 3, 5],
        durationDays: 14,
        bookingDate: '2026-12-21',
        timeSlot: { startTime: '08:00', endTime: '09:00' },
        serviceAddress: { street: 'C-Scheme', city: 'Jaipur' },
      },
    });
    assert.strictEqual(weeklyRes.status, 201);
    const weeklyParentId = weeklyRes.data.booking.id;
    createdBookingIds.push(weeklyParentId);
    const weeklyChildIds: string[] = weeklyRes.data.recurringPlan?.generatedSessionIds || [];
    createdBookingIds.push(...weeklyChildIds);
    assert.ok(weeklyRes.data.recurringPlan && weeklyChildIds.length >= 2, 'Expected WEEKLY plan to generate recurring child sessions');

    const weeklyChildren = await prisma.booking.findMany({
      where: { parentBookingId: weeklyParentId },
      orderBy: { bookingDate: 'asc' },
    });
    assert.strictEqual(weeklyChildren.length, weeklyChildIds.length);
    const uniqueDates = new Set(weeklyChildren.map((c) => c.bookingDate));
    assert.strictEqual(uniqueDates.size, weeklyChildren.length, 'Child visits must not duplicate dates');
    assert.ok(weeklyChildren.every((c) => c.serviceOtp && c.serviceOtp.length === 4), 'Each child visit must have its own 4-digit OTP');

    // MONTHLY plan using explicit scheduledDates + duplicate slot conflict check against already booked date
    const monthlyRes = await reqJson(baseUrl, '/api/v1/bookings', {
      method: 'POST',
      token: customerToken,
      body: {
        serviceCategoryId: catId,
        providerId: provider2Id,
        bookingPlan: 'MONTHLY',
        scheduledDates: [weeklyChildren[0].bookingDate, '2027-01-10', '2027-01-10', '2027-01-17'],
        bookingDate: '2027-01-10',
        timeSlot: { startTime: '08:00', endTime: '09:00' },
        serviceAddress: { street: 'C-Scheme', city: 'Jaipur' },
      },
    });
    assert.strictEqual(monthlyRes.status, 201);
    const monthlyParentId = monthlyRes.data.booking.id;
    createdBookingIds.push(monthlyParentId);
    const monthlyChildIds: string[] = monthlyRes.data.recurringPlan?.generatedSessionIds || [];
    createdBookingIds.push(...monthlyChildIds);
    assert.ok(monthlyRes.data.recurringPlan.skippedConflictsCount >= 1, 'Expected provider time-slot conflict to skip overlapping date');
    assert.strictEqual(monthlyChildIds.length, 2, 'Expected deduplicated & non-conflicting MONTHLY visits to be generated');

    // Cancel WEEKLY parent -> pending child visits cascade to CANCELLED
    const cancelWeekly = await reqJson(baseUrl, `/api/v1/bookings/${weeklyParentId}/cancel`, {
      method: 'POST',
      token: customerToken,
      body: { reason: 'Travelling out of city' },
    });
    assert.strictEqual(cancelWeekly.status, 200);
    const cancelledChildrenCount = await prisma.booking.count({
      where: { parentBookingId: weeklyParentId, status: 'CANCELLED' },
    });
    assert.strictEqual(cancelledChildrenCount, weeklyChildren.length);

    console.log('[booking-test] 10. Regression (T2): Concurrent double-checkout 409 guard & >5s DB lock resilience');
    const regressCustToken = signToken({ id: regressCustId, role: 'CUSTOMER', carePulseId: 'CUS-REG-821' });
    const regAdd1 = await reqJson(baseUrl, '/api/v1/cart/add', {
      method: 'POST',
      token: regressCustToken,
      body: { serviceId: svcId1, labId: labId1 },
    });
    assert.strictEqual(regAdd1.status, 200);
    const regAdd2 = await reqJson(baseUrl, '/api/v1/cart/add', {
      method: 'POST',
      token: regressCustToken,
      body: { serviceId: svcId2, labId: labId1 },
    });
    assert.strictEqual(regAdd2.status, 200);

    const regPayload = {
      bookingDate: '2026-12-22',
      timeSlot: { startTime: '09:00', endTime: '10:00' },
      serviceAddress: { street: 'MG Road 12', city: 'Jaipur', latitude: 26.9124, longitude: 75.7873 },
    };
    const [coA, coB] = await Promise.all([
      reqJson(baseUrl, '/api/v1/cart/checkout', { method: 'POST', token: regressCustToken, body: regPayload }),
      reqJson(baseUrl, '/api/v1/cart/checkout', { method: 'POST', token: regressCustToken, body: regPayload }),
    ]);
    if (coA.data?.booking?.id) createdBookingIds.push(coA.data.booking.id);
    if (coB.data?.booking?.id) createdBookingIds.push(coB.data.booking.id);
    assert.deepStrictEqual(
      [coA.status, coB.status].sort(),
      [201, 409],
      `Concurrent double checkout must return [201, 409] instead of P2025 500: got [${coA.status}, ${coB.status}]`
    );

    // Re-seed cart and hold FOR UPDATE lock for 5.5s (> Prisma's 5s default timeout) to verify P2028 resilience
    const regSeedSlow1 = await reqJson(baseUrl, '/api/v1/cart/add', {
      method: 'POST',
      token: regressCustToken,
      body: { serviceId: svcId1, labId: labId1 },
    });
    assert.strictEqual(regSeedSlow1.status, 200);
    const regSeedSlow2 = await reqJson(baseUrl, '/api/v1/cart/add', {
      method: 'POST',
      token: regressCustToken,
      body: { serviceId: svcId2, labId: labId1 },
    });
    assert.strictEqual(regSeedSlow2.status, 200);
    const slowCartId = regSeedSlow2.data.cart.id;

    const lockTx = prisma.$transaction(
      async (tx) => {
        await tx.$executeRawUnsafe('SELECT id FROM diagnostic_carts WHERE id = $1::uuid FOR UPDATE', slowCartId);
        await tx.$executeRawUnsafe('SELECT pg_sleep(5.5)');
      },
      { maxWait: 5000, timeout: 10000 }
    );
    await new Promise((r) => setTimeout(r, 200));
    const slowCo = await reqJson(baseUrl, '/api/v1/cart/checkout', {
      method: 'POST',
      token: regressCustToken,
      body: regPayload,
    });
    await lockTx;
    if (slowCo.data?.booking?.id) createdBookingIds.push(slowCo.data.booking.id);
    assert.strictEqual(
      slowCo.status,
      201,
      `Checkout under >5s lock contention must succeed instead of P2028 500: got ${slowCo.status} (${JSON.stringify(slowCo.data)})`
    );
    await prisma.diagnosticCart.deleteMany({ where: { customerId: regressCustId } }).catch(() => {});

    console.log('[booking-test] 10. Regression: fallback slug serviceCategoryId with valid serviceId UUID succeeds & resolves categoryId');
    const fallbackSlugBooking = await reqJson(baseUrl, '/api/v1/bookings', {
      method: 'POST',
      token: customerToken,
      body: {
        serviceId: svcId1,
        serviceCategoryId: 'cat_physiotherapy',
        bookingDate: '2026-12-28',
        timeSlot: { startTime: '09:00', endTime: '10:00' },
        serviceAddress: { addressLine1: 'Vijay Nagar', city: 'Indore', state: 'Madhya Pradesh', pincode: '452010' },
      },
    });
    assert.strictEqual(
      fallbackSlugBooking.status,
      201,
      `Fallback serviceCategoryId with valid serviceId UUID must succeed: got ${fallbackSlugBooking.status} (${JSON.stringify(fallbackSlugBooking.data)})`
    );
    assert.strictEqual(fallbackSlugBooking.data.booking.serviceId, svcId1);
    assert.strictEqual(fallbackSlugBooking.data.booking.serviceCategoryId, catId);
    createdBookingIds.push(fallbackSlugBooking.data.booking.id);

    const invalidBothIds = await reqJson(baseUrl, '/api/v1/bookings', {
      method: 'POST',
      token: customerToken,
      body: {
        serviceCategoryId: 'cat_physiotherapy',
        bookingDate: '2026-12-28',
        timeSlot: { startTime: '09:00', endTime: '10:00' },
        serviceAddress: { addressLine1: 'Vijay Nagar', city: 'Indore', state: 'Madhya Pradesh', pincode: '452010' },
      },
    });
    assert.strictEqual(invalidBothIds.status, 400);

    console.log('[booking-test] ALL CHECKS PASSED');
  } finally {
    await prisma.diagnosticCart.deleteMany({ where: { customerId: { in: [customerId, regressCustId] } } }).catch(() => {});
    if (createdBookingIds.length > 0) {
      await prisma.review.deleteMany({ where: { bookingId: { in: createdBookingIds } } }).catch(() => {});
      await prisma.outboxEvent.deleteMany({ where: { aggregateId: { in: createdBookingIds } } }).catch(() => {});
      await prisma.booking.deleteMany({ where: { id: { in: createdBookingIds } } }).catch(() => {});
    }
    await eventConsumer.disconnectRedis();
    await prisma.$disconnect();
    server.close();
    mockServer.close();
  }
}

run().catch((err) => {
  console.error('[booking-test] FAILED:', err);
  process.exit(1);
});
