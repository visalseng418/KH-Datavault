import { redis } from '@config/redis';
import logger from '@utils/logger';

// --- Key and TTL constants ----------------------------------------------------

export const CACHE_KEYS = {
  POPULAR_TAGS: 'tags:popular',
  POPULAR_CATEGORIES: 'categories:popular',
  DATASET_DETAIL: (slug: string) => `datasets:detail:${slug}`,
  DATASET_LIST: (queryHash: string) => `datasets:list:${queryHash}`,
  PLATFORM_STATS: 'datasets:stats',
  USER_PROFILE: (id: string) => `users:profile:${id}`,
  TOP_CONTRIBUTORS: 'contributors:top',
};

export const CACHE_TTL = {
  POPULAR_TAGS: 300,         // 5 min
  POPULAR_CATEGORIES: 300,   // 5 min
  DATASET_DETAIL: 300,       // 5 min
  DATASET_LIST: 120,         // 2 min
  PLATFORM_STATS: 600,       // 10 min
  USER_PROFILE: 300,         // 5 min
  TOP_CONTRIBUTORS: 300,     // 5 min
};

// --- Helpers ------------------------------------------------------------------

export async function getCache<T>(key: string): Promise<T | null> {
  try {
    const raw = await redis.get(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch (err) {
    logger.warn('Redis getCache failed', { key, error: (err as Error).message });
    return null;
  }
}

export async function setCache<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
  try {
    await redis.set(key, JSON.stringify(value), 'EX', ttlSeconds);
  } catch (err) {
    logger.warn('Redis setCache failed', { key, error: (err as Error).message });
  }
}

export async function deleteCache(key: string): Promise<void> {
  try {
    await redis.del(key);
  } catch (err) {
    logger.warn('Redis deleteCache failed', { key, error: (err as Error).message });
  }
}

/**
 * Iterates with SCAN and deletes all keys matching `pattern`.
 * Non-blocking: uses cursor-based pagination so large keyspaces don't block Redis.
 */
export async function deleteCacheByPattern(pattern: string): Promise<void> {
  try {
    let cursor = '0';
    do {
      const [nextCursor, keys] = await redis.scan(cursor, 'MATCH', pattern, 'COUNT', 100);
      cursor = nextCursor;
      if (keys.length > 0) {
        await redis.del(...keys);
      }
    } while (cursor !== '0');
  } catch (err) {
    logger.warn('Redis deleteCacheByPattern failed', { pattern, error: (err as Error).message });
  }
}
