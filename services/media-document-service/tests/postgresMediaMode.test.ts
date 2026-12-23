import assert from 'node:assert/strict';
import http from 'node:http';
import { PrismaClient } from '@prisma/client';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { createMediaApp } from '../src/app';
import { mediaConfig } from '../src/config';

process.env.DATABASE_URL =
  process.env.DATABASE_URL || 'postgresql://svc_media:vitlojas_media_dev_pw@127.0.0.1:5432/db_media?schema=public';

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
  console.log('\n=== POSTGRESQL BINARY MEDIA MODE TESTS (MEDIA_STORAGE_MODE=postgres) ===\n');

  const prisma = new PrismaClient();
  // Intentionally pass broken S3 object to prove zero S3 dependency in postgres mode
  const brokenS3 = {
    checkBucketAccessible: async () => {
      throw new Error('S3 should not be queried in postgres mode');
    },
    uploadPrivateObject: async () => {
      throw new Error('S3 should not be written in postgres mode');
    },
    createPresignedDownloadUrl: async () => {
      throw new Error('S3 presigner should not be called in postgres mode');
    },
    getObjectStream: async () => {
      throw new Error('S3 stream should not be read in postgres mode');
    },
    deleteObject: async () => {},
  } as any;

  const ctx = createMediaApp(prisma, brokenS3, 'postgres');
  const server = http.createServer(ctx.app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${(server.address() as any).port}`;

  const customerId = uuidv4();
  const otherUserId = uuidv4();
  const labUserId = uuidv4();
  const adminUserId = uuidv4();
  const bookingId = uuidv4();

  const tokenCustomer = signTestJwt(customerId, 'CUSTOMER');
  const tokenOther = signTestJwt(otherUserId, 'PROVIDER');
  const tokenLab = signTestJwt(labUserId, 'LAB');
  const tokenAdmin = signTestJwt(adminUserId, 'ADMIN');

  const createdDocIds: string[] = [];
  const createdReportIds: string[] = [];

  try {
    // 1. /health works with no S3 access
    const hRes = await fetch(`${baseUrl}/health`);
    assert.equal(hRes.status, 200);
    const hJson: any = await hRes.json();
    assert.equal(hJson.status, 'ok');
    assert.equal(hJson.storageMode, 'postgres');
    assert.equal(hJson.buckets.documents, true);
    assert.equal(hJson.buckets.reports, true);
    console.log('  ✓ PASS: /health reports status=ok & storageMode=postgres without S3');

    // 2. Upload private KYC document -> stored in db_media.documents.file_data, IDOR blocked, view & tokenized signed-url succeed
    const docForm = new FormData();
    docForm.append('documentType', 'AADHAAR');
    docForm.append('document', new Blob([VALID_PNG], { type: 'image/png' }), 'pg-aadhaar.png');
    const upRes = await fetch(`${baseUrl}/api/v1/documents/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenCustomer}` },
      body: docForm,
    });
    assert.equal(upRes.status, 201);
    const upJson: any = await upRes.json();
    assert.equal(upJson.document.fileData, undefined, 'JSON upload response must never leak raw fileData');
    const docId = upJson.document.id;
    createdDocIds.push(docId);

    const dbRow = await prisma.document.findUnique({ where: { id: docId } });
    assert.ok(dbRow?.fileData && Buffer.compare(Buffer.from(dbRow.fileData), VALID_PNG) === 0);
    assert.equal(dbRow?.s3Bucket, 'postgres-db');

    const idorView = await fetch(`${baseUrl}/api/v1/documents/view/${docId}`, {
      headers: { Authorization: `Bearer ${tokenOther}` },
    });
    assert.equal(idorView.status, 403);

    const ownerView = await fetch(`${baseUrl}/api/v1/documents/view/${docId}`, {
      headers: { Authorization: `Bearer ${tokenCustomer}` },
    });
    assert.equal(ownerView.status, 200);
    assert.equal(Buffer.compare(Buffer.from(await ownerView.arrayBuffer()), VALID_PNG), 0);

    const docSigned = await fetch(`${baseUrl}/api/v1/documents/${docId}/signed-url`, {
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    });
    assert.equal(docSigned.status, 200);
    const docSignedJson: any = await docSigned.json();
    assert.ok(docSignedJson.signedUrl.includes(`/api/v1/documents/view/${docId}?token=`));
    const dlDoc = await fetch(docSignedJson.signedUrl);
    assert.equal(dlDoc.status, 200);
    assert.equal(Buffer.compare(Buffer.from(await dlDoc.arrayBuffer()), VALID_PNG), 0);
    console.log('  ✓ PASS: PostgreSQL KYC upload, view stream, signed-url token, and IDOR 403 verified');

    // 3. Diagnostic report upload, my-reports (no fileData leak), signed-url download, and replace
    const repForm = new FormData();
    repForm.append('bookingId', bookingId);
    repForm.append('customerId', customerId);
    repForm.append('testName', 'Lipid Profile');
    repForm.append('report', new Blob([VALID_PDF], { type: 'application/pdf' }), 'lipid-v1.pdf');

    const repUp = await fetch(`${baseUrl}/api/v1/reports/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenLab}` },
      body: repForm,
    });
    assert.equal(repUp.status, 201);
    const repJson: any = await repUp.json();
    assert.equal(repJson.report.fileData, undefined, 'Report upload JSON must not include fileData');
    const reportId = repJson.report.id;
    createdReportIds.push(reportId);

    const myRep = await fetch(`${baseUrl}/api/v1/reports/my-reports`, {
      headers: { Authorization: `Bearer ${tokenCustomer}` },
    });
    assert.equal(myRep.status, 200);
    const myRepJson: any = await myRep.json();
    assert.equal(myRepJson.reports[0]?.fileData, undefined, 'my-reports list must omit fileData');

    const repSigned = await fetch(`${baseUrl}/api/v1/reports/${reportId}/signed-url?inline=true`, {
      headers: { Authorization: `Bearer ${tokenCustomer}` },
    });
    assert.equal(repSigned.status, 200);
    const repSignedJson: any = await repSigned.json();
    assert.ok(repSignedJson.signedUrl.includes(`/api/v1/reports/${reportId}/download?inline=true&token=`));

    const dlRep = await fetch(repSignedJson.signedUrl);
    assert.equal(dlRep.status, 200);
    assert.equal(Buffer.compare(Buffer.from(await dlRep.arrayBuffer()), VALID_PDF), 0);

    const replForm = new FormData();
    replForm.append('reason', 'Updated reference values');
    replForm.append('report', new Blob([VALID_PDF], { type: 'application/pdf' }), 'lipid-v2.pdf');
    const replRes = await fetch(`${baseUrl}/api/v1/reports/${reportId}/replace`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${tokenLab}` },
      body: replForm,
    });
    assert.equal(replRes.status, 200);
    const replJson: any = await replRes.json();
    assert.equal(replJson.report.fileData, undefined);
    assert.equal(replJson.report.version, 2);
    createdReportIds.push(replJson.report.id);
    console.log('  ✓ PASS: PostgreSQL diagnostic report upload, list sanitization, tokenized download & replace verified');
  } finally {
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
  console.log(' POSTGRESQL MEDIA STORAGE MODE TESTS: ALL PASSED');
  console.log('====================================================================\n');
}

run().catch((err) => {
  console.error('[Postgres Media Mode Test Failure]:', err);
  process.exit(1);
});
