$ErrorActionPreference = 'Stop'
$env:DOTNET_CLI_UI_LANGUAGE = 'en'
$kodeDir = $PSScriptRoot
$moduleDir = Split-Path -Parent $kodeDir
$solutionFile = Join-Path $kodeDir 'ErpCatalog.slnx'
$appProject = Join-Path $kodeDir 'src\Belajar.DataAccessApi\Belajar.DataAccessApi.csproj'
$testProject = Join-Path $kodeDir 'tests\Belajar.DataAccessApi.Tests\Belajar.DataAccessApi.Tests.csproj'
$solusiDir = Join-Path $moduleDir 'solusi'
$container = if ($env:SQLSERVER_CONTAINER) { $env:SQLSERVER_CONTAINER } else { 'belajar-backend-sqlserver-1' }

$passed = 0
$total = 12
$tempDirs = @()
$tempDatabases = @()
$previousConnection = $env:ConnectionStrings__ErpDb
$defaultPassword = if ($env:MSSQL_SA_PASSWORD) { $env:MSSQL_SA_PASSWORD } else { 'Belajar#Sql2025' }
$connBuilder = [System.Data.Common.DbConnectionStringBuilder]::new()
$connBuilder.set_ConnectionString($(if ($previousConnection) { $previousConnection } else {
    "Server=localhost,1433;User Id=sa;Password=$defaultPassword;TrustServerCertificate=True" }))
$saPassword = if ($connBuilder.ContainsKey('Password')) { [string]$connBuilder['Password'] }
    elseif ($connBuilder.ContainsKey('Pwd')) { [string]$connBuilder['Pwd'] }
    else { $defaultPassword }

function Assert-ExitCode([string]$Step) {
    if ($LASTEXITCODE -ne 0) { throw "Gagal: $Step (exit code $LASTEXITCODE)" }
}

function Invoke-TestProject([string]$Target, [string[]]$Extra) {
    $output = dotnet test $Target -c Release @Extra
    $output | Out-Host
    Assert-ExitCode "dotnet test $Target"
    if (-not ($output -match 'Passed:\s+[1-9]\d*')) { throw "Tidak ada test yang berjalan: $Target" }
}

function New-ConnectionString([string]$Database) {
    $builder = [System.Data.Common.DbConnectionStringBuilder]::new()
    $builder.set_ConnectionString($(if ($previousConnection) { $previousConnection } else {
        'Server=localhost,1433;User Id=sa;Password=Belajar#Sql2025;TrustServerCertificate=True' }))
    $null = $builder.Remove('Initial Catalog')
    $builder['Database'] = $Database
    return $builder.get_ConnectionString()
}

function Invoke-Sqlcmd([string]$Database, [string]$Sql) {
    $result = $Sql | docker exec -i $container /opt/mssql-tools18/bin/sqlcmd `
        -C -S localhost -U sa -P $saPassword -d $Database -b -I -h -1 -W 2>&1
    if ($LASTEXITCODE -ne 0) { throw "sqlcmd gagal: $($result -join "`n")" }
    return $result
}

function Get-PlanSummary([string]$ToolsDir, [string]$Database) {
    $lines = @(& (Join-Path $ToolsDir 'show-plan.ps1') -Database $Database)
    $readsLine = $lines | Where-Object { $_ -like 'logical reads:*' } | Select-Object -First 1
    if (-not $readsLine) { throw "show-plan.ps1 tidak mencetak baris logical reads.`n$($lines -join "`n")" }
    $reads = [int]($readsLine -replace '\D', '')
    return @{ Lines = $lines; Reads = $reads; Text = ($lines -join "`n") }
}

function Wait-ForApp([System.Diagnostics.Process]$Process, [string]$Log) {
    $baseUrl = $null
    for ($attempt = 0; $attempt -lt 60 -and -not $baseUrl; $attempt++) {
        Start-Sleep -Milliseconds 500
        $line = Select-String -Path $Log -Pattern 'Now listening on: (http://\S+)' -ErrorAction SilentlyContinue
        if ($line) { $baseUrl = $line.Matches[0].Groups[1].Value }
    }
    if (-not $baseUrl) { throw "Aplikasi tidak menyala.`n$(Get-Content $Log -Raw)" }
    return $baseUrl
}

function Get-StatusCode([string]$Url) {
    try { return [int](Invoke-WebRequest $Url -SkipHttpErrorCheck).StatusCode }
    catch { return -1 }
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

    Write-Host "[3/$total] Tidak ada package Microsoft 11.x yang ikut ter-resolve, Dapper di-pin..."
    foreach ($project in @($appProject, $testProject)) {
        $packages = dotnet list $project package --include-transitive
        Assert-ExitCode "dotnet list package $project"
        if (-not ($packages -match 'Microsoft\.EntityFrameworkCore\.SqlServer')) {
            throw "Package EF Core SqlServer tidak ditemukan di $project"
        }
        $wrong = @($packages | Where-Object { $_ -match '>\s+Microsoft\.\S+.*\s11\.\d+\.\d+' })
        if ($wrong.Count -gt 0) { throw "Package 11.x ditemukan: $($wrong -join '; ')" }
    }
    if (-not ((dotnet list $appProject package) -match 'Dapper\s+2\.1\.100\s+2\.1\.100')) {
        throw 'Dapper 2.1.100 tidak ter-resolve di project aplikasi.'
    }
    $passed++

    Write-Host "[4/$total] Verifikasi idempotent migration script (dotnet ef)..."
    Push-Location $kodeDir
    try {
        $sqlScript = dotnet dotnet-ef migrations script --idempotent --project $appProject --configuration Release --no-build 2>&1 | Out-String
        Assert-ExitCode 'dotnet ef migrations script --idempotent'
        foreach ($name in 'AddItemReorderPoint', 'AddPurchasingAndInventory', 'AddStockCardIndex') {
            $guard = "IF NOT EXISTS \(\s*SELECT \* FROM \[__EFMigrationsHistory\]\s*WHERE \[MigrationId\] = N'\d+_$name'"
            if ($sqlScript -notmatch $guard) { throw "Script migration tanpa penjaga idempoten untuk $name." }
        }
        if ($sqlScript -notmatch 'CREATE INDEX \[IX_StockMovements_StockCard\][^;]*INCLUDE \(\[MovementType\], \[Quantity\], \[SourceDocument\]\)') {
            throw 'Script migration tidak memuat covering index IX_StockMovements_StockCard.'
        }
    }
    finally {
        Pop-Location
    }
    $passed++

    Write-Host "[5/$total] dotnet ef database update ke database kosong, seed berulang, lalu API..."
    $database = "BelajarModul24_Uji_$([guid]::NewGuid().ToString('N').Substring(0, 12))"
    $tempDatabases += $database
    $env:ConnectionStrings__ErpDb = New-ConnectionString $database
    $appDir = Split-Path -Parent $appProject
    $log = Join-Path ([IO.Path]::GetTempPath()) "m24-uji-$PID.log"
    $app = $null
    Push-Location $kodeDir
    try {
        dotnet dotnet-ef database update --project $appProject --configuration Release --no-build | Out-Host
        Assert-ExitCode 'dotnet ef database update'
        # Update kedua tanpa migration baru tetap menjalankan seeding: tidak boleh menggandakan data.
        dotnet dotnet-ef database update --project $appProject --configuration Release --no-build | Out-Host
        Assert-ExitCode 'dotnet ef database update (kedua)'

        # Port 0: sistem operasi memilih port kosong.
        $app = Start-Process dotnet -PassThru -WorkingDirectory $appDir -RedirectStandardOutput $log `
            -ArgumentList 'bin/Release/net10.0/Belajar.DataAccessApi.dll', '--urls', 'http://127.0.0.1:0'
        $baseUrl = Wait-ForApp $app $log

        foreach ($expected in @{ items = 4; warehouses = 2; suppliers = 2 }.GetEnumerator()) {
            $response = Invoke-RestMethod "$baseUrl/api/v1/$($expected.Key)"
            $count = @($response).Count
            if ($count -ne $expected.Value) {
                throw "Seed $($expected.Key): diharapkan $($expected.Value) baris, didapat $count."
            }
        }
        $orders = Invoke-RestMethod "$baseUrl/api/v1/purchase-orders?sort=number"
        if ($orders.totalCount -ne 3 -or $orders.items[0].number -ne 'PO/JRF/2026/11/00001' -or $orders.items[0].lineCount -ne 3) {
            throw "Daftar PO tidak sesuai seed: $($orders | ConvertTo-Json -Depth 5 -Compress)"
        }
        $supplier = Invoke-RestMethod "$baseUrl/api/v1/suppliers/SUP-JATI-01"
        if (@($supplier.contacts).Count -ne 2 -or @($supplier.approvedItems).Count -ne 2 -or @($supplier.recentOrders).Count -ne 2) {
            throw "Detail supplier tidak sesuai seed: $($supplier | ConvertTo-Json -Depth 5 -Compress)"
        }
        $card = Invoke-RestMethod "$baseUrl/api/v1/warehouses/JPR-BB/items/RM-JATI-PAPAN/stock-card?from=2026-11-01&to=2026-11-30"
        if (@($card).Count -ne 2 -or $card[0].sourceDocument -ne 'SEED-MI-001') {
            throw "Kartu stok tidak sesuai seed: $($card | ConvertTo-Json -Compress)"
        }
        $value = Invoke-RestMethod "$baseUrl/api/v1/reports/inventory-value"
        if (@($value).Count -ne 2 -or ($value | Measure-Object totalValue -Sum).Sum -ne 158375000) {
            throw "Laporan nilai persediaan tidak sesuai seed: $($value | ConvertTo-Json -Compress)"
        }
        $bom = Invoke-RestMethod "$baseUrl/api/v1/items/FG-KM01-JATI/bom"
        if (@($bom.components).Count -ne 2) { throw 'BOM kursi harus punya dua komponen.' }
        foreach ($case in @{
                "$baseUrl/api/v1/purchase-orders?page=0" = 400
                "$baseUrl/api/v1/purchase-orders?sort=totalAmount" = 400
                "$baseUrl/api/v1/purchase-orders/not-a-guid" = 404
                "$baseUrl/api/v1/suppliers/TIDAK-ADA" = 404
                "$baseUrl/api/v1/warehouses/JPR-BB/items/RM-JATI-PAPAN/stock-card?limit=9999" = 400
            }.GetEnumerator()) {
            $status = Get-StatusCode $case.Key
            if ($status -ne $case.Value) { throw "$($case.Key): diharapkan $($case.Value), didapat $status." }
        }
    }
    finally {
        if ($app -and -not $app.HasExited) { $app.Kill($true); $app.WaitForExit() }
        Pop-Location
        Remove-Item $log -ErrorAction SilentlyContinue
        $env:ConnectionStrings__ErpDb = $previousConnection
    }
    $passed++

    Write-Host "[6/$total] Alur Praktik di README pada salinan: hapus index, ukur, tulis ulang index, ukur lagi..."
    $copy = Join-Path ([IO.Path]::GetTempPath()) "m24-uji-copy-$([guid]::NewGuid().ToString('N').Substring(0, 8))"
    $tempDirs += $copy
    Copy-Item -Recurse $kodeDir $copy
    Get-ChildItem $copy -Recurse -Directory -Include 'bin', 'obj' | Remove-Item -Recurse -Force
    $copyApp = Join-Path $copy 'src\Belajar.DataAccessApi\Belajar.DataAccessApi.csproj'
    $configFile = Join-Path $copy 'src\Belajar.DataAccessApi\Data\Configurations\StockMovementConfiguration.cs'
    $database = "BelajarModul24_Uji_$([guid]::NewGuid().ToString('N').Substring(0, 12))"
    $tempDatabases += $database
    $env:ConnectionStrings__ErpDb = New-ConnectionString $database
    Push-Location $copy
    try {
        $original = Get-Content $configFile -Raw
        $indexBlock = [regex]::Match($original, '(?s)\r?\n\s*// Covering index untuk kartu stok.*?HasDatabaseName\("IX_StockMovements_StockCard"\);')
        if (-not $indexBlock.Success) { throw 'Blok index tidak ditemukan di StockMovementConfiguration.cs.' }
        [IO.File]::WriteAllText($configFile, $original.Replace($indexBlock.Value, ''))

        dotnet tool restore | Out-Host
        Assert-ExitCode 'dotnet tool restore (salinan)'
        # dotnet ef tidak me-restore project sendiri; salinan baru belum punya obj/project.assets.json.
        dotnet restore $copyApp | Out-Host
        Assert-ExitCode 'dotnet restore (salinan)'
        dotnet dotnet-ef migrations remove --project $copyApp | Out-Host
        Assert-ExitCode 'dotnet ef migrations remove'
        if (Get-ChildItem (Join-Path $copy 'src\Belajar.DataAccessApi\Data\Migrations') -Filter '*AddStockCardIndex*') {
            throw 'Migration AddStockCardIndex masih ada sesudah migrations remove.'
        }
        dotnet dotnet-ef database update --project $copyApp | Out-Host
        Assert-ExitCode 'dotnet ef database update (salinan)'

        $seed = Get-Content (Join-Path $copy 'tools\seed-volume.sql') -Raw
        foreach ($run in 1..2) {
            $rows = (Invoke-Sqlcmd $database $seed | Where-Object { $_ -match '^\d+$' } | Select-Object -Last 1)
            if ($rows -ne '200000') { throw "seed-volume.sql putaran ${run}: diharapkan 200000, didapat '$rows'." }
        }

        $before = Get-PlanSummary (Join-Path $copy 'tools') $database
        $before.Lines | Out-Host
        if ($before.Text -notmatch 'operator: Clustered Index Scan \[PK_StockMovements\]' -or $before.Text -notmatch 'operator: Sort' -or $before.Reads -lt 1000) {
            throw "Plan sebelum index tidak seperti yang diharapkan:`n$($before.Text)"
        }

        # Pembaca menulis index ini sendiri di README.
        [IO.File]::WriteAllText($configFile, $original)
        dotnet dotnet-ef migrations add AddStockCardIndex --project $copyApp | Out-Host
        Assert-ExitCode 'dotnet ef migrations add'
        $migrationFile = Get-ChildItem (Join-Path $copy 'src\Belajar.DataAccessApi\Data\Migrations') -Filter '*_AddStockCardIndex.cs' |
            Where-Object { $_.Name -notlike '*.Designer.cs' }
        if (-not $migrationFile -or -not (Select-String -Path $migrationFile.FullName -Pattern 'includeColumns|IX_StockMovements_StockCard')) {
            throw 'Migration baru tidak memuat covering index.'
        }
        dotnet dotnet-ef database update --project $copyApp | Out-Host
        Assert-ExitCode 'dotnet ef database update (index)'

        $after = Get-PlanSummary (Join-Path $copy 'tools') $database
        $after.Lines | Out-Host
        if ($after.Text -notmatch 'operator: Index Seek \[IX_StockMovements_StockCard\]' -or $after.Text -match 'operator: Sort|Key Lookup|Clustered Index Scan' -or $after.Reads -le 0 -or $after.Reads -ge 20) {
            throw "Plan sesudah index tidak seperti yang diharapkan:`n$($after.Text)"
        }
        Write-Host "  logical reads: $($before.Reads) -> $($after.Reads)"
    }
    finally {
        dotnet dotnet-ef database drop --force --project $copyApp 2>&1 | Out-Host
        Pop-Location
        $env:ConnectionStrings__ErpDb = $previousConnection
    }
    $passed++

    for ($i = 1; $i -le 4; $i++) {
        Write-Host "[$($i + 6)/$total] Build, test, package, dan README latihan-$i..."
        $latihanDir = Join-Path $solusiDir "latihan-$i"
        Invoke-TestProject (Join-Path $latihanDir "Latihan$i.Tests\Latihan$i.Tests.csproj") @()
        foreach ($csproj in (Get-ChildItem $latihanDir -Recurse -Filter '*.csproj')) {
            $pkgs = dotnet list $csproj.FullName package --include-transitive
            Assert-ExitCode "dotnet list package $($csproj.Name)"
            $wrong = @($pkgs | Where-Object { $_ -match '>\s+Microsoft\.\S+.*\s11\.\d+\.\d+' })
            if ($wrong.Count -gt 0) { throw "Package 11.x ditemukan di $($csproj.Name): $($wrong -join '; ')" }
        }
        if ($i -eq 3) {
            $l3Data = Join-Path $latihanDir 'Latihan3.Data\Latihan3.Data.csproj'
            if (-not ((dotnet list $l3Data package) -match 'Dapper\s+2\.1\.100\s+2\.1\.100')) {
                throw 'Dapper 2.1.100 tidak ter-resolve di Latihan3.Data.'
            }
        }
        $readme = Get-Content (Join-Path $latihanDir 'README.md') -Raw
        foreach ($heading in '## Prasyarat', '## Menjalankan', '## Menguji', '## Kenapa solusinya begini', '## Versi dependency') {
            if (-not $readme.Contains($heading)) { throw "README latihan-$i tanpa bagian '$heading'." }
        }
        $passed++
    }

    Write-Host "[11/$total] Komentar 'File:' di setiap berkas C# tulisan tangan..."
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

    Write-Host "[12/$total] Tanpa BOM dan byte NUL di berkas teks (termasuk migration)..."
    $textFiles = @(Get-ChildItem $moduleDir -Recurse -File |
        Where-Object { $_.FullName -notmatch '[\\/](bin|obj)[\\/]' -and $_.Extension -in '.cs', '.csproj', '.slnx', '.json', '.ps1', '.sql', '.md', '.example' })
    if ($textFiles.Count -lt 40) { throw "Terlalu sedikit berkas teks yang diperiksa: $($textFiles.Count)" }
    foreach ($file in $textFiles) {
        $bytes = [IO.File]::ReadAllBytes($file.FullName)
        if ($bytes.Length -ge 3 -and $bytes[0] -eq 0xEF -and $bytes[1] -eq 0xBB -and $bytes[2] -eq 0xBF) { throw "BOM UTF-8: $($file.FullName)" }
        if ($bytes -contains 0) { throw "Byte NUL: $($file.FullName)" }
    }
    $passed++

    if ($passed -ne $total) { throw "Hanya $passed dari $total pemeriksaan." }
    Write-Host "SEMUA LULUS ($passed/$total pemeriksaan Modul 24 ASP.NET Core)."
}
finally {
    $env:ConnectionStrings__ErpDb = $previousConnection
    foreach ($database in $tempDatabases) {
        # Tidak ada yang boleh tertinggal, juga bila pemeriksaan gagal di tengah jalan.
        $null = "IF DB_ID('$database') IS NOT NULL BEGIN ALTER DATABASE [$database] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [$database]; END" |
            docker exec -i $container /opt/mssql-tools18/bin/sqlcmd -C -S localhost -U sa -P $saPassword -b 2>&1
    }
    foreach ($dir in $tempDirs) { Remove-Item $dir -Recurse -Force -ErrorAction SilentlyContinue }
    Get-ChildItem -Path $moduleDir -Recurse -Directory -Include 'bin', 'obj' |
        Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
}
