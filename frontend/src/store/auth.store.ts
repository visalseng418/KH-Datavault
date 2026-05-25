import { create } from 'zustand';
import { authApi } from '@/api/auth';
import type { AuthUser } from '@/types/api.types';

interface AuthState {
  user: AuthUser | null;
  accessToken: string | null;
  isLoading: boolean;
  isInitialized: boolean;
  initialize: () => Promise<void>;
  setAccessToken: (token: string) => void;
  setUser: (user: AuthUser | null) => void;
  logout: () => Promise<void>;
  clearAuth: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  accessToken: null,
  isLoading: false,
  isInitialized: false,

  initialize: async () => {
    set({ isLoading: true });
    try {
      const { accessToken, user } = await authApi.refresh();
      set({ accessToken, user, isInitialized: true });
    } catch {
      set({ user: null, accessToken: null, isInitialized: true });
    } finally {
      set({ isLoading: false });
    }
  },

  setAccessToken: (token) => set({ accessToken: token }),

  setUser: (user) => set({ user }),

  logout: async () => {
    try {
      await authApi.logout();
    } finally {
      set({ user: null, accessToken: null });
    }
  },

  clearAuth: () => set({ user: null, accessToken: null }),
}));
