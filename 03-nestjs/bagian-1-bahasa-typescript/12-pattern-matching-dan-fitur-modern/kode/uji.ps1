# Test Runner · Modul 12 · Pattern matching & fitur modern (NestJS / TypeScript)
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
    $out = node (Join-Path $PSScriptRoot 'dist\cli-pola.js') 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "run dist gagal: $out" }
    if (-not $out.Contains('UnionExhaustive=PESAN[salon-melati-rekaan:BOOKING_BARU]=200000sen')) { throw "output dist salah: $out" }
}

Assert-Run 'kode/decorators TC39 build & run (tsconfig.decorators.json)' {
    & $tscBin -p (Join-Path $PSScriptRoot 'tsconfig.decorators.json')
    if ($LASTEXITCODE -ne 0) { throw "tsc decorators gagal" }
    $out = node (Join-Path $PSScriptRoot 'dist\decorators\decorator-tc39.js') 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "run decorator dist gagal: $out" }
    if (-not $out.Contains('TC39Decorator: kelas=salon-melati-rekaan | rute=/api/bookingcontrollersimulasi')) { throw "output decorator salah: $out" }
}

Assert-Run 'kode/native type stripping CLI' {
    $out = node (Join-Path $PSScriptRoot 'src\cli-pola.ts') 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "run .ts gagal: $out" }
    if (-not $out.Contains('SatisfiesLiteral: jalur=WA | maksSlot=6')) { throw "satisfies salah: $out" }
    if (-not $out.Contains('UnionExhaustive=PESAN[salon-melati-rekaan:BOOKING_BARU]=200000sen')) { throw "union/assert salah: $out" }
}

Assert-Run 'kode/test (node --test)' {
    Push-Location $PSScriptRoot
    $out = node --test "test/*.test.ts" 2>&1
    $code = $LASTEXITCODE
    Pop-Location
    if ($code -ne 0) { throw "node --test gagal: $out" }
}

Assert-Run 'solusi/latihan-1 (typecheck + node --test)' {
    $solDir = Join-Path $root 'solusi\latihan-1'
    & $tscBin -p (Join-Path $solDir 'tsconfig.json') --noEmit --typeRoots $typeRoots
    if ($LASTEXITCODE -ne 0) { throw "tsc latihan-1 gagal" }
    Push-Location $solDir
    $out = node --test "*.test.ts" 2>&1
    $code = $LASTEXITCODE
    Pop-Location
    if ($code -ne 0) { throw "node --test latihan-1 gagal: $out" }
}

Assert-Run 'solusi/latihan-2 (typecheck + node --test)' {
    $solDir = Join-Path $root 'solusi\latihan-2'
    & $tscBin -p (Join-Path $solDir 'tsconfig.json') --noEmit --typeRoots $typeRoots
    if ($LASTEXITCODE -ne 0) { throw "tsc latihan-2 gagal" }
    Push-Location $solDir
    $out = node --test "test/*.test.ts" 2>&1
    $code = $LASTEXITCODE
    Pop-Location
    if ($code -ne 0) { throw "node --test latihan-2 gagal: $out" }
}

Assert-Run 'solusi/latihan-3 (TC39 decorator tsc build & run)' {
    $solDir = Join-Path $root 'solusi\latihan-3'
    & $tscBin -p (Join-Path $solDir 'tsconfig.json') --typeRoots $typeRoots
    if ($LASTEXITCODE -ne 0) { throw "tsc latihan-3 gagal" }
    $out = node (Join-Path $solDir 'dist\decorator-tc39-latihan.js') 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0 -or -not $out.Contains('DECORATOR_OK=KatalogMelati:v2')) { throw "run latihan-3 gagal: $out" }
}

Assert-Run 'solusi/latihan-4 (typecheck + node --test + CLI exit 2)' {
    $solDir = Join-Path $root 'solusi\latihan-4'
    & $tscBin -p (Join-Path $solDir 'tsconfig.json') --noEmit --typeRoots $typeRoots
    if ($LASTEXITCODE -ne 0) { throw "tsc latihan-4 gagal" }
    Push-Location $solDir
    $outTest = node --test "test/*.test.ts" 2>&1
    $codeTest = $LASTEXITCODE
    Pop-Location
    if ($codeTest -ne 0) { throw "node --test latihan-4 gagal: $outTest" }

    $cli = Join-Path $solDir 'src\event-router-cli.ts'
    $outOk = node $cli 'melati:BOOKING_BARU' 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0 -or -not $outOk.Contains('ROUTE_OK=ANTRIAN_MELATI_MASUK')) { throw "CLI latihan-4 gagal: $outOk" }

    $null = node $cli 'ASING:X' 2>&1
    if ($LASTEXITCODE -ne 2) { throw "event asing harus exit 2, dapat $LASTEXITCODE" }
}

if ($gagal -gt 0) {
    Write-Error "Ada $gagal pemeriksaan gagal."
    exit 1
}
Write-Host "SEMUA LULUS (9/9 pemeriksaan Modul 12 TypeScript)."
