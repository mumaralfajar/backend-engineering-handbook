# Solusi · Latihan 4 · Mencari perintah di PATH

Jawaban untuk Latihan 4 di [materi modul ini](../../README.md). Prasyaratnya sama dengan [folder kode](../../kode/README.md), tanpa dependency tambahan.

## Menjalankan

Dari folder ini, di PowerShell:

```powershell
.\cari-perintah.ps1 -Nama git
```

Di Git Bash:

```bash
./cari-perintah.sh git
```

## Menguji

```powershell
.\uji.ps1
```

```bash
./uji.sh
```

Hasil yang diharapkan: `LULUS  latihan-4`.

## Kenapa solusinya begini

- Dua loop di PowerShell meniru cara Windows: untuk setiap folder, coba setiap ekstensi di `PATHEXT`. Folder diperiksa lebih dulu, baru ekstensi.
- Versi bash memecah `PATH` dengan `IFS=':'` dan hanya menerima file yang executable (`-x`).
- Solusi ini sengaja disederhanakan: ia tidak melihat alias, function, atau perintah bawaan shell, yang diprioritaskan sebelum `PATH`. Di PowerShell ia juga tidak menemukan file `.ps1` bila ekstensi itu tidak tercantum di `PATHEXT`. Untuk pemakaian sehari-hari, tetap pakai `Get-Command -All` atau `type -a`.
- Hasil bisa berisi baris ganda bila `PATH` Anda memuat folder yang sama dua kali. Itu informasi berguna, bukan bug.
