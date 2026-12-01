import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import express from 'express';
import { verify } from 'jsonwebtoken';
import { LoginTrainerUseCase } from '../src/application/use-cases/login-trainer.js';
import { RegisterTrainerUseCase } from '../src/application/use-cases/register-trainer.js';
import { Trainer, CreateTrainerProps } from '../src/domain/entities/trainer.js';
import { IHashProvider } from '../src/domain/providers/hash-provider.js';
import { ITokenProvider } from '../src/domain/providers/token-provider.js';
import { IRefreshTokenRepository } from '../src/domain/repositories/refresh-token-repository.js';
import { IAuthenticatedTrainerRepository } from '../src/domain/repositories/trainer-repository.js';
import { InvalidCredentialsError } from '../src/domain/errors/invalid-credentials-error.js';
import { BcryptHashProvider } from '../src/infrastructure/providers/bcrypt-hash-provider.js';
import { JwtTokenProvider } from '../src/infrastructure/providers/jwt-token-provider.js';
import { AuthController } from '../src/infrastructure/http/controllers/auth-controller.js';
import { createAuthRoutes } from '../src/infrastructure/http/routes/auth-routes.js';
import { errorHandler } from '../src/infrastructure/http/errors/error-handler.js';
import { parseEnvironment } from '../src/infrastructure/config/env.js';

class TrainerRepositoryFake implements IAuthenticatedTrainerRepository {
  trainers: Trainer[] = [];

  async findAll(): Promise<Trainer[]> {
    return this.trainers;
  }
  async findById(id: string): Promise<Trainer | null> {
    return this.trainers.find((trainer) => trainer.id === id) ?? null;
  }
  async findByName(name: string): Promise<Trainer[]> {
    return this.trainers.filter((trainer) =>
      trainer.name.toLowerCase().includes(name.trim().toLowerCase()),
    );
  }
  async findByEmail(email: string): Promise<Trainer | null> {
    return this.trainers.find((trainer) => trainer.email === email) ?? null;
  }
  async create(input: CreateTrainerProps): Promise<Trainer> {
    return this.createAuthenticated(input);
  }
  async createAuthenticated(input: CreateTrainerProps): Promise<Trainer> {
    const trainer = new Trainer({ id: randomUUID(), ...input });
    this.trainers.push(trainer);
    return trainer;
  }
}

class RefreshTokenRepositoryFake implements IRefreshTokenRepository {
  records: Array<{ trainerId: string; tokenHash: string; expiresAt: Date }> =
    [];
  async create(input: {
    trainerId: string;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<void> {
    this.records.push(input);
  }
}

const secret = 'test-secret-with-at-least-thirty-two-characters';
const trainers = new TrainerRepositoryFake();
const refreshTokens = new RefreshTokenRepositoryFake();
const hashProvider = new BcryptHashProvider();
const tokenProvider = new JwtTokenProvider(secret, '15m');
const registerUseCase = new RegisterTrainerUseCase(
  trainers,
  hashProvider,
  tokenProvider,
  refreshTokens,
  30,
);
const loginUseCase = new LoginTrainerUseCase(
  trainers,
  hashProvider,
  tokenProvider,
  refreshTokens,
  30,
);

test('registers only USER, hashes password, issues minimum JWT claims and persists only refresh hash', async () => {
  const result = await registerUseCase.execute({
    name: 'Auth Misty',
    age: 16,
    city: 'Cerulean',
    email: 'AUTH-MISTY@example.test',
    password: 'safe-password-123',
  });
  const persisted = trainers.trainers.at(-1)!;
  assert.equal(result.trainer.role, 'USER');
  assert.equal(persisted.role, 'USER');
  assert.notEqual(persisted.passwordHash, 'safe-password-123');
  assert.ok(
    await hashProvider.compare('safe-password-123', persisted.passwordHash!),
  );
  assert.equal('passwordHash' in result.trainer, false);
  assert.equal('passwordHash' in result, false);
  const payload = verify(result.accessToken, secret) as {
    sub: string;
    role: string;
    iat: number;
    exp: number;
  };
  assert.equal(payload.sub, persisted.id);
  assert.equal(payload.role, 'USER');
  assert.ok(payload.exp > payload.iat);
  const stored = refreshTokens.records.at(-1)!;
  assert.equal(stored.trainerId, persisted.id);
  assert.equal(
    stored.tokenHash,
    tokenProvider.hashRefreshToken(result.refreshToken),
  );
  assert.notEqual(stored.tokenHash, result.refreshToken);
  assert.ok(stored.expiresAt > new Date());
});

test('rejects duplicate e-mail and incorrect or historical credentials', async () => {
  await assert.rejects(
    () =>
      registerUseCase.execute({
        name: 'Other Misty',
        age: 17,
        city: 'Cerulean',
        email: 'auth-misty@example.test',
        password: 'safe-password-123',
      }),
    (error: { statusCode: number }) => error.statusCode === 409,
  );
  await assert.rejects(
    () =>
      loginUseCase.execute({
        email: 'auth-misty@example.test',
        password: 'incorrect-password',
      }),
    InvalidCredentialsError,
  );
  await trainers.create({
    name: 'Historical Trainer',
    age: 20,
    city: 'Pallet',
    email: 'historical@example.test',
  });
  await assert.rejects(
    () =>
      loginUseCase.execute({
        email: 'historical@example.test',
        password: 'any-password',
      }),
    InvalidCredentialsError,
  );
});

const app = express();
app.use(express.json());
app.use(
  '/api/v1/auth',
  createAuthRoutes(new AuthController(registerUseCase, loginUseCase)),
);
app.use(errorHandler);
let server: ReturnType<typeof app.listen>;
let baseUrl: string;

before(async () => {
  server = app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(async () => {
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
});

test('HTTP register ignores privileged role and validates password', async () => {
  const response = await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      name: 'HTTP Brock',
      age: 18,
      city: 'Pewter',
      email: 'http-brock@example.test',
      password: 'safe-password-123',
      role: 'ADMIN',
    }),
  });
  const body = await response.json();
  assert.equal(response.status, 201);
  assert.equal(body.data.trainer.role, 'USER');
  assert.equal('passwordHash' in body.data.trainer, false);

  const invalid = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'http-brock@example.test' }),
  });
  assert.equal(invalid.status, 400);
});

test('HTTP login returns a fresh token pair without sensitive fields', async () => {
  const response = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      email: 'http-brock@example.test',
      password: 'safe-password-123',
    }),
  });
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(typeof body.data.accessToken, 'string');
  assert.equal(typeof body.data.refreshToken, 'string');
  assert.equal('passwordHash' in body.data.trainer, false);
});

test('rejects an insecure JWT environment before server startup', () => {
  assert.throws(() =>
    parseEnvironment({
      NODE_ENV: 'test',
      JWT_SECRET: 'short',
    }),
  );
  assert.equal(
    parseEnvironment({
      NODE_ENV: 'test',
      JWT_SECRET: secret,
    }).JWT_EXPIRES_IN,
    '15m',
  );
});
