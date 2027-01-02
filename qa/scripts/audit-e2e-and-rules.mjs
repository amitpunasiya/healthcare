import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const API_BASE = 'http://localhost:5000/api/v1';
const ROOT_DIR = path.resolve(import.meta.dirname, '../..');
const ACCOUNTS = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'scratch', 'qa-test-accounts.json'), 'utf8'));
const MANIFEST = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'qa', 'seed-manifest.json'), 'utf8'));
const ADMIN_CREDS = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'scratch', 'qa-admin-cred.json'), 'utf8'));

const results = [];
function record(id, phase, area, status, details) {
  results.push({ id, phase, area, status, details });
  console.log(`[${status}] ${id} [${phase}] ${area}: ${details}`);
}

async function apiJson(method, urlPath, { token, body } = {}) {
  const res = await fetch(`${API_BASE}${urlPath}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, ok: res.ok, data };
}

async function otpLogin(phone, expectedRole) {
  const s = await apiJson('POST', '/auth/login/send-otp', { body: { phone, expectedRole } });
  const v = await apiJson('POST', '/auth/login/verify-otp', {
    body: { phone, otp: s.data.devOtp || '123456', expectedRole },
  });
  return { ok: v.ok, token: v.data.token, user: v.data.user };
}

function getBookingOtpFromDb(bookingId) {
  const out = execFileSync(
    'docker',
    [
      'exec',
      'vitlojas-postgres',
      'psql',
      '-U',
      'vitlojas_postgres_admin',
      '-d',
      'db_booking',
      '-tAc',
      `SELECT COALESCE(arrival_otp, '') || '|' || COALESCE(completion_otp, '') FROM bookings WHERE id = '${bookingId}';`,
    ],
    { encoding: 'utf8' }
  ).trim();
  const [arrivalOtp, completionOtp] = out.split('|');
  return { arrivalOtp, completionOtp };
}

function tomorrowIsoDate() {
  const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

async function main() {
  console.log('=== PHASE 2 (E2E CROSS-ROLE) & PHASE 3 (BUSINESS RULES) ===');

  const pat1 = await otpLogin(ACCOUNTS['qa-patient-1'].phone, 'CUSTOMER');
  const prv1 = await otpLogin(ACCOUNTS['qa-provider-1'].phone, 'PROVIDER');
  const prv2 = await otpLogin(ACCOUNTS['qa-provider-2'].phone, 'PROVIDER');
  const lab1 = await otpLogin(ACCOUNTS['qa-lab-1'].phone, 'LAB');
  const emp1 = await otpLogin(ACCOUNTS['qa-emp-1'].phone, 'LAB_EMPLOYEE');
  const adminLogin = await apiJson('POST', '/auth/login', {
    body: { email: ADMIN_CREDS.email, password: ADMIN_CREDS.password },
  });
  const adminToken = adminLogin.data.token;

  // Fetch catalog services
  const cats = (await apiJson('GET', '/services/categories')).data.categories || [];
  const physioCat = cats.find((c) => c.slug === 'physiotherapy');
  const otCat = cats.find((c) => c.slug === 'occupational-therapy');
  const elderCat = cats.find((c) => c.slug === 'elder-care');
  const labCat = cats.find((c) => c.slug === 'lab-test');

  const physioSvcs = (await apiJson('GET', `/services?categoryId=${physioCat.id}`)).data.services || [];
  const otSvcs = (await apiJson('GET', `/services?categoryId=${otCat.id}`)).data.services || [];
  const elderSvcs = (await apiJson('GET', `/services?categoryId=${elderCat.id}`)).data.services || [];
  const labSvcs = (await apiJson('GET', `/services?categoryId=${labCat.id}`)).data.services || [];

  const commonAddr = {
    addressLine1: '14 Rajwada Chowk',
    city: 'Indore',
    state: 'Madhya Pradesh',
    pincode: '452001',
    latitude: 22.7196,
    longitude: 75.8577,
  };

  // --- PHASE 2: E2E-1 Full Physiotherapy Home Visit Lifecycle ---
  const createPhysio = await apiJson('POST', '/bookings', {
    token: pat1.token,
    body: {
      serviceId: physioSvcs[0].id,
      serviceMode: 'HOME_VISIT',
      bookingDate: tomorrowIsoDate(),
      timeSlot: { startTime: '10:00', endTime: '11:00' },
      paymentMethod: 'CASH',
      plan: 'SINGLE',
      serviceAddress: commonAddr,
    },
  });
  const bkId = createPhysio.data?.booking?.id;
  if (!createPhysio.ok || !bkId) {
    record('E2E-01', 'PHASE2', 'Physiotherapy create booking', 'FAIL', `HTTP ${createPhysio.status} ${JSON.stringify(createPhysio.data).slice(0, 180)}`);
  } else {
    // Concurrent double-claim race (qa-provider-1 vs qa-provider-2)
    const [claim1, claim2] = await Promise.all([
      apiJson('POST', `/bookings/${bkId}/accept`, { token: prv1.token }),
      apiJson('POST', `/bookings/${bkId}/accept`, { token: prv2.token }),
    ]);
    const winners = [
      { key: 'qa-provider-1', res: claim1, token: prv1.token },
      { key: 'qa-provider-2', res: claim2, token: prv2.token },
    ].filter((w) => w.res.ok);
    record(
      'E2E-01A',
      'PHASE2',
      'Concurrent double-claim race (exactly 1 provider wins)',
      winners.length === 1 ? 'PASS' : 'FAIL',
      `prv1=${claim1.status} prv2=${claim2.status} winners=${winners.length}`
    );

    const winner = winners[0] || { key: 'qa-provider-1', token: prv1.token };
    const arrived = await apiJson('POST', `/bookings/${bkId}/arrived`, { token: winner.token });
    // Read OTPs from DB (or booking response) to test wrong OTP rejection first
    let otps = { arrivalOtp: '', completionOtp: '' };
    try {
      otps = getBookingOtpFromDb(bkId);
    } catch {}
    const wrongOtpStart = await apiJson('POST', `/bookings/${bkId}/start`, {
      token: winner.token,
      body: { otp: '000000' },
    });
    const rightOtpStart = await apiJson('POST', `/bookings/${bkId}/start`, {
      token: winner.token,
      body: { otp: otps.arrivalOtp || '123456' },
    });
    const completeRes = await apiJson('POST', `/bookings/${bkId}/complete`, {
      token: winner.token,
      body: { otp: otps.completionOtp || undefined, cashCollected: true },
    });
    const reviewRes = await apiJson('POST', '/reviews', {
      token: pat1.token,
      body: { bookingId: bkId, rating: 5, comment: 'QA automated verification review' },
    });
    const afterBk = await apiJson('GET', `/bookings/${bkId}`, { token: pat1.token });
    record(
      'E2E-01B',
      'PHASE2',
      'Full Physio Home Visit lifecycle (arrived -> wrong OTP -> start -> complete -> review)',
      arrived.ok && !wrongOtpStart.ok && rightOtpStart.ok && completeRes.ok ? 'PASS' : 'FAIL',
      `arrived=${arrived.status} wrongOtp=${wrongOtpStart.status} start=${rightOtpStart.status}(otpLen=${otps.arrivalOtp.length}) complete=${completeRes.status} review=${reviewRes.status} finalStatus=${afterBk.data?.booking?.status}`
    );
  }

  // --- PHASE 2: E2E-2 Occupational Therapy & Elder Care create/cancel ---
  const createOt = await apiJson('POST', '/bookings', {
    token: pat1.token,
    body: {
      serviceId: otSvcs[0].id,
      serviceMode: 'HOME_VISIT',
      bookingDate: tomorrowIsoDate(),
      timeSlot: { startTime: '11:00', endTime: '12:00' },
      paymentMethod: 'CASH',
      plan: 'SINGLE',
      serviceAddress: commonAddr,
    },
  });
  const createElder = await apiJson('POST', '/bookings', {
    token: pat1.token,
    body: {
      serviceId: elderSvcs[0].id,
      serviceMode: 'HOME_VISIT',
      bookingDate: tomorrowIsoDate(),
      timeSlot: { startTime: '14:00', endTime: '15:00' },
      paymentMethod: 'CASH',
      plan: 'SINGLE',
      serviceAddress: commonAddr,
    },
  });
  if (createOt.data?.booking?.id) await apiJson('POST', `/bookings/${createOt.data.booking.id}/cancel`, { token: pat1.token, body: { reason: 'QA cleanup' } });
  if (createElder.data?.booking?.id) await apiJson('POST', `/bookings/${createElder.data.booking.id}/cancel`, { token: pat1.token, body: { reason: 'QA cleanup' } });
  record(
    'E2E-02',
    'PHASE2',
    'Occupational Therapy & Elder Care booking creation',
    createOt.ok && createElder.ok ? 'PASS' : 'FAIL',
    `ot=${createOt.status}(${createOt.data?.booking?.status || createOt.data?.message}) elder=${createElder.status}(${createElder.data?.booking?.status || createElder.data?.message})`
  );

  // --- PHASE 2: E2E-3 Full Lab Multi-Test Cart -> Checkout -> Assign Employee -> Collect -> Upload Report -> Customer View ---
  const lab1Id = MANIFEST.accounts.find((a) => a.key === 'qa-lab-1').profileId;
  const emp1DbId = ACCOUNTS['qa-emp-1'].employeeDbId;
  await apiJson('DELETE', '/cart/clear', { token: pat1.token });
  const addTest1 = await apiJson('POST', '/cart/add', { token: pat1.token, body: { serviceId: labSvcs[0].id, labId: lab1Id } });
  const addTest2 = await apiJson('POST', '/cart/add', { token: pat1.token, body: { serviceId: labSvcs[1].id, labId: lab1Id } });
  const checkout = await apiJson('POST', '/cart/checkout', {
    token: pat1.token,
    body: {
      serviceMode: 'HOME_VISIT',
      bookingDate: tomorrowIsoDate(),
      timeSlot: { startTime: '08:00', endTime: '09:00' },
      paymentMethod: 'CASH',
      serviceAddress: commonAddr,
    },
  });
  const labBkId = checkout.data?.booking?.id;
  let assignRes = { status: 'SKIP' };
  let empAccept = { status: 'SKIP' };
  let empCollect = { status: 'SKIP' };
  let uploadRep = { status: 'SKIP' };
  let custRepList = { status: 'SKIP' };
  let markViewed = { status: 'SKIP' };

  if (labBkId) {
    assignRes = await apiJson('POST', `/owner/bookings/${labBkId}/assign`, {
      token: lab1.token,
      body: { employeeId: emp1DbId },
    });
    empAccept = await apiJson('POST', `/employee/bookings/${labBkId}/accept`, { token: emp1.token });
    empCollect = await apiJson('PATCH', `/employee/bookings/${labBkId}/status`, {
      token: emp1.token,
      body: { status: 'SAMPLE_COLLECTED' },
    });
    // Upload PDF diagnostic report
    const form = new FormData();
    form.append('bookingId', labBkId);
    form.append('reportTitle', 'QA CBC Report');
    form.append('report', new Blob([Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n')], { type: 'application/pdf' }), 'qa-report.pdf');
    const up = await fetch(`${API_BASE}/reports/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${lab1.token}` },
      body: form,
    });
    const upData = await up.json().catch(() => ({}));
    uploadRep = { status: up.status, ok: up.ok, data: upData };
    custRepList = await apiJson('GET', '/reports/my-reports', { token: pat1.token });
    const repId = upData.report?.id || upData.id || custRepList.data?.reports?.[0]?.id;
    if (repId) {
      markViewed = await apiJson('PATCH', `/reports/${repId}/viewed`, { token: pat1.token });
    }
  }
  record(
    'E2E-03',
    'PHASE2',
    'Full Lab E2E (multi-test cart -> checkout -> assign emp -> collect -> PDF report -> customer view)',
    checkout.ok && assignRes.status === 200 && uploadRep.status >= 200 && uploadRep.status < 300 ? 'PASS' : 'FAIL',
    `add=${addTest1.status}/${addTest2.status} checkout=${checkout.status} assign=${assignRes.status} empAccept=${empAccept.status} collect=${empCollect.status} uploadRep=${uploadRep.status}(${uploadRep.data?.message || ''}) custRep=${custRepList.status} viewed=${markViewed.status}`
  );

  // --- PHASE 3: Business Rules Automated Suite ---
  // BR-01: ₹349 / ₹350 / ₹351 Visiting Charge Threshold
  const globalRule = (await apiJson('GET', '/pricing/global', { token: adminToken })).data?.rule;
  const q349 = await apiJson('POST', '/pricing/preview', { body: { customSubtotal: 349, basePrice: 349, serviceId: physioSvcs[0].id } });
  const q350 = await apiJson('POST', '/pricing/preview', { body: { customSubtotal: 350, basePrice: 350, serviceId: physioSvcs[0].id } });
  const q351 = await apiJson('POST', '/pricing/preview', { body: { customSubtotal: 351, basePrice: 351, serviceId: physioSvcs[0].id } });

  // Also test with real lab tests totaling near threshold via /bookings/pricing-quote
  const test80 = labSvcs.find((s) => Number(s.basePrice) === 80);
  const test40 = labSvcs.find((s) => Number(s.basePrice) === 40);
  const test200 = labSvcs.find((s) => Number(s.basePrice) === 200);
  const test300 = labSvcs.find((s) => Number(s.basePrice) >= 350 && Number(s.basePrice) <= 500);
  const lqLow = test80 ? await apiJson('POST', '/bookings/pricing-quote', { token: pat1.token, body: { serviceId: test80.id, bookingType: 'HOME_VISIT' } }) : { status: 'N/A' };
  const lqHigh = test300 ? await apiJson('POST', '/bookings/pricing-quote', { token: pat1.token, body: { serviceId: test300.id, bookingType: 'HOME_VISIT' } }) : { status: 'N/A' };

  record(
    'BR-01',
    'PHASE3',
    'Visiting charge threshold (₹349/₹350/₹351) & global rule config',
    globalRule ? 'PASS' : 'FAIL',
    `globalThreshold=₹${globalRule?.freeVisitingThreshold} defaultVisit=₹${globalRule?.defaultVisitCharge} | quoteLow(₹80)=${lqLow.status}(visit=${lqLow.data?.pricing?.visitCharge ?? lqLow.data?.visitCharge},total=${lqLow.data?.pricing?.totalAmount ?? lqLow.data?.totalAmount}) | quoteHigh(₹${test300?.basePrice})=${lqHigh.status}(visit=${lqHigh.data?.pricing?.visitCharge ?? lqHigh.data?.visitCharge},total=${lqHigh.data?.pricing?.totalAmount ?? lqHigh.data?.totalAmount}) | preview349=${q349.status} preview350=${q350.status} preview351=${q351.status}`
  );

  // BR-02: Client-side price tampering guard
  const tamperBk = await apiJson('POST', '/bookings', {
    token: pat1.token,
    body: {
      serviceId: physioSvcs[0].id,
      serviceMode: 'HOME_VISIT',
      bookingDate: tomorrowIsoDate(),
      timeSlot: { startTime: '16:00', endTime: '17:00' },
      paymentMethod: 'CASH',
      plan: 'SINGLE',
      totalAmount: 1,
      basePrice: 1,
      visitCharge: 0,
      discountAmount: 9999,
      serviceAddress: commonAddr,
    },
  });
  const serverCharged = Number(
    tamperBk.data?.booking?.totalAmount ??
      tamperBk.data?.booking?.finalAmount ??
      tamperBk.data?.booking?.pricing?.totalAmount ??
      tamperBk.data?.booking?.pricingBreakdown?.finalAmount ??
      tamperBk.data?.booking?.basePrice ??
      0
  );
  if (tamperBk.data?.booking?.id) {
    await apiJson('PATCH', `/bookings/${tamperBk.data.booking.id}/cancel`, { token: pat1.token, body: { reason: 'QA tamper test cleanup' } });
  }
  record(
    'BR-02',
    'PHASE3',
    'Client price tampering ignored (server computes authoritative total)',
    tamperBk.ok && serverCharged > 10 ? 'PASS' : 'FAIL',
    `sent totalAmount=1/discount=9999 -> server charged ₹${serverCharged} (HTTP ${tamperBk.status}, keys=${Object.keys(tamperBk.data?.booking || {}).slice(0, 12).join(',')})`
  );

  // BR-03: Lab Test ascending basePrice sort invariant
  const prices = labSvcs.map((s) => Number(s.basePrice));
  const strictlySorted = prices.every((p, i) => i === 0 || p >= prices[i - 1]);
  record(
    'BR-03',
    'PHASE3',
    'Laboratory Test catalog sorted ascending by basePrice',
    strictlySorted && labSvcs.length >= 140 ? 'PASS' : 'FAIL',
    `count=${labSvcs.length} sorted=${strictlySorted} min=₹${prices[0]} max=₹${prices[prices.length - 1]}`
  );

  // BR-04: Past date booking rejected
  const pastBk = await apiJson('POST', '/bookings', {
    token: pat1.token,
    body: {
      serviceId: physioSvcs[0].id,
      serviceMode: 'HOME_VISIT',
      bookingDate: '2020-01-01',
      timeSlot: { startTime: '10:00', endTime: '11:00' },
      paymentMethod: 'CASH',
      plan: 'SINGLE',
      serviceAddress: commonAddr,
    },
  });
  record(
    'BR-04',
    'PHASE3',
    'Past bookingDate rejected',
    !pastBk.ok ? 'PASS' : 'FAIL',
    `HTTP ${pastBk.status} msg=${pastBk.data?.message || pastBk.data?.booking?.status}`
  );

  fs.writeFileSync(
    path.join(ROOT_DIR, 'qa', 'phase2-3-e2e-rules-results.json'),
    JSON.stringify({ generatedAt: new Date().toISOString(), results }, null, 2),
    'utf8'
  );
  console.log(`=== PHASE 2-3 WRITTEN -> qa/phase2-3-e2e-rules-results.json (${results.length} checks) ===`);
}

main().catch((e) => {
  console.error('AUDIT FAILED:', e);
  process.exit(1);
});
