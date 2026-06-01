import { Request, Response, NextFunction } from 'express';
import type { Role } from '../types';
import { ApiError } from '../utils/ApiError';

const ROLE_HIERARCHY: Record<Role, number> = {
  ADMIN: 3,
  MANAGER: 2,
  MEMBER: 1,
};

export function authorize(...allowedRoles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(ApiError.unauthorized());
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(
        ApiError.forbidden(
          `Requires one of: [${allowedRoles.join(', ')}]. Your role: ${req.user.role}`,
        ),
      );
    }

    next();
  };
}

export function authorizeMinRole(minRole: Role) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(ApiError.unauthorized());
    }

    if (ROLE_HIERARCHY[req.user.role] < ROLE_HIERARCHY[minRole]) {
      return next(
        ApiError.forbidden(`Requires at least ${minRole} role. Your role: ${req.user.role}`),
      );
    }

    next();
  };
}
