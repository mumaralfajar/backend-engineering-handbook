# Version manager mini. Muat dengan dot-sourcing:  . .\pakai-versi.ps1
function Use-Versi {
    param(
        [Parameter(Mandatory)][string]$Akar,
        [Parameter(Mandatory)][string]$Versi
    )
    $target = Join-Path $Akar $Versi
    if (-not (Test-Path -LiteralPath $target -PathType Container)) {
        throw "Versi tidak ditemukan: $target"
    }
    # Buang entri versi lain dari $Akar supaya PATH tidak terus memanjang
    $awalan = (Join-Path $Akar '')
    $sisa = $env:PATH -split ';' |
        Where-Object { $_ -and -not $_.StartsWith($awalan, [StringComparison]::OrdinalIgnoreCase) }
    $env:PATH = (@($target) + $sisa) -join ';'
}
