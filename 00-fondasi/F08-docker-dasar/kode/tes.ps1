# File: kode/tes.ps1
# Test end-to-end: build, jalankan, periksa response dan volume, lalu bersihkan.
param(
    [string]$BaseImage = 'alpine:3.24.4',
    [string]$Project = 'f08-tes',
    [int]$Port = 18088
)

$ErrorActionPreference = 'Stop'
$compose = @('compose', '--project-directory', $PSScriptRoot, '-p', $Project)
$url = "http://localhost:$Port"
$previous = $env:BASE_IMAGE, $env:WEB_PORT, $env:SAPAAN
$env:BASE_IMAGE = $BaseImage
$env:WEB_PORT = "$Port"
$env:SAPAAN = 'Halo dari test'

function Assert-Match([string]$Actual, [string]$Pattern, [string]$Name) {
    if ($Actual -notmatch $Pattern) { throw "GAGAL: $Name (didapat: $Actual)" }
    Write-Host "LULUS: $Name"
}

function Start-Stack {
    docker @compose up -d --build --wait --quiet-pull
    if ($LASTEXITCODE -ne 0) { throw 'docker compose up gagal' }
}

try {
    Start-Stack
    Assert-Match (curl.exe -s "$url/health") 'sehat' '/health menjawab sehat'
    Assert-Match (curl.exe -s "$url/") 'Halo dari test \| kunjungan ke-1 ' 'kunjungan pertama'
    Assert-Match (curl.exe -s -o NUL -w '%{http_code}' "$url/tidak-ada") '^404$' 'path asing 404'

    docker @compose down
    Start-Stack
    Assert-Match (curl.exe -s "$url/") 'kunjungan ke-2 ' 'data bertahan di volume'
}
finally {
    docker @compose down -v --rmi local
    $env:BASE_IMAGE, $env:WEB_PORT, $env:SAPAAN = $previous
}
