# Modul 31 · Background jobs & scheduling

> **Track:** Spring Boot (Java) · **Bagian III:** Production-ready · **Level:** Menengah · **Estimasi:** ±5 jam
>
> **Prasyarat:** [Modul 30 · Caching](../30-caching/README.md), [Modul 25 · Data access: transaksi, concurrency & idempotency](../../bagian-2-fondasi-framework/25-data-access-transaksi-concurrency-dan-idempotency/README.md)

Tidak semua pekerjaan di sistem perbankan boleh berjalan di dalam siklus request-response HTTP. Pada **Bank Kenari (PT Bank Kenari Nusantara)**, perhitungan bunga harian untuk puluhan ribu rekening tabungan, penagihan biaya administrasi bulanan, pembuatan e-statement PDF, hingga rekonsiliasi buku besar harus berjalan di belakang layar pada jam operasional tertentu—sering kali ketika aplikasi di-deploy di lebih dari satu pod Kubernetes.

Modul ini membedah cara merancang [background job](../../../05-lampiran/glosarium.md#background-job) dan [scheduler](../../../05-lampiran/glosarium.md#scheduler) yang aman untuk lingkungan production: mulai dari penjadwalan `@Scheduled` dengan [cron expression](../../../05-lampiran/glosarium.md#cron-expression), pencegahan eksekusi ganda lintas pod menggunakan pola ShedLock, pemrosesan batch berukuran besar dengan konsep Spring Batch, jaminan [idempotency](../../../05-lampiran/glosarium.md#idempotency) pada akrual bunga harian (`BR-19`), strategi [retry](../../../05-lampiran/glosarium.md#retry) ber-[backoff](../../../05-lampiran/glosarium.md#backoff) eksponensial beserta [DLQ](../../../05-lampiran/glosarium.md#dlq), hingga [graceful shutdown](../../../05-lampiran/glosarium.md#graceful-shutdown) saat container dimatikan.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Mengonfigurasi penjadwalan berkala dengan `@Scheduled` dan [cron expression](../../../05-lampiran/glosarium.md#cron-expression) berzona waktu eksplisit, serta mencegah eksekusi ganda lintas pod memakai pola distributed lock ala ShedLock.
2. Membedakan pendekatan penjadwalan in-process sederhana, Spring Batch (`Job`, `Step`, `ItemReader`, `ItemProcessor`, `ItemWriter`), dan engine antrean terdistribusi berdasarkan kebutuhan volume data dan restartability.
3. Merancang akrual bunga harian yang idempoten (`BR-19`) dengan kunci unik `(account_number, business_date)` serta memisahkan `businessDate` dari `systemDate` saat memajukan tanggal kerja bank.
4. Mengelola kegagalan sebagian pada batch menggunakan [retry](../../../05-lampiran/glosarium.md#retry) ber-[backoff](../../../05-lampiran/glosarium.md#backoff) eksponensial, isolasi item bermasalah ke [DLQ](../../../05-lampiran/glosarium.md#dlq), dan [graceful shutdown](../../../05-lampiran/glosarium.md#graceful-shutdown).
5. Mengimplementasikan dan menguji alur End of Day (EOD) Bank Kenari melalui endpoint operasional berbasis [Problem Details](../../../05-lampiran/glosarium.md#problem-details) (`409 Conflict`) serta test integrasi `MockMvc`.

## Konsep

### Masalah yang diselesaikan

Ketika Anda baru membangun fitur akrual bunga harian untuk 50 rekening uji coba, memanggil satu endpoint `POST /api/v1/eod/run` yang meloop seluruh rekening di dalam satu method `@Transactional` tampak bekerja tanpa hambatan. Namun begitu sistem Bank Kenari melayani 50.000 atau 500.000 rekening tabungan di lingkungan production, pendekatan naif tersebut runtuh di empat titik sekaligus.

Pertama, batas waktu (timeout) HTTP. Load balancer, API gateway, maupun browser client umumnya memutus koneksi setelah 30 hingga 60 detik. Proses EOD yang memakan waktu 12 menit tidak mungkin ditunggu oleh koneksi HTTP sinkron; pekerjaan berat wajib berjalan di luar jalur request-response sebagai [background job](../../../05-lampiran/glosarium.md#background-job).

Kedua, duplikasi eksekusi di arsitektur multi-pod. Di Kubernetes atau cluster VM, aplikasi Spring Boot biasanya berjalan dalam 2 hingga 3 replika pod untuk menjaga ketersediaan tinggi. Anotasi `@Scheduled` bersifat lokal di dalam satu JVM. Tanpa mekanisme koordinasi eksternal, ketiga pod akan men-trigger job EOD pada detik yang sama (`23:55:00 WIB`), sehingga nasabah berisiko menerima akrual bunga tiga kali lipat pada malam yang sama.

Ketiga, kegagalan parsial dan transaksi raksasa. Jika 50.000 rekening diproses dalam satu transaksi database tunggal, lalu koneksi terputus atau satu rekening memiliki konfigurasi produk yang rusak pada iterasi ke-49.500, seluruh transaksi akan di-rollback. Mengulang dari awal membuang waktu komputasi dan menahan row lock terlalu lama, sedangkan mengeksekusi ulang tanpa [idempotency](../../../05-lampiran/glosarium.md#idempotency) akan menggandakan pembukuan pada 49.500 rekening pertama.

Keempat, ketergantungan pada jam sistem (`LocalDate.now()`). Proses EOD bank tidak selalu selesai sebelum tengah malam. Apabila job EOD tanggal kerja `2026-06-15` gagal pada pukul `23:58 WIB` dan baru di-restart oleh operator pada pukul `00:10 WIB` tanggal `2026-06-16`, kode yang membaca `LocalDate.now()` akan membukukan bunga ke tanggal yang keliru dan merusak rekonsiliasi General Ledger.

### Dari `@Scheduled` in-process ke ShedLock terdistribusi

Spring Framework menyediakan mekanisme penjadwalan bawaan melalui anotasi `@EnableScheduling` dan `@Scheduled`. Secara konsep, [scheduler](../../../05-lampiran/glosarium.md#scheduler) internal Spring membaca metadata jadwal pada saat startup dan mendaftarkan tugas tersebut ke `TaskScheduler`.

Ada tiga mode pemicu utama pada `@Scheduled` yang perlu Anda bedakan trade-off-nya:

| Atribut | Perilaku eksekusi | Kapan dipakai | Risiko jika salah pilih |
|---|---|---|---|
| `fixedDelay` | Menunggu N milidetik **setelah** eksekusi sebelumnya selesai | Polling antrean lokal atau sinkronisasi berkala yang tidak boleh tumpang tindih di satu pod | Interval bergeser tergantung lama proses |
| `fixedRate` | Memicu setiap N milidetik sejak **awal** eksekusi sebelumnya | Pengambilan metrik atau heartbeat ringan berdurasi jauh lebih pendek dari interval | Tugas menumpuk di thread pool jika durasi melebihi interval |
| `cron` | Mengikuti pola [cron expression](../../../05-lampiran/glosarium.md#cron-expression) pada kalender dan zona waktu tertentu | Job bisnis terjadwal seperti EOD `23:55 WIB` atau laporan mingguan | Bergantung pada zona waktu default OS container jika `zone` tidak ditulis eksplisit |

Pada Spring Boot, `TaskScheduler` default hanya memiliki **satu thread** (`spring.task.scheduling.pool.size=1`). Artinya, jika Anda memiliki dua method `@Scheduled`—misalnya job EOD yang berjalan 10 menit dan job pengiriman notifikasi OTP terjadwal setiap 5 detik—job notifikasi akan terblokir total selama job EOD masih berjalan. Di lingkungan production, ukuran pool thread penjadwalan harus dinaikkan secara sadar sesuai jumlah job independen yang berjalan bersamaan.

Namun menaikkan jumlah thread di dalam satu JVM hanya menyelesaikan persaingan lokal, bukan persaingan antar-pod. Ketika aplikasi di-deploy ke 3 pod Kubernetes, masing-masing pod memiliki `TaskScheduler` sendiri. Untuk memastikan hanya satu pod yang benar-benar menjalankan job pada satu siklus waktu, kita membutuhkan distributed lock dengan masa sewa (lease), dan di ekosistem Spring Boot standar industrinya adalah **ShedLock**.

```mermaid
flowchart LR
    CRON["Trigger @Scheduled (Cron 23:55 WIB)"] --> LOCK{"ShedLock Lease Tersedia?"}
    LOCK -->|"Sudah dipegang pod lain"| SKIP["Lewati Eksekusi"]
    LOCK -->|"Berhasil akuisisi"| STEP1["Step 1: Akrual Bunga BR-19"]
    STEP1 --> STEP2["Step 2: Roll Business Date"]
    STEP2 --> REL["Lepas Lock / Tunggu lockAtLeastFor"]
```

Cara kerja ShedLock sangat ringkas dan tidak memerlukan consensus cluster yang rumit seperti ZooKeeper: ia memanfaatkan penyimpanan bersama yang sudah ada, seperti tabel `shedlock` di PostgreSQL atau key di Redis. Tabel `shedlock` hanya berisi empat kolom: `name` (primary key nama job), `lock_until` (timestamp batas masa sewa), `locked_at` (waktu akuisisi), dan `locked_by` (identitas pod atau hostname).

Saat ketiga pod bangun pada pukul `23:55:00 WIB`, ketiganya mencoba menjalankan query atomik `INSERT` atau `UPDATE ... WHERE name = ? AND lock_until <= now()` ke database. Database menjamin hanya satu transaksi yang berhasil memperbarui baris tersebut. Dua pod lainnya melihat baris yang terkunci lalu langsung keluar tanpa melempar error, sementara pod pemenang melanjutkan eksekusi job.

Dua parameter krusial pada ShedLock menentukan keamanan lock di production:

1. **`lockAtMostFor`:** batas waktu maksimal lock dianggap sah apabila pod pemenang tiba-tiba mati mendadak (`SIGKILL` atau OOMKilled) sebelum sempat melepas lock. Nilai ini **wajib lebih besar** daripada durasi terlama job dalam kondisi normal, tetapi cukup singkat agar job bisa diambil alih oleh pod lain pada siklus berikutnya jika pod pertama crash.
2. **`lockAtLeastFor`:** batas waktu minimal lock ditahan meskipun job selesai sangat cepat (misalnya 200 milidetik). Tanpa parameter ini, jika jam sistem antar-pod berselisih beberapa ratus milidetik (clock skew), pod pertama bisa melepas lock sebelum pod kedua selesai mencoba akuisisi, sehingga pod kedua mengira lock sudah bebas dan menjalankan job yang sama untuk kedua kalinya.

Penting untuk membedakan antara **lab unit/in-memory offline** pada modul ini dan **adapter infrastruktur nyata** di production. Di project latihan `kode/bank-jobs`, `KenariEodJobService` mensimulasikan mekanisme lease lock ala ShedLock di dalam memori menggunakan `synchronized`, `Clock`, `lockOwner`, dan `lockUntil` agar Anda dapat menjalankan seluruh skenario contention dan pengujian `MockMvc` secara offline tanpa memerlukan instance PostgreSQL atau Redis yang aktif. Di production, mekanisme ini digantikan oleh `net.javacrumbs.shedlock:shedlock-spring` bersama `JdbcTemplateLockProvider` (PostgreSQL) atau `RedisLockProvider`.

Berikut adalah implementasi pola lease lock berbasis `Clock` di `KenariEodJobService`:

```java
// File: src/main/java/com/example/belajar/jobs/KenariEodJobService.java
    public synchronized boolean tryAcquireLock(String owner, Duration lease) {
        Instant now = Instant.now(clock);
        if (lockOwner != null && now.isBefore(lockUntil) && !lockOwner.equals(owner)) {
            return false;
        }
        lockOwner = owner;
        lockUntil = now.plus(lease);
        return true;
    }

    public synchronized void releaseLock(String owner) {
        if (owner.equals(lockOwner)) {
            lockOwner = null;
            lockUntil = Instant.EPOCH;
        }
    }
```

Perhatikan penggunaan `java.time.Clock` yang di-inject lewat constructor. Dengan menyuntikkan `Clock`, unit test dapat memajukan waktu secara deterministik menggunakan `Clock.fixed(...)` untuk membuktikan bahwa pod lain ditolak saat `now.isBefore(lockUntil)` bernilai `true`, dan diizinkan mengambil alih lock begitu masa sewa berakhir—tanpa pernah memanggil `Thread.sleep(...)` yang membuat test lambat dan rapuh.

### Spring Batch: `Job`, `Step`, chunk processing, dan restartability

ShedLock menjawab pertanyaan *"pod mana yang boleh berjalan"*, tetapi belum menjawab pertanyaan *"bagaimana memproses 500.000 baris rekening tanpa kehabisan memori dan bagaimana melanjutkan dari titik kegagalan"*. Di sinilah **Spring Batch** berperan.

Spring Batch memodelkan satu alur pekerjaan besar sebagai `Job` yang tersusun atas satu atau lebih `Step` berurutan. Di Bank Kenari, sebuah `EodJob` dapat terdiri dari `accrualStep`, `feeStep`, `glPostingStep`, dan `rollDateStep`. Setiap `Step` yang memproses data bervolume besar menggunakan model **chunk-oriented processing** dengan tiga komponen terpisah:

1. **`ItemReader`:** membaca data secara bertahap (misalnya per halaman atau cursor database, bukan `findAll()` ke memori sekaligus).
2. **`ItemProcessor`:** menerapkan aturan bisnis per item, misalnya menghitung bunga harian `BR-19` atau memvalidasi status rekening.
3. **`ItemWriter`:** menulis satu kelompok hasil (satu chunk, misalnya 500 rekening) sekaligus dalam **satu transaksi database** yang ringkas.

Dengan ukuran chunk 500 untuk 50.000 rekening, Spring Batch mengeksekusi 100 transaksi kecil yang cepat dan ramah terhadap memori heap JVM. Jika pod mengalami crash pada rekening ke-32.150, 32.000 rekening dari 64 chunk pertama sudah ter-commit aman di database, dan Spring Batch mencatat posisi progres tersebut ke dalam tabel metadata resminya (`BATCH_JOB_INSTANCE`, `BATCH_JOB_EXECUTION`, `BATCH_STEP_EXECUTION`) di PostgreSQL. Ketika operator me-restart `Job` dengan `JobParameters` yang sama (misalnya `businessDate=2026-06-15`), Spring Batch membaca metadata eksekusi terakhir dan melanjutkan proses dari chunk ke-65, bukan mengulang dari rekening pertama.

Perlu dicatat perbedaan cakupan antar-pendekatan agar Anda tidak melakukan over-engineering pada kasus sederhana maupun under-engineering pada volume besar:

| Pendekatan | Cocok untuk | Kelebihan | Keterbatasan |
|---|---|---|---|
| `@Scheduled` polos | Tugas internal ringan di single-instance (pembersihan cache lokal) | Nol dependency tambahan | Duplikat di multi-pod, tidak ada chunking atau restartability |
| `@Scheduled` + ShedLock | Job periodik ringkas di multi-pod yang idempoten | Ringan, hanya butuh 1 tabel/key lock | Tidak melacak progres per chunk bila job crash di tengah jalan |
| Spring Batch (+ ShedLock) | Batch bervolume besar (EOD, rekonsiliasi, migrasi data, e-statement) | Chunk transaction, skip/retry policy, restartability via `JobRepository` | Membutuhkan tabel metadata batch dan kurva belajar konfigurasi `Job`/`Step` |
| Distributed Job Queue (BullMQ Redis, Hangfire, Quartz) | Tugas ad-hoc per event user (kirim email, generate laporan per request) | Antrean dinamis, dashboard/retry per pesan, worker scaling horizontal | Infrastruktur broker/storage tambahan untuk manajemen antrean |

Di track lain seperti ASP.NET Core, peran ini sering ditangani oleh `BackgroundService` atau Hangfire/Quartz.NET, sedangkan di ekosistem Node.js/NestJS umumnya memakai BullMQ di atas Redis. Pada Spring Boot, kombinasi `@Scheduled` + ShedLock + Spring Batch (atau message broker seperti Kafka pada Modul 32 untuk tugas berbasis event) menjadi fondasi utama pemrosesan latar belakang.

### Idempotency EOD (`BR-19`) dan urutan akhir bulan (`BR-23`)

Meskipun Spring Batch memiliki mekanisme restartability per chunk dan ShedLock mencegah dua pod berjalan bersamaan, **idempotency di level data bisnis tetap wajib ada**. Mengapa? Karena tetap ada celah antara selesainya eksekusi chunk terakhir dengan pencatatan metadata atau pelepasan lock jika terjadi gangguan jaringan sesaat sebelum commit status selesai. Selain itu, operator EOD di lapangan sering kali perlu memicu ulang job secara manual untuk tanggal bisnis tertentu.

Operasi disebut **idempoten** apabila menjalankannya satu kali atau sepuluh kali dengan parameter yang sama menghasilkan status akhir saldo dan jurnal yang identik. Pada aturan bisnis akrual bunga harian Bank Kenari (`BR-19`), bunga tabungan harian dihitung per rekening per `businessDate` menggunakan aritmetika `BigDecimal` dengan pembulatan eksplisit:

$$\text{Bunga Harian} = \frac{\text{Saldo} \times \text{Suku Bunga Tahunan}}{365}$$

Kunci idempotency yang dipakai adalah pasangan komposit `(account_number, business_date)`. Di database production PostgreSQL, pasangan ini wajib ditegakkan sebagai `UNIQUE CONSTRAINT` pada tabel `daily_accruals` (atau tabel jurnal akrual), dan di lapisan aplikasi diperiksa sebelum perhitungan dibukukan. Jika rekening `9010000017` sudah memiliki catatan akrual untuk `2026-06-15`, eksekusi ulang EOD pada tanggal yang sama akan melewati rekening tersebut (`skipped++`) alih-alih membukukan bunga kedua kalinya.

Lihat bagaimana `KenariEodJobService.runEod` mengimplementasikan alur ini secara deterministik:

```java
// File: src/main/java/com/example/belajar/jobs/KenariEodJobService.java
            for (Map.Entry<String, BigDecimal> entry : balances.entrySet()) {
                String acc = entry.getKey();
                if (failingAccounts.contains(acc)) {
                    processWithRetryToDlq(acc, 3);
                    continue;
                }
                String uniqueKey = acc + ":" + businessDate;
                if (accrualsByKey.containsKey(uniqueKey)) {
                    skipped++;
                    continue;
                }
                BigDecimal dailyInterest = entry.getValue()
                        .multiply(new BigDecimal("0.03"))
                        .divide(new BigDecimal("365"), 2, RoundingMode.HALF_UP);
                accrualsByKey.put(uniqueKey, dailyInterest);
                accrued++;
            }
            LocalDate processed = businessDate;
            if (rollDate) {
                businessDate = businessDate.plusDays(1);
            }
            return new EodRunResult(processed, businessDate, accrued, skipped, dlq.size());
```

Ada tiga detail penting dalam potongan kode di atas. Pertama, semua perhitungan uang memakai `BigDecimal` dengan skala `2` digit desimal dan `RoundingMode.HALF_UP`—bukan `double` atau `float` yang rentan galat presisi biner. Kedua, pemajuan `businessDate` (`rollDate`) dipisahkan secara eksplisit dari proses akrual: selama `rollDate` bernilai `false` atau selama operator belum memastikan seluruh tahapan EOD selesai tanpa error kritis, `businessDate` tetap bertahan di `2026-06-15`. Ketiga, di akhir bulan (`BR-23`), urutan eksekusi step di dalam `EodJob` bersifat ketat dan tidak boleh ditukar:

1. **Akrual bunga harian** untuk hari terakhir bulan berjalan.
2. **Kapitalisasi bunga** (memindahkan akumulasi akrual bulanan ke saldo rekening nasabah).
3. **Pemotongan pajak atas bunga** sesuai ketentuan yang berlaku.
4. **Pembebanan biaya administrasi bulanan** berdasarkan parameter produk.
5. **Posting jurnal agregat ke General Ledger (GL)** agar buku besar seimbang dengan subledger.
6. **Rekonsiliasi** saldo subledger terhadap saldo GL.
7. **Pembuatan e-statement** bulanan dan pemajuan `businessDate` ke hari kerja berikutnya.

Mengapa `businessDate` harus disimpan di tabel operasional bank dan tidak pernah mengambil `LocalDate.now()`? Karena bank membedakan **system date** (jam dinding server) dan **business date** (tanggal pembukuan akuntansi). Jika transaksi cut-off ditutup pukul `23:55 WIB` dan EOD baru selesai pukul `00:15 WIB` keesokan harinya, seluruh jurnal akrual, pajak, dan GL dari batch tersebut tetap harus tercatat pada `businessDate` kemarin. Bahkan pada akhir pekan atau hari libur nasional, bank sering memajukan `businessDate` langsung melewati Sabtu dan Minggu menuju hari kerja berikutnya (seperti yang Anda latih pada Latihan 4).

### Retry, backoff eksponensial, Dead Letter Queue (DLQ), dan graceful shutdown

Saat memproses puluhan ribu item di dalam [background job](../../../05-lampiran/glosarium.md#background-job), kegagalan terbagi menjadi dua kategori besar yang menuntut penanganan berbeda:

- **Transient failure (kegagalan sementara):** deadlock sesaat di database, timeout koneksi ke service eksternal, atau rate limit sementara. Kegagalan jenis ini layak dicoba ulang ([retry](../../../05-lampiran/glosarium.md#retry)).
- **Permanent failure (kegagalan permanen / poison pill):** data rekening korup, parameter suku bunga produk tidak ditemukan, atau pelanggaran aturan domain yang tidak akan pernah berhasil meskipun dicoba seratus kali.

Mencoba ulang secara langsung tanpa jeda (`while (!ok) tryAgain()`) justru memperburuk kondisi saat database sedang terbebani, karena worker terus menembakkan query baru setiap milidetik (thundering herd). Solusinya adalah **exponential backoff**: menggandakan waktu tunggu di antara setiap percobaan gagal, misalnya `baseMs * 2^attempt` (`500 ms -> 1000 ms -> 2000 ms`), dan di sistem dengan banyak worker paralel ditambahkan sedikit nilai acak (jitter) agar percobaan ulang tidak jatuh di detik yang sama persis.

Namun retry tetap harus memiliki batas maksimal (`maxAttempts`). Jika setelah 3 kali percobaan satu rekening masih gagal, menahan seluruh batch atau mengulang tanpa henti akan membuat rekening tersebut menjadi *poison pill* yang menyandera 49.999 rekening lain. Item yang gagal melampaui batas percobaan harus dipindahkan ke **Dead Letter Queue (DLQ)** beserta alasan kegagalan dan jumlah percobaan, lalu batch melanjutkan pemrosesan rekening berikutnya.

Pada `KenariEodJobService`, mekanisme ini dimodelkan oleh `processWithRetryToDlq`:

```java
// File: src/main/java/com/example/belajar/jobs/KenariEodJobService.java
    private void processWithRetryToDlq(String acc, int maxAttempts) {
        for (int attempt = 1; attempt <= maxAttempts; attempt++) {
            if (!failingAccounts.contains(acc)) {
                return;
            }
        }
        dlq.add(new DlqItem(acc, "Gagal akrual setelah " + maxAttempts + " percobaan", maxAttempts));
    }
```

Di project lab offline ini, loop retry tidak melakukan `Thread.sleep` agar test integrasi `BankJobsApplicationTests` berjalan cepat dan deterministik, sementara perhitungan rumus jeda eksponensialnya diisolasi pada Latihan 3 (`ExponentialBackoffQueue`). Di lingkungan production bersama Spring Batch atau message broker, batas percobaan ini dikonfigurasi via `retryLimit(...)` dengan `ExponentialBackOffPolicy`, dan item yang melewati batas diteruskan ke `SkipListener` atau topic/tabel DLQ untuk ditindaklanjuti operator `EOD_OPERATOR`.

Terakhir, ketika aplikasi Spring Boot di-deploy ulang atau di-scale down oleh Kubernetes, Kubernetes mengirim sinyal `SIGTERM` ke proses JVM sebelum mengirim `SIGKILL` setelah grace period habis (default 30 detik). Tanpa konfigurasi [graceful shutdown](../../../05-lampiran/glosarium.md#graceful-shutdown), JVM langsung memutus thread yang sedang menulis chunk ke database, meninggalkan transaksi menggantung dan lock yang belum sempat dilepas.

Untuk mencegah hal tersebut, aktifkan graceful shutdown baik untuk server web maupun thread scheduler di `application.properties`:

```properties
# Konfigurasi graceful shutdown Spring Boot untuk web dan scheduler
server.shutdown=graceful
spring.lifecycle.timeout-per-shutdown-phase=25s
spring.task.scheduling.shutdown.await-termination=true
spring.task.scheduling.shutdown.await-termination-period=20s
```

Dengan konfigurasi ini, Spring Boot berhenti menerima request HTTP baru dan tugas terjadwal baru saat `SIGTERM` diterima, lalu menunggu tugas atau chunk yang sedang berjalan selesai hingga maksimal 20 detik sebelum menutup `ApplicationContext` secara bersih. Pastikan nilai `await-termination-period` selalu lebih kecil daripada `terminationGracePeriodSeconds` di manifest pod Kubernetes agar container tidak dimatikan paksa oleh kubelet sebelum Spring selesai menutup koneksi database.

## Praktik

Pada bagian ini kita menelusuri proyek nyata `bank-jobs` di folder [`kode/`](kode/README.md) yang memodelkan layanan EOD Bank Kenari menggunakan Spring Boot 4.2.0 dan Java 25.

### Langkah 1 · Menelaah struktur project dan dependency `bank-jobs`

Struktur proyek di dalam `kode/bank-jobs/` disusun ringkas agar fokus pada logika scheduling, lock, idempotency, retry/DLQ, dan API operasional tanpa memerlukan infrastruktur PostgreSQL atau Redis eksternal saat menjalankan latihan offline:

```text
kode/
├── README.md
├── uji.ps1
└── bank-jobs/
    ├── mvnw
    ├── mvnw.cmd
    ├── pom.xml
    └── src/
        ├── main/java/com/example/belajar/jobs/
        │   ├── BankJobsApplication.java
        │   ├── KenariEodController.java
        │   └── KenariEodJobService.java
        └── test/java/com/example/belajar/jobs/
            └── BankJobsApplicationTests.java
```

Periksa file `kode/bank-jobs/pom.xml` untuk melihat baseline dependency yang digunakan:

```xml
<!-- File: kode/bank-jobs/pom.xml (cuplikan parent & dependencies) -->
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
            <artifactId>spring-boot-starter-webmvc-test</artifactId>
            <scope>test</scope>
        </dependency>
    </dependencies>
```

Perhatikan bahwa di proyek lab offline ini kita sengaja memakai `spring-boot-starter-webmvc` dan `spring-boot-starter-webmvc-test` saja. Saat Anda mengintegrasikan pola ini ke sistem production atau capstone penuh bersama PostgreSQL, Anda menambahkan `spring-boot-starter-batch`, `net.javacrumbs.shedlock:shedlock-spring`, dan `net.javacrumbs.shedlock:shedlock-provider-jdbc-template`.

Entrypoint aplikasi berada di `BankJobsApplication.java`. Saat Anda menambahkan anotasi `@Scheduled` pada method produksi, tambahkan `@EnableScheduling` (dan `@EnableSchedulerLock(defaultLockAtMostFor = "15m")` bila memakai ShedLock) pada class konfigurasi atau entrypoint ini:

```java
// File: src/main/java/com/example/belajar/jobs/BankJobsApplication.java
package com.example.belajar.jobs;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class BankJobsApplication {
    public static void main(String[] args) {
        SpringApplication.run(BankJobsApplication.class, args);
    }
}
```

### Langkah 2 · Memahami service EOD, distributed lock, dan idempotency

`KenariEodJobService` adalah inti dari modul ini. Class ini menyimpan state in-memory (`balances`, `accrualsByKey`, `dlq`, `failingAccounts`, `businessDate`, `lockOwner`, `lockUntil`) serta menerima `Clock` lewat constructor overloading: constructor default `@Autowired` memakai `Clock.systemUTC()` untuk runtime Spring, sedangkan constructor kedua menerima `Clock` kustom untuk pengujian deterministik.

Dua record publik mendefinisikan kontrak hasil eksekusi dan item gagal:

```java
// File: src/main/java/com/example/belajar/jobs/KenariEodJobService.java
    public record EodRunResult(LocalDate processedDate, LocalDate nextBusinessDate, int accruedCount, int skippedCount, int dlqCount) {}
    public record DlqItem(String accountNumber, String reason, int attempts) {}
```

Ketika `runEod(String workerId, boolean rollDate)` dipanggil:

1. Service mencoba mengakuisisi lock selama 5 menit via `tryAcquireLock(workerId, Duration.ofMinutes(5))`. Jika lock sedang dipegang oleh `workerId` lain dan belum kedaluwarsa, method melempar `IllegalStateException` sehingga eksekusi ganda ditolak.
2. Di dalam blok `try ... finally`, service melakukan iterasi ke seluruh rekening di `balances`. Rekening yang ditandai bermasalah (`failingAccounts`) langsung masuk ke `processWithRetryToDlq(acc, 3)` agar tidak menghentikan rekening sehat lainnya.
3. Rekening sehat dicek terhadap `accrualsByKey` dengan kunci `acc + ":" + businessDate`. Jika sudah pernah diakrualkan pada `businessDate` tersebut, penghitung `skipped` bertambah dan perhitungan dilewati; jika belum, bunga dihitung dengan `BigDecimal` (`3% / 365`, `RoundingMode.HALF_UP`).
4. Apabila parameter `rollDate` bernilai `true`, `businessDate` dimajukan satu hari setelah seluruh iterasi selesai.
5. Blok `finally` selalu memanggil `releaseLock(workerId)` agar lock tetap dilepas meski terjadi exception di tengah proses.

### Langkah 3 · Mengekspos endpoint operasional EOD dan Problem Details

Selain berjalan otomatis lewat jadwal cron, operator EOD (`EOD_OPERATOR`) di perbankan membutuhkan endpoint operasional untuk memicu ulang job secara manual setelah insiden dan memantau status `businessDate` maupun isi DLQ. `KenariEodController` menyediakan dua endpoint dan satu handler error berbasis RFC 9457 [Problem Details](../../../05-lampiran/glosarium.md#problem-details):

```java
// File: src/main/java/com/example/belajar/jobs/KenariEodController.java
package com.example.belajar.jobs;

import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/eod")
public class KenariEodController {
    private final KenariEodJobService eodService;

    public KenariEodController(KenariEodJobService eodService) {
        this.eodService = eodService;
    }

    @PostMapping("/run")
    public KenariEodJobService.EodRunResult runEod(
            @RequestHeader(value = "X-Worker-Id", defaultValue = "pod-1") String workerId,
            @RequestParam(defaultValue = "false") boolean rollDate
    ) {
        return eodService.runEod(workerId, rollDate);
    }

    @GetMapping("/status")
    public Map<String, Object> status() {
        return Map.of(
                "businessDate", eodService.getBusinessDate().toString(),
                "accrualRecords", eodService.getAccrualCount(),
                "dlqCount", eodService.getDlq().size()
        );
    }

    @ExceptionHandler(IllegalStateException.class)
    @ResponseStatus(HttpStatus.CONFLICT)
    public ProblemDetail handleLockContention(IllegalStateException ex) {
        ProblemDetail pd = ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, ex.getMessage());
        pd.setTitle("Konflik lock EOD");
        return pd;
    }
}
```

Ketika `pod-cadangan` memanggil `POST /api/v1/eod/run` sementara `pod-utama` masih memegang lock aktif, `@ExceptionHandler(IllegalStateException.class)` menerjemahkan penolakan lock menjadi HTTP `409 Conflict` dengan body JSON `ProblemDetail` (`title: "Konflik lock EOD"`). Di lingkungan production, endpoint operasional semacam ini wajib dilindungi otorisasi role `ROLE_EOD_OPERATOR` (Modul 26–27).

### Langkah 4 · Memverifikasi perilaku lewat integration test `MockMvc`

File `BankJobsApplicationTests.java` memverifikasi empat skenario kritis sekaligus: eksekusi EOD pertama menghasilkan `accruedCount = 2`, rerun pada `businessDate` yang sama menghasilkan `accruedCount = 0` dan `skippedCount = 2` (idempoten) sebelum memajukan `nextBusinessDate` ke `2026-06-16`, penolakan `409 Conflict` ketika lock aktif dipegang worker lain, serta pencatatan item ke DLQ saat akun gagal memproses akrual:

```java
// File: src/test/java/com/example/belajar/jobs/BankJobsApplicationTests.java
package com.example.belajar.jobs;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Duration;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class BankJobsApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private KenariEodJobService eodService;

    @BeforeEach
    void reset() {
        eodService.resetForTest();
    }

    @Test
    void eodIdempotenDanRollBusinessDate() throws Exception {
        mockMvc.perform(post("/api/v1/eod/run").header("X-Worker-Id", "pod-a"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accruedCount").value(2))
                .andExpect(jsonPath("$.skippedCount").value(0));

        mockMvc.perform(post("/api/v1/eod/run").header("X-Worker-Id", "pod-b").param("rollDate", "true"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accruedCount").value(0))
                .andExpect(jsonPath("$.skippedCount").value(2))
                .andExpect(jsonPath("$.nextBusinessDate").value("2026-06-16"));

        mockMvc.perform(get("/api/v1/eod/status"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.businessDate").value("2026-06-16"))
                .andExpect(jsonPath("$.accrualRecords").value(2));
    }

    @Test
    void shedLockMenolakWorkerLainSaatLockAktifDanDlqMenampungGagal() throws Exception {
        assertTrue(eodService.tryAcquireLock("pod-utama", Duration.ofMinutes(5)));
        mockMvc.perform(post("/api/v1/eod/run").header("X-Worker-Id", "pod-cadangan"))
                .andExpect(status().isConflict());
        eodService.releaseLock("pod-utama");

        eodService.markAccountFailingForTest("9020000015");
        mockMvc.perform(post("/api/v1/eod/run").header("X-Worker-Id", "pod-utama"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dlqCount").value(1));
    }
}
```

### Menjalankan dan menguji

Jalankan suite pengujian dari PowerShell di direktori modul `31-background-jobs-dan-scheduling`:

```powershell
cd kode\bank-jobs
.\mvnw.cmd test
```

Atau jalankan skrip verifikasi `uji.ps1` langsung dari folder `kode\`:

```powershell
cd kode
pwsh -NoProfile -File .\uji.ps1
```

Hasil yang diharapkan dari eksekusi test Maven:

```text
[INFO] -------------------------------------------------------
[INFO]  T E S T S
[INFO] -------------------------------------------------------
[INFO] Running com.example.belajar.jobs.BankJobsApplicationTests
...
[INFO] Tests run: 2, Failures: 0, Errors: 0, Skipped: 0
[INFO]
[INFO] Results:
[INFO]
[INFO] Tests run: 2, Failures: 0, Errors: 0, Skipped: 0
[INFO]
[INFO] ------------------------------------------------------------------------
[INFO] BUILD SUCCESS
[INFO] ------------------------------------------------------------------------
```

Anda juga dapat menjalankan aplikasi secara lokal dengan `.\mvnw.cmd spring-boot:run`, lalu menguji endpoint EOD menggunakan PowerShell dari terminal kedua:

```powershell
Invoke-RestMethod -Method Post -Uri "http://localhost:8080/api/v1/eod/run?rollDate=false" -Headers @{ "X-Worker-Id" = "pod-a" }
Invoke-RestMethod -Method Get -Uri "http://localhost:8080/api/v1/eod/status"
```

## Konvensi & best practice production

Tim backend Java/Spring Boot di production menerapkan konvensi berikut agar background job tetap andal saat skala data dan jumlah replika pod bertambah:

- **Sertakan zona waktu eksplisit di setiap `@Scheduled(cron = ...)`:** jangan pernah mengandalkan timezone default JVM atau image Docker (yang umumnya UTC). Untuk Bank Kenari yang beroperasi di Jakarta, tulis `@Scheduled(cron = "0 55 23 * * *", zone = "Asia/Jakarta")` secara eksplisit agar jadwal EOD `23:55 WIB` tidak bergeser 7 jam menjadi `06:55 WIB` saat pod dijalankan di container UTC.
- **Konfigurasikan thread pool `TaskScheduler` lebih dari satu:** setel `spring.task.scheduling.pool.size=4` (atau sesuai jumlah job independen) agar job berdurasi lama seperti EOD tidak memblokir job ringan seperti heartbeat atau pembersihan token kedaluwarsa.
- **Atur `lockAtMostFor` dan `lockAtLeastFor` secara terukur:** pastikan `lockAtMostFor` lebih panjang dari durasi P99 job (misalnya `PT30M` untuk EOD 10 menit) agar lock tidak lepas di tengah proses yang lambat, dan `lockAtLeastFor` (misalnya `PT1M`) cukup panjang untuk menyerap selisih clock antar-pod.
- **Pisahkan `businessDate` dari `systemDate` dan simpan di database:** seluruh perhitungan akuntansi, akrual, dan reporting membaca `business_date` dari tabel parameter operasional bank, dan pemajuannya menjadi langkah terakhir setelah seluruh step kritis sukses.
- **Catat ringkasan metrik setiap run batch:** log dan ekspor metrik `processedDate`, `accruedCount`, `skippedCount`, `dlqCount`, serta durasi eksekusi agar tim operasi dapat memverifikasi keberhasilan EOD tanpa harus menelusuri ribuan baris log.

> [!IMPORTANT]
> **Di production:** Gunakan `net.javacrumbs.shedlock:shedlock-spring` + `shedlock-provider-jdbc-template` (atau `RedisLockProvider`) serta `spring-boot-starter-batch` dengan tabel metadata PostgreSQL, dan pastikan setiap `Step` memiliki kunci idempotency eksplisit di level constraint tabel database—bukan hanya di memori aplikasi.

## Kesalahan umum (anti-pattern)

### 1. Menjalankan `@Scheduled` di multi-pod tanpa distributed lock

```java
// Pseudo-code, tidak untuk dijalankan (salah)
@Scheduled(cron = "0 55 23 * * *", zone = "Asia/Jakarta")
public void jalankanEod() {
    eodService.accrueAllAccounts();
}
```

Akibatnya: saat aplikasi di-scale menjadi 3 pod di Kubernetes, ketiga pod memicu `jalankanEod()` pada detik yang sama. Tanpa koordinasi lock terdistribusi, proses akrual berjalan tiga kali paralel, memicu race condition pada saldo atau penulisan jurnal ganda.

```java
// Pseudo-code, tidak untuk dijalankan (benar)
@Scheduled(cron = "0 55 23 * * *", zone = "Asia/Jakarta")
@SchedulerLock(name = "kenariEodJob", lockAtMostFor = "PT30M", lockAtLeastFor = "PT1M")
public void jalankanEod() {
    eodService.accrueAllAccounts();
}
```

### 2. Mengandalkan `LocalDate.now()` sebagai `businessDate` di dalam job EOD

```java
// Pseudo-code, tidak untuk dijalankan (salah)
public void accrueDailyInterest(Account account) {
    LocalDate today = LocalDate.now();
    accrualRepository.save(account.getNumber(), today, calculateInterest(account));
}
```

Akibatnya: jika job EOD untuk tanggal kerja `2026-06-15` terhenti pada pukul `23:57 WIB` dan baru dijalankan ulang oleh operator pada pukul `00:08 WIB` (`2026-06-16`), sisa rekening akan dibukukan ke tanggal `2026-06-16`. Akibatnya satu hari kerja terpecah ke dua tanggal akuntansi dan rekonsiliasi GL gagal.

```java
// Pseudo-code, tidak untuk dijalankan (benar)
public void accrueDailyInterest(Account account, LocalDate businessDate) {
    accrualRepository.saveIfAbsent(account.getNumber(), businessDate, calculateInterest(account));
}
```

> [!WARNING]
> **Jebakan:** Mengandalkan `LocalDate.now()` di dalam job EOD sering lolos pada seluruh unit test siang hari, lalu baru meledak di production ketika job terlambat melewati tengah malam (`00:05 WIB`). Selalu teruskan `businessDate` secara eksplisit dari tabel parameter operasional bank atau `JobParameters` Spring Batch.

### 3. Menghitung akrual tanpa kunci idempotency `(account_number, business_date)`

```java
// Pseudo-code, tidak untuk dijalankan (salah)
public void processAccount(Account account, LocalDate businessDate) {
    BigDecimal interest = calculateDailyInterest(account.getBalance());
    account.creditAccruedInterest(interest);
}
```

Akibatnya: jika operator menjalankan ulang job EOD untuk `businessDate` yang sama setelah memperbaiki gangguan jaringan, rekening yang sudah diproses pada run pertama menerima penambahan bunga kedua kalinya.

```java
// File: src/main/java/com/example/belajar/jobs/KenariEodJobService.java (benar)
                String uniqueKey = acc + ":" + businessDate;
                if (accrualsByKey.containsKey(uniqueKey)) {
                    skipped++;
                    continue;
                }
                BigDecimal dailyInterest = entry.getValue()
                        .multiply(new BigDecimal("0.03"))
                        .divide(new BigDecimal("365"), 2, RoundingMode.HALF_UP);
                accrualsByKey.put(uniqueKey, dailyInterest);
                accrued++;
```

### 4. Retry sinkron tanpa batas dan tanpa DLQ di dalam loop batch

```java
// Pseudo-code, tidak untuk dijalankan (salah)
for (Account acc : accounts) {
    while (!tryAccrue(acc)) {
        // terus mencoba tanpa batas saat 1 rekening rusak
    }
}
```

Akibatnya: satu rekening dengan data rusak (poison pill) membuat worker terjebak dalam infinite loop. Puluhan ribu rekening lain di belakangnya tidak pernah diproses hingga melewati jendela waktu EOD, dan thread scheduler terkunci selamanya.

```java
// File: src/main/java/com/example/belajar/jobs/KenariEodJobService.java (benar)
    private void processWithRetryToDlq(String acc, int maxAttempts) {
        for (int attempt = 1; attempt <= maxAttempts; attempt++) {
            if (!failingAccounts.contains(acc)) {
                return;
            }
        }
        dlq.add(new DlqItem(acc, "Gagal akrual setelah " + maxAttempts + " percobaan", maxAttempts));
    }
```

## Di dunia nyata

Di **Bank Kenari (PT Bank Kenari Nusantara)**, proses End of Day dijadwalkan setiap hari kerja pukul `23:55 WIB` pada cluster yang menjalankan tiga pod layanan core banking. Setiap malam, ketiganya menerima sinyal jadwal yang sama, namun ShedLock di PostgreSQL memastikan hanya satu pod yang memegang lease lock `kenariEodJob` dan mengeksekusi Spring Batch `EodJob`.

Ketika terjadi lonjakan beban atau pod ter-restart mendadak di tengah pemrosesan 50.000 rekening tabungan—misalnya pada rekening ke-28.400—operator `EOD_OPERATOR` tidak perlu melakukan rollback manual yang berisiko. Operator cukup memicu ulang EOD melalui endpoint operasional untuk `businessDate` yang sama. Berkat kombinasi metadata `JobRepository` Spring Batch dan kunci idempotency `(account_number, business_date)` (`BR-19`), 28.400 rekening pertama dilewati dengan aman (`skipped`), sementara sisa rekening diproses hingga tuntas. Jika ditemukan dua rekening yang datanya bermasalah setelah 3 kali retry ber-backoff, keduanya diisolasi ke DLQ agar EOD tetap selesai tepat waktu sebelum cabang buka keesokan paginya, dan operator dapat menindaklanjuti dua item DLQ tersebut secara terpisah.

Pola yang sama persis juga diterapkan di luar akrual bunga perbankan: mulai dari job rekonsiliasi settlement QRIS dan BI-FAST harian, penarikan tagihan langganan (recurring billing) pada platform SaaS, hingga pembuatan arsip faktur pajak bulanan pada sistem ERP.

## Latihan

Seluruh latihan berikut memiliki solusi referensi di folder `solusi/latihan-1/` hingga `solusi/latihan-4/`. Karena memakai single-file source code launcher Java 25, jalankan dari masing-masing folder latihan dengan JDK 25 (`java -ea NamaFile.java`).

1. **[Dasar]** Implementasikan `DistributedJobLock` di [`solusi/latihan-1/`](solusi/latihan-1/README.md) menggunakan `Clock` dan `Duration` lease agar pod kedua ditolak selama masa sewa `pod-1` masih aktif, lalu diizinkan mengakuisisi lock setelah `Clock` dimajukan melewati batas sewa.
   - *Kriteria selesai:* menjalankan `java -ea DistributedJobLock.java` di folder `solusi/latihan-1/` keluar dengan status `0` dan mencetak `LULUS DistributedJobLock`.
2. **[Menengah]** Bangun `IdempotentAccrualCalculator` di [`solusi/latihan-2/`](solusi/latihan-2/README.md) dengan kunci komposit `(accountNumber, businessDate)` dan aritmetika `BigDecimal` (`RoundingMode.HALF_UP`) agar pemanggilan ganda pada tanggal yang sama tidak menambah total akrual.
   - *Kriteria selesai:* menjalankan `java -ea IdempotentAccrualCalculator.java` di folder `solusi/latihan-2/` keluar dengan status `0` dan mencetak `LULUS IdempotentAccrualCalculator`.
3. **[Menengah]** Buat `ExponentialBackoffQueue` di [`solusi/latihan-3/`](solusi/latihan-3/README.md) yang menghitung jeda backoff `baseMs * 2^attempt` secara eksponensial dan memindahkan item ke DLQ setelah seluruh `maxAttempts` gagal.
   - *Kriteria selesai:* menjalankan `java -ea ExponentialBackoffQueue.java` di folder `solusi/latihan-3/` memverifikasi `500 -> 1000 -> 2000` ms dan mencetak `LULUS ExponentialBackoffQueue`.
4. **[Tantangan]** Implementasikan `EodBusinessDateRoller` di [`solusi/latihan-4/`](solusi/latihan-4/README.md) yang memajukan `businessDate` melewati hari Sabtu dan Minggu sehingga EOD hari Jumat langsung berpindah ke hari kerja Senin berikutnya.
   - *Kriteria selesai:* menjalankan `java -ea EodBusinessDateRoller.java` di folder `solusi/latihan-4/` memverifikasi Jumat `2026-06-19` roll ke Senin `2026-06-22` dan mencetak `LULUS EodBusinessDateRoller`.

## Ringkasan

- `@Scheduled` di Spring Boot berjalan lokal per JVM dan memakai 1 thread default; di arsitektur multi-pod, wajib dipasangkan dengan distributed lock (ShedLock berbasis database atau Redis) agar job tidak dieksekusi ganda.
- Selalu tentukan atribut `zone = "Asia/Jakarta"` secara eksplisit pada cron expression dan naikkan `spring.task.scheduling.pool.size` sesuai kebutuhan job independen.
- Untuk batch bervolume besar, Spring Batch membagi pekerjaan ke dalam `Job` dan `Step` berbasis chunk (`ItemReader` -> `ItemProcessor` -> `ItemWriter`) dengan metadata `JobRepository` agar aman di-restart setelah crash.
- Idempotency bisnis per `(account_number, business_date)` (`BR-19`) dan pemisahan `businessDate` dari `LocalDate.now()` menjaga integritas akuntansi saat rerun dilakukan melewati tengah malam.
- Kegagalan sementara ditangani dengan retry ber-backoff eksponensial, sedangkan kegagalan permanen diisolasi ke DLQ agar satu data rusak tidak menyandera seluruh batch.
- Aktifkan `server.shutdown=graceful` dan `spring.task.scheduling.shutdown.await-termination=true` agar chunk yang sedang aktif selesai di-commit sebelum pod dimatikan oleh Kubernetes.

## Referensi resmi

- [Spring Framework Reference: Task Execution and Scheduling](https://docs.spring.io/spring-framework/reference/integration/scheduling.html)
- [Spring Boot Reference: Graceful Shutdown](https://docs.spring.io/spring-boot/reference/web/graceful-shutdown.html)
- [Spring Batch Reference Documentation](https://docs.spring.io/spring-batch/reference/index.html)
- [ShedLock Official Repository & Documentation](https://github.com/lukas-krecan/ShedLock)

## Checkpoint capstone

Terapkan konsep modul ini ke [Capstone Mini Core Banking Milestone M2](../../capstone-core-banking/README.md):

- [ ] Job EOD dijadwalkan dengan `@Scheduled` berzona waktu `Asia/Jakarta` dan dilindungi distributed lock ala ShedLock agar hanya satu pod yang mengeksekusi batch.
- [ ] Akrual bunga harian (`BR-19`) bersifat idempoten dengan kunci unik `(account_number, business_date)` serta memakai `BigDecimal` dan `RoundingMode.HALF_UP`.
- [ ] Item yang gagal melewati batas retry ber-backoff eksponensial ditampung di DLQ tanpa menghentikan pemrosesan rekening lain, dan `businessDate` hanya dimajukan setelah batch sukses.
- [ ] Endpoint operasional EOD mengembalikan `ProblemDetail` (`409 Conflict`) saat lock contention terjadi dan terverifikasi lewat integration test.

---

← [30 · Caching](../30-caching/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) · [32 · Messaging & event-driven](../32-messaging-dan-event-driven/README.md) →
