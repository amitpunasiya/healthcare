import assert from 'node:assert/strict';
import http from 'node:http';
import { PrismaClient } from '@prisma/client';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { createMediaApp } from '../src/app';
import { mediaConfig } from '../src/config';
import { createReportHttpError, ReportBookingVerifier } from '../src/services/reportIntegrationService';
import { S3StorageService } from '../src/services/s3StorageService';

process.env.DATABASE_URL =
  process.env.DATABASE_URL || 'postgresql://svc_media:vitlojas_media_dev_pw@127.0.0.1:5432/db_media?schema=public';
process.env.S3_ENDPOINT = process.env.S3_ENDPOINT || 'http://127.0.0.1:9000';

const VALID_PNG = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex'
);
const VALID_JPG = Buffer.from('ffd8ffe000104a46494600010101004800480000ffdb004300030202020202030202020303030304060404040404080606050609080a0a090809090a0c0f0c0a0b0e0b09090d110d0e0f101011100a0c12131210130f101010ffc9000b080001000101011100ffda0008010100003f00d2cf20ffd9', 'hex');
const VALID_PDF = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< >>\n%%EOF\n', 'utf8');
const VALID_PDF_2 = Buffer.from('%PDF-1.4\n% amended report\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< >>\n%%EOF\n', 'utf8');

function signJwt(id: string, role: string): string {
  return jwt.sign({ id, role, email: `${role.toLowerCase()}@phase2.vitlojas.in`, tokenVersion: 0 }, mediaConfig.jwtSecret, {
    expiresIn: '1h',
  });
}

async function run() {
  console.log('\n=== LAB REPORTS PHASE 2: OWNERSHIP, RUSTFS STORAGE, OUTBOX & VIEW TRACKING TESTS ===\n');

  const prisma = new PrismaClient();
  const s3 = new S3StorageService();

  const labProfileId = uuidv4();
  const labOwnerId = uuidv4();
  const otherLabOwnerId = uuidv4();
  const customerId = uuidv4();
  const otherCustomerId = uuidv4();
  const adminId = uuidv4();
  const bookingId = uuidv4();
  const cancelledBookingId = uuidv4();
  const serviceIdCbc = uuidv4();
  const serviceIdLipid = uuidv4();

  const mockVerifier: ReportBookingVerifier = {
    async verifyBookingForUpload(params) {
      if (params.bookingId === cancelledBookingId) {
        throw createReportHttpError(400, 'Cannot upload reports for a cancelled booking.');
      }
      if (params.bookingId !== bookingId) {
        throw createReportHttpError(404, 'Diagnostic booking not found.');
      }
      if (params.customerId !== customerId) {
        throw createReportHttpError(403, 'Selected patient ID does not match booking patient.');
      }
      if (params.actorRole !== 'ADMIN' && params.actorUserId !== labOwnerId) {
        throw createReportHttpError(403, 'Unauthorized laboratory access.');
      }
      return {
        bookingId,
        bookingNumber: 'CP-20261228-LAB1',
        customerId,
        patientCarePulseId: 'CP-CUS-9001',
        patientName: 'Aarav Sharma',
        patientPhone: '9826012345',
        labId: labProfileId,
        labOwnerUserId: labOwnerId,
        labName: 'Indore Precision Diagnostics',
        items: [
          { serviceId: serviceIdCbc, serviceName: 'Complete Blood Count' },
          { serviceId: serviceIdLipid, serviceName: 'Lipid Profile' },
        ],
      };
    },
    async verifyBookingAccess(params) {
      if (params.actorRole === 'ADMIN') return true;
      if (params.bookingId !== bookingId) return false;
      return params.actorUserId === customerId || params.actorUserId === labOwnerId;
    },
    async resolveActorLabProfileId(actorUserId) {
      return actorUserId === labOwnerId ? labProfileId : null;
    },
  };

  const ctx = createMediaApp(prisma, s3, 's3', mockVerifier);
  const server = http.createServer(ctx.app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${(server.address() as any).port}`;

  const tokenLab = signJwt(labOwnerId, 'LAB');
  const tokenOtherLab = signJwt(otherLabOwnerId, 'LAB');
  const tokenCustomer = signJwt(customerId, 'CUSTOMER');
  const tokenOtherCustomer = signJwt(otherCustomerId, 'CUSTOMER');
  const tokenAdmin = signJwt(adminId, 'ADMIN');

  const createdReportIds: string[] = [];
  const uploadedObjects: Array<{ bucket: string; key: string }> = [];

  try {
    // 1. Reject invalid patient ID, unauthorized lab, and cancelled booking
    const wrongPatientForm = new FormData();
    wrongPatientForm.append('bookingId', bookingId);
    wrongPatientForm.append('customerId', otherCustomerId);
    wrongPatientForm.append('testName', 'Complete Blood Count');
    wrongPatientForm.append('report', new Blob([VALID_PDF], { type: 'application/pdf' }), 'wrong-patient.pdf');
    const resWrongPatient = await fetch(`${baseUrl}/api/v1/reports/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenLab}` },
      body: wrongPatientForm,
    });
    assert.equal(resWrongPatient.status, 403);

    const otherLabForm = new FormData();
    otherLabForm.append('bookingId', bookingId);
    otherLabForm.append('customerId', customerId);
    otherLabForm.append('testName', 'Complete Blood Count');
    otherLabForm.append('report', new Blob([VALID_PDF], { type: 'application/pdf' }), 'other-lab.pdf');
    const resOtherLab = await fetch(`${baseUrl}/api/v1/reports/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenOtherLab}` },
      body: otherLabForm,
    });
    assert.equal(resOtherLab.status, 403);

    const cancelledForm = new FormData();
    cancelledForm.append('bookingId', cancelledBookingId);
    cancelledForm.append('customerId', customerId);
    cancelledForm.append('testName', 'Complete Blood Count');
    cancelledForm.append('report', new Blob([VALID_PDF], { type: 'application/pdf' }), 'cancelled.pdf');
    const resCancelled = await fetch(`${baseUrl}/api/v1/reports/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenLab}` },
      body: cancelledForm,
    });
    assert.equal(resCancelled.status, 400);
    console.log('  ✓ PASS: Rejected unrelated patient ID (403), unauthorized lab (403), and cancelled booking (400)');

    // 2. Reject unsupported extension (.webp on diagnostic reports)
    const webpForm = new FormData();
    webpForm.append('bookingId', bookingId);
    webpForm.append('customerId', customerId);
    webpForm.append('testName', 'Complete Blood Count');
    webpForm.append('report', new Blob([VALID_PNG], { type: 'image/webp' }), 'scan.webp');
    const resWebp = await fetch(`${baseUrl}/api/v1/reports/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenLab}` },
      body: webpForm,
    });
    assert.equal(resWebp.status, 400);

    // 3. Valid PDF upload -> stored in RustFS only (fileData=null), OutboxEvent created, duplicate blocked (409)
    const okPdfForm = new FormData();
    okPdfForm.append('bookingId', bookingId);
    okPdfForm.append('customerId', customerId);
    okPdfForm.append('serviceId', serviceIdCbc);
    okPdfForm.append('testName', 'Complete Blood Count');
    okPdfForm.append('reportTitle', 'CBC Panel Report');
    okPdfForm.append('description', 'Fasting morning sample');
    okPdfForm.append('report', new Blob([VALID_PDF], { type: 'application/pdf' }), 'cbc-panel.pdf');

    const upRes = await fetch(`${baseUrl}/api/v1/reports/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenLab}` },
      body: okPdfForm,
    });
    assert.equal(upRes.status, 201);
    const upJson: any = await upRes.json();
    const reportId = upJson.report.id;
    createdReportIds.push(reportId);
    uploadedObjects.push({ bucket: upJson.report.s3Bucket, key: upJson.report.s3Key });

    assert.equal(upJson.report.reportTitle, 'CBC Panel Report');
    assert.equal(upJson.report.bookingNumber, 'CP-20261228-LAB1');
    assert.equal(upJson.report.patientCarePulseId, 'CP-CUS-9001');
    assert.equal(upJson.report.labName, 'Indore Precision Diagnostics');
    assert.equal(upJson.report.s3Bucket, mediaConfig.reportsBucket);
    assert.equal(upJson.report.isViewed, false);

    const dbRow = await prisma.diagnosticReport.findUnique({ where: { id: reportId } });
    assert.equal(dbRow?.fileData, null, 'RustFS report storage must not duplicate binary into PostgreSQL fileData');

    const outbox = await prisma.outboxEvent.findMany({ where: { aggregateId: reportId } });
    assert.equal(outbox.length, 1);
    assert.equal(outbox[0].eventType, 'report.uploaded');

    const dupForm = new FormData();
    dupForm.append('bookingId', bookingId);
    dupForm.append('customerId', customerId);
    dupForm.append('serviceId', serviceIdCbc);
    dupForm.append('testName', 'Complete Blood Count');
    dupForm.append('report', new Blob([VALID_PDF_2], { type: 'application/pdf' }), 'cbc-dup.pdf');
    const dupRes = await fetch(`${baseUrl}/api/v1/reports/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenLab}` },
      body: dupForm,
    });
    assert.equal(dupRes.status, 409);

    // Second test on same booking (JPG) allowed cleanly
    const okJpgForm = new FormData();
    okJpgForm.append('bookingId', bookingId);
    okJpgForm.append('customerId', customerId);
    okJpgForm.append('serviceId', serviceIdLipid);
    okJpgForm.append('testName', 'Lipid Profile');
    okJpgForm.append('report', new Blob([VALID_JPG], { type: 'image/jpeg' }), 'lipid.jpg');
    const upJpgRes = await fetch(`${baseUrl}/api/v1/reports/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenLab}` },
      body: okJpgForm,
    });
    assert.equal(upJpgRes.status, 201);
    const upJpgJson: any = await upJpgRes.json();
    createdReportIds.push(upJpgJson.report.id);
    uploadedObjects.push({ bucket: upJpgJson.report.s3Bucket, key: upJpgJson.report.s3Key });
    console.log('  ✓ PASS: RustFS PDF & JPG upload, metadata/outbox creation, and duplicate prevention (409) verified');

    // 4. Signed URL uses backend streaming token, scoped only to GET stream; customer read sets viewedAt
    const labSignedRes = await fetch(`${baseUrl}/api/v1/reports/${reportId}/signed-url?inline=true`, {
      headers: { Authorization: `Bearer ${tokenLab}` },
    });
    assert.equal(labSignedRes.status, 200);
    const labSignedJson: any = await labSignedRes.json();
    assert.ok(labSignedJson.signedUrl.includes(`/api/v1/reports/${reportId}/download?inline=true&token=`));
    assert.equal(labSignedJson.signedUrl.includes('rustfs'), false);

    // Lab previewing must NOT prematurely mark viewedAt for customer
    const labDl = await fetch(labSignedJson.signedUrl);
    assert.equal(labDl.status, 200);
    assert.equal(Buffer.compare(Buffer.from(await labDl.arrayBuffer()), VALID_PDF), 0);
    const afterLabView = await prisma.diagnosticReport.findUnique({ where: { id: reportId } });
    assert.equal(afterLabView?.viewedAt, null);

    // Scope guard: view-only token must be rejected from general API routes
    const viewToken = new URL(labSignedJson.signedUrl).searchParams.get('token')!;
    const scopeProbe = await fetch(`${baseUrl}/api/v1/reports/owner`, {
      headers: { Authorization: `Bearer ${viewToken}` },
    });
    assert.equal(scopeProbe.status, 401);

    // Patient signed URL download sets viewedAt & blocks unrelated customer IDOR
    const idorCustSigned = await fetch(`${baseUrl}/api/v1/reports/${reportId}/signed-url`, {
      headers: { Authorization: `Bearer ${tokenOtherCustomer}` },
    });
    assert.equal(idorCustSigned.status, 403);

    const custSigned = await fetch(`${baseUrl}/api/v1/reports/${reportId}/signed-url?inline=true`, {
      headers: { Authorization: `Bearer ${tokenCustomer}` },
    });
    assert.equal(custSigned.status, 200);
    const custSignedUrl = ((await custSigned.json()) as any).signedUrl;
    const custDl = await fetch(custSignedUrl);
    assert.equal(custDl.status, 200);
    const afterCustView = await prisma.diagnosticReport.findUnique({ where: { id: reportId } });
    assert.ok(afterCustView?.viewedAt, 'Patient inline view must record viewedAt timestamp');
    console.log('  ✓ PASS: Short-lived streaming token scoping, RustFS stream, and customer viewedAt tracking verified');

    // 5. Replacement -> v2 SUPERSEDED guard, correction history & history endpoint
    const replForm = new FormData();
    replForm.append('reason', 'Corrected fasting glucose comment');
    replForm.append('report', new Blob([VALID_PDF_2], { type: 'application/pdf' }), 'cbc-v2.pdf');
    const replRes = await fetch(`${baseUrl}/api/v1/reports/${reportId}/replace`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${tokenLab}` },
      body: replForm,
    });
    assert.equal(replRes.status, 200);
    const replJson: any = await replRes.json();
    const v2Id = replJson.report.id;
    createdReportIds.push(v2Id);
    uploadedObjects.push({ bucket: replJson.report.s3Bucket, key: replJson.report.s3Key });
    assert.equal(replJson.report.version, 2);
    assert.equal(replJson.report.viewedAt, null);

    // Double-replacing superseded v1 must fail cleanly (409)
    const doubleReplForm = new FormData();
    doubleReplForm.append('reason', 'Should fail');
    doubleReplForm.append('report', new Blob([VALID_PDF], { type: 'application/pdf' }), 'cbc-v3-bad.pdf');
    const doubleReplRes = await fetch(`${baseUrl}/api/v1/reports/${reportId}/replace`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${tokenLab}` },
      body: doubleReplForm,
    });
    assert.equal(doubleReplRes.status, 409);

    const histRes = await fetch(`${baseUrl}/api/v1/reports/${v2Id}/history`, {
      headers: { Authorization: `Bearer ${tokenLab}` },
    });
    assert.equal(histRes.status, 200);
    const histJson: any = await histRes.json();
    assert.equal(histJson.versions.length, 2);
    assert.equal(histJson.versions[0].version, 2);
    assert.equal(histJson.versions[1].version, 1);
    assert.equal(histJson.versions[1].correctionHistory.length, 1);

    // 6. Owner search & Admin monitor endpoints + RBAC enforcement
    const ownerSearch = await fetch(`${baseUrl}/api/v1/reports/owner?q=CP-CUS-9001`, {
      headers: { Authorization: `Bearer ${tokenLab}` },
    });
    assert.equal(ownerSearch.status, 200);
    const ownerJson: any = await ownerSearch.json();
    assert.ok(ownerJson.reports.length >= 2);

    const custBlockedOwner = await fetch(`${baseUrl}/api/v1/reports/owner`, {
      headers: { Authorization: `Bearer ${tokenCustomer}` },
    });
    assert.equal(custBlockedOwner.status, 403);

    const adminMonitor = await fetch(`${baseUrl}/api/v1/reports/admin?bookingId=CP-20261228-LAB1`, {
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    });
    assert.equal(adminMonitor.status, 200);
    const adminJson: any = await adminMonitor.json();
    assert.ok(adminJson.reports.length >= 2);
    assert.ok(adminJson.summary);

    const labBlockedAdmin = await fetch(`${baseUrl}/api/v1/reports/admin`, {
      headers: { Authorization: `Bearer ${tokenLab}` },
    });
    assert.equal(labBlockedAdmin.status, 403);
    console.log('  ✓ PASS: Replace (409 double-replace guard), revision history, owner search & admin monitor verified');
  } finally {
    for (const obj of uploadedObjects) {
      await s3.deleteObject(obj.bucket, obj.key).catch(() => {});
    }
    if (createdReportIds.length > 0) {
      await prisma.outboxEvent.deleteMany({ where: { aggregateId: { in: createdReportIds } } }).catch(() => {});
      await prisma.mediaAccessAuditLog.deleteMany({ where: { resourceId: { in: createdReportIds } } }).catch(() => {});
      await prisma.reportCorrectionHistory.deleteMany({ where: { reportId: { in: createdReportIds } } }).catch(() => {});
      await prisma.diagnosticReport.deleteMany({ where: { id: { in: createdReportIds } } }).catch(() => {});
    }
    server.close();
    await prisma.$disconnect();
  }

  console.log('\n====================================================================');
  console.log(' LAB REPORTS PHASE 2 TESTS: ALL PASSED');
  console.log('====================================================================\n');
}

run().catch((err) => {
  console.error('[Phase 2 Test Failure]:', err);
  process.exit(1);
});
