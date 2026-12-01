import { Trainer, TrainerRole } from '../../domain/entities/trainer.js';

export interface RegisterTrainerDTO {
  name: string;
  age: number;
  city: string;
  email: string;
  password: string;
}

export interface LoginDTO {
  email: string;
  password: string;
}

export interface AuthenticatedTrainerDTO {
  id: string;
  name: string;
  age: number;
  city: string;
  email: string;
  role: TrainerRole;
}

export interface AuthenticationResultDTO {
  trainer: AuthenticatedTrainerDTO;
  accessToken: string;
  refreshToken: string;
}

export function toAuthenticatedTrainerDTO(
  trainer: Trainer,
): AuthenticatedTrainerDTO {
  return {
    ...trainer.toJSON(),
    role: trainer.role,
  };
}
