import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Server } from 'node:http';
import { after, before, test } from 'node:test';
import { AddressInfo } from 'node:net';
import { Prisma } from '@prisma/client';
import { CapturePokemonUseCase } from '../src/application/use-cases/capture-pokemon.js';
import { CreateTrainerUseCase } from '../src/application/use-cases/create-trainer.js';
import { CreatePokemonUseCase } from '../src/application/use-cases/create-pokemon.js';
import { DeletePokemonUseCase } from '../src/application/use-cases/delete-pokemon.js';
import { FindPokemonByNameUseCase } from '../src/application/use-cases/find-pokemon-by-name.js';
import { GetPokemonByIdUseCase } from '../src/application/use-cases/get-pokemon-by-id.js';
import { GetTrainerCaptureHistoryUseCase } from '../src/application/use-cases/get-trainer-capture-history.js';
import { GetActiveTeamUseCase } from '../src/application/use-cases/get-active-team.js';
import { GetPokemonStatsUseCase } from '../src/application/use-cases/get-pokemon-stats.js';
import { ListPokemonsUseCase } from '../src/application/use-cases/list-pokemons.js';
import { ListTrainersUseCase } from '../src/application/use-cases/list-trainers.js';
import { ReleasePokemonCaptureUseCase } from '../src/application/use-cases/release-pokemon-capture.js';
import { SearchTrainersByNameUseCase } from '../src/application/use-cases/search-trainers-by-name.js';
import { UpdatePokemonUseCase } from '../src/application/use-cases/update-pokemon.js';
import {
  CreatePokemonCaptureProps,
  PokemonCapture,
} from '../src/domain/entities/pokemon-capture.js';
import { CreateTrainerProps, Trainer } from '../src/domain/entities/trainer.js';
import { ActiveCaptureLimitError } from '../src/domain/errors/active-capture-limit-error.js';
import { ExternalGatewayError } from '../src/domain/errors/external-gateway-error.js';
import {
  IPokeApiGateway,
  PokeApiPokemonData,
} from '../src/domain/gateways/poke-api-gateway.js';
import { IPokemonCaptureRepository } from '../src/domain/repositories/pokemon-capture-repository.js';
import { ITrainerRepository } from '../src/domain/repositories/trainer-repository.js';
import { InMemoryPokemonRepository } from '../src/infrastructure/database/in-memory/in-memory-pokemon-repository.js';
import { InMemoryPokemonGateway } from '../src/infrastructure/gateways/in-memory-pokemon-gateway.js';
import { PokedexController } from '../src/infrastructure/http/controllers/pokedex-controller.js';
import { PokemonController } from '../src/infrastructure/http/controllers/pokemon-controller.js';
import { TrainerController } from '../src/infrastructure/http/controllers/trainer-controller.js';
import { mapPrismaError } from '../src/infrastructure/http/errors/prisma-error-mapper.js';
import { createApp } from '../src/main/app.js';

const pikachu: PokeApiPokemonData = {
  pokeApiId: 25,
  name: 'pikachu',
  spriteUrl: null,
  types: ['electric'],
  stats: {
    hp: 35,
    attack: 55,
    defense: 40,
    specialAttack: 50,
    specialDefense: 50,
    speed: 90,
  },
  baseExperience: 112,
  height: 4,
  weight: 60,
};

class TrainerRepositoryStub implements ITrainerRepository {
  trainers: Trainer[] = [];

  async findAll(): Promise<Trainer[]> {
    return [...this.trainers].sort(
      (left, right) =>
        left.name.localeCompare(right.name) || left.id.localeCompare(right.id),
    );
  }

  async findById(id: string): Promise<Trainer | null> {
    return this.trainers.find((trainer) => trainer.id === id) ?? null;
  }

  async findByName(name: string): Promise<Trainer[]> {
    const normalizedName = name.trim().toLowerCase();
    return (await this.findAll()).filter((trainer) =>
      trainer.name.toLowerCase().includes(normalizedName),
    );
  }

  async create(input: CreateTrainerProps): Promise<Trainer> {
    if (this.trainers.some((trainer) => trainer.email === input.email)) {
      throw new Prisma.PrismaClientKnownRequestError('Unique constraint', {
        code: 'P2002',
        clientVersion: 'test',
        meta: { target: ['email'] },
      });
    }
    const trainer = new Trainer({ id: randomUUID(), ...input });
    this.trainers.push(trainer);
    return trainer;
  }
}

class CaptureRepositoryStub implements IPokemonCaptureRepository {
  captures: PokemonCapture[] = [];

  async findAllByTrainerId(trainerId: string): Promise<PokemonCapture[]> {
    return this.captures
      .filter((capture) => capture.trainerId === trainerId)
      .sort((left, right) => left.id.localeCompare(right.id));
  }

  async findActiveByTrainerId(trainerId: string): Promise<PokemonCapture[]> {
    return this.captures.filter(
      (capture) => capture.trainerId === trainerId && capture.active,
    );
  }

  async findById(id: string): Promise<PokemonCapture | null> {
    return this.captures.find((capture) => capture.id === id) ?? null;
  }

  async createIfCapacity(
    input: CreatePokemonCaptureProps,
  ): Promise<PokemonCapture> {
    if (
      this.captures.filter(
        (capture) => capture.trainerId === input.trainerId && capture.active,
      ).length >= 6
    ) {
      throw new ActiveCaptureLimitError();
    }
    const capture = new PokemonCapture({
      id: randomUUID(),
      active: true,
      ...input,
    });
    this.captures.push(capture);
    return capture;
  }

  async update(_capture: PokemonCapture): Promise<void> {}
}

class GatewayStub implements IPokeApiGateway {
  mode: 'found' | 'missing' | 'unavailable' = 'found';
  receivedNames: string[] = [];

  async findByName(name: string): Promise<PokeApiPokemonData | null> {
    this.receivedNames.push(name);
    if (this.mode === 'missing') return null;
    if (this.mode === 'unavailable') throw new ExternalGatewayError();
    const normalizedName = name.trim().toLowerCase();
    return {
      ...pikachu,
      name: normalizedName,
      pokeApiId:
        normalizedName === 'pikachu'
          ? 25
          : normalizedName
              .split('')
              .reduce(
                (total, character) => total + character.charCodeAt(0),
                100,
              ),
    };
  }
}

const trainers = new TrainerRepositoryStub();
const captures = new CaptureRepositoryStub();
const gateway = new GatewayStub();
const pokemons = new InMemoryPokemonRepository();
const pokemonController = new PokemonController(
  new ListPokemonsUseCase(pokemons),
  new GetPokemonByIdUseCase(pokemons),
  new CreatePokemonUseCase(pokemons, new InMemoryPokemonGateway()),
  new UpdatePokemonUseCase(pokemons),
  new DeletePokemonUseCase(pokemons),
  new GetPokemonStatsUseCase(pokemons),
);
const app = createApp({
  enableRequestLog: false,
  enableSwagger: false,
  dependencies: {
    pokedexController: new PokedexController(
      new FindPokemonByNameUseCase(gateway),
    ),
    pokemonController,
    trainerController: new TrainerController(
      new CreateTrainerUseCase(trainers),
      new ListTrainersUseCase(trainers),
      new SearchTrainersByNameUseCase(trainers),
      new CapturePokemonUseCase(trainers, captures, gateway),
      new GetActiveTeamUseCase(trainers, captures),
      new GetTrainerCaptureHistoryUseCase(trainers, captures),
      new ReleasePokemonCaptureUseCase(captures, trainers),
    ),
  },
});

let server: Server;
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

async function request(
  path: string,
  init?: RequestInit,
): Promise<{ status: number; body: any }> {
  const response = await fetch(`${baseUrl}${path}`, init);
  return { status: response.status, body: await response.json() };
}

const json = (method: string, body?: unknown): RequestInit => ({
  method,
  headers: { 'content-type': 'application/json' },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});

test('search validates a strict query and returns the formatted gateway DTO', async () => {
  gateway.mode = 'found';
  const found = await request('/api/v1/pokedex/search?name=%20pikachu%20');
  assert.equal(found.status, 200);
  assert.deepEqual(found.body, { success: true, data: pikachu });
  assert.equal(gateway.receivedNames.at(-1), 'pikachu');

  for (const path of [
    '/api/v1/pokedex/search',
    '/api/v1/pokedex/search?name=',
    '/api/v1/pokedex/search?name=pikachu&extra=true',
    '/api/v1/pokedex/search?name=pikachu&name=raichu',
  ]) {
    const invalid = await request(path);
    assert.equal(invalid.status, 400);
    assert.equal(invalid.body.status, 'error');
    assert.ok(invalid.body.details.length > 0);
  }
});

test('search maps missing and unavailable external Pokémon', async () => {
  gateway.mode = 'missing';
  assert.equal(
    (await request('/api/v1/pokedex/search?name=missingno')).status,
    404,
  );
  gateway.mode = 'unavailable';
  assert.equal(
    (await request('/api/v1/pokedex/search?name=pikachu')).status,
    503,
  );
  gateway.mode = 'found';
});

test('Pokemon CRUD routes are exposed with validation, stats and not-found errors', async () => {
  assert.deepEqual((await request('/api/v1/pokemons')).body, []);
  assert.deepEqual((await request('/api/v1/pokemons/stats')).body, {
    totalPokemons: 0,
    typesCount: {},
  });

  const input = {
    name: 'Pikachu',
    type: 'Electric',
    hp: 35,
    attack: 55,
    defense: 40,
  };
  const created = await request('/api/v1/pokemons', json('POST', input));
  assert.equal(created.status, 201);
  const pokemonId = created.body.data.id as string;
  assert.match(pokemonId, /^[0-9a-f-]{36}$/);

  const listed = await request('/api/v1/pokemons?type=Electric');
  assert.equal(listed.status, 200);
  assert.equal(listed.body.length, 1);
  assert.equal((await request(`/api/v1/pokemons/${pokemonId}`)).body.id, pokemonId);
  assert.deepEqual((await request('/api/v1/pokemons/stats')).body, {
    totalPokemons: 1,
    typesCount: { Electric: 1 },
  });

  const updated = await request(
    `/api/v1/pokemons/${pokemonId}`,
    json('PUT', { ...input, name: 'Pikachu Updated', hp: 36 }),
  );
  assert.equal(updated.status, 200);
  assert.equal(updated.body.data.name, 'Pikachu Updated');
  assert.equal((await request('/api/v1/pokemons', json('POST', {}))).status, 400);
  assert.equal((await request('/api/v1/pokemons?type=Unknown')).status, 400);

  const missingId = randomUUID();
  assert.equal((await request(`/api/v1/pokemons/${missingId}`)).status, 404);
  assert.equal(
    (await request(`/api/v1/pokemons/${missingId}`, json('PUT', input))).status,
    404,
  );

  const deleted = await fetch(`${baseUrl}/api/v1/pokemons/${pokemonId}`, {
    method: 'DELETE',
  });
  assert.equal(deleted.status, 204);
  assert.equal(
    (await fetch(`${baseUrl}/api/v1/pokemons/${pokemonId}`, { method: 'DELETE' }))
      .status,
    404,
  );
});

test('trainer creation trims input, enforces unique normalized names and maps duplicate email', async () => {
  const input = {
    name: '  Misty  ',
    age: 16,
    city: '  Cerulean  ',
    email: '  misty-http@example.test  ',
  };
  const created = await request('/api/v1/trainers', json('POST', input));
  assert.equal(created.status, 201);
  assert.match(created.body.data.id, /^[0-9a-f-]{36}$/);
  assert.equal(created.body.data.name, 'Misty');
  assert.equal(created.body.data.city, 'Cerulean');
  assert.equal(created.body.data.email, 'misty-http@example.test');

  const duplicate = await request('/api/v1/trainers', json('POST', input));
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.body.message, 'Nome de Treinador já cadastrado.');
  assert.deepEqual(duplicate.body.details, []);

  const duplicateEmail = await request(
    '/api/v1/trainers',
    json('POST', { ...input, name: 'Misty Email' }),
  );
  assert.equal(duplicateEmail.status, 409);
  assert.equal(
    duplicateEmail.body.message,
    'E-mail de Treinador já cadastrado.',
  );

  const invalid = await request(
    '/api/v1/trainers',
    json('POST', { ...input, id: randomUUID(), age: 0 }),
  );
  assert.equal(invalid.status, 400);
});

test('lists trainers and searches case-insensitively without duplicate names', async () => {
  const homonym = await request(
    '/api/v1/trainers',
    json('POST', {
      name: 'misty-two',
      age: 21,
      city: 'Vermilion',
      email: 'misty-homonym-http@example.test',
    }),
  );
  assert.equal(homonym.status, 201);

  const listed = await request('/api/v1/trainers');
  assert.equal(listed.status, 200);
  assert.equal(listed.body.success, true);
  assert.equal(listed.body.data.length, 2);
  assert.ok(listed.body.data.every((trainer: Trainer) => trainer.id));

  const search = await request('/api/v1/trainers/search?name=%20MISTY%20');
  assert.equal(search.status, 200);
  assert.deepEqual(
    search.body.data.map((trainer: Trainer) => trainer.id).sort(),
    listed.body.data.map((trainer: Trainer) => trainer.id).sort(),
  );

  const missing = await request('/api/v1/trainers/search?name=unknown');
  assert.deepEqual(missing.body, { success: true, data: [] });

  for (const path of [
    '/api/v1/trainers/search',
    '/api/v1/trainers/search?name=',
    '/api/v1/trainers/search?name=misty&extra=true',
    '/api/v1/trainers/search?name=misty&name=brock',
  ]) {
    assert.equal((await request(path)).status, 400);
  }
});

test('official trainer ID routes share capture and team rules with legacy name routes', async () => {
  const suffix = randomUUID().slice(0, 8);
  const createdTrainer = await request(
    '/api/v1/trainers',
    json('POST', {
      name: `ID Route ${suffix}`,
      age: 20,
      city: 'Lavender',
      email: `id-route-${suffix}@example.test`,
    }),
  );
  assert.equal(createdTrainer.status, 201);
  const trainer = createdTrainer.body.data as Trainer;

  assert.deepEqual(
    (await request(`/api/v1/trainers/${trainer.id}/team`)).body,
    { success: true, data: [] },
  );
  assert.equal(
    (await request('/api/v1/trainers/not-a-uuid/team')).status,
    400,
  );
  assert.equal(
    (
      await request(
        '/api/v1/trainers/not-a-uuid/captures',
        json('POST', { name: 'pikachu' }),
      )
    ).status,
    400,
  );

  const unknownId = randomUUID();
  assert.equal((await request(`/api/v1/trainers/${unknownId}/team`)).status, 404);
  assert.equal(
    (
      await request(
        `/api/v1/trainers/${unknownId}/captures`,
        json('POST', { name: 'pikachu' }),
      )
    ).status,
    404,
  );
  assert.equal(
    (
      await request(`/api/v1/trainers/${trainer.id}/captures`, json('POST', {}))
    ).status,
    400,
  );

  const capturedById = await request(
    `/api/v1/trainers/${trainer.id}/captures`,
    json('POST', { name: 'pikachu' }),
  );
  assert.equal(capturedById.status, 201);
  assert.equal(capturedById.body.data.trainerId, trainer.id);
  assert.equal(
    (
      await request(
        `/api/v1/trainers/${trainer.id}/captures`,
        json('POST', { name: 'pikachu' }),
      )
    ).status,
    409,
  );

  const capturedByName = await request(
    `/api/v1/trainers/by-name/${encodeURIComponent(trainer.name)}/captures`,
    json('POST', { name: 'charmander' }),
  );
  assert.equal(capturedByName.status, 201);
  const teamById = await request(`/api/v1/trainers/${trainer.id}/team`);
  const teamByName = await request(
    `/api/v1/trainers/by-name/${encodeURIComponent(trainer.name)}/team`,
  );
  assert.equal(teamById.status, 200);
  assert.deepEqual(
    teamById.body.data.map((capture: PokemonCapture) => capture.id).sort(),
    teamByName.body.data.map((capture: PokemonCapture) => capture.id).sort(),
  );

  for (const name of ['id-fill-one', 'id-fill-two', 'id-fill-three', 'id-fill-four']) {
    assert.equal(
      (
        await request(
          `/api/v1/trainers/${trainer.id}/captures`,
          json('POST', { name }),
        )
      ).status,
      201,
    );
  }
  assert.equal(
    (
      await request(
        `/api/v1/trainers/by-name/${encodeURIComponent(trainer.name)}/captures`,
        json('POST', { name: 'id-over-limit' }),
      )
    ).status,
    409,
  );
});

test('capture, team and history routes resolve the trainer only by name', async () => {
  const trainer = trainers.trainers[0];
  const trainerPath = encodeURIComponent(` ${trainer.name.toUpperCase()} `);
  const capture = await request(
    `/api/v1/trainers/by-name/${trainerPath}/captures`,
    json('POST', { name: '  pikachu  ' }),
  );
  assert.equal(capture.status, 201);
  assert.equal(capture.body.data.trainerId, trainer.id);
  assert.equal(capture.body.data.active, true);
  assert.deepEqual(capture.body.data.stats, pikachu.stats);
  assert.equal(gateway.receivedNames.at(-1), 'pikachu');

  const team = await request(`/api/v1/trainers/by-name/${trainerPath}/team`);
  assert.equal(team.status, 200);
  assert.equal(team.body.data.length, 1);

  const history = await request(
    `/api/v1/trainers/by-name/${trainerPath}/captures`,
  );
  assert.equal(history.status, 200);
  assert.equal(history.body.data.length, 1);
  assert.equal(history.body.data[0].active, true);

  assert.equal(
    (
      await request(
        '/api/v1/trainers/by-name/unknown-trainer/captures',
        json('POST', { name: 'pikachu' }),
      )
    ).status,
    404,
  );
  assert.equal(
    (await request('/api/v1/trainers/by-name/unknown-trainer/team')).status,
    404,
  );
  assert.equal(
    (await request('/api/v1/trainers/by-name/unknown-trainer/captures')).status,
    404,
  );
  assert.equal(
    (
      await request(
        '/api/v1/trainers/by-name/%20/captures',
        json('POST', { name: 'pikachu' }),
      )
    ).status,
    400,
  );
  assert.equal(
    (
      await request(
        `/api/v1/trainers/by-name/${trainerPath}/captures`,
        json('POST', { name: 'pikachu', active: false }),
      )
    ).status,
    400,
  );

  gateway.mode = 'missing';
  assert.equal(
    (
      await request(
        `/api/v1/trainers/by-name/${trainerPath}/captures`,
        json('POST', { name: 'missingno' }),
      )
    ).status,
    404,
  );
  gateway.mode = 'unavailable';
  assert.equal(
    (
      await request(
        `/api/v1/trainers/by-name/${trainerPath}/captures`,
        json('POST', { name: 'charmander' }),
      )
    ).status,
    503,
  );
  gateway.mode = 'found';

  while (
    captures.captures.filter(
      (item) => item.trainerId === trainer.id && item.active,
    ).length < 6
  ) {
    const fillerId = 1000 + captures.captures.length;
    await captures.createIfCapacity({
      trainerId: trainer.id,
      ...pikachu,
      pokeApiId: fillerId,
      name: `filler-${fillerId}`,
    });
  }
  assert.equal(
    (
      await request(
        `/api/v1/trainers/by-name/${trainerPath}/captures`,
        json('POST', { name: 'new-pokemon' }),
      )
    ).status,
    409,
  );
});

test('release by trainer and Pokémon names is idempotent and preserves the snapshot', async () => {
  const owner = trainers.trainers[0];
  const capture = captures.captures.find(
    (item) => item.trainerId === owner.id,
  )!;
  const path = `/api/v1/trainers/by-name/${encodeURIComponent(owner.name)}/captures/by-name/${capture.name}/release`;

  const released = await request(path, { method: 'PATCH' });
  assert.equal(released.status, 200);
  assert.equal(released.body.data.active, false);
  assert.deepEqual(released.body.data.stats, pikachu.stats);

  const history = await request(
    `/api/v1/trainers/by-name/${encodeURIComponent(owner.name)}/captures`,
  );
  assert.equal(history.status, 200);
  assert.ok(
    history.body.data.some(
      (item: PokemonCapture) => item.id === capture.id && !item.active,
    ),
  );

  const repeated = await request(path, json('PATCH', {}));
  assert.equal(repeated.status, 200);
  assert.equal(repeated.body.data.active, false);

  const otherTrainer = await trainers.create({
    name: 'Brock',
    age: 17,
    city: 'Pewter',
    email: 'brock-http@example.test',
  });
  const emptyTeam = await request(
    `/api/v1/trainers/by-name/${otherTrainer.name}/team`,
  );
  assert.equal(emptyTeam.status, 200);
  assert.deepEqual(emptyTeam.body.data, []);
  const emptyHistory = await request(
    `/api/v1/trainers/by-name/${otherTrainer.name}/captures`,
  );
  assert.equal(emptyHistory.status, 200);
  assert.deepEqual(emptyHistory.body.data, []);
  assert.equal(
    (
      await request(
        `/api/v1/trainers/by-name/${otherTrainer.name}/captures/by-name/${capture.name}/release`,
        json('PATCH', {}),
      )
    ).status,
    404,
  );
  assert.equal(
    (
      await request(
        `/api/v1/trainers/by-name/${owner.name}/captures/by-name/missingno/release`,
        json('PATCH', {}),
      )
    ).status,
    404,
  );
  assert.equal(
    (await request(path, json('PATCH', { active: true }))).status,
    400,
  );
});

test('release by name chooses the active recapture, then the smallest historical UUID', async () => {
  const suffix = randomUUID().slice(0, 8);
  const createdTrainer = await request(
    '/api/v1/trainers',
    json('POST', {
      name: `Recapture ${suffix}`,
      age: 20,
      city: 'Pallet',
      email: `recapture-${suffix}@example.test`,
    }),
  );
  assert.equal(createdTrainer.status, 201);
  const trainer = createdTrainer.body.data as Trainer;
  const capturePath = `/api/v1/trainers/by-name/${encodeURIComponent(trainer.name)}/captures`;
  const releasePath = `${capturePath}/by-name/pikachu/release`;

  const first = await request(capturePath, json('POST', { name: 'pikachu' }));
  assert.equal(first.status, 201);
  assert.equal((await request(releasePath, json('PATCH', {}))).status, 200);

  const second = await request(capturePath, json('POST', { name: 'pikachu' }));
  assert.equal(second.status, 201);
  assert.notEqual(second.body.data.id, first.body.data.id);

  const releasesActive = await request(releasePath, json('PATCH', {}));
  assert.equal(releasesActive.status, 200);
  assert.equal(releasesActive.body.data.id, second.body.data.id);
  assert.equal(releasesActive.body.data.active, false);

  const repeated = await request(releasePath, json('PATCH', {}));
  assert.equal(repeated.status, 200);
  assert.equal(
    repeated.body.data.id,
    [first.body.data.id, second.body.data.id].sort()[0],
  );
  const history = await request(capturePath);
  assert.equal(history.status, 200);
  assert.equal(history.body.data.length, 2);
  assert.ok(history.body.data.every((capture: PokemonCapture) => !capture.active));
});

test('maps the partial active-capture index conflict to HTTP 409 domain error', () => {
  const error = new Prisma.PrismaClientKnownRequestError('Unique constraint', {
    code: 'P2002',
    clientVersion: 'test',
    meta: { target: 'captures_trainerId_pokeApiId_active_key' },
  });
  const mapped = mapPrismaError(error);
  assert.equal(mapped?.statusCode, 409);
  assert.equal(
    mapped?.message,
    'Treinador já possui uma captura ativa deste Pokémon.',
  );
});
