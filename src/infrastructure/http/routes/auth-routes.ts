import { Router } from 'express';
import { AuthController } from '../controllers/auth-controller.js';
import { validateRequest } from '../validation/validate-request.js';
import { loginSchema, registerSchema } from '../validation/auth-schemas.js';

export function createAuthRoutes(controller: AuthController): Router {
  const routes = Router();
  routes.post(
    '/register',
    validateRequest(registerSchema, 'body'),
    (req, res) => {
      /* #swagger.path = '/api/v1/auth/register'
         #swagger.tags = ['Autenticação']
         #swagger.summary = 'Cadastrar identidade autenticável'
         #swagger.responses[201] = { description: 'Treinador e tokens emitidos' }
         #swagger.responses[400] = { description: 'Dados inválidos' }
         #swagger.responses[409] = { description: 'E-mail ou nome já cadastrado' }
         #swagger.responses[429] = { description: 'Muitas tentativas' }
      */
      return controller.register(req, res);
    },
  );
  routes.post('/login', validateRequest(loginSchema, 'body'), (req, res) => {
    /* #swagger.path = '/api/v1/auth/login'
       #swagger.tags = ['Autenticação']
       #swagger.summary = 'Autenticar e emitir tokens'
       #swagger.responses[200] = { description: 'Tokens emitidos' }
       #swagger.responses[401] = { description: 'Credenciais inválidas' }
       #swagger.responses[429] = { description: 'Muitas tentativas' }
    */
    return controller.login(req, res);
  });
  return routes;
}
