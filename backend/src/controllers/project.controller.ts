import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as projectService from '../services/project.service';
import { sendSuccess, sendPaginated } from '../utils/response';

const createProjectSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
});

const paginationSchema = z.object({
  page: z.string().default('1').transform(Number).pipe(z.number().min(1)),
  limit: z.string().default('20').transform(Number).pipe(z.number().min(1).max(100)),
});

export async function listProjects(req: Request, res: Response, next: NextFunction) {
  try {
    const { page, limit } = paginationSchema.parse(req.query);
    const { projects, total } = await projectService.listProjects(req.user!.organizationId, page, limit);
    sendPaginated(res, projects, total, page, limit);
  } catch (err) {
    next(err);
  }
}

export async function getProject(req: Request, res: Response, next: NextFunction) {
  try {
    const project = await projectService.getProject(req.params.id, req.user!.organizationId);
    sendSuccess(res, project);
  } catch (err) {
    next(err);
  }
}

export async function createProject(req: Request, res: Response, next: NextFunction) {
  try {
    const data = createProjectSchema.parse(req.body);
    const project = await projectService.createProject(req.user!.organizationId, data);
    sendSuccess(res, project, 201);
  } catch (err) {
    next(err);
  }
}

export async function updateProject(req: Request, res: Response, next: NextFunction) {
  try {
    const data = createProjectSchema.partial().parse(req.body);
    const project = await projectService.updateProject(req.params.id, req.user!.organizationId, data);
    sendSuccess(res, project);
  } catch (err) {
    next(err);
  }
}

export async function deleteProject(req: Request, res: Response, next: NextFunction) {
  try {
    await projectService.deleteProject(req.params.id, req.user!.organizationId);
    sendSuccess(res, { message: 'Project deleted' });
  } catch (err) {
    next(err);
  }
}
