# Kode · Modul 30 · Caching (`ErpCaching.slnx`)

Proyek ASP.NET Core (.NET 10) untuk cache master item ber-TTL 5 menit, tag invalidation, proteksi stampede single-flight, dan `Cache-Control: no-store` pada saldo stok transaksional.

## Cara menjalankan & menguji

```powershell
dotnet test ErpCaching.slnx
```

Atau:

```powershell
pwsh -NoProfile -File .\uji.ps1
```
