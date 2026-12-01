import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { sign } from 'jsonwebtoken';
import { UpdateTrainerRoleUseCase } from '../src/application/use-cases/update-trainer-role.js';
import {
  CreateTrainerProps,
  Trainer,
  TrainerRole,
} from '../src/domain/entities/trainer.js';
import { IAuthenticatedTrainerRepository } from '../src/domain/repositories/trainer-repository.js';
import { ForbiddenError } from '../src/domain/errors/forbidden-error.js';
import { ensureAuthenticated } from '../src/infrastructure/http/middlewares/ensure-authenticated.js';
import { errorHandler } from '../src/infrastructure/http/errors/error-handler.js';
import { createCorsOptions } from '../src/infrastructure/http/config/cors-options.js';
import { createAuthRateLimiter } from '../src/infrastructure/http/middlewares/rate-limiters.js';
import { JwtTokenProvider } from '../src/infrastructure/providers/jwt-token-provider.js';

const secret = 'stage-two-test-secret-with-at-least-thirty-two-characters';
const provider = new JwtTokenProvider(secret, '15m');

class TrainerRepositoryFake implements IAuthenticatedTrainerRepository {
  trainers: Trainer[];

  constructor(trainers: Trainer[]) {
    this.trainers = trainers;
  }
  async findAll(): Promise<Trainer[]> {
    return this.trainers;
  }
  async findById(id: string): Promise<Trainer | null> {
    return this.trainers.find((trainer) => trainer.id === id) ?? null;
  }
  async findByName(name: string): Promise<Trainer[]> {
    return this.trainers.filter((trainer) => trainer.name.includes(name));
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
  async updateRole(id: string, role: TrainerRole): Promise<Trainer> {
    const trainer = await this.findById(id);
    if (!trainer) throw new Error('Missing trainer');
    const updated = new Trainer({ ...trainer, role });
    this.trainers = this.trainers.map((item) =>
      item.id === id ? updated : item,
    );
    return updated;
  }
}

const trainer = (id: string, role: TrainerRole) =>
  new Trainer({
    id,
    role,
    name: id,
    age: 20,
    city: 'Pallet',
    email: `${id}@example.test`,
  });

test('RBAC uses the current persisted role and blocks escalation and self-change', async () => {
  const repository = new TrainerRepositoryFake([
    trainer('user', 'USER'),
    trainer('leader', 'GYM_LEADER'),
    trainer('admin', 'ADMIN'),
    trainer('target', 'USER'),
  ]);
  const useCase = new UpdateTrainerRoleUseCase(repository);
  await assert.rejects(
    () =>
      useCase.execute({
        actorId: 'user',
        trainerId: 'target',
        role: 'GYM_LEADER',
      }),
    ForbiddenError,
  );
  await assert.rejects(
    () =>
      useCase.execute({
        actorId: 'leader',
        trainerId: 'target',
        role: 'ADMIN',
      }),
    ForbiddenError,
  );
  await assert.rejects(
    () =>
      useCase.execute({
        actorId: 'leader',
        trainerId: 'admin',
        role: 'USER',
      }),
    ForbiddenError,
  );
  await assert.rejects(
    () =>
      useCase.execute({
        actorId: 'admin',
        trainerId: 'admin',
        role: 'USER',
      }),
    ForbiddenError,
  );
  assert.equal(
    (
      await useCase.execute({
        actorId: 'leader',
        trainerId: 'target',
        role: 'GYM_LEADER',
      })
    ).role,
    'GYM_LEADER',
  );
  repository.trainers = repository.trainers.map((item) =>
    item.id === 'admin' ? new Trainer({ ...item, role: 'USER' }) : item,
  );
  await assert.rejects(
    () =>
      useCase.execute({ actorId: 'admin', trainerId: 'target', role: 'USER' }),
    ForbiddenError,
  );
});

const app = express();
app.use(helmet());
app.use(cors(createCorsOptions('http://allowed.example.test')));
app.use('/auth', createAuthRateLimiter());
app.get('/protected', ensureAuthenticated(provider), (req, res) =>
  res.json({ trainerId: req.auth?.trainerId, role: req.auth?.role }),
);
app.post('/payload', express.json({ limit: '10b' }), (_req, res) =>
  res.sendStatus(204),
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

test('JWT middleware accepts only valid HS256 tokens with required claims', async () => {
  const valid = provider.issueAccessToken({
    subject: 'trainer-1',
    role: 'USER',
  });
  const accepted = await fetch(`${baseUrl}/protected`, {
    headers: { authorization: `Bearer ${valid}` },
  });
  assert.equal(accepted.status, 200);
  assert.deepEqual(await accepted.json(), {
    trainerId: 'trainer-1',
    role: 'USER',
  });

  for (const token of [
    '',
    'not-a-jwt',
    sign({ role: 'USER' }, secret, { subject: 'trainer-1', expiresIn: -1 }),
    sign({ role: 'USER' }, secret, {
      subject: 'trainer-1',
      algorithm: 'HS384',
    }),
    sign({ role: 'USER' }, 'another-test-secret-with-at-least-32-characters', {
      subject: 'trainer-1',
    }),
    sign({ role: 'INVALID' }, secret, { subject: 'trainer-1' }),
  ]) {
    const response = await fetch(`${baseUrl}/protected`, {
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(response.status, 401);
  }
});

test('hardening applies helmet, restrictive CORS, rate limit and payload limit', async () => {
  const corsAllowed = await fetch(`${baseUrl}/protected`, {
    headers: { origin: 'http://allowed.example.test' },
  });
  assert.equal(
    corsAllowed.headers.get('access-control-allow-origin'),
    'http://allowed.example.test',
  );
  assert.equal(corsAllowed.headers.get('x-content-type-options'), 'nosniff');
  const corsDenied = await fetch(`${baseUrl}/protected`, {
    headers: { origin: 'http://blocked.example.test' },
  });
  assert.equal(corsDenied.headers.get('access-control-allow-origin'), null);
  const oversized = await fetch(`${baseUrl}/payload`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ value: 'larger-than-ten-bytes' }),
  });
  assert.equal(oversized.status, 413);
  for (let request = 0; request < 6; request += 1) {
    const response = await fetch(`${baseUrl}/auth`);
    if (request === 5) assert.equal(response.status, 429);
  }
});
