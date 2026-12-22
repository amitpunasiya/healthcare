import { pathToFileURL } from 'node:url';
import {
  CreateBucketCommand,
  HeadBucketCommand,
  PutBucketAclCommand,
  PutBucketEncryptionCommand,
  PutBucketOwnershipControlsCommand,
  PutBucketVersioningCommand,
  PutPublicAccessBlockCommand,
  S3Client,
} from '@aws-sdk/client-s3';

export function isAwsS3Endpoint(endpoint = '') {
  return /\.amazonaws\.com$/i.test(String(endpoint || '').replace(/^https?:\/\//i, '').split('/')[0] || '');
}

/**
 * Resolve S3 storage initialization settings from environment variables.
 * Never returns or logs raw credentials directly in structured console messages.
 */
export function resolveStorageConfig(env = process.env) {
  const endpoint = env.S3_ENDPOINT || 'http://rustfs:9000';
  const region = env.S3_REGION || 'ap-south-1';
  const forcePathStyle = (env.S3_FORCE_PATH_STYLE || 'true') === 'true';
  const accessKeyId = env.S3_ACCESS_KEY || env.RUSTFS_ACCESS_KEY || '';
  const secretAccessKey = env.S3_SECRET_KEY || env.RUSTFS_SECRET_KEY || '';
  const documentsBucket = env.S3_BUCKET_DOCUMENTS || 'vitlojas-documents';
  const reportsBucket = env.S3_BUCKET_REPORTS || 'vitlojas-reports';
  const maxRetries = Number(env.STORAGE_INIT_MAX_RETRIES || 15);
  const retryDelayMs = Number(env.STORAGE_INIT_RETRY_DELAY_MS || 2000);

  return {
    endpoint,
    region,
    forcePathStyle,
    isAwsS3: isAwsS3Endpoint(endpoint),
    accessKeyId,
    secretAccessKey,
    buckets: Array.from(new Set([documentsBucket, reportsBucket].filter(Boolean))),
    maxRetries,
    retryDelayMs,
  };
}

function isNotFoundError(err) {
  const status = err?.$metadata?.httpStatusCode;
  const code = err?.name || err?.Code;
  return status === 404 || code === 'NotFound' || code === 'NoSuchBucket';
}

function isAlreadyExistsError(err) {
  const code = err?.name || err?.Code;
  const status = err?.$metadata?.httpStatusCode;
  return status === 409 || code === 'BucketAlreadyOwnedByYou' || code === 'BucketAlreadyExists';
}

function isUnsupportedFeatureError(err) {
  const status = err?.$metadata?.httpStatusCode;
  const code = err?.name || err?.Code;
  return (
    status === 501 ||
    code === 'NotImplemented' ||
    code === 'MethodNotAllowed' ||
    code === 'XNotImplemented'
  );
}

/**
 * Ensures a single bucket exists, blocks public access, sets private ACL, and enables versioning.
 * Safe and idempotent across repeated executions.
 */
export async function ensurePrivateVersionedBucket(
  client,
  bucketName,
  logger = console,
  createFallbackClient = null,
  options = {}
) {
  let status = 'already_exists';

  try {
    await client.send(new HeadBucketCommand({ Bucket: bucketName }));
  } catch (err) {
    if (!isNotFoundError(err)) {
      throw err;
    }
    try {
      await client.send(new CreateBucketCommand({ Bucket: bucketName }));
      status = 'created';
    } catch (createErr) {
      if ((createErr?.name === 'InvalidLocationConstraint' || createErr?.Code === 'InvalidLocationConstraint') && createFallbackClient) {
        logger.warn(`[Storage Init] Retrying CreateBucket '${bucketName}' without region LocationConstraint (server default us-east-1).`);
        try {
          await createFallbackClient.send(new CreateBucketCommand({ Bucket: bucketName }));
          status = 'created';
        } catch (fallbackErr) {
          if (!isAlreadyExistsError(fallbackErr)) throw fallbackErr;
          status = 'already_exists';
        }
      } else if (isAlreadyExistsError(createErr)) {
        status = 'already_exists';
      } else {
        throw createErr;
      }
    }
  }

  let publicAccessBlocked = false;
  try {
    await client.send(
      new PutPublicAccessBlockCommand({
        Bucket: bucketName,
        PublicAccessBlockConfiguration: {
          BlockPublicAcls: true,
          IgnorePublicAcls: true,
          BlockPublicPolicy: true,
          RestrictPublicBuckets: true,
        },
      })
    );
    publicAccessBlocked = true;
  } catch (err) {
    if (!isUnsupportedFeatureError(err)) {
      throw err;
    }
    logger.warn(`[Storage Init] PutPublicAccessBlock not supported for '${bucketName}' (${err?.name || 'NotImplemented'}); using default private bucket posture.`);
  }

  let privateAclApplied = false;
  try {
    await client.send(
      new PutBucketAclCommand({
        Bucket: bucketName,
        ACL: 'private',
      })
    );
    privateAclApplied = true;
  } catch (err) {
    if (!isUnsupportedFeatureError(err)) {
      throw err;
    }
    logger.warn(`[Storage Init] PutBucketAcl not supported for '${bucketName}' (${err?.name || 'NotImplemented'}); relying on private bucket defaults.`);
  }

  let versioningEnabled = false;
  try {
    await client.send(
      new PutBucketVersioningCommand({
        Bucket: bucketName,
        VersioningConfiguration: { Status: 'Enabled' },
      })
    );
    versioningEnabled = true;
  } catch (err) {
    if (!isUnsupportedFeatureError(err)) {
      throw err;
    }
    logger.warn(`[Storage Init] PutBucketVersioning not supported for '${bucketName}' (${err?.name || 'NotImplemented'}).`);
  }

  let encryptionEnabled = false;
  let bucketOwnerEnforced = false;
  if (options.enforceAwsHardening) {
    try {
      await client.send(
        new PutBucketEncryptionCommand({
          Bucket: bucketName,
          ServerSideEncryptionConfiguration: {
            Rules: [{ ApplyServerSideEncryptionByDefault: { SSEAlgorithm: 'AES256' }, BucketKeyEnabled: true }],
          },
        })
      );
      encryptionEnabled = true;
    } catch (err) {
      if (!isUnsupportedFeatureError(err)) throw err;
      logger.warn(`[Storage Init] PutBucketEncryption not supported for '${bucketName}'.`);
    }

    try {
      await client.send(
        new PutBucketOwnershipControlsCommand({
          Bucket: bucketName,
          OwnershipControls: { Rules: [{ ObjectOwnership: 'BucketOwnerEnforced' }] },
        })
      );
      bucketOwnerEnforced = true;
    } catch (err) {
      if (!isUnsupportedFeatureError(err)) throw err;
      logger.warn(`[Storage Init] PutBucketOwnershipControls not supported for '${bucketName}'.`);
    }
  }

  return {
    bucket: bucketName,
    status,
    publicAccessBlocked,
    privateAclApplied,
    versioningEnabled,
    encryptionEnabled,
    bucketOwnerEnforced,
  };
}

/**
 * Waits for S3 endpoint reachability and idempotently initializes all target buckets.
 */
export async function initializeStorage({
  env = process.env,
  client,
  logger = console,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
} = {}) {
  const config = resolveStorageConfig(env);

  if (!client && (!config.accessKeyId || !config.secretAccessKey)) {
    throw new Error('Missing S3_ACCESS_KEY or S3_SECRET_KEY environment variables for storage initialization.');
  }

  const s3Client =
    client ||
    new S3Client({
      region: config.region,
      endpoint: config.endpoint,
      forcePathStyle: config.forcePathStyle,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });

  const createFallbackClient =
    client || config.region === 'us-east-1'
      ? null
      : new S3Client({
          region: 'us-east-1',
          endpoint: config.endpoint,
          forcePathStyle: config.forcePathStyle,
          credentials: {
            accessKeyId: config.accessKeyId,
            secretAccessKey: config.secretAccessKey,
          },
        });

  logger.log(
    `[Storage Init] Initializing buckets on endpoint=${config.endpoint} region=${config.region} pathStyle=${config.forcePathStyle}`
  );

  let lastError = null;
  for (let attempt = 1; attempt <= config.maxRetries; attempt++) {
    try {
      const results = [];
      for (const bucket of config.buckets) {
        const res = await ensurePrivateVersionedBucket(s3Client, bucket, logger, createFallbackClient, {
          enforceAwsHardening: config.isAwsS3,
        });
        results.push(res);
      }
      logger.log('[Storage Init] Private S3 buckets initialized:', JSON.stringify(results));
      return results;
    } catch (err) {
      lastError = err;
      // Only retry transient connectivity / startup errors, not missing-credential config errors
      if (attempt < config.maxRetries) {
        logger.warn(
          `[Storage Init] Attempt ${attempt}/${config.maxRetries} waiting for S3 endpoint readiness: ${err?.name || 'Error'}`
        );
        await sleep(config.retryDelayMs);
      }
    }
  }

  throw lastError;
}

const isDirectExecution =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectExecution) {
  initializeStorage()
    .then(() => {
      process.exit(0);
    })
    .catch((err) => {
      console.error('[Storage Init Failed]:', err?.name || 'Error', err?.message || err);
      process.exit(1);
    });
}
