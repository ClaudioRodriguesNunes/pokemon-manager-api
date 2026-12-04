# PokéManager API

Projeto desenvolvido para a disciplina **Tópicos Especiais em Engenharia de Software**, com foco na evolução prática dos conteúdos estudados ao longo das Aulas 1 a 5.

**Aluno:** Claudio R Nunes  
**Curso:** Ciência da Computação

## Entrega 4 — publicação cloud

A versão de demonstração acadêmica está publicada em HTTPS:

- **API:** https://pokemon-manager-api-7vgx.onrender.com
- **Swagger UI:** https://pokemon-manager-api-7vgx.onrender.com/api/docs
- **Health check:** https://pokemon-manager-api-7vgx.onrender.com/health
- **CI:** [GitHub Actions — CI #5](https://github.com/ClaudioRodriguesNunes/pokemon-manager-api/actions/runs/46886320075)

A API é hospedada como Web Service Docker no Render e usa PostgreSQL no Neon.
As migrations Prisma são aplicadas separadamente do processo da API; o runtime usa
uma conexão Neon pooled com TLS, enquanto a migration usou a conexão direct TLS.
Nenhuma URL de conexão, senha, token ou segredo é versionado.

### Demonstração em produção

1. Abra o Swagger UI pela URL acima e use **Authorize** para informar um JWT Bearer
   obtido em `POST /api/v1/auth/register` ou `POST /api/v1/auth/login`.
2. O health check público responde `200` com `{"status":"ok"}`.
3. Para um fluxo controlado, registre um treinador com dados fictícios, faça login,
   realize capturas autenticadas em `/api/v1/me/team/catch` e consulte o time pelo
   UUID retornado.

### Limitações do ambiente gratuito

- O Render Free pode hibernar após 15 minutos sem tráfego; a primeira requisição
  após esse período pode levar aproximadamente um minuto.
- O Neon Free pode reduzir o compute a zero quando inativo, também adicionando
  latência à primeira requisição.
- O ambiente é destinado a demonstração acadêmica, usa dados fictícios e não deve
  receber dados pessoais ou cargas de produção.
- `USE_EXTERNAL_API=false` seleciona o gateway em memória somente para o cadastro
  no catálogo local (`/api/v1/pokemons`). As consultas da Pokédex e as capturas
  de equipe continuam utilizando a PokéAPI externa.

### Tecnologias e arquitetura

Node.js 24, TypeScript strict, Express 5, PostgreSQL 16, Prisma 6, Zod, JWT,
RBAC, Docker, Docker Compose, Vitest, Supertest, GitHub Actions e Swagger UI.
O projeto preserva Clean Architecture, com camadas de domínio, aplicação,
infraestrutura e composição em `src/main`. As seções seguintes detalham as
instruções locais, Compose, testes e os contratos HTTP.

## Entrega 3 — Autenticação, RBAC e hardening HTTP

A Entrega 3 adiciona cadastro autenticável, senha com bcrypt, JWT Bearer, refresh
tokens persistidos somente por hash e autorização por papéis. O PostgreSQL continua
como armazenamento de treinadores, capturas e sessões; os registros históricos sem
senha permanecem sem acesso até que uma senha seja definida por processo próprio.

### Pré-requisitos e configuração

- Node.js 24 e PostgreSQL acessível;
- dependências instaladas com `npm install`;
- `.env` criado a partir de `.env.example`, com `DATABASE_URL` e um `JWT_SECRET`
  aleatório de pelo menos 32 caracteres. Nunca versione nem compartilhe o `.env`.

```powershell
npx prisma validate
npx prisma migrate status
npm run dev
```

A API local usa a porta configurada em `PORT` (3333 por padrão); o Swagger UI fica
em `/api/docs`.

### Autenticação e rotas protegidas

| Método   | Rota                               | Acesso e finalidade                                                             |
| -------- | ---------------------------------- | ------------------------------------------------------------------------------- |
| `POST`   | `/api/v1/auth/register`            | cria um treinador autenticável sempre como `USER` e emite access/refresh tokens |
| `POST`   | `/api/v1/auth/login`               | autentica e emite um novo par de tokens                                         |
| `POST`   | `/api/v1/me/team/catch`            | requer Bearer; captura para a identidade do token                               |
| `DELETE` | `/api/v1/me/team/:captureId`       | requer Bearer; libera somente captura do próprio treinador                      |
| `PATCH`  | `/api/v1/trainers/:trainerId/role` | requer Bearer; aplica a política RBAC                                           |

Use o token de acesso sem registrá-lo em arquivos ou logs:

```text
Authorization: Bearer <access-token>
```

O papel enviado no cadastro é ignorado e o resultado é sempre `USER`. `GYM_LEADER`
pode alterar papéis que não envolvam `ADMIN`; `ADMIN` pode efetuar alterações
permitidas, mas ninguém pode alterar o próprio papel. A rota de papel consulta o
papel atual no PostgreSQL, não confia apenas no claim presente em JWT antigo.

As mutações legadas por ID/nome de treinador também exigem JWT e propriedade do
treinador alvo. Consultas de catálogo e de times permanecem públicas conforme os
contratos anteriores.

Helmet, CORS restritivo (origem definida por `FRONTEND_URL`), limite global de
requisições, limite mais rígido para autenticação e limite de payload de 10 KB são
aplicados pela API. Refresh e logout não possuem endpoints nesta entrega.

### Primeiro administrador: procedimento controlado

Não existe promoção automática nem seed administrativo. Um operador autorizado deve:

1. confirmar explicitamente o banco-alvo e localizar o treinador por UUID e e-mail;
2. revisar com outra pessoa, quando possível, o UUID e o papel pretendido;
3. executar uma atualização pontual, auditável e registrada fora de credenciais,
   usando o UUID confirmado — nunca "o primeiro usuário" ou busca ampla por nome;
4. confirmar o resultado pelo UUID, sem expor senha, token ou hash;
5. registrar quem autorizou, data, banco e identificador do treinador.

Essa operação não é acionada por rotas públicas, scripts automáticos ou pelo startup.

### Testes

`npm test` continua seguro: executa testes legados (`node:test`) e a suíte acadêmica
Vitest, todos com dependências simuladas e sem PostgreSQL. A segmentação mantém
explícita a fronteira entre verificações sem escrita e testes integrados.

| Comando                    | Finalidade                                          | PostgreSQL |
| -------------------------- | --------------------------------------------------- | ---------: |
| `npm run typecheck`        | verifica TypeScript da aplicação                    |        não |
| `npm run test:unit`        | casos legados isolados e gateways simulados         |        não |
| `npm run test:http`        | contratos HTTP com Express e dependências simuladas |        não |
| `npm run test:vitest:unit` | Vitest: regra de seis capturas com in-memory        |        não |
| `npm test`                 | combinação segura de unitários e HTTP               |        não |
| `npm run test:integration` | repositórios Prisma e fluxos HTTP legados           |        sim |
| `npm run test:vitest:e2e`  | Vitest + Supertest: Register, Login, Catch e List   |        sim |
| `npm run test:e2e`         | alias compatível para o E2E Vitest + Supertest       |        sim |
| `npm run test:ci`          | validações de qualidade e todas as suítes           |        sim |

Os testes unitários Vitest usam repositórios em memória e cobrem a captura abaixo do limite,
o limite de seis ativos, rejeição da sétima captura, liberação sem apagar o histórico
e nova captura após abrir uma vaga. Os testes HTTP seguros exercitam o Express sem
abrir uma porta de produção. A suíte E2E usa Supertest diretamente sobre `createApp`,
sem `listen`, e substitui o gateway externo por uma resposta determinística.

### PostgreSQL exclusivo para testes

Testes que escrevem no banco exigem `RUN_DB_TESTS=1` e uma `DATABASE_URL` cujo nome
seja exatamente `pokemon_manager_e4_test` (local descartável) ou
`pokemon_manager_ci` (GitHub Actions). A proteção valida a URL antes de qualquer
fixture e não imprime credenciais. Portanto, as URLs de desenvolvimento histórico
(`pokemon_manager_dev`) e Docker Compose (`pokemon_manager_compose`) são recusadas.

Cada execução usa UUID nos e-mails e nomes das fixtures. Em `finally`, remove somente
as capturas e treinadores cujos IDs foram criados pela própria suíte; não há reset,
remoção genérica, migração automática ou acesso a bancos históricos. Execute as
migrations somente depois de criar e conferir manualmente o banco descartável:

```powershell
$env:DATABASE_URL = 'postgresql://USUARIO:SENHA@HOST:5432/pokemon_manager_e4_test?schema=public'
$env:RUN_DB_TESTS = '1'
$env:NODE_ENV = 'test'
$env:JWT_SECRET = 'substitua-por-um-segredo-local-com-pelo-menos-32-caracteres'
$env:FRONTEND_URL = 'http://localhost:3000'
npx prisma migrate deploy
npm run test:integration
npm run test:e2e
```

### Integração contínua

`.github/workflows/ci.yml` roda em `push` e `pull_request`, com permissão apenas de
leitura de conteúdo. Ele usa Node 24 e PostgreSQL 16 efêmero, gera e valida o Prisma,
aplica migrations somente no banco `pokemon_manager_ci`, e executa lint, typecheck,
testes legados, Vitest unitário, integração, E2E Vitest + Supertest e build. Não há deploy, publicação, secrets
reais ou conexão com bancos locais. A confirmação de execução remota depende de
commit e push autorizados; o workflow não deve ser tratado como verde antes disso.

`npm run build` também regenera `swagger-output.json`.

## Entrega 4 — execução isolada com Docker Compose

O arquivo acadêmico é `docker-compose.yml`. O ambiente Compose é independente do desenvolvimento histórico: **não lê nem usa** a
`DATABASE_URL` do `.env` local ou o banco `pokemon_manager_dev`. Ele cria um
PostgreSQL 16 em volume Docker nomeado e a API só é publicada em `127.0.0.1`.

### Pré-requisitos

- Docker Desktop com Docker Compose v2, em execução;
- um arquivo de variáveis exclusivo, fora do repositório;
- nenhuma credencial real em arquivos versionados.

Copie [compose.env.example](compose.env.example) para um local externo ao projeto,
por exemplo `$env:USERPROFILE\pokemon-manager-compose.env`, e preencha valores novos
e fortes. `COMPOSE_DATABASE_URL` deve apontar para o host interno `db`, para o banco
`pokemon_manager_compose`, e conter a mesma senha (codificada para URL quando
necessário). `COMPOSE_JWT_SECRET` deve ter pelo menos 32 caracteres.

### Inicialização controlada

O primeiro `up --build` cria a imagem, a rede, o volume
`pokemon_manager_e4_postgres_data` e o banco isolado. O serviço `migrate` executa
`prisma migrate deploy` **apenas** usando `COMPOSE_DATABASE_URL`; somente execute
este comando após conferir o arquivo externo e autorizar essa migration no banco
Compose.

```powershell
$project = 'D:\faculdade\topico-especiais-engenharia-software\pokemon-manager-api'
$composeEnv = "$env:USERPROFILE\pokemon-manager-compose.env"
Set-Location -LiteralPath $project
docker compose --env-file $composeEnv up --build -d
docker compose --env-file $composeEnv ps
```

A API fica em `http://127.0.0.1:3333` por padrão e o Swagger em
`http://127.0.0.1:3333/api/docs`. A porta pode ser alterada com
`COMPOSE_API_PORT`. O PostgreSQL não expõe porta ao host; API e migration o acessam
pela rede interna no hostname `db`. A API também possui uma rede de saída separada
para o gateway externo, sem expor o banco.

### Diagnóstico e parada segura

```powershell
docker compose --env-file $composeEnv ps
docker compose --env-file $composeEnv logs --tail 100 migrate
docker compose --env-file $composeEnv logs --tail 100 api
curl.exe -i http://127.0.0.1:3333/api/docs
docker compose --env-file $composeEnv stop
```

`docker compose stop` preserva os contêineres e o volume. Não use
`docker compose down -v`, `docker volume prune` ou comandos de limpeza para este
projeto: eles podem apagar o banco Compose. A validação de persistência deve usar
somente registros temporários identificáveis e autorização prévia.

### Ambientes distintos

| Ambiente          | Banco                                      | Arquivo de variáveis                     |
| ----------------- | ------------------------------------------ | ---------------------------------------- |
| Local tradicional | `pokemon_manager_dev` histórico            | `.env` local, preservado                 |
| Docker Compose    | `pokemon_manager_compose` no volume Docker | arquivo externo passado com `--env-file` |
| Produção cloud    | PostgreSQL gerenciado no Neon             | variáveis de ambiente no Render          |

## Entrega 2 — Persistência e Integrações

A Entrega 2 adiciona persistência relacional com PostgreSQL e Prisma ORM, validação HTTP com Zod e integração opcional com a PokéAPI.

### Principais recursos

- PostgreSQL com Prisma ORM e migration versionada em `prisma/migrations/`;
- UUID gerado pelo backend no cadastro; o cliente não envia `id` no POST;
- atributos do cadastro: `name`, `type`, `hp`, `attack` e `defense`;
- dados complementares da PokéAPI: `spriteUrl`, `baseExperience`, `height` e `weight`, podendo ser nulos;
- tipos aceitos: `Fire`, `Water`, `Grass`, `Electric` e `Psychic`;
- validação de body, UUID e filtro por tipo com Zod;
- gateway Axios para a PokéAPI, com timeout de 3 segundos;
- gateway em memória com Pikachu, Charmander e Bulbasaur;
- `USE_EXTERNAL_API=false` seleciona o gateway em memória apenas para o cadastro no catálogo local. As consultas da Pokédex e as capturas de equipe utilizam a PokéAPI independentemente dessa variável; o armazenamento do catálogo permanece PostgreSQL via Prisma.

### Contratos HTTP — Entrega 2

`Trainer.id` (UUID) é a referência interna estável: é gerada pelo backend, persiste no PostgreSQL e é usada nas relações entre entidades. Os contratos oficiais para as operações novas de Captura e consulta de time usam esse identificador.

| Status                      | Método   | Endpoint                                                                      | Finalidade                                                 |
| --------------------------- | -------- | ----------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Oficial                     | `POST`   | `/api/v1/trainers/:trainerId/captures`                                        | capturar um Pokémon para o Treinador identificado por UUID |
| Oficial                     | `GET`    | `/api/v1/trainers/:trainerId/team`                                            | consultar as Capturas ativas pelo UUID do Treinador        |
| Existente                   | `POST`   | `/api/v1/trainers`                                                            | cadastrar Treinador e retornar seu UUID                    |
| Existente                   | `GET`    | `/api/v1/trainers`                                                            | listar Treinadores em ordem estável                        |
| Existente                   | `GET`    | `/api/v1/trainers/search?name={nome}`                                         | pesquisar Treinadores por trecho do nome                   |
| Compatibilidade transitória | `POST`   | `/api/v1/trainers/by-name/:trainerName/captures`                              | capturar por nome normalizado do Treinador                 |
| Compatibilidade transitória | `GET`    | `/api/v1/trainers/by-name/:trainerName/team`                                  | consultar Capturas ativas por nome normalizado             |
| Legado existente            | `GET`    | `/api/v1/trainers/by-name/:trainerName/captures`                              | consultar histórico completo, inclusive Capturas liberadas |
| Legado existente            | `PATCH`  | `/api/v1/trainers/by-name/:trainerName/captures/by-name/:pokemonName/release` | liberar uma Captura sem exclusão física                    |
| Existente                   | `GET`    | `/api/v1/pokedex/search?name={nome}`                                          | buscar um Pokémon na PokéAPI oficial                       |
| Existente                   | `GET`    | `/api/v1/pokemons`                                                            | listar o catálogo local; aceita `?type={tipo}`             |
| Existente                   | `GET`    | `/api/v1/pokemons/stats`                                                      | consultar estatísticas do catálogo                         |
| Existente                   | `GET`    | `/api/v1/pokemons/:id`                                                        | buscar um Pokémon local por UUID                           |
| Existente                   | `POST`   | `/api/v1/pokemons`                                                            | cadastrar Pokémon no catálogo local                        |
| Existente                   | `PUT`    | `/api/v1/pokemons/:id`                                                        | atualizar Pokémon do catálogo local                        |
| Existente                   | `DELETE` | `/api/v1/pokemons/:id`                                                        | excluir Pokémon do catálogo local                          |

As rotas transitórias por nome são preservadas por compatibilidade e reutilizam as mesmas regras de negócio das rotas oficiais por ID; elas não constituem uma política definitiva de autenticação. O nome do Treinador é único após `trim` e conversão para minúsculas. A mesma normalização é aplicada aos nomes recebidos nas rotas. Um Treinador não pode possuir duas Capturas **ativas** da mesma espécie: a unicidade no PostgreSQL é parcial para `trainerId + pokeApiId` quando `active = true`. Ao liberar uma Captura, o registro histórico é preservado e a espécie pode ser recapturada em novo UUID; a equipe exibe somente os registros ativos. Como o Prisma 6.19.3 não representa esse predicado no schema, o índice é mantido em migration SQL personalizada; não use sincronização automática para removê-lo e revise qualquer aviso de drift.

No estado histórico da Entrega 2, ainda não havia JWT, RBAC ou autenticação. O
comportamento atual da Entrega 3 está documentado no início deste README.

As respostas mantêm o formato `{ "success": true, "data": ... }`. Um histórico vazio retorna `data: []`; uma nova tentativa de Captura duplicada retorna `409`; treinador ou Pokémon inexistente retorna `404`; falha de acesso ou resposta inválida da PokéAPI retorna `503`.

Exemplo funcional com `Claudio` e `pikachu`:

```powershell
curl.exe -i -X POST http://localhost:3333/api/v1/trainers -H "content-type: application/json" -d '{"name":"Claudio","age":25,"city":"São Paulo","email":"claudio@example.com"}'
curl.exe -i -X POST http://localhost:3333/api/v1/trainers/by-name/Claudio/captures -H "content-type: application/json" -d '{"name":"pikachu"}'
curl.exe -i http://localhost:3333/api/v1/trainers/by-name/Claudio/team
curl.exe -i http://localhost:3333/api/v1/trainers/by-name/Claudio/captures
curl.exe -i -X PATCH http://localhost:3333/api/v1/trainers/by-name/Claudio/captures/by-name/pikachu/release
curl.exe -i -X PATCH http://localhost:3333/api/v1/trainers/by-name/Claudio/captures/by-name/pikachu/release
```

O snapshot completo retornado pela PokéAPI é preservado no histórico após a liberação. A mesma espécie pode ser recapturada após estar inativa, gerando novo registro e UUID; enquanto estiver ativa, a nova tentativa retorna conflito. O limite de seis Capturas ativas permanece válido e a equipe mostra somente Capturas ativas. Na rota legada de liberação por nome, uma Captura ativa é priorizada; sem uma ativa, a resposta idempotente retorna o registro histórico de menor UUID. O PostgreSQL continua sendo acessado por Prisma ORM, os corpos, parâmetros e queries são validados com Zod, e `USE_EXTERNAL_API=false` mantém o gateway offline do catálogo local disponível; as consultas da Pokédex e as capturas de equipe continuam utilizando a PokéAPI externa.

### Erros HTTP

As respostas de erro seguem o formato comum `status`, `message` e `details`:

- `400`: entrada inválida;
- `404`: Pokémon não encontrado;
- `409`: nome de Treinador, Captura ou limite de time em conflito;
- `503`: timeout, indisponibilidade ou resposta inválida da PokéAPI;
- `500`: falha inesperada, com mensagem segura para o cliente.

### Roteiro breve para apresentação

Com o banco local configurado, a API em execução e a documentação aberta em `http://localhost:3333/api/docs`:

1. Faça `POST /api/v1/pokemons` sem `id`, usando, por exemplo:

   ```json
   {
     "name": "Pikachu",
     "type": "Electric",
     "hp": 35,
     "attack": 55,
     "defense": 40
   }
   ```

2. Copie o UUID retornado e consulte `GET /api/v1/pokemons?type=Electric`, `GET /api/v1/pokemons/stats` e `GET /api/v1/pokemons/{id}`.
3. Execute `PUT /api/v1/pokemons/{id}` com os cinco atributos do cadastro.
4. Execute `DELETE /api/v1/pokemons/{id}` e confirme `204 No Content`; depois repita o GET por ID para demonstrar o `404`.
5. Para demonstrar validação, envie um tipo fora da lista ou um atributo não inteiro/positivo e observe o `400`.

Os exemplos acima não incluem UUIDs de teste e devem ser executados somente em ambiente local configurado.

### Configuração e comandos

Use `.env.example` como referência e crie um `.env` local sem versioná-lo. Configure uma `DATABASE_URL` apontando para um PostgreSQL local dedicado. Os comandos disponíveis são:

```powershell
npm install
npx prisma validate
npx prisma migrate dev --name create-pokemons-table
npm run dev
npm run swagger
npm run build
npm run lint
npm test
```

O Swagger fica disponível em `/api/docs`. O modo `USE_EXTERNAL_API=false` não elimina a necessidade de PostgreSQL.

### Verificações locais registradas

No ambiente local do responsável pelo projeto foram registrados:

- migration inicial aplicada ao banco local de desenvolvimento, sem expor URL, senha ou registros;
- CRUD demonstrado pelo Swagger, com dados preservados após reinício da API;
- filtro por tipo, estatísticas, consulta por ID, atualização e exclusão com `204`;
- consulta posterior à exclusão retornando recurso não encontrado;
- gateway offline selecionado com `USE_EXTERNAL_API=false`;
- timeout da PokéAPI simulado com resposta `503`, com timeout restaurado para 3000 ms e gateway offline novamente selecionado;
- `npm test` aprovado, `npm run swagger` e `npm run build` concluídos;
- lint aprovado após os ajustes locais de formatação.

Esses resultados são registros do ambiente local e não representam uma configuração pública ou compartilhada do banco.

## Entrega 1 — Arquitetura, Contrato REST e Documentação Interativa

A primeira entrega consolida uma API REST para gerenciamento de um catálogo de Pokémon utilizando **TypeScript**, **Express**, **Clean Architecture**, repositório **In-Memory** e documentação interativa com **OpenAPI 3.0 / Swagger UI**.

---

## 1. Evolução do projeto nas Aulas 1 a 5

O código atual é resultado da evolução dos meus estudos no passar das aulas. É importante informar que algumas implementações intermediárias foram ajustadas ou substituídas à media que novos conceitos foram apresentandas pelo professor em aula ou em seu material didático.

### Aula 1 — Preparação do projeto e arquitetura

A primeira aula estabeleceu a base do projeto:

- Node.js e npm;
- TypeScript em modo estrito;
- execução durante o desenvolvimento com `tsx`;
- ESLint e Prettier;
- estrutura inicial inspirada em Clean Architecture;
- separação entre `domain`, `application`, `infrastructure` e `main`.

### Aula 2 — TypeScript, tipos e contratos

A segunda aula aprofundou recursos do TypeScript e a diferença entre JavaScript executado em runtime e os tipos verificados durante o desenvolvimento/compilação.

Foram trabalhados `interface`, `enum`, Union Types, DTOs e contratos de repositório. Modelos intermediários, como `Rarity`, `nickname` e DTO de Trainer, tiveram finalidade pedagógica e não participam do fluxo principal atual do CRUD de Pokémon.

### Aula 3 — HTTP, REST e Express

A terceira aula introduziu:

- requisição e resposta HTTP;
- aplicação stateless;
- JSON;
- Express;
- verbos `GET`, `POST`, `PUT` e `DELETE`;
- códigos HTTP;
- route params;
- query strings;
- endpoint de estatísticas.

O endpoint `/stats`, criado nessa etapa, foi preservado e migrado para a arquitetura consolidada na Aula 4.

### Aula 4 — Clean Architecture aplicada ao CRUD

A quarta aula consolidou:

- entidade `Pokemon` no domínio;
- `IPokemonRepository` como contrato;
- `InMemoryPokemonRepository` como implementação concreta;
- Use Cases para as operações da aplicação;
- `PokemonController` para traduzir HTTP para casos de uso;
- Routes responsáveis pelo mapeamento dos endpoints;
- `main` como ponto de composição das dependências.

O CRUD passou a funcionar sem que os casos de uso conheçam Express ou a implementação concreta do armazenamento.

### Aula 5 — OpenAPI 3.0, Swagger UI e documentação interativa

A quinta aula acrescentou documentação executável ao contrato REST já existente.

```text
Routes + anotações #swagger.*
            ↓
      swagger-autogen
            ↓
    swagger-output.json
            ↓
       Swagger UI
            ↓
        /api/docs
            ↓
        Try it out
            ↓
       mesma API REST
```

A Aula 5 não criou uma segunda API e não substituiu o CRUD anterior. O Swagger UI passou a funcionar como **outro cliente HTTP**, permitindo visualizar e executar o mesmo contrato já testado anteriormente pelo terminal.

---

## 2. Estrutura principal do projeto

```text
src/
├── domain/
│   ├── entities/
│   │   └── pokemon.ts
│   ├── errors/
│   │   └── resource-not-found-error.ts
│   └── repositories/
│       └── pokemon-repository.ts
│
├── application/
│   ├── dtos/
│   │   └── pokemon-dto.ts
│   └── use-cases/
│       ├── create-pokemon.ts
│       ├── delete-pokemon.ts
│       ├── get-pokemon-by-id.ts
│       ├── get-pokemon-stats.ts
│       ├── list-pokemons.ts
│       └── update-pokemon.ts
│
├── infrastructure/
│   ├── database/
│   │   └── in-memory/
│   │       └── in-memory-pokemon-repository.ts
│   └── http/
│       ├── controllers/
│       │   └── pokemon-controller.ts
│       └── routes/
│           └── pokemon-routes.ts
│
└── main/
    ├── config/
    │   ├── swagger-generator.ts
    │   ├── swagger-output.json
    │   └── swagger.ts
    ├── factories/
    │   └── make-pokemon-controller.ts
    └── server.ts
```

Fluxo principal da aplicação:

```text
Cliente HTTP
    ↓
Express / Routes
    ↓
PokemonController
    ↓
Use Cases
    ↓
IPokemonRepository
    ↑
InMemoryPokemonRepository
```

O `main` funciona como ponto de composição: cria o Controller por meio da factory, registra as rotas e configura o Swagger UI.

---

## 3. Classe, interface, entidade e instância

### Interface

Uma interface descreve uma estrutura ou contrato.

```ts
export interface IPokemonRepository {
  findAll(): Promise<Pokemon[]>;
  findByType(type: string): Promise<Pokemon[]>;
  findById(id: string): Promise<Pokemon | null>;
  create(pokemon: Pokemon): Promise<void>;
  update(pokemon: Pokemon): Promise<void>;
  delete(id: string): Promise<void>;
}
```

### Classe

`Pokemon` é uma classe porque contém atributos, construtor, métodos e regras de implementação.

### Entidade

`Pokemon` também representa uma entidade de domínio porque corresponde a um conceito importante para a aplicação e possui identidade própria por meio de `id`.

### Instância

```ts
const pokemon = new Pokemon(input);
```

Nesse ponto é criada uma instância concreta da classe que representa a entidade `Pokemon`.

---

## 4. Encapsulamento da entidade `Pokemon`

A entidade mantém seus atributos mutáveis privados:

```ts
private _name: string;
private _type: PokemonType;
private _hp: number;
private _attack: number;
private _defense: number;
```

A leitura ocorre por getters públicos. A alteração conjunta do estado acontece pelo método `update()`.

Antes de modificar qualquer atributo, o método valida todos os novos valores:

```text
novos dados
    ↓
valida todos os valores
    ↓
┌────────────────┬────────────────┐
│ algum inválido │ todos válidos  │
│ lança Error    │ altera estado  │
│ nada é alterado│ por completo   │
└────────────────┴────────────────┘
```

Essa decisão foi importante porque a bateria manual encontrou uma versão anterior que podia deixar atualização parcial quando uma validação falhava.

### Evidência 07 — Atualização e encapsulamento

A validação inicial mostrou um `PUT` válido, um `PUT` inválido e a consulta posterior confirmando que o último estado válido foi preservado. Na Aula 5, o mesmo comportamento foi revalidado pelo Swagger UI.

| Validação inicial                                                                                             | Revalidação pela Aula 5                                                                          |
| ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| ![Evidência 07 - Atualização e encapsulamento](img/evidencia-07-Atualizacao-e-encapsulamento-da-entidade.png) | ![Evidência 07 - Swagger](img/evidencia-07-Atualizacao-e-encapsulamento-da-entidade-swagger.png) |

---

## 5. Contrato e inversão de dependência

O domínio define o contrato:

```ts
export interface IPokemonRepository {
  findAll(): Promise<Pokemon[]>;
  findByType(type: string): Promise<Pokemon[]>;
  findById(id: string): Promise<Pokemon | null>;
  create(pokemon: Pokemon): Promise<void>;
  update(pokemon: Pokemon): Promise<void>;
  delete(id: string): Promise<void>;
}
```

A implementação concreta fica na Infrastructure:

```ts
export class InMemoryPokemonRepository implements IPokemonRepository {
  // armazenamento em memória
}
```

Os Use Cases dependem da interface, e não da implementação concreta:

```text
Use Case
   ↓
IPokemonRepository
   ↑
InMemoryPokemonRepository
```

O caso de uso sabe **o que** um repositório precisa fazer, mas não precisa saber **como** os dados são armazenados.

---

## 6. Separação de responsabilidades

| Parte                       | Responsabilidade                                                                   |
| --------------------------- | ---------------------------------------------------------------------------------- |
| `Pokemon`                   | representar a entidade e proteger suas regras de estado                            |
| Use Cases                   | executar as ações da aplicação                                                     |
| `IPokemonRepository`        | definir o contrato de armazenamento                                                |
| `InMemoryPokemonRepository` | armazenar e recuperar dados em memória                                             |
| `PokemonController`         | traduzir requisição HTTP para Use Case e resultado para resposta HTTP              |
| Routes                      | associar verbo + endpoint ao método do Controller e registrar metadados do Swagger |
| Main / Factory              | criar e conectar as dependências                                                   |
| Swagger config              | gerar e disponibilizar a documentação OpenAPI                                      |

Uma pergunta prática ajuda a identificar responsabilidades:

> Se esta regra mudar, qual parte deveria precisar mudar?

Exemplos:

- regra de HP → `Pokemon`;
- forma de armazenamento → repositório concreto;
- URL → Routes;
- tradução para HTTP → Controller;
- descrição do contrato → anotações Swagger/configuração OpenAPI.

---

## 7. Controller, Routes e Express

O Express recebe e responde requisições HTTP.

```ts
const app = express();
app.use(express.json());
```

`express.json()` interpreta o JSON recebido e disponibiliza o conteúdo em `req.body`.

```text
Cliente
  ↓ HTTP
Express
  ↓
Route
  ↓
Controller
  ↓
Use Case
  ↓
Repository
```

O Use Case não conhece `Request`, `Response`, `res.status()` ou qualquer outro recurso do Express. A tradução para HTTP pertence ao Controller.

### Evidência 02 — Inicialização da API

A aplicação foi iniciada com `tsx watch` e ficou disponível na porta `3333`.

![Evidência 02 - Inicialização da API](img/evidencia-02-Inicializacao-da-API.png)

Na Aula 5, o servidor passou a disponibilizar também:

```text
http://localhost:3333/api/docs
```

---

## 8. Params, Query e Body

### Route Params

```http
GET /api/v1/pokemons/25
```

```ts
req.params.id;
```

### Query String

```http
GET /api/v1/pokemons?type=Fire
```

```ts
req.query.type;
```

### Body JSON

```json
{
  "id": "25",
  "name": "Pikachu",
  "type": "Electric",
  "hp": 35,
  "attack": 55,
  "defense": 40
}
```

O `PUT` combina as duas formas:

```text
PUT /api/v1/pokemons/25
                      ↑ params

+ JSON no body
```

### Evidência 08 — Filtro por tipo e estatísticas

A consulta `?type=Fire` retornou apenas o Pokémon correspondente ao filtro. O endpoint `/stats` refletiu a distribuição por tipo. Na Aula 5, o campo `type` passou a aparecer como parâmetro de consulta diretamente no Swagger UI.

| Validação inicial                                                                                        | Revalidação pela Aula 5                                                                            |
| -------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| ![Evidência 08 - Filtro e estatísticas](img/evidencia-08-Filtro-por-tipo-e-estatisticas-do-catalogo.png) | ![Evidência 08 - Swagger](img/evidencia-08-Filtro-por-tipo-e-estatisticas-do-catalogo-swagger.png) |

---

## 9. TypeScript e validação em runtime

Os DTOs tipam o formato esperado pelo código TypeScript:

```ts
export interface CreatePokemonDTO {
  id: string;
  name: string;
  type: PokemonType;
  hp: number;
  attack: number;
  defense: number;
}
```

Essa tipagem ajuda o programador e o compilador, mas não impede um cliente HTTP de enviar dados incorretos.

```text
Controller
"A entrada possui a estrutura básica esperada?"
       ↓
Use Case
"A operação pode ser realizada?"
       ↓
Pokemon
"O estado da entidade é válido?"
```

Exemplo:

```text
hp = "78"
→ problema de tipo na entrada HTTP

hp = -78
→ número recebido corretamente
→ viola regra da entidade
```

### Evidência 06 — Validação de entrada e regras de domínio

Na Aula 5 foi registrada uma resposta representativa pelo Swagger mostrando a rejeição de `hp` com tipo incorreto. O caso de HP negativo também foi reexecutado, mas não ganhou uma segunda captura para evitar repetição visual.

| Validação inicial                                                                          | Revalidação pela Aula 5                                                                          |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| ![Evidência 06 - Validação](img/evidencia-06-Validação-de-entrada-e-regras-de-dominio.png) | ![Evidência 06 - Swagger](img/evidencia-06-Validação-de-entrada-e-regras-de-dominio-swagger.png) |

---

## 10. Repositório In-Memory

O repositório atual utiliza um array:

```ts
private pokemons: Pokemon[] = [];
```

A factory mantém uma única instância durante a execução da aplicação:

```ts
const pokemonRepository = new InMemoryPokemonRepository();
```

```text
POST Pikachu
    ↓
Pokemon[] contém Pikachu
    ↓
GET /25 encontra Pikachu
```

### Evidência 04 — Criação, consulta e estado compartilhado em memória

A bateria inicial cadastrou o Pikachu e confirmou que ele permaneceu disponível durante a mesma execução do servidor. Na Aula 5, o mesmo fluxo foi executado pelo `Try it out` do Swagger UI.

| Validação inicial                                                                                     | Revalidação pela Aula 5                                                                            |
| ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| ![Evidência 04 - Criação e consulta](img/evidencia-04-Criacao-consulta-e-persistencia-em-memoria.png) | ![Evidência 04 - Swagger](img/evidencia-04-Criacao-consulta-e-persistencia-em-memoria-swagger.png) |

Os dados, porém, não são persistidos permanentemente:

```text
processo ativo
→ dados permanecem em memória

servidor reiniciado
→ nova memória
→ catálogo vazio
```

### Evidência 11 — Comportamento do repositório In-Memory

A listagem foi consultada antes do reinício do servidor e novamente após o reinício. A segunda consulta retornou `[]`, confirmando que o armazenamento existe somente na memória do processo.

| Validação inicial                                                                        | Revalidação pela Aula 5                                                                        |
| ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| ![Evidência 11 - In-Memory](img/evidencia-11-Comportamento-do-repositorio-In-Memory.png) | ![Evidência 11 - Swagger](img/evidencia-11-Comportamento-do-repositorio-In-Memory-swagger.png) |

### Stateless não significa ausência de armazenamento

HTTP stateless significa que cada requisição deve conter as informações necessárias para ser compreendida. Isso não impede que o servidor mantenha dados.

```text
HTTP stateless
≠
servidor sem armazenamento
```

---

## 11. Contrato REST da Entrega 1

Base URL:

```text
http://localhost:3333/api/v1/pokemons
```

| Método   | Endpoint                     | Finalidade               | Sucesso |    Erros principais |
| -------- | ---------------------------- | ------------------------ | ------: | ------------------: |
| `GET`    | `/api/v1/pokemons`           | listar todos             |   `200` |                   — |
| `GET`    | `/api/v1/pokemons?type=Fire` | filtrar por tipo         |   `200` |                   — |
| `GET`    | `/api/v1/pokemons/stats`     | estatísticas do catálogo |   `200` |                   — |
| `GET`    | `/api/v1/pokemons/:id`       | buscar por ID            |   `200` |        `404`, `500` |
| `POST`   | `/api/v1/pokemons`           | cadastrar                |   `201` |        `400`, `500` |
| `PUT`    | `/api/v1/pokemons/:id`       | atualizar                |   `200` | `400`, `404`, `500` |
| `DELETE` | `/api/v1/pokemons/:id`       | excluir                  |   `204` |        `404`, `500` |

### Evidência 03 — Estado inicial e `/stats`

Com o catálogo vazio, a listagem retornou `[]` e `/stats` retornou total igual a zero. O mesmo cenário foi reexecutado pelo Swagger UI na Aula 5, sem necessidade de uma nova captura específica.

![Evidência 03 - Estado inicial e estatísticas](img/evidencia-03-Estado-inicial-e-endpoint-de-estatísticas.png)

### Evidência 05 — Rejeição de Pokémon duplicado

Uma segunda tentativa de cadastrar o mesmo ID retornou `400 Bad Request`, e o total do catálogo permaneceu inalterado. O comportamento foi revalidado pelo Swagger UI.

| Validação inicial                                                                 | Revalidação pela Aula 5                                                               |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| ![Evidência 05 - Duplicidade](img/evidencia-05-Rejeicao-de-Pokemon-duplicado.png) | ![Evidência 05 - Swagger](img/evidencia-05-Rejeicao-de-Pokemon-duplicado-swagger.png) |

### Evidência 09 — Recurso inexistente e `404`

GET, PUT e DELETE para um ID inexistente retornaram `404 Not Found`. Na revalidação da Aula 5, o Swagger confirmou a mesma tradução de `ResourceNotFoundError` para HTTP `404`.

| Validação inicial                                                                     | Revalidação pela Aula 5                                                                           |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| ![Evidência 09 - 404](<img/evidencia-09-Tratamento-de-recurso-inexistente-(404).png>) | ![Evidência 09 - Swagger](<img/evidencia-09-Tratamento-de-recurso-inexistente-(404)-swagger.png>) |

### Evidência 10 — Exclusão e atualização do catálogo

O DELETE de um Pokémon existente retornou `204 No Content`. A consulta posterior retornou `404`, e `/stats` passou a refletir a remoção.

| Validação inicial                                                                   | Revalidação pela Aula 5                                                                    |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| ![Evidência 10 - Exclusão](img/evidencia-10-Exclusao-e-atualizacao-do-catalogo.png) | ![Evidência 10 - Swagger](img/evidencia-10-Exclusao-e-atualizacao-do-catalogo-swagger.png) |

---

## 12. OpenAPI 3.0, Swagger UI e swagger-autogen

Os três nomes estão relacionados, mas não significam a mesma coisa.

| Elemento            | Papel no projeto                                                            |
| ------------------- | --------------------------------------------------------------------------- |
| **OpenAPI 3.0**     | especificação que descreve o contrato da API                                |
| **swagger-autogen** | analisa rotas e comentários e gera o arquivo OpenAPI                        |
| **Swagger UI**      | apresenta o contrato em uma interface visual e permite executar requisições |

### Arquivos adicionados na Aula 5

```text
src/main/config/
├── swagger-generator.ts
├── swagger-output.json
└── swagger.ts
```

### `swagger-generator.ts`

Define informações gerais, schemas reutilizáveis e os arquivos que devem ser analisados pelo `swagger-autogen`.

No projeto, o endereço-base usado pelo contrato é:

```text
http://localhost:3333/api/v1/pokemons
```

As rotas do `Router` são relativas:

```text
/
/stats
/{id}
```

O OpenAPI combina o servidor-base com cada `path` para formar as URLs chamadas pelo Swagger UI.

### Anotações `#swagger.*`

As rotas foram enriquecidas com metadados como:

```text
#swagger.tags
#swagger.summary
#swagger.description
#swagger.parameters
#swagger.requestBody
#swagger.responses
```

Esses comentários não executam regra de negócio. Eles descrevem o contrato para que a documentação deixe de ser apenas uma lista genérica de endpoints.

### `swagger-output.json`

É o arquivo OpenAPI gerado automaticamente.

```text
pokemon-routes.ts + swagger-generator.ts
                ↓
          npm run swagger
                ↓
        swagger-output.json
```

Esse JSON **não deve ser editado manualmente** no fluxo normal, porque será sobrescrito quando o gerador for executado novamente.

### `swagger.ts`

Lê o contrato gerado e registra o Swagger UI no Express:

```text
http://localhost:3333/api/docs
```

### Swagger UI como cliente

```text
PowerShell / curl.exe ─┐
                      ├→ mesma API REST
Swagger UI / Try it out┘
```

A reexecução das evidências confirmou que acrescentar a documentação interativa não alterou o comportamento funcional já validado nas Aulas anteriores.

---

## 13. Exemplos de uso pelo terminal

O Swagger UI passou a oferecer uma segunda forma de executar o contrato, mas os comandos de terminal continuam válidos.

### Listar

```powershell
curl.exe -i http://localhost:3333/api/v1/pokemons
```

### Buscar por ID

```powershell
curl.exe -i http://localhost:3333/api/v1/pokemons/25
```

### Filtrar por tipo

```powershell
curl.exe -i "http://localhost:3333/api/v1/pokemons?type=Electric"
```

### Estatísticas

```powershell
curl.exe -i http://localhost:3333/api/v1/pokemons/stats
```

### Criar

```powershell
curl.exe -i -X POST http://localhost:3333/api/v1/pokemons `
  -H "Content-Type: application/json" `
  -d '{"id":"25","name":"Pikachu","type":"Electric","hp":35,"attack":55,"defense":40}'
```

### Atualizar

```powershell
curl.exe -i -X PUT http://localhost:3333/api/v1/pokemons/25 `
  -H "Content-Type: application/json" `
  -d '{"name":"Pikachu Atualizado","type":"Electric","hp":45,"attack":65,"defense":50}'
```

### Excluir

```powershell
curl.exe -i -X DELETE http://localhost:3333/api/v1/pokemons/25
```

---

## 14. Como executar o projeto

Instale as dependências:

```powershell
npm install
```

Gere ou atualize a documentação OpenAPI:

```powershell
npm run swagger
```

Execute a análise estática:

```powershell
npm run lint
```

Compile o TypeScript:

```powershell
npm run build
```

### Evidência 01 — Swagger, Lint e Build

O estado final do código passou pela geração da documentação, pelo ESLint e pela compilação TypeScript sem erros.

![Evidência 01 - Lint e Build](img/evidencia-01-Lint-e-Build.png)

Inicie o servidor de desenvolvimento:

```powershell
npm run dev
```

No estado atual, `npm run dev` executa primeiro a geração do Swagger e depois inicia o servidor com `tsx watch`.

```text
npm run dev
     ↓
npm run swagger
     ↓
swagger-output.json atualizado
     ↓
tsx watch src/main/server.ts
```

API:

```text
http://localhost:3333/api/v1/pokemons
```

Documentação interativa:

```text
http://localhost:3333/api/docs
```

---

## 15. Ferramentas utilizadas nesta etapa

| Ferramenta      | Papel no projeto                                        |
| --------------- | ------------------------------------------------------- |
| Node.js         | ambiente de execução JavaScript                         |
| npm             | gerenciamento de dependências e scripts                 |
| npx             | execução direta de ferramentas instaladas no projeto    |
| TypeScript      | tipagem estática e compilação                           |
| tsx             | execução do TypeScript durante o desenvolvimento        |
| Express         | camada HTTP da API                                      |
| ESLint          | análise de qualidade e regras de código                 |
| Prettier        | padronização de formatação                              |
| OpenAPI 3.0     | especificação do contrato da API                        |
| swagger-autogen | geração automatizada do arquivo OpenAPI                 |
| Swagger UI      | documentação visual e execução interativa dos endpoints |
| Git / GitHub    | versionamento e armazenamento do repositório            |

---

## 16. Conclusão da Entrega 1

A evolução até a Aula 5 consolidou quatro resultados principais:

- **arquitetura em camadas aplicada**, com Domain, Application, Infrastructure e Main exercendo responsabilidades distintas;
- **contrato REST funcional**, incluindo CRUD, filtro por tipo, estatísticas e tratamento de erros;
- **comportamento validado manualmente**, incluindo regras de domínio, encapsulamento, códigos HTTP e características do repositório In-Memory;
- **contrato documentado com OpenAPI 3.0 e Swagger UI**, permitindo visualizar e executar os mesmos endpoints em `/api/docs`.

A principal evolução da Aula 5 pode ser resumida assim:

```text
Aulas 1 a 4
API implementada e testada
        ↓
Aula 5
contrato descrito pelo OpenAPI
        ↓
Swagger UI
contrato visível e executável
        ↓
reexecução dos mesmos cenários
        ↓
comportamento anterior preservado
```

O projeto encerra esta etapa com uma base coerente com os conteúdos estudados nas Aulas 1 a 5 e preparada para evoluir nas próximas entregas sem antecipar tecnologias que ainda não pertencem ao escopo atual.
