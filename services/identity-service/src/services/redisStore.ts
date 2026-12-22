import { createClient, RedisClientType } from 'redis';
import { identityConfig } from '../config';

export class IdentityRedisStore {
  private client: RedisClientType | null = null;
  private connected = false;

  async connect(): Promise<void> {
    if (this.connected && this.client) return;
    const c = createClient({
      url: identityConfig.redisUrl,
      socket: {
        connectTimeout: 2000,
        reconnectStrategy: (retries) => (retries > 2 ? false : 200),
      },
    }) as RedisClientType;

    c.on('error', (err) => {
      console.error('[IdentityRedis] Error:', err?.message || err);
    });

    await c.connect();
    this.client = c;
    this.connected = true;
  }

  getClient(): RedisClientType | null {
    return this.connected ? this.client : null;
  }

  async ping(): Promise<boolean> {
    if (!this.client || !this.connected) return false;
    try {
      const pong = await this.client.ping();
      return pong === 'PONG';
    } catch {
      return false;
    }
  }

  async safeGet(key: string): Promise<string | null> {
    if (!this.client || !this.connected) return null;
    try {
      return await this.client.get(key);
    } catch {
      return null;
    }
  }

  async safeSetEx(key: string, ttlSeconds: number, value: string): Promise<boolean> {
    if (!this.client || !this.connected) return false;
    try {
      await this.client.setEx(key, ttlSeconds, value);
      return true;
    } catch {
      return false;
    }
  }

  async safeDel(...keys: string[]): Promise<void> {
    if (!this.client || !this.connected || keys.length === 0) return;
    try {
      await this.client.del(keys);
    } catch {
      // ignore on Redis outage
    }
  }

  async safeIncrWithTtl(key: string, ttlSeconds: number): Promise<number | null> {
    if (!this.client || !this.connected) return null;
    try {
      const count = await this.client.incr(key);
      if (count === 1) {
        await this.client.expire(key, ttlSeconds);
      }
      return count;
    } catch {
      return null;
    }
  }

  async safeSAdd(key: string, member: string, ttlSeconds: number): Promise<void> {
    if (!this.client || !this.connected) return;
    try {
      await this.client.sAdd(key, member);
      await this.client.expire(key, ttlSeconds);
    } catch {
      // ignore
    }
  }

  async safeSMembers(key: string): Promise<string[]> {
    if (!this.client || !this.connected) return [];
    try {
      return await this.client.sMembers(key);
    } catch {
      return [];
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
