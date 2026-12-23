import assert from 'node:assert/strict';
import http from 'node:http';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { createDirectoryApp } from '../src/app';
import { directoryConfig } from '../src/config';
import { IdentitySyncService } from '../src/services/identitySyncService';

async function run() {
  const userId = uuidv4();
  const categoryId = uuidv4();
  const aadhaarId = uuidv4();
  const panId = uuidv4();
  const degreeId = uuidv4();
  const expCertId = uuidv4();
  const claimedPayloads: any[] = [];
  const storedUsers = new Map<string, any>();
  const storedProviders = new Map<string, any>();

  const mockInternalServer = http.createServer((req, res) => {
    const url = req.url || '';
    let bodyStr = '';
    req.on('data', (c) => (bodyStr += c));
    req.on('end', () => {
      res.setHeader('Content-Type', 'application/json');
      const body = bodyStr ? JSON.parse(bodyStr) : {};
      if (url === '/api/v1/documents/internal/claim') {
        claimedPayloads.push(body);
        return res.end(JSON.stringify({ success: true, claimedCount: body.docIds?.length || 0 }));
      }
      if (url === '/api/v1/documents/internal/meta') {
        return res.end(
          JSON.stringify({
            success: true,
            documents: [
              { id: aadhaarId, _id: aadhaarId, docId: aadhaarId, documentType: 'AADHAAR', originalName: 'aadhaar.pdf', status: 'UNDER_REVIEW', uploadedAt: new Date().toISOString() },
              { id: panId, _id: panId, docId: panId, documentType: 'PAN', originalName: 'pan.jpg', status: 'UNDER_REVIEW', uploadedAt: new Date().toISOString() },
              { id: degreeId, _id: degreeId, docId: degreeId, documentType: 'DEGREE', originalName: 'bpt-degree.pdf', status: 'UNDER_REVIEW', uploadedAt: new Date().toISOString() },
            ],
          })
        );
      }
      if (url === '/api/v1/services/categories') {
        return res.end(
          JSON.stringify({
            success: true,
            categories: [{ id: categoryId, _id: categoryId, name: 'Physiotherapy', slug: 'physiotherapy' }],
          })
        );
      }
      return res.end(JSON.stringify({ success: true }));
    });
  });

  await new Promise<void>((resolve) => mockInternalServer.listen(0, '127.0.0.1', resolve));
  const mockUrl = `http://127.0.0.1:${(mockInternalServer.address() as any).port}`;
  directoryConfig.mediaServiceUrl = mockUrl;
  directoryConfig.catalogServiceUrl = mockUrl;

  const fakePrisma: any = {
    $transaction: async (fn: (tx: any) => Promise<any>) => fn(fakePrisma),
    directoryUserRef: {
      upsert: async ({ where, create }: any) => {
        const rec = { ...create, userId: where.userId, createdAt: new Date(), updatedAt: new Date() };
        storedUsers.set(where.userId, rec);
        return rec;
      },
      findUnique: async ({ where }: any) => storedUsers.get(where.userId) || null,
    },
    providerProfile: {
      upsert: async ({ where, create }: any) => {
        const rec = {
          id: uuidv4(),
          ...create,
          userId: where.userId,
          workingHours: [],
          workplaceExperiences: create.workplaceExperiences?.create || [],
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        storedProviders.set(where.userId, rec);
        return rec;
      },
      findUnique: async ({ where }: any) => storedProviders.get(where.userId) || null,
      update: async ({ where, data }: any) => {
        const cur = storedProviders.get(where.userId || Array.from(storedProviders.keys())[0]);
        const next = { ...cur, ...data };
        if (cur) storedProviders.set(cur.userId, next);
        return next;
      },
    },
  };

  const identitySync = new IdentitySyncService(fakePrisma, '');
  const { app } = createDirectoryApp(fakePrisma, identitySync);
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const baseUrl = `http://127.0.0.1:${(server.address() as any).port}`;

  try {
    // 1. Register event carrying `category` (not only categoryId) + uploaded docs + workplace
    const result = await identitySync.handleIdentityEvent({
      eventId: uuidv4(),
      eventType: 'identity.user.registered',
      aggregateId: userId,
      producer: 'identity-service',
      occurredAt: new Date().toISOString(),
      payload: {
        userId,
        carePulseId: 'CP-PRV-000099',
        role: 'PROVIDER',
        email: 'dr.physio@gmail.com',
        phone: '9876543210',
        verificationStatus: 'PENDING_VERIFICATION',
        profilePayload: {
          fullName: 'Dr. Riya Sharma',
          category: categoryId,
          qualification: 'BPT',
          education: {
            collegeName: 'MGM Medical College Indore',
            courseName: 'BPT',
            courseStatus: 'COMPLETED',
            startYear: 2018,
            completionYear: 2022,
          },
          aadhaarDocId: aadhaarId,
          panDocId: panId,
          degreeDocId: degreeId,
          experienceType: 'YEARS',
          experienceValue: 3,
          experienceWorkplaces: [
            { facilityName: 'Bombay Hospital', fromYear: 2022, toYear: 2025, certificateDocId: expCertId },
          ],
        },
      },
    });
    assert.equal(result.processed, true);

    const saved = storedProviders.get(userId);
    assert.ok(saved, 'Provider profile must be created when category is supplied via prof.category');
    assert.equal(saved.categoryId, categoryId);
    assert.equal(saved.aadhaarDocId, aadhaarId);
    assert.equal(saved.panDocId, panId);
    assert.equal(saved.degreeDocId, degreeId);
    assert.equal(saved.collegeName, 'MGM Medical College Indore');
    assert.equal(claimedPayloads.length, 1);
    assert.deepEqual(claimedPayloads[0].docIds.sort(), [aadhaarId, panId, degreeId, expCertId].sort());

    // 2. GET /api/v1/providers/me returns nested profile, hydrated documents[], category, and top-level user
    const token = jwt.sign({ id: userId, role: 'PROVIDER', email: 'dr.physio@gmail.com' }, directoryConfig.jwtSecret, {
      expiresIn: '1h',
    });
    const meRes = await fetch(`${baseUrl}/api/v1/providers/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(meRes.status, 200);
    const meJson: any = await meRes.json();
    assert.equal(meJson.profile.category.name, 'Physiotherapy');
    assert.equal(meJson.profile.education.collegeName, 'MGM Medical College Indore');
    assert.equal(meJson.user.verificationStatus, 'PENDING_VERIFICATION');
    assert.ok(Array.isArray(meJson.documents) && meJson.documents.length >= 3, 'documents array must be populated');
    assert.ok(meJson.documents.some((d: any) => d.documentType === 'AADHAAR' && d._id === aadhaarId));
    assert.ok(meJson.documents.some((d: any) => d.documentType === 'PAN' && d._id === panId));
    assert.ok(meJson.documents.some((d: any) => d.documentType === 'DEGREE' && d._id === degreeId));

    console.log('✓ PASS: providerDocSyncUnit tests (identity sync doc IDs, media claim, GET /providers/me documents)');
  } finally {
    server.close();
    mockInternalServer.close();
  }
}

run().catch((err) => {
  console.error('✗ FAIL: providerDocSyncUnit tests:', err);
  process.exit(1);
});
