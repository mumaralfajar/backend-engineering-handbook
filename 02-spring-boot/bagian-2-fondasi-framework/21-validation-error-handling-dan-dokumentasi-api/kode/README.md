# Kode Modul 21 · Validation, Error Handling & Dokumentasi API (Spring Boot 4.2.0 / Java 25)

Direktori `bank-validation/` memuat aplikasi transfer perbankan **PT Bank Kenari Contoh (Bank Kenari)** yang mempraktikkan:

- Jakarta Bean Validation dengan constraint standar `@DecimalMin`, `@Digits`, serta custom constraint `@BankAccountNumber` dan class-level `@DifferentAccounts`
- Penanganan exception terpusat via `@RestControllerAdvice` dan `ResponseEntityExceptionHandler` menghasilkan `ProblemDetail` RFC 9457 (`400`, `404`, `409`, `422`, dan `500` tersanitasi)
- Dokumentasi interaktif OpenAPI 3 melalui `springdoc-openapi-starter-webmvc-ui` (`3.2.1`) pada `/v3/api-docs` dan `/swagger-ui.html`

## Cara menjalankan

```powershell
pwsh -NoProfile -File .\uji.ps1
```
