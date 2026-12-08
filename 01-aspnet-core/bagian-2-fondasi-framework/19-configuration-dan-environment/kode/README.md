# Kode Modul 19 · Configuration & environment (ASP.NET Core 10)

Project utama terletak di [`./ConfigErp.slnx`](./ConfigErp.slnx) dengan target `net10.0`, memakai Options pattern (`IOptions<T>`, `IOptionsSnapshot<T>`, `IOptionsMonitor<T>`), validasi DataAnnotations + `IValidateOptions<T>` dengan `.ValidateOnStart()`, serta dukungan `UserSecretsId`.

## Menjalankan verifikasi penuh

```powershell
pwsh -NoProfile -File .\uji.ps1
```
