# Daftar referensi resmi & bacaan lanjutan

> **Bagian:** 05 · Lampiran · Kurasi dokumentasi resmi, RFC, standar keamanan, dan bacaan lanjutan untuk pendalaman pasca-handbook.

← [Lampiran](README.md) · [Silabus](../SILABUS.md)

---

## 1. Fondasi arsitektur web, API, dan keamanan

- **HTTP Semantics (RFC 9110):** https://www.rfc-editor.org/rfc/rfc9110 — rujukan resmi status code, idempotency, caching header, dan content negotiation.
- **Problem Details for HTTP APIs (RFC 9457):** https://www.rfc-editor.org/rfc/rfc9457 — standar format respons error API yang dipakai di seluruh track handbook ini.
- **OWASP API Security Top 10:** https://owasp.org/API-Security/ — daftar risiko keamanan API paling kritikal (BOLA, Broken Auth, Mass Assignment, SSRF) beserta mitigasinya.
- **The Twelve-Factor App:** https://12factor.net/ — prinsip aplikasi cloud-native (konfigurasi via environment, stateless process, log sebagai event stream).
- **Martin Kleppmann — Designing Data-Intensive Applications (O'Reilly):** buku rujukan utama untuk konsistensi transaksi, replikasi, partisi, batch vs stream processing, dan sistem terdistribusi.

---

## 2. Track ASP.NET Core 10 & .NET 10

- **Dokumentasi Resmi ASP.NET Core:** https://learn.microsoft.com/aspnet/core/ — referensi Minimal API, Middleware, Identity, Rate Limiting, dan Native AOT.
- **Entity Framework Core 10:** https://learn.microsoft.com/ef/core/ — panduan Fluent API, Migrations, Change Tracker, `AsNoTracking`, dan optimasi query.
- **.NET Aspire:** https://learn.microsoft.com/dotnet/aspire/ — orkestrasi lokal, service discovery, dan dashboard OpenTelemetry untuk aplikasi .NET.
- **Andrew Lock — .NET Escapades (Blog):** https://andrewlock.net/ — pembahasan mendalam internal Kestrel, DI, konfigurasi, dan source generator.

---

## 3. Track Spring Boot 4.2 & Java 25

- **Dokumentasi Resmi Spring Boot:** https://docs.spring.io/spring-boot/ — referensi auto-configuration, Actuator, Docker Compose integration, dan observability.
- **Spring Security Reference:** https://docs.spring.io/spring-security/reference/ — panduan `SecurityFilterChain`, OAuth2 Resource Server, dan Method Security.
- **Java 25 & Virtual Threads (OpenJDK JEP):** https://openjdk.org/jeps/444 dan https://openjdk.org/jeps/491 — spesifikasi Virtual Threads dan penghapusan pinning pada `synchronized`.
- **Vlad Mihalcea — High-Performance Java Persistence:** https://vladmihalcea.com/ — sumber terbaik memahami internal Hibernate, HikariCP, N+1, locking, dan batching.

---

## 4. Track NestJS 12, TypeScript 7, Node.js 24 & Prisma 7

- **Dokumentasi Resmi NestJS:** https://docs.nestjs.com/ — referensi Modules, Guards, Interceptors, Pipes, Microservices, dan Testing.
- **Dokumentasi Resmi Prisma:** https://www.prisma.io/docs — referensi `schema.prisma`, Prisma Migrate, `$transaction`, dan PostgreSQL adapter.
- **Node.js Official Docs (Async Hooks & Worker Threads):** https://nodejs.org/api/ — referensi `AsyncLocalStorage`, `worker_threads`, dan `node:crypto`.
- **Fastify Documentation:** https://fastify.dev/docs/latest/ — adapter HTTP berkecepatan tinggi yang direkomendasikan untuk workload NestJS padat JSON.

---

## 5. Database, messaging, observability & load testing

- **PostgreSQL Official Documentation:** https://www.postgresql.org/docs/ — rujukan MVCC, Row-Level Security (RLS), `EXPLAIN ANALYZE`, indexing (B-Tree, GIN, GiST), dan advisory lock.
- **Use The Index, Luke:** https://use-the-index-luke.com/ — panduan praktis membaca execution plan dan merancang index SQL yang tepat.
- **Redis Documentation:** https://redis.io/docs/ — rujukan struktur data, TTL, Lua scripting, rate limiting, dan pola caching.
- **Apache Kafka & RabbitMQ Docs:** https://kafka.apache.org/documentation/ dan https://www.rabbitmq.com/docs — perbandingan log-based event streaming vs smart broker AMQP.
- **OpenTelemetry Documentation:** https://opentelemetry.io/docs/ — standar traces, metrics, dan logs lintas bahasa.
- **Grafana k6 Documentation:** https://grafana.com/docs/k6/latest/ — referensi penulisan skrip load test, threshold, dan interpretasi p95/p99.

---

## 6. Regulasi, standar, dan ekosistem teknis Indonesia

- **SNAP BI (Standar Nasional Open API Pembayaran):** https://apidevportal.aspi-indonesia.or.id/ — spesifikasi resmi tanda tangan digital, timestamp ISO 8601, dan kontrak API pembayaran Bank Indonesia / ASPI.
- **SATUSEHAT FHIR Kemenkes RI:** https://satusehat.kemkes.go.id/platform/docs/id/ — panduan profil FHIR R4 Indonesia untuk integrasi data rekam medis elektronik.
- **UU Pelindungan Data Pribadi (UU No. 27 Tahun 2022):** rujukan klasifikasi data pribadi umum vs spesifik, dasar pemrosesan, retensi, dan hak penghapusan data (DPIA).

> [!IMPORTANT]
> **Di production:** Jadikan dokumentasi resmi versi mayor yang Anda pakai (bukan blog lama dari 5 tahun lalu) sebagai sumber kebenaran utama, terutama untuk konfigurasi security default, perilaku connection pool, dan API lifecycle.

> [!WARNING]
> **Jebakan:** Menyalin cuplikan kode dari blog atau forum tanpa mengecek versi framework-nya—banyak contoh Spring Security 5 (`WebSecurityConfigurerAdapter`), .NET 6 (`Startup.cs`), atau Prisma lama sudah deprecated dan tidak aman dipakai di versi modern.

---

← [Lampiran](README.md) · [Silabus](../SILABUS.md)
