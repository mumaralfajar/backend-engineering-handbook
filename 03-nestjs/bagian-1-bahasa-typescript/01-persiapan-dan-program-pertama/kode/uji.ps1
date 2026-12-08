# Test Runner · Modul 01 · Persiapan & program pertama (NestJS / TypeScript)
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
    $out = node (Join-Path $PSScriptRoot 'dist\halo-booking.js')
    if ($LASTEXITCODE -ne 0) { throw "run dist gagal" }
    if (($out -join "`n") -notmatch 'Rp 150\.000') { throw "output dist salah: $out" }
}

Assert-Run 'kode/start native type stripping (halo-booking.ts & ringkasan-slot.ts)' {
    $out = node (Join-Path $PSScriptRoot 'src\halo-booking.ts')
    if ($LASTEXITCODE -ne 0) { throw "run .ts gagal" }
    if (($out -join "`n") -notmatch 'v26\.') { throw "bukan Node 26" }
    $null = node (Join-Path $PSScriptRoot 'src\ringkasan-slot.ts') 'tidak-ada' 2>&1
    if ($LASTEXITCODE -ne 1) { throw "seharusnya exit 1 jika tenant tidak ada" }
    $out2 = node (Join-Path $PSScriptRoot 'src\ringkasan-slot.ts') 'studio-senja-rekaan'
    if ($LASTEXITCODE -ne 0) { throw "exit 0 gagal" }
    if (($out2 -join "`n") -notmatch 'Sesi Foto Produk') { throw "filter tenant gagal" }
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

Assert-Run 'solusi/latihan-4 CLI exit codes (0, 1, 2)' {
    $cli = Join-Path $root 'solusi\latihan-4\src\validasi-booking.ts'
    $null = node $cli 'salon-melati-rekaan' '2026-12-08T07:00:00Z' '50000' 2>&1
    if ($LASTEXITCODE -ne 2) { throw "bentrok jadwal harus exit 2, dapat $LASTEXITCODE" }
    $null = node $cli 'salon-melati-rekaan' '2026-12-08T09:00:00Z' '10000' 2>&1
    if ($LASTEXITCODE -ne 2) { throw "DP kurang harus exit 2, dapat $LASTEXITCODE" }
    $null = node $cli '' 'bad' 'abc' 2>&1
    if ($LASTEXITCODE -ne 1) { throw "input salah harus exit 1, dapat $LASTEXITCODE" }
    $out = node $cli 'salon-melati-rekaan' '2026-12-08T09:00:00Z' '50000'
    if ($LASTEXITCODE -ne 0) { throw "booking valid harus exit 0, dapat $LASTEXITCODE" }
    if (($out -join "`n") -notmatch 'DITERIMA:') { throw "output DITERIMA tidak muncul" }
}

if ($gagal -gt 0) { exit 1 }
Write-Host 'SEMUA LULUS (9/9 pemeriksaan Modul 01 TypeScript).'
