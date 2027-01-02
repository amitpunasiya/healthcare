import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const API_BASE = 'http://localhost:5000/api/v1';
const ROOT_DIR = path.resolve(import.meta.dirname, '../..');
const ACCOUNTS = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'scratch', 'qa-test-accounts.json'), 'utf8'));
const MANIFEST = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'qa', 'seed-manifest.json'), 'utf8'));
const ADMIN_CREDS = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'scratch', 'qa-admin-cred.json'), 'utf8'));

const results = [];
function record(id, area, status, details) {
  results.push({ id, area, status, details });
  console.log(`[${status}] ${id} — ${area}: ${details}`);
}

async function apiJson(method, urlPath, { token, body, headers } = {}) {
  const res = await fetch(`${API_BASE}${urlPath}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(headers || {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, ok: res.ok, data, headers: res.headers };
}

async function otpLogin(phone, expectedRole) {
  const s = await apiJson('POST', '/auth/login/send-otp', { body: { phone, expectedRole } });
  const v = await apiJson('POST', '/auth/login/verify-otp', {
    body: { phone, otp: s.data.devOtp || '123456', expectedRole },
  });
  return { ok: v.ok, status: v.status, token: v.data.token, user: v.data.user };
}

function getServiceOtpFromDb(bookingId) {
  return execFileSync(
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
      `SELECT COALESCE(service_otp, '') FROM bookings WHERE id = '${bookingId}';`,
    ],
    { encoding: 'utf8' }
  ).trim();
}

function istDateOffsetDays(days) {
  const d = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

function istPastTimeToday() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date(Date.now() - 2 * 60 * 60 * 1000));
  const h = parts.find((p) => p.type === 'hour')?.value ?? '00';
  const m = parts.find((p) => p.type === 'minute')?.value ?? '00';
  return `${h}:${m}`;
}

async function main() {
  console.log('=== PHASE 6 VERIFICATION & FULL E2E REGRESSION SUITE ===');

  const pat1 = await otpLogin(ACCOUNTS['qa-patient-1'].phone, 'CUSTOMER');
  const pat2 = await otpLogin(ACCOUNTS['qa-patient-2'].phone, 'CUSTOMER');
  const prv1 = await otpLogin(ACCOUNTS['qa-provider-1'].phone, 'PROVIDER');
  const prv2 = await otpLogin(ACCOUNTS['qa-provider-2'].phone, 'PROVIDER');
  const prv3 = await otpLogin(ACCOUNTS['qa-provider-3'].phone, 'PROVIDER'); // unverified
  const lab1 = await otpLogin(ACCOUNTS['qa-lab-1'].phone, 'LAB');
  const emp1 = await otpLogin(ACCOUNTS['qa-emp-1'].phone, 'LAB_EMPLOYEE'); // verified
  const emp2 = await otpLogin(ACCOUNTS['qa-emp-2'].phone, 'LAB_EMPLOYEE'); // pending
  const adminLogin = await apiJson('POST', '/auth/login', {
    body: { email: ADMIN_CREDS.email, password: ADMIN_CREDS.password },
  });
  const adminToken = adminLogin.data.token;

  const pat1Id = pat1.user.id;
  const pat1Cpid = MANIFEST.accounts.find((a) => a.key === 'qa-patient-1').carePulseId;
  const lab1Id = MANIFEST.accounts.find((a) => a.key === 'qa-lab-1').profileId;
  const emp1DbId = ACCOUNTS['qa-emp-1'].employeeDbId;
  const tomorrow = istDateOffsetDays(1);
  const yesterday = istDateOffsetDays(-1);
  const todayIst = istDateOffsetDays(0);

  // 1. C-01: Block ALL internal routes at gateway (including bypass attempts)
  const internalTests = [
    '/auth/internal/introspect',
    '/directory/internal/lab/' + lab1Id,
    '/directory/internal/employee/' + emp1.user.id + '/status',
    '/documents/internal/test',
    '/reports/internal/test',
    '/labs/internal/' + lab1Id + '/pricing',
    '/services/internal/by-ids',
    '/pricing/internal/quote',
    '/coupons/internal/redeem',
    '/bookings/internal/user-active-count/' + pat1Id,
    '/payments/internal/test',
    '/refunds/internal/test',
    '/settlements/internal/test',
    '/notifications/internal/test',
    '/policies/internal/booking-snapshot',
    '/support/internal/user-complaints/' + pat1Id,
    '/support//internal/user-complaints/' + pat1Id,
    '/support/%69nternal/user-complaints/' + pat1Id,
    '/future-service/internal/secret',
  ];
  const internalRes = {};
  for (const p of internalTests) {
    const r = await apiJson('GET', p, { token: pat1.token });
    internalRes[p] = r.status;
  }
  const internalBad = Object.entries(internalRes).filter(([, s]) => s !== 403);
  record(
    'C-01',
    `Gateway blocks ALL ${internalTests.length} internal routes (incl. support & bypasses)`,
    internalBad.length === 0 ? 'PASS' : 'FAIL',
    internalBad.length === 0 ? `${internalTests.length}/${internalTests.length} returned HTTP 403` : JSON.stringify(internalBad)
  );

  // 2. C-02: Missing *_SERVICE_URL env vars & live cross-service endpoints
  const pEarn = await apiJson('GET', '/providers/earnings/monthly?year=2027', { token: prv1.token });
  const oEarn = await apiJson('GET', '/owner/earnings', { token: lab1.token });
  const oFin = await apiJson('GET', '/owner/financials', { token: lab1.token });
  const aBk = await apiJson('GET', `/admin/users/${pat1Cpid}/bookings`, { token: adminToken });
  const aCmp = await apiJson('GET', `/admin/users/${pat1Cpid}/complaints`, { token: adminToken });
  record(
    'C-02',
    'Cross-service endpoints fixed by docker-compose *_SERVICE_URLs',
    pEarn.ok && oEarn.ok && oFin.ok && aBk.ok && aCmp.ok ? 'PASS' : 'FAIL',
    `prvEarnMonthly=${pEarn.status} ownerEarn=${oEarn.status} ownerFin=${oFin.status} admUserBk=${aBk.status} admUserCmp=${aCmp.status}`
  );

  // 3. C-03: Unverified provider blocked from going ONLINE
  const prv3On = await apiJson('PATCH', '/provider/availability', { token: prv3.token, body: { isAvailable: true } });
  record(
    'C-03',
    'Unverified provider blocked from going ONLINE',
    prv3On.status === 403 ? 'PASS' : 'FAIL',
    `HTTP ${prv3On.status} msg=${prv3On.data?.message}`
  );

  // 4. H-01: GET /labs/me, GET /providers/earnings, non-UUID IDs
  const labsMe = await apiJson('GET', '/labs/me', { token: lab1.token });
  const prvEarnBare = await apiJson('GET', '/providers/earnings', { token: prv1.token });
  const badPrv = await apiJson('GET', '/providers/not-a-valid-uuid');
  const badLab = await apiJson('GET', '/labs/not-a-valid-uuid');
  record(
    'H-01',
    'GET /labs/me, GET /providers/earnings, non-UUID 400 guards',
    labsMe.ok && prvEarnBare.ok && badPrv.status === 400 && badLab.status === 400 ? 'PASS' : 'FAIL',
    `GET /labs/me=${labsMe.status} GET /providers/earnings=${prvEarnBare.status} badPrv=${badPrv.status} badLab=${badLab.status}`
  );

  // 5. H-02: /services/categories/laboratory-test alias
  const catAlias = await apiJson('GET', '/services/categories/laboratory-test');
  const catCanonical = await apiJson('GET', '/services/categories/lab-test');
  record(
    'H-02',
    'Slug lookup /laboratory-test and /lab-test both return 200',
    catAlias.ok && catCanonical.ok ? 'PASS' : 'FAIL',
    `laboratory-test=${catAlias.status} lab-test=${catCanonical.status}`
  );

  // 6. H-03: ?categorySlug=lab-test filter
  const slugFilter = await apiJson('GET', '/services?categorySlug=lab-test');
  const unknownSlug = await apiJson('GET', '/services?categorySlug=no-such-category-xyz');
  const slugPrices = (slugFilter.data?.services || []).map((s) => Number(s.basePrice));
  const slugSorted = slugPrices.every((p, i) => i === 0 || p >= slugPrices[i - 1]);
  record(
    'H-03',
    'GET /services?categorySlug=lab-test filters cleanly & sorts ascending',
    slugFilter.ok && slugFilter.data.services.length === 146 && slugSorted && unknownSlug.data.services.length === 0 ? 'PASS' : 'FAIL',
    `count=${slugFilter.data?.services?.length} sorted=${slugSorted} unknownSlugCount=${unknownSlug.data?.services?.length}`
  );

  // 7. H-04: Never expose email/phone publicly + 5 km filter on /providers
  const pubPrv = await apiJson('GET', '/providers?lat=22.7196&lng=75.8577');
  const pubPrvRaw = JSON.stringify(pubPrv.data);
  const prvHasPii = /"email"\s*:|"phone"\s*:/i.test(pubPrvRaw);
  const prvIds = (pubPrv.data?.providers || []).map((p) => p.userId?.id || p.userId);
  const nearPrvIncluded = prvIds.includes(prv1.user.id);
  const farPrvExcluded = !prvIds.includes(prv2.user.id);

  const pubLab = await apiJson('GET', '/labs?lat=22.7196&lng=75.8577&radius=5');
  const labHasPii = /"email"\s*:|"phone"\s*:/i.test(JSON.stringify(pubLab.data));
  record(
    'H-04',
    'Public /providers & /labs strip email/phone; /providers applies 5 km filter',
    !prvHasPii && !labHasPii && nearPrvIncluded && farPrvExcluded ? 'PASS' : 'FAIL',
    `prvHasPii=${prvHasPii} labHasPii=${labHasPii} nearIncluded=${nearPrvIncluded} farExcluded=${farPrvExcluded} count=${prvIds.length}`
  );

  // 8. H-09: Guest read-only pricing quote allowed with rate limit
  const physioSvcs = (await apiJson('GET', '/services?categorySlug=physiotherapy')).data.services || [];
  const guestQuote = await apiJson('POST', '/bookings/pricing-quote', {
    body: { serviceId: physioSvcs[0].id, serviceMode: 'HOME_VISIT', plan: 'SINGLE' },
  });
  const guestCreateBlocked = await apiJson('POST', '/bookings', {
    body: { serviceId: physioSvcs[0].id },
  });
  record(
    'H-09',
    'Guest allowed read-only POST /bookings/pricing-quote with rate limit; POST /bookings still 401',
    guestQuote.ok && guestQuote.headers.get('x-ratelimit-limit') && guestCreateBlocked.status === 401 ? 'PASS' : 'FAIL',
    `guestQuote=${guestQuote.status} rateLimit=${guestQuote.headers.get('x-ratelimit-limit')} guestCreate=${guestCreateBlocked.status}`
  );

  // 9. H-05: Past date & past time slot in IST rejected
  const addr = {
    addressLine1: '14 Rajwada Chowk',
    city: 'Indore',
    state: 'Madhya Pradesh',
    pincode: '452001',
    latitude: 22.7196,
    longitude: 75.8577,
  };
  const pastDateRes = await apiJson('POST', '/bookings', {
    token: pat1.token,
    body: {
      serviceId: physioSvcs[0].id,
      serviceMode: 'HOME_VISIT',
      bookingDate: yesterday,
      timeSlot: { startTime: '23:00', endTime: '23:59' },
      serviceAddress: addr,
      plan: 'SINGLE',
    },
  });
  const pastTimeToday = await apiJson('POST', '/bookings', {
    token: pat1.token,
    body: {
      serviceId: physioSvcs[0].id,
      serviceMode: 'HOME_VISIT',
      bookingDate: todayIst,
      timeSlot: { startTime: istPastTimeToday(), endTime: '23:59' },
      serviceAddress: addr,
      plan: 'SINGLE',
    },
  });
  record(
    'H-05',
    'Past date & past time slot today (IST) rejected on booking creation',
    pastDateRes.status === 400 && pastTimeToday.status === 400 ? 'PASS' : 'FAIL',
    `yesterday=${pastDateRes.status}(${pastDateRes.data?.message}) pastTimeToday(${istPastTimeToday()})=${pastTimeToday.status}(${pastTimeToday.data?.message})`
  );

  // 10. H-06: CUSTOMER cannot call PATCH /status, must use /cancel
  const tempBk = await apiJson('POST', '/bookings', {
    token: pat1.token,
    body: {
      serviceId: physioSvcs[0].id,
      serviceMode: 'HOME_VISIT',
      bookingDate: tomorrow,
      timeSlot: { startTime: '10:00', endTime: '11:00' },
      serviceAddress: addr,
      plan: 'SINGLE',
    },
  });
  const tempBkId = tempBk.data?.booking?.id;
  const custStatusForbidden = await apiJson('PATCH', `/bookings/${tempBkId}/status`, {
    token: pat1.token,
    body: { status: 'CANCELLED' },
  });
  const reschedPast = await apiJson('PATCH', `/bookings/${tempBkId}/reschedule`, {
    token: pat1.token,
    body: { bookingDate: yesterday, startTime: '10:00' },
  });
  const custCancelOk = await apiJson('PATCH', `/bookings/${tempBkId}/cancel`, {
    token: pat1.token,
    body: { reason: 'Cancelled by customer' },
  });
  record(
    'H-06',
    'CUSTOMER blocked from /status (403), blocked past reschedule (400), allowed /cancel (200)',
    custStatusForbidden.status === 403 && reschedPast.status === 400 && custCancelOk.ok ? 'PASS' : 'FAIL',
    `statusEndpoint=${custStatusForbidden.status} reschedPast=${reschedPast.status} cancel=${custCancelOk.status}`
  );

  // 11. H-08: RabbitMQ q.media.events consumer active
  const rmqOut = execFileSync(
    'docker',
    ['exec', 'vitlojas-rabbitmq', 'rabbitmqctl', 'list_queues', 'name', 'messages', 'consumers'],
    { encoding: 'utf8' }
  );
  const mediaLine = rmqOut.split('\n').find((l) => l.startsWith('q.media.events\t')) || '';
  const mediaConsumers = Number(mediaLine.split('\t')[2] || 0);
  record(
    'H-08',
    'RabbitMQ q.media.events has active consumer',
    mediaConsumers >= 1 ? 'PASS' : 'FAIL',
    `line=${JSON.stringify(mediaLine.trim())}`
  );

  // 12. M-01: Unverified LAB_EMPLOYEE blocked from bookings; verified allowed
  const emp1Book = await apiJson('GET', '/employee/bookings', { token: emp1.token });
  const emp2Book = await apiJson('GET', '/employee/bookings', { token: emp2.token });
  record(
    'M-01',
    'Unverified LAB_EMPLOYEE blocked (403) while verified allowed (200)',
    emp1Book.status === 200 && emp2Book.status === 403 ? 'PASS' : 'FAIL',
    `verifiedEmp=${emp1Book.status} unverifiedEmp=${emp2Book.status}(${emp2Book.data?.message})`
  );

  // 13. H-07: Check nextCarePulseId unit behavior inside identity-service container (non-destructive dry run check)
  const idFmtCheck = execFileSync(
    'docker',
    [
      'exec',
      'vitlojas-identity-service',
      'node',
      '-e',
      `const { nextCarePulseId } = require('./dist/utils/carePulseId');
       const fakeTx = { idCounter: { upsert: async () => ({ seq: 1 }) } };
       Promise.all([nextCarePulseId(fakeTx, 'LAB_EMPLOYEE'), nextCarePulseId(fakeTx, 'CUSTOMER')]).then(([e, c]) => console.log(JSON.stringify({ emp: e, cus: c })));`,
    ],
    { encoding: 'utf8' }
  ).trim();
  const idFmt = JSON.parse(idFmtCheck);
  record(
    'H-07',
    'LAB_EMPLOYEE ID generator uses 4-digit VIT-LAB-0001 format (other roles unchanged at 6 digits)',
    idFmt.emp === 'VIT-LAB-0001' && idFmt.cus === 'CP-CUS-000001' ? 'PASS' : 'FAIL',
    idFmtCheck
  );

  // 14. Full Phase 2 E2E: Home Visit Physio (accept race -> arrived -> wrong OTP -> real OTP start -> complete -> cash settlement -> review)
  const hvBk = await apiJson('POST', '/bookings', {
    token: pat1.token,
    body: {
      serviceId: physioSvcs[0].id,
      serviceMode: 'HOME_VISIT',
      bookingDate: tomorrow,
      timeSlot: { startTime: '11:00', endTime: '12:00' },
      paymentMethod: 'CASH',
      plan: 'SINGLE',
      serviceAddress: addr,
    },
  });
  const hvId = hvBk.data?.booking?.id;
  const [c1, c2] = await Promise.all([
    apiJson('POST', `/bookings/${hvId}/accept`, { token: prv1.token }),
    apiJson('POST', `/bookings/${hvId}/accept`, { token: prv2.token }),
  ]);
  const winnerToken = c1.ok ? prv1.token : prv2.token;
  const arrived = await apiJson('POST', `/bookings/${hvId}/arrived`, { token: winnerToken });
  const serviceOtp = getServiceOtpFromDb(hvId);
  const wrongOtp = await apiJson('POST', `/bookings/${hvId}/start`, { token: winnerToken, body: { otp: '0000' } });
  const goodStart = await apiJson('POST', `/bookings/${hvId}/start`, { token: winnerToken, body: { otp: serviceOtp } });
  const complete = await apiJson('POST', `/bookings/${hvId}/complete`, { token: winnerToken, body: { paymentMethod: 'CASH' } });
  const cashPay = await apiJson('POST', '/payments/cash', { token: pat1.token, body: { bookingId: hvId } });
  const review = await apiJson('POST', '/reviews', {
    token: pat1.token,
    body: { bookingId: hvId, rating: 5, comment: 'Phase 6 E2E verified review' },
  });
  const settlements = await apiJson('GET', '/settlements/admin/all', { token: adminToken });
  record(
    'E2E-HV',
    'Home Visit full lifecycle (race -> arrived -> wrong OTP -> start -> complete -> cash -> review)',
    c1.ok !== c2.ok && arrived.ok && !wrongOtp.ok && goodStart.ok && complete.ok && cashPay.ok && review.ok ? 'PASS' : 'FAIL',
    `race=${c1.status}/${c2.status} arrived=${arrived.status} wrongOtp=${wrongOtp.status} start=${goodStart.status} complete=${complete.status} cashPay=${cashPay.status} review=${review.status} settlements=${settlements.status}`
  );

  // 15. Full Phase 2 E2E: Lab multi-test checkout -> assign -> emp accept -> collect -> PDF upload -> customer view -> mark viewed
  const labSvcs = (await apiJson('GET', '/services?categorySlug=lab-test')).data.services || [];
  await apiJson('DELETE', '/cart/clear', { token: pat1.token });
  await apiJson('POST', '/cart/add', { token: pat1.token, body: { serviceId: labSvcs[0].id, labId: lab1Id } });
  await apiJson('POST', '/cart/add', { token: pat1.token, body: { serviceId: labSvcs[1].id, labId: lab1Id } });
  const labCk = await apiJson('POST', '/cart/checkout', {
    token: pat1.token,
    body: {
      serviceMode: 'HOME_VISIT',
      bookingDate: tomorrow,
      timeSlot: { startTime: '08:00', endTime: '09:00' },
      paymentMethod: 'CASH',
      serviceAddress: addr,
    },
  });
  const labBkId = labCk.data?.booking?.id;
  const assign = await apiJson('POST', `/owner/bookings/${labBkId}/assign`, {
    token: lab1.token,
    body: { employeeId: emp1DbId },
  });
  const empAcc = await apiJson('POST', `/employee/bookings/${labBkId}/accept`, { token: emp1.token });
  const empCol = await apiJson('PATCH', `/employee/bookings/${labBkId}/status`, {
    token: emp1.token,
    body: { status: 'SAMPLE_COLLECTED' },
  });
  const lab2IdorAssign = await apiJson('POST', `/owner/bookings/${labBkId}/assign`, {
    token: (await otpLogin(ACCOUNTS['qa-lab-2'].phone, 'LAB')).token,
    body: { employeeId: emp1DbId },
  });
  const form = new FormData();
  form.append('bookingId', labBkId);
  form.append('customerId', pat1Id);
  form.append('testName', 'FBS & PPBS Panel');
  form.append('reportTitle', 'Phase 6 Verified Lab Report');
  form.append('report', new Blob([Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n')], { type: 'application/pdf' }), 'phase6-report.pdf');
  const upRes = await fetch(`${API_BASE}/reports/upload`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${lab1.token}` },
    body: form,
  });
  const upData = await upRes.json().catch(() => ({}));
  const repId = upData.report?.id || upData.id;
  const myReps = await apiJson('GET', '/reports/my-reports', { token: pat1.token });
  const pat2Rep = await apiJson('GET', `/reports/${repId}/download`, { token: pat2.token });
  const markViewed = repId ? await apiJson('PATCH', `/reports/${repId}/viewed`, { token: pat1.token }) : { status: 'NO_ID' };
  record(
    'E2E-LAB',
    'Lab E2E (checkout -> assign -> emp accept -> collect -> PDF upload -> customer view + IDOR)',
    labCk.ok && assign.ok && empAcc.ok && empCol.ok && upRes.ok && myReps.ok && markViewed.status === 200 && lab2IdorAssign.status === 403 ? 'PASS' : 'FAIL',
    `checkout=${labCk.status} assign=${assign.status} lab2Idor=${lab2IdorAssign.status} empAcc=${empAcc.status} collect=${empCol.status} upload=${upRes.status}(${upData?.message || ''}) myReps=${myReps.status} pat2Dl=${pat2Rep.status} viewed=${markViewed.status}`
  );

  // 16. Failure path: OT & Elder Care create/cancel
  const otSvcs = (await apiJson('GET', '/services?categorySlug=occupational-therapy')).data.services || [];
  const elderSvcs = (await apiJson('GET', '/services?categorySlug=elder-care')).data.services || [];
  const otBk = await apiJson('POST', '/bookings', {
    token: pat1.token,
    body: {
      serviceId: otSvcs[0].id,
      serviceMode: 'HOME_VISIT',
      bookingDate: tomorrow,
      timeSlot: { startTime: '14:00', endTime: '15:00' },
      serviceAddress: addr,
      plan: 'SINGLE',
    },
  });
  const elBk = await apiJson('POST', '/bookings', {
    token: pat1.token,
    body: {
      serviceId: elderSvcs[0].id,
      serviceMode: 'HOME_VISIT',
      bookingDate: tomorrow,
      timeSlot: { startTime: '15:00', endTime: '16:00' },
      serviceAddress: addr,
      plan: 'SINGLE',
    },
  });
  if (otBk.data?.booking?.id) await apiJson('PATCH', `/bookings/${otBk.data.booking.id}/cancel`, { token: pat1.token, body: { reason: 'cleanup' } });
  if (elBk.data?.booking?.id) await apiJson('PATCH', `/bookings/${elBk.data.booking.id}/cancel`, { token: pat1.token, body: { reason: 'cleanup' } });
  record(
    'E2E-OT-ELDER',
    'Occupational Therapy & Elder Care create/cancel',
    otBk.ok && elBk.ok ? 'PASS' : 'FAIL',
    `ot=${otBk.status} elder=${elBk.status}`
  );

  fs.writeFileSync(
    path.join(ROOT_DIR, 'qa', 'phase6-verification-results.json'),
    JSON.stringify({ generatedAt: new Date().toISOString(), results }, null, 2),
    'utf8'
  );
  const failed = results.filter((r) => r.status === 'FAIL');
  console.log(`=== PHASE 6 COMPLETE: ${results.length - failed.length}/${results.length} PASS -> qa/phase6-verification-results.json ===`);
  if (failed.length > 0) process.exitCode = 1;
}

main().catch((e) => {
  console.error('VERIFY FAILED:', e);
  process.exit(1);
});
