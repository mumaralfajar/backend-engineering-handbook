# Kode · Modul 26 · Authentication (`bank-auth`)

Proyek Spring Boot 4.2.0 / Java 25 untuk hashing password salted PBKDF2 + `MessageDigest.isEqual`, penerbitan & verifikasi stateless JWT (15 menit) dengan `Clock` yang dapat disuntikkan, rotasi refresh token dengan reuse detection, serta `AuthFilter` (`OncePerRequestFilter`) yang mengembalikan `ProblemDetail` (`401`).

## Cara menjalankan & menguji

```powershell
cd bank-auth
.\mvnw.cmd test
```

Atau dari folder `kode/`:

```powershell
pwsh -NoProfile -File .\uji.ps1
```
