# P03 · Dependency injection & lifecycle

> **Bagian:** 04 · Perbandingan · **Estimasi:** ±2 jam · **Prasyarat:** Minimal menyelesaikan Bagian II di minimal dua track.

Ketiga framework menempatkan dependency injection (DI) di jantung arsitekturnya, tetapi mekanisme registrasi, isolasi modul, dan aturan lifetime-nya berbeda cukup tajam. Salah memahami scope di salah satu framework dapat memicu kebocoran data antar user (captive dependency), overhead proxy tersembunyi, atau penurunan throughput yang drastis.

---

## 1. Arsitektur container dan enkapsulasi modul

1. **ASP.NET Core (`IServiceCollection` & `IServiceProvider`):**
   Container bersifat datar (flat) di level aplikasi. Semua service yang didaftarkan di `Program.cs` atau extension method (`AddInfrastructure()`) bisa langsung di-resolve oleh komponen mana saja selama tipenya terdaftar. Isolasi dicapai lewat namespace/project assembly dan konvensi extension method, bukan oleh DI container-nya.

2. **Spring Boot (`ApplicationContext` & Bean Factory):**
   Spring memindai komponen (`@ComponentScan`) dan menjalankan auto-configuration untuk membentuk satu graf bean terpadu. Isolasi dilakukan dengan package structure, `@Conditional*`, atau Spring Modulith. Karena Java memakai reflection dan bytecode proxy (CGLIB/JDK Dynamic Proxy), Spring dapat membungkus bean secara transparan untuk `@Transactional`, `@Async`, atau `@Cacheable`.

3. **NestJS (Module Graph DI):**
   DI NestJS bersifat **modular dan terenkapsulasi**. Sebuah provider di dalam `@Module()` bersifat privat secara default; modul lain hanya bisa me-resolve-nya jika modul pemilik memasukkannya ke array `exports` dan modul pemakai meng-import modul tersebut (kecuali ditandai `@Global()`). Pendekatan ini mencegah spageti dependency sejak awal, tetapi memunculkan tantangan circular dependency jika dua modul saling membutuhkan.

```mermaid
flowchart TB
    subgraph NET[".NET IServiceProvider (Flat)"]
        N1["Program.cs / Extension Methods"] --> N2["IServiceProvider Global"]
        N2 --> N3["Singleton / Scoped / Transient"]
    end

    subgraph SB["Spring ApplicationContext (Proxy-driven)"]
        S1["@ComponentScan + AutoConfiguration"] --> S2["BeanFactory + AOP Proxy"]
        S2 --> S3["singleton / request / prototype"]
    end

    subgraph NJ["NestJS Module Graph (Encapsulated)"]
        M1["AuthModule (exports AuthService)"] --> M2["BookingModule (imports AuthModule)"]
        M2 --> M3["DEFAULT / REQUEST / TRANSIENT"]
    end
```

---

## 2. Perbandingan scope dan lifecycle hooks

| Konsep | ASP.NET Core 10 | Spring Boot 4.2 | NestJS 12 |
|---|---|---|---|
| **Single instance per app** | `AddSingleton` (default untuk infra statis) | `singleton` (default semua `@Bean`/`@Service`) | `Scope.DEFAULT` (default semua `@Injectable`) |
| **Per HTTP request** | `AddScoped` (default `DbContext`) | `@RequestScope` (dibungkus proxy) | `Scope.REQUEST` (membentuk sub-tree baru per request) |
| **Instance baru tiap inject** | `AddTransient` | `prototype` | `Scope.TRANSIENT` |
| **Startup hook** | `IHostedService.StartAsync` | `@PostConstruct` / `ApplicationRunner` | `OnModuleInit` / `OnApplicationBootstrap` |
| **Graceful shutdown hook** | `IHostedService.StopAsync` / `IAsyncDisposable` | `@PreDestroy` / `SmartLifecycle` | `OnModuleDestroy` / `OnApplicationShutdown` |
| **Deteksi error scope** | `ValidateScopes = true` (aktif otomatis di Development) | Proxy lazy lookup (`ScopedProxyMode`) | Otomatis melempar error dependensi saat bootstrap |

---

## 3. Tiga jebakan klasik DI di tiap framework

### A. ASP.NET Core: Captive Dependency

Jika service `Singleton` men-inject service `Scoped` (misalnya `DbContext`), maka `DbContext` ikut hidup selamanya di dalam `Singleton` tersebut. Akibatnya: memory leak, state change tracker kotor antar request, dan race condition thread-safety.

```csharp
// SALAH: Singleton menangkap Scoped DbContext -> dilempar error saat ValidateScopes = true
builder.Services.AddSingleton<ReportGenerator>();
builder.Services.AddDbContext<AppDbContext>(); // default Scoped

// BENAR: Inject IServiceScopeFactory di dalam Singleton jika butuh DbContext sesekali
public sealed class ReportGenerator(IServiceScopeFactory scopeFactory)
{
    public async Task GenerateAsync(CancellationToken ct)
    {
        await using var scope = scopeFactory.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        // gunakan db secara aman di scope terbatas
    }
}
```

### B. Spring Boot: Self-invocation yang melewati proxy

Karena Spring Boot membungkus `@Service` dengan proxy untuk menjalankan `@Transactional` atau `@Cacheable`, memanggil method bertanda `@Transactional` dari method lain di dalam class yang sama (`this.saveInternal()`) **tidak melewati proxy**, sehingga transaksi tidak pernah dibuka! Solusinya adalah memisahkan method tersebut ke bean terpisah atau memakai `TransactionTemplate`.

### C. NestJS: Request-scope bubble-up & circular dependency

Di NestJS, jika satu provider paling bawah ditandai `@Injectable({ scope: Scope.REQUEST })`, **seluruh chain provider yang meng-inject-nya sampai ke Controller ikut berubah menjadi `REQUEST` scoped**—artinya seluruh graf tersebut harus di-instantiate ulang pada setiap HTTP request, yang dapat menurunkan throughput secara signifikan.

```typescript
// HINDARI Scope.REQUEST hanya untuk menyimpan tenantId / correlationId:
// GUNAKAN AsyncLocalStorage bersama provider Scope.DEFAULT (singleton)!
import { AsyncLocalStorage } from 'node:async_hooks';

export const requestContextStorage = new AsyncLocalStorage<{ tenantId: string }>();

@Injectable() // Tetap Scope.DEFAULT!
export class TenantContextService {
  getTenantId(): string | undefined {
    return requestContextStorage.getStore()?.tenantId;
  }
}
```

Untuk circular dependency antar dua modul NestJS (`ModuleA` butuh `ModuleB` dan sebaliknya), `forwardRef(() => ModuleB)` bisa dipakai sebagai jalan pintas, namun solusi yang lebih sehat adalah mengekstrak domain event atau shared module ketiga agar graf dependensi tetap asiklik (DAG).

> [!IMPORTANT]
> **Di production:** Aktifkan `ValidateScopes` dan `ValidateOnBuild` di ASP.NET Core (bahkan saat CI testing), hindari `Scope.REQUEST` di NestJS dengan menggantinya memakai `AsyncLocalStorage`, dan gunakan `TransactionTemplate` atau pemisahan bean di Spring Boot agar tidak terjebak self-invocation proxy.

> [!WARNING]
> **Jebakan:** Menggunakan Service Locator (`IServiceProvider.GetService` atau `ModuleRef.get` atau `ApplicationContext.getBean`) secara sembarangan di dalam business service. Itu menyembunyikan dependensi class dari constructor sehingga unit test menjadi sulit dan rapuh.

---

## Latihan analisis

1. Periksa registrasi DI pada salah satu modul atau capstone di ketiga track: [DI & IoC di ASP.NET Core](../../01-aspnet-core/bagian-2-fondasi-framework/18-dependency-injection-dan-ioc/README.md), [DI & IoC di Spring Boot](../../02-spring-boot/bagian-2-fondasi-framework/18-dependency-injection-dan-ioc/README.md), dan [DI & IoC di NestJS](../../03-nestjs/bagian-2-fondasi-framework/18-dependency-injection-dan-ioc/README.md).
2. Temukan bagaimana masing-masing capstone menyimpan konteks tenant/request (`ITenantContext`, `SecurityContext` / `TenantContext`, dan `AsyncLocalStorage` / Prisma RLS) tanpa memicu captive dependency atau request-scope bubble-up.

---

## Ringkasan

- ASP.NET Core memakai container flat dengan 3 lifetime eksplisit (`Singleton`, `Scoped`, `Transient`) dan validasi `ValidateScopes`.
- Spring Boot memakai `ApplicationContext` berbasis proxy AOP; mayoritas bean adalah `singleton`, sehingga kewaspadaan utama ada pada self-invocation dan proxy scope.
- NestJS memaksakan enkapsulasi berbasis `@Module`, dengan jebakan utama berupa bubble-up `Scope.REQUEST` yang dapat dihindari memakai `AsyncLocalStorage`.

---

← [P02 · Rosetta Stone: satu konsep, tiga implementasi](../P02-rosetta-stone/README.md) · [Perbandingan](../README.md) · [Silabus](../../SILABUS.md) · [P04 · Request pipeline: middleware, filter, interceptor, guard](../P04-request-pipeline/README.md) →
