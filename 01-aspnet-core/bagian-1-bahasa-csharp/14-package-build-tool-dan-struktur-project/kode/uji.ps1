# Test Runner · Modul 14 · Package, build tool & struktur project (ASP.NET Core / C#)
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

$workspace = Join-Path $PSScriptRoot 'furnitama-workspace'

Assert-Run 'kode/furnitama-workspace (slnx + Debug run)' {
    $slnList = dotnet sln (Join-Path $workspace 'Furnitama.slnx') list 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0 -or -not $slnList.Contains('Furnitama.Domain.csproj')) {
        throw "dotnet sln list gagal: $slnList"
    }
    $out = dotnet run --project (Join-Path $workspace 'src\Furnitama.Cli\Furnitama.Cli.csproj') -c Debug 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "dotnet run Debug gagal: $out" }
    if (-not $out.Contains('MODE=DEBUG | Total=10400000')) { throw "Output CLI Debug salah: $out" }
    if (-not $out.Contains('JTF-01 | Meja Makan Jati (2 units) = Rp7.000.000')) { throw "Output Humanizer salah: $out" }
}

Assert-Run 'kode/furnitama-workspace (Release publish + UnitCheck)' {
    $unitOut = dotnet run --project (Join-Path $workspace 'tests\Furnitama.UnitCheck\Furnitama.UnitCheck.csproj') -c Release 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0 -or -not $unitOut.Contains('UNIT_CHECK_OK')) { throw "UnitCheck gagal: $unitOut" }

    $pubDir = Join-Path $env:TEMP "furnitama-pub-$(Get-Random)"
    try {
        $pubOut = dotnet publish (Join-Path $workspace 'src\Furnitama.Cli\Furnitama.Cli.csproj') -c Release -o $pubDir 2>&1 | Out-String
        if ($LASTEXITCODE -ne 0) { throw "dotnet publish gagal: $pubOut" }
        $exeOut = dotnet (Join-Path $pubDir 'Furnitama.Cli.dll') 2>&1 | Out-String
        if ($LASTEXITCODE -ne 0 -or -not $exeOut.Contains('MODE=RELEASE | Total=10400000')) {
            throw "Publish binary Release output salah: $exeOut"
        }
    }
    finally {
        Remove-Item -Recurse -Force $pubDir -ErrorAction SilentlyContinue
    }
}

Assert-Run 'solusi/latihan-1 (Gudang.slnx ProjectReference)' {
    $sln = Join-Path $root 'solusi\latihan-1\Gudang.slnx'
    $list = dotnet sln $sln list 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0 -or -not $list.Contains('Gudang.Domain.csproj')) { throw "slnx latihan-1 gagal: $list" }
    $out = dotnet run --project (Join-Path $root 'solusi\latihan-1\src\Gudang.App\Gudang.App.csproj') 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0 -or -not $out.Contains('SOLUSI_SLNX_OK | KAYU-JATI-01=1800000')) { throw "output salah: $out" }
}

Assert-Run 'solusi/latihan-2 (Central Package Management)' {
    $out = dotnet run --project (Join-Path $root 'solusi\latihan-2\KatalogCpm.csproj') 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0 -or -not $out.Contains('CPM_OK | Rak Buku Minimalis (5 units)')) { throw "output salah: $out" }
}

Assert-Run 'solusi/latihan-3 (Debug vs Release publish)' {
    $proj = Join-Path $root 'solusi\latihan-3\ReleasePublishDemo.csproj'
    $dbg = dotnet run --project $proj -c Debug 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0 -or -not $dbg.Contains('KONFIG=DEBUG')) { throw "Debug salah: $dbg" }

    $pubDir = Join-Path $env:TEMP "latihan3-pub-$(Get-Random)"
    try {
        $null = dotnet publish $proj -c Release -o $pubDir 2>&1
        if ($LASTEXITCODE -ne 0) { throw "publish latihan-3 gagal" }
        $rel = dotnet (Join-Path $pubDir 'ReleasePublishDemo.dll') 2>&1 | Out-String
        if ($LASTEXITCODE -ne 0 -or -not $rel.Contains('KONFIG=RELEASE')) { throw "Release salah: $rel" }
    }
    finally {
        Remove-Item -Recurse -Force $pubDir -ErrorAction SilentlyContinue
    }
}

Assert-Run 'solusi/latihan-4 (CekStrukturSolusiCli)' {
    $proj = Join-Path $root 'solusi\latihan-4\CekStrukturSolusiCli.csproj'
    $ok = dotnet run --project $proj -- $workspace 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0 -or -not $ok.Contains('STRUKTUR_VALID | root=furnitama-workspace')) {
        throw "latihan-4 valid path gagal: $ok"
    }

    $emptyDir = Join-Path $env:TEMP "latihan4-empty-$(Get-Random)"
    New-Item -ItemType Directory -Path $emptyDir | Out-Null
    try {
        $null = dotnet run --project $proj --no-build -- $emptyDir 2>&1
        if ($LASTEXITCODE -ne 2) { throw "folder kosong harus exit 2, dapat $LASTEXITCODE" }
    }
    finally {
        Remove-Item -Recurse -Force $emptyDir -ErrorAction SilentlyContinue
    }
}

if ($gagal -gt 0) {
    Write-Error "Ada $gagal pemeriksaan gagal."
    exit 1
}
Write-Host "SEMUA LULUS (6/6 pemeriksaan Modul 14 C#)."
