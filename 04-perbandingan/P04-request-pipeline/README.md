# P04 · Request pipeline: middleware, filter, interceptor, guard

> **Bagian:** 04 · Perbandingan · **Estimasi:** ±2 jam · **Prasyarat:** Minimal menyelesaikan Bagian II di minimal dua track.

Saat sebuah HTTP request menyentuh port aplikasi, ia melewati berlapis-lapis komponen sebelum dan sesudah menyentuh handler bisnis. Jika Anda menaruh logika di lapisan yang salah—misalnya mengecek role endpoint di middleware padahal metadata route belum di-resolve, atau membaca body stream tanpa buffering—hasilnya adalah bug yang membingungkan. Modul ini memetakan anatomi request pipeline di ketiga framework secara sejajar.

---

## 1. Perbandingan urutan eksekusi request pipeline

1. **ASP.NET Core 10:**
   Kestrel menerima request lalu meneruskannya ke rantai **Middleware** yang urutannya ditentukan oleh urutan pemanggilan `app.Use*()` di `Program.cs`. Middleware bersifat model Russian Doll (masuk → `next()` → keluar). Setelah `UseRouting()`, konteks endpoint (`GetEndpoint()`) sudah diketahui sehingga middleware autentikasi, otorisasi, dan rate limiter bisa membaca atribut/metadata endpoint. Barulah setelah itu **Endpoint Filters** (Minimal API) atau **Action Filters** (MVC) berjalan tepat sebelum dan sesudah handler.

2. **Spring Boot 4.2:**
   Embedded Tomcat/Undertow menyerahkan request terlebih dahulu ke rantai **Servlet Filter** (level Servlet API, di luar konteks Spring MVC) termasuk **Spring Security Filter Chain**. Setelah lolos, `DispatcherServlet` me-resolve handler controller lalu memanggil **`HandlerInterceptor.preHandle()`**, diikuti konversi JSON (`HttpMessageConverter`) dan `@Valid`, baru masuk ke method `@RestController`. Saat keluar, berjalan `postHandle()` (sebelum render) dan `afterCompletion()`. Exception yang dilempar dari controller ditangkap oleh **`@RestControllerAdvice`**.

3. **NestJS 12:**
   NestJS memiliki pipeline lima lapisan yang paling eksplisit dan kaku urutannya di atas adapter Fastify/Express:
   **Middleware** → **Guards** (otorisasi, punya akses `ExecutionContext` dan metadata `@SetMetadata`) → **Interceptors (before)** (RxJS observable pre-handler) → **Pipes** (transformasi & validasi DTO) → **Route Handler** → **Interceptors (after)** (transformasi response/logging durasi). Jika terjadi error di lapisan mana pun setelah Middleware, **Exception Filters** mengambil alih.

```mermaid
flowchart LR
    subgraph NET["ASP.NET Core Pipeline"]
        N1["Middleware (Correlation, ExceptionHandler)"] --> N2["UseRouting & AuthN/AuthZ"]
        N2 --> N3["Endpoint Filter (Validation)"]
        N3 --> N4["Endpoint Handler"]
    end

    subgraph SB["Spring Boot Pipeline"]
        S1["Servlet Filter & SecurityFilterChain"] --> S2["DispatcherServlet"]
        S2 --> S3["HandlerInterceptor.preHandle"]
        S3 --> S4["MessageConverter & @Valid"]
        S4 --> S5["@RestController -> @RestControllerAdvice"]
    end

    subgraph NJ["NestJS Pipeline"]
        J1["Middleware (Raw Body, Correlation)"] --> J2["Guards (JWT, Roles, CASL)"]
        J2 --> J3["Interceptor Before"]
        J3 --> J4["Pipes (ValidationPipe)"]
        J4 --> J5["Controller -> Interceptor After / ExceptionFilter"]
    end
```

---

## 2. Pemetaan cross-cutting concerns ke komponen yang tepat

| Kebutuhan Cross-Cutting | ASP.NET Core 10 | Spring Boot 4.2 | NestJS 12 |
|---|---|---|---|
| **Correlation ID & Trace Header** | Middleware paling awal (`app.Use`) | `OncePerRequestFilter` (order tertinggi) | Middleware global (`AsyncLocalStorage`) |
| **Raw Body untuk HMAC Webhook** | `context.Request.EnableBuffering()` sebelum reader | `ContentCachingRequestWrapper` / custom filter | `rawBody: true` di `NestFactory.create` + Middleware |
| **Authentication (JWT/OAuth2)** | `UseAuthentication()` middleware | `SecurityFilterChain` (BearerTokenAuthenticationFilter) | `AuthGuard` (Passport / JWKS) |
| **Authorization / RBAC / ABAC** | `UseAuthorization()` + `[Authorize]` / `IAuthorizationHandler` | `SecurityFilterChain` + `@PreAuthorize` | `RolesGuard` / `PoliciesGuard` (`Reflector`) |
| **Rate Limiting** | `UseRateLimiter()` (bawaan .NET) | Filter + Bucket4j / Resilience4j | `ThrottlerGuard` (`@nestjs/throttler`) |
| **Validasi & Transformasi DTO** | Endpoint Filter (`IEndpointFilter`) / Model Binder | `HandlerMethodArgumentResolver` + `@Valid` | `ValidationPipe` (`class-validator` / Zod) |
| **Audit Duration & Response Wrapper** | Middleware atau Endpoint Filter | `HandlerInterceptor` atau `@RestControllerAdvice` (`ResponseBodyAdvice`) | `Interceptor` dengan RxJS `tap()` / `map()` |
| **Global Error -> RFC 9457** | `IExceptionHandler` (`AddExceptionHandler`) | `@RestControllerAdvice` (`ResponseEntityExceptionHandler`) | `@Catch()` `ExceptionFilter` |

---

## 3. Contoh perbandingan: Membaca metadata route dan menyuntikkan header timing

Perhatikan perbedaan kapan metadata route tersedia:

- Di **ASP.NET Core**, middleware sebelum `UseRouting()` melihat `context.GetEndpoint() == null`. Oleh karena itu, `UseAuthentication()` dan `UseAuthorization()` wajib diletakkan **setelah** `UseRouting()` (di Minimal API modern, routing otomatis aktif sehingga urutan relatif `UseAuthentication()` → `UseAuthorization()` → endpoint tetap krusial).
- Di **Spring Boot**, `OncePerRequestFilter` tidak punya akses langsung ke `HandlerMethod` tanpa lookup manual, sehingga pemeriksaan `@PreAuthorize` atau metadata controller lebih idiomatis memakai `HandlerInterceptor` atau Spring Security Method Security.
- Di **NestJS**, **Middleware** tidak memiliki `ExecutionContext` (tidak bisa membaca decorator `@Roles()` atau `@Public()`). Gunakan **Guard** (`context.getHandler()`) bersama `Reflector` untuk membaca metadata tersebut.

```typescript
// NestJS Guard: membaca metadata @Public() sebelum memvalidasi JWT
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;
    // lanjut verifikasi Bearer JWT...
    return true;
  }
}
```

> [!IMPORTANT]
> **Di production:** Tempatkan Correlation ID, panic/exception handler global, dan raw-body buffering di lapisan paling luar pipeline agar setiap error—termasuk kegagalan validasi DTO atau guard—tetap membawa `traceId` dan format RFC 9457 yang konsisten.

> [!WARNING]
> **Jebakan:** Urutan pendaftaran yang salah atau mutasi stream body tanpa reset posisi. Di ASP.NET Core, membaca `Request.Body` di middleware HMAC tanpa `EnableBuffering()` dan `Position = 0` membuat model binding endpoint menerima stream kosong (HTTP 400). Di NestJS, lupa mengaktifkan `rawBody: true` saat bootstrap menyebabkan `req.rawBody` bernilai `undefined` saat verifikasi webhook.

---

## Latihan analisis

1. Bandingkan urutan pipeline di ketiga proyek Anda:
   - Cek `Program.cs` pada [Capstone ERP](../../01-aspnet-core/capstone-erp-manufaktur/README.md) dan catat urutan middleware dari atas ke bawah.
   - Cek konfigurasi `SecurityFilterChain` dan `@RestControllerAdvice` pada [Capstone Core Banking](../../02-spring-boot/capstone-core-banking/README.md).
   - Cek urutan `app.useGlobalPipes`, `useGlobalGuards`, dan `useGlobalFilters` di [Capstone SaaS Booking](../../03-nestjs/capstone-saas-booking/README.md).
2. Simulasikan satu kasus error validasi DTO: lapisan mana yang pertama kali mencegat request dan lapisan mana yang memformat JSON RFC 9457 di tiap proyek?

---

## Ringkasan

- ASP.NET Core mengandalkan rantai Middleware berurutan + Endpoint/Action Filters; urutan pemanggilan di `Program.cs` menentukan segalanya.
- Spring Boot memisahkan Servlet Filter / `SecurityFilterChain` (level container) dari `HandlerInterceptor` / `@RestControllerAdvice` (level Spring MVC).
- NestJS membagi pipeline menjadi 5 tahap tetap: Middleware → Guards → Interceptors → Pipes → Exception Filters, masing-masing dengan tanggung jawab spesifik.

---

← [P03 · Dependency injection & lifecycle](../P03-dependency-injection-dan-lifecycle/README.md) · [Perbandingan](../README.md) · [Silabus](../../SILABUS.md) · [P05 · Data access: EF Core vs JPA vs Prisma](../P05-data-access-dan-orm/README.md) →
