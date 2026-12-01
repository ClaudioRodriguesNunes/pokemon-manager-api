const { spawnSync } = require('node:child_process');
const path = require('node:path');

const allowedDatabaseNames = new Set([
  'pokemon_manager_e4_test',
  'pokemon_manager_ci',
]);

function assertAuthorizedTestDatabase(databaseUrl) {
  if (!databaseUrl) {
    throw new Error('DATABASE_URL é obrigatória para testes com PostgreSQL.');
  }
  let url;
  try {
    url = new URL(databaseUrl);
  } catch {
    throw new Error('DATABASE_URL inválida para testes com PostgreSQL.');
  }
  const databaseName = url.pathname.replace(/^\//, '');
  if (url.protocol !== 'postgresql:' || !allowedDatabaseNames.has(databaseName)) {
    throw new Error(
      'Testes com PostgreSQL exigem um banco autorizado de teste; nenhum dado foi alterado.',
    );
  }
}

try {
  if (process.env.RUN_DB_TESTS !== '1') {
    throw new Error('Defina RUN_DB_TESTS=1 para executar testes com PostgreSQL.');
  }
  assertAuthorizedTestDatabase(process.env.DATABASE_URL);
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Falha na proteção do banco de testes.');
  process.exit(1);
}

const args = process.argv.slice(2);
const runner = args.shift();
const command = runner === '--runner=vitest'
  ? path.join(path.dirname(require.resolve('vitest')), 'vitest.mjs')
  : require.resolve('tsx/cli');
const commandArgs = runner === '--runner=vitest'
  ? args
  : ['--test', ...(runner ? [runner] : []), ...args];
const result = spawnSync(
  process.execPath,
  [command, ...commandArgs],
  { stdio: 'inherit', env: process.env },
);
process.exit(result.status ?? 1);
