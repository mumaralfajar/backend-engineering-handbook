# P03 · Dependency injection & lifecycle

> **Bagian:** 04 · Perbandingan · **Level:** Lanjut · **Estimasi:** ±2 jam · **Prasyarat:** Minimal menyelesaikan Bagian II di minimal dua track.

Ketiga framework di repository ini—ASP.NET Core 10 (C# 14, .NET 10), Spring Boot 4.2 (Java 25), dan NestJS 12 (TypeScript 7, Node.js 26)—menempatkan [dependency injection](../../05-lampiran/glosarium.md#dependency-injection) (DI) di jantung arsitekturnya. Konsep dasarnya tampak serupa: deklarasikan kolaborator di constructor, lalu biarkan [IoC container](../../05-lampiran/glosarium.md#ioc-container) merakitnya. Namun saat mengoperasikan beban production, perbedaan internal ketiga container menentukan bug mana yang tertangkap saat startup dan mana yang meledak di bawah traffic tinggi.

Salah memahami [lifetime](../../05-lampiran/glosarium.md#lifetime), enkapsulasi modul, atau proxy dapat memicu kebocoran data lintas perusahaan pada Mini ERP **PT Jati Rekaan Furnitama**, kegagalan rollback transaksi pada **Bank Kenari (PT Bank Kenari Nusantara)**, atau penurunan throughput pada platform SaaS **AntreRapi (PT Antre Rapi Nusantara)**. Modul ini membandingkan filosofi arsitektur, lifecycle hooks, pola multi-implementasi, kegagalan klasik, dan mitigasi production di ketiga stack.

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Membandingkan container DI datar (`IServiceProvider`), berbasis proxy AOP (`ApplicationContext`), dan graf modul terenkapsulasi (`@Module`) beserta trade-off enkapsulasi dan performa startup.
2. Memilih kombinasi lifetime, resolusi multi-implementasi, dan factory registration yang tepat di ASP.NET Core 10, Spring Boot 4.2, serta NestJS 12.
3. Mendiagnosis dan memperbaiki captive dependency, self-invocation proxy AOP, request-scope bubbling, kebocoran `IDisposable`, circular dependency, dan anti-pattern service locator.
4. Merancang propagasi konteks request/tenant dan urutan graceful shutdown resource infrastruktur (`DbContext`, `pg`, `ioredis`, `@nats-io/jetstream`) tanpa melanggar aturan scope.
5. Mengevaluasi kesiapan batas modul DI saat sistem berkembang dari monolith menuju modular monolith.

---

## 1. Filosofi arsitektur container, mekanisme resolusi, dan enkapsulasi modul

Perbedaan utama ketiga framework berakar pada cara setiap runtime menyimpan informasi tipe dan cara container membatasi visibilitas antar komponen.

### 1.1 Sistem tipe runtime: CLR, JVM, dan TypeScript/Node.js

Di **ASP.NET Core 10 (.NET 10)**, CLR mempertahankan informasi tipe interface dan generic argument hingga runtime. Saat Anda mendaftarkan `AddScoped<IPricingRule, VolumeDiscountRule>()`, `IServiceProvider` memetakan `typeof(IPricingRule)` langsung ke `ServiceDescriptor` terkait. Microsoft sengaja menjaga `Microsoft.Extensions.DependencyInjection` tetap minimal tanpa property injection atau proxy AOP bawaan. Desain ini mempercepat resolusi serta mendukung source generator dan Native AOT.

Di **Spring Boot 4.2 (Java 25)**, JVM mempertahankan tipe class dan interface saat runtime sehingga `@ComponentScan` menemukan bean `@Service`, `@Repository`, dan `@Component`. Walau generic parameter mengalami type erasure, Spring melapisi `BeanFactory` dengan [proxy](../../05-lampiran/glosarium.md#proxy) dinamis (CGLIB/JDK Dynamic Proxy) untuk menopang [AOP](../../05-lampiran/glosarium.md#aop). Karena itu, objek `TransferService` yang di-inject ke controller di **Bank Kenari** sering berupa proxy yang membuka transaksi, cache, atau otorisasi sebelum memanggil target asli.

Di **NestJS 12 (TypeScript 7, Node.js 26)**, TypeScript menghapus seluruh `interface` saat di-compile menjadi JavaScript Pure ESM. NestJS membaca metadata `design:paramtypes` dari `reflect-metadata` (`emitDecoratorMetadata: true`) untuk class konkret, lalu mewajibkan [injection token](../../05-lampiran/glosarium.md#injection-token) eksplisit (`Symbol('TOKEN')` + `@Inject(TOKEN)`) untuk interface, primitif, atau fungsi. Lupa memasang `@Inject` membuat container gagal me-resolve token `Object` saat bootstrap.

### 1.2 Batas visibilitas: flat container vs modular graph

Ketiga framework juga mengambil sikap berbeda soal enkapsulasi modul:

1. **ASP.NET Core (`IServiceCollection` & `IServiceProvider`) — flat:** Semua registrasi di `Program.cs` atau extension method (`AddPurchasingServices()`) masuk ke satu registry global. Setelah `builder.Build()`, komponen mana pun bisa me-resolve tipe yang terdaftar. Enkapsulasi di **PT Jati Rekaan Furnitama** dijaga lewat batas assembly `.csproj`, modifier `internal`, dan architecture test.
2. **Spring Boot (`ApplicationContext` & `BeanFactory`) — terpadu dan kondisional:** `@SpringBootApplication` memindai sub-package, mengevaluasi auto-configuration (`@ConditionalOnClass`, `@ConditionalOnMissingBean`, `@ConditionalOnProperty`), lalu menyusun satu graf bean global. Batas modul di **Bank Kenari** ditegakkan via package-private visibility, ArchUnit, atau Spring Modulith.
3. **NestJS (`@Module` Graph) — terenkapsulasi default:** Setiap [provider](../../05-lampiran/glosarium.md#provider) di array `providers` bersifat privat bagi modul pemiliknya. `BookingModule` pada **AntreRapi** hanya bisa meng-inject `AuthService` jika `AuthModule` menaruhnya di `exports` dan `BookingModule` meng-import `AuthModule`. Decorator `@Global()` sebaiknya hanya dipakai untuk utilitas infrastruktur lintas seluruh aplikasi.

```mermaid
flowchart TB
    subgraph NET["ASP.NET Core 10: Flat IServiceProvider"]
        N1["Program.cs dan Extension Methods"] --> N2["IServiceCollection (Registry)"]
        N2 --> N3["IServiceProvider Global"]
        N3 --> N4["Batas modul: assembly dan internal"]
    end

    subgraph SB["Spring Boot 4.2: Proxy-Driven ApplicationContext"]
        S1["ComponentScan dan AutoConfiguration"] --> S2["BeanDefinition dan Conditional"]
        S2 --> S3["BeanFactory plus AOP Proxy"]
        S3 --> S4["Batas modul: package dan Modulith"]
    end

    subgraph NJ["NestJS 12: Encapsulated Module Graph"]
        M1["AuthModule (exports AuthService)"] --> M2["BookingModule (imports AuthModule)"]
        M2 --> M3["Container per Modul"]
        M3 --> M4["Batas modul: dipaksa DI container"]
    end
```

### 1.3 Trade-off arsitektur container

| Dimensi | ASP.NET Core 10 (C# 14) | Spring Boot 4.2 (Java 25) | NestJS 12 (TypeScript 7) |
|---|---|---|---|
| **Topologi** | Flat global (`IServiceProvider`) | Terpadu (`ApplicationContext`) | Berbatas per `@Module()` |
| **Kontrak interface** | Tipe CLR utuh termasuk generic | Tipe JVM (erasure type arg) | Hilang saat compile; wajib `Symbol`/string |
| **Interception / AOP** | Tidak bawaan (pakai decorator/middleware) | Built-in via CGLIB/JDK Proxy | Tidak di DI (pakai Interceptor/Guard/Pipe) |
| **Deteksi error startup** | Aktif bila `ValidateOnBuild = true` | Otomatis saat refresh context | Otomatis saat `NestFactory.create()` |
| **Registrasi ganda** | Last-write-wins diam-diam | `NoUniqueBeanDefinitionException` | Menimpa token dalam modul sama |
| **Native AOT / cold start** | Sangat baik (`PublishAot=true`) | Baik via Spring AOT + lite mode | Mengandalkan ESM bundling V8 |

Pada ASP.NET Core, memanggil `AddScoped<IPricingRule, RuleA>()` lalu `AddScoped<IPricingRule, RuleB>()` membuat resolusi tunggal diam-diam memakai `RuleB`, sedangkan `IEnumerable<IPricingRule>` mengembalikan keduanya. Gunakan `TryAddScoped` di extension method agar tidak menimpa override secara tak sengaja, dan pakai `TryAddEnumerable` ketika beberapa validator atau plugin berbeda perlu mendaftarkan implementasi ke kontrak yang sama tanpa duplikasi tipe identik. Sebaliknya, Spring Boot gagal keras dengan `NoUniqueBeanDefinitionException` jika dua bean cocok tanpa `@Primary` atau `@Qualifier`—lebih aman untuk produksi finansial karena memaksa arsitek menentukan kandidat utama secara eksplisit.

Perhatikan pula perbedaan perlakuan siklus dependensi ([circular dependency](../../05-lampiran/glosarium.md#circular-dependency)) saat container menyala. Sejak Spring Boot 2.6 hingga Spring Boot 4.2, siklus antar bean ditolak secara default (`spring.main.allow-circular-references=false`) dan langsung melempar `BeanCurrentlyInCreationException`. ASP.NET Core mendeteksi siklus resolusi constructor saat `ValidateOnBuild = true` atau saat graph pertama kali dirakit di runtime, melempar `InvalidOperationException` berisi rantai tipe pembentuk siklus. NestJS juga menghentikan bootstrap ketika dua modul atau provider saling meng-inject tanpa `forwardRef`, karena salah satu class belum selesai dievaluasi ketika `design:paramtypes` dibaca. Dalam ketiga stack, keputusan paling sehat sama: jangan menyalakan flag pengizinan siklus atau menumpuk lazy proxy; ekstrak bagian bersama ke komponen ketiga atau komunikasikan lewat event agar graf tetap berbentuk Directed Acyclic Graph (DAG).

Untuk detail implementasi per track, rujuk [DI & IoC ASP.NET Core](../../01-aspnet-core/bagian-2-fondasi-framework/18-dependency-injection-dan-ioc/README.md), [DI & IoC Spring Boot](../../02-spring-boot/bagian-2-fondasi-framework/18-dependency-injection-dan-ioc/README.md), dan [DI & IoC NestJS](../../03-nestjs/bagian-2-fondasi-framework/18-dependency-injection-dan-ioc/README.md).

---

## 2. Perbandingan scope, lifetime, dan lifecycle hooks

Pemilihan [lifetime](../../05-lampiran/glosarium.md#lifetime) menentukan kepemilikan state, keamanan concurrency, dan kapan resource eksternal seperti koneksi TCP dilepas.

### 2.1 Tabel perbandingan scope dan lifecycle

| Aspek | ASP.NET Core 10 (.NET 10) | Spring Boot 4.2 (Java 25) | NestJS 12 (Node.js 26) |
|---|---|---|---|
| **Per aplikasi** | `AddSingleton` | `singleton` (default) | `Scope.DEFAULT` (default) |
| **Per HTTP request** | `AddScoped` (default `DbContext`) | `@RequestScope` (scoped proxy) | `Scope.REQUEST` (sub-tree baru) |
| **Per resolusi** | `AddTransient` | `prototype` | `Scope.TRANSIENT` (per consumer) |
| **Sub-scope manual** | `IServiceScopeFactory.CreateAsyncScope()` | `ObjectProvider<T>` | `ContextIdFactory` + `ModuleRef` |
| **Hook startup** | `IHostedService.StartAsync` | `@PostConstruct` / `ApplicationRunner` | `OnModuleInit` / `OnApplicationBootstrap` |
| **Hook shutdown** | `StopAsync` / `IAsyncDisposable` | `@PreDestroy` / `SmartLifecycle` | `OnModuleDestroy` / `OnApplicationShutdown` |
| **Graceful shutdown** | Default aktif (`ShutdownTimeout`) | `server.shutdown=graceful` | Wajib `app.enableShutdownHooks()` |
| **Validasi scope** | `ValidateScopes` & `ValidateOnBuild` | Eager singleton + scoped proxy | Graph check + `REQUEST` bubble-up |
| **Multi-implementasi** | Keyed services (`[FromKeyedServices]`) | `@Primary` + `@Qualifier` | `Symbol` token + `@Inject` |

Ketiga mode singleton (`AddSingleton`, `singleton`, `Scope.DEFAULT`) adalah *singleton per container*, bukan GoF Singleton `static`. Integration test paralel tetap terisolasi selama Anda tidak menyimpan mutable state pada field `static` atau variabel level modul.

Untuk scope pendek, perhatikan perbedaan pembersihan: ASP.NET Core melacak objek `Transient` yang mengimplementasikan `IDisposable` hingga scope pembuatnya selesai. Spring Boot justru **tidak** memanggil `@PreDestroy` pada bean `prototype`; pemanggil wajib membersihkannya sendiri. Di NestJS, instance `Scope.TRANSIENT` yang di-inject ke consumer `Scope.DEFAULT` ikut hidup seumur consumer tersebut, meski terpisah dari instance milik consumer lain.

### 2.2 Alur startup dan graceful shutdown

Saat Kubernetes mengirim sinyal `SIGTERM`, urutan teardown menentukan apakah request in-flight selesai bersih atau koneksi terputus paksa:

```mermaid
sequenceDiagram
    participant OS as Kubernetes SIGTERM
    participant NET as ASP.NET Core Host
    participant SB as Spring ApplicationContext
    participant NJ as NestJS App

    Note over NET,NJ: Startup
    NET->>NET: Build IServiceProvider + ValidateOnBuild
    NET->>NET: IHostedService.StartAsync()
    SB->>SB: Refresh BeanFactory + @PostConstruct
    SB->>SB: SmartLifecycle.start()
    NJ->>NJ: Resolve Module Graph + OnModuleInit()
    NJ->>NJ: OnApplicationBootstrap() + listen()

    Note over NET,NJ: Graceful Shutdown
    OS->>NET: Stop new traffic
    NET->>NET: StopAsync() lalu DisposeAsync()
    OS->>SB: Drain in-flight requests
    SB->>SB: SmartLifecycle.stop() lalu @PreDestroy
    OS->>NJ: Stop server (wajib enableShutdownHooks)
    NJ->>NJ: OnModuleDestroy() lalu OnApplicationShutdown()
```

Celah operasional terbesar berada di **NestJS 12**: tanpa `app.enableShutdownHooks()` di `main.ts`, `NestFactory.create()` tidak mengaitkan listener `SIGTERM`/`SIGINT`. Akibatnya `onModuleDestroy()` tidak pernah berjalan sehingga pool `pg`, client `ioredis`, dan koneksi `@nats-io/jetstream` pada **AntreRapi** terpotong mendadak saat rolling update. Di **Spring Boot 4.2**, `server.shutdown=graceful` menunggu request selesai hingga batas `spring.lifecycle.timeout-per-shutdown-phase` sebelum menjalankan `@PreDestroy`. Di **ASP.NET Core 10**, `StopAsync` dijalankan terbalik dari urutan registrasi `IHostedService`, diikuti `DisposeAsync()`.

Satu jebakan lifecycle yang sering luput adalah menempatkan pekerjaan jaringan berat atau loop sinkronisasi panjang di dalam startup hook (`@PostConstruct`, `OnModuleInit`, atau `IHostedService.StartAsync`). Pada Kubernetes, hook startup yang lambat menunda readiness probe hingga container dianggap gagal dan di-restart berulang kali (CrashLoopBackOff). Pola yang lebih aman adalah melakukan validasi ringan dan koneksi pool lazy saat bootstrap, lalu memindahkan pemanasan cache atau sinkronisasi awal ke background worker asynchronous yang tidak menahan pembukaan port HTTP. Untuk shutdown, urutkan teardown secara disiplin: hentikan consumer antrean dan cron job terlebih dahulu agar tidak ada pesan baru yang diambil, tunggu request HTTP in-flight tuntas, barulah tutup pool database dan koneksi broker. Di ASP.NET Core, bila sebuah dependency mengimplementasikan `IAsyncDisposable` saja tanpa `IDisposable`, pastikan pemanggil manual selalu memakai `await using var scope = scopeFactory.CreateAsyncScope();`—memanggil `CreateScope()` sinkron akan memicu `InvalidOperationException` ketika scope ditutup.

---

## 3. Multi-implementasi, factory registration, dan resolusi dinamis

Kasus domain nyata selalu memiliki lebih dari satu implementasi interface: notifikasi email vs WhatsApp di **PT Jati Rekaan Furnitama**, biaya BI-FAST vs RTGS di **Bank Kenari**, serta kebijakan diskon per tenant di **AntreRapi**.

### 3.1 Studi kode berdampingan

#### ASP.NET Core 10 (C# 14) — Keyed Services + Factory Registration

```csharp
// File: src/MiniErp.Notifications/NotificationsModuleExtensions.cs
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace MiniErp.Notifications;

public interface INotificationChannel
{
    Task SendAsync(string recipient, string message, CancellationToken ct);
}

public sealed record PricingThreshold(decimal MaxAutoApproveIdr);

public static class NotificationsModuleExtensions
{
    public static IServiceCollection AddMiniErpNotifications(this IServiceCollection services)
    {
        services.AddKeyedSingleton<INotificationChannel, EmailChannel>("email");
        services.AddKeyedSingleton<INotificationChannel, WhatsAppChannel>("whatsapp");

        services.TryAddScoped(sp =>
        {
            var config = sp.GetRequiredService<IConfiguration>();
            var maxApprove = config.GetValue<decimal>("Approval:MaxAutoApproveIdr");
            return new PricingThreshold(maxApprove);
        });

        services.TryAddScoped(typeof(IRepository<>), typeof(EfRepository<>));
        return services;
    }
}

public sealed class PurchaseAlertCoordinator(
    [FromKeyedServices("email")] INotificationChannel emailChannel,
    [FromKeyedServices("whatsapp")] INotificationChannel whatsappChannel,
    PricingThreshold threshold)
{
    public Task NotifyOverLimitAsync(string recipient, decimal totalIdr, CancellationToken ct) =>
        totalIdr > threshold.MaxAutoApproveIdr
            ? whatsappChannel.SendAsync(recipient, $"PO butuh approval: Rp{totalIdr:N0}", ct)
            : emailChannel.SendAsync(recipient, $"PO disetujui otomatis: Rp{totalIdr:N0}", ct);
}
```

#### Spring Boot 4.2 (Java 25) — `@Primary`, `@Qualifier`, dan `@Configuration(proxyBeanMethods = false)`

```java
// File: src/main/java/com/example/corebanking/notification/NotificationConfig.java
package com.example.corebanking.notification;

import java.math.BigDecimal;
import java.time.Clock;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Primary;
import org.springframework.stereotype.Service;

public interface FeeCalculator {
    BigDecimal calculate(BigDecimal amountIdr);
}

@Service("bifastFee")
@Primary
class BifastFeeCalculator implements FeeCalculator {
    @Override
    public BigDecimal calculate(BigDecimal amountIdr) {
        return new BigDecimal("2500.00");
    }
}

@Service("rtgsFee")
class RtgsFeeCalculator implements FeeCalculator {
    @Override
    public BigDecimal calculate(BigDecimal amountIdr) {
        return new BigDecimal("30000.00");
    }
}

@Configuration(proxyBeanMethods = false)
public class NotificationConfig {
    @Bean
    @ConditionalOnMissingBean
    public Clock systemClock() {
        return Clock.systemUTC();
    }

    @Bean
    @ConditionalOnProperty(name = "bank.audit.mode", havingValue = "strict", matchIfMissing = true)
    public AuditPolicy strictAuditPolicy() {
        return AuditPolicy.strict();
    }
}

@Service
public class TransferFeeCoordinator {
    private final FeeCalculator defaultCalculator;
    private final FeeCalculator rtgsCalculator;
    private final Clock clock;

    public TransferFeeCoordinator(
            FeeCalculator defaultCalculator,
            @Qualifier("rtgsFee") FeeCalculator rtgsCalculator,
            Clock clock) {
        this.defaultCalculator = defaultCalculator;
        this.rtgsCalculator = rtgsCalculator;
        this.clock = clock;
    }

    public BigDecimal computeFee(boolean useRtgs, BigDecimal amountIdr) {
        FeeCalculator selected = useRtgs ? rtgsCalculator : defaultCalculator;
        return selected.calculate(amountIdr);
    }
}
```

#### NestJS 12 (TypeScript 7) — `Symbol` Token, `useExisting`, dan `forRootAsync`

```typescript
// File: src/policy/policy.module.ts
import { DynamicModule, Inject, Injectable, Module } from '@nestjs/common';

export const CLOCK_TOKEN = Symbol('CLOCK_TOKEN');
export const NOTIFIER_TOKEN = Symbol('NOTIFIER_TOKEN');
export const PRIMARY_NOTIFIER_ALIAS = Symbol('PRIMARY_NOTIFIER_ALIAS');
export const POLICY_OPTIONS_TOKEN = Symbol('POLICY_OPTIONS_TOKEN');

export interface Clock {
  now(): Date;
}

export interface Notifier {
  send(recipient: string, message: string): Promise<void>;
}

export interface PolicyOptions {
  tenantSlug: string;
  discountRatePercent: bigint;
}

@Injectable()
export class PolicyService {
  constructor(
    @Inject(POLICY_OPTIONS_TOKEN) private readonly options: PolicyOptions,
    @Inject(CLOCK_TOKEN) private readonly clock: Clock,
    @Inject(NOTIFIER_TOKEN) private readonly notifier: Notifier,
  ) {}

  calculateFinalPriceIdr(basePriceIdr: bigint): bigint {
    const discount = (basePriceIdr * this.options.discountRatePercent) / 100n;
    return basePriceIdr - discount;
  }

  stamp(message: string): string {
    return `${this.options.tenantSlug}|${this.clock.now().toISOString()}|${message}`;
  }
}

@Module({})
export class PolicyModule {
  static forRootAsync(config: {
    imports?: any[];
    inject?: any[];
    useFactory: (...args: any[]) => Promise<PolicyOptions> | PolicyOptions;
  }): DynamicModule {
    return {
      module: PolicyModule,
      imports: config.imports ?? [],
      providers: [
        {
          provide: POLICY_OPTIONS_TOKEN,
          inject: config.inject ?? [],
          useFactory: config.useFactory,
        },
        {
          provide: PRIMARY_NOTIFIER_ALIAS,
          useExisting: NOTIFIER_TOKEN,
        },
        PolicyService,
      ],
      exports: [PolicyService, POLICY_OPTIONS_TOKEN, PRIMARY_NOTIFIER_ALIAS],
    };
  }
}
```

### 3.2 Override testing dan koleksi strategi

Constructor injection menjaga unit test tetap murni tanpa menyalakan framework. Untuk integration test, tiap stack punya alat override berbeda:

| Kebutuhan Testing | ASP.NET Core 10 | Spring Boot 4.2 | NestJS 12 |
|---|---|---|---|
| **Override E2E** | `WebApplicationFactory` + `ConfigureTestServices` | `@SpringBootTest` + `@MockitoBean` | `.overrideProvider(TOKEN).useValue(...)` |
| **Test kondisional cepat** | `ServiceCollection` manual + `BuildServiceProvider` | `ApplicationContextRunner` | `Test.createTestingModule(...)` |
| **Injeksi semua implementasi** | `IEnumerable<T>` | `List<T>` / `Map<String, T>` + `@Order` | `useFactory` manual |

ASP.NET Core unggul pada open generics (`typeof(IRepository<>)`) dan `TryAddEnumerable`. Spring Boot unggul saat merakit rule engine lewat `Map<String, FeeCalculator>` dan `List<FeeCalculator>`. NestJS unggul lewat `useFactory` yang mendukung `async` di dalam `DynamicModule.forRootAsync`, dengan catatan koneksi lambat di factory dapat menunda boot server.

Ketika Anda perlu menambahkan perilaku lintas lapisan—seperti pencatatan durasi eksekusi, retry, atau circuit breaker—tanpa mengubah class bisnis asli, ketiga framework menyediakan jalur berbeda. Di ASP.NET Core 10, pola Decorator ditulis eksplisit via factory registration (atau helper pihak ketiga berlisensi bebas) yang membungkus implementasi asli sambil tetap mempertahankan lifetime yang sama. Di Spring Boot 4.2, wrapping itu lazim dilakukan otomatis lewat AOP `@Aspect` atau annotation bawaan (`@Cacheable`, `@Retryable`), dengan konsekuensi biaya proxy dan risiko self-invocation yang harus diawasi. Di NestJS 12, interception HTTP diletakkan pada layer `NestInterceptor` atau `Guard`, sementara pembungkusan level service memakai custom provider `useFactory` yang menerima token service asli lewat array `inject` lalu mengembalikan instance wrapper.

Perhatikan juga perilaku error pada `useFactory` asinkron di NestJS dan lambda factory di ASP.NET Core. Jika factory `async` di NestJS melempar rejection sebelum server siap, seluruh proses bootstrap berhenti seketika dengan error yang mudah terlihat di log CI. Namun pada ASP.NET Core, lambda factory yang tidak pernah di-resolve saat startup hanya divalidasi oleh `ValidateOnBuild = true` untuk parameter constructor statis—isi badan lambda tetap dieksekusi pertama kali ketika endpoint terkait dipanggil. Karena itu, membaca dan memvalidasi opsi konfigurasi tetap paling aman lewat `IOptions<T>` dengan `ValidateOnStart()` daripada menaruh parsing mentah di dalam lambda `AddScoped(sp => ...)`.

Pengikatan konfigurasi ke factory ini dibahas lebih lanjut pada [Configuration & environment ASP.NET Core](../../01-aspnet-core/bagian-2-fondasi-framework/19-configuration-dan-environment/README.md), [Spring Boot](../../02-spring-boot/bagian-2-fondasi-framework/19-configuration-dan-environment/README.md), dan [NestJS](../../03-nestjs/bagian-2-fondasi-framework/19-configuration-dan-environment/README.md).

---

## 4. Failure modes, jebakan klasik, dan strategi mitigasi production

Mayoritas insiden DI muncul di runtime saat asumsi lifetime developer bertabrakan dengan eksekusi paralel.

### 4.1 ASP.NET Core 10: Captive dependency dan `Transient` `IDisposable`

**[Captive dependency](../../05-lampiran/glosarium.md#captive-dependency)** terjadi saat service `Singleton` (seperti `BackgroundService` audit stok **PT Jati Rekaan Furnitama**) meng-inject service `Scoped` seperti `AppDbContext`. Karena constructor singleton hanya berjalan sekali, `DbContext` ikut hidup selamanya—memicu memory leak change tracker, data usang, dan crash concurrency lintas thread.

Bahaya kedua: `WebApplication.CreateBuilder` hanya mengaktifkan `ValidateScopes = true` dan `ValidateOnBuild = true` secara default di `Development`. Di `Staging`/`Production`, validasi mati sehingga bug bisa lolos hingga endpoint jarang dipakai tersentuh. Selain itu, me-resolve `Transient` `IDisposable` dari root provider menahannya di memori sampai host mati.

```csharp
// File: src/MiniErp.Api/Program.cs
builder.Host.UseDefaultServiceProvider(options =>
{
    options.ValidateScopes = true;
    options.ValidateOnBuild = true;
});

// BENAR: Inject IServiceScopeFactory pada Singleton, buat scope per eksekusi
public sealed class StockAuditMonitor(IServiceScopeFactory scopeFactory)
{
    public async Task<Guid> RunAuditAsync(CancellationToken ct)
    {
        await using var scope = scopeFactory.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var token = scope.ServiceProvider.GetRequiredService<AuditBatchToken>();
        await db.SaveChangesAsync(ct);
        return token.BatchId;
    }
}
```

### 4.2 Spring Boot 4.2: Self-invocation AOP, prototype captive, dan circular dependency

Method beranotasi `@Transactional`, `@Async`, atau `@Cacheable` dijalankan oleh proxy Spring. Jika method lain di class yang sama memanggil `this.postInternal()`, panggilan **melewati proxy** tanpa warning maupun exception—transaksi jurnal **Bank Kenari** tidak pernah dibuka dan rollback tidak bekerja. Solusinya: pisahkan method ke bean lain atau pakai `TransactionTemplate`.

Jebakan kedua adalah menyuntikkan bean `@Scope("prototype")` langsung ke singleton. Container hanya membuatnya sekali saat singleton diinisialisasi. Gunakan `ObjectProvider<T>` agar setiap `getObject()` memperoleh instance baru. Ketiga, sejak Spring Boot 2.6 hingga **Spring Boot 4.2**, [circular dependency](../../05-lampiran/glosarium.md#circular-dependency) ditolak default (`BeanCurrentlyInCreationException`). Pakai juga `@Configuration(proxyBeanMethods = false)` bila metode `@Bean` tidak saling memanggil langsung agar tidak menciptakan subclass CGLIB sia-sia.

```java
// File: src/main/java/com/example/corebanking/ledger/LedgerPostingService.java
package com.example.corebanking.ledger;

import java.util.UUID;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

@Service
public class LedgerPostingService {
    private final TransactionTemplate transactionTemplate;
    private final ObjectProvider<AuditSessionToken> tokenProvider;

    public LedgerPostingService(
            TransactionTemplate transactionTemplate,
            ObjectProvider<AuditSessionToken> tokenProvider) {
        this.transactionTemplate = transactionTemplate;
        this.tokenProvider = tokenProvider;
    }

    public UUID postDoubleEntryWithGuarantee() {
        return transactionTemplate.execute(status -> {
            AuditSessionToken freshToken = tokenProvider.getObject();
            return freshToken.id();
        });
    }
}
```

### 4.3 NestJS 12: Request-scope bubbling dan `forwardRef`

Menandai satu provider bawah (misalnya `TenantContextService`) dengan `Scope.REQUEST` menyebabkan **scope bubbling**: seluruh rantai service hingga controller booking ikut berubah menjadi request-scoped dan di-instantiate ulang pada setiap HTTP request. Di beban tinggi **AntreRapi**, alokasi ini membebani GC Node.js 26 dan menekan throughput.

Solusi idiomatisnya adalah mempertahankan `Scope.DEFAULT` dan menyimpan konteks per-request di **[`AsyncLocalStorage`](../../05-lampiran/glosarium.md#asynclocalstorage)** (`node:async_hooks`). Untuk [circular dependency](../../05-lampiran/glosarium.md#circular-dependency), [`forwardRef`](../../05-lampiran/glosarium.md#forwardref) hanya tambalan sementara; desain sehat memisahkan state bersama ke provider ketiga atau event asinkron agar graf tetap asiklik.

```typescript
// File: src/tenant/tenant-context.service.ts
import { Injectable } from '@nestjs/common';
import { AsyncLocalStorage } from 'node:async_hooks';

export interface RequestContextStore {
  tenantId: string;
  tenantSlug: string;
  correlationId: string;
}

export const requestContextStorage = new AsyncLocalStorage<RequestContextStore>();

@Injectable() // Tetap Scope.DEFAULT (singleton), nol scope bubbling
export class TenantContextService {
  getRequiredStore(): RequestContextStore {
    const store = requestContextStorage.getStore();
    if (!store) {
      throw new Error('RequestContext belum diinisialisasi oleh middleware');
    }
    return store;
  }

  getTenantId(): string {
    return this.getRequiredStore().tenantId;
  }
}
```

> [!IMPORTANT]
> **Di production:** Aktifkan `ValidateScopes = true` dan `ValidateOnBuild = true` di ASP.NET Core 10 pada CI maupun production; gunakan pemisahan bean atau `TransactionTemplate` di Spring Boot 4.2 agar transaksi tidak terlewati self-invocation; pertahankan `Scope.DEFAULT` dengan `AsyncLocalStorage` dan panggil `app.enableShutdownHooks()` di NestJS 12 agar pool koneksi (`pg`, `ioredis`, `@nats-io/jetstream`) tertutup bersih saat `SIGTERM`.

> [!WARNING]
> **Jebakan:** Memakai anti-pattern **[service locator](../../05-lampiran/glosarium.md#service-locator)** (`IServiceProvider.GetService`, `ApplicationContext.getBean`, `ModuleRef.get`) di dalam service bisnis. Cara ini menyembunyikan dependency dari constructor, membypass validasi startup, memicu error hanya saat branch kode tertentu dieksekusi, dan menyulitkan unit test.

---

## 5. Konteks tenant, observability, dan evolusi ke modular monolith

Saat aplikasi berkembang menuju modular monolith multi-tenant, aturan lifetime bersentuhan langsung dengan isolasi data database, model thread, dan batas domain.

### 5.1 Isolasi tenant dan lifecycle adapter nyata

Pada **AntreRapi (PT Antre Rapi Nusantara)**, test unit boleh memakai adapter `InMemory*`, tetapi jalur produksi mengandalkan adapter nyata: pool `pg`, cache `ioredis`, dan broker `@nats-io/jetstream`. Adapter `InMemory*` tidak memegang socket OS, sedangkan `Pool` PostgreSQL, client Redis, dan koneksi JetStream wajib terdaftar sebagai singleton (`Scope.DEFAULT`) dan di-drain di `OnModuleDestroy`.

Luruskan juga satu fakta operasional: **Cloud SQL Auth Proxy bukan connection pooler**. Proxy itu hanya tunnel terenkripsi dengan IAM authentication ke Cloud SQL. Jumlah koneksi tetap dikendalikan oleh konfigurasi `max` pada `pg.Pool` di aplikasi (plus PgBouncer jika replica horizontal sangat banyak). Untuk isolasi multi-tenant, `tenantId` dibaca dari `AsyncLocalStorage`, lalu setiap transaksi menjalankan `set_config('app.tenant_id', $1, true)` agar konteks tenant tidak bocor ke request berikutnya yang memakai ulang koneksi fisik.

Pada **Bank Kenari (PT Bank Kenari Nusantara)** dengan **Spring Boot 4.2** dan **Java 25**, Virtual Threads mendorong penggunaan **`ScopedValue`** (immutable, terikat leksikal) ketimbang `ThreadLocal` yang rawan bocor di custom executor. Di sisi observability, `spring-boot-starter-opentelemetry` menempelkan tracing dan metrik melalui auto-configuration singleton stateless. Untuk memastikan `traceId`, `spanId`, dan `branchCode` selalu muncul di log terstruktur selama transaksi berjalan, propagasi konteks mengikuti mekanisme native tiap stack: `ILogger.BeginScope(...)` di ASP.NET Core 10, Micrometer Observation Context + MDC bridge di Spring Boot 4.2, dan `AsyncLocalStorage` yang dibaca logger Pino di NestJS 12. Tanpa disiplin ini, correlation ID akan hilang begitu eksekusi berpindah ke background worker atau callback broker pesan.

Pada **PT Jati Rekaan Furnitama** dengan **ASP.NET Core 10**, `ITenantContext` berumur `Scoped`, diisi di awal middleware, lalu dipakai EF Core global query filter untuk memisahkan data induk dan **CV Rotan Rekaan**. Worker `BackgroundService` membuka `CreateAsyncScope()` per item kerja lalu menetapkan konteks tenant scope itu sebelum me-resolve `AppDbContext`.

### 5.2 Kesiapan batas modul menuju modular monolith

Lihat penerapan nyatanya di [Modular monolith ASP.NET Core](../../01-aspnet-core/bagian-4-arsitektur/37-modular-monolith/README.md), [Spring Boot](../../02-spring-boot/bagian-4-arsitektur/37-modular-monolith/README.md), dan [NestJS](../../03-nestjs/bagian-4-arsitektur/37-modular-monolith/README.md):

| Aspek | ASP.NET Core 10 | Spring Boot 4.2 | NestJS 12 |
|---|---|---|---|
| **Isolasi internal modul** | `internal` + project `.csproj` + NetArchTest | Package-private + Spring Modulith / ArchUnit | Bawaan DI via array `exports` di `@Module` |
| **Registrasi modul** | Extension method `AddXxxModule()` | `@ApplicationModule` + auto-scan | `@Module` + `DynamicModule` |
| **Komunikasi bebas siklus** | `Channel<T>` / domain event | `ApplicationEventPublisher` / Modulith | `EventEmitter2` / NATS JetStream |
| **Isolasi data tenant** | Scoped `ITenantContext` + EF query filter | `ScopedValue` + Hibernate filter / RLS | `AsyncLocalStorage` + `FORCE RLS` |

Ketiga capstone menerapkan pola tersebut: [Mini ERP Manufaktur](../../01-aspnet-core/capstone-erp-manufaktur/README.md) memakai extension method dengan `TryAddScoped` dan keyed services; [Mini Core Banking](../../02-spring-boot/capstone-core-banking/README.md) memakai constructor injection `final`, `proxyBeanMethods = false`, dan `TransactionTemplate`; [SaaS Booking Multi-tenant](../../03-nestjs/capstone-saas-booking/README.md) memakai enkapsulasi `@Module`, `Symbol` token, `forRootAsync`, dan `AsyncLocalStorage`.

---

## Latihan analisis

1. **[Dasar] Bandingkan lifetime dan abstraksi waktu di Modul 18:** Telusuri [ASP.NET Core](../../01-aspnet-core/bagian-2-fondasi-framework/18-dependency-injection-dan-ioc/README.md), [Spring Boot](../../02-spring-boot/bagian-2-fondasi-framework/18-dependency-injection-dan-ioc/README.md), dan [NestJS](../../03-nestjs/bagian-2-fondasi-framework/18-dependency-injection-dan-ioc/README.md). Bandingkan satu layanan singleton, scoped/request, transient/prototype, serta penyuntikan waktu (`TimeProvider`, `Clock`, `CLOCK_TOKEN`).
   *Kriteria selesai:* Tersedia tabel berisi nama class/token nyata, lifetime, cara override saat test, dan alasan melarang `DateTime.UtcNow`/`Instant.now()`/`new Date()` langsung di logika bisnis.

2. **[Menengah] Perbaiki captive dependency dan scope bubbling:** Analisis tiga kasus: `BackgroundService` **PT Jati Rekaan Furnitama** menangkap `AppDbContext`; singleton **Bank Kenari** meng-inject `@Scope("prototype")` `AuditSessionToken`; `TenantContextService` **AntreRapi** memakai `Scope.REQUEST`. Tulis perbaikannya dengan `IServiceScopeFactory`, `ObjectProvider<T>`, dan `AsyncLocalStorage`.
   *Kriteria selesai:* Setiap kasus memuat gejala runtime di bawah traffic paralel, akar penyebab di container, dan bukti bahwa perbaikan mencegah kebocoran state atau re-instansiasi subtree controller.

3. **[Menengah] Audit self-invocation AOP proxy:** Pada class `TransferService` **Bank Kenari**, method `initiateBatch()` memanggil `this.postSingleTransfer()` bertanda `@Transactional`. Jelaskan dampak saat baris ketiga gagal, lalu bandingkan ekstraksi bean `LedgerWriter` vs `TransactionTemplate`.
   *Kriteria selesai:* Analisis menjelaskan mengapa proxy terlewati, dampaknya pada konsistensi jurnal double-entry, dan kriteria memilih salah satu solusi.

4. **[Tantangan] Checklist graceful shutdown dan connection pooling:** Bandingkan manajemen adapter `pg`, `ioredis`, dan `@nats-io/jetstream` pada [Capstone SaaS Booking](../../03-nestjs/capstone-saas-booking/README.md) dengan koneksi di [Capstone Mini ERP](../../01-aspnet-core/capstone-erp-manufaktur/README.md) dan [Capstone Mini Core Banking](../../02-spring-boot/capstone-core-banking/README.md).
   *Kriteria selesai:* Checklist memuat urutan hook `SIGTERM` tiap framework (termasuk `app.enableShutdownHooks()` NestJS 12), pembatasan pool `pg` karena Cloud SQL Auth Proxy bukan pooler, dan perbedaan cleanup adapter `InMemory*` vs adapter produksi.

---

## Ringkasan

- **Topologi container menentukan enkapsulasi:** ASP.NET Core 10 flat dengan tipe CLR utuh; Spring Boot 4.2 berbasis proxy AOP CGLIB/JDK; NestJS 12 terenkapsulasi per `@Module()` dengan `Symbol` token.
- **Singleton bersifat per container:** `AddSingleton`, `singleton`, dan `Scope.DEFAULT` wajib stateless terhadap data per-request di thread pool, Virtual Threads Java 25, maupun event loop Node.js 26.
- **Multi-implementasi punya idiom sendiri:** keyed services dan open generics (.NET), `@Primary`/`@Qualifier`/`Map<String, T>` (Spring), serta custom provider dan `forRootAsync` (NestJS).
- **Validasi startup harus aktif di CI dan production:** nyalakan `ValidateScopes` dan `ValidateOnBuild` di ASP.NET Core 10; di Spring Boot 4.2, circular dependency ditolak default dan `proxyBeanMethods = false` memangkas overhead CGLIB.
- **Waspadai tiga jebakan klasik:** captive dependency (`IServiceScopeFactory`), self-invocation AOP dan captive prototype (`TransactionTemplate` / `ObjectProvider<T>`), serta request-scope bubbling (`AsyncLocalStorage` + `Scope.DEFAULT`).
- **Hindari service locator:** jaga seluruh dependency eksplisit di constructor agar validasi startup dan unit test tetap akurat.
- **Uji graceful shutdown secara nyata:** aktifkan `app.enableShutdownHooks()` di NestJS 12, `server.shutdown=graceful` di Spring Boot 4.2, dan `StopAsync`/`IAsyncDisposable` di ASP.NET Core 10 untuk menutup pool `pg`, `ioredis`, dan `@nats-io/jetstream`.

---

## Referensi resmi

- [Microsoft Learn — Dependency injection in ASP.NET Core](https://learn.microsoft.com/aspnet/core/fundamentals/dependency-injection)
- [Microsoft Learn — .NET Dependency injection guidelines](https://learn.microsoft.com/dotnet/core/extensions/dependency-injection-guidelines)
- [Microsoft Learn — Use scoped services within a BackgroundService](https://learn.microsoft.com/dotnet/core/extensions/scoped-service)
- [Spring Framework Reference — The IoC Container, Scopes, and Lifecycle](https://docs.spring.io/spring-framework/reference/core/beans.html)
- [Spring Framework Reference — AOP Proxying Mechanisms](https://docs.spring.io/spring-framework/reference/core/aop/proxying.html)
- [Spring Boot Reference — Auto-configuration & Conditions](https://docs.spring.io/spring-boot/reference/features/developing-auto-configuration.html)
- [Oracle JDK 25 Documentation — `ScopedValue` API](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/ScopedValue.html)
- [NestJS Documentation — Custom providers](https://docs.nestjs.com/fundamentals/custom-providers)
- [NestJS Documentation — Injection scopes](https://docs.nestjs.com/fundamentals/injection-scopes)
- [NestJS Documentation — Lifecycle events & `enableShutdownHooks()`](https://docs.nestjs.com/fundamentals/lifecycle-events)
- [Node.js Documentation — Asynchronous context tracking (`AsyncLocalStorage`)](https://nodejs.org/api/async_context.html)
- [Prisma Documentation — Transactions](https://www.prisma.io/docs/orm/prisma-client/queries/transactions)

---

← [P02 · Rosetta Stone: satu konsep, tiga implementasi](../P02-rosetta-stone/README.md) · [Perbandingan](../README.md) · [Silabus](../../SILABUS.md) · [P04 · Request pipeline: middleware, filter, interceptor, guard](../P04-request-pipeline/README.md) →
