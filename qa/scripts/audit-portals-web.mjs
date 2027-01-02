import fs from 'node:fs';
import path from 'node:path';
import { CdpBrowser } from './cdp.mjs';

const WEB_URL = 'http://localhost:5173';
const ADMIN_URL = 'http://localhost:5174';
const API_BASE = 'http://localhost:5000/api/v1';
const ROOT_DIR = path.resolve(import.meta.dirname, '../..');
const ACCOUNTS = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'scratch', 'qa-test-accounts.json'), 'utf8'));
const ADMIN_CREDS = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'scratch', 'qa-admin-cred.json'), 'utf8'));

const results = [];
function record(id, portal, area, status, details, extra = {}) {
  results.push({ id, portal, area, status, details, ...extra });
  console.log(`[${status}] ${id} [${portal}] ${area}: ${details}`);
}

async function apiOtpLogin(phone, expectedRole) {
  const s = await fetch(`${API_BASE}/auth/login/send-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone, expectedRole }),
  }).then((r) => r.json());
  const v = await fetch(`${API_BASE}/auth/login/verify-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone, otp: s.devOtp || '123456', expectedRole }),
  }).then((r) => r.json());
  return { token: v.token, user: v.user };
}

async function seedLocalStorageSession(b, baseUrl, tokenKey, userKey, token, user) {
  await b.goto(`${baseUrl}/`, 600);
  await b.evalJs(`(() => {
    localStorage.clear();
    localStorage.setItem(${JSON.stringify(tokenKey)}, ${JSON.stringify(token)});
    if (${JSON.stringify(userKey)}) localStorage.setItem(${JSON.stringify(userKey)}, JSON.stringify(${JSON.stringify(user)}));
  })()`);
}

async function sweepRoutes(b, baseUrl, routes) {
  const report = [];
  for (const route of routes) {
    b.clearLogs();
    await b.goto(`${baseUrl}${route}`, 1200);
    const info = await b.evalJs(`({
      path: location.pathname,
      textLen: (document.body.innerText || '').trim().length,
      overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      brokenImgs: Array.from(document.querySelectorAll('img')).filter(i => i.complete && i.naturalWidth === 0).length
    })`);
    const realHttpFails = b.httpFailures.filter((h) => !String(h.url || '').includes('favicon'));
    report.push({
      route,
      landed: info.path,
      textLen: info.textLen,
      overflowX: info.overflowX,
      brokenImgs: info.brokenImgs,
      consoleErrs: b.consoleErrors.length,
      httpFails: realHttpFails,
    });
  }
  return report;
}

async function main() {
  console.log('=== PHASE 1D: MULTI-PORTAL LIVE CHROME CDP AUDIT (WEB + ADMIN) ===');
  const b = new CdpBrowser(9332, path.join(ROOT_DIR, 'scratch', 'chrome-portals-audit'), {
    width: 1280,
    height: 900,
    mobile: false,
  });
  await b.launch();

  try {
    // 1. Provider Portal
    const prvAuth = await apiOtpLogin(ACCOUNTS['qa-provider-1'].phone, 'PROVIDER');
    await seedLocalStorageSession(b, WEB_URL, 'token', 'user', prvAuth.token, prvAuth.user);
    const prvRoutes = [
      '/provider/dashboard',
      '/provider/my-profile',
      '/provider/bookings',
      '/provider/earnings',
      '/provider/team',
      '/provider/notifications',
      '/provider/policies',
    ];
    const prvReport = await sweepRoutes(b, WEB_URL, prvRoutes);
    const prvBad = prvReport.filter((r) => r.consoleErrs > 0 || r.httpFails.length > 0 || r.textLen < 40 || r.overflowX);
    record(
      'PRV-WEB-01',
      'PROVIDER',
      `Provider portal routes (${prvRoutes.length} routes)`,
      prvBad.length === 0 ? 'PASS' : 'FAIL',
      prvBad.length === 0 ? 'All routes clean' : JSON.stringify(prvBad.map((x) => ({ r: x.route, len: x.textLen, ov: x.overflowX, ce: x.consoleErrs, hf: x.httpFails }))),
      { routes: prvReport }
    );

    // 2. Lab Owner Portal
    const labAuth = await apiOtpLogin(ACCOUNTS['qa-lab-1'].phone, 'LAB');
    await seedLocalStorageSession(b, WEB_URL, 'token', 'user', labAuth.token, labAuth.user);
    const labRoutes = [
      '/lab/dashboard',
      '/lab/profile',
      '/lab/tests',
      '/lab/employees',
      '/lab/bookings',
      '/lab/reports',
      '/lab/earnings',
    ];
    const labReport = await sweepRoutes(b, WEB_URL, labRoutes);
    const labBad = labReport.filter((r) => r.consoleErrs > 0 || r.httpFails.length > 0 || r.textLen < 40 || r.overflowX);
    record(
      'LAB-WEB-01',
      'LAB',
      `Lab Owner portal routes (${labRoutes.length} routes)`,
      labBad.length === 0 ? 'PASS' : 'FAIL',
      labBad.length === 0 ? 'All routes clean' : JSON.stringify(labBad.map((x) => ({ r: x.route, landed: x.landed, len: x.textLen, ov: x.overflowX, ce: x.consoleErrs, hf: x.httpFails }))),
      { routes: labReport }
    );

    // 3. Lab Employee Portal
    const empAuth = await apiOtpLogin(ACCOUNTS['qa-emp-1'].phone, 'LAB_EMPLOYEE');
    await seedLocalStorageSession(b, WEB_URL, 'token', 'user', empAuth.token, empAuth.user);
    const empRoutes = ['/employee/dashboard', '/employee/bookings', '/employee/profile'];
    const empReport = await sweepRoutes(b, WEB_URL, empRoutes);
    const empBad = empReport.filter((r) => r.consoleErrs > 0 || r.httpFails.length > 0 || r.textLen < 40 || r.overflowX);
    record(
      'EMP-WEB-01',
      'LAB_EMPLOYEE',
      `Lab Employee portal routes (${empRoutes.length} routes)`,
      empBad.length === 0 ? 'PASS' : 'FAIL',
      empBad.length === 0 ? 'All routes clean' : JSON.stringify(empBad.map((x) => ({ r: x.route, landed: x.landed, len: x.textLen, ov: x.overflowX, ce: x.consoleErrs, hf: x.httpFails }))),
      { routes: empReport }
    );

    // 4. Admin Portal (:5174)
    const admLoginRes = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: ADMIN_CREDS.email, password: ADMIN_CREDS.password }),
    }).then((r) => r.json());
    await seedLocalStorageSession(b, ADMIN_URL, 'admin_token', 'admin_user', admLoginRes.token, admLoginRes.user);
    const admRoutes = [
      '/',
      '/verifications',
      '/providers',
      '/labs',
      '/lab-employees',
      '/customers',
      '/bookings',
      '/services',
      '/pricing',
      '/reports',
      '/settlements',
      '/notifications',
      '/policies',
      '/complaints',
      '/adult-care',
    ];
    const admReport = await sweepRoutes(b, ADMIN_URL, admRoutes);
    const admBad = admReport.filter((r) => r.consoleErrs > 0 || r.httpFails.length > 0 || r.textLen < 40 || r.overflowX);
    const adultCareRoute = admReport.find((r) => r.route === '/adult-care');
    record(
      'ADM-WEB-01',
      'ADMIN',
      `Admin portal routes (${admRoutes.length} routes on :5174)`,
      admBad.length === 0 ? 'PASS' : 'FAIL',
      admBad.length === 0 ? 'All routes clean' : JSON.stringify(admBad.map((x) => ({ r: x.route, landed: x.landed, len: x.textLen, ov: x.overflowX, ce: x.consoleErrs, hf: x.httpFails }))),
      { adultCareRoute, routes: admReport }
    );
  } finally {
    await b.close();
  }

  fs.writeFileSync(
    path.join(ROOT_DIR, 'qa', 'phase1d-portals-web-results.json'),
    JSON.stringify({ generatedAt: new Date().toISOString(), results }, null, 2),
    'utf8'
  );
  console.log(`=== PHASE 1D WRITTEN -> qa/phase1d-portals-web-results.json (${results.length} checks) ===`);
}

main().catch((e) => {
  console.error('AUDIT FAILED:', e);
  process.exit(1);
});
