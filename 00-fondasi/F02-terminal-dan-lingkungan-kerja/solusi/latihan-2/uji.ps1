$ErrorActionPreference = 'Stop'
$aktual = (& "$PSScriptRoot/paling-lambat.ps1") -join '; '
if ($aktual -cne '1900 /api/laporan; 304 /api/booking; 50 /api/pelanggan') {
    "GAGAL  $aktual"; exit 1
}
'LULUS  latihan-2'
