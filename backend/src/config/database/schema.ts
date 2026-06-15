import { relations } from 'drizzle-orm';
import {
  bigint,
  boolean,
  customType,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

/**
 * PostgreSQL `tsvector` type — not built into Drizzle.
 * The actual value is maintained by a trigger (see the initial migration),
 * so it is never written from application code.
 */
const tsvector = customType<{ data: string }>({
  dataType() {
    return 'tsvector';
  },
});

// --- Enums -----------------------------------------------------------------

export const datasetCategoryEnum = pgEnum('dataset_category', [
  'economics',
  'health',
  'education',
  'environment',
  'population',
  'infrastructure',
  'agriculture',
  'other',
]);

export const fileFormatEnum = pgEnum('file_format', ['csv', 'json', 'xlsx', 'parquet', 'zip']);

// --- Tables ----------------------------------------------------------------

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: varchar('email', { length: 255 }).notNull().unique(),
  name: varchar('name', { length: 255 }).notNull(),
  avatarUrl: text('avatar_url'),
  googleId: varchar('google_id', { length: 255 }).notNull().unique(),
  bio: text('bio'),
  username: varchar('username', { length: 50 }).unique(),
  hasAgreedToTerms: boolean('has_agreed_to_terms').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const datasets = pgTable(
  'datasets',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: varchar('title', { length: 255 }).notNull(),
    slug: varchar('slug', { length: 280 }).notNull().unique(),
    description: text('description').notNull(),
    category: datasetCategoryEnum('category').notNull(),
    tags: text('tags').array().notNull().default([]),
    fileKey: text('file_key').notNull(),
    fileName: text('file_name').notNull(),
    fileSize: bigint('file_size', { mode: 'number' }).notNull(),
    fileFormat: fileFormatEnum('file_format').notNull(),
    rowCount: integer('row_count'),
    columnCount: integer('column_count'),
    downloadCount: integer('download_count').notNull().default(0),
    upvoteCount: integer('upvote_count').notNull().default(0),
    isPublic: boolean('is_public').notNull().default(true),
    currentVersion: integer('current_version').notNull().default(1),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    // Maintained by the datasets_search_vector trigger — never written from code.
    searchVector: tsvector('search_vector'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('datasets_search_idx').using('gin', table.searchVector),
    index('datasets_user_id_idx').on(table.userId),
    index('datasets_category_idx').on(table.category),
    index('datasets_created_at_idx').on(table.createdAt),
  ]
);

export const datasetPreviews = pgTable(
  'dataset_previews',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    datasetId: uuid('dataset_id')
      .notNull()
      .unique()
      .references(() => datasets.id, { onDelete: 'cascade' }),
    headers: jsonb('headers').$type<string[]>().notNull(),
    rows: jsonb('rows').$type<Record<string, unknown>[]>().notNull(),
    columnTypes: jsonb('column_types').$type<Record<string, string>>().notNull(),
    nullCounts: jsonb('null_counts').$type<Record<string, number>>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('dataset_previews_dataset_id_idx').on(table.datasetId)]
);

export const downloads = pgTable(
  'downloads',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    datasetId: uuid('dataset_id')
      .notNull()
      .references(() => datasets.id, { onDelete: 'cascade' }),
    // Nullable — guest downloads are allowed. Kept on user deletion for stats.
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    ipAddress: varchar('ip_address', { length: 45 }).notNull(),
    downloadedAt: timestamp('downloaded_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('downloads_dataset_id_idx').on(table.datasetId),
    index('downloads_user_id_idx').on(table.userId),
  ]
);

export const upvotes = pgTable(
  'upvotes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    datasetId: uuid('dataset_id')
      .notNull()
      .references(() => datasets.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('upvotes_user_dataset_idx').on(table.userId, table.datasetId),
    index('upvotes_dataset_id_idx').on(table.datasetId),
  ]
);

export const bookmarks = pgTable(
  'bookmarks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    datasetId: uuid('dataset_id')
      .notNull()
      .references(() => datasets.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('bookmarks_user_dataset_idx').on(table.userId, table.datasetId),
    index('bookmarks_user_id_idx').on(table.userId),
    index('bookmarks_dataset_id_idx').on(table.datasetId),
  ]
);

export const datasetVersions = pgTable(
  'dataset_versions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    datasetId: uuid('dataset_id')
      .notNull()
      .references(() => datasets.id, { onDelete: 'cascade' }),
    version: integer('version').notNull(),
    fileKey: text('file_key').notNull(),
    fileName: text('file_name').notNull(),
    fileSize: bigint('file_size', { mode: 'number' }).notNull(),
    fileFormat: fileFormatEnum('file_format').notNull(),
    rowCount: integer('row_count'),
    columnCount: integer('column_count'),
    changelog: text('changelog'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('dataset_versions_dataset_id_idx').on(table.datasetId),
    uniqueIndex('dataset_versions_dataset_version_idx').on(table.datasetId, table.version),
  ]
);

// --- Relations (for the Drizzle query API) ---------------------------------

export const usersRelations = relations(users, ({ many }) => ({
  datasets: many(datasets),
  downloads: many(downloads),
  upvotes: many(upvotes),
  bookmarks: many(bookmarks),
}));

export const datasetsRelations = relations(datasets, ({ one, many }) => ({
  user: one(users, { fields: [datasets.userId], references: [users.id] }),
  preview: one(datasetPreviews, {
    fields: [datasets.id],
    references: [datasetPreviews.datasetId],
  }),
  downloads: many(downloads),
  upvotes: many(upvotes),
  versions: many(datasetVersions),
  bookmarks: many(bookmarks),
}));

export const datasetVersionsRelations = relations(datasetVersions, ({ one }) => ({
  dataset: one(datasets, { fields: [datasetVersions.datasetId], references: [datasets.id] }),
}));

export const upvotesRelations = relations(upvotes, ({ one }) => ({
  user: one(users, { fields: [upvotes.userId], references: [users.id] }),
  dataset: one(datasets, { fields: [upvotes.datasetId], references: [datasets.id] }),
}));

export const datasetPreviewsRelations = relations(datasetPreviews, ({ one }) => ({
  dataset: one(datasets, {
    fields: [datasetPreviews.datasetId],
    references: [datasets.id],
  }),
}));

export const downloadsRelations = relations(downloads, ({ one }) => ({
  dataset: one(datasets, { fields: [downloads.datasetId], references: [datasets.id] }),
  user: one(users, { fields: [downloads.userId], references: [users.id] }),
}));

export const bookmarksRelations = relations(bookmarks, ({ one }) => ({
  user: one(users, { fields: [bookmarks.userId], references: [users.id] }),
  dataset: one(datasets, { fields: [bookmarks.datasetId], references: [datasets.id] }),
}));

// --- Inferred row types (DB layer — distinct from API types in shared/) ----

export type UserRow = typeof users.$inferSelect;
export type NewUserRow = typeof users.$inferInsert;
export type DatasetRow = typeof datasets.$inferSelect;
export type NewDatasetRow = typeof datasets.$inferInsert;
export type DatasetPreviewRow = typeof datasetPreviews.$inferSelect;
export type NewDatasetPreviewRow = typeof datasetPreviews.$inferInsert;
export type DownloadRow = typeof downloads.$inferSelect;
export type NewDownloadRow = typeof downloads.$inferInsert;
export type UpvoteRow = typeof upvotes.$inferSelect;
export type NewUpvoteRow = typeof upvotes.$inferInsert;
export type DatasetVersionRow = typeof datasetVersions.$inferSelect;
export type NewDatasetVersionRow = typeof datasetVersions.$inferInsert;
export type BookmarkRow = typeof bookmarks.$inferSelect;
export type NewBookmarkRow = typeof bookmarks.$inferInsert;
