# Test Runner · Modul 15 · Unit testing & TDD dasar (NestJS / TypeScript)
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

$tscBin = Join-Path $PSScriptRoot 'node_modules\.bin\tsc.cmd'
$vitestBin = Join-Path $PSScriptRoot 'node_modules\.bin\vitest.cmd'
$typeRoots = Join-Path $PSScriptRoot 'node_modules\@types'

if (-not (Test-Path $tscBin) -or -not (Test-Path $vitestBin)) {
    Push-Location $PSScriptRoot
    pnpm install --frozen-lockfile 2>$null
    if ($LASTEXITCODE -ne 0) { pnpm install }
    Pop-Location
}

Assert-Run 'kode/typecheck (tsc --noEmit)' {
    Push-Location $PSScriptRoot
    try {
        & $tscBin -p (Join-Path $PSScriptRoot 'tsconfig.json') --noEmit
        if ($LASTEXITCODE -ne 0) { throw "tsc --noEmit gagal" }
    }
    finally {
        Pop-Location
    }
}

Assert-Run 'kode/vitest run --coverage (V8 thresholds)' {
    Push-Location $PSScriptRoot
    try {
        $out = pnpm run test:coverage 2>&1 | Out-String
        if ($LASTEXITCODE -ne 0) { throw "vitest coverage gagal: $out" }
        $sumFile = Join-Path $PSScriptRoot 'coverage\coverage-summary.json'
        if (-not (Test-Path $sumFile)) { throw "coverage-summary.json tidak ditemukan" }
    }
    finally {
        Remove-Item -Recurse -Force (Join-Path $PSScriptRoot 'coverage') -ErrorAction SilentlyContinue
        Pop-Location
    }
}

foreach ($n in 1..4) {
    Assert-Run "solusi/latihan-$n (tsc + vitest run)" {
        $solDir = Join-Path $root "solusi\latihan-$n"
        & $tscBin -p (Join-Path $solDir 'tsconfig.json') --noEmit --typeRoots $typeRoots
        if ($LASTEXITCODE -ne 0) { throw "tsc latihan-$n gagal" }

        $argsVitest = @('run', '--root', $solDir)
        if ($n -eq 4) {
            $argsVitest += @('--coverage', '--coverage.provider=v8', '--coverage.include=src/**/*.ts', '--coverage.thresholds.lines=85')
        }
        try {
            $out = & $vitestBin @argsVitest 2>&1 | Out-String
            if ($LASTEXITCODE -ne 0) { throw "vitest latihan-$n gagal: $out" }
        }
        finally {
            Remove-Item -Recurse -Force (Join-Path $solDir 'coverage') -ErrorAction SilentlyContinue
        }
    }
}

if ($gagal -gt 0) {
    Write-Error "Ada $gagal pemeriksaan gagal."
    exit 1
}
Write-Host "SEMUA LULUS (6/6 pemeriksaan Modul 15 TypeScript)."
