import client from '@/api/client';
import type { AuthUser } from '@/types/api.types';

export const authApi = {
  me: () => client.get<AuthUser>('/auth/me').then((r) => r.data),
  refresh: () =>
    client.post<{ accessToken: string; user: AuthUser }>('/auth/refresh').then((r) => r.data),
  logout: () => client.post('/auth/logout'),
};
