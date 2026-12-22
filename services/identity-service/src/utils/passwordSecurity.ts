import bcrypt from 'bcryptjs';
import crypto from 'crypto';

export const BCRYPT_SALT_ROUNDS = 12;

export const constantTimeCompare = (a: string, b: string): boolean => {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const hashA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB) && a.length === b.length;
};

export const isBcryptHash = (hash: string): boolean =>
  typeof hash === 'string' && /^\$2[aby]\$[0-9]{2}\$[./A-Za-z0-9]{53}$/.test(hash);

export const getBcryptCost = (hash: string): number | null => {
  if (typeof hash !== 'string') return null;
  const m = hash.match(/^\$2[aby]\$([0-9]{2})\$/);
  return m ? parseInt(m[1], 10) : null;
};

export const hashSecret = async (plain: string): Promise<string> => {
  return bcrypt.hash(plain, BCRYPT_SALT_ROUNDS);
};

export interface SecretVerificationResult {
  isValid: boolean;
  needsRehash: boolean;
}

/**
 * Verifies bcrypt hashes (cost >= 12) plus legacy MD5/SHA-1/plaintext formats
 * preserved for zero-breakage account migration, flagging weaker hashes for transparent rehash.
 */
export const verifySecret = async (candidate: string, stored: string): Promise<SecretVerificationResult> => {
  if (!candidate || !stored) return { isValid: false, needsRehash: false };

  if (isBcryptHash(stored)) {
    const isMatch = await bcrypt.compare(candidate, stored);
    if (!isMatch) return { isValid: false, needsRehash: false };
    const cost = getBcryptCost(stored);
    return { isValid: true, needsRehash: cost === null || cost < BCRYPT_SALT_ROUNDS };
  }

  if (/^[a-fA-F0-9]{32}$/.test(stored)) {
    const md5 = crypto.createHash('md5').update(candidate, 'utf8').digest('hex');
    const isValid = constantTimeCompare(md5.toLowerCase(), stored.toLowerCase());
    return { isValid, needsRehash: isValid };
  }

  if (/^[a-fA-F0-9]{40}$/.test(stored)) {
    const sha1 = crypto.createHash('sha1').update(candidate, 'utf8').digest('hex');
    const isValid = constantTimeCompare(sha1.toLowerCase(), stored.toLowerCase());
    return { isValid, needsRehash: isValid };
  }

  const isValid = constantTimeCompare(candidate, stored);
  return { isValid, needsRehash: isValid };
};
