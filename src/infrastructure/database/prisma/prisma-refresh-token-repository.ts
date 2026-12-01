import {
  CreateRefreshTokenInput,
  IRefreshTokenRepository,
} from '../../../domain/repositories/refresh-token-repository.js';
import { prisma } from './prisma-client.js';

export class PrismaRefreshTokenRepository implements IRefreshTokenRepository {
  async create(input: CreateRefreshTokenInput): Promise<void> {
    await prisma.refreshToken.create({ data: input });
  }
}
