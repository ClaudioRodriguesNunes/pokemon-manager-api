import {
  CreateTrainerProps,
  Trainer,
  TrainerRole,
} from '../entities/trainer.js';

export interface ITrainerRepository {
  findAll(): Promise<Trainer[]>;
  findById(id: string): Promise<Trainer | null>;
  findByName(name: string): Promise<Trainer[]>;
  create(input: CreateTrainerProps): Promise<Trainer>;
}

export interface IAuthenticatedTrainerRepository extends ITrainerRepository {
  findByEmail(email: string): Promise<Trainer | null>;
  createAuthenticated(input: CreateTrainerProps): Promise<Trainer>;
  updateRole(id: string, role: TrainerRole): Promise<Trainer>;
}
