# Modul 52 — JVM Internals & Troubleshooting Production

> **Track:** Spring Boot (Java) · **Bagian VII:** Topik khusus track · **Level:** Lanjut · **Estimasi:** ±6 jam
>
> **Prasyarat:** [Modul 51 · Reactive dengan WebFlux & R2DBC](../51-reactive-webflux-dan-r2dbc/README.md), Java 25 LTS

Ketika layanan inti **Bank Kenari (PT Bank Kenari Nusantara)** berjalan di Kubernetes dengan lalu lintas transfer, mutasi, dan rekonsiliasi EOD, gangguan produksi jarang berupa stack trace bisnis yang jelas. Tim operasional lebih sering menghadapi latensi p99 yang melonjak periodik, memori container yang naik hingga dihentikan kubelet (`OOMKilled`), CPU 100%, atau thread transaksi yang berhenti akibat [deadlock](../../../05-lampiran/glosarium.md#deadlock). Modul ini membedah [JVM](../../../05-lampiran/glosarium.md#jvm) agar investigasi insiden berpijak pada bukti.

Kita memetakan area memori JVM ([heap](../../../05-lampiran/glosarium.md#heap), Metaspace, Code Cache, [stack](../../../05-lampiran/glosarium.md#stack), Direct Memory), membahas [garbage collection](../../../05-lampiran/glosarium.md#garbage-collection) pada Java 25 LTS, membaca GC log, serta memakai `jcmd`, JDK Flight Recorder (JFR), dan Eclipse MAT untuk melacak [memory leak](../../../05-lampiran/glosarium.md#memory-leak), [heap dump](../../../05-lampiran/glosarium.md#heap-dump), thread dump, dan lonjakan CPU. Project [`kode/bank-jvm/`](kode/bank-jvm/pom.xml) (Spring Boot 4.2.0, Java 25) membaca `MemoryMXBean` dan `ThreadMXBean` nyata dari JVM lokal, sementara endpoint evaluasi GC pause menerima sampel angka buatan pemanggil (bukan parsing file GC log live) dan endpoint `jcmd` hanya mengembalikan rekomendasi string tanpa mengeksekusi shell OS.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Memetakan area memori JVM (Heap, Metaspace, Code Cache, Thread Stack, Direct Memory) dan siklus class loading untuk membedakan penyebab `OutOfMemoryError` maupun pembengkakan RSS container.
2. Membandingkan G1GC, Generational ZGC, dan Parallel GC di JDK 25 serta membaca pause, humongous allocation, dan frekuensi koleksi pada log `-Xlog:gc*`.
3. Mengekstrak metrik memori dan deteksi deadlock via `MemoryMXBean` dan `ThreadMXBean`, termasuk menjelaskan batas `ThreadMXBean` terhadap [virtual threads](../../../05-lampiran/glosarium.md#virtual-threads).
4. Memilih subcommand `jcmd` (`GC.heap_dump`, `Thread.print`, `JFR.start`) serta menganalisis Dominator Tree, Retained Heap, siklus lock, dan CPU hotspot memakai Eclipse MAT dan JDK Mission Control.
5. Mencegah memory leak dengan merancang bounded LRU cache dibandingkan `Map` singleton tanpa eviksi.
6. Menyusun flag container (`-XX:MaxRAMPercentage`, volume dump) dan runbook diagnostik untuk Milestone M5 Capstone Mini Core Banking Bank Kenari.

## Konsep

### Masalah yang diselesaikan

Di laptop developer, aplikasi Spring Boot biasanya hanya melayani beberapa request per detik sehingga memory leak kecil tidak terasa. Di production Bank Kenari dengan ribuan transaksi per menit selama berhari-hari, bug tersebut berubah menjadi empat kegagalan nyata:

- **Tail latency melonjak tanpa perubahan traffic.** Request transfer sesekali macet 400–900 ms padahal rata-rata 35 ms akibat jeda Stop-The-World (STW) garbage collector, bukan database atau jaringan.
- **Memori membentuk pola gigi gergaji yang meninggi.** Lantai memori setelah GC terus naik hingga `java.lang.OutOfMemoryError: Java heap space` atau RSS melewati batas cgroup Kubernetes (`Exit Code 137` / `OOMKilled`).
- **Thread macet atau CPU jenuh.** Connection pool habis karena thread saling menunggu lock (deadlock), atau satu thread terjebak di regex backtracking yang memakan seluruh core CPU.
- **Salah memilih alat diagnostik saat outage.** Mengambil heap dump penuh pada pod besar ketika traffic padat justru memperpanjang freeze atau memenuhi disk node.

### Peta area memori JVM dan class loading

Banyak pengembang mengira seluruh memori yang dipakai proses Java adalah heap. Anggapan ini menyesatkan saat melakukan sizing container karena **Resident Set Size (RSS)**—total memori fisik yang dipakai proses di sistem operasi—merupakan penjumlahan heap ditambah beberapa area non-heap (native memory).

```mermaid
flowchart TB
    RSS["Total Memori Proses JVM (RSS Container)"]
    RSS --> HEAP["Heap Memory (Young + Old Gen)"]
    RSS --> NHEAP["Non-Heap / Native Memory"]
    HEAP --> EDEN["Eden & Survivor (Young Gen)"]
    HEAP --> OLD["Old Generation (Tenured)"]
    NHEAP --> META["Metaspace (Metadata Class)"]
    NHEAP --> CODE["Code Cache (Kode Native JIT)"]
    NHEAP --> STACK["Thread Stack (Per Platform Thread)"]
    NHEAP --> DIRECT["Direct Memory (ByteBuffer Off-Heap)"]
```

Mari kita tinjau peran dan gejala kegagalan masing-masing area:

- **Heap (Young dan Old Generation):** Tempat alokasi object Java. Object berumur pendek (DTO, `String` sementara, hasil JSON) mati cepat di Young Generation (Eden & Survivor), sedangkan object yang bertahan dipromosikan ke Old Generation. `OutOfMemoryError: Java heap space` terjadi bila heap terlalu kecil untuk live set aktif, alokasi memuncak, atau terjadi memory leak di Old Generation.
- **Metaspace:** Menyimpan metadata class yang di-load (bytecode, method, constant pool) di native memory. Pembuatan class dinamis tanpa cache (proxy reflection, script engine) membuatnya membengkak hingga `OutOfMemoryError: Metaspace`. Pasang `-XX:MaxMetaspaceSize` sebagai pagar pengaman.
- **Code Cache:** Area native penyimpan hasil kompilasi [JIT](../../../05-lampiran/glosarium.md#jit) untuk hot method. Bila penuh, kompilasi JIT berhenti sehingga throughput merosot dan CPU melonjak.
- **Thread Stack:** Stack pribadi tiap platform thread untuk frame pemanggilan method dan variabel lokal (default `-Xss1m` di Linux 64-bit). Rekursi tak terbatas memicu `StackOverflowError`, sedangkan batas thread OS memicu `OutOfMemoryError: unable to create native thread`.
- **Direct Memory (Off-Heap):** Buffer I/O native dari `ByteBuffer.allocateDirect(...)` atau allocator Netty (`PooledByteBufAllocator`) pada Spring WebFlux (Modul 51). Area ini tidak terhitung pada `getHeapMemoryUsage()`, tetapi tetap menguras RAM container hingga `OutOfMemoryError: Direct buffer memory`.

Siklus **class loading** terkait langsung dengan Metaspace dan berjalan malas (lazy) melalui tiga fase:

1. **Loading:** Membaca file `.class` menjadi instance `java.lang.Class` memakai delegasi induk (Bootstrap, Platform, Application ClassLoader) agar class inti seperti `java.lang.String` tidak dapat dipalsukan.
2. **Linking:** *Verification* (validasi keamanan bytecode), *Preparation* (alokasi field `static` bernilai default), dan *Resolution* (mengubah referensi simbolik ke alamat memori).
3. **Initialization:** Menjalankan blok `static { ... }` dan nilai awal field `static`.

Metadata class di Metaspace baru bisa di-unload jika tidak ada lagi instance class, referensi `Class`, maupun referensi ke `ClassLoader` pemuatnya. Di Spring Boot, kebocoran Metaspace biasanya muncul dari `URLClassLoader` custom, plugin dinamis, atau `ThreadLocal` yang tidak dibersihkan pada [thread pool](../../../05-lampiran/glosarium.md#thread-pool).

### Garbage collection di JDK 25 dan cara membaca GC log

Pada Java 25 LTS, pemilihan garbage collector menentukan kompromi antara **throughput** (persentase waktu CPU untuk menjalankan kode bisnis), **latency** (durasi jeda Stop-The-World atau STW), dan **memory footprint** (overhead RAM ekstra untuk struktur data collector). Anda perlu memilih berdasarkan profil beban kerja layanan, bukan sekadar mengikuti flag yang tersebar di forum lama.

| Collector | Flag | Karakteristik pause | Trade-off | Cocok di Bank Kenari |
|---|---|---|---|---|
| **G1GC** | `-XX:+UseG1GC` (default server) | Target default 200 ms; puluhan–ratusan ms | Seimbang antara pause & throughput | Microservice Spring Boot umum |
| **Generational ZGC** | `-XX:+UseZGC` | Sub-milidetik (< 1 ms) | Butuh headroom RAM lebih besar | Transfer real-time / SLO p99 ketat |
| **Parallel GC** | `-XX:+UseParallelGC` | STW panjang (ratusan ms–detik) | Throughput tertinggi, footprint kecil | Batch EOD Spring Batch |

Melalui [JEP 474](https://openjdk.org/jeps/474) (JDK 23), mode generational menjadi default ZGC, lalu [JEP 490](https://openjdk.org/jeps/490) (JDK 24) menghapus mode non-generational sepenuhnya. Pada JDK 25 Anda cukup menulis `-XX:+UseZGC` tanpa flag lama `-XX:+ZGenerational`.

Untuk memverifikasi kesehatan GC, JVM menyediakan Unified Logging Framework. Di lingkungan produksi maupun load test, nyalakan pencatatan dengan rotasi file agar disk tidak penuh:

```powershell
# Contoh flag JVM untuk GC log terotasi pada JDK 25
java -Xlog:gc*:file=/var/diag/gc.log:time,uptime,level,tags:filecount=5,filesize=20m -jar app.jar
```

Setiap baris GC log menyajikan informasi diagnostik yang padat. Berikut potongan ilustrasi yang sering Anda jumpai pada G1GC (format illustrative untuk pembelajaran):

```text
[2026-12-23T04:01:12.415+0700][1842.310s][info][gc] GC(142) Pause Young (Normal) (G1 Evacuation Pause) 1420M->380M(2048M) 18.420ms
[2026-12-23T04:01:45.902+0700][1875.797s][info][gc] GC(143) Pause Young (Concurrent Start) (G1 Humongous Allocation) 1680M->1490M(2048M) 62.110ms
[2026-12-23T04:01:46.510+0700][1876.405s][info][gc] GC(144) Pause Full (G1 Compaction Pause) 1998M->1485M(2048M) 845.600ms
```

- **Sinyal 1 — Heap pasca-GC tidak turun:** Pada `GC(143)` ke `GC(144)`, pemakaian bertahan di 1.485 MB dari 2.048 MB—tanda live set terlalu besar atau memory leak.
- **Sinyal 2 — `G1 Humongous Allocation`:** Object > 50% ukuran satu region G1 (misalnya array laporan PDF/JSON besar) langsung masuk Old Generation dan memicu marking lebih cepat.
- **Sinyal 3 — `Pause Full (G1 Compaction Pause)`:** Jeda STW penuh berdurasi jauh di atas target 200 ms; muncul berulang saat laju alokasi mengalahkan kecepatan GC.
- **Sinyal 4 — Pakai p99, bukan rata-rata:** Bila 99 pause bernilai 12–20 ms dan 1 pause 250 ms, rata-ratanya hanya ~17 ms tetapi SLO 200 ms sudah terlanggar.

> [!NOTE]
> Jika Anda beralih ke Generational ZGC, sinyal bahaya utamanya bukan lagi `Pause Full`, melainkan **Allocation Stall**—kondisi saat thread aplikasi terpaksa menunggu GC menyelesaikan pembersihan karena laju alokasi melebihi kapasitas CPU background GC. Solusinya biasanya menambah headroom heap atau menaikkan `-XX:ZAllocationSpikeTolerance`.

### Inspeksi runtime via `MemoryMXBean` dan `ThreadMXBean`

Untuk pemantauan ringan di dalam aplikasi Java tanpa harus login ke server setiap waktu, paket standar `java.lang.management` menyediakan bean manajemen JVM. Anda dapat mengambil `MemoryMXBean` untuk melihat pemakaian memori heap dan non-heap secara langsung, serta `ThreadMXBean` untuk menghitung jumlah platform thread aktif dan mendeteksi deadlock antar-thread.

Pada project contoh `kode/bank-jvm/`, `JvmDiagnosticsService` memanfaatkan kedua MXBean ini sekaligus menyediakan evaluasi p99 pause GC dan saran subcommand `jcmd`:

```java
// File: src/main/java/com/example/belajar/JvmDiagnosticsService.java
    public Map<String, Object> captureJvmSnapshot() {
        MemoryMXBean mem = ManagementFactory.getMemoryMXBean();
        ThreadMXBean threads = ManagementFactory.getThreadMXBean();
        long[] deadlocked = threads.findDeadlockedThreads();
        return Map.of(
                "heapUsedBytes", mem.getHeapMemoryUsage().getUsed(),
                "nonHeapUsedBytes", mem.getNonHeapMemoryUsage().getUsed(),
                "liveThreadCount", threads.getThreadCount(),
                "deadlockCount", deadlocked == null ? 0 : deadlocked.length);
    }
```

Perhatikan beberapa detail penting ketika Anda mengandalkan kode tersebut di lingkungan production:

- **Heap vs Non-Heap:** `getHeapMemoryUsage().getUsed()` menghitung byte object aktif plus sampah yang belum di-collect, sedangkan `getNonHeapMemoryUsage().getUsed()` mencakup Metaspace, Code Cache, dan Compressed Class Space—**tidak** seluruh Direct Memory atau Thread Stack. Gabungkan dengan metrik cgroup/container di Prometheus untuk memantau RSS total.
- **Biaya `findDeadlockedThreads()`:** Method ini melacak siklus monitor (`synchronized`) maupun ownable synchronizer (`ReentrantLock`). Jangan panggil di setiap request HTTP; jalankan berkala (tiap 30–60 detik) pada health probe internal.
- **Batas `ThreadMXBean` terhadap virtual thread:** Di JDK 25, `ThreadMXBean` hanya memantau **platform thread**, bukan jutaan virtual thread. Jika `spring.threads.virtual.enabled=true`, pantau virtual thread memakai event JFR (`jdk.VirtualThreadStart`, `jdk.VirtualThreadEnd`, `jdk.VirtualThreadPinned`) dan `jcmd <pid> Thread.dump_to_file -format=json <file>`.
- **Dampak JEP 491:** Sejak JDK 24 ([JEP 491](https://openjdk.org/jeps/491)), blok `synchronized` tidak lagi menempelkan (pinning) virtual thread ke carrier thread-nya. Di JDK 25, investigasi pinning difokuskan pada operasi native/FFM via JFR `jdk.VirtualThreadPinned`, bukan flag lama `-Djdk.tracePinnedThreads`.

Di `bank-jvm`, method `evaluateGcPauses` dan `suggestJcmd` merupakan helper yang menerima input manual dari caller (bukan parser GC log file live maupun runner command OS) agar pengujian di lokal dan CI aman tanpa akses shell host.

### Pohon keputusan troubleshooting dengan `jcmd`, JFR, dan Eclipse MAT

Saat insiden terjadi, alat utama yang sudah terbawa langsung di instalasi JDK (tanpa perlu memasang agent tambahan) adalah **`jcmd`**. Utilitas ini mengirim permintaan diagnostic command ke JVM target menggunakan Process ID (`PID`). Untuk melihat daftar JVM yang aktif di host atau container yang sama, jalankan `jcmd` tanpa argumen.

```mermaid
flowchart LR
    SYM["Gejala: OOM / CPU Tinggi / Latensi"] --> CMD["jcmd PID"]
    CMD -->|"Memory naik terus"| HD["GC.heap_dump -> Eclipse MAT"]
    CMD -->|"Thread macet / deadlock"| TD["Thread.print"]
    CMD -->|"CPU spike / pinning"| JFR["JFR.start -> JDK Mission Control"]
```

Setiap cabang pada diagram di atas punya prosedur dan konsep analisis spesifik yang wajib dikuasai:

#### 1. Investigasi memory leak: `GC.heap_dump` dan Eclipse MAT

Perintahnya adalah `jcmd <pid> GC.heap_dump /var/diag/heap.hprof`. Operasi ini memicu pause STW untuk mengambil snapshot seluruh isi heap ke file `.hprof`. Karena ukuran file kira-kira sebanding dengan live set heap (misalnya 1–4 GB), Anda harus memindahkan file tersebut ke mesin analisis dan membukanya di **Eclipse MAT (Memory Analyzer Tool)**.

Saat membaca hasil di Eclipse MAT, pahami tiga konsep kunci agar tidak salah menunjuk tersangka:

- **Shallow Heap vs Retained Heap:** Shallow Heap adalah ukuran object itu sendiri, sedangkan **Retained Heap** adalah total memori yang bebas bila object tersebut dihapus GC. Sebuah `LinkedHashMap` ber-Shallow Heap 64 byte bisa menahan Retained Heap 1,8 GB bila memegang ratusan ribu payload transaksi.
- **Dominator Tree:** Mengurutkan object berdasarkan Retained Heap terbesar; tersangka memory leak biasanya berada di urutan teratas (> 50%).
- **Path to GC Roots:** Melacak rantai referensi (pilih *exclude weak/soft/phantom references*) dari object besar ke akar GC seperti field `static` atau singleton Spring bean.

> [!TIP]
> Bila ukuran heap production terlalu besar (misalnya > 8 GB) untuk di-dump secara penuh tanpa risiko freeze, gunakan `jcmd <pid> GC.class_histogram` terlebih dahulu. Perintah ini jauh lebih cepat dan mencetak tabel jumlah instance serta total byte per class sehingga Anda bisa mengenali tipe object yang membengkak sebelum memutuskan mengambil dump penuh.

#### 2. Investigasi hang dan deadlock: `Thread.print`

Perintah `jcmd <pid> Thread.print` mencetak stack trace seluruh platform thread pada satu titik waktu. Untuk mendeteksi apakah thread benar-benar macet atau sekadar sedang bekerja keras, **jangan hanya mengambil satu thread dump**: ambil tiga snapshot dengan jeda 5–10 detik (`td1.txt`, `td2.txt`, `td3.txt`).

Pada setiap snapshot, periksa status thread (`java.lang.Thread.State`):

- **`RUNNABLE`:** Sedang berjalan atau menunggu balasan I/O socket blocking; bila terus di method yang sama di tiga snapshot, curigai tight loop atau regex lambat.
- **`BLOCKED`:** Menunggu monitor `synchronized` milik thread lain; cocokkan `waiting to lock <0x...>` dengan `locked <0x...>`.
- **`WAITING` / `TIMED_WAITING`:** Menunggu sinyal atau timeout pool (misalnya `HikariPool.getConnection` penuh akibat query database lambat, bukan deadlock JVM).

Di bagian paling bawah output `Thread.print`, JVM juga otomatis menampilkan bagian `Found one Java-level deadlock:` lengkap dengan siklus kepemilikan lock apabila deadlock terjadi pada monitor atau ownable synchronizer.

#### 3. Investigasi CPU tinggi dan alokasi panas: `JFR.start`

**JDK Flight Recorder (JFR)** adalah profiler biner berbasis event yang terintegrasi langsung di mesin HotSpot JVM dengan overhead umumnya di bawah 1%. Anda dapat memulai perekaman selama 60 detik pada pod yang sedang mengalami lonjakan CPU tanpa perlu me-restart aplikasi:

```powershell
# Contoh menjalankan rekaman JFR via jcmd pada host/container target
jcmd <pid> JFR.start name=cpu-check settings=profile duration=60s filename=/var/diag/rec.jfr
```

Setelah selesai, buka file `.jfr` di **JDK Mission Control (JMC)** atau alat kompatibel lain. Beberapa event yang paling berguna saat troubleshooting produksi adalah:

- **`jdk.ExecutionSample`:** Method yang paling sering muncul saat sampling CPU (hotspot).
- **`jdk.ObjectAllocationSample`:** Baris kode penghasil sampah object terbanyak (allocation pressure).
- **`jdk.GarbageCollection` dan `jdk.GCPhasePause`:** Rincian kronologis setiap koleksi GC beserta sub-fase STW.
- **`jdk.VirtualThreadPinned`:** Deteksi virtual thread yang masih tertahan pada carrier karena operasi native/FFM.

Untuk pemantauan berkelanjutan, Anda juga dapat menjalankan JFR dalam mode disk ring buffer (`maxsize=500m,maxage=1h`) dan mengambil isinya kapan saja memakai `jcmd <pid> JFR.dump` sesaat setelah lonjakan latensi terjadi.

### Bounded cache vs unbounded map dan memori di container Kubernetes

Pengalaman di berbagai sistem perbankan menunjukkan bahwa sumber memory leak Java paling umum bukanlah bug JVM, melainkan **koleksi in-memory yang tumbuh tanpa batas**—biasanya berupa field `static` atau bean singleton `@Service` yang menyimpan `ConcurrentHashMap` sebagai cache manual tanpa kapasitas maksimum maupun waktu kedaluwarsa (TTL). Setiap kali ada ID nasabah, token transaksi, atau kunci query baru masuk, satu entri tertanam selamanya di Old Generation hingga aplikasi runtuh.

Pada `JvmDiagnosticsService.java`, kita menerapkan pola dasar **bounded cache** dengan kebijakan eviksi Least Recently Used (LRU) memanfaatkan `LinkedHashMap` dalam mode *access order* (`accessOrder = true`):

```java
// File: src/main/java/com/example/belajar/JvmDiagnosticsService.java
    private final Map<String, String> boundedCache = Collections.synchronizedMap(
            new LinkedHashMap<>(16, 0.75f, true) {
                @Override
                protected boolean removeEldestEntry(Map.Entry<String, String> eldest) {
                    return size() > 100;
                }
            });
```

Mari kita pahami **mengapa** tiga parameter dan pembungkus tersebut dipilih:

- **Parameter `accessOrder = true`:** Secara default, `LinkedHashMap` mengurutkan entri berdasarkan waktu penyisipan (FIFO). Dengan nilai `true`, setiap operasi baca (`get`) maupun tulis (`put`) memindahkan entri ke ujung terbaru, sehingga `eldest` selalu merujuk pada entri yang paling lama tidak diakses (LRU).
- **Override `removeEldestEntry`:** Setiap kali entri baru ditambahkan, `LinkedHashMap` memanggil method ini. Begitu `size() > 100`, entri paling lama otomatis dihapus sehingga memori cache tetap terikat secara pasti.
- **`Collections.synchronizedMap(...)`:** `LinkedHashMap` murni **tidak** thread-safe; pemanggilan paralel dari beberapa request HTTP dalam mode `accessOrder = true` dapat merusak struktur linked list internal dan bahkan menyebabkan loop tak berujung. Pembungkus `synchronizedMap` melindungi integritas struktur data tersebut.

**Trade-off penting:** `Collections.synchronizedMap` memakai satu lock global untuk seluruh pembacaan dan penulisan sehingga menimbulkan contention pada traffic tinggi, dan `LinkedHashMap` tidak menyediakan TTL otomatis. Di lingkungan produksi berskala besar, gunakan library cache khusus seperti Caffeine (berbasis Window TinyLFU dengan lock-free read dan TTL) atau pindahkan cache bersama ke Redis. Jangan pula pernah meng-cache saldo rekening yang dapat berubah karena berisiko memicu inkonsistensi saldo.

Selain kebocoran cache, masalah produksi klasik berikutnya adalah **sizing JVM di dalam Docker dan Kubernetes**. Sebelum JDK modern sadar cgroup, JVM membaca RAM fisik host (misalnya 64 GB), bukan limit container (misalnya 2 GB), sehingga langsung meledak. Di Java 25, JVM secara otomatis menghormati batas cgroup container. Meski begitu, Anda **tetap wajib** menetapkan proporsi heap secara eksplisit memakai `-XX:MaxRAMPercentage`:

```text
Contoh perhitungan budget memori container Kubernetes (limit: 2048 MiB)
├── Max Heap (-XX:MaxRAMPercentage=75.0)  ≈ 1536 MiB
└── Non-Heap Headroom (25%)               ≈  512 MiB
    ├── Metaspace & Compressed Class Space
    ├── Code Cache (JIT)
    ├── Thread Stacks (mis. 150 thread × 1 MiB)
    ├── Direct Buffers (Netty/WebFlux/NIO)
    └── Native libraries & buffer OS
```

Jika Anda memaksa `-Xmx` mendekati 95% dari limit container, ruang 5% tidak akan cukup menampung Metaspace, stack, dan Direct Memory saat beban puncak. Hasilnya, Linux Out-Of-Memory killer menembak proses pod secara tiba-tiba **tanpa sempat melempar `OutOfMemoryError` ataupun menulis file heap dump**. Nilai `-XX:MaxRAMPercentage=75.0` memberi ruang napas awal yang sehat, lalu sesuaikan berdasarkan pembacaan metrik RSS aktual dan `-XX:NativeMemoryTracking=summary` saat load test.

## Praktik

Pada bagian praktik ini, kita menelusuri seluruh berkas project [`kode/bank-jvm/`](kode/bank-jvm/) langkah demi langkah dan memverifikasi hasilnya melalui automated test. Project ini tidak memerlukan container database maupun message broker karena berfokus pada inspeksi runtime JVM secara langsung.

Struktur folder modul ini tersusun sebagai berikut:

```text
52-jvm-internals-dan-troubleshooting-production/
├── README.md
├── kode/
│   ├── uji.ps1
│   └── bank-jvm/
│       ├── pom.xml
│       ├── mvnw / mvnw.cmd
│       └── src/
│           ├── main/java/com/example/belajar/
│           │   ├── BankJvmApplication.java
│           │   ├── JvmDiagnosticsController.java
│           │   └── JvmDiagnosticsService.java
│           └── test/java/com/example/belajar/
│               └── BankJvmApplicationTests.java
└── solusi/
    ├── latihan-1/ (GcPauseAnalyzer.java)
    ├── latihan-2/ (ThreadDumpDeadlockScanner.java)
    ├── latihan-3/ (BoundedRetainedCache.java)
    └── latihan-4/ (JcmdDiagnosticPlanner.java)
```

### Langkah 1 · Memeriksa konfigurasi Maven dan entrypoint aplikasi

Buka `kode/bank-jvm/pom.xml` untuk memastikan baseline versi framework dan runtime yang dipakai:

```xml
<!-- File: kode/bank-jvm/pom.xml -->
    <parent>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-starter-parent</artifactId>
        <version>4.2.0</version>
        <relativePath/>
    </parent>

    <groupId>com.example.belajar</groupId>
    <artifactId>bank-jvm</artifactId>
    <version>0.1.0-SNAPSHOT</version>
    <name>bank-jvm</name>
    <description>JVM Internals, GC &amp; Troubleshooting Production Bank Kenari</description>

    <properties>
        <java.version>25</java.version>
    </properties>

    <dependencies>
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-webmvc</artifactId>
        </dependency>
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-validation</artifactId>
        </dependency>
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-webmvc-test</artifactId>
            <scope>test</scope>
        </dependency>
    </dependencies>
```

Perhatikan bahwa Spring Boot 4.2.0 memisahkan modul starter web menjadi `spring-boot-starter-webmvc` dan `spring-boot-starter-webmvc-test`, dengan target kompilasi `<java.version>25</java.version>`. Entrypoint aplikasinya standar tanpa konfigurasi manual tambahan:

```java
// File: kode/bank-jvm/src/main/java/com/example/belajar/BankJvmApplication.java
package com.example.belajar;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class BankJvmApplication {
    public static void main(String[] args) {
        SpringApplication.run(BankJvmApplication.class, args);
    }
}
```

### Langkah 2 · Menelusuri layanan diagnostik `JvmDiagnosticsService`

Inti logika modul ini ada di `JvmDiagnosticsService.java`. Kelas ini menggabungkan empat kemampuan: pembacaan snapshot memori dan thread langsung dari JVM, evaluasi persentil p99 pause GC, pemetaan gejala insiden ke rekomendasi subcommand `jcmd`, dan pengelolaan cache LRU berkapasitas 100 entri.

```java
// File: kode/bank-jvm/src/main/java/com/example/belajar/JvmDiagnosticsService.java
package com.example.belajar;

import java.lang.management.ManagementFactory;
import java.lang.management.MemoryMXBean;
import java.lang.management.ThreadMXBean;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;

@Service
public class JvmDiagnosticsService {

    private final Map<String, String> boundedCache = Collections.synchronizedMap(
            new LinkedHashMap<>(16, 0.75f, true) {
                @Override
                protected boolean removeEldestEntry(Map.Entry<String, String> eldest) {
                    return size() > 100;
                }
            });

    public Map<String, Object> captureJvmSnapshot() {
        MemoryMXBean mem = ManagementFactory.getMemoryMXBean();
        ThreadMXBean threads = ManagementFactory.getThreadMXBean();
        long[] deadlocked = threads.findDeadlockedThreads();
        return Map.of(
                "heapUsedBytes", mem.getHeapMemoryUsage().getUsed(),
                "nonHeapUsedBytes", mem.getNonHeapMemoryUsage().getUsed(),
                "liveThreadCount", threads.getThreadCount(),
                "deadlockCount", deadlocked == null ? 0 : deadlocked.length);
    }

    public Map<String, Object> evaluateGcPauses(List<Double> pauseMsList, double sloMaxMs) {
        if (pauseMsList.isEmpty()) {
            return Map.of("p99Ms", 0.0, "sloBreached", false);
        }
        List<Double> sorted = new ArrayList<>(pauseMsList);
        Collections.sort(sorted);
        int idx = (int) Math.ceil(0.99 * sorted.size()) - 1;
        double p99 = sorted.get(Math.max(0, idx));
        return Map.of("p99Ms", p99, "sloBreached", p99 > sloMaxMs);
    }

    public String suggestJcmd(String symptom) {
        return switch (symptom) {
            case "oom-or-leak" -> "jcmd <pid> GC.heap_dump /var/diag/heap.hprof";
            case "thread-hang" -> "jcmd <pid> Thread.print";
            default -> "jcmd <pid> JFR.start duration=60s filename=/var/diag/rec.jfr";
        };
    }

    public void cachePut(String k, String v) {
        boundedCache.put(k, v);
    }

    public int cacheSize() {
        return boundedCache.size();
    }
}
```

Beberapa keputusan implementasi yang patut diperhatikan di kelas ini:

1. **Defensive copy pada `evaluateGcPauses`:** Method membuat `new ArrayList<>(pauseMsList)` sebelum memanggil `Collections.sort(sorted)`. Hal ini mencegah `UnsupportedOperationException` apabila caller mengirim list immutable seperti `List.of(10.0, 20.0, 250.0)`, sekaligus menjaga list asli caller tidak termutasi.
2. **Perhitungan indeks nearest-rank p99:** Rumus `(int) Math.ceil(0.99 * sorted.size()) - 1` adalah metode *nearest-rank percentile*. Bila ada 3 elemen (`[10, 20, 250]`), `0.99 * 3 = 2.97`, dibulatkan ke atas menjadi `3`, dikurangi `1` menghasilkan indeks `2` (`250.0`). `Math.max(0, idx)` menjaga agar indeks tidak pernah negatif saat sampel kosong sudah ditangani di baris atas.
3. **Switch expression aman di `suggestJcmd`:** Tidak ada eksekusi shell OS sama sekali; input pengguna hanya dicocokkan dengan kasus konstan (`oom-or-leak`, `thread-hang`, atau default `cpu-spike`). Pola ini menghilangkan risiko command injection sekaligus cocok sebagai generator referensi perintah untuk runbook SRE.

### Langkah 3 · Mengekspos endpoint diagnostik di `JvmDiagnosticsController`

Lapisan HTTP memetakan ketiga fungsi layanan di bawah prefix `/api/jvm`:

```java
// File: kode/bank-jvm/src/main/java/com/example/belajar/JvmDiagnosticsController.java
package com.example.belajar;

import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/jvm")
public class JvmDiagnosticsController {

    private final JvmDiagnosticsService service;

    public JvmDiagnosticsController(JvmDiagnosticsService service) {
        this.service = service;
    }

    @GetMapping("/snapshot")
    public Map<String, Object> snapshot() {
        return service.captureJvmSnapshot();
    }

    @PostMapping("/gc-health")
    public Map<String, Object> gcHealth(@RequestBody Map<String, Object> req) {
        @SuppressWarnings("unchecked")
        List<Number> raw = (List<Number>) req.getOrDefault("pausesMs", List.of(12.5, 18.0));
        List<Double> pauses = raw.stream().map(Number::doubleValue).toList();
        double slo = ((Number) req.getOrDefault("sloMaxMs", 200.0)).doubleValue();
        return service.evaluateGcPauses(pauses, slo);
    }

    @GetMapping("/jcmd")
    public Map<String, String> jcmd(@RequestParam(defaultValue = "cpu-spike") String symptom) {
        return Map.of("symptom", symptom, "command", service.suggestJcmd(symptom));
    }
}
```

Perhatikan satu catatan arsitektural penting: pada contoh ringkas modul ini, `gcHealth` menerima `Map<String, Object>` dengan type cast `@SuppressWarnings("unchecked")` dan menerima sampel GC dari body request (bukan dari file log live). Di codebase produksi yang lebih matang—termasuk capstone M5—ganti parameter mentah tersebut dengan Java `record` DTO beranotasi Jakarta Validation (`@Valid`, `@NotNull`, `@Positive`) agar payload tidak valid otomatis menghasilkan HTTP `400 Bad Request` dan tidak pernah melempar `ClassCastException` menjadi `500 Internal Server Error`.

### Langkah 4 · Memverifikasi dengan `BankJvmApplicationTests`

Pengujian otomatis menggunakan `@SpringBootTest` dan `@AutoConfigureMockMvc` (di Spring Boot 4.2.0 berada pada paket `org.springframework.boot.webmvc.test.autoconfigure`) untuk memverifikasi integrasi penuh controller hingga service:

```java
// File: kode/bank-jvm/src/test/java/com/example/belajar/BankJvmApplicationTests.java
package com.example.belajar;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class BankJvmApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JvmDiagnosticsService service;

    @Test
    void snapshotMemoryGcHealthDanBoundedCacheBerfungsi() throws Exception {
        mockMvc.perform(get("/api/jvm/snapshot"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.deadlockCount").value(0));

        mockMvc.perform(post("/api/jvm/gc-health")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"pausesMs\":[10,20,250],\"sloMaxMs\":200}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sloBreached").value(true));

        for (int i = 0; i < 150; i++) {
            service.cachePut("k" + i, "v" + i);
        }
        assertEquals(100, service.cacheSize());
    }
}
```

Test di atas memastikan tiga invariant sekaligus: endpoint `/api/jvm/snapshot` melaporkan `deadlockCount` bernilai `0` pada kondisi sehat, endpoint `/api/jvm/gc-health` mendeteksi pelanggaran SLO ketika p99 dari `[10, 20, 250]` melebihi `200`, dan memasukkan 150 entri ke `boundedCache` hanya menyisakan tepat 100 entri terbaru sehingga memori tidak bocor.

### Menjalankan dan menguji

Dari direktori modul `02-spring-boot/bagian-7-topik-khusus/52-jvm-internals-dan-troubleshooting-production`, jalankan script pengujian PowerShell yang sudah disediakan:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Hasil yang diharapkan (baris peringatan `WARNING` dari JDK 25 / Mockito / Maven Jansi adalah perilaku normal pada JDK 25 tanpa flag native access):

```text
 :: Spring Boot ::                (v4.2.0)

... Started BankJvmApplicationTests in ... seconds ...
LULUS bank-jvm
```

Untuk mencoba endpoint secara interaktif di komputer lokal, jalankan aplikasi dengan Maven Wrapper lalu panggil endpoint memakai `Invoke-RestMethod` di jendela PowerShell lain:

```powershell
# Terminal 1: jalankan server lokal
Set-Location .\kode\bank-jvm
.\mvnw.cmd spring-boot:run

# Terminal 2: uji ketiga endpoint
Invoke-RestMethod -Uri "http://localhost:8080/api/jvm/snapshot"
Invoke-RestMethod -Method Post -Uri "http://localhost:8080/api/jvm/gc-health" `
    -ContentType "application/json" `
    -Body '{"pausesMs":[12,18,45,250],"sloMaxMs":200}'
Invoke-RestMethod -Uri "http://localhost:8080/api/jvm/jcmd?symptom=oom-or-leak"
```

Sementara itu, untuk menguji keempat berkas solusi latihan mandiri secara terpisah dengan assertion aktif (`-ea`), gunakan perintah berikut:

```powershell
$java = if ($env:JAVA_HOME) { Join-Path $env:JAVA_HOME "bin\java.exe" } else { "java" }
& $java -ea .\solusi\latihan-1\GcPauseAnalyzer.java
& $java -ea .\solusi\latihan-2\ThreadDumpDeadlockScanner.java
& $java -ea .\solusi\latihan-3\BoundedRetainedCache.java
& $java -ea .\solusi\latihan-4\JcmdDiagnosticPlanner.java
```

Hasil yang diharapkan:

```text
LULUS GcPauseAnalyzer
LULUS ThreadDumpDeadlockScanner
LULUS BoundedRetainedCache
LULUS JcmdDiagnosticPlanner
```

## Konvensi & best practice production

Menghadapi gangguan produksi JVM dengan tenang membutuhkan persiapan sebelum peluncuran (go-live), bukan improvisasi di tengah malam saat layanan perbankan terhenti.

> [!IMPORTANT]
> **Di production:** Aktifkan JDK Flight Recorder (JFR) continuous recording atau siapkan skrip pengambilan thread dump dan heap dump di runbook sebelum insiden terjadi, bukan saat server sudah hang.

Berikut praktik standar yang sebaiknya dibakukan pada seluruh service Spring Boot di Bank Kenari:

1. **Jangan membuat endpoint diagnostik manual di ingress publik.** Contoh `JvmDiagnosticsController` dibuat untuk tujuan belajar. Pada aplikasi produksi nyata, manfaatkan Spring Boot Actuator yang terintegrasi dengan Micrometer (`jvm.memory.used`, `jvm.gc.pause`, `jvm.threads.live`, `jvm.buffer.memory.used`), lalu scrape melalui Prometheus di port manajemen terpisah yang tidak dapat diakses publik dari internet.
2. **Aktifkan GC log dan rotasi file secara permanen.** Biaya I/O unified GC logging sangat kecil dibandingkan nilai investigasinya saat terjadi lonjakan p99. Selalu sertakan `filecount` dan `filesize` agar disk tidak pernah habis.
3. **Konfigurasikan batas memori container dan dump secara eksplisit.** Tabel berikut merangkum flag JVM dasar yang lazim dipakai sebagai titik awal pada pod Kubernetes berbasis Java 25 (sesuaikan angka berdasarkan hasil load test k6):

| Flag JVM | Fungsi utama | Catatan operasional |
|---|---|---|
| `-XX:MaxRAMPercentage=75.0` | Membatasi max heap hingga 75% dari limit RAM cgroup container | Menyisakan 25% untuk Metaspace, thread stack, Code Cache, dan Direct Memory |
| `-XX:MaxMetaspaceSize=256m` | Memberi batas atas Metaspace agar leak classloader cepat terdeteksi | Sesuaikan jika aplikasi memakai sangat banyak proxy/class dinamis |
| `-XX:+ExitOnOutOfMemoryError` | Mematikan proses segera saat OOM agar orchestrator me-restart pod yang sudah tidak stabil | Mencegah pod "zombie" tetap menerima traffic nasabah dalam kondisi rusak |
| `-XX:+HeapDumpOnOutOfMemoryError` | Menulis `.hprof` otomatis saat OOM | Wajib dikombinasikan dengan `-XX:HeapDumpPath=/var/diag` pada volume khusus |
| `-XX:NativeMemoryTracking=summary` | Memantau alokasi non-heap lewat `jcmd <pid> VM.native_memory summary` | Overhead CPU ringan (~5–10% pada mode `detail`; pakai `summary` di production) |
| `-Xlog:gc*:file=/var/diag/gc.log:time,uptime,level,tags:filecount=5,filesize=20m` | Mencatat seluruh aktivitas GC dengan rotasi 100 MB total | Wajib aktif saat load test dan insiden produksi |

4. **Lakukan *baseline profiling* saat load test.** Jangan menunggu insiden untuk pertama kali melihat isi `.jfr` atau `.hprof` layanan Anda. Simpan satu rekaman JFR normal dan satu rekaman saat puncak beban EOD di dokumentasi operasional sehingga saat ada anomali, tim punya pembanding yang objektif.
5. **Pisahkan kewenangan eksekusi `jcmd`.** Di Kubernetes, gunakan *ephemeral debug container* atau RBAC terbatas agar hanya personel SRE/on-call terotorisasi yang dapat mengambil dump memori dari pod produksi.

## Kesalahan umum (anti-pattern)

### 1. Memakai `Map` singleton tanpa batas kapasitas atau TTL

```java
// File: Contoh ilustrasi (salah)
@Service
public class TransactionCacheService {
    private final Map<String, String> cache = new ConcurrentHashMap<>();

    public void remember(String referenceNo, String payload) {
        cache.put(referenceNo, payload);
    }
}
```

Akibatnya: Meskipun `ConcurrentHashMap` aman untuk akses multi-thread, ia tidak pernah menghapus entri lama. Setiap transaksi baru menambah footprint di Old Generation hingga GC terus bekerja tanpa henti dan akhirnya memicu `OutOfMemoryError: Java heap space`.

```java
// File: kode/bank-jvm/src/main/java/com/example/belajar/JvmDiagnosticsService.java (benar)
    private final Map<String, String> boundedCache = Collections.synchronizedMap(
            new LinkedHashMap<>(16, 0.75f, true) {
                @Override
                protected boolean removeEldestEntry(Map.Entry<String, String> eldest) {
                    return size() > 100;
                }
            });
```

Untuk traffic baca-tulis yang sangat tinggi di production, ganti pendekatan `synchronizedMap` ini dengan library cache ber-TTL dan lock-free read seperti Caffeine atau simpan di Redis agar tidak terjadi lock contention.

### 2. Menilai kesehatan GC dari nilai rata-rata, bukan persentil p99

```java
// File: Contoh ilustrasi (salah)
double avgPauseMs = pauses.stream().mapToDouble(Double::doubleValue).average().orElse(0.0);
boolean sloBreached = avgPauseMs > 200.0;
```

Akibatnya: Apabila 99 siklus GC memakan 10 ms dan 1 siklus Full GC memakan 900 ms, rata-ratanya hanya sekitar 18,9 ms sehingga sistem menganggap SLO aman. Padahal nasabah di persentil ekor mengalami freeze hampir satu detik dan gateway pembayaran melakukan retry ganda karena timeout.

```java
// File: kode/bank-jvm/src/main/java/com/example/belajar/JvmDiagnosticsService.java (benar)
        List<Double> sorted = new ArrayList<>(pauseMsList);
        Collections.sort(sorted);
        int idx = (int) Math.ceil(0.99 * sorted.size()) - 1;
        double p99 = sorted.get(Math.max(0, idx));
        return Map.of("p99Ms", p99, "sloBreached", p99 > sloMaxMs);
```

### 3. Mengunci dua resource dengan urutan acak (potensi deadlock)

```java
// File: Contoh ilustrasi (salah)
public void transfer(Account from, Account to, BigDecimal amount) {
    synchronized (from) {
        synchronized (to) {
            // mutasi saldo
        }
    }
}
```

Akibatnya: Ketika Thread 1 menjalankan `transfer(rekA, rekB)` dan Thread 2 pada saat bersamaan menjalankan `transfer(rekB, rekA)`, keduanya memegang satu lock dan saling menunggu selamanya. Seluruh thread pool ikut habis menunggu hingga layanan Core Banking berhenti merespons.

```java
// File: Contoh ilustrasi (benar - pengurutan lock deterministik)
public void transfer(Account from, Account to, BigDecimal amount) {
    Account first = from.id().compareTo(to.id()) <= 0 ? from : to;
    Account second = first == from ? to : from;
    synchronized (first) {
        synchronized (second) {
            // mutasi saldo (atau gunakan pessimistic locking terurut di database)
        }
    }
}
```

### 4. Mengaktifkan `-XX:+HeapDumpOnOutOfMemoryError` di Kubernetes tanpa volume khusus

```yaml
# File: deployment-salah.yaml (salah)
env:
  - name: JAVA_TOOL_OPTIONS
    value: "-XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=/tmp"
```

Akibatnya: File dump berukuran gigabyte ditulis langsung ke root filesystem ephemeral node/container tanpa kuota terpisah.

> [!WARNING]
> **Jebakan:** Menambahkan `-XX:+HeapDumpOnOutOfMemoryError` pada pod Kubernetes tanpa volume khusus (`emptyDir`/`PVC`) berukuran cukup dapat memenuhi root filesystem node dan membuat pod di-evict oleh kubelet sebelum file dump selesai ditulis.

```yaml
# File: deployment-benar.yaml (benar)
env:
  - name: JAVA_TOOL_OPTIONS
    value: "-XX:MaxRAMPercentage=75.0 -XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=/var/diag/heap.hprof"
volumeMounts:
  - name: diag-volume
    mountPath: /var/diag
volumes:
  - name: diag-volume
    emptyDir:
      sizeLimit: 4Gi
```

Pada praktik nyata di produksi, jika pod langsung di-restart dan menggunakan `emptyDir`, file `.hprof` ikut hilang saat pod dihapus—kecuali Anda menyalinnya dari PVC persisten atau menambahkan mekanisme uploader sidecar/post-mortem sebelum pod dibersihkan.

### 5. Mengeksekusi parameter HTTP langsung sebagai perintah `jcmd` OS

```java
// File: Contoh ilustrasi (salah - command injection)
String cmd = "jcmd " + pid + " " + userSuppliedSubcommand;
Runtime.getRuntime().exec(new String[] {"sh", "-c", cmd});
```

Akibatnya: Penyerang yang mampu mengirim payload seperti `Thread.print; cat /etc/passwd` atau mengubah variabel lingkungan memperoleh Remote Code Execution (RCE) penuh di dalam pod Core Banking.

```java
// File: kode/bank-jvm/src/main/java/com/example/belajar/JvmDiagnosticsService.java (benar)
    public String suggestJcmd(String symptom) {
        return switch (symptom) {
            case "oom-or-leak" -> "jcmd <pid> GC.heap_dump /var/diag/heap.hprof";
            case "thread-hang" -> "jcmd <pid> Thread.print";
            default -> "jcmd <pid> JFR.start duration=60s filename=/var/diag/rec.jfr";
        };
    }
```

> [!CAUTION]
> **Keamanan:** File heap dump (`.hprof`) memuat seluruh isi object hidup di memori saat snapshot diambil, termasuk NIK, nomor rekening, payload transaksi, JWT access token, maupun credential database yang belum dibersihkan. Perlakukan file `.hprof` dengan standar enkripsi dan kontrol akses yang setara dengan backup database produksi, dan jangan pernah mengunggahnya ke issue tracker publik atau layanan web analisis pihak ketiga yang tidak disetujui tim keamanan.

## Di dunia nyata

Di **Bank Kenari (PT Bank Kenari Nusantara)**, masalah JVM paling sering muncul pada jam puncak: penggajian tanggal 25, promo transfer antarbank, dan jendela End-of-Day (EOD).

1. **Pod `OOMKilled` saat heap baru 55%:** Pada layanan WebFlux/R2DBC, `MemoryMXBean` menunjukkan heap stabil 1,1 GB dari 1,5 GB, tetapi pod tetap mati tiap 6 jam. `-XX:NativeMemoryTracking=summary` mengungkap direct buffer Netty dan cache class dinamis menahan > 900 MB off-heap sehingga RSS menembus limit 2 GB cgroup. Solusinya adalah menetapkan `-XX:MaxDirectMemorySize` eksplisit dan membatasi buffer streaming.
2. **Latensi transfer akibat humongous allocation:** Unduhan laporan mutasi bulanan yang memuat seluruh baris ke `List<Transaction>` lalu mengonversinya ke byte array CSV memicu `G1 Humongous Allocation` dan `Pause Full` 600 ms. Perbaikannya adalah memisahkan laporan berat ke Spring Batch dengan chunk streaming.
3. **Pemisahan peran (separation of duties):** Developer tidak diberi akses shell bebas ke pod produksi demi melindungi PII nasabah. Prosedur `jcmd` ditulis baku di `docs/operations/`, dieksekusi SRE terotorisasi, lalu artefak `.jfr` atau ringkasan Dominator Tree yang disanitasi diserahkan ke tim backend.

## Latihan

Kerjakan 4 latihan mandiri berikut tanpa melihat folder `solusi/`. Setiap file solusi berdiri sendiri dan dapat dijalankan langsung dengan Java 25 (`& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea <NamaFile>.java`).

1. **[Dasar]** **Latihan 1 — GC Pause Analyzer:** Buat class `GcPauseAnalyzer` yang menerima `List<Double>` sampel durasi pause GC (dalam milidetik), mengurutkan salinan daftar tanpa memutasi input, menghitung persentil p99 dengan rumus nearest-rank, dan membandingkannya terhadap ambang SLO 200 ms. Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md).
   - *Kriteria selesai:* `p99(List.of(10.0, 15.0, 220.0)) > 200.0` dan `p99(List.of(10.0, 15.0, 45.0)) <= 200.0` lulus saat dijalankan dengan `java -ea GcPauseAnalyzer.java` dan mencetak `LULUS GcPauseAnalyzer`.
2. **[Tantangan]** **Latihan 2 — Thread Dump Deadlock Scanner:** Buat class `ThreadDumpDeadlockScanner` dengan method `hasDeadlock(Map<String, String> waitingFor)` yang memodelkan graph tunggu antar-thread (misalnya `"T1" -> "T2"` berarti thread `T1` menunggu lock milik `T2`) dan mendeteksi keberadaan siklus yang menandakan deadlock. Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md).
   - *Kriteria selesai:* `hasDeadlock(Map.of("T1", "T2", "T2", "T1"))` mengembalikan `true`, `hasDeadlock(Map.of("T1", "T2"))` mengembalikan `false`, dan program mencetak `LULUS ThreadDumpDeadlockScanner` dengan `java -ea`.
3. **[Menengah]** **Latihan 3 — Bounded Retained Cache:** Buat class `BoundedRetainedCache` menggunakan `LinkedHashMap` mode *access order* (`accessOrder = true`) dan override `removeEldestEntry` agar ukuran cache dibatasi maksimal 2 entri sehingga entri terlama otomatis dieviksi (mencegah memory leak di Old Generation). Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md).
   - *Kriteria selesai:* Setelah memasukkan `"a"`, `"b"`, dan `"c"`, ukuran cache tepat `2`, kunci `"a"` sudah terhapus (`!cache.containsKey("a")`), dan program mencetak `LULUS BoundedRetainedCache` dengan `java -ea`.
4. **[Menengah]** **Latihan 4 — Jcmd Diagnostic Planner:** Buat class `JcmdDiagnosticPlanner` dengan method `plan(String symptom)` menggunakan Java `switch` expression yang memetakan `"memory-leak"` ke `"GC.heap_dump"`, `"deadlock"` ke `"Thread.print"`, dan gejala lainnya (seperti `"cpu-spike"`) ke `"JFR.start"`. Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md).
   - *Kriteria selesai:* Ketiga assertion untuk `"memory-leak"`, `"deadlock"`, dan `"cpu-spike"` lulus saat dijalankan dengan `java -ea JcmdDiagnosticPlanner.java` dan mencetak `LULUS JcmdDiagnosticPlanner`.

## Ringkasan

- **Memori total proses JVM (RSS)** mencakup Heap (Young/Old) plus Metaspace, Code Cache, Thread Stack, dan Direct Memory (off-heap).
- Di **JDK 25**, **G1GC** adalah default yang seimbang, **Generational ZGC** (satu-satunya mode sejak JEP 490) menawarkan pause sub-milidetik, dan **Parallel GC** cocok untuk batch throughput.
- Pantau **persentil p99** pada GC log (`-Xlog:gc*`), bukan rata-rata, untuk menangkap `G1 Humongous Allocation` dan `Pause Full`.
- **`ThreadMXBean` tidak memantau virtual thread**; gunakan JFR dan `Thread.dump_to_file -format=json` (dengan catatan JEP 491 sudah menghilangkan pinning `synchronized`).
- Pilih `jcmd` sesuai gejala: `GC.heap_dump` + **Eclipse MAT** untuk memory leak, `Thread.print` berjeda untuk deadlock, dan `JFR.start` + **JDK Mission Control** untuk CPU hotspot.
- Batasi cache in-memory dengan LRU/TTL (atau Caffeine/Redis) untuk mencegah memory leak di Old Generation.
- Di Kubernetes, set `-XX:MaxRAMPercentage=75.0` dan siapkan volume khusus sebelum mengaktifkan `-XX:+HeapDumpOnOutOfMemoryError`, serta lindungi `.hprof` layaknya backup data PII produksi.

## Referensi resmi

- [Java SE 25 HotSpot Virtual Machine Garbage Collection Tuning Guide](https://docs.oracle.com/en/java/javase/25/gctuning/toc.html)
- [The jcmd Command — JDK 25 Tool Specification](https://docs.oracle.com/en/java/javase/25/docs/specs/man/jcmd.html)
- [JDK 25 Documentation Home (termasuk Flight Recorder API Programmer's Guide)](https://docs.oracle.com/en/java/javase/25/)
- [JEP 474 — ZGC: Generational Mode by Default](https://openjdk.org/jeps/474)
- [JEP 490 — ZGC: Remove the Non-Generational Mode](https://openjdk.org/jeps/490)
- [JEP 491 — Synchronize Virtual Threads without Pinning](https://openjdk.org/jeps/491)
- [Eclipse Memory Analyzer (MAT) Official Site](https://eclipse.dev/mat/)
- [Spring Boot Actuator — Metrics Documentation](https://docs.spring.io/spring-boot/reference/actuator/metrics.html)

## Checkpoint capstone

Terapkan praktik modul ini ke **Milestone M5** pada [Capstone Mini Core Banking Bank Kenari](../../capstone-core-banking/README.md):

- [ ] Tambahkan dokumen review JVM di `docs/operations/` pada repository capstone yang memuat prosedur pengambilan dan sanitasi heap dump (`GC.heap_dump`), thread dump (`Thread.print` / `Thread.dump_to_file -format=json`), dan rekaman JFR (`JFR.start`) saat load test.
- [ ] Pastikan deployment container M5 menerapkan `-XX:MaxRAMPercentage=75.0`, rotasi GC log `-Xlog:gc*`, serta volume khusus untuk `-XX:HeapDumpPath` apabila `-XX:+HeapDumpOnOutOfMemoryError` diaktifkan.
- [ ] Audit seluruh bean singleton dan cache in-memory di modul `account`, `transaction`, `paymentgateway`, `batch`, dan `assistant` agar tidak ada `Map` tanpa batas kapasitas/TTL maupun cache saldo yang berisiko memicu inkonsistensi.
- [ ] Verifikasi metrik JVM melalui Spring Boot Actuator/Micrometer (`jvm.memory.used`, `jvm.gc.pause`, `jvm.threads.live`) dan pastikan seluruh test `kode/uji.ps1` di modul ini lulus.

---

← [51 · Reactive dengan WebFlux & R2DBC](../51-reactive-webflux-dan-r2dbc/README.md) · [Bagian VII](../README.md) · [Silabus](../../../SILABUS.md) · [53 · Kotlin untuk developer Spring (opsional)](../53-kotlin-untuk-developer-spring/README.md) →
