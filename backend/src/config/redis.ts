import Redis from 'ioredis';
import { env } from './env';
import { logger } from '../utils/logger';

export const redis = new Redis(env.REDIS_URL, {
  lazyConnect: true,
  maxRetriesPerRequest: null,
  retryStrategy() {
    return null;
  },
});

redis.on('connect', () => logger.info('Redis connected'));
redis.on('error', (err: NodeJS.ErrnoException) => {
  if (err.code !== 'ECONNREFUSED') {
    logger.error('Redis error', { err: err.message });
  }
});

export const CACHE_KEYS = {
  tasksByAssignee: (assigneeId: string, query: string) =>
    `tasks:assignee:${assigneeId}:${query}`,
  tasksByProject: (projectId: string, query: string) =>
    `tasks:project:${projectId}:${query}`,
  taskById: (taskId: string) => `task:${taskId}`,
};
