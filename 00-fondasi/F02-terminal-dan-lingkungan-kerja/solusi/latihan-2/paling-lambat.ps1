# Tiga path dengan rata-rata durasi tertinggi.
param(
    [string]$Berkas = (Join-Path $PSScriptRoot '../../kode/data/akses.csv')
)
$ErrorActionPreference = 'Stop'

Import-Csv $Berkas |
    Group-Object path |
    ForEach-Object {
        [pscustomobject]@{
            Path     = $_.Name
            RataRata = [int]($_.Group | Measure-Object durasi_ms -Average).Average
        }
    } |
    Sort-Object RataRata -Descending |
    Select-Object -First 3 |
    ForEach-Object { '{0} {1}' -f $_.RataRata, $_.Path }
