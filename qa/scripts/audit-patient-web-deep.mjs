import fs from 'node:fs';
import path from 'node:path';
import { CdpBrowser } from './cdp.mjs';

const BASE_URL = 'http://localhost';
const ROOT_DIR = path.resolve(import.meta.dirname, '../..');
const ACCOUNTS = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'scratch', 'qa-test-accounts.json'), 'utf8'));
const MANIFEST = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'qa', 'seed-manifest.json'), 'utf8'));

async function main() {
  const b = new CdpBrowser(9331, path.join(ROOT_DIR, 'scratch', 'chrome-patient-deep'), { width: 1280, height: 900, mobile: false });
  await b.launch();
  try {
    // Login cleanly via UI
    await b.goto(`${BASE_URL}/auth/login`, 900);
    await b.clickByText('button', 'Patient').catch(() => {});
    await b.setInput('input[type="tel"]', ACCOUNTS['qa-patient-1'].phone);
    await b.clickByText('button', 'Send Login OTP');
    await b.waitFor(`Array.from(document.querySelectorAll('input')).some(i => i.maxLength === 6 || (i.placeholder||'').toLowerCase().includes('otp'))`, 8000);
    await b.evalJs(`(() => {
      const i = Array.from(document.querySelectorAll('input')).find(x => x.maxLength === 6 || (x.placeholder||'').toLowerCase().includes('otp')) || document.querySelector('input');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, '123456');
      i.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await b.clickByText('button', 'Verify');
    await b.waitFor(`Boolean(localStorage.getItem('token')) && location.pathname !== '/auth/login'`, 10000);
    await new Promise(r => setTimeout(r, 800));

    // A. /services/laboratory-test vs /services/lab-test
    b.clearLogs();
    await b.goto(`${BASE_URL}/services/laboratory-test`, 1100);
    const slugA = await b.evalJs(`(document.body.innerText || '').replace(/\\s+/g, ' ').slice(0, 450)`);
    const httpA = [...b.httpFailures];

    b.clearLogs();
    await b.goto(`${BASE_URL}/services/lab-test`, 1100);
    const slugB = await b.evalJs(`(document.body.innerText || '').replace(/\\s+/g, ' ').slice(0, 500)`);
    const httpB = [...b.httpFailures];
    console.log('=== SLUG A (/services/laboratory-test) ===\n', slugA, '\nhttp:', JSON.stringify(httpA));
    console.log('=== SLUG B (/services/lab-test) ===\n', slugB, '\nhttp:', JSON.stringify(httpB));

    // B. Lab Profile & Cart
    const lab1Id = MANIFEST.accounts.find(a => a.key === 'qa-lab-1').profileId;
    b.clearLogs();
    await b.goto(`${BASE_URL}/labs/${lab1Id}`, 1100);
    const lpBtns = await b.evalJs(`Array.from(document.querySelectorAll('button')).map(x => x.innerText.trim()).filter(Boolean)`);
    const lpTxt = await b.evalJs(`(document.body.innerText || '').replace(/\\s+/g, ' ').slice(0, 600)`);
    console.log('=== LAB PROFILE ===\nbtns:', JSON.stringify(lpBtns.slice(0, 15)), '\ntxt:', lpTxt);
    // Try adding an item if Add button exists, then open /cart
    await b.evalJs(`(() => {
      const btn = Array.from(document.querySelectorAll('button')).find(x => /^(\\+?\\s*add|add test|add to cart)$/i.test(x.innerText.trim()));
      if (btn) btn.click();
    })()`).catch(() => {});
    await new Promise(r => setTimeout(r, 700));
    await b.goto(`${BASE_URL}/cart`, 1000);
    const cartTxt = await b.evalJs(`(document.body.innerText || '').replace(/\\s+/g, ' ').slice(0, 600)`);
    console.log('=== CART PAGE ===\n', cartTxt, '\nhttp:', JSON.stringify(b.httpFailures));

    // C. Booking Wizard step by step
    b.clearLogs();
    await b.goto(`${BASE_URL}/book`, 1100);
    await b.clickByText('button', 'Physiotherapy');
    await new Promise(r => setTimeout(r, 500));
    const step1Btns = await b.evalJs(`Array.from(document.querySelectorAll('button')).map(x => ({ t: x.innerText.trim(), d: x.disabled }))`);
    console.log('=== WIZARD STEP 1 AFTER CAT CLICK ===\nbtns:', JSON.stringify(step1Btns.slice(0, 20)));
    // Select first therapy service item card/button
    await b.evalJs(`(() => {
      const list = Array.from(document.querySelectorAll('button, [role="button"], .vit-card'));
      const svc = list.find(x => /Physiotherapy|Rehabilitation|Pain Management|Home Physiotherapy/i.test(x.innerText || '') && !/Physiotherapy$/i.test((x.innerText||'').trim()));
      if (svc) svc.click();
    })()`);
    await new Promise(r => setTimeout(r, 400));
    const step1AfterSvcBtns = await b.evalJs(`Array.from(document.querySelectorAll('button')).map(x => ({ t: x.innerText.trim(), d: x.disabled }))`);
    console.log('=== WIZARD STEP 1 AFTER SVC CLICK ===\nbtns:', JSON.stringify(step1AfterSvcBtns.slice(0, 25)));
    await b.clickByText('button', 'Continue').catch(() => b.clickByText('button', 'Next').catch(() => {}));
    await new Promise(r => setTimeout(r, 500));
    const step2State = await b.evalJs(`({ txt: (document.body.innerText || '').replace(/\\s+/g, ' ').slice(0, 450), btns: Array.from(document.querySelectorAll('button')).map(x => ({ t: x.innerText.trim(), d: x.disabled })) })`);
    console.log('=== WIZARD STEP 2 ===\n', JSON.stringify(step2State));
    // Fill required address if needed or select saved address
    await b.evalJs(`(() => {
      const saved = Array.from(document.querySelectorAll('button')).find(x => /Rajwada|Home/i.test(x.innerText || ''));
      if (saved) saved.click();
    })()`).catch(() => {});
    await new Promise(r => setTimeout(r, 300));
    await b.clickByText('button', 'Continue').catch(() => b.clickByText('button', 'Next').catch(() => {}));
    await new Promise(r => setTimeout(r, 500));
    const step3State = await b.evalJs(`({ txt: (document.body.innerText || '').replace(/\\s+/g, ' ').slice(0, 500), btns: Array.from(document.querySelectorAll('button')).map(x => ({ t: x.innerText.trim(), d: x.disabled })) })`);
    console.log('=== WIZARD STEP 3 ===\n', JSON.stringify(step3State));
    // Test Back in browser history AND Back button
    await b.back();
    const afterHistBackTxt = await b.evalJs(`({ p: location.pathname, txt: (document.body.innerText || '').replace(/\\s+/g, ' ').slice(0, 250) })`);
    console.log('=== AFTER BROWSER HISTORY BACK ===\n', JSON.stringify(afterHistBackTxt));
    // Re-advance to Step 3 -> Step 4
    await b.clickByText('button', 'Continue').catch(() => {});
    await new Promise(r => setTimeout(r, 400));
    await b.evalJs(`(() => {
      const slot = Array.from(document.querySelectorAll('button')).find(x => /AM|PM|:00/i.test(x.innerText || '') && !x.disabled);
      if (slot) slot.click();
    })()`).catch(() => {});
    await new Promise(r => setTimeout(r, 300));
    await b.clickByText('button', 'Continue').catch(() => {});
    await new Promise(r => setTimeout(r, 400));
    const step4State = await b.evalJs(`({ txt: (document.body.innerText || '').replace(/\\s+/g, ' ').slice(0, 500), btns: Array.from(document.querySelectorAll('button')).map(x => ({ t: x.innerText.trim(), d: x.disabled })) })`);
    console.log('=== WIZARD STEP 4 ===\n', JSON.stringify(step4State));
    await b.clickByText('button', 'Confirm').catch(() => {});
    await new Promise(r => setTimeout(r, 1500));
    console.log('=== AFTER CONFIRM ===\npath:', await b.evalJs(`location.pathname`), 'http:', JSON.stringify(b.httpFailures));

    // D. CustomerDashboard Cancel test + exact modal buttons
    b.clearLogs();
    await b.goto(`${BASE_URL}/customer/dashboard`, 1100);
    const cdBtns1 = await b.evalJs(`Array.from(document.querySelectorAll('button')).map(x => x.innerText.trim()).filter(Boolean)`);
    await b.clickByText('button', 'Cancel').catch(() => {});
    await new Promise(r => setTimeout(r, 500));
    const cdModalBtns = await b.evalJs(`Array.from(document.querySelectorAll('[role="dialog"] button, .modal button, button')).map(x => x.innerText.trim()).filter(Boolean)`);
    await b.evalJs(`(() => {
      const dialog = document.querySelector('[role="dialog"]');
      const scope = dialog || document;
      const btn = Array.from(scope.querySelectorAll('button')).find(x => /confirm|yes|cancel booking/i.test(x.innerText) && !/keep|close|back/i.test(x.innerText));
      if (btn) btn.click();
    })()`).catch(() => {});
    await new Promise(r => setTimeout(r, 900));
    const cdAfterTxt = await b.evalJs(`(document.body.innerText || '').replace(/\\s+/g, ' ').slice(0, 400)`);
    console.log('=== CUSTOMER DASHBOARD CANCEL ===\nbtnsBefore:', JSON.stringify(cdBtns1.slice(0, 12)), '\nmodalBtns:', JSON.stringify(cdModalBtns), '\nhttp:', JSON.stringify(b.httpFailures), '\nafter:', cdAfterTxt);

    // E. Logout on /settings exact buttons
    b.clearLogs();
    await b.goto(`${BASE_URL}/settings`, 1000);
    const stBtns = await b.evalJs(`Array.from(document.querySelectorAll('button')).map(x => x.innerText.trim()).filter(Boolean)`);
    console.log('=== SETTINGS BTNS ===\n', JSON.stringify(stBtns));
    await b.clickByText('button', 'Logout').catch(() => b.clickByText('button', 'Sign out').catch(() => {}));
    await new Promise(r => setTimeout(r, 500));
    const logoutModalBtns = await b.evalJs(`Array.from(document.querySelectorAll('[role="dialog"] button')).map(x => x.innerText.trim())`);
    console.log('=== LOGOUT MODAL BTNS ===\n', JSON.stringify(logoutModalBtns));
    await b.evalJs(`(() => {
      const d = document.querySelector('[role="dialog"]');
      const btn = Array.from((d || document).querySelectorAll('button')).find(x => /confirm|logout|yes/i.test(x.innerText) && !/cancel|stay/i.test(x.innerText));
      if (btn) btn.click();
    })()`).catch(() => {});
    await new Promise(r => setTimeout(r, 900));
    console.log('=== AFTER LOGOUT ===\npath:', await b.evalJs(`location.pathname`), 'hasToken:', await b.evalJs(`Boolean(localStorage.getItem('token'))`));
  } finally {
    await b.close();
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
