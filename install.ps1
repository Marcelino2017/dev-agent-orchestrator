# Instala el orquestador en un proyecto: .\install.ps1 [ruta-del-proyecto] [opciones]
$ErrorActionPreference = 'Stop'
$dir = Split-Path -Parent $MyInvocation.MyCommand.Path
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { Write-Error 'Se requiere Node.js >= 18'; exit 1 }
& node (Join-Path $dir 'bin/orchestrator.mjs') install @args
exit $LASTEXITCODE
