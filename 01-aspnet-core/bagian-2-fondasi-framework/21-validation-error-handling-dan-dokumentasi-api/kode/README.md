# Kode Modul 21 · Validation, Error Handling & Dokumentasi API (ASP.NET Core 10)

Direktori `kode/` memuat proyek ERP manufaktur **PT Jati Rekaan Furnitama** untuk mempraktikkan:

- Validasi otomatis Minimal APIs `.NET 10` (`AddValidation()`) dengan `DataAnnotations` dan `IValidatableObject`
- Validasi kompleks lintas-field via `FluentValidation` dan generic `IEndpointFilter` (`DisableValidation()` pada endpoint target)
- Error handling terpusat RFC 9457 `ProblemDetails` memakai rantai `IExceptionHandler` (`DomainExceptionHandler` dan `FallbackExceptionHandler`) + `IProblemDetailsService`
- Generasi dokumen `Microsoft.AspNetCore.OpenApi` (`/openapi/v1.json`) dan tampilan UI `Scalar.AspNetCore` (`/scalar/v1`)

## Cara menjalankan

```powershell
pwsh -NoProfile -File .\uji.ps1
```

Atau jalankan langsung via `dotnet`:

```powershell
dotnet test .\ValidationErp.slnx
```
