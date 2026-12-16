# Solusi · Latihan 2 · Pemeriksa Kedaluwarsa JWT 15 Menit

Jawaban untuk Latihan 2 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
java -ea .\JwtExpiryChecker.java
```

## Kenapa solusinya begini

- Menyuntikkan `java.time.Clock.fixed(...)` memungkinkan pengujian batas kedaluwarsa 15 menit secara deterministik.
- Berkas: `JwtExpiryChecker.java`.
