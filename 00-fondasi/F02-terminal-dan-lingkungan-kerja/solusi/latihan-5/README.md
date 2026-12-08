# Solusi · Latihan 5 · Version manager mini

Jawaban untuk Latihan 5 di [materi modul ini](../../README.md). Prasyaratnya sama dengan [folder kode](../../kode/README.md), tanpa dependency tambahan.

## Menjalankan

Dari folder ini, di PowerShell:

```powershell
$akar = Join-Path $env:TEMP 'belajar-f02-versi'
New-Item -ItemType Directory -Force "$akar\v1", "$akar\v2" | Out-Null
. .\pakai-versi.ps1
Use-Versi -Akar $akar -Versi v2
$env:PATH -split ';' | Select-Object -First 1
```

Di Git Bash:

```bash
akar=/tmp/belajar-f02-versi-bash
mkdir -p "$akar/v1" "$akar/v2"
source ./pakai-versi.sh
pakai_versi "$akar" v2
echo "${PATH%%:*}"
```

## Menguji

```powershell
.\uji.ps1
```

```bash
./uji.sh
```

Hasil yang diharapkan: `LULUS  latihan-5`.

## Kenapa solusinya begini

- File harus **dimuat** (`. .\pakai-versi.ps1` atau `source`), bukan dijalankan. Di bash, process anak tidak bisa mengubah `PATH` induknya. Di PowerShell, function yang didefinisikan skrip hilang saat skrip selesai bila tidak di-dot-source.
- Validasi dilakukan sebelum `PATH` disentuh, sehingga versi yang salah ketik tidak meninggalkan keadaan setengah jadi.
- Entri lama dari folder akar yang sama dibuang dulu. Tanpa ini, `PATH` memanjang setiap kali berpindah dan sulit dibaca.
- Hanya scope process yang diubah, jadi menutup terminal mengembalikan semuanya.
- `hash -r` membuang cache lokasi perintah di bash agar versi baru langsung dipakai.
- Version manager sungguhan menambah hal yang tidak ada di sini: mengunduh versi, memverifikasi berkas, versi default, dan pemilihan otomatis per project.
