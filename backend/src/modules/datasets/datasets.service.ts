import { randomUUID } from 'crypto';
import { and, desc, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import { db } from '@config/database/db';
import { datasets, datasetPreviews, datasetVersions, downloads, upvotes, bookmarks, users, fileFormatEnum } from '@config/database/schema';
import type { DatasetRow, DatasetVersionRow } from '@config/database/schema';
import { uploadFile, deleteFile, getPresignedUrl, downloadFileBuffer } from '@config/r2';
import { env } from '@config/env';
import { generateUniqueSlug } from '@utils/slugify';
import { NotFoundError, ValidationError, ForbiddenError } from '@utils/errors';
import logger from '@utils/logger';
import AdmZip from 'adm-zip';
import * as path from 'path';
import { parsePreview, parsePreviewByExt, isPreviewableExt } from '@modules/datasets/datasets.preview';
import type { CreateDatasetInput, ListDatasetsInput, UpdateDatasetInput, AddVersionInput } from '@modules/datasets/datasets.validator';
import { CONTENT_TYPES, PUBLIC_COLUMNS, AUTHOR_COLUMNS, SYSTEM_TAGS } from '@modules/datasets/datasets.constants';
import { type FileFormat, DATASET_CATEGORIES } from '@shared/types/dataset.types';
import { getDatasetById, assertOwner, getDatasetVersion, getDatasetVersionsByDatasetId } from '@modules/datasets/datasets.repository';
import { assertMagicBytesMatch } from '@modules/datasets/datasets.upload-guard';
import { assertZipSafeToExpand } from '@modules/datasets/datasets.zip-guard';
import { getCache, setCache, deleteCache, deleteCacheByPattern, CACHE_KEYS, CACHE_TTL } from '@utils/cache';
import { addDatasetToSuggestions, removeDatasetFromSuggestions } from '@modules/datasets/datasets.suggestions';
import { scanBuffer } from '@config/clamav';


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
  currentVersion: number;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  author: { id: string; name: string; avatarUrl: string | null; bio: string | null };
  hasUpvoted: boolean;
  hasBookmarked: boolean;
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
  
  // Validate the file's magic bytes against its claimed extension before any further processing.
  await assertMagicBytesMatch(file.buffer, ext);

  // If the file is a ZIP, check that it is safe to expand before proceeding.
  if (ext === 'zip' || ext === 'xlsx') {
  await assertZipSafeToExpand(file.buffer); 
  }

  // Malware Scan BEFORE anything touches R2 or the DB
  const { isInfected, viruses } = await scanBuffer(file.buffer);
  if (isInfected) {
    logger.warn('Dataset upload rejected — malware detected', {
      userId,
      filename: file.originalname,
      viruses,
    });
    throw new ValidationError('This file failed a security scan and cannot be uploaded');
  }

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

    addDatasetToSuggestions(dataset.title, dataset.tags);

    // New dataset affects list results, platform stats, category counts, and contributor rankings
    await Promise.all([
      deleteCacheByPattern('datasets:list:*'),
      deleteCache(CACHE_KEYS.PLATFORM_STATS),
      deleteCache(CACHE_KEYS.POPULAR_CATEGORIES),
      deleteCache(CACHE_KEYS.TOP_CONTRIBUTORS),
    ]);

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
  contributorCount: number;
}> {
  const cached = await getCache<{
    total: number;
    categoryCount: number;
    formatCount: number;
    contributorCount: number;
  }>(CACHE_KEYS.PLATFORM_STATS);
  if (cached) return cached;

  // categoryCount and formatCount come from the shared constants — platform capabilities, not DB aggregates.
  const [result] = await db
    .select({
      total: sql<number>`count(*) filter (where ${datasets.isPublic} = true)::int`,
      contributorCount: sql<number>`count(distinct ${datasets.userId}) filter (where ${datasets.isPublic} = true)::int`,
    })
    .from(datasets);

  const stats = {
    total: result?.total ?? 0,
    categoryCount: DATASET_CATEGORIES.length,
    formatCount: fileFormatEnum.enumValues.length,
    contributorCount: result?.contributorCount ?? 0,
  };

  await setCache(CACHE_KEYS.PLATFORM_STATS, stats, CACHE_TTL.PLATFORM_STATS);
  return stats;
}

// --- Browse & search ----------------------------------------------------------

/**
 * Canonicalise a list query into a stable cache key. Two semantically
 * equivalent requests (case differences, whitespace, tag-array order) hash
 * to the same string — eliminates cache fragmentation under real traffic.
 */
function normalizeListInputKey(input: ListDatasetsInput): string {
  const normalized = {
    search: input.search?.trim().toLowerCase().replace(/\s+/g, ' ') || undefined,
    category: input.category,
    format: input.format,
    tags: input.tags?.length ? [...input.tags].map((t) => t.toLowerCase()).sort() : undefined,
    sort: input.sort,
    page: input.page,
    limit: input.limit,
  };
  return JSON.stringify(normalized);
}

export async function listDatasets(input: ListDatasetsInput, userId?: string): Promise<ListDatasetsResult> {
  // Only cache anonymous requests — authenticated responses include per-user
  // hasUpvoted / hasBookmarked fields that vary by user.
  // Skip cache for popular sort — download counts change on every download.
  if (!userId && input.sort !== 'popular') {
    const cacheKey = CACHE_KEYS.DATASET_LIST(normalizeListInputKey(input));
    const cached = await getCache<ListDatasetsResult>(cacheKey);
    if (cached) return cached;
  }

  const { search, category, format, tags, sort, page, limit } = input;

  // Hoist tsQuery so both WHERE and ORDER BY reference the same expression.
  // Single clean word → to_tsquery with :* prefix matching (touris → tourism).
  // Multi-word or special chars → websearch_to_tsquery (safe with any input).
  const isCleanSingleWord = search ? /^[a-zA-Z0-9]+$/.test(search.trim()) : false;
  const tsQuery = search
    ? isCleanSingleWord
      ? sql`to_tsquery('english', ${search.trim() + ':*'})`
      : sql`websearch_to_tsquery('english', ${search})`
    : null;

  // Build WHERE conditions — public, non-archived datasets only.
  const conditions = [eq(datasets.isPublic, true), isNull(datasets.archivedAt)];

  if (search && tsQuery) {
    // Four-way OR: FTS for whole-word + ranked matches, ILIKE for substrings,
    // trigram `<%` (word_similarity) operator for typo tolerance ("cmbodia" → "cambodia").
    // `%` (similarity) compares against the whole title — denominator is too
    // large for long titles, so typos fall below threshold. `<%` compares
    // against the closest word/extent inside the title instead.
    // All four branches use GIN indexes (search_vector, title trgm, desc trgm).
    conditions.push(
      sql`(
        ${datasets.searchVector} @@ ${tsQuery}
        OR ${datasets.title} ILIKE ${'%' + search + '%'}
        OR ${datasets.description} ILIKE ${'%' + search + '%'}
        OR ${search} <% ${datasets.title}
      )`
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
        search && sort === 'relevance' && tsQuery
          ? sql`CASE WHEN ${datasets.searchVector} @@ ${tsQuery} THEN ts_rank(${datasets.searchVector}, ${tsQuery}) ELSE 0 END DESC`
          : sort === 'popular'
            ? desc(datasets.downloadCount)
            : desc(datasets.createdAt)
      )
      .limit(limit)
      .offset((page - 1) * limit),
  ]);

  const total = countResult[0]?.total ?? 0;

  // Resolve upvotes and bookmarks for the current user in two batch queries.
  let upvotedIds = new Set<string>();
  let bookmarkedIds = new Set<string>();
  if (userId && rows.length > 0) {
    const datasetIds = rows.map((r) => r.id);
    const [userUpvotes, userBookmarks] = await Promise.all([
      db
        .select({ datasetId: upvotes.datasetId })
        .from(upvotes)
        .where(and(eq(upvotes.userId, userId), inArray(upvotes.datasetId, datasetIds))),
      db
        .select({ datasetId: bookmarks.datasetId })
        .from(bookmarks)
        .where(and(eq(bookmarks.userId, userId), inArray(bookmarks.datasetId, datasetIds))),
    ]);
    upvotedIds = new Set(userUpvotes.map((u) => u.datasetId));
    bookmarkedIds = new Set(userBookmarks.map((b) => b.datasetId));
  }

  const result: ListDatasetsResult = {
    data: rows.map((r) => ({
      ...r,
      hasUpvoted: upvotedIds.has(r.id),
      hasBookmarked: bookmarkedIds.has(r.id),
    })) as DatasetSummary[],
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
  };

  if (!userId && input.sort !== 'popular') {
    const cacheKey = CACHE_KEYS.DATASET_LIST(normalizeListInputKey(input));
    await setCache(cacheKey, result, CACHE_TTL.DATASET_LIST);
  }

  return result;
}

// --- Detail -------------------------------------------------------------------

export async function getDatasetDetail(slug: string, userId?: string) {
  if (!userId) {
    const cached = await getCache(CACHE_KEYS.DATASET_DETAIL(slug));
    if (cached) return cached;
  }

  const dataset = await db.query.datasets.findFirst({
    where: eq(datasets.slug, slug),
    with: {
      preview: true,
      user: { columns: { id: true, name: true, avatarUrl: true, bio: true } },
    },
  });

  if (!dataset) throw new NotFoundError(`Dataset "${slug}" not found`);
  if (!dataset.isPublic && dataset.userId !== userId) throw new NotFoundError(`Dataset "${slug}" not found`);

  let hasUpvoted = false;
  let hasBookmarked = false;
  if (userId) {
    const [upvoteRow, bookmarkRow] = await Promise.all([
      db
        .select({ id: upvotes.id })
        .from(upvotes)
        .where(and(eq(upvotes.userId, userId), eq(upvotes.datasetId, dataset.id))),
      db
        .select({ id: bookmarks.id })
        .from(bookmarks)
        .where(and(eq(bookmarks.userId, userId), eq(bookmarks.datasetId, dataset.id))),
    ]);
    hasUpvoted = upvoteRow.length > 0;
    hasBookmarked = bookmarkRow.length > 0;
  }

  const { fileKey: _fileKey, searchVector: _sv, user, ...safe } = dataset;
  const result = { ...safe, author: user, hasUpvoted, hasBookmarked };

  if (!userId) {
    await setCache(CACHE_KEYS.DATASET_DETAIL(slug), result, CACHE_TTL.DATASET_DETAIL);
  }

  return result;
}

// --- Upvote -------------------------------------------------------------------

export async function toggleUpvote(
  datasetId: string,
  userId: string
): Promise<{ upvoted: boolean; upvoteCount: number }> {
  const result = await db.transaction(async (tx) => {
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

  // Invalidate the anonymous detail cache — upvoteCount changed.
  const row = await getDatasetById(datasetId);
  if (row) {
    await Promise.all([
      deleteCache(CACHE_KEYS.DATASET_DETAIL(row.slug)),
      deleteCacheByPattern('datasets:list:*'),
    ]);
  }

  return result;
}

// --- Bookmark -----------------------------------------------------------------

export async function toggleBookmark(
  datasetId: string,
  userId: string
): Promise<{ bookmarked: boolean }> {
  const deleted = await db
    .delete(bookmarks)
    .where(and(eq(bookmarks.userId, userId), eq(bookmarks.datasetId, datasetId)))
    .returning({ id: bookmarks.id });

  if (deleted.length > 0) return { bookmarked: false };

  // Verify dataset exists and is public before inserting.
  const [target] = await db
    .select({ id: datasets.id })
    .from(datasets)
    .where(and(eq(datasets.id, datasetId), eq(datasets.isPublic, true)));
  if (!target) throw new NotFoundError('Dataset not found');

  await db.insert(bookmarks).values({ userId, datasetId });
  return { bookmarked: true };
}

// --- Delete -------------------------------------------------------------------

export async function deleteDataset(datasetId: string, userId: string): Promise<void> {
  const dataset = await assertOwner(datasetId, userId);

  await db.delete(datasets).where(eq(datasets.id, datasetId));

  // Delete the dataset file
  await deleteFile(env.R2_DATA_BUCKET, dataset.fileKey).catch((err: unknown) =>
    logger.error('R2 cleanup failed after dataset delete', { datasetId, key: dataset.fileKey, error: err })
  );

  // Delete all description images for this dataset (empty newHtml = delete all)
  purgeOrphanedDescriptionImages(dataset.description, '', userId, datasetId);

  // Remove from autocomplete trie only if it was visible to begin with —
  // archived/private datasets were never added.
  if (dataset.isPublic && dataset.archivedAt === null) {
    removeDatasetFromSuggestions(dataset.title, dataset.tags);
  }

  await Promise.all([
    deleteCache(CACHE_KEYS.DATASET_DETAIL(dataset.slug)),
    deleteCacheByPattern('datasets:list:*'),
    deleteCache(CACHE_KEYS.PLATFORM_STATS),
    deleteCache(CACHE_KEYS.POPULAR_CATEGORIES),
  ]);

  logger.info('Dataset deleted', { datasetId, userId });
}

// --- Download -----------------------------------------------------------------

export async function downloadDataset(
  datasetId: string,
  userId: string | undefined,
  ipAddress: string,
  version?: number
): Promise<{ url: string; fileName: string }> {
  const dataset = await getDatasetById(datasetId);
  if (!dataset || !dataset.isPublic) throw new NotFoundError('Dataset not found');

  let fileKey = dataset.fileKey;
  let fileName = dataset.fileName;

  if (version !== undefined) {
    const versionRow = await getDatasetVersion(datasetId, version);
    if (!versionRow) throw new NotFoundError(`Version ${version} not found`);
    fileKey = versionRow.fileKey;
    fileName = versionRow.fileName;
  }

  const [url] = await Promise.all([
    getPresignedUrl(env.R2_DATA_BUCKET, fileKey, fileName),
    db.insert(downloads).values({ datasetId, userId: userId ?? null, ipAddress }),
    db
      .update(datasets)
      .set({ downloadCount: sql`${datasets.downloadCount} + 1` })
      .where(eq(datasets.id, datasetId)),
  ]);

  deleteCacheByPattern('datasets:list:*');

  logger.info('Dataset downloaded', { datasetId, userId: userId ?? 'guest', version: version ?? 'latest' });
  return { url, fileName };
}

// --- Description image helpers ------------------------------------------------

/**
 * Extract R2 keys from description HTML that belong to a specific dataset.
 * Only keys matching description-images/{userId}/{datasetId}/... are returned,
 * so a URL copied from another dataset's description is never mistakenly deleted.
 */
function extractDescriptionImageKeys(
  html: string,
  userId: string,
  datasetId: string,
): string[] {
  if (!html) return [];
  const base = env.R2_IMAGES_PUBLIC_URL.replace(/\/$/, '');
  const ownedPrefix = `description-images/${userId}/${datasetId}/`;
  const keys: string[] = [];
  const re = /src="([^"]+)"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    const url = m[1];
    if (url.startsWith(`${base}/${ownedPrefix}`)) {
      keys.push(url.slice(base.length + 1));
    }
  }
  return keys;
}

/**
 * Fire-and-forget: delete images owned by this dataset that appear in oldHtml
 * but not in newHtml. Pass newHtml = '' to purge all images in oldHtml.
 */
function purgeOrphanedDescriptionImages(
  oldHtml: string,
  newHtml: string,
  userId: string,
  datasetId: string,
): void {
  const oldKeys = extractDescriptionImageKeys(oldHtml, userId, datasetId);
  if (oldKeys.length === 0) return;
  const newKeys = new Set(extractDescriptionImageKeys(newHtml, userId, datasetId));
  const orphaned = oldKeys.filter((k) => !newKeys.has(k));
  orphaned.forEach((key) => {
    deleteFile(env.R2_IMAGES_BUCKET, key).catch((err: unknown) =>
      logger.warn('Failed to purge orphaned description image', { key, error: err })
    );
  });
}

// --- Edit ---------------------------------------------------------------------

export async function updateDataset(
  datasetId: string,
  userId: string,
  input: UpdateDatasetInput
): Promise<DatasetRow> {
  const existing = await assertOwner(datasetId, userId);

  const set: Record<string, unknown> = { updatedAt: new Date() };
  if (input.title !== undefined) {
    set.title = input.title;
    if (input.title !== existing.title) {
      set.slug = await generateUniqueSlug(input.title);
    }
  }
  if (input.description !== undefined) set.description = input.description;
  if (input.category !== undefined) set.category = input.category;
  if (input.tags !== undefined) set.tags = input.tags;
  if (input.isPublic !== undefined) set.isPublic = input.isPublic;

  const [updated] = await db
    .update(datasets)
    .set(set)
    .where(eq(datasets.id, datasetId))
    .returning();

  if (!updated) throw new NotFoundError('Dataset not found');
  logger.info('Dataset updated', { datasetId, userId, fields: Object.keys(set).filter((k) => k !== 'updatedAt') });

  // Sync the autocomplete trie. Only re-index public, non-archived datasets —
  // those are the ones that appear in search.
  const wasVisible = existing.isPublic && existing.archivedAt === null;
  const isVisible = updated.isPublic && updated.archivedAt === null;
  if (wasVisible) removeDatasetFromSuggestions(existing.title, existing.tags);
  if (isVisible) addDatasetToSuggestions(updated.title, updated.tags);

  // Clean up description images removed in this edit, scoped to this dataset
  if (input.description !== undefined) {
    purgeOrphanedDescriptionImages(existing.description, input.description, userId, datasetId);
  }

  const invalidations = [
    deleteCache(CACHE_KEYS.DATASET_DETAIL(existing.slug)),
    deleteCacheByPattern('datasets:list:*'),
  ];
  // Category changes shift the popular-categories ranking.
  if (input.category !== undefined && input.category !== existing.category) {
    invalidations.push(deleteCache(CACHE_KEYS.POPULAR_CATEGORIES));
  }
  await Promise.all(invalidations);

  return updated;
}

// --- Archive ------------------------------------------------------------------

export async function archiveDataset(
  datasetId: string,
  userId: string
): Promise<{ archived: boolean; archivedAt: Date | null }> {
  const existing = await assertOwner(datasetId, userId);

  const [updated] = await db
    .update(datasets)
    .set({ archivedAt: new Date() })
    .where(eq(datasets.id, datasetId))
    .returning({ archivedAt: datasets.archivedAt });

  if (!updated) throw new NotFoundError('Dataset not found');

  // Archived datasets disappear from search — drop from autocomplete too.
  if (existing.isPublic) removeDatasetFromSuggestions(existing.title, existing.tags);

  await Promise.all([
    deleteCache(CACHE_KEYS.DATASET_DETAIL(existing.slug)),
    deleteCacheByPattern('datasets:list:*'),
    deleteCache(CACHE_KEYS.POPULAR_CATEGORIES),
  ]);

  logger.info('Dataset archived', { datasetId, userId });
  return { archived: true, archivedAt: updated.archivedAt };
}

export async function unarchiveDataset(
  datasetId: string,
  userId: string
): Promise<{ archived: boolean; archivedAt: Date | null }> {
  const existing = await assertOwner(datasetId, userId);

  const [updated] = await db
    .update(datasets)
    .set({ archivedAt: null })
    .where(eq(datasets.id, datasetId))
    .returning({ archivedAt: datasets.archivedAt });

  if (!updated) throw new NotFoundError('Dataset not found');

  // Becomes searchable again — re-add to autocomplete.
  if (existing.isPublic) addDatasetToSuggestions(existing.title, existing.tags);

  await Promise.all([
    deleteCache(CACHE_KEYS.DATASET_DETAIL(existing.slug)),
    deleteCacheByPattern('datasets:list:*'),
    deleteCache(CACHE_KEYS.POPULAR_CATEGORIES),
  ]);

  logger.info('Dataset unarchived', { datasetId, userId });
  return { archived: false, archivedAt: null };
}

// --- Versions -----------------------------------------------------------------

export async function addDatasetVersion(
  datasetId: string,
  userId: string,
  file: Express.Multer.File,
  input: AddVersionInput
): Promise<DatasetVersionRow> {
  const dataset = await assertOwner(datasetId, userId);

  const ext = file.originalname.split('.').pop()!.toLowerCase() as FileFormat;
  if (!CONTENT_TYPES[ext]) throw new ValidationError(`Unsupported file format ".${ext}"`);

  const key = `datasets/${userId}/${randomUUID()}.${ext}`;
  await uploadFile(env.R2_DATA_BUCKET, key, file.buffer, CONTENT_TYPES[ext]);

  try {
    const preview = parsePreview(file.buffer, ext);
    const newVersion = dataset.currentVersion + 1;

    const [versionRow] = await db.transaction(async (tx) => {
      const inserted = await tx
        .insert(datasetVersions)
        .values({
          datasetId,
          version: newVersion,
          fileKey: key,
          fileName: file.originalname,
          fileSize: file.size,
          fileFormat: ext,
          rowCount: preview.rowCount,
          columnCount: preview.columnCount,
          changelog: input.changelog ?? null,
        })
        .returning();

      await tx
        .update(datasets)
        .set({
          currentVersion: newVersion,
          fileName: file.originalname,
          fileSize: file.size,
          fileFormat: ext,
          fileKey: key,
          rowCount: preview.rowCount,
          columnCount: preview.columnCount,
          updatedAt: new Date(),
        })
        .where(eq(datasets.id, datasetId));

      await tx
        .insert(datasetPreviews)
        .values({
          datasetId,
          headers: preview.headers,
          rows: preview.rows,
          columnTypes: preview.columnTypes,
          nullCounts: preview.nullCounts,
        })
        .onConflictDoUpdate({
          target: datasetPreviews.datasetId,
          set: {
            headers: preview.headers,
            rows: preview.rows,
            columnTypes: preview.columnTypes,
            nullCounts: preview.nullCounts,
          },
        });

      return inserted;
    });

    logger.info('Dataset version added', { datasetId, userId, version: newVersion, fileSize: file.size });
    await deleteCache(CACHE_KEYS.DATASET_DETAIL(dataset.slug));
    return versionRow;
  } catch (error) {
    await deleteFile(env.R2_DATA_BUCKET, key).catch((cleanupErr: unknown) =>
      logger.error('R2 cleanup failed after version DB error', { key, error: cleanupErr })
    );
    throw error;
  }
}

export async function getDatasetVersionList(datasetId: string): Promise<DatasetVersionRow[]> {
  const dataset = await getDatasetById(datasetId);
  if (!dataset) throw new NotFoundError('Dataset not found');
  return getDatasetVersionsByDatasetId(datasetId);
}

// --- Description image upload -------------------------------------------------

const DESCRIPTION_IMAGE_MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

export async function uploadDescriptionImage(
  datasetId: string,
  userId: string,
  file: Express.Multer.File
): Promise<{ url: string; key: string }> {
  await assertOwner(datasetId, userId);

  const ext = DESCRIPTION_IMAGE_MIME_TO_EXT[file.mimetype];
  if (!ext) throw new ValidationError('Unsupported image type');

  const key = `description-images/${userId}/${datasetId}/${randomUUID()}.${ext}`;
  await uploadFile(env.R2_IMAGES_BUCKET, key, file.buffer, file.mimetype);

  const url = `${env.R2_IMAGES_PUBLIC_URL}/${key}`;
  logger.info('Description image uploaded', { datasetId, userId, key });
  return { url, key };
}

export async function deleteDescriptionImage(
  datasetId: string,
  userId: string,
  key: string,
): Promise<void> {
  await assertOwner(datasetId, userId);

  // Guard against deleting files outside this dataset's image prefix
  const expectedPrefix = `description-images/${userId}/${datasetId}/`;
  if (!key.startsWith(expectedPrefix)) {
    throw new ForbiddenError('Invalid image key');
  }

  await deleteFile(env.R2_IMAGES_BUCKET, key);
  logger.info('Description image deleted', { datasetId, userId, key });
}

// --- Autocomplete -------------------------------------------------------------

export { getSuggestions } from '@modules/datasets/datasets.suggestions';

// --- Top contributors -----------------------------------------------------------

export interface TopContributor {
  id: string;
  name: string;
  avatarUrl: string | null;
  bio: string | null;
  username: string | null;
  datasetCount: number;
}

export async function getTopContributors(): Promise<TopContributor[]> {
  const cached = await getCache<TopContributor[]>(CACHE_KEYS.TOP_CONTRIBUTORS);
  if (cached) return cached;

  const result = await db.execute<{
    id: string;
    name: string;
    avatarUrl: string | null;
    bio: string | null;
    username: string | null;
    datasetCount: number;
  }>(sql`
    SELECT
      u.id,
      u.name,
      u.avatar_url as "avatarUrl",
      u.bio,
      u.username,
      count(d.id)::int as "datasetCount"
    FROM datasets d
    JOIN users u ON u.id = d.user_id
    WHERE d.is_public = true AND d.archived_at IS NULL
    GROUP BY u.id
    ORDER BY count(d.id) DESC
    LIMIT 4
  `);

  const contributors = result.rows as TopContributor[];
  await setCache(CACHE_KEYS.TOP_CONTRIBUTORS, contributors, CACHE_TTL.TOP_CONTRIBUTORS);
  return contributors;
}

// --- Popular categories -------------------------------------------------------

export async function getPopularCategories(): Promise<{ categories: { category: string; count: number }[] }> {
  const cached = await getCache<{ category: string; count: number }[]>(CACHE_KEYS.POPULAR_CATEGORIES);
  if (cached) return { categories: cached };

  const result = await db.execute<{ category: string; count: number }>(sql`
    SELECT category, count(*)::int as count
    FROM datasets
    WHERE is_public = true AND archived_at IS NULL
    GROUP BY category
    ORDER BY count DESC
    LIMIT 5
  `);

  const categories = result.rows as { category: string; count: number }[];
  await setCache(CACHE_KEYS.POPULAR_CATEGORIES, categories, CACHE_TTL.POPULAR_CATEGORIES);
  return { categories };
}

// --- Popular tags -------------------------------------------------------------

export async function getPopularTags(): Promise<{ tags: { tag: string; count: number }[] }> {
  const cached = await getCache<{ tag: string; count: number }[]>(CACHE_KEYS.POPULAR_TAGS);
  if (cached) return { tags: cached };

  const result = await db.execute<{ tag: string; count: number }>(sql`
    SELECT unnest(tags) as tag, count(*)::int as count
    FROM datasets
    WHERE is_public = true AND archived_at IS NULL
    GROUP BY tag
    ORDER BY count DESC
    LIMIT 20
  `);

  const dbTags = result.rows as { tag: string; count: number }[];
  const dbTagSet = new Set(dbTags.map((t) => t.tag));
  const remaining = 20 - dbTags.length;
  const systemFill = remaining > 0
    ? (SYSTEM_TAGS as readonly string[])
        .filter((tag) => !dbTagSet.has(tag))
        .slice(0, remaining)
        .map((tag) => ({ tag, count: 0 }))
    : [];

  const merged = [...dbTags, ...systemFill];
  await setCache(CACHE_KEYS.POPULAR_TAGS, merged, CACHE_TTL.POPULAR_TAGS);

  return { tags: merged };
}

// --- ZIP entries ---------------------------------------------------------------

export interface ZipEntry {
  name: string;
  size: number;
  previewable: boolean;
}

async function fetchZipBuffer(datasetId: string, userId?: string): Promise<Buffer> {
  const [row] = await db
    .select({ fileKey: datasets.fileKey, isPublic: datasets.isPublic, userId: datasets.userId, fileFormat: datasets.fileFormat })
    .from(datasets)
    .where(eq(datasets.id, datasetId));

  if (!row) throw new NotFoundError('Dataset not found');
  if (!row.isPublic && row.userId !== userId) throw new NotFoundError('Dataset not found');
  if (row.fileFormat !== 'zip') throw new ValidationError('Dataset is not a ZIP file');

  return downloadFileBuffer(env.R2_DATA_BUCKET, row.fileKey);
}

export async function getZipEntries(datasetId: string, userId?: string): Promise<{ entries: ZipEntry[] }> {
  const buffer = await fetchZipBuffer(datasetId, userId);
  const zip = new AdmZip(buffer);

  const entries = zip
    .getEntries()
    .filter((e) => !e.isDirectory)
    .map((e) => ({
      name: e.entryName,
      size: e.header.size,
      previewable: isPreviewableExt(path.extname(e.entryName).toLowerCase()),
    }));

  return { entries };
}

export async function getZipEntryPreview(datasetId: string, entryName: string, userId?: string) {
  const buffer = await fetchZipBuffer(datasetId, userId);
  const zip = new AdmZip(buffer);
  const entry = zip.getEntry(entryName);

  if (!entry || entry.isDirectory) throw new NotFoundError('Entry not found in ZIP');

  const ext = path.extname(entryName).toLowerCase();
  if (!isPreviewableExt(ext)) throw new ValidationError('File format not previewable');

  return parsePreviewByExt(entry.getData(), ext);
}
