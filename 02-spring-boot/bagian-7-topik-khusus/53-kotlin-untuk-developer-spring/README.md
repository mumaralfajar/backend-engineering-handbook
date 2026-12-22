# Modul 53 — Kotlin untuk Developer Spring (Opsional)

> **Track:** Spring Boot (Java) · **Bagian VII:** Topik khusus track · **Level:** Lanjut · **Estimasi:** ±5 jam
>
> **Prasyarat:** [Modul 52 · JVM internals & troubleshooting production](../52-jvm-internals-dan-troubleshooting-production/README.md)

Di banyak tim backend berbasis ekosistem Spring Boot, pertanyaan ini hampir pasti muncul cepat atau lambat: haruskah seluruh atau sebagian service baru ditulis dengan Kotlin? Kotlin berjalan di atas [JVM](../../../05-lampiran/glosarium.md#jvm) yang sama dengan Java 25, menghasilkan [bytecode](../../../05-lampiran/glosarium.md#bytecode) yang dapat berinteroperasi langsung dalam satu project Maven atau Gradle, dan memiliki dukungan resmi kelas satu dari tim Spring Framework serta Spring Boot. Namun, memindahkan sebagian kode ke Kotlin tanpa memahami perbedaan mekanisme default—mulai dari [null safety](../../../05-lampiran/glosarium.md#null-safety), modifier `final` yang berbenturan dengan [CGLIB](../../../05-lampiran/glosarium.md#cglib) [proxy](../../../05-lampiran/glosarium.md#proxy), hingga perbedaan model konkurensi coroutines dengan [virtual threads](../../../05-lampiran/glosarium.md#virtual-threads)—justru memunculkan bug halus yang baru terlihat di production.

Modul opsional ini membantu Anda sebagai developer Spring Boot di **Bank Kenari (PT Bank Kenari Nusantara)** menilai secara objektif kapan Kotlin layak dipakai, menerjemahkan idiom inti Kotlin ke padanannya di Java 25, serta menghindari jebakan klasik integrasi Spring Boot 4 dengan Kotlin. Seluruh proyek contoh yang dapat dijalankan lokal di folder [`kode/bank-kotlin`](kode/bank-kotlin/pom.xml) ditulis dalam **Java 25 murni** dengan Spring Boot `4.2.0` untuk mensimulasikan jembatan interoperabilitas Java–Kotlin secara offline tanpa memerlukan compiler Kotlin, database, maupun broker eksternal; setiap potongan sintaks Kotlin murni di materi ini diberi penanda jelas sebagai contoh perbandingan referensi agar Anda selalu bisa membedakan mana kode yang ikut di-compile dan mana yang bersifat ilustratif.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Membandingkan cara kerja [bytecode](../../../05-lampiran/glosarium.md#bytecode) Kotlin dan Java 25 serta memetakan fitur utama (`String?`, `data class`, `sealed class`, `suspend`) ke padanan Java 25 (`Optional`, `record`, `sealed interface`, [virtual threads](../../../05-lampiran/glosarium.md#virtual-threads)).
2. Menerapkan pola [null safety](../../../05-lampiran/glosarium.md#null-safety) bergaya safe-call (`?.`) dan Elvis operator (`?:`) pada jembatan DTO Java–Kotlin, termasuk menangani nilai `null`, string kosong, dan spasi di tepi.
3. Memodelkan hasil operasi finansial yang terbatas secara exhaustive memakai `sealed interface` dan `record` sebagai padanan `sealed class` Kotlin.
4. Mendiagnosis penyebab kegagalan silent pada anotasi `@Transactional` di class Kotlin akibat modifier `final` default, serta memvalidasi kesiapan [CGLIB](../../../05-lampiran/glosarium.md#cglib) proxy menggunakan compiler plugin `kotlin-spring` (`all-open`).
5. Menjelaskan perbedaan trade-off arsitektur antara Kotlin coroutines (`suspend`, `Flow`) dan Java 25 [virtual threads](../../../05-lampiran/glosarium.md#virtual-threads) beserta [structured concurrency](../../../05-lampiran/glosarium.md#structured-concurrency) (`JEP 505`, preview) pada beban kerja I/O perbankan.
6. Merancang konfigurasi Spring Boot 4 berbasis Kotlin yang siap production, termasuk `jackson-module-kotlin` versi Jackson 3, JSpecify nullability, dan strategi migrasi bertahap satu service kecil.

## Konsep

### Masalah yang diselesaikan

Pada sistem inti seperti **Bank Kenari (PT Bank Kenari Nusantara)**, basis kode utama (`corebanking-app`) berkembang pesat di Java 25 dan Spring Boot 4. Ketika tim ingin menambahkan modul layanan pendukung baru—misalnya adapter integrasi mitra, gateway notifikasi ringan, atau layanan validasi cepat—dua masalah nyata langsung muncul bila tim mencoba mengadopsi Kotlin secara tergesa-gesa tanpa pemahaman mekanis di bawah kap:

Pertama, **friction di batas antarbahasa**. Service baru mungkin memanggil DTO, service, atau exception yang masih ditulis dalam Java. Di Kotlin, ketidakjelasan apakah nilai balik method Java boleh `null` menghasilkan *platform type* (`String!`) yang melumpuhkan perlindungan [null safety](../../../05-lampiran/glosarium.md#null-safety) di compile time. Sebaliknya, di sisi Java, pemanggil sering tidak menyadari bahwa parameter Kotlin tertentu diklaim non-null dan diam-diam mengirim `null`, sehingga memicu kegagalan runtime yang sulit dilacak.

Kedua, **asumsi tersembunyi framework Spring terhadap class Java**. Spring Framework berevolusi puluhan tahun di atas konvensi Java di mana class dan method bersifat non-`final` secara default sehingga [CGLIB](../../../05-lampiran/glosarium.md#cglib) dapat membentuk subclass proxy untuk `@Transactional`, `@Configuration`, dan `@Cacheable`. Di Kotlin, default-nya justru kebalikannya: semua class dan method bersifat `final`. Selain itu, Jackson memerlukan refleksi parameter constructor utama untuk mendeserialisasi `data class` tanpa no-arg constructor, dan JPA menuntut constructor kosong serta class non-`final` untuk lazy proxy.

```mermaid
flowchart LR
    KT["Kode Kotlin (@Service / @Transactional)"] --> ALL["Plugin kotlin-spring (all-open)"]
    ALL --> BYTE["Bytecode JVM (class open)"]
    BYTE --> PROXY["Spring CGLIB Proxy"]
    JV["Modul Java 25 (record dan sealed)"] <-->|"Interoperabilitas JVM"| KT
```

Di samping masalah kompatibilitas tersebut, banyak tim bingung memilih apakah perlu beralih ke Kotlin hanya demi konkurensi atau ringkasnya sintaks. Di era **Java 25 LTS**, kesenjangan ergonomi sudah menyempit berkat `record`, `sealed interface`, [pattern matching](../../../05-lampiran/glosarium.md#pattern-matching) `switch`, dan [virtual threads](../../../05-lampiran/glosarium.md#virtual-threads). Memahami *kenapa* tiap fitur dirancang demikian membantu keputusan arsitektur tetap berbasis fakta teknis.

### Dasar Kotlin, bytecode JVM, dan interoperabilitas dua arah

Kotlin adalah bahasa bertipe statis buatan JetBrains yang dikompilasi ke [bytecode](../../../05-lampiran/glosarium.md#bytecode) [JVM](../../../05-lampiran/glosarium.md#jvm) yang sama dengan output `javac`. Artinya, saat aplikasi dikemas menjadi JAR Spring Boot, tidak ada mesin virtual terpisah dan tidak ada lapisan RPC di antara class Java dan class Kotlin. Keduanya hidup di classloader yang sama, berbagi heap, memakai garbage collector yang sama, dan tampil sebagai stack frame biasa pada thread dump maupun Java Flight Recorder yang sudah Anda pelajari di Modul 52.

Kelebihan praktis dari model kompilasi ini adalah Anda bisa melakukan **adopsi bertahap per file atau per modul**, bukan menulis ulang seluruh sistem sekaligus. Satu class `@RestController` Kotlin dapat menerima dependency `@Service` Java melalui [constructor injection](../../../05-lampiran/glosarium.md#constructor-injection), dan sebaliknya sebuah `@Service` Java dapat memanggil fungsi Kotlin secara langsung.

Meski begitu, interoperabilitas di level bytecode tidak otomatis berarti ergonomi di level source code terasa mulus. Beberapa fitur Kotlin menghasilkan signature bytecode khusus:

- **Default argument**: Di Kotlin, Anda dapat menulis parameter default seperti `branch: String = "PUSAT"`. Java tidak mengenal default argument, sehingga dari sisi Java method tersebut tampak menuntut semua parameter kecuali pengembang Kotlin menambahkan anotasi `@JvmOverloads` agar [compiler](../../../05-lampiran/glosarium.md#compiler) menghasilkan beberapa overload constructor atau method.
- **Top-level function**: Di Kotlin, fungsi dapat berdiri langsung di luar class (misalnya di file `BranchUtils.kt`). Di bytecode, `kotlinc` membungkusnya menjadi static method pada class sintetis `BranchUtilsKt`. Anotasi `@file:JvmName("BranchHelpers")` sering dipakai bila nama class yang dipanggil dari Java harus lebih bersih.
- **Companion object**: Kotlin tidak punya keyword `static` seperti Java. Anggota mirip static diletakkan di dalam `companion object`. Agar Java bisa memanggilnya langsung seperti `BranchCode.defaultBranch()` tanpa perantara `.Companion`, diperlukan anotasi `@JvmStatic`.
- **Property Kotlin**: Deklarasi `val accountNumber: String` otomatis dikompilasi menjadi private field ditambah getter `getAccountNumber()`. Di sisi lain, `record` Java memakai accessor `accountNumber()` tanpa awalan `get`. Untungnya, sejak Kotlin 1.5+, compiler Kotlin langsung mengenali komponen `record` Java sebagai property yang nyaman diakses lewat `tx.amountIdr()`.

Tabel berikut merangkum pemetaan konsep inti yang paling sering ditemui developer Spring Boot saat membaca kode campuran Java 25 dan Kotlin:

| Aspek | Kotlin (baseline Spring Boot 4: 2.2+) | Java 25 LTS | Catatan interoperabilitas |
|---|---|---|---|
| Nullability | `String` vs `String?`, `?.`, `?:` | `Optional<T>`, `@Nullable` / `@NonNull` (JSpecify) | Java tanpa anotasi menjadi platform type `T!` di Kotlin |
| DTO immutable | `data class` (default arg, `copy()`) | `record` (tanpa default arg & `copy()`) | Keduanya dikenali baik oleh Jackson 3 (Kotlin butuh `jackson-module-kotlin`) |
| Hierarki tertutup | `sealed class` / `sealed interface` | `sealed interface` / `sealed class` + `permits` | `when` (Kotlin) dan `switch` (Java) sama-sama exhaustive |
| Constructor DI | `class Svc(private val repo: Repo)` | Field `private final` + constructor eksplisit | Sama-sama memenuhi praktik [constructor injection](../../../05-lampiran/glosarium.md#constructor-injection) |
| Modifier class default | `final` (harus `open` atau plugin `all-open`) | non-`final` (bisa di-subclass CGLIB) | Sumber bug klasik `@Transactional` yang tidak aktif |
| Konkurensi ringan | Coroutines (`suspend`, `Flow`) | [Virtual threads](../../../05-lampiran/glosarium.md#virtual-threads) + `StructuredTaskScope` (preview `JEP 505`) | Coroutines mengubah model signature (CPS); virtual thread mempertahankan gaya blocking |

### Null safety: sistem tipe Kotlin vs `Optional` dan JSpecify di Java

Salah satu alasan terbesar developer tertarik pada Kotlin adalah **[null safety](../../../05-lampiran/glosarium.md#null-safety) di dalam sistem tipe**. Di Kotlin, `String` dan `String?` adalah dua tipe yang benar-benar berbeda pada saat compile. Memanggil `branchCode.trim()` pada variabel bertipe `String?` langsung gagal di tahap kompilasi, bukan melempar `NullPointerException` saat trafik nasabah sedang tinggi.

Kotlin menyediakan tiga operator utama untuk mengelola nilai yang boleh `null`:

1. **Safe call (`?.`)**: Mengevaluasi ekspresi sebelah kanan hanya jika penerima tidak `null`; jika `null`, seluruh rantai mengembalikan `null` tanpa exception.
2. **Elvis operator (`?:`)**: Memberi nilai cadangan (fallback) ketika ekspresi sebelah kiri bernilai `null`, misalnya `branchCode?.trim()?.ifEmpty { null } ?: "PUSAT-DEFAULT"`.
3. **Not-null assertion (`!!`)**: Memaksa tipe nullable menjadi non-null dan sengaja melempar `NullPointerException` jika ternyata `null`. Di sistem perbankan, pemakaian `!!` hampir selalu merupakan tanda desain yang rapuh kecuali di lokasi invariant yang benar-benar sudah terverifikasi.

Di Java 25, sistem tipe bahasa belum membedakan `String` dan `String?` secara bawaan. Namun, ada dua lapisan pertahanan yang kini semakin kuat:

- Pertama, di dalam kode bisnis Java sendiri, `Optional.ofNullable(...)` memungkinkan gaya pipeline yang secara semantik setara dengan rantai `?.` diikuti `?:`. Perhatikan contoh dari `KotlinInteropBridgeService.java` yang tidak sekadar memeriksa `null`, tetapi juga membersihkan spasi (`trim`) lalu menolak string kosong (`isEmpty`) sebelum jatuh ke fallback `"PUSAT-DEFAULT"`. Mengapa langkah `trim` dan `filter` ini penting? Karena input query string HTTP seperti `?branchCode=%20%20` lolos dari pemeriksaan `null` biasa, namun secara bisnis tetap berarti kode cabang tidak diisi.

```java
// File: kode/bank-kotlin/src/main/java/com/example/belajar/KotlinInteropBridgeService.java
    public String elvisDisplayBranch(String nullableBranchCode) {
        return Optional.ofNullable(nullableBranchCode)
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .orElse("PUSAT-DEFAULT");
    }
```

- Kedua, di batas modul Java–Kotlin pada **Spring Boot 4 (Spring Framework 7)**, ekosistem Spring telah mengadopsi anotasi **JSpecify** (`org.jspecify.annotations.Nullable`, `NullMarked`) secara menyeluruh di API framework-nya. Mulai Kotlin 2.1 ke atas, compiler Kotlin secara native membaca anotasi JSpecify tersebut dan menerjemahkannya langsung ke tipe non-null atau nullable di Kotlin, alih-alih membiarkannya sebagai platform type (`T!`) yang ambigu.

Sebagai perbandingan referensi, beginilah wujud fungsi serupa bila ditulis langsung dalam Kotlin:

```kotlin
// Contoh Kotlin ilustratif (padanan referensi; tidak ikut dikompilasi di kode/bank-kotlin)
fun elvisDisplayBranch(nullableBranchCode: String?): String =
    nullableBranchCode
        ?.trim()
        ?.takeIf { it.isNotEmpty() }
        ?: "PUSAT-DEFAULT"
```

Perhatikan bagaimana Kotlin memakai `takeIf { it.isNotEmpty() }` yang setara langsung dengan `.filter(s -> !s.isEmpty())` pada `Optional` Java. Di keduanya, **satu hal yang harus diwaspadai adalah semantik eager vs lazy pada fallback**. Di Kotlin, operator `?:` bersifat *lazy* (ekspresi di kanan hanya dievaluasi jika sisi kiri `null`). Di Java, `Optional.orElse(defaultValue)` bersifat **eager** (argumen selalu dievaluasi meskipun `Optional` berisi nilai); bila nilai cadangan memerlukan query database, kalkulasi mahal, atau logging efek samping, gunakan `orElseGet(() -> ...)` agar tidak dieksekusi percuma.

### `data class`, `sealed class`, dan padanannya di Java 25

Di backend perbankan, sangat banyak tipe data berperan sebagai pembawa nilai [immutable](../../../05-lampiran/glosarium.md#immutability) atau representasi hasil proses bisnis yang memiliki himpunan kemungkinan terbatas. Dalam desain tradisional Java lama, membuat satu [DTO](../../../05-lampiran/glosarium.md#dto) membutuhkan puluhan baris boilerplate getter, `equals`, `hashCode`, dan `toString`. Kotlin mempopulerkan `data class` untuk memangkas boilerplate tersebut, dan `sealed class` (serta `sealed interface`) untuk membentuk *algebraic data type* (sum type) yang diperiksa kelengkapannya oleh compiler.

Kelebihan `data class` Kotlin yang masih belum sepenuhnya disamai oleh `record` Java 25 adalah:

1. **Named argument dan default value**: Saat sebuah DTO memiliki 6 field opsional, pemanggilan `CustomerDto(name = "Budi", kycStatus = "VERIFIED")` jauh lebih terbaca dan aman terhadap bug salah urutan parameter dibandingkan constructor posisional panjang.
2. **Method `copy(...)` bawaan**: Mengubah satu field dari object immutable menjadi `tx.copy(status = "POSTED")` tanpa harus menulis builder class tambahan.

Sebaliknya, pada sisi pemodelan hasil bisnis yang terbatas, **Java 25 kini sudah setara secara ekspresif** dengan Kotlin melalui kombinasi `sealed interface`, [record](../../../05-lampiran/glosarium.md#record), dan exhaustive `switch` expression ([pattern matching](../../../05-lampiran/glosarium.md#pattern-matching)). Dengan [sealed](../../../05-lampiran/glosarium.md#sealed) type, kita memaksa pemanggil menangani *seluruh* skenario kegagalan bisnis—misalnya saldo tidak cukup—secara eksplisit di compile time, alih-alih mengandalkan kode status string mentah atau melempar runtime exception tak terduga.

Lihat implementasi nyata pada `KotlinInteropBridgeService.java`:

```java
// File: kode/bank-kotlin/src/main/java/com/example/belajar/KotlinInteropBridgeService.java
    public sealed interface TransferOutcome permits TransferSuccess, TransferInsufficientFunds {}

    public record TransferSuccess(String ref, long amountIdr) implements TransferOutcome {}

    public record TransferInsufficientFunds(long balanceIdr, long requestedIdr) implements TransferOutcome {}

    public String describeOutcome(TransferOutcome outcome) {
        return switch (outcome) {
            case TransferSuccess s -> "SUCCESS:" + s.ref() + ":" + s.amountIdr();
            case TransferInsufficientFunds f -> "INSUFFICIENT:" + f.balanceIdr() + "<" + f.requestedIdr();
        };
    }
```

Jika kelak tim **Bank Kenari** menambahkan cabang ketiga—misalnya `TransferAccountBlocked`—pada daftar `permits`, setiap ekspresi `switch` atas `TransferOutcome` di seluruh basis kode akan langsung gagal compile sampai kasus tersebut ditangani. Tidak perlu menambahkan cabang `default:` yang justru menyembunyikan kasus baru yang terlewat!

Sebagai padanan referensi, inilah cara penulisan yang sama dalam Kotlin:

```kotlin
// Contoh Kotlin ilustratif (padanan referensi; tidak ikut dikompilasi di kode/bank-kotlin)
sealed interface TransferOutcome {
    data class TransferSuccess(val ref: String, val amountIdr: Long) : TransferOutcome
    data class TransferInsufficientFunds(val balanceIdr: Long, val requestedIdr: Long) : TransferOutcome
}

fun describeOutcome(outcome: TransferOutcome): String = when (outcome) {
    is TransferOutcome.TransferSuccess -> "SUCCESS:${outcome.ref}:${outcome.amountIdr}"
    is TransferOutcome.TransferInsufficientFunds -> "INSUFFICIENT:${outcome.balanceIdr}<${outcome.requestedIdr}"
}
```

Satu catatan domain keuangan yang krusial: pada contoh edukasi ringkas `bank-kotlin` ini, nominal rupiah disimpan sebagai `long amountIdr` (satuan rupiah penuh tanpa pecahan sen). Pada layanan ledger dan akrual bunga inti Bank Kenari (`BR-01` dan `BR-02`), nominal uang **wajib** memakai [`BigDecimal`](../../../05-lampiran/glosarium.md#bigdecimal) dengan scale eksplisit (`NUMERIC(19,2)` untuk posting dan `NUMERIC(19,6)` untuk akrual subledger) serta `RoundingMode` eksplisit—bukan `double`, `float`, maupun `long` bila ada kemungkinan pecahan desimal.

### Pengantar coroutines (`suspend`, `Flow`) vs Virtual Threads Java 25

Pertanyaan paling tajam di diskusi arsitektur Spring Boot modern adalah: *"Apakah kita masih butuh Kotlin coroutines bila Java 25 sudah punya [virtual threads](../../../05-lampiran/glosarium.md#virtual-threads)?"* Jawaban jujurnya bergantung pada jenis aplikasi, ekosistem library yang sudah dipakai, dan cara tim melakukan debugging.

**Kotlin coroutines** adalah mekanisme konkurensi kooperatif berbasis compiler transform (*continuation-passing style* / CPS). Setiap function bertanda `suspend` dapat menjeda eksekusinya saat menunggu I/O non-blocking dan melepaskan thread underlying tanpa memblokir OS thread, lalu melanjutkan eksekusi saat hasil tersedia. Untuk aliran data asinkron berturut-turut (backpressure-aware stream), ekosistem `kotlinx.coroutines` menyediakan `Flow<T>`. Keunggulan utamanya adalah **pembatalan terstruktur** (*structured concurrency*) yang sudah matang bertahun-tahun dan *function coloring* yang jelas: pembaca kode langsung tahu dari keyword `suspend` bahwa sebuah fungsi bisa menunggu I/O.

Kelemahan coroutines adalah **efek menular (*colored functions*)**: fungsi `suspend` hanya dapat dipanggil dari fungsi `suspend` lain atau dari coroutine builder. Library JDBC tradisional yang blocking juga tetap memblokir thread bila tidak dipindahkan ke dispatcher khusus (`Dispatchers.IO`).

Sebaliknya, **Java 25 [virtual threads](../../../05-lampiran/glosarium.md#virtual-threads)** (final sejak Java 21 melalui `JEP 444`, serta perbaikan pinning `synchronized` pada Java 24 melalui `JEP 491`) bekerja langsung di runtime JVM. Anda menulis kode blocking imperatif biasa—misalnya memanggil `JdbcTemplate`, `RestClient`, atau repository JPA—tanpa mengubah signature method. Ketika virtual thread menyentuh operasi I/O blocking yang didukung JDK, JVM otomatis melepasnya (*unmount*) dari carrier platform thread sehingga satu pool kecil OS thread sanggup melayani ratusan ribu request konkuren. Untuk eksekusi paralel beberapa sub-tugas dalam satu batas siklus hidup, Java 25 juga menyediakan API preview **[structured concurrency](../../../05-lampiran/glosarium.md#structured-concurrency)** (`JEP 505`, Fifth Preview) via `StructuredTaskScope.open()` dan `Joiner` (membutuhkan flag `--enable-preview`).

```mermaid
flowchart TB
    subgraph KTL["Model Kotlin Coroutines"]
        S1["suspend fun fetchBalance()"] --> CPS["State machine CPS (compiler)"]
        CPS --> DSP["CoroutineDispatcher (Default / IO)"]
        DSP --> OS1["OS Thread Pool"]
    end
    subgraph JVM25["Model Java 25 Virtual Threads"]
        V1["Method blocking biasa"] --> VT["Virtual Thread (runtime JVM)"]
        VT -->|"Unmount saat I/O"| CAR["Carrier ForkJoinPool"]
        CAR --> OS2["OS Thread Pool"]
    end
```

Pada `KotlinInteropBridgeService.java`, pemetaan konseptual kedua model diringkas dalam satu fungsi referensi yang sering dipakai tim saat melakukan migrasi desain atau review silang antara microservice Java dan Kotlin:

```java
// File: kode/bank-kotlin/src/main/java/com/example/belajar/KotlinInteropBridgeService.java
    public String mapConcurrencyConcept(String kotlinConcept) {
        return switch (kotlinConcept) {
            case "suspend-function" -> "Java 25 Virtual Thread blocking-style method";
            case "kotlin-flow" -> "Reactor Flux / Java Stream";
            default -> "StructuredTaskScope";
        };
    }
```

Perlu dicatat sebuah nuansa penting pada pemetaan `kotlin-flow` di atas: secara sifat aliran data, `Flow` lebih tepat dipadankan dengan **Reactor `Flux`** ketika berbicara tentang stream asinkron non-blocking dengan backpressure (misalnya pada WebFlux atau R2DBC), sedangkan `java.util.stream.Stream` bersifat *pull-based* dan sinkron (lebih dekat dengan `Sequence` Kotlin untuk koleksi lokal). Dalam konteks Spring MVC + Virtual Threads di Bank Kenari, mayoritas endpoint REST cukup memakai panggilan sinkron per request di atas virtual thread tanpa perlu menarik stack reaktif penuh, sedangkan `Flow` tetap sangat relevan bila Anda membangun layanan berbasis WebFlux atau R2DBC dalam Kotlin.

### Spring Boot 4 dengan Kotlin: proxy `final`, `kotlin-spring`, dan Jackson 3

Ketika Anda menulis aplikasi Spring Boot sungguhan dalam Kotlin, ada empat aspek framework yang wajib Anda konfigurasi dengan sadar agar perilaku runtime tidak mengejutkan di production.

**1. Constructor injection yang ringkas tanpa field ganda.** Di Java, [dependency injection](../../../05-lampiran/glosarium.md#dependency-injection) lewat constructor memerlukan deklarasi field `private final`, parameter constructor, dan assignment manual (kecuali memakai record untuk komponen tertentu). Di Kotlin, deklarasi primary constructor sekaligus membuat field `private final`:

```kotlin
// Contoh Kotlin ilustratif (padanan referensi; tidak ikut dikompilasi di kode/bank-kotlin)
@Service
class AccountSummaryService(
    private val repository: AccountRepository,
    private val clock: Clock,
)
```

Karena class ini hanya memiliki satu constructor, Spring Boot otomatis melakukan injection tanpa perlu menulis `@Autowired`.

**2. Jebakan `final` default dan plugin `kotlin-spring` (`all-open`).** Di Kotlin, setiap class dan public method bersifat `final` jika tidak ditandai `open`. Di sisi lain, Spring menerapkan fitur [AOP](../../../05-lampiran/glosarium.md#aop)—seperti `@Transactional`, `@Cacheable`, `@Async`, dan caching `@Bean` pada `@Configuration`—dengan membuat subclass dinamis via [CGLIB](../../../05-lampiran/glosarium.md#cglib). Subclass tidak dapat meng-override method `final` dan bahkan tidak dapat mewarisi class `final`.

Untuk mencegah developer menulis kata kunci `open` secara manual di ratusan file service, Kotlin menyediakan compiler plugin **`kotlin-spring`** (pembungkus plugin `all-open` yang sudah diprekonfigurasi). Plugin ini otomatis menghapus modifier `final` di bytecode untuk class dan member yang diberi anotasi `@Component`, `@Async`, `@Transactional`, `@Cacheable`, `@SpringBootTest`, serta seluruh stereotype meta-anotasi `@Component` (`@Service`, `@Repository`, `@Controller`, `@RestController`, `@Configuration`).

Pada `KotlinInteropBridgeService.java`, logika pemeriksaan kesiapan proxy ini dimodelkan secara eksplisit dalam method `validateAllOpenProxy`:

```java
// File: kode/bank-kotlin/src/main/java/com/example/belajar/KotlinInteropBridgeService.java
    public Map<String, Object> validateAllOpenProxy(boolean isSpringBean, boolean isFinalClass, boolean hasAllOpenPlugin) {
        boolean cglibProxyReady = !isSpringBean || !isFinalClass || hasAllOpenPlugin;
        return Map.of(
                "cglibProxyReady", cglibProxyReady,
                "recommendation", cglibProxyReady ? "OK" : "Aktifkan plugin kotlin-spring (all-open)");
    }
```

Ekspresi boolean `!isSpringBean || !isFinalClass || hasAllOpenPlugin` menunjukkan satu-satunya kombinasi berbahaya: sebuah bean Spring (`isSpringBean == true`) berbentuk class `final` (`isFinalClass == true`) **tanpa** plugin `all-open` (`hasAllOpenPlugin == false`). Dalam kondisi itu, startup aplikasi mungkin tetap berjalan atau melempar error tergantung jenis anotasi—dan pada kasus `@Transactional` di method `final`, proxy gagal membungkus method sehingga rollback database diam-diam tidak terjadi!

**3. `jackson-module-kotlin` pada Jackson 3 (Spring Boot 4).** Perubahan besar pada Spring Boot 4 adalah migrasi default [serialization](../../../05-lampiran/glosarium.md#serialization) JSON dari Jackson 2 (`com.fasterxml.jackson`) ke **Jackson 3** (`tools.jackson`). Untuk mendeserialisasi `data class` Kotlin yang tidak memiliki default constructor kosong (dan menghormati default value parameter Kotlin saat field JSON tidak dikirim), dependency yang dibutuhkan pada Spring Boot 4 adalah `tools.jackson.module:jackson-module-kotlin` (bukan lagi groupId `com.fasterxml.jackson.module`). Spring Boot 4 juga mendukung `kotlinx.serialization` secara berdampingan bila Anda secara sadar memilih serializer compile-time.

**4. Plugin `kotlin-jpa` (`no-arg`) untuk entity Hibernate.** Jika layanan Kotlin memakai Spring Data JPA, Hibernate tetap membutuhkan no-arg constructor sintetis untuk merekonstruksi entity dari baris database. Selain itu, plugin `kotlin-spring` **tidak** membuka class `@Entity`—aktifkan plugin `kotlin-jpa` dan pertimbangkan konfigurasi `allOpen` tambahan untuk `@Entity`, `@MappedSuperclass`, dan `@Embeddable` bila memakai lazy proxy JPA.

## Praktik

Project contoh di [`kode/bank-kotlin`](kode/bank-kotlin/pom.xml) sengaja dibangun memakai **Java 25 + Spring Boot 4.2.0** agar langsung bisa dijalankan dan diuji lewat Maven Wrapper yang tersedia di seluruh track ini tanpa memasang compiler Kotlin atau menyalakan Docker service eksternal. Proyek ini menguji empat pola jembatan utama secara offline: Elvis null-safety fallback, `sealed interface` + `record`, validator kesiapan `all-open` proxy, dan pemetaan konsep konkurensi.

### Langkah 1 · Memeriksa struktur folder dan `pom.xml`

Di dalam folder `02-spring-boot/bagian-7-topik-khusus/53-kotlin-untuk-developer-spring/`, pastikan struktur file contoh dan solusi sesuai:

```text
53-kotlin-untuk-developer-spring/
├── README.md
├── kode/
│   ├── uji.ps1
│   └── bank-kotlin/
│       ├── mvnw, mvnw.cmd, pom.xml
│       └── src/
│           ├── main/java/com/example/belajar/
│           │   ├── BankKotlinApplication.java
│           │   ├── KotlinInteropBridgeService.java
│           │   └── KotlinInteropController.java
│           └── test/java/com/example/belajar/
│               └── BankKotlinApplicationTests.java
└── solusi/
    ├── latihan-1/ElvisNullSafetyBridge.java
    ├── latihan-2/SealedTransferOutcome.java
    ├── latihan-3/AllOpenProxyValidator.java
    └── latihan-4/CoroutineVsVirtualThreadMap.java
```

Buka [`kode/bank-kotlin/pom.xml`](kode/bank-kotlin/pom.xml) dan perhatikan dependency minimalis Spring Boot `4.2.0` untuk Java `25`:

```xml
<!-- File: kode/bank-kotlin/pom.xml -->
    <parent>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-starter-parent</artifactId>
        <version>4.2.0</version>
        <relativePath/>
    </parent>

    <groupId>com.example.belajar</groupId>
    <artifactId>bank-kotlin</artifactId>
    <version>0.1.0-SNAPSHOT</version>
    <name>bank-kotlin</name>
    <description>Interoperabilitas Kotlin &amp; Java 25 Spring Boot Bank Kenari</description>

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

Perhatikan bahwa di Spring Boot 4, starter Web MVC bernama `spring-boot-starter-webmvc` dan starter pengujian web slice/MockMvc bernama `spring-boot-starter-webmvc-test` (modularisasi starter baru dibanding Spring Boot 3). Tidak ada dependency `kotlin-stdlib`, database, atau Kafka di project demo offline ini.

### Langkah 2 · Meninjau entrypoint `BankKotlinApplication` dan `KotlinInteropBridgeService`

Entrypoint aplikasi berada di [`BankKotlinApplication.java`](kode/bank-kotlin/src/main/java/com/example/belajar/BankKotlinApplication.java):

```java
// File: kode/bank-kotlin/src/main/java/com/example/belajar/BankKotlinApplication.java
package com.example.belajar;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class BankKotlinApplication {
    public static void main(String[] args) {
        SpringApplication.run(BankKotlinApplication.class, args);
    }
}
```

Seluruh logika inti modul dipusatkan di [`KotlinInteropBridgeService.java`](kode/bank-kotlin/src/main/java/com/example/belajar/KotlinInteropBridgeService.java). Perhatikan bagaimana satu class `@Service` ini menggabungkan empat konsep sekaligus tanpa state bersama (thread-safe dan mudah diuji dengan [unit test](../../../05-lampiran/glosarium.md#unit-test)):

```java
// File: kode/bank-kotlin/src/main/java/com/example/belajar/KotlinInteropBridgeService.java
package com.example.belajar;

import java.util.Map;
import java.util.Optional;
import org.springframework.stereotype.Service;

@Service
public class KotlinInteropBridgeService {

    public sealed interface TransferOutcome permits TransferSuccess, TransferInsufficientFunds {}

    public record TransferSuccess(String ref, long amountIdr) implements TransferOutcome {}

    public record TransferInsufficientFunds(long balanceIdr, long requestedIdr) implements TransferOutcome {}

    public String elvisDisplayBranch(String nullableBranchCode) {
        return Optional.ofNullable(nullableBranchCode)
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .orElse("PUSAT-DEFAULT");
    }

    public Map<String, Object> validateAllOpenProxy(boolean isSpringBean, boolean isFinalClass, boolean hasAllOpenPlugin) {
        boolean cglibProxyReady = !isSpringBean || !isFinalClass || hasAllOpenPlugin;
        return Map.of(
                "cglibProxyReady", cglibProxyReady,
                "recommendation", cglibProxyReady ? "OK" : "Aktifkan plugin kotlin-spring (all-open)");
    }

    public String describeOutcome(TransferOutcome outcome) {
        return switch (outcome) {
            case TransferSuccess s -> "SUCCESS:" + s.ref() + ":" + s.amountIdr();
            case TransferInsufficientFunds f -> "INSUFFICIENT:" + f.balanceIdr() + "<" + f.requestedIdr();
        };
    }

    public String mapConcurrencyConcept(String kotlinConcept) {
        return switch (kotlinConcept) {
            case "suspend-function" -> "Java 25 Virtual Thread blocking-style method";
            case "kotlin-flow" -> "Reactor Flux / Java Stream";
            default -> "StructuredTaskScope";
        };
    }
}
```

### Langkah 3 · Membuka endpoint HTTP pada `KotlinInteropController`

[`KotlinInteropController.java`](kode/bank-kotlin/src/main/java/com/example/belajar/KotlinInteropController.java) memakai [constructor injection](../../../05-lampiran/glosarium.md#constructor-injection) dengan field `private final` untuk memaparkan dua endpoint diagnostik di bawah `/api/kotlin-bridge`:

```java
// File: kode/bank-kotlin/src/main/java/com/example/belajar/KotlinInteropController.java
package com.example.belajar;

import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/kotlin-bridge")
public class KotlinInteropController {

    private final KotlinInteropBridgeService service;

    public KotlinInteropController(KotlinInteropBridgeService service) {
        this.service = service;
    }

    @GetMapping("/null-safe")
    public Map<String, String> nullSafe(@RequestParam(required = false) String branchCode) {
        return Map.of("resolvedBranch", service.elvisDisplayBranch(branchCode));
    }

    @GetMapping("/proxy-check")
    public Map<String, Object> proxyCheck(
            @RequestParam(defaultValue = "true") boolean isSpringBean,
            @RequestParam(defaultValue = "true") boolean isFinalClass,
            @RequestParam(defaultValue = "true") boolean hasAllOpenPlugin) {
        return service.validateAllOpenProxy(isSpringBean, isFinalClass, hasAllOpenPlugin);
    }
}
```

Kedua endpoint sengaja memakai `Map` sederhana sebagai response JSON agar fokus tetap pada mekanisme null-safety dan validasi proxy. Pada endpoint bisnis production Bank Kenari, selalu kembalikan `record` DTO bertipe eksplisit agar kontrak OpenAPI terdokumentasi akurat dan field tidak berubah secara tidak sengaja akibat salah ketik string key.

### Langkah 4 · Menulis [integration test](../../../05-lampiran/glosarium.md#integration-test) `MockMvc`

[`BankKotlinApplicationTests.java`](kode/bank-kotlin/src/test/java/com/example/belajar/BankKotlinApplicationTests.java) menguji dua endpoint HTTP lewat `MockMvc` sekaligus memverifikasi `describeOutcome` secara langsung. Perhatikan perubahan paket auto-configure pada Spring Boot 4: `@AutoConfigureMockMvc` kini diimpor dari `org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc`.

```java
// File: kode/bank-kotlin/src/test/java/com/example/belajar/BankKotlinApplicationTests.java
package com.example.belajar;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class BankKotlinApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private KotlinInteropBridgeService service;

    @Test
    void elvisNullSafetyAllOpenProxyDanSealedOutcomeBerfungsi() throws Exception {
        mockMvc.perform(get("/api/kotlin-bridge/null-safe"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.resolvedBranch").value("PUSAT-DEFAULT"));

        mockMvc.perform(get("/api/kotlin-bridge/proxy-check?hasAllOpenPlugin=false"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.cglibProxyReady").value(false));

        String s = service.describeOutcome(new KotlinInteropBridgeService.TransferSuccess("REF-1", 50_000L));
        assertEquals("SUCCESS:REF-1:50000", s);
    }
}
```

### Langkah 5 · Menyiapkan referensi proyek Kotlin sungguhan (Gradle)

Saat Anda membuat service Kotlin baru di luar proyek Java offline `kode/bank-kotlin`, aktifkan plugin `kotlin-spring`, `kotlin-reflect`, dan `tools.jackson.module:jackson-module-kotlin` (Jackson 3 di Spring Boot 4):

```kotlin
// Contoh Gradle Kotlin DSL ilustratif (referensi proyek Kotlin sungguhan; tidak ada di kode/bank-kotlin)
plugins {
    kotlin("jvm") version "2.2.20"
    kotlin("plugin.spring") version "2.2.20"
    id("org.springframework.boot") version "4.2.0"
    id("io.spring.dependency-management") version "1.1.7"
}

dependencies {
    implementation("org.springframework.boot:spring-boot-starter-webmvc")
    implementation("tools.jackson.module:jackson-module-kotlin")
    implementation("org.jetbrains.kotlin:kotlin-reflect")
}

kotlin {
    compilerOptions {
        freeCompilerArgs.addAll("-Xjsr305=strict", "-Xannotation-default-target=param-property")
    }
}
```

Flag `-Xannotation-default-target=param-property` menjaga agar anotasi Jakarta Validation atau Jackson pada parameter primary constructor `data class` tetap konsisten antara parameter constructor dan property backing field pada Spring Boot 4 dan Kotlin 2.2+.

### Menjalankan dan menguji

Skrip [`kode/uji.ps1`](kode/uji.ps1) membungkus eksekusi Maven Wrapper dengan error handling PowerShell ketat (`$ErrorActionPreference = 'Stop'`):

```powershell
# File: kode/uji.ps1
$ErrorActionPreference = 'Stop'
Push-Location (Join-Path $PSScriptRoot 'bank-kotlin')
try {
    & .\mvnw.cmd -B -q test
    if ($LASTEXITCODE -ne 0) { throw "Test gagal pada bank-kotlin" }
    Write-Host "LULUS bank-kotlin"
} finally {
    Pop-Location
}
```

Jalankan pengujian dari folder modul, lalu coba endpoint secara interaktif bila diperlukan:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1

# Menjalankan aplikasi lokal
Set-Location .\kode\bank-kotlin
.\mvnw.cmd spring-boot:run
```

Di terminal PowerShell lain:

```powershell
Invoke-RestMethod "http://localhost:8080/api/kotlin-bridge/null-safe?branchCode=%20902%20"
Invoke-RestMethod "http://localhost:8080/api/kotlin-bridge/proxy-check?isSpringBean=true&isFinalClass=true&hasAllOpenPlugin=false"
```

Hasil yang diharapkan dari `.\kode\uji.ps1`:

```text
 :: Spring Boot ::                (v4.2.0)

... Starting BankKotlinApplicationTests using Java 25.0.4.1 ...
... Started BankKotlinApplicationTests in 2.404 seconds ...
LULUS bank-kotlin
```

Peringatan `sun.misc.Unsafe` dari Guava internal Maven Wrapper dan dynamic agent Mockito pada JDK 25 bersifat informasional; pastikan baris akhir mencetak `LULUS bank-kotlin` dengan exit code `0`.

## Konvensi & best practice production

> [!IMPORTANT]
> **Di production:** Aktifkan plugin `kotlin-spring` (`all-open`), `kotlin-reflect`, dan `tools.jackson.module:jackson-module-kotlin` pada setiap service Spring Boot 4 berbasis Kotlin, dan tambahkan test integrasi yang benar-benar memicu rollback `@Transactional` (bukan sekadar memeriksa startup context). Jangan pernah men-deploy layanan Kotlin yang mencampur anotasi `@Transactional` atau `@Cacheable` tanpa membuktikan lewat integration test bahwa proxy benar-benar membungkus method tersebut.

Untuk tim yang mempertimbangkan penggunaan Kotlin berdampingan dengan Java 25, beberapa konvensi berikut membantu menjaga biaya perawatan tetap terkendali:

- **Tentukan kriteria adopsi berbasis ADR.** Dokumentasikan alasan terukur: keahlian tim, dampak waktu build CI/CD, dukungan linter (`ktlint`/`detekt`), serta kepemilikan kode jangka panjang.
- **Beri batas tegas per modul atau service.** Hindari mencampur file Kotlin dan Java secara acak dalam satu package domain; batasi di modul Spring Modulith atau microservice terpisah agar konteks review PR tetap jelas.
- **Manfaatkan JSpecify pada library Java bersama.** Beri anotasi `@NullMarked` di `package-info.java` dan `@Nullable` secara eksplisit pada parameter/return value yang memang boleh `null` agar compiler Kotlin menghilangkan platform type di batas modul.
- **Hindari `!!` di kode production.** Ganti dengan `requireNotNull(x) { "pesan domain jelas" }` atau hasil `sealed` / `ProblemDetail` (`400`/`422`) agar kegagalan validasi mudah didiagnosis tim on-call.
- **Gunakan `BigDecimal.compareTo` untuk uang.** Operator `==` Kotlin dikompilasi ke `.equals(...)` yang sensitif terhadap scale (`1.0` != `1.00`), sehingga perbandingan nominal wajib memakai `compareTo(...) == 0` (selaras dengan `BR-01` Bank Kenari).
- **Tambahkan `kotlin-jpa` (`no-arg`) untuk Hibernate.** Plugin ini menghasilkan default constructor sintetis yang dibutuhkan JPA untuk merekonstruksi entity dari database.

| Kriteria | Tetap Java 25 LTS | Pertimbangkan Kotlin |
|---|---|---|
| Mayoritas tim hanya berpengalaman Java | Lebih aman & cepat onboarding | Risiko fragmentasi keahlian & bus factor |
| Layanan inti ledger, batch EOD, JPA berat | Ekosistem & toolchain paling lurus | Perlu disiplin plugin `all-open` + `no-arg` + aturan `equals`/`hashCode` |
| API edge baru / tim sudah mahir Kotlin | Tetap sangat layak | Ergonomi tinggi (null safety, default arg, DSL) |
| Beban kerja I/O tinggi berbasis MVC + JDBC | Virtual threads tanpa ubah signature | Bisa memakai virtual threads juga, atau coroutine + R2DBC bila full non-blocking |

## Kesalahan umum (anti-pattern)

### 1. Menulis `@Transactional` di Kotlin tanpa plugin `kotlin-spring`

```kotlin
// Contoh Kotlin ilustratif (salah — tanpa plugin kotlin-spring / all-open)
@Service
class TransferPostingService(private val repo: LedgerRepository) {
    @Transactional
    fun postJournal(entry: JournalEntry) {
        repo.saveDebit(entry)
        repo.saveCredit(entry) // bila melempar RuntimeException, debit TIDAK rollback!
    }
}
```

Akibatnya: Karena class dan method di Kotlin bersifat `final` secara default, [CGLIB](../../../05-lampiran/glosarium.md#cglib) tidak dapat membuat subclass yang meng-override `postJournal`. Akibatnya interceptor transaksi Spring gagal membungkus eksekusi method (bahkan pada beberapa konfigurasi menyebabkan startup failure, dan pada kasus parsial membuat rollback diam-diam tidak bekerja sehingga jurnal debit-kredit menjadi tidak seimbang).

```kotlin
// Contoh Kotlin ilustratif (benar — aktifkan plugin kotlin-spring di build,
// atau tandai open secara eksplisit hanya bila terpaksa tanpa plugin)
@Service
class TransferPostingService(private val repo: LedgerRepository) {
    @Transactional
    fun postJournal(entry: JournalEntry) {
        repo.saveDebit(entry)
        repo.saveCredit(entry)
    }
}
```

Di Java, class dan method tidak `final` secara default, tetapi prinsip verifikasinya sama—seperti dibuktikan oleh `validateAllOpenProxy(true, true, false)` di `kode/bank-kotlin` yang mengembalikan `cglibProxyReady: false`.

### 2. Menggunakan `orElse(...)` eager untuk fallback mahal atau lupa membersihkan spasi

```java
// Contoh ilustratif (salah)
String branch = Optional.ofNullable(rawBranchCode)
        .orElse(loadDefaultBranchFromDatabase());
```

Akibatnya: Ada dua bug sekaligus. Pertama, `loadDefaultBranchFromDatabase()` **selalu dieksekusi** bahkan ketika `rawBranchCode` bernilai `"901"`, karena argumen Java dievaluasi sebelum method `orElse` dipanggil. Kedua, input whitespace seperti `"   "` dianggap nilai valid sehingga menghasilkan kode cabang rusak.

```java
// Contoh ilustratif (benar — selaras dengan pola trim + filter di KotlinInteropBridgeService)
String branch = Optional.ofNullable(rawBranchCode)
        .map(String::trim)
        .filter(s -> !s.isEmpty())
        .orElseGet(this::loadDefaultBranchFromDatabase);
```

### 3. Memakai operator `==` pada `BigDecimal` di Kotlin

```kotlin
// Contoh Kotlin ilustratif (salah)
val balance = BigDecimal("100000.00")
val requested = BigDecimal("100000.0")
if (balance == requested) { // FALSE! Kotlin '==' memanggil BigDecimal.equals()
    approve()
}
```

Akibatnya: Perbandingan mengembalikan `false` karena scale `2` berbeda dari scale `1`, sehingga transaksi dengan saldo pas atau rekonsiliasi jurnal `BR-04` ditolak secara misterius.

```kotlin
// Contoh Kotlin ilustratif (benar)
val balance = BigDecimal("100000.00")
val requested = BigDecimal("100000.0")
if (balance.compareTo(requested) == 0) {
    approve()
}
```

### 4. Memakai `data class` sebagai `@Entity` JPA

```kotlin
// Contoh Kotlin ilustratif (salah)
@Entity
data class AccountEntity(
    @Id var id: UUID? = null,
    var ledgerBalance: BigDecimal,
)
```

Akibatnya: Method `equals()` dan `hashCode()` yang dihasilkan `data class` menyertakan seluruh field primary constructor (termasuk `id` yang berubah saat persist dan `ledgerBalance` yang mutable), sehingga merusak kontrak `Set`/`Map` di Hibernate persistence context. Selain itu, `data class` tidak boleh `open` dan tanpa plugin `kotlin-jpa` tidak punya no-arg constructor.

```kotlin
// Contoh Kotlin ilustratif (benar — class biasa dengan plugin kotlin-jpa & kesetaraan berbasis ID)
@Entity
class AccountEntity(
    @Id var id: UUID? = null,
    var ledgerBalance: BigDecimal,
) {
    override fun equals(other: Any?): Boolean =
        this === other || (other is AccountEntity && id != null && id == other.id)

    override fun hashCode(): Int = javaClass.hashCode()
}
```

### 5. Menjalankan query JDBC blocking langsung di `Dispatchers.Default`

```kotlin
// Contoh Kotlin ilustratif (salah)
suspend fun fetchAccount(accountNo: String): Account =
    withContext(Dispatchers.Default) {
        jdbcTemplate.queryForObject("SELECT * FROM account WHERE account_number = ?", ...)
    }
```

Akibatnya: `Dispatchers.Default` hanya berisi thread sebesar jumlah core CPU untuk komputasi murni. Menjalankan I/O blocking JDBC di dispatcher tersebut dengan cepat membuat seluruh thread sibuk menunggu socket database, sehingga seluruh request komputasi lain di aplikasi mengalami starvation dan lonjakan latensi p99.

```kotlin
// Contoh Kotlin ilustratif (benar — pindahkan blocking I/O ke Dispatchers.IO,
// atau jalankan stack Spring MVC langsung di atas Java 25 virtual threads)
suspend fun fetchAccount(accountNo: String): Account =
    withContext(Dispatchers.IO) {
        jdbcTemplate.queryForObject("SELECT * FROM account WHERE account_number = ?", ...)
    }
```

> [!WARNING]
> **Jebakan:** Menulis class `@Transactional` di Kotlin tanpa plugin `all-open` (`kotlin-spring`) atau memanggil `==` pada `BigDecimal` adalah dua kesalahan yang sama-sama lolos kompilasi tanpa peringatan mencolok namun langsung merusak integritas finansial di runtime—yang pertama menghancurkan jaminan atomisitas database, yang kedua membuat saldo tepat gagal lolos pencocokan.

## Di dunia nyata

Di lingkungan perbankan seperti **Bank Kenari (PT Bank Kenari Nusantara)**, adopsi Kotlin jarang dilakukan dengan menulis ulang inti ledger `corebanking-app` yang sudah stabil di Java 25, Spring Boot 4, Spring Batch, dan Spring Modulith. Risiko terbesar bukan jumlah baris kode, melainkan **cognitive load** saat insiden tengah malam: engineer on-call dari tim transaksi harus cepat membaca alur `@Transactional`, boundary proxy, dan stack trace tanpa terhambat idiom bahasa yang jarang mereka sentuh.

Pola yang lebih sehat adalah **eksperimen terkendali pada satu layanan tepi**—sejalan dengan sifat opsional milestone M5. Misalnya, tim yang sudah mahir Kotlin membangun satu adapter notifikasi atau API pembacaan katalog produk ringan yang hanya mengonsumsi kontrak REST/OpenAPI atau event Kafka. Dari sana, organisasi mengukur secara objektif kecepatan pengembangan, tingkat defect, waktu build CI, startup time (target ≤ 15 detik), serta kesiapan observability OpenTelemetry dan JFR.

Jika hasilnya positif dan tim siap berinvestasi pelatihan silang, standar ganda (Java 25 untuk inti, Kotlin opsional untuk layanan baru tertentu) dituangkan ke dalam Architecture Decision Record (ADR). Jika tidak, bertahan di **Java 25 LTS** dengan `record`, `sealed interface`, JSpecify, dan [virtual threads](../../../05-lampiran/glosarium.md#virtual-threads) adalah keputusan engineering yang sama solid dan jauh lebih hemat biaya perawatan.

## Latihan

Kerjakan empat latihan berjenjang berikut tanpa melihat folder `solusi/`. Setiap file solusi berdiri sendiri dan dapat dijalankan dengan perintah `java -ea <NamaFile>.java` di Java 25:

1. **[Dasar] Elvis Null-Safety Bridge** — Implementasikan method `resolveBranch(String input)` yang meniru operator `?.` dan `?:` pada DTO cabang nasabah: mengembalikan `"PUSAT"` bila input `null`, kosong, atau hanya berisi spasi, dan mengembalikan nilai yang sudah di-`trim()` bila valid. Uji dengan ketiga kasus tersebut memakai `assert`. Bandingkan dengan [`solusi/latihan-1`](solusi/latihan-1/README.md).
   - *Kriteria selesai:* `& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea ElvisNullSafetyBridge.java` di folder `solusi/latihan-1` mencetak `LULUS ElvisNullSafetyBridge` tanpa `AssertionError`.
2. **[Dasar] Sealed Transfer Outcome** — Modelkan hasil transfer dengan `sealed interface Outcome permits Ok, Insufficient` beserta dua `record` (`Ok(String ref)` dan `Insufficient(long shortage)`), lalu tulis method `format(Outcome o)` memakai `switch` exhaustive yang menghasilkan `"OK:<ref>"` atau `"SHORT:<shortage>"`. Bandingkan dengan [`solusi/latihan-2`](solusi/latihan-2/README.md).
   - *Kriteria selesai:* Eksekusi `SealedTransferOutcome.java` dengan flag `-ea` mencetak `LULUS SealedTransferOutcome`, dan compiler menolak penambahan subclass baru yang belum ditangani di `switch`.
3. **[Menengah] All-Open Proxy Validator** — Tulis fungsi `isProxySafe(boolean hasTransactional, boolean isFinal, boolean hasAllOpenPlugin)` yang mengembalikan `false` tepat ketika sebuah bean beranotasi `@Transactional` bersifat `final` tanpa plugin `all-open`, dan `true` untuk kombinasi lain. Perluas di versi pribadi Anda agar juga mengeluarkan pesan rekomendasi remediation yang spesifik. Bandingkan dengan [`solusi/latihan-3`](solusi/latihan-3/README.md).
   - *Kriteria selesai:* Eksekusi `AllOpenProxyValidator.java` dengan flag `-ea` mencetak `LULUS AllOpenProxyValidator`, termasuk verifikasi bahwa `(true, true, false)` ditolak dan `(true, true, true)` diterima.
4. **[Tantangan] Coroutine vs Virtual Thread Map** — Susun pemetaan terstruktur antara konsep Kotlin coroutines (`suspend`, `Flow`, `coroutineScope`) terhadap padanannya di ekosistem Java 25 / Spring (`VirtualThread`, `ReactorFlux`, `StructuredTaskScope`), lalu tambahkan catatan singkat di `README.md` Anda tentang kapan `Flow` lebih cocok dibandingkan `java.util.stream.Stream`. Bandingkan dengan [`solusi/latihan-4`](solusi/latihan-4/README.md).
   - *Kriteria selesai:* Eksekusi `CoroutineVsVirtualThreadMap.java` dengan flag `-ea` mencetak `LULUS CoroutineVsVirtualThreadMap`, dan Anda dapat menjelaskan perbedaan trade-off *function coloring* serta pinning `synchronized` (`JEP 491`).

## Ringkasan

- Kotlin dikompilasi ke [bytecode](../../../05-lampiran/glosarium.md#bytecode) [JVM](../../../05-lampiran/glosarium.md#jvm) yang sama dengan Java 25, sehingga satu aplikasi Spring Boot dapat berinteroperasi secara langsung tanpa lapisan RPC maupun runtime terpisah.
- Sistem [null safety](../../../05-lampiran/glosarium.md#null-safety) Kotlin (`String` vs `String?`, `?.`, `?:`) mencegah `NullPointerException` sejak compile time; pada Spring Boot 4 / Spring Framework 7, anotasi **JSpecify** menutup celah platform type di batas Java–Kotlin.
- `data class` masih unggul pada named/default argument dan `copy(...)`, tetapi kombinasi `sealed interface`, `record`, dan exhaustive `switch` di Java 25 sudah setara dengan `sealed class` Kotlin untuk pemodelan hasil bisnis.
- Pada Spring Boot 4 berbasis Kotlin, compiler plugin **`kotlin-spring` (`all-open`)** wajib aktif agar class beranotasi `@Transactional`, `@Service`, atau `@Configuration` tidak tetap `final` dan gagal dibungkus [CGLIB](../../../05-lampiran/glosarium.md#cglib) proxy; gunakan juga `kotlin-jpa` bila memakai Hibernate entity.
- Migrasi Jackson 3 di Spring Boot 4 mengubah koordinat modul Kotlin menjadi `tools.jackson.module:jackson-module-kotlin`; perhatikan pula operator `==` Kotlin pada `BigDecimal` yang tetap memanggil `equals()` (sensitif scale), sehingga perbandingan uang wajib memakai `compareTo(...) == 0`.
- Kotlin coroutines (`suspend`, `Flow`) menawarkan structured concurrency non-blocking yang matang dengan trade-off *colored functions*, sedangkan Java 25 [virtual threads](../../../05-lampiran/glosarium.md#virtual-threads) mempertahankan gaya kode blocking dengan API [structured concurrency](../../../05-lampiran/glosarium.md#structured-concurrency) (`JEP 505`, Fifth Preview).
- Proyek [`kode/bank-kotlin`](kode/bank-kotlin/pom.xml) adalah simulasi jembatan **Java 25 murni** yang lulus uji offline tanpa compiler Kotlin, database, atau broker eksternal.

## Referensi resmi

- [Spring Boot Reference — Kotlin Support](https://docs.spring.io/spring-boot/reference/features/kotlin.html)
- [Spring Framework Reference — Kotlin Support](https://docs.spring.io/spring-framework/reference/languages/kotlin.html)
- [Spring Guide — Building Web Applications with Spring Boot and Kotlin](https://spring.io/guides/tutorials/spring-boot-kotlin)
- [Kotlin Documentation — Null Safety](https://kotlinlang.org/docs/null-safety.html)
- [Kotlin Documentation — Data Classes](https://kotlinlang.org/docs/data-classes.html)
- [Kotlin Documentation — Sealed Classes and Interfaces](https://kotlinlang.org/docs/sealed-classes.html)
- [Kotlin Documentation — Coroutines Overview](https://kotlinlang.org/docs/coroutines-overview.html)
- [Kotlin Documentation — All-open Compiler Plugin](https://kotlinlang.org/docs/all-open-plugin.html)
- [Kotlin Documentation — Spring Compiler Plugin](https://kotlinlang.org/docs/spring-plugin.html)
- [OpenJDK JEP 444 — Virtual Threads](https://openjdk.org/jeps/444)
- [OpenJDK JEP 491 — Synchronize Virtual Threads without Pinning](https://openjdk.org/jeps/491)
- [OpenJDK JEP 505 — Structured Concurrency (Fifth Preview, Java 25)](https://openjdk.org/jeps/505)

## Checkpoint capstone

Pada bagian opsional **M5** di [Capstone Mini Core Banking](../../capstone-core-banking/README.md), gunakan checklist berikut jika Anda memilih mengeksplorasi interoperabilitas Kotlin bersama Bank Kenari:

- [ ] Pola null-safety bridge bergaya `?.` / `?:` (termasuk pembersihan whitespace) dan pemodelan `TransferOutcome` berbasis `sealed interface` + `record` terverifikasi oleh unit test.
- [ ] Jika menulis ulang satu modul pendukung opsional M5 dalam Kotlin (Spring Boot 4), plugin `kotlin-spring` (`all-open`), `kotlin-reflect`, dan `tools.jackson.module:jackson-module-kotlin` aktif serta dibuktikan dengan integration test rollback `@Transactional`.
- [ ] Seluruh perbandingan nominal uang tetap memakai `compareTo(...) == 0` pada `BigDecimal` sesuai `BR-01`, dan tidak ada pemakaian `!!` tanpa validasi eksplisit.
- [ ] ADR singkat mendokumentasikan alasan tim memilih tetap di Java 25 atau mengadopsi Kotlin pada layanan tepi yang dipilih.

---

← [52 · JVM internals & troubleshooting production](../52-jvm-internals-dan-troubleshooting-production/README.md) · [Bagian VII](../README.md) · [Silabus](../../../SILABUS.md) · [Capstone Mini Core Banking](../../capstone-core-banking/README.md) →
