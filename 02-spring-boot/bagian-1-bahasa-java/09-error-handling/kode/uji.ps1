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

$tmpOut = Join-Path ([System.IO.Path]::GetTempPath()) 'modul-09-java-uji'
if (Test-Path $tmpOut) { Remove-Item -Recurse -Force $tmpOut }
New-Item -ItemType Directory -Path $tmpOut | Out-Null

try {
    Write-Host '=== Menguji kode Modul 09 Java ==='

    $clsKode = Join-Path $tmpOut 'kode'
    New-Item -ItemType Directory -Path $clsKode | Out-Null
    & $javac -encoding UTF-8 -d $clsKode (Join-Path $root 'kode\src\com\example\belajar\error\PenangananErrorBank.java')
    if ($LASTEXITCODE -ne 0) { throw 'Kompilasi PenangananErrorBank.java gagal' }
    $outKode = & $java '-Dfile.encoding=UTF-8' '-Dstdout.encoding=UTF-8' -cp $clsKode com.example.belajar.error.PenangananErrorBank 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "PenangananErrorBank gagal: $outKode" }
    Assert-Contains $outKode 'TERTANGKAP_MULTI:NumberFormatException | TERTANGKAP_MULTI:ArithmeticException' 'kode multi-catch'
    Assert-Contains $outKode 'CauseChaining kode=KONEKSI_KLR_GAGAL | cause=FormatKliringCheckedException' 'kode cause chaining'
    Assert-Contains $outKode 'TryWithResources urut=[KIRIM:AUDIT-1:TRX-01, CLOSE:AUDIT-1]' 'kode AutoCloseable'
    Assert-Contains $outKode 'Primary=IllegalStateException | SuppressedCount=1 (IOException)' 'kode suppressed exception'
    Assert-Contains $outKode 'Result OK=Sisa=350000.00 | Gagal=Ditolak=SALDO_KURANG' 'kode Result pattern'
    Write-Host 'LULUS  kode/PenangananErrorBank'

    $outL1 = & $java (Join-Path $root 'solusi\latihan-1\MultiCatchDanCause.java') 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "latihan-1 gagal: $outL1" }
    Assert-Contains $outL1 'Multi=ArithmeticException | Cause=IllegalArgumentException' 'latihan-1 multi-catch'
    Write-Host 'LULUS  solusi/latihan-1 (MultiCatchDanCause.java)'

    $clsL2 = Join-Path $tmpOut 'l2'
    New-Item -ItemType Directory -Path $clsL2 | Out-Null
    & $javac -encoding UTF-8 -d $clsL2 (Join-Path $root 'solusi\latihan-2\src\com\example\belajar\error\latihan2\TryWithResourcesSuppressed.java')
    if ($LASTEXITCODE -ne 0) { throw 'Kompilasi latihan-2 gagal' }
    $outL2 = & $java -cp $clsL2 com.example.belajar.error.latihan2.TryWithResourcesSuppressed 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "latihan-2 gagal: $outL2" }
    Assert-Contains $outL2 'Closed=true | Suppressed=IOException' 'latihan-2 suppressed'
    Write-Host 'LULUS  solusi/latihan-2 (TryWithResourcesSuppressed)'

    $clsL3 = Join-Path $tmpOut 'l3'
    New-Item -ItemType Directory -Path $clsL3 | Out-Null
    & $javac -encoding UTF-8 -d $clsL3 (Join-Path $root 'solusi\latihan-3\src\com\example\belajar\error\latihan3\SealedResultTransfer.java')
    if ($LASTEXITCODE -ne 0) { throw 'Kompilasi latihan-3 gagal' }
    $outL3 = & $java -cp $clsL3 com.example.belajar.error.latihan3.SealedResultTransfer 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "latihan-3 gagal: $outL3" }
    Assert-Contains $outL3 'OK=400000.00 | Gagal=LIMIT_TERLAMPAUI' 'latihan-3 sealed result'
    Write-Host 'LULUS  solusi/latihan-3 (SealedResultTransfer)'

    $clsL4 = Join-Path $tmpOut 'l4'
    New-Item -ItemType Directory -Path $clsL4 | Out-Null
    & $javac -encoding UTF-8 -d $clsL4 (Join-Path $root 'solusi\latihan-4\src\com\example\belajar\error\latihan4\TransferResultCli.java')
    if ($LASTEXITCODE -ne 0) { throw 'Kompilasi latihan-4 gagal' }
    $outL4 = & $java -cp $clsL4 com.example.belajar.error.latihan4.TransferResultCli '500000' '100000' 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "latihan-4 gagal: $outL4" }
    Assert-Contains $outL4 'TRANSFER_OK sisa=400000.00' 'latihan-4 CLI valid'
    & $java -cp $clsL4 com.example.belajar.error.latihan4.TransferResultCli '50000' '999999' 2>$null
    if ($LASTEXITCODE -ne 2) { throw "latihan-4 saldo kurang harus exit 2" }
    Write-Host 'LULUS  solusi/latihan-4 (TransferResultCli)'

    Write-Host 'SEMUA LULUS (5/5 pemeriksaan Modul 09 Java).'
}
finally {
    if (Test-Path $tmpOut) { Remove-Item -Recurse -Force $tmpOut }
}
