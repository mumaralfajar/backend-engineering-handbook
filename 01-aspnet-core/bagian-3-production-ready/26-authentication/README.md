# Modul 26 · Authentication

> **Track:** ASP.NET Core (.NET 10) · **Bagian III:** Production-ready · **Estimasi:** ±7 jam · **Prasyarat:** Modul 22 & 25 (Middleware pipeline, transaksi)

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Memahami alur authentication middleware di ASP.NET Core (`UseAuthentication()`, `AuthenticationScheme`, `ClaimsPrincipal`) serta membedakan ASP.NET Core Identity dengan stateless [JWT](../../../05-lampiran/glosarium.md#jwt).
2. Mengamankan kredensial memakai [Argon2id](../../../05-lampiran/glosarium.md#argon2id) atau PBKDF2 (`Rfc2898DeriveBytes`) dengan perbandingan constant-time (`CryptographicOperations.FixedTimeEquals`).
3. Mengintegrasikan [OAuth 2.0](../../../05-lampiran/glosarium.md#oauth-2-0) dan [OIDC](../../../05-lampiran/glosarium.md#oidc) (`Microsoft.AspNetCore.Authentication.JwtBearer`) dengan Microsoft Entra ID di produksi serta Keycloak di lokal (`M2-F01`).
4. Menerapkan rotasi refresh token dengan reuse detection dan mengenal dukungan [MFA](../../../05-lampiran/glosarium.md#mfa) serta Passkeys di .NET 10.

---

## Konsep

### 1. Authentication Middleware, JWT & OIDC (Entra ID / Keycloak)

```mermaid
flowchart LR
    REQ["HTTP Request + Bearer JWT"] --> AUTH["UseAuthentication() / JwtBearer"]
    AUTH -->|"Token kosong / expired / signature salah"| E401["401 Unauthorized (ProblemDetails)"]
    AUTH -->|"Valid"| CLM["ClaimsPrincipal (sub, role, companyCode)"]
    CLM --> END["Minimal API Endpoint"]
```

- **Entra ID di produksi, Keycloak di lokal:** di ASP.NET Core, keduanya memakai protokol OIDC/OAuth 2.0 standar melalui `AddJwtBearer(...)` dengan `Authority` dan `Audience`. Pergantian dari Keycloak lokal ke Microsoft Entra ID cukup lewat konfigurasi `appsettings.json` tanpa mengubah logika bisnis.
- **ASP.NET Core Identity & Passkeys:** bila aplikasi mengelola akun pengguna sendiri (termasuk MFA TOTP atau Passkeys WebAuthn di .NET 10), ASP.NET Core Identity menyediakan penyimpanan terkelola; untuk sistem ERP internal yang terhubung SSO perusahaan, OIDC + JWT Bearer lebih umum.

### 2. Hashing Kredensial & Rotasi Refresh Token

- **Constant-time verification:** gunakan `Rfc2898DeriveBytes.Pbkdf2` (atau Argon2id) dan bandingkan hash dengan `CryptographicOperations.FixedTimeEquals` agar terhindar dari timing attack.
- **Refresh token reuse detection:** setiap refresh token berada dalam satu `FamilyId`. Jika refresh token yang sudah terpakai dikirim ulang oleh penyerang, seluruh token dalam keluarga tersebut langsung dicabut.

> [!IMPORTANT]
> **Di production:** Aktifkan `Microsoft.AspNetCore.Authentication.JwtBearer` dengan `Authority` menunjuk ke Keycloak (`realms/erp`) atau Microsoft Entra ID, set `RequireHttpsMetadata = true`, dan pastikan semua kegagalan autentikasi mengembalikan [Problem Details](../../../05-lampiran/glosarium.md#problem-details) (`401`).

> [!WARNING]
> **Jebakan:** Membaca `X-User-Id` atau `companyCode` dari header bebas di produksi memungkinkan pemalsuan identitas penuh. Selalu ambil klaim `sub`, `role`, dan `companyCode` dari `HttpContext.User` hasil verifikasi JWT.

---

## Praktik

Folder [`kode/`](kode/README.md) berisi proyek .NET 10 (`ErpAuth.slnx`) yang mandiri (tanpa server Keycloak eksternal saat CI) untuk mempraktikkan mekanisme inti autentikasi ERP **PT Jati Rekaan Furnitur (`JRF`)**:

- `AuthService`: hashing password `Rfc2898DeriveBytes.Pbkdf2` + `CryptographicOperations.FixedTimeEquals`, penerbitan & verifikasi JWT HS256 dengan `TimeProvider` (TTL 15 menit, klaim `sub`, `role`, `companyCode`), serta rotasi refresh token dengan reuse detection.
- `Program.cs`: endpoint `POST /api/v1/auth/login`, `POST /api/v1/auth/refresh`, dan `GET /api/v1/auth/me` yang mengembalikan `401 ProblemDetails` bila token hilang, tidak valid, atau kedaluwarsa.
- `AuthIntegrationTests`: menguji login, akses `/me`, penolakan token expired via `FakeTimeProvider` sederhana, serta pencabutan keluarga refresh token saat terjadi reuse.

```powershell
dotnet test kode\ErpAuth.slnx
```

---

## Konvensi & best practice production

- **Fail closed:** lindungi grup endpoint `/api/v1/**` dengan `RequireAuthorization()` secara global dan buka `/api/v1/auth/login` secara eksplisit dengan `AllowAnonymous()`.
- **Suntikkan `TimeProvider`:** bawaan .NET 8–10 ini membuat pengujian token kedaluwarsa 15 menit berjalan deterministik tanpa `Task.Delay`.
- **Simpan secret signing key di Secret Manager / Key Vault:** jangan pernah commit ke `appsettings.json`.

---

## Kesalahan umum (anti-pattern)

| Kesalahan | Dampak | Perbaikan |
|---|---|---|
| Membandingkan hash/signature dengan `==` atau `SequenceEqual` biasa | Rentan timing attack | Gunakan `CryptographicOperations.FixedTimeEquals` |
| Tidak mencabut family refresh token saat reuse terdeteksi | Token curian tetap aktif hingga kedaluwarsa | Cabut seluruh `FamilyId` ketika token lama dipakai ulang |
| Menaruh daftar role hanya di klaim tanpa memvalidasi `Audience` dan `Issuer` | Token dari aplikasi lain dapat diterima | Aktifkan `ValidateIssuer` dan `ValidateAudience` |

---

## Di dunia nyata

Pada **PT Jati Rekaan Furnitur (`JRF`)**, staf Purchasing, Warehouse, dan Finance login menggunakan SSO Microsoft Entra ID (atau Keycloak saat pengembangan lokal). Backend ERP memverifikasi JWT Bearer pada setiap request, mengekstrak `sub`, `role`, dan `companyCode`, lalu menolak token kadaluwarsa dengan `401 ProblemDetails`.

---

## Latihan

1. **Latihan 1 (`solusi/latihan-1/`):** Implementasikan `PasswordHashVerifier` memakai `Rfc2898DeriveBytes.Pbkdf2` dan `CryptographicOperations.FixedTimeEquals`.
2. **Latihan 2 (`solusi/latihan-2/`):** Bangun `JwtExpiryChecker` berbasis `TimeProvider` untuk menguji token ber-TTL 15 menit.
3. **Latihan 3 (`solusi/latihan-3/`):** Rancang `OidcClaimMapper` untuk memetakan klaim `sub`, `roles`, dan `company_code` dari payload OIDC.
4. **Latihan 4 (`solusi/latihan-4/`):** Implementasikan `RefreshFamilyGuard` yang mencabut seluruh keluarga token saat refresh token lama dipakai ulang.

---

## Ringkasan dan Referensi resmi

- **`UseAuthentication()` + JWT Bearer** memverifikasi identitas secara stateless sebelum request masuk ke endpoint bisnis.
- **PBKDF2/Argon2id + `TimeProvider` + refresh family revocation** menjaga keamanan kredensial dan sesi.
- Referensi resmi:
  - [ASP.NET Core Authentication Overview](https://learn.microsoft.com/en-us/aspnet/core/security/authentication/)
  - [Configure JWT Bearer Authentication](https://learn.microsoft.com/en-us/aspnet/core/security/authentication/configure-jwt-bearer-authentication)

---

## Checkpoint capstone

- [x] Autentikasi JWT stateless, ekstraksi klaim `sub`/`role`/`companyCode`, rotasi refresh token, dan kesiapan OIDC Keycloak/Entra ID telah diterapkan pada [Capstone Mini ERP Manufaktur Milestone M2](../../capstone-erp-manufaktur/README.md).

---

← [25 · Data access 3: transaksi, concurrency & idempotency](../../bagian-2-fondasi-framework/25-data-access-transaksi-concurrency-dan-idempotency/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) · [27 · Authorization](../27-authorization/README.md) →
