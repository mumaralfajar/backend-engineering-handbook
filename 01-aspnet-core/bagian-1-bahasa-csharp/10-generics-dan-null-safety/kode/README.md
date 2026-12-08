# Kode Modul 10 · Generics & null safety (C# 14 / .NET 10)

Direktori ini berisi proyek konsol **PT Jati Rekaan Furnitama** untuk mempraktikkan generic class/method, constraint `where`, covariance (`out`) & contravariance (`in`), nullable value type (`decimal?`, `int?`), nullable reference types, `[NotNullWhen(true)]`, serta kewaspadaan terhadap null-forgiving operator (`!`).

## Menjalankan contoh

```powershell
dotnet run --project .\generik-dan-null\GenerikDanNull.csproj
```

## Menjalankan verifikasi otomatis

Dari root modul `10-generics-dan-null-safety`:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```
