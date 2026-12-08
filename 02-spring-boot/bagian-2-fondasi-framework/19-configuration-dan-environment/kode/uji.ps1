# Test Runner · Modul 19 · Configuration & environment (Spring Boot 4.2.0 / Java 25)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$gagal = 0

function Resolve-Jdk25Bin {
    $kandidat = @(
        "$env:USERPROFILE\.jdks\temurin-25.0.4.1\bin",
        "$env:JAVA_HOME\bin"
    )
    foreach ($dir in $kandidat) {
        if ($dir -and (Test-Path (Join-Path $dir 'javac.exe'))) {
            $ver = & (Join-Path $dir 'java.exe') -version 2>&1 | Out-String
            if ($ver -match '"25\.') { return $dir }
        }
    }
    throw "JDK 25 tidak ditemukan. Pastikan JAVA_HOME menunjuk ke JDK 25."
}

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

$jdkBin = Resolve-Jdk25Bin
$env:JAVA_HOME = Split-Path $jdkBin -Parent
$env:PATH = "$jdkBin;$env:PATH"
$env:MAVEN_OPTS = '--enable-native-access=ALL-UNNAMED'

Write-Host "=== Menguji kode Modul 19 Spring Boot 4.2.0 ==="

Assert-Run 'kode/bank-config (mvnw test)' {
    $proj = Join-Path $PSScriptRoot 'bank-config'
    Push-Location $proj
    try {
        $out = .\mvnw.cmd -B test 2>&1 | Out-String
        if ($LASTEXITCODE -ne 0) { throw "mvnw test gagal: $out" }
    }
    finally {
        Remove-Item -Recurse -Force (Join-Path $proj 'target') -ErrorAction SilentlyContinue
        Pop-Location
    }
}

foreach ($n in 1..4) {
    Assert-Run "solusi/latihan-$n (mvn test)" {
        $solDir = Join-Path $root "solusi\latihan-$n"
        Push-Location $solDir
        try {
            $out = mvn -q -B test 2>&1 | Out-String
            if ($LASTEXITCODE -ne 0) { throw "mvn test latihan-$n gagal: $out" }
        }
        finally {
            Remove-Item -Recurse -Force (Join-Path $solDir 'target') -ErrorAction SilentlyContinue
            Pop-Location
        }
    }
}

if ($gagal -gt 0) {
    Write-Error "Ada $gagal pemeriksaan gagal."
    exit 1
}
Write-Host "SEMUA LULUS (5/5 pemeriksaan Modul 19 Spring Boot)."
