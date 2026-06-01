import { Types } from 'mongoose';
import type { TaskStatus, Priority, Role } from '../types';
import { Task } from '../models/Task';
import { Project } from '../models/Project';
import { User } from '../models/User';
import { redis, CACHE_KEYS } from '../config/redis';
import { env } from '../config/env';
import { ApiError } from '../utils/ApiError';

// Valid forward transitions only; BLOCKED reachable from any active state
const STATUS_TRANSITIONS: Record<TaskStatus, TaskStatus[]> = {
  TODO: ['IN_PROGRESS', 'BLOCKED'],
  IN_PROGRESS: ['IN_REVIEW', 'BLOCKED'],
  IN_REVIEW: ['DONE', 'IN_PROGRESS', 'BLOCKED'],
  DONE: [],
  BLOCKED: ['TODO', 'IN_PROGRESS'],
};

function canTransition(from: TaskStatus, to: TaskStatus): boolean {
  return STATUS_TRANSITIONS[from].includes(to);
}

export interface TaskFilters {
  status?: TaskStatus;
  priority?: Priority;
  assigneeId?: string;
  projectId?: string;
  page: number;
  limit: number;
}

function toTaskResponse(task: Record<string, unknown>) {
  const assignee = task.assigneeId as Record<string, unknown> | null | undefined;
  const creator = task.creatorId as Record<string, unknown> | null | undefined;
  const project = task.projectId as Record<string, unknown> | null | undefined;

  return {
    id: (task._id as Types.ObjectId)?.toString() ?? task.id,
    title: task.title,
    description: task.description,
    priority: task.priority,
    status: task.status,
    dueDate: task.dueDate,
    completedAt: task.completedAt,
    organizationId: (task.organizationId as Types.ObjectId)?.toString(),
    assignee: assignee
      ? {
          id: (assignee._id as Types.ObjectId)?.toString() ?? assignee.id,
          name: assignee.name,
          email: assignee.email,
        }
      : null,
    creator: creator
      ? {
          id: (creator._id as Types.ObjectId)?.toString() ?? creator.id,
          name: creator.name,
          email: creator.email,
        }
      : null,
    project: project
      ? {
          id: (project._id as Types.ObjectId)?.toString() ?? project.id,
          name: project.name,
        }
      : null,
    createdAt: task.createdAt,
    updatedAt: task.updatedAt,
  };
}

export async function listTasks(
  organizationId: string,
  filters: TaskFilters,
  requesterId: string,
  requesterRole: Role,
) {
  const { status, priority, assigneeId, projectId, page, limit } = filters;
  const skip = (page - 1) * limit;

  // MEMBER can only see their own tasks
  const effectiveAssigneeId = requesterRole === 'MEMBER' ? requesterId : assigneeId;

  const cacheKey = effectiveAssigneeId
    ? CACHE_KEYS.tasksByAssignee(
        effectiveAssigneeId,
        JSON.stringify({ status, priority, projectId, page, limit }),
      )
    : null;

  if (cacheKey) {
    const cached = await redis.get(cacheKey).catch(() => null);
    if (cached) return JSON.parse(cached);
  }

  const filter: Record<string, unknown> = { organizationId: new Types.ObjectId(organizationId) };
  if (effectiveAssigneeId) filter.assigneeId = new Types.ObjectId(effectiveAssigneeId);
  if (status) filter.status = status;
  if (priority) filter.priority = priority;
  if (projectId) filter.projectId = new Types.ObjectId(projectId);

  const [tasks, total] = await Promise.all([
    Task.find(filter)
      .populate('assigneeId', 'name email')
      .populate('creatorId', 'name email')
      .populate('projectId', 'name')
      .skip(skip)
      .limit(limit)
      .sort({ dueDate: 1, createdAt: -1 }),
    Task.countDocuments(filter),
  ]);

  const result = {
    tasks: (tasks as unknown as Array<{ toObject(): Record<string, unknown> }>).map((t) =>
      toTaskResponse(t.toObject()),
    ),
    total,
  };

  if (cacheKey) {
    redis.setex(cacheKey, env.CACHE_TTL_SECONDS, JSON.stringify(result)).catch(() => null);
  }

  return result;
}

export async function getTask(taskId: string, organizationId: string) {
  const task = await Task.findOne({
    _id: new Types.ObjectId(taskId),
    organizationId: new Types.ObjectId(organizationId),
  })
    .populate('assigneeId', 'name email')
    .populate('creatorId', 'name email')
    .populate('projectId', 'name');

  if (!task) throw ApiError.notFound('Task');
  return toTaskResponse(task.toObject() as unknown as Record<string, unknown>);
}

export async function createTask(
  organizationId: string,
  creatorId: string,
  data: {
    title: string;
    description?: string;
    priority?: Priority;
    assigneeId?: string;
    projectId: string;
    dueDate?: Date;
  },
) {
  const project = await Project.findOne({
    _id: new Types.ObjectId(data.projectId),
    organizationId: new Types.ObjectId(organizationId),
  });
  if (!project) throw ApiError.notFound('Project');

  if (data.assigneeId) {
    const assignee = await User.findOne({
      _id: new Types.ObjectId(data.assigneeId),
      organizationId: new Types.ObjectId(organizationId),
    });
    if (!assignee) throw ApiError.badRequest('Assignee not found in organization', 'INVALID_ASSIGNEE');
  }

  const task = await Task.create({
    title: data.title,
    description: data.description,
    priority: data.priority ?? 'MEDIUM',
    status: 'TODO',
    assigneeId: data.assigneeId ? new Types.ObjectId(data.assigneeId) : undefined,
    creatorId: new Types.ObjectId(creatorId),
    projectId: new Types.ObjectId(data.projectId),
    organizationId: new Types.ObjectId(organizationId),
    dueDate: data.dueDate,
  });

  await task.populate('assigneeId', 'name email');
  await task.populate('creatorId', 'name email');
  await task.populate('projectId', 'name');

  await invalidateTaskCache(data.assigneeId ?? null, data.projectId);
  return toTaskResponse(task.toObject() as unknown as Record<string, unknown>);
}

export async function updateTask(
  taskId: string,
  organizationId: string,
  requesterId: string,
  requesterRole: Role,
  data: {
    title?: string;
    description?: string;
    priority?: Priority;
    assigneeId?: string | null;
    dueDate?: Date | null;
  },
) {
  const task = await Task.findOne({
    _id: new Types.ObjectId(taskId),
    organizationId: new Types.ObjectId(organizationId),
  });
  if (!task) throw ApiError.notFound('Task');

  // MEMBER can only update tasks assigned to them
  if (requesterRole === 'MEMBER' && task.assigneeId?.toString() !== requesterId) {
    throw ApiError.forbidden('You can only update tasks assigned to you');
  }

  if (data.assigneeId !== undefined && data.assigneeId !== null) {
    const assignee = await User.findOne({
      _id: new Types.ObjectId(data.assigneeId),
      organizationId: new Types.ObjectId(organizationId),
    });
    if (!assignee) throw ApiError.badRequest('Assignee not found in organization', 'INVALID_ASSIGNEE');
  }

  const oldAssigneeId = task.assigneeId?.toString() ?? null;

  const updateData: Record<string, unknown> = {};
  if (data.title !== undefined) updateData.title = data.title;
  if (data.description !== undefined) updateData.description = data.description;
  if (data.priority !== undefined) updateData.priority = data.priority;
  if (data.dueDate !== undefined) updateData.dueDate = data.dueDate;
  if (data.assigneeId !== undefined) {
    updateData.assigneeId = data.assigneeId ? new Types.ObjectId(data.assigneeId) : null;
  }

  const updated = await Task.findByIdAndUpdate(taskId, { $set: updateData }, { new: true })
    .populate('assigneeId', 'name email')
    .populate('creatorId', 'name email')
    .populate('projectId', 'name');

  await invalidateTaskCache(oldAssigneeId, task.projectId.toString());
  if (data.assigneeId !== undefined) {
    await invalidateTaskCache(data.assigneeId, task.projectId.toString());
  }

  return toTaskResponse(updated!.toObject() as unknown as Record<string, unknown>);
}

export async function transitionStatus(
  taskId: string,
  organizationId: string,
  requesterId: string,
  requesterRole: Role,
  newStatus: TaskStatus,
) {
  const task = await Task.findOne({
    _id: new Types.ObjectId(taskId),
    organizationId: new Types.ObjectId(organizationId),
  });
  if (!task) throw ApiError.notFound('Task');

  // Only assignee or MANAGER+ can advance status
  if (requesterRole === 'MEMBER' && task.assigneeId?.toString() !== requesterId) {
    throw ApiError.forbidden('Only the assignee or a manager can change task status');
  }

  if (!canTransition(task.status, newStatus)) {
    throw ApiError.badRequest(
      `Invalid status transition: ${task.status} → ${newStatus}. Allowed: ${STATUS_TRANSITIONS[task.status].join(', ') || 'none'}`,
      'INVALID_TRANSITION',
    );
  }

  const completedAt = newStatus === 'DONE' ? new Date() : task.completedAt;

  const updated = await Task.findByIdAndUpdate(
    taskId,
    { $set: { status: newStatus, completedAt } },
    { new: true },
  )
    .populate('assigneeId', 'name email')
    .populate('creatorId', 'name email')
    .populate('projectId', 'name');

  await invalidateTaskCache(task.assigneeId?.toString() ?? null, task.projectId.toString());
  return toTaskResponse(updated!.toObject() as unknown as Record<string, unknown>);
}

export async function deleteTask(taskId: string, organizationId: string, requesterRole: Role) {
  if (requesterRole === 'MEMBER') {
    throw ApiError.forbidden('Members cannot delete tasks');
  }

  const task = await Task.findOneAndDelete({
    _id: new Types.ObjectId(taskId),
    organizationId: new Types.ObjectId(organizationId),
  });

  if (!task) throw ApiError.notFound('Task');
  await invalidateTaskCache(task.assigneeId?.toString() ?? null, task.projectId.toString());
}

async function invalidateTaskCache(assigneeId: string | null, projectId: string) {
  const patterns = [
    assigneeId ? `tasks:assignee:${assigneeId}:*` : null,
    `tasks:project:${projectId}:*`,
  ].filter(Boolean) as string[];

  for (const pattern of patterns) {
    const keys = await redis.keys(pattern).catch(() => [] as string[]);
    if (keys.length > 0) {
      await redis.del(...keys).catch(() => null);
    }
  }
}

export async function getAnalytics(organizationId: string) {
  const now = new Date();
  const orgId = new Types.ObjectId(organizationId);

  // Overdue tasks per user via aggregation
  const overdueByUser = await Task.aggregate([
    {
      $match: {
        organizationId: orgId,
        dueDate: { $lt: now },
        status: { $ne: 'DONE' },
        assigneeId: { $exists: true, $ne: null },
      },
    },
    { $group: { _id: '$assigneeId', overdueCount: { $sum: 1 } } },
    {
      $lookup: {
        from: 'users',
        localField: '_id',
        foreignField: '_id',
        as: 'user',
      },
    },
    { $unwind: '$user' },
    {
      $project: {
        _id: 0,
        user: {
          id: { $toString: '$user._id' },
          name: '$user.name',
          email: '$user.email',
        },
        overdueCount: 1,
      },
    },
  ]);

  // Average completion time in hours via aggregation
  const completionStats = await Task.aggregate([
    {
      $match: {
        organizationId: orgId,
        status: 'DONE',
        completedAt: { $exists: true, $ne: null },
      },
    },
    {
      $group: {
        _id: null,
        avgMs: { $avg: { $subtract: ['$completedAt', '$createdAt'] } },
        count: { $sum: 1 },
      },
    },
  ]);

  const stats = completionStats[0] as { avgMs: number; count: number } | undefined;
  const avgCompletionHours = stats ? Math.round((stats.avgMs / 3_600_000) * 10) / 10 : null;

  return {
    overdueTasksPerUser: overdueByUser,
    avgCompletionTimeHours: avgCompletionHours,
    totalDoneTasks: stats?.count ?? 0,
  };
}
