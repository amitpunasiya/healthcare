import assert from 'node:assert/strict';
import http from 'node:http';
import {
  BlackSmsTransport,
  buildBlackSmsPayload,
  normalizeIndianPhone10,
  resolveBlackSmsEndpoint,
} from '../src/services/smsService';

async function run() {
  console.log('\n=== BLACKSMS TRANSPORT CONTRACT TESTS ===\n');

  assert.equal(normalizeIndianPhone10('+91 98765-43210'), '9876543210');
  assert.equal(normalizeIndianPhone10('09876543210'), '9876543210');

  assert.equal(resolveBlackSmsEndpoint('https://blacksms.in'), 'https://blacksms.in/sms');
  assert.equal(resolveBlackSmsEndpoint('https://blacksms.in/api'), 'https://blacksms.in/sms');
  assert.equal(resolveBlackSmsEndpoint('https://blacksms.in/api', '197853'), 'https://blacksms.in/dlt-sms');
  assert.equal(resolveBlackSmsEndpoint('https://blacksms.in/sms', '197853'), 'https://blacksms.in/sms');

  const quick = buildBlackSmsPayload({
    apiKey: 'secret_key_val',
    senderId: 'VITLJS',
    baseUrl: 'https://blacksms.in',
    phone: '+919876543210',
    otp: '482910',
  });
  assert.equal(quick.endpoint, 'https://blacksms.in/sms');
  assert.deepEqual(quick.payload, {
    sender_id: 'VITLJS',
    variables_values: '482910',
    numbers: '9876543210',
  });

  const dlt = buildBlackSmsPayload({
    apiKey: 'secret_key_val',
    senderId: 'VITLJS',
    baseUrl: 'https://blacksms.in/api',
    phone: '9876543210',
    otp: '654321',
    templateId: '197853',
    route: '2',
  });
  assert.equal(dlt.endpoint, 'https://blacksms.in/dlt-sms');
  assert.deepEqual(dlt.payload, {
    sender_id: 'VITLJS',
    message_id: '197853',
    numbers: '9876543210',
    variables_values: '654321',
    route: 2,
  });

  // Mock HTTP endpoint verifying /sms, /dlt-sms, and HTTP-200 error body detection
  const received: Array<{ url: string; auth: string | undefined; body: any }> = [];
  let mode: 'ok' | 'fail200' = 'ok';

  const server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
      received.push({ url: req.url || '', auth: req.headers.authorization, body });
      res.setHeader('Content-Type', 'application/json');
      if (mode === 'fail200') {
        res.end(JSON.stringify({ success: false, status: 'error', message: 'Insufficient Balance' }));
        return;
      }
      res.end(JSON.stringify({ success: true, status: 'success', message_id: 'blk_msg_999' }));
    });
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${(server.address() as any).port}/api`;

  try {
    const quickTransport = new BlackSmsTransport({
      apiKey: 'live_secret_token_xyz',
      senderId: 'VITLJS',
      baseUrl,
      templateId: '',
      route: '',
    });
    const res1 = await quickTransport.sendOtpSms('+919876543210', '112233', 'PHONE_LOGIN');
    assert.equal(res1.delivered, true);
    assert.equal(res1.messageId, 'blk_msg_999');
    assert.equal(received[0].url, '/sms');
    assert.equal(received[0].auth, 'live_secret_token_xyz');
    assert.deepEqual(received[0].body, { sender_id: 'VITLJS', variables_values: '112233', numbers: '9876543210' });

    const dltTransport = new BlackSmsTransport({
      apiKey: 'live_secret_token_xyz',
      senderId: 'VITLJS',
      baseUrl,
      templateId: '197853',
      route: '',
    });
    const res2 = await dltTransport.sendOtpSms('9876543210', '445566', 'PHONE_REGISTRATION');
    assert.equal(res2.delivered, true);
    assert.equal(received[1].url, '/dlt-sms');
    assert.deepEqual(received[1].body, {
      sender_id: 'VITLJS',
      message_id: '197853',
      numbers: '9876543210',
      variables_values: '445566',
    });

    mode = 'fail200';
    await assert.rejects(
      () => quickTransport.sendOtpSms('9876543210', '998877', 'PHONE_LOGIN'),
      (err: any) =>
        err?.statusCode === 502 &&
        String(err?.message).includes('Insufficient Balance') &&
        !String(err?.message).includes('live_secret_token_xyz')
    );
  } finally {
    server.close();
  }

  console.log('  ✓ PASS: BlackSMS /sms & /dlt-sms payload, headers, and error guards verified\n');
}

run().catch((err) => {
  console.error('[BlackSMS Transport Test Failure]:', err);
  process.exit(1);
});
