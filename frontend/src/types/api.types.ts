import type { FileFormat } from '@shared/types/dataset.types';
export type { FileFormat };

export interface DatasetAuthor {
  id: string;
  name: string;
  avatarUrl: string | null;
  bio: string | null;
  username: string | null;
}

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
  fileName: string;
  fileSize: number;
  fileFormat: FileFormat;
  rowCount: number | null;
  columnCount: number | null;
  downloadCount: number;
  upvoteCount: number;
  hasUpvoted: boolean;
  hasBookmarked: boolean;
  isPublic: boolean;
  archivedAt: string | null;
  author: DatasetAuthor;
  createdAt: string;
  updatedAt: string;
}

export interface DatasetPreview {
  id: string;
  datasetId: string;
  headers: string[];
  rows: Record<string, unknown>[];
  columnTypes: Record<string, string>;
  nullCounts: Record<string, number>;
  createdAt: string;
}

export interface DatasetDetail extends Dataset {
  preview: DatasetPreview | null;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  bio: string | null;
  username: string | null;
  hasAgreedToTerms: boolean;
  createdAt: string;
}

export interface PublicUser {
  id: string;
  name: string;
  avatarUrl: string | null;
  bio: string | null;
  username: string | null;
  createdAt: string;
}

export interface UserProfile {
  user: PublicUser;
  datasets: PaginatedResponse<Dataset>;
}

export interface DatasetStats {
  total: number;
  categoryCount: number;
  formatCount: number;
  contributorCount: number;
}

export interface TopContributor {
  id: string;
  name: string;
  avatarUrl: string | null;
  bio: string | null;
  username: string | null;
  datasetCount: number;
}

export interface DashboardStats {
  total: number;
  totalDownloads: number;
  publicCount: number;
  privateCount: number;
}

export interface DashboardData {
  stats: DashboardStats;
  datasets: PaginatedResponse<Dataset>;
}
