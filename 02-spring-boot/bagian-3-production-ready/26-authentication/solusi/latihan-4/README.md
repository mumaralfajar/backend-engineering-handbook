# Solusi · Latihan 4 · Validator Langkah Waktu TOTP (MFA)

Jawaban untuk Latihan 4 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
java -ea .\TotpStepValidator.java
```

## Kenapa solusinya begini

- Mengimplementasikan kalkulasi OTP berbasis langkah waktu 30 detik (`epochSec / 30`) sesuai RFC 6238.
- Berkas: `TotpStepValidator.java`.
