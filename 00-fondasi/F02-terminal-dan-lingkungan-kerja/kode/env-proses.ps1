# Environment variable diwariskan dari proses induk ke proses anak, tidak sebaliknya.
$shell = (Get-Process -Id $PID).Path   # pwsh.exe atau powershell.exe yang sedang dipakai

# Perintah untuk proses anak. Kutip tunggal agar $env: tidak diisi oleh proses induk.
$perintahAnak = '''anak  : '' + $env:APP_ENV; $env:APP_ENV = ''Production''; ''anak  : '' + $env:APP_ENV'

# Skrip berbagi process dengan terminal, jadi simpan nilai lama untuk dikembalikan
$nilaiAsli = $env:APP_ENV
$env:APP_ENV = 'Development'
try {
    "induk : $env:APP_ENV"
    & $shell -NoProfile -Command $perintahAnak
    "induk : $env:APP_ENV"
}
finally {
    $env:APP_ENV = $nilaiAsli   # $null berarti variabelnya dihapus lagi
}
