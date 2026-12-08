# Test Runner · Modul 07 · OOP 1: class, object & encapsulation (NestJS / TypeScript)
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
$typeRoots = Join-Path $PSScriptRoot 'node_modules\@types'
if (-not (Test-Path $tscBin)) {
    Push-Location $PSScriptRoot
    pnpm install --frozen-lockfile 2>$null
    if ($LASTEXITCODE -ne 0) { pnpm install }
    Pop-Location
}

Assert-Run 'kode/typecheck (tsc --noEmit)' {
    & $tscBin -p (Join-Path $PSScriptRoot 'tsconfig.json') --noEmit
    if ($LASTEXITCODE -ne 0) { throw "tsc --noEmit gagal" }
}

Assert-Run 'kode/build & run dist (tsconfig.build.json)' {
    & $tscBin -p (Join-Path $PSScriptRoot 'tsconfig.build.json')
    if ($LASTEXITCODE -ne 0) { throw "tsc build gagal" }
    $out = node (Join-Path $PSScriptRoot 'dist\cli-oop.js') 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "run dist gagal: $out" }
    if (-not $out.Contains("Akun=DEP-MLT-01 label='Member VIP' saldo=Rp 125.000")) { throw "output dist salah: $out" }
}

Assert-Run 'kode/native type stripping CLI' {
    $out = node (Join-Path $PSScriptRoot 'src\cli-oop.ts') 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "run .ts gagal: $out" }
    if (-not $out.Contains('memuat labelCompileTime=true, memuat #saldoSen=false')) { throw "private vs #private salah: $out" }
    if (-not $out.Contains('Static totalAkun=1')) { throw "static counter salah: $out" }
    if (-not $out.Contains('Object literal DTO=BK-SNJ-01 (studio-senja-rekaan): Rp 450.000')) { throw "DTO salah: $out" }
}

Assert-Run 'kode/test (node --test)' {
    Push-Location $PSScriptRoot
    $out = node --test "test/*.test.ts" 2>&1
    $code = $LASTEXITCODE
    Pop-Location
    if ($code -ne 0) { throw "node --test gagal: $out" }
}

foreach ($n in 1..4) {
    Assert-Run "solusi/latihan-$n (typecheck + node --test)" {
        $solDir = Join-Path $root "solusi\latihan-$n"
        & $tscBin -p (Join-Path $solDir 'tsconfig.json') --noEmit --typeRoots $typeRoots
        if ($LASTEXITCODE -ne 0) { throw "tsc latihan-$n gagal" }
        Push-Location $solDir
        $pattern = if ($n -eq 1) { "*.test.ts" } else { "test/*.test.ts" }
        $out = node --test $pattern 2>&1
        $code = $LASTEXITCODE
        Pop-Location
        if ($code -ne 0) { throw "node --test latihan-$n gagal: $out" }
    }
}

Assert-Run 'solusi/latihan-4 CLI (args & exit code 2)' {
    $cli = Join-Path $root 'solusi\latihan-4\src\dompet-cli.ts'
    $outOk = node $cli 'MLT-99' '250000' 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "latihan-4 CLI gagal: $outOk" }
    if (-not $outOk.Contains('AKUN_SAH kode=MLT-99 saldoSen=250000')) { throw "output CLI salah: $outOk" }

    $null = node $cli 'MLT-99' '-100' 2>&1
    if ($LASTEXITCODE -ne 2) { throw "saldo negatif harus exit 2, dapat $LASTEXITCODE" }
}

if ($gagal -gt 0) {
    throw "Ada $gagal pemeriksaan Modul 07 TypeScript gagal."
}
Write-Host 'SEMUA LULUS (9/9 pemeriksaan Modul 07 TypeScript).'
