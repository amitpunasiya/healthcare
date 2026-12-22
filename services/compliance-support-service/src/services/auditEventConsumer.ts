import { PrismaClient } from '@prisma/client';
import {
  DomainEventEnvelope,
  PermanentEventError,
  RabbitMqClient,
  RedisIdempotencyStore,
} from '@vitlojas/shared-messaging';
import { createClient, RedisClientType } from 'redis';
import { v5 as uuidv5 } from 'uuid';
import { complianceConfig } from '../config';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const AUDIT_EVENT_UUID_NS = '6f4d3b8e-2a4c-4c9a-9e0d-5a1e6c9f4b21';

/**
 * Consumes identity, payment, settlement, and compliance audit events from `q.audit.events`
 * with Redis deduplication + deterministic Postgres idempotency, retry backoff, and DLQ handling.
 */
export class AuditEventConsumer {
  private redis: RedisClientType | null = null;
  private redisConnected = false;
  private idempotencyStore: RedisIdempotencyStore | undefined;

  constructor(
    private readonly prisma: PrismaClient,
    redisUrl = complianceConfig.redisUrl
  ) {
    if (redisUrl) {
      this.redis = createClient({ url: redisUrl });
      this.redis.on('ready', () => {
        this.redisConnected = true;
      });
      this.redis.on('error', () => {
        this.redisConnected = false;
      });
      this.idempotencyStore = new RedisIdempotencyStore(this.redis as any, 'vitlojas:idemp:audit');
    }
  }

  async connectRedis(): Promise<void> {
    if (!this.redis || this.redisConnected) return;
    try {
      await this.redis.connect();
      this.redisConnected = (await this.redis.ping()) === 'PONG';
    } catch {
      this.redisConnected = false;
    }
  }

  async disconnectRedis(): Promise<void> {
    if (!this.redis || !this.redisConnected) return;
    await this.redis.quit().catch(() => {});
    this.redisConnected = false;
  }

  async handleEvent(envelope: DomainEventEnvelope<any>): Promise<{ recorded: boolean; auditId: string }> {
    if (!envelope || !envelope.eventId || !envelope.eventType || !envelope.aggregateId) {
      throw new PermanentEventError('Malformed audit event envelope: missing eventId, eventType, or aggregateId');
    }

    const p = (envelope.payload || {}) as Record<string, any>;
    const rawActor = String(
      p.actorUserId || p.adminUserId || p.userId || p.providerId || p.customerId || envelope.aggregateId || ''
    );
    const actorUserId = UUID_REGEX.test(rawActor)
      ? rawActor
      : uuidv5(`actor:${rawActor || envelope.producer || 'system'}`, AUDIT_EVENT_UUID_NS);

    const actorRole = String(p.actorRole || p.role || envelope.producer || 'SYSTEM')
      .toUpperCase()
      .slice(0, 32);

    const action = String(envelope.eventType).slice(0, 64);
    const targetType = String(envelope.eventType.split('.')[0] || 'SYSTEM')
      .toUpperCase()
      .slice(0, 32);
    const targetId = String(envelope.aggregateId).slice(0, 64);
    const reason = String(p.reason || p.rejectionReason || p.blockedReason || p.status || '').slice(0, 500);

    // Deterministic primary key from eventId guarantees DB-level idempotency even across Redis restarts
    const deterministicId = uuidv5(String(envelope.eventId), AUDIT_EVENT_UUID_NS);

    await this.prisma.complianceAuditLog.upsert({
      where: { id: deterministicId },
      update: {},
      create: {
        id: deterministicId,
        actorUserId,
        actorRole,
        action,
        targetType,
        targetId,
        reason,
        metadata: {
          eventId: envelope.eventId,
          producer: envelope.producer,
          occurredAt: envelope.occurredAt,
          payload: p,
        },
      },
    });

    return { recorded: true, auditId: deterministicId };
  }

  async startRabbitConsumer(
    rabbit: RabbitMqClient,
    opts?: { queueName?: string; dlqRoutingKey?: string; maxRetries?: number; baseDelayMs?: number }
  ): Promise<{ consumerTag: string }> {
    return rabbit.consumeWithRetryAndDlq({
      queueName: opts?.queueName || 'q.audit.events',
      dlqRoutingKey: opts?.dlqRoutingKey,
      maxRetries: opts?.maxRetries ?? 3,
      baseDelayMs: opts?.baseDelayMs ?? 1000,
      maxDelayMs: 15000,
      prefetch: 20,
      idempotencyStore: this.redisConnected ? this.idempotencyStore : undefined,
      handler: async (envelope) => {
        await this.handleEvent(envelope);
      },
    });
  }
}
