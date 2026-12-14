<#
.SYNOPSIS
  Gère une instance MySQL 8.4 LTS locale et portable pour le développement du REEM.

.DESCRIPTION
  Ne nécessite ni Docker ni droits administrateur.
  L'instance écoute uniquement sur 127.0.0.1:3307 (XAMPP occupe souvent 3306)
  et stocke ses fichiers dans .local/mysql (ignoré par Git).

.EXAMPLES
  .\scripts\mysql-local.ps1 setup     # première installation complète
  .\scripts\mysql-local.ps1 start
  .\scripts\mysql-local.ps1 status
  .\scripts\mysql-local.ps1 stop
#>
[CmdletBinding()]
param(
  [ValidateSet('setup', 'start', 'stop', 'status', 'create-db')]
  [string]$Action = 'status'
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

$Root         = Split-Path -Parent $PSScriptRoot
$LocalDir     = Join-Path $Root '.local'
$Base         = Join-Path $LocalDir 'mysql'
$Data         = Join-Path $Base 'data'
$Ini          = Join-Path $Base 'my.ini'
$Mysqld       = Join-Path $Base 'bin\mysqld.exe'
$Mysql        = Join-Path $Base 'bin\mysql.exe'
$Mysqladmin   = Join-Path $Base 'bin\mysqladmin.exe'

$MysqlVersion = '8.4.13.1'
$ArchiveName  = "mysql-$MysqlVersion-winx64.zip"
$DownloadUrl  = "https://cdn.mysql.com/Downloads/MySQL-8.4/$ArchiveName"

$Port         = 3307
$RootUser     = 'root'
$AppDb        = 'reem'
$AppUser      = 'reem'
$AppPassword  = 'reem'

function Test-Port {
  param([int]$PortNumber)
  try {
    $client = [System.Net.Sockets.TcpClient]::new()
    $client.Connect('127.0.0.1', $PortNumber)
    $client.Close()
    return $true
  } catch {
    return $false
  }
}

function Wait-Ready {
  param([int]$TimeoutSeconds = 90)
  $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
  while ((Get-Date) -lt $deadline) {
    if (Test-Port -PortNumber $Port) {
      & $Mysqladmin --protocol=TCP --host=127.0.0.1 --port=$Port --user=$RootUser ping 2>$null | Out-Null
      if ($LASTEXITCODE -eq 0) { return $true }
    }
    Start-Sleep -Milliseconds 800
  }
  return $false
}

function Write-Config {
  $content = @"
[mysqld]
basedir=$Base
datadir=$Data
port=$Port
bind-address=127.0.0.1
mysqlx=0
character-set-server=utf8mb4
collation-server=utf8mb4_0900_ai_ci
default-time-zone=+00:00
max_connections=100
"@
  Set-Content -Path $Ini -Value $content -Encoding ASCII
}

function Install-Mysql {
  if (Test-Path $Mysqld) {
    Write-Host "Binaires MySQL déjà présents : $Base"
    return
  }

  New-Item -ItemType Directory -Force -Path $LocalDir | Out-Null
  $archive = Join-Path $LocalDir $ArchiveName

  if (-not (Test-Path $archive)) {
    Write-Host "Téléchargement de MySQL $MysqlVersion (environ 270 Mo)…"
    # Téléchargement en flux (pas de mise en mémoire complète, curl.exe absent de certains postes).
    Add-Type -AssemblyName System.Net.Http
    $client = [System.Net.Http.HttpClient]::new()
    $client.Timeout = [TimeSpan]::FromMinutes(30)
    try {
      $response = $client.GetAsync($DownloadUrl, [System.Net.Http.HttpCompletionOption]::ResponseHeadersRead).GetAwaiter().GetResult()
      $response.EnsureSuccessStatusCode() | Out-Null
      $inputStream = $response.Content.ReadAsStreamAsync().GetAwaiter().GetResult()
      $fileStream = [System.IO.File]::Create($archive)
      try { $inputStream.CopyTo($fileStream) } finally { $fileStream.Dispose(); $inputStream.Dispose() }
    } finally {
      $client.Dispose()
    }
    Write-Host "Archive téléchargée : $([math]::Round((Get-Item $archive).Length / 1MB, 1)) Mo"
  }

  Write-Host 'Extraction de l’archive…'
  Expand-Archive -Path $archive -DestinationPath $LocalDir -Force

  $extracted = Join-Path $LocalDir "mysql-$MysqlVersion-winx64"
  if (Test-Path $Base) { Remove-Item -Recurse -Force $Base }
  Move-Item -Path $extracted -Destination $Base

  if (-not (Test-Path $Mysqld)) { throw "mysqld.exe introuvable après extraction." }
  Write-Host "Binaires installés dans $Base"
}

function Initialize-DataDirectory {
  if (Test-Path (Join-Path $Data 'mysql')) {
    Write-Host 'Répertoire de données déjà initialisé.'
    return
  }
  Write-Host 'Initialisation du répertoire de données (root sans mot de passe, écoute locale uniquement)…'
  Write-Config
  & $Mysqld "--defaults-file=$Ini" --initialize-insecure --console
  if ($LASTEXITCODE -ne 0) { throw 'Échec de l’initialisation de la base.' }
}

function Start-Server {
  if (Test-Port -PortNumber $Port) {
    Write-Host "MySQL écoute déjà sur 127.0.0.1:$Port."
    return
  }
  if (-not (Test-Path $Ini)) { Write-Config }
  Write-Host "Démarrage de MySQL sur 127.0.0.1:$Port…"
  Start-Process -FilePath $Mysqld -ArgumentList "--defaults-file=`"$Ini`"" -WindowStyle Hidden
  if (-not (Wait-Ready)) { throw "MySQL n’a pas répondu dans le délai imparti. Voir $LocalDir pour les journaux." }
  Write-Host 'MySQL est prêt.'
}

function Stop-Server {
  if (-not (Test-Port -PortNumber $Port)) {
    Write-Host 'MySQL ne tourne pas.'
    return
  }
  & $Mysqladmin --protocol=TCP --host=127.0.0.1 --port=$Port --user=$RootUser shutdown
  Start-Sleep -Seconds 2
  if (Test-Port -PortNumber $Port) { throw 'Arrêt refusé : un processus écoute encore sur le port.' }
  Write-Host 'MySQL arrêté proprement.'
}

function New-Database {
  Write-Host "Création de la base « $AppDb » et de l’utilisateur applicatif…"
  $sql = @"
CREATE DATABASE IF NOT EXISTS ``$AppDb`` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
CREATE USER IF NOT EXISTS '$AppUser'@'localhost' IDENTIFIED BY '$AppPassword';
ALTER USER '$AppUser'@'localhost' IDENTIFIED BY '$AppPassword';
GRANT ALL PRIVILEGES ON *.* TO '$AppUser'@'localhost' WITH GRANT OPTION;
FLUSH PRIVILEGES;
"@
  $tempFile = Join-Path $env:TEMP 'reem-create-db.sql'
  Set-Content -Path $tempFile -Value $sql -Encoding UTF8
  Get-Content -Path $tempFile -Raw | & $Mysql --protocol=TCP --host=127.0.0.1 --port=$Port --user=$RootUser --default-character-set=utf8mb4
  if ($LASTEXITCODE -ne 0) { throw 'Échec de la création de la base.' }
  Write-Host "Base prête : mysql://$AppUser`:$AppPassword@127.0.0.1:$Port/$AppDb"
}

function Show-Status {
  if (-not (Test-Port -PortNumber $Port)) {
    Write-Host "MySQL n’écoute pas sur 127.0.0.1:$Port (arrêté)."
    exit 1
  }
  & $Mysql --protocol=TCP --host=127.0.0.1 --port=$Port --user=$RootUser --table --execute="SELECT VERSION() AS version, @@port AS port, @@character_set_server AS charset, @@collation_server AS collation;"
  & $Mysql --protocol=TCP --host=127.0.0.1 --port=$Port --user=$RootUser --table --execute="SHOW DATABASES;"
}

switch ($Action) {
  'setup' {
    Install-Mysql
    Initialize-DataDirectory
    Start-Server
    New-Database
    Show-Status
  }
  'start' { Start-Server }
  'stop' { Stop-Server }
  'status' { Show-Status }
  'create-db' {
    Start-Server
    New-Database
  }
}
