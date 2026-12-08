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
$tempOut = Join-Path ([IO.Path]::GetTempPath()) 'modul-13-java-uji'

Write-Host '=== Menguji kode Modul 13 Java ==='

try {
    if (Test-Path $tempOut) { Remove-Item -Recurse -Force $tempOut }
    New-Item -ItemType Directory -Path $tempOut | Out-Null

    $kodeOutDir = Join-Path $tempOut 'kode'
    New-Item -ItemType Directory -Path $kodeOutDir | Out-Null
    & $javacExe -g -encoding UTF-8 -d $kodeOutDir (Join-Path $PSScriptRoot 'src\com\example\belajar\konkurensi\KonkurensiBank.java')
    if ($LASTEXITCODE -ne 0) { exit 1 }
    $outKode = & $javaExe '-Dfile.encoding=UTF-8' -cp $kodeOutDir com.example.belajar.konkurensi.KonkurensiBank | Out-String
    if ($LASTEXITCODE -ne 0 -or
        $outKode -notmatch 'VirtualThread=true \| CompletableCombine=3000000\.00' -or
        $outKode -notmatch 'ThreadSafety: atomic=30 \| lock=30 \| map=30 \| ScopedValue=CABANG-JKT-01#OK') {
        Write-Error "Output KonkurensiBank tidak sesuai:`n$outKode"
    }
    Write-Host 'LULUS  kode/KonkurensiBank'

    $prevDir = Join-Path $tempOut 'preview'
    New-Item -ItemType Directory -Path $prevDir | Out-Null
    & $javacExe -g -encoding UTF-8 --enable-preview --release 25 -d $prevDir (Join-Path $PSScriptRoot 'src\com\example\belajar\konkurensi\StructuredConcurrencyPreview.java')
    if ($LASTEXITCODE -ne 0) { exit 1 }
    $outPrev = & $javaExe --enable-preview '-Dfile.encoding=UTF-8' -cp $prevDir com.example.belajar.konkurensi.StructuredConcurrencyPreview | Out-String
    if ($LASTEXITCODE -ne 0 -or $outPrev.Trim() -ne 'StructuredPreview total=4000000.00') {
        Write-Error "Output StructuredConcurrencyPreview tidak sesuai:`n$outPrev"
    }
    Write-Host 'LULUS  kode/StructuredConcurrencyPreview (--enable-preview)'

    $out1 = & $javaExe (Join-Path $modulRoot 'solusi\latihan-1\CompletableFutureDanVirtual.java') | Out-String
    if ($LASTEXITCODE -ne 0 -or $out1.Trim() -ne 'CF_VIRTUAL_SUM=200000.00') {
        Write-Error "Latihan 1 gagal:`n$out1"
    }
    Write-Host 'LULUS  solusi/latihan-1 (CompletableFutureDanVirtual.java)'

    $dir2 = Join-Path $tempOut 'latihan2'
    New-Item -ItemType Directory -Path $dir2 | Out-Null
    & $javacExe -g -encoding UTF-8 -d $dir2 (Join-Path $modulRoot 'solusi\latihan-2\src\com\example\belajar\konkurensi\latihan2\LockAtomicDanScopedValue.java')
    if ($LASTEXITCODE -ne 0) { exit 1 }
    $out2 = & $javaExe '-Dfile.encoding=UTF-8' -cp $dir2 com.example.belajar.konkurensi.latihan2.LockAtomicDanScopedValue | Out-String
    if ($LASTEXITCODE -ne 0 -or $out2.Trim() -ne 'Atomic=40 | Lock=40 | Map=40 | Scoped=BANK-REKAAN') {
        Write-Error "Latihan 2 gagal:`n$out2"
    }
    Write-Host 'LULUS  solusi/latihan-2 (LockAtomicDanScopedValue)'

    $dir3 = Join-Path $tempOut 'latihan3'
    New-Item -ItemType Directory -Path $dir3 | Out-Null
    & $javacExe -g -encoding UTF-8 --enable-preview --release 25 -d $dir3 (Join-Path $modulRoot 'solusi\latihan-3\src\com\example\belajar\konkurensi\latihan3\StructuredTaskScopePreview.java')
    if ($LASTEXITCODE -ne 0) { exit 1 }
    $out3 = & $javaExe --enable-preview '-Dfile.encoding=UTF-8' -cp $dir3 com.example.belajar.konkurensi.latihan3.StructuredTaskScopePreview | Out-String
    if ($LASTEXITCODE -ne 0 -or $out3.Trim() -ne 'SCOPE_JOIN=SALDO_OK+LIMIT_OK') {
        Write-Error "Latihan 3 gagal:`n$out3"
    }
    Write-Host 'LULUS  solusi/latihan-3 (StructuredTaskScopePreview --enable-preview)'

    $dir4 = Join-Path $tempOut 'latihan4'
    New-Item -ItemType Directory -Path $dir4 | Out-Null
    & $javacExe -g -encoding UTF-8 -d $dir4 (Join-Path $modulRoot 'solusi\latihan-4\src\com\example\belajar\konkurensi\latihan4\BatchKliringCli.java')
    if ($LASTEXITCODE -ne 0) { exit 1 }
    $out4Ok = & $javaExe '-Dfile.encoding=UTF-8' -cp $dir4 com.example.belajar.konkurensi.latihan4.BatchKliringCli 12 | Out-String
    if ($LASTEXITCODE -ne 0 -or $out4Ok.Trim() -ne 'KLIRING_SELESAI=12') {
        Write-Error "Latihan 4 sukses case gagal:`n$out4Ok"
    }
    $null = & $javaExe '-Dfile.encoding=UTF-8' -cp $dir4 com.example.belajar.konkurensi.latihan4.BatchKliringCli 0 2>&1
    if ($LASTEXITCODE -ne 2) {
        Write-Error "Latihan 4 gagal case seharusnya exit code 2 (actual=$LASTEXITCODE)"
    }
    Write-Host 'LULUS  solusi/latihan-4 (BatchKliringCli)'

    Write-Host 'SEMUA LULUS (6/6 pemeriksaan Modul 13 Java).'
}
finally {
    if (Test-Path $tempOut) { Remove-Item -Recurse -Force $tempOut }
}
