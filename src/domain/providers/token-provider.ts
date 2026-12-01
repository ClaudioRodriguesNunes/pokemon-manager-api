import { TrainerRole } from '../entities/trainer.js';

export interface AccessTokenPayload {
  subject: string;
  role: TrainerRole;
}

export interface AuthenticatedTokenPayload extends AccessTokenPayload {
  issuedAt: number;
  expiresAt: number;
}

export interface ITokenProvider {
  issueAccessToken(payload: AccessTokenPayload): string;
  verifyAccessToken(token: string): AuthenticatedTokenPayload;
  createRefreshToken(): string;
  hashRefreshToken(token: string): string;
}
