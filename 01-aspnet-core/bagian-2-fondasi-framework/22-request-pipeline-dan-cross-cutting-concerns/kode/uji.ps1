$ErrorActionPreference = 'Stop'
$env:DOTNET_CLI_UI_LANGUAGE = 'en'
$kodeDir = $PSScriptRoot
$moduleDir = Split-Path -Parent $kodeDir
$solutionFile = Join-Path $kodeDir 'PipelineErp.slnx'
$appProject = Join-Path $kodeDir 'src\Belajar.PipelineApi\Belajar.PipelineApi.csproj'
$testProject = Join-Path $kodeDir 'tests\Belajar.PipelineApi.Tests\Belajar.PipelineApi.Tests.csproj'
$solusiDir = Join-Path $moduleDir 'solusi'

$passed = 0
$total = 9

function Assert-ExitCode([string]$Step) {
    if ($LASTEXITCODE -ne 0) { throw "Gagal: $Step (exit code $LASTEXITCODE)" }
}

# dotnet test keluar 0 walaupun tidak ada test sama sekali, jadi jumlahnya ikut diperiksa.
function Invoke-TestProject([string]$Target, [string[]]$Extra) {
    $output = dotnet test $Target -c Release @Extra
    $output | Out-Host
    Assert-ExitCode "dotnet test $Target"
    if (-not ($output -match 'Passed:\s+[1-9]\d*')) { throw "Tidak ada test yang berjalan: $Target" }
}

try {
    Write-Host "[1/$total] Build PipelineErp.slnx (warning dianggap error)..."
    dotnet build $solutionFile -c Release | Out-Host
    Assert-ExitCode 'dotnet build'
    $passed++

    Write-Host "[2/$total] Test project utama..."
    Invoke-TestProject $solutionFile @('--no-build')
    $passed++

    Write-Host "[3/$total] Tidak ada package Microsoft 11.x yang ikut ter-resolve..."
    foreach ($project in @($appProject, $testProject)) {
        $packages = dotnet list $project package --include-transitive
        Assert-ExitCode "dotnet list package $project"
        if (-not ($packages -match 'Serilog')) { throw "Daftar package tidak terbaca: $project" }
        $wrong = @($packages | Where-Object { $_ -match '>\s+Microsoft\.\S+.*\s11\.\d+\.\d+' })
        if ($wrong.Count -gt 0) { throw "Package 11.x ditemukan: $($wrong -join '; ')" }
    }
    $passed++

    Write-Host "[4/$total] Jalankan aplikasi di port acak, cek header dan log JSON..."
    $logFile = [System.IO.Path]::GetTempFileName()
    $appDir = Split-Path -Parent $appProject
    $process = Start-Process dotnet -PassThru -NoNewWindow -WorkingDirectory $appDir `
        -ArgumentList 'bin/Release/net10.0/Belajar.PipelineApi.dll', '--urls', 'http://127.0.0.1:0' `
        -RedirectStandardOutput $logFile
    try {
        $baseUrl = $null
        $deadline = (Get-Date).AddSeconds(30)
        while (-not $baseUrl -and (Get-Date) -lt $deadline) {
            Start-Sleep -Milliseconds 200
            if ("$(Get-Content $logFile -Raw)" -match 'http://127\.0\.0\.1:\d+') { $baseUrl = $Matches[0] }
        }
        if (-not $baseUrl) { throw 'Aplikasi tidak melaporkan alamat dalam 30 detik.' }

        $response = Invoke-WebRequest "$baseUrl/api/v1/purchase-requests" -Method Post `
            -ContentType 'application/json' `
            -Headers @{ 'X-Demo-User' = 'budi.santoso'; 'X-Correlation-Id' = 'uji-modul-22' } `
            -Body '{"supplierCode":"SUP-001","totalAmountIdr":12500000}'
        if ($response.StatusCode -ne 201) { throw "Status $($response.StatusCode), bukan 201." }
        if ("$($response.Headers['X-Correlation-Id'])" -ne 'uji-modul-22') {
            throw 'Header X-Correlation-Id tidak dikembalikan.'
        }

        Start-Sleep -Milliseconds 500
        $events = Get-Content $logFile | Where-Object { $_.StartsWith('{') } | ConvertFrom-Json
        $matching = @($events | Where-Object { $_.CorrelationId -eq 'uji-modul-22' })
        if (-not ($matching | Where-Object { $_.PurchaseRequestNumber })) { throw 'Log bisnis tidak ada.' }
        if (-not ($matching | Where-Object { $_.StatusCode -eq 201 })) { throw 'Log ringkasan request tidak ada.' }
    }
    finally {
        Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue
        $process.WaitForExit()
        Remove-Item $logFile -Force -ErrorAction SilentlyContinue
    }
    $passed++

    for ($i = 1; $i -le 4; $i++) {
        Write-Host "[$($i + 4)/$total] Build, test, dan README latihan-$i..."
        $latihanDir = Join-Path $solusiDir "latihan-$i"
        Invoke-TestProject (Join-Path $latihanDir "Latihan$i.Tests\Latihan$i.Tests.csproj") @()
        $readme = Get-Content (Join-Path $latihanDir 'README.md') -Raw
        foreach ($heading in '## Prasyarat', '## Menjalankan', '## Menguji', '## Kenapa solusinya begini', '## Versi dependency') {
            if (-not $readme.Contains($heading)) { throw "README latihan-$i tanpa bagian '$heading'." }
        }
        $passed++
    }

    # Linter materi mencocokkan potongan kode lewat komentar ini.
    Write-Host "[9/$total] Komentar 'File:' di setiap berkas C# sesuai lokasinya..."
    $sources = @(Get-ChildItem $kodeDir, $solusiDir -Recurse -Filter *.cs |
        Where-Object { $_.FullName -notmatch '[\\/](bin|obj)[\\/]' })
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
    Write-Host "SEMUA LULUS ($passed/$total pemeriksaan Modul 22 ASP.NET Core)."
}
finally {
    Get-ChildItem -Path $moduleDir -Recurse -Directory -Include 'bin', 'obj' |
        Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
}
