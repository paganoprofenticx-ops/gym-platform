# Aplica un archivo de migración a la BD configurada en .env.local.
# Divide el archivo en sentencias individuales (respetando $$ ... $$) porque
# `supabase db query --file` ejecuta una única sentencia preparada.
# Uso: powershell -ExecutionPolicy Bypass -File scripts\apply-migration.ps1 -MigrationFile supabase\migrations\0008_...
param([Parameter(Mandatory = $true)][string]$MigrationFile)

$ErrorActionPreference = 'Stop'
$root = Get-Location
$envFile = Join-Path $root '.env.local'
foreach ($line in Get-Content $envFile) {
  if ($line -match '^\s*#|^\s*$') { continue }
  $parts = $line -split '=', 2
  if ($parts.Count -eq 2) {
    Set-Item -Path "env:$($parts[0].Trim())" -Value $parts[1].Trim()
  }
}

$raw = $env:SUPABASE_DB_URL.Trim()
$m = [regex]::Match($raw, '^(postgres(?:ql)?://)([^:@/]+):(.+)@([^/@]+)(?::(\d+))?(/.*)?$')
if (-not $m.Success) { throw 'SUPABASE_DB_URL inválida' }
$user = [uri]::EscapeDataString($m.Groups[2].Value)
$pass = [uri]::EscapeDataString($m.Groups[3].Value)
$port = if ($m.Groups[5].Success) { ':' + $m.Groups[5].Value } else { '' }
$path = if ($m.Groups[6].Success) { $m.Groups[6].Value } else { '/postgres' }
$url = $m.Groups[1].Value + $user + ':' + $pass + '@' + $m.Groups[4].Value + $port + $path

$fullPath = Join-Path $root $MigrationFile
if (-not (Test-Path $fullPath)) { throw "No existe $fullPath" }

$tempDir = Join-Path $env:TEMP "gym-platform-sql-$([guid]::NewGuid().ToString('N'))"
New-Item -ItemType Directory -Path $tempDir | Out-Null
try {
  $count = [int](node (Join-Path $root 'scripts/split-sql.mjs') $fullPath $tempDir | Select-Object -Last 1)
  for ($i = 1; $i -le $count; $i++) {
    $stmt = Join-Path $tempDir ("stmt-{0:D3}.sql" -f $i)
    supabase db query --db-url $url --file $stmt
    if ($LASTEXITCODE -ne 0) { throw "Falló la sentencia $i de $count en $MigrationFile" }
  }
  Write-Host "Migración aplicada ($count sentencias): $MigrationFile" -ForegroundColor Green
} finally {
  Remove-Item -Recurse -Force $tempDir -ErrorAction SilentlyContinue
}
