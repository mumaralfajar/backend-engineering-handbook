# Modul 51 — Reactive dengan WebFlux & R2DBC di Spring Boot

<!-- Prasyarat & target belajar -->
> **Prasyarat:** [Modul 50 — Spring Batch Lanjutan](../50-spring-batch-lanjutan/README.md) · **Target:** Memahami [Reactive Programming](../../../05-lampiran/glosarium.md#reactive-programming) (Project Reactor `Mono`, `Flux`, dan [Backpressure](../../../05-lampiran/glosarium.md#backpressure)), arsitektur non-blocking Spring WebFlux dan R2DBC, serta mengevaluasi kapan reactive masih relevan dibanding Spring MVC + [Virtual Threads](../../../05-lampiran/glosarium.md#virtual-threads).

---

## Reactor, WebFlux, R2DBC, & Era Virtual Threads

Spring WebFlux berjalan di atas event loop Netty dengan jumlah thread sedikit (biasanya setara jumlah core CPU) dan mengandalkan **non-blocking I/O** penuh dari controller hingga driver database (R2DBC):

1. **`Mono` & `Flux`:** `Mono<T>` memodelkan 0..1 nilai asynchronous, sedangkan `Flux<T>` memodelkan aliran 0..N elemen.
2. **Backpressure (`request(n)`):** Subscriber menentukan jumlah item yang sanggup ia terima lewat `Subscription.request(n)`, sehingga producer yang cepat tidak membanjiri memori consumer yang lambat.
3. **WebFlux + R2DBC vs MVC + Virtual Threads (Java 21–25):**
   - **Pilih Spring MVC + Virtual Threads:** Untuk mayoritas layanan transaksi Core Banking, CRUD JPA/JDBC, dan alur bisnis sekuensial karena kode jauh lebih mudah dibaca, di-debug, dan kompatibel dengan library JDBC/JPA.
   - **Pilih WebFlux + R2DBC:** Untuk API gateway bertrafik tinggi, streaming/SSE dengan puluhan ribu koneksi simultan, atau pipeline event dengan kebutuhan backpressure eksplisit.

```mermaid
flowchart LR
    SUB["Subscriber Lambat"] -->|"request(n = 2)"| PUB["Publisher (Flux / R2DBC)"]
    PUB -->|"kirim maksimal 2 item"| SUB
    DEC["Pilih Stack"] -->|CRUD & Transaksi JPA| VT["Spring MVC + Virtual Threads"]
    DEC -->|Streaming & Proxy Ribuan Koneksi| WF["Spring WebFlux + R2DBC"]
```

---

## Risiko Blocking di Event Loop Netty

- Memanggil operasi blocking seperti `Thread.sleep()`, `.block()`, atau driver JDBC klasik di dalam thread event-loop Netty akan menghentikan seluruh request lain yang berbagi thread yang sama.
- Jika memang terpaksa memanggil library blocking dari pipeline Reactor, pindahkan ke `Schedulers.boundedElastic()`—atau pertimbangkan ulang apakah Spring MVC + Virtual Threads lebih tepat.

> [!IMPORTANT]
> **Di production:** Jangan mencampur Spring Data JPA (JDBC blocking) ke dalam endpoint WebFlux tanpa isolasi scheduler; gunakan R2DBC untuk akses SQL non-blocking atau pertahankan Spring MVC + Virtual Threads.

> [!WARNING]
> **Jebakan:** Memanggil `.block()` di tengah operator `flatMap` pada thread Netty (`reactor-http-nio-*`) dapat memicu `IllegalStateException` dari BlockHound atau membuat latensi ekor (tail latency) melonjak drastis.

---

## Contoh Kode & Uji Lokal

Proyek [kode/bank-reactive](kode/bank-reactive/src/main/java/com/example/belajar/ReactiveAdvisoryService.java) memodelkan konsep inti reactive:
- [ReactiveAdvisoryService.java](kode/bank-reactive/src/main/java/com/example/belajar/ReactiveAdvisoryService.java) & [ReactiveController.java](kode/bank-reactive/src/main/java/com/example/belajar/ReactiveController.java): Simulator demand backpressure `request(n)`, detektor anti-pattern blocking call di event loop Netty, fallback pipeline `onErrorResume`, serta advisor pemilihan stack WebFlux+R2DBC vs MVC+Virtual Threads.

Jalankan pengujian modul ini di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

---

## Hubungan ke Capstone Bank Kenari

Pada [Capstone Mini Core Banking](../../capstone-core-banking/README.md), modul ini mendukung bagian opsional M5 untuk membandingkan satu endpoint read-only (misalnya inquiry mutasi/streaming) yang diimplementasikan ulang dengan pola reactive/non-blocking terhadap Spring MVC + Virtual Threads.

---

## Latihan Mandiri

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/`, lalu jalankan dengan `java -ea <NamaFile>.java`:

1. **Latihan 1 — Backpressure Demand Buffer:** Kirim maksimal `n` item sesuai permintaan `request(n)` subscriber dan tahan sisanya di buffer. (Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md))
2. **Latihan 2 — Blocking Call Detector:** Tolak pemanggilan operasi blocking (`.block()` / JDBC) ketika berjalan di thread event-loop Netty. (Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md))
3. **Latihan 3 — WebFlux vs Virtual Thread Advisor:** Rekomendasikan `WEBFLUX_R2DBC` untuk streaming/proxy ber-backpressure dan `MVC_VIRTUAL_THREADS` untuk transaksi CRUD JPA. (Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md))
4. **Latihan 4 — Reactive Pipeline Error Fallback:** Terapkan pola `onErrorResume` untuk mengembalikan nilai fallback aman saat upstream gagal. (Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md))

---

## Checkpoint Capstone

- [x] Mekanisme backpressure demand, deteksi blocking call di event loop, dan kriteria pemilihan WebFlux vs Virtual Threads siap diterapkan pada [Capstone Mini Core Banking M5](../../capstone-core-banking/README.md).

---

← [50 · Spring Batch lanjutan](../50-spring-batch-lanjutan/README.md) · [Bagian VII](../README.md) · [Silabus](../../../SILABUS.md) · [52 · JVM internals & troubleshooting production](../52-jvm-internals-dan-troubleshooting-production/README.md) →
