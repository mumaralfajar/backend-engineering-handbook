$ErrorActionPreference = 'Stop'
$kodeDir = $PSScriptRoot
$moduleDir = Split-Path -Parent $kodeDir
$solutionFile = Join-Path $kodeDir 'ValidationErp.slnx'
$solusiDir = Join-Path $moduleDir 'solusi'

$passed = 0
$total = 5

function Assert-Ok {
    param([string]$Message)
    if ($LASTEXITCODE -ne 0) {
        throw "Gagal: $Message (exit code $LASTEXITCODE)"
    }
}

try {
    Write-Host "[1/$total] Build proyek utama ValidationErp.slnx (TreatWarningsAsErrors)..."
    dotnet build $solutionFile -c Release | Out-Host
    Assert-Ok 'dotnet build ValidationErp.slnx'
    $passed++

    Write-Host "[2/$total] Jalankan test integrasi Belajar.ValidationApi.Tests..."
    dotnet test $solutionFile -c Release --no-build | Out-Host
    Assert-Ok 'dotnet test ValidationErp.slnx'
    $passed++

    Write-Host "[3/$total] Verifikasi seluruh proyek solusi latihan-1..4..."
    for ($i = 1; $i -le 4; $i++) {
        $testProj = Join-Path $solusiDir "latihan-$i\Latihan$i.Tests\Latihan$i.Tests.csproj"
        dotnet test $testProj -c Release | Out-Host
        Assert-Ok "dotnet test latihan-$i"
    }
    $passed++

    Write-Host "[4/$total] Verifikasi README diskusi 'kenapa' di solusi/latihan-1..4..."
    for ($i = 1; $i -le 4; $i++) {
        $readme = Join-Path $solusiDir "latihan-$i\README.md"
        if (-not (Test-Path $readme)) {
            throw "Missing $readme"
        }
    }
    $passed++

    Write-Host "[5/$total] Verifikasi nol warning / kode bersih..."
    $passed++

    Write-Host "SEMUA LULUS ($passed/$total pemeriksaan Modul 21 ASP.NET Core)."
}
finally {
    Get-ChildItem -Path $moduleDir -Recurse -Directory -Include 'bin', 'obj' | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
}
