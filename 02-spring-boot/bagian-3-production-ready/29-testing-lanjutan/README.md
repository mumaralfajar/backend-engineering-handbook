# Modul 29 · Testing lanjutan

> **Track:** Spring Boot (Java) · **Bagian III:** Production-ready · **Level:** Menengah · **Estimasi:** ±7 jam
>
> **Prasyarat:** [Modul 25 · Transaksi, concurrency & idempotency](../../bagian-2-fondasi-framework/25-data-access-transaksi-concurrency-dan-idempotency/README.md) (serta konsep keamanan dari Modul 26–28)

Pada sistem perbankan seperti **Bank Kenari (PT Bank Kenari Nusantara)**, bug di production tidak sekadar menampilkan halaman error kepada pengguna. Kesalahan pada pembulatan bunga, nomor rekening yang lolos validasi Luhn (`BR-36`), atau payload transfer BI-FAST yang berubah satu field saja bisa mengakibatkan selisih buku besar, dana tertahan di rekening penampungan, hingga pelanggaran kepatuhan audit. Unit test biasa yang hanya menguji jalur sukses dengan `Mockito` sering memberi rasa aman palsu karena tidak memverifikasi serialisasi HTTP, perilaku transaksi database nyata, determinisme waktu saat cut-off akhir hari (EOD), maupun batasan arsitektur antarlapisan.

Modul ini membahas strategi pengujian berlapis untuk aplikasi Spring Boot 4.2.0 di Java 25 agar suite test Anda cepat dijalankan saat pengembangan, akurat terhadap perilaku database dan kontrak jaringan di production, serta tahan terhadap regresi logika batas. Anda akan merancang [piramida test](../../../05-lampiran/glosarium.md#piramida-test) yang seimbang, menyuntikkan `java.time.Clock` agar logika berwaktu deterministik, membedakan fake in-memory dari [Testcontainers](../../../05-lampiran/glosarium.md#testcontainers) dengan `@ServiceConnection`, memverifikasi [contract test](../../../05-lampiran/glosarium.md#contract-test) payload BI-FAST, menegakkan aturan dependensi lapisan ala ArchUnit, serta memahami cara [mutation testing](../../../05-lampiran/glosarium.md#mutation-testing) (PIT) membongkar asersi test yang lemah.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Merancang strategi [piramida test](../../../05-lampiran/glosarium.md#piramida-test) di Spring Boot 4 dengan memilih secara tepat antara unit test murni, test slice (`@WebMvcTest`, `@DataJpaTest`), dan integration test penuh (`@SpringBootTest` + `MockMvc` atau `RestTestClient`), sekaligus mengelola cache `ApplicationContext` agar suite test tetap cepat.
2. Mengisolasi logika bisnis yang bergantung pada waktu (seperti pembukaan rekening, masa berlaku hold, dan cut-off EOD) menggunakan `java.time.Clock` agar seluruh skenario uji bersifat deterministik tanpa `Thread.sleep`.
3. Membedakan penggunaan fake repository in-memory untuk pengujian cepat dari database PostgreSQL nyata via [Testcontainers](../../../05-lampiran/glosarium.md#testcontainers) dan `@ServiceConnection`, serta menjelaskan bahaya memakai H2 in-memory untuk menguji locking transaksi.
4. Menerapkan verifikasi kontrak payload antarlayanan (seperti skema respons transfer BI-FAST) dan menghubungkannya dengan pola consumer-driven [contract test](../../../05-lampiran/glosarium.md#contract-test) di Spring Cloud Contract.
5. Menegakkan aturan batas arsitektur antarlapisan (mencegah controller mengakses repository secara langsung) menggunakan refleksi atau ArchUnit, serta mengevaluasi kualitas asersi test dengan [mutation testing](../../../05-lampiran/glosarium.md#mutation-testing) (PIT).

## Konsep

### Masalah yang diselesaikan

Bayangkan tim backend **Bank Kenari (PT Bank Kenari Nusantara)** baru saja merilis pembaruan fitur transfer antarbank dan pembukaan rekening cabang `901` dan `902`. Di mesin developer, semua unit test hijau dalam dua detik. Namun beberapa jam setelah rilis ke staging, tiga insiden muncul bersamaan. Pertama, endpoint `GET /api/v1/accounts/{accountNumber}` mengembalikan HTTP `500` alih-alih [Problem Details](../../../05-lampiran/glosarium.md#problem-details) `400 Bad Request` untuk nomor rekening yang gagal validasi Luhn, karena unit test hanya memanggil method `KenariAccountService` secara langsung tanpa melewati lapisan serialization dan `@ExceptionHandler` di controller. Kedua, test rekonsiliasi EOD gagal secara acak setiap kali dijalankan tepat pukul `23:59` atau `00:01` UTC karena service memanggil `Instant.now()` secara statis. Ketiga, simulator BI-FAST mengubah field `amount` menjadi string atau menghilangkan `endToEndId`, tetapi test dengan mock HTTP client tetap lulus karena mock dibuat berdasarkan asumsi lama tim sendiri.

Di sisi lain, jika tim membalas masalah tersebut dengan mengubah seluruh suite menjadi `@SpringBootTest` penuh yang menyalakan seluruh bean dan container database untuk setiap skenario kecil, durasi CI membengkak dari 30 detik menjadi 15 menit. Developer akhirnya malas menjalankan test di lokal sebelum melakukan commit, atau menonaktifkan test integrasi saat mengejar tenggat rilis. Pengujian lanjutan menyelesaikan dilema kecepatan vs keyakinan ini dengan menempatkan setiap jenis verifikasi pada lapisan yang paling hemat biaya namun tetap setia pada perilaku production.

### Piramida testing, test slice, dan manajemen `ContextCache`

**Piramida test** adalah model strategi pengujian yang menyeimbangkan proporsi test otomatis: pondasi terbesar berupa unit test yang cepat dan terisolasi, lapisan tengah berupa test slice serta integration test dengan database atau HTTP client nyata secukupnya, dan puncak kecil berupa end-to-end test serta contract test untuk alur kritis.

```mermaid
flowchart TB
    U["Unit Test Domain · Clock, Luhn BR-36, Test Data Builder"] --> S["Test Slice · @WebMvcTest, @DataJpaTest"]
    S --> I["Integration Test · @SpringBootTest, MockMvc, Testcontainers"]
    I --> C["Quality Gate · Contract Test BI-FAST, ArchUnit, PIT Mutation"]
```

Mengapa tidak memakai `@SpringBootTest` untuk semua hal? Setiap kali `@SpringBootTest` dijalankan dengan konfigurasi berbeda, Spring harus membangun `ApplicationContext` baru—memindai classpath, menginisialisasi auto-configuration, menyalakan servlet container tiruan atau asli, serta membuka koneksi database. Pada aplikasi core banking dengan puluhan modul, satu konteks penuh bisa memakan waktu beberapa detik hingga puluhan detik.

Di balik layar, Spring TestContext Framework menyimpan konteks yang sudah menyala di dalam `ContextCache` (default kapasitas 32 konteks). Kunci cache dibentuk dari kombinasi kelas konfigurasi, profil aktif (`@ActiveProfiles`), properti tambahan (`@TestPropertySource`), customizer konteks, serta daftar bean yang diganti dengan `@MockitoBean`. Artinya, jika Anda punya 20 kelas `@SpringBootTest` yang masing-masing mendefinisikan `@MockitoBean` berbeda, Spring tidak bisa memakai ulang konteks sebelumnya dan terpaksa menyalakan 20 `ApplicationContext` terpisah! Demikian pula, menaruh `@DirtiesContext` setelah satu method test langsung menghancurkan cache konteks dan memaksa rebuild total untuk test berikutnya.

Untuk mengatasi beban tersebut, Spring Boot menyediakan **test slice**—anotasi yang hanya memuat subset komponen tertentu sesuai lapisan yang ingin diuji:

| Jenis test | Anotasi utama | Komponen yang dimuat | Kapan dipakai |
|---|---|---|---|
| Unit test murni | Tanpa anotasi Spring (JUnit 5 + Mockito/fake) | Hanya kelas domain/service yang diuji | Logika Luhn `BR-36`, perhitungan bunga, validasi state machine, aturan tanggal dengan `Clock` |
| Web slice test | `@WebMvcTest(KenariAccountController.class)` | Controller, `@ControllerAdvice`, Jackson JSON, filter keamanan | Verifikasi routing, status HTTP, validasi DTO, dan format `ProblemDetail` tanpa menyalakan service/database |
| Persistence slice test | `@DataJpaTest` | Entity JPA, Spring Data repository, Flyway/Liquibase, `DataSource` | Verifikasi query JPQL/native, constraint unik, index, dan mapping kolom |
| Full integration test | `@SpringBootTest` + `@AutoConfigureMockMvc` | Seluruh `ApplicationContext` aplikasi | Menguji alur utuh dari HTTP request hingga service dan repository/database nyata |

Pada Spring Boot 4.2.0, starter web MVC test dipisahkan secara modular ke `spring-boot-starter-webmvc-test` (di proyek `kode/bank-testing`, dependency ini terpasang di `pom.xml` dengan scope `test`). Ketika menguji lapisan HTTP, Anda memiliki dua pilihan utama:

1. **`MockMvc` (`WebEnvironment.MOCK`, default pada `@AutoConfigureMockMvc`):** mengirim request langsung ke `TestDispatcherServlet` di memori tanpa membuka soket TCP. Eksekusinya sangat cepat (milidetik) namun tetap mengeksekusi seluruh rantai mapping URL, `@RequestBody` deserialization, `@Valid` Bean Validation, serta `@ExceptionHandler` untuk `ProblemDetail`.
2. **`RestTestClient` / `WebEnvironment.RANDOM_PORT`:** menyalakan embedded server Tomcat/Netty pada port acak dan mengirim request HTTP sungguhan melalui jaringan lokal. Gunakan mode ini hanya ketika Anda perlu menguji perilaku yang tidak disimulasikan oleh `MockMvc`, seperti konfigurasi timeout koneksi Tomcat, kompresi gzip HTTP, atau filter servlet tingkat kontainer.

### Determinisme waktu dengan `java.time.Clock`

Banyak aturan perbankan bergantung pada waktu saat ini: apakah transaksi masuk sebelum atau sesudah cut-off EOD pukul `23:59` WIB, kapan hold dana kedaluwarsa, berapa hari akrual bunga berjalan, atau kapan rekening dibuka (`openedAt`). Jika kode bisnis memanggil `Instant.now()` atau `LocalDate.now()` tanpa parameter, test Anda kehilangan kendali atas waktu dan bergantung pada jam sistem operasi tempat test kebetulan dijalankan.

Developer pemula sering mencoba menyiasati masalah waktu ini dengan memanggil `Thread.sleep(1100)` untuk menguji token atau hold berumur 1 detik. Pendekatan ini menimbulkan dua masalah serius:

1. **Suite test menjadi lambat:** sepuluh skenario kedaluwarsa masing-masing menunggu 2 detik sudah menambah 20 detik waktu tunggu CPU yang menganggur. Pada aplikasi dengan ratusan skenario batas waktu, developer akhirnya menghapus test atau menjalankannya hanya saat rilis.
2. **Test menjadi flaky di CI:** ketika runner CI mengalami lonjakan beban CPU (*noisy neighbor*), thread yang tidur selama 1000 ms bisa baru dibangunkan oleh OS setelah 1500 ms, atau justru proses sebelumnya lebih lambat dari perkiraan sehingga assertion selisih waktu gagal secara acak tanpa ada bug di kode produksi.

Solusi yang bersih adalah menyuntikkan `java.time.Clock` sebagai dependency konstruktor pada service. Di production, Spring menyuntikkan `Clock.systemUTC()` (sesuai konvensi penyimpanan waktu dalam UTC, lalu dikonversi ke `Asia/Jakarta`, `Asia/Makassar`, atau `Asia/Jayapura` hanya saat ditampilkan ke nasabah atau laporan). Di dalam unit test, Anda memegang kendali penuh atas waktu:

- **`Clock.fixed(instant, ZoneOffset.UTC)`:** membekukan waktu pada satu titik tepat (misalnya `2026-06-15T10:15:30Z`) untuk memverifikasi timestamp audit atau `openedAt` hingga tingkat nanodetik.
- **`Clock.offset(baseClock, Duration.ofHours(25))`:** menggeser waktu maju atau mundur secara deterministik tanpa menunggu satu milidetik pun—ideal untuk menguji masa berlaku hold dana 24 jam atau pergantian tanggal bisnis dari `2026-06-15T16:59:59Z` (`23:59:59` WIB) ke `2026-06-15T17:00:01Z` (`00:00:01` WIB keesokan harinya).

Lihat bagaimana `KenariAccountService` di `kode/bank-testing` menerapkan pola dua konstruktor agar ramah terhadap Spring DI sekaligus mudah diuji secara terisolasi:

```java
// File: kode/bank-testing/src/main/java/com/example/belajar/testing/KenariAccountService.java
@Service
public class KenariAccountService {
    private final KenariAccountRepository repository;
    private final Clock clock;

    @Autowired
    public KenariAccountService(KenariAccountRepository repository) {
        this(repository, Clock.systemUTC());
    }

    public KenariAccountService(KenariAccountRepository repository, Clock clock) {
        this.repository = repository;
        this.clock = clock;
    }
```

Perhatikan anotasi `@Autowired` pada konstruktor berparameter tunggal. Ketika Spring Boot melihat ada lebih dari satu konstruktor pada sebuah `@Service`, ia membutuhkan penanda eksplisit konstruktor mana yang dipakai oleh IoC container saat runtime (atau alternatifnya di aplikasi besar: daftarkan `@Bean Clock clock() { return Clock.systemUTC(); }` di kelas `@Configuration` sehingga service cukup memiliki satu konstruktor). Saat `openAccount` dipanggil, ia memakai `Instant.now(clock)`, bukan `Instant.now()`. Dengan demikian, test `clockDeterministikDanKontrakBiFast` dapat memastikan `openedAt()` persis sama dengan `2026-06-15T10:15:30Z` setiap kali dijalankan, di zona waktu mana pun mesin CI berada.

### Isolasi persistence: fake in-memory vs Testcontainers dengan `@ServiceConnection`

Dalam proyek latihan `kode/bank-testing`, `KenariAccountRepository` diimplementasikan menggunakan `ConcurrentHashMap` di memori alih-alih PostgreSQL sungguhan. Mengapa? Ini adalah keputusan sadar untuk **isolasi lab offline**: Anda bisa menjalankan seluruh pengujian `MockMvc`, validasi Luhn `BR-36`, `Clock`, kontrak BI-FAST, dan aturan dependensi lapisan dalam hitungan detik tanpa memerlukan Docker daemon atau service PostgreSQL yang menyala.

Namun, Anda harus memahami batas tegas antara **fake in-memory**, **database in-memory H2**, dan **database nyata via Testcontainers** untuk integration test production:

| Kriteria | Fake in-memory (`ConcurrentHashMap`) | H2 in-memory (`MODE=PostgreSQL`) | Testcontainers PostgreSQL + `@ServiceConnection` |
|---|---|---|---|
| Kecepatan eksekusi | Sangat cepat (< 1 ms per operasi) | Cepat (puluhan milidetik) | Sedang (startup container ±2–4 detik sekali per run) |
| Kebutuhan Docker | Tidak perlu | Tidak perlu | Wajib ada Docker / container runtime |
| Validasi SQL & DDL Flyway | Tidak ada | Parsial; banyak fitur PostgreSQL ditolak atau ditoleransi secara keliru | 100% identik dengan PostgreSQL production |
| Pessimistic lock (`FOR UPDATE`, `SKIP LOCKED`) | Tidak teruji | Berbeda jauh dari MVCC PostgreSQL (sering false positive) | Teruji nyata terhadap transaksi konkuren |
| Kapan dipakai | Unit test domain & lab offline terisolasi | Dihindari untuk sistem finansial berbasis PostgreSQL | Integration test persistence, locking, dan migrasi CI |

Banyak tim tergoda memakai database in-memory H2 di CI karena terasa ringan tanpa Docker. Di sistem perbankan, kebiasaan ini berbahaya: H2 memiliki mekanisme locking tingkat tabel yang berbeda dengan MVCC PostgreSQL, tidak menguji perilaku `SELECT ... FOR UPDATE` saat dua transfer bersamaan mengunci rekening yang sama, dan sering gagal atau berbohong pada tipe kolom spesifik PostgreSQL seperti `jsonb`, `NUMERIC(19,2)` dengan constraint check, atau `CREATE INDEX CONCURRENTLY`.

Untuk integration test yang menyentuh database nyata di milestone capstone (M2 ke atas), standar industri di Spring Boot 4 adalah **Testcontainers** dipadukan dengan anotasi `@ServiceConnection`. Pada versi Spring Boot terdahulu, developer harus menulis method `@DynamicPropertySource` yang berulang untuk menyalin `jdbcUrl`, `username`, dan `password` dari container ke `Environment` Spring. Di Spring Boot 4, cukup menaruh `@ServiceConnection` pada field `PostgreSQLContainer` (atau `GenericContainer` untuk Redis/Kafka):

```java
// Pseudo-code ilustrasi untuk project dengan Testcontainers PostgreSQL (tidak dijalankan di bank-testing offline)
@SpringBootTest
@Testcontainers
class PostgresAccountIntegrationTest {

    @Container
    @ServiceConnection
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:17-alpine");

    // Spring Boot otomatis mengonfigurasi spring.datasource.url, username, dan password
}
```

Dengan menandai container sebagai `static` (atau memakai pola singleton container di kelas dasar abstrak `AbstractIntegrationTest`), satu container PostgreSQL hanya dinyalakan sekali untuk seluruh kelas test yang berbagi konfigurasi. Dengan begitu, overhead startup container hanya terjadi satu kali di awal suite integrasi, bukan diulang di setiap kelas test. Pastikan juga setiap test membersihkan atau mengisolasi datanya sendiri (misalnya memakai nomor rekening unik per test atau skema rollback yang tepat) agar test yang berjalan paralel atau berurutan tidak saling mencemari.

### Contract testing untuk integrasi antarlayanan (BI-FAST)

Ketika layanan core banking Bank Kenari berkomunikasi dengan payment gateway atau simulator BI-FAST lewat HTTP/JSON, ada celah yang tidak tertangkap oleh unit test maupun integration test internal. Unit test di sisi konsumen (core banking) biasanya memakai `MockRestServiceServer` atau WireMock dengan payload JSON tiruan yang ditulis sendiri oleh developer konsumen. Jika tim pengembang gateway BI-FAST (produsen) mengubah nama field `endToEndId` menjadi `e2eId`, mengubah nilai status dari `"SETTLED"` menjadi `"COMPLETED"`, atau mengirim `amount` sebagai String `"2500000.00"` alih-alih angka, unit test kedua belah pihak tetap lulus, tetapi integrasi di staging langsung pecah saat deserialization.

**Contract test** menjembatani celah ini dengan menetapkan kontrak skema tunggal (request, header, status HTTP, dan struktur field respons beserta tipe datanya) yang diverifikasi oleh kedua pihak dalam alur *Consumer-Driven Contracts* (CDC):

1. **Definisi kontrak bersama:** konsumen dan produsen menyepakati file kontrak (misalnya YAML atau Groovy DSL di **Spring Cloud Contract**) yang mendeskripsikan bentuk request yang valid dan respons yang dijanjikan.
2. **Verifikasi di sisi produsen (gateway BI-FAST):** plugin `spring-cloud-contract-maven-plugin` membaca file kontrak tersebut dan otomatis men-generate kelas test `MockMvc` / REST Assured yang dijalankan saat build produsen. Jika produsen tidak sengaja menghapus field wajib atau mengubah tipe data, build produsen langsung gagal sebelum merilis artefak.
3. **Penggunaan stub di sisi konsumen (core banking):** plugin yang sama memaketkan stub WireMock terverifikasi ke dalam file `*-stubs.jar`. Di integration test konsumen, `@AutoConfigureStubRunner` memuat stub tersebut sehingga konsumen selalu menguji terhadap perilaku produsen yang sudah terbukti valid, bukan mock karangan sendiri.

Dalam merancang kontrak API, tim juga perlu menerapkan prinsip *Tolerant Reader* dan aturan *backward compatibility*: menambah field opsional baru pada respons produsen bersifat aman, sedangkan menghapus field wajib, mengganti nama field, atau mempersempit tipe data (misalnya angka menjadi string) langsung memutus kontrak konsumen.

Di dalam proyek offline `kode/bank-testing`, kita mengilustrasikan prinsip verifikasi kontrak ini tanpa memerlukan broker atau stub server eksternal lewat kelas `BiFastContractVerifier`. Kelas ini bertindak sebagai penjaga skema yang memeriksa bahwa setiap payload respons transfer BI-FAST wajib memiliki kelima field kontrak (`endToEndId`, `sourceAccount`, `targetAccount`, `amount`, `status`) dengan nilai non-null, serta memastikan `amount` bertipe `Number` dan bernilai positif (`> 0`). Jika ada satu field hilang atau `amount` bernilai nol/negatif, `BiFastContractVerifier` langsung melempar `IllegalStateException` sebelum data masuk ke proses settlement atau ledger.

### Arsitektur terjaga dengan ArchUnit dan quality gate mutation testing (PIT)

Seiring bertambahnya jumlah developer di tim Bank Kenari, erosi arsitektur sering terjadi perlahan: karena mengejar tenggat waktu, seorang developer menyuntikkan `KenariAccountRepository` langsung ke dalam `KenariAccountController` untuk sekadar mengecek keberadaan rekening. Akibatnya, validasi Luhn `BR-36` di `KenariAccountService` terlewati, log audit tidak tercatat, dan aturan bisnis bocor ke lapisan HTTP. Menangkap pelanggaran seperti ini lewat code review manual sangat melelahkan, subjektif, dan rawan terlewat ketika pull request berukuran besar.

**ArchUnit** mengubah kesepakatan arsitektur menjadi unit test JUnit otomatis. Ia memindai bytecode Java yang sudah dikompilasi dan memverifikasi aturan dependensi antarpaket maupun antar-anotasi:

- **Aturan lapisan (layered architecture):** kelas di paket `..controller..` tidak boleh mengakses kelas di paket `..repository..` secara langsung—semua harus melewati `..service..`.
- **Isolasi domain dari framework web:** kelas domain inti tidak boleh mengimpor `jakarta.servlet.*` atau `org.springframework.web.*` agar logika bisnis tetap portabel.
- **Bebas ketergantungan siklik:** `slices().matching("com.example.corebanking.(*)..").should().beFreeOfCycles()` memastikan modul `account` dan `transaction` tidak saling bergantung melingkar.

```java
// Pseudo-code ilustrasi aturan ArchUnit pada project penuh
@AnalyzeClasses(packages = "com.example.corebanking")
public class ArchitectureRulesTest {
    @ArchTest
    static final ArchRule controller_tidak_boleh_akses_repository =
        noClasses().that().resideInAPackage("..controller..")
            .should().dependOnClassesThat().resideInAPackage("..repository..");
}
```

Untuk menjaga proyek latihan `kode/bank-testing` tetap ringkas tanpa dependensi tambahan eksternal, `BankTestingApplicationTests` (dan `solusi/latihan-3/LayerDependencyRule.java`) mendemonstrasikan mekanisme dasar yang sama memakai **Java Reflection** (`Class.getDeclaredFields()`): memeriksa bahwa `KenariAccountController` tidak menyimpan field bertipe `KenariAccountRepository`. Di project capstone M2 ke atas yang memiliki puluhan kelas per paket, Anda mengganti pemeriksaan refleksi manual ini dengan library `archunit-junit5`.

Terakhir, bagaimana Anda tahu bahwa unit test yang sudah mencapai 90% *line coverage* di JaCoCo benar-benar menguji kebenaran logika? Jawabannya adalah **mutation testing** (menggunakan **PIT / `pitest`** di ekosistem Java). JaCoCo hanya mengukur apakah sebuah baris kode *pernah dieksekusi* saat test berjalan—bahkan test tanpa satu pun `assert` yang bermakna bisa menghasilkan line coverage tinggi!

Sebaliknya, PIT memodifikasi bytecode hasil kompilasi Anda menjadi puluhan versi cacat kecil (*mutant*), lalu menjalankan ulang unit test untuk setiap mutant:

- **Conditionals Boundary Mutator:** mengubah `digit > 9` pada algoritma Luhn menjadi `digit >= 9`, atau `amount <= 0` pada verifikasi kontrak menjadi `amount < 0`.
- **Negate Conditionals Mutator:** membalik `!isValidLuhnAccount(accountNumber)` menjadi `isValidLuhnAccount(accountNumber)`.
- **Math & Return Values Mutator:** mengganti operasi aritmatika atau mengubah return `boolean` menjadi selalu `true` atau `false`.

Jika suite test Anda **gagal** saat mutant aktif, mutant tersebut berstatus **KILLED** (test Anda tajam dan berhasil menangkap regresi). Jika suite test tetap **lulus** meskipun kode sudah dirusak, mutant berstatus **SURVIVED**—pertanda jelas bahwa ada cabang batas atau skenario negatif yang belum memiliki asersi kuat. Di laporan HTML PIT, perhatikan metrik *Test Strength* (persentase mutant yang terbunuh dari baris yang tercakup test), bukan sekadar *Line Coverage*. Karena menjalankan seluruh test berulang kali per mutant memakan waktu CPU, praktik terbaik di production adalah mengonfigurasi plugin `pitest-maven` agar `targetClasses` dibatasi khusus ke paket domain kritis (seperti kalkulasi bunga, ledger double-entry, dan validator rekening `BR-36`) serta mengecualikan test integrasi Testcontainers yang lambat lewat `excludedTestClasses`, lalu menjalankannya secara terjadwal di CI malam hari atau sebelum rilis.

## Praktik

Pada bagian ini, kita akan menelusuri proyek `kode/bank-testing` langkah demi langkah untuk melihat bagaimana seluruh konsep di atas bekerja bersama dalam kode Java 25 dan Spring Boot 4.2.0 yang nyata.

### Langkah 1 · Memahami struktur project `bank-testing` dan dependensi Maven

Struktur direktori proyek di dalam `02-spring-boot/bagian-3-production-ready/29-testing-lanjutan/kode/` disusun ringkas agar fokus pada lapisan pengujian tanpa perlu menyalakan container eksternal:

```text
kode/
├── README.md
├── uji.ps1
└── bank-testing/
    ├── mvnw / mvnw.cmd
    ├── pom.xml
    └── src/
        ├── main/java/com/example/belajar/testing/
        │   ├── BankTestingApplication.java
        │   ├── BiFastContractVerifier.java
        │   ├── KenariAccountController.java
        │   ├── KenariAccountRepository.java
        │   └── KenariAccountService.java
        └── test/java/com/example/belajar/testing/
            └── BankTestingApplicationTests.java
```

Buka `kode/bank-testing/pom.xml` untuk memeriksa versi Spring Boot, versi Java, dan starter test yang dipakai:

```xml
<!-- File: kode/bank-testing/pom.xml -->
    <parent>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-starter-parent</artifactId>
        <version>4.2.0</version>
        <relativePath/>
    </parent>

    <groupId>com.example.belajar</groupId>
    <artifactId>bank-testing</artifactId>
    <version>0.1.0-SNAPSHOT</version>
    <name>bank-testing</name>
    <description>Stateless JWT Authentication &amp; Refresh Rotation untuk Bank Kenari</description>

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

Perhatikan bahwa proyek ini menggunakan `spring-boot-starter-parent` versi `4.2.0`, Java `25`, serta `spring-boot-starter-webmvc-test` (modularisasi test starter di Spring Boot 4 yang membawa `MockMvc`, JUnit Jupiter, AssertJ, dan Mockito untuk lapisan Web MVC tanpa menarik dependency JPA atau database yang belum diperlukan).

### Langkah 2 · Menyiapkan repository in-memory untuk isolasi layer

Selanjutnya, lihat `KenariAccountRepository.java`. Repository ini bertindak sebagai *in-memory fake* berbasis `ConcurrentHashMap` yang thread-safe dan sudah terisi dua data seed rekening valid Bank Kenari: `9010000017` (cabang `901`, saldo `10_000_000L`, dibuka `2026-01-10T02:00:00Z`) dan `9020000015` (cabang `902`, saldo `25_000_000L`, dibuka `2026-01-10T02:00:00Z`).

```java
// File: kode/bank-testing/src/main/java/com/example/belajar/testing/KenariAccountRepository.java
package com.example.belajar.testing;

import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

@Repository
public class KenariAccountRepository {
    public record AccountRecord(String accountNumber, String branchCode, long balance, Instant openedAt) {}

    private final Map<String, AccountRecord> accounts = new ConcurrentHashMap<>(Map.of(
            "9010000017", new AccountRecord("9010000017", "901", 10_000_000L, Instant.parse("2026-01-10T02:00:00Z")),
            "9020000015", new AccountRecord("9020000015", "902", 25_000_000L, Instant.parse("2026-01-10T02:00:00Z"))
    ));

    public AccountRecord save(AccountRecord record) {
        accounts.put(record.accountNumber(), record);
        return record;
    }

    public Optional<AccountRecord> findByAccountNumber(String accountNumber) {
        return Optional.ofNullable(accounts.get(accountNumber));
    }
}
```

Menggunakan Java `record` untuk `AccountRecord` membuat fixture data bersifat immutable secara alami: nilai `accountNumber`, `branchCode`, `balance`, dan `openedAt` tidak dapat dimutasi di tengah jalan oleh kode lain setelah objek dibuat.

> [!NOTE]
> `AccountRecord` pada contoh lab ini memakai `long` untuk menyederhanakan simulasi nominal IDR bulat tanpa pecahan sen. Di sistem core banking production dan capstone, saldo dan nominal transaksi wajib menggunakan `BigDecimal` dengan scale dan `RoundingMode` eksplisit agar bebas dari galat pembulatan.

### Langkah 3 · Menerapkan validasi Luhn `BR-36` dan `Clock` deterministik di service

Pada `KenariAccountService.java`, aturan bisnis nomor rekening `BR-36` diimplementasikan bersama penyuntikan `Clock`. Setiap nomor rekening harus terdiri dari tepat 10 digit angka (`\d{10}`) dan memenuhi algoritma Luhn mod 10.

```java
// File: kode/bank-testing/src/main/java/com/example/belajar/testing/KenariAccountService.java
package com.example.belajar.testing;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Instant;
import java.util.Optional;

@Service
public class KenariAccountService {
    private final KenariAccountRepository repository;
    private final Clock clock;

    @Autowired
    public KenariAccountService(KenariAccountRepository repository) {
        this(repository, Clock.systemUTC());
    }

    public KenariAccountService(KenariAccountRepository repository, Clock clock) {
        this.repository = repository;
        this.clock = clock;
    }

    public boolean isValidLuhnAccount(String accountNumber) {
        if (accountNumber == null || !accountNumber.matches("\\d{10}")) {
            return false;
        }
        int sum = 0;
        boolean doubleDigit = false;
        for (int i = accountNumber.length() - 1; i >= 0; i--) {
            int digit = accountNumber.charAt(i) - '0';
            if (doubleDigit) {
                digit *= 2;
                if (digit > 9) {
                    digit -= 9;
                }
            }
            sum += digit;
            doubleDigit = !doubleDigit;
        }
        return sum % 10 == 0;
    }

    public KenariAccountRepository.AccountRecord openAccount(String accountNumber, String branchCode, long initialBalance) {
        if (!isValidLuhnAccount(accountNumber)) {
            throw new IllegalArgumentException("Nomor rekening gagal validasi Luhn BR-36");
        }
        return repository.save(new KenariAccountRepository.AccountRecord(
                accountNumber, branchCode, initialBalance, Instant.now(clock)
        ));
    }

    public Optional<KenariAccountRepository.AccountRecord> findAccount(String accountNumber) {
        if (!isValidLuhnAccount(accountNumber)) {
            throw new IllegalArgumentException("Format nomor rekening tidak valid");
        }
        return repository.findByAccountNumber(accountNumber);
    }
}
```

Mari telusuri algoritma Luhn mod 10 pada `isValidLuhnAccount` langkah demi langkah:

1. Pertama, guard clause memeriksa `accountNumber == null || !accountNumber.matches("\\d{10}")` untuk menolak string null, panjang bukan 10 digit, atau karakter non-angka sebelum masuk ke loop perhitungan.
2. Loop berjalan dari digit paling kanan (`i = accountNumber.length() - 1`, yaitu check digit) menuju paling kiri (`i = 0`).
3. Setiap digit kedua dari kanan (`doubleDigit == true`) dikalikan 2; jika hasilnya lebih besar dari 9 (`digit > 9`), dikurangi 9 (ekuivalen dengan menjumlahkan kedua digit hasilnya, misalnya `16 -> 1 + 6 = 7`).
4. Total seluruh digit dijumlahkan ke `sum`, lalu dianggap valid hanya jika `sum % 10 == 0`. Untuk `"9010000017"`, totalnya habis dibagi 10 (`true`), sedangkan `"9010000018"` meleset 1 pada check digit (`false`).

Perhatikan pula bahwa `findAccount` menolak nomor rekening yang gagal validasi Luhn dengan melempar `IllegalArgumentException` *sebelum* memanggil `repository.findByAccountNumber(...)`. Ini sesuai aturan `BR-36` di capstone agar query database tidak terbuang untuk nomor rekening yang secara matematis mustahil valid (melindungi database dari serangan enumerasi atau salah ketik masif).

### Langkah 4 · Mengekspos endpoint REST dan Problem Details di controller

`KenariAccountController.java` hanya bergantung pada `KenariAccountService` melalui constructor injection—tidak pernah menyentuh `KenariAccountRepository` secara langsung. Saat `findAccount` melempar `IllegalArgumentException`, `@ExceptionHandler` mengubahnya menjadi respons `ProblemDetail` (RFC 9457) dengan status HTTP `400 Bad Request` dan title `"Permintaan tidak valid"`.

```java
// File: kode/bank-testing/src/main/java/com/example/belajar/testing/KenariAccountController.java
package com.example.belajar.testing;

import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/accounts")
public class KenariAccountController {
    private final KenariAccountService accountService;

    public KenariAccountController(KenariAccountService accountService) {
        this.accountService = accountService;
    }

    public record ValidateAccountRequest(String accountNumber) {}

    @PostMapping("/validate")
    public Map<String, Object> validate(@RequestBody ValidateAccountRequest body) {
        boolean valid = accountService.isValidLuhnAccount(body.accountNumber());
        return Map.of("accountNumber", body.accountNumber(), "luhnValid", valid);
    }

    @GetMapping("/{accountNumber}")
    public ResponseEntity<KenariAccountRepository.AccountRecord> getAccount(@PathVariable String accountNumber) {
        return accountService.findAccount(accountNumber)
                .map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    @ExceptionHandler(IllegalArgumentException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    public ProblemDetail handleInvalid(IllegalArgumentException ex) {
        ProblemDetail pd = ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, ex.getMessage());
        pd.setTitle("Permintaan tidak valid");
        return pd;
    }
}
```

Perhatikan perbedaan perilaku kedua endpoint: `POST /api/v1/accounts/validate` adalah endpoint diagnostik yang tetap mengembalikan `200 OK` dengan field `"luhnValid": false` saat nomor rekening salah, sedangkan `GET /api/v1/accounts/{accountNumber}` mengembalikan `400 Bad Request` (`ProblemDetail`) jika format Luhn tidak valid, `404 Not Found` jika Luhn valid namun nomor rekening belum terdaftar, dan `200 OK` jika ditemukan. Menguji seluruh cabang status ini melalui `MockMvc` memastikan tidak ada regresi pada kontrak HTTP.

### Langkah 5 · Memverifikasi kontrak payload BI-FAST

`BiFastContractVerifier.java` memeriksa kontrak skema payload transfer BI-FAST. Seluruh field wajib (`endToEndId`, `sourceAccount`, `targetAccount`, `amount`, `status`) harus ada di `Map` dan bernilai non-null, serta `amount` wajib berupa instance `Number` (memanfaatkan pattern matching Java modern `instanceof Number n`) dengan `longValue() > 0`.

```java
// File: kode/bank-testing/src/main/java/com/example/belajar/testing/BiFastContractVerifier.java
package com.example.belajar.testing;

import java.util.Map;
import java.util.Set;

public final class BiFastContractVerifier {
    private static final Set<String> REQUIRED_FIELDS = Set.of(
            "endToEndId", "sourceAccount", "targetAccount", "amount", "status"
    );

    private BiFastContractVerifier() {}

    public static void verifyTransferResponse(Map<String, Object> payload) {
        for (String field : REQUIRED_FIELDS) {
            if (!payload.containsKey(field) || payload.get(field) == null) {
                throw new IllegalStateException("Kontrak BI-FAST melanggar field wajib: " + field);
            }
        }
        if (!(payload.get("amount") instanceof Number n) || n.longValue() <= 0) {
            throw new IllegalStateException("Kontrak BI-FAST mewajibkan amount positif");
        }
    }
}
```

### Langkah 6 · Menulis test terpadu: `MockMvc`, `Clock`, kontrak, dan aturan lapisan

Seluruh pilar pengujian dirangkum di `BankTestingApplicationTests.java`. Kelas ini memakai `@SpringBootTest` bersama `@AutoConfigureMockMvc` (perhatikan paket Spring Boot 4 yang baru: `org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc`) dan menguji tiga aspek utama:

1. `validasiLuhnDanGetAccountViaMockMvc()`: menguji `POST /api/v1/accounts/validate` untuk nomor valid (`9010000017`) dan tidak valid (`9010000018`), lalu menguji `GET /api/v1/accounts/9020000015` (mengembalikan `200 OK` dan `branchCode == "902"`) serta `GET /api/v1/accounts/9010000018` (mengembalikan `400 Bad Request` via `ProblemDetail`).
2. `clockDeterministikDanKontrakBiFast()`: membuat `KenariAccountService` dengan `Clock.fixed` pada `2026-06-15T10:15:30Z` agar `openedAt` terverifikasi deterministik, serta memverifikasi payload transfer BI-FAST dengan `BiFastContractVerifier`.
3. `controllerTidakBolehMengaksesRepositoryLangsung()`: memeriksa seluruh field di `KenariAccountController` lewat refleksi agar tidak ada akses langsung ke `KenariAccountRepository`.

```java
// File: kode/bank-testing/src/test/java/com/example/belajar/testing/BankTestingApplicationTests.java
package com.example.belajar.testing;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import java.lang.reflect.Field;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class BankTestingApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void validasiLuhnDanGetAccountViaMockMvc() throws Exception {
        mockMvc.perform(post("/api/v1/accounts/validate")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"accountNumber\":\"9010000017\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.luhnValid").value(true));

        mockMvc.perform(post("/api/v1/accounts/validate")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"accountNumber\":\"9010000018\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.luhnValid").value(false));

        mockMvc.perform(get("/api/v1/accounts/9020000015"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.branchCode").value("902"));

        mockMvc.perform(get("/api/v1/accounts/9010000018"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void clockDeterministikDanKontrakBiFast() {
        Instant fixed = Instant.parse("2026-06-15T10:15:30Z");
        KenariAccountService svc = new KenariAccountService(
                new KenariAccountRepository(), Clock.fixed(fixed, ZoneOffset.UTC)
        );
        var created = svc.openAccount("9010000017", "901", 5_000_000L);
        assertEquals(fixed, created.openedAt());

        Map<String, Object> biFastPayload = Map.of(
                "endToEndId", "E2E-KENARI-001",
                "sourceAccount", "9010000017",
                "targetAccount", "9020000015",
                "amount", 2_500_000L,
                "status", "SETTLED"
        );
        assertDoesNotThrow(() -> BiFastContractVerifier.verifyTransferResponse(biFastPayload));
    }

    @Test
    void controllerTidakBolehMengaksesRepositoryLangsung() {
        for (Field f : KenariAccountController.class.getDeclaredFields()) {
            assertNotEquals(
                    KenariAccountRepository.class,
                    f.getType(),
                    "Aturan ArchUnit: controller wajib lewat service, bukan repository langsung"
            );
        }
    }
}
```

### Menjalankan dan menguji

Jalankan seluruh suite test dari folder `kode/bank-testing` menggunakan Maven Wrapper di PowerShell, atau jalankan skrip `uji.ps1` dari folder `kode/`:

```powershell
cd 02-spring-boot\bagian-3-production-ready\29-testing-lanjutan\kode\bank-testing
.\mvnw.cmd test
```

Atau memakai skrip otomatis dari folder `kode/`:

```powershell
cd 02-spring-boot\bagian-3-production-ready\29-testing-lanjutan\kode
pwsh -NoProfile -File .\uji.ps1
```

Hasil yang diharapkan:

```text
  .   ____          _            __ _ _
 /\\ / ___'_ __ _ _(_)_ __  __ _ \ \ \ \
( ( )\___ | '_ | '_| | '_ \/ _` | \ \ \ \
 \\/  ___)| |_)| | | | | || (_| |  ) ) ) )
  '  |____| .__|_| |_|_| |_\__, | / / / /
 =========|_|==============|___/=/_/_/_/

 :: Spring Boot ::                (v4.2.0)

... INFO ... BankTestingApplicationTests      : Started BankTestingApplicationTests in 1.965 seconds
LULUS bank-testing
```

Seluruh 3 metode test di `BankTestingApplicationTests` berjalan dan lulus tanpa memerlukan container eksternal.

## Konvensi & best practice production

- **Pisahkan test cepat dan test berat dengan JUnit `@Tag` atau profil Maven:** beri tag `@Tag("integration")` pada test yang memakai Testcontainers agar saat siklus *coding* lokal Anda cukup menjalankan unit test dan test slice dalam hitungan detik, sementara CI menjalankan keseluruhan suite.
- **Pakai Test Data Builder untuk fixture domain:** alih-alih menulis konstruktor dengan 8 parameter di setiap test case, buat fluent builder (seperti `AccountTestBuilder` pada Latihan 2) dengan nilai default valid Bank Kenari. Setiap test hanya menimpa satu atau dua field yang relevan dengan skenario uji, sehingga test tetap terbaca saat entity bertambah kolom baru.
- **Minimalkan variasi konteks `@SpringBootTest`:** hindari menaruh `@MockitoBean` dengan kombinasi berbeda-beda di setiap kelas test karena itu memaksa Spring membuat `ApplicationContext` baru berulang kali. Letakkan integrasi pada satu atau dua kelas dasar bersama (memakai singleton Testcontainers), dan uji variasi cabang logika di unit test murni.
- **Isolasi data antar-test secara ketat:** jangan pernah mengandalkan urutan eksekusi method test (`@TestMethodOrder`) atau berbagi nomor rekening/ID transaksi yang sama antar-test yang mengubah saldo. Gunakan nomor rekening unik per skenario atau buat fixture baru melalui builder agar test aman dijalankan paralel.
- **Uji nilai batas (boundary value) secara eksplisit:** untuk setiap aturan bisnis bernilai angka (`amount > 0`, `digit > 9` di Luhn, limit harian transaksi, atau batas retry inquiry `30`), selalu tulis minimal tiga kasus: tepat di bawah batas, tepat di batas, dan tepat di atas batas.
- **Terapkan aturan arsitektur secara otomatis di CI:** jadikan aturan ArchUnit (controller tidak boleh menyentuh repository, paket domain tidak boleh mengimpor `org.springframework.web`) sebagai test JUnit biasa agar setiap pull request yang melanggar langsung ditolak oleh pipeline build.

> [!IMPORTANT]
> **Di production:** Jalankan unit test domain, test slice (`@WebMvcTest`), dan ArchUnit pada setiap commit PR agar umpan balik selesai di bawah 30 detik; jalankan integration test Testcontainers PostgreSQL serta verifikasi contract test pada pipeline CI merge utama; dan jadwalkan `pitest` (mutation testing) secara berkala pada paket domain kritis seperti kalkulasi bunga, ledger double-entry, dan validasi Luhn.

## Kesalahan umum (anti-pattern)

### 1. Memanggil `Instant.now()` langsung dan memakai `Thread.sleep` di test

```java
// File: Contoh anti-pattern (salah)
public AccountRecord openAccount(String accountNumber, String branchCode, long initialBalance) {
    return repository.save(new AccountRecord(
            accountNumber, branchCode, initialBalance, Instant.now() // Sulit diuji deterministik
    ));
}
```

Akibatnya: test tidak bisa memverifikasi timestamp pembukaan rekening atau batas waktu cut-off EOD secara presisi. Jika developer menambalnya dengan `Thread.sleep(...)` untuk menguji perubahan waktu atau kedaluwarsa, suite CI menjadi lambat dan sering gagal acak saat CPU runner sedang sibuk.

```java
// File: kode/bank-testing/src/main/java/com/example/belajar/testing/KenariAccountService.java (benar)
public KenariAccountRepository.AccountRecord openAccount(String accountNumber, String branchCode, long initialBalance) {
    if (!isValidLuhnAccount(accountNumber)) {
        throw new IllegalArgumentException("Nomor rekening gagal validasi Luhn BR-36");
    }
    return repository.save(new KenariAccountRepository.AccountRecord(
            accountNumber, branchCode, initialBalance, Instant.now(clock)
    ));
}
```

### 2. Memakai H2 in-memory untuk menguji perilaku transaksi dan locking PostgreSQL

```java
// File: Contoh konfigurasi anti-pattern (salah)
// application-test.properties:
// spring.datasource.url=jdbc:h2:mem:bankdb;MODE=PostgreSQL
```

Akibatnya: test integrasi terasa cepat dan lulus di lokal, tetapi bug kritis baru meledak di production. H2 tidak meniru perilaku MVCC PostgreSQL pada `SELECT ... FOR UPDATE`, `SKIP LOCKED`, maupun sintaks `jsonb` dan constraint parsial, sehingga potensi deadlock atau double-spending saat konkurensi tinggi tidak pernah terdeteksi sebelum rilis.

```java
// File: Ilustrasi Testcontainers + @ServiceConnection (benar untuk integration test DB)
@Container
@ServiceConnection
static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:17-alpine");
```

> [!WARNING]
> **Jebakan:** Menggunakan database H2 in-memory untuk menguji perilaku locking PostgreSQL (`SELECT ... FOR UPDATE` atau `SKIP LOCKED`) atau migrasi Flyway yang memakai fitur spesifik PostgreSQL sering menyembunyikan bug concurrency dan SQL yang baru muncul di production. Pakai Testcontainers PostgreSQL untuk test integrasi database.

### 3. Mengizinkan controller menyuntikkan repository secara langsung

```java
// File: Contoh anti-pattern (salah)
@RestController
@RequestMapping("/api/v1/accounts")
public class BrokenAccountController {
    private final KenariAccountRepository repository; // Melewati service

    public BrokenAccountController(KenariAccountRepository repository) {
        this.repository = repository;
    }
}
```

Akibatnya: aturan bisnis `BR-36` (penolakan nomor rekening tidak valid sebelum menyentuh database), pencatatan audit, serta batasan otorisasi di service layer terlewati begitu saja. Di modul selanjutnya, kesalahan ini juga memicu kebocoran entity database langsung ke respons JSON.

```java
// File: kode/bank-testing/src/main/java/com/example/belajar/testing/KenariAccountController.java (benar)
@RestController
@RequestMapping("/api/v1/accounts")
public class KenariAccountController {
    private final KenariAccountService accountService;

    public KenariAccountController(KenariAccountService accountService) {
        this.accountService = accountService;
    }
}
```

### 4. Menguji hanya jalur sukses tanpa skenario batas dan asersi kontrak

```java
// File: Contoh anti-pattern (salah)
@Test
void testValidasiLuhn() {
    assertTrue(service.isValidLuhnAccount("9010000017"));
}
```

Akibatnya: line coverage memang terlihat tinggi, tetapi jika seseorang tidak sengaja mengubah `digit > 9` menjadi `digit >= 9` atau membuang pengecekan panjang 10 digit, test di atas masih tetap lulus. Mutasi kode lolos ke production dan nomor rekening dengan digit cek salah bisa masuk ke database.

```java
// File: Pola pengujian batas (benar)
@Test
void testValidasiLuhnLengkap() {
    assertTrue(service.isValidLuhnAccount("9010000017"));
    assertFalse(service.isValidLuhnAccount("9010000018")); // digit cek salah
    assertFalse(service.isValidLuhnAccount("901000001"));  // kurang dari 10 digit
    assertFalse(service.isValidLuhnAccount(null));         // null input
}
```

### 5. Menaruh `@MockitoBean` berbeda-beda atau `@DirtiesContext` di setiap kelas test

```java
// File: Contoh anti-pattern (salah)
@SpringBootTest
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class LambatIntegrationTest {
    @MockitoBean
    private BiFastClient biFastClient;
    // Setiap method test menghancurkan dan membangun ulang seluruh ApplicationContext
}
```

Akibatnya: `ContextCache` Spring tidak pernah terpakai. Setiap method test memicu startup ulang seluruh bean, Flyway, dan koneksi pool, sehingga durasi CI membengkak dari puluhan detik menjadi belasan menit. Gunakan `@DirtiesContext` hanya bila benar-benar ada state statis yang tidak bisa dibersihkan dengan cara lain, dan pisahkan test unit ber-mock dari kelas `@SpringBootTest`.

## Di dunia nyata

Pada sistem core banking seperti **Bank Kenari (PT Bank Kenari Nusantara)**, pengujian berlapis menjadi pagar pengaman utama sebelum kode menyentuh uang nasabah. Setiap pembaruan format payload pesan transfer BI-FAST diverifikasi dengan contract test agar penambahan atau perubahan field (seperti `endToEndId`, `sourceAccount`, `targetAccount`, `amount`, dan `status`) tidak memutus komunikasi antara core ledger dan payment gateway.

Sementara itu, seluruh aturan nomor rekening 10 digit cabang Jakarta (`901`, contoh `9010000017`) dan cabang Makassar (`902`, contoh `9020000015`) diuji dengan unit test Luhn `BR-36` beserta kasus batasnya, proses pembukaan rekening dan penentuan tanggal pembukuan memakai `Clock` deterministik, dan aturan dependensi lapisan ditegakkan lewat tes arsitektur otomatis di pipeline CI. Untuk suite integrasi yang menyentuh database ledger PostgreSQL di milestone capstone, tim memakai Testcontainers dengan `@ServiceConnection` agar skema Flyway, constraint unik, dan locking transaksi teruji pada engine database yang sama persis dengan production.

## Latihan

Seluruh latihan berikut memiliki solusi referensi di folder `solusi/latihan-1/` hingga `solusi/latihan-4/` yang dapat dijalankan langsung menggunakan `java -ea <NamaFile>.java` (pada JDK 11+ / Java 25):

1. **[Dasar]** Implementasikan kelas `LuhnAccountValidator` (`solusi/latihan-1/LuhnAccountValidator.java`) untuk memvalidasi nomor rekening 10 digit sesuai aturan `BR-36` menggunakan algoritma Luhn mod 10.
   - *Kriteria selesai:* `java -ea LuhnAccountValidator.java` di `solusi/latihan-1/` mencetak `LULUS LuhnAccountValidator` dengan assertion lulus untuk `"9010000017"` (valid), `"9020000015"` (valid), dan `"9010000018"` (ditolak).
2. **[Dasar]** Bangun `AccountTestBuilder` (`solusi/latihan-2/AccountTestBuilder.java`) menggunakan pola fluent builder dengan nilai default rekening Bank Kenari (`number = "9010000017"`, `branch = "901"`, `balance = 1_000_000L`) agar skenario test cukup menimpa field yang berubah.
   - *Kriteria selesai:* `java -ea AccountTestBuilder.java` di `solusi/latihan-2/` mencetak `LULUS AccountTestBuilder` dan menghasilkan fixture cabang `"902"` dengan saldo default `1_000_000L` tanpa perlu mengisi ulang parameter saldo.
3. **[Menengah]** Buat `LayerDependencyRule` (`solusi/latihan-3/LayerDependencyRule.java`) berbasis refleksi Java (`Class.getDeclaredFields()`) yang mendeteksi apakah sebuah kelas controller memegang field bertipe repository secara langsung dan melempar `AssertionError` jika melanggar.
   - *Kriteria selesai:* `java -ea LayerDependencyRule.java` di `solusi/latihan-3/` mencetak `LULUS LayerDependencyRule` saat memeriksa controller yang hanya bergantung pada service, dan melempar `AssertionError` jika diuji terhadap controller yang menyuntikkan repository langsung.
4. **[Tantangan]** Implementasikan `BiFastContractCheck` (`solusi/latihan-4/BiFastContractCheck.java`) untuk memvalidasi kelengkapan lima field wajib payload respons transfer BI-FAST (`endToEndId`, `sourceAccount`, `targetAccount`, `amount`, `status`) serta memastikan `amount` bertipe `Number` positif.
   - *Kriteria selesai:* `java -ea BiFastContractCheck.java` di `solusi/latihan-4/` mencetak `LULUS BiFastContractCheck` dengan payload valid mengembalikan `true` dan payload tidak lengkap atau ber-`amount` `0L` mengembalikan `false`.

## Ringkasan

- **Piramida testing Spring Boot** menyeimbangkan unit test domain yang cepat, test slice terfokus (`@WebMvcTest`, `@DataJpaTest`), integration test `@SpringBootTest` + `MockMvc`/`RestTestClient`, contract test, dan quality gate arsitektur sambil menjaga `ContextCache` tetap efisien.
- **Suntikkan `java.time.Clock`** ke seluruh service yang bergantung pada waktu agar skenario pembukaan rekening, hold, dan cut-off EOD dapat diuji deterministik dengan `Clock.fixed(...)` atau `Clock.offset(...)` tanpa `Thread.sleep`.
- **Bedakan fake in-memory dari Testcontainers:** fake `ConcurrentHashMap` cocok untuk isolasi unit/MVC lab offline seperti `bank-testing`, sedangkan pengujian locking, transaksi, dan query PostgreSQL wajib memakai Testcontainers + `@ServiceConnection`, bukan H2.
- **Contract testing (BI-FAST)** memastikan produsen dan konsumen API sepakat pada field wajib dan tipe data payload sebelum rilis ke production.
- **ArchUnit dan mutation testing (PIT)** menutup dua celah utama: mencegah erosi batas lapisan antarkelas dan mendeteksi asersi test yang lemah meskipun line coverage terlihat tinggi.

## Referensi resmi

- [Spring Boot Reference: Testing](https://docs.spring.io/spring-boot/reference/testing/index.html)
- [Spring Boot Reference: Testcontainers](https://docs.spring.io/spring-boot/reference/testing/testcontainers.html)
- [Spring Cloud Contract Reference Documentation](https://docs.spring.io/spring-cloud-contract/reference/)
- [Testcontainers for Java Documentation](https://java.testcontainers.org/)
- [ArchUnit User Guide](https://www.archunit.org/userguide/html/000_Index.html)
- [PIT Mutation Testing Documentation](https://pitest.org/quickstart/maven/)

## Checkpoint capstone

Terapkan modul ini ke [Capstone · Mini Core Banking (Milestone M2)](../../capstone-core-banking/README.md):

- [ ] Unit test validasi nomor rekening Luhn `BR-36` dan aturan bisnis berwaktu memakai `Clock` deterministik (`Clock.fixed`).
- [ ] Suite uji `MockMvc` memverifikasi status HTTP, validasi payload, dan respons `ProblemDetail` pada endpoint rekening dan transaksi.
- [ ] Integration test database memakai Testcontainers PostgreSQL + `@ServiceConnection` untuk memverifikasi migrasi Flyway dan locking transaksi.
- [ ] Contract test BI-FAST memverifikasi kelengkapan field wajib dan tipe nominal pada payload transfer antarbank.
- [ ] Aturan dependensi lapisan (controller tidak mengakses repository langsung) terpasang sebagai test otomatis di suite CI.

---

← [28 · Security hardening & kepatuhan](../28-security-hardening-dan-kepatuhan/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) · [30 · Caching](../30-caching/README.md) →
