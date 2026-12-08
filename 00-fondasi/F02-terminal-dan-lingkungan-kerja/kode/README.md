# Kode · F02 · Terminal & lingkungan kerja

Skrip contoh untuk [materi modul ini](../README.md), dalam versi PowerShell (`.ps1`) dan bash (`.sh`).

## Prasyarat

| Kebutuhan | Versi | Cek dengan |
|---|---|---|
| PowerShell | 7.x (Windows PowerShell 5.1 juga bisa) | `$PSVersionTable.PSVersion` |
| Git Bash | ikut Git for Windows | `& 'C:\Program Files\Git\bin\bash.exe' --version` |

Tidak ada service dari `infra/` dan tidak ada package yang perlu dipasang. Skrip hanya menulis ke folder sementara (`$env:TEMP` atau `/tmp`) dengan nama berawalan `belajar-f02`, yang boleh Anda hapus kapan saja. Environment variable dan `PATH` hanya diubah pada scope process.

## Menjalankan

Dari folder `kode`, di PowerShell:

```powershell
.\navigasi.ps1
.\analisis-akses.ps1
.\env-proses.ps1
.\urutan-path.ps1
.\konfigurasi\baca-benar.ps1
```

Di Git Bash:

```bash
./navigasi.sh
./analisis-akses.sh
./env-proses.sh
./urutan-path.sh
./konfigurasi/baca-benar.sh
```

`konfigurasi/baca-salah.ps1` sengaja salah: jalankan dari folder `kode` untuk melihatnya gagal.

## Menguji

```powershell
.\uji.ps1
& 'C:\Program Files\Git\bin\bash.exe' ./uji.sh
```

Hasil yang diharapkan: setiap baris diawali `LULUS` (6 baris dari PowerShell, 5 baris dari bash) dan exit code 0.

Kalau PowerShell menolak menjalankan skrip, lihat Langkah 1 di materi.

## Struktur

```text
kode/
├── .vscode/extensions.json   # contoh rekomendasi extension
├── data/akses.csv            # log request fiktif
├── konfigurasi/              # contoh path relatif yang salah dan benar
├── navigasi.ps1 dan .sh
├── analisis-akses.ps1 dan .sh
├── env-proses.ps1 dan .sh
├── urutan-path.ps1 dan .sh
└── uji.ps1 dan .sh
```

## Versi dependency

Tidak ada dependency package. Perintah `awk`, `sort`, `uniq`, dan `find` sudah ada di Git Bash.
