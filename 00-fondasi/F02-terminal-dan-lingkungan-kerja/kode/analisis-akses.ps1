# Menghitung request gagal (status 500 ke atas) per path.
$ErrorActionPreference = 'Stop'
$berkas = Join-Path $PSScriptRoot 'data/akses.csv'

Import-Csv $berkas |
    Where-Object { [int]$_.status -ge 500 } |
    Group-Object path |
    Sort-Object -Property @{ Expression = 'Count'; Descending = $true }, Name |
    ForEach-Object { '{0} {1}' -f $_.Count, $_.Name }
