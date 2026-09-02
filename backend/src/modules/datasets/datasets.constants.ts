import { datasets, users } from '@config/database/schema';
import { type FileFormat } from '@shared/types/dataset.types';

export const CONTENT_TYPES: Record<FileFormat, string> = {
  csv: 'text/csv',
  json: 'application/json',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  parquet: 'application/octet-stream',
  zip: 'application/zip',
  txt: 'text/plain',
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


// MIME types file-type's magic-byte detection would report for a genuine file
// of this extension. Formats not listed here (csv/json/txt) are plain text —
// they have no binary signature, so file-type returns undefined for them and
// that's expected, not a rejection.
export const EXPECTED_MAGIC_MIME: Partial<Record<FileFormat, string[]>> = {
  xlsx: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/zip'], // xlsx is itself a zip container
  zip: ['application/zip'],
  // parquet has a magic footer ('PAR1') but file-type doesn't detect it as of writing —
  // leave unlisted so it falls through to the "undetectable" branch below.
};