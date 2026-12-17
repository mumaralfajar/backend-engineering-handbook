# Solusi Latihan 1 — AppHost Dependency Order

Pastikan setiap service memiliki `WaitFor` terhadap database/broker yang terdaftar di AppHost sebelum masuk daftar deploy.

```powershell
dotnet run .\AppHostDependencyOrder.cs
```
