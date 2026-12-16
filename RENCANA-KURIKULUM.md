# Rencana Kurikulum: Backend Engineering dengan ASP.NET Core, Spring Boot & NestJS

> **Status:** Disetujui 8 Desember 2026 (perubahan sesudahnya dicatat di callout "Perubahan sejak rencana disusun") · Rencana v1.0

---

## 1. Ringkasan keputusan

| Aspek | Keputusan |
|---|---|
| Tujuan | Belajar mandiri (refresh dari nol), dengan penekanan pada konvensi, best practice production, dan arsitektur |
| Titik awal | Pemula total: **setiap track** mengajarkan bahasanya dari nol dan bisa dimulai dari mana saja |
| Struktur | Fondasi bersama → 3 track terpisah dengan urutan modul sejajar → modul perbandingan |
| Format | Markdown per modul + project kode yang bisa di-run, lengkap dengan solusi latihan |
| Studi kasus | Berbeda per track, sesuai profil industrinya (core banking · ERP manufaktur · SaaS multi-tenant) |
| Stack | Disesuaikan dengan industri tiap track (database, broker, cloud) |
| Integrasi tambahan | Microservices lanjutan, cloud deployment, layanan lokal Indonesia, AI/LLM |
| Bahasa penulisan | Bahasa Indonesia; istilah teknis tetap bahasa Inggris (dependency injection, middleware, endpoint, dsb.) |

---

## 2. Catatan atas pemetaan industri

Pemetaan Anda sudah tepat secara garis besar. Ada beberapa nuansa yang akan dimasukkan ke materi.

### Spring Boot (Java): perbankan, telco, BUMN, e-commerce skala besar
Pemetaan ini tepat, dengan catatan berikut:
- Di bank besar, **core banking inti biasanya produk vendor** (mis. Temenos, Oracle FLEXCUBE, Finacle). Developer Spring Boot lebih sering membangun layanan *di sekeliling* core: backend mobile/internet banking, payment hub, Open API (SNAP BI), loan origination, dan middleware pengganti ESB. Capstone "core banking mini" tetap relevan untuk memahami konsep dasarnya (ledger, posting, EOD), dan materi akan menjelaskan posisi layanan-layanan sekitar tersebut.
- Untuk e-commerce dan unicorn skala raksasa di Indonesia, Java memang kuat, tapi **Go juga banyak dipakai** untuk layanan high-throughput.
- Banyak bank menjalankan sistemnya di **data center/private cloud** (Kubernetes/OpenShift on-premise) karena ketentuan OJK soal penempatan sistem dan data. Karena itu track ini membahas Kubernetes on-prem selain AWS.

### ASP.NET Core (C#): korporasi Microsoft-centric, asuransi, multifinance, manufaktur, kesehatan
Pemetaan ini juga tepat, dengan catatan berikut:
- ASP.NET Core **cross-platform dan open source** sejak 2016, berjalan di Linux container, dan konsisten berada di jajaran atas benchmark TechEmpower. Anggapan bahwa .NET itu "Windows-only" sudah usang.
- Di industri ini banyak sistem lama berbasis **.NET Framework** (WebForms, WCF, ASMX). Migrasi ke .NET modern adalah pekerjaan yang sering dijumpai, jadi ada modul khusus modernisasi legacy.
- Bank dan instansi pemerintah juga ada yang memakai .NET. Pembagian industri di atas adalah kecenderungan pasar, bukan aturan.

### NestJS (TypeScript): startup, SaaS, agensi digital, software house
Pemetaan ini tepat, dengan catatan berikut:
- Korporasi besar juga memakai NestJS sebagai **BFF (Backend for Frontend)** dan layanan integrasi ringan.
- Node.js unggul untuk beban **I/O-bound** (API, real-time), tetapi lemah untuk beban **CPU-bound** berat. Materi membahas worker threads dan kapan beban seperti itu sebaiknya dipindahkan ke layanan lain.

---

## 3. Versi baseline (dicek 8 Desember 2026)

Prinsipnya, runtime memakai versi **LTS** sesuai praktik production. Fitur dari versi yang lebih baru dibahas dalam kotak *"Yang baru di versi berikutnya"*. Versi persis akan dicek ulang di awal setiap fase penulisan.

| | ASP.NET Core | Spring Boot | NestJS |
|---|---|---|---|
| Runtime | **.NET 10 LTS** (.NET 11 STS rilis Nov 2026 → sisipan) | **Java 25 LTS** (Java 27 non-LTS → sisipan) | **Node.js 26 LTS** |
| Bahasa | C# 14 | Java 25 | TypeScript (versi stabil terbaru) |
| Framework | ASP.NET Core 10 | Spring Boot 4.x (Spring Framework 7) | NestJS 12 (ESM, Standard Schema, Vitest) |
| Build / package | dotnet CLI, NuGet | Maven (Gradle sebagai pembanding) | pnpm |
| IDE | VS Code + C# Dev Kit / Rider / Visual Studio | IntelliJ IDEA / VS Code | VS Code / WebStorm |

---

## 4. Stack per track (sesuai industri)

| Aspek | ASP.NET Core · ERP manufaktur | Spring Boot · Core banking | NestJS · SaaS multi-tenant |
|---|---|---|---|
| Web API | Controllers + Minimal APIs | Spring MVC + virtual threads (WebFlux sebagai topik khusus) | NestJS (Express; Fastify adapter) |
| Database utama | SQL Server | PostgreSQL (+ catatan Oracle: sequence, PL/SQL, Oracle Database Free) | PostgreSQL (+ Row-Level Security) & MongoDB |
| Data access | EF Core 10, Dapper | Spring Data JPA (Hibernate), JdbcClient, Flyway | Prisma 7 (utama), TypeORM (pembanding) |
| Cache | Redis, HybridCache | Redis, Spring Cache | Redis |
| Messaging | Azure Service Bus & RabbitMQ | Apache Kafka (+ Debezium CDC), RabbitMQ | BullMQ, NATS/RabbitMQ (Nest microservices transport) |
| Background / batch | BackgroundService, Hangfire / Quartz.NET | Spring Batch, `@Scheduled` + ShedLock | BullMQ, `@nestjs/schedule` |
| Auth | ASP.NET Core Identity, JWT, Microsoft Entra ID (SSO), Keycloak | Spring Security, OAuth2 Resource Server, Keycloak, mTLS | Passport/JWT, Keycloak, CASL |
| HTTP client & resilience | HttpClientFactory, Microsoft.Extensions.Http.Resilience (Polly) | RestClient, HTTP Interface, Resilience4j / resilience bawaan Spring Framework 7 | fetch / `@nestjs/axios`, cockatiel |
| Real-time | SignalR | WebSocket/STOMP, SSE | Socket.IO gateway + Redis adapter, SSE |
| GraphQL | Hot Chocolate | Spring for GraphQL | `@nestjs/graphql` (code-first) |
| gRPC & gateway | Grpc.AspNetCore, YARP | Spring gRPC, Spring Cloud Gateway | Nest microservices gRPC, gateway ringan |
| Testing | xUnit, WebApplicationFactory, Testcontainers, NSubstitute | JUnit, Mockito, AssertJ, Testcontainers, ArchUnit | Vitest, Supertest, Testcontainers |
| Observability | OpenTelemetry, Serilog, Aspire Dashboard | Micrometer + OpenTelemetry, Actuator | OpenTelemetry, Pino |
| Local dev | Aspire 13 | Docker Compose + Testcontainers | Docker Compose |
| Cloud | **Azure** (Container Apps, Azure SQL, Service Bus, Key Vault; azd/Bicep) | **AWS** (EKS, RDS, MSK, Secrets Manager; Terraform) + Kubernetes on-prem | **GCP** (Cloud Run, Cloud SQL, Pub/Sub, Secret Manager; Terraform) + serverless |
| AI/LLM | Microsoft.Extensions.AI, Microsoft Agent Framework 1.0 | Spring AI 2.0 | Vercel AI SDK / LangChain.js |
| Integrasi lokal | Coretax/e-Faktur (simulasi), SATUSEHAT FHIR (mini-lab kesehatan) | SNAP BI, QRIS, BI-FAST (simulasi), ISO 8583 | Midtrans/Xendit, WhatsApp Business Platform |
| Legacy | .NET Framework → .NET 10, CoreWCF, strangler fig dengan YARP | SOAP, ISO 8583 (jPOS), SFTP batch (Spring Integration) | Migrasi Express/JS → NestJS/TS |

**Infrastruktur bersama** (satu `docker-compose` dengan profile): PostgreSQL, SQL Server, MongoDB, Redis, RabbitMQ, Kafka (KRaft), Keycloak, MinIO, Mailpit, OpenTelemetry Collector, Prometheus, Grafana, Loki, Tempo.

> **Perubahan sejak rencana disusun (Fase 0).** Implementasi di [infra/docker-compose.yml](infra/docker-compose.yml) menyimpang dari daftar di atas: MinIO diganti SeaweedFS (alasannya di [infra/README.md](infra/README.md#object-storage-s3-kenapa-seaweedfs-bukan-minio)); observability memakai satu image `grafana/otel-lgtm` (Collector, Prometheus, Loki, Tempo, Grafana); NATS, Azurite, Kafka UI, dan Aspire Dashboard ditambahkan. Perubahan ini telah disetujui pada review Fase 0 (8 Desember 2026).

> **Catatan lisensi.** Beberapa library .NET populer berubah ke lisensi komersial (mis. MediatR, AutoMapper, MassTransit v9, FluentAssertions v8). Jalur utama materi memakai alternatif open source atau implementasi sendiri; library tersebut dibahas sebagai catatan. Status lisensinya dicek ulang saat penulisan.

---

## 5. Struktur repository

```
backend-engineering-handbook/
├── README.md                     # cara memakai materi, roadmap, prasyarat
├── SILABUS.md                    # daftar lengkap modul + estimasi waktu
├── infra/                        # docker-compose bersama (DB, broker, Keycloak, observability)
├── 00-fondasi/                   # konsep lintas bahasa (10 modul)
│   └── F01-cara-kerja-komputer-dan-program/README.md
├── 01-aspnet-core/
│   ├── README.md                 # peta track + profil industri
│   ├── bagian-1-bahasa-csharp/
│   │   └── 01-persiapan-dan-program-pertama/
│   │       ├── README.md         # materi
│   │       ├── kode/             # contoh yang bisa di-run
│   │       └── solusi/           # solusi latihan
│   ├── bagian-2-fondasi-framework/
│   ├── ...
│   └── capstone-erp-manufaktur/
├── 02-spring-boot/               # struktur sejajar → capstone-core-banking/
├── 03-nestjs/                    # struktur sejajar → capstone-saas-booking/
├── 04-perbandingan/
└── 05-lampiran/                  # glosarium, cheat sheet, soal interview, referensi
```

---

## 6. Template setiap modul

```
# Modul XX: Judul
> Level · Estimasi waktu belajar · Prasyarat

## Tujuan pembelajaran
## Konsep                         ← penjelasan + diagram Mermaid
## Praktik                        ← langkah demi langkah, kode lengkap di ./kode
## Konvensi & best practice production
## Kesalahan umum (anti-pattern)
## Di dunia nyata                 ← konteks industri track ini
## Latihan                        ← solusi di ./solusi
## Ringkasan
## Referensi resmi
## Checkpoint capstone            ← mulai Bagian II
```

---

## 7. Kurikulum

### 00 · Fondasi bersama (lintas bahasa, 10 modul)

| # | Modul | Isi utama |
|---|---|---|
| F01 | Cara kerja komputer & program | CPU, memory, compiler vs interpreter vs JIT, apa itu runtime |
| F02 | Terminal & lingkungan kerja | PowerShell & bash, file system, environment variable, WSL2 |
| F03 | Git & GitHub | commit, branch, merge/rebase, pull request, conventional commits |
| F04 | Cara kerja internet & web | DNS, TCP/IP, HTTP/1.1/2/3, HTTPS/TLS, client-server |
| F05 | Desain REST API | resource, HTTP method, status code, idempotency, pagination, versioning, OpenAPI, curl/Bruno |
| F06 | Database relasional & SQL | ERD, normalisasi, JOIN, index, transaksi, ACID, isolation level (PostgreSQL) |
| F07 | NoSQL & caching | key-value, document store, CAP theorem, pola caching |
| F08 | Docker dasar | image, container, volume, network, Docker Compose |
| F09 | Dasar keamanan aplikasi web | authn vs authz, hashing vs encryption, OWASP Top 10, TLS |
| F10 | Peta arsitektur backend | monolith vs microservices, sync vs async, peran tiap komponen |

### Bagian I · Bahasa dari nol (modul 01–16)

| # | Modul | C# (ASP.NET Core) | Java (Spring Boot) | TypeScript (NestJS) |
|---|---|---|---|---|
| 01 | Persiapan & program pertama | .NET SDK, CLR, IL & JIT, `dotnet new console` | JDK, JVM & bytecode, JShell | Node.js, V8, JS vs TS, `tsc`, type stripping di Node |
| 02 | Variabel, tipe data & operator | value vs reference type, `var`, konversi | primitive vs wrapper, `var`, casting | `let`/`const`, type inference, `any` vs `unknown` |
| 03 | Control flow | if, switch expression, loop | if, switch expression, loop | if, switch, loop, truthy/falsy |
| 04 | Method & function | parameter, `ref`/`out`, overloading, local function | method, overloading, varargs, `static` | arrow function, default/rest parameter, closure |
| 05 | Collections & struktur data | Array, List, Dictionary, HashSet, Queue, Big-O | Collections Framework, Sequenced Collections, Big-O | Array, Map, Set, tuple, Big-O |
| 06 | String, tanggal-waktu, angka & uang | `decimal`, `DateTimeOffset`, `DateOnly`, zona waktu WIB/WITA/WIT | `BigDecimal`, `java.time`, `ZoneId` | jebakan floating-point `number`, `bigint`, library desimal, Temporal API |
| 07 | OOP 1: class & encapsulation | property, constructor, primary constructor | field, constructor, accessor, record | access modifier, parameter properties, interface vs type |
| 08 | OOP 2: inheritance, polymorphism, interface | abstract, virtual/override, default interface method | abstract, interface, sealed class | abstract class, structural typing |
| 09 | Error handling | exception, `try/catch/finally`, `using` | checked vs unchecked, try-with-resources | `Error`, error di async, Result pattern |
| 10 | Generics & null safety | generic constraint, nullable reference types | generics, wildcard, `Optional`, JSpecify | generics, `strictNullChecks`, narrowing, utility types |
| 11 | Functional programming & immutability | delegate, lambda, LINQ, record | lambda, functional interface, Stream API | higher-order function, array methods, `readonly` |
| 12 | Pattern matching & fitur modern | pattern matching, collection expression | sealed + pattern matching for switch, record pattern | discriminated union, type guard, `satisfies` |
| 13 | Asynchronous & concurrency | Task, async/await, CancellationToken, Channel | ExecutorService, CompletableFuture, virtual threads, structured concurrency (preview) | event loop, Promise, async/await, worker threads |
| 14 | Package, build tool & struktur project | `.csproj`, `.slnx`, NuGet, Central Package Management | Maven lifecycle, Gradle intro, JAR | `package.json`, pnpm, ESM vs CommonJS, `tsconfig` |
| 15 | Unit testing & TDD dasar | xUnit | JUnit | Vitest |
| 16 | Clean code, SOLID & design patterns | Strategy, Factory, Builder, Decorator, Observer | pola yang sama dalam Java | pola yang sama dalam TypeScript |

### Bagian II · Fondasi framework (modul 17–25)

| # | Modul | ASP.NET Core | Spring Boot | NestJS |
|---|---|---|---|---|
| 17 | Mengenal framework & anatomi project | `Program.cs`, hosting model, Kestrel | auto-configuration, starter, Spring Initializr, embedded Tomcat | module/controller/provider, Nest CLI, Express vs Fastify |
| 18 | Dependency Injection & IoC | lifetime Singleton/Scoped/Transient, keyed services, captive dependency | ApplicationContext, `@Component`/`@Bean`, scope | providers, scope, custom provider, dynamic module |
| 19 | Configuration & environment | appsettings, Options pattern, User Secrets | `application.yml`, profiles, `@ConfigurationProperties` | `@nestjs/config`, validasi env dengan schema |
| 20 | REST API: routing, DTO, pagination & versioning | Controllers vs Minimal APIs, route groups, System.Text.Json, Asp.Versioning | `@RestController`, Jackson 3, API versioning bawaan Spring Framework 7 | decorator routing, DTO, versioning bawaan |
| 21 | Validation, error handling & dokumentasi API | validasi bawaan, FluentValidation, ProblemDetails (RFC 9457), OpenAPI + Scalar | Bean Validation, `@ControllerAdvice`, ProblemDetail, springdoc-openapi | Standard Schema (Zod) & class-validator, exception filter, `@nestjs/swagger` |
| 22 | Request pipeline & cross-cutting concerns | middleware, endpoint/action filter, Serilog, correlation ID | servlet filter, HandlerInterceptor, AOP, SLF4J + Logback, MDC | middleware → guard → interceptor → pipe → filter, Pino |
| 23 | Data access 1: ORM & migrations | EF Core: DbContext, Fluent API, migrations | JPA/Hibernate, Spring Data repository, Flyway | Prisma schema & migrate; TypeORM sebagai pembanding |
| 24 | Data access 2: relasi & performa query | loading strategy, N+1, projection, `AsNoTracking`, Dapper | fetch type, N+1, entity graph, projection, JdbcClient | include/select, N+1, TypedSQL/raw query |
| 25 | Data access 3: transaksi, concurrency & idempotency | isolation level, rowversion, pessimistic lock, idempotency key | `@Transactional` & propagation, `@Version`, `FOR UPDATE` | `$transaction`, optimistic locking, advisory lock |

### Bagian III · Production-ready (modul 26–34)

| # | Modul | ASP.NET Core | Spring Boot | NestJS |
|---|---|---|---|---|
| 26 | Authentication | Identity, JWT bearer, refresh token, OIDC (Entra ID & Keycloak) | Spring Security filter chain, OAuth2 Resource Server, Keycloak | Passport, refresh token rotation, social login, Keycloak |
| 27 | Authorization | role, claims, policy-based, resource-based | method security `@PreAuthorize`, maker-checker | guard + metadata, RBAC, ABAC dengan CASL, otorisasi per tenant |
| 28 | Security hardening & kepatuhan | OWASP API Top 10, rate limiting bawaan, Data Protection API, audit trail, UU PDP | CORS/CSRF, Bucket4j, enkripsi kolom sensitif (NIK), audit trail, UU PDP | helmet, `@nestjs/throttler`, audit trail, UU PDP |
| 29 | Testing lanjutan | WebApplicationFactory, Testcontainers, architecture test, Stryker.NET | test slices, Testcontainers, Spring Cloud Contract, ArchUnit, PIT | Nest testing module, Supertest, Testcontainers, Pact |
| 30 | Caching | HybridCache, Redis, output caching, ETag | Spring Cache, Redis, cache stampede | Redis, cache per tenant |
| 31 | Background jobs & scheduling | BackgroundService, Hangfire, Quartz.NET | `@Scheduled`, ShedLock, pengantar Spring Batch | `@nestjs/schedule`, BullMQ (delayed job, retry) |
| 32 | Messaging & event-driven | RabbitMQ & Azure Service Bus, outbox, idempotent consumer, DLQ | Kafka (partition, consumer group, exactly-once), outbox + Debezium | Nest microservices transport, BullMQ, outbox |
| 33 | HTTP client, integrasi pihak ketiga & resilience | typed client, Refit, retry/circuit breaker/timeout, webhook | RestClient, `@HttpExchange`, Resilience4j, webhook | fetch/axios, cockatiel, verifikasi signature webhook |
| 34 | File, dokumen & notifikasi | Azure Blob, Excel (ClosedXML), PDF, email (MailKit) | S3, PDF/JasperReports, email | S3-compatible/GCS, email, WhatsApp |

### Bagian IV · Arsitektur (modul 35–41)

| # | Modul | Isi (sama di ketiga track, contoh mengikuti capstone masing-masing) |
|---|---|---|
| 35 | Arsitektur aplikasi | Layered, Clean Architecture, Hexagonal, Vertical Slice, dan kapan memakai yang mana |
| 36 | Domain-Driven Design | ubiquitous language, bounded context, aggregate, value object, domain event |
| 37 | Modular monolith | batas modul (.NET: per project; Spring: **Spring Modulith**; Nest: module + dependency-cruiser) |
| 38 | CQRS & event sourcing | CQRS tanpa library, `@nestjs/cqrs`, event sourcing, dan kapan *tidak* memakainya |
| 39 | Microservices | dekomposisi, gRPC, API gateway (YARP / Spring Cloud Gateway / Nest), service discovery, saga (orchestration vs choreography) |
| 40 | GraphQL & real-time | Hot Chocolate + SignalR / Spring for GraphQL + STOMP / `@nestjs/graphql` + Socket.IO |
| 41 | Performance & scalability | profiling (dotnet-trace, JFR/async-profiler, clinic.js), GC, Native AOT / GraalVM native image / worker threads, load test k6 |

### Bagian V · DevOps & operasi (modul 42–46)

| # | Modul | Isi |
|---|---|---|
| 42 | Containerization & local dev | Dockerfile multi-stage, image non-root (chiseled/distroless), Buildpacks, Aspire, Docker Compose |
| 43 | CI/CD & supply chain security | GitHub Actions: build, test, coverage, CodeQL, Dependabot, SBOM, image signing |
| 44 | Observability | logs/metrics/traces dengan OpenTelemetry, Prometheus, Grafana, Loki, Tempo, health check, SLI/SLO |
| 45 | Kubernetes | Deployment, Service, Ingress, ConfigMap/Secret, probe, HPA, Helm, GitOps (Argo CD) |
| 46 | Cloud deployment & operasi production | Azure / AWS / GCP sesuai track, zero-downtime deployment, migrasi DB expand/contract, feature flags, backup & DR |

### Bagian VI · Integrasi (modul 47–49)

| # | Modul | ASP.NET Core | Spring Boot | NestJS |
|---|---|---|---|---|
| 47 | Integrasi layanan Indonesia | Coretax/e-Faktur via PJAP (simulasi), mini-lab SATUSEHAT (FHIR) | SNAP BI (signature asimetris & simetris, `X-EXTERNAL-ID`), QRIS (format EMVCo), BI-FAST (simulasi) | Midtrans & Xendit (subscription, webhook), WhatsApp Business Platform |
| 48 | Integrasi & modernisasi legacy | .NET Framework → .NET 10, WCF → CoreWCF/gRPC, strangler fig dengan YARP | ISO 8583 (jPOS), SOAP (Spring Web Services), SFTP batch, strangler fig | migrasi Express/JS → NestJS/TS, integrasi API lama |
| 49 | AI/LLM | Microsoft.Extensions.AI, Agent Framework, vector search (SQL Server 2025 / Azure AI Search), MCP | Spring AI 2.0, RAG dengan PGvector, tool calling, MCP | Vercel AI SDK / LangChain.js, RAG, tool calling, MCP server |

### Bagian VII · Topik khusus per track (modul 50–53)

| ASP.NET Core | Spring Boot | NestJS |
|---|---|---|
| 50 · EF Core lanjutan (interceptor, global query filter, compiled query, bulk operation, temporal table) | 50 · Spring Batch lanjutan (chunk, partitioning, restart, skip/retry untuk EOD) | 50 · Multi-tenancy lanjutan (RLS, schema-per-tenant, tenant context via AsyncLocalStorage) |
| 51 · Aspire lanjutan & cloud-native .NET | 51 · Reactive dengan WebFlux & R2DBC (dan kapan tidak perlu di era virtual threads) | 51 · Node.js internals (event loop, libuv, streams, backpressure, memory leak) |
| 52 · Workflow & approval engine | 52 · JVM internals & troubleshooting production (heap dump, thread dump, GC log) | 52 · Monorepo & shared library |
| 53 · UI internal dengan Razor Pages / Blazor SSR (opsional) | 53 · Kotlin untuk developer Spring (opsional) | 53 · Serverless NestJS (cold start, Cloud Run functions) |

### Bagian VIII · Capstone (dibangun bertahap)

| Milestone | Setelah | Isi |
|---|---|---|
| M1 | Bagian II | Domain inti, persistence, transaksi |
| M2 | Bagian III | Security, testing, caching, background job, messaging, integrasi pihak ketiga |
| M3 | Bagian IV | Refactor ke modular monolith + DDD, ekstrak satu service, GraphQL/real-time |
| M4 | Bagian V | Container, CI/CD, observability, deploy ke Kubernetes/cloud |
| M5 | Bagian VI–VII | Integrasi lokal, legacy, fitur AI, hardening akhir |

---

## 8. Detail capstone

### Spring Boot: Mini Core Banking
- **Fitur:** CIF nasabah & KYC sederhana; produk & rekening tabungan; setor/tarik/transfer intrabank; transfer antarbank (simulasi BI-FAST); pembayaran QRIS (simulasi); **ledger double-entry** & General Ledger; **maker-checker**; **EOD batch** (bunga harian, biaya admin, posting GL, rekonsiliasi, e-statement); Open API ala SNAP BI untuk mitra; notifikasi & fraud rule sederhana via Kafka; channel ATM legacy via ISO 8583; asisten CS internal berbasis RAG atas SOP produk.
- **Penekanan production:** konsistensi saldo di bawah concurrency tinggi, idempotency, audit trail, presisi `BigDecimal`, cut-off dan *business date* vs *system date*.
- **Saat microservices:** customer, account, transaction, payment-gateway (SNAP/QRIS), notification, batch. Di spesifikasi capstone, yang wajib diekstrak di M3 hanya notification-service; payment-gateway menjadi tantangan opsional dan dekomposisi penuh cukup didokumentasikan sebagai ADR (disetujui pada review Fase 0, 8 Desember 2026).

### ASP.NET Core: Mini ERP Manufaktur (pabrik furnitur fiktif)
- **Fitur:** master data (item, UoM, BOM, gudang, supplier, customer); purchasing (PR → approval bertingkat → PO → goods receipt); inventory multi-gudang, mutasi, stock opname, valuasi moving average; production (work order, konsumsi material sesuai BOM, MRP sederhana sebagai job malam); sales (SO → delivery order → invoice, faktur pajak via Coretax simulasi); AR/AP dan jurnal otomatis; SSO Microsoft Entra ID; dashboard real-time SignalR; import/export Excel; laporan PDF.
- **AI:** copilot ERP (menanyakan status PO/stok dalam bahasa natural lewat tool calling), ekstraksi data invoice supplier dari PDF.
- **Legacy & microservices:** integrasi dengan service WCF lama lalu strangler fig; ekstrak modul Inventory menjadi service gRPC (Minimal APIs).

### NestJS: SaaS Booking Multi-tenant (reservasi UMKM: salon, barbershop, klinik kecantikan, studio)
- **Fitur:** onboarding tenant & subdomain; multi-tenancy (shared database + PostgreSQL RLS, dibandingkan dengan schema-per-tenant); user & role per tenant; layanan, jadwal staf, slot ketersediaan, booking anti double-booking (exclusion constraint); subscription plan & billing (Midtrans/Xendit, webhook, dunning, limit fitur per plan); DP booking & refund; pengingat WhatsApp (BullMQ delayed job); dashboard real-time (Socket.IO); REST untuk widget booking publik dan GraphQL untuk dashboard admin; MongoDB untuk activity log & analitik.
- **AI:** chatbot booking via WhatsApp (tool calling untuk cek slot & membuat booking), FAQ per tenant (RAG).
- **Microservices ringan & deploy:** notification-service & billing-service, GCP Cloud Run + Cloud SQL.

---

## 9. Modul perbandingan & lampiran

**04 · Perbandingan (9 modul):** P01 Filosofi, ekosistem & pasar kerja Indonesia · P02 *Rosetta Stone* (konsep → implementasi di tiga framework) · P03 DI & lifecycle · P04 Request pipeline · P05 Data access (EF Core vs JPA vs Prisma) · P06 Model concurrency (thread pool + async vs virtual threads vs event loop) · P07 Security & testing · P08 Performa & footprint (benchmark sendiri + cara membaca benchmark) · P09 Kapan memilih yang mana.

**05 · Lampiran:** glosarium istilah · cheat sheet CLI (dotnet, mvn, nest, docker, kubectl, git) · setup lingkungan di Windows & troubleshooting · bank soal interview junior/mid/senior per track · daftar referensi resmi.

---

## 10. Konvensi penulisan

- **Bahasa:** penjelasan dalam bahasa Indonesia, istilah teknis tetap bahasa Inggris. Istilah baru dijelaskan saat pertama kali muncul dan masuk glosarium.
- **Kode:** identifier dalam bahasa Inggris (`Account`, `Customer`), istilah resmi Indonesia tetap dipakai apa adanya (`Nik`, `Npwp`, `Qris`), dan komentar penjelasan dalam bahasa Indonesia.
- **Uang & waktu:** uang tidak pernah memakai floating-point (`decimal` / `BigDecimal` / minor unit), waktu disimpan dalam UTC dan ditampilkan dalam zona waktu Indonesia.
- **Diagram:** Mermaid, agar bisa dirender di GitHub dan VS Code.
- **Data contoh:** semuanya fiktif.
- **Verifikasi:** setiap project kode di-build dan dites sebelum modul dianggap selesai.

---

## 11. Rencana pengerjaan

Total **188 unit materi** (10 fondasi + 3 × 53 modul track + 3 capstone + 9 perbandingan + 7 lampiran). Target panjangnya 3.000–6.000 kata per modul ditambah kode, jadi ini proyek bertahap yang dikerjakan dalam banyak sesi.

| Fase | Isi | Jumlah |
|---|---|---|
| 0 | Kerangka repo, README, SILABUS, template modul, glosarium awal, `infra/docker-compose`, cek tools di mesin (.NET 10 SDK, JDK 25, Node 26, pnpm, Docker Desktop) | — |
| 1 | 00-fondasi | 10 modul |
| 2 | Bagian I (bahasa) × 3 track | 48 modul |
| 3 | Bagian II × 3 + capstone M1 | 27 modul |
| 4 | Bagian III × 3 + capstone M2 | 27 modul |
| 5 | Bagian IV × 3 + capstone M3 | 21 modul |
| 6 | Bagian V × 3 + capstone M4 | 15 modul |
| 7 | Bagian VI–VII × 3 + capstone M5 (final) | 21 modul |
| 8 | 04-perbandingan, 05-lampiran, review konsistensi menyeluruh | 9 modul + lampiran |

Setiap fase diakhiri dengan review dari Anda sebelum lanjut ke fase berikutnya. Setelah Fase 0 (template dan konvensi disepakati), ketiga track bisa dikerjakan paralel di session terpisah agar lebih cepat.

---

## 12. Keputusan default yang bisa Anda ubah

1. **Spring Boot:** Java + Maven; Kotlin dan Gradle sebagai pembanding/opsional.
2. **ASP.NET Core:** Controllers dan Minimal APIs diajarkan sama dalamnya. Capstone ERP memakai Controllers (paling umum di codebase enterprise), sedangkan service yang diekstrak memakai Minimal APIs.
3. **NestJS:** Prisma sebagai ORM utama, TypeORM sebagai pembanding. Validasi memakai Standard Schema (Zod) untuk kode baru; class-validator tetap dibahas karena masih dominan di codebase yang sudah ada.
4. **Library berlisensi komersial** tidak dipakai di jalur utama, hanya dibahas sebagai catatan.
5. **Urutan penulisan:** per Bagian, tiga track sekaligus di setiap fase.
