# BENAR: $PSScriptRoot berisi folder tempat skrip ini berada.
Get-Content (Join-Path $PSScriptRoot 'app.txt') -ErrorAction Stop
