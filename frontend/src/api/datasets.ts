import client from '@/api/client';
import type { Dataset, DatasetDetail, DatasetStats, PaginatedResponse, DatasetPreview, TopContributor } from '@/types/api.types';

export interface ZipEntry {
  name: string;
  size: number;
  previewable: boolean;
}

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

  upload: (form: FormData, onProgress?: (pct: number) => void, signal?: AbortSignal) =>
    client.post<Dataset>('/datasets', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (e) => {
        if (onProgress && e.total) {
          onProgress(Math.round((e.loaded * 100) / e.total));
        }
      },
      signal,
    }).then((r) => r.data),

  upvote: (id: string) =>
    client.post<{ upvoted: boolean; upvoteCount: number }>(`/datasets/${id}/upvote`).then((r) => r.data),

  bookmark: (id: string) =>
    client.post<{ bookmarked: boolean }>(`/datasets/${id}/bookmark`).then((r) => r.data),

  archive: (id: string) =>
    client.post<{ archived: boolean; archivedAt: string | null }>(`/datasets/${id}/archive`).then((r) => r.data),

  unarchive: (id: string) =>
    client.post<{ archived: boolean; archivedAt: string | null }>(`/datasets/${id}/unarchive`).then((r) => r.data),

  update: (id: string, data: { title?: string; description?: string; category?: string; tags?: string[]; isPublic?: boolean }) =>
    client.put<Dataset>(`/datasets/${id}`, data).then((r) => r.data),

  uploadDescriptionImage: (id: string, file: File) => {
    const form = new FormData();
    form.append('image', file);
    return client
      .post<{ url: string; key: string }>(`/datasets/${id}/description/images`, form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data);
  },

  deleteDescriptionImage: (id: string, key: string) =>
    client.delete(`/datasets/${id}/description/images`, { data: { key } }),

  popularTags: () =>
    client.get<{ tags: { tag: string; count: number }[] }>('/datasets/tags/popular').then((r) => r.data),

  popularCategories: () =>
    client.get<{ categories: { category: string; count: number }[] }>('/datasets/categories/popular').then((r) => r.data),

  topContributors: () =>
    client.get<TopContributor[]>('/datasets/contributors/top').then((r) => r.data),

  suggest: (q: string, limit = 8) =>
    client
      .get<{ suggestions: string[] }>('/datasets/suggest', { params: { q, limit } })
      .then((r) => r.data),

  remove: (id: string) => client.delete(`/datasets/${id}`),

  zipEntries: (id: string) =>
    client.get<{ entries: ZipEntry[] }>(`/datasets/${id}/zip-entries`).then((r) => r.data),

  zipPreview: (id: string, entry: string) =>
    client
      .get<DatasetPreview>(`/datasets/${id}/zip-preview`, { params: { entry } })
      .then((r) => r.data),
};
