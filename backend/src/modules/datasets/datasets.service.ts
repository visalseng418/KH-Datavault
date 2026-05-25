import { randomUUID } from 'crypto';
import { and, desc, eq, inArray, or, sql } from 'drizzle-orm';
import { db } from '@config/database/db';
import { datasets, datasetPreviews, downloads, upvotes, users } from '@config/database/schema';
import type { DatasetRow } from '@config/database/schema';
import { uploadFile, deleteFile, getPresignedUrl } from '@config/r2';
import { env } from '@config/env';
import { slugify } from '@utils/slugify';
import { ConflictError, NotFoundError } from '@utils/errors';
import logger from '@utils/logger';
import { parsePreview } from '@modules/datasets/datasets.preview';
import type { CreateDatasetInput, ListDatasetsInput } from '@modules/datasets/datasets.validator';
import { fileFormatEnum } from '@config/database/schema';

type FileFormat = (typeof fileFormatEnum.enumValues)[number];

const CONTENT_TYPES: Record<FileFormat, string> = {
  csv: 'text/csv',
  json: 'application/json',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  parquet: 'application/octet-stream',
  zip: 'application/zip',
};

// --- Helpers ------------------------------------------------------------------

async function generateUniqueSlug(title: string): Promise<string> {
  const base = slugify(title);
  let slug = base;
  let attempt = 0;

  while (true) {
    const [existing] = await db
      .select({ id: datasets.id })
      .from(datasets)
      .where(eq(datasets.slug, slug));
    if (!existing) return slug;
    slug = `${base}-${++attempt}`;
  }
}

// Columns safe to send to the client — never expose fileKey or searchVector.
const PUBLIC_COLUMNS = {
  id: datasets.id,
  userId: datasets.userId,
  title: datasets.title,
  slug: datasets.slug,
  description: datasets.description,
  category: datasets.category,
  tags: datasets.tags,
  fileName: datasets.fileName,
  fileSize: datasets.fileSize,
  fileFormat: datasets.fileFormat,
  rowCount: datasets.rowCount,
  columnCount: datasets.columnCount,
  downloadCount: datasets.downloadCount,
  upvoteCount: datasets.upvoteCount,
  isPublic: datasets.isPublic,
  createdAt: datasets.createdAt,
  updatedAt: datasets.updatedAt,
};

const AUTHOR_COLUMNS = {
  id: users.id,
  name: users.name,
  avatarUrl: users.avatarUrl,
  bio: users.bio,
};

export interface DatasetSummary {
  id: string;
  userId: string;
  title: string;
  slug: string;
  description: string;
  category: string;
  tags: string[];
  fileName: string;
  fileSize: number;
  fileFormat: string;
  rowCount: number | null;
  columnCount: number | null;
  downloadCount: number;
  upvoteCount: number;
  isPublic: boolean;
  createdAt: Date;
  updatedAt: Date;
  author: { id: string; name: string; avatarUrl: string | null; bio: string | null };
  hasUpvoted: boolean;
}

export interface ListDatasetsResult {
  data: DatasetSummary[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

// --- Upload -------------------------------------------------------------------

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

// --- Stats --------------------------------------------------------------------

export async function getDatasetStats(): Promise<{
  total: number;
  categoryCount: number;
  formatCount: number;
}> {
  // formatCount comes from the enum — it's a platform capability, not a DB aggregate.
  const [result] = await db
    .select({
      total: sql<number>`count(*) filter (where ${datasets.isPublic} = true)::int`,
      categoryCount: sql<number>`count(distinct ${datasets.category})::int`,
    })
    .from(datasets);

  return {
    total: result?.total ?? 0,
    categoryCount: result?.categoryCount ?? 0,
    formatCount: fileFormatEnum.enumValues.length,
  };
}

// --- Browse & search ----------------------------------------------------------

export async function listDatasets(input: ListDatasetsInput, userId?: string): Promise<ListDatasetsResult> {
  const { search, category, format, tags, sort, page, limit } = input;

  // Build WHERE conditions — always restrict to public datasets.
  const conditions = [eq(datasets.isPublic, true)];

  if (search) {
    conditions.push(
      sql`${datasets.searchVector} @@ websearch_to_tsquery('english', ${search})`
    );
  }
  if (category) conditions.push(eq(datasets.category, category));
  if (format) conditions.push(eq(datasets.fileFormat, format));
  if (tags?.length) {
    // Match datasets that contain ANY of the requested tags.
    conditions.push(or(...tags.map((t) => sql`${t} = ANY(${datasets.tags})`)!)!);
  }

  const where = and(...conditions);

  // Run count and page query in parallel.
  const [countResult, rows] = await Promise.all([
    db.select({ total: sql<number>`count(*)::int` }).from(datasets).where(where),
    db
      .select({ ...PUBLIC_COLUMNS, author: AUTHOR_COLUMNS })
      .from(datasets)
      .innerJoin(users, eq(datasets.userId, users.id))
      .where(where)
      .orderBy(
        search && sort === 'relevance'
          ? sql`ts_rank(${datasets.searchVector}, websearch_to_tsquery('english', ${search})) DESC`
          : sort === 'popular'
            ? desc(datasets.downloadCount)
            : desc(datasets.createdAt)
      )
      .limit(limit)
      .offset((page - 1) * limit),
  ]);

  const total = countResult[0]?.total ?? 0;

  // Resolve which datasets the current user has upvoted (single batch query).
  let upvotedIds = new Set<string>();
  if (userId && rows.length > 0) {
    const userUpvotes = await db
      .select({ datasetId: upvotes.datasetId })
      .from(upvotes)
      .where(and(eq(upvotes.userId, userId), inArray(upvotes.datasetId, rows.map((r) => r.id))));
    upvotedIds = new Set(userUpvotes.map((u) => u.datasetId));
  }

  return {
    data: rows.map((r) => ({ ...r, hasUpvoted: upvotedIds.has(r.id) })) as DatasetSummary[],
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
  };
}

// --- Detail -------------------------------------------------------------------

export async function getDatasetDetail(slug: string, userId?: string) {
  const dataset = await db.query.datasets.findFirst({
    where: eq(datasets.slug, slug),
    with: {
      preview: true,
      user: { columns: { id: true, name: true, avatarUrl: true, bio: true } },
    },
  });

  if (!dataset) throw new NotFoundError(`Dataset "${slug}" not found`);
  if (!dataset.isPublic) throw new NotFoundError(`Dataset "${slug}" not found`);

  let hasUpvoted = false;
  if (userId) {
    const [existing] = await db
      .select({ id: upvotes.id })
      .from(upvotes)
      .where(and(eq(upvotes.userId, userId), eq(upvotes.datasetId, dataset.id)));
    hasUpvoted = !!existing;
  }

  const { fileKey: _fileKey, searchVector: _sv, user, ...safe } = dataset;
  return { ...safe, author: user, hasUpvoted };
}

// --- Ownership helpers --------------------------------------------------------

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

// --- Upvote -------------------------------------------------------------------

export async function toggleUpvote(
  datasetId: string,
  userId: string
): Promise<{ upvoted: boolean; upvoteCount: number }> {
  return db.transaction(async (tx) => {
    // Attempt to delete an existing upvote first — if rows affected > 0 the user was toggling off.
    const deleted = await tx
      .delete(upvotes)
      .where(and(eq(upvotes.userId, userId), eq(upvotes.datasetId, datasetId)))
      .returning({ id: upvotes.id });

    if (deleted.length > 0) {
      const [dataset] = await tx
        .update(datasets)
        .set({ upvoteCount: sql`GREATEST(0, ${datasets.upvoteCount} - 1)` })
        .where(eq(datasets.id, datasetId))
        .returning({ upvoteCount: datasets.upvoteCount });
      if (!dataset) throw new NotFoundError('Dataset not found');
      return { upvoted: false, upvoteCount: dataset.upvoteCount };
    }

    // No existing upvote — verify dataset is accessible, then insert.
    const [target] = await tx
      .select({ id: datasets.id })
      .from(datasets)
      .where(and(eq(datasets.id, datasetId), eq(datasets.isPublic, true)));
    if (!target) throw new NotFoundError('Dataset not found');

    await tx.insert(upvotes).values({ userId, datasetId });

    const [dataset] = await tx
      .update(datasets)
      .set({ upvoteCount: sql`${datasets.upvoteCount} + 1` })
      .where(eq(datasets.id, datasetId))
      .returning({ upvoteCount: datasets.upvoteCount });

    return { upvoted: true, upvoteCount: dataset!.upvoteCount };
  });
}

// --- Delete -------------------------------------------------------------------

export async function deleteDataset(datasetId: string, userId: string): Promise<void> {
  const dataset = await assertOwner(datasetId, userId);

  await db.delete(datasets).where(eq(datasets.id, datasetId));

  await deleteFile(env.R2_DATA_BUCKET, dataset.fileKey).catch((err: unknown) =>
    logger.error('R2 cleanup failed after dataset delete', { datasetId, key: dataset.fileKey, error: err })
  );

  logger.info('Dataset deleted', { datasetId, userId });
}

// --- Download -----------------------------------------------------------------

export async function downloadDataset(
  datasetId: string,
  userId: string | undefined,
  ipAddress: string
): Promise<{ url: string; fileName: string }> {
  const dataset = await getDatasetById(datasetId);
  if (!dataset || !dataset.isPublic) throw new NotFoundError('Dataset not found');

  const [url] = await Promise.all([
    getPresignedUrl(env.R2_DATA_BUCKET, dataset.fileKey, dataset.fileName),
    db.insert(downloads).values({ datasetId, userId: userId ?? null, ipAddress }),
    db
      .update(datasets)
      .set({ downloadCount: sql`${datasets.downloadCount} + 1` })
      .where(eq(datasets.id, datasetId)),
  ]);

  logger.info('Dataset downloaded', { datasetId, userId: userId ?? 'guest' });
  return { url, fileName: dataset.fileName };
}
