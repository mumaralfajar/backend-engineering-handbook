<!-- kerangka:generated -->
# Silabus

> Dibuat otomatis oleh `scripts/generate-kerangka.mjs` dari `scripts/silabus-data.mjs`. Jangan edit file ini secara manual: ubah datanya, lalu jalankan `node scripts/generate-kerangka.mjs`.

## Progres

| Bagian | Unit | Selesai | Draft | Belum ditulis |
|---|---|---|---|---|
| 00 · Fondasi bersama | 10 | 10 | 0 | 0 |
| 01 · Track ASP.NET Core | 54 | 0 | 1 | 53 |
| 02 · Track Spring Boot | 54 | 0 | 1 | 53 |
| 03 · Track NestJS | 54 | 0 | 1 | 53 |
| 04 · Perbandingan | 9 | 0 | 0 | 9 |
| 05 · Lampiran | 7 | 0 | 1 | 6 |
| **Total** | 188 | 10 | 4 | 174 |

## Estimasi waktu belajar (jam)

| | ASP.NET Core | Spring Boot | NestJS |
|---|---|---|---|
| 00 · Fondasi bersama (sekali untuk semua track) | 43 | 43 | 43 |
| Bagian I · Bahasa dari nol | 69 | 69 | 69 |
| Bagian II · Fondasi framework | 45 | 45 | 45 |
| Bagian III · Production-ready | 54 | 54 | 54 |
| Bagian IV · Arsitektur | 54 | 54 | 54 |
| Bagian V · DevOps & operasi | 33 | 33 | 33 |
| Bagian VI · Integrasi | 24 | 24 | 24 |
| Bagian VII · Topik khusus track | 23 | 23 | 23 |
| Capstone | 90 | 90 | 90 |
| **Total satu track (termasuk fondasi)** | **435** | **435** | **435** |

Estimasi ini untuk membaca, mengetik ulang contoh, dan mengerjakan latihan. Modul perbandingan menambah ±23 jam.

---

## 00 · Fondasi bersama · Fase 1

- **[F01 · Cara kerja komputer & program](00-fondasi/F01-cara-kerja-komputer-dan-program/README.md)** · 3 jam · Selesai
  - CPU, RAM, storage, dan sistem operasi · Bit, byte, biner, heksadesimal, encoding teks (ASCII, UTF-8) · Source code → machine code: compiler vs interpreter vs JIT · Apa itu runtime (CLR, JVM, V8) dan kenapa ketiga track memakainya · Process, thread, dan memory secara konseptual
- **[F02 · Terminal & lingkungan kerja](00-fondasi/F02-terminal-dan-lingkungan-kerja/README.md)** · 3 jam · Selesai
  - PowerShell dan bash: navigasi, file, pipe · Path absolut vs relatif, environment variable, PATH · Package manager OS (winget) dan version manager (nvm, SDKMAN/jdk) · WSL2 dan kapan memakainya · VS Code dan extension penting untuk ketiga track
- **[F03 · Git & GitHub](00-fondasi/F03-git-dan-github/README.md)** · 4 jam · Selesai
  - Konsep version control, staging, commit · Branch, merge vs rebase, resolve conflict · Remote, GitHub, pull request, code review · .gitignore, .gitattributes (line ending di Windows) · Conventional commits, trunk-based development vs GitFlow
- **[F04 · Cara kerja internet & web](00-fondasi/F04-cara-kerja-internet-dan-web/README.md)** · 4 jam · Selesai
  - IP, DNS, TCP/UDP, port · HTTP request/response, method, header, cookie · HTTP/1.1 vs HTTP/2 vs HTTP/3 · HTTPS, TLS, dan sertifikat · Client-server, reverse proxy, load balancer, CDN
- **[F05 · Desain REST API](00-fondasi/F05-desain-rest-api/README.md)** · 5 jam · Selesai
  - Resource dan desain URI · Semantik HTTP method: safe dan idempotent · Status code yang tepat dan format error (Problem Details, RFC 9457) · Pagination, filtering, sorting, versioning · Idempotency key, OpenAPI, dan tools (curl, Bruno, file .http)
- **[F06 · Database relasional & SQL](00-fondasi/F06-database-relasional-dan-sql/README.md)** · 8 jam · Selesai
  - Model relasional, ERD, normalisasi (1NF–3NF) dan denormalisasi · DDL dan DML, JOIN, agregasi, subquery, CTE, window function · Index dan membaca query plan (EXPLAIN) · Transaksi dan ACID, isolation level dan anomalinya · Praktik dengan PostgreSQL di container
- **[F07 · NoSQL & caching](00-fondasi/F07-nosql-dan-caching/README.md)** · 4 jam · Selesai
  - Jenis NoSQL: key-value, document, column-family, graph · CAP theorem dan eventual consistency · Redis dasar: struktur data, TTL · Pola caching: cache-aside, write-through, invalidasi · MongoDB dasar
- **[F08 · Docker dasar](00-fondasi/F08-docker-dasar/README.md)** · 5 jam · Selesai
  - Container vs virtual machine · Image, layer, registry · Container lifecycle, volume, bind mount, network · Dockerfile dasar dan Docker Compose · Menjalankan infrastruktur materi ini (folder infra/)
- **[F09 · Dasar keamanan aplikasi web](00-fondasi/F09-dasar-keamanan-aplikasi-web/README.md)** · 4 jam · Selesai
  - CIA triad, least privilege, defense in depth · Authentication vs authorization · Hashing vs encryption (simetris/asimetris) vs encoding · Session vs token, TLS · OWASP Top 10 edisi terbaru dan secret management
- **[F10 · Peta arsitektur backend](00-fondasi/F10-peta-arsitektur-backend/README.md)** · 3 jam · Selesai
  - Komponen sistem backend: API, database, cache, queue, storage, gateway, observability · Monolith vs modular monolith vs microservices · Komunikasi sync (REST/gRPC) vs async (messaging) · Skalabilitas vertikal/horizontal, stateless, 12-factor app · Bagaimana fondasi ini dipakai di tiga track

---

## 01 · Track [ASP.NET Core](01-aspnet-core/README.md) (C#)

**Profil industri:** Korporasi Microsoft-centric, asuransi, multifinance, manufaktur, kesehatan · **Capstone:** [Mini ERP Manufaktur](01-aspnet-core/capstone-erp-manufaktur/README.md)

### Bagian I · [Bahasa dari nol (C#)](01-aspnet-core/bagian-1-bahasa-csharp/README.md) · Fase 2 · ±69 jam

- **[01 · Persiapan & program pertama](01-aspnet-core/bagian-1-bahasa-csharp/01-persiapan-dan-program-pertama/README.md)** · 3 jam · Belum ditulis
  - Install .NET 10 SDK dan IDE (VS Code + C# Dev Kit, Rider, atau Visual Studio) · Cara kerja .NET: source → IL → CLR → JIT · dotnet CLI: new, build, run · Top-level statements vs method Main, struktur .csproj · File-based app (dotnet run app.cs) · Debugging dasar
- **[02 · Variabel, tipe data & operator](01-aspnet-core/bagian-1-bahasa-csharp/02-variabel-tipe-data-dan-operator/README.md)** · 4 jam · Belum ditulis
  - Variabel dan konstanta (const, readonly) · Tipe bawaan: int, long, double, decimal, bool, char, string · Value type vs reference type, stack vs heap · var dan type inference · Konversi implicit/explicit, Parse/TryParse · Operator aritmetika, perbandingan, logika, null-coalescing · Console input/output dan string interpolation
- **[03 · Control flow](01-aspnet-core/bagian-1-bahasa-csharp/03-control-flow/README.md)** · 3 jam · Belum ditulis
  - if/else dan ternary · switch statement dan switch expression · for, foreach, while, do-while · break dan continue · Guard clause
- **[04 · Method & function](01-aspnet-core/bagian-1-bahasa-csharp/04-method-dan-function/README.md)** · 4 jam · Belum ditulis
  - Deklarasi method, parameter, return value · Optional dan named parameter, params · ref, out, in · Overloading dan expression-bodied member · Local function, rekursi, scope
- **[05 · Collections & struktur data](01-aspnet-core/bagian-1-bahasa-csharp/05-collections-dan-struktur-data/README.md)** · 5 jam · Belum ditulis
  - Array dan multidimensional array · List<T>, Dictionary<TKey,TValue>, HashSet<T>, Queue<T>, Stack<T>, LinkedList<T> · IEnumerable<T> vs ICollection<T> vs IList<T> · Immutable dan frozen collections · Pengantar Big-O dan memilih collection yang tepat
- **[06 · String, tanggal-waktu, angka & uang](01-aspnet-core/bagian-1-bahasa-csharp/06-string-tanggal-waktu-angka-dan-uang/README.md)** · 5 jam · Belum ditulis
  - String immutability, StringBuilder, formatting dan culture id-ID · decimal untuk uang (kenapa bukan double) dan MidpointRounding · DateTime vs DateTimeOffset, DateOnly/TimeOnly · TimeZoneInfo untuk WIB/WITA/WIT · TimeProvider untuk testability · Regex dasar
- **[07 · OOP 1: class, object & encapsulation](01-aspnet-core/bagian-1-bahasa-csharp/07-oop-class-object-dan-encapsulation/README.md)** · 4 jam · Belum ditulis
  - Class vs object · Field dan property (auto-property, init, required) · Constructor dan primary constructor · Access modifier dan static member · struct vs class, pengantar record · Object initializer
- **[08 · OOP 2: inheritance, polymorphism & interface](01-aspnet-core/bagian-1-bahasa-csharp/08-oop-inheritance-polymorphism-dan-interface/README.md)** · 4 jam · Belum ditulis
  - Inheritance dan base · virtual, override, sealed · Abstract class · Interface dan default interface method · Polymorphism dan composition over inheritance · Method dari object: Equals, GetHashCode, ToString
- **[09 · Error handling](01-aspnet-core/bagian-1-bahasa-csharp/09-error-handling/README.md)** · 4 jam · Belum ditulis
  - Hierarki exception · try/catch/finally dan exception filter (when) · throw vs throw ex · Custom exception · using, IDisposable, IAsyncDisposable · Kapan exception vs Result pattern
- **[10 · Generics & null safety](01-aspnet-core/bagian-1-bahasa-csharp/10-generics-dan-null-safety/README.md)** · 5 jam · Belum ditulis
  - Generic class, method, interface · Constraint (where) · Covariance dan contravariance (in/out) · Nullable value type (int?) · Nullable reference types dan warning-nya · Null-forgiving operator dan pola null-safe
- **[11 · Functional programming & immutability](01-aspnet-core/bagian-1-bahasa-csharp/11-functional-programming-dan-immutability/README.md)** · 5 jam · Belum ditulis
  - Delegate, Func, Action · Lambda · LINQ (method syntax dan query syntax), deferred execution · Extension method · record dan with expression · Immutability
- **[12 · Pattern matching & fitur modern](01-aspnet-core/bagian-1-bahasa-csharp/12-pattern-matching-dan-fitur-modern/README.md)** · 4 jam · Belum ditulis
  - Type, property, relational, dan list pattern · Switch expression · Collection expression dan required member · Extension members (C# 14) · Raw string literal · Sorotan fitur C# terbaru
- **[13 · Asynchronous & concurrency](01-aspnet-core/bagian-1-bahasa-csharp/13-asynchronous-dan-concurrency/README.md)** · 6 jam · Belum ditulis
  - Thread dan thread pool · Task/Task<T>, async/await · CancellationToken, Task.WhenAll/WhenAny · Deadlock dan ConfigureAwait · Thread safety: lock, Interlocked, concurrent collections · Channel<T> dan IAsyncEnumerable<T>
- **[14 · Package, build tool & struktur project](01-aspnet-core/bagian-1-bahasa-csharp/14-package-build-tool-dan-struktur-project/README.md)** · 4 jam · Belum ditulis
  - Solution (.slnx) dan project (.csproj), project reference · NuGet dan versioning · Central Package Management (Directory.Packages.props) dan Directory.Build.props · Konfigurasi build (Debug/Release) dan dotnet publish · Konvensi struktur folder (src/, tests/)
- **[15 · Unit testing & TDD dasar](01-aspnet-core/bagian-1-bahasa-csharp/15-unit-testing-dan-tdd-dasar/README.md)** · 4 jam · Belum ditulis
  - Kenapa testing dan piramida test · xUnit: [Fact] dan [Theory] · Pola Arrange-Act-Assert · Test double (stub, mock, fake) dengan NSubstitute · Siklus TDD red-green-refactor · Code coverage
- **[16 · Clean code, SOLID & design patterns](01-aspnet-core/bagian-1-bahasa-csharp/16-clean-code-solid-dan-design-patterns/README.md)** · 5 jam · Belum ditulis
  - Penamaan dan function kecil, DRY/KISS/YAGNI · SOLID dengan contoh C# · Pola creational: Factory, Builder, Singleton (dan kenapa harus hati-hati) · Pola structural: Adapter, Decorator, Facade · Pola behavioral: Strategy, Observer, Template Method, Chain of Responsibility · Pola yang muncul di ASP.NET Core (Options, middleware sebagai Chain of Responsibility)

### Bagian II · [Fondasi framework](01-aspnet-core/bagian-2-fondasi-framework/README.md) · Fase 3 · ±45 jam

- **[17 · Mengenal framework & anatomi project](01-aspnet-core/bagian-2-fondasi-framework/17-mengenal-framework-dan-anatomi-project/README.md)** · 3 jam · Belum ditulis
  - Sejarah singkat: .NET Framework → .NET Core → .NET · dotnet new webapi dan struktur project · Program.cs, WebApplication builder, generic host · Kestrel dan reverse proxy · Request pipeline dan environment (Development/Production) · Hot reload
- **[18 · Dependency Injection & IoC](01-aspnet-core/bagian-2-fondasi-framework/18-dependency-injection-dan-ioc/README.md)** · 5 jam · Belum ditulis
  - Konsep IoC dan DI · IServiceCollection dan lifetime Singleton/Scoped/Transient · Captive dependency dan scope validation · Keyed services dan factory registration · Anti-pattern service locator · Konvensi extension method AddXxx()
- **[19 · Configuration & environment](01-aspnet-core/bagian-2-fondasi-framework/19-configuration-dan-environment/README.md)** · 4 jam · Belum ditulis
  - Configuration provider: appsettings.json, environment variable, command line · appsettings.{Environment}.json · Options pattern (IOptions, IOptionsSnapshot, IOptionsMonitor) dan validasi saat startup · User Secrets · Konvensi 12-factor
- **[20 · REST API: routing, DTO, pagination & versioning](01-aspnet-core/bagian-2-fondasi-framework/20-rest-api-routing-dto-pagination-dan-versioning/README.md)** · 5 jam · Belum ditulis
  - Controllers vs Minimal APIs (kapan memilih) · Routing, route constraint, route groups · Model binding ([FromBody], [FromQuery], ...) · DTO dan mapping manual, System.Text.Json, TypedResults · Pagination (offset vs cursor), filtering, sorting · API versioning (Asp.Versioning)
- **[21 · Validation, error handling & dokumentasi API](01-aspnet-core/bagian-2-fondasi-framework/21-validation-error-handling-dan-dokumentasi-api/README.md)** · 5 jam · Belum ditulis
  - Validasi bawaan Minimal APIs (.NET 10) dan DataAnnotations · FluentValidation · ProblemDetails (RFC 9457) dan IExceptionHandler · Status code yang konsisten · OpenAPI bawaan (Microsoft.AspNetCore.OpenApi) dan Scalar UI
- **[22 · Request pipeline & cross-cutting concerns](01-aspnet-core/bagian-2-fondasi-framework/22-request-pipeline-dan-cross-cutting-concerns/README.md)** · 5 jam · Belum ditulis
  - Middleware (urutan itu penting) dan custom middleware · Endpoint filter dan action filter · Structured logging dengan ILogger + Serilog · Correlation ID · Request/response logging yang aman · CORS dasar
- **[23 · Data access 1: ORM & migrations](01-aspnet-core/bagian-2-fondasi-framework/23-data-access-orm-dan-migrations/README.md)** · 6 jam · Belum ditulis
  - Konsep ORM dan trade-off-nya · EF Core: DbContext dan entity · Konfigurasi: convention, data annotation, Fluent API · CRUD dan change tracking · Migrations (dotnet ef) dan seeding · Koneksi ke SQL Server di container
- **[24 · Data access 2: relasi & performa query](01-aspnet-core/bagian-2-fondasi-framework/24-data-access-relasi-dan-performa-query/README.md)** · 6 jam · Belum ditulis
  - Relasi one-to-many, many-to-many, owned type · Eager (Include), explicit, dan lazy loading beserta bahayanya · N+1 dan projection ke DTO (Select) · AsNoTracking dan split query · Raw SQL dan Dapper untuk reporting · Index dan membaca execution plan
- **[25 · Data access 3: transaksi, concurrency & idempotency](01-aspnet-core/bagian-2-fondasi-framework/25-data-access-transaksi-concurrency-dan-idempotency/README.md)** · 6 jam · Belum ditulis
  - Transaksi implicit (SaveChanges) dan explicit · Isolation level di SQL Server, termasuk READ COMMITTED SNAPSHOT · Optimistic concurrency dengan rowversion · Pessimistic lock (UPDLOCK) · Deadlock dan retry (execution strategy) · Idempotency key untuk API

### Bagian III · [Production-ready](01-aspnet-core/bagian-3-production-ready/README.md) · Fase 4 · ±54 jam

- **[26 · Authentication](01-aspnet-core/bagian-3-production-ready/26-authentication/README.md)** · 7 jam · Belum ditulis
  - Password hashing · Cookie vs token · ASP.NET Core Identity dan Identity API endpoints · JWT bearer: struktur, signing, validasi · Refresh token dan rotasi · OIDC dengan Microsoft Entra ID dan Keycloak, pengantar MFA
- **[27 · Authorization](01-aspnet-core/bagian-3-production-ready/27-authorization/README.md)** · 5 jam · Belum ditulis
  - Role-based dan claims-based · Policy-based dan IAuthorizationHandler · Resource-based authorization · Permission granular · Otorisasi multi-company (data scoping)
- **[28 · Security hardening & kepatuhan](01-aspnet-core/bagian-3-production-ready/28-security-hardening-dan-kepatuhan/README.md)** · 6 jam · Belum ditulis
  - OWASP API Security Top 10 · HTTPS dan HSTS, CORS, antiforgery · Rate limiting bawaan (AddRateLimiter) dan security header · Data Protection API dan secret management (Key Vault) · Audit trail · UU PDP (UU 27/2022): data pribadi, retensi, hak subjek data
- **[29 · Testing lanjutan](01-aspnet-core/bagian-3-production-ready/29-testing-lanjutan/README.md)** · 7 jam · Belum ditulis
  - Integration test dengan WebApplicationFactory · Testcontainers (SQL Server, Redis) · Test data builder · Contract test · Architecture test (NetArchTest/ArchUnitNET) · Mutation testing (Stryker.NET) dan snapshot testing (Verify)
- **[30 · Caching](01-aspnet-core/bagian-3-production-ready/30-caching/README.md)** · 5 jam · Belum ditulis
  - IMemoryCache · HybridCache (L1 + L2, stampede protection) · Redis sebagai distributed cache · Output caching dan response caching · ETag dan conditional request · Invalidasi
- **[31 · Background jobs & scheduling](01-aspnet-core/bagian-3-production-ready/31-background-jobs-dan-scheduling/README.md)** · 5 jam · Belum ditulis
  - BackgroundService dan IHostedService · Scoped service di background · Hangfire: fire-and-forget, delayed, recurring, dashboard · Quartz.NET · Graceful shutdown
- **[32 · Messaging & event-driven](01-aspnet-core/bagian-3-production-ready/32-messaging-dan-event-driven/README.md)** · 8 jam · Belum ditulis
  - Queue vs pub/sub · RabbitMQ (exchange, queue, binding) dengan client resmi · Azure Service Bus: queue, topic, session · Outbox pattern dan idempotent consumer · Retry dan dead-letter queue · Catatan library: MassTransit, Wolverine
- **[33 · HTTP client, integrasi pihak ketiga & resilience](01-aspnet-core/bagian-3-production-ready/33-http-client-integrasi-pihak-ketiga-dan-resilience/README.md)** · 6 jam · Belum ditulis
  - IHttpClientFactory dan typed client · Refit · Resilience pipeline (Microsoft.Extensions.Http.Resilience): retry, circuit breaker, timeout, hedging · Menerima webhook dan verifikasi signature · Idempotency
- **[34 · File, dokumen & notifikasi](01-aspnet-core/bagian-3-production-ready/34-file-dokumen-dan-notifikasi/README.md)** · 5 jam · Belum ditulis
  - Upload/download: streaming, batas ukuran, validasi tipe · Azure Blob Storage (Azurite untuk lokal) · Generate Excel (ClosedXML) dan PDF (perhatikan lisensi library) · Email (MailKit + Mailpit lokal) dan template email

### Bagian IV · [Arsitektur](01-aspnet-core/bagian-4-arsitektur/README.md) · Fase 5 · ±54 jam

- **[35 · Arsitektur aplikasi: Layered, Clean, Hexagonal & Vertical Slice](01-aspnet-core/bagian-4-arsitektur/35-arsitektur-aplikasi/README.md)** · 7 jam · Belum ditulis
  - Layered architecture dan masalahnya · Clean Architecture dan dependency rule · Hexagonal (ports & adapters) · Vertical Slice · Solusi multi-project dan aturan referensi antar-project · Kapan memakai yang mana
- **[36 · Domain-Driven Design](01-aspnet-core/bagian-4-arsitektur/36-domain-driven-design/README.md)** · 8 jam · Belum ditulis
  - Strategic DDD: ubiquitous language, bounded context, context map · Tactical DDD: entity, value object, aggregate dan invariant, domain service, domain event, repository · Anemic vs rich domain model · EF Core owned type dan value converter untuk value object · Contoh domain ERP: item, BOM, stok
- **[37 · Modular monolith](01-aspnet-core/bagian-4-arsitektur/37-modular-monolith/README.md)** · 7 jam · Belum ditulis
  - Modul per bounded context sebagai project terpisah · Public contract vs internal · Komunikasi antarmodul (in-process event) · Database per modul (schema) · Test batas modul
- **[38 · CQRS & event sourcing](01-aspnet-core/bagian-4-arsitektur/38-cqrs-dan-event-sourcing/README.md)** · 7 jam · Belum ditulis
  - Command vs query, read model · CQRS dengan handler sendiri (dan catatan lisensi MediatR) · Event sourcing: event store, projection, snapshot · Kapan TIDAK memakainya
- **[39 · Microservices](01-aspnet-core/bagian-4-arsitektur/39-microservices/README.md)** · 10 jam · Belum ditulis
  - Dekomposisi dari modular monolith · gRPC (Grpc.AspNetCore, protobuf) · YARP sebagai API gateway · Service discovery dengan Aspire · Saga (orchestration vs choreography) · Distributed transaction dan eventual consistency
- **[40 · GraphQL & real-time](01-aspnet-core/bagian-4-arsitektur/40-graphql-dan-real-time/README.md)** · 7 jam · Belum ditulis
  - GraphQL dengan Hot Chocolate: schema, resolver, DataLoader, filtering · SignalR: hub, group, scale-out dengan Redis backplane · Server-Sent Events
- **[41 · Performance & scalability](01-aspnet-core/bagian-4-arsitektur/41-performance-dan-scalability/README.md)** · 8 jam · Belum ditulis
  - Mengukur dulu: BenchmarkDotNet · dotnet-counters, dotnet-trace, dotnet-dump · GC dan alokasi memori · Connection pooling dan async yang benar · Native AOT · Load test dengan k6 dan horizontal scaling

### Bagian V · [DevOps & operasi](01-aspnet-core/bagian-5-devops/README.md) · Fase 6 · ±33 jam

- **[42 · Containerization & local development](01-aspnet-core/bagian-5-devops/42-containerization-dan-local-development/README.md)** · 5 jam · Belum ditulis
  - Dockerfile multi-stage · Image chiseled dan user non-root · dotnet publish ke container tanpa Dockerfile · Aspire AppHost untuk orkestrasi lokal (SQL Server, Redis, RabbitMQ)
- **[43 · CI/CD & supply chain security](01-aspnet-core/bagian-5-devops/43-ci-cd-dan-supply-chain-security/README.md)** · 6 jam · Belum ditulis
  - GitHub Actions: workflow, job, matrix, cache · Build, test, coverage otomatis · Code scanning (CodeQL), Dependabot, NuGet audit · SBOM, build dan push image (GHCR), image signing (cosign) · Environment, approval, versioning, release
- **[44 · Observability](01-aspnet-core/bagian-5-devops/44-observability/README.md)** · 6 jam · Belum ditulis
  - Tiga pilar: log, metric, trace · OpenTelemetry .NET (auto dan manual instrumentation) · Aspire Dashboard · Prometheus dan Grafana · Health check (liveness/readiness) · SLI/SLO dan alerting
- **[45 · Kubernetes](01-aspnet-core/bagian-5-devops/45-kubernetes/README.md)** · 8 jam · Belum ditulis
  - Arsitektur: control plane, node, pod · Deployment, Service, Ingress/Gateway API · ConfigMap, Secret, probe, resource request/limit, HPA · Helm chart dan GitOps dengan Argo CD · Cluster lokal (kind/Docker Desktop) · Manifest ERP dan publish dari Aspire ke Kubernetes
- **[46 · Cloud deployment & operasi production](01-aspnet-core/bagian-5-devops/46-cloud-deployment-dan-operasi-production/README.md)** · 8 jam · Belum ditulis
  - Azure Container Apps, Azure SQL, Service Bus, Key Vault, Managed Identity · azd dan Bicep; App Service sebagai alternatif · Zero-downtime deployment: rolling, blue-green, canary · Migrasi database expand/contract · Feature flags · Backup, disaster recovery, runbook, incident response

### Bagian VI · [Integrasi](01-aspnet-core/bagian-6-integrasi/README.md) · Fase 7 · ±24 jam

- **[47 · Integrasi layanan Indonesia](01-aspnet-core/bagian-6-integrasi/47-integrasi-layanan-indonesia/README.md)** · 8 jam · Belum ditulis
  - e-Faktur/Coretax DJP via PJAP (simulasi): alur faktur pajak, NPWP, NITKU · Mini-lab SATUSEHAT (FHIR R4): OAuth2 client credentials, resource Patient dan Encounter · Pengantar integrasi bank host-to-host untuk pembayaran supplier
- **[48 · Integrasi & modernisasi legacy](01-aspnet-core/bagian-6-integrasi/48-integrasi-dan-modernisasi-legacy/README.md)** · 8 jam · Belum ditulis
  - Memetakan aplikasi .NET Framework · Migrasi bertahap ke .NET 10 · WCF → CoreWCF atau gRPC · Strangler fig dengan YARP · Integrasi stored procedure dan database lama
- **[49 · AI/LLM](01-aspnet-core/bagian-6-integrasi/49-ai-llm/README.md)** · 8 jam · Belum ditulis
  - Konsep: token, embedding, RAG, tool calling, MCP · Microsoft.Extensions.AI (IChatClient) · Microsoft Agent Framework · Vector search (SQL Server 2025 / Azure AI Search) · Azure OpenAI dan model lokal (Ollama) · Guardrails, biaya, evaluasi

### Bagian VII · [Topik khusus track](01-aspnet-core/bagian-7-topik-khusus/README.md) · Fase 7 · ±23 jam

- **[50 · EF Core lanjutan](01-aspnet-core/bagian-7-topik-khusus/50-ef-core-lanjutan/README.md)** · 6 jam · Belum ditulis
  - Interceptor (audit, soft delete) · Global query filter (multi-company, soft delete) · Compiled query dan compiled model · ExecuteUpdate/ExecuteDelete dan bulk operation · Temporal table dan value converter · Performa EF Core
- **[51 · Aspire lanjutan & cloud-native .NET](01-aspnet-core/bagian-7-topik-khusus/51-aspire-lanjutan-dan-cloud-native-dotnet/README.md)** · 6 jam · Belum ditulis
  - AppHost dan integrasi · Service defaults: telemetry, resilience, health · Deploy dari Aspire (azd, Kubernetes) · Polyglot di Aspire
- **[52 · Workflow & approval engine](01-aspnet-core/bagian-7-topik-khusus/52-workflow-dan-approval-engine/README.md)** · 6 jam · Belum ditulis
  - State machine · Approval bertingkat yang bisa dikonfigurasi · Delegasi dan eskalasi · Audit · Integrasi notifikasi
- **[53 · UI internal dengan Razor Pages & Blazor SSR (opsional)](01-aspnet-core/bagian-7-topik-khusus/53-ui-internal-razor-pages-dan-blazor/README.md)** · 5 jam · Belum ditulis
  - Kapan server-side UI cocok untuk sistem internal · Razor Pages · Blazor static SSR dan interaktivitas · Autentikasi dengan Entra ID

### Capstone · [Mini ERP Manufaktur](01-aspnet-core/capstone-erp-manufaktur/README.md) · Draft

| Milestone | Dikerjakan setelah | Fase | Estimasi | Isi |
|---|---|---|---|---|
| M1 | Bagian II | 3 | 15 jam | Domain inti, persistence, dan transaksi |
| M2 | Bagian III | 4 | 20 jam | Security, testing, caching, background job, messaging, integrasi pihak ketiga |
| M3 | Bagian IV | 5 | 20 jam | Refactor ke modular monolith + DDD, ekstrak satu service, GraphQL/real-time |
| M4 | Bagian V | 6 | 15 jam | Container, CI/CD, observability, deploy ke Kubernetes/cloud |
| M5 | Bagian VI–VII | 7 | 20 jam | Integrasi lokal, legacy, fitur AI, hardening akhir |

---

## 02 · Track [Spring Boot](02-spring-boot/README.md) (Java)

**Profil industri:** Perbankan, telekomunikasi, BUMN, e-commerce skala besar · **Capstone:** [Mini Core Banking](02-spring-boot/capstone-core-banking/README.md)

### Bagian I · [Bahasa dari nol (Java)](02-spring-boot/bagian-1-bahasa-java/README.md) · Fase 2 · ±69 jam

- **[01 · Persiapan & program pertama](02-spring-boot/bagian-1-bahasa-java/01-persiapan-dan-program-pertama/README.md)** · 3 jam · Belum ditulis
  - Install JDK 25 (Temurin) dan IntelliJ IDEA / VS Code · JDK vs JRE vs JVM · Source → bytecode → JVM → JIT (HotSpot) · javac dan java, menjalankan file sumber langsung (java Hello.java), JShell · Compact source files dan instance main method (Java 25) · Debugging dasar
- **[02 · Variabel, tipe data & operator](02-spring-boot/bagian-1-bahasa-java/02-variabel-tipe-data-dan-operator/README.md)** · 4 jam · Belum ditulis
  - Variabel dan final · Delapan tipe primitif dan wrapper class (autoboxing) · Reference type, stack vs heap · var dan type inference · Casting dan parsing (Integer.parseInt) · Operator · Scanner, System.out.printf, text block
- **[03 · Control flow](02-spring-boot/bagian-1-bahasa-java/03-control-flow/README.md)** · 3 jam · Belum ditulis
  - if/else dan ternary · switch klasik vs switch expression (->, yield) · for, enhanced for, while, do-while · break berlabel · Guard clause
- **[04 · Method & function](02-spring-boot/bagian-1-bahasa-java/04-method-dan-function/README.md)** · 4 jam · Belum ditulis
  - Method dan return type · Pass-by-value (termasuk untuk reference) · Overloading dan varargs · static vs instance · Rekursi dan scope
- **[05 · Collections & struktur data](02-spring-boot/bagian-1-bahasa-java/05-collections-dan-struktur-data/README.md)** · 5 jam · Belum ditulis
  - Array · Collections Framework: List (ArrayList, LinkedList), Set (HashSet, TreeSet), Map (HashMap, TreeMap, LinkedHashMap), Deque · Sequenced Collections · Immutable collection (List.of) · equals dan hashCode · Pengantar Big-O
- **[06 · String, tanggal-waktu, angka & uang](02-spring-boot/bagian-1-bahasa-java/06-string-tanggal-waktu-angka-dan-uang/README.md)** · 5 jam · Belum ditulis
  - String immutability, StringBuilder, String.format dan Locale · BigDecimal untuk uang: scale dan RoundingMode · java.time: LocalDate, LocalDateTime, Instant, ZonedDateTime · ZoneId.of("Asia/Jakarta") dan Clock untuk testability · Regex dasar
- **[07 · OOP 1: class, object & encapsulation](02-spring-boot/bagian-1-bahasa-java/07-oop-class-object-dan-encapsulation/README.md)** · 4 jam · Belum ditulis
  - Class dan object · Field, constructor, this · Access modifier dan package · Getter/setter dan encapsulation · static dan record · Object lifecycle dan pengantar garbage collection
- **[08 · OOP 2: inheritance, polymorphism & interface](02-spring-boot/bagian-1-bahasa-java/08-oop-inheritance-polymorphism-dan-interface/README.md)** · 4 jam · Belum ditulis
  - extends dan super · Method overriding dan @Override · Abstract class · Interface (default dan static method) · Sealed class/interface · Polymorphism, composition over inheritance, method dari Object
- **[09 · Error handling](02-spring-boot/bagian-1-bahasa-java/09-error-handling/README.md)** · 4 jam · Belum ditulis
  - Hierarki Throwable · Checked vs unchecked exception · try/catch/finally dan multi-catch · try-with-resources dan AutoCloseable · Custom exception dan cause chaining · Kapan exception vs Result pattern
- **[10 · Generics & null safety](02-spring-boot/bagian-1-bahasa-java/10-generics-dan-null-safety/README.md)** · 5 jam · Belum ditulis
  - Generic class dan method · Bounded type dan wildcard (PECS) · Type erasure · null dan NullPointerException · Optional (dan kapan tidak memakainya) · JSpecify (@Nullable, @NullMarked) di Spring Framework 7
- **[11 · Functional programming & immutability](02-spring-boot/bagian-1-bahasa-java/11-functional-programming-dan-immutability/README.md)** · 5 jam · Belum ditulis
  - Lambda dan functional interface (Function, Predicate, Supplier, Consumer) · Method reference · Stream API: map, filter, reduce, collect, Collectors · Lazy evaluation dan Stream Gatherers · record dan immutability
- **[12 · Pattern matching & fitur modern](02-spring-boot/bagian-1-bahasa-java/12-pattern-matching-dan-fitur-modern/README.md)** · 4 jam · Belum ditulis
  - Pattern matching instanceof · Record pattern · Pattern matching for switch dengan sealed hierarchy (data-oriented programming) · Unnamed variable _ · Primitive pattern (preview) · Sorotan fitur Java 21–25
- **[13 · Asynchronous & concurrency](02-spring-boot/bagian-1-bahasa-java/13-asynchronous-dan-concurrency/README.md)** · 6 jam · Belum ditulis
  - Thread dan Runnable · ExecutorService, Future, CompletableFuture · Virtual threads (Project Loom) dan pinning · Sinkronisasi: synchronized, ReentrantLock, atomic, concurrent collections · Structured concurrency (preview) dan scoped values
- **[14 · Package, build tool & struktur project](02-spring-boot/bagian-1-bahasa-java/14-package-build-tool-dan-struktur-project/README.md)** · 4 jam · Belum ditulis
  - Maven: pom.xml, koordinat, dependency scope · Lifecycle dan plugin, multi-module, Maven Wrapper · Gradle (Kotlin DSL) sebagai pembanding · JAR, classpath, pengantar module system (JPMS) · Konvensi src/main/java
- **[15 · Unit testing & TDD dasar](02-spring-boot/bagian-1-bahasa-java/15-unit-testing-dan-tdd-dasar/README.md)** · 4 jam · Belum ditulis
  - Kenapa testing dan piramida test · JUnit Jupiter: @Test dan @ParameterizedTest · Pola Arrange-Act-Assert dan AssertJ · Mockito · Siklus TDD red-green-refactor · Code coverage (JaCoCo)
- **[16 · Clean code, SOLID & design patterns](02-spring-boot/bagian-1-bahasa-java/16-clean-code-solid-dan-design-patterns/README.md)** · 5 jam · Belum ditulis
  - Penamaan dan method kecil, DRY/KISS/YAGNI · SOLID dengan contoh Java · Pola creational, structural, dan behavioral · Pola yang dipakai Spring sendiri (Template Method di JdbcTemplate, Proxy di AOP) · Refactoring dasar

### Bagian II · [Fondasi framework](02-spring-boot/bagian-2-fondasi-framework/README.md) · Fase 3 · ±45 jam

- **[17 · Mengenal framework & anatomi project](02-spring-boot/bagian-2-fondasi-framework/17-mengenal-framework-dan-anatomi-project/README.md)** · 3 jam · Belum ditulis
  - Spring Framework vs Spring Boot · Spring Initializr dan struktur project · Auto-configuration dan starter · @SpringBootApplication dan embedded Tomcat · DevTools · Package-by-feature vs package-by-layer
- **[18 · Dependency Injection & IoC](02-spring-boot/bagian-2-fondasi-framework/18-dependency-injection-dan-ioc/README.md)** · 5 jam · Belum ditulis
  - IoC container dan ApplicationContext · Component scanning: @Component, @Service, @Repository · @Configuration dan @Bean · Constructor injection (kenapa bukan field injection) · Bean scope, @Qualifier, @Primary · @Profile, conditional bean, bean lifecycle
- **[19 · Configuration & environment](02-spring-boot/bagian-2-fondasi-framework/19-configuration-dan-environment/README.md)** · 4 jam · Belum ditulis
  - application.yml/.properties · Profiles · Urutan prioritas property dan externalized config · @ConfigurationProperties dengan validasi; @Value dan keterbatasannya · Secrets: environment variable, pengantar Vault
- **[20 · REST API: routing, DTO, pagination & versioning](02-spring-boot/bagian-2-fondasi-framework/20-rest-api-routing-dto-pagination-dan-versioning/README.md)** · 5 jam · Belum ditulis
  - @RestController, @GetMapping dkk, @PathVariable, @RequestParam, @RequestBody · ResponseEntity · DTO dengan record dan mapping (manual/MapStruct) · Jackson 3 dan konvensi JSON · Pagination (Pageable, offset vs cursor) · API versioning bawaan Spring Framework 7
- **[21 · Validation, error handling & dokumentasi API](02-spring-boot/bagian-2-fondasi-framework/21-validation-error-handling-dan-dokumentasi-api/README.md)** · 5 jam · Belum ditulis
  - Jakarta Bean Validation (@Valid, constraint custom) · @RestControllerAdvice dan @ExceptionHandler · ProblemDetail (RFC 9457) · springdoc-openapi dan Swagger UI
- **[22 · Request pipeline & cross-cutting concerns](02-spring-boot/bagian-2-fondasi-framework/22-request-pipeline-dan-cross-cutting-concerns/README.md)** · 5 jam · Belum ditulis
  - Servlet filter vs HandlerInterceptor vs AOP (@Aspect) · Urutan eksekusi · SLF4J + Logback dan structured logging (JSON) bawaan Spring Boot · MDC dan correlation ID · CORS dasar
- **[23 · Data access 1: ORM & migrations](02-spring-boot/bagian-2-fondasi-framework/23-data-access-orm-dan-migrations/README.md)** · 6 jam · Belum ditulis
  - JPA vs Hibernate vs Spring Data JPA · @Entity, @Id, generation strategy · JpaRepository, derived query, @Query · Persistence context dan entity state · Flyway migrations · Koneksi ke PostgreSQL di container
- **[24 · Data access 2: relasi & performa query](02-spring-boot/bagian-2-fondasi-framework/24-data-access-relasi-dan-performa-query/README.md)** · 6 jam · Belum ditulis
  - @OneToMany, @ManyToOne, @ManyToMany · Fetch type LAZY/EAGER · N+1 dan solusinya: fetch join, @EntityGraph, batch size · Projection (interface/record DTO) · JdbcClient untuk query kompleks · Index dan EXPLAIN ANALYZE
- **[25 · Data access 3: transaksi, concurrency & idempotency](02-spring-boot/bagian-2-fondasi-framework/25-data-access-transaksi-concurrency-dan-idempotency/README.md)** · 6 jam · Belum ditulis
  - @Transactional: propagation, isolation, rollback rule, jebakan self-invocation · Optimistic locking dengan @Version · Pessimistic lock (SELECT ... FOR UPDATE, @Lock) · Deadlock dan retry · Idempotency key · Studi kasus: transfer saldo yang aman

### Bagian III · [Production-ready](02-spring-boot/bagian-3-production-ready/README.md) · Fase 4 · ±54 jam

- **[26 · Authentication](02-spring-boot/bagian-3-production-ready/26-authentication/README.md)** · 7 jam · Belum ditulis
  - Arsitektur Spring Security: SecurityFilterChain, AuthenticationManager · PasswordEncoder · Form login vs stateless JWT · OAuth2 Resource Server dengan Keycloak · OAuth2 Client · Pengantar Spring Authorization Server dan MFA
- **[27 · Authorization](02-spring-boot/bagian-3-production-ready/27-authorization/README.md)** · 5 jam · Belum ditulis
  - authorizeHttpRequests · Method security (@PreAuthorize, SpEL) · Permission evaluator · Maker-checker (dual control) untuk transaksi bank · Data-level authorization
- **[28 · Security hardening & kepatuhan](02-spring-boot/bagian-3-production-ready/28-security-hardening-dan-kepatuhan/README.md)** · 6 jam · Belum ditulis
  - OWASP API Security Top 10 · CORS dan CSRF di Spring Security · Rate limiting (Bucket4j) · Enkripsi kolom sensitif (NIK, nomor rekening) dan key management · Masking data di log, audit trail (Spring Data Auditing, Envers) · UU PDP dan ketentuan OJK terkait keamanan informasi
- **[29 · Testing lanjutan](02-spring-boot/bagian-3-production-ready/29-testing-lanjutan/README.md)** · 7 jam · Belum ditulis
  - @SpringBootTest dan test slices (@WebMvcTest, @DataJpaTest) · Testcontainers dan @ServiceConnection · MockMvc dan RestTestClient · Spring Cloud Contract · ArchUnit · Mutation testing (PIT)
- **[30 · Caching](02-spring-boot/bagian-3-production-ready/30-caching/README.md)** · 5 jam · Belum ditulis
  - Spring Cache abstraction (@Cacheable, @CacheEvict) · Caffeine (lokal) dan Redis (terdistribusi) · TTL dan serialization · Cache stampede · Apa yang tidak boleh di-cache di sistem keuangan
- **[31 · Background jobs & scheduling](02-spring-boot/bagian-3-production-ready/31-background-jobs-dan-scheduling/README.md)** · 5 jam · Belum ditulis
  - @Async dan executor (virtual threads) · @Scheduled dan cron · ShedLock untuk cluster · Pengantar Spring Batch: job, step, chunk · Graceful shutdown
- **[32 · Messaging & event-driven](02-spring-boot/bagian-3-production-ready/32-messaging-dan-event-driven/README.md)** · 8 jam · Belum ditulis
  - Kafka: topic, partition, offset, consumer group, ordering · Spring for Apache Kafka · Exactly-once semantics dan transaksi Kafka · RabbitMQ dengan Spring AMQP · Outbox pattern dan Debezium CDC · DLQ, retry topic, pengantar Schema Registry
- **[33 · HTTP client, integrasi pihak ketiga & resilience](02-spring-boot/bagian-3-production-ready/33-http-client-integrasi-pihak-ketiga-dan-resilience/README.md)** · 6 jam · Belum ditulis
  - RestClient · HTTP Interface client (@HttpExchange) · RestTemplate (deprecated, untuk codebase lama) · Resilience4j serta @Retryable/@ConcurrencyLimit di Spring Framework 7 · Webhook dan verifikasi signature
- **[34 · File, dokumen & notifikasi](02-spring-boot/bagian-3-production-ready/34-file-dokumen-dan-notifikasi/README.md)** · 5 jam · Belum ditulis
  - Upload multipart dan streaming · Object storage S3 (SeaweedFS untuk lokal) · Generate PDF (JasperReports/OpenPDF) untuk e-statement · Email (JavaMailSender + Mailpit) · Pengantar SMS dan push notification

### Bagian IV · [Arsitektur](02-spring-boot/bagian-4-arsitektur/README.md) · Fase 5 · ±54 jam

- **[35 · Arsitektur aplikasi: Layered, Clean, Hexagonal & Vertical Slice](02-spring-boot/bagian-4-arsitektur/35-arsitektur-aplikasi/README.md)** · 7 jam · Belum ditulis
  - Layered architecture dan masalahnya · Clean Architecture dan dependency rule · Hexagonal (ports & adapters) · Vertical Slice · Package-by-feature dan ArchUnit untuk menjaga aturan · Kapan memakai yang mana
- **[36 · Domain-Driven Design](02-spring-boot/bagian-4-arsitektur/36-domain-driven-design/README.md)** · 8 jam · Belum ditulis
  - Strategic DDD: ubiquitous language, bounded context, context map · Tactical DDD: entity, value object, aggregate dan invariant, domain service, domain event, repository · Anemic vs rich domain model · Aggregate Account dan Ledger · jMolecules (opsional)
- **[37 · Modular monolith](02-spring-boot/bagian-4-arsitektur/37-modular-monolith/README.md)** · 7 jam · Belum ditulis
  - Spring Modulith: struktur modul · ApplicationModules.verify() · Event publication registry · Dokumentasi modul otomatis · Test per modul
- **[38 · CQRS & event sourcing](02-spring-boot/bagian-4-arsitektur/38-cqrs-dan-event-sourcing/README.md)** · 7 jam · Belum ditulis
  - Command vs query, read model · CQRS tanpa library · Event sourcing untuk ledger (audit by design) · Projection dan snapshot · Kapan TIDAK memakainya
- **[39 · Microservices](02-spring-boot/bagian-4-arsitektur/39-microservices/README.md)** · 10 jam · Belum ditulis
  - Dekomposisi dari modular monolith · Spring Cloud Gateway · Spring gRPC · Service discovery (Kubernetes vs Eureka) dan Spring Cloud Config · Saga (orchestration vs choreography) · Distributed tracing
- **[40 · GraphQL & real-time](02-spring-boot/bagian-4-arsitektur/40-graphql-dan-real-time/README.md)** · 7 jam · Belum ditulis
  - Spring for GraphQL: schema-first, @QueryMapping, @BatchMapping · WebSocket dan STOMP · Server-Sent Events (SseEmitter) untuk notifikasi
- **[41 · Performance & scalability](02-spring-boot/bagian-4-arsitektur/41-performance-dan-scalability/README.md)** · 8 jam · Belum ditulis
  - JFR, JDK Mission Control, async-profiler · GC (G1, ZGC) dan tuning dasar · Virtual threads vs thread pool · Connection pooling (HikariCP) · GraalVM native image dan AOT cache (Project Leyden) · Load test dengan k6

### Bagian V · [DevOps & operasi](02-spring-boot/bagian-5-devops/README.md) · Fase 6 · ±33 jam

- **[42 · Containerization & local development](02-spring-boot/bagian-5-devops/42-containerization-dan-local-development/README.md)** · 5 jam · Belum ditulis
  - Dockerfile multi-stage dan layered JAR · Buildpacks (spring-boot:build-image) dan Jib · User non-root dan ukuran image · Spring Boot Docker Compose support · Testcontainers saat development
- **[43 · CI/CD & supply chain security](02-spring-boot/bagian-5-devops/43-ci-cd-dan-supply-chain-security/README.md)** · 6 jam · Belum ditulis
  - GitHub Actions: workflow, job, matrix, cache Maven · Build, test, coverage otomatis · Code scanning (CodeQL), Dependabot, OWASP Dependency-Check · SBOM, build dan push image (GHCR), image signing (cosign) · Environment, approval, versioning, release
- **[44 · Observability](02-spring-boot/bagian-5-devops/44-observability/README.md)** · 6 jam · Belum ditulis
  - Tiga pilar: log, metric, trace · Micrometer (Observation API) dan OpenTelemetry · Actuator · Prometheus, Grafana, Loki, Tempo · Health group untuk Kubernetes · SLI/SLO dan alerting
- **[45 · Kubernetes](02-spring-boot/bagian-5-devops/45-kubernetes/README.md)** · 8 jam · Belum ditulis
  - Arsitektur: control plane, node, pod · Deployment, Service, Ingress/Gateway API · ConfigMap, Secret, probe, resource request/limit, HPA · Helm chart dan GitOps dengan Argo CD · Graceful shutdown dan probe Actuator · Catatan OpenShift untuk lingkungan bank
- **[46 · Cloud deployment & operasi production](02-spring-boot/bagian-5-devops/46-cloud-deployment-dan-operasi-production/README.md)** · 8 jam · Belum ditulis
  - AWS EKS/ECS, RDS PostgreSQL, MSK, Secrets Manager, IAM role · Terraform · Kubernetes on-prem untuk bank dan ketentuan OJK · Zero-downtime deployment dan migrasi expand/contract · Feature flags · Backup, disaster recovery, runbook, incident response

### Bagian VI · [Integrasi](02-spring-boot/bagian-6-integrasi/README.md) · Fase 7 · ±24 jam

- **[47 · Integrasi layanan Indonesia](02-spring-boot/bagian-6-integrasi/47-integrasi-layanan-indonesia/README.md)** · 8 jam · Belum ditulis
  - SNAP BI: access token B2B (signature asimetris) dan signature simetris transaksi · Header X-TIMESTAMP, X-SIGNATURE, X-EXTERNAL-ID, dan kode respons · QRIS: payload EMVCo MPM (TLV, CRC16), statis vs dinamis · BI-FAST (simulasi alur) · Simulator lokal untuk semua integrasi
- **[48 · Integrasi & modernisasi legacy](02-spring-boot/bagian-6-integrasi/48-integrasi-dan-modernisasi-legacy/README.md)** · 8 jam · Belum ditulis
  - ISO 8583 dengan jPOS (MTI, bitmap, data element) untuk channel ATM/EDC · SOAP dengan Spring Web Services · File batch via SFTP (Spring Integration) · Strangler fig dan anti-corruption layer
- **[49 · AI/LLM](02-spring-boot/bagian-6-integrasi/49-ai-llm/README.md)** · 8 jam · Belum ditulis
  - Konsep: token, embedding, RAG, tool calling, MCP · Spring AI 2.0: ChatClient, advisor, structured output · Tool calling dan RAG dengan PGvector · MCP server/client · Model lokal (Ollama) · Guardrails, biaya, evaluasi

### Bagian VII · [Topik khusus track](02-spring-boot/bagian-7-topik-khusus/README.md) · Fase 7 · ±23 jam

- **[50 · Spring Batch lanjutan](02-spring-boot/bagian-7-topik-khusus/50-spring-batch-lanjutan/README.md)** · 6 jam · Belum ditulis
  - Job, step, chunk-oriented processing · Reader, processor, writer · Restart, skip, retry · Partitioning dan paralelisme · Job repository · Desain EOD: cut-off dan business date
- **[51 · Reactive dengan WebFlux & R2DBC](02-spring-boot/bagian-7-topik-khusus/51-reactive-webflux-dan-r2dbc/README.md)** · 6 jam · Belum ditulis
  - Reactor: Mono, Flux, backpressure · Spring WebFlux · R2DBC · Kapan reactive masih relevan di era virtual threads
- **[52 · JVM internals & troubleshooting production](02-spring-boot/bagian-7-topik-khusus/52-jvm-internals-dan-troubleshooting-production/README.md)** · 6 jam · Belum ditulis
  - Memory area JVM dan class loading · GC log · Analisis heap dump dan thread dump · Memory leak dan CPU tinggi · Tools: jcmd, JFR, Eclipse MAT
- **[53 · Kotlin untuk developer Spring (opsional)](02-spring-boot/bagian-7-topik-khusus/53-kotlin-untuk-developer-spring/README.md)** · 5 jam · Belum ditulis
  - Dasar Kotlin · Null safety dan data class · Pengantar coroutines · Spring Boot dengan Kotlin

### Capstone · [Mini Core Banking](02-spring-boot/capstone-core-banking/README.md) · Draft

| Milestone | Dikerjakan setelah | Fase | Estimasi | Isi |
|---|---|---|---|---|
| M1 | Bagian II | 3 | 15 jam | Domain inti, persistence, dan transaksi |
| M2 | Bagian III | 4 | 20 jam | Security, testing, caching, background job, messaging, integrasi pihak ketiga |
| M3 | Bagian IV | 5 | 20 jam | Refactor ke modular monolith + DDD, ekstrak satu service, GraphQL/real-time |
| M4 | Bagian V | 6 | 15 jam | Container, CI/CD, observability, deploy ke Kubernetes/cloud |
| M5 | Bagian VI–VII | 7 | 20 jam | Integrasi lokal, legacy, fitur AI, hardening akhir |

---

## 03 · Track [NestJS](03-nestjs/README.md) (TypeScript)

**Profil industri:** Startup teknologi, SaaS, agensi digital, software house · **Capstone:** [SaaS Booking Multi-tenant](03-nestjs/capstone-saas-booking/README.md)

### Bagian I · [Bahasa dari nol (TypeScript)](03-nestjs/bagian-1-bahasa-typescript/README.md) · Fase 2 · ±69 jam

- **[01 · Persiapan & program pertama](03-nestjs/bagian-1-bahasa-typescript/01-persiapan-dan-program-pertama/README.md)** · 3 jam · Belum ditulis
  - Install Node.js 26 LTS (via nvm) dan VS Code · JavaScript vs TypeScript · V8, JIT, dan runtime Node.js; REPL · TypeScript compiler (tsc) dan tsconfig dasar · Menjalankan file .ts langsung dengan type stripping Node · Debugging di VS Code
- **[02 · Variabel, tipe data & operator](03-nestjs/bagian-1-bahasa-typescript/02-variabel-tipe-data-dan-operator/README.md)** · 4 jam · Belum ditulis
  - let dan const (dan kenapa menghindari var) · Tipe primitif JavaScript dan anotasi tipe TypeScript · Type inference · any vs unknown vs never · Operator, === vs ==, optional chaining, nullish coalescing · Template literal · Input/output di Node (process.argv, readline)
- **[03 · Control flow](03-nestjs/bagian-1-bahasa-typescript/03-control-flow/README.md)** · 3 jam · Belum ditulis
  - if/else dan ternary · switch · Truthy dan falsy · for, for...of vs for...in, while · break dan continue · Guard clause
- **[04 · Method & function](03-nestjs/bagian-1-bahasa-typescript/04-method-dan-function/README.md)** · 4 jam · Belum ditulis
  - Function declaration vs expression vs arrow function · Parameter default, optional, rest · Tipe parameter dan return, overload signature · Closure, lexical scope, hoisting · this di function biasa vs arrow function · Rekursi
- **[05 · Collections & struktur data](03-nestjs/bagian-1-bahasa-typescript/05-collections-dan-struktur-data/README.md)** · 5 jam · Belum ditulis
  - Array dan method dasarnya · Tuple · Object sebagai dictionary vs Map, Set, WeakMap · Record<K, V> · Immutability: readonly array, as const · Pengantar Big-O
- **[06 · String, tanggal-waktu, angka & uang](03-nestjs/bagian-1-bahasa-typescript/06-string-tanggal-waktu-angka-dan-uang/README.md)** · 5 jam · Belum ditulis
  - String dan method-nya · Intl.NumberFormat dan Intl.DateTimeFormat dengan locale id-ID · Jebakan floating-point (0.1 + 0.2) · Uang dalam minor unit, bigint, atau library desimal · Date dan masalahnya, Temporal API, date-fns, zona waktu · Regex dasar
- **[07 · OOP 1: class, object & encapsulation](03-nestjs/bagian-1-bahasa-typescript/07-oop-class-object-dan-encapsulation/README.md)** · 4 jam · Belum ditulis
  - Class, constructor, field · Access modifier (public/private/protected) dan #private · Parameter properties · Getter/setter dan static · interface vs type alias · Object literal vs class
- **[08 · OOP 2: inheritance, polymorphism & interface](03-nestjs/bagian-1-bahasa-typescript/08-oop-inheritance-polymorphism-dan-interface/README.md)** · 4 jam · Belum ditulis
  - extends dan super · Method overriding · Abstract class dan implements · Structural typing (duck typing) · Polymorphism dan mixin · Composition over inheritance
- **[09 · Error handling](03-nestjs/bagian-1-bahasa-typescript/09-error-handling/README.md)** · 4 jam · Belum ditulis
  - Error dan subclass-nya · try/catch/finally · Custom error class dan cause · Error di Promise dan async (unhandled rejection) · Result/Either pattern · using declaration (explicit resource management)
- **[10 · Generics & null safety](03-nestjs/bagian-1-bahasa-typescript/10-generics-dan-null-safety/README.md)** · 5 jam · Belum ditulis
  - Generic function, class, interface · Constraint (extends) · strictNullChecks · Union, intersection, type narrowing · Utility types (Partial, Pick, Omit, Record), keyof, typeof · Pengantar mapped type dan conditional type
- **[11 · Functional programming & immutability](03-nestjs/bagian-1-bahasa-typescript/11-functional-programming-dan-immutability/README.md)** · 5 jam · Belum ditulis
  - Function sebagai first-class citizen · Higher-order function · map, filter, reduce · Immutability: spread, Object.freeze, readonly · Pure function · Pengantar currying dan composition
- **[12 · Pattern matching & fitur modern](03-nestjs/bagian-1-bahasa-typescript/12-pattern-matching-dan-fitur-modern/README.md)** · 4 jam · Belum ditulis
  - Discriminated union dan exhaustive check dengan never · Type guard dan assertion function · satisfies · Template literal type · Decorator: experimental vs standar TC39 (fondasi NestJS)
- **[13 · Asynchronous & concurrency](03-nestjs/bagian-1-bahasa-typescript/13-asynchronous-dan-concurrency/README.md)** · 6 jam · Belum ditulis
  - Single-threaded dan event loop: call stack, task queue, microtask · Callback dan callback hell · Promise: then, all, allSettled, race · async/await dan error handling · AbortController · Worker threads untuk beban CPU-bound
- **[14 · Package, build tool & struktur project](03-nestjs/bagian-1-bahasa-typescript/14-package-build-tool-dan-struktur-project/README.md)** · 4 jam · Belum ditulis
  - package.json, scripts, semver, lockfile · npm vs pnpm · ESM vs CommonJS · tsconfig.json: target, module, strict · Linting dan formatting · Struktur folder dan pengantar pnpm workspace
- **[15 · Unit testing & TDD dasar](03-nestjs/bagian-1-bahasa-typescript/15-unit-testing-dan-tdd-dasar/README.md)** · 4 jam · Belum ditulis
  - Kenapa testing dan piramida test · Vitest: describe, it, expect · Pola Arrange-Act-Assert · Mocking (vi.fn, vi.mock) · Siklus TDD red-green-refactor · Code coverage
- **[16 · Clean code, SOLID & design patterns](03-nestjs/bagian-1-bahasa-typescript/16-clean-code-solid-dan-design-patterns/README.md)** · 5 jam · Belum ditulis
  - Penamaan dan function kecil, DRY/KISS/YAGNI · SOLID dengan contoh TypeScript · Pola creational, structural, dan behavioral · Pola yang dipakai NestJS (Decorator, Module, Strategy di Passport) · Refactoring dasar

### Bagian II · [Fondasi framework](03-nestjs/bagian-2-fondasi-framework/README.md) · Fase 3 · ±45 jam

- **[17 · Mengenal framework & anatomi project](03-nestjs/bagian-2-fondasi-framework/17-mengenal-framework-dan-anatomi-project/README.md)** · 3 jam · Belum ditulis
  - Filosofi NestJS (opinionated, terinspirasi Angular) · Nest CLI: nest new, nest generate · main.ts dan bootstrap · Module, controller, provider · Platform Express vs Fastify · ESM vs CommonJS di NestJS 12
- **[18 · Dependency Injection & IoC](03-nestjs/bagian-2-fondasi-framework/18-dependency-injection-dan-ioc/README.md)** · 5 jam · Belum ditulis
  - Provider dan @Injectable · Module: imports, exports, providers · Custom provider: useClass, useValue, useFactory, useExisting · Injection token · Scope DEFAULT/REQUEST/TRANSIENT dan dampaknya · Dynamic module (forRoot/forRootAsync), circular dependency dan forwardRef
- **[19 · Configuration & environment](03-nestjs/bagian-2-fondasi-framework/19-configuration-dan-environment/README.md)** · 4 jam · Belum ditulis
  - @nestjs/config, .env, ConfigService · Validasi environment dengan Standard Schema (Zod) · Config namespace dan typed config · Konfigurasi per environment
- **[20 · REST API: routing, DTO, pagination & versioning](03-nestjs/bagian-2-fondasi-framework/20-rest-api-routing-dto-pagination-dan-versioning/README.md)** · 5 jam · Belum ditulis
  - @Controller, @Get dkk, @Param, @Query, @Body · DTO, serialization, response shaping · Status code dan header · Pagination (offset vs cursor), filtering, sorting · Versioning (URI, header, media type)
- **[21 · Validation, error handling & dokumentasi API](03-nestjs/bagian-2-fondasi-framework/21-validation-error-handling-dan-dokumentasi-api/README.md)** · 5 jam · Belum ditulis
  - Validasi dengan Standard Schema (Zod) di NestJS 12 · ValidationPipe dan class-validator (codebase lama) · Exception filter global dan format error konsisten (RFC 9457) · @nestjs/swagger
- **[22 · Request pipeline & cross-cutting concerns](03-nestjs/bagian-2-fondasi-framework/22-request-pipeline-dan-cross-cutting-concerns/README.md)** · 5 jam · Belum ditulis
  - Lifecycle request: middleware → guard → interceptor → pipe → handler → interceptor → exception filter · Custom decorator · Logging dengan Pino (nestjs-pino) · Correlation ID dengan AsyncLocalStorage · CORS dasar
- **[23 · Data access 1: ORM & migrations](03-nestjs/bagian-2-fondasi-framework/23-data-access-orm-dan-migrations/README.md)** · 6 jam · Belum ditulis
  - Prisma: schema.prisma, Prisma Client, CRUD · prisma migrate dan seeding · Integrasi Prisma di NestJS (PrismaService) · TypeORM sebagai pembanding: entity, repository, migration · Koneksi ke PostgreSQL di container
- **[24 · Data access 2: relasi & performa query](03-nestjs/bagian-2-fondasi-framework/24-data-access-relasi-dan-performa-query/README.md)** · 6 jam · Belum ditulis
  - Relasi di Prisma · include vs select · N+1 dan solusinya · Pagination yang efisien · TypedSQL dan $queryRaw (dan bahaya SQL injection) · Index dan EXPLAIN ANALYZE
- **[25 · Data access 3: transaksi, concurrency & idempotency](03-nestjs/bagian-2-fondasi-framework/25-data-access-transaksi-concurrency-dan-idempotency/README.md)** · 6 jam · Belum ditulis
  - Interactive transaction ($transaction) dan isolation level · Optimistic locking dengan kolom version · SELECT ... FOR UPDATE dan advisory lock PostgreSQL · Idempotency key · Studi kasus: mencegah double-booking

### Bagian III · [Production-ready](03-nestjs/bagian-3-production-ready/README.md) · Fase 4 · ±54 jam

- **[26 · Authentication](03-nestjs/bagian-3-production-ready/26-authentication/README.md)** · 7 jam · Belum ditulis
  - Password hashing (Argon2/bcrypt) · Passport strategy (local, JWT) · Access token dan refresh token rotation · Guard autentikasi global dan @Public() · OAuth2 social login · Integrasi Keycloak (OIDC)
- **[27 · Authorization](03-nestjs/bagian-3-production-ready/27-authorization/README.md)** · 5 jam · Belum ditulis
  - Guard dan metadata (@Roles()) · RBAC · ABAC dengan CASL · Otorisasi per tenant · Policy terpusat
- **[28 · Security hardening & kepatuhan](03-nestjs/bagian-3-production-ready/28-security-hardening-dan-kepatuhan/README.md)** · 6 jam · Belum ditulis
  - OWASP API Security Top 10 · helmet dan CORS · @nestjs/throttler dan rate limit per tenant · Validasi input dan mass assignment · Secret management dan audit trail · UU PDP
- **[29 · Testing lanjutan](03-nestjs/bagian-3-production-ready/29-testing-lanjutan/README.md)** · 7 jam · Belum ditulis
  - Test.createTestingModule dan override provider · E2E dengan Supertest · Testcontainers (PostgreSQL, Redis) · Contract test (Pact) · Test isolasi multi-tenant
- **[30 · Caching](03-nestjs/bagian-3-production-ready/30-caching/README.md)** · 5 jam · Belum ditulis
  - @nestjs/cache-manager dan Redis · Cache interceptor · Cache key per tenant · Invalidasi · ETag
- **[31 · Background jobs & scheduling](03-nestjs/bagian-3-production-ready/31-background-jobs-dan-scheduling/README.md)** · 5 jam · Belum ditulis
  - @nestjs/schedule: cron, interval, timeout · BullMQ via @nestjs/bullmq: queue, worker, delayed job · Retry, backoff, concurrency · Bull Board · Graceful shutdown
- **[32 · Messaging & event-driven](03-nestjs/bagian-3-production-ready/32-messaging-dan-event-driven/README.md)** · 8 jam · Belum ditulis
  - Event emitter internal (@nestjs/event-emitter) · Nest microservices transport (NATS, RabbitMQ) · Message pattern vs event pattern · Outbox pattern dan idempotent consumer · Dead-letter queue
- **[33 · HTTP client, integrasi pihak ketiga & resilience](03-nestjs/bagian-3-production-ready/33-http-client-integrasi-pihak-ketiga-dan-resilience/README.md)** · 6 jam · Belum ditulis
  - fetch bawaan Node dan @nestjs/axios · Timeout, retry, circuit breaker dengan cockatiel · Menerima webhook: raw body, verifikasi signature, idempotency
- **[34 · File, dokumen & notifikasi](03-nestjs/bagian-3-production-ready/34-file-dokumen-dan-notifikasi/README.md)** · 5 jam · Belum ditulis
  - Upload (multer/streaming) dan validasi · Object storage S3-compatible/GCS (SeaweedFS untuk lokal) · Signed URL · Email (Nodemailer + Mailpit) · Pengantar WhatsApp

### Bagian IV · [Arsitektur](03-nestjs/bagian-4-arsitektur/README.md) · Fase 5 · ±54 jam

- **[35 · Arsitektur aplikasi: Layered, Clean, Hexagonal & Vertical Slice](03-nestjs/bagian-4-arsitektur/35-arsitektur-aplikasi/README.md)** · 7 jam · Belum ditulis
  - Layered architecture dan masalahnya · Clean Architecture dan dependency rule · Hexagonal (ports & adapters) · Vertical Slice · Module per feature dan batas layer di NestJS · Kapan memakai yang mana
- **[36 · Domain-Driven Design](03-nestjs/bagian-4-arsitektur/36-domain-driven-design/README.md)** · 8 jam · Belum ditulis
  - Strategic DDD: ubiquitous language, bounded context, context map · Tactical DDD: entity, value object, aggregate dan invariant, domain service, domain event, repository · Anemic vs rich domain model · Aggregate Booking dan Tenant dalam TypeScript
- **[37 · Modular monolith](03-nestjs/bagian-4-arsitektur/37-modular-monolith/README.md)** · 7 jam · Belum ditulis
  - Nest module sebagai batas modul · Public API modul · dependency-cruiser untuk menegakkan aturan · Event antarmodul
- **[38 · CQRS & event sourcing](03-nestjs/bagian-4-arsitektur/38-cqrs-dan-event-sourcing/README.md)** · 7 jam · Belum ditulis
  - Command vs query, read model · @nestjs/cqrs: CommandBus, QueryBus, EventBus, saga · Event sourcing: event store, projection, snapshot · Kapan TIDAK memakainya
- **[39 · Microservices](03-nestjs/bagian-4-arsitektur/39-microservices/README.md)** · 10 jam · Belum ditulis
  - Nest microservices: transport TCP, NATS, RabbitMQ, Kafka, gRPC · Hybrid application · API gateway · Saga · Kapan microservices tidak diperlukan
- **[40 · GraphQL & real-time](03-nestjs/bagian-4-arsitektur/40-graphql-dan-real-time/README.md)** · 7 jam · Belum ditulis
  - @nestjs/graphql code-first: resolver, DataLoader, subscription · WebSocket gateway dengan Socket.IO, room per tenant · Redis adapter untuk scale-out · Server-Sent Events
- **[41 · Performance & scalability](03-nestjs/bagian-4-arsitektur/41-performance-dan-scalability/README.md)** · 8 jam · Belum ditulis
  - clinic.js dan --cpu-prof · Event loop lag dan blocking · Fastify adapter · Cluster mode dan worker threads · Connection pooling (Prisma) · Load test dengan k6

### Bagian V · [DevOps & operasi](03-nestjs/bagian-5-devops/README.md) · Fase 6 · ±33 jam

- **[42 · Containerization & local development](03-nestjs/bagian-5-devops/42-containerization-dan-local-development/README.md)** · 5 jam · Belum ditulis
  - Dockerfile multi-stage untuk Node + pnpm · Image distroless/non-root · .dockerignore · Docker Compose untuk development (hot reload)
- **[43 · CI/CD & supply chain security](03-nestjs/bagian-5-devops/43-ci-cd-dan-supply-chain-security/README.md)** · 6 jam · Belum ditulis
  - GitHub Actions: workflow, job, matrix, cache pnpm · Build, test, coverage otomatis · Code scanning (CodeQL), Dependabot, pnpm audit · SBOM, build dan push image (GHCR), image signing (cosign) · Environment, approval, versioning, release
- **[44 · Observability](03-nestjs/bagian-5-devops/44-observability/README.md)** · 6 jam · Belum ditulis
  - Tiga pilar: log, metric, trace · OpenTelemetry Node SDK · Pino dan korelasi log-trace · @nestjs/terminus untuk health check · Prometheus metrics dan Grafana · SLI/SLO
- **[45 · Kubernetes](03-nestjs/bagian-5-devops/45-kubernetes/README.md)** · 8 jam · Belum ditulis
  - Arsitektur: control plane, node, pod · Deployment, Service, Ingress/Gateway API · ConfigMap, Secret, probe, resource request/limit, HPA · Helm chart dan GitOps dengan Argo CD · Scaling worker BullMQ terpisah dari API
- **[46 · Cloud deployment & operasi production](03-nestjs/bagian-5-devops/46-cloud-deployment-dan-operasi-production/README.md)** · 8 jam · Belum ditulis
  - GCP Cloud Run, Cloud SQL, Pub/Sub, Secret Manager, Memorystore · Terraform · Serverless untuk webhook · Zero-downtime deployment dan migrasi expand/contract · Feature flags · Backup, disaster recovery, runbook, incident response

### Bagian VI · [Integrasi](03-nestjs/bagian-6-integrasi/README.md) · Fase 7 · ±24 jam

- **[47 · Integrasi layanan Indonesia](03-nestjs/bagian-6-integrasi/47-integrasi-layanan-indonesia/README.md)** · 8 jam · Belum ditulis
  - Midtrans dan Xendit: checkout, subscription/recurring, refund · Notifikasi webhook dan verifikasi signature · WhatsApp Business Platform (Cloud API): template message dan webhook · Email transaksional
- **[48 · Integrasi & modernisasi legacy](03-nestjs/bagian-6-integrasi/48-integrasi-dan-modernisasi-legacy/README.md)** · 8 jam · Belum ditulis
  - Migrasi bertahap Express/JavaScript → NestJS/TypeScript · Membungkus API lama dengan anti-corruption layer · Menangani integrasi pihak ketiga yang tidak andal
- **[49 · AI/LLM](03-nestjs/bagian-6-integrasi/49-ai-llm/README.md)** · 8 jam · Belum ditulis
  - Konsep: token, embedding, RAG, tool calling, MCP · Vercel AI SDK / LangChain.js dan streaming response · Tool calling dan RAG dengan pgvector · MCP server · Guardrails per tenant, biaya, evaluasi

### Bagian VII · [Topik khusus track](03-nestjs/bagian-7-topik-khusus/README.md) · Fase 7 · ±23 jam

- **[50 · Multi-tenancy lanjutan](03-nestjs/bagian-7-topik-khusus/50-multi-tenancy-lanjutan/README.md)** · 6 jam · Belum ditulis
  - Model: database-per-tenant, schema-per-tenant, shared + RLS · Tenant resolution: subdomain, header, JWT · Tenant context dengan AsyncLocalStorage (nestjs-cls) · Row-Level Security PostgreSQL dengan Prisma · Migrasi per tenant dan noisy neighbor
- **[51 · Node.js internals](03-nestjs/bagian-7-topik-khusus/51-nodejs-internals/README.md)** · 6 jam · Belum ditulis
  - Fase event loop dan libuv · Thread pool · Streams dan backpressure, Buffer · Memory leak dan heap snapshot · Diagnostics
- **[52 · Monorepo & shared library](03-nestjs/bagian-7-topik-khusus/52-monorepo-dan-shared-library/README.md)** · 6 jam · Belum ditulis
  - Nest monorepo mode vs pnpm workspace vs Nx/Turborepo · Shared library · Build dan deploy per app
- **[53 · Serverless NestJS](03-nestjs/bagian-7-topik-khusus/53-serverless-nestjs/README.md)** · 5 jam · Belum ditulis
  - Arsitektur serverless · NestJS di Cloud Run functions dan AWS Lambda · Cold start dan mitigasinya · Kapan serverless cocok

### Capstone · [SaaS Booking Multi-tenant](03-nestjs/capstone-saas-booking/README.md) · Draft

| Milestone | Dikerjakan setelah | Fase | Estimasi | Isi |
|---|---|---|---|---|
| M1 | Bagian II | 3 | 15 jam | Domain inti, persistence, dan transaksi |
| M2 | Bagian III | 4 | 20 jam | Security, testing, caching, background job, messaging, integrasi pihak ketiga |
| M3 | Bagian IV | 5 | 20 jam | Refactor ke modular monolith + DDD, ekstrak satu service, GraphQL/real-time |
| M4 | Bagian V | 6 | 15 jam | Container, CI/CD, observability, deploy ke Kubernetes/cloud |
| M5 | Bagian VI–VII | 7 | 20 jam | Integrasi lokal, legacy, fitur AI, hardening akhir |

---

## 04 · [Perbandingan](04-perbandingan/README.md) · Fase 8

- **[P01 · Filosofi, ekosistem & pasar kerja Indonesia](04-perbandingan/P01-filosofi-ekosistem-dan-pasar-kerja/README.md)** · 2 jam · Belum ditulis
- **[P02 · Rosetta Stone: satu konsep, tiga implementasi](04-perbandingan/P02-rosetta-stone/README.md)** · 3 jam · Belum ditulis
- **[P03 · Dependency injection & lifecycle](04-perbandingan/P03-dependency-injection-dan-lifecycle/README.md)** · 2 jam · Belum ditulis
- **[P04 · Request pipeline: middleware, filter, interceptor, guard](04-perbandingan/P04-request-pipeline/README.md)** · 2 jam · Belum ditulis
- **[P05 · Data access: EF Core vs JPA vs Prisma](04-perbandingan/P05-data-access-dan-orm/README.md)** · 3 jam · Belum ditulis
- **[P06 · Model concurrency: async/await vs virtual threads vs event loop](04-perbandingan/P06-model-concurrency/README.md)** · 3 jam · Belum ditulis
- **[P07 · Security & testing](04-perbandingan/P07-security-dan-testing/README.md)** · 2 jam · Belum ditulis
- **[P08 · Performa & footprint (benchmark sendiri)](04-perbandingan/P08-performa-dan-footprint/README.md)** · 4 jam · Belum ditulis
- **[P09 · Kapan memilih yang mana](04-perbandingan/P09-kapan-memilih-yang-mana/README.md)** · 2 jam · Belum ditulis

## 05 · [Lampiran](05-lampiran/README.md)

- **[Glosarium istilah](05-lampiran/glosarium.md)** · Fase 0 · Draft
- **[Cheat sheet CLI (dotnet, mvn, nest, docker, kubectl, git)](05-lampiran/cheat-sheet-cli.md)** · Fase 8 · Belum ditulis
- **[Troubleshooting lingkungan di Windows](05-lampiran/troubleshooting-windows.md)** · Fase 8 · Belum ditulis
- **[Bank soal interview: ASP.NET Core](05-lampiran/soal-interview-aspnet-core.md)** · Fase 8 · Belum ditulis
- **[Bank soal interview: Spring Boot](05-lampiran/soal-interview-spring-boot.md)** · Fase 8 · Belum ditulis
- **[Bank soal interview: NestJS](05-lampiran/soal-interview-nestjs.md)** · Fase 8 · Belum ditulis
- **[Daftar referensi resmi & bacaan lanjutan](05-lampiran/referensi.md)** · Fase 8 · Belum ditulis
