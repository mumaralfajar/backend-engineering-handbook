# File: solusi/latihan-1/jalankan.ps1
# Prasyarat: image f08-web:1.0 sudah di-build (lihat kode/README.md).
param(
    [string]$Image = 'f08-web:1.0',
    [string]$Name = 'f08-latihan-1',
    [int]$Port = 18081
)

$ErrorActionPreference = 'Stop'
$volume = "$Name-data"
$publish = "127.0.0.1:${Port}:8080"

function Invoke-Visit {
    Start-Sleep -Seconds 1
    curl.exe -s "http://localhost:$Port/"
}

Write-Host '== Tanpa volume =='
docker run -d --name $Name -p $publish $Image | Out-Null
Invoke-Visit
docker stop $Name | Out-Null
docker start $Name | Out-Null
Invoke-Visit    # container sama: hitungan berlanjut
docker stop $Name | Out-Null
docker rm $Name | Out-Null
docker run -d --name $Name -p $publish $Image | Out-Null
Invoke-Visit    # container baru: kembali ke 1
docker stop $Name | Out-Null
docker rm $Name | Out-Null

Write-Host '== Dengan named volume =='
docker volume create $volume | Out-Null
foreach ($round in 1, 2) {
    docker run -d --name $Name -p $publish --mount "type=volume,source=$volume,target=/data" $Image | Out-Null
    Invoke-Visit    # hitungan berlanjut walau container diganti
    docker stop $Name | Out-Null
    docker rm $Name | Out-Null
}

# Volume ini dibuat oleh script ini, jadi aman dihapus.
docker volume rm $volume | Out-Null
