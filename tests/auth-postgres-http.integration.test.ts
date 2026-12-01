import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { sign } from 'jsonwebtoken';
import { CapturePokemonUseCase } from '../src/application/use-cases/capture-pokemon.js';
import { ReleasePokemonCaptureUseCase } from '../src/application/use-cases/release-pokemon-capture.js';
import { AuthenticatedTeamController } from '../src/infrastructure/http/controllers/authenticated-team-controller.js';
import { prisma } from '../src/infrastructure/database/prisma/prisma-client.js';
import { assertAuthorizedTestDatabase } from '../src/infrastructure/database/prisma/test-database-guard.js';
import { PrismaPokemonCaptureRepository } from '../src/infrastructure/database/prisma/prisma-pokemon-capture-repository.js';
import { PrismaTrainerRepository } from '../src/infrastructure/database/prisma/prisma-trainer-repository.js';
import { PokeApiPokemonData } from '../src/domain/gateways/poke-api-gateway.js';
import { createApp } from '../src/main/app.js';
import { makeAuthController } from '../src/main/factories/make-auth-controller.js';
import { makePokemonController } from '../src/main/factories/make-pokemon-controller.js';
import { makeRoleController } from '../src/main/factories/make-role-controller.js';
import { makeSecurityDependencies } from '../src/main/factories/make-security.js';
import { makeTrainerPokedexControllers } from '../src/main/factories/make-trainer-pokedex-controllers.js';

const integrationTest = process.env.RUN_DB_TESTS === '1' ? test : test.skip;
if (process.env.RUN_DB_TESTS === '1') assertAuthorizedTestDatabase();
const runId = randomUUID();
const trainerIds: string[] = [];
const captureIds: string[] = [];
const security = makeSecurityDependencies();
const trainers = new PrismaTrainerRepository();
const captures = new PrismaPokemonCaptureRepository();

const pokemon: PokeApiPokemonData = {
  pokeApiId: 25,
  name: 'pikachu',
  types: ['electric'],
  stats: {
    hp: 35,
    attack: 55,
    defense: 40,
    specialAttack: 50,
    specialDefense: 50,
    speed: 90,
  },
  spriteUrl: null,
  baseExperience: 112,
  height: 4,
  weight: 60,
};

const stubGateway = { findByName: async () => pokemon };
const authenticatedTeamController = new AuthenticatedTeamController(
  new CapturePokemonUseCase(trainers, captures, stubGateway),
  new ReleasePokemonCaptureUseCase(captures, trainers),
);
const app = createApp({
  enableHardening: false,
  enableRequestLog: false,
  enableSwagger: false,
  dependencies: {
    ...makeTrainerPokedexControllers(),
    pokemonController: makePokemonController(),
    authController: makeAuthController(),
    authenticatedTeamController,
    roleController: makeRoleController(),
    tokenProvider: security.tokenProvider,
    trainerRepository: security.trainerRepository,
  },
});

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
  if (trainerIds.length > 0) {
    await prisma.pokemonCapture.deleteMany({
      where: { trainerId: { in: trainerIds } },
    });
    await prisma.trainer.deleteMany({ where: { id: { in: trainerIds } } });
  }
  await prisma.$disconnect();
});

async function register(label: string) {
  const response = await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      name: `E3 ${label} ${runId}`,
      age: 22,
      city: 'Pallet',
      email: `e3-${label}-${runId}@example.test`,
      password: 'integration-password-123',
      role: 'ADMIN',
    }),
  });
  assert.equal(response.status, 201);
  const body = (await response.json()) as {
    data: { trainer: { id: string; role: string }; accessToken: string; refreshToken: string };
  };
  trainerIds.push(body.data.trainer.id);
  assert.equal(body.data.trainer.role, 'USER');
  assert.equal('passwordHash' in body.data.trainer, false);
  assert.ok(body.data.accessToken.length > 20);
  assert.ok(body.data.refreshToken.length > 20);
  const refresh = await prisma.refreshToken.findFirst({
    where: { trainerId: body.data.trainer.id },
  });
  assert.ok(refresh);
  assert.notEqual(refresh!.tokenHash, body.data.refreshToken);
  return body.data;
}

function bearer(token: string) {
  return { authorization: `Bearer ${token}` };
}

integrationTest('executes authentication, authorization and ownership flows against PostgreSQL', async () => {
  const userA = await register('user-a');
  const userB = await register('user-b');
  const leader = await register('leader');
  const admin = await register('admin');

  const duplicate = await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      name: `E3 Duplicate ${runId}`,
      age: 22,
      city: 'Pallet',
      email: `e3-user-a-${runId}@example.test`,
      password: 'integration-password-123',
    }),
  });
  assert.equal(duplicate.status, 409);

  const login = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      email: `e3-user-a-${runId}@example.test`,
      password: 'integration-password-123',
    }),
  });
  assert.equal(login.status, 200);
  const logged = (await login.json()) as { data: { accessToken: string; refreshToken: string } };
  assert.ok(logged.data.accessToken.length > 20);
  assert.ok(logged.data.refreshToken.length > 20);

  const invalidLogin = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      email: `e3-user-a-${runId}@example.test`,
      password: 'wrong-password-123',
    }),
  });
  assert.equal(invalidLogin.status, 401);

  const noToken = await fetch(`${baseUrl}/api/v1/me/team/catch`, { method: 'POST' });
  assert.equal(noToken.status, 401);
  const malformed = await fetch(`${baseUrl}/api/v1/me/team/catch`, {
    method: 'POST',
    headers: bearer('not-a-jwt'),
  });
  assert.equal(malformed.status, 401);
  const expired = sign({ role: 'USER' }, security.environment.JWT_SECRET, {
    algorithm: 'HS256',
    subject: userA.trainer.id,
    expiresIn: -1,
  });
  const expiredResponse = await fetch(`${baseUrl}/api/v1/me/team/catch`, {
    method: 'POST',
    headers: bearer(expired),
  });
  assert.equal(expiredResponse.status, 401);

  const unauthorizedRoleChange = await fetch(
    `${baseUrl}/api/v1/trainers/${userB.trainer.id}/role`,
    { method: 'PATCH', headers: { ...bearer(userA.accessToken), 'content-type': 'application/json' }, body: JSON.stringify({ role: 'GYM_LEADER' }) },
  );
  assert.equal(unauthorizedRoleChange.status, 403);

  await prisma.trainer.update({ where: { id: leader.trainer.id }, data: { role: 'GYM_LEADER' } });
  const leaderToken = security.tokenProvider.issueAccessToken({ subject: leader.trainer.id, role: 'USER' });
  const leaderCanUpdate = await fetch(
    `${baseUrl}/api/v1/trainers/${userB.trainer.id}/role`,
    { method: 'PATCH', headers: { ...bearer(leaderToken), 'content-type': 'application/json' }, body: JSON.stringify({ role: 'GYM_LEADER' }) },
  );
  assert.equal(leaderCanUpdate.status, 200);
  const leaderCannotEscalate = await fetch(
    `${baseUrl}/api/v1/trainers/${userA.trainer.id}/role`,
    { method: 'PATCH', headers: { ...bearer(leaderToken), 'content-type': 'application/json' }, body: JSON.stringify({ role: 'ADMIN' }) },
  );
  assert.equal(leaderCannotEscalate.status, 403);

  await prisma.trainer.update({ where: { id: admin.trainer.id }, data: { role: 'ADMIN' } });
  const adminToken = security.tokenProvider.issueAccessToken({ subject: admin.trainer.id, role: 'USER' });
  const adminCanUpdate = await fetch(
    `${baseUrl}/api/v1/trainers/${userA.trainer.id}/role`,
    { method: 'PATCH', headers: { ...bearer(adminToken), 'content-type': 'application/json' }, body: JSON.stringify({ role: 'GYM_LEADER' }) },
  );
  assert.equal(adminCanUpdate.status, 200);

  const legacyForeignCapture = await fetch(
    `${baseUrl}/api/v1/trainers/${userB.trainer.id}/captures`,
    { method: 'POST', headers: { ...bearer(userA.accessToken), 'content-type': 'application/json' }, body: JSON.stringify({ name: 'pikachu' }) },
  );
  assert.equal(legacyForeignCapture.status, 403);

  const identityInjection = await fetch(`${baseUrl}/api/v1/me/team/catch`, {
    method: 'POST',
    headers: { ...bearer(userA.accessToken), 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'pikachu', trainerId: userB.trainer.id }),
  });
  assert.equal(identityInjection.status, 400);

  const capture = await fetch(`${baseUrl}/api/v1/me/team/catch`, {
    method: 'POST',
    headers: { ...bearer(userA.accessToken), 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'pikachu' }),
  });
  assert.equal(capture.status, 201);
  const captured = (await capture.json()) as { data: { id: string; trainerId: string } };
  captureIds.push(captured.data.id);
  assert.equal(captured.data.trainerId, userA.trainer.id);

  const foreignRelease = await fetch(`${baseUrl}/api/v1/me/team/${captured.data.id}`, {
    method: 'DELETE', headers: bearer(userB.accessToken),
  });
  assert.equal(foreignRelease.status, 404);
  const ownRelease = await fetch(`${baseUrl}/api/v1/me/team/${captured.data.id}`, {
    method: 'DELETE', headers: bearer(userA.accessToken),
  });
  assert.equal(ownRelease.status, 200);
  assert.equal((await prisma.pokemonCapture.findUnique({ where: { id: captured.data.id } }))?.active, false);
});
