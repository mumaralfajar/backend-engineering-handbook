# Kode · Modul 28 · Security hardening & kepatuhan (`ErpSecurity.slnx`)

Proyek ASP.NET Core (.NET 10) untuk rate limiting (`429` + `Retry-After`), enkripsi kontak PIC AES-256-GCM + blind index HMAC-SHA256, masking log, dan audit trail before/after.

## Cara menjalankan & menguji

```powershell
dotnet test ErpSecurity.slnx
```

Atau:

```powershell
pwsh -NoProfile -File .\uji.ps1
```
