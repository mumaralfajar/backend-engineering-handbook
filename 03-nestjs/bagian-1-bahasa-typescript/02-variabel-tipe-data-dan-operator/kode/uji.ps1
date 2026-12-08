# Test Runner · Modul 02 · Variabel, tipe data & operator (NestJS / TypeScript)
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
    $out = node (Join-Path $PSScriptRoot 'dist\cli-kalkulator.js') "Potong & Blow" 120000 0 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "run dist gagal: $out" }
    if ($out -notmatch '120\.000') { throw "output dist salah: $out" }
}

Assert-Run 'kode/native type stripping (args & piped stdin readline)' {
    $outArg = node (Join-Path $PSScriptRoot 'src\cli-kalkulator.ts') "Creambath" 150000 0 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "run .ts args gagal: $outArg" }
    if ($outArg -notmatch 'Diskon\s*:\s*0%') { throw "diskon 0% tertimpa fallback! $outArg" }

    $stdinText = @("Hair Spa", "200000", "0", "") -join "`n"
    $outStdin = $stdinText | node (Join-Path $PSScriptRoot 'src\cli-kalkulator.ts') 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "run .ts stdin gagal: $outStdin" }
    if ($outStdin -notmatch '200\.000') { throw "stdin readline salah: $outStdin" }

    $null = node (Join-Path $PSScriptRoot 'src\cli-kalkulator.ts') "Creambath" -5000 0 2>&1
    if ($LASTEXITCODE -ne 1) { throw "tarif negatif harus exit 1, dapat $LASTEXITCODE" }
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

Assert-Run 'solusi/latihan-4 CLI (args, piped stdin, & exit 1)' {
    $cli = Join-Path $root 'solusi\latihan-4\src\kasir-booking.ts'
    $outOk = node $cli 'Nadia Putri' 'Foto Katalog' '500000' '0' '2026-12-10T05:00:00Z' 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "latihan-4 CLI gagal: $outOk" }
    if ($outOk -notmatch '555\.000') { throw "total salah: $outOk" }

    $stdinL4 = @('Budi', 'Studio Sewa', '400000', '10', '2026-12-10T05:00:00Z') -join "`n"
    $outStdin = $stdinL4 | node $cli 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "latihan-4 stdin gagal: $outStdin" }
    if ($outStdin -notmatch '399\.600') { throw "total stdin salah: $outStdin" }

    $null = node $cli 'Nadia' 'Foto' 'abc' '0' 2>&1
    if ($LASTEXITCODE -ne 1) { throw "tarif salah harus exit 1, dapat $LASTEXITCODE" }
}

if ($gagal -gt 0) {
    throw "Ada $gagal pemeriksaan Modul 02 TypeScript gagal."
}
Write-Host 'SEMUA LULUS (9/9 pemeriksaan Modul 02 TypeScript).'
