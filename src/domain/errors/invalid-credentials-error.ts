import { AppError } from './app-error.js';

export class InvalidCredentialsError extends AppError {
  constructor() {
    super('E-mail ou senha inválidos.', 401);
    this.name = 'InvalidCredentialsError';
  }
}
