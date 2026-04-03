# Creates PhishSentry-upload.zip for Chrome Web Store (excludes dev tooling).
# Run from repo root: powershell -ExecutionPolicy Bypass -File scripts/package-store.ps1
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$items = @(
  "manifest.json",
  "background.js",
  "content.js",
  "popup.html",
  "popup.css",
  "popup.js",
  "dashboard.html",
  "dashboard.css",
  "dashboard.js",
  "icons"
)

$out = Join-Path $root "PhishSentry-upload.zip"
if (Test-Path $out) { Remove-Item $out -Force }

Compress-Archive -Path $items -DestinationPath $out -Force
Write-Host "Created $out"
