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

$tmpOut = Join-Path ([System.IO.Path]::GetTempPath()) 'modul-07-java-uji'
if (Test-Path $tmpOut) { Remove-Item -Recurse -Force $tmpOut }
New-Item -ItemType Directory -Path $tmpOut | Out-Null

try {
    Write-Host '=== Menguji kode Modul 07 Java ==='

    $clsKode = Join-Path $tmpOut 'kode'
    New-Item -ItemType Directory -Path $clsKode | Out-Null
    & $javac -encoding UTF-8 -d $clsKode (Join-Path $root 'kode\src\com\example\belajar\oop\AturanPembukaan.java') (Join-Path $root 'kode\src\com\example\belajar\oop\RekeningBank.java')
    if ($LASTEXITCODE -ne 0) { throw 'Kompilasi RekeningBank gagal' }
    $outKode = & $java '-Dfile.encoding=UTF-8' '-Dstdout.encoding=UTF-8' -cp $clsKode com.example.belajar.oop.RekeningBank 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "RekeningBank gagal: $outKode" }
    Assert-Contains $outKode 'Rekening=1001-0001 saldo=Rp200.000,00 | tarikOver=false, tarikSah=true' 'RekeningBank mutasi'
    Assert-Contains $outKode 'Log mutasi size=3 | Mutasi luar ditolak=true' 'RekeningBank defensive copy'
    Assert-Contains $outKode 'Record sama=true | CompactConstructor tolak negatif=true' 'RekeningBank record'
    Assert-Contains $outKode 'alias tetap hidup -> saldo=Rp250.000,00 | Total dibuat=1' 'RekeningBank lifecycle'
    Write-Host 'LULUS  kode/RekeningBank'

    $outL1 = & $java (Join-Path $root 'solusi\latihan-1\ClassDanThisChaining.java') 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "latihan-1 gagal: $outL1" }
    Assert-Contains $outL1 'NAS-01 cabang=JKT-01 limit=10000000' 'latihan-1 chaining'
    Write-Host 'LULUS  solusi/latihan-1 (ClassDanThisChaining.java)'

    $clsL2 = Join-Path $tmpOut 'l2'
    New-Item -ItemType Directory -Path $clsL2 | Out-Null
    & $javac -encoding UTF-8 -d $clsL2 (Join-Path $root 'solusi\latihan-2\src\com\example\belajar\oop\latihan2\EnkapsulasiDompet.java')
    if ($LASTEXITCODE -ne 0) { throw 'Kompilasi latihan-2 gagal' }
    $outL2 = & $java -cp $clsL2 com.example.belajar.oop.latihan2.EnkapsulasiDompet 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "latihan-2 gagal: $outL2" }
    Assert-Contains $outL2 'Saldo=150000.00 | RiwayatDilindungi=true' 'latihan-2 encapsulation'
    Write-Host 'LULUS  solusi/latihan-2 (EnkapsulasiDompet)'

    $clsL3 = Join-Path $tmpOut 'l3'
    New-Item -ItemType Directory -Path $clsL3 | Out-Null
    & $javac -encoding UTF-8 -d $clsL3 (Join-Path $root 'solusi\latihan-3\src\com\example\belajar\oop\latihan3\RecordDanStaticFactory.java')
    if ($LASTEXITCODE -ne 0) { throw 'Kompilasi latihan-3 gagal' }
    $outL3 = & $java -cp $clsL3 com.example.belajar.oop.latihan3.RecordDanStaticFactory 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "latihan-3 gagal: $outL3" }
    Assert-Contains $outL3 'Sama=true | TotalDibuat=2 | TolakKosong=true' 'latihan-3 record static'
    Write-Host 'LULUS  solusi/latihan-3 (RecordDanStaticFactory)'

    $clsL4 = Join-Path $tmpOut 'l4'
    New-Item -ItemType Directory -Path $clsL4 | Out-Null
    & $javac -encoding UTF-8 -d $clsL4 (Join-Path $root 'solusi\latihan-4\src\com\example\belajar\oop\latihan4\BukaRekeningCli.java')
    if ($LASTEXITCODE -ne 0) { throw 'Kompilasi latihan-4 gagal' }
    $outL4 = & $java -cp $clsL4 com.example.belajar.oop.latihan4.BukaRekeningCli 'BRN-099' '100000' 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "latihan-4 gagal: $outL4" }
    Assert-Contains $outL4 'REKENING_TERBUKA nomor=BRN-099 saldo=100000' 'latihan-4 CLI valid'
    & $java -cp $clsL4 com.example.belajar.oop.latihan4.BukaRekeningCli 'BRN-099' '1000' 2>$null
    if ($LASTEXITCODE -ne 2) { throw "latihan-4 setoran < 50000 harus exit 2" }
    Write-Host 'LULUS  solusi/latihan-4 (BukaRekeningCli)'

    Write-Host 'SEMUA LULUS (5/5 pemeriksaan Modul 07 Java).'
}
finally {
    if (Test-Path $tmpOut) { Remove-Item -Recurse -Force $tmpOut }
}
