# Solusi Latihan 3 · `ProjectReferenceRuleChecker`

Memverifikasi aturan dependensi Clean Architecture antar-project `.csproj`: `MiniErp.Domain` dan `MiniErp.Application` dilarang mereferensikan `Infrastructure` atau `Api`.

```powershell
dotnet run .\ProjectReferenceRuleChecker.cs
```
