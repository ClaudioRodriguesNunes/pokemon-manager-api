const allowedDatabaseNames = new Set([
  'pokemon_manager_e4_test',
  'pokemon_manager_ci',
]);

/**
 * Refuses database-writing test suites unless the connection URL explicitly
 * targets one of the disposable databases reserved for automated tests.
 * The URL is deliberately never included in errors or logs.
 */
export function assertAuthorizedTestDatabase(
  databaseUrl = process.env.DATABASE_URL,
): void {
  if (!databaseUrl) {
    throw new Error('DATABASE_URL é obrigatória para testes com PostgreSQL.');
  }

  let url: URL;
  try {
    url = new URL(databaseUrl);
  } catch {
    throw new Error('DATABASE_URL inválida para testes com PostgreSQL.');
  }

  const databaseName = url.pathname.replace(/^\//, '');
  if (
    url.protocol !== 'postgresql:' ||
    !allowedDatabaseNames.has(databaseName)
  ) {
    throw new Error(
      'Testes com PostgreSQL exigem um banco autorizado de teste; nenhum dado foi alterado.',
    );
  }
}
