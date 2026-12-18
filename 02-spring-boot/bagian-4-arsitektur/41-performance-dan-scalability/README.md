# Modul 41 — Performance & Scalability di Spring Boot

> **Track:** Spring Boot (Java) · **Bagian IV:** Arsitektur · **Level:** Lanjut · **Estimasi:** ±8 jam
>
> **Prasyarat:** [Modul 40 — GraphQL & Real-time](../40-graphql-dan-real-time/README.md), pemahaman [Virtual Threads](../../../05-lampiran/glosarium.md#virtual-threads), [Connection Pooling](../../../05-lampiran/glosarium.md#connection-pooling), dan target Non-Functional Requirements (NFR) [Capstone Core Banking](../../capstone-core-banking/README.md)

Di modul-modul sebelumnya, sistem perbankan **Bank Kenari (PT Bank Kenari Nusantara)** sudah memenuhi kebenaran fungsional: arsitektur hexagonal memisahkan domain dari adapter, Spring Modulith menjaga batas antar-modul, CQRS memisahkan jalur tulis dan baca, dan endpoint real-time mengalirkan mutasi ke nasabah. Namun di production, aplikasi yang benar secara fungsional tetap bisa gagal saat menghadapi lonjakan trafik gajian, promo QRIS merchant, atau batch settlement akhir hari.

Modul ini membahas bagaimana mengukur, mendiagnosis, dan mengoptimalkan [Scalability](../../../05-lampiran/glosarium.md#scalability) aplikasi Spring Boot 4 / Java 25 secara terukur. Anda akan mempelajari cara membaca profil JDK Flight Recorder (JFR) dan `async-profiler`, memilih Garbage Collector (G1 vs Generational ZGC), mengaktifkan [Virtual Threads](../../../05-lampiran/glosarium.md#virtual-threads) dengan [Backpressure](../../../05-lampiran/glosarium.md#backpressure), menghitung ukuran pool HikariCP secara presisi, mengevaluasi AOT Cache dan GraalVM Native Image, memitigasi bottleneck *Hot Account* (`J-21`), serta memverifikasi SLA menggunakan [Load Test](../../../05-lampiran/glosarium.md#load-test) k6 dan proyek simulasi lokal `bank-perf`.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Mendiagnosis bottleneck CPU, alokasi memori, lock contention, dan jeda Garbage Collector pada JVM Java 25 menggunakan JDK Flight Recorder (JFR) serta `async-profiler` sebelum melakukan optimasi kode.
2. Mengonfigurasi [Virtual Threads](../../../05-lampiran/glosarium.md#virtual-threads) di Spring Boot 4 (`spring.threads.virtual.enabled=true`) beserta mekanisme [Backpressure](../../../05-lampiran/glosarium.md#backpressure) agar terhindar dari thread pinning dan kehabisan koneksi downstream.
3. Menghitung ukuran [Connection Pooling](../../../05-lampiran/glosarium.md#connection-pooling) HikariCP yang optimal berdasarkan kapasitas CPU database serta batas keras 20 koneksi per instance pada target NFR Bank Kenari.
4. Membedakan trade-off waktu startup, footprint memori, dan peak throughput antara JVM standar, AOT Cache (Project Leyden / AppCDS), dan GraalVM Native Image.
5. Merancang mitigasi *Hot Account* (`J-21`) menggunakan pola sharded ledger dengan `ReentrantLock` untuk menjaga konsistensi saldo di bawah 30 TPS kredit paralel tanpa deadlock atau lost update.
6. Mengukur distribusi latency (`p50`, `p95`, `p99`) dan memverifikasi kepatuhan SLA melalui skenario [Load Test](../../../05-lampiran/glosarium.md#load-test) k6 serta unit/integration test di Spring Boot.

## Konsep

### Masalah yang diselesaikan

Tim backend **Bank Kenari (PT Bank Kenari Nusantara)** menghadapi lima masalah performa klasik ketika trafik transaksi meningkat dari pengujian fungsional ke skala production pada Milestone M3:

1. **Kelelahan Thread Pool (Thread Pool Exhaustion):** Pada model thread-per-request tradisional dengan platform thread Tomcat (default 200 thread), setiap request yang memanggil PostgreSQL atau layanan eksternal seperti BI-FAST dan fraud engine menahan satu OS thread selama puluhan hingga ratusan milidetik. Ketika terjadi perlambatan di salah satu layanan eksternal, seluruh 200 thread terblokir menunggu I/O sehingga request inquiry ringan pun ikut timeout.
2. **Pool Starvation akibat Concurrency Tanpa Batas:** Mengaktifkan Virtual Threads membuat aplikasi mampu menampung ribuan request konkuren sekaligus. Namun jika ribuan virtual thread tersebut langsung berebut koneksi database atau memanggil API eksternal tanpa pembatas, pool HikariCP langsung kehabisan koneksi dan memicu `SQLTransientConnectionException` dalam hitungan detik.
3. **Tail Latency Tidak Terprediksi:** Rata-rata waktu respons terlihat aman di 25 ms, tetapi pada persentil ke-99 (`p99`), sebagian nasabah mengalami jeda di atas 800 ms akibat pause Garbage Collector *stop-the-world* atau antrean lock yang tidak pernah terdeteksi karena tim hanya memantau metrik rata-rata.
4. **Kontensi Hot Account (`J-21`):** Saat promo merchant besar berlangsung, satu rekening penampungan merchant menerima 30 TPS kredit secara paralel. Jika setiap transaksi melakukan `SELECT ... FOR UPDATE` pada baris rekening yang sama di database, transaksi mengantre secara serial, latency melonjak melewati batas 300 ms, dan koneksi database tertahan terlalu lama.
5. **Cold Start saat Autoscaling:** Ketika Kubernetes menambah pod baru untuk merespons lonjakan beban mendadak, aplikasi Spring Boot standar membutuhkan beberapa detik untuk inisialisasi classloading, bean wiring, dan warm-up JIT sebelum siap melayani trafik penuh.

> [!NOTE]
> Proyek simulasi di folder [`kode/bank-perf/`](kode/README.md) adalah **lab simulasi in-memory offline**. Di dalamnya, operasi I/O database dimodelkan dengan `Thread.sleep(2)`, kontensi rekening merchant dimodelkan dengan array `BigDecimal[]` dan `ReentrantLock[]`, dan perhitungan persentil dilakukan di memori tanpa memerlukan cluster PostgreSQL atau server k6 terpisah. Di lingkungan production terdistribusi, Virtual Threads berinteraksi dengan driver JDBC/socket nyata, HikariCP mengelola koneksi TCP ke PostgreSQL, sharded sub-account disimpan sebagai baris/tabel terpisah di database, dan beban trafik ditembakkan oleh runner k6 dari mesin terpisah melewati jaringan.

### Mengukur dulu sebelum optimasi: JFR, async-profiler, dan GC

Mengoptimalkan kode berdasarkan tebakan hampir selalu membuang waktu engineering di bagian yang bukan bottleneck. Sesuai Hukum Amdahl, mempercepat komponen yang hanya menyumbang 5% waktu eksekusi tidak akan berdampak signifikan pada latency akhir. Karena itu, aturan pertama di Bank Kenari adalah **ukur dan profil dulu di bawah beban realistis**.

Pada JVM Java 25, terdapat dua alat profiling utama yang saling melengkapi:

- **JDK Flight Recorder (JFR) & JDK Mission Control (JMC):** JFR terintegrasi langsung ke dalam HotSpot JVM dengan overhead sangat rendah (umumnya di bawah 1%), sehingga aman dijalankan langsung di production saat menyelidiki insiden. Melalui `jcmd`, Anda dapat merekam event alokasi objek, *lock contention* (`jdk.JavaMonitorEnter`), jeda GC, hingga event khusus Virtual Threads seperti `jdk.VirtualThreadPinned`.

```powershell
# Memulai rekaman JFR selama 60 detik pada proses Java dengan PID tertentu
jcmd <pid> JFR.start name=bank-kenari-m3 settings=profile duration=60s filename=docs/performance/recording.jfr
```

- **async-profiler:** Berbeda dari profiler sampling berbasis safepoint yang sering mengalami *safepoint bias* (hanya mengambil sampel thread saat JVM berhenti di safepoint), `async-profiler` memanfaatkan `perf_events` dan API internal JVM untuk menghasilkan *flame graph* CPU maupun alokasi memori hingga ke level native frame secara akurat. Flame graph memudahkan Anda melihat tumpukan pemanggilan method yang paling lebar (paling banyak memakan waktu CPU atau alokasi heap).

Setelah profil menunjukkan apakah bottleneck berasal dari CPU, I/O, atau memori, langkah berikutnya adalah memeriksa perilaku **Garbage Collector (GC)**. Di Java 25, dua pilihan utama untuk layanan backend Spring Boot adalah:

| Aspek | G1 GC (`-XX:+UseG1GC`, default) | Generational ZGC (`-XX:+UseZGC`) |
|---|---|---|
| Fokus desain | Keseimbangan throughput tinggi dan jeda terkontrol | Tail latency sangat rendah (sub-milidetik) |
| Durasi jeda Stop-The-World | Puluhan milidetik (dapat disetel dengan `-XX:MaxGCPauseMillis`) | Umumnya di bawah 1 milidetik, nyaris konstan terhadap ukuran heap |
| Overhead CPU & memori | Lebih rendah; throughput maksimal lebih tinggi | Sedikit lebih tinggi karena load barrier dan pewarnaan pointer |
| Kapan dipilih di Bank Kenari | Layanan batch settlement, pelaporan, atau API dengan SLA longgar (heap 1–4 GB) | Layanan transfer intrabank dan inquiry yang sensitif terhadap `p99` |

Selain memilih GC, cara kita membaca metrik latency juga menentukan ketepatan diagnosis. Nilai rata-rata (mean) sangat mudah menipu karena ribuan request cepat menutupi puluhan request yang sangat lambat. Di perbankan, SLA selalu ditetapkan dalam **persentil**:

- **`p50` (median):** Pengalaman mayoritas nasabah dalam kondisi normal.
- **`p95`:** Batas atas latency untuk 95% request terbaik; target Bank Kenari untuk transfer intrabank 50 TPS adalah `p95 <= 150 ms`, sedangkan untuk inquiry 200 TPS adalah `p95 <= 50 ms`.
- **`p99`:** Indikator *tail latency* yang menangkap dampak antrean lock, GC pause, dan lonjakan I/O; target transfer intrabank Bank Kenari adalah `p99 <= 400 ms`.

Pada proyek `bank-perf`, method `percentile` di `PerfBenchmarkService` menghitung persentil dari daftar durasi yang sudah diurutkan menggunakan metode *nearest-rank*:

```java
// File: kode/bank-perf/src/main/java/com/example/belajar/perf/PerfBenchmarkService.java
    private static double percentile(List<Double> sorted, int p) {
        if (sorted.isEmpty()) {
            return 0.0;
        }
        int index = (int) Math.ceil((p / 100.0) * sorted.size()) - 1;
        return sorted.get(Math.max(0, Math.min(index, sorted.size() - 1)));
    }
```

### Virtual Threads, pinning, dan backpressure

Secara tradisional, setiap `java.lang.Thread` (platform thread) dipetakan 1:1 ke thread sistem operasi. Satu platform thread mencadangkan memori stack sekitar 1 MB dan proses *context switching*-nya dikelola kernel OS. Akibatnya, server Tomcat bawaan Spring Boot membatasi ukuran [Thread Pool](../../../05-lampiran/glosarium.md#thread-pool) default di angka **200 thread**. Jika 200 request datang bersamaan dan masing-masing menunggu respons database atau HTTP client selama 100 ms, request ke-201 harus mengantre meskipun penggunaan CPU server baru 10%.

[Virtual Threads](../../../05-lampiran/glosarium.md#virtual-threads) (stabil sejak Java 21 dan disempurnakan di Java 24–25) membalik arsitektur ini. Virtual thread adalah thread ringan yang dikelola oleh JVM, bukan OS. JVM memelihara sejumlah kecil platform thread pekerja (*carrier threads* di `ForkJoinPool`, biasanya sebanyak jumlah core CPU). Ketika sebuah virtual thread melakukan operasi blocking I/O (seperti menunggu query JDBC, `HttpClient`, atau `Thread.sleep`), JVM otomatis melepaskan (*unmount*) virtual thread tersebut dari carrier thread-nya sehingga carrier thread bebas mengeksekusi virtual thread lain.

Di Spring Boot 4, mengaktifkan Virtual Threads untuk Tomcat dan `@Async` task executor cukup dilakukan lewat satu baris konfigurasi:

```properties
spring.threads.virtual.enabled=true
```

Untuk pemrosesan batch atau paralelisme di dalam kode bisnis, Anda dapat menggunakan `Executors.newVirtualThreadPerTaskExecutor()` yang selalu membuat virtual thread baru per tugas tanpa perlu dikelola dalam pool berukuran tetap:

```java
// File: kode/bank-perf/src/main/java/com/example/belajar/perf/PerfBenchmarkService.java
    public BenchmarkSummary runVirtualThreadBenchmark(int taskCount) throws Exception {
        List<Long> durationsNs = Collections.synchronizedList(new ArrayList<>(taskCount));
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            List<Callable<Void>> tasks = new ArrayList<>(taskCount);
            for (int i = 0; i < taskCount; i++) {
                tasks.add(() -> {
                    long start = System.nanoTime();
                    Thread.sleep(2);
                    durationsNs.add(System.nanoTime() - start);
                    return null;
                });
            }
            List<Future<Void>> futures = executor.invokeAll(tasks);
            for (Future<Void> future : futures) {
                future.get();
            }
        }
        List<Double> sortedMs = durationsNs.stream()
                .map(ns -> ns / 1_000_000.0)
                .sorted()
                .toList();
        double p50 = percentile(sortedMs, 50);
        double p95 = percentile(sortedMs, 95);
        double p99 = percentile(sortedMs, 99);
        return new BenchmarkSummary(sortedMs.size(), p50, p95, p99, p95 <= 150.0);
    }
```

Meskipun sangat kuat untuk beban I/O-bound, Virtual Threads memiliki dua aturan kritis yang wajib dipahami:

1. **Waspadai Thread Pinning:** *Pinning* terjadi ketika sebuah virtual thread tidak bisa di-unmount dari carrier thread saat melakukan operasi blocking. Pada Java 21, blok `synchronized` yang membungkus operasi I/O menyebabkan pinning. Mulai **Java 24/25 (JEP 491)**, monitor `synchronized` sudah diperbaiki sehingga tidak lagi mem-pin virtual thread pada sebagian besar kasus. Namun, pemanggilan native code (JNI/FFI) di tengah operasi blocking tetap dapat memicu pinning. Sebagai konvensi yang konsisten dan aman di berbagai library, gunakan `ReentrantLock` untuk bagian kritis yang berpotensi menyentuh I/O atau durasi tunggu yang panjang, dan pantau event `jdk.VirtualThreadPinned` di JFR.
2. **Jangan pernah membuat pool Virtual Threads, tetapi selalu terapkan Backpressure:** Virtual thread tidak boleh di-pool karena pembuatannya sangat murah. Sebaliknya, **resource downstream** seperti koneksi database PostgreSQL, Redis, atau API pihak ketiga tetap memiliki kapasitas terbatas. Jika 5.000 virtual thread masuk bersamaan tanpa pembatas ([Backpressure](../../../05-lampiran/glosarium.md#backpressure)), semuanya akan membanjiri resource downstream pada saat yang sama. Gunakan `java.util.concurrent.Semaphore` atau pola bulkhead (misalnya Resilience4j) untuk membatasi jumlah akses konkuren ke resource tertentu.

```mermaid
flowchart LR
    VT["1000+ Virtual Threads (Request I/O)"] --> SEM["Semaphore / Bulkhead (Backpressure)"]
    SEM --> POOL["HikariCP Pool (Maks 20 Koneksi)"]
    POOL --> DB["PostgreSQL"]
```

### Sizing connection pool HikariCP

Salah satu kesalahpahaman paling berbahaya saat mengadopsi Virtual Threads adalah menaikkan `spring.datasource.hikari.maximum-pool-size` dari 10 atau 20 menjadi 200 atau 500 dengan alasan "agar semua virtual thread mendapat koneksi". Pendekatan ini justru menghancurkan performa database.

Database relasional seperti PostgreSQL hanya dapat mengeksekusi query secara paralel sebatas jumlah core CPU dan kapasitas I/O disk yang dimilikinya. Jika 200 koneksi aktif mengirim query secara bersamaan ke server database dengan 8 core CPU, database menghabiskan sebagian besar siklus CPU untuk *context switching* antar-proses PostgreSQL, perebutan lock buffer pool, dan antrean I/O disk—bukan menyelesaikan query.

Rumus klasik yang direkomendasikan oleh tim HikariCP dan PostgreSQL adalah:

$$\text{connections} = (\text{core\_count} \times 2) + \text{effective\_spindle\_count}$$

Untuk penyimpanan SSD modern, nilai `effective_spindle_count` umumnya cukup dihitung `1` atau `2`. Dengan 4–8 vCPU pada node database standar, jumlah koneksi optimal per instance aplikasi berada di kisaran 10–20 koneksi. Pada standar NFR Bank Kenari, ukuran pool HikariCP per instance ditetapkan dengan batas keras maksimal **20 koneksi** (`maximum-pool-size <= 20`).

Di dalam `PerfBenchmarkService`, aturan ini dirangkum dalam `recommendHikariPool`:

```java
// File: kode/bank-perf/src/main/java/com/example/belajar/perf/PerfBenchmarkService.java
    public HikariRecommendation recommendHikariPool(int cpuCores) {
        int raw = Math.max(4, cpuCores * 2 + 2);
        int capped = Math.min(raw, 20);
        return new HikariRecommendation(cpuCores, capped, 20);
    }
```

Selain `maximum-pool-size`, perhatikan empat parameter HikariCP berikut di `application.yml` production:

- **`minimum-idle`:** Di lingkungan dengan beban stabil, menyamakan `minimum-idle` dengan `maximum-pool-size` (default HikariCP) menghindari lonjakan pembuatan koneksi baru saat trafik naik mendadak.
- **`connection-timeout`:** Waktu tunggu maksimum thread saat meminta koneksi dari pool (default 30.000 ms terlalu lama untuk API sinkron). Untuk target SLA transfer `p95 <= 150 ms`, atur di kisaran `1000`–`3000` ms agar sistem gagal cepat (*fail fast*) ketika terjadi saturasi, bukan menumpuk antrean hingga timeout HTTP gateway.
- **`max-lifetime`:** Harus sedikit lebih pendek (misalnya 30 menit / `1800000` ms) daripada batas timeout koneksi di sisi PostgreSQL/firewall/load balancer agar pool tidak membagikan koneksi yang sudah diputus sepihak oleh jaringan.
- **`leak-detection-threshold`:** Atur misalnya `5000` ms saat staging/load testing untuk mendeteksi kode yang lupa menutup koneksi atau menahan transaksi `@Transactional` terlalu lama (misalnya memanggil HTTP client eksternal di dalam blok transaksi database).

### AOT Cache (Project Leyden) dan GraalVM Native Image

Pada arsitektur cloud-native dan Kubernetes, *horizontal scaling* menuntut pod baru siap melayani trafik secepat mungkin saat terjadi lonjakan beban. Di sinilah waktu startup JVM menjadi perhatian. Spring Boot 4 / Java 25 menawarkan dua pendekatan utama di luar eksekusi JVM standar:

1. **AOT Cache (Project Leyden / AppCDS) + Spring AOT:** Fitur AOT Cache di Java 25 (kelanjutan dari AppCDS dan Project Leyden melalui JEP 483 / JEP 514 / JEP 515) merekam hasil class loading, linking, dan metadata awal aplikasi dalam sebuah cache file saat fase *training run*, lalu memuatnya kembali saat startup production. Dipadukan dengan Spring AOT (`spring-boot:process-aot`), waktu startup bisa terpangkas signifikan tanpa mengorbankan compiler JIT (C2) yang mengoptimalkan kode panas (*hot path*) secara dinamis saat runtime, serta tetap mempertahankan dukungan penuh JFR dan Java agent.
2. **GraalVM Native Image:** Mengompilasi bytecode Java dan Spring AOT menjadi binary native platform-spesifik (*ahead-of-time*). Waktu startup turun drastis menjadi puluhan milidetik dan konsumsi memori RSS lebih kecil karena tidak memuat JIT compiler maupun metadata bytecode penuh. Namun trade-off-nya cukup besar: build memakan waktu lama dan memori tinggi, asumsi *closed-world* mewajibkan konfigurasi metadata refleksi/proxy secara eksplisit, serta peak throughput umumnya lebih rendah dibanding HotSpot JIT kecuali menggunakan Profile-Guided Optimization (PGO).

| Dimensi | JVM Standar (HotSpot) | JVM + AOT Cache (Java 25) | GraalVM Native Image |
|---|---|---|---|
| Waktu startup | Lambat (beberapa detik) | Cepat (sub-detik hingga ~1–2 detik) | Sangat cepat (puluhan milidetik) |
| Peak throughput | Sangat tinggi (JIT C2 adaptif) | Sangat tinggi (JIT C2 tetap aktif) | Baik, tetapi tanpa optimasi JIT runtime |
| Footprint memori | Tinggi (heap + metaspace + JIT) | Sedang-tinggi | Rendah (RSS jauh lebih kecil) |
| Kompleksitas build & kompatibilitas | Minimal; semua library Java jalan | Rendah; butuh langkah training cache | Tinggi; perlu reachability metadata |
| Cocok untuk Bank Kenari | Layanan core banking monolitik/stabil | Layanan utama Spring Boot di Kubernetes | Worker serverless / CLI / scale-to-zero |

### Mitigasi Hot Account (J-21) dan load testing dengan k6

Di sistem core banking, hampir semua transfer tersebar merata ke ribuan rekening nasabah. Pengecualian muncul pada **Hot Account (`J-21`)**—misalnya rekening penampungan merchant besar, rekening biaya admin bank, atau rekening settlement QRIS. Ketika puluhan transaksi per detik mengkredit rekening yang sama secara bersamaan, satu baris di tabel `accounts` menjadi titik temu seluruh lock database.

Jika setiap transaksi menggunakan `SELECT ... FOR UPDATE` pada baris rekening induk, maka pada 30 TPS dengan durasi transaksi 40 ms, antrean lock langsung memanjang dan throughput mentok di $1000 / 40 = 25$ TPS—di bawah target 30 TPS.

Salah satu pola mitigasi yang efektif adalah **Sharded Sub-Account Ledger**: alih-alih menulis semua kredit ke satu baris/bucket tunggal, rekening merchant dipecah menjadi $N$ sub-account atau shard (misalnya 8 shard). Transaksi masuk memilih shard berdasarkan hash/hint (`Math.floorMod(shardHint, SHARD_COUNT)`), sehingga kontensi lock turun sebesar faktor $N$ (8× lebih kecil). Ketika saldo total dibutuhkan, sistem menjumlahkan seluruh shard, atau menjalankan proses rekonsiliasi batch secara periodik ke rekening induk.

```mermaid
flowchart LR
    T1["Kredit 1 (hint=0)"] --> S0["Shard 0 (ReentrantLock 0)"]
    T2["Kredit 2 (hint=1)"] --> S1["Shard 1 (ReentrantLock 1)"]
    T3["Kredit 3 (hint=2)"] --> S2["Shard 2 (ReentrantLock 2)"]
    S0 --> AGG["Agregasi Saldo Total / Batch Konsolidasi"]
    S1 --> AGG
    S2 --> AGG
```

Pada proyek `bank-perf`, pola ini diimplementasikan di `PerfBenchmarkService` menggunakan 8 bucket `BigDecimal` yang masing-masing dilindungi oleh `ReentrantLock` terpisah:

```java
// File: kode/bank-perf/src/main/java/com/example/belajar/perf/PerfBenchmarkService.java
    public BigDecimal creditHotAccountSharded(int shardHint, BigDecimal amount) {
        if (amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Nominal harus positif");
        }
        int shard = Math.floorMod(shardHint, SHARD_COUNT);
        shardLocks[shard].lock();
        try {
            merchantShards[shard] = merchantShards[shard].add(amount);
        } finally {
            shardLocks[shard].unlock();
        }
        return totalMerchantBalance();
    }
```

Perlu dicatat bahwa pada `totalMerchantBalance()`, iterasi mengunci shard secara berurutan dari indeks `0` hingga `SHARD_COUNT - 1` (`0 -> 7`). Urutan penguncian yang konsisten ini penting untuk mencegah deadlock apabila ada dua operasi pembacaan total yang berjalan bersamaan. Di database production, agregasi semacam ini umumnya dilakukan dengan `SELECT SUM(balance) FROM merchant_account_shards WHERE merchant_id = ?` pada level isolasi `READ COMMITTED` atau melalui read model CQRS agar tidak mengunci seluruh shard sekaligus.

Setelah optimasi diterapkan, kita wajib memverifikasinya dengan **Load Test menggunakan k6**. Dalam merancang skrip k6 untuk sistem perbankan, gunakan executor **`ramping-arrival-rate`** (open model) alih-alih hanya `vus` (closed model). Pada closed model, jika server melambat, user virtual k6 ikut melambat sehingga laju request turun dan menyembunyikan masalah (*coordinated omission*). Dengan `ramping-arrival-rate`, k6 memaksa laju kedatangan tetap di 50 TPS atau 200 TPS terlepas dari seberapa lambat server merespons, lalu memvalidasi *threshold* `http_req_duration: ['p(95)<150', 'p(99)<400']` dan `http_req_failed: ['rate==0']`.

## Praktik

Pada bagian praktik ini, kita akan menelusuri proyek `kode/bank-perf` langkah demi langkah untuk melihat bagaimana Virtual Threads, kalkulasi persentil SLA, advisor HikariCP, dan Hot Account sharded ledger disusun dan diuji secara otomatis.

### Langkah 1 · Meninjau struktur project dan dependency `bank-perf`

Proyek `bank-perf` menggunakan Spring Boot `4.2.0` dan Java `25` dengan dependency minimal: `spring-boot-starter-webmvc`, `spring-boot-starter-validation`, serta `spring-boot-starter-webmvc-test` untuk pengujian integrasi MockMvc.

```xml
<!-- File: kode/bank-perf/pom.xml -->
    <parent>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-starter-parent</artifactId>
        <version>4.2.0</version>
        <relativePath/>
    </parent>

    <groupId>com.example.belajar</groupId>
    <artifactId>bank-perf</artifactId>
    <version>0.1.0-SNAPSHOT</version>
    <name>bank-perf</name>
    <description>Virtual Threads, HikariCP &amp; Hot Account untuk Bank Kenari</description>

    <properties>
        <java.version>25</java.version>
    </properties>
```

Entrypoint aplikasi berada di `BankPerfApplication.java` sebagai aplikasi Spring Boot standar.

```java
// File: kode/bank-perf/src/main/java/com/example/belajar/perf/BankPerfApplication.java
package com.example.belajar.perf;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class BankPerfApplication {
    public static void main(String[] args) {
        SpringApplication.run(BankPerfApplication.class, args);
    }
}
```

### Langkah 2 · Membedah Virtual Thread benchmark dan kalkulator persentil

Buka `PerfBenchmarkService.java`. Kelas service ini mendefinisikan dua record DTO (`BenchmarkSummary` dan `HikariRecommendation`) serta metode `runVirtualThreadBenchmark(int taskCount)` yang mengeksekusi tugas paralel menggunakan `Executors.newVirtualThreadPerTaskExecutor()`.

Perhatikan pola try-with-resources pada `executor`: di Java 21+, `ExecutorService` mengimplementasikan `AutoCloseable`, sehingga keluar dari blok `try` otomatis menunggu seluruh virtual thread selesai. Setiap tugas mensimulasikan jeda I/O `Thread.sleep(2)` dan mencatat durasinya dalam nanodetik ke `durationsNs`, lalu menghitung `p50`, `p95`, dan `p99` dalam milidetik serta mengecek `withinSla` (`p95 <= 150.0`).

```java
// File: kode/bank-perf/src/main/java/com/example/belajar/perf/PerfBenchmarkService.java
    public record BenchmarkSummary(int completedTasks, double p50Ms, double p95Ms, double p99Ms, boolean withinSla) {
    }

    public record HikariRecommendation(int cpuCores, int recommendedPoolSize, int maxAllowedCap) {
    }
```

### Langkah 3 · Membedah Hot Account sharded ledger dan HikariCP advisor

Masih di `PerfBenchmarkService.java`, konstruktor menginisialisasi 8 shard (`SHARD_COUNT = 8`) bertipe `BigDecimal[]` dengan nilai awal `BigDecimal.ZERO` (tidak pernah memakai `double`/`float` untuk uang) dan 8 objek `ReentrantLock` yang independen.

Saat `creditHotAccountSharded(int shardHint, BigDecimal amount)` dipanggil, nominal divalidasi harus positif, lalu indeks shard dihitung menggunakan `Math.floorMod(shardHint, SHARD_COUNT)` agar aman meskipun `shardHint` bernilai negatif. Setelah kredit ditambahkan di bawah lock shard tersebut, method mengembalikan total saldo seluruh shard lewat `totalMerchantBalance()`.

```java
// File: kode/bank-perf/src/main/java/com/example/belajar/perf/PerfBenchmarkService.java
    public BigDecimal totalMerchantBalance() {
        BigDecimal total = BigDecimal.ZERO;
        for (int i = 0; i < SHARD_COUNT; i++) {
            shardLocks[i].lock();
            try {
                total = total.add(merchantShards[i]);
            } finally {
                shardLocks[i].unlock();
            }
        }
        return total;
    }
```

### Langkah 4 · Mengekspos endpoint REST untuk benchmark dan simulasi

`PerfController.java` menyediakan tiga endpoint di bawah `/api/v1/perf` untuk memicu simulasi Virtual Threads, mengirim kredit ke Hot Account sharded ledger, dan meminta rekomendasi ukuran pool HikariCP berdasarkan jumlah CPU core.

```java
// File: kode/bank-perf/src/main/java/com/example/belajar/perf/PerfController.java
package com.example.belajar.perf;

import com.example.belajar.perf.PerfBenchmarkService.BenchmarkSummary;
import com.example.belajar.perf.PerfBenchmarkService.HikariRecommendation;
import java.math.BigDecimal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/perf")
public class PerfController {
    private final PerfBenchmarkService perfService;

    public PerfController(PerfBenchmarkService perfService) {
        this.perfService = perfService;
    }

    public record HotCreditRequest(int shardHint, BigDecimal amount) {
    }

    public record HotCreditResponse(BigDecimal totalMerchantBalance) {
    }

    @PostMapping("/virtual-threads/run")
    public BenchmarkSummary runVirtualThreads(@RequestParam(defaultValue = "100") int tasks) throws Exception {
        return perfService.runVirtualThreadBenchmark(tasks);
    }

    @PostMapping("/hot-account/credit")
    public HotCreditResponse creditHotAccount(@RequestBody HotCreditRequest req) {
        return new HotCreditResponse(perfService.creditHotAccountSharded(req.shardHint(), req.amount()));
    }

    @GetMapping("/hikari/recommendation")
    public HikariRecommendation getHikariRecommendation(@RequestParam(defaultValue = "8") int cpuCores) {
        return perfService.recommendHikariPool(cpuCores);
    }
}
```

### Langkah 5 · Memverifikasi SLA dan konsistensi concurrency dengan MockMvc dan Virtual Threads

Pengujian di `BankPerfApplicationTests.java` memverifikasi dua skenario utama: pertama, endpoint `/virtual-threads/run` dengan 100 tugas memenuhi SLA (`withinSla == true`) dan advisor HikariCP untuk 16 core dibatasi maksimal 20 koneksi; kedua, 30 kredit paralel masing-masing `10000` yang dijalankan di Virtual Threads ke `creditHotAccountSharded` menghasilkan saldo akhir tepat `300000` tanpa lost update.

```java
// File: kode/bank-perf/src/test/java/com/example/belajar/perf/BankPerfApplicationTests.java
    @Test
    void hotAccountShardedKonsistenUntuk30KreditParalel() {
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            var futures = IntStream.range(0, 30)
                    .mapToObj(i -> executor.submit(() ->
                            perfService.creditHotAccountSharded(i, new BigDecimal("10000"))))
                    .toList();
            for (var f : futures) {
                try {
                    f.get();
                } catch (Exception e) {
                    throw new RuntimeException(e);
                }
            }
        }
        assertThat(perfService.totalMerchantBalance()).isEqualByComparingTo(new BigDecimal("300000"));
    }
```

### Menjalankan dan menguji

Jalankan skrip pengujian modul dari direktori `41-performance-dan-scalability`:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Hasil yang diharapkan:

```text
LULUS bank-perf
```

Anda juga dapat menjalankan aplikasi Spring Boot secara lokal dan mencoba endpoint-nya lewat PowerShell:

```powershell
Push-Location .\kode\bank-perf
.\mvnw.cmd spring-boot:run
```

Di jendela PowerShell lain, panggil endpoint simulasi:

```powershell
Invoke-RestMethod -Method Post "http://localhost:8080/api/v1/perf/virtual-threads/run?tasks=100"
Invoke-RestMethod -Method Get "http://localhost:8080/api/v1/perf/hikari/recommendation?cpuCores=16"
```

## Konvensi & best practice production

1. **Tetapkan anggaran latency (latency budget) sebelum menulis fitur:** Setiap endpoint kritis di Bank Kenari memiliki batas SLA eksplisit (transfer intrabank 50 TPS `p95 <= 150 ms`, `p99 <= 400 ms`; inquiry 200 TPS `p95 <= 50 ms`). Pecah anggaran tersebut ke setiap hop (API gateway, validasi, query database, panggilan outbox/fraud).
2. **Simpan artefak bukti performa di repository:** Setiap hasil uji beban k6 dan rekaman JFR untuk skenario milestone wajib diarsipkan di `docs/performance/` beserta parameter JVM dan konfigurasi HikariCP yang dipakai saat pengujian.
3. **Pisahkan panggilan eksternal dari transaksi database:** Jangan pernah memanggil HTTP client eksternal, gRPC, atau broker Kafka di dalam method `@Transactional` yang masih memegang koneksi HikariCP. Gunakan pola Transactional Outbox agar koneksi database dilepas dalam hitungan milidetik.
4. **Pantau metrik pool dan GC secara terus-menerus:** Aktifkan Micrometer untuk memantau `hikaricp.connections.pending`, `hikaricp.connections.acquire`, serta metrik jeda GC JVM. Jika `pending` naik di atas nol secara konsisten, periksa query lambat atau ukuran pool, bukan langsung menambah instance tanpa analisis.

> [!IMPORTANT]
> **Di production:** Tetapkan budget latency dan ukuran pool secara eksplisit: transfer intrabank 50 TPS `p95 <= 150 ms`, inquiry 200 TPS `p95 <= 50 ms`, dan HikariCP maksimal **20 koneksi per instance**. Simpan hasil load test k6 beserta rekaman JFR minimal satu skenario di `docs/performance/`.

## Kesalahan umum (anti-pattern)

### 1. Memperbesar `maximum-pool-size` HikariCP mengikuti jumlah Virtual Threads

```yaml
# File: application.yml (salah)
spring:
  threads:
    virtual:
      enabled: true
  datasource:
    hikari:
      maximum-pool-size: 500
```

Akibatnya: Ketika 500 virtual thread mengakses database bersamaan, PostgreSQL dibanjiri 500 koneksi aktif. CPU server database habis untuk *context switching* dan perebutan lock memori internal, sehingga throughput justru anjlok dan latency seluruh endpoint melonjak.

```yaml
# File: application.yml (benar)
spring:
  threads:
    virtual:
      enabled: true
  datasource:
    hikari:
      maximum-pool-size: 20
      connection-timeout: 2000
      leak-detection-threshold: 5000
```

### 2. Memanggil resource downstream dari ribuan Virtual Threads tanpa backpressure

```java
// Pseudo-code, tidak untuk dijalankan (salah)
public void notifyMerchants(List<String> payloads) {
    try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
        for (String p : payloads) {
            executor.submit(() -> webhookClient.sendBlocking(p));
        }
    }
}
```

Akibatnya: Jika `payloads` berisi 10.000 item, aplikasi langsung membuka 10.000 koneksi HTTP bersamaan ke server webhook merchant, memicu port exhaustion, socket timeout massal, dan penolakan (HTTP 429/503) dari sisi partner.

```java
// Pseudo-code, tidak untuk dijalankan (benar)
private final Semaphore webhookPermits = new Semaphore(25);

public void notifyMerchants(List<String> payloads) {
    try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
        for (String p : payloads) {
            executor.submit(() -> {
                webhookPermits.acquire();
                try {
                    webhookClient.sendBlocking(p);
                } finally {
                    webhookPermits.release();
                }
                return null;
            });
        }
    }
}
```

> [!WARNING]
> **Jebakan:** Membuka ribuan Virtual Threads tanpa batas ke database atau downstream API tanpa [Backpressure](../../../05-lampiran/glosarium.md#backpressure) (misalnya `Semaphore` atau bulkhead) akan membuat HikariCP kehabisan koneksi (`connection-timeout`) atau menjatuhkan layanan partner dalam hitungan detik.

### 3. Menggunakan satu lock tunggal atau satu baris database untuk Hot Account (`J-21`)

```java
// Pseudo-code, tidak untuk dijalankan (salah)
private BigDecimal merchantBalance = BigDecimal.ZERO;

public synchronized BigDecimal credit(BigDecimal amount) {
    // Seluruh 30 TPS kredit dipaksa mengantre pada satu monitor lock
    merchantBalance = merchantBalance.add(amount);
    return merchantBalance;
}
```

Akibatnya: Seluruh request kredit paralel ke rekening merchant dipaksa berjalan serial satu per satu. Bila di dalamnya terdapat operasi I/O atau query `FOR UPDATE` pada satu baris database, antrean memanjang dan melanggar SLA `p95 <= 300 ms`.

```java
// File: kode/bank-perf/src/main/java/com/example/belajar/perf/PerfBenchmarkService.java (benar)
    public BigDecimal creditHotAccountSharded(int shardHint, BigDecimal amount) {
        if (amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Nominal harus positif");
        }
        int shard = Math.floorMod(shardHint, SHARD_COUNT);
        shardLocks[shard].lock();
        try {
            merchantShards[shard] = merchantShards[shard].add(amount);
        } finally {
            shardLocks[shard].unlock();
        }
        return totalMerchantBalance();
    }
```

### 4. Mengukur SLA hanya dengan rata-rata (mean) tanpa persentil

```java
// Pseudo-code, tidak untuk dijalankan (salah)
double averageMs = durationsMs.stream().mapToDouble(Double::doubleValue).average().orElse(0.0);
boolean withinSla = averageMs <= 150.0;
```

Akibatnya: Jika 950 request selesai dalam 20 ms tetapi 50 request mengalami GC pause atau lock wait selama 900 ms, rata-rata tetap terlihat aman di `64 ms`. Padahal 5% nasabah (`p95`) sudah mengalami kegagalan SLA berat.

```java
// File: kode/bank-perf/src/main/java/com/example/belajar/perf/PerfBenchmarkService.java (benar)
        double p50 = percentile(sortedMs, 50);
        double p95 = percentile(sortedMs, 95);
        double p99 = percentile(sortedMs, 99);
        return new BenchmarkSummary(sortedMs.size(), p50, p95, p99, p95 <= 150.0);
```

## Di dunia nyata

Pada operasional harian **Bank Kenari (PT Bank Kenari Nusantara)**, lonjakan beban tidak datang secara merata sepanjang hari, melainkan terkonsentrasi pada jendela waktu tertentu: tanggal gajian (pukul 00.00–02.00 dan 08.00–10.00 WIB), jadwal kliring, serta kampanye *flash sale* merchant QRIS.

Ketika tim SRE dan backend menyiapkan rilis Milestone M3, mereka tidak langsung mengganti seluruh service ke GraalVM Native Image atau menaikkan jumlah pod secara membabi buta. Alur kerja yang dijalankan selalu dimulai dari **load test k6 terotomasi** di lingkungan staging yang menyerupai production (dengan data 10.000+ rekening aktif). Sambil k6 menembakkan skenario 50 TPS transfer intrabank selama 5 menit dan 30 TPS kredit ke rekening merchant populer, JFR merekam profil eksekusi selama 60 detik.

Dari rekaman JFR dan metrik HikariCP, tim bisa langsung melihat akar masalah yang sebenarnya: apakah `hikaricp.connections.acquire` tinggi karena transaksi menahan lock terlalu lama pada Hot Account, apakah `p99` melonjak karena jeda G1 GC yang bisa diturunkan dengan Generational ZGC, atau apakah CPU masih rendah dan Virtual Threads bekerja optimal. Keputusan scaling maupun refactoring kemudian diambil berdasarkan bukti angka tersebut, bukan asumsi.

## Latihan

Kerjakan 4 latihan berjenjang berikut tanpa melihat folder `solusi/` terlebih dahulu. Setiap latihan dapat dijalankan langsung menggunakan Java 25 single-file source-code launcher (`java -ea <NamaFile>.java`).

1. **[Dasar] Virtual Thread Batch Runner**
   Buat program `VirtualThreadBatchRunner.java` yang menjalankan 200 tugas paralel menggunakan `Executors.newVirtualThreadPerTaskExecutor()`. Di dalam setiap tugas, pastikan `Thread.currentThread().isVirtual()` bernilai `true` dan tambahkan penghitung atomik (`AtomicInteger`). Bandingkan solusi Anda dengan [solusi/latihan-1](solusi/latihan-1/README.md).
   - *Kriteria selesai:* Menjalankan `& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea VirtualThreadBatchRunner.java` tanpa error assertion dan mencetak `LULUS: VirtualThreadBatchRunner`.

2. **[Menengah] Latency Percentile Tracker**
   Buat program `LatencyPercentileTracker.java` yang mengurutkan daftar sampel latency dalam milidetik dan menghitung persentil `p50`, `p95`, dan `p99` menggunakan metode *nearest-rank*. Verifikasi terhadap target SLA Bank Kenari (`p95 <= 150.0`). Bandingkan solusi Anda dengan [solusi/latihan-2](solusi/latihan-2/README.md).
   - *Kriteria selesai:* Menjalankan `& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea LatencyPercentileTracker.java` lolos seluruh assertion (`p50 == 45.0`, `p95 <= 150.0`, `p99 == 140.0`) dan mencetak `LULUS: LatencyPercentileTracker`.

3. **[Menengah] HikariCP Pool Advisor**
   Buat program `HikariPoolAdvisor.java` dengan method `recommendPoolSize(int cpuCores)` yang memvalidasi `cpuCores > 0`, menghitung rumus `Math.max(4, cpuCores * 2 + 2)`, dan membatasi hasilnya maksimal `20` koneksi sesuai aturan Bank Kenari. Bandingkan solusi Anda dengan [solusi/latihan-3](solusi/latihan-3/README.md).
   - *Kriteria selesai:* Menjalankan `& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea HikariPoolAdvisor.java` lolos assertion untuk 2, 8, dan 32 core (32 core tetap menghasilkan 20) serta mencetak `LULUS: HikariPoolAdvisor`.

4. **[Tantangan] Hot Account Sharded Ledger**
   Buat program `HotAccountShardedLedger.java` yang memecah rekening merchant menjadi 8 shard `BigDecimal` dengan masing-masing `ReentrantLock`. Jalankan 30 kredit paralel sebesar `25000` menggunakan `Executors.newVirtualThreadPerTaskExecutor()`, lalu verifikasi saldo total akhir bernilai tepat `750000`. Bandingkan solusi Anda dengan [solusi/latihan-4](solusi/latihan-4/README.md).
   - *Kriteria selesai:* Menjalankan `& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea HotAccountShardedLedger.java` lolos assertion `ledger.total().compareTo(new BigDecimal("750000")) == 0` dan mencetak `LULUS: HotAccountShardedLedger`.

## Ringkasan

- Selalu ukur dan profil aplikasi terlebih dahulu menggunakan **JDK Flight Recorder (JFR)** dan **async-profiler** di bawah beban realistis sebelum melakukan optimasi kode atau tuning JVM.
- Evaluasi SLA perbankan menggunakan distribusi persentil (**`p50`**, **`p95`**, **`p99`**), bukan rata-rata; pilih **Generational ZGC** (`-XX:+UseZGC`) bila aplikasi sensitif terhadap tail latency `p99`.
- **Virtual Threads** (`spring.threads.virtual.enabled=true`) membebaskan kapasitas konkurensi I/O-bound dari batas pool platform thread Tomcat, tetapi tetap membutuhkan **Backpressure** (`Semaphore`/bulkhead) agar tidak membanjiri resource downstream.
- Ukuran pool **HikariCP** mengikuti kapasitas CPU database dan dibatasi maksimal **20 koneksi per instance** di Bank Kenari—jangan pernah menyamakan ukuran pool database dengan jumlah Virtual Threads.
- **AOT Cache (Java 25)** mempercepat startup tanpa mengorbankan optimasi JIT puncak, sedangkan **GraalVM Native Image** memangkas startup ke puluhan milidetik dengan trade-off build yang lebih kompleks.
- Kontensi **Hot Account (`J-21`)** dimitigasi melalui **sharded sub-account** atau batching periodik agar 30 TPS kredit paralel tetap konsisten dan memenuhi SLA.

## Referensi resmi

- [Oracle Java 25 — Virtual Threads Guide](https://docs.oracle.com/en/java/javase/25/core/virtual-threads.html)
- [Oracle Java 25 — JDK Flight Recorder (JFR) User Guide](https://docs.oracle.com/en/java/javase/25/jfapi/index.html)
- [Oracle Java 25 — Garbage Collection Tuning Guide (G1 & ZGC)](https://docs.oracle.com/en/java/javase/25/gctuning/introduction-garbage-collection-tuning.html)
- [OpenJDK JEP 491 — Synchronize Virtual Threads without Pinning](https://openjdk.org/jeps/491)
- [OpenJDK Project Leyden / AOT Cache (JEP 483 & JEP 514)](https://openjdk.org/jeps/483)
- [Spring Boot Reference Documentation — Virtual Threads & Data Access (HikariCP)](https://docs.spring.io/spring-boot/reference/features/spring-application.html#features.spring-application.virtual-threads)
- [HikariCP — About Pool Sizing](https://github.com/brettwooldridge/HikariCP/wiki/About-Pool-Sizing)
- [GraalVM Reference Manual — Native Image](https://www.graalvm.org/latest/reference-manual/native-image/)
- [Grafana k6 Documentation — Thresholds & Arrival-Rate Executors](https://grafana.com/docs/k6/latest/)

## Checkpoint capstone

Terapkan modul ini ke [Capstone Core Banking Milestone M3](../../capstone-core-banking/README.md):

- [ ] `spring.threads.virtual.enabled=true` aktif dan seluruh layanan eksternal/downstream memiliki batas backpressure (`Semaphore` atau bulkhead).
- [ ] `spring.datasource.hikari.maximum-pool-size` terkonfigurasi `<= 20` per instance dengan `connection-timeout` dan `leak-detection-threshold` yang terukur.
- [ ] Skenario load test k6 memenuhi target NFR Bagian 10.1: transfer intrabank 50 TPS (`p95 <= 150 ms`, `p99 <= 400 ms`, error 0%), inquiry 200 TPS (`p95 <= 50 ms`), dan 30 TPS Hot Account (`p95 <= 300 ms`, tanpa deadlock/lost update).
- [ ] Hasil load test k6 beserta minimal satu rekaman profil JFR tersimpan di direktori `docs/performance/`.

---

← [40 · GraphQL & Real-time](../40-graphql-dan-real-time/README.md) · [Bagian IV](../README.md) · [Silabus](../../../SILABUS.md) · [42 · Containerization & Local Development](../../bagian-5-devops/42-containerization-dan-local-development/README.md) →
