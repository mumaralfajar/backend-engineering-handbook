$ErrorActionPreference = 'Stop'
$env:DOTNET_CLI_UI_LANGUAGE = 'en'
$kodeDir = $PSScriptRoot
$moduleDir = Split-Path -Parent $kodeDir
$solutionFile = Join-Path $kodeDir 'ErpCatalog.slnx'
$appProject = Join-Path $kodeDir 'src\Belajar.DataAccessApi\Belajar.DataAccessApi.csproj'
$testProject = Join-Path $kodeDir 'tests\Belajar.DataAccessApi.Tests\Belajar.DataAccessApi.Tests.csproj'
$solusiDir = Join-Path $moduleDir 'solusi'

$passed = 0
$total = 10

function Assert-ExitCode([string]$Step) {
    if ($LASTEXITCODE -ne 0) { throw "Gagal: $Step (exit code $LASTEXITCODE)" }
}

function Invoke-TestProject([string]$Target, [string[]]$Extra) {
    $output = dotnet test $Target -c Release @Extra
    $output | Out-Host
    Assert-ExitCode "dotnet test $Target"
    if (-not ($output -match 'Passed:\s+[1-9]\d*')) { throw "Tidak ada test yang berjalan: $Target" }
}

try {
    Write-Host "[1/$total] Restore dotnet-ef dan build ErpCatalog.slnx..."
    Push-Location $kodeDir
    try {
        dotnet tool restore | Out-Host
        Assert-ExitCode 'dotnet tool restore'
    }
    finally {
        Pop-Location
    }
    dotnet build $solutionFile -c Release | Out-Host
    Assert-ExitCode 'dotnet build'
    $passed++

    Write-Host "[2/$total] Test integrasi utama (SQL Server 2025)..."
    Invoke-TestProject $solutionFile @('--no-build')
    $passed++

    Write-Host "[3/$total] Tidak ada package Microsoft 11.x yang ikut ter-resolve..."
    foreach ($project in @($appProject, $testProject)) {
        $packages = dotnet list $project package --include-transitive
        Assert-ExitCode "dotnet list package $project"
        if (-not ($packages -match 'Microsoft\.EntityFrameworkCore\.SqlServer')) {
            throw "Package EF Core SqlServer tidak ditemukan di $project"
        }
        $wrong = @($packages | Where-Object { $_ -match '>\s+Microsoft\.\S+.*\s11\.\d+\.\d+' })
        if ($wrong.Count -gt 0) { throw "Package 11.x ditemukan: $($wrong -join '; ')" }
    }
    $passed++

    Write-Host "[4/$total] Verifikasi idempotent migration script (dotnet ef)..."
    Push-Location $kodeDir
    try {
        $sqlScript = dotnet dotnet-ef migrations script --idempotent --project $appProject --configuration Release --no-build 2>&1 | Out-String
        Assert-ExitCode 'dotnet ef migrations script --idempotent'
        # Penjaga per migration hanya muncul bila script benar-benar idempoten.
        $guard = "IF NOT EXISTS \(\s*SELECT \* FROM \[__EFMigrationsHistory\]\s*WHERE \[MigrationId\] = N'\d+_AddItemReorderPoint'"
        if ($sqlScript -notmatch $guard -or $sqlScript -notmatch 'ReorderPoint') {
            throw "Script migration tidak idempoten atau tidak memuat kolom ReorderPoint.`nOutput:`n$sqlScript"
        }
    }
    finally {
        Pop-Location
    }
    $passed++

    Write-Host "[5/$total] dotnet ef database update ke database kosong, lalu API membaca data seed..."
    $previousConnection = $env:ConnectionStrings__ErpDb
    $connection = [System.Data.Common.DbConnectionStringBuilder]::new()
    $connection.set_ConnectionString($(if ($previousConnection) { $previousConnection } else {
        'Server=localhost,1433;User Id=sa;Password=Belajar#Sql2025;TrustServerCertificate=True' }))
    $null = $connection.Remove('Initial Catalog')
    $connection['Database'] = "BelajarM23_Uji_$([guid]::NewGuid().ToString('N').Substring(0, 12))"
    $env:ConnectionStrings__ErpDb = $connection.get_ConnectionString()
    $appDir = Split-Path -Parent $appProject
    $log = Join-Path ([IO.Path]::GetTempPath()) "m23-uji-$PID.log"
    $app = $null
    Push-Location $kodeDir
    try {
        dotnet dotnet-ef database update --project $appProject --configuration Release --no-build | Out-Host
        Assert-ExitCode 'dotnet ef database update'

        # Port 0: sistem operasi memilih port kosong.
        $app = Start-Process dotnet -PassThru -WorkingDirectory $appDir -RedirectStandardOutput $log `
            -ArgumentList 'bin/Release/net10.0/Belajar.DataAccessApi.dll', '--urls', 'http://127.0.0.1:0'
        $baseUrl = $null
        for ($attempt = 0; $attempt -lt 60 -and -not $baseUrl; $attempt++) {
            Start-Sleep -Milliseconds 500
            $line = Select-String -Path $log -Pattern 'Now listening on: (http://\S+)' -ErrorAction SilentlyContinue
            if ($line) { $baseUrl = $line.Matches[0].Groups[1].Value }
        }
        if (-not $baseUrl) { throw "Aplikasi tidak menyala.`n$(Get-Content $log -Raw)" }

        foreach ($expected in @{ items = 3; warehouses = 2; suppliers = 2 }.GetEnumerator()) {
            # Tampung dulu di variabel agar array JSON dihitung per elemen.
            $response = Invoke-RestMethod "$baseUrl/api/v1/$($expected.Key)"
            $count = @($response).Count
            if ($count -ne $expected.Value) {
                throw "Seed $($expected.Key): diharapkan $($expected.Value) baris, didapat $count."
            }
        }
    }
    finally {
        if ($app -and -not $app.HasExited) { $app.Kill($true); $app.WaitForExit() }
        dotnet dotnet-ef database drop --force --project $appProject --configuration Release --no-build | Out-Host
        Pop-Location
        Remove-Item $log -ErrorAction SilentlyContinue
        $env:ConnectionStrings__ErpDb = $previousConnection
    }
    $passed++

    for ($i = 1; $i -le 4; $i++) {
        Write-Host "[$($i + 5)/$total] Build, test, dan README latihan-$i..."
        $latihanDir = Join-Path $solusiDir "latihan-$i"
        Invoke-TestProject (Join-Path $latihanDir "Latihan$i.Tests\Latihan$i.Tests.csproj") @()
        $readme = Get-Content (Join-Path $latihanDir 'README.md') -Raw
        foreach ($heading in '## Prasyarat', '## Menjalankan', '## Menguji', '## Kenapa solusinya begini', '## Versi dependency') {
            if (-not $readme.Contains($heading)) { throw "README latihan-$i tanpa bagian '$heading'." }
        }
        $passed++
    }

    Write-Host "[10/$total] Komentar 'File:' di setiap berkas C# tulisan tangan..."
    $sources = @(Get-ChildItem $kodeDir, $solusiDir -Recurse -Filter *.cs |
        Where-Object { $_.FullName -notmatch '[\\/](bin|obj|Migrations)[\\/]' })
    if ($sources.Count -eq 0) { throw 'Tidak ada berkas C# yang diperiksa.' }
    foreach ($source in $sources) {
        $first = Get-Content $source.FullName -TotalCount 1
        if ($first -notmatch '^// File: (\S+)$') { throw "Tanpa komentar File: $($source.FullName)" }
        if (-not $source.FullName.Replace('\', '/').EndsWith('/' + $Matches[1])) {
            throw "Komentar File tidak cocok: $($source.FullName)"
        }
    }
    $passed++

    if ($passed -ne $total) { throw "Hanya $passed dari $total pemeriksaan." }
    Write-Host "SEMUA LULUS ($passed/$total pemeriksaan Modul 23 ASP.NET Core)."
}
finally {
    Get-ChildItem -Path $moduleDir -Recurse -Directory -Include 'bin', 'obj' |
        Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
}
