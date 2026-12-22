import { MongoClient } from 'mongodb';
import { Pool } from 'pg';
import path from 'path';
import dotenv from 'dotenv';
import { toDecimalString } from './lib/idMapper';
import { closeAllDomainPools, openAllDomainPools } from './lib/pgPools';
import { scanLocalUploads } from './migrateUploadsToS3';

dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../backend/.env') });

interface PgCheckTarget {
  dbName: string;
  poolKey: 'identity' | 'directory' | 'catalog' | 'booking' | 'payment' | 'media' | 'notification' | 'compliance';
  tables: Array<{ table: string; mongoCollection: string }>;
}

const TARGET_DBS: PgCheckTarget[] = [
  {
    dbName: 'db_identity',
    poolKey: 'identity',
    tables: [
      { table: 'users', mongoCollection: 'users' },
      { table: 'id_counters', mongoCollection: 'counters' },
      { table: 'invites', mongoCollection: 'invites' },
      { table: 'audit_logs', mongoCollection: 'auditlogs' },
    ],
  },
  {
    dbName: 'db_directory',
    poolKey: 'directory',
    tables: [
      { table: 'customer_profiles', mongoCollection: 'customerprofiles' },
      { table: 'provider_profiles', mongoCollection: 'providerprofiles' },
      { table: 'lab_profiles', mongoCollection: 'labprofiles' },
      { table: 'clinic_profiles', mongoCollection: 'clinicprofiles' },
      { table: 'provider_team_members', mongoCollection: 'providerteammembers' },
      { table: 'diagnostic_employees', mongoCollection: 'diagnosticemployees' },
    ],
  },
  {
    dbName: 'db_catalog',
    poolKey: 'catalog',
    tables: [
      { table: 'service_categories', mongoCollection: 'servicecategories' },
      { table: 'services', mongoCollection: 'services' },
      { table: 'global_pricing_rules', mongoCollection: 'globalpricingrules' },
      { table: 'category_pricing_configs', mongoCollection: 'categorypricingconfigs' },
      { table: 'pricing_audit_logs', mongoCollection: 'pricingauditlogs' },
      { table: 'coupons', mongoCollection: 'coupons' },
    ],
  },
  {
    dbName: 'db_booking',
    poolKey: 'booking',
    tables: [
      { table: 'diagnostic_carts', mongoCollection: 'diagnosticcarts' },
      { table: 'bookings', mongoCollection: 'bookings' },
      { table: 'reviews', mongoCollection: 'reviews' },
    ],
  },
  {
    dbName: 'db_payment',
    poolKey: 'payment',
    tables: [
      { table: 'payments', mongoCollection: 'payments' },
      { table: 'refunds', mongoCollection: 'refunds' },
      { table: 'settlements', mongoCollection: 'settlements' },
      { table: 'cancellation_policies', mongoCollection: 'cancellationpolicies' },
    ],
  },
  {
    dbName: 'db_media',
    poolKey: 'media',
    tables: [
      { table: 'documents', mongoCollection: 'documents' },
      { table: 'diagnostic_reports', mongoCollection: 'diagnosticreports' },
    ],
  },
  {
    dbName: 'db_notification',
    poolKey: 'notification',
    tables: [
      { table: 'notifications', mongoCollection: 'notifications' },
      { table: 'device_tokens', mongoCollection: 'devicetokens' },
      { table: 'admin_broadcasts', mongoCollection: 'adminbroadcasts' },
    ],
  },
  {
    dbName: 'db_compliance',
    poolKey: 'compliance',
    tables: [
      { table: 'policies', mongoCollection: 'policies' },
      { table: 'policy_acceptances', mongoCollection: 'policyacceptances' },
      { table: 'complaints', mongoCollection: 'complaints' },
      { table: 'support_chat_sessions', mongoCollection: 'supportchatsessions' },
    ],
  },
];

export interface FinancialMetricsSnapshot {
  bookingsTotalAmount: string;
  bookingsPlatformCommission: string;
  bookingsProviderAmount: string;
  paymentsTotalAmount: string;
  paymentsPaidAmount: string;
  refundsTotalAmount: string;
  settlementsGrossAmount: string;
  settlementsNetEarning: string;
  settlementsPlatformPayable: string;
  settlementsOpenCashDue: string;
}

export interface FinancialMismatch {
  metric: keyof FinancialMetricsSnapshot;
  mongoValue: string;
  postgresValue: string;
  delta: string;
}

export function compareFinancialTotals(
  mongo: FinancialMetricsSnapshot,
  pg: FinancialMetricsSnapshot
): { matched: boolean; mismatches: FinancialMismatch[] } {
  const keys = Object.keys(mongo) as Array<keyof FinancialMetricsSnapshot>;
  const mismatches: FinancialMismatch[] = [];

  for (const key of keys) {
    const mCents = Math.round(Number(mongo[key] || 0) * 100);
    const pCents = Math.round(Number(pg[key] || 0) * 100);
    if (mCents !== pCents) {
      mismatches.push({
        metric: key,
        mongoValue: toDecimalString(mCents / 100),
        postgresValue: toDecimalString(pCents / 100),
        delta: toDecimalString((pCents - mCents) / 100),
      });
    }
  }

  return { matched: mismatches.length === 0, mismatches };
}

export const LAB_EMPLOYEE_COUNTER_ALIAS_KEY = 'carepulse_id_LAB_EMPLOYEE';
export const CANONICAL_LAB_EMPLOYEE_COUNTER_KEY = 'vitlojas_lab_employee_id';

export interface CounterReconciliationResult {
  matched: boolean;
  canonicalExpectedCount: number;
  canonicalPgCount: number;
  totalPgCount: number;
  hasLabEmployeeAlias: boolean;
  aliasAligned: boolean;
  aliasSeq: number | null;
  canonicalLabEmployeeSeq: number | null;
  canonicalMismatches: Array<{ key: string; mongoSeq: number; pgSeq: number | null }>;
  extraKeys: string[];
}

export function reconcileIdentityCounters(
  mongoCounters: Array<{ _id?: unknown; seq?: unknown }>,
  pgCounters: Array<{ key?: unknown; seq?: unknown }>
): CounterReconciliationResult {
  const mongoMap = new Map<string, number>();
  for (const row of mongoCounters) {
    if (row._id !== undefined && row._id !== null) {
      mongoMap.set(String(row._id), Number(row.seq ?? 0));
    }
  }

  const pgMap = new Map<string, number>();
  for (const row of pgCounters) {
    if (row.key !== undefined && row.key !== null) {
      pgMap.set(String(row.key), Number(row.seq ?? 0));
    }
  }

  const hasLabEmployeeAlias = pgMap.has(LAB_EMPLOYEE_COUNTER_ALIAS_KEY) && !mongoMap.has(LAB_EMPLOYEE_COUNTER_ALIAS_KEY);
  const aliasSeq = hasLabEmployeeAlias ? pgMap.get(LAB_EMPLOYEE_COUNTER_ALIAS_KEY)! : null;
  const canonicalLabEmployeeSeq = pgMap.has(CANONICAL_LAB_EMPLOYEE_COUNTER_KEY)
    ? pgMap.get(CANONICAL_LAB_EMPLOYEE_COUNTER_KEY)!
    : null;
  const aliasAligned = hasLabEmployeeAlias
    ? aliasSeq !== null && canonicalLabEmployeeSeq !== null && aliasSeq === canonicalLabEmployeeSeq
    : true;

  const canonicalMismatches: Array<{ key: string; mongoSeq: number; pgSeq: number | null }> = [];
  for (const [key, mongoSeq] of mongoMap.entries()) {
    const pgSeq = pgMap.has(key) ? pgMap.get(key)! : null;
    if (pgSeq === null || pgSeq !== mongoSeq) {
      canonicalMismatches.push({ key, mongoSeq, pgSeq });
    }
  }

  const extraKeys: string[] = [];
  for (const pgKey of pgMap.keys()) {
    if (!mongoMap.has(pgKey) && pgKey !== LAB_EMPLOYEE_COUNTER_ALIAS_KEY) {
      extraKeys.push(pgKey);
    }
  }

  const canonicalExpectedCount = mongoMap.size;
  const canonicalPgCount = pgMap.size - (hasLabEmployeeAlias ? 1 : 0);
  const matched =
    canonicalExpectedCount === canonicalPgCount &&
    canonicalMismatches.length === 0 &&
    extraKeys.length === 0 &&
    aliasAligned;

  return {
    matched,
    canonicalExpectedCount,
    canonicalPgCount,
    totalPgCount: pgMap.size,
    hasLabEmployeeAlias,
    aliasAligned,
    aliasSeq,
    canonicalLabEmployeeSeq,
    canonicalMismatches,
    extraKeys,
  };
}

export function computeValidPolicyAcceptanceParity(
  acceptances: Array<{ _id?: unknown; policyId?: unknown }>,
  existingPolicyIds: Set<string>
): { totalRaw: number; validFkCount: number; quarantinedOrphanCount: number; quarantinedIds: string[] } {
  const quarantinedIds: string[] = [];
  for (const pa of acceptances) {
    const pid = pa.policyId ? String(pa.policyId) : '';
    if (!pid || !existingPolicyIds.has(pid)) {
      quarantinedIds.push(String(pa._id || ''));
    }
  }
  return {
    totalRaw: acceptances.length,
    validFkCount: acceptances.length - quarantinedIds.length,
    quarantinedOrphanCount: quarantinedIds.length,
    quarantinedIds,
  };
}

export async function runReconciliation() {
  const baselineOnly = process.argv.includes('--baseline-only');
  const mongoUri = process.env.MONGODB_URI;
  if (!mongoUri) {
    throw new Error('MONGODB_URI is required for database reconciliation.');
  }

  const mongoClient = new MongoClient(mongoUri, { serverSelectionTimeoutMS: 10000 });
  await mongoClient.connect();
  const mongoDb = mongoClient.db();

  console.log('=== Vitlojas Database Integrity & Exact Financial SUM() Reconciliation ===');
  console.log(`Mode: ${baselineOnly ? 'MONGODB READ-ONLY BASELINE' : 'FULL 33-COLLECTION + NUMERIC(12,2) SUM PARITY'}`);

  const rootDir = path.resolve(__dirname, '../../../');
  const uploads = scanLocalUploads(rootDir);
  console.log(
    `\n[Media Audit] Local Disk Documents: ${uploads.filter((u) => u.category === 'document').length}, Reports: ${uploads.filter((u) => u.category === 'report').length}, Invalid Magic Bytes: ${uploads.filter((u) => !u.magicBytesValid).length}`
  );

  const countMismatches: Array<{ dbName: string; table: string; mongoCount: number; pgCount: number }> = [];
  const pools = baselineOnly ? null : openAllDomainPools();

  // Compute valid-FK parity for policyacceptances and orphan warning telemetry for notifications
  const [rawPolAcceptances, existingPolicyDocs, notifDocs, validUserDocs, validBookingDocs] = await Promise.all([
    mongoDb.collection('policyacceptances').find({}, { projection: { _id: 1, policyId: 1 } }).toArray(),
    mongoDb.collection('policies').find({}, { projection: { _id: 1 } }).toArray(),
    mongoDb.collection('notifications').find({}, { projection: { _id: 1, userId: 1, bookingId: 1 } }).toArray(),
    mongoDb.collection('users').find({}, { projection: { _id: 1 } }).toArray(),
    mongoDb.collection('bookings').find({}, { projection: { _id: 1 } }).toArray(),
  ]);
  const validPolicyIdSet = new Set(existingPolicyDocs.map((p) => p._id.toString()));
  const polAccParity = computeValidPolicyAcceptanceParity(rawPolAcceptances, validPolicyIdSet);

  const validUserIdSet = new Set(validUserDocs.map((u) => u._id.toString()));
  const validBookingIdSet = new Set(validBookingDocs.map((b) => b._id.toString()));
  const orphanNotificationsCount = notifDocs.filter(
    (n) => (n.userId && !validUserIdSet.has(n.userId.toString())) || (n.bookingId && !validBookingIdSet.has(n.bookingId.toString()))
  ).length;

  try {
    for (const target of TARGET_DBS) {
      const pgPool: Pool | null = pools ? pools[target.poolKey] : null;
      console.log(`\n--- Database: ${target.dbName} ---`);
      for (const tbl of target.tables) {
        const rawMongoCount = await mongoDb.collection(tbl.mongoCollection).countDocuments();
        const isPolAcc = tbl.mongoCollection === 'policyacceptances';
        const expectedMongoCount = isPolAcc ? polAccParity.validFkCount : rawMongoCount;
        const extraLabel = isPolAcc
          ? ` (rawMongo=${polAccParity.totalRaw}, quarantinedOrphanPolicyRefs=${polAccParity.quarantinedOrphanCount})`
          : tbl.mongoCollection === 'notifications' && orphanNotificationsCount > 0
            ? ` [WARNING: ${orphanNotificationsCount} preserved record(s) carry orphan user/booking refs]`
            : '';

        if (baselineOnly || !pgPool) {
          console.log(
            `  [BASELINE] ${tbl.mongoCollection} -> ${target.dbName}.${tbl.table}: ExpectedValid=${expectedMongoCount}${extraLabel}`
          );
        } else if (tbl.mongoCollection === 'counters' && tbl.table === 'id_counters') {
          const [mongoCounterDocs, pgCounterRes] = await Promise.all([
            mongoDb.collection('counters').find({}, { projection: { _id: 1, seq: 1 } }).toArray(),
            pgPool.query(`SELECT key, seq FROM id_counters ORDER BY key`),
          ]);
          const counterCheck = reconcileIdentityCounters(mongoCounterDocs, pgCounterRes.rows);
          if (!counterCheck.matched) {
            countMismatches.push({
              dbName: target.dbName,
              table: tbl.table,
              mongoCount: counterCheck.canonicalExpectedCount,
              pgCount: counterCheck.canonicalPgCount,
            });
          }
          const aliasNote = counterCheck.hasLabEmployeeAlias
            ? ` [PG_total=${counterCheck.totalPgCount}, alias ${LAB_EMPLOYEE_COUNTER_ALIAS_KEY}=${counterCheck.aliasSeq} vs ${CANONICAL_LAB_EMPLOYEE_COUNTER_KEY}=${counterCheck.canonicalLabEmployeeSeq}, aliasAligned=${counterCheck.aliasAligned}]`
            : '';
          const mismatchNote =
            counterCheck.canonicalMismatches.length > 0 || counterCheck.extraKeys.length > 0
              ? ` mismatches=${JSON.stringify(counterCheck.canonicalMismatches)} extraKeys=${JSON.stringify(counterCheck.extraKeys)}`
              : '';
          console.log(
            `  [${counterCheck.matched ? 'MATCH' : 'DIFF'}] counters (ExpectedCanonical=${counterCheck.canonicalExpectedCount}) vs id_counters (PG_canonical=${counterCheck.canonicalPgCount}${aliasNote})${mismatchNote}`
          );
        } else {
          const res = await pgPool.query(`SELECT COUNT(*)::int AS cnt FROM ${tbl.table}`);
          const pgCount = res.rows[0]?.cnt ?? 0;
          const match = expectedMongoCount === pgCount;
          if (!match) {
            countMismatches.push({ dbName: target.dbName, table: tbl.table, mongoCount: expectedMongoCount, pgCount });
          }
          console.log(
            `  [${match ? 'MATCH' : 'DIFF'}] ${tbl.mongoCollection} (Expected=${expectedMongoCount}${extraLabel}) vs ${tbl.table} (PG=${pgCount})`
          );
        }
      }
    }

    const activeOtpCount = await mongoDb.collection('authotps').countDocuments();
    console.log(`\n  [EPHEMERAL] authotps (Mongo=${activeOtpCount}) -> Redis TTL store (not migrated to SQL)`);

    // Mongo Financial Aggregations
    const [bAgg, pAgg, pPaidAgg, rAgg, sAgg, sOpenCashAgg] = await Promise.all([
      mongoDb
        .collection('bookings')
        .aggregate([
          {
            $group: {
              _id: null,
              total: { $sum: { $ifNull: ['$pricing.totalAmount', 0] } },
              commission: { $sum: { $ifNull: ['$pricing.platformCommission', { $ifNull: ['$pricing.platformFee', 0] }] } },
              provider: { $sum: { $ifNull: ['$pricing.providerAmount', 0] } },
            },
          },
        ])
        .toArray(),
      mongoDb.collection('payments').aggregate([{ $group: { _id: null, total: { $sum: { $ifNull: ['$amount', 0] } } } }]).toArray(),
      mongoDb
        .collection('payments')
        .aggregate([{ $match: { status: 'PAID' } }, { $group: { _id: null, total: { $sum: { $ifNull: ['$amount', 0] } } } }])
        .toArray(),
      mongoDb.collection('refunds').aggregate([{ $group: { _id: null, total: { $sum: { $ifNull: ['$amount', 0] } } } }]).toArray(),
      mongoDb
        .collection('settlements')
        .aggregate([
          {
            $group: {
              _id: null,
              gross: { $sum: { $ifNull: ['$grossAmount', 0] } },
              net: { $sum: { $ifNull: ['$netEarning', 0] } },
              due: { $sum: { $ifNull: ['$platformPayableAmount', 0] } },
            },
          },
        ])
        .toArray(),
      mongoDb
        .collection('settlements')
        .aggregate([
          { $match: { platformSettlementStatus: { $in: ['DUE', 'OVERDUE'] } } },
          { $group: { _id: null, due: { $sum: { $ifNull: ['$platformPayableAmount', 0] } } } },
        ])
        .toArray(),
    ]);

    const mongoMetrics: FinancialMetricsSnapshot = {
      bookingsTotalAmount: toDecimalString(bAgg[0]?.total || 0),
      bookingsPlatformCommission: toDecimalString(bAgg[0]?.commission || 0),
      bookingsProviderAmount: toDecimalString(bAgg[0]?.provider || 0),
      paymentsTotalAmount: toDecimalString(pAgg[0]?.total || 0),
      paymentsPaidAmount: toDecimalString(pPaidAgg[0]?.total || 0),
      refundsTotalAmount: toDecimalString(rAgg[0]?.total || 0),
      settlementsGrossAmount: toDecimalString(sAgg[0]?.gross || 0),
      settlementsNetEarning: toDecimalString(sAgg[0]?.net || 0),
      settlementsPlatformPayable: toDecimalString(sAgg[0]?.due || 0),
      settlementsOpenCashDue: toDecimalString(sOpenCashAgg[0]?.due || 0),
    };

    console.log('\n[MongoDB Financial Totals (INR)]', JSON.stringify(mongoMetrics, null, 2));

    if (!baselineOnly && pools) {
      const [pgBook, pgPay, pgPayPaid, pgRef, pgSet, pgSetOpen, orphanRefunds] = await Promise.all([
        pools.booking.query(
          `SELECT COALESCE(SUM(total_amount),0)::numeric(12,2)::text AS total,
                  COALESCE(SUM(platform_commission),0)::numeric(12,2)::text AS commission,
                  COALESCE(SUM(provider_amount),0)::numeric(12,2)::text AS provider
           FROM bookings`
        ),
        pools.payment.query(`SELECT COALESCE(SUM(amount),0)::numeric(12,2)::text AS total FROM payments`),
        pools.payment.query(`SELECT COALESCE(SUM(amount),0)::numeric(12,2)::text AS total FROM payments WHERE status = 'PAID'`),
        pools.payment.query(`SELECT COALESCE(SUM(amount),0)::numeric(12,2)::text AS total FROM refunds`),
        pools.payment.query(
          `SELECT COALESCE(SUM(gross_amount),0)::numeric(12,2)::text AS gross,
                  COALESCE(SUM(net_earning),0)::numeric(12,2)::text AS net,
                  COALESCE(SUM(platform_payable_amount),0)::numeric(12,2)::text AS due
           FROM settlements`
        ),
        pools.payment.query(
          `SELECT COALESCE(SUM(platform_payable_amount),0)::numeric(12,2)::text AS due
           FROM settlements WHERE platform_settlement_status IN ('DUE', 'OVERDUE')`
        ),
        pools.payment.query(
          `SELECT COUNT(*)::int AS cnt FROM refunds r LEFT JOIN payments p ON r.payment_id = p.id WHERE p.id IS NULL`
        ),
      ]);

      const pgMetrics: FinancialMetricsSnapshot = {
        bookingsTotalAmount: toDecimalString(pgBook.rows[0]?.total || 0),
        bookingsPlatformCommission: toDecimalString(pgBook.rows[0]?.commission || 0),
        bookingsProviderAmount: toDecimalString(pgBook.rows[0]?.provider || 0),
        paymentsTotalAmount: toDecimalString(pgPay.rows[0]?.total || 0),
        paymentsPaidAmount: toDecimalString(pgPayPaid.rows[0]?.total || 0),
        refundsTotalAmount: toDecimalString(pgRef.rows[0]?.total || 0),
        settlementsGrossAmount: toDecimalString(pgSet.rows[0]?.gross || 0),
        settlementsNetEarning: toDecimalString(pgSet.rows[0]?.net || 0),
        settlementsPlatformPayable: toDecimalString(pgSet.rows[0]?.due || 0),
        settlementsOpenCashDue: toDecimalString(pgSetOpen.rows[0]?.due || 0),
      };

      const comparison = compareFinancialTotals(mongoMetrics, pgMetrics);
      const orphanCount = Number(orphanRefunds.rows[0]?.cnt || 0);

      console.log('\n[PostgreSQL Financial Totals (INR)]', JSON.stringify(pgMetrics, null, 2));
      console.log('[Financial SUM Parity Check]', comparison.matched ? 'EXACT MATCH (₹0.00 variance)' : JSON.stringify(comparison.mismatches, null, 2));
      console.log(`[Referential Integrity] Orphan refunds=${orphanCount}`);

      if (countMismatches.length > 0 || !comparison.matched || orphanCount > 0) {
        const mismatchReport = {
          countMismatches,
          financialMismatches: comparison.mismatches,
          orphanRefunds: orphanCount,
        };
        throw new Error(`Reconciliation failed:\n${JSON.stringify(mismatchReport, null, 2)}`);
      }
    }
  } finally {
    if (pools) await closeAllDomainPools(pools);
    await mongoClient.close();
  }
}

if (require.main === module) {
  runReconciliation()
    .then(() => {
      console.log('\n[RECONCILIATION PASSED]');
      process.exit(0);
    })
    .catch((err) => {
      console.error('[Reconciliation Error]:', err?.message || err);
      process.exit(1);
    });
}
