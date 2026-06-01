import { api } from './client';
import type { AuthResponse, AuthUser } from '../types';

export const authApi = {
  register: async (data: {
    email: string;
    password: string;
    name: string;
    organizationName: string;
  }) => {
    const res = await api.post<{ data: AuthResponse }>('/auth/register', data);
    return res.data.data;
  },

  login: async (email: string, password: string) => {
    const res = await api.post<{ data: AuthResponse }>('/auth/login', { email, password });
    return res.data.data;
  },

  logout: async (refreshToken: string) => {
    await api.post('/auth/logout', { refreshToken });
  },

  me: async () => {
    const res = await api.get<{ data: AuthUser }>('/auth/me');
    return res.data.data;
  },

  refresh: async (refreshToken: string) => {
    const res = await api.post<{ data: { accessToken: string; refreshToken: string } }>(
      '/auth/refresh',
      { refreshToken },
    );
    return res.data.data;
  },
};
