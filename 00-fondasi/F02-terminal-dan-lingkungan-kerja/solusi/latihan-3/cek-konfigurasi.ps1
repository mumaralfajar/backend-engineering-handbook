# Membaca konfigurasi dari environment variable, lalu memvalidasinya.
$lingkungan = if ($env:APP_ENV) { $env:APP_ENV } else { 'Development' }
$teksPort = if ($env:APP_PORT) { $env:APP_PORT } else { '8080' }

$port = 0
if (-not [int]::TryParse($teksPort, [ref]$port) -or $port -lt 1 -or $port -gt 65535) {
    [Console]::Error.WriteLine("APP_PORT tidak valid: '$teksPort'")
    exit 1
}
"APP_ENV=$lingkungan APP_PORT=$port"
exit 0
