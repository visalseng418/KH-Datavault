import { randomUUID } from 'crypto';
import { and, desc, eq, ilike, inArray, isNotNull, ne, or, sql } from 'drizzle-orm';
import { db } from '@config/database/db';
import { users, datasets, upvotes, bookmarks } from '@config/database/schema';
import { uploadFile, deleteFile, getPublicUrl } from '@config/r2';
import { env } from '@config/env';
import { NotFoundError, ConflictError } from '@utils/errors';
import logger from '@utils/logger';
import { getCache, setCache, deleteCache, deleteCacheByPattern, CACHE_KEYS, CACHE_TTL } from '@utils/cache';
import { PUBLIC_COLUMNS, AUTHOR_COLUMNS as DATASET_AUTHOR_COLUMNS } from '@modules/datasets/datasets.constants';
import type { FileFormat } from '@shared/types/dataset.types';
import type { DatasetSummary } from '@modules/datasets/datasets.service';
import type { GetUserProfileInput, GetMyDatasetsInput, UpdateProfileInput, GetMyBookmarksInput, GetMyArchivedInput, CheckUsernameInput } from '@modules/users/users.validator';

// Columns returned for the dataset list — no fileKey or searchVector.
const PROFILE_DATASET_COLUMNS = {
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
  archivedAt: datasets.archivedAt,
  createdAt: datasets.createdAt,
  updatedAt: datasets.updatedAt,
};

const AUTHOR_COLUMNS = {
  id: users.id,
  name: users.name,
  avatarUrl: users.avatarUrl,
  bio: users.bio,
  username: users.username,
};

export async function getMyDatasets(userId: string, input: GetMyDatasetsInput) {
  const { page, limit, search, category, format, tag, isPublic, sort } = input;

  // Stats are always unfiltered — stat cards show totals across all user datasets.
  const baseWhere = eq(datasets.userId, userId);

  const filterClauses: ReturnType<typeof eq>[] = [eq(datasets.userId, userId)];
  if (search) filterClauses.push(ilike(datasets.title, `%${search}%`));
  if (category) filterClauses.push(eq(datasets.category, category));
  if (format) filterClauses.push(eq(datasets.fileFormat, format as FileFormat));
  if (tag) filterClauses.push(sql`${tag} = ANY(${datasets.tags})` as ReturnType<typeof eq>);
  if (isPublic !== undefined) filterClauses.push(eq(datasets.isPublic, isPublic));
  const filteredWhere = and(...filterClauses);

  const orderByClause =
    sort === 'downloads' ? desc(datasets.downloadCount) :
    sort === 'upvotes' ? desc(datasets.upvoteCount) :
    desc(datasets.createdAt);

  const [statsResult, filteredCountResult, rows] = await Promise.all([
    db
      .select({
        total: sql<number>`count(*)::int`,
        totalDownloads: sql<number>`coalesce(sum(${datasets.downloadCount}), 0)::int`,
        publicCount: sql<number>`count(*) filter (where ${datasets.isPublic} = true)::int`,
        privateCount: sql<number>`count(*) filter (where ${datasets.isPublic} = false)::int`,
      })
      .from(datasets)
      .where(baseWhere),
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(datasets)
      .where(filteredWhere),
    db
      .select({ ...PROFILE_DATASET_COLUMNS, author: AUTHOR_COLUMNS })
      .from(datasets)
      .innerJoin(users, eq(datasets.userId, users.id))
      .where(filteredWhere)
      .orderBy(orderByClause)
      .limit(limit)
      .offset((page - 1) * limit),
  ]);

  const s = statsResult[0] ?? { total: 0, totalDownloads: 0, publicCount: 0, privateCount: 0 };
  const filteredTotal = filteredCountResult[0]?.total ?? 0;

  return {
    stats: {
      total: s.total,
      totalDownloads: s.totalDownloads,
      publicCount: s.publicCount,
      privateCount: s.privateCount,
    },
    datasets: {
      data: rows,
      total: filteredTotal,
      page,
      limit,
      totalPages: Math.ceil(filteredTotal / limit),
    },
  };
}

export async function getMyBookmarks(
  userId: string,
  input: GetMyBookmarksInput
): Promise<{
  data: DatasetSummary[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}> {
  const { page, limit, search, category, format, tag, sort } = input;

  const filterClauses: ReturnType<typeof eq>[] = [
    eq(bookmarks.userId, userId),
    eq(datasets.isPublic, true),
  ];
  if (search) filterClauses.push(ilike(datasets.title, `%${search}%`));
  if (category) filterClauses.push(eq(datasets.category, category));
  if (format) filterClauses.push(eq(datasets.fileFormat, format as FileFormat));
  if (tag) filterClauses.push(sql`${tag} = ANY(${datasets.tags})` as ReturnType<typeof eq>);
  const filteredWhere = and(...filterClauses);

  const orderByClause =
    sort === 'downloads' ? desc(datasets.downloadCount) :
    sort === 'upvotes' ? desc(datasets.upvoteCount) :
    desc(bookmarks.createdAt);

  const [countResult, rows] = await Promise.all([
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(bookmarks)
      .innerJoin(datasets, eq(bookmarks.datasetId, datasets.id))
      .where(filteredWhere),
    db
      .select({ ...PUBLIC_COLUMNS, author: DATASET_AUTHOR_COLUMNS })
      .from(bookmarks)
      .innerJoin(datasets, eq(bookmarks.datasetId, datasets.id))
      .innerJoin(users, eq(datasets.userId, users.id))
      .where(filteredWhere)
      .orderBy(orderByClause)
      .limit(limit)
      .offset((page - 1) * limit),
  ]);

  const total = countResult[0]?.total ?? 0;

  // Batch check upvotes for the returned datasets.
  let upvotedIds = new Set<string>();
  if (rows.length > 0) {
    const userUpvotes = await db
      .select({ datasetId: upvotes.datasetId })
      .from(upvotes)
      .where(and(eq(upvotes.userId, userId), inArray(upvotes.datasetId, rows.map((r) => r.id))));
    upvotedIds = new Set(userUpvotes.map((u) => u.datasetId));
  }

  return {
    data: rows.map((r) => ({
      ...r,
      hasUpvoted: upvotedIds.has(r.id),
      hasBookmarked: true,
    })) as DatasetSummary[],
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
  };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function getPublicProfile(identifier: string, input: GetUserProfileInput) {

  // Resolve identifier to user — supports both UUID (legacy) and username (preferred).
  const [user] = await db
    .select({
      id: users.id,
      name: users.name,
      avatarUrl: users.avatarUrl,
      bio: users.bio,
      username: users.username,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(UUID_RE.test(identifier) ? eq(users.id, identifier) : eq(users.username, identifier));

  if (!user) throw new NotFoundError('User not found');

  const { page, limit, sort } = input;

  // Cache by canonical user ID so invalidation on profile update always works.
  const cacheKey = `${CACHE_KEYS.USER_PROFILE(user.id)}:${page}:${limit}:${sort}`;
  const cached = await getCache(cacheKey);
  if (cached) return cached;

  const where = and(eq(datasets.userId, user.id), eq(datasets.isPublic, true));

  const orderBy =
    sort === 'downloads' ? desc(datasets.downloadCount) :
    sort === 'upvotes'   ? desc(datasets.upvoteCount) :
                           desc(datasets.createdAt);

  const [countResult, rows] = await Promise.all([
    db.select({ total: sql<number>`count(*)::int` }).from(datasets).where(where),
    db
      .select({ ...PROFILE_DATASET_COLUMNS, author: AUTHOR_COLUMNS })
      .from(datasets)
      .innerJoin(users, eq(datasets.userId, users.id))
      .where(where)
      .orderBy(orderBy)
      .limit(limit)
      .offset((page - 1) * limit),
  ]);

  const total = countResult[0]?.total ?? 0;

  const profile = {
    user,
    datasets: {
      data: rows,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };

  await setCache(cacheKey, profile, CACHE_TTL.USER_PROFILE);
  return profile;
}

const PROFILE_RETURNING = {
  id: users.id,
  email: users.email,
  name: users.name,
  avatarUrl: users.avatarUrl,
  bio: users.bio,
  username: users.username,
  hasAgreedToTerms: users.hasAgreedToTerms,
  createdAt: users.createdAt,
};

export async function uploadAvatar(userId: string, file: Express.Multer.File) {
  const ext = file.originalname.split('.').pop()!.toLowerCase();
  const key = `avatars/${userId}/${randomUUID()}.${ext}`;

  const [current] = await db
    .select({ avatarUrl: users.avatarUrl })
    .from(users)
    .where(eq(users.id, userId));
  if (!current) throw new NotFoundError('User not found');

  await uploadFile(env.R2_ASSETS_BUCKET, key, file.buffer, file.mimetype);

  const newAvatarUrl = getPublicUrl(env.R2_ASSETS_PUBLIC_URL, key);

  try {
    const [updated] = await db
      .update(users)
      .set({ avatarUrl: newAvatarUrl })
      .where(eq(users.id, userId))
      .returning(PROFILE_RETURNING);

    if (!updated) throw new NotFoundError('User not found');

    // Best-effort: delete old avatar if it was hosted on our assets bucket.
    if (current.avatarUrl?.startsWith(env.R2_ASSETS_PUBLIC_URL)) {
      const oldKey = current.avatarUrl.slice(env.R2_ASSETS_PUBLIC_URL.length + 1);
      await deleteFile(env.R2_ASSETS_BUCKET, oldKey).catch((err: unknown) =>
        logger.error('Failed to delete old avatar from R2', { userId, oldKey, error: err })
      );
    }

    logger.info('Avatar updated', { userId });
    await deleteCacheByPattern(`${CACHE_KEYS.USER_PROFILE(userId)}:*`);
    await deleteCache(CACHE_KEYS.TOP_CONTRIBUTORS);
    return updated;
  } catch (error) {
    await deleteFile(env.R2_ASSETS_BUCKET, key).catch((cleanupErr: unknown) =>
      logger.error('R2 cleanup failed after avatar DB error', { key, error: cleanupErr })
    );
    throw error;
  }
}

export async function deleteMyAccount(userId: string): Promise<void> {
  // 1. Collect all dataset file keys before anything is deleted.
  const userDatasets = await db
    .select({ fileKey: datasets.fileKey })
    .from(datasets)
    .where(eq(datasets.userId, userId));

  // 2. Collect avatar key if hosted on our assets bucket.
  const [user] = await db
    .select({ avatarUrl: users.avatarUrl })
    .from(users)
    .where(eq(users.id, userId));

  if (!user) throw new NotFoundError('User not found');

  const avatarKey =
    user.avatarUrl?.startsWith(env.R2_ASSETS_PUBLIC_URL)
      ? user.avatarUrl.slice(env.R2_ASSETS_PUBLIC_URL.length + 1)
      : null;

  // 3. Delete all R2 objects concurrently — failures are logged but do not abort.
  const r2Deletions = [
    ...userDatasets.map((d) => deleteFile(env.R2_DATA_BUCKET, d.fileKey)),
    ...(avatarKey ? [deleteFile(env.R2_ASSETS_BUCKET, avatarKey)] : []),
  ];

  const results = await Promise.allSettled(r2Deletions);

  results.forEach((result, i) => {
    if (result.status === 'rejected') {
      logger.error('R2 deletion failed during account deletion', {
        userId,
        index: i,
        error: result.reason,
      });
    }
  });

  // 4. Delete user — cascade removes datasets, dataset_previews, downloads.
  await db.delete(users).where(eq(users.id, userId));

  await deleteCacheByPattern(`${CACHE_KEYS.USER_PROFILE(userId)}:*`);
  await deleteCache(CACHE_KEYS.TOP_CONTRIBUTORS);
  logger.info('Account deleted', { userId, datasetsRemoved: userDatasets.length });
}

// --- Archived datasets --------------------------------------------------------

export async function getMyArchivedDatasets(userId: string, input: GetMyArchivedInput) {
  const { page, limit } = input;
  const where = and(eq(datasets.userId, userId), isNotNull(datasets.archivedAt));

  const [countResult, rows] = await Promise.all([
    db.select({ total: sql<number>`count(*)::int` }).from(datasets).where(where),
    db
      .select({ ...PROFILE_DATASET_COLUMNS, author: AUTHOR_COLUMNS })
      .from(datasets)
      .innerJoin(users, eq(datasets.userId, users.id))
      .where(where)
      .orderBy(desc(datasets.archivedAt))
      .limit(limit)
      .offset((page - 1) * limit),
  ]);

  const total = countResult[0]?.total ?? 0;

  return {
    data: rows.map((r) => ({ ...r, hasUpvoted: false, hasBookmarked: false })),
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
  };
}

export async function checkUsernameAvailability(_input: CheckUsernameInput): Promise<{ available: boolean }> {
  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.username, _input.username));
  return { available: !existing };
}

export async function updateMyProfile(userId: string, input: UpdateProfileInput) {
  const set: {
    name?: string;
    bio?: string | null;
    username?: string;
    hasAgreedToTerms?: boolean;
  } = {};

  if (input.name !== undefined) set.name = input.name;
  if (input.bio !== undefined) set.bio = input.bio;
  if (input.username !== undefined) set.username = input.username;
  if (input.hasAgreedToTerms !== undefined) set.hasAgreedToTerms = input.hasAgreedToTerms;

  // Guard: username must not be taken by another user.
  if (input.username !== undefined) {
    const [taken] = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.username, input.username), ne(users.id, userId)));
    if (taken) throw new ConflictError('Username is already taken');
  }

  // Nothing to update — return current profile without a redundant write.
  if (Object.keys(set).length === 0) {
    const [user] = await db.select(PROFILE_RETURNING).from(users).where(eq(users.id, userId));
    if (!user) throw new NotFoundError('User not found');
    return user;
  }

  const [updated] = await db
    .update(users)
    .set(set)
    .where(eq(users.id, userId))
    .returning(PROFILE_RETURNING);

  if (!updated) throw new NotFoundError('User not found');
  logger.info('Profile updated', { userId, fields: Object.keys(set) });
  await deleteCacheByPattern(`${CACHE_KEYS.USER_PROFILE(userId)}:*`);
  await deleteCache(CACHE_KEYS.TOP_CONTRIBUTORS);
  return updated;
}
