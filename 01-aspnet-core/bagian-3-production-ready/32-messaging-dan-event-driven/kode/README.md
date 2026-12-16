# Kode · Modul 32 · Messaging & event-driven (`ErpMessaging.slnx`)

Proyek ASP.NET Core (.NET 10) untuk outbox pattern saat GR di-posting (`M2-F07`), consumer jurnal idempoten, dan pemindahan ke DLQ setelah 5 kali gagal.

## Cara menjalankan & menguji

```powershell
dotnet test ErpMessaging.slnx
```

Atau:

```powershell
pwsh -NoProfile -File .\uji.ps1
```
