# Test Runner · Modul 09 · Error handling (NestJS / TypeScript)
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
    $out = node (Join-Path $PSScriptRoot 'dist\cli-error.js') 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "run dist gagal: $out" }
    if (-not $out.Contains('RELEASE_SYNC:SLOT-14 -> CAUGHT')) { throw "output dist salah: $out" }
}

Assert-Run 'kode/native type stripping CLI' {
    $out = node (Join-Path $PSScriptRoot 'src\cli-error.ts') 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "run .ts gagal: $out" }
    if (-not $out.Contains('[PEMBAYARAN_TERTUNDA] Verifikasi pembayaran gagal <- Koneksi ke gateway pembayaran putus')) { throw "cause chaining salah: $out" }
    if (-not $out.Contains('Batch Promise.allSettled: sukses=2, gagal=1')) { throw "allSettled salah: $out" }
    if (-not $out.Contains('Await using async=OPEN_ASYNC:WA-NOTIF -> SEND_ASYNC:KONFIRMASI_MLT -> CLOSE_ASYNC:WA-NOTIF')) { throw "await using salah: $out" }
    if (-not $out.Contains('Result OK=3 | Gagal=SLOT_PENUH')) { throw "Result pattern salah: $out" }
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
    $cli = Join-Path $root 'solusi\latihan-4\src\result-booking-cli.ts'
    $outOk = node $cli '4' '60' 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "latihan-4 CLI gagal: $outOk" }
    if (-not $outOk.Contains('RESERVASI_OK sisa=3')) { throw "output CLI salah: $outOk" }

    $null = node $cli '0' '60' 2>&1
    if ($LASTEXITCODE -ne 2) { throw "slot 0 harus exit 2, dapat $LASTEXITCODE" }
}

if ($gagal -gt 0) {
    throw "Ada $gagal pemeriksaan Modul 09 TypeScript gagal."
}
Write-Host 'SEMUA LULUS (9/9 pemeriksaan Modul 09 TypeScript).'
