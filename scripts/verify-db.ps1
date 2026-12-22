# Verifica el esquema/RLS contra la BD configurada en .env.local e intenta
# regenerar los tipos oficiales (requiere Docker/Podman para pg-meta).
# Uso: powershell -ExecutionPolicy Bypass -File scripts\verify-db.ps1

$ErrorActionPreference = 'Continue'
$envFile = Join-Path (Get-Location) ".env.local"

if (-not (Test-Path $envFile)) {
  throw "No existe .env.local. Copiá .env.example y completá los valores de Supabase."
}

foreach ($line in Get-Content $envFile) {
  if ($line -match '^\s*#|^\s*$') { continue }
  $parts = $line -split '=', 2
  if ($parts.Count -eq 2) {
    $name = $parts[0].Trim()
    $value = $parts[1].Trim().Trim('"', "'")
    Set-Item -Path "env:$name" -Value $value
  }
}

if (-not $env:SUPABASE_DB_URL) {
  throw "SUPABASE_DB_URL no está configurado en .env.local"
}

# El password de Supabase puede incluir @, /, !, *, etc., por eso se parsea
# anclando al último '@' (el host nunca lo contiene) y se codifica con EscapeDataString.
$rawUrl = $env:SUPABASE_DB_URL.Trim()
$match = [regex]::Match(
  $rawUrl,
  '^(postgres(?:ql)?://)([^:@/]+):(.+)@([^/@]+)(?::(\d+))?(/.*)?$'
)
if (-not $match.Success) {
  throw 'SUPABASE_DB_URL no tiene un formato válido (postgresql://usuario:password@host:puerto/db)'
}
$encodedUser = [uri]::EscapeDataString($match.Groups[2].Value)
$encodedPass = [uri]::EscapeDataString($match.Groups[3].Value)
$port = if ($match.Groups[5].Success) { ':' + $match.Groups[5].Value } else { '' }
$path = if ($match.Groups[6].Success) { $match.Groups[6].Value } else { '/postgres' }
$encodedUrl = $match.Groups[1].Value + $encodedUser + ':' + $encodedPass + '@' + $match.Groups[4].Value + $port + $path

Write-Host "1/2 Verificando tablas, RLS, funciones, buckets y aislamiento..." -ForegroundColor Cyan
supabase db query --db-url $encodedUrl --file (Join-Path (Get-Location) "supabase\verify_stage2.sql")
if ($LASTEXITCODE -ne 0) { throw "La verificación de BD falló" }

Write-Host "2/2 Intentando generar tipos oficiales..." -ForegroundColor Cyan
$typesFile = Join-Path (Get-Location) "src\types\supabase.generated.ts"
$generated = supabase gen types typescript --db-url $encodedUrl --schema public
if ($LASTEXITCODE -eq 0 -and $generated -match 'export type Database') {
  Set-Content -Path $typesFile -Value $generated -Encoding utf8
  Write-Host "Tipos oficiales generados en $typesFile" -ForegroundColor Green
} else {
  Write-Host "AVISO: la generación de tipos requiere Docker/Podman (pg-meta) o SUPABASE_ACCESS_TOKEN con --project-id." -ForegroundColor Yellow
  Write-Host "Se mantiene src/types/database.ts (tipado manual verificado contra el esquema)." -ForegroundColor Yellow
}

Write-Host "Listo: esquema y RLS verificados contra tu proyecto Supabase." -ForegroundColor Green
