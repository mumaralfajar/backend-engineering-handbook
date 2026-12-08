$ErrorActionPreference = 'Stop'
$root = Resolve-Path (Join-Path $PSScriptRoot '..')

function Resolve-Jdk25Bin {
    $candidates = @()
    if ($env:JAVA_HOME) { $candidates += $env:JAVA_HOME }
    $userJavaHome = [Environment]::GetEnvironmentVariable('JAVA_HOME', 'User')
    if ($userJavaHome) { $candidates += $userJavaHome }
    $candidates += (Join-Path $env:USERPROFILE '.jdks\temurin-25.0.4.1')

    foreach ($homeDir in ($candidates | Select-Object -Unique)) {
        if (-not $homeDir) { continue }
        $javaExe = Join-Path $homeDir 'bin\java.exe'
        if (Test-Path $javaExe) {
            $verLine = (& $javaExe -version 2>&1 | Select-Object -First 1)
            if ($verLine -match '"25\.') {
                return (Join-Path $homeDir 'bin')
            }
        }
    }
    throw 'JDK 25 tidak ditemukan. Pasang Temurin 25 dan arahkan JAVA_HOME ke JDK 25.'
}

function Assert-Contains {
    param([string]$Text, [string]$Expected, [string]$Label)
    if (-not $Text.Contains($Expected)) {
        throw "Gagal pada $Label : output tidak memuat '$Expected'. Output:`n$Text"
    }
}

$jdkBin = Resolve-Jdk25Bin
$javac = Join-Path $jdkBin 'javac.exe'
$java = Join-Path $jdkBin 'java.exe'

$tmpOut = Join-Path ([System.IO.Path]::GetTempPath()) 'modul-06-java-uji'
if (Test-Path $tmpOut) { Remove-Item -Recurse -Force $tmpOut }
New-Item -ItemType Directory -Path $tmpOut | Out-Null

try {
    Write-Host '=== Menguji kode Modul 06 Java ==='

    $clsKode = Join-Path $tmpOut 'kode'
    New-Item -ItemType Directory -Path $clsKode | Out-Null
    & $javac -encoding UTF-8 -d $clsKode (Join-Path $root 'kode\src\com\example\belajar\uangwaktu\FakturDanWaktuBank.java')
    if ($LASTEXITCODE -ne 0) { throw 'Kompilasi FakturDanWaktuBank.java gagal' }
    $outKode = & $java '-Dfile.encoding=UTF-8' '-Dstdout.encoding=UTF-8' -cp $clsKode com.example.belajar.uangwaktu.FakturDanWaktuBank 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "FakturDanWaktuBank gagal: $outKode" }
    Assert-Contains $outKode "String refSamaSetelahConcat=false | StringBuilder='TRX-202608-01 | KLIRING-RTGS'" 'FakturDanWaktuBank StringBuilder'
    Assert-Contains $outKode 'Format id-ID=Rp 2.450.500,00 | Invariant=2450500.00' 'FakturDanWaktuBank Locale'
    Assert-Contains $outKode 'BigDecimal(0.1) eksak=false, String eksak=true | 12.5 HALF_EVEN=12, HALF_UP=13 | PPN=137501 | 1jt/3=333333.33' 'FakturDanWaktuBank BigDecimal'
    Assert-Contains $outKode 'Scale compare: equals(100.0,100.00)=false vs compareTo==0 -> true' 'FakturDanWaktuBank compareTo'
    Assert-Contains $outKode 'Clock.fixed 14:55 lewatCutoff=false | 15:15 lewatCutoff=true' 'FakturDanWaktuBank Clock'
    Assert-Contains $outKode 'Regex rekening sah -> cabang=1001, urut=045821' 'FakturDanWaktuBank Regex'
    Write-Host 'LULUS  kode/FakturDanWaktuBank'

    $outL1 = & $java (Join-Path $root 'solusi\latihan-1\FormatSlipLocale.java') 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "latihan-1 gagal: $outL1" }
    Assert-Contains $outL1 'refSama=false | SLIP-001 -> Rp5.750.250,00' 'latihan-1 slip'
    Write-Host 'LULUS  solusi/latihan-1 (FormatSlipLocale.java)'

    $clsL2 = Join-Path $tmpOut 'l2'
    New-Item -ItemType Directory -Path $clsL2 | Out-Null
    & $javac -encoding UTF-8 -d $clsL2 (Join-Path $root 'solusi\latihan-2\src\com\example\belajar\uangwaktu\latihan2\HitungBungaBigDecimal.java')
    if ($LASTEXITCODE -ne 0) { throw 'Kompilasi latihan-2 gagal' }
    $outL2 = & $java -cp $clsL2 com.example.belajar.uangwaktu.latihan2.HitungBungaBigDecimal 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "latihan-2 gagal: $outL2" }
    Assert-Contains $outL2 'HALF_EVEN=2 | HALF_UP=3 | Cicilan=333333.34 | compareToSama=true' 'latihan-2 BigDecimal'
    Write-Host 'LULUS  solusi/latihan-2 (HitungBungaBigDecimal)'

    $clsL3 = Join-Path $tmpOut 'l3'
    New-Item -ItemType Directory -Path $clsL3 | Out-Null
    & $javac -encoding UTF-8 -d $clsL3 (Join-Path $root 'solusi\latihan-3\src\com\example\belajar\uangwaktu\latihan3\ZonaWaktuDanClockBank.java')
    if ($LASTEXITCODE -ne 0) { throw 'Kompilasi latihan-3 gagal' }
    $outL3 = & $java -cp $clsL3 com.example.belajar.uangwaktu.latihan3.ZonaWaktuDanClockBank 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "latihan-3 gagal: $outL3" }
    Assert-Contains $outL3 'WIB=2026-08-17 15:05 | WIT=2026-08-17 17:05 | LewatCutoff=true' 'latihan-3 Clock'
    Write-Host 'LULUS  solusi/latihan-3 (ZonaWaktuDanClockBank)'

    $clsL4 = Join-Path $tmpOut 'l4'
    New-Item -ItemType Directory -Path $clsL4 | Out-Null
    & $javac -encoding UTF-8 -d $clsL4 (Join-Path $root 'solusi\latihan-4\src\com\example\belajar\uangwaktu\latihan4\ValidasiReferensiTransferCli.java')
    if ($LASTEXITCODE -ne 0) { throw 'Kompilasi latihan-4 gagal' }
    $outL4 = & $java -cp $clsL4 com.example.belajar.uangwaktu.latihan4.ValidasiReferensiTransferCli 'TRF-202608-990123' 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "latihan-4 gagal: $outL4" }
    Assert-Contains $outL4 'SAH periode=202608 kode=990123' 'latihan-4 CLI valid'
    & $java -cp $clsL4 com.example.belajar.uangwaktu.latihan4.ValidasiReferensiTransferCli 'INVALID' 2>$null
    if ($LASTEXITCODE -ne 2) { throw "latihan-4 invalid harus exit 2" }
    Write-Host 'LULUS  solusi/latihan-4 (ValidasiReferensiTransferCli)'

    Write-Host 'SEMUA LULUS (5/5 pemeriksaan Modul 06 Java).'
}
finally {
    if (Test-Path $tmpOut) { Remove-Item -Recurse -Force $tmpOut }
}
