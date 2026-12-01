import { Router } from 'express';
import { AuthenticatedTeamController } from '../controllers/authenticated-team-controller.js';
import { ensureAuthenticated } from '../middlewares/ensure-authenticated.js';
import { ITokenProvider } from '../../../domain/providers/token-provider.js';
import { validateRequest } from '../validation/validate-request.js';
import {
  capturePokemonSchema,
  captureIdParamsSchema,
} from '../validation/trainer-pokedex-schemas.js';

export function createAuthenticatedTeamRoutes(
  controller: AuthenticatedTeamController,
  tokenProvider: ITokenProvider,
): Router {
  const routes = Router();
  const authenticated = ensureAuthenticated(tokenProvider);
  routes.post(
    '/team/catch',
    authenticated,
    validateRequest(capturePokemonSchema, 'body'),
    (req, res) => {
      /* #swagger.path = '/api/v1/me/team/catch'
         #swagger.tags = ['Minha Equipe']
         #swagger.security = [{ bearerAuth: [] }]
         #swagger.responses[201] = { description: 'Captura criada para o treinador autenticado' }
         #swagger.responses[401] = { description: 'Token ausente ou inválido' }
         #swagger.responses[409] = { description: 'Duplicidade ou limite de seis capturas' }
         #swagger.responses[429] = { description: 'Muitas requisições' }
      */
      return controller.capture(req, res);
    },
  );
  routes.delete(
    '/team/:captureId',
    authenticated,
    validateRequest(captureIdParamsSchema, 'params'),
    (req, res) => {
      /* #swagger.path = '/api/v1/me/team/{captureId}'
         #swagger.tags = ['Minha Equipe']
         #swagger.security = [{ bearerAuth: [] }]
         #swagger.responses[200] = { description: 'Captura liberada pelo proprietário' }
         #swagger.responses[401] = { description: 'Token ausente ou inválido' }
         #swagger.responses[404] = { description: 'Captura inexistente ou não pertencente ao treinador' }
         #swagger.responses[429] = { description: 'Muitas requisições' }
      */
      return controller.release(req, res);
    },
  );
  return routes;
}
