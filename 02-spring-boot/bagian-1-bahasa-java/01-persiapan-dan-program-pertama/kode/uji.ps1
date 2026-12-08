# Test Runner · Modul 01 · Persiapan & program pertama (Spring Boot / Java 25)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$gagal = 0

function Resolve-Jdk25Bin {
    $candidates = @()
    if ($env:JAVA_HOME) { $candidates += $env:JAVA_HOME }
    $userJavaHome = [Environment]::GetEnvironmentVariable('JAVA_HOME', 'User')
    if ($userJavaHome) { $candidates += $userJavaHome }
    $candidates += 'C:\Users\mumar\.jdks\temurin-25.0.4.1'

    foreach ($c in $candidates) {
        if ($c -and (Test-Path (Join-Path $c 'bin\javac.exe'))) {
            $ver = & (Join-Path $c 'bin\java.exe') --version | Select-Object -First 1
            if ($ver -match '\b25\.') {
                return (Join-Path $c 'bin')
            }
        }
    }
    throw 'JDK 25 tidak ditemukan. Set JAVA_HOME ke JDK 25 atau ikuti SETUP.md.'
}

$jdkBin = Resolve-Jdk25Bin
$java = Join-Path $jdkBin 'java.exe'
$javac = Join-Path $jdkBin 'javac.exe'
$javap = Join-Path $jdkBin 'javap.exe'
$jshell = Join-Path $jdkBin 'jshell.exe'

$tmpOut = Join-Path ([System.IO.Path]::GetTempPath()) ('uji-java01-' + [guid]::NewGuid().ToString('N').Substring(0, 8))
New-Item -ItemType Directory -Force $tmpOut | Out-Null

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

try {
    Assert-Run 'kode/compact/HaloNasabah.java (JEP 512 + IO.println)' {
        $out = & $java (Join-Path $PSScriptRoot 'compact\HaloNasabah.java')
        if ($LASTEXITCODE -ne 0) { throw "exit $LASTEXITCODE" }
        if (($out -join "`n") -notmatch 'Siti Rahmawati') { throw "output tidak sesuai: $out" }
    }

    Assert-Run 'kode/klasik (javac + java + javap -c)' {
        $outDir = Join-Path $tmpOut 'klasik'
        New-Item -ItemType Directory -Force $outDir | Out-Null
        $src = Join-Path $PSScriptRoot 'klasik\src\com\example\belajar\persiapan\RingkasanRekening.java'
        & $javac -d $outDir $src
        if ($LASTEXITCODE -ne 0) { throw 'javac gagal' }
        $out = & $java -cp $outDir com.example.belajar.persiapan.RingkasanRekening '1009-8888-01'
        if ($LASTEXITCODE -ne 0) { throw "java gagal: $LASTEXITCODE" }
        if (($out -join "`n") -notmatch '1009-8888-01') { throw 'argumen tidak tampil' }
        $bc = & $javap -c -cp $outDir com.example.belajar.persiapan.RingkasanRekening
        if ($LASTEXITCODE -ne 0) { throw 'javap gagal' }
        if (($bc -join "`n") -notmatch 'public static void main') { throw 'bytecode main tidak ditemukan' }
    }

    Assert-Run 'kode/multi-file/SimulasiSetoran.java (JEP 458)' {
        $mainFile = Join-Path $PSScriptRoot 'multi-file\src\SimulasiSetoran.java'
        $out = & $java $mainFile '250000'
        if ($LASTEXITCODE -ne 0) { throw "exit $LASTEXITCODE" }
        if (($out -join "`n") -notmatch 'Saldo akhir') { throw "output tidak sesuai" }
    }

    Assert-Run 'kode/jshell-demo.jsh' {
        $jsh = Join-Path $PSScriptRoot 'jshell-demo.jsh'
        $out = & $jshell --feedback concise $jsh
        if ($LASTEXITCODE -ne 0) { throw "jshell exit $LASTEXITCODE" }
        if (($out -join "`n") -notmatch '1000\.00') { throw "hasil bunga harian tidak sesuai: $out" }
    }

    Assert-Run 'solusi/latihan-1 (KartuNasabah.java compact)' {
        $out = & $java (Join-Path $root 'solusi\latihan-1\KartuNasabah.java')
        if ($LASTEXITCODE -ne 0) { throw "exit $LASTEXITCODE" }
        if (($out -join "`n") -notmatch '\[AKTIF\]') { throw 'status AKTIF tidak muncul' }
    }

    Assert-Run 'solusi/latihan-2 (KalkulatorBungaHarian)' {
        $outDir = Join-Path $tmpOut 'latihan2'
        New-Item -ItemType Directory -Force $outDir | Out-Null
        $src = Join-Path $root 'solusi\latihan-2\src\com\example\belajar\persiapan\KalkulatorBungaHarian.java'
        & $javac -d $outDir $src
        if ($LASTEXITCODE -ne 0) { throw 'javac gagal' }
        $null = & $java -cp $outDir com.example.belajar.persiapan.KalkulatorBungaHarian 2>&1
        if ($LASTEXITCODE -ne 1) { throw "seharusnya exit 1 tanpa argumen" }
        $out = & $java -cp $outDir com.example.belajar.persiapan.KalkulatorBungaHarian 10000000 3.65
        if ($LASTEXITCODE -ne 0) { throw 'exit gagal' }
        if (($out -join "`n") -notmatch '1000\.00') { throw "perhitungan salah: $out" }
    }

    Assert-Run 'solusi/latihan-3 (RekapMutasi multi-file)' {
        $outDir = Join-Path $tmpOut 'latihan3'
        New-Item -ItemType Directory -Force $outDir | Out-Null
        $srcDir = Join-Path $root 'solusi\latihan-3\src\com\example\belajar\persiapan'
        & $javac -d $outDir (Join-Path $srcDir 'Mutasi.java') (Join-Path $srcDir 'RekapMutasi.java')
        if ($LASTEXITCODE -ne 0) { throw 'javac gagal' }
        $out = & $java -cp $outDir com.example.belajar.persiapan.RekapMutasi
        if ($LASTEXITCODE -ne 0) { throw 'java gagal' }
        if (($out -join "`n") -notmatch 'Saldo akhir: Rp 2325000\.00') { throw "saldo akhir salah: $out" }
    }

    Assert-Run 'solusi/latihan-4 (ValidasiPembukaanRekening)' {
        $outDir = Join-Path $tmpOut 'latihan4'
        New-Item -ItemType Directory -Force $outDir | Out-Null
        $src = Join-Path $root 'solusi\latihan-4\src\com\example\belajar\persiapan\ValidasiPembukaanRekening.java'
        & $javac -d $outDir $src
        if ($LASTEXITCODE -ne 0) { throw 'javac gagal' }
        $null = & $java -cp $outDir com.example.belajar.persiapan.ValidasiPembukaanRekening '3171' '150000' 2>&1
        if ($LASTEXITCODE -ne 1) { throw "NIK invalid harus exit 1" }
        $null = & $java -cp $outDir com.example.belajar.persiapan.ValidasiPembukaanRekening '3171000000000001' '50000'
        if ($LASTEXITCODE -ne 2) { throw "setoran kurang harus exit 2" }
        $out = & $java -cp $outDir com.example.belajar.persiapan.ValidasiPembukaanRekening '3171000000000001' '250000'
        if ($LASTEXITCODE -ne 0) { throw "data valid harus exit 0" }
        if (($out -join "`n") -notmatch 'DISETUJUI:') { throw "output disetujui tidak muncul" }
    }
}
finally {
    if (Test-Path $tmpOut) { Remove-Item -Recurse -Force $tmpOut }
}

if ($gagal -gt 0) { exit 1 }
Write-Host 'SEMUA LULUS (8/8 pemeriksaan Modul 01 Java).'
