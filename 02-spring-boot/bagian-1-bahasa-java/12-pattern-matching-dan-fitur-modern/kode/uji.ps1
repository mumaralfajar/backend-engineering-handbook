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
$tempOut = Join-Path ([IO.Path]::GetTempPath()) 'modul-12-java-uji'

Write-Host '=== Menguji kode Modul 12 Java ==='

try {
    if (Test-Path $tempOut) { Remove-Item -Recurse -Force $tempOut }
    New-Item -ItemType Directory -Path $tempOut | Out-Null

    $kodeOutDir = Join-Path $tempOut 'kode'
    New-Item -ItemType Directory -Path $kodeOutDir | Out-Null
    & $javacExe -g -encoding UTF-8 -d $kodeOutDir (Join-Path $PSScriptRoot 'src\com\example\belajar\modern\PolaModernBank.java')
    if ($LASTEXITCODE -ne 0) { exit 1 }
    $outKode = & $javaExe '-Dfile.encoding=UTF-8' -cp $kodeOutDir com.example.belajar.modern.PolaModernBank | Out-String
    if ($LASTEXITCODE -ne 0 -or
        $outKode -notmatch 'DOPSwitch: LOKAL_RTGS:TX-01 \| VALAS_PRIORITAS:VX-09->SG \| TAGIHAN:PLN#BL-02' -or
        $outKode -notmatch 'InstanceofCatchUnderscore=ANGKA_TIDAK_VALID \| Sequenced=TX-01->BL-02 \| TextBlockLines=3') {
        Write-Error "Output PolaModernBank tidak sesuai:`n$outKode"
    }
    Write-Host 'LULUS  kode/PolaModernBank'

    $prevDir = Join-Path $tempOut 'preview'
    New-Item -ItemType Directory -Path $prevDir | Out-Null
    & $javacExe -g -encoding UTF-8 --enable-preview --release 25 -d $prevDir (Join-Path $PSScriptRoot 'src\com\example\belajar\modern\PrimitivePatternPreview.java')
    if ($LASTEXITCODE -ne 0) { exit 1 }
    $outPrev = & $javaExe --enable-preview '-Dfile.encoding=UTF-8' -cp $prevDir com.example.belajar.modern.PrimitivePatternPreview | Out-String
    if ($LASTEXITCODE -ne 0 -or $outPrev.Trim() -ne 'PrimitivePreview: status=GANGGUAN_SERVER:503 | losslessMuatInt=(true,false)') {
        Write-Error "Output PrimitivePatternPreview tidak sesuai:`n$outPrev"
    }
    Write-Host 'LULUS  kode/PrimitivePatternPreview (--enable-preview)'

    $out1 = & $javaExe (Join-Path $modulRoot 'solusi\latihan-1\RecordPatternDop.java') | Out-String
    if ($LASTEXITCODE -ne 0 -or $out1.Trim() -ne 'IDR:100000.00 | EUR:250.00') {
        Write-Error "Latihan 1 gagal:`n$out1"
    }
    Write-Host 'LULUS  solusi/latihan-1 (RecordPatternDop.java)'

    $dir2 = Join-Path $tempOut 'latihan2'
    New-Item -ItemType Directory -Path $dir2 | Out-Null
    & $javacExe -g -encoding UTF-8 -d $dir2 (Join-Path $modulRoot 'solusi\latihan-2\src\com\example\belajar\modern\latihan2\UnnamedDanSequenced.java')
    $out2 = & $javaExe '-Dfile.encoding=UTF-8' -cp $dir2 com.example.belajar.modern.latihan2.UnnamedDanSequenced | Out-String
    if ($LASTEXITCODE -ne 0 -or $out2.Trim() -ne 'Valid=2 | Akhir=TUTUP | Catch=SALAH_FORMAT') {
        Write-Error "Latihan 2 gagal:`n$out2"
    }
    Write-Host 'LULUS  solusi/latihan-2 (UnnamedDanSequenced)'

    $dir3 = Join-Path $tempOut 'latihan3'
    New-Item -ItemType Directory -Path $dir3 | Out-Null
    & $javacExe -g -encoding UTF-8 --enable-preview --release 25 -d $dir3 (Join-Path $modulRoot 'solusi\latihan-3\src\com\example\belajar\modern\latihan3\PrimitivePatternCek.java')
    $out3 = & $javaExe --enable-preview '-Dfile.encoding=UTF-8' -cp $dir3 com.example.belajar.modern.latihan3.PrimitivePatternCek | Out-String
    if ($LASTEXITCODE -ne 0 -or $out3.Trim() -ne 'Cek1=INT:42 | Cek2=BUKAN') {
        Write-Error "Latihan 3 gagal:`n$out3"
    }
    Write-Host 'LULUS  solusi/latihan-3 (PrimitivePatternCek --enable-preview)'

    $dir4 = Join-Path $tempOut 'latihan4'
    New-Item -ItemType Directory -Path $dir4 | Out-Null
    & $javacExe -g -encoding UTF-8 -d $dir4 (Join-Path $modulRoot 'solusi\latihan-4\src\com\example\belajar\modern\latihan4\RoutingBayarCli.java')
    $out4Ok = & $javaExe '-Dfile.encoding=UTF-8' -cp $dir4 com.example.belajar.modern.latihan4.RoutingBayarCli BIFAST 1000000.00 | Out-String
    if ($LASTEXITCODE -ne 0 -or $out4Ok.Trim() -ne 'ROUTING_OK=JALUR_BIFAST') {
        Write-Error "Latihan 4 sukses case gagal:`n$out4Ok"
    }
    $null = & $javaExe '-Dfile.encoding=UTF-8' -cp $dir4 com.example.belajar.modern.latihan4.RoutingBayarCli BIFAST 999999999.00 2>&1
    if ($LASTEXITCODE -ne 2) {
        Write-Error "Latihan 4 gagal case seharusnya exit code 2 (actual=$LASTEXITCODE)"
    }
    Write-Host 'LULUS  solusi/latihan-4 (RoutingBayarCli)'

    Write-Host 'SEMUA LULUS (6/6 pemeriksaan Modul 12 Java).'
}
finally {
    if (Test-Path $tempOut) { Remove-Item -Recurse -Force $tempOut }
}
