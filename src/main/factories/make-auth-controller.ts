import { LoginTrainerUseCase } from '../../application/use-cases/login-trainer.js';
import { RegisterTrainerUseCase } from '../../application/use-cases/register-trainer.js';
import { PrismaRefreshTokenRepository } from '../../infrastructure/database/prisma/prisma-refresh-token-repository.js';
import { PrismaTrainerRepository } from '../../infrastructure/database/prisma/prisma-trainer-repository.js';
import { AuthController } from '../../infrastructure/http/controllers/auth-controller.js';
import { BcryptHashProvider } from '../../infrastructure/providers/bcrypt-hash-provider.js';
import { JwtTokenProvider } from '../../infrastructure/providers/jwt-token-provider.js';
import { parseEnvironment } from '../../infrastructure/config/env.js';

export function makeAuthController(): AuthController {
  const environment = parseEnvironment(process.env);
  const trainerRepository = new PrismaTrainerRepository();
  const refreshTokenRepository = new PrismaRefreshTokenRepository();
  const tokenProvider = new JwtTokenProvider(
    environment.JWT_SECRET,
    environment.JWT_EXPIRES_IN,
  );
  const hashProvider = new BcryptHashProvider();
  return new AuthController(
    new RegisterTrainerUseCase(
      trainerRepository,
      hashProvider,
      tokenProvider,
      refreshTokenRepository,
      environment.REFRESH_TOKEN_EXPIRES_DAYS,
    ),
    new LoginTrainerUseCase(
      trainerRepository,
      hashProvider,
      tokenProvider,
      refreshTokenRepository,
      environment.REFRESH_TOKEN_EXPIRES_DAYS,
    ),
  );
}
