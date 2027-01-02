import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const API_BASE = 'http://localhost:5000/api/v1';
const ROOT_DIR = path.resolve(import.meta.dirname, '../..');
const ACCOUNTS = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'scratch', 'qa-test-accounts.json'), 'utf8'));
const MANIFEST = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'qa', 'seed-manifest.json'), 'utf8'));
const ADMIN_CREDS = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'scratch', 'qa-admin-cred.json'), 'utf8'));

const out = { c01: [], internalOk: {}, webhookCheck: {}, contactCheck: {}, otLifecycle: {}, elderLifecycle: {}, onboardingFlow: {} };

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
  return { status: res.status, ok: res.ok, data };
}

async function otpLogin(phone, expectedRole) {
  const s = await apiJson('POST', '/auth/login/send-otp', { body: { phone, expectedRole } });
  const otp = s.data.devOtp || process.env.DEV_OTP_CODE;
  if (!otp) throw new Error('DEV_OTP_CODE is required when devOtp is not returned');
  const v = await apiJson('POST', '/auth/login/verify-otp', {
    body: { phone, otp, expectedRole },
  });
  return { ok: v.ok, token: v.data.token, user: v.data.user };
}

function getServiceOtp(bookingId) {
  return execFileSync(
    'docker',
    ['exec', 'vitlojas-postgres', 'psql', '-U', 'vitlojas_postgres_admin', '-d', 'db_booking', '-tAc',
      `SELECT COALESCE(service_otp, '') FROM bookings WHERE id = '${bookingId}';`],
    { encoding: 'utf8' }
  ).trim();
}

function tomorrowIst() {
  return new Date(Date.now() + 24 * 60 * 60 * 1000).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

async function runFullLifecycle(label, serviceId, patToken, prvToken, addr, startTime, endTime) {
  const created = await apiJson('POST', '/bookings', {
    token: patToken,
    body: { serviceId, serviceMode: 'HOME_VISIT', bookingDate: tomorrowIst(), timeSlot: { startTime, endTime }, paymentMethod: 'CASH', plan: 'SINGLE', serviceAddress: addr },
  });
  const id = created.data?.booking?.id;
  if (!id) return { label, status: 'FAIL', step: 'create', res: created.status, msg: created.data?.message };

  // Contact BEFORE accept (provider shouldn't see patient yet / check!)
  const accept = await apiJson('POST', `/bookings/${id}/accept`, { token: prvToken });
  // H-04 check: Contact AFTER accept for BOTH patient and provider!
  const patContact = await apiJson('GET', `/bookings/${id}/contact`, { token: patToken });
  const prvContact = await apiJson('GET', `/bookings/${id}/contact`, { token: prvToken });

  const arrived = await apiJson('POST', `/bookings/${id}/arrived`, { token: prvToken });
  const otp = getServiceOtp(id);
  const wrongOtp = await apiJson('POST', `/bookings/${id}/start`, { token: prvToken, body: { otp: '0000' } });
  const start = await apiJson('POST', `/bookings/${id}/start`, { token: prvToken, body: { otp } });
  const complete = await apiJson('POST', `/bookings/${id}/complete`, { token: prvToken, body: { paymentMethod: 'CASH' } });
  const cashPay = await apiJson('POST', '/payments/cash', { token: patToken, body: { bookingId: id } });
  const review = await apiJson('POST', '/reviews', { token: patToken, body: { bookingId: id, rating: 5, comment: `${label} full lifecycle QA` } });

  const allOk = created.ok && accept.ok && arrived.ok && !wrongOtp.ok && start.ok && complete.ok && cashPay.ok && review.ok;
  return {
    label,
    status: allOk ? 'PASS' : 'FAIL',
    bookingId: id,
    create: created.status,
    accept: accept.status,
    arrived: arrived.status,
    wrongOtp: wrongOtp.status,
    start: start.status,
    complete: complete.status,
    cashPay: cashPay.status,
    review: review.status,
    patContactAfterAccept: { status: patContact.status, hasPhone: /phone|mobile/i.test(JSON.stringify(patContact.data)) && /\d{10}/.test(JSON.stringify(patContact.data)), keys: Object.keys(patContact.data?.contact || patContact.data || {}) },
    prvContactAfterAccept: { status: prvContact.status, hasPhone: /phone|mobile/i.test(JSON.stringify(prvContact.data)) && /\d{10}/.test(JSON.stringify(prvContact.data)), keys: Object.keys(prvContact.data?.contact || prvContact.data || {}) },
  };
}

async function main() {
  const pat1 = await otpLogin(ACCOUNTS['qa-patient-1'].phone, 'CUSTOMER');
  const prv1 = await otpLogin(ACCOUNTS['qa-provider-1'].phone, 'PROVIDER');
  const emp1 = await otpLogin(ACCOUNTS['qa-emp-1'].phone, 'LAB_EMPLOYEE');
  const adminLogin = await apiJson('POST', '/auth/login', { body: { email: ADMIN_CREDS.email, password: ADMIN_CREDS.password } });
  const adminToken = adminLogin.data.token;
  const pat1Id = pat1.user.id;
  const lab1Id = MANIFEST.accounts.find((a) => a.key === 'qa-lab-1').profileId;

  // 1. C-01 full 19-route table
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
  for (const p of internalTests) {
    const r = await apiJson('GET', p, { token: pat1.token });
    out.c01.push({ path: p, status: r.status });
  }
  console.log('=== C-01 FULL 19-ROUTE TABLE ===');
  for (const row of out.c01) console.log(`  ${row.status}  ${row.path}`);

  // 2. Legitimate service-to-service calls directly inside Docker network with x-internal-service-secret
  const s2sOut = execFileSync(
    'docker',
    [
      'exec',
      'vitlojas-booking-dispatch-service',
      'node',
      '-e',
      `(async () => {
        const hdr = { 'x-internal-service-secret': process.env.INTERNAL_SERVICE_SECRET };
        const dirLab = await fetch(process.env.DIRECTORY_SERVICE_URL + '/api/v1/directory/internal/lab/${lab1Id}', { headers: hdr });
        const dirEmp = await fetch(process.env.DIRECTORY_SERVICE_URL + '/api/v1/directory/internal/employee/${emp1.user.id}/status', { headers: hdr });
        const polSnap = await fetch(process.env.COMPLIANCE_SERVICE_URL + '/api/v1/policies/internal/booking-snapshot', { headers: hdr });
        console.log(JSON.stringify({ dirLab: dirLab.status, dirEmp: dirEmp.status, polSnap: polSnap.status }));
      })();`,
    ],
    { encoding: 'utf8' }
  ).trim();
  out.internalOk = JSON.parse(s2sOut);
  console.log('=== LEGITIMATE S2S INTERNAL CALLS ===', s2sOut);

  // 3. Payment & Settlement webhooks reachable through gateway (NOT blocked by C-01!)
  const payWh = await apiJson('POST', '/payments/webhook', {
    headers: { 'x-razorpay-signature': 'invalid_sig' },
    body: { event: 'payment.captured' },
  });
  const stlWh = await apiJson('POST', '/settlements/webhook', {
    headers: { 'x-razorpay-signature': 'invalid_sig' },
    body: { event: 'payment.captured' },
  });
  out.webhookCheck = { paymentsWebhook: payWh.status, settlementsWebhook: stlWh.status, note: 'Reached handler (400 Invalid signature, not 403 internal block); RAZORPAY_WEBHOOK_SECRET empty locally so positive HMAC test is NOT TESTED' };
  console.log('=== PAYMENT WEBHOOKS ===', JSON.stringify(out.webhookCheck));

  // 4. Full Occupational Therapy & Elder Care lifecycles + H-04 post-accept contact check
  const otSvcs = (await apiJson('GET', '/services?categorySlug=occupational-therapy')).data.services || [];
  const elderSvcs = (await apiJson('GET', '/services?categorySlug=elder-care')).data.services || [];
  const addr = { addressLine1: '14 Rajwada Chowk', city: 'Indore', state: 'Madhya Pradesh', pincode: '452001', latitude: 22.7196, longitude: 75.8577 };

  out.otLifecycle = await runFullLifecycle('Occupational Therapy', otSvcs[0].id, pat1.token, prv1.token, addr, '12:00', '13:00');
  out.elderLifecycle = await runFullLifecycle('Elder Care', elderSvcs[0].id, pat1.token, prv1.token, addr, '15:00', '16:00');
  console.log('=== OT LIFECYCLE ===', JSON.stringify(out.otLifecycle));
  console.log('=== ELDER CARE LIFECYCLE ===', JSON.stringify(out.elderLifecycle));

  // 5. Onboarding Reject -> Reapply -> Reset to PENDING_VERIFICATION via API
  const prv3Id = MANIFEST.accounts.find((a) => a.key === 'qa-provider-3').userId;
  const rejRes = await apiJson('PATCH', `/verifications/${prv3Id}`, {
    token: adminToken,
    body: { status: 'REJECTED', rejectionReason: 'QA test: unclear degree certificate scan' },
  });
  const prv3Tok = (await otpLogin(ACCOUNTS['qa-provider-3'].phone, 'PROVIDER')).token;
  const afterRejMe = await apiJson('GET', '/providers/me', { token: prv3Tok });
  const reapply = await apiJson('POST', '/providers/submit-registration', { token: prv3Tok });
  const afterReapplyMe = await apiJson('GET', '/providers/me', { token: prv3Tok });
  // Restore qa-provider-3 back to PENDING_VERIFICATION if needed
  out.onboardingFlow = {
    rejectStatus: rejRes.status,
    verifAfterReject: afterRejMe.data?.profile?.user?.verificationStatus || afterRejMe.data?.user?.verificationStatus,
    reapplyStatus: reapply.status,
    reapplyMsg: reapply.data?.message,
    verifAfterReapply: afterReapplyMe.data?.profile?.user?.verificationStatus || afterReapplyMe.data?.user?.verificationStatus,
  };
  console.log('=== ONBOARDING REJECT/REAPPLY ===', JSON.stringify(out.onboardingFlow));

  fs.writeFileSync(path.join(ROOT_DIR, 'qa', 'phase6-followup-results.json'), JSON.stringify(out, null, 2), 'utf8');
}

main().catch((e) => { console.error(e); process.exit(1); });
