# Restore a backup made by backup.ps1 / backup.sh. REPLACES the current database (and uploads, if given).
#   powershell -ExecutionPolicy Bypass -File scripts\restore.ps1 -DbFile backups\brgy-db-20261010-021500.dump [-FilesFile backups\brgy-uploads-20261010-021500.tar.gz] [-Yes]
param(
  [Parameter(Mandatory = $true)][string]$DbFile,
  [string]$FilesFile,
  [switch]$Yes
)
$ErrorActionPreference = "Stop"
Set-Location (Join-Path $PSScriptRoot "..")

function Invoke-Checked([string]$what, [scriptblock]$cmd) {
  & $cmd
  if ($LASTEXITCODE -ne 0) { throw "$what failed (exit code $LASTEXITCODE)" }
}

if (-not (Test-Path $DbFile)) { throw "Backup not found: $DbFile" }
if (-not $Yes) {
  $answer = Read-Host "This replaces ALL current data with $DbFile. Type 'restore' to continue"
  if ($answer -ne "restore") { Write-Host "cancelled"; exit 1 }
}

Write-Host "[restore] stopping the API so nothing writes during the restore..."
Invoke-Checked "stop server" { docker compose stop server }

Invoke-Checked "copy" { docker compose cp $DbFile db:/tmp/brgy-restore.dump }
# One transaction: if anything fails, the old data stays as it was.
Invoke-Checked "pg_restore" { docker compose exec -T db sh -c 'pg_restore -U $POSTGRES_USER -d $POSTGRES_DB --clean --if-exists --no-owner --single-transaction --exit-on-error /tmp/brgy-restore.dump' }
docker compose exec -T db rm -f /tmp/brgy-restore.dump | Out-Null

if ($FilesFile) {
  Write-Host "[restore] restoring uploaded files..."
  if (Test-Path "server\uploads") { Rename-Item "server\uploads" ("uploads.before-restore-" + (Get-Date -Format "yyyyMMdd-HHmmss")) }
  Invoke-Checked "tar" { tar -xzf $FilesFile -C server }
}

Invoke-Checked "start server" { docker compose start server }
Write-Host "[restore] done."
