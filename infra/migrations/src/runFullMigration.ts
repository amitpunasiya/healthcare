import { Db, MongoClient } from 'mongodb';
import path from 'path';
import dotenv from 'dotenv';
import { EtlCheckpointStore } from './lib/etlCheckpoint';
import { mongoIdToUuid, resolveCanonicalLabIds, toDecimalString } from './lib/idMapper';
import { closeAllDomainPools, openAllDomainPools } from './lib/pgPools';
import { COLLECTION_MIGRATION_INVENTORY } from './lib/schemaMapping';
import { scanLocalUploads } from './migrateUploadsToS3';
import { runWave1CatalogAndAuth } from './waves/wave1CatalogAuth';
import { runWave2ProfilesAndMedia } from './waves/wave2ProfilesMedia';
import { runWave3TransactionsAndSupport } from './waves/wave3Transactions';

dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../backend/.env') });

interface DryRunAuditReport {
  timestamp: string;
  mongoConnected: boolean;
  collections: Record<string, number>;
  financialSummary: {
    bookingsTotalAmount: string;
    paymentsTotalAmount: string;
    refundsTotalAmount: string;
    settlementsNetEarning: string;
    settlementsPlatformPayable: string;
  };
  anomalies: {
    mixedLabIdsNormalized: number;
    unresolvedLabRefs: number;
    bookingsMissingCustomer: number;
    documentsWithoutUser: number;
  };
  uploadsAudit: {
    documentsCount: number;
    reportsCount: number;
    invalidMagicBytesCount: number;
  };
}

export async function buildMongoDryRunAudit(mongoUri: string): Promise<DryRunAuditReport> {
  const client = new MongoClient(mongoUri, { serverSelectionTimeoutMS: 10000 });
  await client.connect();

  try {
    const db = client.db();
    const collections: Record<string, number> = {};

    for (const spec of COLLECTION_MIGRATION_INVENTORY) {
      collections[spec.mongoCollection] = await db.collection(spec.mongoCollection).countDocuments();
    }

    const labProfiles = await db.collection('labprofiles').find({}, { projection: { _id: 1, userId: 1 } }).toArray();
    const labByProfileId = new Map<string, { profileMongoId: string; userMongoId: string }>();
    const labByUserId = new Map<string, { profileMongoId: string; userMongoId: string }>();

    for (const lp of labProfiles) {
      const entry = { profileMongoId: lp._id.toString(), userMongoId: lp.userId?.toString() || '' };
      labByProfileId.set(entry.profileMongoId.toLowerCase(), entry);
      if (entry.userMongoId) labByUserId.set(entry.userMongoId.toLowerCase(), entry);
    }

    let mixedLabIdsNormalized = 0;
    let unresolvedLabRefs = 0;
    let bookingsMissingCustomer = 0;
    let bookingsTotal = 0;

    const bookingCursor = db.collection('bookings').find(
      {},
      { projection: { _id: 1, customerId: 1, labId: 1, 'pricing.totalAmount': 1 } }
    );
    for await (const b of bookingCursor) {
      if (!b.customerId) bookingsMissingCustomer++;
      if (b.labId) {
        const res = resolveCanonicalLabIds(b.labId.toString(), labByProfileId, labByUserId);
        if (res.resolutionNote === 'NORMALIZED_FROM_USER_ID') mixedLabIdsNormalized++;
        if (res.resolutionNote === 'UNRESOLVED_ORPHAN_LAB_REF') unresolvedLabRefs++;
      }
      bookingsTotal += Number(b.pricing?.totalAmount || 0);
    }

    const [paymentAgg, refundAgg, settlementAgg, docsWithoutUser] = await Promise.all([
      db.collection('payments').aggregate([{ $group: { _id: null, sum: { $sum: '$amount' } } }]).toArray(),
      db.collection('refunds').aggregate([{ $group: { _id: null, sum: { $sum: '$amount' } } }]).toArray(),
      db.collection('settlements').aggregate([
        {
          $group: {
            _id: null,
            netSum: { $sum: '$netEarning' },
            payableSum: { $sum: '$platformPayableAmount' },
          },
        },
      ]).toArray(),
      db.collection('documents').countDocuments({ $or: [{ userId: null }, { userId: { $exists: false } }] }),
    ]);

    const rootDir = path.resolve(__dirname, '../../../');
    const uploads = scanLocalUploads(rootDir);

    return {
      timestamp: new Date().toISOString(),
      mongoConnected: true,
      collections,
      financialSummary: {
        bookingsTotalAmount: toDecimalString(bookingsTotal),
        paymentsTotalAmount: toDecimalString(paymentAgg[0]?.sum || 0),
        refundsTotalAmount: toDecimalString(refundAgg[0]?.sum || 0),
        settlementsNetEarning: toDecimalString(settlementAgg[0]?.netSum || 0),
        settlementsPlatformPayable: toDecimalString(settlementAgg[0]?.payableSum || 0),
      },
      anomalies: {
        mixedLabIdsNormalized,
        unresolvedLabRefs,
        bookingsMissingCustomer,
        documentsWithoutUser: docsWithoutUser,
      },
      uploadsAudit: {
        documentsCount: uploads.filter((u) => u.category === 'document').length,
        reportsCount: uploads.filter((u) => u.category === 'report').length,
        invalidMagicBytesCount: uploads.filter((u) => !u.magicBytesValid).length,
      },
    };
  } finally {
    await client.close();
  }
}

export async function runStagedEtl(
  db: Db,
  opts: {
    wave?: '1' | '2' | '3' | 'all';
    resume?: boolean;
    resetCheckpoint?: boolean;
    checkpointPath?: string;
  } = {}
): Promise<Record<string, number>> {
  const wave = opts.wave || 'all';
  const resume = opts.resume !== false;
  const checkpoint = new EtlCheckpointStore(opts.checkpointPath);
  if (opts.resetCheckpoint) {
    checkpoint.reset();
  }

  const rootDir = path.resolve(__dirname, '../../../');
  const uploads = scanLocalUploads(rootDir);
  const checksumsByBasename = new Map<string, { sha256: string; s3Key: string; bucket: string }>();
  for (const u of uploads) {
    checksumsByBasename.set(u.fileName, {
      sha256: u.sha256,
      s3Key: u.s3Key,
      bucket: u.s3Bucket,
    });
  }

  const pools = openAllDomainPools();
  const migrated: Record<string, number> = {};

  try {
    if (wave === '1' || wave === 'all') {
      console.log('\n[ETL Wave 1] Reference Catalog, Auth Core & Policies...');
      Object.assign(migrated, await runWave1CatalogAndAuth(db, pools, checkpoint, resume));
    }
    if (wave === '2' || wave === 'all') {
      console.log('\n[ETL Wave 2] Profiles, Staff/Teams, Media & Audit Logs...');
      Object.assign(migrated, await runWave2ProfilesAndMedia(db, pools, checkpoint, resume, checksumsByBasename));
    }
    if (wave === '3' || wave === 'all') {
      console.log('\n[ETL Wave 3] Bookings, Cart, Reports, Ledgers & Compliance...');
      Object.assign(migrated, await runWave3TransactionsAndSupport(db, pools, checkpoint, resume, checksumsByBasename));
    }
    return migrated;
  } finally {
    await closeAllDomainPools(pools);
  }
}

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const resume = !process.argv.includes('--no-resume');
  const resetCheckpoint = process.argv.includes('--reset-checkpoint');
  const waveArg = process.argv.find((a) => a.startsWith('--wave='))?.split('=')[1] as '1' | '2' | '3' | 'all' | undefined;

  const mongoUri = process.env.MONGODB_URI;
  if (!mongoUri) {
    throw new Error('MONGODB_URI is required in environment or backend/.env');
  }

  console.log('=== Vitlojas Staged 33-Collection MongoDB -> PostgreSQL ETL Runner ===');
  const report = await buildMongoDryRunAudit(mongoUri);
  console.log(JSON.stringify(report, null, 2));

  if (dryRun) {
    console.log('\n[DRY RUN COMPLETE] Read-only extraction & anomaly audit succeeded without modifying MongoDB or PostgreSQL.');
    return;
  }

  const mongoClient = new MongoClient(mongoUri, { serverSelectionTimeoutMS: 10000 });
  await mongoClient.connect();
  try {
    const counts = await runStagedEtl(mongoClient.db(), {
      wave: waveArg || 'all',
      resume,
      resetCheckpoint,
    });
    console.log('\n[ETL Complete] Summary:', JSON.stringify(counts, null, 2));
    console.log('Next step: run `npm run reconcile` to verify 33-collection count & exact NUMERIC(12,2) SUM() parity.');
  } finally {
    await mongoClient.close();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error('[ETL Runner Error]:', err);
    process.exit(1);
  });
}
