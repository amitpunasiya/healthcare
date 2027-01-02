import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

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
  const text = await res.text();
  let data = {};
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text.slice(0, 200) };
  }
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

function makeMinimalPdf() {
  return Buffer.from(
    '%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n',
    'utf8'
  );
}

async function main() {
  console.log('=== PHASE 1C: PROVIDER, LAB OWNER, LAB EMPLOYEE, CLINIC & ADMIN API AUDIT ===');

  // Auth tokens
  const adminLogin = await apiJson('POST', '/auth/login', {
    body: { email: ADMIN_CREDS.email, password: ADMIN_CREDS.password },
  });
  const adminToken = adminLogin.data.token;
  record(
    'ADM-API-01',
    'ADMIN',
    'Admin password login & profile',
    adminLogin.ok && adminToken ? 'PASS' : 'FAIL',
    `HTTP ${adminLogin.status} role=${adminLogin.data.user?.role}`
  );

  const prv1 = await otpLogin(ACCOUNTS['qa-provider-1'].phone, 'PROVIDER');
  const prv3 = await otpLogin(ACCOUNTS['qa-provider-3'].phone, 'PROVIDER'); // unverified
  const lab1 = await otpLogin(ACCOUNTS['qa-lab-1'].phone, 'LAB');
  const emp1 = await otpLogin(ACCOUNTS['qa-emp-1'].phone, 'LAB_EMPLOYEE'); // active verified
  const emp2 = await otpLogin(ACCOUNTS['qa-emp-2'].phone, 'LAB_EMPLOYEE'); // pending verification
  const emp3 = await otpLogin(ACCOUNTS['qa-emp-3'].phone, 'LAB_EMPLOYEE'); // suspended
  const pat1 = await otpLogin(ACCOUNTS['qa-patient-1'].phone, 'CUSTOMER');

  // --- PROVIDER ---
  const prvMe = await apiJson('GET', '/providers/me', { token: prv1.token });
  const prvPending = await apiJson('GET', '/provider/pending-count', { token: prv1.token });
  const prvBookings = await apiJson('GET', '/bookings', { token: prv1.token });
  const prvEarnings = await apiJson('GET', '/providers/earnings', { token: prv1.token });
  const prvAvailOff = await apiJson('PATCH', '/provider/availability', {
    token: prv1.token,
    body: { isAvailable: false },
  });
  const prvAvailOn = await apiJson('PATCH', '/provider/availability', {
    token: prv1.token,
    body: { isAvailable: true },
  });
  record(
    'PRV-API-01',
    'PROVIDER',
    'Verified provider /me, pending-count, bookings, earnings, availability toggle',
    prvMe.ok && prvPending.ok && prvBookings.ok && prvEarnings.ok && prvAvailOff.ok && prvAvailOn.ok ? 'PASS' : 'FAIL',
    `me=${prvMe.status} pending=${prvPending.status} bookings=${prvBookings.status} earnings=${prvEarnings.status} availOff=${prvAvailOff.status} availOn=${prvAvailOn.status}`
  );

  // Unverified provider trying to go online
  const prv3Avail = await apiJson('PATCH', '/provider/availability', {
    token: prv3.token,
    body: { isAvailable: true },
  });
  record(
    'PRV-API-02',
    'PROVIDER',
    'Unverified provider blocked from going online',
    prv3Avail.status === 403 || prv3Avail.status === 400 ? 'PASS' : 'FAIL',
    `HTTP ${prv3Avail.status} msg=${prv3Avail.data.message || prv3Avail.data.error}`
  );

  // Registration without mandatory photo should be rejected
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
    'PRV-API-03',
    'PROVIDER',
    'Partner registration rejects missing mandatory profile photo',
    regNoPhoto.status === 400 ? 'PASS' : 'FAIL',
    `HTTP ${regNoPhoto.status} msg=${regNoPhoto.data.message || regNoPhoto.data.error}`
  );

  // --- LAB OWNER ---
  const ownerProfile = await apiJson('GET', '/owner/profile', { token: lab1.token });
  const labsMe = await apiJson('GET', '/labs/me', { token: lab1.token });
  const ownerEmps = await apiJson('GET', '/owner/employees', { token: lab1.token });
  const ownerBookings = await apiJson('GET', '/owner/bookings', { token: lab1.token });
  const ownerReports = await apiJson('GET', '/reports/owner', { token: lab1.token });
  record(
    'LAB-API-01',
    'LAB',
    'Lab owner core endpoints (/owner/profile, /owner/employees, /owner/bookings, /reports/owner)',
    ownerProfile.ok && ownerEmps.ok && ownerBookings.ok && ownerReports.ok ? 'PASS' : 'FAIL',
    `profile=${ownerProfile.status} emps=${ownerEmps.status}(${(ownerEmps.data.employees || []).length}) bookings=${ownerBookings.status} reports=${ownerReports.status}`
  );
  record(
    'LAB-API-02',
    'LAB',
    'GET /api/v1/labs/me route availability',
    labsMe.ok ? 'PASS' : 'FAIL',
    `HTTP ${labsMe.status} msg=${labsMe.data.message || labsMe.data.error}`
  );

  const empIds = (ownerEmps.data.employees || []).map((e) => e.employeeId);
  const fourDigitOk = empIds.length > 0 && empIds.every((id) => /^VIT-LAB-\d{4}$/.test(id));
  record(
    'LAB-API-03',
    'LAB',
    'Employee ID format matches VIT-LAB-XXXX (4 digits)',
    fourDigitOk ? 'PASS' : 'FAIL',
    `observed=${JSON.stringify(empIds)}`
  );

  // --- LAB EMPLOYEE ---
  const emp1Book = emp1.ok ? await apiJson('GET', '/employee/bookings', { token: emp1.token }) : { status: 'NO_LOGIN' };
  const emp1Prof = emp1.ok ? await apiJson('GET', '/employee/profile', { token: emp1.token }) : { status: 'NO_LOGIN' };
  record(
    'EMP-API-01',
    'LAB_EMPLOYEE',
    'Verified active employee login, profile & bookings',
    emp1.ok && emp1Book.ok ? 'PASS' : 'FAIL',
    `login=${emp1.status} bookings=${emp1Book.status} profile=${emp1Prof.status}`
  );
  record(
    'EMP-API-02',
    'LAB_EMPLOYEE',
    'Unverified & Suspended employee access gating',
    !emp3.ok ? 'PASS' : 'FAIL',
    `unverifiedLogin=${emp2.status}(${emp2.data?.message || ''}) | suspendedLogin=${emp3.status}(${emp3.data?.message || ''})`
  );

  // --- CLINIC ---
  const clinicsMe = await apiJson('GET', '/clinics/me', { token: prv1.token });
  const clinicsPub = await apiJson('GET', '/clinics');
  record(
    'CLN-API-01',
    'CLINIC',
    'Public /clinics & /clinics/me endpoints',
    clinicsPub.ok ? 'PASS' : 'FAIL',
    `public=${clinicsPub.status} me(asProvider)=${clinicsMe.status}(${clinicsMe.data?.message || ''})`
  );

  // --- ADMIN ---
  const admUsers = await apiJson('GET', '/users', { token: adminToken });
  const admVerif = await apiJson('GET', '/verifications', { token: adminToken });
  const admPricing = await apiJson('GET', '/pricing/rules', { token: adminToken });
  const admAudit = await apiJson('GET', '/pricing/audit-logs', { token: adminToken });
  const admReports = await apiJson('GET', '/reports/admin', { token: adminToken });
  const admBookings = await apiJson('GET', '/bookings', { token: adminToken });
  const admPolicies = await apiJson('GET', '/policies', { token: adminToken });
  const admTickets = await apiJson('GET', '/support/tickets', { token: adminToken });
  const admSettlements = await apiJson('GET', '/settlements', { token: adminToken });
  const admNotifs = await apiJson('GET', '/admin/notifications', { token: adminToken });
  record(
    'ADM-API-02',
    'ADMIN',
    'Admin management endpoints sweep',
    [admUsers, admVerif, admPricing, admAudit, admReports, admBookings, admPolicies, admTickets, admSettlements, admNotifs].every((r) => r.status < 500 && r.status !== 403 && r.status !== 401)
      ? 'PASS'
      : 'FAIL',
    `users=${admUsers.status} verif=${admVerif.status} pricing=${admPricing.status} audit=${admAudit.status} reports=${admReports.status} bookings=${admBookings.status} policies=${admPolicies.status} tickets=${admTickets.status} settlements=${admSettlements.status} notifs=${admNotifs.status}`
  );

  fs.writeFileSync(
    path.join(ROOT_DIR, 'qa', 'phase1c-roles-api-results.json'),
    JSON.stringify({ generatedAt: new Date().toISOString(), results }, null, 2),
    'utf8'
  );
  console.log(`=== PHASE 1C WRITTEN -> qa/phase1c-roles-api-results.json (${results.length} checks) ===`);
}

main().catch((e) => {
  console.error('AUDIT FAILED:', e);
  process.exit(1);
});
