import { IdempotencyStore } from './types';

export interface RedisLikeClient {
  set(...args: any[]): Promise<any>;
  del(...args: any[]): Promise<any>;
}

/**
 * Redis-backed idempotency store preventing duplicate event side effects across consumers and retries.
 * Releases the processing lock on transient failure so delayed retries execute normally.
 */
export class RedisIdempotencyStore implements IdempotencyStore {
  constructor(
    private readonly redis: RedisLikeClient,
    private readonly prefix = 'vitlojas:idemp'
  ) {}

  private key(scope: string, eventId: string): string {
    return `${this.prefix}:${scope}:${eventId}`;
  }

  async claim(scope: string, eventId: string, lockTtlMs = 60_000): Promise<'claimed' | 'duplicate'> {
    const res = await this.redis.set(this.key(scope, eventId), 'processing', { NX: true, PX: lockTtlMs });
    return res === 'OK' ? 'claimed' : 'duplicate';
  }

  async markDone(scope: string, eventId: string, retentionTtlMs = 7 * 24 * 60 * 60 * 1000): Promise<void> {
    await this.redis.set(this.key(scope, eventId), 'done', { PX: retentionTtlMs });
  }

  async release(scope: string, eventId: string): Promise<void> {
    await this.redis.del(this.key(scope, eventId));
  }
}

/**
 * In-memory idempotency store for unit tests or standalone fallback.
 */
export class InMemoryIdempotencyStore implements IdempotencyStore {
  private readonly records = new Map<string, { state: 'processing' | 'done'; expiresAt: number }>();

  private key(scope: string, eventId: string): string {
    return `${scope}:${eventId}`;
  }

  async claim(scope: string, eventId: string, lockTtlMs = 60_000): Promise<'claimed' | 'duplicate'> {
    const k = this.key(scope, eventId);
    const existing = this.records.get(k);
    const now = Date.now();
    if (existing && existing.expiresAt > now) {
      return 'duplicate';
    }
    this.records.set(k, { state: 'processing', expiresAt: now + lockTtlMs });
    return 'claimed';
  }

  async markDone(scope: string, eventId: string, retentionTtlMs = 7 * 24 * 60 * 60 * 1000): Promise<void> {
    this.records.set(this.key(scope, eventId), { state: 'done', expiresAt: Date.now() + retentionTtlMs });
  }

  async release(scope: string, eventId: string): Promise<void> {
    this.records.delete(this.key(scope, eventId));
  }
}
