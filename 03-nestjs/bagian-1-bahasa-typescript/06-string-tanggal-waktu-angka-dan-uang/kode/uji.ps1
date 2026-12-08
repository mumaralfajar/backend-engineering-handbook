# Test Runner · Modul 06 · String, tanggal-waktu, angka & uang (NestJS / TypeScript)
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
    $out = node (Join-Path $PSScriptRoot 'dist\cli-format.js') 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "run dist gagal: $out" }
    if (-not $out.Contains('SLN-MEL-0042')) { throw "output dist salah: $out" }
}

Assert-Run 'kode/native type stripping CLI' {
    $out = node (Join-Path $PSScriptRoot 'src\cli-format.ts') 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "run .ts gagal: $out" }
    if (-not $out.Contains('==0.3:false')) { throw "float trap salah: $out" }
    if (-not $out.Contains('PPN sen=13750006')) { throw "bigint PPN salah: $out" }
    if (-not $out.Contains('Temporal -> WIB=2026-08-17T10:30:00+07:00[Asia/Jakarta]')) { throw "Temporal WIB salah: $out" }
    if (-not $out.Contains('Regex sah=true (MLT/202608) | invalid=false')) { throw "Regex salah: $out" }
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
    $cli = Join-Path $root 'solusi\latihan-4\src\validasi-kode-cli.ts'
    $outOk = node $cli 'BK-SNJ-202609-0088' 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "latihan-4 CLI gagal: $outOk" }
    if (-not $outOk.Contains('SAH tenant=SNJ periode=202609 urut=0088')) { throw "output CLI salah: $outOk" }

    $null = node $cli 'KODE-SALAH' 2>&1
    if ($LASTEXITCODE -ne 2) { throw "input salah harus exit 2, dapat $LASTEXITCODE" }
}

if ($gagal -gt 0) {
    throw "Ada $gagal pemeriksaan Modul 06 TypeScript gagal."
}
Write-Host 'SEMUA LULUS (9/9 pemeriksaan Modul 06 TypeScript).'
