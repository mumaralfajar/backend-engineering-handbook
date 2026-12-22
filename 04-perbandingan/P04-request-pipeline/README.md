# P04 · Request pipeline: middleware, filter, interceptor, guard

> **Bagian:** 04 · Perbandingan · **Level:** Lanjut · **Estimasi:** ±2 jam · **Prasyarat:** Minimal menyelesaikan Bagian II di minimal dua track.

Setiap HTTP request melewati berlapis-lapis komponen sebelum dan sesudah menyentuh handler bisnis. Menaruh logika di lapisan yang salah—misalnya memeriksa role sebelum metadata route di-resolve, membiarkan exception handler menghapus header `X-Correlation-Id`, atau membaca body stream tanpa buffering—memicu bug produksi yang sulit dilacak.

Modul ini membandingkan [request pipeline](../../05-lampiran/glosarium.md#request-pipeline) di **ASP.NET Core 10** (C# 14, .NET 10), **Spring Boot 4.2** (Java 25), dan **NestJS 12** (TypeScript 7, Node.js 26) menggunakan konteks tiga capstone: ERP manufaktur **PT Jati Rekaan Furnitama**, core banking **Bank Kenari (PT Bank Kenari Nusantara)**, dan SaaS booking **AntreRapi (PT Antre Rapi Nusantara)**.

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. **Memetakan** urutan eksekusi masuk, keluar, dan jalur error tiap lapisan pipeline di ASP.NET Core 10, Spring Boot 4.2, dan NestJS 12.
2. **Memilih** komponen yang tepat (middleware, Servlet filter, endpoint/action filter, `HandlerInterceptor`, aspect AOP, guard, pipe, atau exception filter) berdasarkan ketersediaan metadata route dan body yang sudah di-bind.
3. **Mendiagnosis** failure mode spesifik framework seperti captive dependency, error filter di luar `DispatcherServlet`, mutasi stream body tanpa reset posisi, self-invocation proxy AOP, dan pipe async paralel antar-argumen.
4. **Merancang** propagasi konteks diagnostik (correlation ID, W3C `traceparent`, OpenTelemetry) dan logging allowlist yang tahan terhadap log injection maupun kebocoran data sensitif.
5. **Mengevaluasi** kesenjangan antara desain Modul 22 dan kode starter ketiga capstone untuk menyusun langkah pengerasan production.

---

## 1. Filosofi arsitektur dan urutan eksekusi pipeline

Ketiga framework menerapkan pola [Chain of Responsibility](../../05-lampiran/glosarium.md#chain-of-responsibility): request melaju masuk dari lapisan terluar ke handler, lalu response kembali secara terbalik. Perbedaan utamanya terletak pada seberapa ketat lapisan itu dipisahkan.

### ASP.NET Core 10: rantai linier Russian Doll

Di atas Kestrel, pipeline ASP.NET Core adalah komposisi `RequestDelegate` yang dirangkai eksplisit di `Program.cs` lewat `app.Use*()`. Tidak ada pengurutan otomatis berdasarkan jenis komponen; urutan pemanggilan adalah urutan eksekusi.

Setiap [middleware](../../05-lampiran/glosarium.md#middleware) menerima `HttpContext` dan `next`. Ia dapat bekerja sebelum dan sesudah `await next(context)`, atau melakukan [short-circuit](../../05-lampiran/glosarium.md#pipeline-short-circuit) tanpa memanggil `next`. Perhatikan bahwa `WebApplication` menyisipkan routing di awal bila Anda tidak memanggil `UseRouting()`, sehingga middleware pertama sudah dapat membaca `context.GetEndpoint()`. Meski begitu, urutan relatif `UseCors()` → `UseAuthentication()` → `UseAuthorization()` tetap wajib dijaga.

Di lapisan terdalam setelah model binding selesai, barulah berjalan [endpoint filter](../../05-lampiran/glosarium.md#endpoint-filter) (`IEndpointFilter`) untuk Minimal API atau [action filter](../../05-lampiran/glosarium.md#action-filter) (`IAsyncActionFilter`) untuk controller MVC.

### Spring Boot 4.2: pemisahan Container, MVC, dan AOP

Spring Boot memisahkan tiga ranah yang tidak berada dalam satu abstraksi tunggal:

1. **Jakarta Servlet container (Tomcat):** seluruh bean `Filter` (umumnya turunan `OncePerRequestFilter`) dieksekusi sebelum `DispatcherServlet`, diurutkan lewat `@Order` pada class atau `FilterRegistrationBean.setOrder()` (angka lebih kecil berjalan lebih dulu). Spring Security hidup di lapisan ini melalui `DelegatingFilterProxy` → `FilterChainProxy` → `SecurityFilterChain`.
2. **Spring MVC (`DispatcherServlet`):** memilih handler controller, menjalankan [`HandlerInterceptor`](../../05-lampiran/glosarium.md#handler-interceptor) (`preHandle`), membaca dan memvalidasi body (`HttpMessageConverter` + `@Valid`), mengeksekusi `@RestController`, lalu menjalankan `postHandle` (bila sukses) dan `afterCompletion`.
3. **[AOP](../../05-lampiran/glosarium.md#aop) proxy:** saat controller memanggil `@Service`, bytecode proxy CGLIB menjalankan advice (`@Around`, `@Before`, `@After`). Lapisan ini bekerja di luar HTTP sehingga berlaku juga bagi scheduler dan consumer message broker.

Konsekuensinya: `@RestControllerAdvice` hanya bekerja di dalam `DispatcherServlet`, sehingga penolakan dari Servlet filter tidak otomatis tertangkap di sana.

### NestJS 12: lima tahap deklaratif baku

Di atas Node.js 26 dan adapter Express atau Fastify, NestJS memecah pipeline menjadi lima tahap dengan urutan tetap:

**Middleware** → **[Guards](../../05-lampiran/glosarium.md#guard)** → **[Interceptors](../../05-lampiran/glosarium.md#interceptor) (before)** → **[Pipes](../../05-lampiran/glosarium.md#pipe)** → **Route Handler** → **Interceptors (after)**.

Guard, interceptor, dan pipe berjalan dari luar ke dalam (global → controller → route), sementara sisi balik interceptor berbalik melalui operator RxJS pada `Observable` dari `next.handle()`. Urutan middleware ditentukan tingkat module: `app.use()` sebelum `app.init()` paling awal (mendahului body parser Express), lalu module `@Global()`, module root, kemudian module lain sesuai kedalaman impor. Jika error muncul, [exception filter](../../05-lampiran/glosarium.md#nest-exception-filter) dipilih dari yang terdekat (route → controller → global), dan hanya satu filter yang menanganinya.

```mermaid
flowchart LR
    subgraph NET["ASP.NET Core 10"]
        N1["Correlation & Serilog"] --> N2["ExceptionHandler"]
        N2 --> N3["Routing, CORS, AuthN, AuthZ"]
        N3 --> N4["Endpoint / Action Filter"]
        N4 --> N5["Handler"]
    end

    subgraph SB["Spring Boot 4.2"]
        S1["Servlet Filter & SecurityFilterChain"] --> S2["DispatcherServlet"]
        S2 --> S3["HandlerInterceptor preHandle"]
        S3 --> S4["MessageConverter & Valid"]
        S4 --> S5["Controller -> AOP Service"]
    end

    subgraph NJ["NestJS 12"]
        J1["Middleware (app.use lalu module)"] --> J2["Guards (ExecutionContext)"]
        J2 --> J3["Interceptor Before"]
        J3 --> J4["Pipes per Argumen"]
        J4 --> J5["Handler -> Interceptor After"]
    end
```

### Jalur gagal dan short-circuit

| Skenario | ASP.NET Core 10 | Spring Boot 4.2 | NestJS 12 |
|---|---|---|---|
| **JSON rusak (`400`)** | Gagal di model binding (`BadHttpRequestException` bila `ThrowOnBadRequest` aktif); `[ApiController]` menolak sebelum action filter | `HttpMessageNotReadableException` di `DispatcherServlet`; `postHandle` dilewati, `afterCompletion` jalan; ditangkap `@RestControllerAdvice` | Gagal di body parser Express sebelum middleware module; hanya `app.use()` paling awal dan filter global yang melihatnya |
| **AuthN / AuthZ gagal (`401` / `403`)** | Di-short-circuit `UseAuthentication()` / `UseAuthorization()`; filter tidak jalan | Di-short-circuit `SecurityFilterChain`; interceptor dan advice tidak tersentuh tanpa entry point kustom | Ditolak `Guard`; interceptor, pipe, dan handler tidak jalan; ditangkap exception filter terdekat |
| **Validasi DTO gagal (`400` / `422`)** | `[ApiController]` menolak sebelum action filter; Minimal API via validasi eksplisit atau endpoint filter | `MethodArgumentNotValidException` sebelum controller dan AOP service; diformat `@RestControllerAdvice` | `Pipe` melempar di dalam `next.handle()`, sehingga operator `error` interceptor tetap melihatnya |
| **Exception bisnis / `500`** | Ditangkap `UseExceptionHandler()` → `IExceptionHandler`; header `OnStarting` bertahan | Ditangkap `@RestControllerAdvice`; parameter `ex` di `afterCompletion` menjadi `null` bila sudah ditangani | Terlihat di `tap({ error })` interceptor terbalik, lalu masuk satu exception filter terdekat |
| **Route tidak ada (`404`)** | Melewati middleware saja; `UseStatusCodePages()` mengisi body Problem Details | Melewati filter dan sering kali interceptor (handler statis, bukan `HandlerMethod`) | Melewati middleware saja; `NotFoundException` hanya ditangani filter global |

> [!WARNING]
> **Jebakan:** Di Spring Boot, `ex` pada `HandlerInterceptor.afterCompletion` bernilai `null` bila exception sudah ditangani `@RestControllerAdvice`. Di NestJS, penolakan `Guard` tidak pernah menyentuh `tap({ error })` interceptor karena guard berjalan sebelum `next.handle()`. Letakkan metrik penolakan dan access log selalu di lapisan terluar (middleware atau `OncePerRequestFilter`).

Rincian per track tersedia di [Modul 22 ASP.NET Core](../../01-aspnet-core/bagian-2-fondasi-framework/22-request-pipeline-dan-cross-cutting-concerns/README.md), [Modul 22 Spring Boot](../../02-spring-boot/bagian-2-fondasi-framework/22-request-pipeline-dan-cross-cutting-concerns/README.md), dan [Modul 22 NestJS](../../03-nestjs/bagian-2-fondasi-framework/22-request-pipeline-dan-cross-cutting-concerns/README.md).

---

## 2. Anatomi komponen: middleware, filter, interceptor, guard, dan pipe

Istilah "filter" bermakna berbeda di tiap stack: Servlet filter adalah lapisan terluar di Spring Boot, endpoint/action filter adalah lapisan terdalam di ASP.NET Core, sedangkan exception filter khusus menangani error di NestJS. Prinsip penempatannya seragam: **pilih lapisan paling luar yang sudah memiliki informasi yang dibutuhkan**.

| Kebutuhan cross-cutting | ASP.NET Core 10 | Spring Boot 4.2 | NestJS 12 |
|---|---|---|---|
| **Correlation ID & access log** | Custom middleware + `UseSerilogRequestLogging()` | `OncePerRequestFilter` (order tertinggi) | `app.use()` + `nestjs-pino` (`pino-http`) |
| **Raw body HMAC webhook** | `Request.EnableBuffering()` sebelum reader | `HttpServletRequestWrapper` kustom | `rawBody: true` di `NestFactory.create()` |
| **Authentication (JWT/OAuth2)** | `UseAuthentication()` (`JwtBearer`) | `SecurityFilterChain` | `AuthGuard` (`CanActivate`) |
| **Authorization (RBAC/ABAC)** | `UseAuthorization()` + `IAuthorizationHandler` | `SecurityFilterChain` + `@PreAuthorize` | `RolesGuard` / `PoliciesGuard` (`Reflector`) |
| **Rate limiting** | `UseRateLimiter()` bawaan | Filter + Bucket4j / Resilience4j | `ThrottlerGuard` (`@nestjs/throttler`) |
| **Validasi DTO** | `IEndpointFilter` / model binder | `HandlerMethodArgumentResolver` + `@Valid` | `ValidationPipe` / Zod pipe |
| **Audit & timing operasi bisnis** | Endpoint/action filter | Aspect AOP (`spring-boot-starter-aspectj`) | Interceptor RxJS `tap()` / `map()` |
| **Global error RFC 9457** | `IExceptionHandler` + `AddProblemDetails()` | `@RestControllerAdvice` | `@Catch()` `ExceptionFilter` (`APP_FILTER`) |
| **Konteks HTTP keluar** | `DelegatingHandler` (`IHttpClientFactory`) | `ClientHttpRequestInterceptor` (`RestClient`) | Wrapper `fetch` / `undici` |

### Metadata route dan lifetime DI

- **ASP.NET Core 10:** `context.GetEndpoint()?.Metadata` tersedia sesudah routing. Karena middleware berbasis konvensi dibuat sekali saat startup (bersifat singleton), service scoped seperti `ErpDbContext` atau `CorrelationContext` tidak boleh masuk constructor—suntikkan lewat parameter `InvokeAsync(HttpContext, ...)`. Untuk validasi kontrak saat compile dengan DI per request, implementasikan `IMiddleware`.
- **Spring Boot 4.2:** `OncePerRequestFilter` tidak langsung memegang `HandlerMethod`. Gunakan `HandlerInterceptor` (dengan pemeriksaan `handler instanceof HandlerMethod`) untuk membaca annotation controller, namun jangan jadikan interceptor sebagai batas keamanan karena pencocokan pola path-nya dapat menyimpang dari controller mapping.
- **NestJS 12:** middleware tidak memiliki [`ExecutionContext`](../../05-lampiran/glosarium.md#execution-context), sehingga pembacaan decorator `@Public()` atau `@RequiresPlan()` wajib memakai guard bersama [`Reflector`](../../05-lampiran/glosarium.md#reflector). Daftarkan komponen global via token `APP_GUARD`, `APP_INTERCEPTOR`, `APP_PIPE`, dan `APP_FILTER` agar tetap mendapat dependency injection penuh. Hindari ketergantungan pada `Scope.REQUEST` agar tidak memicu bubble-up (lihat [P03 · Dependency injection & lifecycle](../P03-dependency-injection-dan-lifecycle/README.md)).

```csharp
// Pseudo-code, tidak untuk dijalankan — pola ASP.NET Core 10 (PT Jati Rekaan Furnitama)
public sealed class ApprovalHeaderFilter : IEndpointFilter
{
    public async ValueTask<object?> InvokeAsync(
        EndpointFilterInvocationContext context,
        EndpointFilterDelegate next)
    {
        var requiresSupervisor = context.HttpContext.GetEndpoint()
            ?.Metadata.GetMetadata<RequiresSupervisorApprovalMetadata>() is not null;

        if (requiresSupervisor &&
            !context.HttpContext.Request.Headers.ContainsKey("X-Approval-Reason"))
        {
            return Results.Problem(
                statusCode: StatusCodes.Status400BadRequest,
                title: "Alasan persetujuan wajib diisi",
                detail: "Sertakan X-Approval-Reason untuk persetujuan purchase request.");
        }

        return await next(context);
    }
}
```

```java
// Pseudo-code, tidak untuk dijalankan — pola Spring Boot 4.2 (Bank Kenari)
@Component
public class TellerOperationInterceptor implements HandlerInterceptor {
    @Override
    public boolean preHandle(HttpServletRequest req, HttpServletResponse res, Object handler) {
        if (!(handler instanceof HandlerMethod method)) {
            return true;
        }
        OperationName op = method.getMethodAnnotation(OperationName.class);
        if (op != null) {
            MDC.put("operation", op.value());
        }
        return true;
    }

    @Override
    public void afterCompletion(
            HttpServletRequest req, HttpServletResponse res, Object handler, Exception ex) {
        MDC.remove("operation");
    }
}
```

```typescript
// Pseudo-code, tidak untuk dijalankan — pola NestJS 12 (AntreRapi)
@Injectable()
export class PlanFeatureGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const feature = this.reflector.getAllAndOverride<string>(FEATURE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!feature) return true;

    const req = context.switchToHttp().getRequest<{ tenantPlan?: string[] }>();
    return req.tenantPlan?.includes(feature) ?? false;
  }
}
```

---

## 3. Penanganan error global, raw body buffering, dan batas keamanan stream

### Konversi error ke RFC 9457 Problem Details

- **ASP.NET Core 10:** daftarkan [`IExceptionHandler`](../../05-lampiran/glosarium.md#iexceptionhandler) bersama `AddProblemDetails()` dan `app.UseExceptionHandler()`. Sejak **.NET 10**, ketika `TryHandleAsync` mengembalikan `true`, middleware **menekan diagnostik default** (log error dan metrik) agar tidak terjadi pencatatan ganda; oleh sebab itu Anda wajib mencatat exception secara eksplisit di dalam handler (atau mengubah `ExceptionHandlerOptions.SuppressDiagnosticsCallback`). Karena `UseExceptionHandler()` membersihkan header yang belum terkirim, pasang `X-Correlation-Id` lewat `Response.OnStarting(...)`.
- **Spring Boot 4.2:** `spring.mvc.problemdetails.enabled=true` mengaktifkan [Problem Details](../../05-lampiran/glosarium.md#problem-details) melalui `@RestControllerAdvice` (`ResponseEntityExceptionHandler`). Namun error di Servlet filter tidak pernah mencapai advice; tulis JSON error langsung di filter atau `AuthenticationEntryPoint` / `AccessDeniedHandler` selagi `MDC` masih aktif.
- **NestJS 12:** filter `@Catch()` menerima [`ArgumentsHost`](../../05-lampiran/glosarium.md#arguments-host) (tanpa `getClass()`/`getHandler()`). Periksa `host.getType() === 'http'` bila aplikasi juga memakai WebSocket atau transport NATS/gRPC. Kelebihannya, exception dari guard, pipe, dan route `404` tetap bermuara ke filter global yang sama.

```csharp
// Pseudo-code, tidak untuk dijalankan — IExceptionHandler (.NET 10)
public sealed class GlobalExceptionHandler(
    IProblemDetailsService problemDetails,
    ILogger<GlobalExceptionHandler> logger) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(
        HttpContext httpContext, Exception exception, CancellationToken ct)
    {
        logger.LogError(exception, "Unhandled exception pada {Path}", httpContext.Request.Path);
        httpContext.Response.StatusCode = StatusCodes.Status500InternalServerError;
        return await problemDetails.TryWriteAsync(new ProblemDetailsContext
        {
            HttpContext = httpContext,
            Exception = exception,
            ProblemDetails = new ProblemDetails
            {
                Status = StatusCodes.Status500InternalServerError,
                Title = "Terjadi kesalahan pada server",
                Type = "https://jatirekaan.test/errors/internal-error",
            },
        });
    }
}
```

```java
// Pseudo-code, tidak untuk dijalankan — @RestControllerAdvice (Spring Boot 4.2)
@RestControllerAdvice
public class BankingExceptionAdvice extends ResponseEntityExceptionHandler {
    @ExceptionHandler(InsufficientBalanceException.class)
    public ProblemDetail handleBalance(InsufficientBalanceException ex) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(
                HttpStatus.UNPROCESSABLE_ENTITY, ex.getMessage());
        problem.setType(URI.create("https://bankkenari.test/errors/insufficient-balance"));
        problem.setTitle("Saldo tidak mencukupi");
        problem.setProperty("correlationId", MDC.get("correlationId"));
        return problem;
    }
}
```

```typescript
// Pseudo-code, tidak untuk dijalankan — ExceptionFilter global (NestJS 12)
@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    if (host.getType() !== 'http') return;
    const res = host.switchToHttp().getResponse<Response>();
    const status = exception instanceof HttpException ? exception.getStatus() : 500;
    const detail = exception instanceof HttpException ? exception.message : 'Kesalahan internal.';

    res.status(status).type('application/problem+json').json({
      type: `https://antrerapi.test/errors/${status}`,
      title: status >= 500 ? 'Internal Server Error' : 'Request Rejected',
      status,
      detail,
      requestId: requestContextStorage.getStore()?.requestId,
    });
  }
}
```

### Raw body buffering dan normalisasi path

HTTP body adalah stream sekali baca. Memverifikasi HMAC-SHA256 webhook dari `JSON.stringify(req.body)` salah karena perbedaan spasi atau urutan key mengubah digest.

- **ASP.NET Core 10:** panggil `context.Request.EnableBuffering()` sebelum reader, gunakan `leaveOpen: true`, lalu reset `context.Request.Body.Position = 0` di `finally`. Batasi lewat `app.UseWhen` khusus path webhook agar upload besar tidak membebani memori.
- **Spring Boot 4.2:** `ContentCachingRequestWrapper` baru meng-cache byte **sesudah** controller membacanya, jadi tidak cocok untuk verifikasi HMAC pra-handler. Gunakan `HttpServletRequestWrapper` kustom dengan batas byte ketat agar terhindar dari Out-of-Memory.
- **NestJS 12:** aktifkan `NestFactory.create(AppModule, { rawBody: true })` sehingga buffer mentah tersedia di `req.rawBody` untuk request JSON. Tetap batasi ukuran maksimum parser karena buffering ganda memakai memori V8 heap.

Untuk keamanan path, jangan mengandalkan pemeriksaan string mentah seperti `request.getRequestURI()` di Java karena segmen `/../` atau `//` dapat mem-bypass aturan. Pada Jakarta Servlet 6.1, pakai nilai yang telah dikanonikalisasi container, dan di ketiga framework ikat otorisasi ke metadata endpoint hasil routing.

> [!IMPORTANT]
> **Di production:** Batasi ukuran maksimum payload webhook, aktifkan buffering hanya pada route yang membutuhkan verifikasi HMAC, dan tempatkan global exception handler beserta penulisan correlation ID di lapisan paling luar agar response `400`, `401`, `404`, `413`, maupun `500` selalu seragam berformat RFC 9457.

---

## 4. Propagasi konteks, logging terstruktur, dan batas CORS

### Correlation ID, Trace ID, dan OpenTelemetry

Bedakan dua penanda diagnostik: **[correlation ID](../../05-lampiran/glosarium.md#correlation-id)** (`X-Correlation-Id` / `X-Request-Id`) adalah kontrak aplikasi yang tidak boleh dipercaya begitu saja dari client—validasi panjang 8–64 karakter dan allowlist `[A-Za-z0-9-_.]`, ganti bila tidak sah, dan jangan tulis nilai yang ditolak ke log untuk mencegah [log injection](../../05-lampiran/glosarium.md#log-injection). Sementara **[trace ID](../../05-lampiran/glosarium.md#trace-id)** berasal dari W3C `traceparent` untuk [distributed tracing](../../05-lampiran/glosarium.md#distributed-tracing) via [OpenTelemetry](../../05-lampiran/glosarium.md#opentelemetry): otomatis lewat `Activity` di .NET 10, terintegrasi lewat starter **`spring-boot-starter-opentelemetry`** di Spring Boot 4.2, dan melalui inisialisasi SDK sebelum `AppModule` di NestJS 12.

```mermaid
sequenceDiagram
    participant C as Client
    participant P as Pipeline terluar
    participant X as Konteks Async/Thread
    participant S as Service Domain
    participant O as HTTP Client Keluar
    participant L as Structured Logger

    C->>P: POST /api/v1/resource (X-Correlation-Id)
    P->>P: Validasi allowlist ID atau buat UUID baru
    P->>X: Simpan ke LogContext / MDC / AsyncLocalStorage
    P->>S: Lanjutkan eksekusi request
    S->>O: Panggil API mitra (bawa header ID & traceparent)
    O-->>S: Response mitra
    S->>L: Tulis event bisnis (ID otomatis ikut)
    P-->>C: Response + X-Correlation-Id
    P->>X: Bersihkan konteks (using / finally / keluar run)
```

| Aspek | ASP.NET Core 10 (.NET 10) | Spring Boot 4.2 (Java 25) | NestJS 12 (Node.js 26) |
|---|---|---|---|
| **Wadah konteks** | `AsyncLocal<T>` (`LogContext` / `BeginScope`) | SLF4J [`MDC`](../../05-lampiran/glosarium.md#mdc) (`ThreadLocal`) | [`AsyncLocalStorage`](../../05-lampiran/glosarium.md#asynclocalstorage) (`node:async_hooks`) |
| **Lintas `await` / thread baru** | Mengalir otomatis bersama `ExecutionContext` | **Tidak otomatis** ke thread pool, `@Async`, atau [virtual thread](../../05-lampiran/glosarium.md#virtual-threads) anak; wajib `TaskDecorator` | Mengalir selama promise lahir di dalam `storage.run()` |
| **Risiko lupa membersihkan** | Rendah bila memakai blok `using` | **Bocor ke request berikut** di thread pool; wajib `MDC.remove()` di `finally` | Hindari `enterWith()`; selalu gunakan `run()` |
| **Panggilan keluar** | `DelegatingHandler` + `IHttpContextAccessor` | `ClientHttpRequestInterceptor` pada `RestClient` | Wrapper `fetch` yang membaca `getStore()` |

Pada Spring Boot 4.2 dengan `spring.threads.virtual.enabled=true`, request HTTP memang memakai virtual thread baru sehingga risiko sisa pool berkurang, tetapi `MDC.remove()` tetap wajib untuk berjaga terhadap perubahan konfigurasi maupun pemanggilan dari pool terjadwal (pembahasan concurrency lengkap ada di [P06 · Model concurrency](../P06-model-concurrency/README.md)).

### Structured logging allowlist

Gunakan [structured logging](../../05-lampiran/glosarium.md#structured-logging) JSON satu baris berbasis allowlist:

- **ASP.NET Core 10:** pakai `Serilog.AspNetCore` `10.0.0`, naikkan `Microsoft.AspNetCore` ke `Warning` agar query string tidak bocor lewat `Hosting.Diagnostics`, dan hindari `HttpLoggingFields.All` yang mencatat body mentah.
- **Spring Boot 4.2:** aktifkan `logging.structured.format.console=ecs` (bawaan tanpa library tambahan) dan tambahkan field lewat `log.atInfo().addKeyValue(...)`.
- **NestJS 12:** pakai `nestjs-pino` (`pino-http`) dengan [log redaction](../../05-lampiran/glosarium.md#log-redaction) untuk `authorization`, `cookie`, dan `x-api-key`.

Jangan menaruh NIK, nomor rekening utuh, kontak PIC supplier, token, atau password di log maupun segmen path URL.

### CORS hanya ditegakkan browser

[CORS](../../05-lampiran/glosarium.md#cors) mengatur [origin](../../05-lampiran/glosarium.md#origin) mana yang boleh membaca response lewat browser; ia **bukan** mekanisme otorisasi. `curl`, script server, dan aplikasi mobile mengabaikannya.

1. **Preflight tanpa token:** request non-simple (`Content-Type: application/json`, `Authorization`, `X-Tenant`, `X-Channel`) memicu [preflight request](../../05-lampiran/glosarium.md#preflight-request) `OPTIONS` tanpa kredensial. Letakkan `UseCors()` sebelum `UseAuthentication()`/`UseAuthorization()` di ASP.NET Core; pakai `CorsFilter` (bukan sekadar `addCorsMappings`) di Spring Boot agar header CORS ikut keluar saat filter menolak request; dan aktifkan `app.enableCors()` dengan `exposedHeaders: ['X-Request-Id']` di NestJS.
2. **Simple `POST` form tetap dijalankan server:** parser `urlencoded` Express aktif default di NestJS, sehingga request tulis lintas origin berbentuk form tetap dieksekusi tanpa preflight kecuali endpoint menolak selain `application/json` dengan `415`.
3. **Larangan wildcard berkredensial:** jangan menggabungkan origin `*` dengan `AllowCredentials`; selalu validasi daftar origin eksplisit dari konfigurasi.

---

## 5. Trade-off arsitektural, failure mode tersembunyi, dan realitas kode capstone

Empat failure mode khas framework yang paling sering mengejutkan engineer senior:

1. **Urutan pipe async antar-argumen (NestJS 12):** urutan global → controller → route → parameter hanya dijamin **per argumen**. Antar-argumen, NestJS menjalankan rantai dengan `Promise.all`, sehingga pipe route argumen pertama bisa selesai lebih dulu daripada pipe global async argumen kedua. Validasi lintas field harus disatukan dalam satu skema objek.
2. **Self-invocation proxy AOP (Spring Boot 4.2):** di Spring Boot 4.x starter AOP berganti nama menjadi `spring-boot-starter-aspectj`. Karena proxy CGLIB hanya mencegat panggilan dari luar bean, pemanggilan `this.methodBeranotasi()` melewati advice audit dan `@Transactional` secara diam-diam. Ekstrak ke bean terpisah.
3. **Scope `IHttpClientFactory` dan `[ApiController]` (ASP.NET Core 10):** `DelegatingHandler` memiliki DI scope sendiri yang terpisah dari HTTP request; inject `CorrelationContext` scoped langsung ke handler akan menghasilkan instance kosong. Gunakan `IHttpContextAccessor` (cek `null` di luar request). Di MVC `[ApiController]`, gagal validasi `ModelState` menjawab `400` sebelum action filter berjalan.
4. **Adapter `InMemory*` vs infrastruktur nyata:** menyimpan state rate limit, idempotency key, atau cache token di `Map` memori (`InMemory*`) hanya bekerja di satu proses. Pada deployment multi-replika, setiap pod menghitung kuota sendiri dan restart menghapus state. Di production NestJS 12, ganti adapter `InMemory*` dengan **`pg`** (PostgreSQL), **`ioredis`** (Redis), atau **`@nats-io/jetstream`** (antrean persisten), sejajar dengan adapter nyata di ASP.NET Core dan Spring Boot.

### Status aktual pipeline pada starter kode ketiga capstone

Memeriksa source code capstone saat ini menunjukkan kesenjangan yang jujur antara desain referensi Modul 22 dan kode starter yang dirampingkan untuk pengujian fitur M1–M5:

| Elemen pipeline | Mini ERP (`MiniErp.Api/Program.cs`) | Core Banking (`capstone-core-banking`) | SaaS Booking (`capstone-saas-booking/src`) |
|---|---|---|---|
| **Authentication** | `AddJwtBearer()`, `UseAuthentication()`, dan `UseAuthorization()` sudah terpasang | Belum ada bean `SecurityFilterChain` eksplisit di `src/main/java` | `JwtAuthGuard` ada di `AppModule`, belum diikat global lewat `APP_GUARD` |
| **RFC 9457 global** | `AddProblemDetails()` + helper `ToHttp()` aktif; belum ada `UseExceptionHandler()` + `IExceptionHandler` | `spring.mvc.problemdetails.enabled=true` aktif; belum ada wrapper error di filter | `JwtAuthGuard` melempar format Problem Details; belum ada global `APP_FILTER` |
| **Correlation ID & log JSON** | Belum ada `CorrelationIdMiddleware` atau `UseSerilogRequestLogging()` | Belum ada filter MDC atau `logging.structured.format.console=ecs` | `main.ts` hanya memanggil `NestFactory.create(AppModule)`; belum ada `assignRequestId` atau `nestjs-pino` |
| **CORS & raw body** | Belum ada `UseCors()` atau cabang `EnableBuffering()` | Belum ada `CorsFilter` atau `HttpServletRequestWrapper` | Belum ada `enableCors()`, `rawBody: true`, atau penolakan `415` untuk `urlencoded` |

> [!IMPORTANT]
> **Di production:** Jangan mengandalkan default starter capstone atau template framework. Kunci kontrak pipeline lewat integration test otomatis yang membuktikan lima hal: status `400`/`401`/`404`/`500` membawa ID korelasi dan RFC 9457, preflight `OPTIONS` lolos tanpa token hanya untuk origin allowlist, verifikasi HMAC tidak merusak binding body, log JSON bebas data sensitif dan query string, serta konteks tidak bocor antar-request paralel.

Secara ringkas: pilih gaya **ASP.NET Core 10** untuk kendali linier penuh dan overhead minimal; pilih **Spring Boot 4.2** untuk pemisahan tegas keamanan perimeter, MVC, dan AOP lintas protokol dengan `spring-boot-starter-opentelemetry`; pilih **NestJS 12** untuk konvensi arsitektur paling preskriptif bagi tim produk beranggota besar. Lanjutkan ke [P07 · Security & testing](../P07-security-dan-testing/README.md) dan [P08 · Performa & footprint](../P08-performa-dan-footprint/README.md) untuk melihat dampaknya pada keamanan dan benchmark.

---

## Latihan analisis

1. **Audit pipeline tiga capstone.**
   Periksa `Program.cs` pada [Capstone ERP PT Jati Rekaan Furnitama](../../01-aspnet-core/capstone-erp-manufaktur/README.md), `application.properties` serta `src/main/java` pada [Capstone Core Banking Bank Kenari](../../02-spring-boot/capstone-core-banking/README.md), dan `src/main.ts`, `src/app.module.ts`, `src/jwt-auth.guard.ts` pada [Capstone SaaS Booking AntreRapi](../../03-nestjs/capstone-saas-booking/README.md).
   - *Kriteria selesai:* terdapat tabel audit minimal 6 baris komponen (correlation ID, logging JSON, global exception handler, CORS, auth, validation) yang mencatat status aktual dan urutan target production tiap capstone.

2. **Telusuri jalur error auth vs validasi DTO.**
   Bandingkan dua request: `POST` tanpa token dan `POST` bertoken sah dengan JSON rusak pada ketiga framework.
   - *Kriteria selesai:* tertulis tabel/diagram untuk 6 kombinasi (2 skenario × 3 framework) yang menandai apakah `afterCompletion`, operator `error` interceptor NestJS, dan action filter ASP.NET Core berjalan atau dilewati.

3. **Rancang verifikasi raw body HMAC webhook.**
   Susun desain pipeline `POST /webhooks/payment` dengan header `X-Signature` untuk AntreRapi atau Bank Kenari tanpa memicu buffering pada route lain.
   - *Kriteria selesai:* mencakup konfigurasi `UseWhen` + `EnableBuffering()` + reset `Position = 0` (.NET 10), `HttpServletRequestWrapper` berbatas byte (Spring Boot 4.2), dan `rawBody: true` + batas ukuran parser (NestJS 12), beserta satu risiko OOM/parsing per pendekatan.

4. **Analisis propagasi konteks async dan sanitasi log.**
   Bandingkan alur dua pekerjaan background paralel dari satu request HTTP pada `LogContext`, `MDC` (termasuk saat virtual threads aktif), dan `AsyncLocalStorage`, lalu susun aturan sanitasi `X-Correlation-Id`.
   - *Kriteria selesai:* menyertakan pola regex/allowlist ID, minimal 5 field log yang diizinkan vs 5 yang dilarang (termasuk NIK, nomor rekening, kontak PIC), serta strategi pemulihan konteks di consumer background ketiga runtime.

---

## Ringkasan

- **ASP.NET Core 10** merangkai middleware linier Russian Doll di `Program.cs` dengan endpoint/action filter di lapisan dalam; di .NET 10, `IExceptionHandler` yang mengembalikan `true` menekan diagnostik default sehingga logging exception wajib ditulis eksplisit.
- **Spring Boot 4.2** memisahkan Servlet filter / `SecurityFilterChain`, `HandlerInterceptor` / `@RestControllerAdvice` (`DispatcherServlet`), dan AOP proxy (`spring-boot-starter-aspectj`). Error filter tidak masuk advice, dan self-invocation melewati proxy.
- **NestJS 12 (Node.js 26)** menegakkan urutan baku Middleware → Guards → Interceptors → Pipes (`Promise.all` antar-argumen) → Handler → Interceptors, dengan exception filter dicari dari route ke global.
- Taruh correlation ID, access log, dan global exception handler di lapisan terluar—bukan di guard atau interceptor—agar penolakan dini dan `404` tetap tercatat.
- Batasi cakupan dan ukuran raw body buffering khusus route webhook agar verifikasi HMAC tidak mengosongkan body handler maupun membebani memori.
- Pahami batas runtime konteks: `LogContext` mengalir lintas `await`, `MDC` wajib dibersihkan di `finally` dan disalin ke thread anak, dan `AsyncLocalStorage` hanya mengikuti rantai async di dalam `run()`.
- CORS hanya ditegakkan browser; handler CORS wajib mendahului autentikasi dan filter penolak header, sementara request mutasi wajib membatasi `Content-Type` JSON.

---

## Referensi resmi

- [Microsoft Learn · ASP.NET Core Middleware dan urutannya](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/middleware/)
- [Microsoft Learn · Filters pada Minimal API ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/minimal-apis/min-api-filters)
- [Microsoft Learn · Breaking change .NET 10: Exception handler diagnostics suppressed](https://learn.microsoft.com/en-us/aspnet/core/breaking-changes/10/exception-handler-diagnostics-suppressed)
- [Microsoft Learn · IHttpClientFactory dan scope DelegatingHandler](https://learn.microsoft.com/en-us/dotnet/core/extensions/httpclient-factory)
- [Spring Boot Reference · Servlet web applications dan registrasi filter](https://docs.spring.io/spring-boot/reference/web/servlet.html)
- [Spring Boot Reference · Structured logging](https://docs.spring.io/spring-boot/reference/features/logging.html)
- [Spring Framework Reference · HandlerInterceptor](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-servlet/handlermapping-interceptor.html)
- [Spring Security Reference · Servlet Architecture dan FilterChain](https://docs.spring.io/spring-security/reference/servlet/architecture.html)
- [Jakarta Servlet 6.1 Specification · URI path canonicalization](https://jakarta.ee/specifications/servlet/6.1/jakarta-servlet-spec-6.1.html#uri-path-canonicalization)
- [NestJS Documentation · Request lifecycle](https://docs.nestjs.com/faq/request-lifecycle)
- [NestJS Documentation · Execution context dan Reflector](https://docs.nestjs.com/fundamentals/execution-context)
- [NestJS Documentation · Async Local Storage](https://docs.nestjs.com/recipes/async-local-storage)
- [Node.js Documentation · Asynchronous context tracking (`AsyncLocalStorage`)](https://nodejs.org/api/async_context.html)
- [Prisma Documentation · Client extensions dan query interception](https://www.prisma.io/docs/orm/prisma-client/client-extensions)
- [MDN Web Docs · Cross-Origin Resource Sharing (CORS)](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS)
- [W3C Recommendation · Trace Context](https://www.w3.org/TR/trace-context/)

---

← [P03 · Dependency injection & lifecycle](../P03-dependency-injection-dan-lifecycle/README.md) · [Perbandingan](../README.md) · [Silabus](../../SILABUS.md) · [P05 · Data access: EF Core vs JPA vs Prisma](../P05-data-access-dan-orm/README.md) →
