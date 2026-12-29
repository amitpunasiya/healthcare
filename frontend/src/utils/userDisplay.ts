import type { User } from '../types';
import { getProviderPhotoUrl } from './photoUtils';

const GENERIC_PLACEHOLDER_NAMES = new Set([
  'customer',
  'user',
  'vitlojas user',
  'vitlojas customer',
  'vitlojas specialist',
  'lab phlebotomist',
  'lab owner',
  'carepulse user',
]);

function normalizeCandidateName(value: unknown): string {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (GENERIC_PLACEHOLDER_NAMES.has(trimmed.toLowerCase())) return '';
  return trimmed;
}

/**
 * Returns the best human-readable display name for an authenticated user across roles.
 */
export function getUserDisplayName(user: Partial<User> | null | undefined): string {
  if (!user) return '';

  const candidates = [
    user.fullName,
    user.profile?.fullName,
    user.profile?.ownerFullName,
    user.profile?.contactPerson,
    user.labName,
    user.profile?.labName,
    user.clinicName,
    user.profile?.clinicName,
  ];

  for (const c of candidates) {
    const clean = normalizeCandidateName(c);
    if (clean) return clean;
  }

  if (typeof user.email === 'string' && user.email.includes('@')) {
    const localPart = user.email.split('@')[0].trim();
    if (/[a-zA-Z]/.test(localPart)) {
      return localPart;
    }
  }

  return '';
}

/**
 * Returns a single uppercase avatar initial (e.g. "Chetan" -> "C").
 */
export function getUserInitial(
  userOrName: Partial<User> | string | null | undefined,
  fallbackEmail?: string
): string {
  let rawName = '';
  if (typeof userOrName === 'string') {
    rawName = normalizeCandidateName(userOrName);
  } else {
    rawName = getUserDisplayName(userOrName);
  }

  if (!rawName && typeof fallbackEmail === 'string' && fallbackEmail.includes('@')) {
    const localPart = fallbackEmail.split('@')[0].trim();
    if (/[a-zA-Z]/.test(localPart)) {
      rawName = localPart;
    }
  }

  if (!rawName) return 'V';

  const firstLetterMatch = rawName.match(/[A-Za-z]/);
  if (firstLetterMatch) {
    return firstLetterMatch[0].toUpperCase();
  }

  return rawName.charAt(0).toUpperCase() || 'V';
}

/**
 * Resolves a safe avatar image URL or returns null so UI falls back to initials.
 */
export function getUserAvatarPhoto(user: Partial<User> | null | undefined): string | null {
  if (!user) return null;

  const rawCandidates = [
    user.profile?.photo,
    user.photo,
    user.profile?.ownerPhoto,
    user.profile?.profilePhotoUrl,
  ];

  for (const raw of rawCandidates) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (!trimmed || trimmed === 'null' || trimmed === 'undefined') continue;
    return getProviderPhotoUrl(trimmed);
  }

  const docId = user.profile?.profilePhotoDocId || user.profile?.ownerPhotoDocId;
  if (typeof docId === 'string' && docId.trim() && docId !== 'null' && docId !== 'undefined') {
    return getProviderPhotoUrl(`/api/v1/documents/profile-photo/${docId.trim()}`);
  }

  return null;
}
