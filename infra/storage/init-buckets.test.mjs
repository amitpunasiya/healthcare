import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CreateBucketCommand,
  HeadBucketCommand,
  PutBucketAclCommand,
  PutBucketEncryptionCommand,
  PutBucketOwnershipControlsCommand,
  PutBucketVersioningCommand,
  PutPublicAccessBlockCommand,
} from '@aws-sdk/client-s3';
import { ensurePrivateVersionedBucket, initializeStorage, isAwsS3Endpoint, resolveStorageConfig } from './init-buckets.mjs';

function createMockS3Client({ existingBuckets = [], unsupportedCommands = [] } = {}) {
  const buckets = new Map();
  for (const name of existingBuckets) {
    buckets.set(name, { publicBlocked: false, acl: null, versioning: 'Suspended' });
  }
  const commands = [];

  return {
    buckets,
    commands,
    async send(cmd) {
      const cmdName = cmd.constructor.name;
      commands.push({ type: cmdName, input: cmd.input });

      if (unsupportedCommands.includes(cmdName)) {
        const err = new Error(`${cmdName} not implemented`);
        err.name = 'NotImplemented';
        err.$metadata = { httpStatusCode: 501 };
        throw err;
      }

      if (cmd instanceof HeadBucketCommand) {
        if (!buckets.has(cmd.input.Bucket)) {
          const err = new Error('NotFound');
          err.name = 'NotFound';
          err.$metadata = { httpStatusCode: 404 };
          throw err;
        }
        return {};
      }

      if (cmd instanceof CreateBucketCommand) {
        buckets.set(cmd.input.Bucket, { publicBlocked: false, acl: null, versioning: 'Suspended' });
        return {};
      }

      if (cmd instanceof PutPublicAccessBlockCommand) {
        buckets.get(cmd.input.Bucket).publicBlocked = true;
        return {};
      }

      if (cmd instanceof PutBucketAclCommand) {
        buckets.get(cmd.input.Bucket).acl = cmd.input.ACL;
        return {};
      }

      if (cmd instanceof PutBucketVersioningCommand) {
        buckets.get(cmd.input.Bucket).versioning = cmd.input.VersioningConfiguration?.Status;
        return {};
      }

      if (cmd instanceof PutBucketEncryptionCommand) {
        buckets.get(cmd.input.Bucket).encryption =
          cmd.input.ServerSideEncryptionConfiguration?.Rules?.[0]?.ApplyServerSideEncryptionByDefault?.SSEAlgorithm;
        return {};
      }

      if (cmd instanceof PutBucketOwnershipControlsCommand) {
        buckets.get(cmd.input.Bucket).ownership = cmd.input.OwnershipControls?.Rules?.[0]?.ObjectOwnership;
        return {};
      }

      throw new Error(`Unexpected command ${cmdName}`);
    },
  };
}

test('resolveStorageConfig preserves required Vitlojas bucket names and RustFS endpoint defaults', () => {
  const cfg = resolveStorageConfig({});
  assert.equal(cfg.endpoint, 'http://rustfs:9000');
  assert.equal(cfg.region, 'ap-south-1');
  assert.equal(cfg.forcePathStyle, true);
  assert.deepEqual(cfg.buckets, ['vitlojas-documents', 'vitlojas-reports']);
});

test('initializeStorage creates missing buckets with private access & versioning and is idempotent on repeat run', async () => {
  const mockClient = createMockS3Client();
  const logs = [];
  const logger = {
    log: (...args) => logs.push(args.join(' ')),
    warn: (...args) => logs.push(args.join(' ')),
  };

  const firstRun = await initializeStorage({
    env: {
      S3_ENDPOINT: 'http://rustfs:9000',
      S3_ACCESS_KEY: 'test_secret_key_id_do_not_log',
      S3_SECRET_KEY: 'test_super_secret_do_not_log',
    },
    client: mockClient,
    logger,
    sleep: async () => {},
  });

  assert.equal(firstRun.length, 2);
  assert.equal(firstRun[0].status, 'created');
  assert.equal(firstRun[1].status, 'created');
  assert.equal(mockClient.buckets.get('vitlojas-documents').publicBlocked, true);
  assert.equal(mockClient.buckets.get('vitlojas-documents').acl, 'private');
  assert.equal(mockClient.buckets.get('vitlojas-documents').versioning, 'Enabled');
  assert.equal(mockClient.buckets.get('vitlojas-reports').publicBlocked, true);
  assert.equal(mockClient.buckets.get('vitlojas-reports').versioning, 'Enabled');

  // Re-run on already initialized buckets -> must be idempotent without CreateBucketCommand
  const beforeCount = mockClient.commands.length;
  const secondRun = await initializeStorage({
    env: {
      S3_ENDPOINT: 'http://rustfs:9000',
      S3_ACCESS_KEY: 'test_secret_key_id_do_not_log',
      S3_SECRET_KEY: 'test_super_secret_do_not_log',
    },
    client: mockClient,
    logger,
    sleep: async () => {},
  });

  assert.equal(secondRun[0].status, 'already_exists');
  assert.equal(secondRun[1].status, 'already_exists');
  const secondRunCreates = mockClient.commands
    .slice(beforeCount)
    .filter((c) => c.type === 'CreateBucketCommand');
  assert.equal(secondRunCreates.length, 0);

  // Ensure secrets never appear in logs
  const joinedLogs = logs.join('\n');
  assert.equal(joinedLogs.includes('test_secret_key_id_do_not_log'), false);
  assert.equal(joinedLogs.includes('test_super_secret_do_not_log'), false);
});

test('ensurePrivateVersionedBucket gracefully handles S3 servers where PutPublicAccessBlock/ACL returns NotImplemented', async () => {
  const mockClient = createMockS3Client({
    existingBuckets: ['vitlojas-documents'],
    unsupportedCommands: ['PutPublicAccessBlockCommand', 'PutBucketAclCommand'],
  });
  const warnings = [];
  const res = await ensurePrivateVersionedBucket(mockClient, 'vitlojas-documents', {
    log: () => {},
    warn: (msg) => warnings.push(msg),
  });

  assert.equal(res.status, 'already_exists');
  assert.equal(res.publicAccessBlocked, false);
  assert.equal(res.privateAclApplied, false);
  assert.equal(res.versioningEnabled, true);
  assert.equal(warnings.length, 2);
});

test('ensurePrivateVersionedBucket retries CreateBucket without LocationConstraint on InvalidLocationConstraint', async () => {
  const primaryClient = {
    async send(cmd) {
      if (cmd instanceof HeadBucketCommand) {
        const err = new Error('NotFound');
        err.name = 'NotFound';
        err.$metadata = { httpStatusCode: 404 };
        throw err;
      }
      if (cmd instanceof CreateBucketCommand) {
        const err = new Error('InvalidLocationConstraint');
        err.name = 'InvalidLocationConstraint';
        err.$metadata = { httpStatusCode: 400 };
        throw err;
      }
      return {};
    },
  };
  const fallbackClient = createMockS3Client();
  const res = await ensurePrivateVersionedBucket(primaryClient, 'vitlojas-documents', { log: () => {}, warn: () => {} }, fallbackClient);
  assert.equal(res.status, 'created');
  assert.equal(fallbackClient.buckets.has('vitlojas-documents'), true);
});

test('AWS S3 Mumbai endpoint enables AES256 SSE encryption and BucketOwnerEnforced ownership', async () => {
  assert.equal(isAwsS3Endpoint('https://s3.ap-south-1.amazonaws.com'), true);
  assert.equal(isAwsS3Endpoint('http://rustfs:9000'), false);

  const mockClient = createMockS3Client();
  const res = await initializeStorage({
    env: {
      S3_REGION: 'ap-south-1',
      S3_ENDPOINT: 'https://s3.ap-south-1.amazonaws.com',
      S3_FORCE_PATH_STYLE: 'false',
      S3_ACCESS_KEY: 'dummy_aws_access_key_check',
      S3_SECRET_KEY: 'dummy_aws_secret_key_check',
    },
    client: mockClient,
    logger: { log: () => {}, warn: () => {} },
    sleep: async () => {},
  });

  assert.equal(res.length, 2);
  assert.equal(res[0].encryptionEnabled, true);
  assert.equal(res[0].bucketOwnerEnforced, true);
  assert.equal(mockClient.buckets.get('vitlojas-documents').encryption, 'AES256');
  assert.equal(mockClient.buckets.get('vitlojas-reports').ownership, 'BucketOwnerEnforced');
});
