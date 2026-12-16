# Modul 26 · Authentication

> **Track:** NestJS (TypeScript) · **Bagian III:** Production-ready · **Estimasi:** ±7 jam · **Prasyarat:** Modul 22 & 25 (Request pipeline, middleware, transaksi)

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Mengamankan kredensial pengguna dengan password hashing modern ([Argon2id](../../../05-lampiran/glosarium.md#argon2id) atau `scrypt`) dan perbandingan constant-time.
2. Membangun strategi autentikasi Passport (Local & [JWT](../../../05-lampiran/glosarium.md#jwt)) serta guard autentikasi global yang dipadukan dengan dekorator `@Public()`.
3. Menerapkan access token berumur pendek (15 menit) dan refresh token rotation (14 hari) dengan deteksi pemakaian ulang (*reuse detection*) yang mencabut seluruh keluarga token.
4. Menyertakan klaim `tenantId` aktif di dalam token dan menyediakan endpoint pemilihan/perpindahan tenant secara aman.
5. Memahami alur integrasi [OAuth 2.0](../../../05-lampiran/glosarium.md#oauth-2-0) social login dan [OIDC](../../../05-lampiran/glosarium.md#oidc) (seperti Keycloak) untuk akun platform admin.

---

## Konsep

### 1. Password Hashing & Strategi Passport

Jangan pernah menyimpan password dalam bentuk teks biasa maupun hash cepat seperti SHA-256. Di production Node.js/NestJS, gunakan **Argon2id** (via package `argon2`) atau `scrypt` bawaan `node:crypto` dengan salt acak per pengguna dan perbandingan `timingSafeEqual` untuk mencegah timing attack.

Di NestJS, `@nestjs/passport` membungkus verifikasi kredensial ke dalam `PassportStrategy` (misalnya `LocalStrategy` saat login dan `JwtStrategy` untuk memvalidasi Bearer token di setiap request).

### 2. Access Token, Refresh Token Rotation & Reuse Detection

```mermaid
sequenceDiagram
    participant C as Client
    participant A as AntreRapi API
    participant S as RefreshTokenStore

    C->>A: POST /v1/auth/login (email, password)
    A->>S: Simpan familyId + tokenHash (RT1)
    A-->>C: accessToken (15m) + refreshToken (RT1, 14d)

    C->>A: POST /v1/auth/refresh (RT1)
    A->>S: Tandai RT1 terpakai, terbitkan RT2 dalam familyId sama
    A-->>C: accessToken baru + RT2

    Note over C,S: Jika attacker/client mengirim ulang RT1 yang sudah terpakai
    C->>A: POST /v1/auth/refresh (RT1)
    A->>S: Deteksi reuse -> REVOKE seluruh familyId
    A-->>C: 401 Unauthorized (RFC 9457)
```

Access token berumur singkat (15 menit) dikirim di header `Authorization: Bearer <token>`. Jika bocor, dampaknya terbatas. Refresh token berumur panjang (14 hari) bersifat sekali pakai (*one-time use*): setiap pembaruan menerbitkan refresh token baru dalam keluarga (*family*) yang sama dan menandai token lama sudah dipakai. Apabila token lama dipakai ulang, sistem langsung mencabut seluruh keluarga token tersebut karena indikasi kuat token telah dicuri.

### 3. Guard Global, `@Public()`, dan Multi-Tenant Claim

Daftarkan `AuthGuard` secara global lewat `APP_GUARD` agar seluruh endpoint terlindungi secara default (*secure by default*). Endpoint seperti `POST /v1/auth/login`, `POST /v1/auth/refresh`, atau widget publik diberi penanda `@Public()` menggunakan `SetMetadata`.

Untuk aplikasi SaaS multi-tenant seperti AntreRapi, satu pengguna (`User`) bisa menjadi `OWNER` di `salon-melati` dan `STAFF` di `barber-jaya`. Karena itu, JWT membawa klaim `tenantId` aktif dan `role`. Saat pengguna berpindah tenant lewat `POST /v1/auth/switch-tenant`, server memverifikasi keanggotaan di tenant tujuan lalu menerbitkan pasangan token baru.

> [!IMPORTANT]
> **Di production:** Gunakan **Argon2id** (`argon2` npm package) untuk password hashing, tanda tangani JWT dengan algoritma asimetris (`RS256`/`EdDSA`) atau secret acak minimal 256-bit dari Secret Manager, dan kirim refresh token lewat cookie `HttpOnly; Secure; SameSite=Lax` untuk aplikasi web atau simpan terenkripsi di client mobile. Untuk integrasi social login OAuth 2.0 dan Keycloak OIDC (realm terpisah untuk platform admin), validasi `state`, `nonce`, dan PKCE di server.

> [!WARNING]
> **Jebakan:** Menyimpan daftar tenant di body request tanpa memverifikasi keanggotaan saat perpindahan tenant membuat attacker bisa memalsukan `tenantId` milik usaha lain. Selalu verifikasi tabel `Membership` di server sebelum menandatangani token baru, dan kembalikan error berformat [Problem Details](../../../05-lampiran/glosarium.md#problem-details) (`401` atau `403`).

---

## Praktik

Folder [`kode/`](kode/README.md) berisi proyek NestJS 12 (`antrerapi-auth`) yang mandiri (tanpa ketergantungan database/Redis eksternal saat pengujian) menggunakan `node:crypto` (`scryptSync`, `timingSafeEqual`, HMAC-SHA256 JWT) dan store in-memory, lengkap dengan:

- `PasswordHasher`: hashing password dengan salt acak + verifikasi constant-time.
- `TokenService`: penandatanganan & verifikasi access token (15 menit) serta refresh token rotation (14 hari) dengan reuse detection.
- `Public` decorator & `AuthGuard` global (`APP_GUARD`) yang mengembalikan RFC 9457 `401`.
- `AuthController`: `POST /v1/auth/login`, `POST /v1/auth/refresh`, `POST /v1/auth/switch-tenant`, dan `GET /v1/auth/me`.

```powershell
cd kode\antrerapi-auth
pnpm install
pnpm run build
pnpm run typecheck
pnpm test
```

---

## Konvensi & best practice production

- **Secure by default dengan `APP_GUARD`:** lebih aman mengecualikan endpoint publik secara eksplisit dengan `@Public()` daripada lupa memasang `@UseGuards(JwtAuthGuard)` di satu controller baru.
- **Jangan pernah menyimpan password hash atau refresh token mentah di log:** selalu redaksi field `password`, `refreshToken`, dan header `Authorization`.
- **Clock yang dapat di-inject:** gunakan token provider `CLOCK` agar pengujian kedaluwarsa token 15 menit berjalan deterministik tanpa menunggu waktu nyata.
- **Pisahkan realm OIDC platform admin:** di AntreRapi, tenant login memakai akun aplikasi/Google OAuth 2.0, sedangkan operator platform admin masuk melalui realm Keycloak OIDC terpisah.

---

## Kesalahan umum (anti-pattern)

| Kesalahan | Dampak | Perbaikan |
|---|---|---|
| Memakai `===` saat membandingkan hash/signature | Rentan timing attack | Gunakan `crypto.timingSafeEqual` |
| Tidak merotasi refresh token | Token curian berlaku penuh selama 14 hari | Terapkan rotation + reuse detection per `familyId` |
| Memasang guard hanya per controller | Endpoint baru rentan terbuka tanpa autentikasi | Daftarkan `AuthGuard` lewat `APP_GUARD` + `@Public()` |
| Memercayai `X-Tenant-Slug` tanpa mencocokkan dengan klaim `tenantId` JWT | Pengguna bisa melompat ke data tenant lain | Verifikasi kecocokan `token.tenantId` dan keanggotaan |

---

## Di dunia nyata

Pada **AntreRapi (PT Antre Rapi Nusantara)**, pemilik cabang kecantikan sering memiliki dua usaha sekaligus (misalnya `salon-melati` dan `barber-jaya`). Setelah login dengan email dan password yang di-hash Argon2id, ia mendapat access token 15 menit yang terikat pada satu `tenantId` aktif. Ketika berpindah cabang di dashboard, aplikasi memanggil `switch-tenant` agar server memvalidasi keanggotaan dan menerbitkan token baru yang sesuai hak aksesnya di cabang tujuan.

---

## Latihan

1. **Latihan 1 (`solusi/latihan-1/`):** Implementasikan fungsi `hashPassword` dan `verifyPassword` berbasis `scryptSync` + `timingSafeEqual`.
2. **Latihan 2 (`solusi/latihan-2/`):** Bangun signer & verifier JWT HS256 dengan `CLOCK` yang dapat disuntikkan untuk menguji kedaluwarsa 15 menit.
3. **Latihan 3 (`solusi/latihan-3/`):** Implementasikan `RefreshFamilyStore` yang melakukan rotasi sekali pakai dan mencabut seluruh keluarga token saat reuse terdeteksi.
4. **Latihan 4 (`solusi/latihan-4/`):** Buat fungsi `switchTenantClaim` yang memvalidasi keanggotaan pengguna pada tenant tujuan sebelum menerbitkan klaim token baru.

---

## Ringkasan dan Referensi resmi

- **Argon2id / scrypt** melindungi kredensial saat terjadi kebocoran data; selalu gunakan salt per pengguna dan constant-time comparison.
- **Global `APP_GUARD` + `@Public()`** menjaga seluruh route tetap terlindungi secara bawaan.
- **Refresh token rotation dengan reuse detection** memutus rantai pencurian token secara otomatis.
- Referensi resmi:
  - [NestJS Docs: Authentication](https://docs.nestjs.com/security/authentication)
  - [RFC 7519: JSON Web Token (JWT)](https://datatracker.ietf.org/doc/html/rfc7519)
  - [OWASP Authentication Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html)

---

## Checkpoint capstone

- [x] Password hashing Argon2id/scrypt, access token 15 menit, refresh token rotation 14 hari dengan reuse detection, guard global `@Public()`, serta pemilihan `tenantId` pada token telah diimplementasikan pada [Capstone SaaS Booking Multi-tenant Milestone M2](../../capstone-saas-booking/README.md).

---

← [25 · Data access 3: transaksi, concurrency & idempotency](../../bagian-2-fondasi-framework/25-data-access-transaksi-concurrency-dan-idempotency/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) · [27 · Authorization](../27-authorization/README.md) →
