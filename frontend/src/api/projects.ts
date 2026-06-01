import { api } from './client';
import type { Project, ApiPaginated, ApiSuccess } from '../types';

export const projectsApi = {
  list: async (page = 1, limit = 20) => {
    const res = await api.get<ApiPaginated<Project>>('/projects', { params: { page, limit } });
    return res.data;
  },

  get: async (id: string) => {
    const res = await api.get<ApiSuccess<Project>>(`/projects/${id}`);
    return res.data.data;
  },

  create: async (data: { name: string; description?: string }) => {
    const res = await api.post<ApiSuccess<Project>>('/projects', data);
    return res.data.data;
  },

  update: async (id: string, data: { name?: string; description?: string }) => {
    const res = await api.patch<ApiSuccess<Project>>(`/projects/${id}`, data);
    return res.data.data;
  },

  delete: async (id: string) => {
    await api.delete(`/projects/${id}`);
  },
};
