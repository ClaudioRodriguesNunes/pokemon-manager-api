import { parseEnvironment } from '../../infrastructure/config/env.js';
import { PrismaTrainerRepository } from '../../infrastructure/database/prisma/prisma-trainer-repository.js';
import { JwtTokenProvider } from '../../infrastructure/providers/jwt-token-provider.js';

export function makeSecurityDependencies() {
  const environment = parseEnvironment(process.env);
  return {
    environment,
    tokenProvider: new JwtTokenProvider(
      environment.JWT_SECRET,
      environment.JWT_EXPIRES_IN,
    ),
    trainerRepository: new PrismaTrainerRepository(),
  };
}
