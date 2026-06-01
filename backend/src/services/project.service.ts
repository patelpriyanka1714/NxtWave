import { Types } from 'mongoose';
import { Project } from '../models/Project';
import { Task } from '../models/Task';
import { ApiError } from '../utils/ApiError';

function toProjectResponse(project: Record<string, unknown>, taskCount: number) {
  return {
    id: (project._id as Types.ObjectId)?.toString() ?? project.id,
    name: project.name,
    description: project.description,
    organizationId: (project.organizationId as Types.ObjectId)?.toString(),
    taskCount,
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
  };
}

export async function listProjects(organizationId: string, page: number, limit: number) {
  const skip = (page - 1) * limit;
  const filter = { organizationId: new Types.ObjectId(organizationId) };

  const [projects, total] = await Promise.all([
    Project.find(filter).skip(skip).limit(limit).sort({ createdAt: -1 }).lean(),
    Project.countDocuments(filter),
  ]);

  const projectsWithCount = await Promise.all(
    (projects as unknown as Record<string, unknown>[]).map(async (p) => {
      const taskCount = await Task.countDocuments({ projectId: (p._id as Types.ObjectId) });
      return toProjectResponse(p, taskCount);
    }),
  );

  return { projects: projectsWithCount, total };
}

export async function getProject(projectId: string, organizationId: string) {
  const project = await Project.findOne({
    _id: new Types.ObjectId(projectId),
    organizationId: new Types.ObjectId(organizationId),
  }).lean();

  if (!project) throw ApiError.notFound('Project');

  const taskCount = await Task.countDocuments({ projectId: project._id });
  return toProjectResponse(project as unknown as Record<string, unknown>, taskCount);
}

export async function createProject(
  organizationId: string,
  data: { name: string; description?: string },
) {
  const project = await Project.create({
    ...data,
    organizationId: new Types.ObjectId(organizationId),
  });

  return toProjectResponse(project.toObject() as unknown as Record<string, unknown>, 0);
}

export async function updateProject(
  projectId: string,
  organizationId: string,
  data: { name?: string; description?: string },
) {
  const project = await Project.findOneAndUpdate(
    { _id: new Types.ObjectId(projectId), organizationId: new Types.ObjectId(organizationId) },
    { $set: data },
    { new: true },
  ).lean();

  if (!project) throw ApiError.notFound('Project');

  const taskCount = await Task.countDocuments({ projectId: project._id });
  return toProjectResponse(project as unknown as Record<string, unknown>, taskCount);
}

export async function deleteProject(projectId: string, organizationId: string) {
  const project = await Project.findOneAndDelete({
    _id: new Types.ObjectId(projectId),
    organizationId: new Types.ObjectId(organizationId),
  });

  if (!project) throw ApiError.notFound('Project');
}
