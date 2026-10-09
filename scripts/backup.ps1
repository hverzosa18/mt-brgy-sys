# Barangay IS backup for Windows (PowerShell 5+ / 7). Same as backup.sh.
#   powershell -ExecutionPolicy Bypass -File scripts\backup.ps1
#   powershell -ExecutionPolicy Bypass -File scripts\backup.ps1 -KeepDays 30
# Schedule nightly with Task Scheduler (action: powershell.exe, arguments as above, "Start in" = the project folder).
param(
  [int]$KeepDays = 14,
  [string]$OutDir = "backups"
)
$ErrorActionPreference = "Stop"
Set-Location (Join-Path $PSScriptRoot "..")

function Invoke-Checked([string]$what, [scriptblock]$cmd) {
  & $cmd
  if ($LASTEXITCODE -ne 0) { throw "$what failed (exit code $LASTEXITCODE)" }
}

$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
$dbFile = Join-Path $OutDir "brgy-db-$stamp.dump"
$filesFile = Join-Path $OutDir "brgy-uploads-$stamp.tar.gz"

Write-Host "[backup] dumping database..."
# Dump inside the container and copy the file out: piping binary output through PowerShell would corrupt it.
Invoke-Checked "pg_dump" { docker compose exec -T db sh -c 'pg_dump -U $POSTGRES_USER -d $POSTGRES_DB -Fc --no-owner -f /tmp/brgy-backup.dump' }
Invoke-Checked "dump check" { docker compose exec -T db pg_restore --list /tmp/brgy-backup.dump | Out-Null }
Invoke-Checked "copy" { docker compose cp db:/tmp/brgy-backup.dump $dbFile }
docker compose exec -T db rm -f /tmp/brgy-backup.dump | Out-Null

if (Test-Path "server\uploads") {
  Write-Host "[backup] archiving uploaded files..."
  Invoke-Checked "tar" { tar -czf $filesFile -C server uploads }   # tar.exe ships with Windows 10+
}

Get-ChildItem -Path $OutDir -File -Filter "brgy-*" |
  Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-$KeepDays) } |
  ForEach-Object { Write-Host "[backup] removed old $($_.Name)"; Remove-Item $_.FullName }

$size = "{0:N1} MB" -f ((Get-Item $dbFile).Length / 1MB)
Write-Host "[backup] done: $dbFile ($size)"
