# Solusi · Latihan 1 · Menelusuri satu request

Jawaban untuk Latihan 1 di [materi modul](../../README.md). Butuh koneksi internet.

## Menjalankan

Dari folder ini:

```powershell
.\lacak.ps1
.\lacak.ps1 -NamaHost example.org
```

Jika PowerShell menolak menjalankan skrip, pakai `pwsh -NoProfile -ExecutionPolicy Bypass -File .\lacak.ps1`.

## Contoh jawaban

Nilai di bawah diambil saat menulis dan bisa berbeda di tempat Anda.

| Pertanyaan | Jawaban | Sumber |
|---|---|---|
| Alamat IPv4 | `172.66.147.243` dan `104.20.23.154` | `Resolve-DnsName` |
| Port 443 terbuka | `TcpTestSucceeded : True` | `Test-NetConnection` |
| Hasil ALPN | `http/1.1` | baris `* ALPN` dari `curl.exe -v` |
| Header 1 | `Content-Type: text/html; charset=utf-8`: body berupa HTML dengan encoding UTF-8 | `curl.exe -v` |
| Header 2 | `Age: 1`: response sudah 1 detik berada di cache | `curl.exe -v` |
| Header 3 | `alt-svc: h3=":443"; ma=86400`: HTTP/3 tersedia di port 443, informasi ini berlaku 86400 detik | `curl.exe -v` |

## Kenapa solusinya begini

Urutan pemeriksaan mengikuti urutan yang terjadi saat request dikirim: DNS, TCP, TLS, HTTP. Kalau satu tahap gagal, tahap setelahnya ikut gagal, jadi tidak ada gunanya membaca header sebelum memastikan nama bisa diterjemahkan.

ALPN bernilai `http/1.1` bukan berarti server hanya mendukung versi itu. curl bawaan Windows yang dipakai hanya menawarkan `http/1.1`. Hasil negosiasi bergantung pada **kedua** pihak.
