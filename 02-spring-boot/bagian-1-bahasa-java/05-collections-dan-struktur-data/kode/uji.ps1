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

$tmpOut = Join-Path ([System.IO.Path]::GetTempPath()) 'modul-05-java-uji'
if (Test-Path $tmpOut) { Remove-Item -Recurse -Force $tmpOut }
New-Item -ItemType Directory -Path $tmpOut | Out-Null

try {
    Write-Host '=== Menguji kode Modul 05 Java ==='

    $clsKode = Join-Path $tmpOut 'kode'
    New-Item -ItemType Directory -Path $clsKode | Out-Null
    & $javac -encoding UTF-8 -d $clsKode (Join-Path $root 'kode\src\com\example\belajar\collections\KoleksiBank.java')
    if ($LASTEXITCODE -ne 0) { throw 'Kompilasi KoleksiBank.java gagal' }
    $outKode = & $java -cp $clsKode com.example.belajar.collections.KoleksiBank 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "KoleksiBank gagal: $outKode" }
    Assert-Contains $outKode 'Array cabang=[JKT-01, BDG-02, SBY-03, SMG-04] | matriks=410' 'KoleksiBank array'
    Assert-Contains $outKode 'TreeSet terurut (3 unik): [1001-01, 1001-02, 1001-03]' 'KoleksiBank TreeSet'
    Assert-Contains $outKode 'TreeMap rentang B..S: [BDG-02, JKT-01]' 'KoleksiBank TreeMap subMap'
    Assert-Contains $outKode 'ArrayDeque FIFO=KLR-101 | LIFO=UBAH-LIMIT-2' 'KoleksiBank ArrayDeque'
    Assert-Contains $outKode 'SequencedSet first=CAB-A, reversed=[CAB-C, CAB-B, CAB-A] | SequencedMap firstKey=1000, lastKey=1002' 'KoleksiBank Sequenced'
    Assert-Contains $outKode 'List.of ditolakMutasi=true | unmodifiableList ikut berubah=2 vs List.copyOf tetap=1' 'KoleksiBank immutable'
    Assert-Contains $outKode 'Kontrak hashCode: tanpaHashCode=null | record=Rama Rekaan' 'KoleksiBank hashCode'
    Assert-Contains $outKode 'Linear O(n)=1024, Binary O(log n)=11, HashSet O(1)=1' 'KoleksiBank Big-O'
    Write-Host 'LULUS  kode/KoleksiBank'

    $outL1 = & $java (Join-Path $root 'solusi\latihan-1\AntreanDanSetRekening.java') 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "latihan-1 gagal: $outL1" }
    Assert-Contains $outL1 'FIFO=NAS-01 | LIFO=BATAL-2' 'latihan-1 ArrayDeque'
    Assert-Contains $outL1 'TreeSet urut=[1001-A, 1001-B, 1001-C]' 'latihan-1 TreeSet'
    Write-Host 'LULUS  solusi/latihan-1 (AntreanDanSetRekening.java)'

    $clsL2 = Join-Path $tmpOut 'l2'
    New-Item -ItemType Directory -Path $clsL2 | Out-Null
    & $javac -encoding UTF-8 -d $clsL2 (Join-Path $root 'solusi\latihan-2\src\com\example\belajar\collections\latihan2\UrutanSequencedMap.java')
    if ($LASTEXITCODE -ne 0) { throw 'Kompilasi latihan-2 gagal' }
    $outL2 = & $java -cp $clsL2 com.example.belajar.collections.latihan2.UrutanSequencedMap 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "latihan-2 gagal: $outL2" }
    Assert-Contains $outL2 'Pertama=VIP-00 | Terakhir=REG-02' 'latihan-2 SequencedMap'
    Assert-Contains $outL2 'Terbalik=[REG-02, REG-01, VIP-00]' 'latihan-2 reversed'
    Write-Host 'LULUS  solusi/latihan-2 (UrutanSequencedMap)'

    $clsL3 = Join-Path $tmpOut 'l3'
    New-Item -ItemType Directory -Path $clsL3 | Out-Null
    & $javac -encoding UTF-8 -d $clsL3 (Join-Path $root 'solusi\latihan-3\src\com\example\belajar\collections\latihan3\KontrakEqualsHashCode.java')
    if ($LASTEXITCODE -ne 0) { throw 'Kompilasi latihan-3 gagal' }
    $outL3 = & $java -cp $clsL3 com.example.belajar.collections.latihan3.KontrakEqualsHashCode 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "latihan-3 gagal: $outL3" }
    Assert-Contains $outL3 'Bug null=true | Record ditemukan=true | CopyOf tolak=true' 'latihan-3 equals hashCode'
    Write-Host 'LULUS  solusi/latihan-3 (KontrakEqualsHashCode)'

    $clsL4 = Join-Path $tmpOut 'l4'
    New-Item -ItemType Directory -Path $clsL4 | Out-Null
    & $javac -encoding UTF-8 -d $clsL4 (Join-Path $root 'solusi\latihan-4\src\com\example\belajar\collections\latihan4\BenchmarkLookupNasabah.java')
    if ($LASTEXITCODE -ne 0) { throw 'Kompilasi latihan-4 gagal' }
    $outL4 = & $java -cp $clsL4 com.example.belajar.collections.latihan4.BenchmarkLookupNasabah 512 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "latihan-4 gagal: $outL4" }
    Assert-Contains $outL4 'N=512 -> ArrayList=512, TreeMap=10, HashMap=1' 'latihan-4 Big-O'
    & $java -cp $clsL4 com.example.belajar.collections.latihan4.BenchmarkLookupNasabah 0 2>$null
    if ($LASTEXITCODE -ne 2) { throw "latihan-4 N=0 harus exit 2" }
    Write-Host 'LULUS  solusi/latihan-4 (BenchmarkLookupNasabah)'

    Write-Host 'SEMUA LULUS (5/5 pemeriksaan Modul 05 Java).'
}
finally {
    if (Test-Path $tmpOut) { Remove-Item -Recurse -Force $tmpOut }
}
