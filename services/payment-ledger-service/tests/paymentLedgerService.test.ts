import assert from 'assert';
import crypto from 'crypto';
import http from 'http';
import jwt from 'jsonwebtoken';
import { PrismaClient } from '@prisma/client';
import { createPaymentApp } from '../src/app';
import { paymentConfig } from '../src/config';
import { PaymentEventConsumer } from '../src/services/paymentEventConsumer';
import { sweepOverdueCashSettlements } from '../src/services/cashSettlementService';
import { computeRazorpayOrderSignature, getRazorpayVerificationSecret } from '../src/utils/paymentUtils';

const prisma = new PrismaClient({
  datasources: { db: { url: paymentConfig.databaseUrl } },
});

function signToken(payload: { id: string; role: string }) {
  return jwt.sign(payload, paymentConfig.jwtSecret, { expiresIn: '1h' });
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
  const adminId = crypto.randomUUID();
  const bookingAcceptedId = crypto.randomUUID();
  const bookingOnlineId = crypto.randomUUID();
  const bookingCashId = crypto.randomUUID();
  const bookingPaidAtCashId = crypto.randomUUID();
  const bookingWebhookId = crypto.randomUUID();
  const extraOutboxIds: string[] = [];

  const mockBookingServer = http.createServer((req, res) => {
    const url = req.url || '';
    res.setHeader('Content-Type', 'application/json');
    if (url.includes(bookingPaidAtCashId)) {
      return res.end(
        JSON.stringify({
          success: true,
          booking: {
            id: bookingPaidAtCashId,
            customerId,
            providerId,
            serviceMode: 'HOME_VISIT',
            status: 'COMPLETED',
            paymentStatus: 'PAID',
            baseFee: 600,
            homeCollectionFee: 0,
            platformFee: 120,
            platformCommission: 120,
            providerAmount: 480,
            totalAmount: 600,
          },
        })
      );
    }
    if (url.includes(bookingAcceptedId)) {
      return res.end(
        JSON.stringify({
          success: true,
          booking: {
            id: bookingAcceptedId,
            customerId,
            providerId,
            serviceMode: 'HOME_VISIT',
            status: 'ACCEPTED',
            paymentStatus: 'PENDING',
            totalAmount: 1000,
          },
        })
      );
    }
    if (url.includes(bookingOnlineId)) {
      return res.end(
        JSON.stringify({
          success: true,
          booking: {
            id: bookingOnlineId,
            customerId,
            providerId,
            serviceMode: 'HOME_VISIT',
            status: 'PAYMENT_PENDING',
            paymentStatus: 'PENDING',
            bookingSource: 'ONLINE',
            baseFee: 1000,
            homeCollectionFee: 0,
            platformFee: 200,
            platformCommission: 200,
            providerAmount: 800,
            totalAmount: 1000,
          },
        })
      );
    }
    return res.end(JSON.stringify({ success: true }));
  });

  await new Promise<void>((resolve) => mockBookingServer.listen(0, '127.0.0.1', resolve));
  paymentConfig.bookingServiceUrl = `http://127.0.0.1:${(mockBookingServer.address() as any).port}`;

  const eventConsumer = new PaymentEventConsumer(prisma, paymentConfig.redisUrl);
  await eventConsumer.connectRedis();
  const app = createPaymentApp({ prisma, eventConsumer });
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${(server.address() as any).port}`;

  const custToken = signToken({ id: customerId, role: 'CUSTOMER' });
  const provToken = signToken({ id: providerId, role: 'PROVIDER' });
  const adminToken = signToken({ id: adminId, role: 'ADMIN' });

  try {
    console.log('[payment-test] 1. Health & auth/internal guards');
    const h = await reqJson(baseUrl, '/health');
    assert.strictEqual(h.status, 200);
    assert.strictEqual(h.data.database, 'up');

    const unauth = await reqJson(baseUrl, '/api/v1/payments/history');
    assert.strictEqual(unauth.status, 401);

    const noInternalSecret = await reqJson(baseUrl, `/api/v1/settlements/internal/restriction/${providerId}`);
    assert.strictEqual(noInternalSecret.status, 403);

    console.log('[payment-test] 2. Home visit post-service payment gate & Razorpay HMAC verification');
    const earlyPay = await reqJson(baseUrl, '/api/v1/payments/initiate', {
      method: 'POST',
      token: custToken,
      body: { bookingId: bookingAcceptedId },
    });
    assert.strictEqual(earlyPay.status, 400);
    assert.strictEqual(earlyPay.data.code, 'HOME_VISIT_POST_SERVICE_PAYMENT');

    const initOk = await reqJson(baseUrl, '/api/v1/payments/initiate', {
      method: 'POST',
      token: custToken,
      body: { bookingId: bookingOnlineId },
    });
    assert.strictEqual(initOk.status, 201);
    const orderId = initOk.data.order.id;

    const badSig = await reqJson(baseUrl, '/api/v1/payments/verify', {
      method: 'POST',
      token: custToken,
      body: {
        bookingId: bookingOnlineId,
        razorpay_order_id: orderId,
        razorpay_payment_id: 'pay_valid_01',
        razorpay_signature: 'deadbeef'.repeat(8),
      },
    });
    assert.strictEqual(badSig.status, 400);
    assert.strictEqual(badSig.data.code, 'INVALID_PAYMENT_SIGNATURE');

    const validSig = computeRazorpayOrderSignature(orderId, 'pay_valid_01');
    const verOk = await reqJson(baseUrl, '/api/v1/payments/verify', {
      method: 'POST',
      token: custToken,
      body: {
        bookingId: bookingOnlineId,
        razorpay_order_id: orderId,
        razorpay_payment_id: 'pay_valid_01',
        razorpay_signature: validSig,
      },
    });
    assert.strictEqual(verOk.status, 200);
    assert.strictEqual(verOk.data.payment.status, 'PAID');

    const verReplay = await reqJson(baseUrl, '/api/v1/payments/verify', {
      method: 'POST',
      token: custToken,
      body: {
        bookingId: bookingOnlineId,
        razorpay_order_id: orderId,
        razorpay_payment_id: 'pay_valid_01',
        razorpay_signature: validSig,
      },
    });
    assert.strictEqual(verReplay.status, 200);
    assert.strictEqual(verReplay.data.idempotent, true);

    console.log('[payment-test] 3. Webhook signature + idempotency');
    const whPayment = await prisma.payment.create({
      data: {
        bookingId: bookingWebhookId,
        customerId,
        providerId,
        gatewayOrderId: 'order_wh_01',
        amount: 500,
        totalAmount: 500,
        platformCommission: 100,
        providerAmount: 400,
      },
    });
    const whPayload = JSON.stringify({
      event: 'payment.captured',
      payload: { payment: { entity: { id: 'pay_wh_01', order_id: 'order_wh_01' } } },
    });
    const whSig = crypto.createHmac('sha256', getRazorpayVerificationSecret()).update(whPayload).digest('hex');
    const whRes = await fetch(`${baseUrl}/api/v1/payments/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-razorpay-signature': whSig,
        'x-razorpay-event-id': 'evt_wh_01',
      },
      body: whPayload,
    });
    assert.strictEqual(whRes.status, 200);
    const refreshedWh = await prisma.payment.findUnique({ where: { id: whPayment.id } });
    assert.strictEqual(refreshedWh?.status, 'PAID');

    console.log('[payment-test] 4. Refund & duplicate-refund prevention');
    const refund1 = await reqJson(baseUrl, '/api/v1/refunds/initiate', {
      method: 'POST',
      token: adminToken,
      body: { bookingId: bookingOnlineId, reason: 'Patient cancellation refund' },
    });
    assert.strictEqual(refund1.status, 201);
    assert.strictEqual(refund1.data.refund.amount, 1000);

    const refundDup = await reqJson(baseUrl, '/api/v1/refunds/initiate', {
      method: 'POST',
      token: adminToken,
      body: { bookingId: bookingOnlineId, reason: 'Duplicate attempt' },
    });
    assert.strictEqual(refundDup.status, 409);
    assert.strictEqual(refundDup.data.code, 'DUPLICATE_REFUND_BLOCKED');

    console.log('[payment-test] 5. Cash settlement 24h overdue + pay-platform idempotency + admin verify');
    await eventConsumer.handleEvent({
      eventId: crypto.randomUUID(),
      eventType: 'booking.completed',
      aggregateId: bookingCashId,
      occurredAt: new Date().toISOString(),
      producer: 'booking-dispatch-service',
      payload: {
        bookingId: bookingCashId,
        providerId,
        totalAmount: 1000,
        platformCommission: 200,
        providerAmount: 800,
        paymentMethod: 'CASH',
        cashCollected: true,
      },
    });
    // Simulate deadline expiry (> 24h)
    await prisma.settlement.update({
      where: { bookingId: bookingCashId },
      data: { paymentDeadline: new Date(Date.now() - 60_000) },
    });

    const restr = await reqJson(baseUrl, `/api/v1/settlements/internal/restriction/${providerId}`, {
      headers: { 'x-internal-service-secret': paymentConfig.internalServiceSecret },
    });
    assert.strictEqual(restr.status, 200);
    assert.strictEqual(restr.data.isRestricted, true);
    assert.strictEqual(restr.data.overdueAmount, 200);

    const payDue = await reqJson(baseUrl, '/api/v1/settlements/pay-platform', {
      method: 'POST',
      token: provToken,
      body: { transactionId: 'UPI_TXN_998877' },
    });
    assert.strictEqual(payDue.status, 200);
    assert.strictEqual(payDue.data.totalSubmitted, 200);

    const payDueIdemp = await reqJson(baseUrl, '/api/v1/settlements/pay-platform', {
      method: 'POST',
      token: provToken,
      body: { transactionId: 'UPI_TXN_998877' },
    });
    assert.strictEqual(payDueIdemp.status, 200);
    assert.strictEqual(payDueIdemp.data.idempotent, true);

    const cashRow = await prisma.settlement.findUnique({ where: { bookingId: bookingCashId } });
    const verifySettle = await reqJson(baseUrl, `/api/v1/settlements/${cashRow!.id}/verify`, {
      method: 'PATCH',
      token: adminToken,
      body: { approved: true, notes: 'UPI verified in bank statement' },
    });
    assert.strictEqual(verifySettle.status, 200);
    assert.strictEqual(verifySettle.data.providerRestrictionStatus.isRestricted, false);

    console.log('[payment-test] 6. Admin reconciliation totals');
    const stats = await reqJson(baseUrl, '/api/v1/payments/admin/stats', { token: adminToken });
    assert.strictEqual(stats.status, 200);
    assert.ok(stats.data.reconciliation.totalPaidAmount >= 1500);

    console.log('[payment-test] 7. Cash payment API (paidAt + 24h), overdue sweeper & web/mobile aliases');
    const fixedPaidAt = new Date(Date.now() - 25 * 3600_000);
    const cashPayRes = await reqJson(baseUrl, '/api/v1/payments/cash-payment', {
      method: 'POST',
      token: provToken,
      body: {
        bookingId: bookingPaidAtCashId,
        customerId,
        providerId,
        amount: 600,
        platformCommission: 120,
        providerAmount: 480,
        paidAt: fixedPaidAt.toISOString(),
      },
    });
    assert.strictEqual(cashPayRes.status, 200);
    assert.strictEqual(cashPayRes.data.payment.paymentMethod, 'CASH');
    const expectedDeadlineMs = fixedPaidAt.getTime() + 24 * 3600_000;
    const actualDeadlineMs = new Date(cashPayRes.data.settlement.paymentDeadline).getTime();
    assert.ok(Math.abs(actualDeadlineMs - expectedDeadlineMs) < 2000, 'Expected paymentDeadline === payment.paidAt + 24h');

    const sweepRes = await sweepOverdueCashSettlements(prisma);
    assert.ok(sweepRes.sweptCount >= 1);
    const sweptRow = await prisma.settlement.findUnique({ where: { bookingId: bookingPaidAtCashId } });
    assert.strictEqual(sweptRow?.platformSettlementStatus, 'OVERDUE');

    const [myEarnRes, payablesRes, monthlyRes, ownerFinRes] = await Promise.all([
      reqJson(baseUrl, '/api/v1/settlements/my-earnings', { token: provToken }),
      reqJson(baseUrl, '/api/v1/settlements/cash-payables', { token: provToken }),
      reqJson(baseUrl, '/api/v1/settlements/provider/monthly', { token: provToken }),
      reqJson(baseUrl, `/api/v1/settlements/internal/owner-financials/${providerId}`, {
        headers: { 'x-internal-service-secret': paymentConfig.internalServiceSecret },
      }),
    ]);
    assert.strictEqual(myEarnRes.status, 200);
    assert.strictEqual(payablesRes.status, 200);
    assert.strictEqual(monthlyRes.status, 200);
    assert.strictEqual(ownerFinRes.status, 200);

    await prisma.settlement.deleteMany({ where: { bookingId: bookingPaidAtCashId } }).catch(() => {});
    await prisma.payment.deleteMany({ where: { bookingId: bookingPaidAtCashId } }).catch(() => {});
    await prisma.outboxEvent.deleteMany({ where: { aggregateId: bookingPaidAtCashId } }).catch(() => {});

    console.log('[payment-test] 8. GET /refunds & POST /refunds/:refundId/retry RBAC');
    const onlinePayRow = await prisma.payment.findFirstOrThrow({ where: { bookingId: bookingOnlineId } });
    const failedRefund = await prisma.refund.create({
      data: {
        refundId: `RFD-FAIL-${Date.now()}`,
        bookingId: bookingOnlineId,
        paymentId: onlinePayRow.id,
        customerId,
        amount: 50,
        currency: 'INR',
        status: 'FAILED',
        reason: 'Gateway timeout during retry test',
        initiatedBy: 'ADMIN',
        initiatedByUserId: adminId,
      },
    });
    const listRefRes = await reqJson(baseUrl, '/api/v1/refunds', { token: adminToken });
    assert.strictEqual(listRefRes.status, 200);
    assert.ok(Array.isArray(listRefRes.data.refunds));

    const custRetryBlocked = await reqJson(baseUrl, `/api/v1/refunds/${failedRefund.id}/retry`, {
      method: 'POST',
      token: custToken,
    });
    assert.strictEqual(custRetryBlocked.status, 403);

    const adminRetryOk = await reqJson(baseUrl, `/api/v1/refunds/${failedRefund.id}/retry`, {
      method: 'POST',
      token: adminToken,
    });
    assert.strictEqual(adminRetryOk.status, 200);
    assert.strictEqual(adminRetryOk.data.refund.status, 'PROCESSED');

    console.log('[payment-test] 9. Unauthenticated settlement webhook HMAC verification + idempotency + cancel-with-refund alias');
    const settleWebhookOrderId = `order_settle_${Date.now()}`;
    const settleWebhookRow = await prisma.settlement.create({
      data: {
        settlementId: `STL-WH-${Date.now()}`,
        bookingId: bookingWebhookId,
        entityRole: 'PROVIDER',
        entityUserId: providerId,
        grossAmount: 1000,
        platformCommission: 200,
        netEarning: 800,
        providerAmount: 800,
        paymentMethod: 'CASH',
        platformSettlementStatus: 'SUBMITTED',
        platformOrderId: settleWebhookOrderId,
        platformOrderAmount: 200,
        platformPayableAmount: 200,
        platformPaymentTxnId: `TXN_WH_${Date.now()}`,
        paymentDeadline: new Date(Date.now() + 12 * 3600_000),
      },
    });
    extraOutboxIds.push(settleWebhookRow.id);
    const settleWhBody = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: `pay_settle_${Date.now()}`,
            order_id: settleWebhookOrderId,
            amount: 20000,
            currency: 'INR',
            status: 'captured',
          },
        },
      },
    });
    const badSettleWh = await fetch(`${baseUrl}/api/v1/settlements/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': '0000invalid' },
      body: settleWhBody,
    });
    assert.strictEqual(badSettleWh.status, 400);

    const validSettleSig = crypto.createHmac('sha256', getRazorpayVerificationSecret()).update(settleWhBody).digest('hex');
    const okSettleWh = await fetch(`${baseUrl}/api/v1/settlements/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': validSettleSig },
      body: settleWhBody,
    });
    assert.strictEqual(okSettleWh.status, 200);
    const okSettleJson: any = await okSettleWh.json();
    assert.strictEqual(okSettleJson.success, true);
    assert.ok(Array.isArray(okSettleJson.settlementIds) && okSettleJson.settlementIds.includes(settleWebhookRow.id));

    const replaySettleWh = await fetch(`${baseUrl}/api/v1/settlements/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': validSettleSig },
      body: settleWhBody,
    });
    assert.strictEqual(replaySettleWh.status, 200);
    assert.strictEqual(((await replaySettleWh.json()) as any).idempotent, true);

    const refreshedSettle = await prisma.settlement.findUnique({ where: { id: settleWebhookRow.id } });
    assert.strictEqual(refreshedSettle?.platformSettlementStatus, 'PAID');

    // cancel-with-refund/:id parity alias + idempotent existing refund preservation
    const custCancelRef = await reqJson(baseUrl, `/api/v1/refunds/cancel-with-refund/${bookingOnlineId}`, {
      method: 'POST',
      token: custToken,
      body: { reason: 'Customer cancel alias' },
    });
    assert.strictEqual(custCancelRef.status, 200);
    assert.strictEqual(custCancelRef.data.success, true);
    assert.strictEqual(custCancelRef.data.booking?.id, bookingOnlineId);

    console.log('[payment-test] ALL CHECKS PASSED');
  } finally {
    const bIds = [bookingAcceptedId, bookingOnlineId, bookingCashId, bookingPaidAtCashId, bookingWebhookId];
    await prisma.refund.deleteMany({ where: { bookingId: { in: bIds } } }).catch(() => {});
    await prisma.settlement.deleteMany({ where: { bookingId: { in: bIds } } }).catch(() => {});
    await prisma.payment.deleteMany({ where: { bookingId: { in: bIds } } }).catch(() => {});
    await prisma.paymentAuditLog.deleteMany({ where: { actorUserId: { in: [customerId, providerId, adminId] } } }).catch(() => {});
    await prisma.outboxEvent.deleteMany({ where: { aggregateId: { in: [...bIds, providerId, ...extraOutboxIds] } } }).catch(() => {});
    await eventConsumer.disconnectRedis();
    await prisma.$disconnect();
    server.close();
    mockBookingServer.close();
  }
}

run().catch((err) => {
  console.error('[payment-test] FAILED:', err);
  process.exit(1);
});
