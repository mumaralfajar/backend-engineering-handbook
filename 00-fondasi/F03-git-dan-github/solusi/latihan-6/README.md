# Solusi · Latihan 6 · Review sebuah perubahan

Jawaban untuk latihan di [materi modul](../../README.md). Prasyarat sama dengan [folder kode](../../kode/README.md).

## Menjalankan

Skrip membuat ulang skenario `review`, lalu menampilkan daftar commit, ringkasan file, dan diff yang akan dibaca reviewer.

```powershell
.\solusi.ps1
```

## Menguji

Latihan ini tidak bisa dinilai otomatis, karena yang dinilai adalah pertimbangan Anda. Skrip berhasil bila diff tampil dan memuat `.env` serta `menu.txt`. Bandingkan komentar Anda dengan contoh di bawah.

## Contoh review

**Wajib diperbaiki**

1. `.env` ikut di-commit. Dampak: secret tersimpan di riwayat dan ikut ke setiap clone. Usul: ganti (rotate) password-nya, keluarkan file dari pelacakan, dan karena branch belum di-merge, tulis ulang commit-nya supaya file itu tidak pernah masuk `main`.
2. Harga `Kopi susu` menjadi `1800`. Dampak: pelanggan ditagih sepersepuluh harga. Kemungkinan salah ketik. Usul: kembalikan ke `18000`, atau jelaskan bila perubahan memang disengaja.
3. `Teh manis` muncul dua kali dengan harga berbeda (`8000` dan `9000`). Dampak: tidak jelas harga mana yang berlaku. Usul: sisakan satu baris dengan harga yang benar.
4. Pesan commit `update` tidak menjelaskan apa pun. Usul: misalnya `feat(menu): tambah es jeruk`, dan pisahkan perubahan harga ke commit sendiri.

**Saran**

- Nit: bila daftar menu terus bertambah, pertimbangkan urutan yang konsisten supaya baris ganda mudah terlihat.

**Keputusan:** Request changes.

## Kenapa solusinya begini

- Urutan temuan mengikuti dampaknya: keamanan, lalu kebenaran data, lalu kerapian riwayat. Penulis jadi tahu mana yang harus dikerjakan dulu.
- Setiap temuan menyebut dampak dan usulan, bukan hanya "ini salah".
- Untuk harga yang janggal, reviewer membuka kemungkinan bahwa penulis punya alasan. Bertanya lebih berguna daripada menuduh.
- `main...feature/menu-baru` (tiga titik) pada `git diff` membandingkan branch dengan titik percabangannya, sehingga yang tampil hanya perubahan milik branch itu.
- Squash and merge saja belum cukup untuk `.env`: isi akhir branch masih memuat file itu, dan commit lamanya sudah pernah dibagikan.
