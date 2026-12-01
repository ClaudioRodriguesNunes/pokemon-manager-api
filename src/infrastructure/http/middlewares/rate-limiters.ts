import { rateLimit } from 'express-rate-limit';

export function createApiRateLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 100,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { status: 'error', message: 'Muitas requisições.', details: [] },
  });
}

export function createAuthRateLimiter() {
  return rateLimit({
    windowMs: 5 * 60 * 1000,
    limit: 5,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { status: 'error', message: 'Muitas tentativas.', details: [] },
  });
}
