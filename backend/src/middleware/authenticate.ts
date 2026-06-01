import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { ApiError } from '../utils/ApiError';
import { User } from '../models/User';

interface AccessTokenPayload {
  sub: string;
  email: string;
  name: string;
  role: string;
  organizationId: string;
}

export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    return next(ApiError.unauthorized('Missing or invalid Authorization header'));
  }

  const token = authHeader.slice(7);
  let payload: AccessTokenPayload;

  try {
    payload = jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenPayload;
  } catch {
    return next(ApiError.unauthorized('Invalid or expired access token'));
  }

  const user = await User.findById(payload.sub)
    .select('email name role organizationId isActive')
    .lean();

  if (!user || !user.isActive) {
    return next(ApiError.unauthorized('User not found or deactivated'));
  }

  req.user = {
    id: user._id.toString(),
    email: user.email,
    name: user.name,
    role: user.role,
    organizationId: user.organizationId.toString(),
  };

  next();
}
