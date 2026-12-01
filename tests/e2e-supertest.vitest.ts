import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { CapturePokemonUseCase } from '../src/application/use-cases/capture-pokemon.js';
import { ReleasePokemonCaptureUseCase } from '../src/application/use-cases/release-pokemon-capture.js';
import { PokeApiPokemonData } from '../src/domain/gateways/poke-api-gateway.js';
import { prisma } from '../src/infrastructure/database/prisma/prisma-client.js';
import { assertAuthorizedTestDatabase } from '../src/infrastructure/database/prisma/test-database-guard.js';
import { PrismaPokemonCaptureRepository } from '../src/infrastructure/database/prisma/prisma-pokemon-capture-repository.js';
import { PrismaTrainerRepository } from '../src/infrastructure/database/prisma/prisma-trainer-repository.js';
import { AuthenticatedTeamController } from '../src/infrastructure/http/controllers/authenticated-team-controller.js';
import { createApp } from '../src/main/app.js';
import { makeAuthController } from '../src/main/factories/make-auth-controller.js';
import { makePokemonController } from '../src/main/factories/make-pokemon-controller.js';
import { makeRoleController } from '../src/main/factories/make-role-controller.js';
import { makeSecurityDependencies } from '../src/main/factories/make-security.js';
import { makeTrainerPokedexControllers } from '../src/main/factories/make-trainer-pokedex-controllers.js';

assertAuthorizedTestDatabase();

const runId = randomUUID();
const trainerIds: string[] = [];
const trainers = new PrismaTrainerRepository();
const captures = new PrismaPokemonCaptureRepository();
const security = makeSecurityDependencies();

const gateway = {
  async findByName(name: string): Promise<PokeApiPokemonData> {
    const normalized = name.trim().toLowerCase();
    const pokeApiId = normalized
      .split('')
      .reduce((total, character) => total + character.charCodeAt(0), 1000);
    return {
      pokeApiId,
      name: normalized,
      types: ['electric'],
      stats: {
        hp: 35,
        attack: 55,
        defense: 40,
        specialAttack: 50,
        specialDefense: 85,
        speed: 90,
      },
      spriteUrl: null,
      baseExperience: 112,
      height: 4,
      weight: 60,
    };
  },
};

const app = createApp({
  enableHardening: false,
  enableRequestLog: false,
  enableSwagger: false,
  dependencies: {
    ...makeTrainerPokedexControllers(),
    pokemonController: makePokemonController(),
    authController: makeAuthController(),
    authenticatedTeamController: new AuthenticatedTeamController(
      new CapturePokemonUseCase(trainers, captures, gateway),
      new ReleasePokemonCaptureUseCase(captures, trainers),
    ),
    roleController: makeRoleController(),
    tokenProvider: security.tokenProvider,
    trainerRepository: security.trainerRepository,
  },
});

describe('E2E Supertest with isolated PostgreSQL fixtures', () => {
afterAll(async () => {
  if (trainerIds.length > 0) {
    await prisma.pokemonCapture.deleteMany({
      where: { trainerId: { in: trainerIds } },
    });
    await prisma.trainer.deleteMany({ where: { id: { in: trainerIds } } });
  }
  await prisma.$disconnect();
});

it('covers Register, Login, Catch and List', { concurrent: false }, async () => {
  const userAEmail = `e4-user-a-${runId}@example.test`;
  const userBEmail = `e4-user-b-${runId}@example.test`;
  const password = 'integration-password-123';

  const invalidRegistration = await request(app)
    .post('/api/v1/auth/register')
    .send({ email: 'invalid' });
  assert.equal(invalidRegistration.status, 400);

  const registration = await request(app).post('/api/v1/auth/register').send({
    name: `E4 User A ${runId}`,
    age: 22,
    city: 'Pallet',
    email: userAEmail,
    password,
    role: 'ADMIN',
  });
  assert.equal(registration.status, 201);
  expect(registration.body.data.trainer.email).toBe(userAEmail);
  assert.equal(registration.body.data.trainer.role, 'USER');
  assert.equal('passwordHash' in registration.body.data.trainer, false);
  assert.equal(typeof registration.body.data.accessToken, 'string');
  assert.equal(typeof registration.body.data.refreshToken, 'string');
  const userA = registration.body.data;
  trainerIds.push(userA.trainer.id);

  const duplicate = await request(app).post('/api/v1/auth/register').send({
    name: `E4 Duplicate ${runId}`,
    age: 22,
    city: 'Pallet',
    email: userAEmail,
    password,
  });
  assert.equal(duplicate.status, 409);

  const login = await request(app).post('/api/v1/auth/login').send({
    email: userAEmail,
    password,
  });
  assert.equal(login.status, 200);
  assert.equal(typeof login.body.data.accessToken, 'string');
  assert.equal(typeof login.body.data.refreshToken, 'string');
  assert.equal('passwordHash' in login.body.data.trainer, false);
  assert.equal(
    (await request(app).post('/api/v1/auth/login').send({ email: userAEmail, password: 'wrong-password-123' })).status,
    401,
  );
  assert.equal(
    (await request(app).post('/api/v1/auth/login').send({ email: `missing-${runId}@example.test`, password })).status,
    401,
  );

  const userBRegistration = await request(app).post('/api/v1/auth/register').send({
    name: `E4 User B ${runId}`,
    age: 22,
    city: 'Viridian',
    email: userBEmail,
    password,
  });
  assert.equal(userBRegistration.status, 201);
  const userB = userBRegistration.body.data;
  trainerIds.push(userB.trainer.id);

  assert.equal(
    (await request(app).post('/api/v1/me/team/catch').send({ name: 'team-1' })).status,
    401,
  );
  const injectedIdentity = await request(app)
    .post('/api/v1/me/team/catch')
    .set('authorization', `Bearer ${login.body.data.accessToken}`)
    .send({ name: 'team-1', trainerId: userB.trainer.id });
  assert.equal(injectedIdentity.status, 400);

  for (let index = 1; index <= 6; index += 1) {
    const captured = await request(app)
      .post('/api/v1/me/team/catch')
      .set('authorization', `Bearer ${login.body.data.accessToken}`)
      .send({ name: `team-${index}` });
    assert.equal(captured.status, 201);
    assert.equal(captured.body.data.trainerId, userA.trainer.id);
  }
  assert.equal(
    (await request(app)
      .post('/api/v1/me/team/catch')
      .set('authorization', `Bearer ${login.body.data.accessToken}`)
      .send({ name: 'team-7' })).status,
    409,
  );
  assert.equal(
    (await request(app)
      .post('/api/v1/me/team/catch')
      .set('authorization', `Bearer ${userB.accessToken}`)
      .send({ name: 'other-trainer-only' })).status,
    201,
  );

  const list = await request(app)
    .get(`/api/v1/trainers/${userA.trainer.id}/team`)
    .set('authorization', `Bearer ${login.body.data.accessToken}`);
  assert.equal(list.status, 200);
  assert.equal(list.body.success, true);
  assert.equal(list.body.data.length, 6);
  assert.ok(list.body.data.every((capture: { trainerId: string; active: boolean }) => capture.trainerId === userA.trainer.id && capture.active));
});
});
