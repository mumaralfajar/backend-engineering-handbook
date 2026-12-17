# P07 · Security & testing

> **Bagian:** 04 · Perbandingan · **Estimasi:** ±2 jam · **Prasyarat:** Minimal menyelesaikan Bagian III di minimal dua track.

Security dan testing di backend modern adalah dua sisi mata uang yang sama: kontrol akses, proteksi OWASP API Security, dan integrasi eksternal baru bisa dipercaya jika diuji secara otomatis di atas dependensi yang menyerupai production. Modul ini membandingkan arsitektur keamanan dan ergonomi testing pada ASP.NET Core, Spring Boot, dan NestJS.

---

## 1. Perbandingan arsitektur authentication dan authorization

1. **ASP.NET Core 10:**
   Authentication dan Authorization adalah warga kelas satu di SDK Microsoft. Anda mengonfigurasi scheme (JWT Bearer / Cookie / Entra ID) via `AddAuthentication()`, lalu memodelkan aturan akses dengan **Policy-based Authorization** dan **Resource-based Authorization** (`IAuthorizationHandler<TRequirement, TResource>`). Untuk kebutuhan enkripsi token/cookie internal, Data Protection API mengelola rotasi kunci secara terstruktur.

2. **Spring Boot 4.2 (Spring Security):**
   Spring Security bekerja melalui `SecurityFilterChain` sebelum request menyentuh `DispatcherServlet`. Untuk microservice API modern, pola standarnya adalah stateless **OAuth2 Resource Server** (`oauth2ResourceServer(oauth -> oauth.jwt(...))`) dipadukan dengan Method Security (`@EnableMethodSecurity` + `@PreAuthorize`). Keunggulannya adalah perlindungan default yang sangat agresif (deny-by-default, CSRF, security headers, CORS ketat).

3. **NestJS 12:**
   NestJS tidak menyertakan engine security tunggal seperti Spring Security—ia mengomposisikan ekosistem Node.js ke dalam Guard pipeline: Passport (`@nestjs/passport`) atau verifikasi JWKS langsung via `jose` untuk JWT, **CASL** (`@casl/ability`) untuk RBAC/ABAC berbasis resource, **Helmet** untuk HTTP security headers, dan `@nestjs/throttler` untuk rate limiting. Fleksibilitasnya tinggi, tetapi tim harus disiplin memastikan seluruh endpoint privat dilindungi Guard global (pola deny-by-default dengan decorator `@Public()` sebagai opt-out eksplisit).

```mermaid
flowchart LR
    subgraph SEC["Lapisan Pertahanan Ekuivalen"]
        L1["1. Headers & Rate Limit (Kestrel+RateLimiter / SecurityFilterChain / Helmet+Throttler)"]
        L1 --> L2["2. JWT & JWKS Verification (JwtBearer / OAuth2ResourceServer / JwtAuthGuard)"]
        L2 --> L3["3. Resource-level AuthZ (IAuthorizationHandler / @PreAuthorize / CASL Guard)"]
        L3 --> L4["4. DB Isolation (Global Query Filter / Hibernate Filter / PostgreSQL RLS)"]
    end
```

---

## 2. Peta mitigasi OWASP API Security di ketiga capstone

| Risiko OWASP API | ASP.NET Core (Mini ERP) | Spring Boot (Core Banking) | NestJS (AntreRapi SaaS) |
|---|---|---|---|
| **API1: BOLA / IDOR** | `IAuthorizationHandler` + `PlantId` check | `@PreAuthorize` + kepemilikan `accountId` di service | CASL `PoliciesGuard` + PostgreSQL RLS `tenant_id` |
| **API3: Mass Assignment** | Record DTO terpisah dari EF Entity | Immutable Java `record` DTO ke service | `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true })` |
| **API4: Unrestricted Resource** | `AddRateLimiter` + pagination max size | Bucket4j / Resilience4j + `Pageable` cap | `ThrottlerGuard` + pagination `take` limit |
| **API7: SSRF** | Validasi URL webhook + block private CIDR | `InetAddress` private-range check sebelum `RestClient` | Allowlist host + DNS/IP private check sebelum `fetch` |
| **API8: Security Misconfig** | Problem Details aman tanpa stack trace prod | `server.error.include-stacktrace=never` | `ExceptionFilter` menyembunyikan detail error 500 |

---

## 3. Perbandingan piramida dan ergonomi testing

| Aspek Testing | ASP.NET Core 10 | Spring Boot 4.2 | NestJS 12 |
|---|---|---|---|
| **Test Runner Utama** | xUnit / TUnit / NUnit | JUnit 5 + AssertJ | Vitest / Jest |
| **Mocking Framework** | NSubstitute / Moq / Fake manual | Mockito | Vitest `vi.fn()` / Jest mocks |
| **In-Memory HTTP Test** | `WebApplicationFactory<Program>` (`HttpClient`) | `MockMvc` / `TestRestTemplate` / `WebTestClient` | `Test.createTestingModule()` + Supertest |
| **Database Integration** | `Testcontainers.PostgreSql` + Respawn | `@ServiceConnection` Testcontainers | `@testcontainers/postgresql` / Docker DB uji |
| **Arsitektur & Boundary Test** | NetArchTest | ArchUnit | ESLint boundary rules / dependency-cruiser |
| **Kecepatan Eksekusi Suite** | Sangat cepat (compile C# + parallel test) | Sedang (context caching `@SpringBootTest` krusial) | Cepat di Vitest (hati-hati overhead DI NestJS besar) |

> [!IMPORTANT]
> **Di production:** Terapkan pola deny-by-default di ketiga framework: di ASP.NET Core lewat `FallbackPolicy`, di Spring Security lewat `.anyRequest().authenticated()`, dan di NestJS lewat `APP_GUARD` global dengan opt-out `@Public()`.

> [!WARNING]
> **Jebakan:** Mengandalkan database in-memory (EF Core InMemory / SQLite / H2) untuk integration test. Banyak fitur penting di handbook ini—seperti PostgreSQL Row-Level Security (RLS), `SELECT ... FOR UPDATE`, constraint `EXCLUDE USING gist`, dan tipe JSONB—berperilaku berbeda atau bahkan tidak ada di database in-memory sehingga bug lolos ke production.

---

## Latihan analisis

1. Bandingkan dokumen audit keamanan pada ketiga capstone M5:
   - [M5 Hardening & Pentest Mini ERP](../../01-aspnet-core/capstone-erp-manufaktur/README.md)
   - [M5 Threat Model Core Banking](../../02-spring-boot/capstone-core-banking/README.md)
   - [M5 OWASP & DPIA AntreRapi](../../03-nestjs/capstone-saas-booking/README.md)
2. Pilih satu skenario tes keamanan (misalnya BOLA lintas tenant atau replay webhook HMAC), lalu bandingkan bagaimana skenario itu diuji di `MiniErpM5Tests.cs`, `CoreBankingM5Test.java`, dan `saas-booking-m5.spec.ts`.

---

## Ringkasan

- ASP.NET Core dan Spring Security menyediakan model keamanan terintegrasi sejak dari core framework, sementara NestJS mengomposisikan Guard, Passport/jose, CASL, Helmet, dan Throttler.
- Di ketiga stack, integration test terbaik memakai server HTTP in-process (`WebApplicationFactory`, `MockMvc`, Supertest) yang terhubung ke database nyata via Testcontainers.
- Jangan pernah mengganti database production-like dengan in-memory DB palsu saat menguji lock, concurrency, atau RLS.

---

← [P06 · Model concurrency: async/await vs virtual threads vs event loop](../P06-model-concurrency/README.md) · [Perbandingan](../README.md) · [Silabus](../../SILABUS.md) · [P08 · Performa & footprint (benchmark sendiri)](../P08-performa-dan-footprint/README.md) →
