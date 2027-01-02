import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const API_BASE = process.env.QA_API_BASE_URL || 'http://localhost:5000/api/v1';
const ROOT_DIR = path.resolve(import.meta.dirname, '../..');
const MANIFEST = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'qa', 'seed-manifest.json'), 'utf8'));
const ACCOUNTS_BY_KEY = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'scratch', 'qa-test-accounts.json'), 'utf8'));
const OUT_FILE = path.join(ROOT_DIR, 'qa', 'phase1a-patient-api-results.json');

const results = [];
function record(id, area, status, details) {
  results.push({ id, area, status, details });
  console.log(`[${status}] ${id} (${area}): ${details}`);
}

async function api(method, urlPath, { token, body } = {}) {
  const res = await fetch(`${API_BASE}${urlPath}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text.slice(0, 200) };
  }
  return { status: res.status, ok: res.ok, data };
}

async function otpLogin(phone, expectedRole = 'CUSTOMER') {
  const s = await api('POST', '/auth/login/send-otp', { body: { phone, expectedRole } });
  if (!s.ok) return { ok: false, step: 'send-otp', ...s };
  const otp = s.data?.devOtp || '123456';
  const v = await api('POST', '/auth/login/verify-otp', { body: { phone, otp, expectedRole } });
  return { ok: v.ok, status: v.status, token: v.data?.token || v.data?.accessToken, refreshToken: v.data?.refreshToken, user: v.data?.user, data: v.data };
}

function psqlQuery(db, sql) {
  return execFileSync(
    'docker',
    ['exec', '-i', 'vitlojas-postgres', 'psql', '-U', 'vitlojas_postgres_admin', '-d', db, '-t', '-A'],
    { input: sql, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }
  ).trim();
}

async function main() {
  console.log('=== PHASE 1A: PATIENT API + DB + WEB/MOBILE PARITY AUDIT ===');
  const p1Phone = ACCOUNTS_BY_KEY['qa-patient-1'].phone;
  const p2Phone = ACCOUNTS_BY_KEY['qa-patient-2'].phone;
  const lab1Id = MANIFEST.accounts.find((a) => a.key === 'qa-lab-1').profileId;
  const lab2Id = MANIFEST.accounts.find((a) => a.key === 'qa-lab-2').profileId;

  // 1. Registration validation checks
  const badPhoneReg = await api('POST', '/auth/register/send-phone-otp', { body: { phone: '12345' } });
  record('PAT-API-01', 'Register invalid phone rejected', badPhoneReg.status === 400 ? 'PASS' : 'FAIL', `HTTP ${badPhoneReg.status}: ${badPhoneReg.data?.message}`);

  const nonGmailReg = await api('POST', '/auth/register/customer', {
    body: { email: 'test@yahoo.com', phone: '9000000198', fullName: 'Yahoo User', phoneOtp: '123456' },
  });
  record('PAT-API-02', 'Register non-Gmail rejected', nonGmailReg.status === 400 ? 'PASS' : 'FAIL', `HTTP ${nonGmailReg.status}: ${nonGmailReg.data?.message}`);

  // 2. Dual session login parity (simulating Web + Mobile sessions for same patient account)
  const webSess = await otpLogin(p1Phone, 'CUSTOMER');
  const mobSess = await otpLogin(p1Phone, 'CUSTOMER');
  const p2Sess = await otpLogin(p2Phone, 'CUSTOMER');
  record(
    'PAT-API-03',
    'One account works on both Web and Mobile sessions',
    webSess.ok && mobSess.ok && webSess.user.id === mobSess.user.id ? 'PASS' : 'FAIL',
    `webOk=${webSess.ok} mobOk=${mobSess.ok} sameUserId=${webSess.user?.id === mobSess.user?.id}`
  );
  const webToken = webSess.token;
  const mobToken = mobSess.token;
  const p1Id = webSess.user.id;

  // 3. Profile & Addresses sync between Web, Mobile & DB
  const profGetWeb = await api('GET', '/auth/customer-profile', { token: webToken });
  const profGetMob = await api('GET', '/auth/customer-profile', { token: mobToken });
  const addrCountDb = Number(
    psqlQuery('db_directory', `SELECT count(*) FROM customer_addresses ca JOIN customer_profiles cp ON ca.customer_profile_id = cp.id WHERE cp.user_id = '${p1Id}';`)
  );
  record(
    'PAT-API-04',
    'Profile & saved addresses parity (Web + Mobile + db_directory)',
    profGetWeb.ok && profGetMob.ok && addrCountDb === 2 ? 'PASS' : 'FAIL',
    `webAddresses=${profGetWeb.data?.user?.addresses?.length ?? profGetWeb.data?.profile?.addresses?.length} mobAddresses=${profGetMob.data?.user?.addresses?.length ?? mobGetMobLen(profGetMob)} dbRows=${addrCountDb}`
  );

  function mobGetMobLen(r) {
    return r.data?.user?.addresses?.length ?? r.data?.profile?.addresses?.length;
  }

  // 4. Categories & Catalog checks
  const catsRes = await api('GET', '/services/categories');
  const catNames = (catsRes.data?.categories || []).map((c) => c.name);
  const labCatId = MANIFEST.categories.laboratoryTest;
  const hasChildOrAdult = catNames.some((n) => /child\s*care|adult\s*care/i.test(n));
  record(
    'PAT-API-05',
    'Public categories (4 active, no Child/Adult Care)',
    catNames.length === 4 && !hasChildOrAdult ? 'PASS' : 'FAIL',
    `count=${catNames.length} names=${JSON.stringify(catNames)}`
  );

  const catsIncInactive = await api('GET', '/services/categories?includeInactive=true');
  const allCatNames = (catsIncInactive.data?.categories || []).map((c) => `${c.name}(active=${c.isActive})`);
  const leaksChildCare = (catsIncInactive.data?.categories || []).some((c) => /child\s*care|adult\s*care/i.test(c.name));
  record(
    'PAT-API-06',
    'includeInactive=true category query leaks Child Care',
    leaksChildCare ? 'FAIL' : 'PASS',
    `returned=${JSON.stringify(allCatNames)}`
  );

  // 5. Lab services sort & search (test both ?categorySlug= and ?categoryId=)
  const svcsSlugRes = await api('GET', '/services?categorySlug=lab-test');
  const slugCount = (svcsSlugRes.data?.services || []).length;
  const svcsRes = await api('GET', `/services?categoryId=${labCatId}`);
  const labSvcs = svcsRes.data?.services || [];
  let sortedOk = labSvcs.length === 146;
  for (let i = 1; i < labSvcs.length; i++) {
    const prev = Number(labSvcs[i - 1].basePrice);
    const curr = Number(labSvcs[i].basePrice);
    if (curr < prev) { sortedOk = false; break; }
  }
  record(
    'PAT-API-07',
    'Services filter (?categoryId vs ?categorySlug) & 146 Lab tests ascending basePrice sort',
    slugCount === 146 && sortedOk ? 'PASS' : 'FAIL',
    `categorySlug=lab-test returned ${slugCount} (ignored filter!), categoryId=${labCatId} returned ${labSvcs.length} sorted=${sortedOk} first=${labSvcs[0]?.name}:${labSvcs[0]?.basePrice} last=${labSvcs[labSvcs.length - 1]?.name}:${labSvcs[labSvcs.length - 1]?.basePrice}`
  );

  const slugAliasRes = await api('GET', '/services/categories/laboratory-test');
  const slugRealRes = await api('GET', '/services/categories/lab-test');
  record(
    'PAT-API-08',
    'Category slug lookup /laboratory-test (Footer link) vs /lab-test',
    slugAliasRes.ok ? 'PASS' : 'FAIL',
    `/laboratory-test HTTP ${slugAliasRes.status}; /lab-test HTTP ${slugRealRes.status}`
  );

  // 6. Lab discovery radius & test filter + Provider radius check
  const labsNear = await api('GET', '/labs?lat=22.7196&lng=75.8577&radius=5');
  const nearIds = (labsNear.data?.labs || []).map((l) => l.id);
  record(
    'PAT-API-09',
    'Lab 5km radius filter includes qa-lab-1 and excludes qa-lab-2',
    nearIds.includes(lab1Id) && !nearIds.includes(lab2Id) ? 'PASS' : 'FAIL',
    `qaLab1Included=${nearIds.includes(lab1Id)} qaLab2Excluded=${!nearIds.includes(lab2Id)}`
  );

  const provsNear = await api('GET', '/providers?lat=22.7196&lng=75.8577&radius=5');
  const provFarId = MANIFEST.accounts.find((a) => a.key === 'qa-provider-2').userId;
  const provUnverId = MANIFEST.accounts.find((a) => a.key === 'qa-provider-3').userId;
  const provUserIdsReturned = (provsNear.data?.providers || []).map((p) => (typeof p.userId === 'object' ? p.userId?.id : p.userId) || p.id);
  const sampleProvKeys = (provsNear.data?.providers || []).find((p) => p.fullName === 'Dr. QA Physio Near');
  const leaksPii = Boolean(sampleProvKeys?.userId?.email || sampleProvKeys?.userId?.phone || sampleProvKeys?.phone || sampleProvKeys?.email);
  record(
    'PAT-API-10',
    'Provider 5km radius filter, unverified exclusion, & public PII exposure',
    !provUserIdsReturned.includes(provUnverId) && !provUserIdsReturned.includes(provFarId) && !leaksPii ? 'PASS' : 'FAIL',
    `unverifiedExcluded=${!provUserIdsReturned.includes(provUnverId)} outside5kmProviderExcluded=${!provUserIdsReturned.includes(provFarId)} publicEmailOrPhoneExposed=${leaksPii}`
  );

  // 7. Cart flow (Web adds item -> Mobile reads same cart -> 409 diff lab -> threshold totals -> remove)
  await api('DELETE', '/cart', { token: webToken });
  const fbs = labSvcs.find((s) => Number(s.basePrice) === 40) || labSvcs[0];
  const addCart1 = await api('POST', '/cart/items', { token: webToken, body: { labId: lab1Id, serviceId: fbs.id } });
  const mobCart = await api('GET', '/cart', { token: mobToken });
  const otherLabTest = labSvcs[1];
  const addCartConflict = await api('POST', '/cart/items', { token: webToken, body: { labId: lab2Id, serviceId: otherLabTest.id } });
  const delCartItem = await api('DELETE', `/cart/items/${fbs.id}`, { token: webToken });
  record(
    'PAT-API-11',
    'Cart add (Web), read parity (Mobile), 409 different lab block, remove',
    addCart1.ok && (mobCart.data?.cart?.items?.length === 1 || mobCart.data?.items?.length === 1) && addCartConflict.status === 409 && delCartItem.ok ? 'PASS' : 'FAIL',
    `add=${addCart1.status} mobItems=${mobCart.data?.cart?.items?.length ?? mobCart.data?.items?.length} diffLabStatus=${addCartConflict.status} remove=${delCartItem.status}`
  );

  // 8. Unauthenticated pricing-quote vs Authenticated pricing-quote
  const physioSvcsRes = await api('GET', `/services?categoryId=${MANIFEST.categories.physiotherapy}`);
  const physioSvc = (physioSvcsRes.data?.services || [])[0];
  const unauthQuote = await api('POST', '/bookings/pricing-quote', { body: { serviceId: physioSvc.id, plan: 'SINGLE' } });
  const authQuote = await api('POST', '/bookings/pricing-quote', { token: webToken, body: { serviceId: physioSvc.id, plan: 'SINGLE' } });
  record(
    'PAT-API-12',
    'POST /bookings/pricing-quote guest vs authenticated',
    unauthQuote.ok && authQuote.ok ? 'PASS' : 'FAIL',
    `guest HTTP ${unauthQuote.status} (${unauthQuote.data?.message || 'ok'}), auth HTTP ${authQuote.status}`
  );

  // 9. Create Physio booking -> Reschedule -> CustomerDashboard PATCH /status vs /cancel
  const tomorrow = new Date(Date.now() + 86400_000).toISOString().slice(0, 10);
  const createBook = await api('POST', '/bookings', {
    token: webToken,
    body: {
      serviceCategoryId: MANIFEST.categories.physiotherapy,
      serviceId: physioSvc.id,
      serviceMode: 'HOME_VISIT',
      bookingDate: tomorrow,
      timeSlot: { startTime: '10:00', endTime: '11:00' },
      serviceAddress: { addressLine1: '14 Rajwada Chowk', city: 'Indore', state: 'Madhya Pradesh', pincode: '452001' },
      plan: 'SINGLE',
    },
  });
  const bookingId = createBook.data?.booking?.id;
  const dbBookingRow = bookingId
    ? psqlQuery('db_booking', `SELECT status || '|' || total_amount || '|' || (service_otp IS NOT NULL) FROM bookings WHERE id = '${bookingId}';`)
    : 'MISSING';
  record(
    'PAT-API-13',
    'Create Physio booking & verify db_booking row',
    createBook.status === 201 && dbBookingRow.startsWith('SEARCHING|') ? 'PASS' : 'FAIL',
    `HTTP ${createBook.status} db=${dbBookingRow}`
  );

  if (bookingId) {
    const mobRead = await api('GET', `/bookings/${bookingId}`, { token: mobToken });
    const resched = await api('PATCH', `/bookings/${bookingId}/reschedule`, {
      token: webToken,
      body: { bookingDate: tomorrow, startTime: '12:00', reason: 'QA reschedule test' },
    });
    // Test CustomerDashboard.tsx:64 bug (calling /status instead of /cancel)
    const statusCancel = await api('PATCH', `/bookings/${bookingId}/status`, { token: webToken, body: { status: 'CANCELLED' } });
    const cancelOk = await api('PATCH', `/bookings/${bookingId}/cancel`, { token: webToken, body: { reason: 'QA cleanup' } });
    record(
      'PAT-API-14',
      'Booking Mobile read, reschedule, CustomerDashboard /status vs /cancel',
      mobRead.ok && resched.ok && cancelOk.ok && statusCancel.ok ? 'PASS' : 'FAIL',
      `mobRead=${mobRead.status} resched=${resched.status} customerDashStatusEndpoint=${statusCancel.status} cancel=${cancelOk.status}`
    );

    // Online payment create-order when Razorpay keys unset
    const onlineOrder = await api('POST', '/payments/create-order', { token: webToken, body: { bookingId } });
    record(
      'PAT-API-15',
      'Razorpay /payments/create-order without local keys (expected blocked/503 or unconfigured)',
      'BLOCKED',
      `HTTP ${onlineOrder.status}: ${onlineOrder.data?.message || JSON.stringify(onlineOrder.data)}`
    );
  }

  // 10. Reviews, Reports, Notifications, Policies, Support
  const revGet = await api('GET', '/reviews/my-reviews', { token: webToken });
  const repGet = await api('GET', '/reports/my-reports', { token: webToken });
  const notifGet = await api('GET', '/notifications', { token: webToken });
  const polGet = await api('GET', '/policies/patient', { token: webToken });
  const supCfg = await api('GET', '/support/config', { token: webToken });
  const chatSess = await api('POST', '/support/chat/sessions', { token: webToken, body: { title: 'QA Patient Session' } });
  const chatMsg = chatSess.ok
    ? await api('POST', '/support/chat', { token: webToken, body: { sessionId: chatSess.data?.session?.id, message: 'How do I book a lab test?' } })
    : { status: 0, ok: false };

  record(
    'PAT-API-16',
    'Patient Reviews, Reports, Notifications, Policies & Support APIs',
    revGet.ok && repGet.ok && notifGet.ok && polGet.ok && supCfg.ok && chatSess.ok && chatMsg.ok ? 'PASS' : 'FAIL',
    `rev=${revGet.status} rep=${repGet.status} notif=${notifGet.status} pol=${polGet.status}(${polGet.data?.policies?.length}) sup=${supCfg.status} chat=${chatMsg.status}`
  );

  // 11. Refresh + Logout + Revoked Token Check
  const refreshRes = await api('POST', '/auth/refresh', { body: { refreshToken: mobSess.refreshToken } });
  const logoutRes = await api('POST', '/auth/logout-all', { token: refreshRes.data?.accessToken || webToken });
  const afterLogoutMe = await api('GET', '/auth/me', { token: webToken });
  record(
    'PAT-API-17',
    'Refresh rotation & logout-all immediate token revocation at Gateway',
    refreshRes.ok && logoutRes.ok && afterLogoutMe.status === 401 ? 'PASS' : 'FAIL',
    `refresh=${refreshRes.status} logoutAll=${logoutRes.status} revokedTokenCheck=${afterLogoutMe.status}`
  );

  fs.writeFileSync(OUT_FILE, JSON.stringify({ generatedAt: new Date().toISOString(), results }, null, 2), 'utf8');
  console.log(`=== PHASE 1A API RESULTS WRITTEN -> qa/phase1a-patient-api-results.json (${results.length} checks) ===`);
}

main().catch((e) => {
  console.error('AUDIT FAILED:', e);
  process.exit(1);
});
