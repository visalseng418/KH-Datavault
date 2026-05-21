import { db, closeDatabase } from '@config/database/db';
import { datasetPreviews, datasets, downloads, users } from '@config/database/schema';
import logger from '@utils/logger';

/**
 * Development seed. Wipes the four tables and inserts a small, realistic
 * dataset so the API and frontend have something to render locally.
 * Not for production use.
 */
async function seed(): Promise<void> {
  logger.info('Seeding database…');

  // Delete in FK-safe order (children first).
  await db.delete(downloads);
  await db.delete(datasetPreviews);
  await db.delete(datasets);
  await db.delete(users);

  const [user] = await db
    .insert(users)
    .values({
      email: 'demo@kh-datahub.dev',
      name: 'Demo Contributor',
      googleId: 'seed-google-id-0001',
      avatarUrl: null,
      bio: 'Sample account created by the database seed script.',
    })
    .returning();

  const [population] = await db
    .insert(datasets)
    .values({
      userId: user.id,
      title: 'Cambodia Population by Province 2024',
      slug: 'cambodia-population-by-province-2024',
      description:
        'Provincial population estimates for Cambodia compiled from the 2024 census.',
      category: 'population',
      tags: ['cambodia', 'census', 'population'],
      fileKey: 'datasets/seed/cambodia-population-2024.csv',
      fileName: 'cambodia-population-2024.csv',
      fileSize: 4096,
      fileFormat: 'csv',
      rowCount: 25,
      columnCount: 3,
    })
    .returning();

  await db.insert(datasetPreviews).values({
    datasetId: population.id,
    headers: ['province', 'population', 'year'],
    rows: [
      { province: 'Phnom Penh', population: 2129000, year: 2024 },
      { province: 'Siem Reap', population: 1080000, year: 2024 },
    ],
    columnTypes: { province: 'string', population: 'number', year: 'number' },
    nullCounts: { province: 0, population: 0, year: 0 },
  });

  logger.info('Seed complete', { users: 1, datasets: 1, previews: 1 });
}

seed()
  .catch((error) => {
    logger.error('Seed failed', {
      error: error instanceof Error ? error.message : String(error),
    });
    process.exitCode = 1;
  })
  .finally(() => closeDatabase());
