# Test Runner · Modul 16 · Clean code, SOLID & design patterns (Spring Boot / Java)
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
$javacExe = Join-Path $jdkBin 'javac.exe'
$javaExe = Join-Path $jdkBin 'java.exe'

Write-Host "=== Menguji kode Modul 16 Java (Clean Code, SOLID & Design Patterns) ==="

Assert-Run 'kode/PolaDesainBank' {
    $outDir = Join-Path $env:TEMP "java-m16-$(Get-Random)"
    New-Item -ItemType Directory -Path $outDir | Out-Null
    try {
        $src = Join-Path $PSScriptRoot 'src\com\example\belajar\pola\PolaDesainBank.java'
        & $javacExe --release 25 -encoding UTF-8 -d $outDir $src
        if ($LASTEXITCODE -ne 0) { throw "javac gagal" }
        $out = & $javaExe '-Dfile.encoding=UTF-8' -cp $outDir com.example.belajar.pola.PolaDesainBank 2>&1 | Out-String
        if ($LASTEXITCODE -ne 0) { throw "java gagal: $out" }
        if (-not $out.Contains('Facade+Builder+Strategy | Core=CORE-1001_2002-100250000')) { throw "Facade output salah: $out" }
        if (-not $out.Contains('Decorator=AUDIT_TRANSFER:CORE-1001_2002-100250000')) { throw "Decorator output salah: $out" }
        if (-not $out.Contains('TemplateMethod=OPEN_TX->INSERT_LEDGER->COMMIT_TX')) { throw "Template output salah: $out" }
        if (-not $out.Contains('AopProxy=1:7500000.00')) { throw "AOP Proxy output salah: $out" }
        if (-not $out.Contains('Chain=200_OK')) { throw "Chain output salah: $out" }
    }
    finally {
        Remove-Item -Recurse -Force $outDir -ErrorAction SilentlyContinue
    }
}

Assert-Run 'solusi/latihan-1 (RefactorOcpStrategy.java)' {
    $f = Join-Path $root 'solusi\latihan-1\RefactorOcpStrategy.java'
    $out = & $javaExe '-Dfile.encoding=UTF-8' $f SKN 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0 -or -not $out.Contains('JAVA_STRATEGY_OK | SKN=102900.00')) { throw "latihan-1 gagal: $out" }
}

Assert-Run 'solusi/latihan-2 (BuilderDecoratorBank)' {
    $outDir = Join-Path $env:TEMP "java-m16-l2-$(Get-Random)"
    New-Item -ItemType Directory -Path $outDir | Out-Null
    try {
        $f = Join-Path $root 'solusi\latihan-2\src\com\example\belajar\pola\latihan2\BuilderDecoratorBank.java'
        & $javacExe --release 25 -encoding UTF-8 -d $outDir $f
        if ($LASTEXITCODE -ne 0) { throw "javac l2 gagal" }
        $out = & $javaExe '-Dfile.encoding=UTF-8' -cp $outDir com.example.belajar.pola.latihan2.BuilderDecoratorBank 2>&1 | Out-String
        if ($LASTEXITCODE -ne 0 -or -not $out.Contains('JAVA_BD_OK | LOG->PAID:TX-55:250000.00')) { throw "latihan-2 gagal: $out" }
    }
    finally {
        Remove-Item -Recurse -Force $outDir -ErrorAction SilentlyContinue
    }
}

Assert-Run 'solusi/latihan-3 (SpringStylePatterns)' {
    $outDir = Join-Path $env:TEMP "java-m16-l3-$(Get-Random)"
    New-Item -ItemType Directory -Path $outDir | Out-Null
    try {
        $f = Join-Path $root 'solusi\latihan-3\src\com\example\belajar\pola\latihan3\SpringStylePatterns.java'
        & $javacExe --release 25 -encoding UTF-8 -d $outDir $f
        if ($LASTEXITCODE -ne 0) { throw "javac l3 gagal" }
        $out = & $javaExe '-Dfile.encoding=UTF-8' -cp $outDir com.example.belajar.pola.latihan3.SpringStylePatterns 2>&1 | Out-String
        if ($LASTEXITCODE -ne 0 -or -not $out.Contains('JAVA_SPRING_STYLE_OK | CONN_OPEN->SELECT_NASABAH->CONN_CLOSE | PROXIED[Sari-01]')) {
            throw "latihan-3 gagal: $out"
        }
    }
    finally {
        Remove-Item -Recurse -Force $outDir -ErrorAction SilentlyContinue
    }
}

Assert-Run 'solusi/latihan-4 (FilterTransferCli valid & exit 2)' {
    $outDir = Join-Path $env:TEMP "java-m16-l4-$(Get-Random)"
    New-Item -ItemType Directory -Path $outDir | Out-Null
    try {
        $f = Join-Path $root 'solusi\latihan-4\src\com\example\belajar\pola\latihan4\FilterTransferCli.java'
        & $javacExe --release 25 -encoding UTF-8 -d $outDir $f
        if ($LASTEXITCODE -ne 0) { throw "javac l4 gagal" }
        $ok = & $javaExe '-Dfile.encoding=UTF-8' -cp $outDir com.example.belajar.pola.latihan4.FilterTransferCli BANK-OK 50000.00 2>&1 | Out-String
        if ($LASTEXITCODE -ne 0 -or -not $ok.Contains('TRANSFER_LOLOS | nominal=50000.00')) { throw "latihan-4 valid gagal: $ok" }

        $null = & $javaExe '-Dfile.encoding=UTF-8' -cp $outDir com.example.belajar.pola.latihan4.FilterTransferCli SALAH 50000.00 2>&1
        if ($LASTEXITCODE -ne 2) { throw "token invalid harus exit 2, dapat $LASTEXITCODE" }
    }
    finally {
        Remove-Item -Recurse -Force $outDir -ErrorAction SilentlyContinue
    }
}

if ($gagal -gt 0) {
    Write-Error "Ada $gagal pemeriksaan gagal."
    exit 1
}
Write-Host "SEMUA LULUS (5/5 pemeriksaan Modul 16 Java)."
