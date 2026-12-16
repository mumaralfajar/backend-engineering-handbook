# Modul 26 · Authentication

> **Track:** Spring Boot (Java) · **Bagian III:** Production-ready · **Estimasi:** ±7 jam · **Prasyarat:** Modul 22 & 25 (Filter pipeline, transaksi)

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Memahami arsitektur Spring Security (`SecurityFilterChain`, `AuthenticationManager`, `OncePerRequestFilter`) untuk mengamankan API secara terpusat.
2. Mengamankan kredensial dengan `PasswordEncoder` modern ([Argon2id](../../../05-lampiran/glosarium.md#argon2id) atau PBKDF2/BCrypt) dan perbandingan constant-time.
3. Membedakan form login berbasis session vs stateless [JWT](../../../05-lampiran/glosarium.md#jwt) beserta rotasi refresh token.
4. Mengonfigurasi Spring Security sebagai [OAuth 2.0](../../../05-lampiran/glosarium.md#oauth-2-0) Resource Server yang memvalidasi token [OIDC](../../../05-lampiran/glosarium.md#oidc) dari Keycloak (klaim `sub`, `roles`, `branchCode`) serta mengenal OAuth2 Client, Spring Authorization Server, dan [MFA](../../../05-lampiran/glosarium.md#mfa).

---

## Konsep

### 1. Arsitektur `SecurityFilterChain` & Stateless JWT

Di Spring Boot, setiap request HTTP melewati rantai filter servlet sebelum menyentuh `DispatcherServlet` dan controller. Ketika membangun REST API stateless, `SessionCreationPolicy.STATELESS` menonaktifkan `HttpSession`, lalu filter autentikasi membaca header `Authorization: Bearer <token>`, memverifikasi signature + masa berlaku token, dan mengisi `SecurityContextHolder`.

```mermaid
flowchart LR
    REQ["HTTP Request + Bearer JWT"] --> FLT["JwtAuthFilter / BearerTokenAuthenticationFilter"]
    FLT -->|"Token tidak ada / expired / invalid"| E401["401 Unauthorized (ProblemDetail RFC 9457)"]
    FLT -->|"Signature valid"| DEC["Verifikasi Klaim (sub, role, branchCode)"]
    DEC --> CTX["Isi SecurityContext / Atribut Request"]
    CTX --> CTRL["RestController"]
```

### 2. Keycloak OIDC Resource Server, OAuth2 Client & MFA

- **OAuth2 Resource Server (`spring-boot-starter-oauth2-resource-server`):** di lingkungan produksi perbankan seperti Bank Kenari, Spring Boot cukup menerima access token JWT yang diterbitkan Keycloak dan memvalidasinya terhadap `jwk-set-uri` (JWKS publik). `JwtAuthenticationConverter` memetakan klaim `realm_access.roles` dan `branch_code` ke `GrantedAuthority`.
- **OAuth2 Client & Spring Authorization Server:** gunakan `spring-boot-starter-oauth2-client` jika aplikasi bertindak sebagai klien yang melakukan login ke IdP eksternal (authorization code flow + PKCE), atau Spring Authorization Server bila organisasi ingin mengoperasikan server OAuth2/OIDC sendiri.
- **MFA (TOTP):** untuk akses teller atau supervisor di cabang, Keycloak mewajibkan faktor kedua (Time-based One-Time Password RFC 6238) sebelum menerbitkan token.

> [!IMPORTANT]
> **Di production:** Gunakan `spring-boot-starter-security` + `spring-boot-starter-oauth2-resource-server` terhubung ke Keycloak (`issuer-uri`), pakai `Argon2PasswordEncoder.defaultsForSpringSecurity_v5_8()` untuk password lokal, dan pastikan seluruh kegagalan autentikasi mengembalikan [Problem Details](../../../05-lampiran/glosarium.md#problem-details) (`401`) tanpa membocorkan detail internal stack trace.

> [!WARNING]
> **Jebakan:** Mengandalkan header mentah seperti `X-User-Id` dari client di lingkungan produksi (yang hanya boleh dipakai sementara di Milestone M1) membuka celah pemalsuan identitas total. Selalu ambil identitas `sub`, `role`, dan `branchCode` dari JWT yang sudah diverifikasi signature-nya.

---

## Praktik

Folder [`kode/`](kode/README.md) berisi proyek Spring Boot 4.2.0 / Java 25 (`bank-auth`) yang mandiri (tanpa Keycloak eksternal saat CI) untuk mempraktikkan mekanisme inti autentikasi:

- `PasswordHasher`: hashing password dengan salt acak (`PBKDF2WithHmacSHA256`) dan verifikasi constant-time `MessageDigest.isEqual`.
- `JwtTokenService`: penerbitan & verifikasi JWT HS256 dengan `Clock` yang dapat disuntikkan (TTL 15 menit) serta rotasi refresh token dengan reuse detection yang mencabut seluruh keluarga token.
- `AuthFilter` (`OncePerRequestFilter`): melindungi `/api/v1/**` (kecuali `/api/v1/auth/login` dan `/api/v1/auth/refresh`) dan mengembalikan `ProblemDetail` (`401`).
- `AuthController`: `POST /api/v1/auth/login`, `POST /api/v1/auth/refresh`, `GET /api/v1/auth/me`.

```powershell
cd kode\bank-auth
.\mvnw.cmd test
```

---

## Konvensi & best practice production

- **Fail closed pada `SecurityFilterChain`:** tutup semua endpoint dengan `.anyRequest().authenticated()` dan hanya buka `/actuator/health` atau `/api/v1/auth/login` secara eksplisit.
- **Jangan simpan `sub` di body request:** selalu baca identitas pembuat transaksi (maker) dan penyetuju (checker) dari principal JWT.
- **Suntikkan `java.time.Clock`:** agar pengujian kedaluwarsa access token 15 menit berjalan deterministik di JUnit 5.

---

## Kesalahan umum (anti-pattern)

| Kesalahan | Dampak | Perbaikan |
|---|---|---|
| Memakai `MessageDigest` atau `String.equals` untuk membandingkan secret/hash | Rentan timing attack | Gunakan `MessageDigest.isEqual` atau `PasswordEncoder.matches` |
| Tidak mencabut keluarga refresh token saat terjadi pemakaian ulang | Token curian tetap dapat dipakai hingga kedaluwarsa | Deteksi reuse per `familyId` dan cabut seluruh rantai |
| Membaca `branchCode` atau `role` dari query/header bebas | Teller bisa menyamar menjadi supervisor cabang lain | Ekstrak `role` dan `branchCode` hanya dari klaim JWT terverifikasi |

---

## Di dunia nyata

Pada **Bank Kenari (PT Bank Kenari Nusantara)**, setiap teller dan supervisor login melalui Keycloak dengan wajib MFA (TOTP) sebelum membuka aplikasi cabang. Backend Core Banking bertindak sebagai OAuth2 Resource Server stateless yang memverifikasi JWT setiap request, mengekstrak `sub`, `role`, dan `branchCode` (`901` atau `902`), serta menolak token yang sudah kedaluwarsa dengan `401 ProblemDetail`.

---

## Latihan

1. **Latihan 1 (`solusi/latihan-1/`):** Implementasikan `PasswordHashVerifier` memakai `PBKDF2WithHmacSHA256` + `MessageDigest.isEqual`.
2. **Latihan 2 (`solusi/latihan-2/`):** Bangun `JwtExpiryChecker` dengan `java.time.Clock` untuk menguji masa berlaku token 15 menit.
3. **Latihan 3 (`solusi/latihan-3/`):** Rancang `KeycloakRoleMapper` untuk mengekstrak role `TELLER`/`SUPERVISOR` dan `branchCode` dari peta klaim JWT.
4. **Latihan 4 (`solusi/latihan-4/`):** Implementasikan `TotpStepValidator` (simulasi jendela langkah waktu 30 detik RFC 6238) untuk verifikasi MFA.

---

## Ringkasan dan Referensi resmi

- **`SecurityFilterChain` + stateless JWT** mengamankan seluruh endpoint sebelum mencapai controller.
- **`OAuth2 Resource Server` (Keycloak)** memisahkan manajemen identitas/MFA dari logic inti perbankan.
- Referensi resmi:
  - [Spring Security Reference: Servlet Architecture](https://docs.spring.io/spring-security/reference/servlet/architecture.html)
  - [Spring Security: OAuth 2.0 Resource Server JWT](https://docs.spring.io/spring-security/reference/servlet/oauth2/resource-server/jwt.html)
  - [RFC 6238: TOTP](https://datatracker.ietf.org/doc/html/rfc6238)

---

## Checkpoint capstone

- [x] Filter autentikasi JWT stateless, ekstraksi klaim `sub`/`role`/`branchCode`, rotasi refresh token, dan kesiapan OAuth2 Resource Server Keycloak telah diterapkan pada [Capstone Mini Core Banking Milestone M2](../../capstone-core-banking/README.md).

---

← [25 · Data access 3: transaksi, concurrency & idempotency](../../bagian-2-fondasi-framework/25-data-access-transaksi-concurrency-dan-idempotency/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) · [27 · Authorization](../27-authorization/README.md) →
