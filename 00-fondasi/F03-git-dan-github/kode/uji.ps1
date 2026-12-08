<#
.SYNOPSIS
  Test otomatis: membuat semua skenario, memastikan latihan yang belum dikerjakan
  dinilai belum lulus, lalu menjalankan semua solusi.
#>
$testRoot = Join-Path ([System.IO.Path]::GetTempPath()) ('uji-f03-' + [guid]::NewGuid().ToString('N').Substring(0, 8))
$solusi = Join-Path (Split-Path $PSScriptRoot -Parent) 'solusi'
. (Join-Path $PSScriptRoot 'lib.ps1')

$failures = @()
try {
    foreach ($name in 'dasar', 'cabang', 'konflik', 'eol', 'remote', 'review') {
        & (Join-Path $PSScriptRoot 'buat-latihan.ps1') -Skenario $name -Root $testRoot
    }
    foreach ($n in 1..5) {
        & (Join-Path $PSScriptRoot 'periksa-latihan.ps1') -Latihan $n -Root $testRoot | Out-Null
        if ($LASTEXITCODE -eq 0) { $failures += "latihan $n lulus sebelum dikerjakan" }
    }
    foreach ($n in 1..6) {
        Write-Host "--- solusi latihan $n ---"
        & (Join-Path $solusi "latihan-$n/solusi.ps1") -Root $testRoot
        if ($LASTEXITCODE -ne 0) { $failures += "solusi latihan $n gagal" }
    }
}
finally {
    if (Test-Path $testRoot) { Remove-Item -Recurse -Force $testRoot }
}

if ($failures.Count -gt 0) {
    Write-Host "UJI GAGAL: $($failures -join '; ')"
    exit 1
}
Write-Host 'UJI LULUS: semua skenario dan solusi berjalan sesuai harapan.'
exit 0
