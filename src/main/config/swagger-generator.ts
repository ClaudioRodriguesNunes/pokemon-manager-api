import path from 'path';
import swaggerAutogen from 'swagger-autogen';

const doc = {
  info: {
    version: '2.0.0',
    title: 'PokéManager API',
    description: 'Pokédex, treinadores, capturas e autenticação JWT com RBAC.',
  },
  servers: [
    {
      url: '/',
      description: 'Origem atual da PokéManager API',
    },
  ],
  tags: [
    { name: 'Pokemons', description: 'Catálogo local de Pokémons' },
    { name: 'Pokédex', description: 'Consulta direta à PokéAPI oficial' },
    {
      name: 'Treinadores',
      description: 'Cadastro, Capturas, time ativo e liberação',
    },
    { name: 'Autenticação', description: 'Registro e login com JWT' },
    {
      name: 'Minha Equipe',
      description: 'Operações autenticadas do treinador',
    },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
  },
  definitions: {
    Pokemon: {
      id: '550e8400-e29b-41d4-a716-446655440000',
      name: 'Pikachu',
      type: 'Electric',
      hp: 35,
      attack: 55,
      defense: 40,
      spriteUrl: 'https://example.test/pikachu.png',
      baseExperience: 112,
      height: 4,
      weight: 60,
    },
    CreatePokemonDTO: {
      name: 'Pikachu',
      type: 'Electric',
      hp: 35,
      attack: 55,
      defense: 40,
    },
    UpdatePokemonDTO: {
      name: 'Pikachu',
      type: 'Electric',
      hp: 35,
      attack: 55,
      defense: 40,
    },
    PokemonStats: {
      totalPokemons: 3,
      typesCount: { Electric: 1, Fire: 1, Grass: 1 },
    },
    PokemonSnapshot: {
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
      spriteUrl:
        'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/25.png',
      baseExperience: 112,
      height: 4,
      weight: 60,
    },
    Capture: {
      id: '123e4567-e89b-42d3-a456-426614174001',
      trainerId: '123e4567-e89b-42d3-a456-426614174000',
      active: true,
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
      spriteUrl:
        'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/25.png',
      baseExperience: 112,
      height: 4,
      weight: 60,
    },
    Trainer: {
      id: '123e4567-e89b-42d3-a456-426614174000',
      name: 'Misty',
      age: 16,
      city: 'Cerulean',
      email: 'misty@example.com',
    },
    RegisterTrainerDTO: {
      name: 'Treinador Exemplo',
      age: 22,
      city: 'Pallet',
      email: 'treinador@example.test',
      password: 'senha-ficticia-com-8-caracteres',
    },
    LoginDTO: {
      email: 'treinador@example.test',
      password: 'senha-ficticia-com-8-caracteres',
    },
    CapturePokemonDTO: {
      name: 'pikachu',
    },
    AuthenticatedTrainer: {
      id: '123e4567-e89b-42d3-a456-426614174000',
      name: 'Misty',
      age: 16,
      city: 'Cerulean',
      email: 'misty@example.com',
      role: 'USER',
    },
    AuthenticationResult: {
      trainer: { $ref: '#/components/schemas/AuthenticatedTrainer' },
      accessToken: 'access-token-gerado-em-tempo-de-execucao',
      refreshToken: 'refresh-token-gerado-em-tempo-de-execucao',
    },
    AuthenticationSuccessResponse: {
      success: true,
      data: { $ref: '#/components/schemas/AuthenticationResult' },
    },
    CaptureSuccessResponse: {
      success: true,
      data: { $ref: '#/components/schemas/Capture' },
    },
    ErrorResponse: {
      status: 'error',
      message: 'Dados de entrada inválidos.',
      details: [],
    },
  },
};

const outputFile = path.resolve(__dirname, 'swagger-output.json');
const endpointsFiles = [
  path.resolve(__dirname, '../../infrastructure/http/routes/pokemon-routes.ts'),
  path.resolve(__dirname, '../../infrastructure/http/routes/pokedex-routes.ts'),
  path.resolve(__dirname, '../../infrastructure/http/routes/trainer-routes.ts'),
  path.resolve(__dirname, '../../infrastructure/http/routes/auth-routes.ts'),
  path.resolve(
    __dirname,
    '../../infrastructure/http/routes/authenticated-team-routes.ts',
  ),
  path.resolve(__dirname, '../../infrastructure/http/routes/role-routes.ts'),
];

swaggerAutogen({ openapi: '3.0.0' })(outputFile, endpointsFiles, doc);
