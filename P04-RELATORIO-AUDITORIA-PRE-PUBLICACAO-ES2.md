# P04 — Auditoria de pré-publicação da correção de recaptura

Data: 03/12/2026 (America/Sao_Paulo). Escopo: auditoria local somente leitura e preparação de evidências externas.

## Parecer técnico preliminar

**APTO COM RESSALVAS.** A implementação local está tecnicamente coerente e as P01–P03 comprovam validações sem banco e com PostgreSQL 16.16 isolado. A publicação não está autorizada por este parecer: HEAD remoto, destino/backup/migrations Neon e configuração/estado Render ainda não foram comprovados.

## Referências e estado Git

- Referências lidas: P01, P02 e P03.
- Diretório: `D:\faculdade\topico-especiais-engenharia-software\pokemon-manager-api`.
- Branch: `main`; HEAD local: `8870cd99ce9c75091da28546fca08c55af692ca7`.
- `git diff --check`: sem erro de whitespace/conflict; há apenas avisos locais de conversão LF/CRLF.
- O acesso Git foi feito somente com `git -c safe.directory=...` por comando; nenhuma configuração global foi modificada.

## Inventário e classificação

| Classe | Arquivos | Decisão |
| --- | --- | --- |
| A — necessários | `README.md`, `prisma/schema.prisma`, `prisma/migrations/20261203000000_allow_recapture_after_release/migration.sql`, os cinco arquivos funcionais em `src/`, três testes alterados e `src/main/config/swagger-output.json` | Incluir no commit funcional da recaptura. |
| B — documentação/evidência | `P01-*`, `P02-*`, `P03-*`, `scripts/P03-validar-postgresql-isolado.ps1`, `P04-*` e `scripts/P04-coletar-evidencias.ps1` | Versionar em commit de documentação/evidências, se o repositório adota relatórios de entrega. |
| C — local, não versionar | `P03-LOGS-20261203-*` e futuros `P04-LOGS-*` | Preservar localmente; excluir do staging. |
| D — preexistente/não relacionado | `PLANO-CORRECAO-SWAGGER-E4.md`, `RELATORIO-18B-DEPLOY.md`, `RELATORIO-AUDITORIA-APRESENTACAO-E4.md`, `ROTEIRO-APRESENTACAO-E4.md` | Preservar e excluir do escopo/commit P02–P04. |

Não foram lidos valores de `.env`. A varredura por nomes encontrou somente exemplos/configurações documentadas e credenciais de CI explicitamente fictícias no workflow; não há evidência de segredo novo nos arquivos da recaptura.

## Revisão técnica estática

| Item | Evidência | Resultado |
| --- | --- | --- |
| Duplicidade ativa | `capture-pokemon.ts` consulta `findActiveByTrainerId`; repositório filtra `active: true`. | Conforme. |
| Limite de seis | Transação serializável conta ativos e mantém `MAX_ACTIVE_CAPTURES = 6`; retry `P2034` em três tentativas permanece. | Conforme. |
| Histórico/UUID | Liberação altera somente `active`; recaptura usa `create`; P03 provou duas inativas e uma ativa. | Conforme. |
| D01 | Liberação por nome ordena UUID, prioriza ativa e sem ativa retorna a menor UUID de forma idempotente. | Conforme. |
| Conflito HTTP | Mapper reconhece colunas e nome do índice parcial para `DuplicateCaptureError`/409. | Conforme. |
| Schema/migration | Schema remove unicidade global; migration cria parcial antes de remover global. | Conforme, com drift conhecido. |
| Documentação | README, anotações de rota e Swagger gerado descrevem captura ativa, recaptura e D01. | Conforme. |

Nenhuma alteração funcional fora do escopo aprovado foi identificada na lista de diffs rastreados. O Swagger alterado corresponde às anotações de rota e deve permanecer versionado.

## Migration e riscos

A migration somente cria `captures_trainerId_pokeApiId_active_key` com predicado `active = true` e depois remove `captures_trainerId_pokeApiId_key`. Não há `DELETE`, `UPDATE`, mudança de tabela ou manipulação de `_prisma_migrations`. P03 confirmou a operação em PostgreSQL 16.16 isolado, inclusive validade/unicidade do índice, preservação de histórico e testes integração/E2E.

Riscos remanescentes:

- `CREATE UNIQUE INDEX` e `DROP INDEX` podem adquirir locks; duração e impacto em Neon dependem do volume e carga reais.
- Prisma 6.19.3 não expressa o predicado no schema: comandos de sincronização automática/drift devem ser revisados, e `db push` permanece proibido.
- Rollback físico ao índice global é inseguro após recapturas históricas; o plano correto é roll-forward ou recuperação por backup/PITR autorizada.

## Compatibilidade e publicação

A matriz completa, fases, aprovações humanas e recuperação estão em `P04-CHECKLIST-PUBLICACAO-ES2.md`. A ordem recomendada é: revisar arquivos e versionar, verificar remoto, proteger/confirmar Neon, estabelecer janela, aplicar migration, publicar aplicação, executar smoke autenticado e monitorar. Os cenários B e C são transitórios e limitados; o cenário E é proibido.

## Verificações externas pendentes

- HEAD remoto de `origin/main` e análise de histórico caso SHA difira do local.
- Neon: banco/branch, PostgreSQL, migrations, índices, backup/PITR, locks e restauração.
- Render: serviço, branch/commit, build/start, health check, nomes das variáveis e logs.

## Logs externos analisados

Coleta recebida: `P04-LOGS-20261203-205537`. Todos os estágios locais retornaram código `0`.

- Confirma diretório esperado, branch `main` e HEAD `8870cd99ce9c75091da28546fca08c55af692ca7`.
- Confirma os 13 arquivos rastreados modificados da recaptura, totalizando 200 inserções e 39 remoções.
- `git diff --check` aprovou; os únicos avisos foram conversões LF/CRLF já presentes no checkout Windows, sem erro de whitespace ou marcador de conflito.
- Confirma relatórios P01/P02/P03/P04, migration e scripts como candidatos B/A, e identifica os quatro diretórios `P03-LOGS-*` como artefatos C preservados localmente.
- A varredura de nomes detectou `.env` e arquivos de código que contêm termos de autenticação; nenhum conteúdo sensível foi lido, nenhum desses arquivos apareceu como alteração da recaptura e `.env` não está entre os não rastreados.
- `07-head-remoto.log` registra que a consulta remota não foi solicitada. Logo, não há SHA remoto comprovado.

## Estado final do Git e decisão

Não houve commit, push, migration, deploy ou alteração de serviço externo nesta P04. O repositório permanece deliberadamente sujo, com itens A/B pendentes de aprovação e C/D excluídos do escopo de versionamento.

**P04 AUDITADA — AGUARDANDO DECISÃO HUMANA**

Parecer consolidado: **APTO COM RESSALVAS**. O conjunto local é adequado para a futura criação de commits separados (funcional A; documentação/evidências B), mas a publicação está bloqueada até que o responsável:

1. aprove explicitamente a composição dos commits e a exclusão de C/D;
2. execute e analise o HEAD remoto (`-IncludeRemoteHead`), tratando qualquer divergência pelo histórico;
3. comprove o destino, backup/PITR, cadeia de migrations e janela/locks no Neon;
4. confirme serviço, commit, build/start, health check e coordenação de deploy no Render.
