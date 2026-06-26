import client from '@/api/client';
import type { UserProfile, AuthUser, DashboardData, Dataset, PaginatedResponse } from '@/types/api.types';

export const usersApi = {
  getProfile: (identifier: string, page = 1, limit = 12, sort = 'recent') =>
    client
      .get<UserProfile>(`/users/${identifier}`, { params: { page, limit, sort } })
      .then((r) => r.data),

  myDatasets: (
    page = 1,
    limit = 20,
    filters?: { search?: string; category?: string; format?: string; tag?: string; isPublic?: string; sort?: string }
  ) =>
    client
      .get<DashboardData>('/users/me/datasets', { params: { page, limit, ...filters } })
      .then((r) => r.data),

  myBookmarks: (
    page = 1,
    limit = 12,
    filters?: { search?: string; category?: string; format?: string; tag?: string; sort?: string }
  ) =>
    client
      .get<PaginatedResponse<Dataset>>('/users/me/bookmarks', { params: { page, limit, ...filters } })
      .then((r) => r.data),

  myArchivedDatasets: (page = 1, limit = 20) =>
    client
      .get<PaginatedResponse<Dataset>>('/users/me/archived', { params: { page, limit } })
      .then((r) => r.data),

  uploadAvatar: (file: File) => {
    const form = new FormData();
    form.append('avatar', file);
    return client
      .post<AuthUser>('/users/me/avatar', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data);
  },

  updateMe: (data: { name?: string; bio?: string | null; username?: string; hasAgreedToTerms?: boolean }) =>
    client.put<AuthUser>('/users/me', data).then((r) => r.data),

  checkUsername: (username: string) =>
    client.get<{ available: boolean }>('/users/check-username', { params: { username } }).then((r) => r.data),

  deleteMe: () => client.delete('/users/me'),
};
