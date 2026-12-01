import { TrainerRole } from '../../domain/entities/trainer.js';

declare global {
  namespace Express {
    interface Request {
      auth?: {
        trainerId: string;
        role: TrainerRole;
      };
    }
  }
}

export {};
