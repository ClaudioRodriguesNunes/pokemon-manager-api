import express, { Express } from 'express';
import { PokedexController } from '../infrastructure/http/controllers/pokedex-controller.js';
import { PokemonController } from '../infrastructure/http/controllers/pokemon-controller.js';
import { TrainerController } from '../infrastructure/http/controllers/trainer-controller.js';
import { errorHandler } from '../infrastructure/http/errors/error-handler.js';
import { createPokedexRoutes } from '../infrastructure/http/routes/pokedex-routes.js';
import { createPokemonRoutes } from '../infrastructure/http/routes/pokemon-routes.js';
import { createTrainerRoutes } from '../infrastructure/http/routes/trainer-routes.js';
import { setupSwagger } from './config/swagger.js';
import { makePokemonController } from './factories/make-pokemon-controller.js';
import { makeTrainerPokedexControllers } from './factories/make-trainer-pokedex-controllers.js';

export interface ApplicationDependencies {
  pokedexController: PokedexController;
  pokemonController: PokemonController;
  trainerController: TrainerController;
}

export interface ApplicationOptions {
  dependencies?: ApplicationDependencies;
  enableRequestLog?: boolean;
  enableSwagger?: boolean;
}

export function createApp(options: ApplicationOptions = {}): Express {
  const app = express();
  app.use(express.json());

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
  };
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
    createTrainerRoutes(dependencies.trainerController),
  );
  app.use(errorHandler);
  return app;
}
