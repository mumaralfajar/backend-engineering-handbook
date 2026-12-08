# Solusi · Latihan 2 · Conflict saat merge

Jawaban untuk latihan di [materi modul](../../README.md). Prasyarat sama dengan [folder kode](../../kode/README.md).

## Menjalankan

Skrip ini membuat ulang skenarionya (pekerjaan Anda di skenario itu tertimpa), lalu menjalankan solusinya.

```powershell
.\solusi.ps1
```

## Menguji

`solusi.ps1` memanggil `periksa-latihan.ps1` di akhir. Hasil yang diharapkan: baris terakhir `LULUS`.

## Kenapa solusinya begini

- `main` mengganti nama menu, branch fitur menaikkan harga. Keduanya keputusan yang sah dan tidak saling meniadakan, sehingga hasil yang benar memuat keduanya: `Kopi susu gula aren;20000`. Memilih salah satu sisi mentah-mentah akan membuang pekerjaan seseorang.
- Skrip menulis ulang `menu.txt` secara langsung. Anda mengerjakan hal yang sama di editor: susun baris yang benar, hapus penanda conflict.
- `git add` pada file yang conflict berarti "conflict di file ini sudah saya selesaikan". Git tidak memeriksa apakah penandanya sudah hilang, jadi periksa sendiri.
- `git commit --no-edit` memakai pesan merge bawaan.
