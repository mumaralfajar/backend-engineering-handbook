# P06 · Model concurrency: async/await vs virtual threads vs event loop

> **Bagian:** 04 · Perbandingan · **Level:** Lanjut · **Estimasi:** ±3 jam · **Prasyarat:** Minimal menyelesaikan Bagian II di minimal dua track.

Menangani ribuan koneksi I/O bersamaan—database, Redis, HTTP downstream, dan message broker—tanpa kehabisan RAM atau CPU adalah syarat mutlak backend modern. Ketiga ekosistem di repositori ini memecahkannya dengan arsitektur runtime yang berbeda: state machine `async`/`await`, Virtual Threads, dan single-threaded event loop.

Modul ini membandingkan mekanisme, trade-off, mode kegagalan, dan disiplin production pada baseline repositori: **ASP.NET Core 10 (C# 14, .NET 10)** untuk **PT Jati Rekaan Furnitama** (`MiniErp.*`), **Spring Boot 4.2 (Java 25)** untuk **Bank Kenari (PT Bank Kenari Nusantara)** (`com.example.corebanking.*`), dan **NestJS 12 (TypeScript 7, Node.js 26)** untuk **AntreRapi (PT Antre Rapi Nusantara)** (`saas-booking`).

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Membedakan eksekusi non-blocking pada state machine `async`/`await` .NET 10, unmount/remount Virtual Threads Java 25, dan antrean microtask/macrotask event loop Node.js 26.
2. Menganalisis dampak beban CPU-bound, blocking call, dan alokasi memori per tugas terhadap throughput serta latensi p99 di ketiga runtime.
3. Menerapkan pembatalan request kooperatif, batas waktu SLA komposit, dan fan-out paralel terukur dengan `CancellationToken`, `StructuredTaskScope`/timeout `CompletableFuture`, dan `AbortSignal`.
4. Merancang propagasi konteks, sinkronisasi state yang thread-safe, dan [backpressure](../../05-lampiran/glosarium.md#backpressure) ke downstream tanpa kebocoran memori atau overload database.
5. Mendiagnosis failure mode concurrency khas tiap stack memakai alat diagnostik bawaan (`dotnet-counters`, `jcmd`/JFR, event loop lag profiling).

---

## 1. Filosofi tiga arsitektur concurrency modern

Model klasik *one-OS-thread-per-request* cepat mentok. Setiap thread OS memesan stack sekitar 1 MB dan menuntut context-switch kernel. Saat 2.000 request **AntreRapi** atau **Bank Kenari** menunggu I/O jaringan selama 150 ms, hampir seluruh thread tersebut hanya menganggur.

Ketiga runtime modern menghindari pemborosan ini, tetapi berbeda pada cara menyimpan konteks eksekusi yang sedang dijeda:

1. **ASP.NET Core 10 (C# 14, .NET 10) — State machine `async`/`await` + Managed `ThreadPool`:**
   Compiler Roslyn mengubah method `async` menjadi state machine (`IAsyncStateMachine`). Saat `await` menemui I/O yang belum selesai (Kestrel, `Npgsql`, `SqlClient`, `HttpClient`), thread OS langsung dikembalikan ke [thread pool](../../05-lampiran/glosarium.md#thread-pool) untuk melayani request **PT Jati Rekaan Furnitama** lainnya. Begitu OS memberi sinyal selesai (IOCP di Windows / `epoll` di Linux), continuation dijadwalkan ulang ke `ThreadPool`—atau langsung berlanjut di thread yang sama bila operasi selesai sinkron. Trade-off utamanya adalah *function coloring*: sifat `async` menular dari controller hingga repository. ASP.NET Core juga tidak memasang `SynchronizationContext` per-request sehingga continuation bebas berjalan di worker thread mana pun.

2. **Spring Boot 4.2 (Java 25) — Virtual Threads (Project Loom):**
   Dengan `spring.threads.virtual.enabled=true`, setiap HTTP request mendapat satu [virtual thread](../../05-lampiran/glosarium.md#virtual-threads) ringan yang dijadwalkan JVM di atas sedikit *carrier thread* OS. Tim **Bank Kenari** tetap menulis kode imperatif biasa (`jdbcClient.sql(...)`, `restClient.get()`) tanpa `async`/`await`. Saat blocking I/O terjadi, JVM meng-unmount virtual thread ke heap dan membebaskan carrier thread; ketika I/O siap, virtual thread di-remount dan stack trace tetap utuh. Pada Java 24 dan **Java 25 (JEP 491)**, blok `synchronized` tidak lagi mem-pin carrier thread saat blocking I/O, membuat library JDBC lawas lebih kompatibel. Untuk streaming reaktif dengan backpressure protokol eksplisit, Spring tetap punya WebFlux/Reactor, tetapi bagi CRUD dan core banking, Spring MVC + Virtual Threads jauh lebih sederhana di-debug.

3. **NestJS 12 (TypeScript 7, Node.js 26) — Single-threaded Event Loop + libuv:**
   Seluruh kode bisnis **AntreRapi** berjalan di **satu thread utama** V8 yang digerakkan [event loop](../../05-lampiran/glosarium.md#event-loop) dan [libuv](../../05-lampiran/glosarium.md#libuv). I/O jaringan (`fetch`, PostgreSQL via `@prisma/adapter-pg` dan `pg.Pool`, Redis via `ioredis`, NATS JetStream via `@nats-io/jetstream`) didelegasikan langsung ke OS secara non-blocking. Sementara itu, I/O file (`fs/promises`), DNS klasik, kompresi `zlib`, dan sebagian `crypto` memakai thread pool internal libuv (default 4 thread via `UV_THREADPOOL_SIZE`). Overhead context-switch hampir nol, tetapi **satu pekerjaan CPU-bound sinkron di thread utama langsung membekukan seluruh server bagi semua tenant**.

```mermaid
flowchart TB
    subgraph NET["ASP.NET Core 10: State Machine di ThreadPool"]
        A1["HTTP Request masuk ke Kestrel"] --> A2["await I/O: simpan state, lepas Thread OS"]
        A2 --> A3["OS IOCP atau epoll selesai"]
        A3 --> A4["Continuation dijadwalkan di ThreadPool"]
    end

    subgraph SB["Spring Boot 4.2 + Java 25: Virtual Threads"]
        B1["HTTP Request dapat 1 Virtual Thread"] --> B2["Blocking I/O: JVM unmount ke heap"]
        B2 --> B3["I/O selesai dan siap dilanjutkan"]
        B3 --> B4["Mount ulang ke Carrier Thread tersedia"]
    end

    subgraph NJ["NestJS 12 + Node.js 26: Event Loop"]
        C1["HTTP Request di 1 Main Thread V8"] --> C2["Async I/O ke OS atau pool libuv"]
        C2 --> C3["Promise selesai ke antrean Microtask"]
        C3 --> C4["Event Loop kuras Microtask sebelum Timer"]
    end
```

### Detail penjadwalan internal

Tiga mekanisme penjadwalan berikut sering menjelaskan anomali performa saat beban naik:

- **Node.js 26:** Setiap selesai call stack sinkron, V8 menguras seluruh antrean [microtask](../../05-lampiran/glosarium.md#microtask) (`Promise.then`, `queueMicrotask`) sebelum pindah ke fase timer atau I/O. Rekursi microtask tanpa henti memicu *microtask starvation* sehingga request baru tidak pernah dilayani.
- **.NET 10:** `ThreadPool` memakai algoritma *hill-climbing*. Bila terjadi *starvation* akibat pemblokiran sinkron (`.Result`), penambahan thread baru sengaja dibatasi (~1–2 thread/detik setelah `minWorkerThreads`), membuat latensi naik bertahap seperti tangga.
- **Java 25:** Carrier thread berjalan di `ForkJoinPool` internal sesuai jumlah core CPU. Selama unmount bekerja normal, puluhan ribu request dapat menunggu ringan; risiko justru bergeser ke membanjirnya database atau API downstream bila tidak ada pembatas eksplisit.

Rincian dasar tiap bahasa tersedia di [M13 ASP.NET Core](../../01-aspnet-core/bagian-1-bahasa-csharp/13-asynchronous-dan-concurrency/README.md), [M13 Spring Boot](../../02-spring-boot/bagian-1-bahasa-java/13-asynchronous-dan-concurrency/README.md), dan [M13 NestJS](../../03-nestjs/bagian-1-bahasa-typescript/13-asynchronous-dan-concurrency/README.md).

### Salah kaprah concurrency vs parallelism

Banyak tim mencampur dua konsep berbeda: [concurrency](../../05-lampiran/glosarium.md#concurrency) adalah kemampuan menangani banyak pekerjaan secara bergantian atau tumpang tindih pada rentang waktu yang sama, sedangkan parallelism adalah mengeksekusi beberapa komputasi benar-benar serentak di beberapa core CPU. Event loop Node.js 26 bersifat sangat konkuren untuk I/O, tetapi **tidak paralel** untuk kode JavaScript bisnis dalam satu proses. Sebaliknya, `.NET ThreadPool` dan carrier thread JVM menggabungkan konkurensi I/O dengan paralelisme multi-core sekaligus.

Implikasi arsitekturnya langsung terasa saat merancang ukuran pod. Menambah jumlah pod NestJS meningkatkan kapasitas paralelisme CPU secara linear, sementara satu pod ASP.NET Core atau Spring Boot berukuran 4 vCPU dapat langsung memproses empat komputasi CPU berat secara serentak tanpa orkestrasi `cluster` manual.

---

## 2. Matriks operasional, batas CPU-bound, dan memori

| Dimensi Teknis | ASP.NET Core 10 (`async`/`await`) | Spring Boot 4.2 (Virtual Threads) | NestJS 12 (Event Loop Node.js 26) |
|---|---|---|---|
| **Gaya kode** | Eksplisit `async Task<T>` / `ValueTask<T>` | Imperatif sinkron biasa | Eksplisit `async Promise<T>` |
| **Function coloring** | Tinggi (menular sampai data layer) | Rendah | Tinggi (berbasis `Promise`) |
| **Memori per concurrency** | Sangat kecil (state machine di heap) | Kecil (~ratusan byte–beberapa KB) | Kecil (closure/`Promise` di V8 heap) |
| **Dampak CPU-bound** | 1 worker thread terpakai; sisanya jalan | 1 carrier thread terpakai sementara | **Memblokir 100% seluruh proses pod** |
| **Jalur CPU-bound berat** | `Task.Run` / `Parallel.ForEachAsync` / `Channel<T>` | Platform `ExecutorService` / batch | `node:worker_threads` / BullMQ |
| **Pembatalan request** | `CancellationToken` (`RequestAborted`) | `Thread.interrupt()` / `StructuredTaskScope` | `AbortController` dan `AbortSignal` |
| **Propagasi konteks** | `AsyncLocal<T>` | `ScopedValue` (JEP 506 final) | `AsyncLocalStorage` |
| **Pembatas downstream** | `SemaphoreSlim` / bounded `Channel<T>` | `Semaphore` / HikariCP / Bulkhead | `p-limit` / chunking / BullMQ |
| **Streaming backpressure** | `IAsyncEnumerable<T>` + `Channel<T>` | `InputStream` / WebFlux `Flux<T>` | Node.js Streams (`highWaterMark`) |

### I/O-bound vs CPU-bound di tiga ekosistem

Kesalahan paling umum adalah mencampur alat I/O-bound dan CPU-bound:

- **ASP.NET Core 10 (PT Jati Rekaan Furnitama):** Jangan membungkus panggilan I/O async di dalam `Task.Run(...)` pada endpoint HTTP. Handler sudah berjalan di `ThreadPool`, jadi `Task.Run` hanya menambah overhead penjadwalan. Pakai `Task.Run` hanya untuk komputasi CPU murni (seperti optimasi pemotongan kayu atau PDF faktur pajak besar), dan gunakan [`ValueTask<T>`](../../05-lampiran/glosarium.md#valuetask) dibanding [`Task`](../../05-lampiran/glosarium.md#task) hanya pada jalur panas yang sering selesai sinkron dari cache (wajib di-`await` tepat satu kali).
- **Spring Boot 4.2 (Bank Kenari):** Virtual threads unggul untuk tugas yang banyak **menunggu**. Untuk CPU-bound berat (enkripsi laporan kliring bulk, verifikasi tanda tangan massal), gunakan `ExecutorService` platform thread seukuran core CPU agar tidak membebani carrier pool.
- **NestJS 12 (AntreRapi):** Menaikkan `UV_THREADPOOL_SIZE` hanya membantu beban pool libuv (`fs/promises`, DNS, `crypto.scrypt`), **bukan** loop JavaScript murni seperti parsing JSON 50 MB atau kalkulasi ribuan slot booking. Pindahkan CPU-bound ke [`node:worker_threads`](../../05-lampiran/glosarium.md#worker-threads), gunakan `transferList` (`postMessage(payload, [buffer])`) untuk transfer `ArrayBuffer` zero-copy, atau delegasikan ke worker BullMQ persisten (lihat [Modul 31 NestJS](../../03-nestjs/bagian-3-production-ready/31-background-jobs-dan-scheduling/README.md)).

### Memori dan penskalaan container

Pada 5.000 koneksi HTTP idle/menunggu I/O, model thread OS klasik menyita ~5 GB hanya untuk stack. Ketiga runtime modern menyimpan konteks tunggu di heap sehingga jauh lebih hemat.

Namun, pemanfaatan core CPU berbeda. Satu proses ASP.NET Core 10 atau Spring Boot 4.2 otomatis memakai seluruh vCPU container. NestJS 12 hanya memakai satu core untuk JavaScript bisnis; di Kubernetes 4 vCPU, jalankan 4 pod kecil berukuran 1 vCPU agar isolasi crash dan autoscaling lebih sehat daripada `cluster` manual dalam satu container.

---

## 3. Orkestrasi paralel, pembatalan request, dan structured concurrency

Saat layanan memanggil beberapa dependency paralel—cek stok cabang Semarang dan Jepara (**PT Jati Rekaan Furnitama**), cek saldo dan skor risiko (**Bank Kenari**), atau cek harga dan jadwal staf (**AntreRapi**)—handler harus menggabungkan sinyal putus client dengan batas SLA internal serta segera membatalkan pekerjaan sisa ketika satu tugas gagal fatal.

### ASP.NET Core 10 (`CancellationToken` dan `CreateLinkedTokenSource`)

Di .NET, [`CancellationToken`](../../05-lampiran/glosarium.md#cancellationtoken) otomatis terhubung ke `HttpContext.RequestAborted`.

```csharp
// File: src/MiniErp.Inventory/Api/StockComparisonEndpoints.cs
// Contoh perbandingan — ASP.NET Core 10 (C# 14, .NET 10)
using Microsoft.EntityFrameworkCore;

namespace MiniErp.Inventory.Api;

public static class StockComparisonEndpoints
{
    public static void MapStockComparison(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/v1/warehouses/availability/{sku}", async (
            string sku,
            IWarehouseClient warehouseClient,
            AppDbContext db,
            CancellationToken requestCt) =>
        {
            using var slaCts = new CancellationTokenSource(TimeSpan.FromMilliseconds(800));
            using var linkedCts = CancellationTokenSource.CreateLinkedTokenSource(requestCt, slaCts.Token);
            var ct = linkedCts.Token;

            // EF Core DbContext tidak thread-safe: jangan jalankan 2 query paralel di instance sama
            var localTask = db.StockItems
                .AsNoTracking()
                .Where(x => x.Sku == sku)
                .Select(x => x.AvailableQty)
                .SumAsync(ct);

            var branchTask = warehouseClient.GetRemoteQtyAsync("JEPARA", sku, ct);
            await Task.WhenAll(localTask, branchTask);

            return Results.Ok(new { Sku = sku, LocalQty = await localTask, BranchQty = await branchTask });
        });
    }
}
```

Ingat: `DbContext` **tidak thread-safe**. Bila Anda butuh dua query database paralel, buat instance lewat `IDbContextFactory<AppDbContext>`. Untuk membatalkan tugas saudara saat satu tugas gagal lebih cepat dari 800 ms, panggil `linkedCts.Cancel()` pada wrapper gagalnya.

### Spring Boot 4.2 (Java 25: `StructuredTaskScope` vs `CompletableFuture`)

Java membatalkan tugas melalui `Thread.interrupt()` dan `InterruptedException`. Pada JDK 25, [`StructuredTaskScope.open()`](../../05-lampiran/glosarium.md#structured-concurrency) (JEP 505, **preview ke-5**, butuh `--enable-preview`) mengikat masa hidup sub-tugas ke blok `try`.

```java
// File: src/main/java/com/example/corebanking/credit/EligibilityService.java
// Contoh perbandingan — Spring Boot 4.2 (Java 25, JEP 505 membutuhkan --enable-preview)
package com.example.corebanking.credit;

import java.math.BigDecimal;
import java.time.Duration;
import java.util.concurrent.StructuredTaskScope;

public class EligibilityService {
    private final LedgerClient ledgerClient;
    private final RiskGatewayClient riskClient;

    public EligibilityService(LedgerClient ledgerClient, RiskGatewayClient riskClient) {
        this.ledgerClient = ledgerClient;
        this.riskClient = riskClient;
    }

    public EligibilityResult check(String accountNo, BigDecimal requestedAmount)
            throws InterruptedException {
        try (var scope = StructuredTaskScope.open(
                StructuredTaskScope.Joiner.awaitAllSuccessfulOrThrow(),
                config -> config.withTimeout(Duration.ofMillis(800)))) {
            var balanceTask = scope.fork(() -> ledgerClient.getAvailableBalance(accountNo));
            var scoreTask = scope.fork(() -> riskClient.fetchCreditScore(accountNo, requestedAmount));
            scope.join();
            return new EligibilityResult(balanceTask.get(), scoreTask.get());
        }
    }

    public record EligibilityResult(BigDecimal availableBalance, int creditScore) {}
}
```

Tanpa `--enable-preview`, padanan stabilnya di **Bank Kenari** adalah [`CompletableFuture`](../../05-lampiran/glosarium.md#completablefuture) di atas virtual thread executor dengan `.orTimeout(800, TimeUnit.MILLISECONDS)`, timeout JDBC/HTTP ketat, serta `future.cancel(true)` saat catch. Bila menangkap `InterruptedException`, selalu pulihkan status lewat `Thread.currentThread().interrupt()`.

### NestJS 12 (Node.js 26: `AbortController` dan `AbortSignal.any`)

Node.js 26 mendukung [`AbortController`](../../05-lampiran/glosarium.md#abortcontroller), `AbortSignal.timeout(ms)`, dan `AbortSignal.any([...])` tanpa timer manual.

```typescript
// File: src/modules/booking/availability.service.ts
// Contoh perbandingan — NestJS 12 (TypeScript 7, Node.js 26)
import { Injectable } from '@nestjs/common';

export interface AvailabilityResult {
  readonly tenantId: string;
  readonly priceRupiah: bigint;
  readonly slotOpen: boolean;
}

@Injectable()
export class AvailabilityService {
  async checkSlot(
    tenantId: string,
    slotId: string,
    requestSignal: AbortSignal,
  ): Promise<AvailabilityResult> {
    const controller = new AbortController();
    const signal = AbortSignal.any([
      requestSignal,
      AbortSignal.timeout(800),
      controller.signal,
    ]);

    try {
      const [priceRupiah, slotOpen] = await Promise.all([
        this.fetchPricing(tenantId, slotId, signal),
        this.fetchStaffCalendar(tenantId, slotId, signal),
      ]);
      return { tenantId, priceRupiah, slotOpen };
    } catch (error) {
      // Hentikan Promise saudara yang masih berjalan di jaringan
      controller.abort(error);
      throw error;
    }
  }

  private async fetchPricing(tenantId: string, slotId: string, signal: AbortSignal): Promise<bigint> {
    const res = await fetch(`https://pricing.internal.test/v1/tenants/${tenantId}/slots/${slotId}`, { signal });
    if (!res.ok) throw new Error(`Pricing gagal: ${res.status}`);
    const body = (await res.json()) as { amountRupiah: string };
    return BigInt(body.amountRupiah);
  }

  private async fetchStaffCalendar(tenantId: string, slotId: string, signal: AbortSignal): Promise<boolean> {
    const res = await fetch(`https://calendar.internal.test/v1/tenants/${tenantId}/slots/${slotId}`, { signal });
    if (!res.ok) throw new Error(`Calendar gagal: ${res.status}`);
    const body = (await res.json()) as { open: boolean };
    return body.open;
  }
}
```

Poin kritis: **`Promise.all` bersifat fail-fast untuk hasil, bukan untuk pembatalan fisik.** Tanpa `controller.abort(error)` di blok `catch`, socket panggilan saudara tetap terbuka sampai selesai.

```mermaid
flowchart LR
    REQ["Request Client + SLA 800 ms"] --> SIG["Sinyal Batal Gabungan"]
    SIG --> T1["Tugas A: Database atau Ledger"]
    SIG --> T2["Tugas B: HTTP Downstream"]
    T1 --> FAIL["Tugas A gagal pada ms ke-20"]
    FAIL --> ABORT["Picu pembatalan saudara"]
    ABORT --> T2
    T2 --> CLEAN["Socket ditutup dan resource dilepas"]
```

### Bounded fan-out

Untuk daftar item dinamis, batasi paralelisme: pakai `Parallel.ForEachAsync` (`MaxDegreeOfParallelism`) di .NET 10, `Semaphore` atau Resilience4j Bulkhead di Spring Boot 4.2 (lihat [Modul 33 Spring Boot](../../02-spring-boot/bagian-3-production-ready/33-http-client-integrasi-pihak-ketiga-dan-resilience/README.md)), dan chunk 10–20 item atau `p-limit` di NestJS 12 agar tidak memicu `429 Too Many Requests`.

Saat membedakan sumber pembatalan di metrik dan log, periksa alasan pembatalan secara eksplisit. Di ASP.NET Core, tangkap `OperationCanceledException` lalu cek apakah `requestCt.IsCancellationRequested` (client menutup koneksi—biasanya tidak perlu di-alert sebagai error 5xx) atau `slaCts.IsCancellationRequested` (timeout internal—harus dicatat sebagai pelanggaran SLA). Di NestJS 12, `signal.reason` otomatis membedakan `DOMException` bernama `'TimeoutError'` dari `AbortSignal.timeout(ms)` dibanding error abort manual dari request client. Di Spring Boot, `StructuredTaskScope.TimeoutException` atau timeout pada klien HTTP/JDBC memberi sinyal jelas untuk memisahkan kegagalan latency mitra dari pembatalan pengguna.

> [!IMPORTANT]
> **Di production:** Teruskan sinyal pembatalan sampai ke driver database dan HTTP client. Khusus mutasi keuangan atau booking, bedakan operasi baca (aman dibatalkan) dari operasi tulis (wajib [idempotent](../../05-lampiran/glosarium.md#idempotency) dan diverifikasi via reconciliation atau [outbox pattern](../../05-lampiran/glosarium.md#outbox-pattern)).

---

## 4. Propagasi konteks, sinkronisasi state, dan perlindungan downstream

### Propagasi konteks: `AsyncLocal<T>` vs `ScopedValue` vs `AsyncLocalStorage`

Variabel global/statis tidak aman menyimpan `tenantId` atau `correlationId` karena request yang sedang menunggu I/O akan tertimpa request lain:

- **ASP.NET Core 10 (`AsyncLocal<T>`):** Mengikuti `ExecutionContext` lintas `await` dan `Task` anak. Hindari `ExecutionContext.SuppressFlow()` bila masih butuh trace [OpenTelemetry](../../05-lampiran/glosarium.md#opentelemetry).
- **Spring Boot 4.2 (`ScopedValue`, JEP 506 final di Java 25):** Dibanding `ThreadLocal`, [`ScopedValue`](../../05-lampiran/glosarium.md#scopedvalue) bersifat *immutable*, otomatis terhapus saat keluar dari lambda, dan hemat saat diwariskan ke sub-tugas. Di Spring Boot 4.2, `spring-boot-starter-opentelemetry` bersama Micrometer Context Propagation dan [`TaskDecorator`](../../05-lampiran/glosarium.md#task-decorator) meneruskan trace context lintas executor (lihat [Modul 44 Spring Boot](../../02-spring-boot/bagian-5-devops/44-observability/README.md)).
- **NestJS 12 (`AsyncLocalStorage`):** Dari `node:async_hooks`, menjaga store per-request sepanjang rantai `Promise`. Jalankan `als.run(...)` di middleware terluar dan waspadai callback pool lawas yang perlu dibungkus `AsyncResource`.

### Sinkronisasi state dan batas single-thread

Satu thread di Node.js **bukan** berarti bebas [race condition](../../05-lampiran/glosarium.md#race-condition). Di antara dua `await` (`const q = await read()` lalu `await write(q - 1)`), request lain bebas menyelip dan memicu *lost update*. Integritas lintas request tetap wajib dijaga di database lewat [optimistic locking](../../05-lampiran/glosarium.md#optimistic-locking), [pessimistic locking](../../05-lampiran/glosarium.md#pessimistic-locking), atau atomic update (lihat [P05 Data Access & ORM](../P05-data-access-dan-orm/README.md) dan Modul 25 ketiga track).

Untuk state in-memory dalam satu proses:
- **C# (.NET 10):** `Interlocked` untuk counter, `ConcurrentDictionary`, dan `System.Threading.Lock` untuk bagian kritis sinkron. Jangan menaruh `await` di dalam `lock (...)`; pakai `SemaphoreSlim(1, 1)` untuk penguncian lintas `await`.
- **Java (Java 25):** `AtomicLong` dan [`ConcurrentHashMap`](../../05-lampiran/glosarium.md#concurrenthashmap) (`.merge`/`.compute`). `synchronized` kini bebas pinning I/O (JEP 491), tetapi `ReentrantLock` tetap dipilih bila butuh `tryLock(timeout)` atau `Condition`.
- **TypeScript (Node.js 26):** Untuk single-flight cache refresh (100 request bersamaan = 1 query DB), simpan *in-flight promise* di `Map` lalu hapus pada blok `finally`.

### Backpressure, connection pool, dan ilusi proxy

| Lapisan Perlindungan | ASP.NET Core 10 | Spring Boot 4.2 | NestJS 12 |
|---|---|---|---|
| **Pool koneksi DB** | ADO.NET (`Max Pool Size`) | [HikariCP](../../05-lampiran/glosarium.md#hikaricp) (default 10) | `pg.Pool` via `@prisma/adapter-pg` |
| **Bulkhead aplikasi** | `SemaphoreSlim` / `RateLimiter` | `Semaphore` / Resilience4j | `p-limit` / BullMQ concurrency |
| **Antrean in-memory** | Bounded `Channel<T>` | `BlockingQueue` terbatas | Node.js Streams (`highWaterMark`) |
| **Test vs production** | Testcontainers | Testcontainers | Pisah `InMemory*` vs `pg`, `ioredis`, `@nats-io/jetstream` |

Perlu ditegaskan: **Cloud SQL Auth Proxy bukan connection pooler.** Ia hanya terowongan TLS/IAM. Jika 20 pod membuka koneksi tak terbatas atau masing-masing `pg.Pool` 50 koneksi lewat proxy, PostgreSQL tetap menerima 1.000 koneksi nyata. Bila butuh multiplexing lintas pod, gunakan PgBouncer. Di NestJS, pisahkan pula adapter `InMemory*` (hanya untuk unit test cepat) dari `pg`, `ioredis`, dan `@nats-io/jetstream` karena hanya adapter nyata yang memperlihatkan latensi socket, batas pool, dan backpressure.

Berikut perbandingan sejajar pola bulkhead gateway pembayaran di ketiga stack:

```java
// File: src/main/java/com/example/corebanking/payment/PaymentGatewayBulkhead.java
// Contoh perbandingan — Spring Boot 4.2 (Java 25, Virtual Threads)
package com.example.corebanking.payment;

import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;

public class PaymentGatewayBulkhead {
    private final Semaphore permits = new Semaphore(32, true);
    private final PaymentRestClient client;

    public PaymentGatewayBulkhead(PaymentRestClient client) {
        this.client = client;
    }

    public PaymentResult send(PaymentRequest req) throws InterruptedException {
        if (!permits.tryAcquire(500, TimeUnit.MILLISECONDS)) {
            throw new GatewayBusyException("Gateway sedang sibuk");
        }
        try {
            return client.charge(req);
        } finally {
            permits.release();
        }
    }
}
```

```csharp
// File: src/MiniErp.Finance/Integrations/PaymentGatewayBulkhead.cs
// Contoh perbandingan — ASP.NET Core 10 (C# 14, .NET 10)
namespace MiniErp.Finance.Integrations;

public sealed class PaymentGatewayBulkhead(HttpClient httpClient)
{
    private readonly SemaphoreSlim _permits = new(initialCount: 32, maxCount: 32);

    public async Task<PaymentResult> SendAsync(PaymentRequest req, CancellationToken ct)
    {
        if (!await _permits.WaitAsync(TimeSpan.FromMilliseconds(500), ct))
        {
            throw new GatewayBusyException("Gateway sedang sibuk");
        }

        try
        {
            using var res = await httpClient.PostAsJsonAsync("/charge", req, ct);
            res.EnsureSuccessStatusCode();
            return (await res.Content.ReadFromJsonAsync<PaymentResult>(ct))!;
        }
        finally
        {
            _permits.Release();
        }
    }
}
```

```typescript
// File: src/modules/payment/payment-gateway-bulkhead.service.ts
// Contoh perbandingan — NestJS 12 (TypeScript 7, Node.js 26)
import { Injectable, ServiceUnavailableException } from '@nestjs/common';

@Injectable()
export class PaymentGatewayBulkhead {
  private active = 0;
  private readonly maxConcurrent = 32;

  async send<T>(fn: (signal: AbortSignal) => Promise<T>, signal: AbortSignal): Promise<T> {
    if (this.active >= this.maxConcurrent) {
      throw new ServiceUnavailableException('Gateway sedang sibuk');
    }
    this.active += 1;
    try {
      return await fn(signal);
    } finally {
      this.active -= 1;
    }
  }
}
```

Versi Java dan C# menunggu hingga 500 ms sebelum menolak, sedangkan versi NestJS fail-fast agar antrean promise tidak membengkak di memori. Pendekatan *bounded wait* cocok ketika lonjakan trafik bersifat singkat (beberapa ratus milidetik), sedangkan *fail-fast* melindungi latensi ekor (tail latency) saat gateway eksternal memang sedang mengalami gangguan berkepanjangan—dipadukan dengan [circuit breaker](../../05-lampiran/glosarium.md#circuit-breaker) dan retry ber-jitter agar tidak memicu *retry storm*.

### Studi kasus backpressure di tiga capstone

- **PT Jati Rekaan Furnitama (ASP.NET Core 10):** Saat ratusan admin gudang mengimpor data stok opname bersamaan, alih-alih menulis seluruh baris langsung ke SQL Server di thread HTTP, handler menaruh event ke bounded `Channel<StockImportJob>` berkapasitas tetap dengan `BoundedChannelFullMode.Wait` lalu memprosesnya melalui `BackgroundService` terbatas. Jika antrean penuh melewati batas SLA, API segera mengembalikan `429 Too Many Requests` atau `503 Service Unavailable`.
- **Bank Kenari (Spring Boot 4.2):** Saat menerima lonjakan instruksi transfer antar-bank pada tanggal gajian, virtual thread menjaga HTTP server tetap responsif, tetapi HikariCP tetap dibatasi sesuai kapasitas PostgreSQL (misalnya 20–40 koneksi per pod, bukan 500). Permintaan kliring eksternal dilewatkan ke `Semaphore` dan antrean pesan sehingga tidak ada gelombang virtual thread yang menabrak database secara serentak.
- **AntreRapi (NestJS 12):** Pengiriman reminder WhatsApp massal bagi ribuan jadwal salon dan studio tidak boleh dijalankan lewat `Promise.all` di dalam request HTTP tenant. Event booking disimpan di database bersama pola outbox, diterbitkan ke NATS JetStream (`@nats-io/jetstream`) atau antrean BullMQ berbasis `ioredis`, lalu diambil oleh worker terpisah dengan concurrency terukur.

Pada [graceful shutdown](../../05-lampiran/glosarium.md#graceful-shutdown) (`SIGTERM`), ASP.NET Core memakai `HostOptions.ShutdownTimeout` plus `Channel.Writer.Complete()`, Spring Boot memakai `server.shutdown=graceful`, dan NestJS wajib memanggil `app.enableShutdownHooks()` agar `pg.Pool`, `ioredis`, consumer `@nats-io/jetstream`, dan `Worker` ditutup bersih.

---

## 5. Failure modes nyata, observabilitas, dan panduan memilih

Bug concurrency jarang terlihat di laptop. Ia meledak saat tutup buku **PT Jati Rekaan Furnitama**, gajian di **Bank Kenari**, atau promo booking **AntreRapi**.

| Gejala di Production | Akar Masalah Khas | Alat Diagnosa Utama |
|---|---|---|
| **Latensi naik bertangga lalu 503** | **ASP.NET Core:** Sync-over-async (`.Result`/`.Wait()`) memicu starvation | `dotnet-counters`, `dotnet-dump` (`clrstack`) |
| **Crash proses tanpa log middleware** | **ASP.NET Core:** `async void` melempar exception liar | Analyzer `VSTHRD100`, crash dump |
| **Throughput macet walau CPU rendah** | **Spring Boot:** JNI pinning atau HikariCP habis tanpa `Semaphore` | `jcmd Thread.dump_to_file -format=json`, JFR (`jdk.VirtualThreadPinned`) |
| **Heap JVM membengkak hingga OOM** | **Spring Boot:** Buffer besar di `ThreadLocal` atau queue unbounded | JFR allocation, heap dump; migrasi ke `ScopedValue` |
| **Semua endpoint termasuk `/health` timeout** | **NestJS:** `*Sync`, regex [ReDoS](../../05-lampiran/glosarium.md#redos), loop berat, microtask starvation | `perf_hooks.monitorEventLoopDelay`, CPU flame graph |
| **Pod restart saat traffic puncak** | **NestJS:** Unhandled rejection atau `Promise.all` tak terbatas | Audit global handler, pantau heap & active handles |

> [!WARNING]
> **Jebakan:**
> - **ASP.NET Core 10:** Sync-over-async (`.Result`, `.Wait()`, `.GetAwaiter().GetResult()`), `async void`, atau memanggil `Task.WhenAll` langsung atas `ValueTask<T>` tanpa `.AsTask()`.
> - **Spring Boot 4.2:** Melakukan pooling pada virtual thread, menyimpan buffer besar di `ThreadLocal` alih-alih `ScopedValue`, atau mengira JEP 491 menghapus pinning panggilan native JNI.
> - **NestJS 12:** Memakai `hashSync`/`readFileSync`/`gzipSync` di request path, lupa `clearTimeout` pada abort timer manual, mengira `Promise.all` membatalkan socket saudara, atau menguji beban hanya dengan adapter `InMemory*`.

### Panduan memilih

- **ASP.NET Core 10 (`async`/`await`):** Unggul untuk efisiensi memori, multi-core langsung, kontrol alokasi rendah (`ValueTask<T>`, `Channel<T>`), dan ERP kompleks seperti **PT Jati Rekaan Furnitama** ([M41 ASP.NET Core](../../01-aspnet-core/bagian-4-arsitektur/41-performance-dan-scalability/README.md), [M52 Workflow](../../01-aspnet-core/bagian-7-topik-khusus/52-workflow-dan-approval-engine/README.md)).
- **Spring Boot 4.2 (Virtual Threads):** Ideal bagi core banking transaksional seperti **Bank Kenari** yang mengutamakan keterbacaan imperatif dan stack trace utuh—dengan syarat disiplin `Semaphore`, HikariCP, dan `ScopedValue` ([M41 Spring Boot](../../02-spring-boot/bagian-4-arsitektur/41-performance-dan-scalability/README.md)).
- **NestJS 12 (Event Loop):** Pas untuk orkestrasi I/O ringan (API gateway, BFF, SaaS booking **AntreRapi**) dengan satu bahasa TypeScript, selama CPU-bound dipindah ke `node:worker_threads` atau BullMQ ([M41 NestJS](../../03-nestjs/bagian-4-arsitektur/41-performance-dan-scalability/README.md)).

### Metrik observabilitas minimum per runtime

Sebelum menyatakan layanan siap production, pastikan tiga metrik spesifik concurrency sudah muncul di dashboard:

- **ASP.NET Core 10:** Pantau `threadpool-queue-length`, `threadpool-thread-count`, serta rasio durasi `http.server.request.duration` p99 terhadap p50. Antrean yang terus menumpuk tanpa kenaikan CPU adalah tanda klasik blocking sync-over-async.
- **Spring Boot 4.2:** Aktifkan event JDK Flight Recorder `jdk.VirtualThreadPinned` (melalui JFR atau agen monitoring), pantau koneksi aktif vs antrean menunggu HikariCP (`hikaricp.connections.pending`), dan korelasikan trace [OpenTelemetry](../../05-lampiran/glosarium.md#opentelemetry) lewat `spring-boot-starter-opentelemetry`.
- **NestJS 12:** Rekam metrik `eventLoopLag` p95/p99 (`monitorEventLoopDelay` dari `node:perf_hooks`), jumlah `activeHandles`, dan utilisasi memori V8 heap. Bila `eventLoopLag` melonjak di atas 50–100 ms sementara trafik I/O stabil, segera ambil CPU flame graph untuk mencari komputasi sinkron atau regex bermasalah.

Untuk hubungan konkurensi dengan transaksi database, tinjau juga Modul 25 di [ASP.NET Core](../../01-aspnet-core/bagian-2-fondasi-framework/25-data-access-transaksi-concurrency-dan-idempotency/README.md), [Spring Boot](../../02-spring-boot/bagian-2-fondasi-framework/25-data-access-transaksi-concurrency-dan-idempotency/README.md), dan [NestJS](../../03-nestjs/bagian-2-fondasi-framework/25-data-access-transaksi-concurrency-dan-idempotency/README.md).

---

## Latihan analisis

1. **Dasar — Peta primitif concurrency:** Tinjau [M13 ASP.NET Core](../../01-aspnet-core/bagian-1-bahasa-csharp/13-asynchronous-dan-concurrency/README.md), [M13 Spring Boot](../../02-spring-boot/bagian-1-bahasa-java/13-asynchronous-dan-concurrency/README.md), dan [M13 NestJS](../../03-nestjs/bagian-1-bahasa-typescript/13-asynchronous-dan-concurrency/README.md), lalu susun tabel 1 halaman berisi pembatalan, propagasi konteks, dan proteksi downstream.
   - *Kriteria selesai:* Ketiga bahasa terisi lengkap beserta satu contoh anti-pattern nyata dan versi runtime yang akurat.
2. **Menengah — Fail-fast paralel 800 ms:** Rancang handler agregasi di minimal dua track yang memanggil 3 API paralel dengan batas 800 ms dan langsung membatalkan 2 panggilan sisa saat 1 API gagal fatal (`500`/`422`).
   - *Kriteria selesai:* Solusi menggabungkan pembatalan client + SLA 800 ms serta pembatalan saudara (`CreateLinkedTokenSource`, `StructuredTaskScope.open()` / `cancel(true)`, atau `AbortController` lokal di `catch`).
3. **Menengah — Diagnosa insiden saturation:** Pilih satu kasus: (a) ekspor PDF **PT Jati Rekaan Furnitama** melambat drastis, (b) **Bank Kenari** terkena `too many connections` setelah mengaktifkan Virtual Threads meski lewat Cloud SQL Auth Proxy, atau (c) `/health` **AntreRapi** timeout saat upload CSV 40 MB. Susun hipotesis dan mitigasi.
   - *Kriteria selesai:* Analisis mencantumkan minimal 2 alat diagnostik nyata sesuai stack dan perbaikan struktural kode/konfigurasi.
4. **Tantangan — Migrasi `InMemory*` ke adapter nyata:** Di **AntreRapi**, uji `Promise.all` 2.000 reminder pada `InMemory*` lulus dalam 40 ms. Jelaskan bahayanya saat beralih ke `pg`, `ioredis`, dan `@nats-io/jetstream`, lalu rancang worker queue atau chunking ber-graceful shutdown.
   - *Kriteria selesai:* Minimal 3 perbedaan adapter nyata (socket TCP, pool/file descriptor, backpressure/`429`) dan alur `SIGTERM` tercantum jelas.

---

## Ringkasan

- Ketiga stack mencapai konkurensi I/O tinggi dengan arsitektur berbeda: state machine `async`/`await`, unmount/remount Virtual Threads (Java 25), dan single-threaded event loop libuv (Node.js 26).
- CPU-bound di request thread hanya memakan sebagian pool di .NET dan carrier thread di Java, tetapi memblokir 100% proses pod di Node.js.
- Di Java 25, JEP 491 menghapus pinning `synchronized` dan JEP 506 memfinalkan `ScopedValue`; JEP 505 (`StructuredTaskScope.open()`) tetap berstatus preview.
- `Task.WhenAll` dan `Promise.all` tidak otomatis membatalkan tugas saudara saat satu gagal; padukan sinyal client, SLA timeout, dan pembatalan eksplisit.
- Lindungi database dengan `Semaphore`/`SemaphoreSlim`, bulkhead, serta ukuran HikariCP/`pg.Pool` realistis; Cloud SQL Auth Proxy bukan connection pooler.
- Waspadai sync-over-async (`.Result`), `async void`, `ThreadLocal` berat, `*Sync`/ReDoS, dan asumsi keliru dari test adapter `InMemory*`.

---

## Referensi resmi

- [Microsoft Learn — Asynchronous programming with `async` and `await` (C#)](https://learn.microsoft.com/en-us/dotnet/csharp/asynchronous-programming/)
- [Microsoft Learn — Cancellation in Managed Threads (`CancellationToken`)](https://learn.microsoft.com/en-us/dotnet/standard/threading/cancellation-in-managed-threads)
- [Microsoft Learn — `System.Threading.Channels` (`Channel<T>`)](https://learn.microsoft.com/en-us/dotnet/core/extensions/channels)
- [Microsoft Learn — Performance best practices in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/performance/performance-best-practices)
- [Stephen Toub (.NET Blog) — Understanding the Whys, Whats, and Whens of `ValueTask`](https://devblogs.microsoft.com/dotnet/understanding-the-whys-whats-and-whens-of-valuetask/)
- [Spring Boot Reference Documentation — Virtual Threads](https://docs.spring.io/spring-boot/reference/features/spring-application.html#features.spring-application.virtual-threads)
- [Oracle Java SE 25 — Virtual Threads Guide](https://docs.oracle.com/en/java/javase/25/core/virtual-threads.html)
- [OpenJDK JEP 491 — Synchronize Virtual Threads without Pinning](https://openjdk.org/jeps/491)
- [OpenJDK JEP 506 — Scoped Values (Final in JDK 25)](https://openjdk.org/jeps/506)
- [OpenJDK JEP 505 — Structured Concurrency (Fifth Preview, JDK 25)](https://openjdk.org/jeps/505)
- [Node.js Documentation — The Node.js Event Loop, Timers, and `process.nextTick()`](https://nodejs.org/en/learn/asynchronous-work/event-loop-timers-and-nexttick)
- [Node.js Documentation — Worker threads (`node:worker_threads`)](https://nodejs.org/api/worker_threads.html)
- [Node.js Documentation — Asynchronous context tracking (`AsyncLocalStorage`)](https://nodejs.org/api/async_context.html)
- [NestJS Documentation — Performance (Fastify)](https://docs.nestjs.com/techniques/performance)
- [Prisma Documentation — PostgreSQL dan Driver Adapter](https://www.prisma.io/docs/orm/overview/databases/postgresql)
- [MDN Web Docs — `AbortController` dan `AbortSignal`](https://developer.mozilla.org/en-US/docs/Web/API/AbortController)

---

← [P05 · Data access: EF Core vs JPA vs Prisma](../P05-data-access-dan-orm/README.md) · [Perbandingan](../README.md) · [Silabus](../../SILABUS.md) · [P07 · Security & testing](../P07-security-dan-testing/README.md) →
