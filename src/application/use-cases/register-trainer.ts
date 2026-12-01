import {
  AuthenticationResultDTO,
  RegisterTrainerDTO,
  toAuthenticatedTrainerDTO,
} from '../dtos/auth-dto.js';
import { Trainer } from '../../domain/entities/trainer.js';
import { DuplicateTrainerNameError } from '../../domain/errors/duplicate-trainer-name-error.js';
import { AppError } from '../../domain/errors/app-error.js';
import { IHashProvider } from '../../domain/providers/hash-provider.js';
import { ITokenProvider } from '../../domain/providers/token-provider.js';
import { IRefreshTokenRepository } from '../../domain/repositories/refresh-token-repository.js';
import { IAuthenticatedTrainerRepository } from '../../domain/repositories/trainer-repository.js';
import { normalizeName } from '../../domain/normalization/name-normalizer.js';

export class RegisterTrainerUseCase {
  constructor(
    private readonly trainerRepository: IAuthenticatedTrainerRepository,
    private readonly hashProvider: IHashProvider,
    private readonly tokenProvider: ITokenProvider,
    private readonly refreshTokenRepository: IRefreshTokenRepository,
    private readonly refreshTokenExpiresInDays: number,
  ) {}

  async execute(input: RegisterTrainerDTO): Promise<AuthenticationResultDTO> {
    const normalized = {
      ...input,
      name: input.name.trim(),
      city: input.city.trim(),
      email: input.email.trim().toLowerCase(),
    };
    new Trainer({ id: '', ...normalized, role: 'USER' });

    const existingEmail = await this.trainerRepository.findByEmail(
      normalized.email,
    );
    if (existingEmail) {
      throw new AppError('E-mail de Treinador já cadastrado.', 409);
    }

    const existingNames = await this.trainerRepository.findByName(
      normalizeName(normalized.name),
    );
    if (
      existingNames.some(
        (trainer) =>
          normalizeName(trainer.name) === normalizeName(normalized.name),
      )
    ) {
      throw new DuplicateTrainerNameError();
    }

    const passwordHash = await this.hashProvider.hash(input.password);
    const trainer = await this.trainerRepository.createAuthenticated({
      name: normalized.name,
      age: normalized.age,
      city: normalized.city,
      email: normalized.email,
      passwordHash,
      role: 'USER',
    });
    return this.createSession(trainer);
  }

  private async createSession(
    trainer: Trainer,
  ): Promise<AuthenticationResultDTO> {
    const refreshToken = this.tokenProvider.createRefreshToken();
    const expiresAt = new Date();
    expiresAt.setUTCDate(
      expiresAt.getUTCDate() + this.refreshTokenExpiresInDays,
    );
    await this.refreshTokenRepository.create({
      trainerId: trainer.id,
      tokenHash: this.tokenProvider.hashRefreshToken(refreshToken),
      expiresAt,
    });
    return {
      trainer: toAuthenticatedTrainerDTO(trainer),
      accessToken: this.tokenProvider.issueAccessToken({
        subject: trainer.id,
        role: trainer.role,
      }),
      refreshToken,
    };
  }
}
