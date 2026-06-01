import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as taskService from '../services/task.service';
import { sendSuccess, sendPaginated } from '../utils/response';

// MongoDB ObjectId: 24 hex characters
const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid ID format');

const createTaskSchema = z.object({
  title: z.string().min(1, 'title is required'),
  description: z.string().optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH']).default('MEDIUM'),
  assigneeId: objectId.optional(),
  projectId: objectId,
  dueDate: z
    .string()
    .datetime()
    .refine((d) => new Date(d) > new Date(), { message: 'due_date must be a future date' })
    .transform((d) => new Date(d))
    .optional(),
});

const updateTaskSchema = z.object({
  title: z.string().min(1).optional(),
  description: z.string().optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH']).optional(),
  assigneeId: objectId.nullable().optional(),
  dueDate: z
    .string()
    .datetime()
    .refine((d) => new Date(d) > new Date(), { message: 'due_date must be a future date' })
    .transform((d) => new Date(d))
    .nullable()
    .optional(),
});

const transitionSchema = z.object({
  status: z.enum(['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE', 'BLOCKED']),
});

const listSchema = z.object({
  page: z.string().default('1').transform(Number).pipe(z.number().min(1)),
  limit: z.string().default('20').transform(Number).pipe(z.number().min(1).max(100)),
  status: z.enum(['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE', 'BLOCKED']).optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH']).optional(),
  assigneeId: objectId.optional(),
  projectId: objectId.optional(),
});

export async function listTasks(req: Request, res: Response, next: NextFunction) {
  try {
    const filters = listSchema.parse(req.query);
    const { tasks, total } = await taskService.listTasks(
      req.user!.organizationId,
      filters,
      req.user!.id,
      req.user!.role,
    );
    sendPaginated(res, tasks, total, filters.page, filters.limit);
  } catch (err) {
    next(err);
  }
}

export async function getTask(req: Request, res: Response, next: NextFunction) {
  try {
    const task = await taskService.getTask(req.params.id, req.user!.organizationId);
    sendSuccess(res, task);
  } catch (err) {
    next(err);
  }
}

export async function createTask(req: Request, res: Response, next: NextFunction) {
  try {
    const data = createTaskSchema.parse(req.body);
    const task = await taskService.createTask(req.user!.organizationId, req.user!.id, data);
    sendSuccess(res, task, 201);
  } catch (err) {
    next(err);
  }
}

export async function updateTask(req: Request, res: Response, next: NextFunction) {
  try {
    const data = updateTaskSchema.parse(req.body);
    const task = await taskService.updateTask(
      req.params.id,
      req.user!.organizationId,
      req.user!.id,
      req.user!.role,
      data,
    );
    sendSuccess(res, task);
  } catch (err) {
    next(err);
  }
}

export async function transitionStatus(req: Request, res: Response, next: NextFunction) {
  try {
    const { status } = transitionSchema.parse(req.body);
    const task = await taskService.transitionStatus(
      req.params.id,
      req.user!.organizationId,
      req.user!.id,
      req.user!.role,
      status,
    );
    sendSuccess(res, task);
  } catch (err) {
    next(err);
  }
}

export async function deleteTask(req: Request, res: Response, next: NextFunction) {
  try {
    await taskService.deleteTask(req.params.id, req.user!.organizationId, req.user!.role);
    sendSuccess(res, { message: 'Task deleted' });
  } catch (err) {
    next(err);
  }
}

export async function getAnalytics(req: Request, res: Response, next: NextFunction) {
  try {
    const analytics = await taskService.getAnalytics(req.user!.organizationId);
    sendSuccess(res, analytics);
  } catch (err) {
    next(err);
  }
}
