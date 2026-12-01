import { Router } from 'express';
import { ITokenProvider } from '../../../domain/providers/token-provider.js';
import { RoleController } from '../controllers/role-controller.js';
import { ensureAuthenticated } from '../middlewares/ensure-authenticated.js';
import { validateRequest } from '../validation/validate-request.js';
import {
  roleUpdateSchema,
  trainerIdParamsSchema,
} from '../validation/trainer-pokedex-schemas.js';

export function createRoleRoutes(
  controller: RoleController,
  tokenProvider: ITokenProvider,
): Router {
  const routes = Router();
  routes.patch(
    '/:trainerId/role',
    ensureAuthenticated(tokenProvider),
    validateRequest(trainerIdParamsSchema, 'params'),
    validateRequest(roleUpdateSchema, 'body'),
    (req, res) => {
      /* #swagger.path = '/api/v1/trainers/{trainerId}/role'
         #swagger.tags = ['Treinadores']
         #swagger.summary = 'Alterar papel de treinador'
         #swagger.security = [{ bearerAuth: [] }]
         #swagger.responses[200] = { description: 'Papel atualizado conforme política RBAC' }
         #swagger.responses[401] = { description: 'Token ausente ou inválido' }
         #swagger.responses[403] = { description: 'Papel sem permissão ou autoalteração' }
         #swagger.responses[404] = { description: 'Treinador inexistente' }
         #swagger.responses[429] = { description: 'Muitas requisições' }
      */
      return controller.update(req, res);
    },
  );
  return routes;
}
