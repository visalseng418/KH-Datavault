import { randomUUID } from 'crypto';
import { eq } from 'drizzle-orm';
import { db } from '@config/database/db';
import { datasets, datasetPreviews } from '@config/database/schema';
import type { DatasetRow } from '@config/database/schema';
import { uploadFile, deleteFile } from '@config/r2';
import { env } from '@config/env';
import { slugify } from '@utils/slugify';
import { ConflictError } from '@utils/errors';
import logger from '@utils/logger';
import { parsePreview } from '@modules/datasets/datasets.preview';
import type { CreateDatasetInput } from '@modules/datasets/datasets.validator';
import { fileFormatEnum } from '@config/database/schema';

type FileFormat = (typeof fileFormatEnum.enumValues)[number];

const CONTENT_TYPES: Record<FileFormat, string> = {
  csv: 'text/csv',
  json: 'application/json',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  parquet: 'application/octet-stream',
  zip: 'application/zip',
};

async function generateUniqueSlug(title: string): Promise<string> {
  const base = slugify(title);
  let slug = base;
  let attempt = 0;

  while (true) {
    const [existing] = await db.select({ id: datasets.id }).from(datasets).where(eq(datasets.slug, slug));
    if (!existing) return slug;
    slug = `${base}-${++attempt}`;
  }
}

export async function uploadDataset(
  userId: string,
  file: Express.Multer.File,
  input: CreateDatasetInput
): Promise<DatasetRow> {
  const ext = file.originalname.split('.').pop()!.toLowerCase() as FileFormat;
  const key = `datasets/${userId}/${randomUUID()}.${ext}`;

  await uploadFile(env.R2_DATA_BUCKET, key, file.buffer, CONTENT_TYPES[ext]);

  try {
    const slug = await generateUniqueSlug(input.title);
    const preview = parsePreview(file.buffer, ext);

    const [dataset] = await db
      .insert(datasets)
      .values({
        userId,
        title: input.title,
        slug,
        description: input.description,
        category: input.category,
        tags: input.tags,
        fileKey: key,
        fileName: file.originalname,
        fileSize: file.size,
        fileFormat: ext,
        rowCount: preview.rowCount,
        columnCount: preview.columnCount,
        isPublic: input.isPublic,
      })
      .returning();

    await db.insert(datasetPreviews).values({
      datasetId: dataset.id,
      headers: preview.headers,
      rows: preview.rows,
      columnTypes: preview.columnTypes,
      nullCounts: preview.nullCounts,
    });

    logger.info('Dataset uploaded', { datasetId: dataset.id, slug, fileSize: file.size });
    return dataset;
  } catch (error) {
    // R2 object must be cleaned up if the DB transaction fails.
    await deleteFile(env.R2_DATA_BUCKET, key).catch((cleanupErr: unknown) =>
      logger.error('R2 cleanup failed after DB error', { key, error: cleanupErr })
    );
    throw error;
  }
}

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
  if (!dataset) throw new ConflictError('Dataset not found');
  if (dataset.userId !== userId) throw new ConflictError('Forbidden');
  return dataset;
}
