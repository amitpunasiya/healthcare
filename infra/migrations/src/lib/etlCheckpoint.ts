import fs from 'fs';
import path from 'path';

export interface CollectionCheckpoint {
  status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'FAILED';
  processedCount: number;
  lastMongoId?: string;
  startedAt?: string;
  completedAt?: string;
  error?: string;
}

export interface EtlCheckpointFile {
  version: number;
  updatedAt: string;
  collections: Record<string, CollectionCheckpoint>;
}

const DEFAULT_CHECKPOINT_PATH = path.resolve(__dirname, '../../.etl-checkpoint.json');

export class EtlCheckpointStore {
  private state: EtlCheckpointFile;

  constructor(private readonly filePath = DEFAULT_CHECKPOINT_PATH) {
    this.state = this.load();
  }

  private load(): EtlCheckpointFile {
    if (fs.existsSync(this.filePath)) {
      try {
        const raw = JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
        if (raw && typeof raw === 'object' && raw.collections) {
          return raw as EtlCheckpointFile;
        }
      } catch {
        // Fall through to clean state if corrupted
      }
    }
    return {
      version: 1,
      updatedAt: new Date().toISOString(),
      collections: {},
    };
  }

  private persist(): void {
    this.state.updatedAt = new Date().toISOString();
    fs.writeFileSync(this.filePath, JSON.stringify(this.state, null, 2), 'utf8');
  }

  isCompleted(collection: string): boolean {
    return this.state.collections[collection]?.status === 'COMPLETED';
  }

  getLastMongoId(collection: string): string | undefined {
    return this.state.collections[collection]?.lastMongoId;
  }

  markStarted(collection: string): void {
    const prev = this.state.collections[collection];
    this.state.collections[collection] = {
      status: 'IN_PROGRESS',
      processedCount: prev?.processedCount || 0,
      lastMongoId: prev?.lastMongoId,
      startedAt: new Date().toISOString(),
    };
    this.persist();
  }

  recordProgress(collection: string, processedCount: number, lastMongoId?: string): void {
    const prev = this.state.collections[collection];
    this.state.collections[collection] = {
      status: 'IN_PROGRESS',
      processedCount,
      lastMongoId: lastMongoId || prev?.lastMongoId,
      startedAt: prev?.startedAt || new Date().toISOString(),
    };
    this.persist();
  }

  markCompleted(collection: string, processedCount: number): void {
    const prev = this.state.collections[collection];
    this.state.collections[collection] = {
      status: 'COMPLETED',
      processedCount,
      lastMongoId: prev?.lastMongoId,
      startedAt: prev?.startedAt || new Date().toISOString(),
      completedAt: new Date().toISOString(),
    };
    this.persist();
  }

  markFailed(collection: string, err: unknown): void {
    const prev = this.state.collections[collection];
    this.state.collections[collection] = {
      status: 'FAILED',
      processedCount: prev?.processedCount || 0,
      lastMongoId: prev?.lastMongoId,
      startedAt: prev?.startedAt,
      error: err instanceof Error ? err.message : String(err),
    };
    this.persist();
  }

  reset(): void {
    this.state = {
      version: 1,
      updatedAt: new Date().toISOString(),
      collections: {},
    };
    if (fs.existsSync(this.filePath)) {
      fs.unlinkSync(this.filePath);
    }
  }

  getSummary(): Record<string, CollectionCheckpoint> {
    return { ...this.state.collections };
  }
}

export async function runWithCheckpoint<T>(
  store: EtlCheckpointStore,
  collection: string,
  resume: boolean,
  fn: () => Promise<number>
): Promise<{ skipped: boolean; count: number }> {
  if (resume && store.isCompleted(collection)) {
    const prevCount = store.getSummary()[collection]?.processedCount || 0;
    console.log(`  [RESUME SKIP] ${collection} already completed (${prevCount} records)`);
    return { skipped: true, count: prevCount };
  }

  store.markStarted(collection);
  try {
    const count = await fn();
    store.markCompleted(collection, count);
    console.log(`  [OK] ${collection}: ${count} record(s) upserted`);
    return { skipped: false, count };
  } catch (err) {
    store.markFailed(collection, err);
    throw err;
  }
}
