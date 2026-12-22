# P02 · Rosetta Stone: satu konsep, tiga implementasi

> **Bagian:** 04 · Perbandingan · **Level:** Lanjut · **Estimasi:** ±3 jam · **Prasyarat:** Minimal menyelesaikan Bagian II di minimal dua track.

Saat seorang engineer yang terbiasa bekerja di Spring Boot berpindah ke ASP.NET Core atau NestJS—maupun sebaliknya—hambatan utamanya jarang terletak pada algoritma atau struktur data. Hambatan terbesarnya hampir selalu muncul pada proses menerjemahkan istilah harian, titik ekstensi framework, dan asumsi default runtime yang terasa tidak kasatmata. Sebuah pola yang terlihat alami di satu ekosistem sering kali berubah menjadi anti-pattern bila disalin mentah-mentah ke ekosistem lain.

Modul ini disusun sebagai Rosetta Stone rekayasa backend lintas tiga baseline repository: **ASP.NET Core 10 (C# 14, .NET 10)** pada sistem ERP manufaktur **PT Jati Rekaan Furnitama**, **Spring Boot 4.2 (Java 25)** pada core banking **Bank Kenari (PT Bank Kenari Nusantara)**, dan **NestJS 12 (TypeScript 7, Node.js 26)** pada SaaS reservasi multi-tenant **AntreRapi (PT Antre Rapi Nusantara)**. Alih-alih sekadar menyandingkan sintaks, kita membedah mekanisme internal, trade-off arsitektur, mode kegagalan nyata, dan edge case dari tiap implementasi.

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini dan seluruh latihan analisisnya, Anda diharapkan mampu:

1. **Memetakan** 20 konsep inti backend secara akurat lintas ASP.NET Core 10, Spring Boot 4.2, dan NestJS 12 beserta perbedaan mekanisme di balik layar, bukan sekadar padanan nama API.
2. **Menerjemahkan** kontrak endpoint HTTP POST, validasi DTO, dan format error RFC 9457 ke idiom asli masing-masing framework tanpa memicu bug presisi uang maupun celah mass assignment.
3. **Menganalisis** perbedaan mekanisme transaksi atomik, locking, dan pola [idempotency](../../05-lampiran/glosarium.md#idempotency) pada ketiga capstone beserta mode kegagalan concurrency dan perbedaan adapter in-memory versus PostgreSQL production.
4. **Menerapkan** verifikasi webhook HMAC-SHA256 secara constant-time yang bebas dari celah timing attack, bug parsing hex, dan celah replay attack.
5. **Mengevaluasi** strategi [integration test](../../05-lampiran/glosarium.md#integration-test) dan batasan operasional lintas stack—termasuk peran Virtual Threads, `spring-boot-starter-opentelemetry`, CORS, serta connection pooling—sebelum mengambil keputusan teknis di production.

---

## 1. Peta Rosetta Stone lintas framework dan model arsitektur

Mengapa terjemahan 1-ke-1 antar framework sering gagal? Karena setiap stack mewarisi filosofi runtime yang berbeda. ASP.NET Core 10 dibangun sebagai platform terpadu oleh Microsoft di atas .NET 10 CLR dengan Kestrel sebagai web server asynchronous yang sangat rapat integrasinya dengan pipeline middleware, [dependency injection](../../05-lampiran/glosarium.md#dependency-injection) bawaan, dan `DbContext`. Spring Boot 4.2 berjalan di atas JVM Java 25 dengan filosofi convention-over-configuration, mengandalkan auto-configuration, proxy [AOP](../../05-lampiran/glosarium.md#aop), dan ekosistem enterprise yang matang. Sementara itu, NestJS 12 berdiri di atas Node.js 26 yang bersifat single-threaded event loop untuk I/O non-blocking, lalu meminjam struktur modular berbasis [decorator](../../05-lampiran/glosarium.md#decorator) untuk menjaga keteraturan codebase TypeScript 7.

Perbedaan filosofi itu membuat dua komponen yang bernama mirip bisa punya biaya runtime dan perilaku kegagalan yang jauh berbeda. Ambil contoh konteks per request. Di ASP.NET Core, `Scoped` service dibuat satu kali per `HttpContext` oleh DI container dan diteruskan melalui parameter method atau constructor; alokasi memorinya sangat kecil dan tidak bergantung pada thread-local storage. Di Spring Boot 4.2 pada Java 25, developer tradisional memakai `ThreadLocal` melalui `SecurityContextHolder`, tetapi sejak kehadiran [Virtual Threads](../../05-lampiran/glosarium.md#virtual-threads) (`spring.threads.virtual.enabled=true`) dan API [`ScopedValue`](../../05-lampiran/glosarium.md#scopedvalue), pewarisan konteks menjadi jauh lebih aman dan hemat memori dibanding memaku ribuan thread platform. Di NestJS 12, mengubah service menjadi `Scope.REQUEST` justru memicu propagasi scope ke seluruh rantai dependency di atasnya sehingga container harus membuat ulang object graph di setiap request; itulah mengapa `AntreRapi` lebih memilih [`AsyncLocalStorage`](../../05-lampiran/glosarium.md#asynclocalstorage) atau penerusan eksplisit `tenantSlug` melalui parameter service.

Tabel berikut memetakan 20 konsep harian backend di ketiga stack sekaligus menandai perbedaan titik ekstensi utamanya.

| Konsep | ASP.NET Core 10 (C# 14, .NET 10) | Spring Boot 4.2 (Java 25) | NestJS 12 (TypeScript 7, Node.js 26) |
|---|---|---|---|
| **Entrypoint & Bootstrap** | `Program.cs` (`WebApplication.CreateBuilder`) | `@SpringBootApplication` + `SpringApplication.run` | `main.ts` (`NestFactory.create`) |
| **HTTP Routing** | Minimal API (`MapPost`) / `[ApiController]` | `@RestController` + `@PostMapping` | `@Controller` + `@Post()` |
| **Validasi Request DTO** | `AddValidation()` / `IEndpointFilter` / FluentValidation | Bean Validation (`@Valid`, `@NotBlank`, `@Positive`) | `ValidationPipe` / Standard Schema (Zod) |
| **DI Registration & Scope** | `AddScoped<T>`, `AddSingleton<T>`, `AddTransient<T>` | `@Service`, `@Repository`, `@Bean` (default singleton) | `@Injectable()` + `providers` di `@Module` |
| **Konfigurasi Typed** | `IOptions<T>` + `BindConfiguration` | `@ConfigurationProperties` (Java record) | `@nestjs/config` + validasi Zod saat startup |
| **Error [RFC 9457](../../05-lampiran/glosarium.md#rfc-9457)** | `IExceptionHandler` + `Results.Problem` | `@RestControllerAdvice` + `ProblemDetail` | `ExceptionFilter` + object [Problem Details](../../05-lampiran/glosarium.md#problem-details) |
| **Data Access / ORM** | EF Core 10 (`DbContext`, `DbSet<T>`) — [Data Mapper](../../05-lampiran/glosarium.md#data-mapper) | Spring Data JPA / Hibernate (`JpaRepository`) | Prisma 7 (`PrismaClient`) atau query builder `pg` |
| **Transaksi Database** | `BeginTransactionAsync()` / Unit of Work `SaveChangesAsync()` | `@Transactional` (proxy AOP) / `TransactionTemplate` | `prisma.$transaction(...)` / `BEGIN...COMMIT` pada `pg` |
| **AuthN / AuthZ** | `AddAuthentication` + `[Authorize(Policy = "...")]` | `SecurityFilterChain` + `@PreAuthorize` | `@UseGuards(JwtAuthGuard, RolesGuard)` + CASL |
| **Request / Tenant Context** | `HttpContext.Items` / Scoped `ITenantContext` | `ScopedValue` / `SecurityContextHolder` | `AsyncLocalStorage` / parameter eksplisit |
| **Concurrency & Async** | `async/await` + `Task` + `CancellationToken` | Virtual Threads (Java 25) / `StructuredTaskScope` | Event loop + `Promise` + `AbortSignal` |
| **Logging Terstruktur** | `ILogger<T>` / Serilog JSON | SLF4J + Logback JSON | `Logger` / `nestjs-pino` (`pino-http`) |
| **Observability ([OpenTelemetry](../../05-lampiran/glosarium.md#opentelemetry))** | `OpenTelemetry.Extensions.Hosting` | `spring-boot-starter-opentelemetry` | `@opentelemetry/sdk-node` |
| **Health Check** | `MapHealthChecks("/health")` | Spring Boot Actuator (`/actuator/health`) | `@nestjs/terminus` (`HealthCheckService`) |
| **Background Worker** | `BackgroundService` / `Channel<T>` | `@Scheduled` / Spring Batch / Kafka consumer | `@nestjs/bullmq` / `@nestjs/schedule` |
| **Messaging & Event** | RabbitMQ / Azure Service Bus / [Outbox pattern](../../05-lampiran/glosarium.md#outbox-pattern) | Apache Kafka / RabbitMQ / Debezium outbox | `@nats-io/jetstream` / BullMQ / outbox |
| **Rate Limiting** | `AddRateLimiter` (`RateLimiterPartition`) | Bucket4j / Resilience4j RateLimiter | `@nestjs/throttler` (`ThrottlerGuard`) + `ioredis` |
| **Browser Security ([CORS](../../05-lampiran/glosarium.md#cors))** | `AddCors` + `app.UseCors()` | `CorsConfigurationSource` di `SecurityFilterChain` | `app.enableCors(...)` / opsi Fastify |
| **Integration Testing** | `WebApplicationFactory<Program>` + xUnit | `@SpringBootTest` + `MockMvc` + [Testcontainers](../../05-lampiran/glosarium.md#testcontainers) | `@nestjs/testing` + Supertest + Vitest |
| **AOT / Footprint Ringan** | `PublishAot=true` (Native AOT) | GraalVM Native Image / AppCDS | Bundling SWC/esbuild + Fastify adapter |

Diagram alur berikut menunjukkan cara berpikir yang sehat saat Anda menerjemahkan kebutuhan bisnis yang sama ke tiga arsitektur berbeda. Perhatikan bahwa kita selalu berangkat dari kontrak perilaku dan jaminan kegagalan, bukan dari nama class di stack asal.

```mermaid
flowchart TD
    REQ["Kebutuhan bisnis identik: mutasi atomik dan idempoten"] --> SPEC["Tetapkan kontrak perilaku: DTO valid, RFC 9457, ACID, audit"]
    SPEC --> NET["ASP.NET Core 10: Minimal API, AddValidation, DbContext, Results.Problem"]
    SPEC --> SB["Spring Boot 4.2: RestController, Bean Validation, Transactional, ProblemDetail"]
    SPEC --> NJ["NestJS 12: Controller, Zod Pipe, pg atau Prisma tx, ExceptionFilter"]
    NET --> VER["Uji kontrak via WebApplicationFactory dan Testcontainers"]
    SB --> VER2["Uji kontrak via MockMvc dan ServiceConnection"]
    NJ --> VER3["Uji kontrak via TestingModule, Supertest, dan Vitest"]
```

Ada satu kesalahpahaman klasik yang sering muncul saat membaca tabel pemetaan lintas stack, yaitu mencampuradukkan tanggung jawab runtime dengan tanggung jawab infrastruktur eksternal. Pertama, pada baris **Observability**, Spring Boot 4.2 memperkenalkan `spring-boot-starter-opentelemetry` sebagai titik integrasi utama OpenTelemetry agar trace, metric, dan log terhubung secara konsisten tanpa merakit banyak bridge terpisah secara manual. Kedua, pada baris **Browser Security (CORS)**, kebijakan `CORS` murni ditegakkan oleh browser (user agent) untuk melindungi pengguna dari pembacaan respons lintas origin; client non-browser seperti `curl`, aplikasi mobile native, atau server payment gateway yang mengirim webhook sama sekali tidak menegakkan CORS, sehingga CORS bukan pengganti autentikasi maupun otorisasi API. Ketiga, pada deployment **AntreRapi** di GCP, Cloud SQL Auth Proxy bukan connection pooler—alat ini hanya mengurus autentikasi IAM dan terowongan terenkripsi menuju instance Cloud SQL. Manajemen [connection pooling](../../05-lampiran/glosarium.md#connection-pooling) tetap wajib dilakukan di sisi aplikasi (`Npgsql` pool, HikariCP, atau `pg.Pool`) atau melalui PgBouncer di depan database.

Untuk pendalaman mekanisme internal tiap baris tabel di atas, Anda dapat langsung menelusuri modul [P03 · Dependency injection & lifecycle](../P03-dependency-injection-dan-lifecycle/README.md), [P04 · Request pipeline](../P04-request-pipeline/README.md), [P05 · Data access & ORM](../P05-data-access-dan-orm/README.md), [P06 · Model concurrency](../P06-model-concurrency/README.md), [P07 · Security & testing](../P07-security-dan-testing/README.md), serta [P08 · Performa & footprint](../P08-performa-dan-footprint/README.md).

---

## 2. Studi 1: Endpoint POST, validasi DTO, dan error RFC 9457

Pada setiap aplikasi bisnis, batas masuk HTTP adalah garis pertahanan pertama. Di **PT Jati Rekaan Furnitama**, endpoint pembuatan tagihan tidak boleh menerima nomor faktur kosong atau nominal DPP bernilai negatif. Di **Bank Kenari**, validasi payload finansial harus mencegah angka `amount` melebihi 2 desimal atau memakai representasi floating-point yang merusak presisi rupiah. Di **AntreRapi**, endpoint pembuatan booking harus menolak properti liar yang tidak dikenal agar client tidak bisa menyelipkan field seperti `status: "CONFIRMED"` atau `tenantId` milik usaha lain.

Semua stack tersebut bisa mengembalikan format error standar [RFC 9457](../../05-lampiran/glosarium.md#rfc-9457) (`application/problem+json`) dengan properti wajib `type`, `title`, `status`, `detail`, dan `instance`, ditambah ekstensi seperti `errors` untuk kesalahan validasi per field. Namun, cara framework melakukan binding payload JSON ke DTO, menjalankan validator, lalu mengubah exception menjadi HTTP 400 atau 422 sangat berbeda. Mari kita bandingkan implementasi idiomatis untuk endpoint pembuatan tagihan di ketiga baseline versi.

### ASP.NET Core 10 (C# 14, .NET 10)

```csharp
// File: src/MiniErp.Api/Invoices/CreateInvoiceEndpoint.cs (ilustrasi baseline .NET 10)
using System.ComponentModel.DataAnnotations;

public sealed record CreateInvoiceRequest(
    [property: Required, StringLength(32, MinimumLength = 4)] string InvoiceNo,
    [property: Range(typeof(decimal), "1000", "1000000000")] decimal Amount);

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddProblemDetails();
builder.Services.AddValidation();

var app = builder.Build();
app.UseExceptionHandler();
app.UseStatusCodePages();

app.MapPost("/api/v1/invoices", (CreateInvoiceRequest req) =>
{
    var ppn = Math.Round(req.Amount * 0.12m, 0, MidpointRounding.AwayFromZero);
    return Results.Created(
        $"/api/v1/invoices/{req.InvoiceNo}",
        new { req.InvoiceNo, dppIdr = req.Amount, ppnIdr = ppn, totalIdr = req.Amount + ppn });
});
```

Perhatikan dua detail krusial pada contoh C# 14 di atas. Pertama, atribut `[Range(typeof(decimal), ...)]` jauh lebih aman dibanding `[Range(1000, ...)]` bertipe `double` karena nilai batas langsung dievaluasi sebagai `decimal` tanpa konversi biner. Kedua, pada ASP.NET Core generasi sebelumnya, Minimal API tidak menjalankan validasi `DataAnnotations` secara otomatis seperti `[ApiController]`. Di .NET 10, `builder.Services.AddValidation()` mengaktifkan source generator validasi untuk Minimal API yang otomatis mengembalikan `ValidationProblem` berformat RFC 9457. Bandingkan dengan capstone [`Program.cs`](../../01-aspnet-core/capstone-erp-manufaktur/kode/src/MiniErp.Api/Program.cs) di mana endpoint ERP memetakan `ServiceOutcome` secara eksplisit ke `Results.Problem` untuk pelanggaran aturan bisnis seperti self-approval (`BR-07`) atau toleransi penerimaan barang (`BR-09`).

### Spring Boot 4.2 (Java 25)

```java
// File: src/main/java/com/example/corebanking/InvoiceController.java (ilustrasi baseline Spring Boot 4.2)
package com.example.corebanking;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.net.URI;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/invoices")
public class InvoiceController {
    public record CreateInvoiceRequest(
        @NotBlank @Size(min = 4, max = 32) String invoiceNo,
        @DecimalMin("1000.00") @DecimalMax("1000000000.00")
        @Digits(integer = 10, fraction = 2) BigDecimal amount
    ) {}

    public record InvoiceResponse(String invoiceNo, BigDecimal amount) {}

    @PostMapping
    public ResponseEntity<InvoiceResponse> create(@Valid @RequestBody CreateInvoiceRequest req) {
        return ResponseEntity.created(URI.create("/api/v1/invoices/" + req.invoiceNo()))
            .body(new InvoiceResponse(req.invoiceNo(), req.amount()));
    }
}
```

Di Bank Kenari (Spring Boot 4.2), pemetaan payload memakai `BigDecimal` yang dikombinasikan dengan `@Digits(integer = 10, fraction = 2)` agar angka seperti `15000.125` langsung ditolak di pintu masuk, sejalan dengan validasi skala pada `CoreBankingService.validateAmountScale`. Saat `spring.mvc.problemdetails.enabled=true` diaktifkan dan kita menambahkan `@RestControllerAdvice` yang mewarisi `ResponseEntityExceptionHandler`, `MethodArgumentNotValidException` otomatis dirender sebagai `ProblemDetail` RFC 9457. Untuk pelanggaran aturan bisnis lanjutan, Anda bisa melempar exception domain yang dipetakan secara konsisten di advice global—jauh lebih bersih daripada menyebar `ResponseStatusException` dengan string pesan mentah di seluruh service.

### NestJS 12 (TypeScript 7, Node.js 26)

```typescript
// File: src/invoices/invoice.controller.ts (ilustrasi baseline NestJS 12 + Zod)
import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';
import { z } from 'zod';

const CreateInvoiceSchema = z
  .object({
    invoiceNo: z.string().trim().min(4).max(32),
    // Nominal rupiah diterima sebagai integer minor unit agar bebas error floating-point IEEE 754.
    amountIdr: z.number().int().min(1000).max(1_000_000_000),
  })
  .strict();

type CreateInvoiceDto = z.infer<typeof CreateInvoiceSchema>;

@Controller('v1/invoices')
export class InvoiceController {
  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() rawBody: unknown): CreateInvoiceDto {
    const parsed = CreateInvoiceSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({
        type: 'https://antrerapi.test/errors/validation-failed',
        title: 'Payload tidak valid',
        status: HttpStatus.BAD_REQUEST,
        detail: 'Periksa field yang dikirim sesuai kontrak API.',
        errors: parsed.error.flatten().fieldErrors,
      });
    }
    return parsed.data;
  }
}
```

Implementasi di **AntreRapi** sengaja memakai **Zod** (`zod` 4.x) dengan `.strict()`, mengikuti pola yang sama di [`saas-booking.controller.ts`](../../03-nestjs/capstone-saas-booking/kode/src/saas-booking.controller.ts). Mengapa pendekatan schema-first ini penting di TypeScript 7? Karena tipe statis TypeScript hilang sepenuhnya saat di-compile ke JavaScript yang dijalankan Node.js 26. Jika Anda menulis `@Body() dto: CreateInvoiceDto` tanpa runtime validator seperti Zod atau `ValidationPipe` (`whitelist: true`, `forbidNonWhitelisted: true`), TypeScript sama sekali tidak melindungi server dari payload JSON yang korup. Perhatikan juga bahwa nilai uang menggunakan `amountIdr` integer (satuan rupiah penuh atau minor unit), bukan `number` desimal bebas, karena `0.1 + 0.2 !== 0.3` pada IEEE 754.

| Aspek Validasi & RFC 9457 | ASP.NET Core 10 | Spring Boot 4.2 | NestJS 12 |
|---|---|---|---|
| **Mekanisme utama** | `AddValidation()` / FluentValidation + filter | Bean Validation (`jakarta.validation`) + Hibernate Validator | `ValidationPipe` (`class-validator`) atau Zod (`safeParse` / pipe) |
| **Proteksi properti liar (mass assignment)** | Aman by default saat binding ke record DTO | Aman by default untuk field yang tidak ada; waspadai binding ke entity JPA | Wajib `.strict()` (Zod) atau `forbidNonWhitelisted: true` (`ValidationPipe`) |
| **Penanganan angka uang di JSON** | `decimal` (128-bit base-10), hindari `double` | `BigDecimal` + `@Digits` (waspadai JSON float ke `BigDecimal` tanpa exact check) | `bigint`/integer minor unit atau string desimal + library desimal |
| **Default status error validasi** | HTTP `400 Bad Request` (`ValidationProblemDetails`) | HTTP `400 Bad Request` (`ProblemDetail` jika diaktifkan) | HTTP `400 Bad Request` (perlu `ExceptionFilter` global untuk seragam RFC 9457) |
| **Mode kegagalan paling umum** | Lupa memanggil `AddValidation()` di Minimal API sehingga field null lolos | Mengembalikan stack trace / struktur error Spring default karena `problemdetails` mati | Mengandalkan interface TypeScript saja tanpa schema runtime, sehingga validasi nol di runtime |

Pendalaman lengkap mengenai validasi dan dokumentasi OpenAPI tersedia di modul bagian 21 masing-masing track: [M21 ASP.NET Core](../../01-aspnet-core/bagian-2-fondasi-framework/21-validation-error-handling-dan-dokumentasi-api/README.md), [M21 Spring Boot](../../02-spring-boot/bagian-2-fondasi-framework/21-validation-error-handling-dan-dokumentasi-api/README.md), dan [M21 NestJS](../../03-nestjs/bagian-2-fondasi-framework/21-validation-error-handling-dan-dokumentasi-api/README.md).

---

## 3. Studi 2: Transaksi atomik, locking, dan idempotency key

Di jaringan dunia nyata, timeout bukan berarti transaksi gagal. Ketika staf gudang **PT Jati Rekaan Furnitama** menekan tombol kirim untuk goods receipt di koneksi seluler pabrik Jepara, atau saat aplikasi mitra mengirim transfer ke **Bank Kenari**, atau ketika pelanggan salon di **AntreRapi** mengklik tombol bayar DP dua kali karena halaman lambat, server bisa menerima request yang identik secara berulang atau bahkan bersamaan dalam hitungan milidetik.

Oleh karena itu, pola **idempotency** tidak cukup hanya memeriksa `if (exists) return cached`. Sebuah implementasi production wajib menjamin tiga properti sekaligus: (1) **payload fingerprint** berbasis SHA-256 agar pemakaian ulang `Idempotency-Key` dengan nominal atau target berbeda ditolak dengan HTTP `409 Conflict` atau `422 Unprocessable Entity`; (2) **atomisitas transaksi** agar perubahan saldo/stok dan pencatatan kunci idempotency selalu di-commit atau di-rollback bersama; serta (3) **proteksi race condition** agar dua request paralel dengan kunci yang sama atau mengarah pada resource yang sama tidak saling menimpa.

```mermaid
sequenceDiagram
    autonumber
    participant C as Client / Mitra
    participant API as Backend Service
    participant DB as PostgreSQL

    C->>API: POST + Idempotency-Key + Payload
    API->>API: Hitung SHA-256 requestHash
    API->>DB: BEGIN transaksi + lock deterministik
    DB-->>API: Cek baris idempotency_records
    alt Key sudah ada dan hash sama
        API->>DB: COMMIT
        API-->>C: 200 OK replay hasil tersimpan
    else Key sudah ada tetapi hash berbeda
        API->>DB: ROLLBACK
        API-->>C: 409 Conflict payload mismatch
    else Key belum ada
        API->>DB: Mutasi domain + INSERT idempotency_records
        API->>DB: COMMIT
        API-->>C: 201 Created hasil baru
    end
```

Mari kita lihat bagaimana ketiga capstone mengimplementasikan mekanisme ini beserta celah nyata yang patut Anda waspadai ketika berpindah dari kode M1 ke production.

### ASP.NET Core 10 + EF Core 10 (PT Jati Rekaan Furnitama)

```csharp
// File: src/MiniErp.Api/ErpM1Service.cs (pola transaksi & idempotency disederhanakan dari GR)
public async Task<ServiceOutcome> RecordGoodsReceiptTxAsync(
    string idempotencyKey, GoodsReceiptRequest req, CancellationToken ct)
{
    if (string.IsNullOrWhiteSpace(idempotencyKey))
        return new ServiceOutcome(false, 400, "idempotency/missing-key", "Header Idempotency-Key wajib diisi.");

    var hash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes($"{req.PoId}:{req.Qty}")));
    await using var tx = await db.Database.BeginTransactionAsync(ct);

    var existing = await db.Idempotencies.AsNoTracking()
        .FirstOrDefaultAsync(x => x.Key == idempotencyKey, ct);
    if (existing is not null)
    {
        if (existing.RequestHash != hash)
            return new ServiceOutcome(false, 409, "idempotency/payload-mismatch", "Idempotency-Key dipakai dengan payload berbeda.");
        return new ServiceOutcome(true, 200, "ok", "GR replay idempoten.", JsonSerializer.Deserialize<PurchaseOrder>(existing.ResponseJson));
    }

    var po = await db.PurchaseOrders.FirstOrDefaultAsync(x => x.Id == req.PoId, ct);
    if (po is null) return new ServiceOutcome(false, 404, "po/not-found", "PO tidak ditemukan.");
    if (po.ReceivedQty + req.Qty > (int)Math.Floor(po.OrderedQty * 1.05m))
        return new ServiceOutcome(false, 422, "gr/tolerance-exceeded", "Melebihi toleransi 5% PO (BR-09).");

    po.ReceivedQty += req.Qty;
    db.Idempotencies.Add(new ErpIdempotency { Key = idempotencyKey, RequestHash = hash, ResponseJson = JsonSerializer.Serialize(po) });

    try
    {
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        return new ServiceOutcome(true, 200, "ok", "GR dicatat.", po);
    }
    catch (DbUpdateException)
    {
        await tx.RollbackAsync(ct);
        // Tangani balapan dua request identik lewat unique constraint Key di database.
        return new ServiceOutcome(false, 409, "idempotency/concurrent-request", "Request duplikat sedang diproses.");
    }
}
```

Bandingkan kode production di atas dengan kode demo M1 pada [`ErpM1Service.cs`](../../01-aspnet-core/capstone-erp-manufaktur/kode/src/MiniErp.Api/ErpM1Service.cs). Pada versi M1 SQLite, `RecordGoodsReceiptAsync` memanggil `db.SaveChangesAsync()` tanpa `BeginTransactionAsync()` eksplisit dan tanpa blok `try/catch (DbUpdateException)`, sedangkan `IssueStockAsync` memakai `SemaphoreSlim` di dalam memori proses. Di satu container SQLite hal itu masih lulus uji fungsional, tetapi begitu PT Jati Rekaan Furnitama men-deploy dua replica container di balik load balancer, `SemaphoreSlim` gagal melindungi stok lintas pod. Di production PostgreSQL, proteksi wajib pindah ke database melalui transaksi eksplisit, unique constraint pada kolom `Key`, serta [optimistic locking](../../05-lampiran/glosarium.md#optimistic-locking) (`RowVersion`/`xmin`) atau [pessimistic locking](../../05-lampiran/glosarium.md#pessimistic-locking) (`SELECT ... FOR UPDATE`).

### Spring Boot 4.2 + Spring Data JPA (Bank Kenari)

```java
// File: src/main/java/com/example/corebanking/CoreBankingService.java (ringkasan metode transfer)
@Transactional(rollbackFor = Exception.class)
public TxResult transfer(String idempotencyKey, String fromNo, String toNo, BigDecimal amount) {
    if (idempotencyKey == null || idempotencyKey.isBlank()) {
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Header Idempotency-Key wajib diisi.");
    }
    validateAmountScale(amount);

    String hash = sha256(fromNo + ":" + toNo + ":" + amount.toPlainString());
    var existing = idempotencyRepo.findById(idempotencyKey);
    if (existing.isPresent()) {
        if (!existing.get().getRequestHash().equals(hash)) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "BR-12: Body berbeda untuk Idempotency-Key sama.");
        }
        var src = accountRepo.findById(fromNo).orElseThrow();
        return new TxResult(existing.get().getTxRef(), "POSTED", src.getBalance(), toAmountIdr(amount));
    }

    // Urutan lock deterministik mencegah deadlock saat A->B dan B->A berjalan bersamaan.
    String firstNo = fromNo.compareTo(toNo) <= 0 ? fromNo : toNo;
    String secondNo = fromNo.compareTo(toNo) <= 0 ? toNo : fromNo;
    var first = accountRepo.findByAccountNoForUpdate(firstNo).orElseThrow();
    var second = accountRepo.findByAccountNoForUpdate(secondNo).orElseThrow();
    var source = fromNo.equals(firstNo) ? first : second;
    var target = toNo.equals(firstNo) ? first : second;

    if (source.getBalance().subtract(amount).compareTo(MIN_BALANCE) < 0) {
        throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "BR-08: Saldo pengirim kurang.");
    }

    source.setBalance(source.getBalance().subtract(amount));
    target.setBalance(target.getBalance().add(amount));
    accountRepo.save(source);
    accountRepo.save(target);

    String txRef = "TRF-" + UUID.randomUUID().toString().substring(0, 8);
    journalRepo.save(new JournalEntryEntity(txRef, "2-1000", "2-1000", amount));
    idempotencyRepo.save(new IdempotencyEntity(idempotencyKey, hash, txRef));
    return new TxResult(txRef, "POSTED", source.getBalance(), toAmountIdr(amount));
}
```

Potongan dari [`CoreBankingService.java`](../../02-spring-boot/capstone-core-banking/kode/src/main/java/com/example/corebanking/CoreBankingService.java) di atas memperlihatkan teknik bank klasik yang sangat penting: **deterministic lock ordering**. Jika nasabah A mentransfer ke nasabah B bersamaan dengan nasabah B mentransfer ke nasabah A, penguncian baris tanpa urutan tetap akan memicu [deadlock](../../05-lampiran/glosarium.md#deadlock). Dengan selalu mengunci nomor rekening yang lebih kecil lebih dulu (`fromNo.compareTo(toNo) <= 0`), siklus tunggu melingkar terhapus seluruhnya.

Di balik kemudahan `@Transactional`, Spring Boot menyimpan dua jebakan besar. Pertama, secara default Spring hanya melakukan rollback untuk `RuntimeException` dan `Error`, bukan checked exception—itulah alasan Bank Kenari menulis `@Transactional(rollbackFor = Exception.class)`. Kedua, `@Transactional` bekerja lewat dynamic proxy AOP; memanggil `this.transfer(...)` dari method lain di dalam class yang sama akan **melewati proxy** sehingga transaksi sama sekali tidak aktif. Untuk kasus pemanggilan internal atau transaksi singkat di sekitar panggilan HTTP eksternal, gunakan `TransactionTemplate` agar batas transaksi tetap eksplisit dan tidak menahan koneksi HikariCP selama menunggu respons jaringan pihak ketiga.

### NestJS 12 + PostgreSQL `pg` (AntreRapi)

```typescript
// File: src/pg-capstone.repository.ts (potongan produksi PostgreSQL dengan RLS & advisory lock)
async createBooking(input: CreatePgBookingInput) {
  const fingerprint = this.computeFingerprint(input);
  const client = await this.pool.connect();

  try {
    await client.query('BEGIN');
    // Isolasi multi-tenant berlaku lokal pada transaksi ini via FORCE RLS.
    await client.query("SELECT set_config('app.tenant_id', $1, true)", [input.tenantId]);
    // Advisory lock berbasis transaksi menghindari double-booking slot tanpa lock tabel global.
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
      `${input.tenantId}:${input.serviceId}:${input.slotStartIso}`,
    ]);

    const existingIdemp = await client.query(
      'SELECT * FROM capstone_bookings WHERE tenant_id = $1 AND idempotency_key = $2',
      [input.tenantId, input.idempotencyKey],
    );
    if (existingIdemp.rows[0]) {
      if (existingIdemp.rows[0].payload_hash !== fingerprint) {
        throw new ConflictException('Idempotency key sudah dipakai untuk payload berbeda.');
      }
      await client.query('COMMIT');
      return { booking: existingIdemp.rows[0], replayed: true };
    }

    const existingSlot = await client.query(
      'SELECT id FROM capstone_bookings WHERE tenant_id = $1 AND service_id = $2 AND slot_start = $3::timestamptz',
      [input.tenantId, input.serviceId, input.slotStartIso],
    );
    if (existingSlot.rowCount && existingSlot.rowCount > 0) {
      throw new ConflictException('Slot sudah dipesan oleh pelanggan lain.');
    }

    const inserted = await client.query(
      `INSERT INTO capstone_bookings
         (id, tenant_id, service_id, slot_start, customer_name, status, version, idempotency_key, payload_hash)
       VALUES ($1, $2, $3, $4::timestamptz, $5, 'CONFIRMED', 1, $6, $7)
       RETURNING *`,
      [`bkg_${randomUUID().slice(0, 8)}`, input.tenantId, input.serviceId, input.slotStartIso,
        input.customerName, input.idempotencyKey, fingerprint],
    );
    await client.query('COMMIT');
    return { booking: inserted.rows[0]!, replayed: false };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
```

Implementasi [`pg-capstone.repository.ts`](../../03-nestjs/capstone-saas-booking/kode/src/pg-capstone.repository.ts) memperlihatkan tiga hal yang wajib dikuasai developer SaaS di NestJS 12:
1. **Perbedaan adapter `InMemory` vs PostgreSQL:** Pada `saas-booking.service.ts`, peta `this.locks = new Map()` dan `this.idempotency = new Map()` hanya cocok untuk unit test cepat di satu proses Node.js. Begitu berjalan multi-instance di Cloud Run, data `Map` tidak terbagi dan hilang saat container scale-to-zero.
2. **Isolasi multi-tenant di level database:** Parameter ketiga `true` pada `set_config('app.tenant_id', $1, true)` memastikan variabel sesi [Row-Level Security (RLS)](../../05-lampiran/glosarium.md#row-level-security) hanya hidup selama transaksi berlangsung (`is_local = true`). Jika lupa menulis `true`, koneksi yang dikembalikan ke `pg.Pool` bisa membocorkan data tenant sebelumnya ke request tenant berikutnya.
3. **[Advisory lock](../../05-lampiran/glosarium.md#advisory-lock) + unique constraint:** `pg_advisory_xact_lock` menserialisasi transaksi untuk kombinasi `(tenantId, serviceId, slotStartIso)` dan otomatis dilepas saat `COMMIT`/`ROLLBACK`. Namun, karena fungsi `hashtext()` bersifat 32-bit dan bisa mengalami kolisi hash, unique constraint atau exclusion constraint PostgreSQL (`tstzrange` + `&&`) tetap harus menjadi benteng terakhir.

Untuk rincian locking, isolation level, dan retry idempoten di masing-masing track, buka [M25 ASP.NET Core](../../01-aspnet-core/bagian-2-fondasi-framework/25-data-access-transaksi-concurrency-dan-idempotency/README.md), [M25 Spring Boot](../../02-spring-boot/bagian-2-fondasi-framework/25-data-access-transaksi-concurrency-dan-idempotency/README.md), dan [M25 NestJS](../../03-nestjs/bagian-2-fondasi-framework/25-data-access-transaksi-concurrency-dan-idempotency/README.md).

---

## 4. Studi 3: Verifikasi webhook HMAC-SHA256 secara constant-time

Ketiga capstone sama-sama menerima callback webhook dari pihak eksternal: kurir logistik pada **PT Jati Rekaan Furnitama**, notifikasi status pembayaran pada **Bank Kenari**, serta webhook payment gateway pada **AntreRapi**. Pada semua kasus ini, verifikasi [HMAC](../../05-lampiran/glosarium.md#hmac) adalah benteng autentikasi utama karena pengirim webhook tidak memakai session cookie browser maupun OAuth token pengguna akhir.

Kesalahan paling fatal yang sering muncul ketika menerjemahkan kode webhook lintas framework ada tiga: (1) menghitung HMAC dari hasil `JSON.stringify(req.body)` ulang alih-alih byte mentah (`rawBody`), padahal perubahan spasi atau urutan key JSON saja sudah mengubah digest; (2) membandingkan string signature dengan operator `==` atau `equals()` yang berhenti pada byte pertama yang berbeda sehingga membuka celah timing attack; serta (3) mengabaikan perbedaan perilaku fungsi hex decoder tiap runtime ketika menerima input yang rusak.

### ASP.NET Core 10 (C# 14, .NET 10)

```csharp
// File: src/MiniErp.Api/Webhooks/HmacWebhookVerifier.cs (ilustrasi baseline .NET 10)
using System.Security.Cryptography;
using System.Text;

public static class HmacWebhookVerifier
{
    public static bool VerifyHmacSha256(ReadOnlySpan<byte> rawBody, string secret, string? signatureHex)
    {
        if (string.IsNullOrEmpty(signatureHex) || signatureHex.Length != 64)
            return false;

        byte[] actual;
        try
        {
            actual = Convert.FromHexString(signatureHex);
        }
        catch (FormatException)
        {
            return false;
        }

        byte[] expected = HMACSHA256.HashData(Encoding.UTF8.GetBytes(secret), rawBody);
        return expected.Length == actual.Length && CryptographicOperations.FixedTimeEquals(expected, actual);
    }
}
```

### Spring Boot 4.2 (Java 25)

```java
// File: src/main/java/com/example/corebanking/HmacWebhookVerifier.java (ilustrasi baseline Java 25)
package com.example.corebanking;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.util.HexFormat;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

public final class HmacWebhookVerifier {
    private HmacWebhookVerifier() {}

    public static boolean verifyHmacSha256(byte[] rawBody, String secret, String signatureHex) {
        if (signatureHex == null || signatureHex.length() != 64) {
            return false;
        }
        final byte[] actual;
        try {
            actual = HexFormat.of().parseHex(signatureHex);
        } catch (IllegalArgumentException ex) {
            return false;
        }
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            byte[] expected = mac.doFinal(rawBody);
            return MessageDigest.isEqual(expected, actual);
        } catch (GeneralSecurityException ex) {
            throw new IllegalStateException("Algoritma HmacSHA256 tidak tersedia di runtime.", ex);
        }
    }
}
```

### NestJS 12 (TypeScript 7, Node.js 26)

```typescript
// File: src/webhooks/hmac-webhook.verifier.ts (ilustrasi baseline Node.js 26)
import { createHmac, timingSafeEqual } from 'node:crypto';

const HEX_64_REGEX = /^[0-9a-f]{64}$/i;

export function verifyHmacSha256(
  rawBody: Buffer,
  secret: string,
  signatureHex: string | undefined,
): boolean {
  if (!signatureHex || !HEX_64_REGEX.test(signatureHex)) {
    return false;
  }
  const expected = createHmac('sha256', secret).update(rawBody).digest();
  const actual = Buffer.from(signatureHex, 'hex');
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
```

Perhatikan satu perbedaan perilaku halus yang jarang disadari saat berpindah bahasa. Di C#, `Convert.FromHexString` langsung melempar `FormatException` bila ada satu karakter non-hex; di Java 25, `HexFormat.of().parseHex` juga melempar `IllegalArgumentException`. Jika tidak dibungkus `try/catch`, request penyerang dengan header `X-Signature: bukan-hex` akan berubah menjadi HTTP `500 Internal Server Error` yang mengotori metrik ketersediaan Anda, bukan HTTP `401 Unauthorized`. Sebaliknya, di Node.js 26, `Buffer.from('aabbzz', 'hex')` **tidak melempar error**—ia berhenti diam-diam pada pasangan karakter invalid pertama sehingga menghasilkan buffer terpotong. Itulah mengapa pengecekan regex `/^[0-9a-f]{64}$/i` sebelum decoding wajib ditulis di TypeScript, dan mengapa kita juga harus memverifikasi kesamaan `expected.length === actual.length` sebelum memanggil `timingSafeEqual` (karena fungsi ini melempar `RangeError` bila panjang kedua buffer berbeda).

Selain verifikasi tanda tangan, endpoint webhook di production wajib menambal tiga celah lain: (1) **raw body capture** (di ASP.NET Core dengan `EnableBuffering()`, di Spring dengan membaca `byte[]` via filter caching body, dan di NestJS 12 dengan opsi `rawBody: true` di `NestFactory.create`); (2) **replay window** dengan memeriksa header timestamp agar payload valid lama yang dicuri tidak bisa diputar ulang berhari-hari kemudian; serta (3) **dual-secret rotation** selama masa transisi pergantian kunci rahasia. Materi hardening lengkap bisa Anda baca di [M28 ASP.NET Core](../../01-aspnet-core/bagian-3-production-ready/28-security-hardening-dan-kepatuhan/README.md), [M28 Spring Boot](../../02-spring-boot/bagian-3-production-ready/28-security-hardening-dan-kepatuhan/README.md), dan [M28 NestJS](../../03-nestjs/bagian-3-production-ready/28-security-hardening-dan-kepatuhan/README.md).

---

## 5. Studi 4: Strategi integration test, adapter production, dan trade-off operasional

Perbandingan terakhir menyentuh bagaimana kita membuktikan bahwa routing, validasi, transaksi database, RLS, filter error RFC 9457, dan verifikasi webhook benar-benar bekerja bersama tanpa mengandalkan mock berlebihan. Mock berguna untuk unit test aturan bisnis murni (seperti menghitung PPN 12% atau bunga harian tabungan), tetapi mock sama sekali tidak bisa menangkap salah ketik SQL, konfigurasi `FORCE RLS` yang lupa dipasang, proxy `@Transactional` yang terlewat, atau exception validasi yang tidak berubah menjadi `ProblemDetail`.

| Dimensi Integration Test | ASP.NET Core 10 | Spring Boot 4.2 | NestJS 12 |
|---|---|---|---|
| **Harness HTTP in-memory** | `WebApplicationFactory<Program>` + `HttpClient` asli melalui pipeline Kestrel in-memory | `@SpringBootTest` + `MockMvc` (mock servlet) atau `RestTestClient` / server acak | `Test.createTestingModule(...)` + `app.init()` + Supertest |
| **Test Runner utama** | xUnit (`Microsoft.NET.Test.Sdk`) | JUnit 5 (via `spring-boot-starter-test` / `webmvc-test`) | Vitest 5 (`@swc/core` / `unplugin-swc`) |
| **Integrasi Testcontainers** | `Testcontainers.PostgreSql` + override `ConnectionStrings` di factory | `@ServiceConnection` otomatis menyuntik JDBC URL ke HikariCP | `@testcontainers/postgresql` + `Pool` / `DATABASE_URL` |
| **Risiko mock palsu** | Memakai EF Core InMemory provider (tidak menegakkan transaksi, FK, maupun SQL) | Memakai H2 untuk query khusus PostgreSQL (`FOR UPDATE`, JSONB, advisory lock) | Memakai `InMemory*` `Map`/`Set` tanpa menguji `pg_advisory_xact_lock` dan RLS |
| **Pendalaman modul** | [M29 Testing ASP.NET Core](../../01-aspnet-core/bagian-3-production-ready/29-testing-lanjutan/README.md) | [M29 Testing Spring Boot](../../02-spring-boot/bagian-3-production-ready/29-testing-lanjutan/README.md) | [M29 Testing NestJS](../../03-nestjs/bagian-3-production-ready/29-testing-lanjutan/README.md) |

Pola **dual adapter** di AntreRapi memberikan pelajaran arsitektur yang sangat bernilai bagi ketiga stack. Selama tahap belajar cepat di lokal, service seperti `M2AsyncIntegrationService` dan `SaasBookingService` boleh memiliki implementasi `InMemory*` agar test unit berjalan dalam milidetik tanpa Docker. Namun sebelum masuk production, setiap adapter `InMemory*` wajib diganti oleh adapter infrastruktur nyata di balik interface/token DI yang sama: `pg` untuk PostgreSQL (beserta RLS dan advisory lock), `ioredis` untuk cache terdistribusi, rate limiting, dan Socket.IO Redis adapter, serta `@nats-io/jetstream` untuk messaging durable dan replay event lintas microservice. Pola pemisahan yang sama berlaku bagi `PT Jati Rekaan Furnitama` (SQLite demo ke PostgreSQL/SQL Server + RabbitMQ) dan `Bank Kenari` (H2 demo ke PostgreSQL + Apache Kafka + Debezium outbox).

> [!IMPORTANT]
> **Di production:** Saat berpindah antar framework, fokuslah menjaga **kontrak perilaku**—atomisitas transaksi, idempotency berbasis payload fingerprint, verifikasi HMAC constant-time dari raw body, isolasi multi-tenant di database, serta respons error RFC 9457—dan buktikan seluruh kontrak itu lewat integration test terhadap database PostgreSQL asli, bukan terhadap EF Core InMemory, H2 mode default, atau `Map` dalam memori.

> [!WARNING]
> **Jebakan:** Menerjemahkan idiom 1-ke-1 secara harfiah lintas stack. Membungkus `DbContext` EF Core ke dalam `GenericRepository<T>` hanya karena terbiasa dengan `JpaRepository` akan menghilangkan fitur projection LINQ dan tracking query yang justru menjadi kekuatan EF Core. Demikian pula, mengubah semua service NestJS menjadi `Scope.REQUEST` karena terbiasa dengan `AddScoped` di .NET akan memicu overhead instansiasi object graph yang berat pada setiap request Node.js, dan memasang header CORS tidak akan pernah menggantikan autentikasi bagi client non-browser.

---

## Latihan analisis

1. **Dasar — Audit pemetaan validasi dan RFC 9457:** Bandingkan endpoint pembuatan invoice atau booking di tiga capstone: [`Program.cs`](../../01-aspnet-core/capstone-erp-manufaktur/kode/src/MiniErp.Api/Program.cs), [`CoreBankingController.java`](../../02-spring-boot/capstone-core-banking/kode/src/main/java/com/example/corebanking/CoreBankingController.java), dan [`saas-booking.controller.ts`](../../03-nestjs/capstone-saas-booking/kode/src/saas-booking.controller.ts). Buat tabel ringkas berisi: letak validasi input, tipe data uang yang dipakai, dan apakah respons error 400/409/422 sudah memenuhi seluruh field wajib RFC 9457 (`type`, `title`, `status`, `detail`).
   - *Kriteria selesai:* Tabel mencakup minimal 3 endpoint (satu per capstone) dengan path file asli, nama method/baris kode, serta minimal 1 rekomendasi perbaikan konkret per track.

2. **Menengah — Investigasi race condition pada idempotency:** Telusuri implementasi idempotency pada `RecordGoodsReceiptAsync` ([`ErpM1Service.cs`](../../01-aspnet-core/capstone-erp-manufaktur/kode/src/MiniErp.Api/ErpM1Service.cs)), `transfer` ([`CoreBankingService.java`](../../02-spring-boot/capstone-core-banking/kode/src/main/java/com/example/corebanking/CoreBankingService.java)), dan `createBooking` ([`pg-capstone.repository.ts`](../../03-nestjs/capstone-saas-booking/kode/src/pg-capstone.repository.ts)). Jelaskan skenario konkret yang terjadi jika dua request dengan `Idempotency-Key` sama persis tiba pada milidetik yang sama di dua replica container yang berbeda.
   - *Kriteria selesai:* Analisis mengidentifikasi secara spesifik apakah terjadi duplikasi mutasi, unique violation yang belum tertangani, atau deadlock di masing-masing capstone, lengkap dengan rekomendasi perbaikan transaksi/lock untuk tiap stack.

3. **Menengah — Uji edge case HMAC lintas runtime:** Rancang 5 kasus uji negatif untuk verifier webhook HMAC-SHA256: (a) body diubah satu spasi tanpa re-signing, (b) signature terlalu pendek, (c) signature 64 karakter berisi huruf non-hex, (d) signature 64 karakter hex valid diikuti 2 karakter sampah, dan (e) signature valid dari 2 hari sebelumnya. Bandingkan bagaimana C#, Java 25, dan Node.js 26 menangani masing-masing kasus tanpa bantuan regex/try-catch.
   - *Kriteria selesai:* Kelima kasus tercatat beserta status HTTP yang diharapkan (`401 Unauthorized` atau `403 Forbidden`, bukan `500`), serta penjelasan mengapa `Buffer.from(..., 'hex')` di Node.js berbeda perilaku dari `Convert.FromHexString` dan `HexFormat.of().parseHex`.

4. **Tantangan — Rencana migrasi adapter in-memory ke production:** Pilih satu domain di AntreRapi (misalnya booking, rate limiting, atau event outbox), lalu rancang dokumen singkat perubahan dari adapter `InMemory*` ke adapter production (`pg`, `ioredis`, atau `@nats-io/jetstream`) di belakang GCP Cloud Run + Cloud SQL. Jelaskan secara eksplisit mengapa Cloud SQL Auth Proxy saja tidak menyelesaikan masalah batas koneksi database, serta test integrasi apa yang harus lulus sebelum cutover.
   - *Kriteria selesai:* Dokumen memuat diagram arsitektur Mermaid sederhana (tanpa tag HTML), strategi connection pooling (`pg.Pool` atau PgBouncer), daftar variabel konfigurasi yang dibutuhkan, dan minimal 3 skenario test concurrency/kegagalan terhadap PostgreSQL nyata.

---

## Ringkasan

- Ketiga stack memecahkan masalah backend inti yang identik—validasi DTO, error RFC 9457, transaksi idempoten, verifikasi webhook HMAC constant-time, dan integration test—namun menaruh titik ekstensinya pada mekanisme runtime yang berbeda.
- ASP.NET Core 10 mengandalkan Minimal API / `AddValidation()`, `DbContext`, dan `IExceptionHandler`; Spring Boot 4.2 mengandalkan annotation, Bean Validation, proxy AOP (`@Transactional`), Virtual Threads Java 25, dan `spring-boot-starter-opentelemetry`; NestJS 12 mengandalkan decorator, pipeline (`Pipe`, `Guard`, `Filter`), Zod, dan Node.js 26 event loop.
- Kesalahan tipe uang dapat dicegah sejak batas DTO dengan memakai `decimal` (C#), `BigDecimal` + `@Digits` (Java), atau integer minor unit/library desimal (TypeScript), bukan floating-point IEEE 754.
- Idempotency production wajib menggabungkan SHA-256 payload fingerprint, transaksi atomik, unique constraint database, serta strategi locking deterministik (`FOR UPDATE`, optimistic version, atau `pg_advisory_xact_lock` disertai `FORCE RLS`).
- Verifikasi webhook HMAC-SHA256 wajib membaca raw body byte, memvalidasi format dan panjang hex sesuai quirk tiap runtime, lalu membandingkan digest secara constant-time (`FixedTimeEquals`, `MessageDigest.isEqual`, `timingSafeEqual`).
- Gunakan adapter production nyata (`pg`, `ioredis`, `@nats-io/jetstream` di NestJS; PostgreSQL dan broker asli di ASP.NET Core dan Spring Boot) saat integration test, dan bedakan batas tanggung jawab infrastruktur seperti CORS (browser-only) dan Cloud SQL Auth Proxy (bukan connection pooler).

---

## Referensi resmi

- Microsoft Learn — [ASP.NET Core 10 Overview & Minimal APIs](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/minimal-apis)
- Microsoft Learn — [Handle errors and Problem Details (RFC 9457) in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/error-handling-api)
- Microsoft Learn — [CryptographicOperations.FixedTimeEquals API Reference](https://learn.microsoft.com/en-us/dotnet/api/system.security.cryptography.cryptographicoperations.fixedtimeequals)
- Spring Framework & Boot Docs — [Spring Boot Reference Documentation](https://docs.spring.io/spring-boot/reference/index.html)
- Spring Framework Docs — [Problem Details (`ProblemDetail`) Error Responses](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-ann-rest-exceptions.html)
- Oracle JDK 25 Docs — [Virtual Threads & Scoped Values](https://docs.oracle.com/en/java/javase/25/core/virtual-threads.html)
- NestJS Official Docs — [Exception Filters, Pipes & Raw Body](https://docs.nestjs.com/exception-filters)
- Node.js Docs — [`crypto.timingSafeEqual` & `AsyncLocalStorage`](https://nodejs.org/api/crypto.html#cryptotimingsafeequala-b)
- Prisma Docs — [Transactions and Batch Queries](https://www.prisma.io/docs/orm/prisma-client/queries/transactions)
- IETF Standard — [RFC 9457: Problem Details for HTTP APIs](https://www.rfc-editor.org/rfc/rfc9457)
- Google Cloud Docs — [About the Cloud SQL Auth Proxy](https://cloud.google.com/sql/docs/postgres/sql-proxy)

---

← [P01 · Filosofi, ekosistem & pasar kerja Indonesia](../P01-filosofi-ekosistem-dan-pasar-kerja/README.md) · [Perbandingan](../README.md) · [Silabus](../../SILABUS.md) · [P03 · Dependency injection & lifecycle](../P03-dependency-injection-dan-lifecycle/README.md) →
