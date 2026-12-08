# Menampilkan semua file di PATH yang cocok dengan sebuah nama perintah, sesuai urutan pencarian.
param(
    [Parameter(Mandatory)]
    [string]$Nama
)
$ekstensi = $env:PATHEXT -split ';' | Where-Object { $_ }
$ketemu = 0

foreach ($folder in $env:PATH -split ';' | Where-Object { $_ }) {
    foreach ($ext in $ekstensi) {
        $calon = Join-Path $folder ($Nama + $ext.ToLower())
        if (Test-Path -LiteralPath $calon -PathType Leaf) {
            $calon
            $ketemu++
        }
    }
}
if ($ketemu -eq 0) { exit 1 }
exit 0
