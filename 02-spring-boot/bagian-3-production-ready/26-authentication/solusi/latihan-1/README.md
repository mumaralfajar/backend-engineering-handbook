# Solusi · Latihan 1 · Password Hash & Verifikasi Constant-Time

Jawaban untuk Latihan 1 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
java -ea .\PasswordHashVerifier.java
```

## Kenapa solusinya begini

- Memakai `SecureRandom` untuk salt 16 byte per password dan `MessageDigest.isEqual` untuk mencegah timing attack.
- Berkas: `PasswordHashVerifier.java`.
