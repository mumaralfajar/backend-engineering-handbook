# Test Runner · Modul 16 · Clean code, SOLID & design patterns (ASP.NET Core / C#)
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

Assert-Run 'kode/pola-desain (dotnet run)' {
    $proj = Join-Path $PSScriptRoot 'pola-desain\PolaDesain.csproj'
    $out = dotnet run --project $proj 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "dotnet run gagal: $out" }
    if (-not $out.Contains('Facade+Strategy+Builder | Total=9435000.00 | Resi=RESI-19')) { throw "Output facade salah: $out" }
    if (-not $out.Contains('Decorator=LOG_KIRIM:JTF-2026-01->RESI-19 | Observer=NOTIF:JTF-2026-01:9435000.00')) { throw "Output decorator/observer salah: $out" }
    if (-not $out.Contains('MiddlewareValid=LOG[/checkout]->HTTP_200')) { throw "Output middleware valid salah: $out" }
    if (-not $out.Contains('MiddlewareTolak=HTTP_401')) { throw "Output middleware tolak salah: $out" }
}

Assert-Run 'solusi/latihan-1 (RefactorStrategy.cs)' {
    $csFile = Join-Path $root 'solusi\latihan-1\RefactorStrategy.cs'
    $out = dotnet run $csFile -- GROSIR 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0 -or -not $out.Contains('STRATEGY_OK | GROSIR=1700000.00')) { throw "latihan-1 gagal: $out" }
}

Assert-Run 'solusi/latihan-2 (CreationalDemo)' {
    $out = dotnet run --project (Join-Path $root 'solusi\latihan-2\CreationalDemo.csproj') 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0 -or -not $out.Contains('CREATIONAL_OK | INV-10=500000 | SingletonSame=True')) { throw "latihan-2 gagal: $out" }
}

Assert-Run 'solusi/latihan-3 (StructuralDemo)' {
    $out = dotnet run --project (Join-Path $root 'solusi\latihan-3\StructuralDemo.csproj') 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0 -or -not $out.Contains('STRUCTURAL_OK | VALID->GW_LAMA:ORD-7:300000')) { throw "latihan-3 gagal: $out" }
}

Assert-Run 'solusi/latihan-4 (MiddlewarePipelineCli exit 0 & 2)' {
    $proj = Join-Path $root 'solusi\latihan-4\MiddlewarePipelineCli.csproj'
    $ok = dotnet run --project $proj -- TOK-99 ADMIN 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0 -or -not $ok.Contains('HTTP_200 | Akses diizinkan')) { throw "latihan-4 valid gagal: $ok" }

    $null = dotnet run --project $proj --no-build -- SALAH ADMIN 2>&1
    if ($LASTEXITCODE -ne 2) { throw "token salah harus exit 2, dapat $LASTEXITCODE" }
}

if ($gagal -gt 0) {
    Write-Error "Ada $gagal pemeriksaan gagal."
    exit 1
}
Write-Host "SEMUA LULUS (5/5 pemeriksaan Modul 16 C#)."
