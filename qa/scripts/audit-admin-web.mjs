import fs from 'node:fs';
import path from 'node:path';
import { CdpBrowser } from './cdp.mjs';

const ADMIN_URL = 'http://localhost:5174';
const API_BASE = 'http://localhost:5000/api/v1';
const ROOT_DIR = path.resolve(import.meta.dirname, '../..');
const ADMIN_CREDS = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'scratch', 'qa-admin-cred.json'), 'utf8'));

async function main() {
  console.log('=== PHASE 1E: ADMIN PORTAL LIVE CHROME CDP AUDIT (:5174) ===');
  const admLoginRes = await fetch(`${API_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: ADMIN_CREDS.email, password: ADMIN_CREDS.password }),
  }).then((r) => r.json());

  const b = new CdpBrowser(9333, path.join(ROOT_DIR, 'scratch', 'chrome-admin-audit'), {
    width: 1280,
    height: 900,
    mobile: false,
  });
  await b.launch();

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
  const report = [];
  try {
    await b.goto(`${ADMIN_URL}/`, 1200);
    await b.evalJs(`(() => {
      localStorage.clear();
      localStorage.setItem('admin_token', ${JSON.stringify(admLoginRes.token)});
      localStorage.setItem('admin_user', ${JSON.stringify(JSON.stringify(admLoginRes.user))});
    })()`);

    for (const route of admRoutes) {
      b.clearLogs();
      await b.goto(`${ADMIN_URL}${route}`, 1000);
      const info = await b.evalJs(`({
        path: location.pathname,
        textLen: (document.body.innerText || '').trim().length,
        overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        title: (document.body.innerText || '').trim().slice(0, 90).replace(/\\s+/g, ' ')
      })`);
      const realHttpFails = b.httpFailures.filter((h) => !String(h.url || '').includes('favicon'));
      const item = {
        route,
        landed: info.path,
        textLen: info.textLen,
        overflowX: info.overflowX,
        consoleErrs: b.consoleErrors.length,
        httpFails: realHttpFails,
        title: info.title,
      };
      report.push(item);
      const ok = item.textLen >= 30 && !item.overflowX && item.consoleErrs === 0 && item.httpFails.length === 0;
      console.log(`[${ok ? 'PASS' : 'FAIL'}] ADM-WEB ${route} -> landed=${item.landed} len=${item.textLen} ov=${item.overflowX} ce=${item.consoleErrs} hf=${JSON.stringify(item.httpFails)}`);
    }
  } finally {
    await b.close();
  }

  fs.writeFileSync(
    path.join(ROOT_DIR, 'qa', 'phase1e-admin-web-results.json'),
    JSON.stringify({ generatedAt: new Date().toISOString(), routes: report }, null, 2),
    'utf8'
  );
  console.log(`=== PHASE 1E WRITTEN -> qa/phase1e-admin-web-results.json (${report.length} routes) ===`);
}

main().catch((e) => {
  console.error('ADMIN AUDIT FAILED:', e);
  process.exit(1);
});
