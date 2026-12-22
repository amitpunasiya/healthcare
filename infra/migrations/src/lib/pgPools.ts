import { Pool } from 'pg';
import { mongoIdToUuid, toDecimalString, toSafeDate } from './idMapper';

export interface DomainPgPools {
  identity: Pool;
  directory: Pool;
  catalog: Pool;
  booking: Pool;
  payment: Pool;
  media: Pool;
  notification: Pool;
  compliance: Pool;
}

export function createPoolForDb(
  dbName: string,
  roleUser: string,
  envPassKey: string,
  defaultPw: string
): Pool {
  const host = process.env.POSTGRES_HOST || '127.0.0.1';
  const port = Number(process.env.POSTGRES_PORT || 5432);
  const password = process.env[envPassKey] || defaultPw;
  return new Pool({
    host,
    port,
    database: dbName,
    user: roleUser,
    password,
    max: 10,
    connectionTimeoutMillis: 8000,
  });
}

export function openAllDomainPools(): DomainPgPools {
  return {
    identity: createPoolForDb('db_identity', 'svc_identity', 'IDENTITY_DB_PASSWORD', 'vitlojas_identity_dev_pw'),
    directory: createPoolForDb('db_directory', 'svc_directory', 'DIRECTORY_DB_PASSWORD', 'vitlojas_directory_dev_pw'),
    catalog: createPoolForDb('db_catalog', 'svc_catalog', 'CATALOG_DB_PASSWORD', 'vitlojas_catalog_dev_pw'),
    booking: createPoolForDb('db_booking', 'svc_booking', 'BOOKING_DB_PASSWORD', 'vitlojas_booking_dev_pw'),
    payment: createPoolForDb('db_payment', 'svc_payment', 'PAYMENT_DB_PASSWORD', 'vitlojas_payment_dev_pw'),
    media: createPoolForDb('db_media', 'svc_media', 'MEDIA_DB_PASSWORD', 'vitlojas_media_dev_pw'),
    notification: createPoolForDb('db_notification', 'svc_notification', 'NOTIFICATION_DB_PASSWORD', 'vitlojas_notification_dev_pw'),
    compliance: createPoolForDb('db_compliance', 'svc_compliance', 'COMPLIANCE_DB_PASSWORD', 'vitlojas_compliance_dev_pw'),
  };
}

export async function closeAllDomainPools(pools: DomainPgPools): Promise<void> {
  await Promise.all([
    pools.identity.end().catch(() => {}),
    pools.directory.end().catch(() => {}),
    pools.catalog.end().catch(() => {}),
    pools.booking.end().catch(() => {}),
    pools.payment.end().catch(() => {}),
    pools.media.end().catch(() => {}),
    pools.notification.end().catch(() => {}),
    pools.compliance.end().catch(() => {}),
  ]);
}

export function enumOrDefault<T extends string>(val: unknown, allowed: readonly T[], fallback: T): T {
  const s = String(val || '').trim().toUpperCase() as T;
  return allowed.includes(s) ? s : fallback;
}

export function toUuidArray(collectionName: string, arr: unknown): string[] {
  if (!Array.isArray(arr)) return [];
  const out: string[] = [];
  for (const item of arr) {
    const id = mongoIdToUuid(collectionName, item);
    if (id) out.push(id);
  }
  return out;
}

export function toTextArray(arr: unknown): string[] {
  if (!Array.isArray(arr)) return [];
  return arr.filter((x) => x !== null && x !== undefined).map((x) => String(x));
}

export function toSafeInt(val: unknown, fallback = 0): number {
  const n = Number(val);
  return Number.isFinite(n) ? Math.trunc(n) : fallback;
}

export function toSafeFloat(val: unknown, fallback: number | null = null): number | null {
  if (val === null || val === undefined || val === '') return fallback;
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

export { mongoIdToUuid, toDecimalString, toSafeDate };
