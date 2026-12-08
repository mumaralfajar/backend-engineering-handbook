# Test Runner · Modul 14 · Package, build tool & struktur project (NestJS / TypeScript)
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
$biomeBin = Join-Path $PSScriptRoot 'node_modules\.bin\biome.cmd'
$typeRoots = Join-Path $PSScriptRoot 'node_modules\@types'

if (-not (Test-Path $tscBin) -or -not (Test-Path $biomeBin)) {
    Push-Location $PSScriptRoot
    pnpm install --frozen-lockfile 2>$null
    if ($LASTEXITCODE -ne 0) { pnpm install }
    Pop-Location
}

Assert-Run 'kode/build & typecheck (pnpm workspace)' {
    Push-Location $PSScriptRoot
    try {
        pnpm run build | Out-Null
        if ($LASTEXITCODE -ne 0) { throw "pnpm run build gagal" }
        pnpm run typecheck | Out-Null
        if ($LASTEXITCODE -ne 0) { throw "pnpm run typecheck gagal" }
    }
    finally {
        Pop-Location
    }
}

Assert-Run 'kode/lint & format:check (Biome)' {
    Push-Location $PSScriptRoot
    try {
        $out = pnpm run check 2>&1 | Out-String
        if ($LASTEXITCODE -ne 0) { throw "biome check gagal: $out" }
    }
    finally {
        Pop-Location
    }
}

Assert-Run 'kode/native .ts CLI & dist CLI (workspace ESM+CJS)' {
    $nativeOut = node (Join-Path $PSScriptRoot 'packages\app\src\cli-workspace.ts') 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0 -or -not $nativeOut.Contains('grandTotalSen=33300000')) {
        throw "native CLI output salah: $nativeOut"
    }

    $distOut = node (Join-Path $PSScriptRoot 'packages\app\dist\cli-workspace.js') 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0 -or -not $distOut.Contains('grandTotalSen=33300000')) {
        throw "dist CLI output salah: $distOut"
    }
}

Assert-Run 'kode/workspace unit tests (node --test)' {
    Push-Location $PSScriptRoot
    try {
        $out = pnpm run test 2>&1 | Out-String
        if ($LASTEXITCODE -ne 0) { throw "workspace test gagal: $out" }
    }
    finally {
        Pop-Location
    }
}

foreach ($n in 1..4) {
    Assert-Run "solusi/latihan-$n (typecheck + node --test)" {
        $solDir = Join-Path $root "solusi\latihan-$n"
        & $tscBin -p (Join-Path $solDir 'tsconfig.json') --noEmit --typeRoots $typeRoots
        if ($LASTEXITCODE -ne 0) { throw "tsc latihan-$n gagal" }
        if ($n -eq 2) {
            & $tscBin -p (Join-Path $solDir 'tsconfig.build.json') --typeRoots $typeRoots
            if ($LASTEXITCODE -ne 0) { throw "tsc build latihan-2 gagal" }
        }
        Push-Location $solDir
        try {
            $pattern = if ($n -eq 1) { "*.test.ts" } else { "test/*.test.ts" }
            $out = node --test $pattern 2>&1 | Out-String
            if ($LASTEXITCODE -ne 0) { throw "node --test latihan-$n gagal: $out" }
        }
        finally {
            if ($n -eq 2) {
                Remove-Item -Recurse -Force (Join-Path $solDir 'dist') -ErrorAction SilentlyContinue
            }
            Pop-Location
        }
    }
}

Assert-Run 'solusi/latihan-4 CLI (valid manifest & exit code 2)' {
    $cli = Join-Path $root 'solusi\latihan-4\src\cek-manifest-cli.ts'
    $pkgOk = Join-Path $PSScriptRoot 'package.json'
    $outOk = node $cli $pkgOk 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0 -or -not $outOk.Contains('MANIFEST_OK | belajar-modul-14-workspace@1.0.0')) {
        throw "latihan-4 valid manifest gagal: $outOk"
    }

    $missing = Join-Path $env:TEMP "tidak-ada-$(Get-Random).json"
    $null = node $cli $missing 2>&1
    if ($LASTEXITCODE -ne 2) { throw "manifest hilang harus exit 2, dapat $LASTEXITCODE" }
}

if ($gagal -gt 0) {
    Write-Error "Ada $gagal pemeriksaan gagal."
    exit 1
}
Write-Host "SEMUA LULUS (9/9 pemeriksaan Modul 14 TypeScript)."
