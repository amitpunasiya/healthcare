export interface CachedFetchOptions {
  force?: boolean;
  ttlMs?: number;
}

/**
 * Wraps an async loader with short-lived TTL caching and concurrent in-flight deduplication.
 * Failed fetches are never cached so explicit or subsequent retries execute immediately.
 */
export function createDeduplicatedTtlLoader<T>(
  loader: () => Promise<T>,
  defaultTtlMs = 30_000
) {
  let cachedValue: T | null = null;
  let cachedAt = 0;
  let inFlight: Promise<T> | null = null;

  const load = async (options: CachedFetchOptions = {}): Promise<T> => {
    const force = Boolean(options.force);
    const ttlMs = options.ttlMs ?? defaultTtlMs;

    if (!force && cachedValue !== null && Date.now() - cachedAt < ttlMs) {
      return cachedValue;
    }

    if (!force && inFlight) {
      return inFlight;
    }

    const requestPromise = loader()
      .then((result) => {
        cachedValue = result;
        cachedAt = Date.now();
        return result;
      })
      .finally(() => {
        if (inFlight === requestPromise) {
          inFlight = null;
        }
      });

    inFlight = requestPromise;
    return requestPromise;
  };

  const clear = () => {
    cachedValue = null;
    cachedAt = 0;
    inFlight = null;
  };

  return { load, clear };
}
