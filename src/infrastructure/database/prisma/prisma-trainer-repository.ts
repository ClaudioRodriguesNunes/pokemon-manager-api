import {
  CreateTrainerProps,
  Trainer,
  TrainerRole,
} from '../../../domain/entities/trainer.js';
import { IAuthenticatedTrainerRepository } from '../../../domain/repositories/trainer-repository.js';
import { normalizeName } from '../../../domain/normalization/name-normalizer.js';
import { prisma } from './prisma-client.js';

export class PrismaTrainerRepository implements IAuthenticatedTrainerRepository {
  async findAll(): Promise<Trainer[]> {
    const records = await prisma.trainer.findMany({
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
    return records.map((record) => new Trainer(record));
  }

  async findById(id: string): Promise<Trainer | null> {
    const record = await prisma.trainer.findUnique({ where: { id } });
    return record ? new Trainer(record) : null;
  }

  async findByName(name: string): Promise<Trainer[]> {
    const records = await prisma.trainer.findMany({
      where: { name: { contains: name, mode: 'insensitive' } },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
    return records.map((record) => new Trainer(record));
  }

  async findByEmail(email: string): Promise<Trainer | null> {
    const record = await prisma.trainer.findUnique({ where: { email } });
    return record ? new Trainer(record) : null;
  }

  async create(input: CreateTrainerProps): Promise<Trainer> {
    const record = await prisma.trainer.create({
      data: {
        ...input,
        name: input.name.trim(),
        nameNormalized: normalizeName(input.name),
      },
    });
    return new Trainer(record);
  }

  async createAuthenticated(input: CreateTrainerProps): Promise<Trainer> {
    return this.create(input);
  }

  async updateRole(id: string, role: TrainerRole): Promise<Trainer> {
    const record = await prisma.trainer.update({
      where: { id },
      data: { role },
    });
    return new Trainer(record);
  }
}
