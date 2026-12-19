<#
.SYNOPSIS
  Package a DX OS canvas plugin/app into a flat zip for Developer Apps import.

.DESCRIPTION
  Only the explicitly listed files are placed in the archive. Extra files in the
  source directory (README.md, audit notes, backups, screenshots) are never
  shipped, because the DX OS manifest validator is documented as strict and an
  unexpected entry can fail an otherwise valid package.

  The archive is flat: dx-app.json sits at the zip root, not inside a folder.

.EXAMPLE
  ./tools/pack-canvas-plugin.ps1 -Source dist/dxos-plugin/furniture-scene-composer -Output dist/furniture-scene-composer-plugin-0.2.3.zip
#>
[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)][string]$Source,
  [Parameter(Mandatory = $true)][string]$Output,
  [string[]]$Include = @('dx-app.json', 'index.html', 'canvas.nodes.json'),
  [switch]$Force
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

if (-not (Test-Path -LiteralPath $Source -PathType Container)) {
  throw "Source directory not found: $Source"
}
$sourcePath = (Resolve-Path -LiteralPath $Source).Path

$outPath = $Output
if (-not [System.IO.Path]::IsPathRooted($outPath)) {
  $outPath = Join-Path (Get-Location).Path $outPath
}
$outDir = Split-Path -Parent $outPath
if ($outDir -and -not (Test-Path -LiteralPath $outDir)) {
  New-Item -ItemType Directory -Path $outDir | Out-Null
}
if ((Test-Path -LiteralPath $outPath) -and -not $Force) {
  throw "Output already exists: $outPath (pass -Force to overwrite)"
}

$missing = @()
foreach ($name in $Include) {
  if (-not (Test-Path -LiteralPath (Join-Path $sourcePath $name) -PathType Leaf)) {
    $missing += $name
  }
}
if ($missing.Count -gt 0) {
  throw "Missing required file(s) in ${sourcePath}: $($missing -join ', ')"
}

# Validate JSON manifests before packaging so a broken package is never produced.
foreach ($name in $Include) {
  if ($name -like '*.json') {
    $full = Join-Path $sourcePath $name
    try {
      # Must read as UTF-8: the default Windows PowerShell encoding is the ANSI
      # codepage, which corrupts non-ASCII manifest text and fails the parse.
      Get-Content -LiteralPath $full -Raw -Encoding UTF8 | ConvertFrom-Json | Out-Null
    } catch {
      throw "Invalid JSON in ${full}: $($_.Exception.Message)"
    }
  }
}

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$zip = [System.IO.Compression.ZipFile]::Open($outPath, [System.IO.Compression.ZipArchiveMode]::Create)
try {
  foreach ($name in $Include) {
    [void][System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
      $zip,
      (Join-Path $sourcePath $name),
      $name,
      [System.IO.Compression.CompressionLevel]::Optimal
    )
  }
} finally {
  $zip.Dispose()
}

$check = [System.IO.Compression.ZipFile]::OpenRead($outPath)
try {
  Write-Host "Packaged $outPath"
  foreach ($entry in $check.Entries) {
    Write-Host ("  {0,8}  {1}" -f $entry.Length, $entry.FullName)
  }
} finally {
  $check.Dispose()
}
