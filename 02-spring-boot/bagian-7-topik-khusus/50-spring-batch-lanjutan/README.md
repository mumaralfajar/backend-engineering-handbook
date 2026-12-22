# Modul 50 — Spring Batch Lanjutan di Spring Boot

> **Track:** Spring Boot (Java) · **Bagian VII:** Topik khusus track · **Level:** Lanjut · **Estimasi:** ±6 jam
>
> **Prasyarat:** [Modul 49 — AI/LLM](../../bagian-6-integrasi/49-ai-llm/README.md) · Project demo di `./kode/` berjalan mandiri dengan H2 in-memory (tanpa Docker); untuk beban production dan capstone, gunakan PostgreSQL dari [infra](../../../infra/README.md).

Di **Bank Kenari (PT Bank Kenari Nusantara)**, transaksi nasabah berjalan sepanjang jam operasional, sementara pembukuan resmi ditutup lewat proses End-of-Day (EOD). EOD menghitung akrual bunga harian, menjalankan kapitalisasi bulanan, memotong pajak dan biaya admin, mencocokkan subledger ke buku besar (General Ledger/GL), lalu memajukan **business date** hanya jika seluruh rekonsiliasi lolos. Bila proses ini ditulis sebagai loop tunggal di `@Scheduled` tanpa transaksi per potongan data dan metadata persisten, satu kegagalan jaringan di tengah eksekusi memaksa pengulangan dari nol—atau membukukan bunga dua kali.

Modul ini membedah Spring Batch 6 (Spring Boot 4.2, Java 25) untuk membangun pipeline EOD yang [idempotent](../../../05-lampiran/glosarium.md#idempotency): pemrosesan **chunk**, metadata `JobRepository`, **skip** dan **retry**, **partitioning** per cabang dengan [Virtual Threads](../../../05-lampiran/glosarium.md#virtual-threads), serta gerbang rekonsiliasi GL `2-1000` dan `2-1100` berstatus `COMPLETED_WITH_EXCEPTIONS`. Contoh kode merujuk ke [kode/bank-batch](kode/bank-batch/pom.xml) yang memisahkan job deklaratif Spring Batch 6 + H2 `JobRepository` (`KenariEodJobConfig.java`) dari simulasi REST in-memory (`EodBatchService.java`).

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Merancang pipeline batch deklaratif menggunakan `Job`, `Step`, `ItemReader`, `ItemProcessor`, dan `ItemWriter` dengan API Spring Batch 6.1 (termasuk pemisahan paket `org.springframework.batch.infrastructure` dan builder chunk fluent).
2. Menjelaskan cara `JobRepository` menyimpan metadata eksekusi (`BATCH_JOB_INSTANCE`, `BATCH_JOB_EXECUTION`, `BATCH_STEP_EXECUTION`, dan `ExecutionContext`) untuk menjamin restartability tanpa mengulang step yang sudah `COMPLETED`.
3. Menentukan strategi fault tolerance—batas rollback transaksi chunk, `skip` untuk data rekening tidak valid, dan `retry` untuk gangguan sementara seperti [deadlock](../../../05-lampiran/glosarium.md#deadlock)—secara tepat agar tidak memicu duplikasi posting atau menelan error sistemik.
4. Merancang **partitioning** berbasis kode cabang dan mengevaluasi trade-off pemakaian [Virtual Threads](../../../05-lampiran/glosarium.md#virtual-threads) terhadap kapasitas connection pool database dan risiko contention.
5. Menerapkan aturan cut-off **business date**, perhitungan akrual bunga berbasis [`BigDecimal`](../../../05-lampiran/glosarium.md#bigdecimal) tanpa pembulatan dini, serta gerbang rekonsiliasi GL `2-1000`/`2-1100` yang menahan perpindahan tanggal dengan status `COMPLETED_WITH_EXCEPTIONS` saat terjadi selisih.
6. Menguji eksekusi job Spring Batch melalui `JobOperator` serta memverifikasi alur crash-restart dan rekonsiliasi EOD menggunakan `MockMvc` pada Spring Boot Test.

## Konsep

### Masalah yang diselesaikan

Sistem perbankan modern memisahkan jalur **Online Transaction Processing (OLTP)** dari jalur **batch processing**. Jalur OLTP melayani setor, tarik, dan transfer dengan target latensi puluhan milidetik untuk satu atau dua rekening sekaligus. Sebaliknya, jalur EOD bekerja pada himpunan data raksasa lintas seluruh cabang—ratusan ribu hingga jutaan rekening—dengan kebutuhan konsistensi agregat dan auditabilitas penuh.

Mengapa loop `for` di dalam satu `@Transactional` gagal di skala perbankan? Empat alasan utamanya:

1. **Heap exhaustion:** Memuat seluruh rekening ke `List<Account>` di JVM memicu tekanan garbage collection hingga `OutOfMemoryError`.
2. **Transaksi raksasa:** Membungkus 500.000 `UPDATE` dalam satu transaksi menahan row lock puluhan menit, membengkakkan WAL/undo log PostgreSQL atau Oracle, dan memblokir OLTP pasca cut-off. Satu baris gagal memaksa [rollback](../../../05-lampiran/glosarium.md#rollback) seluruh 499.998 baris sebelumnya.
3. **Tanpa checkpoint:** Saat pod di-evict pada progres 70%, aplikasi polos tidak tahu rekening mana yang sudah dibukukan, sehingga rerun berisiko menggandakan bunga.
4. **Satu anomali melumpuhkan bank:** Data korup pada satu rekening tidak boleh menghentikan pelaporan seluruh bank, tetapi selisih buku besar tetap tidak boleh disembunyikan.

Spring Batch hadir sebagai [background job](../../../05-lampiran/glosarium.md#background-job) framework untuk mengatasi keempat masalah tersebut lewat chunking, metadata persisten, dan fault tolerance terpadu.

```mermaid
flowchart LR
    CUT["Cut-Off Business Date"] --> S1["Step 1: Akrual Bunga (Chunk 500)"]
    S1 --> S2["Step 2: Kapitalisasi (Partition Cabang)"]
    S2 --> S3["Step 3: Rekonsiliasi GL 2-1000 & 2-1100"]
    S3 -->|selisih = 0| ADV["Majukan Business Date"]
    S3 -->|selisih != 0| HOLD["COMPLETED_WITH_EXCEPTIONS (Tahan Date)"]
```

Diagram di atas menggambarkan tulang punggung EOD di Bank Kenari. Perhatikan bahwa proses dibagi menjadi beberapa `Step` berurutan dengan kontrak yang tegas: perhitungan akrual selesai lebih dulu sebelum kapitalisasi dijalankan secara terpartisi per cabang, dan perpindahan business date berada di balik gerbang rekonsiliasi GL.

### Arsitektur Spring Batch 6: Job, Step, dan chunk-oriented processing

**Job** adalah definisi keseluruhan proses batch (misalnya `kenariEodJob`) yang tersusun dari satu atau lebih **Step**. Setiap `Step` merupakan unit pekerjaan mandiri yang memiliki batas transaksi, statistik eksekusi (jumlah item dibaca, diproses, ditulis, di-skip, dan di-commit), serta status penyelesaian tersendiri.

Di dalam sebuah `Step`, Spring Batch menyediakan dua gaya implementasi: **Tasklet** (satu aksi tunggal seperti menghapus file sementara, menjalankan validasi pra-EOD, atau memanggil pengecekan gerbang rekonsiliasi) dan **chunk-oriented processing**. Pada chunk-oriented processing, data tidak dimuat sekaligus, melainkan dialirkan melalui siklus tiga komponen berikut:

- **`ItemReader<I>`** membaca satu item per panggilan `read()` dan mengembalikan `null` saat habis. Di production, gunakan `JdbcPagingItemReader` atau keyset pagination agar konsumsi heap tetap konstan.
- **`ItemProcessor<I, O>`** menjalankan aturan bisnis—di sini, akrual harian berbasis [`BigDecimal`](../../../05-lampiran/glosarium.md#bigdecimal). Nilai kembali `null` berarti item di-filter (dicatat di `filterCount`, bukan error).
- **`ItemWriter<O>`** menulis `Chunk<? extends O>` berisi sampai `N` item sekaligus dalam satu [transaksi](../../../05-lampiran/glosarium.md#transaksi).

Memilih ukuran chunk adalah trade-off antara throughput, memori, dan biaya rollback:

- Terlalu kecil (1–10) membuat overhead `COMMIT` dan update `JobRepository` mendominasi durasi.
- Terlalu besar (50.000) menahan row lock lebih lama, memicu deadlock, membebani heap, dan memperbesar biaya rollback saat satu item gagal.
- **Chunk 500** memberi titik awal seimbang untuk beban Bank Kenari: cukup besar untuk JDBC batching, tetapi cukup kecil untuk menjaga transaksi tetap singkat. Selalu verifikasi ulang angka ini dengan benchmark database production.

```java
// File: kode/bank-batch/src/main/java/com/example/belajar/KenariEodJobConfig.java
    @Bean
    public Step accrualChunkStep(
            JobRepository jobRepository,
            PlatformTransactionManager transactionManager,
            ItemReader<EodBatchService.AccountItem> accountItemReader,
            ItemProcessor<EodBatchService.AccountItem, EodBatchService.AccountItem> dailyAccrualProcessor,
            ItemWriter<EodBatchService.AccountItem> accrualItemWriter
    ) {
        return new StepBuilder("accrualChunkStep", jobRepository)
                .<EodBatchService.AccountItem, EodBatchService.AccountItem>chunk(500)
                .transactionManager(transactionManager)
                .reader(accountItemReader)
                .processor(dailyAccrualProcessor)
                .writer(accrualItemWriter)
                .build();
    }

    @Bean
    public Job kenariEodJob(JobRepository jobRepository, Step accrualChunkStep) {
        return new JobBuilder("kenariEodJob", jobRepository)
                .start(accrualChunkStep)
                .build();
    }
```

Perhatikan beberapa perubahan penting pada **Spring Batch 6.1.0** (baseline Spring Boot 4.2.0) yang terlihat langsung di `KenariEodJobConfig.java` dan sering mengejutkan developer yang terbiasa dengan Spring Batch 4 atau 5:

| Aspek | Spring Batch 5.x (lama) | Spring Batch 6.x (dipakai di modul ini) |
|---|---|---|
| Paket `Job`, `Step`, builder | `org.springframework.batch.core.*` | Dipisah lebih tegas ke `core.job.*`, `core.job.builder.*`, `core.step.*`, `core.step.builder.*`, `core.job.parameters.*` |
| Paket `ItemReader`/`Processor`/`Writer` | `org.springframework.batch.item.*` | `org.springframework.batch.infrastructure.item.*` |
| Signature chunk di `StepBuilder` | `.chunk(500, transactionManager)` | `.chunk(500).transactionManager(transactionManager)` (fluent `ChunkOrientedStepBuilder`) |
| Peluncur job utama | `JobLauncher` (sering dipisah dari `JobOperator`) | `JobOperator` memperluas `JobLauncher` dan menyediakan `start(...)` serta `recover(...)` |
| Tipe ID metadata | `Long` (nullable wrapper) | Primitif `long` pada entitas domain inti untuk mencegah ambiguity null |

> [!NOTE]
> Di `KenariEodJobConfig.java`, `accountItemReader()` memakai `ListItemReader` dengan tiga rekening fiktif (`9010000017`, `9010000018`, `9010000019`) dan `accrualItemWriter()` menyimpan hasil ke `AccrualCollector` di memori. Ini sengaja dipilih sebagai **offline stub** agar seluruh lifecycle Spring Batch 6 + H2 `JobRepository` dapat diverifikasi dalam hitungan detik tanpa PostgreSQL eksternal. Pada sistem production, `ItemReader` harus membaca dari database memakai paging/keyset yang aman terhadap restart, dan `ItemWriter` menulis lewat JDBC batch atau JPA ke tabel akrual dengan unique constraint.

### JobRepository, ExecutionContext, dan mekanisme restartability

Tanpa pencatatan status eksekusi yang persisten, chunk-oriented processing hanya menghemat memori tetapi tidak tahan crash. Di Spring Batch, **`JobRepository`** menyimpan empat entitas inti di tabel relasional (`BATCH_*`):

1. **`JobInstance`:** Identitas logis satu pelaksanaan job dari gabungan **nama job** dan **identifying `JobParameters`** (misalnya `kenariEodJob` + `businessDate=2026-12-17`).
2. **`JobExecution`:** Satu percobaan fisik untuk `JobInstance`. Jika percobaan pertama `FAILED`, restart pada `businessDate` sama membuat `JobExecution` baru yang tetap menunjuk ke `JobInstance` lama.
3. **`StepExecution`:** Catatan per `Step` (`status`, `readCount`, `writeCount`, `commitCount`, `rollbackCount`, dan `skipCount`).
4. **`ExecutionContext`:** Peta key-value yang di-commit bersama setiap chunk untuk menyimpan cursor terakhir agar step gagal dapat dilanjutkan tanpa mengulang dari awal.

```mermaid
sequenceDiagram
    participant Op as EOD Operator / Scheduler
    participant JO as JobOperator
    participant JR as JobRepository (H2 / PostgreSQL)
    participant S1 as Step 1: AKRUAL
    participant S2 as Step 2: KAPITALISASI

    Op->>JO: start(kenariEodJob, businessDate=2026-12-17)
    JO->>JR: Buat JobInstance & JobExecution #1
    JO->>S1: Eksekusi chunk demi chunk
    S1->>JR: Commit metadata (COMPLETED)
    JO->>S2: Eksekusi partisi cabang
    S2--xJR: Crash / gagal (status FAILED, simpan ExecutionContext)
    Op->>JO: restart(businessDate=2026-12-17)
    JO->>JR: Cek StepExecution terakhir per JobInstance
    JR-->>JO: S1=COMPLETED (skip), S2=FAILED (resume)
    JO->>S2: Lanjutkan dari ExecutionContext terakhir
    S2->>JR: Commit metadata (COMPLETED)
```

Mekanisme ini menuntut dua disiplin penting dalam perancangan:

- **Pilih `JobParameters` bisnis sebagai identifying:** Pakai `businessDate` (dan `cycleType` bila perlu). Hindari `timestamp`/`UUID` acak pada jadwal rutin agar tidak mematahkan perlindungan anti-duplikasi.
- **Skema `BATCH_*`:** Demo ini memakai H2 in-memory (`spring.batch.jdbc.initialize-schema=always`). Di PostgreSQL production, kelola DDL lewat Flyway dan setel `initialize-schema=never`.

> [!NOTE]
> Spring Boot menyediakan properti `spring.batch.job.enabled=false` yang kita aktifkan di `application.properties`. Tanpa setelan ini, Spring Boot otomatis menjalankan seluruh bean `Job` yang terdaftar saat aplikasi web mulai hidup—perilaku yang berbahaya untuk core banking karena restart deployment bisa langsung memicu EOD di luar jam cut-off.

### Fault tolerance: skip, retry, dan rollback transaksi chunk

Ketika sebuah chunk berisi 500 rekening sedang diproses dan terjadi exception pada rekening ke-217, apa yang dilakukan Spring Batch secara default? Tanpa konfigurasi fault tolerance, seluruh chunk di-rollback dan `Step` langsung berstatus `FAILED`. Untuk kegagalan fatal seperti koneksi database terputus permanen atau bug `NullPointerException` akibat schema salah, gagal cepat (fail-fast) memang perilaku yang diinginkan. Namun pada proses EOD nyata, ada dua kelas error berbeda yang menuntut perlakuan terpisah:

| Jenis gangguan | Contoh nyata di perbankan | Strategi tepat | Alasan |
|---|---|---|---|
| Data kotor / aturan bisnis individual | Kode produk tidak ditemukan, format akun rusak dari migrasi legacy | **Skip** (dengan `skipLimit` ketat dan `SkipListener`) | Mengulang data yang sama tidak akan pernah berhasil; catat ke antrean exception untuk investigasi operasional |
| Gangguan sementara (transient fault) | Deadlock database, timeout koneksi sesaat, `OptimisticLockingFailureException` | **Retry** (dengan batas percobaan & [backoff](../../../05-lampiran/glosarium.md#backoff)) | Rekeningnya valid; mencoba ulang setelah jeda singkat biasanya berhasil |
| Bug sistemik / ketidaksesuaian GL | Skema tabel berubah, `DataAccessResourceFailureException` berkepanjangan, saldo tidak seimbang | **Fail step** (jangan di-skip) | Men-skip error sistemik membuat ribuan rekening kehilangan akrual tanpa disadari |

Perhatikan cara Spring Batch mengeksekusi **rollback** saat **skip** terjadi di fase `ItemWriter`:

- Jika exception skippable terjadi di `ItemReader` atau `ItemProcessor`, item langsung dilewati dan chunk lanjut.
- Jika exception skippable terjadi di **`ItemWriter`**, Spring Batch me-rollback transaksi chunk lalu masuk ke mode **scan satu per satu** (commit size sementara `1`) untuk mengisolasi item bermasalah tanpa mengorbankan 499 item valid lainnya. Konsekuensinya, `ItemProcessor` dipanggil ulang—sehingga wajib bebas efek samping atau idempotent.

Pasang **`SkipListener`** untuk mencatat identitas rekening dan alasan error ke tabel `eod_skip_log`. Jika `skipLimit` terlampaui, biarkan step gagal agar anomali masif tertangkap operator. Pada Spring Batch 6 (selaras Spring Framework 7), `retryLimit` menghitung percobaan ulang setelah kegagalan pertama—verifikasi jumlah percobaan lewat integration test.

### Partitioning per cabang dan eksekusi paralel dengan Virtual Threads

Pemrosesan satu thread terhadap 1.000.000 rekening dengan rata-rata waktu proses 2 milidetik per rekening membutuhkan 2.000 detik (±33 menit), dan itu belum termasuk biaya tulis indeks, pajak, serta pembuatan e-statement. Bank Kenari memiliki jendela EOD yang terbatas sebelum jam buka transaksi cabang wilayah Indonesia Timur (Jayapura/WIT lebih awal 2 jam dibanding Jakarta/WIB).

Spring Batch menawarkan empat pola scaling utama: **multi-threaded step**, **parallel steps**, **partitioning** (lokal maupun remote), dan **remote chunking**. Perhatikan trade-off keempatnya:

1. **Multi-threaded step:** Beberapa thread berbagi satu `ItemReader`. Kelemahannya, **restartability rusak** karena penyelesaian lintas thread tidak membentuk offset tunggal yang aman di `ExecutionContext`.
2. **Parallel steps:** Menjalankan step berbeda secara serentak (misalnya ekspor laporan dan notifikasi); tidak membantu jika bottleneck berada di satu step kapitalisasi besar.
3. **Partitioning (`Partitioner` + `PartitionHandler`):** Manager step membagi data menjadi irisan saling lepas berdasarkan kode cabang (`CBG-JKT`, `CBG-MKS`, `CBG-JPR`) atau hash bucket. Setiap **worker step** punya reader, writer, dan baris `StepExecution` sendiri—sehingga **paralel sekaligus restartable**.
4. **Remote partitioning / remote chunking:** Menyebar partisi ke banyak pod via Kafka/RabbitMQ. Kompleksitas orkestrasi dan serialization-nya baru sepadan bila satu JVM sudah mentok CPU/memori.

```mermaid
flowchart TB
    M["Manager Step: capitalizeManagerStep"] --> P1["Partition CBG-JKT (Worker StepExecution #1)"]
    M --> P2["Partition CBG-MKS (Worker StepExecution #2)"]
    M --> P3["Partition CBG-JPR (Worker StepExecution #3)"]
    P1 --> VT["Virtual Threads / TaskExecutor"]
    P2 --> VT
    P3 --> VT
    VT --> DB[("PostgreSQL (HikariCP Pool Terbatas)")]
```

Di Java 25 LTS, [Virtual Threads](../../../05-lampiran/glosarium.md#virtual-threads) (dan perbaikan pinning `synchronized` lewat JEP 491 sejak Java 24) membuat task I/O-bound ringan dijalankan lewat `SimpleAsyncTaskExecutor` dengan `virtualThreads=true`. Namun ingat: **Virtual Threads murah di JVM, bukan di database**. Menjalankan 200 partisi serentak saat HikariCP hanya menyediakan 20 koneksi membuat 180 partisi mengantre, memicu timeout, dan memperparah contention pada tabel `BATCH_*` serta GL. Batasi konkurensi agar cocok dengan pool database, dan pakai **composite partitioning** (cabang + bucket hash) bila distribusi rekening timpang (data skew).

### Desain EOD Core Banking: cut-off, business date, akrual Actual/365, dan rekonsiliasi GL

Aspek tersulit pada EOD perbankan bukan kode Spring Batch-nya, melainkan **kebenaran akuntansi**. Tiga prinsip domain berikut diterapkan pada Bank Kenari (selaras dengan aturan bisnis `BR-15` hingga `BR-23` pada spesifikasi capstone):

**1. Pemisahan business date dan waktu sistem (`Clock`)**

Jam dinding server (`LocalDate.now()`) tidak pernah boleh dijadikan penentu tanggal pembukuan. Ketika jam melewati pukul **21:00 WIB** (cut-off harian), status hari menjadi `EOD_IN_PROGRESS`. Transaksi online yang datang pukul 21:05 WIB tetap diterima agar layanan mobile banking tidak mati, tetapi dibukukan ke **business date hari kerja berikutnya** (`valueDate` juga hari kerja berikutnya). Job EOD yang berjalan pukul 21:10 WIB tetap memproses jurnal dan saldo milik business date yang sedang ditutup, termasuk akhir pekan dan hari libur bank di mana akrual tetap dihitung per hari kalender.

**2. Presisi uang dan rekonsiliasi pembulatan (`BigDecimal`)**

Pada `KenariEodJobConfig.java`, bunga harian dihitung menggunakan [`BigDecimal`](../../../05-lampiran/glosarium.md#bigdecimal) dengan konvensi Actual/365 Fixed (`annualRate` `0.0365` dibagi `365`). Di capstone lengkap Bank Kenari (`BR-19` dan `BR-20`), perhitungan subledger per rekening menyimpan presisi hingga **scale 6** (`NUMERIC(19,6)` dengan `MathContext.DECIMAL128` dan `RoundingMode.HALF_EVEN`), sementara jurnal yang masuk ke General Ledger selalu menggunakan **scale 2** (rupiah dan sen penuh).

Mengapa pembulatan tidak boleh dilakukan ke `scale 2` langsung pada setiap baris akrual lalu dijumlahkan? Karena jika 100.000 rekening masing-masing menghasilkan bunga harian `Rp0,49` dan dibulatkan turun ke `Rp0,00` per baris, nasabah kehilangan Rp49.000 per hari; sebaliknya jika dibulatkan `HALF_UP` di setiap rekening, bank dapat membayarkan lebih banyak dari liabilitas sebenarnya. Invarian yang dipakai Bank Kenari adalah menyimpan pecahan di subledger `accrued_interest` dan memposting jurnal agregat harian dengan rumus:

`ROUND_DOWN(total accrued_interest seluruh rekening, scale 2) == saldo GL 2-1100`

Pecahan di bawah `Rp0,01` tidak hilang, melainkan terakumulasi di `accrued_interest` dan otomatis masuk ke jurnal GL begitu melewati satu sen penuh. Pada file demo `KenariEodJobConfig.java`, pembagian langsung memakai scale 2 `RoundingMode.DOWN` untuk menyederhanakan verifikasi tiga rekening contoh (`730000.00 → 73.00`, `365000.00 → 36.50`, `1095000.00 → 109.50`). Sedangkan di `EodBatchService.java`, Anda dapat melihat langsung bagaimana `sumAccruedRounded` melakukan `.setScale(2, RoundingMode.DOWN)` terhadap total nilai subledger (`3000.009 + 2000.000 = 5000.009 → 5000.00`) sebelum dibandingkan memakai `compareTo` dengan saldo GL `2-1100` (`5000.00`).

**3. Gerbang rekonsiliasi dan status `COMPLETED_WITH_EXCEPTIONS`**

Sebelum business date dimajukan satu hari kerja, step terakhir wajib memverifikasi minimal empat kecocokan:

- **Neraca saldo (trial balance):** Total debit seluruh akun GL sama dengan total kredit.
- **Kontrol tabungan:** Total `ledger_balance` seluruh subledger rekening sama dengan saldo GL `2-1000` (Tabungan nasabah).
- **Kontrol akrual bunga:** `ROUND_DOWN(total accrued_interest, scale 2)` sama dengan saldo GL `2-1100` (Bunga yang masih harus dibayar).
- **Settlement kanal eksternal:** Transaksi keluar BI-FAST dan pembayaran QRIS off-us cocok terhadap file settlement harian (disimulasikan melalui simulator di capstone M5).

Bila ada satu saja selisih tidak sama dengan nol, job **tidak boleh** memajukan business date. Status EOD ditandai **`COMPLETED_WITH_EXCEPTIONS`**—artinya seluruh pekerjaan komputasi step sebelumnya sudah selesai dan tersimpan, tetapi penutupan hari ditahan sampai tim back office menginvestigasi selisih dan menyetujui jurnal koreksi/reversal sesuai prinsip maker-checker.

## Praktik

Pada bagian praktik ini, kita membedah seluruh isi project [kode/bank-batch](kode/bank-batch/pom.xml) langkah demi langkah dan menjalankan pengujiannya di PowerShell.

### Langkah 1 · Memeriksa struktur project dan dependency Spring Boot 4.2 / Spring Batch 6.1

Susunan folder modul ini memisahkan project Spring Boot utama dari empat solusi latihan mandiri:

```text
50-spring-batch-lanjutan/
├── README.md
├── kode/
│   ├── uji.ps1
│   └── bank-batch/
│       ├── pom.xml
│       ├── mvnw / mvnw.cmd
│       └── src/
│           ├── main/java/com/example/belajar/
│           │   ├── BankBatchApplication.java
│           │   ├── KenariEodJobConfig.java
│           │   ├── EodBatchService.java
│           │   └── EodBatchController.java
│           ├── main/resources/application.properties
│           └── test/java/com/example/belajar/
│               └── BankBatchApplicationTests.java
└── solusi/
    ├── latihan-1/ChunkProcessorEngine.java
    ├── latihan-2/RestartableEodJobRepository.java
    ├── latihan-3/BranchPartitionPlanner.java
    └── latihan-4/EodReconciliationGate.java
```

Di `pom.xml`, kita menggunakan parent `spring-boot-starter-parent` versi `4.2.0` dan target `java.version` `25`. Dependency yang ter-resolve secara otomatis oleh BOM mencakup `spring-batch-core:6.1.0`, `spring-batch-infrastructure:6.1.0`, dan `h2:2.5.252`:

```xml
<!-- File: kode/bank-batch/pom.xml -->
    <parent>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-starter-parent</artifactId>
        <version>4.2.0</version>
        <relativePath/>
    </parent>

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
            <artifactId>spring-boot-starter-batch</artifactId>
        </dependency>
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-jdbc</artifactId>
        </dependency>
        <dependency>
            <groupId>com.h2database</groupId>
            <artifactId>h2</artifactId>
            <scope>runtime</scope>
        </dependency>
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-webmvc-test</artifactId>
            <scope>test</scope>
        </dependency>
    </dependencies>
```

Perhatikan pemakaian `spring-boot-starter-webmvc` dan `spring-boot-starter-webmvc-test`, bukan lagi starter `web`/`test` lawas dari generasi Spring Boot 3.x.

### Langkah 2 · Mengonfigurasi datasource H2 dan skema metadata JobRepository

Seluruh konfigurasi runtime demo berada di `application.properties`:

```properties
# File: kode/bank-batch/src/main/resources/application.properties
spring.datasource.url=jdbc:h2:mem:kenaribatch;DB_CLOSE_DELAY=-1
spring.datasource.driverClassName=org.h2.Driver
spring.datasource.username=sa
spring.datasource.password=
spring.batch.jdbc.initialize-schema=always
spring.batch.job.enabled=false
```

Tiga baris yang paling krusial untuk diperhatikan adalah:

- **`DB_CLOSE_DELAY=-1`** menjaga database H2 in-memory tetap hidup selama JVM masih berjalan, meskipun HikariCP sementara menutup koneksi. Tanpa parameter ini, tabel `BATCH_*` hilang seketika saat koneksi pertama ditutup.
- **`spring.batch.jdbc.initialize-schema=always`** memerintahkan Spring Boot mengeksekusi DDL bawaan Spring Batch (`schema-h2.sql`) saat startup sehingga `JobRepository` langsung memiliki tabel `BATCH_JOB_INSTANCE`, `BATCH_JOB_EXECUTION`, `BATCH_STEP_EXECUTION`, beserta sequence-nya.
- **`spring.batch.job.enabled=false`** memastikan `kenariEodJob` hanya dijalankan saat dipanggil secara eksplisit oleh `JobOperator` (bukan otomatis saat server boot).

### Langkah 3 · Membedah job deklaratif di KenariEodJobConfig.java

Kelas `KenariEodJobConfig` memperlihatkan definisi Spring Batch 6 yang sesungguhnya—lengkap dengan `ItemReader`, `ItemProcessor`, `ItemWriter`, `Step` ber-chunk 500, dan `Job` yang terhubung ke `JobRepository` H2:

```java
// File: kode/bank-batch/src/main/java/com/example/belajar/KenariEodJobConfig.java
@Configuration
public class KenariEodJobConfig {

    public static final class AccrualCollector {
        private final AtomicInteger processedCount = new AtomicInteger();
        private final List<EodBatchService.AccountItem> results = new CopyOnWriteArrayList<>();

        public void record(EodBatchService.AccountItem item) {
            results.add(item);
            processedCount.incrementAndGet();
        }

        public int getProcessedCount() {
            return processedCount.get();
        }

        public List<EodBatchService.AccountItem> getResults() {
            return List.copyOf(results);
        }

        public void reset() {
            results.clear();
            processedCount.set(0);
        }
    }

    @Bean
    public AccrualCollector accrualCollector() {
        return new AccrualCollector();
    }

    @Bean
    public ItemReader<EodBatchService.AccountItem> accountItemReader() {
        return new ListItemReader<>(List.of(
                new EodBatchService.AccountItem("9010000017", "CBG-JKT", new BigDecimal("730000.00"), BigDecimal.ZERO),
                new EodBatchService.AccountItem("9010000018", "CBG-BDG", new BigDecimal("365000.00"), BigDecimal.ZERO),
                new EodBatchService.AccountItem("9010000019", "CBG-SBY", new BigDecimal("1095000.00"), BigDecimal.ZERO)
        ));
    }

    @Bean
    public ItemProcessor<EodBatchService.AccountItem, EodBatchService.AccountItem> dailyAccrualProcessor() {
        BigDecimal annualRate = new BigDecimal("0.0365");
        BigDecimal daysInYear = new BigDecimal("365");
        return item -> {
            BigDecimal daily = item.balance()
                    .multiply(annualRate)
                    .divide(daysInYear, 2, RoundingMode.DOWN);
            return new EodBatchService.AccountItem(item.accountNo(), item.branchCode(), item.balance(), daily);
        };
    }

    @Bean
    public ItemWriter<EodBatchService.AccountItem> accrualItemWriter(AccrualCollector collector) {
        return chunk -> {
            for (EodBatchService.AccountItem item : chunk.getItems()) {
                collector.record(item);
            }
        };
    }
    // ... bean accrualChunkStep dan kenariEodJob seperti pada bagian Konsep
}
```

Beberapa detail desain patut dicatat:

1. **`AccrualCollector` thread-safe** memakai `AtomicInteger` dan `CopyOnWriteArrayList`. Di production, tulis langsung ke tabel `interest_accrual`, bukan ke heap.
2. **`ListItemReader` singleton** habis setelah satu eksekusi; pada job berulang, wajib pasang **`@StepScope`** agar dibuat ulang per `StepExecution`.
3. **`BigDecimal` dari `String`** dengan `RoundingMode.DOWN` eksplisit mencegah galat biner `double`. Di capstone M5, subledger tetap menyimpan scale 6 (`HALF_EVEN`).

### Langkah 4 · Menelusuri simulasi alur EOD, restart, dan rekonsiliasi di EodBatchService.java

Sambil `KenariEodJobConfig` mendemonstrasikan API Spring Batch 6 + H2 `JobRepository`, `EodBatchService` memodelkan perilaku tingkat tinggi dari alur EOD Bank Kenari menggunakan [`ConcurrentHashMap`](../../../05-lampiran/glosarium.md#concurrenthashmap) di memori agar skenario crash, restart, partisi cabang, dan gerbang selisih GL dapat dipicu lewat REST endpoint tanpa memodifikasi tabel secara manual:

```java
// File: kode/bank-batch/src/main/java/com/example/belajar/EodBatchService.java
@Service
public class EodBatchService {

    public record AccountItem(String accountNo, String branchCode, BigDecimal balance, BigDecimal accruedInterest) {}

    private final Map<String, List<String>> completedStepsByDate = new ConcurrentHashMap<>();
    private final Map<String, Integer> stepExecutionCount = new ConcurrentHashMap<>();

    public Map<String, Object> runEodJob(
            LocalDate businessDate,
            List<AccountItem> accounts,
            BigDecimal glSavings2100,
            BigDecimal glAccrued2110,
            boolean simulateCrashAtCapitalize) {
        String dateKey = businessDate.toString();
        List<String> completed = completedStepsByDate.computeIfAbsent(dateKey, k -> new ArrayList<>());

        if (!completed.contains("AKRUAL")) {
            stepExecutionCount.merge(dateKey + ":AKRUAL", 1, Integer::sum);
            // Chunk 500
            int chunks = (int) Math.ceil(accounts.size() / 500.0);
            completed.add("AKRUAL");
            if (simulateCrashAtCapitalize) {
                return Map.of(
                        "status", "FAILED",
                        "failedStep", "KAPITALISASI",
                        "chunksProcessed", chunks,
                        "businessDateAdvanced", false);
            }
        }

        if (!completed.contains("KAPITALISASI")) {
            stepExecutionCount.merge(dateKey + ":KAPITALISASI", 1, Integer::sum);
            // Partitioning per cabang
            Map<String, List<AccountItem>> partitions = new HashMap<>();
            for (AccountItem item : accounts) {
                partitions.computeIfAbsent(item.branchCode(), k -> new ArrayList<>()).add(item);
            }
            completed.add("KAPITALISASI");
        }

        BigDecimal sumSubledger = accounts.stream()
                .map(AccountItem::balance)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal sumAccruedRounded = accounts.stream()
                .map(AccountItem::accruedInterest)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.DOWN);

        boolean glMatched = sumSubledger.compareTo(glSavings2100) == 0
                && sumAccruedRounded.compareTo(glAccrued2110) == 0;

        if (!glMatched) {
            return Map.of(
                    "status", "COMPLETED_WITH_EXCEPTIONS",
                    "businessDate", businessDate.toString(),
                    "businessDateAdvanced", false,
                    "akrualRuns", stepExecutionCount.getOrDefault(dateKey + ":AKRUAL", 0));
        }

        completed.add("REKONSILIASI");
        return Map.of(
                "status", "COMPLETED",
                "businessDate", businessDate.plusDays(1).toString(),
                "businessDateAdvanced", true,
                "akrualRuns", stepExecutionCount.getOrDefault(dateKey + ":AKRUAL", 0));
    }
}
```

Perhatikan perbedaan kritis antara simulasi in-memory ini dengan arsitektur production:

- `completedStepsByDate` menyimpan `ArrayList` di dalam `ConcurrentHashMap`. Dalam lingkungan multi-thread sejati dengan dua pemicuan serentak untuk `businessDate` yang sama, `ArrayList` bukan struktur thread-safe dan dapat mengalami [race condition](../../../05-lampiran/glosarium.md#race-condition) (misalnya `AKRUAL` dieksekusi dua kali). Di production, **hanya `JobRepository` relasional (PostgreSQL)** dengan transaksi ACID dan unique constraint yang boleh memutuskan apakah sebuah step sudah selesai.
- Perhatikan juga baris `businessDate.plusDays(1)`: untuk menyederhanakan simulasi, tanggal maju satu hari kalender. Pada implementasi capstone Bank Kenari (`BR-17`), tanggal maju ke **hari kerja berikutnya** dengan melewatkan Sabtu, Minggu, dan daftar libur di tabel `business_calendar`.
- Sebaliknya, logika rekonsiliasi `sumSubledger.compareTo(glSavings2100) == 0 && sumAccruedRounded.compareTo(glAccrued2110) == 0` sudah mengikuti praktik benar: memakai `compareTo` (bukan `equals`) dan membulatkan total akrual sekali di akhir dengan `RoundingMode.DOWN` scale 2.

### Langkah 5 · Memverifikasi kontrak REST di EodBatchController.java dan skenario pengujian

Controller REST `EodBatchController` menyediakan pintu masuk pemicuan EOD simulasi di `/api/batch/eod/run`:

```java
// File: kode/bank-batch/src/main/java/com/example/belajar/EodBatchController.java
@RestController
@RequestMapping("/api/batch/eod")
public class EodBatchController {

    private final EodBatchService service;

    public EodBatchController(EodBatchService service) {
        this.service = service;
    }

    @PostMapping("/run")
    public Map<String, Object> run(@RequestBody Map<String, Object> req) {
        LocalDate date = LocalDate.parse(String.valueOf(req.getOrDefault("businessDate", "2026-12-17")));
        boolean crash = Boolean.TRUE.equals(req.get("simulateCrash"));
        BigDecimal gl2100 = new BigDecimal(String.valueOf(req.getOrDefault("gl2100", "1000000.00")));
        BigDecimal gl2110 = new BigDecimal(String.valueOf(req.getOrDefault("gl2110", "5000.00")));
        List<EodBatchService.AccountItem> items = List.of(
                new EodBatchService.AccountItem("1001", "JKT", new BigDecimal("600000.00"), new BigDecimal("3000.009")),
                new EodBatchService.AccountItem("1002", "BDG", new BigDecimal("400000.00"), new BigDecimal("2000.000")));
        return service.runEodJob(date, items, gl2100, gl2110, crash);
    }
}
```

Kedua jalur—simulasi REST dan eksekusi Spring Batch 6 nyata di H2—diuji langsung di `BankBatchApplicationTests.java`:

```java
// File: kode/bank-batch/src/test/java/com/example/belajar/BankBatchApplicationTests.java
    @Test
    void eodRestartableTidakMengulangStepSelesaiDanMenahanDateSaatSelisihGl() throws Exception {
        mockMvc.perform(post("/api/batch/eod/run")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"businessDate\":\"2026-12-17\",\"simulateCrash\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("FAILED"))
                .andExpect(jsonPath("$.businessDateAdvanced").value(false));

        // Restart dengan selisih GL: AKRUAL tidak diulang (akrualRuns == 1), businessDate ditahan
        mockMvc.perform(post("/api/batch/eod/run")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"businessDate\":\"2026-12-17\",\"simulateCrash\":false,\"gl2100\":\"999999.00\",\"gl2110\":\"5000.00\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("COMPLETED_WITH_EXCEPTIONS"))
                .andExpect(jsonPath("$.businessDateAdvanced").value(false))
                .andExpect(jsonPath("$.akrualRuns").value(1));

        // Rekonsiliasi cocok -> business date maju
        mockMvc.perform(post("/api/batch/eod/run")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"businessDate\":\"2026-12-17\",\"simulateCrash\":false,\"gl2100\":\"1000000.00\",\"gl2110\":\"5000.00\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("COMPLETED"))
                .andExpect(jsonPath("$.businessDateAdvanced").value(true))
                .andExpect(jsonPath("$.akrualRuns").value(1));
    }

    @Test
    void springBatchChunkJobTerekamDiH2JobRepository() throws Exception {
        accrualCollector.reset();
        var params = new JobParametersBuilder()
                .addString("businessDate", "2026-12-17")
                .toJobParameters();

        JobExecution execution = jobOperator.start(kenariEodJob, params);
        assertEquals(BatchStatus.COMPLETED, execution.getStatus());
        assertFalse(execution.getStepExecutions().isEmpty());

        StepExecution step = execution.getStepExecutions().iterator().next();
        assertEquals("accrualChunkStep", step.getStepName());
        assertEquals(3L, step.getReadCount());
        assertEquals(3L, step.getWriteCount());
        assertEquals(3, accrualCollector.getProcessedCount());
    }
```

### Menjalankan dan menguji

Jalankan skrip verifikasi otomatis modul dari direktori `02-spring-boot/bagian-7-topik-khusus/50-spring-batch-lanjutan/`:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Atau jalankan Maven Wrapper secara langsung untuk melihat log eksekusi Spring Batch 6 dan HikariCP H2 secara utuh:

```powershell
Push-Location .\kode\bank-batch
.\mvnw.cmd -B test
Pop-Location
```

Hasil yang diharapkan (ringkasan keluaran aktual):

```text
:: Spring Boot ::                (v4.2.0)
... TaskExecutorJobLauncher : Job: [SimpleJob: [name=kenariEodJob]] launched with the following parameters: [{JobParameter{name='businessDate', value=2026-12-17, type=class java.lang.String, identifying=true}}]
... AbstractStep            : Executing step: [accrualChunkStep]
... HikariPool              : HikariPool-1 - Added connection conn0: url=jdbc:h2:mem:kenaribatch user=SA
... AbstractStep            : Step: [accrualChunkStep] executed in ...ms
... TaskExecutorJobLauncher : Job: [SimpleJob: [name=kenariEodJob]] completed with the following parameters: [{JobParameter{name='businessDate', value=2026-12-17, type=class java.lang.String, identifying=true}}] and the following status: [COMPLETED] in ...ms
Tests run: 2, Failures: 0, Errors: 0, Skipped: 0
BUILD SUCCESS
```

Jika Anda menggunakan `.\kode\uji.ps1`, baris terakhir akan menampilkan:

```text
LULUS bank-batch
```

## Konvensi & best practice production

Tim engineering core banking memperlakukan job batch dengan standar ketat yang sama (bahkan lebih ketat) dibanding endpoint pembayaran publik, karena satu kesalahan batch berdampak pada seluruh portofolio nasabah dalam satu malam:

- **Idempotency di level database:** Selain `JobRepository`, pasang unique constraint `(business_date, account_id, step_name)` pada tabel target (`interest_accrual`) agar rerun chunk atau pemicuan darurat tidak pernah menggandakan posting.
- **Keyset pagination, bukan `OFFSET`:** `JdbcPagingItemReader` dengan `WHERE account_number > :lastKey ORDER BY account_number LIMIT 500` menjaga halaman akhir tetap cepat tanpa memindai ulang baris sebelumnya.
- **Selaraskan paralelisme dengan HikariCP:** Batasi partisi aktif memakai `Semaphore` atau ukuran pool di bawah `maximum-pool-size` agar slot koneksi OLTP dan metadata `JobRepository` tidak habis.
- **Observability dan alert:** Ekspos metrik Micrometer (`spring.batch.job`, `spring.batch.step`, `spring.batch.chunk.write`) ke Prometheus/Grafana; beri alert bila durasi melewati 70% SLA, `skipCount > 0`, atau muncul `COMPLETED_WITH_EXCEPTIONS`.
- **Otorisasi `EOD_OPERATOR` dan Flyway:** Hanya role `EOD_OPERATOR` yang boleh memicu atau me-restart EOD (tanpa hak mengubah jurnal manual), dan kelola tabel `BATCH_*` lewat migrasi Flyway dengan `initialize-schema=never`.
- **`@StepScope` untuk bean berparameter:** Reader/writer yang memegang state atau membaca `jobParameters`/`stepExecutionContext` wajib memakai `@StepScope` agar aman saat dijalankan paralel.

> [!IMPORTANT]
> **Di production:** Gunakan kombinasi `(business_date, account_id, step_name)` sebagai unique key pada tabel akrual/posting EOD agar pemrosesan ulang chunk terakhir setelah crash tidak pernah membukukan bunga dua kali. Simpan pula metadata `JobRepository` di database relasional yang sama (atau terkelola dalam transaksi terkoordinasi) dengan tabel bisnis—bukan H2 in-memory—dan jadwalkan backup serta kebijakan retensi untuk tabel `BATCH_*` agar tidak membengkak bertahun-tahun.

## Kesalahan umum (anti-pattern)

### 1. Memakai parameter acak (timestamp/UUID) pada setiap eksekusi job harian

```java
// Pseudo-code, tidak untuk dijalankan (salah)
JobParameters params = new JobParametersBuilder()
        .addString("businessDate", "2026-12-17")
        .addLong("runAt", System.currentTimeMillis()) // membuat JobInstance selalu baru!
        .toJobParameters();
jobOperator.start(kenariEodJob, params);
```

Akibatnya: setiap kali scheduler melakukan retry atau operator menekan tombol Run dua kali secara tidak sengaja, Spring Batch mengira itu adalah `JobInstance` yang berbeda. Perlindungan restartability dan anti-duplikasi dari `JobRepository` lumpuh total—step `AKRUAL` yang sudah `COMPLETED` akan dieksekusi ulang dari awal.

```java
// Pseudo-code, tidak untuk dijalankan (benar)
JobParameters params = new JobParametersBuilder()
        .addString("businessDate", businessDate.toString(), true) // identifying
        .addString("triggeredBy", operatorId, false)            // non-identifying audit metadata
        .toJobParameters();
jobOperator.start(kenariEodJob, params);
```

Parameter audit seperti `triggeredBy` diberi flag `identifying = false` sehingga tetap terekam di metadata `BATCH_JOB_EXECUTION_PARAMS` tanpa merusak identitas unik `businessDate`.

### 2. Menangkap exception di dalam `ItemProcessor` lalu mengembalikan `null`

```java
// Pseudo-code, tidak untuk dijalankan (salah)
return item -> {
    try {
        return calculateAccrual(item);
    } catch (Exception ex) {
        log.error("Gagal hitung {}", item.accountNo(), ex);
        return null; // diam-diam dianggap "filtered", bukan error/skip!
    }
};
```

Akibatnya: rekening yang gagal tidak masuk ke `skipCount`, tidak memicu `skipLimit`, tidak mengaktifkan retry untuk deadlock sementara, dan hilang dari laporan exception operasional. Job selesai hijau `COMPLETED`, padahal saldo akrual meleset tanpa jejak metrik.

```java
// Pseudo-code, tidak untuk dijalankan (benar)
return new StepBuilder("accrualChunkStep", jobRepository)
        .<AccountItem, AccountItem>chunk(500)
        .transactionManager(transactionManager)
        .reader(reader)
        .processor(dailyAccrualProcessor) // biarkan exception naik ke Spring Batch
        .writer(writer)
        .faultTolerant()
        .skip(InvalidProductRuleException.class)
        .skipLimit(10)
        .retry(TransientDataAccessException.class)
        .retryLimit(3)
        .listener(eodSkipAuditListener)
        .build();
```

### 3. Membulatkan bunga per rekening ke scale 2 lalu menjumlahkannya ke GL

```java
// Pseudo-code, tidak untuk dijalankan (salah)
BigDecimal dailyRoundedPerAccount = balance
        .multiply(annualRate)
        .divide(daysInYear, 2, RoundingMode.DOWN); // kehilangan fraksi di setiap rekening
```

Akibatnya: rekening bersaldo kecil bisa menerima akrual `Rp0,00` setiap hari walaupun bunga sebenarnya `Rp0,40` per hari (sekitar Rp12 per bulan). Saat dikalikan ratusan ribu rekening, total biaya bunga di GL `2-1100` menyimpang jauh dari ekspektasi auditor dan perhitungan kontrak produk.

```java
// Pseudo-code, tidak untuk dijalankan (benar — sesuai aturan BR-19/BR-20)
BigDecimal dailyAccrualScale6 = balance
        .multiply(annualRate)
        .divide(daysInYear, 6, RoundingMode.HALF_EVEN);
// Posting GL agregat = ROUND_DOWN(SUM(accrued_interest), 2) - posted_gl_before
```

### 4. Memakai `double` atau `equals()` pada validasi rekonsiliasi GL

```java
// Pseudo-code, tidak untuk dijalankan (salah)
boolean matched = glSavings2100.equals(sumSubledger); // 1000.0 vs 1000.00 -> FALSE!
```

Akibatnya: `new BigDecimal("1000.0").equals(new BigDecimal("1000.00"))` mengembalikan `false` karena skala berbeda, sehingga gerbang rekonsiliasi memicu false alarm `COMPLETED_WITH_EXCEPTIONS` pada malam tutup buku. Memakai tipe `double` lebih berbahaya lagi karena galat biner IEEE 754 menghasilkan selisih semu seperti `0.0000000001`.

```java
// File: kode/bank-batch/src/main/java/com/example/belajar/EodBatchService.java (pola benar)
boolean glMatched = sumSubledger.compareTo(glSavings2100) == 0
        && sumAccruedRounded.compareTo(glAccrued2110) == 0;
```

### 5. Memajukan business date secara otomatis di akhir job tanpa gerbang rekonsiliasi

```java
// Pseudo-code, tidak untuk dijalankan (salah)
public void afterJob(JobExecution execution) {
    // dijalankan baik saat COMPLETED maupun saat rekonsiliasi berselisih!
    businessDateService.advanceToNextWorkingDay();
}
```

Akibatnya: transaksi hari berikutnya dibuka di atas pembukuan yang belum seimbang. Saat tim keuangan baru menemukan selisih GL dua hari kemudian, penelusuran mutasi dan koreksi pajak/bunga mundur menjadi sangat mahal dan berisiko mengganggu audit regulator.

> [!WARNING]
> **Jebakan:** Memajukan business date secara otomatis di akhir job meskipun rekonsiliasi GL gagal akan mencemari pembukuan hari berikutnya dan membuat audit saldo tidak bisa ditelusuri. Pastikan langkah perpindahan business date berada di dalam flow kondisional Spring Batch (misalnya hanya dieksekusi bila `ExitStatus` step rekonsiliasi bernilai `COMPLETED`, bukan `COMPLETED_WITH_EXCEPTIONS`).

## Di dunia nyata

Di **Bank Kenari (PT Bank Kenari Nusantara)** yang melayani tiga kantor cabang lintas zona waktu—Jakarta (`Asia/Jakarta`, WIB), Makassar (`Asia/Makassar`, WITA), dan Jayapura (`Asia/Jayapura`, WIT)—jadwal EOD bukan sekadar masalah teknis JVM, melainkan orkestrasi lintas tim bisnis dan operasional. Cut-off ditetapkan serentak pukul **21:00 WIB** (22:00 WITA, 23:00 WIT). Begitu status hari masuk `EOD_IN_PROGRESS`, aplikasi mobile dan channel ATM tetap menerima transaksi dengan stempel `posted_at` aktual (UTC), sementara `business_date` transaksi baru otomatis diarahkan ke hari kerja berikutnya.

Di industri perbankan sungguhan, banyak sistem legacy masih menjalankan EOD dalam bentuk prosedur tersimpan (stored procedure) PL/SQL monolitik di Oracle atau skrip COBOL terjadwal di Control-M/Autosys. Ketika bank bermigrasi ke layanan mikro berbasis Spring Boot di atas PostgreSQL atau Oracle modern, pola Spring Batch yang dibahas di modul ini menjadi jembatan transisi paling umum karena menyediakan visibilitas status per step, audit trail eksekusi, dan integrasi natural dengan orkestrator modern (seperti Airflow, Argo Workflows, atau scheduler Kubernetes).

Beberapa kenyataan operasional yang perlu Anda siapkan sejak desain awal:

- **EOD akhir bulan lebih berat:** Sesuai `BR-23`, urutannya menjadi akrual → kapitalisasi (`ROUND_DOWN` scale 2, sisa pecahan dibawa) → PPh final bunga (parameter terkonfigurasi) → biaya admin → posting GL → rekonsiliasi → e-statement PDF. Pisahkan pembuatan PDF ke job asinkron pasca business date maju.
- **Koordinasi multi-pod:** Pakai `CronJob` Kubernetes dengan `concurrencyPolicy: Forbid` atau leader election agar dua pod tidak memicu `kenariEodJob` bersamaan.
- **Runbook operator:** Status `FAILED`/`COMPLETED_WITH_EXCEPTIONS` wajib memiliki prosedur baku untuk restart, skip terotorisasi, dan jurnal reversal (`BR-09`) tanpa `UPDATE`/`DELETE` langsung ke buku besar.

## Latihan

Kerjakan keempat latihan mandiri berikut tanpa melihat folder `solusi/`. Jalankan solusi Anda memakai JDK 25 dengan flag assertion aktif (`-ea`): `& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea <NamaFile>.java`.

1. **[Dasar] Chunk Processor Engine** — Implementasikan fungsi `countCommits(int totalItems, int chunkSize)` untuk menghitung berapa kali transaksi database di-commit saat memproses daftar rekening dengan ukuran chunk 500 (tangani juga kasus `totalItems == 0` dan sisa chunk tidak genap). Bandingkan hasilnya dengan [solusi/latihan-1](solusi/latihan-1/README.md).
   - *Kriteria selesai:* `countCommits(1250, 500)` mengembalikan `3`, `countCommits(1000, 500)` mengembalikan `2`, dan program mencetak `LULUS ChunkProcessorEngine` dengan flag `-ea`.
2. **[Menengah] Restartable EOD JobRepository** — Simulasikan mekanisme restart Spring Batch dengan daftar step berurutan `["AKRUAL", "KAPITALISASI", "REKONSILIASI"]` dan himpunan status selesai awal `{"AKRUAL"}`. Pastikan saat restart, step yang sudah `COMPLETED` dilewati dan tidak dieksekusi ulang. Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md).
   - *Kriteria selesai:* Daftar step yang dieksekusi saat restart tepat bernilai `["KAPITALISASI", "REKONSILIASI"]` dan program mencetak `LULUS RestartableEodJobRepository` dengan flag `-ea`.
3. **[Menengah] Branch Partition Planner** — Kelompokkan daftar rekening fiktif berdasarkan kode cabang (`JKT`, `BDG`, dan seterusnya) menggunakan Java Stream API (`Collectors.groupingBy`) sebagai dasar input `Partitioner` per cabang. Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md).
   - *Kriteria selesai:* Partisi `"JKT"` berisi tepat 2 rekening, partisi `"BDG"` berisi tepat 1 rekening, dan program mencetak `LULUS BranchPartitionPlanner` dengan flag `-ea`.
4. **[Tantangan] EOD Reconciliation Gate** — Tulis evaluator gerbang rekonsiliasi `evaluate(BigDecimal subledger, BigDecimal gl)` yang membandingkan nominal menggunakan `compareTo` (tahan perbedaan scale seperti `1000.0` vs `1000.00`), mengembalikan `COMPLETED` hanya bila selisih nol, dan mengembalikan `COMPLETED_WITH_EXCEPTIONS` bila terjadi selisih sekecil apa pun. Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md).
   - *Kriteria selesai:* Input `(1000.00, 1000.00)` menghasilkan `"COMPLETED"`, input `(1000.00, 990.00)` menghasilkan `"COMPLETED_WITH_EXCEPTIONS"`, dan program mencetak `LULUS EodReconciliationGate` dengan flag `-ea`.

## Ringkasan

- **Chunk-oriented processing** (`ItemReader` → `ItemProcessor` → `ItemWriter`) mencegah `OutOfMemoryError` dan transaksi raksasa lewat commit/rollback per chunk 500.
- **Spring Batch 6.1** (Spring Boot 4.2 / Java 25) memisahkan interface item ke paket `org.springframework.batch.infrastructure.item`, memakai `.chunk(500).transactionManager(transactionManager)`, dan menyatukan peluncuran serta recovery di `JobOperator`.
- **`JobRepository`** menyimpan `JobInstance`, `JobExecution`, `StepExecution`, dan `ExecutionContext` di tabel `BATCH_*` agar step `COMPLETED` tidak diulang saat restart; pakai parameter bisnis (`businessDate`) sebagai identifying.
- **Fault tolerance:** pakai `skip` (`skipLimit` + `SkipListener`) untuk data korup, `retry` untuk deadlock/error sementara, dan fail-fast untuk error sistemik. Skip di `ItemWriter` memicu rollback chunk lalu scan satu per satu.
- **Partitioning per cabang** mendukung eksekusi paralel (termasuk Virtual Threads Java 25) sambil menjaga restartability; batasi konkurensi sesuai pool HikariCP dan tangani data skew.
- **Rekonsiliasi GL & business date:** gunakan `BigDecimal` (subledger scale 6, bandingkan dengan `compareTo`) dan tahan perpindahan tanggal berstatus `COMPLETED_WITH_EXCEPTIONS` bila ada selisih terhadap GL `2-1000`/`2-1100`.
- **Demo vs production:** `KenariEodJobConfig` memakai H2 + `ListItemReader` dan `EodBatchService` memakai `ConcurrentHashMap` sebagai simulasi; di production, gunakan PostgreSQL/Oracle, `@StepScope` paging reader, dan unique key `(business_date, account_id, step_name)`.

## Referensi resmi

- [Spring Batch Reference Documentation](https://docs.spring.io/spring-batch/reference/) — Arsitektur inti, domain language (`Job`, `Step`, `JobRepository`, `JobOperator`), konfigurasi chunk, dan panduan migrasi Spring Batch 6.
- [Spring Batch: Configuring and Running a Job](https://docs.spring.io/spring-batch/reference/job/configuring.html) — Pengaturan `JobParameters`, restartability, dan `JobOperator`.
- [Spring Batch: Configuring a Step (Skip & Retry)](https://docs.spring.io/spring-batch/reference/step/chunk-oriented-processing/configuring.html) — Perilaku rollback chunk, `skipLimit`, `retryLimit`, dan listener.
- [Spring Batch: Scaling and Parallel Processing](https://docs.spring.io/spring-batch/reference/scalability.html) — Pola `Partitioner`, `PartitionHandler`, multi-threaded step, dan remote partitioning.
- [Spring Batch: Meta-Data Schema (`schema-h2.sql` & PostgreSQL)](https://docs.spring.io/spring-batch/reference/schema-appendix.html) — Definisi tabel `BATCH_*` dan praktik initialization script.
- [Spring Boot Reference Documentation](https://docs.spring.io/spring-boot/index.html) — Auto-configuration `spring-boot-starter-batch` dan properti `spring.batch.job.enabled`.
- [Oracle Java SE 25 Core Libraries — Virtual Threads Guide](https://docs.oracle.com/en/java/javase/25/core/virtual-threads.html) — Arsitektur Virtual Threads, carrier thread, dan panduan adopsi di Java 25.

## Checkpoint capstone

Terapkan pola dari modul ini ke [Capstone Mini Core Banking M5](../../capstone-core-banking/README.md):

- [ ] Job EOD Spring Batch 6 memakai chunk size terkonfigurasi (default `500`), reader `@StepScope` berbasis keyset pagination ke PostgreSQL, serta writer idempotent dengan unique key `(business_date, account_id, step_name)`.
- [ ] Partitioning kapitalisasi dibagi berdasarkan kode cabang (atau kombinasi cabang + bucket hash untuk menghindari data skew) dengan batas paralelisme yang selaras terhadap pool HikariCP.
- [ ] Pengujian integrasi membuktikan restartability: ketika step kapitalisasi gagal di tengah eksekusi, restart untuk `businessDate` yang sama tidak mengulang step akrual yang sudah `COMPLETED`.
- [ ] Gerbang rekonsiliasi memverifikasi trial balance, subledger tabungan vs GL `2-1000`, `ROUND_DOWN(total accrued_interest, 2)` vs GL `2-1100`, serta settlement BI-FAST/QRIS; saat terjadi selisih, status menjadi `COMPLETED_WITH_EXCEPTIONS` dan `businessDate` tidak maju.
- [ ] Skema metadata `BATCH_*` dikelola lewat migrasi Flyway dengan `spring.batch.job.enabled=false` dan endpoint pemicuan EOD dilindungi otorisasi role `EOD_OPERATOR`.

---

← [49 · AI/LLM](../../bagian-6-integrasi/49-ai-llm/README.md) · [Bagian VII](../README.md) · [Silabus](../../../SILABUS.md) · [51 · Reactive dengan WebFlux & R2DBC](../51-reactive-webflux-dan-r2dbc/README.md) →
