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
         #swagger.description = 'Cria um treinador autenticável sempre com o papel USER e emite access e refresh tokens. Não envie role: qualquer valor recebido é ignorado.'
         #swagger.requestBody = { required: true, content: { 'application/json': { schema: { type: 'object', required: ['name', 'age', 'city', 'email', 'password'], additionalProperties: false, properties: { name: { type: 'string', minLength: 1, example: 'Treinador Exemplo' }, age: { type: 'integer', minimum: 1, example: 22 }, city: { type: 'string', minLength: 1, example: 'Pallet' }, email: { type: 'string', format: 'email', example: 'treinador@example.test' }, password: { type: 'string', minLength: 8, maxLength: 128, format: 'password', example: 'senha-ficticia-com-8-caracteres' } } } } } }
         #swagger.responses[201] = { description: 'Treinador USER e tokens emitidos', content: { 'application/json': { schema: { $ref: '#/components/schemas/AuthenticationSuccessResponse' } } } }
         #swagger.responses[400] = { description: 'Dados inválidos', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } }
         #swagger.responses[409] = { description: 'E-mail ou nome já cadastrado', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } }
         #swagger.responses[429] = { description: 'Muitas tentativas', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } }
      */
      return controller.register(req, res);
    },
  );
  routes.post('/login', validateRequest(loginSchema, 'body'), (req, res) => {
    /* #swagger.path = '/api/v1/auth/login'
       #swagger.tags = ['Autenticação']
       #swagger.summary = 'Autenticar e emitir tokens'
       #swagger.description = 'Autentica um treinador com e-mail e senha e emite um novo access token e refresh token.'
       #swagger.requestBody = { required: true, content: { 'application/json': { schema: { type: 'object', required: ['email', 'password'], additionalProperties: false, properties: { email: { type: 'string', format: 'email', example: 'treinador@example.test' }, password: { type: 'string', minLength: 8, maxLength: 128, format: 'password', example: 'senha-ficticia-com-8-caracteres' } } } } } }
       #swagger.responses[200] = { description: 'Tokens emitidos', content: { 'application/json': { schema: { $ref: '#/components/schemas/AuthenticationSuccessResponse' } } } }
       #swagger.responses[400] = { description: 'Dados inválidos', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } }
       #swagger.responses[401] = { description: 'Credenciais inválidas', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } }
       #swagger.responses[429] = { description: 'Muitas tentativas', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } }
    */
    return controller.login(req, res);
  });
  return routes;
}
