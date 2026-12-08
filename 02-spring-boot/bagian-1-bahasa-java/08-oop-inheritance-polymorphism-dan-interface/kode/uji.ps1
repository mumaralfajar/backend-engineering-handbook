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

$tmpOut = Join-Path ([System.IO.Path]::GetTempPath()) 'modul-08-java-uji'
if (Test-Path $tmpOut) { Remove-Item -Recurse -Force $tmpOut }
New-Item -ItemType Directory -Path $tmpOut | Out-Null

try {
    Write-Host '=== Menguji kode Modul 08 Java ==='

    $clsKode = Join-Path $tmpOut 'kode'
    New-Item -ItemType Directory -Path $clsKode | Out-Null
    & $javac -encoding UTF-8 -d $clsKode (Join-Path $root 'kode\src\com\example\belajar\oop2\ProdukPerbankan.java')
    if ($LASTEXITCODE -ne 0) { throw 'Kompilasi ProdukPerbankan.java gagal' }
    $outKode = & $java '-Dfile.encoding=UTF-8' '-Dstdout.encoding=UTF-8' -cp $clsKode com.example.belajar.oop2.ProdukPerbankan 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "ProdukPerbankan gagal: $outKode" }
    Assert-Contains $outKode 'Produk TAB-01 bunga/thn=300000.00' 'ProdukPerbankan TabunganPlus'
    Assert-Contains $outKode 'Produk GIR-02 bunga/thn=150000.00' 'ProdukPerbankan GiroBisnis'
    Assert-Contains $outKode 'Flexible constructor tolak <100rb sebelum super=true' 'ProdukPerbankan JEP 513'
    Assert-Contains $outKode 'DefaultMethod=BI-FAST: admin=2500.00 | TotalDebit=502500.00' 'ProdukPerbankan interface'
    Assert-Contains $outKode 'Sealed switch=RTGS sandi BRNIDJA' 'ProdukPerbankan sealed'
    Assert-Contains $outKode 'KodeKliring equals=true, hashSame=true, toString=JKT-101' 'ProdukPerbankan Object'
    Write-Host 'LULUS  kode/ProdukPerbankan'

    $outL1 = & $java (Join-Path $root 'solusi\latihan-1\ExtendsSuperOverride.java') 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "latihan-1 gagal: $outL1" }
    Assert-Contains $outL1 'Deposito bunga=450000.00' 'latihan-1 abstract + override'
    Write-Host 'LULUS  solusi/latihan-1 (ExtendsSuperOverride.java)'

    $clsL2 = Join-Path $tmpOut 'l2'
    New-Item -ItemType Directory -Path $clsL2 | Out-Null
    & $javac -encoding UTF-8 -d $clsL2 (Join-Path $root 'solusi\latihan-2\src\com\example\belajar\oop2\latihan2\InterfaceDefaultStatic.java')
    if ($LASTEXITCODE -ne 0) { throw 'Kompilasi latihan-2 gagal' }
    $outL2 = & $java -cp $clsL2 com.example.belajar.oop2.latihan2.InterfaceDefaultStatic 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "latihan-2 gagal: $outL2" }
    Assert-Contains $outL2 'Kanal=SKN biaya=2900.00' 'latihan-2 interface default/static'
    Write-Host 'LULUS  solusi/latihan-2 (InterfaceDefaultStatic)'

    $clsL3 = Join-Path $tmpOut 'l3'
    New-Item -ItemType Directory -Path $clsL3 | Out-Null
    & $javac -encoding UTF-8 -d $clsL3 (Join-Path $root 'solusi\latihan-3\src\com\example\belajar\oop2\latihan3\SealedDanKomposisi.java')
    if ($LASTEXITCODE -ne 0) { throw 'Kompilasi latihan-3 gagal' }
    $outL3 = & $java -cp $clsL3 com.example.belajar.oop2.latihan3.SealedDanKomposisi 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "latihan-3 gagal: $outL3" }
    Assert-Contains $outL3 'Rute=INTERNAL:BDG | RefEquals=true' 'latihan-3 sealed + composition'
    Write-Host 'LULUS  solusi/latihan-3 (SealedDanKomposisi)'

    $clsL4 = Join-Path $tmpOut 'l4'
    New-Item -ItemType Directory -Path $clsL4 | Out-Null
    & $javac -encoding UTF-8 -d $clsL4 (Join-Path $root 'solusi\latihan-4\src\com\example\belajar\oop2\latihan4\RoutingTransferCli.java')
    if ($LASTEXITCODE -ne 0) { throw 'Kompilasi latihan-4 gagal' }
    $outL4 = & $java -cp $clsL4 com.example.belajar.oop2.latihan4.RoutingTransferCli 'RTGS' '25000000' 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "latihan-4 gagal: $outL4" }
    Assert-Contains $outL4 'BIAYA_TRANSFER kanal=RTGS admin=25000.00' 'latihan-4 CLI valid'
    & $java -cp $clsL4 com.example.belajar.oop2.latihan4.RoutingTransferCli 'CRYPTO' '25000000' 2>$null
    if ($LASTEXITCODE -ne 2) { throw "latihan-4 kanal tidak dikenal harus exit 2" }
    Write-Host 'LULUS  solusi/latihan-4 (RoutingTransferCli)'

    Write-Host 'SEMUA LULUS (5/5 pemeriksaan Modul 08 Java).'
}
finally {
    if (Test-Path $tmpOut) { Remove-Item -Recurse -Force $tmpOut }
}
