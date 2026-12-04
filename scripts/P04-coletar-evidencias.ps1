[CmdletBinding()]
param(
  [switch]$IncludeRemoteHead
)

$ErrorActionPreference = 'Continue'
$ProgressPreference = 'SilentlyContinue'
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$timestamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$logsDir = Join-Path $projectRoot "P04-LOGS-$timestamp"
$gitSafeArgument = "safe.directory=$projectRoot"

New-Item -ItemType Directory -Path $logsDir -Force | Out-Null

function Write-Summary {
  param([string]$Message)
  $line = "$(Get-Date -Format 's') $Message"
  Add-Content -Path (Join-Path $logsDir '00-resumo-consolidado.log') -Value $line
  Write-Host $line
}

function Invoke-Evidence {
  param(
    [Parameter(Mandatory)][string]$Name,
    [Parameter(Mandatory)][scriptblock]$Action
  )
  $logPath = Join-Path $logsDir $Name
  $code = 0
  try {
    & $Action 2>&1 | Tee-Object -FilePath $logPath | ForEach-Object { Write-Host $_ }
    if ($null -ne $LASTEXITCODE) { $code = $LASTEXITCODE }
  } catch {
    $_ | Out-String | Tee-Object -FilePath $logPath -Append | ForEach-Object { Write-Host $_ }
    $code = 1
  }
  Write-Summary "${Name}: código de saída $code"
  return $code
}

function Invoke-SafeGit {
  param([Parameter(ValueFromRemainingArguments = $true)][string[]]$Arguments)
  & git -c $gitSafeArgument @Arguments
}

Write-Summary 'P04: coleta somente leitura iniciada.'
Write-Summary "Diretório: $projectRoot"

$codes = [ordered]@{}
$codes['01-identidade-git.log'] = Invoke-Evidence '01-identidade-git.log' {
  Invoke-SafeGit rev-parse --show-toplevel
  Invoke-SafeGit branch --show-current
  Invoke-SafeGit rev-parse HEAD
}
$codes['02-status-git.log'] = Invoke-Evidence '02-status-git.log' {
  Invoke-SafeGit status --short
}
$codes['03-diff-check.log'] = Invoke-Evidence '03-diff-check.log' {
  Invoke-SafeGit diff --check
}
$codes['04-alteracoes-rastreadas.log'] = Invoke-Evidence '04-alteracoes-rastreadas.log' {
  Invoke-SafeGit diff --name-status
  Invoke-SafeGit diff --stat
}
$codes['05-nao-rastreados.log'] = Invoke-Evidence '05-nao-rastreados.log' {
  Invoke-SafeGit ls-files --others --exclude-standard
}
$codes['06-candidatos-e-sensiveis.log'] = Invoke-Evidence '06-candidatos-e-sensiveis.log' {
  Write-Output 'Candidatos P02/P03/P04 e migration:'
  Get-ChildItem -Force -File -Path $projectRoot |
    Where-Object { $_.Name -match '^P0[1-4]-|^README\.md$' } |
    Select-Object -ExpandProperty Name
  Get-ChildItem -Force -Directory -Path (Join-Path $projectRoot 'prisma/migrations') |
    Where-Object { $_.Name -eq '20261203000000_allow_recapture_after_release' } |
    Select-Object -ExpandProperty FullName
  Write-Output 'Nomes sensíveis/temporários encontrados (somente nomes; nenhum conteúdo lido):'
  Get-ChildItem -Force -Recurse -File -Path $projectRoot -ErrorAction SilentlyContinue |
    Where-Object {
      $_.FullName -notmatch '\\(node_modules|\.git|P03-LOGS-|P04-LOGS-)\\' -and
      $_.Name -match '(?i)(^\.env$|\.pem$|\.key$|secret|credential|token|password)'
    } |
    ForEach-Object { $_.FullName.Substring($projectRoot.Length + 1) }
}

if ($IncludeRemoteHead) {
  $codes['07-head-remoto.log'] = Invoke-Evidence '07-head-remoto.log' {
    # No remote URL is queried or printed. This read-only command returns only
    # the advertised SHA and ref; it does not fetch objects or change Git state.
    Invoke-SafeGit ls-remote --heads origin main
  }
} else {
  'Consulta remota não solicitada. Use -IncludeRemoteHead para executar somente git ls-remote --heads origin main.' |
    Set-Content -Path (Join-Path $logsDir '07-head-remoto.log')
  $codes['07-head-remoto.log'] = 0
  Write-Summary '07-head-remoto.log: não solicitado'
}

Write-Summary 'Códigos de saída:'
$codes.GetEnumerator() | ForEach-Object {
  Write-Summary "$($_.Key)=$($_.Value)"
}
$overall = if ($codes.Values | Where-Object { $_ -ne 0 }) { 1 } else { 0 }
Write-Summary "Código de saída consolidado: $overall"
exit $overall
