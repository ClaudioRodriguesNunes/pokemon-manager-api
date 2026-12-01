import { NextFunction, Request, Response } from 'express';
import { UnauthenticatedError } from '../../../domain/errors/unauthenticated-error.js';
import { ITokenProvider } from '../../../domain/providers/token-provider.js';

export function ensureAuthenticated(tokenProvider: ITokenProvider) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const header = req.header('authorization');
    if (!header) return next(new UnauthenticatedError());
    const [scheme, token, ...rest] = header.split(' ');
    if (scheme !== 'Bearer' || !token || rest.length > 0) {
      return next(new UnauthenticatedError());
    }
    try {
      const payload = tokenProvider.verifyAccessToken(token);
      req.auth = { trainerId: payload.subject, role: payload.role };
      return next();
    } catch {
      return next(new UnauthenticatedError());
    }
  };
}
