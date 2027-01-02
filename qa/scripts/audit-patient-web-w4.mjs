import fs from 'node:fs';
import path from 'node:path';
import { CdpBrowser } from './cdp.mjs';

const BASE_URL = 'http://localhost';
const ROOT_DIR = path.resolve(import.meta.dirname, '../..');
const ACCOUNTS = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'scratch', 'qa-test-accounts.json'), 'utf8'));

async function main() {
  const b = new CdpBrowser(9331, path.join(ROOT_DIR, 'scratch', 'chrome-patient-w4'), { width: 1280, height: 900, mobile: false });
  await b.launch();
  try {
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

    // Check API /cart raw state for ₹80 subtotal
    const rawCart = await b.evalJs(`(async () => {
      const t = localStorage.getItem('token');
      const r = await fetch('/api/v1/cart', { headers: { Authorization: 'Bearer ' + t } });
      return await r.json();
    })()`);
    console.log('RAW_CART_80:', JSON.stringify(rawCart.cart || rawCart));

    // Walk full BookingWizardPage Steps 1 -> 2 -> 3 -> 4 + both Back mechanisms + Confirm
    b.clearLogs();
    await b.goto(`${BASE_URL}/book`, 1000);
    await b.clickByText('button', 'Physiotherapy');
    await new Promise(r => setTimeout(r, 400));
    await b.evalJs(`(() => {
      const svc = Array.from(document.querySelectorAll('button')).find(x => x.innerText.trim() === 'Select Service');
      if (svc) svc.click();
    })()`);
    await new Promise(r => setTimeout(r, 500));
    const s2Inputs = await b.evalJs(`Array.from(document.querySelectorAll('input')).map(i => ({ name: i.name, ph: i.placeholder, val: i.value }))`);
    console.log('STEP2_INPUTS:', JSON.stringify(s2Inputs));

    // Fill address fields cleanly by placeholder/name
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
    await new Promise(r => setTimeout(r, 300));
    await b.clickByText('button', 'Continue to Schedule');
    await new Promise(r => setTimeout(r, 600));
    const s3State = await b.evalJs(`({
      step: (document.body.innerText || '').match(/STEP \\d OF 4/i)?.[0],
      txt: (document.body.innerText || '').replace(/\\s+/g, ' ').slice(0, 450),
      btns: Array.from(document.querySelectorAll('button')).map(b => ({ t: b.innerText.trim(), d: b.disabled }))
    })`);
    console.log('STEP3:', JSON.stringify(s3State));

    // Browser history Back from Step 3 -> Step 2
    await b.back();
    const afterBackFrom3 = await b.evalJs(`({ step: (document.body.innerText || '').match(/STEP \\d OF 4/i)?.[0], houseVal: Array.from(document.querySelectorAll('input')).find(i => /house|flat/i.test(i.placeholder))?.value })`);
    console.log('HIST_BACK_3_TO_2:', JSON.stringify(afterBackFrom3));

    // Forward back to Step 3 -> select slot -> Step 4
    await b.clickByText('button', 'Continue to Schedule');
    await new Promise(r => setTimeout(r, 500));
    await b.clickByText('button', 'Review').catch(() => b.clickByText('button', 'Continue'));
    await new Promise(r => setTimeout(r, 600));
    const s4State = await b.evalJs(`({
      step: (document.body.innerText || '').match(/STEP \\d OF 4/i)?.[0],
      txt: (document.body.innerText || '').replace(/\\s+/g, ' ').slice(0, 500),
      btns: Array.from(document.querySelectorAll('button')).map(b => ({ t: b.innerText.trim(), d: b.disabled }))
    })`);
    console.log('STEP4:', JSON.stringify(s4State));

    // In-screen Back from Step 4 -> Step 3
    await b.clickByText('button', 'Back');
    await new Promise(r => setTimeout(r, 400));
    const afterUiBack4to3 = await b.evalJs(`(document.body.innerText || '').match(/STEP \\d OF 4/i)?.[0]`);
    console.log('UI_BACK_4_TO_3:', afterUiBack4to3);

    // Advance back to Step 4 & Confirm Booking
    await b.clickByText('button', 'Review').catch(() => b.clickByText('button', 'Continue'));
    await new Promise(r => setTimeout(r, 500));
    await b.clickByText('button', 'Confirm Booking').catch(() => b.clickByText('button', 'Confirm'));
    await new Promise(r => setTimeout(r, 2000));
    const afterConfirm = await b.evalJs(`({ path: location.pathname, txt: (document.body.innerText || '').replace(/\\s+/g, ' ').slice(0, 350) })`);
    console.log('AFTER_CONFIRM:', JSON.stringify(afterConfirm), 'http:', JSON.stringify(b.httpFailures));

    // Test CustomerDashboard Cancel button on that new live booking
    b.clearLogs();
    await b.goto(`${BASE_URL}/customer/dashboard`, 1100);
    const cdBtns = await b.evalJs(`Array.from(document.querySelectorAll('button')).map(b => b.innerText.trim()).filter(Boolean)`);
    console.log('CUSTOMER_DASH_BTNS:', JSON.stringify(cdBtns));
    await b.clickByText('button', 'Cancel').catch(() => {});
    await new Promise(r => setTimeout(r, 400));
    const dlgBtns = await b.evalJs(`Array.from(document.querySelectorAll('[role="dialog"] button')).map(b => b.innerText.trim())`);
    console.log('CD_CANCEL_DIALOG:', JSON.stringify(dlgBtns));
    await b.evalJs(`(() => {
      const d = document.querySelector('[role="dialog"]');
      const btn = Array.from((d || document).querySelectorAll('button')).find(x => /confirm|cancel booking|yes/i.test(x.innerText) && !/keep|close/i.test(x.innerText));
      if (btn) btn.click();
    })()`).catch(() => {});
    await new Promise(r => setTimeout(r, 1000));
    console.log('CD_CANCEL_HTTP_FAILURES:', JSON.stringify(b.httpFailures), 'toastTxt:', await b.evalJs(`(document.body.innerText||'').replace(/\\s+/g,' ').slice(0, 300)`));
  } finally {
    await b.close();
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
