# Test Runner · Modul 17 · Mengenal Framework & Anatomi Project (NestJS 12 ESM)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$gagal = 0

function Assert-Run([string]$Nama, [scriptblock]$Aksi) {
    try {
        & $Aksi
        Write-Host "LULUS  $Nama"
    }
    catch {
        Write-Host "GAGAL  $Nama : $_"
        $script:gagal++
    }
}

Write-Host "=== Menguji kode Modul 17 NestJS 12 (Pure ESM + TypeScript 7) ==="

$kodeProj = Join-Path $PSScriptRoot 'antrerapi-anatomi'
if (-not (Test-Path (Join-Path $kodeProj 'node_modules'))) {
    throw "node_modules di kode/antrerapi-anatomi belum terpasang. Jalankan pnpm install terlebih dahulu."
}

$solusiRoot = Join-Path $root 'solusi'
if (-not (Test-Path (Join-Path $solusiRoot 'node_modules'))) {
    throw "node_modules di solusi belum terpasang. Jalankan pnpm install di folder solusi terlebih dahulu."
}

Assert-Run 'kode/antrerapi-anatomi (typecheck tsc --noEmit)' {
    $out = pnpm --dir $kodeProj run typecheck 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw $out }
}

Assert-Run 'kode/antrerapi-anatomi (build dist/ + smoke ESM Node 26)' {
    $buildOut = pnpm --dir $kodeProj run build 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw $buildOut }
    try {
        $smokeOut = pnpm --dir $kodeProj run smoke 2>&1 | Out-String
        if ($LASTEXITCODE -ne 0 -or $smokeOut -notmatch 'ESM_SMOKE_OK') { throw $smokeOut }
    }
    finally {
        Remove-Item -Recurse -Force (Join-Path $kodeProj 'dist') -ErrorAction SilentlyContinue
    }
}

Assert-Run 'kode/antrerapi-anatomi (vitest Express 5 & Fastify 5)' {
    $out = pnpm --dir $kodeProj test 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw $out }
}

foreach ($n in 1..4) {
    Assert-Run "solusi/latihan-$n (typecheck + vitest)" {
        $tscOut = pnpm --dir $solusiRoot exec tsc -p ".\latihan-$n\tsconfig.json" --noEmit 2>&1 | Out-String
        if ($LASTEXITCODE -ne 0) { throw $tscOut }
        $testOut = pnpm --dir $solusiRoot exec vitest run "latihan-$n" 2>&1 | Out-String
        if ($LASTEXITCODE -ne 0) { throw $testOut }
    }
}

if ($gagal -gt 0) {
    Write-Error "Ada $gagal pemeriksaan gagal."
    exit 1
}
Write-Host "SEMUA LULUS (7/7 pemeriksaan Modul 17 NestJS)."
