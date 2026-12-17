# Modul 52 — JVM Internals & Troubleshooting Production

<!-- Prasyarat & target belajar -->
> **Prasyarat:** [Modul 51 — Reactive dengan WebFlux & R2DBC](../51-reactive-webflux-dan-r2dbc/README.md) · **Target:** Memahami area memori [JVM](../../../05-lampiran/glosarium.md#jvm) ([Heap](../../../05-lampiran/glosarium.md#heap), Metaspace, Stack, Direct Memory) dan class loading, membaca log [Garbage Collection](../../../05-lampiran/glosarium.md#garbage-collection), menganalisis [Heap Dump](../../../05-lampiran/glosarium.md#heap-dump) dan thread dump untuk menginvestigasi [Memory Leak](../../../05-lampiran/glosarium.md#memory-leak) serta CPU tinggi memakai `jcmd`, JFR, dan Eclipse MAT.

---

## Memory Area JVM, GC Log, & Heap/Thread Dump

Saat aplikasi Core Banking mengalami lonjakan latensi atau `OutOfMemoryError` di production, diagnostik dimulai dari memahami peta memori JVM:

1. **Memory Area:**
   - **Heap (Young & Old Generation):** Tempat alokasi objek Java; dikelola GC (G1GC default atau Generational ZGC di JDK 25 untuk pause sub-milidetik).
   - **Metaspace:** Menyimpan metadata class yang di-load (native memory).
   - **Thread Stack & Direct Memory:** Stack per thread dan buffer I/O native (`ByteBuffer.allocateDirect`).
2. **GC Log (`-Xlog:gc*:file=gc.log:time,uptime,level,tags`):** Pantau frekuensi Full GC dan pause p99. Pause > 200 ms pada G1GC menandakan heap hampir penuh atau alokasi objek sementara terlalu besar.
3. **Tools Diagnostik (`jcmd`, JFR, Eclipse MAT):**
   - `jcmd <pid> GC.heap_dump /tmp/heap.hprof` → buka di **Eclipse MAT** untuk melihat *Dominator Tree* dan *Retained Heap*.
   - `jcmd <pid> Thread.print` → cek deadlock atau thread `BLOCKED` saat load test.
   - `jcmd <pid> JFR.start duration=60s filename=/tmp/rec.jfr` → profil CPU hotspot, alokasi, dan virtual thread pinning dengan overhead < 1%.

```mermaid
flowchart LR
    SYM["Gejala: OOM / CPU Tinggi / Latensi"] --> CMD["jcmd PID"]
    CMD -->|Memory naik terus| HD["GC.heap_dump -> Eclipse MAT"]
    CMD -->|Thread macet / deadlock| TD["Thread.print"]
    CMD -->|CPU spike / pinning| JFR["JFR.start -> JDK Mission Control"]
```

---

## Investigasi Memory Leak & Kesalahan Operasional Container

- **Bounded Cache vs Unbounded Map:** Memory leak di Java hampir selalu berasal dari koleksi statis atau singleton (`ConcurrentHashMap` cache tanpa eviksi/TTL) yang terus menahan referensi objek hingga Old Generation penuh.
- **Batas Memori Container:** Di Kubernetes/Docker, set `-XX:MaxRAMPercentage=75.0` agar sisa RAM 25% tersedia untuk Metaspace, thread stack, dan OS.

> [!IMPORTANT]
> **Di production:** Aktifkan JDK Flight Recorder (JFR) continuous recording atau siapkan skrip pengambilan thread dump dan heap dump di runbook sebelum insiden terjadi, bukan saat server sudah hang.

> [!WARNING]
> **Jebakan:** Menambahkan `-XX:+HeapDumpOnOutOfMemoryError` pada pod Kubernetes tanpa volume khusus (`emptyDir`/`PVC`) berukuran cukup dapat memenuhi root filesystem node dan membuat pod di-evict oleh kubelet sebelum file dump selesai ditulis.

---

## Contoh Kode & Uji Lokal

Proyek [kode/bank-jvm](kode/bank-jvm/src/main/java/com/example/belajar/JvmDiagnosticsService.java) memodelkan diagnostik JVM:
- [JvmDiagnosticsService.java](kode/bank-jvm/src/main/java/com/example/belajar/JvmDiagnosticsService.java) & [JvmDiagnosticsController.java](kode/bank-jvm/src/main/java/com/example/belajar/JvmDiagnosticsController.java): Pembaca `MemoryMXBean` & `ThreadMXBean.findDeadlockedThreads()`, penganalisis p99 pause GC, cache berkapasitas terbatas anti-leak, serta perencana perintah `jcmd`/`JFR`.

Jalankan pengujian modul ini di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

---

## Hubungan ke Capstone Bank Kenari

Pada [Capstone Mini Core Banking](../../capstone-core-banking/README.md), modul ini mewujudkan Acceptance Criteria M5 untuk review JVM (prosedur heap dump, thread dump, dan JFR saat load test di `docs/operations/`).

---

## Latihan Mandiri

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/`, lalu jalankan dengan `java -ea <NamaFile>.java`:

1. **Latihan 1 — GC Pause Analyzer:** Hitung p99 durasi pause GC dari daftar sampel dan tandai pelanggaran SLO > 200 ms. (Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md))
2. **Latihan 2 — Thread Dump Deadlock Scanner:** Deteksi siklus `WAITING_FOR` antar-thread pada graph lock sederhana. (Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md))
3. **Latihan 3 — Bounded Retained Cache:** Batasi entri cache dengan eviction agar tidak terjadi memory leak. (Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md))
4. **Latihan 4 — Jcmd Diagnostic Planner:** Pilih subcommand `jcmd` (`GC.heap_dump`, `Thread.print`, `JFR.start`) sesuai gejala insiden. (Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md))

---

## Checkpoint Capstone

- [x] Diagnostik `MemoryMXBean`/`ThreadMXBean`, analisis pause GC, dan prosedur `jcmd`/JFR siap didokumentasikan pada [Capstone Mini Core Banking M5](../../capstone-core-banking/README.md).

---

← [51 · Reactive dengan WebFlux & R2DBC](../51-reactive-webflux-dan-r2dbc/README.md) · [Bagian VII](../README.md) · [Silabus](../../../SILABUS.md) · [53 · Kotlin untuk developer Spring (opsional)](../53-kotlin-untuk-developer-spring/README.md) →
