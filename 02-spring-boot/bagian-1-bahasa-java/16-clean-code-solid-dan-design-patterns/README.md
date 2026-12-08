<!-- status:draft -->

# Modul 16 · Clean code, SOLID & design patterns

> **Track:** Spring Boot (Java) · **Bagian I:** Bahasa dari nol (Java) · **Level:** Pemula · **Estimasi:** ±5 jam

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Menulis kode Java 25 yang bersih dan ekspresif menurut prinsip [clean code](../../../05-lampiran/glosarium.md#clean-code): penamaan bermakna, method pendek dengan guard clause, refactoring dasar, serta penerapan [DRY](../../../05-lampiran/glosarium.md#dry), [KISS](../../../05-lampiran/glosarium.md#kiss), dan [YAGNI](../../../05-lampiran/glosarium.md#yagni).
2. Menerapkan lima prinsip **[SOLID](../../../05-lampiran/glosarium.md#solid)** pada domain perbankan **Bank Rekaan Nusantara** (`PolaDesainBank.java`).
3. Memilih dan mengimplementasikan [design pattern](../../../05-lampiran/glosarium.md#design-pattern) Creational ([Factory](../../../05-lampiran/glosarium.md#factory), [Builder](../../../05-lampiran/glosarium.md#builder), serta risiko [Singleton](../../../05-lampiran/glosarium.md#singleton)), Structural ([Adapter](../../../05-lampiran/glosarium.md#adapter), [Decorator](../../../05-lampiran/glosarium.md#decorator), [Facade](../../../05-lampiran/glosarium.md#facade), [Proxy](../../../05-lampiran/glosarium.md#proxy)), dan Behavioral ([Strategy](../../../05-lampiran/glosarium.md#strategy), [Observer](../../../05-lampiran/glosarium.md#observer), [Template Method](../../../05-lampiran/glosarium.md#template-method), [Chain of Responsibility](../../../05-lampiran/glosarium.md#chain-of-responsibility)).
4. Memahami bagaimana Spring Boot sendiri memanfaatkan pola tersebut di dunia nyata—terutama Template Method di `JdbcTemplate` serta Dynamic Proxy di mekanisme AOP (`@Transactional`, `@Cacheable`).
5. Menutup **Bagian I** dengan fondasi desain berorientasi objek Java 25 yang kokoh sebelum memasuki framework Spring Boot 4 pada Bagian II.

---

## Konsep

Saat kode layanan kliring, kurs valas, dan mutasi rekening **Bank Rekaan Nusantara** bertambah dari ratusan baris ke puluhan ribu baris, tantangan utama tim rekayasa bergeser dari "apakah program ini bisa berjalan" menjadi **"berapa biaya dan risiko mengubah satu aturan bisnis bulan depan?"**. Kode yang bercampur aduk—di mana logika biaya RTGS bersatu dengan panggilan SQL mentah, formatting string log, dan validasi token—langsung membengkak menjadi sistem rapuh di mana perbaikan kecil di satu fitur menciptakan regresi fatal di fitur lain.

**[Clean code](../../../05-lampiran/glosarium.md#clean-code)**, prinsip **[SOLID](../../../05-lampiran/glosarium.md#solid)**, serta **[design pattern](../../../05-lampiran/glosarium.md#design-pattern)** menyediakan bahasa rancangan bersama bagi tim pengembang Java dan Spring Boot. Dengan membatasi tanggung jawab tiap kelas, bergantung pada interface bukan implementasi konkret, serta memilih pola yang tepat, Anda bukan hanya membuat kode lebih mudah dipahami dan diuji dengan JUnit/Mockito, tetapi juga langsung memahami cara kerja internal Spring Boot 4 itu sendiri!

```
Arsitektur Clean Code, SOLID & Design Patterns Bank Rekaan Nusantara (Java 25)
   │
   ├──► Clean Code & Refactoring: Penamaan Jelas | Method Kecil | DRY · KISS · YAGNI
   │
   ├──► 5 Pilar SOLID: SRP · OCP · LSP · ISP · DIP (Arah ketergantungan -> interface!)
   │
   └──► 3 Keluarga Design Patterns & Padanannya di Spring Boot 4:
           ├─► Creational : Builder, Factory, Singleton (Spring IoC bean scope)
           ├─► Structural : Adapter, Decorator, Facade, Proxy (Spring AOP Proxy)
           └─► Behavioral : Strategy, Observer, Template Method (JdbcTemplate), Chain (Security Filter)
```

### 1. Clean Code, Refactoring Dasar, dan Keseimbangan DRY / KISS / YAGNI

Kode yang baik tidak memerlukan puluhan komentar penjelasan karena struktur dan namanya sudah berbicara sendiri:
- **Penamaan mengungkap niat dan konvensi Java**: kelas & record memakai `PascalCase` (`TransaksiKliring`), method dan variabel memakai `camelCase` (`hitungBiayaAdmin`, `totalDebit`), sedangkan konstanta `static final` memakai `UPPER_SNAKE_CASE` (`BIAYA_ADMIN`). Hindari singkatan samar seperti `trxMgr2`, `d`, atau `proc()`.
- **Method kecil dengan early return & ekstrak method**: apabila sebuah method mulai melampaui 25–30 baris dengan blok `if` bercabang dalam, lakukan [refactoring](../../../05-lampiran/glosarium.md#refactoring) sederhana: balikkan kondisi error ke bagian atas (guard clause) lalu pecah langkah sub-tugas menjadi helper privat yang diberi nama deskriptif. Misalnya pada fungsi pencairan transfer panjang, ekstraksi langkah menjadi `validasiSaldoMinimum(...)`, `hitungBiayaJalur(...)`, dan `kirimAudit(...)` membuat alur utama terbaca seperti daftar isi lima baris yang rapi.

Bagaimana melakukan [refactoring](../../../05-lampiran/glosarium.md#refactoring) secara aman pada proyek **Bank Rekaan Nusantara**? Pegang dua langkah disiplin berikut sebelum memindahkan sebaris kode pun:
1. **Pastikan unit test JUnit Modul 15 hijau lebih dulu** sebagai jaring pengaman agar setiap penyederhanaan struktur tidak diam-diam mengubah hasil kalkulasi `BigDecimal`.
2. **Kenali tiga pola refactoring paling sering terpakai**: Extract Method (memecah method panjang ke sub-method terfokus), Introduce Parameter Object / Record (mengelompokkan 4–5 argumen terkait ke satu `record InstruksiTransfer`), serta Replace Conditional with Polymorphism (mengubah blok panjang `if (jalur.equals(...))` menjadi interface `StrategiBiayaTransfer`).

Gunakan tiga kompas rancangan ini sebelum membuat abstraksi baru:
1. **[DRY](../../../05-lampiran/glosarium.md#dry) (Don't Repeat Yourself)**: setiap pengetahuan aturan bisnis—seperti tarif batas BI-FAST atau rumus bunga deposito—memiliki satu tempat otoritatif tunggal. Namun, jangan menggabungkan dua blok kode yang kebetulan mirip saat ini jika konsep bisnisnya berbeda dan kelak berevolusi berlawanan.
2. **[KISS](../../../05-lampiran/glosarium.md#kiss) (Keep It Simple, Stupid)**: Java 25 memberi `record`, switch expression, dan lambda ringkas; pilih solusi paling sederhana yang lulus seluruh tes daripada pola berlapis yang membingungkan pemula.
3. **[YAGNI](../../../05-lampiran/glosarium.md#yagni) (You Aren't Gonna Need It)**: jangan membangun infrastruktur plugin generik sebelum benar-benar ada dua atau tiga kebutuhan bisnis konkret yang membutuhkannya.

### 2. Lima Prinsip SOLID dengan Contoh Java

Prinsip **[SOLID](../../../05-lampiran/glosarium.md#solid)** bekerja saling melengkapi agar kode perbankan Java mudah dirawat dan mudah diuji dengan Mockito tanpa context Spring penuh:

| Prinsip | Definisi Praktis di Java | Pelanggaran Klasik (Bau Kode) | Wujud Sehat di Modul Ini (`PolaDesainBank`) |
| :--- | :--- | :--- | :--- |
| **Single Responsibility (SRP)** | Setiap kelas punya satu alasan berubah | Satu kelas `BankService` menghitung biaya, menyusun ISO-8583, kirim SMS, & tulis DB | Pemisahan `StrategiBiayaTransfer`, `GatewayCoreBanking`, `PenerbitEventTransfer`, & `FasadTransferBank` |
| **Open/Closed (OCP)** | Mudah tambah fitur baru via ekstensi, tanpa bongkar kode lama yang stabil | `if (jalur.equals("BIFAST")) ... else if ("RTGS") ...` di 6 service berbeda | Menambah `BiayaSkn implements StrategiBiayaTransfer` tanpa mengedit `FasadTransferBank` |
| **Liskov Substitution (LSP)** | Subclass/implementasi bisa dipakai menggantikan kontrak induk secara aman | Subclass melempar `UnsupportedOperationException` pada method kontrak wajib | Setiap `StrategiBiayaTransfer` mematuhi janji `hitungBiaya(nominal)` positif secara konsisten |
| **Interface Segregation (ISP)** | Pecah interface gemuk menjadi interface kecil khusus kliennya | Interface `BankingAllInOne` berisi 15 method transfer, deposito, KPR, sekaligus pajak | Interface fokus kecil seperti `LayananSaldo`, `PendengarTransfer`, dan `GatewayCoreBanking` |
| **Dependency Inversion (DIP)** | Layanan bisnis bergantung pada interface abstraksi, bukan class konkret luar | `LayananTransfer` memanggil `new SistemCoreLama()` langsung di dalam tubuh method | `FasadTransferBank` menerima interface `GatewayCoreBanking` melalui constructor |

### 3. Pola Creational: Factory, Builder, dan Risiko Singleton

- **[Factory](../../../05-lampiran/glosarium.md#factory)** (`buatStrategi(String jalur)`): memusatkan logika penciptaan objek strategi berdasarkan tipe konfigurasi (`"BIFAST"` atau `"RTGS"`) ke satu titik pembuatan tunggal menggunakan switch expression Java 25, membebaskan pemanggil dari keputusan `new`.
- **[Builder](../../../05-lampiran/glosarium.md#builder)** (`BuilderInstruksiTransfer`): memecahkan masalah telescoping constructor (`new InstruksiTransfer(a, b, null, null, c, true)`) yang membingungkan dan rawan tertukar urutan parameter String. Dengan `.dari("1001").ke("2002").sejumlah(...).build()`, kode pemanggil terbaca seperti kalimat natural dan validasi invariant dijalankan tepat sekali di dalam `.build()` sebelum memproduksi `record InstruksiTransfer` yang 100% immutable!
- **[Singleton](../../../05-lampiran/glosarium.md#singleton) (dan kehati-hatian pada JVM)**: memastikan hanya ada satu instans di satu JVM. Membuat Singleton statis klasik (`private static final Cache INSTANCE = ...`) di luar framework membawa bahaya nyata: menciptakan dependency terselubung yang sulit di-mock di JUnit serta berisiko race condition bila menyimpan state mutable bersama! Di ekosistem **Spring Boot**, hampir seluruh `@Service` dan `@Repository` dikelola otomatis sebagai **singleton bean oleh Spring IoC container**—jadi Anda tidak pernah perlu menulis pola static `getInstance()` secara manual sekaligus tetap mempertahankan constructor injection yang bersih untuk pengujian.

### 4. Pola Structural: Adapter, Decorator, Facade, dan Dynamic Proxy (Spring AOP Style)

- **[Adapter](../../../05-lampiran/glosarium.md#adapter)** (`AdaptorCoreBank`): menjembatani SDK inti perbankan warisan (`SistemCoreLama.postLedger(String code, long cents)`) ke interface modern berbasis `BigDecimal` milik domain baru (`GatewayCoreBanking.kirim(String ref, BigDecimal totalDebit)`). Layanan bisnis sama sekali tidak tercemari tipe data `long cents` milik sistem core lama!
- **[Decorator](../../../05-lampiran/glosarium.md#decorator)** (`DekoratorAuditTransfer`): membungkus implementasi `GatewayCoreBanking` apa pun untuk menyuntikkan pencatatan audit log di sekitar pemanggilan aslinya tanpa menyentuh kode adaptor maupun kelas inti.
- **[Facade](../../../05-lampiran/glosarium.md#facade)** (`FasadTransferBank`): menyederhanakan koordinasi beberapa kolaborator (`StrategiBiayaTransfer` + `GatewayCoreBanking` + `PenerbitEventTransfer`) di belakang satu method transaksi tingkat tinggi `eksekusi(...)`.
- **[Proxy](../../../05-lampiran/glosarium.md#proxy) (`java.lang.reflect.Proxy` & Spring AOP)**: sekilas mirip Decorator karena sama-sama membungkus target di balik interface yang identik (`LayananSaldo`), tetapi tujuan Proxy adalah **mengendalikan akses atau menempelkan perilaku lintas-modul (cross-cutting concern) secara dinamis saat runtime**. Java SE menyediakan `Proxy.newProxyInstance(...)` langsung di library standar! Persis mekanisme Dynamic Proxy dan CGLIB inilah yang menggerakkan anotasi **`@Transactional`**, **`@Async`**, dan **`@Cacheable`** di Spring Boot: Spring membungkus service Anda dengan Proxy yang membuka transaksi SQL sebelum method Anda jalan lalu otomatis me-commit (atau me-rollback bila ada RuntimeException) sesudahnya! Perhatikan perbedaan mekanismenya di balik layar: **JDK Dynamic Proxy** mengharuskan kelas target mengimplementasikan minimal satu interface (seperti `LayananSaldo`), sedangkan ketika sebuah `@Service` ditulis tanpa interface, Spring Boot beralih membuat subclass dinamis saat runtime menggunakan bytecode library **CGLIB**—yang berarti kelas atau method target `@Transactional` **tidak boleh bertanda `final`** agar CGLIB dapat melakukan override di subclass proxy tersebut!

### 5. Pola Behavioral & Pola Internal Spring (`JdbcTemplate`, Security Filter Chain)

Empat pola Behavioral kunci di proyek Java modern:
- **[Strategy](../../../05-lampiran/glosarium.md#strategy)** (`StrategiBiayaTransfer`): memisahkan algoritma kalkulasi tarif ke class independen agar mudah dipertukarkan maupun ditambah jalur kliring baru tanpa risiko merusak jalur lama.
- **[Observer](../../../05-lampiran/glosarium.md#observer)** (`PenerbitEventTransfer` & `PendengarTransfer`): menyiarkan kejadian sukses ke daftar listener yang berlangganan tanpa mengikat inti transfer pada detail notifikasi push, email, atau analitik—di Spring Boot terwujud sebagai `ApplicationEventPublisher` & `@EventListener`.
- **[Template Method](../../../05-lampiran/glosarium.md#template-method)** (`TemplateEksekusiTransaksi`): class abstrak induk mengunci urutan baku siklus eksekusi (`bukaSesi()` -> `prosesInti()` -> `tutupSesi()`), sementara pemanggil atau subclass hanya mengisi langkah yang berubah (`prosesInti()`). Persis cara kerja **`JdbcTemplate`** dan **`TransactionTemplate`** milik Spring yang otomatis menangani pembukaan koneksi JDBC, catch SQLException, hingga penutupan resource di `finally` sementara Anda cukup menyediakan query SQL-nya!
- **[Chain of Responsibility](../../../05-lampiran/glosarium.md#chain-of-responsibility)** (`FilterTransfer`): merangkai komponen pemeriksa request (cek otentikasi token -> cek batas nominal transfer -> handler eksekusi akhir). Setiap filter bisa menghentikan aliran lebih awal dengan `401_UNAUTHORIZED` atau meneruskan ke filter berikutnya (`next.teruskan()`). Inilah mekanisme tepat di balik **Jakarta Servlet Filter** dan **Spring Security `SecurityFilterChain`**!

| Kebutuhan Arsitektur di Spring Boot | Pola Desain yang Bekerja di Baliknya | Kelas / Fitur Nyata Spring Framework |
| :--- | :--- | :--- |
| **Menangani transaksi & logging di puluhan service tanpa duplikasi** | Dynamic Proxy (AOP) | `@Transactional`, `@Cacheable`, JDK Dynamic Proxy / CGLIB |
| **Mengelola koneksi JDBC & penutupan resource `finally` seragam** | Template Method + Callback | `JdbcTemplate`, `RestClient` / `TransactionTemplate` |
| **Menyaring HTTP request, CORS, rate-limit, dan JWT bertahap** | Chain of Responsibility | `FilterChain` & `SecurityFilterChain` (Spring Security) |
| **Memicu kirim email/audit setelah transaksi DB sukses** | Observer | `ApplicationEventPublisher` & `@EventListener` |
| **Mengonversi API gateway mitra lama ke model domain bersih** | Adapter | Wrapper `*ClientAdapter` pada lapisan infrastruktur |

> [!IMPORTANT]
> **Di production:** Pahami rahasia **Spring AOP Proxy self-invocation trap**: karena fitur seperti `@Transactional` dan `@Cacheable` bekerja melalui **Proxy** yang membungkus bean dari luar, jika Method A di dalam bean yang sama memanggil `this.methodB()` secara langsung, pemanggilan itu tidak melewati Proxy dan anotasi di `methodB()` akan **diabaikan diam-diam**! Mengerti konsep Proxy dari akar Java memberi Anda kemampuan diagnosa yang tidak dimiliki pemula yang hanya menghafal anotasi framework.

> [!WARNING]
> **Jebakan:** Hindari memaksakan pola berat seperti Abstract Factory bertingkat lima atau hirarki pewarisan dalam demi meniru buku teks lama pada masalah sederhana! Java modern (record + sealed interface + switch expression + lambda `@FunctionalInterface`) membuat banyak pola GoF klasik jauh lebih ramping tanpa berpuluh file kelas pembantu. Pastikan setiap interface atau pola baru benar-benar menyederhanakan ekstensi atau memudahkan unit testing.

> [!NOTE]
> **Yang baru di versi berikutnya:** Dengan fitur **Java 25** (`record`, pattern matching `switch`, lambda ringkas untuk `@FunctionalInterface`), menulis Factory (`switch` expression exhaustif), Strategy (lambda atau kelas `final` kecil), serta Builder validasi ketat terasa jauh lebih ringkas dan aman daripada era Java 8–11—membuat kode Clean Code & SOLID tidak lagi identik dengan boilerplate XML dan class berlembar-lembar.

---

## Praktik

Pada latihan utama ini kita menulis kelas `PolaDesainBank.java` di `02-spring-boot/bagian-1-bahasa-java/16-clean-code-solid-dan-design-patterns/kode/src/com/example/belajar/pola/PolaDesainBank.java` yang memadukan seluruh keluarga pola dalam satu skenario eksekusi terpadu **Bank Rekaan Nusantara** tanpa dependensi framework luar sama sekali.

### Implementasi Lengkap Clean Code, SOLID & Pola Spring-Style: `PolaDesainBank.java`

```java
// File: src/com/example/belajar/pola/PolaDesainBank.java
package com.example.belajar.pola;

import java.lang.reflect.Proxy;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

public final class PolaDesainBank {

    // 1. SOLID + Strategy + Factory
    public interface StrategiBiayaTransfer {
        String kodeJalur();

        BigDecimal hitungBiaya(BigDecimal nominal);
    }

    public static final class BiayaBiFast implements StrategiBiayaTransfer {
        @Override
        public String kodeJalur() {
            return "BIFAST";
        }

        @Override
        public BigDecimal hitungBiaya(BigDecimal nominal) {
            return new BigDecimal("2500.00");
        }
    }

    public static final class BiayaRtgs implements StrategiBiayaTransfer {
        @Override
        public String kodeJalur() {
            return "RTGS";
        }

        @Override
        public BigDecimal hitungBiaya(BigDecimal nominal) {
            return nominal.multiply(new BigDecimal("0.0005")).max(new BigDecimal("30000.00"))
                    .setScale(2, RoundingMode.HALF_UP);
        }
    }

    public static StrategiBiayaTransfer buatStrategi(String jalur) {
        return switch (jalur.toUpperCase(Locale.ROOT)) {
            case "BIFAST" -> new BiayaBiFast();
            case "RTGS" -> new BiayaRtgs();
            default -> throw new IllegalArgumentException("Jalur transfer tidak dikenal: " + jalur);
        };
    }

    // 2. Builder untuk instruksi immutable
    public record InstruksiTransfer(String sumber, String tujuan, BigDecimal nominal, String berita) {}

    public static final class BuilderInstruksiTransfer {
        private String sumber = "";
        private String tujuan = "";
        private BigDecimal nominal = BigDecimal.ZERO;
        private String berita = "Kliring";

        public BuilderInstruksiTransfer dari(String rekening) {
            this.sumber = rekening;
            return this;
        }

        public BuilderInstruksiTransfer ke(String rekening) {
            this.tujuan = rekening;
            return this;
        }

        public BuilderInstruksiTransfer sejumlah(BigDecimal nominal) {
            this.nominal = nominal;
            return this;
        }

        public BuilderInstruksiTransfer denganBerita(String berita) {
            this.berita = berita;
            return this;
        }

        public InstruksiTransfer build() {
            if (sumber.isBlank() || tujuan.isBlank()) {
                throw new IllegalStateException("Rekening sumber dan tujuan wajib diisi.");
            }
            if (nominal.compareTo(BigDecimal.ZERO) <= 0) {
                throw new IllegalArgumentException("Nominal transfer harus lebih dari nol.");
            }
            return new InstruksiTransfer(sumber, tujuan, nominal, berita);
        }
    }

    // 3. Adapter + Decorator + Facade + Observer
    public interface GatewayCoreBanking {
        String kirim(String ref, BigDecimal totalDebit);
    }

    public static final class SistemCoreLama {
        public String postLedger(String code, long cents) {
            return "CORE-" + code + "-" + cents;
        }
    }

    public static final class AdaptorCoreBank implements GatewayCoreBanking {
        private final SistemCoreLama coreLama;

        public AdaptorCoreBank(SistemCoreLama coreLama) {
            this.coreLama = coreLama;
        }

        @Override
        public String kirim(String ref, BigDecimal totalDebit) {
            long sen = totalDebit.multiply(new BigDecimal("100")).longValueExact();
            return coreLama.postLedger(ref, sen);
        }
    }

    public static final class DekoratorAuditTransfer implements GatewayCoreBanking {
        private final GatewayCoreBanking inti;
        private final List<String> logAudit;

        public DekoratorAuditTransfer(GatewayCoreBanking inti, List<String> logAudit) {
            this.inti = inti;
            this.logAudit = logAudit;
        }

        @Override
        public String kirim(String ref, BigDecimal totalDebit) {
            String kodeCore = inti.kirim(ref, totalDebit);
            logAudit.add("AUDIT_TRANSFER:" + kodeCore);
            return kodeCore;
        }
    }

    public interface PendengarTransfer {
        void saatTransferSukses(String kodeCore, BigDecimal totalDebit);
    }

    public static final class PenerbitEventTransfer {
        private final List<PendengarTransfer> pendengar = new ArrayList<>();

        public void daftar(PendengarTransfer listener) {
            pendengar.add(listener);
        }

        public void terbitkan(String kodeCore, BigDecimal totalDebit) {
            for (PendengarTransfer p : pendengar) {
                p.saatTransferSukses(kodeCore, totalDebit);
            }
        }
    }

    public static final class FasadTransferBank {
        private final GatewayCoreBanking gateway;
        private final PenerbitEventTransfer eventBus;

        public FasadTransferBank(GatewayCoreBanking gateway, PenerbitEventTransfer eventBus) {
            this.gateway = gateway;
            this.eventBus = eventBus;
        }

        public String eksekusi(InstruksiTransfer instruksi, StrategiBiayaTransfer strategi) {
            BigDecimal biaya = strategi.hitungBiaya(instruksi.nominal());
            BigDecimal totalDebit = instruksi.nominal().add(biaya);
            String kodeCore = gateway.kirim(instruksi.sumber() + "_" + instruksi.tujuan(), totalDebit);
            eventBus.terbitkan(kodeCore, totalDebit);
            return kodeCore;
        }
    }

    // 4. Template Method (ala Spring JdbcTemplate)
    public abstract static class TemplateEksekusiTransaksi {
        public final String jalankan() {
            return bukaSesi() + "->" + prosesInti() + "->" + tutupSesi();
        }

        protected String bukaSesi() {
            return "OPEN_TX";
        }

        protected abstract String prosesInti();

        protected String tutupSesi() {
            return "COMMIT_TX";
        }
    }

    // 5. Dynamic Proxy (ala Spring AOP)
    public interface LayananSaldo {
        BigDecimal cekSaldo(String nomorRekening);
    }

    // 6. Chain of Responsibility (Servlet Filter / Security Filter style)
    @FunctionalInterface
    public interface NextFilter {
        String teruskan();
    }

    @FunctionalInterface
    public interface FilterTransfer {
        String proses(String token, BigDecimal nominal, NextFilter next);
    }

    private PolaDesainBank() {}

    public static void main(String[] args) {
        System.out.println("=== Bank Rekaan Nusantara — Clean Code, SOLID & Design Patterns ===");

        var instruksi = new BuilderInstruksiTransfer()
                .dari("1001")
                .ke("2002")
                .sejumlah(new BigDecimal("1000000.00"))
                .denganBerita("Pelunasan")
                .build();

        var logAudit = new ArrayList<String>();
        GatewayCoreBanking gateway =
                new DekoratorAuditTransfer(new AdaptorCoreBank(new SistemCoreLama()), logAudit);

        var notifikasi = new ArrayList<String>();
        var eventBus = new PenerbitEventTransfer();
        eventBus.daftar((kode, total) -> notifikasi.add("NOTIF:" + kode + ":" + total));

        var fasad = new FasadTransferBank(gateway, eventBus);
        String hasilCore = fasad.eksekusi(instruksi, buatStrategi("BIFAST"));

        var templateTx = new TemplateEksekusiTransaksi() {
            @Override
            protected String prosesInti() {
                return "INSERT_LEDGER";
            }
        };

        LayananSaldo asli = nomor -> new BigDecimal("7500000.00");
        var jejakAop = new ArrayList<String>();
        LayananSaldo proxyAop = (LayananSaldo) Proxy.newProxyInstance(
                LayananSaldo.class.getClassLoader(),
                new Class<?>[] {LayananSaldo.class},
                (proxy, method, params) -> {
                    jejakAop.add("AOP_BEFORE:" + method.getName());
                    return method.invoke(asli, params);
                });

        List<FilterTransfer> rantai = List.of(
                (tok, nom, next) -> tok.isBlank() ? "401_UNAUTHORIZED" : next.teruskan(),
                (tok, nom, next) -> nom.compareTo(new BigDecimal("50000000.00")) > 0 ? "403_OVER_LIMIT" : next.teruskan());
        String statusChain = jalankanChain(rantai, 0, "TOK-BANK", new BigDecimal("1000000.00"), () -> "200_OK");

        BigDecimal saldoProxy = proxyAop.cekSaldo("1001");
        System.out.println("Facade+Builder+Strategy | Core=" + hasilCore);
        System.out.println("Decorator=" + logAudit.getFirst() + " | Observer=" + notifikasi.getFirst());
        System.out.println("TemplateMethod=" + templateTx.jalankan()
                + " | AopProxy=" + jejakAop.size() + ":" + saldoProxy + " (after=" + jejakAop.getFirst() + ")");
        System.out.println("Chain=" + statusChain);
    }

    private static String jalankanChain(
            List<FilterTransfer> filters, int idx, String token, BigDecimal nominal, NextFilter terminal) {
        if (idx >= filters.size()) {
            return terminal.teruskan();
        }
        return filters.get(idx).proses(token, nominal, () -> jalankanChain(filters, idx + 1, token, nominal, terminal));
    }
}
```

Jalankan kompilasi dan eksekusi seluruh program beserta empat latihan via `pwsh -NoProfile -File .\kode\uji.ps1`. Output eksekusi `PolaDesainBank` mencetak persis:

```text
=== Bank Rekaan Nusantara — Clean Code, SOLID & Design Patterns ===
Facade+Builder+Strategy | Core=CORE-1001_2002-100250000
Decorator=AUDIT_TRANSFER:CORE-1001_2002-100250000 | Observer=NOTIF:CORE-1001_2002-100250000:1002500.00
TemplateMethod=OPEN_TX->INSERT_LEDGER->COMMIT_TX | AopProxy=1:7500000.00 (after=AOP_BEFORE:cekSaldo)
Chain=200_OK
```

Cermati pula mekanisme **JDK Dynamic Proxy** pada baris `Proxy.newProxyInstance(...)`: ketika pemanggil mengeksekusi `proxyAop.cekSaldo("1001")`, pemanggilan langsung dicegat terlebih dahulu oleh `InvocationHandler` yang merekam `AOP_BEFORE:cekSaldo` sebelum memanggil implementasi asli `method.invoke(asli, params)`. Tanpa mengotori kelas domain maupun mengubah interface `LayananSaldo`, kita sudah mempraktikkan mekanisme inti AOP milik Spring Boot dari nol!

Selain Dynamic Proxy, perhatikan pula bagaimana empat pola lain berkolaborasi mulus dalam satu alur transaksi `PolaDesainBank`:
1. **`BuilderInstruksiTransfer` + `FasadTransferBank` menjaga batas bersih arsitektur**: pemanggil luar tidak perlu mengurus konversi skala desimal ke `long cents` yang diharapkan oleh SDK warisan `SistemCoreLama`, karena pekerjaan penerjemahan tersebut sepenuhnya dikapsulkan oleh `AdaptorCoreBank`. Ketika suatu saat **Bank Rekaan Nusantara** mengganti sistem core legacy ke API gRPC baru, seluruh kode strategi biaya dan fasad bisnis tetap utuh tanpa perubahan!
2. **`DekoratorAuditTransfer` + `PenerbitEventTransfer` memisahkan inti bisnis dari efek samping**: alih-alih menjejalkan kode pencatatan log audit dan pengiriman SMS notifikasi langsung di dalam method penghitung saldo, Decorator menambahkan audit secara transparan pada interface `GatewayCoreBanking`, sementara Observer menyiarkan event ke sejumlah listener secara terpisah.
3. **`TemplateEksekusiTransaksi` dan `FilterTransfer` menjadi jembatan menuju Bagian II**: saat Anda menggunakan `JdbcTemplate` serta `SecurityFilterChain` pada aplikasi Spring Boot 4 nanti, struktur callback template dan rantai filter otorisasi berurutan dengan short-circuit (`401_UNAUTHORIZED`, `403_OVER_LIMIT`) ini sudah sepenuhnya familier di benak Anda.

Lebih jauh lagi, perhatikan bahwa kombinasi seluruh pola di `PolaDesainBank` tidak membuat jumlah baris kode meledak menjadi ratusan file kecil tanpa manfaat: setiap pola muncul tepat ketika ada tanggung jawab berbeda yang harus diisolasi — validasi input pada `BuilderInstruksiTransfer`, terjemahan tipe `BigDecimal` ke `long cents` pada `AdaptorCoreBank`, serta penyederhanaan urutan langkah bagi pemanggil luar lewat `FasadTransferBank`. Pendekatan terstruktur ini memudahkan tim baru membaca alur bisnis inti dalam hitungan menit tanpa harus menebak efek samping tersembunyi di balik panggilan method biasa.

---

## Konvensi & best practice production

1. **Hormati batas tanggung jawab SRP dan arsitektur berlapis**: simpan aturan perhitungan domain di kelas terpisah dari controller Web, akses DB, atau adaptor client HTTP vendor luar. Saat suatu aturan tarif kliring berubah karena regulasi baru Bank Indonesia, tim cukup menyentuh satu kelas strategi tanpa menyentuh lapisan HTTP maupun lapisan persisten.
2. **Utamakan Dependency Inversion (constructor injection) dan interface ramping (ISP)** agar setiap kelas mudah di-unit-test memakai Mockito tanpa harus menyalakan seluruh container Spring. Ketika constructor menerima interface kecil yang fokus, pengujian unit berjalan dalam hitungan milidetik menggunakan stub memori sederhana.
3. **Serahkan pengelolaan Singleton bean ke Spring IoC container** dan pastikan seluruh bean singleton tersebut berstatus **stateless** (tidak menyimpan mutable field per request agar aman saat ditangani virtual threads serentak). Setiap data sesi atau transaksi wajib mengalir melalui parameter method maupun nilai kembalian immutable.
4. **Lindungi domain bank dari perubahan SDK/API mitra lewat pola Adapter**: jadikan konversi DTO vendor ke record domain (`InstruksiTransfer`) tugas satu class adaptor khusus agar perubahan skema JSON atau tipe data legacy tidak pernah menembus kelas bisnis inti.
5. **Terapkan refactoring bertahap berbasis test hijau (Modul 15)**: lakukan Extract Method, Rename Symbol, atau Replace Conditional with Polymorphism (Strategy) hanya ketika sudah ada jaring pengaman unit test JUnit + AssertJ yang lulus sehingga regresi langsung tertangkap sebelum kode digabung ke branch utama.
6. **Jauhi over-engineering spekulatif (KISS & YAGNI)**: pilih `record` immutable dan switch expression sederhana terlebih dahulu sampai kebutuhan ekstensi kedua atau ketiga benar-benar hadir di backlog produk.

---

## Kesalahan umum (anti-pattern)

### 1. Memanggil method `this.methodBeranotasi()` di kelas yang sama (Self-Invocation AOP Trap)

```java
// Anti-pattern: Proxy Spring AOP terlewati pada pemanggilan internal `this`!
public void prosesBatch() {
    this.simpanSatuTransaksi(); // @Transactional pada simpanSatuTransaksi TIDAK aktif!
}
```

Karena Spring membuat Proxy membungkus objek bean dari luar, pemanggilan `this.simpanSatuTransaksi()` langsung melompati objek Proxy menuju instans asli sehingga interceptor transaksi/cache gagal dieksekusi! Pisahkan method tersebut ke bean service kolaborator tersendiri bila butuh perilaku AOP terisolasi.

### 2. Membuat God Class atau Service "Manager" ribuan baris

Satu class `TransferManagerService` yang sekaligus memvalidasi limit, menghubungi gateway BI-FAST, menulis audit CSV, dan memformat PDF melanggar SRP sehingga sulit diuji tanpa belasan mock dan rentan konflik Git tiap sprint.

### 3. Menyimpan state per-request di field instance `@Service` (Mutable Singleton Bug)

Karena bean Spring secara default berlingkup singleton (satu objek di-share seluruh thread request), menyimpan `private String currentAccount;` sebagai field mutable di kelas service menyebabkan data rekening Nasabah A tertimpa Nasabah B saat request masuk bersamaan! Gunakan parameter lokal, objek immutable, atau `ScopedValue` dari Modul 13.

### 4. Menerapkan `Singleton.getInstance()` statis global manual di kode bisnis

Singleton statis menyulitkan penggantian implementasi saat pengujian unit Mockito karena pemanggil terikat mati pada method statis keras alih-alih menerima kontrak lewat constructor.

### 5. Melanggar Interface Segregation atau Liskov Substitution dengan `UnsupportedOperationException`

Memaksakan setiap implementasi gateway mengimplementasikan method yang tidak relevan (lalu melempar `UnsupportedOperationException`) akan meledak saat runtime. Pecah kontrak interface secara fokus per kemampuan spesifik.

---

## Di dunia nyata

Pada layanan **Spring Boot 4** di atas **JDK 25** milik **Bank Rekaan Nusantara**, pola desain di modul ini terwujud di hampir seluruh lapisan infrastruktur framework:

1. **Template Method & Resource Safety (`JdbcTemplate` / `RestClient`)**: saat tim memakai `JdbcTemplate` untuk query pelaporan batch, Spring memegang alur standar pembukaan koneksi HikariCP, penangkapan `SQLException` ke unchecked `DataAccessException`, dan penutupan koneksi aman, persis pola `TemplateEksekusiTransaksi` yang Anda tulis di modul ini.
2. **Spring AOP Proxy untuk Transaksi & Observabilitas (`@Transactional` / `@Observed`)**: di balik anotasi deklaratif `@Transactional`, Spring membungkus bean service memakai Dynamic Proxy (JDK Proxy bila mengimplementasikan interface, atau CGLIB bila class konkret) yang membungkus eksekusi bisnis dengan `begin -> commit/rollback` transparan.
3. **Spring Security Filter Chain (`Chain of Responsibility`)**: permintaan HTTP dari nasabah menembus berurutan `CorsFilter` -> `BearerTokenAuthenticationFilter` -> `AuthorizationFilter` sebelum menyentuh controller—memblokir request tidak valid lebih awal tanpa pernah membebani handler bisnis maupun database!

```
Alur Request Spring Boot 4 Bank Rekaan Nusantara (Preview Bagian II)
  HTTP Request -> [SecurityFilterChain (Chain of Responsibility): CORS -> JWT Auth -> AuthZ]
                    └─► @RestController -> Proxy AOP (@Transactional / Observability)
                                             └─► FasadTransferBank (DIP + Strategy + Adapter)
                                                   ├─► JdbcTemplate (Template Method)
                                                   └─► ApplicationEventPublisher (Observer)
```

Dengan menuntaskan Modul 16 ini, Anda resmi menyelesaikan **seluruh Bagian I (Bahasa dari nol: Java 25)** dan memiliki bekal utuh untuk melangkah masuk ke arsitektur **Spring Boot 4 Web API & IoC Container** pada Modul 17 Bagian II!

---

## Latihan

Kerjakan keempat latihan di bawah ini lalu uji seluruhnya otomatis melalui `pwsh -NoProfile -File .\kode\uji.ps1`.

1. **Latihan 1 · Refactoring Percabangan Menjadi OCP Strategy (`RefactorOcpStrategy.java`)**: Buat program single-file Java 25 di `solusi/latihan-1/RefactorOcpStrategy.java` yang memisahkan aturan biaya `BIFAST` (`2500.00`) vs `SKN` (`2900.00`) memakai interface `StrategiTarif`.
   *Kriteria selesai:* Dijalankan lewat `java .\solusi\latihan-1\RefactorOcpStrategy.java SKN` mencetak tepat `JAVA_STRATEGY_OK | SKN=102900.00`. Pembanding: [RefactorOcpStrategy.java](./solusi/latihan-1/RefactorOcpStrategy.java).

2. **Latihan 2 · Builder & Decorator Transaksi (`BuilderDecoratorBank`)**: Buat `BuilderTx` untuk membangun record `Transaksi(id, nominal)` dan bungkus eksekutor dasar dengan fungsi decorator log di `solusi/latihan-2/`.
   *Kriteria selesai:* Eksekusi mencetak tepat `JAVA_BD_OK | LOG->PAID:TX-55:250000.00`. Pembanding: [BuilderDecoratorBank.java](./solusi/latihan-2/src/com/example/belajar/pola/latihan2/BuilderDecoratorBank.java).

3. **Latihan 3 · Template Method + JDK Dynamic Proxy (`SpringStylePatterns`)**: Implementasikan kelas abstrak `TemplateQuery` (`CONN_OPEN->...->CONN_CLOSE`) serta pembungkus `Proxy.newProxyInstance(...)` atas `RepoNasabah` di `solusi/latihan-3/`.
   *Kriteria selesai:* Output mencetak tepat `JAVA_SPRING_STYLE_OK | CONN_OPEN->SELECT_NASABAH->CONN_CLOSE | PROXIED[Sari-01]`. Pembanding: [SpringStylePatterns.java](./solusi/latihan-3/src/com/example/belajar/pola/latihan3/SpringStylePatterns.java).

4. **Latihan 4 · CLI Chain of Responsibility Filter Transfer (`FilterTransferCli`)**: Bangun program CLI di `solusi/latihan-4/` yang merangkai filter validasi awalan token `BANK-` dan batas nominal `1..100000000` dengan short-circuit exit code `2` saat gagal.
   *Kriteria selesai:* Argumen `BANK-OK 50000.00` mencetak `TRANSFER_LOLOS | nominal=50000.00` (`exit 0`), sedangkan `SALAH 50000.00` keluar kode `2`. Pembanding: [FilterTransferCli.java](./solusi/latihan-4/src/com/example/belajar/pola/latihan4/FilterTransferCli.java).

---

## Ringkasan

- Terapkan [clean code](../../../05-lampiran/glosarium.md#clean-code) dan [refactoring](../../../05-lampiran/glosarium.md#refactoring) terukur (penamaan jelas, method kecil, [DRY](../../../05-lampiran/glosarium.md#dry), [KISS](../../../05-lampiran/glosarium.md#kiss), [YAGNI](../../../05-lampiran/glosarium.md#yagni)) sebagai fondasi sebelum memperkenalkan abstraksi berlebih.
- Bangun kode Java modular dan mudah diuji dengan lima prinsip **[SOLID](../../../05-lampiran/glosarium.md#solid)** serta pilih [design pattern](../../../05-lampiran/glosarium.md#design-pattern) secara pragmatis ([Factory](../../../05-lampiran/glosarium.md#factory), [Builder](../../../05-lampiran/glosarium.md#builder), [Adapter](../../../05-lampiran/glosarium.md#adapter), [Decorator](../../../05-lampiran/glosarium.md#decorator), [Facade](../../../05-lampiran/glosarium.md#facade), [Strategy](../../../05-lampiran/glosarium.md#strategy), [Observer](../../../05-lampiran/glosarium.md#observer)).
- Pahami cara kerja internal Spring Boot melalui [Template Method](../../../05-lampiran/glosarium.md#template-method) (`JdbcTemplate`), [Proxy](../../../05-lampiran/glosarium.md#proxy) (`java.lang.reflect.Proxy` pada AOP), serta [Chain of Responsibility](../../../05-lampiran/glosarium.md#chain-of-responsibility) (`SecurityFilterChain`) sekaligus jauhi jebakan mutable [Singleton](../../../05-lampiran/glosarium.md#singleton) dan self-invocation AOP.

---

## Referensi resmi

- [Spring Framework Documentation — Core IoC Container, Beans & AOP Proxies](https://docs.spring.io/spring-framework/reference/core.html)
- [Spring Framework Documentation — Data Access with `JdbcTemplate` (Template Method)](https://docs.spring.io/spring-framework/reference/data-access/jdbc/core.html)
- [Spring Security Reference — Security Filter Chain Architecture](https://docs.spring.io/spring-security/reference/servlet/architecture.html)
- [Refactoring.Guru — Design Patterns Catalog in Java](https://refactoring.guru/design-patterns/java)

---

← [15 · Unit testing & TDD dasar](../15-unit-testing-dan-tdd-dasar/README.md) · [Bagian I](../README.md) · [Silabus](../../../SILABUS.md) · [17 · Mengenal framework & anatomi project](../../bagian-2-fondasi-framework/17-mengenal-framework-dan-anatomi-project/README.md) →
