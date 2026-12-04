# P01 — Relatório de diagnóstico: recaptura

Data da investigação: 03/12/2026 (America/Sao_Paulo). Esta sessão foi somente de leitura, exceto pela criação deste relatório autorizada no enunciado.

## 1. Identificação e estado inicial

### Fatos comprovados

- Diretório de trabalho confirmado: `D:\faculdade\topico-especiais-engenharia-software\pokemon-manager-api`.
- Branch: `main`.
- HEAD: `8870cd99ce9c75091da28546fca08c55af692ca7`.
- O Git inicialmente recusou a leitura por *dubious ownership*. A consulta foi repetida somente com `git -c safe.directory=...`, sem alterar a configuração Git nem arquivos.
- `git status --short` inicial:

  ```text
  ?? PLANO-CORRECAO-SWAGGER-E4.md
  ?? RELATORIO-18B-DEPLOY.md
  ?? RELATORIO-AUDITORIA-APRESENTACAO-E4.md
  ?? ROTEIRO-APRESENTACAO-E4.md
  ```

- Não havia modificações rastreadas indicadas por esse comando. Os quatro arquivos não rastreados acima foram preservados e não foram lidos nem alterados para esta tarefa.
- Não foi encontrada uma instrução `AGENTS.md` no repositório. A pasta `.agents` não continha arquivos a serem lidos.
- Não foi presumida sincronização com GitHub; nenhuma operação de rede Git foi feita.

## 2. Diagnóstico da causa-raiz

### Fatos comprovados

A regra atual proíbe recaptura pelo histórico completo, em três camadas independentes:

1. `src/application/use-cases/capture-pokemon.ts:31-34` carrega todas as capturas do treinador e lança `DuplicateCaptureError` se **qualquer** registro tiver o mesmo `pokeApiId`, sem testar `capture.active`.
2. `src/infrastructure/database/prisma/prisma-pokemon-capture-repository.ts:50-61` faz `findUnique` pela chave composta `trainerId_pokeApiId` e também rejeita qualquer registro, inclusive inativo.
3. `prisma/schema.prisma:79-80` declara `@@unique([trainerId, pokeApiId])`; a migration `prisma/migrations/20261027120000_add_normalized_trainer_name_and_capture_uniqueness/migration.sql:20-34` cria o índice único global `captures_trainerId_pokeApiId_key`.

Portanto, marcar a captura antiga como inativa não a torna recapturável. A liberação é lógica de fato: `PokemonCapture.release()` altera somente o estado para `false` (`src/domain/entities/pokemon-capture.ts:45-47`) e o repositório atualiza somente `active` (`prisma-pokemon-capture-repository.ts:103-107`).

### Inferência técnica

A correção precisa mudar as três camadas: pré-validação de negócio, transação/repositório e restrição física. Alterar somente o caso de uso continuaria falhando na restrição PostgreSQL; alterar somente o banco deixaria as rejeições prematuras na aplicação. A restrição física continua indispensável para fechar a janela de corrida entre validação e inserção.

## 3. Evidências e componentes afetados

| Componente | Evidência | Impacto esperado na P02 |
|---|---|---|
| Caso de uso de captura | `src/application/use-cases/capture-pokemon.ts:31-39` | Consultar/avaliar somente captura ativa de mesmo `pokeApiId`; delegar a garantia definitiva ao repositório/banco. |
| Contrato de repositório | `src/domain/repositories/pokemon-capture-repository.ts:6-11` | Pode ganhar operação explícita para localizar captura ativa por treinador/espécie ou reutilizar `findActiveByTrainerId`. |
| Prisma | `src/infrastructure/database/prisma/prisma-pokemon-capture-repository.ts:40-97` | Substituir a consulta composta global por filtro `trainerId`, `pokeApiId`, `active: true`; manter transação serializável e tratar colisão do índice parcial. |
| Banco | `prisma/schema.prisma:60-81`; migration de 20261027120000, linhas 20-34 | Trocar a unicidade global por unicidade parcial para linhas ativas. |
| Liberação legada por nome | `src/application/use-cases/release-pokemon-capture.ts:30-38` | Selecionar a captura ativa de mesmo nome, antes de qualquer registro histórico. |
| Equipe/histórico | `prisma-pokemon-capture-repository.ts:16-29`; `src/application/use-cases/get-active-team.ts:14-15`; `src/application/use-cases/get-trainer-capture-history.ts:14-15` | A equipe já filtra `active: true`; histórico já retorna todos. Confirmar por testes após a mudança. |
| HTTP/erros | `src/infrastructure/http/errors/prisma-error-mapper.ts:15-38`; `error-handler.ts:30-45` | Confirmar/melhorar reconhecimento do `P2002` emitido pelo novo índice para manter HTTP 409. |
| Contratos HTTP/Swagger | `src/infrastructure/http/routes/trainer-routes.ts:93-105,135-149,191-212`; `authenticated-team-routes.ts:22-50` | Corrigir texto que promete proibição mesmo após liberação e esclarecer 409 apenas para mesma espécie ativa/limite. |
| README | `README.md:260-292` | Atualizar comportamento, exemplos e tabela de rotas, se descrevem a regra antiga. |

## 4. Repositório Prisma, concorrência e erros

### Fatos comprovados

- Há limite de seis ativos no banco/aplicação: a transação conta `where: { trainerId, active: true }` e rejeita `>= 6` em `prisma-pokemon-capture-repository.ts:63-68`.
- A criação usa `Serializable` (`linhas 42-90`) e reexecuta até três vezes somente para erro Prisma `P2034` (`linhas 92-97`).
- O teste de integração existente confirma duas inserções concorrentes de espécies distintas na sexta vaga, uma bem-sucedida e outra com `ActiveCaptureLimitError` (`tests/prisma-repositories.integration.test.ts:127-150`). Ele é condicionado a `RUN_DB_TESTS=1` (`linha 21`) e não foi executado.
- Não existe teste de concorrência de duas requisições para a **mesma** espécie.
- O mapeador converte `P2002` cujo alvo contenha `trainerId` e `pokeApiId` em `DuplicateCaptureError`/409 (`prisma-error-mapper.ts:15-38`), e o handler devolve o status desse erro (`error-handler.ts:38-45`).

### Inferência técnica e recomendação

Use `CREATE UNIQUE INDEX ... ON "captures" ("trainerId", "pokeApiId") WHERE "active" = true`. O índice parcial é a defesa definitiva: em duas capturas simultâneas da mesma espécie para o mesmo treinador, no máximo uma insere; a outra deve resultar em violação única (`P2002`) ou em reexecução por serialização, e finalmente em 409. A checagem anterior mantém uma mensagem de domínio amigável, mas não deve ser considerada garantia de concorrência.

Após remover `@@unique([trainerId, pokeApiId])`, `findUnique({ where: { trainerId_pokeApiId: ... } })` deixa de ser representável pelo client gerado. A consulta deverá ser `findFirst`/`findMany` com `active: true`, ou um método de repositório específico. A transação serializável e o limite de seis devem permanecer como estão; o índice parcial não protege o teto de seis por si só.

Para evitar dependência frágil de formato de `meta.target`, a P02 deve testar o `P2002` real gerado pelo novo índice e, se necessário, reconhecer explicitamente o nome estável proposto para ele (por exemplo, `captures_trainerId_pokeApiId_active_key`), além do formato por colunas atual.

## 5. Schema, Prisma e migration

### Fatos comprovados

- O projeto usa PostgreSQL (`prisma/schema.prisma:5-8`) e Prisma/`@prisma/client` `^6.19.3` (`package.json:38,46`).
- A migration existente já preserva registros e antes de criar a unicidade global apenas interrompe se houver duplicidade histórica (`migration 20261027120000`, linhas 9-34).
- Não há coluna temporal de criação/liberação em `captures` (`schema.prisma:60-81`), apenas UUID, estado e snapshot.

### Compatibilidade verificada externamente

A documentação de Prisma ORM v6 descreve `WHERE` de índices como não representável no schema/migrate e orienta migration SQL customizada para índice parcial ([Prisma v6 — unsupported database features](https://docs.prisma.io/docs/orm/v6/prisma-migrate/workflows/unsupported-database-features), [matriz de recursos v6](https://docs.prisma.io/docs/orm/v6/reference/database-features)). A documentação mais nova descreve `where`/`partialIndexes` como preview; isso não é evidência suficiente de suporte na versão instalada 6.19.3 ([índices Prisma](https://docs.prisma.io/docs/orm/prisma-schema/data-model/indexes)).

### Recomendação

Para a versão fixada/instalada, adotar a alternativa conservadora e compatível: retirar o `@@unique([trainerId, pokeApiId])` do schema Prisma e criar a troca de índice em uma migration SQL personalizada, por exemplo:

```sql
DROP INDEX "captures_trainerId_pokeApiId_key";
CREATE UNIQUE INDEX "captures_trainerId_pokeApiId_active_key"
  ON "captures" ("trainerId", "pokeApiId")
  WHERE "active" = true;
```

O SQL acima é plano, não foi criado nem executado nesta sessão. Ele não exclui nem altera linhas e permite registros históricos repetidos. Como o schema Prisma não descreve o índice parcial nessa estratégia v6, isso é um desvio intencional documentado: evitar `prisma db push`; preservar a migration customizada versionada; e não usar uma introspecção/geração posterior para apagar inadvertidamente o índice. Na P02, validar o comportamento exato da CLI 6.19.3 em ambiente isolado e registrar qualquer aviso de drift antes de produção.

### Alternativas avaliadas

1. **Somente filtrar `active` no caso de uso:** rejeitada. A restrição global e a corrida permanecem.
2. **Somente trocar por `@@unique([trainerId, pokeApiId, active])`:** rejeitada. Permitiria no máximo um histórico inativo por espécie, portanto falha na segunda liberação/recaptura; além disso não expressa “somente ativo”.
3. **Reutilizar uma linha histórica (`active=true`) em vez de inserir:** rejeitada. Destrói o significado de evento independente e não cria novo UUID/histórico.
4. **Índice único parcial PostgreSQL + SQL customizado:** recomendada. Preserva histórico ilimitado, impõe uma ativa por espécie/treinador e é a garantia concorrente adequada.
5. **Representar o índice parcial diretamente no schema com preview feature:** manter como opção futura somente após prova de compatibilidade específica com Prisma 6.19.3 e avaliação do custo de feature preview. Não é recomendação inicial.

### Implantação e rollback

Ordem preferida: (1) publicar aplicação compatível com o schema antigo e novo — ela ainda recebe 409 enquanto o índice global existir; (2) aplicar a migration no Neon em janela controlada; (3) validar métricas/consulta funcional; (4) ativar a funcionalidade/versão final se houver separação de releases. A aplicação nova precisa não depender de `findUnique` pela chave removida antes de se aplicar a migration.

A troca de índice é curta, mas `DROP/CREATE INDEX` pode bloquear e o tempo depende do tamanho da tabela; avaliar janela, volume e locks no Neon. Não usar `CREATE INDEX CONCURRENTLY` dentro de transaction padrão de migration sem desenho específico, pois PostgreSQL o proíbe em bloco transacional. Não houve consulta ao Neon nesta sessão.

Rollback de aplicação é simples enquanto o schema novo permanece. Já o rollback físico para o índice global **não é seguro depois que houver duas linhas históricas da mesma espécie**: recriar a unicidade global falhará sem apagar/consolidar histórico, o que viola o requisito. Por isso o plano de rollback deve ser “roll forward” para o schema, com backup e validação prévia, não remoção de histórico.

## 6. Liberação por nome e idempotência

### Fatos comprovados

`ReleasePokemonCaptureUseCase` carrega todo o histórico e usa o primeiro item cujo nome normalizado coincide (`src/application/use-cases/release-pokemon-capture.ts:30-38`). O repositório Prisma ordena esse histórico por `id` ascendente (`prisma-pokemon-capture-repository.ts:16-20`). Logo, depois de uma recaptura, uma chamada por nome pode encontrar uma captura antiga inativa e retornar 200 sem liberar a captura ativa. O endpoint documenta idempotência (`trainer-routes.ts:197-205`) e o teste atual confirma apenas repetição para um único registro (`tests/trainer-pokedex-http.test.ts:593-617`).

### Recomendação

Na liberação por nome, localizar primeiro uma captura de mesmo nome **e ativa**, e liberá-la. Com o índice parcial haverá no máximo uma por espécie/treinador; a seleção é inequívoca. Preservar a liberação por `captureId`, já idempotente porque `release()` apenas atribui `false`.

Quando não existir ativa, há uma decisão de contrato: manter HTTP 200 idempotente devolvendo qual registro histórico? Sem `createdAt`/`releasedAt`, o código não tem noção confiável de “última captura” (UUID v4 não é ordem cronológica). Opções: (a) devolver 404 por não haver captura ativa, mudando a semântica legada; (b) devolver deterministicamente uma inativa, mas documentar qual; ou (c) acrescentar timestamp e devolver a última inativa, aumentando escopo da migration. Este é ponto de decisão humana antes da P02.

## 7. Testes: lacunas e plano

### Fatos comprovados

- O teste unitário hoje exige o comportamento errado: `tests/trainer-capture.vitest.ts:222-247` espera `DuplicateCaptureError` após `first.release()`.
- A integração também espera a mensagem antiga ao tentar espécie já capturada (`tests/prisma-repositories.integration.test.ts:153-160`), mas não tenta recaptura após liberar.
- A suíte HTTP cobre liberação idempotente com uma única captura (`tests/trainer-pokedex-http.test.ts:593-617`).
- As suítes de banco são explicitamente separadas em `package.json:15-18`; não foram executadas nesta sessão.

### Casos a implementar/executar na P02

1. Primeira captura: 201 e `active=true`.
2. Segunda captura ativa da mesma espécie/mesmo treinador: 409.
3. Liberação da primeira: 200 e registro original `active=false`.
4. Recaptura: 201.
5. UUID da recaptura diferente do primeiro.
6. Histórico com exatamente os dois snapshots, primeiro inativo e segundo ativo.
7. Equipe contendo somente a recaptura ativa.
8. Liberação por nome após recaptura desativa a captura ativa correta, nunca a histórica.
9. Repetição da liberação conforme o contrato humano escolhido para “nenhuma ativa”.
10. Limite de seis ativos permanece 409 para a sétima e permite preenchimento após liberar uma vaga.
11. Duas tentativas concorrentes da mesma espécie deixam uma única linha ativa; a outra é 409 (incluindo caminho `P2002` real).
12. Dois treinadores distintos podem ter a mesma espécie ativa.
13. Teste HTTP do mapper de `P2002` para o novo alvo/nome de índice continua 409.
14. Teste de migration em banco efêmero: dados com uma captura histórica por espécie sobrevivem, o índice global some e o parcial é aplicado; não executar contra Neon/Render.

Os itens unitários/HTTP sem banco podem ser executados primeiro. Integração/E2E devem rodar apenas em banco de teste autorizado, jamais no Neon/Render.

## 8. Plano de alteração arquivo por arquivo para P02

1. `prisma/schema.prisma`: remover `@@unique([trainerId, pokeApiId])`; conservar `@@index([trainerId, active])`. Não adicionar uma falsa unicidade tripla.
2. Nova pasta `prisma/migrations/<timestamp>_allow_recapture_after_release/migration.sql`: remover o índice global e criar o índice único parcial nomeado. Revisar SQL gerado/manual antes de aplicar.
3. `src/application/use-cases/capture-pokemon.ts`: a pré-validação deve considerar só `active`, preferencialmente por método do repositório dedicado ou por `findActiveByTrainerId`.
4. `src/domain/repositories/pokemon-capture-repository.ts` e implementações de teste/in-memory: introduzir ou adaptar consulta ativa por espécie, mantendo o contrato coerente.
5. `src/infrastructure/database/prisma/prisma-pokemon-capture-repository.ts`: trocar `findUnique` de chave global por filtro ativo na transação; manter `Serializable`, limite e retry P2034; deixar P2002 alcançar o mapper ou normalizá-lo de forma testada.
6. `src/application/use-cases/release-pokemon-capture.ts`: por nome, priorizar exclusivamente a captura ativa correspondente; implementar a decisão de idempotência aprovada.
7. `src/domain/errors/duplicate-capture-error.ts`: mudar mensagem de “já possui ou já possuiu” para “já possui uma captura ativa desta espécie”, se o contrato público for atualizado.
8. `src/infrastructure/http/errors/prisma-error-mapper.ts`: fortalecer mapeamento para o índice parcial real e cobrir em teste.
9. `tests/trainer-capture.vitest.ts`, `tests/trainer-pokedex-http.test.ts`, `tests/prisma-repositories.integration.test.ts`, `tests/e2e-supertest.vitest.ts` e possivelmente `tests/auth-postgres-http.integration.test.ts`: substituir expectativa legada e incluir os cenários da seção 7.
10. `src/infrastructure/http/routes/trainer-routes.ts`, `src/infrastructure/http/routes/authenticated-team-routes.ts`, `README.md` e o artefato Swagger gerado/configuração pertinente: atualizar as descrições para “não pode manter duas capturas ativas da mesma espécie” e documentar recaptura/histórico. O `swagger-output.json` só deve ser regenerado durante P02 conforme fluxo normal, não nesta sessão.

## 9. Critérios de aceitação

| Condição | Resultado verificável |
|---|---|
| Primeira captura de Bulbasaur | 201 |
| Nova captura enquanto ativa | 409 |
| Liberação | 200; linha original permanece, `active=false` |
| Recaptura | 201, novo UUID |
| Histórico | duas linhas distintas |
| Equipe | somente a linha ativa |
| Sétima ativa | 409 |
| Concorrência mesma espécie | máximo de uma linha ativa por treinador/espécie |
| Treinadores distintos | capturas da mesma espécie independentes |

## 10. Riscos, compatibilidade e decisões humanas

### Riscos

- **Concorrência:** a validação em memória/aplicação sofre TOCTOU; o índice parcial é obrigatório.
- **Capacidade:** serialização e retry existentes devem ser preservados e retestados; só o índice de espécie não garante seis ativos.
- **Drift Prisma/PostgreSQL:** na abordagem SQL customizada com Prisma 6.19.3, o schema não expressará o predicado; evitar comandos de sincronização automática e revisar warnings de CLI.
- **Compatibilidade temporária:** aplicação antiga após migration continuará com sua regra histórica mais restritiva; aplicação nova antes da migration também recebe 409 do índice antigo. A janela não viola unicidade, mas posterga a recaptura até ambas as etapas.
- **Rollback:** não recriar o índice global depois de produção com recapturas sem plano explícito de preservação de história.
- **Sem ordem temporal:** seleção de registro histórico por nome após todas estarem inativas não é determinística em termos de negócio.

### Decisões humanas pendentes

1. Para `PATCH .../release` por nome sem captura ativa, deve continuar 200 idempotente, retornar 404, ou exigir novo campo temporal para devolver a última captura correta?
2. A nova mensagem pública de conflito deve mencionar “captura ativa” explicitamente? Recomenda-se sim.
3. A equipe aceita a estratégia de índice parcial customizado/documentado para Prisma 6.19.3 ou quer elevar Prisma/adotar preview feature depois de um spike isolado?
4. Qual janela de manutenção/monitoramento do Neon é aceitável para a troca de índice e qual procedimento de backup/observabilidade será usado?

## 11. Checklist de execução futura — P02

- [ ] Revalidar branch/HEAD/status e preservar alterações existentes.
- [ ] Obter decisão humana sobre idempotência por nome e mensagem pública.
- [ ] Criar branch somente se autorizado pelo fluxo do projeto.
- [ ] Implementar ajustes de contrato, caso de uso, Prisma e doubles de teste.
- [ ] Criar e revisar migration SQL sem dados destrutivos; validar em banco efêmero autorizado.
- [ ] Confirmar via CLI/CI a compatibilidade Prisma 6.19.3 e quaisquer warnings de drift.
- [ ] Atualizar teste unitário que hoje rejeita recaptura e adicionar a matriz de regressão.
- [ ] Executar unitários/HTTP sem banco; depois integração/E2E apenas em banco de teste autorizado.
- [ ] Atualizar README, descrições Swagger e regenerar artefato somente como parte da P02.
- [ ] Planejar aplicação no Neon e deploy Render na ordem definida, com observabilidade e rollback de aplicação.
- [ ] Não aplicar migrations, `db push`, reset, nem tocar Neon/Render sem autorização explícita.

## 12. Limites desta investigação

Não foram executados testes, migrations, geração Prisma/Swagger, comandos de banco, nem acessados Neon ou Render. Não foram consultados dados reais. As conclusões sobre runtime do banco são inferências técnicas a partir do código, do SQL versionado e da documentação oficial; a validação operacional deve ocorrer na P02 em ambiente de teste autorizado.
