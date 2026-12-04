# P05 — Plano final de release da recaptura

Data: 03/12/2026 (America/Sao_Paulo). Este é um procedimento futuro: nenhum comando de reconciliação, versionamento, migration, deploy ou alteração externa foi executado na P05.

## Resultado e evidências confirmadas

- P01–P04 foram lidas e permanecem a base técnica do release.
- `origin` local foi confirmado, sem expor URL/credenciais, como `github.com/ClaudioRodriguesNunes/pokemon-manager-api`.
- HEAD local: `8870cd99ce9c75091da28546fca08c55af692ca7` em `main`.
- Evidência fornecida pelo responsável: `origin/main` está em `a9b979ed38ffde73fff3db58852700a61c4cf00f`, exatamente um commit à frente; `docs: align README with cloud deployment and PokéAPI gateways` altera somente `README.md`.
- P03 aprovou migration real em PostgreSQL 16.16 descartável, índice parcial, histórico, integração e E2E. P04 aprovou inventário local e `git diff --check`.

## Pendências externas bloqueadoras

Por decisão humana expressa para este ambiente acadêmico, backup, snapshot, PITR e teste de restauração **não são gates** deste release. Essa dispensa não comprova recuperabilidade e o risco residual de perda de dados foi aceito pelo responsável.

Nenhuma publicação deve ocorrer antes de evidências efetivas de:

1. associação da `DATABASE_URL` efetivamente usada pelo serviço principal Render ao banco `pokemon_manager_cloud` da branch Neon `production`, sem revelar seu valor;
2. presença/ausência de Pre-Deploy Command ou outra automação de migration, e controle do Auto-Deploy do serviço principal e do serviço secundário suspenso;
3. janela curta aprovada, responsável definido e verificação de locks imediatamente antes da migration;
4. após `fetch`, inspeção do commit remoto e revisão humana da resolução do README.

## Evidências externas recebidas após a preparação

- GitHub: `git remote get-url origin` retornou `https://github.com/ClaudioRodriguesNunes/pokemon-manager-api.git`; `git ls-remote --heads origin main` retornou `a9b979ed38ffde73fff3db58852700a61c4cf00f refs/heads/main`. Isso confirma a identidade de `origin` e o SHA remoto informado.
- Neon: consulta somente leitura retornou banco `pokemon_manager_cloud`, esquema `public` e PostgreSQL `18.7 (3190d2f)`.

Essas evidências removem a ambiguidade de identidade do remoto, destino e branch Neon. Backup/PITR e restauração são risco aceito, não gate. A fotografia de locks não substitui a verificação na janela, e a configuração operacional Render ainda exige os gates descritos abaixo. PostgreSQL 18.7 é diferente do PostgreSQL 16.16 validado localmente na P03; a migration é SQL PostgreSQL simples e a diferença não é defeito comprovado, mas a estrutura real do Neon deve ser verificada antes de qualquer aplicação.

### Resultado das consultas Neon

As consultas recebidas confirmam o pré-estado esperado e compatível com a P02:

- `_prisma_migrations` contém exatamente as quatro migrations anteriores, concluídas em 01/12/2026; a migration `20261203000000_allow_recapture_after_release` está ausente.
- `captures_trainerId_pokeApiId_key` existe, é único e válido, sem predicado.
- `captures_trainerId_pokeApiId_active_key` está ausente.
- `captures_trainerId_active_idx` existe e é válido.

Assim, a migration P02 ainda não foi aplicada no Neon e não há incompatibilidade estrutural visível no conjunto examinado. O destino Neon foi adicionalmente confirmado como projeto `pokemon-manager-e4` (`little-boat-49775600`), branch principal `production` (`br-sweet-morning-bcfd5mw7`), estado `ready`, compute de leitura/escrita `ep-holy-smoke-bc3j2nyv` e conexão direta sem pooler.

O provedor reporta retenção histórica de seis horas, sem snapshot existente nem agendamento de snapshot. A decisão humana dispensa esses recursos como gate, mas não como risco. A consulta pontual observou zero sessões adicionais, zero locks pendentes em `captures` e nenhuma consulta longa; isso é somente fotografia do instante e deve ser repetido imediatamente antes da migration. **Não aplicar ainda**: permanecem bloqueadores a associação efetiva Render→Neon, Pre-Deploy/automação, controle do Auto-Deploy e janela/locks.

## Lista exata de staging

### Commit funcional — recaptura

```text
README.md
prisma/schema.prisma
prisma/migrations/20261203000000_allow_recapture_after_release/migration.sql
src/application/use-cases/capture-pokemon.ts
src/application/use-cases/release-pokemon-capture.ts
src/domain/errors/duplicate-capture-error.ts
src/infrastructure/database/prisma/prisma-pokemon-capture-repository.ts
src/infrastructure/http/errors/prisma-error-mapper.ts
src/infrastructure/http/routes/authenticated-team-routes.ts
src/infrastructure/http/routes/trainer-routes.ts
src/main/config/swagger-output.json
tests/prisma-repositories.integration.test.ts
tests/trainer-capture.vitest.ts
tests/trainer-pokedex-http.test.ts
```

### Commit de documentação e evidências

```text
P01-RELATORIO-DIAGNOSTICO-RECAPTURA-ES2.md
P02-RELATORIO-IMPLEMENTACAO-RECAPTURA-ES2.md
P03-RELATORIO-VALIDACAO-POSTGRESQL-ES2.md
P04-RELATORIO-AUDITORIA-PRE-PUBLICACAO-ES2.md
P04-CHECKLIST-PUBLICACAO-ES2.md
P05-PLANO-FINAL-RELEASE-RECAPTURA-ES2.md
scripts/P03-validar-postgresql-isolado.ps1
scripts/P04-coletar-evidencias.ps1
```

Não entram em nenhum commit deste release: `P03-LOGS-*`, futuros `P04/P05-LOGS-*`, `.env`, `PLANO-CORRECAO-SWAGGER-E4.md`, `RELATORIO-18B-DEPLOY.md`, `RELATORIO-AUDITORIA-APRESENTACAO-E4.md` e `ROTEIRO-APRESENTACAO-E4.md`.

## Reconciliação segura do Git e README

Após autorização humana, trabalhar em árvore limpa de staging e conservar os artefatos C/D no disco. Primeiro obter e examinar o commit remoto, sem integrar automaticamente:

```powershell
git fetch origin main
git log --oneline --decorate HEAD..FETCH_HEAD
git diff --stat HEAD..FETCH_HEAD
git diff HEAD..FETCH_HEAD -- README.md
```

Critério de interrupção: SHA, alcance do diff ou arquivos remotos diferentes da evidência acima. Nesse caso, parar e revisar histórico; não presumir que a relação continua sendo “um commit à frente”.

Depois de criar os dois commits locais aprovados, reconciliar explicitamente:

```powershell
git merge --no-ff FETCH_HEAD
```

É esperado conflito ou sobreposição em `README.md`. Resolver manualmente preservando simultaneamente: (a) as orientações remotas de cloud deployment/PokéAPI gateways e (b) a regra P02 de unicidade somente ativa, recaptura com novo UUID, histórico, D01 e alerta de drift Prisma. Em seguida revisar somente o resultado do merge, reexecutar as verificações locais já aprovadas conforme a política da equipe e confirmar `git diff --check` antes de qualquer push. Nunca usar `pull`, `rebase` automático, `-X ours`, `-X theirs` ou descarte do README.

Comandos futuros de staging/commit, somente após esta revisão humana:

```powershell
git add -- README.md prisma/schema.prisma prisma/migrations/20261203000000_allow_recapture_after_release/migration.sql src/application/use-cases/capture-pokemon.ts src/application/use-cases/release-pokemon-capture.ts src/domain/errors/duplicate-capture-error.ts src/infrastructure/database/prisma/prisma-pokemon-capture-repository.ts src/infrastructure/http/errors/prisma-error-mapper.ts src/infrastructure/http/routes/authenticated-team-routes.ts src/infrastructure/http/routes/trainer-routes.ts src/main/config/swagger-output.json tests/prisma-repositories.integration.test.ts tests/trainer-capture.vitest.ts tests/trainer-pokedex-http.test.ts
git diff --cached --check
git commit -m "feat: allow recapture after release"

git add -- P01-RELATORIO-DIAGNOSTICO-RECAPTURA-ES2.md P02-RELATORIO-IMPLEMENTACAO-RECAPTURA-ES2.md P03-RELATORIO-VALIDACAO-POSTGRESQL-ES2.md P04-RELATORIO-AUDITORIA-PRE-PUBLICACAO-ES2.md P04-CHECKLIST-PUBLICACAO-ES2.md P05-PLANO-FINAL-RELEASE-RECAPTURA-ES2.md scripts/P03-validar-postgresql-isolado.ps1 scripts/P04-coletar-evidencias.ps1
git diff --cached --check
git commit -m "docs: record recapture validation and release plan"
```

O `git push origin main` só ocorre depois das verificações Neon/Render abaixo e da autorização final, considerando o risco de auto deploy.

## Neon — consultas somente leitura e decisão

Executar no console SQL do banco/branch de destino confirmado, sem colar URL, senha ou token em chat/logs:

```sql
SELECT current_database() AS database_name, version() AS postgresql_version;

SELECT migration_name, finished_at, applied_steps_count
FROM "_prisma_migrations"
ORDER BY finished_at NULLS LAST, migration_name;

SELECT indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public' AND tablename = 'captures'
ORDER BY indexname;

SELECT i.relname AS index_name, x.indisunique, x.indisvalid,
       pg_get_expr(x.indpred, x.indrelid) AS predicate
FROM pg_index x
JOIN pg_class i ON i.oid = x.indexrelid
JOIN pg_class t ON t.oid = x.indrelid
JOIN pg_namespace n ON n.oid = t.relnamespace
WHERE n.nspname = 'public'
  AND t.relname = 'captures'
  AND i.relname IN (
    'captures_trainerId_pokeApiId_key',
    'captures_trainerId_pokeApiId_active_key',
    'captures_trainerId_active_idx'
  )
ORDER BY i.relname;

SELECT migration_name, finished_at
FROM "_prisma_migrations"
WHERE migration_name = '20261203000000_allow_recapture_after_release';
```

Antes da migration, aprovar somente se o alvo/branch estiver correto, a associação Render→Neon estiver comprovada, a migration P02 estiver ausente, o índice global existir, o parcial estiver ausente, Auto-Deploy/Pre-Deploy estiverem controlados e a janela/responsável estiverem aprovados. Verificar locks imediatamente antes da execução. Backup/PITR e restauração não são exigidos por decisão humana registrada. Se a migration P02 já existir, parar e comparar a estrutura real antes de decidir; não reaplicar.

Após `prisma migrate deploy` autorizado, repetir as últimas três consultas. Aprovar somente se a migration aparecer, o índice parcial for único/válido com predicado `active = true`, o global estiver ausente e `captures_trainerId_active_idx` permanecer. Não usar `prisma db push`, `migrate reset` ou alteração manual de `_prisma_migrations`.

## Render — evidências e gates antes de push

Confirmado diretamente: ambiente Production; serviço principal `pokemon-manager-api` (`srv-dc7i3gpksfps73f31l8g`); repositório esperado; branch `main`; SHA publicado `a9b979ed38ffde73fff3db58852700a61c4cf00f`; último deploy live disparado por commit; Dockerfile; início padrão `node dist/src/main/server.js`; health check `/health`; logs/eventos/métricas disponíveis. O serviço secundário `pokemon-manager-api-e4` (`srv-dc7ho5d9fdbs73eqsuj0`) está suspenso, mas também possui Auto-Deploy por commit.

O Dockerfile tem estágio `migrate` com `prisma migrate deploy`, porém o estágio runtime usado pelo serviço não o executa e os logs do último deploy não evidenciam migration. Isso não comprova ausência de Pre-Deploy Command ou automação externa. Antes do push, confirmar no painel: Pre-Deploy/automação, associação da `DATABASE_URL` à branch Neon production sem expor valor, nomes de `DATABASE_URL`, `JWT_SECRET`, `NODE_ENV`, `PORT` e demais variáveis, e como o Auto-Deploy de ambos serviços será controlado.

Interrupção automática: Auto-Deploy ativo sem sequência coordenada, Pre-Deploy/automação desconhecido, vínculo Render→Neon não comprovado, branch/serviço incerto, health check inexistente/falho ou janela não aprovada. Resolver controlando/suspendendo o gatilho conforme procedimento autorizado antes do push.

## Ordem definitiva de publicação

1. Responsável aprova staging A/B e mantém C/D fora dos commits.
2. Fazer `fetch`, confirmar a divergência descrita e integrar manualmente o README sem perda de conteúdo.
3. Criar/revisar os commits locais aprovados; só então confirmar SHA pronto para publicação.
4. Confirmar Pre-Deploy/automação, vínculo Render→Neon, controle do Auto-Deploy dos dois serviços e janela; definir a ordem real a partir desses dados.
5. Se push não aciona deploy e a aplicação nova puder ser escolhida depois: push do commit aprovado, migrar Neon na janela, validar estrutura, então publicar a aplicação nova.
6. Se push aciona deploy ou Render executa migration automaticamente: não fazer push até que o mecanismo esteja controlado. Escolher uma janela em que banco e aplicação sejam aplicados de forma coordenada; durante a troca, suspender captura/liberação ou usar mecanismo equivalente aprovado.
7. Aplicar somente a migration versionada por `prisma migrate deploy`, verificar estrutura e então colocar a aplicação nova em serviço.
8. Executar smoke autenticado, monitorar e registrar evidências antes de encerrar.

## Compatibilidade, interrupção e recuperação

- Aplicação antiga + banco antigo: estado seguro, sem recaptura.
- Aplicação nova + banco antigo: integridade segura, mas recaptura recebe conflito do índice global; não anunciar a funcionalidade.
- Aplicação antiga + banco migrado: transitório e mais restritivo; não é rollback seguro após múltiplos históricos.
- Aplicação antiga + banco migrado com recapturas: **proibido**; pode falhar por depender da chave composta removida.
- Após dados de recaptura, não recriar o índice global. Recuperação preferida: pausar operações de captura/liberação, investigar e fazer roll-forward. Backup/PITR somente com confirmação do responsável Neon e entendimento explícito de perda de dados posterior ao ponto restaurado.
- Interromper antes da migration por: alvo/backup/janela indefinidos, lock ou erro de deploy, estrutura inesperada, auto deploy não controlado ou SHA divergente. Interromper após migration por: índice errado, health check falho, 5xx sustentado, recaptura incorreta ou aumento anormal de `P2002`/`P2034`.

## Smoke tests autenticados e monitoramento

Usar um treinador de teste autorizado e token mantido apenas na sessão do operador. Não registrar token/senha.

1. Login autenticado e `POST /api/v1/me/team/catch` para espécie nova: esperado `201` e UUID A ativo.
2. Repetir captura da mesma espécie: esperado `409`.
3. `DELETE /api/v1/me/team/{UUID A}`: esperado `200` e captura inativa.
4. Capturar a mesma espécie: esperado `201`, UUID B diferente de A.
5. Consultar histórico/equipe autenticados: histórico preserva A e B; equipe contém apenas B ativo.
6. Liberar por nome no endpoint legado, se ainda exposto: libera B; repetição retorna `200` com histórico de menor UUID conforme D01.

Monitorar por toda a janela: health check, taxas HTTP 409/5xx, logs `P2002`/`P2034`, duração/locks da migration, latência de captura e erro de autenticação. Critério final: estrutura Neon confirmada, aplicação no SHA esperado saudável, seis smoke checks aprovados e ausência de regressão sustentada no período acordado.

## Estado P05

**P05 ATUALIZADA — GATES OPERACIONAIS CONFIRMADOS PARA RELEASE CONTROLADO.** Em 03/12/2026, o responsável confirmou manualmente: (1) o Pre-Deploy Command do serviço principal está vazio; (2) a `DATABASE_URL` efetivamente configurada no serviço principal aponta para `pokemon_manager_cloud`, branch Neon `production`, sem exposição do valor; (3) o Auto-Deploy dos dois serviços está desligado. O Codex confirmou adicionalmente no Render `autoDeploy: no` e `autoDeployTrigger: off` para `pokemon-manager-api` e `pokemon-manager-api-e4`. A inicialização padrão do Dockerfile não executa migrations. O responsável autorizou expressamente o release controlado e aceitou o risco residual de ausência de backup/PITR obrigatório. Portanto, as pendências de Pre-Deploy/automação, vínculo Render→Neon, controle de Auto-Deploy, janela e autorização estão **CONFIRMADAS** para esta execução; não requerem nova inspeção de navegador. Backup, snapshot, PITR e teste de restauração permanecem dispensados como gate para este trabalho acadêmico. Permanecem válidos exclusivamente os critérios técnicos de interrupção deste plano: divergência de SHA, conflito não resolvido, alvo Neon incorreto, estrutura inesperada, lock impeditivo ou falha de migration. Esta atualização não autoriza deploy Render nem reativação de Auto-Deploy.
