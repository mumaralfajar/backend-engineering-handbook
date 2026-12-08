<!-- status:draft -->
# Modul 07 · OOP 1: class, object & encapsulation

> **Track:** Spring Boot (Java) · **Bagian I:** Bahasa dari nol (Java) · **Level:** Pemula · **Estimasi:** ±4 jam

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda diharapkan mampu:

1. Membedakan [class](../../../05-lampiran/glosarium.md#class) dari [object](../../../05-lampiran/glosarium.md#object) dan merancang [constructor](../../../05-lampiran/glosarium.md#constructor) ber-overload memakai keyword [this](../../../05-lampiran/glosarium.md#this) untuk constructor chaining pada domain perbankan **Bank Rekaan Nusantara**.
2. Mengatur batas visibilitas menggunakan keempat [access modifier](../../../05-lampiran/glosarium.md#access-modifier) Java (`public`, default `package`-private, `protected`, `private`) serta menata struktur [package](../../../05-lampiran/glosarium.md#package) secara modular.
3. Menerapkan [encapsulation](../../../05-lampiran/glosarium.md#encapsulation) yang sebenarnya pada [getter dan setter](../../../05-lampiran/glosarium.md#getter-setter), termasuk menjaga invariant saldo dan melindungi koleksi internal memakai defensive copy `List.copyOf`.
4. Memanfaatkan member [static](../../../05-lampiran/glosarium.md#static) untuk konstanta dan factory method secara aman, serta mendefinisikan [record](../../../05-lampiran/glosarium.md#record) lengkap dengan compact constructor validation di Java 25.
5. Menjelaskan siklus hidup object di heap JVM beserta cara kerja dasar [garbage collection](../../../05-lampiran/glosarium.md#garbage-collection) (jangkauan referensi, aliasing, serta alasan `finalize()` sudah deprecated untuk dihapus).

---

## Konsep

Setiap layanan Spring Boot sejatinya berputar di sekitar objek yang bekerja sama: objek entity rekening yang menjaga agar saldo tidak menjadi negatif, objek nilai ringkasan DTO imutabel bertipe `record`, serta helper kebijakan internal yang tidak perlu diekspos ke package lain. Memahami OOP di Java bukan berarti mengisi seluruh aplikasi dengan ratusan getter-setter mekanis atas model data pasif, melainkan menetapkan batas tegas antara state internal privat yang hanya boleh dimutasi lewat operasi bisnis sah dengan tampilan keluar yang terproteksi.

### Analogi encapsulation di Bank Rekaan Nusantara

Bayangkan bagaimana aktivitas perbankan di cabang **Bank Rekaan Nusantara** dibagi menjadi beberapa lapisan privasi:

- **Class `AturanPembukaan` (package-private)** ibarat buku pedoman SOP internal ruang belakang cabang yang mengatur setoran awal minimal Rp 50.000,00. Hanya pegawai cabang di departemen pembukaan rekening (`com.example.belajar.oop`) yang dapat membacanya; nasabah maupun divisi di package berbeda tidak bisa mengakses atau mengubah ambang kebijakan tersebut langsung.
- **Class `RekeningBank` (encapsulation + defensive copy)** ibarat loker saldo dan buku besar rekening nasabah yang dijaga ketat di balik field `private`. Siapa pun tidak diperbolehkan menulis angka saldo langsung dari luar (`saldo = -50000`), melainkan harus melewati prosedur `setor(...)` serta `tarikJikaCukup(...)` yang memverifikasi kecukupan dana dan otomatis mencatat baris histori di `logMutasi`. Ketika auditor luar meminta daftar histori, teller memberikan salinan fotokopi terkunci (`List.copyOf`) supaya dokumen asli bank tidak pernah dicoret-coret.
- **`record RingkasanRekening` (compact constructor)** ibarat lembar struk resmi cetak komputer yang langsung memastikan nomor rekening terisi dan nominal saldo tidak negatif saat pertama kali dicetak, bersifat imutabel selamanya, dan bernilai setara jika seluruh isi tercetaknya persis sama.

### Class, object, field, constructor, dan chaining this

Di Java, seluruh fungsi dan variabel harus tinggal di dalam tipe (class, interface, enum, atau record — kecuali compact source file pada program skrip kecil). Sebuah [class](../../../05-lampiran/glosarium.md#class) mendeklarasikan **field** penyimpan state instance serta **method** perilakunya, sedangkan `new RekeningBank(...)` mengalokasikan [object](../../../05-lampiran/glosarium.md#object) nyata di memori heap dan mengembalikan referensinya ke variabel pemanggil.

Ketika merancang beberapa varian cara pembuatan object melalui overload constructor:

- **Constructor terpanjang bertindak sebagai "canonical constructor" tunggal yang menegakkan seluruh validasi** (seperti memeriksa `nomor != null`, memastikan pemilik tidak kosong, dan mengecek aturan setoran awal minimal Rp 50.000).
- **Constructor pendek lainnya memanggil `this(...)` di baris pertama** untuk meneruskan nilai default ke canonical constructor tersebut sehingga aturan validasi cukup ditulis di satu tempat (tidak terduplikasi!).
- **`this.saldo = saldo`** membedakan field instance milik objek aktif dari parameter method atau constructor yang kebetulan bernama sama (shadowing), sehingga tetap jelas bagi pembaca kode tanpa awalan aneh seperti `m_saldo`.

### Access modifier dan organisasi package di Java

Berbeda dari C# (`private` default untuk member, `internal` untuk level proyek/assembly), Java memakai [package](../../../05-lampiran/glosarium.md#package) sebagai unit enkapsulasi arsitektur modular sekaligus memberikan tingkat visibilitas default yang khas bila Anda tidak menulis keyword akses apa pun:

| Access modifier | Class sendiri | Package yang sama | Subclass (di package lain) | Dunia luar (package lain) | Kegunaan di proyek Spring Boot |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `public` | Ya | Ya | Ya | Ya | API kontrak controller, DTO `record`, interface service publik |
| `protected` | Ya | Ya | Ya | Tidak | Hook method yang memang dirancang untuk di-override subclass |
| Tidak ditulis (package-private) | Ya | Ya | Tidak | Tidak | Class kebijakan/helper internal seperti `AturanPembukaan` agar tertutup dari package luar |
| `private` | Ya | Tidak | Tidak | Tidak | Field state (`saldo`, `logMutasi`), konstanta internal, method pembantu terisolasi |

Dalam arsitektur **Modular Monolith** atau **Clean Architecture** di Spring Boot (Modul 35 dan Modul 42), menjaga class helper maupun entity domain internal sebagai package-private mencegah modul lain menyentuh struktur dalam secara langsung di luar facade/service publiknya — jauh lebih bersih daripada membuat semua class `public` hanya karena kebiasaan otomatis IDE!

### Getter, setter, encapsulation sejati, dan jebakan leaking mutable state

Banyak buku teks lama mengajarkan pola JavaBeans (field `private` diikuti `getX()` dan `setX(...)` tanpa validasi untuk semua field). Untuk model domain transaksi bank, menyediakan `setSaldo(BigDecimal saldoBaru)` yang membiarkan kode luar menimpa saldo seenaknya **merusak encapsulation total** meskipun field-nya berstatus `private`.

Prinsip encapsulation yang tangguh di **Bank Rekaan Nusantara**:

1. **Jangan tulis setter publik untuk state yang dikendalikan aturan domain.** Alih-alih `setSaldo(...)`, sediakan operasi eksplisit bermakna seperti `setor(BigDecimal jumlah)` dan `tarikJikaCukup(BigDecimal jumlah)` yang sekaligus mencatat audit ke `logMutasi` dan menjamin saldo tidak pernah kurang dari nol maupun transaksi negatif tidak pernah masuk!
2. **Lindungi referensi collection maupun objek mutable dengan defensive copy!** Kalau class `RekeningBank` memiliki field `private final List<String> logMutasi = new ArrayList<>();` lalu method `getLogMutasi()` mengembalikan `return this.logMutasi;` secara mentah, siapa pun di luar class dapat memanggil `rek.getLogMutasi().clear()` dan menghapus seluruh bukti audit transaksi! Solusinya sejak Java 10+ sangat bersih: kembalikan **`List.copyOf(logMutasi)`** yang menolak mutasi dengan `UnsupportedOperationException` sekaligus memutus ikatan ke list asal (atau salin juga input collection saat masuk di constructor).

### Static members dan Java record dengan compact constructor

Modifier **`static`** menempelkan konstanta, counter kelas, dan helper murni pada class daripada pada setiap instance objek:

- **Static constants (`private static final Locale ID_LOCALE`)** dibagikan oleh semua instance sekali saja di memori JVM.
- **Static factory methods (`RekeningBank.bukaStandar(...)`)** memberi nama deskriptif pada skenario konstruksi khusus, bisa mengembalikan subtipe bila diperlukan, dan bebas melempar atau menghitung statistik pembuatan sebelum konstruksi tanpa membatasi pemanggil ke satu nama class saja. Hindari menaruh state transaksi request pada field `static` karena seluruh thread HTTP Spring Boot berbagi JVM yang sama!

Untuk objek pembawa data (Value Object dan DTO) yang hanya bertugas mengangkut nilai tanpa state mutabel, hindari boilerplate getter/equals/hashCode manual: pakai **`record`** (tersedia permanen sejak Java 16 dan terus disempurnakan hingga Java 25). Yang paling sering terlupa adalah kemampuan menambahkan **compact constructor** pada `record` untuk menjaga invariant tepat saat objek dibentuk, tanpa harus menuliskan ulang daftar parameter panjang maupun penugasan `this.nomor = nomor;` secara manual:

```java
public record RingkasanRekening(String nomor, BigDecimal saldoAkhir) {
    public RingkasanRekening {
        if (nomor == null || nomor.isBlank()) {
            throw new IllegalArgumentException("Nomor rekening wajib diisi.");
        }
        if (saldoAkhir == null || saldoAkhir.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Saldo akhir tidak boleh negatif.");
        }
    }
}
```

Compiler `javac` otomatis men-generate seluruh komponen `private final`, accessor `nomor()` / `saldoAkhir()`, `equals()`, `hashCode()`, `toString()`, dan menyisipkan penugasan field otomatis tepat di bagian akhir compact constructor tersebut (sehingga Anda bahkan bisa menormalisasi seperti `nomor = nomor.trim();` sebelum disimpan!).

Tabel berikut merangkum kapan memilih **`class` biasa**, **`record`**, atau **static utility / enum** di aplikasi Spring Boot:

| Jenis tipe Java | Mutabilitas state | Pewarisan (`extends`) | `equals` & `hashCode` bawaan | Kapan dipilih di proyek Spring Boot |
| :--- | :--- | :--- | :--- | :--- |
| `final class` / entity | Dapat memiliki field mutabel terkontrol | Dilarang jika `final` | Referensi memori kecuali di-override | Aggregate / entity domain bersiklus hidup (`RekeningBank`), service Spring singleton |
| `record` | Imutabel dangkal (`final` semua komponen) | Otomatis `final` (tidak bisa `extends` class) | Value equality berbasis seluruh komponen | DTO HTTP REST, event domain, key komposit `HashMap`, konfigurasi `@ConfigurationProperties` |
| Static factory / utility (`final class` + private ctor) | Tanpa state instance | Tidak diinstansiasi | Tidak relevan | Helper murni tanpa dependency (`AturanPembukaan`), konverter format |

### Object lifecycle dan pengantar Garbage Collection di JVM

Di Java, Anda mengalokasikan objek lewat operator `new`, namun **tidak pernah** membebaskan memori objek secara manual seperti `free()` di C. JVM mengelola siklus hidup objek di heap melalui **Garbage Collector (GC)** berdasarkan prinsip **reachability** (keterjangkauan):

1. Sebuah objek dianggap **hidup (reachable)** selama masih ada rantai referensi aktif yang berawal dari **GC Roots** (variabel lokal di call stack thread aktif, field `static`, parameter method yang sedang berjalan, atau thread aktif itu sendiri).
2. Jika ada dua variabel menunjuk objek yang sama (`RekeningBank alias = r1;`) lalu satu referensi diputus (`r1 = null;`), objek `RekeningBank` tersebut **belum mati** karena `alias` masih menjaganya tetap reachable! Baru ketika `alias` keluar dari scope method atau disetel `null`, barulah objek tidak terjangkau lagi dan memenuhi syarat untuk dibersihkan oleh GC pada siklus berikutnya.
3. Sebagian besar objek backend berumur sangat pendek (seperti DTO JSON per HTTP request yang langsung tidak terpakai 5 milidetik kemudian). Karena itu GC modern HotSpot JDK 25 membagi ruang kerja (baik G1GC maupun Generational ZGC) agar cepat menyapu objek muda yang mayoritas sudah mati (**weak generational hypothesis**) tanpa mengganggu thread aplikasi utama.

Sebagai pelengkap pemahaman memori JVM: variabel lokal primitif (`int`, `boolean`) dan variabel referensi pointer (`RekeningBank r1`) hidup sangat cepat di dalam **stack frame** milik thread request saat ini dan langsung musnah seketika ketika method selesai dieksekusi (`return`). Hanya objek hasil `new RekeningBank(...)` itu sendiri yang menempati ruang **heap**. Bahkan, compiler JIT C2 di HotSpot JVM melakukan analisis pintar bernama **Escape Analysis** untuk membuktikan apakah sebuah objek baru seperti `RingkasanRekening` tidak pernah lolos keluar dari scope method lokal — bila terbukti aman, JVM bisa melakukan **Scalar Replacement** dan meletakkan field objek tersebut langsung di register CPU tanpa perlu mengalokasikannya di heap sama sekali!

### Prinsip "Tell, Don't Ask" untuk mencegah race condition logika

Satu manfaat terbesar enkapsulasi pada `RekeningBank` tampak jelas saat Anda membandingkan gaya prosedural vs gaya berorientasi objek ("Tell, Don't Ask"). Pada gaya prosedural, kode service luar bertanya ke objek lalu menghitung sendiri: `if (rek.getSaldo().compareTo(jumlah) >= 0) { rek.setSaldo(rek.getSaldo().subtract(jumlah)); }`. Selain mengulang aturan penarikan di banyak service, pola tanya-lalu-ubah semacam ini membuka celah inkonsistensi apabila di antara pembacaan dan penulisan ada langkah validasi atau pencatatan audit yang terlupa! Sebaliknya, dengan prinsip **Tell, Don't Ask**, service cukup memerintahkan objek (`boolean ok = r1.tarikJikaCukup(jumlah);`), sementara objek `RekeningBank` menjamin pengecekan saldo positif, pengurangan nominal, dan pencatatan ke `logMutasi` selalu berjalan berpasangan di dalam satu batas method terproteksi.

Validasi di pintu masuk melalui `Objects.requireNonNull(...)` serta pengecekan argumen awal di constructor memastikan prinsip **fail fast**: objek cacat dengan `nomor == null` langsung ditolak di tempat instansiasi dan tidak pernah dibiarkan melayang di memori hingga meledakkan `NullPointerException` lima layer jauhnya di tempat lain.

> [!WARNING]
> **Jebakan:** Jangan pernah menaruh logika pembersihan file, koneksi database, atau kunci bisnis di dalam method `finalize()`, maupun memanggil `System.gc()` di dalam kode produksi! `Object.finalize()` telah resmi ditandai **`@Deprecated(forRemoval = true)`** sejak Java 9 hingga Java 25 karena eksekusinya tidak dapat diprediksi, lambat, dan bisa menghidupkan kembali objek yang nyaris mati secara tidak aman. Untuk resource eksternal (file, socket, database connection), wajib gunakan interface `AutoCloseable` dengan blok `try-with-resources` (dibahas mendalam di modul Error Handling & I/O berikutnya).

> [!IMPORTANT]
> **Di production:** Jaga lifetime setiap object DTO atau helper per request tetap pendek dan lokal di scope handler service — hindari menimbun ribuan object besar ke dalam `static Map` atau cache tanpa mekanisme batas ukuran (eviction) maupun TTL! Jika cache tumbuh tak terkendali karena masih terus reachable dari field `static`, garbage collector dilarang membersihkannya sehingga aplikasi cepat habis memori dengan `OutOfMemoryError: Java heap space`.

> [!NOTE]
> **Yang baru di versi berikutnya:** Pada Java 25, kemampuan OOP di JVM diperkaya dua kemajuan penting: pertama, **Flexible Constructor Bodies (JEP 513)** yang mengizinkan pernyataan validasi atau normalisasi argumen diletakkan **sebelum** panggilan `this(...)` maupun `super(...)` sehingga subclass tidak perlu membungkus validasi dalam method static canggung terlebih dulu; kedua, **Compact Object Headers (JEP 519)** yang memangkas overhead ukuran header objek dari 96–128 bit menjadi 64 bit sehingga jutaan object kecil serta node koleksi di heap memakan RAM jauh lebih hemat.

---

## Praktik

Pada direktori `kode/src/com/example/belajar/oop/`, kita membangun dua file yang memperlihatkan peran access modifier `package`-private (`AturanPembukaan.java`) serta enkapsulasi, defensive copy, constructor chaining `this(...)`, static factory, `record` compact constructor, dan object reference lifecycle di `RekeningBank.java`.

```java
// File: src/com/example/belajar/oop/AturanPembukaan.java
package com.example.belajar.oop;

import java.math.BigDecimal;

// Tanpa modifier 'public': hanya terlihat oleh class lain di package com.example.belajar.oop
final class AturanPembukaan {
    static final BigDecimal SETORAN_MINIMAL_IDR = new BigDecimal("50000.00");

    private AturanPembukaan() {}

    static boolean lolosSetoranMinimal(BigDecimal nominal) {
        return nominal != null && nominal.compareTo(SETORAN_MINIMAL_IDR) >= 0;
    }
}
```

```java
// File: src/com/example/belajar/oop/RekeningBank.java
package com.example.belajar.oop;

import java.math.BigDecimal;
import java.text.NumberFormat;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Objects;

public final class RekeningBank {
    private static final Locale ID_LOCALE = Locale.of("id", "ID");
    private static int jumlahRekeningDibuat = 0;

    private final String nomor;
    private final String pemilik;
    private BigDecimal saldo;
    private final List<String> logMutasi;

    // Record dengan compact constructor untuk validasi invarian nilai ringkas
    public record RingkasanRekening(String nomor, BigDecimal saldoAkhir) {
        public RingkasanRekening {
            if (nomor == null || nomor.isBlank()) {
                throw new IllegalArgumentException("Nomor rekening wajib diisi.");
            }
            if (saldoAkhir == null || saldoAkhir.compareTo(BigDecimal.ZERO) < 0) {
                throw new IllegalArgumentException("Saldo akhir tidak boleh negatif.");
            }
        }
    }

    // Constructor utama dengan validasi + this(...) chaining dari constructor ringkas
    public RekeningBank(String nomor, String pemilik) {
        this(nomor, pemilik, AturanPembukaan.SETORAN_MINIMAL_IDR);
    }

    public RekeningBank(String nomor, String pemilik, BigDecimal saldoAwal) {
        this.nomor = Objects.requireNonNull(nomor, "Nomor wajib diisi").trim();
        this.pemilik = Objects.requireNonNull(pemilik, "Nama pemilik wajib diisi").trim();
        if (!AturanPembukaan.lolosSetoranMinimal(saldoAwal)) {
            throw new IllegalArgumentException("Setoran awal minimal Rp50.000,00.");
        }
        this.saldo = saldoAwal;
        this.logMutasi = new ArrayList<>();
        this.logMutasi.add("BUKA:" + saldoAwal.toPlainString());
        jumlahRekeningDibuat++;
    }

    public static RekeningBank bukaStandar(String nomor, String pemilik) {
        return new RekeningBank(nomor, pemilik);
    }

    public static int getJumlahRekeningDibuat() {
        return jumlahRekeningDibuat;
    }

    public String getNomor() {
        return nomor;
    }

    public String getPemilik() {
        return pemilik;
    }

    public BigDecimal getSaldo() {
        return saldo;
    }

    // Defensive copy mencegah pemanggil luar memutasi list internal secara diam-diam
    public List<String> getLogMutasi() {
        return List.copyOf(logMutasi);
    }

    public void setor(BigDecimal jumlah) {
        if (jumlah == null || jumlah.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Nominal setor harus lebih dari nol.");
        }
        this.saldo = this.saldo.add(jumlah);
        this.logMutasi.add("SETOR:" + jumlah.toPlainString());
    }

    public boolean tarikJikaCukup(BigDecimal jumlah) {
        if (jumlah == null || jumlah.compareTo(BigDecimal.ZERO) <= 0) {
            return false;
        }
        if (this.saldo.compareTo(jumlah) < 0) {
            return false;
        }
        this.saldo = this.saldo.subtract(jumlah);
        this.logMutasi.add("TARIK:" + jumlah.toPlainString());
        return true;
    }

    public RingkasanRekening buatRingkasan() {
        return new RingkasanRekening(this.nomor, this.saldo);
    }

    static String formatRupiah(BigDecimal nilai) {
        return NumberFormat.getCurrencyInstance(ID_LOCALE).format(nilai);
    }

    public static void main(String[] args) {
        System.out.println("=== Bank Rekaan Nusantara — OOP 1: Class, Object & Encapsulation ===");

        // 1. Constructor chaining + static factory & package-private rule
        RekeningBank r1 = RekeningBank.bukaStandar("1001-0001", "Dina Rekaan");
        r1.setor(new BigDecimal("250000.00"));
        boolean tarikBesar = r1.tarikJikaCukup(new BigDecimal("999000.00"));
        boolean tarikSah = r1.tarikJikaCukup(new BigDecimal("100000.00"));
        System.out.println(
            "Rekening=" + r1.getNomor()
                + " saldo=" + formatRupiah(r1.getSaldo())
                + " | tarikOver=" + tarikBesar
                + ", tarikSah=" + tarikSah);

        // 2. Bukti enkapsulasi defensive copy List.copyOf
        List<String> snapshotLog = r1.getLogMutasi();
        boolean ditolakMutasiLuar = false;
        try {
            snapshotLog.add("PALSU");
        } catch (UnsupportedOperationException ex) {
            ditolakMutasiLuar = true;
        }
        System.out.println("Log mutasi size=" + snapshotLog.size() + " | Mutasi luar ditolak=" + ditolakMutasiLuar);

        // 3. Record equality & validasi compact constructor
        RingkasanRekening ringkas1 = r1.buatRingkasan();
        RingkasanRekening ringkas2 = new RingkasanRekening("1001-0001", new BigDecimal("200000.00"));
        boolean compactTolak = false;
        try {
            new RingkasanRekening("1001-0002", new BigDecimal("-1.00"));
        } catch (IllegalArgumentException ex) {
            compactTolak = true;
        }
        System.out.println(
            "Record sama=" + ringkas1.equals(ringkas2)
                + " | CompactConstructor tolak negatif=" + compactTolak);

        // 4. Object lifecycle & aliasing: satu referensi diputus, objek masih hidup di referensi lain
        RekeningBank alias = r1;
        r1 = null;
        alias.setor(new BigDecimal("50000.00"));
        System.out.println(
            "Setelah r1=null, alias tetap hidup -> saldo=" + formatRupiah(alias.getSaldo())
                + " | Total dibuat=" + RekeningBank.getJumlahRekeningDibuat());
    }
}
```

Jalankan pengujian otomatis dengan `pwsh -NoProfile -File .\kode\uji.ps1`. Output konsol program utama `RekeningBank` adalah:

```text
=== Bank Rekaan Nusantara — OOP 1: Class, Object & Encapsulation ===
Rekening=1001-0001 saldo=Rp200.000,00 | tarikOver=false, tarikSah=true
Log mutasi size=3 | Mutasi luar ditolak=true
Record sama=true | CompactConstructor tolak negatif=true
Setelah r1=null, alias tetap hidup -> saldo=Rp250.000,00 | Total dibuat=1
```

Seluruh pengujian kontrak terlihat jelas dari keluaran tersebut: `snapshotLog.add("PALSU")` langsung ditolak oleh `List.copyOf` (`Mutasi luar ditolak=true`), validasi compact constructor pada `RingkasanRekening` berhasil menolak saldo negatif, dan memutuskan referensi `r1 = null` tidak menghancurkan objek di heap selama referensi `alias` masih hidup dan memegang saldoku.

---

## Konvensi & best practice production

1. **Tetapkan field dan class bersifat `private` serta `final` (atau package-private) secara default**; hanya buka `public` bagi API yang memang wajib dikonsumsi dari modul atau package lain di proyek Spring Boot Anda.
2. **Jangan pernah mengembalikan koleksi atau tanggal/array mutabel mentah langsung dari getter domain**: selalu kembalikan **`List.copyOf(...)`** atau `Set.copyOf(...)` agar pemanggil eksternal tidak merusak invariant state internal secara diam-diam.
3. **Salurkan seluruh constructor overload menuju satu canonical constructor via `this(...)`** sehingga validasi null-check serta aturan bisnis (misalnya setoran minimal) terpusat rapi tanpa duplikasi.
4. **Gunakan `record` lengkap dengan compact constructor validation** untuk semua DTO, Value Object, serta event pesan di Spring Boot daripada menulis class boilerplate puluhan baris getter/equals/hashCode.
5. **Jaga objek tetap stateless atau berumur pendek per request** dan hindari penimbunan referensi di field `static` tanpa mekanisme eviction agar garbage collector selalu mampu membebaskan memori tanpa insiden `OutOfMemoryError`.

---

## Kesalahan umum (anti-pattern)

1. **Membocorkan internal mutable `List` lewat getter `return this.logMutasi;`.** Pemanggil dari service luar dapat menyisipkan log transaksi fiktif atau memanggil `.clear()`, merusak keutuhan riwayat audit perbankan. Selalu kembalikan `List.copyOf(this.logMutasi)`.

```java
// Pseudo-code (salah — referensi list internal dapat dimutasi langsung dari luar class)
public List<String> getLogMutasi() {
    return this.logMutasi;
}
```

2. **Menyediakan `setSaldo(...)` publik polos tanpa aturan domain atau membuat class anemic bertumpuk setter.** Membiarkan kode luar menyetel `rek.setSaldo(new BigDecimal("-50000"))` menghancurkan seluruh alasan keberadaan OOP encapsulation; ubahlah ke method bermakna (`setor`, `tarikJikaCukup`) yang sekaligus menjaga konsistensi log mutasi dan batas saldo.
3. **Menggunakan `static` untuk menyimpan context transaksi user aktif.** Misalnya `private static String currentAccountId;` tanpa memahami bahwa container web Tomcat/Netty pada Spring Boot melayani ratusan request pengguna yang berbeda secara bersamaan di dalam proses JVM yang sama! Gunakan bean request scope atau teruskan parameter secara eksplisit.
4. **Menulis `@Override protected void finalize()` untuk menutup file atau resource.** Metode `finalize()` tidak dijamin kapan berjalan (bahkan mungkin tak pernah dieksekusi jika program berhenti normal) dan sudah ditandai untuk dihapus dari Java. Wajib pakai `AutoCloseable` dengan `try (...)`.
5. **Melakukan defensive copy hanya pada getter, tetapi lupa melakukannya di constructor saat menerima koleksi dari luar.** Jika sebuah class menerima `List<String> lampiran` sebagai parameter constructor lalu langsung menulis `this.lampiran = lampiran;`, kode pemanggil di luar masih memegang referensi `list` asal dan bisa memodifikasinya kapan saja sesudah konstruksi selesai! Selalu tuliskan `this.lampiran = List.copyOf(lampiran);` baik saat masuk di constructor maupun saat keluar di getter.

```java
// Pseudo-code (salah — lupa defensive copy pada constructor)
class DokumenKredit {
    private final List<String> syarat;
    DokumenKredit(List<String> syarat) {
        this.syarat = syarat; // Berbahaya: pemanggil di luar masih pegang list asli!
    }
}
```

---

## Di dunia nyata

Dalam arsitektur **Bank Rekaan Nusantara** berbasis Spring Boot, modul `rekening` membatasi helper kebijakan internal seperti perhitungan tarif pembukaan dan validasi syarat minimum di dalam class package-private di dalam package `com.example.belajar.oop` (`AturanPembukaan`). Modul transfer atau controller REST eksternal di package berbeda hanya dapat berinteraksi lewat facade publik `RekeningBank` yang seluruh mutasi saldonya berjalan atomik di dalam method domain `setor` dan `tarikJikaCukup`. Ketika controller REST perlu memulangkan ringkasan status ke frontend JSON maupun ke audit stream, domain object mengekspor snapshot immutable `RingkasanRekening` (`record`) dan `List.copyOf(logMutasi)` sehingga tidak ada filter, serializer Jackson, ataupun interceptor lain yang mampu memodifikasi state entity yang masih aktif di transaksi database JPA/JDBC.

Pemisahan ini juga berdampak langsung pada daya uji aplikasi backend: class aturan murni seperti `AturanPembukaan` dan domain model `RekeningBank` dapat diverifikasi ratusan kasus uji (nominal batas Rp 50.000, penolakan saldo minus, konsistensi log mutasi) secara murni lewat JUnit dalam hitungan milidetik tanpa perlu mengangkat Spring ApplicationContext maupun container database Docker terlebih dulu. Semakin bersih enkapsulasi state di model domain Anda, semakin kecil ketergantungan unit test pada framework web atau database berat sehingga siklus feedback developer tetap cepat dan andal sepanjang umur proyek.

---

## Latihan

Kerjakan seluruh latihan di bawah ini memakai domain **Bank Rekaan Nusantara**, kemudian verifikasi menggunakan JDK 25 via `pwsh -NoProfile -File .\kode\uji.ps1`.

### Latihan 1 · Class, constructor overloading, dan this chaining

Buat file single-file `solusi/latihan-1/ClassDanThisChaining.java` berisi class `ClassDanThisChaining` dengan constructor pendek `(String kodeNasabah)` yang meneruskan nilai default `"JKT-01"` dan `"10000000"` via `this(...)` ke constructor utama bertiga parameter.

- *Kriteria selesai:* Dijalankan lewat `java .\solusi\latihan-1\ClassDanThisChaining.java` dan mencetak persis `NAS-01 cabang=JKT-01 limit=10000000`.

### Latihan 2 · Encapsulation saldo & defensive copy List.copyOf

Buat class `com.example.belajar.oop.latihan2.EnkapsulasiDompet` yang memblokir saldo awal negatif di constructor, menambah saldo melalui `tambah(BigDecimal)`, serta mengembalikan `List.copyOf(riwayat)` dari `getRiwayat()` agar panggilan `.add("ILEGAL")` dari luar melempar `UnsupportedOperationException`.

- *Kriteria selesai:* Output mencetak tepat `Saldo=150000.00 | RiwayatDilindungi=true`.

### Latihan 3 · Record compact constructor & static factory

Buat class `com.example.belajar.oop.latihan3.RecordDanStaticFactory` berisi `public record KartuProduk(String kode, BigDecimal biayaBulanan)` dengan compact constructor penolak kode null/blank serta static factory `buat(...)` yang mencatat total objek dibuat.

- *Kriteria selesai:* Menciptakan dua kartu `"GOLD"` `"25000"` dan menguji kode blank `"  "` mencetak `Sama=true | TotalDibuat=2 | TolakKosong=true`.

### Latihan 4 · Validator CLI pembukaan rekening

Buat aplikasi CLI `com.example.belajar.oop.latihan4.BukaRekeningCli` yang menerima argumen `<nomor> <setoranAwal>`, menolak nomor kosong atau setoran awal kurang dari `50000` dengan pesan error di `System.err` dan exit code `2`.

- *Kriteria selesai:* Argumen `'BRN-099' '100000'` mencetak `REKENING_TERBUKA nomor=BRN-099 saldo=100000` (exit `0`), sedangkan `'BRN-099' '1000'` keluar dengan exit code `2`.

---

## Ringkasan

- Gunakan **canonical constructor** bersama **`this(...)` chaining** supaya seluruh invariant validasi objek terjaga di satu tempat sejak instansiasi.
- Manfaatkan visibilitas default **package-private** bersama `private`, `protected`, dan `public` untuk memisahkan detail internal paket modul dari API publiknya.
- Tegakkan **encapsulation** sejati dengan melarang setter mutabel tak terkendali serta membungkus koleksi internal menggunakan **`List.copyOf(...)`**.
- Pakai **`record` dengan compact constructor** untuk seluruh DTO dan value object imutabel bebas boilerplate `equals`/`hashCode`, dan batasi **`static`** pada konstanta serta factory method stateless.
- Objek di JVM hidup selama masih reachable dari **GC Roots**; jangan bergantung pada `finalize()` usang ataupun menimbun objek dalam koleksi `static` tak terbatas.

---

## Referensi resmi

- [Classes and Objects (The Java Tutorials — Dev.java)](https://dev.java/learn/classes-objects/)
- [Controlling Access to Members of a Class (Java Language Guide)](https://docs.oracle.com/javase/tutorial/java/javaOO/accesscontrol.html)
- [Record Classes & Compact Constructors (Java Language Updates)](https://docs.oracle.com/en/java/javase/25/language/records.html)
- [JEP 513: Flexible Constructor Bodies (Java 25)](https://openjdk.org/jeps/513)
- [Trash Talk: Exploring the JVM Garbage Collectors (Dev.java)](https://dev.java/learn/jvm/tool-basics/gc/)

---

← [06 · String, tanggal-waktu, angka & uang](../06-string-tanggal-waktu-angka-dan-uang/README.md) · [Bagian I](../README.md) · [Silabus](../../../SILABUS.md) · [08 · OOP 2: inheritance, polymorphism & interface](../08-oop-inheritance-polymorphism-dan-interface/README.md) →
