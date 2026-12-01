import { AppError } from './app-error.js';

export class ForbiddenError extends AppError {
  constructor(message = 'Acesso não autorizado para este recurso.') {
    super(message, 403);
    this.name = 'ForbiddenError';
  }
}
