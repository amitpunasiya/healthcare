import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import jwt from 'jsonwebtoken';
import { directoryConfig } from '../src/config';
import { createDirectoryApp } from '../src/app';
import {
  calculateHaversineDistance,
  cleanPhoneNumber,
  maskBankAccountNumber,
} from '../src/utils/directoryUtils';

process.env.DATABASE_URL =
  process.env.DATABASE_URL || 'postgresql://svc_directory:vitlojas_directory_dev_pw@127.0.0.1:5432/db_directory?schema=public';
process.env.REDIS_URL = process.env.REDIS_URL || 'redis://:vitlojas_redis_dev_pw@127.0.0.1:6379';

function signJwt(id: string, role: string, email = `${role.toLowerCase()}@vitlojas.in`) {
  return jwt.sign({ id, role, email }, directoryConfig.jwtSecret, { expiresIn: '1h' });
}

async function runTests() {
  console.log('\n=== MILESTONE 4 STEP 3: DIRECTORY SERVICE TESTS ===\n');

  // 1. Unit tests
  assert.equal(cleanPhoneNumber('+91 98765-43210'), '9876543210');
  assert.equal(maskBankAccountNumber('123456789012'), 'XXXXXXXX9012');
  const dist = calculateHaversineDistance(22.7196, 75.8577, 22.7533, 75.8937); // Indore Vijay Nagar ~5km
  assert.ok(dist > 4 && dist < 7, `Unexpected distance: ${dist}`);
  console.log('  ✓ PASS: Haversine distance, phone normalization, and bank masking unit tests');

  const ctx = createDirectoryApp();
  await ctx.identitySync.connectRedis();
  const server = http.createServer(ctx.app);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${(server.address() as any).port}`;

  const suffix = Date.now().toString().slice(-6);
  const custId = crypto.randomUUID();
  const provId = crypto.randomUUID();
  const labId = crypto.randomUUID();
  const empUserId = crypto.randomUUID();
  const adminId = crypto.randomUUID();
  const categoryUuid = crypto.randomUUID();
  const eventId1 = crypto.randomUUID();
  const eventId2 = crypto.randomUUID();
  const eventId3 = crypto.randomUUID();

  const custToken = signJwt(custId, 'CUSTOMER', `cus_${suffix}@vitlojas.in`);
  const provToken = signJwt(provId, 'PROVIDER', `prv_${suffix}@vitlojas.in`);
  const labToken = signJwt(labId, 'LAB', `lab_${suffix}@vitlojas.in`);
  const empToken = signJwt(empUserId, 'LAB_EMPLOYEE', `emp_${suffix}@vitlojas.in`);
  const adminToken = signJwt(adminId, 'ADMIN', `adm_${suffix}@vitlojas.in`);

  try {
    // 2. Health check
    const hRes = await fetch(`${base}/health`);
    assert.equal(hRes.status, 200);
    const hJson: any = await hRes.json();
    assert.equal(hJson.db, 'connected');

    // 3. Idempotent RabbitMQ Identity Event Consumption
    const regProvEvt = {
      eventId: eventId1,
      eventType: 'identity.user.registered',
      aggregateId: provId,
      producer: 'identity-service',
      occurredAt: new Date().toISOString(),
      payload: {
        userId: provId,
        carePulseId: `CP-PRV-T${suffix}`,
        role: 'PROVIDER',
        email: `prv_${suffix}@vitlojas.in`,
        phone: `91${suffix}01`.slice(0, 10),
        verificationStatus: 'PENDING_VERIFICATION',
        profilePayload: {
          fullName: 'Dr. Test Physio CarePulse',
          categoryId: categoryUuid,
          qualification: 'BPT',
          experienceYears: 5,
          city: 'Indore',
        },
      },
    };
    const firstHandle = await ctx.identitySync.handleIdentityEvent(regProvEvt);
    assert.equal(firstHandle.processed, true);
    const dupHandle = await ctx.identitySync.handleIdentityEvent(regProvEvt);
    assert.equal(dupHandle.processed, false);
    assert.equal(dupHandle.duplicate, true);

    await ctx.identitySync.handleIdentityEvent({
      eventId: eventId2,
      eventType: 'identity.user.registered',
      aggregateId: custId,
      producer: 'identity-service',
      occurredAt: new Date().toISOString(),
      payload: {
        userId: custId,
        carePulseId: `CP-CUS-T${suffix}`,
        role: 'CUSTOMER',
        email: `cus_${suffix}@vitlojas.in`,
        phone: `92${suffix}02`.slice(0, 10),
        verificationStatus: 'NOT_REQUIRED',
        profilePayload: { fullName: 'Test Customer' },
      },
    });

    await ctx.identitySync.handleIdentityEvent({
      eventId: eventId3,
      eventType: 'identity.user.registered',
      aggregateId: labId,
      producer: 'identity-service',
      occurredAt: new Date().toISOString(),
      payload: {
        userId: labId,
        carePulseId: `CP-LAB-T${suffix}`,
        role: 'LAB',
        email: `lab_${suffix}@vitlojas.in`,
        phone: `93${suffix}03`.slice(0, 10),
        verificationStatus: 'PENDING_VERIFICATION',
        profilePayload: {
          labName: `Vitlojas Diagnostics ${suffix}`,
          fullName: 'Rajesh Owner',
          city: 'Indore',
          state: 'MP',
          pincode: '452010',
        },
      },
    });
    await assert.rejects(
      ctx.identitySync.handleIdentityEvent({
        eventId: crypto.randomUUID(),
        eventType: 'identity.user.verification_updated',
        aggregateId: crypto.randomUUID(),
        producer: 'identity-service',
        occurredAt: new Date().toISOString(),
        payload: {
          status: 'VERIFIED',
        },
      }),
      /Directory user reference missing/
    );
    await ctx.identitySync.handleIdentityEvent({
      eventId: crypto.randomUUID(),
      eventType: 'identity.user.verification_updated',
      aggregateId: provId,
      producer: 'identity-service',
      occurredAt: new Date().toISOString(),
      payload: {
        userId: provId,
        status: 'VERIFIED',
      },
    });
    const syncedProv = await ctx.prisma.directoryUserRef.findUnique({ where: { userId: provId } });
    assert.equal(syncedProv?.verificationStatus, 'VERIFIED');
    // Replaying an earlier registration event must not regress an already VERIFIED status.
    await ctx.identitySync.handleIdentityEvent({
      ...regProvEvt,
      eventId: crypto.randomUUID(),
    });
    const afterReplayProv = await ctx.prisma.directoryUserRef.findUnique({ where: { userId: provId } });
    assert.equal(afterReplayProv?.verificationStatus, 'VERIFIED');
    await ctx.prisma.directoryUserRef.update({
      where: { userId: provId },
      data: { verificationStatus: 'PENDING_VERIFICATION' },
    });

    console.log('  ✓ PASS: Identity event ingestion, verification update & Redis idempotency duplicate suppression verified');

    // 4. Customer Profile CRUD & Role Isolation
    const custUpd = await fetch(`${base}/api/v1/auth/customer-profile`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custToken}` },
      body: JSON.stringify({
        fullName: 'Updated Test Customer',
        gender: 'MALE',
        addresses: [
          {
            label: 'Home',
            addressLine1: '101 AB Road',
            city: 'Indore',
            state: 'MP',
            pincode: '452001',
            isDefault: true,
          },
        ],
      }),
    });
    assert.equal(custUpd.status, 200);
    const custUpdJson: any = await custUpd.json();
    assert.equal(custUpdJson.user.profile.addresses.length, 1);

    const custCrossRole = await fetch(`${base}/api/v1/provider/availability`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custToken}` },
      body: JSON.stringify({ isAvailable: true }),
    });
    assert.equal(custCrossRole.status, 403);
    console.log('  ✓ PASS: Customer profile isolation & cross-role RBAC (403) verified');

    // 5. Provider privacy before Admin verification, availability toggle, & team photo guard
    const pubBeforeVerify = await fetch(`${base}/api/v1/providers?city=Indore`);
    const pubBeforeJson: any = await pubBeforeVerify.json();
    assert.ok(!pubBeforeJson.providers.some((p: any) => p.userId?.id === provId));

    // Admin verifies provider & lab
    const verProv = await fetch(`${base}/api/v1/verifications/${provId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ status: 'VERIFIED' }),
    });
    assert.equal(verProv.status, 200);

    const verLab = await fetch(`${base}/api/v1/verifications/${labId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ status: 'VERIFIED' }),
    });
    assert.equal(verLab.status, 200);

    // Update lab coordinates for Haversine verification
    await fetch(`${base}/api/v1/owner/profile`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${labToken}` },
      body: JSON.stringify({
        latitude: 22.7533,
        longitude: 75.8937,
        ownerPhoto: '/api/v1/documents/profile-photo/11111111-1111-1111-1111-111111111111',
      }),
    });

    const pubAfterVerify = await fetch(`${base}/api/v1/providers?city=Indore`);
    const pubAfterJson: any = await pubAfterVerify.json();
    const foundProv = pubAfterJson.providers.find((p: any) => p.userId?.id === provId);
    assert.ok(foundProv);
    assert.equal(foundProv.fullName, 'Dr. Test Physio Vitlojas');
    assert.equal(foundProv.aadhaarNumber, undefined);
    assert.equal(foundProv.bankAccountNumber, undefined);

    const labGeoRes = await fetch(`${base}/api/v1/labs?lat=22.7196&lng=75.8577&sort=nearest`);
    const labGeoJson: any = await labGeoRes.json();
    const foundLab = labGeoJson.labs.find((l: any) => l.userId === labId);
    assert.ok(foundLab);
    assert.equal(foundLab.visitingChargeThreshold, 350);
    assert.ok(typeof foundLab.distanceKm === 'number' && foundLab.distanceKm > 0);

    // Availability toggle + slots
    const availPatch = await fetch(`${base}/api/v1/provider/availability`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${provToken}` },
      body: JSON.stringify({ isAvailable: true }),
    });
    assert.equal(availPatch.status, 200);
    const availJson: any = await availPatch.json();
    assert.equal(availJson.isEligibleForRequests, true);

    const slotsRes = await fetch(`${base}/api/v1/availability/slots?providerId=${provId}&date=2026-12-21`);
    assert.equal(slotsRes.status, 200);
    const slotsJson: any = await slotsRes.json();
    assert.ok(slotsJson.availableSlots.length > 0);
    console.log('  ✓ PASS: Verified provider/lab discovery, Haversine distance, availability toggle, & slot generation');

    // 6. Provider mandatory photo requirement in registration breakdown & Team Member photo guard
    const progNoPhotoRes = await fetch(`${base}/api/v1/providers/registration-progress`, {
      headers: { Authorization: `Bearer ${provToken}` },
    });
    assert.equal(progNoPhotoRes.status, 200);
    const progNoPhotoJson: any = await progNoPhotoRes.json();
    assert.ok(
      Array.isArray(progNoPhotoJson.breakdown?.missingRequirements) &&
        progNoPhotoJson.breakdown.missingRequirements.some((m: string) => m.includes('Profile Photograph'))
    );

    const provPhotoUpdRes = await fetch(`${base}/api/v1/providers/me`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${provToken}` },
      body: JSON.stringify({ profilePhotoDocId: '22222222-2222-2222-2222-222222222222' }),
    });
    assert.equal(provPhotoUpdRes.status, 200);
    const provPhotoUpdJson: any = await provPhotoUpdRes.json();
    assert.equal(provPhotoUpdJson.profile?.photo, '/api/v1/documents/profile-photo/22222222-2222-2222-2222-222222222222');

    const progWithPhotoRes = await fetch(`${base}/api/v1/providers/registration-progress`, {
      headers: { Authorization: `Bearer ${provToken}` },
    });
    assert.equal(progWithPhotoRes.status, 200);
    const progWithPhotoJson: any = await progWithPhotoRes.json();
    assert.ok(
      !progWithPhotoJson.breakdown?.missingRequirements?.some((m: string) => m.includes('Profile Photograph'))
    );

    const reusePhotoTeam = await fetch(`${base}/api/v1/providers/team`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${provToken}` },
      body: JSON.stringify({
        fullName: 'Rahul Team Physio',
        phone: '9898989898',
        qualification: 'BPT',
        photo: '/api/v1/documents/profile-photo/22222222-2222-2222-2222-222222222222',
      }),
    });
    assert.equal(reusePhotoTeam.status, 400);

    const validTeam = await fetch(`${base}/api/v1/providers/team`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${provToken}` },
      body: JSON.stringify({
        fullName: 'Rahul Team Physio',
        phone: '9898989898',
        qualification: 'BPT',
        photo: '/api/v1/documents/profile-photo/33333333-3333-3333-3333-333333333333',
      }),
    });
    assert.equal(validTeam.status, 201);
    const validTeamJson: any = await validTeam.json();

    // Admin verifies team member
    const verifyTeam = await fetch(`${base}/api/v1/admin/team-members/${validTeamJson.member.id}/verify`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ status: 'VERIFIED' }),
    });
    assert.equal(verifyTeam.status, 200);

    // 7. Lab Employee self-tampering prevention (403 on immutable fields)
    const labProfRecord = await ctx.prisma.labProfile.findUniqueOrThrow({ where: { userId: labId } });
    const empRow = await ctx.prisma.diagnosticEmployee.create({
      data: {
        labId: labProfRecord.id,
        labOwnerUserId: labId,
        userId: empUserId,
        employeeId: `VIT-LAB-T${suffix}`,
        fullName: 'Suresh Collector',
        phone: `94${suffix}04`.slice(0, 10),
        photo: '/api/v1/documents/profile-photo/44444444-4444-4444-4444-444444444444',
      },
    });
    const tamperRes = await fetch(`${base}/api/v1/employee/profile`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${empToken}` },
      body: JSON.stringify({ verificationStatus: 'VERIFIED' }),
    });
    assert.equal(tamperRes.status, 403);

    const empPhotoUpdRes = await fetch(`${base}/api/v1/employee/profile`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${empToken}` },
      body: JSON.stringify({ photoDocId: '55555555-5555-5555-5555-555555555555' }),
    });
    assert.equal(empPhotoUpdRes.status, 200);
    const empPhotoUpdJson: any = await empPhotoUpdRes.json();
    assert.equal(empPhotoUpdJson.employee?.photo, '/api/v1/documents/profile-photo/55555555-5555-5555-5555-555555555555');

    // Admin block hides provider immediately from public directory
    await fetch(`${base}/api/v1/admin/users/${provId}/block`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ reason: 'Compliance audit hold' }),
    });
    const pubAfterBlock = await fetch(`${base}/api/v1/providers?city=Indore`);
    const pubAfterBlockJson: any = await pubAfterBlock.json();
    assert.ok(!pubAfterBlockJson.providers.some((p: any) => p.userId?.id === provId));
    console.log('  ✓ PASS: Team photo enforcement, employee immutability (403), and admin block enforcement verified');

    // 8. Legacy Admin User Bookings & Complaints Parity Endpoints
    const prevDirBookUrl = directoryConfig.bookingServiceUrl;
    const prevDirCompUrl = directoryConfig.complianceServiceUrl;
    const mockAdminAggSrv = http.createServer((req, res) => {
      res.setHeader('Content-Type', 'application/json');
      const u = req.url || '';
      if (u.includes('/internal/user-bookings/')) {
        return res.end(JSON.stringify({ success: true, count: 1, bookings: [{ id: crypto.randomUUID(), customerId: custId, status: 'COMPLETED' }] }));
      }
      if (u.includes('/internal/user-complaints/')) {
        return res.end(JSON.stringify({ success: true, count: 1, complaints: [{ id: crypto.randomUUID(), reporterId: custId, status: 'OPEN' }] }));
      }
      return res.end(JSON.stringify({ success: true }));
    });
    await new Promise<void>((r) => mockAdminAggSrv.listen(0, '127.0.0.1', r));
    const aggPort = (mockAdminAggSrv.address() as any).port;
    directoryConfig.bookingServiceUrl = `http://127.0.0.1:${aggPort}`;
    directoryConfig.complianceServiceUrl = `http://127.0.0.1:${aggPort}`;
    try {
      const custDetail = await ctx.prisma.directoryUserRef.findUniqueOrThrow({ where: { userId: custId } });
      const custCareId = custDetail.carePulseId || custId;

      const forbAdmBook = await fetch(`${base}/api/v1/admin/users/${custCareId}/bookings`, {
        headers: { Authorization: `Bearer ${custToken}` },
      });
      assert.equal(forbAdmBook.status, 403);

      const admBookRes = await fetch(`${base}/api/v1/admin/users/${custCareId}/bookings`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.equal(admBookRes.status, 200);
      assert.equal(((await admBookRes.json()) as any).bookings.length, 1);

      const admCompRes = await fetch(`${base}/api/v1/admin/users/${custCareId}/complaints`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.equal(admCompRes.status, 200);
      assert.equal(((await admCompRes.json()) as any).complaints.length, 1);
      console.log('  ✓ PASS: Admin user bookings & complaints parity aliases + RBAC verified');
    } finally {
      mockAdminAggSrv.close();
      directoryConfig.bookingServiceUrl = prevDirBookUrl;
      directoryConfig.complianceServiceUrl = prevDirCompUrl;
    }

    assert.ok(empRow.id);
  } finally {
    await ctx.prisma.diagnosticEmployee.deleteMany({ where: { userId: empUserId } }).catch(() => {});
    await ctx.prisma.providerTeamMember.deleteMany({ where: { providerUserId: provId } }).catch(() => {});
    await ctx.prisma.customerProfile.deleteMany({ where: { userId: custId } }).catch(() => {});
    await ctx.prisma.providerProfile.deleteMany({ where: { userId: provId } }).catch(() => {});
    await ctx.prisma.labProfile.deleteMany({ where: { userId: labId } }).catch(() => {});
    await ctx.prisma.directoryAuditLog.deleteMany({
      where: { OR: [{ actorUserId: { in: [custId, provId, labId, adminId] } }, { targetId: { in: [provId, labId] } }] },
    }).catch(() => {});
    await ctx.prisma.outboxEvent.deleteMany({
      where: { aggregateId: { in: [custId, provId, labId, empUserId] } },
    }).catch(() => {});
    await ctx.prisma.directoryUserRef.deleteMany({
      where: { userId: { in: [custId, provId, labId, empUserId] } },
    }).catch(() => {});
    const redisRaw = (ctx.identitySync as any).redisClient;
    if (redisRaw) {
      await redisRaw.del(`vitlojas:idemp:directory:directory-sync:${eventId1}`).catch(() => {});
      await redisRaw.del(`vitlojas:idemp:directory:directory-sync:${eventId2}`).catch(() => {});
      await redisRaw.del(`vitlojas:idemp:directory:directory-sync:${eventId3}`).catch(() => {});
    }
    await ctx.identitySync.disconnectRedis().catch(() => {});
    await ctx.prisma.$disconnect().catch(() => {});
    server.close();
  }

  console.log('\n====================================================================');
  console.log(' DIRECTORY SERVICE TEST SUMMARY: ALL TESTS PASSED');
  console.log('====================================================================\n');
}

runTests().catch((err) => {
  console.error('[Directory Test Failure]:', err);
  process.exit(1);
});
