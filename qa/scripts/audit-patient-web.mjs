import fs from 'node:fs';
import path from 'node:path';
import { CdpBrowser } from './cdp.mjs';

const BASE_URL = process.env.QA_WEB_URL || 'http://localhost';
const ROOT_DIR = path.resolve(import.meta.dirname, '../..');
const ACCOUNTS = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'scratch', 'qa-test-accounts.json'), 'utf8'));
const MANIFEST = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'qa', 'seed-manifest.json'), 'utf8'));
const OUT_FILE = path.join(ROOT_DIR, 'qa', 'phase1a-patient-web-results.json');
const SHOT_DIR = path.join(ROOT_DIR, 'scratch', 'screenshots', 'phase1a');

const results = [];
function rec(id, screen, status, details, extras = {}) {
  results.push({ id, screen, status, details, ...extras });
  console.log(`[${status}] ${id} (${screen}): ${details}`);
}

async function run() {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  const browser = new CdpBrowser(9331, path.join(ROOT_DIR, 'scratch', 'chrome-patient-web'), { width: 1280, height: 900, mobile: false });
  await browser.launch();

  try {
    // 1. Home page
    browser.clearLogs();
    await browser.goto(`${BASE_URL}/`, 1200);
    const homeInfo = await browser.evalJs(`(() => {
      const txt = document.body.innerText || '';
      const imgs = Array.from(document.querySelectorAll('img')).map(i => ({ alt: i.alt, loading: i.loading, broken: i.complete && i.naturalWidth === 0 }));
      return {
        title: document.title,
        hasHero: Boolean(document.querySelector('.vit-hero-band')),
        heroHeight: Math.round(document.querySelector('.vit-hero-band')?.getBoundingClientRect().height || 0),
        has4Cats: ['Physiotherapy','Occupational Therapy','Elder Care','Laboratory Test'].every(c => txt.includes(c)),
        hasChildOrAdult: /Child Care|Adult Care/i.test(txt),
        actuallyBrokenImgs: imgs.filter(i => i.broken).length,
        overflowX: document.documentElement.scrollWidth > window.innerWidth,
      };
    })()`);
    rec(
      'PAT-WEB-01',
      'HomePage (/)',
      homeInfo.hasHero && homeInfo.heroHeight < 600 && homeInfo.has4Cats && !homeInfo.hasChildOrAdult && homeInfo.actuallyBrokenImgs === 0 && !homeInfo.overflowX && browser.consoleErrors.length === 0 ? 'PASS' : 'FAIL',
      `heroH=${homeInfo.heroHeight} 4cats=${homeInfo.has4Cats} childAdult=${homeInfo.hasChildOrAdult} brokenImgs=${homeInfo.actuallyBrokenImgs} overflowX=${homeInfo.overflowX} consoleErrs=${browser.consoleErrors.length} httpFails=${JSON.stringify(browser.httpFailures)}`,
      { consoleErrors: browser.consoleErrors, httpFailures: browser.httpFailures }
    );

    // 2. HomePage search
    await browser.setInput('input[type="search"], input[placeholder*="Search" i]', 'FBS');
    await new Promise(r => setTimeout(r, 400));
    const searchHasFbs = await browser.evalJs(`(document.body.innerText || '').includes('FBS') && (document.body.innerText || '').includes('40')`);
    rec('PAT-WEB-02', 'HomePage Search', searchHasFbs ? 'PASS' : 'FAIL', `FBS ₹40 shown=${searchHasFbs}`);

    // 3. Register validation
    browser.clearLogs();
    await browser.goto(`${BASE_URL}/auth/register`, 1000);
    await browser.setInput('input[name="fullName"]', '');
    await browser.setInput('input[name="phone"]', '12345');
    await browser.setInput('input[name="email"]', 'test@yahoo.com');
    const sendOtpDisabled = await browser.evalJs(`Boolean(Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('Send OTP'))?.disabled)`);
    await browser.clickByText('button', 'Create Patient Account').catch(() => {});
    await new Promise(r => setTimeout(r, 400));
    const regTxt = await browser.evalJs(`document.body.innerText || ''`);
    const regValidated = sendOtpDisabled || /valid|required|10-digit|gmail/i.test(regTxt);
    rec(
      'PAT-WEB-03',
      'RegisterPage (/auth/register validation)',
      regValidated && !/Child Care|Adult Care/i.test(regTxt) ? 'PASS' : 'FAIL',
      `sendOtpDisabled=${sendOtpDisabled} validationShown=${/valid|required|10-digit|gmail/i.test(regTxt)} noChildAdult=${!/Child Care|Adult Care/i.test(regTxt)}`
    );

    // 4. Login as qa-patient-1 via UI + F5 session persistence + Navbar initials
    browser.clearLogs();
    await browser.goto(`${BASE_URL}/auth/login`, 1000);
    await browser.clickByText('button', 'Patient').catch(() => {});
    await browser.setInput('input[type="tel"]', ACCOUNTS['qa-patient-1'].phone);
    await browser.clickByText('button', 'Send Login OTP');
    await browser.waitFor(`Array.from(document.querySelectorAll('input')).some(i => (i.placeholder || '').toLowerCase().includes('otp') || i.maxLength === 6 || (i.name || '').toLowerCase().includes('otp')) || (document.body.innerText || '').toLowerCase().includes('verify')`, 8000);
    await new Promise(r => setTimeout(r, 500));
    await browser.evalJs(`(() => {
      const otpInput = Array.from(document.querySelectorAll('input')).find(i =>
        (i.placeholder || '').toLowerCase().includes('otp') || i.maxLength === 6 || (i.name || '').toLowerCase().includes('otp')
      ) || document.querySelector('input[type="text"], input[type="tel"], input:not([type])');
      if (!otpInput) throw new Error('No OTP input');
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(otpInput, '123456');
      otpInput.dispatchEvent(new Event('input', { bubbles: true }));
      otpInput.dispatchEvent(new Event('change', { bubbles: true }));
    })()`);
    await browser.clickByText('button', 'Verify');
    await browser.waitFor(`Boolean(localStorage.getItem('token')) && location.pathname !== '/auth/login'`, 10000);
    await new Promise(r => setTimeout(r, 900));
    await browser.reload();
    const afterLogin = await browser.evalJs(`(() => {
      const user = JSON.parse(localStorage.getItem('user') || '{}');
      const avatarText = (document.querySelector('.vit-avatar, [class*="avatar" i], header a[href="/customer/menu"], header button')?.innerText || '').trim();
      const headerHtml = document.querySelector('header')?.innerText || '';
      return { url: location.pathname, hasToken: Boolean(localStorage.getItem('token')), role: user.role, avatarText, headerText: headerHtml.slice(0, 180) };
    })()`);
    rec(
      'PAT-WEB-04',
      'LoginPage + F5 Session + Navbar',
      afterLogin.hasToken && afterLogin.role === 'CUSTOMER' && browser.consoleErrors.length === 0 ? 'PASS' : 'FAIL',
      `url=${afterLogin.url} hasToken=${afterLogin.hasToken} role=${afterLogin.role} headerText=${JSON.stringify(afterLogin.headerText)} consoleErrs=${browser.consoleErrors.length} httpFails=${JSON.stringify(browser.httpFailures)}`
    );

    // 5. Profile, Addresses, Settings, Ratings, Reports, Notifications, Support, Policies
    const screenAudit = [];
    for (const route of ['/customer/profile', '/customer/menu', '/settings', '/customer/ratings', '/payments', '/my-reports', '/notifications', '/help-support', '/safety', '/complaints', '/refer-earn', '/customer/policies']) {
      browser.clearLogs();
      await browser.goto(`${BASE_URL}${route}`, 900);
      const st = await browser.evalJs(`({ path: location.pathname, len: (document.body.innerText || '').trim().length, text: (document.body.innerText || '').slice(0, 160), hasErrWord: /something went wrong|cannot read properties|uncaught/i.test(document.body.innerText || '') })`);
      screenAudit.push({ route, landed: st.path, textLen: st.len, hasErrWord: st.hasErrWord, consoleErrs: browser.consoleErrors.length, httpFails: browser.httpFailures });
    }
    const failedScreens = screenAudit.filter(s => s.textLen < 30 || s.hasErrWord || s.consoleErrs > 0 || s.httpFails.length > 0);
    rec(
      'PAT-WEB-05',
      'Customer Authenticated Screens Audit (12 routes)',
      failedScreens.length === 0 ? 'PASS' : 'FAIL',
      failedScreens.length === 0 ? '12/12 routes rendered cleanly with 0 console/HTTP errors' : `issues=${JSON.stringify(failedScreens)}`,
      { screenAudit }
    );

    // 6. Category Slug Mismatch (/services/laboratory-test vs /services/lab-test)
    browser.clearLogs();
    await browser.goto(`${BASE_URL}/services/laboratory-test`, 1000);
    const footerSlugRes = await browser.evalJs(`({ hasFbs: (document.body.innerText || '').includes('FBS'), txt: (document.body.innerText || '').slice(0, 180) })`);
    const footerHttp = [...browser.httpFailures];

    browser.clearLogs();
    await browser.goto(`${BASE_URL}/services/lab-test`, 1000);
    const realSlugRes = await browser.evalJs(`({ hasFbs: (document.body.innerText || '').includes('FBS'), has40: (document.body.innerText || '').includes('40') })`);
    const realHttp = [...browser.httpFailures];
    rec(
      'PAT-WEB-06',
      'ServiceDetailsPage (/services/laboratory-test vs /services/lab-test)',
      footerSlugRes.hasFbs && footerHttp.length === 0 && realSlugRes.hasFbs && realHttp.length === 0 ? 'PASS' : 'FAIL',
      `/services/laboratory-test hasFbs=${footerSlugRes.hasFbs} http=${JSON.stringify(footerHttp)}; /services/lab-test hasFbs=${realSlugRes.hasFbs} has40=${realSlugRes.has40} http=${JSON.stringify(realHttp)}`
    );

    // 7. Labs, LabProfile, Add to Cart & Cart Page
    browser.clearLogs();
    await browser.goto(`${BASE_URL}/labs`, 1100);
    const labsHasQa1 = await browser.evalJs(`(document.body.innerText || '').includes('QA PathLab Alpha')`);
    const qaLab1Id = MANIFEST.accounts.find(a => a.key === 'qa-lab-1').profileId;
    await browser.goto(`${BASE_URL}/labs/${qaLab1Id}`, 1100);
    const labProfButtons = await browser.evalJs(`Array.from(document.querySelectorAll('button')).map(b => b.innerText.trim()).filter(Boolean)`);
    let added = false;
    try {
      await browser.clickByText('button', 'Add');
      await new Promise(r => setTimeout(r, 700));
      added = true;
    } catch {}
    await browser.goto(`${BASE_URL}/cart`, 1000);
    const cartState = await browser.evalJs(`({
      txt: (document.body.innerText || '').slice(0, 600),
      hasSubtotal: /subtotal|total/i.test(document.body.innerText || ''),
      hasCouponUi: /coupon|promo/i.test(document.body.innerText || '')
    })`);
    rec(
      'PAT-WEB-07',
      'Labs, LabProfilePage & CartPage (/labs, /labs/:id, /cart)',
      labsHasQa1 && added && cartState.hasSubtotal && browser.httpFailures.length === 0 ? 'PASS' : 'FAIL',
      `labsHasQa1=${labsHasQa1} btnsSample=${JSON.stringify(labProfButtons.slice(0, 6))} added=${added} hasSubtotal=${cartState.hasSubtotal} couponUi=${cartState.hasCouponUi} http=${JSON.stringify(browser.httpFailures)}`
    );

    // 8. 4-Step Booking Flow (/book) + History Back + Confirm
    browser.clearLogs();
    await browser.goto(`${BASE_URL}/book`, 1200);
    await browser.clickByText('button, div, a', 'Physiotherapy').catch(() => {});
    await new Promise(r => setTimeout(r, 300));
    const wizardBtns1 = await browser.evalJs(`Array.from(document.querySelectorAll('button')).map(b => ({ t: b.innerText.trim(), d: b.disabled })).slice(0, 20)`);
    let step2 = false, step3 = false, backStayed = false, step4 = false, confirmed = false, postPath = '';
    try {
      await browser.clickByText('button', 'Continue');
      await new Promise(r => setTimeout(r, 400));
      step2 = await browser.evalJs(`/Step 2|Address|Location|Pincode/i.test(document.body.innerText || '')`);
      await browser.clickByText('button', 'Continue');
      await new Promise(r => setTimeout(r, 400));
      step3 = await browser.evalJs(`/Step 3|Date|Time|Slot|Plan/i.test(document.body.innerText || '')`);
      await browser.back();
      const afterBack = await browser.evalJs(`({ p: location.pathname, t: (document.body.innerText || '').slice(0, 250) })`);
      backStayed = afterBack.p.startsWith('/book') && /Step 2|Address|Location|Pincode/i.test(afterBack.t);
      await browser.clickByText('button', 'Continue');
      await new Promise(r => setTimeout(r, 300));
      await browser.clickByText('button', 'Continue');
      await new Promise(r => setTimeout(r, 400));
      step4 = await browser.evalJs(`/Step 4|Summary|Confirm/i.test(document.body.innerText || '')`);
      await browser.clickByText('button', 'Confirm');
      await new Promise(r => setTimeout(r, 1500));
      postPath = await browser.evalJs(`location.pathname`);
      confirmed = postPath.includes('booking-success') || postPath.includes('booking-live') || postPath.includes('/bookings/');
    } catch (e) {
      await browser.screenshot(path.join(SHOT_DIR, 'booking-wizard-debug.png'));
    }
    rec(
      'PAT-WEB-08',
      'BookingWizardPage (/book 4-Step, History Back, Confirm)',
      step2 && step3 && backStayed && step4 && confirmed && browser.httpFailures.length === 0 ? 'PASS' : 'FAIL',
      `step2=${step2} step3=${step3} histBack=${backStayed} step4=${step4} confirmed=${confirmed}(${postPath}) http=${JSON.stringify(browser.httpFailures)} btns1=${JSON.stringify(wizardBtns1.slice(0, 8))}`
    );

    // 9. Bookings History / Book Again / CustomerDashboard Cancel / Review UI / 404
    browser.clearLogs();
    await browser.goto(`${BASE_URL}/my-bookings`, 1000);
    const myBookTxt = await browser.evalJs(`document.body.innerText || ''`);
    await browser.goto(`${BASE_URL}/customer/bookings/history`, 900);
    const histTxt = await browser.evalJs(`document.body.innerText || ''`);
    await browser.goto(`${BASE_URL}/customer/dashboard`, 1000);
    const dashTxtBefore = await browser.evalJs(`document.body.innerText || ''`);
    let dashCancelHttp = 'none';
    try {
      browser.clearLogs();
      await browser.clickByText('button', 'Cancel');
      await new Promise(r => setTimeout(r, 400));
      await browser.clickByText('button', 'Confirm').catch(() => browser.clickByText('button', 'Yes'));
      await new Promise(r => setTimeout(r, 900));
      dashCancelHttp = String(browser.httpFailures.find(f => f.url.includes('/bookings/'))?.status || '200');
    } catch {}
    await browser.goto(`${BASE_URL}/nonexistent-qa-route`, 700);
    const unknownTxt = await browser.evalJs(`(document.querySelector('main')?.innerText || '').trim()`);
    rec(
      'PAT-WEB-09',
      'MyBookings, History/BookAgain, CustomerDash Cancel, Reviews UI & 404',
      /book again/i.test(histTxt) && dashCancelHttp === '200' && /not found|404/i.test(unknownTxt) && /write a review|rate/i.test(histTxt) ? 'PASS' : 'FAIL',
      `myBookHasRows=${/CP-\d+/.test(myBookTxt)} bookAgain=${/book again/i.test(histTxt)} reviewUiInHistory=${/write a review|rate session/i.test(histTxt)} dashHasCancel=${/Cancel/i.test(dashTxtBefore)} dashCancelHttp=${dashCancelHttp} 404TextLen=${unknownTxt.length}`
    );

    // 10. Logout + Redirect Guard
    browser.clearLogs();
    await browser.goto(`${BASE_URL}/settings`, 900);
    await browser.clickByText('button', 'Logout').catch(() => {});
    await new Promise(r => setTimeout(r, 300));
    await browser.clickByText('button', 'Confirm').catch(() => browser.clickByText('button', 'Logout').catch(() => {}));
    await new Promise(r => setTimeout(r, 900));
    await browser.goto(`${BASE_URL}/my-bookings`, 900);
    const redirState = await browser.evalJs(`({ path: location.pathname, hasToken: Boolean(localStorage.getItem('token')) })`);
    rec(
      'PAT-WEB-10',
      'Logout & ProtectedRoute Redirect Guard',
      !redirState.hasToken && redirState.path.includes('/auth/login') ? 'PASS' : 'FAIL',
      `hasToken=${redirState.hasToken} path=${redirState.path}`
    );

    // 11. Mobile 390px Responsive Overflow
    await browser.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await browser.goto(`${BASE_URL}/`, 900);
    const mHome = await browser.evalJs(`document.documentElement.scrollWidth > window.innerWidth`);
    await browser.goto(`${BASE_URL}/book`, 900);
    const mBook = await browser.evalJs(`document.documentElement.scrollWidth > window.innerWidth`);
    rec('PAT-WEB-11', 'Mobile 390px Responsive Overflow', !mHome && !mBook ? 'PASS' : 'FAIL', `homeOverflow=${mHome} bookOverflow=${mBook}`);

    fs.writeFileSync(OUT_FILE, JSON.stringify({ generatedAt: new Date().toISOString(), results }, null, 2), 'utf8');
    console.log(`=== PHASE 1A WEB RESULTS WRITTEN -> qa/phase1a-patient-web-results.json (${results.length} checks) ===`);
  } finally {
    await browser.close();
  }
}

run().catch((e) => {
  console.error('WEB AUDIT FAILED:', e);
  process.exit(1);
});
