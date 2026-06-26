export const FILE_FORMATS = ['csv', 'json', 'xlsx', 'parquet', 'zip', 'txt'] as const;

export type FileFormat = (typeof FILE_FORMATS)[number];

export const DATASET_CATEGORIES = [
  'economics',
  'health',
  'education',
  'environment',
  'population',
  'infrastructure',
  'agriculture',
  'technology',
  'business',
  'tourism',
  'energy',
  'labor',
  'governance',
] as const;

export type DatasetCategory = (typeof DATASET_CATEGORIES)[number];

export interface Dataset {
  id: string;
  userId: string;
  title: string;
  slug: string;
  description: string;
  category: DatasetCategory;
  tags: string[];
  fileKey: string;
  fileName: string;
  fileSize: number;
  fileFormat: FileFormat;
  rowCount: number | null;
  columnCount: number | null;
  downloadCount: number;
  isPublic: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface DatasetPreview {
  id: string;
  datasetId: string;
  headers: string[];
  rows: Record<string, unknown>[];
  columnTypes: Record<string, string>;
  nullCounts: Record<string, number>;
  createdAt: Date;
}
