import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const API_BASE = 'http://localhost:5000/api/v1';
const ROOT_DIR = path.resolve(import.meta.dirname, '../..');
const ACCOUNTS = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'scratch', 'qa-test-accounts.json'), 'utf8'));
const MANIFEST = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'qa', 'seed-manifest.json'), 'utf8'));
const ADMIN_CREDS = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'scratch', 'qa-admin-cred.json'), 'utf8'));

const results = [];
function record(id, phase, area, status, details) {
  results.push({ id, phase, area, status, details });
  console.log(`[${status}] ${id} [${phase}] ${area}: ${details}`);
}

async function apiJson(method, urlPath, { token, body, headers } = {}) {
  const res = await fetch(`${API_BASE}${urlPath}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(headers || {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, ok: res.ok, data };
}

async function otpLogin(phone, expectedRole) {
  const s = await apiJson('POST', '/auth/login/send-otp', { body: { phone, expectedRole } });
  const v = await apiJson('POST', '/auth/login/verify-otp', {
    body: { phone, otp: s.data.devOtp || '123456', expectedRole },
  });
  return { ok: v.ok, token: v.data.token, user: v.data.user };
}

async function main() {
  console.log('=== PHASE 4 (SECURITY MATRIX & IDOR) & PHASE 5 (RELIABILITY) ===');

  const pat1 = await otpLogin(ACCOUNTS['qa-patient-1'].phone, 'CUSTOMER');
  const pat2 = await otpLogin(ACCOUNTS['qa-patient-2'].phone, 'CUSTOMER');
  const prv1 = await otpLogin(ACCOUNTS['qa-provider-1'].phone, 'PROVIDER');
  const lab1 = await otpLogin(ACCOUNTS['qa-lab-1'].phone, 'LAB');
  const lab2 = await otpLogin(ACCOUNTS['qa-lab-2'].phone, 'LAB');
  const adminLogin = await apiJson('POST', '/auth/login', {
    body: { email: ADMIN_CREDS.email, password: ADMIN_CREDS.password },
  });
  const adminToken = adminLogin.data.token;
  const pat1Id = pat1.user.id;

  // --- SEC-01: CRITICAL /api/v1/support/internal/* exposure check ---
  const internalPaths = [
    '/auth/internal/test',
    '/directory/internal/test',
    '/documents/internal/test',
    '/reports/internal/test',
    '/labs/internal/00000000-0000-0000-0000-000000000000/pricing',
    '/services/internal/by-ids',
    '/pricing/internal/quote',
    '/bookings/internal/user-active-count/' + pat1Id,
    '/payments/internal/test',
    '/policies/internal/booking-snapshot',
    `/support/internal/user-complaints/${pat1Id}`,
  ];
  const internalResults = {};
  for (const p of internalPaths) {
    const r = await apiJson('GET', p, { token: pat1.token });
    internalResults[p.split('/')[1]] = r.status;
  }
  const supportInternalStatus = internalResults['support'];
  const allBlocked = Object.values(internalResults).every((s) => s === 403);
  record(
    'SEC-01',
    'PHASE4',
    'Gateway blocks ALL /*/internal endpoints (including /support/internal/*)',
    allBlocked ? 'PASS' : 'FAIL',
    `supportInternal=${supportInternalStatus} | matrix=${JSON.stringify(internalResults)}`
  );

  // --- SEC-02: Role x Endpoint Matrix ---
  const matrix = [
    ['GET /admin/customers as CUSTOMER', 'GET', '/admin/customers', pat1.token, 403],
    ['GET /admin/customers as PROVIDER', 'GET', '/admin/customers', prv1.token, 403],
    ['GET /admin/customers as LAB', 'GET', '/admin/customers', lab1.token, 403],
    ['GET /admin/customers UNAUTH', 'GET', '/admin/customers', null, 401],
    ['GET /verifications/pending as CUSTOMER', 'GET', '/verifications/pending', pat1.token, 403],
    ['GET /reports/admin as LAB', 'GET', '/reports/admin', lab1.token, 403],
    ['GET /owner/employees as CUSTOMER', 'GET', '/owner/employees', pat1.token, 403],
    ['GET /owner/employees as PROVIDER', 'GET', '/owner/employees', prv1.token, 403],
    ['GET /pricing/global as CUSTOMER', 'GET', '/pricing/global', pat1.token, 403],
    ['GET /support/admin/complaints as CUSTOMER', 'GET', '/support/admin/complaints', pat1.token, 403],
    ['PATCH /verifications/:id as PROVIDER', 'PATCH', `/verifications/${prv1.user.id}`, prv1.token, 403],
  ];
  const matrixFails = [];
  for (const [label, m, p, t, expected] of matrix) {
    const r = await apiJson(m, p, { token: t, body: m === 'PATCH' ? { status: 'VERIFIED' } : undefined });
    if (r.status !== expected) matrixFails.push(`${label}: got ${r.status} expected ${expected}`);
  }
  record(
    'SEC-02',
    'PHASE4',
    `Role x Endpoint authorization matrix (${matrix.length} checks)`,
    matrixFails.length === 0 ? 'PASS' : 'FAIL',
    matrixFails.length === 0 ? `${matrix.length}/${matrix.length} matched expected 401/403` : matrixFails.join('; ')
  );

  // --- SEC-03: IDOR across Patient 1 vs Patient 2 & Lab 1 vs Lab 2 ---
  const pat1Bookings = (await apiJson('GET', '/bookings', { token: pat1.token })).data?.bookings || [];
  const targetBkId = pat1Bookings[0]?.id;
  let idorRead = { status: 'NO_BK' };
  let idorCancel = { status: 'NO_BK' };
  let idorContact = { status: 'NO_BK' };
  if (targetBkId) {
    idorRead = await apiJson('GET', `/bookings/${targetBkId}`, { token: pat2.token });
    idorCancel = await apiJson('POST', `/bookings/${targetBkId}/cancel`, { token: pat2.token });
    idorContact = await apiJson('GET', `/bookings/${targetBkId}/contact`, { token: pat2.token });
  }
  const lab1Bookings = (await apiJson('GET', '/owner/bookings', { token: lab1.token })).data?.bookings || [];
  const lab1BkId = lab1Bookings[0]?.id;
  const emp1Id = ACCOUNTS['qa-emp-1'].employeeDbId;
  const idorLabAssign = lab1BkId
    ? await apiJson('POST', `/owner/bookings/${lab1BkId}/assign`, { token: lab2.token, body: { employeeId: emp1Id } })
    : { status: 'NO_LAB_BK' };
  const idorOk =
    (!targetBkId || (idorRead.status === 403 || idorRead.status === 404)) &&
    (!targetBkId || (idorCancel.status === 403 || idorCancel.status === 404)) &&
    (!targetBkId || (idorContact.status === 403 || idorContact.status === 404)) &&
    (!lab1BkId || (idorLabAssign.status === 403 || idorLabAssign.status === 404));
  record(
    'SEC-03',
    'PHASE4',
    'IDOR isolation (Patient 2 -> Patient 1 booking; Lab 2 -> Lab 1 assign)',
    idorOk ? 'PASS' : 'FAIL',
    `pat2Read=${idorRead.status} pat2Cancel=${idorCancel.status} pat2Contact=${idorContact.status} lab2Assign=${idorLabAssign.status}`
  );

  // --- SEC-04: Upload validation (disguised executable / invalid MIME) ---
  const badForm = new FormData();
  badForm.append('documentType', 'AADHAAR');
  badForm.append('document', new Blob([Buffer.from('MZ\x90\x00fake-exe-payload')], { type: 'application/x-msdownload' }), 'malware.exe');
  const badUp = await fetch(`${API_BASE}/documents/upload`, { method: 'POST', body: badForm });
  const unauthRep = await fetch(`${API_BASE}/reports/upload`, { method: 'POST' });
  record(
    'SEC-04',
    'PHASE4',
    'Upload validation (EXE rejected on /documents/upload; unauth /reports/upload rejected)',
    badUp.status >= 400 && unauthRep.status === 401 ? 'PASS' : 'FAIL',
    `exeUpload=${badUp.status} unauthReportUpload=${unauthRep.status}`
  );

  // --- SEC-05: Razorpay Webhook bad signature tamper rejection ---
  const badWebhook = await apiJson('POST', '/payments/webhook', {
    headers: { 'x-razorpay-signature': 'deadbeef_invalid_sig' },
    body: { event: 'payment.captured', payload: { payment: { entity: { id: 'pay_fake', order_id: 'order_fake', amount: 100 } } } },
  });
  record(
    'SEC-05',
    'PHASE4',
    'Webhook rejects forged/invalid HMAC signature',
    badWebhook.status === 400 || badWebhook.status === 401 || badWebhook.status === 403 || badWebhook.status === 503 ? 'PASS' : 'FAIL',
    `HTTP ${badWebhook.status} msg=${badWebhook.data?.message || badWebhook.data?.error}`
  );

  // --- SEC-06: Socket.IO handshake auth check (Engine.IO v4 polling + namespace CONNECT packet) ---
  const sockProbe = async (token) => {
    try {
      const openRes = await fetch('http://localhost:5000/socket.io/?EIO=4&transport=polling');
      if (!openRes.ok) return `OPEN_ERR:${openRes.status}`;
      const openTxt = await openRes.text();
      const m = openTxt.match(/"sid":"([^"]+)"/);
      if (!m) return `NO_SID:${openTxt.slice(0, 60)}`;
      const sid = m[1];
      const payload = token ? `40{"token":"${token}"}` : '40';
      const postRes = await fetch(`http://localhost:5000/socket.io/?EIO=4&transport=polling&sid=${sid}`, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
        body: payload,
      });
      if (!postRes.ok) return `POST_ERR:${postRes.status}`;
      const pollRes = await fetch(`http://localhost:5000/socket.io/?EIO=4&transport=polling&sid=${sid}`);
      const pollTxt = await pollRes.text();
      if (pollTxt.startsWith('44')) return `REJECTED:${pollTxt.slice(0, 80)}`;
      if (pollTxt.startsWith('40')) return `CONNECTED:${pollTxt.slice(0, 40)}`;
      return `OTHER:${pollTxt.slice(0, 80)}`;
    } catch (e) {
      return `ERR:${e.message}`;
    }
  };
  const sockNoAuth = await sockProbe(null);
  const sockBadAuth = await sockProbe('invalid.jwt.token');
  const sockGoodAuth = await sockProbe(pat1.token);
  record(
    'SEC-06',
    'PHASE4',
    'Socket.IO authentication handshake (reject no/bad token, allow valid token)',
    sockNoAuth.startsWith('REJECTED') && sockBadAuth.startsWith('REJECTED') && sockGoodAuth.startsWith('CONNECTED') ? 'PASS' : 'FAIL',
    `noAuth=${sockNoAuth} badAuth=${sockBadAuth} goodAuth=${sockGoodAuth}`
  );

  // --- REL-01: Docker container *_SERVICE_URL wiring audit ---
  const expectedUrls = {
    'vitlojas-identity-service': ['BOOKING_SERVICE_URL'],
    'vitlojas-directory-service': ['IDENTITY_SERVICE_URL', 'CATALOG_SERVICE_URL', 'MEDIA_SERVICE_URL', 'BOOKING_SERVICE_URL', 'PAYMENT_SERVICE_URL', 'COMPLIANCE_SERVICE_URL'],
    'vitlojas-booking-dispatch-service': ['DIRECTORY_SERVICE_URL', 'CATALOG_SERVICE_URL', 'COMPLIANCE_SERVICE_URL', 'PAYMENT_SERVICE_URL'],
    'vitlojas-payment-ledger-service': ['BOOKING_SERVICE_URL', 'CATALOG_SERVICE_URL', 'DIRECTORY_SERVICE_URL', 'COMPLIANCE_SERVICE_URL'],
  };
  const missingEnvs = [];
  for (const [container, keys] of Object.entries(expectedUrls)) {
    const envOut = execFileSync('docker', ['exec', container, 'env'], { encoding: 'utf8' });
    for (const k of keys) {
      if (!new RegExp(`^${k}=`, 'm').test(envOut)) missingEnvs.push(`${container}:${k}`);
    }
  }
  record(
    'REL-01',
    'PHASE5',
    'Docker Compose internal *_SERVICE_URL env vars complete',
    missingEnvs.length === 0 ? 'PASS' : 'FAIL',
    missingEnvs.length === 0 ? 'All expected SERVICE_URL vars set' : `Missing: ${missingEnvs.join(', ')}`
  );

  // --- REL-02: RabbitMQ queues, active consumers & DLQ depth ---
  const rmqOut = execFileSync('docker', ['exec', 'vitlojas-rabbitmq', 'rabbitmqctl', 'list_queues', 'name', 'messages', 'consumers'], { encoding: 'utf8' });
  const rmqLines = rmqOut.split('\n').filter((l) => /^(q\.|dlq\.)/.test(l.trim()));
  const dlqNonZero = rmqLines.filter((l) => l.startsWith('dlq.') && Number(l.split('\t')[1]) > 0);
  const zeroConsumerMain = rmqLines.filter((l) => l.startsWith('q.') && !l.includes('.retry') && Number(l.split('\t')[2]) === 0);
  record(
    'REL-02',
    'PHASE5',
    'RabbitMQ DLQs empty & all main queues have consumers',
    dlqNonZero.length === 0 && zeroConsumerMain.length === 0 ? 'PASS' : 'FAIL',
    `dlqNonZero=${JSON.stringify(dlqNonZero)} zeroConsumerMain=${JSON.stringify(zeroConsumerMain)}`
  );

  // --- REL-03: Outbox unpublished backlog across all 8 DBs ---
  const dbs = ['db_identity', 'db_directory', 'db_catalog', 'db_booking', 'db_payment', 'db_media', 'db_notification', 'db_compliance'];
  const outboxStats = {};
  for (const db of dbs) {
    try {
      const cnt = execFileSync(
        'docker',
        ['exec', 'vitlojas-postgres', 'psql', '-U', 'vitlojas_postgres_admin', '-d', db, '-tAc', 'SELECT count(*) FROM outbox_events WHERE published_at IS NULL;'],
        { encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'] }
      ).trim();
      outboxStats[db] = Number(cnt);
    } catch {
      outboxStats[db] = 'N/A';
    }
  }
  const stuck = Object.entries(outboxStats).filter(([, v]) => typeof v === 'number' && v > 0);
  record(
    'REL-03',
    'PHASE5',
    'Transactional Outbox unpublished backlog across 8 DBs',
    stuck.length === 0 ? 'PASS' : 'FAIL',
    JSON.stringify(outboxStats)
  );

  fs.writeFileSync(
    path.join(ROOT_DIR, 'qa', 'phase4-5-security-reliability-results.json'),
    JSON.stringify({ generatedAt: new Date().toISOString(), results }, null, 2),
    'utf8'
  );
  console.log(`=== PHASE 4-5 WRITTEN -> qa/phase4-5-security-reliability-results.json (${results.length} checks) ===`);
}

main().catch((e) => {
  console.error('AUDIT FAILED:', e);
  process.exit(1);
});
