import assert from 'node:assert/strict';
import http from 'node:http';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { createMediaApp } from '../src/app';
import { mediaConfig } from '../src/config';

const VALID_PNG = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex'
);

async function run() {
  const docsStore = new Map<string, any>();
  const fakePrisma: any = {
    document: {
      create: async ({ data }: { data: any }) => {
        const row = {
          ...data,
          uploadedAt: new Date(),
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        docsStore.set(row.id, row);
        return row;
      },
      findUnique: async ({ where }: { where: { id: string } }) => docsStore.get(where.id) || null,
      updateMany: async ({ where, data }: { where: any; data: any }) => {
        const ids: string[] = where?.id?.in || [];
        let count = 0;
        for (const id of ids) {
          const row = docsStore.get(id);
          if (row && (where.userId !== null || row.userId === null)) {
            docsStore.set(id, { ...row, ...data });
            count += 1;
          }
        }
        return { count };
      },
      findMany: async ({ where }: { where: any }) => {
        const results: any[] = [];
        const clauses: any[] = where?.OR || [];
        for (const row of docsStore.values()) {
          const matched = clauses.some(
            (c) => (c.userId && row.userId === c.userId) || (c.id?.in && c.id.in.includes(row.id))
          );
          if (matched) results.push(row);
        }
        return results;
      },
    },
    mediaAccessAuditLog: {
      create: async ({ data }: { data: any }) => data,
    },
  };

  const ctx = createMediaApp(fakePrisma, {} as any, 'postgres');
  const server = http.createServer(ctx.app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${(server.address() as any).port}`;

  try {
    // 1. Pre-auth upload (as during registration, with octet-stream fallback MIME) returns id === _id === docId
    const fd = new FormData();
    fd.append('documentType', 'AADHAAR');
    fd.append('document', new Blob([VALID_PNG], { type: 'application/octet-stream' }), 'aadhaar.png');
    const upRes = await fetch(`${baseUrl}/api/v1/documents/upload`, { method: 'POST', body: fd });
    assert.equal(upRes.status, 201);
    const upJson: any = await upRes.json();
    assert.ok(upJson.document?.id, 'id missing');
    assert.equal(upJson.document._id, upJson.document.id, '_id must match id');
    assert.equal(upJson.document.docId, upJson.document.id, 'docId must match id');

    const docId = upJson.document.docId;
    const providerUserId = uuidv4();
    const providerToken = jwt.sign({ id: providerUserId, role: 'PROVIDER' }, mediaConfig.jwtSecret, { expiresIn: '1h' });

    // Before claim, view returns 403 because userId is null
    const preClaimView = await fetch(`${baseUrl}/api/v1/documents/view/${docId}`, {
      headers: { Authorization: `Bearer ${providerToken}` },
    });
    assert.equal(preClaimView.status, 403);

    // 2. Internal claim rejects missing secret with 403
    const unauthClaim = await fetch(`${baseUrl}/api/v1/documents/internal/claim`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: providerUserId, docIds: [docId] }),
    });
    assert.equal(unauthClaim.status, 403);

    // 3. Internal claim binds doc to registered provider userId -> view succeeds & meta omits binary fileData
    const okClaim = await fetch(`${baseUrl}/api/v1/documents/internal/claim`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-internal-service-secret': mediaConfig.internalServiceSecret,
      },
      body: JSON.stringify({ userId: providerUserId, docIds: [docId] }),
    });
    assert.equal(okClaim.status, 200);
    const claimJson: any = await okClaim.json();
    assert.equal(claimJson.claimedCount, 1);

    const postClaimView = await fetch(`${baseUrl}/api/v1/documents/view/${docId}`, {
      headers: { Authorization: `Bearer ${providerToken}` },
    });
    assert.equal(postClaimView.status, 200);
    assert.equal(Buffer.compare(Buffer.from(await postClaimView.arrayBuffer()), VALID_PNG), 0);

    const metaRes = await fetch(`${baseUrl}/api/v1/documents/internal/meta`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-internal-service-secret': mediaConfig.internalServiceSecret,
      },
      body: JSON.stringify({ userId: providerUserId, docIds: [docId] }),
    });
    assert.equal(metaRes.status, 200);
    const metaJson: any = await metaRes.json();
    assert.equal(metaJson.documents.length, 1);
    assert.equal(metaJson.documents[0].docId, docId);
    assert.equal(metaJson.documents[0].documentType, 'AADHAAR');

    console.log('✓ PASS: documentClaimUnit unit tests (upload docId/id/_id, internal claim, meta, RBAC)');
  } finally {
    server.close();
  }
}

run().catch((err) => {
  console.error('✗ FAIL: documentClaimUnit unit tests:', err);
  process.exit(1);
});
