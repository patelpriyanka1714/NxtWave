import { api } from './client';
import type { Task, TaskStatus, Priority, ApiPaginated, ApiSuccess, AnalyticsData } from '../types';

export interface TaskFilters {
  page?: number;
  limit?: number;
  status?: TaskStatus;
  priority?: Priority;
  assigneeId?: string;
  projectId?: string;
}

export const tasksApi = {
  list: async (filters: TaskFilters = {}) => {
    const res = await api.get<ApiPaginated<Task>>('/tasks', { params: filters });
    return res.data;
  },

  get: async (id: string) => {
    const res = await api.get<ApiSuccess<Task>>(`/tasks/${id}`);
    return res.data.data;
  },

  create: async (data: {
    title: string;
    description?: string;
    priority?: Priority;
    assigneeId?: string;
    projectId: string;
    dueDate?: string;
  }) => {
    const res = await api.post<ApiSuccess<Task>>('/tasks', data);
    return res.data.data;
  },

  update: async (
    id: string,
    data: {
      title?: string;
      description?: string;
      priority?: Priority;
      assigneeId?: string | null;
      dueDate?: string | null;
    },
  ) => {
    const res = await api.patch<ApiSuccess<Task>>(`/tasks/${id}`, data);
    return res.data.data;
  },

  transition: async (id: string, status: TaskStatus) => {
    const res = await api.patch<ApiSuccess<Task>>(`/tasks/${id}/status`, { status });
    return res.data.data;
  },

  delete: async (id: string) => {
    await api.delete(`/tasks/${id}`);
  },

  analytics: async () => {
    const res = await api.get<ApiSuccess<AnalyticsData>>('/tasks/analytics');
    return res.data.data;
  },
};
