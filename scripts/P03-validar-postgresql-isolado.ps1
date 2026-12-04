[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

# This script is intentionally the only component that creates and removes the
# disposable database. It never reads or changes .env.
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$timestamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$runToken = [guid]::NewGuid().ToString('N').Substring(0, 12)
$logsDir = Join-Path $projectRoot "P03-LOGS-$timestamp"
$containerName = "pokemon-manager-p03-$runToken"
$databaseName = 'pokemon_manager_e4_test'
$image = 'postgres:16-alpine'
$containerCreated = $false
$exitCode = 1

New-Item -ItemType Directory -Path $logsDir -Force | Out-Null

function Write-Log {
  param([string]$Message)
  $line = "$(Get-Date -Format 's') $Message"
  $line | Tee-Object -FilePath (Join-Path $logsDir '00-resumo-consolidado.log') -Append
}

function Invoke-Logged {
  param(
    [Parameter(Mandatory)][string]$Name,
    [Parameter(Mandatory)][scriptblock]$Command
  )
  $path = Join-Path $logsDir $Name
  try {
    & $Command 2>&1 | Tee-Object -FilePath $path
    $code = if ($null -eq $LASTEXITCODE) { 0 } else { $LASTEXITCODE }
  } catch {
    $_ | Out-String | Tee-Object -FilePath $path -Append
    $code = 1
  }
  Write-Log "${Name}: código de saída $code"
  if ($code -ne 0) { throw "Falha em $Name (código $code). Consulte $path." }
}

function Invoke-Psql {
  param([Parameter(Mandatory)][string]$Sql)
  # The client runs inside the new container; no connection string or password
  # is passed to the host shell or written to a log.
  & docker exec $containerName psql -X -v ON_ERROR_STOP=1 -U postgres -d $databaseName -At -c $Sql
  if ($LASTEXITCODE -ne 0) { throw 'Falha ao consultar o PostgreSQL temporário.' }
}

function Assert-LastExit {
  param([string]$Operation)
  if ($LASTEXITCODE -ne 0) { throw "$Operation falhou (código $LASTEXITCODE)." }
}

try {
  Write-Log 'P03 iniciada. Nenhum DATABASE_URL existente será usado.'
  $prisma = Join-Path $projectRoot 'node_modules/.bin/prisma.cmd'
  if (-not (Test-Path -LiteralPath $prisma)) { throw 'Prisma local não encontrado em node_modules; execute npm install fora deste script.' }
  if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { throw 'Docker não está disponível no PATH. Nenhum banco alternativo será utilizado.' }

  Invoke-Logged '01-ambiente.log' {
    docker version --format '{{.Server.Version}}'
    Assert-LastExit 'docker version'
    docker info --format '{{.ServerVersion}}'
    Assert-LastExit 'docker info'
    docker image inspect $image --format '{{.Id}}'
    Assert-LastExit 'docker image inspect'
  }
  Write-Log "Imagem $image já estava disponível; o script não executa docker pull."

  $bytes = New-Object byte[] 24
  [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  $temporaryPassword = ([Convert]::ToHexString($bytes)).ToLowerInvariant()
  $containerId = & docker run --detach --name $containerName --label 'p03.validation=true' --label "p03.run=$runToken" --publish '127.0.0.1::5432' --env "POSTGRES_DB=$databaseName" --env 'POSTGRES_USER=postgres' --env "POSTGRES_PASSWORD=$temporaryPassword" $image
  if ($LASTEXITCODE -ne 0 -or -not $containerId) { throw 'Não foi possível criar o contêiner PostgreSQL temporário.' }
  $containerCreated = $true
  $hostPort = (& docker port $containerName 5432/tcp).Trim()
  if ($LASTEXITCODE -ne 0 -or $hostPort -notmatch '^127\.0\.0\.1:(\d+)$') { throw 'O Docker não vinculou PostgreSQL exclusivamente a 127.0.0.1 em porta dinâmica.' }
  $port = $Matches[1]
  $inspect = & docker inspect $containerName --format '{{range.NetworkSettings.Ports}}{{range .}}{{.HostIp}}:{{.HostPort}}{{end}}{{end}}|{{index .Config.Labels "p03.validation"}}|{{index .Config.Labels "p03.run"}}'
  if ($LASTEXITCODE -ne 0 -or $inspect -ne "127.0.0.1:$port|true|$runToken") { throw 'A confirmação do contêiner, porta ou rótulos de isolamento falhou.' }
  $databaseUrl = "postgresql://postgres:$temporaryPassword@127.0.0.1:$port/${databaseName}?schema=public"
  $env:DATABASE_URL = $databaseUrl
  $env:RUN_DB_TESTS = '1'
  Write-Log "Contêiner novo confirmado: rótulo P03, host 127.0.0.1, porta dinâmica $port, banco autorizado $databaseName. Credenciais omitidas."
  Write-Log 'DATABASE_URL e RUN_DB_TESTS foram definidos somente neste processo PowerShell e seus processos-filho.'

  $ready = $false
  for ($attempt = 1; $attempt -le 30; $attempt += 1) {
    & docker exec $containerName pg_isready -U postgres -d $databaseName | Out-Null
    if ($LASTEXITCODE -eq 0) { $ready = $true; break }
    Start-Sleep -Seconds 1
  }
  if (-not $ready) { throw 'PostgreSQL temporário não ficou disponível em 30 segundos.' }
  Write-Log 'PostgreSQL respondeu a pg_isready.'

  $temporaryPrismaRoot = Join-Path $logsDir 'prisma-transition-work'
  $temporaryMigrations = Join-Path $temporaryPrismaRoot 'migrations'
  New-Item -ItemType Directory -Path $temporaryMigrations -Force | Out-Null
  Copy-Item (Join-Path $projectRoot 'prisma/schema.prisma') (Join-Path $temporaryPrismaRoot 'schema.prisma')
  Copy-Item (Join-Path $projectRoot 'prisma/migrations/migration_lock.toml') (Join-Path $temporaryMigrations 'migration_lock.toml')
  $migrationDirs = Get-ChildItem (Join-Path $projectRoot 'prisma/migrations') -Directory | Sort-Object Name
  $latestMigration = $migrationDirs | Select-Object -Last 1
  if ($latestMigration.Name -ne '20261203000000_allow_recapture_after_release') { throw 'A migration P02 esperada não é a última; a prova de transição foi interrompida.' }
  foreach ($migration in ($migrationDirs | Select-Object -First ($migrationDirs.Count - 1))) { Copy-Item $migration.FullName $temporaryMigrations -Recurse }

  $previousSchema = Join-Path $temporaryPrismaRoot 'schema.prisma'
  # Prisma searches the working directory for .env. Run it from the copied
  # migration directory so the project's operational .env cannot override the
  # in-memory DATABASE_URL for this disposable container.
  Invoke-Logged '02-migrations-anteriores.log' {
    Push-Location $temporaryPrismaRoot
    try {
      & $prisma migrate deploy --schema $previousSchema
      Assert-LastExit 'Aplicação das migrations anteriores'
    } finally { Pop-Location }
  }
  Invoke-Logged '03-preparacao-historico.log' {
    Invoke-Psql 'INSERT INTO "trainers" ("id","name","nameNormalized","age","city","email","role") VALUES (''00000000-0000-0000-0000-000000000301'',''P03 Transition'',''p03 transition'',30,''Pallet'',''p03-transition@example.test'',''USER''); INSERT INTO "captures" ("id","trainerId","active","pokeApiId","name","types","hp","attack","defense","specialAttack","specialDefense","speed") VALUES (''00000000-0000-0000-0000-000000000302'',''00000000-0000-0000-0000-000000000301'',false,25,''pikachu'',ARRAY[''electric''],35,55,40,50,50,90);'
  }
  Copy-Item $latestMigration.FullName $temporaryMigrations -Recurse
  Invoke-Logged '04-migrations-aplicadas.log' {
    Push-Location $temporaryPrismaRoot
    try {
      & $prisma migrate deploy --schema $previousSchema
      Assert-LastExit 'Aplicação da migration P02'
      & $prisma migrate status --schema $previousSchema
      Assert-LastExit 'Status das migrations'
    } finally { Pop-Location }
  }

  Invoke-Logged '05-verificacao-indices.log' {
    Invoke-Psql "SELECT indexname || '|' || indexdef FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'captures' AND indexname IN ('captures_trainerId_pokeApiId_active_key','captures_trainerId_pokeApiId_key','captures_trainerId_active_idx') ORDER BY indexname;"
    Invoke-Psql "SELECT i.relname || '|' || x.indisunique || '|' || x.indisvalid || '|' || pg_get_expr(x.indpred, x.indrelid) FROM pg_index x JOIN pg_class i ON i.oid=x.indexrelid JOIN pg_class t ON t.oid=x.indrelid JOIN pg_namespace n ON n.oid=t.relnamespace WHERE n.nspname='public' AND t.relname='captures' AND i.relname='captures_trainerId_pokeApiId_active_key';"
    Invoke-Psql "DO `$`$ BEGIN IF EXISTS (SELECT 1 FROM pg_class WHERE relname='captures_trainerId_pokeApiId_key') THEN RAISE EXCEPTION 'old global index still exists'; END IF; IF NOT EXISTS (SELECT 1 FROM pg_index x JOIN pg_class i ON i.oid=x.indexrelid WHERE i.relname='captures_trainerId_pokeApiId_active_key' AND x.indisunique AND x.indisvalid AND pg_get_expr(x.indpred,x.indrelid) ILIKE '%active%true%') THEN RAISE EXCEPTION 'partial unique active index invalid'; END IF; IF NOT EXISTS (SELECT 1 FROM pg_class WHERE relname='captures_trainerId_active_idx') THEN RAISE EXCEPTION 'active team index missing'; END IF; END `$`$;"
  }
  Invoke-Logged '06-transicao-historico.log' {
    Invoke-Psql 'INSERT INTO "captures" ("id","trainerId","active","pokeApiId","name","types","hp","attack","defense","specialAttack","specialDefense","speed") VALUES (''00000000-0000-0000-0000-000000000303'',''00000000-0000-0000-0000-000000000301'',false,25,''pikachu'',ARRAY[''electric''],35,55,40,50,50,90),(''00000000-0000-0000-0000-000000000304'',''00000000-0000-0000-0000-000000000301'',true,25,''pikachu'',ARRAY[''electric''],35,55,40,50,50,90); SELECT count(*) FROM "captures" WHERE "trainerId"=''00000000-0000-0000-0000-000000000301'' AND "pokeApiId"=25;'
    Invoke-Psql 'DO $$ BEGIN IF (SELECT count(*) FROM "captures" WHERE "trainerId"=''00000000-0000-0000-0000-000000000301'' AND "pokeApiId"=25 AND "active") <> 1 THEN RAISE EXCEPTION ''transition did not preserve history and one active capture''; END IF; END $$;'
  }

  Invoke-Logged '07-testes-integracao.log' { Push-Location $projectRoot; try { npm run test:integration } finally { Pop-Location } }
  Invoke-Logged '08-testes-e2e.log' { Push-Location $projectRoot; try { npm run test:e2e } finally { Pop-Location } }
  $exitCode = 0
  Write-Log 'P03 concluída com êxito.'
} catch {
  Write-Log ("P03 interrompida: " + $_.Exception.Message)
} finally {
  Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue
  Remove-Item Env:RUN_DB_TESTS -ErrorAction SilentlyContinue
  if ($containerCreated) {
    & docker rm --force $containerName 2>&1 | Add-Content -Path (Join-Path $logsDir '09-limpeza-conteiner.log')
    Write-Log 'Contêiner P03 removido; logs preservados.'
  }
  Write-Log "Código de saída consolidado: $exitCode"
}

exit $exitCode
