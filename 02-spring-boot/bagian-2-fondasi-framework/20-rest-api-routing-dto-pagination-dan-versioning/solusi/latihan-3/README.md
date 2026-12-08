# Penjelasan Solusi Latihan 3 — `Pageable` Offset vs Base64Url Cursor Pagination

## Kenapa pendekatan ini dipilih

Mengikat `PageableHandlerMethodArgumentResolver` dengan `setMaxPageSize(20)` membatasi permintaan offset raksasa (`?size=50000`), sementara cursor `Base64.getUrlEncoder().withoutPadding()` menghasilkan token aman URL tanpa karakter `+` atau `/` agar sinkronisasi halaman dalam berjalan pada biaya waktu konstan.
