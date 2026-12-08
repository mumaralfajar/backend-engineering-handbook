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
$tempOut = Join-Path ([IO.Path]::GetTempPath()) 'modul-10-java-uji'

Write-Host '=== Menguji kode Modul 10 Java ==='

try {
    if (Test-Path $tempOut) { Remove-Item -Recurse -Force $tempOut }
    New-Item -ItemType Directory -Path $tempOut | Out-Null

    $kodeOutDir = Join-Path $tempOut 'kode'
    New-Item -ItemType Directory -Path $kodeOutDir | Out-Null
    & $javacExe -g -encoding UTF-8 -d $kodeOutDir (Join-Path $PSScriptRoot 'src\com\example\belajar\generik\GenerikDanNullBank.java')
    if ($LASTEXITCODE -ne 0) { exit 1 }
    $outKode = & $javaExe '-Dfile.encoding=UTF-8' -cp $kodeOutDir com.example.belajar.generik.GenerikDanNullBank | Out-String
    if ($LASTEXITCODE -ne 0 -or
        $outKode -notmatch 'GenericKotak=TAB-01 \(OK_DITEMUKAN\) \| Tertinggi=5500000\.00' -or
        $outKode -notmatch 'PECS TotalSaldo=6750000\.00 \(jumlahAkun=2\)' -or
        $outKode -notmatch 'TypeErasure SamaClass=true \| PabrikSupplier=2' -or
        $outKode -notmatch 'Optional: hasil=Rina Kusuma \| eagerDipanggil=1 \| lazyDipanggil=0' -or
        $outKode -notmatch 'JSpecifyStyle tagKosong=0 \| HelpfulNPE=HELPFUL_NPE_TERCATAT') {
        Write-Error "Output GenerikDanNullBank tidak sesuai:`n$outKode"
    }
    Write-Host 'LULUS  kode/GenerikDanNullBank'

    $out1 = & $javaExe (Join-Path $modulRoot 'solusi\latihan-1\PecsWildcardDemo.java') | Out-String
    if ($LASTEXITCODE -ne 0 -or $out1.Trim() -ne 'PECS_TOTAL=400000.00') {
        Write-Error "Latihan 1 gagal:`n$out1"
    }
    Write-Host 'LULUS  solusi/latihan-1 (PecsWildcardDemo.java)'

    $dir2 = Join-Path $tempOut 'latihan2'
    New-Item -ItemType Directory -Path $dir2 | Out-Null
    & $javacExe -d $dir2 (Join-Path $modulRoot 'solusi\latihan-2\src\com\example\belajar\generik\latihan2\TypeErasureDanToken.java')
    $out2 = & $javaExe -cp $dir2 com.example.belajar.generik.latihan2.TypeErasureDanToken | Out-String
    if ($LASTEXITCODE -ne 0 -or $out2.Trim() -ne 'ErasureSama=true | Label=ENTRI_BARU | Jumlah=3') {
        Write-Error "Latihan 2 gagal:`n$out2"
    }
    Write-Host 'LULUS  solusi/latihan-2 (TypeErasureDanToken)'

    $dir3 = Join-Path $tempOut 'latihan3'
    New-Item -ItemType Directory -Path $dir3 | Out-Null
    & $javacExe -d $dir3 (Join-Path $modulRoot 'solusi\latihan-3\src\com\example\belajar\generik\latihan3\OptionalLazyDanAntiPattern.java')
    $out3 = & $javaExe -cp $dir3 com.example.belajar.generik.latihan3.OptionalLazyDanAntiPattern | Out-String
    if ($LASTEXITCODE -ne 0 -or $out3.Trim() -ne 'A=NASABAH_PRIORITAS | B=NASABAH_PRIORITAS | Eager=1 | Lazy=0 | KosongSize=0') {
        Write-Error "Latihan 3 gagal:`n$out3"
    }
    Write-Host 'LULUS  solusi/latihan-3 (OptionalLazyDanAntiPattern)'

    $dir4 = Join-Path $tempOut 'latihan4'
    New-Item -ItemType Directory -Path $dir4 | Out-Null
    & $javacExe -d $dir4 (Join-Path $modulRoot 'solusi\latihan-4\src\com\example\belajar\generik\latihan4\CariNasabahCli.java')
    $out4Ok = & $javaExe -cp $dir4 com.example.belajar.generik.latihan4.CariNasabahCli NSB-100 | Out-String
    if ($LASTEXITCODE -ne 0 -or $out4Ok.Trim() -ne 'NASABAH_OK=Siti Rahma') {
        Write-Error "Latihan 4 sukses case gagal:`n$out4Ok"
    }
    $null = & $javaExe -cp $dir4 com.example.belajar.generik.latihan4.CariNasabahCli NSB-999 2>&1
    if ($LASTEXITCODE -ne 2) {
        Write-Error "Latihan 4 gagal case seharusnya exit code 2 (actual=$LASTEXITCODE)"
    }
    Write-Host 'LULUS  solusi/latihan-4 (CariNasabahCli)'

    Write-Host 'SEMUA LULUS (5/5 pemeriksaan Modul 10 Java).'
}
finally {
    if (Test-Path $tempOut) { Remove-Item -Recurse -Force $tempOut }
}
