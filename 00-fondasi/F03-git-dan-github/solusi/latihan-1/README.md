# Solusi · Latihan 1 · Dua urusan, dua commit

Jawaban untuk latihan di [materi modul](../../README.md). Prasyarat sama dengan [folder kode](../../kode/README.md).

## Menjalankan

Skrip ini membuat ulang skenarionya (pekerjaan Anda di skenario itu tertimpa), lalu menjalankan solusinya.

```powershell
.\solusi.ps1
```

## Menguji

`solusi.ps1` memanggil `periksa-latihan.ps1` di akhir. Hasil yang diharapkan: baris terakhir `LULUS`.

## Kenapa solusinya begini

- Harga dan jam buka tidak saling bergantung. Dipisah, masing-masing bisa di-revert tanpa membawa yang lain.
- `git add <file>` dipilih, bukan `git add .`, supaya Anda memutuskan isi setiap commit secara sadar.
- `.env` tidak perlu diurus khusus karena sudah ada di `.gitignore` sejak commit pertama. Urutan ini penting: aturan ignore dibuat **sebelum** file rahasia sempat dilacak.
- Harga yang keliru diperlakukan sebagai `fix`, jam buka sebagai `docs`. Bila tim Anda menganggap perubahan harga sebagai fitur bisnis, `feat` juga masuk akal. Yang penting konsisten.
- Bila dua perubahan berada di **satu** file, `git add -p` bisa memilih per potongan. Perintah itu interaktif, jadi tidak dipakai di skrip.
