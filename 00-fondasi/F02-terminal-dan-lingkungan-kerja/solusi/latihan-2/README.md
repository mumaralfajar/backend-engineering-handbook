# Solusi · Latihan 2 · Path paling lambat

Jawaban untuk Latihan 2 di [materi modul ini](../../README.md). Prasyaratnya sama dengan [folder kode](../../kode/README.md), tanpa dependency tambahan.

## Menjalankan

Dari folder ini, di PowerShell:

```powershell
.\paling-lambat.ps1
```

Di Git Bash:

```bash
./paling-lambat.sh
```

## Menguji

```powershell
.\uji.ps1
```

```bash
./uji.sh
```

Hasil yang diharapkan: `LULUS  latihan-2`.

## Kenapa solusinya begini

- PowerShell memakai `Group-Object` lalu `Measure-Object -Average` pada tiap kelompok. Karena yang mengalir adalah object, tidak perlu menghitung posisi kolom.
- bash memakai dua array asosiatif di `awk` (total dan jumlah) dalam satu kali baca, lalu `sort` dan `head`.
- Path default dihitung dari lokasi skrip, bukan working directory.
- Pembulatan: `[int]` di PowerShell dan `%.0f` di `awk` tidak dijamin membulatkan nilai tepat di tengah (`.5`) dengan cara yang sama. Data latihan ini tidak punya kasus tersebut. Untuk laporan sungguhan, tentukan aturan pembulatan secara eksplisit.
- Rata-rata mudah dipengaruhi satu request yang sangat lambat. Pemantauan production biasanya juga melihat persentil.
