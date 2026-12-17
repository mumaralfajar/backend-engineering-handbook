# P02 · Rosetta Stone: satu konsep, tiga implementasi

> **Bagian:** 04 · Perbandingan · **Estimasi:** ±3 jam · **Prasyarat:** Minimal menyelesaikan Bagian II di minimal dua track.

Saat engineer yang terbiasa di Spring Boot berpindah ke ASP.NET Core atau NestJS (atau sebaliknya), hambatan terbesarnya bukanlah algoritma, melainkan menerjemahkan istilah dan idiom harian. Modul ini berfungsi sebagai Rosetta Stone: satu tabel pemetaan cepat lintas 18 konsep inti dan 4 studi kode berdampingan untuk tugas backend yang identik.

---

## 1. Peta Rosetta Stone lintas framework

| Konsep | ASP.NET Core 10 (C# 14) | Spring Boot 4.2 (Java 25) | NestJS 12 (TypeScript 7) |
|---|---|---|---|
| **Entrypoint & Bootstrap** | `Program.cs` (`WebApplication.CreateBuilder`) | `@SpringBootApplication` + `SpringApplication.run` | `main.ts` (`NestFactory.create`) |
| **HTTP Routing** | Minimal API (`MapPost`) / `[ApiController]` | `@RestController` + `@PostMapping` | `@Controller` + `@Post()` |
| **Validasi Request DTO** | DataAnnotations / FluentValidation + Filter | Bean Validation (`@Valid`, `@NotBlank`, `@Positive`) | `ValidationPipe` + `class-validator` / Zod |
| **DI Registration** | `builder.Services.AddScoped<T>()` | `@Service`, `@Repository`, `@Bean` | `@Injectable()` + `providers` di `@Module` |
| **Konfigurasi Typed** | `IOptions<T>` + `BindConfiguration` | `@ConfigurationProperties` (record) | `@nestjs/config` + `ConfigService` / Zod |
| **Error RFC 9457** | `IExceptionHandler` + `Results.Problem` | `@RestControllerAdvice` + `ProblemDetail` | `ExceptionFilter` + object RFC 9457 |
| **Data Access / ORM** | EF Core 10 (`DbContext`, `DbSet<T>`) | Spring Data JPA / Hibernate (`JpaRepository`) | Prisma 7 (`PrismaClient`) / Drizzle |
| **Transaksi Database** | `await db.Database.BeginTransactionAsync()` | `@Transactional` / `TransactionTemplate` | `await prisma.$transaction(async (tx) => ...)` |
| **AuthN / AuthZ** | `AddAuthentication` + `[Authorize(Policy = "...")]` | `SecurityFilterChain` + `@PreAuthorize` | `@UseGuards(JwtAuthGuard, RolesGuard)` |
| **Request Context / Tenant** | `HttpContext.Items` / Scoped `ITenantContext` | `ScopedValue` / `SecurityContextHolder` | `AsyncLocalStorage` / custom `@Req()` |
| **Logging Terstruktur** | `ILogger<T>` / Serilog | SLF4J + Logback JSON | `Logger` / `nestjs-pino` |
| **Observability** | `OpenTelemetry.Extensions.Hosting` | Micrometer Tracing + OTel Bridge | `@opentelemetry/sdk-node` |
| **Health Check** | `MapHealthChecks("/health")` | Spring Boot Actuator (`/actuator/health`) | `@nestjs/terminus` (`HealthCheckService`) |
| **Background Worker** | `BackgroundService` / `Channel<T>` | `@Scheduled` / `@Async` / Kafka Consumer | `@nestjs/bullmq` / `@nestjs/schedule` |
| **Rate Limiting** | `AddRateLimiter` (`RateLimiterPartition`) | Bucket4j / Resilience4j RateLimiter | `@nestjs/throttler` (`ThrottlerGuard`) |
| **Integration Testing** | `WebApplicationFactory<Program>` + xUnit | `@SpringBootTest` + `MockMvc` + Testcontainers | `@nestjs/testing` + Supertest + Vitest |
| **AOT / Footprint Ringan** | `PublishAot=true` (Native AOT) | GraalVM Native Image / AppCDS | Bundling + Fastify adapter |

```mermaid
flowchart TD
    I["Kebutuhan bisnis sama: mis. buat order idempoten"] --> T{"Terjemahkan ke idiom stack target"}
    T --> NET["ASP.NET Core: Minimal API + FluentValidation + DbContext + Results.Problem"]
    T --> SB["Spring Boot: RestController + Bean Validation + Transactional + ProblemDetail"]
    T --> NJ["NestJS: Controller + Pipe + Prisma $transaction + ExceptionFilter"]
```

---

## 2. Studi mini 1: Endpoint POST, validasi DTO, dan RFC 9457

Masalah yang sama: menerima request pembuatan tagihan (`invoiceNo`, `amount`), memvalidasi input, dan mengembalikan error RFC 9457 jika payload tidak valid.

### ASP.NET Core 10 (C# 14)

```csharp
using System.ComponentModel.DataAnnotations;

public sealed record CreateInvoiceRequest(
    [property: Required, StringLength(32, MinimumLength = 4)] string InvoiceNo,
    [property: Range(1000, 1_000_000_000)] decimal Amount);

app.MapPost("/api/invoices", (CreateInvoiceRequest req) =>
{
    var results = new List<ValidationResult>();
    if (!Validator.TryValidateObject(req, new ValidationContext(req), results, true))
        return Results.ValidationProblem(
            results.ToDictionary(r => r.MemberNames.FirstOrDefault() ?? "body", r => new[] { r.ErrorMessage ?? "Invalid" }));

    return Results.Created($"/api/invoices/{req.InvoiceNo}", new { req.InvoiceNo, req.Amount });
});
```

### Spring Boot 4.2 (Java 25)

```java
public record CreateInvoiceRequest(
    @NotBlank @Size(min = 4, max = 32) String invoiceNo,
    @NotNull @DecimalMin("1000") BigDecimal amount) {}

@RestController
@RequestMapping("/api/invoices")
public class InvoiceController {
  @PostMapping
  public ResponseEntity<Map<String, Object>> create(@Valid @RequestBody CreateInvoiceRequest req) {
    return ResponseEntity.created(URI.create("/api/invoices/" + req.invoiceNo()))
        .body(Map.of("invoiceNo", req.invoiceNo(), "amount", req.amount()));
  }
}
```
*(Dengan `spring.mvc.problemdetails.enabled=true`, validation failure otomatis dipetakan ke `ProblemDetail` RFC 9457.)*

### NestJS 12 (TypeScript 7)

```typescript
import { Body, Controller, HttpCode, HttpStatus, Post, UsePipes, ValidationPipe } from '@nestjs/common';
import { IsNumber, IsString, Length, Min } from 'class-validator';

export class CreateInvoiceDto {
  @IsString()
  @Length(4, 32)
  invoiceNo!: string;

  @IsNumber()
  @Min(1000)
  amount!: number;
}

@Controller('api/invoices')
export class InvoiceController {
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @UsePipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }))
  create(@Body() dto: CreateInvoiceDto) {
    return { invoiceNo: dto.invoiceNo, amount: dto.amount };
  }
}
```

---

## 3. Studi mini 2: Transaksi atomik dengan idempotency key

Masalah yang sama: mencatat transaksi hanya sekali berdasarkan `idempotencyKey` agar retry dari client tidak menduplikasi mutasi.

### ASP.NET Core 10 + EF Core 10

```csharp
await using var tx = await db.Database.BeginTransactionAsync(ct);
var existing = await db.IdempotencyRecords.AsNoTracking()
    .FirstOrDefaultAsync(x => x.Key == key, ct);
if (existing is not null)
    return existing.ResponseJson;

db.LedgerEntries.Add(entry);
db.IdempotencyRecords.Add(new IdempotencyRecord(key, payloadJson));
await db.SaveChangesAsync(ct);
await tx.CommitAsync(ct);
```

### Spring Boot 4.2 + Spring Data JPA

```java
@Transactional
public String postEntry(String key, LedgerEntry entry) {
  return idempotencyRepo.findByKey(key)
      .map(IdempotencyRecord::getResponseJson)
      .orElseGet(() -> {
        ledgerRepo.save(entry);
        idempotencyRepo.save(new IdempotencyRecord(key, serialize(entry)));
        return serialize(entry);
      });
}
```

### NestJS 12 + Prisma 7

```typescript
return this.prisma.$transaction(async (tx) => {
  const existing = await tx.idempotencyRecord.findUnique({ where: { key } });
  if (existing) return JSON.parse(existing.responseJson);

  const created = await tx.ledgerEntry.create({ data: entryData });
  await tx.idempotencyRecord.create({
    data: { key, responseJson: JSON.stringify(created) },
  });
  return created;
});
```

---

## 4. Studi mini 3: Verifikasi webhook HMAC-SHA256 secara constant-time

Masalah yang sama: memverifikasi signature HMAC-SHA256 dari payment gateway tanpa celah timing attack.

### ASP.NET Core 10 (C# 14)

```csharp
using System.Security.Cryptography;
using System.Text;

static bool VerifyHmac(string rawBody, string secret, string signatureHex)
{
    var expected = HMACSHA256.HashData(Encoding.UTF8.GetBytes(secret), Encoding.UTF8.GetBytes(rawBody));
    var actual = Convert.FromHexString(signatureHex);
    return expected.Length == actual.Length && CryptographicOperations.FixedTimeEquals(expected, actual);
}
```

### Spring Boot 4.2 (Java 25)

```java
static boolean verifyHmac(byte[] rawBody, String secret, String signatureHex) throws Exception {
  Mac mac = Mac.getInstance("HmacSHA256");
  mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
  byte[] expected = mac.doFinal(rawBody);
  byte[] actual = HexFormat.of().parseHex(signatureHex);
  return MessageDigest.isEqual(expected, actual);
}
```

### NestJS 12 (TypeScript 7)

```typescript
import { createHmac, timingSafeEqual } from 'node:crypto';

function verifyHmac(rawBody: Buffer, secret: string, signatureHex: string): boolean {
  const expected = createHmac('sha256', secret).update(rawBody).digest();
  const actual = Buffer.from(signatureHex, 'hex');
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
```

---

## 5. Studi mini 4: Integration test endpoint HTTP

- **ASP.NET Core:** Memakai `WebApplicationFactory<Program>` untuk menyalakan Kestrel in-memory dan `HttpClient` asli ([M29 Testing ASP.NET Core](../../01-aspnet-core/bagian-3-production-ready/29-testing-lanjutan/README.md)).
- **Spring Boot:** Memakai `@SpringBootTest` + `MockMvc` atau `TestRestTemplate` bersama `@ServiceConnection` Testcontainers ([M29 Testing Spring Boot](../../02-spring-boot/bagian-3-production-ready/29-testing-lanjutan/README.md)).
- **NestJS:** Memakai `Test.createTestingModule(...)` + `app.init()` + Supertest ([M29 Testing NestJS](../../03-nestjs/bagian-3-production-ready/29-testing-lanjutan/README.md)).

> [!IMPORTANT]
> **Di production:** Saat berpindah antar framework, fokuslah pada kontrak perilaku (atomicity transaksi, idempotency, constant-time HMAC, status HTTP RFC 9457), bukan meniru struktur class dari bahasa lama.

> [!WARNING]
> **Jebakan:** Menerjemahkan idiom 1-ke-1 secara harfiah lintas stack—misalnya membungkus `DbContext` EF Core dengan `GenericRepository<T>` hanya karena terbiasa dengan `JpaRepository`, atau mengubah seluruh service NestJS menjadi `Scope.REQUEST` hanya karena terbiasa dengan scoped service di .NET.

---

## Latihan analisis

1. Ambil fitur idempotency pada Studi mini 2 di atas, lalu telusuri bagaimana hal yang sama diimplementasikan secara lengkap pada ketiga capstone: [Capstone ERP](../../01-aspnet-core/capstone-erp-manufaktur/README.md), [Capstone Core Banking](../../02-spring-boot/capstone-core-banking/README.md), dan [Capstone SaaS Booking](../../03-nestjs/capstone-saas-booking/README.md).
2. Catat di mana letak logika validasi DTO, transaksi database, dan pemetaan error RFC 9457 di masing-masing capstone.

---

## Ringkasan

- Keempat contoh mini membuktikan bahwa pola arsitektur backend modern (DTO validation, RFC 9457, transaksi idempoten, constant-time HMAC, integration test) identik secara konseptual di ketiganya.
- Perbedaan utama ada pada titik ekstensi: ASP.NET Core mengandalkan Minimal API / `IExceptionHandler` / `DbContext`, Spring Boot pada annotation + AOP proxy (`@Transactional`, `@Valid`), dan NestJS pada decorator + pipeline (`Pipe`, `Guard`, `Filter`).
- Gunakan idiom asli tiap framework alih-alih memaksakan pola dari framework asal Anda.

---

← [P01 · Filosofi, ekosistem & pasar kerja Indonesia](../P01-filosofi-ekosistem-dan-pasar-kerja/README.md) · [Perbandingan](../README.md) · [Silabus](../../SILABUS.md) · [P03 · Dependency injection & lifecycle](../P03-dependency-injection-dan-lifecycle/README.md) →
