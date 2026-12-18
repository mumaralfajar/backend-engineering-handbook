# Modul 37 — Modular Monolith & Spring Modulith

> **Track:** Spring Boot (Java) · **Bagian IV:** Arsitektur · **Level:** Lanjut · **Estimasi:** ±7 jam
>
> **Prasyarat:** [Modul 36 · Domain-Driven Design](../36-domain-driven-design/README.md)

Pada modul sebelumnya, **Bank Kenari (PT Bank Kenari Nusantara)** sudah memodelkan domain inti perbankan menggunakan [Bounded Context](../../../05-lampiran/glosarium.md#bounded-context), Entity, Value Object, dan Aggregate Root agar aturan bisnis seperti validasi saldo minimum (`BR-04`) tidak tersebar di controller. Namun, model domain yang rapi di level class belum cukup melindungi arsitektur aplikasi jika seluruh modul masih bebas saling mengimpor repository, service internal, atau entity JPA milik konteks lain. Begitu tim bertambah besar dan fitur seperti approval maker-checker, audit trail, payment gateway SNAP/BI-FAST, serta batch End-of-Day (EOD) dikembangkan paralel, batas antar-konteks mudah runtuh kembali menjadi monolith yang kusut.

Modul ini membahas cara menyusun [Modular Monolith](../../../05-lampiran/glosarium.md#modular-monolith) di ekosistem Spring Boot dan Java 25 dengan konvensi Spring Modulith. Anda akan memisahkan aplikasi berdasarkan kapabilitas bisnis ([Package by Feature](../../../05-lampiran/glosarium.md#package-by-feature)), menyembunyikan detail implementasi di sub-package `internal`, mengekspos kontrak resmi lewat Public API, menghubungkan modul secara longgar menggunakan [Domain Event](../../../05-lampiran/glosarium.md#domain-event), serta menegakkan batas modul dan bebas [Circular Dependency](../../../05-lampiran/glosarium.md#circular-dependency) secara otomatis melalui verifikasi di suite test.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Merancang struktur package berbasis [Package by Feature](../../../05-lampiran/glosarium.md#package-by-feature) untuk memisahkan [Bounded Context](../../../05-lampiran/glosarium.md#bounded-context) Bank Kenari tanpa memecah unit deployment sebelum waktunya.
2. Menerapkan enkapsulasi modul melalui root Public API dan sub-package `internal`, lalu memverifikasi kepatuhan batas modul secara otomatis di build test.
3. Mendeteksi dan memutus [Circular Dependency](../../../05-lampiran/glosarium.md#circular-dependency) antar-modul dengan mengganti ketergantungan dua arah menjadi komunikasi berbasis [Domain Event](../../../05-lampiran/glosarium.md#domain-event).
4. Membedakan simulasi in-memory pada lab lokal (`ApplicationEventPublisher` dan `CopyOnWriteArrayList`) dengan mekanisme Event Publication Registry serta [Outbox Pattern](../../../05-lampiran/glosarium.md#outbox-pattern) di infrastruktur production.
5. Menentukan kriteria teknis kapan sebuah modul tetap dipertahankan di dalam modular monolith dan kapan siap diekstrak menjadi microservice terpisah.

## Konsep

### Masalah yang diselesaikan

Pada [Monolith](../../../05-lampiran/glosarium.md#monolith) berlapis klasik (`controller/`, `service/`, `repository/`), seluruh kode aplikasi dikelompokkan berdasarkan peran teknisnya, bukan berdasarkan kapabilitas bisnis. Struktur seperti ini tampak rapi di awal proyek ketika jumlah tabel masih sedikit. Namun seiring bertambahnya fitur di Bank Kenari, setiap service mulai menyuntikkan repository dari domain lain secara langsung: `TransactionService` memanggil `AccountRepository.save(...)`, `BatchEodService` mengakses tabel internal `AuditLog`, dan `CustomerService` ikut membaca baris transaksi.

Akibatnya muncul tiga masalah struktural yang mahal di production:

1. **Ketergantungan tersembunyi (implicit coupling):** Perubahan skema tabel atau invariant di modul `account` bisa mematahkan query di modul `batch` atau `transaction` karena tidak ada batas kontrak yang disepakati.
2. **Siklus ketergantungan (circular dependency):** Modul `A` memanggil `B`, lalu seorang developer menambahkan ketergantungan dari `B` kembali ke `A`. Saat aplikasi mulai membesar, IoC container Spring gagal menyusun graf bean atau memaksa tim memakai workaround rapuh seperti `@Lazy`.
3. **Mustahil diekstrak bertahap:** Ketika beban notifikasi atau gateway pembayaran meningkat dan tim ingin memisahkannya menjadi service terpisah, kode mereka sudah terlanjur terikat erat ke session JPA dan tabel milik modul inti.

Sebaliknya, langsung memecah sistem yang batas domainnya belum stabil menjadi puluhan microservices juga berisiko tinggi. Anda harus menanggung latensi jaringan, distributed transaction, konsistensi eventual, dan kompleksitas deployment sejak hari pertama. Jika batas domainnya keliru, hasilnya bukan microservices yang lincah, melainkan [Distributed Monolith](../../../05-lampiran/glosarium.md#distributed-monolith) yang tetap harus di-deploy bersamaan tetapi jauh lebih lambat dan sulit di-debug.

[Modular Monolith](../../../05-lampiran/glosarium.md#modular-monolith) mengambil jalan tengah yang pragmatis: aplikasi tetap di-build dan di-deploy sebagai satu artefak JAR yang sederhana, tetapi secara internal dipecah menjadi modul-modul bisnis yang terisolasi tegas. Batas modul itu tidak sekadar kesepakatan lisan di dokumen arsitektur, melainkan aturan yang diverifikasi secara otomatis oleh test setiap kali kode di-build.

### Package by Feature dan batas modul

Langkah pertama membangun modular monolith adalah meninggalkan `package-by-layer` dan beralih ke [Package by Feature](../../../05-lampiran/glosarium.md#package-by-feature). Pada `package-by-layer`, ketika Anda ingin memahami atau mengubah alur transfer dana, Anda harus melompat antar-folder `controller/`, `service/`, `repository/`, dan `dto/` yang mencampuradukkan kode nasabah, rekening, transaksi, dan audit dalam satu tempat.

Pada `package-by-feature`, seluruh komponen yang melayani satu kapabilitas bisnis dikelompokkan di bawah satu root package modul yang berada tepat satu tingkat di bawah package utama aplikasi (`@SpringBootApplication`). Dalam konvensi Spring Modulith, jika class utama berada di `com.example.belajar.modulith`, maka setiap sub-package langsung di bawahnya—seperti `account` dan `transaction`—otomatis dikenali sebagai **Application Module** tersendiri.

```mermaid
flowchart LR
    TX["Modul: transaction"] --> API["account.AccountPublicApi (Publik)"]
    API --> INT["account.internal.AccountLedgerStore (Tersembunyi)"]
    TX -. "DILARANG akses langsung" .-> INT
    TX -- "TransferPostedEvent" --> AUDIT["Modul: audit"]
```

Struktur package ini memberi dua keuntungan langsung:

- **Kohesi tinggi:** Semua kode yang berubah karena alasan bisnis yang sama—misalnya aturan pembukuan rekening—berada di satu folder modul `account`. Anda tidak perlu membuka lima folder teknis terpisah hanya untuk meninjau satu fitur.
- **Peta arsitektur langsung dari struktur folder:** Developer baru yang membuka repositori Bank Kenari langsung melihat delapan modul bisnis (`customer`, `account`, `transaction`, `approval`, `audit`, `paymentgateway`, `batch`, `shared`), bukan puluhan folder teknis generik.

Jika sebuah modul memiliki banyak class sehingga kontrak publiknya terasa sesak di root package, Spring Modulith menyediakan anotasi `@NamedInterface` untuk membuka sub-package tertentu secara eksplisit (misalnya `account.api` atau `account.spi`) tanpa membuka `account.internal`. Secara default, tanpa `@NamedInterface`, hanya tipe yang berada tepat di root package modul yang dianggap sebagai bagian dari Public API modul tersebut.

| Dimensi | Package by Layer | Package by Feature (Tanpa Verifier) | Modular Monolith (Spring Modulith) |
|---|---|---|---|
| **Pengelompokan folder** | `controller/`, `service/`, `repository/` | `account/`, `transaction/`, `audit/` | `account/` (`internal/`), `transaction/` (`internal/`) |
| **Batas akses modul** | Tidak ada; semua layer bebas saling impor | Konvensi folder; masih rawan impor lintas internal | Ditegakkan otomatis lewat test arsitektur (`verify()`) |
| **Risiko refactor ke service** | Sangat tinggi (harus membedah seluruh layer) | Sedang (tergantung disiplin tim menjaga batas) | Rendah (kontrak API dan event sudah terisolasi sejak awal) |

### Enkapsulasi sub-package `internal` dan Public API

Di bahasa Java, access modifier `public` membuat sebuah class bisa diimpor dari package mana pun di dalam classpath yang sama. Sementara itu, modifier default (`package-private`) hanya membatasi akses dalam satu package persis, tidak mencakup sub-package di bawahnya. Artinya, jika `AccountPublicApi` berada di `com.example.belajar.modulith.account` dan `AccountLedgerStore` berada di `com.example.belajar.modulith.account.internal`, maka `AccountLedgerStore` terpaksa diberi modifier `public` agar bisa diakses oleh `AccountPublicApi` di package induknya.

Di sinilah celah arsitektur sering terjadi: karena `AccountLedgerStore` berstatus `public` di level compiler Java, tidak ada yang mencegah `TransactionModuleService` di modul `transaction` untuk mengimpornya langsung dan memodifikasi saldo tanpa melewati validasi bisnis.

Spring Modulith menutup celah ini dengan konvensi **sub-package `internal`**:

1. **Root package modul (`account`):** Berisi kontrak publik yang sengaja diekspos ke modul lain, seperti `AccountPublicApi`, DTO input/output, atau definisi Domain Event modul tersebut.
2. **Sub-package `internal` (`account.internal`):** Berisi detail implementasi privat—seperti `AccountLedgerStore`, entity JPA, repository database, dan helper kalkulasi internal. Modul lain **dilarang keras** mengimpor tipe apa pun dari sub-package `internal` milik modul lain.

Perhatikan bagaimana `AccountLedgerStore` diisolasi di `account.internal` untuk menyimpan dan memutasi saldo rekening:

```java
// File: kode/bank-modulith/src/main/java/com/example/belajar/modulith/account/internal/AccountLedgerStore.java
package com.example.belajar.modulith.account.internal;

import java.math.BigDecimal;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Component;

@Component
public class AccountLedgerStore {
    private final Map<String, BigDecimal> balances = new ConcurrentHashMap<>();

    public AccountLedgerStore() {
        balances.put("9010000017", new BigDecimal("10000000"));
        balances.put("9020000015", new BigDecimal("2500000"));
    }

    public BigDecimal findBalance(String accountNumber) {
        BigDecimal balance = balances.get(accountNumber);
        if (balance == null) {
            throw new IllegalArgumentException("Rekening tidak ditemukan: " + accountNumber);
        }
        return balance;
    }

    public BigDecimal debit(String accountNumber, BigDecimal amount) {
        BigDecimal current = findBalance(accountNumber);
        if (current.compareTo(amount) < 0) {
            throw new IllegalStateException("Saldo tidak mencukupi (BR-04)");
        }
        BigDecimal updated = current.subtract(amount);
        balances.put(accountNumber, updated);
        return updated;
    }

    public BigDecimal credit(String accountNumber, BigDecimal amount) {
        BigDecimal current = findBalance(accountNumber);
        BigDecimal updated = current.add(amount);
        balances.put(accountNumber, updated);
        return updated;
    }
}
```

> [!NOTE]
> `AccountLedgerStore` pada lab `kode/bank-modulith/` menggunakan `ConcurrentHashMap` in-memory agar proyek bisa di-build dan diuji secara offline tanpa database eksternal. Pada sistem production Bank Kenari, peran store internal ini dipegang oleh repository PostgreSQL/JPA yang berjalan di dalam transaksi database dan memakai locking yang deterministik.

Untuk berinteraksi dengan modul `account`, modul lain hanya boleh memanggil `AccountPublicApi` di root package `account`. Facade publik ini memvalidasi kontrak masukan sebelum mendelegasikan mutasi ke store internal:

```java
// File: kode/bank-modulith/src/main/java/com/example/belajar/modulith/account/AccountPublicApi.java
package com.example.belajar.modulith.account;

import com.example.belajar.modulith.account.internal.AccountLedgerStore;
import java.math.BigDecimal;
import org.springframework.stereotype.Service;

@Service
public class AccountPublicApi {
    private final AccountLedgerStore ledgerStore;

    public AccountPublicApi(AccountLedgerStore ledgerStore) {
        this.ledgerStore = ledgerStore;
    }

    public BigDecimal getBalance(String accountNumber) {
        return ledgerStore.findBalance(accountNumber);
    }

    public BigDecimal postTransfer(String fromAccount, String toAccount, BigDecimal amount) {
        if (amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Nominal transfer harus lebih dari nol");
        }
        BigDecimal newSourceBalance = ledgerStore.debit(fromAccount, amount);
        ledgerStore.credit(toAccount, amount);
        return newSourceBalance;
    }
}
```

Mengapa pemisahan ini penting? Karena suatu hari Bank Kenari bisa mengganti struktur penyimpanan `AccountLedgerStore`—misalnya memecah saldo menjadi saldo buku dan saldo tertahan (`hold`) atau memindahkan data dari `ConcurrentHashMap` ke tabel PostgreSQL terpartisi—tanpa mengubah satu baris pun kode di modul `transaction`, selama kontrak `AccountPublicApi` tetap kompatibel.

### Verifikasi batas modul dan deteksi circular dependency

Compiler Java (`javac`) dan Maven secara default **tidak menolak** class di modul `transaction` yang mengimpor class dari `account.internal`, dan juga tidak otomatis menggagalkan kompilasi hanya karena dua package saling bergantung secara siklik. Jika penegakan batas hanya mengandalkan disiplin developer saat code review, pelanggaran pasti lolos ketika deadline mendesak.

Karena itu, aturan arsitektur harus diubah menjadi **automated architecture test** yang berjalan di pipeline CI bersama unit test biasa. Terdapat beberapa pendekatan untuk menegakkan batas modul di Java:

| Pendekatan | Mekanisme Penegakan | Kelebihan | Kekurangan / Trade-off |
|---|---|---|---|
| **Konvensi manual** | Kesepakatan tim & code review | Nol setup tambahan | Mudah dilanggar saat proyek membesar atau ada anggota baru |
| **Reflection verifier (`ModuleBoundaryVerifier`)** | Memeriksa field & constructor komponen saat test | Ringan, nol dependency eksternal (cocok untuk lab offline) | Tidak memeriksa pemanggilan static method atau tipe lokal di dalam body method |
| **Spring Modulith + ArchUnit** | `ApplicationModules.of(App.class).verify()` menganalisis bytecode | Memeriksa seluruh bytecode: field, constructor, method body, anotasi, dan deteksi siklus graf modul | Menambah dependency `spring-modulith-starter-core` dan waktu pemindaian bytecode saat test |
| **Maven Multi-Module (`pom.xml`)** | Setiap modul menjadi sub-project Maven terpisah | Enkapsulasi keras di waktu kompilasi (`javac` menolak dependency tak terdaftar & siklus) | Overhead konfigurasi `pom.xml` lebih tinggi, refactor lintas modul lebih kaku |

Pada proyek lab `kode/bank-modulith/`, kita mengimplementasikan `ModuleBoundaryVerifier` berbasis Java Reflection agar Anda dapat melihat langsung mekanisme dasar di balik verifikasi batas modul tanpa membutuhkan dependency eksternal:

```java
// File: kode/bank-modulith/src/main/java/com/example/belajar/modulith/ModuleBoundaryVerifier.java
package com.example.belajar.modulith;

import java.lang.reflect.Constructor;
import java.lang.reflect.Field;
import java.util.ArrayList;
import java.util.List;

public final class ModuleBoundaryVerifier {
    private static final String BASE_PACKAGE = "com.example.belajar.modulith.";

    private ModuleBoundaryVerifier() {
    }

    public static List<String> findBoundaryViolations(Class<?>... moduleComponents) {
        List<String> violations = new ArrayList<>();
        for (Class<?> component : moduleComponents) {
            String ownerModule = extractModuleName(component.getPackageName());
            if (ownerModule == null) {
                continue;
            }
            for (Field field : component.getDeclaredFields()) {
                checkDependency(component, ownerModule, field.getType(), violations);
            }
            for (Constructor<?> ctor : component.getDeclaredConstructors()) {
                for (Class<?> paramType : ctor.getParameterTypes()) {
                    checkDependency(component, ownerModule, paramType, violations);
                }
            }
        }
        return violations;
    }

    private static void checkDependency(Class<?> owner, String ownerModule, Class<?> target, List<String> violations) {
        String targetPkg = target.getPackageName();
        String targetModule = extractModuleName(targetPkg);
        if (targetModule == null || ownerModule.equals(targetModule)) {
            return;
        }
        if (targetPkg.contains(".internal")) {
            violations.add(owner.getSimpleName() + " (modul " + ownerModule + ") dilarang mengakses " + target.getName());
        }
    }

    private static String extractModuleName(String packageName) {
        if (!packageName.startsWith(BASE_PACKAGE)) {
            return null;
        }
        String remainder = packageName.substring(BASE_PACKAGE.length());
        int dot = remainder.indexOf('.');
        return dot == -1 ? remainder : remainder.substring(0, dot);
    }
}
```

Selain enkapsulasi `internal`, graf ketergantungan antar-modul wajib berbentuk **Directed Acyclic Graph (DAG)**—tidak boleh ada siklus seperti `transaction -> account -> transaction`. Jika dua modul saling membutuhkan secara sinkron, batas domain Anda kemungkinan besar keliru atau kedua modul tersebut terlalu erat sehingga harus digabung, diekstrak ke modul ketiga, atau salah satu arah komunikasinya diubah menjadi asinkron melalui Domain Event.

Di Spring Modulith versi production, `ApplicationModules.of(BankModulithApplication.class).verify()` secara otomatis menjalankan pemeriksaan ArchUnit atas seluruh class di classpath untuk memastikan:
1. Tidak ada referensi dari luar modul ke package `*.internal.*`.
2. Tidak ada circular dependency antar-modul (dideteksi melalui penelusuran graf berarah, seperti algoritma DFS tiga warna yang akan Anda latih di Latihan 3).
3. Setiap modul hanya mengakses tipe yang berada di root package modul lain atau yang secara eksplisit dibuka lewat `@NamedInterface`.

### Komunikasi antar-modul dengan Domain Event dan Event Publication Registry

Memanggil Public API secara sinkron tepat digunakan untuk operasi yang membutuhkan jawaban langsung dalam satu alur transaksi—misalnya modul `transaction` memanggil `accountApi.postTransfer(...)` untuk mendebit pengirim dan mengkredit penerima sebelum mengembalikan sisa saldo ke client.

Namun, bagaimana dengan modul `audit`, `notification`, atau `risk` (fraud velocity) yang juga harus bereaksi setiap kali transfer berhasil? Jika `TransactionModuleService` menyuntikkan `AuditService`, `NotificationService`, dan `FraudVelocityService` secara langsung, modul `transaction` menjadi sangat gemuk dan rentan gagal hanya karena sistem notifikasi lambat. Lebih buruk lagi, jika suatu saat `audit` perlu membaca ringkasan transaksi, ketergantungan langsung itu berisiko memicu circular dependency.

Solusinya adalah menerbitkan [Domain Event](../../../05-lampiran/glosarium.md#domain-event) berbentuk fakta lampau (`TransferPostedEvent`) melalui `ApplicationEventPublisher`:

```mermaid
sequenceDiagram
    participant Client
    participant TX as TransactionModuleService
    participant API as AccountPublicApi
    participant INT as AccountLedgerStore
    participant PUB as ApplicationEventPublisher
    participant LIS as EventListener / Registry

    Client->>TX: POST /api/modulith/transfers
    TX->>API: postTransfer(from, to, amount)
    API->>INT: debit(from, amount) & credit(to, amount)
    INT-->>API: newSourceBalance
    API-->>TX: remainingSourceBalance
    TX->>PUB: publishEvent(TransferPostedEvent)
    PUB->>LIS: onTransferPosted(event)
    TX-->>Client: 200 OK (TransferResult)
```

Di dalam lab `kode/bank-modulith/`, `TransactionModuleService` memanggil `accountApi.postTransfer(...)`, lalu menerbitkan `TransferPostedEvent` yang ditangkap oleh `@EventListener` dan dicatat ke `CopyOnWriteArrayList`:

```java
// File: kode/bank-modulith/src/main/java/com/example/belajar/modulith/transaction/TransactionModuleService.java
package com.example.belajar.modulith.transaction;

import com.example.belajar.modulith.account.AccountPublicApi;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@Service
@RestController
@RequestMapping("/api/modulith")
public class TransactionModuleService {
    private final AccountPublicApi accountApi;
    private final ApplicationEventPublisher eventPublisher;
    private final List<TransferPostedEvent> publishedEvents = new CopyOnWriteArrayList<>();

    public TransactionModuleService(AccountPublicApi accountApi, ApplicationEventPublisher eventPublisher) {
        this.accountApi = accountApi;
        this.eventPublisher = eventPublisher;
    }

    public record TransferRequest(String fromAccount, String toAccount, BigDecimal amount) {
    }

    public record TransferPostedEvent(String fromAccount, String toAccount, BigDecimal amount, Instant occurredAt) {
    }

    public record TransferResult(BigDecimal remainingSourceBalance, int totalPublishedEvents) {
    }

    @PostMapping("/transfers")
    public TransferResult executeTransfer(@RequestBody TransferRequest req) {
        BigDecimal remaining = accountApi.postTransfer(req.fromAccount(), req.toAccount(), req.amount());
        eventPublisher.publishEvent(new TransferPostedEvent(req.fromAccount(), req.toAccount(), req.amount(), Instant.now()));
        return new TransferResult(remaining, publishedEvents.size());
    }

    @EventListener
    public void onTransferPosted(TransferPostedEvent event) {
        publishedEvents.add(event);
    }

    public List<TransferPostedEvent> publishedEvents() {
        return List.copyOf(publishedEvents);
    }
}
```

Di lingkungan **production**, `@EventListener` biasa memiliki kelemahan penting: ia berjalan sinkron di thread yang sama dan tidak menyimpan jejak jika aplikasi crash di tengah pemrosesan listener asinkron. Jika Anda hanya menggantinya dengan `@Async` + `@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)` tanpa registry persisten, muncul celah baru: transaksi database utama sudah commit, tetapi jika pod Kubernetes mati sepersekian detik sebelum listener selesai memproses event, event tersebut hilang selamanya.

Spring Modulith mengatasi masalah ini dengan pola **Event Publication Registry** (implementasi [Outbox Pattern](../../../05-lampiran/glosarium.md#outbox-pattern) di dalam satu database):

1. Saat `eventPublisher.publishEvent(...)` dipanggil di dalam transaksi `@Transactional`, Spring Modulith mencatat setiap pasangan `(eventId, listenerId)` ke tabel database `event_publication` dengan status belum selesai (`PENDING`) **dalam transaksi database yang sama** dengan perubahan saldo.
2. Listener di modul lain didekorasi dengan `@ApplicationModuleListener` (singkatan dari `@Async`, `@Transactional(propagation = Propagation.REQUIRES_NEW)`, dan `@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)`). Artinya, listener hanya dijalankan **setelah** transaksi utama benar-benar commit, di thread dan transaksi baru yang terisolasi.
3. Jika listener berhasil, baris di `event_publication` ditandai selesai (`COMPLETED`). Jika aplikasi mati mendadak atau listener melempar exception sebelum selesai, baris tersebut tetap berstatus belum selesai dan dapat di-replay otomatis saat aplikasi menyala kembali atau lewat scheduler yang memanggil `IncompleteEventPublications.resubmitIncompletePublications(...)`.
4. Untuk menjaga ukuran tabel `event_publication` tetap sehat di production, Spring Modulith juga menyediakan `CompletedEventPublications` untuk menghapus atau mengarsipkan catatan event yang sudah selesai secara berkala.

Perbedaan antara simulasi in-memory di lab (`CopyOnWriteArrayList` dan `EventPublicationRegistry` di Latihan 2) dan infrastruktur production harus dipahami dengan jelas: simulasi in-memory membuktikan logika state machine `PENDING -> COMPLETED`, sedangkan di production status tersebut wajib bertahan di storage persisten (seperti PostgreSQL lewat `spring-modulith-starter-jpa` atau `spring-modulith-starter-jdbc`) agar tahan restart.

## Praktik

Pada bagian ini kita menelusuri seluruh komponen project `kode/bank-modulith/` dari konfigurasi build hingga verifikasi batas modul dan alur transfer dana.

### Langkah 1 · Memahami struktur project dan dependensi

Buka `kode/bank-modulith/pom.xml`. Project ini memakai Spring Boot `4.2.0` dan Java `25` dengan dependency inti `spring-boot-starter-webmvc`, `spring-boot-starter-validation`, serta `spring-boot-starter-webmvc-test`. Project sengaja dibuat self-contained tanpa dependency `spring-modulith-starter-core` atau database eksternal agar seluruh pengujian dapat dijalankan cepat dan offline di mesin lokal.

```xml
<!-- File: kode/bank-modulith/pom.xml -->
    <parent>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-starter-parent</artifactId>
        <version>4.2.0</version>
        <relativePath/>
    </parent>

    <groupId>com.example.belajar</groupId>
    <artifactId>bank-modulith</artifactId>
    <version>0.1.0-SNAPSHOT</version>
    <name>bank-modulith</name>

    <properties>
        <java.version>25</java.version>
    </properties>
```

Entry point aplikasi berada di `BankModulithApplication.java` pada package root `com.example.belajar.modulith`. Posisi package root ini krusial karena menjadi patokan bagi `ModuleBoundaryVerifier` (dan `ApplicationModules` di Spring Modulith) untuk mengidentifikasi sub-package tepat di bawahnya sebagai modul independen.

```java
// File: kode/bank-modulith/src/main/java/com/example/belajar/modulith/BankModulithApplication.java
package com.example.belajar.modulith;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class BankModulithApplication {
    public static void main(String[] args) {
        SpringApplication.run(BankModulithApplication.class, args);
    }
}
```

### Langkah 2 · Mengisolasi state rekening di package `internal`

Di dalam modul `account`, buat sub-package `account.internal` untuk menampung `AccountLedgerStore`. Class ini menyimpan saldo awal dua rekening contoh Bank Kenari (`9010000017` dengan saldo `10.000.000` dan `9020000015` dengan saldo `2.500.000`) menggunakan `ConcurrentHashMap`.

Perhatikan bahwa `AccountLedgerStore` menegakkan aturan bisnis `BR-04` (saldo tidak boleh kurang dari nominal debit) sebelum memperbarui saldo, serta melempar `IllegalArgumentException` bila nomor rekening tidak ditemukan. Karena berada di `account.internal`, tidak ada modul di luar `account` yang boleh menyuntikkan bean `AccountLedgerStore` ini. Di lab offline, `ConcurrentHashMap` cukup untuk menyimpan state sementara di memori, namun di production operasi debit-kredit dua rekening wajib dibungkus transaksi database dengan penguncian baris yang deterministik agar tidak terjadi race condition saat dua transfer menyentuh rekening yang sama bersamaan.

### Langkah 3 · Mengekspos kontrak bisnis lewat Public API

Di root package `account`, `AccountPublicApi` berperan sebagai satu-satunya pintu masuk resmi bagi modul lain. `AccountPublicApi` menerima `AccountLedgerStore` lewat constructor injection dan hanya mengekspos dua operasi bisnis tingkat tinggi: `getBalance(String accountNumber)` dan `postTransfer(String fromAccount, String toAccount, BigDecimal amount)`.

Jika suatu saat validasi transfer diperluas—misalnya mengecek status blokir rekening atau limit harian produk—perubahan cukup dilakukan di dalam modul `account` tanpa menyentuh modul `transaction`.

### Langkah 4 · Menghubungkan modul `transaction` dengan Domain Event

Di modul `transaction`, `TransactionModuleService` menerima `AccountPublicApi` dan `ApplicationEventPublisher` lewat constructor injection. Ketika endpoint `POST /api/modulith/transfers` dipanggil:

1. `TransactionModuleService` memanggil `accountApi.postTransfer(...)` untuk memindahkan saldo.
2. Setelah transfer berhasil, ia menerbitkan `TransferPostedEvent` (Java `record` immutable) menggunakan `eventPublisher.publishEvent(...)`.
3. Method `onTransferPosted(TransferPostedEvent event)` yang diberi anotasi `@EventListener` menangkap event tersebut dan menyimpannya ke `publishedEvents` untuk diverifikasi di test.

### Langkah 5 · Menegakkan batas modul dengan verifikator dan test integrasi

Terakhir, `BankModulithApplicationTests.java` menggabungkan dua verifikasi utama dalam suite test Spring Boot:

1. `batasModulBebasPelanggaranInternal()` memanggil `ModuleBoundaryVerifier.findBoundaryViolations(...)` terhadap seluruh komponen modul (`AccountPublicApi`, `AccountLedgerStore`, `TransactionModuleService`) dan memastikan daftar pelanggaran kosong.
2. `transferLewatPublicApiMenerbitkanEventDomain()` mengirim request `POST /api/modulith/transfers` lewat `MockMvc` untuk mentransfer `750000` dari `9010000017` ke `9020000015`, memverifikasi sisa saldo `9250000` pada respons JSON, serta memastikan `TransferPostedEvent` benar-benar terbit sebanyak 1 kali.

```java
// File: kode/bank-modulith/src/test/java/com/example/belajar/modulith/BankModulithApplicationTests.java
package com.example.belajar.modulith;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.example.belajar.modulith.account.AccountPublicApi;
import com.example.belajar.modulith.account.internal.AccountLedgerStore;
import com.example.belajar.modulith.transaction.TransactionModuleService;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class BankModulithApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private TransactionModuleService transactionService;

    @Test
    void batasModulBebasPelanggaranInternal() {
        List<String> violations = ModuleBoundaryVerifier.findBoundaryViolations(
                AccountPublicApi.class,
                AccountLedgerStore.class,
                TransactionModuleService.class
        );
        assertThat(violations).isEmpty();
    }

    @Test
    void transferLewatPublicApiMenerbitkanEventDomain() throws Exception {
        mockMvc.perform(post("/api/modulith/transfers")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fromAccount\":\"9010000017\",\"toAccount\":\"9020000015\",\"amount\":750000}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.remainingSourceBalance").value(9250000))
                .andExpect(jsonPath("$.totalPublishedEvents").value(1));

        assertThat(transactionService.publishedEvents()).hasSize(1);
    }
}
```

### Menjalankan dan menguji

Jalankan skrip verifikasi modul dari direktori `37-modular-monolith` di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Atau jalankan Maven Wrapper langsung di dalam folder `kode\bank-modulith` untuk melihat detail ringkasan test JUnit:

```powershell
cd .\kode\bank-modulith
.\mvnw.cmd test
```

Hasil yang diharapkan saat menjalankan `.\mvnw.cmd test`:

```text
[INFO] -------------------------------------------------------
[INFO]  T E S T S
[INFO] -------------------------------------------------------
[INFO] Running com.example.belajar.modulith.BankModulithApplicationTests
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

Sedangkan menjalankan `.\kode\uji.ps1` akan menjalankan test Maven secara ringkas (`-q`) dan mencetak:

```text
LULUS bank-modulith
```

## Konvensi & best practice production

Tim engineering yang mengelola modular monolith berskala production menerapkan konvensi berikut agar batas modul tetap bersih selama bertahun-tahun:

> [!IMPORTANT]
> **Di production:** Jalankan `ApplicationModules.of(Application.class).verify()` di dalam test CI (bersama `spring-modulith-starter-core` atau aturan ArchUnit) agar setiap pelanggaran impor lintas package `internal` dan ketergantungan siklik langsung menggagalkan build pull request sebelum masuk tahap code review.

1. **Ekspos DTO/Record di Public API, jangan pernah Entity JPA:** Jika `AccountPublicApi` mengembalikan entity `@Entity AccountEntity`, modul `transaction` bisa secara tidak sengaja memicu lazy loading Hibernate di luar konteksnya atau mengubah properti yang terikat ke `PersistenceContext`. Selalu kembalikan Java `record` atau primitive/value object yang immutable.
2. **Gunakan `@ApplicationModuleListener` dan Event Publication Registry persisten:** Untuk event lintas modul di production, aktifkan `spring-modulith-starter-jpa` (atau `jdbc`) dan simpan status publikasi ke tabel `event_publication` di PostgreSQL. Dengan begitu, jika pod aplikasi restart saat listener `audit` atau `notification` sedang memproses event, Spring Modulith dapat memutar ulang event yang belum `COMPLETED`.
3. **Pisahkan kepemilikan tabel per modul:** Walaupun seluruh modul berbagi satu instance database PostgreSQL di dalam monolith, setiap modul hanya boleh menulis dan membaca tabel miliknya sendiri. Modul `transaction` tidak boleh melakukan `JOIN` SQL langsung ke tabel milik modul `customer`; jika butuh data nama nasabah, panggil Public API `customer` atau simpan salinan read-only yang disinkronkan lewat event.
4. **Hasilkan dokumentasi arsitektur otomatis di build:** Spring Modulith menyediakan `Documenter` yang dapat mengekspor diagram komponen PlantUML/C4 dan modul canvas dari struktur package aktual. Menjalankannya di CI memastikan dokumentasi arsitektur Bank Kenari tidak pernah usang dibanding kode sumbernya.
5. **Uji modul secara terisolasi (`@ApplicationModuleTest`):** Selain `@SpringBootTest` penuh, Spring Modulith mendukung `@ApplicationModuleTest` untuk menyalakan Spring context hanya untuk satu modul tertentu (dengan me-mock Public API modul tetangga). Ini menjaga waktu eksekusi test tetap cepat saat jumlah modul bertambah.

## Kesalahan umum (anti-pattern)

### 1. Mengimpor komponen `internal` modul lain secara langsung

```java
// File: src/main/java/com/example/belajar/modulith/transaction/TransactionModuleService.java (salah)
package com.example.belajar.modulith.transaction;

import com.example.belajar.modulith.account.internal.AccountLedgerStore;
import java.math.BigDecimal;
import org.springframework.stereotype.Service;

@Service
public class TransactionModuleService {
    private final AccountLedgerStore ledgerStore; // Melanggar batas internal modul account

    public TransactionModuleService(AccountLedgerStore ledgerStore) {
        this.ledgerStore = ledgerStore;
    }

    public void transfer(String from, String to, BigDecimal amount) {
        ledgerStore.debit(from, amount);
        ledgerStore.credit(to, amount);
    }
}
```

Akibatnya: Modul `transaction` terikat langsung pada implementasi penyimpanan saldo milik `account`. Jika `account` menambahkan aturan validasi baru di `AccountPublicApi` (misalnya pengecekan nominal positif, pembulatan `BigDecimal`, atau status blokir rekening), panggilan langsung ke `AccountLedgerStore` akan melewati semua aturan bisnis tersebut dan merusak integritas saldo.

```java
// File: kode/bank-modulith/src/main/java/com/example/belajar/modulith/transaction/TransactionModuleService.java (benar)
package com.example.belajar.modulith.transaction;

import com.example.belajar.modulith.account.AccountPublicApi;
import java.math.BigDecimal;
import org.springframework.stereotype.Service;

@Service
public class TransactionModuleService {
    private final AccountPublicApi accountApi;

    public TransactionModuleService(AccountPublicApi accountApi) {
        this.accountApi = accountApi;
    }

    public BigDecimal transfer(String from, String to, BigDecimal amount) {
        return accountApi.postTransfer(from, to, amount);
    }
}
```

### 2. Menjadikan modul `shared` sebagai tempat menampung entity dan business logic

```java
// File: src/main/java/com/example/belajar/modulith/shared/SharedBankingService.java (salah)
package com.example.belajar.modulith.shared;

import java.math.BigDecimal;
import org.springframework.stereotype.Service;

@Service
public class SharedBankingService {
    // Menampung logika bisnis sekaligus state rekening dan transaksi di modul shared
    public BigDecimal calculateFeeAndPost(String accountNumber, BigDecimal amount) {
        // ... mengakses tabel rekening, transaksi, dan audit sekaligus
        return amount;
    }
}
```

Akibatnya: Modul `shared` berubah menjadi pusat ketergantungan baru ("God Shared Module") yang menghubungkan semua modul lewat jalur belakang. Setiap perubahan kecil di `shared` memaksa seluruh modul lain ikut teruji ulang dan menggagalkan tujuan pemisahan bounded context.

```java
// File: src/main/java/com/example/belajar/modulith/shared/Money.java (benar)
package com.example.belajar.modulith.shared;

import java.math.BigDecimal;
import java.util.Objects;

public record Money(BigDecimal amount, String currency) {
    public Money {
        Objects.requireNonNull(amount, "Nominal wajib diisi");
        if (!"IDR".equals(currency)) {
            throw new IllegalArgumentException("Mata uang tidak didukung: " + currency);
        }
    }
}
```

> [!WARNING]
> **Jebakan:** Membuat modul `shared` yang penuh dengan entity JPA, repository, atau business logic justru menciptakan jalur belakang baru yang menghubungkan semua modul. Jaga package `shared` hanya untuk tipe dasar yang netral dan stabil (misalnya value object `Money`, `AccountNumber`, `BusinessDate`, atau kontrak event bersama).

### 3. Membiarkan circular dependency antar-modul

```java
// File: src/main/java/com/example/belajar/modulith/account/AccountPublicApi.java (salah)
package com.example.belajar.modulith.account;

import com.example.belajar.modulith.transaction.TransactionModuleService;
import org.springframework.stereotype.Service;

@Service
public class AccountPublicApi {
    private final TransactionModuleService transactionService; // Siklus: transaction -> account -> transaction

    public AccountPublicApi(TransactionModuleService transactionService) {
        this.transactionService = transactionService;
    }
}
```

Akibatnya: `transaction` bergantung pada `account` dan `account` bergantung balik pada `transaction`. IoC container Spring akan gagal menyala dengan `BeanCurrentlyInCreationException`, dan arsitektur tidak bisa diekstrak karena kedua modul saling mengunci.

```java
// File: src/main/java/com/example/belajar/modulith/account/AccountClosedEvent.java (benar)
package com.example.belajar.modulith.account;

import java.time.Instant;

// Arah dependensi tetap satu arah: transaction -> account.
// Jika account butuh memberi tahu modul lain, terbitkan Domain Event.
public record AccountClosedEvent(String accountNumber, Instant closedAt) {
}
```

### 4. Memakai `@EventListener` sinkron tanpa transaksi/registry untuk efek samping eksternal

```java
// File: src/main/java/com/example/belajar/modulith/audit/AuditListener.java (salah)
package com.example.belajar.modulith.audit;

import com.example.belajar.modulith.transaction.TransactionModuleService.TransferPostedEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

@Component
public class AuditListener {
    @EventListener
    public void onTransfer(TransferPostedEvent event) {
        // Mengirim HTTP ke sistem eksternal di dalam transaksi yang sama tanpa outbox/registry
        externalComplianceClient.send(event);
    }
}
```

Akibatnya: Jika `externalComplianceClient.send(event)` gagal atau timeout, exception-nya akan membatalkan (rollback) transaksi transfer nasabah yang sebenarnya sudah valid, atau sebaliknya jika dijalankan asinkron tanpa registry, event akan hilang permanen saat container aplikasi restart.

```java
// File: src/main/java/com/example/belajar/modulith/audit/AuditListener.java (benar — pola production)
package com.example.belajar.modulith.audit;

import com.example.belajar.modulith.transaction.TransactionModuleService.TransferPostedEvent;
import org.springframework.modulith.events.ApplicationModuleListener;
import org.springframework.stereotype.Component;

@Component
public class AuditListener {
    // Berjalan di transaksi terpisah setelah transaksi utama commit,
    // serta tercatat di Event Publication Registry agar bisa di-retry bila gagal.
    @ApplicationModuleListener
    public void onTransfer(TransferPostedEvent event) {
        externalComplianceClient.send(event);
    }
}
```

## Di dunia nyata

Pada sistem core banking **Bank Kenari (PT Bank Kenari Nusantara)**, pendekatan modular monolith menjadi fase arsitektur yang paling masuk akal sebelum memecah sistem ke layanan terdistribusi. Seluruh domain perbankan dibagi menjadi delapan modul Spring Modulith di dalam satu unit deployment `corebanking-app`: `customer`, `account`, `transaction` (termasuk General Ledger), `approval`, `audit`, `paymentgateway`, `batch`, dan `shared`.

Pembagian ini memungkinkan tim yang berbeda bekerja paralel tanpa saling merusak kode internal:

- Tim produk dan rekening dapat mengubah cara penyimpanan saldo tertahan (`hold`) atau parameter bunga berjenjang di dalam `account.internal` selama kontrak `AccountPublicApi` tetap stabil.
- Tim channel pembayaran (Open API SNAP, QRIS, BI-FAST) di modul `paymentgateway` cukup memanggil Public API `transaction` setelah melakukan validasi signature dan idempotency, tanpa pernah menyentuh tabel subledger secara langsung.
- Modul `audit` dan `approval` (maker-checker) berkomunikasi melalui kontrak terbuka dan Domain Event sehingga jejak persetujuan supervisor tetap tercatat rapi tanpa menciptakan siklus dependensi ke modul transaksi.

Ketika trafik notifikasi real-time (SMS, email, push notification, dan alert fraud) tumbuh jauh lebih cepat dibanding layanan posting jurnal, Bank Kenari tidak perlu menulis ulang seluruh sistem dari nol. Karena sejak awal modul `notification` hanya berperan sebagai konsumen Domain Event (`corebanking.transaction.posted.v1`) dan tidak menyimpan ketergantungan sinkron dari modul lain, modul inilah yang pertama kali diekstrak menjadi microservice terpisah pada Milestone M3 dengan risiko paling rendah.

Sebaliknya, modul `account` dan `transaction` sengaja tetap dipertahankan di dalam satu unit deployment modular monolith pada M3. Memisahkan kedua modul tersebut menjadi dua microservice terpisah sebelum dibutuhkan akan memaksa transfer dana memakai pola saga dengan kompensasi terdistribusi, yang jauh lebih kompleks dibanding menjaga konsistensi saldo dan jurnal dalam satu transaksi ACID PostgreSQL. Modular monolith memberi Anda fleksibilitas untuk mengekstrak modul hanya ketika ada alasan operasional nyata—seperti kebutuhan scaling independen, isolasi kegagalan, atau siklus rilis tim yang benar-benar terpisah.

## Latihan

Kerjakan empat latihan berikut untuk menguji pemahaman Anda tentang batas modul, registry event, deteksi siklus, dan desain facade. Setiap latihan berupa file Java mandiri yang dapat dijalankan langsung dengan JDK 25 (`java -ea <NamaFile>.java`), lalu bandingkan jawaban Anda dengan implementasi di folder `solusi/`.

1. **[Dasar] Detector Akses Package `internal`:** Buat class validator yang memeriksa daftar dependensi `(callerPackage, targetPackage)` antar-modul Bank Kenari (`com.kenari.*`). Validator harus mengizinkan akses internal di dalam modul yang sama, mengizinkan akses lintas modul ke root Public API, dan menolak akses lintas modul yang mengarah ke sub-package `.internal`. Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md).
   - *Kriteria selesai:* Perintah `& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea ModulithPackageRule.java` di `solusi/latihan-1` keluar dengan kode 0 dan mencetak `LULUS: ModulithPackageRule`.

2. **[Menengah] Event Publication Registry In-Memory:** Simulasikan tabel registry yang mencatat status publikasi event per listener (`PENDING` dan `COMPLETED`). Implementasikan operasi `register(eventId, listenerId)`, `markCompleted(eventId, listenerId)`, dan `incompletePublications()` agar event yang gagal diproses oleh salah satu listener tetap terdeteksi untuk diulang. Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md).
   - *Kriteria selesai:* Perintah `& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea EventPublicationRegistry.java` di `solusi/latihan-2` keluar dengan kode 0 dan mencetak `LULUS: EventPublicationRegistry`.

3. **[Menengah] Deteksi Circular Dependency:** Buat pemeriksa graf dependensi berarah antar-modul menggunakan algoritma Depth-First Search (DFS) tiga warna (`UNVISITED`, `VISITING`, `VISITED`). Pastikan fungsi mengembalikan `false` untuk graf asiklik (`transaction -> account -> shared`) dan `true` jika ada siklus (`transaction -> account -> transaction`). Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md).
   - *Kriteria selesai:* Perintah `& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea CycleFreeModuleGraph.java` di `solusi/latihan-3` keluar dengan kode 0 dan mencetak `LULUS: CycleFreeModuleGraph`.

4. **[Tantangan] Facade Public API Modul Account:** Rancang `AccountPublicFacade` yang menyembunyikan representasi tabel internal (`InternalAccountTable`) di balik operasi bisnis `debitIfSufficient(accountNumber, amount)` dan `checkBalance(accountNumber)` sehingga modul luar tidak pernah mengakses method `read`/`write` tabel secara langsung. Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md).
   - *Kriteria selesai:* Perintah `& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea ModuleApiFacade.java` di `solusi/latihan-4` keluar dengan kode 0 dan mencetak `LULUS: ModuleApiFacade`.

## Ringkasan

- Modular monolith mempertahankan satu unit deployment yang sederhana, tetapi memecah struktur kode berdasarkan kapabilitas bisnis ([Package by Feature](../../../05-lampiran/glosarium.md#package-by-feature)) agar tidak berubah menjadi Big Ball of Mud.
- Sub-package `internal` menyembunyikan detail implementasi (entity, store, repository) sebuah modul, sedangkan root package modul hanya mengekspos kontrak Public API dan event yang aman dikonsumsi modul lain.
- Karena compiler Java tidak melarang impor lintas package `internal` maupun siklus ketergantungan secara default, tim wajib menegakkan batas modul melalui architecture test otomatis (`ModuleBoundaryVerifier` di lab, atau `ApplicationModules.of(...).verify()` di Spring Modulith production).
- Gunakan panggilan Public API sinkron untuk operasi transaksional langsung, dan gunakan [Domain Event](../../../05-lampiran/glosarium.md#domain-event) untuk memberitahu modul lain secara longgar tanpa memicu [Circular Dependency](../../../05-lampiran/glosarium.md#circular-dependency).
- Di production, kombinasikan `@ApplicationModuleListener` dengan Event Publication Registry berbasis database agar event lintas modul tidak hilang ketika aplikasi mengalami crash atau restart.
- Jaga modul `shared` tetap ramping (hanya tipe dasar netral dan kontrak event) agar tidak menjadi jalur belakang yang mengikat semua modul kembali menjadi monolith kusut.

## Referensi resmi

- [Spring Modulith Reference Documentation](https://docs.spring.io/spring-modulith/reference/)
- [Spring Boot Reference Documentation](https://docs.spring.io/spring-boot/index.html)
- [Spring Framework Core — Standard and Custom Events](https://docs.spring.io/spring-framework/reference/core/beans/context-introduction.html#context-functionality-events)
- [ArchUnit User Guide](https://www.archunit.org/userguide/html/000_Index.html)

## Checkpoint capstone

Terapkan modul ini ke [capstone Bank Kenari](../../capstone-core-banking/README.md) pada milestone **M3**:

- [ ] Kode aplikasi diorganisasi menjadi delapan modul Spring Modulith: `customer`, `account`, `transaction` (termasuk General Ledger), `approval`, `audit`, `paymentgateway`, `batch`, dan `shared` (hanya value object `Money`, `AccountNumber`, `BusinessDate`, dan kontrak event).
- [ ] Seluruh repository dan entity JPA berada di sub-package `internal` masing-masing modul, dan interaksi lintas modul hanya melalui Public API atau Domain Event.
- [ ] Verifikasi batas modul dan bebas siklus (`ApplicationModules.of(...).verify()`) lulus di suite test CI tanpa pengecualian ilegal.
- [ ] Modul `notification` siap dipisahkan menjadi service independen karena hanya menjadi konsumen event tanpa ketergantungan sinkron masuk dari modul inti.

---

← [36 · Domain-Driven Design](../36-domain-driven-design/README.md) · [Bagian IV](../README.md) · [Silabus](../../../SILABUS.md) · [38 · CQRS & event sourcing](../38-cqrs-dan-event-sourcing/README.md) →
