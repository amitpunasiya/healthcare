import crypto from 'crypto';
import path from 'path';

export interface BufferValidationResult {
  isValid: boolean;
  detectedMimeType?: string;
  sha256?: string;
  error?: string;
}

export const ALLOWED_EXTENSIONS = new Set(['.pdf', '.jpg', '.jpeg', '.png', '.webp']);
export const REPORT_ALLOWED_EXTENSIONS = new Set(['.pdf', '.jpg', '.jpeg', '.png']);
export const ALLOWED_DECLARED_MIMES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);
export const REPORT_ALLOWED_DECLARED_MIMES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
]);

const DANGEROUS_PAYLOAD_PATTERNS = [
  /<\?php/i,
  /<\?=/i,
  /<script[\s>]/i,
  /<\/script>/i,
  /<html[\s>]/i,
  /<!doctype\s+html/i,
  /<svg[\s>]/i,
  /\bonerror\s*=/i,
  /\bonload\s*=/i,
  /\beval\s*\(/i,
  /\bbase64_decode\s*\(/i,
  /\bpassthru\s*\(/i,
  /\bsystem\s*\(/i,
  /\bshell_exec\s*\(/i,
];

export function sanitizeFilename(originalName: string): string {
  const base = path.basename(originalName || 'upload.bin').replace(/[^a-zA-Z0-9._-]/g, '_');
  return base.slice(0, 180) || 'upload.bin';
}

/**
 * Validates binary magic bytes + polyglot scripts directly in memory before writing to S3/RustFS.
 */
export function validateBufferMagicBytes(
  buffer: Buffer,
  originalName: string,
  allowedExtensions: Set<string> = ALLOWED_EXTENSIONS
): BufferValidationResult {
  if (!buffer || buffer.length === 0) {
    return { isValid: false, error: 'Uploaded file is empty (0 bytes).' };
  }
  if (buffer.length < 4) {
    return { isValid: false, error: 'Uploaded file is truncated or corrupted.' };
  }

  const ext = path.extname(originalName || '').toLowerCase();
  if (!allowedExtensions.has(ext)) {
    return {
      isValid: false,
      error:
        allowedExtensions === REPORT_ALLOWED_EXTENSIONS
          ? 'Invalid report extension. Only PDF, JPG, JPEG, and PNG files are allowed.'
          : 'Invalid file extension. Only PDF, JPG, JPEG, PNG, and WEBP files are allowed.',
    };
  }

  let detectedMimeType: string | undefined;
  if (buffer[0] === 0x25 && buffer[1] === 0x50 && buffer[2] === 0x44 && buffer[3] === 0x46) {
    detectedMimeType = 'application/pdf';
  } else if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    detectedMimeType = 'image/jpeg';
  } else if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    detectedMimeType = 'image/png';
  } else if (
    buffer.length >= 12 &&
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    detectedMimeType = 'image/webp';
  } else {
    return {
      isValid: false,
      error: 'File content signature verification failed: True bytes do not match PDF, JPEG, PNG, or WEBP.',
    };
  }

  const scanText = buffer.subarray(0, Math.min(buffer.length, 8192)).toString('latin1');
  for (const pattern of DANGEROUS_PAYLOAD_PATTERNS) {
    if (pattern.test(scanText)) {
      return {
        isValid: false,
        error: 'Security rejection: Embedded script or executable payload detected in file content.',
      };
    }
  }

  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  return { isValid: true, detectedMimeType, sha256 };
}
