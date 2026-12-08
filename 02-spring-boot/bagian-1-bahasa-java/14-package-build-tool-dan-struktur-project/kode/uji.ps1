# Test Runner · Modul 14 · Package, build tool & struktur project (Spring Boot / Java)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$gagal = 0

function Resolve-Jdk25Bin {
    $kandidat = @(
        "$env:USERPROFILE\.jdks\temurin-25.0.4.1\bin",
        "$env:JAVA_HOME\bin"
    )
    foreach ($dir in $kandidat) {
        if ($dir -and (Test-Path (Join-Path $dir 'javac.exe'))) {
            $ver = & (Join-Path $dir 'java.exe') -version 2>&1 | Out-String
            if ($ver -match '"25\.') { return $dir }
        }
    }
    throw "JDK 25 tidak ditemukan. Pastikan JAVA_HOME menunjuk ke JDK 25."
}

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

$jdkBin = Resolve-Jdk25Bin
$javaHome25 = Split-Path $jdkBin -Parent
$env:JAVA_HOME = $javaHome25
$env:PATH = "$jdkBin;$env:PATH"
$env:MAVEN_OPTS = '--enable-native-access=ALL-UNNAMED'

$javacExe = Join-Path $jdkBin 'javac.exe'
$javaExe = Join-Path $jdkBin 'java.exe'
$jarExe = Join-Path $jdkBin 'jar.exe'

Write-Host "=== Menguji kode Modul 14 Java (JDK 25 + Maven) ==="

Assert-Run 'kode/bank-maven-multi (mvn clean package + JAR classpath)' {
    $multiDir = Join-Path $PSScriptRoot 'bank-maven-multi'
    Push-Location $multiDir
    try {
        $mvnOut = mvn -q -B clean package 2>&1 | Out-String
        if ($LASTEXITCODE -ne 0) { throw "mvn clean package gagal: $mvnOut" }

        $appJar = Join-Path $multiDir 'bank-app\target\bank-app-1.0.0.jar'
        $domJar = Join-Path $multiDir 'bank-domain\target\bank-domain-1.0.0.jar'
        if (-not (Test-Path $appJar) -or -not (Test-Path $domJar)) { throw "File JAR target tidak ditemukan." }

        $cp = "$appJar;$domJar"
        $out = & $javaExe '-Dfile.encoding=UTF-8' -cp $cp com.example.belajar.bank.app.AplikasiKliring 2>&1 | Out-String
        if ($LASTEXITCODE -ne 0 -or -not $out.Contains('Ref=KLR-001 | BiayaAdmin=12500.00')) {
            throw "Output AplikasiKliring salah: $out"
        }

        $jarList = & $jarExe --list --file $appJar 2>&1 | Out-String
        if (-not $jarList.Contains('META-INF/MANIFEST.MF')) { throw "MANIFEST.MF hilang di JAR." }
    }
    finally {
        Remove-Item -Recurse -Force (Join-Path $multiDir 'bank-domain\target') -ErrorAction SilentlyContinue
        Remove-Item -Recurse -Force (Join-Path $multiDir 'bank-app\target') -ErrorAction SilentlyContinue
        Pop-Location
    }
}

Assert-Run 'kode/bank-jpms (module-info + javac --module-source-path)' {
    $jpmsDir = Join-Path $PSScriptRoot 'bank-jpms'
    $outMod = Join-Path $env:TEMP "bank-jpms-$(Get-Random)"
    New-Item -ItemType Directory -Path $outMod | Out-Null
    try {
        & $javacExe --release 25 -encoding UTF-8 --module-source-path $jpmsDir -d $outMod --module bank.cli
        if ($LASTEXITCODE -ne 0) { throw "javac JPMS gagal" }
        $out = & $javaExe '-Dfile.encoding=UTF-8' --module-path $outMod -m bank.cli/com.example.belajar.jpms.cli.MainJpms 2>&1 | Out-String
        if ($LASTEXITCODE -ne 0 -or -not $out.Contains('JPMS_OK | TarifResmi=10000.00')) { throw "Output JPMS salah: $out" }
    }
    finally {
        Remove-Item -Recurse -Force $outMod -ErrorAction SilentlyContinue
    }
}

Assert-Run 'solusi/latihan-1 (single Maven pom.xml + package)' {
    $l1 = Join-Path $root 'solusi\latihan-1'
    Push-Location $l1
    try {
        $mvnOut = mvn -q -B clean package 2>&1 | Out-String
        if ($LASTEXITCODE -ne 0) { throw "mvn latihan-1 gagal: $mvnOut" }
        $jar = Join-Path $l1 'target\latihan1-koordinat-1.2.0.jar'
        $out = & $javaExe '-Dfile.encoding=UTF-8' -cp $jar com.example.belajar.modul14.latihan1.InfoKoordinat 2>&1 | Out-String
        if ($LASTEXITCODE -ne 0 -or -not $out.Contains('MAVEN_JAR_OK | com.example.belajar:latihan1-koordinat:1.2.0')) {
            throw "Output latihan-1 salah: $out"
        }
    }
    finally {
        Remove-Item -Recurse -Force (Join-Path $l1 'target') -ErrorAction SilentlyContinue
        Pop-Location
    }
}

Assert-Run 'solusi/latihan-2 (multi-module Maven inti + layanan)' {
    $l2 = Join-Path $root 'solusi\latihan-2'
    Push-Location $l2
    try {
        $mvnOut = mvn -q -B clean package 2>&1 | Out-String
        if ($LASTEXITCODE -ne 0) { throw "mvn latihan-2 gagal: $mvnOut" }
        $cp = "$(Join-Path $l2 'layanan\target\layanan-1.0.0.jar');$(Join-Path $l2 'inti\target\inti-1.0.0.jar')"
        $out = & $javaExe '-Dfile.encoding=UTF-8' -cp $cp com.example.belajar.modul14.latihan2.layanan.LayananKursCli 2>&1 | Out-String
        if ($LASTEXITCODE -ne 0 -or -not $out.Contains('MULTI_MOD_OK | USD=16200.00')) {
            throw "Output latihan-2 salah: $out"
        }
    }
    finally {
        Remove-Item -Recurse -Force (Join-Path $l2 'inti\target') -ErrorAction SilentlyContinue
        Remove-Item -Recurse -Force (Join-Path $l2 'layanan\target') -ErrorAction SilentlyContinue
        Pop-Location
    }
}

Assert-Run 'solusi/latihan-3 (JPMS dompet.inti + dompet.cli)' {
    $l3 = Join-Path $root 'solusi\latihan-3'
    $outMod = Join-Path $env:TEMP "dompet-jpms-$(Get-Random)"
    New-Item -ItemType Directory -Path $outMod | Out-Null
    try {
        & $javacExe --release 25 -encoding UTF-8 --module-source-path $l3 -d $outMod --module dompet.cli
        if ($LASTEXITCODE -ne 0) { throw "javac latihan-3 JPMS gagal" }
        $out = & $javaExe '-Dfile.encoding=UTF-8' --module-path $outMod -m dompet.cli/com.example.belajar.dompet.cli.AppDompet 2>&1 | Out-String
        if ($LASTEXITCODE -ne 0 -or -not $out.Contains('DOMPET_JPMS_OK | Total=125000.00')) { throw "Output latihan-3 salah: $out" }
    }
    finally {
        Remove-Item -Recurse -Force $outMod -ErrorAction SilentlyContinue
    }
}

Assert-Run 'solusi/latihan-4 (CekPomDanStrukturCli valid & exit code 2)' {
    $l4Src = Join-Path $root 'solusi\latihan-4\src\com\example\belajar\modul14\latihan4\CekPomDanStrukturCli.java'
    $outDir = Join-Path $env:TEMP "latihan4-pom-$(Get-Random)"
    $emptyDir = Join-Path $env:TEMP "latihan4-kosong-$(Get-Random)"
    New-Item -ItemType Directory -Path $outDir,$emptyDir | Out-Null
    try {
        & $javacExe --release 25 -encoding UTF-8 -d $outDir $l4Src
        if ($LASTEXITCODE -ne 0) { throw "javac latihan-4 gagal" }

        $targetL1 = Join-Path $root 'solusi\latihan-1'
        $outOk = & $javaExe '-Dfile.encoding=UTF-8' -cp $outDir com.example.belajar.modul14.latihan4.CekPomDanStrukturCli $targetL1 2>&1 | Out-String
        if ($LASTEXITCODE -ne 0 -or -not $outOk.Contains('KOORDINAT=com.example.belajar:latihan1-koordinat:1.2.0 | STRUKTUR_OK')) {
            throw "Output valid latihan-4 salah: $outOk"
        }

        $null = & $javaExe '-Dfile.encoding=UTF-8' -cp $outDir com.example.belajar.modul14.latihan4.CekPomDanStrukturCli $emptyDir 2>&1
        if ($LASTEXITCODE -ne 2) { throw "Folder tanpa pom.xml harus exit 2, dapat $LASTEXITCODE" }
    }
    finally {
        Remove-Item -Recurse -Force $outDir,$emptyDir -ErrorAction SilentlyContinue
    }
}

if ($gagal -gt 0) {
    Write-Error "Ada $gagal pemeriksaan gagal."
    exit 1
}
Write-Host "SEMUA LULUS (6/6 pemeriksaan Modul 14 Java)."
