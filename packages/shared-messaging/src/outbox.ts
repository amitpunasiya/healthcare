import { Pool } from 'pg';
import { v4 as uuidv4 } from 'uuid';
import { RabbitMqClient } from './rabbitmq';
import { OutboxWriteInput, PrismaOutboxWriter } from './types';

/**
 * Inserts an OutboxEvent record inside the caller's active Prisma database transaction (`tx`).
 */
export async function writeOutboxEvent<TPayload = Record<string, unknown>>(
  tx: PrismaOutboxWriter,
  input: OutboxWriteInput<TPayload>
) {
  return tx.outboxEvent.create({
    data: {
      id: input.id || uuidv4(),
      eventType: input.eventType,
      aggregateId: input.aggregateId,
      payload: input.payload,
    },
  });
}

export interface OutboxRelayOptions {
  databaseUrl: string;
  producerName: string;
  rabbitClient: RabbitMqClient;
  pollIntervalMs?: number;
  batchSize?: number;
}

/**
 * Polls PostgreSQL `outbox_events` using `FOR UPDATE SKIP LOCKED`, confirms delivery to RabbitMQ,
 * and marks `published_at = NOW()` atomically inside the same DB transaction.
 */
export class OutboxRelay {
  private readonly pool: Pool;
  private readonly pollIntervalMs: number;
  private readonly batchSize: number;
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private inFlight = false;

  constructor(private readonly opts: OutboxRelayOptions) {
    this.pool = new Pool({ connectionString: opts.databaseUrl, max: 5 });
    this.pollIntervalMs = opts.pollIntervalMs ?? 500;
    this.batchSize = opts.batchSize ?? 25;
  }

  async flushOnce(): Promise<number> {
    if (this.inFlight) return 0;
    this.inFlight = true;
    const client = await this.pool.connect();
    let publishedCount = 0;

    try {
      await client.query('BEGIN');
      const { rows } = await client.query<{
        id: string;
        event_type: string;
        aggregate_id: string;
        payload: Record<string, unknown>;
        created_at: Date;
      }>(
        `SELECT id, event_type, aggregate_id, payload, created_at
         FROM outbox_events
         WHERE published_at IS NULL
         ORDER BY created_at ASC
         LIMIT $1
         FOR UPDATE SKIP LOCKED`,
        [this.batchSize]
      );

      if (rows.length === 0) {
        await client.query('COMMIT');
        return 0;
      }

      const publishedIds: string[] = [];
      for (const row of rows) {
        await this.opts.rabbitClient.publishEvent({
          eventId: row.id,
          eventType: row.event_type,
          aggregateId: row.aggregate_id,
          producer: this.opts.producerName,
          occurredAt: new Date(row.created_at).toISOString(),
          payload: row.payload,
        });
        publishedIds.push(row.id);
      }

      await client.query(
        `UPDATE outbox_events SET published_at = NOW() WHERE id = ANY($1::uuid[])`,
        [publishedIds]
      );
      await client.query('COMMIT');
      publishedCount = publishedIds.length;
      return publishedCount;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
      this.inFlight = false;
    }
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.timer = setInterval(() => {
      if (!this.running) return;
      this.flushOnce().catch((err) => {
        console.error(`[OutboxRelay:${this.opts.producerName}] Flush error:`, err?.message || err);
      });
    }, this.pollIntervalMs);
  }

  async stop(): Promise<void> {
    this.running = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    await this.pool.end();
  }
}
