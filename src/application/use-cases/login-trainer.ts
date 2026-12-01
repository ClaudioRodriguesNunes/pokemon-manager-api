import {
  AuthenticationResultDTO,
  LoginDTO,
  toAuthenticatedTrainerDTO,
} from '../dtos/auth-dto.js';
import { InvalidCredentialsError } from '../../domain/errors/invalid-credentials-error.js';
import { IHashProvider } from '../../domain/providers/hash-provider.js';
import { ITokenProvider } from '../../domain/providers/token-provider.js';
import { IRefreshTokenRepository } from '../../domain/repositories/refresh-token-repository.js';
import { IAuthenticatedTrainerRepository } from '../../domain/repositories/trainer-repository.js';

export class LoginTrainerUseCase {
  constructor(
    private readonly trainerRepository: IAuthenticatedTrainerRepository,
    private readonly hashProvider: IHashProvider,
    private readonly tokenProvider: ITokenProvider,
    private readonly refreshTokenRepository: IRefreshTokenRepository,
    private readonly refreshTokenExpiresInDays: number,
  ) {}

  async execute(input: LoginDTO): Promise<AuthenticationResultDTO> {
    const trainer = await this.trainerRepository.findByEmail(
      input.email.trim().toLowerCase(),
    );
    if (!trainer?.passwordHash) throw new InvalidCredentialsError();

    const passwordMatches = await this.hashProvider.compare(
      input.password,
      trainer.passwordHash,
    );
    if (!passwordMatches) throw new InvalidCredentialsError();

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
