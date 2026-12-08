# Test Runner · Modul 01 · Persiapan & program pertama (ASP.NET Core / C#)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$gagal = 0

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

Assert-Run 'kode/file-based/cek-stok.cs' {
    $out = dotnet run "$PSScriptRoot\file-based\cek-stok.cs"
    if ($LASTEXITCODE -ne 0) { throw "exit $LASTEXITCODE" }
    if (($out -join "`n") -notmatch 'Total nilai persediaan: Rp 36[.,]450[.,]000') { throw "output tidak sesuai: $out" }
}

Assert-Run 'kode/gudang-top-level' {
    $proj = Join-Path $PSScriptRoot 'gudang-top-level\Belajar.Persiapan.csproj'
    dotnet build $proj --nologo -v quiet
    if ($LASTEXITCODE -ne 0) { throw "build gagal" }
    $out = dotnet run --project $proj --no-build -- "Gudang Surabaya"
    if ($LASTEXITCODE -ne 0) { throw "exit $LASTEXITCODE" }
    if (($out -join "`n") -notmatch 'Gudang Surabaya') { throw "arg tidak terbaca" }
}

Assert-Run 'kode/gudang-main-eksplisit (sukses & exit 1)' {
    $proj = Join-Path $PSScriptRoot 'gudang-main-eksplisit\Belajar.PersiapanEksplisit.csproj'
    dotnet build $proj --nologo -v quiet
    if ($LASTEXITCODE -ne 0) { throw "build gagal" }
    $null = dotnet run --project $proj --no-build 2>&1
    if ($LASTEXITCODE -ne 1) { throw "seharusnya exit 1 tanpa argumen, dapat $LASTEXITCODE" }
    $out = dotnet run --project $proj --no-build -- jpr-01
    if ($LASTEXITCODE -ne 0) { throw "seharusnya exit 0 dengan argumen" }
    if (($out -join "`n") -notmatch '\[JPR-01\]') { throw "output tidak memuat [JPR-01]" }
}

Assert-Run 'solusi/latihan-1 (KartuStok.cs)' {
    $out = dotnet run "$root\solusi\latihan-1\KartuStok.cs"
    if ($LASTEXITCODE -ne 0) { throw "exit $LASTEXITCODE" }
    if (($out -join "`n") -notmatch '\[KRITIS\]') { throw "status KRITIS tidak muncul" }
}

Assert-Run 'solusi/latihan-2 (CekRestock)' {
    $proj = Join-Path $root 'solusi\latihan-2\CekRestock.csproj'
    dotnet build $proj --nologo -v quiet
    if ($LASTEXITCODE -ne 0) { throw "build gagal" }
    $null = dotnet run --project $proj --no-build -- -5 2>&1
    if ($LASTEXITCODE -ne 1) { throw "argumen negatif harus exit 1" }
    $out = dotnet run --project $proj --no-build -- 5
    if ($LASTEXITCODE -ne 0) { throw "exit $LASTEXITCODE" }
    if (($out -join "`n") -notmatch 'Jumlah item kritis\s*:\s*2') { throw "jumlah item kritis tidak sesuai" }
}

Assert-Run 'solusi/latihan-3 (RingkasanGudang)' {
    $proj = Join-Path $root 'solusi\latihan-3\RingkasanGudang.csproj'
    dotnet build $proj --nologo -v quiet
    if ($LASTEXITCODE -ne 0) { throw "build gagal" }
    $null = dotnet run --project $proj --no-build -- TIDAK-ADA 2>&1
    if ($LASTEXITCODE -ne 1) { throw "kode tidak ada harus exit 1" }
    $out = dotnet run --project $proj --no-build -- jpr-01
    if ($LASTEXITCODE -ne 0) { throw "exit $LASTEXITCODE" }
    if (($out -join "`n") -notmatch 'JPR-01 \(Jepara\)') { throw "filter JPR-01 gagal" }
}

Assert-Run 'solusi/latihan-4 (ValidasiPo)' {
    $proj = Join-Path $root 'solusi\latihan-4\ValidasiPo.csproj'
    dotnet build $proj --nologo -v quiet
    if ($LASTEXITCODE -ne 0) { throw "build gagal" }
    $null = dotnet run --project $proj --no-build -- --ketat
    if ($LASTEXITCODE -ne 2) { throw "mode ketat saat ada restock harus exit 2, dapat $LASTEXITCODE" }
    $out = dotnet run --project $proj --no-build -- --gudang Surabaya --ketat
    if ($LASTEXITCODE -ne 0) { throw "Surabaya aman harus exit 0, dapat $LASTEXITCODE" }
    if (($out -join "`n") -notmatch '0 item perlu PO') { throw "ringkasan Surabaya salah" }
}

if ($gagal -gt 0) { exit 1 }
Write-Host 'SEMUA LULUS (7/7 pemeriksaan Modul 01 C#).'
