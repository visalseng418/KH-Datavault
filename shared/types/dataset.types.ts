export type FileFormat = 'csv' | 'json' | 'xlsx' | 'parquet' | 'zip';

export type DatasetCategory =
  | 'economics'
  | 'health'
  | 'education'
  | 'environment'
  | 'population'
  | 'infrastructure'
  | 'agriculture'
  | 'other';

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
