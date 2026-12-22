import assert from 'node:assert/strict';
import http from 'node:http';
import { PrismaClient } from '@prisma/client';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { createMediaApp } from '../src/app';
import { mediaConfig } from '../src/config';
import { validateBufferMagicBytes } from '../src/utils/fileSecurity';

process.env.DATABASE_URL =
  process.env.DATABASE_URL || 'postgresql://svc_media:vitlojas_media_dev_pw@127.0.0.1:5432/db_media?schema=public';
process.env.S3_ENDPOINT = process.env.S3_ENDPOINT || 'http://127.0.0.1:9000';

// Minimal valid 1x1 PNG binary (header + IHDR + IDAT + IEND)
const VALID_PNG = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex'
);
const VALID_PDF = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< >>\n%%EOF\n', 'utf8');

function signTestJwt(id: string, role: string): string {
  return jwt.sign({ id, role, email: `${role.toLowerCase()}@test.vitlojas.com`, tokenVersion: 0 }, mediaConfig.jwtSecret, {
    expiresIn: '1h',
  });
}

async function run() {
  console.log('\n=== STEP 4: MEDIA DOCUMENT SERVICE TESTS (RUSTFS + DB_MEDIA + IDOR) ===\n');

  // 1. Unit: Magic Byte & Polyglot Security Checks
  const okPng = validateBufferMagicBytes(VALID_PNG, 'kyc.png');
  assert.equal(okPng.isValid, true);
  assert.equal(okPng.detectedMimeType, 'image/png');
  assert.equal(okPng.sha256?.length, 64);

  const badPolyglot = Buffer.concat([VALID_PNG, Buffer.from('<?php system($_GET["c"]); ?>', 'utf8')]);
  assert.equal(validateBufferMagicBytes(badPolyglot, 'evil.png').isValid, false);
  assert.equal(validateBufferMagicBytes(Buffer.from('<html><script>alert(1)</script></html>'), 'bad.png').isValid, false);
  assert.equal(validateBufferMagicBytes(VALID_PNG, 'shell.php').isValid, false);
  console.log('  ✓ PASS: Magic-byte signatures, extension whitelist, and PHP/XSS polyglot rejection verified');

  const prisma = new PrismaClient();
  const ctx = createMediaApp(prisma);
  const server = http.createServer(ctx.app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${(server.address() as any).port}`;

  const userA = uuidv4();
  const userB = uuidv4();
  const labUser = uuidv4();
  const adminUser = uuidv4();
  const bookingId = uuidv4();

  const tokenA = signTestJwt(userA, 'PROVIDER');
  const tokenB = signTestJwt(userB, 'PROVIDER');
  const tokenLab = signTestJwt(labUser, 'LAB');
  const tokenAdmin = signTestJwt(adminUser, 'ADMIN');

  const createdDocIds: string[] = [];
  const createdReportIds: string[] = [];
  const uploadedObjects: Array<{ bucket: string; key: string }> = [];

  try {
    // 2. Healthcheck (Postgres db_media + RustFS buckets)
    const healthRes = await fetch(`${baseUrl}/health`);
    assert.equal(healthRes.status, 200);
    const hJson: any = await healthRes.json();
    assert.equal(hJson.status, 'ok');
    assert.equal(hJson.buckets.documents, true);
    assert.equal(hJson.buckets.reports, true);
    console.log('  ✓ PASS: Media service healthcheck verifies db_media + RustFS buckets');

    // 3. Reject disguised malicious upload over HTTP multipart
    const badForm = new FormData();
    badForm.append('documentType', 'AADHAAR');
    badForm.append('document', new Blob([badPolyglot], { type: 'image/png' }), 'polyglot.png');
    const rejRes = await fetch(`${baseUrl}/api/v1/documents/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
      body: badForm,
    });
    assert.equal(rejRes.status, 400);

    // 4. Upload Private KYC Document (AADHAAR) + Public Profile Photo
    const docForm = new FormData();
    docForm.append('documentType', 'AADHAAR');
    docForm.append('document', new Blob([VALID_PNG], { type: 'image/png' }), 'aadhaar-front.png');
    const upRes = await fetch(`${baseUrl}/api/v1/documents/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
      body: docForm,
    });
    assert.equal(upRes.status, 201);
    const upJson: any = await upRes.json();
    const aadhaarDocId = upJson.document.id;
    createdDocIds.push(aadhaarDocId);

    const dbDoc = await prisma.document.findUnique({ where: { id: aadhaarDocId } });
    assert.ok(dbDoc);
    uploadedObjects.push({ bucket: dbDoc.s3Bucket, key: dbDoc.s3Key });

    // Anonymous S3 URL directly to RustFS must return 403
    const directRustfsRes = await fetch(`http://127.0.0.1:9000/${dbDoc.s3Bucket}/${dbDoc.s3Key}`);
    assert.equal(directRustfsRes.status, 403, 'Private RustFS bucket must reject direct anonymous reads');

    // Public profile-photo route must refuse AADHAAR (403)
    const leakRes = await fetch(`${baseUrl}/api/v1/documents/profile-photo/${aadhaarDocId}`);
    assert.equal(leakRes.status, 403);

    // Unauthenticated view -> 401
    const unauthView = await fetch(`${baseUrl}/api/v1/documents/view/${aadhaarDocId}`);
    assert.equal(unauthView.status, 401);

    // IDOR: User B trying to access User A's AADHAAR -> 403 + ACCESS_DENIED audit log
    const idorSigned = await fetch(`${baseUrl}/api/v1/documents/${aadhaarDocId}/signed-url`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.equal(idorSigned.status, 403);

    // Authorized Owner Signed URL + Byte verification
    const signedRes = await fetch(`${baseUrl}/api/v1/documents/${aadhaarDocId}/signed-url`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(signedRes.status, 200);
    const signedJson: any = await signedRes.json();
    assert.ok(signedJson.signedUrl.includes('X-Amz-Signature'));

    const downloaded = await fetch(signedJson.signedUrl);
    assert.equal(downloaded.status, 200);
    const dlBuf = Buffer.from(await downloaded.arrayBuffer());
    assert.equal(Buffer.compare(dlBuf, VALID_PNG), 0);

    // Authorized Stream View
    const streamRes = await fetch(`${baseUrl}/api/v1/documents/view/${aadhaarDocId}`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(streamRes.status, 200);
    assert.equal(streamRes.headers.get('x-content-type-options'), 'nosniff');
    console.log('  ✓ PASS: Private RustFS upload, 403 anonymous block, presigned GET, stream, and IDOR 403 verified');

    // 5. Diagnostic Report Upload + RBAC + IDOR
    const repForm = new FormData();
    repForm.append('bookingId', bookingId);
    repForm.append('customerId', userA);
    repForm.append('testName', 'Complete Blood Count');
    repForm.append('report', new Blob([VALID_PDF], { type: 'application/pdf' }), 'cbc-report.pdf');

    // Non-lab user cannot upload diagnostic report -> 403
    const custUpRep = await fetch(`${baseUrl}/api/v1/reports/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
      body: repForm,
    });
    assert.equal(custUpRep.status, 403);

    const repForm2 = new FormData();
    repForm2.append('bookingId', bookingId);
    repForm2.append('customerId', userA);
    repForm2.append('testName', 'Complete Blood Count');
    repForm2.append('report', new Blob([VALID_PDF], { type: 'application/pdf' }), 'cbc-report.pdf');
    const labUpRep = await fetch(`${baseUrl}/api/v1/reports/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenLab}` },
      body: repForm2,
    });
    assert.equal(labUpRep.status, 201);
    const repJson: any = await labUpRep.json();
    const reportId = repJson.report.id;
    createdReportIds.push(reportId);
    uploadedObjects.push({ bucket: repJson.report.s3Bucket, key: repJson.report.s3Key });

    // Customer B blocked from Customer A's medical report (403)
    const idorReport = await fetch(`${baseUrl}/api/v1/reports/${reportId}/signed-url`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.equal(idorReport.status, 403);

    // Patient A allowed (200)
    const patientReport = await fetch(`${baseUrl}/api/v1/reports/${reportId}/signed-url`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(patientReport.status, 200);

    // Compatibility routes: GET /reports/my-reports, GET /reports/booking/:bookingId, PUT /reports/:id/replace, POST /admin/verify-document/:docId
    const tokenCustomerA = signTestJwt(userA, 'CUSTOMER');
    const myRepRes = await fetch(`${baseUrl}/api/v1/reports/my-reports`, {
      headers: { Authorization: `Bearer ${tokenCustomerA}` },
    });
    assert.equal(myRepRes.status, 200);
    const myRepJson: any = await myRepRes.json();
    assert.equal(myRepJson.reports.length >= 1, true);

    const labBlockedMyRep = await fetch(`${baseUrl}/api/v1/reports/my-reports`, {
      headers: { Authorization: `Bearer ${tokenLab}` },
    });
    assert.equal(labBlockedMyRep.status, 403);

    const bookingRepA = await fetch(`${baseUrl}/api/v1/reports/booking/${bookingId}`, {
      headers: { Authorization: `Bearer ${tokenCustomerA}` },
    });
    assert.equal(bookingRepA.status, 200);
    const bookingRepBIdor = await fetch(`${baseUrl}/api/v1/reports/booking/${bookingId}`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.equal(bookingRepBIdor.status, 403);

    // Phase 6.1: Authenticated GET /reports/:id/download & /preview + unauthenticated 401 + IDOR 403
    const unauthDownload = await fetch(`${baseUrl}/api/v1/reports/${reportId}/download`);
    assert.equal(unauthDownload.status, 401);

    const idorDownload = await fetch(`${baseUrl}/api/v1/reports/${reportId}/download`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.equal(idorDownload.status, 403);

    const ownerDownload = await fetch(`${baseUrl}/api/v1/reports/${reportId}/download`, {
      headers: { Authorization: `Bearer ${tokenCustomerA}` },
    });
    assert.equal(ownerDownload.status, 200);
    assert.ok(String(ownerDownload.headers.get('content-disposition') || '').includes('attachment'));

    const ownerPreview = await fetch(`${baseUrl}/api/v1/reports/${reportId}/preview`, {
      headers: { Authorization: `Bearer ${tokenCustomerA}` },
    });
    assert.equal(ownerPreview.status, 200);
    assert.ok(String(ownerPreview.headers.get('content-disposition') || '').includes('inline'));

    const adminDownload = await fetch(`${baseUrl}/api/v1/reports/${reportId}/download`, {
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    });
    assert.equal(adminDownload.status, 200);

    const replForm = new FormData();
    replForm.append('reason', 'Corrected platelet count after QC rerun');
    replForm.append('report', new Blob([VALID_PDF], { type: 'application/pdf' }), 'cbc-report-v2.pdf');
    const replRes = await fetch(`${baseUrl}/api/v1/reports/${reportId}/replace`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${tokenLab}` },
      body: replForm,
    });
    assert.equal(replRes.status, 200);
    const replJson: any = await replRes.json();
    assert.equal(replJson.report.version, 2);
    createdReportIds.push(replJson.report.id);
    uploadedObjects.push({ bucket: replJson.report.s3Bucket, key: replJson.report.s3Key });

    // Non-admin blocked from /admin/verify-document -> 403; ADMIN -> 200
    const nonAdminDocVerify = await fetch(`${baseUrl}/api/v1/admin/verify-document/${aadhaarDocId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenLab}` },
      body: JSON.stringify({ status: 'VERIFIED' }),
    });
    assert.equal(nonAdminDocVerify.status, 403);

    const adminDocVerify = await fetch(`${baseUrl}/api/v1/admin/verify-document/${aadhaarDocId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({ status: 'VERIFIED' }),
    });
    assert.equal(adminDocVerify.status, 200);
    assert.equal(((await adminDocVerify.json()) as any).document.status, 'VERIFIED');
    console.log('  ✓ PASS: Diagnostic report upload, my-reports, booking reports, PUT replace, & admin verify-document verified');

    // 6. Verify MediaAccessAuditLog rows
    const auditRes = await fetch(`${baseUrl}/api/v1/documents/audit/${aadhaarDocId}`, {
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    });
    assert.equal(auditRes.status, 200);
    const auditJson: any = await auditRes.json();
    const actions = new Set(auditJson.logs.map((l: any) => l.action));
    assert.ok(actions.has('UPLOAD'));
    assert.ok(actions.has('ACCESS_DENIED'));
    assert.ok(actions.has('SIGNED_URL_ISSUED'));
    assert.ok(actions.has('VIEW_INLINE'));
    console.log('  ✓ PASS: MediaAccessAuditLog captures UPLOAD, SIGNED_URL_ISSUED, VIEW_INLINE, and ACCESS_DENIED');

    // 7. Bounded /health timeout when S3 endpoint hangs/blackholes
    const slowStorage = new (ctx.s3.constructor as any)();
    slowStorage.internalClient = {
      send: (_cmd: unknown, opts?: { abortSignal?: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          opts?.abortSignal?.addEventListener('abort', () => reject(new Error('Aborted due to timeout')), { once: true });
        }),
    };
    const t0 = Date.now();
    const bucketOk = await slowStorage.checkBucketAccessible('vitlojas-documents');
    const elapsedMs = Date.now() - t0;
    assert.equal(bucketOk, false);
    assert.ok(elapsedMs >= 1300 && elapsedMs < 2500, `Expected bounded ~1500ms S3 health probe, got ${elapsedMs}ms`);
    console.log(`  ✓ PASS: Bounded S3 healthcheck timeout verified (${elapsedMs}ms < 2500ms)`);
  } finally {
    for (const obj of uploadedObjects) {
      await ctx.s3.deleteObject(obj.bucket, obj.key).catch(() => {});
    }
    const allIds = [...createdDocIds, ...createdReportIds];
    if (allIds.length > 0) {
      await prisma.mediaAccessAuditLog.deleteMany({ where: { resourceId: { in: allIds } } }).catch(() => {});
    }
    if (createdReportIds.length > 0) {
      await prisma.reportCorrectionHistory.deleteMany({ where: { reportId: { in: createdReportIds } } }).catch(() => {});
      await prisma.diagnosticReport.deleteMany({ where: { id: { in: createdReportIds } } }).catch(() => {});
    }
    if (createdDocIds.length > 0) {
      await prisma.document.deleteMany({ where: { id: { in: createdDocIds } } }).catch(() => {});
    }
    server.close();
    await prisma.$disconnect();
  }

  console.log('\n====================================================================');
  console.log(' STEP 4 TEST SUMMARY: ALL MEDIA DOCUMENT SERVICE TESTS PASSED');
  console.log('====================================================================\n');
}

run().catch((err) => {
  console.error('[Step 4 Test Failure]:', err);
  process.exit(1);
});
