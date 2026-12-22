# P08 · Performa & footprint (benchmark sendiri)

> **Bagian:** 04 · Perbandingan · **Level:** Lanjut · **Estimasi:** ±4 jam · **Prasyarat:** Minimal menyelesaikan Bagian V di minimal dua track, Docker dan k6 terpasang.

Artikel benchmark di internet sering menyesatkan karena hanya mengadu endpoint `Hello World` tanpa database, tanpa validasi input, dan tanpa memanaskan [JIT](../../05-lampiran/glosarium.md#jit) terlebih dahulu. Angka throughput raksasa dari skenario buatan tersebut nyaris tidak ada hubungannya dengan realitas operasional ketika aplikasi harus melakukan query ber-relasi, memvalidasi DTO, menulis audit trail, memancarkan telemetri [OpenTelemetry](../../05-lampiran/glosarium.md#opentelemetry), dan menahan lonjakan trafik akhir bulan.

Modul ini tidak menyajikan angka pemenang mutlak yang terlepas dari konteks. Sebaliknya, kita membedah perbedaan arsitektur performa dan jejak memori (footprint) pada baseline repositori—**ASP.NET Core 10 (C# 14, .NET 10)** di Mini ERP **PT Jati Rekaan Furnitama**, **Spring Boot 4.2 (Java 25)** di Core Banking **Bank Kenari (PT Bank Kenari Nusantara)**, dan **NestJS 12 (TypeScript 7, Node.js 26)** di SaaS Booking **AntreRapi (PT Antre Rapi Nusantara)**—lalu menyediakan metodologi benchmark lokal yang adil, skrip k6 dan PowerShell yang siap dijalankan ulang, serta panduan mendiagnosis penyebab nyata tail latency di production.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. **Merancang** eksperimen benchmark lokal yang adil, bebas bias warm-up dan console I/O, serta menggunakan distribusi persentil (`p50`, `p95`, `p99`), error rate, cold start, dan Resident Set Size (RSS) pada ketiga runtime.
2. **Membandingkan** arsitektur memori non-heap, perilaku [garbage collection](../../05-lampiran/glosarium.md#garbage-collection), ukuran container image, dan strategi optimasi startup (Native AOT, AOT Cache/AppCDS, GraalVM Native Image, Fastify/`NodeAdapter`) antara .NET 10, Java 25, dan Node.js 26.
3. **Menginstrumentasi** jalur panas (hot path) HTTP serta pembacaan metrik runtime dengan `System.Text.Json` source generator dan `ReadOnlySpan<char>` di ASP.NET Core 10, Virtual Threads dan `MemoryMXBean` di Spring Boot 4.2, serta `stream/promises` `pipeline()` dan `monitorEventLoopDelay()` di NestJS 12.
4. **Mendiagnosis** penyebab tail latency dan kegagalan kapasitas saat beban naik dari 50 menuju 1.000 request konkuren—khususnya kelelahan [connection pooling](../../05-lampiran/glosarium.md#connection-pooling), N+1 query, kontensi lock, event loop lag, dan starvation di [thread pool](../../05-lampiran/glosarium.md#thread-pool).
5. **Mengevaluasi** trade-off performa production terhadap kompleksitas build dan operasional agar keputusan optimasi maupun pemilihan arsitektur berpijak pada bukti pengukuran sendiri, bukan angka pemasaran.

---

## 1. Metodologi benchmark yang adil dan dapat diulang

Sebuah benchmark hanya berguna bila hasil yang sama dapat direproduksi kembali oleh engineer lain dan merepresentasikan bottleneck nyata dari beban bisnis. Tanpa disiplin metodologi, angka yang Anda kumpulkan justru mengukur hal yang salah: kecepatan menulis teks ke terminal Windows, lambatnya proses membaca file `.class` pertama kali, atau perebutan CPU antara database dan server aplikasi di satu laptop.

Sebelum menjalankan satu pun baris skrip uji beban, pastikan eksperimen Anda mematuhi lima syarat teknis berikut.

### 1.1 Lima syarat eksperimen bebas bias

1. **Gunakan build Release / Production.** Jangan mengukur `dotnet run` Debug, `./mvnw spring-boot:run` dengan DevTools, atau `nest start --watch`. Di ASP.NET Core 10, build Release mengaktifkan optimasi IL dan RyuJIT Tiered PGO. Di Spring Boot 4.2, jalankan hasil `mvn package` (`java -jar`). Di NestJS 12, kompilasi TypeScript lalu jalankan `node dist/main.js` dengan `NODE_ENV=production`.
2. **Matikan logging per-request ke console.** Console I/O sinkron sering menjadi bottleneck palsu yang memangkas throughput drastis. Naikkan level log ke `Warning`/`WARN` saat benchmark. Bila ingin mengukur biaya [structured logging](../../05-lampiran/glosarium.md#structured-logging) production, arahkan log ke file atau OTLP asynchronous, bukan terminal interaktif.
3. **Pisahkan warm-up dari steady-state.** HotSpot JVM dan RyuJIT membutuhkan banyak eksekusi hot path untuk mempromosikan bytecode atau IL menjadi machine code, sementara [V8](../../05-lampiran/glosarium.md#v8) bertransisi dari Ignition ke Sparkplug dan TurboFan. Warm-up 15–30 detik juga mengisi connection pool database dan DNS cache sebelum pencatatan dimulai.
4. **Uji satu stack per waktu.** Menjalankan ketiga server bersamaan di laptop 8-core sambil menembak satu PostgreSQL lokal membuat ketiganya berebut CPU cache, scheduler OS, dan disk I/O. Matikan stack lain sebelum memulai pengujian berikutnya, dan bila memungkinkan jalankan k6 dari host terpisah.
5. **Laporkan persentil, error rate, dan memori.** Rata-rata menyembunyikan jeda GC stop-the-world, antrean pool, dan timeout yang menimpa 1–5% pengguna. Untuk transfer Bank Kenari atau konfirmasi Sales Order PT Jati Rekaan Furnitama, `p95` dan `p99` menentukan apakah SLA tercapai.

### 1.2 Waspadai coordinated omission dan pilih model beban yang tepat

Salah satu kesalahan paling halus dalam [load test](../../05-lampiran/glosarium.md#load-test) adalah **coordinated omission**: kondisi ketika alat uji beban berbasis Virtual User (VU) tertutup hanya mengirim request berikutnya *setelah* request sebelumnya selesai. Jika server membeku selama 800 ms akibat GC Full Pause atau antrean event loop, 100 VU hanya "menunggu diam" selama 800 ms dan tidak mencatat ratusan request lain yang seharusnya tetap masuk dari pengguna nyata selama jeda tersebut. Akibatnya, metrik `p99` tampak jauh lebih manis daripada kejadian di production.

Di k6, Anda dapat mengatasi keterbatasan ini dengan membedakan dua model pengujian:

- **Closed model (`stages` dengan VU):** cocok untuk eksplorasi kapasitas awal, mencari titik jenuh (saturation point), dan membandingkan penggunaan RAM di bawah jumlah koneksi simultan tetap.
- **Open model (`constant-arrival-rate`):** cocok untuk validasi SLA production karena k6 memaksa laju kedatangan request konstan (misalnya 200 RPS) tidak peduli seberapa lambat server merespons. Begitu server mulai tersendat, antrean langsung terlihat tajam pada `p95`/`p99` dan `dropped_iterations`.

### 1.3 Tiga skenario realistis berbasis capstone

Alih-alih mengukur `/hello`, rancang tiga skenario terpisah yang mencerminkan pola kerja nyata di ketiga capstone repositori:

- **Skenario A — Cold start dan idle RSS:** catat waktu sejak proses dimulai hingga endpoint `/health/ready` (atau `/health`) pertama mengembalikan HTTP `200`, lalu catat RSS saat idle selama 30 detik tanpa trafik. Ini kritis bagi deployment Kubernetes yang sering autoscaling atau Cloud Run scale-to-zero pada **AntreRapi**.
- **Skenario B — Compute dan serialisasi JSON ringan:** endpoint `GET` terautentikasi yang mengembalikan daftar 20–50 item terstruktur (katalog SKU kayu **PT Jati Rekaan Furnitama**, riwayat mutasi **Bank Kenari**, atau daftar slot kosong **AntreRapi**) dengan `decimal` / `BigDecimal` / integer minor unit dan timestamp UTC. Ini menguji efisiensi router HTTP, serializer JSON, parsing JWT, serta alokasi heap jangka pendek.
- **Skenario C — Transactional I/O ke database nyata:** endpoint `POST` dengan validasi [DTO](../../05-lampiran/glosarium.md#dto), pengecekan aturan bisnis, dan `INSERT`/`UPDATE` di dalam transaksi ke satu instance PostgreSQL lokal yang identik. Di skenario inilah perilaku [ORM](../../05-lampiran/glosarium.md#orm), connection pool, round-trip jaringan, dan contention lock benar-benar teruji.

```mermaid
flowchart TD
    S0["1. Siapkan 1 PostgreSQL lokal dan Production Build"] --> S1["2. Catat Cold Start dan Idle RSS saat /health/ready = 200"]
    S1 --> S2["3. Warm-up 30 detik (JIT, class/cache, connection pool)"]
    S2 --> S3["4. Pengukuran k6 60 detik (Closed VUs atau Arrival-Rate)"]
    S3 --> S4["5. Catat p50, p95, p99, RPS, Error Rate, dan Peak RSS"]
    S4 --> S5{"Bottleneck dominan?"}
    S5 -->|"CPU tinggi"| C1["Profil CPU: dotnet-trace / JFR / node --cpu-prof"]
    S5 -->|"p99 lompat periodik"| C2["Audit GC pause dan event loop lag"]
    S5 -->|"Wait time naik, CPU rendah"| C3["Audit SQL query, index, lock, dan DB pool"]
```

---

## 2. Arsitektur runtime, footprint memori, dan manajemen GC

Banyak engineer pemula mengira konsumsi RAM container sama dengan ukuran heap bahasa pemrogramannya. Anggapan ini sering memicu insiden `OOMKilled` (`Exit Code 137`) di Kubernetes ketika batas cgroup container disetel terlalu mepet. **Resident Set Size (RSS)**—total memori fisik yang dialokasikan sistem operasi untuk proses tersebut—selalu merupakan penjumlahan antara **heap yang dikelola GC** dan **memori native/non-heap** milik runtime.

### 2.1 Mengapa RSS selalu lebih besar dari heap

Di ketiga runtime baseline kita, komposisi memori non-heap memiliki karakter berbeda:

- **ASP.NET Core 10 (.NET 10):** selain Managed Heap (Gen 0/1/2 dan LOH), proses menyimpan kode RyuJIT, metadata tipe, thread stack native, buffer [Kestrel](../../05-lampiran/glosarium.md#kestrel), dan buffer `ArrayPool<T>`. Pada mode **Server GC** di host multi-core, satu heap dialokasikan per logical core sehingga RSS tampak membengkak tanpa batas. Di .NET 8–10, **DATAS** (*Dynamic Adaptation to Application Sizes*) menyesuaikan jumlah heap secara dinamis agar trafik rendah tetap hemat RAM.
- **Spring Boot 4.2 (Java 25):** selain Heap (Young dan Old Generation), JVM memiliki **Metaspace**, **Code Cache** (kode native JIT), **Thread Stack** (~1 MB per platform thread; virtual thread disimpan di heap), dan **Direct Memory** off-heap dari `ByteBuffer.allocateDirect(...)` atau Netty. Menyetel `-Xmx512m` pada pod berbatas 512 MB hampir pasti memicu `OOMKilled`; gunakan `-XX:MaxRAMPercentage=75.0`. Lihat [Modul 52 · JVM Internals Spring Boot](../../02-spring-boot/bagian-7-topik-khusus/52-jvm-internals-dan-troubleshooting-production/README.md).
- **NestJS 12 (Node.js 26):** selain **V8 Heap** (New Space dan Old Space), proses mengalokasikan memori **external** (C++ bindings, `Buffer`, `ArrayBuffer`), stack libuv dengan **4 worker thread default** (`UV_THREADPOOL_SIZE`), dan overhead allocator `glibc`/`musl`. `process.memoryUsage()` memisahkan `rss`, `heapTotal`, `heapUsed`, `external`, dan `arrayBuffers`—ekspor CSV besar sebagai satu string di AntreRapi membuat `external` dan `rss` melonjak tajam meski `heapUsed` terlihat aman. Lihat [Modul 51 · Node.js Internals NestJS](../../03-nestjs/bagian-7-topik-khusus/51-nodejs-internals/README.md).

```mermaid
flowchart TB
    subgraph NET["RSS .NET 10 (ASP.NET Core 10)"]
        N1["Managed Heap (Gen 0/1/2 + LOH)"]
        N2["RyuJIT Code + Runtime Metadata"]
        N3["Kestrel Buffers + Native Thread Stack"]
    end

    subgraph JVM["RSS Java 25 (Spring Boot 4.2)"]
        J1["JVM Heap (Young + Old + Virtual Thread Chunks)"]
        J2["Metaspace + JIT Code Cache"]
        J3["Platform Thread Stack + Direct Memory"]
    end

    subgraph NODE["RSS Node.js 26 (NestJS 12)"]
        D1["V8 Heap (New Space + Old Space)"]
        D2["V8 Code + Inline Cache"]
        D3["External Buffers + libuv Thread Pool"]
    end
```

### 2.2 Perbandingan karakteristik operasional relatif

Tabel berikut merangkum profil relatif yang lazim teramati pada perangkat keras setara dengan konfigurasi container standar (angka kisaran bersifat indikatif untuk membantu membaca hasil pengukuran lokal Anda sendiri, bukan jaminan angka mutlak):

| Dimensi Performa | ASP.NET Core 10 (JIT / Native AOT) | Spring Boot 4.2 (JVM / GraalVM) | NestJS 12 (Node.js 26 + Fastify/Express) |
|---|---|---|---|
| **Startup / Cold Start** | Cepat (~0,3–1 detik JIT; <100 ms Native AOT) | Sedang (~1,5–4 detik JVM; ~0,8–1,5 detik AOT Cache/CDS; <150 ms GraalVM) | Cepat (~0,3–1 detik tergantung ukuran dependency graph modul) |
| **Idle Memory (RSS)** | Rendah–Sedang (~40–120 MB; lebih kecil di AOT) | Sedang–Tinggi (~180–450 MB karena heap + Metaspace + JIT) | Rendah (~60–150 MB per proses worker) |
| **Target Ukuran Image (M42)** | `< 150 MB` (`aspnet:10.0-noble-chiseled`) | `<= 350 MB` (`temurin:25-jre-alpine` layered JAR) | `< 250 MB` (`node:26-alpine` / slim non-root) |
| **Throughput JSON / I/O Steady-State** | Sangat tinggi (Kestrel + alokasi minimal) | Tinggi (Virtual Threads + HotSpot JIT panas) | Tinggi dengan Fastify/`NodeAdapter`; sedang dengan Express default |
| **Sensitivitas Beban CPU-Bound** | Baik (multi-core managed `ThreadPool`) | Baik (multi-core carrier threads) | **Sensitif** (satu event loop per proses; butuh `worker_threads`/cluster) |
| **Penyebab Utama Tail Latency (`p99`)** | Server GC Gen-2 pause atau LOH fragmentation akibat alokasi besar | GC pause G1GC, Allocation Stall ZGC, atau HikariCP pool penuh | V8 Major GC, event loop lag, atau starvation 4 thread libuv |
| **Opsi Optimasi Startup & Memori** | `PublishAot=true`, `OptimizationPreference=Speed/Size`, DATAS | AOT Cache (Project Leyden), Generational ZGC (`-XX:+UseZGC`), GraalVM Native Image | Ganti adapter Express ke **Fastify**, multi-proses, `stream` + backpressure |

Target ukuran image di atas merujuk pada disiplin multi-stage build yang dibahas di [M42 Containerization .NET](../../01-aspnet-core/bagian-5-devops/42-containerization-dan-local-development/README.md), [M42 Containerization Spring Boot](../../02-spring-boot/bagian-5-devops/42-containerization-dan-local-development/README.md), dan [M42 Containerization NestJS](../../03-nestjs/bagian-5-devops/42-containerization-dan-local-development/README.md).

### 2.3 Trade-off Garbage Collector dan mode kompilasi AOT

Setiap runtime menyediakan tombol tuning GC dan kompilasi Ahead-of-Time (AOT) dengan konsekuensi operasional yang berbeda:

- **Di .NET 10 (PT Jati Rekaan Furnitama):** **Workstation GC** cocok untuk container 1 vCPU dengan RAM ketat, sedangkan **Server GC** mengejar throughput di multi-core. Dengan `<PublishAot>true</PublishAot>`, [cold start](../../05-lampiran/glosarium.md#cold-start) jatuh di bawah 100 ms tanpa JIT, tetapi reflection dinamis harus diganti source generator (`System.Text.Json`), sebagian library belum trim-compatible, dan build CI melambat.
- **Di Java 25 (Bank Kenari):** **G1GC** (`-XX:+UseG1GC`) menjadi default seimbang (target pause 200 ms). **Generational ZGC** (`-XX:+UseZGC`—mode tunggal sejak JEP 474/490 tanpa `-XX:+ZGenerational`) menekan jeda ke sub-milidetik dengan headroom RAM lebih besar. **Parallel GC** cocok untuk batch tutup buku (EOD). **AOT Cache / AppCDS** (JEP 483) memangkas startup lewat *training run* tanpa kehilangan kompatibilitas JVM dan JFR—berbeda dari **GraalVM Native Image** yang menuntut metadata reachability ketat.
- **Di Node.js 26 (AntreRapi):** atur `--max-old-space-size=<MB>` sekitar 70–75% dari limit RAM cgroup agar V8 membersihkan sampah sebelum `OOMKilled`. Karena main thread tunggal, **Major GC** Old Space tetap dapat menjeda seluruh request aktif di pod tersebut selama puluhan hingga ratusan milidetik.

### 2.4 Contoh berdampingan: inspeksi memori dan kesehatan runtime

Cuplikan berikut adalah pola referensi produksi (bukan kutipan langsung dari file capstone tertentu) untuk mengekspos pembacaan memori dan sinyal latensi runtime secara ringan tanpa membocorkan data bisnis maupun PII.

```csharp
// Contoh pola produksi — bukan kutipan file langsung
// File: src/MiniErp.Api/Diagnostics/RuntimeFootprintEndpoint.cs
namespace MiniErp.Api.Diagnostics;

public static class RuntimeFootprintEndpoint
{
    public static IEndpointRouteBuilder MapRuntimeFootprint(this IEndpointRouteBuilder app)
    {
        app.MapGet("/internal/runtime-footprint", () =>
        {
            var gcInfo = GC.GetGCMemoryInfo();
            var workingSetMb = Math.Round(Environment.WorkingSet / (1024.0 * 1024.0), 2);
            var heapMb = Math.Round(GC.GetTotalMemory(forceFullCollection: false) / (1024.0 * 1024.0), 2);
            var highLoadThresholdMb = Math.Round(gcInfo.HighMemoryLoadThresholdBytes / (1024.0 * 1024.0), 2);

            // Hindari memanggil GC.Collect() di endpoint production karena memicu STW pause.
            return Results.Ok(new
            {
                runtime = System.Runtime.InteropServices.RuntimeInformation.FrameworkDescription,
                workingSetMb,
                managedHeapMb = heapMb,
                highLoadThresholdMb,
                gen0Collections = GC.CollectionCount(0),
                gen1Collections = GC.CollectionCount(1),
                gen2Collections = GC.CollectionCount(2),
                availableWorkerThreads = GetAvailableWorkers(),
                timestampUtc = DateTimeOffset.UtcNow
            });
        });

        return app;
    }

    private static int GetAvailableWorkers()
    {
        ThreadPool.GetAvailableThreads(out var workerThreads, out _);
        return workerThreads;
    }
}
```

```java
// Contoh pola produksi — bukan kutipan file langsung
// File: src/main/java/com/example/corebanking/diagnostics/RuntimeFootprintController.java
package com.example.corebanking.diagnostics;

import java.lang.management.ManagementFactory;
import java.lang.management.MemoryMXBean;
import java.lang.management.ThreadMXBean;
import java.time.Instant;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class RuntimeFootprintController {

    private final MemoryMXBean memoryBean = ManagementFactory.getMemoryMXBean();
    private final ThreadMXBean threadBean = ManagementFactory.getThreadMXBean();

    @GetMapping("/internal/runtime-footprint")
    public Map<String, Object> footprint() {
        var heap = memoryBean.getHeapMemoryUsage();
        var nonHeap = memoryBean.getNonHeapMemoryUsage();

        // ThreadMXBean menghitung platform thread; gunakan JFR untuk visibilitas virtual thread.
        return Map.of(
                "runtime", "Java " + System.getProperty("java.version"),
                "heapUsedMb", toMb(heap.getUsed()),
                "heapMaxMb", toMb(heap.getMax()),
                "nonHeapUsedMb", toMb(nonHeap.getUsed()),
                "platformThreadCount", threadBean.getThreadCount(),
                "peakPlatformThreads", threadBean.getPeakThreadCount(),
                "timestampUtc", Instant.now().toString()
        );
    }

    private static double toMb(long bytes) {
        return Math.round((bytes / (1024.0 * 1024.0)) * 100.0) / 100.0;
    }
}
```

```typescript
// Contoh pola produksi — bukan kutipan file langsung
// File: src/diagnostics/runtime-footprint.service.ts
import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { monitorEventLoopDelay, type IntervalHistogram } from 'node:perf_hooks';

@Injectable()
export class RuntimeFootprintService implements OnModuleInit, OnModuleDestroy {
  private histogram?: IntervalHistogram;

  onModuleInit(): void {
    // Satu instance berumur panjang untuk memantau lag event loop tanpa overhead besar.
    this.histogram = monitorEventLoopDelay({ resolution: 20 });
    this.histogram.enable();
  }

  onModuleDestroy(): void {
    this.histogram?.disable();
  }

  snapshot() {
    const mem = process.memoryUsage();
    const toMb = (bytes: number) => Math.round((bytes / (1024 * 1024)) * 100) / 100;
    const h = this.histogram;

    return {
      runtime: `Node.js ${process.version}`,
      rssMb: toMb(mem.rss),
      heapUsedMb: toMb(mem.heapUsed),
      heapTotalMb: toMb(mem.heapTotal),
      externalMb: toMb(mem.external),
      arrayBuffersMb: toMb(mem.arrayBuffers),
      eventLoopLagP99Ms: h ? Number((h.percentile(99) / 1e6).toFixed(2)) : 0,
      eventLoopLagMeanMs: h ? Number((h.mean / 1e6).toFixed(2)) : 0,
      timestampUtc: new Date().toISOString(),
    };
  }
}
```

> [!WARNING]
> **Jebakan:**
> - Memasang endpoint `/internal/runtime-footprint` secara publik tanpa proteksi jaringan internal atau otorisasi. Informasi versi runtime dan profil memori memudahkan penyerang memetakan CVE serta memicu serangan DoS tepat ketika heap mendekati batas.
> - Menggunakan `-Xmx` statis pada Spring Boot atau membiarkan V8 heap tanpa batas di Kubernetes. Selalu selaraskan anggaran heap dengan limit cgroup container dan sisakan headroom 25–30% untuk memori non-heap.
> - Menganggap angka throughput dari adapter lab `InMemory*` di NestJS mencerminkan kinerja driver production nyata (`pg`, `ioredis`, `@nats-io/jetstream`). Adapter in-memory meniadakan latensi jaringan TCP, TLS, serialization protokol wire, serta kontensi connection pool sehingga angka throughput-nya bisa puluhan kali lipat lebih tinggi dari kenyataan production.

---

## 3. Jalur panas HTTP, alokasi memori, dan optimasi I/O

Setelah runtime dan ukuran container tertata, selisih performa pada skenario compute dan serialisasi ditentukan oleh **jumlah alokasi heap sementara per request** serta **ketiadaan blocking**. Prinsip ini selaras dengan [P06 · Model concurrency](../P06-model-concurrency/README.md).

### 3.1 Filosofi hot path di masing-masing stack

- **ASP.NET Core 10 (PT Jati Rekaan Furnitama):** [Kestrel](../../05-lampiran/glosarium.md#kestrel) memakai `System.IO.Pipelines` ber-alokasi minimal. Kemenangan terbesar C# 14 datang dari tiga hal: (1) **source generator `System.Text.Json`** (`JsonSerializerContext`) agar bebas reflection dan kompatibel [Native AOT](../../05-lampiran/glosarium.md#native-aot); (2) `ReadOnlySpan<char>`/`ArrayPool<T>` saat mem-parse barcode SKU atau 50.000 baris BOM alih-alih `string.Split('|')`; dan (3) `.AsNoTracking()` plus [projection](../../05-lampiran/glosarium.md#projection) `.Select(...)` pada EF Core 10 ([Modul 50 · EF Core Lanjutan](../../01-aspnet-core/bagian-7-topik-khusus/50-ef-core-lanjutan/README.md)).
- **Spring Boot 4.2 (Bank Kenari):** kode imperatif berjalan di atas **Virtual Threads** (`spring.threads.virtual.enabled=true`). Di Java 25, JEP 491 (*Synchronize Virtual Threads without Pinning*) membuat blok `synchronized` tidak mengunci carrier OS thread. Gunakan Java `record` immutable sebagai DTO, hindari serialisasi entity Hibernate penuh, dan pakai projection read-only untuk inquiry 200 TPS. Untuk telemetri, pasangkan `spring-boot-starter-opentelemetry` dengan `BatchSpanProcessor` dan sampling—jangan memakai `SimpleSpanProcessor` sinkron atau `InMemorySpanExporter` lab ([Modul 44 · Observability Spring Boot](../../02-spring-boot/bagian-5-devops/44-observability/README.md)).
- **NestJS 12 (AntreRapi):** Express default memiliki overhead alokasi lebih tinggi dibanding [Fastify](../../05-lampiran/glosarium.md#fastify) (`@nestjs/platform-fastify`) dengan *radix tree routing* dan `fast-json-stringify`. NestJS 12 juga menyediakan `NodeAdapter` bawaan di atas `node:http`. Namun penggantian adapter tidak menolong jika hot path memuat loop `O(N * M)`, menampung 100.000 baris CSV di satu string, atau memicu starvation 4 thread libuv lewat `crypto.scrypt` paralel. Pakai `Set`/`Map` (`O(N + M)`), streaming ber-[backpressure](../../05-lampiran/glosarium.md#backpressure), dan [worker threads](../../05-lampiran/glosarium.md#worker-threads) atau BullMQ untuk CPU-bound.

Catatan penting soal **CORS**: CORS **hanya ditegakkan browser**, bukan server API. k6 tidak mengirim preflight `OPTIONS`, sehingga header `Access-Control-Max-Age` yang terlalu rendah tidak tampak di benchmark lokal tetapi menggandakan round-trip HTTP di browser nyata (mis. admin salon AntreRapi). Sebaliknya, CORS bukan pelindung terhadap serangan bot dari `curl` atau script.

### 3.2 Contoh berdampingan: optimasi hot path dan alokasi rendah

Berikut perbandingan teknik nyata untuk menekan alokasi memori dan menjaga latensi stabil di jalur panas ketiga capstone: parser baris BOM nol-alokasi di C#, DTO immutable ber-presisi `BigDecimal` dengan Virtual Threads di Java, dan ekspor CSV streaming ber-backpressure di TypeScript.

```csharp
// Contoh pola produksi — bukan kutipan file langsung
// File: src/MiniErp.Inventory/HotPath/BomJsonAndParser.cs
using System.Text.Json.Serialization;

namespace MiniErp.Inventory.HotPath;

public sealed record BomLineDto(string FinishedSku, string RawSku, decimal Quantity);

// Source generator menghilangkan reflection runtime dan mendukung Native AOT.
[JsonSerializable(typeof(List<BomLineDto>))]
internal sealed partial class MiniErpJsonContext : JsonSerializerContext;

public static class BomLineParser
{
    // Memakai ReadOnlySpan<char> agar 50.000 baris BOM tidak menciptakan array string sementara.
    public static bool TryParse(ReadOnlySpan<char> line, out BomLineDto? result)
    {
        result = null;
        var firstPipe = line.IndexOf('|');
        if (firstPipe <= 0) return false;

        var remainder = line[(firstPipe + 1)..];
        var secondPipe = remainder.IndexOf('|');
        if (secondPipe <= 0) return false;

        var qtySpan = remainder[(secondPipe + 1)..];
        if (!decimal.TryParse(qtySpan, out var qty) || qty <= 0m) return false;

        result = new BomLineDto(
                FinishedSku: line[..firstPipe].ToString(),
                RawSku: remainder[..secondPipe].ToString(),
                Quantity: qty);
        return true;
    }
}
```

```java
// Contoh pola produksi — bukan kutipan file langsung
// File: src/main/java/com/example/corebanking/inquiry/InquiryController.java
package com.example.corebanking.inquiry;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

// DTO immutable bebas proxy Hibernate dan siap diserialisasi cepat oleh Jackson.
public record AccountMutationSummary(
        String referenceId,
        String direction,
        BigDecimal amountIdr,
        Instant postedAtUtc) {}

@RestController
public class InquiryController {

    private final AccountInquiryRepository repository;

    public InquiryController(AccountInquiryRepository repository) {
        this.repository = repository;
    }

    // Di Java 25 dengan spring.threads.virtual.enabled=true,
    // pemanggilan JDBC sinkron di bawah tidak menahan carrier OS thread.
    @GetMapping("/api/v1/accounts/{accountId}/mutations/recent")
    public List<AccountMutationSummary> getRecentMutations(@PathVariable String accountId) {
        return repository.findRecentSummaries(accountId, 20);
    }
}
```

```typescript
// Contoh pola produksi — bukan kutipan file langsung
// File: src/exports/booking-csv.streamer.ts
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { Writable } from 'node:stream';

export interface BookingCsvRow {
  readonly bookingCode: string;
  readonly amountMinorIdr: number;
  readonly scheduledAtUtc: string;
}

export async function streamBookingsToCsv(
  rows: AsyncIterable<BookingCsvRow>,
  destination: Writable,
  signal: AbortSignal,
): Promise<void> {
  let headerWritten = false;

  // Backpressure otomatis menjaga RSS tetap datar meski sumber menghasilkan 100.000 baris.
  const toCsvLine = new Transform({
    writableObjectMode: true,
    transform(row: BookingCsvRow, _encoding, callback) {
      const prefix = headerWritten ? '' : 'booking_code,amount_minor_idr,scheduled_at_utc\n';
      headerWritten = true;
      callback(null, `${prefix}${row.bookingCode},${row.amountMinorIdr},${row.scheduledAtUtc}\n`);
    },
  });

  await pipeline(rows, toCsvLine, destination, { signal });
}
```

Perhatikan bagaimana ketiga cuplikan mengikuti aturan representasi uang dan waktu dari repositori: `decimal` (C#), `BigDecimal` (Java), dan integer minor unit (TypeScript) tanpa floating-point, serta timestamp dalam format UTC.

---

## 4. Database pool, concurrency limit, dan penyebab nyata tail latency

Pada sebagian besar sistem backend enterprise—baik ERP manufaktur, core banking, maupun SaaS B2B—kecepatan router HTTP hanya menyumbang porsi kecil dari total waktu respons. Bottleneck pertama hampir selalu muncul di tiga tempat: **query SQL tanpa index atau pola N+1**, **kontensi lock pada baris panas**, dan **kelelahan [connection pooling](../../05-lampiran/glosarium.md#connection-pooling)** ketika layanan di-scale secara horizontal.

### 4.1 Matematika kelelahan connection pool saat scale-out

Banyak tim memicu outage sendiri saat menambah replika container Kubernetes dari 2 menjadi 12 pod pada jam sibuk. Jika setiap pod memakai ukuran pool default 25 koneksi, total koneksi fisik yang menyerbu database melonjak dari 50 menjadi **300 koneksi**. Di PostgreSQL maupun SQL Server, setiap koneksi aktif membutuhkan memori proses atau worker serta memperebutkan lock internal dan jadwal CPU database.

Sebagai titik awal kapasitas database (untuk diverifikasi lewat load test, bukan angka sakti), rumus klasik PostgreSQL/HikariCP menyarankan jumlah koneksi aktif optimal berada di kisaran `((jumlah_core_CPU_DB * 2) + jumlah_disk_efektif)`—misalnya untuk database 4 vCPU dengan SSD NVMe, throughput optimal justru sering tercapai pada total **10–25 koneksi aktif yang sibuk**, bukan 300 koneksi.

Konsekuensinya sangat jelas ketika Anda melakukan scale-out:

- **Batasi pool per instance:** di **Bank Kenari**, NFR membatasi `spring.datasource.hikari.maximum-pool-size <= 20`; di **PT Jati Rekaan Furnitama**, atur `Max Pool Size` pada ADO.NET/Npgsql; di **AntreRapi**, atur `connection_limit` Prisma dan gunakan **PgBouncer** mode transaction saat pod bertambah.
- **Jangan keliru soal Cloud SQL Auth Proxy:** seperti dicatat di [Modul 46 · Cloud Deployment NestJS](../../03-nestjs/bagian-5-devops/46-cloud-deployment-dan-operasi-production/README.md), **Cloud SQL Auth Proxy bukan connection pooler**—ia hanya terowongan TLS/IAM. Jika 40 container Cloud Run membuka masing-masing 10 koneksi lewat Auth Proxy, database tetap menerima 400 koneksi fisik.

### 4.2 Contoh berdampingan: backpressure dan batas pool

Menghadapi lonjakan trafik tanpa batas konkurensi (*unbounded concurrency*) adalah resep pasti untuk kehabisan pool koneksi dan timeout berantai. Di bawah ini adalah pola pembatasan pool dan [backpressure](../../05-lampiran/glosarium.md#backpressure) di ketiga framework.

```csharp
// Contoh pola produksi — bukan kutipan file langsung
// File: src/MiniErp.Inventory/Resilience/StockReservationGate.cs
namespace MiniErp.Inventory.Resilience;

public sealed class StockReservationGate(int maxConcurrent)
{
    private readonly SemaphoreSlim _semaphore = new(maxConcurrent, maxConcurrent);

    public async Task<T> ExecuteAsync<T>(
        Func<CancellationToken, Task<T>> action,
        TimeSpan waitTimeout,
        CancellationToken cancellationToken)
    {
        // Gagal cepat (fail-fast) bila antrean penuh daripada menahan thread/memori tanpa batas.
        var acquired = await _semaphore.WaitAsync(waitTimeout, cancellationToken);
        if (!acquired)
        {
            throw new TimeoutException("Antrean reservasi stok sedang penuh.");
        }

        try
        {
            return await action(cancellationToken);
        }
        finally
        {
            _semaphore.Release();
        }
    }
}
```

```java
// Contoh pola produksi — bukan kutipan file langsung
// File: src/main/resources/application-perf.properties
# Aktifkan Virtual Threads di Spring Boot 4.2 (Java 25)
spring.threads.virtual.enabled=true

# Batasi HikariCP agar horizontal scaling tidak membanjiri PostgreSQL
spring.datasource.hikari.maximum-pool-size=15
spring.datasource.hikari.minimum-idle=5
spring.datasource.hikari.connection-timeout=3000
spring.datasource.hikari.leak-detection-threshold=2000

# Catatan: tetap pasang Semaphore / bulkhead pada pemanggilan BI-FAST atau fraud engine
# karena ribuan Virtual Thread dapat menghabiskan pool downstream dalam hitungan detik.
```

```typescript
// Contoh pola produksi — bukan kutipan file langsung
// File: src/common/concurrency/bounded-queue.gate.ts
import { ServiceUnavailableException } from '@nestjs/common';

export class BoundedQueueGate {
  private active = 0;

  constructor(private readonly maxConcurrent: number) {}

  async run<T>(task: () => Promise<T>): Promise<T> {
    if (this.active >= this.maxConcurrent) {
      // Tolak cepat dengan HTTP 503 agar memori proses dan event loop tetap stabil.
      throw new ServiceUnavailableException('Sistem sedang sibuk, silakan coba beberapa saat lagi.');
    }

    this.active += 1;
    try {
      return await task();
    } finally {
      this.active -= 1;
    }
  }
}
```

### 4.3 Peta mode kegagalan: apa yang patah saat beban naik 50 → 200 → 1.000 konkuren

| Gejala di Beban Tinggi | ASP.NET Core 10 (PT Jati Rekaan) | Spring Boot 4.2 (Bank Kenari) | NestJS 12 (AntreRapi) |
|---|---|---|---|
| **CPU rendah, latency naik tajam** | Thread pool starvation akibat panggilan sinkron `.Result`/`.Wait()` atau SQL pool penuh | [HikariCP](../../05-lampiran/glosarium.md#hikaricp) habis (`SQLTransientConnectionException`) saat ribuan Virtual Thread menunggu koneksi DB | Pool Prisma/PgBouncer habis, antrean I/O menunggu DB lock, atau starvation 4 thread libuv akibat `scrypt`/`zlib`/`dns.lookup` |
| **CPU 100%, `p99` melampaui SLA** | Alokasi string/JSON besar memicu Server GC Gen-2 pause berulang | G1GC `Humongous Allocation` atau `Pause Full` karena laporan/array raksasa | Nested loop `O(N * M)` atau `JSON.stringify` payload besar memblokir satu-satunya main thread V8 |
| **Memori naik bertahap (gigi gergaji)** | Cache singleton tanpa batas atau event handler tidak dilepas | `Map` singleton tanpa eviksi (Old Gen naik terus hingga `OOMKilled`) | `new Map()` tenant tanpa batas LRU, listener bocor, atau buffer CSV ditampung penuh di memori |
| **Kontensi baris database panas** | Lock escalation / deadlock pada baris stok SKU yang sering di-scan | Hot Account (`J-21`): 30 TPS kredit paralel antre pada `SELECT ... FOR UPDATE` satu rekening | Double-booking / lock contention pada slot jadwal populer tanpa constraint atau retry terukur |
| **Alat diagnostik utama** | `dotnet-counters`, `dotnet-trace`, `dotnet-dump`, BenchmarkDotNet | `jcmd`, JDK Flight Recorder (JFR), `async-profiler`, Eclipse MAT | `monitorEventLoopDelay()`, `node --cpu-prof`, Clinic.js, `v8.writeHeapSnapshot()` |

Untuk pendalaman strategi khusus masing-masing track—termasuk pencegahan N+1 query dan indexing—lanjutkan ke [M24 Performa Query .NET](../../01-aspnet-core/bagian-2-fondasi-framework/24-data-access-relasi-dan-performa-query/README.md), [M24 Performa Query Spring Boot](../../02-spring-boot/bagian-2-fondasi-framework/24-data-access-relasi-dan-performa-query/README.md), [M24 Performa Query NestJS](../../03-nestjs/bagian-2-fondasi-framework/24-data-access-relasi-dan-performa-query/README.md), serta tiga modul [M41 Performance .NET](../../01-aspnet-core/bagian-4-arsitektur/41-performance-dan-scalability/README.md), [M41 Performance Spring Boot](../../02-spring-boot/bagian-4-arsitektur/41-performance-dan-scalability/README.md), dan [M41 Performance NestJS](../../03-nestjs/bagian-4-arsitektur/41-performance-dan-scalability/README.md).

> [!IMPORTANT]
> **Di production:** Jangan menyamakan optimasi micro-benchmark dengan kebutuhan kapasitas bisnis. Pada mayoritas sistem backend enterprise di Indonesia (ERP manufaktur, core banking, SaaS B2B), bottleneck pertama hampir selalu terletak pada SQL query tanpa index, N+1 query, lock contention baris panas, atau ketiadaan connection pooler di depan database—bukan pada selisih mikrodetik serializer HTTP. Optimalkan database dan alur I/O terlebih dahulu sebelum mengejar Native AOT atau GraalVM Native Image yang menambah kerumitan build dan operasional.

---

## 5. Skrip benchmark mandiri (k6 + PowerShell) dan template evaluasi

Bagian ini menyediakan alat uji lokal yang dapat langsung Anda jalankan di Windows/PowerShell terhadap build release ketiga aplikasi capstone (atau layanan minimal yang sepadan di masing-masing stack). Skrip k6 mendukung pemilihan skenario (`health`, `compute`, atau `transactional`) serta dua mode executor: `stages` untuk mencari titik jenuh dan `arrival` (`constant-arrival-rate`) untuk menghindari *coordinated omission*.

### 5.1 Skrip k6 multi-skenario (`benchmark-compare.js`)

Simpan kode berikut sebagai `benchmark-compare.js` di folder scratch lokal Anda. Untuk skenario `transactional`, sesuaikan `TARGET_PATH` dan body JSON agar cocok dengan endpoint `POST` yang benar-benar ada pada service yang sedang diuji.

```javascript
// Contoh pola produksi — bukan kutipan file langsung
// File: benchmark-compare.js
import http from 'k6/http';
import { check } from 'k6';

const scenarioMode = __ENV.MODE || 'stages'; // 'stages' atau 'arrival'
const endpointType = __ENV.SCENARIO || 'health'; // 'health' | 'compute' | 'transactional'
const baseUrl = __ENV.TARGET_URL || 'http://localhost:8080';
const targetPath = __ENV.TARGET_PATH || '/health/ready';
const authToken = __ENV.AUTH_TOKEN || '';

export const options = {
  scenarios:
    scenarioMode === 'arrival'
      ? {
          open_model: {
            executor: 'constant-arrival-rate',
            rate: Number(__ENV.TARGET_RPS || 150),
            timeUnit: '1s',
            duration: '60s',
            preAllocatedVUs: 50,
            maxVUs: 300,
          },
        }
      : {
          closed_model: {
            executor: 'ramping-vus',
            stages: [
              { duration: '20s', target: 50 },  // warm-up JIT & connection pool
              { duration: '60s', target: 100 }, // steady-state measurement
              { duration: '15s', target: 200 }, // uji tekanan awal
              { duration: '10s', target: 0 },
            ],
          },
        },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<200', 'p(99)<400'],
  },
};

export default function () {
  const headers = { 'Content-Type': 'application/json' };
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  let res;
  if (endpointType === 'transactional') {
    const payload = JSON.stringify({
      // Ganti field berikut sesuai kontrak DTO endpoint POST yang Anda uji.
      referenceKey: `bench-${__VU}-${__ITER}`,
      note: 'Pengujian beban lokal',
    });
    res = http.post(`${baseUrl}${targetPath}`, payload, { headers });
    check(res, {
      'status is 2xx': (r) => r.status >= 200 && r.status < 300,
    });
  } else {
    res = http.get(`${baseUrl}${targetPath}`, { headers });
    check(res, {
      'status is 200': (r) => r.status === 200,
    });
  }
}
```

### 5.2 Harness PowerShell untuk mengukur cold start, RSS, dan k6

Jalankan skrip PowerShell berikut secara **berurutan untuk satu runtime pada satu waktu**. Hentikan proses server sebelumnya sebelum beralih ke runtime berikutnya agar hasil pengukuran CPU dan RSS tidak saling mengotori.

```powershell
# 1. Atur target service yang sedang dijalankan dalam mode Release/Production
$env:TARGET_URL = "http://localhost:8080"
$env:TARGET_PATH = "/health/ready"
$env:SCENARIO = "health"
$env:MODE = "stages"

# 2. Ukur cold start (jalankan tepat setelah perintah start service di terminal lain)
$sw = [System.Diagnostics.Stopwatch]::StartNew()
while ($true) {
    try {
        $resp = Invoke-WebRequest -Uri "$env:TARGET_URL$env:TARGET_PATH" -TimeoutSec 2 -UseBasicParsing
        if ($resp.StatusCode -eq 200) { break }
    } catch { Start-Sleep -Milliseconds 100 }
}
$sw.Stop()
Write-Host "Cold start hingga HTTP 200: $($sw.ElapsedMilliseconds) ms"

# 3. Catat Idle RSS sebelum beban masuk
Get-Process dotnet, java, node -ErrorAction SilentlyContinue |
    Select-Object ProcessName, Id, @{Name='Idle_RSS_MB';Expression={[math]::Round($_.WorkingSet64 / 1MB, 1)}}

# 4. Jalankan beban k6
k6 run benchmark-compare.js

# 5. Catat Peak/Post-Load RSS tepat setelah uji beban selesai
Get-Process dotnet, java, node -ErrorAction SilentlyContinue |
    Select-Object ProcessName, Id, @{Name='PostLoad_RSS_MB';Expression={[math]::Round($_.WorkingSet64 / 1MB, 1)}}
```

Saat memverifikasi hasil tersebut, Anda dapat menambahkan observasi singkat menggunakan perkakas resmi tiap runtime:

```powershell
# .NET 10: pantau GC heap, Gen 0/1/2, dan ThreadPool Queue Length secara live
dotnet-counters monitor --process-id <PID> System.Runtime Microsoft.AspNetCore.Hosting

# Java 25: rekam profil Flight Recorder selama 60 detik atau cetak ringkasan heap
jcmd <PID> JFR.start duration=60s filename=bank-bench.jfr
jcmd <PID> GC.heap_info

# Node.js 26: jalankan aplikasi dengan profiling CPU untuk menemukan fungsi blocking
node --cpu-prof dist/main.js
```

### 5.3 Template scorecard perbandingan pribadi

Gunakan tabel kosong berikut untuk mencatat hasil eksperimen Anda sendiri. Jangan mencampur hasil pengujian dari hardware, versi driver database, atau konfigurasi level logging yang berbeda ke dalam satu tabel perbandingan.

| Metrik Pengukuran | ASP.NET Core 10 (JIT) | ASP.NET Core 10 (AOT) | Spring Boot 4.2 (JVM) | Spring Boot 4.2 (AOT/CDS) | NestJS 12 (Express) | NestJS 12 (Fastify) |
|---|---|---|---|---|---|---|
| **Ukuran Container Image (MB)** | - | - | - | - | - | - |
| **Cold Start ke `/health/ready` (ms)** | - | - | - | - | - | - |
| **Idle RSS (MB)** | - | - | - | - | - | - |
| **Peak / Post-Load RSS (MB)** | - | - | - | - | - | - |
| **Throughput Skenario B (RPS)** | - | - | - | - | - | - |
| **Latency `p50` / `p95` / `p99` (ms)** | - | - | - | - | - | - |
| **Error Rate (%)** | - | - | - | - | - | - |

---

## Latihan analisis

1. **Dasar — Pengukuran Cold Start, Image Size, dan RSS:** Jalankan minimal dua aplikasi dalam mode Release/Production secara bergantian dari [M42 Containerization .NET](../../01-aspnet-core/bagian-5-devops/42-containerization-dan-local-development/README.md), [M42 Containerization Spring Boot](../../02-spring-boot/bagian-5-devops/42-containerization-dan-local-development/README.md), dan [M42 Containerization NestJS](../../03-nestjs/bagian-5-devops/42-containerization-dan-local-development/README.md) (atau build container lokal Anda). Ukur ukuran image akhir, waktu cold start hingga `/health/ready` mengembalikan HTTP `200`, serta Idle RSS.
   - *Kriteria selesai:* Anda memiliki catatan angka lengkap (spesifikasi CPU/RAM host, perintah build/run, ukuran image MB, cold start ms, dan Idle RSS MB) untuk minimal dua stack yang dijalankan secara terpisah tanpa saling berebut CPU.

2. **Menengah — Efek Warm-up dan Perbandingan Express vs Fastify / G1GC vs ZGC:** Jalankan skrip `benchmark-compare.js` pada mode `stages` untuk satu endpoint JSON (`SCENARIO=compute`). Bandingkan `p95` dan `p99` selama 10 detik pertama (cold) dibanding 60 detik steady-state (warm). Di NestJS, ulangi uji setelah beralih dari Express ke `@nestjs/platform-fastify`; atau di Spring Boot, ulangi dengan flag `-XX:+UseZGC`; atau di ASP.NET Core, bandingkan build Release biasa terhadap `PublishAot=true`.
   - *Kriteria selesai:* Tersedia dua laporan ringkasan k6 sebelum dan sesudah perubahan yang menunjukkan persentase selisih `p95`, `p99`, RPS, dan Post-Load RSS beserta penjelasan singkat mengapa perubahan tersebut terjadi.

3. **Menengah — Deteksi Coordinated Omission dengan `constant-arrival-rate`:** Ubah environment variable `$env:MODE = "arrival"` dan naikkan `$env:TARGET_RPS` secara bertahap hingga `p99` melewati 400 ms atau `dropped_iterations` muncul. Bandingkan hasil `p99` mode `arrival` terhadap mode `stages` pada beban RPS rata-rata yang setara.
   - *Kriteria selesai:* Anda berhasil menemukan titik jenuh (saturation point) layanan, mencatat nilai `dropped_iterations`, dan menjelaskan dengan bukti angka mengapa closed model VU dapat menutupi lonjakan latensi antrean.

4. **Tantangan — Audit Bottleneck Database Pool & Observability:** Jalankan `SCENARIO=transactional` terhadap PostgreSQL lokal dengan batas pool sengaja dikecilkan menjadi `5` koneksi sementara k6 menembak 100 VU. Amati perubahan error rate, CPU aplikasi, dan tail latency menggunakan alat diagnostik runtime (`dotnet-counters`, `jcmd`/JFR, atau `monitorEventLoopDelay()`). Jika proyek sudah memakai OpenTelemetry ([M44 .NET](../../01-aspnet-core/bagian-5-devops/44-observability/README.md), [M44 Spring Boot](../../02-spring-boot/bagian-5-devops/44-observability/README.md), atau [M44 NestJS](../../03-nestjs/bagian-5-devops/44-observability/README.md)), bandingkan pula overhead latency saat console logging per-request aktif dibanding dimatikan.
   - *Kriteria selesai:* Anda menghasilkan laporan akar masalah (minimal 1 halaman markdown) yang membedakan gejala kehabisan pool koneksi dari bottleneck CPU/GC, menyertakan rekomendasi angka pool aman untuk deployment 6 replika, serta menyebutkan apakah pooler tambahan seperti PgBouncer diperlukan.

---

## Ringkasan

- **Benchmark yang jujur menuntut disiplin eksperimen:** gunakan build Release/Production, matikan console I/O logging per-request, pisahkan fase warm-up JIT dan pool koneksi, uji satu stack pada satu waktu, dan laporkan `p50`/`p95`/`p99`, error rate, cold start, serta RSS.
- **Model beban terbuka mencegah ilusi performa:** executor `constant-arrival-rate` di k6 membantu mendeteksi *coordinated omission* yang kerap menyembunyikan antrean `p99` pada pengujian VU tertutup.
- **RSS container selalu melampaui heap bahasa:** sisakan headroom 25–30% dari limit cgroup Kubernetes untuk memori non-heap (Metaspace/Code Cache/Direct Memory di Java 25, buffer Kestrel dan metadata runtime di .NET 10, serta `external`/`arrayBuffers` dan thread pool libuv di Node.js 26).
- **Profil dasar ketiga runtime memiliki kompromi jelas:** ASP.NET Core 10 unggul pada kombinasi throughput Kestrel, RSS rendah, dan Native AOT; Spring Boot 4.2 kuat pada stabilitas steady-state Virtual Threads dan dapat memangkas startup lewat AOT Cache/AppCDS atau GraalVM; NestJS 12 ringan di idle RSS dan cepat dengan Fastify/`NodeAdapter`, tetapi rentan terhadap pemblokiran satu event loop pada beban CPU-bound.
- **Database dan batas pool menentukan nasib di jam sibuk:** pada mayoritas sistem enterprise seperti **PT Jati Rekaan Furnitama**, **Bank Kenari**, dan **AntreRapi**, tail latency berakar dari N+1 query, index hilang, lock contention, atau pool starvation—bukan dari kecepatan serializer HTTP.
- **Perhatikan fakta operasional arsitektur:** CORS hanya ditegakkan oleh browser, **Cloud SQL Auth Proxy bukan connection pooler**, dan angka throughput adapter `InMemory*` di lab offline tidak boleh diekstrapolasi langsung ke driver production nyata (`pg`, `ioredis`, `@nats-io/jetstream`).

---

## Referensi resmi

- [Performance best practices in ASP.NET Core (Microsoft Learn)](https://learn.microsoft.com/en-us/aspnet/core/performance/performance-best-practices)
- [ASP.NET Core support for Native AOT (Microsoft Learn)](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/native-aot)
- [Diagnostics tools for .NET — `dotnet-counters`, `dotnet-trace`, `dotnet-dump` (Microsoft Learn)](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/tools-overview)
- [Oracle Java 25 — Garbage Collection Tuning Guide (G1 & ZGC)](https://docs.oracle.com/en/java/javase/25/gctuning/introduction-garbage-collection-tuning.html)
- [OpenJDK JEP 491 — Synchronize Virtual Threads without Pinning](https://openjdk.org/jeps/491)
- [OpenJDK JEP 483 — Ahead-of-Time Class Loading & Linking (AOT Cache)](https://openjdk.org/jeps/483)
- [Spring Boot Reference Documentation — Virtual Threads](https://docs.spring.io/spring-boot/reference/features/spring-application.html#features.spring-application.virtual-threads)
- [NestJS Documentation — Performance (Fastify Adapter)](https://docs.nestjs.com/techniques/performance)
- [Node.js Documentation — Don't Block the Event Loop](https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop)
- [Node.js Documentation — Performance Measurement APIs (`monitorEventLoopDelay`)](https://nodejs.org/api/perf_hooks.html)
- [Prisma Documentation — Connection Management](https://www.prisma.io/docs/orm/prisma-client/setup-and-configuration/databases-connections/connection-management)
- [PgBouncer Documentation — Usage & Pooling Modes](https://www.pgbouncer.org/usage.html)
- [Grafana k6 Documentation — Thresholds & Arrival-Rate Executors](https://grafana.com/docs/k6/latest/)

---

← [P07 · Security & testing](../P07-security-dan-testing/README.md) · [Perbandingan](../README.md) · [Silabus](../../SILABUS.md) · [P09 · Kapan memilih yang mana](../P09-kapan-memilih-yang-mana/README.md) →
