# Solusi Latihan 3 · Global ExceptionFilter @Catch() RFC 9457 ProblemDetails

## Kenapa desain ini dipilih?

Pada `latihan-3`, decorator `@Catch()` tanpa argumen dipilih agar satu filter global menangani seluruh error — mulai dari `HttpException`, pelanggaran aturan bisnis seperti konflik jadwal (`409`), hingga error runtime tak terduga (`500`). Menyaring `Error` internal menjadi pesan umum beserta `Content-Type: application/problem+json` mencegah bocornya string koneksi database ke respons publik.
