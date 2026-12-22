import { v5 as uuidv5, validate as validateUuid } from 'uuid';

// Fixed Vitlojas Migration Namespace UUID (deterministic across runs & environments)
export const VITLOJAS_MIGRATION_NAMESPACE = '6ba7b810-9dad-11d1-80b4-00c04fd430c8';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

export function isValidMongoObjectId(id: unknown): id is string {
  return typeof id === 'string' && OBJECT_ID_REGEX.test(id.trim());
}

/**
 * Deterministically converts a MongoDB 24-hex ObjectId into a canonical UUIDv5
 * scoped by collection name, ensuring zero collisions even if two collections share an ID string.
 */
export function mongoIdToUuid(collectionName: string, mongoId: unknown): string | null {
  if (mongoId === null || mongoId === undefined) return null;
  const raw = typeof mongoId === 'object' && (mongoId as any)?._id
    ? String((mongoId as any)._id)
    : typeof mongoId === 'object' && typeof (mongoId as any)?.toHexString === 'function'
    ? (mongoId as any).toHexString()
    : String(mongoId);

  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (validateUuid(trimmed)) return trimmed.toLowerCase();

  return uuidv5(`vitlojas:${collectionName}:${trimmed.toLowerCase()}`, VITLOJAS_MIGRATION_NAMESPACE);
}

/**
 * Resolves mixed MongoDB labId references (which historically stored either LabProfile._id OR Lab User._id)
 * into canonical (labProfileUuid, labOwnerUserUuid).
 */
export function resolveCanonicalLabIds(
  rawLabId: unknown,
  labProfileByMongoId: Map<string, { profileMongoId: string; userMongoId: string }>,
  labProfileByUserMongoId: Map<string, { profileMongoId: string; userMongoId: string }>
): { labId: string | null; labOwnerUserId: string | null; resolutionNote: string } {
  if (!rawLabId) {
    return { labId: null, labOwnerUserId: null, resolutionNote: 'NONE' };
  }
  const key = String(rawLabId).trim().toLowerCase();

  const direct = labProfileByMongoId.get(key);
  if (direct) {
    return {
      labId: mongoIdToUuid('labprofiles', direct.profileMongoId),
      labOwnerUserId: mongoIdToUuid('users', direct.userMongoId),
      resolutionNote: 'DIRECT_LAB_PROFILE',
    };
  }

  const byUser = labProfileByUserMongoId.get(key);
  if (byUser) {
    return {
      labId: mongoIdToUuid('labprofiles', byUser.profileMongoId),
      labOwnerUserId: mongoIdToUuid('users', byUser.userMongoId),
      resolutionNote: 'NORMALIZED_FROM_USER_ID',
    };
  }

  return {
    labId: mongoIdToUuid('labprofiles', key),
    labOwnerUserId: null,
    resolutionNote: 'UNRESOLVED_ORPHAN_LAB_REF',
  };
}

export function toDecimalString(value: unknown, fallback = '0.00'): string {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return num.toFixed(2);
}

export function toSafeDate(value: unknown): Date | null {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(d.getTime()) ? null : d;
}

export function extractCarePulseSeq(carePulseId: string | null | undefined, prefix: string): number {
  if (!carePulseId || !carePulseId.startsWith(prefix)) return 0;
  const parsed = Number.parseInt(carePulseId.slice(prefix.length), 10);
  return Number.isFinite(parsed) ? parsed : 0;
}
