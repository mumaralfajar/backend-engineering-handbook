# Solusi · Latihan 1 · Kerangka folder project

Jawaban untuk Latihan 1 di [materi modul ini](../../README.md). Prasyaratnya sama dengan [folder kode](../../kode/README.md), tanpa dependency tambahan.

## Menjalankan

Dari folder ini, di PowerShell:

```powershell
.\buat-struktur.ps1
```

Di Git Bash:

```bash
./buat-struktur.sh
```

## Menguji

```powershell
.\uji.ps1
```

```bash
./uji.sh
```

Hasil yang diharapkan: `LULUS  latihan-1`.

## Kenapa solusinya begini

- `New-Item -Force` untuk folder dan `mkdir -p` membuat skrip **idempotent**: dijalankan berulang kali hasilnya sama, tanpa error "sudah ada". Skrip persiapan sering dijalankan ulang, jadi sifat ini penting.
- Tujuan bisa diberikan sebagai argumen (`-Tujuan` di PowerShell, argumen pertama di bash) sehingga skrip uji memakai folder terpisah dan tidak menyentuh pekerjaan Anda.
- Default-nya folder sementara, agar percobaan tidak mengotori repository.
- `Set-Content` dan `>` menimpa isi file. Itu bisa diterima untuk kerangka baru, tetapi akan menghapus suntingan bila skrip dijalankan pada project yang sudah dikerjakan. Untuk kasus itu, periksa dulu dengan `Test-Path` atau `[[ -e ... ]]`.
