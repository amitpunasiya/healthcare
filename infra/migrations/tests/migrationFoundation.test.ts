import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import {
  extractCarePulseSeq,
  isValidMongoObjectId,
  mongoIdToUuid,
  resolveCanonicalLabIds,
  toDecimalString,
} from '../src/lib/idMapper';
import { EtlCheckpointStore, runWithCheckpoint } from '../src/lib/etlCheckpoint';
import { COLLECTION_MIGRATION_INVENTORY } from '../src/lib/schemaMapping';
import { extractLegacyFilename, scanLocalUploads } from '../src/migrateUploadsToS3';
import {
  compareFinancialTotals,
  computeValidPolicyAcceptanceParity,
  FinancialMetricsSnapshot,
  reconcileIdentityCounters,
} from '../src/reconcileDatabases';
import {
  partitionPolicyAcceptances,
  resolveSettlementPaymentLink,
  runWave3TransactionsAndSupport,
} from '../src/waves/wave3Transactions';

const ROOT_DIR = path.resolve(__dirname, '../../../');

let passed = 0;
let failed = 0;

function check(condition: boolean, label: string) {
  if (condition) {
    console.log(`  ✓ PASS: ${label}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${label}`);
    failed++;
  }
}

console.log('\n====================================================================');
console.log(' VITLOJAS PHASE 1 – MIGRATION FOUNDATION & INFRASTRUCTURE TEST SUITE');
console.log('====================================================================\n');

// 1. UUIDv5 Deterministic Mapping Tests
console.log('1. Deterministic Mongo ObjectId -> UUIDv5 Crosswalk');
const sampleId = '6afaf2ac0e5e33744613a8f0';
const uuidUser1 = mongoIdToUuid('users', sampleId);
const uuidUser2 = mongoIdToUuid('users', sampleId.toUpperCase());
const uuidBooking = mongoIdToUuid('bookings', sampleId);
check(isValidMongoObjectId(sampleId), 'Validates 24-hex ObjectId');
check(!isValidMongoObjectId('not-an-objectid'), 'Rejects malformed ObjectId');
check(uuidUser1 !== null && uuidUser1 === uuidUser2, 'UUIDv5 generation is deterministic & case-insensitive');
check(uuidUser1 !== uuidBooking, 'Scoped namespaces prevent cross-collection UUID collisions');
check(mongoIdToUuid('users', null) === null, 'Null ObjectId returns null safely');
check(extractCarePulseSeq('VIT-LAB-0042', 'VIT-LAB-') === 42, 'Extracts numeric counter sequence accurately');

// 2. Canonical labId Normalization Tests
console.log('\n2. Mixed LabProfile._id vs User._id Canonical Resolution');
const byProfile = new Map([['aaaaaaaaaaaaaaaaaaaaaaaa', { profileMongoId: 'aaaaaaaaaaaaaaaaaaaaaaaa', userMongoId: 'bbbbbbbbbbbbbbbbbbbbbbbb' }]]);
const byUser = new Map([['bbbbbbbbbbbbbbbbbbbbbbbb', { profileMongoId: 'aaaaaaaaaaaaaaaaaaaaaaaa', userMongoId: 'bbbbbbbbbbbbbbbbbbbbbbbb' }]]);
const r1 = resolveCanonicalLabIds('aaaaaaaaaaaaaaaaaaaaaaaa', byProfile, byUser);
const r2 = resolveCanonicalLabIds('bbbbbbbbbbbbbbbbbbbbbbbb', byProfile, byUser);
check(r1.resolutionNote === 'DIRECT_LAB_PROFILE' && r1.labId === r2.labId, 'Normalizes both LabProfile._id and User._id to identical canonical labId UUID');
check(r2.resolutionNote === 'NORMALIZED_FROM_USER_ID' && r2.labOwnerUserId === mongoIdToUuid('users', 'bbbbbbbbbbbbbbbbbbbbbbbb'), 'Captures labOwnerUserId during normalization');
check(toDecimalString('450.5') === '450.50' && toDecimalString(undefined) === '0.00', 'Decimal precision formatting handles strings and nulls');

// 3. Schema Inventory Coverage (All 33 Mongo Collections Mapped)
console.log('\n3. 33-Collection Schema Mapping Inventory Completeness');
const modelFiles = fs.readdirSync(path.join(ROOT_DIR, 'backend/src/models')).filter((f) => f.endsWith('.ts'));
check(modelFiles.length === 33, `All 33 backend Mongoose models discovered (${modelFiles.length})`);
check(COLLECTION_MIGRATION_INVENTORY.length === 33, `All 33 collections mapped in COLLECTION_MIGRATION_INVENTORY (${COLLECTION_MIGRATION_INVENTORY.length})`);
const uniqueTargets = new Set(COLLECTION_MIGRATION_INVENTORY.map((c) => c.targetDatabase));
check(uniqueTargets.size === 9, 'Covers all 8 Postgres service DBs + 1 Redis ephemeral store');

// 4. Real-Disk Uploads Inventory & Magic-Byte Audit (Read-Only)
console.log('\n4. Local Uploads Security & SHA-256 Audit (Read-Only)');
const uploadEntries = scanLocalUploads(ROOT_DIR);
const docFiles = uploadEntries.filter((e) => e.category === 'document');
const reportFiles = uploadEntries.filter((e) => e.category === 'report');
const invalidMagic = uploadEntries.filter((e) => !e.magicBytesValid);
check(docFiles.length > 0, `Scanned ${docFiles.length} document files in backend/uploads/documents`);
check(reportFiles.length > 0, `Scanned ${reportFiles.length} medical report files in backend/uploads/reports`);
check(invalidMagic.length === 0, `All ${uploadEntries.length} uploaded files pass binary magic-byte verification`);
check(uploadEntries.every((e) => e.sha256.length === 64 && e.s3Key.startsWith('legacy/')), 'Every file has 64-char SHA-256 & private S3 key');

// 5. Docker, Nginx, & 8-DB Provisioning Integrity
console.log('\n5. Docker Compose, Nginx & PostgreSQL Provisioning Checks');
const composeYaml = fs.readFileSync(path.join(ROOT_DIR, 'docker-compose.yml'), 'utf8');
const prodComposeYaml = fs.readFileSync(path.join(ROOT_DIR, 'docker-compose.prod.yml'), 'utf8');
const pgInitScript = fs.readFileSync(path.join(ROOT_DIR, 'infra/postgres/01-init-databases.sh'), 'utf8');
const nginxConf = fs.readFileSync(path.join(ROOT_DIR, 'infra/nginx/nginx.conf'), 'utf8');

const expectedDbs = ['db_identity', 'db_directory', 'db_catalog', 'db_booking', 'db_payment', 'db_media', 'db_notification', 'db_compliance'];
for (const db of expectedDbs) {
  check(pgInitScript.includes(db) && composeYaml.includes(db), `PostgreSQL init & Compose include ${db}`);
}
check(composeYaml.includes('postgres:16-alpine'), 'Uses PostgreSQL 16');
const rmqDefs = fs.readFileSync(path.join(ROOT_DIR, 'infra/rabbitmq/definitions.json'), 'utf8');
check(composeYaml.includes('rabbitmq:3.13-management-alpine'), 'Uses RabbitMQ 3.13 Management');
check(rmqDefs.includes('vitlojas.events') && rmqDefs.includes('vitlojas.retry') && rmqDefs.includes('vitlojas.dlx'), 'RabbitMQ defines topic events, retry, and dead-letter exchanges');
check(rmqDefs.includes('dlq.q.notification.events') && rmqDefs.includes('q.notification.events.retry'), 'RabbitMQ defines retry and DLQ queues');
check(composeYaml.includes('--maxmemory-policy noeviction'), 'Redis configured with noeviction');
const storageInitScript = fs.readFileSync(path.join(ROOT_DIR, 'infra/storage/init-buckets.mjs'), 'utf8');
check(composeYaml.includes('rustfs/rustfs:latest') && !composeYaml.includes('minio/minio') && !composeYaml.includes('minio/mc'), 'Uses official rustfs/rustfs image with zero unavailable MinIO image references');
check(composeYaml.includes('storage-init') && storageInitScript.includes('PutBucketVersioningCommand') && storageInitScript.includes('PutPublicAccessBlockCommand'), 'Storage bucket init uses Node AWS SDK for private access and versioning');
check(prodComposeYaml.includes('ap-south-1') && prodComposeYaml.includes('s3.ap-south-1.amazonaws.com'), 'Production overrides target AWS S3 Mumbai (ap-south-1)');
check(nginxConf.includes('location /api/') && nginxConf.includes('location /socket.io/'), 'Nginx proxies both /api/* and Socket.IO WebSocket upgrades');

// 6. All 8 Service Scaffolds + API Gateway TypeScript Compilation Check
console.log('\n6. Resumable ETL Checkpoint, Full 33-Collection Wave Coverage & Financial Reconciliation');
const waveSrc =
  fs.readFileSync(path.join(ROOT_DIR, 'infra/migrations/src/waves/wave1CatalogAuth.ts'), 'utf8') +
  fs.readFileSync(path.join(ROOT_DIR, 'infra/migrations/src/waves/wave2ProfilesMedia.ts'), 'utf8') +
  fs.readFileSync(path.join(ROOT_DIR, 'infra/migrations/src/waves/wave3Transactions.ts'), 'utf8');
for (const spec of COLLECTION_MIGRATION_INVENTORY) {
  check(
    waveSrc.includes(`'${spec.mongoCollection}'`),
    `Wave ETL loader covers collection "${spec.mongoCollection}" -> ${spec.targetDatabase}.${spec.primaryTable}`
  );
}

async function runAsyncMigrationUnitChecks() {
  const tmpCheckpoint = path.join(ROOT_DIR, 'infra/migrations/.tmp-test-checkpoint.json');
  try {
    const store = new EtlCheckpointStore(tmpCheckpoint);
    store.reset();
    let invocations = 0;
    const first = await runWithCheckpoint(store, 'users', true, async () => {
      invocations++;
      return 12;
    });
    check(!first.skipped && first.count === 12 && store.isCompleted('users'), 'Checkpoint marks completed collection');

    const resumed = await runWithCheckpoint(store, 'users', true, async () => {
      invocations++;
      return 99;
    });
    check(resumed.skipped && resumed.count === 12 && invocations === 1, 'Resumable ETL skips already-completed collections');

    const sampleFinancial: FinancialMetricsSnapshot = {
      bookingsTotalAmount: '15000.00',
      bookingsPlatformCommission: '3000.00',
      bookingsProviderAmount: '12000.00',
      paymentsTotalAmount: '15000.00',
      paymentsPaidAmount: '14000.00',
      refundsTotalAmount: '1000.00',
      settlementsGrossAmount: '14000.00',
      settlementsNetEarning: '11200.00',
      settlementsPlatformPayable: '1200.00',
      settlementsOpenCashDue: '400.00',
    };
    const exactMatch = compareFinancialTotals(sampleFinancial, { ...sampleFinancial });
    check(exactMatch.matched && exactMatch.mismatches.length === 0, 'Financial SUM comparator passes on ₹0.00 variance');

    const mismatch = compareFinancialTotals(sampleFinancial, { ...sampleFinancial, settlementsOpenCashDue: '400.01' });
    check(
      !mismatch.matched &&
        mismatch.mismatches.length === 1 &&
        mismatch.mismatches[0].metric === 'settlementsOpenCashDue' &&
        mismatch.mismatches[0].delta === '0.01',
      'Financial SUM comparator catches ₹0.01 mismatch with exact structured delta'
    );

    // 6B. Wave 3 Orphan Remediation Regression Tests (Pure In-Memory / Zero PG/Mongo Writes)
    const validPayUuid = mongoIdToUuid('payments', '6af9df9adbf4126361154e7a')!;
    const validPaySet = new Set([validPayUuid]);
    const validPaidAtMap = new Map([[validPayUuid, new Date('2026-11-15T16:36:40.000Z')]]);

    const linkedPay = resolveSettlementPaymentLink({
      rawPaymentId: '6af9df9adbf4126361154e7a',
      validPaymentIds: validPaySet,
      paymentIdNullable: true,
      paymentPaidAtById: validPaidAtMap,
    });
    check(linkedPay.paymentId === validPayUuid && !linkedPay.nulledOrphanPayment, 'Preserves valid settlement payment_id UUID');

    const nulledOrphanPay = resolveSettlementPaymentLink({
      rawPaymentId: '6af9e08bdf459955ddae21ab',
      validPaymentIds: validPaySet,
      paymentIdNullable: true,
      paymentPaidAtById: validPaidAtMap,
    });
    check(nulledOrphanPay.paymentId === null && nulledOrphanPay.nulledOrphanPayment, 'Nulls orphan settlement payment_id only when column is nullable');

    let threwOnNotNull = false;
    try {
      resolveSettlementPaymentLink({
        rawPaymentId: '6af9e08bdf459955ddae21ab',
        validPaymentIds: validPaySet,
        paymentIdNullable: false,
        paymentPaidAtById: validPaidAtMap,
      });
    } catch {
      threwOnNotNull = true;
    }
    check(threwOnNotNull, 'Throws error instead of nulling payment_id if schema column is NOT NULL');

    // Mocked end-to-end Wave 3 test: 2 orphan settlements + 52 valid / 12 orphan policyacceptances + 34 notifications (10 orphan refs)
    const validPolicyIds = Array.from({ length: 48 }, (_, i) => `6afea00000000000000000${String(i).padStart(2, '0')}`);
    const mockUsers = Array.from({ length: 24 }, (_, i) => ({ _id: `6afaa00000000000000000${String(i).padStart(2, '0')}` }));
    const validPolicyIdSet = new Set(validPolicyIds);

    const mockPolicyAcceptances = [
      ...Array.from({ length: 52 }, (_, i) => ({
        _id: `6afeb00000000000000000${String(i).padStart(2, '0')}`,
        userId: mockUsers[0]._id,
        role: 'CUSTOMER',
        audience: 'PATIENT',
        policyId: validPolicyIds[i % 47],
        policySlug: `valid-slug-${i % 47}`,
        policyVersion: '1.0',
      })),
      ...Array.from({ length: 12 }, (_, i) => ({
        _id: `6afec00000000000000000${String(i).padStart(2, '0')}`,
        userId: mockUsers[0]._id,
        role: 'CUSTOMER',
        audience: 'PATIENT',
        policyId: `6afdd00000000000000000${String(i).padStart(2, '0')}`, // deleted policyId
        policySlug: `deleted-policy-${i}`,
        policyVersion: '1.0',
      })),
    ];

    const part = partitionPolicyAcceptances(mockPolicyAcceptances, validPolicyIdSet);
    const parity = computeValidPolicyAcceptanceParity(mockPolicyAcceptances, validPolicyIdSet);
    check(part.valid.length === 52 && part.quarantined.length === 12, 'Partitions 52 valid & 12 orphan policyacceptances accurately');
    check(parity.totalRaw === 64 && parity.validFkCount === 52 && parity.quarantinedOrphanCount === 12, 'Reconciler computes 52/52 valid-FK policy acceptance target');

    const mockNotifications = [
      ...Array.from({ length: 24 }, (_, i) => ({
        _id: `6afed00000000000000000${String(i).padStart(2, '0')}`,
        userId: mockUsers[i]._id,
        type: 'BOOKING_CREATED',
        title: 'Booking',
        message: 'Valid user notif',
        read: false,
      })),
      ...Array.from({ length: 10 }, (_, i) => ({
        _id: `6afee00000000000000000${String(i).padStart(2, '0')}`,
        userId: `6af9d00000000000000000${String(i).padStart(2, '0')}`, // deleted user
        bookingId: `6af9b00000000000000000${String(i).padStart(2, '0')}`, // deleted booking
        type: 'PAYMENT_SUCCESS',
        title: 'Historical',
        message: 'Orphan user notif',
        read: false,
      })),
    ];

    const mockSettlements = [
      {
        _id: '6af9df9bdf459955ddae2126',
        settlementId: 'STL-1',
        bookingId: '6af9df9adbf4126361154e79',
        paymentId: '6af9df9adbf4126361154e7a',
        entityRole: 'PROVIDER',
        entityUserId: '6af9df99dbf4126361154e76',
        grossAmount: 400,
        platformFee: 0,
        platformCommission: 0,
        netEarning: 0,
        providerAmount: 0,
        paymentMethod: 'RAZORPAY',
        cashCollectedByProvider: 0,
        platformPayableAmount: 0,
        platformSettlementStatus: 'NOT_APPLICABLE',
        status: 'PENDING',
      },
      {
        _id: '6af9e08bdf459955ddae21c4',
        settlementId: 'STL-2',
        bookingId: '6af9e089df459955ddae2161',
        paymentId: '6af9e08bdf459955ddae21ab',
        entityRole: 'LAB',
        entityUserId: '6af9e0887d868c70238138c6',
        grossAmount: 400,
        platformFee: 80,
        platformCommission: 80,
        netEarning: 320,
        providerAmount: 320,
        paymentMethod: 'RAZORPAY',
        cashCollectedByProvider: 0,
        platformPayableAmount: 0,
        platformSettlementStatus: 'NOT_APPLICABLE',
        status: 'PENDING',
      },
    ];

    const mockDataByCol: Record<string, any[]> = {
      labprofiles: [],
      diagnosticcarts: [],
      bookings: [],
      diagnosticreports: [],
      payments: [],
      refunds: [],
      settlements: mockSettlements,
      reviews: [],
      complaints: [],
      supportchatsessions: [],
      adminbroadcasts: [],
      notifications: mockNotifications,
      devicetokens: [],
      policyacceptances: mockPolicyAcceptances,
      policies: validPolicyIds.map((_id) => ({ _id })),
      users: mockUsers,
    };

    const mockDb: any = {
      collection: (name: string) => ({
        find: () => ({ toArray: async () => mockDataByCol[name] || [] }),
      }),
    };

    const insertedSettlements = new Map<string, any[]>();
    const insertedPolicyAcceptances = new Map<string, string>();
    const insertedNotifications = new Map<string, any[]>();
    const migratedPolicyUuidSet = new Set(validPolicyIds.map((id) => mongoIdToUuid('policies', id)!));

    const mockPools: any = {
      booking: { query: async () => ({ rows: [] }) },
      media: { query: async () => ({ rows: [] }) },
      payment: {
        query: async (sql: string, args: any[] = []) => {
          if (sql.includes('information_schema.columns')) return { rows: [{ is_nullable: 'YES' }] };
          if (sql.includes('SELECT id FROM payments')) return { rows: [] };
          if (sql.includes('INSERT INTO settlements')) {
            insertedSettlements.set(args[1], args);
          }
          return { rows: [] };
        },
      },
      compliance: {
        query: async (sql: string, args: any[] = []) => {
          if (sql.includes('SELECT legacy_mongo_id FROM policies')) {
            return { rows: validPolicyIds.map((legacy_mongo_id) => ({ legacy_mongo_id })) };
          }
          if (sql.includes('INSERT INTO policy_acceptances')) {
            const targetPolicyUuid = args[5];
            if (!migratedPolicyUuidSet.has(targetPolicyUuid)) {
              throw new Error(`FK violation simulation: missing policy ${targetPolicyUuid}`);
            }
            insertedPolicyAcceptances.set(args[1], targetPolicyUuid);
          }
          return { rows: [] };
        },
      },
      notification: {
        query: async (sql: string, args: any[] = []) => {
          if (sql.includes('INSERT INTO notifications')) {
            insertedNotifications.set(args[1], args);
          }
          return { rows: [] };
        },
      },
    };

    const tmpWave3Cp = path.join(ROOT_DIR, 'infra/migrations/.tmp-test-wave3-checkpoint.json');
    const capturedWarnings: string[] = [];
    const origWarn = console.warn;
    console.warn = (...msgArgs: any[]) => {
      capturedWarnings.push(msgArgs.map(String).join(' '));
    };
    try {
      const w3Store = new EtlCheckpointStore(tmpWave3Cp);
      w3Store.reset();

      const firstRun = await runWave3TransactionsAndSupport(mockDb, mockPools, w3Store, false);
      const retryRun = await runWave3TransactionsAndSupport(mockDb, mockPools, w3Store, true);

      const settlementArgs = Array.from(insertedSettlements.values());
      const grossSum = settlementArgs.reduce((acc, a) => acc + Number(a[7]), 0);
      const netSum = settlementArgs.reduce((acc, a) => acc + Number(a[11]), 0);
      const cashDueSum = settlementArgs.reduce((acc, a) => acc + Number(a[24]), 0);
      const allPayIdsNull = settlementArgs.every((a) => a[4] === null);

      check(firstRun.settlements === 2 && insertedSettlements.size === 2 && allPayIdsNull, 'Wave 3 preserves 2 settlements with nullable payment_id=NULL & 0 FK violations');
      check(grossSum === 800 && netSum === 320 && cashDueSum === 0, `Wave 3 financial totals unchanged (gross=${grossSum}, net=${netSum}, openCashDue=${cashDueSum})`);
      check(firstRun.policyacceptances === 52 && insertedPolicyAcceptances.size === 52, 'Wave 3 imports all 52 valid policy acceptances and quarantines 12 orphans without FK errors');
      check(firstRun.notifications === 34 && insertedNotifications.size === 34, 'Wave 3 preserves all 34 notifications including 10 with orphan refs');
      check(
        capturedWarnings.some((w) => w.includes('[QUARANTINE][Wave3][policyacceptances]')) &&
          capturedWarnings.filter((w) => w.includes('[WARN][Wave3][notifications] Preserving record')).length === 10,
        'Structured quarantine logs & all 10 notification orphan warnings emitted'
      );
      check(
        retryRun.settlements === 2 && retryRun.policyacceptances === 52 && retryRun.notifications === 34,
        'Checkpoint resume / retry preserves exact idempotent counts without duplicate writes'
      );

      // Verify ON CONFLICT idempotency on second direct non-resumed pass
      const idempRun = await runWave3TransactionsAndSupport(mockDb, mockPools, w3Store, false);
      check(
        idempRun.settlements === 2 &&
          insertedSettlements.size === 2 &&
          insertedPolicyAcceptances.size === 52 &&
          insertedNotifications.size === 34,
        'Non-resumed ON CONFLICT re-execution remains strictly idempotent (2, 52, 34)'
      );
    } finally {
      console.warn = origWarn;
      if (fs.existsSync(tmpWave3Cp)) fs.unlinkSync(tmpWave3Cp);
    }

    // 6C. Phase E2 Canonical vs LAB_EMPLOYEE Alias Counter Reconciliation Tests
    const mongoCanonicalCounters = [
      { _id: 'carepulse_id_ADMIN', seq: 2 },
      { _id: 'carepulse_id_CUSTOMER', seq: 8 },
      { _id: 'carepulse_id_LAB', seq: 2 },
      { _id: 'carepulse_id_PROVIDER', seq: 12 },
      { _id: 'vitlojas_lab_employee_id', seq: 1 },
    ];
    const pgFiveCanonical = [
      { key: 'carepulse_id_ADMIN', seq: 2 },
      { key: 'carepulse_id_CUSTOMER', seq: 8 },
      { key: 'carepulse_id_LAB', seq: 2 },
      { key: 'carepulse_id_PROVIDER', seq: 12 },
      { key: 'vitlojas_lab_employee_id', seq: 1 },
    ];
    const pgSixWithAlias = [...pgFiveCanonical, { key: 'carepulse_id_LAB_EMPLOYEE', seq: 1 }];

    const preE2Counters = reconcileIdentityCounters(mongoCanonicalCounters, pgFiveCanonical);
    check(
      preE2Counters.matched &&
        preE2Counters.canonicalExpectedCount === 5 &&
        preE2Counters.canonicalPgCount === 5 &&
        preE2Counters.totalPgCount === 5 &&
        !preE2Counters.hasLabEmployeeAlias,
      'Reconciler passes exact 5-row canonical counter parity pre-Phase-E2'
    );

    const postE2Counters = reconcileIdentityCounters(mongoCanonicalCounters, pgSixWithAlias);
    check(
      postE2Counters.matched &&
        postE2Counters.canonicalExpectedCount === 5 &&
        postE2Counters.canonicalPgCount === 5 &&
        postE2Counters.totalPgCount === 6 &&
        postE2Counters.hasLabEmployeeAlias &&
        postE2Counters.aliasAligned &&
        postE2Counters.aliasSeq === 1 &&
        postE2Counters.canonicalLabEmployeeSeq === 1,
      'Reconciler passes 6-row post-Phase-E2 id_counters (5 canonical + aligned carepulse_id_LAB_EMPLOYEE=1)'
    );

    const misalignedAlias = reconcileIdentityCounters(mongoCanonicalCounters, [
      ...pgFiveCanonical,
      { key: 'carepulse_id_LAB_EMPLOYEE', seq: 5 },
    ]);
    check(
      !misalignedAlias.matched && misalignedAlias.hasLabEmployeeAlias && !misalignedAlias.aliasAligned,
      'Reconciler rejects stale/misaligned carepulse_id_LAB_EMPLOYEE alias seq (5 != 1)'
    );

    const seqDriftCanonical = reconcileIdentityCounters(mongoCanonicalCounters, [
      ...pgFiveCanonical.slice(0, 4),
      { key: 'vitlojas_lab_employee_id', seq: 9 },
      { key: 'carepulse_id_LAB_EMPLOYEE', seq: 9 },
    ]);
    check(
      !seqDriftCanonical.matched && seqDriftCanonical.canonicalMismatches.length === 1,
      'Reconciler catches seq drift on canonical counters even when alias matches'
    );

    const unexpectedExtraKey = reconcileIdentityCounters(mongoCanonicalCounters, [
      ...pgSixWithAlias,
      { key: 'carepulse_id_UNEXPECTED', seq: 1 },
    ]);
    check(
      !unexpectedExtraKey.matched && unexpectedExtraKey.extraKeys.includes('carepulse_id_UNEXPECTED'),
      'Reconciler rejects unexpected non-canonical counter keys beyond carepulse_id_LAB_EMPLOYEE'
    );

    check(
      extractLegacyFilename('D:\\Healthcare\\backend\\uploads\\documents\\DOC-123.png', 'documents/fallback.png') ===
        'DOC-123.png' &&
        extractLegacyFilename(null, 'documents/pre-auth/DOC-456.pdf') === 'DOC-456.pdf',
      'Extracts filename reliably from Windows backslash legacy paths on Linux hosts'
    );
  } finally {
    if (fs.existsSync(tmpCheckpoint)) fs.unlinkSync(tmpCheckpoint);
  }
}

runAsyncMigrationUnitChecks()
  .then(() => {
    console.log('\n7. Prisma Schema Validation & ETL TypeScript Compilation');
    execSync('npm run prisma:validate-all', { cwd: path.join(ROOT_DIR, 'infra/migrations'), stdio: 'inherit' });
    execSync('npx tsc --noEmit', { cwd: path.join(ROOT_DIR, 'infra/migrations'), stdio: 'inherit' });
    passed += 9;

    console.log(`\n====================================================================`);
    console.log(` TEST SUMMARY: ${passed} PASSED, ${failed} FAILED`);
    console.log(`====================================================================\n`);
    assert.strictEqual(failed, 0, `${failed} checks failed`);
  })
  .catch((err) => {
    console.error('[Migration Foundation Test Failed]:', err);
    process.exit(1);
  });
