$ErrorActionPreference = 'Stop'
$root = Resolve-Path (Join-Path $PSScriptRoot '..')

function Assert-Contains {
    param([string]$Text, [string]$Expected, [string]$Label)
    if (-not $Text.Contains($Expected)) {
        throw "Gagal pada $Label : output tidak memuat '$Expected'. Output:`n$Text"
    }
}

Write-Host '=== Menguji kode Modul 05 C# ==='

$outKode = dotnet run --project (Join-Path $root 'kode\kelola-koleksi\KelolaKoleksi.csproj') 2>&1 | Out-String
if ($LASTEXITCODE -ne 0) { throw "kelola-koleksi gagal: $outKode" }
Assert-Contains $outKode 'Total unit di rak 2x3 = 48' 'kode array 2D + spread'
Assert-Contains $outKode 'Unik Semarang (3): JATI-KRS-01, JATI-LMR-03, JATI-MJA-02' 'kode HashSet dedup'
Assert-Contains $outKode 'Irisan kedua gudang (2): JATI-KRS-01, JATI-MJA-02' 'kode HashSet intersect'
Assert-Contains $outKode 'Order 3x jati-mja-02 = Rp 7.350.000' 'kode FrozenDictionary'
Assert-Contains $outKode 'Queue diproses FIFO: ORD-101 -> ORD-102 | Stack undo LIFO: RAK-B2:-2' 'kode Queue + Stack'
Assert-Contains $outKode 'LinkedList jalur truk: TRUK-01 -> TRUK-02 -> TRUK-VIP -> TRUK-04' 'kode LinkedList'
Assert-Contains $outKode 'IEnumerable=6 langkah vs IReadOnlyList=3 langkah' 'kode multiple enumeration'
Assert-Contains $outKode 'Snapshot awal=2 item | Snapshot baru=3 item' 'kode ImmutableList'
Assert-Contains $outKode 'Linear O(n)=1024 langkah, Binary O(log n)=11 langkah, Hash O(1)=1 langkah' 'kode Big-O'
Write-Host 'LULUS  kode/kelola-koleksi'

$outL1 = dotnet run (Join-Path $root 'solusi\latihan-1\RakDanKatalogGudang.cs') 2>&1 | Out-String
if ($LASTEXITCODE -ne 0) { throw "latihan-1 gagal: $outL1" }
Assert-Contains $outL1 'Total unit rak = 36' 'latihan-1 rak 2D'
Assert-Contains $outL1 'SKU unik = 3' 'latihan-1 HashSet'
Assert-Contains $outL1 'Rp 4.500.000' 'latihan-1 Dictionary'
Write-Host 'LULUS  solusi/latihan-1 (RakDanKatalogGudang.cs)'

$outL2 = dotnet run --project (Join-Path $root 'solusi\latihan-2\AntreanDanUndoGudang.csproj') 2>&1 | Out-String
if ($LASTEXITCODE -ne 0) { throw "latihan-2 gagal: $outL2" }
Assert-Contains $outL2 'Antrean FIFO keluar: PO-01, PO-02' 'latihan-2 Queue'
Assert-Contains $outL2 'Undo LIFO: REVISI-B' 'latihan-2 Stack'
Assert-Contains $outL2 'Rute final: A -> VIP -> B -> C' 'latihan-2 LinkedList'
Write-Host 'LULUS  solusi/latihan-2 (AntreanDanUndoGudang)'

$outL3 = dotnet run --project (Join-Path $root 'solusi\latihan-3\KontrakKoleksiDanEnumerasi.csproj') 2>&1 | Out-String
if ($LASTEXITCODE -ne 0) { throw "latihan-3 gagal: $outL3" }
Assert-Contains $outL3 'Panggilan sumber IEnumerable=8 kali | IReadOnlyList=4 kali' 'latihan-3 enumeration'
Assert-Contains $outL3 'Mutasi via ICollection berhasil, total=3' 'latihan-3 ICollection'
Write-Host 'LULUS  solusi/latihan-3 (KontrakKoleksiDanEnumerasi)'

$outL4 = dotnet run --project (Join-Path $root 'solusi\latihan-4\KatalogBekuDanBigO.csproj') -- 512 2>&1 | Out-String
if ($LASTEXITCODE -ne 0) { throw "latihan-4 gagal: $outL4" }
Assert-Contains $outL4 'Tarif kursi: Rp 950.000 | Snapshot awal=2, baru=3' 'latihan-4 Frozen + Immutable'
Assert-Contains $outL4 'N=512 -> List O(n)=512 vs HashSet O(1)=1' 'latihan-4 Big-O'
$null = dotnet run --project (Join-Path $root 'solusi\latihan-4\KatalogBekuDanBigO.csproj') -- 0 2>&1
if ($LASTEXITCODE -ne 2) { throw "latihan-4 ukuran 0 harus exit 2" }
Write-Host 'LULUS  solusi/latihan-4 (KatalogBekuDanBigO)'

Write-Host 'SEMUA LULUS (5/5 pemeriksaan Modul 05 C#).'
