# Solusi Latihan 3 · Keyset Cursor Pagination dan Allow-list Sorting

## Kenapa desain ini dipilih?

Pada `latihan-3`, cursor pagination memakai kunci posisi deterministik yang dienkode Base64Url (`id:...`) beserta teknik pengambilan `size + 1` baris untuk mendeteksi `hasMore` tanpa menghitung total baris berulang kali. Saat booking baru masuk di halaman awal ketika pengguna sedang menelusuri feed, keyset pagination mencegah pergeseran indeks yang sering memunculkan item ganda pada offset pagination.

Daftar parameter `sort` juga diperiksa terhadap `Set` allow-list eksplisit agar client tidak dapat memaksa pengurutan berdasarkan field internal atau memicu ekspresi dinamis tak aman.
