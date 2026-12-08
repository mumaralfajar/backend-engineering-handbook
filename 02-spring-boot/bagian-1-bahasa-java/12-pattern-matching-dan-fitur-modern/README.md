<!-- status:draft -->

# Modul 12 · Pattern matching & fitur modern

> **Track:** Spring Boot (Java) · **Bagian I:** Bahasa dari nol (Java) · **Level:** Pemula · **Estimasi:** ±4 jam

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Menghilangkan casting manual yang rawan lupa dengan [pattern matching](../../../05-lampiran/glosarium.md#pattern-matching) pada operator `instanceof` beserta pengikatan variabel bersyarat (`if (obj instanceof String teks && ...)`).
2. Membongkar data terstruktur berlapis secara langsung menggunakan [record pattern](../../../05-lampiran/glosarium.md#record-pattern) (`case TransferValas(var kode, Uang(var nominal, var mataUang), var negara)`).
3. Menerapkan paradigma [data-oriented programming](../../../05-lampiran/glosarium.md#data-oriented-programming) dengan memadukan `sealed interface`, immutable `record`, dan [switch expression](../../../05-lampiran/glosarium.md#switch-expression) ber-guard `when` yang dijamin tuntas (exhaustive) oleh compiler `javac` tanpa cabang `default`.
4. Memanfaatkan [unnamed variable](../../../05-lampiran/glosarium.md#unnamed-variable) (`_`, final sejak Java 22 / JEP 456) pada field record pattern yang diabaikan, blok `catch (NumberFormatException _)`, dan parameter lambda demi sinyal kode yang jauh lebih bersih.
5. Mengenali dan menguji coba fitur preview **Primitive Types in Patterns (JEP 507)** di Java 25 (`switch` dan `instanceof` langsung atas tipe primitif `int`, `long`, `double` memakai flag `--enable-preview --release 25`).
6. Menggunakan sorotan fitur praktis **Java 21–25** seperti `SequencedCollection` (`getFirst()`, `getLast()`, `reversed()`) dan [text block](../../../05-lampiran/glosarium.md#text-block) (`"""..."""`) secara aman dan idiomatik di layanan Spring Boot 4.

---

## Konsep

Dalam pemrosesan lalu lintas pembayaran **Bank Rekaan Nusantara**, tim backend terus-menerus menghadapi pesan domain heterogen: transfer lokal BI-FAST maupun RTGS, kiriman valuta asing (`TransferValas`) yang memuat objek mata uang bersarang (`Uang`), serta instruksi pembayaran tagihan utilitas. Sebelum Java 21–25 hadir, memproses struktur semacam ini memaksa pengembang memilih di antara dua pendekatan berat: menyisipkan logika routing dan validasi ke dalam method hierarki objek berorientasi OOP panjang, atau menulis rantai `if (x instanceof TransferValas)` disusul cast manual `(TransferValas) x` dan getter bertumpuk `((TransferValas) x).uang().nominal()`.

Kini Java 25 membawa paradigma modern bernama **[data-oriented programming](../../../05-lampiran/glosarium.md#data-oriented-programming) (DOP)** yang memisahkan **data model transparan yang immutable** (`record` dan `sealed interface`) dari **fungsi pemroses pola** (`switch` + `record pattern` + guard `when`). Compiler memeriksa setiap kemungkinan varian saat kompilasi sehingga penambahan jenis pembayaran baru di masa depan langsung memandu developer ke setiap titik kode yang perlu diperbarui.

```
Data-Oriented Programming di Bank Rekaan Nusantara (JDK 25)
   │
   ├──► Model data tertutup & immutable (sealed interface InstruksiBayar + record)
   │       └─► Nilai bersarang: TransferValas(kode, Uang(nominal, mataUang), negara)
   │
   └──► Pemroses pola di boundary / service
           ├─► Pattern matching instanceof + guard &&
           ├─► Exhaustive switch + nested record pattern + when guard + unnamed variable '_'
           └─► Fitur Preview (JEP 507): Primitive pattern 'nominal instanceof int' / switch(int)
```

### 1. Pattern Matching `instanceof`

Sejak Java 16+, operator `instanceof` tidak lagi sekadar mengembalikan boolean; ia mendukung deklarasi **pattern variable**:

```java
if (kandidat instanceof String teks && !teks.isBlank()) {
    return "PARSED:" + teks.trim();
}
```

Compiler melakukan flow scoping: variabel `teks` otomatis bertipe `String` **hanya pada rentang kondisi di mana kecocokan pasti bernilai `true`**, termasuk di sisi kanan operator logis hubung `&&` pada baris yang sama (sebaliknya, Anda tidak dapat memakai `teks` dengan operator `||` karena sisi kanan dievaluasi justru saat kecocokan gagal!). Berkat aturan tersebut, tidak ada lagi duplikasi cast `(String) kandidat` yang rentan kesalahan baris kode.

### 2. Record Pattern dan Dekonstruksi Bersarang (Java 21+)

**[Record pattern](../../../05-lampiran/glosarium.md#record-pattern)** memperluas pattern matching agar mampu langsung "membongkar" komponen field milik sebuah `record`—termasuk record di dalam record hingga kedalaman beberapa lapis sekaligus!

Perhatikan contoh pada domain perbankan kita:
```java
case TransferValas(var kode, Uang(var nominal, var mataUang), var negara)
        when mataUang.equals("USD") && nominal.compareTo(new BigDecimal("1000.00")) >= 0 ->
    "VALAS_PRIORITAS:" + kode + "->" + negara;
```

Dalam satu klausa `case`, JVM melakukan tiga hal sekaligus:
1. Menguji apakah `instruksi` merupakan instance `TransferValas`.
2. Mengambil komponen `kode`, membongkar record bersarang `uang()` menjadi `nominal` dan `mataUang`, serta mengikat `negara`. (Jika `uang()` ternyata `null`, pattern `Uang(...)` tidak cocok dan cabang dilewati aman—atau berlanjut ke cabang `TransferValas(var kode, _, _)`!).
3. Mengevaluasi guard kondisi **`when`** sesudah seluruh variabel pattern terikat.

Perhatikan pula aturan penting pada compiler `javac` tentang guard `when`: klausa `when` **hanya diizinkan menempel pada `case` berbentuk pattern** (seperti `case String k when k.equals("BIFAST")`), tidak boleh menempel pada `case` konstanta string biasa seperti `case "BIFAST" when ...`! Aturan ini mencegah kerancuan desain ketika mencampur switch konstanta lawas dengan switch pattern modern.

### 3. Data-Oriented Programming (`sealed` + `record` + Exhaustive `switch`)

Inti dari **[data-oriented programming](../../../05-lampiran/glosarium.md#data-oriented-programming)** adalah empat prinsip sederhana:
1. **Modelkan data secara datar dan transparan sebagai `record` immutable**, bukan menyembunyikan state dalam puluhan getter/setter mutable.
2. **Ekspresikan variasi domain tertutup menggunakan `sealed interface ... permits ...`**. Karena daftar `permits` terbatas di kompilasi, tidak ada kelas asing di paket lain yang bisa diam-diam menyusup sebagai varian ke-4.
3. **Proses seluruh varian di `switch` expression tanpa `default`**. Jika suatu saat tim **Bank Rekaan Nusantara** menambahkan `PembayaranQris` ke `permits`, `javac` langsung gagal kompilasi pada `evaluasiInstruksi(InstruksiBayar)` dengan pesan error "the switch expression does not cover all possible input values"! Menulis `default:` justru mematikan perlindungan berharga tersebut.
4. **Pastikan cabang ber-guard (`when`) memiliki cabang tanpa guard di bawahnya** untuk menangani kasus sisanya (misalnya `case TransferLokal(var kode, _) -> ...` tepat di bawah `case TransferLokal ... when ...`), karena compiler tidak mengevaluasi kebenaran logika boolean di dalam `when` untuk membuktikan kelengkapan cabang.
5. **Tangani kemungkinan `null` secara eksplisit dengan `case null -> ...`** di dalam `switch` (fitur resmi sejak Java 21): dahulu `switch` pada objek referensi langsung melempar `NullPointerException` bila menerima nilai `null`; kini Anda dapat menulis `case null -> "INSTRUKSI_KOSONG";` atau menggabungkan `case null, default -> ...` bila nilai kosong memiliki jalur penanganan wajar.

Kapan tim sebaiknya memakai OOP klasik dengan method polimorfik vs Data-Oriented Programming (`sealed interface` + `switch`)? Tabel berikut merangkum patokan desainnya:

| Situasi Evolusi Sistem | Pilih OOP Klasik (Modul 08) | Pilih Data-Oriented Programming (Modul 12) |
| :--- | :--- | :--- |
| **Arah perubahan paling sering** | Sering menambah **implementasi / kelas baru** (misalnya 15 gateway pembayaran mitra) dengan kontrak method seragam | Varian data relatif tetap (`TransferLokal`, `TransferValas`, `Tagihan`), namun sering menambah **fungsi operasi baru** (validasi, routing, audit, ekspor pajak) |
| **Enkapsulasi state** | State privat di balik perilaku objek & dependensi service eksternal (DI bean) | Data transparan immutable berbentuk DTO/event (`record`) terpisah dari service pemroses |

### 4. Unnamed Variable `_` (JEP 456 — Final sejak Java 22+)

Sebelumnya saat melakukan catch exception yang jenisnya sudah jelas (`catch (NumberFormatException ignored)`) atau membongkar field record yang sebagian tidak dipakai (`case PembayaranTagihan(var kode, var biller, var tidakTerpakai)`), programmer terpaksa mengarang nama variabel sampah `ignored`, `unused`, atau `dummy` yang tetap memenuhi scope lokal dan memicu warning IDE `unused variable`.

Sejak Java 22 (JEP 456) dan standar penuh di Java 25, tanda garis bawah tunggal **`_`** (unnamed variable / unnamed pattern) menyatakan secara eksplisit kepada pembaca maupun compiler bahwa nilai tersebut **sengaja diabaikan**:

- Di dalam record pattern: `case PembayaranTagihan(var kode, var biller, _)`—Anda boleh memakai beberapa `_` sekaligus dalam satu pattern tanpa tabrakan nama!
- Di dalam `catch`: `catch (NumberFormatException _)`—sangat bersih untuk parsing input CLI atau form angka.
- Di dalam lambda atau enhanced loop: `list.forEach(_ -> counter.incrementAndGet())`. Variabel `_` tidak mengikat nama ke scope sehingga sama sekali tidak dapat direferensikan di dalam blok kode.

### 5. Primitive Types in Patterns (JEP 507 — Preview di Java 25)

Secara historis hingga Java 21, pattern matching `instanceof` maupun `switch` hanya bekerja untuk **reference types**, sementara nilai primitif seperti `int`, `long`, dan `double` masih harus ditangani manual atau dibungkus menjadi `Integer`/`Double`. **JEP 507** (Primitive Types in Patterns, instanceof, and switch — berstatus **Third Preview di JDK 25**, dijalankan dengan `--enable-preview --release 25`) membuka dua kemampuan baru yang sangat intuitif:

1. **Pattern primitif langsung di `switch`**: `case int c when c >= 500 -> ...` memungkinkan penggunaan guard relasional fleksibel langsung pada variabel `int` atau `long`.
2. **Pengecekan konversi bebas kehilangan data (exact value narrowing) lewat `instanceof`**: ekspresi `nominalRaksasa instanceof int` mengembalikan **`true` hanya jika nilai `long` atau `double` tersebut tepat muat direpresentasikan sebagai `int` tanpa pemotongan bit atau pembulatan pecahan!** Contohnya `42.0 instanceof int i` bernilai `true` (`i = 42`), sedangkan `42.5 instanceof int` bernilai `false`! Karena berstatus Preview, fitur ini dikompilasi dan diuji terpisah dalam `PrimitivePatternPreview.java` memakai flag `--enable-preview` sementara kode produksi non-preview tetap memakai JDK 25 standar.

### 6. Sorotan Java 21–25 Lainnya: `SequencedCollection` dan Text Block

Dua peningkatan standar lain yang melengkapi gaya penulisan modern di JDK 25 tanpa membutuhkan flag preview adalah:

- **`SequencedCollection` (Java 21+)**: Akhirnya seluruh koleksi terurut (`List`, `Deque`, `LinkedHashSet`, `TreeMap` via `SequencedMap`) memiliki API standar **`getFirst()`**, **`getLast()`**, dan **`reversed()`** (yang mengembalikan tampilan urutan terbalik secara `O(1)` tanpa menyalin ulang seluruh array!). Tidak ada lagi kode kaku `antrean.get(antrean.size() - 1)` atau bug `IndexOutOfBoundsException` tersembunyi.
- **[Text block](../../../05-lampiran/glosarium.md#text-block) (`"""..."""`)**: Menggantikan rangkaian `+ "\n" +` saat menulis template JSON, query JPQL/SQL panjang di anotasi `@Query`, atau format teks struk transaksi multi-baris, lengkap dengan pemangkasan indentasi kiri otomatis berdasarkan posisi kurung penutup maupun method `.formatted(...)`.

> [!IMPORTANT]
> **Di production:** Jangan menaruh cabang `default:` di dalam `switch` yang mengevaluasi hierarki **`sealed interface`** bisnis! Memakai cabang `case` eksplisit untuk seluruh tipe di `permits` membuat compiler `javac` bertindak sebagai jaring pengaman otomatis: begitu jenis transaksi baru ditambahkan di modul domain, build Maven/Gradle akan langsung gagal pada setiap service atau router yang belum menangani varian baru tersebut.

> [!WARNING]
> **Jebakan:** Fitur yang masih berstatus **Preview** di JDK 25—seperti **JEP 507 Primitive Patterns** maupun **Structured Concurrency**—memerlukan flag `--enable-preview` saat kompilasi maupun saat startup JVM (`java -jar --enable-preview app.jar`), dan kontrak bytecode-nya terkunci ketat pada satu versi JDK mayor tersebut. Jangan mengaktifkan `--enable-preview` pada layanan produksi Bank kecuali seluruh tim infrastruktur menyepakati risiko upgrade flag bersama, dan pisahkan eksperimen preview di modul terisolasi.

> [!NOTE]
> **Yang baru di versi berikutnya:** Perjalanan dari **Java 21 LTS ke Java 25 LTS** memfinalisasi hampir seluruh fondasi Project Amber dan paradigma Data-Oriented Programming: **Record Patterns (JEP 440)** serta **Pattern Matching for `switch` (JEP 441)** final di Java 21, **Unnamed Variables & Patterns `_` (JEP 456)** final di Java 22, **Flexible Constructor Bodies (JEP 513)** serta **Compact Source Files (JEP 512)** final di Java 25, sementara **Primitive Types in Patterns (JEP 507)** memasuki tahap preview ketiga pada JDK 25 sebelum menuju tahap finalisasi. Selain itu, kemampuan memvalidasi argumen di dalam constructor sebelum memanggil `super(...)` atau `this(...)` via **Flexible Constructor Bodies (JEP 513)** kini juga resmi berstatus final di JDK 25 agar hierarki domain `sealed` tetap dapat melakukan validasi fail-fast sejak sebelum instansiasi kelas induk selesai!

---

## Praktik

Pada latihan utama ini kita menulis dua file terpisah di direktori `02-spring-boot/bagian-1-bahasa-java/12-pattern-matching-dan-fitur-modern/kode/src/com/example/belajar/modern/`: `PolaModernBank.java` yang 100% berjalan di **JDK 25 standar tanpa preview flag**, serta `PrimitivePatternPreview.java` khusus untuk mendemonstrasikan fitur preview JEP 507.

### Program utama Data-Oriented Programming: `PolaModernBank.java`

```java
// File: src/com/example/belajar/modern/PolaModernBank.java
package com.example.belajar.modern;

import java.math.BigDecimal;
import java.util.List;
import java.util.Locale;

public final class PolaModernBank {

    public record Uang(BigDecimal nominal, String mataUang) {}

    // Data-Oriented Programming: data immutable + sealed interface + exhaustive switch
    public sealed interface InstruksiBayar
            permits TransferLokal, TransferValas, PembayaranTagihan {}

    public record TransferLokal(String kode, BigDecimal nominal) implements InstruksiBayar {}

    public record TransferValas(String kode, Uang uang, String negaraTujuan) implements InstruksiBayar {}

    public record PembayaranTagihan(String kode, String biller, BigDecimal nominal) implements InstruksiBayar {}

    private PolaModernBank() {}

    // 1. Pattern matching switch + nested record pattern + 'when' guard + unnamed variable '_'
    public static String evaluasiInstruksi(InstruksiBayar instruksi) {
        return switch (instruksi) {
            case TransferLokal(var kode, var nominal)
                    when nominal.compareTo(new BigDecimal("100000000.00")) >= 0 ->
                "LOKAL_RTGS:" + kode;
            case TransferLokal(var kode, _) -> "LOKAL_BIFAST:" + kode;
            case TransferValas(var kode, Uang(var nominal, var mataUang), var negara)
                    when mataUang.equals("USD") && nominal.compareTo(new BigDecimal("1000.00")) >= 0 ->
                "VALAS_PRIORITAS:" + kode + "->" + negara;
            case TransferValas(var kode, _, _) -> "VALAS_REGULER:" + kode;
            case PembayaranTagihan(var kode, var biller, _) -> "TAGIHAN:" + biller + "#" + kode;
        };
    }

    // 2. Pattern matching instanceof + unnamed variable '_' di blok catch & lambda
    public static String parseNominalAman(Object kandidat) {
        if (kandidat instanceof String teks && !teks.isBlank()) {
            try {
                BigDecimal angka = new BigDecimal(teks.trim());
                return "PARSED:" + angka.toPlainString();
            } catch (NumberFormatException _) {
                return "ANGKA_TIDAK_VALID";
            }
        }
        return "BUKAN_STRING_VALID";
    }

    public static void main(String[] args) {
        System.out.println("=== Bank Rekaan Nusantara — Pattern Matching & DOP Java 25 ===");

        // 1. Data-oriented programming: exhaustive switch + nested record pattern + '_'
        var i1 = new TransferLokal("TX-01", new BigDecimal("250000000.00"));
        var i2 = new TransferValas("VX-09", new Uang(new BigDecimal("2500.00"), "USD"), "SG");
        var i3 = new PembayaranTagihan("BL-02", "PLN", new BigDecimal("450000.00"));
        System.out.printf("DOPSwitch: %s | %s | %s%n",
                evaluasiInstruksi(i1), evaluasiInstruksi(i2), evaluasiInstruksi(i3));

        // 2. Pattern matching instanceof + catch unnamed '_' + SequencedCollection + Text block
        String hasilSalah = parseNominalAman("BUKAN_ANGKA");
        List<String> antrean = List.of("TX-01", "VX-09", "BL-02");
        String struk = """
                Bank=%s
                Pertama=%s
                Terakhir=%s""".formatted("Bank Rekaan Nusantara", antrean.getFirst(), antrean.reversed().getFirst());
        System.out.printf(Locale.ROOT, "InstanceofCatchUnderscore=%s | Sequenced=%s->%s | TextBlockLines=%d%n",
                hasilSalah, antrean.getFirst(), antrean.reversed().getFirst(), struk.split("\n").length);
    }
}
```

### Demo fitur preview Primitive Patterns (JDK 25): `PrimitivePatternPreview.java`

```java
// File: src/com/example/belajar/modern/PrimitivePatternPreview.java
package com.example.belajar.modern;

// Dijalankan dengan --enable-preview --release 25 (JEP 507 Primitive Types in Patterns — 3rd Preview JDK 25)
public final class PrimitivePatternPreview {

    public static String klasifikasiStatusHttp(int kode) {
        return switch (kode) {
            case 200 -> "SUKSES_200";
            case int c when c >= 400 && c < 500 -> "KESALAHAN_KLIEN:" + c;
            case int c when c >= 500 -> "GANGGUAN_SERVER:" + c;
            case int c -> "STATUS_LAIN:" + c;
        };
    }

    public static void main(String[] args) {
        long nominalKecil = 500_000L;
        long nominalRaksasa = 5_000_000_000L;
        boolean muatKecil = nominalKecil instanceof int;
        boolean muatBesar = nominalRaksasa instanceof int;
        System.out.printf("PrimitivePreview: status=%s | losslessMuatInt=(%b,%b)%n",
                klasifikasiStatusHttp(503), muatKecil, muatBesar);
    }
}
```

Jalankan seluruh verifikasi termasuk pengujian preview `--enable-preview` dengan `pwsh -NoProfile -File .\kode\uji.ps1`. Output standar dari kedua kelas tersebut:

```text
=== Bank Rekaan Nusantara — Pattern Matching & DOP Java 25 ===
DOPSwitch: LOKAL_RTGS:TX-01 | VALAS_PRIORITAS:VX-09->SG | TAGIHAN:PLN#BL-02
InstanceofCatchUnderscore=ANGKA_TIDAK_VALID | Sequenced=TX-01->BL-02 | TextBlockLines=3
```

Output `PrimitivePatternPreview` (saat dijalankan dengan `--enable-preview`):

```text
PrimitivePreview: status=GANGGUAN_SERVER:503 | losslessMuatInt=(true,false)
```

Perhatikan hasil baris `DOPSwitch` dan `losslessMuatInt`: pada `TransferValas("VX-09", Uang(2500.00, "USD"), "SG")`, nested record pattern langsung membongkar mata uang dan nominal di dalam satu pola untuk memicu rute `VALAS_PRIORITAS:VX-09->SG`. Sedangkan pada program preview JEP 507, angka `500_000L` lolos uji `instanceof int` (`true`) karena tidak kehilangan bit, sementara `5_000_000_000L` melampaui batas maksimum integer 32-bit sehingga aman menghasilkan `false` sebelum cast dilakukan!

Pada baris kedua `PolaModernBank`, perhatikan pula tiga hal bekerja bersamaan tanpa noise: pemanggilan `parseNominalAman("BUKAN_ANGKA")` menangkap kegagalan format melalui `catch (NumberFormatException _)`, koleksi `antrean.reversed().getFirst()` mengambil entri ujung tanpa indeks `size() - 1`, lalu text block tiga baris disusun bersih dengan `.formatted(...)`.

Perjalanan evolusi fitur ini di ekosistem Java dapat diringkas pada perbandingan antar-versi berikut agar tim Anda mudah membaca kode warisan maupun proyek baru:

| Era Java | Cara Evaluasi Tipe & Pembongkaran Data | Batasan atau Kemajuan Utama |
| :--- | :--- | :--- |
| **Java 8–11** | `if (x instanceof T)` diikuti cast `(T) x` dan `switch` statement lawas | Rawan lupa `break;` (fall-through) serta boilerplate getter bersarang |
| **Java 16–17** | `record`, `sealed interface`, `instanceof T v`, `switch` expression | Model tertutup mulai rapi, namun belum ada pembongkaran record langsung |
| **Java 21 LTS** | Nested **Record Pattern**, pattern `switch`, `SequencedCollection` | Data-Oriented Programming matang penuh dan exhaustiveness terjamin |
| **Java 22–25 LTS** | Unnamed `_` (JEP 456), Flexible Constructors (JEP 513), Preview Primitive Patterns (JEP 507) | Nol polusi nama dummy, validasi prakonstruksi aman, dan pattern angka primitif |

---

## Konvensi & best practice production

1. **Pisahkan domain state immutable (`record` + `sealed interface`) dari fungsi logika pemrosesannya** apabila varian data relatif tetap dan akan diproses melalui beragam jenis operasi berbeda (routing, pencetakan, audit).
2. **Jangan sisipkan cabang `default:` saat mencocokkan hierarki `sealed interface`** di `switch expression`; biarkan `javac` menegakkan exhaustiveness setiap kali ada varian transaksi baru ditambahkan ke bisnis.
3. **Gunakan unnamed variable `_` pada komponen record pattern maupun parameter `catch` yang sengaja diabaikan**, alih-alih memberi nama dummy seperti `unused` atau `ignored` yang memenuhi ruang nama lokal.
4. **Manfaatkan `getFirst()`, `getLast()`, dan `.reversed()` dari `SequencedCollection`** untuk meningkatkan keterbacaan akses ujung koleksi dan menghilangkan bug hitungan `size() - 1`.
5. **Isolasi uji coba fitur `--enable-preview` di luar codebase inti production** sehingga upgrade JDK mayor berikutnya tidak memaksa revisi mendadak terhadap aturan stabil di modul bisnis utama.
6. **Pertimbangkan komposisi hierarki `sealed` ketika mengekspos kontrak library antar-tim.** Apabila hierarki `permits` berada di library bersama lintas mikroservis, menambah implementasi baru ke daftar `permits` termasuk perubahan API berdampak luas (breaking change) karena seluruh pemanggil yang memakai exhaustive `switch` wajib disesuaikan.

---

## Kesalahan umum (anti-pattern)

### 1. Menempelkan klausa guard `when` langsung pada `case` literal konstanta

```java
// Pseudo-code (gagal kompilasi javac — guard 'when' hanya sah untuk pattern case!)
String jalur = switch (kanal) {
    case "BIFAST" when nominal.signum() > 0 -> "JALUR_BIFAST"; // Error kompilasi!
    default -> "LAIN";
};
```

Compiler menolak `case "BIFAST" when ...` karena `"BIFAST"` adalah constant label, bukan pattern. Tulislah `case String k when k.equals("BIFAST") && nominal.signum() > 0 -> ...` atau gunakan nested `if` di dalam cabang literal jika tidak memakai tipe pattern.

### 2. Menaruh pola record tak ber-guard DI ATAS cabang ber-guard `when`

Sama seperti di C#, menuliskan `case TransferLokal(var kode, _) -> ...` di baris sebelum `case TransferLokal(var kode, var nominal) when nominal... -> ...` memicu error kompilasi "this case label is dominated by a preceding case label". Cabang ber-guard `when` wajib diletakkan lebih dulu sebelum cabang penangkap umumnya.

### 3. Menggabungkan pola `instanceof` memakai operator OR (`||`) saat memakai variabel ikatannya

```java
// Pseudo-code (gagal kompilasi — 'teks' belum tentu terinisialisasi jika kondisi kiri false!)
if (obj instanceof String teks || teks.isEmpty()) { ... }
```

Variabel pattern `teks` hanya terikat aman di kanan operator AND (`&&`), bukan OR (`||`), karena jika sisi kiri gagal maka `obj` bukan `String`.

### 4. Mengabaikan kemungkinan `null` ketika melakukan nested destructuring record pattern

Menulis `case TransferValas(var k, Uang(var n, var m), _)` aman bila `uang` berpotensi `null` karena cabang nested `Uang(...)` tidak cocok dan dapat turun ke `case TransferValas(var k, null, _)` atau `case TransferValas(var k, _, _)`. Namun jangan meletakkan blok `case null` sesudah pattern catch-all yang mengharapkannya, dan untuk keamanan kontrak eksplisit di JDK 25, selalu jaga komponen bersarang di compact constructor (`Objects.requireNonNull(uang)`) maupun tangani `case null -> ...` paling atas di dalam `switch` bila input berpotensi `null`!

---

## Di dunia nyata

Dalam arsitektur **Spring Boot 4** di atas **JDK 25** milik **Bank Rekaan Nusantara**, fitur-fitur modul ini memodernisasi hampir seluruh lapisan layanan:

1. **Domain Events & Payment Routing (`sealed interface` + DOP)**: Seluruh jenis instruksi transfer maupun pesan webhook kliring masuk dimodelkan ke hierarki `sealed interface` dan `record`. Router layanan memakai `switch` expression exhaustive tanpa `default` sehingga setiap skenario baru (misalnya transaksi QRIS lintas negara) langsung terdeteksi di CI Gradle/Maven di seluruh service akuntansi, limit harian, dan pelaporan audit.
2. **Integrasi HTTP & Repository dengan Text Block (`"""..."""`)**: Query native SQL maupun JPQL kompleks pada `@Query` Spring Data JPA serta fixture JSON pada pengujian `@WebMvcTest` dan MockMvc kini ditulis bersih menggunakan `text block` lengkap dengan indentasi sejajar yang langsung bisa disalin ke klien database saat investigasi insiden.
3. **Pemrosesan Pesan Audit dengan `SequencedCollection` & `_`**: Pembacaan item paling awal dan paling akhir dalam buffer batch transaksi kini memakai `.getFirst()` dan `.getLast()`, sedangkan blok `catch (NumberFormatException _)` membersihkan parameter query HTTP yang invalid secara ringkas tanpa polusi nama variabel yang tidak pernah dibaca.

```
Instruksi Bayar Masuk (DTO -> sealed interface InstruksiBayar)
  └─► Switch Expression (Record Pattern Bersarang + Guard 'when' + Unnamed '_')
        ├─► Validasi jalur BI-FAST / RTGS / Valas Prioritas (100% exhaustive)
        └─► Catat antrean terurut via SequencedCollection & format struk Text Block
```

Kombinasi fitur Java 21 hingga Java 25 ini memberi keseimbangan langka di sistem finansial **Bank Rekaan Nusantara**: model pesan tetap ringkas tanpa puluhan getter/setter boilerplate, sementara compiler aktif menolak setiap kelalaian kasus varian maupun variabel tak terpakai sebelum kode pernah menyentuh server uji coba.

---

## Latihan

Kerjakan keempat latihan di bawah ini untuk mempraktikkan pattern matching, data-oriented programming, unnamed variable `_`, serta primitive pattern preview pada **Bank Rekaan Nusantara**, lalu uji seluruhnya otomatis dengan `pwsh -NoProfile -File .\kode\uji.ps1`.

1. **Latihan 1 · Nested Record Pattern & Sealed DOP (`RecordPatternDop.java`)**: Buat program single-file `solusi/latihan-1/RecordPatternDop.java` dengan `sealed interface Pesanan permits Tunai, Valuta` serta record bersarang `Kurs(String mataUang, BigDecimal nilai)`, lalu format output dengan `switch` tanpa `default` yang memisahkan kasus `EUR` menggunakan guard `when` dan `_`.
   *Kriteria selesai:* Dijalankan lewat `java .\solusi\latihan-1\RecordPatternDop.java` mencetak tepat `IDR:100000.00 | EUR:250.00`. Pembanding: [Latihan 1](./solusi/latihan-1/RecordPatternDop.java).

2. **Latihan 2 · Unnamed Variable `_` & `SequencedCollection` (`UnnamedDanSequenced`)**: Buat class `com.example.belajar.modern.latihan2.UnnamedDanSequenced` yang memakai `_` di dalam record pattern `EntriLog(_, var pesan)` sekaligus `catch (NumberFormatException _)`, serta mengambil pesan terakhir list menggunakan `.reversed().getFirst()`.
   *Kriteria selesai:* Output mencetak tepat `Valid=2 | Akhir=TUTUP | Catch=SALAH_FORMAT`. Pembanding: [Latihan 2](./solusi/latihan-2/src/com/example/belajar/modern/latihan2/UnnamedDanSequenced.java).

3. **Latihan 3 · Uji Exact Value Lossless Primitive Pattern Preview (`PrimitivePatternCek`)**: Buat class `com.example.belajar.modern.latihan3.PrimitivePatternCek` yang menguji `42.0 instanceof int` dan `42.5 instanceof int` ketika dikompilasi dan dijalankan menggunakan `--enable-preview --release 25`.
   *Kriteria selesai:* Output mencetak tepat `Cek1=INT:42 | Cek2=BUKAN`. Pembanding: [Latihan 3](./solusi/latihan-3/src/com/example/belajar/modern/latihan3/PrimitivePatternCek.java).

4. **Latihan 4 · Simulator CLI Routing Pembayaran dengan Pattern Guard (`RoutingBayarCli`)**: Buat aplikasi CLI `com.example.belajar.modern.latihan4.RoutingBayarCli` yang menerima `<kanal> <nominal>`, menangkap invalid angka lewat `catch (NumberFormatException _)`, dan menguji aturan batas `BIFAST` (<= 250 juta) serta `RTGS` (>= 100 juta) memakai `case String k when ...` sebelum keluar kode `0` atau `2`.
   *Kriteria selesai:* Masukan `BIFAST 1000000.00` mencetak `ROUTING_OK=JALUR_BIFAST` (exit `0`), sedangkan nominal melampaui batas keluar dengan exit code `2`. Pembanding: [Latihan 4](./solusi/latihan-4/src/com/example/belajar/modern/latihan4/RoutingBayarCli.java).

---

## Ringkasan

- Gabungkan `instanceof` pattern variable, [record pattern](../../../05-lampiran/glosarium.md#record-pattern) bersarang, dan `sealed interface` di dalam [switch expression](../../../05-lampiran/glosarium.md#switch-expression) tanpa `default` sesuai prinsip [data-oriented programming](../../../05-lampiran/glosarium.md#data-oriented-programming) agar compiler menjamin seluruh varian terproses tuntas.
- Manfaatkan [unnamed variable](../../../05-lampiran/glosarium.md#unnamed-variable) `_` (JEP 456, final sejak Java 22) pada catch, lambda, dan field record yang sengaja tidak dibaca, serta API `SequencedCollection` (`getFirst`, `getLast`, `reversed`) dan [text block](../../../05-lampiran/glosarium.md#text-block) `"""..."""`.
- Kenali bahwa **Primitive Types in Patterns (JEP 507)** pada Java 25 memungkinkan `case int` dan `lossless instanceof int` secara langsung, tetapi tetap berstatus **preview (`--enable-preview`)** sehingga sebaiknya dipisahkan dari dependensi inti layanan production.
- Bandingkan kapan perlu memakai OOP klasik berpolimorfisme dibanding pola DOP (`sealed interface` + `switch`) sehingga evolusi fitur di **Bank Rekaan Nusantara** tetap terstruktur, teruji cepat di unit test JUnit, dan mudah diaudit saat tim berkembang.

---

## Referensi resmi

- [Java Tutorials (Dev.java) — Pattern Matching & Record Patterns](https://dev.java/learn/pattern-matching/)
- [JEP 441 — Pattern Matching for `switch`](https://openjdk.org/jeps/441)
- [JEP 456 — Unnamed Variables & Patterns](https://openjdk.org/jeps/456)
- [JEP 507 — Primitive Types in Patterns, `instanceof`, and `switch` (Third Preview, JDK 25)](https://openjdk.org/jeps/507)
- [JEP 431 — Sequenced Collections (`getFirst`, `getLast`, `reversed`)](https://openjdk.org/jeps/431)

---

← [11 · Functional programming & immutability](../11-functional-programming-dan-immutability/README.md) · [Bagian I](../README.md) · [Silabus](../../../SILABUS.md) · [13 · Asynchronous & concurrency](../13-asynchronous-dan-concurrency/README.md) →
