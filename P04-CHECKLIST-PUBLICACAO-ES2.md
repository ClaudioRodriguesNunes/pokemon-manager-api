# P04 — Checklist de publicação controlada da recaptura

Status: **P04 AUDITADA — AGUARDANDO DECISÃO HUMANA**. A coleta local `P04-LOGS-20261203-205537` foi aprovada; cada fase de publicação continua exigindo autorização humana explícita do responsável indicado.

| Fase | Pré-condições e operação futura | Evidência / aprovação | Interrupção e recuperação | Autorização |
| --- | --- | --- | --- | --- |
| 1. Conjunto de arquivos | Revisar classificação P04; incluir somente itens A e B aprovados. | Lista de staging revisada, sem `.env`, logs ou documentos D. | Item indevido: retirar do plano de staging, sem apagar arquivo. | Responsável do projeto |
| 2. Versionamento | Criar commit(s) após revisão humana. Proposta: commit funcional P02; commit de documentação/evidências P01–P04. | SHA local do(s) commit(s), `git diff --check` limpo. | Não publicar; corrigir escopo ou conteúdo em novo ciclo. | Responsável do projeto |
| 3. Remoto | Executar externamente `git ls-remote --heads origin main`; comparar SHA com o HEAD local que será publicado. | SHA remoto registrado e histórico examinado se divergente. | Divergência: parar; não presumir adiantamento/atraso. | Responsável do projeto |
| 4. Neon: proteção | Confirmar banco/branch, PostgreSQL, cadeia de migrations, backup/PITR e procedimento de restauração. Fazer backup/snapshot conforme capacidade efetiva. | Identificador do destino, evidência de backup e plano de recuperação testável. | Sem backup/PITR ou alvo ambíguo: não migrar. | DBA/responsável Neon |
| 5. Janela e compatibilidade | Confirmar commit da aplicação, janela, responsáveis e monitoramento. Preferir impedir temporariamente novas capturas/liberações durante a troca de índice, ou manter a aplicação antiga enquanto o banco ainda estiver antigo. | Janela aprovada; plano de comunicação e métricas de 409/P2002/P2034. | Incompatibilidade, lock prolongado ou tráfego sem controle: abortar antes da migration. | Responsável técnico |
| 6. Migration | Executar exclusivamente `prisma migrate deploy` no alvo confirmado; nunca `db push`/`migrate reset`. Verificar migrations e os índices após a conclusão. | Migration P02 aplicada; índice parcial válido; índice global ausente; índice ativo preservado. | Falha antes da conclusão: parar e investigar. Após recapturas, não recriar índice global; usar roll-forward. | DBA/responsável Neon |
| 7. Aplicação | Publicar somente o commit aprovado no serviço Render correto, com build/start/health check confirmados. | Commit/branch publicados e health check saudável. | Falha de build/health: rollback da aplicação para release anterior, preservando schema novo. | Responsável Render |
| 8. Smoke autenticado | Em ambiente autorizado, testar captura inicial, 409 de duplicidade ativa, liberação, recaptura com UUID novo, histórico e equipe ativa. | Respostas HTTP e IDs registrados sem dados sensíveis. | Resultado divergente: suspender novas capturas se necessário, investigar; não fazer rollback físico destrutivo. | Responsável técnico |
| 9. Monitoramento | Observar logs, HTTP 409/5xx, `P2002`, `P2034`, latência e locks no período combinado. | Janela sem erro regressivo e métricas registradas. | Erros sustentados: rollback da aplicação ou roll-forward corretivo conforme diagnóstico. | Operação técnica |
| 10. Encerramento | Registrar SHAs, migration, evidências, incidentes e decisão final. | Relatório pós-publicação aprovado. | Evidência incompleta: manter mudança sob monitoramento. | Responsável do projeto |

## Verificações externas obrigatórias

- GitHub: HEAD de `main`, histórico em caso de SHA divergente e permissões de publicação.
- Neon: destino correto, versão, migrations aplicadas, índices, capacidade de backup/PITR, locks e plano de restauração.
- Render: serviço, branch/commit, build/start, health check, nomes (não valores) de variáveis, logs e monitoramento.

## Evidência P04 recebida

- Local: branch `main`, HEAD `8870cd99ce9c75091da28546fca08c55af692ca7`, `git diff --check` aprovado e códigos locais `0`.
- Remoto: ainda pendente; `07-head-remoto.log` registra consulta não solicitada.
- Neon e Render: não consultados, conforme escopo; permanecem bloqueadores de publicação.

## Atualização P05

- `origin` local foi confirmado como o repositório GitHub esperado, sem expor URL sensível.
- Evidência fornecida pelo responsável: `origin/main` está um commit à frente e altera somente `README.md`; a reconciliação deve preservar as mudanças remotas de cloud/PokéAPI e as mudanças locais de recaptura.
- O procedimento detalhado, incluindo consultas Neon, inspeção Render, staging e smoke tests, está em `P05-PLANO-FINAL-RELEASE-RECAPTURA-ES2.md`.

## Matriz de compatibilidade

| Cenário | Situação | Decisão operacional |
| --- | --- | --- |
| A. Aplicação antiga + banco antigo | Regra histórica permanece consistente, sem recaptura. | Seguro antes da janela. |
| B. Aplicação antiga + banco migrado | Continua mais restritiva; impede recaptura, mas não corrompe dados. | Limitado; não manter além da janela. |
| C. Aplicação nova + banco antigo | A pré-validação permite recaptura, mas o índice global a rejeita como conflito. | Seguro quanto à integridade, mas funcionalidade incompleta; não anunciar recaptura. |
| D. Aplicação nova + banco migrado | Índice parcial e aplicação têm o mesmo contrato. | Estado alvo aprovado pela P03 local. |
| E. Aplicação antiga + banco migrado com múltiplos históricos | Código antigo usa `findUnique` na chave removida; pode falhar em runtime/geração e não interpreta a nova história. | Proibido; não fazer rollback da aplicação antiga após haver múltiplas capturas históricas. |

## Recuperação

- **Aplicação:** rollback para artefato compatível somente enquanto não houver dependência da chave composta removida. Após dados de recaptura, preferir correção/roll-forward.
- **Banco:** não recriar o índice global depois de múltiplos históricos; ele falhará ou exigirá perda/consolidação de histórico. Restaurar somente via backup/PITR aprovado e entendido como recuperação de dados, não como procedimento padrão de rollback.
- **Dados e tráfego:** se um problema surgir durante a janela, interromper captura/liberação antes de qualquer medida irreversível.
