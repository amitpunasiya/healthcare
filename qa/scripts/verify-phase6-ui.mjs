import fs from 'node:fs';
import path from 'node:path';
import { CdpBrowser } from './cdp.mjs';

const WEB_URL = 'http://localhost:5173';
const API_BASE = 'http://localhost:5000/api/v1';
const ROOT_DIR = path.resolve(import.meta.dirname, '../..');
const ACCOUNTS = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'scratch', 'qa-test-accounts.json'), 'utf8'));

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

async function seedSession(b, token, user) {
  await b.goto(`${WEB_URL}/`, 600);
  await b.evalJs(`(() => {
    localStorage.clear();
    localStorage.setItem('token', ${JSON.stringify(token)});
    localStorage.setItem('user', ${JSON.stringify(JSON.stringify(user))});
  })()`);
}

async function main() {
  console.log('=== PHASE 6 LIVE CHROME UI VERIFICATION ===');
  const b = new CdpBrowser(9334, path.join(ROOT_DIR, 'scratch', 'chrome-phase6-ui'), { width: 1280, height: 900, mobile: false });
  await b.launch();
  try {
    // 1. Home footer link + /services/laboratory-test alias
    b.clearLogs();
    await b.goto(`${WEB_URL}/`, 1200);
    const footerHref = await b.evalJs(`Array.from(document.querySelectorAll('footer a')).map(a => a.getAttribute('href')).find(h => h && (h.includes('lab-test') || h.includes('laboratory-test')))`);
    console.log(`[${footerHref === '/services/lab-test' ? 'PASS' : 'FAIL'}] UI-FOOTER-LINK: href=${footerHref}`);

    b.clearLogs();
    await b.goto(`${WEB_URL}/services/laboratory-test`, 1200);
    const labAliasTxt = await b.evalJs(`(document.body.innerText || '').replace(/\\s+/g, ' ').slice(0, 300)`);
    const labAliasOk = /Laboratory Test|FBS|CBC/i.test(labAliasTxt) && b.httpFailures.length === 0;
    console.log(`[${labAliasOk ? 'PASS' : 'FAIL'}] UI-SLUG-ALIAS (/services/laboratory-test): httpFails=${JSON.stringify(b.httpFailures)}`);

    // 2. Provider /provider/earnings
    const prv = await apiOtpLogin(ACCOUNTS['qa-provider-1'].phone, 'PROVIDER');
    await seedSession(b, prv.token, prv.user);
    b.clearLogs();
    await b.goto(`${WEB_URL}/provider/earnings`, 1400);
    const prvOk = b.httpFailures.length === 0 && b.consoleErrors.length === 0;
    console.log(`[${prvOk ? 'PASS' : 'FAIL'}] UI-PRV-EARNINGS (/provider/earnings): ce=${b.consoleErrors.length} httpFails=${JSON.stringify(b.httpFailures)}`);

    // 3. Lab /lab/profile & /lab/tests
    const lab = await apiOtpLogin(ACCOUNTS['qa-lab-1'].phone, 'LAB');
    await seedSession(b, lab.token, lab.user);
    b.clearLogs();
    await b.goto(`${WEB_URL}/lab/profile`, 1400);
    const labProfFails = [...b.httpFailures];
    b.clearLogs();
    await b.goto(`${WEB_URL}/lab/tests`, 1400);
    const labTestsFails = [...b.httpFailures];
    console.log(`[${labProfFails.length === 0 && labTestsFails.length === 0 ? 'PASS' : 'FAIL'}] UI-LAB-FINANCIALS (/lab/profile & /lab/tests): profFails=${JSON.stringify(labProfFails)} testsFails=${JSON.stringify(labTestsFails)}`);
  } finally {
    await b.close();
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
