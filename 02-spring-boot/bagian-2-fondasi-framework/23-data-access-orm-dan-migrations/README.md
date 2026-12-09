<!-- status:draft -->
# Modul 23 · Data access 1: ORM & migrations

> **Track:** Spring Boot (Java) · **Bagian II:** Fondasi framework · **Level:** Menengah · **Estimasi:** ±6 jam
>
> **Prasyarat:** [Modul 22 · Request pipeline & cross-cutting concerns](../22-request-pipeline-dan-cross-cutting-concerns/README.md), JDK 25, container PostgreSQL di [`infra/`](../../../infra/README.md)

Tim core banking PT Bank Kenari Contoh (Bank Kenari) perlu menyimpan data cabang, nasabah, dan rekening tabungan dengan saldo presisi rupiah ke PostgreSQL tanpa kehilangan ketertiban [migration](../../../05-lampiran/glosarium.md#migration) schema antar-environment. Modul ini membedah fondasi akses data di Spring Boot 4.2.0: hubungan antara JPA, Hibernate 7, Spring Data JPA, dan HikariCP; pemetaan `@Entity` serta strategi pembuatan [primary key](../../../05-lampiran/glosarium.md#primary-key); penggunaan `JpaRepository`, derived query, [JPQL](../../../05-lampiran/glosarium.md#jpql) [projection](../../../05-lampiran/glosarium.md#projection), dan `@Modifying`; siklus hidup entity di persistence context; migration terversi dan repeatable [seed](../../../05-lampiran/glosarium.md#seeding) dengan Flyway; serta koneksi aman ke PostgreSQL 19 di container.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Menjelaskan peran terpisah antara JDBC, [HikariCP](../../../05-lampiran/glosarium.md#hikaricp), [JPA](../../../05-lampiran/glosarium.md#jpa), [Hibernate](../../../05-lampiran/glosarium.md#hibernate), dan [Spring Data JPA](../../../05-lampiran/glosarium.md#spring-data-jpa).
2. Merancang `@Entity` Java yang memetakan uang secara presisi (`BigDecimal` ke `NUMERIC(19, 2)`), waktu UTC (`Instant` ke `TIMESTAMPTZ`), dan memilih strategi `@Id` yang tepat (`SEQUENCE` vs UUID v7).
3. Menulis repository `JpaRepository` menggunakan derived query method, JPQL constructor projection, agregasi, `@Modifying(clearAutomatically = true)`, dan query SQL native seperlunya.
4. Melacak transisi state entity (`Transient`, `Managed`, `Detached`, `Removed`) di dalam [persistence context](../../../05-lampiran/glosarium.md#persistence-context) dan memanfaatkan [dirty checking](../../../05-lampiran/glosarium.md#dirty-checking) tanpa panggilan `save()` yang tidak perlu.
5. Mengelola evolusi schema dan data awal secara deterministik menggunakan [Flyway](../../../05-lampiran/glosarium.md#flyway) (`V*__*.sql` dan `R__*.sql`) bersama `spring.jpa.hibernate.ddl-auto: validate`, serta memulihkan migration yang gagal.
6. Mengonfigurasi aplikasi Spring Boot 4 dan integration test ber-schema terisolasi terhadap PostgreSQL 19 di container tanpa menyimpan kredensial di repository.
7. Menolak input yang tidak muat di kolom database sebelum menyentuhnya, dan menerjemahkan pelanggaran [constraint](../../../05-lampiran/glosarium.md#constraint) menjadi [ProblemDetail](../../../05-lampiran/glosarium.md#problem-details) tanpa membocorkan detail internal.

## Konsep

### Masalah yang diselesaikan

Aplikasi backend berbahasa Java berpikir dalam object yang punya field bertipe kuat, method perilaku, dan invariant bisnis; sebaliknya database relasional berpikir dalam tabel, baris, [foreign key](../../../05-lampiran/glosarium.md#foreign-key), dan tipe SQL. API dasar yang menghubungkan keduanya adalah JDBC (Java Database Connectivity), yaitu API standar Java untuk mengirim SQL ke database lewat driver. Menulis ribuan baris `PreparedStatement` dan `ResultSet.getString(...)` secara manual memang memberi kendali penuh atas setiap query, tetapi untuk puluhan [entity](../../../05-lampiran/glosarium.md#entity) domain yang terus berubah, tim cepat tenggelam dalam boilerplate pemetaan kolom serta rawan salah saat membaca nilai `NULL` atau tipe numerik.

[ORM](../../../05-lampiran/glosarium.md#orm) mengambil alih pemetaan itu. Namun, menyerahkan juga pembuatan dan perubahan tabel ke opsi otomatis ORM membuat schema production rentan bergeser, kehilangan data saat kolom diganti nama, dan sulit diaudit. Pendekatan yang umum di ekosistem Spring Boot memisahkan dua tanggung jawab tersebut secara tegas: **Flyway** memegang kendali penuh atas definisi dan evolusi tabel SQL, sedangkan **Spring Data JPA dan Hibernate** memetakan object Java ke tabel yang sudah tervalidasi serta mengikuti siklus transaksi aplikasi.

### JPA vs Hibernate vs Spring Data JPA

Banyak pengembang baru menyamakan ketiganya sebagai satu benda yang sama. Pada kenyataannya, akses data Spring Boot terdiri atas beberapa lapisan berurutan:

```mermaid
flowchart LR
    Repo["Spring Data JPA (AccountRepository)"] --> Em["JPA API (EntityManager)"]
    Em --> Hib["Hibernate 7.4 (Implementasi ORM & Dialect)"]
    Hib --> Pool["HikariCP 7.1 (Connection Pooling)"]
    Pool --> Driver["PostgreSQL JDBC Driver -> PostgreSQL 19"]
```

- **JPA (Jakarta Persistence)** adalah spesifikasi interface standar Java (`jakarta.persistence.*`), bukan implementasi yang mengeksekusi query. Ia mendefinisikan annotation `@Entity`, `@Table`, `@Id`, kontrak [`EntityManager`](../../../05-lampiran/glosarium.md#entity-manager), dan bahasa query JPQL.
- **Hibernate ORM** (`7.4.15.Final` di Spring Boot `4.2.0`) adalah engine konkret di balik JPA. Ia menyusun SQL dialek PostgreSQL, mengelola first-level cache dan dirty checking, mengeksekusi `@UuidGenerator`, serta memvalidasi kecocokan class `@Entity` terhadap tabel nyata saat startup.
- **Spring Data JPA** duduk di atas `EntityManager` agar Anda tidak perlu menulis boilerplate `createQuery(...)` atau `persist(...)` untuk operasi standar. Anda cukup mendeklarasikan interface turunan `JpaRepository<T, ID>`, lalu Spring menghasilkan implementasinya saat startup dan mengikatkannya ke mekanisme `@Transactional`.
- **HikariCP** menjaga [pool koneksi](../../../05-lampiran/glosarium.md#connection-pooling) ke PostgreSQL tetap siap pakai sehingga setiap request tidak membayar mahal biaya handshake dan autentikasi ulang.

Perbedaan lapisan ini punya konsekuensi praktis di Spring Boot 4. Spring Boot 3.x menaruh hampir semua auto-configuration di satu artefak besar, sedangkan Spring Boot 4 memecahnya per kapabilitas. Menaruh `flyway-core` saja di classpath tidak lagi mengaktifkan Flyway: tambahkan `spring-boot-starter-flyway`. Modul database `flyway-database-postgresql` tetap diperlukan, sama seperti sejak Flyway 10 yang juga dipakai Boot 3.x akhir. Test slice JPA memakai starter `spring-boot-starter-data-jpa-test` dengan nama package baru seperti `org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest`.

### `@Entity`, `@Id`, dan generation strategy

Sebuah class Java yang dipetakan ke tabel harus ditandai `@Entity`, memiliki constructor tanpa parameter (cukup `protected`, agar Hibernate bisa membuat instance tanpa membuka konstruksi liar di kode domain), dan punya identitas yang ditandai `@Id`.

```java
// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/domain/Branch.java
@Entity
@Table(name = "branches")
public class Branch {

    @Id
    @GeneratedValue(strategy = GenerationType.SEQUENCE, generator = "branch_seq")
    @SequenceGenerator(name = "branch_seq", sequenceName = "branches_seq", allocationSize = 50)
    private Long id;

    @Column(name = "code", length = 16, nullable = false, unique = true)
    private String code;
// ...
}
```

Memilih strategi pembuatan ID di PostgreSQL berdampak langsung pada performa tulis:

| Strategi `@Id` | Kapan dipakai di Bank Kenari | Cara kerja di Hibernate 7 + PostgreSQL | Dampak performa |
|---|---|---|---|
| `GenerationType.SEQUENCE` | Tabel referensi ber-ID angka urut seperti `branches` | Meminta rentang nomor (di sini 50 ID) lewat `nextval('branches_seq')` | Sangat baik; ID diketahui sebelum `INSERT`, jadi insert bisa di-batch |
| `@UuidGenerator(style = VERSION_7)` | Entity bisnis seperti `customers` dan `accounts` | Hibernate menghasilkan UUID versi 7 (diawali timestamp) di memory Java sebelum `INSERT` | Sangat baik; bisa di-batch dan tetap urut kronologis di [index](../../../05-lampiran/glosarium.md#index) B-Tree |
| `GenerationType.IDENTITY` | Sebaiknya dihindari untuk insert bervolume tinggi | Memakai kolom identity (`GENERATED ... AS IDENTITY`) atau serial; ID baru ada setelah `INSERT` dijalankan | Hibernate tidak bisa mem-batch insert |
| UUID v4 acak (`Style.RANDOM`) | Hanya untuk token acak, bukan primary key utama | Nilai menyebar acak di seluruh halaman B-Tree | Memicu fragmentasi index dan banyak page split saat tabel tumbuh |

"Bisa di-batch" bukan berarti otomatis. JDBC batching di Hibernate mati secara default dan baru aktif bila Anda menyetel `spring.jpa.properties.hibernate.jdbc.batch_size` (misalnya `50`), biasanya bersama `spring.jpa.properties.hibernate.order_inserts: true`. Project contoh tidak mengaktifkannya karena tidak punya jalur insert massal.

Untuk entity `Customer` dan `Account`, modul ini memilih `@UuidGenerator(style = UuidGenerator.Style.VERSION_7)` bawaan Hibernate 7. Dibandingkan UUID v4 acak, bit terdepan UUID v7 berisi timestamp milidetik sesuai RFC 9562 sehingga entri baru terkumpul di ujung kanan B-Tree. Harganya: siapa pun yang melihat ID bisa membaca kapan nasabah atau rekening itu dibuat. ID yang sulit ditebak juga bukan pengganti otorisasi.

```java
// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/domain/Account.java
@Entity
@Table(name = "accounts")
public class Account {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "account_number", length = 20, nullable = false, unique = true)
    private String accountNumber;
// ...
    @Column(name = "balance", precision = 19, scale = 2, nullable = false)
    private BigDecimal balance;

    @Column(name = "daily_transfer_limit", precision = 19, scale = 2, nullable = false)
    private BigDecimal dailyTransferLimit;
// ...
    @Column(name = "opened_at", nullable = false, updatable = false)
    private Instant openedAt;
// ...
}
```

Tiga aturan pemetaan di [`Account.java`](kode/bank-data/src/main/java/com/example/belajar/bankdata/domain/Account.java) wajib ditegakkan sejak awal:

1. **Uang selalu `BigDecimal` dengan presisi dan skala eksplisit.** Kolom saldo dan batas transfer harian dideklarasikan `@Column(precision = 19, scale = 2)` berpasangan dengan `NUMERIC(19, 2)` di PostgreSQL serta dinormalisasi lewat `.setScale(2, RoundingMode.HALF_UP)`. Tipe `double` atau `float` dilarang karena pecahan biner menyebabkan selisih pembulatan akuntansi. Pembulatan di domain hanya jaring pengaman: di batas API, nominal berdesimal tiga ditolak, bukan dibulatkan diam-diam (lihat Langkah 5).
2. **Waktu selalu `Instant` (UTC) berpasangan dengan `TIMESTAMPTZ`.** Bean `Clock` UTC disuntikkan agar sumber waktu bisa diganti saat pengujian. Bean itu dibungkus `Clock.tick` berpresisi mikrodetik: `TIMESTAMPTZ` tidak menyimpan lebih halus dari itu, sehingga tanpa tick `openedAt` pada response `POST` bisa berbeda dari hasil `GET`. Sementara itu, konversi ke zona waktu cabang (`Asia/Jakarta`, `Asia/Makassar`) hanya dilakukan di lapisan tampilan.
3. **`equals` dan `hashCode` harus tahan terhadap proxy Hibernate dan ID yang belum ada.** Proxy adalah object pengganti buatan Hibernate yang field-nya kosong sampai datanya dimuat. Karena itu `equals` membandingkan class konkret lewat `Hibernate.getClass(...)` dan membaca ID lawannya lewat `other.getId()`, bukan field `other.id`. Instance baru belum punya ID sebelum disimpan, sehingga syarat `id != null` diperlukan dan `hashCode()` mengembalikan nilai konstan per class agar object tidak "hilang" dari `Set`. Perhatikan bahwa `Hibernate.getClass` memuat proxy yang belum dimuat: ada satu `SELECT` tambahan, dan gagal dengan `LazyInitializationException` bila session-nya sudah tertutup.

### `JpaRepository`, derived query, `@Query`, dan native SQL

Interface `AccountRepository` memperlihatkan beberapa cara menulis query di Spring Data JPA, diurutkan dari yang paling terjaga hingga yang paling fleksibel:

```java
// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/repository/AccountRepository.java
public interface AccountRepository extends JpaRepository<Account, UUID> {

    Optional<Account> findByAccountNumber(String accountNumber);

    List<Account> findByCustomerIdAndStatusOrderByOpenedAtDesc(UUID customerId, AccountStatus status);

    boolean existsByAccountNumber(String accountNumber);

    @Query("""
            SELECT new com.example.belajar.bankdata.repository.AccountSummaryView(
                a.id, a.accountNumber, a.productType, a.balance, a.dailyTransferLimit, a.status
            )
            FROM Account a
            WHERE a.branchId = :branchId AND a.status = :status
            ORDER BY a.accountNumber ASC
            """)
    List<AccountSummaryView> findSummariesByBranchAndStatus(
            @Param("branchId") Long branchId,
            @Param("status") AccountStatus status);

    @Query("""
            SELECT COALESCE(SUM(a.balance), 0)
            FROM Account a
            WHERE a.customerId = :customerId AND a.status = com.example.belajar.bankdata.domain.AccountStatus.ACTIVE
            """)
    BigDecimal sumActiveBalanceByCustomerId(@Param("customerId") UUID customerId);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            UPDATE Account a
            SET a.dailyTransferLimit = :newLimit, a.updatedAt = :updatedAt
            WHERE a.productType = :productType AND a.status = com.example.belajar.bankdata.domain.AccountStatus.ACTIVE
            """)
    int updateDailyLimitByProductType(
            @Param("productType") AccountProductType productType,
            @Param("newLimit") BigDecimal newLimit,
            @Param("updatedAt") Instant updatedAt);

    @Query(
            value = """
                    SELECT account_number
                    FROM accounts
                    WHERE status = 'ACTIVE' AND balance >= :minBalance
                    ORDER BY balance DESC, account_number ASC
                    """,
            nativeQuery = true)
    List<String> findHighBalanceAccountNumbersNative(@Param("minBalance") BigDecimal minBalance);
}
```

Pedoman memilih teknik query:

- **Derived query method** (`findByAccountNumber`, `existsByAccountNumber`) cocok untuk satu atau dua kondisi. Nama method divalidasi saat startup: bila nama field salah ketik, aplikasi langsung gagal start alih-alih meledak saat dipakai. Bila syaratnya lebih dari tiga, nama seperti `findByBranchIdAndStatusAndCurrencyOrderBy...` sulit dibaca; beralihlah ke `@Query`.
- **JPQL constructor projection** (`SELECT new ...AccountSummaryView(...)`) memetakan hanya kolom yang dibutuhkan ke Java `record` [`AccountSummaryView`](kode/bank-data/src/main/java/com/example/belajar/bankdata/repository/AccountSummaryView.java). Keuntungannya ganda: query tidak membaca kolom berat yang tidak dipakai, dan hasilnya tidak disimpan sebagai entity terkelola di persistence context sehingga hemat memory di endpoint daftar.
- **`@Modifying` dengan `clearAutomatically = true` dan `flushAutomatically = true`** dipakai untuk query massal `UPDATE`/`DELETE`. Operasi bulk JPQL langsung dikirim ke PostgreSQL dan melewati dirty checking. `flushAutomatically` memastikan perubahan tertunda sebelumnya terkirim dulu, sementara `clearAutomatically` mengosongkan first-level cache agar pembacaan sesudahnya tidak mengembalikan nilai basi.
- **Native SQL (`nativeQuery = true`)** dipakai hanya jika membutuhkan fitur khusus PostgreSQL (seperti window function, CTE rekursif, atau `FOR UPDATE SKIP LOCKED` yang akan kita pakai di modul transaksi).

### Persistence context dan siklus hidup entity

Di dalam satu transaksi (atau satu lingkup `EntityManager`), JPA memelihara **persistence context**, yaitu area kerja sekaligus first-level cache yang mengikat primary key ke tepat satu instance object Java dan menyimpan salinan nilai awalnya (snapshot).

```mermaid
stateDiagram-v2
    [*] --> Transient: new Account(...)
    Transient --> Managed: persist() / save()
    Detached --> Managed: merge()
    Managed --> Detached: detach() / clear() / transaksi selesai
    Managed --> Removed: remove() / delete()
    Removed --> Detached: transaksi selesai
```

- **Transient:** object baru hasil `new` yang belum dikenal persistence context. Mengubahnya tidak menyentuh database.
- **Managed:** object yang dilacak. Perubahannya dikirim ke database saat flush.
- **Removed:** object Managed yang diberikan ke `remove()`. `DELETE` dikirim saat flush; test `removeMenghapusEntitasDariDatabaseSaatFlush` membuktikannya.
- **Detached:** object yang pernah Managed tetapi sudah dilepas. Perubahannya tidak lagi dilacak.

Empat state ini menjelaskan mengapa pola kerja JPA berbeda dari JDBC mentah:

1. **Identitas tunggal (first-level cache).** Saat Anda memuat `Branch` atau `Account` dua kali berdasarkan ID yang sama di satu transaksi, Hibernate mengembalikan referensi yang **identik (`==`)** tanpa menimpa perubahan di memory.
2. **Dirty checking tanpa memanggil `save()`.** Pada method `@Transactional`, ketika entity dimuat lalu diubah lewat method domain, persistence context mendeteksi selisih terhadap snapshot saat flush dan mengirim `UPDATE`. Flush terjadi paling lambat saat commit, dan bisa lebih awal bila Anda memanggil `flush()` atau menjalankan query yang menyentuh tabel yang sama (flush mode `AUTO`). Memanggil `save()` pada entity yang sudah Managed tidak diperlukan.
3. **`@Transactional(readOnly = true)`.** Untuk service baca seperti `getByAccountNumber` dan `listActiveByBranch`, penanda ini membuat Spring dan Hibernate melewati snapshot dirty checking. Konsekuensinya, perubahan pada entity di method itu tidak disimpan.
4. **`detach()`, `clear()`, dan `merge()`.** Setelah entity dilepas atau transaksi ditutup, perubahan hanya masuk kembali bila object diserahkan ke `merge()`, yang mengembalikan salinan Managed.

Perilaku ini diuji memakai `@DataJpaTest` dengan `Replace.NONE` terhadap PostgreSQL 19 di [`PersistenceContextStateTest.java`](kode/bank-data/src/test/java/com/example/belajar/bankdata/PersistenceContextStateTest.java):

```java
// File: kode/bank-data/src/test/java/com/example/belajar/bankdata/PersistenceContextStateTest.java
    @Test
    void dirtyCheckingMengirimUpdateOtomatisTanpaMemanggilSave() {
        Account managed = accountRepository.findByAccountNumber("9010000017").orElseThrow();
        BigDecimal updatedLimit = new BigDecimal("35000000.00");

        managed.updateDailyTransferLimit(updatedLimit, Instant.parse("2026-06-06T08:00:00Z"));
        entityManager.flush();
        entityManager.clear();

        Account reloaded = accountRepository.findByAccountNumber("9010000017").orElseThrow();
        assertEquals(0, updatedLimit.compareTo(reloaded.getDailyTransferLimit()));
    }
```

Jangan mengira `UPDATE` itu hanya berisi kolom yang berubah. Secara default Hibernate menulis **semua** kolom yang updatable. Walaupun test di atas hanya mengubah batas transfer, SQL yang dikirim berbentuk:

```text
update accounts set account_number=?,balance=?,branch_id=?,currency=?,customer_id=?,daily_transfer_limit=?,product_type=?,status=?,updated_at=? where id=?
```

Artinya `balance` ikut ditulis ulang dengan nilai yang dibaca di awal transaksi. Bila transaksi lain mengkredit rekening yang sama di antaranya, kredit itu tertimpa tanpa error ([lost update](../../../05-lampiran/glosarium.md#lost-update)). Test `tanpaLockingUpdateDirtyCheckingMenimpaKreditTransaksiLain` di [`RepositoryQueryTest.java`](kode/bank-data/src/test/java/com/example/belajar/bankdata/RepositoryQueryTest.java) memperagakannya dengan dua transaksi yang tumpang tindih. `@DynamicUpdate` membatasi `UPDATE` ke kolom yang berubah, tetapi bukan pengganti locking: dua transaksi yang sama-sama mengubah saldo tetap saling menimpa. Perbaikan yang benar dibahas di [Modul 25](../25-data-access-transaksi-concurrency-dan-idempotency/README.md). Sampai saat itu, jangan menganggap project ini aman untuk perubahan saldo konkuren.

### Flyway migrations dan seeding di PostgreSQL

Flyway mengeksekusi script SQL terversi (`V1__...`, `V2__...`) secara berurutan tepat satu kali, lalu menyimpan nomor versi serta checksum CRC32 setiap file di tabel `flyway_schema_history`. Jika seseorang mengedit `V1__...sql` yang sudah pernah dijalankan di staging atau production, validasi Flyway gagal dan aplikasi berhenti saat startup. Checksum ini mendeteksi perubahan, bukan pengaman kriptografis terhadap pihak yang sengaja merekayasa database.

Untuk evolusi tabel, tambahkan file versi baru seperti `V2__add_account_daily_limit.sql`, bukan menyunting `V1`.

```sql
-- File: kode/bank-data/src/main/resources/db/migration/V1__init_core_banking.sql
CREATE SEQUENCE branches_seq START WITH 1 INCREMENT BY 50;

CREATE TABLE branches (
    id BIGINT PRIMARY KEY,
    code VARCHAR(16) NOT NULL UNIQUE,
    name VARCHAR(120) NOT NULL,
    city VARCHAR(80) NOT NULL,
    timezone VARCHAR(40) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE customers (
    id UUID PRIMARY KEY,
    cif_number VARCHAR(20) NOT NULL UNIQUE,
    nik VARCHAR(16) NOT NULL UNIQUE,
    full_name VARCHAR(150) NOT NULL,
    kyc_status VARCHAR(20) NOT NULL CHECK (kyc_status IN ('PENDING', 'VERIFIED', 'REJECTED')),
    created_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE accounts (
    id UUID PRIMARY KEY,
    account_number VARCHAR(20) NOT NULL UNIQUE,
    customer_id UUID NOT NULL REFERENCES customers(id),
    branch_id BIGINT NOT NULL REFERENCES branches(id),
    product_type VARCHAR(20) NOT NULL CHECK (product_type IN ('SAVINGS', 'GIRO', 'DEPOSIT')),
    currency VARCHAR(3) NOT NULL DEFAULT 'IDR' CHECK (char_length(currency) = 3),
    balance NUMERIC(19, 2) NOT NULL DEFAULT 0.00 CHECK (balance >= 0),
    status VARCHAR(20) NOT NULL CHECK (status IN ('ACTIVE', 'FROZEN', 'CLOSED')),
    opened_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX idx_accounts_customer_id ON accounts (customer_id);
CREATE INDEX idx_accounts_branch_status ON accounts (branch_id, status);
```

Perhatikan tiga detail pada desain migration ini:

1. **Pakai `VARCHAR(3)` ditambah `CHECK (char_length(currency) = 3)`, bukan `CHAR(3)`.** Di PostgreSQL, `CHAR(n)` bertipe `bpchar`, sehingga `ddl-auto: validate` menolaknya ketika dipetakan ke `String` biasa yang diharapkan `varchar`. Dengan `VARCHAR(3)` + `CHECK`, panjang tiga huruf tetap dijamin database tanpa trik tipe kustom.
2. **Pisahkan migration schema (`db/migration`) dari seed development (`db/seed`).** File repeatable `R__seed_dev_reference.sql` hanya diaktifkan di profile `dev` dan test lewat `spring.flyway.locations`. Di production lokasinya hanya `classpath:db/migration`. File seed tetap ada di dalam JAR; yang mencegahnya berjalan hanya konfigurasi lokasi itu, sehingga [`ProductionDefaultsTest`](kode/bank-data/src/test/java/com/example/belajar/bankdata/ProductionDefaultsTest.java) menjaganya.
3. **Buat seed aman dijalankan ulang.** Flyway menjalankan lagi `R__` setiap kali checksum-nya berubah, di database yang mungkin sudah berisi data. `ON CONFLICT ... DO NOTHING` mencegah baris ganda atau tertimpa. Karena cabang disisipkan dengan ID tetap (`1` dan `2`), sequence juga perlu disetel, dan tidak boleh mundur:

```sql
-- File: kode/bank-data/src/main/resources/db/seed/R__seed_dev_reference.sql
-- last_value ikut dibandingkan agar sequence tidak pernah mundur saat skrip dijalankan ulang.
SELECT setval('branches_seq', GREATEST(
    (SELECT COALESCE(MAX(id), 1) FROM branches),
    (SELECT last_value FROM branches_seq),
    51), true);
```

Memanggil `flyway.migrate()` dua kali tidak membuktikan apa pun, sebab `R__` yang checksum-nya sama dilewati. Test mengeksekusi isi script-nya langsung:

```java
// File: kode/bank-data/src/test/java/com/example/belajar/bankdata/FlywayAndSchemaValidationTest.java
// ... di dalam skripSeedAmanDijalankanUlangTanpaMenimpaDataAtauMemundurkanSequence
            assertEquals(0, flyway.migrate().migrationsExecuted);
            new ResourceDatabasePopulator(new ClassPathResource("db/seed/R__seed_dev_reference.sql"))
                    .execute(dataSource);
// ...
```

> [!IMPORTANT]
> **Di production:** setel `spring.jpa.hibernate.ddl-auto: validate` (atau `none`) bersama Flyway dengan strategi forward-only. Jangan mengubah file `V*__*.sql` yang sudah di-deploy dan jangan memakai `ddl-auto: update` untuk server nyata. Bila ada bug schema yang terlanjur rilis, tulis versi baru (`V3__...`) agar perubahan tetap bisa diaudit.

### Bila migration gagal di production

Migration yang gagal saat startup membuat aplikasi tidak naik. Langkah pemulihannya bergantung pada satu hal: apakah file itu berjalan di dalam transaksi. Perilaku di bawah diperiksa dengan Flyway 12.11.0 dan PostgreSQL 19.

**Transaksional (kasus biasa).** PostgreSQL mendukung [DDL transaksional](../../../05-lampiran/glosarium.md#transactional-ddl), dan secara default Flyway membungkus tiap file dalam transaksinya sendiri. Bila satu statement gagal, seluruh file di-rollback, tidak ada baris baru di `flyway_schema_history`, dan log berbunyi `failed! Changes successfully rolled back.` Anda tidak memerlukan `repair`. File lain yang sudah sukses pada start yang sama tetap tersimpan: bila `V4` gagal, `V3` tidak ikut mundur.

- Bila penyebabnya data atau kondisi production (baris `NULL`, nilai ganda), bereskan lewat prosedur yang teraudit, lalu jalankan file yang sama.
- Bila penyebabnya isi script, edit file itu hanya bila ia belum pernah sukses di environment mana pun. Kalau sudah sukses di staging, mengeditnya membuat validasi di staging gagal.

**Tidak transaksional.** Sebagian perintah ditolak PostgreSQL di dalam blok transaksi, misalnya `CREATE INDEX CONCURRENTLY`, yang membangun index tanpa memblokir penulisan ke tabel. Flyway mengenalinya dan menandai migration dengan `[non-transactional]`. Tiga aturan untuk file seperti ini:

1. Setel `spring.flyway.postgresql.transactional-lock: false`. Dengan default, migration itu menggantung tanpa error: Flyway memegang [advisory lock](../../../05-lampiran/glosarium.md#advisory-lock) lewat transaksi di koneksi lain, dan pembuatan index menunggu transaksi tersebut selesai.
2. Taruh di file sendiri. Mencampurnya dengan statement transaksional ditolak (`Detected both transactional and non-transactional statements`).
3. Buat aman diulang dengan `DROP` lebih dulu. Jangan mengandalkan `IF NOT EXISTS`: index rusak bernama sama akan dilewati dan migration dilaporkan sukses.

```sql
-- File: kode/operasional/V3__index_accounts_opened_at.sql
-- Contoh migration non-transaksional. Butuh spring.flyway.postgresql.transactional-lock=false.
-- DROP lebih dulu membuang sisa index dari percobaan yang gagal atau terputus.
DROP INDEX CONCURRENTLY IF EXISTS idx_accounts_opened_at;
CREATE INDEX CONCURRENTLY idx_accounts_opened_at ON accounts (opened_at);
```

Bila file semacam ini gagal, tidak ada rollback. `CREATE UNIQUE INDEX CONCURRENTLY` yang menemui nilai ganda, misalnya, meninggalkan index berstatus `INVALID` (tidak dipakai query, tetapi tetap membebani penulisan) dan baris riwayat ber-`success = false`. Start berikutnya berhenti dengan `Detected failed migration to version ...`. Pulihkan berurutan:

1. Periksa `flyway_schema_history` dan cari index rusak: `SELECT indexrelid::regclass FROM pg_index WHERE NOT indisvalid;`
2. Bereskan penyebabnya dan objek sisa (`DROP INDEX CONCURRENTLY`). Log menyarankan memulihkan backup, tetapi untuk index yang gagal dibangun hal itu tidak perlu.
3. Jalankan `repair` untuk menghapus baris gagal. Ia hanya membetulkan tabel riwayat, tidak membersihkan objek database.
4. Deploy ulang.

Spring Boot tidak menyediakan property untuk `repair`; jalankan lewat Flyway CLI atau Maven plugin dengan akun migration dan `locations` yang sama dengan aplikasi, dari kode rilis yang sama. Hati-hati: `repair` juga menyamakan checksum migration yang sudah diterapkan dengan file lokal, sehingga file yang diedit diam-diam menjadi "sah". Ia bukan cara untuk membungkam error checksum.

Bila proses aplikasi dimatikan di tengah pembuatan index (misalnya oleh orchestrator yang menganggap startup terlalu lama), riwayat bisa tidak punya baris sama sekali padahal index-nya sudah ada, utuh atau rusak. `CREATE INDEX` polos lalu gagal dengan `already exists`, sedangkan pola `DROP` lebih dulu di atas bisa langsung dijalankan ulang.

### Koneksi ke PostgreSQL di container

Service `postgres` di [`infra/`](../../../infra/README.md) menjalankan PostgreSQL 19 di port `5432`. Skrip [`01-databases.sql`](../../../infra/postgres/init/01-databases.sql) membuat database `belajar` untuk contoh modul dan `corebanking` untuk capstone. Modul ini memakai `belajar` dengan schema sendiri, sehingga riwayat Flyway-nya tidak bertabrakan dengan capstone. Konfigurasi dasar [`application.yml`](kode/bank-data/src/main/resources/application.yml) membaca parameter koneksi dari environment variable tanpa menyimpan kredensial:

```yaml
# File: kode/bank-data/src/main/resources/application.yml
spring:
  application:
    name: bank-data
  datasource:
    url: ${DB_URL:}
    username: ${DB_USERNAME:}
    password: ${DB_PASSWORD:}
    hikari:
      pool-name: bank-data-pool
      maximum-pool-size: 10
      minimum-idle: 2
      connection-timeout: 5000
  jpa:
    open-in-view: false
    hibernate:
      ddl-auto: validate
    properties:
      hibernate:
        jdbc:
          time_zone: UTC
        format_sql: false
  flyway:
    enabled: true
    locations: classpath:db/migration

server:
  port: 8080
```

Empat hal patut dicatat. `open-in-view: false` menutup persistence context saat transaksi service selesai, sehingga koneksi tidak tertahan selama response ditulis. `hikari.connection-timeout: 5000` membatasi lama menunggu koneksi dari pool menjadi 5 detik, bukan default 30 detik; ia tidak menghentikan query yang menggantung. `hibernate.jdbc.time_zone: UTC` membuat timestamp ditulis konsisten dalam UTC. Terakhir, `DB_URL` yang kosong membuat aplikasi berhenti saat startup dengan pesan bahwa URL datasource belum diisi.

> [!WARNING]
> **Jebakan:** secara default Spring Boot masih mengaktifkan `spring.jpa.open-in-view=true` (OSIV) sambil mencetak peringatan saat startup. Pada beban tinggi, OSIV menahan koneksi HikariCP sampai response selesai dikirim, dan menyembunyikan query lazy tambahan di luar transaksi service. Matikan dengan `open-in-view: false`.

## Praktik

Project lengkap ada di [`kode/bank-data`](kode/README.md). Langkah 1 sampai 7 menelusuri project yang sudah jadi, bukan mengetik ulang dari folder kosong; di Langkah 8 Anda menulis migration sendiri pada salinannya. Buka project itu di IDE dan baca file yang disebut. File berikut tidak dibahas sebagai langkah tersendiri karena memakai teknik yang sudah dikenal atau mengikuti pola file lain:

- `BankDataApplication` dan `config/TimeConfig` (bean `Clock` UTC berpresisi mikrodetik).
- `domain/`: `Customer` dan enum status.
- `repository/`: `BranchRepository`, `CustomerRepository`, `AccountSummaryView`.
- `service/`: tiga class exception.
- `web/`: `AccountResponse` dan `UpdateDailyLimitRequest`.

Kalau ingin menyusun sendiri, buat project Maven lewat [Spring Initializr](https://start.spring.io/) dengan group `com.example.belajar`, artifact `bank-data`, dan dependency Spring Web, Validation, Spring Data JPA, Flyway Migration, serta PostgreSQL Driver. Ganti `application.properties` dengan `application.yml`, lalu pindahkan file bertahap mengikuti urutan langkah.

### Langkah 1 · Jalankan container PostgreSQL 19

Dari folder `infra/` di root repository:

```powershell
docker compose --profile postgres up -d
docker compose --profile postgres ps
```

Pastikan service `postgres` berstatus `healthy`.

### Langkah 2 · Periksa dependency Maven

Selain starter JPA, project mencantumkan starter Flyway, modul database PostgreSQL, dan driver JDBC. Untuk test, dipakai `spring-boot-starter-data-jpa-test`, `spring-boot-starter-webmvc-test`, dan `spring-boot-starter-flyway-test`. Yang terakhir mengikuti pola starter test per kapabilitas, bukan syarat agar Flyway berjalan di test.

```xml
<!-- File: kode/bank-data/pom.xml -->
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-data-jpa</artifactId>
        </dependency>
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-flyway</artifactId>
        </dependency>
        <dependency>
            <groupId>org.flywaydb</groupId>
            <artifactId>flyway-database-postgresql</artifactId>
        </dependency>
        <dependency>
            <groupId>org.postgresql</groupId>
            <artifactId>postgresql</artifactId>
            <scope>runtime</scope>
        </dependency>
```

Versinya dikelola parent `4.2.0`, jadi tidak ditulis ulang.

### Langkah 3 · Lapisan domain, migration V2, dan seed dev

Baca entity `Branch`, `Customer`, dan `Account`, lalu script `V1__init_core_banking.sql`. Evolusi kolom batas transfer ada di [`V2__add_account_daily_limit.sql`](kode/bank-data/src/main/resources/db/migration/V2__add_account_daily_limit.sql):

```sql
-- File: kode/bank-data/src/main/resources/db/migration/V2__add_account_daily_limit.sql
ALTER TABLE accounts
    ADD COLUMN daily_transfer_limit NUMERIC(19, 2) NOT NULL DEFAULT 25000000.00
    CHECK (daily_transfer_limit >= 0);
```

`DEFAULT` membuat kolom `NOT NULL` bisa ditambahkan ke tabel yang sudah berisi baris. Setelah itu baca [`R__seed_dev_reference.sql`](kode/bank-data/src/main/resources/db/seed/R__seed_dev_reference.sql).

### Langkah 4 · Service transaksional dan penerjemahan constraint

Di [`AccountService.java`](kode/bank-data/src/main/java/com/example/belajar/bankdata/service/AccountService.java), pembukaan rekening memanggil `saveAndFlush` agar pelanggaran constraint muncul di dalam blok `try/catch`, bukan saat commit di luar method. Yang diterjemahkan adalah SQLState PostgreSQL:

```java
// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/service/AccountService.java
        try {
            Account saved = accountRepository.saveAndFlush(account);
            return AccountResponse.from(saved);
        } catch (DataIntegrityViolationException ex) {
            if (hasSqlState(ex, POSTGRES_UNIQUE_VIOLATION)) {
                throw new DuplicateAccountException(request.accountNumber());
            }
            if (hasSqlState(ex, POSTGRES_FOREIGN_KEY_VIOLATION)) {
                throw new UnknownReferenceException();
            }
            throw ex;
        }
```

`23505` (`unique_violation`) menjadi `409 Conflict`. `23503` (`foreign_key_violation`), yaitu `customerId` atau `branchId` yang tidak ada, menjadi `422`. `23514` (`check_violation`) sengaja tidak diterjemahkan: semua `CHECK` yang bisa dipicu client sudah dicegat validasi, jadi bila `23514` muncul berarti ada bug di aplikasi dan `500` adalah jawaban yang jujur.

Perubahan data cukup mengandalkan dirty checking di dalam `@Transactional`:

```java
// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/service/AccountService.java
    @Transactional
    public AccountResponse updateDailyLimit(String accountNumber, BigDecimal newLimit) {
        Account account = accountRepository.findByAccountNumber(accountNumber.trim())
                .orElseThrow(() -> new AccountNotFoundException(accountNumber));
        // Entity berada dalam persistence context (Managed): dirty checking otomatis mengirim UPDATE saat commit.
        account.updateDailyTransferLimit(newLimit, clock.instant());
        return AccountResponse.from(account);
    }
```

### Langkah 5 · Batas API: input harus muat di database

Database bukan tempat pertama untuk memeriksa input. Pembukaan rekening punya jebakan khusus: transaksi di service sudah commit **sebelum** controller menyusun response. Apa pun yang gagal sesudahnya membuat client menerima error untuk rekening yang sebenarnya sudah ada. Dua contoh:

- Nomor rekening berspasi membuat `URI.create` untuk header `Location` melempar exception.
- Request dengan `Accept: application/xml` diproses penuh, lalu baru dijawab `406` karena tidak ada converter XML.

Kasus pertama dicegah dengan `@Pattern`. Kasus kedua dicegah dengan `produces` di mapping [`AccountController`](kode/bank-data/src/main/java/com/example/belajar/bankdata/web/AccountController.java), sehingga [content negotiation](../../../05-lampiran/glosarium.md#content-negotiation) gagal sebelum method dijalankan:

```java
// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/web/AccountController.java
@RequestMapping(path = "/api/v1", produces = MediaType.APPLICATION_JSON_VALUE + ";charset=UTF-8")
public class AccountController {
// ...
}
```

`charset` ditulis eksplisit karena `produces` berisi `application/json` saja masih meloloskan `Accept: application/json;charset=ISO-8859-1`: rekening tersimpan, converter JSON gagal menulis charset itu, lalu client menerima `500`. Ini pun hanya menutup kasus umum. Header `application/json;charset=ISO-8859-1, */*;q=0.1` tetap lolos mapping dan berakhir `500`, dan koneksi yang putus sesudah commit tidak bisa dicegah mapping apa pun. Karena client tidak selalu tahu apakah tulisannya berhasil, pelindung yang sebenarnya adalah [idempotency](../../../05-lampiran/glosarium.md#idempotency), dibahas di [Modul 25](../25-data-access-transaksi-concurrency-dan-idempotency/README.md).

```java
// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/web/CreateAccountRequest.java
public record CreateAccountRequest(
        // Ikut menjadi path di header Location, jadi hanya digit yang diterima.
        @NotNull @Pattern(regexp = "[0-9]{6,20}") String accountNumber,
        @NotNull UUID customerId,
        @NotNull Long branchId,
        @NotNull AccountProductType productType,
        @NotNull @Money BigDecimal initialBalance,
        @NotNull @Money BigDecimal dailyTransferLimit) {
}
```

`@Money` bukan bawaan Jakarta Validation, melainkan annotation gabungan buatan project agar aturannya ditulis sekali:

```java
// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/web/Money.java
@DecimalMin("0.00")
@DecimalMax("99999999999999999.99")
@Digits(integer = 17, fraction = 2)
@Constraint(validatedBy = {})
// ... (@Target, @Retention, dan deklarasi @interface Money)
```

`@DecimalMin` saja tidak cukup. Nilai `100000000000000000000` meluap dari `NUMERIC(19, 2)` dan menjadi `500`, sedangkan `0.005` dibulatkan diam-diam menjadi `0.01`. Angka seperti `1e100000000` hanya beberapa karakter di JSON, tetapi `setScale(2)` atasnya memakan CPU dan memory sangat lama. `@Digits` menolak ketiganya sebelum kode domain berjalan. `@DecimalMax` tetap diperlukan karena pada `1e2147483647` hitungan digit `@Digits` meluap dan nilainya lolos.

Sisi response juga bagian dari batas API. Pesan `MethodArgumentNotValidException` memuat nama package, class, dan signature method, jadi jangan diteruskan ke client. [`GlobalExceptionHandler`](kode/bank-data/src/main/java/com/example/belajar/bankdata/web/GlobalExceptionHandler.java) mewarisi `ResponseEntityExceptionHandler`, sehingga JSON rusak, `406`, dan `415` juga berbentuk ProblemDetail, lalu hanya mengganti isi error validasi:

```java
// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/web/GlobalExceptionHandler.java
// ... di dalam handleMethodArgumentNotValid
        // Jangan kirim ex.getMessage(): isinya nama package, class, dan signature method.
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(status, "Satu atau lebih field tidak memenuhi aturan.");
        problem.setTitle("Permintaan tidak valid");
        List<FieldViolation> errors = ex.getBindingResult().getFieldErrors().stream()
                .map(error -> new FieldViolation(error.getField(), error.getDefaultMessage()))
                .toList();
        problem.setProperty("errors", errors);
// ...
```

[`AccountApiIntegrationTest`](kode/bank-data/src/test/java/com/example/belajar/bankdata/AccountApiIntegrationTest.java) mengirim nilai-nilai tadi dan memeriksa dua hal: status response, serta jumlah baris yang tidak bertambah.

### Langkah 6 · Mengisolasi integration test per class

Test dijalankan ke PostgreSQL asli, bukan H2, karena dialek, constraint, dan tipe UUID-nya bisa berbeda. [`PostgresSchemaSupport.java`](kode/bank-data/src/test/java/com/example/belajar/bankdata/PostgresSchemaSupport.java) membuat schema sementara `m23_<hex>` per test class, lalu menghapusnya dengan `CASCADE` di `@AfterAll`:

```java
// File: kode/bank-data/src/test/java/com/example/belajar/bankdata/PostgresSchemaSupport.java
    static void register(DynamicPropertyRegistry registry, String schemaName) {
        registerDatasource(registry, schemaName);
        registry.add("spring.flyway.locations", () -> "classpath:db/migration,classpath:db/seed");
    }
```

`registerDatasource` hanya mengisi koneksi dan schema. `ProductionDefaultsTest` memakainya tanpa menimpa lokasi Flyway, lalu memastikan riwayat hanya berisi versi `1` dan `2`, tabel nasabah kosong, `ddl-auto` bernilai `validate`, dan OSIV mati. Tanpa test ini, seseorang bisa menambahkan `db/seed` ke `application.yml` dan semua test lain tetap hijau.

### Langkah 7 · Menjalankan dan menguji

Dari folder `kode/`, jalankan seluruh verifikasi (30 test project, smoke test JAR, dan empat solusi latihan):

```powershell
$env:JAVA_HOME = "$env:USERPROFILE\.jdks\temurin-25.0.4.1"   # sesuaikan lokasi JDK 25
pwsh -NoProfile -File .\uji.ps1
```

Hasil yang diharapkan berakhir dengan:

```text
SEMUA LULUS (7/7 pemeriksaan Modul 23 Spring Boot).
```

Untuk menyalakan server di profile `dev`, masuk ke folder project. File `config/application-dev.yml` diabaikan Git dan tidak ikut masuk JAR. Password default container tercantum di [`infra/.env.example`](../../../infra/.env.example).

```powershell
Set-Location bank-data
Copy-Item .\config\application-dev.yml.example .\config\application-dev.yml
$env:DB_PASSWORD = "isi-password-postgres-lokal-anda"
.\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=dev"
```

Di terminal kedua:

```powershell
$base = "http://localhost:8080/api/v1/accounts"
(Invoke-WebRequest "$base/9010000017").Content

$body = '{"accountNumber":"9010000025","customerId":"01950100-0000-7000-8000-000000000001",
  "branchId":1,"productType":"SAVINGS","initialBalance":100000.00,"dailyTransferLimit":5000000.00}'
$response = Invoke-WebRequest $base -Method Post -ContentType 'application/json' -Body $body
"$($response.StatusCode) $($response.Headers.Location)"

(Invoke-WebRequest "$base/9010000017/daily-limit" -Method Patch -ContentType 'application/json' `
  -Body '{"dailyTransferLimit":30000000.00}').Content
```

Hasil yang diharapkan: `GET` memuat `"accountNumber":"9010000017"` dengan `"balance":15000000.00`; `POST` mencetak `201 /api/v1/accounts/9010000025` (menjadi error `409` bila diulang); dan `PATCH` mengembalikan `"dailyTransferLimit":30000000.00`. Untuk mengulang dari data awal, hentikan server lalu jalankan dari folder `infra/`:

```powershell
docker compose --profile postgres exec postgres psql -U postgres -d belajar -c "DROP SCHEMA IF EXISTS m23_bank_data CASCADE;"
```

### Langkah 8 · Tulis migration Anda sendiri

Sekarang tambahkan kolom nomor telepon cabang lewat `V3`. Kerjakan di salinan project: `ProductionDefaultsTest` mengharapkan hanya versi `1` dan `2`. Salinan juga memakai schema sendiri, `m23_coba`. Hentikan dulu server Langkah 7, lalu dari folder `kode/`:

```powershell
Copy-Item -Recurse bank-data "$env:TEMP\bank-data-coba"
Set-Location "$env:TEMP\bank-data-coba"
(Get-Content .\config\application-dev.yml.example) -replace 'm23_bank_data', 'm23_coba' |
  Set-Content .\config\application-dev.yml
$env:DB_PASSWORD = "isi-password-postgres-lokal-anda"
.\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=dev"
```

Setelah muncul `Started BankDataApplication`, hentikan dengan `Ctrl+C`. Buat file berikut di salinan itu. Salah ketik pada nama kolom `kota` disengaja:

```sql
-- File: bank-data-coba/src/main/resources/db/migration/V3__add_branch_phone.sql (salah)
ALTER TABLE branches ADD COLUMN phone VARCHAR(20);
CREATE INDEX idx_branches_city ON branches (kota);
```

Jalankan lagi perintah `spring-boot:run`. Startup gagal, dan log memuat:

```text
Migration of schema "m23_coba" to version "3 - add branch phone" failed! Changes successfully rolled back.
...
Message    : ERROR: column "kota" does not exist
```

Buka terminal kedua di folder `infra/` dan periksa riwayatnya:

```powershell
docker compose --profile postgres exec postgres psql -U postgres -d belajar -c "SELECT installed_rank, version, description, success FROM m23_coba.flyway_schema_history ORDER BY installed_rank;"
```

Hanya ada empat baris: pembuatan schema (rank `0`), versi `1`, versi `2`, dan seed (version kosong). Tidak ada baris `3`, dan kolom `phone` juga tidak ada walaupun `ALTER TABLE`-nya sempat berhasil. Ganti `kota` menjadi `city`, jalankan lagi, tunggu `Started BankDataApplication`, lalu ulangi query. Kini ada baris kelima: rank `4`, version `3`, `add branch phone`, `success` bernilai `t`. Entity `Branch` tidak perlu diubah agar startup lulus, karena `validate` tidak mempersoalkan kolom yang tidak dipetakan.

Untuk membereskan, hentikan server, jalankan baris pertama di folder `infra/`, lalu baris berikutnya di terminal tempat Anda menjalankan server:

```powershell
docker compose --profile postgres exec postgres psql -U postgres -d belajar -c "DROP SCHEMA IF EXISTS m23_coba CASCADE;"
Set-Location $env:TEMP
Remove-Item -Recurse -Force "$env:TEMP\bank-data-coba"
```

## Konvensi & best practice production

Pada environment nyata, disiplin konfigurasi lapisan data jauh lebih penting daripada menghemat beberapa baris boilerplate:

1. **Matikan `open-in-view` dan letakkan transaksi di service.** Endpoint daftar diberi `@Transactional(readOnly = true)` dan memproyeksikan hasil ke [DTO](../../../05-lampiran/glosarium.md#dto) record. `GET /api/v1/branches/{branchId}/accounts` di project ini masih mengembalikan seluruh rekening aktif tanpa batas, jadi belum layak production sebelum diberi [pagination](../../../05-lampiran/glosarium.md#pagination) seperti di [Modul 20](../20-rest-api-routing-dto-pagination-dan-versioning/README.md).
2. **Atur pool dan batas waktu secara terpisah.** `maximum-pool-size` dikali jumlah instance tidak boleh melampaui `max_connections` PostgreSQL. `connection-timeout` hanya membatasi tunggu koneksi dari pool. Untuk query yang macet, setel `statement_timeout` di PostgreSQL, dan `socketTimeout` driver untuk koneksi jaringan yang diam.
3. **Migration forward-only, terpisah dari seed.** Seluruh DDL di `classpath:db/migration` dengan `ddl-auto: validate`. Saat fitur di-rollback, tulis migration maju baru alih-alih menghapus kolom yang mungkin sudah berisi data.
4. **Samakan tipe uang dan waktu.** `BigDecimal` berskala eksplisit ke `NUMERIC(19, 2)`, `Instant` dari `Clock` ke `TIMESTAMPTZ`, dan perilaku constraint diuji ke PostgreSQL sungguhan.
5. **Validasi mengikuti ukuran kolom, constraint tetap dipasang.** Validasi memberi pesan yang jelas kepada client; `UNIQUE`, `CHECK`, dan foreign key menjaga data saat ada jalur tulis lain atau dua request bersamaan.
6. **Pahami batas lock Flyway saat banyak instance start bersamaan.** Di PostgreSQL, Flyway memakai advisory lock sehingga satu migration hanya dijalankan satu instance. Instance lain mencoba lagi tiap detik, secara default 50 kali, lalu gagal start. Untuk migration yang lebih lama, naikkan `spring.flyway.lock-retry-count` atau jalankan migration sebagai job terpisah sebelum rollout.
7. **Pisahkan akun aplikasi dari akun migration.** Mengikuti [least privilege](../../../05-lampiran/glosarium.md#least-privilege), `bank_data_migrator` memiliki schema `bank_data` dan menjalankan DDL. `bank_data_app` hanya boleh membaca, menambah, dan mengubah baris, sehingga kebocoran kredensialnya tidak memberi hak `ALTER`, `DROP`, atau `DELETE`.

   ```sql
   -- File: kode/operasional/01-peran.sql
   -- Dijalankan sekali oleh DBA di database aplikasi, sebelum rilis pertama.
   -- Password tidak ditulis di file ini: isi lewat \password di psql atau dari secret manager.
   CREATE ROLE bank_data_migrator LOGIN;
   CREATE ROLE bank_data_app LOGIN;

   -- Migrator memiliki schema, sehingga hanya ia (dan superuser) yang bisa menjalankan DDL di dalamnya.
   CREATE SCHEMA bank_data AUTHORIZATION bank_data_migrator;
   GRANT USAGE ON SCHEMA bank_data TO bank_data_app;

   -- Berlaku untuk objek yang KELAK dibuat bank_data_migrator. DELETE sengaja tidak diberikan.
   ALTER DEFAULT PRIVILEGES FOR ROLE bank_data_migrator IN SCHEMA bank_data
       GRANT SELECT, INSERT, UPDATE ON TABLES TO bank_data_app;
   ALTER DEFAULT PRIVILEGES FOR ROLE bank_data_migrator IN SCHEMA bank_data
       GRANT USAGE ON SEQUENCES TO bank_data_app;
   ```

   Setelah migration pertama, jalankan [`02-setelah-migration-pertama.sql`](kode/operasional/02-setelah-migration-pertama.sql) agar aplikasi tidak bisa menyentuh `flyway_schema_history`. Lalu petakan kedua akun ke property berikut:

   | Property | Isi |
   |---|---|
   | `spring.datasource.username` dan `.password` | `bank_data_app` (di project ini lewat `DB_USERNAME` dan `DB_PASSWORD`) |
   | `spring.flyway.user` dan `.password` | `bank_data_migrator` (misalnya lewat `SPRING_FLYWAY_USER` dan `SPRING_FLYWAY_PASSWORD`) |
   | `spring.flyway.default-schema` | `bank_data` |
   | `spring.datasource.url` | memuat `?currentSchema=bank_data`; dipakai juga oleh Flyway bila `spring.flyway.url` kosong |

   `USAGE` pada sequence tidak boleh terlewat: tanpanya `ddl-auto: validate` gagal dengan `missing sequence [branches_seq]`. Tabel yang memang perlu `DELETE` diberi `GRANT` tersendiri lewat migration. Migration itu juga berjalan di dev dan test, jadi peran `bank_data_app` harus ada di setiap environment tersebut; tanpanya Flyway gagal dengan `role "bank_data_app" does not exist`. Alternatifnya, DBA menjalankan `GRANT` itu di luar Flyway, seperti `02-setelah-migration-pertama.sql`. Pemisahan lewat property ini masih menaruh password migrator di proses aplikasi. Yang lebih ketat adalah migration sebagai job terpisah, dengan instance aplikasi ber-`spring.flyway.enabled: false` dan tanpa kredensial migrator.

## Kesalahan umum (anti-pattern)

### 1. Memakai `ddl-auto: update` di production

```yaml
# File: kode/bank-data/src/main/resources/application.yml (salah)
# Pseudo-code, tidak untuk dijalankan
spring:
  jpa:
    hibernate:
      ddl-auto: update
```

Akibatnya: Hibernate hanya menambah tabel atau kolom berdasarkan tebakan dari class. Penambahan `NOT NULL` tanpa default gagal pada tabel berisi data, kolom yang diganti nama muncul sebagai kolom baru yang kosong, dan tidak ada riwayat di `flyway_schema_history`. Perbaikannya adalah `ddl-auto: validate` dengan seluruh perubahan schema di file Flyway:

```yaml
# File: kode/bank-data/src/main/resources/application.yml
  jpa:
    open-in-view: false
    hibernate:
      ddl-auto: validate
```

### 2. Membiarkan `spring.jpa.open-in-view` menyala

```yaml
# File: kode/bank-data/src/main/resources/application.yml (salah)
# Pseudo-code, tidak untuk dijalankan
spring:
  jpa:
    open-in-view: true
```

Akibatnya: koneksi dari HikariCP tertahan setelah method `@Service` selesai, selama Jackson menulis JSON ke client yang mungkin lambat, sehingga pool berisi 10 koneksi cepat habis. Perbaikannya adalah mematikan OSIV, membatasi transaksi di service, dan mengembalikan projection ringkas:

```java
// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/service/AccountService.java
    @Transactional(readOnly = true)
    public List<AccountSummaryView> listActiveByBranch(Long branchId) {
        return accountRepository.findSummariesByBranchAndStatus(branchId, AccountStatus.ACTIVE);
    }
```

### 3. Menggunakan `@Modifying` tanpa `clearAutomatically = true`

```java
// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/repository/AccountRepository.java (salah)
// Pseudo-code, tidak untuk dijalankan
@Modifying
@Query("UPDATE Account a SET a.dailyTransferLimit = :newLimit WHERE a.productType = :type")
int updateDailyLimitByProductType(AccountProductType type, BigDecimal newLimit);
```

Akibatnya: bila entity `Account` sudah ada di persistence context, pembacaan ulang sesudah query tersebut mengembalikan object lama dengan batas transfer sebelum update. Perbaikannya adalah memasang kedua flag:

```java
// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/repository/AccountRepository.java
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            UPDATE Account a
            SET a.dailyTransferLimit = :newLimit, a.updatedAt = :updatedAt
            WHERE a.productType = :productType AND a.status = com.example.belajar.bankdata.domain.AccountStatus.ACTIVE
            """)
    int updateDailyLimitByProductType(
            @Param("productType") AccountProductType productType,
            @Param("newLimit") BigDecimal newLimit,
            @Param("updatedAt") Instant updatedAt);
```

### 4. `double` untuk saldo dan `equals`/`hashCode` yang naif

```java
// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/domain/Account.java (salah)
// Pseudo-code, tidak untuk dijalankan
private double balance;

@Override
public boolean equals(Object o) {
    return o instanceof Account other && Objects.equals(id, other.id); // field proxy kosong!
}

@Override
public int hashCode() {
    return Objects.hashCode(id); // berubah dari 0 menjadi hash UUID setelah persist!
}
```

Akibatnya: `double` menimbulkan selisih seperti `0.1 + 0.2 != 0.3`. Membaca `other.id` membuat `asli.equals(proxy)` bernilai `false` padahal `proxy.equals(asli)` bernilai `true`, melanggar sifat simetris. `hashCode` yang bergantung pada ID berubah setelah entity disimpan, sehingga instance hilang dari `HashSet`. Perbaikannya:

```java
// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/domain/Account.java
    @Column(name = "balance", precision = 19, scale = 2, nullable = false)
    private BigDecimal balance;
// ...
    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (o == null || Hibernate.getClass(this) != Hibernate.getClass(o)) return false;
        Account other = (Account) o;
        // Lewat getter: bila other adalah proxy Hibernate, field id-nya kosong.
        return id != null && Objects.equals(id, other.getId());
    }

    @Override
    public int hashCode() {
        return getClass().hashCode();
    }
```

## Di dunia nyata

Di banyak tim yang mengelola sistem finansial, script migration di-review lewat pull request oleh engineer dan DBA sebelum menyentuh staging. Yang diperiksa bukan hanya sintaks: berapa lama `ALTER TABLE` menahan lock pada tabel besar, apakah versi aplikasi lama masih berjalan di atas schema baru selama rolling deployment, dan bagaimana memperbaiki data bila hasilnya salah. Karena itu perubahan yang memutus kompatibilitas, misalnya mengganti nama kolom, biasanya dipecah menjadi beberapa rilis: tambah kolom baru, isi datanya, pindahkan aplikasi, baru hapus yang lama.

Data referensi production seperti daftar cabang dan produk resmi masuk lewat migration `V*` yang eksplisit atau proses master data yang teraudit. Data nasabah fiktif tetap berada di profile lokal dan test.

## Latihan

Kerjakan di project Anda sendiri sebelum membuka `solusi/`. Setiap latihan punya `V1` sendiri, jadi pakai database terpisah agar riwayat Flyway tidak bercampur. Dari folder `infra/`, buat database untuk Latihan 1 dengan perintah berikut, lalu ganti angkanya untuk latihan lain:

```powershell
docker compose --profile postgres exec postgres createdb -U postgres latihan23_1
```

### Latihan 1 · [Dasar] Entity mapping, generation strategy, dan constraint

Buat project berisi dua entity dengan script Flyway `V1` (`ddl-auto: validate`):

- `BankProduct`: primary key `Long` memakai `GenerationType.SEQUENCE` (`bank_products_seq`, `allocationSize = 50`), kolom unik `code`, serta `minOpeningDeposit` (`NUMERIC(19, 2)`, `CHECK >= 0`).
- `Beneficiary`: primary key `UUID` versi 7, `bankCode`, `accountNumber`, dengan composite `UNIQUE (bank_code, account_number)`.

*Kriteria selesai:* kedua entity lolos `ddl-auto: validate`, `Beneficiary.id` berversi `7`, nilai negatif pada `minOpeningDeposit` ditolak dengan SQLState `23514`, dan nomor rekening yang sama diizinkan untuk `bankCode` berbeda tetapi ditolak untuk `bankCode` identik (`23505`).

[Lihat solusi latihan 1](solusi/latihan-1/README.md)

### Latihan 2 · [Menengah] Derived query, JPQL projection, dan `@Modifying`

Lengkapi `CustomerAccountRepository` untuk entity `CustomerAccount` agar memiliki:

1. Derived query daftar rekening aktif milik sebuah CIF, diurutkan berdasarkan nomor rekening.
2. JPQL constructor projection yang mengembalikan record `CustomerAccountSummary` berdasarkan segmen.
3. Agregasi `COALESCE(SUM(a.balance), 0)` saldo aktif per CIF.
4. Query bulk `@Modifying` untuk membekukan rekening aktif milik sebuah CIF.

*Kriteria selesai:* keempat method teruji terhadap PostgreSQL 19, dan pembacaan ulang tepat sesudah bulk update di transaksi yang sama mengembalikan status `'FROZEN'`.

[Lihat solusi latihan 2](solusi/latihan-2/README.md)

### Latihan 3 · [Menengah] Flyway V1/V2 dan repeatable seed

Bangun tabel `atm_cards` melalui `V1__create_atm_cards.sql`, tambahkan kolom `daily_atm_limit NUMERIC(19, 2) NOT NULL DEFAULT 10000000.00 CHECK (daily_atm_limit >= 0)` melalui `V2__add_daily_atm_limit.sql`, lalu buat `R__seed_atm_cards.sql`.

*Kriteria selesai:* `flyway_schema_history` mencatat versi `1`, versi `2`, dan satu baris repeatable (version `NULL`), semuanya sukses; mengeksekusi isi script seed sekali lagi tidak menggandakan maupun menimpa baris yang sudah diubah; `ddl-auto: validate` lulus; dan `daily_atm_limit` negatif ditolak database.

[Lihat solusi latihan 3](solusi/latihan-3/README.md)

### Latihan 4 · [Tantangan] Persistence context, dirty checking, dan REST

Bangun endpoint `POST /api/v1/goals`, `GET /api/v1/goals/{accountNumber}`, dan `PATCH /api/v1/goals/{accountNumber}/auto-debit`, lalu buktikan:

1. Dengan `@DataJpaTest` dan `TestEntityManager`: perubahan pada entity Managed tersimpan saat `flush()` tanpa `save()`, sedangkan perubahan pada entity Detached diabaikan sampai `merge()`.
2. Dengan `MockMvc`: `POST` duplikat mengembalikan `409`, nomor tak dikenal `404`, keduanya berbentuk `application/problem+json`; hasil `PATCH` terbaca lewat `GET` berikutnya.
3. Nomor rekening berspasi, nominal yang tidak muat di kolom, dan `Accept: application/xml` ditolak tanpa menambah baris.

*Kriteria selesai:* lima test lulus terhadap PostgreSQL 19 dengan `open-in-view: false`, dan response memakai record DTO, bukan entity.

[Lihat solusi latihan 4](solusi/latihan-4/README.md)

## Ringkasan

- JPA adalah kontrak, Hibernate implementasinya, Spring Data JPA pembuat repository, dan HikariCP pengelola koneksi.
- `SEQUENCE` dan UUID v7 memungkinkan batching, tetapi batching tetap harus diaktifkan. UUID v7 membocorkan waktu pembuatan.
- Uang disimpan sebagai `BigDecimal` (`NUMERIC(19, 2)`), waktu sebagai `Instant` (`TIMESTAMPTZ`).
- Dirty checking mengirim seluruh kolom updatable. Tanpa locking, perubahan transaksi lain bisa tertimpa.
- Pakai projection untuk daftar, `open-in-view: false`, dan `clearAutomatically = true` pada `@Modifying`.
- Flyway memiliki schema, Hibernate hanya memvalidasi. Seed development dipisahkan dan harus aman dijalankan ulang.
- Migration transaksional yang gagal di-rollback sendiri. Yang tidak transaksional perlu dibereskan manual, lalu `repair`.
- Aplikasi dan migration memakai akun database berbeda.
- Tolak input yang tidak muat di kolom sebelum transaksi, karena kegagalan sesudah commit menyesatkan client.

## Referensi resmi

- Jakarta Persistence 3.2 Specification — [jakarta.ee/specifications/persistence/3.2](https://jakarta.ee/specifications/persistence/3.2/)
- Hibernate ORM 7 User Guide — [docs.hibernate.org/orm/7.4/userguide/html_single](https://docs.hibernate.org/orm/7.4/userguide/html_single/Hibernate_User_Guide.html)
- Spring Data JPA Reference — [docs.spring.io/spring-data/jpa/reference](https://docs.spring.io/spring-data/jpa/reference/)
- Spring Boot Reference: SQL databases (data access) — [docs.spring.io/spring-boot/reference/data/sql.html](https://docs.spring.io/spring-boot/reference/data/sql.html)
- Spring Boot How-to: Database initialization (Flyway) — [docs.spring.io/spring-boot/how-to/data-initialization.html](https://docs.spring.io/spring-boot/how-to/data-initialization.html)
- Spring Framework: `ProblemDetail` dan error response — [docs.spring.io/spring-framework/reference/web/webmvc/mvc-ann-rest-exceptions.html](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-ann-rest-exceptions.html)
- Flyway Documentation — [documentation.red-gate.com/fd](https://documentation.red-gate.com/fd)
- Flyway: migration transaction handling — [documentation.red-gate.com/fd/migration-transaction-handling-273973399.html](https://documentation.red-gate.com/fd/migration-transaction-handling-273973399.html)
- Flyway: `repair` — [documentation.red-gate.com/fd/repair-277578892.html](https://documentation.red-gate.com/fd/repair-277578892.html)
- Flyway: PostgreSQL transactional lock — [documentation.red-gate.com/fd/flyway-postgresql-transactional-lock-setting-277579114.html](https://documentation.red-gate.com/fd/flyway-postgresql-transactional-lock-setting-277579114.html)
- PostgreSQL: `CREATE INDEX` (building indexes concurrently) — [postgresql.org/docs/current/sql-createindex.html](https://www.postgresql.org/docs/current/sql-createindex.html)
- PostgreSQL: `ALTER DEFAULT PRIVILEGES` — [postgresql.org/docs/current/sql-alterdefaultprivileges.html](https://www.postgresql.org/docs/current/sql-alterdefaultprivileges.html)
- PostgreSQL Data Types — [postgresql.org/docs/current/datatype.html](https://www.postgresql.org/docs/current/datatype.html)

## Checkpoint capstone

Terapkan modul ini ke [capstone Mini Core Banking](../../capstone-core-banking/README.md), milestone M1:

- [ ] Schema dibuat lewat Flyway (`V1__init.sql` dan seterusnya) dengan `ddl-auto: validate`, dan `R__seed_dev.sql` hanya aktif di profile `dev`.
- [ ] Ada test yang membuktikan konfigurasi default tidak memuat seed.
- [ ] Primary key teknis memakai UUID v7, uang `NUMERIC(19, 2)`, dan waktu sistem `Instant` / `TIMESTAMPTZ`.
- [ ] `open-in-view: false`, dan query daftar memakai DTO projection.
- [ ] Nominal dan nomor rekening divalidasi sebelum transaksi; nominal berdesimal tiga ditolak `400`.
- [ ] `23505` diterjemahkan ke `409` dan `23503` ke `422` dalam bentuk `ProblemDetail`.

Jangan menyalin model contoh apa adanya, karena spesifikasi capstone berbeda:

| Di modul ini | Di capstone |
|---|---|
| Status `ACTIVE`, `FROZEN`, `CLOSED` | `ACTIVE`, `BLOCKED`, `DORMANT`, `CLOSED` |
| Enum `product_type` berisi `GIRO` dan `DEPOSIT` | Tabel produk dengan FK `product_code`; hanya tabungan |
| Kolom `balance` | `ledger_balance` dan `hold_amount` |
| Cabang `JKT-01`, `MKS-01` | `901`, `902`, `903` |
| Nomor rekening 6–20 digit | 10 digit dengan check digit Luhn (`BR-36`) |
| `nik` tersimpan polos | Dienkripsi dengan blind index (dikerjakan di M2) |

[Modul 24](../24-data-access-relasi-dan-performa-query/README.md) melanjutkan dengan pemodelan relasi antar-entity (`@ManyToOne`, `FetchType.LAZY`) dan penghindaran problem [query N+1](../../../05-lampiran/glosarium.md#n-plus-1).

---

← [22 · Request pipeline & cross-cutting concerns](../22-request-pipeline-dan-cross-cutting-concerns/README.md) · [Bagian II](../README.md) · [Silabus](../../../SILABUS.md) · [24 · Data access 2: relasi & performa query](../24-data-access-relasi-dan-performa-query/README.md) →
