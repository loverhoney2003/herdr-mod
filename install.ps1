# Install or update the mods in this repo. Existing copies are backed up first.
$ErrorActionPreference = 'Stop'
$app = if ($env:HERDR_APP_HOME) { $env:HERDR_APP_HOME } else { Join-Path $HOME '.config\herdr-app' }
if (-not (Test-Path -LiteralPath $app)) { throw "Herdr App folder not found: $app (install and open Herdr App first)" }
$backup = Join-Path $app ('mods-backup\' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
foreach ($dir in Get-ChildItem -LiteralPath (Join-Path $PSScriptRoot 'mods') -Directory) {
    $dest = Join-Path $app "mods\$($dir.Name)"
    if (Test-Path -LiteralPath $dest) {
        New-Item -ItemType Directory -Force $backup | Out-Null
        Copy-Item -LiteralPath $dest -Destination $backup -Recurse
        Write-Host "Backed up $($dir.Name) to $backup"
    }
    New-Item -ItemType Directory -Force $dest | Out-Null
    Get-ChildItem -LiteralPath $dir.FullName -File | Copy-Item -Destination $dest -Force
    Write-Host "Installed $($dir.Name)"
}
