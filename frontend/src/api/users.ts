import client from '@/api/client';
import type { UserProfile, AuthUser, DashboardData } from '@/types/api.types';

export const usersApi = {
  getProfile: (userId: string, page = 1, limit = 12) =>
    client
      .get<UserProfile>(`/users/${userId}`, { params: { page, limit } })
      .then((r) => r.data),

  myDatasets: (page = 1, limit = 20) =>
    client
      .get<DashboardData>('/users/me/datasets', { params: { page, limit } })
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

  updateMe: (data: { name?: string; bio?: string | null }) =>
    client.put<AuthUser>('/users/me', data).then((r) => r.data),

  deleteMe: () => client.delete('/users/me'),
};
