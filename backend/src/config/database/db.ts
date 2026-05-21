import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { env } from '@config/env';
import logger from '@utils/logger';
import * as schema from '@config/database/schema';

/**
 * Single shared connection pool for the process. The pool lazily opens
 * connections, so importing this module does not hit the database.
 */
export const pool = new Pool({
  connectionString: env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
});

// Surfaces errors raised on idle clients (e.g. the DB dropping the connection).
pool.on('error', (error) => {
  logger.error('Unexpected database pool error', {
    error: error.message,
    stack: error.stack,
  });
});

/**
 * Drizzle instance bound to the pool. Import this everywhere the app
 * needs database access — never construct another pool.
 */
export const db = drizzle(pool, { schema, logger: env.isDevelopment });

/** Closes the pool — call on graceful shutdown or at the end of scripts. */
export async function closeDatabase(): Promise<void> {
  await pool.end();
  logger.info('Database pool closed');
}
