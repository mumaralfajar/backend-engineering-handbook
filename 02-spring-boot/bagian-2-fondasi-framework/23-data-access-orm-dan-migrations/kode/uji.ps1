# Test Runner · Modul 23 · Data access 1: ORM & migrations (Spring Boot 4.2.0 / Java 25)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$proj = Join-Path $PSScriptRoot 'bank-data'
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

function Assert-PostgresReady {
    $tcp = [System.Net.Sockets.TcpClient]::new()
    try {
        $async = $tcp.BeginConnect('127.0.0.1', 5432, $null, $null)
        if (-not $async.AsyncWaitHandle.WaitOne(2000)) {
            throw "Timeout menyambung ke PostgreSQL di localhost:5432"
        }
        $tcp.EndConnect($async)
    }
    finally {
        $tcp.Dispose()
    }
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

function Invoke-SmokeTest {
    $log = Join-Path ([IO.Path]::GetTempPath()) "bank-data-$([guid]::NewGuid()).log"
    $smokeSchema = "m23_smoke_" + ([guid]::NewGuid().ToString('N').Substring(0, 8))
    $server = $null
    $prevEnv = @{
        DB_URL = $env:DB_URL
        DB_USERNAME = $env:DB_USERNAME
        DB_PASSWORD = $env:DB_PASSWORD
        SPRING_FLYWAY_SCHEMAS = $env:SPRING_FLYWAY_SCHEMAS
        SPRING_FLYWAY_CREATE_SCHEMAS = $env:SPRING_FLYWAY_CREATE_SCHEMAS
        SPRING_FLYWAY_LOCATIONS = $env:SPRING_FLYWAY_LOCATIONS
        SPRING_JPA_PROPERTIES_HIBERNATE_DEFAULT_SCHEMA = $env:SPRING_JPA_PROPERTIES_HIBERNATE_DEFAULT_SCHEMA
    }

    $baseUrl = if ($prevEnv.DB_URL) { $prevEnv.DB_URL } else { 'jdbc:postgresql://localhost:5432/belajar' }
    # Schema smoke dibuang lewat psql di container, jadi DB_URL harus menunjuk database di container itu.
    if ($baseUrl -notmatch '^jdbc:postgresql://(localhost|127\.0\.0\.1):5432/(?<db>[A-Za-z0-9_]+)$') {
        throw "smoke test hanya mendukung DB_URL berbentuk jdbc:postgresql://localhost:5432/<database>, bukan $baseUrl"
    }
    $database = $Matches['db']

    Push-Location $proj
    try {
        $out = & $mvnw -B clean package -DskipTests 2>&1 | Out-String
        if ($LASTEXITCODE -ne 0) { throw "mvn package gagal:`n$out" }

        $env:DB_URL = "${baseUrl}?currentSchema=${smokeSchema}"
        $env:DB_USERNAME = if ($prevEnv.DB_USERNAME) { $prevEnv.DB_USERNAME } else { 'postgres' }
        $env:DB_PASSWORD = if ($prevEnv.DB_PASSWORD) { $prevEnv.DB_PASSWORD } else { 'postgres' }
        $env:SPRING_FLYWAY_SCHEMAS = $smokeSchema
        $env:SPRING_FLYWAY_CREATE_SCHEMAS = 'true'
        $env:SPRING_FLYWAY_LOCATIONS = 'classpath:db/migration,classpath:db/seed'
        $env:SPRING_JPA_PROPERTIES_HIBERNATE_DEFAULT_SCHEMA = $smokeSchema

        $server = Start-Process (Join-Path $env:JAVA_HOME 'bin\java.exe') -PassThru -WindowStyle Hidden `
            -ArgumentList '-jar', 'target/bank-data-0.1.0-SNAPSHOT.jar', '--server.port=0' `
            -RedirectStandardOutput $log

        $port = $null
        for ($i = 0; $i -lt 120 -and -not $port; $i++) {
            Start-Sleep -Milliseconds 500
            $match = Get-Content $log -ErrorAction SilentlyContinue | Select-String 'Tomcat started on port (\d+)'
            if ($match) { $port = $match.Matches[0].Groups[1].Value }
        }
        if (-not $port) { throw 'server tidak siap dalam 60 detik' }

        $response = Invoke-RestMethod "http://localhost:$port/api/v1/accounts/9010000017" -Method Get
        if ($response.accountNumber -ne '9010000017') { throw "accountNumber salah: $($response.accountNumber)" }
        if ([decimal]$response.balance -ne 15000000.00) { throw "balance salah: $($response.balance)" }
    }
    finally {
        if ($server) {
            Stop-Process -Id $server.Id -Force -ErrorAction SilentlyContinue
            $server.WaitForExit()
        }
        foreach ($k in $prevEnv.Keys) {
            if ($null -eq $prevEnv[$k]) { Remove-Item "Env:$k" -ErrorAction SilentlyContinue }
            else { Set-Item "Env:$k" $prevEnv[$k] }
        }
        $dropOutput = docker exec belajar-backend-postgres-1 psql -v ON_ERROR_STOP=1 -U postgres -d $database `
            -c "DROP SCHEMA IF EXISTS `"$smokeSchema`" CASCADE;" 2>&1 | Out-String
        $dropExit = $LASTEXITCODE
        Remove-Item -Force $log -ErrorAction SilentlyContinue
        Remove-Item -Recurse -Force (Join-Path $proj 'target') -ErrorAction SilentlyContinue
        Pop-Location
        if ($dropExit -ne 0) { throw "schema $smokeSchema gagal dihapus dari database ${database}:`n$dropOutput" }
    }
}

function Assert-FileHeaders {
    $files = Get-ChildItem $root -Recurse -Filter '*.java' | Where-Object {
        $_.FullName -notmatch '\\target\\'
    }
    foreach ($f in $files) {
        $first = Get-Content $f.FullName -TotalCount 1
        if ($first -notmatch '^// File: ') {
            throw "Berkas tanpa komentar '// File:' di baris 1: $($f.FullName)"
        }
    }
}

$jdkBin = Resolve-Jdk25Bin
$env:JAVA_HOME = Split-Path $jdkBin -Parent
$env:PATH = "$jdkBin;$env:PATH"
$env:MAVEN_OPTS = '--enable-native-access=ALL-UNNAMED'
# ProductionDefaultsTest menguji application.yml apa adanya, jadi override dari shell dibuang.
Remove-Item Env:SPRING_FLYWAY_LOCATIONS, Env:SPRING_PROFILES_ACTIVE -ErrorAction SilentlyContinue

Write-Host "=== Menguji kode Modul 23 Spring Boot 4.2.0 (PostgreSQL 19) ==="
Assert-PostgresReady

Assert-Run 'kode/bank-data (30 test)' { Invoke-MavenTest $proj 30 }
Assert-Run 'kode/bank-data (smoke: jar + Flyway seed + GET account)' { Invoke-SmokeTest }

$jumlah = @{ 1 = 4; 2 = 4; 3 = 3; 4 = 5 }
foreach ($n in 1..4) {
    Assert-Run "solusi/latihan-$n ($($jumlah[$n]) test)" {
        Invoke-MavenTest (Join-Path $root "solusi\latihan-$n") $jumlah[$n]
    }
}

Assert-Run "Komentar '// File:' di setiap berkas Java tulisan tangan" { Assert-FileHeaders }

if ($gagal -gt 0) {
    Write-Host "ADA $gagal PEMERIKSAAN GAGAL ($lulus lulus)."
    exit 1
}
Write-Host "SEMUA LULUS ($lulus/7 pemeriksaan Modul 23 Spring Boot)."
exit 0
