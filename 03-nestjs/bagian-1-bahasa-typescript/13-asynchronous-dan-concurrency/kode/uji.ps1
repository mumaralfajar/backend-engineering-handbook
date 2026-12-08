# Test Runner · Modul 13 · Asynchronous & concurrency (NestJS / TypeScript)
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
    $out = node (Join-Path $PSScriptRoot 'dist\cli-async.js') 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "run dist gagal: $out" }
    if (-not $out.Contains('WorkerThreads sum(1..100)=5050')) { throw "output dist salah: $out" }
}

Assert-Run 'kode/native type stripping CLI' {
    $out = node (Join-Path $PSScriptRoot 'src\cli-async.ts') 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "run .ts gagal: $out" }
    if (-not $out.Contains('EventLoop=1_SYNC -> 2_MICROTASK -> 3_PROMISE -> 4_MACROTASK')) { throw "event loop salah: $out" }
    if (-not $out.Contains('Promises: cb=SLOT_SIAP | all=30 | settled=2 | race=CEPAT')) { throw "promises salah: $out" }
    if (-not $out.Contains('AbortController aborted=true')) { throw "abort salah: $out" }
    if (-not $out.Contains('WorkerThreads sum(1..100)=5050')) { throw "worker salah: $out" }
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
    $cli = Join-Path $root 'solusi\latihan-4\src\batch-notif-cli.ts'
    $outOk = node $cli '500' 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0 -or -not $outOk.Contains('NOTIF_OK terkirim=2')) { throw "latihan-4 CLI gagal: $outOk" }

    $null = node $cli '1' 2>&1
    if ($LASTEXITCODE -ne 2) { throw "timeout 1ms harus exit 2, dapat $LASTEXITCODE" }
}

if ($gagal -gt 0) {
    Write-Error "Ada $gagal pemeriksaan gagal."
    exit 1
}
Write-Host "SEMUA LULUS (9/9 pemeriksaan Modul 13 TypeScript)."
