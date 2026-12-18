# Modul 36 — Domain-Driven Design (DDD) di Spring Boot

> **Track:** Spring Boot (Java) · **Bagian IV:** Arsitektur · **Level:** Lanjut · **Estimasi:** ±8 jam
>
> **Prasyarat:** [Modul 35 — Arsitektur aplikasi](../35-arsitektur-aplikasi/README.md)

Di sistem perbankan yang berkembang cepat, masalah terbesar jarang datang dari sintaks framework, melainkan dari aturan bisnis yang tercecer di banyak service dan controller. Pada modul ini, Anda akan menerapkan [Domain-Driven Design (DDD)](../../../05-lampiran/glosarium.md#ddd) untuk membangun model domain **Bank Kenari (PT Bank Kenari Nusantara)** yang menjaga aturan bisnis langsung di dalam objek domainnya, bukan di skrip prosedural yang mudah ditembus dari channel lain.

Kita akan membedah kode nyata di [kode/bank-ddd](kode/bank-ddd/pom.xml) yang berjalan pada Spring Boot 4.2.0 dan Java 25: memodelkan `Money` dan `AccountNumber` (validasi Luhn `BR-36`) sebagai [Value Object](../../../05-lampiran/glosarium.md#value-object), melindungi batas penarikan harian (`BR-08`) serta saldo non-negatif (`BR-04`) di `AccountAggregate`, menjamin keseimbangan debit-credit (`BR-02`) di `JournalEntryAggregate`, menerbitkan `DebitPostedEvent`, serta menerjemahkan pelanggaran aturan domain menjadi respons [Problem Details](../../../05-lampiran/glosarium.md#problem-details) (RFC 9457).

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Membedakan [Anemic Domain Model](../../../05-lampiran/glosarium.md#anemic-domain-model) dan Rich Domain Model serta menjelaskan risiko kebocoran [invariant](../../../05-lampiran/glosarium.md#invariant) pada sistem perbankan multi-channel.
2. Merancang [Bounded Context](../../../05-lampiran/glosarium.md#bounded-context), [Ubiquitous Language](../../../05-lampiran/glosarium.md#ubiquitous-language), dan [Context Map](../../../05-lampiran/glosarium.md#context-map) beserta [Anti-Corruption Layer](../../../05-lampiran/glosarium.md#anti-corruption-layer) (ACL) untuk memisahkan domain inti Bank Kenari dari protokol eksternal.
3. Mengimplementasikan [Value Object](../../../05-lampiran/glosarium.md#value-object) immutable menggunakan Java `record` dengan normalisasi `BigDecimal` dan validasi mandiri di compact constructor (`Money` dan `AccountNumber` Luhn `BR-36`).
4. Membangun [Aggregate](../../../05-lampiran/glosarium.md#aggregate) Root (`AccountAggregate` dan `JournalEntryAggregate`) yang menegakkan invariant bisnis (`BR-04`, `BR-08`, `BR-02`) tanpa mengekspos setter publik yang merusak konsistensi.
5. Menerbitkan [Domain Event](../../../05-lampiran/glosarium.md#domain-event) (`DebitPostedEvent`) untuk koordinasi lintas aggregate dan memetakan pelanggaran domain ke HTTP status yang tepat menggunakan Problem Details.

## Konsep

### Masalah yang diselesaikan

Pada tahap awal pengembangan aplikasi backend, banyak tim memulai dengan pola klasik: setiap tabel database dipetakan ke satu class `@Entity` yang hanya berisi field, getter, dan setter publik. Seluruh logika bisnis—mulai dari pengecekan saldo, batas penarikan harian, hingga pencatatan jurnal—ditulis di dalam class `@Service` berukuran ribuan baris. Pola ini dikenal sebagai [Anemic Domain Model](../../../05-lampiran/glosarium.md#anemic-domain-model). Sekilas pendekatan ini tampak praktis karena mengikuti struktur tabel secara langsung, namun cepat rapuh begitu bisnis Bank Kenari (PT Bank Kenari Nusantara) melayani lebih dari satu pintu masuk.

Bayangkan ketika Bank Kenari hanya punya satu endpoint setoran dan penarikan teller. Semua pengecekan saldo `BR-04` dan limit harian `BR-08` berada di `TellerService`. Enam bulan kemudian, tim menambah integrasi ATM ISO 8583, transfer antarbank BI-FAST, Open API mitra ala SNAP BI, dan proses koreksi back-office. Developer baru yang mengerjakan modul ATM mungkin memanggil `accountRepository.findByNumber(...)` lalu langsung mengeksekusi `account.setBalance(account.getBalance().subtract(amount))` tanpa mengetahui bahwa ia juga harus mengecek akumulasi debit harian atau menerbitkan event audit. Karena `AccountEntity` mengizinkan `setBalance(...)` secara bebas, compiler Java tidak akan pernah memperingatkan pelanggaran aturan bisnis tersebut.

| Aspek | Anemic Domain Model | Rich Domain Model (DDD) |
|---|---|---|
| Lokasi aturan bisnis | Tersebar di berbagai class `@Service` | Terpusat di dalam Entity, Value Object, dan Aggregate Root |
| Mutasi state | Melalui setter publik (`setBalance(...)`) | Melalui method bisnis eksplisit (`debit(...)`, `credit(...)`) |
| Validasi tipe dasar | Mengandalkan `String` dan `BigDecimal` mentah | Dibungkus Value Object (`AccountNumber`, `Money`) yang selalu valid |
| Risiko duplikasi logika | Tinggi saat channel bertambah (teller, ATM, SNAP) | Rendah karena invariant dijaga oleh model domain tunggal |
| Kemudahan unit test | Harus me-mock repository dan service dependency | Bisa diuji langsung sebagai POJO/record murni tanpa Spring context |

[Domain-Driven Design (DDD)](../../../05-lampiran/glosarium.md#ddd) menyelesaikan masalah ini dengan dua lapis pendekatan: **Strategic DDD** untuk memetakan batas konteks bisnis dan bahasa bersama, serta **Tactical DDD** untuk menyusun blok bangunan kode (Value Object, Entity, Aggregate, Domain Event) agar state yang tidak valid mustahil direpresentasikan di memori.

### Strategic DDD: Ubiquitous Language, Bounded Context, dan Context Map

Kesalahan paling mahal dalam arsitektur perangkat lunak bukan salah memilih library, melainkan menyatukan konsep bisnis yang berbeda ke dalam satu model raksasa. Di Bank Kenari, kata "nasabah" atau "rekening" terdengar seragam di ruang rapat, tetapi maknanya berubah tergantung divisi yang membicarakannya:

1. Di tim **Customer & KYC**, fokus utamanya adalah identitas hukum (`CIF`, `NIK`, status verifikasi dokumen, tingkat risiko AML). Di konteks ini, saldo tabungan bukanlah perhatian utama.
2. Di tim **Account & Ledger** (Core Ledger), fokus utamanya adalah kepemilikan saldo, nomor rekening 10 digit, limit penarikan harian, dan keseimbangan jurnal berpasangan. Mereka tidak perlu tahu riwayat unggah foto KTP nasabah.
3. Di tim **Payment Gateway**, pesan yang masuk berbentuk payload ISO 8583 (`DE4` untuk nominal, `DE102` untuk rekening sumber) atau kontrak Open API SNAP BI (`partnerReferenceNo`, `sourceAccountNo`).

Jika kita memaksa satu class `Customer` atau `Account` melayani ketiga tim sekaligus, setiap perubahan field di tim KYC akan memaksa tim Payment Gateway ikut me-recompile dan menguji ulang layanannya. Karena itu, Strategic DDD membagi sistem ke dalam beberapa [Bounded Context](../../../05-lampiran/glosarium.md#bounded-context): batas eksplisit di mana setiap istilah memiliki satu arti yang konsisten dan tidak ambigu.

Di dalam satu Bounded Context, developer dan pakar domain (misalnya analis operasional bank atau akuntan) wajib memakai [Ubiquitous Language](../../../05-lampiran/glosarium.md#ubiquitous-language) yang sama. Jika bank menyebut tindakan memotong saldo sebagai `debit` dan menambah saldo sebagai `credit` (bukan `minusBalance` atau `addMoney`), maka nama method di kode harus `debit(...)` dan `credit(...)`. Jika dokumen SOP menyebut proses pencatatan transaksi sebagai `JournalEntry`, maka nama class-nya adalah `JournalEntryAggregate`, bukan `TransactionLogDto`.

Hubungan antar-konteks digambarkan menggunakan [Context Map](../../../05-lampiran/glosarium.md#context-map):

```mermaid
flowchart LR
    KYC["Customer and KYC"] -->|"CustomerVerifiedEvent"| LEDGER["Account and Ledger"]
    LEDGER -->|"DebitPostedEvent"| AUDIT["Audit and Compliance"]
    PG["Payment Gateway ISO 8583 / SNAP"] -->|"Anti-Corruption Layer"| LEDGER
```

Perhatikan panah dari **Payment Gateway** menuju **Account and Ledger**. Konteks eksternal seperti jaringan ATM ISO 8583 atau mitra Open API SNAP membawa istilah dan format protokol mereka sendiri. Jika data mentah seperti `DE4` (string 12 digit tanpa koma desimal) dibiarkan masuk ke domain inti, model Core Ledger akan tercemar oleh detail protokol luar. Solusinya adalah memasang [Anti-Corruption Layer](../../../05-lampiran/glosarium.md#anti-corruption-layer) (ACL) di perbatasan: lapisan penerjemah yang mengonversi payload eksternal menjadi `AccountNumber` dan `Money` yang valid sebelum memanggil Aggregate di Core Ledger.

Selain ACL, ada beberapa pola hubungan lain di Context Map yang relevan untuk Bank Kenari. Pemilihan pola selalu merupakan kompromi antara kecepatan integrasi dan tingkat independensi antar-tim:

| Pola Context Map | Hubungan | Contoh di Bank Kenari | Trade-off utama |
|---|---|---|---|
| Anti-Corruption Layer (ACL) | Downstream menerjemahkan model upstream | Payment Gateway (ISO 8583 / SNAP) menuju Core Ledger | Menambah kode adapter, tetapi domain inti terlindung penuh dari perubahan protokol luar |
| Customer-Supplier | Upstream menyediakan kontrak sesuai kebutuhan downstream | Customer & KYC menerbitkan `CustomerVerifiedEvent` untuk Account | Membutuhkan koordinasi jadwal rilis antar-tim, tetapi skema event tetap bersih |
| Shared Kernel | Dua konteks berbagi subset model kecil secara eksplisit | `Money` dan `AccountNumber` antara Account dan Transaction | Mengurangi duplikasi, tetapi setiap perubahan tipe memaksa kedua tim menguji ulang |
| Conformist | Downstream mengikuti model upstream apa adanya | Adapter pelaporan mengikuti format baku regulator | Cepat diimplementasikan, tetapi downstream tidak punya kendali atas perubahan model |
| Separate Ways | Kedua konteks tidak terintegrasi langsung | CS Assistant (RAG SOP) terpisah dari Core Ledger | Nol coupling antar-tim, cocok untuk fitur pendukung yang tidak butuh data transaksi real-time |

Selain membagi Bounded Context, Strategic DDD membedakan **Core Domain**, **Supporting Subdomain**, dan **Generic Subdomain**. Di Bank Kenari, konteks Account & Ledger adalah Core Domain—di sanalah aturan pembukuan berpasangan (`BR-02`), saldo non-negatif (`BR-04`), dan limit harian (`BR-08`) menjadi keunggulan sekaligus kewajiban utama bank. Sebaliknya, pengiriman email/SMS notifikasi adalah Generic Subdomain yang tidak perlu dimodelkan dengan pola Tactical DDD yang rumit; cukup gunakan library atau layanan standar agar energi rekayasa tim terfokus pada Core Domain.

### Value Object dengan Java `record`

Dalam pemrograman berorientasi objek konvensional, developer sering terjebak pada **Primitive Obsession**: memakai `String` untuk nomor rekening, `String` untuk mata uang, dan `BigDecimal` telanjang untuk nominal uang. Akibatnya, setiap method di service harus mengulang pengecekan yang sama: apakah string rekening null, apakah panjangnya 10 digit, apakah mata uangnya `"IDR"`, apakah nominalnya negatif. Lebih buruk lagi, parameter bertipe `(String fromAccount, String toAccount, BigDecimal amount)` mudah tertukar urutannya saat dipanggil.

[Value Object](../../../05-lampiran/glosarium.md#value-object) mengatasi masalah ini dengan membungkus nilai primitif menjadi tipe domain yang memiliki tiga sifat wajib:

1. **Tanpa identitas unik:** Dua `Money(100000, "IDR")` dianggap identik secara semantik. Kita tidak peduli apakah objek di memori berbeda instance; selama nilai dan mata uangnya sama, keduanya setara.
2. **Immutable:** Nilainya tidak pernah berubah setelah dibuat. Operasi `add()` atau `subtract()` tidak memodifikasi objek lama, melainkan mengembalikan instance `Money` baru. Sifat ini membuat Value Object aman dibagikan antar-thread dan bebas efek samping tersembunyi.
3. **Self-validating:** Aturan validasi diletakkan di constructor sehingga objek invalid tidak pernah bisa lahir di memori.

Java `record` sangat cocok untuk memodelkan Value Object karena compiler Java otomatis menghasilkan field `private final`, accessor tanpa setter, serta `equals()`, `hashCode()`, dan `toString()` berbasis nilai seluruh komponennya. Ditambah **compact constructor** (`public Money { ... }`), kita dapat menormalisasi skala desimal dan menegakkan validasi sebelum field disimpan.

Lihat implementasi `Money` dan `AccountNumber` di `BankingValueObjects.java`:

```java
// File: kode/bank-ddd/src/main/java/com/example/belajar/ddd/BankingValueObjects.java
    public record Money(BigDecimal amount, String currency) {
        public Money {
            Objects.requireNonNull(amount, "Nominal wajib diisi");
            Objects.requireNonNull(currency, "Mata uang wajib diisi");
            if (currency.isBlank()) {
                throw new IllegalArgumentException("Mata uang tidak boleh kosong");
            }
            amount = amount.setScale(2, RoundingMode.HALF_UP);
            if (amount.compareTo(BigDecimal.ZERO) < 0) {
                throw new IllegalArgumentException("Nominal uang tidak boleh negatif");
            }
        }

        public static Money idr(long rupiah) {
            return new Money(BigDecimal.valueOf(rupiah), "IDR");
        }

        public Money add(Money other) {
            requireSameCurrency(other);
            return new Money(this.amount.add(other.amount), this.currency);
        }

        public Money subtract(Money other) {
            requireSameCurrency(other);
            if (this.amount.compareTo(other.amount) < 0) {
                throw new IllegalStateException("Saldo tidak mencukupi (BR-04)");
            }
            return new Money(this.amount.subtract(other.amount), this.currency);
        }
        // ...
    }
```

Ada dua detail teknis yang krusial pada `Money`:

- **Normalisasi `scale(2, RoundingMode.HALF_UP)`:** Pada Java `BigDecimal`, `new BigDecimal("1000").equals(new BigDecimal("1000.00"))` mengembalikan `false` karena `equals()` pada `BigDecimal` membandingkan skala desimalnya juga. Karena `record` mengimplementasikan `equals()` dengan memanggil `Objects.equals(this.amount, other.amount)`, normalisasi `amount = amount.setScale(2, RoundingMode.HALF_UP)` di compact constructor memastikan `Money(1000, "IDR")` dan `Money(1000.00, "IDR")` selalu bernilai sama.
- **Proteksi `BR-04` di `subtract()`:** Operasi pengurangan langsung menolak jika saldo akan menjadi negatif dengan melempar `IllegalStateException`. Di samping itu, `requireSameCurrency` mencegah bug fatal menjumlahkan `IDR` dengan `USD` secara diam-diam.

Value Object kedua adalah `AccountNumber` yang menegakkan aturan bisnis `BR-36`: nomor rekening Bank Kenari harus tepat 10 digit angka dan lolos checksum algoritma Luhn. Algoritma Luhn bekerja dari digit paling kanan ke kiri dengan menggandakan setiap digit pada posisi genap (dari kanan, nol-indexed ganjil), mengurangi `9` jika hasilnya lebih dari `9`, lalu memastikan total penjumlahan seluruh digit habis dibagi `10`. Mekanisme ini mendeteksi kesalahan ketik satu digit maupun pertukaran dua digit bersebelahan saat teller atau nasabah memasukkan nomor rekening secara manual.

Perhatikan juga alasan `AccountNumber` disimpan sebagai `String`, bukan `long` atau `int`: nomor rekening perbankan dapat diawali angka nol (`0012345678`) yang akan hilang jika disimpan sebagai tipe numerik. Karena validasi ini menempel di tipe `AccountNumber`, method `debit` atau `JournalLine` yang menerima `AccountNumber` tidak perlu lagi menulis `if (!account.matches("\\d{10}"))` berulang-ulang.

Saat Anda memetakan Value Object berbasis Java `record` ke database relasional (PostgreSQL) melalui Spring Data JPA dan Hibernate, ada dua opsi yang umum dipakai di production:

1. **`AttributeConverter<AccountNumber, String>`:** Cocok untuk Value Object bernilai tunggal seperti `AccountNumber`. Di database, kolom tetap bertipe `VARCHAR(10)`, sementara di entity Java tipenya tetap `AccountNumber` yang aman dari salah ketik.
2. **`@Embeddable` pada `record`:** Sejak Hibernate 6 (yang menjadi bawaan Spring Boot 3 dan Spring Boot 4), Java `record` sudah didukung sebagai `@Embeddable` untuk Value Object multi-kolom seperti `Money` (`amount` dan `currency`). Pastikan anotasi kolom menyelaraskan presisi (`precision = 19, scale = 2`) agar konsisten dengan `setScale(2, RoundingMode.HALF_UP)` di constructor `Money`.

### Entity, Aggregate Root, dan Boundary Transaksi

Berbeda dengan Value Object, [Entity](../../../05-lampiran/glosarium.md#entity) didefinisikan oleh identitasnya yang bertahan sepanjang siklus hidup, meskipun atributnya berubah. Dua nasabah yang kebetulan memiliki nama dan tanggal lahir sama tetap merupakan dua entitas berbeda karena memiliki `CustomerId` atau `CIF` yang berbeda. Demikian pula rekening `9010000017`: hari ini saldonya Rp 15.000.000, besok menjadi Rp 12.500.000, namun keduanya adalah rekening yang sama.

Ketika beberapa Entity dan Value Object saling terkait dalam satu aturan konsistensi yang harus selalu benar secara bersamaan, kita mengelompokkannya menjadi satu [Aggregate](../../../05-lampiran/glosarium.md#aggregate). Setiap Aggregate memiliki tepat satu pintu masuk yang disebut **Aggregate Root**. Dunia luar hanya boleh memegang referensi ke Aggregate Root, memanggil method bisnis di Aggregate Root, dan menyimpan atau memuat keseluruhan Aggregate sebagai satu unit transaksi database.

Mengapa aturan Aggregate ini penting? Mari kita lihat dua contoh nyata dari `BankingAggregates.java`:

1. **`AccountAggregate`:** Menjaga dua [invariant](../../../05-lampiran/glosarium.md#invariant) sekaligus saat penarikan dana: saldo tidak boleh kurang dari nol (`BR-04`, didelegasikan ke `balance.subtract(amount)`) dan akumulasi penarikan harian tidak boleh melebihi Rp 10.000.000 (`BR-08`). Perhatikan bahwa `balance` dan `dailyDebited` tidak memiliki setter publik. Satu-satunya cara mengurangi saldo adalah melalui `debit(Money amount)`, yang mengecek kedua aturan tersebut secara berurutan sebelum mengubah state internal dan mengembalikan `DebitPostedEvent`.
2. **`JournalEntryAggregate`:** Dalam pembukuan double-entry (`BR-02`), satu entri jurnal terdiri atas beberapa `JournalLine` (minimal 2 baris: sisi `DEBIT` dan sisi `CREDIT`). Total nominal di sisi debit **harus selalu sama persis** dengan total nominal di sisi credit. Jika `JournalEntryAggregate` mengekspos `getLines().add(...)` secara bebas, kode pemanggil bisa menambahkan baris debit tanpa baris credit pasangannya dan merusak neraca saldo bank. Dengan factory method statis `JournalEntryAggregate.balanced(journalId, lines)` dan pembungkusan `List.copyOf(lines)`, jurnal yang tidak seimbang mustahil dibuat.

```mermaid
flowchart TB
    CALLER["Application Service / Controller"] -->|"debit(Money)"| ROOT["AccountAggregate (Aggregate Root)"]
    ROOT -->|"validasi BR-08 & BR-04"| VO_BAL["balance: Money"]
    ROOT -->|"akumulasi harian"| VO_DAY["dailyDebited: Money"]
    ROOT -->|"identitas"| VO_NUM["accountNumber: AccountNumber"]
    ROOT -->|"menghasilkan"| EVT["DebitPostedEvent"]
```

Salah satu keputusan desain tersulit di DDD adalah menentukan **seberapa besar batas sebuah Aggregate**. Godaan paling sering muncul saat memodelkan `Customer` dan `Account`, atau `Account` dan `JournalEntry`. Jika Anda memasukkan seluruh `List<AccountAggregate>` ke dalam `CustomerAggregate`, atau memasukkan seluruh `List<JournalEntryAggregate>` ke dalam `AccountAggregate`, ada dua konsekuensi serius:

- **Pembengkakan memori dan I/O:** Memuat satu rekening yang sudah aktif lima tahun berarti memuat puluhan ribu entri jurnal hanya untuk mengecek apakah saldo cukup untuk tarik tunai Rp 100.000.
- **Lock contention di database:** Jika transfer antara Rekening A dan Rekening B berada dalam satu Aggregate raksasa atau saling mengunci graf objek melalui JPA `@ManyToOne`, transaksi paralel dari nasabah lain yang menyentuh `Customer` atau `Branch` yang sama akan saling menunggu lock dan menurunkan throughput sistem secara drastis.

Aturan praktisnya mengikuti empat prinsip desain Aggregate:

1. **Lindungi invariant sejati di dalam batas Aggregate:** `AccountAggregate` hanya menyimpan `accountNumber`, `balance`, dan `dailyDebited` karena ketiga field tersebut langsung terlibat dalam pengecekan `BR-04` dan `BR-08`.
2. **Rancang Aggregate sekecil mungkin:** Jangan memasukkan daftar riwayat transaksi atau objek `Customer` ke dalam `AccountAggregate`.
3. **Referensikan Aggregate lain hanya lewat ID:** `JournalLine` menyimpan `AccountNumber`, bukan referensi objek `AccountAggregate`, sehingga `JournalEntryAggregate` tetap ringkas dan tidak menarik graf objek rekening.
4. **Gunakan eventual consistency di luar batas Aggregate:** Ketika nasabah mentransfer Rp 500.000 dari rekening `9010000017` ke `9020000015`, jangan menggabungkan kedua rekening ke dalam satu Aggregate raksasa. Di dalam satu Bounded Context Core Ledger, transaksi database masih bisa memperbarui kedua rekening dengan urutan lock yang deterministik (misalnya mengunci nomor rekening yang lebih kecil lebih dulu untuk mencegah deadlock) lalu membentuk `JournalEntryAggregate.balanced(...)`. Untuk reaksi di konteks lain—seperti memperbarui skor risiko fraud atau mengirim notifikasi—andalkan Domain Event secara asinkron.

### Domain Event dan Konsistensi Antar-Aggregate

Ketika `AccountAggregate.debit(...)` berhasil memotong saldo, banyak hal lain mungkin perlu bereaksi: sistem audit perlu mencatat jejak transaksi, layanan notifikasi perlu mengirim pesan ke nasabah, dan sistem deteksi fraud perlu menghitung frekuensi penarikan. Jika `AccountAggregate` langsung memanggil `NotificationService` atau `AuditService` di dalam method `debit()`, model domain menjadi terikat pada infrastruktur dan sulit diuji secara terisolasi.

Sebagai gantinya, Aggregate Root menerbitkan [Domain Event](../../../05-lampiran/glosarium.md#domain-event): objek immutable yang diberi nama dalam bentuk lampau (`DebitPostedEvent`) karena merepresentasikan fakta bisnis yang sudah terjadi. Di `BankingAggregates.java`, `DebitPostedEvent` mencatat `eventId`, `accountNumber`, `amount`, dan `occurredAt`.

Penting untuk membedakan mekanisme di lab simulasi modul ini dengan arsitektur production:

- **Di `kode/bank-ddd` (simulasi in-memory):** `AccountAggregate.debit(...)` mengembalikan `DebitPostedEvent` secara langsung sebagai nilai balik method, dan `DddController` menyimpan state rekening di `ConcurrentHashMap` tanpa database atau message broker. Pendekatan ini disengaja agar Anda bisa fokus memverifikasi kemurnian logika domain dan validasi HTTP Problem Details tanpa ketergantungan infrastruktur eksternal.
- **Di production (sistem terdistribusi / modular monolith):** Aggregate biasanya mengumpulkan event ke daftar internal (`domainEvents`) selama eksekusi bisnis, lalu Application Service atau repository menyimpan perubahan Aggregate ke PostgreSQL bersama tabel **Transactional Outbox** dalam satu transaksi database ACID. Dari tabel outbox itulah event di-publish ke message broker (seperti Apache Kafka) atau modul lain secara andal, sehingga tidak pernah terjadi kasus saldo sudah terpotong tetapi event gagal terkirim. Di sisi consumer (seperti modul Audit atau Notification), `eventId` bertipe UUID pada `DebitPostedEvent` dipakai sebagai kunci idempotency agar pengiriman ulang (at-least-once delivery) tidak mencatat audit ganda atau mengirim notifikasi dua kali ke nasabah.

Mengapa tidak langsung memanggil broker Kafka di dalam transaksi `@Transactional`? Karena transaksi database dan panggilan jaringan ke Kafka tidak berbagi satu commit atomik (two-phase commit terlalu lambat dan rapuh untuk sistem perbankan bervolume tinggi). Jika database sudah commit lalu jaringan ke Kafka putus, event akan hilang; sebaliknya jika Kafka terkirim lebih dulu lalu database rollback, consumer akan bereaksi terhadap debit yang sebenarnya gagal. Outbox menutup celah kegagalan parsial ini sepenuhnya.

Di sisi HTTP boundary, pelanggaran invariant domain juga perlu dikomunikasikan secara konsisten kepada client. Spring Boot mendukung standar RFC 9457 ([Problem Details](../../../05-lampiran/glosarium.md#problem-details)) melalui class `ProblemDetail`. Pada `DddController`, kesalahan input struktural (seperti `IllegalArgumentException` saat nomor rekening gagal Luhn atau rekening tidak ditemukan) dipetakan ke HTTP `400 Bad Request`, sedangkan pelanggaran aturan bisnis terhadap state saat ini (seperti `IllegalStateException` saat saldo tidak cukup `BR-04` atau melampaui batas harian `BR-08`) dipetakan ke HTTP `422 Unprocessable Entity`. Pemisahan status HTTP ini membantu frontend dan mitra API membedakan input yang salah ketik dari transaksi yang ditolak oleh kebijakan bisnis bank.

## Praktik

Pada bagian praktik ini, kita akan menelusuri proyek nyata di folder `kode/bank-ddd/` langkah demi langkah—mulai dari konfigurasi Maven, implementasi Value Object, Aggregate Root, controller HTTP, hingga pengujian otomatis menggunakan JUnit 5 dan `MockMvc`.

### Langkah 1 · Memahami struktur proyek dan dependency

Proyek `bank-ddd` memakai Spring Boot `4.2.0` dan Java `25` dengan dependency minimal agar fokus tetap pada pemodelan domain dan HTTP Problem Details. Mari kita lihat `pom.xml` proyek ini:

```xml
<!-- File: kode/bank-ddd/pom.xml -->
    <parent>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-starter-parent</artifactId>
        <version>4.2.0</version>
        <relativePath/>
    </parent>

    <groupId>com.example.belajar</groupId>
    <artifactId>bank-ddd</artifactId>
    <version>0.1.0-SNAPSHOT</version>
    <name>bank-ddd</name>
    <!-- ... -->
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

Perhatikan bahwa di Spring Boot 4.x, starter web MVC memakai `spring-boot-starter-webmvc` dan starter pengujian web-nya memakai `spring-boot-starter-webmvc-test` (dengan paket `@AutoConfigureMockMvc` berada di `org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc`). Entrypoint aplikasi didefinisikan secara standar di `BankDddApplication.java`:

```java
// File: kode/bank-ddd/src/main/java/com/example/belajar/ddd/BankDddApplication.java
package com.example.belajar.ddd;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class BankDddApplication {
    public static void main(String[] args) {
        SpringApplication.run(BankDddApplication.class, args);
    }
}
```

### Langkah 2 · Memodelkan Value Object `Money` dan `AccountNumber`

Seluruh Value Object modul ini dikumpulkan dalam `BankingValueObjects.java` sebagai nested `public record` di dalam utility class `final`. Tidak ada anotasi Spring maupun JPA di file ini—murni Java standar yang bisa dijalankan dan diuji tanpa container apa pun.

Mari kita perhatikan bagian `AccountNumber` dan helper validasi Luhn-nya:

```java
// File: kode/bank-ddd/src/main/java/com/example/belajar/ddd/BankingValueObjects.java
    public record AccountNumber(String value) {
        public AccountNumber {
            Objects.requireNonNull(value, "Nomor rekening wajib diisi");
            if (!value.matches("\\d{10}") || !isValidLuhn(value)) {
                throw new IllegalArgumentException("Nomor rekening tidak lolos validasi Luhn 10 digit (BR-36)");
            }
        }

        public static boolean isValidLuhn(String digits) {
            int sum = 0;
            boolean alternate = false;
            for (int i = digits.length() - 1; i >= 0; i--) {
                int n = digits.charAt(i) - '0';
                if (alternate) {
                    n *= 2;
                    if (n > 9) {
                        n -= 9;
                    }
                }
                sum += n;
                alternate = !alternate;
            }
            return sum % 10 == 0;
        }
    }
```

Alur eksekusinya jelas: setiap kali `new AccountNumber("9010000017")` dipanggil, compact constructor memastikan nilai tidak `null`, tepat 10 digit angka (`\\d{10}`), dan lolos checksum Luhn. Jika pemanggil mengirim `"9010000018"` (salah satu digit), constructor langsung melempar `IllegalArgumentException` sebelum objek terbentuk. Sementara itu, pada `Money`, method `idr(long rupiah)` menyediakan factory method yang ringkas (`Money.idr(15_000_000L)`), dan `isGreaterThan(Money other)` membantu `AccountAggregate` membandingkan nominal dengan mata uang yang sama secara aman.

### Langkah 3 · Menjaga invariant di `AccountAggregate` dan `JournalEntryAggregate`

File `BankingAggregates.java` berisi dua Aggregate Root untuk inti perbankan Bank Kenari: `AccountAggregate` dan `JournalEntryAggregate`, serta `DebitPostedEvent`, `EntrySide`, dan `JournalLine`.

```java
// File: kode/bank-ddd/src/main/java/com/example/belajar/ddd/BankingAggregates.java
    public record DebitPostedEvent(String eventId, String accountNumber, BigDecimal amount, Instant occurredAt) {
    }

    public static final class AccountAggregate {
        private static final Money DAILY_DEBIT_LIMIT = Money.idr(10_000_000L);

        private final AccountNumber accountNumber;
        private Money balance;
        private Money dailyDebited;

        public AccountAggregate(AccountNumber accountNumber, Money initialBalance) {
            this.accountNumber = Objects.requireNonNull(accountNumber);
            this.balance = Objects.requireNonNull(initialBalance);
            this.dailyDebited = Money.idr(0L);
        }

        public DebitPostedEvent debit(Money amount) {
            if (amount.amount().compareTo(BigDecimal.ZERO) <= 0) {
                throw new IllegalArgumentException("Nominal debit harus lebih dari nol");
            }
            Money projectedDaily = dailyDebited.add(amount);
            if (projectedDaily.isGreaterThan(DAILY_DEBIT_LIMIT)) {
                throw new IllegalStateException("Melebihi limit debit harian Rp 10.000.000 (BR-08)");
            }
            this.balance = this.balance.subtract(amount);
            this.dailyDebited = projectedDaily;
            return new DebitPostedEvent(UUID.randomUUID().toString(), accountNumber.value(), amount.amount(), Instant.now());
        }

        public void credit(Money amount) {
            if (amount.amount().compareTo(BigDecimal.ZERO) <= 0) {
                throw new IllegalArgumentException("Nominal credit harus lebih dari nol");
            }
            this.balance = this.balance.add(amount);
        }
        // accessor accountNumber(), balance(), dailyDebited()
    }
```

Perhatikan urutan pengecekan di `debit(Money amount)`:
1. Menolak nominal nol atau negatif (`IllegalArgumentException`).
2. Menghitung `projectedDaily = dailyDebited.add(amount)` tanpa mengubah field `this.dailyDebited` terlebih dahulu, lalu mengecek apakah melampaui `DAILY_DEBIT_LIMIT` Rp 10.000.000 (`BR-08`).
3. Memanggil `this.balance.subtract(amount)` yang sekaligus memverifikasi saldo cukup (`BR-04`). Karena `this.balance` belum ditimpa jika `subtract` gagal, state `AccountAggregate` tetap utuh (atomic di memori) bila terjadi exception.
4. Memperbarui `this.dailyDebited` dan mengembalikan `DebitPostedEvent`.

Untuk pembukuan berpasangan, `JournalEntryAggregate` memastikan tidak ada jurnal timpang yang pernah tercipta. Perhatikan bagaimana perbandingan total debit dan credit memakai `debitTotal.compareTo(creditTotal) != 0` alih-alih `.equals()`, sehingga `1000.00` dan `1000.0` tetap dianggap seimbang secara numerik:

```java
// File: kode/bank-ddd/src/main/java/com/example/belajar/ddd/BankingAggregates.java
    public enum EntrySide {
        DEBIT,
        CREDIT
    }

    public record JournalLine(AccountNumber accountNumber, EntrySide side, Money amount) {
    }

    public record JournalEntryAggregate(String journalId, List<JournalLine> lines) {
        public static JournalEntryAggregate balanced(String journalId, List<JournalLine> lines) {
            if (lines == null || lines.size() < 2) {
                throw new IllegalArgumentException("Jurnal minimal memiliki 2 baris (debit & credit)");
            }
            BigDecimal debitTotal = BigDecimal.ZERO;
            BigDecimal creditTotal = BigDecimal.ZERO;
            for (JournalLine line : lines) {
                if (line.side() == EntrySide.DEBIT) {
                    debitTotal = debitTotal.add(line.amount().amount());
                } else {
                    creditTotal = creditTotal.add(line.amount().amount());
                }
            }
            if (debitTotal.compareTo(creditTotal) != 0) {
                throw new IllegalStateException("Jurnal tidak seimbang: debit=" + debitTotal + ", credit=" + creditTotal);
            }
            return new JournalEntryAggregate(journalId, List.copyOf(lines));
        }
    }
```

Pemakaian `List.copyOf(lines)` di akhir factory method mencegah pemanggil mengubah list asli setelah `JournalEntryAggregate` terbentuk (defensive copying).

### Langkah 4 · Mengekspos domain lewat controller dan Problem Details

`DddController.java` bertindak sebagai adapter HTTP yang tipis. Ia menerima `DebitCommand`, mengonversi input mentah menjadi Value Object `AccountNumber` dan `Money`, memanggil `aggregate.debit(...)`, lalu mengembalikan `DebitResponse`.

```java
// File: kode/bank-ddd/src/main/java/com/example/belajar/ddd/DddController.java
@RestController
@RequestMapping("/api/ddd")
public class DddController {
    private final Map<String, AccountAggregate> accounts = new ConcurrentHashMap<>();

    public DddController() {
        accounts.put("9010000017", new AccountAggregate(new AccountNumber("9010000017"), Money.idr(15_000_000L)));
        accounts.put("9020000015", new AccountAggregate(new AccountNumber("9020000015"), Money.idr(5_000_000L)));
    }

    public record DebitCommand(BigDecimal amount) {
    }

    public record DebitResponse(String eventId, String accountNumber, BigDecimal remainingBalance) {
    }

    @PostMapping("/accounts/{accountNumber}/debit")
    public DebitResponse debit(@PathVariable String accountNumber, @RequestBody DebitCommand cmd) {
        AccountNumber validNumber = new AccountNumber(accountNumber);
        AccountAggregate aggregate = accounts.get(validNumber.value());
        if (aggregate == null) {
            throw new IllegalArgumentException("Rekening tidak ditemukan: " + validNumber.value());
        }
        DebitPostedEvent event = aggregate.debit(new Money(cmd.amount(), "IDR"));
        return new DebitResponse(event.eventId(), event.accountNumber(), aggregate.balance().amount());
    }

    @ExceptionHandler({IllegalArgumentException.class, IllegalStateException.class})
    public ProblemDetail handleDomainViolation(RuntimeException ex) {
        HttpStatus status = ex instanceof IllegalStateException ? HttpStatus.UNPROCESSABLE_ENTITY : HttpStatus.BAD_REQUEST;
        ProblemDetail detail = ProblemDetail.forStatusAndDetail(status, ex.getMessage());
        detail.setTitle("Pelanggaran Aturan Domain");
        detail.setType(URI.create("https://bank-kenari.local/errors/domain-violation"));
        return detail;
    }
}
```

Pemisahan `IllegalArgumentException` (HTTP `400 Bad Request`) dan `IllegalStateException` (HTTP `422 Unprocessable Entity`) di `handleDomainViolation` menghasilkan JSON RFC 9457 dengan field `type`, `title`, `status`, dan `detail`. Ketika mitra SNAP atau frontend teller menerima status `400`, mereka tahu payload yang dikirim cacat secara format (misalnya nomor rekening gagal Luhn `BR-36` atau nominal negatif). Sebaliknya, status `422` memberi sinyal bahwa format request sudah valid, tetapi ditolak oleh state rekening saat ini (misalnya saldo kurang `BR-04` atau limit harian terlewati `BR-08`), sehingga request tidak boleh di-retry tanpa perubahan nominal atau persetujuan supervisor.

Perlu dicatat secara eksplisit bahwa `ConcurrentHashMap` di `DddController` adalah **simulasi in-memory lokal** untuk keperluan lab agar Anda dapat menjalankan aplikasi tanpa PostgreSQL. Pada aplikasi production Bank Kenari, penyimpanan rekening digantikan oleh Repository yang mem-persist ke PostgreSQL dengan locking transaksi, serta perlu sinkronisasi per-rekening agar dua request concurrent ke rekening yang sama tidak saling menimpa `dailyDebited` atau `balance`.

### Langkah 5 · Memverifikasi aturan domain dengan test

`BankDddApplicationTests.java` menguji dua skenario utama: validasi domain murni (Luhn + jurnal seimbang) dan integrasi HTTP lewat `MockMvc` yang membuktikan pelanggaran `BR-08` menghasilkan HTTP `422` dengan body `ProblemDetail`. Pada skenario kedua, test melakukan dua panggilan berurutan ke rekening `9010000017` yang saldo awalnya Rp 15.000.000: debit pertama Rp 2.500.000 berhasil dan menyisakan saldo `12500000.00` (akumulasi harian menjadi Rp 2.500.000), lalu debit kedua Rp 8.000.000 membuat proyeksi harian menjadi Rp 10.500.000 sehingga langsung ditolak dengan status `422` dan `title` `"Pelanggaran Aturan Domain"` tanpa mengubah saldo maupun akumulasi harian.

```java
// File: kode/bank-ddd/src/test/java/com/example/belajar/ddd/BankDddApplicationTests.java
    @Test
    void luhnDanJurnalSeimbangTervalidasiDiDomain() {
        AccountNumber debitAcc = new AccountNumber("9010000017");
        AccountNumber creditAcc = new AccountNumber("9020000015");

        JournalEntryAggregate journal = JournalEntryAggregate.balanced("JRN-001", List.of(
                new JournalLine(debitAcc, EntrySide.DEBIT, Money.idr(250_000L)),
                new JournalLine(creditAcc, EntrySide.CREDIT, Money.idr(250_000L))
        ));
        assertThat(journal.lines()).hasSize(2);

        assertThatThrownBy(() -> new AccountNumber("9010000018"))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Luhn");
    }

    @Test
    void endpointDebitMenolakPelanggaranLimitHarianDenganProblemDetail() throws Exception {
        mockMvc.perform(post("/api/ddd/accounts/9010000017/debit")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"amount\": 2500000}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.remainingBalance").value(12500000.00));

        mockMvc.perform(post("/api/ddd/accounts/9010000017/debit")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"amount\": 8000000}"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.title").value("Pelanggaran Aturan Domain"));
    }
```

### Menjalankan dan menguji

Dari root folder modul `02-spring-boot/bagian-4-arsitektur/36-domain-driven-design/`, jalankan skrip uji PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Atau jalankan langsung menggunakan Maven Wrapper dari dalam folder `kode\bank-ddd\`:

```powershell
cd .\kode\bank-ddd
.\mvnw.cmd test
```

Hasil yang diharapkan di terminal (bagian akhir keluaran):

```text
:: Spring Boot ::                (v4.2.0)

... INFO ... BankDddApplicationTests : Started BankDddApplicationTests ...
LULUS bank-ddd
```

Untuk menjalankan aplikasi HTTP secara lokal dan menguji endpoint `/api/ddd/accounts/9010000017/debit`:

```powershell
cd .\kode\bank-ddd
.\mvnw.cmd spring-boot:run
```

Lalu di terminal PowerShell terpisah, kirim request debit yang valid dan yang melampaui limit harian:

```powershell
Invoke-RestMethod -Method Post -Uri "http://localhost:8080/api/ddd/accounts/9010000017/debit" `
  -ContentType "application/json" -Body '{"amount": 2500000}'
```

## Konvensi & best practice production

> [!IMPORTANT]
> **Di production:** Jangan pernah mengekspos `setBalance(BigDecimal)` atau `getEntries().add(...)` dari Aggregate Root. `AccountAggregate` hanya menyediakan `debit(...)` dan `credit(...)`, sedangkan `JournalEntryAggregate` hanya menerima entri mutasi melalui factory `balanced(...)` yang memverifikasi total debit sama dengan total credit (`BR-02`).

Saat membawa model domain dari simulasi modul ini ke sistem production Bank Kenari dengan PostgreSQL, JPA, dan Spring Modulith, perhatikan praktik standar berikut:

1. **Pisahkan domain event dengan mekanisme `AbstractAggregateRoot` atau Outbox:** Di produksi, jangan langsung mem-publish event ke Kafka dari dalam Aggregate. Kumpulkan event di Aggregate Root (atau gunakan `AbstractAggregateRoot<T>` milik Spring Data), lalu simpan ke tabel outbox dalam transaksi `@Transactional` yang sama dengan penyimpanan Aggregate. Dengan begitu, tidak ada event hantu saat transaksi database di-rollback.
2. **Gunakan abstraksi `Clock` untuk aturan berbasis waktu:** Pada `AccountAggregate`, `DebitPostedEvent` di contoh lab memakai `Instant.now()` dan `dailyDebited` belum mereset per pergantian hari bisnis (`BusinessDate`). Di production, injeksikan `Clock` (atau teruskan `BusinessDate` sebagai parameter `debit(Money amount, BusinessDate businessDate)`) agar unit test bisa mensimulasikan pergantian hari dan transaksi tepat pukul 23:59 WIB tanpa bergantung pada jam sistem operasi.
3. **Lindungi Aggregate dari race condition dengan locking:** Dua request debit paralel pada `AccountAggregate` yang sama bisa sama-sama membaca saldo Rp 15.000.000 dan meloloskan total debit Rp 16.000.000 melewati batas harian `BR-08`. Di JPA, pasang kolom `@Version` untuk optimistic locking (dengan mekanisme retry yang aman dan idempotent) atau gunakan `SELECT ... FOR UPDATE` (pessimistic write lock) saat memutasi saldo rekening panas.
4. **Pisahkan unit test domain dari integration test Spring:** Karena Value Object (`Money`, `AccountNumber`) dan Aggregate (`AccountAggregate`, `JournalEntryAggregate`) di `kode/bank-ddd` murni Java tanpa dependency Spring, uji seluruh cabang aturan bisnis (`BR-02`, `BR-04`, `BR-08`, `BR-36`) menggunakan JUnit 5 biasa yang berjalan dalam hitungan milidetik. Gunakan `@SpringBootTest` + `MockMvc` secara selektif untuk memverifikasi kontrak HTTP, routing, dan serialisasi `ProblemDetail`.
5. **Jaga kemurnian domain sesuai gaya arsitektur tim:** Pada pendekatan Hexagonal atau Clean Architecture (seperti yang Anda pelajari di Modul 35), model domain (`AccountAggregate`) tidak perlu memakai anotasi `@Entity` sama sekali dan dipetakan ke entity JPA terpisah di layer adapter persistence. Pada pendekatan pragmatis dengan Spring Data JPA, `@Entity` boleh dipasang langsung di Aggregate asalkan constructor default `protected` hanya dipakai oleh JPA dan seluruh mutasi publik tetap melewati method bisnis.
6. **Tetapkan konvensi package dan exception domain yang konsisten:** Di repository tim Indonesia, identifier kode tetap memakai bahasa Inggris (`AccountAggregate`, `JournalEntryAggregate`, `DebitPostedEvent`), sementara pesan kesalahan untuk pengguna atau log audit boleh memakai bahasa Indonesia yang jelas. Pastikan juga exception domain memiliki hierarki yang terprediksi (misalnya `DomainRuleViolationException` terpisah dari `IllegalStateException` generik milik JDK) agar `@RestControllerAdvice` tidak salah menangkap bug library lain sebagai error bisnis `422`.

## Kesalahan umum (anti-pattern)

### 1. Mengekspos setter publik dan memindahkan logika ke Service

```java
// File: Contoh salah — Anemic Domain Model (bukan dari kode/)
public class AccountEntity {
    private BigDecimal balance;
    public BigDecimal getBalance() { return balance; }
    public void setBalance(BigDecimal balance) { this.balance = balance; }
}
```

Akibatnya: setiap developer di channel berbeda (teller, ATM, SNAP BI, batch EOD) harus mengingat seluruh aturan bisnis secara manual sebelum memanggil `setBalance(...)`. Satu developer yang lupa mengecek `BR-04` atau `BR-08` langsung membuka celah saldo negatif atau penarikan melewati batas harian di production.

```java
// File: kode/bank-ddd/src/main/java/com/example/belajar/ddd/BankingAggregates.java
        public DebitPostedEvent debit(Money amount) {
            if (amount.amount().compareTo(BigDecimal.ZERO) <= 0) {
                throw new IllegalArgumentException("Nominal debit harus lebih dari nol");
            }
            Money projectedDaily = dailyDebited.add(amount);
            if (projectedDaily.isGreaterThan(DAILY_DEBIT_LIMIT)) {
                throw new IllegalStateException("Melebihi limit debit harian Rp 10.000.000 (BR-08)");
            }
            this.balance = this.balance.subtract(amount);
            this.dailyDebited = projectedDaily;
            return new DebitPostedEvent(UUID.randomUUID().toString(), accountNumber.value(), amount.amount(), Instant.now());
        }
```

### 2. Menghubungkan antar-Aggregate dengan referensi objek JPA langsung

```java
// File: Contoh salah — Coupling graf objek antar-Aggregate (bukan dari kode/)
@Entity
public class JournalLineEntity {
    @ManyToOne(fetch = FetchType.EAGER)
    private AccountAggregate account; // Menarik seluruh state AccountAggregate ke transaksi jurnal
}
```

Akibatnya: setiap kali memuat atau menyimpan jurnal, ORM ikut menarik, melacak, dan berpotensi mengunci `AccountAggregate` di luar batas tanggung jawabnya. Pada transaksi transfer yang menyentuh dua rekening sekaligus, graf objek yang saling terhubung memperbesar risiko deadlock dan memaksa seluruh tim berbagi satu skema database yang kaku.

```java
// File: kode/bank-ddd/src/main/java/com/example/belajar/ddd/BankingAggregates.java
    public record JournalLine(AccountNumber accountNumber, EntrySide side, Money amount) {
    }
```

> [!WARNING]
> **Jebakan:** Mengaitkan antar-aggregate menggunakan referensi objek JPA langsung (`@ManyToOne AccountAggregate`) membuat batas transaksi membesar dan memicu lock contention di database. Referensikan aggregate lain cukup lewat ID (`AccountNumber` atau `AccountId`) dan koordinasikan reaksi lintas-aggregate lewat [Domain Event](../../../05-lampiran/glosarium.md#domain-event).

### 3. Memakai `double` atau `BigDecimal` tanpa normalisasi `scale` untuk uang

```java
// File: Contoh salah — Ketidakpastian presisi dan equals() pada BigDecimal (bukan dari kode/)
public record RawMoney(BigDecimal amount, String currency) {}
// new RawMoney(new BigDecimal("1000"), "IDR").equals(new RawMoney(new BigDecimal("1000.00"), "IDR")) -> FALSE!
```

Akibatnya: komparasi kesetaraan Value Object di unit test maupun deduplikasi di `Set`/`Map` gagal secara diam-diam karena `BigDecimal.equals()` membandingkan skala (`0` vs `2`). Lebih parah lagi, memakai `double` atau `float` menghasilkan error pembulatan biner seperti `0.1 + 0.2 = 0.30000000000000004` yang tidak pernah bisa diterima di akuntansi perbankan.

```java
// File: kode/bank-ddd/src/main/java/com/example/belajar/ddd/BankingValueObjects.java
        public Money {
            Objects.requireNonNull(amount, "Nominal wajib diisi");
            Objects.requireNonNull(currency, "Mata uang wajib diisi");
            if (currency.isBlank()) {
                throw new IllegalArgumentException("Mata uang tidak boleh kosong");
            }
            amount = amount.setScale(2, RoundingMode.HALF_UP);
            if (amount.compareTo(BigDecimal.ZERO) < 0) {
                throw new IllegalArgumentException("Nominal uang tidak boleh negatif");
            }
        }
```

### 4. Menaruh validasi domain hanya di Request DTO Controller

```java
// File: Contoh salah — Validasi hanya di DTO REST (bukan dari kode/)
public record DebitRequestDto(
    @Pattern(regexp = "\\d{10}") String accountNumber,
    @Positive BigDecimal amount
) {}
```

Akibatnya: validasi hanya berjalan jika request datang lewat controller REST dengan `@Valid`. Ketika request datang dari consumer Kafka, job Spring Batch EOD, atau adapter ISO 8583 yang tidak melewati controller REST tersebut, nomor rekening salah Luhn (`9010000018`) atau nominal negatif tetap lolos ke domain inti. Validasi sintaks ringan boleh ada di DTO untuk respons cepat, tetapi **aturan domain wajib hidup di dalam Value Object dan Aggregate**.

### 5. Menumpuk koleksi riwayat transaksi tak terbatas di dalam Aggregate Root

```java
// File: Contoh salah — Koleksi riwayat tumbuh tanpa batas di Aggregate (bukan dari kode/)
public class BloatedAccountAggregate {
    private AccountNumber accountNumber;
    private Money balance;
    private final List<JournalLine> allHistoricalMutations = new ArrayList<>();
}
```

Akibatnya: setiap kali `BloatedAccountAggregate` dimuat dari database untuk melakukan satu penarikan ATM, seluruh riwayat mutasi selama bertahun-tahun ikut dimuat ke memori JVM. Semakin aktif sebuah rekening, semakin lambat setiap transaksinya, hingga berujung pada `OutOfMemoryError` atau timeout transaksi. Simpan hanya ringkasan state yang dibutuhkan untuk menegakkan invariant saat ini (`balance` dan `dailyDebited`), sedangkan riwayat mutasi lengkap dicatat pada `JournalEntryAggregate` terpisah yang berelasi lewat `AccountNumber`.

## Di dunia nyata

Di **Bank Kenari (PT Bank Kenari Nusantara)**, transaksi finansial tidak pernah hanya datang dari satu aplikasi web. Dalam satu hari kerja, Core Ledger menerima perintah mutasi dari empat sumber sekaligus: teller cabang lewat portal internal, nasabah yang menarik tunai di jaringan ATM (ISO 8583), transaksi QRIS dan BI-FAST dari mitra Open API (SNAP BI), serta job batch akhir hari (EOD) yang memposting akrual bunga dan biaya administrasi.

Dengan memisahkan Bounded Context melalui Context Map, tim Payment Gateway di Bank Kenari tidak perlu mengubah kode inti rekening ketika standar pesan SNAP BI merilis versi payload baru—mereka cukup memperbarui Anti-Corruption Layer yang memetakan JSON mitra menjadi `AccountNumber` dan `Money`. Di sisi lain, tim Core Ledger memiliki jaminan tunggal bahwa di mana pun perintah `debit(...)` dipanggil—baik dari REST controller, adapter ISO 8583, maupun consumer event—tidak ada satu transaksi pun yang bisa menembus saldo minimum `BR-04`, limit harian `BR-08`, atau meninggalkan jurnal akuntansi yang tidak seimbang `BR-02`.

Skenario nyata yang paling sering menguji ketangguhan model domain ini terjadi saat proses tutup hari (End-of-Day / EOD) di kantor pusat Jakarta sementara nasabah di Makassar (WITA) atau Jayapura (WIT) masih melakukan tarik tunai di ATM. Karena Core Ledger menyimpan waktu dalam UTC dan memisahkan konsep `BusinessDate` dari jam sistem, batas penarikan harian `BR-08` tetap dihitung secara konsisten terhadap tanggal bisnis bank, sedangkan adapter ISO 8583 cukup menerjemahkan kode error domain menjadi response code ATM standar (`51` untuk saldo tidak cukup atau `61` untuk melebihi limit penarikan) tanpa pernah menyentuh logika perhitungan saldo secara langsung.

Pola pemisahan konteks dan Aggregate ini juga menjadi fondasi langsung saat sistem berevolusi di modul berikutnya menjadi Modular Monolith dengan Spring Modulith, karena batas paket dan kontrak event antar-konteks sudah terdefinisi dengan rapi sejak level model domain.

## Latihan

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/` terlebih dahulu, lalu jalankan masing-masing dengan Java single-file launcher (`java -ea <NamaFile>.java`) pada JDK 25:

1. **[Dasar]** Buat Value Object `Money` immutable menggunakan Java `record` (`BigDecimal amount`, `String currency`) yang menormalisasi skala 2 angka desimal, menolak mata uang berbeda saat `add`/`subtract`, serta menolak nilai negatif maupun saldo kurang. Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md).
   - *Kriteria selesai:* Perintah `java -ea MoneyValueObject.java` di `solusi/latihan-1/` mencetak `LULUS: MoneyValueObject` tanpa `AssertionError`.
2. **[Dasar]** Implementasikan Value Object `AccountNumber` yang memvalidasi tepat 10 digit angka dan lolos checksum Luhn (`BR-36`), menerima `"9010000017"` dan `"9020000015"`, serta menolak `"9010000018"`. Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md).
   - *Kriteria selesai:* Perintah `java -ea AccountNumberLuhnVo.java` di `solusi/latihan-2/` mencetak `LULUS: AccountNumberLuhnVo`.
3. **[Menengah]** Bangun `AccountAggregate` tanpa setter publik dengan method `debit()` yang menjaga saldo non-negatif (`BR-04`) dan batas debit harian Rp 10.000.000 (`BR-08`), lalu mengembalikan `DebitPostedEvent` saat berhasil. Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md).
   - *Kriteria selesai:* Perintah `java -ea AccountAggregateGuard.java` di `solusi/latihan-3/` mencetak `LULUS: AccountAggregateGuard`.
4. **[Tantangan]** Buat factory method `JournalEntry.balanced(...)` untuk pembukuan double-entry (`BR-02`) yang menolak pembuatan jurnal apabila jumlah baris kurang dari 2 atau total debit tidak sama dengan total credit, serta membungkus daftar baris secara immutable. Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md).
   - *Kriteria selesai:* Perintah `java -ea BalancedJournalFactory.java` di `solusi/latihan-4/` mencetak `LULUS: BalancedJournalFactory`.

## Ringkasan

- **Rich Domain Model** mencegah Anemic Domain Model dengan memindahkan aturan bisnis (`BR-04`, `BR-08`, `BR-02`, `BR-36`) dari service prosedural ke dalam Value Object dan Aggregate Root.
- **Strategic DDD** membagi sistem besar ke dalam Bounded Context yang memiliki Ubiquitous Language sendiri dan dihubungkan lewat Context Map serta Anti-Corruption Layer agar istilah eksternal tidak mencemari domain inti.
- **Value Object** di Java paling tepat dimodelkan sebagai `record` immutable dengan validasi di compact constructor dan normalisasi `BigDecimal.setScale(2, RoundingMode.HALF_UP)`.
- **Aggregate Root** menjaga batas konsistensi transaksi: seluruh perubahan state harus melewati method bisnis eksplisit tanpa setter publik, dan referensi ke aggregate lain cukup memakai ID-nya.
- **Domain Event** (`DebitPostedEvent`) memisahkan efek samping lintas-aggregate secara bersih; di lab modul ini dikembalikan langsung secara in-memory, sedangkan di production dikirim secara andal melalui Transactional Outbox.
- **Problem Details (RFC 9457)** memetakan pelanggaran validasi input ke HTTP `400` dan pelanggaran invariant domain ke HTTP `422`.

## Referensi resmi

- [Java Language Specification & Records Guide (JDK 25)](https://docs.oracle.com/en/java/javase/25/language/records.html)
- [Java SE 25 BigDecimal API Documentation](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/math/BigDecimal.html)
- [Spring Framework — Error Responses & Problem Details (RFC 9457)](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-ann-rest-exceptions.html)
- [Spring Data JPA — Domain Events from Aggregates](https://docs.spring.io/spring-data/jpa/reference/repositories/core-extensions.html#core.domain-events)
- [RFC 9457 — Problem Details for HTTP APIs](https://www.rfc-editor.org/rfc/rfc9457)
- [Domain-Driven Design Reference — Eric Evans](https://www.domainlanguage.com/ddd/reference/)

## Checkpoint capstone

Terapkan pola dari modul ini ke [Capstone Mini Core Banking Milestone M3](../../capstone-core-banking/README.md):

- [ ] `AccountAggregate` dan `JournalEntryAggregate` di capstone tidak mengekspos setter saldo atau list mutasi publik, seluruh mutasi melewati `debit()`, `credit()`, dan factory `balanced(...)`.
- [ ] `Money` (`BigDecimal` dengan scale eksplisit) dan `AccountNumber` (Luhn `BR-36`) dipakai konsisten sebagai Value Object di konteks Account dan Transaction.
- [ ] Batas Bounded Context dan Anti-Corruption Layer untuk channel eksternal (ISO 8583 / SNAP BI) terpetakan jelas tanpa membocorkan model protokol luar ke Core Ledger.
- [ ] Pengujian modul `kode/uji.ps1` dan seluruh latihan `solusi/latihan-1..4` lulus tanpa error.

---

← [35 · Arsitektur aplikasi](../35-arsitektur-aplikasi/README.md) · [Bagian IV](../README.md) · [Silabus](../../../SILABUS.md) · [37 · Modular monolith](../37-modular-monolith/README.md) →
