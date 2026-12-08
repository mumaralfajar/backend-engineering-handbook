# Penjelasan Solusi Latihan 3 — Offset vs Cursor Pagination & Allow-List Sorting

## Kenapa pendekatan ini dipilih

Pagination berbasis cursor (`Base64(id)`) mempertahankan waktu pencarian yang stabil meskipun halaman bertambah dalam dan mencegah baris ganda saat item baru masuk di tengah penjelajahan, sedangkan pagination offset tetap berguna untuk tabel admin dengan nomor halaman. Membatasi kunci sorting memakai allow-list eksplisit mencegah injeksi kolom atau error ekspresi dinamis.
