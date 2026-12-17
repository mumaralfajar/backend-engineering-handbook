# Modul 25 · Data access 3: transaksi, concurrency & idempotency

> **Track:** Spring Boot (Java) · **Bagian II:** Fondasi framework · **Level:** Menengah · **Estimasi:** ±6 jam
>
> **Prasyarat:** [Modul 24 · Data access 2: relasi & performa query](../24-data-access-relasi-dan-performa-query/README.md), pemahaman dasar [ACID](../../../05-lampiran/glosarium.md#acid) dan Spring Data JPA

Pada modul 23 dan 24, Anda mempelajari cara memetakan entity JPA, mengelola migrasi skema, serta menjaga performa query baca agar bebas dari N+1. Namun pada sistem transaksi keuangan seperti **Bank Kenari (PT Bank Kenari Nusantara)**, membaca data dengan cepat baru separuh pekerjaan. Begitu dua teller atau dua request API menulis ke rekening yang sama pada milidetik bersamaan, kesalahan kecil dalam manajemen [transaksi](../../../05-lampiran/glosarium.md#transaksi) dapat menyebabkan saldo terdebit tanpa pernah terkredit, mutasi hilang tertimpa (*lost update*), atau dua transaksi saling mengunci hingga database membatalkan salah satunya (*deadlock*).

Modul ini membedah cara kerja deklarasi `@Transactional` di balik layar proxy Spring AOP, memilih strategi [optimistic locking](../../../05-lampiran/glosarium.md#optimistic-locking) (`@Version`) dan [pessimistic locking](../../../05-lampiran/glosarium.md#pessimistic-locking) (`SELECT ... FOR UPDATE`), mencegah [deadlock](../../../05-lampiran/glosarium.md#deadlock) pada transfer antarrekening dengan pengurutan lock deterministik, serta menjamin [idempotency](../../../05-lampiran/glosarium.md#idempotency) pada endpoint mutasi agar pengiriman ulang request akibat timeout jaringan tidak pernah mendebit nasabah dua kali.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Mengonfigurasi `@Transactional` secara tepat—termasuk propagation (`REQUIRED` vs `REQUIRES_NEW`), [isolation level](../../../05-lampiran/glosarium.md#isolation-level), `rollbackFor`, dan `readOnly`—serta menghindari jebakan self-invocation pada proxy Spring AOP.
2. Menerapkan [optimistic locking](../../../05-lampiran/glosarium.md#optimistic-locking) menggunakan `@Version` dan [pessimistic locking](../../../05-lampiran/glosarium.md#pessimistic-locking) menggunakan `@Lock(LockModeType.PESSIMISTIC_WRITE)` sesuai tingkat kontensi data.
3. Mencegah [deadlock](../../../05-lampiran/glosarium.md#deadlock) pada transfer saldo antardua rekening melalui pengurutan lock deterministik (`minId -> maxId`) serta merancang mekanisme retry yang aman di luar batas transaksi.
4. Menjamin [idempotency](../../../05-lampiran/glosarium.md#idempotency) endpoint transfer menggunakan header `Idempotency-Key` dan hash payload SHA-256 dalam satu transaksi ACID yang sama, serta mengembalikan [Problem Details](../../../05-lampiran/glosarium.md#problem-details) (`409 Conflict`) saat payload bentrok.
5. Menguji skenario rollback atomik, replay idempotency, konflik payload, dan penolakan versi usang (`ObjectOptimisticLockingFailureException`) secara deterministik menggunakan JUnit 5 dan Spring Boot Test.

## Konsep

### Masalah yang diselesaikan

Pada backend perbankan **Bank Kenari (PT Bank Kenari Nusantara)**, endpoint `POST /api/v1/transfers` tampak sederhana jika diuji satu request per satu waktu di komputer lokal. Begitu layanan ini melayani cabang Jakarta, Makassar, dan Jayapura secara bersamaan, muncul empat kegagalan klasik yang tidak bisa diselesaikan hanya dengan validasi DTO:

1. **Kegagalan parsial (*partial failure*):** Rekening pengirim sudah berhasil didebit, tetapi saat mengkredit rekening tujuan terjadi error (misalnya koneksi putus atau saldo tidak memenuhi aturan bisnis). Tanpa batas transaksi atomik, uang nasabah menguap karena debit sudah ter-commit sementara kredit gagal.
2. **Pembaruan hilang (*[lost update](../../../05-lampiran/glosarium.md#lost-update)*):** Dua teller membaca saldo rekening `REK-01` sebesar `Rp1.000.000,00` pada waktu hampir bersamaan. Teller A menarik `Rp200.000,00` dan menulis `Rp800.000,00`; Teller B menarik `Rp300.000,00` berdasarkan bacaan awal dan menulis `Rp700.000,00`. Total penarikan `Rp500.000,00`, tetapi saldo akhir tercatat `Rp700.000,00`—bank merugi `Rp200.000,00`.
3. **Saling mengunci (*deadlock*):** Teller A mentransfer dari `REK-01` ke `REK-02` (mengunci `REK-01`, lalu meminta lock `REK-02`). Pada milidetik yang sama, Teller B mentransfer dari `REK-02` ke `REK-01` (mengunci `REK-02`, lalu meminta lock `REK-01`). Keduanya menunggu tanpa batas hingga database mendeteksi siklus dan membatalkan salah satu transaksi.
4. **Duplikasi akibat timeout jaringan:** Client mengirim request transfer, server sebenarnya sudah berhasil mem-posting transfer tersebut, tetapi respons HTTP terputus di tengah jalan karena timeout gateway. Client melakukan retry otomatis. Tanpa mekanisme `Idempotency-Key`, transfer terkirim dan tercatat dua kali.

Keempat masalah di atas diselesaikan secara berlapis: batas atomik via `@Transactional`, kontrol konkurensi via `@Version` dan `PESSIMISTIC_WRITE`, eliminasi siklus tunggu via lock ordering, dan rekaman idempotency di dalam transaksi database yang sama.

### Anatomi `@Transactional` dan proxy Spring AOP

Di Spring Boot, `@Transactional` bekerja bukan dengan memodifikasi bytecode method Anda secara langsung (kecuali Anda mengaktifkan AspectJ compile-time/load-time weaving), melainkan melalui **Spring AOP [proxy](../../../05-lampiran/glosarium.md#proxy)**. Saat Spring Container membuat bean `@Service` seperti `TransferService`, ia membungkus instance asli di dalam object proxy (secara default memakai CGLIB subclassing).

```mermaid
sequenceDiagram
    participant C as TransferController
    participant P as Spring AOP Proxy
    participant TM as TransactionManager
    participant S as TransferService Target
    participant DB as Database

    C->>P: transfer(key, req)
    P->>TM: getTransaction() / BEGIN
    TM->>DB: Acquire connection & start TX
    P->>S: transfer(key, req)
    S->>DB: SELECT ... FOR UPDATE & UPDATE
    alt Sukses tanpa exception
        P->>TM: commit()
        TM->>DB: COMMIT
    else RuntimeException / rollbackFor
        P->>TM: rollback()
        TM->>DB: ROLLBACK
    end
    P-->>C: TransferResponse / Exception
```

Karena intersep transaksi terjadi di lapisan proxy, ada empat konsekuensi arsitektural yang wajib Anda pahami sebelum menulis logika bisnis:

- **Jebakan self-invocation:** Jika method `a()` di dalam `TransferService` memanggil `this.b()` yang juga berada di `TransferService` dan diberi anotasi `@Transactional(propagation = Propagation.REQUIRES_NEW)`, panggilan `this.b()` langsung menuju instance target tanpa melewati proxy. Akibatnya, anotasi `@Transactional` pada `b()` diabaikan sepenuhnya. Solusinya adalah memindahkan `b()` ke bean service terpisah atau menyuntikkan dependency lewat constructor injection.
- **Visibilitas method:** Proxy berbasis CGLIB tidak dapat mengintersep method `private`, `final`, atau `static`. Pastikan method yang beranotasi `@Transactional` bersifat `public`.
- **Aturan [rollback](../../../05-lampiran/glosarium.md#rollback) default:** Secara bawaan, Spring hanya melakukan rollback otomatis ketika method melempar unchecked exception (`RuntimeException` dan turunannya) atau `Error`. Jika alur Anda melempar *checked exception* (misalnya `IOException` atau custom checked exception), transaksi justru akan di-**commit** kecuali Anda menambahkan `@Transactional(rollbackFor = Exception.class)` secara eksplisit.
- **Jebakan `UnexpectedRollbackException`:** Jika method luar beranotasi `@Transactional` memanggil method service lain yang beranotasi `@Transactional` (default `REQUIRED`), keduanya berbagi transaksi fisik yang sama. Bila method dalam melempar `RuntimeException`, Spring menandai transaksi tersebut sebagai `rollback-only`. Jika method luar menangkap exception itu dengan `try-catch` dan mencoba melanjutkan sampai selesai, Spring akan melempar `UnexpectedRollbackException` saat mencoba commit di akhir method luar.

Selain atribut `rollbackFor`, Spring menyediakan konfigurasi penting lain pada `@Transactional`:

| Atribut | Nilai umum / Default | Kapan dipakai dan trade-off |
|---|---|---|
| `propagation` | `REQUIRED` (default) | Bergabung ke transaksi aktif jika ada, atau membuat transaksi baru jika belum ada. Pilihan standar untuk sebagian besar operasi bisnis. |
| `propagation` | `REQUIRES_NEW` | Selalu menangguhkan transaksi aktif dan membuka transaksi fisik baru. Berguna untuk mencatat audit log kegagalan yang tetap harus tersimpan meski transaksi utama rollback. **Trade-off:** menahan **dua** koneksi HikariCP sekaligus; berisiko memicu pool starvation bila beban tinggi. |
| `propagation` | `MANDATORY` | Mewajibkan pemanggil sudah berada di dalam transaksi aktif; melempar `IllegalTransactionStateException` jika tidak. Cocok untuk helper repository/domain internal yang tidak boleh berjalan tanpa transaksi induk. |
| `readOnly` | `false` (default), set `true` untuk query baca | Memberi petunjuk ke Hibernate untuk menonaktifkan dirty checking (flush mode `MANUAL`) dan ke driver JDBC/routing read-replica agar koneksi dioptimalkan untuk baca. |
| `timeout` | `-1` (mengikuti default DB/transaction manager) | Membatasi durasi eksekusi transaksi (dalam detik) sebelum dibatalkan, mencegah satu query lambat menyandera koneksi pool. |

### Isolation level dan anomali concurrency

Ketika beberapa transaksi berjalan bersamaan, database mengatur seberapa jauh satu transaksi boleh melihat perubahan transaksi lain yang belum selesai melalui **[isolation level](../../../05-lampiran/glosarium.md#isolation-level)**. Semakin ketat tingkat isolasinya, semakin sedikit anomali yang terjadi, tetapi semakin tinggi biaya lock atau tingkat kegagalan konflik yang harus di-retry aplikasi.

Empat anomali utama yang perlu dikenali developer backend perbankan:

1. **Dirty read:** Transaksi A membaca data yang diubah Transaksi B sebelum B melakukan `COMMIT`. Jika B kemudian `ROLLBACK`, A telah memproses saldo fiktif.
2. **Non-repeatable read:** Transaksi A membaca baris `REK-01` (`saldo = 1.000.000`), lalu di tengah transaksi Transaksi B mengubah baris yang sama menjadi `800.000` dan commit. Saat A membaca ulang baris `REK-01` di transaksi yang sama, nilainya berubah.
3. **Phantom read:** Transaksi A menjalankan query `WHERE status = 'ACTIVE'` dan mendapat 10 baris. Sebelum A selesai, Transaksi B menyisipkan baris baru yang memenuhi kondisi tersebut dan commit. Query ulang di A menghasilkan 11 baris.
4. **Lost update & [write skew](../../../05-lampiran/glosarium.md#write-skew):** Pada *lost update*, dua transaksi membaca nilai yang sama lalu menimpa satu sama lain. Pada *write skew*, dua transaksi membaca baris yang saling berkaitan (misalnya dua rekening milik satu nasabah dengan syarat total saldo minimal Rp500.000,00), lalu masing-masing menguras satu rekening berbeda sehingga aturan gabungan terlanggar meskipun tidak ada baris yang sama yang ditimpa.

| Isolation level | Dirty read | Non-repeatable read | Phantom read | Catatan implementasi PostgreSQL & H2 |
|---|---|---|---|---|
| `READ_UNCOMMITTED` | Mungkin | Mungkin | Mungkin | Di PostgreSQL berperilaku identik dengan `READ_COMMITTED`. Tidak layak untuk data finansial. |
| `READ_COMMITTED` | Dicegah | Mungkin | Mungkin | **Default** di PostgreSQL dan H2 (terlihat pada log HikariCP project `kode/`). Setiap statement hanya melihat data yang sudah commit sebelum statement dimulai. |
| `REPEATABLE_READ` | Dicegah | Dicegah | Mungkin (standar SQL) / Dicegah (PostgreSQL) | Di PostgreSQL memakai *Snapshot Isolation*: transaksi melihat snapshot saat transaksi dimulai; tidak ada phantom read, tetapi *write skew* masih mungkin dan update baris yang sama memicu error serialisasi (`40001`). |
| `SERIALIZABLE` | Dicegah | Dicegah | Dicegah | Menjamin hasil ekuivalen dengan eksekusi berurutan. PostgreSQL memakai *Serializable Snapshot Isolation* (SSI) yang ringan tanpa lock global, tetapi aplikasi wajib siap melakukan retry saat `40001` terjadi. |

Pada **Bank Kenari**, menaikkan isolation level seluruh endpoint ke `SERIALIZABLE` tidak selalu menjadi pilihan pertama karena lonjakan retry pada tabel ber-kontensi tinggi (seperti akun penampung atau rekening koran populer). Sebagai gantinya, kita mempertahankan `READ_COMMITTED` sebagai default yang efisien, lalu mengendalikan persaingan baris secara eksplisit dengan **locking** yang terarah.

### Optimistic locking (`@Version`) vs Pessimistic locking (`FOR UPDATE`)

Spring Data JPA mendukung dua strategi utama untuk mencegah *lost update* pada tingkat baris:

#### 1. Optimistic locking (`@Version`)

**Optimistic locking** berasumsi konflik jarang terjadi. Saat membaca data, tidak ada row lock yang dipasang di database. Sebagai gantinya, entity memiliki field bertipe angka atau timestamp yang diberi anotasi `@Version`.

Lihat bagaimana `RekeningEntity` di project `kode/` mendefinisikan kolom `version`:

```java
// File: kode/bank-transaksi/src/main/java/com/example/belajar/transaksi/RekeningEntity.java
package com.example.belajar.transaksi;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.math.BigDecimal;

@Entity
@Table(name = "rekening")
public class RekeningEntity {
    @Id
    private String id;

    @Column(nullable = false, precision = 19, scale = 2)
    private BigDecimal saldo;

    @Version
    private Long version;

    protected RekeningEntity() {}

    public RekeningEntity(String id, BigDecimal saldo) {
        this.id = id;
        this.saldo = saldo;
    }

    public String getId() { return id; }
    public BigDecimal getSaldo() { return saldo; }
    public Long getVersion() { return version; }

    public void debit(BigDecimal amount) {
        if (saldo.compareTo(amount) < 0) {
            throw new IllegalStateException("Saldo tidak mencukupi untuk debit.");
        }
        this.saldo = this.saldo.subtract(amount);
    }

    public void credit(BigDecimal amount) {
        this.saldo = this.saldo.add(amount);
    }
}
```

Ketika Hibernate menjalankan `UPDATE` saat flush atau commit, ia menambahkan kondisi versi pada klausa `WHERE`:

```sql
UPDATE rekening
SET saldo = ?, version = ?
WHERE id = ? AND version = ?
```

Jika di antara waktu baca dan waktu tulis ada transaksi lain yang sudah meng-commit perubahan (sehingga `version` di database naik dari `0` menjadi `1`), perintah `UPDATE` di atas mengenai **0 baris**. Hibernate mendeteksi jumlah baris terdampak `0` lalu melempar `OptimisticLockException`, yang oleh Spring diterjemahkan menjadi `ObjectOptimisticLockingFailureException`.

**Kelebihan:** tidak menahan koneksi atau lock database selama pemrosesan di memori atau saat user mengisi form di UI (*think time*). **Kelemahan:** jika ratusan request mengincar satu rekening yang sama pada detik yang sama, sebagian besar request akan gagal di akhir dan harus mengulang pekerjaan dari awal (*retry storm*).

#### 2. Pessimistic locking (`SELECT ... FOR UPDATE`)

**Pessimistic locking** berasumsi konflik sering terjadi dan langsung mengunci baris sejak dibaca. Di Spring Data JPA, kita memasang `@Lock(LockModeType.PESSIMISTIC_WRITE)` pada method query repository:

```java
// File: kode/bank-transaksi/src/main/java/com/example/belajar/transaksi/RekeningRepository.java
package com.example.belajar.transaksi;

import jakarta.persistence.LockModeType;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface RekeningRepository extends JpaRepository<RekeningEntity, String> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from RekeningEntity r where r.id = :id")
    Optional<RekeningEntity> findByIdForUpdate(@Param("id") String id);
}
```

Query di atas diterjemahkan oleh Hibernate menjadi `SELECT ... FROM rekening WHERE id = ? FOR UPDATE` (pada PostgreSQL dan H2). Transaksi lain yang mencoba membaca baris yang sama dengan `FOR UPDATE` akan **menunggu** (antre secara teratur) sampai transaksi pemegang lock melakukan `COMMIT` atau `ROLLBACK`.

**Kelebihan:** meniadakan kerja sia-sia dan retry storm pada mutasi saldo ber-kontensi tinggi; saldo yang dibaca dijamin paling mutakhir hingga transaksi selesai. **Kelemahan:** menurunkan konkurensi paralel untuk baris yang sama, menahan koneksi pool lebih lama, dan berisiko memicu **deadlock** bila dua transaksi mengunci lebih dari satu baris dengan urutan berbeda.

> [!NOTE]
> Dalam arsitektur core banking, menggabungkan `PESSIMISTIC_WRITE` pada jalur transfer utama dan `@Version` pada entity bukanlah redundansi yang sia-sia. `@Version` tetap menjadi pengaman lapis kedua bila ada jalur kode lain (misalnya job administrasi atau batch penyesuaian) yang memanggil `findById` standar tanpa `FOR UPDATE`.

### Mencegah deadlock dengan pengurutan lock dan retry

Ketika sebuah transfer melibatkan dua baris (`fromId` dan `toId`), pessimistic locking membawa risiko baru: **deadlock**. Kondisi ini terjadi saat empat syarat terpenuhi, salah satunya adalah *circular wait* (siklus tunggu):

- Transaksi 1 (transfer `REK-01` -> `REK-02`) berhasil mengunci `REK-01`, lalu mencoba mengunci `REK-02`.
- Pada milidetik yang sama, Transaksi 2 (transfer `REK-02` -> `REK-01`) berhasil mengunci `REK-02`, lalu mencoba mengunci `REK-01`.

Keduanya tidak dapat melanjutkan eksekusi. Database akan mendeteksi siklus pada wait-graph dan mematikan salah satu transaksi (di PostgreSQL memunculkan `SQLSTATE 40P01: deadlock detected`).

Cara paling sederhana, murah, dan deterministik untuk memutus siklus tunggu adalah **pengurutan lock (*lock ordering*)**. Semua transaksi wajib mengunci rekening berdasarkan urutan leksikografis ID (`minId` lebih dulu, baru `maxId`), terlepas dari mana rekening pengirim dan mana rekening penerima:

```java
// Cuplikan dari TransferService.java
String firstId = req.fromId().compareTo(req.toId()) <= 0 ? req.fromId() : req.toId();
String secondId = req.fromId().compareTo(req.toId()) <= 0 ? req.toId() : req.fromId();

RekeningEntity first = rekeningRepo.findByIdForUpdate(firstId)
    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Rekening tidak ditemukan: " + firstId));
RekeningEntity second = rekeningRepo.findByIdForUpdate(secondId)
    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Rekening tidak ditemukan: " + secondId));
```

Dengan aturan ini, baik transfer `REK-01 -> REK-02` maupun `REK-02 -> REK-01` sama-sama meminta lock `REK-01` terlebih dahulu. Transaksi yang kalah cepat langsung antre di pintu `REK-01` sebelum sempat memegang `REK-02`, sehingga siklus tunggu mustahil terbentuk untuk operasi dua rekening.

Perhatikan pula dua detail penting:

1. **Validasi self-transfer:** Jika `fromId` sama dengan `toId`, validasi harus menolak request sebelum tahap locking agar kita tidak mengunci baris yang sama dua kali dalam satu aliran.
2. **Batas retry yang benar:** Jika Anda tetap perlu melakukan retry (misalnya saat menangani `ObjectOptimisticLockingFailureException` atau kegagalan serialisasi `40001`), loop retry **harus berada di luar** method `@Transactional`. Mengulang operasi di dalam method `@Transactional` yang sudah terkena error Hibernate akan gagal karena session/EntityManager dan transaksi tersebut sudah kotor (*marked for rollback*).

### Idempotency di API mutasi keuangan

Dalam protokol HTTP, `GET`, `PUT`, dan `DELETE` secara teori bersifat idempotent, sedangkan `POST` (membuat mutasi atau transfer baru) tidak. Di jaringan dunia nyata—terutama koneksi seluler atau antarlayanan cabang—client tidak selalu tahu apakah request yang mengalami timeout gagal sebelum menyentuh server atau sebenarnya sudah di-commit tetapi responsnya hilang di perjalanan.

Solusinya adalah mewajibkan header **`Idempotency-Key`** (umumnya berupa UUID v4 yang dibuat oleh client sebelum mengirim request pertama) dan menyimpannya ke tabel `idempotency_records`:

```mermaid
flowchart LR
    A["POST /api/v1/transfers"] --> B{"Cek Idempotency-Key"}
    B -->|"Replay + Hash Sama"| C["Kembalikan Hasil Tersimpan"]
    B -->|"Key Sama + Hash Beda"| D["409 Conflict (ProblemDetail)"]
    B -->|"Baru"| E["Kunci Rekening Berurutan (minId -> maxId)"]
    E --> F{"Saldo Cukup?"}
    F -->|"Ya"| G["Debit + Kredit + Simpan IdempotencyRecord -> Commit"]
    F -->|"Tidak"| H["Throw 422 -> Rollback Atomik"]
```

Mengapa kita juga menyimpan **`requestHash`** (SHA-256 dari payload kanonik)? Karena client bisa saja tidak sengaja (atau karena bug) memakai ulang `Idempotency-Key` yang sama untuk nominal atau rekening tujuan yang berbeda. Jika kita hanya mengecek keberadaan kunci tanpa memverifikasi hash payload, transfer kedua dengan nominal berbeda akan diam-diam mengembalikan respons sukses dari transfer pertama! Dengan membandingkan hash:

- **Kunci belum ada:** Jalankan debit, kredit, dan simpan `IdempotencyRecordEntity` **di dalam satu transaksi `@Transactional` yang sama**. Jika transfer gagal (misalnya saldo kurang), record idempotency ikut di-rollback sehingga client dapat memperbaiki saldo atau membatalkan tanpa meninggalkan kunci "hantu".
- **Kunci sudah ada & hash cocok:** Ini adalah retry yang sah. Kembalikan respons tersimpan (`REPLAYED`) tanpa menyentuh saldo lagi.
- **Kunci sudah ada & hash berbeda:** Tolak dengan status `409 Conflict` berformat [Problem Details](../../../05-lampiran/glosarium.md#problem-details) (`RFC 9457`), menandakan penyalahgunaan `Idempotency-Key`.

Bagaimana jika dua request identik dengan `Idempotency-Key` baru datang pada **mikrodetik yang sama** sebelum request pertama sempat melakukan `COMMIT`? Di bawah `READ_COMMITTED`, keduanya sama-sama melihat `findById(key)` kosong. Pengaman akhirnya adalah **Primary Key / Unique Constraint** pada kolom `idempotency_key` di database: request kedua akan gagal saat `INSERT` dengan `DataIntegrityViolationException` (unique constraint violation), lalu melakukan rollback sehingga tidak pernah terjadi posting ganda.

## Praktik

Project contoh modul ini berada di `kode/bank-transaksi/` menggunakan **Spring Boot 4.2.0**, **Java 25**, **Spring Data JPA**, dan **H2 in-memory** agar dapat dijalankan serta diuji secara deterministik di lokal maupun CI tanpa bergantung pada container eksternal.

### Langkah 1 · Memeriksa konfigurasi project dan Problem Details

Buka `kode/bank-transaksi/pom.xml` untuk melihat dependency inti yang digunakan: `spring-boot-starter-webmvc`, `spring-boot-starter-data-jpa`, `spring-boot-starter-validation`, `h2` (scope runtime), serta `spring-boot-starter-webmvc-test` untuk pengujian.

```xml
<!-- File: kode/bank-transaksi/pom.xml -->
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
            <artifactId>spring-boot-starter-data-jpa</artifactId>
        </dependency>
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-validation</artifactId>
        </dependency>
        <!-- ... -->
    </dependencies>
```

Selanjutnya, periksa `application.properties` yang mengaktifkan format error standar RFC 9457 (`spring.mvc.problemdetails.enabled=true`) dan koneksi H2 in-memory:

```properties
# File: kode/bank-transaksi/src/main/resources/application.properties
spring.datasource.url=jdbc:h2:mem:banktransaksi;DB_CLOSE_DELAY=-1
spring.datasource.driver-class-name=org.h2.Driver
spring.jpa.hibernate.ddl-auto=create-drop
spring.mvc.problemdetails.enabled=true
```

Ketika `ResponseStatusException` (seperti `400 Bad Request`, `409 Conflict`, atau `422 Unprocessable Entity`) dilempar dari `TransferService`, Spring MVC otomatis merendernya menjadi JSON `ProblemDetail` standar.

### Langkah 2 · Memodelkan entity rekening dan repository lock

`RekeningEntity.java` memodelkan saldo dengan `BigDecimal` (`precision = 19, scale = 2`—tidak pernah `double`/`float`) dan field `@Version` bertipe `Long`. Method domain `debit` dan `credit` menjaga invariant saldo agar tidak pernah negatif langsung di dalam entity.

`RekeningRepository.java` menambahkan query `findByIdForUpdate` dengan `@Lock(LockModeType.PESSIMISTIC_WRITE)` sehingga panggilan tersebut mengirim `SELECT ... FOR UPDATE` ke database.

### Langkah 3 · Merancang penyimpanan `IdempotencyRecordEntity`

Buat entity dan repository untuk mencatat kunci idempotency beserta hash payload-nya:

```java
// File: kode/bank-transaksi/src/main/java/com/example/belajar/transaksi/IdempotencyRecordEntity.java
package com.example.belajar.transaksi;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "idempotency_records")
public class IdempotencyRecordEntity {
    @Id
    private String idempotencyKey;

    @Column(nullable = false)
    private String requestHash;

    @Column(nullable = false, length = 1000)
    private String responseBody;

    protected IdempotencyRecordEntity() {}

    public IdempotencyRecordEntity(String idempotencyKey, String requestHash, String responseBody) {
        this.idempotencyKey = idempotencyKey;
        this.requestHash = requestHash;
        this.responseBody = responseBody;
    }

    public String getIdempotencyKey() { return idempotencyKey; }
    public String getRequestHash() { return requestHash; }
    public String getResponseBody() { return responseBody; }
}
```

Repository-nya cukup mewarisi `JpaRepository<IdempotencyRecordEntity, String>` pada `IdempotencyRepository.java` karena pencarian kunci langsung menggunakan primary key `idempotencyKey`.

### Langkah 4 · Mengimplementasikan `TransferService` dan `TransferController`

`TransferService` menyatukan seluruh alur: validasi input, pengecekan `Idempotency-Key` dengan SHA-256, pengurutan lock (`firstId <= secondId`), pemanggilan `findByIdForUpdate`, validasi saldo, mutasi debit/kredit, serta penyimpanan `IdempotencyRecordEntity` di dalam satu `@Transactional(rollbackFor = Exception.class)`:

```java
// File: kode/bank-transaksi/src/main/java/com/example/belajar/transaksi/TransferService.java
package com.example.belajar.transaksi;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class TransferService {
    private final RekeningRepository rekeningRepo;
    private final IdempotencyRepository idempotencyRepo;

    public TransferService(RekeningRepository rekeningRepo, IdempotencyRepository idempotencyRepo) {
        this.rekeningRepo = rekeningRepo;
        this.idempotencyRepo = idempotencyRepo;
    }

    public record TransferRequest(String fromId, String toId, BigDecimal amount) {}
    public record TransferResponse(String status, String fromId, String toId, BigDecimal amount) {}

    @Transactional(rollbackFor = Exception.class)
    public TransferResponse transfer(String idempotencyKey, TransferRequest req) {
        if (idempotencyKey == null || idempotencyKey.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Header Idempotency-Key wajib diisi.");
        }
        if (req.amount() == null || req.amount().compareTo(BigDecimal.ZERO) <= 0 || req.fromId().equals(req.toId())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Parameter transfer tidak valid.");
        }

        String hash = sha256(req.fromId() + ":" + req.toId() + ":" + req.amount().toPlainString());
        var existing = idempotencyRepo.findById(idempotencyKey);
        if (existing.isPresent()) {
            if (!existing.get().getRequestHash().equals(hash)) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Idempotency-Key sudah dipakai untuk payload berbeda.");
            }
            return new TransferResponse("REPLAYED", req.fromId(), req.toId(), req.amount());
        }

        String firstId = req.fromId().compareTo(req.toId()) <= 0 ? req.fromId() : req.toId();
        String secondId = req.fromId().compareTo(req.toId()) <= 0 ? req.toId() : req.fromId();

        RekeningEntity first = rekeningRepo.findByIdForUpdate(firstId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Rekening tidak ditemukan: " + firstId));
        RekeningEntity second = rekeningRepo.findByIdForUpdate(secondId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Rekening tidak ditemukan: " + secondId));

        RekeningEntity source = req.fromId().equals(firstId) ? first : second;
        RekeningEntity target = req.toId().equals(firstId) ? first : second;

        if (source.getSaldo().compareTo(req.amount()) < 0) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "Saldo rekening pengirim tidak mencukupi.");
        }

        source.debit(req.amount());
        target.credit(req.amount());
        rekeningRepo.save(source);
        rekeningRepo.save(target);

        idempotencyRepo.save(new IdempotencyRecordEntity(idempotencyKey, hash, "POSTED"));
        return new TransferResponse("POSTED", req.fromId(), req.toId(), req.amount());
    }

    private static String sha256(String input) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(input.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
```

Controller `TransferController.java` bertugas tipis sebagai adaptor HTTP: mengekstrak header `Idempotency-Key` dan body JSON `TransferRequest`, lalu meneruskannya ke `TransferService`.

```java
// File: kode/bank-transaksi/src/main/java/com/example/belajar/transaksi/TransferController.java
package com.example.belajar.transaksi;

import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/transfers")
public class TransferController {
    private final TransferService transferService;

    public TransferController(TransferService transferService) {
        this.transferService = transferService;
    }

    @PostMapping
    public TransferService.TransferResponse createTransfer(
        @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
        @RequestBody TransferService.TransferRequest request
    ) {
        return transferService.transfer(idempotencyKey, request);
    }
}
```

### Langkah 5 · Memverifikasi atomicity, idempotency, dan optimistic locking lewat test

`TransferTransaksiTest.java` membuktikan tiga skenario inti secara otomatis:

1. `transferAtomikDanIdempotencyReplayBerhasil`: memverifikasi status `POSTED` pada eksekusi pertama, status `REPLAYED` pada eksekusi ulang dengan kunci dan payload sama (saldo tidak terpotong dua kali), serta `ResponseStatusException` (`409 Conflict`) ketika kunci sama dipakai untuk nominal berbeda (`999.00`).
2. `transferSaldoKurangMelakukanRollback`: memverifikasi transfer yang melebihi saldo gagal dengan `ResponseStatusException` (`422`) dan saldo awal `250000.00` tetap utuh.
3. `optimisticLockingMenolakUpdateVersiUsang`: memuat dua salinan `RekeningEntity` (`r1` dan `r2`) untuk `REK-01`, melakukan `saveAndFlush(r1)`, lalu membuktikan `saveAndFlush(r2)` ditolak dengan `ObjectOptimisticLockingFailureException`.

### Menjalankan dan menguji

Jalankan suite pengujian dari folder modul menggunakan PowerShell:

```powershell
cd kode\bank-transaksi
.\mvnw.cmd -B test
```

Atau jalankan script verifikasi modul:

```powershell
pwsh -NoProfile -File kode\uji.ps1
```

Hasil yang diharapkan:

```text
[INFO] Tests run: 3, Failures: 0, Errors: 0, Skipped: 0, Time elapsed: 14.19 s -- in com.example.belajar.transaksi.TransferTransaksiTest
[INFO]
[INFO] Results:
[INFO]
[INFO] Tests run: 3, Failures: 0, Errors: 0, Skipped: 0
[INFO]
[INFO] ------------------------------------------------------------------------
[INFO] BUILD SUCCESS
[INFO] ------------------------------------------------------------------------
```

## Konvensi & best practice production

1. **Jaga durasi transaksi tetap singkat:** Jangan pernah melakukan panggilan HTTP ke gateway eksternal (misalnya BI-FAST atau SMS/email provider), membaca file besar, atau menunggu antrean di dalam method `@Transactional`. Koneksi database dari pool HikariCP ditahan selama transaksi berlangsung; satu panggilan API eksternal yang lambat 5 detik bisa menghabiskan seluruh pool dan melumpuhkan aplikasi.
2. **Matikan Open Session in View (`spring.jpa.open-in-view=false`):** Secara default Spring Boot mengaktifkan `open-in-view=true` (terlihat dari pesan `WARN` saat test berjalan). Di production, aktifkan `spring.jpa.open-in-view=false` di `application.properties` agar koneksi database dilepas segera setelah method `@Transactional` di service selesai, bukan ditahan hingga serialisasi JSON di controller selesai.
3. **Komparasi `BigDecimal` memakai `compareTo`, bukan `equals`:** Di Java, `new BigDecimal("100.00").equals(new BigDecimal("100.0"))` mengembalikan `false` karena skala desimal berbeda. Selalu gunakan `compareTo(...) == 0` atau `< 0` seperti pada `RekeningEntity.debit` dan `TransferService`.
4. **Kanonisasi payload sebelum hashing `Idempotency-Key`:** Pada `TransferService`, kita memakai `req.amount().toPlainString()` (atau format kanonik terurut). Hindari meng-hash byte JSON mentah dari HTTP body karena perbedaan spasi, urutan field JSON, atau `150000` vs `150000.00` akan menghasilkan hash yang berbeda meskipun maknanya identik.
5. **Simpan respons lengkap dan tentukan TTL `idempotency_records`:** Pada aplikasi skala penuh (seperti di capstone), simpan pula `responseStatus`, JSON `responseBody` lengkap, `scope` (kombinasi endpoint + user/mitra agar tidak bentrok antar-endpoint), serta `expires_at` agar tabel `idempotency_records` dapat dibersihkan secara berkala tanpa tumbuh tanpa batas.

> [!IMPORTANT]
> **Di production:** Untuk mutasi saldo perbankan dengan kontensi tinggi, gabungkan lock ordering (`minId -> maxId`), `@Version` sebagai pengaman lapis kedua, serta tabel `idempotency_records` dengan unique constraint pada `(scope, idempotency_key)` dalam satu transaksi [ACID](../../../05-lampiran/glosarium.md#acid) yang sama. Gunakan Flyway untuk migrasi skema (bukan `ddl-auto=create-drop`), atur `lock_timeout` di PostgreSQL agar thread tidak menggantung tanpa batas, dan siapkan mekanisme pemetaan `DataIntegrityViolationException` saat dua request duplikat tiba pada milidetik yang sama.

## Kesalahan umum (anti-pattern)

### 1. Memanggil method `@Transactional` lewat `this` (self-invocation)

```java
// File: ContohAntiPattern.java (salah — jangan ditiru)
@Service
public class TransferBatchService {
    public void prosesSemua(List<TransferRequest> daftar) {
        for (TransferRequest req : daftar) {
            // Memanggil this.prosesSatu() melewati Spring AOP proxy!
            this.prosesSatu(req);
        }
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void prosesSatu(TransferRequest req) {
        // Anotasi @Transactional di sini TIDAK aktif
    }
}
```

Akibatnya: panggilan `this.prosesSatu(req)` tidak melewati CGLIB proxy Spring, sehingga `REQUIRES_NEW` tidak pernah membuat transaksi baru. Jika satu item gagal di tengah jalan atau berjalan tanpa transaksi, tidak ada batas rollback per item seperti yang diharapkan.

```java
// File: ContohPerbaikan.java (benar)
@Service
public class TransferBatchService {
    private final SingleTransferProcessor processor;

    public TransferBatchService(SingleTransferProcessor processor) {
        this.processor = processor;
    }

    public void prosesSemua(List<TransferRequest> daftar) {
        for (TransferRequest req : daftar) {
            // Dipanggil lewat bean proxy terpisah
            processor.prosesSatu(req);
        }
    }
}
```

### 2. Mengandalkan default `@Transactional` untuk checked exception

```java
// File: ContohAntiPattern.java (salah — jangan ditiru)
@Transactional
public void eksekusiDenganValidasiDokumen(String id) throws DokumenTidakValidException {
    rekeningRepo.save(rekeningBaru);
    // Checked exception: transaksi TIDAK otomatis di-rollback!
    validasiDokumen(id);
}
```

Akibatnya: saat `DokumenTidakValidException` (turunan `Exception`, bukan `RuntimeException`) dilempar, Spring menganggap transaksi boleh dilanjutkan dan melakukan **COMMIT** untuk `rekeningBaru`, meninggalkan data setengah jadi di database.

```java
// File: ContohPerbaikan.java (benar)
@Transactional(rollbackFor = Exception.class)
public void eksekusiDenganValidasiDokumen(String id) throws DokumenTidakValidException {
    rekeningRepo.save(rekeningBaru);
    validasiDokumen(id);
}
```

> [!WARNING]
> **Jebakan:** Secara default, `@Transactional` hanya melakukan rollback untuk `RuntimeException` dan `Error`, bukan checked exception. Selain menambahkan `rollbackFor = Exception.class`, jangan pernah menelan `RuntimeException` di dalam blok `try-catch` lalu mengembalikan nilai normal di method `@Transactional`, karena transaksi sudah ditandai `rollback-only` dan akan memicu `UnexpectedRollbackException` atau inkonsistensi state.

### 3. Read-modify-write tanpa lock atau mengunci tanpa urutan tetap

```java
// File: ContohAntiPattern.java (salah — jangan ditiru)
@Transactional
public void transferTanpaLock(String fromId, String toId, BigDecimal amount) {
    RekeningEntity source = rekeningRepo.findById(fromId).orElseThrow();
    RekeningEntity target = rekeningRepo.findById(toId).orElseThrow();
    source.debit(amount);
    target.credit(amount);
}
```

Akibatnya: jika entitas tidak memiliki `@Version`, dua thread paralel sama-sama membaca saldo lama lalu menimpa satu sama lain (*lost update*). Jika memakai `findByIdForUpdate(fromId)` lalu `findByIdForUpdate(toId)` tanpa mengurutkan `fromId` dan `toId`, transfer dua arah (`A -> B` dan `B -> A`) pada saat bersamaan akan memicu deadlock di database.

```java
// File: kode/bank-transaksi/src/main/java/com/example/belajar/transaksi/TransferService.java (benar)
String firstId = req.fromId().compareTo(req.toId()) <= 0 ? req.fromId() : req.toId();
String secondId = req.fromId().compareTo(req.toId()) <= 0 ? req.toId() : req.fromId();

RekeningEntity first = rekeningRepo.findByIdForUpdate(firstId)
    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Rekening tidak ditemukan: " + firstId));
RekeningEntity second = rekeningRepo.findByIdForUpdate(secondId)
    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Rekening tidak ditemukan: " + secondId));
```

### 4. Menyimpan `IdempotencyRecord` di luar transaksi atau memakai key tanpa hash

```java
// File: ContohAntiPattern.java (salah — jangan ditiru)
public TransferResponse transfer(String key, TransferRequest req) {
    if (idempotencyRepo.existsById(key)) {
        return new TransferResponse("REPLAYED", req.fromId(), req.toId(), req.amount());
    }
    TransferResponse res = eksekusiTransfer(req); // @Transactional terpisah
    // Jika proses crash di baris ini, mutasi sudah commit tapi key belum tersimpan!
    idempotencyRepo.save(new IdempotencyRecordEntity(key, "UNUSED", "POSTED"));
    return res;
}
```

Akibatnya: ada dua celah fatal sekaligus. Pertama, jika aplikasi crash atau timeout tepat setelah `eksekusiTransfer(req)` commit namun sebelum `idempotencyRepo.save(...)`, retry berikutnya akan memotong saldo nasabah untuk kedua kalinya. Kedua, karena hash payload tidak diperiksa, mengirim `Idempotency-Key` yang sama dengan nominal berbeda akan mengembalikan `"REPLAYED"` palsu alih-alih `409 Conflict`.

```java
// File: kode/bank-transaksi/src/main/java/com/example/belajar/transaksi/TransferService.java (benar)
// Seluruh pengecekan hash, debit, kredit, dan penyimpanan IdempotencyRecordEntity
// berada di dalam satu @Transactional(rollbackFor = Exception.class) yang sama.
String hash = sha256(req.fromId() + ":" + req.toId() + ":" + req.amount().toPlainString());
var existing = idempotencyRepo.findById(idempotencyKey);
if (existing.isPresent()) {
    if (!existing.get().getRequestHash().equals(hash)) {
        throw new ResponseStatusException(HttpStatus.CONFLICT, "Idempotency-Key sudah dipakai untuk payload berbeda.");
    }
    return new TransferResponse("REPLAYED", req.fromId(), req.toId(), req.amount());
}
// ... debit, credit, lalu simpan idempotencyRepo.save(...) sebelum commit
```

## Di dunia nyata

Pada sistem core banking **Bank Kenari (PT Bank Kenari Nusantara)**, transaksi datang dari banyak pintu secara paralel: teller di cabang Jakarta, Makassar, dan Jayapura, mesin ATM, serta kanal mobile atau mitra Open API. Tidak jarang dua teller berbeda memproses setor atau transfer yang menyentuh satu rekening kas/settlement yang sama pada milidetik bersamaan, atau dua nasabah saling mentransfer satu sama lain tepat pada detik pergantian shift.

Dengan mengunci rekening secara berurutan (`minId -> maxId`), antrean transaksi pada pasangan rekening yang sama tetap rapi tanpa risiko siklus tunggu deadlock. Ditambah `@Version` sebagai pengaman lapis kedua, tidak ada pembaruan dari modul lain yang bisa menimpa saldo secara diam-diam.

Di sisi jaringan, cabang di wilayah dengan koneksi tidak stabil atau aplikasi mobile di dalam lift sering mengalami timeout tepat saat respons `200 OK` sedang dikirim balik dari server Bank Kenari. Berkat `Idempotency-Key` yang disimpan bersama mutasi saldo dalam satu transaksi ACID, aplikasi client dapat melakukan retry otomatis dengan aman: nasabah hanya terdebit satu kali, jurnal subledger dan General Ledger tetap seimbang, dan percobaan pengiriman ulang dengan nominal berbeda langsung tertolak dengan status `409 Conflict`.

## Latihan

Seluruh latihan berikut dilengkapi solusi referensi di folder `solusi/`. Kerjakan secara mandiri terlebih dahulu sebelum membandingkannya dengan solusi.

1. **[Dasar]** Implementasikan validator versi optimistic di `solusi/latihan-1/` (`OptimisticVersionGuard.java`) yang membandingkan `currentVersion` dan `expectedVersion`, lalu mengembalikan versi baru (`currentVersion + 1`) jika cocok atau melempar `IllegalStateException` jika usang.
   - *Kriteria selesai:* Method `assertAndIncrement` menolak versi yang tidak sama dengan exception yang jelas, mengembalikan `currentVersion + 1` saat cocok, dan selaras dengan penjelasan di `solusi/latihan-1/README.md`.
2. **[Menengah]** Bangun pengecek `Idempotency-Key` berbasis hash payload di `solusi/latihan-2/` (`IdempotencyChecker.java`) yang mengevaluasi apakah kunci berstatus `"NEW"`, `"REPLAY"`, atau `"CONFLICT"`.
   - *Kriteria selesai:* Mengembalikan `"NEW"` dan menyimpan hash saat kunci belum ada, mengembalikan `"REPLAY"` saat kunci dan hash cocok, serta mengembalikan `"CONFLICT"` saat kunci sama tetapi hash berbeda.
3. **[Menengah]** Rancang fungsi pengurutan ID rekening pengirim dan penerima agar bebas deadlock di `solusi/latihan-3/` (`AccountLockOrder.java`).
   - *Kriteria selesai:* Untuk pasangan `(a, b)` maupun `(b, a)`, fungsi `order` selalu mengembalikan array dua elemen dengan urutan leksikografis yang identik (`minId` di indeks `0`, `maxId` di indeks `1`).
4. **[Tantangan]** Implementasikan validator saldo atomik di `solusi/latihan-4/` (`AtomicBalanceCheck.java`) yang memastikan `balance` cukup untuk `debitAmount` dan melempar `IllegalStateException` (`RuntimeException`) agar transaksi `@Transactional` melakukan rollback penuh saat saldo kurang.
   - *Kriteria selesai:* Debit diizinkan saat `balance >= debitAmount` (menggunakan `BigDecimal.compareTo`), dan melempar `IllegalStateException` saat `balance < debitAmount` tanpa mengubah saldo.

## Ringkasan

- `@Transactional` bekerja melalui proxy Spring AOP: panggilan internal `this.method()` melewati proxy sehingga propagasi atau batas transaksi baru tidak aktif, dan secara default hanya `RuntimeException` serta `Error` yang memicu rollback.
- **Optimistic locking** (`@Version`) cocok untuk kontensi rendah tanpa menahan lock database, sedangkan **pessimistic locking** (`@Lock(LockModeType.PESSIMISTIC_WRITE)` / `SELECT ... FOR UPDATE`) mencegah *retry storm* pada mutasi saldo ber-kontensi tinggi.
- Pengurutan lock deterministik (`minId -> maxId`) memutus syarat *circular wait* sehingga transfer dua arah (`A -> B` dan `B -> A`) secara bersamaan bebas dari deadlock.
- `Idempotency-Key` yang disertai hash payload SHA-256 dan disimpan di dalam transaksi ACID yang sama dengan mutasi saldo mencegah transfer ganda saat retry sekaligus mendeteksi penyalahgunaan kunci (`409 Conflict`).
- Selalu gunakan `BigDecimal` dengan skala tetap untuk nominal uang, matikan `spring.jpa.open-in-view` di production, dan jangan menaruh panggilan jaringan eksternal di dalam transaksi database.

## Referensi resmi

- [Spring Framework Reference: Transaction Management](https://docs.spring.io/spring-framework/reference/data-access/transaction.html)
- [Spring Data JPA Reference: Locking](https://docs.spring.io/spring-data/jpa/reference/jpa/locking.html)
- [Jakarta Persistence Specification: Optimistic and Pessimistic Locking](https://jakarta.ee/specifications/persistence/)
- [PostgreSQL Documentation: Transaction Isolation](https://www.postgresql.org/docs/current/transaction-iso.html)
- [PostgreSQL Documentation: Explicit Locking (`FOR UPDATE`)](https://www.postgresql.org/docs/current/explicit-locking.html)
- [RFC 9457: Problem Details for HTTP APIs](https://www.rfc-editor.org/rfc/rfc9457.html)

## Checkpoint capstone

Terapkan konsep modul ini ke [Capstone Mini Core Banking Milestone M1](../../capstone-core-banking/README.md):

- [ ] Seluruh operasi setor, tarik, dan transfer intrabank di M1 dibungkus `@Transactional(rollbackFor = Exception.class)` sehingga saldo rekening dan jurnal double-entry selalu atomik (`BR-04`, `BR-08`).
- [ ] Mutasi saldo menggunakan `BigDecimal` dengan skala 2 (`BR-01`) serta kombinasi pessimistic locking terurut (`minId -> maxId`) dan `@Version` (`BR-11`), lulus uji 200 request paralel dan uji deadlock transfer dua arah (`A -> B` dan `B -> A`).
- [ ] Endpoint mutasi mewajibkan `Idempotency-Key` dengan verifikasi hash payload di transaksi yang sama (`BR-12`), mengembalikan respons identik saat replay dan status error RFC 9457 (`ProblemDetail`) saat payload bentrok.

---

**Navigasi:** [← 24 · Data access 2: relasi & performa query](../24-data-access-relasi-dan-performa-query/README.md) · [Bagian II](../README.md) · [Silabus](../../../SILABUS.md) · [26 · Authentication →](../../bagian-3-production-ready/26-authentication/README.md)
