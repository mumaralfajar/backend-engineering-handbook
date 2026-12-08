<!-- status:draft -->
# Modul 08 · OOP 2: inheritance, polymorphism & interface

> **Track:** Spring Boot (Java) · **Bagian I:** Bahasa dari nol (Java) · **Level:** Pemula · **Estimasi:** ±4 jam

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda diharapkan mampu:

1. Menerapkan [inheritance](../../../05-lampiran/glosarium.md#inheritance) menggunakan `extends`, `super(...)`, dan anotasi wajib `@Override` — termasuk pemanfaatan **Flexible Constructor Bodies (JEP 513)** pada JDK 25 untuk layanan **Bank Rekaan Nusantara**.
2. Memilih antara [abstract class](../../../05-lampiran/glosarium.md#abstract-class) dan [interface](../../../05-lampiran/glosarium.md#interface) lengkap dengan [default interface method](../../../05-lampiran/glosarium.md#default-method) serta `static` helper method di interface.
3. Merancang hierarki tertutup bertipe aman memakai **`sealed interface` / `sealed class`** dan `permits` yang berpasangan dengan switch expression exhaustive.
4. Menerapkan [polymorphism](../../../05-lampiran/glosarium.md#polymorphism) bersama prinsip [composition over inheritance](../../../05-lampiran/glosarium.md#composition-over-inheritance) untuk menyusun service Spring Boot yang bersih serta mudah di-unit-test.
5. Mengimplementasikan ulang method dasar `java.lang.Object` ([equals](../../../05-lampiran/glosarium.md#equals), [hashCode](../../../05-lampiran/glosarium.md#hashcode), `toString`) secara konsisten saat menulis class domain yang bukan `record`.

---

## Konsep

Ketika produk **Bank Rekaan Nusantara** berkembang dari tabungan tunggal menjadi portofolio lengkap — `TabunganPlus`, `GiroBisnis`, hingga beragam jalur transfer seperti `BI-FAST`, `RTGS`, dan transfer internal cabang — kita membutuhkan cara agar modul kalkulator bunga dan router kliring memproses berbagai produk tersebut secara seragam tanpa menyebar cabang `if (produk instanceof ...)` di puluhan controller. Java menyelesaikan masalah keterbukaan vs keamanan tipe melalui kombinasi `abstract class`, `interface` (termasuk `default` dan `static` method sejak Java 8+), **`sealed` hierarchy** (Java 17–25), serta prinsip desain **composition over inheritance**.

### Analogi produk & kanal transfer di Bank Rekaan Nusantara

Bayangkan operasional modul transaksi **Bank Rekaan Nusantara**:

- **`ProdukSimpanan` (`abstract class`)** ibarat akta induk produk simpanan yang mewajibkan tiap rekening punya nomor dan pokok simpanan serta punya formula abstrak `hitungBungaTahunan()`. `TabunganPlus` dan `GiroBisnis` menuruni (`extends`) akta induk tersebut dengan tarif bunga spesifik masing-masing.
- **`StrategiBiayaAdmin` (`interface`) & `LayananTransfer` (composition)** ibarat mesin prosesor pembayaran dan kartu tarif yang bisa dilepas-pasang. Daripada menciptakan pohon pewarisan kaku `TransferBiFastDenganAuditDanRetry`, `LayananTransfer` cukup menyimpan satu slot `StrategiBiayaAdmin` dan menyalurkan perhitungan ke sana (**has-a** daripada **is-a**).
- **`InstrumenTransfer` (`sealed interface ... permits ...`)** ibarat daftar resmi kanal transfer yang ditutup ketat oleh regulasi Bank Indonesia di rilis sistem ini — hanya `TransferBiFast`, `TransferRtgs`, dan `TransferInternal`. Compiler Java otomatis mengetahui ketiga jenis tersebut sehingga saat Anda menulis `switch`, compiler langsung memberi jaminan lengkap (**exhaustiveness**) tanpa perlu cabang `default` tebakan kosong!

### Extends, super, method overriding, dan Java 25 Flexible Constructor Bodies

Berbeda dari C# yang mewajibkan modifier `virtual` eksplisit agar sebuah method dapat ditimpa, di Java **semua method non-`private`, non-`static`, dan non-`final` secara otomatis dapat di-override**! Karena sifat terbuka ini, ada tiga aturan disiplin wajib yang harus selalu ditegakkan:

1. **Selalu pasang anotasi `@Override` di atas setiap method yang menimpa induk atau mengimplementasikan interface.** Tanpa `@Override`, salah ketik nama method sedikit saja (misalnya `hitungbungaTahunan()`) membuat compiler diam-diam menciptakan method baru terpisah alih-alih menimpa method induk — sebuah bug diam-diam yang sangat sering terjadi di masa sebelum anotasi ini populer.
2. **Panggil constructor induk lewat `super(...)` dan kenali Flexible Constructor Bodies (JEP 513 di Java 25).** Sejak Java 1 hingga Java 21, `super(...)` atau `this(...)` wajib mutlak menjadi **pernyataan paling pertama** di dalam constructor; akibatnya, validasi ringan seperti `if (pokok < 100_000) throw ...` harus diakali dengan method static canggung di dalam argumen `super(validasi(pokok))`. Di Java 25, **JEP 513 mengizinkan validasi dan normalisasi argumen dilakukan sebelum panggilan `super(...)`**, selama kode sebelum `super` itu tidak menyentuh `this` sebelum konstruksi induk selesai — mencegah alokasi sia-sia maupun kegagalan setengah konstruksi!
3. **Gunakan modifier `final` pada method sensitif yang tidak boleh diubah subclass** (atau jadikan class-nya `final` secara default jika memang tidak dirancang untuk diwarisi). Saat meng-override method, Java juga mendukung **covariant return type**: apabila method di parent mengembalikan tipe abstrak `ProdukSimpanan`, subclass boleh mempersempit return type-nya menjadi `TabunganPlus` selama merupakan subtipe valid. Sebaliknya, akses visibilitas method override tidak boleh dipersempit (misalnya mengubah `public` di induk menjadi `protected` atau `private` di anak), hanya boleh sama atau diperlebar.

### Abstract class vs Interface (default dan static method)

Java hanya mengizinkan satu pewarisan class tunggal (`extends SatuInduk`), namun memperbolehkan satu class mengimplementasikan berapapun banyak `interface` (`implements KontrakA, KontrakB`).

| Pertimbangan desain Java | `abstract class` (`ProdukSimpanan`) | `interface` (`StrategiBiayaAdmin`) |
| :--- | :--- | :--- |
| State & constructor | Boleh punya instance field (mutabel maupun `final`) dan constructor `protected` | Tidak punya instance field state (hanya konstanta `public static final`) |
| Jumlah per class | Maksimal 1 base class (`extends`) | Bisa implement banyak interface sekaligus |
| Default implementation | Method biasa atau `final` yang mengakses state field | `default` method (sejak Java 8) tanpa mengakses instance state |
| Static factory | Didukung (`static` method biasa) | Didukung (`static` method di interface seperti `biFastStandar()`) |
| Posisi arsitektur Spring | Base template jarang; hati-hati bila berbagi state | Kontrak service, repository, port Hexagonal Architecture & Strategy |

Penambahan **`default` method** dan **`static` method** (serta **`private` method** sejak Java 9) di interface Java modern membawa tiga manfaat langsung:

- **`default` method** memberi kemampuan mengembangkan interface lama yang sudah diimplementasikan oleh puluhan class mitra tanpa merusak kompilasi mereka (atau menyediakan helper pemformatan standar seperti `formatInfo(BigDecimal)` yang memanggil method abstrak `kodeKanal()` dan `hitungBiaya()` milik interface yang sama).
- **`static` method** di interface mempermudah penyediaan factory standar tepat pada tipe kontraknya (`StrategiBiayaAdmin.biFastStandar()`), mirip `List.of(...)` dan `Comparator.comparing(...)` di JDK.
- **`private` method di dalam interface** memungkinkan beberapa `default` method berbagi logika validasi atau pemformatan internal tanpa mengekspos helper tersebut ke implementor maupun pemanggil luar interface.

### Sealed class dan sealed interface

Di masa lalu, perancang sistem Java terbentur dikotomi kaku: membuat class `public` yang boleh diwarisi bebas oleh siapa saja di seluruh dunia (sehingga mustahil memastikan semua kemungkinan varian dalam `switch`), atau membuat class `final` yang melarang pewarisan total (atau menyembunyikannya sebagai package-private).

Sejak Java 17 hingga Java 25, **`sealed interface` dan `sealed class`** menyelesaikan persoalan ini melalui daftar izin tertutup **`permits`**:

```java
public sealed interface InstrumenTransfer permits TransferBiFast, TransferRtgs, TransferInternal {}

public record TransferBiFast(String bankTujuan) implements InstrumenTransfer {}
public record TransferRtgs(String sandiKliring) implements InstrumenTransfer {}
public record TransferInternal(String cabang) implements InstrumenTransfer {}
```

Setiap tipe yang diizinkan di `permits` **wajib** memenuhi dua syarat utama: berada di package atau module yang sama dengan `sealed` induknya, dan menentukan kelanjutan hierarki menggunakan tepat satu modifier pada tabel berikut:

| Modifier subclass `sealed` | Makna & hak pewarisan lanjut | Contoh umum |
| :--- | :--- | :--- |
| `final` (termasuk `record`) | Tertutup mutlak — tidak boleh punya anak lagi | `TransferBiFast`, `TransferRtgs`, cabang leaf ADT |
| `sealed ... permits ...` | Tetap terkunci namun membuka cabang sub-hierarki tertentu saja | Sub-kategori transfer internasional resmi |
| `non-sealed` | Sengaja membuka kembali hierarki agar modul luar boleh meng-extend bebas | Titik ekstensi plugin terbatas dari satu cabang saja |

Keuntungan utamanya terasa seketika pada `switch` expression: apabila suatu hari bank menambah kanal ke-4 `TransferSkn` ke daftar `permits`, **compiler `javac` langsung menolak kompilasi di seluruh `switch (instrumen)` yang lupa menangani kasus baru tersebut!**

### Polymorphism, composition over inheritance, dan Object overrides

[Polymorphism](../../../05-lampiran/glosarium.md#polymorphism) muncul nyata saat loop memanggil `p.ringkasLabel()` pada `List<ProdukSimpanan>` berisi campuran `TabunganPlus` dan `GiroBisnis`: JVM secara otomatis memanggil implementasi `hitungBungaTahunan()` yang sesuai tipe aktual masing-masing instance. Meskipun tampak elegan, ketergantungan berlebih pada pewarisan class `extends` untuk mengombinasikan fitur (seperti biaya admin + audit log + notifikasi) akan cepat menciptakan pohon class yang kaku.

Dengan **[composition over inheritance](../../../05-lampiran/glosarium.md#composition-over-inheritance)**, `LayananTransfer` memisahkan tanggung jawab menjadi komponen interface yang disuntikkan via constructor (`public LayananTransfer(StrategiBiayaAdmin strategi)`):

1. Menguji `LayananTransfer` menjadi amat ringan karena strategi biaya dapat ditukar lewat lambda (`nominal -> new BigDecimal("0")`) atau mock tanpa mewarisi class berat.
2. Mengubah perilaku kalkulator biaya saat runtime (misalnya promo bebas admin untuk nasabah prioritas) cukup menukar object `StrategiBiayaAdmin` yang disuntikkan ke constructor.
3. Anda dapat merangkai pola **Decorator / Wrapper** secara bersih: misalnya membungkus `BiayaBiFast` di dalam class `BiayaDiskonHariRaya implements StrategiBiayaAdmin` yang memegang referensi `StrategiBiayaAdmin inner`, memanggil `inner.hitungBiaya(nominal)`, lalu memotong 50% hasilnya tanpa perlu membuka maupun menyalin kode kelas aslinya!

### Dynamic dispatch di JVM dan Class Hierarchy Analysis

Bagaimana JVM mengeksekusi pemanggilan polimorfik `p.hitungBungaTahunan()` ketika melakukan iterasi di atas daftar `ProdukSimpanan` maupun memanggil method interface `strategi.hitungBiaya(...)` ribuan kali per detik? Di memori JVM, setiap kelas memiliki tabel metode virtual (atau tabel metode interface untuk pemanggilan lewat `interface`). Saat objek aktual dikirimkan ke method, JVM melakukan **dynamic dispatch**: memutuskan implementasi mana yang dijalankan berdasarkan tipe runtime objek nyata di heap, bukan tipe variabel penampungnya saat compile time.

Agar pemanggilan polimorfik tetap sangat kencang pada server Spring Boot berbeban tinggi, compiler JIT HotSpot menjalankan optimasi bernama **Class Hierarchy Analysis (CHA)**: bila JVM mendeteksi sepanjang waktu eksekusi hanya ada satu atau dua kelas konkret yang aktif mengimplementasikan `StrategiBiayaAdmin` (monomorphic / bimorphic call site), HotSpot otomatis melakukan guard cepat dan meng-inline isi method tersebut langsung ke jalur eksekusi panas. Memberikan modifier `final` pada class konkret dan method leaf makin mempertegas jaminan bagi JVM bahwa tidak akan muncul subclass mendadak dari reflection atau classloader liar.

### Prinsip LSP dan Interface Segregation Principle (ISP) pada kontrak bank

Di samping CHA dan dynamic dispatch, kekuatan arsitektur OOP bertumpu pada dua prinsip desain pendamping agar pewarisan dan interface tidak berubah menjadi beban teknis:

1. **Liskov Substitution Principle (LSP)**: setiap implementasi subclass `ProdukSimpanan` (`TabunganPlus` maupun `GiroBisnis`) wajib menghormati janji perilaku parent class-nya. Sebagai contoh, `hitungBungaTahunan()` tidak boleh tiba-tiba mengembalikan nilai `null` atau melempar exception baru untuk nominal positif yang valid di `ProdukSimpanan` — sehingga modul laporan portofolio dapat memanggil `ringkasLabel()` dengan penuh keyakinan tanpa perlu memeriksa `if (p instanceof ...)`.
2. **Interface Segregation Principle (ISP)**: pertahankan interface tetap ramping dan fokus pada satu peran tunggal. Daripada membuat satu interface gemuk `OperasionalTransfer` yang memaksa setiap kelas pengimplementasi menulis method `hitungBiaya()`, `kirimSmsNotifikasi()`, sekaligus `cetakPdf()`, pecahlah menjadi interface kecil (`StrategiBiayaAdmin`, `PengirimNotifikasi`) agar komponen seperti `BiayaBiFast` hanya bergantung pada method yang benar-benar dibutuhkannya dan lebih mudah dibuatkan test stub di JUnit.

Terakhir, apabila Anda menulis class domain biasa (bukan `record` yang sudah mengurusnya otomatis), kontrak dasar `java.lang.Object` menuntut tiga override berpasangan: **`equals`**, **`hashCode`** (`Objects.hash(...)`), serta **`toString`** agar objek mudah dibaca di log operasional dan aman dipakai di `HashSet`/`HashMap`. Pastikan implementasi `equals` memenuhi kelima sifat kontrak resmi JDK:

1. **Reflexive**: `x.equals(x)` selalu `true`.
2. **Symmetric**: `x.equals(y)` harus bernilai sama persis dengan `y.equals(x)`.
3. **Transitive**: jika `x.equals(y)` dan `y.equals(z)`, maka `x.equals(z)` wajib `true`.
4. **Consistent**: panggilan berulang menghasilkan nilai identik selama field pembentuknya tidak berubah.
5. **Non-null**: `x.equals(null)` wajib mengembalikan `false`, bukan melempar `NullPointerException` — kondisi ini otomatis ditangani bersih oleh operator pattern matching `if (!(obj instanceof KodeKliring other)) return false;`.

Catatan arsitektural klasik di Java: menimpa `equals` pada hierarki pewarisan class yang menambah field nilai baru pada subclass hampir mustahil memenuhi sifat symmetric sekaligus transitive apabila `Point` dibandingkan dengan `ColoredPoint`. Karena alasan ini pulalah `record` di Java dilarang di-`extends` dan class non-record beridentitas nilai (`KodeKliring`) idealnya selalu dideklarasikan **`final`** (memakai composition apabila butuh atribut tambahan daripada mewarisi class nilai).

> [!IMPORTANT]
> **Di production:** Pada proyek Spring Boot, definisikan batas layer modul memakai **`interface`** lalu suntikkan lewat **constructor injection** (composition), jangan pernah memakai pewarisan `BaseController` atau `BaseService` gemuk yang menampung puluhan field dan helper terlindungi (`protected`) hanya demi menghemat penulisan field constructor! Gunakan `sealed interface` berpasangan `record` saat memodelkan Result state, event domain, maupun varian kanal pembayaran yang himpunan tipenya tertutup dan stabil.

> [!WARNING]
> **Jebakan:** Apabila sebuah class mengimplementasikan **dua interface sekaligus** yang kebetulan memiliki `default` method dengan nama dan parameter identik (diamond problem), compiler Java tidak menebak mana yang menang — ia langsung menghentikan build dengan compile error! Anda wajib meng-override method tersebut di class implementasi dan memilih secara eksplisit (`InterfaceA.super.namaMethod()`) atau menulis perilaku gabungan baru.

> [!NOTE]
> **Yang baru di versi berikutnya:** Pada Java 25, kombinasi tiga fitur rilis modern bekerja harmonis dalam satu modul ini: **Flexible Constructor Bodies (JEP 513)** memvalidasi argumen subclass sebelum `super(...)`, **Pattern Matching for `switch` + Record Patterns** membongkar komponen `TransferBiFast(var bank)` dan `TransferRtgs(var sandi)` secara langsung tanpa cast manual, dan **`sealed interface`** mengawal kelengkapan cabang di waktu kompilasi.

---

## Praktik

Pada direktori `kode/src/com/example/belajar/oop2/`, `ProdukPerbankan.java` milik **Bank Rekaan Nusantara** memperlihatkan secara utuh penggunaan `abstract class`, JEP 513 flexible constructor validation sebelum `super(...)`, `@Override`, `interface` ber-`default`/`static` method, `sealed interface` + switch pattern matching, composition over inheritance pada `LayananTransfer`, serta override `equals`/`hashCode`/`toString` di `KodeKliring`.

```java
// File: src/com/example/belajar/oop2/ProdukPerbankan.java
package com.example.belajar.oop2;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Objects;

public final class ProdukPerbankan {
    private static final Locale ID_LOCALE = Locale.of("id", "ID");

    // 1. Abstract class + extends + Java 25 flexible constructor body sebelum super(...)
    public abstract static class ProdukSimpanan {
        private final String nomor;
        private final BigDecimal pokok;

        protected ProdukSimpanan(String nomor, BigDecimal pokok) {
            this.nomor = nomor;
            this.pokok = pokok;
        }

        public String getNomor() {
            return nomor;
        }

        public BigDecimal getPokok() {
            return pokok;
        }

        public abstract BigDecimal hitungBungaTahunan();

        public String ringkasLabel() {
            return nomor + " bunga/thn=" + hitungBungaTahunan().toPlainString();
        }
    }

    public static final class TabunganPlus extends ProdukSimpanan {
        private final BigDecimal rateTahunan;

        public TabunganPlus(String nomor, BigDecimal pokok, BigDecimal rateTahunan) {
            // Java 25 JEP 513: validasi argumen dapat dilakukan SEBELUM memanggil super(...)
            if (pokok == null || pokok.compareTo(new BigDecimal("100000")) < 0) {
                throw new IllegalArgumentException("Pokok TabunganPlus minimal 100000.");
            }
            super(nomor, pokok);
            this.rateTahunan = rateTahunan;
        }

        @Override
        public BigDecimal hitungBungaTahunan() {
            return getPokok().multiply(rateTahunan).setScale(2, RoundingMode.HALF_EVEN);
        }
    }

    public static final class GiroBisnis extends ProdukSimpanan {
        public GiroBisnis(String nomor, BigDecimal pokok) {
            super(nomor, pokok);
        }

        @Override
        public BigDecimal hitungBungaTahunan() {
            return getPokok().multiply(new BigDecimal("0.015")).setScale(2, RoundingMode.HALF_EVEN);
        }
    }

    // 2. Interface dengan default & static method + Composition over inheritance
    public interface StrategiBiayaAdmin {
        String kodeKanal();
        BigDecimal hitungBiaya(BigDecimal nominal);

        default String formatInfo(BigDecimal nominal) {
            return kodeKanal() + ": admin=" + hitungBiaya(nominal).toPlainString();
        }

        static StrategiBiayaAdmin biFastStandar() {
            return new BiayaBiFast();
        }
    }

    public static final class BiayaBiFast implements StrategiBiayaAdmin {
        @Override
        public String kodeKanal() {
            return "BI-FAST";
        }

        @Override
        public BigDecimal hitungBiaya(BigDecimal nominal) {
            return new BigDecimal("2500.00");
        }
    }

    public static final class LayananTransfer {
        private final StrategiBiayaAdmin strategi;
        private final List<String> auditLog = new ArrayList<>();

        public LayananTransfer(StrategiBiayaAdmin strategi) {
            this.strategi = Objects.requireNonNull(strategi);
        }

        public BigDecimal eksekusi(String ref, BigDecimal nominal) {
            BigDecimal biaya = strategi.hitungBiaya(nominal);
            auditLog.add(ref + "|" + strategi.kodeKanal() + "|" + biaya.toPlainString());
            return nominal.add(biaya);
        }

        public List<String> getAuditLog() {
            return List.copyOf(auditLog);
        }
    }

    // 3. Sealed interface + exhaustive switch expression (Java 21+/25)
    public sealed interface InstrumenTransfer permits TransferBiFast, TransferRtgs, TransferInternal {}

    public record TransferBiFast(String bankTujuan) implements InstrumenTransfer {}
    public record TransferRtgs(String sandiKliring) implements InstrumenTransfer {}
    public record TransferInternal(String cabang) implements InstrumenTransfer {}

    public static String deskripsiInstrumen(InstrumenTransfer instrumen) {
        return switch (instrumen) {
            case TransferBiFast(var bank) -> "BI-FAST ke " + bank;
            case TransferRtgs(var sandi) -> "RTGS sandi " + sandi;
            case TransferInternal(var cab) -> "Sesama BRN cabang " + cab;
        };
    }

    // 4. Class non-record meng-override Object equals, hashCode, toString
    public static final class KodeKliring {
        private final String wilayah;
        private final String nomor;

        public KodeKliring(String wilayah, String nomor) {
            this.wilayah = wilayah.toUpperCase(ID_LOCALE);
            this.nomor = nomor;
        }

        @Override
        public boolean equals(Object obj) {
            if (this == obj) return true;
            if (!(obj instanceof KodeKliring other)) return false;
            return Objects.equals(wilayah, other.wilayah) && Objects.equals(nomor, other.nomor);
        }

        @Override
        public int hashCode() {
            return Objects.hash(wilayah, nomor);
        }

        @Override
        public String toString() {
            return wilayah + "-" + nomor;
        }
    }

    public static void main(String[] args) {
        System.out.println("=== Bank Rekaan Nusantara — OOP 2: Inheritance, Polymorphism & Sealed ===");

        // 1. Polymorphism + JEP 513 flexible constructor guard
        List<ProdukSimpanan> portofolio = List.of(
            new TabunganPlus("TAB-01", new BigDecimal("10000000"), new BigDecimal("0.03")),
            new GiroBisnis("GIR-02", new BigDecimal("10000000"))
        );
        for (ProdukSimpanan p : portofolio) {
            System.out.println("Produk " + p.ringkasLabel());
        }
        boolean guardSebelumSuperTolak = false;
        try {
            new TabunganPlus("TAB-ERR", new BigDecimal("50000"), new BigDecimal("0.03"));
        } catch (IllegalArgumentException ex) {
            guardSebelumSuperTolak = true;
        }
        System.out.println("Flexible constructor tolak <100rb sebelum super=" + guardSebelumSuperTolak);

        // 2. Interface default/static method + composition over inheritance
        StrategiBiayaAdmin strat = StrategiBiayaAdmin.biFastStandar();
        LayananTransfer layanan = new LayananTransfer(strat);
        BigDecimal totalDebit = layanan.eksekusi("TRF-01", new BigDecimal("500000.00"));
        System.out.println(
            "DefaultMethod=" + strat.formatInfo(new BigDecimal("500000.00"))
                + " | TotalDebit=" + totalDebit.toPlainString()
                + " | Audit=" + layanan.getAuditLog().getFirst());

        // 3. Sealed hierarchy + exhaustive switch
        InstrumenTransfer ins = new TransferRtgs("BRNIDJA");
        System.out.println("Sealed switch=" + deskripsiInstrumen(ins));

        // 4. Object equals/hashCode/toString
        KodeKliring k1 = new KodeKliring("jkt", "101");
        KodeKliring k2 = new KodeKliring("JKT", "101");
        System.out.println("KodeKliring equals=" + k1.equals(k2) + ", hashSame=" + (k1.hashCode() == k2.hashCode()) + ", toString=" + k1);
    }
}
```

Jalankan dengan `pwsh -NoProfile -File .\kode\uji.ps1` di JDK 25. Output konsol program utama `ProdukPerbankan` adalah:

```text
=== Bank Rekaan Nusantara — OOP 2: Inheritance, Polymorphism & Sealed ===
Produk TAB-01 bunga/thn=300000.00
Produk GIR-02 bunga/thn=150000.00
Flexible constructor tolak <100rb sebelum super=true
DefaultMethod=BI-FAST: admin=2500.00 | TotalDebit=502500.00 | Audit=TRF-01|BI-FAST|2500.00
Sealed switch=RTGS sandi BRNIDJA
KodeKliring equals=true, hashSame=true, toString=JKT-101
```

Setiap fitur rilis JDK 25 berjalan bersih: `TabunganPlus` menggagalkan pembuatan objek di sebelum `super(...)` lewat JEP 513 ketika nominal kurang dari `100000`, `StrategiBiayaAdmin.biFastStandar()` langsung mengeksekusi `default` method `formatInfo`, `switch` atas `sealed interface InstrumenTransfer` membongkar komponen `TransferRtgs` secara exhaustive, serta `KodeKliring` menyamakan `"jkt"` dan `"JKT"` melalui `Locale.of("id", "ID")` di dalam `equals`/`hashCode`/`toString`.

Jika Anda menelusuri jejak audit dari baris keempat output (`Audit=TRF-01|BI-FAST|2500.00`), tampak jelas bagaimana composition menghubungkan kedua dunia tersebut tanpa pewarisan kaku: `LayananTransfer` tidak tahu-menahu apakah biaya `2500.00` berasal dari class `BiayaBiFast`, dari class baru `BiayaRtgs`, atau dari lambda di dalam test JUnit — ia cukup mengeksekusi kontrak `StrategiBiayaAdmin` dan mengamankan bukti auditnya via `List.copyOf(auditLog)`. Pendekatan berlapis ini menjaga setiap modul Spring Boot tetap ramping, mudah diaudit, serta tahan perubahan aturan perbankan di masa mendatang.

---

## Konvensi & best practice production

1. **Selalu tambahkan anotasi `@Override` pada semua method yang meng-override induk maupun mengimplementasikan interface**, sehingga kesalahan ketik atau perubahan signature di interface langsung tertangkap compiler.
2. **Utamakan `interface` + composition (constructor injection) atas pewarisan class bertingkat**; jadikan class konkret `final` kecuali memang dirancang khusus untuk diwarisi.
3. **Manfaatkan `sealed interface` + `record` (`permits ...`) untuk himpunan varian tertutup**, misalnya instrumen pembayaran atau hasil domain yang ingin dicek kelengkapannya oleh `switch` tanpa cabang `default` longgar.
4. **Sertakan guard validasi sebelum `super(...)` bila subclass perlu memblokir argumen cacat sejak awal (JEP 513 Java 25)**, dan hindari memanggil method non-`final` yang bisa di-override dari dalam constructor induk.
5. **Lindungi kontrak `equals`, `hashCode`, dan `toString` bersama-sama pada class non-`record`**, memakai `Objects.equals` serta `Objects.hash` di atas field `final`.

---

## Kesalahan umum (anti-pattern)

1. **Melupakan `@Override` lalu secara tidak sengaja mengubah tipe parameter (menjadi overload alih-alih override).** Misalnya menulis `public boolean equals(KodeKliring other)` tanpa `@Override`! Signature `Object.equals(Object)` sebenarnya tidak pernah tertimpa, sehingga `HashSet` dan `HashMap` tetap memanggil `Object.equals` identitas memori!

```java
// Pseudo-code (salah — bukan override Object.equals(Object), melainkan overload terpisah!)
class KodeBuruk {
    public boolean equals(KodeBuruk other) { // compiler mengizinkan karena tidak ada @Override!
        return true;
    }
}
```

2. **Menggunakan pewarisan class untuk mencuri implementasi helper (`class TransferService extends CsvExporter`)** daripada menyuntikkan `CsvExporter` ke constructor. Ketika `TransferService` butuh juga mengekspor JSON, desain inheritance buntu karena Java hanya mendukung satu `extends`.
3. **Menambahkan cabang `default -> throw ...` pada `switch` atas `sealed interface`.** Memasang `default` mematikan fitur unggulan utama `sealed`: compiler tidak akan pernah memperingatkan Anda saat nanti rekan tim menambahkan implementasi keempat di `permits`! Biarkan `switch` di atas `sealed` tetap exhaustive tanpa `default`.

```java
// Pseudo-code (salah — default membungkam peringatan compiler bila ada varian baru di permits)
String label = switch (instrumen) {
    case TransferBiFast b -> "BI-FAST";
    default -> "Lainnya"; // Bahaya: TransferRtgs & TransferInternal baru terabaikan diam-diam!
};
```

4. **Memanggil method non-`final` yang dapat di-override dari dalam constructor superclass.** Subclass belum sempat menginisialisasi field-nya saat constructor induk mengeksekusi method tersebut, memicu `NullPointerException` samar karena constructor anak belum berjalan ketika method override tersebut dipanggil! Dengan Java 25 JEP 513, validasi sebelum `super(...)` hanya mengakses argumen lokal sebelum konstruksi induk dimulai.

4. **Mengisi terlalu banyak logika atau ketergantungan state ke dalam `default` method interface.** Ingat bahwa interface tidak memiliki instance field privat; `default` method semestinya hanya bertindak sebagai adaptor ringkas yang mengombinasikan method abstrak lain di kontrak yang sama (seperti `formatInfo`), bukan tempat menyimpan alur transaksi database atau state internal.

```java
// Pseudo-code (hindari — memaksakan diamond conflict dua default method bernama sama)
interface KanalA { default String nama() { return "A"; } }
interface KanalB { default String nama() { return "B"; } }
class Gabung implements KanalA, KanalB {
    // Wajib di-override eksplisit atau compile gagal!
    @Override
    public String nama() { return KanalA.super.nama(); }
}
```

---

## Di dunia nyata

Pada modul inti **Bank Rekaan Nusantara** di Spring Boot, lapisan pemrosesan transaksi memodelkan variasi kanal kliring — `BI-FAST`, `RTGS`, dan transfer sesama rekening — memakai `sealed interface InstrumenTransfer` dengan masing-masing implementasi berupa `record` imutabel. Setiap kali kebijakan Bank Indonesia menambah kanal kliring baru di masa depan dan pengembang mendaftarkannya di daftar `permits`, seluruh router validator, pembuat laporan BI, dan pencatat audit di proyek langsung memunculkan compile error di titik-titik `switch` yang perlu diperbarui sehingga nol jalur terlewat di production!

Sementara itu, service utama `LayananTransfer` dianotasikan sebagai `@Service` Spring Boot dan tetap ramping karena mengomposisikan `StrategiBiayaAdmin` melalui constructor injection (Spring Boot otomatis me-wire bean implementasi `@Component` yang memenuhi interface, atau memetakan `Map<String, StrategiBiayaAdmin>` untuk memilih strategi dinamis per kode kanal). Tim penguji JUnit cukup mengirim implementasi palsu 1-baris lambda untuk mengetes skenario bebas biaya admin saat tanggal promo nasional maupun mengecek integritas `auditLog` lewat `List.copyOf` tanpa harus mengangkat server aplikasi penuh ataupun memalsukan puluhan kelas turunan bayangan.

Dalam pemeliharaan kode lintas tim bank, aturan default menjadikan seluruh class domain konkret `final` (atau `sealed`) sekaligus memusatkan kontrak ke `interface` kecil memastikan perubahan di satu modul transfer nyaris tidak pernah merusak subclass tersembunyi di modul laporan keuangan lain.

---

## Latihan

Kerjakan seluruh latihan berikut memakai skenario **Bank Rekaan Nusantara**, lalu jalankan verifikasi otomatis JDK 25 via `pwsh -NoProfile -File .\kode\uji.ps1`.

### Latihan 1 · Abstract class, extends, super, dan @Override

Buat file single-file `solusi/latihan-1/ExtendsSuperOverride.java` dengan `abstract class SimpananBase` dan turunan `final class Deposito` yang meneruskan pokok via `super(pokok)` serta meng-override `hitungBunga()` (`4,5%` skala `2`, `RoundingMode.HALF_EVEN`).

- *Kriteria selesai:* Dijalankan via `java .\solusi\latihan-1\ExtendsSuperOverride.java` dan mencetak persis `Deposito bunga=450000.00`.

### Latihan 2 · Interface default method dan static method

Buat class `com.example.belajar.oop2.latihan2.InterfaceDefaultStatic` yang mendefinisikan `interface KanalTransfer` berisi `default String ringkas()` dan `static KanalTransfer sknStandar()` untuk kanal `"SKN"` berbiaya `2900.00`.

- *Kriteria selesai:* Output mencetak persis `Kanal=SKN biaya=2900.00`.

### Latihan 3 · Sealed hierarchy + exhaustive switch + Composition + equals

Buat class `com.example.belajar.oop2.latihan3.SealedDanKomposisi` dengan `sealed interface Rute permits InternalRute, EksternalRute`, class `RouterLayanan` yang mengomposisikan interface `Pemformat` via lambda exhaustive switch, serta class `KodeRef` ber-override `equals` & `hashCode`.

- *Kriteria selesai:* Output mencetak tepat `Rute=INTERNAL:BDG | RefEquals=true`.

### Latihan 4 · Router CLI kanal transfer sealed

Buat aplikasi CLI `com.example.belajar.oop2.latihan4.RoutingTransferCli` dengan `sealed interface Kanal permits BiFast, Rtgs` untuk menghitung biaya admin sesuai argumen `<BIFAST|RTGS> <nominal>`. Keluar dengan `System.exit(2)` bila kanal tidak dikenal atau nominal invalid.

- *Kriteria selesai:* Argumen `'RTGS' '25000000'` mencetak `BIAYA_TRANSFER kanal=RTGS admin=25000.00` (exit `0`), dan `'CRYPTO' '25000000'` berhenti dengan exit code `2`.

---

## Ringkasan

- Terapkan **`@Override`** di setiap penimpaan method dan manfaatkan validasi sebelum `super(...)` (**JEP 513 Java 25**) agar constructor turunan aman sejak awal.
- Gunakan **`abstract class`** untuk keluarga objek ber-state dasar sama, dan **`interface`** (plus `default` / `static` method) untuk kontrak perilaku lintas modul serta Dependency Injection.
- Kombinasikan **`sealed interface` + `record` + `switch` exhaustive** untuk himpunan varian domain tertutup agar compiler menjamin kelengkapan cabang logika.
- Utamakan **composition over inheritance** dan lindungi kontrak **`equals` + `hashCode` + `toString`** pada setiap class kunci non-record.

---

## Referensi resmi

- [Inheritance (The Java Tutorials — Dev.java)](https://dev.java/learn/inheritance/)
- [Sealed Classes — JEP 409 Specification](https://openjdk.org/jeps/409)
- [Flexible Constructor Bodies — JEP 513 (Java 25)](https://openjdk.org/jeps/513)
- [Default Methods (Java Language Tutorials)](https://docs.oracle.com/javase/tutorial/java/IandI/defaultmethods.html)
- [Object Class Contract: equals, hashCode, toString (Java SE 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Object.html)

---

← [07 · OOP 1: class, object & encapsulation](../07-oop-class-object-dan-encapsulation/README.md) · [Bagian I](../README.md) · [Silabus](../../../SILABUS.md) · [09 · Error handling](../09-error-handling/README.md) →
