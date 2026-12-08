# Kode · Modul F04 · Cara kerja internet & web

Project contoh untuk [materi modul ini](../README.md). Semua server hanya mendengarkan di `127.0.0.1`.

## Prasyarat

| Kebutuhan | Versi | Cek dengan |
|---|---|---|
| Node.js | 26.x | `node --version` |
| PowerShell | 7.3 atau lebih baru | `$PSVersionTable.PSVersion` |
| curl | bawaan Windows 11 | `curl.exe --version` |
| openssl | bawaan Git for Windows (atau `openssl` di PATH) | `& "$env:ProgramFiles\Git\usr\bin\openssl.exe" version` |

Bila `openssl` ada di lokasi lain, isi environment variable `OPENSSL` dengan path lengkapnya. Tidak perlu `npm install` karena tidak ada dependency.

## Menjalankan

Setiap server berjalan di terminalnya sendiri dan dihentikan dengan `Ctrl+C`.

| Perintah | Hasil | Port |
|---|---|---|
| `node server-http.mjs` | Server HTTP/1.1 | 3000 |
| `node buat-sertifikat.mjs` | Membuat `.sertifikat/` (jalankan sebelum HTTPS; berlaku 30 hari) | tidak ada |
| `node server-https.mjs` | Server HTTPS dengan HTTP/2 dan HTTP/1.1 | 8443 |
| `node bandingkan-versi.mjs` | Membandingkan HTTP/1.1 dan HTTP/2 (server HTTPS harus berjalan) | tidak ada |
| `node tcp-udp.mjs` | Demo TCP vs UDP | acak |
| `node proxy.mjs` | Dua backend dan satu load balancer | 8080, 4001, 4002 |

Port server HTTP bisa diganti: `$env:PORT = 3100; node server-http.mjs`.

`request.http` bisa dijalankan dengan extension REST Client di VS Code.

## Menguji

```powershell
npm test
```

Hasil yang diharapkan (diringkas):

```text
ℹ tests 8
ℹ suites 0
ℹ pass 8
ℹ fail 0
```

## Struktur

```text
kode/
├── server-http.mjs       # route, header, cookie, cache
├── buat-sertifikat.mjs   # CA lokal dan sertifikat localhost
├── server-https.mjs      # HTTP/2 di atas TLS
├── bandingkan-versi.mjs  # multiplexing
├── tcp-udp.mjs           # TCP vs UDP
├── proxy.mjs             # reverse proxy + round-robin
├── request.http          # kumpulan request
└── test/                 # test dengan node:test
```

## Versi dependency

Tidak ada package pihak ketiga. Hanya modul bawaan Node.js 26.
