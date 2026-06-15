import Redis from 'ioredis';
import { env } from '@config/env';

/**
 * Single shared Redis client for the process.
 * Uses lazyConnect so the constructor never throws — actual connection
 * is established (and failures surfaced) in server.ts at startup.
 */
export const redis = new Redis(env.REDIS_URL, {
  lazyConnect: true,
  // Fail fast on individual commands — the cache helpers treat errors as misses.
  maxRetriesPerRequest: 1,
  // Back off up to 3 s, give up after 3 attempts. Production deployments
  // should have Redis in the same VPC so transient failures are rare.
  retryStrategy: (times) => (times > 3 ? null : Math.min(times * 200, 3000)),
  // Don't queue commands when the connection is down — prefer a cache miss
  // over blocking the request.
  enableOfflineQueue: false,
});

// Suppress unhandled-error events; errors are logged at the call site.
redis.on('error', () => {});
