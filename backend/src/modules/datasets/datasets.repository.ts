import { and, asc, eq } from 'drizzle-orm';
import { db } from '@config/database/db';
import { datasets, datasetVersions } from '@config/database/schema';
import type { DatasetRow, DatasetVersionRow } from '@config/database/schema';
import { NotFoundError, ConflictError } from '@utils/errors';

export async function getDatasetBySlug(slug: string): Promise<DatasetRow | undefined> {
  const [dataset] = await db.select().from(datasets).where(eq(datasets.slug, slug));
  return dataset;
}

export async function getDatasetById(id: string): Promise<DatasetRow | undefined> {
  const [dataset] = await db.select().from(datasets).where(eq(datasets.id, id));
  return dataset;
}

export async function assertOwner(datasetId: string, userId: string): Promise<DatasetRow> {
  const dataset = await getDatasetById(datasetId);
  if (!dataset) throw new NotFoundError('Dataset not found');
  if (dataset.userId !== userId) throw new ConflictError('Forbidden');
  return dataset;
}

export async function getDatasetVersion(
  datasetId: string,
  version: number
): Promise<DatasetVersionRow | undefined> {
  const [row] = await db
    .select()
    .from(datasetVersions)
    .where(and(eq(datasetVersions.datasetId, datasetId), eq(datasetVersions.version, version)));
  return row;
}

export async function getDatasetVersionsByDatasetId(datasetId: string): Promise<DatasetVersionRow[]> {
  return db
    .select()
    .from(datasetVersions)
    .where(eq(datasetVersions.datasetId, datasetId))
    .orderBy(asc(datasetVersions.version));
}
