import bcrypt from 'bcryptjs';
import { Types } from 'mongoose';
import type { Role } from '../types';
import { User } from '../models/User';
import { env } from '../config/env';
import { ApiError } from '../utils/ApiError';

function toSafeUser(user: Record<string, unknown>) {
  return {
    id: (user._id as Types.ObjectId)?.toString() ?? user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    isActive: user.isActive,
    organizationId: (user.organizationId as Types.ObjectId)?.toString(),
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export async function listUsers(organizationId: string, page: number, limit: number) {
  const skip = (page - 1) * limit;
  const filter = { organizationId: new Types.ObjectId(organizationId) };

  const [users, total] = await Promise.all([
    User.find(filter)
      .select('-passwordHash -__v')
      .skip(skip)
      .limit(limit)
      .sort({ createdAt: -1 })
      .lean(),
    User.countDocuments(filter),
  ]);

  return { users: (users as unknown as Record<string, unknown>[]).map(toSafeUser), total };
}

export async function getUser(userId: string, organizationId: string) {
  const user = await User.findOne({
    _id: new Types.ObjectId(userId),
    organizationId: new Types.ObjectId(organizationId),
  })
    .select('-passwordHash -__v')
    .lean();

  if (!user) throw ApiError.notFound('User');
  return toSafeUser(user as unknown as Record<string, unknown>);
}

export async function createUser(
  organizationId: string,
  data: { email: string; password: string; name: string; role: Role },
) {
  const existing = await User.findOne({ email: data.email.toLowerCase() });
  if (existing) throw ApiError.conflict('Email already registered');

  const passwordHash = await bcrypt.hash(data.password, env.BCRYPT_ROUNDS);
  const user = await User.create({
    email: data.email,
    name: data.name,
    passwordHash,
    role: data.role,
    organizationId: new Types.ObjectId(organizationId),
  });

  return toSafeUser(user.toObject() as unknown as Record<string, unknown>);
}

export async function updateUser(
  userId: string,
  organizationId: string,
  data: { name?: string; role?: Role; isActive?: boolean },
) {
  const user = await User.findOneAndUpdate(
    { _id: new Types.ObjectId(userId), organizationId: new Types.ObjectId(organizationId) },
    { $set: data },
    { new: true },
  )
    .select('-passwordHash -__v')
    .lean();

  if (!user) throw ApiError.notFound('User');
  return toSafeUser(user as unknown as Record<string, unknown>);
}

export async function deleteUser(userId: string, organizationId: string, requesterId: string) {
  if (userId === requesterId) {
    throw ApiError.badRequest('Cannot delete your own account', 'SELF_DELETE');
  }

  const user = await User.findOneAndDelete({
    _id: new Types.ObjectId(userId),
    organizationId: new Types.ObjectId(organizationId),
  });

  if (!user) throw ApiError.notFound('User');
}
