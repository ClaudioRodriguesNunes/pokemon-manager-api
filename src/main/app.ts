import express, { Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { PokedexController } from '../infrastructure/http/controllers/pokedex-controller.js';
import { PokemonController } from '../infrastructure/http/controllers/pokemon-controller.js';
import { TrainerController } from '../infrastructure/http/controllers/trainer-controller.js';
import { AuthController } from '../infrastructure/http/controllers/auth-controller.js';
import { AuthenticatedTeamController } from '../infrastructure/http/controllers/authenticated-team-controller.js';
import { RoleController } from '../infrastructure/http/controllers/role-controller.js';
import { errorHandler } from '../infrastructure/http/errors/error-handler.js';
import { createPokedexRoutes } from '../infrastructure/http/routes/pokedex-routes.js';
import { createPokemonRoutes } from '../infrastructure/http/routes/pokemon-routes.js';
import { createTrainerRoutes } from '../infrastructure/http/routes/trainer-routes.js';
import { createAuthRoutes } from '../infrastructure/http/routes/auth-routes.js';
import { createAuthenticatedTeamRoutes } from '../infrastructure/http/routes/authenticated-team-routes.js';
import { createRoleRoutes } from '../infrastructure/http/routes/role-routes.js';
import { createCorsOptions } from '../infrastructure/http/config/cors-options.js';
import {
  createApiRateLimiter,
  createAuthRateLimiter,
} from '../infrastructure/http/middlewares/rate-limiters.js';
import { ITokenProvider } from '../domain/providers/token-provider.js';
import { ITrainerRepository } from '../domain/repositories/trainer-repository.js';
import { setupSwagger } from './config/swagger.js';
import { makePokemonController } from './factories/make-pokemon-controller.js';
import { makeTrainerPokedexControllers } from './factories/make-trainer-pokedex-controllers.js';
import { makeAuthController } from './factories/make-auth-controller.js';
import { makeAuthenticatedTeamController } from './factories/make-authenticated-team-controller.js';
import { makeRoleController } from './factories/make-role-controller.js';
import { makeSecurityDependencies } from './factories/make-security.js';

export interface ApplicationDependencies {
  pokedexController: PokedexController;
  pokemonController: PokemonController;
  trainerController: TrainerController;
  authController?: AuthController;
  authenticatedTeamController?: AuthenticatedTeamController;
  roleController?: RoleController;
  tokenProvider?: ITokenProvider;
  trainerRepository?: ITrainerRepository;
}

export interface ApplicationOptions {
  dependencies?: ApplicationDependencies;
  enableRequestLog?: boolean;
  enableSwagger?: boolean;
  enableHardening?: boolean;
}

export function createApp(options: ApplicationOptions = {}): Express {
  const app = express();

  const security =
    options.dependencies?.tokenProvider &&
    options.dependencies.trainerRepository
      ? undefined
      : makeSecurityDependencies();
  const environment = security?.environment;
  if (options.enableHardening !== false && environment) {
    app.use(helmet());
    app.use(cors(createCorsOptions(environment.FRONTEND_URL)));
    app.use('/api', createApiRateLimiter());
  }
  app.use(express.json({ limit: '10kb' }));
  app.use(express.urlencoded({ extended: false, limit: '10kb' }));

  app.get('/health', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  if (options.enableRequestLog !== false) {
    app.use((req, res, next) => {
      res.on('finish', () =>
        console.log(`${req.method} ${req.originalUrl} -> ${res.statusCode}`),
      );
      next();
    });
  }

  if (options.enableSwagger !== false) setupSwagger(app);

  const dependencies = options.dependencies ?? {
    ...makeTrainerPokedexControllers(),
    pokemonController: makePokemonController(),
    authController: makeAuthController(),
    authenticatedTeamController: makeAuthenticatedTeamController(),
    roleController: makeRoleController(),
    tokenProvider: security!.tokenProvider,
    trainerRepository: security!.trainerRepository,
  };
  const tokenProvider = dependencies.tokenProvider;
  const trainerRepository = dependencies.trainerRepository;
  app.use(
    '/api/v1/pokemons',
    createPokemonRoutes(dependencies.pokemonController),
  );
  app.use(
    '/api/v1/pokedex',
    createPokedexRoutes(dependencies.pokedexController),
  );
  app.use(
    '/api/v1/trainers',
    createTrainerRoutes(dependencies.trainerController, {
      tokenProvider,
      trainerRepository,
    }),
  );
  if (tokenProvider && dependencies.authController && environment) {
    app.use('/api/v1/auth', createAuthRateLimiter());
  }
  if (dependencies.authController) {
    app.use('/api/v1/auth', createAuthRoutes(dependencies.authController));
  }
  if (tokenProvider && dependencies.authenticatedTeamController) {
    app.use(
      '/api/v1/me',
      createAuthenticatedTeamRoutes(
        dependencies.authenticatedTeamController,
        tokenProvider,
      ),
    );
  }
  if (tokenProvider && dependencies.roleController) {
    app.use(
      '/api/v1/trainers',
      createRoleRoutes(dependencies.roleController, tokenProvider),
    );
  }
  app.use(errorHandler);
  return app;
}
