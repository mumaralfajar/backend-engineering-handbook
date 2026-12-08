$ErrorActionPreference = 'Continue'
$shell = (Get-Process -Id $PID).Path
$skrip = Join-Path $PSScriptRoot 'cek-konfigurasi.ps1'
$asliEnv = $env:APP_ENV
$asliPort = $env:APP_PORT
$gagal = 0

# Setiap kasus: nilai APP_ENV, nilai APP_PORT, exit code, dan keluaran yang diharapkan
$kasus = @(
    @($null, $null, 0, 'APP_ENV=Development APP_PORT=8080'),
    @('Production', '3000', 0, 'APP_ENV=Production APP_PORT=3000'),
    @($null, '1', 0, 'APP_ENV=Development APP_PORT=1'),
    @($null, '65535', 0, 'APP_ENV=Development APP_PORT=65535'),
    @($null, '0', 1, "APP_PORT tidak valid: '0'"),
    @($null, '65536', 1, "APP_PORT tidak valid: '65536'"),
    @($null, 'abc', 1, "APP_PORT tidak valid: 'abc'")
)
try {
    foreach ($k in $kasus) {
        $env:APP_ENV = $k[0]
        $env:APP_PORT = $k[1]
        $keluaran = (& $shell -NoProfile -File $skrip 2>&1 | ForEach-Object { "$_" }) -join "`n"
        if ($LASTEXITCODE -ne $k[2] -or $keluaran -cne $k[3]) {
            "GAGAL  APP_PORT='$($k[1])' exit $LASTEXITCODE, keluaran: $keluaran"
            $gagal++
        }
    }
}
finally {
    $env:APP_ENV = $asliEnv
    $env:APP_PORT = $asliPort
}
if ($gagal -gt 0) { exit 1 }
'LULUS  latihan-3'
exit 0
