import { AppError } from './app-error.js';

export class UnauthenticatedError extends AppError {
  constructor(message = 'Autenticação obrigatória ou token inválido.') {
    super(message, 401);
    this.name = 'UnauthenticatedError';
  }
}
