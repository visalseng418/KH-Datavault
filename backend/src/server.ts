import '@config/env'; // Must be first — loads .env and crashes if any required vars are missing
import app from './app';
import logger from '@utils/logger';
import { env } from '@config/env';
import { redis } from '@config/redis';
import { initSuggestionsIndex } from '@modules/datasets/datasets.suggestions';

async function start() {
  // Verify Redis is reachable before accepting traffic
  try {
    await redis.connect();
    logger.info('Redis connected');
  } catch (err) {
    logger.error('Redis connection failed — cannot start server', {
      error: (err as Error).message,
      url: env.REDIS_URL.replace(/:\/\/.*@/, '://***@'), // redact credentials
    });
    process.exit(1);
  }

  // Build the in-memory autocomplete trie. Failure is non-fatal — suggestions
  // simply return empty until the next restart.
  try {
    await initSuggestionsIndex();
  } catch (err) {
    logger.error('Suggestions index init failed — autocomplete will be empty', {
      error: (err as Error).message,
    });
  }

  const server = app.listen(env.PORT, () => {
    logger.info(`Server running on port ${env.PORT} in ${env.NODE_ENV} mode`);
  });

  process.on('unhandledRejection', (reason) => {
    logger.error('Unhandled promise rejection', { reason });
    server.close(() => process.exit(1));
  });

  process.on('uncaughtException', (error: Error) => {
    logger.error('Uncaught exception', { error: error.message, stack: error.stack });
    server.close(() => process.exit(1));
  });
}

start();
