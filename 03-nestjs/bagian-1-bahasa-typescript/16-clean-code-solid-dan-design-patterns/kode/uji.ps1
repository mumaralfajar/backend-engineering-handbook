# Test Runner · Modul 16 · Clean code, SOLID & design patterns (NestJS / TypeScript)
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
    if ($LASTEXITCODE -ne 0 -or -not $out.Contains('totalSen=34000000')) { throw "output dist salah: $out" }
}

Assert-Run 'kode/native type stripping CLI' {
    $out = node (Join-Path $PSScriptRoot 'src\cli-pola.ts') 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "run .ts gagal: $out" }
    if (-not $out.Contains('Facade+Builder+Strategy | totalSen=34000000 | bukti=SMS[SSR-88]:TOTAL=34000000')) {
        throw "output facade salah: $out"
    }
    if (-not $out.Contains('TemplateMethod=MULAI -> KUNCI_SLOT(SSR-88) -> SELESAI | AuthChain=TENANT[studio-senja-rekaan]->200_OK')) {
        throw "output template/chain salah: $out"
    }
}

Assert-Run 'kode/test (node --test)' {
    Push-Location $PSScriptRoot
    try {
        $out = node --test "test/*.test.ts" 2>&1 | Out-String
        if ($LASTEXITCODE -ne 0) { throw "node --test gagal: $out" }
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
        Push-Location $solDir
        try {
            $pattern = if ($n -eq 1) { "*.test.ts" } else { "test/*.test.ts" }
            $out = node --test $pattern 2>&1 | Out-String
            if ($LASTEXITCODE -ne 0) { throw "node --test latihan-$n gagal: $out" }
        }
        finally {
            Pop-Location
        }
    }
}

Assert-Run 'solusi/latihan-4 CLI (args & exit code 2)' {
    $cli = Join-Path $root 'solusi\latihan-4\src\pipeline-booking-cli.ts'
    $outOk = node $cli JWT-99 salon-melati-rekaan 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0 -or -not $outOk.Contains('LOLOS_PIPELINE | tenant=salon-melati-rekaan')) {
        throw "latihan-4 CLI gagal: $outOk"
    }

    $null = node $cli BURUK salon-melati-rekaan 2>&1
    if ($LASTEXITCODE -ne 2) { throw "token salah harus exit 2, dapat $LASTEXITCODE" }
}

if ($gagal -gt 0) {
    Write-Error "Ada $gagal pemeriksaan gagal."
    exit 1
}
Write-Host "SEMUA LULUS (9/9 pemeriksaan Modul 16 TypeScript)."
