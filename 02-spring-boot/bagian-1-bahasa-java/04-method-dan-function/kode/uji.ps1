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

$tmpOut = Join-Path ([System.IO.Path]::GetTempPath()) 'modul-04-java-uji'
if (Test-Path $tmpOut) { Remove-Item -Recurse -Force $tmpOut }
New-Item -ItemType Directory -Path $tmpOut | Out-Null

try {
    Write-Host '=== Menguji kode Modul 04 Java ==='

    $clsKode = Join-Path $tmpOut 'kode'
    New-Item -ItemType Directory -Path $clsKode | Out-Null
    & $javac -encoding UTF-8 -d $clsKode (Join-Path $root 'kode\src\com\example\belajar\method\LayananMethodBank.java')
    if ($LASTEXITCODE -ne 0) { throw 'Kompilasi LayananMethodBank.java gagal' }
    $outKode = & $java -cp $clsKode com.example.belajar.method.LayananMethodBank 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "LayananMethodBank gagal: $outKode" }
    Assert-Contains $outKode 'Sesudah ujiPassByValue -> 1001-0001-01 saldo=5250000.00' 'LayananMethodBank pass-by-value'
    Assert-Contains $outKode 'basis 365: Rp 36.986,30 | basis 360: Rp 37.500,00' 'LayananMethodBank overload'
    Assert-Contains $outKode '4.500.000,00' 'LayananMethodBank varargs'
    Assert-Contains $outKode 'Shadowing this.saldo + param -> Rp 5.350.000,00' 'LayananMethodBank shadowing'
    Assert-Contains $outKode '10.150.751,25' 'LayananMethodBank rekursi majemuk'
    Write-Host 'LULUS  kode/LayananMethodBank'

    $outL1 = & $java (Join-Path $root 'solusi\latihan-1\OverloadBunga.java') 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "latihan-1 gagal: $outL1" }
    Assert-Contains $outL1 '5.000.000,00' 'latihan-1 varargs'
    Assert-Contains $outL1 '240.000,00' 'latihan-1 12 bln'
    Assert-Contains $outL1 '120.000,00' 'latihan-1 6 bln'
    Write-Host 'LULUS  solusi/latihan-1 (OverloadBunga.java)'

    $clsL2 = Join-Path $tmpOut 'l2'
    New-Item -ItemType Directory -Path $clsL2 | Out-Null
    & $javac -encoding UTF-8 -d $clsL2 (Join-Path $root 'solusi\latihan-2\src\com\example\belajar\method\latihan2\BuktiPassByValue.java')
    if ($LASTEXITCODE -ne 0) { throw 'Kompilasi latihan-2 gagal' }
    $outL2 = & $java -cp $clsL2 com.example.belajar.method.latihan2.BuktiPassByValue 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "latihan-2 gagal: $outL2" }
    Assert-Contains $outL2 'Primitif sesudah dipanggil -> 50' 'latihan-2 primitif'
    Assert-Contains $outL2 'label=DOMPET_ASLI, saldo=600000.00' 'latihan-2 referensi'
    Write-Host 'LULUS  solusi/latihan-2 (BuktiPassByValue)'

    $clsL3 = Join-Path $tmpOut 'l3'
    New-Item -ItemType Directory -Path $clsL3 | Out-Null
    & $javac -encoding UTF-8 -d $clsL3 (Join-Path $root 'solusi\latihan-3\src\com\example\belajar\method\latihan3\RekeningStaticVsInstance.java')
    if ($LASTEXITCODE -ne 0) { throw 'Kompilasi latihan-3 gagal' }
    $outL3 = & $java -cp $clsL3 com.example.belajar.method.latihan3.RekeningStaticVsInstance 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "latihan-3 gagal: $outL3" }
    Assert-Contains $outL3 '597.500,00' 'latihan-3 rekA'
    Assert-Contains $outL3 '200.000,00' 'latihan-3 rekB tetap'
    Write-Host 'LULUS  solusi/latihan-3 (RekeningStaticVsInstance)'

    $clsL4 = Join-Path $tmpOut 'l4'
    New-Item -ItemType Directory -Path $clsL4 | Out-Null
    & $javac -encoding UTF-8 -d $clsL4 (Join-Path $root 'solusi\latihan-4\src\com\example\belajar\method\latihan4\HierarkiCabangRekursif.java')
    if ($LASTEXITCODE -ne 0) { throw 'Kompilasi latihan-4 gagal' }
    $outL4 = & $java -cp $clsL4 com.example.belajar.method.latihan4.HierarkiCabangRekursif 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "latihan-4 gagal: $outL4" }
    Assert-Contains $outL4 '235.000.000,00' 'latihan-4 total wilayah'
    & $java -cp $clsL4 com.example.belajar.method.latihan4.HierarkiCabangRekursif 1 2>$null
    if ($LASTEXITCODE -ne 2) { throw "latihan-4 maxDepth terlampaui harus exit 2" }
    Write-Host 'LULUS  solusi/latihan-4 (HierarkiCabangRekursif)'

    Write-Host 'SEMUA LULUS (5/5 pemeriksaan Modul 04 Java).'
}
finally {
    if (Test-Path $tmpOut) { Remove-Item -Recurse -Force $tmpOut }
}
