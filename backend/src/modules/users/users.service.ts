import { randomUUID } from 'crypto';
import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from '@config/database/db';
import { users, datasets } from '@config/database/schema';
import { uploadFile, deleteFile, getPublicUrl } from '@config/r2';
import { env } from '@config/env';
import { NotFoundError } from '@utils/errors';
import logger from '@utils/logger';
import type { GetUserProfileInput, GetMyDatasetsInput, UpdateProfileInput } from '@modules/users/users.validator';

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
  createdAt: datasets.createdAt,
  updatedAt: datasets.updatedAt,
};

const AUTHOR_COLUMNS = {
  id: users.id,
  name: users.name,
  avatarUrl: users.avatarUrl,
  bio: users.bio,
};

export async function getMyDatasets(userId: string, input: GetMyDatasetsInput) {
  const { page, limit } = input;
  const where = eq(datasets.userId, userId);

  const [statsResult, rows] = await Promise.all([
    db
      .select({
        total: sql<number>`count(*)::int`,
        totalDownloads: sql<number>`coalesce(sum(${datasets.downloadCount}), 0)::int`,
        publicCount: sql<number>`count(*) filter (where ${datasets.isPublic} = true)::int`,
        privateCount: sql<number>`count(*) filter (where ${datasets.isPublic} = false)::int`,
      })
      .from(datasets)
      .where(where),
    db
      .select({ ...PROFILE_DATASET_COLUMNS, author: AUTHOR_COLUMNS })
      .from(datasets)
      .innerJoin(users, eq(datasets.userId, users.id))
      .where(where)
      .orderBy(desc(datasets.createdAt))
      .limit(limit)
      .offset((page - 1) * limit),
  ]);

  const s = statsResult[0] ?? { total: 0, totalDownloads: 0, publicCount: 0, privateCount: 0 };

  return {
    stats: {
      total: s.total,
      totalDownloads: s.totalDownloads,
      publicCount: s.publicCount,
      privateCount: s.privateCount,
    },
    datasets: {
      data: rows,
      total: s.total,
      page,
      limit,
      totalPages: Math.ceil(s.total / limit),
    },
  };
}

export async function getPublicProfile(userId: string, input: GetUserProfileInput) {
  const { page, limit } = input;

  const [user] = await db
    .select({
      id: users.id,
      name: users.name,
      avatarUrl: users.avatarUrl,
      bio: users.bio,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(eq(users.id, userId));

  if (!user) throw new NotFoundError('User not found');

  const where = and(eq(datasets.userId, userId), eq(datasets.isPublic, true));

  const [countResult, rows] = await Promise.all([
    db.select({ total: sql<number>`count(*)::int` }).from(datasets).where(where),
    db
      .select({ ...PROFILE_DATASET_COLUMNS, author: AUTHOR_COLUMNS })
      .from(datasets)
      .innerJoin(users, eq(datasets.userId, users.id))
      .where(where)
      .orderBy(desc(datasets.createdAt))
      .limit(limit)
      .offset((page - 1) * limit),
  ]);

  const total = countResult[0]?.total ?? 0;

  return {
    user,
    datasets: {
      data: rows,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };
}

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
      .returning({
        id: users.id,
        email: users.email,
        name: users.name,
        avatarUrl: users.avatarUrl,
        bio: users.bio,
        createdAt: users.createdAt,
      });

    if (!updated) throw new NotFoundError('User not found');

    // Best-effort: delete old avatar if it was hosted on our assets bucket.
    if (current.avatarUrl?.startsWith(env.R2_ASSETS_PUBLIC_URL)) {
      const oldKey = current.avatarUrl.slice(env.R2_ASSETS_PUBLIC_URL.length + 1);
      await deleteFile(env.R2_ASSETS_BUCKET, oldKey).catch((err: unknown) =>
        logger.error('Failed to delete old avatar from R2', { userId, oldKey, error: err })
      );
    }

    logger.info('Avatar updated', { userId });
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

  logger.info('Account deleted', { userId, datasetsRemoved: userDatasets.length });
}

export async function updateMyProfile(userId: string, input: UpdateProfileInput) {
  const set: { name?: string; bio?: string | null } = {};
  if (input.name !== undefined) set.name = input.name;
  if (input.bio !== undefined) set.bio = input.bio;

  // Nothing to update — return current profile without a redundant write.
  if (Object.keys(set).length === 0) {
    const [user] = await db
      .select({
        id: users.id,
        email: users.email,
        name: users.name,
        avatarUrl: users.avatarUrl,
        bio: users.bio,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(eq(users.id, userId));

    if (!user) throw new NotFoundError('User not found');
    return user;
  }

  const [updated] = await db
    .update(users)
    .set(set)
    .where(eq(users.id, userId))
    .returning({
      id: users.id,
      email: users.email,
      name: users.name,
      avatarUrl: users.avatarUrl,
      bio: users.bio,
      createdAt: users.createdAt,
    });

  if (!updated) throw new NotFoundError('User not found');
  logger.info('Profile updated', { userId, fields: Object.keys(set) });
  return updated;
}
