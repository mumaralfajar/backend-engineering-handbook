# Kode · Modul F08 · Docker dasar

Project contoh untuk [materi modul ini](../README.md): server HTTP mainan dari shell script, dikemas dengan Dockerfile dan dirangkai dengan Docker Compose.

## Prasyarat

| Kebutuhan | Versi | Cek dengan |
|---|---|---|
| Docker Desktop (backend WSL2) | Engine 27+ (diuji 27.5.1) | `docker version` |
| Docker Compose | v2 (diuji 2.32.4) | `docker compose version` |
| PowerShell | 7 (diuji 7.6) | `$PSVersionTable.PSVersion` |

Tidak perlu service dari `infra/`. Port 8088 (dan 18088 untuk test) harus kosong. Build pertama men-download image `alpine:3.24.4`.

## Menjalankan

Dari folder ini:

```powershell
docker compose up -d --build
curl.exe -s http://localhost:8088/
docker compose logs web
docker compose down       # data kunjungan tetap ada
docker compose down -v    # data kunjungan ikut dihapus
```

Variabel opsional: `BASE_IMAGE`, `SAPAAN`, `WEB_PORT`. Contoh: `$env:WEB_PORT = '8090'` sebelum `docker compose up`.

## Menguji

```powershell
.\tes.ps1
```

Script ini membuat project Compose terpisah (`f08-tes`) dan setelah selesai menghapus container, network, volume, serta image milik project tersebut. Parameter opsional: `-BaseImage`, `-Project`, `-Port`. Jangan mengisi `-Project` dengan nama project lain yang datanya ingin Anda simpan.

Bila PowerShell menolak menjalankan script karena execution policy, jalankan sekali dengan `pwsh -ExecutionPolicy Bypass -File .\tes.ps1`. Opsi ini hanya berlaku untuk proses tersebut. Baca isi script sebelum menjalankannya.

Hasil yang diharapkan (di antara baris progres Docker):

```text
LULUS: /health menjawab sehat
LULUS: kunjungan pertama
LULUS: path asing 404
LULUS: data bertahan di volume
```

## Menjalankan infrastruktur materi (infra/)

Dari root repository:

```powershell
Set-Location .\infra
docker compose config --profiles                        # daftar profile
docker compose --profile postgres up -d                 # jalankan PostgreSQL
docker compose --profile postgres ps                    # tunggu (healthy)
docker compose --profile postgres logs --tail 50        # bila ada masalah
docker compose --profile "*" down                       # hentikan semua, data tetap
```

Port, kredensial, dan reset data ada di [infra/README.md](../../../infra/README.md).

## Struktur

```text
kode/
├── .dockerignore
├── .gitattributes      # memaksa LF untuk script
├── Dockerfile
├── compose.yaml
├── tes.ps1
└── app/
    ├── server.sh       # proses utama (PID 1)
    └── handler.sh      # menangani satu request
```

## Versi dependency

| Image | Versi |
|---|---|
| `alpine` | 3.24.4 |
