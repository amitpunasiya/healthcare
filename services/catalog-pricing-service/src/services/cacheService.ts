import { createClient, RedisClientType } from 'redis';
import { catalogConfig } from '../config';

export class CatalogCacheService {
  private client: RedisClientType | null = null;
  private isConnected = false;

  constructor(private readonly redisUrl = catalogConfig.redisUrl) {
    if (redisUrl) {
      this.client = createClient({
        url: redisUrl,
        socket: { reconnectStrategy: (retries) => (retries > 2 ? false : 200) },
      });
      this.client.on('error', () => {
        this.isConnected = false;
      });
      this.client.on('ready', () => {
        this.isConnected = true;
      });
    }
  }

  async connect(): Promise<void> {
    if (!this.client || this.isConnected) return;
    try {
      await this.client.connect();
      this.isConnected = true;
    } catch {
      this.isConnected = false;
    }
  }

  async disconnect(): Promise<void> {
    if (!this.client) return;
    try {
      if (this.isConnected) await this.client.quit();
    } catch {
      // swallow on shutdown
    }
    this.isConnected = false;
  }

  async ping(): Promise<boolean> {
    if (!this.client || !this.isConnected) return false;
    try {
      const pong = await this.client.ping();
      return pong === 'PONG';
    } catch {
      return false;
    }
  }

  async getJson<T>(key: string): Promise<T | null> {
    if (!this.client || !this.isConnected) return null;
    try {
      const raw = await this.client.get(key);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  }

  async setJson(key: string, value: unknown, ttlSec = catalogConfig.cacheTtlSeconds): Promise<void> {
    if (!this.client || !this.isConnected) return;
    try {
      await this.client.set(key, JSON.stringify(value), { EX: ttlSec });
    } catch {
      // safe degradation when Redis is unavailable
    }
  }

  async invalidateCatalog(): Promise<void> {
    if (!this.client || !this.isConnected) return;
    try {
      const keys = await this.client.keys('vitlojas:catalog:*');
      if (keys.length > 0) await this.client.del(keys);
    } catch {
      // non-fatal
    }
  }
}
