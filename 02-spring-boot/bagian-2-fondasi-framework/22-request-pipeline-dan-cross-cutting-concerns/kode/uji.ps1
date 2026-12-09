# Test Runner · Modul 22 · Request pipeline & cross-cutting concerns (Spring Boot 4.2.0 / Java 25)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$proj = Join-Path $PSScriptRoot 'bank-pipeline'
$mvnw = Join-Path $proj 'mvnw.cmd'
$lulus = 0
$gagal = 0

function Resolve-Jdk25Bin {
    $kandidat = @(
        "$env:USERPROFILE\.jdks\temurin-25.0.4.1\bin",
        "$env:JAVA_HOME\bin"
    )
    foreach ($dir in $kandidat) {
        if ($dir -and (Test-Path (Join-Path $dir 'javac.exe'))) {
            $ver = & (Join-Path $dir 'java.exe') -version 2>&1 | Out-String
            if ($ver -match '"25[\."]') { return $dir }
        }
    }
    throw "JDK 25 tidak ditemukan. Pastikan JAVA_HOME menunjuk ke JDK 25."
}

function Assert-Run([string]$Nama, [scriptblock]$Aksi) {
    try {
        & $Aksi
        Write-Host "LULUS  $Nama"
        $script:lulus++
    }
    catch {
        Write-Host "GAGAL  $Nama : $_"
        $script:gagal++
    }
}

# Menjalankan mvn test lalu memastikan jumlah test yang berjalan sesuai harapan.
function Invoke-MavenTest([string]$Dir, [int]$JumlahTest) {
    Push-Location $proj
    try {
        $out = & $mvnw -B -f (Join-Path $Dir 'pom.xml') clean test 2>&1 | Out-String
        if ($LASTEXITCODE -ne 0) { throw "mvn test gagal:`n$out" }
        $reports = Get-ChildItem (Join-Path $Dir 'target\surefire-reports') -Filter 'TEST-*.xml'
        $jalan = 0
        foreach ($report in $reports) {
            $suite = ([xml](Get-Content $report.FullName -Raw)).testsuite
            $jalan += [int]$suite.tests - [int]$suite.skipped
        }
        if ($jalan -ne $JumlahTest) { throw "jumlah test $jalan, seharusnya $JumlahTest" }
    }
    finally {
        Remove-Item -Recurse -Force (Join-Path $Dir 'target') -ErrorAction SilentlyContinue
        Pop-Location
    }
}

# Menjalankan jar sungguhan di port acak, lalu memeriksa header dan baris log JSON.
function Invoke-SmokeTest {
    $log = Join-Path ([IO.Path]::GetTempPath()) "bank-pipeline-$([guid]::NewGuid()).log"
    $server = $null
    Push-Location $proj
    try {
        $out = & $mvnw -B clean package -DskipTests 2>&1 | Out-String
        if ($LASTEXITCODE -ne 0) { throw "mvn package gagal:`n$out" }
        $server = Start-Process (Join-Path $env:JAVA_HOME 'bin\java.exe') -PassThru -WindowStyle Hidden `
            -ArgumentList '-jar', 'target/bank-pipeline-0.1.0-SNAPSHOT.jar', '--server.port=0' `
            -RedirectStandardOutput $log

        $port = $null
        for ($i = 0; $i -lt 120 -and -not $port; $i++) {
            Start-Sleep -Milliseconds 500
            $match = Get-Content $log -ErrorAction SilentlyContinue | Select-String 'Tomcat started on port (\d+)'
            if ($match) { $port = $match.Matches[0].Groups[1].Value }
        }
        if (-not $port) { throw 'server tidak siap dalam 60 detik' }

        $response = Invoke-WebRequest "http://localhost:$port/api/v1/transfers" -Method Post `
            -ContentType 'application/json' `
            -Headers @{ 'X-Channel' = 'TELLER'; 'X-Correlation-Id' = 'uji-smoke-0001' } `
            -Body '{"referenceId":"TRX-SMOKE","sourceAccount":"9010000017","targetAccount":"9020000015","amountIdr":10000.00}'
        if ($response.StatusCode -ne 201) { throw "status $($response.StatusCode), seharusnya 201" }
        if ("$($response.Headers['X-Correlation-Id'])" -ne 'uji-smoke-0001') { throw 'header X-Correlation-Id salah' }

        $akses = $null
        for ($i = 0; $i -lt 20 -and -not $akses; $i++) {
            Start-Sleep -Milliseconds 250
            $akses = Get-Content $log | Where-Object { $_.StartsWith('{') } | ForEach-Object { $_ | ConvertFrom-Json } |
                Where-Object { $_.message -eq 'Request selesai' -and $_.correlationId -eq 'uji-smoke-0001' }
        }
        if (-not $akses) { throw 'baris access log JSON dengan correlationId tidak ditemukan' }
        if ($akses.status -ne 201) { throw "status di log $($akses.status), seharusnya 201" }
    }
    finally {
        if ($server) {
            Stop-Process -Id $server.Id -Force -ErrorAction SilentlyContinue
            $server.WaitForExit()
        }
        Remove-Item -Force $log -ErrorAction SilentlyContinue
        Remove-Item -Recurse -Force (Join-Path $proj 'target') -ErrorAction SilentlyContinue
        Pop-Location
    }
}

$jdkBin = Resolve-Jdk25Bin
$env:JAVA_HOME = Split-Path $jdkBin -Parent
$env:PATH = "$jdkBin;$env:PATH"
$env:MAVEN_OPTS = '--enable-native-access=ALL-UNNAMED'

Write-Host "=== Menguji kode Modul 22 Spring Boot 4.2.0 ==="

Assert-Run 'kode/bank-pipeline (39 test)' { Invoke-MavenTest $proj 39 }
Assert-Run 'kode/bank-pipeline (smoke: jar, header, log JSON)' { Invoke-SmokeTest }

$jumlah = @{ 1 = 3; 2 = 5; 3 = 2; 4 = 2 }
foreach ($n in 1..4) {
    Assert-Run "solusi/latihan-$n ($($jumlah[$n]) test)" {
        Invoke-MavenTest (Join-Path $root "solusi\latihan-$n") $jumlah[$n]
    }
}

if ($gagal -gt 0) {
    Write-Host "ADA $gagal PEMERIKSAAN GAGAL ($lulus lulus)."
    exit 1
}
Write-Host "SEMUA LULUS ($lulus/6 pemeriksaan Modul 22 Spring Boot)."
exit 0
