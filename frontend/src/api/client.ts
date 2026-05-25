import axios from 'axios';
import type { InternalAxiosRequestConfig } from 'axios';
import { toast } from 'sonner';
import { useAuthStore } from '@/store/auth.store';
import type { AuthUser } from '@/types/api.types';

interface RetryableConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

const client = axios.create({
  baseURL: '/api',
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
});

// Attach the in-memory access token to every outgoing request.
client.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken;
  if (token) {
    config.headers['Authorization'] = `Bearer ${token}`;
  }
  return config;
});

// Requests waiting for an in-flight refresh to complete.
let isRefreshing = false;
let failedQueue: Array<{ resolve: (token: string) => void; reject: (err: unknown) => void }> = [];

function flushQueue(token: string | null, error: unknown = null) {
  failedQueue.forEach(({ resolve, reject }) => {
    if (token) resolve(token);
    else reject(error);
  });
  failedQueue = [];
}

client.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config as RetryableConfig;

    if (error.response?.status === 429) {
      // Suppress toast for silent background calls — only notify on user-triggered requests.
      if (originalRequest.url !== '/auth/refresh') {
        toast.error('Too many requests, try again later.');
      }
      return Promise.reject(error);
    }

    if (error.response?.status === 401 && !originalRequest._retry) {
      // Refresh itself returned 401 — not logged in or session expired.
      // Just clear auth state; ProtectedRoute handles the redirect for protected pages.
      if (originalRequest.url === '/auth/refresh') {
        useAuthStore.getState().clearAuth();
        return Promise.reject(error);
      }

      // Another refresh is already in-flight — queue this request.
      if (isRefreshing) {
        return new Promise<string>((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        }).then((token) => {
          originalRequest.headers['Authorization'] = `Bearer ${token}`;
          return client(originalRequest);
        });
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const { data } = await client.post<{ accessToken: string; user: AuthUser }>('/auth/refresh');
        const { accessToken, user } = data;
        useAuthStore.getState().setAccessToken(accessToken);
        useAuthStore.getState().setUser(user);
        flushQueue(accessToken);
        originalRequest.headers['Authorization'] = `Bearer ${accessToken}`;
        return client(originalRequest);
      } catch (refreshError) {
        flushQueue(null, refreshError);
        useAuthStore.getState().clearAuth();
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);

export default client;
