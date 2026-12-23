import { S3Client, PutObjectCommand, HeadObjectCommand, GetObjectCommand, CreateBucketCommand, HeadBucketCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Pool } from 'pg';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';

dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

export function extractLegacyFilename(legacyFilePath: unknown, s3Key: unknown): string {
  return path.win32.basename(String(legacyFilePath || s3Key || ''));
}

export interface FileAuditEntry {
  category: 'document' | 'report';
  localPath: string;
  fileName: string;
  sizeBytes: number;
  sha256: string;
  detectedMime: string | null;
  magicBytesValid: boolean;
  s3Bucket: string;
  s3Key: string;
}

export function detectMimeAndSafety(filePath: string): { valid: boolean; mime: string | null; reason?: string } {
  const stats = fs.statSync(filePath);
  if (stats.size === 0) return { valid: false, mime: null, reason: 'Empty file (0 bytes)' };

  const fd = fs.openSync(filePath, 'r');
  try {
    const header = Buffer.alloc(16);
    const bytesRead = fs.readSync(fd, header, 0, 16, 0);
    if (bytesRead < 4) return { valid: false, mime: null, reason: 'File shorter than 4 bytes' };

    let mime: string | null = null;
    if (header[0] === 0x25 && header[1] === 0x50 && header[2] === 0x44 && header[3] === 0x46) {
      mime = 'application/pdf';
    } else if (header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) {
      mime = 'image/jpeg';
    } else if (
      bytesRead >= 8 &&
      header[0] === 0x89 &&
      header[1] === 0x50 &&
      header[2] === 0x4e &&
      header[3] === 0x47
    ) {
      mime = 'image/png';
    } else if (
      bytesRead >= 12 &&
      header[0] === 0x52 &&
      header[1] === 0x49 &&
      header[2] === 0x46 &&
      header[3] === 0x46 &&
      header[8] === 0x57 &&
      header[9] === 0x45 &&
      header[10] === 0x42 &&
      header[11] === 0x50
    ) {
      mime = 'image/webp';
    }

    if (!mime) return { valid: false, mime: null, reason: 'Unrecognized binary magic header' };
    return { valid: true, mime };
  } finally {
    fs.closeSync(fd);
  }
}

export function computeSha256(filePath: string): string {
  const hash = crypto.createHash('sha256');
  const buf = fs.readFileSync(filePath);
  hash.update(buf);
  return hash.digest('hex');
}

export function scanLocalUploads(rootDir: string): FileAuditEntry[] {
  const docBucket = process.env.S3_BUCKET_DOCUMENTS || 'vitlojas-documents';
  const repBucket = process.env.S3_BUCKET_REPORTS || 'vitlojas-reports';
  const results: FileAuditEntry[] = [];

  const dirs: Array<{ dir: string; category: 'document' | 'report'; bucket: string; prefix: string }> = [
    { dir: path.join(rootDir, 'backend/uploads/documents'), category: 'document', bucket: docBucket, prefix: 'legacy/documents' },
    { dir: path.join(rootDir, 'backend/uploads/reports'), category: 'report', bucket: repBucket, prefix: 'legacy/reports' },
  ];

  for (const entry of dirs) {
    if (!fs.existsSync(entry.dir)) continue;
    const files = fs.readdirSync(entry.dir);
    for (const fileName of files) {
      if (fileName.startsWith('.')) continue; // skip .htaccess, .gitkeep
      const fullPath = path.join(entry.dir, fileName);
      const stat = fs.statSync(fullPath);
      if (!stat.isFile()) continue;

      const magic = detectMimeAndSafety(fullPath);
      const sha256 = computeSha256(fullPath);

      results.push({
        category: entry.category,
        localPath: fullPath,
        fileName,
        sizeBytes: stat.size,
        sha256,
        detectedMime: magic.mime,
        magicBytesValid: magic.valid,
        s3Bucket: entry.bucket,
        s3Key: `${entry.prefix}/${fileName}`,
      });
    }
  }

  return results;
}

async function ensureBucket(client: S3Client, bucket: string) {
  try {
    await client.send(new HeadBucketCommand({ Bucket: bucket }));
  } catch {
    await client.send(new CreateBucketCommand({ Bucket: bucket }));
  }
}

export async function verifyDbLinkedS3Readiness() {
  const rootDir = path.resolve(__dirname, '../../../');
  const mediaDbUrl =
    process.env.MEDIA_DATABASE_URL ||
    process.env.DATABASE_URL ||
    'postgresql://svc_media:vitlojas_media_dev_pw@127.0.0.1:5432/db_media?schema=public';

  const pool = new Pool({ connectionString: mediaDbUrl });
  const rustfsClient = new S3Client({
    region: process.env.S3_REGION || 'ap-south-1',
    endpoint: process.env.S3_ENDPOINT || 'http://127.0.0.1:9000',
    forcePathStyle: (process.env.S3_FORCE_PATH_STYLE || 'true') === 'true',
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY || 'vitlojas_rustfs_admin',
      secretAccessKey: process.env.S3_SECRET_KEY || 'vitlojas_rustfs_dev_secret',
    },
  });

  // Dry-run AWS S3 Mumbai virtual-hosted presigner (offline signature generation only, never issues AWS network calls)
  const awsDryRunSigner = new S3Client({
    region: 'ap-south-1',
    endpoint: 'https://s3.ap-south-1.amazonaws.com',
    forcePathStyle: false,
    credentials: {
      accessKeyId: 'AKIAVITLOJASDRYRUN00',
      secretAccessKey: 'dryRunOnlyNonSecretKeyForUrlShapeVerification',
    },
  });

  try {
    const docRes = await pool.query(
      `SELECT id, legacy_mongo_id, user_id, document_type, original_name, mime_type, file_size, s3_bucket, s3_key, sha256_checksum, legacy_file_path, status
       FROM public.documents
       ORDER BY created_at ASC`
    );
    const repRes = await pool.query(`SELECT COUNT(*)::int AS cnt FROM public.diagnostic_reports`);
    const diskInventory = scanLocalUploads(rootDir);
    const dbFileBasenames = new Set(
      docRes.rows.map((r) => extractLegacyFilename(r.legacy_file_path, r.s3_key))
    );
    const unmatchedDisk = diskInventory.filter((entry) => !dbFileBasenames.has(entry.fileName));

    let ownedCount = 0;
    let nullableUserCount = 0;
    let diskMatched = 0;
    let rustfsVerified = 0;
    let shaMismatches = 0;
    let sizeMismatches = 0;
    let signedUrlVerified = 0;
    let awsUrlFormatVerified = 0;
    let sampleRustfsSignedOk = false;
    let sampleNullableSignedOk = false;

    for (const row of docRes.rows) {
      if (row.user_id) ownedCount++;
      else nullableUserCount++;

      const fileName = extractLegacyFilename(row.legacy_file_path, row.s3_key);
      const diskPath = path.join(rootDir, 'backend/uploads/documents', fileName);
      if (!fs.existsSync(diskPath)) {
        shaMismatches++;
        continue;
      }
      diskMatched++;
      const diskSha = computeSha256(diskPath);
      const diskSize = fs.statSync(diskPath).size;

      if (diskSha !== row.sha256_checksum) shaMismatches++;
      if (Number(row.file_size) > 0 && diskSize !== Number(row.file_size)) sizeMismatches++;

      const head = await rustfsClient.send(new HeadObjectCommand({ Bucket: row.s3_bucket, Key: row.s3_key }));
      if (head.Metadata?.sha256 !== row.sha256_checksum) {
        shaMismatches++;
      } else if (head.ContentLength !== diskSize) {
        sizeMismatches++;
      } else {
        rustfsVerified++;
      }

      const cmd = new GetObjectCommand({
        Bucket: row.s3_bucket,
        Key: row.s3_key,
        ResponseContentType: row.mime_type,
        ResponseContentDisposition: `inline; filename="${encodeURIComponent(row.original_name)}"`,
      });
      const rustfsSignedUrl = await getSignedUrl(rustfsClient, cmd, { expiresIn: 120 });
      if (rustfsSignedUrl.includes('X-Amz-Signature=') && rustfsSignedUrl.includes('X-Amz-Expires=120')) {
        signedUrlVerified++;
      }
      const awsSignedUrl = await getSignedUrl(awsDryRunSigner, cmd, { expiresIn: 300 });
      if (
        awsSignedUrl.startsWith(`https://${row.s3_bucket}.s3.ap-south-1.amazonaws.com/`) &&
        awsSignedUrl.includes('X-Amz-Expires=300')
      ) {
        awsUrlFormatVerified++;
      }

      if (!sampleRustfsSignedOk && row.user_id) {
        const resp = await fetch(rustfsSignedUrl);
        if (resp.status === 200) {
          const buf = Buffer.from(await resp.arrayBuffer());
          const downloadedSha = crypto.createHash('sha256').update(buf).digest('hex');
          sampleRustfsSignedOk = downloadedSha === row.sha256_checksum;
        }
      }
      if (!sampleNullableSignedOk && !row.user_id) {
        const resp = await fetch(rustfsSignedUrl);
        if (resp.status === 200) {
          const buf = Buffer.from(await resp.arrayBuffer());
          const downloadedSha = crypto.createHash('sha256').update(buf).digest('hex');
          sampleNullableSignedOk = downloadedSha === row.sha256_checksum;
        }
      }
    }

    const report = {
      mode: 'DB_LINKED_S3_DRY_RUN',
      dbDocuments: docRes.rows.length,
      dbReports: repRes.rows[0]?.cnt || 0,
      ownedDocuments: ownedCount,
      nullableUserDocuments: nullableUserCount,
      diskMatched,
      rustfsVerified,
      shaMismatches,
      sizeMismatches,
      signedUrlVerified,
      awsUrlFormatVerified,
      sampleOwnedSignedDownloadShaOk: sampleRustfsSignedOk,
      sampleNullableSignedDownloadShaOk: sampleNullableSignedOk,
      excludedUnmatchedDiskFiles: {
        total: unmatchedDisk.length,
        documentsPng: unmatchedDisk.filter((u) => u.category === 'document').length,
        reportsPdf: unmatchedDisk.filter((u) => u.category === 'report').length,
      },
      targetAwsMumbaiConfig: {
        region: 'ap-south-1',
        endpoint: 'https://s3.ap-south-1.amazonaws.com',
        forcePathStyle: false,
        encryption: 'AES256',
      },
    };

    console.log('=== Vitlojas 43-Document DB-Linked S3 Dry-Run & Checksum Verification ===');
    console.log(JSON.stringify(report, null, 2));

    if (
      docRes.rows.length === 0 ||
      rustfsVerified !== docRes.rows.length ||
      shaMismatches > 0 ||
      sizeMismatches > 0 ||
      awsUrlFormatVerified !== docRes.rows.length ||
      !sampleRustfsSignedOk ||
      !sampleNullableSignedOk
    ) {
      throw new Error('DB-linked S3 readiness dry-run detected mismatch or incomplete checksum verification.');
    }

    return report;
  } finally {
    await pool.end();
  }
}

function resolveMediaPool(): Pool {
  const mediaDbUrl = process.env.MEDIA_DATABASE_URL || process.env.DATABASE_URL;
  if (mediaDbUrl) return new Pool({ connectionString: mediaDbUrl });
  return new Pool({
    host: process.env.POSTGRES_HOST || '127.0.0.1',
    port: Number(process.env.POSTGRES_PORT || 5432),
    database: 'db_media',
    user: 'svc_media',
    password: process.env.MEDIA_DB_PASSWORD || 'vitlojas_media_dev_pw',
  });
}

export async function migrateDbLinkedUploadsToPostgres(overrideDocsDir?: string) {
  const rootDir = path.resolve(__dirname, '../../../');
  const docsDir = overrideDocsDir || path.join(rootDir, 'backend/uploads/documents');
  const pool = resolveMediaPool();

  try {
    const docRes = await pool.query(
      `SELECT id, legacy_mongo_id, user_id, document_type, original_name, mime_type, file_size, s3_bucket, s3_key, sha256_checksum, legacy_file_path, (file_data IS NOT NULL) AS has_pg_binary
       FROM public.documents
       ORDER BY created_at ASC`
    );

    let updated = 0;
    let alreadyPresent = 0;
    const missingFiles: string[] = [];
    const invalidFiles: string[] = [];

    for (const row of docRes.rows) {
      const fileName = extractLegacyFilename(row.legacy_file_path, row.s3_key);
      const fullPath = path.join(docsDir, fileName);
      if (!fileName || !fs.existsSync(fullPath)) {
        missingFiles.push(fileName || row.id);
        continue;
      }

      const magic = detectMimeAndSafety(fullPath);
      if (!magic.valid) {
        invalidFiles.push(fileName);
        continue;
      }

      const buf = fs.readFileSync(fullPath);
      const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
      if (row.has_pg_binary && row.sha256_checksum === sha256) {
        alreadyPresent++;
        continue;
      }

      await pool.query(
        `UPDATE public.documents
         SET file_data = $1,
             file_size = $2,
             mime_type = COALESCE(NULLIF($3, ''), mime_type),
             sha256_checksum = $4,
             s3_bucket = 'postgres-db',
             updated_at = NOW()
         WHERE id = $5`,
        [buf, buf.length, magic.mime || row.mime_type, sha256, row.id]
      );
      updated++;
    }

    const summary = {
      mode: 'POSTGRES_DB_LINKED_BINARY_SYNC',
      docsDir,
      totalDbDocuments: docRes.rows.length,
      updated,
      alreadyPresent,
      missingFilesCount: missingFiles.length,
      missingFiles,
      invalidFilesCount: invalidFiles.length,
      invalidFiles,
    };
    console.log(JSON.stringify(summary, null, 2));

    if (missingFiles.length > 0 || invalidFiles.length > 0) {
      throw new Error(`PostgreSQL media binary sync incomplete: missing=${missingFiles.length}, invalid=${invalidFiles.length}`);
    }
    return summary;
  } finally {
    await pool.end();
  }
}

export async function runUploadMigration() {
  if (process.argv.includes('--to-postgres')) {
    const dirArg = process.argv.find((a) => a.startsWith('--dir='))?.split('=')[1];
    return migrateDbLinkedUploadsToPostgres(dirArg);
  }
  if (process.argv.includes('--verify-db-linked')) {
    return verifyDbLinkedS3Readiness();
  }

  const dryRun = process.argv.includes('--dry-run');
  const rootDir = path.resolve(__dirname, '../../../');
  const inventory = scanLocalUploads(rootDir);

  const docsCount = inventory.filter((f) => f.category === 'document').length;
  const reportsCount = inventory.filter((f) => f.category === 'report').length;
  const invalidFiles = inventory.filter((f) => !f.magicBytesValid);

  console.log('=== Vitlojas Local Uploads -> S3/RustFS Migration ===');
  console.log(`Mode:      ${dryRun ? 'DRY RUN (read-only)' : 'LIVE UPLOAD'}`);
  console.log(`Documents: ${docsCount}`);
  console.log(`Reports:   ${reportsCount}`);
  console.log(`Invalid Magic Bytes: ${invalidFiles.length}`);

  if (invalidFiles.length > 0) {
    console.warn('[WARN] Files failing magic-byte verification:', invalidFiles.map((f) => f.fileName));
  }

  if (dryRun) {
    console.log('[DRY RUN] Sample manifest entry:', inventory[0] || 'No files found');
    return;
  }

  const client = new S3Client({
    region: process.env.S3_REGION || 'ap-south-1',
    endpoint: process.env.S3_ENDPOINT || 'http://localhost:9000',
    forcePathStyle: (process.env.S3_FORCE_PATH_STYLE || 'true') === 'true',
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY || 'vitlojas_rustfs_admin',
      secretAccessKey: process.env.S3_SECRET_KEY || 'vitlojas_rustfs_dev_secret',
    },
  });

  const uniqueBuckets = Array.from(new Set(inventory.map((i) => i.s3Bucket)));
  for (const b of uniqueBuckets) {
    await ensureBucket(client, b);
  }

  let uploaded = 0;
  let skippedExisting = 0;

  for (const item of inventory) {
    if (!item.magicBytesValid) continue;

    // Idempotency: skip if S3 object already has matching sha256 metadata
    try {
      const head = await client.send(new HeadObjectCommand({ Bucket: item.s3Bucket, Key: item.s3Key }));
      if (head.Metadata?.sha256 === item.sha256) {
        skippedExisting++;
        continue;
      }
    } catch {
      // Not uploaded yet
    }

    const body = fs.readFileSync(item.localPath);
    await client.send(
      new PutObjectCommand({
        Bucket: item.s3Bucket,
        Key: item.s3Key,
        Body: body,
        ContentType: item.detectedMime || 'application/octet-stream',
        ServerSideEncryption: process.env.NODE_ENV === 'production' ? 'AES256' : undefined,
        Metadata: {
          sha256: item.sha256,
          category: item.category,
        },
      })
    );
    uploaded++;
  }

  console.log(`[S3 Sync Complete] Uploaded: ${uploaded}, Already synced (checksum match): ${skippedExisting}`);
}

if (require.main === module) {
  runUploadMigration().catch((err) => {
    console.error('[Upload Migration Error]:', err);
    process.exit(1);
  });
}
