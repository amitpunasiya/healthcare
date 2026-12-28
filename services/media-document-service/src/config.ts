import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const PLACEHOLDER_SECRET_RE = /(dev_jwt_secret|dev_internal_secret|vitlojas_rustfs_dev_secret|change_me|your_|example|placeholder)/i;

export type MediaStorageMode = 's3' | 'postgres';

export function resolveMediaStorageMode(raw?: string): MediaStorageMode {
  return String(raw || 's3').trim().toLowerCase() === 'postgres' ? 'postgres' : 's3';
}

export function validateMediaProductionConfig(env: NodeJS.ProcessEnv = process.env) {
  if ((env.NODE_ENV || 'development') !== 'production') return;
  const jwt = (env.JWT_SECRET || '').trim();
  const internal = (env.INTERNAL_SERVICE_SECRET || '').trim();
  if (!jwt || jwt.length < 32 || PLACEHOLDER_SECRET_RE.test(jwt)) {
    throw new Error('CRITICAL: Valid JWT_SECRET (min 32 chars, non-placeholder) is required in production for media-document-service.');
  }
  if (!internal || internal.length < 16 || PLACEHOLDER_SECRET_RE.test(internal)) {
    throw new Error('CRITICAL: Valid INTERNAL_SERVICE_SECRET (min 16 chars, non-placeholder) is required in production for media-document-service.');
  }
  const storageMode = resolveMediaStorageMode(env.MEDIA_STORAGE_MODE);
  if (storageMode === 'postgres') return;

  const s3Key = (env.S3_ACCESS_KEY || '').trim();
  const s3Secret = (env.S3_SECRET_KEY || '').trim();
  const s3Endpoint = (env.S3_ENDPOINT || '').trim();
  if (!s3Key || !s3Secret || PLACEHOLDER_SECRET_RE.test(s3Secret)) {
    throw new Error('CRITICAL: Valid S3_ACCESS_KEY and S3_SECRET_KEY are required in production for media-document-service.');
  }
  if (!/^https:\/\/[^/\s]+/i.test(s3Endpoint)) {
    throw new Error('CRITICAL: S3_ENDPOINT must use HTTPS (e.g. https://s3.ap-south-1.amazonaws.com) in production for media-document-service.');
  }
  if (!env.S3_BUCKET_DOCUMENTS?.trim() || !env.S3_BUCKET_REPORTS?.trim()) {
    throw new Error('CRITICAL: S3_BUCKET_DOCUMENTS and S3_BUCKET_REPORTS are required in production.');
  }
}

export const mediaConfig = {
  serviceName: process.env.SERVICE_NAME || 'media-document-service',
  port: Number(process.env.PORT || 4006),
  nodeEnv: process.env.NODE_ENV || 'development',
  storageMode: resolveMediaStorageMode(process.env.MEDIA_STORAGE_MODE),
  publicBaseUrl: String(process.env.PUBLIC_BASE_URL || '').trim().replace(/\/+$/, ''),
  databaseUrl:
    process.env.DATABASE_URL ||
    'postgresql://svc_media:vitlojas_media_dev_pw@127.0.0.1:5432/db_media?schema=public',
  rabbitmqUrl: process.env.RABBITMQ_URL || '',
  bookingServiceUrl: String(process.env.BOOKING_SERVICE_URL || '').trim().replace(/\/+$/, ''),
  directoryServiceUrl: String(process.env.DIRECTORY_SERVICE_URL || '').trim().replace(/\/+$/, ''),
  strictOwnershipCheck: String(process.env.MEDIA_STRICT_OWNERSHIP_CHECK || '').trim().toLowerCase() === 'true',
  jwtSecret: process.env.JWT_SECRET || (process.env.NODE_ENV === 'production' ? '' : 'dev_jwt_secret_change_in_prod'),
  internalServiceSecret:
    process.env.INTERNAL_SERVICE_SECRET ||
    (process.env.NODE_ENV === 'production' ? '' : 'dev_internal_secret'),
  s3Region: process.env.S3_REGION || 'ap-south-1',
  s3Endpoint: process.env.S3_ENDPOINT || 'http://127.0.0.1:9000',
  s3PublicEndpoint: process.env.S3_PUBLIC_ENDPOINT || process.env.S3_ENDPOINT || 'http://127.0.0.1:9000',
  s3ForcePathStyle: (process.env.S3_FORCE_PATH_STYLE || 'true') === 'true',
  s3AccessKey:
    process.env.S3_ACCESS_KEY || (process.env.NODE_ENV === 'production' ? '' : 'vitlojas_rustfs_admin'),
  s3SecretKey:
    process.env.S3_SECRET_KEY || (process.env.NODE_ENV === 'production' ? '' : 'vitlojas_rustfs_dev_secret'),
  documentsBucket: process.env.S3_BUCKET_DOCUMENTS || 'vitlojas-documents',
  reportsBucket: process.env.S3_BUCKET_REPORTS || 'vitlojas-reports',
  signedUrlTtlSeconds: Math.min(900, Math.max(30, Number(process.env.S3_SIGNED_URL_TTL_SECONDS || 300))),
  maxDocumentBytes: 10 * 1024 * 1024,
  maxReportBytes: 15 * 1024 * 1024,
};

validateMediaProductionConfig();
