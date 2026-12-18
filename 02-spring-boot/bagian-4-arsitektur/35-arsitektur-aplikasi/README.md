# Modul 35 · Arsitektur aplikasi

> **Track:** Spring Boot (Java) · **Bagian IV:** Arsitektur · **Level:** Menengah-Lanjut · **Estimasi:** ±7 jam
>
> **Prasyarat:** Modul 17–25 (Fondasi Spring Boot) serta pemahaman dasar Spring Web MVC, JPA, dan testing dari Bagian II–III

Pada bagian-bagian sebelumnya, Anda membangun fitur backend secara langsung di dalam controller, service, dan repository JPA. Pendekatan tersebut bekerja cepat ketika aplikasi baru memiliki beberapa endpoint internal. Begitu **Bank Kenari (PT Bank Kenari Nusantara)** membuka channel baru—mulai dari mesin ATM yang mengirim frame ISO 8583, mitra fintech yang memanggil Open API SNAP BI, hingga dashboard teller—struktur berlapis yang tercampur membuat aturan saldo inti terikat erat pada format protokol dan framework. Perubahan pada satu adapter HTTP atau skema tabel database dapat memaksa perubahan di logika bisnis, sekaligus membuat pengujian unit lambat karena harus menyalakan seluruh Spring context.

Modul ini membahas cara menata batas arsitektur aplikasi Spring Boot agar logika perbankan inti tetap independen, mudah diuji dalam hitungan milidetik, dan aman menerima channel baru. Anda akan membandingkan gaya arsitektur utama (Layered, Clean, Hexagonal, dan Vertical Slice), menerapkan prinsip Dependency Inversion lewat port dan adapter, membangun [Anti-Corruption Layer](../../../05-lampiran/glosarium.md#anti-corruption-layer) (ACL) untuk menerjemahkan pesan ATM ISO 8583 menjadi command domain murni, serta mendokumentasikan keputusan arsitektur secara terstruktur menggunakan Architecture Decision Record ([ADR](../../../05-lampiran/glosarium.md#adr)).

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Membandingkan trade-off antara Layered Architecture, [Clean Architecture](../../../05-lampiran/glosarium.md#clean-architecture), [Hexagonal Architecture](../../../05-lampiran/glosarium.md#hexagonal-architecture) (Ports & Adapters), dan [Vertical Slice](../../../05-lampiran/glosarium.md#vertical-slice) untuk memilih gaya yang proporsional pada setiap bounded context sistem core banking.
2. Menerapkan prinsip [SOLID](../../../05-lampiran/glosarium.md#solid), khususnya Dependency Inversion Principle, agar use case domain inti bebas dari ketergantungan Spring Web MVC, JPA, atau detail transport eksternal.
3. Membangun [Anti-Corruption Layer](../../../05-lampiran/glosarium.md#anti-corruption-layer) (ACL) untuk menerjemahkan protokol ATM ISO 8583 (`MTI 0200`, `DE3`, `DE4`, `DE102`) dan memetakan hasil domain ke kode respons channel (`DE39` serta kode 7 digit SNAP BI) tanpa mencemari domain inti.
4. Memisahkan wiring Spring (`@Configuration` / composition root) dari class domain murni sehingga aturan bisnis dapat diuji dengan unit test biasa tanpa `@SpringBootTest`.
5. Mendokumentasikan keputusan arsitektur beserta konsekuensinya dalam format Architecture Decision Record ([ADR](../../../05-lampiran/glosarium.md#adr)).

## Konsep

### Masalah yang diselesaikan

Ketika sebuah aplikasi core banking tumbuh dari prototipe menjadi sistem produksi multi-channel, masalah arsitektur jarang muncul sebagai bug sintaks. Masalah muncul sebagai **kekakuan (rigidity)** dan **kerapuhan (fragility)** setiap kali ada kebutuhan bisnis atau integrasi baru.

Bayangkan satu aturan bisnis fundamental di **Bank Kenari (PT Bank Kenari Nusantara)**: aturan `BR-08` menyatakan bahwa transaksi debit atas inisiatif nasabah tidak boleh membuat saldo tabungan turun di bawah saldo minimum produk sebesar `Rp50.000,00`. Aturan ini berlaku sama persis baik nasabah menarik uang tunai melalui teller cabang, mentransfer dana lewat aplikasi mitra berbasis SNAP BI, maupun menarik uang di mesin ATM yang mengirim frame ISO 8583.

Jika tim menaruh logika validasi saldo tersebut langsung di dalam method controller atau service yang menerima payload spesifik protokol, tiga kegagalan struktural langsung terjadi:

1. **Kebocoran protokol ke domain inti:** Service transaksi mulai mengenal istilah `MTI 0200`, bitmap `DE3`, string nominal 12 digit `DE4`, dan kode respons `DE39=51`. Ketika Bank Kenari menambah channel QRIS atau BI-FAST, developer terpaksa menulis ulang logika `BR-08` atau menambahkan `if-else` berdasarkan jenis channel di dalam service inti.
2. **Ketergantungan terbalik ke database dan framework:** Service inti mengimpor `@Entity` JPA, `JpaRepository`, dan `HttpServletRequest` secara langsung. Akibatnya, mengganti cara penyimpanan atau mengoptimalkan query memaksa perubahan signature di lapisan bisnis, dan setiap pengujian logika `BR-08` harus menyalakan container Spring atau database hanya untuk menguji pengurangan dua angka `BigDecimal`.
3. **Kontrak API rapuh terhadap perubahan internal:** Ketika entitas database dikembalikan langsung dari controller, penambahan kolom internal seperti `updatedBy` atau `version` otomatis mengubah JSON yang diterima klien, atau lebih buruk lagi, membocorkan kolom sensitif.

Arsitektur aplikasi yang baik menyelesaikan ketiga masalah ini dengan menetapkan **arah ketergantungan (dependency direction)** yang tegas: detail infrastruktur dan protokol bergantung pada aturan bisnis inti, bukan sebaliknya.

### Membandingkan Layered, Clean, Hexagonal, dan Vertical Slice Architecture

Tidak ada satu gaya arsitektur yang optimal untuk seluruh bagian sistem. Memilih arsitektur adalah soal menyeimbangkan **biaya koordinasi dan boilerplate** terhadap **kompleksitas domain dan volatilitas integrasi**.

**Layered Architecture (N-Tier)** membagi kode secara horizontal: Controller (Presentation) → Service (Business) → Repository (Data Access) → Database. Gaya ini familiar bagi hampir semua developer Spring Boot dan sangat cepat untuk fitur CRUD sederhana. Kelemahannya terletak pada arah ketergantungan: lapisan bisnis bergantung langsung pada lapisan data access. Dalam jangka panjang, lapisan service cenderung membengkak menjadi *transaction script* raksasa yang sulit diuji tanpa database, dan model database mendikte desain domain.

**Clean Architecture** (dipopulerkan Robert C. Martin) dan **Hexagonal Architecture / Ports & Adapters** (diperkenalkan Alistair Cockburn) sama-sama menempatkan domain dan use case di pusat, lalu membalik ketergantungan ke infrastruktur lewat abstraksi. Perbedaannya lebih pada penekanan: Clean Architecture membagi lingkaran konsentris menjadi *Entities*, *Use Cases*, *Interface Adapters*, dan *Frameworks & Drivers*, sedangkan Hexagonal Architecture menekankan simetri antara sisi kiri (**driving/inbound adapters** seperti REST, CLI, ATM listener, Kafka consumer) dan sisi kanan (**driven/outbound adapters** seperti database, cache, payment gateway) yang semuanya berkomunikasi dengan inti melalui **Port** (interface).

**Vertical Slice Architecture** memotong aplikasi secara vertikal berdasarkan *fitur atau request* (misalnya satu folder/package untuk `GetProductCatalogQuery` lengkap dengan handler, DTO, dan query-nya), bukan lapisan horizontal. Tujuannya meminimalkan *coupling* antarfitur sehingga mengubah satu endpoint laporan hampir tidak pernah menyentuh endpoint lain.

| Dimensi perbandingan | Layered (N-Tier) | Clean / Hexagonal | Vertical Slice |
|---|---|---|---|
| **Arah ketergantungan** | Top-down ke layer DB | Mengarah ke dalam (domain inti) | Terisolasi per fitur/slice |
| **Kecepatan unit test domain** | Lambat (sering butuh mock repository/Spring) | Sangat cepat (< 10 ms, Java murni) | Bervariasi (tergantung slice) |
| **Boilerplate awal** | Rendah | Menengah–Tinggi (port, command, mapper) | Rendah–Menengah |
| **Risiko domain tercemar protokol** | Tinggi | Sangat rendah (dilindungi ACL & port) | Rendah jika slice disiplin |
| **Kandidat ideal di Bank Kenari** | Prototipe awal / admin sederhana | `transaction`, `paymentgateway`, `atm-adapter` | `product-catalog`, endpoint laporan/pencarian |

Pemilihan gaya arsitektur bukan keputusan biner untuk seluruh aplikasi. Dalam satu *modular monolith* seperti core banking Bank Kenari, memaksakan Hexagonal penuh untuk endpoint membaca daftar produk tabungan adalah pemborosan, sementara memakai Layered polos untuk mesin posting transaksi dan adapter ISO 8583 adalah risiko operasional.

### Prinsip SOLID dan Dependency Inversion pada batas domain

Fondasi utama di balik Clean dan Hexagonal Architecture adalah huruf terakhir dari prinsip **[SOLID](../../../05-lampiran/glosarium.md#solid)**, yaitu **Dependency Inversion Principle (DIP)**, yang bekerja bersama Single Responsibility Principle (SRP) dan Interface Segregation Principle (ISP).

Tanpa DIP, alur pemanggilan dan arah ketergantungan di kode sumber berjalan searah:

1. `WithdrawCashUseCase` memanggil `JpaAccountRepository.save(...)`.
2. Secara kompilasi, `WithdrawCashUseCase` harus mengimpor package `repository` dan secara transitif bergantung pada Spring Data JPA serta driver PostgreSQL.

Dengan DIP, **alur eksekusi saat runtime** tetap dari use case menuju penyimpanan, tetapi **arah ketergantungan saat kompilasi** dibalik:

1. Lapisan inti mendefinisikan interface **outbound port**, misalnya `LedgerAccountPort`, dengan method yang hanya berbicara dalam bahasa domain (`getBalance`, `saveBalance`).
2. `WithdrawCashUseCase` hanya mengenal `LedgerAccountPort`. Ia tidak tahu apakah data disimpan di `ConcurrentHashMap`, PostgreSQL via JPA, atau layanan gRPC terpisah.
3. Adapter penyimpanan (`InMemoryLedgerPort` pada simulasi lokal atau `JpaLedgerPortAdapter` pada sistem produksi) mengimplementasikan `LedgerAccountPort`.

Mengapa ini penting? Karena frekuensi perubahan kedua sisi berbeda jauh. Aturan perbankan inti seperti `BR-08` relatif stabil, sedangkan library ORM, versi Spring Boot, skema tabel database, dan protokol jaringan eksternal jauh lebih sering berubah. Dengan membalik ketergantungan, bagian yang stabil tidak pernah rusak saat bagian yang sering berubah dimodifikasi.

Perhatikan satu hal teknis penting di ekosistem Java dan Maven: dalam proyek single-module seperti `bank-arch`, **compiler `javac` dan Maven tidak otomatis melarang** sebuah class di package domain mengimpor `org.springframework.web.*` atau `jakarta.persistence.*`. Batas arsitektur pada proyek single-module bersifat konvensi sampai Anda menegakkannya secara mekanis menggunakan pemisahan Maven multi-module (seperti pada Capstone M3), Spring Modulith, atau tes arsitektur otomatis seperti ArchUnit (yang sudah Anda kenal di Modul 29).

Interface Segregation Principle (ISP) juga berperan krusial pada desain port. Alih-alih membuat satu interface raksasa `BankingRepository` berisi 30 method untuk nasabah, produk, rekening, dan jurnal, pecahlah port menjadi kontrak kecil yang spesifik bagi kebutuhan use case, seperti `LedgerAccountPort` yang hanya memiliki dua method. Port yang ramping membuat *test double* (fake atau stub) di unit test menjadi sangat ringkas dan tidak rapuh.

### Hexagonal Architecture (Ports & Adapters) dan aliran kontrol

Dalam [Hexagonal Architecture](../../../05-lampiran/glosarium.md#hexagonal-architecture), seluruh kode dibagi menjadi bagian **dalam (hexagon/core)** dan bagian **luar (adapters)** yang dihubungkan oleh **ports**.

```mermaid
flowchart LR
    ATM["Adapter ISO 8583 (MTI 0200)"] -->|"ACL: terjemah ke WithdrawCommand"| UC["WithdrawCashUseCase (Core Domain)"]
    REST["Adapter REST Controller"] --> ATM
    UC --> PORT["LedgerAccountPort (Outbound Port)"]
    PORT -.->|"Implementasi In-Memory / JPA"| DB["Storage Rekening"]
```

Diagram di atas memperlihatkan pemisahan peran pada proyek latihan `bank-arch`:

- **Driving (Inbound) Adapter:** `ArchController` menerima request HTTP JSON dari klien dan meneruskannya ke `Iso8583AtmAclAdapter`. Adapter ini bertindak sebagai pemicu (*driver*) yang mengonversi protokol luar ke panggilan aplikasi inti. Di sistem ATM produksi, adapter masuk ini dapat berupa TCP socket listener berbasis jPOS, sementara di laboratorium ini ia disimulasikan lewat endpoint REST agar mudah diuji dengan `MockMvc` atau `curl`.
- **Core / Application Use Case:** `WithdrawCashUseCase` mengeksekusi aturan bisnis `BR-08` secara deterministik menggunakan tipe data Java standar (`String`, `BigDecimal`) dan record domain (`WithdrawCommand`, `WithdrawOutcome`).
- **Driven (Outbound) Port:** `LedgerAccountPort` adalah kontrak abstrak milik inti yang menentukan operasi baca dan simpan saldo tanpa membocorkan detail penyimpanan.
- **Driven (Outbound) Adapter:** `InMemoryLedgerPort` menyediakan implementasi konkret menggunakan `ConcurrentHashMap` untuk simulasi offline. Di lingkungan produksi, adapter ini diganti oleh implementasi JPA atau JDBC yang mengakses PostgreSQL dengan row-level locking (`SELECT ... FOR UPDATE`).

Berikut adalah definisi port, command, dan outcome di dalam `PostingPorts.java`:

```java
// File: src/main/java/com/example/belajar/arch/PostingPorts.java
package com.example.belajar.arch;

import java.math.BigDecimal;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

public final class PostingPorts {
    private PostingPorts() {}

    public record WithdrawCommand(String accountNumber, BigDecimal amount) {}
    public record WithdrawOutcome(boolean success, String responseCode, BigDecimal remainingBalance) {}

    public interface LedgerAccountPort {
        BigDecimal getBalance(String accountNumber);
        void saveBalance(String accountNumber, BigDecimal newBalance);
    }
```

Pemakaian `record` Java untuk `WithdrawCommand` dan `WithdrawOutcome` menjamin data yang melintasi batas port bersifat *immutable*. Tidak ada setter publik yang dapat memodifikasi nominal di tengah jalan setelah validasi awal selesai.

### Anti-Corruption Layer (ACL) untuk ISO 8583 dan SNAP BI

**Anti-Corruption Layer (ACL)** adalah lapisan penerjemah di perbatasan sistem yang melindungi model domain Anda agar tidak "terkorupsi" oleh model data, terminologi, atau keanehan protokol sistem eksternal maupun sistem *legacy*.

Di dunia perbankan Indonesia, dua protokol eksternal paling umum yang membutuhkan ACL ketat adalah **ISO 8583** untuk jaringan ATM/EDC dan **SNAP BI (Standar Nasional Open API Pembayaran)** untuk integrasi mitra fintech serta BI-FAST/QRIS.

Protokol ISO 8583 memakai struktur pesan biner atau ASCII berbasis *Message Type Indicator (MTI)* dan bitmap *Data Element (DE)*:

- `MTI 0200`: permintaan transaksi finansial (*financial transaction request*).
- `DE3` (Processing Code): 6 digit kode jenis transaksi; `011000` menandakan tarik tunai dari rekening tabungan.
- `DE4` (Transaction Amount): string angka 12 digit fixed-width tanpa pemisah desimal. Sebagai contoh, `000000250000` merepresentasikan nominal `250000`.
- `DE102` (Account Identification 1): nomor rekening sumber dana, misalnya `9010000017`.
- `DE39` (Response Code): 2 karakter status hasil transaksi—`00` berarti disetujui, `12` berarti transaksi tidak valid, dan `51` berarti saldo tidak mencukupi.

Perhatikan betapa asingnya representasi tersebut bagi aturan bisnis tabungan. Jika `WithdrawCashUseCase` menerima `de3`, `de4`, dan `de102` secara langsung, seluruh kode bisnis inti harus mengetahui konvensi 12 digit tanpa desimal dan kode `011000`. Lebih berbahaya lagi, perbedaan konvensi mata uang antar-switch (apakah `DE4` di switch tertentu bernilai rupiah penuh atau sen dengan 2 angka implisit di belakang koma) akan menyebar ke seluruh layanan inti jika tidak diisolasi di satu titik.

ACL menyelesaikan hal ini di perbatasan adapter:

```java
// File: src/main/java/com/example/belajar/arch/PostingPorts.java
    public static final class Iso8583AtmAclAdapter {
        private final WithdrawCashUseCase useCase;

        public Iso8583AtmAclAdapter(WithdrawCashUseCase useCase) {
            this.useCase = useCase;
        }

        public WithdrawOutcome handleIso0200(String de3ProcessingCode, String de4Amount12Digits, String de102Account) {
            if (!"011000".equals(de3ProcessingCode)) {
                return new WithdrawOutcome(false, "12", BigDecimal.ZERO);
            }
            BigDecimal amount = new BigDecimal(Long.parseLong(de4Amount12Digits));
            return useCase.execute(new WithdrawCommand(de102Account, amount));
        }
    }
```

Pada potongan kode di atas, `Iso8583AtmAclAdapter` memvalidasi `DE3` terlebih dahulu. Jika kode pemrosesan bukan `011000`, adapter langsung menolak transaksi dengan kode `12` tanpa pernah menyentuh `WithdrawCashUseCase` atau port database. Jika valid, string 12 digit `DE4` dikonversi ke `BigDecimal` bersih lalu dibungkus ke `WithdrawCommand`.

Hal yang sama berlaku untuk **SNAP BI**. Open API SNAP memakai kode respons HTTP dan kode layanan 7 digit yang sangat spesifik, misalnya `2001700` untuk sukses transfer/debit, `4031714` untuk saldo tidak cukup (*Insufficient Funds*), dan `4091700` untuk duplikasi `X-EXTERNAL-ID`. Dengan ACL, domain inti cukup mengembalikan status bisnis (`OK`, `INSUFFICIENT_FUNDS`, `DUPLICATE`), lalu mapper di adapter SNAP menerjemahkannya ke kode 7 digit yang diminta spesifikasi regulator.

Perlu dicatat secara jujur perbedaan antara **simulasi offline di `./kode/`** dan **sistem produksi**: pada modul ini, `Iso8583AtmAclAdapter` menerima parameter string yang dikirim via REST JSON dan memanggil `WithdrawCashUseCase` secara *in-process* di atas `InMemoryLedgerPort`. Di produksi Bank Kenari, adapter ATM berjalan di atas server socket jPOS yang mem-parsing frame biner ISO 8583, sedangkan outbound port terhubung ke PostgreSQL dengan transaksi ACID serta outbox event ke Kafka. Namun kontrak ACL dan pemisahan dependensinya tetap identik.

### Architecture Decision Record (ADR) dan memilih gaya per bounded context

Keputusan arsitektur yang tidak dicatat akan terlupakan dalam hitungan bulan. Ketika engineer baru bergabung ke tim Bank Kenari dan melihat modul `transaction` memakai Hexagonal Architecture sementara modul `product-catalog` memakai Vertical Slice yang jauh lebih ringkas, tanpa dokumentasi ia mungkin mengira salah satu modul "tidak konsisten" lalu mencoba menulis ulangnya.

**Architecture Decision Record (ADR)** adalah dokumen markdown singkat (1–2 halaman) yang disimpan langsung di repository kode (misalnya `docs/adr/ADR-002-gaya-arsitektur-per-context.md`). Setiap ADR menjawab empat bagian inti:

1. **Context:** Masalah teknis atau bisnis yang dihadapi beserta batasannya saat keputusan dibuat.
2. **Decision:** Opsi yang dipilih secara tegas (misalnya: memakai Hexagonal Architecture untuk bounded context `transaction` dan `paymentgateway`, serta Vertical Slice untuk `product-catalog`).
3. **Status:** `Proposed`, `Accepted`, atau `Superseded by ADR-xxx` (ADR tidak pernah dihapus, hanya digantikan).
4. **Consequences:** Trade-off yang diterima secara sadar—baik manfaatnya maupun biaya tambahan (seperti tambahan interface port dan mapper DTO pada context Hexagonal).

Dengan adanya ADR, tim memiliki kontrak alasan (*rationale*) yang jelas dan dapat meninjau ulang keputusan hanya ketika asumsi di bagian *Context* benar-benar berubah.

## Praktik

Pada bagian praktik ini, kita membedah proyek `bank-arch` di folder [`kode/`](kode/README.md) langkah demi langkah untuk melihat bagaimana seluruh konsep di atas diterjemahkan menjadi kode Spring Boot 4.2.0 dan Java 25 yang dapat dikompilasi serta diuji.

### Langkah 1 · Meninjau struktur proyek dan dependency bank-arch

Buka `kode/bank-arch/pom.xml` untuk melihat dependency proyek. Perhatikan bahwa proyek hanya memakai starter web dan validasi standar tanpa library eksternal khusus arsitektur.

```xml
<!-- File: kode/bank-arch/pom.xml -->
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

Titik masuk aplikasi berada di `BankArchApplication.java` yang hanya berisi anotasi standar `@SpringBootApplication`.

```java
// File: kode/bank-arch/src/main/java/com/example/belajar/arch/BankArchApplication.java
package com.example.belajar.arch;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class BankArchApplication {
    public static void main(String[] args) {
        SpringApplication.run(BankArchApplication.class, args);
    }
}
```

### Langkah 2 · Mendefinisikan port, command, dan outcome di PostingPorts

`PostingPorts.java` menggabungkan kontrak port, model command/outcome, implementasi penyimpanan simulasi `InMemoryLedgerPort`, serta adapter ACL `Iso8583AtmAclAdapter` dalam satu berkas agar ringkas dipelajari. Pada proyek multi-package atau Capstone M3, komponen-komponen ini dipisah ke package masing-masing (`domain`, `application.port.out`, `adapter.in`, `adapter.out`).

```java
// File: kode/bank-arch/src/main/java/com/example/belajar/arch/PostingPorts.java
    public static final class InMemoryLedgerPort implements LedgerAccountPort {
        private final Map<String, BigDecimal> balances = new ConcurrentHashMap<>(Map.of(
                "9010000017", new BigDecimal("1000000.00")
        ));

        @Override
        public BigDecimal getBalance(String accountNumber) {
            BigDecimal bal = balances.get(accountNumber);
            if (bal == null) throw new IllegalArgumentException("Rekening tidak ditemukan");
            return bal;
        }

        @Override
        public void saveBalance(String accountNumber, BigDecimal newBalance) {
            balances.put(accountNumber, newBalance);
        }
    }
```

Perhatikan bagaimana `InMemoryLedgerPort` menyediakan saldo awal `1000000.00` (Rp1.000.000,00) untuk rekening contoh `9010000017` menggunakan `ConcurrentHashMap`. Karena `InMemoryLedgerPort` hanya mengimplementasikan `LedgerAccountPort`, use case tidak pernah menyentuh `ConcurrentHashMap` secara langsung.

### Langkah 3 · Mengimplementasikan use case murni di WithdrawCashUseCase

Lihat isi lengkap `WithdrawCashUseCase.java`. Tidak ada satu pun import dari `org.springframework.*` ataupun `jakarta.persistence.*`.

```java
// File: kode/bank-arch/src/main/java/com/example/belajar/arch/WithdrawCashUseCase.java
package com.example.belajar.arch;

import java.math.BigDecimal;

public class WithdrawCashUseCase {
    private static final BigDecimal MIN_BALANCE = new BigDecimal("50000.00");
    private final PostingPorts.LedgerAccountPort ledgerPort;

    public WithdrawCashUseCase(PostingPorts.LedgerAccountPort ledgerPort) {
        this.ledgerPort = ledgerPort;
    }

    public PostingPorts.WithdrawOutcome execute(PostingPorts.WithdrawCommand cmd) {
        BigDecimal current = ledgerPort.getBalance(cmd.accountNumber());
        BigDecimal next = current.subtract(cmd.amount());
        if (next.compareTo(MIN_BALANCE) < 0) {
            return new PostingPorts.WithdrawOutcome(false, "51", current);
        }
        ledgerPort.saveBalance(cmd.accountNumber(), next);
        return new PostingPorts.WithdrawOutcome(true, "00", next);
    }
}
```

Ada dua detail penting pada `WithdrawCashUseCase`:

1. **Constructor injection tanpa `@Autowired` atau `@Service`:** Dependensi `LedgerAccountPort` dikirim melalui constructor Java biasa. Class ini tetap merupakan POJO (*Plain Old Java Object*) murni.
2. **Perbandingan `BigDecimal` dengan `.compareTo(...)`:** Saldo akhir dibandingkan dengan `MIN_BALANCE` (`50000.00`) menggunakan `compareTo`, bukan `equals`, karena `compareTo` membandingkan nilai numerik tanpa terpengaruh perbedaan *scale* (misalnya `50000` vs `50000.00`).

### Langkah 4 · Menyambungkan adapter REST dan composition root di ArchController

Karena `WithdrawCashUseCase` dan `Iso8583AtmAclAdapter` tidak memakai `@Service` atau `@Component`, kita tetap membutuhkan satu tempat untuk merakitnya menjadi Spring bean saat aplikasi berjalan. Peran ini disebut **Composition Root**, yang di `ArchController.java` diwakili oleh inner static class `@Configuration ArchWiring`.

```java
// File: kode/bank-arch/src/main/java/com/example/belajar/arch/ArchController.java
package com.example.belajar.arch;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/arch")
public class ArchController {
    private final PostingPorts.Iso8583AtmAclAdapter atmAdapter;

    public ArchController(PostingPorts.Iso8583AtmAclAdapter atmAdapter) {
        this.atmAdapter = atmAdapter;
    }

    public record IsoAtmRequest(String de3, String de4, String de102) {}

    @PostMapping("/atm-acl/withdraw")
    public PostingPorts.WithdrawOutcome withdrawFromAtm(@RequestBody IsoAtmRequest req) {
        return atmAdapter.handleIso0200(req.de3(), req.de4(), req.de102());
    }

    @Configuration
    static class ArchWiring {
        @Bean
        PostingPorts.LedgerAccountPort ledgerAccountPort() {
            return new PostingPorts.InMemoryLedgerPort();
        }

        @Bean
        WithdrawCashUseCase withdrawCashUseCase(PostingPorts.LedgerAccountPort port) {
            return new WithdrawCashUseCase(port);
        }

        @Bean
        PostingPorts.Iso8583AtmAclAdapter iso8583AtmAclAdapter(WithdrawCashUseCase uc) {
            return new PostingPorts.Iso8583AtmAclAdapter(uc);
        }
    }
}
```

Dengan pola `@Bean` di `@Configuration`, seluruh ketergantungan pada framework Spring terisolasi di lapisan luar. Jika suatu saat Anda ingin mengganti `InMemoryLedgerPort` dengan implementasi PostgreSQL, Anda cukup mengubah satu baris di `ArchWiring` tanpa menyentuh `WithdrawCashUseCase` maupun `Iso8583AtmAclAdapter`.

### Langkah 5 · Menguji domain murni dan adapter HTTP di BankArchApplicationTests

`BankArchApplicationTests.java` memperlihatkan dua level pengujian yang saling melengkapi: unit test murni tanpa Spring context dan integration test endpoint via `MockMvc`.

```java
// File: kode/bank-arch/src/test/java/com/example/belajar/arch/BankArchApplicationTests.java
    @Test
    void useCaseMurniBerjalanTanpaSpringContext() {
        var port = new PostingPorts.InMemoryLedgerPort();
        var uc = new WithdrawCashUseCase(port);

        var ok = uc.execute(new PostingPorts.WithdrawCommand("9010000017", new BigDecimal("200000.00")));
        assertTrue(ok.success());
        assertEquals("00", ok.responseCode());
        assertEquals(0, new BigDecimal("800000.00").compareTo(ok.remainingBalance()));

        var fail = uc.execute(new PostingPorts.WithdrawCommand("9010000017", new BigDecimal("760000.00")));
        assertFalse(fail.success());
        assertEquals("51", fail.responseCode());
    }

    @Test
    void aclIso8583MenerjemahkanFrameKeUseCaseViaMockMvc() throws Exception {
        mockMvc.perform(post("/api/v1/arch/atm-acl/withdraw")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"de3\":\"011000\",\"de4\":\"000000250000\",\"de102\":\"9010000017\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.responseCode").value("00"));
    }
```

Perhatikan test pertama: `useCaseMurniBerjalanTanpaSpringContext()` langsung menginstansiasi `InMemoryLedgerPort` dan `WithdrawCashUseCase` menggunakan operator `new`. Test ini membuktikan bahwa aturan `BR-08` (saldo awal Rp1.000.000,00 ditarik Rp200.000,00 sukses menjadi Rp800.000,00, lalu ditarik Rp760.000,00 ditolak dengan kode `51` karena sisa Rp40.000,00 di bawah Rp50.000,00) dapat diverifikasi tanpa Spring sama sekali. Sementara test kedua memastikan wiring `@Bean`, deserialisasi JSON, dan penerjemahan ACL berjalan utuh lewat HTTP.

### Menjalankan dan menguji

Jalankan suite pengujian dari folder `kode\bank-arch` menggunakan Maven Wrapper di PowerShell:

```powershell
cd 02-spring-boot\bagian-4-arsitektur\35-arsitektur-aplikasi\kode\bank-arch
.\mvnw.cmd test
```

Atau jalankan skrip verifikasi otomatis dari folder `kode\`:

```powershell
cd 02-spring-boot\bagian-4-arsitektur\35-arsitektur-aplikasi\kode
pwsh -NoProfile -File .\uji.ps1
```

Hasil yang diharapkan:

```text
[INFO] Tests run: 2, Failures: 0, Errors: 0, Skipped: 0
[INFO] ------------------------------------------------------------------------
[INFO] BUILD SUCCESS
[INFO] ------------------------------------------------------------------------
```

Jika Anda menjalankan `.\uji.ps1`, baris terakhir akan menampilkan:

```text
LULUS bank-arch
```

## Konvensi & best practice production

Tim backend Java/Spring Boot di lingkungan enterprise menerapkan beberapa disiplin agar batas arsitektur tetap bertahan saat jumlah developer dan fitur bertambah:

- **Pisahkan model domain, persistence, dan transport:** Jangan pernah memakai class `@Entity` JPA sebagai `@RequestBody` atau return type controller. Gunakan record DTO di adapter masuk, command/domain object di inti, dan entitas terpisah di adapter persistence.
- **Isolasi composition root:** Simpan perakitan `@Bean` untuk use case dan adapter di class konfigurasi khusus (`@Configuration`). Dengan begitu, domain tetap bebas dari anotasi framework (meskipun di aplikasi Spring Boot pragmatis, sebagian tim mengizinkan `@Transactional` pada application service selama tidak mencemari entity domain).
- **Gunakan `BigDecimal` dan `Clock` secara konsisten:** Semua nominal uang wajib memakai `BigDecimal` dengan `RoundingMode` eksplisit. Untuk aturan bisnis yang bergantung pada waktu (misalnya cut-off EOD atau masa berlaku hold), suntikkan `java.time.Clock` melalui port atau parameter agar unit test domain tetap deterministik.
- **Verifikasi batas package secara otomatis:** Jangan hanya mengandalkan disiplin code review. Di proyek production (seperti yang diterapkan pada Capstone M3), pasang tes ArchUnit atau Spring Modulith `ApplicationModules.of(...).verify()` di pipeline CI agar pelanggaran import dari domain ke adapter atau antarmodul langsung menggagalkan build.
- **Komentar kode dalam bahasa tim:** Pada modul ini komentar penjelasan ditulis dalam bahasa Indonesia agar selaras dengan materi belajar; di banyak tim engineering multinasional, komentar kode dan javadoc umumnya ditulis dalam bahasa Inggris.

> [!IMPORTANT]
> **Di production:** Tempatkan seluruh DTO eksternal (`Iso8583Frame`, `SnapTransferRequest`) di package adapter dan konversikan segera ke command domain di batas ACL. Jangan pernah meneruskan payload mentah protokol pihak ketiga ke dalam method use case inti, dan catat setiap perubahan pemetaan kode error (misalnya domain outcome ke `DE39` atau kode SNAP 7 digit) dalam tabel pemetaan yang teruji oleh unit test.

## Kesalahan umum (anti-pattern)

Berikut adalah empat kesalahan arsitektur yang paling sering terjadi saat membangun aplikasi Spring Boot multi-channel beserta perbaikannya.

### 1. Membocorkan parsing protokol ISO 8583 atau SNAP ke dalam use case domain

Menaruh parsing `DE3`, `DE4`, atau pengecekan header `X-EXTERNAL-ID` langsung di dalam service transaksi membuat domain inti terikat pada satu format channel.

```java
// Pseudo-code, tidak untuk dijalankan (salah)
public class WithdrawCashUseCase {
    public String executeIso(String de3, String de4, String de102) {
        if (!"011000".equals(de3)) return "12";
        BigDecimal amount = new BigDecimal(Long.parseLong(de4));
        // logika saldo bercampur dengan format ATM...
        return "00";
    }
}
```

Akibatnya: Ketika channel baru seperti mobile banking atau teller web ingin memanggil logika tarik tunai yang sama, caller terpaksa merakit string palsu `de3="011000"` dan mem-format nominal menjadi 12 digit hanya agar bisa memanggil use case. Setiap perubahan format switch ATM juga berisiko merusak transaksi teller.

```java
// File: kode/bank-arch/src/main/java/com/example/belajar/arch/WithdrawCashUseCase.java (benar)
public class WithdrawCashUseCase {
    private static final BigDecimal MIN_BALANCE = new BigDecimal("50000.00");
    private final PostingPorts.LedgerAccountPort ledgerPort;

    public WithdrawCashUseCase(PostingPorts.LedgerAccountPort ledgerPort) {
        this.ledgerPort = ledgerPort;
    }

    public PostingPorts.WithdrawOutcome execute(PostingPorts.WithdrawCommand cmd) {
        BigDecimal current = ledgerPort.getBalance(cmd.accountNumber());
        BigDecimal next = current.subtract(cmd.amount());
        if (next.compareTo(MIN_BALANCE) < 0) {
            return new PostingPorts.WithdrawOutcome(false, "51", current);
        }
        ledgerPort.saveBalance(cmd.accountNumber(), next);
        return new PostingPorts.WithdrawOutcome(true, "00", next);
    }
}
```

### 2. Mengimpor `HttpServletRequest` atau mengembalikan `@Entity` JPA dari domain

Sebagian developer tergoda membaca IP klien atau header otorisasi langsung dari `HttpServletRequest` di dalam use case, atau mengembalikan entitas `@Entity` langsung ke controller untuk menghemat penulisan DTO.

```java
// Pseudo-code, tidak untuk dijalankan (salah)
public class WithdrawService {
    public AccountEntity withdraw(HttpServletRequest request, String accountNo, BigDecimal amount) {
        String ip = request.getRemoteAddr();
        // memodifikasi dan mengembalikan JPA Entity langsung ke REST controller
        return accountRepository.findById(accountNo).orElseThrow();
    }
}
```

Akibatnya: Use case tidak dapat dipanggil dari consumer Kafka, job Spring Batch EOD, maupun listener socket ATM karena tidak ada konteks HTTP servlet. Mengembalikan `@Entity` langsung juga membuka risiko `LazyInitializationException` saat serialisasi JSON dan membocorkan struktur tabel internal ke klien.

```java
// File: kode/bank-arch/src/main/java/com/example/belajar/arch/ArchController.java (benar)
    @PostMapping("/atm-acl/withdraw")
    public PostingPorts.WithdrawOutcome withdrawFromAtm(@RequestBody IsoAtmRequest req) {
        return atmAdapter.handleIso0200(req.de3(), req.de4(), req.de102());
    }
```

### 3. Menguji aturan bisnis murni dengan `@SpringBootTest`

Menggunakan `@SpringBootTest` dan `@MockitoBean` untuk menguji perhitungan saldo minimum `BR-08` membuat test suite berjalan puluhan detik padahal logikanya hanya operasi aritmetika `BigDecimal`.

```java
// Pseudo-code, tidak untuk dijalankan (salah)
@SpringBootTest
class WithdrawRuleSlowTest {
    @Autowired WithdrawCashUseCase useCase;
    @MockitoBean PostingPorts.LedgerAccountPort port;
    // butuh beberapa detik hanya untuk memverifikasi pengurangan saldo
}
```

Akibatnya: Feedback loop developer melambat drastis. Saat jumlah skenario aturan bisnis mencapai ratusan kasus, developer cenderung melewatkan eksekusi test lokal sebelum commit.

```java
// File: kode/bank-arch/src/test/java/com/example/belajar/arch/BankArchApplicationTests.java (benar)
    @Test
    void useCaseMurniBerjalanTanpaSpringContext() {
        var port = new PostingPorts.InMemoryLedgerPort();
        var uc = new WithdrawCashUseCase(port);

        var ok = uc.execute(new PostingPorts.WithdrawCommand("9010000017", new BigDecimal("200000.00")));
        assertTrue(ok.success());
        assertEquals("00", ok.responseCode());
        assertEquals(0, new BigDecimal("800000.00").compareTo(ok.remainingBalance()));
    }
```

### 4. Memaksakan Hexagonal penuh untuk endpoint baca/katalog sederhana

Menerapkan pola port, adapter, command, dan mapper berlapis untuk fitur sederhana seperti membaca daftar parameter produk tabungan (`GET /api/v1/products`) menciptakan banyak file boilerplate tanpa nilai tambah.

```java
// Pseudo-code, tidak untuk dijalankan (berlebihan untuk query baca sederhana)
// ProductController -> ProductInboundPort -> GetProductsUseCase -> ProductOutboundPort -> JpaProductAdapter -> ProductMapper -> ProductResponse
```

Akibatnya: Developer harus melompati lima atau enam file hanya untuk menambah satu kolom tampilan di endpoint katalog. Untuk konteks baca sederhana tanpa aturan bisnis kompleks atau protokol eksternal, pendekatan Vertical Slice atau query langsung ke read model jauh lebih efektif.

> [!WARNING]
> **Jebakan:** Menyebarkan kode MTI `0200` atau `DE39=51` ke dalam service domain membuat aturan saldo (`BR-08`) terikat mati pada protokol ATM dan sulit dipakai ulang untuk channel teller maupun mobile. Sebaliknya, memaksakan arsitektur Hexagonal penuh di semua modul tanpa melihat kompleksitasnya hanya menambah boilerplate yang memperlambat tim.

## Di dunia nyata

Pada sistem core banking **Bank Kenari (PT Bank Kenari Nusantara)** yang melayani nasabah di cabang Jakarta, Makassar, dan Jayapura, transaksi masuk melalui beberapa jalur dengan protokol yang sangat berbeda:

1. **Jaringan ATM (ISO 8583):** Mesin ATM mengirim pesan `MTI 0200` ke layanan gateway jPOS. Adapter ACL di batas sistem membaca `DE3=011000`, `DE102=9010000017`, dan `DE4=000000200000`, lalu menerjemahkannya menjadi command domain `WithdrawCommand("9010000017", 200000)`. Jika `WithdrawCashUseCase` menolak transaksi karena melanggar batas saldo minimum Rp50.000,00 (`BR-08`), ACL memetakan hasil domain ke `DE39=51` tanpa domain pernah tahu arti angka `51`.
2. **Mitra Open API (SNAP BI):** Aplikasi fintech mitra mengirim request HTTP bertanda tangan asimetris dengan header `X-EXTERNAL-ID`. Adapter SNAP menerjemahkan payload tersebut ke command domain yang sama, lalu memetakan hasil penolakan saldo menjadi kode respons SNAP 7 digit `4031714` dan HTTP `403`.
3. **Katalog Produk & Laporan:** Bounded context `product-catalog` yang relatif statis cukup memakai gaya Vertical Slice yang ringkas dan langsung, sebagaimana dicatat tim di ADR arsitektur mereka.

Ingat kembali perbedaan lingkup antara laboratorium di `./kode/` dan sistem produksi Bank Kenari: proyek `bank-arch` menjalankan simulasi offline *in-memory* (`InMemoryLedgerPort` berbasis `ConcurrentHashMap` dan endpoint HTTP simulasi `ArchController`) agar Anda dapat memverifikasi batas arsitektur secara cepat tanpa infrastruktur eksternal. Di produksi, `LedgerAccountPort` diimplementasikan oleh adapter PostgreSQL dengan *pessimistic/optimistic locking* dan pencatatan jurnal *double-entry*, sedangkan adapter ATM terhubung ke jaringan switch melalui TCP socket jPOS.

## Latihan

Kerjakan empat latihan berjenjang berikut untuk menguji pemahaman Anda. Solusi lengkap masing-masing latihan tersedia di folder `solusi/latihan-1/` hingga `solusi/latihan-4/`. Untuk menjalankannya di PowerShell dengan Java 25, pastikan `java` di PATH menunjuk ke JDK 25 atau jalankan lewat `$env:JAVA_HOME\bin\java.exe -ea <NamaFile.java>`.

1. **[Dasar]** Buka dan pelajari [`solusi/latihan-1/`](solusi/latihan-1/README.md) (`HexagonalWithdrawUseCase.java`). Implementasikan fungsi `canWithdraw(AccountPort port, String accountNo, BigDecimal amount)` yang memverifikasi apakah sisa saldo setelah penarikan masih minimal `50000.00`, lalu uji memakai implementasi fake lambda `AccountPort` tanpa menyalakan Spring atau database.
   - *Kriteria selesai:* Perintah `java -ea HexagonalWithdrawUseCase.java` (atau lewat `$env:JAVA_HOME\bin\java.exe`) selesai tanpa `AssertionError` dan mencetak `LULUS HexagonalWithdrawUseCase`.
2. **[Menengah]** Pelajari [`solusi/latihan-2/`](solusi/latihan-2/README.md) (`Iso8583AclMapper.java`). Bangun method `fromIso(String de3, String de4, String de102)` yang memvalidasi `de3` bernilai `"011000"` (melempar `IllegalArgumentException` jika bukan tarik tunai) dan mengonversi string 12 digit `de4` menjadi `BigDecimal` pada record `WithdrawCmd`.
   - *Kriteria selesai:* Eksekusi `Iso8583AclMapper.java` dengan flag `-ea` lulus seluruh assertion dan mencetak `LULUS Iso8583AclMapper`.
3. **[Menengah]** Pelajari [`solusi/latihan-3/`](solusi/latihan-3/README.md) (`SnapStatusMapper.java`). Buat pemetaan hasil domain (`OK`, `INSUFFICIENT_FUNDS`, `DUPLICATE`) ke kode respons 7 digit SNAP BI (`2001700`, `4031714`, `4091700`) dengan fallback default `"5001700"`.
   - *Kriteria selesai:* Eksekusi `SnapStatusMapper.java` dengan flag `-ea` memetakan `"OK"` ke `"2001700"` serta `"DUPLICATE"` ke `"4091700"` dan mencetak `LULUS SnapStatusMapper`.
4. **[Tantangan]** Pelajari [`solusi/latihan-4/`](solusi/latihan-4/README.md) (`AdrStyleRegistry.java`). Rancang registri pemetaan gaya arsitektur tiap bounded context Bank Kenari (`transaction`, `paymentgateway` → `HEXAGONAL`, `product-catalog` → `VERTICAL_SLICE`) dan verifikasi konsistensinya sesuai keputusan ADR.
   - *Kriteria selesai:* Eksekusi `AdrStyleRegistry.java` dengan flag `-ea` lulus seluruh assertion pemetaan bounded context dan mencetak `LULUS AdrStyleRegistry`.

## Ringkasan

- **Arah ketergantungan menentukan kelenturan sistem:** Dalam Clean dan Hexagonal Architecture, detail infrastruktur (controller HTTP, ORM/JPA, protokol eksternal) bergantung pada domain inti melalui port abstrak, bukan sebaliknya.
- **Dependency Inversion mempercepat pengujian:** Karena `WithdrawCashUseCase` hanya bergantung pada interface `LedgerAccountPort`, aturan bisnis seperti saldo minimum `BR-08` dapat diuji dalam milidetik menggunakan implementasi *in-memory* tanpa `@SpringBootTest`.
- **Anti-Corruption Layer menjaga kebersihan bahasa domain:** Protokol asing seperti ISO 8583 (`MTI 0200`, `DE3`, `DE4`, `DE39`) dan SNAP BI (`2001700`, `4031714`, `4091700`) harus diterjemahkan di batas adapter agar logika perbankan inti tidak tercemar.
- **Pilih gaya arsitektur secara proporsional:** Gunakan Hexagonal Architecture untuk modul inti berisiko tinggi dan adapter channel, serta Vertical Slice untuk endpoint katalog atau laporan sederhana.
- **Compiler Java single-module tidak menegakkan batas package secara otomatis:** Gunakan modul terpisah (Maven multi-module / Spring Modulith) atau ArchUnit untuk mencegah kebocoran import antar-layer di CI.
- **Catat keputusan di ADR:** Setiap pemilihan gaya arsitektur per bounded context beserta trade-off-nya perlu didokumentasikan dalam ADR agar tim tetap selaras saat sistem berkembang.

## Referensi resmi

- [Spring Framework Reference · Core Technologies (IoC Container)](https://docs.spring.io/spring-framework/reference/core.html)
- [Spring Boot Reference · Structuring Your Code](https://docs.spring.io/spring-boot/reference/using/structuring-your-code.html)
- [Alistair Cockburn · Hexagonal Architecture (Ports and Adapters)](https://alistair.cockburn.us/hexagonal-architecture/)
- [Martin Fowler · Presentation Domain Data Layering & Architecture](https://martinfowler.com/bliki/PresentationDomainDataLayering.html)
- [Documenting Architecture Decisions (Michael Nygard · ADR)](https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions)

## Checkpoint capstone

Terapkan konsep modul ini pada [Capstone · Mini Core Banking Milestone M3](../../capstone-core-banking/README.md):

- [ ] Pisahkan adapter channel (`paymentgateway`, simulator ATM ISO 8583) memakai pola Anti-Corruption Layer sehingga domain inti `transaction` dan `account` hanya menerima command domain murni.
- [ ] Pastikan use case inti dan aturan saldo (`BR-08`) dapat diuji dengan unit test murni tanpa menyalakan Spring context atau database.
- [ ] Catat pilihan gaya arsitektur per bounded context Bank Kenari serta alasan pemilihan teknologi di dalam dokumen ADR pada direktori `docs/adr/` capstone.

---

← [34 · File, dokumen & notifikasi](../../bagian-3-production-ready/34-file-dokumen-dan-notifikasi/README.md) · [Bagian IV](../README.md) · [Silabus](../../../SILABUS.md) · [36 · Domain-Driven Design (DDD)](../36-domain-driven-design/README.md) →
