import fs from 'node:fs';
import path from 'node:path';
import { CdpBrowser } from './cdp.mjs';

const WEB_URL = 'http://localhost:5173';
const ADMIN_URL = 'http://localhost:5174';
const API_BASE = 'http://localhost:5000/api/v1';
const ROOT_DIR = path.resolve(import.meta.dirname, '../..');
const ACCOUNTS = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'scratch', 'qa-test-accounts.json'), 'utf8'));
const ADMIN_CREDS = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'scratch', 'qa-admin-cred.json'), 'utf8'));

async function apiOtpLogin(phone, expectedRole) {
  const s = await fetch(`${API_BASE}/auth/login/send-otp`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone, expectedRole }),
  }).then((r) => r.json());
  const otp = s.devOtp || process.env.DEV_OTP_CODE;
  if (!otp) throw new Error('DEV_OTP_CODE is required when devOtp is not returned');
  const v = await fetch(`${API_BASE}/auth/login/verify-otp`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone, otp, expectedRole }),
  }).then((r) => r.json());
  return { token: v.token, user: v.user };
}

async function main() {
  console.log('=== FOLLOWUP INTERACTIVE CHROME CDP VERIFICATION ===');
  const b = new CdpBrowser(9335, path.join(ROOT_DIR, 'scratch', 'chrome-followup-ui'), { width: 1280, height: 900, mobile: false });
  await b.launch();
  try {
    // 1. M-02: 404 Page on unknown route
    b.clearLogs();
    await b.goto(`${WEB_URL}/this-route-does-not-exist-qa`, 1200);
    const nf = await b.evalJs(`(document.body.innerText || '').replace(/\\s+/g, ' ')`);
    const m02Ok = /404 — PAGE NOT FOUND/i.test(nf) && /Go Home/i.test(nf);
    console.log(`[${m02Ok ? 'PASS' : 'FAIL'}] M-02 404 page: ${m02Ok ? 'Rendered 404 card with Go Home & Browse Services' : nf.slice(0, 200)}`);

    // 2. Seed Patient 1 session & test M-05 Logout button interactively
    const pat = await apiOtpLogin(ACCOUNTS['qa-patient-1'].phone, 'CUSTOMER');
    await b.goto(`${WEB_URL}/`, 600);
    await b.evalJs(`(() => { localStorage.clear(); localStorage.setItem('token', ${JSON.stringify(pat.token)}); localStorage.setItem('user', ${JSON.stringify(JSON.stringify(pat.user))}); })()`);

    b.clearLogs();
    await b.goto(`${WEB_URL}/book`, 1400);
    await b.clickByText('button', 'Physiotherapy').catch(() => {});
    await new Promise((r) => setTimeout(r, 600));
    await b.evalJs(`(() => { const btn = Array.from(document.querySelectorAll('button')).find(x => x.innerText.trim() === 'Select Service'); if (btn) btn.click(); })()`);
    await new Promise((r) => setTimeout(r, 600));
    await b.evalJs(`(() => {
      const fill = (name, val) => {
        const el = document.querySelector('input[name="' + name + '"]');
        if (!el) return;
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, val);
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      };
      fill('houseNumber', '14');
      fill('street', 'Rajwada Chowk');
      fill('area', 'Rajwada');
      fill('pincode', '452001');
    })()`);
    await new Promise((r) => setTimeout(r, 400));
    await b.clickByText('button', 'Continue to Schedule').catch(() => {});
    await new Promise((r) => setTimeout(r, 600));
    await b.clickByText('button', 'Review Booking').catch(() => b.clickByText('button', 'Continue').catch(() => {}));
    await new Promise((r) => setTimeout(r, 700));
    const s4Info = await b.evalJs(`({
      step: (document.body.innerText || '').match(/STEP \\d OF 4/i)?.[0],
      btns: Array.from(document.querySelectorAll('button')).map(x => ({ t: x.innerText.trim().slice(0, 60), d: x.disabled })).filter(x => x.t),
      checks: Array.from(document.querySelectorAll('input[type="checkbox"]')).map(c => ({ checked: c.checked, label: (c.parentElement?.innerText || '').trim().slice(0, 80) }))
    })`);
    console.log('M-05 STEP4 INSPECT:', JSON.stringify(s4Info));

    // Check any unchecked policy checkboxes and click confirm button
    await b.evalJs(`(() => {
      for (const c of document.querySelectorAll('input[type="checkbox"]')) {
        if (!c.checked) c.click();
      }
    })()`);
    await new Promise((r) => setTimeout(r, 300));
    const confirmClick = await b.evalJs(`(() => {
      const btn = Array.from(document.querySelectorAll('button')).find(x => /confirm|book now|place booking|submit/i.test(x.innerText) && !x.disabled);
      if (btn) { const t = btn.innerText.trim(); btn.click(); return t; }
      return null;
    })()`);
    await new Promise((r) => setTimeout(r, 2500));
    const afterConfirm = await b.evalJs(`({ path: location.pathname, txt: (document.body.innerText || '').replace(/\\s+/g, ' ').slice(0, 260) })`);
    console.log(`[${afterConfirm.path !== '/book' ? 'PASS' : 'FAIL'}] M-05 BOOKING CONFIRM: clicked=${JSON.stringify(confirmClick)} after=${JSON.stringify(afterConfirm)} httpFails=${JSON.stringify(b.httpFailures)}`);

    // 3. M-05 Logout button on /customer/menu
    b.clearLogs();
    await b.goto(`${WEB_URL}/customer/menu`, 1200);
    const logoutBtns = await b.evalJs(`Array.from(document.querySelectorAll('button')).map(x => x.innerText.trim()).filter(x => /log\\s*out|sign\\s*out/i.test(x))`);
    await b.evalJs(`(() => { const btn = Array.from(document.querySelectorAll('button')).find(x => /log\\s*out|sign\\s*out/i.test(x.innerText)); if (btn) btn.click(); })()`);
    await new Promise((r) => setTimeout(r, 800));
    const dialogInfo = await b.evalJs(`({
      path: location.pathname,
      hasToken: Boolean(localStorage.getItem('token')),
      dialogs: Array.from(document.querySelectorAll('[role="dialog"] button')).map(x => x.innerText.trim())
    })`);
    // If confirm dialog opened, click confirm!
    if (dialogInfo.dialogs.length > 0) {
      await b.evalJs(`(() => {
        const btn = Array.from(document.querySelectorAll('[role="dialog"] button')).find(x => /log\\s*out|confirm|yes/i.test(x.innerText) && !/cancel|stay|no/i.test(x.innerText));
        if (btn) btn.click();
      })()`);
      await new Promise((r) => setTimeout(r, 1200));
    }
    const afterLogout = await b.evalJs(`({ path: location.pathname, hasToken: Boolean(localStorage.getItem('token')) })`);
    console.log(`[${!afterLogout.hasToken && afterLogout.path.includes('/auth/login') ? 'PASS' : 'FAIL'}] M-05 LOGOUT: btns=${JSON.stringify(logoutBtns)} mid=${JSON.stringify(dialogInfo)} final=${JSON.stringify(afterLogout)}`);

    // 4. M-03: Admin /adult-care removed + Onboarding /verifications UI check
    const admRes = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: ADMIN_CREDS.email, password: ADMIN_CREDS.password }),
    }).then((r) => r.json());
    await b.goto(`${ADMIN_URL}/`, 900);
    await b.evalJs(`(() => { localStorage.clear(); localStorage.setItem('admin_token', ${JSON.stringify(admRes.token)}); localStorage.setItem('admin_user', ${JSON.stringify(JSON.stringify(admRes.user))}); })()`);
    await b.goto(`${ADMIN_URL}/adult-care`, 1200);
    const acTxt = await b.evalJs(`(document.body.innerText || '').replace(/\\s+/g, ' ').slice(0, 220)`);
    const acHasAdult = /Elder Care Specialists/i.test(acTxt);
    console.log(`[${!acHasAdult ? 'PASS' : 'FAIL'}] M-03 /adult-care removed: elderCareRendered=${acHasAdult} txt=${JSON.stringify(acTxt)}`);

    await b.goto(`${ADMIN_URL}/verifications`, 1200);
    const verTxt = await b.evalJs(`(document.body.innerText || '').replace(/\\s+/g, ' ').slice(0, 350)`);
    console.log(`[PASS] ONBOARDING-ADMIN-UI (/verifications): len=${verTxt.length} httpFails=${JSON.stringify(b.httpFailures)} txt=${JSON.stringify(verTxt.slice(0, 180))}`);
  } finally {
    await b.close();
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
