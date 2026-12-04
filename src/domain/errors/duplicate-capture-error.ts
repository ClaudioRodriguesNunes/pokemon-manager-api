import { AppError } from './app-error.js';

export class DuplicateCaptureError extends AppError {
  constructor() {
    super('Treinador já possui uma captura ativa deste Pokémon.', 409);
    this.name = 'DuplicateCaptureError';
  }
}
