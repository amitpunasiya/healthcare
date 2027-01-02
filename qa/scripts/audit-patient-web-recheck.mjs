import fs from 'node:fs';
import path from 'node:path';
import { CdpBrowser } from './cdp.mjs';

const BASE_URL = 'http://localhost:5173';
const API_BASE = 'http://localhost:5000/api/v1';
const ROOT_DIR = path.resolve(import.meta.dirname, '../..');
const ACCOUNTS = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'scratch', 'qa-test-accounts.json'), 'utf8'));
const MANIFEST = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'qa', 'seed-manifest.json'), 'utf8'));

const results = [];
function record(id, screen, status, details, extra = {}) {
  results.push({ id, screen, status, details, ...extra });
  console.log(`[${status}] ${id} (${screen}): ${details}`);
}

async function loginUi(b, phone) {
  await b.goto(`${BASE_URL}/auth/login`, 1000);
  await b.clickByText('button', 'Patient').catch(() => {});
  await b.setInput('input[type="tel"]', phone);
  await b.clickByText('button', 'Send Login OTP');
  await b.waitFor(
    `Array.from(document.querySelectorAll('input')).some(i => i.maxLength === 6 || (i.placeholder||'').toLowerCase().includes('otp'))`,
    10000
  );
  await b.evalJs(`(() => {
    const i = Array.from(document.querySelectorAll('input')).find(x => x.maxLength === 6 || (x.placeholder||'').toLowerCase().includes('otp')) || document.querySelector('input');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, '123456');
    i.dispatchEvent(new Event('input', { bubbles: true }));
    i.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await b.clickByText('button', 'Verify');
  await b.waitFor(`Boolean(localStorage.getItem('token')) && location.pathname !== '/auth/login'`, 12000);
  await new Promise((r) => setTimeout(r, 900));
}

async function main() {
  console.log('=== PHASE 1B: PATIENT WEB RECHECK ON :5173 ===');
  const b = new CdpBrowser(9331, path.join(ROOT_DIR, 'scratch', 'chrome-pat-recheck'), {
    width: 1280,
    height: 900,
    mobile: false,
  });
  await b.launch();

  try {
    // 1. Home page + categories + broken images + console errors
    b.clearLogs();
    await b.goto(`${BASE_URL}/`, 1600);
    const homeInfo = await b.evalJs(`({
      txt: (document.body.innerText || ''),
      overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      brokenImgs: Array.from(document.querySelectorAll('img')).filter(i => i.complete && i.naturalWidth === 0).length
    })`);
    const has4 =
      /Physiotherapy/i.test(homeInfo.txt) &&
      /Occupational Therapy/i.test(homeInfo.txt) &&
      /Elder Care/i.test(homeInfo.txt) &&
      /Laboratory Test/i.test(homeInfo.txt);
    const footerHasLabSlug = await b.evalJs(`Array.from(document.querySelectorAll('a')).map(a => a.getAttribute('href')).filter(h => h && h.includes('service'))`);
    record(
      'PAT-WEB-01R',
      'HomePage (/)',
      has4 && !homeInfo.overflowX && homeInfo.brokenImgs === 0 && b.consoleErrors.length === 0 ? 'PASS' : 'FAIL',
      `4cats=${has4} brokenImgs=${homeInfo.brokenImgs} overflowX=${homeInfo.overflowX} consoleErrs=${b.consoleErrors.length} httpFails=${b.httpFailures.length}`,
      { serviceLinks: [...new Set(footerHasLabSlug)], consoleErrors: [...b.consoleErrors], httpFailures: [...b.httpFailures] }
    );

    // 2. Login via UI + F5 session persistence
    await loginUi(b, ACCOUNTS['qa-patient-1'].phone);
    await b.evalJs(`location.reload()`);
    await new Promise((r) => setTimeout(r, 1500));
    const afterReload = await b.evalJs(`({ path: location.pathname, hasToken: Boolean(localStorage.getItem('token')) })`);
    record(
      'PAT-WEB-04R',
      'Login + F5 reload persistence',
      afterReload.hasToken ? 'PASS' : 'FAIL',
      `path=${afterReload.path} hasToken=${afterReload.hasToken}`
    );

    // 3. ServiceDetailsPage (/services/laboratory-test vs /services/lab-test)
    b.clearLogs();
    await b.goto(`${BASE_URL}/services/laboratory-test`, 1500);
    const slugA = await b.evalJs(`(document.body.innerText || '').replace(/\\s+/g, ' ').slice(0, 400)`);
    const slugAHttp = [...b.httpFailures];

    b.clearLogs();
    await b.goto(`${BASE_URL}/services/lab-test`, 1500);
    const slugB = await b.evalJs(`(document.body.innerText || '').replace(/\\s+/g, ' ').slice(0, 450)`);
    const slugBHttp = [...b.httpFailures];
    const slugAOk = /FBS|CBC|Blood Test/i.test(slugA);
    const slugBOk = /FBS|CBC|Blood Test|40/i.test(slugB);
    record(
      'PAT-WEB-06R',
      'ServiceDetailsPage slug resolution',
      slugAOk && slugBOk ? 'PASS' : 'FAIL',
      `/laboratory-test ok=${slugAOk} http=${JSON.stringify(slugAHttp)} | /lab-test ok=${slugBOk} http=${JSON.stringify(slugBHttp)}`,
      { slugASnippet: slugA.slice(0, 220), slugBSnippet: slugB.slice(0, 220) }
    );

    // 4. LabProfilePage -> Add test -> /cart
    const lab1Id = MANIFEST.accounts.find((a) => a.key === 'qa-lab-1').profileId;
    b.clearLogs();
    await b.goto(`${BASE_URL}/labs/${lab1Id}`, 1500);
    await b.evalJs(`(() => {
      const btn = Array.from(document.querySelectorAll('button')).find(x => /add( to cart| test)?$/i.test(x.innerText.trim()) || x.innerText.trim() === '+ Add');
      if (btn) btn.click();
    })()`);
    await new Promise((r) => setTimeout(r, 900));
    const cartRaw = await b.evalJs(`(async () => {
      const t = localStorage.getItem('token');
      const r = await fetch('${API_BASE}/cart', { headers: { Authorization: 'Bearer ' + t } });
      return { status: r.status, body: await r.json() };
    })()`);
    await b.goto(`${BASE_URL}/cart`, 1300);
    const cartText = await b.evalJs(`(document.body.innerText || '').replace(/\\s+/g, ' ').slice(0, 500)`);
    const cartItemCount = cartRaw?.body?.cart?.items?.length || cartRaw?.body?.items?.length || 0;
    const hasSubtotal = /Subtotal|Total|₹/i.test(cartText);
    record(
      'PAT-WEB-07R',
      'LabProfilePage -> CartPage',
      cartItemCount > 0 && hasSubtotal ? 'PASS' : 'FAIL',
      `cartItems=${cartItemCount} hasSubtotalOrPrice=${hasSubtotal} httpFails=${b.httpFailures.length}`,
      { cartSnippet: cartText.slice(0, 260), cartStatus: cartRaw?.status }
    );

    // 5. BookingWizardPage 4-step walk + History back + UI back + Confirm
    b.clearLogs();
    await b.goto(`${BASE_URL}/book`, 1400);
    await b.clickByText('button', 'Physiotherapy').catch(() => {});
    await new Promise((r) => setTimeout(r, 700));
    const step1Btns = await b.evalJs(`Array.from(document.querySelectorAll('button')).map(x => x.innerText.trim()).filter(Boolean)`);
    await b.evalJs(`(() => {
      const btn = Array.from(document.querySelectorAll('button')).find(x => /Select Service|Select|Choose/i.test(x.innerText.trim()));
      if (btn) btn.click();
    })()`);
    await new Promise((r) => setTimeout(r, 700));
    const s2Text = await b.evalJs(`(document.body.innerText || '').replace(/\\s+/g, ' ').slice(0, 350)`);
    const s2Inputs = await b.evalJs(`Array.from(document.querySelectorAll('input')).map(i => ({ name: i.name, ph: i.placeholder, val: i.value }))`);

    // Try clicking saved address OR filling address
    await b.evalJs(`(() => {
      const fill = (pred, val) => {
        const el = Array.from(document.querySelectorAll('input')).find(pred);
        if (!el) return false;
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, val);
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
      };
      fill(i => /house|flat|building/i.test(i.placeholder + i.name), '14');
      fill(i => /street|road|lane/i.test(i.placeholder + i.name), 'Rajwada Chowk');
      fill(i => /area|locality/i.test(i.placeholder + i.name), 'Rajwada');
      fill(i => /pin/i.test(i.placeholder + i.name), '452001');
    })()`);
    await new Promise((r) => setTimeout(r, 400));
    await b.clickByText('button', 'Continue to Schedule').catch(() => b.clickByText('button', 'Continue').catch(() => {}));
    await new Promise((r) => setTimeout(r, 700));
    const s3Step = await b.evalJs(`(document.body.innerText || '').match(/STEP \\d OF 4/i)?.[0] || (document.body.innerText || '').slice(0, 120)`);
    const s3Btns = await b.evalJs(`Array.from(document.querySelectorAll('button')).map(x => ({ t: x.innerText.trim(), d: x.disabled })).filter(x => x.t)`);

    // Browser history back
    await b.back();
    await new Promise((r) => setTimeout(r, 500));
    const afterBack = await b.evalJs(`({ path: location.pathname, step: (document.body.innerText || '').match(/STEP \\d OF 4/i)?.[0] || 'NONE' })`);

    // Re-advance to Step 3 -> Step 4 if still on /book
    let s4Step = 'SKIPPED';
    let confirmedPath = 'SKIPPED';
    if (afterBack.path === '/book' && /2 OF 4/i.test(afterBack.step)) {
      await b.clickByText('button', 'Continue to Schedule').catch(() => {});
      await new Promise((r) => setTimeout(r, 600));
      await b.clickByText('button', 'Review').catch(() => b.clickByText('button', 'Continue').catch(() => {}));
      await new Promise((r) => setTimeout(r, 700));
      s4Step = await b.evalJs(`(document.body.innerText || '').match(/STEP \\d OF 4/i)?.[0] || 'NONE'`);
      await b.clickByText('button', 'Confirm Booking').catch(() => b.clickByText('button', 'Confirm').catch(() => {}));
      await new Promise((r) => setTimeout(r, 2000));
      confirmedPath = await b.evalJs(`location.pathname`);
    }
    record(
      'PAT-WEB-08R',
      'BookingWizardPage 4-step + back + confirm',
      /3 OF 4/i.test(s3Step) && /4 OF 4/i.test(s4Step) && confirmedPath !== '/book' && confirmedPath !== 'SKIPPED' ? 'PASS' : 'FAIL',
      `s3=${JSON.stringify(s3Step)} afterHistBack=${JSON.stringify(afterBack)} s4=${s4Step} confirmedPath=${confirmedPath} httpFails=${JSON.stringify(b.httpFailures)}`,
      { step1Btns: step1Btns.slice(0, 15), s2Inputs, s3Btns: s3Btns.slice(0, 20) }
    );

    // 6. CustomerDashboard Cancel button HTTP check
    b.clearLogs();
    await b.goto(`${BASE_URL}/customer/dashboard`, 1400);
    const cdBtns = await b.evalJs(`Array.from(document.querySelectorAll('button')).map(x => x.innerText.trim()).filter(Boolean)`);
    await b.clickByText('button', 'Cancel').catch(() => {});
    await new Promise((r) => setTimeout(r, 500));
    await b.evalJs(`(() => {
      const dlg = document.querySelector('[role="dialog"]') || document;
      const btn = Array.from(dlg.querySelectorAll('button')).find(x => /confirm|yes|cancel booking/i.test(x.innerText) && !/keep|close|back/i.test(x.innerText));
      if (btn) btn.click();
    })()`).catch(() => {});
    await new Promise((r) => setTimeout(r, 1200));
    record(
      'PAT-WEB-09R',
      'CustomerDashboard Cancel action',
      b.httpFailures.length === 0 ? 'PASS' : 'FAIL',
      `btns=${JSON.stringify(cdBtns.slice(0, 15))} httpFailures=${JSON.stringify(b.httpFailures)}`
    );

    // 7. Unknown route (404 page)
    b.clearLogs();
    await b.goto(`${BASE_URL}/this-route-does-not-exist-qa`, 1200);
    const nfInfo = await b.evalJs(`({ path: location.pathname, textLen: (document.body.innerText||'').trim().length, txt: (document.body.innerText||'').trim().slice(0, 200) })`);
    record(
      'PAT-WEB-09B',
      '404 Not Found Route',
      nfInfo.textLen > 20 ? 'PASS' : 'FAIL',
      `path=${nfInfo.path} textLen=${nfInfo.textLen} txt=${JSON.stringify(nfInfo.txt)}`
    );

    // 8. Logout & ProtectedRoute redirect check
    b.clearLogs();
    await b.goto(`${BASE_URL}/customer/menu`, 1200);
    const logoutClicked = await b.evalJs(`(() => {
      const btn = Array.from(document.querySelectorAll('button')).find(x => /log\\s*out|sign\\s*out/i.test(x.innerText));
      if (btn) { btn.click(); return true; }
      return false;
    })()`);
    await new Promise((r) => setTimeout(r, 1200));
    const afterLogout = await b.evalJs(`({ hasToken: Boolean(localStorage.getItem('token')), path: location.pathname })`);
    await b.goto(`${BASE_URL}/my-bookings`, 1200);
    const guardCheck = await b.evalJs(`({ hasToken: Boolean(localStorage.getItem('token')), path: location.pathname })`);
    record(
      'PAT-WEB-10R',
      'Logout + ProtectedRoute guard',
      !afterLogout.hasToken && guardCheck.path.includes('/auth/login') ? 'PASS' : 'FAIL',
      `logoutClicked=${logoutClicked} afterLogout=${JSON.stringify(afterLogout)} guardOnMyBookings=${JSON.stringify(guardCheck)}`
    );
  } finally {
    await b.close();
  }

  fs.writeFileSync(
    path.join(ROOT_DIR, 'qa', 'phase1b-patient-web-recheck.json'),
    JSON.stringify({ generatedAt: new Date().toISOString(), results }, null, 2),
    'utf8'
  );
  console.log(`=== PHASE 1B WRITTEN -> qa/phase1b-patient-web-recheck.json (${results.length} checks) ===`);
}

main().catch((e) => {
  console.error('AUDIT FAILED:', e);
  process.exit(1);
});
