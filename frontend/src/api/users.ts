import { api } from './client';
import type { User, ApiPaginated, ApiSuccess, Role } from '../types';

export const usersApi = {
  list: async (page = 1, limit = 20) => {
    const res = await api.get<ApiPaginated<User>>('/users', { params: { page, limit } });
    return res.data;
  },

  get: async (id: string) => {
    const res = await api.get<ApiSuccess<User>>(`/users/${id}`);
    return res.data.data;
  },

  create: async (data: { email: string; password: string; name: string; role: Role }) => {
    const res = await api.post<ApiSuccess<User>>('/users', data);
    return res.data.data;
  },

  update: async (id: string, data: { name?: string; role?: Role; isActive?: boolean }) => {
    const res = await api.patch<ApiSuccess<User>>(`/users/${id}`, data);
    return res.data.data;
  },

  delete: async (id: string) => {
    await api.delete(`/users/${id}`);
  },
};
