$ErrorActionPreference = 'Stop'
$modulRoot = Split-Path -Parent $PSScriptRoot

function Resolve-Jdk25Bin {
    $candidates = @()
    if ($env:JAVA_HOME) { $candidates += $env:JAVA_HOME }
    $userJava = [Environment]::GetEnvironmentVariable('JAVA_HOME', 'User')
    if ($userJava) { $candidates += $userJava }
    $machineJava = [Environment]::GetEnvironmentVariable('JAVA_HOME', 'Machine')
    if ($machineJava) { $candidates += $machineJava }
    $temurin = Get-ChildItem "$env:USERPROFILE\.jdks" -Directory -Filter '*25*' -ErrorAction SilentlyContinue | Select-Object -ExpandProperty FullName
    if ($temurin) { $candidates += $temurin }

    foreach ($homeDir in ($candidates | Select-Object -Unique)) {
        $javac = Join-Path $homeDir 'bin\javac.exe'
        if (Test-Path $javac) {
            $ver = (& (Join-Path $homeDir 'bin\java.exe') -version 2>&1) -join "`n"
            if ($ver -match '"25(\.|")') {
                return (Join-Path $homeDir 'bin')
            }
        }
    }
    throw 'JDK 25 tidak ditemukan. Pastikan Temurin 25 terpasang.'
}

$binDir = Resolve-Jdk25Bin
$javacExe = Join-Path $binDir 'javac.exe'
$javaExe = Join-Path $binDir 'java.exe'
$tempOut = Join-Path ([IO.Path]::GetTempPath()) 'modul-11-java-uji'

Write-Host '=== Menguji kode Modul 11 Java ==='

try {
    if (Test-Path $tempOut) { Remove-Item -Recurse -Force $tempOut }
    New-Item -ItemType Directory -Path $tempOut | Out-Null

    $kodeOutDir = Join-Path $tempOut 'kode'
    New-Item -ItemType Directory -Path $kodeOutDir | Out-Null
    & $javacExe -g -encoding UTF-8 -d $kodeOutDir (Join-Path $PSScriptRoot 'src\com\example\belajar\fungsional\FungsionalStreamBank.java')
    if ($LASTEXITCODE -ne 0) { exit 1 }
    $outKode = & $javaExe '-Dfile.encoding=UTF-8' -cp $kodeOutDir com.example.belajar.fungsional.FungsionalStreamBank | Out-String
    if ($LASTEXITCODE -ne 0 -or
        $outKode -notmatch 'LambdaMethodRef: BIAYA_RTGS=25000\.00' -or
        $outKode -notmatch 'StreamReduce=1550000\.00 \| GroupingKliring=650000\.00' -or
        $outKode -notmatch 'LazyShortCircuit: sebelum=0 \| sesudah=1 \(first=TRX-1\) \| GatherersWindows=2 \| SaldoAkhir=1556500\.00' -or
        $outKode -notmatch 'RecordImmutable: tag=\[PRIORITAS\] \| kebalMutasiLuar=true') {
        Write-Error "Output FungsionalStreamBank tidak sesuai:`n$outKode"
    }
    Write-Host 'LULUS  kode/FungsionalStreamBank'

    $out1 = & $javaExe (Join-Path $modulRoot 'solusi\latihan-1\LambdaMethodRefDemo.java') | Out-String
    if ($LASTEXITCODE -ne 0 -or $out1.Trim() -ne 'TOTAL_TRANSFORMASI=355000.00') {
        Write-Error "Latihan 1 gagal:`n$out1"
    }
    Write-Host 'LULUS  solusi/latihan-1 (LambdaMethodRefDemo.java)'

    $dir2 = Join-Path $tempOut 'latihan2'
    New-Item -ItemType Directory -Path $dir2 | Out-Null
    & $javacExe -g -encoding UTF-8 -d $dir2 (Join-Path $modulRoot 'solusi\latihan-2\src\com\example\belajar\fungsional\latihan2\StreamCollectorsLaporan.java')
    $out2 = & $javaExe '-Dfile.encoding=UTF-8' -cp $dir2 com.example.belajar.fungsional.latihan2.StreamCollectorsLaporan | Out-String
    if ($LASTEXITCODE -ne 0 -or $out2.Trim() -ne 'BANDUNG=150000.00 | JAKARTA=500000.00') {
        Write-Error "Latihan 2 gagal:`n$out2"
    }
    Write-Host 'LULUS  solusi/latihan-2 (StreamCollectorsLaporan)'

    $dir3 = Join-Path $tempOut 'latihan3'
    New-Item -ItemType Directory -Path $dir3 | Out-Null
    & $javacExe -g -encoding UTF-8 -d $dir3 (Join-Path $modulRoot 'solusi\latihan-3\src\com\example\belajar\fungsional\latihan3\LazyDanGatherersDemo.java')
    $out3 = & $javaExe '-Dfile.encoding=UTF-8' -cp $dir3 com.example.belajar.fungsional.latihan3.LazyDanGatherersDemo | Out-String
    if ($LASTEXITCODE -ne 0 -or $out3.Trim() -ne 'Lazy=0->2 (temu=20) | Windows=3 | ScanLast=175') {
        Write-Error "Latihan 3 gagal:`n$out3"
    }
    Write-Host 'LULUS  solusi/latihan-3 (LazyDanGatherersDemo)'

    $dir4 = Join-Path $tempOut 'latihan4'
    New-Item -ItemType Directory -Path $dir4 | Out-Null
    & $javacExe -g -encoding UTF-8 -d $dir4 (Join-Path $modulRoot 'solusi\latihan-4\src\com\example\belajar\fungsional\latihan4\RekapMutasiCli.java')
    $out4Ok = & $javaExe '-Dfile.encoding=UTF-8' -cp $dir4 com.example.belajar.fungsional.latihan4.RekapMutasiCli KLIRING | Out-String
    if ($LASTEXITCODE -ne 0 -or $out4Ok.Trim() -ne 'REKAP_OK jumlah=2 total=750000.00') {
        Write-Error "Latihan 4 sukses case gagal:`n$out4Ok"
    }
    $null = & $javaExe '-Dfile.encoding=UTF-8' -cp $dir4 com.example.belajar.fungsional.latihan4.RekapMutasiCli TIDAK_ADA 2>&1
    if ($LASTEXITCODE -ne 2) {
        Write-Error "Latihan 4 gagal case seharusnya exit code 2 (actual=$LASTEXITCODE)"
    }
    Write-Host 'LULUS  solusi/latihan-4 (RekapMutasiCli)'

    Write-Host 'SEMUA LULUS (5/5 pemeriksaan Modul 11 Java).'
}
finally {
    if (Test-Path $tempOut) { Remove-Item -Recurse -Force $tempOut }
}
