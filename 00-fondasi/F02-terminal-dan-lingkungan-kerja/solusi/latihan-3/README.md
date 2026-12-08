# Solusi · Latihan 3 · Validasi konfigurasi

Jawaban untuk Latihan 3 di [materi modul ini](../../README.md). Prasyaratnya sama dengan [folder kode](../../kode/README.md), tanpa dependency tambahan.

## Menjalankan

Dari folder ini, di PowerShell:

```powershell
$env:APP_PORT = '3000'
.\cek-konfigurasi.ps1
$env:APP_PORT = $null
```

Di Git Bash:

```bash
APP_PORT=3000 ./cek-konfigurasi.sh
```

## Menguji

```powershell
.\uji.ps1
```

```bash
./uji.sh
```

Hasil yang diharapkan: `LULUS  latihan-3`.

## Kenapa solusinya begini

- Default hanya dipakai saat variabel kosong, sehingga development jalan tanpa persiapan sedangkan server tetap bisa menimpanya.
- Validasi dilakukan di awal (**fail fast**) dan pesannya menyebut nama variabel beserta nilai yang diterima.
- Pesan error ditulis ke stderr, terpisah dari keluaran normal, dan exit code 1 membuat CI berhenti.
- `[int]::TryParse` dan regex menolak teks sebelum nilainya dibandingkan sebagai angka. Regex bash juga menolak angka berawalan nol, karena bash menafsirkannya sebagai bilangan oktal di dalam `(( ))`.
- Skrip uji PowerShell menjalankan solusi di process anak, lalu mengembalikan nilai environment variable semula.
