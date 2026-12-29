import { NextFunction, Response } from 'express';
import { createClient, RedisClientType } from 'redis';
import { GatewayRequest } from './security';

export class GatewayRedisClient {
  private client: RedisClientType | null = null;
  private connected = false;

  constructor(private readonly redisUrl: string) {}

  async connect(): Promise<void> {
    if (this.connected && this.client) return;
    const c = createClient({
      url: this.redisUrl,
      socket: {
        connectTimeout: 2000,
        reconnectStrategy: (retries) => (retries > 2 ? false : 250),
      },
    }) as RedisClientType;
    c.on('error', (err) => {
      console.error('[GatewayRedis] Error:', err?.message || err);
    });
    await c.connect();
    this.client = c;
    this.connected = true;
  }

  async ping(): Promise<boolean> {
    if (!this.client || !this.connected) return false;
    try {
      return (await this.client.ping()) === 'PONG';
    } catch {
      return false;
    }
  }

  async get(key: string): Promise<string | null> {
    if (!this.client || !this.connected) return null;
    try {
      return await this.client.get(key);
    } catch {
      return null;
    }
  }

  async incrementWindow(key: string, windowMs: number): Promise<{ count: number; ttlMs: number } | null> {
    if (!this.client || !this.connected) return null;
    try {
      const count = await this.client.incr(key);
      let ttlMs = await this.client.pTTL(key);
      if (count === 1 || ttlMs < 0) {
        await this.client.pExpire(key, windowMs);
        ttlMs = windowMs;
      }
      return { count, ttlMs };
    } catch {
      return null;
    }
  }

  async disconnect(): Promise<void> {
    if (this.client) {
      await this.client.quit().catch(() => {});
      this.client = null;
      this.connected = false;
    }
  }
}

export function getClientIp(req: GatewayRequest): string {
  const realIp = req.headers['x-real-ip'];
  if (typeof realIp === 'string' && realIp.trim()) return realIp.trim();
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) return fwd.split(',')[0].trim();
  return req.ip || req.socket.remoteAddress || '127.0.0.1';
}

export function getUserOrIpKey(req: GatewayRequest): string {
  return req.user?.id ? `user:${req.user.id}` : `ip:${getClientIp(req)}`;
}

export function createRedisRateLimiter(
  redis: GatewayRedisClient,
  opts: {
    tierName: string;
    windowMs: number;
    max: number;
    enabled?: boolean;
    keyGenerator?: (req: GatewayRequest) => string;
  }
) {
  const fallbackStore = new Map<string, { count: number; resetAt: number }>();

  return async (req: GatewayRequest, res: Response, next: NextFunction) => {
    if (opts.enabled === false) return next();

    const identifier = opts.keyGenerator ? opts.keyGenerator(req) : getClientIp(req);
    const redisKey = `vitlojas:rl:${opts.tierName}:${identifier}`;

    let count = 0;
    let ttlMs = opts.windowMs;

    const fromRedis = await redis.incrementWindow(redisKey, opts.windowMs);
    if (fromRedis) {
      count = fromRedis.count;
      ttlMs = fromRedis.ttlMs;
    } else {
      // Safe per-process memory fallback when Redis is unreachable
      const now = Date.now();
      const existing = fallbackStore.get(redisKey);
      if (!existing || now > existing.resetAt) {
        fallbackStore.set(redisKey, { count: 1, resetAt: now + opts.windowMs });
        count = 1;
        ttlMs = opts.windowMs;
      } else {
        existing.count += 1;
        count = existing.count;
        ttlMs = Math.max(100, existing.resetAt - now);
      }
    }

    const remaining = Math.max(0, opts.max - count);
    const resetSec = Math.max(1, Math.ceil(ttlMs / 1000));
    res.setHeader('X-RateLimit-Limit', opts.max);
    res.setHeader('X-RateLimit-Remaining', remaining);
    res.setHeader('X-RateLimit-Reset', resetSec);

    if (count > opts.max) {
      res.setHeader('Retry-After', resetSec);
      return res.status(429).json({
        success: false,
        requestId: req.requestId,
        error: 'TOO_MANY_REQUESTS',
        message: `Rate limit exceeded. Please retry after ${resetSec} seconds.`,
        retryAfter: resetSec,
      });
    }

    return next();
  };
}
