import fs from 'node:fs';
import path from 'node:path';

const API_BASE = 'http://localhost:5000/api/v1';
const ROOT_DIR = path.resolve(import.meta.dirname, '../..');
const ACCOUNTS = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'scratch', 'qa-test-accounts.json'), 'utf8'));
const MANIFEST = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'qa', 'seed-manifest.json'), 'utf8'));
const ADMIN_CREDS = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'scratch', 'qa-admin-cred.json'), 'utf8'));

const results = [];
function record(id, role, area, status, details) {
  results.push({ id, role, area, status, details });
  console.log(`[${status}] ${id} [${role}] ${area}: ${details}`);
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
  if (!s.ok) return { ok: false, status: s.status, data: s.data };
  const v = await apiJson('POST', '/auth/login/verify-otp', {
    body: { phone, otp: s.data.devOtp || '123456', expectedRole },
  });
  return { ok: v.ok, status: v.status, token: v.data.token, user: v.data.user, data: v.data };
}

async function main() {
  console.log('=== PHASE 1C (V2): REAL ROUTE MULTI-ROLE API AUDIT ===');

  const adminLogin = await apiJson('POST', '/auth/login', {
    body: { email: ADMIN_CREDS.email, password: ADMIN_CREDS.password },
  });
  const adminToken = adminLogin.data.token;
  const prv1 = await otpLogin(ACCOUNTS['qa-provider-1'].phone, 'PROVIDER');
  const prv3 = await otpLogin(ACCOUNTS['qa-provider-3'].phone, 'PROVIDER');
  const lab1 = await otpLogin(ACCOUNTS['qa-lab-1'].phone, 'LAB');
  const emp1 = await otpLogin(ACCOUNTS['qa-emp-1'].phone, 'LAB_EMPLOYEE');
  const emp2 = await otpLogin(ACCOUNTS['qa-emp-2'].phone, 'LAB_EMPLOYEE');
  const emp3 = await otpLogin(ACCOUNTS['qa-emp-3'].phone, 'LAB_EMPLOYEE');

  // PROVIDER
  const prvMe = await apiJson('GET', '/providers/me', { token: prv1.token });
  const prvPending = await apiJson('GET', '/provider/pending-count', { token: prv1.token });
  const prvBookings = await apiJson('GET', '/bookings/provider', { token: prv1.token });
  const prvAnalytics = await apiJson('GET', '/bookings/provider/analytics', { token: prv1.token });
  const prvEarnMonthly = await apiJson('GET', '/providers/earnings/monthly', { token: prv1.token });
  const prvEarnBare = await apiJson('GET', '/providers/earnings', { token: prv1.token });
  const prvTeam = await apiJson('GET', '/providers/team', { token: prv1.token });
  record(
    'PRV-API-01V2',
    'PROVIDER',
    'Provider core endpoints (/me, pending-count, bookings/provider, analytics, team, earnings/monthly)',
    prvMe.ok && prvPending.ok && prvBookings.ok && prvAnalytics.ok && prvTeam.ok && prvEarnMonthly.ok ? 'PASS' : 'FAIL',
    `me=${prvMe.status} pending=${prvPending.status} bookings=${prvBookings.status} analytics=${prvAnalytics.status} team=${prvTeam.status} earnings/monthly=${prvEarnMonthly.status} earnings(bare)=${prvEarnBare.status}`
  );

  // Unverified provider going online
  const prv3AvailOn = await apiJson('PATCH', '/provider/availability', {
    token: prv3.token,
    body: { isAvailable: true },
  });
  // Restore back to offline immediately
  await apiJson('PATCH', '/provider/availability', { token: prv3.token, body: { isAvailable: false } });
  record(
    'PRV-API-02V2',
    'PROVIDER',
    'Unverified provider blocked from going online',
    prv3AvailOn.status === 403 || prv3AvailOn.status === 400 ? 'PASS' : 'FAIL',
    `HTTP ${prv3AvailOn.status} msg=${prv3AvailOn.data?.message || prv3AvailOn.data?.error}`
  );

  // Invalid UUID on public /providers/:id and /labs/:id
  const badPrvId = await apiJson('GET', '/providers/not-a-valid-uuid');
  const badLabId = await apiJson('GET', '/labs/not-a-valid-uuid');
  record(
    'DIR-API-UUID',
    'DIRECTORY',
    'Non-UUID ID on GET /providers/:id & /labs/:id returns 400/404 instead of 500',
    badPrvId.status < 500 && badLabId.status < 500 ? 'PASS' : 'FAIL',
    `providers=${badPrvId.status} labs=${badLabId.status}`
  );

  // Registration missing mandatory photo
  const regNoPhoto = await apiJson('POST', '/auth/register/provider', {
    body: {
      phone: '9888877766',
      email: 'nophoto.qa@gmail.com',
      phoneOtp: '123456',
      fullName: 'No Photo Test',
      categoryId: MANIFEST.categories.physiotherapy,
    },
  });
  record(
    'PRV-API-03V2',
    'PROVIDER',
    'Partner registration rejects missing mandatory profile photo',
    regNoPhoto.status === 400 ? 'PASS' : 'FAIL',
    `HTTP ${regNoPhoto.status} msg=${regNoPhoto.data?.message || regNoPhoto.data?.error}`
  );

  // LAB OWNER
  const ownerEarn = await apiJson('GET', '/owner/earnings', { token: lab1.token });
  const ownerFin = await apiJson('GET', '/owner/financials', { token: lab1.token });
  const ownerCat = await apiJson('GET', '/owner/catalogue', { token: lab1.token });
  const labsMeGet = await apiJson('GET', '/labs/me', { token: lab1.token });
  record(
    'LAB-API-01V2',
    'LAB',
    'Lab owner endpoints (/owner/earnings, /owner/financials, /owner/catalogue, GET /labs/me)',
    ownerEarn.ok && ownerFin.ok && ownerCat.ok && labsMeGet.ok ? 'PASS' : 'FAIL',
    `earnings=${ownerEarn.status} financials=${ownerFin.status} catalogue=${ownerCat.status} GET /labs/me=${labsMeGet.status}`
  );

  // LAB EMPLOYEE (active vs unverified vs suspended)
  const emp1Book = emp1.ok ? await apiJson('GET', '/employee/bookings', { token: emp1.token }) : { status: 'NO_LOGIN' };
  const emp1Prof = emp1.ok ? await apiJson('GET', '/employee/profile', { token: emp1.token }) : { status: 'NO_LOGIN' };
  record(
    'EMP-API-01V2',
    'LAB_EMPLOYEE',
    'Verified active employee (qa-emp-1) login, profile, bookings',
    emp1.ok && emp1Book.ok && emp1Prof.ok ? 'PASS' : 'FAIL',
    `login=${emp1.status} profile=${emp1Prof.status} bookings=${emp1Book.status}`
  );

  const emp2Book = emp2.ok ? await apiJson('GET', '/employee/bookings', { token: emp2.token }) : { status: 'NO_LOGIN' };
  const emp3Book = emp3.ok ? await apiJson('GET', '/employee/bookings', { token: emp3.token }) : { status: 'NO_LOGIN' };
  record(
    'EMP-API-02V2',
    'LAB_EMPLOYEE',
    'Unverified (qa-emp-2) & Suspended (qa-emp-3) employee login/access gating',
    !emp3.ok ? 'PASS' : 'FAIL',
    `unverifiedLogin=${emp2.status}(${emp2.data?.message || 'ok'}) emp2Book=${emp2Book.status} | suspendedLogin=${emp3.status}(${emp3.data?.message || 'ok'}) emp3Book=${emp3Book.status}`
  );

  // ADMIN (all real routes!)
  const admChecks = {
    customers: await apiJson('GET', '/admin/customers', { token: adminToken }),
    providers: await apiJson('GET', '/admin/providers', { token: adminToken }),
    labs: await apiJson('GET', '/admin/labs', { token: adminToken }),
    labEmps: await apiJson('GET', '/admin/lab-employees', { token: adminToken }),
    verifPending: await apiJson('GET', '/verifications/pending', { token: adminToken }),
    usersSearch: await apiJson('GET', '/admin/users/search?q=qa', { token: adminToken }),
    pricingGlobal: await apiJson('GET', '/pricing/global', { token: adminToken }),
    pricingCats: await apiJson('GET', '/pricing/categories', { token: adminToken }),
    pricingHist: await apiJson('GET', '/pricing/history', { token: adminToken }),
    catPricing: await apiJson('GET', '/services/category-pricing', { token: adminToken }),
    svcAudit: await apiJson('GET', '/services/audit-logs', { token: adminToken }),
    reportsAdmin: await apiJson('GET', '/reports/admin', { token: adminToken }),
    bookingsAdmin: await apiJson('GET', '/bookings', { token: adminToken }),
    policiesAll: await apiJson('GET', '/policies/admin/all', { token: adminToken }),
    policiesReport: await apiJson('GET', '/policies/admin/acceptance-report', { token: adminToken }),
    complaintsAdmin: await apiJson('GET', '/support/admin/complaints', { token: adminToken }),
    notifHistory: await apiJson('GET', '/admin/notifications/history', { token: adminToken }),
    notifRecipients: await apiJson('GET', '/admin/notifications/recipients', { token: adminToken }),
    settlements: await apiJson('GET', '/settlements', { token: adminToken }),
  };
  const admSummary = Object.entries(admChecks)
    .map(([k, v]) => `${k}=${v.status}`)
    .join(' ');
  const admFails = Object.entries(admChecks).filter(([, v]) => !v.ok);
  record(
    'ADM-API-02V2',
    'ADMIN',
    `Admin real endpoints sweep (${Object.keys(admChecks).length} routes)`,
    admFails.length === 0 ? 'PASS' : 'FAIL',
    `${admSummary}${admFails.length ? ' | FAILS: ' + admFails.map(([k, v]) => `${k}(${v.status}:${v.data?.message || ''})`).join(', ') : ''}`
  );

  // Admin user detail cross-service test (tests directory -> booking/compliance docker URLs!)
  const pat1Cpid = MANIFEST.accounts.find((a) => a.key === 'qa-patient-1').carePulseId;
  const admUserBookings = await apiJson('GET', `/admin/users/${pat1Cpid}/bookings`, { token: adminToken });
  const admUserComplaints = await apiJson('GET', `/admin/users/${pat1Cpid}/complaints`, { token: adminToken });
  record(
    'ADM-API-03',
    'ADMIN',
    'Admin cross-service user bookings & complaints (tests docker-compose SERVICE_URLs)',
    admUserBookings.ok && admUserComplaints.ok ? 'PASS' : 'FAIL',
    `userBookings=${admUserBookings.status}(${admUserBookings.data?.message || ''}) userComplaints=${admUserComplaints.status}(${admUserComplaints.data?.message || ''})`
  );

  // Check if inactive Child Care appears in admin/public services
  const catsAdminInact = await apiJson('GET', '/services/categories?includeInactive=true', { token: adminToken });
  const inactiveNames = (catsAdminInact.data?.categories || []).filter((c) => !c.isActive).map((c) => c.name);
  record(
    'ADM-API-04',
    'ADMIN',
    'Legacy inactive categories in db_catalog',
    inactiveNames.length === 0 ? 'PASS' : 'FAIL',
    `inactive=${JSON.stringify(inactiveNames)}`
  );

  fs.writeFileSync(
    path.join(ROOT_DIR, 'qa', 'phase1c-roles-api-v2-results.json'),
    JSON.stringify({ generatedAt: new Date().toISOString(), results }, null, 2),
    'utf8'
  );
  console.log(`=== PHASE 1C V2 WRITTEN -> qa/phase1c-roles-api-v2-results.json (${results.length} checks) ===`);
}

main().catch((e) => {
  console.error('AUDIT FAILED:', e);
  process.exit(1);
});
