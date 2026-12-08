# File: solusi/latihan-1/lacak.ps1
# Menelusuri satu request lapis demi lapis: DNS, TCP, TLS, lalu HTTP.
param([string]$NamaHost = 'example.com')

"== 1. DNS: nama menjadi alamat IP"
Resolve-DnsName $NamaHost -Type A -DnsOnly | Format-Table Name, Type, TTL, IPAddress -AutoSize

"== 2. TCP: apakah port 443 menerima koneksi?"
Test-NetConnection $NamaHost -Port 443 | Format-List RemotePort, TcpTestSucceeded

"== 3 dan 4. TLS dan HTTP: baris ALPN dan header response"
curl.exe -sv -o NUL "https://$NamaHost/" 2>&1 |
  ForEach-Object { "$_" } |
  Select-String -Pattern '^\* ALPN', '^> (GET|Host)', '^< [A-Za-z]'
