# Test Runner · Modul 15 · Unit testing & TDD dasar (Spring Boot / Java)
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

Write-Host "=== Menguji kode Modul 15 Java (JUnit Jupiter + AssertJ + Mockito + JaCoCo) ==="

Assert-Run 'kode/bank-testing (mvn clean verify + JaCoCo >= 80%)' {
    $proj = Join-Path $PSScriptRoot 'bank-testing'
    Push-Location $proj
    try {
        $out = mvn -B clean verify 2>&1 | Out-String
        if ($LASTEXITCODE -ne 0) { throw "mvn verify gagal: $out" }
        $jacocoXml = Join-Path $proj 'target\site\jacoco\jacoco.xml'
        if (-not (Test-Path $jacocoXml)) { throw "Laporan JaCoCo XML tidak ditemukan." }
    }
    finally {
        Remove-Item -Recurse -Force (Join-Path $proj 'target') -ErrorAction SilentlyContinue
        Pop-Location
    }
}

foreach ($n in 1..4) {
    Assert-Run "solusi/latihan-$n (mvn clean verify)" {
        $solDir = Join-Path $root "solusi\latihan-$n"
        Push-Location $solDir
        try {
            $out = mvn -q -B clean verify 2>&1 | Out-String
            if ($LASTEXITCODE -ne 0) { throw "mvn verify latihan-$n gagal: $out" }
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
Write-Host "SEMUA LULUS (5/5 pemeriksaan Modul 15 Java)."
