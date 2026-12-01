import { NextFunction, Request, Response } from 'express';
import { resolveTrainer } from '../../../application/use-cases/resolve-trainer.js';
import { ForbiddenError } from '../../../domain/errors/forbidden-error.js';
import { UnauthenticatedError } from '../../../domain/errors/unauthenticated-error.js';
import { ITrainerRepository } from '../../../domain/repositories/trainer-repository.js';

export function ensureTrainerIdOwnership(repository: ITrainerRepository) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      if (!req.auth) throw new UnauthenticatedError();
      const trainerId = req.params.trainerId;
      if (typeof trainerId !== 'string') throw new ForbiddenError();
      const trainer = await resolveTrainer(repository, {
        trainerId,
      });
      if (trainer.id !== req.auth.trainerId) throw new ForbiddenError();
      next();
    } catch (error) {
      next(error);
    }
  };
}

export function ensureTrainerNameOwnership(repository: ITrainerRepository) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      if (!req.auth) throw new UnauthenticatedError();
      const trainerName = req.params.trainerName;
      if (typeof trainerName !== 'string') throw new ForbiddenError();
      const trainer = await resolveTrainer(repository, {
        trainerName,
      });
      if (trainer.id !== req.auth.trainerId) throw new ForbiddenError();
      next();
    } catch (error) {
      next(error);
    }
  };
}
