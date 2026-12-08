# Latihan navigasi dan file. Semua perubahan terjadi di folder sementara.
$ErrorActionPreference = 'Stop'
$kerja = Join-Path $env:TEMP 'belajar-f02'
if (Test-Path $kerja) { Remove-Item $kerja -Recurse -Force }

New-Item -ItemType Directory -Path $kerja | Out-Null
Push-Location $kerja
try {
    New-Item -ItemType Directory -Path src, docs | Out-Null
    Set-Content -Path docs/catatan.txt -Value 'baris pertama'
    Add-Content -Path docs/catatan.txt -Value 'baris kedua'
    Copy-Item docs/catatan.txt src/salinan.txt
    Rename-Item src/salinan.txt arsip.txt
    Get-ChildItem -Recurse -File -Name | Sort-Object
    Get-Content src/arsip.txt
}
finally {
    # Kembali ke folder semula, walaupun ada error di atas
    Pop-Location
}
