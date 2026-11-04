import axios from 'axios';
import mongoose from 'mongoose';
import { env } from '../config/env';
import User from '../models/User';
import AuthOtp from '../models/AuthOtp';

const API_BASE = 'http://localhost:5000/api/v1';

async function runTests() {
  console.log('====================================================');
  console.log('🧪 RUNNING FINAL AUTHENTICATION RULES VERIFICATION');
  console.log('====================================================\n');

  await mongoose.connect(env.MONGODB_URI);

  let ipCounter = 1;
  axios.interceptors.request.use((config) => {
    config.headers['X-Forwarded-For'] = `172.20.0.${ipCounter++}`;
    return config;
  });

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, testName: string, detail?: any) {
    if (condition) {
      console.log(`✅ [PASS] ${testName}`);
      passed++;
    } else {
      console.error(`❌ [FAIL] ${testName}`, detail || '');
      failed++;
    }
  }

  try {
    // Unique test numbers and emails
    const timestamp = Date.now().toString().slice(-6);
    const testPhone = `9988${timestamp}`;
    const testGmail = `carepulse.test.${timestamp}@gmail.com`;
    const testNonGmail = `carepulse.test.${timestamp}@yahoo.com`;

    // Clean any residual test data
    await User.deleteMany({ email: new RegExp(`carepulse\\.test\\.${timestamp}`) });
    await User.deleteMany({ phone: testPhone });
    await AuthOtp.deleteMany({ identifier: testPhone });
    await AuthOtp.deleteMany({ identifier: testGmail.toLowerCase() });

    console.log(`[TEST DATA] Phone: ${testPhone}, Gmail: ${testGmail}\n`);

    // TEST 1: Registration rejected if phone is missing
    try {
      await axios.post(`${API_BASE}/auth/register/customer`, {
        fullName: 'Test Missing Phone',
        email: testGmail,
      });
      assert(false, 'Rule 1: Registration must reject missing phone');
    } catch (err: any) {
      assert(err.response?.status === 400, 'Rule 1: Registration rejects missing phone', err.response?.data);
    }

    // TEST 2: Registration rejected if email/gmail is missing
    try {
      await axios.post(`${API_BASE}/auth/register/customer`, {
        fullName: 'Test Missing Gmail',
        phone: testPhone,
      });
      assert(false, 'Rule 1: Registration must reject missing Gmail ID');
    } catch (err: any) {
      assert(err.response?.status === 400, 'Rule 1: Registration rejects missing Gmail ID', err.response?.data);
    }

    // TEST 3: Registration rejected if email is NOT a Gmail ID
    try {
      await axios.post(`${API_BASE}/auth/register/customer`, {
        fullName: 'Test Non Gmail',
        phone: testPhone,
        email: testNonGmail,
      });
      assert(false, 'Rule 1: Registration must reject non-gmail addresses');
    } catch (err: any) {
      const msg = err.response?.data?.message || (err.response?.data?.errors ? JSON.stringify(err.response?.data?.errors) : '');
      assert(err.response?.status === 400 && /gmail/i.test(msg), 'Rule 1: Non-gmail registration is rejected', msg);
    }

    // TEST 4: Registration rejected if phone and Gmail are not yet verified
    try {
      await axios.post(`${API_BASE}/auth/register/customer`, {
        fullName: 'Test Unverified Customer',
        phone: testPhone,
        email: testGmail,
      });
      assert(false, 'Rule 1 & 3: Registration must reject unverified phone & Gmail');
    } catch (err: any) {
      assert(err.response?.status === 400 && err.response?.data?.message?.includes('verified'), 'Rule 1 & 3: Registration rejects unverified phone & Gmail', err.response?.data?.message);
    }

    // TEST 5: Phone OTP generation and verification
    const phoneOtpRes = await axios.post(`${API_BASE}/auth/register/send-phone-otp`, { phone: testPhone });
    assert(phoneOtpRes.data.success && phoneOtpRes.data.devOtp, 'Rule 1 & 3: Phone OTP sent successfully', phoneOtpRes.data);
    const phoneOtp = phoneOtpRes.data.devOtp;

    const verifyPhoneRes = await axios.post(`${API_BASE}/auth/register/verify-phone-otp`, {
      phone: testPhone,
      otp: phoneOtp,
    });
    assert(verifyPhoneRes.data.success && verifyPhoneRes.data.phoneVerificationToken, 'Rule 1 & 3: Phone OTP verified successfully', verifyPhoneRes.data);
    const phoneVerificationToken = verifyPhoneRes.data.phoneVerificationToken;

    // TEST 6: Gmail OTP generation and verification
    const emailOtpRes = await axios.post(`${API_BASE}/auth/register/send-email-otp`, { email: testGmail });
    assert(emailOtpRes.data.success && emailOtpRes.data.devOtp, 'Rule 1 & 3: Gmail OTP sent successfully', emailOtpRes.data);
    const emailOtp = emailOtpRes.data.devOtp;

    const verifyEmailRes = await axios.post(`${API_BASE}/auth/register/verify-email-otp`, {
      email: testGmail,
      otp: emailOtp,
    });
    assert(verifyEmailRes.data.success && verifyEmailRes.data.emailVerificationToken, 'Rule 1 & 3: Gmail OTP verified successfully', verifyEmailRes.data);
    const emailVerificationToken = verifyEmailRes.data.emailVerificationToken;

    // TEST 7: Successful registration with dual-verified phone and Gmail
    const regRes = await axios.post(`${API_BASE}/auth/register/customer`, {
      fullName: 'CarePulse Verified User',
      phone: testPhone,
      email: testGmail,
      phoneVerificationToken,
      emailVerificationToken,
    });
    assert(regRes.data.success && regRes.data.user?.phone === testPhone && regRes.data.user?.email === testGmail.toLowerCase(), 'Rule 1 & 3: Registration completed successfully with dual verified fields', regRes.data.user);

    // TEST 8: Duplicate phone registration must be rejected across platform
    try {
      const anotherGmail = `another.test.${timestamp}@gmail.com`;
      await axios.post(`${API_BASE}/auth/register/customer`, {
        fullName: 'Another Customer',
        phone: testPhone,
        email: anotherGmail,
        phoneVerificationToken,
        emailVerificationToken,
      });
      assert(false, 'Rule 1: Duplicate mobile number registration must be rejected');
    } catch (err: any) {
      assert(err.response?.status === 400 && (err.response?.data?.message?.includes('mobile number is already registered') || err.response?.data?.message?.includes('duplicate')), 'Rule 1 & 4: Duplicate mobile number rejected across platform', err.response?.data?.message);
    }

    // TEST 9: Duplicate Gmail registration must be rejected across platform
    try {
      const anotherPhone = `9977${timestamp}`;
      await axios.post(`${API_BASE}/auth/register/customer`, {
        fullName: 'Another Customer',
        phone: anotherPhone,
        email: testGmail,
        phoneVerificationToken,
        emailVerificationToken,
      });
      assert(false, 'Rule 1: Duplicate Gmail registration must be rejected');
    } catch (err: any) {
      assert(err.response?.status === 400 && (err.response?.data?.message?.includes('Gmail ID is already registered') || err.response?.data?.message?.includes('duplicate')), 'Rule 1 & 4: Duplicate Gmail ID rejected across platform', err.response?.data?.message);
    }

    // TEST 10: Gmail ID cannot be used for login (must reject with explicit error)
    try {
      await axios.post(`${API_BASE}/auth/login`, {
        email: testGmail,
        password: 'password123',
      });
      assert(false, 'Rule 2: Gmail ID login must be rejected');
    } catch (err: any) {
      assert(err.response?.status === 400 && err.response?.data?.message?.includes('Gmail ID / Email cannot be used for login'), 'Rule 2: Gmail ID login strictly rejected', err.response?.data?.message);
    }

    // TEST 11: Password-only login is rejected
    try {
      await axios.post(`${API_BASE}/auth/login`, {
        phone: testPhone,
        password: 'password123',
      });
      assert(false, 'Rule 2: Password login must be rejected');
    } catch (err: any) {
      assert(err.response?.status === 400 && err.response?.data?.message?.includes('Password login is disabled'), 'Rule 2: Password login strictly rejected', err.response?.data?.message);
    }

    // TEST 12: Phone OTP Login - Step 1: Send OTP to registered mobile number
    const loginOtpRes = await axios.post(`${API_BASE}/auth/login/send-otp`, { phone: testPhone });
    assert(loginOtpRes.data.success && loginOtpRes.data.devOtp, 'Rule 2: Login OTP sent to registered mobile number', loginOtpRes.data);
    const loginOtp = loginOtpRes.data.devOtp;

    // TEST 13: Phone OTP Login - Step 2: Verify OTP and authenticate user
    const loginVerifyRes = await axios.post(`${API_BASE}/auth/login/verify-otp`, {
      phone: testPhone,
      otp: loginOtp,
    });
    assert(loginVerifyRes.data.success && loginVerifyRes.data.token && loginVerifyRes.data.user?.phone === testPhone, 'Rule 2: Login verified via Phone OTP and authenticated successfully', loginVerifyRes.data.user);

    // TEST 14: Existing accounts (Preserve accounts and verify legacy phone login)
    // Find an existing account in database
    const existingUser = await User.findOne({ isGuest: false, phone: { $exists: true, $ne: '' } });
    if (existingUser && existingUser.phone) {
      console.log(`\n[EXISTING USER CHECK] User ID: ${existingUser._id}, Role: ${existingUser.role}, Phone: ${existingUser.phone}, Email: ${existingUser.email}`);
      const existOtpRes = await axios.post(`${API_BASE}/auth/login/send-otp`, { phone: existingUser.phone });
      assert(existOtpRes.data.success, 'Rule 5: Existing account can request login OTP via registered phone');

      if (existOtpRes.data.devOtp) {
        const existVerifyRes = await axios.post(`${API_BASE}/auth/login/verify-otp`, {
          phone: existingUser.phone,
          otp: existOtpRes.data.devOtp,
          accountId: existingUser._id.toString(),
        });
        assert(existVerifyRes.data.success && existVerifyRes.data.user?.role === existingUser.role, 'Rule 5: Existing account logs in via Phone OTP with permissions intact', existVerifyRes.data.user?.role);
      }
    }

    // Clean up created test user
    await User.deleteMany({ email: new RegExp(`carepulse\\.test\\.${timestamp}`) });
    await User.deleteMany({ phone: testPhone });
    await AuthOtp.deleteMany({ identifier: testPhone });
    await AuthOtp.deleteMany({ identifier: testGmail.toLowerCase() });

  } catch (error: any) {
    console.error('Fatal test error:', error.message || error);
    failed++;
  } finally {
    await mongoose.disconnect();
  }

  console.log('\n====================================================');
  console.log(`📊 TEST SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log('====================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests();
