<!-- status:draft -->
# Glosarium istilah

> Glosarium awal (Fase 0) · Diperbarui setiap kali sebuah modul memperkenalkan istilah baru

← [Lampiran](README.md) · [Silabus](../SILABUS.md)

## Cara memakai glosarium ini

Glosarium ini adalah kamus bersama untuk seluruh materi: fondasi, ketiga track, capstone, dan modul perbandingan. Definisinya sengaja dibuat singkat. Penjelasan lengkap, contoh kode, dan trade-off ada di modul yang membahasnya.

- **Cari berdasarkan huruf awal.** Pakai [daftar huruf](#daftar-huruf) di bawah, atau `Ctrl+F` di browser dan preview Markdown VS Code.
- **Singkatan diurutkan menurut bentuk yang paling sering diucapkan.** Contoh: DTO ada di huruf D (bukan "Data Transfer Object"), JWT ada di huruf J. Bentuk panjangnya ditulis di dalam kurung.
- **Baris "Di tiga framework"** memberi padanan konkret di ASP.NET Core, Spring Boot, dan NestJS. Padanan ini adalah titik awal untuk mencari di dokumentasi resmi, bukan klaim bahwa ketiganya bekerja persis sama. Kalau salah satu framework tidak punya padanan bawaan, hal itu disebutkan. Untuk konsep tingkat bahasa (misalnya record, lambda, atau Promise), barisnya diberi label "Di tiga bahasa" dan berisi padanan di C#, Java, dan TypeScript (atau runtime .NET, Java, dan Node.js).
- **Baris "Lihat juga"** menautkan istilah yang saling berkaitan. Mengikuti tautan ini adalah cara yang baik untuk membangun peta konsep.
- **Istilah domain dan regulasi Indonesia** (NIK, NPWP, QRIS, SNAP BI, dan sebagainya) dikumpulkan dalam satu tabel di [bagian akhir](#istilah-domain-dan-regulasi-indonesia), lengkap dengan saran penamaannya di kode.

> [!NOTE]
> Glosarium ini akan terus bertambah. Sesuai [panduan penulisan](../PANDUAN-PENULISAN.md) bagian 2.5, setiap istilah penting yang pertama kali muncul di sebuah modul harus didefinisikan di modul tersebut dan ditambahkan ke sini.

### Ringkasan aturan istilah

Aturan lengkapnya ada di [PANDUAN-PENULISAN.md bagian 2](../PANDUAN-PENULISAN.md#2-bahasa-dan-istilah). Intinya:

1. **Patokan:** kalau developer Indonesia mengucapkannya dalam bahasa Inggris saat daily standup, tulis dalam bahasa Inggris. Karena itu glosarium ini memakai "middleware", "query", dan "cache", bukan terjemahannya.
2. **Tanpa terjemahan paksa:** tulis interface (bukan antarmuka), library (bukan pustaka), query (bukan kueri), database (bukan basis data), exception (bukan pengecualian).
3. **Imbuhan Indonesia + istilah Inggris dipisah tanda hubung:** di-deploy, di-cache, di-inject, meng-commit.
4. **Tanpa jamak Inggris:** "beberapa endpoint", bukan "beberapa endpoints".
5. **Backtick untuk kode:** identifier, nama file, perintah, dan nilai konfigurasi ditulis seperti `DbContext` atau `@Transactional`. Nama produk tidak memakai backtick dan ditulis sesuai ejaan resminya: ASP.NET Core, Spring Boot, NestJS, PostgreSQL, Kubernetes.
6. **Istilah domain Indonesia** yang sudah alami (angsuran, faktur pajak, stok opname, tutup buku) tetap dalam bahasa Indonesia di teks. Di kode, identifier memakai bahasa Inggris, kecuali istilah resmi seperti `Nik`, `Npwp`, `Nitku`, dan `Qris` yang dipakai apa adanya.

## Daftar huruf

[0–9](#0-9) · [A](#a) · [B](#b) · [C](#c) · [D](#d) · [E](#e) · [F](#f) · [G](#g) · [H](#h) · [I](#i) · [J](#j) · [K](#k) · [L](#l) · [M](#m) · [N](#n) · [O](#o) · [P](#p) · [Q](#q) · [R](#r) · [S](#s) · [T](#t) · [U](#u) · [V](#v) · [W](#w) · [X](#x) · [Y](#y) · [Z](#z) · [Istilah domain dan regulasi Indonesia](#istilah-domain-dan-regulasi-indonesia)

---

<a id="0-9"></a>

## 0–9

<a id="twelve-factor-app"></a>**12-factor app** (twelve-factor app) — Kumpulan dua belas prinsip untuk membangun aplikasi yang mudah di-deploy dan di-scale, misalnya konfigurasi disimpan di environment variable, proses bersifat stateless, dan log diperlakukan sebagai aliran event. Prinsip ini menjadi acuan umum aplikasi cloud-native.

- Lihat juga: [Konfigurasi](#configuration), [Environment variable](#environment-variable), [Stateless](#stateless)

---

## A

<a id="abac"></a>**ABAC** (Attribute-Based Access Control) — Model otorisasi yang memutuskan akses berdasarkan atribut pengguna, resource, dan konteks, misalnya "staf boleh mengubah booking hanya di tenant-nya sendiri dan hanya sebelum jam mulai". Lebih fleksibel daripada RBAC, tetapi aturannya lebih sulit diaudit.

- Di tiga framework: ASP.NET Core: policy-based authorization dengan `IAuthorizationHandler`; Spring Boot: `@PreAuthorize` dengan ekspresi SpEL atau `PermissionEvaluator`; NestJS: guard ditambah library CASL.
- Lihat juga: [RBAC](#rbac), [Authorization](#authorization), [Policy](#policy)

<a id="abortcontroller"></a>**AbortController** — API standar Web/Node.js (`AbortController` dan `AbortSignal`) untuk membatalkan operasi asynchronous kooperatif seperti request `fetch`, stream, atau pemrosesan antrean secara terkontrol melalui `controller.abort()` dan pemeriksaan `signal.throwIfAborted()`.

- Di tiga bahasa: TypeScript/Node.js: `AbortController` / `AbortSignal`; C#: `CancellationTokenSource` / `CancellationToken`; Java: `Thread.interrupt()` atau pembatalan `StructuredTaskScope` / `CompletableFuture.cancel()`.
- Lihat juga: [CancellationToken](#cancellationtoken), [Promise](#promise), [Asynchronous](#asynchronous)

<a id="abstract-class"></a>**Abstract class** — Class yang tidak bisa dibuat object-nya secara langsung dan dipakai sebagai dasar bagi class turunan. Abstract class boleh berisi method yang sudah punya implementasi dan method abstrak yang wajib diimplementasikan oleh turunannya.

- Lihat juga: [Inheritance](#inheritance), [Interface](#interface), [Polymorphism](#polymorphism)

<a id="access-log"></a>**Access log** — Catatan ringkas satu baris per request HTTP (biasanya berisi method, path tanpa query string sensitif, status code, durasi, dan correlation ID) yang dipakai untuk pemantauan lalu lintas dan investigasi insiden.

- Di tiga framework: ASP.NET Core: `UseSerilogRequestLogging()` (atau HTTP logging); Spring Boot: Servlet filter access log (atau Tomcat access log); NestJS: `nestjs-pino` (`pino-http`).
- Lihat juga: [Logging](#logging), [Structured logging](#structured-logging), [Correlation ID](#correlation-id)

<a id="access-modifier"></a>**Access modifier** — Kata kunci yang mengatur dari mana sebuah class atau member boleh diakses, misalnya `public`, `private`, dan `protected`. C# juga punya `internal`, Java punya akses package-private (tanpa kata kunci), dan TypeScript punya `#private` untuk private sungguhan di runtime.

- Lihat juga: [Encapsulation](#encapsulation)

<a id="access-token"></a>**Access token** — Token berumur pendek yang dikirim client di setiap request (biasanya di header `Authorization: Bearer ...`) sebagai bukti bahwa ia sudah terautentikasi. Kalau bocor, dampaknya terbatas karena cepat kedaluwarsa.

- Lihat juga: [Refresh token](#refresh-token), [JWT](#jwt), [OAuth 2.0](#oauth-2-0)

<a id="acid"></a>**ACID** (Atomicity, Consistency, Isolation, Durability) — Empat jaminan transaksi database: semua langkah berhasil atau semua dibatalkan (atomicity), data tetap memenuhi aturan (consistency), transaksi yang berjalan bersamaan tidak saling mengacaukan (isolation), dan data yang sudah di-commit tidak hilang (durability).

- Lihat juga: [Transaksi](#transaksi), [Isolation level](#isolation-level)

<a id="ack"></a>**Ack** (acknowledgement) — Tanda dari consumer kepada broker bahwa message sudah selesai diproses.

- Lihat juga: [Consumer](#consumer), [At-least-once delivery](#at-least-once), [Message broker](#message-broker), [F10: Async: menitipkan message](../00-fondasi/F10-peta-arsitektur-backend/README.md#async-menitipkan-message)

<a id="action-filter"></a>**Action filter** — Filter MVC di ASP.NET Core yang berjalan tepat sebelum dan sesudah action method controller. Ia bisa membaca argumen action dan `ModelState`, serta menghentikan eksekusi dengan mengisi `Result`.

- Di tiga framework: ASP.NET Core: `IActionFilter` atau `IAsyncActionFilter`; Spring Boot: `HandlerInterceptor` atau AOP; NestJS: interceptor.
- Lihat juga: [Endpoint filter](#endpoint-filter), [Controller](#controller), [Middleware](#middleware)

<a id="active-record"></a>**Active Record** — Pola [ORM](#orm) di mana object [entity](#entity) membawa sendiri operasi persistensinya, seperti `save()` pada instance dan `find()` pada class-nya. Ringkas untuk model sederhana, tetapi mencampur logika domain dengan akses database.

- Di tiga framework: ASP.NET Core: tidak bawaan, EF Core memakai Data Mapper; Spring Boot: tidak bawaan di Spring Data JPA; NestJS: TypeORM dengan `extends BaseEntity`.
- Lihat juga: [Data Mapper](#data-mapper), [ORM](#orm), [Entity](#entity)

<a id="adapter"></a>**Adapter** — Structural design pattern berupa wrapper penerjemah yang menyesuaikan interface class atau SDK lama agar cocok dengan interface baru yang diharapkan oleh aplikasi pemanggil tanpa mengubah kode sumber sistem lama.

- Lihat juga: [Design pattern](#design-pattern), [Facade](#facade), [Decorator](#decorator)

<a id="adr"></a>**ADR** (Architecture Decision Record) — Dokumen pendek berisi konteks, pilihan yang dipertimbangkan, keputusan arsitektur, dan konsekuensinya.

- Lihat juga: [Monolith](#monolith), [Microservices](#microservices), [F10: Monolith, modular monolith, dan microservices](../00-fondasi/F10-peta-arsitektur-backend/README.md#monolith-modular-monolith-dan-microservices)

<a id="advice"></a>**Advice** — Dalam AOP, kode yang dijalankan aspect pada method terpilih. Di Spring bentuknya `@Before`, `@After`, `@AfterReturning`, `@AfterThrowing`, atau `@Around`.

- Lihat juga: [Aspect](#aspect), [Pointcut](#pointcut)

<a id="advisory-lock"></a>**Advisory lock** — Lock di database yang artinya ditentukan aplikasi, tidak terikat pada baris atau tabel tertentu. Database hanya mengatur siapa yang memegang lock dengan ID atau nama tertentu; kepatuhan untuk memintanya ada di aplikasi. Tool migration memakai mekanisme ini agar dua proses tidak menerapkan migration bersamaan.

- Di tiga framework: ASP.NET Core: migration lock EF Core 9+ (di SQL Server berupa application lock `sp_getapplock`); Spring Boot: Flyway memakai advisory lock di PostgreSQL; NestJS: Prisma Migrate memakai advisory lock dengan batas tunggu 10 detik.
- Lihat juga: [Lock](#lock), [Migration](#migration)

<a id="aggregate"></a>**Aggregate** — Dalam DDD, sekelompok entity dan value object yang diperlakukan sebagai satu kesatuan untuk perubahan data, dengan satu entity sebagai pintu masuk (aggregate root). Aggregate menjaga invariant bisnis, misalnya `Account` memastikan saldo tidak pernah negatif.

- Lihat juga: [DDD](#ddd), [Entity](#entity), [Invariant](#invariant), [Value object](#value-object)

<a id="allowlist"></a>**Allowlist** — Daftar eksplisit nilai yang diizinkan; nilai di luar daftar ditolak.

- Lihat juga: [Validation](#validation), [Mass assignment](#mass-assignment), [F05: Filtering dan sorting](../00-fondasi/F05-desain-rest-api/README.md#filtering-dan-sorting)

<a id="anemic-domain-model"></a>**Anemic domain model** — Model domain yang class-nya hanya berisi data (getter/setter) tanpa perilaku, sementara semua logika bisnis berada di service. Pendekatan ini sederhana, tetapi aturan bisnis mudah tersebar dan dilanggar. Lawannya adalah rich domain model.

- Lihat juga: [DDD](#ddd), [Aggregate](#aggregate)

<a id="annotation"></a>**Annotation** — Metadata yang ditempel pada class, method, atau field di Java dengan sintaks `@Nama`, misalnya `@RestController` atau `@Transactional`. Spring membaca annotation ini untuk menentukan perilaku. Padanannya di C# disebut attribute (`[ApiController]`) dan di TypeScript disebut decorator.

- Lihat juga: [Attribute](#attribute), [Decorator](#decorator)

<a id="anti-corruption-layer"></a>**Anti-corruption layer** (ACL) — Lapisan penerjemah antara sistem Anda dan sistem lain (sering sistem legacy atau pihak ketiga) agar model data dan istilah sistem luar tidak "mencemari" model domain Anda. Pola ini berasal dari DDD.

- Lihat juga: [Bounded context](#bounded-context), [Strangler fig](#strangler-fig), [Legacy system](#legacy-system)

<a id="aop"></a>**AOP** (Aspect-Oriented Programming) — Teknik memisahkan cross-cutting concern seperti audit atau transaksi dari kode bisnis, lalu menerapkannya pada method yang dipilih.

- Di tiga framework: ASP.NET Core: tidak ada AOP bawaan, umumnya memakai filter, middleware, atau decorator; Spring Boot: Spring AOP berbasis proxy dengan `@Aspect`; NestJS: tidak ada AOP bawaan, padanan terdekatnya interceptor dan decorator.
- Lihat juga: [Aspect](#aspect), [Proxy](#proxy), [Cross-cutting concern](#cross-cutting-concern)

<a id="api"></a>**API** (Application Programming Interface) — Kontrak yang menentukan bagaimana sebuah program bisa dipakai oleh program lain. Di materi ini, "API" paling sering berarti web API: kumpulan endpoint HTTP yang dipanggil oleh frontend, aplikasi mobile, atau sistem lain.

- Lihat juga: [REST](#rest), [Endpoint](#endpoint), [OpenAPI](#openapi)

<a id="api-gateway"></a>**API gateway** — Server yang menjadi pintu masuk tunggal ke banyak service di belakangnya. Gateway menangani routing, autentikasi, rate limiting, dan agregasi request, sehingga client tidak perlu mengenal setiap service.

- Di tiga framework: ASP.NET Core: YARP; Spring Boot: Spring Cloud Gateway; NestJS: tidak ada gateway bawaan, biasanya aplikasi Nest ringan sebagai gateway atau produk terpisah.
- Lihat juga: [Reverse proxy](#reverse-proxy), [Microservices](#microservices)

<a id="api-versioning"></a>**API versioning** — Cara mengelola perubahan API tanpa merusak client lama, misalnya lewat URI (`/v1/orders`), header, atau media type. Versi baru dibuat saat ada perubahan yang tidak kompatibel (breaking change).

- Di tiga framework: ASP.NET Core: library Asp.Versioning; Spring Boot: dukungan versioning bawaan Spring Framework 7 (atribut `version` pada request mapping); NestJS: `app.enableVersioning()`.
- Lihat juga: [REST](#rest), [Backward compatibility](#backward-compatibility)

<a id="appender"></a>**Appender** — Komponen Logback yang menerima setiap event log dan mengirimnya ke tujuan, misalnya console atau file. Di test, appender buatan dapat menampung event untuk diperiksa.

- Lihat juga: [Logback](#logback), [Sink (logging)](#log-sink), [Logging](#logging)

<a id="argon2id"></a>**Argon2id** — Algoritma hashing password yang memory-hard (sengaja butuh banyak memory), anjuran utama OWASP.

- Lihat juga: [Hashing](#hashing), [Salt](#salt), [F09: Password: hashing yang sengaja lambat](../00-fondasi/F09-dasar-keamanan-aplikasi-web/README.md#password-hashing-yang-sengaja-lambat)

<a id="arguments-host"></a>**ArgumentsHost** — Object di NestJS yang membungkus argumen eksekusi saat ini dan memberi akses sesuai transport, misalnya request dan response lewat `switchToHttp()`. Diterima exception filter; `ExecutionContext` memperluasnya dengan class dan handler.

- Di tiga framework: ASP.NET Core: `HttpContext`; Spring Boot: `HttpServletRequest` dan `HttpServletResponse`; NestJS: `ArgumentsHost`.
- Lihat juga: [ExecutionContext](#execution-context), [Exception filter (NestJS)](#nest-exception-filter)

<a id="arrange-act-assert"></a>**Arrange-Act-Assert** (AAA) — Pola tiga langkah terstruktur dalam menulis setiap unit test: menyiapkan data serta test double (Arrange), menjalankan satu unit perilaku yang diuji (Act), lalu memeriksa keluaran maupun interaksi (Assert).

- Lihat juga: [Unit test](#unit-test), [TDD](#tdd), [xUnit](#xunit)

<a id="array"></a>**Array** — Struktur data berisi deretan elemen bertipe sama (atau terkelola dalam satu blok indeks berurutan `0..n-1`) dengan akses acak `O(1)` berdasarkan indeks. Di C# dan Java ukuran array bersifat tetap setelah dialokasikan; di JavaScript/TypeScript array berukuran dinamis dan mendukung method fungsional maupun non-mutating.

- Di tiga bahasa: C#: `T[]` serta array multidimensi `T[,]`; Java: `T[]` serta `T[][]`; TypeScript: `T[]` dan `readonly T[]`.
- Lihat juga: [List](#list), [Collection](#collection), [Big-O notation](#big-o)

<a id="arraylist"></a>**ArrayList** — Implementasi `List` berbasis array internal yang ukurannya bertumbuh otomatis ketika kapasitas penuh. Membaca elemen berdasarkan indeks berlangsung `O(1)`, sedangkan menyisipkan atau menghapus di tengah memerlukan pergeseran elemen `O(n)`.

- Di tiga bahasa: C#: `List<T>` sebagai padanan langsung `ArrayList` bertipe generic (hindari class lama non-generic `ArrayList`); Java: `java.util.ArrayList<E>`; TypeScript: array bawaan `T[]`.
- Lihat juga: [Array](#array), [List](#list), [LinkedList](#linkedlist)

<a id="aspect"></a>**Aspect** — Unit AOP yang menggabungkan pointcut (di mana) dan advice (apa yang dijalankan). Di Spring ditandai dengan `@Aspect`.

- Lihat juga: [AOP](#aop), [Pointcut](#pointcut), [Advice](#advice)

<a id="aspire"></a>**Aspire** — Stack dari Microsoft untuk mengorkestrasi aplikasi terdistribusi .NET saat development dan deployment: satu project AppHost mendeskripsikan service, database, dan broker, lalu menjalankannya beserta dashboard telemetry. Di materi ini dipakai di track ASP.NET Core.

- Lihat juga: [Observability](#observability), [Service discovery](#service-discovery), [Docker Compose](#docker-compose)

<a id="assertion-function"></a>**Assertion function** — Fungsi TypeScript beranotasi tipe balik `asserts kondisi` atau `asserts x is Tipe` yang menjamin kepada compiler bahwa setelah pemanggilan selesai tanpa melempar error, sisa blok berikutnya pasti memenuhi kondisi maupun tipe spesifik tersebut.

- Lihat juga: [Type guard](#type-guard), [Type narrowing](#type-narrowing), [Never](#never)

<a id="assertj"></a>**AssertJ** — Library assertion fluent untuk Java (`assertThat(...).isEqualByComparingTo(...)`, `assertThatThrownBy(...)`) yang menghasilkan pesan kegagalan deskriptif serta memudahkan perbandingan `BigDecimal`, koleksi, dan exception dibanding `Assertions` JUnit polos.

- Lihat juga: [JUnit Jupiter](#junit-jupiter), [Unit test](#unit-test), [Arrange-Act-Assert](#arrange-act-assert)

<a id="async-await"></a>**async/await** — Sintaks untuk menulis kode asynchronous seolah-olah berurutan. `await` "menunggu" hasil operasi tanpa memblokir thread, sehingga thread bisa melayani pekerjaan lain sementara I/O berjalan.

- Di tiga framework: ASP.NET Core: `Task`/`Task<T>` dengan `async`/`await`; Spring Boot: Java tidak punya `async`/`await`, pendekatannya `CompletableFuture` atau virtual threads; NestJS: `Promise` dengan `async`/`await`.
- Lihat juga: [Asynchronous](#asynchronous), [Promise](#promise), [Virtual threads](#virtual-threads), [Event loop](#event-loop)

<a id="asynchronous"></a>**Asynchronous** — Gaya eksekusi di mana program memulai sebuah operasi (misalnya query database atau panggilan HTTP) lalu melanjutkan pekerjaan lain tanpa menunggu operasi itu selesai. Penting untuk backend karena sebagian besar waktu request habis untuk menunggu I/O.

- Lihat juga: [async/await](#async-await), [Concurrency](#concurrency), [Thread](#thread)

<a id="asynclocalstorage"></a>**AsyncLocalStorage** — API Node.js (`node:async_hooks`) untuk menyimpan konteks per-request (seperti correlation ID atau tenant ID) yang mengalir otomatis menembus rantai `async/await` dan `Promise` tanpa mengoper argumen parameter ke setiap fungsi. Padanan modernnya di Java adalah `ScopedValue`.

- Lihat juga: [ScopedValue](#scopedvalue), [Asynchronous](#asynchronous), [Correlation ID](#correlation-id)

<a id="at-least-once"></a>**At-least-once delivery** — Jaminan bahwa message dikirim minimal satu kali, sehingga consumer bisa menerimanya lebih dari sekali.

- Lihat juga: [Ack](#ack), [Idempotent consumer](#idempotent-consumer), [Exactly-once semantics](#exactly-once), [F10: Async: menitipkan message](../00-fondasi/F10-peta-arsitektur-backend/README.md#async-menitipkan-message)

<a id="attribute"></a>**Attribute** — Metadata di C# yang ditulis dalam kurung siku, misalnya `[HttpGet]`, `[Authorize]`, atau `[Required]`. Framework membaca attribute untuk menentukan perilaku, mirip annotation di Java dan decorator di TypeScript.

- Lihat juga: [Annotation](#annotation), [Decorator](#decorator)

<a id="audit-trail"></a>**Audit trail** — Catatan kronologis yang tidak bisa diubah tentang siapa melakukan apa, kapan, dan terhadap data apa. Wajib di sistem keuangan dan sistem yang mengolah data pribadi.

- Di tiga framework: ASP.NET Core: EF Core interceptor atau override `SaveChanges`; Spring Boot: Spring Data Auditing (`@CreatedBy`, `@LastModifiedDate`) dan Hibernate Envers; NestJS: interceptor atau Prisma Client extension.
- Lihat juga: [Logging](#logging), [Event sourcing](#event-sourcing)

<a id="authenticated-encryption"></a>**Authenticated encryption** — Encryption yang juga mendeteksi perubahan pada ciphertext, misalnya AES-GCM. Nilai acak sekali pakainya (IV) tidak boleh berulang untuk key yang sama.

- Lihat juga: [Encryption](#encryption), [HMAC](#hmac), [F09: Encryption simetris: satu key](../00-fondasi/F09-dasar-keamanan-aplikasi-web/README.md#encryption-simetris-satu-key)

<a id="authentication"></a>**Authentication** (autentikasi, authn) — Proses membuktikan identitas: "Anda siapa?". Contohnya login dengan password, token, atau sertifikat. Berbeda dengan authorization yang menjawab "Anda boleh melakukan apa?".

- Di tiga framework: ASP.NET Core: `AddAuthentication()` dengan handler seperti JWT bearer, plus ASP.NET Core Identity; Spring Boot: Spring Security (`SecurityFilterChain`, `AuthenticationManager`); NestJS: Passport strategy dan guard.
- Lihat juga: [Authorization](#authorization), [JWT](#jwt), [OIDC](#oidc), [MFA](#mfa)

<a id="authorization"></a>**Authorization** (otorisasi, authz) — Proses menentukan apa yang boleh dilakukan oleh identitas yang sudah terautentikasi. Bisa berbasis role, claim, policy, atau atribut resource.

- Di tiga framework: ASP.NET Core: `[Authorize]`, policy, dan `IAuthorizationHandler`; Spring Boot: `authorizeHttpRequests` dan method security `@PreAuthorize`; NestJS: guard dengan metadata (misalnya decorator `@Roles()` buatan sendiri) dan CASL.
- Lihat juga: [Authentication](#authentication), [RBAC](#rbac), [ABAC](#abac), [Claim](#claim)

<a id="auto-configuration"></a>**Auto-configuration** — Fitur Spring Boot yang otomatis membuat dan mengonfigurasi bean berdasarkan library yang ada di classpath dan property yang Anda set. Misalnya, menambahkan driver PostgreSQL dan Spring Data JPA membuat `DataSource` siap pakai tanpa kode konfigurasi.

- Lihat juga: [Starter](#starter), [Bean](#bean)

<a id="autoboxing"></a>**Autoboxing** — Konversi otomatis di Java dari tipe primitif ke wrapper class-nya (misalnya `int` ke `Integer`) dan sebaliknya (unboxing). Praktis, tetapi bisa menimbulkan `NullPointerException` saat meng-unbox nilai `null`.

- Lihat juga: [Value type dan reference type](#value-type), [Null safety](#null-safety)

<a id="autocloseable"></a>**AutoCloseable** — Interface standar Java (`java.lang.AutoCloseable`) dengan method `close()` yang dipanggil otomatis oleh blok `try-with-resources` ketika blok selesai maupun melempar exception. Menjamin resource I/O, koneksi, atau stream selalu ditutup deterministik tanpa kebocoran handle.

- Di tiga bahasa: Java: `AutoCloseable` dengan `try-with-resources`; C#: `IDisposable` / `IAsyncDisposable` dengan `using` / `await using`; TypeScript: `Disposable` (`Symbol.dispose`) / `AsyncDisposable` dengan `using` / `await using`.
- Lihat juga: [try-with-resources](#try-with-resources), [IDisposable](#idisposable), [Explicit resource management](#explicit-resource-management)

<a id="availability"></a>**Availability** (ketersediaan) — Persentase waktu sebuah layanan bisa dipakai.

- Lihat juga: [CIA triad](#cia-triad), [Single point of failure](#single-point-of-failure), [SLI dan SLO](#sli-slo), [F10: Sync: bertanya lalu menunggu](../00-fondasi/F10-peta-arsitektur-backend/README.md#sync-bertanya-lalu-menunggu)

---

## B

<a id="background-job"></a>**Background job** — Pekerjaan yang dijalankan di luar siklus request-response, misalnya mengirim email, menghitung bunga harian, atau membuat laporan. Tujuannya agar response tetap cepat dan pekerjaan berat bisa di-retry.

- Di tiga framework: ASP.NET Core: `BackgroundService`, Hangfire, Quartz.NET; Spring Boot: `@Scheduled`, `@Async`, Spring Batch; NestJS: `@nestjs/schedule` dan BullMQ.
- Lihat juga: [Scheduler](#scheduler), [Queue](#queue), [Worker](#worker), [Cron expression](#cron-expression)

<a id="backing-service"></a>**Backing service** — Layanan pendukung yang diakses aplikasi lewat jaringan, misalnya database, cache, queue, atau object storage.

- Lihat juga: [12-factor app](#twelve-factor-app), [Konfigurasi](#configuration), [F10: 12-factor app](../00-fondasi/F10-peta-arsitektur-backend/README.md#12-factor-app)

<a id="backoff"></a>**Backoff** — Strategi memberi jeda yang makin panjang di antara percobaan ulang (retry), misalnya 1 detik, 2 detik, 4 detik (exponential backoff), sering ditambah sedikit acak (jitter). Tujuannya agar sistem yang sedang bermasalah tidak dibanjiri request.

- Lihat juga: [Retry](#retry), [Resilience](#resilience)

<a id="backpressure"></a>**Backpressure** — Mekanisme agar penerima data yang lambat bisa memberi tahu pengirim untuk memperlambat, sehingga memory tidak meledak karena data menumpuk. Konsep ini muncul di Node.js streams dan Reactor (Spring WebFlux).

- Lihat juga: [Stream](#stream), [Reactive programming](#reactive-programming)

<a id="backward-compatibility"></a>**Backward compatibility** — Sifat perubahan yang tidak merusak pengguna versi lama. Menambah field opsional di response biasanya kompatibel; menghapus atau mengganti nama field tidak.

- Lihat juga: [API versioning](#api-versioning), [Expand/contract migration](#expand-contract)

<a id="bean"></a>**Bean** — Object yang dibuat, dikelola, dan di-inject oleh IoC container Spring. Bean didaftarkan lewat component scanning (`@Component`, `@Service`, `@Repository`) atau method `@Bean` di class `@Configuration`.

- Di tiga framework: ASP.NET Core: service yang didaftarkan di `IServiceCollection`; Spring Boot: bean; NestJS: provider.
- Lihat juga: [Dependency injection](#dependency-injection), [IoC](#ioc), [Provider](#provider)

<a id="bean-lifecycle"></a>**Bean lifecycle** — Tahap hidup sebuah object terkelola di IoC container mulai dari instansiasi, injeksi dependency, inisialisasi (`@PostConstruct` di Spring / `onModuleInit` di NestJS), pemakaian saat runtime, hingga pembersihan (`@PreDestroy` / `onApplicationShutdown` atau `Dispose()` di .NET).

- Lihat juga: [Bean](#bean), [Graceful shutdown](#graceful-shutdown), [IoC container](#ioc-container)

<a id="bean-validation"></a>**Bean Validation** — Spesifikasi standar Java (`jakarta.validation`, dulu JSR 380, dengan implementasi referensi Hibernate Validator) untuk mendeklarasikan aturan validasi berbasis anotasi seperti `@NotBlank`, `@Positive`, dan custom `@Constraint` pada DTO atau parameter controller, lalu mengeksekusinya via `@Valid` atau `@Validated` di Spring Boot.

- Di tiga framework: ASP.NET Core: `DataAnnotations` atau `FluentValidation`; Spring Boot: `spring-boot-starter-validation` (Jakarta Bean Validation); NestJS: `StandardSchemaValidationPipe` (Zod) atau `class-validator`.
- Lihat juga: [Validation](#validation), [DataAnnotations](#data-annotations), [Problem Details](#problem-details)

<a id="bff"></a>**BFF** (Backend for Frontend) — Pola arsitektur di mana setiap jenis client (misalnya web admin dan aplikasi mobile) punya backend tipis sendiri yang menyesuaikan bentuk data, agregasi, dan autentikasi untuk client tersebut, alih-alih semua client memakai satu API generik.

- Lihat juga: [API gateway](#api-gateway), [Microservices](#microservices)

<a id="big-o"></a>**Big-O notation** — Cara menyatakan bagaimana waktu atau memory sebuah algoritma tumbuh seiring bertambahnya data. Contoh: mencari di `List` adalah O(n), mencari di `HashSet` rata-rata O(1). Berguna untuk memilih struktur data yang tepat.

- Lihat juga: [Collection](#collection), [Index](#index)

<a id="bigdecimal"></a>**BigDecimal** — Tipe angka desimal presisi sembarang (arbitrary-precision) berbasis representasi desimal basis 10 di Java (`java.math.BigDecimal`), wajib dipakai untuk menyimpan serta menghitung uang karena kebal terhadap galat biner IEEE 754 `double`. Selalu konstruksi dari `String` (misalnya `new BigDecimal("0.1")`) dan bandingkan kesetaraan nilai numeriknya dengan `compareTo(...) == 0`.

- Di tiga bahasa: C#: `decimal` (128-bit basis 10 bawaan); Java: `BigDecimal`; TypeScript: integer minor unit (`number`/`bigint`) atau library desimal seperti `decimal.js`.
- Lihat juga: [Floating-point](#floating-point), [Minor unit](#minor-unit), [RoundingMode](#rounding-mode)

<a id="bigint"></a>**bigint** — Tipe bilangan bulat berukuran dinamis di JavaScript/TypeScript (akhiran `100n`) yang mampu merepresentasikan angka jauh melampaui batas aman `Number.MAX_SAFE_INTEGER` (`9.007.199.254.740.991`). Berguna untuk akumulasi uang minor unit sen bernilai besar atau ID 64-bit tanpa kehilangan presisi.

- Di tiga bahasa: C#: `BigInteger` (untuk bilangan sangat besar di luar `long`/`decimal`); Java: `BigInteger`; TypeScript: `bigint`.
- Lihat juga: [Minor unit](#minor-unit), [Floating-point](#floating-point)

<a id="bind-mount"></a>**Bind mount** — Pemetaan folder atau file di host ke sebuah path di dalam container.

- Lihat juga: [Volume](#volume), [Container](#container), [F08: Menyimpan data: volume dan bind mount](../00-fondasi/F08-docker-dasar/README.md#menyimpan-data-volume-dan-bind-mount)

<a id="bit-byte"></a>**Bit dan byte** — Bit adalah satuan data terkecil, bernilai 0 atau 1. Byte adalah delapan bit dan bisa menyimpan 256 nilai berbeda.

- Lihat juga: [Heksadesimal](#heksadesimal), [Encoding](#encoding), [F01: Bit dan byte](../00-fondasi/F01-cara-kerja-komputer-dan-program/README.md#bit-dan-byte)

<a id="blind-index"></a>**Blind index** — Nilai turunan dari data terenkripsi, biasanya HMAC dengan key terpisah, yang disimpan di kolom sendiri agar data bisa dicari atau dicek keunikannya dengan pencocokan persis tanpa mendekripsi atau menyimpan plaintext. Contoh: mencari nasabah berdasarkan NIK yang dienkripsi di capstone Core Banking.

- Lihat juga: [Encryption](#encryption), [Hashing](#hashing), [Index](#index)

<a id="blue-green-deployment"></a>**Blue-green deployment** — Strategi deployment dengan dua lingkungan identik: versi lama (blue) melayani traffic sementara versi baru (green) disiapkan, lalu traffic dipindahkan sekaligus. Rollback cukup dengan memindahkan traffic kembali.

- Lihat juga: [Canary release](#canary-release), [Rolling update](#rolling-update), [Zero-downtime deployment](#zero-downtime-deployment)

<a id="bootstrap"></a>**Bootstrap** — Tahap awal saat aplikasi dinyalakan: membangun container DI, membaca konfigurasi, menyusun request pipeline, dan mulai membuka port HTTP. Di ASP.NET Core terjadi lewat `WebApplication.CreateBuilder(args)`; di Spring Boot lewat `SpringApplication.run()`; di NestJS lewat `NestFactory.create(AppModule)`.

- Lihat juga: [IoC container](#ioc-container), [Generic Host](#generic-host), [Embedded server](#embedded-server)

<a id="bounded-context"></a>**Bounded context** — Dalam DDD, batas di mana sebuah model dan istilahnya punya arti yang konsisten. "Produk" di konteks Penjualan dan di konteks Gudang bisa punya atribut berbeda, dan itu wajar selama batasnya jelas.

- Lihat juga: [DDD](#ddd), [Context map](#context-map), [Ubiquitous language](#ubiquitous-language), [Modular monolith](#modular-monolith)

<a id="branch"></a>**Branch** — Cabang riwayat commit di Git yang memungkinkan Anda mengerjakan fitur atau perbaikan secara terpisah sebelum digabungkan (merge) ke branch utama.

- Lihat juga: [Commit](#commit), [Pull request](#pull-request), [Trunk-based development](#trunk-based-development)

<a id="breaking-change"></a>**Breaking change** — Perubahan pada kontrak API yang bisa membuat client lama gagal.

- Lihat juga: [API versioning](#api-versioning), [Backward compatibility](#backward-compatibility), [F05: Versioning](../00-fondasi/F05-desain-rest-api/README.md#versioning)

<a id="breakpoint"></a>**Breakpoint** — Penanda pada baris kode tertentu untuk menghentikan eksekusi sementara saat program dijalankan di debugger, agar Anda bisa memeriksa nilai variabel dan urutan pemanggilan method.

- Lihat juga: [Stack](#stack), [Runtime](#runtime)

<a id="build"></a>**Build** — Proses mengubah source code menjadi artefak yang bisa dijalankan atau di-deploy: compile, menyalin resource, dan mengemas (misalnya DLL, JAR, atau folder `dist/`).

- Di tiga framework: ASP.NET Core: `dotnet build` dan `dotnet publish`; Spring Boot: `./mvnw package`; NestJS: `nest build` (memanggil compiler TypeScript).
- Lihat juga: [Build tool](#build-tool), [Compiler](#compiler), [CI/CD](#ci-cd)

<a id="build-cache"></a>**Build cache** — Hasil langkah build image sebelumnya yang dipakai ulang bila input langkah tersebut tidak berubah.

- Lihat juga: [Dockerfile](#dockerfile), [Layer](#layer), [F08: Dockerfile](../00-fondasi/F08-docker-dasar/README.md#dockerfile)

<a id="build-context"></a>**Build context** — Kumpulan file yang diserahkan ke `docker build` dan bisa diambil oleh instruksi `COPY`.

- Lihat juga: [Dockerfile](#dockerfile), [Image](#image), [F08: Dockerfile](../00-fondasi/F08-docker-dasar/README.md#dockerfile)

<a id="build-tool"></a>**Build tool** — Program yang mengotomatiskan build: mengunduh dependency, compile, menjalankan test, dan mengemas hasil.

- Di tiga framework: ASP.NET Core: dotnet CLI dan MSBuild (file `.csproj`); Spring Boot: Maven (`pom.xml`) atau Gradle; NestJS: package manager (pnpm/npm) dengan script di `package.json` dan Nest CLI.
- Lihat juga: [Package manager](#package-manager), [Build](#build)

<a id="builder"></a>**Builder** — Creational design pattern untuk membangun objek kompleks atau immutable secara bertahap lewat method chaining yang terbaca jelas sambil memvalidasi seluruh invariant sebelum objek final dikembalikan oleh method `build()`.

- Lihat juga: [Design pattern](#design-pattern), [Factory](#factory), [Immutability](#immutability)

<a id="bytecode"></a>**Bytecode** — Kode perantara hasil compile yang dijalankan oleh virtual machine, bukan langsung oleh CPU. Java meng-compile ke bytecode untuk JVM; .NET meng-compile ke IL (Intermediate Language) untuk CLR.

- Lihat juga: [Runtime](#runtime), [JIT](#jit), [Compiler](#compiler)

---

## C

<a id="cache"></a>**Cache** — Tempat penyimpanan sementara yang cepat untuk data yang sering dibaca, agar tidak perlu mengambil atau menghitung ulang dari sumber yang lambat. Tantangan utamanya adalah menjaga cache tetap sinkron dengan sumber (invalidasi).

- Di tiga framework: ASP.NET Core: `IMemoryCache`, `HybridCache`, distributed cache dengan Redis; Spring Boot: Spring Cache abstraction (`@Cacheable`, `@CacheEvict`) dengan Caffeine atau Redis; NestJS: `@nestjs/cache-manager` dan `CacheInterceptor`.
- Lihat juga: [Cache-aside](#cache-aside), [Cache stampede](#cache-stampede), [TTL](#ttl), [Redis](#redis)

<a id="cache-aside"></a>**Cache-aside** — Pola caching yang paling umum: aplikasi mencari data di cache dulu, kalau tidak ada (cache miss) baru mengambil dari database lalu menyimpannya ke cache. Saat data berubah, entri cache dihapus atau diperbarui.

- Lihat juga: [Cache](#cache), [Write-through](#write-through)

<a id="cache-hit-miss"></a>**Cache hit dan cache miss** — Hit berarti data ditemukan di cache. Miss berarti tidak ditemukan sehingga harus diambil dari sumbernya.

- Lihat juga: [Cache](#cache), [Hit ratio](#hit-ratio), [F07: Pola caching](../00-fondasi/F07-nosql-dan-caching/README.md#pola-caching)

<a id="cache-stampede"></a>**Cache stampede** — Situasi ketika entri cache populer kedaluwarsa dan banyak request bersamaan langsung menyerbu database untuk membangunnya ulang. Dicegah dengan locking, refresh lebih awal, atau fitur bawaan seperti stampede protection di `HybridCache`.

- Lihat juga: [Cache](#cache), [TTL](#ttl)

<a id="call-stack"></a>**Call stack** — Struktur data LIFO di runtime yang menumpuk frame pemanggilan fungsi atau method aktif beserta variabel lokal dan alamat kembalinya. Jika rekursi melampaui batas kapasitasnya, muncul `StackOverflowException` (.NET), `StackOverflowError` (Java), atau `RangeError` (V8).

- Lihat juga: [Stack](#stack), [Rekursi](#recursion)

<a id="callback"></a>**Callback** — Function yang dikirim sebagai argumen untuk dipanggil nanti, misalnya setelah operasi I/O selesai. Callback yang bersarang terlalu dalam disebut "callback hell", salah satu alasan lahirnya Promise dan `async`/`await`.

- Lihat juga: [Promise](#promise), [Higher-order function](#higher-order-function)

<a id="canary-release"></a>**Canary release** — Strategi deployment yang mengarahkan sebagian kecil traffic (misalnya 5%) ke versi baru terlebih dahulu, memantau metric-nya, lalu menaikkan porsinya bertahap bila aman.

- Lihat juga: [Blue-green deployment](#blue-green-deployment), [Feature flag](#feature-flag)

<a id="cancellationtoken"></a>**CancellationToken** — Token ringan di .NET (dipicu lewat `CancellationTokenSource`) untuk menyebarkan sinyal pembatalan secara kooperatif ke operasi async (`Task.Delay`, query database EF Core, HTTP request) sehingga resource cepat dibebaskan saat request klien terputus atau timeout.

- Lihat juga: [AbortController](#abortcontroller), [Task](#task), [Asynchronous](#asynchronous)

<a id="cap-theorem"></a>**CAP theorem** — Teorema yang menyatakan bahwa saat terjadi partisi jaringan (P), sistem terdistribusi harus memilih antara konsistensi (C, semua node melihat data yang sama) dan ketersediaan (A, setiap request tetap dilayani).

- Lihat juga: [Eventual consistency](#eventual-consistency), [NoSQL](#nosql)

<a id="captive-dependency"></a>**Captive dependency** — Bug DI ketika service berumur panjang (`Singleton`) menyimpan ketergantungan berumur pendek (`Scoped` atau `Transient`) melalui constructor injection sehingga object pendek tersebut terperangkap hidup selama aplikasi berjalan dan kehilangan isolasi per request.

- Di tiga framework: ASP.NET Core: dicegah lewat `ValidateScopes`; Spring Boot: dicegah memakai `ObjectProvider<T>` saat singleton meminta prototype; NestJS: provider `DEFAULT` yang bergantung ke `Scope.REQUEST` otomatis terpromosikan menjadi request-scoped.
- Lihat juga: [Lifetime](#lifetime), [Singleton](#singleton), [Dependency injection](#dependency-injection)

<a id="casting"></a>**Casting** — Konversi tipe nilai secara eksplisit di dalam kode (misalnya `(int) totalLong` atau `(decimal) qty`), yang bisa menyebabkan pemotongan nilai (narrowing) jika ukuran target lebih kecil dari sumbernya.

- Lihat juga: [Type coercion](#type-coercion), [Overflow](#overflow), [Value type dan reference type](#value-type)

<a id="cause-chaining"></a>**Cause chaining** — Membungkus exception lapisan rendah (seperti `IOException` atau `FormatKliringCheckedException`) ke dalam exception domain atau layanan sambil mempertahankan objek penyebab aslinya melalui constructor (`InnerException` di C#, `getCause()` di Java, `{ cause }` di JavaScript ES2022+). Penting agar konteks diagnostik akar masalah tidak hilang saat error naik ke log server.

- Lihat juga: [Exception](#exception), [Stack trace](#stack-trace)

<a id="cdc"></a>**CDC** (Change Data Capture) — Teknik menangkap setiap perubahan data di database (biasanya dari transaction log) dan mengalirkannya sebagai event ke sistem lain. Debezium adalah tool CDC populer yang dipakai bersama Kafka.

- Lihat juga: [Outbox pattern](#outbox-pattern), [Message broker](#message-broker)

<a id="cdn"></a>**CDN** (Content Delivery Network) — Jaringan server di banyak lokasi yang menyimpan salinan konten di dekat pengguna.

- Lihat juga: [Cache](#cache), [Origin server](#origin-server), [Reverse proxy](#reverse-proxy), [F04: Reverse proxy, load balancer, dan CDN](../00-fondasi/F04-cara-kerja-internet-dan-web/README.md#reverse-proxy-load-balancer-dan-cdn)

<a id="central-package-management"></a>**Central Package Management** (CPM) — Fitur NuGet di .NET yang memusatkan seluruh versi dependency dalam satu berkas `Directory.Packages.props` (`<ManagePackageVersionsCentrally>true</ManagePackageVersionsCentrally>`), sehingga file `.csproj` tiap project hanya mencantumkan `<PackageReference Include="..." />` tanpa atribut versi dan seluruh solution terhindar dari perbedaan versi paket.

- Lihat juga: [NuGet](#nuget), [csproj](#csproj), [Solution (.slnx)](#solution-slnx)

<a id="certificate-authority"></a>**Certificate authority** (CA) — Pihak tepercaya yang menerbitkan dan menandatangani sertifikat TLS.

- Lihat juga: [Sertifikat TLS](#tls-certificate), [TLS](#tls), [F04: HTTPS, TLS, dan sertifikat](../00-fondasi/F04-cara-kerja-internet-dan-web/README.md#https-tls-dan-sertifikat)

<a id="cglib"></a>**CGLIB** (Code Generation Library) — Mekanisme pembuatan class proxy dinamis saat runtime di JVM dengan cara membentuk subclass dari class target, sehingga Spring AOP dapat membungkus bean tanpa memerlukan interface (tetapi tidak bisa mem-proxy class atau method `final`).

- Lihat juga: [Proxy](#proxy), [AOP](#aop), [Self-invocation](#self-invocation)

<a id="chain-of-responsibility"></a>**Chain of Responsibility** — Behavioral design pattern yang meneruskan request melewati rantai beberapa handler berurutan sehingga tiap handler bisa memproses, memblokir lebih awal (short-circuit), atau meneruskan request ke handler berikutnya—menjadi pondasi middleware ASP.NET Core, servlet filter Spring, dan guard/middleware NestJS.

- Lihat juga: [Design pattern](#design-pattern), [Middleware](#middleware), [Strategy](#strategy)

<a id="chain-of-trust"></a>**Chain of trust** — Rantai tanda tangan dari sertifikat server sampai root CA yang dipercaya client.

- Lihat juga: [Certificate authority](#certificate-authority), [Sertifikat TLS](#tls-certificate), [F04: HTTPS, TLS, dan sertifikat](../00-fondasi/F04-cara-kerja-internet-dan-web/README.md#https-tls-dan-sertifikat)

<a id="change-tracking"></a>**Change tracking** — Mekanisme ORM yang mencatat perubahan pada entity yang sudah dimuat, lalu otomatis membuat perintah `UPDATE` saat disimpan.

- Di tiga framework: ASP.NET Core: `ChangeTracker` di EF Core (dimatikan per query dengan `AsNoTracking()`); Spring Boot: persistence context JPA dengan dirty checking; NestJS: Prisma tidak punya change tracking, setiap perubahan ditulis eksplisit lewat `update()`.
- Lihat juga: [ORM](#orm), [Unit of work](#unit-of-work), [Dirty checking](#dirty-checking)

<a id="checked-exception"></a>**Checked exception** — Subclass `java.lang.Exception` selain `RuntimeException` di Java yang dipaksa oleh compiler untuk ditangkap dalam `try/catch` atau dideklarasikan di signature method dengan `throws`. Hanya cocok jika pemanggil memang dapat memulihkan situasi secara bermakna; dalam aplikasi Spring Boot modern exception domain lazimnya memakai unchecked exception (`RuntimeException`).

- Lihat juga: [Unchecked exception](#unchecked-exception), [Throwable](#throwable), [Exception](#exception)

<a id="child-logger"></a>**Child logger** — Logger turunan yang menyimpan field tambahan, misalnya data satu request, dan menyertakannya di setiap baris yang ditulisnya.

- Di tiga framework: ASP.NET Core: logging scope (`BeginScope`) sebagai padanan terdekat; Spring Boot: MDC sebagai padanan terdekat; NestJS: `logger.child()` pada Pino.
- Lihat juga: [Logging](#logging), [Structured logging](#structured-logging), [Log scope](#log-scope)

<a id="cia-triad"></a>**CIA triad** — Tiga tujuan dasar keamanan informasi: confidentiality (kerahasiaan), integrity (keutuhan), dan availability (ketersediaan).

- Lihat juga: [Availability](#availability), [Encryption](#encryption), [F09: CIA triad: apa yang sebenarnya dilindungi](../00-fondasi/F09-dasar-keamanan-aplikasi-web/README.md#cia-triad-apa-yang-sebenarnya-dilindungi)

<a id="ci-cd"></a>**CI/CD** (Continuous Integration / Continuous Delivery atau Deployment) — Praktik mengotomatiskan build dan test setiap kali kode di-push (CI), lalu mengotomatiskan rilis ke lingkungan target (CD). Di materi ini memakai GitHub Actions.

- Lihat juga: [Pipeline](#pipeline), [Supply chain security](#supply-chain-security)

<a id="circuit-breaker"></a>**Circuit breaker** — Pola resilience yang berhenti memanggil service yang sedang gagal untuk sementara waktu ("sirkuit terbuka"), lalu mencoba lagi secara terbatas. Mencegah kegagalan merambat ke seluruh sistem.

- Di tiga framework: ASP.NET Core: `Microsoft.Extensions.Http.Resilience` (dibangun di atas Polly); Spring Boot: Resilience4j; NestJS: library cockatiel.
- Lihat juga: [Resilience](#resilience), [Retry](#retry), [Timeout](#timeout)

<a id="circular-dependency"></a>**Circular dependency** — Kondisi ketika dua komponen atau modul saling membutuhkan satu sama lain (A bergantung ke B, dan B bergantung ke A) sehingga IoC container tidak dapat menentukan urutan instansiasi constructor. Umumnya diselesaikan dengan merancang ulang arsitektur lewat komponen ketiga, atau sebagai jalan darurat di NestJS memakai `forwardRef()`.

- Lihat juga: [forwardRef](#forwardref), [Dependency injection](#dependency-injection), [Module](#module)

<a id="claim"></a>**Claim** — Pernyataan tentang identitas pengguna yang dibawa token, misalnya `sub` (ID pengguna), `email`, atau `role`. Otorisasi sering memeriksa claim ini.

- Lihat juga: [JWT](#jwt), [Authorization](#authorization)

<a id="class"></a>**Class** — Cetak biru yang mendefinisikan data (field/property) dan perilaku (method) sebuah object. Dari satu class bisa dibuat banyak object.

- Lihat juga: [Object](#object), [OOP](#oop), [Constructor](#constructor)

<a id="class-validator"></a>**class-validator** — Library validasi TypeScript berbasis decorator (`@IsString()`, `@Min()`, `@IsUUID()`) yang berpasangan dengan `class-transformer` dan `ValidationPipe` bawaan NestJS pada codebase klasik; pada proyek baru NestJS 12, pendekatan deklaratif tanpa runtime decorator metadata ini sering digantikan oleh Standard Schema bersama Zod.

- Lihat juga: [ValidationPipe](#validation-pipe), [Standard Schema](#standard-schema), [Validation](#validation)

<a id="classpath"></a>**Classpath** — Daftar direktori dan arsip `.jar` tempat `javac` dan JVM mencari file `.class` beserta library dependency saat kompilasi maupun runtime.

- Lihat juga: [Bytecode](#bytecode), [JVM](#jvm)

<a id="clean-architecture"></a>**Clean Architecture** — Gaya arsitektur yang menempatkan domain dan use case di pusat, sementara framework, database, dan UI berada di lapisan luar. Aturan utamanya (dependency rule): dependency hanya boleh mengarah ke dalam.

- Lihat juga: [Hexagonal architecture](#hexagonal-architecture), [Layered architecture](#layered-architecture), [Vertical Slice](#vertical-slice)

<a id="clean-code"></a>**Clean code** — Praktik menulis kode yang jelas dibaca dan mudah dirawat manusia melalui penamaan bermakna, fungsi kecil berfokus tunggal, penghindaran duplikasi terukur, serta penanganan error eksplisit.

- Lihat juga: [SOLID](#solid), [DRY](#dry), [KISS](#kiss), [YAGNI](#yagni), [Refactoring](#refactoring)

<a id="cli"></a>**CLI** (Command-Line Interface) — Program yang dipakai lewat perintah teks di terminal, misalnya `dotnet`, `mvn`, `nest`, `docker`, dan `git`.

- Lihat juga: [Build tool](#build-tool)

<a id="clock"></a>**Clock** — Abstraksi sumber waktu di `java.time.Clock` yang disuntikkan ke service sebagai dependency agar unit test dapat memakai `Clock.fixed(...)` secara deterministik alih-alih bergantung pada jam OS `Instant.now()`. Padanannya di .NET adalah `TimeProvider`.

- Di tiga bahasa: C#: `TimeProvider`; Java: `java.time.Clock`; TypeScript: fungsi provider waktu `() => Temporal.Instant` yang di-inject.
- Lihat juga: [TimeProvider](#timeprovider), [Instant](#instant)

<a id="closure"></a>**Closure** — Function yang "mengingat" variabel dari scope tempat ia dibuat, walaupun dipanggil di tempat lain. Sangat umum di JavaScript/TypeScript dan juga ada di lambda C# dan Java.

- Lihat juga: [Lambda](#lambda), [Higher-order function](#higher-order-function)

<a id="clr"></a>**CLR** (Common Language Runtime) — Mesin eksekusi .NET yang menjalankan hasil compile C#.

- Lihat juga: [Runtime](#runtime), [JIT](#jit), [Garbage collection](#garbage-collection), [F01: Runtime: CLR, JVM, dan V8](../00-fondasi/F01-cara-kerja-komputer-dan-program/README.md#runtime-clr-jvm-dan-v8)

<a id="cluster"></a>**Cluster** — Sekumpulan mesin atau proses yang bekerja bersama sebagai satu sistem, misalnya cluster Kubernetes, cluster Kafka, atau beberapa instance aplikasi di belakang load balancer.

- Lihat juga: [Kubernetes](#kubernetes), [Node](#node), [Scalability](#scalability)

<a id="clustered-index"></a>**Clustered index** — [Index](#index) yang menentukan urutan penyimpanan baris tabel itu sendiri, sehingga satu tabel hanya bisa punya satu. Di SQL Server, primary key menjadi clustered index secara default bila tabel belum punya clustered index; key yang nilainya tidak naik berurutan membuat baris baru tersisip di tengah dan menimbulkan fragmentasi. PostgreSQL tidak memelihara index semacam ini.

- Lihat juga: [Index](#index), [Primary key](#primary-key)

<a id="code-coverage"></a>**Code coverage** — Persentase baris atau cabang kode yang dieksekusi oleh test. Berguna untuk menemukan kode yang belum dites, tetapi coverage tinggi tidak menjamin test-nya bermutu.

- Di tiga framework: ASP.NET Core: coverlet; Spring Boot: JaCoCo; NestJS: Vitest dengan provider `@vitest/coverage-v8` (`vitest run --coverage`).
- Lihat juga: [Unit test](#unit-test), [Mutation testing](#mutation-testing)

<a id="code-review"></a>**Code review** — Pemeriksaan perubahan kode oleh orang lain sebelum digabungkan.

- Lihat juga: [Pull request](#pull-request), [F03: GitHub, pull request, dan code review](../00-fondasi/F03-git-dan-github/README.md#github-pull-request-dan-code-review)

<a id="cold-start"></a>**Cold start** — Jeda saat platform serverless atau container harus menyalakan instance baru sebelum bisa melayani request pertama. Dipengaruhi ukuran aplikasi dan waktu startup runtime.

- Lihat juga: [Serverless](#serverless), [Native AOT](#native-aot)

<a id="collation"></a>**Collation** — Aturan database untuk membandingkan dan mengurutkan teks, misalnya apakah huruf besar dan kecil atau aksen dianggap berbeda. Collation memengaruhi hasil `WHERE`, `ORDER BY`, dan unique constraint, sehingga menggantinya pada database yang sudah berisi data perlu diuji.

- Lihat juga: [Index](#index)

<a id="collection"></a>**Collection** — Struktur data untuk menampung banyak elemen, seperti list, set, map/dictionary, dan queue.

- Di tiga bahasa: C#: `List<T>`, `Dictionary<TKey,TValue>`, `HashSet<T>`; Java: Collections Framework (`List`, `Set`, `Map`); TypeScript: `Array`, `Map`, `Set`.
- Lihat juga: [Generic](#generic), [Big-O notation](#big-o)

<a id="collection-expression"></a>**Collection expression** — Sintaks kurung siku terpadu di C# 12+ (`[a, b, ..lain]`) untuk menginisialisasi maupun menggabungkan array, `List<T>`, `ImmutableArray<T>`, hingga `ReadOnlySpan<T>` dengan target-typing otomatis dari compiler.

- Lihat juga: [Collection](#collection), [Spread element](#collection-expression), [Immutable collection](#immutable-collection)

<a id="commit"></a>**Commit** — Snapshot perubahan file yang disimpan di riwayat Git, lengkap dengan pesan dan penulisnya. Di konteks database, "commit" berarti menyelesaikan transaksi secara permanen.

- Lihat juga: [Branch](#branch), [Transaksi](#transaksi), [Rollback](#rollback)

<a id="commonjs"></a>**CommonJS** (CJS) — Sistem module klasik Node.js yang memakai pemuatan sinkron `require()` serta ekspor `module.exports`. Masih dijumpai di library lama dan skrip konfigurasi, sedangkan standar modern JavaScript dan NestJS 12 memakai ECMAScript Modules (ESM) dengan jembatan `createRequire(import.meta.url)` bila perlu memuat file `.cjs`.

- Lihat juga: [ESM dan CommonJS](#esm), [Module](#module), [package.json](#package-json)

<a id="compact-source-file"></a>**Compact source file** — Fitur resmi Java 25 (JEP 512) yang membolehkan program satu file ditulis tanpa pembungkus `class` dan `package` serta memakai method `void main()` bersama `java.lang.IO`.

- Lihat juga: [JDK](#jdk), [JShell](#jshell)

<a id="compiler"></a>**Compiler** — Program yang menerjemahkan source code ke bentuk lain sebelum dijalankan: ke bytecode (`javac`), ke IL (compiler C# Roslyn), atau ke JavaScript (`tsc`).

- Lihat juga: [Bytecode](#bytecode), [JIT](#jit), [Runtime](#runtime)

<a id="completablefuture"></a>**CompletableFuture** — Implementasi `Future` dan `CompletionStage` di Java untuk menyusun pipeline komputasi asynchronous non-blocking secara komposisional (`supplyAsync`, `thenApply`, `thenCombine`, `allOf`, `exceptionally`).

- Lihat juga: [ExecutorService](#executorservice), [Task](#task), [Promise](#promise)

<a id="component-scanning"></a>**Component scanning** — Mekanisme Spring Boot (diaktifkan lewat `@SpringBootApplication`) untuk memindai package akar dan sub-package-nya mencari class beranotasi stereotype (`@Component`, `@Service`, `@Repository`, `@RestController`) lalu mendaftarkannya otomatis sebagai bean di `ApplicationContext`.

- Lihat juga: [Bean](#bean), [IoC container](#ioc-container), [Package-by-feature](#package-by-feature)

<a id="composite-foreign-key"></a>**Composite foreign key** — [Foreign key](#foreign-key) yang terdiri dari dua kolom atau lebih sekaligus (misalnya `(tenantId, staffId)`) untuk merujuk ke [primary key](#primary-key) atau unique constraint komposit pada tabel target, sehingga integritas batas tenant atau relasi multikolom ikut dijaga oleh database.

- Di tiga framework: ASP.NET Core: `.HasForeignKey(x => new { x.TenantId, x.StaffId })` di EF Core; Spring Boot: `@JoinColumns` / `@IdClass` di JPA; NestJS: `@@unique([tenantId, id])` lalu `@relation(fields: [tenantId, staffId], references: [tenantId, id])` di Prisma.
- Lihat juga: [Foreign key](#foreign-key), [Primary key](#primary-key), [Many-to-many](#many-to-many)

<a id="composite-index"></a>**Composite index** — [Index](#index) B-tree yang diurutkan pada beberapa kolom sekaligus (urutan kolom menentukan kegunaannya: filter kolom paling kiri harus dipakai atau kondisi tetap [SARGable](#sargable)). Cocok untuk pola query `WHERE a = ? ORDER BY b` atau lookup kombinasi kolom yang sering muncul bersamaan.

- Lihat juga: [Index](#index), [Covering index](#covering-index), [SARGable](#sargable)

<a id="composition-over-inheritance"></a>**Composition over inheritance** — Prinsip desain yang menyarankan menyusun perilaku dengan menggabungkan object lain (composition) alih-alih mewarisi class induk. Hasilnya lebih fleksibel dan tidak terikat hierarki yang kaku.

- Lihat juga: [Inheritance](#inheritance), [SOLID](#solid)

<a id="concurrency"></a>**Concurrency** — Kemampuan menangani banyak pekerjaan dalam rentang waktu yang sama, baik secara bergantian maupun benar-benar paralel. Di backend, concurrency juga berarti banyak request mengubah data yang sama pada saat bersamaan.

- Lihat juga: [Thread](#thread), [Race condition](#race-condition), [Optimistic locking](#optimistic-locking)

<a id="concurrency-token"></a>**Concurrency token** — Property atau kolom versi (seperti `rowversion` di SQL Server atau field `@Version` di JPA) yang ikut diperiksa di klausa `WHERE` saat `UPDATE`/`DELETE`, sehingga penulisan yang didasarkan pada versi lama ditolak, bukan menimpa secara diam-diam.

- Di tiga framework: ASP.NET Core: `IsRowVersion()` atau `IsConcurrencyToken()`; Spring Boot: `@Version` di JPA; NestJS: kolom versi yang dicek manual di `where` Prisma. Di TypeORM, `@VersionColumn` hanya menaikkan angkanya saat menyimpan; `save()` tidak memeriksanya, jadi pemeriksaan versi harus diminta sendiri.
- Lihat juga: [Optimistic locking](#optimistic-locking), [Lost update](#lost-update), [Concurrency](#concurrency)

<a id="concurrenthashmap"></a>**ConcurrentHashMap** — Implementasi `Map` thread-safe berkinerja tinggi di Java (`java.util.concurrent.ConcurrentHashMap`) yang mempartisi penguncian per segmen/bucket dengan operasi atomik aman seperti `compute` dan `merge`. Padanan di C# adalah `ConcurrentDictionary<TKey, TValue>`.

- Lihat juga: [Thread safety](#thread-safety), [HashMap](#hashmap), [Concurrency](#concurrency)

<a id="conditional-bean"></a>**Conditional bean** — Bean Spring yang hanya dibuat bila syarat tertentu terpenuhi saat startup lewat anotasi seperti `@ConditionalOnProperty`, `@ConditionalOnMissingBean`, atau `@Profile`. Fondasi utama fitur auto-configuration serta pengaktifan implementasi palsu vs produksi.

- Lihat juga: [Auto-configuration](#auto-configuration), [Profile](#profile), [Bean](#bean)

<a id="conditional-request"></a>**Conditional request** (request bersyarat) — Request yang hanya dijalankan penuh bila syarat di header terpenuhi, misalnya `If-Match` atau `If-None-Match`.

- Lihat juga: [ETag](#etag), [Lost update](#lost-update), [F05: ETag dan request bersyarat](../00-fondasi/F05-desain-rest-api/README.md#etag-dan-request-bersyarat)

<a id="conditional-type"></a>**Conditional type** — Tipe generik di TypeScript berbentuk `T extends U ? X : Y` yang memilih hasil tipe secara kondisional saat kompilasi (sering dipadukan dengan kata kunci `infer` untuk mengekstrak tipe di dalam `Promise<infer R>` atau array).

- Lihat juga: [Generic](#generic), [Mapped type](#mapped-type), [Type narrowing](#type-narrowing)

<a id="config-namespace"></a>**Config namespace** — Fitur di `@nestjs/config` memakai `registerAs(nama, factory)` untuk mengelompokkan konfigurasi terkait menjadi objek terstruktur yang terisolasi dan type-safe via `ConfigType<typeof ...>`.

- Lihat juga: [Configuration](#configuration), [Options pattern](#options-pattern), [Injection token](#injection-token)

<a id="configuration-properties"></a>**ConfigurationProperties** — Anotasi Spring Boot (`@ConfigurationProperties(prefix = "...")`) untuk mengikat sekelompok properti YAML/environment ke class atau Java `record` immutable secara type-safe lengkap dengan Bean Validation (`@Validated`).

- Lihat juga: [Configuration](#configuration), [Relaxed binding](#relaxed-binding), [Fail-fast](#fail-fast)

<a id="constraint"></a>**Constraint** — Aturan data yang ditegakkan database, misalnya `NOT NULL`, `UNIQUE`, `CHECK`, primary key, dan foreign key.

- Lihat juga: [Primary key](#primary-key), [Foreign key](#foreign-key), [Invariant](#invariant), [F06: Model relasional dan ERD](../00-fondasi/F06-database-relasional-dan-sql/README.md#model-relasional-dan-erd)

<a id="content-negotiation"></a>**Content negotiation** — Mekanisme HTTP ketika client menyebut format yang diinginkan lewat header seperti `Accept`.

- Lihat juga: [Header](#header), [Representasi](#representation), [F05: Versioning](../00-fondasi/F05-desain-rest-api/README.md#versioning)

<a id="contravariance"></a>**Contravariance** — Sifat parameter tipe generik yang hanya dikonsumsi sebagai input method (ditandai modifier `in` di C# atau wildcard `? super T` di Java) sehingga supertype dapat menggantikan subtype secara type-safe, misalnya auditor umum `IAuditor<Produk>` dipakai di tempat `IAuditor<Kursi>`.

- Di dua bahasa: C#: modifier `in` (`Action<in T>`); Java: consumer wildcard `? super T` (aturan PECS); TypeScript: posisi parameter fungsi secara otomatis bersifat contravariant di bawah `strictFunctionTypes`.
- Lihat juga: [Covariance](#covariance), [Wildcard](#wildcard), [Generic](#generic)

<a id="conventional-commits"></a>**Conventional Commits** — Spesifikasi format pesan commit `<type>(<scope>): <deskripsi>`.

- Lihat juga: [Commit](#commit), [Semantic versioning](#semantic-versioning), [F03: Conventional Commits](../00-fondasi/F03-git-dan-github/README.md#conventional-commits)

<a id="cookie"></a>**Cookie** — Data kecil yang diminta server untuk disimpan client lewat header `Set-Cookie` dan dikirim balik pada request berikutnya.

- Lihat juga: [Session](#session), [CSRF](#csrf), [Header](#header), [F04: Cookie](../00-fondasi/F04-cara-kerja-internet-dan-web/README.md#cookie)

<a id="covariance"></a>**Covariance** — Sifat parameter tipe generik yang hanya diproduksi sebagai nilai kembalian (ditandai modifier `out` di C# atau wildcard `? extends T` di Java) sehingga tipe generik anak boleh menggantikan tipe induk secara aman, misalnya `IEnumerable<KursiJati>` dibaca sebagai `IEnumerable<Produk>`.

- Di dua bahasa: C#: modifier `out` (`IEnumerable<out T>`); Java: producer wildcard `? extends T` (aturan PECS).
- Lihat juga: [Contravariance](#contravariance), [Wildcard](#wildcard), [Generic](#generic)

<a id="covering-index"></a>**Covering index** — [Index](#index) (komposit atau memakai klausa `INCLUDE`) yang sudah memuat seluruh kolom yang dibutuhkan query baik untuk filter maupun `SELECT`, sehingga database cukup membaca halaman index lewat index-only scan tanpa melompat ke tabel utama (heap/clustered table).

- Lihat juga: [Index](#index), [Composite index](#composite-index), [Index scan](#index-scan)

<a id="cpu"></a>**CPU** (Central Processing Unit) — Bagian komputer yang menjalankan instruksi. CPU modern punya beberapa core, yaitu unit yang masing-masing menjalankan aliran instruksi sendiri.

- Lihat juga: [RAM](#ram), [Thread](#thread), [CPU-bound dan I/O-bound](#cpu-io-bound), [F01: CPU, RAM, storage, dan sistem operasi](../00-fondasi/F01-cara-kerja-komputer-dan-program/README.md#cpu-ram-storage-dan-sistem-operasi)

<a id="cpu-io-bound"></a>**CPU-bound dan I/O-bound** — Pekerjaan CPU-bound menghabiskan waktunya untuk menghitung; pekerjaan I/O-bound menghabiskan waktunya untuk menunggu input atau output, seperti disk dan jaringan.

- Lihat juga: [Asynchronous](#asynchronous), [Worker threads](#worker-threads), [Event loop](#event-loop), [F01: Satu thread JavaScript, banyak pekerjaan](../00-fondasi/F01-cara-kerja-komputer-dan-program/README.md#satu-thread-javascript-banyak-pekerjaan)

<a id="csproj"></a>**csproj** — Berkas manifest project .NET berformat XML SDK-style yang mendefinisikan `<TargetFramework>`, `<OutputType>`, referensi antar-project (`<ProjectReference>`), serta paket pihak ketiga (`<PackageReference>`). Konfigurasi bersama beberapa `.csproj` umumnya ditarik ke `Directory.Build.props`.

- Lihat juga: [Solution (.slnx)](#solution-slnx), [Central Package Management](#central-package-management), [Build tool](#build-tool)

<a id="cte"></a>**CTE** (Common Table Expression) — Hasil antara bernama yang ditulis dengan `WITH` agar query bertahap lebih mudah dibaca.

- Lihat juga: [Query](#query), [SQL](#sql), [F06: Subquery dan CTE](../00-fondasi/F06-database-relasional-dan-sql/README.md#subquery-dan-cte)

<a id="currying"></a>**Currying** — Teknik mengubah fungsi berparameter banyak menjadi rangkaian fungsi satu parameter berurutan (`(persen) => (hargaSen) => ...`) sehingga mudah membuat fungsi terspesialisasi sebagian lewat partial application dan dirangkai pada pipeline komposisi.

- Lihat juga: [Higher-order function](#higher-order-function), [Lambda](#lambda), [Pure function](#pure-function)

<a id="cursor-pagination"></a>**Cursor pagination** — Pagination yang mengambil baris sesudah penanda baris terakhir yang sudah dibaca. Di database sering diwujudkan sebagai keyset pagination.

- Lihat juga: [Pagination](#pagination), [Index](#index), [F05: Pagination](../00-fondasi/F05-desain-rest-api/README.md#pagination)

<a id="custom-decorator"></a>**Custom decorator** — Decorator buatan sendiri, di NestJS biasanya untuk mengambil nilai dari request sebagai argumen handler atau untuk menempelkan metadata pada route.

- Di tiga framework: ASP.NET Core: custom attribute; Spring Boot: custom annotation dan `HandlerMethodArgumentResolver`; NestJS: `createParamDecorator` dan `Reflector.createDecorator`.
- Lihat juga: [Decorator](#decorator), [Reflector](#reflector)

<a id="custom-provider"></a>**Custom provider** — Cara mendaftarkan provider di NestJS di luar deklarasi class standar memakai objek `{ provide, useClass | useValue | useFactory | useExisting }`, sehingga IoC container dapat menyuntikkan nilai konstan, alias, implementasi dinamis, atau factory asinkron.

- Lihat juga: [Provider](#provider), [Injection token](#injection-token), [Factory](#factory)

<a id="configuration"></a>**Konfigurasi** (configuration) — Nilai yang mengatur perilaku aplikasi tanpa mengubah kode, seperti connection string, URL service lain, dan batas waktu. Biasanya berbeda per environment.

- Di tiga framework: ASP.NET Core: `IConfiguration` dengan `appsettings.json` dan environment variable; Spring Boot: `application.yml`/`application.properties` dan `Environment`; NestJS: `@nestjs/config` dengan `ConfigService`.
- Lihat juga: [Options pattern](#options-pattern), [Environment variable](#environment-variable), [Profile](#profile)

<a id="connection-pooling"></a>**Connection pooling** — Teknik menyimpan sejumlah koneksi database yang sudah terbuka untuk dipakai ulang, karena membuka koneksi baru itu mahal. Ukuran pool yang salah adalah sumber masalah performa yang sering terjadi.

- Di tiga framework: ASP.NET Core: pooling bawaan driver ADO.NET (mis. `Microsoft.Data.SqlClient`); Spring Boot: HikariCP (default); NestJS: pool bawaan Prisma/driver database.
- Lihat juga: [Connection string](#connection-string)

<a id="connection-string"></a>**Connection string** — Teks berisi informasi untuk terhubung ke database: host, port, nama database, user, dan password. Karena memuat secret, connection string production tidak boleh di-commit.

- Lihat juga: [Secret management](#secret-management), [Konfigurasi](#configuration)

<a id="constructor"></a>**Constructor** — Method khusus yang dipanggil saat object dibuat untuk menginisialisasi state-nya. Constructor juga menjadi tempat dependency diterima pada constructor injection.

- Lihat juga: [Class](#class), [Dependency injection](#dependency-injection)

<a id="constructor-injection"></a>**Constructor injection** — Pola penyuntikan dependency melalui parameter constructor (dengan field `readonly` atau `final`) sehingga dependensi bersifat wajib sejak object dibuat, aman terhadap immutability, dan mudah diuji dengan unit test murni tanpa container framework.

- Lihat juga: [Constructor](#constructor), [Dependency injection](#dependency-injection), [Service locator](#service-locator)

<a id="consumer"></a>**Consumer** — Komponen yang menerima dan memproses message dari queue atau topic.

- Lihat juga: [Producer](#producer), [Consumer group](#consumer-group), [Idempotent consumer](#idempotent-consumer)

<a id="consumer-group"></a>**Consumer group** — Di Kafka, sekelompok consumer yang berbagi beban membaca sebuah topic: setiap partition hanya dibaca oleh satu consumer dalam grup yang sama.

- Lihat juga: [Partition](#partition), [Topic](#topic), [Offset](#offset)

<a id="container"></a>**Container** — Proses terisolasi yang membawa aplikasi beserta semua dependency-nya, sehingga berjalan sama di laptop, server CI, dan production. Lebih ringan daripada virtual machine karena berbagi kernel OS. (Jangan tertukar dengan "DI container", lihat [IoC](#ioc).)

- Lihat juga: [Image](#image), [Dockerfile](#dockerfile), [Kubernetes](#kubernetes)

<a id="context-map"></a>**Context map** — Diagram DDD yang memetakan hubungan antar-bounded context, misalnya siapa yang menjadi upstream/downstream dan di mana anti-corruption layer dipasang.

- Lihat juga: [Bounded context](#bounded-context), [Anti-corruption layer](#anti-corruption-layer)

<a id="contract-test"></a>**Contract test** — Test yang memastikan provider API dan consumer-nya sepakat tentang format request dan response, tanpa menjalankan seluruh sistem.

- Di tiga framework: ASP.NET Core: PactNet; Spring Boot: Spring Cloud Contract; NestJS: Pact (`@pact-foundation/pact`).
- Lihat juga: [Integration test](#integration-test), [Microservices](#microservices)

<a id="control-flow"></a>**Control flow** — Alur urutan eksekusi pernyataan program yang diatur lewat percabangan (`if`/`else`, `switch`), perulangan (`for`, `while`), dan lompatan kontrol (`return`, `break`, `continue`).

- Lihat juga: [Guard clause](#guard-clause), [Switch expression](#switch-expression)

<a id="controller"></a>**Controller** — Class yang menerima request HTTP pada route tertentu, memanggil logika aplikasi, lalu mengembalikan response.

- Di tiga framework: ASP.NET Core: class turunan `ControllerBase` dengan `[ApiController]` (atau Minimal APIs sebagai alternatif tanpa controller); Spring Boot: `@RestController`; NestJS: class dengan `@Controller()`.
- Lihat juga: [Route](#route), [Endpoint](#endpoint), [Minimal APIs](#minimal-apis)

<a id="controller-advice"></a>**ControllerAdvice** — Anotasi Spring MVC (`@ControllerAdvice` atau `@RestControllerAdvice`) untuk menyatukan penanganan exception (`@ExceptionHandler`), inisialisasi binder, dan pembentukan respons terpusat lintas seluruh controller, misalnya memetakan error domain menjadi `ProblemDetail` RFC 9457.

- Di tiga framework: ASP.NET Core: `IExceptionHandler`; Spring Boot: `@RestControllerAdvice` + `@ExceptionHandler`; NestJS: global `ExceptionFilter` (`@Catch()`).
- Lihat juga: [IExceptionHandler](#iexceptionhandler), [Exception filter (NestJS)](#nest-exception-filter), [Problem Details](#problem-details)

<a id="correlation-id"></a>**Correlation ID** — ID yang ditempel pada sebuah request dan diteruskan ke semua log serta panggilan service lanjutan, sehingga seluruh jejak satu operasi bisa ditelusuri. Nilai yang datang dari client harus divalidasi. Ia berbeda dengan trace ID milik distributed tracing, walaupun sebagian tim memakai trace ID untuk tujuan yang sama.

- Di tiga framework: ASP.NET Core: middleware sendiri untuk header `X-Correlation-Id` dengan `LogContext` Serilog atau `ILogger.BeginScope` (trace ID di `Activity` adalah hal terpisah); Spring Boot: filter sendiri dengan MDC (Mapped Diagnostic Context); NestJS: `AsyncLocalStorage` (mis. lewat `nestjs-cls`).
- Lihat juga: [Distributed tracing](#distributed-tracing), [Trace ID](#trace-id), [Structured logging](#structured-logging), [Log scope](#log-scope), [MDC](#mdc)

<a id="cors"></a>**CORS** (Cross-Origin Resource Sharing) — Mekanisme berbasis header HTTP yang memberi tahu browser dari origin (scheme, host, dan port) mana JavaScript diizinkan membaca response lintas origin (melonggarkan same-origin policy). Untuk request non-sederhana, browser mengirim preflight `OPTIONS` terlebih dahulu. CORS bukan mekanisme otorisasi server.

- Di tiga framework: ASP.NET Core: `AddCors()` dan `UseCors()`; Spring Boot: `CorsFilter`, konfigurasi CORS di Spring MVC, atau Spring Security (`CorsConfigurationSource`); NestJS: `app.enableCors()`.
- Lihat juga: [Same-origin policy](#same-origin-policy), [Preflight request](#preflight-request), [Origin](#origin), [CSRF](#csrf), [Security header](#security-header)

<a id="cqrs"></a>**CQRS** (Command Query Responsibility Segregation) — Pola yang memisahkan model untuk mengubah data (command) dari model untuk membaca data (query). Bisa sesederhana handler terpisah, atau sejauh database baca dan tulis yang berbeda.

- Di tiga framework: ASP.NET Core: handler buatan sendiri (MediatR kini berlisensi komersial, jadi bukan jalur utama); Spring Boot: implementasi sendiri tanpa library; NestJS: `@nestjs/cqrs` (`CommandBus`, `QueryBus`, `EventBus`).
- Lihat juga: [Read model](#read-model), [Event sourcing](#event-sourcing)

<a id="concurrent-index"></a>**CREATE INDEX CONCURRENTLY** — Perintah DDL PostgreSQL untuk membangun [index](#index) pada tabel production yang aktif tanpa memegang [lock](#lock) penulisan (`INSERT`/`UPDATE`/`DELETE`) selama index dibangun. Karena memakai dua fase pemindaian di luar blok transaksi tunggal, file [migration](#migration) tidak boleh dibungkus transaksi (di Flyway: deteksi otomatis `PostgreSQLParser` atau file pendamping `<nama>.sql.conf` berisi `executeInTransaction=false`, ditambah `spring.flyway.postgresql.transactional-lock: false` pada PostgreSQL).

- Lihat juga: [Index](#index), [Lock](#lock), [Migration](#migration)

<a id="cron-expression"></a>**Cron expression** — Format teks untuk jadwal berulang, misalnya `0 0 1 * * *` untuk "setiap hari pukul 01.00". Jumlah field dan artinya sedikit berbeda antar-library, jadi selalu cek dokumentasinya.

- Di tiga framework: ASP.NET Core: Hangfire atau Quartz.NET; Spring Boot: `@Scheduled(cron = "...")`; NestJS: `@Cron()` dari `@nestjs/schedule`.
- Lihat juga: [Scheduler](#scheduler), [Background job](#background-job)

<a id="cross-cutting-concern"></a>**Cross-cutting concern** — Kebutuhan yang memotong banyak fitur sekaligus tetapi bukan aturan bisnis salah satunya, misalnya logging, penanganan error, correlation ID, audit, dan CORS. Biasanya ditaruh di pipeline atau lapisan bersama agar tidak disalin ke setiap handler.

- Di tiga framework: ASP.NET Core: middleware dan filter; Spring Boot: Servlet filter, `HandlerInterceptor`, dan AOP; NestJS: middleware, guard, interceptor, pipe, dan exception filter.
- Lihat juga: [Request pipeline](#request-pipeline), [Middleware](#middleware), [AOP](#aop)

<a id="crud"></a>**CRUD** (Create, Read, Update, Delete) — Empat operasi dasar terhadap data. Banyak endpoint REST dasar memetakan langsung ke CRUD.

- Lihat juga: [REST](#rest), [Repository](#repository)

<a id="csrf"></a>**CSRF** (Cross-Site Request Forgery) — Serangan yang memanfaatkan cookie login korban agar browser mengirim request berbahaya ke aplikasi tanpa disadari. Relevan untuk autentikasi berbasis cookie, kurang relevan untuk API dengan bearer token.

- Di tiga framework: ASP.NET Core: antiforgery (`AddAntiforgery()`); Spring Boot: proteksi CSRF bawaan Spring Security; NestJS: middleware pihak ketiga seperti csrf-csrf.
- Lihat juga: [CORS](#cors), [Session](#session)

---

## D

<a id="dapper"></a>**Dapper** — Micro-ORM ringan untuk .NET yang memetakan hasil SQL mentah ke class atau record C# dengan overhead minimal di atas ADO.NET (`IDbConnection` / `DbConnection`), sambil tetap mewajibkan [parameterized query](#parameterized-query). Sering dipakai berdampingan dengan EF Core pada query reporting atau analitik yang kompleks.

- Lihat juga: [ORM](#orm), [Parameterized query](#parameterized-query), [DbContext](#dbcontext)

<a id="data-annotation"></a>**Data annotation** — Cara mengonfigurasi mapping ORM dengan menempelkan attribute atau annotation langsung pada class dan property entity (seperti `[Table]`, `[MaxLength]`, `[Precision]` di EF Core atau `@Table`, `@Column` di JPA). Praktis untuk kasus sederhana, tetapi mencampur detail database ke dalam class domain bila dipakai berlebihan. Untuk attribute validasi .NET, lihat [DataAnnotations](#data-annotations).

- Di tiga framework: ASP.NET Core: attribute .NET/EF Core (`[Table]`, `[MaxLength]`, `[Precision]`), yang kalah prioritas dari Fluent API; Spring Boot: annotation Jakarta Persistence (`jakarta.persistence.*`); NestJS: decorator TypeORM (`@Entity`, `@Column`), sedangkan Prisma memakai file `schema.prisma`.
- Lihat juga: [Fluent API](#fluent-api), [DataAnnotations](#data-annotations), [Entity](#entity)

<a id="data-mapper"></a>**Data Mapper** — Pola [ORM](#orm) yang memisahkan class domain (tanpa method database di dalamnya) dari komponen terpisah yang membaca dan menulis baris, seperti `DbContext` di EF Core, `EntityManager` di JPA, atau `Repository<T>` di TypeORM.

- Di tiga framework: ASP.NET Core: EF Core (`DbContext`); Spring Boot: JPA (`EntityManager`); NestJS: TypeORM lewat `Repository<T>` (Prisma Client mengembalikan object biasa, bukan instance class entity).
- Lihat juga: [Active Record](#active-record), [Repository](#repository), [ORM](#orm)

<a id="data-oriented-programming"></a>**Data-oriented programming** (DOP) — Paradigma pemodelan domain di Java modern yang memisahkan data immutable (`record`) serta himpunan varian tertutup (`sealed interface`) dari fungsi pemroses pola (`switch` + `record pattern`) sehingga compiler menjamin exhaustiveness tanpa pewarisan perilaku yang gemuk.

- Lihat juga: [Record](#record), [Pattern matching](#pattern-matching), [Switch expression](#switch-expression)

<a id="data-annotations"></a>**DataAnnotations** — Kumpulan atribut validasi standar di namespace `System.ComponentModel.DataAnnotations` .NET (seperti `[Required]`, `[StringLength]`, `[Range]`, `[RegularExpression]`) serta `IValidatableObject`, yang mulai .NET 10 dijalankan otomatis pada endpoint Minimal APIs saat `builder.Services.AddValidation()` aktif.

- Lihat juga: [Validation](#validation), [FluentValidation](#fluentvalidation), [Bean Validation](#bean-validation)

<a id="relational-database"></a>**Database relasional** — Database yang menyimpan data dalam tabel yang saling berhubungan lewat key, dengan aturan yang ditegakkan database.

- Lihat juga: [Database](#database), [SQL](#sql), [Primary key](#primary-key), [F06: Model relasional dan ERD](../00-fondasi/F06-database-relasional-dan-sql/README.md#model-relasional-dan-erd)

<a id="data-scoping"></a>**Data scoping** — Membatasi data yang bisa dilihat pengguna berdasarkan konteksnya, misalnya hanya data perusahaan atau tenant miliknya. Sebaiknya ditegakkan di satu tempat terpusat, bukan di setiap query.

- Di tiga framework: ASP.NET Core: global query filter EF Core (`HasQueryFilter`); Spring Boot: Hibernate `@Filter` atau pengecekan di layer repository; NestJS: Prisma Client extension atau Row-Level Security PostgreSQL.
- Lihat juga: [Multi-tenancy](#multi-tenancy), [Row-Level Security](#row-level-security)

<a id="database"></a>**Database** — Sistem untuk menyimpan, mengambil, dan menjaga konsistensi data secara permanen. Materi ini memakai database relasional (SQL Server, PostgreSQL) dan NoSQL (MongoDB, Redis).

- Lihat juga: [SQL](#sql), [NoSQL](#nosql), [Transaksi](#transaksi)

<a id="dataloader"></a>**DataLoader** — Pola di GraphQL yang mengumpulkan banyak permintaan data kecil dalam satu siklus lalu mengambilnya sekaligus, untuk mencegah masalah N+1.

- Di tiga framework: ASP.NET Core: DataLoader di Hot Chocolate; Spring Boot: `@BatchMapping` di Spring for GraphQL; NestJS: package `dataloader` di resolver.
- Lihat juga: [GraphQL](#graphql), [N+1 query](#n-plus-1)

<a id="dateonly"></a>**DateOnly dan TimeOnly** — Dua struct khusus di .NET 6+ untuk merepresentasikan tanggal murni tanpa jam maupun offset zona waktu (`DateOnly`, misalnya tanggal faktur atau tanggal lahir) serta jam dinding tanpa tanggal (`TimeOnly`, misalnya jam buka operasional).

- Di tiga bahasa: C#: `DateOnly` & `TimeOnly`; Java: `LocalDate` & `LocalTime`; TypeScript: `Temporal.PlainDate` & `Temporal.PlainTime`.
- Lihat juga: [DateTimeOffset](#datetimeoffset), [Temporal API](#temporal-api)

<a id="datetimeoffset"></a>**DateTimeOffset** — Tipe waktu di .NET yang menyimpan tanggal-waktu sekaligus offset persisnya terhadap UTC (seperti `+07:00`), sehingga tidak memiliki ambiguitas seperti `DateTime` dengan `DateTimeKind.Unspecified`. Ideal untuk mencatat timestamp kejadian bisnis di backend dan database.

- Di tiga bahasa: C#: `DateTimeOffset`; Java: `Instant` / `OffsetDateTime` / `ZonedDateTime`; TypeScript: `Temporal.Instant` / `Temporal.ZonedDateTime`.
- Lihat juga: [UTC](#utc), [IANA timezone](#iana-timezone), [DateOnly dan TimeOnly](#dateonly)

<a id="dbcontext"></a>**DbContext** — Unit koordinasi utama di Entity Framework Core yang memegang koneksi database, konfigurasi mapping entity, `DbSet<T>` untuk query, change tracker, dan `SaveChanges()`/`SaveChangesAsync()`. `AddDbContext` mendaftarkannya sebagai `Scoped` (satu instance per request), dan satu instance tidak boleh dipakai beberapa thread bersamaan.

- Di tiga framework: ASP.NET Core: turunan `DbContext` di EF Core; Spring Boot: `EntityManager` (persistence context JPA); NestJS: `PrismaClient` / `PrismaService`, atau `DataSource`/`EntityManager` TypeORM.
- Lihat juga: [ORM](#orm), [Change tracking](#change-tracking), [Unit of work](#unit-of-work)

<a id="ddd"></a>**DDD** (Domain-Driven Design) — Pendekatan desain software yang berpusat pada pemahaman mendalam tentang domain bisnis, dikembangkan bersama pakar domain. Terdiri dari bagian strategic (bounded context, ubiquitous language) dan tactical (entity, value object, aggregate).

- Lihat juga: [Aggregate](#aggregate), [Bounded context](#bounded-context), [Value object](#value-object), [Domain event](#domain-event)

<a id="ddl-dml"></a>**DDL dan DML** — DDL (Data Definition Language) mengatur struktur, seperti `CREATE`, `ALTER`, `DROP`. DML (Data Manipulation Language) mengolah isi data, seperti `SELECT`, `INSERT`, `UPDATE`, `DELETE`.

- Lihat juga: [SQL](#sql), [Schema](#schema), [Migration](#migration), [F06: DDL dan DML](../00-fondasi/F06-database-relasional-dan-sql/README.md#ddl-dan-dml)

<a id="deadlock"></a>**Deadlock** — Kondisi ketika dua proses atau transaksi saling menunggu resource yang dikunci pihak lain sehingga tidak ada yang bisa lanjut. Database biasanya mendeteksinya dan membatalkan salah satu transaksi, yang lalu perlu di-retry.

- Lihat juga: [Lock](#lock), [Transaksi](#transaksi), [Retry](#retry)

<a id="dlq"></a>**Dead-letter queue** (DLQ) — Queue khusus untuk message yang gagal diproses setelah sejumlah percobaan. Message di sana bisa diperiksa dan diproses ulang secara manual tanpa memblokir message lain.

- Lihat juga: [Queue](#queue), [Retry](#retry), [Message broker](#message-broker)

<a id="debugging"></a>**Debugging** — Proses menemukan dan memperbaiki penyebab bug, biasanya dengan debugger (breakpoint, step, inspeksi variabel) dan log.

- Lihat juga: [Logging](#logging)

<a id="decorator"></a>**Decorator** — Dua arti yang berkaitan. (1) Design pattern yang membungkus object untuk menambah perilaku tanpa mengubah class aslinya. (2) Sintaks TypeScript `@Nama()` untuk menempelkan metadata atau perilaku pada class dan member. NestJS memakai decorator di mana-mana (`@Controller()`, `@Injectable()`).

- Lihat juga: [Annotation](#annotation), [Attribute](#attribute), [Design pattern](#design-pattern)

<a id="default-method"></a>**Default interface method** — Implementasi bawaan yang boleh ditulis langsung di dalam deklarasi `interface` (keyword `default` di Java, atau langsung ber-body di C# 8+). Dirancang terutama untuk menambah method baru ke interface tanpa mematahkan class lama yang sudah mengimplementasikannya.

- Lihat juga: [Interface](#interface), [Polymorphism](#polymorphism), [Backward compatibility](#backward-compatibility)

<a id="defense-in-depth"></a>**Defense in depth** — Pertahanan berlapis, agar kegagalan satu pelindung masih ditahan lapisan lain.

- Lihat juga: [Least privilege](#least-privilege), [F09: Least privilege dan defense in depth](../00-fondasi/F09-dasar-keamanan-aplikasi-web/README.md#least-privilege-dan-defense-in-depth)

<a id="deferred-execution"></a>**Deferred execution** — Perilaku di mana query atau rangkaian operasi baru benar-benar dijalankan saat hasilnya dibutuhkan, bukan saat didefinisikan. Terjadi di LINQ (C#) dan Stream API (Java, disebut lazy evaluation).

- Lihat juga: [LINQ](#linq), [Stream](#stream)

<a id="delegate"></a>**Delegate** — Tipe referensi bertipe aman di C# yang merepresentasikan kontrak tanda tangan fungsi/method, memungkinkan sebuah method atau ekspresi lambda dikirim sebagai argumen (`Action<T>`, `Func<T, TResult>`, maupun `delegate` bernama kustom).

- Lihat juga: [Lambda](#lambda), [Functional interface](#functional-interface), [LINQ](#linq)

<a id="delegating-handler"></a>**Delegating handler** — Komponen berantai pada HTTP client yang memproses request keluar dan response-nya, mirip middleware untuk arah sebaliknya.

- Di tiga framework: ASP.NET Core: `DelegatingHandler` dengan `AddHttpMessageHandler`; Spring Boot: `ClientHttpRequestInterceptor`; NestJS: interceptor Axios atau pembungkus `fetch`.
- Lihat juga: [Middleware](#middleware), [HTTP client](#http-client), [Correlation ID](#correlation-id)

<a id="deny-by-default"></a>**Deny by default** — Prinsip bahwa semua akses ditolak kecuali ada aturan yang jelas mengizinkannya.

- Lihat juga: [Authorization](#authorization), [Fail closed](#fail-closed), [F09: Authentication vs authorization](../00-fondasi/F09-dasar-keamanan-aplikasi-web/README.md#authentication-vs-authorization)

<a id="dependency"></a>**Dependency** — Sesuatu yang dibutuhkan sebuah komponen untuk bekerja. Dua konteks: (1) library eksternal yang dipakai project (paket NuGet, Maven, npm); (2) object lain yang dibutuhkan sebuah class (misalnya repository yang dibutuhkan service).

- Lihat juga: [Dependency injection](#dependency-injection), [Package manager](#package-manager)

<a id="dependency-injection"></a>**Dependency injection** (DI) — Teknik di mana sebuah object menerima dependency-nya dari luar (biasanya lewat constructor), alih-alih membuatnya sendiri. Hasilnya kode lebih mudah dites dan diganti implementasinya.

- Di tiga framework: ASP.NET Core: container bawaan, registrasi di `builder.Services` (`IServiceCollection`); Spring Boot: IoC container (`ApplicationContext`) dengan bean; NestJS: provider `@Injectable()` yang didaftarkan di `@Module()`.
- Lihat juga: [IoC](#ioc), [Lifetime](#lifetime), [Bean](#bean), [Provider](#provider)

<a id="dependency-scope"></a>**Dependency scope** — Aturan di `pom.xml` Maven (seperti `compile`, `test`, `runtime`, dan `provided`) yang menentukan kapan sebuah library tersedia pada classpath kompilasi, saat menjalankan test, dan apakah ikut dikemas ke artefak aplikasi.

- Lihat juga: [Maven](#maven), [pom.xml](#pom-xml), [Classpath](#classpath)

<a id="deployment"></a>**Deployment** — Proses memasang versi aplikasi ke lingkungan target (staging, production). Di Kubernetes, `Deployment` juga nama object yang mengelola replika pod.

- Lihat juga: [CI/CD](#ci-cd), [Zero-downtime deployment](#zero-downtime-deployment), [Kubernetes](#kubernetes)

<a id="deque"></a>**Deque** (Double-Ended Queue) — Struktur data antrean dua ujung yang mengizinkan tambah dan ambil elemen secara `O(1)` di depan maupun di belakang, sehingga dapat dipakai sebagai FIFO queue maupun LIFO stack.

- Di tiga bahasa: C#: `Queue<T>` dan `Stack<T>` dipisah (atau `LinkedList<T>` untuk kedua ujung); Java: `ArrayDeque<E>` mengimplementasikan interface `Deque<E>` (menggantikan class lama `Stack`); TypeScript: `Array<T>` atau circular buffer saat antrean berukuran besar.
- Lihat juga: [Queue](#queue), [Stack](#stack), [LinkedList](#linkedlist)

<a id="derived-query"></a>**Derived query** — Query yang diturunkan Spring Data dari nama method repository, misalnya `findByAccountNumber`, tanpa menulis JPQL atau SQL.

- Lihat juga: [Spring Data JPA](#spring-data-jpa), [JPQL](#jpql), [Repository](#repository)

<a id="design-pattern"></a>**Design pattern** — Solusi umum yang sudah teruji untuk masalah desain yang berulang, seperti Factory, Strategy, Observer, dan Adapter. Pattern adalah kosakata bersama, bukan template yang wajib dipakai.

- Lihat juga: [SOLID](#solid), [Decorator](#decorator), [Singleton](#singleton)

<a id="devtools"></a>**DevTools** (`spring-boot-devtools`) — Dependency khusus development di Spring Boot yang mempercepat iterasi lokal dengan memicu restart cepat class aplikasi memakai classloader terpisah setiap kali hasil compile berubah, sambil otomatis dinonaktifkan ketika aplikasi dikemas menjadi JAR production.

- Lihat juga: [Hot reload](#hot-reload), [Classpath](#classpath), [JAR](#jar)

<a id="dictionary"></a>**Dictionary** — Struktur data pasangan key-value dengan pencarian, penyisipan, dan penghapusan key rata-rata `O(1)` menggunakan hash table. Setiap key harus unik.

- Di tiga bahasa: C#: `Dictionary<TKey, TValue>` (diperiksa aman dengan `TryGetValue`); Java: `Map<K, V>` seperti `HashMap<K, V>`; TypeScript: `Map<K, V>` atau `Record<K, V>` untuk key literal terbatas.
- Lihat juga: [Map](#map), [HashMap](#hashmap), [Hashing](#hashing)

<a id="digest"></a>**Digest** (image digest) — Sidik jari isi image (sha256) yang selalu menunjuk isi yang persis sama.

- Lihat juga: [Image](#image), [Tag](#tag), [Hashing](#hashing), [F08: Image, layer, dan registry](../00-fondasi/F08-docker-dasar/README.md#image-layer-dan-registry)

<a id="dirty-checking"></a>**Dirty checking** — Mekanisme pada [ORM](#orm) yang membandingkan nilai entity saat ini dengan salinan nilai saat dimuat untuk menentukan entity mana yang perlu di-`UPDATE`, lalu mengirimnya saat `SaveChanges` (EF Core) atau saat [persistence context](#persistence-context) di-flush (Hibernate). EF Core secara default hanya menulis kolom yang berubah. Hibernate secara default menulis semua kolom yang updatable, kecuali entity diberi `@DynamicUpdate`.

- Di tiga framework: ASP.NET Core: `ChangeTracker` EF Core; Spring Boot: persistence context Hibernate; NestJS: Prisma tidak punya, sedangkan `save()` TypeORM membaca baris dari database lalu membandingkannya.
- Lihat juga: [Change tracking](#change-tracking), [Persistence context](#persistence-context), [DbContext](#dbcontext)

<a id="discriminated-union"></a>**Discriminated union** — Tipe TypeScript yang merupakan gabungan beberapa bentuk object, masing-masing ditandai field pembeda (misalnya `status: 'paid' | 'refunded'`). Compiler bisa memastikan semua kasus ditangani. Padanan konsepnya di Java adalah sealed interface dengan record.

- Lihat juga: [Pattern matching](#pattern-matching), [Sealed](#sealed)

<a id="distributed-monolith"></a>**Distributed monolith** — Sistem yang dipecah menjadi banyak service tetapi tetap terikat erat, sehingga harus hidup dan dirilis bersama.

- Lihat juga: [Microservices](#microservices), [Modular monolith](#modular-monolith), [F10: 3. Microservices yang tetap terikat (distributed monolith)](../00-fondasi/F10-peta-arsitektur-backend/README.md#3-microservices-yang-tetap-terikat-distributed-monolith)

<a id="distributed-tracing"></a>**Distributed tracing** — Teknik merekam perjalanan satu request melintasi banyak service sebagai satu trace yang terdiri dari beberapa span, sehingga terlihat di mana waktu habis atau error terjadi.

- Lihat juga: [OpenTelemetry](#opentelemetry), [Observability](#observability), [Correlation ID](#correlation-id)

<a id="dns"></a>**DNS** (Domain Name System) — Sistem yang menerjemahkan nama domain (misalnya `api.example.com`) menjadi alamat IP.

- Lihat juga: [HTTP](#http), [Load balancer](#load-balancer)

<a id="docker-compose"></a>**Docker Compose** — Tool untuk mendefinisikan dan menjalankan beberapa container sekaligus dari satu file YAML (`compose.yaml` atau `docker-compose.yml`). Dipakai di folder `infra/` materi ini untuk database, broker, dan tool observability.

- Lihat juga: [Container](#container), [Dockerfile](#dockerfile)

<a id="dockerfile"></a>**Dockerfile** — File berisi instruksi langkah demi langkah untuk membangun container image.

- Lihat juga: [Image](#image), [Multi-stage build](#multi-stage-build)

<a id="document-database"></a>**Document database** — Database yang menyimpan record sebagai document mirip JSON yang bisa bersarang dan di-query berdasarkan field-nya.

- Lihat juga: [NoSQL](#nosql), [MongoDB](#mongodb), [F07: Empat jenis utama](../00-fondasi/F07-nosql-dan-caching/README.md#empat-jenis-utama)

<a id="domain-event"></a>**Domain event** — Object yang menyatakan sesuatu yang penting telah terjadi di domain, ditulis dalam bentuk lampau, misalnya `OrderPlaced` atau `BookingCancelled`. Bagian lain sistem bisa bereaksi tanpa terikat langsung.

- Di tiga framework: ASP.NET Core: tidak ada event bus in-process bawaan, umumnya dispatcher buatan sendiri; Spring Boot: `ApplicationEventPublisher` dan `@EventListener`/`@TransactionalEventListener`; NestJS: `@nestjs/event-emitter` atau `EventBus` di `@nestjs/cqrs`.
- Lihat juga: [Event](#event), [DDD](#ddd), [Outbox pattern](#outbox-pattern)

<a id="domain-service"></a>**Domain service** — Dalam DDD, tempat logika domain yang tidak cocok menjadi milik satu entity atau value object, misalnya menghitung biaya transfer yang melibatkan dua rekening.

- Lihat juga: [DDD](#ddd), [Aggregate](#aggregate)

<a id="dotenv"></a>**Dotenv** (`.env`) — File teks berisi pasangan `KEY=VALUE` untuk menyuntikkan environment variable secara mudah saat pengembangan lokal; tidak boleh menyimpan rahasia production dan wajib masuk `.gitignore`.

- Lihat juga: [Environment variable](#environment-variable), [Twelve-factor app](#twelve-factor-app), [Secret management](#secret-management)

<a id="driver-adapter"></a>**Driver adapter** — Komponen jembatan di JavaScript/TypeScript (seperti `@prisma/adapter-pg` di [Prisma](#prisma) 7) yang menghubungkan client ORM dengan driver database Node.js (`pg`). Pool koneksi dan TLS diatur lewat driver tersebut, sedangkan schema PostgreSQL diteruskan lewat opsi `{ schema }` milik adapter karena driver `pg` tidak membaca parameter `?schema=` di connection string.

- Lihat juga: [Prisma](#prisma), [Connection pooling](#connection-pooling), [Database relasional](#relational-database)

<a id="dry"></a>**DRY** (Don't Repeat Yourself) — Prinsip agar setiap pengetahuan atau aturan bisnis punya satu sumber kebenaran di kode. Bukan berarti setiap kode yang mirip harus digabung; duplikasi kebetulan sering lebih murah daripada abstraksi yang salah.

- Lihat juga: [KISS](#kiss), [YAGNI](#yagni), [SOLID](#solid)

<a id="dto"></a>**DTO** (Data Transfer Object) — Object sederhana tanpa logika yang dipakai untuk membawa data melintasi batas, misalnya body request dan response API. DTO memisahkan bentuk data yang terlihat oleh client dari entity di database.

- Di tiga framework: ASP.NET Core: `record` atau class C#; Spring Boot: `record` Java; NestJS: class atau schema Zod.
- Lihat juga: [Entity](#entity), [Mapping](#mapping), [Serialization](#serialization)

<a id="dual-write"></a>**Dual write** — Menulis ke dua sistem (misalnya database dan broker) sebagai dua langkah terpisah, sehingga salah satunya bisa gagal sendirian.

- Lihat juga: [Outbox pattern](#outbox-pattern), [Message broker](#message-broker), [F10: 2. Menyimpan data lalu publish sebagai dua langkah terpisah](../00-fondasi/F10-peta-arsitektur-backend/README.md#2-menyimpan-data-lalu-publish-sebagai-dua-langkah-terpisah)

<a id="dunning"></a>**Dunning** — Proses terjadwal untuk menagih pembayaran langganan yang gagal: mencoba ulang tagihan, mengirim pengingat, memberi grace period, lalu menangguhkan (suspend) langganan bila tetap tidak dibayar. Dipakai di modul billing capstone SaaS Booking.

- Lihat juga: [Background job](#background-job), [Retry](#retry), [Scheduler](#scheduler)

<a id="dynamic-module"></a>**Dynamic module** — Module NestJS yang bisa dikonfigurasi saat di-import, biasanya lewat method statis `forRoot()` atau `forRootAsync()`, misalnya `ConfigModule.forRoot()`.

- Lihat juga: [Module](#module), [Provider](#provider)

---

## E

<a id="eager-loading"></a>**Eager loading** — Memuat data relasi sekaligus bersama data utama dalam satu atau beberapa query yang direncanakan, untuk menghindari N+1.

- Di tiga framework: ASP.NET Core: `Include()` di EF Core; Spring Boot: fetch join atau `@EntityGraph`; NestJS: opsi `include` di Prisma.
- Lihat juga: [Lazy loading](#lazy-loading), [N+1 query](#n-plus-1)

<a id="elastic-common-schema"></a>**ECS** (Elastic Common Schema) — Skema nama field log yang diterbitkan Elastic. Spring Boot dapat menulis log JSON dalam format ini lewat `logging.structured.format.console=ecs`.

- Lihat juga: [Structured logging](#structured-logging)

<a id="embedded-server"></a>**Embedded server** — Web server HTTP yang dikemas langsung di dalam aplikasi sehingga aplikasi berjalan sebagai satu proses mandiri tanpa harus men-deploy file WAR atau aplikasi ke server terpisah. ASP.NET Core memakai Kestrel, sedangkan Spring Boot memakai Apache Tomcat 11 secara default.

- Lihat juga: [Kestrel](#kestrel), [Reverse proxy](#reverse-proxy), [Bootstrap](#bootstrap)

<a id="embedding"></a>**Embedding** — Representasi teks (atau data lain) sebagai deretan angka (vektor) sehingga kemiripan makna bisa dihitung secara matematis. Dasar dari pencarian semantik dan RAG.

- Di tiga framework: ASP.NET Core: `IEmbeddingGenerator` di Microsoft.Extensions.AI; Spring Boot: `EmbeddingModel` di Spring AI; NestJS: function `embed()` di Vercel AI SDK.
- Lihat juga: [RAG](#rag), [Vector search](#vector-search), [LLM](#llm)

<a id="encapsulation"></a>**Encapsulation** — Prinsip OOP untuk menyembunyikan detail internal object dan hanya membuka operasi yang aman. Misalnya saldo hanya bisa berubah lewat `Deposit()` dan `Withdraw()`, bukan diubah langsung.

- Lihat juga: [OOP](#oop), [Access modifier](#access-modifier), [Invariant](#invariant)

<a id="encoding"></a>**Encoding** — Kesepakatan cara menyajikan data, misalnya karakter sebagai byte atau byte sebagai teks Base64. Siapa pun bisa membaliknya tanpa key, jadi encoding bukan pengamanan.

- Lihat juga: [Unicode](#unicode), [UTF-8](#utf-8), [Hashing](#hashing), [Encryption](#encryption), [F01: Encoding teks: ASCII, Unicode, dan UTF-8](../00-fondasi/F01-cara-kerja-komputer-dan-program/README.md#encoding-teks-ascii-unicode-dan-utf-8)

<a id="encryption"></a>**Encryption** — Mengubah data menjadi bentuk yang tidak terbaca tanpa key, dan bisa dikembalikan dengan key yang benar. Simetris memakai satu key; asimetris memakai pasangan public key dan private key. Berbeda dengan hashing yang satu arah.

- Lihat juga: [Hashing](#hashing), [TLS](#tls), [Secret management](#secret-management)

<a id="endpoint"></a>**Endpoint** — Kombinasi HTTP method dan URL yang bisa dipanggil client, misalnya `GET /api/accounts/{id}`.

- Lihat juga: [Route](#route), [Controller](#controller), [API](#api)

<a id="endpoint-filter"></a>**Endpoint filter** — Komponen yang membungkus handler sebuah endpoint Minimal API setelah model binding. Ia bisa memeriksa argumen, mengubah hasil, atau melakukan short-circuit tanpa menjalankan handler.

- Di tiga framework: ASP.NET Core: `IEndpointFilter` dengan `AddEndpointFilter`; Spring Boot: `HandlerInterceptor` atau AOP; NestJS: guard, interceptor, atau pipe pada route.
- Lihat juga: [Middleware](#middleware), [Action filter](#action-filter), [Minimal APIs](#minimal-apis), [Short-circuit (request pipeline)](#pipeline-short-circuit)

<a id="entity"></a>**Entity** — (1) Dalam DDD, object yang punya identitas tetap sepanjang hidupnya, walaupun atributnya berubah (misalnya `Customer` dengan ID). (2) Dalam ORM, class yang dipetakan ke tabel database.

- Di tiga framework: ASP.NET Core: class entity EF Core; Spring Boot: class `@Entity` (JPA); NestJS: model di `schema.prisma`.
- Lihat juga: [Value object](#value-object), [ORM](#orm), [Aggregate](#aggregate)

<a id="entity-graph"></a>**EntityGraph** — Mekanisme standar [JPA](#jpa) (`@EntityGraph` / `@NamedEntityGraph`) yang menentukan atribut relasi mana yang di-load eager untuk satu query repository tertentu secara deklaratif tanpa mengubah fetch type bawaan entity atau menduplikasi query JPQL.

- Lihat juga: [Fetch join](#fetch-join), [Eager loading](#eager-loading), [N+1 query](#n-plus-1)

<a id="entity-manager"></a>**EntityManager** — Interface utama [JPA](#jpa) (`jakarta.persistence.EntityManager`) yang mengelola siklus hidup entity (`persist`, `find`, `merge`, `remove`, `detach`, `clear`) di dalam satu [persistence context](#persistence-context).

- Lihat juga: [JPA](#jpa), [Persistence context](#persistence-context), [Hibernate](#hibernate)

<a id="environment"></a>**Environment** — Lingkungan tempat aplikasi berjalan, seperti Development, Staging, dan Production, masing-masing dengan konfigurasi sendiri.

- Di tiga framework: ASP.NET Core: `ASPNETCORE_ENVIRONMENT` dan `appsettings.{Environment}.json`; Spring Boot: profile; NestJS: `NODE_ENV` dan file `.env` per environment.
- Lihat juga: [Profile](#profile), [Konfigurasi](#configuration)

<a id="environment-variable"></a>**Environment variable** — Variabel yang disediakan sistem operasi atau platform untuk proses yang berjalan, misalnya `PATH` atau `DATABASE_URL`. Cara standar menyuntikkan konfigurasi ke container.

- Lihat juga: [Konfigurasi](#configuration), [12-factor app](#twelve-factor-app)

<a id="equals"></a>**equals** — Method di Java (dan `Equals` di C#) untuk membandingkan kesetaraan nilai dua object, bukan sekadar membandingkan alamat referensi memory (`==`). Jika dua object dianggap setara lewat `equals`, keduanya wajib menghasilkan nilai `hashCode` yang sama agar `HashMap` dan `HashSet` bekerja benar.

- Lihat juga: [hashCode](#hashcode), [HashMap](#hashmap), [Record](#record)

<a id="erd"></a>**ERD** (Entity-Relationship Diagram) — Gambar tabel (entity) beserta hubungan di antaranya.

- Lihat juga: [Database relasional](#relational-database), [Foreign key](#foreign-key), [F06: Model relasional dan ERD](../00-fondasi/F06-database-relasional-dan-sql/README.md#model-relasional-dan-erd)

<a id="esm"></a>**ESM dan CommonJS** — Dua sistem module di JavaScript. ESM (ECMAScript Modules) memakai `import`/`export` dan merupakan standar resmi; CommonJS memakai `require()`/`module.exports` dan merupakan sistem lama Node.js. NestJS 12 memakai ESM dengan kompatibilitas CommonJS.

- Lihat juga: [Package manager](#package-manager), [Module](#module)

<a id="etag"></a>**ETag** — Header response berisi "sidik jari" versi resource. Client mengirimnya kembali lewat `If-None-Match` (untuk caching, server menjawab `304 Not Modified`) atau `If-Match` (untuk mencegah update yang saling menimpa).

- Lihat juga: [Cache](#cache), [Optimistic locking](#optimistic-locking), [HTTP status code](#http-status-code)

<a id="event"></a>**Event** — Pemberitahuan bahwa sesuatu telah terjadi. Berbeda dengan command yang meminta sesuatu dilakukan, event hanya menyampaikan fakta, dan pengirimnya tidak peduli siapa yang mendengarkan.

- Lihat juga: [Domain event](#domain-event), [Pub/sub](#pub-sub), [Message broker](#message-broker)

<a id="event-loop"></a>**Event loop** — Mekanisme inti Node.js: satu thread utama terus mengambil callback dari antrean dan menjalankannya. Operasi I/O didelegasikan ke sistem operasi atau thread pool libuv, sehingga satu thread bisa melayani banyak request. Kode yang memblokir thread ini menghentikan seluruh aplikasi.

- Lihat juga: [async/await](#async-await), [Promise](#promise), [Worker threads](#worker-threads)

<a id="event-sourcing"></a>**Event sourcing** — Pola penyimpanan di mana state tidak disimpan langsung, melainkan sebagai urutan event yang tidak pernah diubah. State terkini dihitung ulang dari event tersebut. Cocok untuk ledger dan kebutuhan audit, tetapi menambah kompleksitas.

- Lihat juga: [CQRS](#cqrs), [Snapshot](#snapshot), [Projection](#projection)

<a id="eventual-consistency"></a>**Eventual consistency** — Model konsistensi di mana data di berbagai tempat mungkin berbeda sementara waktu, tetapi akan sama pada akhirnya. Umum di sistem terdistribusi dan arsitektur berbasis event.

- Lihat juga: [CAP theorem](#cap-theorem), [Saga](#saga)

<a id="eviction"></a>**Eviction** — Penghapusan paksa entri cache saat batas memory tercapai, mengikuti kebijakan seperti LRU (yang paling lama tidak dipakai dibuang dulu).

- Lihat juga: [Cache](#cache), [TTL](#ttl), [Redis](#redis), [F07: TTL: data yang kedaluwarsa sendiri](../00-fondasi/F07-nosql-dan-caching/README.md#ttl-data-yang-kedaluwarsa-sendiri)

<a id="exactly-once"></a>**Exactly-once semantics** — Jaminan bahwa sebuah message diproses tepat satu kali. Sulit dicapai secara end-to-end; Kafka menyediakannya dalam batas tertentu lewat idempotent producer dan transaksi. Dalam praktik, yang lebih umum adalah at-least-once ditambah idempotent consumer.

- Lihat juga: [Idempotent consumer](#idempotent-consumer), [Message broker](#message-broker)

<a id="exception"></a>**Exception** — Object yang mewakili kondisi error dan "dilempar" (throw) untuk menghentikan alur normal, lalu "ditangkap" (catch) di tempat yang bisa menanganinya. Di JavaScript/TypeScript disebut `Error`.

- Lihat juga: [Exception handling global](#exception-handling-global), [Result pattern](#result-pattern)

<a id="exception-filter"></a>**Exception filter** — Klausa kondisi `when (...)` pada blok `catch` di C# (misalnya `catch (StokGudangException ex) when (ex.KodeError == "STOK_HABIS")`). Jika syaratnya bernilai `false`, CLR langsung melompat mencari handler berikutnya tanpa membongkar stack frame (stack unwinding) dan menjaga stack trace tetap utuh.

- Lihat juga: [Exception](#exception), [Stack trace](#stack-trace)

<a id="nest-exception-filter"></a>**Exception filter (NestJS)** — Komponen NestJS yang menangkap exception dari pipeline request dan mengubahnya menjadi response. Ditandai `@Catch()` dan dicari dari tingkat route, controller, lalu global. Berbeda dengan exception filter `when` di C#.

- Di tiga framework: ASP.NET Core: `IExceptionHandler` atau exception filter MVC; Spring Boot: `@ExceptionHandler`; NestJS: class `ExceptionFilter`.
- Lihat juga: [Exception handling global](#exception-handling-global), [Request pipeline](#request-pipeline), [Problem Details](#problem-details), [Exception filter](#exception-filter)

<a id="exception-handling-global"></a>**Exception handling global** — Satu tempat terpusat yang menangkap exception dari semua endpoint dan mengubahnya menjadi response error yang konsisten.

- Di tiga framework: ASP.NET Core: `IExceptionHandler` dengan `UseExceptionHandler()`; Spring Boot: `@RestControllerAdvice` dengan `@ExceptionHandler`; NestJS: exception filter (`@Catch()`) yang didaftarkan global.
- Lihat juga: [Problem Details](#problem-details), [Exception](#exception)

<a id="exclusion-constraint"></a>**Exclusion constraint** — Constraint PostgreSQL (`EXCLUDE USING gist ...`) yang menolak dua baris bila kombinasi kolom tertentu "bertabrakan" menurut operator yang dipilih, misalnya rentang waktu yang tumpang tindih (`&&`) untuk staf yang sama. Cocok untuk mencegah double booking di level database. Tidak bisa dideklarasikan di `schema.prisma`, jadi ditulis lewat migration SQL kustom.

- Lihat juga: [Race condition](#race-condition), [Migration](#migration), [Index](#index)

<a id="execution-context"></a>**ExecutionContext** — Object di NestJS yang menjelaskan eksekusi saat ini: argumen transport (misalnya request HTTP), class controller, dan method handler. Diterima guard dan interceptor.

- Di tiga framework: ASP.NET Core: `HttpContext` dan metadata endpoint; Spring Boot: `HttpServletRequest` dan `HandlerMethod`; NestJS: `ExecutionContext`.
- Lihat juga: [Guard](#guard), [Interceptor](#interceptor), [Reflector](#reflector), [ArgumentsHost](#arguments-host)

<a id="executorservice"></a>**ExecutorService** — Kontrak pengelola eksekusi tugas concurrent di `java.util.concurrent` (seperti pool tetap atau `Executors.newVirtualThreadPerTaskExecutor()`) yang memisahkan pengiriman tugas dari pengelolaan lifecycle thread serta mengimplementasikan `AutoCloseable` sejak Java 19.

- Lihat juga: [Thread pool](#thread-pool), [Virtual threads](#virtual-threads), [CompletableFuture](#completablefuture)

<a id="exhaustiveness"></a>**Exhaustiveness** — Jaminan compiler bahwa cabang `switch` atau pola pencabangan telah menangani seluruh kemungkinan nilai yang sah (misalnya union type atau sealed hierarchy), sehingga kasus yang terlewat langsung memicu error kompilasi.

- Lihat juga: [Switch expression](#switch-expression), [Pattern matching](#pattern-matching)

<a id="exit-code"></a>**Exit code** — Angka yang dikembalikan program atau container saat selesai; 0 berarti berhasil, selain 0 berarti gagal.

- Lihat juga: [Shell](#shell), [CI/CD](#ci-cd), [F02: Exit code: berhasil atau gagal](../00-fondasi/F02-terminal-dan-lingkungan-kerja/README.md#exit-code-berhasil-atau-gagal)

<a id="expand-contract"></a>**Expand/contract migration** — Teknik migrasi skema database tanpa downtime dalam beberapa tahap: tambahkan struktur baru (expand), pindahkan aplikasi dan data secara bertahap, lalu hapus struktur lama (contract).

- Lihat juga: [Migration](#migration), [Zero-downtime deployment](#zero-downtime-deployment)

<a id="explain-analyze"></a>**EXPLAIN ANALYZE** — Perintah diagnostik PostgreSQL yang benar-benar mengeksekusi query dan menampilkan [query plan](#query-plan) beserta estimasi biaya, waktu eksekusi aktual tiap node, jumlah baris nyata, serta statistik buffer I/O (lewat opsi `(ANALYZE, BUFFERS)`). Di SQL Server, padanan terdekatnya adalah `SET STATISTICS IO, TIME ON` beserta Actual Execution Plan.

- Lihat juga: [Query plan](#query-plan), [Index scan](#index-scan), [Sequential scan](#sequential-scan)

<a id="explicit-resource-management"></a>**Explicit resource management** — Fitur ECMAScript/TypeScript modern (didukung native di Node.js 26) memakai deklarasi `using` dan `await using` bersama method `[Symbol.dispose]()` / `[Symbol.asyncDispose]()` agar resource dibersihkan secara deterministik tepat ketika variabel keluar dari scope.

- Di tiga bahasa: C#: `using` (`IDisposable`) / `await using` (`IAsyncDisposable`); Java: `try-with-resources` (`AutoCloseable`); TypeScript: `using` / `await using`.
- Lihat juga: [AutoCloseable](#autocloseable), [IDisposable](#idisposable)

<a id="express"></a>**Express** — Framework HTTP minimalis untuk Node.js yang menjadi platform adapter default NestJS (`@nestjs/platform-express`, kini memakai Express 5), dikenal luas karena ekosistem middleware yang sangat matang.

- Lihat juga: [Fastify](#fastify), [Middleware](#middleware), [Request pipeline](#request-pipeline)

<a id="extension-members"></a>**Extension members** — Sintaks baru C# 14 berbasis blok `extension(T receiver)` yang memungkinkan penambahan extension property, operator, maupun static extension member di samping method biasa pada tipe yang sudah ada tanpa memodifikasi kode sumbernya.

- Lihat juga: [Extension method](#extension-method), [Property](#property)

<a id="extension-method"></a>**Extension method** — Method statis di C# yang memiliki parameter pertama bermodifier `this` sehingga dapat dipanggil seolah merupakan method instan milik tipe target tanpa memodifikasi source code tipe aslinya, menjadi mekanisme dasar di balik operator query LINQ (`Where`, `Select`).

- Lihat juga: [LINQ](#linq), [Deferred execution](#deferred-execution)

<a id="externalized-configuration"></a>**Externalized configuration** — Prinsip memisahkan seluruh nilai konfigurasi dari kode sumber dan artefak build ke sumber luar (environment variable, file YAML per profil, atau secret store) agar satu build yang sama bisa berjalan di berbagai environment.

- Lihat juga: [Twelve-factor app](#twelve-factor-app), [Environment variable](#environment-variable), [Configuration](#configuration)

---

## F

<a id="facade"></a>**Facade** — Structural design pattern yang menyediakan satu pintu interface sederhana di depan beberapa subsistem atau service kompleks sehingga pemanggil luar tidak terikat ke puluhan detail internal di belakangnya.

- Lihat juga: [Design pattern](#design-pattern), [Adapter](#adapter), [Decorator](#decorator)

<a id="factory"></a>**Factory** — Design pattern yang memusatkan pembuatan object di satu tempat, sehingga kode pemakai tidak perlu tahu class konkret mana yang dibuat.

- Di tiga framework: ASP.NET Core: registrasi factory di DI (`services.AddScoped(sp => ...)`); Spring Boot: method `@Bean`; NestJS: custom provider `useFactory`.
- Lihat juga: [Design pattern](#design-pattern), [Dependency injection](#dependency-injection)

<a id="fail-closed"></a>**Fail closed** — Menolak akses saat pemeriksaan keamanan gagal atau error. Kebalikannya, fail open, adalah anti-pattern.

- Lihat juga: [Deny by default](#deny-by-default), [Exception](#exception), [F09: 4. Fail open saat terjadi error](../00-fondasi/F09-dasar-keamanan-aplikasi-web/README.md#4-fail-open-saat-terjadi-error)

<a id="fail-fast"></a>**Fail-fast** — Strategi menghentikan startup atau operasi segera ketika konfigurasi wajib hilang atau tidak valid (misalnya `ValidateOnStart()` di ASP.NET Core, `@Validated` di Spring Boot, dan Zod `validate` di NestJS) daripada membiarkan aplikasi menyala dalam keadaan pincang.

- Lihat juga: [Fail closed](#fail-closed), [Validation](#validation), [Options pattern](#options-pattern)

<a id="fake"></a>**Fake** — Test double berupa implementasi fungsional sederhana tetapi ringkas untuk pengujian (misalnya repository berbasis `Map` atau `Dictionary` di memori, atau `Clock` / `TimeProvider` tiruan) agar unit test berjalan deterministik dalam hitungan milidetik tanpa database sungguhan.

- Lihat juga: [Test double](#test-double), [Stub](#stub), [Mock](#mock), [Spy](#spy)

<a id="fastify"></a>**Fastify** — Framework HTTP berkinerja tinggi di Node.js (didukung NestJS lewat `@nestjs/platform-fastify`) yang mengandalkan radix tree routing cepat dan serialization JSON berbasis schema untuk throughput tinggi.

- Lihat juga: [Express](#express), [Request pipeline](#request-pipeline), [Bootstrap](#bootstrap)

<a id="feature-flag"></a>**Feature flag** — Sakelar konfigurasi untuk menyalakan atau mematikan fitur tanpa deploy ulang, misalnya hanya untuk tenant tertentu. Memungkinkan memisahkan deploy dari rilis fitur.

- Di tiga framework: ASP.NET Core: Microsoft.FeatureManagement; Spring Boot dan NestJS: tidak ada fitur bawaan, umumnya memakai SDK OpenFeature atau layanan feature flag.
- Lihat juga: [Canary release](#canary-release), [Konfigurasi](#configuration)

<a id="fetch-join"></a>**Fetch join** — Klausa JPQL/HQL (`JOIN FETCH`) di [JPA](#jpa)/[Hibernate](#hibernate) yang memerintahkan database mengambil entity utama sekaligus relasi lazy-nya dalam satu statement SQL `JOIN`, sehingga mencegah masalah [N+1 query](#n-plus-1). Hindari menggabungkannya dengan pagination koleksi karena Hibernate bisa melakukan pagination di memori.

- Lihat juga: [EntityGraph](#entity-graph), [Eager loading](#eager-loading), [N+1 query](#n-plus-1)

<a id="field"></a>**Field** — Variabel penyimpan state yang dideklarasikan langsung di dalam class atau struct. Pada praktik encapsulation modern di C#, field umumnya bersifat `private` lalu dibungkus oleh property atau diakses lewat contextual keyword `field` pada C# 14.

- Lihat juga: [Property](#property), [Encapsulation](#encapsulation), [Private field (#private)](#private-field)

<a id="file-based-app"></a>**File-based app** — Fitur bawaan .NET 10 yang memungkinkan satu berkas `.cs` dijalankan langsung via `dotnet run app.cs` memakai directive `#:property` atau `#:package` tanpa file `.csproj`, serta bisa dikonversi memakai `dotnet project convert`.

- Lihat juga: [Top-level statements](#top-level-statements), [CLR](#clr)

<a id="filtered-index"></a>**Filtered index** — [Index](#index) dengan klausa `WHERE` yang hanya mencakup sebagian baris (misalnya `WHERE [Npwp] IS NOT NULL`); PostgreSQL menyebutnya partial index. Di SQL Server, unique index biasa hanya mengizinkan satu `NULL`, sehingga filtered unique index dipakai agar banyak baris boleh `NULL` sementara nilai lainnya tetap unik.

- Di tiga framework: ASP.NET Core: `.HasFilter(...)` di Fluent API EF Core; Spring Boot: DDL SQL di migration Flyway; NestJS: migration SQL kustom (`CREATE UNIQUE INDEX ... WHERE ...`) di Prisma atau opsi `where` pada `@Index` TypeORM.
- Lihat juga: [Index](#index), [Constraint](#constraint), [Fluent API](#fluent-api)

<a id="floating-point"></a>**Floating-point** — Representasi bilangan pecahan biner menurut standar IEEE 754 (`float`, `double` di C#/Java dan `number` di JavaScript). Karena penyebut pecahan seperti `0.1` dan `0.2` berulang tak hingga dalam basis 2, penjumlahan `0.1 + 0.2` tidak menghasilkan tepat `0.3`, sehingga tipe ini dilarang keras untuk menyimpan uang.

- Lihat juga: [BigDecimal](#bigdecimal), [Minor unit](#minor-unit)

<a id="fluent-api"></a>**Fluent API** — Cara mengonfigurasi mapping entity EF Core lewat method berantai (seperti `.HasPrecision(18, 4)`, `.HasFilter(...)`, `.IsRowVersion()`) di `OnModelCreating` atau class `IEntityTypeConfiguration<T>`, terpisah dari class entity. Konfigurasinya menang bila bertabrakan dengan convention atau [data annotation](#data-annotation).

- Lihat juga: [Data annotation](#data-annotation), [DbContext](#dbcontext), [Entity](#entity)

<a id="fluentvalidation"></a>**FluentValidation** — Library validasi .NET yang memisahkan aturan validasi dari model DTO melalui kelas `AbstractValidator<T>` dengan API fluent yang ekspresif, sangat cocok untuk aturan lintas-field kompleks atau pengujian unit terpisah di luar atribut `DataAnnotations`.

- Lihat juga: [DataAnnotations](#data-annotations), [Validation](#validation), [DTO](#dto)

<a id="flyway"></a>**Flyway** — Tool [schema migration](#migration) yang menjalankan script SQL terversi (`V1__...`, `V2__...`) satu kali secara berurutan, menjalankan ulang script repeatable (`R__...`) saat checksum-nya berubah, dan mencatat riwayat serta checksum di tabel `flyway_schema_history`. Membuat script repeatable aman diulang tetap tanggung jawab penulisnya.

- Lihat juga: [Migration](#migration), [DDL dan DML](#ddl-dml), [Seeding](#seeding)

<a id="foreign-key"></a>**Foreign key** — Kolom yang merujuk ke primary key tabel lain untuk menyatakan relasi, dan dijaga database agar tidak menunjuk ke data yang tidak ada.

- Lihat juga: [Primary key](#primary-key), [Normalisasi](#normalisasi)

<a id="forwardref"></a>**forwardRef** — Fungsi helper NestJS (`forwardRef(() => TargetClass)`) yang menunda evaluasi referensi class atau module guna memutus siklus `circular dependency` saat kompilasi runtime JavaScript, dipakai hanya bila refaktor arsitektur memisahkan modul belum memungkinkan.

- Lihat juga: [Circular dependency](#circular-dependency), [Module](#module), [Dependency injection](#dependency-injection)

<a id="framework"></a>**Framework** — Kerangka siap pakai yang menentukan struktur aplikasi dan memanggil kode Anda pada titik-titik tertentu (inversion of control). Bedanya dengan library: Anda memanggil library, sedangkan framework memanggil kode Anda.

- Lihat juga: [Library](#library), [IoC](#ioc)

<a id="frozen-collection"></a>**Frozen collection** — Struktur data immutable di .NET 8+ (`FrozenDictionary<TKey, TValue>` dan `FrozenSet<T>`) yang memakan sedikit waktu di awal untuk menyusun layout memori optimal demi mempercepat operasi baca dan lookup berulang. Cocok untuk konfigurasi atau katalog yang dibangun sekali saat startup.

- Lihat juga: [Immutable collection](#immutable-collection), [Dictionary](#dictionary), [Collection](#collection)

<a id="functional-interface"></a>**Functional interface** — Interface Java yang hanya punya satu method abstrak, sehingga bisa diisi dengan lambda, misalnya `Function<T,R>`, `Predicate<T>`, dan `Supplier<T>`. Padanannya di C# adalah delegate (`Func`, `Action`).

- Lihat juga: [Lambda](#lambda), [Higher-order function](#higher-order-function)

---

## G

<a id="garbage-collection"></a>**Garbage collection** (GC) — Mekanisme runtime yang otomatis membebaskan memory dari object yang tidak lagi dipakai. CLR, JVM, dan V8 semuanya memakai GC; pekerjaan GC bisa memengaruhi latency, sehingga perlu dipahami saat tuning performa.

- Lihat juga: [Heap](#heap), [Memory leak](#memory-leak), [Runtime](#runtime)

<a id="generic"></a>**Generic** — Fitur bahasa untuk menulis class atau method yang bekerja dengan berbagai tipe sambil tetap aman tipe, misalnya `List<T>` atau `Repository<T>`.

- Lihat juga: [Collection](#collection), [Type erasure](#type-erasure)

<a id="generic-host"></a>**Generic Host** — Infrastruktur host terpadu di .NET (`IHost` / `HostApplicationBuilder`, dibungkus oleh `WebApplication.CreateBuilder`) yang menyatukan container DI, penyedia konfigurasi, logging terstruktur, graceful shutdown, dan lifecycle background service baik untuk aplikasi web maupun worker non-HTTP.

- Lihat juga: [Bootstrap](#bootstrap), [Graceful shutdown](#graceful-shutdown), [Dependency injection](#dependency-injection)

<a id="getter-setter"></a>**Getter dan setter** — Method atau accessor khusus (`get`/`set` di C# dan TypeScript, `getX()`/`setX()` di Java) untuk membaca serta memvalidasi perubahan state milik object tanpa mengekspos field mentah keluar dari batas class.

- Lihat juga: [Encapsulation](#encapsulation), [Property](#property), [Field](#field)

<a id="git-flow"></a>**GitFlow** — Model branching dengan branch jangka panjang `main` dan `develop` serta branch feature, release, dan hotfix.

- Lihat juga: [Branch](#branch), [Trunk-based development](#trunk-based-development), [GitHub flow](#github-flow), [F03: Strategi branching: trunk-based development dan GitFlow](../00-fondasi/F03-git-dan-github/README.md#strategi-branching-trunk-based-development-dan-gitflow)

<a id="github-flow"></a>**GitHub flow** — Alur kerja ringan: branch, commit, pull request, review, merge, lalu hapus branch.

- Lihat juga: [Pull request](#pull-request), [Branch](#branch), [GitFlow](#git-flow), [F03: GitHub, pull request, dan code review](../00-fondasi/F03-git-dan-github/README.md#github-pull-request-dan-code-review)

<a id="gitignore"></a>**.gitignore** — File berisi pola file untracked yang diabaikan Git.

- Lihat juga: [Repository](#repository), [Secret management](#secret-management), [F03: .gitignore: yang tidak boleh masuk repository](../00-fondasi/F03-git-dan-github/README.md#gitignore-yang-tidak-boleh-masuk-repository)

<a id="gitops"></a>**GitOps** — Praktik operasi di mana kondisi infrastruktur dan deployment yang diinginkan disimpan di repository Git, lalu sebuah agen (misalnya Argo CD) terus menyamakan cluster dengan isi repository.

- Lihat juga: [Kubernetes](#kubernetes), [Helm](#helm), [CI/CD](#ci-cd)

<a id="graceful-shutdown"></a>**Graceful shutdown** — Mematikan aplikasi dengan rapi: berhenti menerima request baru, menyelesaikan request dan job yang sedang berjalan, lalu menutup koneksi. Penting saat deployment dan scaling di Kubernetes.

- Di tiga framework: ASP.NET Core: generic host dan `IHostApplicationLifetime`; Spring Boot: property `server.shutdown` dan lifecycle `SmartLifecycle`; NestJS: `app.enableShutdownHooks()` dan hook `onApplicationShutdown`.
- Lihat juga: [Probe](#probe), [Kubernetes](#kubernetes)

<a id="gradle"></a>**Gradle** — Build tool JVM berbasis task graph dan cache inkremental yang konfigurasi build-nya ditulis secara ringkas memakai Groovy atau Kotlin DSL (`build.gradle.kts`). Banyak dipakai di ekosistem Android maupun sebagai alternatif Maven pada project Spring Boot.

- Lihat juga: [Maven](#maven), [Build tool](#build-tool), [JAR](#jar)

<a id="graphql"></a>**GraphQL** — Bahasa query untuk API di mana client menentukan sendiri field yang dibutuhkan dalam satu request, berdasarkan schema yang bertipe.

- Di tiga framework: ASP.NET Core: Hot Chocolate; Spring Boot: Spring for GraphQL (`@QueryMapping`); NestJS: `@nestjs/graphql` (`@Resolver()`).
- Lihat juga: [Resolver](#resolver), [DataLoader](#dataloader), [REST](#rest)

<a id="grpc"></a>**gRPC** — Framework RPC (remote procedure call) berbasis HTTP/2 yang memakai Protocol Buffers untuk mendefinisikan kontrak dan men-serialize data secara biner. Cepat dan bertipe kuat, sering dipakai untuk komunikasi antar-service.

- Di tiga framework: ASP.NET Core: Grpc.AspNetCore; Spring Boot: Spring gRPC; NestJS: microservices transport `Transport.GRPC`.
- Lihat juga: [Protocol Buffers](#protocol-buffers), [Microservices](#microservices)

<a id="guard"></a>**Guard** — Komponen NestJS yang memutuskan apakah sebuah request boleh diteruskan ke handler, biasanya untuk autentikasi dan otorisasi. Mengimplementasikan interface `CanActivate`.

- Di tiga framework: ASP.NET Core: authorization policy dan filter; Spring Boot: aturan Spring Security dan `@PreAuthorize`; NestJS: guard.
- Lihat juga: [Authorization](#authorization), [Request pipeline](#request-pipeline)

<a id="guard-clause"></a>**Guard clause** — Pengecekan di awal function yang langsung keluar (return atau throw) bila kondisi tidak terpenuhi, sehingga sisa kode tidak perlu bersarang di dalam `if`.

- Lihat juga: [Validation](#validation)

---

## H

<a id="handler-interceptor"></a>**HandlerInterceptor** — Interface Spring MVC dengan callback `preHandle`, `postHandle`, dan `afterCompletion` di sekitar eksekusi handler. Berbeda dengan Servlet filter, ia tahu handler mana yang terpilih.

- Di tiga framework: ASP.NET Core: action filter atau endpoint filter; Spring Boot: `HandlerInterceptor`; NestJS: interceptor.
- Lihat juga: [Interceptor](#interceptor), [Servlet filter](#servlet-filter), [Request pipeline](#request-pipeline)

<a id="hashcode"></a>**hashCode** — Nilai integer hasil perhitungan dari isi object yang dipakai struktur data berbasis hash (`HashMap`, `HashSet`, `Dictionary`) untuk menentukan bucket penyimpanan dengan cepat. Di Java dan C#, meng-override `equals` tanpa meng-override `hashCode` (`GetHashCode`) merusak lookup key.

- Lihat juga: [equals](#equals), [Hashing](#hashing), [HashMap](#hashmap)

<a id="hashing"></a>**Hashing** — Mengubah data menjadi nilai dengan panjang tetap secara satu arah; tidak bisa dikembalikan ke aslinya. Password disimpan dalam bentuk hash dengan algoritma khusus yang sengaja lambat dan memakai salt, seperti Argon2, bcrypt, atau PBKDF2.

- Di tiga framework: ASP.NET Core: `PasswordHasher<TUser>` di ASP.NET Core Identity; Spring Boot: `PasswordEncoder` (mis. `BCryptPasswordEncoder`, `Argon2PasswordEncoder`); NestJS: package argon2 atau bcrypt.
- Lihat juga: [Encryption](#encryption), [Authentication](#authentication)

<a id="hashmap"></a>**HashMap** — Implementasi `Map` berbasis hash table dengan akses key rata-rata `O(1)` tanpa jaminan urutan elemen saat diiterasi. Di Java, pre-sizing sebaiknya memakai `HashMap.newHashMap(expectedSize)` dan key custom wajib mengimplementasikan kontrak `equals` serta `hashCode`.

- Lihat juga: [Map](#map), [LinkedHashMap](#linkedhashmap), [TreeMap](#treemap), [hashCode](#hashcode)

<a id="hashset"></a>**HashSet** — Implementasi `Set` berbasis hash table yang menjaga keunikan elemen dengan operasi pengecekan keanggotaan (`Contains` / `contains`) rata-rata `O(1)` tanpa menjamin urutan.

- Di tiga bahasa: C#: `HashSet<T>`; Java: `HashSet<E>`; TypeScript: `Set<T>`.
- Lihat juga: [Set](#set), [TreeSet](#treeset), [Big-O notation](#big-o)

<a id="hateoas"></a>**HATEOAS** (hypermedia) — Batasan REST: server memberi tahu aksi berikutnya yang mungkin dilakukan lewat tautan di response.

- Lihat juga: [REST](#rest), [Resource](#resource), [F05: Resource, representasi, dan REST](../00-fondasi/F05-desain-rest-api/README.md#resource-representasi-dan-rest)

<a id="head"></a>**HEAD** — Penunjuk Git ke posisi kerja saat ini, biasanya ke branch yang sedang aktif.

- Lihat juga: [Branch](#branch), [Commit](#commit), [Reflog](#reflog), [F03: Branch dan HEAD](../00-fondasi/F03-git-dan-github/README.md#branch-dan-head)

<a id="header"></a>**Header** — Pasangan nama-nilai di request atau response HTTP yang membawa metadata, seperti `Content-Type`, `Authorization`, atau header kustom seperti `X-Request-Id`.

- Lihat juga: [HTTP](#http), [Payload](#payload)

<a id="head-of-line-blocking"></a>**Head-of-line blocking** — Kondisi saat satu item yang tertahan membuat semua yang antre di belakangnya ikut menunggu.

- Lihat juga: [Multiplexing](#multiplexing), [QUIC](#quic), [F04: HTTP/1.1, HTTP/2, dan HTTP/3](../00-fondasi/F04-cara-kerja-internet-dan-web/README.md#http11-http2-dan-http3)

<a id="health-check"></a>**Health check** — Endpoint yang melaporkan apakah aplikasi dan dependency-nya (database, cache, broker) sehat. Dipakai load balancer dan Kubernetes untuk memutuskan apakah instance layak menerima traffic.

- Di tiga framework: ASP.NET Core: `AddHealthChecks()` dan `MapHealthChecks()`; Spring Boot: Actuator `/actuator/health` dengan health group liveness/readiness; NestJS: `@nestjs/terminus`.
- Lihat juga: [Probe](#probe), [Observability](#observability)

<a id="heap"></a>**Heap** — Area memory tempat object dialokasikan dan dikelola oleh garbage collector. Lawannya stack, yang menyimpan data pemanggilan method.

- Lihat juga: [Stack](#stack), [Garbage collection](#garbage-collection), [Heap dump](#heap-dump)

<a id="heap-dump"></a>**Heap dump** — Snapshot seluruh isi heap pada satu saat, dipakai untuk menyelidiki memory leak atau pemakaian memory yang tinggi.

- Di tiga framework: ASP.NET Core: `dotnet-dump`/`dotnet-gcdump`; Spring Boot (JVM): `jcmd` lalu dianalisis dengan Eclipse MAT; NestJS (Node.js): heap snapshot lewat Chrome DevTools atau modul `v8`.
- Lihat juga: [Memory leak](#memory-leak), [Heap](#heap)

<a id="heksadesimal"></a>**Heksadesimal** — Sistem bilangan basis 16; satu digit mewakili 4 bit, sehingga satu byte ditulis dua digit.

- Lihat juga: [Bit dan byte](#bit-byte), [F01: Biner dan heksadesimal](../00-fondasi/F01-cara-kerja-komputer-dan-program/README.md#biner-dan-heksadesimal)

<a id="helm"></a>**Helm** — Package manager untuk Kubernetes. Paket Helm (chart) berisi template manifest yang bisa dikonfigurasi per environment lewat file values.

- Lihat juga: [Kubernetes](#kubernetes), [GitOps](#gitops)

<a id="hexagonal-architecture"></a>**Hexagonal architecture** (ports and adapters) — Gaya arsitektur di mana inti aplikasi berkomunikasi dengan dunia luar hanya lewat port (interface), dan teknologi konkret (database, HTTP, broker) dipasang sebagai adapter.

- Lihat juga: [Clean Architecture](#clean-architecture), [Interface](#interface)

<a id="hibernate"></a>**Hibernate** — Implementasi [JPA](#jpa) ([ORM](#orm)) default di Spring Boot yang menerjemahkan class `@Entity` dan query JPQL/Criteria menjadi SQL dialek database tertentu, sekaligus menyediakan fitur tambahan seperti `@UuidGenerator`, [dirty checking](#dirty-checking), dan first-level cache.

- Lihat juga: [JPA](#jpa), [Spring Data JPA](#spring-data-jpa), [Persistence context](#persistence-context)

<a id="higher-order-function"></a>**Higher-order function** — Function yang menerima function lain sebagai argumen atau mengembalikan function, misalnya `map`, `filter`, dan `reduce`.

- Lihat juga: [Lambda](#lambda), [Closure](#closure)

<a id="hikaricp"></a>**HikariCP** — Library [connection pooling](#connection-pooling) untuk [JDBC](#jdbc) yang menjadi pool default Spring Boot (ikut lewat `spring-boot-starter-jdbc` dan `spring-boot-starter-data-jpa`).

- Lihat juga: [Connection pooling](#connection-pooling), [JDBC](#jdbc), [Database relasional](#relational-database)

<a id="hit-ratio"></a>**Hit ratio** — Persentase pembacaan yang dilayani oleh cache.

- Lihat juga: [Cache hit dan cache miss](#cache-hit-miss), [Cache](#cache), [F07: Konvensi & best practice production](../00-fondasi/F07-nosql-dan-caching/README.md#konvensi--best-practice-production)

<a id="hmac"></a>**HMAC** — Kode autentikasi pesan yang dihitung dari pesan dan secret bersama memakai fungsi hash, untuk membuktikan keutuhan dan asal pesan.

- Lihat juga: [Signature](#signature), [Hashing](#hashing), [Webhook](#webhook), [F09: HMAC: keutuhan dengan secret bersama](../00-fondasi/F09-dasar-keamanan-aplikasi-web/README.md#hmac-keutuhan-dengan-secret-bersama)

<a id="hoisting"></a>**Hoisting** — Perilaku JavaScript/TypeScript memindahkan deklarasi function declaration dan variabel ke puncak scope sebelum eksekusi dimulai. `let` dan `const` tetap terkena Temporal Dead Zone sehingga gagal diakses sebelum baris definisinya.

- Lihat juga: [Scope](#scope), [Closure](#closure)

<a id="hot-reload"></a>**Hot reload** — Fitur development yang menerapkan perubahan kode tanpa menjalankan ulang aplikasi secara manual.

- Di tiga framework: ASP.NET Core: `dotnet watch`; Spring Boot: Spring Boot DevTools; NestJS: `nest start --watch`.
- Lihat juga: [Build](#build)

<a id="hotspot"></a>**HotSpot** — Implementasi JVM standar yang menjalankan bytecode lewat interpreter sambil memantau bagian kode yang sering dipanggil, lalu mengompilasinya melalui JIT compiler (C1 dan C2) menjadi instruksi mesin asli.

- Lihat juga: [JVM](#jvm), [JIT](#jit), [Bytecode](#bytecode)

<a id="hpa"></a>**HPA** (Horizontal Pod Autoscaler) — Object Kubernetes yang menambah atau mengurangi jumlah pod secara otomatis berdasarkan metric seperti pemakaian CPU.

- Lihat juga: [Kubernetes](#kubernetes), [Pod](#pod), [Scalability](#scalability)

<a id="hsts"></a>**HSTS** (HTTP Strict Transport Security) — Header response yang memerintahkan browser untuk hanya memakai HTTPS ke domain tersebut selama periode tertentu.

- Di tiga framework: ASP.NET Core: `UseHsts()`; Spring Boot: header bawaan Spring Security; NestJS: helmet.
- Lihat juga: [Security header](#security-header), [HTTPS](#https)

<a id="http"></a>**HTTP** (Hypertext Transfer Protocol) — Protokol request-response yang menjadi dasar web dan REST API. Versi yang dipakai saat ini adalah HTTP/1.1, HTTP/2 (multiplexing), dan HTTP/3 (di atas QUIC/UDP).

- Lihat juga: [HTTP method](#http-method), [HTTP status code](#http-status-code), [HTTPS](#https)

<a id="http-client"></a>**HTTP client** — Komponen untuk memanggil API lain dari dalam aplikasi Anda.

- Di tiga framework: ASP.NET Core: `HttpClient` lewat `IHttpClientFactory` (typed client); Spring Boot: `RestClient` dan HTTP Interface (`@HttpExchange`); NestJS: `fetch` bawaan Node.js atau `HttpService` dari `@nestjs/axios`.
- Lihat juga: [Resilience](#resilience), [Timeout](#timeout), [Webhook](#webhook)

<a id="http-method"></a>**HTTP method** — Kata kerja di request HTTP: `GET` (membaca), `POST` (membuat atau memproses), `PUT` (mengganti), `PATCH` (mengubah sebagian), `DELETE` (menghapus). `GET`, `PUT`, dan `DELETE` bersifat idempotent; `POST` tidak.

- Lihat juga: [Idempotency](#idempotency), [REST](#rest)

<a id="http-status-code"></a>**HTTP status code** — Kode tiga digit di response yang menyatakan hasil request: 2xx sukses, 3xx redirect, 4xx kesalahan client (misalnya `400`, `401`, `403`, `404`, `409`), 5xx kesalahan server.

- Lihat juga: [Problem Details](#problem-details), [HTTP](#http)

<a id="https"></a>**HTTPS** — HTTP yang dienkripsi dengan TLS, sehingga data tidak bisa dibaca atau diubah di perjalanan dan identitas server terverifikasi lewat sertifikat.

- Lihat juga: [TLS](#tls), [HSTS](#hsts)

---

## I

<a id="iana-timezone"></a>**IANA timezone** — Database standar internasional pengidentifikasi zona waktu berbasis lokasi historis seperti `Asia/Jakarta` (WIB), `Asia/Makassar` (WITA), dan `Asia/Jayapura` (WIT). Lebih aman dipakai lintas sistem operasi dibanding singkatan singkat seperti `"IST"` atau `"WIB"` yang bisa ambigu secara global.

- Lihat juga: [Timezone](#timezone), [UTC](#utc), [ZonedDateTime](#zoneddatetime)

<a id="iasyncdisposable"></a>**IAsyncDisposable** — Interface .NET (`System.IAsyncDisposable`) dengan method `ValueTask DisposeAsync()` yang dipanggil oleh `await using` untuk membersihkan koneksi database, stream jaringan, atau lock terdistribusi yang proses penutupannya membutuhkan operasi I/O asynchronous tanpa memblokir thread.

- Lihat juga: [IDisposable](#idisposable), [Explicit resource management](#explicit-resource-management), [asynchronous](#asynchronous)

<a id="iasyncenumerable"></a>**IAsyncEnumerable** — Interface .NET (`IAsyncEnumerable<T>`) untuk aliran data asynchronous yang diproduksi bertahap dengan `yield return` async lalu dikonsumsi tanpa memblokir thread memakai `await foreach`, sangat cocok dipadukan bersama `Channel<T>` atau streaming hasil query database.

- Lihat juga: [IAsyncDisposable](#iasyncdisposable), [Asynchronous](#asynchronous), [Task](#task)

<a id="icollection"></a>**ICollection** — Interface generic di .NET (`ICollection<T>`) yang memperluas `IEnumerable<T>` dengan properti `Count` serta operasi mutasi (`Add`, `Remove`, `Clear`, `Contains`). Varian baca-saja tanpa mutasi adalah `IReadOnlyCollection<T>`.

- Lihat juga: [IEnumerable](#ienumerable), [IList](#ilist), [Collection](#collection)

<a id="idempotency"></a>**Idempotency** — Sifat operasi yang memberi hasil sama walaupun dijalankan berkali-kali. Penting karena jaringan bisa gagal dan client akan mengulang request; transfer uang yang terkirim dua kali adalah bug serius.

- Lihat juga: [Idempotency key](#idempotency-key), [HTTP method](#http-method), [Idempotent consumer](#idempotent-consumer)

<a id="idempotency-key"></a>**Idempotency key** — ID unik yang dikirim client bersama request (sering lewat header `Idempotency-Key`) agar server bisa mengenali request ulang dan mengembalikan hasil pertama alih-alih memproses lagi.

- Lihat juga: [Idempotency](#idempotency)

<a id="idempotent-consumer"></a>**Idempotent consumer** — Consumer message yang aman menerima message yang sama lebih dari sekali, biasanya dengan mencatat ID message yang sudah diproses.

- Lihat juga: [Exactly-once semantics](#exactly-once), [Outbox pattern](#outbox-pattern)

<a id="idisposable"></a>**IDisposable** — Interface .NET (`System.IDisposable`) dengan method `Dispose()` yang otomatis dijalankan pada akhir scope deklarasi `using` (baik selesai normal maupun saat terjadi exception) untuk melepaskan file handle, koneksi socket, atau lock sinkron secara deterministik.

- Lihat juga: [IAsyncDisposable](#iasyncdisposable), [AutoCloseable](#autocloseable), [Explicit resource management](#explicit-resource-management)

<a id="idor"></a>**IDOR** (Insecure Direct Object Reference) — Celah ketika pengguna bisa mengakses object milik orang lain dengan mengganti ID, karena authorization per object tidak diperiksa.

- Lihat juga: [Authorization](#authorization), [Data scoping](#data-scoping), [F09: 3. Menganggap "sudah login" sama dengan "berhak"](../00-fondasi/F09-dasar-keamanan-aplikasi-web/README.md#3-menganggap-sudah-login-sama-dengan-berhak)

<a id="ienumerable"></a>**IEnumerable** — Interface paling dasar di .NET (`IEnumerable<T>`) untuk struktur data yang bisa diiterasi satu per satu menggunakan `foreach`. Tidak menjamin jumlah elemen sudah ada di memori karena sumbernya bisa berupa generator malas (deferred execution), sehingga iterasi berulang dapat memicu eksekusi ulang atau query ganda.

- Lihat juga: [Deferred execution](#deferred-execution), [ICollection](#icollection), [IList](#ilist), [LINQ](#linq)

<a id="iexceptionhandler"></a>**IExceptionHandler** — Interface standar di ASP.NET Core (`Microsoft.AspNetCore.Diagnostics.IExceptionHandler`) yang dipanggil secara berantai oleh middleware `UseExceptionHandler()` untuk menangkap exception secara terstruktur dan menulis respons HTTP seperti `ProblemDetails` RFC 9457.

- Lihat juga: [ControllerAdvice](#controller-advice), [Exception filter (NestJS)](#nest-exception-filter), [Problem Details](#problem-details)

<a id="il"></a>**IL** (Intermediate Language) — Kode perantara portabel hasil kompilasi C# oleh compiler Roslyn yang disimpan di dalam assembly `.dll` lalu dieksekusi oleh CLR melalui RyuJIT.

- Lihat juga: [CLR](#clr), [RyuJIT](#ryujit), [Bytecode](#bytecode), [F01: Source code ke machine code](../00-fondasi/F01-cara-kerja-komputer-dan-program/README.md#source-code--machine-code-compiler-vs-interpreter-vs-jit)

<a id="ilist"></a>**IList** — Interface generic di .NET (`IList<T>`) yang memperluas `ICollection<T>` dengan akses berbasis indeks (`this[int index]`, `IndexOf`, `Insert`, `RemoveAt`). Untuk parameter atau return type baca-saja yang butuh indeks dan `Count`, pilih `IReadOnlyList<T>`.

- Lihat juga: [IEnumerable](#ienumerable), [ICollection](#icollection), [List](#list)

<a id="image"></a>**Image** (container image) — Paket read-only berisi aplikasi, runtime, dan file sistem yang dibutuhkan untuk menjalankan container. Image tersusun dari layer dan disimpan di registry.

- Di tiga framework: ASP.NET Core: Dockerfile atau `dotnet publish` dengan dukungan container bawaan SDK; Spring Boot: Dockerfile, Buildpacks (`spring-boot:build-image`), atau Jib; NestJS: Dockerfile.
- Lihat juga: [Container](#container), [Registry](#registry), [Dockerfile](#dockerfile)

<a id="immutability"></a>**Immutability** — Sifat data yang tidak bisa diubah setelah dibuat; perubahan menghasilkan object baru. Mengurangi bug akibat state bersama dan aman untuk concurrency.

- Di tiga bahasa: C#: `record`, `init`, `readonly`; Java: `record`, `final`, `List.of()`; TypeScript: `readonly`, `as const`, `Object.freeze()`.
- Lihat juga: [Record](#record), [Value object](#value-object)

<a id="immutable-collection"></a>**Immutable collection** — Collection yang isinya tidak dapat diubah setelah dibuat; operasi seperti menambah atau menghapus elemen mengembalikan snapshot baru sambil tetap mempertahankan versi lama, atau langsung menolak mutasi dengan exception (`UnsupportedOperationException`).

- Di tiga bahasa: C#: `ImmutableArray<T>`, `ImmutableList<T>`, `ImmutableDictionary<TKey, TValue>`; Java: `List.of()`, `Set.of()`, `Map.of()`, `List.copyOf()`; TypeScript: tipe compile-time `readonly T[]`, `ReadonlyMap`, `ReadonlySet` serta runtime `Object.freeze()`.
- Lihat juga: [Immutability](#immutability), [Frozen collection](#frozen-collection), [readonly](#readonly)

<a id="index"></a>**Index** — Struktur data tambahan di database yang mempercepat pencarian pada kolom tertentu, dengan biaya ruang penyimpanan dan penulisan yang sedikit lebih lambat.

- Lihat juga: [Query plan](#query-plan), [Primary key](#primary-key), [Clustered index](#clustered-index), [Filtered index](#filtered-index)

<a id="index-scan"></a>**Index scan** — Operasi pembacaan [index](#index) pada [query plan](#query-plan) untuk menemukan baris yang cocok tanpa memindai seluruh tabel (berbeda dari full [sequential scan](#sequential-scan)). Jika seluruh kolom yang diperlukan sudah ada di index, database bisa naik tingkat menjadi index-only scan tanpa menyentuh tabel utama.

- Lihat juga: [Index](#index), [Sequential scan](#sequential-scan), [Covering index](#covering-index)

<a id="ingress"></a>**Ingress** — Object Kubernetes yang mengatur akses HTTP dari luar cluster ke service di dalamnya. Gateway API adalah penerusnya yang lebih ekspresif.

- Lihat juga: [Kubernetes](#kubernetes), [Load balancer](#load-balancer), [Reverse proxy](#reverse-proxy)

<a id="inheritance"></a>**Inheritance** — Mekanisme OOP di mana class turunan mewarisi field dan method dari class induk, lalu bisa menambah atau mengubah perilakunya.

- Lihat juga: [Polymorphism](#polymorphism), [Abstract class](#abstract-class), [Composition over inheritance](#composition-over-inheritance)

<a id="injection-token"></a>**Injection token** — Penanda di NestJS untuk mendaftarkan dan meng-inject provider yang bukan class, misalnya string atau `Symbol`, dengan `@Inject(TOKEN)`. Berguna untuk meng-inject interface, karena interface TypeScript tidak ada di runtime.

- Di tiga framework: ASP.NET Core: keyed services (`[FromKeyedServices]`); Spring Boot: `@Qualifier`; NestJS: injection token.
- Lihat juga: [Provider](#provider), [Dependency injection](#dependency-injection)

<a id="instant"></a>**Instant** — Titik waktu tunggal yang eksak pada garis waktu UTC (`java.time.Instant` di Java atau `Temporal.Instant` di JavaScript modern), bebas dari zona waktu geografis tertentu. Bentuk yang paling tepat untuk menyimpan timestamp kejadian di database maupun log terdistribusi.

- Di tiga bahasa: C#: `DateTimeOffset.UtcNow`; Java: `Instant`; TypeScript: `Temporal.Instant`.
- Lihat juga: [UTC](#utc), [ZonedDateTime](#zoneddatetime), [ISO 8601](#iso-8601)

<a id="integration-test"></a>**Integration test** — Test yang memeriksa beberapa komponen bekerja bersama, misalnya endpoint API dengan database sungguhan di container.

- Di tiga framework: ASP.NET Core: `WebApplicationFactory<T>`; Spring Boot: `@SpringBootTest` dan test slices; NestJS: `Test.createTestingModule()` dengan Supertest.
- Lihat juga: [Unit test](#unit-test), [Testcontainers](#testcontainers)

<a id="interceptor"></a>**Interceptor** — Komponen yang membungkus eksekusi handler untuk menambah logika sebelum dan sesudahnya, misalnya logging, transformasi response, atau caching.

- Di tiga framework: ASP.NET Core: action filter atau endpoint filter (EF Core juga punya interceptor untuk operasi database); Spring Boot: `HandlerInterceptor` atau AOP (`@Aspect`); NestJS: class yang mengimplementasikan `NestInterceptor`.
- Lihat juga: [Middleware](#middleware), [Request pipeline](#request-pipeline)

<a id="interface"></a>**Interface** — Kontrak yang mendefinisikan method (dan di beberapa bahasa property) yang wajib dimiliki class pengimplementasinya, tanpa menentukan caranya. Dasar polymorphism dan dependency injection. Di TypeScript, interface hanya ada saat compile dan hilang di runtime.

- Lihat juga: [Abstract class](#abstract-class), [Polymorphism](#polymorphism), [Structural typing](#structural-typing)

<a id="intl"></a>**Intl** — Namespace bawaan ECMAScript di JavaScript/TypeScript (`Intl.NumberFormat`, `Intl.DateTimeFormat`, `Intl.Segmenter`) untuk memformat angka, mata uang, zona waktu tanggal, serta pemecahan grafem teks menurut aturan locale IETF BCP 47 seperti `'id-ID'`.

- Di tiga bahasa: C#: `CultureInfo` dan format string `.ToString("N2", culture)`; Java: `NumberFormat` dan `DateTimeFormatter.ofLocalized...` dengan `Locale`; TypeScript: `Intl`.
- Lihat juga: [Locale](#locale), [IANA timezone](#iana-timezone)

<a id="cache-invalidation"></a>**Invalidasi cache** — Membuang atau memperbarui entri cache yang tidak lagi sesuai dengan sumbernya.

- Lihat juga: [Cache-aside](#cache-aside), [TTL](#ttl), [F07: Pola caching](../00-fondasi/F07-nosql-dan-caching/README.md#pola-caching)

<a id="invariant"></a>**Invariant** — Aturan bisnis yang harus selalu benar, misalnya "saldo tidak boleh negatif" atau "slot booking tidak boleh tumpang-tindih". Dijaga oleh aggregate atau constraint database.

- Lihat juga: [Aggregate](#aggregate), [Encapsulation](#encapsulation)

<a id="ioc"></a>**IoC** (Inversion of Control) — Prinsip di mana kendali pembuatan object dan alur program diserahkan ke framework. IoC container (DI container) adalah komponen yang membuat object, mengelola lifetime-nya, dan meng-inject dependency.

- Lihat juga: [Dependency injection](#dependency-injection), [Framework](#framework)

<a id="ioc-container"></a>**IoC container** — Komponen inti framework yang mengelola instansiasi object, resolver graph ketergantungan lewat constructor injection, serta lifetime/scope setiap dependency (`IServiceProvider` di ASP.NET Core, `ApplicationContext` di Spring Boot, dan sistem module injector di NestJS).

- Lihat juga: [IoC](#ioc), [Dependency injection](#dependency-injection), [Lifetime](#lifetime)

<a id="ioptionsmonitor"></a>**IOptionsMonitor** — Interface Options pattern di .NET dengan lifetime singleton yang selalu mengembalikan nilai terbaru melalui `.CurrentValue` dan menyediakan event `.OnChange(...)` saat sumber konfigurasi di-reload tanpa perlu me-restart server.

- Lihat juga: [Options pattern](#options-pattern), [Configuration](#configuration), [IoC container](#ioc-container)

<a id="ip-address"></a>**IP address** — Alamat sebuah network interface di jaringan; IPv4 32 bit, IPv6 128 bit.

- Lihat juga: [DNS](#dns), [Port](#port), [Loopback](#loopback), [F04: IP address: alamat perangkat](../00-fondasi/F04-cara-kerja-internet-dan-web/README.md#ip-address-alamat-perangkat)

<a id="iso-8601"></a>**ISO 8601** — Standar internasional penulisan tanggal dan waktu dalam bentuk teks terurut besar-ke-kecil, misalnya `2026-08-17T03:30:00Z` atau `2026-08-17T10:30:00+07:00`. Dipakai di JSON API, database log, dan protokol web karena tidak ambigu antara bulan dan tanggal.

- Lihat juga: [UTC](#utc), [Instant](#instant), [Serialization](#serialization)

<a id="isolation-level"></a>**Isolation level** — Tingkat isolasi transaksi yang menentukan anomali apa yang masih mungkin terjadi saat transaksi berjalan bersamaan: `READ UNCOMMITTED`, `READ COMMITTED`, `REPEATABLE READ`, `SERIALIZABLE`, dan (di SQL Server) `SNAPSHOT`. Makin tinggi, makin aman tetapi makin lambat.

- Lihat juga: [Transaksi](#transaksi), [ACID](#acid), [Lock](#lock)

---

## J

<a id="jackson-3"></a>**Jackson 3** — Generasi utama terbaru library JSON bawaan Spring Boot 4 (`tools.jackson.databind.*`) dengan arsitektur immutable builder (`JsonMapper`), dukungan tanggal/waktu `java.time` native tanpa modul terpisah, serta penanganan nilai angka dan string ISO 8601 yang ketat secara default.

- Lihat juga: [Serialization](#serialization), [ISO 8601](#iso-8601), [DTO](#dto)

<a id="jacoco"></a>**JaCoCo** (Java Code Coverage) — Tool standar pengukuran cakupan bytecode di ekosistem Java dan Maven (`jacoco-maven-plugin`) untuk menghasilkan laporan coverage line/branch serta menetapkan ambang batas kualitas pada fase `mvn verify`.

- Lihat juga: [Code coverage](#code-coverage), [JUnit Jupiter](#junit-jupiter), [Maven](#maven)

<a id="jar"></a>**JAR** (Java Archive) — Format arsip berbasis ZIP yang membungkus file hasil kompilasi `.class`, resource konfigurasi, dan metadata `META-INF/MANIFEST.MF`. Aplikasi Spring Boot produksi biasa dikemas sebagai executable uber-JAR (fat JAR) agar memuat seluruh dependency di satu berkas.

- Lihat juga: [Classpath](#classpath), [Bytecode](#bytecode), [Maven](#maven)

<a id="jdbc"></a>**JDBC** (Java Database Connectivity) — API standar Java untuk membuka koneksi dan mengirim SQL ke database relasional lewat driver khusus tiap database. ORM seperti [Hibernate](#hibernate) bekerja di atasnya.

- Lihat juga: [HikariCP](#hikaricp), [JPA](#jpa), [Connection pooling](#connection-pooling)

<a id="jdbcclient"></a>**JdbcClient** — Client SQL fluent bawaan Spring Framework 6.1+ (memakai [JDBC](#jdbc) dan `NamedParameterJdbcTemplate` di bawah kap) untuk menulis [parameterized query](#parameterized-query) yang ringkas dan memetakan hasilnya langsung ke Java record tanpa boilerplate `JdbcTemplate` lama.

- Lihat juga: [JDBC](#jdbc), [Parameterized query](#parameterized-query), [Spring Data JPA](#spring-data-jpa)

<a id="jdk"></a>**JDK** (Java Development Kit) — Paket lengkap pengembangan Java yang berisi runtime JVM, library kelas standar, compiler `javac`, `javap`, `jshell`, dan `jlink`.

- Lihat juga: [JVM](#jvm), [JRE](#jre), [Bytecode](#bytecode)

<a id="jit"></a>**JIT** (Just-In-Time compilation) — Teknik runtime yang meng-compile bytecode atau IL menjadi machine code saat program berjalan, sehingga bisa dioptimalkan berdasarkan pola pemakaian nyata. CLR, JVM (HotSpot), dan V8 semuanya memakai JIT.

- Lihat juga: [Bytecode](#bytecode), [Runtime](#runtime), [Native AOT](#native-aot)

<a id="join"></a>**JOIN** — Operasi SQL yang menggabungkan baris dari dua tabel atau lebih berdasarkan kolom yang berelasi, misalnya `INNER JOIN` dan `LEFT JOIN`.

- Lihat juga: [SQL](#sql), [Foreign key](#foreign-key)

<a id="jpa"></a>**JPA** (Jakarta Persistence) — Spesifikasi standar Java (API dan semantik `jakarta.persistence.*`) untuk memetakan object ke database relasional dan mengelola [persistence context](#persistence-context). Implementasinya disediakan oleh provider seperti [Hibernate](#hibernate).

- Lihat juga: [Hibernate](#hibernate), [Spring Data JPA](#spring-data-jpa), [EntityManager](#entity-manager)

<a id="jpms"></a>**JPMS** (Java Platform Module System) — Sistem modularisasi tingkat bahasa dan runtime sejak Java 9 yang dideklarasikan lewat file `module-info.java` (`exports` dan `requires`) untuk menegakkan batas enkapsulasi paket kuat dan dependency eksplisit antar-modul.

- Lihat juga: [Module](#module), [Classpath](#classpath), [Package](#package)

<a id="jpql"></a>**JPQL** (Jakarta Persistence Query Language) — Bahasa query pada spesifikasi [JPA](#jpa) yang merujuk nama entity dan field Java (misalnya `SELECT a FROM Account a WHERE a.status = :status`), bukan nama tabel dan kolom. Provider menerjemahkannya ke SQL sesuai dialek database.

- Lihat juga: [JPA](#jpa), [Projection](#projection), [SQL](#sql)

<a id="jre"></a>**JRE** (Java Runtime Environment) — Lingkungan eksekusi yang berisi JVM dan library kelas standar Java tanpa alat pengembangan (`javac`); sejak Java 11 tidak lagi dirilis sebagai paket terpisah dan dapat dirangkai khusus memakai `jlink`.

- Lihat juga: [JDK](#jdk), [JVM](#jvm)

<a id="jshell"></a>**JShell** — Alat REPL interaktif bawaan JDK untuk mengetik dan langsung melihat hasil ekspresi serta deklarasi Java tanpa membuat file sumber terlebih dahulu.

- Lihat juga: [REPL](#repl), [JDK](#jdk)

<a id="json"></a>**JSON** (JavaScript Object Notation) — Format teks untuk pertukaran data yang paling umum di web API.

- Di tiga framework: ASP.NET Core: System.Text.Json; Spring Boot: Jackson 3; NestJS: `JSON` bawaan JavaScript.
- Lihat juga: [Serialization](#serialization), [DTO](#dto)

<a id="jspecify"></a>**JSpecify** — Standar spesifikasi anotasi nullability resmi untuk ekosistem Java (`@NullMarked`, `@Nullable`, `@NonNull`, `@NullUnmarked`) di package `org.jspecify.annotations` yang diadopsi Spring Framework 7 dan Spring Boot 4 agar kontrak non-null dapat diverifikasi seragam oleh IDE dan static analyzer seperti NullAway.

- Lihat juga: [Null safety](#null-safety), [Nullable reference types](#nullable-reference-types), [Optional](#optional)

<a id="junit-jupiter"></a>**JUnit Jupiter** — Generasi modern engine dan model pemrograman testing JUnit 5/6 (`@Test`, `@ParameterizedTest`, `@BeforeEach`, `@ExtendWith`) yang menjadi standar de facto pengujian unit dan integrasi pada aplikasi Java dan Spring Boot.

- Lihat juga: [Unit test](#unit-test), [AssertJ](#assertj), [Mockito](#mockito), [JaCoCo](#jacoco)

<a id="jvm"></a>**JVM** (Java Virtual Machine) — Mesin virtual yang menjalankan bytecode Java (file `.class`).

- Lihat juga: [Bytecode](#bytecode), [Runtime](#runtime), [JIT](#jit), [F01: Runtime: CLR, JVM, dan V8](../00-fondasi/F01-cara-kerja-komputer-dan-program/README.md#runtime-clr-jvm-dan-v8)

<a id="jwt"></a>**JWT** (JSON Web Token) — Format token yang berisi claim dalam JSON, ditandatangani secara digital agar tidak bisa dipalsukan. Terdiri dari tiga bagian (header, payload, signature) yang dipisah titik. Isinya hanya di-encode, bukan dienkripsi, jadi jangan menaruh data rahasia di dalamnya.

- Di tiga framework: ASP.NET Core: `AddJwtBearer()`; Spring Boot: OAuth2 Resource Server (`http.oauth2ResourceServer(oauth2 -> oauth2.jwt(Customizer.withDefaults()))`, Lambda DSL Spring Security 7); NestJS: `@nestjs/jwt` dan Passport JWT strategy.
- Lihat juga: [Access token](#access-token), [Claim](#claim), [Signature](#signature)

---

## K

<a id="kernel"></a>**Kernel** — Inti sistem operasi yang mengatur process, memory, file, dan jaringan. Container berbagi kernel dengan host-nya.

- Lihat juga: [Sistem operasi](#operating-system), [Container](#container), [Virtual machine](#virtual-machine), [F08: Container vs virtual machine](../00-fondasi/F08-docker-dasar/README.md#container-vs-virtual-machine)

<a id="kestrel"></a>**Kestrel** — Web server lintas platform bawaan ASP.NET Core yang cepat dan mendukung HTTP/1.1, HTTP/2, dan HTTP/3. Dapat langsung melayani trafik atau diletakkan di belakang reverse proxy seperti Nginx, Envoy, atau YARP di production.

- Lihat juga: [Embedded server](#embedded-server), [Reverse proxy](#reverse-proxy), [HTTP](#http)

<a id="keycloak"></a>**Keycloak** — Identity and access management open source yang menyediakan login, SSO, dan manajemen user, role, serta client lewat standar OIDC, OAuth 2.0, dan SAML. Di materi ini dijalankan dari `infra/docker-compose.yml` sebagai identity provider lokal.

- Lihat juga: [OIDC](#oidc), [OAuth 2.0](#oauth-2-0), [SSO](#sso), [RBAC](#rbac)

<a id="keyed-services"></a>**Keyed services** — Fitur container DI bawaan .NET 8+ (`AddKeyedSingleton`, `AddKeyedScoped`, `AddKeyedTransient`) untuk mendaftarkan beberapa implementasi interface yang sama dengan pembeda kunci (`[FromKeyedServices("email")]`), menjadi padanan langsung `@Qualifier` di Spring.

- Lihat juga: [Qualifier](#qualifier), [Injection token](#injection-token), [Dependency injection](#dependency-injection)

<a id="keyset-pagination"></a>**Keyset pagination** — Nama lain dari cursor pagination berbasis kolom terurut (`WHERE (created_at, id) < (...)` atau nilai key terakhir terindeks) yang menjaga performa `O(log N)` tetap konstan di halaman dalam sekaligus menghindari duplikasi/lompatan baris akibat data baru masuk.

- Lihat juga: [Cursor pagination](#cursor-pagination), [Pagination](#pagination), [Offset pagination](#offset-pagination)

<a id="kiss"></a>**KISS** (Keep It Simple, Stupid) — Prinsip untuk memilih solusi paling sederhana yang menyelesaikan masalah, sebelum menambah lapisan abstraksi.

- Lihat juga: [YAGNI](#yagni), [DRY](#dry)

<a id="kraft"></a>**KRaft** (Kafka Raft) — Mode Kafka yang menyimpan metadata cluster di dalam Kafka sendiri memakai protokol konsensus Raft, menggantikan ZooKeeper. Sejak Kafka 4.0, KRaft menjadi satu-satunya mode yang didukung; container Kafka di `infra/` berjalan dalam mode ini.

- Lihat juga: [Message broker](#message-broker), [Partition](#partition), [Cluster](#cluster)

<a id="kubernetes"></a>**Kubernetes** (K8s) — Platform orkestrasi container yang menjalankan, men-scale, dan memulihkan aplikasi secara otomatis di sebuah cluster berdasarkan manifest deklaratif.

- Lihat juga: [Pod](#pod), [Deployment](#deployment), [Ingress](#ingress), [Helm](#helm), [HPA](#hpa)

---

## L

<a id="lambda"></a>**Lambda** — Function tanpa nama yang ditulis ringkas dan bisa dikirim sebagai nilai.

- Di tiga bahasa: C#: `x => x * 2`; Java: `x -> x * 2`; TypeScript: `(x) => x * 2` (arrow function).
- Lihat juga: [Closure](#closure), [Functional interface](#functional-interface)

<a id="layer"></a>**Layer** (image layer) — Kumpulan perubahan file yang tidak berubah setelah dibuat dan ditumpuk berurutan membentuk image.

- Lihat juga: [Image](#image), [Build cache](#build-cache), [Writable layer](#writable-layer), [F08: Image, layer, dan registry](../00-fondasi/F08-docker-dasar/README.md#image-layer-dan-registry)

<a id="layered-architecture"></a>**Layered architecture** — Gaya arsitektur klasik yang membagi aplikasi menjadi lapisan seperti presentation, business, dan data access, di mana setiap lapisan hanya memanggil lapisan di bawahnya.

- Lihat juga: [Clean Architecture](#clean-architecture), [Vertical Slice](#vertical-slice)

<a id="lazy-evaluation"></a>**Lazy evaluation** — Strategi evaluasi di mana ekspresi atau operasi pipeline koleksi (seperti operasi intermediate Java `Stream`) menunda eksekusi hingga operasi terminal membutuhkan hasilnya, memungkinkan short-circuiting tanpa memproses sisa data yang tidak perlu.

- Lihat juga: [Deferred execution](#deferred-execution), [Stream API](#stream-api), [LINQ](#linq)

<a id="lazy-loading"></a>**Lazy loading** — Memuat data relasi hanya saat pertama kali diakses. Terlihat praktis, tetapi mudah memicu N+1 query tanpa disadari.

- Di tiga framework: ASP.NET Core: lazy loading proxy EF Core (tidak aktif secara default); Spring Boot: `FetchType.LAZY` di JPA; NestJS: Prisma tidak punya lazy loading.
- Lihat juga: [Eager loading](#eager-loading), [N+1 query](#n-plus-1)

<a id="least-privilege"></a>**Least privilege** — Prinsip memberi setiap pengguna, program, dan komponen hanya hak minimum yang dibutuhkan untuk menyelesaikan tugasnya.

- Lihat juga: [Authorization](#authorization), [Defense in depth](#defense-in-depth), [F09: Least privilege dan defense in depth](../00-fondasi/F09-dasar-keamanan-aplikasi-web/README.md#least-privilege-dan-defense-in-depth)

<a id="legacy-system"></a>**Legacy system** — Sistem lama yang masih dipakai dan penting bagi bisnis, tetapi dibangun dengan teknologi atau desain yang sulit diubah, misalnya aplikasi .NET Framework, layanan SOAP, atau channel ISO 8583.

- Lihat juga: [Strangler fig](#strangler-fig), [Anti-corruption layer](#anti-corruption-layer)

<a id="library"></a>**Library** — Kumpulan kode siap pakai yang dipanggil oleh kode Anda untuk tugas tertentu, misalnya library JSON atau HTTP client.

- Lihat juga: [Framework](#framework), [Package manager](#package-manager)

<a id="libuv"></a>**libuv** — Library C multi-platform yang menjadi fondasi I/O non-blocking dan event loop di balik Node.js untuk operasi jaringan, berkas, dan thread pool.

- Lihat juga: [Event loop](#event-loop), [V8](#v8)

<a id="lifetime"></a>**Lifetime** (scope) — Lama hidup sebuah object yang dikelola DI container: satu untuk seluruh aplikasi, satu per request, atau baru setiap kali diminta. Salah memilih lifetime bisa menyebabkan kebocoran data antar-request.

- Di tiga framework: ASP.NET Core: `Singleton`, `Scoped`, `Transient`; Spring Boot: scope `singleton` (default), `prototype`, `request`; NestJS: `Scope.DEFAULT`, `Scope.REQUEST`, `Scope.TRANSIENT`.
- Lihat juga: [Dependency injection](#dependency-injection), [Singleton](#singleton)

<a id="line-ending"></a>**Line ending** — Penanda akhir baris pada file teks: CRLF (tradisi Windows) atau LF (Linux dan macOS). Perlakuan Git terhadapnya diatur lewat file `.gitattributes`.

- Lihat juga: [.gitignore](#gitignore), [Encoding](#encoding), [F03: Line ending dan .gitattributes](../00-fondasi/F03-git-dan-github/README.md#line-ending-dan-gitattributes)

<a id="linkedhashmap"></a>**LinkedHashMap** — Implementasi `Map` di Java yang menggabungkan hash table dan doubly-linked list sehingga mempertahankan urutan penyisipan key secara deterministik dengan lookup tetap rata-rata `O(1)`. Mendukung juga interface `SequencedMap` untuk akses ujung depan dan belakang.

- Lihat juga: [Map](#map), [HashMap](#hashmap), [Sequenced collection](#sequenced-collections)

<a id="linkedlist"></a>**LinkedList** — Struktur data rantai node dengan pointer ke elemen berikutnya dan sebelumnya (doubly-linked list). Sisip atau hapus di posisi yang node-nya sudah dipegang berlangsung `O(1)`, tetapi akses acak berdasarkan indeks maupun pencarian butuh `O(n)` dan lokalisasi cache CPU-nya jauh lebih buruk dibanding array.

- Di tiga bahasa: C#: `LinkedList<T>`; Java: `LinkedList<E>` (di kebanyakan kasus `ArrayDeque` lebih cepat); TypeScript: jarang dipakai di aplikasi web standar dibanding array atau `Map`.
- Lihat juga: [ArrayList](#arraylist), [Deque](#deque), [Big-O notation](#big-o)

<a id="linq"></a>**LINQ** (Language-Integrated Query) — Fitur C# untuk menulis query terhadap collection atau database dengan sintaks bahasa, misalnya `orders.Where(o => o.Total > 0)`. EF Core menerjemahkan LINQ menjadi SQL. Padanannya di Java adalah Stream API.

- Lihat juga: [Deferred execution](#deferred-execution), [Stream](#stream), [ORM](#orm)

<a id="linter"></a>**Linter** — Alat analisis statis yang memeriksa source code untuk mendeteksi potensi bug logika, pemakaian API terlarang, variabel tidak terpakai, serta penyimpangan standar tim sebelum kode dijalankan atau digabungkan lewat CI (misalnya Roslyn analyzers di .NET atau ESLint / Biome di TypeScript).

- Lihat juga: [Compiler](#compiler), [Build tool](#build-tool)

<a id="list"></a>**List** — Struktur data urutan elemen yang mengizinkan duplikat, menjaga indeks posisi, dan dapat bertumbuh ukurannya secara dinamis sesuai kebutuhan.

- Di tiga bahasa: C#: `List<T>` dan `IReadOnlyList<T>`; Java: `List<E>` dengan implementasi utama `ArrayList<E>` serta `List.of()`; TypeScript: `T[]` atau `readonly T[]`.
- Lihat juga: [Array](#array), [ArrayList](#arraylist), [Collection](#collection)

<a id="llm"></a>**LLM** (Large Language Model) — Model AI yang dilatih dengan teks dalam jumlah sangat besar untuk memahami dan menghasilkan bahasa. Dipakai lewat API (misalnya Azure OpenAI) atau dijalankan lokal (misalnya Ollama).

- Di tiga framework: ASP.NET Core: `IChatClient` di Microsoft.Extensions.AI; Spring Boot: `ChatClient` di Spring AI; NestJS: Vercel AI SDK atau LangChain.js.
- Lihat juga: [RAG](#rag), [Tool calling](#tool-calling), [Token](#token), [MCP](#mcp)

<a id="load-balancer"></a>**Load balancer** — Komponen yang membagi traffic masuk ke beberapa instance aplikasi agar beban merata dan instance yang mati tidak menerima request.

- Lihat juga: [Reverse proxy](#reverse-proxy), [Scalability](#scalability), [Health check](#health-check)

<a id="load-test"></a>**Load test** — Pengujian yang memberi beban request dalam jumlah besar untuk mengukur throughput, latency, dan titik jenuh sistem. Materi ini memakai k6.

- Lihat juga: [Scalability](#scalability), [SLI dan SLO](#sli-slo)

<a id="locale"></a>**Locale** — Kumpulan aturan budaya bahasa dan wilayah (misalnya `id-ID` vs `en-US`) yang menentukan pemisah desimal (`,` vs `.`), pemisah ribuan, simbol mata uang, serta nama bulan. Server produksi wajib mengunci locale secara eksplisit dan tidak bergantung pada setting default sistem operasi.

- Di tiga bahasa: C#: `CultureInfo.GetCultureInfo("id-ID")` dan `CultureInfo.InvariantCulture`; Java: `Locale.of("id", "ID")` dan `Locale.ROOT`; TypeScript: BCP 47 `'id-ID'` pada API `Intl`.
- Lihat juga: [Intl](#intl), [Timezone](#timezone)

<a id="lock"></a>**Lock** — Mekanisme untuk memastikan hanya satu pihak yang bisa mengubah resource pada satu waktu, baik di memory (thread) maupun di database (baris atau tabel).

- Di tiga bahasa: C#: `lock`, `SemaphoreSlim`; Java: `synchronized`, `ReentrantLock`; Node.js: jarang dibutuhkan di memory karena single-threaded, tetapi tetap perlu di database.
- Lihat juga: [Pessimistic locking](#pessimistic-locking), [Optimistic locking](#optimistic-locking), [Deadlock](#deadlock), [Advisory lock](#advisory-lock)

<a id="lockfile"></a>**Lockfile** — File yang mencatat versi persis setiap dependency (termasuk dependency turunan) agar instalasi selalu identik, misalnya `pnpm-lock.yaml`, `package-lock.json`, atau `packages.lock.json` di .NET. Lockfile harus di-commit.

- Lihat juga: [Package manager](#package-manager), [Supply chain security](#supply-chain-security)

<a id="log-injection"></a>**Log injection** — Serangan atau cacat ketika input yang tidak dipercaya mengubah isi log, misalnya menyisipkan baris palsu atau field tiruan. Dicegah dengan validasi input dan output log terstruktur yang meng-escape nilai.

- Di tiga framework: Risikonya berlaku sama di ASP.NET Core, Spring Boot, dan NestJS.
- Lihat juga: [Structured logging](#structured-logging), [Logging](#logging), [Correlation ID](#correlation-id)

<a id="log-level"></a>**Log level** — Penanda tingkat kepentingan sebuah baris log, misalnya `debug`, `info`, `warn`, dan `error`. Logger hanya menulis baris yang levelnya setara atau di atas batas yang dikonfigurasi.

- Di tiga framework: ASP.NET Core: `LogLevel`; Spring Boot: `logging.level.*`; NestJS: opsi `level` pada Pino.
- Lihat juga: [Logging](#logging), [Structured logging](#structured-logging)

<a id="log-redaction"></a>**Log redaction** — Penyensoran nilai sensitif (token, cookie, data pribadi) sebelum baris log ditulis.

- Di tiga framework: ASP.NET Core: HTTP logging dengan daftar header yang diizinkan atau data redaction; Spring Boot: pengaturan encoder atau masking di Logback; NestJS: opsi `redact` Pino.
- Lihat juga: [Logging](#logging), [Secret management](#secret-management)

<a id="log-scope"></a>**Log scope** — Konteks yang ditempelkan ke semua log yang ditulis selama sebuah blok operasi berlangsung, misalnya correlation ID atau nama pengguna, tanpa mengulangnya di tiap pemanggilan.

- Di tiga framework: ASP.NET Core: `ILogger.BeginScope` atau `LogContext` Serilog; Spring Boot: MDC SLF4J; NestJS: child logger atau `AsyncLocalStorage`.
- Lihat juga: [Structured logging](#structured-logging), [Correlation ID](#correlation-id), [MDC](#mdc), [Child logger](#child-logger)

<a id="logback"></a>**Logback** — Implementasi logging untuk SLF4J yang menjadi bawaan starter Spring Boot.

- Lihat juga: [SLF4J](#slf4j), [Logging](#logging), [Appender](#appender)

<a id="logging"></a>**Logging** — Mencatat kejadian penting saat aplikasi berjalan untuk keperluan debugging, audit, dan pemantauan.

- Di tiga framework: ASP.NET Core: `ILogger<T>` dengan Serilog; Spring Boot: SLF4J dengan Logback; NestJS: `Logger` bawaan atau Pino (nestjs-pino).
- Lihat juga: [Structured logging](#structured-logging), [Observability](#observability)

<a id="loopback"></a>**Loopback** — Alamat yang menunjuk ke komputer sendiri (`127.0.0.1` atau `::1`).

- Lihat juga: [IP address](#ip-address), [Port](#port), [F04: IP address: alamat perangkat](../00-fondasi/F04-cara-kerja-internet-dan-web/README.md#ip-address-alamat-perangkat)

<a id="lost-update"></a>**Lost update** — Perubahan yang hilang tanpa peringatan karena tertimpa penulisan lain yang dihitung dari data lama. Bisa terjadi di API, database relasional, maupun cache.

- Lihat juga: [Optimistic locking](#optimistic-locking), [Pessimistic locking](#pessimistic-locking), [ETag](#etag), [Write skew](#write-skew), [F06: Isolation level dan anomalinya](../00-fondasi/F06-database-relasional-dan-sql/README.md#isolation-level-dan-anomalinya)

<a id="lts"></a>**LTS** (Long-Term Support) — Versi software yang mendapat dukungan perbaikan dan keamanan untuk jangka panjang. Materi ini memakai versi LTS: .NET 10, Java 25, dan Node.js 26.

- Lihat juga: [Runtime](#runtime)

---

## M

<a id="many-to-many"></a>**Many-to-many** — Relasi antara dua entity di mana satu baris di masing-masing sisi dapat berpasangan dengan banyak baris di sisi lain, diimplementasikan di database relasional memakai tabel perantara (join table). Pada model domain production yang butuh atribut tambahan pada tautan (misalnya tanggal gabung atau peran), modelkan join table sebagai entity eksplisit agar mudah di-query dan divalidasi.

- Di tiga framework: ASP.NET Core: skip navigation (`UsingEntity`) atau entity join eksplisit di EF Core; Spring Boot: `@ManyToMany` atau dua `@ManyToOne` ke entity join di JPA; NestJS: relasi m-n implisit Prisma atau model join eksplisit lewat `@@id` / [composite foreign key](#composite-foreign-key).
- Lihat juga: [Composite foreign key](#composite-foreign-key), [Foreign key](#foreign-key), [Entity](#entity)

<a id="map"></a>**Map** — Struktur data abstrak untuk menyimpan pasangan key unik dan value dengan lookup cepat berdasarkan key. Di Java `Map` menerima hampir semua tipe reference sebagai key, sedangkan di JavaScript/TypeScript `Map` menerima key bertipe apa pun tanpa tercemar key bawaan prototype object.

- Di tiga bahasa: C#: `Dictionary<TKey, TValue>`; Java: `Map<K, V>` (`HashMap`, `LinkedHashMap`, `TreeMap`); TypeScript: `Map<K, V>` dan `Record<K, V>`.
- Lihat juga: [Dictionary](#dictionary), [HashMap](#hashmap), [WeakMap](#weakmap)

<a id="mapped-type"></a>**Mapped type** — Fitur sistem tipe TypeScript yang membentuk tipe objek baru dengan mengiterasi properti dari tipe lain (`{ readonly [K in keyof T]: T[K] }`), menjadi fondasi bagi utility types bawaan seperti `Partial`, `Readonly`, `Pick`, dan `Record`.

- Lihat juga: [Conditional type](#conditional-type), [Generic](#generic)

<a id="mapping"></a>**Mapping** — Menyalin data dari satu bentuk ke bentuk lain, misalnya dari entity ke DTO. Materi ini mengutamakan mapping manual yang eksplisit; library seperti MapStruct (Java) dibahas sebagai opsi, sedangkan AutoMapper (.NET) kini berlisensi komersial.

- Lihat juga: [DTO](#dto), [Entity](#entity)

<a id="mapstruct"></a>**MapStruct** — Generator kode mapping compile-time untuk Java yang membuat implementasi pemindahan data Entity ke DTO berupa pemanggilan getter/constructor biasa tanpa refleksi runtime, cocok dipertimbangkan hanya ketika proyek memiliki puluhan DTO datar berukuran besar.

- Lihat juga: [Mapping](#mapping), [DTO](#dto), [Record](#record)

<a id="mass-assignment"></a>**Mass assignment** — Celah keamanan ketika aplikasi menyalin semua field dari request langsung ke entity, sehingga penyerang bisa mengubah field yang seharusnya tidak boleh (misalnya `role` atau `balance`). Dicegah dengan DTO yang hanya berisi field yang diizinkan.

- Lihat juga: [DTO](#dto), [OWASP](#owasp)

<a id="maven"></a>**Maven** — Build tool dan pengelola dependency standar ekosistem Java dari Apache yang berjalan berdasarkan deklarasi XML pada `pom.xml`, koordinat `groupId:artifactId:version`, konvensi folder `src/main/java`, serta lifecycle terstandar (`compile`, `test`, `package`, `verify`).

- Lihat juga: [pom.xml](#pom-xml), [Maven Wrapper](#maven-wrapper), [Dependency scope](#dependency-scope), [Gradle](#gradle)

<a id="maven-wrapper"></a>**Maven Wrapper** — Skrip `mvnw` / `mvnw.cmd` beserta konfigurasi `.mvn/wrapper/maven-wrapper.properties` yang disimpan bersama source code repository agar setiap developer dan runner CI otomatis memakai versi Apache Maven yang persis sama tanpa instalasi global manual.

- Lihat juga: [Maven](#maven), [Build tool](#build-tool)

<a id="mcp"></a>**MCP** (Model Context Protocol) — Protokol terbuka untuk menghubungkan aplikasi LLM dengan tool dan sumber data eksternal secara standar. Aplikasi Anda bisa menjadi MCP server (menyediakan tool) atau MCP client (memakai tool).

- Di tiga framework: ASP.NET Core: MCP C# SDK; Spring Boot: dukungan MCP di Spring AI; NestJS: MCP TypeScript SDK.
- Lihat juga: [Tool calling](#tool-calling), [LLM](#llm)

<a id="mdc"></a>**MDC** (Mapped Diagnostic Context) — Map konteks per thread milik SLF4J yang isinya ikut tertulis pada setiap log di thread tersebut, bila format log menyertakannya. Isinya tidak otomatis pindah ke thread lain dan harus dibersihkan pada thread yang dipakai ulang.

- Di tiga framework: ASP.NET Core: logging scope (`ILogger.BeginScope`); Spring Boot: `org.slf4j.MDC`; NestJS: `AsyncLocalStorage`.
- Lihat juga: [Correlation ID](#correlation-id), [Structured logging](#structured-logging), [SLF4J](#slf4j)

<a id="memory-leak"></a>**Memory leak** — Kondisi ketika memory terus terpakai karena object masih direferensikan walaupun tidak dibutuhkan lagi, sehingga garbage collector tidak bisa membebaskannya. Gejalanya pemakaian memory naik terus sampai aplikasi crash.

- Lihat juga: [Heap dump](#heap-dump), [Garbage collection](#garbage-collection)

<a id="merge"></a>**Merge** — Menggabungkan perubahan dari branch lain ke branch aktif. Bila branch aktif tidak punya commit baru, Git cukup memajukan penunjuknya (fast-forward); bila dua garis sudah bercabang, hasilnya merge commit dengan dua parent.

- Lihat juga: [Branch](#branch), [Rebase](#rebase), [Merge conflict](#merge-conflict), [F03: Merge: menggabungkan dua garis riwayat](../00-fondasi/F03-git-dan-github/README.md#merge-menggabungkan-dua-garis-riwayat)

<a id="merge-conflict"></a>**Merge conflict** — Keadaan saat dua sisi mengubah bagian yang sama dengan hasil berbeda sehingga harus diputuskan manusia.

- Lihat juga: [Merge](#merge), [Rebase](#rebase), [F03: Conflict](../00-fondasi/F03-git-dan-github/README.md#conflict)

<a id="message-broker"></a>**Message broker** — Server perantara yang menerima, menyimpan, dan mengirim message antar-aplikasi, sehingga pengirim dan penerima tidak perlu aktif bersamaan. Contoh: RabbitMQ, Apache Kafka, Azure Service Bus, NATS.

- Di tiga framework: ASP.NET Core: client resmi RabbitMQ dan Azure Service Bus; Spring Boot: Spring for Apache Kafka dan Spring AMQP; NestJS: microservices transport (NATS, RabbitMQ, Kafka) dan BullMQ untuk job queue.
- Lihat juga: [Queue](#queue), [Topic](#topic), [Pub/sub](#pub-sub)

<a id="method-overloading"></a>**Method overloading** — Mendefinisikan beberapa method atau overload signature dengan nama yang sama dalam satu scope/class selama tipe atau jumlah parameternya berbeda.

- Lihat juga: [Varargs](#varargs), [Type erasure](#type-erasure)

<a id="method-overriding"></a>**Method overriding** — Menulis ulang implementasi method milik parent class atau abstract class di dalam subclass dengan signature yang kompatibel (`override` di C# dan TypeScript, `@Override` di Java). Memungkinkan runtime polymorphism memilih perilaku spesifik sesuai tipe objek sesungguhnya.

- Lihat juga: [Virtual](#virtual), [Polymorphism](#polymorphism), [Inheritance](#inheritance)

<a id="method-reference"></a>**Method reference** — Sintaks ringkas di Java dengan operator `::` (misalnya `BigDecimal::add` atau `String::toUpperCase`) untuk menunjuk method atau constructor yang sudah ada langsung sebagai implementasi functional interface tanpa menulis ulang lambda pembungkus.

- Lihat juga: [Lambda](#lambda), [Functional interface](#functional-interface), [Stream API](#stream-api)

<a id="metric"></a>**Metric** — Ukuran numerik yang dikumpulkan dari waktu ke waktu, seperti jumlah request per detik, latency, atau pemakaian memory. Salah satu dari tiga pilar observability.

- Di tiga framework: ASP.NET Core: `System.Diagnostics.Metrics` dan OpenTelemetry; Spring Boot: Micrometer; NestJS: OpenTelemetry Node SDK atau prom-client.
- Lihat juga: [Observability](#observability), [SLI dan SLO](#sli-slo)

<a id="mfa"></a>**MFA** (Multi-Factor Authentication) — Autentikasi yang meminta lebih dari satu jenis bukti, misalnya password ditambah kode dari aplikasi authenticator.

- Lihat juga: [Authentication](#authentication), [OIDC](#oidc)

<a id="microservices"></a>**Microservices** — Gaya arsitektur yang memecah sistem menjadi service kecil yang di-deploy terpisah, masing-masing punya data sendiri dan berkomunikasi lewat jaringan. Memberi otonomi tim dan skalabilitas, dengan biaya kompleksitas operasional yang besar.

- Lihat juga: [Modular monolith](#modular-monolith), [Monolith](#monolith), [API gateway](#api-gateway), [Saga](#saga)

<a id="microtask"></a>**Microtask** — Antrean tugas prioritas tinggi di event loop JavaScript/Node.js (seperti callback `.then()` Promise dan `queueMicrotask`) yang seluruhnya selalu dikuras habis terlebih dahulu sesudah call stack kosong sebelum event loop memproses macrotask timer berikutnya (`setTimeout`).

- Lihat juga: [Event loop](#event-loop), [Promise](#promise), [Asynchronous](#asynchronous)

<a id="middleware"></a>**Middleware** — Komponen yang memproses request dan response secara berantai di dalam pipeline, misalnya logging, autentikasi, atau penanganan error. Setiap middleware bisa meneruskan ke middleware berikutnya atau menghentikan rantai. Urutan pendaftarannya penting.

- Di tiga framework: ASP.NET Core: middleware (`app.Use...()`, class berbasis konvensi dengan `InvokeAsync`, atau `IMiddleware`); Spring Boot: Servlet `Filter` (mis. `OncePerRequestFilter`); NestJS: class yang mengimplementasikan `NestMiddleware`.
- Lihat juga: [Request pipeline](#request-pipeline), [Interceptor](#interceptor)

<a id="midpoint-rounding"></a>**MidpointRounding** — Enum di .NET yang mengontrol arah pembulatan angka tepat di titik tengah seperti `12.5` saat memanggil `Math.Round`. Default C# adalah `MidpointRounding.ToEven` (banker's rounding: `12.5 -> 12`), sedangkan pembulatan faktur komersial atau pajak Indonesia lazim memakai `MidpointRounding.AwayFromZero` (`12.5 -> 13`).

- Lihat juga: [RoundingMode](#rounding-mode), [BigDecimal](#bigdecimal)

<a id="migration"></a>**Migration** — File berversi yang mengubah skema database secara bertahap dan bisa diulang di setiap environment, sehingga skema ikut tercatat di Git bersama kode.

- Di tiga framework: ASP.NET Core: EF Core migrations (`dotnet ef migrations add`); Spring Boot: Flyway; NestJS: `prisma migrate`.
- Lihat juga: [Schema](#schema), [Expand/contract migration](#expand-contract), [Seeding](#seeding), [Schema drift](#schema-drift)

<a id="migration-bundle"></a>**Migration bundle** — File executable hasil `dotnet ef migrations bundle` yang menerapkan [migration](#migration) yang belum tercatat ke database tanpa memerlukan .NET SDK atau source code di mesin target.

- Lihat juga: [Migration](#migration)

<a id="minimal-apis"></a>**Minimal APIs** — Gaya ASP.NET Core untuk mendefinisikan endpoint langsung dengan method seperti `app.MapGet()` tanpa class controller. Ringkas dan cepat, cocok untuk service kecil maupun besar bila dikelompokkan dengan route groups.

- Lihat juga: [Controller](#controller), [Route](#route)

<a id="minor-unit"></a>**Minor unit** — Praktik menyimpan nominal uang sebagai bilangan bulat dalam satuan pecahan terkecilnya (misalnya `sen` untuk Rupiah dengan pengali 100, atau `150000` untuk `Rp 1.500,00`) agar perhitungan penjumlahan dan pengurangan di runtime tanpa tipe desimal bawaan seperti JavaScript tetap bebas error pembulatan biner.

- Lihat juga: [Floating-point](#floating-point), [bigint](#bigint), [BigDecimal](#bigdecimal)

<a id="mixin"></a>**Mixin** — Pola di JavaScript/TypeScript untuk membungkus sebuah class dasar lewat fungsi pabrik (`class extends Base`) guna menambahkan method dan field baru secara modular tanpa harus mewarisi pohon inheritance bercabang panjang.

- Lihat juga: [Inheritance](#inheritance), [Composition over inheritance](#composition-over-inheritance), [Polymorphism](#polymorphism)

<a id="mock"></a>**Mock** — Test double yang mencatat bagaimana ia dipanggil sehingga test bisa memverifikasi interaksi, misalnya "method `Send()` dipanggil sekali".

- Di tiga framework: ASP.NET Core: NSubstitute; Spring Boot: Mockito; NestJS: `vi.fn()` dan `vi.mock()` di Vitest.
- Lihat juga: [Test double](#test-double), [Stub](#stub), [Unit test](#unit-test)

<a id="mockito"></a>**Mockito** — Framework mocking terpopuler di Java (`@Mock`, `when(...).thenReturn(...)`, `verify(...)`, `verifyNoInteractions(...)`) yang terintegrasi rapi ke JUnit Jupiter lewat `@ExtendWith(MockitoExtension.class)` untuk mengisolasi unit yang diuji dari dependensi eksternal.

- Lihat juga: [Mock](#mock), [Spy](#spy), [Test double](#test-double), [JUnit Jupiter](#junit-jupiter)

<a id="model-binding"></a>**Model binding** — Proses framework mengambil data dari request (route, query string, header, body) dan mengubahnya menjadi parameter method yang bertipe.

- Di tiga framework: ASP.NET Core: `[FromRoute]`, `[FromQuery]`, `[FromBody]`; Spring Boot: `@PathVariable`, `@RequestParam`, `@RequestBody`; NestJS: `@Param()`, `@Query()`, `@Body()`.
- Lihat juga: [DTO](#dto), [Validation](#validation)

<a id="model-snapshot"></a>**Model snapshot** — File C# yang dihasilkan EF Core (seperti `ErpDbContextModelSnapshot.cs`) dan di-commit bersama folder `Migrations/`. Isinya bentuk model terakhir, sehingga `dotnet ef migrations add` berikutnya menghitung perubahan tanpa membaca database.

- Lihat juga: [Migration](#migration), [DbContext](#dbcontext), [Schema drift](#schema-drift)

<a id="modular-monolith"></a>**Modular monolith** — Aplikasi yang di-deploy sebagai satu unit, tetapi di dalamnya dibagi menjadi modul dengan batas yang tegas (biasanya per bounded context) dan hanya berkomunikasi lewat kontrak publik. Sering menjadi langkah yang lebih sehat sebelum microservices.

- Di tiga framework: ASP.NET Core: satu project per modul dengan aturan referensi; Spring Boot: Spring Modulith; NestJS: Nest module ditambah dependency-cruiser.
- Lihat juga: [Monolith](#monolith), [Microservices](#microservices), [Bounded context](#bounded-context)

<a id="module"></a>**Module** — Unit pengelompokan kode. Di NestJS, `@Module()` adalah class yang mengelompokkan controller dan provider serta menentukan apa yang di-import dan di-export. Di Java ada JPMS (module system), dan di JavaScript ada ESM.

- Lihat juga: [Dynamic module](#dynamic-module), [Provider](#provider), [ESM dan CommonJS](#esm)

<a id="mojibake"></a>**Mojibake** — Teks kacau akibat byte dibaca dengan encoding yang salah.

- Lihat juga: [Encoding](#encoding), [UTF-8](#utf-8), [F01: Encoding teks: ASCII, Unicode, dan UTF-8](../00-fondasi/F01-cara-kerja-komputer-dan-program/README.md#encoding-teks-ascii-unicode-dan-utf-8)

<a id="mongodb"></a>**MongoDB** — Document database yang menyimpan document dalam format BSON (format biner mirip JSON dengan tipe tambahan) di dalam collection.

- Lihat juga: [Document database](#document-database), [NoSQL](#nosql), [F07: MongoDB dasar](../00-fondasi/F07-nosql-dan-caching/README.md#mongodb-dasar)

<a id="monolith"></a>**Monolith** — Aplikasi yang dibangun dan di-deploy sebagai satu unit. Bukan hal buruk; monolith yang terstruktur baik sering lebih tepat untuk tim kecil.

- Lihat juga: [Modular monolith](#modular-monolith), [Microservices](#microservices)

<a id="monorepo"></a>**Monorepo** — Satu repository Git yang berisi banyak project atau aplikasi sekaligus, sehingga perubahan lintas project bisa dilakukan dalam satu commit.

- Lihat juga: [Package manager](#package-manager)

<a id="monotonic-clock"></a>**Monotonic clock** — Sumber waktu yang hanya bergerak maju dan dipakai untuk mengukur durasi, tidak terpengaruh koreksi jam sistem. Nilainya bukan tanggal kalender.

- Di tiga framework: ASP.NET Core: `TimeProvider.GetTimestamp()` atau `Stopwatch`; Spring Boot: `System.nanoTime()`; NestJS: `performance.now()`.
- Lihat juga: [Clock](#clock)

<a id="mtls"></a>**mTLS** (mutual TLS) — Varian TLS di mana client juga menunjukkan sertifikat, sehingga kedua pihak saling memverifikasi identitas. Umum di integrasi antarbank dan antar-service internal.

- Lihat juga: [TLS](#tls), [Authentication](#authentication)

<a id="multiplexing"></a>**Multiplexing** — Menjalankan banyak stream request dan response bersamaan di satu koneksi.

- Lihat juga: [HTTP](#http), [Head-of-line blocking](#head-of-line-blocking), [F04: HTTP/1.1, HTTP/2, dan HTTP/3](../00-fondasi/F04-cara-kerja-internet-dan-web/README.md#http11-http2-dan-http3)

<a id="multi-stage-build"></a>**Multi-stage build** — Teknik Dockerfile dengan beberapa tahap: tahap build memakai image SDK yang besar, lalu hanya hasil build yang disalin ke image runtime yang kecil.

- Lihat juga: [Dockerfile](#dockerfile), [Image](#image)

<a id="multi-tenancy"></a>**Multi-tenancy** — Arsitektur di mana satu instance aplikasi melayani banyak pelanggan (tenant) dengan data yang terisolasi. Modelnya antara lain database per tenant, schema per tenant, atau database bersama dengan kolom `tenant_id` dan Row-Level Security.

- Lihat juga: [Tenant](#tenant), [Row-Level Security](#row-level-security), [Data scoping](#data-scoping)

<a id="mutation-testing"></a>**Mutation testing** — Teknik menilai kualitas test dengan sengaja mengubah kode (mutasi) dan melihat apakah test gagal. Mutasi yang tidak terdeteksi menunjukkan test yang lemah.

- Di tiga framework: ASP.NET Core: Stryker.NET; Spring Boot: PIT (Pitest); NestJS: StrykerJS.
- Lihat juga: [Code coverage](#code-coverage), [Unit test](#unit-test)

<a id="mvcc"></a>**MVCC** (Multiversion Concurrency Control) — Teknik menyimpan beberapa versi baris agar pembaca biasa dan penulis tidak saling memblokir.

- Lihat juga: [Isolation level](#isolation-level), [Transaksi](#transaksi), [Lock](#lock), [F06: Isolation level dan anomalinya](../00-fondasi/F06-database-relasional-dan-sql/README.md#isolation-level-dan-anomalinya)

---

## N

<a id="n-plus-1"></a>**N+1 query** — Masalah performa ketika aplikasi menjalankan 1 query untuk mengambil daftar, lalu N query tambahan untuk mengambil relasi setiap baris. Seratus pesanan berarti 101 query.

- Lihat juga: [Eager loading](#eager-loading), [Lazy loading](#lazy-loading), [Projection](#projection), [DataLoader](#dataloader)

<a id="namespace"></a>**Namespace** (package) — Cara mengelompokkan class agar namanya tidak bentrok dan struktur kode lebih teratur. C# memakai `namespace` (`MiniErp.Inventory`), Java memakai `package` (`com.example.corebanking.account`).

- Lihat juga: [Module](#module)

<a id="native-aot"></a>**Native AOT** (Ahead-Of-Time compilation) — Meng-compile aplikasi langsung menjadi machine code sebelum dijalankan, sehingga startup jauh lebih cepat dan memory lebih kecil, dengan batasan pada fitur yang memakai reflection dinamis.

- Di tiga framework: ASP.NET Core: Native AOT .NET; Spring Boot: GraalVM native image (serta AOT cache dari Project Leyden sebagai jalan tengah); NestJS: tidak ada padanan langsung di Node.js.
- Lihat juga: [JIT](#jit), [Cold start](#cold-start)

<a id="negative-caching"></a>**Negative caching** — Meng-cache hasil "tidak ada" dalam waktu singkat agar sumber data tidak terus dibebani.

- Lihat juga: [Cache](#cache), [TTL](#ttl), [F07: Latihan](../00-fondasi/F07-nosql-dan-caching/README.md#latihan)

<a id="nest-cli"></a>**Nest CLI** (`@nestjs/cli`) — Tool baris perintah resmi ekosistem NestJS untuk membuat kerangka project baru (`nest new`), men-generate module/controller/service (`nest generate`), serta mengorkestrasi kompilasi project melalui `nest build` dan `nest start --watch`.

- Lihat juga: [CLI](#cli), [Module](#module), [Controller](#controller)

<a id="network-partition"></a>**Network partition** — Putusnya komunikasi antar-node dalam sistem terdistribusi. Berbeda dari partition di Kafka.

- Lihat juga: [CAP theorem](#cap-theorem), [Replica](#replica), [F07: CAP theorem](../00-fondasi/F07-nosql-dan-caching/README.md#cap-theorem)

<a id="never"></a>**Never** — Bottom type di TypeScript yang merepresentasikan nilai yang tidak pernah mungkin ada (misalnya fungsi yang selalu melempar `Error` atau cabang `default` setelah seluruh kasus [discriminated union](#discriminated-union) sudah ditangani); sangat efektif untuk menjamin exhaustiveness checking di `switch`.

- Lihat juga: [Unknown](#unknown), [Type narrowing](#type-narrowing), [Discriminated union](#discriminated-union)

<a id="node"></a>**Node** — Satu mesin (fisik atau virtual) dalam cluster, misalnya worker node di Kubernetes. Jangan tertukar dengan Node.js, runtime JavaScript.

- Lihat juga: [Cluster](#cluster), [Pod](#pod)

<a id="normalisasi"></a>**Normalisasi** — Proses merancang tabel database untuk mengurangi duplikasi dan anomali update, mengikuti bentuk normal (1NF, 2NF, 3NF). Denormalisasi adalah kebalikannya, kadang dilakukan sengaja demi performa baca.

- Lihat juga: [Database](#database), [Foreign key](#foreign-key)

<a id="nosql"></a>**NoSQL** — Kelompok database non-relasional seperti key-value (Redis), document (MongoDB), column-family, dan graph. Skemanya lebih fleksibel dan mudah di-scale horizontal, dengan trade-off pada JOIN dan transaksi.

- Lihat juga: [Database](#database), [CAP theorem](#cap-theorem), [Redis](#redis)

<a id="nsubstitute"></a>**NSubstitute** — Library test double yang ringkas dan fluent untuk .NET (`Substitute.For<T>()`, `.Returns(...)`, `.Received(1)`) guna membuat stub maupun memverifikasi interaksi mock pada interface tanpa konfigurasi setup yang bertele-tele.

- Lihat juga: [Mock](#mock), [Stub](#stub), [Test double](#test-double), [xUnit](#xunit)

<a id="nuget"></a>**NuGet** — Package manager resmi ekosistem .NET yang mendistribusikan library terkompilasi berformat `.nupkg`, mengelola pemulihan paket lewat `dotnet restore`, serta mendukung penguncian versi terpusat via Central Package Management.

- Lihat juga: [Package manager](#package-manager), [Central Package Management](#central-package-management), [csproj](#csproj)

<a id="null"></a>**NULL** — Penanda nilai yang tidak diketahui atau belum ada di SQL, berbeda dari nol dan string kosong.

- Lihat juga: [SQL](#sql), [Null safety](#null-safety), [F06: Model relasional dan ERD](../00-fondasi/F06-database-relasional-dan-sql/README.md#model-relasional-dan-erd)

<a id="null-safety"></a>**Null safety** — Fitur bahasa dan tool untuk mencegah error akibat nilai `null` (`NullReferenceException`, `NullPointerException`, `Cannot read properties of undefined`) sejak saat compile.

- Di tiga bahasa: C#: nullable reference types (`string?`); Java: `Optional` dan annotation JSpecify (`@Nullable`, `@NullMarked`) yang dipakai Spring Framework 7; TypeScript: `strictNullChecks`.
- Lihat juga: [Generic](#generic), [Type inference](#type-inference)

<a id="nullable-reference-types"></a>**Nullable reference types** — Fitur compiler C# (`<Nullable>enable</Nullable>`) yang membedakan reference non-nullable (`string`) dari yang boleh null (`string?`), menghasilkan warning atau error compile time via analisis aliran kontrol dan atribut seperti `[NotNullWhen(true)]` sebelum terjadi `NullReferenceException` di runtime.

- Lihat juga: [Null safety](#null-safety), [Nullish coalescing](#nullish-coalescing), [JSpecify](#jspecify)

<a id="nullish-coalescing"></a>**Nullish coalescing** — Operator untuk memberi nilai fallback hanya ketika sisi kiri bernilai null (atau `undefined` di JavaScript/TypeScript), tanpa menganggap angka `0`, `false`, atau string kosong sebagai kosong.

- Di dua bahasa: C#: `??` dan `??=`; TypeScript: `??` dan `??=` (berbeda dari `||` yang memeriksa truthy/falsy).
- Lihat juga: [Optional chaining](#optional-chaining), [Null safety](#null-safety)

---

## O

<a id="oauth-2-0"></a>**OAuth 2.0** — Framework otorisasi standar yang memungkinkan aplikasi mendapatkan akses terbatas ke resource atas nama pengguna atau atas nama dirinya sendiri (client credentials), tanpa mengetahui password pengguna.

- Lihat juga: [OIDC](#oidc), [Access token](#access-token), [Refresh token](#refresh-token)

<a id="object"></a>**Object** — Instance konkret dari sebuah class yang punya state dan perilaku sendiri. Di JavaScript, object juga bisa dibuat langsung dengan literal `{ ... }` tanpa class.

- Lihat juga: [Class](#class), [OOP](#oop)

<a id="object-initializer"></a>**Object initializer** — Sintaks C# untuk langsung mengisi property maupun field yang bersifat `public`, `init`, atau `required` sesudah memanggil constructor di dalam kurung kurawal, misalnya `new PesananHeader { Nomor = "PO-1", Pemesan = "Gudang" }`. Memudahkan konstruksi DTO maupun konfigurasi dengan lebih deskriptif.

- Lihat juga: [Object](#object), [Property](#property), [Constructor](#constructor)

<a id="impedance-mismatch"></a>**Object-relational impedance mismatch** — Kesenjangan struktural antara model object di memori (inheritance, relasi referensi object, encapsulation) dan model tabel relasional (baris, kolom datar, foreign key, set-based SQL) yang menjadi alasan utama ORM ada sekaligus sumber trade-off performanya.

- Lihat juga: [ORM](#orm), [Entity](#entity), [N+1 query](#n-plus-1)

<a id="object-storage"></a>**Object storage** — Penyimpanan file dalam bentuk object (data + metadata) yang diakses lewat API HTTP, seperti Amazon S3, Azure Blob Storage, dan Google Cloud Storage. Untuk lokal, materi ini memakai SeaweedFS (API S3) dan Azurite (Azure Blob Storage); alasan memilih SeaweedFS ada di [infra/README.md](../infra/README.md#object-storage-s3-kenapa-seaweedfs-bukan-minio).

- Lihat juga: [Signed URL](#signed-url)

<a id="observability"></a>**Observability** — Kemampuan memahami apa yang terjadi di dalam sistem dari data yang dihasilkannya, terutama tiga pilar: log, metric, dan trace.

- Di tiga framework: ASP.NET Core: OpenTelemetry .NET dan Aspire Dashboard; Spring Boot: Micrometer (Observation API), Actuator, dan OpenTelemetry; NestJS: OpenTelemetry Node SDK dan Pino.
- Lihat juga: [OpenTelemetry](#opentelemetry), [Metric](#metric), [Distributed tracing](#distributed-tracing), [Logging](#logging)

<a id="observable"></a>**Observable** — Aliran nilai (stream) lazy dari RxJS yang baru mengeksekusi sumber datanya saat ada yang berlangganan (`subscribe`). Di NestJS, `CallHandler.handle()` pada interceptor mengembalikan `Observable` sehingga interceptor dapat mengamati atau mengubah hasil dan error setelah handler selesai.

- Lihat juga: [RxJS](#rxjs), [Interceptor](#interceptor), [Observer](#observer)

<a id="observer"></a>**Observer** — Behavioral design pattern bertipe satu-ke-banyak di mana subjek penerbit menerbitkan notifikasi ke daftar subscriber/listener saat suatu event terjadi tanpa perlu mengenal implementasi konkret masing-masing penerima.

- Lihat juga: [Design pattern](#design-pattern), [Pub/sub](#pub-sub), [Event](#event)

<a id="offset"></a>**Offset** — Di Kafka, nomor urut message dalam sebuah partition. Consumer menyimpan offset terakhir yang sudah diproses agar bisa melanjutkan dari sana. (Untuk arti di pagination, lihat [Pagination](#pagination).)

- Lihat juga: [Partition](#partition), [Consumer group](#consumer-group)

<a id="offset-pagination"></a>**Offset pagination** — Teknik memecah daftar hasil memakai nomor halaman atau posisi awal dan jumlah batas (`LIMIT/OFFSET`), ergonomis untuk loncat ke halaman acak dan UI bernomor namun melambat di halaman dalam karena database memindai lalu membuang baris sebelumnya.

- Lihat juga: [Pagination](#pagination), [Keyset pagination](#keyset-pagination), [Cursor pagination](#cursor-pagination)

<a id="oidc"></a>**OIDC** (OpenID Connect) — Lapisan identitas di atas OAuth 2.0 yang menambahkan ID token, sehingga aplikasi tahu siapa pengguna yang login. Dipakai untuk SSO dengan penyedia identitas seperti Keycloak dan Microsoft Entra ID.

- Lihat juga: [OAuth 2.0](#oauth-2-0), [SSO](#sso), [Authentication](#authentication)

<a id="oop"></a>**OOP** (pemrograman berorientasi objek) — Paradigma pemrograman yang menyusun program dari object yang menggabungkan data dan perilaku. Empat pilarnya: encapsulation, abstraction, inheritance, dan polymorphism.

- Lihat juga: [Class](#class), [Encapsulation](#encapsulation), [Inheritance](#inheritance), [Polymorphism](#polymorphism)

<a id="open-session-in-view"></a>**Open Session in View** (OSIV) — Pola yang mempertahankan [persistence context](#persistence-context) terbuka selama seluruh request, sehingga relasi lazy masih bisa dimuat saat response disusun. Spring Boot mengaktifkannya secara default di aplikasi web; biayanya query tersembunyi di luar transaksi service dan koneksi yang bisa tertahan lebih lama.

- Di tiga framework: ASP.NET Core: tidak ada padanannya; Spring Boot: `spring.jpa.open-in-view`; NestJS: tidak ada di Prisma.
- Lihat juga: [Persistence context](#persistence-context), [Lazy loading](#lazy-loading), [Connection pooling](#connection-pooling)

<a id="openapi"></a>**OpenAPI** (dulu dikenal sebagai Swagger) — Spesifikasi standar untuk mendeskripsikan REST API dalam JSON atau YAML. Dokumen OpenAPI bisa dipakai untuk dokumentasi interaktif, generate client, dan contract test.

- Di tiga framework: ASP.NET Core: `Microsoft.AspNetCore.OpenApi` (`AddOpenApi()`) dengan UI Scalar; Spring Boot: springdoc-openapi dengan Swagger UI; NestJS: `@nestjs/swagger`.
- Lihat juga: [API](#api), [REST](#rest)

<a id="opentelemetry"></a>**OpenTelemetry** (OTel) — Standar terbuka dan kumpulan SDK untuk menghasilkan dan mengirim trace, metric, dan log secara vendor-neutral. Data dikirim ke backend seperti Prometheus, Tempo, atau Loki, sering lewat OpenTelemetry Collector.

- Lihat juga: [Observability](#observability), [Distributed tracing](#distributed-tracing)

<a id="atomic-operation"></a>**Operasi atomik** — Operasi yang tidak bisa disela di tengah jalan: pihak lain hanya melihat keadaan sebelum atau sesudahnya.

- Lihat juga: [Race condition](#race-condition), [Lock](#lock), [F01: Langkah 5 · Berbagi memory dan race condition](../00-fondasi/F01-cara-kerja-komputer-dan-program/README.md#langkah-5--berbagi-memory-dan-race-condition)

<a id="optimistic-locking"></a>**Optimistic locking** — Strategi concurrency yang tidak mengunci data saat dibaca, tetapi memeriksa nomor versi saat menyimpan. Kalau versi sudah berubah karena pihak lain, penyimpanan ditolak dan perlu diulang. Cocok bila konflik jarang terjadi.

- Di tiga framework: ASP.NET Core: kolom `rowversion` dengan `[Timestamp]` atau `IsRowVersion()`; Spring Boot: `@Version` di JPA; NestJS: kolom `version` yang dicek manual di klausa `where` Prisma.
- Lihat juga: [Pessimistic locking](#pessimistic-locking), [Concurrency](#concurrency), [ETag](#etag)

<a id="optional"></a>**Optional** — Wrapper container di Java (`java.util.Optional<T>`) yang merepresentasikan nilai kembalian yang boleh kosong atau tidak ada secara eksplisit tanpa mengembalikan `null` langsung. Cocok untuk tipe balik query/pencarian, bukan untuk field class, parameter method, maupun membungkus koleksi kosong.

- Lihat juga: [Null safety](#null-safety), [JSpecify](#jspecify), [Optional chaining](#optional-chaining)

<a id="optional-chaining"></a>**Optional chaining** — Operator untuk mengakses properti atau method pada nilai yang mungkin null (`?.`) dengan aman, langsung mengembalikan null/`undefined` alih-alih melempar exception.

- Di dua bahasa: C#: null-conditional operator `?.`; TypeScript: optional chaining `?.` (di Java biasanya ditangani dengan cek null eksplisit atau `Optional.map()`).
- Lihat juga: [Nullish coalescing](#nullish-coalescing), [Null safety](#null-safety)

<a id="options-pattern"></a>**Options pattern** — Pola yang mengikat bagian konfigurasi ke class bertipe, sehingga konfigurasi bisa divalidasi dan di-inject.

- Di tiga framework: ASP.NET Core: `IOptions<T>`, `IOptionsSnapshot<T>`, `IOptionsMonitor<T>`; Spring Boot: `@ConfigurationProperties`; NestJS: config namespace dengan `registerAs()` di `@nestjs/config`.
- Lihat juga: [Konfigurasi](#configuration)

<a id="origin"></a>**Origin** — Kombinasi skema (`http`/`https`), host, dan port sebuah URL (misalnya `https://erp.jatirekaan.test:443`). Dua URL dianggap same-origin hanya jika ketiga komponennya sama persis. Berbeda dengan origin server pada CDN.

- Lihat juga: [Same-origin policy](#same-origin-policy), [CORS](#cors), [Origin server](#origin-server)

<a id="origin-server"></a>**Origin server** — Server asal konten yang berada di belakang CDN atau cache. Berbeda dari "origin" pada CORS.

- Lihat juga: [CDN](#cdn), [Cache](#cache), [CORS](#cors), [F04: Reverse proxy, load balancer, dan CDN](../00-fondasi/F04-cara-kerja-internet-dan-web/README.md#reverse-proxy-load-balancer-dan-cdn)

<a id="orm"></a>**ORM** (Object-Relational Mapper) — Library yang memetakan tabel database ke object di kode, sehingga Anda bisa membaca dan menulis data tanpa menulis SQL secara manual. Praktis, tetapi Anda tetap perlu memahami SQL yang dihasilkannya.

- Di tiga framework: ASP.NET Core: Entity Framework Core (`DbContext`); Spring Boot: Spring Data JPA dengan Hibernate; NestJS: Prisma (TypeORM sebagai pembanding).
- Lihat juga: [Entity](#entity), [Migration](#migration), [N+1 query](#n-plus-1), [Change tracking](#change-tracking)

<a id="outbox-pattern"></a>**Outbox pattern** — Pola untuk menerbitkan event secara andal: event disimpan ke tabel outbox dalam transaksi yang sama dengan perubahan data, lalu proses terpisah mengirimnya ke message broker. Mencegah kondisi "data tersimpan tetapi event hilang" atau sebaliknya.

- Lihat juga: [CDC](#cdc), [Message broker](#message-broker), [Idempotent consumer](#idempotent-consumer)

<a id="overflow"></a>**Overflow** — Keadaan ketika hasil perhitungan melampaui kapasitas tempat penyimpanannya.

- Lihat juga: [Bit dan byte](#bit-byte), [F01: Biner dan heksadesimal](../00-fondasi/F01-cara-kerja-komputer-dan-program/README.md#biner-dan-heksadesimal)

<a id="owasp"></a>**OWASP** (Open Worldwide Application Security Project) — Komunitas nirlaba yang menerbitkan panduan keamanan aplikasi, termasuk OWASP Top 10 (risiko aplikasi web) dan OWASP API Security Top 10.

- Lihat juga: [SQL injection](#sql-injection), [Mass assignment](#mass-assignment), [CSRF](#csrf)

<a id="owned-type"></a>**Owned type dan complex type** — Cara memetakan [value object](#value-object) (seperti `Money` atau `Address`) tanpa identitas tabel sendiri agar kolomnya melekat pada tabel pemilik (`OwnsOne`/`OwnsMany` atau `ComplexProperty` di EF Core, `@Embeddable`/`@Embedded` di JPA). Di EF Core 10, `ComplexProperty` sudah mendukung properti nullable di table splitting maupun `ComplexCollection` ke kolom JSON (`.ToJson()`), namun tetap tidak mendukung navigasi ke entity lain atau tabel anak relasional non-JSON seperti `OwnsOne`/`OwnsMany`.

- Di dua framework: ASP.NET Core: `OwnsOne` dan `ComplexProperty` di EF Core; Spring Boot: `@Embeddable` dan `@Embedded` (atau `@AttributeOverride`) di JPA.
- Lihat juga: [Value object](#value-object), [Entity](#entity), [Fluent API](#fluent-api)

---

## P

<a id="package"></a>**Package** — Pengelompokan namespace dan direktori sumber di Java untuk mengorganisasi class sekaligus mengendalikan batas visibilitas default (package-private) antar class dalam satu modul tanpa kata kunci `public`.

- Lihat juga: [Access modifier](#access-modifier), [Module](#module), [Namespace](#namespace)

<a id="package-by-feature"></a>**Package-by-feature** — Gaya penataan folder/package aplikasi berdasarkan fitur atau kapabilitas bisnis (misalnya `product/`, `account/`, `booking/`) dibandingkan memisahkan semua controller, service, dan repository di folder teknis terpisah (`package-by-layer`). Memudahkan enkapsulasi batas modul dengan visibilitas package-private maupun migrasi menuju modular monolith.

- Lihat juga: [Package](#package), [Layered architecture](#layered-architecture), [Modular monolith](#modular-monolith)

<a id="package-json"></a>**package.json** — Berkas manifest JSON utama pada setiap proyek Node.js dan TypeScript yang mendefinisikan nama paket, versi semver, `"type": "module"`, titik masuk `"exports"`, daftar `scripts`, serta `dependencies` dan `devDependencies`.

- Lihat juga: [pnpm](#pnpm), [Lockfile](#lockfile), [Semantic versioning](#semantic-versioning)

<a id="package-manager"></a>**Package manager** — Tool untuk mengunduh, memasang, dan memperbarui library beserta versinya.

- Di tiga framework: ASP.NET Core: NuGet; Spring Boot: Maven (repository Maven Central); NestJS: pnpm (atau npm) dengan registry npm.
- Lihat juga: [Dependency](#dependency), [Lockfile](#lockfile), [Semantic versioning](#semantic-versioning)

<a id="pagination"></a>**Pagination** — Membagi hasil yang besar menjadi halaman-halaman. Offset pagination (`?page=3&size=20`) sederhana tetapi lambat dan tidak stabil pada data besar; cursor pagination (`?after=<cursor>`) memakai penanda posisi terakhir dan lebih efisien.

- Di tiga framework: ASP.NET Core: `Skip()`/`Take()` di EF Core; Spring Boot: `Pageable` dan `Page`/`Slice` di Spring Data; NestJS: `skip`/`take` atau `cursor` di Prisma.
- Lihat juga: [REST](#rest), [Index](#index)

<a id="parameter-properties"></a>**Parameter properties** — Shorthand TypeScript pada constructor seperti `constructor(private readonly svc: Service)` untuk langsung mendeklarasikan field sekaligus mengisinya. Nyaman dipakai pada build berbasis compiler TypeScript/SWC seperti NestJS CLI, namun tidak lolos pada mode `erasableSyntaxOnly` (type stripping Node.js native) yang mewajibkan deklarasi field eksplisit.

- Lihat juga: [Primary constructor](#primary-constructor), [Type stripping](#type-stripping), [Field](#field)

<a id="parameterized-query"></a>**Parameterized query** — Query SQL (termasuk di Dapper, `JdbcClient`, atau `$queryRaw` Prisma) yang mengirim nilai input user sebagai parameter bind terpisah dari struktur perintah SQL, bukan menggabungkan string mentah. Driver database tidak pernah menafsirkan nilai parameter sebagai sintaks SQL, sehingga mencegah [SQL injection](#sql-injection) dan memungkinkan database memakai ulang [query plan](#query-plan).

- Lihat juga: [SQL injection](#sql-injection), [Dapper](#dapper), [JdbcClient](#jdbcclient)

<a id="partition"></a>**Partition** — Pembagian sebuah topic Kafka menjadi beberapa log terurut. Urutan message hanya dijamin di dalam satu partition, dan jumlah partition membatasi paralelisme consumer.

- Lihat juga: [Topic](#topic), [Consumer group](#consumer-group), [Offset](#offset)

<a id="partition-key"></a>**Partition key** — Bagian key yang menentukan ke partisi dan server mana sebuah data ditempatkan.

- Lihat juga: [NoSQL](#nosql), [Scalability](#scalability), [F07: Empat jenis utama](../00-fondasi/F07-nosql-dan-caching/README.md#empat-jenis-utama)

<a id="pass-by-value"></a>**Pass-by-value dan pass-by-reference** — Mekanisme pengiriman argumen ke method: pass-by-value menyalin nilai (termasuk salinan alamat referensi objek di Java), sedangkan pass-by-reference (`ref`/`out`/`in` di C#) meneruskan akses langsung ke variabel asli pemanggil.

- Lihat juga: [Value type dan reference type](#value-type), [Stack](#stack)

<a id="path-env"></a>**PATH** — Environment variable berisi daftar folder yang diperiksa berurutan saat shell mencari sebuah perintah.

- Lihat juga: [Environment variable](#environment-variable), [Shell](#shell), [F02: PATH: dari mana perintah ditemukan](../00-fondasi/F02-terminal-dan-lingkungan-kerja/README.md#path-dari-mana-perintah-ditemukan)

<a id="path-absolute-relative"></a>**Path absolut dan relatif** — Alamat file atau folder. Path absolut ditulis lengkap dari akar; path relatif dihitung dari working directory.

- Lihat juga: [Working directory](#working-directory), [F02: Path absolut dan relatif](../00-fondasi/F02-terminal-dan-lingkungan-kerja/README.md#path-absolut-dan-relatif)

<a id="pattern-matching"></a>**Pattern matching** — Fitur bahasa untuk memeriksa bentuk atau tipe data sekaligus mengambil isinya, misalnya `switch` yang mencocokkan tipe dan nilai property.

- Di tiga bahasa: C#: switch expression dengan type, property, dan list pattern; Java: pattern matching for `switch` dan record pattern; TypeScript: narrowing pada discriminated union.
- Lihat juga: [Discriminated union](#discriminated-union), [Sealed](#sealed), [Record](#record)

<a id="payload"></a>**Payload** — Isi utama sebuah request, response, message, atau token, di luar metadata seperti header.

- Lihat juga: [Header](#header), [JSON](#json)

<a id="peer-dependency"></a>**Peer dependency** — Dependency package Node.js yang harus disediakan oleh project pemakai, agar library dan aplikasi memakai instalasi yang sama.

- Lihat juga: [Dependency](#dependency), [pnpm](#pnpm)

<a id="persistence-context"></a>**Persistence context** — Area kerja sekaligus first-level cache milik satu [EntityManager](#entity-manager) yang melacak instance [entity](#entity) yang dimuat atau disimpan (lazimnya selama satu transaksi), menjamin satu instance per identitas entity, dan menerapkan perubahan lewat [dirty checking](#dirty-checking) saat flush.

- Di tiga framework: ASP.NET Core: `ChangeTracker` milik `DbContext`; Spring Boot: persistence context JPA; NestJS: Prisma tidak punya padanannya.
- Lihat juga: [EntityManager](#entity-manager), [Dirty checking](#dirty-checking), [Unit of work](#unit-of-work)

<a id="pessimistic-locking"></a>**Pessimistic locking** — Strategi concurrency yang langsung mengunci baris saat dibaca agar pihak lain menunggu sampai transaksi selesai. Aman untuk data yang sering diperebutkan (misalnya saldo), tetapi mengurangi throughput dan berisiko deadlock.

- Di tiga framework: ASP.NET Core: SQL mentah dengan hint `UPDLOCK` di SQL Server; Spring Boot: `@Lock(LockModeType.PESSIMISTIC_WRITE)` (menghasilkan `SELECT ... FOR UPDATE`); NestJS: `SELECT ... FOR UPDATE` lewat `$queryRaw` di dalam `$transaction`.
- Lihat juga: [Optimistic locking](#optimistic-locking), [Lock](#lock), [Deadlock](#deadlock)

<a id="phantom-dependency"></a>**Phantom dependency** — Kondisi pada package manager yang meratakan `node_modules`, di mana kode dapat meng-import paket yang tidak tercantum di `package.json` proyek sendiri dan berisiko gagal saat paket induk berubah. pnpm mencegahnya lewat struktur `node_modules` terisolasi.

- Lihat juga: [Dependency](#dependency), [Package manager](#package-manager), [Lockfile](#lockfile)

<a id="pid-1"></a>**PID 1** — Process utama di dalam container; container hidup selama process ini hidup.

- Lihat juga: [Container](#container), [Signal](#signal), [Graceful shutdown](#graceful-shutdown), [F08: Lifecycle container](../00-fondasi/F08-docker-dasar/README.md#lifecycle-container)

<a id="pino"></a>**Pino** — Library logger untuk Node.js yang menulis log sebagai JSON, satu object per baris. Di NestJS sering dipasang lewat `nestjs-pino`.

- Di tiga framework: ASP.NET Core: Serilog; Spring Boot: Logback dengan structured logging; NestJS: Pino lewat `nestjs-pino`.
- Lihat juga: [Structured logging](#structured-logging), [Logging](#logging), [Log level](#log-level)

<a id="pipe"></a>**Pipe** — Komponen NestJS yang mengubah atau memvalidasi argumen sebelum sampai ke handler, misalnya `ParseIntPipe` atau pipe validasi berbasis schema.

- Lihat juga: [Validation](#validation), [Request pipeline](#request-pipeline), [Pipe (shell)](#pipe-shell)

<a id="pipeline"></a>**Pipeline** — Rangkaian tahap yang dijalankan berurutan. Dua konteks utama: CI/CD pipeline (build, test, deploy) dan request pipeline di framework web.

- Lihat juga: [CI/CD](#ci-cd), [Request pipeline](#request-pipeline)

<a id="pipe-shell"></a>**Pipe (shell)** — Operator `|` yang mengirim keluaran satu perintah menjadi masukan perintah berikutnya. Berbeda dari Pipe di NestJS.

- Lihat juga: [Shell](#shell), [Pipe](#pipe), [F02: Pipe: merangkai perintah](../00-fondasi/F02-terminal-dan-lingkungan-kerja/README.md#pipe-merangkai-perintah)

<a id="piramida-test"></a>**Piramida test** — Model strategi pengujian yang menyeimbangkan proporsi test otomatis: pondasi terbesar berupa unit test yang cepat dan murah, lapisan tengah integration test memakai database atau HTTP client nyata secukupnya, dan puncak kecil berupa end-to-end test untuk alur bisnis paling kritis.

- Lihat juga: [Unit test](#unit-test), [Integration test](#integration-test), [Contract test](#contract-test)

<a id="pnpm"></a>**pnpm** — Package manager Node.js yang menyimpan setiap versi paket satu kali di content-addressable store global dan menyusun `node_modules` via hardlink serta symlink non-datar agar instalasi hemat disk, cepat, bebas dari phantom dependency, serta siap mengelola monorepo via `pnpm-workspace.yaml`.

- Lihat juga: [package.json](#package-json), [Phantom dependency](#phantom-dependency), [Lockfile](#lockfile), [Monorepo](#monorepo)

<a id="pod"></a>**Pod** — Unit terkecil yang di-deploy di Kubernetes, berisi satu atau beberapa container yang berbagi jaringan dan storage.

- Lihat juga: [Kubernetes](#kubernetes), [Deployment](#deployment)

<a id="pointcut"></a>**Pointcut** — Dalam AOP, ekspresi yang memilih method mana yang dikenai advice, misalnya semua method dengan annotation tertentu.

- Lihat juga: [Aspect](#aspect), [Advice](#advice)

<a id="policy"></a>**Policy** — Aturan otorisasi bernama yang menggabungkan beberapa syarat, misalnya "CanApprovePurchaseOrder" yang mensyaratkan role tertentu dan batas nominal.

- Di tiga framework: ASP.NET Core: `AddAuthorization(o => o.AddPolicy(...))` dan `[Authorize(Policy = "...")]`; Spring Boot: ekspresi `@PreAuthorize` atau bean `AuthorizationManager`; NestJS: guard yang membaca metadata atau aturan CASL.
- Lihat juga: [Authorization](#authorization), [ABAC](#abac)

<a id="polymorphism"></a>**Polymorphism** — Kemampuan memperlakukan object dari class berbeda lewat tipe yang sama (class induk atau interface), dan masing-masing menjalankan perilakunya sendiri.

- Lihat juga: [Inheritance](#inheritance), [Interface](#interface), [OOP](#oop)

<a id="pom-xml"></a>**pom.xml** — Berkas konfigurasi Project Object Model berformat XML yang menjadi pusat kendali build Maven: deklarasi koordinat GAV (`groupId`, `artifactId`, `version`), pewarisan `<parent>`, daftar `<modules>`, `<dependencies>`, serta konfigurasi `<plugins>`.

- Lihat juga: [Maven](#maven), [Dependency scope](#dependency-scope), [Maven Wrapper](#maven-wrapper)

<a id="port"></a>**Port** — Angka 16 bit yang membedakan program atau layanan di satu alamat IP.

- Lihat juga: [IP address](#ip-address), [TCP dan UDP](#tcp-udp), [Port publishing](#port-publishing), [F04: Port: memilih program di sebuah komputer](../00-fondasi/F04-cara-kerja-internet-dan-web/README.md#port-memilih-program-di-sebuah-komputer)

<a id="port-publishing"></a>**Port publishing** — Penerusan port di host ke port di dalam container.

- Lihat juga: [Port](#port), [Container](#container), [F08: Network dan port](../00-fondasi/F08-docker-dasar/README.md#network-dan-port)

<a id="preflight-request"></a>**Preflight request** — Request `OPTIONS` yang dikirim browser sebelum request lintas origin (cross-origin) tertentu untuk menanyakan apakah method dan header yang akan dipakai diizinkan server.

- Di tiga framework: ASP.NET Core: dijawab middleware CORS; Spring Boot: dijawab `CorsFilter`, dukungan CORS Spring MVC, atau Spring Security; NestJS: dijawab `app.enableCors()`.
- Lihat juga: [CORS](#cors), [Same-origin policy](#same-origin-policy), [Header](#header)

<a id="primary-constructor"></a>**Primary constructor** — Sintaks C# 12+ untuk menuliskan parameter constructor langsung pada deklarasi nama class atau struct, misalnya `class GudangCabang(string kode, int kapasitas)`. Parameter tersedia di seluruh body class dan sering dipakai untuk dependency injection di ASP.NET Core.

- Lihat juga: [Constructor](#constructor), [Parameter properties](#parameter-properties), [Dependency injection](#dependency-injection)

<a id="primary-key"></a>**Primary key** — Kolom atau gabungan kolom yang secara unik mengidentifikasi setiap baris dalam tabel.

- Lihat juga: [Foreign key](#foreign-key), [Index](#index)

<a id="prisma"></a>**Prisma** — Tooling akses data TypeScript berbasis file schema deklaratif `schema.prisma` dan generator client bertipe statis. Sejak Prisma 7 konfigurasinya ada di `prisma.config.ts`, generator-nya `prisma-client`, dan koneksinya lewat [driver adapter](#driver-adapter) seperti `@prisma/adapter-pg`. Query dikompilasi modul WebAssembly di client, tanpa binary query engine Rust terpisah.

- Lihat juga: [ORM](#orm), [Prisma Migrate](#prisma-migrate), [Driver adapter](#driver-adapter), [TypeORM](#typeorm)

<a id="prisma-migrate"></a>**Prisma Migrate** — Tool [migration](#migration) bawaan Prisma yang menyusun file SQL terversi di folder `prisma/migrations/`, menerapkannya lewat `prisma migrate dev` (development) atau `prisma migrate deploy` (staging dan production), dan mencatat riwayat di tabel `_prisma_migrations`.

- Lihat juga: [Prisma](#prisma), [Migration](#migration), [Shadow database](#shadow-database)

<a id="private-field"></a>**Private field (#private)** — Fitur standar ECMAScript di JavaScript/TypeScript menggunakan awalan `#` (seperti `#saldoSen`) yang menjaga field tersembunyi sungguhan di level runtime dari akses luar maupun refleksi `Object.keys()`. Berbeda dengan keyword `private` TypeScript yang hanya dicek saat compile lalu terhapus di JavaScript.

- Lihat juga: [Encapsulation](#encapsulation), [Access modifier](#access-modifier), [Type stripping](#type-stripping)

<a id="probe"></a>**Probe** — Pemeriksaan yang dijalankan Kubernetes terhadap container. Liveness probe menentukan apakah container perlu di-restart; readiness probe menentukan apakah container siap menerima traffic; startup probe memberi waktu untuk aplikasi yang lambat start.

- Lihat juga: [Health check](#health-check), [Kubernetes](#kubernetes)

<a id="problem-details"></a>**Problem Details** — Format standar respons error HTTP dalam JSON (RFC 9457) dengan field seperti `type`, `title`, `status`, `detail`, dan `instance`.

- Di tiga framework: ASP.NET Core: `ProblemDetails` dan `AddProblemDetails()`; Spring Boot: `ProblemDetail`; NestJS: tidak ada bawaan, dibuat lewat exception filter global.
- Lihat juga: [Exception handling global](#exception-handling-global), [HTTP status code](#http-status-code)

<a id="process"></a>**Process** — Program yang sedang berjalan, dengan ruang memory dan environment variable sendiri.

- Lihat juga: [Thread](#thread), [Exit code](#exit-code), [Environment variable](#environment-variable), [F01: Process, thread, dan memory](../00-fondasi/F01-cara-kerja-komputer-dan-program/README.md#process-thread-dan-memory)

<a id="producer"></a>**Producer** — Komponen yang mengirim message ke queue atau topic.

- Lihat juga: [Consumer](#consumer), [Message broker](#message-broker)

<a id="profile"></a>**Profile** — Mekanisme Spring untuk mengaktifkan konfigurasi dan bean tertentu per environment, misalnya `dev` atau `prod`, lewat `spring.profiles.active` dan annotation `@Profile`.

- Di tiga framework: ASP.NET Core: environment (`ASPNETCORE_ENVIRONMENT`); Spring Boot: profile; NestJS: file `.env` per environment.
- Lihat juga: [Environment](#environment), [Konfigurasi](#configuration)

<a id="projection"></a>**Projection** — (1) Mengambil hanya kolom yang dibutuhkan langsung ke DTO, bukan seluruh entity. (2) Dalam event sourcing, read model yang dibangun dari urutan event.

- Di tiga framework: ASP.NET Core: `Select()` ke DTO di EF Core; Spring Boot: interface atau record projection di Spring Data; NestJS: opsi `select` di Prisma.
- Lihat juga: [N+1 query](#n-plus-1), [Read model](#read-model), [Event sourcing](#event-sourcing)

<a id="promise"></a>**Promise** — Object JavaScript yang mewakili hasil operasi asynchronous yang mungkin belum selesai. Promise bisa berhasil (resolved) atau gagal (rejected), dan ditunggu dengan `await` atau `.then()`.

- Di tiga bahasa: C#: `Task<T>`; Java: `CompletableFuture<T>`; TypeScript: `Promise<T>`.
- Lihat juga: [async/await](#async-await), [Event loop](#event-loop)

<a id="property"></a>**Property** — Member class yang terlihat seperti field tetapi aksesnya bisa dikendalikan dengan getter dan setter. C# punya property sebagai fitur bahasa (`public string Name { get; init; }`); Java memakai konvensi method `getName()`/`setName()` atau record.

- Lihat juga: [Encapsulation](#encapsulation), [Class](#class)

<a id="protocol-buffers"></a>**Protocol Buffers** (protobuf) — Format serialization biner dari Google dengan skema yang didefinisikan di file `.proto`. Dipakai oleh gRPC dan menghasilkan kode client/server untuk banyak bahasa.

- Lihat juga: [gRPC](#grpc), [Serialization](#serialization)

<a id="prototype-pollution"></a>**Prototype pollution** — Celah keamanan dan bug logika di JavaScript/TypeScript ketika input pengguna yang memakai key seperti `__proto__`, `constructor`, atau `toString` menimpa atau berbenturan dengan properti prototype object. Mengganti dictionary object polos `{}` dengan `Map` atau memeriksa `Object.hasOwn()` mencegah celah ini.

- Lihat juga: [Map](#map), [Structural typing](#structural-typing)

<a id="provider"></a>**Provider** — Di NestJS, apa pun yang bisa di-inject oleh DI container: service, repository, factory, atau nilai. Biasanya class dengan `@Injectable()`, atau custom provider dengan `useClass`, `useValue`, `useFactory`, dan `useExisting`.

- Di tiga framework: ASP.NET Core: service terdaftar di `IServiceCollection`; Spring Boot: bean; NestJS: provider.
- Lihat juga: [Dependency injection](#dependency-injection), [Module](#module), [Injection token](#injection-token)

<a id="proxy"></a>**Proxy** — Structural design pattern berupa object perantara yang mengimplementasikan interface sama atau mewarisi (subclass, seperti CGLIB di Spring Boot) object asli untuk mengontrol akses, menambah logging/transaksi secara transparan, caching, atau lazy loading—dipakai luas oleh AOP proxy di Spring Boot dan `Proxy` JavaScript.

- Lihat juga: [Design pattern](#design-pattern), [Decorator](#decorator), [Adapter](#adapter), [CGLIB](#cglib)

<a id="public-private-key"></a>**Public key dan private key** — Pasangan key pada kriptografi asimetris; public key boleh disebar, private key dirahasiakan.

- Lihat juga: [Encryption](#encryption), [Signature](#signature), [Sertifikat TLS](#tls-certificate), [F09: Encryption asimetris dan signature: sepasang key](../00-fondasi/F09-dasar-keamanan-aplikasi-web/README.md#encryption-asimetris-dan-signature-sepasang-key)

<a id="pub-sub"></a>**Pub/sub** (publish-subscribe) — Pola messaging di mana publisher mengirim message ke topic, dan semua subscriber topic itu menerima salinannya. Berbeda dengan queue, di mana setiap message diproses oleh satu consumer saja.

- Lihat juga: [Queue](#queue), [Topic](#topic), [Event](#event)

<a id="pull-request"></a>**Pull request** (PR) — Permintaan untuk menggabungkan perubahan dari satu branch ke branch lain, sekaligus tempat code review dan menjalankan pemeriksaan CI. (Di domain ERP, "PR" juga berarti purchase requisition; lihat [tabel domain](#istilah-domain-dan-regulasi-indonesia).)

- Lihat juga: [Branch](#branch), [CI/CD](#ci-cd)

<a id="pure-function"></a>**Pure function** — Function yang selalu mengembalikan hasil yang sama untuk argumen masukan yang sama serta tidak menimbulkan efek samping ke luar (tidak mengubah state global, file, maupun database).

- Lihat juga: [Immutability](#immutability), [Unit test](#unit-test)

---

## Q

<a id="qualifier"></a>**Qualifier** — Anotasi Spring (`@Qualifier("namaBean")`) untuk memilih satu bean spesifik ketika terdapat lebih dari satu implementasi interface yang sama di `ApplicationContext`, menghindari `NoUniqueBeanDefinitionException`.

- Di tiga framework: ASP.NET Core: `[FromKeyedServices]` (`keyed services`); Spring Boot: `@Qualifier` dan `@Primary`; NestJS: `injection token`.
- Lihat juga: [Keyed services](#keyed-services), [Injection token](#injection-token), [Bean](#bean)

<a id="query"></a>**Query** — Perintah untuk mengambil (atau dalam arti luas, memanipulasi) data dari database, misalnya `SELECT` di SQL. Dalam CQRS, query berarti operasi baca yang tidak mengubah state.

- Lihat juga: [SQL](#sql), [CQRS](#cqrs), [Query plan](#query-plan)

<a id="query-plan"></a>**Query plan** (execution plan) — Rencana langkah yang dipilih database untuk menjalankan sebuah query, misalnya memakai index atau memindai seluruh tabel. Dilihat dengan `EXPLAIN`/`EXPLAIN ANALYZE` di PostgreSQL atau execution plan di SQL Server.

- Lihat juga: [Index](#index), [Query](#query)

<a id="queue"></a>**Queue** — Antrean message di mana setiap message diambil dan diproses oleh satu consumer, umumnya sesuai urutan masuk. Dipakai untuk membagi beban kerja dan menunda pekerjaan berat.

- Lihat juga: [Message broker](#message-broker), [Pub/sub](#pub-sub), [Dead-letter queue](#dlq), [Background job](#background-job)

<a id="quic"></a>**QUIC** — Protokol transport di atas UDP dengan keandalan per stream dan TLS 1.3 terintegrasi; dasar HTTP/3.

- Lihat juga: [TCP dan UDP](#tcp-udp), [HTTP](#http), [TLS](#tls), [F04: HTTP/1.1, HTTP/2, dan HTTP/3](../00-fondasi/F04-cara-kerja-internet-dan-web/README.md#http11-http2-dan-http3)

---

## R

<a id="race-condition"></a>**Race condition** — Bug yang terjadi karena hasil program bergantung pada urutan eksekusi beberapa thread atau request yang bersamaan. Contoh klasik: dua penarikan bersamaan sama-sama melihat saldo cukup, lalu saldo menjadi negatif.

- Lihat juga: [Concurrency](#concurrency), [Lock](#lock), [Optimistic locking](#optimistic-locking)

<a id="rag"></a>**RAG** (Retrieval-Augmented Generation) — Teknik menjawab pertanyaan dengan LLM setelah lebih dulu mengambil dokumen yang relevan (biasanya lewat vector search) dan menyertakannya di prompt. Jawaban jadi berdasar data Anda sendiri dan lebih mudah diverifikasi.

- Lihat juga: [Embedding](#embedding), [Vector search](#vector-search), [LLM](#llm)

<a id="ram"></a>**RAM** (Random Access Memory) — Memory kerja yang cepat, tempat program dan data yang sedang berjalan; isinya hilang saat komputer mati. Berbeda dari storage (SSD atau hard disk) yang menyimpan data secara permanen.

- Lihat juga: [CPU](#cpu), [Heap](#heap), [Stack](#stack), [F01: CPU, RAM, storage, dan sistem operasi](../00-fondasi/F01-cara-kerja-komputer-dan-program/README.md#cpu-ram-storage-dan-sistem-operasi)

<a id="rate-limiting"></a>**Rate limiting** — Membatasi jumlah request dari satu client dalam periode tertentu untuk melindungi sistem dari penyalahgunaan dan lonjakan beban. Request yang melebihi batas biasanya dijawab `429 Too Many Requests`.

- Di tiga framework: ASP.NET Core: middleware bawaan `AddRateLimiter()`; Spring Boot: Bucket4j (tidak ada bawaan); NestJS: `@nestjs/throttler`.
- Lihat juga: [API gateway](#api-gateway), [OWASP](#owasp)

<a id="raw-string-literal"></a>**Raw string literal** — String literal di C# 11+ berpembatas minimal tiga tanda kutip (`"""..."""` atau `$$"""..."""`) yang mendukung konten multi-baris berisi tanda kutip, JSON, atau SQL tanpa escaping backslash berulang serta otomatis memangkas indentasi bersama penutup.

- Lihat juga: [Text block](#text-block)

<a id="rbac"></a>**RBAC** (Role-Based Access Control) — Model otorisasi yang memberi izin berdasarkan role, misalnya `Admin`, `Teller`, atau `Supervisor`. Sederhana dan umum, tetapi kurang fleksibel untuk aturan yang bergantung pada data.

- Di tiga framework: ASP.NET Core: `[Authorize(Roles = "...")]`; Spring Boot: `hasRole()` di `authorizeHttpRequests` atau `@PreAuthorize`; NestJS: guard dengan decorator `@Roles()` buatan sendiri.
- Lihat juga: [ABAC](#abac), [Authorization](#authorization)

<a id="reactive-programming"></a>**Reactive programming** — Gaya pemrograman berbasis aliran data asynchronous dengan dukungan backpressure. Di Spring diwujudkan oleh Project Reactor (`Mono`, `Flux`) dan Spring WebFlux.

- Lihat juga: [Backpressure](#backpressure), [Virtual threads](#virtual-threads)

<a id="read-model"></a>**Read model** — Representasi data yang dioptimalkan khusus untuk dibaca (misalnya tabel ringkasan atau dokumen yang sudah didenormalisasi), terpisah dari model untuk menulis.

- Lihat juga: [CQRS](#cqrs), [Projection](#projection)

<a id="readonly"></a>**readonly** — Modifier atau pembatas tipe agar property, field, array (`readonly T[]`), atau collection tidak dapat dimutasi ulang setelah diinisialisasi. Di TypeScript pemeriksaan `readonly` dan `as const` berlangsung di compile time dan dihapus saat build ke JavaScript.

- Lihat juga: [Immutability](#immutability), [Immutable collection](#immutable-collection), [Type stripping](#type-stripping)

<a id="rebase"></a>**Rebase** — Memutar ulang commit sebuah branch di atas commit lain, menghasilkan commit baru dan riwayat lurus.

- Lihat juga: [Merge](#merge), [Commit](#commit), [Branch](#branch), [F03: Rebase: memindahkan pijakan commit](../00-fondasi/F03-git-dan-github/README.md#rebase-memindahkan-pijakan-commit)

<a id="record"></a>**Record** — Tipe ringkas untuk data immutable yang otomatis punya constructor, equality berdasarkan nilai, dan representasi teks. Cocok untuk DTO dan value object.

- Di tiga bahasa: C#: `record`/`record struct`; Java: `record`; TypeScript: tidak ada keyword padanannya, biasanya `interface`/`type` dengan `readonly`. (Utility type `Record<K, V>` di TypeScript adalah hal yang berbeda: tipe object berbentuk dictionary.)
- Lihat juga: [Immutability](#immutability), [DTO](#dto), [Value object](#value-object)

<a id="record-pattern"></a>**Record pattern** — Bentuk pattern matching di Java 21+ (`case Transfer(var kode, Uang(var nilai, _))`) yang membongkar komponen `record` sekaligus mengikat nilainya langsung di dalam kondisi `instanceof` maupun `switch`.

- Lihat juga: [Record](#record), [Pattern matching](#pattern-matching), [Unnamed variable](#unnamed-variable)

<a id="redis"></a>**Redis** — Database in-memory berbasis key-value yang sangat cepat, dipakai untuk cache, session, rate limiting, distributed lock, dan sebagai backend queue (misalnya BullMQ).

- Lihat juga: [Cache](#cache), [NoSQL](#nosql), [TTL](#ttl)

<a id="redos"></a>**ReDoS** (Regular Expression Denial of Service) — Kerentanan ketika pola regex dengan nested quantifier menyebabkan mesin pencocok backtracking mencoba kombinasi eksponensial pada input nakal sehingga CPU thread penuh dan aplikasi lumpuh. Dicegah dengan pola sederhana tanpa nested quantifier serta pembatasan `matchTimeout` di .NET.

- Lihat juga: [Regex](#regex), [Timeout](#timeout)

<a id="refactoring"></a>**Refactoring** — Mengubah struktur kode tanpa mengubah perilakunya, agar lebih mudah dibaca dan diubah. Aman dilakukan bila ada test yang memastikan perilaku tidak berubah.

- Lihat juga: [TDD](#tdd), [Unit test](#unit-test)

<a id="reflector"></a>**Reflector** — Helper NestJS untuk membuat dan membaca metadata yang ditempel decorator pada class atau method.

- Di tiga framework: ASP.NET Core: `Endpoint.Metadata`; Spring Boot: pembacaan annotation lewat reflection; NestJS: `Reflector`.
- Lihat juga: [Custom decorator](#custom-decorator), [ExecutionContext](#execution-context)

<a id="reflog"></a>**Reflog** — Catatan lokal setiap perpindahan HEAD dan branch, berguna untuk menemukan kembali commit.

- Lihat juga: [HEAD](#head), [Commit](#commit), [F03: Langkah 3 · Merge dibandingkan rebase](../00-fondasi/F03-git-dan-github/README.md#langkah-3--merge-dibandingkan-rebase)

<a id="refresh-token"></a>**Refresh token** — Token berumur panjang yang hanya dipakai untuk meminta access token baru. Praktik yang dianjurkan adalah rotasi: setiap refresh token hanya bisa dipakai sekali, dan pemakaian ulang dianggap tanda pencurian.

- Lihat juga: [Access token](#access-token), [OAuth 2.0](#oauth-2-0)

<a id="regex"></a>**Regex** (Regular Expression) — Bahasa pola teks untuk memvalidasi format (seperti kode faktur `^INV-\d{6}-\d{4}$`), mengekstrak grup bagian tertentu, atau mengganti pola string. Di kode produksi wajib di-compile sekali atau memakai `[GeneratedRegex]` dan mewaspadai risiko ReDoS.

- Di tiga bahasa: C#: `Regex` / `[GeneratedRegex]`; Java: `Pattern` dan `Matcher`; TypeScript: literal `/pola/` dan `RegExp`.
- Lihat juga: [ReDoS](#redos), [StringBuilder](#stringbuilder)

<a id="registry"></a>**Registry** — Tempat menyimpan dan mendistribusikan artefak, terutama container image (Docker Hub, GitHub Container Registry/GHCR), tetapi juga paket (registry npm, NuGet.org).

- Lihat juga: [Image](#image), [Package manager](#package-manager)

<a id="recursion"></a>**Rekursi** (recursion) — Teknik fungsi atau method memanggil dirinya sendiri secara bertahap menuju kondisi henti (base case) untuk mengolah struktur bertingkat, wajib dilengkapi batas kedalaman agar aman dari luapan call stack.

- Lihat juga: [Call stack](#call-stack), [Overflow](#overflow)

<a id="relaxed-binding"></a>**Relaxed binding** — Fitur Spring Boot yang mencocokkan berbagai gaya penamaan kunci konfigurasi (kebab-case `max-daily-limit`, camelCase `maxDailyLimit`, maupun uppercase env `MAX_DAILY_LIMIT`) ke property yang sama pada `@ConfigurationProperties`.

- Lihat juga: [ConfigurationProperties](#configuration-properties), [Environment variable](#environment-variable)

<a id="remote"></a>**Remote** — Repository Git lain yang terhubung dengan repository lokal, biasanya di server; nama default-nya `origin`.

- Lihat juga: [Repository](#repository), [Branch](#branch), [F03: Remote: fetch, pull, dan push](../00-fondasi/F03-git-dan-github/README.md#remote-fetch-pull-dan-push)

<a id="repl"></a>**REPL** (Read-Eval-Print Loop) — Mode eksekusi interaktif baris perintah yang langsung membaca ekspresi, mengevaluasinya, lalu mencetak hasilnya secara seketika (misalnya `jshell` di Java dan `node` tanpa argumen di Node.js).

- Lihat juga: [JShell](#jshell), [CLI](#cli)

<a id="replica"></a>**Replica** — Salinan data di server lain untuk ketahanan dan kapasitas. Pada asynchronous replication, penulisan dijawab tanpa menunggu replica, sehingga replica bisa tertinggal.

- Lihat juga: [Eventual consistency](#eventual-consistency), [Network partition](#network-partition), [F07: Sistem terdistribusi dan replikasi](../00-fondasi/F07-nosql-dan-caching/README.md#sistem-terdistribusi-dan-replikasi)

<a id="repository"></a><a id="repository-pattern"></a>**Repository** (repository pattern) — (1) Pola yang menyediakan akses data seolah-olah collection object domain, menyembunyikan detail query. (2) Repository Git, tempat kode dan riwayatnya disimpan.

- Di tiga framework: ASP.NET Core: `DbSet<T>` di EF Core sudah berperilaku mirip repository, atau class repository buatan sendiri; Spring Boot: interface `JpaRepository`; NestJS: class repository yang membungkus Prisma Client, atau `Repository<T>` TypeORM.
- Lihat juga: [ORM](#orm), [Unit of work](#unit-of-work), [Aggregate](#aggregate), [Data Mapper](#data-mapper)

<a id="representation"></a>**Representasi** — Bentuk data sebuah resource yang dikirim lewat jaringan, biasanya dokumen JSON.

- Lihat juga: [Resource](#resource), [Serialization](#serialization), [Content negotiation](#content-negotiation), [F05: Resource, representasi, dan REST](../00-fondasi/F05-desain-rest-api/README.md#resource-representasi-dan-rest)

<a id="request-pipeline"></a>**Request pipeline** — Urutan komponen yang dilewati sebuah request sejak masuk hingga response keluar. Memahami urutannya penting agar autentikasi, logging, dan penanganan error berjalan di tempat yang benar.

- Di tiga framework: ASP.NET Core: middleware lalu endpoint/action filter; Spring Boot: Servlet filter (termasuk Spring Security), lalu `HandlerInterceptor`, lalu controller; NestJS: middleware → guard → interceptor → pipe → handler → interceptor → exception filter.
- Lihat juga: [Middleware](#middleware), [Guard](#guard), [Interceptor](#interceptor), [Pipe](#pipe)

<a id="resilience"></a>**Resilience** — Kemampuan sistem tetap berfungsi (mungkin dengan kemampuan terbatas) saat dependency gagal atau lambat, lewat pola seperti retry, timeout, circuit breaker, dan fallback.

- Di tiga framework: ASP.NET Core: `Microsoft.Extensions.Http.Resilience` (Polly); Spring Boot: Resilience4j serta `@Retryable` dan `@ConcurrencyLimit` di Spring Framework 7; NestJS: cockatiel.
- Lihat juga: [Retry](#retry), [Circuit breaker](#circuit-breaker), [Timeout](#timeout)

<a id="resolver"></a>**Resolver** — Function atau method di server GraphQL yang mengambil data untuk sebuah field.

- Di tiga framework: ASP.NET Core: class query/resolver di Hot Chocolate; Spring Boot: method `@QueryMapping`/`@SchemaMapping`; NestJS: class `@Resolver()` dengan `@Query()`/`@ResolveField()`.
- Lihat juga: [GraphQL](#graphql), [DataLoader](#dataloader)

<a id="resource"></a>**Resource** — Sesuatu yang bisa diberi alamat di API, misalnya satu produk atau daftar pesanan.

- Lihat juga: [URI](#uri), [REST](#rest), [Representasi](#representation), [F05: Resource, representasi, dan REST](../00-fondasi/F05-desain-rest-api/README.md#resource-representasi-dan-rest)

<a id="responseentity"></a>**ResponseEntity** — Wrapper HTTP generik milik Spring MVC/WebFlux (`ResponseEntity<T>`) untuk mengendalikan secara presisi status code (`201 Created`, `204 No Content`), HTTP header kustom (`Location`, `ETag`), dan body JSON dari metode `@RestController`.

- Lihat juga: [REST](#rest), [Controller](#controller), [TypedResults](#typedresults)

<a id="rest"></a>**REST** (Representational State Transfer) — Gaya arsitektur API yang memodelkan data sebagai resource dengan URI, dimanipulasi lewat HTTP method standar, dan bersifat stateless.

- Lihat juga: [API](#api), [HTTP method](#http-method), [Endpoint](#endpoint), [OpenAPI](#openapi)

<a id="result-pattern"></a>**Result pattern** — Pola mengembalikan object yang berisi hasil sukses atau error (bukan melempar exception) untuk kegagalan yang memang diharapkan, seperti validasi bisnis gagal. Exception tetap dipakai untuk kondisi yang benar-benar tidak terduga.

- Lihat juga: [Exception](#exception), [Discriminated union](#discriminated-union)

<a id="retry"></a>**Retry** — Mengulang operasi yang gagal karena gangguan sementara (transient fault), misalnya timeout jaringan atau deadlock. Retry hanya aman untuk operasi yang idempotent.

- Lihat juga: [Backoff](#backoff), [Idempotency](#idempotency), [Resilience](#resilience)

<a id="reverse-proxy"></a>**Reverse proxy** — Server di depan aplikasi yang menerima request dari client dan meneruskannya ke aplikasi, sering sekaligus menangani TLS, kompresi, dan load balancing. Contoh: Nginx, YARP, Traefik.

- Lihat juga: [Load balancer](#load-balancer), [API gateway](#api-gateway), [Ingress](#ingress)

<a id="rfc-9457"></a>**RFC 9457** — Standar IETF terbaru (memperbarui RFC 7807) untuk format JSON terstruktur error HTTP bertipe media `application/problem+json` dengan properti standar `type`, `title`, `status`, `detail`, `instance`, serta field ekstensi seperti `errors` dan `traceId`.

- Lihat juga: [Problem Details](#problem-details), [IExceptionHandler](#iexceptionhandler), [ControllerAdvice](#controller-advice)

<a id="rollback"></a>**Rollback** — (1) Membatalkan semua perubahan dalam transaksi database. (2) Mengembalikan deployment ke versi sebelumnya saat versi baru bermasalah.

- Lihat juga: [Transaksi](#transaksi), [Deployment](#deployment)

<a id="rolling-update"></a>**Rolling update** — Strategi deployment yang mengganti instance lama dengan instance baru sedikit demi sedikit, sehingga layanan tetap tersedia. Ini strategi default `Deployment` di Kubernetes.

- Lihat juga: [Blue-green deployment](#blue-green-deployment), [Zero-downtime deployment](#zero-downtime-deployment)

<a id="roslyn"></a>**Roslyn** — Platform compiler resmi .NET yang membaca source code C#, memeriksa sintaks dan tipe statis, lalu mengompilasinya menjadi IL di dalam assembly `.dll`.

- Lihat juga: [IL](#il), [CLR](#clr), [Compiler](#compiler)

<a id="rounding-mode"></a>**RoundingMode** — Enum strategi pembulatan eksplisit pada `BigDecimal` di Java (`RoundingMode.HALF_UP`, `RoundingMode.HALF_EVEN`, `RoundingMode.CEILING`, dan seterusnya). Wajib diberikan secara sadar pada `setScale` dan `divide` agar tidak muncul `ArithmeticException: Non-terminating decimal expansion`.

- Lihat juga: [BigDecimal](#bigdecimal), [MidpointRounding](#midpoint-rounding)

<a id="route"></a>**Route** (routing) — Aturan yang memetakan URL dan HTTP method ke handler tertentu.

- Di tiga framework: ASP.NET Core: `[Route]`/`[HttpGet]` atau `app.MapGet()`; Spring Boot: `@RequestMapping`/`@GetMapping`; NestJS: `@Controller('path')` dengan `@Get()`.
- Lihat juga: [Endpoint](#endpoint), [Controller](#controller)

<a id="route-group"></a>**Route group** — Fitur Minimal API ASP.NET Core (`MapGroup("/api/v{version:apiVersion}/...")`) untuk mengelompokkan prefix URL, endpoint filter, otorisasi, dan konfigurasi OpenAPI/API versioning bersama bagi sekumpulan endpoint terkait.

- Lihat juga: [Route](#route), [Minimal APIs](#minimal-apis), [API versioning](#api-versioning)

<a id="row-level-security"></a>**Row-Level Security** (RLS) — Fitur PostgreSQL (dan SQL Server) untuk membatasi baris mana yang bisa dibaca atau diubah sebuah sesi database berdasarkan policy. Di SaaS multi-tenant, RLS menjadi lapisan pertahanan agar data tenant tidak bocor walaupun ada query yang lupa difilter.

- Lihat juga: [Multi-tenancy](#multi-tenancy), [Data scoping](#data-scoping)

<a id="runtime"></a>**Runtime** — Lingkungan yang menjalankan program dan menyediakan layanan seperti manajemen memory, JIT, dan library standar: CLR untuk .NET, JVM untuk Java, dan Node.js (dengan engine V8) untuk JavaScript/TypeScript.

- Lihat juga: [JIT](#jit), [Garbage collection](#garbage-collection), [Bytecode](#bytecode)

<a id="rxjs"></a>**RxJS** (Reactive Extensions for JavaScript) — Library pemrograman reaktif berbasis `Observable` dan operator komposisional (`tap`, `map`, `catchError`) yang dipakai secara internal oleh pipeline interceptor NestJS.

- Lihat juga: [Observable](#observable), [Interceptor](#interceptor)

<a id="ryujit"></a>**RyuJIT** — JIT compiler resmi pada .NET runtime (CLR) yang menerjemahkan Intermediate Language (IL) menjadi instruksi mesin CPU target saat method dijalankan.

- Lihat juga: [JIT](#jit), [CLR](#clr), [IL](#il)

---

## S

<a id="safe-method"></a>**Safe method** — HTTP method yang semantiknya hanya membaca, sehingga client tidak meminta perubahan state: `GET`, `HEAD`, `OPTIONS`, `TRACE`.

- Lihat juga: [HTTP method](#http-method), [Idempotency](#idempotency), [F05: Method: safe dan idempotent](../00-fondasi/F05-desain-rest-api/README.md#method-safe-dan-idempotent)

<a id="saga"></a>**Saga** — Pola untuk menjalankan proses bisnis yang melintasi beberapa service tanpa transaksi terdistribusi: rangkaian transaksi lokal, masing-masing dengan langkah kompensasi bila langkah berikutnya gagal. Bisa diatur terpusat (orchestration) atau lewat event antar-service (choreography).

- Lihat juga: [Microservices](#microservices), [Eventual consistency](#eventual-consistency)

<a id="salt"></a>**Salt** — Nilai acak unik per password yang disimpan bersama hash; salt bukan rahasia. Secret tambahan yang disimpan terpisah dari database disebut pepper.

- Lihat juga: [Hashing](#hashing), [Argon2id](#argon2id), [F09: Password: hashing yang sengaja lambat](../00-fondasi/F09-dasar-keamanan-aplikasi-web/README.md#password-hashing-yang-sengaja-lambat)

<a id="same-origin-policy"></a>**Same-origin policy** — Aturan keamanan browser yang membatasi JavaScript dari satu origin (scheme, host, port) membaca data dari origin lain. CORS melonggarkannya secara terkendali.

- Lihat juga: [CORS](#cors), [Preflight request](#preflight-request)

<a id="sargable"></a>**SARGable** (Search Argument-able) — Sifat predikat `WHERE` SQL yang dapat memanfaatkan [index](#index) lewat [index scan](#index-scan)/seek karena kolom target tidak dibungkus fungsi atau operasi aritmetika (misalnya memakai rentang `created_at >= $1 AND created_at < $2` daripada `DATE_TRUNC('month', created_at) = ...`, atau pola `LIKE 'abc%'` ber-prefix konstan daripada `LIKE '%abc%'`).

- Lihat juga: [Index](#index), [Index scan](#index-scan), [Composite index](#composite-index)

<a id="satisfies"></a>**Satisfies** — Operator TypeScript (`ekspresi satisfies Tipe`) yang memverifikasi bahwa nilai cocok dengan tipe target tanpa memperlebar tipe literal spesifik yang sudah disimpulkan compiler (berbeda dari anotasi `: Tipe`).

- Lihat juga: [Type inference](#type-inference), [Type narrowing](#type-narrowing)

<a id="sbom"></a>**SBOM** (Software Bill of Materials) — Daftar lengkap komponen dan dependency (beserta versinya) yang menyusun sebuah software, dalam format standar seperti SPDX atau CycloneDX. Dipakai untuk melacak kerentanan dan lisensi.

- Lihat juga: [Supply chain security](#supply-chain-security)

<a id="scalability"></a>**Scalability** — Kemampuan sistem menangani beban yang bertambah. Vertical scaling menambah kapasitas satu mesin; horizontal scaling menambah jumlah instance, dan mensyaratkan aplikasi yang stateless.

- Lihat juga: [Stateless](#stateless), [HPA](#hpa), [Load balancer](#load-balancer)

<a id="scalar-ui"></a>**Scalar UI** — Tampilan dokumentasi API interaktif modern yang membaca dokumen spesifikasi OpenAPI (di ASP.NET Core melalui paket `Scalar.AspNetCore` bersama `Microsoft.AspNetCore.OpenApi`), menyediakan pengujian request langsung dan contoh kode klien tanpa perlu boilerplate Swagger klasik.

- Lihat juga: [OpenAPI](#openapi), [Swagger UI](#swagger-ui)

<a id="scheduler"></a>**Scheduler** — Komponen yang menjalankan pekerjaan pada waktu atau interval tertentu. Di cluster dengan banyak instance, perlu dipastikan job tidak berjalan ganda (misalnya dengan ShedLock di Spring).

- Lihat juga: [Cron expression](#cron-expression), [Background job](#background-job)

<a id="schema"></a>**Schema** — Definisi struktur data. Di database: tabel, kolom, tipe, dan constraint (di PostgreSQL dan SQL Server, schema juga berarti namespace pengelompok tabel). Di API dan validasi: bentuk data yang diharapkan, misalnya schema Zod atau JSON Schema.

- Lihat juga: [Migration](#migration), [Validation](#validation), [Standard Schema](#standard-schema), [Schema drift](#schema-drift)

<a id="schema-drift"></a>**Schema drift** — Keadaan ketika struktur database yang sebenarnya berbeda dari riwayat migration atau definisi schema, misalnya karena kolom ditambah manual atau dua tool berbagi satu schema.

- Di tiga framework: ASP.NET Core: `dotnet ef migrations add` membandingkan model dengan [model snapshot](#model-snapshot), bukan dengan database, sehingga tidak mendeteksinya; Spring Boot: `ddl-auto: validate` hanya menangkap sebagian ketidakcocokan mapping, dan `flyway validate` memeriksa riwayat serta checksum, bukan isi database; NestJS: `prisma migrate status` tidak mendeteksinya, pakai `prisma migrate diff` (yang tidak membandingkan `CHECK` constraint).
- Lihat juga: [Schema](#schema), [Migration](#migration), [Shadow database](#shadow-database)

<a id="scope"></a>**Scope** — Wilayah keterlihatan dan masa hidup sebuah variabel atau fungsi di dalam blok kode, fungsi, class, maupun module.

- Lihat juga: [Closure](#closure), [Hoisting](#hoisting)

<a id="scopedvalue"></a>**ScopedValue** — Fitur standar Java 25 (`java.lang.ScopedValue`, JEP 506) yang menggantikan `ThreadLocal` mutable untuk membagikan data immutable terikat cakupan blok secara aman bagi jutaan virtual thread tanpa kebocoran memori pool.

- Lihat juga: [Virtual threads](#virtual-threads), [Structured concurrency](#structured-concurrency), [AsyncLocalStorage](#asynclocalstorage)

<a id="sdk"></a>**SDK** (Software Development Kit) — Paket lengkap berisi compiler, runtime, library standar, dan utilitas CLI untuk membangun serta menjalankan aplikasi di suatu platform, misalnya .NET SDK atau JDK.

- Lihat juga: [Runtime](#runtime), [CLI](#cli), [Build tool](#build-tool)

<a id="sealed"></a>**Sealed** — Penanda bahwa sebuah class tidak boleh diturunkan (C# `sealed`), atau hanya boleh diturunkan oleh class yang disebutkan secara eksplisit (Java `sealed ... permits`). Di Java, sealed hierarchy memungkinkan `switch` yang exhaustive.

- Lihat juga: [Pattern matching](#pattern-matching), [Inheritance](#inheritance)

<a id="secret-management"></a>**Secret management** — Praktik menyimpan dan mendistribusikan secret (password, API key, private key) dengan aman, di luar kode dan repository, lengkap dengan kontrol akses dan rotasi.

- Di tiga framework: ASP.NET Core: User Secrets saat development, Azure Key Vault di production; Spring Boot: environment variable, AWS Secrets Manager, atau HashiCorp Vault; NestJS: file `.env` lokal (tidak di-commit), GCP Secret Manager di production.
- Lihat juga: [Konfigurasi](#configuration), [Encryption](#encryption)

<a id="security-header"></a>**Security header** — Header response yang memperkuat keamanan di browser, seperti `Strict-Transport-Security`, `Content-Security-Policy`, dan `X-Content-Type-Options`.

- Di tiga framework: ASP.NET Core: middleware buatan sendiri atau library; Spring Boot: konfigurasi `headers()` di Spring Security; NestJS: helmet.
- Lihat juga: [HSTS](#hsts), [CORS](#cors)

<a id="seeding"></a>**Seeding** — Pengisian data awal atau data referensi (seperti daftar gudang, peran default, atau kalender libur) ke database. Idealnya deterministik dan idempoten, sehingga aman diulang dan memberi aplikasi serta test kondisi awal yang konsisten.

- Di tiga framework: ASP.NET Core: `UseSeeding` dan `UseAsyncSeeding` pada EF Core 9+ (atau `HasData` untuk data statis); Spring Boot: repeatable migration Flyway (`R__seed_dev.sql`); NestJS: script seed TypeScript dengan `upsert`, didaftarkan di `prisma.config.ts`.
- Lihat juga: [Migration](#migration), [Idempotency](#idempotency), [DbContext](#dbcontext)

<a id="self-invocation"></a>**Self-invocation** — Pemanggilan method dari method lain di object yang sama. Pada AOP berbasis proxy, panggilan ini melewati proxy sehingga advice, `@Async`, atau `@Transactional` tidak berlaku.

- Lihat juga: [Proxy](#proxy), [AOP](#aop)

<a id="semantic-versioning"></a>**Semantic versioning** (semver) — Konvensi nomor versi `MAJOR.MINOR.PATCH`: MAJOR naik untuk perubahan yang tidak kompatibel, MINOR untuk fitur baru yang kompatibel, PATCH untuk perbaikan bug.

- Lihat juga: [Package manager](#package-manager), [Backward compatibility](#backward-compatibility)

<a id="sentinel-value"></a>**Sentinel value** — Nilai khusus yang dipakai sebagai penanda keadaan, bukan sebagai data. Di EF Core, sentinel menandai property "belum diisi": bila property yang kolomnya punya default di database masih bernilai sentinel, kolom itu tidak ikut dikirim di `INSERT` sehingga database yang mengisinya. Sentinel umumnya sama dengan nilai default CLR (`0` untuk `int`) dan dapat diubah dengan `HasSentinel`.

- Lihat juga: [Fluent API](#fluent-api), [DbContext](#dbcontext)

<a id="sequenced-collections"></a>**Sequenced collection** — Hierarki interface standar sejak Java 21 (`SequencedCollection`, `SequencedSet`, dan `SequencedMap`) untuk collection yang memiliki urutan encounter terdefinisi. Menyediakan method seragam seperti `getFirst()`, `getLast()`, `reversed()`, dan `firstEntry()`.

- Lihat juga: [Collection](#collection), [LinkedHashMap](#linkedhashmap), [List](#list)

<a id="sequential-scan"></a>**Sequential scan** — Cara database membaca data dengan menelusuri seluruh baris tabel.

- Lihat juga: [Index](#index), [Query plan](#query-plan), [F06: Index](../00-fondasi/F06-database-relasional-dan-sql/README.md#index)

<a id="serialization"></a>**Serialization** — Mengubah object menjadi format yang bisa disimpan atau dikirim (JSON, XML, biner). Kebalikannya disebut deserialization.

- Di tiga framework: ASP.NET Core: System.Text.Json; Spring Boot: Jackson 3; NestJS: `JSON.stringify`/`JSON.parse`, dengan interceptor atau schema untuk membentuk response.
- Lihat juga: [JSON](#json), [DTO](#dto), [Protocol Buffers](#protocol-buffers)

<a id="serilog"></a>**Serilog** — Library structured logging open source untuk .NET (lisensi Apache-2.0) yang bisa dipasang di balik `ILogger`, dengan sink, enricher, dan format output JSON.

- Di tiga framework: ASP.NET Core: `Serilog.AspNetCore`; Spring Boot: Logback atau Log4j2 di balik SLF4J; NestJS: Pino atau Winston.
- Lihat juga: [Structured logging](#structured-logging), [Sink (logging)](#log-sink)

<a id="tls-certificate"></a>**Sertifikat TLS** (TLS certificate) — Dokumen digital yang mengikat nama domain ke public key dan ditandatangani penerbitnya.

- Lihat juga: [TLS](#tls), [Certificate authority](#certificate-authority), [Chain of trust](#chain-of-trust), [F04: HTTPS, TLS, dan sertifikat](../00-fondasi/F04-cara-kerja-internet-dan-web/README.md#https-tls-dan-sertifikat)

<a id="serverless"></a>**Serverless** — Model cloud di mana Anda hanya men-deploy kode atau container, sementara platform mengurus server, scaling (termasuk ke nol), dan penagihan per pemakaian. Contoh: AWS Lambda, Cloud Run, Azure Container Apps.

- Lihat juga: [Cold start](#cold-start), [Scalability](#scalability)

<a id="sse"></a>**Server-Sent Events** (SSE) — Mekanisme HTTP standar di mana server terus mengirim event satu arah ke client melalui satu koneksi yang tetap terbuka. Lebih sederhana daripada WebSocket bila client hanya perlu menerima.

- Di tiga framework: ASP.NET Core: `TypedResults.ServerSentEvents()` (.NET 10); Spring Boot: `SseEmitter` atau `Flux` di WebFlux; NestJS: decorator `@Sse()`.
- Lihat juga: [WebSocket](#websocket)

<a id="service-discovery"></a>**Service discovery** — Mekanisme agar service bisa menemukan alamat service lain secara dinamis, tanpa alamat yang di-hardcode. Di Kubernetes, DNS internal untuk object `Service` sudah menyediakan ini.

- Di tiga framework: ASP.NET Core: service discovery Aspire; Spring Boot: DNS Kubernetes atau Spring Cloud (Eureka); NestJS: DNS Kubernetes.
- Lihat juga: [Microservices](#microservices), [Kubernetes](#kubernetes)

<a id="service-locator"></a>**Service locator** — Anti-pattern ketika sebuah class meminta dependency-nya langsung ke container (`IServiceProvider.GetRequiredService<T>()` atau `ApplicationContext.getBean(...)`) di tengah method bisnis alih-alih menerima kontrak lewat constructor, sehingga ketergantungan tersembunyi dan unit test jauh lebih rapuh.

- Lihat juga: [Constructor injection](#constructor-injection), [Dependency injection](#dependency-injection), [IoC container](#ioc-container)

<a id="servlet-filter"></a>**Servlet filter** — Komponen standar Jakarta Servlet yang membungkus request HTTP sebelum dan sesudah servlet. Bisa mengubah request atau response, meneruskannya ke rantai berikutnya, atau menghentikannya.

- Di tiga framework: ASP.NET Core: middleware; Spring Boot: bean `Filter`, biasanya turunan `OncePerRequestFilter`; NestJS: middleware.
- Lihat juga: [Middleware](#middleware), [Request pipeline](#request-pipeline), [Chain of Responsibility](#chain-of-responsibility)

<a id="session"></a>**Session** — State login atau data pengguna yang disimpan di server dan dihubungkan ke client lewat cookie berisi session ID. Alternatifnya adalah token yang dibawa client di setiap request.

- Lihat juga: [JWT](#jwt), [CSRF](#csrf), [Stateless](#stateless)

<a id="session-fixation"></a>**Session fixation** — Serangan yang membuat korban memakai session ID yang sudah diketahui penyerang.

- Lihat juga: [Session](#session), [Cookie](#cookie), [F09: Session vs token](../00-fondasi/F09-dasar-keamanan-aplikasi-web/README.md#session-vs-token)

<a id="set"></a>**Set** — Struktur data himpunan yang menjamin tidak ada elemen duplikat di dalamnya dan menyediakan operasi himpunan seperti irisan maupun selisih.

- Di tiga bahasa: C#: `HashSet<T>` dan `SortedSet<T>`; Java: `HashSet<E>`, `LinkedHashSet<E>`, dan `TreeSet<E>`; TypeScript: `Set<T>`.
- Lihat juga: [HashSet](#hashset), [TreeSet](#treeset), [Collection](#collection)

<a id="shadow-database"></a>**Shadow database** — Database sementara yang dipakai [Prisma Migrate](#prisma-migrate) saat `prisma migrate dev` untuk memutar ulang riwayat migration dari nol, mendeteksi [schema drift](#schema-drift), dan menghasilkan SQL migration baru. Dibuat dan dihapus otomatis, atau diarahkan lewat `shadowDatabaseUrl` bila user database tidak boleh membuat database. `migrate deploy` tidak memakainya.

- Lihat juga: [Prisma Migrate](#prisma-migrate), [Migration](#migration), [Schema](#schema)

<a id="shell"></a>**Shell** — Program yang menafsirkan perintah yang diketik lalu menjalankannya, misalnya PowerShell atau bash.

- Lihat juga: [Terminal](#terminal), [CLI](#cli), [F02: Terminal, shell, dan perintah](../00-fondasi/F02-terminal-dan-lingkungan-kerja/README.md#terminal-shell-dan-perintah)

<a id="short-circuit"></a>**Short-circuit evaluation** — Perilaku operator logika (`&&` dan `||`) yang langsung menghentikan evaluasi ekspresi sebelah kanan ketika hasil akhirnya sudah pasti dari sisi kiri, misalnya `user != null && user.isActive()`.

- Lihat juga: [Null safety](#null-safety), [Optional chaining](#optional-chaining)

<a id="pipeline-short-circuit"></a>**Short-circuit (request pipeline)** — Penghentian request di tengah pipeline: middleware atau filter menghasilkan response sendiri tanpa memanggil komponen berikutnya, sehingga handler tidak berjalan. Berbeda dengan short-circuit evaluation pada operator logika.

- Di tiga framework: ASP.NET Core: tidak memanggil `next`, atau mengisi `context.Result` pada action filter; Spring Boot: tidak memanggil `chain.doFilter`, atau `preHandle` mengembalikan `false`; NestJS: tidak memanggil `next()`, guard menolak, atau interceptor tidak memanggil `next.handle()`.
- Lihat juga: [Request pipeline](#request-pipeline), [Middleware](#middleware), [Short-circuit evaluation](#short-circuit)

<a id="signal"></a>**Signal** (SIGTERM, SIGKILL) — Pesan singkat dari sistem operasi ke process; SIGTERM meminta berhenti dengan rapi, SIGKILL mematikan paksa.

- Lihat juga: [PID 1](#pid-1), [Graceful shutdown](#graceful-shutdown), [F08: Lifecycle container](../00-fondasi/F08-docker-dasar/README.md#lifecycle-container)

<a id="signature"></a>**Signature** (tanda tangan digital) — Nilai hasil kriptografi yang membuktikan sebuah pesan berasal dari pengirim yang sah dan tidak diubah. Bisa asimetris (private key menandatangani, public key memverifikasi, misalnya RSA) atau simetris (shared secret, misalnya HMAC). SNAP BI memakai keduanya.

- Lihat juga: [Webhook](#webhook), [JWT](#jwt), [Encryption](#encryption)

<a id="signed-url"></a>**Signed URL** (presigned URL) — URL sementara yang memberi akses terbatas ke sebuah file di object storage tanpa harus membuat file tersebut publik.

- Lihat juga: [Object storage](#object-storage)

<a id="single-flight"></a>**Single-flight** — Teknik menggabungkan permintaan serentak untuk key yang sama menjadi satu pembacaan ke sumber data.

- Lihat juga: [Cache stampede](#cache-stampede), [Cache](#cache), [F07: Latihan](../00-fondasi/F07-nosql-dan-caching/README.md#latihan)

<a id="single-point-of-failure"></a>**Single point of failure** — Satu komponen yang bila mati menghentikan seluruh layanan.

- Lihat juga: [Availability](#availability), [Load balancer](#load-balancer), [F10: Konvensi & best practice production](../00-fondasi/F10-peta-arsitektur-backend/README.md#konvensi--best-practice-production)

<a id="singleton"></a>**Singleton** — (1) Design pattern yang memastikan sebuah class hanya punya satu instance. (2) Lifetime DI di mana satu instance dipakai bersama sepanjang umur aplikasi. Object singleton harus thread-safe dan tidak boleh menyimpan state milik satu request.

- Lihat juga: [Lifetime](#lifetime), [Design pattern](#design-pattern)

<a id="log-sink"></a>**Sink (logging)** — Tujuan tempat kejadian log ditulis, misalnya console, file, atau layanan pengumpul log. Satu logger bisa menulis ke beberapa sink.

- Di tiga framework: ASP.NET Core: sink Serilog atau logging provider; Spring Boot: appender Logback; NestJS: transport Pino atau Winston.
- Lihat juga: [Serilog](#serilog), [Appender](#appender), [Structured logging](#structured-logging), [Logging](#logging)

<a id="operating-system"></a>**Sistem operasi** (operating system, OS) — Program yang mengelola hardware dan membaginya ke program lain.

- Lihat juga: [Kernel](#kernel), [Process](#process), [F01: CPU, RAM, storage, dan sistem operasi](../00-fondasi/F01-cara-kerja-komputer-dan-program/README.md#cpu-ram-storage-dan-sistem-operasi)

<a id="slf4j"></a>**SLF4J** (Simple Logging Facade for Java) — API logging Java yang dipanggil kode aplikasi, terpisah dari implementasi yang menulis log.

- Lihat juga: [Logback](#logback), [Logging](#logging), [MDC](#mdc)

<a id="sli-slo"></a>**SLI dan SLO** (Service Level Indicator / Objective) — SLI adalah ukuran kualitas layanan yang dirasakan pengguna, misalnya persentase request yang sukses di bawah 300 ms. SLO adalah target untuk SLI tersebut, misalnya 99,5% per 30 hari. SLA adalah janji kontraktual yang biasanya lebih longgar daripada SLO.

- Lihat juga: [Observability](#observability), [Metric](#metric)

<a id="snapshot"></a>**Snapshot** — Dalam event sourcing, salinan state pada titik tertentu agar tidak perlu memutar ulang semua event dari awal. Istilah ini juga dipakai untuk snapshot testing dan snapshot isolation di database.

- Lihat juga: [Event sourcing](#event-sourcing)

<a id="soft-delete"></a>**Soft delete** — Menandai data sebagai terhapus (misalnya kolom `deleted_at`) alih-alih menghapusnya secara fisik, agar bisa dipulihkan dan tetap tercatat untuk audit.

- Di tiga framework: ASP.NET Core: global query filter EF Core; Spring Boot: `@SoftDelete` di Hibernate atau filter; NestJS: Prisma Client extension.
- Lihat juga: [Data scoping](#data-scoping), [Audit trail](#audit-trail)

<a id="solid"></a>**SOLID** — Lima prinsip desain berorientasi objek: Single Responsibility, Open/Closed, Liskov Substitution, Interface Segregation, dan Dependency Inversion.

- Lihat juga: [Design pattern](#design-pattern), [Dependency injection](#dependency-injection), [DRY](#dry)

<a id="solution-slnx"></a>**Solution (.slnx)** — Berkas solusi XML modern yang diperkenalkan sejak .NET 9–10 untuk menggantikan format `.sln` lawas berbasis GUID, berisi pengelompokan folder virtual serta daftar jalur relatif ke tiap project `.csproj` dalam satu workspace.

- Lihat juga: [csproj](#csproj), [Central Package Management](#central-package-management), [Build tool](#build-tool)

<a id="source-generator"></a>**Source generator** — Komponen compiler C# yang menghasilkan kode tambahan saat build berdasarkan kode Anda, misalnya implementasi method logging dari attribute `[LoggerMessage]`.

- Di tiga framework: ASP.NET Core: source generator Roslyn; Spring Boot: annotation processor Java sebagai padanan terdekat; NestJS: tidak ada padanan bawaan.
- Lihat juga: [Logging](#logging), [Structured logging](#structured-logging), [Roslyn](#roslyn)

<a id="source-of-truth"></a>**Source of truth** — Tempat penyimpanan yang dianggap benar bila salinan datanya berbeda-beda.

- Lihat juga: [Cache](#cache), [Database](#database), [F10: Database](../00-fondasi/F10-peta-arsitektur-backend/README.md#database)

<a id="split-query"></a>**Split query** — Strategi EF Core (`AsSplitQuery()`) yang memecah satu query LINQ dengan banyak relasi koleksi (`Include`) menjadi beberapa perintah `SELECT` berurutan di database alih-alih satu SQL `JOIN` raksasa yang menghasilkan cartesian explosion (perkalian silang baris). Perlu dikombinasikan dengan sorting deterministik dan transaksi bila butuh konsistensi snapshot antartabel.

- Lihat juga: [Eager loading](#eager-loading), [N+1 query](#n-plus-1), [DbContext](#dbcontext)

<a id="spring-data-jpa"></a>**Spring Data JPA** — Lapisan abstraksi Spring di atas [JPA](#jpa) (lazimnya dengan [Hibernate](#hibernate)) yang membuat implementasi repository dari interface `JpaRepository<T, ID>`: operasi CRUD, [derived query](#derived-query), `@Query`, pagination, dan integrasi transaksi.

- Lihat juga: [JPA](#jpa), [Hibernate](#hibernate), [Starter](#starter)

<a id="spring-initializr"></a>**Spring Initializr** — Generator resmi kerangka project Spring Boot (tersedia di `start.spring.io` maupun terintegrasi di IDE) untuk memilih versi Java, build tool Maven/Gradle, versi Spring Boot, serta starter dependency yang kompatibel sejak awal.

- Lihat juga: [Starter](#starter), [Auto-configuration](#auto-configuration), [Maven](#maven)

<a id="spy"></a>**Spy** — Test double yang membungkus object atau fungsi asli agar tetap mengeksekusi implementasi nyatanya sambil merekam jumlah pemanggilan dan argumen yang masuk (misalnya `vi.spyOn(...)` di Vitest atau `@Spy` di Mockito).

- Lihat juga: [Test double](#test-double), [Mock](#mock), [Fake](#fake), [Stub](#stub)

<a id="sql"></a>**SQL** (Structured Query Language) — Bahasa standar untuk mendefinisikan (DDL) dan memanipulasi (DML) data di database relasional.

- Lihat juga: [Query](#query), [JOIN](#join), [Database](#database)

<a id="sql-injection"></a>**SQL injection** — Serangan dengan menyisipkan potongan SQL lewat input pengguna yang digabung langsung ke query. Dicegah dengan parameterized query; ORM melindungi secara default, tetapi raw SQL tetap harus memakai parameter.

- Di tiga framework: ASP.NET Core: `FromSql()` dengan interpolasi (diubah menjadi parameter), bukan `FromSqlRaw()` dengan penggabungan string; Spring Boot: parameter bernama di `@Query` atau `JdbcClient`; NestJS: tagged template `$queryRaw`, bukan `$queryRawUnsafe`.
- Lihat juga: [OWASP](#owasp), [ORM](#orm)

<a id="sso"></a>**SSO** (Single Sign-On) — Login sekali untuk mengakses banyak aplikasi, biasanya lewat penyedia identitas terpusat dengan protokol OIDC atau SAML.

- Lihat juga: [OIDC](#oidc), [Authentication](#authentication)

<a id="ssrf"></a>**SSRF** (Server-Side Request Forgery) — Serangan yang memancing server membuat request ke alamat pilihan penyerang.

- Lihat juga: [Allowlist](#allowlist), [OWASP](#owasp), [F09: OWASP Top 10:2025](../00-fondasi/F09-dasar-keamanan-aplikasi-web/README.md#owasp-top-102025)

<a id="stack"></a>**Stack** — Area memory per thread yang menyimpan data pemanggilan method (parameter, variabel lokal). Juga nama struktur data LIFO (last in, first out). Dalam percakapan sehari-hari, "stack" juga berarti kumpulan teknologi yang dipakai.

- Lihat juga: [Heap](#heap), [Thread](#thread)

<a id="stack-trace"></a>**Stack trace** — Daftar berurut pemanggilan method (frame) yang sedang aktif pada titik saat exception dilempar atau dibuat. Sangat krusial saat debugging production, tetapi pembuatan stack trace berbiaya CPU mahal sehingga exception tidak cocok dipakai untuk alur kontrol validasi rutin.

- Lihat juga: [Exception](#exception), [Call stack](#call-stack), [Result pattern](#result-pattern)

<a id="staging-area"></a>**Staging area** (index) — Daftar isi untuk commit berikutnya di Git, diisi dengan `git add`.

- Lihat juga: [Working tree](#working-tree), [Commit](#commit), [F03: Tiga area: working tree, staging area, dan riwayat](../00-fondasi/F03-git-dan-github/README.md#tiga-area-working-tree-staging-area-dan-riwayat)

<a id="standard-schema"></a>**Standard Schema** — Spesifikasi interface bersama untuk library validasi TypeScript (seperti Zod, Valibot, dan ArkType), sehingga framework bisa menerima schema dari library mana pun yang mendukungnya. NestJS 12 memakai Standard Schema untuk validasi.

- Lihat juga: [Validation](#validation), [Schema](#schema), [Pipe](#pipe)

<a id="starter"></a>**Starter** — Dependency Spring Boot yang mengemas sekumpulan library dan auto-configuration untuk satu kebutuhan, misalnya `spring-boot-starter-web` atau `spring-boot-starter-data-jpa`.

- Lihat juga: [Auto-configuration](#auto-configuration), [Dependency](#dependency)

<a id="stateless"></a>**Stateless** — Sifat aplikasi yang tidak menyimpan state antar-request di memory instance-nya sendiri; state disimpan di database, cache, atau token. Syarat agar aplikasi bisa di-scale horizontal.

- Lihat juga: [Scalability](#scalability), [12-factor app](#twelve-factor-app), [Session](#session)

<a id="static"></a>**Static** — Modifier untuk menempelkan field, property, atau method ke level class itu sendiri daripada ke masing-masing object instance. Cocok untuk konstanta, helper murni tanpa state, dan factory method seperti `Gudang.BuatStandar()`, tetapi berbahaya bila menyimpan state mutable bersama lintas request.

- Lihat juga: [Class](#class), [Object](#object), [Factory](#factory)

<a id="sticky-session"></a>**Sticky session** — Pengaturan load balancer yang selalu mengarahkan pengguna yang sama ke instance yang sama.

- Lihat juga: [Load balancer](#load-balancer), [Stateless](#stateless), [Session](#session), [F10: Skalabilitas dan stateless](../00-fondasi/F10-peta-arsitektur-backend/README.md#skalabilitas-dan-stateless)

<a id="strangler-fig"></a>**Strangler fig** — Strategi modernisasi legacy secara bertahap: fitur demi fitur dipindahkan ke sistem baru, sementara proxy di depan mengarahkan request ke sistem lama atau baru, sampai sistem lama bisa dimatikan.

- Lihat juga: [Legacy system](#legacy-system), [Anti-corruption layer](#anti-corruption-layer), [Reverse proxy](#reverse-proxy)

<a id="strategy"></a>**Strategy** — Behavioral design pattern yang membungkus keluarga algoritma atau aturan bisnis ke dalam implementasi interface terpisah agar perilakunya mudah dipertukarkan saat runtime tanpa blok `if/else` bertumpuk (memenuhi prinsip Open/Closed SOLID).

- Lihat juga: [Design pattern](#design-pattern), [SOLID](#solid), [Factory](#factory)

<a id="stream"></a>**Stream** — (1) Rangkaian elemen yang diproses secara deklaratif (`map`, `filter`, `collect`), seperti Stream API di Java. (2) Aliran data yang dibaca atau ditulis sepotong demi sepotong, seperti Node.js streams atau `Stream` di .NET, sehingga file besar tidak perlu dimuat utuh ke memory.

- Lihat juga: [LINQ](#linq), [Backpressure](#backpressure), [Deferred execution](#deferred-execution)

<a id="stream-api"></a>**Stream API** — Pipeline fungsional bawaan Java (`java.util.stream.Stream`) untuk menyaring, mentransformasi, mengelompokkan, dan mereduksi sekumpulan data secara deklaratif lewat operasi intermediate malas (lazy) dan operasi terminal (`toList`, `collect`, `reduce`).

- Lihat juga: [Stream](#stream), [Lazy evaluation](#lazy-evaluation), [Stream Gatherers](#stream-gatherers)

<a id="stream-gatherers"></a>**Stream Gatherers** — Fitur standar Java 24–25 (JEP 485) lewat interface `Gatherer` dan kelas utilitas `Gatherers` (`windowFixed`, `windowSliding`, `scan`, `fold`) untuk membangun operasi intermediate kustom di dalam Java Stream API tanpa mematerialisasi koleksi lebih awal.

- Lihat juga: [Stream API](#stream-api), [Lazy evaluation](#lazy-evaluation), [Immutability](#immutability)

<a id="stringbuilder"></a>**StringBuilder** — Buffer karakter mutable untuk menyusun string panjang di dalam loop secara efisien (`O(n)`) alih-alih menggabungkan string immutable berulang kali dengan `+` yang memicu alokasi sampah objek bertumpuk (`O(n^2)`).

- Di tiga bahasa: C#: `System.Text.StringBuilder`; Java: `java.lang.StringBuilder`; TypeScript: mengumpulkan potongan ke array lalu `parts.join('')` atau template literal.
- Lihat juga: [Immutability](#immutability), [Unicode](#unicode)

<a id="strong-consistency"></a>**Strong consistency** — Jaminan bahwa pembacaan setelah penulisan yang berhasil selalu melihat nilai terbaru.

- Lihat juga: [Eventual consistency](#eventual-consistency), [CAP theorem](#cap-theorem), [F07: Eventual consistency](../00-fondasi/F07-nosql-dan-caching/README.md#eventual-consistency)

<a id="struct"></a>**Struct** — Value type di C# (`struct` atau `readonly record struct`) yang disimpan langsung inline di stack, parameter method, atau di dalam elemen array tanpa overhead alokasi heap terpisah dan copy per assignment. Ideal untuk tipe data kecil immutable berukuran ~16 byte ke bawah.

- Lihat juga: [Class](#class), [Record](#record), [Pass-by-value dan pass-by-reference](#pass-by-value)

<a id="structural-typing"></a>**Structural typing** — Sistem tipe TypeScript yang menganggap dua tipe kompatibel bila bentuknya (property dan method) cocok, tanpa perlu deklarasi `implements`. Berbeda dengan C# dan Java yang memakai nominal typing.

- Lihat juga: [Interface](#interface)

<a id="structured-concurrency"></a>**Structured concurrency** — Model konkurensi di mana masa hidup seluruh sub-tugas yang di-fork di dalam suatu blok (`try (var scope = StructuredTaskScope.open())` pada JDK 25 preview JEP 505) selalu dibatasi dan diselesaikan atau dibatalkan sebelum keluar dari blok induknya, mencegah thread yatim (orphan).

- Lihat juga: [Virtual threads](#virtual-threads), [ScopedValue](#scopedvalue), [ExecutorService](#executorservice)

<a id="structured-logging"></a>**Structured logging** — Menulis log sebagai data terstruktur (biasanya JSON) dengan field bernama, bukan kalimat bebas, sehingga mudah dicari dan difilter di tool seperti Loki.

- Di tiga framework: ASP.NET Core: message template `ILogger` dengan Serilog; Spring Boot: dukungan structured logging bawaan (format JSON) sejak Spring Boot 3.4; NestJS: Pino.
- Lihat juga: [Logging](#logging), [Correlation ID](#correlation-id)

<a id="stub"></a>**Stub** — Test double yang hanya mengembalikan jawaban yang sudah ditentukan, tanpa memverifikasi bagaimana ia dipanggil.

- Lihat juga: [Mock](#mock), [Test double](#test-double)

<a id="supply-chain-security"></a>**Supply chain security** — Upaya mengamankan seluruh rantai pembuatan software: dependency, tool build, pipeline CI, dan artefak hasil. Praktiknya antara lain scanning dependency, SBOM, image signing (misalnya cosign), dan lockfile.

- Lihat juga: [SBOM](#sbom), [CI/CD](#ci-cd), [Lockfile](#lockfile)

<a id="swagger-ui"></a>**Swagger UI** — Tampilan web interaktif yang merender spesifikasi OpenAPI (`swagger.json` / `/v3/api-docs` / `/docs-json`) agar developer dapat menelusuri skema endpoint serta mencoba request secara langsung dari browser, lazim dipakai bersama `springdoc-openapi` di Spring Boot maupun `@nestjs/swagger` di NestJS.

- Lihat juga: [OpenAPI](#openapi), [Scalar UI](#scalar-ui)

<a id="switch-expression"></a>**Switch expression** — Bentuk ekspresi percabangan modern (C# 8+ dan Java 14+/21+) yang mengevaluasi langsung menjadi satu nilai, tidak mengalami fall-through antar-cabang, serta diperiksa exhaustiveness oleh compiler.

- Lihat juga: [Pattern matching](#pattern-matching), [Exhaustiveness](#exhaustiveness), [Control flow](#control-flow)

<a id="synchronous"></a>**Synchronous** — Interaksi di mana pemanggil butuh jawaban sebelum bisa melanjutkan alurnya.

- Lihat juga: [Asynchronous](#asynchronous), [Timeout](#timeout), [F10: Sync: bertanya lalu menunggu](../00-fondasi/F10-peta-arsitektur-backend/README.md#sync-bertanya-lalu-menunggu)

---

## T

<a id="tag"></a>**Tag** — (1) Di Git: penunjuk bernama yang menandai satu commit secara tetap, misalnya nomor rilis. (2) Di container: label versi pada image yang bisa dipindahkan penerbitnya ke isi lain.

- Lihat juga: [Digest](#digest), [Image](#image), [Semantic versioning](#semantic-versioning), [F08: Image, layer, dan registry](../00-fondasi/F08-docker-dasar/README.md#image-layer-dan-registry)

<a id="task"></a>**Task** — Objek representasi operasi asynchronous di .NET (`Task` tanpa nilai balik dan `Task<TResult>` dengan nilai balik) yang berjalan non-blocking pada ThreadPool serta dapat ditunggu memakai `await`, dikombinasikan via `Task.WhenAll`/`WhenAny`, atau dibatalkan lewat `CancellationToken`.

- Di tiga bahasa: C#: `Task` / `Task<T>` / `ValueTask<T>`; Java: `CompletableFuture<T>` / `Future<T>`; TypeScript: `Promise<T>`.
- Lihat juga: [async/await](#async-await), [ValueTask](#valuetask), [Promise](#promise), [CompletableFuture](#completablefuture)

<a id="task-decorator"></a>**TaskDecorator** — Interface Spring yang membungkus task sebelum dijalankan executor, misalnya untuk menyalin MDC dari thread pengirim ke thread pelaksana.

- Lihat juga: [MDC](#mdc), [Thread pool](#thread-pool)

<a id="tcp-udp"></a>**TCP dan UDP** — TCP adalah transport berorientasi koneksi yang menyampaikan byte berurutan dan mengirim ulang yang hilang. UDP mengirim datagram tanpa koneksi dan tanpa jaminan sampai atau urutan.

- Lihat juga: [Port](#port), [QUIC](#quic), [HTTP](#http), [F04: TCP dan UDP: cara mengantar data](../00-fondasi/F04-cara-kerja-internet-dan-web/README.md#tcp-dan-udp-cara-mengantar-data)

<a id="tdd"></a>**TDD** (Test-Driven Development) — Praktik menulis test yang gagal terlebih dahulu (red), menulis kode minimum agar lulus (green), lalu merapikan kode (refactor).

- Lihat juga: [Unit test](#unit-test), [Refactoring](#refactoring)

<a id="template-literal-type"></a>**Template literal type** — Tipe string berbasis interpolasi backtick di TypeScript (misalnya `` `${Tenant}:${Event}` ``) yang membentuk kombinasi union string literal valid di level compile time, sangat berguna untuk mengetatkan nama event, route, atau permission key.

- Lihat juga: [Type narrowing](#type-narrowing), [Satisfies](#satisfies)

<a id="template-method"></a>**Template Method** — Behavioral design pattern yang menetapkan kerangka urutan langkah suatu algoritma di class induk (superclass), lalu membiarkan subclass menimpa langkah tertentu yang bervariasi—seperti mekanisme pengelolaan koneksi oleh `JdbcTemplate` di Spring.

- Lihat juga: [Design pattern](#design-pattern), [Inheritance](#inheritance), [Strategy](#strategy)

<a id="temporal-api"></a>**Temporal API** — Standar API tanggal dan waktu modern di ECMAScript (tersedia bawaan di Node.js 26) yang menggantikan jebakan mutable dan bulan 0-indexed milik `Date`. Memisahkan konsep `Temporal.Instant` (UTC eksak), `Temporal.ZonedDateTime` (dengan zona IANA), serta `Temporal.PlainDate`/`PlainTime` yang seluruhnya immutable.

- Lihat juga: [Instant](#instant), [ZonedDateTime](#zoneddatetime), [IANA timezone](#iana-timezone)

<a id="tenant"></a>**Tenant** — Pelanggan dalam aplikasi SaaS multi-tenant, biasanya satu organisasi atau usaha (misalnya satu salon), dengan pengguna dan data sendiri yang terisolasi dari tenant lain.

- Lihat juga: [Multi-tenancy](#multi-tenancy), [Data scoping](#data-scoping)

<a id="terminal"></a>**Terminal** — Aplikasi tempat mengetik perintah dan membaca keluaran teks, misalnya Windows Terminal atau panel terminal VS Code.

- Lihat juga: [Shell](#shell), [CLI](#cli), [F02: Terminal, shell, dan perintah](../00-fondasi/F02-terminal-dan-lingkungan-kerja/README.md#terminal-shell-dan-perintah)

<a id="test-double"></a>**Test double** — Istilah umum untuk object pengganti dependency asli saat test: dummy, stub, fake, spy, dan mock.

- Lihat juga: [Mock](#mock), [Stub](#stub), [Unit test](#unit-test)

<a id="testcontainers"></a>**Testcontainers** — Library yang menjalankan dependency sungguhan (PostgreSQL, Redis, Kafka) di container selama test, lalu membuangnya. Tersedia untuk .NET, Java, dan Node.js.

- Di tiga framework: ASP.NET Core: Testcontainers for .NET; Spring Boot: Testcontainers for Java dengan `@ServiceConnection`; NestJS: Testcontainers for Node.js.
- Lihat juga: [Integration test](#integration-test), [Container](#container)

<a id="text-block"></a>**Text block** — String literal multi-baris berpembatas tiga tanda kutip (`"""`) yang menjaga indentasi dan baris baru lebih rapi untuk template SQL, JSON, atau format resi (Java text block dan C# raw string literal).

- Lihat juga: [Encoding](#encoding), [SQL](#sql)

<a id="this"></a>**this** — Kata kunci referensi menuju instance object yang sedang aktif memanggil constructor atau method. Di Java dan TypeScript `this(...)` / `this.field` berguna mengatasi shadowing parameter serta chaining constructor, sementara di arrow function JavaScript `this` mengikuti lexical scope luarnya.

- Lihat juga: [Object](#object), [Constructor](#constructor), [Scope](#scope)

<a id="thread"></a>**Thread** — Jalur eksekusi di dalam sebuah proses. Satu proses bisa punya banyak thread yang berbagi memory, sehingga perlu sinkronisasi agar tidak terjadi race condition.

- Lihat juga: [Thread pool](#thread-pool), [Virtual threads](#virtual-threads), [Concurrency](#concurrency), [Event loop](#event-loop)

<a id="thread-pool"></a>**Thread pool** — Sekumpulan thread yang dipakai ulang untuk menjalankan banyak tugas, karena membuat thread baru itu mahal.

- Di tiga bahasa: .NET: `ThreadPool` (dipakai oleh `Task`); Java: `ExecutorService`; Node.js: thread pool libuv untuk operasi tertentu seperti file system dan kriptografi.
- Lihat juga: [Thread](#thread), [Virtual threads](#virtual-threads)

<a id="thread-safety"></a>**Thread safety** — Sifat suatu class, koleksi, atau operasi yang tetap menjaga kebenaran dan konsistensi state ketika diakses serentak oleh banyak thread secara paralel tanpa menimbulkan race condition atau korupsi data, misalnya lewat `System.Threading.Lock`, `Interlocked`, `ReentrantLock`, atau `ConcurrentHashMap`.

- Lihat juga: [Race condition](#race-condition), [Concurrency](#concurrency), [ConcurrentHashMap](#concurrenthashmap)

<a id="throwable"></a>**Throwable** — Root superclass dari semua kondisi error dan exception di Java (`java.lang.Throwable`). Terbagi menjadi dua cabang utama: `Error` (kesalahan fatal tingkat JVM seperti `OutOfMemoryError` yang tidak boleh ditangkap rutin) dan `Exception` (checked exception maupun `RuntimeException` unchecked).

- Lihat juga: [Exception](#exception), [Checked exception](#checked-exception), [Unchecked exception](#unchecked-exception)

<a id="tie-breaker"></a>**Tie-breaker** — Kolom penentu urutan sekunder yang unik dan stabil (lazimnya `id` atau primary key) ditambahkan di belakang `ORDER BY` utama (seperti `ORDER BY start_at DESC, id DESC`). Tanpa tie-breaker, baris dengan nilai timestamp atau skor sama bisa bergeser urutan atau terlewat/terduplikasi pada [keyset pagination](#keyset-pagination) maupun [offset pagination](#offset-pagination).

- Lihat juga: [Keyset pagination](#keyset-pagination), [Offset pagination](#offset-pagination), [Composite index](#composite-index)

<a id="timeout"></a>**Timeout** — Batas waktu maksimum menunggu sebuah operasi. Tanpa timeout, satu dependency yang lambat bisa menghabiskan semua thread atau koneksi.

- Lihat juga: [Resilience](#resilience), [Circuit breaker](#circuit-breaker), [HTTP client](#http-client)

<a id="timeprovider"></a>**TimeProvider** — Kelas abstrak bawaan .NET 8+ (`System.TimeProvider`) yang menggantikan panggilan statis `DateTimeOffset.UtcNow` supaya service mudah disuntikkan waktu deterministik saat unit test maupun mengontrol timer.

- Di tiga bahasa: C#: `TimeProvider`; Java: `java.time.Clock`; TypeScript: fungsi jam terinjeksi `() => Temporal.Instant`.
- Lihat juga: [Clock](#clock), [DateTimeOffset](#datetimeoffset)

<a id="timezone"></a>**Timezone** — Wilayah geografis atau aturan offset terhadap UTC lengkap dengan sejarah transisi waktunya. Sistem backend selalu menyimpan timestamp dalam UTC lalu mengonversi ke timezone pengguna hanya pada lapisan presentasi atau aturan cut-off bisnis lokal.

- Lihat juga: [IANA timezone](#iana-timezone), [UTC](#utc), [ZonedDateTime](#zoneddatetime)

<a id="tls"></a>**TLS** (Transport Layer Security) — Protokol kriptografi yang mengenkripsi komunikasi jaringan dan memverifikasi identitas server lewat sertifikat. Penerus SSL dan dasar dari HTTPS.

- Lihat juga: [HTTPS](#https), [mTLS](#mtls), [Encryption](#encryption)

<a id="tls-termination"></a>**TLS termination** — Mengakhiri koneksi TLS di perantara (reverse proxy atau load balancer) sebelum diteruskan ke aplikasi.

- Lihat juga: [TLS](#tls), [Reverse proxy](#reverse-proxy), [Load balancer](#load-balancer), [F04: Reverse proxy, load balancer, dan CDN](../00-fondasi/F04-cara-kerja-internet-dan-web/README.md#reverse-proxy-load-balancer-dan-cdn)

<a id="token"></a>**Token** — Dua arti utama. (1) Di security: string yang membuktikan identitas atau hak akses, seperti access token dan JWT. (2) Di LLM: potongan teks (kira-kira sebagian kata) yang menjadi satuan input, output, dan biaya model.

- Lihat juga: [Access token](#access-token), [JWT](#jwt), [LLM](#llm)

<a id="tool-calling"></a>**Tool calling** (function calling) — Kemampuan LLM untuk meminta aplikasi menjalankan function tertentu (misalnya "cek stok item X") beserta argumennya, lalu memakai hasilnya untuk menyusun jawaban. Aplikasi tetap yang mengeksekusi, sehingga otorisasi tetap di tangan Anda.

- Lihat juga: [LLM](#llm), [MCP](#mcp), [RAG](#rag)

<a id="topic"></a>**Topic** — Saluran bernama di message broker tempat publisher mengirim message dan subscriber atau consumer membacanya. Di Kafka, topic adalah log yang dibagi menjadi beberapa partition dan message tetap tersimpan sesuai masa retensi walaupun sudah dibaca; di RabbitMQ, istilah yang mendekati adalah exchange bertipe `topic`.

- Lihat juga: [Message broker](#message-broker), [Partition](#partition), [Consumer group](#consumer-group), [Pub/sub](#pub-sub)

<a id="top-level-statements"></a>**Top-level statements** — Gaya penulisan C# (sejak C# 9) yang membolehkan pernyataan program langsung ditulis di `Program.cs` tanpa membungkusnya di dalam `class Program` dan method `Main` secara manual.

- Lihat juga: [File-based app](#file-based-app), [Roslyn](#roslyn)

<a id="trace-id"></a>**Trace ID** — Pengenal unik untuk satu perjalanan end-to-end dalam distributed tracing (misalnya bagian dari header W3C Trace Context `traceparent`) yang menyatukan banyak span lintas service. Secara konsep terpisah dari correlation ID tingkat aplikasi, meski sebagian tim memakainya bersamaan.

- Di tiga framework: ASP.NET Core: `Activity.Current?.TraceId`; Spring Boot: Micrometer Tracing / OpenTelemetry trace ID; NestJS: OpenTelemetry span context `traceId`.
- Lihat juga: [Distributed tracing](#distributed-tracing), [Correlation ID](#correlation-id), [OpenTelemetry](#opentelemetry)

<a id="transactional-ddl"></a>**Transactional DDL** — Kemampuan database menjalankan perintah perubahan struktur seperti `CREATE` dan `ALTER` di dalam [transaksi](#transaksi), sehingga ikut di-rollback bila transaksi gagal. PostgreSQL mendukungnya untuk sebagian besar [DDL](#ddl-dml); pengecualiannya antara lain `CREATE INDEX CONCURRENTLY`, yang tidak boleh berada di dalam blok transaksi.

- Lihat juga: [DDL dan DML](#ddl-dml), [Migration](#migration), [Transaksi](#transaksi)

<a id="transaksi"></a>**Transaksi** (database transaction) — Sekelompok operasi database yang diperlakukan sebagai satu kesatuan: semuanya berhasil (commit) atau semuanya dibatalkan (rollback).

- Di tiga framework: ASP.NET Core: `SaveChanges()` (transaksi implisit) atau `Database.BeginTransaction()`; Spring Boot: `@Transactional`; NestJS: `prisma.$transaction()`.
- Lihat juga: [ACID](#acid), [Isolation level](#isolation-level), [Unit of work](#unit-of-work)

<a id="treemap"></a>**TreeMap** — Implementasi `Map` dan `SequencedMap` di Java berbasis Red-Black tree yang menyimpan seluruh key dalam keadaan terurut dengan kompleksitas akses `O(log n)` serta mendukung pencarian rentang (`subMap`, `ceilingEntry`). Padanannya di C# adalah `SortedDictionary<TKey, TValue>`.

- Lihat juga: [Map](#map), [HashMap](#hashmap), [TreeSet](#treeset), [Big-O notation](#big-o)

<a id="treeset"></a>**TreeSet** — Implementasi `Set` dan `SequencedSet` di Java berbasis pohon seimbang yang menjaga elemen tetap unik sekaligus terurut dengan kompleksitas `O(log n)`. Padanannya di C# adalah `SortedSet<T>`.

- Lihat juga: [Set](#set), [HashSet](#hashset), [TreeMap](#treemap)

<a id="trunk-based-development"></a>**Trunk-based development** — Strategi branching di mana developer sering menggabungkan perubahan kecil ke satu branch utama (trunk), dengan branch fitur berumur pendek. Alternatif dari GitFlow yang memakai banyak branch jangka panjang.

- Lihat juga: [Branch](#branch), [Feature flag](#feature-flag)

<a id="truthy-falsy"></a>**Truthy dan falsy** — Aturan evaluasi boolean implisit di JavaScript/TypeScript di mana delapan nilai (`false`, `0`, `-0`, `0n`, `""`, `null`, `undefined`, `NaN`) dianggap salah saat diuji sebagai kondisi, sedangkan selainnya (`"0"`, `[]`, `{}`) dianggap benar.

- Lihat juga: [Nullish coalescing](#nullish-coalescing), [Type coercion](#type-coercion), [Control flow](#control-flow)

<a id="try-with-resources"></a>**try-with-resources** — Sintaks Java (`try (Resource r = ...) { ... }`) yang otomatis menutup setiap objek `AutoCloseable` dengan urutan terbalik dari deklarasinya saat blok berakhir. Jika blok `try` dan `.close()` sama-sama melempar exception, error dari `.close()` dilampirkan ke error utama via `getSuppressed()`.

- Lihat juga: [AutoCloseable](#autocloseable), [Exception](#exception)

<a id="tsconfig"></a>**`tsconfig.json`** — Berkas konfigurasi compiler TypeScript (`tsc`) yang menentukan target ECMAScript, strategi resolusi modul (`nodenext`), aturan ketelitian tipe (`strict`), serta definisi tipe global seperti `"types": ["node"]`.

- Lihat juga: [Compiler](#compiler), [Type stripping](#type-stripping)

<a id="ttl"></a>**TTL** (Time To Live) — Batas umur sebuah data (misalnya entri cache atau message) sebelum dianggap kedaluwarsa dan dihapus.

- Lihat juga: [Cache](#cache), [Redis](#redis)

<a id="tuple"></a>**Tuple** — Struktur data urutan tetap berukuran kecil yang dapat menggabungkan elemen berbeda tipe tanpa perlu mendeklarasikan class khusus. Cocok untuk return ganda berumur pendek di satu modul, bukan kontrak API publik yang panjang.

- Di tiga bahasa: C#: ValueTuple `(string Kode, decimal Harga)`; Java: tidak punya tuple bawaan, gunakan `record`; TypeScript: tuple posisi atau berlabel `[kode: string, tarifSen: number]`.
- Lihat juga: [Record](#record), [Array](#array)

<a id="type-alias"></a>**Type alias** — Penamaan tipe di TypeScript menggunakan keyword `type` (misalnya `type TenantId = 'MLT' | 'SNJ'`) yang mendukung union, tuple, serta utility types. Berbeda dengan `interface`, `type` tidak mendukung declaration merging ulang dan ditujukan untuk komposisi tipe fleksibel.

- Lihat juga: [Interface](#interface), [Discriminated union](#discriminated-union), [Structural typing](#structural-typing)

<a id="type-coercion"></a>**Type coercion** — Konversi tipe nilai secara implisit oleh bahasa saat membandingkan atau mengoperasikan dua tipe berbeda, misalnya `"5" == 5` bernilai `true` di JavaScript (sehingga selalu wajib memakai `===` di TypeScript).

- Lihat juga: [Casting](#casting), [Type erasure](#type-erasure)

<a id="type-erasure"></a>**Type erasure** — (1) Di Java: perilaku generics di mana informasi argumen tipe dihapus saat kompilasi (`List<String>` dan `List<Integer>` sama di runtime), berbeda dengan .NET yang mempertahankannya. (2) Di TypeScript: proses pembuangan seluruh anotasi tipe statis (`interface`, `type`, `: string`) saat berubah menjadi JavaScript, sehingga tipe tidak lagi ada di memori saat runtime.

- Lihat juga: [Generic](#generic), [Type stripping](#type-stripping)

<a id="type-guard"></a>**Type guard** — Ekspresi pemeriksaan runtime (`typeof`, `instanceof`, operator `in`) atau fungsi user-defined dengan type predicate (`nilai is BookingVip`) yang membuktikan kepada compiler TypeScript bahwa suatu nilai memiliki bentuk tipe spesifik di dalam cabang kondisional.

- Lihat juga: [Type narrowing](#type-narrowing), [Unknown](#unknown), [Discriminated union](#discriminated-union)

<a id="type-inference"></a>**Type inference** — Kemampuan compiler menentukan tipe variabel dari nilainya tanpa ditulis eksplisit, misalnya `var` di C# dan Java, atau `const` di TypeScript.

- Lihat juga: [Generic](#generic), [Null safety](#null-safety)

<a id="type-narrowing"></a>**Type narrowing** — Proses analisis control flow compiler (terutama TypeScript dan C#) yang otomatis mempersempit union atau nilai nullable menjadi tipe yang lebih spesifik sesudah cabang pemeriksaan seperti `if (x !== null)`, `switch`, `instanceof`, atau [type guard](#type-guard).

- Lihat juga: [Type guard](#type-guard), [Never](#never), [Null safety](#null-safety)

<a id="type-stripping"></a>**Type stripping** — Mekanisme bawaan Node.js 26 untuk menjalankan berkas `.ts` secara langsung dengan mengganti anotasi tipe erasable menjadi spasi kosong sebelum diserahkan ke V8, tanpa menggeser nomor baris dan tanpa menjalankan type checking.

- Lihat juga: [Type erasure](#type-erasure), [`tsconfig.json`](#tsconfig), [V8](#v8)

<a id="typedresults"></a>**TypedResults** — Kelas pabrik static milik ASP.NET Core Minimal APIs (`TypedResults.Ok(...)`, `TypedResults.Created(...)`, `TypedResults.NotFound()`) yang mengembalikan union hasil ber-tipe kuat (`Results<Ok<T>, NotFound>`) sehingga compiler memeriksa kecocokan respons sekaligus OpenAPI dapat mengekstrak skema status code secara otomatis.

- Lihat juga: [Minimal APIs](#minimal-apis), [ResponseEntity](#responseentity), [OpenAPI](#openapi)

<a id="typedsql"></a>**TypedSQL** — Fitur Prisma yang meng-compile file `.sql` standar menjadi fungsi TypeScript bertipe penuh dengan pemeriksaan skema terhadap database nyata saat generate, sehingga menggabungkan fleksibilitas SQL mentah (window function, CTE, agregasi kompleks) dengan type safety di compile time.

- Di tiga framework: ASP.NET Core: [Dapper](#dapper) atau SQL mentah EF Core `SqlQuery<T>`; Spring Boot: [JdbcClient](#jdbcclient) atau native `@Query` ke DTO; NestJS: Prisma TypedSQL (`@prisma/client/sql`) atau `$queryRaw`.
- Lihat juga: [Prisma](#prisma), [Parameterized query](#parameterized-query), [CTE](#cte)

<a id="typeorm"></a>**TypeORM** — Library [ORM](#orm) TypeScript berbasis decorator (`@Entity`, `@Column`, `@PrimaryGeneratedColumn`) yang mendukung pola [Data Mapper](#data-mapper) maupun [Active Record](#active-record). Perubahan schema dikelola lewat class migration (`MigrationInterface`); opsi `synchronize` tidak untuk production.

- Lihat juga: [ORM](#orm), [Data Mapper](#data-mapper), [Active Record](#active-record), [Prisma](#prisma)

---

## U

<a id="ubiquitous-language"></a>**Ubiquitous language** — Dalam DDD, kosakata bersama antara developer dan pakar bisnis yang dipakai secara konsisten di percakapan, dokumen, dan kode di dalam satu bounded context.

- Lihat juga: [DDD](#ddd), [Bounded context](#bounded-context)

<a id="unchecked-exception"></a>**Unchecked exception** — Subclass `RuntimeException` di Java (serta seluruh exception di C# dan TypeScript) yang tidak dipaksa oleh compiler untuk dideklarasikan pada klausa `throws`. Cocok untuk pelanggaran bug program atau error infrastruktur/domain di Spring Boot agar signature layer service tetap bersih.

- Lihat juga: [Checked exception](#checked-exception), [Throwable](#throwable), [Exception](#exception)

<a id="unhandled-rejection"></a>**Unhandled rejection** — Kondisi ketika sebuah `Promise` berakhir ditolak (rejected) tanpa pernah ditangani lewat `await` dalam blok `try/catch` maupun `.catch()`. Di Node.js modern, unhandled rejection langsung menghentikan proses aplikasi (crash-fail fast) untuk mencegah server berjalan dalam state korup.

- Lihat juga: [Promise](#promise), [Asynchronous](#asynchronous), [Exception](#exception)

<a id="unicode"></a>**Unicode** — Standar yang memberi nomor unik (code point, ditulis seperti U+00E9) untuk karakter dari berbagai sistem tulisan.

- Lihat juga: [UTF-8](#utf-8), [Encoding](#encoding), [F01: Encoding teks: ASCII, Unicode, dan UTF-8](../00-fondasi/F01-cara-kerja-komputer-dan-program/README.md#encoding-teks-ascii-unicode-dan-utf-8)

<a id="unit-of-work"></a>**Unit of work** — Pola yang mengumpulkan semua perubahan selama satu operasi bisnis lalu menyimpannya sekaligus dalam satu transaksi.

- Di tiga framework: ASP.NET Core: `DbContext` EF Core (disimpan dengan `SaveChanges()`); Spring Boot: persistence context JPA di dalam `@Transactional`; NestJS: tidak ada di Prisma, didekati dengan `$transaction()`.
- Lihat juga: [Transaksi](#transaksi), [Repository](#repository), [Change tracking](#change-tracking)

<a id="unit-test"></a>**Unit test** — Test otomatis untuk unit kode kecil (biasanya satu class atau function) secara terisolasi dari database dan jaringan. Cepat dijalankan, sehingga menjadi dasar piramida test.

- Di tiga framework: ASP.NET Core: xUnit; Spring Boot: JUnit Jupiter dengan AssertJ; NestJS: Vitest.
- Lihat juga: [Integration test](#integration-test), [Mock](#mock), [TDD](#tdd)

<a id="unknown"></a>**Unknown** — Top type yang type-safe di TypeScript (`unknown`): menerima nilai bertipe apa saja seperti `any`, tetapi melarang pemanggilan method atau akses properti sebelum tipe tersebut disempitkan lewat [type narrowing](#type-narrowing) atau [type guard](#type-guard). Standar wajib untuk payload JSON luar dan variabel `catch (err: unknown)`.

- Lihat juga: [Type narrowing](#type-narrowing), [Type guard](#type-guard), [Never](#never)

<a id="unnamed-variable"></a>**Unnamed variable** — Penanda garis bawah tunggal `_` (final sejak Java 22+ lewat JEP 456, juga umum sebagai discard di C#) untuk variabel lokal, field record pattern, lambda parameter, atau blok `catch` yang nilainya sengaja tidak dipakai.

- Lihat juga: [Record pattern](#record-pattern), [Pattern matching](#pattern-matching)

<a id="uri"></a>**URI** (Uniform Resource Identifier) — String yang mengidentifikasi resource, misalnya `/api/purchase-orders/42`. Desain URI yang baik memakai kata benda jamak dan hierarki yang jelas.

- Lihat juga: [REST](#rest), [Route](#route)

<a id="user-secrets"></a>**User Secrets** — Penyimpanan terisolasi milik .NET SDK (`dotnet user-secrets`) di direktori profil pengguna lokal luar folder Git agar developer dapat menyimpan rahasia pengembangan tanpa risiko ter-commit ke repository.

- Lihat juga: [Secret management](#secret-management), [Configuration](#configuration), [Dotenv](#dotenv)

<a id="utc"></a>**UTC** (Coordinated Universal Time) — Standar waktu acuan global ber-offset nol tanpa daylight saving time yang menjadi sumber kebenaran wajib untuk penyimpanan timestamp database, log aplikasi, serta penjadwalan backend lintas region.

- Lihat juga: [Instant](#instant), [ISO 8601](#iso-8601), [IANA timezone](#iana-timezone)

<a id="utf-8"></a>**UTF-8** — Encoding Unicode dengan 1 sampai 4 byte per code point, kompatibel dengan ASCII (encoding 7-bit berisi 128 karakter).

- Lihat juga: [Unicode](#unicode), [Encoding](#encoding), [Mojibake](#mojibake), [F01: Encoding teks: ASCII, Unicode, dan UTF-8](../00-fondasi/F01-cara-kerja-komputer-dan-program/README.md#encoding-teks-ascii-unicode-dan-utf-8)

---

## V

<a id="v8"></a>**V8** — Mesin JavaScript yang dipakai Chrome dan Node.js.

- Lihat juga: [Runtime](#runtime), [JIT](#jit), [Event loop](#event-loop), [F01: Runtime: CLR, JVM, dan V8](../00-fondasi/F01-cara-kerja-komputer-dan-program/README.md#runtime-clr-jvm-dan-v8)

<a id="validation"></a>**Validation** (validasi) — Memeriksa bahwa input memenuhi aturan (wajib diisi, format, rentang nilai) sebelum diproses. Validasi input di API berbeda dengan invariant domain; keduanya dibutuhkan.

- Di tiga framework: ASP.NET Core: DataAnnotations dan validasi bawaan Minimal APIs di .NET 10, atau FluentValidation; Spring Boot: Jakarta Bean Validation (`@Valid`, `@NotBlank`); NestJS: pipe validasi berbasis Standard Schema (misalnya Zod), atau `ValidationPipe` dengan class-validator di codebase lama.
- Lihat juga: [Pipe](#pipe), [Standard Schema](#standard-schema), [Invariant](#invariant)

<a id="validation-pipe"></a>**ValidationPipe** — Pipe bawaan NestJS yang memvalidasi dan mentransformasi payload DTO berbasis decorator `class-validator` serta `class-transformer` (dengan opsi penting `whitelist`, `forbidNonWhitelisted`, dan `errorFormat`), berdampingan dengan `StandardSchemaValidationPipe` yang diperkenalkan di NestJS untuk validasi skema seperti Zod.

- Lihat juga: [Pipe](#pipe), [class-validator](#class-validator), [Standard Schema](#standard-schema)

<a id="value-object"></a>**Value object** — Dalam DDD, object yang didefinisikan oleh nilainya, bukan identitasnya, dan bersifat immutable, misalnya `Money(100000, "IDR")` atau `Npwp`. Dua value object dengan nilai sama dianggap sama.

- Di tiga framework: ASP.NET Core: `record` dengan owned type atau value converter EF Core; Spring Boot: `record` dengan `@Embeddable` (JPA mendukung record sebagai embeddable); NestJS: class immutable yang dipetakan manual ke kolom Prisma.
- Lihat juga: [Entity](#entity), [Record](#record), [Immutability](#immutability)

<a id="value-type"></a>**Value type dan reference type** — Value type menyimpan nilainya langsung dan disalin saat di-assign (misalnya `int`, `decimal`, `struct` di C#; tipe primitif di Java). Reference type menyimpan referensi ke object di heap, sehingga dua variabel bisa menunjuk object yang sama.

- Lihat juga: [Heap](#heap), [Stack](#stack), [Autoboxing](#autoboxing)

<a id="valuetask"></a>**ValueTask** — Struct pembungkus di .NET (`ValueTask<TResult>`) untuk method async yang pada jalur cepat (fast-path) sering selesai seketika secara sinkron dari cache memori tanpa perlu mengalokasikan objek `Task` baru di heap. Wajib di-`await` tepat sekali dan tidak boleh di-`.Result` saat belum selesai.

- Lihat juga: [Task](#task), [async/await](#async-await), [Value type dan reference type](#value-type)

<a id="varargs"></a>**Varargs** (`params` / rest parameter) — Mekanisme menerima argumen dalam jumlah bervariasi pada posisi parameter terakhir suatu method atau function (C#: `params ReadOnlySpan<T>` / `params T[]`; Java: `T...`; TypeScript: `...args: T[]`).

- Lihat juga: [Method overloading](#method-overloading)

<a id="vault"></a>**Vault** (HashiCorp Vault) — Sistem secret management terpusat untuk menyimpan, mengenkripsi, membatasi akses, dan merotasi rahasia dinamis seperti API key, kredensial database, dan sertifikat pada lingkungan production.

- Lihat juga: [Secret management](#secret-management), [Externalized configuration](#externalized-configuration)

<a id="vector-search"></a>**Vector search** — Pencarian berdasarkan kemiripan embedding (jarak antarvektor), bukan kecocokan kata kunci. Bisa dilakukan di PostgreSQL dengan pgvector, SQL Server 2025, Azure AI Search, atau database vektor khusus.

- Lihat juga: [Embedding](#embedding), [RAG](#rag)

<a id="version-control"></a>**Version control** — Sistem yang mencatat riwayat perubahan file sehingga Anda bisa melihat, membandingkan, dan mengembalikan versi lama serta bekerja paralel dengan orang lain. Materi ini memakai Git.

- Lihat juga: [Commit](#commit), [Branch](#branch)

<a id="version-manager"></a>**Version manager** — Tool yang menyimpan beberapa versi runtime berdampingan dan memilih mana yang aktif, misalnya nvm atau SDKMAN!.

- Lihat juga: [Package manager](#package-manager), [Runtime](#runtime), [LTS](#lts), [F02: Package manager OS dan version manager](../00-fondasi/F02-terminal-dan-lingkungan-kerja/README.md#package-manager-os-dan-version-manager)

<a id="vertical-slice"></a>**Vertical Slice** — Gaya arsitektur yang mengelompokkan kode per fitur (satu slice berisi endpoint, logika, dan akses data untuk satu use case), bukan per lapisan teknis.

- Lihat juga: [Clean Architecture](#clean-architecture), [Layered architecture](#layered-architecture)

<a id="virtual"></a>**Virtual** — Modifier eksplisit pada method atau property di C# untuk mengizinkan subclass men-override implementasinya saat runtime (di Java seluruh method non-private dan non-final bersifat virtual secara bawaan, sedangkan di C# harus diberi `virtual`, `abstract`, atau `override`).

- Lihat juga: [Method overriding](#method-overriding), [Sealed](#sealed), [Polymorphism](#polymorphism)

<a id="virtual-machine"></a>**Virtual machine** (VM) — Komputer tiruan lengkap yang mem-boot sistem operasi dan kernelnya sendiri di atas hypervisor (software yang membagi hardware untuk beberapa VM).

- Lihat juga: [Container](#container), [Kernel](#kernel), [F08: Container vs virtual machine](../00-fondasi/F08-docker-dasar/README.md#container-vs-virtual-machine)

<a id="virtual-threads"></a>**Virtual threads** — Thread ringan di Java (Project Loom, final sejak Java 21) yang dikelola JVM, bukan sistem operasi. Jutaan virtual thread bisa berjalan bersamaan, sehingga kode blocking yang sederhana bisa melayani concurrency tinggi.

- Di tiga framework: ASP.NET Core: tujuan serupa dicapai dengan `async`/`await`; Spring Boot: `spring.threads.virtual.enabled=true`; NestJS: tujuan serupa dicapai dengan event loop dan `Promise`.
- Lihat juga: [Thread](#thread), [async/await](#async-await), [Event loop](#event-loop)

<a id="vitest"></a>**Vitest** — Test runner modern berkecepatan tinggi berbasis Vite untuk ekosistem TypeScript dan JavaScript (`describe`, `it`, `expect`, `vi.fn()`, `vi.mock()`, coverage `@vitest/coverage-v8`) yang mendukung ESM native secara langsung.

- Lihat juga: [Unit test](#unit-test), [Mock](#mock), [Code coverage](#code-coverage)

<a id="volume"></a>**Volume** — Penyimpanan data persisten untuk container yang tetap ada walaupun container dihapus, misalnya untuk file data PostgreSQL. Bind mount adalah varian yang memetakan folder di host ke container.

- Lihat juga: [Container](#container), [Docker Compose](#docker-compose)

---

## W

<a id="weakmap"></a>**WeakMap** — Struktur map di JavaScript/TypeScript yang menyimpan key hanya berupa object (bukan primitif) dengan referensi lemah sehingga key tidak mencegah garbage collector membersihkan object tersebut saat sudah tidak dipakai di luar map. Karena alasan itu `WeakMap` tidak bisa diiterasi dengan loop dan dipakai untuk cache metadata per object.

- Di tiga bahasa: TypeScript: `WeakMap<K, V>`; C#: `ConditionalWeakTable<TKey, TValue>`; Java: `WeakHashMap<K, V>`.
- Lihat juga: [Map](#map), [Garbage collection](#garbage-collection), [Memory leak](#memory-leak)

<a id="webhook"></a>**Webhook** — Panggilan HTTP yang dikirim sistem lain ke endpoint Anda saat sebuah event terjadi, misalnya payment gateway memberi tahu pembayaran berhasil. Webhook wajib diverifikasi signature-nya, diproses secara idempotent, dan dijawab cepat.

- Lihat juga: [Signature](#signature), [Idempotency](#idempotency), [HTTP client](#http-client)

<a id="websocket"></a>**WebSocket** — Protokol komunikasi dua arah yang persisten di atas satu koneksi TCP, untuk fitur real-time seperti dashboard dan notifikasi.

- Di tiga framework: ASP.NET Core: SignalR; Spring Boot: WebSocket dengan STOMP; NestJS: WebSocket gateway (`@WebSocketGateway()`) dengan Socket.IO.
- Lihat juga: [Server-Sent Events](#sse)

<a id="wildcard"></a>**Wildcard** — Parameter tipe tak bernama di Java generics berupa `?` (`?` unbounded, `? extends T` bounded atas/producer, atau `? super T` bounded bawah/consumer) untuk mencapai fleksibilitas subtyping koleksi yang mengikuti prinsip PECS.

- Lihat juga: [Covariance](#covariance), [Contravariance](#contravariance), [Generic](#generic)

<a id="window-function"></a>**Window function** — Fungsi SQL yang menghitung atas sekumpulan baris terkait tanpa meleburnya menjadi satu baris.

- Lihat juga: [Query](#query), [SQL](#sql), [F06: Window function](../00-fondasi/F06-database-relasional-dan-sql/README.md#window-function)

<a id="worker"></a>**Worker** — Proses atau komponen yang mengambil pekerjaan dari queue dan menjalankannya di latar belakang. Worker bisa di-scale terpisah dari API.

- Lihat juga: [Background job](#background-job), [Queue](#queue)

<a id="worker-threads"></a>**Worker threads** — Modul Node.js (`node:worker_threads`) untuk menjalankan JavaScript di thread terpisah, agar pekerjaan CPU-bound tidak memblokir event loop.

- Lihat juga: [Event loop](#event-loop), [Thread](#thread)

<a id="working-directory"></a>**Working directory** — Folder tempat shell atau process sedang berada; path relatif dihitung dari sini.

- Lihat juga: [Path absolut dan relatif](#path-absolute-relative), [Shell](#shell), [F02: Path absolut dan relatif](../00-fondasi/F02-terminal-dan-lingkungan-kerja/README.md#path-absolut-dan-relatif)

<a id="working-tree"></a>**Working tree** — Isi file di folder project seperti yang terlihat di editor, termasuk perubahan yang belum di-commit.

- Lihat juga: [Staging area](#staging-area), [Commit](#commit), [F03: Tiga area: working tree, staging area, dan riwayat](../00-fondasi/F03-git-dan-github/README.md#tiga-area-working-tree-staging-area-dan-riwayat)

<a id="wrapper-class"></a>**Wrapper class** — Class pembungkus objek di atas tipe primitif Java (`Integer` untuk `int`, `Long` untuk `long`, `Boolean` untuk `boolean`) agar primitif bisa dipakai di generic collection dan mendukung nilai `null`.

- Lihat juga: [Autoboxing](#autoboxing), [Value type dan reference type](#value-type), [Null safety](#null-safety)

<a id="writable-layer"></a>**Writable layer** — Lapisan tipis yang bisa ditulis di atas image, milik satu container, dan hilang saat container dihapus.

- Lihat juga: [Layer](#layer), [Volume](#volume), [Container](#container), [F08: Image, layer, dan registry](../00-fondasi/F08-docker-dasar/README.md#image-layer-dan-registry)

<a id="write-behind"></a>**Write-behind** (write-back) — Pola caching yang menulis ke cache dulu lalu ke database belakangan, dengan risiko kehilangan data.

- Lihat juga: [Write-through](#write-through), [Cache-aside](#cache-aside), [F07: Pola caching](../00-fondasi/F07-nosql-dan-caching/README.md#pola-caching)

<a id="write-skew"></a>**Write skew** — Anomali saat dua transaksi mengubah baris berbeda berdasarkan bacaan yang sama, sehingga gabungannya melanggar aturan.

- Lihat juga: [Isolation level](#isolation-level), [Lost update](#lost-update), [F06: Isolation level dan anomalinya](../00-fondasi/F06-database-relasional-dan-sql/README.md#isolation-level-dan-anomalinya)

<a id="write-through"></a>**Write-through** — Pola caching di mana setiap penulisan dilakukan ke cache dan ke database sekaligus, sehingga cache selalu terbaru dengan biaya penulisan yang lebih lambat.

- Lihat juga: [Cache-aside](#cache-aside), [Cache](#cache)

<a id="wsl2"></a>**WSL2** (Windows Subsystem for Linux 2) — Fitur Windows yang menjalankan kernel Linux asli di dalam virtual machine ringan yang dikelola Windows.

- Lihat juga: [Virtual machine](#virtual-machine), [Shell](#shell), [F02: WSL2 dan kapan memakainya](../00-fondasi/F02-terminal-dan-lingkungan-kerja/README.md#wsl2-dan-kapan-memakainya)

---

## X

<a id="xact-abort"></a>**XACT_ABORT** — Opsi sesi SQL Server. Bila `ON`, error saat menjalankan sebuah statement membatalkan batch dan me-rollback seluruh [transaksi](#transaksi); bila `OFF`, sebagian error hanya membatalkan statement itu dan eksekusi berlanjut.

- Lihat juga: [Transaksi](#transaksi), [Migration](#migration)

<a id="xss"></a>**XSS** (Cross-Site Scripting) — Celah ketika input pengguna dijalankan sebagai script di browser pengguna lain.

- Lihat juga: [CSRF](#csrf), [Validation](#validation), [Security header](#security-header), [F09: OWASP Top 10:2025](../00-fondasi/F09-dasar-keamanan-aplikasi-web/README.md#owasp-top-102025)

<a id="xunit"></a>**xUnit** — Framework pengujian otomatis paling populer di ekosistem .NET modern (`[Fact]` untuk test tunggal, `[Theory]` + `[InlineData]` untuk parameterized test) yang mengeksekusi setiap kasus uji pada instance class baru agar bebas state bersama.

- Lihat juga: [Unit test](#unit-test), [NSubstitute](#nsubstitute), [Arrange-Act-Assert](#arrange-act-assert), [Code coverage](#code-coverage)

---

## Y

<a id="yagni"></a>**YAGNI** (You Aren't Gonna Need It) — Prinsip untuk tidak membangun fitur atau abstraksi sebelum benar-benar dibutuhkan.

- Lihat juga: [KISS](#kiss), [DRY](#dry)

---

## Z

<a id="zero-downtime-deployment"></a>**Zero-downtime deployment** — Deployment versi baru tanpa membuat layanan tidak tersedia bagi pengguna, dengan strategi seperti rolling update, blue-green, atau canary, ditambah migrasi database yang kompatibel ke belakang.

- Lihat juga: [Rolling update](#rolling-update), [Blue-green deployment](#blue-green-deployment), [Canary release](#canary-release), [Expand/contract migration](#expand-contract)

<a id="zod"></a>**Zod** — Library schema dan validasi TypeScript-first yang kompatibel penuh dengan spesifikasi Standard Schema v1 (`~standard.validate`), populer dipakai untuk memvalidasi environment variable startup di NestJS serta DTO input API.

- Lihat juga: [Standard Schema](#standard-schema), [Validation](#validation), [Fail-fast](#fail-fast)

<a id="zoneddatetime"></a>**ZonedDateTime** — Tipe tanggal-waktu lengkap dengan pengidentifikasi zona waktu IANA (seperti `Asia/Jakarta` dan `+07:00`) di `java.time.ZonedDateTime` dan `Temporal.ZonedDateTime`, dipakai ketika perhitungan aturan lokal seperti jam cut-off kliring atau penambahan hari harus menghormati aturan kalender zona tersebut.

- Lihat juga: [Instant](#instant), [IANA timezone](#iana-timezone), [Temporal API](#temporal-api)

---

## Istilah domain dan regulasi Indonesia

Tabel ini merangkum istilah domain bisnis dan regulasi yang muncul di capstone dan modul integrasi. Kolom terakhir memberi saran penamaan di kode sesuai [panduan penulisan](../PANDUAN-PENULISAN.md) bagian 5.2: **Tetap** berarti istilah resmi Indonesia dipakai apa adanya dengan casing bahasa masing-masing (mis. `Nik` di C#/Java, `nik` di TypeScript); **EN** berarti dipakai padanan bahasa Inggris.

> [!WARNING]
> **Jebakan:** regulasi berubah, kadang beberapa kali dalam setahun (contohnya ketentuan Coretax dan tarif PPN). Penjelasan di tabel ini sengaja dibuat umum. Sebelum menulis kode atau logika bisnis yang bergantung pada ketentuan tersebut, cek peraturan terbaru di situs resmi regulator: [bi.go.id](https://www.bi.go.id), [ojk.go.id](https://www.ojk.go.id), [pajak.go.id](https://www.pajak.go.id), dan [satusehat.kemkes.go.id](https://satusehat.kemkes.go.id).

### Identitas dan perpajakan

| Istilah | Kepanjangan | Penjelasan singkat | Penamaan di kode |
|---|---|---|---|
| NIK | Nomor Induk Kependudukan | Nomor identitas 16 digit yang unik untuk setiap penduduk, diterbitkan oleh Dukcapil (Kementerian Dalam Negeri). Sejak integrasi NIK sebagai NPWP, NIK juga dipakai sebagai NPWP bagi wajib pajak orang pribadi penduduk. Termasuk data pribadi yang dilindungi UU PDP. | Tetap: `Nik` / `nik` |
| NPWP | Nomor Pokok Wajib Pajak | Nomor identitas wajib pajak dari DJP. Format terbarunya 16 digit (menggantikan format lama 15 digit); untuk orang pribadi penduduk berupa NIK. | Tetap: `Npwp` / `npwp` |
| NITKU | Nomor Identitas Tempat Kegiatan Usaha | Nomor 22 digit untuk setiap tempat kegiatan usaha wajib pajak, terdiri dari NPWP 16 digit ditambah 6 digit nomor urut. Menggantikan fungsi NPWP cabang dan dipakai di faktur pajak. | Tetap: `Nitku` / `nitku` |
| DJP | Direktorat Jenderal Pajak | Unit di Kementerian Keuangan yang mengelola administrasi pajak, termasuk NPWP, faktur pajak, dan pelaporan SPT. | Tetap di teks dan nama integrasi: `DjpClient` |
| Coretax | Coretax Administration System | Sistem inti administrasi perpajakan DJP yang mulai berlaku 1 Januari 2025 dan menyatukan layanan seperti pendaftaran, pembuatan faktur pajak, dan pelaporan SPT. | Tetap: `Coretax` |
| PJAP | Penyedia Jasa Aplikasi Perpajakan | Pihak swasta yang ditunjuk DJP untuk menyediakan aplikasi perpajakan yang terhubung ke sistem DJP, termasuk layanan e-Faktur host-to-host (API) untuk perusahaan. Di modul 47 track ASP.NET Core, PJAP disimulasikan. | Tetap: `Pjap` (mis. `PjapClient`) |
| e-Faktur / faktur pajak | Faktur pajak elektronik | Faktur pajak adalah bukti pungutan PPN yang dibuat oleh Pengusaha Kena Pajak (PKP) saat menyerahkan barang atau jasa kena pajak. e-Faktur adalah bentuk elektroniknya; sejak Coretax, faktur pajak dibuat di Coretax atau melalui saluran yang diizinkan seperti PJAP. | EN: `TaxInvoice` |
| PPN | Pajak Pertambahan Nilai | Pajak atas konsumsi barang dan jasa kena pajak di dalam negeri, dipungut oleh PKP dan dicantumkan di faktur pajak. Tarif dan dasar pengenaan pajak diatur undang-undang dan peraturan turunannya, jadi simpan sebagai konfigurasi, jangan di-hardcode. | EN: `Vat` (atau tetap `Ppn`; pilih satu dan konsisten di seluruh codebase) |
| PKP | Pengusaha Kena Pajak | Pengusaha yang dikukuhkan untuk memungut PPN dan wajib membuat faktur pajak. | EN: `IsVatRegistered`, atau tetap `Pkp` |

### Perbankan dan sistem pembayaran

| Istilah | Kepanjangan | Penjelasan singkat | Penamaan di kode |
|---|---|---|---|
| BI | Bank Indonesia | Bank sentral Republik Indonesia, antara lain mengatur dan mengawasi sistem pembayaran. Ketentuannya terbit sebagai PBI (Peraturan Bank Indonesia) dan PADG (Peraturan Anggota Dewan Gubernur). | Tetap di teks; jarang menjadi identifier |
| OJK | Otoritas Jasa Keuangan | Lembaga yang mengatur dan mengawasi sektor jasa keuangan (perbankan, pasar modal, asuransi, pembiayaan, dan lainnya), termasuk ketentuan manajemen risiko teknologi informasi bank. Ketentuannya terbit sebagai POJK dan SEOJK. | Tetap di teks; jarang menjadi identifier |
| SNAP BI | Standar Nasional Open API Pembayaran | Standar Open API pembayaran yang ditetapkan BI pada 2021 dan wajib diikuti penyedia layanan pembayaran. Mencakup standar teknis dan keamanan (misalnya access token B2B dengan signature asimetris dan signature simetris per transaksi), standar data, dan spesifikasi teknis. Pengelolaannya dialihkan ke ASPI sejak September 2023. | Tetap: `Snap` (mis. `SnapSignatureService`) |
| QRIS | Quick Response Code Indonesian Standard | Standar nasional QR code pembayaran yang ditetapkan BI bersama ASPI, mengacu pada spesifikasi EMVCo. Satu QR bisa dibayar dari aplikasi penyelenggara mana pun. Ada mode merchant-presented (MPM, statis atau dinamis) dan customer-presented (CPM). | Tetap: `Qris` / `qris` |
| BI-FAST | Bank Indonesia Fast Payment | Infrastruktur sistem pembayaran ritel milik BI untuk transfer antarbank secara real-time dan tersedia 24/7, beroperasi sejak Desember 2021. Batas nominal per transaksi ditetapkan BI (Rp250 juta saat glosarium ini ditulis), dan bank boleh menetapkan batas yang lebih rendah. | Tetap: `BiFast` / `biFast` |
| ASPI | Asosiasi Sistem Pembayaran Indonesia | Asosiasi industri sistem pembayaran yang ikut mengelola standar seperti QRIS dan SNAP. | Tetap di teks |
| CIF | Customer Information File | Catatan induk nasabah di bank yang menyatukan data identitas dan seluruh produk milik satu nasabah. Satu nasabah satu nomor CIF, walaupun rekeningnya banyak. | Tetap: `Cif` (mis. `CifNumber`) atau EN `Customer` |
| KYC | Know Your Customer | Proses identifikasi dan verifikasi calon nasabah sebelum membuka hubungan usaha, bagian dari program anti pencucian uang. | Tetap: `Kyc` (mis. `KycStatus`) |
| EOD | End of Day | Rangkaian proses batch di akhir hari bisnis bank: menghitung bunga harian, membebankan biaya, posting ke general ledger, rekonsiliasi, lalu memajukan business date. | EN: `EndOfDay` atau `Eod` |
| Business date | Tanggal bisnis | Tanggal pembukuan yang berlaku di sistem bank, yang bisa berbeda dari tanggal kalender (system date). Transaksi setelah cut-off dibukukan ke business date berikutnya, dan business date baru maju setelah EOD selesai. | EN: `BusinessDate` |
| Maker-checker | Dual control | Prinsip bahwa transaksi atau perubahan data penting dibuat oleh satu orang (maker) dan harus disetujui orang lain (checker) sebelum berlaku. Maker tidak boleh menyetujui buatannya sendiri. | EN: `MakerId`, `CheckerId`, `ApprovalRequest` |
| Ledger / double-entry | Buku besar, pembukuan berpasangan | Setiap transaksi dicatat minimal dua kali (debit dan kredit) dengan jumlah seimbang, sehingga saldo selalu bisa direkonsiliasi. General ledger (GL) adalah buku besar seluruh akun perusahaan. | EN: `LedgerEntry`, `JournalEntry`, `GeneralLedger` |
| Mutasi rekening | Riwayat transaksi rekening | Daftar transaksi debit dan kredit pada sebuah rekening dalam periode tertentu, dasar dari rekening koran atau e-statement. | EN: `AccountStatement`, `Transaction` |
| ISO 8583 | Standar pesan transaksi kartu | Standar internasional format pesan transaksi keuangan berbasis kartu (ATM, EDC/POS, switching). Pesan terdiri dari MTI (message type indicator), bitmap, dan data element berposisi tetap. Masih banyak dipakai di channel ATM dan switching bank; di track Spring Boot dipelajari sebagai integrasi legacy (jPOS). | EN: `IsoMessage`, `AtmChannel`; nama field mengikuti nomor data element (mis. `de39ResponseCode`) |
| Value date | Tanggal valuta | Tanggal mulai berlakunya transaksi untuk perhitungan bunga dan saldo, yang bisa berbeda dari tanggal input transaksi. Di capstone Core Banking, transaksi setelah cut-off mendapat business date dan value date hari kerja berikutnya. | EN: `ValueDate` |
| Kapitalisasi bunga | Penambahan bunga ke saldo | Pemindahan akumulasi bunga harian (accrual) ke saldo rekening pada periode tertentu, misalnya akhir bulan, sehingga bunga tersebut ikut berbunga pada periode berikutnya. | EN: `InterestCapitalization` |
| Angsuran | Cicilan | Pembayaran berkala atas pinjaman atau pembiayaan, biasanya terdiri dari pokok dan bunga atau margin, dengan jadwal jatuh tempo. | EN: `Installment` |

### Manufaktur, ERP, dan usaha

| Istilah | Kepanjangan | Penjelasan singkat | Penamaan di kode |
|---|---|---|---|
| BOM | Bill of Materials | Daftar bahan baku, komponen, dan jumlahnya yang dibutuhkan untuk membuat satu unit produk jadi, bisa bertingkat. | EN: `BillOfMaterials` (atau `Bom`) |
| MRP | Material Requirements Planning | Perhitungan kebutuhan material berdasarkan rencana produksi, BOM, dan stok yang ada, untuk menentukan apa yang harus dibeli atau diproduksi dan kapan. Di capstone ERP dijalankan sebagai job malam. | EN: `MaterialRequirementsPlanning` (atau `Mrp`) |
| PR | Purchase Requisition | Permintaan pembelian internal dari bagian yang membutuhkan barang, yang perlu disetujui sebelum menjadi PO. (Jangan tertukar dengan pull request.) | EN: `PurchaseRequisition` |
| PO | Purchase Order | Dokumen pesanan pembelian resmi dari perusahaan ke supplier, berisi barang, jumlah, harga, dan syarat pengiriman. | EN: `PurchaseOrder` |
| DO | Delivery Order | Dokumen pengiriman barang dari penjual ke pembeli, dipakai sebagai dasar pengeluaran barang dari gudang dan penagihan. | EN: `DeliveryOrder` |
| SO | Sales Order | Pesanan penjualan dari customer yang sudah dikonfirmasi, dasar pembuatan DO dan invoice. | EN: `SalesOrder` |
| Goods receipt | Penerimaan barang | Pencatatan barang yang diterima dari supplier terhadap PO, yang menambah stok gudang. | EN: `GoodsReceipt` |
| Work order | Perintah kerja produksi | Perintah untuk memproduksi sejumlah produk, yang memicu konsumsi material sesuai BOM. | EN: `WorkOrder` |
| UoM | Unit of Measure | Satuan barang, misalnya pcs, kg, atau lembar, termasuk konversi antarsatuan. | EN: `UnitOfMeasure` |
| Stok opname | Penghitungan fisik persediaan | Kegiatan menghitung stok fisik di gudang lalu mencocokkannya dengan catatan sistem; selisihnya dibukukan sebagai penyesuaian. | EN: `StockCount` (atau `PhysicalInventory`) |
| Three-way match | Pencocokan tiga dokumen | Pemeriksaan sebelum invoice supplier dibayar: jumlah dan harga di invoice dicocokkan dengan PO dan goods receipt per baris, dengan toleransi tertentu. Selisih di luar toleransi menahan pembayaran. | EN: `ThreeWayMatch` |
| Reorder point | Titik pemesanan ulang | Batas stok yang memicu pembelian ulang, umumnya dihitung dari rata-rata pemakaian harian × lead time ditambah safety stock. | EN: `ReorderPoint` |
| Valuasi moving average | Metode rata-rata bergerak | Metode penilaian persediaan di mana harga pokok per unit dihitung ulang setiap ada penerimaan barang. | EN: `MovingAverageCost` |
| Tutup buku | Penutupan periode akuntansi | Proses mengunci transaksi pada suatu periode (bulanan atau tahunan) setelah semua jurnal dan penyesuaian selesai, sehingga laporan keuangan periode itu tidak berubah lagi. | EN: `PeriodClose` (mis. `FiscalPeriod.Close()`) |
| UMKM | Usaha Mikro, Kecil, dan Menengah | Kategori usaha berdasarkan kriteria modal usaha atau hasil penjualan tahunan yang diatur peraturan perundang-undangan. Pengguna sasaran capstone SaaS Booking (salon, barbershop, studio). | Tetap di teks; di kode biasanya cukup sebagai nilai enum, mis. `BusinessSize.Micro` |

### Data pribadi dan kesehatan

| Istilah | Kepanjangan | Penjelasan singkat | Penamaan di kode |
|---|---|---|---|
| UU PDP | Undang-Undang Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi | Undang-undang yang mengatur pemrosesan data pribadi, hak subjek data, kewajiban pengendali dan prosesor data, serta sanksinya. Masa penyesuaiannya berakhir Oktober 2024. Berdampak langsung pada desain sistem: dasar pemrosesan, retensi, enkripsi, dan masking. | EN: `PersonalData`, `Consent`, `DataSubjectRequest` |
| SATUSEHAT | (nama platform) | Platform ekosistem data kesehatan Kementerian Kesehatan yang menghubungkan fasilitas pelayanan kesehatan dan sistem rekam medis elektronik. Integrasinya memakai standar HL7 FHIR R4 dan autentikasi OAuth2 client credentials. | Tetap: `SatuSehat` (mis. `SatuSehatClient`) |
| FHIR | Fast Healthcare Interoperability Resources | Standar internasional dari HL7 untuk pertukaran data kesehatan, berbasis resource (mis. `Patient`, `Encounter`, `Observation`) yang diakses lewat REST API dengan JSON. | Tetap: `Fhir`; nama resource mengikuti standar FHIR (`Patient`, `Encounter`) |
| BPJS Kesehatan | Badan Penyelenggara Jaminan Sosial Kesehatan | Badan hukum publik penyelenggara program Jaminan Kesehatan Nasional (JKN). Sistem fasilitas kesehatan berintegrasi dengannya untuk keperluan seperti verifikasi kepesertaan dan klaim. | Tetap: `Bpjs` (mis. `BpjsMemberNumber`) |

---

← [Lampiran](README.md) · [Silabus](../SILABUS.md)
