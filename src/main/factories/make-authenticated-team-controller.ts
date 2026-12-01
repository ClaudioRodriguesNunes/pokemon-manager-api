import { CapturePokemonUseCase } from '../../application/use-cases/capture-pokemon.js';
import { ReleasePokemonCaptureUseCase } from '../../application/use-cases/release-pokemon-capture.js';
import { PrismaPokemonCaptureRepository } from '../../infrastructure/database/prisma/prisma-pokemon-capture-repository.js';
import { PrismaTrainerRepository } from '../../infrastructure/database/prisma/prisma-trainer-repository.js';
import { AuthenticatedTeamController } from '../../infrastructure/http/controllers/authenticated-team-controller.js';
import { PokeApiProvider } from '../../infrastructure/providers/poke-api-provider.js';

export function makeAuthenticatedTeamController(): AuthenticatedTeamController {
  const trainers = new PrismaTrainerRepository();
  const captures = new PrismaPokemonCaptureRepository();
  return new AuthenticatedTeamController(
    new CapturePokemonUseCase(trainers, captures, new PokeApiProvider()),
    new ReleasePokemonCaptureUseCase(captures, trainers),
  );
}
