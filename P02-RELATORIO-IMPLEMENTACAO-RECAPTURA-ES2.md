# P02 — Relatório de implementação: recaptura

Data da implementação inicial: 03/12/2026 (America/Sao_Paulo).

## 1. Estado inicial do repositório

- Diretório: `D:\faculdade\topico-especiais-engenharia-software\pokemon-manager-api`.
- Branch: `main`.
- HEAD: `8870cd99ce9c75091da28546fca08c55af692ca7`.
- O Git exigiu uso somente local por comando de `git -c safe.directory=...` devido a ownership; nenhuma configuração global foi modificada.
- Estado inicial preservado:

  ```text
  ?? P01-RELATORIO-DIAGNOSTICO-RECAPTURA-ES2.md
  ?? PLANO-CORRECAO-SWAGGER-E4.md
  ?? RELATORIO-18B-DEPLOY.md
  ?? RELATORIO-AUDITORIA-APRESENTACAO-E4.md
  ?? ROTEIRO-APRESENTACAO-E4.md
  ```

- O relatório de referência `P01-RELATORIO-DIAGNOSTICO-RECAPTURA-ES2.md` foi lido. O código permanecia coerente com o diagnóstico: pré-validação sobre histórico completo, `findUnique` global no repositório e `@@unique([trainerId, pokeApiId])` no schema.

## 2. Arquivos modificados e criados

### Código e schema

- `src/application/use-cases/capture-pokemon.ts`
- `src/application/use-cases/release-pokemon-capture.ts`
- `src/infrastructure/database/prisma/prisma-pokemon-capture-repository.ts`
- `src/domain/errors/duplicate-capture-error.ts`
- `src/infrastructure/http/errors/prisma-error-mapper.ts`
- `prisma/schema.prisma`
- `prisma/migrations/20261203000000_allow_recapture_after_release/migration.sql` (novo)

### Testes e documentação

- `tests/trainer-capture.vitest.ts`
- `tests/trainer-pokedex-http.test.ts`
- `tests/prisma-repositories.integration.test.ts`
- `src/infrastructure/http/routes/trainer-routes.ts`
- `src/infrastructure/http/routes/authenticated-team-routes.ts`
- `src/main/config/swagger-output.json`
- `README.md`
- `P02-RELATORIO-IMPLEMENTACAO-RECAPTURA-ES2.md` (novo)

## 3. Regra de negócio implementada

1. A captura consulta somente as capturas ativas do treinador antes de rejeitar a espécie. Uma captura histórica inativa não impede nova captura.
2. Uma espécie ativa para o mesmo treinador gera `DuplicateCaptureError`, HTTP 409 e a mensagem pública: `Treinador já possui uma captura ativa deste Pokémon.`
3. A recaptura cria novo registro pelo fluxo normal de `create`, portanto recebe novo UUID e preserva a linha anterior inativa.
4. O time permanece baseado em `active = true`; o histórico continua retornando todas as linhas.
5. O máximo de seis ativos permanece contado dentro da transação serializável.
6. Treinadores distintos continuam isolados pela composição do índice (`trainerId`, `pokeApiId`).

## 4. Liberação por nome (D01)

`ReleasePokemonCaptureUseCase` agora:

- filtra as capturas que têm o mesmo nome normalizado;
- ordena esses registros por UUID lexicográfico;
- seleciona primeiro a captura ativa, se houver;
- sem captura ativa, retorna/libera de forma idempotente o primeiro registro histórico da ordem (menor UUID);
- sem registro correspondente, continua lançando `CaptureNotFoundError`/HTTP 404.

A liberação por UUID não foi alterada: chamar novamente sobre uma linha inativa continua respondendo 200.

## 5. Índice parcial e migration

O schema Prisma deixou de declarar `@@unique([trainerId, pokeApiId])`. A migration SQL customizada nova faz somente operações de índice:

```sql
CREATE UNIQUE INDEX "captures_trainerId_pokeApiId_active_key"
ON "captures"("trainerId", "pokeApiId")
WHERE "active" = true;

DROP INDEX "captures_trainerId_pokeApiId_key";
```

O índice parcial é criado antes de remover a unicidade global, preservando proteção durante a transição. Não há `DELETE`, `UPDATE`, alteração de tabelas nem consolidação de história. A migration **não foi executada**.

Prisma 6.19.3 não representa este predicado no schema usado pelo projeto. O desvio é intencional e está documentado no README: manter a migration SQL versionada, não usar sincronização automática para tentar removê-la e revisar avisos de drift em manutenção futura.

## 6. Concorrência e erros

- `PrismaPokemonCaptureRepository.createIfCapacity` preserva `Serializable`, as três tentativas para `P2034` e a contagem de seis ativos.
- A consulta de duplicidade dentro da transação mudou de `findUnique` da chave global removida para `findFirst` com `trainerId`, `pokeApiId` e `active: true`.
- O índice único parcial é a garantia definitiva contra duas capturas ativas simultâneas após a janela entre pré-checagem e inserção.
- `prisma-error-mapper.ts` reconhece tanto alvos por colunas `trainerId`/`pokeApiId` quanto o nome do novo índice `captures_trainerId_pokeApiId_active_key`, devolvendo erro de domínio 409 em vez de 500.

## 7. Testes criados ou alterados

### Sem banco

- O teste unitário que esperava rejeição depois da liberação foi substituído por cenário de recaptura: rejeita duplicidade ativa, permite recaptura, exige UUID distinto, preserva linha inativa e deixa apenas a nova linha na equipe.
- Foi acrescentado teste unitário da D01: libera a recaptura ativa por nome e, na repetição sem ativa, retorna o histórico de menor UUID.
- Foi acrescentado teste HTTP sem banco que cobre o mesmo fluxo pela rota legada, inclusive histórico com dois registros inativos após a segunda liberação.
- Foi acrescentado teste de mapeamento `P2002` cujo `meta.target` é o nome do índice parcial, verificando status 409 e mensagem atualizada.

### PostgreSQL autorizado (não executado)

- A integração existente passou a verificar recaptura real após liberação, UUID diferente, duas linhas históricas com estados corretos e limite de seis preservado.
- Foi acrescentado cenário concorrente de duas capturas da mesma espécie para o mesmo treinador; ele exige exatamente uma bem-sucedida e uma única linha ativa no PostgreSQL.
- A cobertura já existente de espécie igual para treinador distinto foi preservada pelo uso de `otherTrainer`; ela continua criando captura do mesmo snapshot sem conflito.

O teste de compatibilidade da migration é coberto operacionalmente pela execução da suíte PostgreSQL somente depois de aplicar as migrations em banco isolado autorizado. Não foi criado teste que aplique a migration contra banco persistente, pois isso contrariaria a restrição D04.

## 8. Testes executados e resultados

Foram recebidos logs de validação externa em PowerShell, analisados nesta sessão:

| Comando | Resultado |
|---|---|
| `prisma validate` | Aprovado: schema válido. |
| `prisma generate` | Aprovado: Prisma Client 6.19.3 gerado. O aviso de atualização para Prisma 8 não é falha e não foi seguida nenhuma atualização de dependência. |
| `npm run typecheck` | Aprovado. |
| `npm run test:unit` | Aprovado: 15 testes. |
| `npm run test:http` | Aprovado: 18 testes, incluindo recaptura/liberação por nome e mapper do índice parcial. |
| `npm run test:vitest:unit` | Aprovado: 12 testes, incluindo recaptura, UUID novo e seleção por nome. |
| `npm run build` | Aprovado; Swagger regenerado com sucesso. |
| `npm run lint` (repetição após ajuste Prettier) | Aprovado. |

`npm run lint` falhou inicialmente por uma única divergência Prettier em `src/application/use-cases/capture-pokemon.ts`. A primeira correção usou a quebra oposta à exigida pelo formatter e o segundo lint ainda falhou apenas por esse mesmo ponto. A forma exata exigida foi aplicada, sem alterar a lógica; a terceira execução foi aprovada.

Não foram executadas migrations nem testes que dependem de PostgreSQL.

## 9. Testes pendentes para execução externa

1. `prisma validate` e geração do Prisma Client.
2. ESLint e TypeScript typecheck.
3. Testes unitários e HTTP sem banco, incluindo `tests/trainer-capture.vitest.ts` e `tests/trainer-pokedex-http.test.ts`.
4. Build e regeneração/consistência do Swagger conforme o fluxo do projeto.
5. Em PostgreSQL isolado explicitamente autorizado: aplicar a migration, executar `tests/prisma-repositories.integration.test.ts`, a integração HTTP e E2E; confirmar recaptura, índice parcial, concorrência e proteção contra seis ativos.

## 10. Riscos e limitações remanescentes

- A migration de índice parcial deve ser aplicada apenas em ambiente isolado/produção autorizado; não foi testada contra banco nesta sessão.
- Como há SQL personalizado fora da expressão do schema Prisma 6.19.3, uma futura sincronização automática pode acusar drift ou tentar remover o índice se não for revisada.
- Rollback físico ao índice global não é seguro após existirem duas linhas históricas da mesma espécie para um treinador; a estratégia posterior deve ser roll-forward preservando história.
- A ordem de UUID definida em D01 é determinística, mas não cronológica; não deve ser interpretada como data de captura.

## 11. Cuidados para implantação posterior

1. Publicar código compatível antes ou em coordenação com a migration; não executar `db push`.
2. Aplicar a migration SQL revisada uma única vez na cadeia Prisma em janela controlada.
3. Verificar que o índice parcial existe e que o índice global antigo não existe.
4. Monitorar `P2002`, `P2034`, respostas 409 e tamanho/locks durante a troca de índices.
5. Não recriar a unicidade global sem antes avaliar as recapturas históricas já produzidas.

## 12. Estado final do Git e conclusão provisória

Estado após as validações externas sem banco:

```text
 M README.md
 M prisma/schema.prisma
 M src/application/use-cases/capture-pokemon.ts
 M src/application/use-cases/release-pokemon-capture.ts
 M src/domain/errors/duplicate-capture-error.ts
 M src/infrastructure/database/prisma/prisma-pokemon-capture-repository.ts
 M src/infrastructure/http/errors/prisma-error-mapper.ts
 M src/infrastructure/http/routes/authenticated-team-routes.ts
 M src/infrastructure/http/routes/trainer-routes.ts
 M src/main/config/swagger-output.json
 M tests/prisma-repositories.integration.test.ts
 M tests/trainer-capture.vitest.ts
 M tests/trainer-pokedex-http.test.ts
?? P01-RELATORIO-DIAGNOSTICO-RECAPTURA-ES2.md
?? P02-RELATORIO-IMPLEMENTACAO-RECAPTURA-ES2.md
?? PLANO-CORRECAO-SWAGGER-E4.md
?? RELATORIO-18B-DEPLOY.md
?? RELATORIO-AUDITORIA-APRESENTACAO-E4.md
?? ROTEIRO-APRESENTACAO-E4.md
?? prisma/migrations/20261203000000_allow_recapture_after_release/
```

Os quatro relatórios/roteiro preexistentes e o relatório P01 foram preservados; os arquivos novos desta P02 são o relatório e a migration. Não houve commit, push, troca de branch, acesso a Neon/Render, deploy ou alteração de dados.

Conclusão: as validações externas sem banco solicitadas foram aprovadas. A aprovação que inclua integridade real do índice parcial, concorrência PostgreSQL e compatibilidade operacional da migration permanece dependente de banco isolado autorizado.
