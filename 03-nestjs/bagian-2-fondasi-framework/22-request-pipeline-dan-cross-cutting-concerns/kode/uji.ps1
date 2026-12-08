$ErrorActionPreference = 'Stop'
$kodeDir = $PSScriptRoot
$moduleDir = Split-Path -Parent $kodeDir
$appDir = Join-Path $kodeDir 'antrerapi-pipeline'
$solusiDir = Join-Path $moduleDir 'solusi'
$distDir = Join-Path $appDir 'dist'

$passed = 0
$total = 8

function Assert-Ok {
    param([string]$Message)
    if ($LASTEXITCODE -ne 0) {
        throw "Gagal: $Message (exit code $LASTEXITCODE)"
    }
}

try {
    Write-Host "[1/$total] Install dependency sesuai lockfile (kode dan solusi)..."
    pnpm --dir $appDir install --frozen-lockfile | Out-Host
    Assert-Ok 'pnpm install antrerapi-pipeline'
    pnpm --dir $solusiDir install --frozen-lockfile | Out-Host
    Assert-Ok 'pnpm install solusi'
    $passed++

    Write-Host "[2/$total] TypeScript typecheck (antrerapi-pipeline)..."
    pnpm --dir $appDir run typecheck | Out-Host
    Assert-Ok 'pnpm typecheck antrerapi-pipeline'
    $passed++

    Write-Host "[3/$total] Build ESM TypeScript (antrerapi-pipeline)..."
    pnpm --dir $appDir run build | Out-Host
    Assert-Ok 'pnpm build antrerapi-pipeline'
    $passed++

    Write-Host "[4/$total] Import relatif berakhiran .js, tanpa constructor parameter property, versi di-pin..."
    $sourceDirs = @((Join-Path $appDir 'src'), (Join-Path $appDir 'test'))
    foreach ($n in 1..4) {
        $sourceDirs += Join-Path $solusiDir "latihan-$n/src"
        $sourceDirs += Join-Path $solusiDir "latihan-$n/test"
    }
    $sources = @(Get-ChildItem -Path $sourceDirs -Recurse -Filter '*.ts')
    if ($sources.Count -lt 20) {
        throw "File sumber yang diperiksa terlalu sedikit: $($sources.Count)"
    }
    foreach ($file in $sources) {
        $text = Get-Content -Path $file.FullName -Raw
        if ($text -match "from\s+['""]\.\.?/[^'""]+(?<!\.js)['""]") {
            throw "Import relatif tanpa ekstensi .js di $($file.FullName)"
        }
        if ($text -match 'constructor\s*\((?:[^()]|\([^()]*\))*\b(private|public|protected|readonly)\b') {
            throw "Constructor parameter property di $($file.FullName)"
        }
    }
    foreach ($dir in @($appDir, $solusiDir)) {
        $package = Get-Content -Path (Join-Path $dir 'package.json') -Raw | ConvertFrom-Json
        foreach ($section in @($package.dependencies, $package.devDependencies)) {
            foreach ($dependency in $section.PSObject.Properties) {
                if ($dependency.Value -notmatch '^\d+\.\d+\.\d+$') {
                    throw "Versi tidak di-pin: $($dependency.Name) $($dependency.Value)"
                }
            }
        }
    }
    $passed++

    Write-Host "[5/$total] Smoke hasil build: X-Request-Id harus muncul di log Pino..."
    $smokeOutput = @(pnpm --dir $appDir run smoke)
    Assert-Ok 'pnpm smoke'
    if (($smokeOutput -join "`n") -notmatch 'ESM_PIPELINE_SMOKE_OK') {
        throw 'Output smoke tidak mengandung ESM_PIPELINE_SMOKE_OK'
    }
    $completed = @(
        $smokeOutput |
            Where-Object { $_.StartsWith('{') } |
            ForEach-Object { $_ | ConvertFrom-Json } |
            Where-Object { $_.msg -eq 'request completed' }
    )
    if ($completed.Count -ne 1) {
        throw "Seharusnya tepat satu log 'request completed', ditemukan $($completed.Count)"
    }
    if ($completed[0].requestId -ne 'smoke-request-0001' -or $completed[0].tenant -ne 'salon-melati') {
        throw "Log penutup request tidak membawa requestId dan tenant: $($completed[0] | ConvertTo-Json -Compress)"
    }
    $passed++

    Write-Host "[6/$total] Test Vitest (antrerapi-pipeline)..."
    pnpm --dir $appDir test | Out-Host
    Assert-Ok 'pnpm test antrerapi-pipeline'
    $passed++

    Write-Host "[7/$total] TypeScript typecheck solusi/latihan-1..4..."
    pnpm --dir $solusiDir run typecheck | Out-Host
    Assert-Ok 'pnpm typecheck solusi'
    $passed++

    Write-Host "[8/$total] Test Vitest solusi/latihan-1..4..."
    pnpm --dir $solusiDir test | Out-Host
    Assert-Ok 'pnpm test solusi'
    $passed++

    Write-Host "SEMUA LULUS ($passed/$total pemeriksaan Modul 22 NestJS)."
}
finally {
    if (Test-Path $distDir) {
        Remove-Item -Path $distDir -Recurse -Force
    }
}
