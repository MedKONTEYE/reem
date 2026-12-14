<#
.SYNOPSIS
  Prépare la base REEM sur le serveur MySQL/MariaDB fourni par XAMPP.

.DESCRIPTION
  XAMPP embarque MariaDB (10.4 dans la version 8.2), pas Oracle MySQL.
  Le schéma Prisma du REEM est compatible avec les deux : il a été validé
  sur MySQL 8.4.13 et sur MariaDB 10.4.32.

  Ce script ne modifie ni my.ini ni les binaires de XAMPP : il crée seulement
  la base `reem` et un utilisateur applicatif dédié.

.EXAMPLES
  .\scripts\mysql-xampp.ps1 init
  .\scripts\mysql-xampp.ps1 status
  .\scripts\mysql-xampp.ps1 init -RootPassword 'monMotDePasseRoot'
#>
[CmdletBinding()]
param(
  [ValidateSet('init', 'status')]
  [string]$Action = 'status',

  [string]$RootUser = 'root',
  [string]$RootPassword = '',

  [string]$AppUser = 'reem',
  [string]$AppPassword = 'reem',
  [string]$Database = 'reem',
  [int]$Port = 3306
)

$ErrorActionPreference = 'Stop'
$Mysql = 'C:\xampp\mysql\bin\mysql.exe'

if (-not (Test-Path $Mysql)) {
  throw "Client MySQL XAMPP introuvable : $Mysql. Vérifiez que XAMPP est installé."
}

function Test-XamppServer {
  try {
    $client = [System.Net.Sockets.TcpClient]::new()
    $client.Connect('127.0.0.1', $Port)
    $client.Close()
    return $true
  } catch {
    return $false
  }
}

function Invoke-Sql {
  param([string]$Sql, [switch]$AsApp)
  $file = Join-Path $env:TEMP ("reem-xampp-{0}.sql" -f ([guid]::NewGuid().ToString('N')))
  Set-Content -Path $file -Value $Sql -Encoding UTF8
  try {
    $args = @('--protocol=TCP', '--host', '127.0.0.1', '--port', $Port, '--default-character-set=utf8mb4', '--table')
    if ($AsApp) {
      $args += @('--user', $AppUser, "--password=$AppPassword", "--database=$Database")
    } else {
      $args += @('--user', $RootUser)
      if ($RootPassword) { $args += "--password=$RootPassword" }
    }
    Get-Content $file -Raw -Encoding UTF8 | & $Mysql @args
    if ($LASTEXITCODE -ne 0) { throw "Échec de l'exécution SQL (code $LASTEXITCODE)." }
  } finally {
    Remove-Item $file -ErrorAction SilentlyContinue
  }
}

if (-not (Test-XamppServer)) {
  Write-Host "Le serveur XAMPP n'écoute pas sur 127.0.0.1:$Port." -ForegroundColor Yellow
  Write-Host 'Démarrez « MySQL » dans le panneau de contrôle XAMPP, puis relancez ce script.'
  exit 1
}

switch ($Action) {
  'init' {
    $sql = @"
CREATE DATABASE IF NOT EXISTS ``$Database`` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS '$AppUser'@'localhost' IDENTIFIED BY '$AppPassword';
ALTER USER '$AppUser'@'localhost' IDENTIFIED BY '$AppPassword';
CREATE USER IF NOT EXISTS '$AppUser'@'127.0.0.1' IDENTIFIED BY '$AppPassword';
ALTER USER '$AppUser'@'127.0.0.1' IDENTIFIED BY '$AppPassword';
GRANT ALL PRIVILEGES ON *.* TO '$AppUser'@'localhost' WITH GRANT OPTION;
GRANT ALL PRIVILEGES ON *.* TO '$AppUser'@'127.0.0.1' WITH GRANT OPTION;
FLUSH PRIVILEGES;
"@
    Invoke-Sql -Sql $sql
    Write-Host "Base « $Database » et utilisateur « $AppUser » prêts." -ForegroundColor Green
    Write-Host "DATABASE_URL=`"mysql://${AppUser}:${AppPassword}@127.0.0.1:$Port/$Database`""
    Write-Host 'Étape suivante : npm run db:migrate puis npm run db:seed.'
  }

  'status' {
    Invoke-Sql -Sql "SELECT VERSION() AS version, @@port AS port, @@character_set_server AS charset, @@collation_server AS collation; SHOW DATABASES;"
    Invoke-Sql -Sql "SELECT COUNT(*) AS tables_metier FROM information_schema.tables WHERE table_schema = '$Database' AND table_name NOT LIKE '\_%';" -AsApp
  }
}
