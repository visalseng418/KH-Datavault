/**
 * Standalone migration runner — used by the Docker `migrate` service.
 * Runs all pending Drizzle migrations, then exits cleanly.
 *
 */
import '@config/env';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import path from 'path';
import { db, pool } from '@config/database/db';
import logger from '@utils/logger';

async function runMigrations(): Promise<void> {
  logger.info('Running database migrations…');
  await migrate(db, { migrationsFolder: path.join(process.cwd(), 'drizzle') });
  logger.info('Migrations completed successfully');
}

runMigrations()
  .then(() => pool.end())
  .catch((err: unknown) => {
    logger.error('Migration failed', { error: (err as Error).message });
    process.exitCode = 1;
    return pool.end();
  });
