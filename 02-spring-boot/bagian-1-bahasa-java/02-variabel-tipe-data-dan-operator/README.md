<!-- status:draft -->

# Modul 02 · Variabel, tipe data & operator

**Track:** Spring Boot (Java) · **Bagian I:** Bahasa dari nol (Java) · **Level:** Pemula · **Estimasi:** ±4 jam

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Membedakan perilaku `final` pada variabel bertipe primitif (nilai tetap) versus reference type (referensi tetap, isi objek masih dapat berubah), serta menetapkan konstanta kelas `static final`.
2. Memilih secara tepat di antara delapan tipe primitif Java (`byte`, `short`, `int`, `long`, `float`, `double`, `boolean`, `char`) beserta wrapper class-nya, sekaligus mencegah jebakan autoboxing (`NullPointerException` saat unboxing null dan cache `Integer` `-128..127` pada operator `==`).
3. Menjelaskan pembagian memory stack vs heap pada JVM dan menerapkan inferensi tipe lokal `var` secara disiplin.
4. Melakukan widening/narrowing casting yang aman, mencegah silent integer overflow lewat `Math.addExact` / `Math.multiplyExact`, serta mem-parse angka dengan `Integer.parseInt` dan `new BigDecimal(String)`.
5. Membaca masukan baris secara aman melalui `Scanner` tanpa terjebak sisa karakter newline, menghitung pecahan akuntansi perbankan menggunakan `BigDecimal` dan `RoundingMode`, serta memformat slip memakai text block dan `System.out.printf` dengan `Locale.of("id", "ID")`.

---

## Konsep

Dalam layanan perbankan **Bank Rekaan Nusantara**, sekecil apa pun selisih pembulatan bunga deposito, kegagalan membandingkan nomor kode transaksi memakai `==` alih-alih `.equals()`, atau overflow diam-diam pada batas transfer harian bisa merusak integritas buku besar nasabah. Berbeda dari bahasa dinamis yang baru menebak tipe data ketika program dijalankan, Java memeriksa kecocokan setiap wadah data saat kompilasi (`javac`) sebelum bytecode berjalan di atas JVM HotSpot.

Untuk menulis aplikasi Spring Boot yang bebas bug tipe dan presisi di bagian berikutnya, Anda perlu menguasai bukan hanya sintaks deklarasi variabel Java, tetapi juga arsitektur dua tingkat antara tipe primitif ringan di stack dan objek di heap berikut jebakan autoboxing yang menyertainya.

### Variabel dan kata kunci `final`

Setiap variabel di Java mempunyai tipe data statis yang ditentukan saat deklarasi. Ketika suatu variabel tidak boleh diganti isinya setelah diinisialisasi satu kali, Java memakai kata kunci **`final`**. Namun, makna "tidak berubah" bergantung pada kategori tipe variabelnya:

1. **Pada variabel primitif (`final int batasPin = 3;`):** Nilai `3` di dalam stack terkunci selamanya; percobaan menulis ulang `batasPin = 4;` langsung ditolak oleh `javac`.
2. **Pada variabel reference type (`final List<String> daftarMutasi = new ArrayList<>();`):** Kata kunci `final` hanya mengunci **pointer referensi** variabel tersebut agar selalu menunjuk ke objek `ArrayList` yang sama di heap. Compiler **tidak** melarang Anda memodifikasi isi internal objek tersebut lewat method seperti `daftarMutasi.add("TRX-001")`, asalkan Anda tidak me-reassign variabel dengan `daftarMutasi = new ArrayList<>();`. Untuk membuat isi koleksinya ikut benar-benar tidak dapat diubah (immutable), gunakan factory seperti `List.of(...)` atau kelas yang seluruh field-nya `final` tanpa setter seperti `BigDecimal`, `String`, dan `record`.
3. **Konstanta kelas (`public static final`):** Sesuai konvensi Java sejak awal, konstanta milik kelas ditulis dengan huruf kapital dan garis bawah (`BIAYA_BI_FAST`, `BATAS_PIN_SALAH`). Bila tipe konstanta itu adalah objek immutable seperti `BigDecimal` atau `String`, nilainya terjamin aman dibagi lintas thread maupun kelas lain.

### Delapan tipe primitif, wrapper class, dan jebakan autoboxing

Java secara sengaja memisahkan nilai berkecepatan tinggi di luar overhead objek penuh melalui **delapan tipe primitif** (semuanya diawali huruf kecil, bukan class, dan tidak bisa bernilai `null`):

| Tipe | Ukuran | Rentang / Nilai | Contoh literal valid (garis bawah diizinkan) | Kegunaan utama di layanan perbankan |
|---|---|---|---|---|
| `byte` | 8 bit | `-128` s.d. `127` | `byte kodeCabang = 12;` | Payload biner, kode status kecil terkompresi |
| `short` | 16 bit | `-32.768` s.d. `32.767` | `short kodeProduk = 1045;` | Jarang dipakai di bisnis; kadang muncul di protokol biner/kartu |
| `int` | 32 bit | ±`2,14 miliar` | `int limitHarian = 50_000_000;` | Jumlah transaksi, tenor hari, iterasi, indeks koleksi |
| `long` | 64 bit | ±`9,22 × 10^18` | `long mutasiTahunan = 12_500_000_000L;` | Nilai transaksi dalam satuan sen, ID database, epoch milidetik |
| `float` | 32 bit IEEE 754 | ±6–7 digit signifikan | `float bobotSkor = 0.75f;` | Bobot heuristik atau grafis ringan; **jangan** untuk uang |
| `double` | 64 bit IEEE 754 | ±15–17 digit signifikan | `double bungaEfektif = 4.25;` | Rasio metrik atau persentase statistik; **jangan** untuk nominal uang |
| `boolean` | ~1 bit (JVM depend) | `true` atau `false` | `boolean terverifikasiKyc = true;` | Status KYC, hasil validasi kondisi, flag prioritas |
| `char` | 16 bit UTF-16 | `\u0000` s.d. `\uffff` | `char kelasNasabah = 'A';` | Kode kategori karakter tunggal |

Perhatikan huruf akhiran pada literal: angka bulat melebihi `int` wajib diakhiri `L` (misalnya `12_500_000_000L`), sedangkan literal `float` wajib diakhiri `f` (`0.75f`) karena angka pecahan tanpa sufiks otomatis dianggap `double` oleh compiler. Garis bawah (`_`) di tengah angka seperti `50_000_000` membantu mata manusia membaca nol jutaan tanpa memengaruhi nilai numerik sedikit pun.

Lantas mengapa Java juga memiliki **wrapper class** (`Byte`, `Short`, `Integer`, `Long`, `Float`, `Double`, `Boolean`, `Character`)? Koleksi generic Java seperti `List<Integer>` atau `Map<String, BigDecimal>` (hingga saat ini sebelum Project Valhalla rampung penuh) belum dapat menampung tipe primitif secara langsung, dan kolom opsional dari database maupun DTO JSON sering perlu merepresentasikan ketiadaan nilai melalui `null`.

Agar developer tidak kelelahan menulis `Integer.valueOf(10)` bolak-balik, `javac` melakukan konversi otomatis bernama **autoboxing** (mengemas primitif `int` ke objek `Integer` via `Integer.valueOf(...)`) dan **unboxing** (mengambil `int` kembali via `.intValue()`). Kemudahan sintaks ini menyembunyikan dua jebakan klasik yang kerap menjatuhkan sistem produksi:

1. **Jebakan cache `Integer` pada rentang `-128..127` (`==` vs `.equals()`):** Untuk menghemat heap, JVM meng-cache objek `Integer` dari `-128` sampai `127`. Ketika Anda membandingkan dua variabel bertipe wrapper `Integer kodeKecilA = 100;` dan `Integer kodeKecilB = 100;` dengan operator `==`, hasilnya bernilai **`true`** karena kebetulan menunjuk objek cache yang sama! Begitu angkanya melewati `127`—misalnya kode cabang atau nomor antrean `Integer transaksiA = 1000;` dan `Integer transaksiB = 1000;`—JVM mengalokasikan dua objek `Integer` baru di alamat heap berbeda sehingga `transaksiA == transaksiB` bernilai **`false`** walaupun nilainya sama-sama `1000`! Solusi mutlaknya adalah selalu memakai `.equals()` atau `Objects.equals(a, b)` untuk membandingkan semua wrapper class.
2. **Jebakan `NullPointerException` saat unboxing nilai `null`:** Apabila variabel `Integer limitDariDb` bernilai `null` dan Anda memakainya langsung di dalam ekspresi aritmetika atau meng-assign ke `int limit = limitDariDb;`, `javac` menyisipkan pemanggilan `limitDariDb.intValue()` secara diam-diam di bytecode—yang seketika meledak dengan `NullPointerException` saat runtime. Periksa `!= null` sebelum melakukan unboxing.

> [!WARNING]
> **Jebakan:** pengujian dengan angka uji kecil seperti `1` sampai `100` selalu meloloskan bug `Integer == Integer` berkat cache internal JVM `-128..127`, baru gagal di production ketika nomor transaksi atau nominal melebihi `127`. Selalu bandingkan objek wrapper menggunakan `.equals()` dan guard nilai `null` sebelum unboxing.

### Stack, heap, String pool, dan inferensi `var`

JVM membagi area kerja eksekusi ke dalam stack milik setiap thread dan heap yang dibagi bersama di seluruh aplikasi:

```mermaid
flowchart LR
    subgraph STACK["Stack Frame Thread Main"]
        P1["pinAsli: 123456 (primitif langsung)"]
        P2["pinSalinan: 999999 (salinan terpisah)"]
        REF1["rek1 (alamat ->)"]
        REF2["rek2 (salinan alamat ->)"]
        STR["namaA (alamat ->)"]
    end

    subgraph HEAP["JVM Heap"]
        OBJ["Objek RekeningMini\nnomorRekening = '1001-0001-01'\nsaldo = BigDecimal 5.250.000,00"]
        subgraph POOL["String Pool (Area Interning)"]
            S1["String 'Bank Rekaan Nusantara' (immutable)"]
        end
    end

    REF1 --> OBJ
    REF2 --> OBJ
    STR --> S1
```

Dua variabel primitif (`pinAsli` dan `pinSalinan`) menyimpan nilainya masing-masing langsung di frame stack method sehingga tidak saling memengaruhi. Sebaliknya, `var rek2 = rek1;` hanya menyalin referensi alamat heap `RekeningMini`—perubahan pada `rek2.saldo` langsung terbaca lewat `rek1.saldo`. Sementara itu, literal teks seperti `"1001-0001-01"` tersimpan sebagai objek `String` immutable di dalam **String Pool** di heap; karena `String` juga objek yang sama sekali tidak punya method pengubah isi karakter internal, membandingkan isi teks tetap wajib menggunakan `.equals()`, bukan `==`.

Untuk mengurangi pengulangan penulisan nama class yang panjang, Java 10 ke atas menyediakan kata kunci **`var`** (local variable type inference). Sama seperti di C#, tipe variabel tetap 100% statis sejak waktu kompilasi; hanya penulisannya yang dipersingkat: `var sukuBungaTahunan = new BigDecimal("0.045");`. Aturan keras di Java menetapkan bahwa `var` **hanya boleh** dipakai untuk variabel lokal di dalam method atau blok inisialisasi yang langsung diberi nilai pada saat itu juga. Anda dilarang memakai `var` untuk field class, parameter method, tipe kembalian method, atau mengisinya dengan `null` polos (`var x = null;` ditolak karena compiler tidak tahu kelas targetnya).

### Casting, `Math.addExact`, parsing, dan mengapa bank wajib pakai `BigDecimal(String)`

Saat memindahkan data numerik maupun teks input nasabah ke tipe tujuan, ikuti empat prinsip keamanan berikut:

1. **Widening vs Narrowing casting:** Memindahkan `int` ke `long` atau `double` berlangsung otomatis (**widening**) karena rentang wadah target menampung seluruh bit sumber. Sebaliknya, memperkecil `long mutasiTahunan = 12_500_000_000L;` ke `int sempit = (int) mutasiTahunan;` memerlukan cast eksplisit (**narrowing**) dan memotong 32 bit teratas sehingga menghasilkan angka negatif acak `-384901888` tanpa peringatan runtime!
2. **Mendeteksi integer overflow dengan `Math.addExact` / `Math.multiplyExact`:** Operator `+` dan `*` pada `int` maupun `long` di Java tidak pernah melempar exception saat meluap—`Integer.MAX_VALUE + 1` langsung berputar menjadi `Integer.MIN_VALUE`. Di perhitungan saldo atau batas kredit, pakai `Math.addExact(a, b)` dan `Math.multiplyExact(a, b)` agar JVM melempar `ArithmeticException("integer overflow")` seketika ketika batas terlampaui.
3. **Parsing aman dari teks (`Integer.parseInt`, `Long.parseLong`):** Input pengguna CLI dan payload teks selalu di-parse melalui `Integer.parseInt(teks.trim())` atau `new BigDecimal(teks.trim())` di dalam blok `try/catch (NumberFormatException ex)` agar angka salah format langsung ditolak dengan exit code jelas.
4. **Mengapa `new BigDecimal(0.1)` adalah bug keuangan:** Java menyediakan kelas presisi desimal mutlak **`java.math.BigDecimal`** yang bersifat immutable. Namun, mengonstruksinya lewat angka pecahan `double` seperti `new BigDecimal(0.1)` mewariskan sisa kotor representasi biner IEEE 754 sehingga isinya sebenarnya `0.1000000000000000055511151231257827021181583404541015625`! Selalu gunakan konstruktor string `new BigDecimal("0.1")` atau `BigDecimal.valueOf(...)` saat membuat nilai konstanta maupun membaca masukan pengguna, dan selalu cantumkan `RoundingMode` (seperti `RoundingMode.HALF_UP`) pada operasi `.divide(...)` agar pembagian desimal berulang (`10 / 3`) tidak melempar `ArithmeticException: Non-terminating decimal expansion`. Selain itu, bandingkan kesetaraan nilai uang dengan `.compareTo(BigDecimal.ZERO) == 0`, bukan `.equals()` (karena `new BigDecimal("100.0").equals(new BigDecimal("100.00"))` bernilai `false` akibat beda skala desimal!).

> [!IMPORTANT]
> **Di production:** setiap nominal saldo, transfer, pajak bunga, dan biaya admin di aplikasi **Bank Rekaan Nusantara** wajib diinisialisasi lewat `new BigDecimal(String)` (atau `BigDecimal.ZERO` / kolom `NUMERIC` database), dibagi dengan `RoundingMode` eksplisit, dan dibandingkan nilainya menggunakan `compareTo(...) == 0`.

### Operator, `Scanner`, `printf`, dan text block

- **Operator aritmetika, logika, dan ternary:** Hati-hati dengan **pembagian integer** seperti `5 / 2` yang menghasilkan `2` alih-alih `2.5`—gunakan `BigDecimal.divide` untuk pembagian uang, atau konversi ke `double` bila konteksnya metrik statistik. Operator logika `&&` dan `||` berjalan secara **short-circuit evaluation**, dan operator ternary `kondisi ? nilaiJikaBenar : nilaiJikaSalah` membantu memilih biaya admin secara ringkas dalam satu ekspresi bertipe tetap.
- **Membaca input via `Scanner` tanpa bug sisa newline:** Kelas `java.util.Scanner(System.in)` memiliki jebakan paling terkenal bagi pemula Java: memanggil `scanner.nextInt()` lalu diikuti `scanner.nextLine()`. Method `nextInt()` hanya mengambil digit angka dan **meninggalkan karakter newline `\n`** di dalam buffer, sehingga panggilan `nextLine()` berikutnya langsung membaca string kosong `""` tanpa menunggu ketikan user! Solusi paling bersih di aplikasi CLI modern adalah **selalu membaca seluruh baris dengan `scanner.nextLine()`**, membuang spasi lewat `.trim()`, lalu mengonversinya secara eksplisit melalui `Integer.parseInt` atau `new BigDecimal(baris)`—sekaligus membungkus `Scanner` dalam `try (Scanner scanner = ...)` agar resource tertutup rapi.
- **Text block (`"""..."""`) dan `System.out.printf` ber-`Locale`:** Sejak Java 15, text block multi-baris memungkinkan Anda menyusun slip resi atau templat SQL dengan tanda tiga kutip `"""`. Perhatikan pula bahwa `System.out.printf("%,.2f", nominal)` secara bawaan mengikuti locale OS (di mesin Inggris memakai koma untuk ribuan, di Indonesia memakai titik). Memberikan parameter `Locale.of("id", "ID")` (API modern sejak Java 19 yang menggantikan konstruktor `new Locale(...)` yang sudah deprecated) memastikan format angka Rupiah dan tanggal WIB identik di mesin mana pun program dijalankan.

> [!NOTE]
> **Yang baru di versi berikutnya:** Pada Java 25 LTS, Anda dapat memanfaatkan method ringkas `IO.println(...)` tanpa mengetik `System.out.println` berulang di skrip belajar atau file diagnostic, sementara untuk memformat angka presisi bergaya Rupiah yang independen terhadap locale sistem host, gunakan `System.out.printf(Locale.of("id", "ID"), ...)` dan `String.format(Locale.of("id", "ID"), ...)`.

---

## Praktik

Seluruh contoh kode modul ini tersimpan rapi di bawah package `com.example.belajar.tipe` agar direktori proyek tetap bersih ketika bytecode hasil kompilasi `.class` ditaruh di folder terpisah (`%TEMP%`).

### Langkah 1 · Mengamati 8 tipe primitif, stack/heap, autoboxing cache, dan `BigDecimal`

Buka `kode/src/com/example/belajar/tipe/TipeDanMemori.java` dan pastikan isinya sama persis seperti di bawah ini:

```java
// File: src/com/example/belajar/tipe/TipeDanMemori.java
// Mendemonstrasikan 8 tipe primitif Java, final, wrapper class & jebakan cache Integer,
// stack vs heap, inferensi var, serta akurasi BigDecimal dari String vs double.

package com.example.belajar.tipe;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

public class TipeDanMemori {
    private static final Locale LOCALE_ID = Locale.of("id", "ID");

    // Konstanta kelas di level domain Bank Rekaan Nusantara
    public static final BigDecimal BIAYA_BI_FAST = new BigDecimal("2500.00");
    public static final int BATAS_PIN_SALAH = 3;

    static final class RekeningMini {
        final String nomorRekening; // referensi final, tidak dapat menunjuk String lain
        BigDecimal saldo;

        RekeningMini(String nomorRekening, BigDecimal saldo) {
            this.nomorRekening = nomorRekening;
            this.saldo = saldo;
        }
    }

    public static void main(String[] args) {
        // 1. Delapan tipe primitif Java
        byte kodeCabang = 12;
        short kodeProduk = 1045;
        int limitHarian = 50_000_000;
        long mutasiTahunan = 12_500_000_000L;
        float bobotSkor = 0.75f;
        double sukuBungaEfektif = 4.25;
        boolean terverifikasiKyc = true;
        char kelasNasabah = 'A';

        IO.println("=== 8 Tipe Primitif Java (Bank Rekaan Nusantara) ===");
        System.out.printf(LOCALE_ID, "Cabang=%d, Produk=%d, Limit=%,d, Mutasi=%,d%n",
                kodeCabang, kodeProduk, limitHarian, mutasiTahunan);
        System.out.printf(LOCALE_ID, "Bobot=%.2f, Bunga=%.2f%%, KYC=%b, Kelas=%c%n",
                bobotSkor, sukuBungaEfektif, terverifikasiKyc, kelasNasabah);

        // 2. Stack vs Heap & final pada referensi vs primitif
        int pinAsli = 123456;
        int pinSalinan = pinAsli;
        pinSalinan = 999999; // Tidak mengubah pinAsli karena primitif menyalin nilai di stack
        IO.println("Primitif copy -> pinAsli=" + pinAsli + ", pinSalinan=" + pinSalinan);

        final List<String> daftarMutasi = new ArrayList<>();
        daftarMutasi.add("TRX-001"); // Boleh: mengubah isi objek di heap walaupun variabelnya final
        // daftarMutasi = new ArrayList<>(); // Dilarang compiler: referensi final tidak bisa diganti
        IO.println("final List isi=" + daftarMutasi);

        var rek1 = new RekeningMini("1001-0001-01", new BigDecimal("5000000.00"));
        var rek2 = rek1; // Menyalin alamat objek di heap, bukan menggandakan isi saldo
        rek2.saldo = rek2.saldo.add(new BigDecimal("250000.00"));
        IO.println("Reference copy -> rek1=" + rek1.saldo + ", rek2=" + rek2.saldo);

        // 3. Wrapper class, autoboxing, dan jebakan Integer cache (-128..127)
        Integer kodeKecilA = 100;
        Integer kodeKecilB = 100;
        Integer transaksiA = 1000;
        Integer transaksiB = 1000;
        IO.println("Integer 100 == 100     -> " + (kodeKecilA == kodeKecilB) + " (cache -128..127)");
        IO.println("Integer 1000 == 1000   -> " + (transaksiA == transaksiB) + " (SALAH bila pakai ==!)");
        IO.println("Integer 1000.equals    -> " + transaksiA.equals(transaksiB) + " (BENAR)");

        // 4. Jebakan float/double & BigDecimal(double) vs BigDecimal(String)
        BigDecimal dariDoubleSalah = new BigDecimal(0.1);
        BigDecimal dariStringBenar = new BigDecimal("0.1");
        IO.println("new BigDecimal(0.1)    = " + dariDoubleSalah);
        IO.println("new BigDecimal(\"0.1\")  = " + dariStringBenar);

        // 5. Casting, Math.addExact, & pembagian integer vs BigDecimal
        int bagiIntSalah = 5 / 2;
        BigDecimal bagiPresisi = new BigDecimal("5").divide(new BigDecimal("2"), 2, RoundingMode.HALF_UP);
        double dariInt = bagiIntSalah; // widening otomatis int -> double
        int sempitDariLong = (int) mutasiTahunan; // narrowing cast eksplisit berisiko overflow!
        IO.println("5/2 int=" + bagiIntSalah + ", BigDecimal=" + bagiPresisi + ", widening=" + dariInt + ", narrowing=" + sempitDariLong);

        try {
            int meledak = Math.addExact(Integer.MAX_VALUE, 1);
            IO.println(meledak);
        } catch (ArithmeticException ex) {
            IO.println("Math.addExact mendeteksi overflow integer (" + ex.getMessage() + ")");
        }
    }
}
```

Compile kedua berkas Java di folder `kode/` ke direktori output sementara lalu jalankan `TipeDanMemori`:

```powershell
javac -encoding UTF-8 -d $env:TEMP\java-modul-02 .\src\com\example\belajar\tipe\*.java
java -cp $env:TEMP\java-modul-02 com.example.belajar.tipe.TipeDanMemori
```

Output yang keluar:

```text
=== 8 Tipe Primitif Java (Bank Rekaan Nusantara) ===
Cabang=12, Produk=1045, Limit=50.000.000, Mutasi=12.500.000.000
Bobot=0,75, Bunga=4,25%, KYC=true, Kelas=A
Primitif copy -> pinAsli=123456, pinSalinan=999999
final List isi=[TRX-001]
Reference copy -> rek1=5250000.00, rek2=5250000.00
Integer 100 == 100     -> true (cache -128..127)
Integer 1000 == 1000   -> false (SALAH bila pakai ==!)
Integer 1000.equals    -> true (BENAR)
new BigDecimal(0.1)    = 0.1000000000000000055511151231257827021181583404541015625
new BigDecimal("0.1")  = 0.1
5/2 int=2, BigDecimal=2.50, widening=2.0, narrowing=-384901888
Math.addExact mendeteksi overflow integer (integer overflow)
```

Perhatikan bukti nyata di tiga baris tengah: `Integer 100 == 100` bernilai `true` sedangkan `Integer 1000 == 1000` bernilai `false`, lalu `new BigDecimal(0.1)` menampakkan ekor angka floating-point sepanjang 55 digit sementara `new BigDecimal("0.1")` bersih tepat `0.1`.

### Langkah 2 · Membaca `Scanner` dan mencetak slip deposito dengan text block + `printf`

Buka `kode/src/com/example/belajar/tipe/SimulasiSetoranScanner.java` yang mempraktikkan pola `Scanner.nextLine()` aman bebas sisa newline, penghitungan bunga deposito `BigDecimal`, konversi zona waktu UTC ke `Asia/Jakarta`, serta pencetakan slip berformat `Locale.of("id", "ID")`:

```java
// File: src/com/example/belajar/tipe/SimulasiSetoranScanner.java
// Membaca input lewat Scanner secara aman (selalu nextLine + parsing),
// menghitung biaya admin dan bunga BigDecimal, lalu mencetak slip memakai text block dan printf.

package com.example.belajar.tipe;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Locale;
import java.util.Scanner;

public class SimulasiSetoranScanner {
    private static final Locale LOCALE_ID = Locale.of("id", "ID");
    public static final BigDecimal PERSEN_PPH_BUNGA = new BigDecimal("0.20");
    private static final DateTimeFormatter FORMAT_WIB = DateTimeFormatter.ofPattern("dd MMM yyyy HH:mm 'WIB'", LOCALE_ID);

    public static void main(String[] args) {
        String rawNama;
        String rawSetoran;
        String rawTenorHari;

        if (args.length >= 3) {
            rawNama = args[0];
            rawSetoran = args[1];
            rawTenorHari = args[2];
        } else {
            try (Scanner scanner = new Scanner(System.in)) {
                System.out.print("Nama Nasabah     : ");
                rawNama = scanner.hasNextLine() ? scanner.nextLine() : "";
                System.out.print("Nominal Setoran  : ");
                rawSetoran = scanner.hasNextLine() ? scanner.nextLine() : "";
                System.out.print("Tenor (hari)     : ");
                rawTenorHari = scanner.hasNextLine() ? scanner.nextLine() : "";
            }
        }

        String nama = rawNama.trim().isEmpty() ? "Nasabah Rekaan" : rawNama.trim();

        BigDecimal nominalSetoran;
        int tenorHari;
        try {
            nominalSetoran = new BigDecimal(rawSetoran.trim());
            tenorHari = Integer.parseInt(rawTenorHari.trim());
        } catch (NumberFormatException ex) {
            System.err.println("Error: input angka setoran atau tenor tidak valid.");
            System.exit(1);
            return;
        }

        if (nominalSetoran.compareTo(BigDecimal.ZERO) <= 0 || tenorHari <= 0) {
            System.err.println("Error: nominal setoran dan tenor wajib lebih besar dari 0.");
            System.exit(1);
            return;
        }

        // Bunga 4.50% per tahun dihitung proporsional (tenor / 365) dengan RoundingMode eksplisit
        var sukuBungaTahunan = new BigDecimal("0.045");
        BigDecimal bungaKotor = nominalSetoran
                .multiply(sukuBungaTahunan)
                .multiply(BigDecimal.valueOf(tenorHari))
                .divide(new BigDecimal("365"), 2, RoundingMode.HALF_UP);
        BigDecimal pajakPph = bungaKotor.multiply(PERSEN_PPH_BUNGA).setScale(2, RoundingMode.HALF_UP);
        BigDecimal bungaBersih = bungaKotor.subtract(pajakPph);
        BigDecimal saldoAkhir = nominalSetoran.add(bungaBersih);

        String waktuWib = Instant.now().atZone(ZoneId.of("Asia/Jakarta")).format(FORMAT_WIB);

        String headerSlip = String.format(LOCALE_ID, """
                === Slip Deposito · Bank Rekaan Nusantara ===
                Waktu Cetak : %s
                Nasabah     : %s
                Tenor       : %d hari (bunga 4,50%% p.a.)
                """, waktuWib, nama, tenorHari);

        System.out.print(headerSlip);
        System.out.printf(LOCALE_ID, "Pokok       : Rp %,15.2f%n", nominalSetoran);
        System.out.printf(LOCALE_ID, "Bunga Kotor : Rp %,15.2f%n", bungaKotor);
        System.out.printf(LOCALE_ID, "PPh 20%%     : Rp %,15.2f%n", pajakPph);
        System.out.printf(LOCALE_ID, "Saldo Akhir : Rp %,15.2f%n", saldoAkhir);
    }
}
```

Jalankan kelas tersebut dengan memberikan argumen (atau tanpa argumen agar masuk mode prompt `Scanner`):

```powershell
java -cp $env:TEMP\java-modul-02 com.example.belajar.tipe.SimulasiSetoranScanner "Budi Santoso" 10000000 30
```

Output:

```text
=== Slip Deposito · Bank Rekaan Nusantara ===
Waktu Cetak : 08 Des 2026 19:06 WIB
Nasabah     : Budi Santoso
Tenor       : 30 hari (bunga 4,50% p.a.)
Pokok       : Rp   10.000.000,00
Bunga Kotor : Rp       36.986,30
PPh 20%     : Rp        7.397,26
Saldo Akhir : Rp   10.029.589,04
```

Untuk menguji seluruh file di `kode/` dan `solusi/` sekaligus melalui skrip verifikasi otomatis (kompilasi bersih ke `%TEMP%`), jalankan dari folder `kode/`:

```powershell
pwsh -NoProfile -File .\uji.ps1
```

---

## Konvensi & best practice production

Pada pengembangan layanan keuangan dengan Java dan Spring Boot, terapkan kebiasaan berikut sejak baris kode pertama:

- **Selalu pakai primitif saat nilai wajib ada, dan wrapper hanya jika boleh `null` atau di dalam koleksi generic:** Primitif (`int`, `long`, `boolean`) tidak membutuhkan alokasi heap dan bebas `NullPointerException`. Untuk field DTO opsional atau parameter query yang boleh absen, gunakan `Integer`/`Long` disertai pemeriksaan null yang eksplisit.
- **Konstruksi `BigDecimal` dari `String` atau konstanta `BigDecimal.ZERO`/`TEN` dan selalu tentukan `RoundingMode`:** Jangan memakai `new BigDecimal(double)` maupun `.equals()` untuk cek nilai nol. Gunakan `.compareTo(...)` untuk membandingkan besar-kecil dua `BigDecimal`.
- **Lindungi perhitungan bilangan bulat berisiko tinggi menggunakan `Math.addExact` / `Math.multiplyExact`:** Khususnya saat menghitung akumulasi batas harian, kuota, atau indeks waktu di dalam kode domain.
- **Gunakan `Locale.of("id", "ID")` atau `Locale.ROOT` secara eksplisit pada `String.format`, `printf`, dan `DateTimeFormatter`:** Aplikasi Spring Boot umumnya berjalan di container Linux minimal dengan locale default `C` atau `en_US.UTF-8`. Menyebut locale secara eksplisit memastikan laporan PDF atau CSV nasabah tidak berubah tanda titik/komanya ketika berpindah lingkungan.
- **Tulis `final` pada konstanta `static final` dan pada field class immutable:** Menandai field class sebagai `final` memastikan kondisi state objek sudah utuh dan konsisten begitu selesai dikonstruksi—sangat penting bagi keamanan thread di aplikasi server konkuren.

---

## Kesalahan umum (anti-pattern)

Berikut tiga anti-pattern paling sering dijumpai saat developer baru belajar tipe data dan operator Java.

### 1. Membandingkan dua wrapper class memakai operator `==`

Menggunakan `==` pada dua variabel `Integer` atau `Long` menghasilkan bug samar yang lolos di uji coba angka kecil:

```java
// Pseudo-code (salah — == membandingkan alamat objek heap, bukan isi nilainya)
Integer kodeA = 1000;
Integer kodeB = 1000;
if (kodeA == kodeB) {
    // Tidak pernah masuk ke sini! Hanya kebetulan berhasil untuk angka -128..127.
}
```

Operator `==` membandingkan alamat memori dua objek di heap, bukan nilai angkanya. Akibatnya, nomor transaksi `100` bernilai `true` sedangkan `1000` bernilai `false`. Perbaikannya selalu menggunakan `Objects.equals(kodeA, kodeB)` atau `kodeA.equals(kodeB)`.

### 2. Menginisialisasi `BigDecimal` dari literal `double` atau lupa `RoundingMode`

Menulis `new BigDecimal(0.1)` menyuntikkan error presisi floating-point biner tepat ke dalam kelas finansial:

```java
// Pseudo-code (salah — mewarisi ketidaktepatan biner IEEE 754)
BigDecimal bunga = new BigDecimal(0.045);
BigDecimal harian = bunga.divide(new BigDecimal("365")); // ArithmeticException!
```

Selain nilainya bergeser (`0.044999999999999998...`), pemanggilan `.divide(...)` tanpa skala dan `RoundingMode` meledak dengan `ArithmeticException` karena `45 / 365` merupakan pecahan desimal tak berujung. Perbaikannya adalah selalu menulis `new BigDecimal("0.045")` dan `.divide(new BigDecimal("365"), 2, RoundingMode.HALF_UP)`.

### 3. Mencampur `scanner.nextInt()` dengan `scanner.nextLine()`

Memanggil `nextInt()` atau `nextBigDecimal()` diikuti `nextLine()` menyebabkan baris teks berikutnya terlewati:

```java
// Pseudo-code (salah — sisa karakter newline '\n' dimakan oleh nextLine()!)
int tenor = scanner.nextInt();
String namaNasabah = scanner.nextLine(); // Langsung bernilai string kosong ""!
```

`nextInt()` berhenti tepat sebelum tombol Enter (`\n`), sehingga panggilan `nextLine()` setelahnya menganggap newline sisa tersebut sebagai baris lengkap yang kosong. Perbaikannya adalah membaca seluruh input dengan `scanner.nextLine()` lalu mengonversi dengan `Integer.parseInt(baris.trim())`.

---

## Di dunia nyata

Ketika Anda melangkah ke **Spring Boot** di Bagian II hingga membangun modul inti **Bank Rekaan Nusantara**, seluruh konsep modul ini tampil berulang di struktur kode produksi:

- **Domain ledger dan entitas JPA:** Kolom saldo dan limit kredit di entity database memakai `BigDecimal` dengan pemetaan SQL `@Column(precision = 19, scale = 2)`, sementara `Long` dan `UUID` menjadi tipe primary key agar toleran terhadap pertumbuhan data puluhan tahun.
- **Konstanta kebijakan dan konfigurasi `@ConfigurationProperties`:** Aturan baku domain (seperti `BIAYA_ADMIN_BIFAST`) hidup sebagai `public static final BigDecimal` atau di-bind menjadi properti immutable pada record konfigurasi Spring Boot.
- **DTO dengan wrapper dan validasi null:** Request JSON masuk ke controller dalam bentuk record atau kelas berfield wrapper (`Integer tenorHari`, `BigDecimal nominal`) sehingga Jakarta Validation (`@NotNull`, `@Positive`) mampu membedakan antara "field tidak dikirim client (`null`)" dan "client sengaja mengirim angka `0`".

---

## Latihan

Kerjakan keempat latihan di bawah ini lalu verifikasi hasilnya menggunakan perbandingan terhadap solusi resmi di folder `solusi/`.

1. **[Dasar]** Buat compact source file Java 25 (`ProfilRekening.java` tanpa deklarasi `class`) yang menetapkan konstanta `static final BigDecimal BIAYA_ADMIN_BULANAN = new BigDecimal("6500.00")`, mendeklarasikan seluruh 8 tipe primitif Java (`byte`, `short`, `int`, `long`, `float`, `double`, `boolean`, `char`) beserta `saldoUtama = new BigDecimal("25000000.00")`, lalu mencetak ringkasan rekening dalam text block dan `printf` ber-`Locale.of("id", "ID")`.
   - *Kriteria selesai:* perintah `java .\ProfilRekening.java` berjalan langsung di Java 25 dan mencetak saldo bersih `Rp 24.993.500,00`.
2. **[Menengah]** Buat kelas ber-package `KonversiSaldo` di bawah `com.example.belajar.tipe.latihan2` yang menerima 3 argumen CLI (`<nominal_rupiah_int> <jumlah_lot_int> <kurs_bigdecimal>`), mem-parse dengan `Integer.parseInt` dan `new BigDecimal(String)`, memakai `Math.multiplyExact` untuk mendeteksi overflow `int`, serta memperlihatkan hasil perkalian `long` (widening) yang selamat sebelum dikonversi ke `BigDecimal`.
   - *Kriteria selesai:* masukan `50000 10 15800.25` mencetak `Rp 7.900.125.000,00`, input bukan angka mengembalikan exit code `1`, dan perkalian `2000000000 2 100` mengembalikan exit code `2`.
3. **[Menengah]** Buat kelas `JebakanAutoboxing` di package `com.example.belajar.tipe.latihan3` yang membandingkan pasangan `Integer` `127` vs `500` dengan operator `==` dan `Objects.equals`, mendemonstrasikan guard nilai `null` sebelum auto-unboxing ke `int`, serta membuktikan mutasi field di dalam objek berreferensi `final`.
   - *Kriteria selesai:* program membuktikan `500 == 500` bernilai `false` sedangkan `Objects.equals` bernilai `true`, tidak melempar `NullPointerException` saat dijalankan tanpa argumen, dan saldo dompet ikut berubah lewat alias menjadi `850000.00`.
4. **[Tantangan]** Buat program transfer BI-FAST `KalkulatorTransferScanner` di package `com.example.belajar.tipe.latihan4` yang mendukung input via CLI maupun `Scanner(System.in)` (`nextLine` + `new BigDecimal`), menerapkan biaya admin `2500.00` (atau `0.00` bila bebas biaya `true`), menolak nominal di bawah `10000.00` dengan `exit code 2`, menambahkan timestamp `Asia/Jakarta` (WIB), dan mencetak resi ber-`Locale.of("id", "ID")`.
   - *Kriteria selesai:* argumen `"Rina Kusuma" "1002-0088-09" 1500000 false` mencetak total debet `Rp 1.502.500,00`, mode `stdin` interaktif dengan prioritas `true` mencetak total `Rp 1.000.000,00`, dan nominal `5000` menghasilkan exit code `2`.

---

## Ringkasan

- `final` pada primitif membekukan nilainya di stack, sedangkan `final` pada referensi objek hanya membekukan arah pointernya di heap (isi objek non-immutable masih bisa dimodifikasi).
- Java membedakan delapan tipe primitif cepat di stack dengan wrapper class di heap; selalu gunakan `.equals()` atau `Objects.equals()` untuk membandingkan wrapper agar aman dari jebakan cache `Integer` `-128..127`, dan cegah unboxing nilai `null`.
- Pakai `var` hanya pada variabel lokal berinisialisasi jelas, gunakan `Math.addExact` / `Math.multiplyExact` untuk menangkap overflow, dan selalu inisialisasi `BigDecimal` dari `String` lengkap dengan `RoundingMode`.
- Untuk membaca masukan `Scanner` secara aman, selalu pakai `nextLine()` lalu parsing eksplisit, dan gunakan `Locale.of("id", "ID")` saat memformat slip angka agar hasilnya seragam di semua OS.

---

## Referensi resmi

- [Oracle Java Documentation — Primitive Data Types](https://docs.oracle.com/javase/tutorial/java/nutsandbolts/datatypes.html)
- [Oracle Java 25 API — `java.math.BigDecimal`](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/math/BigDecimal.html)
- [Oracle Java 25 API — `java.util.Locale`](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Locale.html)
- [OpenJDK — JEP 286: Local-Variable Type Inference (`var`)](https://openjdk.org/jeps/286)
- [OpenJDK — JEP 378: Text Blocks](https://openjdk.org/jeps/378)

---

← [01 · Persiapan & program pertama](../01-persiapan-dan-program-pertama/README.md) · [Bagian I](../README.md) · [Silabus](../../../SILABUS.md) · [03 · Control flow](../03-control-flow/README.md) →
