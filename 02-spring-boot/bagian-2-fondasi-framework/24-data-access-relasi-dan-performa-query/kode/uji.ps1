# Test Runner · Modul 24 · Data access 2: relasi & performa query (Spring Boot 4.2.0 / Java 25)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$proj = Join-Path $PSScriptRoot 'bank-data'
$ops = Join-Path $PSScriptRoot 'operasional'
$mvnw = Join-Path $proj 'mvnw.cmd'
$container = 'belajar-backend-postgres-1'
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
    $pgHost = '127.0.0.1'
    $pgPort = 5432
    if ($env:DB_URL -match '^jdbc:postgresql://(?<host>[^:/?#]+)(?::(?<port>\d+))?/') {
        $pgHost = $Matches['host']
        if ($Matches['port']) { $pgPort = [int]$Matches['port'] }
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

# Menjalankan SQL lewat psql di container, sama seperti perintah di README. Mengembalikan keluaran sebagai teks.
function Invoke-Psql([string]$Sql, [string]$Database = 'belajar', [string]$Username = 'postgres') {
    $out = $Sql | docker exec -i $container psql -U $Username -d $Database -v ON_ERROR_STOP=1 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "psql gagal:`n$out" }
    return $out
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
            if ([int]$suite.failures -ne 0 -or [int]$suite.errors -ne 0) { throw "ada test gagal di $($report.Name)" }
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
    $errLog = Join-Path ([IO.Path]::GetTempPath()) "bank-data-$([guid]::NewGuid()).err.log"
    $smokeSchema = "m24_smoke_" + ([guid]::NewGuid().ToString('N').Substring(0, 8))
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
    if ($baseUrl -notmatch '^jdbc:postgresql://(localhost|127\.0\.0\.1):(?<port>\d+)/(?<db>[A-Za-z0-9_]+)$') {
        throw "smoke test hanya mendukung DB_URL berbentuk jdbc:postgresql://localhost:<port>/<database>, bukan $baseUrl"
    }
    $database = $Matches['db']
    $pgUser = if ($prevEnv.DB_USERNAME) { $prevEnv.DB_USERNAME } else { 'postgres' }

    Push-Location $proj
    try {
        $out = & $mvnw -B clean package -DskipTests 2>&1 | Out-String
        if ($LASTEXITCODE -ne 0) { throw "mvn package gagal:`n$out" }

        $env:DB_URL = "${baseUrl}?currentSchema=${smokeSchema}"
        $env:DB_USERNAME = $pgUser
        $env:DB_PASSWORD = if ($prevEnv.DB_PASSWORD) { $prevEnv.DB_PASSWORD } else { 'postgres' }
        $env:SPRING_FLYWAY_SCHEMAS = $smokeSchema
        $env:SPRING_FLYWAY_CREATE_SCHEMAS = 'true'
        $env:SPRING_FLYWAY_LOCATIONS = 'classpath:db/migration,classpath:db/seed'
        $env:SPRING_JPA_PROPERTIES_HIBERNATE_DEFAULT_SCHEMA = $smokeSchema

        $server = Start-Process (Join-Path $env:JAVA_HOME 'bin\java.exe') -PassThru -WindowStyle Hidden `
            -ArgumentList '-jar', 'target/bank-data-0.1.0-SNAPSHOT.jar', '--server.port=0' `
            -RedirectStandardOutput $log -RedirectStandardError $errLog

        $port = $null
        for ($i = 0; $i -lt 120 -and -not $port; $i++) {
            Start-Sleep -Milliseconds 500
            $match = Get-Content $log -ErrorAction SilentlyContinue | Select-String 'Tomcat started on port (\d+)'
            if ($match) { $port = $match.Matches[0].Groups[1].Value }
        }
        if (-not $port) {
            $errText = Get-Content $errLog -Raw -ErrorAction SilentlyContinue
            throw "server tidak siap dalam 60 detik.`n$errText"
        }
        $base = "http://localhost:$port/api/v1"

        $account = Invoke-RestMethod "$base/accounts/9010000017"
        if ($account.accountNumber -ne '9010000017') { throw "accountNumber salah: $($account.accountNumber)" }
        if ([decimal]$account.balance -ne 15000000.00) { throw "balance salah: $($account.balance)" }

        $customer = Invoke-RestMethod "$base/customers/CIF-20260001"
        if (@($customer.accounts).Count -ne 1 -or @($customer.contacts).Count -ne 2) { throw 'detail nasabah salah' }
        if ($customer.PSObject.Properties.Name -contains 'nik') { throw 'NIK tidak boleh ikut di response' }

        $branch = Invoke-RestMethod "$base/branches/1/accounts"
        if ($branch.totalItems -ne 1 -or ($branch.items[0].services -join ',') -ne 'E_STATEMENT,MOBILE_BANKING') {
            throw "daftar rekening cabang salah: $($branch | ConvertTo-Json -Depth 5 -Compress)"
        }

        $entries = Invoke-RestMethod "$base/accounts/9010000017/entries?size=2"
        if ($entries.totalItems -ne 3 -or $entries.items[0].referenceNumber -ne 'TRX-SEED-0003') { throw 'mutasi salah' }

        $report = @(Invoke-RestMethod "$base/branches/1/activity-report?from=2026-01-01&to=2026-12-31&sort=totalDebit&direction=desc")
        if ($report[0].entryCount -ne 3 -or [decimal]$report[0].totalDebit -ne 5000000.00) { throw 'laporan salah' }

        foreach ($url in @("$base/branches/1/activity-report?from=2026-01-01&to=2026-12-31&sort=nik",
                           "$base/branches/abc/accounts",
                           "$base/customers/bukan-cif")) {
            $status = 0
            try { Invoke-RestMethod $url | Out-Null } catch { $status = [int]$_.Exception.Response.StatusCode }
            if ($status -ne 400) { throw "$url seharusnya 400, bukan $status" }
        }

        # Migration V4 (CREATE INDEX CONCURRENTLY) harus selesai lewat jalur JAR dan menghasilkan index valid.
        $valid = Invoke-Psql ("SELECT count(*) FROM pg_index WHERE indexrelid = '${smokeSchema}.idx_account_entries_account_posted'::regclass AND indisvalid;") -Database $database -Username $pgUser
        if ($valid -notmatch '\b1\b') { throw "index V4 tidak valid:`n$valid" }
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
        $dropOutput = docker exec $container psql -v ON_ERROR_STOP=1 -U $pgUser -d $database `
            -c "DROP SCHEMA IF EXISTS `"$smokeSchema`" CASCADE;" 2>&1 | Out-String
        $dropExit = $LASTEXITCODE
        Remove-Item -Force $log, $errLog -ErrorAction SilentlyContinue
        Remove-Item -Recurse -Force (Join-Path $proj 'target') -ErrorAction SilentlyContinue
        Pop-Location
        if ($dropExit -ne 0) { throw "schema $smokeSchema gagal dihapus dari database ${database}:`n$dropOutput" }
    }
}

# Menjalankan langkah EXPLAIN dari README lewat psql: plan sebelum dan sesudah index.
function Invoke-ExplainPractice {
    $database = if ($env:DB_URL -match '^jdbc:postgresql://[^/]+/(?<db>[A-Za-z0-9_]+)') { $Matches['db'] } else { 'belajar' }
    $pgUser = if ($env:DB_USERNAME) { $env:DB_USERNAME } else { 'postgres' }
    $schema = "m24_latihan_" + ([guid]::NewGuid().ToString('N').Substring(0, 8))
    $path = "SET search_path TO $schema;`n"
    try {
        Invoke-Psql "CREATE SCHEMA $schema;" -Database $database -Username $pgUser | Out-Null
        $sql = $path
        foreach ($f in 'V1__init_core_banking.sql', 'V2__add_account_daily_limit.sql', 'V3__relations_and_entries.sql') {
            $sql += Get-Content (Join-Path $proj "src\main\resources\db\migration\$f") -Raw
        }
        $sql += Get-Content (Join-Path $ops 'load-explain-data.sql') -Raw
        Invoke-Psql $sql -Database $database -Username $pgUser | Out-Null

        $fkBefore = Invoke-Psql ($path + (Get-Content (Join-Path $ops 'fk-tanpa-index.sql') -Raw)) -Database $database -Username $pgUser
        if ($fkBefore -notmatch 'account_entries\s*\|\s*account_id') { throw "FK tanpa index tidak terdeteksi:`n$fkBefore" }
        $before = Invoke-Psql ($path + (Get-Content (Join-Path $ops 'explain-mutasi.sql') -Raw)) -Database $database -Username $pgUser
        if ($before -notmatch 'Seq Scan on account_entries') { throw "sebelum index seharusnya Seq Scan:`n$before" }
        if ($before -notmatch 'rows=20\.00') { throw "query harus mengembalikan 20 baris:`n$before" }

        $v4Sql = Get-Content (Join-Path $proj 'src\main\resources\db\migration\V4__index_account_entries.sql') -Raw
        Invoke-Psql ($path + $v4Sql + "`nANALYZE account_entries;") -Database $database -Username $pgUser | Out-Null

        $after = Invoke-Psql ($path + (Get-Content (Join-Path $ops 'explain-mutasi.sql') -Raw)) -Database $database -Username $pgUser
        if ($after -notmatch 'Index Scan using idx_account_entries_account_posted') { throw "sesudah index seharusnya Index Scan:`n$after" }
        if ($after -match 'Seq Scan|Sort') { throw "sesudah index tidak boleh ada Seq Scan atau Sort:`n$after" }
        $fkAfter = Invoke-Psql ($path + (Get-Content (Join-Path $ops 'fk-tanpa-index.sql') -Raw)) -Database $database -Username $pgUser
        if ($fkAfter -notmatch '\(0 rows\)') { throw "FK tanpa index seharusnya kosong:`n$fkAfter" }
    }
    finally {
        $drop = docker exec $container psql -v ON_ERROR_STOP=1 -U $pgUser -d $database -c "DROP SCHEMA IF EXISTS $schema CASCADE;" 2>&1 | Out-String
        $dropExit = $LASTEXITCODE
        if ($dropExit -ne 0) { throw "schema $schema gagal dihapus:`n$drop" }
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

function Assert-NoBomOrNul {
    $files = Get-ChildItem $root -Recurse -File | Where-Object {
        $_.FullName -notmatch '\\(target|\.mvn)\\' -and $_.Extension -in '.java', '.sql', '.xml', '.yml', '.md', '.ps1', '.example'
    }
    foreach ($f in $files) {
        $bytes = [IO.File]::ReadAllBytes($f.FullName)
        if ($bytes.Length -ge 3 -and $bytes[0] -eq 0xEF -and $bytes[1] -eq 0xBB -and $bytes[2] -eq 0xBF) { throw "BOM di $($f.FullName)" }
        if ($bytes -contains 0) { throw "byte NUL di $($f.FullName)" }
    }
}

$jdkBin = Resolve-Jdk25Bin
$env:JAVA_HOME = Split-Path $jdkBin -Parent
$env:PATH = "$jdkBin;$env:PATH"
$env:MAVEN_OPTS = '--enable-native-access=ALL-UNNAMED'
# ProductionDefaultsTest menguji application.yml apa adanya, jadi override dari shell dibuang.
Remove-Item Env:SPRING_FLYWAY_LOCATIONS, Env:SPRING_PROFILES_ACTIVE -ErrorAction SilentlyContinue

Write-Host "=== Menguji kode Modul 24 Spring Boot 4.2.0 (PostgreSQL 19) ==="
Assert-PostgresReady

Assert-Run 'kode/bank-data (50 test)' { Invoke-MavenTest $proj 50 }
Assert-Run 'kode/bank-data (smoke: jar + Flyway seed + V4 CONCURRENTLY + endpoint)' { Invoke-SmokeTest }
Assert-Run 'kode/operasional (EXPLAIN sebelum dan sesudah index lewat psql)' { Invoke-ExplainPractice }

$jumlah = @{ 1 = 6; 2 = 6; 3 = 5; 4 = 1 }
foreach ($n in 1..4) {
    Assert-Run "solusi/latihan-$n ($($jumlah[$n]) test)" {
        Invoke-MavenTest (Join-Path $root "solusi\latihan-$n") $jumlah[$n]
    }
}

Assert-Run "Komentar '// File:' di setiap berkas Java tulisan tangan" { Assert-FileHeaders }
Assert-Run 'Tanpa BOM atau byte NUL' { Assert-NoBomOrNul }

# Pembersihan artefak build di seluruh folder modul.
Get-ChildItem $root -Recurse -Directory -Force -ErrorAction SilentlyContinue |
    Where-Object { $_.Name -in 'bin', 'obj', 'target', 'dist', 'node_modules' } |
    ForEach-Object { Remove-Item -Recurse -Force $_.FullName -ErrorAction SilentlyContinue }

if ($gagal -gt 0) {
    Write-Host "ADA $gagal PEMERIKSAAN GAGAL ($lulus lulus)."
    exit 1
}
Write-Host "SEMUA LULUS ($lulus/$($lulus + $gagal) pemeriksaan Modul 24 Spring Boot)."
exit 0
