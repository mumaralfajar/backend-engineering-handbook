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
    if ($Text -notlike "*$Expected*") {
        throw "Gagal pada $Label : output tidak memuat '$Expected'. Output:`n$Text"
    }
}

$jdkBin = Resolve-Jdk25Bin
$javac = Join-Path $jdkBin 'javac.exe'
$java = Join-Path $jdkBin 'java.exe'

$tmpOut = Join-Path ([System.IO.Path]::GetTempPath()) 'modul-02-java-uji'
if (Test-Path $tmpOut) { Remove-Item -Recurse -Force $tmpOut }
New-Item -ItemType Directory -Path $tmpOut | Out-Null

try {
    Write-Host '=== Menguji kode Modul 02 Java ==='

    $clsKode = Join-Path $tmpOut 'kode'
    New-Item -ItemType Directory -Path $clsKode | Out-Null
    & $javac -d $clsKode (Join-Path $root 'kode\src\com\example\belajar\tipe\TipeDanMemori.java') (Join-Path $root 'kode\src\com\example\belajar\tipe\SimulasiSetoranScanner.java')
    if ($LASTEXITCODE -ne 0) { throw 'Kompilasi kode/ gagal' }

    $outMem = & $java -cp $clsKode com.example.belajar.tipe.TipeDanMemori 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "TipeDanMemori gagal: $outMem" }
    Assert-Contains $outMem 'Integer 1000 == 1000   -> False' 'TipeDanMemori cache'
    Assert-Contains $outMem 'Integer 1000.equals    -> True' 'TipeDanMemori equals'
    Assert-Contains $outMem 'new BigDecimal("0.1")  = 0.1' 'TipeDanMemori BigDecimal'
    Assert-Contains $outMem 'Math.addExact mendeteksi overflow' 'TipeDanMemori overflow'
    Write-Host 'LULUS  kode/TipeDanMemori'

    $outScanArg = & $java -cp $clsKode com.example.belajar.tipe.SimulasiSetoranScanner "Budi Santoso" 10000000 30 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "SimulasiSetoranScanner args gagal: $outScanArg" }
    Assert-Contains $outScanArg 'Budi Santoso' 'SimulasiSetoranScanner nama'
    Assert-Contains $outScanArg '36.986,30' 'SimulasiSetoranScanner bunga kotor'

    $scanStdin = @("Siti Rahmawati", "5000000", "60") -join "`n"
    $outScanStdin = $scanStdin | & $java -cp $clsKode com.example.belajar.tipe.SimulasiSetoranScanner 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "SimulasiSetoranScanner stdin gagal: $outScanStdin" }
    Assert-Contains $outScanStdin 'Siti Rahmawati' 'SimulasiSetoranScanner stdin'

    & $java -cp $clsKode com.example.belajar.tipe.SimulasiSetoranScanner "Siti" abc 30 2>$null
    if ($LASTEXITCODE -ne 1) { throw "SimulasiSetoranScanner input salah harus exit 1" }
    Write-Host 'LULUS  kode/SimulasiSetoranScanner (args, stdin Scanner, validasi exit 1)'

    $outL1 = & $java (Join-Path $root 'solusi\latihan-1\ProfilRekening.java') 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "latihan-1 gagal: $outL1" }
    Assert-Contains $outL1 '24.993.500,00' 'latihan-1 saldo bersih'
    Write-Host 'LULUS  solusi/latihan-1 (ProfilRekening.java compact)'

    $clsL2 = Join-Path $tmpOut 'l2'
    New-Item -ItemType Directory -Path $clsL2 | Out-Null
    & $javac -d $clsL2 (Join-Path $root 'solusi\latihan-2\src\com\example\belajar\tipe\latihan2\KonversiSaldo.java')
    if ($LASTEXITCODE -ne 0) { throw 'Kompilasi latihan-2 gagal' }
    $outL2 = & $java -cp $clsL2 com.example.belajar.tipe.latihan2.KonversiSaldo 50000 10 15800.25 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "latihan-2 gagal: $outL2" }
    Assert-Contains $outL2 '7.900.125.000,00' 'latihan-2 nilai'
    & $java -cp $clsL2 com.example.belajar.tipe.latihan2.KonversiSaldo 2000000000 2 100 2>$null
    if ($LASTEXITCODE -ne 2) { throw "latihan-2 overflow harus exit 2" }
    Write-Host 'LULUS  solusi/latihan-2 (KonversiSaldo)'

    $clsL3 = Join-Path $tmpOut 'l3'
    New-Item -ItemType Directory -Path $clsL3 | Out-Null
    & $javac -d $clsL3 (Join-Path $root 'solusi\latihan-3\src\com\example\belajar\tipe\latihan3\JebakanAutoboxing.java')
    if ($LASTEXITCODE -ne 0) { throw 'Kompilasi latihan-3 gagal' }
    $outL3 = & $java -cp $clsL3 com.example.belajar.tipe.latihan3.JebakanAutoboxing 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "latihan-3 gagal: $outL3" }
    Assert-Contains $outL3 '500.equals(500)   : true' 'latihan-3 equals'
    Assert-Contains $outL3 '850000.00' 'latihan-3 reference mutation'
    Write-Host 'LULUS  solusi/latihan-3 (JebakanAutoboxing)'

    $clsL4 = Join-Path $tmpOut 'l4'
    New-Item -ItemType Directory -Path $clsL4 | Out-Null
    & $javac -d $clsL4 (Join-Path $root 'solusi\latihan-4\src\com\example\belajar\tipe\latihan4\KalkulatorTransferScanner.java')
    if ($LASTEXITCODE -ne 0) { throw 'Kompilasi latihan-4 gagal' }
    $outL4 = & $java -cp $clsL4 com.example.belajar.tipe.latihan4.KalkulatorTransferScanner "Rina Kusuma" "1002-0088-09" 1500000 false 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "latihan-4 gagal: $outL4" }
    Assert-Contains $outL4 '1.502.500,00' 'latihan-4 total debet'
    $scanL4 = @("Rina Kusuma", "1002-0088-09", "1000000", "true") -join "`n"
    $outL4Stdin = $scanL4 | & $java -cp $clsL4 com.example.belajar.tipe.latihan4.KalkulatorTransferScanner 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "latihan-4 stdin gagal: $outL4Stdin" }
    Assert-Contains $outL4Stdin '1.000.000,00' 'latihan-4 prioritas bebas admin'
    & $java -cp $clsL4 com.example.belajar.tipe.latihan4.KalkulatorTransferScanner "Rina" "1002-0088-09" 5000 false 2>$null
    if ($LASTEXITCODE -ne 2) { throw "latihan-4 nominal di bawah minimal harus exit 2" }
    Write-Host 'LULUS  solusi/latihan-4 (KalkulatorTransferScanner)'

    Write-Host 'SEMUA LULUS (6/6 pemeriksaan Modul 02 Java).'
}
finally {
    if (Test-Path $tmpOut) { Remove-Item -Recurse -Force $tmpOut }
}
