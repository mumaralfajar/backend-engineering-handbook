$ErrorActionPreference = 'Stop'
$kodeDir = $PSScriptRoot
$moduleDir = Split-Path -Parent $kodeDir
$appDir = Join-Path $kodeDir 'antrerapi-validation'
$solusiDir = Join-Path $moduleDir 'solusi'
$distDir = Join-Path $appDir 'dist'

$passed = 0
$total = 7

function Assert-Ok {
    param([string]$Message)
    if ($LASTEXITCODE -ne 0) {
        throw "Gagal: $Message (exit code $LASTEXITCODE)"
    }
}

try {
    Write-Host "[1/$total] TypeScript typecheck (antrerapi-validation)..."
    pnpm --dir $appDir run typecheck | Out-Host
    Assert-Ok 'pnpm typecheck antrerapi-validation'
    $passed++

    Write-Host "[2/$total] Build ESM TypeScript (antrerapi-validation)..."
    pnpm --dir $appDir run build | Out-Host
    Assert-Ok 'pnpm build antrerapi-validation'
    $passed++

    Write-Host "[3/$total] Verifikasi import ESM murni (.js) dan nol constructor parameter properties..."
    $srcFiles = Get-ChildItem -Path (Join-Path $appDir 'src') -Recurse -Filter '*.ts'
    foreach ($f in $srcFiles) {
        $text = Get-Content -Path $f.FullName -Raw
        if ($text -match "from\s+['""]\.\.?\/[^'""]+(?<!\.js)['""]") {
            throw "Import relatif tanpa ekstensi .js ditemukan di $($f.FullName)"
        }
        if ($text -match "constructor\s*\([^)]*\b(private|public|protected|readonly)\b") {
            throw "Constructor parameter property ditemukan di $($f.FullName)"
        }
    }
    $passed++

    Write-Host "[4/$total] Jalankan smoke test ESM compiled (node dist/smoke.js)..."
    $smokeOutput = pnpm --dir $appDir run smoke
    Assert-Ok 'pnpm smoke'
    $smokeText = ($smokeOutput | Out-String)
    if ($smokeText -notmatch 'ESM_VALIDATION_SMOKE_OK') {
        throw "Output smoke tidak mengandung ESM_VALIDATION_SMOKE_OK: $smokeText"
    }
    $passed++

    Write-Host "[5/$total] Jalankan test E2E Supertest + Vitest (antrerapi-validation)..."
    pnpm --dir $appDir test | Out-Host
    Assert-Ok 'pnpm test antrerapi-validation'
    $passed++

    Write-Host "[6/$total] TypeScript typecheck seluruh solusi/latihan-1..4..."
    pnpm --dir $solusiDir run typecheck | Out-Host
    Assert-Ok 'pnpm typecheck solusi'
    $passed++

    Write-Host "[7/$total] Jalankan test suite Vitest solusi/latihan-1..4..."
    pnpm --dir $solusiDir test | Out-Host
    Assert-Ok 'pnpm test solusi'
    $passed++

    Write-Host "SEMUA LULUS ($passed/$total pemeriksaan Modul 21 NestJS)."
}
finally {
    if (Test-Path $distDir) {
        Remove-Item -Path $distDir -Recurse -Force
    }
}
