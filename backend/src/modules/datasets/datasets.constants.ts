import { datasets, users, fileFormatEnum } from '@config/database/schema';

export type FileFormat = (typeof fileFormatEnum.enumValues)[number];

export const CONTENT_TYPES: Record<FileFormat, string> = {
  csv: 'text/csv',
  json: 'application/json',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  parquet: 'application/octet-stream',
  zip: 'application/zip',
};

// Columns safe to send to the client — never expose fileKey or searchVector.
export const PUBLIC_COLUMNS = {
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
  currentVersion: datasets.currentVersion,
  archivedAt: datasets.archivedAt,
  createdAt: datasets.createdAt,
  updatedAt: datasets.updatedAt,
};

export const AUTHOR_COLUMNS = {
  id: users.id,
  name: users.name,
  avatarUrl: users.avatarUrl,
  bio: users.bio,
  username: users.username,
};

export const SYSTEM_TAGS = [
  'cambodia', 'phnom-penh', 'siem-reap', 'battambang', 'kampot',
  'population', 'health', 'education', 'agriculture', 'economy',
  'gdp', 'poverty', 'climate', 'water', 'infrastructure',
  'government', 'census', 'survey', 'geospatial', 'environment',
  'tourism', 'finance', 'transport', 'energy', 'housing',
  'unemployment', 'deforestation', 'biodiversity', 'culture', 'sport',
] as const;
