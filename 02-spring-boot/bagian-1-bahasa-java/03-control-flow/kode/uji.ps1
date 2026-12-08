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

$tmpOut = Join-Path ([System.IO.Path]::GetTempPath()) 'modul-03-java-uji'
if (Test-Path $tmpOut) { Remove-Item -Recurse -Force $tmpOut }
New-Item -ItemType Directory -Path $tmpOut | Out-Null

try {
    Write-Host '=== Menguji kode Modul 03 Java ==='

    $clsKode = Join-Path $tmpOut 'kode'
    New-Item -ItemType Directory -Path $clsKode | Out-Null
    & $javac -encoding UTF-8 -d $clsKode (Join-Path $root 'kode\src\com\example\belajar\controlflow\AlurTransaksi.java')
    if ($LASTEXITCODE -ne 0) { throw 'Kompilasi AlurTransaksi.java gagal' }
    $outKode = & $java -cp $clsKode com.example.belajar.controlflow.AlurTransaksi 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "AlurTransaksi gagal: $outKode" }
    Assert-Contains $outKode '[SKIP] TRX-102' 'AlurTransaksi continue'
    Assert-Contains $outKode '[STOP] TRX-104' 'AlurTransaksi break'
    Assert-Contains $outKode 'baris=1,kolom=1' 'AlurTransaksi labeled break'
    Assert-Contains $outKode '1.700.000,00' 'AlurTransaksi akumulasi'
    Write-Host 'LULUS  kode/AlurTransaksi'

    $outL1 = & $java (Join-Path $root 'solusi\latihan-1\KategoriNasabah.java') 75000000 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "latihan-1 gagal: $outL1" }
    Assert-Contains $outL1 'REGULER_PLUS' 'latihan-1 switch yield'
    & $java (Join-Path $root 'solusi\latihan-1\KategoriNasabah.java') -5 2>$null
    if ($LASTEXITCODE -ne 1) { throw "latihan-1 negatif harus exit 1" }
    Write-Host 'LULUS  solusi/latihan-1 (KategoriNasabah.java)'

    $clsL2 = Join-Path $tmpOut 'l2'
    New-Item -ItemType Directory -Path $clsL2 | Out-Null
    & $javac -encoding UTF-8 -d $clsL2 (Join-Path $root 'solusi\latihan-2\src\com\example\belajar\controlflow\latihan2\ProsesMutasiHarian.java')
    if ($LASTEXITCODE -ne 0) { throw 'Kompilasi latihan-2 gagal' }
    $outL2 = & $java -cp $clsL2 com.example.belajar.controlflow.latihan2.ProsesMutasiHarian 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "latihan-2 gagal: $outL2" }
    Assert-Contains $outL2 '[LEWATI] TRX-02' 'latihan-2 continue'
    Assert-Contains $outL2 'Mutasi terproses: 2' 'latihan-2 count'
    Write-Host 'LULUS  solusi/latihan-2 (ProsesMutasiHarian)'

    $clsL3 = Join-Path $tmpOut 'l3'
    New-Item -ItemType Directory -Path $clsL3 | Out-Null
    & $javac -encoding UTF-8 -d $clsL3 (Join-Path $root 'solusi\latihan-3\src\com\example\belajar\controlflow\latihan3\CariDuplikatBatch.java')
    if ($LASTEXITCODE -ne 0) { throw 'Kompilasi latihan-3 gagal' }
    $outL3 = & $java -cp $clsL3 com.example.belajar.controlflow.latihan3.CariDuplikatBatch TRX-DUP-09 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "latihan-3 gagal: $outL3" }
    Assert-Contains $outL3 'batch=1,indeks=1' 'latihan-3 first occurrence'
    Write-Host 'LULUS  solusi/latihan-3 (CariDuplikatBatch)'

    $clsL4 = Join-Path $tmpOut 'l4'
    New-Item -ItemType Directory -Path $clsL4 | Out-Null
    & $javac -encoding UTF-8 -d $clsL4 (Join-Path $root 'solusi\latihan-4\src\com\example\belajar\controlflow\latihan4\MesinValidasiTransfer.java')
    if ($LASTEXITCODE -ne 0) { throw 'Kompilasi latihan-4 gagal' }
    $outL4Ok = & $java -cp $clsL4 com.example.belajar.controlflow.latihan4.MesinValidasiTransfer BI_FAST 1500000 "111111,246810" 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "latihan-4 gagal: $outL4Ok" }
    Assert-Contains $outL4Ok 'VERIFIED:2' 'latihan-4 pin'
    Assert-Contains $outL4Ok '1.502.500,00' 'latihan-4 total'
    & $java -cp $clsL4 com.example.belajar.controlflow.latihan4.MesinValidasiTransfer RTGS 5000000 "246810" 2>$null
    if ($LASTEXITCODE -ne 2) { throw "latihan-4 RTGS kecil harus exit 2" }
    & $java -cp $clsL4 com.example.belajar.controlflow.latihan4.MesinValidasiTransfer BI_FAST 50000 "1,2,3" 2>$null
    if ($LASTEXITCODE -ne 2) { throw "latihan-4 PIN terblokir harus exit 2" }
    Write-Host 'LULUS  solusi/latihan-4 (MesinValidasiTransfer)'

    Write-Host 'SEMUA LULUS (5/5 pemeriksaan Modul 03 Java).'
}
finally {
    if (Test-Path $tmpOut) { Remove-Item -Recurse -Force $tmpOut }
}
