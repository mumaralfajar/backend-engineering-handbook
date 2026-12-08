# Solusi · Latihan 4 · Seragamkan line ending

Jawaban untuk latihan di [materi modul](../../README.md). Prasyarat sama dengan [folder kode](../../kode/README.md).

## Menjalankan

Skrip ini membuat ulang skenarionya (pekerjaan Anda di skenario itu tertimpa), lalu menjalankan solusinya.

```powershell
.\solusi.ps1
```

## Menguji

`solusi.ps1` memanggil `periksa-latihan.ps1` di akhir. Hasil yang diharapkan: baris terakhir `LULUS`.

## Kenapa solusinya begini

- Isi `.gitattributes` solusi ada di [gitattributes.txt](gitattributes.txt). `*.sh text eol=lf` ditulis eksplisit supaya script Linux tetap LF walaupun suatu saat aturan umum diubah.
- Menambah `.gitattributes` saja tidak mengubah file yang sudah tersimpan. `git add --renormalize .` yang melakukannya.
- Setelah commit, index sudah LF tetapi working tree masih CRLF (`git ls-files --eol` menampilkan `i/lf w/crlf`). Karena itu file dihapus lalu diambil lagi dengan `git restore .`, sehingga Git menuliskannya menurut aturan baru. Langkah ini hanya aman bila `git status` bersih, sebab `git restore` membuang perubahan yang belum di-commit.
- Di repository nyata, lakukan normalisasi sebagai commit tersendiri dan beri tahu tim. Diff-nya menyentuh banyak file dan mudah bertabrakan dengan PR yang masih terbuka.
