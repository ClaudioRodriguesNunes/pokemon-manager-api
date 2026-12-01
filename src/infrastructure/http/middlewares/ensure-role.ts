import { NextFunction, Request, Response } from 'express';
import { TrainerRole } from '../../../domain/entities/trainer.js';
import { ForbiddenError } from '../../../domain/errors/forbidden-error.js';
import { UnauthenticatedError } from '../../../domain/errors/unauthenticated-error.js';

export function ensureRole(roles: readonly TrainerRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) return next(new UnauthenticatedError());
    if (!roles.includes(req.auth.role)) return next(new ForbiddenError());
    return next();
  };
}
