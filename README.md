# PokéManager API

API REST em Node.js, TypeScript e Express, com PostgreSQL/Prisma, autenticação JWT, controle de acesso por papéis (RBAC), integração com PokéAPI e documentação Swagger. Projeto desenvolvido na UFF para a disciplina Tópicos Especiais em Engenharia de Software.

**Aluno:** Claudio R Nunes  
**Curso:** Ciência da Computação

## Demonstração e publicação

A versão de demonstração acadêmica está publicada em HTTPS:

- **API:** https://pokemon-manager-api-7vgx.onrender.com
- **Swagger UI:** https://pokemon-manager-api-7vgx.onrender.com/api/docs
- **Health check:** https://pokemon-manager-api-7vgx.onrender.com/health
- **CI:** [GitHub Actions](https://github.com/ClaudioRodriguesNunes/pokemon-manager-api/actions/workflows/ci.yml)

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

## Autenticação, autorização e segurança

A aplicação oferece cadastro autenticável, senha com bcrypt, JWT Bearer, refresh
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
aplicados pela API. Refresh e logout não possuem endpoints nesta versão.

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

`npm test` executa testes isolados (`node:test`) e a suíte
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

## Execução isolada com Docker Compose

O arquivo de orquestração é `docker-compose.yml`. O ambiente Compose é independente do ambiente de desenvolvimento local: **não lê nem usa** a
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
$composeEnv = "$env:USERPROFILE\pokemon-manager-compose.env"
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

## Funcionalidades e contratos HTTP

O catálogo de Pokémon, os treinadores, as capturas e as sessões são persistidos em PostgreSQL. O Prisma gerencia o acesso ao banco e as migrations versionadas; o Zod valida os dados recebidos. O catálogo pode usar um gateway simulado (`USE_EXTERNAL_API=false`), enquanto a Pokédex e as capturas consultam a PokéAPI externa.

### Rotas principais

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

### Captura, liberação e recaptura

As rotas transitórias por nome são preservadas por compatibilidade e reutilizam as mesmas regras de negócio das rotas oficiais por ID; elas não constituem uma política definitiva de autenticação. O nome do Treinador é único após `trim` e conversão para minúsculas. A mesma normalização é aplicada aos nomes recebidos nas rotas. Um Treinador não pode possuir duas Capturas **ativas** da mesma espécie: a unicidade no PostgreSQL é parcial para `trainerId + pokeApiId` quando `active = true`. Ao liberar uma Captura, o registro histórico é preservado e a espécie pode ser recapturada em novo UUID; a equipe exibe somente os registros ativos. Como o Prisma 6.19.3 não representa esse predicado no schema, o índice é mantido em migration SQL personalizada; não use sincronização automática para removê-lo e revise qualquer aviso de drift.

As mutações de capturas exigem autenticação e verificação de propriedade, conforme descrito na seção de segurança. Para capturas autenticadas, prefira `POST /api/v1/me/team/catch` e `DELETE /api/v1/me/team/:captureId`. O limite é de seis capturas ativas por treinador.

As respostas mantêm o formato `{ "success": true, "data": ... }`. Um histórico vazio retorna `data: []`; uma nova tentativa de Captura duplicada retorna `409`; treinador ou Pokémon inexistente retorna `404`; falha de acesso ou resposta inválida da PokéAPI retorna `503`.

### Erros HTTP

As respostas de erro seguem o formato comum `status`, `message` e `details`:

- `400`: entrada inválida;
- `404`: Pokémon não encontrado;
- `409`: nome de Treinador, Captura ou limite de time em conflito;
- `503`: timeout, indisponibilidade ou resposta inválida da PokéAPI;
- `500`: falha inesperada, com mensagem segura para o cliente.

## Histórico acadêmico

Os relatórios de diagnóstico, implementação, validação e publicação (P01–P05), as evidências visuais das aulas, o README anterior e os scripts temporários de auditoria foram preservados na [branch de arquivo histórico](https://github.com/ClaudioRodriguesNunes/pokemon-manager-api/tree/archive/uff-es2-pre-limpeza-20261203). Essa branch registra o estado anterior à limpeza; não deve ser usada para novas publicações. O histórico de commits de `main` também permanece disponível.
