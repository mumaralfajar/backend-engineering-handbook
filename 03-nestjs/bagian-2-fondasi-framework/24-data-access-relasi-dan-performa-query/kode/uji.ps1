$ErrorActionPreference = 'Stop'
$kodeDir = $PSScriptRoot
$moduleDir = Split-Path -Parent $kodeDir
$appDir = Join-Path $kodeDir 'antrerapi-data'
$solusiDir = Join-Path $moduleDir 'solusi'
$distDir = Join-Path $appDir 'dist'
$psql = @('exec', 'belajar-backend-postgres-1', 'psql', '-U', 'postgres', '-d', 'belajar', '-tAc')

$passed = 0
$total = 10
$genSchema = "m24_nest_gen_$([guid]::NewGuid().ToString('N').Substring(0, 8))"
$savedDatabaseUrl = $env:DATABASE_URL

function Assert-Ok {
    param([string]$Message)
    if ($LASTEXITCODE -ne 0) {
        throw "Gagal: $Message (exit code $LASTEXITCODE)"
    }
}

function Assert-PostgresReady {
    $pgHost = '127.0.0.1'
    $pgPort = 5432
    if (-not [string]::IsNullOrWhiteSpace($env:DATABASE_URL)) {
        try {
            $uri = [Uri]$env:DATABASE_URL
            if ($uri.Host) { $pgHost = $uri.Host }
            if ($uri.Port -gt 0) { $pgPort = $uri.Port }
        } catch {
            # Abaikan dan pakai fallback lokal default.
        }
    }
    $tcp = [System.Net.Sockets.TcpClient]::new()
    try {
        $async = $tcp.BeginConnect($pgHost, $pgPort, $null, $null)
        if (-not $async.AsyncWaitHandle.WaitOne(2000)) {
            throw "Timeout menyambung ke PostgreSQL di ${pgHost}:${pgPort}"
        }
        $tcp.EndConnect($async)
    }
    finally {
        $tcp.Dispose()
    }
}

try {
    Write-Host "[1/$total] Cek PostgreSQL 5432 dan install dependency lockfile..."
    Assert-PostgresReady
    pnpm --dir $appDir install --frozen-lockfile | Out-Host
    Assert-Ok 'pnpm install antrerapi-data'
    pnpm --dir $solusiDir install --frozen-lockfile | Out-Host
    Assert-Ok 'pnpm install solusi'
    $passed++

    Write-Host "[2/$total] Generate Prisma client (TypedSQL butuh database dengan migration terpasang)..."
    docker @psql "CREATE SCHEMA $genSchema" | Out-Host
    Assert-Ok 'buat schema sementara untuk generate'
    $baseUrl = if ([string]::IsNullOrWhiteSpace($savedDatabaseUrl)) {
        'postgresql://postgres:postgres@localhost:5432/belajar'
    } else {
        $savedDatabaseUrl.Trim()
    }
    if ($baseUrl -match '([?&])schema=[^&]*') {
        $env:DATABASE_URL = $baseUrl -replace '([?&])schema=[^&]*', "`${1}schema=$genSchema"
    } elseif ($baseUrl.Contains('?')) {
        $env:DATABASE_URL = "${baseUrl}&schema=${genSchema}"
    } else {
        $env:DATABASE_URL = "${baseUrl}?schema=${genSchema}"
    }
    pnpm --dir $appDir run prisma:migrate:deploy | Out-Host
    Assert-Ok 'pnpm prisma:migrate:deploy antrerapi-data'
    pnpm --dir $appDir run prisma:generate | Out-Host
    Assert-Ok 'pnpm prisma:generate antrerapi-data'
    if (-not (Test-Path (Join-Path $appDir 'src/generated/prisma/sql/dailyBookingReport.ts'))) {
        throw 'Hasil generate TypedSQL (src/generated/prisma/sql) tidak ditemukan'
    }
    pnpm --dir $solusiDir run prisma:generate | Out-Host
    Assert-Ok 'pnpm prisma:generate solusi'
    $passed++

    Write-Host "[3/$total] TypeScript typecheck (antrerapi-data)..."
    pnpm --dir $appDir run typecheck | Out-Host
    Assert-Ok 'pnpm typecheck antrerapi-data'
    $passed++

    Write-Host "[4/$total] Build ESM TypeScript (antrerapi-data)..."
    pnpm --dir $appDir run build | Out-Host
    Assert-Ok 'pnpm build antrerapi-data'
    $passed++

    Write-Host "[5/$total] Kebersihan ESM (.js, tanpa parameter property/any, versi di-pin, header '// File:', tanpa BOM/NUL)..."
    $sourceDirs = @((Join-Path $appDir 'src'), (Join-Path $appDir 'test'), (Join-Path $solusiDir 'shared'))
    foreach ($n in 1..4) {
        $sourceDirs += Join-Path $solusiDir "latihan-$n/src"
        $sourceDirs += Join-Path $solusiDir "latihan-$n/test"
    }
    $sources = @(Get-ChildItem -Path $sourceDirs -Recurse -Filter '*.ts' | Where-Object {
        $_.FullName -notmatch '\\src\\generated\\'
    })
    if ($sources.Count -lt 35) {
        throw "Jumlah berkas TypeScript tulisan tangan terlalu sedikit: $($sources.Count)"
    }
    foreach ($file in $sources) {
        $first = Get-Content -Path $file.FullName -TotalCount 1
        if ($first -notmatch '^// File: ') {
            throw "Berkas tanpa komentar '// File:' di baris 1: $($file.FullName)"
        }
        $text = Get-Content -Path $file.FullName -Raw
        if ($text -match "from\s+['""]\.\.?/[^'""]+(?<!\.js)['""]") {
            throw "Import relatif tanpa ekstensi .js di $($file.FullName)"
        }
        if ($text -match 'constructor\s*\((?:[^()]|\([^()]*\))*\b(private|public|protected|readonly)\b') {
            throw "Constructor parameter property di $($file.FullName)"
        }
        if ($text -match ':\s*any\b|\bas\s+any\b') {
            throw "Penggunaan tipe 'any' terlarang di $($file.FullName)"
        }
    }
    $skipDirs = [System.Collections.Generic.HashSet[string]]::new([string[]]@('node_modules', 'dist', 'generated'), [System.StringComparer]::OrdinalIgnoreCase)
    $includeExts = [System.Collections.Generic.HashSet[string]]::new([string[]]@('.ts', '.sql', '.md', '.json', '.prisma', '.ps1', '.mjs'), [System.StringComparer]::OrdinalIgnoreCase)
    function Get-CleanTextFiles([string]$Root) {
        $stack = [System.Collections.Generic.Stack[string]]::new()
        $stack.Push($Root)
        while ($stack.Count -gt 0) {
            $dir = $stack.Pop()
            foreach ($entry in [System.IO.Directory]::EnumerateFileSystemEntries($dir)) {
                if ([System.IO.Directory]::Exists($entry)) {
                    $name = [System.IO.Path]::GetFileName($entry)
                    if (-not $skipDirs.Contains($name)) { $stack.Push($entry) }
                } elseif ($includeExts.Contains([System.IO.Path]::GetExtension($entry))) {
                    Get-Item -LiteralPath $entry
                }
            }
        }
    }
    $textFiles = @(Get-CleanTextFiles $kodeDir) + @(Get-CleanTextFiles $solusiDir) + @(Get-Item -LiteralPath (Join-Path $moduleDir 'README.md'))
    foreach ($file in $textFiles) {
        $bytes = [System.IO.File]::ReadAllBytes($file.FullName)
        if ($bytes.Length -ge 3 -and $bytes[0] -eq 0xEF -and $bytes[1] -eq 0xBB -and $bytes[2] -eq 0xBF) {
            throw "BOM UTF-8 ditemukan di $($file.FullName)"
        }
        if ($bytes -contains 0) {
            throw "Byte NUL ditemukan di $($file.FullName)"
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

    Write-Host "[6/$total] Smoke test ESM terkompilasi melawan PostgreSQL 19..."
    $env:DATABASE_URL = $savedDatabaseUrl
    $smokeOutput = @(pnpm --dir $appDir run smoke)
    Assert-Ok 'pnpm smoke'
    if (($smokeOutput -join "`n") -notmatch 'ESM_DATA_SMOKE_OK') {
        throw 'Output smoke tidak mengandung ESM_DATA_SMOKE_OK'
    }
    $passed++

    Write-Host "[7/$total] Test Vitest antrerapi-data (82 test)..."
    $testOut = pnpm --dir $appDir test 2>&1 | Out-String
    Write-Host $testOut
    Assert-Ok 'pnpm test antrerapi-data'
    $plainTestOut = $testOut -replace '\x1B\[[0-9;]*[mGKHF]', ''
    if ($plainTestOut -notmatch 'Tests\s+82 passed') {
        throw 'Jumlah test lulus antrerapi-data bukan 82'
    }
    $passed++

    Write-Host "[8/$total] TypeScript typecheck solusi/latihan-1..4..."
    pnpm --dir $solusiDir run typecheck | Out-Host
    Assert-Ok 'pnpm typecheck solusi'
    $passed++

    Write-Host "[9/$total] Test Vitest solusi/latihan-1..4 (16 test)..."
    $solusiOut = pnpm --dir $solusiDir test 2>&1 | Out-String
    Write-Host $solusiOut
    Assert-Ok 'pnpm test solusi'
    $plainSolusiOut = $solusiOut -replace '\x1B\[[0-9;]*[mGKHF]', ''
    if ($plainSolusiOut -notmatch 'Tests\s+16 passed') {
        throw 'Jumlah test lulus solusi bukan 16'
    }
    $passed++

    Write-Host "[10/$total] Memastikan tidak ada schema m24_nest_* tersisa di PostgreSQL..."
    docker @psql "DROP SCHEMA IF EXISTS $genSchema CASCADE" | Out-Null
    Assert-Ok 'hapus schema generate'
    $leftover = docker @psql "SELECT COUNT(*) FROM information_schema.schemata WHERE schema_name LIKE 'm24\_nest\_%';"
    Assert-Ok 'cek schema PostgreSQL'
    if ("$leftover".Trim() -ne '0') {
        throw "Ditemukan schema ephemeral tersisa: $leftover"
    }
    $passed++
}
finally {
    $env:DATABASE_URL = $savedDatabaseUrl
    # NOTICE dari psql ditulis ke stderr; di bawah 'Stop' itu akan dianggap error.
    $ErrorActionPreference = 'Continue'
    docker @psql "DROP SCHEMA IF EXISTS $genSchema CASCADE" 2>&1 | Out-Null
    if (Test-Path $distDir) {
        Remove-Item -Path $distDir -Recurse -Force -ErrorAction SilentlyContinue
    }
}

Write-Host "SEMUA LULUS ($passed/$total pemeriksaan Modul 24 NestJS)."
