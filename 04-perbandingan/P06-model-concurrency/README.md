# P06 · Model concurrency: async/await vs virtual threads vs event loop

> **Bagian:** 04 · Perbandingan · **Estimasi:** ±3 jam · **Prasyarat:** Minimal menyelesaikan Bagian II di minimal dua track.

Kemampuan menangani ribuan koneksi I/O bersamaan (database, Redis, HTTP downstream) tanpa kehabisan RAM atau CPU adalah syarat mutlak backend modern. Menariknya, .NET 10, Java 25, dan Node.js 24 memecahkan masalah yang sama dengan tiga arsitektur runtime yang sangat berbeda: state machine `async`/`await`, Virtual Threads, dan single-threaded Event Loop.

---

## 1. Tiga arsitektur concurrency modern

1. **ASP.NET Core 10 (`async`/`await` + Managed `ThreadPool`):**
   Compiler C# mengubah method `async` menjadi state machine. Ketika `await` menemui operasi I/O yang belum selesai (socket Kestrel, Npgsql, `HttpClient`), thread OS **langsung dikembalikan** ke `ThreadPool` untuk melayani request lain. Ketika sinyal I/O selesai dari OS (IOCP di Windows / epoll di Linux), kelanjutan (continuation) dijadwalkan kembali ke `ThreadPool`. Model ini bersifat non-blocking penuh, tetapi menuntut konsistensi `async` dari ujung ke ujung ("function coloring").

2. **Spring Boot 4.2 + Java 25 (Virtual Threads — Project Loom):**
   Dengan `spring.threads.virtual.enabled=true`, setiap HTTP request mendapat satu **Virtual Thread** ringan yang dikelola JVM (bukan OS kernel thread). Anda tetap menulis kode imperatif sinkron biasa (`jdbcClient.sql(...)`, `restClient.get()`) tanpa kata kunci `async`/`await`. Saat Virtual Thread memanggil operasi I/O yang memblokir, JVM melakukan unmount Virtual Thread tersebut dari carrier OS thread dan meletakkannya di heap hingga I/O siap. Pada Java 24/25 (JEP 491), operasi `synchronized` tidak lagi menyebabkan carrier thread ter-pin, membuat kompatibilitas library lama jauh lebih baik.
   *(Untuk kebutuhan reactive streaming dengan backpressure eksplisit, ekosistem Spring juga menyediakan WebFlux/Reactor, namun untuk mayoritas microservice CRUD/perbankan, Spring MVC + Virtual Threads jauh lebih sederhana di-debug.)*

3. **NestJS 12 + Node.js 24 (Single-threaded Event Loop + libuv):**
   Seluruh kode JavaScript/TypeScript Anda berjalan pada **satu thread utama** (Event Loop V8). Operasi I/O jaringan didelegasikan ke OS kernel secara non-blocking melalui libuv, sedangkan operasi file lokal/DNS/crypto tertentu memakai thread pool internal libuv (`UV_THREADPOOL_SIZE`, default 4). Karena hanya ada satu thread utama, hampir tidak ada overhead context-switch untuk I/O—tetapi **satu saja komputasi CPU berat** (misalnya parsing JSON 50 MB atau hashing sinkron) akan membekukan seluruh server bagi semua pengguna. Solusinya adalah memindahkannya ke `Worker Threads` atau service terpisah.

```mermaid
flowchart TB
    subgraph NET["ASP.NET Core: async/await State Machine"]
        A1["Request -> ThreadPool"] --> A2["await I/O: Thread dilepas"]
        A2 --> A3["I/O selesai -> Continuation di ThreadPool"]
    end

    subgraph SB["Spring Boot + Java 25: Virtual Threads"]
        B1["Request -> 1 Virtual Thread"] --> B2["Blocking I/O: JVM unmount dari Carrier"]
        B2 --> B3["I/O selesai -> Mount ulang ke Carrier Thread"]
    end

    subgraph NJ["NestJS + Node.js 24: Event Loop"]
        C1["Request -> 1 Main Thread V8"] --> C2["Async I/O -> OS / libuv pool"]
        C2 --> C3["Callback/Promise -> Microtask & Event Queue"]
    end
```

---

## 2. Perbandingan karakteristik operasional

| Dimensi | ASP.NET Core 10 (`async/await`) | Spring Boot 4.2 (Virtual Threads) | NestJS 12 (Event Loop) |
|---|---|---|---|
| **Gaya Kode** | Eksplisit `async Task<T>` | Imperatif biasa (tanpa `async`/`await`) | Eksplisit `async Promise<T>` |
| **Stack Memory per Concurrency** | Sangat kecil (state machine di heap) | Kecil (~beberapa KB saat unmounted) | Kecil (closure/Promise di V8 heap) |
| **Dampak CPU-Bound di Request Thread** | Mengambil 1 thread dari pool (pool lain masih jalan) | Mengambil 1 carrier thread sementara | **Memblokir 100% seluruh aplikasi** |
| **Solusi CPU-Bound Berat** | `Task.Run` / `Channel<T>` background worker | `ExecutorService` platform thread / batch | `worker_threads` / BullMQ worker terpisah |
| **Pembatalan Request (Cancellation)** | `CancellationToken` (propagasi otomatis dari `HttpContext.RequestAborted`) | `Thread.interrupt()` / `StructuredTaskScope` / timeout | `AbortController` (`req.on('close')`) |
| **Context Propagation** | `AsyncLocal<T>` (aman lintas `await`) | `ScopedValue` (lebih ringan & aman dari `ThreadLocal`) | `AsyncLocalStorage` |
| **Membatasi Konkurensi ke Downstream** | `SemaphoreSlim` / `Channel<T>` | `Semaphore` (wajib dipakai untuk batasi koneksi ke DB, bukan pool thread!) | `p-limit` / BullMQ concurrency |

---

## 3. Contoh sejajar: Pembatalan request & pembatasan konkurensi

Saat client menutup browser di tengah request berat, backend yang sehat menghentikan query database atau panggilan HTTP downstream agar resource tidak terbuang.

### ASP.NET Core 10

```csharp
app.MapGet("/api/report", async (AppDbContext db, CancellationToken ct) =>
{
    // ct otomatis terhubung ke HttpContext.RequestAborted
    var rows = await db.Orders.AsNoTracking().Take(500).ToListAsync(ct);
    return Results.Ok(rows);
});
```

### Spring Boot 4.2 (Java 25 + Structured Concurrency / Semaphore)

```java
// Membatasi konkurensi ke gateway eksternal pada Virtual Threads pakai Semaphore
private final Semaphore gatewayLimiter = new Semaphore(50);

public PaymentResult callGateway(PaymentReq req) throws InterruptedException {
  gatewayLimiter.acquire();
  try {
    return restClient.post().uri("/pay").body(req).retrieve().body(PaymentResult.class);
  } finally {
    gatewayLimiter.release();
  }
}
```

### NestJS 12 (Node.js 24)

```typescript
@Get('report')
async getReport(@Req() req: FastifyRequest) {
  const controller = new AbortController();
  req.raw.on('close', () => controller.abort());

  const res = await fetch('https://internal-analytics.local/summary', {
    signal: controller.signal,
  });
  return res.json();
}
```

> [!IMPORTANT]
> **Di production:** Pada Virtual Threads Java 25, Anda tidak lagi membatasi throughput dengan ukuran thread pool—jadi gunakan `Semaphore` untuk melindungi downstream atau connection pool HikariCP agar jutaan Virtual Thread tidak membanjiri database sekaligus. Di .NET dan Node.js, selalu teruskan `CancellationToken` atau `AbortSignal` ke panggilan HTTP dan database.

> [!WARNING]
> **Jebakan:**
> - **ASP.NET Core:** Melakukan sync-over-async (`.Result`, `.Wait()`, `.GetAwaiter().GetResult()`) di request path; ini memicu thread-pool starvation dan membuat latency melonjak mendadak saat traffic naik.
> - **Spring Boot Virtual Threads:** Menyimpan object berat (seperti buffer byte besar) di dalam `ThreadLocal` pada ribuan Virtual Thread yang hidup singkat—gunakan `ScopedValue` sebagai gantinya—serta masih adanya potensi pinning jika memakai native JNI call yang menahan lock.
> - **NestJS / Node.js:** Menjalankan `bcrypt` dengan cost tinggi secara sinkron (`hashSync`), regex rentan ReDoS, atau looping sinkron ribuan item di Event Loop utama.

---

## Latihan analisis

1. Tinjau implementasi worker/concurrency di ketiga track:
   - [M13 Async & Concurrency C#](../../01-aspnet-core/bagian-1-bahasa-csharp/13-asynchronous-dan-concurrency/README.md) & [M52 Workflow & Approval Engine .NET](../../01-aspnet-core/bagian-7-topik-khusus/52-workflow-dan-approval-engine/README.md).
   - [M13 Async & Concurrency Java 25](../../02-spring-boot/bagian-1-bahasa-java/13-asynchronous-dan-concurrency/README.md).
   - [M13 Async & Event Loop Node.js](../../03-nestjs/bagian-1-bahasa-typescript/13-asynchronous-dan-concurrency/README.md).
2. Jika sebuah layanan harus memanggil 3 API eksternal secara paralel dengan batas waktu total 800 ms, mekanisme mana di masing-masing bahasa yang paling bersih untuk membatalkan 2 panggilan lain jika 1 panggilan sudah gagal fatal?

---

## Ringkasan

- Ketiga stack sama-sama mampu menangani I/O concurrency tinggi dengan memori rendah, tetapi lewat pendekatan berbeda: state machine (`async`/`await`), JVM scheduling (Virtual Threads), dan single-threaded Event Loop.
- Virtual Threads memungkinkan kode imperatif sederhana namun butuh `Semaphore` untuk membatasi tekanan ke database/downstream.
- Event Loop Node.js paling efisien untuk I/O murni tetapi paling rentan terhadap pemblokiran CPU-bound.

---

← [P05 · Data access: EF Core vs JPA vs Prisma](../P05-data-access-dan-orm/README.md) · [Perbandingan](../README.md) · [Silabus](../../SILABUS.md) · [P07 · Security & testing](../P07-security-dan-testing/README.md) →
