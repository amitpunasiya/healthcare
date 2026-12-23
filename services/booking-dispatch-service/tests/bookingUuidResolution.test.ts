import assert from 'assert';
import crypto from 'crypto';
import http from 'http';
import jwt from 'jsonwebtoken';
import { createBookingApp } from '../src/app';
import { bookingConfig } from '../src/config';

function signCustomerToken(customerId: string) {
  return jwt.sign({ id: customerId, role: 'CUSTOMER', email: 'patient@vitlojas.com' }, bookingConfig.jwtSecret, {
    expiresIn: '1h',
  });
}

async function run() {
  const customerId = crypto.randomUUID();
  const realCategoryUuid = crypto.randomUUID();
  const serviceUuid = crypto.randomUUID();
  const token = signCustomerToken(customerId);
  const capturedQuotes: Array<Record<string, any>> = [];
  const capturedCreatedData: Array<Record<string, any>> = [];

  const mockServer = http.createServer((req, res) => {
    const url = req.url || '';
    let bodyStr = '';
    req.on('data', (c) => (bodyStr += c));
    req.on('end', () => {
      res.setHeader('Content-Type', 'application/json');
      const body = bodyStr ? JSON.parse(bodyStr) : {};
      if (url.startsWith('/api/v1/pricing/internal/quote')) {
        capturedQuotes.push(body);
        return res.end(
          JSON.stringify({
            success: true,
            calculation: {
              categoryId: realCategoryUuid,
              categorySlug: 'physiotherapy',
              customerPrice: 450,
              basePrice: 450,
              visitingCharges: 0,
              discountAmount: 0,
              discountPercent: 0,
              finalPayableAmount: 450,
              perVisitPrice: 450,
              scheduledVisitsCount: 1,
              platformCommission: 50,
              providerEarnings: 400,
              commissionType: 'PERCENTAGE',
              commissionRate: 11,
              couponDiscount: 0,
            },
          })
        );
      }
      if (url.startsWith('/api/v1/policies/internal/booking-snapshot')) {
        return res.end(
          JSON.stringify({
            success: true,
            snapshot: { cancellationPolicyVersion: '1.0', refundPolicyVersion: '1.0' },
          })
        );
      }
      return res.end(JSON.stringify({ success: true }));
    });
  });

  await new Promise<void>((resolve) => mockServer.listen(0, '127.0.0.1', resolve));
  const mockUrl = `http://127.0.0.1:${(mockServer.address() as any).port}`;
  bookingConfig.catalogServiceUrl = mockUrl;
  bookingConfig.complianceServiceUrl = mockUrl;

  const fakePrisma: any = {
    $transaction: async (fn: (tx: any) => Promise<any>) => {
      const tx = {
        booking: {
          create: async ({ data }: { data: Record<string, any> }) => {
            capturedCreatedData.push(data);
            return {
              id: crypto.randomUUID(),
              ...data,
              createdAt: new Date(),
              updatedAt: new Date(),
              items: [],
              statusHistory: [],
            };
          },
        },
        outboxEvent: {
          create: async () => ({ id: crypto.randomUUID() }),
        },
      };
      return fn(tx);
    },
  };

  const app = createBookingApp({ prisma: fakePrisma });
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const baseUrl = `http://127.0.0.1:${(server.address() as any).port}`;

  try {
    // 1. Booking with placeholder fallback serviceCategoryId ('cat_physiotherapy') + real serviceId UUID must succeed (201)
    const okRes = await fetch(`${baseUrl}/api/v1/bookings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        serviceId: serviceUuid,
        serviceCategoryId: 'cat_physiotherapy',
        bookingDate: '2026-12-28',
        timeSlot: { startTime: '09:00', endTime: '10:00' },
        serviceAddress: { addressLine1: 'Flat 304 Vijay Nagar', city: 'Indore', state: 'Madhya Pradesh', pincode: '452010' },
      }),
    });
    const okData = (await okRes.json()) as any;
    assert.strictEqual(okRes.status, 201, `Expected 201, got ${okRes.status}: ${JSON.stringify(okData)}`);
    assert.strictEqual(capturedCreatedData[0].serviceId, serviceUuid);
    assert.strictEqual(
      capturedCreatedData[0].serviceCategoryId,
      realCategoryUuid,
      'Must persist authoritative catalog category UUID rather than placeholder slug'
    );
    assert.strictEqual(capturedQuotes[0].serviceId, serviceUuid);

    // 2. Pricing quote with placeholder serviceCategoryId ('cat_physiotherapy') + real serviceId UUID must succeed (200)
    const quoteRes = await fetch(`${baseUrl}/api/v1/bookings/pricing-quote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        serviceId: serviceUuid,
        serviceCategoryId: 'cat_physiotherapy',
        plan: 'SINGLE',
      }),
    });
    const quoteData = (await quoteRes.json()) as any;
    assert.strictEqual(quoteRes.status, 200, `Expected 200 quote, got ${quoteRes.status}: ${JSON.stringify(quoteData)}`);
    assert.strictEqual(quoteData.calculation.categoryId, realCategoryUuid);

    // 3. Booking with non-UUID serviceCategoryId and no valid serviceId UUID must still fail with 400
    const badRes = await fetch(`${baseUrl}/api/v1/bookings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        serviceCategoryId: 'cat_physiotherapy',
        bookingDate: '2026-12-28',
        timeSlot: { startTime: '09:00', endTime: '10:00' },
        serviceAddress: { addressLine1: 'Vijay Nagar', city: 'Indore' },
      }),
    });
    assert.strictEqual(badRes.status, 400, `Expected 400 when neither UUID is provided, got ${badRes.status}`);

    console.log('✓ PASS: bookingUuidResolution unit tests (3/3 assertions)');
  } finally {
    server.close();
    mockServer.close();
  }
}

run().catch((err) => {
  console.error('✗ FAIL: bookingUuidResolution unit tests:', err);
  process.exit(1);
});
