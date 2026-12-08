# Test Runner · Modul 03 · Control flow (NestJS / TypeScript)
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
    $out = node (Join-Path $PSScriptRoot 'dist\cli-jadwal.js') VIRTUAL_ACCOUNT 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "run dist gagal: $out" }
    if (-not $out.Contains('SHIFT_PADAT')) { throw "output dist salah: $out" }
}

Assert-Run 'kode/native type stripping CLI' {
    $out = node (Join-Path $PSScriptRoot 'src\cli-jadwal.ts') QRIS 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "run .ts gagal: $out" }
    if (-not $out.Contains('SLT-02')) { throw "skip continue salah: $out" }
    if (-not $out.Contains('SLT-04')) { throw "break salah: $out" }

    $null = node (Join-Path $PSScriptRoot 'src\cli-jadwal.ts') CRYPTO 2>&1
    if ($LASTEXITCODE -ne 1) { throw "metode asing harus exit 1, dapat $LASTEXITCODE" }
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

Assert-Run 'solusi/latihan-4 CLI (args & exit codes 1, 2)' {
    $cli = Join-Path $root 'solusi\latihan-4\src\penjadwal-kapasitas.ts'
    $outOk = node $cli FOTO_PRODUK 5 2 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "latihan-4 CLI gagal: $outOk" }
    if (-not $outOk.Contains('1.250.000')) { throw "total salah: $outOk" }

    $null = node $cli SEWA_RUANGAN 15 1 2>&1
    if ($LASTEXITCODE -ne 2) { throw "batas sesi > 12 harus exit 2, dapat $LASTEXITCODE" }

    $null = node $cli FOTO_PRODUK 0 2 2>&1
    if ($LASTEXITCODE -ne 1) { throw "durasi 0 harus exit 1, dapat $LASTEXITCODE" }
}

if ($gagal -gt 0) {
    throw "Ada $gagal pemeriksaan Modul 03 TypeScript gagal."
}
Write-Host 'SEMUA LULUS (9/9 pemeriksaan Modul 03 TypeScript).'
