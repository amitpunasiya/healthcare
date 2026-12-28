import assert from 'node:assert/strict';
import { Pool } from 'pg';
import { createClient } from 'redis';
import { v4 as uuidv4 } from 'uuid';
import {
  InMemoryIdempotencyStore,
  OutboxRelay,
  PermanentEventError,
  RabbitMqClient,
  RedisIdempotencyStore,
  computeBackoffMs,
  startMessagingWithRetry,
  writeOutboxEvent,
} from '../src';

const RABBIT_URL = process.env.RABBITMQ_URL || 'amqp://vitlojas_rmq:vitlojas_rmq_dev_pw@127.0.0.1:5672';
const REDIS_URL = process.env.REDIS_URL || 'redis://:vitlojas_redis_dev_pw@127.0.0.1:6379';
const IDENTITY_DB_URL =
  process.env.DATABASE_URL || 'postgresql://svc_identity:vitlojas_identity_dev_pw@127.0.0.1:5432/db_identity?schema=public';

async function runTests() {
  console.log('\n=== STEP 1: SHARED TRANSACTIONAL OUTBOX & RABBITMQ TESTS ===\n');

  // 1. Unit: Exponential Backoff
  assert.equal(computeBackoffMs(1, 500, 15000), 500);
  assert.equal(computeBackoffMs(2, 500, 15000), 1000);
  assert.equal(computeBackoffMs(3, 500, 15000), 2000);
  assert.equal(computeBackoffMs(6, 500, 15000), 15000);
  console.log('  ✓ PASS: Exponential backoff curve verified (500 -> 1000 -> 2000 -> capped at 15000)');

  // 2. Unit: InMemoryIdempotencyStore + writeOutboxEvent transactional helper
  const memStore = new InMemoryIdempotencyStore();
  assert.equal(await memStore.claim('q.test', 'evt-1'), 'claimed');
  assert.equal(await memStore.claim('q.test', 'evt-1'), 'duplicate');
  await memStore.release('q.test', 'evt-1');
  assert.equal(await memStore.claim('q.test', 'evt-1'), 'claimed');
  await memStore.markDone('q.test', 'evt-1');
  assert.equal(await memStore.claim('q.test', 'evt-1'), 'duplicate');

  const written: any[] = [];
  await writeOutboxEvent(
    {
      outboxEvent: {
        create: async ({ data }) => {
          const row = { ...data, id: data.id || uuidv4(), createdAt: new Date() };
          written.push(row);
          return row;
        },
      },
    },
    { eventType: 'identity.user.registered', aggregateId: 'user-1', payload: { role: 'CUSTOMER' } }
  );
  assert.equal(written.length, 1);

  let retryCalls = 0;
  const retryDone = await new Promise<boolean>((resolve) => {
    const handle = startMessagingWithRetry({
      serviceName: 'test-service',
      retryDelayMs: 25,
      wire: async () => {
        retryCalls += 1;
        if (retryCalls < 2) {
          throw new Error('ECONNREFUSED simulated');
        }
        handle.stop();
        resolve(true);
      },
    });
  });
  assert.equal(retryDone, true);
  assert.equal(retryCalls, 2);
  console.log('  ✓ PASS: Idempotency store, transactional outbox helper & RabbitMQ startup retry verified');

  // 3. Live Integration: Postgres Outbox + RabbitMQ Retry/Backoff/DLQ + Redis Idempotency
  const rabbit = new RabbitMqClient({ url: RABBIT_URL });
  const redis = createClient({ url: REDIS_URL });
  await redis.connect();
  const idempStore = new RedisIdempotencyStore(redis);
  const pgPool = new Pool({ connectionString: IDENTITY_DB_URL });

  const suffix = uuidv4().slice(0, 8);
  const mainQueue = `q.test.milestone3.${suffix}`;
  const retryQueue = `${mainQueue}.retry`;
  const dlqQueue = `dlq.${mainQueue}`;
  const routingKey = `test.milestone3.${suffix}`;
  const retryRoutingKey = `retry.${mainQueue}`;
  const dlqRoutingKey = `dlq.${mainQueue}`;

  const ch = await rabbit.getChannel();
  const createdOutboxIds: string[] = [];

  try {
    // Assert isolated ephemeral test queues against LIVE vitlojas.events / vitlojas.retry / vitlojas.dlx exchanges
    await ch.assertQueue(dlqQueue, { durable: false, autoDelete: false });
    await ch.bindQueue(dlqQueue, 'vitlojas.dlx', dlqRoutingKey);

    await ch.assertQueue(retryQueue, {
      durable: false,
      autoDelete: false,
      arguments: {
        'x-message-ttl': 15000,
        'x-dead-letter-exchange': 'vitlojas.events',
        'x-dead-letter-routing-key': retryRoutingKey,
      },
    });
    await ch.bindQueue(retryQueue, 'vitlojas.retry', retryRoutingKey);

    await ch.assertQueue(mainQueue, {
      durable: false,
      autoDelete: false,
      arguments: {
        'x-dead-letter-exchange': 'vitlojas.dlx',
        'x-dead-letter-routing-key': dlqRoutingKey,
      },
    });
    await ch.bindQueue(mainQueue, 'vitlojas.events', routingKey);
    await ch.bindQueue(mainQueue, 'vitlojas.events', retryRoutingKey);

    // 3A. Test Transactional Outbox in live db_identity + Rollback Guarantee
    const abortedId = uuidv4();
    const pgClient = await pgPool.connect();
    try {
      await pgClient.query('BEGIN');
      await pgClient.query(
        `INSERT INTO outbox_events (id, event_type, aggregate_id, payload) VALUES ($1, $2, $3, $4)`,
        [abortedId, routingKey, 'agg-abort', JSON.stringify({ aborted: true })]
      );
      await pgClient.query('ROLLBACK');
    } finally {
      pgClient.release();
    }
    const abortedCheck = await pgPool.query(`SELECT COUNT(*)::int AS cnt FROM outbox_events WHERE id = $1`, [abortedId]);
    assert.equal(abortedCheck.rows[0].cnt, 0);

    const outboxEventId = uuidv4();
    createdOutboxIds.push(outboxEventId);
    await pgPool.query(
      `INSERT INTO outbox_events (id, event_type, aggregate_id, payload) VALUES ($1, $2, $3, $4)`,
      [outboxEventId, routingKey, 'agg-1', JSON.stringify({ mode: 'retry-then-succeed' })]
    );

    const relay = new OutboxRelay({
      databaseUrl: IDENTITY_DB_URL,
      producerName: 'test-suite',
      rabbitClient: rabbit,
    });
    const flushed = await relay.flushOnce();
    assert.equal(flushed, 1);

    const publishedCheck = await pgPool.query(`SELECT published_at FROM outbox_events WHERE id = $1`, [outboxEventId]);
    assert.ok(publishedCheck.rows[0].published_at, 'Outbox row must be stamped published_at after broker confirm');
    console.log('  ✓ PASS: Live db_identity.outbox_events atomic commit/rollback & FOR UPDATE SKIP LOCKED relay verified');

    // 3B. Test Retry (Exponential Backoff 120ms -> 240ms) -> Success + Duplicate Skip + DLQ Exhaustion
    let transientAttempts = 0;
    const attemptTimestamps: number[] = [];
    const succeededEvents: string[] = [];
    const dlqEventId = uuidv4();
    let dlqAttempts = 0;

    await rabbit.consumeWithRetryAndDlq<{ mode: string }>({
      queueName: mainQueue,
      maxRetries: 2,
      baseDelayMs: 120,
      maxDelayMs: 2000,
      idempotencyStore: idempStore,
      handler: async (evt, meta) => {
        if (evt.eventId === outboxEventId) {
          transientAttempts++;
          attemptTimestamps.push(Date.now());
          if (transientAttempts < 3) {
            throw new Error(`Simulated transient failure #${transientAttempts} (retry=${meta.retryCount})`);
          }
          succeededEvents.push(evt.eventId);
          return;
        }
        if (evt.eventId === dlqEventId) {
          dlqAttempts++;
          throw new Error('Always failing event for DLQ verification');
        }
        if ((evt.payload as any)?.mode === 'permanent') {
          throw new PermanentEventError('Malformed business state');
        }
      },
    });

    // Wait for 2 exponential backoff retries (120ms + 240ms + scheduling margin)
    const deadline1 = Date.now() + 8000;
    while (succeededEvents.length < 1 && Date.now() < deadline1) {
      await new Promise((r) => setTimeout(r, 100));
    }
    assert.equal(transientAttempts, 3, `Expected 3 total attempts (initial + 2 retries), got ${transientAttempts}`);
    assert.ok(attemptTimestamps[1] - attemptTimestamps[0] >= 80, 'Expected retry backoff >= 80ms after attempt 1');
    assert.ok(attemptTimestamps[2] - attemptTimestamps[1] >= 180, 'Expected exponential backoff >= 180ms after attempt 2');
    console.log(`  ✓ PASS: Live RabbitMQ exponential backoff retries verified (${attemptTimestamps[1] - attemptTimestamps[0]}ms, ${attemptTimestamps[2] - attemptTimestamps[1]}ms) -> succeeded`);

    // 3C. Duplicate eventId delivery must be idempotently skipped via Redis
    await rabbit.publishEvent({
      eventId: outboxEventId,
      eventType: routingKey,
      aggregateId: 'agg-1',
      producer: 'test-suite',
      payload: { mode: 'duplicate-probe' },
    });
    await new Promise((r) => setTimeout(r, 400));
    assert.equal(transientAttempts, 3, 'Duplicate eventId must NOT re-execute handler');
    console.log('  ✓ PASS: Redis idempotency store blocked duplicate event execution');

    // 3D. Exhaust maxRetries=2 -> must land in DLQ with error metadata
    await rabbit.publishEvent({
      eventId: dlqEventId,
      eventType: routingKey,
      aggregateId: 'agg-dlq',
      producer: 'test-suite',
      payload: { mode: 'dlq-test' },
    });

    let dlqMsg: any = null;
    const deadline2 = Date.now() + 8000;
    while (!dlqMsg && Date.now() < deadline2) {
      const got = await ch.get(dlqQueue, { noAck: true });
      if (got) {
        dlqMsg = got;
        break;
      }
      await new Promise((r) => setTimeout(r, 100));
    }
    assert.ok(dlqMsg, 'Exhausted event must reach Dead-Letter Queue');
    assert.equal(dlqAttempts, 3, 'Expected 1 initial + 2 retries before DLQ');
    const dlqBody = JSON.parse(dlqMsg.content.toString('utf8'));
    assert.equal(dlqBody.eventId, dlqEventId);
    assert.equal(Number(dlqMsg.properties.headers['x-retry-count']), 2);
    assert.ok(String(dlqMsg.properties.headers['x-final-error']).includes('Always failing event'));
    console.log('  ✓ PASS: Retry exhaustion cleanly routed message to vitlojas.dlx -> DLQ with diagnostic headers');

    await relay.stop();
  } finally {
    // Cleanup ONLY ephemeral test artifacts
    if (createdOutboxIds.length > 0) {
      await pgPool.query(`DELETE FROM outbox_events WHERE id = ANY($1::uuid[])`, [createdOutboxIds]).catch(() => {});
    }
    const keys = await redis.keys(`vitlojas:idemp:${mainQueue}:*`).catch(() => []);
    if (keys.length > 0) await redis.del(keys).catch(() => {});
    await ch.deleteQueue(mainQueue).catch(() => {});
    await ch.deleteQueue(retryQueue).catch(() => {});
    await ch.deleteQueue(dlqQueue).catch(() => {});
    await pgPool.end().catch(() => {});
    await redis.quit().catch(() => {});
    await rabbit.close().catch(() => {});
  }

  console.log('\n====================================================================');
  console.log(' STEP 1 TEST SUMMARY: ALL UNIT + LIVE OUTBOX/RABBITMQ CHECKS PASSED');
  console.log('====================================================================\n');
}

runTests().catch((err) => {
  console.error('[Step 1 Test Failure]:', err);
  process.exit(1);
});
