# P03 — Validação PostgreSQL isolada da correção de recaptura

Data de preparação: 03/12/2026 (America/Sao_Paulo).

## Estado desta validação

**P03 APROVADA — VALIDAÇÃO POSTGRESQL ISOLADA CONCLUÍDA**

A preparação no Codex não iniciou migration, teste PostgreSQL ou contêiner. A execução posterior, feita externamente pelo responsável, foi concluída com êxito no contêiner temporário documentado neste relatório. Não houve acesso a Neon/Render, commit, push ou deploy.

## Execução externa 1 — interrompida antes da validação

Em 03/12/2026, o responsável confirmou Docker Desktop funcional, imagem local `postgres:16-alpine` (PostgreSQL 16.16) e iniciou o script. O contêiner exclusivo foi criado na porta dinâmica local, respondeu a `pg_isready` e foi removido pelo `finally` após a falha.

A cópia das quatro migrations anteriores foi aplicada segundo o Prisma, mas a preparação do histórico falhou com `relation "trainers" does not exist`. A causa foi reproduzida sem banco: em PowerShell, `"$databaseName?schema=public"` interpreta `?schema` como continuação do nome da variável e produzia uma URL cujo caminho era `=public`. O próprio output confirma que o host continuou `127.0.0.1:60348`, isto é, o contêiner efêmero criado pelo script; não há indício de acesso a Neon, Render ou banco operacional. O contêiner foi removido no `finally`.

Portanto, não houve inserção de fixture no banco autorizado, aplicação da migration P02, verificação de índices nem execução de testes PostgreSQL.

Correção aplicada: a URL agora usa `${databaseName}?schema=public`, que preserva o nome autorizado. O script também executa os comandos Prisma com diretório de trabalho na cópia temporária de migrations; assim, o `.env` do projeto não é descoberto para essa etapa e o `DATABASE_URL` mantido apenas em memória aponta para o contêiner confirmado. A sintaxe PowerShell foi revalidada; a reexecução externa é necessária.

## Execução externa 2 — resultado parcial válido, interrompida na asserção SQL

Em 03/12/2026, com um novo contêiner local na porta dinâmica `61744`, as quatro migrations anteriores, a fixture histórica e a migration `20261203000000_allow_recapture_after_release` foram aplicadas com sucesso. `prisma migrate status` retornou que o schema estava atualizado.

As consultas de catálogo retornaram as evidências abaixo:

- `captures_trainerId_active_idx` existe;
- `captures_trainerId_pokeApiId_active_key` existe como `CREATE UNIQUE INDEX` sobre `("trainerId", "pokeApiId") WHERE (active = true)`;
- o índice parcial foi reportado como `indisunique=true` e `indisvalid=true`;
- o índice global antigo não foi retornado na lista de índices esperados.

A execução parou antes da prova de transição e das suítes porque o script enviou `DO \$\$` ao PostgreSQL, que rejeitou a barra invertida. O contêiner foi removido e os logs foram preservados. Correção aplicada: os delimitadores de bloco agora são emitidos como `DO $$` por escape PowerShell com crase; a expansão e a sintaxe do script foram verificadas localmente. É necessária nova execução externa para concluir a prova de histórico, integração e E2E.

## Execução externa 3 — resultado parcial válido, interrompida na última asserção da transição

Em 03/12/2026, em novo contêiner local na porta dinâmica `52955`, foram novamente aprovados: aplicação das migrations anteriores, inserção da fixture histórica, aplicação da migration P02, status atualizado, presença/validade/unicidade/predicado do índice parcial e ausência do índice global antigo.

A preparação da prova de transição inseriu duas linhas históricas inativas e uma linha ativa para a mesma espécie/treinador; a consulta retornou `3`. A última asserção não chegou ao PostgreSQL porque identificadores entre aspas duplas foram escritos com barras invertidas em uma string PowerShell delimitada por aspas duplas, causando erro de associação de parâmetro em `Invoke-Psql`.

Correção aplicada: a asserção usa agora string PowerShell de aspas simples, com aspas SQL preservadas e literais SQL escapados corretamente. Sintaxe e expansão da string foram verificadas sem banco. Integração e E2E continuam pendentes de nova execução externa.

## Execução externa 4 — aprovada

Execução: 03/12/2026, das 20:40:30 às 20:40:46 (America/Sao_Paulo). Logs: `P03-LOGS-20261203-204030`.

### Ambiente e isolamento

- Docker Engine 29.9.3 e imagem local `postgres:16-alpine` foram confirmados.
- A imagem identifica PostgreSQL 16.16.
- O script criou o contêiner exclusivo em `127.0.0.1:63611`, usando o banco autorizado `pokemon_manager_e4_test`, e o removeu ao final.
- Não foram gravadas credenciais nos logs. `DATABASE_URL` e `RUN_DB_TESTS=1` permaneceram restritos ao processo da validação e seus filhos.

### Migrations e estrutura

- As quatro migrations anteriores foram aplicadas na cópia temporária; a fixture histórica foi inserida.
- A migration `20261203000000_allow_recapture_after_release` foi aplicada com sucesso.
- `prisma migrate status` retornou `Database schema is up to date!` com cinco migrations.
- `captures_trainerId_pokeApiId_active_key` foi confirmado como índice único, válido e parcial: `WHERE (active = true)`.
- `captures_trainerId_pokeApiId_key` não foi retornado na inspeção e a asserção estrutural foi aprovada.
- `captures_trainerId_active_idx` permanece presente para consultas por treinador/estado ativo.

### Transição e comportamento

A prova de transição preservou uma captura histórica inativa e inseriu mais uma inativa e uma ativa para a mesma espécie/treinador. A contagem retornou `3`, e a asserção confirmou exatamente uma captura ativa. Isso comprova a recaptura com histórico preservado no PostgreSQL temporário.

### Testes PostgreSQL

| Comando | Resultado |
| --- | --- |
| `npm run test:integration` | Aprovado: 2 testes, 0 falhas, incluindo fluxos de autenticação/autorização e persistência/concorrência/capacidade de capturas. |
| `npm run test:e2e` | Aprovado: 1 arquivo e 1 teste Vitest, 0 falhas; endpoints autenticados de registro, login, captura e consulta foram exercitados. |

Os cenários de recaptura, duplicidade ativa, liberação lógica, UUID novo, histórico, time ativo, limite de seis, concorrência, treinadores distintos e conflitos de unicidade são cobertos pela migration, prova de transição e suíte de integração aprovada. A compatibilidade HTTP autenticada foi confirmada pela integração HTTP e E2E aprovadas.

### Falhas encontradas e correções realizadas

As três execuções preliminares falharam somente no script de validação, antes das suítes: interpolação da URL, delimitador `$$` e aspas da última asserção SQL. Todas foram corrigidas no script. A quarta execução completou todos os estágios com código consolidado `0`.

## Estado final do Git

O estado final mantém as alterações P02/P03 sem commit. Além dos arquivos P02 modificados e não rastreados, foram preservados os quatro diretórios de logs P03 e os artefatos P03 criados. Não houve commit, push, deploy, alteração global de Git/Docker/PostgreSQL, acesso a Neon/Render ou operação contra banco operacional.

## Conclusão

A validação local isolada da correção de recaptura está **aprovada** para o conjunto executado: migration real, estrutura de índices, transição de histórico, integração PostgreSQL e E2E autenticado. Isto não autoriza, por si só, aplicação em Neon/Render ou produção; esses ambientes continuam fora do escopo desta P03.

## Estado inicial do repositório

- Diretório: `D:\faculdade\topico-especiais-engenharia-software\pokemon-manager-api`.
- O Git requer `safe.directory` apenas por comando; nenhuma configuração global será alterada.
- Havia alterações rastreadas da P02 em código, schema, documentação e testes, além de arquivos não rastreados preexistentes. Todos foram preservados.
- A árvore também contém a migration nova `20261203000000_allow_recapture_after_release`; ela ainda não estava aplicada no início da P03.

## Inspeção realizada

Foram lidos P01 e P02, `package.json`, `scripts/run-db-tests.cjs`, a proteção `assertAuthorizedTestDatabase`, schema, todas as migrations e as suítes PostgreSQL.

- O guard aceita exclusivamente os bancos `pokemon_manager_e4_test` e `pokemon_manager_ci`; o script usa somente o primeiro.
- As suítes exigem `RUN_DB_TESTS=1`, usam UUIDs por execução, removem seus próprios treinadores/capturas e fecham cliente Prisma e servidor HTTP quando aplicável.
- A ordem segura é integração primeiro, E2E depois: ambas usam fixtures próprias e limpeza específica.
- Foram detectados somente os nomes das variáveis em `.env`/`.env.example`; valores não foram lidos nem registrados. A execução P03 não usa nem altera `.env`.

## Ambiente temporário e proteções do script

O script `scripts/P03-validar-postgresql-isolado.ps1`:

- exige Docker funcional e a imagem local `postgres:16-alpine`; não faz `docker pull`, nem recorre ao PostgreSQL do Windows ou a outro contêiner;
- cria nome/rótulos exclusivos, senha aleatória em memória e mapeamento dinâmico restrito a `127.0.0.1`;
- não monta volume persistente e confirma nome, rótulos, porta local e banco `pokemon_manager_e4_test` antes de qualquer migration;
- aguarda `pg_isready`, define `DATABASE_URL` e `RUN_DB_TESTS=1` somente no processo do script e não escreve URL nem senha nos logs;
- aplica migrations somente ao contêiner novo, usando `prisma migrate deploy`, sem `db push`, `migrate reset` ou alteração de `_prisma_migrations`;
- remove exclusivamente o contêiner que criou, inclusive em falha, e preserva os logs.

## Verificações programadas

1. Copia as migrations para uma área temporária dentro dos logs, aplica as anteriores, insere um histórico mínimo e então aplica a migration P02. Os arquivos Prisma originais não são modificados.
2. Confirma migrations aplicadas, a remoção de `captures_trainerId_pokeApiId_key`, a existência/validade/unicidade/predicado `active = true` de `captures_trainerId_pokeApiId_active_key` e o índice `captures_trainerId_active_idx`.
3. Prova no banco temporário que um histórico inativo sobrevive e que há duas linhas históricas inativas e uma ativa para a mesma espécie após a transição.
4. Executa `npm run test:integration` e, somente se este for aprovado, `npm run test:e2e`.

## Evidências recebidas

Após execução externa, anexar ou devolver nesta sessão o diretório `P03-LOGS-AAAAMMDD-HHMMSS`, em especial:

- `00-resumo-consolidado.log`
- `04-migrations-aplicadas.log`
- `05-verificacao-indices.log`
- `06-transicao-historico.log`
- `07-testes-integracao.log`
- `08-testes-e2e.log`

Essas evidências foram analisadas e fundamentam a aprovação registrada na execução externa 4.

## Riscos e lacunas atuais

- O índice parcial é SQL customizado não expresso no schema Prisma 6.19.3; manutenção futura deve continuar evitando sincronização automática sem revisão de drift.
- Reverter ao índice global após recapturas históricas não é seguro sem uma estratégia preservadora de histórico.
- A validação cobre exclusivamente PostgreSQL 16.16 descartável local; implantação em Neon/Render requer procedimento e autorização próprios.
