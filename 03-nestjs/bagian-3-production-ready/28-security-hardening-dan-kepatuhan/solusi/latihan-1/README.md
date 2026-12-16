# Solusi · Latihan 1 · Validator Origin Allowlist Widget

Jawaban untuk Latihan 1 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
node --test .\origin-allowlist.test.ts
```

## Kenapa solusinya begini

- Memastikan API key widget publik hanya dapat dipakai dari domain yang terdaftar di `allowedOrigins`, mencegah pencurian kuota dari domain pihak ketiga.
- Berkas: `origin-allowlist.test.ts`.
