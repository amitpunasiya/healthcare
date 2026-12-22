export interface DomainEventEnvelope<TPayload = Record<string, unknown>> {
  eventId: string;
  eventType: string;
  aggregateId: string;
  producer: string;
  occurredAt: string;
  payload: TPayload;
}

export interface OutboxWriteInput<TPayload = Record<string, unknown>> {
  id?: string;
  eventType: string;
  aggregateId: string;
  payload: TPayload;
}

/**
 * Structural subset of Prisma transaction client (or PrismaClient) for outbox writes.
 */
export interface PrismaOutboxWriter {
  outboxEvent: {
    create(args: {
      data: {
        id?: string;
        eventType: string;
        aggregateId: string;
        payload: any;
      };
    }): Promise<{ id: string; eventType: string; aggregateId: string; createdAt: Date }>;
  };
}

export interface IdempotencyStore {
  /**
   * Attempts to claim an event for processing.
   * Returns 'claimed' if processing should run, 'duplicate' if already processed or currently locked.
   */
  claim(scope: string, eventId: string, lockTtlMs?: number): Promise<'claimed' | 'duplicate'>;
  /** Marks event permanently processed within dedup TTL window. */
  markDone(scope: string, eventId: string, retentionTtlMs?: number): Promise<void>;
  /** Releases lock if handler failed transiently so retries can execute. */
  release(scope: string, eventId: string): Promise<void>;
}

export class PermanentEventError extends Error {
  public readonly retryable = false;
  constructor(message: string) {
    super(message);
    this.name = 'PermanentEventError';
  }
}

export interface ConsumerRetryOptions<TPayload = Record<string, unknown>> {
  queueName: string;
  retryExchange?: string;
  retryRoutingKey?: string;
  dlxExchange?: string;
  dlqRoutingKey?: string;
  maxRetries?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  prefetch?: number;
  idempotencyStore?: IdempotencyStore;
  handler: (event: DomainEventEnvelope<TPayload>, meta: { retryCount: number; routingKey: string }) => Promise<void>;
}
