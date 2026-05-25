import client from '@/api/client';
import type { Dataset, DatasetDetail, DatasetStats, PaginatedResponse } from '@/types/api.types';

export interface ListDatasetsParams {
  search?: string;
  category?: string;
  format?: string;
  tags?: string[];
  sort?: 'recent' | 'popular' | 'relevance';
  page?: number;
  limit?: number;
}

export const datasetsApi = {
  stats: () =>
    client.get<DatasetStats>('/datasets/stats').then((r) => r.data),

  list: (params?: ListDatasetsParams) =>
    client.get<PaginatedResponse<Dataset>>('/datasets', { params }).then((r) => r.data),

  get: (slug: string) =>
    client.get<DatasetDetail>(`/datasets/${slug}`).then((r) => r.data),

  download: (id: string) =>
    client.get<{ url: string; fileName: string }>(`/datasets/${id}/download`).then((r) => r.data),

  upload: (form: FormData, onProgress?: (pct: number) => void) =>
    client.post<Dataset>('/datasets', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (e) => {
        if (onProgress && e.total) {
          onProgress(Math.round((e.loaded * 100) / e.total));
        }
      },
    }).then((r) => r.data),

  upvote: (id: string) =>
    client.post<{ upvoted: boolean; upvoteCount: number }>(`/datasets/${id}/upvote`).then((r) => r.data),

  remove: (id: string) => client.delete(`/datasets/${id}`),
};
