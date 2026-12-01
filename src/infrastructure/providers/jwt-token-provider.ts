import { createHash, randomBytes } from 'node:crypto';
import { JwtPayload, sign, verify } from 'jsonwebtoken';
import {
  AccessTokenPayload,
  AuthenticatedTokenPayload,
  ITokenProvider,
} from '../../domain/providers/token-provider.js';
import { TRAINER_ROLES, TrainerRole } from '../../domain/entities/trainer.js';

export class JwtTokenProvider implements ITokenProvider {
  constructor(
    private readonly secret: string,
    private readonly expiresIn: string,
  ) {}

  issueAccessToken(payload: AccessTokenPayload): string {
    return sign({ role: payload.role }, this.secret, {
      algorithm: 'HS256',
      subject: payload.subject,
      expiresIn: this.expiresIn as never,
    });
  }

  verifyAccessToken(token: string): AuthenticatedTokenPayload {
    const decoded = verify(token, this.secret, {
      algorithms: ['HS256'],
    }) as JwtPayload;
    if (
      typeof decoded.sub !== 'string' ||
      typeof decoded.role !== 'string' ||
      !TRAINER_ROLES.includes(decoded.role as TrainerRole) ||
      typeof decoded.iat !== 'number' ||
      typeof decoded.exp !== 'number'
    ) {
      throw new Error('Invalid token claims.');
    }
    return {
      subject: decoded.sub,
      role: decoded.role as TrainerRole,
      issuedAt: decoded.iat,
      expiresAt: decoded.exp,
    };
  }

  createRefreshToken(): string {
    return randomBytes(48).toString('base64url');
  }

  hashRefreshToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }
}
