<!-- status:draft -->
# Modul 24 · Data access 2: relasi & performa query

> **Track:** Spring Boot (Java) · **Bagian II:** Fondasi framework · **Level:** Menengah · **Estimasi:** ±6 jam
>
> **Prasyarat:** [Modul 23 · Data access 1: ORM & migrations](../23-data-access-orm-dan-migrations/README.md), JDK 25, container PostgreSQL di [`infra/`](../../../infra/README.md)

Di modul 23, `bank-data` baru menampung tabel datar `branches`, `customers`, dan `accounts`. Begitu sistem perbankan ini mencatat kontak nasabah, layanan digital, dan mutasi rekening jutaan baris, pertanyaan performa dan konsistensi model langsung muncul ke permukaan: mengapa `@ManyToOne` diam-diam menembakkan [N+1 query](../../../05-lampiran/glosarium.md#n-plus-1) pada JPQL, mengapa fetch join koleksi membuat pagination lari ke memori JVM, dan kapan harus turun dari JPA ke [`JdbcClient`](../../../05-lampiran/glosarium.md#jdbcclient). Modul ini membahas pemetaan relasi `@OneToMany`, `@ManyToOne`, dan `@ManyToMany` di [Hibernate](../../../05-lampiran/glosarium.md#hibernate) 7.4, pengelolaan [Open Session in View](../../../05-lampiran/glosarium.md#open-session-in-view), strategi anti-N+1 ([fetch join](../../../05-lampiran/glosarium.md#fetch-join), [`@EntityGraph`](../../../05-lampiran/glosarium.md#entity-graph), `@BatchSize`), projection interface vs record DTO, SQL native aman dengan `JdbcClient`, serta pembuktian index lewat [`EXPLAIN ANALYZE`](../../../05-lampiran/glosarium.md#explain-analyze) PostgreSQL 19.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Memodelkan `@ManyToOne`, `@OneToMany` (`mappedBy`, `cascade = ALL`, `orphanRemoval`), dan `@ManyToMany` (`Set` vs `List`) serta menjelaskan peran proxy dan `getReferenceById` tanpa `SELECT` tambahan.
2. Membuktikan perbedaan fetch default JPA (`EAGER` vs `LAZY`) dan risiko [Open Session in View](../../../05-lampiran/glosarium.md#open-session-in-view) yang menyembunyikan query di layer controller.
3. Menyelesaikan [N+1 query](../../../05-lampiran/glosarium.md#n-plus-1) secara tepat menggunakan `JOIN FETCH`, `@EntityGraph`, `@BatchSize`, serta pola dua query untuk menghindari `MultipleBagFetchException` dan cartesian duplication.
4. Mengenali perilaku pagination di atas collection fetch pada Hibernate 7.4 (subquery SQL, `fail_on_pagination_over_collection_fetch`, dan jebakan filter `WHERE` pada alias koleksi yang di-fetch).
5. Memilih interface projection tertutup vs DTO record constructor expression vs `JdbcClient` untuk laporan agregat, sambil menjaga keamanan [SQL injection](../../../05-lampiran/glosarium.md#sql-injection) pada klausa `ORDER BY`.
6. Merancang index [foreign key](../../../05-lampiran/glosarium.md#foreign-key) maupun [composite index](../../../05-lampiran/glosarium.md#composite-index) dengan [tie-breaker](../../../05-lampiran/glosarium.md#tie-breaker), membuatnya tanpa lock penulisan via [`CREATE INDEX CONCURRENTLY`](../../../05-lampiran/glosarium.md#concurrent-index), dan membuktikan efeknya pada `EXPLAIN (ANALYZE, BUFFERS)`.

## Konsep

### Masalah yang diselesaikan

Sistem `bank-data` menghadapi empat masalah data access yang klasik saat berevolusi dari tabel tunggal ke model relasional penuh:

1. **Relasi dengan kardinalitas timpang:** satu nasabah punya beberapa rekening (`1–5`) dan kontak (`1–3`), tetapi satu rekening bisa mengumpulkan jutaan mutasi `account_entries`. Memasang `@OneToMany` dari `Account` ke `AccountEntry` membuat pemanggilan `account.getEntries()` memicu pemuatan seluruh riwayat mutasi ke memori JVM.
2. **N+1 dan over-fetching tersembunyi:** di JPA, default `@ManyToOne` adalah `EAGER`. Banyak developer mengira query JPQL daftar rekening akan otomatis mengambil nasabah dalam satu `JOIN`. Nyatanya Hibernate tetap menjalankan `1` query daftar rekening lalu `N` query nasabah satu per satu — bahkan meski field `customer` tidak pernah dibaca!
3. **Laporan kompleks dan celah `ORDER BY`:** query laporan aktivitas cabang memakai agregat kondisional (`FILTER (WHERE ...)`), window function `SUM(...) OVER ()` sebelum `LIMIT`, dan urutan dinamis dari client. `ORDER BY` tidak bisa diikat lewat bind parameter JDBC biasa — menggabungkan input mentah memicu blind SQL injection yang membocorkan kolom rahasia seperti `nik`.
4. **Foreign key tanpa index otomatis di PostgreSQL:** `account_entries(account_id)` tidak otomatis ter-index saat constraint `REFERENCES` dibuat. Membaca mutasi terbaru satu rekening dari 200.000 baris memaksa PostgreSQL melakukan `Seq Scan` + `Sort`.

Seluruh pembuktian di modul ini diotomatiskan di integration test (`SqlRecorder` berbasis `StatementInspector` Hibernate + PostgreSQL 19 sungguhan).

### Relasi `@OneToMany`, `@ManyToOne`, `@ManyToMany`, dan proxy

Pada JPA, **sisi pemilik (owning side)** adalah entity yang tabelnya memegang kolom foreign key. Perubahan relasi di database hanya dilihat Hibernate dari sisi pemilik:

- **`Account` → `Customer` & `Branch` (`@ManyToOne`):** sisi pemilik ada di `Account` (`customer_id`, `branch_id`), ditulis eksplisit dengan `fetch = FetchType.LAZY, optional = false`.
- **`Customer.accounts` (`@OneToMany(mappedBy = "customer")`):** sisi cermin (inverse). Menambahkan `Account` ke `customer.getAccounts()` tanpa mengisi `account.setCustomer(...)` **tidak menulis UPDATE** apa pun ke database.
- **`Customer.contacts` (`@OneToMany(..., cascade = CascadeType.ALL, orphanRemoval = true)`):** kontak tidak punya siklus hidup terpisah dari nasabah; helper `addContact` dan `removeContact` menjaga sinkronisasi kedua sisi sekaligus. Saat kontak dilepas dari list lalu transaksi di-flush, Hibernate mengirim `DELETE`.
- **`Account.services` (`@ManyToMany` memakai `Set<DigitalService>`):** memetakan tabel perantara `account_services (account_id, service_code)`. Kenapa wajib memakai `Set` dan **bukan `List`**? `MappingPitfallTest` membuktikan bahwa pada `@ManyToMany` bertipe `List`, menghapus satu elemen membuat Hibernate menjalankan `DELETE FROM ... WHERE account_id = ?` (menghapus semua baris!) lalu menyisipkan ulang elemen sisanya satu per satu. Dengan `Set` (`HashSet`), Hibernate hanya menghapus satu baris yang dicabut.
- **Tidak ada `@OneToMany` ke `AccountEntry`:** mutasi tumbuh tanpa batas, sehingga `AccountEntry` (`@Immutable`) hanya memiliki `@ManyToOne(fetch = LAZY)` satu arah ke `Account` dan selalu dibaca via query terpaginasi.

```mermaid
flowchart LR
    B["branches (PK Long)"] -->|"1-N @ManyToOne LAZY"| A["accounts (PK UUID v7)"]
    C["customers (PK UUID v7)"] -->|"1-N inverse mappedBy"| A
    C -->|"1-N cascade + orphanRemoval"| CC["customer_contacts"]
    A <-->|"M-N @ManyToMany Set + @BatchSize(50)"| DS["digital_services (@Immutable)"]
    E["account_entries (@Immutable)"] -->|"N-1 @ManyToOne LAZY (tanpa @OneToMany)"| A
```

```java
// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/domain/Account.java
    // Default @ManyToOne adalah EAGER, jadi LAZY harus ditulis.
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "customer_id", nullable = false)
    private Customer customer;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "branch_id", nullable = false)
    private Branch branch;

    // Sisi pemilik: hanya perubahan pada Set ini yang ditulis ke account_services.
    @ManyToMany
    @JoinTable(
            name = "account_services",
            joinColumns = @JoinColumn(name = "account_id"),
            inverseJoinColumns = @JoinColumn(name = "service_code"))
    @BatchSize(size = 50)
    private Set<DigitalService> services = new HashSet<>();
```

Dua detail proxy ByteBuddy di Hibernate 7.4 penting saat bekerja dengan relasi `LAZY`:

1. **`getReferenceById(id)` & `.getId()` tanpa `SELECT`:** saat `AccountService.openAccount` membuat rekening baru, ia memanggil `customerRepository.getReferenceById(request.customerId())` dan `branchRepository.getReferenceById(...)`. Hibernate membuat proxy kosong yang hanya memuat ID, sehingga `INSERT INTO accounts` berjalan dengan **1 statement** tanpa membaca tabel induk terlebih dulu (bila ID induk tak ada, PostgreSQL menolak FK constraint SQLState `23503`). Demikian pula memanggil `account.getCustomer().getId()` pada proxy `LAZY` membaca ID yang sudah ada di proxy tanpa menembakkan `SELECT` ke `customers`.
2. **`Hibernate.getClassLazy(o)` pada `equals()` di Hibernate 7.4:** pada entity ber-ID surrogate (`Account`, `Branch`, `Customer`, `CustomerContact`, `AccountEntry`), method `equals()` memakai `Hibernate.getClassLazy(this) != Hibernate.getClassLazy(o)`. Berbeda dari `Hibernate.getClass(o)` (yang di Hibernate 7 langsung menginisialisasi proxy yang belum dimuat dan bisa melempar `LazyInitializationException` di luar sesi), `getClassLazy` memeriksa tipe asli proxy tanpa menyentuh database. Sedangkan pada entity reference natural key `DigitalService` (`@Id String code`), `hashCode()` berbasis `Objects.hashCode(getCode())` yang selalu konstan sebelum maupun sesudah persist.

### Fetch type `LAZY` / `EAGER` dan Open Session in View

`RelationshipMappingTest` menginspeksi metadata `@ManyToOne`, `@OneToOne`, `@OneToMany`, dan `@ManyToMany` lewat reflection untuk membuktikan aturan spesifikasi JPA:

| Anotasi relasi | Default JPA | Pilihan di `bank-data` | Perilaku di JPQL / Query method |
|---|---|---|---|
| `@ManyToOne` | `EAGER` | Eksplisit `LAZY` | Jika dibiarkan `EAGER`, `SELECT a FROM Entity a` tetap menembakkan `1 + N` query saat memuat hasil |
| `@OneToOne` | `EAGER` | Eksplisit `LAZY` | Sama seperti `@ManyToOne` |
| `@OneToMany` | `LAZY` | `LAZY` | Proxy koleksi tidak di-load sebelum disentuh di dalam persistence context aktif |
| `@ManyToMany` | `LAZY` | `LAZY` + `@BatchSize(50)` | Dimuat bertahap per batch ukuran 50 jika diakses di transaksi |

Banyak developer mengandalkan `EAGER` supaya tidak pernah terkena `LazyInitializationException`. `MappingPitfallTest` membongkar dua sisi jebakan ini: ketika `em.find(EagerAccount.class, id)` dipanggil untuk satu ID, Hibernate memang bisa memakai `LEFT JOIN`; tetapi ketika menjalankan JPQL `SELECT a FROM EagerAccount a`, Hibernate mengabaikan optimasi join tersebut dan menembakkan **1 + 5 query** walaupun field relasinya tidak disentuh! Solusi yang benar bukanlah `EAGER`, melainkan membiarkan seluruh asosiasi **`LAZY`** lalu meminta relasi secara spesifik pada query yang membutuhkannya.

Di sisi web, Spring Boot secara default mengaktifkan **[Open Session in View](../../../05-lampiran/glosarium.md#open-session-in-view) (`spring.jpa.open-in-view=true`)**, sambil mencetak peringatan di log startup. Mengapa modul ini mematikannya (`open-in-view: false` di `application.yml`)?

- `OpenInViewOnTest` membuktikan bahwa saat `open-in-view: true`, sebuah controller (`LazyProbeController`) yang membaca `account.getCustomer().getFullName()` di luar service tetap sukses `200 OK`, sambil diam-diam menyisipkan **query `SELECT` tersembunyi** setelah transaksi service berakhir, menahan koneksi HikariCP tetap terbuka selama serialisasi JSON berlangsung.
- `OpenInViewOffTest` membuktikan bahwa dengan `open-in-view: false`, kelalaian tersebut langsung gagal keras lewat `LazyInitializationException` saat testing, memaksa `BankingQueryService` memetakan DTO seluruhnya di dalam `@Transactional(readOnly = true)` yang terukur jumlah query-nya.

### N+1 dan solusinya: fetch join, `@EntityGraph`, dan `@BatchSize`

Ketika `BankingQueryService.listActiveAccounts` menampilkan halaman rekening cabang beserta nama nasabah dan daftar kode layanan digital, atau saat `CustomerController` mengambil profil nasabah beserta rekening dan kontaknya, `FetchStrategyTest` menguji empat teknik pengendalian query:

1. **[Fetch join](../../../05-lampiran/glosarium.md#fetch-join) (`JOIN FETCH`)**: menulis `SELECT a FROM Account a JOIN FETCH a.customer` di `@Query` memaksa Hibernate mengirim 1 statement SQL dengan `JOIN` — tepat untuk relasi `@ManyToOne` yang tidak menggandakan baris.
2. **[`@EntityGraph`](../../../05-lampiran/glosarium.md#entity-graph)**: menempelkan `@EntityGraph(attributePaths = "customer")` pada derived query Spring Data JPA (`findWithCustomerByBranchIdOrderByAccountNumber`) menghasilkan 1 query `LEFT JOIN` yang identik tanpa perlu menulis string JPQL manual.
3. **`@BatchSize(size = 50)` / `hibernate.default_batch_fetch_size`**: sangat efektif untuk koleksi saat melakukan pagination. Untuk halaman rekening cabang (`findPageByBranch`), `@ManyToOne customer` diambil lewat `JOIN FETCH` (tidak menggandakan baris `Account`), sedangkan `@ManyToMany services` memakai `@BatchSize(size = 50)`. `BankingQueryService.listActiveAccounts` mengirim tepat **4 query tetap** untuk ukuran halaman 5 maupun 25 (1 cek cabang, 1 halaman `accounts + customers`, 1 `COUNT`, 1 query `= any (?)` untuk seluruh `services` di halaman tersebut). `BatchFetchSizeTest` membuktikan cara kerja batch global `default_batch_fetch_size=4`: 10 induk berubah dari 11 query menjadi `1 + ceil(10 / 4) = 4` query.
4. **Pola dua query untuk menghindari `MultipleBagFetchException`:** mengambil dua koleksi bertipe `List` (`accounts` dan `contacts`) dengan dua `JOIN FETCH` dalam satu query langsung dilempar `MultipleBagFetchException` oleh Hibernate (karena `List` membolehkan duplikat yang rusak bila dikalikan silang). Mengganti satu sisi ke `Set` pun tidak menyelamatkan: `satuListBersamaSatuSetLolosTetapiIsiListTergandakan` membuktikan Hibernate meloloskan query-nya sambil mendiamkan **cartesian product**, sehingga 2 kontak × 2 layanan membuat `customer.getContacts().size()` menjadi **4 alih-alih 2**! Solusinya adalah pola dua query di `BankingQueryService.customerDetail` dalam satu transaksi: query 1 memuat nasabah beserta `accounts` (`@EntityGraph`), lalu query 2 memanggil `customerRepository.fetchContacts(id)` (`LEFT JOIN FETCH c.contacts`) yang otomatis mengisi koleksi `contacts` ke object `Customer` yang sama di dalam persistence context!

```java
// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/service/BankingQueryService.java
    public CustomerDetailResponse customerDetail(String cifNumber) {
        Customer customer = customerRepository.findWithAccountsByCifNumber(cifNumber)
                .orElseThrow(() -> new CustomerNotFoundException(cifNumber));
        // Mengisi contacts pada instance yang sama di persistence context.
        customerRepository.fetchContacts(customer.getId());
        return CustomerDetailResponse.from(customer);
    }
```

#### Perilaku penting pagination koleksi pada Hibernate 7.4

Secara tradisional, melakukan `JOIN FETCH` terhadap relasi koleksi (`@OneToMany`/`@ManyToMany`) bersama `Pageable` memaksa Hibernate membaca seluruh hasil `JOIN` lalu memotong `LIMIT`/`OFFSET` di memori JVM (`HHH90003004: firstResult/maxResults specified with collection fetch`). Di `application.yml`, modul ini menyalakan `hibernate.query.fail_on_pagination_over_collection_fetch: true` sebagai pagar pengaman keras.

Menariknya, `FetchStrategyTest` mencatat tiga detail aktual perilaku **Hibernate 7.4.15.Final**:

- Ketika Anda menulis `LEFT JOIN FETCH a.services` lalu memaginasi dan mengurutkan berdasarkan kolom entity induk (`ORDER BY a.accountNumber`), Hibernate 7.4 tidak lagi memotong di memori, melainkan otomatis membungkus pagination induk ke dalam **subquery** (`from (select ... offset ? rows fetch first ? rows only)`), lalu men-join koleksi `services` pada baris halaman itu saja.
- Begitu `ORDER BY` menyentuh kolom koleksi (`ORDER BY k.value`) dengan `setMaxResults(2)`, subquery halaman tidak lagi valid secara relasional, sehingga `fail_on_pagination_over_collection_fetch: true` **menolak keras** dengan `HibernateException`.
- Jebakan halus di Hibernate 7.4.15: menyaring koleksi yang di-`LEFT JOIN FETCH` langsung pada alias koleksi (`LEFT JOIN FETCH c.contacts k WHERE k.value LIKE ... ORDER BY c.cifNumber`) bersama `setMaxResults(2)` menerjemahkan subquery dengan referensi alias yang hilang (`SQLGrammarException: missing FROM-clause entry`), sekaligus berisiko memotong daftar kontak milik nasabah lain. Perbaikannya yang aman adalah memindahkan kondisi ke predikat **`WHERE EXISTS (...)`**:

```java
// File: kode/bank-data/src/test/java/com/example/belajar/bankdata/FetchStrategyTest.java
            List<Customer> result = entityManager
                    .createQuery("""
                            SELECT c FROM Customer c LEFT JOIN FETCH c.contacts
                            WHERE EXISTS (SELECT 1 FROM CustomerContact k
                                          WHERE k.customer = c AND k.value LIKE '%@example.com')
                            ORDER BY c.cifNumber
                            """, Customer.class)
                    .setMaxResults(2)
                    .getResultList();
```

> [!WARNING]
> **Jebakan:** jangan mengganti dua koleksi `List` menjadi satu `List` dan satu `Set` hanya untuk lolos dari `MultipleBagFetchException`. Seperti terukur pada `FetchStrategyTest`, Hibernate meloloskan query-nya tanpa error tetapi tetap menghasilkan perkalian silang baris (`2 layanan × 2 kontak = 4 elemen di List`), sehingga koleksi `List` diam-diam berisi duplikat. Pecah ke pola dua query atau gunakan `@BatchSize`.

### Projection: interface vs record DTO

Ketika endpoint hanya butuh beberapa kolom tanpa niat memodifikasi entity, memuat entity penuh tetap memboroskan I/O database (memuat kolom sensitif `nik`, `kyc_status`, dll.) dan membebani snapshot dirty checking di persistence context. Spring Data JPA memberi dua pola projection tertutup yang benar-benar memangkas kolom `SELECT`:

1. **Closed interface projection (`CustomerNameView`):** cocok untuk derived query sederhana tanpa JPQL manual. Interface hanya berisi getter persis (`getCifNumber()`, `getFullName()`), sehingga SQL hanya memilih `cif_number` dan `full_name` tanpa `nik` maupun `kyc_status`.
2. **Record DTO lewat constructor expression JPQL (`EntryView`):** cocok ketika Anda membutuhkan pagination, agregasi, atau filter kompleks dan menginginkan tipe record Java immutable tanpa proxy dinamis di memori:

```java
// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/repository/AccountEntryRepository.java
    // Record projection: lima kolom, tanpa entity di persistence context.
    // id ikut di ORDER BY agar urutan antarhalaman tetap pasti saat posted_at sama.
    @Query(value = """
            SELECT new com.example.belajar.bankdata.repository.EntryView(
                e.postedAt, e.direction, e.amount, e.description, e.referenceNumber)
            FROM AccountEntry e
            WHERE e.account.id = :accountId AND e.postedAt >= :from AND e.postedAt < :to
            ORDER BY e.postedAt DESC, e.id DESC
            """,
            countQuery = """
            SELECT COUNT(e) FROM AccountEntry e
            WHERE e.account.id = :accountId AND e.postedAt >= :from AND e.postedAt < :to
            """)
    Page<EntryView> findHistory(
            @Param("accountId") UUID accountId,
            @Param("from") Instant from,
            @Param("to") Instant to,
            Pageable pageable);
```

Berhati-hatilah dengan dua jenis projection di `MappingPitfallTest` yang tampak hemat di luar tetapi tetap membaca seluruh kolom tabel:

- **Nested interface projection** (interface mengembalikan sub-interface untuk relasi `@ManyToOne`): di Hibernate 7.4, kolom seluruh entity induk maupun relasi ikut ter-SELECT (`nik` dan `kyc_status` ikut terbaca dari `customers`). Gunakan record constructor expression atau interface datar (`c.cifNumber`, `a.accountNumber`) jika ingin kontrol kolom mutlak.
- **Open projection dengan SpEL (`@Value("#{target.accountNumber + ...}")`):** karena Spring Data tidak tahu properti `target` mana yang dipakai ekspresi SpEL sebelum runtime, ia memuat seluruh kolom `Account` ke memori.

### `JdbcClient` untuk query kompleks

Spring Framework 6.1+ menghadirkan [`JdbcClient`](../../../05-lampiran/glosarium.md#jdbcclient) sebagai API SQL fluent di atas `NamedParameterJdbcTemplate`. Pada `BranchActivityQuery`, laporan aktivitas cabang memadukan `FILTER (WHERE direction = ...)`, agregasi `COALESCE`, dan window function `SUM(COUNT(e.id)) OVER () AS branch_entry_count` yang dihitung **sebelum `LIMIT`**, lalu dipetakan otomatis ke Java record `BranchActivityRow` lewat `.query(BranchActivityRow.class)`:

```java
// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/repository/BranchActivityQuery.java
    private static final String SQL = """
            SELECT a.account_number,
                   c.full_name AS customer_name,
                   COUNT(e.id) AS entry_count,
                   COALESCE(SUM(e.amount) FILTER (WHERE e.direction = 'CREDIT'), 0.00) AS total_credit,
                   COALESCE(SUM(e.amount) FILTER (WHERE e.direction = 'DEBIT'), 0.00) AS total_debit,
                   SUM(COUNT(e.id)) OVER () AS branch_entry_count
            FROM accounts a
            JOIN customers c ON c.id = a.customer_id
            LEFT JOIN account_entries e
                   ON e.account_id = a.id AND e.posted_at >= :from AND e.posted_at < :to
            WHERE a.branch_id = :branchId
            GROUP BY a.id, a.account_number, c.full_name
            ORDER BY %s %s, a.account_number
            LIMIT :limit
            """;
```

Saat bekerja dengan `JdbcClient` berdampingan bersama JPA, ada tiga detail penting yang diuji langsung di `JdbcClientQueryTest`:

1. **Allow-list untuk `ORDER BY` dinamis:** nilai parameter JDBC (`.param("sort", "account_number")`) dikirim sebagai literal konstanta, sehingga `ORDER BY :sort` hanya mengurutkan string konstanta, bukan nama kolom (`parameterBernamaDiOrderByHanyaMengurutkanMenurutKonstanta`). Memasang string dari client ke `ORDER BY` berisiko fatal: `menyambungInputKeOrderByMembocorkanDataLain` menunjukkan blind oracle yang menyimpulkan digit pertama `NIK` nasabah (`'3'` vs `'9'`) lewat urutan rekening! Karena itu `ReportSort` dan `SortDirection` memetakan key API (`accountNumber`, `totalDebit`, `asc`, `desc`) ke konstanta enum tepercaya sebelum `.formatted(...)` dipanggil.
2. **Konversi `Instant` ke `OffsetDateTime` UTC untuk pgjdbc:** driver JDBC PostgreSQL menolak objek `java.time.Instant` mentah pada `.param(...)` (`DataAccessException`). Selalu konversi `from.atOffset(ZoneOffset.UTC)`. (Selain itu, karena `JdbcClient` tidak membaca properti `hibernate.default_schema`, nama tabel di SQL harus tanpa prefix agar mengikuti `currentSchema` koneksi atau `search_path`.)
3. **Dirty entity di memori belum terlihat sebelum `flush()`:** `JdbcClient` mengirim SQL langsung ke database, sedangkan JPA sering menunda `UPDATE` dari dirty checking sampai transaksi commit atau `flush()`. `jdbcClientTidakMelihatPerubahanEntityYangBelumDiFlush` membuktikan `JdbcClient` tetap membaca limit lama `25000000.00` sampai `entityManager.flush()` dipanggil (AutoFlush berlaku otomatis pada query JPQL, tetapi **tidak** otomatis saat memanggil `JdbcClient` mentah).

> [!CAUTION]
> **Keamanan:** penyisipan `ORDER BY %s %s` adalah satu-satunya kondisi di mana penyisipan teks SQL diterima, dan **hanya boleh** menerima nilai konstan dari enum/allow-list tervalidasi. Nilai filter (`branchId`, `from`, `to`, `limit`) tetap wajib lewat [parameterized query](../../../05-lampiran/glosarium.md#parameterized-query) `.param(...)`.

### Index dan `EXPLAIN (ANALYZE, BUFFERS)`

PostgreSQL tidak otomatis membuat index untuk kolom foreign key. Script `kode/operasional/fk-tanpa-index.sql` memanfaatkan view katalog `pg_constraint` dan `pg_index` untuk mendeteksi foreign key satu kolom yang kolomnya belum menjadi kolom paling kiri (`indkey[0]`) dari index valid non-parsial (`indisvalid AND indpred IS NULL`).

Mengukur performa di 200.000 baris mutasi lewat `kode/operasional/explain-mutasi.sql`:

```sql
-- File: kode/operasional/explain-mutasi.sql
-- Query halaman pertama endpoint mutasi, untuk satu rekening muatan.
EXPLAIN (ANALYZE, BUFFERS)
SELECT posted_at, direction, amount, description, reference_number
FROM account_entries
WHERE account_id = md5('load-account-1')::uuid
  AND posted_at >= TIMESTAMPTZ '2025-01-01T00:00:00Z'
  AND posted_at < TIMESTAMPTZ '2027-01-01T00:00:00Z'
ORDER BY posted_at DESC, id DESC
FETCH FIRST 20 ROWS ONLY;
```

Perhatikan keselarasan empat hal berikut agar PostgreSQL menggunakan index dengan optimal:

1. **Rentang zona waktu yang [SARGable](../../../05-lampiran/glosarium.md#sargable):** `DateRange.startInstant(zone)` dan `endExclusiveInstant(zone)` mengonversi tanggal lokal cabang (`Asia/Jakarta`, `Asia/Makassar`, `Asia/Jayapura`) ke rentang UTC `[from, to)` agar kolom `posted_at` tetap murni di sisi kiri operator.
2. **[Composite index](../../../05-lampiran/glosarium.md#composite-index) dengan [tie-breaker](../../../05-lampiran/glosarium.md#tie-breaker) `id DESC`:** `V4__index_account_entries.sql` mendefinisikan index pada `(account_id, posted_at DESC, id DESC)`. Karena kunci paling kiri adalah kesamaan (`account_id = ...`), kolom berikutnya rentang + urutan (`posted_at DESC`), dan penentu seri (`id DESC`) cocok persis dengan `ORDER BY posted_at DESC, id DESC`, PostgreSQL langsung melompat ke halaman pertama lalu berhenti sesudah 20 baris (`Index Scan`, `Index Searches: 1` di PostgreSQL 18/19, nol `Sort`, nol `Seq Scan`).
3. **[`CREATE INDEX CONCURRENTLY`](../../../05-lampiran/glosarium.md#concurrent-index) dan Flyway `transactional-lock: false`:** `CREATE INDEX` biasa di PostgreSQL menahan lock penulisan selama pembuatan index. Untuk tabel besar yang aktif melayani nasabah, selalu pakai `CREATE INDEX CONCURRENTLY`, yang tidak boleh berada dalam transaksi — itulah sebabnya file migrasi `V4` hanya berisi statement non-transaksional `DROP INDEX CONCURRENTLY IF EXISTS ...` + `CREATE INDEX CONCURRENTLY ...` dan `application.yml` menyetel `spring.flyway.postgresql.transactional-lock: false`. Satu pelajaran operasional penting: pisahkan **satu `CREATE INDEX CONCURRENTLY` per file migrasi**; bila dua index digabung dan yang kedua gagal, me-retry migrasi setelah `flyway repair` akan menjatuhkan dan membangun ulang index pertama yang sudah valid.

> [!IMPORTANT]
> **Di production:** bila migrasi `CREATE INDEX CONCURRENTLY` gagal di tengah jalan (misalnya timeout atau terputus), PostgreSQL meninggalkan index berstatus `INVALID` yang membebani penulisan tanpa pernah dipakai untuk membaca. Itu sebabnya `V4` diawali `DROP INDEX CONCURRENTLY IF EXISTS ...` agar migrasi aman diulang setelah `flyway repair`, dan `Latihan4IndexTest` memeriksa `indisvalid = true` di `pg_index`.

## Praktik

Project `kode/bank-data/` menerapkan seluruh topik di atas menggunakan Spring Boot 4.2.0, Java 25, Flyway 12.11.0, Hibernate 7.4.15.Final, dan PostgreSQL 19 dari `infra/`.

### Langkah 1 · Nyalakan PostgreSQL dari `infra/`

Dari folder `infra/` di root repository:

```powershell
docker compose --profile postgres up -d
docker compose --profile postgres ps
```

Pastikan Java 25 aktif di terminal (`java -version`).

### Langkah 2 · Jalankan aplikasi dengan profile `dev`

Salin contoh konfigurasi dev (yang ter-ignore oleh Git dan mengatur `schema=m24_bank_data` beserta seed data) lalu isi `$env:DB_PASSWORD` dengan password PostgreSQL lokal Anda dari [`infra/.env.example`](../../../infra/.env.example):

```powershell
Set-Location kode\bank-data
Copy-Item .\config\application-dev.yml.example .\config\application-dev.yml
$env:DB_PASSWORD = "isi-password-postgres-lokal-anda"
.\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=dev"
```

Flyway otomatis menjalankan V1–V4 ditambah `R__seed_dev_reference.sql`, serta menyalakan `show-sql` agar Anda dapat mengamati statement SQL nyata yang dikirim ke database.

### Langkah 3 · Uji seluruh endpoint di terminal lain

```powershell
Invoke-RestMethod http://localhost:8080/api/v1/customers/CIF-20260001
Invoke-RestMethod "http://localhost:8080/api/v1/branches/1/accounts?size=5"
Invoke-RestMethod "http://localhost:8080/api/v1/accounts/9010000017/entries?size=2"
Invoke-RestMethod "http://localhost:8080/api/v1/branches/1/activity-report?from=2026-01-01&to=2026-12-31&sort=totalDebit&direction=desc"
```

Amati log server saat memanggil endpoint daftar rekening cabang (`/branches/1/accounts?size=5`): pada data seed `dev` yang hanya memiliki 1 rekening aktif di cabang `1`, hanya 3 query yang berjalan (cek cabang, halaman `accounts` + `customer` via fetch join, dan batch `services` via `@BatchSize(50)`, karena Spring Data melewatkan query `COUNT` saat halaman pertama belum penuh); bila jumlah baris melebihi `size` (seperti pada skenario 30 rekening di `BankingApiTest`), query tetap konstan di angka 4. Periksa juga bahwa `/customers/CIF-20260001` tidak mengembalikan `nik`, dan `/activity-report?...&sort=nik` ditolak dengan `400 Bad Request`. Setelah selesai, hentikan server (`Ctrl+C`), hapus schema dev lewat `docker exec belajar-backend-postgres-1 psql -U postgres -d belajar -c "DROP SCHEMA IF EXISTS m24_bank_data CASCADE;"`, lalu hapus file `application-dev.yml`.

### Langkah 4 · Jalankan test suite otomatis & script verifikasi penuh

Dari folder `kode/`:

```powershell
Set-Location bank-data
.\mvnw.cmd test
Set-Location ..
pwsh -NoProfile -File .\uji.ps1
```

Script `uji.ps1` menjalankan 9 pemeriksaan menyeluruh: 50 integration test `bank-data`, smoke test JAR standalone dengan validasi `pg_index`, latihan `EXPLAIN` pada 200.000 baris lewat `psql`, 4 project solusi latihan (6+6+5+1 test), header `// File:`, dan pemeriksaan bebas BOM/NUL — dan harus diakhiri `SEMUA LULUS (9/9 pemeriksaan Modul 24 Spring Boot).`

### Langkah 5 · Simulasi manual `EXPLAIN (ANALYZE, BUFFERS)` sebelum V4

Untuk mengalami sendiri proses investigasi di `psql` seperti alur `operasional/`: buat schema sementara `latihan_explain` di database `belajar`, terapkan migrasi V1–V3 (sebelum V4), lalu muat 200.000 mutasi dari `operasional/load-explain-data.sql` (`Set-Location` di folder `kode/`):

```powershell
docker exec belajar-backend-postgres-1 psql -U postgres -d belajar -c "CREATE SCHEMA IF NOT EXISTS latihan_explain;"
$setup = "SET search_path TO latihan_explain;`n"
foreach ($f in 'V1__init_core_banking.sql', 'V2__add_account_daily_limit.sql', 'V3__relations_and_entries.sql') {
    $setup += Get-Content ".\bank-data\src\main\resources\db\migration\$f" -Raw
}
$setup += Get-Content .\operasional\load-explain-data.sql -Raw
$setup | docker exec -i belajar-backend-postgres-1 psql -U postgres -d belajar -v ON_ERROR_STOP=1
```

Sekarang jalankan dua script diagnostik `fk-tanpa-index.sql` dan `explain-mutasi.sql`:

```powershell
("SET search_path TO latihan_explain;`n" + (Get-Content .\operasional\fk-tanpa-index.sql -Raw)) | docker exec -i belajar-backend-postgres-1 psql -U postgres -d belajar
("SET search_path TO latihan_explain;`n" + (Get-Content .\operasional\explain-mutasi.sql -Raw)) | docker exec -i belajar-backend-postgres-1 psql -U postgres -d belajar
```

Anda akan melihat `account_entries | account_id` terdeteksi sebagai FK tanpa index, dan rencana eksekusi menampilkan `Seq Scan on account_entries` disertai `Sort` karena harus membaca seluruh tabel lalu mengurutkan sebelum mengambil 20 baris teratas.

### Langkah 6 · Pasang index `CONCURRENTLY` (V4), `ANALYZE`, dan ukur ulang

Terapkan `V4__index_account_entries.sql` secara non-transaksional, perbarui statistik planner lewat `ANALYZE`, lalu ukur kembali:

```powershell
("SET search_path TO latihan_explain;`n" + (Get-Content .\bank-data\src\main\resources\db\migration\V4__index_account_entries.sql -Raw) + "`nANALYZE account_entries;") | docker exec -i belajar-backend-postgres-1 psql -U postgres -d belajar -v ON_ERROR_STOP=1
("SET search_path TO latihan_explain;`n" + (Get-Content .\operasional\fk-tanpa-index.sql -Raw)) | docker exec -i belajar-backend-postgres-1 psql -U postgres -d belajar
("SET search_path TO latihan_explain;`n" + (Get-Content .\operasional\explain-mutasi.sql -Raw)) | docker exec -i belajar-backend-postgres-1 psql -U postgres -d belajar
```

Daftar FK tanpa index kini kosong (`0 rows`), dan plan langsung berubah menjadi `Index Scan using idx_account_entries_account_posted` (`Index Searches: 1`) tanpa `Seq Scan` maupun `Sort`. Hapus schema sementara saat selesai (`DROP SCHEMA IF EXISTS latihan_explain CASCADE`).

## Konvensi & best practice production

- **Eksplisit menulis `FetchType.LAZY` pada seluruh `@ManyToOne` dan `@OneToOne`:** jangan biarkan default JPA `EAGER` mengacaukan jumlah query pada JPQL dan `EntityManager`.
- **Matikan `open-in-view` (`spring.jpa.open-in-view: false`):** bentuk semua response DTO di dalam `@Transactional(readOnly = true)` agar query database selesai sebelum koneksi dilepas dan tidak ada `SELECT` tersembunyi di serializer/controller.
- **Nyalakan `hibernate.query.fail_on_pagination_over_collection_fetch: true`:** cegah query halaman yang diam-diam memuat ratusan ribu baris ke memori JVM hanya untuk di-slice.
- **Jangan pernah memakai `List` untuk `@ManyToMany` maupun dua `JOIN FETCH` pada `List` sekaligus:** gunakan `Set` agar penghapusan satu anggota tidak menghapus ulang seluruh relasi, dan pecah dua koleksi ke dua query dalam satu transaksi.
- **Pakai projection tertutup (`interface` atau record constructor) pada endpoint daftar & pencarian:** selain menghindari N+1, cara ini mencegah kolom sensitif seperti `nik` ikut tertarik ke memory.
- **Validasi parameter `ORDER BY` dinamis di `JdbcClient` via enum allow-list, dan konversi `Instant` → `OffsetDateTime` UTC:** jangan pernah menyusun teks input client langsung ke SQL, dan ingat `flush()` diperlukan bila membaca perubahan dirty tracking yang belum di-commit lewat `JdbcClient`.
- **Satu `CREATE INDEX CONCURRENTLY` per file migrasi + `DROP INDEX CONCURRENTLY IF EXISTS` di awal:** selalu nyalakan `spring.flyway.postgresql.transactional-lock: false`, dan hindari menaruh dua index `CONCURRENTLY` dalam satu file supaya retry setelah error tidak mengulang index pertama yang sudah valid.

> [!IMPORTANT]
> **Di production:** berhati-hatilah saat melihat Hibernate log atau `MultipleBagFetchException` di development — jangan mengganti koleksi ke `Set` sembarangan hanya agar error hilang, karena perkalian baris cartesian product tetap terjadi dan justru memicu duplikasi halus pada `List` pendampingnya. Gunakan pola dua query dalam transaksi atau `@BatchSize`.

## Kesalahan umum (anti-pattern)

### 1. Membiarkan `@ManyToOne` default `EAGER` dan membaca relasi tanpa fetch plan

```java
// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/repository/AccountRepository.java (salah)
// Pseudo-code, tidak untuk dijalankan
@ManyToOne(optional = false) // default: FetchType.EAGER!
private Customer customer;
```

Akibatnya: `MappingPitfallTest` membuktikan query JPQL daftar seperti `SELECT a FROM EagerAccount a` tetap mengirim `1 + N` SQL ke PostgreSQL walau `customer` tidak disentuh sama sekali. Perbaikannya adalah menetapkan `FetchType.LAZY` pada entity dan mengambil relasi secara sadar dengan `JOIN FETCH`, `@EntityGraph`, atau projection DTO:

```java
// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/repository/AccountRepository.java
    // Solusi 1: fetch join.
    @Query("""
            SELECT a FROM Account a
            JOIN FETCH a.customer
            WHERE a.branch.id = :branchId
            ORDER BY a.accountNumber
            """)
    List<Account> findByBranchFetchingCustomer(@Param("branchId") Long branchId);
```

### 2. Mengandalkan `spring.jpa.open-in-view: true` untuk serialisasi relasi lazy

```java
// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/web/BranchController.java (salah)
// Pseudo-code, tidak untuk dijalankan
@GetMapping("/probe/{accountNumber}")
public String readOutsideService(@PathVariable String accountNumber) {
    return accounts.findByAccountNumber(accountNumber).orElseThrow().getCustomer().getFullName();
}
```

Akibatnya: seperti dibuktikan `OpenInViewOnTest`, dengan OSIV aktif endpoint tampak berjalan mulus padahal menembakkan 2 query terpisah di luar batas transaksi service. Perbaikannya adalah mematikan `open-in-view: false` di `application.yml` dan merakit seluruh DTO di dalam method service `@Transactional(readOnly = true)`:

```java
// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/service/BankingQueryService.java
@Service
@Transactional(readOnly = true)
public class BankingQueryService {
    // ...
}
```

### 3. Menggabungkan string ke klausa `ORDER BY` di `JdbcClient`

```java
// File: kode/bank-data/src/test/java/com/example/belajar/bankdata/JdbcClientQueryTest.java (salah)
// Pseudo-code, tidak untuk dijalankan
private List<String> unsafeSorted(String orderBy) {
    return jdbc.sql("SELECT account_number FROM accounts a ORDER BY " + orderBy)
            .query(String.class)
            .list();
}
```

Akibatnya: `JdbcClientQueryTest.menyambungInputKeOrderByMembocorkanDataLain` menunjukkan ekspresi `CASE WHEN (SELECT left(nik, 1) ...) = '3' ...` langsung membocorkan isi kolom `nik` lewat urutan baris. Mengikat parameter `:sort` biasa pun salah karena hanya mengurutkan nilai teks konstan. Perbaikannya adalah allow-list enum seperti `ReportSort`:

```java
// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/repository/BranchActivityQuery.java
        // Yang disisipkan ke teks SQL hanya konstanta milik enum. Nilai dari client dikirim sebagai parameter.
        return jdbcClient.sql(SQL.formatted(sort.column(), direction.keyword()))
                .param("branchId", branchId)
                // OffsetDateTime adalah pasangan JDBC untuk TIMESTAMPTZ.
                .param("from", from.atOffset(ZoneOffset.UTC))
                .param("to", to.atOffset(ZoneOffset.UTC))
                .param("limit", limit)
                .query(BranchActivityRow.class)
                .list();
```

### 4. Memakai `@ManyToMany List` atau `WHERE` pada alias koleksi ter-fetch dengan `LIMIT`

```java
// File: kode/bank-data/src/test/java/com/example/belajar/bankdata/MappingPitfallTest.java (salah)
// Pseudo-code, tidak untuk dijalankan
@ManyToMany
private List<DigitalService> services = new ArrayList<>(); // menghapus 1 = DELETE semua lalu INSERT ulang!
```

Akibatnya: `MappingPitfallTest` membuktikan mencabut satu layanan dari `List` memicu 2 SQL: menghapus semua baris `account_services` untuk rekening itu lalu menyisipkan ulang sisanya. Demikian pula menyaring langsung alias koleksi `LEFT JOIN FETCH c.contacts k WHERE k.value ...` dengan `setMaxResults(2)` di Hibernate 7.4.15 melempar `SQLGrammarException: missing FROM-clause entry`. Perbaikannya: gunakan `Set` untuk `@ManyToMany`, dan pakai `WHERE EXISTS (...)` saat menyaring koleksi bersama `LIMIT`/`Pageable`.

### 5. Menganggap foreign key di PostgreSQL otomatis ter-index dan menjalankan `CONCURRENTLY` dalam transaksi

```sql
-- File: kode/operasional/fk-tanpa-index.sql (salah)
-- Pseudo-code, tidak untuk dijalankan
CREATE TABLE loan_installments (
    id UUID PRIMARY KEY,
    loan_id UUID NOT NULL REFERENCES loans(id)
);
CREATE INDEX CONCURRENTLY idx_loan_installments_loan_id ON loan_installments(loan_id); -- gagal di transaksi Flyway default!
```

Akibatnya: `loan_installments(loan_id)` awalnya memicu `Seq Scan` penuh, lalu percobaan membuat index `CONCURRENTLY` gagal atau menggantung bila Flyway menjalankan migrasi di dalam blok transaksi biasa. Perbaikannya: nonaktifkan transactional lock PostgreSQL pada konfigurasi Flyway (`transactional-lock: false`) dan buat satu index `CONCURRENTLY` per file SQL non-transaksional dengan `DROP INDEX CONCURRENTLY IF EXISTS` di baris awal.

## Di dunia nyata

Pada layanan perbankan dan keuangan berbasis Spring Boot dan PostgreSQL:

- **Menekan query & koneksi di tengah traffic tinggi:** dengan `open-in-view: false`, ukuran connection pool HikariCP dapat dijaga jauh lebih ramping (misalnya 10–20 koneksi per instance aplikasi) karena koneksi database tidak pernah ditahan selama serialisasi JSON ke jaringan client yang lambat. Ditambah test otomatis penghitung SQL pada endpoint utama (`BankingApiTest`), regresi N+1 tidak lolos ke production.
- **Audit migration index di lingkungan aktif 24 jam:** tim SRE dan backend selalu melarang `CREATE INDEX` tanpa `CONCURRENTLY` di luar jendela maintenance karena tabel transaksi berjuta baris yang terkunci penulisan berdetik-detik langsung membekukan transaksi nasabah hingga memicu antrean thread pool. Pemisahan 1 index per file migrasi + pembersihan index `INVALID` memastikan recovery yang aman bila build index sempat terhenti.
- **Pemisahan ranah ORM vs SQL native:** operasi write ber-invariant domain tetap melewati JPA agar change tracking, optimistik/pesimistik lock (dibahas di modul 25), dan mapping entity konsisten, sedangkan query analitik beragregasi berat diserahkan langsung ke `JdbcClient` dengan review ketat atas allow-list sort dan tipe parameter waktu UTC.

## Latihan

Empat latihan di `solusi/` mendalami pemodelan relasi, strategi anti-N+1, projection vs `JdbcClient`, dan index PostgreSQL. Cobalah membangun project mandiri dengan skema terpisah per latihan sebelum membuka folder `solusi/`.

1. **[Dasar] Relasi `@OneToMany`, `@ManyToOne`, dan `@ManyToMany`**: rancang `Branch` ↔ `Officer` ↔ `Certification` (`V1__init_officers.sql`), buktikan fetch type default JPA via reflection, sinkronisasi sisi pemilik via `moveTo` vs sisi inverse, `cascade = ALL` + `orphanRemoval = true`, serta pencabutan 1 anggota `Set<Certification>`.
   - *Kriteria selesai:* test membuktikan `LazyInitializationException` di luar transaksi, sisi inverse tanpa `moveTo` tidak menulis `UPDATE`, `removeOfficer` mengeksekusi 2 `DELETE` berurutan (`officer_certifications` lalu `officers`) tanpa menghapus tabel referensi `certifications`, dan `revoke` mengirim tepat 1 `DELETE ... where officer_id=? and certification_code=?`; **6/6 test** di [`solusi/latihan-1`](solusi/latihan-1/README.md) lulus.
2. **[Menengah] N+1, fetch join, `@EntityGraph`, `@BatchSize`, dan jebakan pagination**: bangun `Borrower`, `Loan`, dan `Collateral` (`V1__init_loans.sql`) dengan 6 pinjaman × 2 agunan, ukur jumlah SQL untuk versi naif (`1 + 6 = 7` query), `JOIN FETCH` (`1` query), `@EntityGraph` (`1` query), halaman `Page` + `@BatchSize(20)` (`3` query termasuk batch `= any (?)`), subquery pagination Hibernate 7.4 pada koleksi dengan urutan induk, serta penolakan `ORDER BY` kolom koleksi oleh `fail_on_pagination_over_collection_fetch`.
   - *Kriteria selesai:* seluruh ekspektasi jumlah SQL lulus via `SqlRecorder` dan query `ORDER BY c.description` bersama pagination gagal keras; **6/6 test** di [`solusi/latihan-2`](solusi/latihan-2/README.md) lulus.
3. **[Menengah] Interface projection, record DTO, dan laporan `JdbcClient` ATM**: buat `AtmTransaction`, interface projection 3 kolom `AtmTransactionView`, agregasi record JPQL `TerminalTotal`, dan `TerminalReportQuery` dengan `JdbcClient` (`COUNT(*) FILTER`, `COALESCE(SUM(...) FILTER, 0.00)`, named params, dan allow-list `SORTABLE`).
   - *Kriteria selesai:* interface projection tidak memilih `terminal_id` maupun `id`, record JPQL mengagregasi di DB, `TerminalReportQuery` mengurutkan sesuai allow-list dan menolak `null` serta input tak dikenal (termasuk payload `DROP TABLE`) dengan `IllegalArgumentException` (dibungkus `@Repository` menjadi `InvalidDataAccessApiUsageException`) sebelum menyentuh DB; **5/5 test** di [`solusi/latihan-3`](solusi/latihan-3/README.md) lulus.
4. **[Tantangan] Index foreign key, partial index, dan `CREATE INDEX CONCURRENTLY`**: siapkan `loans` dan 100.000 `loan_installments` (`V1` tanpa index FK, hanya 2% berstatus `PENDING`), lalu tambahkan dua index non-transaksional di file migrasi terpisah (`V2__index_loan_installments_loan_id.sql` dan `V3__index_loan_installments_pending_due.sql` partial index `WHERE status = 'PENDING'`) dengan `flyway.postgresql.transactional.lock=false`.
   - *Kriteria selesai:* sebelum `V2`+`V3`, query FK dan query `PENDING` jatuh tempo melakukan `Seq Scan` (`Sort Key: due_date, id`); sesudah migrasi + `ANALYZE`, FK tanpa index kosong (`0 rows`), kedua query memakai `Index Scan` / `Bitmap Index Scan` (tanpa `Seq Scan` dan tanpa `Sort` pada antrean `PENDING`), hasil tetap 50 baris, dan `pg_index` mengonfirmasi kedua index `indisvalid = true` serta `indpred IS NOT NULL` untuk partial index; test di [`solusi/latihan-4`](solusi/latihan-4/README.md) lulus.

## Ringkasan

- Tulis `FetchType.LAZY` eksplisit pada semua `@ManyToOne` dan `@OneToOne`; pemanggilan JPQL atas asosiasi `EAGER` tetap memicu N+1 query.
- Matikan `spring.jpa.open-in-view` (`false`) agar serialisasi controller tidak menahan koneksi atau memicu `SELECT` tersembunyi, dan nyalakan `fail_on_pagination_over_collection_fetch: true`.
- Gunakan `Set` pada `@ManyToMany`, pecah dua `List` koleksi menjadi pola dua query dalam satu transaksi untuk mencegah `MultipleBagFetchException` maupun cartesian product, dan gunakan `@BatchSize` untuk memuat koleksi secara terpadu di halaman `Page`.
- Pada Hibernate 7.4.15, pagination atas collection fetch dengan `ORDER BY` kolom induk memakai subquery SQL otomatis; hindari `WHERE` langsung pada alias koleksi ter-fetch (ganti dengan `EXISTS`).
- Pakai interface projection tertutup atau constructor expression record DTO untuk query baca; waspadai nested interface & SpEL open projection yang tetap menarik semua kolom tabel.
- Pakai `JdbcClient` untuk SQL analitik/window function, amankan `ORDER BY` dinamis dengan enum allow-list, konversi `Instant` ke `OffsetDateTime` UTC, dan panggil `flush()` sebelum membaca perubahan JPA yang belum di-commit.
- Pasang `CREATE INDEX CONCURRENTLY` (satu index per file migrasi non-transaksional dengan `transactional-lock: false`) serta tie-breaker `id DESC` yang selaras dengan `ORDER BY`, lalu validasi `EXPLAIN (ANALYZE, BUFFERS)`.

## Referensi resmi

- [Jakarta Persistence 3.2 Specification](https://jakarta.ee/specifications/persistence/3.2/)
- [Hibernate ORM 7.4 User Guide · Fetching & Associations](https://docs.hibernate.org/orm/7.4/userguide/html_single/Hibernate_User_Guide.html#fetching)
- [Spring Data JPA Reference · Projections & `@EntityGraph`](https://docs.spring.io/spring-data/jpa/reference/jpa/query-methods.html)
- [Spring Framework Reference · `JdbcClient`](https://docs.spring.io/spring-framework/reference/data-access/jdbc/core.html#jdbc-JdbcClient)
- [Flyway · PostgreSQL `CONCURRENTLY` & Transactional Lock](https://documentation.red-gate.com/fd/flyway-postgresql-transactional-lock-setting-277579114.html)
- [PostgreSQL Documentation · Using `EXPLAIN`](https://www.postgresql.org/docs/current/using-explain.html)
- [PostgreSQL Documentation · `CREATE INDEX CONCURRENTLY`](https://www.postgresql.org/docs/current/sql-createindex.html)
- [PostgreSQL Documentation · Partial Indexes](https://www.postgresql.org/docs/current/indexes-partial.html)
- [OWASP · SQL Injection](https://owasp.org/www-community/attacks/SQL_Injection)

## Checkpoint capstone

Terapkan konsep modul ini ke [capstone Mini Core Banking](../../capstone-core-banking/README.md) pada milestone **M1**:

- [ ] Seluruh relasi `@ManyToOne` di model domain M1 memakai `FetchType.LAZY` eksplisit dan `application.yml` mempertahankan `spring.jpa.open-in-view: false` serta `hibernate.query.fail_on_pagination_over_collection_fetch: true`.
- [ ] Endpoint mutasi rekening M1 (maksimal 50 baris per halaman, urut `posted_at` turun + tie-breaker `id` turun) memakai DTO projection dan diuji tanpa N+1 memakai pencatat statement SQL.
- [ ] Daftar dan detail rekening maupun nasabah menghindari `MultipleBagFetchException` serta over-fetching kolom sensitif (termasuk memastikan `nik`/blind index tidak bocor di DTO respons). (Catatan: kode cabang, produk, serta saldo terpisah `ledger_balance`/`hold_amount` mengikuti model bagian 7 & M1 capstone, bukan menyalin langsung contoh `bank-data`.)
- [ ] Setiap foreign key di schema M1 diperiksa untuk kebutuhan index pendukung, khususnya index komposit untuk riwayat mutasi dan jurnal transaksi, dibuat melalui migrasi Flyway `CREATE INDEX CONCURRENTLY` dengan satu index per file.
- [ ] Query laporan atau neraca saldo per `business_date` memakai `JdbcClient` dengan parameter bernama (konversi `Instant` → `OffsetDateTime` UTC bila memakai `TIMESTAMPTZ`) dan enum allow-list bila mendukung pengurutan dinamis.

---

← [23 · Data access 1: ORM & migrations](../23-data-access-orm-dan-migrations/README.md) · [Bagian II](../README.md) · [Silabus](../../../SILABUS.md) · [25 · Data access 3: transaksi, concurrency & idempotency](../25-data-access-transaksi-concurrency-dan-idempotency/README.md) →
