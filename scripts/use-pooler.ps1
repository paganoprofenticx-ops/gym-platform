# Detecta la región del proyecto Supabase y actualiza SUPABASE_DB_URL
# para usar Session Pooler (IPv4), manteniendo el resto de .env.local intacto.
$ErrorActionPreference = 'Continue'
$envFile = Join-Path (Get-Location) '.env.local'
$lines = Get-Content $envFile
$raw = ($lines | Where-Object { $_ -like 'SUPABASE_DB_URL=*' }) -split '=', 2
if ($raw.Count -ne 2) { throw 'SUPABASE_DB_URL no encontrado en .env.local' }

$match = [regex]::Match($raw[1].Trim(), '^(postgres(?:ql)?://)([^:@/]+):(.+)@([^/@]+)(?::(\d+))?(/.*)?$')
if (-not $match.Success) { throw 'No se pudo parsear SUPABASE_DB_URL' }

$password = $match.Groups[3].Value
$port = if ($match.Groups[5].Success) { ':' + $match.Groups[5].Value } else { ':5432' }
$path = if ($match.Groups[6].Success) { $match.Groups[6].Value } else { '/postgres' }
$apiUrl = ($lines | Where-Object { $_ -like 'NEXT_PUBLIC_SUPABASE_URL=*' }) -split '=', 2
if ($apiUrl.Count -ne 2) { throw 'NEXT_PUBLIC_SUPABASE_URL no encontrado en .env.local' }
$ref = ([System.Uri]$apiUrl[1].Trim()).Host -split '\.' | Select-Object -First 1
$user = "postgres.$ref"

$regions = @(
  'us-east-1','us-west-1','us-west-2','eu-west-1','eu-west-2','eu-central-1',
  'eu-north-1','ap-southeast-1','ap-southeast-2','ap-northeast-1','sa-east-1','ca-central-1'
)

foreach ($region in $regions) {
  $dbHost = "aws-0-$region.pooler.supabase.com"
  $encodedUser = [uri]::EscapeDataString($user)
  $encodedPass = [uri]::EscapeDataString($password)
  $candidate = "$($match.Groups[1].Value)$encodedUser`:$encodedPass@$dbHost$port$path"
  $null = supabase db query --db-url $candidate 'select 1' 2>$null
  if ($LASTEXITCODE -eq 0) {
    $newUrl = 'SUPABASE_DB_URL=' + $match.Groups[1].Value + $user + ':' + $password + '@' + $dbHost + $port + $path
    $updated = $lines | ForEach-Object {
      if ($_ -like 'SUPABASE_DB_URL=*') { $newUrl } else { $_ }
    }
    Set-Content -Path $envFile -Value $updated -Encoding utf8
    Write-Host "Región detectada: $region -> .env.local actualizado para Session Pooler" -ForegroundColor Green
    exit 0
  }
}

throw 'No se pudo conectar a ninguna región de pooler. Verificá la contraseña de BD en Supabase > Settings > Database.'
