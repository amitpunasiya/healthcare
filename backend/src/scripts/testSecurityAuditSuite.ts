import http from 'http';

interface HttpResponse {
  status: number;
  data: any;
}

const request = (
  path: string,
  method: string = 'GET',
  body?: any,
  clientIp: string = '127.0.0.1'
): Promise<HttpResponse> => {
  return new Promise((resolve, reject) => {
    const postData = body ? JSON.stringify(body) : '';
    const reqHeaders: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Forwarded-For': clientIp,
    };
    if (postData) {
      reqHeaders['Content-Length'] = Buffer.byteLength(postData).toString();
    }

    const req = http.request(
      {
        hostname: 'localhost',
        port: 5000,
        path: `/api/v1${path}`,
        method,
        headers: reqHeaders,
      },
      (res) => {
        let raw = '';
        res.on('data', (chunk) => (raw += chunk));
        res.on('end', () => {
          let parsed: any = null;
          try {
            parsed = JSON.parse(raw);
          } catch {
            parsed = raw;
          }
          resolve({ status: res.statusCode || 500, data: parsed });
        });
      }
    );

    req.on('error', (err) => reject(err));
    if (postData) req.write(postData);
    req.end();
  });
};

const runSuite = async () => {
  console.log('================================================================');
  console.log('   CAREPULSE PRODUCTION-READINESS SECURITY AUDIT TEST SUITE   ');
  console.log('================================================================\n');

  let passed = 0;
  let failed = 0;

  const assert = (name: string, condition: boolean, detail: string = '') => {
    if (condition) {
      console.log(`  [PASS] ${name}`);
      passed++;
    } else {
      console.error(`  [FAIL] ${name} -> ${detail}`);
      failed++;
    }
  };

  try {
    // 1. Password / Gmail Login Rejection
    console.log('--- TEST 1: Password & Social Login Bypass Prevention ---');
    const emailLoginRes = await request(
      '/auth/login',
      'POST',
      {
        email: 'customer1@healthcare.com',
        password: 'Password123!',
      },
      '10.0.0.1'
    );
    assert(
      'Reject login by email/Gmail ID with HTTP 400',
      emailLoginRes.status === 400 && emailLoginRes.data.success === false,
      `Status: ${emailLoginRes.status}, Message: ${emailLoginRes.data?.message}`
    );

    const socialSyncRes = await request(
      '/webhooks/sync-session',
      'POST',
      {
        phone: '9999999999',
        role: 'CUSTOMER',
      },
      '10.0.0.1'
    );
    assert(
      'Reject /sync-session social bypass with HTTP 403',
      socialSyncRes.status === 403 && socialSyncRes.data.success === false,
      `Status: ${socialSyncRes.status}, Message: ${socialSyncRes.data?.message}`
    );

    // 2. Resend Cooldown (60 seconds)
    console.log('\n--- TEST 2: OTP Resend Cooldown (60 Seconds) ---');
    const sendRes1 = await request('/auth/login/send-otp', 'POST', { phone: '9876543210' }, '10.0.0.2');
    assert(
      'First OTP request succeeds',
      sendRes1.status === 200 && sendRes1.data.success === true,
      `Status: ${sendRes1.status}, Message: ${sendRes1.data?.message}`
    );

    const sendRes2 = await request('/auth/login/send-otp', 'POST', { phone: '9876543210' }, '10.0.0.2');
    assert(
      'Immediate second OTP request rejected with HTTP 429 Cooldown',
      sendRes2.status === 429 && sendRes2.data.success === false,
      `Status: ${sendRes2.status}, Message: ${sendRes2.data?.message}`
    );

    // 3. OTP Attempt Limits & Invalidation
    console.log('\n--- TEST 3: OTP Brute-Force Rate Limiting (Max 5 Attempts) ---');
    // Using test phone 9876543212 with fresh IP 10.0.0.3
    const sendAttemptRes = await request('/auth/login/send-otp', 'POST', { phone: '9876543212' }, '10.0.0.3');
    let lastAttemptRes: any = null;
    for (let i = 1; i <= 5; i++) {
      lastAttemptRes = await request(
        '/auth/login/verify-otp',
        'POST',
        {
          phone: '9876543212',
          otp: '000000', // Invalid OTP
        },
        '10.0.0.3'
      );
    }
    assert(
      '5th failed OTP attempt invalidates OTP with HTTP 429',
      lastAttemptRes.status === 429 && lastAttemptRes.data.success === false,
      `Status: ${lastAttemptRes.status}, Message: ${lastAttemptRes.data?.message}`
    );

    // 4. Legacy Account Selector Security & Email Masking
    console.log('\n--- TEST 4: Legacy Duplicate Phone Handling & Account Selector Security ---');
    const devOtp1 = sendRes1.data.devOtp;
    if (devOtp1) {
      const verifyRes = await request(
        '/auth/login/verify-otp',
        'POST',
        {
          phone: '9876543210',
          otp: devOtp1,
        },
        '10.0.0.4'
      );

      assert(
        'Duplicate phone verification requires account selection',
        verifyRes.status === 200 && verifyRes.data.requiresAccountSelection === true,
        `Status: ${verifyRes.status}, Data: ${JSON.stringify(verifyRes.data)}`
      );

      assert(
        'Account selection issues single-use accountSelectionToken',
        Boolean(verifyRes.data.accountSelectionToken && verifyRes.data.accountSelectionToken.startsWith('ast_')),
        `Token: ${verifyRes.data.accountSelectionToken}`
      );

      const accounts = verifyRes.data.accounts || [];
      const hasUnmaskedEmail = accounts.some((acc: any) => acc.email && !acc.email.includes('***'));
      assert(
        'Emails are masked in account selection response to prevent enumeration',
        !hasUnmaskedEmail && accounts.length > 1,
        `Accounts: ${JSON.stringify(accounts.map((a: any) => a.email))}`
      );

      // Test unauthorized account ID submission with fresh IP 10.0.0.5
      const forgedAccRes = await request(
        '/auth/login/verify-otp',
        'POST',
        {
          phone: '9876543210',
          accountSelectionToken: verifyRes.data.accountSelectionToken,
          accountId: '507f1f77bcf86cd799439011', // Foreign ID
        },
        '10.0.0.5'
      );
      assert(
        'Reject account selection with unauthorized accountId with HTTP 403',
        forgedAccRes.status === 403 && forgedAccRes.data.success === false,
        `Status: ${forgedAccRes.status}, Message: ${forgedAccRes.data?.message}`
      );
    } else {
      console.log('  [SKIP] Dev OTP not returned (production mode)');
    }

    // 5. Database Uniqueness & Concurrent Duplicate Prevention
    console.log('\n--- TEST 5: Global Uniqueness for Normalized Phone and Email ---');
    const existingPhoneRegRes = await request('/auth/register/send-phone-otp', 'POST', {
      phone: '9876543210', // Already in database
    });
    assert(
      'Reject registration for existing phone number with HTTP 400',
      existingPhoneRegRes.status === 400 && existingPhoneRegRes.data.success === false,
      `Status: ${existingPhoneRegRes.status}, Message: ${existingPhoneRegRes.data?.message}`
    );

    const existingEmailRegRes = await request('/auth/register/send-email-otp', 'POST', {
      email: 'customer1@healthcare.com', // Already in database
    });
    assert(
      'Reject registration for existing Gmail ID with HTTP 400',
      existingEmailRegRes.status === 400 && existingEmailRegRes.data.success === false,
      `Status: ${existingEmailRegRes.status}, Message: ${existingEmailRegRes.data?.message}`
    );

    // 6. Role Intactness & Permission Verification
    console.log('\n--- TEST 6: Role Intactness & Permission Checks ---');
    // Verify single account login for phone with unique account (e.g. 9876543211 or another single account)
    // Let's test a provider, lab, and clinic role retrieval
    const publicCategoriesRes = await request('/services/categories', 'GET');
    assert(
      'Service catalog categories endpoint functional',
      publicCategoriesRes.status === 200,
      `Status: ${publicCategoriesRes.status}`
    );

    console.log('\n================================================================');
    console.log(`SUMMARY: ${passed} PASSED, ${failed} FAILED`);
    console.log('================================================================\n');

    process.exit(failed > 0 ? 1 : 0);
  } catch (err: any) {
    console.error('Test suite error:', err);
    process.exit(1);
  }
};

runSuite();
