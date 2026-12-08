<!-- status:draft -->

# Modul 11 · Functional programming & immutability

> **Track:** Spring Boot (Java) · **Bagian I:** Bahasa dari nol (Java) · **Level:** Pemula · **Estimasi:** ±5 jam

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Memodelkan perilaku fungsi sebagai argumen menggunakan `@FunctionalInterface` kustom serta interface standar `java.util.function` (`Function`, `Predicate`, `Supplier`, `Consumer`) dan ekspresi [lambda](../../../05-lampiran/glosarium.md#lambda).
2. Menerapkan empat bentuk [method reference](../../../05-lampiran/glosarium.md#method-reference) (`::`) secara tepat untuk menggantikan lambda pembungkus yang redundan dan membuat pipeline stream makin jernih dibaca.
3. Mengolah data domain transaksi **Bank Rekaan Nusantara** memakai [Stream API](../../../05-lampiran/glosarium.md#stream-api) (`filter`, `map`, `reduce` dengan `BigDecimal` berpresisi penuh, serta `Collectors.groupingBy` dan `Collectors.reducing`).
4. Membuktikan sifat [lazy evaluation](../../../05-lampiran/glosarium.md#lazy-evaluation) serta short-circuiting pada operasi stream, termasuk memanfaatkan fitur standar JDK 25 **[Stream Gatherers](../../../05-lampiran/glosarium.md#stream-gatherers)** (`Gatherers.windowFixed` dan `Gatherers.scan`) untuk windowing dan saldo berjalan tanpa materialisasi paksa.
5. Menjamin [immutability](../../../05-lampiran/glosarium.md#immutability) sejati pada `record` Java dengan melakukan defensive copy `List.copyOf(...)` di dalam compact constructor agar mutasi koleksi pemanggil luar tidak membocorkan perubahan state internal.

---

## Konsep

Dalam arsitektur perbankan **Bank Rekaan Nusantara**, pemrosesan buku besar transaksi harian melibatkan ratusan ribu baris mutasi nasabah: menyaring transaksi bernilai di atas batas pelaporan, mengelompokkan total kliring per jenis transaksi ke laporan akhir hari, menghitung saldo berjalan dari satu setoran ke setoran berikutnya, sekaligus memastikan daftar tag nasabah yang dibaca thread pelaporan tidak pernah ikut berubah ketika modul lain memodifikasi list asalnya.

Sebelum Java 8, alur semacam ini ditulis lewat loop `for` panjang yang mencampur logika iterasi, filter, pengelompokan, dan mutasi akumulator dalam satu blok kode besar. Kini di Java 25, kombinasi lambda, method reference, Stream API, **Stream Gatherers (JEP 485)**, dan immutable `record` membuat transformasi data bersifat deklaratif, mudah dibaca per tahap, serta bebas efek samping tersembunyi.

```
Transformasi data deklaratif & immutable di Bank Rekaan Nusantara (Java 25)
   │
   ├──► Sumber data immutable (record RingkasanNasabah + List.copyOf di compact constructor)
   │       └─► Modifikasi daftar asal pemanggil tidak pernah menembus state dalam record
   │
   ├──► Perilaku ringkas (@FunctionalInterface + Lambda + Method Reference '::')
   │       └─► BigDecimal::add, MutasiBank::nominal, String::toUpperCase, ArrayList::new
   │
   └──► Pipeline Stream API (Lazy Evaluation)
           ├─► Operasi intermediate malas: filter, map, peek, gather(Gatherers.windowFixed/scan)
           └─► Operasi terminal memicu eksekusi: findFirst (short-circuit), reduce, collect, toList
```

### 1. Lambda dan Functional Interface (`java.util.function`)

Di Java, sebuah ekspresi lambda tidak berdiri di ruang hampa tanpa tipe; ia selalu mengimplementasikan satu **functional interface**—yakni interface yang memiliki **tepat satu method abstrak** (Single Abstract Method / SAM). Menambahkan anotasi `@FunctionalInterface` membuat compiler `javac` langsung menolak jika di kemudian hari ada anggota tim yang tidak sengaja menambah method abstrak kedua ke kontrak tersebut.

Package `java.util.function` menyediakan empat blok bangunan utama yang hampir selalu mencukupi tanpa perlu mendefinisikan interface baru untuk kasus umum:

| Interface Standar | Signature Method | Peran & Contoh Penggunaan di Perbankan |
| :--- | :--- | :--- |
| **`Function<T, R>`** | `R apply(T t)` | Mengubah masukan ke keluaran bertipe lain (`String::toUpperCase`, konversi DTO) |
| **`Predicate<T>`** | `boolean test(T t)` | Menguji syarat boolean untuk penyaringan `.filter(...)` (`nominal > 100_000`) |
| **`Supplier<T>`** | `T get()` | Menghasilkan nilai tanpa argumen, dipakai `Optional.orElseGet(...)`, factory `ArrayList::new`, atau `Gatherers.scan(...)` |
| **`Consumer<T>`** | `void accept(T t)` | Mengonsumsi elemen tanpa nilai balik, seperti pencatatan log audit atau `.forEach(...)` |

Ingat pula batasan penting lambda Java terhadap variabel lokal luar: variabel lokal yang direferensikan oleh ekspresi lambda harus bersifat **`final` atau effectively final** (nilainya tidak pernah diubah ulang setelah inisialisasi). Untuk counter atau akumulator aman di luar stream, lebih baik gunakan operator reduksi murni `.reduce(...)` atau `Collectors` daripada mengakumulasi lewat variabel luar!

### 2. Method Reference (`::`)

Ketika sebuah ekspresi lambda hanya meneruskan seluruh argumennya memanggil satu method yang sudah ada (seperti `m -> m.nominal()` atau `(a, b) -> a.add(b)`), Java menyediakan sintaks **[method reference](../../../05-lampiran/glosarium.md#method-reference)** dengan operator `::`:

1. **Static method (`Kelas::namaMethod`)**: contohnya `BigDecimal::valueOf` atau `Objects::nonNull`.
2. **Instance method dari instance tertentu (`objek::namaMethod`)**: contohnya `auditBuffer::add` yang memanggil `.add(...)` langsung ke list spesifik `auditBuffer`.
3. **Instance method dari parameter tipe bebas (`Kelas::namaMethod`)**: contohnya `MutasiBank::nominal` atau `BigDecimal::add` atau `String::toUpperCase`. Di sini objek pertama dalam pemanggilan berfungsi sebagai penerima (receiver), misalnya `(a, b) -> a.add(b)` menjadi `BigDecimal::add`.
4. **Constructor reference (`Kelas::new`)**: contohnya `ArrayList::new` untuk memenuhi kontrak `Supplier<List<String>>`.

### 3. Stream API: `filter`, `map`, `reduce`, dan `Collectors`

**[Stream API](../../../05-lampiran/glosarium.md#stream-api)** (`java.util.stream.Stream<T>`) bukan struktur data penyimpan elemen, melainkan jalur pipa (pipeline) pemrosesan yang terhubung ke sumber koleksi (`daftarMutasi.stream()`), mentransformasi elemen tanpa memodifikasi list sumbernya, lalu menghasilkan nilai akhir via operasi terminal.

- **`filter(Predicate)` & `map(Function)`**: Menyaring elemen yang memenuhi kondisi dan memproyeksikannya ke bentuk baru (misalnya mengambil nilai `BigDecimal` saja lewat `.map(MutasiBank::nominal)`). Bila tiap elemen ternyata mengandung koleksi bersarang lagi—misalnya satu `Nasabah` memegang `List<MutasiBank>`—gunakan **`.flatMap(n -> n.mutasi().stream())`** untuk meratakan semuanya menjadi satu aliran `Stream<MutasiBank>` tunggal sebelum dilakukan reduksi.
- **`reduce(identity, accumulator)`**: Melipat seluruh elemen menjadi satu nilai tunggal secara immutable, misalnya `reduce(BigDecimal.ZERO, BigDecimal::add)`. Perhatikan elemen identitas wajib aman bila stream kosong (untuk penjumlahan selalu `BigDecimal.ZERO` dari konstanta pasti, bukan floating-point!).
- **`collect(Collectors.groupingBy(...))`**: Untuk mengelompokkan mutasi per kategori (`KLIRING`, `SETORAN`, `BIAYA`) langsung sambil menjumlahkan total `BigDecimal` tiap kelompoknya dengan `Collectors.reducing(BigDecimal.ZERO, MutasiBank::nominal, BigDecimal::add)` dalam `TreeMap` berurutan abjad.

Tiga collector lain yang sering dipakai dalam layanan Spring Boot adalah:

1. **`Collectors.toMap(keyMapper, valueMapper, mergeFunction)`**: Wajib menyertakan argumen ketiga `mergeFunction` seperti `(lama, baru) -> lama.add(baru)` apabila ada kemungkinan dua transaksi memiliki key yang sama! Tanpa argumen ketiga tersebut, `Collectors.toMap` otomatis melempar `IllegalStateException: Duplicate key` saat runtime begitu ada dua transaksi pada cabang atau kategori yang sama.
2. **`Collectors.partitioningBy(Predicate)`**: Bentuk khusus `groupingBy` yang membagi seluruh stream menjadi tepat dua kelompok boolean (`true` dan `false`), misalnya memisahkan transaksi valid dan transaksi di atas batas pelaporan OJK dalam satu kali lintasan stream.
3. **`Stream.toList()` versus `Collectors.toList()`**: Sejak Java 16+, memanggil `.toList()` langsung pada stream menghasilkan unmodifiable list ringan berkinerja tinggi dan bebas mutasi. Sebaliknya, `Collectors.toList()` tidak menjamin tipe list yang dihasilkan bersifat immutable dan masih umum mengembalikan `ArrayList` mutable. Pilih `.toList()` kecuali Anda memang secara spesifik membutuhkan `ArrayList` mutable via `Collectors.toCollection(ArrayList::new)`.
4. **Menjembatani `Optional<T>` dengan Stream (`Optional::stream`)**: Saat memproses daftar kode nasabah melalui `daftarKode.stream().map(layanan::cariNama)` yang menghasilkan `Stream<Optional<String>>`, jangan menulis `.filter(Optional::isPresent).map(Optional::get)`. Sejak Java 9+, cukup sambungkan **`.flatMap(Optional::stream)`**—otomatis membuang `Optional.empty()` dan membuka `Optional` yang berisi nilai menjadi `Stream<String>` bersih dalam satu langkah!
5. **`Collectors.teeing(...)` untuk agregasi ganda dalam satu lintasan**: Ketika laporan **Bank Rekaan Nusantara** memerlukan total nominal sekaligus jumlah transaksi dari stream yang sama tanpa membuat dua stream terpisah, `Collectors.teeing(collector1, collector2, combiner)` meneruskan setiap elemen ke dua collector sekaligus lalu menggabungkan hasilnya ke satu record ringkasan dalam tepat satu kali iterasi.

### 4. Lazy Evaluation, Short-Circuiting, dan Stream Gatherers (JDK 25)

Sama seperti deferred execution pada LINQ di C#, seluruh operasi intermediate pada Stream API (`filter`, `map`, `peek`, `sorted`, `gather`) bekerja secara **[lazy evaluation](../../../05-lampiran/glosarium.md#lazy-evaluation)** (**malas**): memanggilnya belum memproses satu pun elemen! Pemrosesan baru dimulai saat operasi **terminal** (`findFirst`, `toList`, `reduce`, `collect`) dipanggil, dan stream mengalirkan setiap elemen **satu per satu secara vertikal** melalui seluruh tahap daripada membuat array salinan per langkah.

Keuntungan terbesar model aliran vertikal ini adalah **short-circuiting**: apabila Anda memanggil `.peek(...).filter(...).findFirst()`, begitu elemen pertama (`TRX-1`) memenuhi filter, seluruh sisa daftar langsung berhenti diproses dan `peek` hanya terpanggil satu kali (`sesudah=1`), hemat CPU dan memori!

Selain operasi bawaan klasik, sejak JDK 24–25 (JEP 485) kini tersedia **[Stream Gatherers](../../../05-lampiran/glosarium.md#stream-gatherers)** melalui method `.gather(Gatherer<T, A, R>)` serta kelas pabrik standar `java.util.stream.Gatherers`. Dulu sebelum Gatherers ada, melakukan operasi stateful di tengah stream seperti membagi aliran menjadi batch berukur tetap (fixed windowing) atau menghitung saldo berjalan (running scan) sangat sulit dilakukan tanpa mengonversi stream ke list lebih dulu lalu menulis loop indeks manual. Di Java 25, keduanya menjadi satu baris deklaratif:

- **`Gatherers.windowFixed(2)`**: Mengelompokkan elemen stream yang masuk per jendela berukuran tetap (`[[TRX-1, TRX-2], [TRX-3, TRX-4]]`) secara lazy! Sangat praktis untuk membagi ribuan baris rekonsiliasi ke batch bulk-insert database.
- **`Gatherers.scan(() -> BigDecimal.ZERO, BigDecimal::add)`**: Memancarkan hasil akumulasi antara (prefix sum / running balance) pada setiap elemen yang lewat, persis seperti kolom mutasi saldo di rekening koran nasabah!
- Fitur lain di `Gatherers`: `windowSliding(n)` untuk moving average bertumpuk, `fold(...)` untuk reduksi many-to-one sebagai tahap intermediate, dan `mapConcurrent(...)` untuk pemrosesan konkeren terbatas berbasis virtual threads.

### 5. Immutability dengan Java `record` dan `List.copyOf(...)`

Banyak developer Java mengira cukup membuat `record RingkasanNasabah(String nomor, List<String> tag) {}` maka datanya sudah 100% immutable karena field `record` bersifat `private final`. **Waspadalah!** Field `tag` memang tidak bisa diganti referensinya, tetapi jika pemanggil menyerahkan `ArrayList` yang masih dipegang referensinya di luar lalu memanggil `tagMutable.add("MANIPULASI_LUAR")`, isi di dalam `ringkasan.tag()` ikut berubah!

Cara standar memagari immutability sejati pada `record` Java adalah menulis **compact constructor** yang memanggil **`List.copyOf(tag)`** (dan untuk Map/Set gunakan `Map.copyOf` / `Set.copyOf`). Sejak Java 10+, `List.copyOf(...)` otomatis memeriksa apakah koleksi sumber sudah merupakan immutable list unmodifiable—jika belum, ia membuat salinan tertutup rapat yang menolak `.add()` maupun elemen `null`, sedangkan jika sudah immutable ia langsung mengembalikannya tanpa alokasi salinan ganda!

Perhatikan perbedaan kritis antara **`Collections.unmodifiableList(sumber)`** dengan **`List.copyOf(sumber)`**:
- `Collections.unmodifiableList(listAsal)` hanyalah **pembungkus tampilan baca (view)** yang masih memegang referensi langsung ke `listAsal`! Apabila caller di luar record tetap menyimpan variabel `listAsal` dan memanggil `listAsal.add("DISUSUPKAN")`, isi view di dalam record ikut berubah secara diam-diam.
- `List.copyOf(listAsal)` benar-benar **memutuskan ketergantungan ke `listAsal`** dengan membuat salinan defensif baru apabila koleksi sumber masih bisa dimodifikasi—serta secara tegas menolak elemen `null` sejak awal konstruksi sehingga tidak pernah menimbulkan `NullPointerException` mendadak di kemudian hari saat stream memprosesnya.
- Selain melindungi field koleksi di dalam record, Anda juga bisa mengombinasikan `record` bersama method pembantu seperti `RingkasanNasabah denganTagTambahan(String tagBaru)` yang menggabungkan `Stream.concat(tag.stream(), Stream.of(tagBaru)).toList()` guna meniru pola pembaruan non-destruktif mirip ekspresi `with` di C#.

> [!IMPORTANT]
> **Di production:** Satu `Stream` Java hanya bisa **dikonsumsi tepat satu kali**! Mencoba memanggil `.count()` lalu memanggil `.toList()` pada variabel `Stream` yang sama akan langsung melempar `IllegalStateException: stream has already been operated upon or closed`. Bila sumber harus dikonsumsi berkali-kali, materialisasikan ke `List` immutable via `.toList()` terlebih dahulu, atau panggil ulang `.stream()` dari koleksi sumber.

> [!WARNING]
> **Jebakan:** Hindari memakai `.parallelStream()` secara sembarangan di endpoint servlet atau layanan IO database Spring Boot! Secara default `.parallelStream()` berbagi `ForkJoinPool.commonPool()` berskala jumlah core CPU; jika satu task di dalamnya melakukan panggilan JDBC atau HTTP blocking, ia berisiko melumpuhkan seluruh thread worker pool paralel di JVM secara global. Untuk konkurensi tugas I/O di JDK 25, pilih Virtual Threads atau executor terisolasi.

> [!NOTE]
> **Yang baru di versi berikutnya:** **JEP 485 (Stream Gatherers)** resmi berstatus final dan stabil di Java 24 dan Java 25 tanpa memerlukan flag `--enable-preview` lagi, melengkapi `Stream.toList()` (Java 16+) serta `SequencedCollection` (`getFirst()`, `getLast()`) di Java 21+. Pada Spring Boot 4 / Spring Data modern, kombinasi `Gatherers.windowFixed` bersama hasil query stream memudahkan chunking batch update database tanpa menahan ribuan entitas di memori heap sekaligus.

---

## Praktik

Pada latihan utama ini kita membangun modul pemrosesan transaksi fungsional `FungsionalStreamBank.java` milik **Bank Rekaan Nusantara** pada direktori `02-spring-boot/bagian-1-bahasa-java/11-functional-programming-dan-immutability/kode/src/com/example/belajar/fungsional/` di atas JDK 25 murni tanpa dependency luar.

```java
// File: src/com/example/belajar/fungsional/FungsionalStreamBank.java
package com.example.belajar.fungsional;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Consumer;
import java.util.function.Function;
import java.util.function.Predicate;
import java.util.function.Supplier;
import java.util.stream.Collectors;
import java.util.stream.Gatherers;
import java.util.stream.Stream;

public final class FungsionalStreamBank {

    @FunctionalInterface
    public interface KalkulatorBiaya {
        BigDecimal hitung(BigDecimal nominal);
    }

    public record MutasiBank(String id, String kategori, BigDecimal nominal) {}

    // Record immutable dengan defensive copy List.copyOf di compact constructor
    public record RingkasanNasabah(String nomor, List<String> tag) {
        public RingkasanNasabah {
            tag = List.copyOf(tag);
        }
    }

    private FungsionalStreamBank() {}

    public static void main(String[] args) {
        System.out.println("=== Bank Rekaan Nusantara — Functional & Stream Gatherers Java ===");

        // 1. Functional interface, Lambda, dan Method Reference
        KalkulatorBiaya biayaRtgs = nominal -> nominal.compareTo(new BigDecimal("1000000.00")) >= 0
                ? new BigDecimal("25000.00")
                : new BigDecimal("6500.00");
        Function<String, String> normalisasi = String::toUpperCase;
        Supplier<List<String>> pabrikDaftar = ArrayList::new;
        Predicate<MutasiBank> nominalBesar = m -> m.nominal().compareTo(new BigDecimal("100000.00")) > 0;
        List<String> auditBuffer = pabrikDaftar.get();
        Consumer<String> catat = auditBuffer::add;

        BigDecimal fee = biayaRtgs.hitung(new BigDecimal("1500000.00"));
        catat.accept(normalisasi.apply("biaya_rtgs=" + fee.toPlainString()));
        System.out.printf("LambdaMethodRef: %s%n", auditBuffer.getFirst());

        // 2. Stream API: filter, map, reduce, & Collectors.groupingBy
        var daftarMutasi = List.of(
                new MutasiBank("TRX-1", "KLIRING", new BigDecimal("250000.00")),
                new MutasiBank("TRX-2", "BIAYA", new BigDecimal("6500.00")),
                new MutasiBank("TRX-3", "KLIRING", new BigDecimal("400000.00")),
                new MutasiBank("TRX-4", "SETORAN", new BigDecimal("900000.00"))
        );

        BigDecimal totalBesar = daftarMutasi.stream()
                .filter(nominalBesar)
                .map(MutasiBank::nominal)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        Map<String, BigDecimal> perKategori = daftarMutasi.stream()
                .collect(Collectors.groupingBy(
                        MutasiBank::kategori,
                        TreeMap::new,
                        Collectors.reducing(BigDecimal.ZERO, MutasiBank::nominal, BigDecimal::add)));

        System.out.printf(Locale.ROOT, "StreamReduce=%s | GroupingKliring=%s%n",
                totalBesar.toPlainString(), perKategori.get("KLIRING").toPlainString());

        // 3. Lazy evaluation + short-circuit + Stream Gatherers (JEP 485 — JDK 25)
        AtomicInteger intipCount = new AtomicInteger(0);
        Stream<String> streamMalas = daftarMutasi.stream()
                .peek(m -> intipCount.incrementAndGet())
                .filter(m -> m.kategori().equals("KLIRING"))
                .map(MutasiBank::id);

        int sebelumTerminal = intipCount.get();
        String pertama = streamMalas.findFirst().orElse("KOSONG");
        int sesudahShortCircuit = intipCount.get();

        // Stream Gatherers (windowFixed & scan saldo berjalan)
        List<List<String>> jendela = daftarMutasi.stream()
                .map(MutasiBank::id)
                .gather(Gatherers.windowFixed(2))
                .toList();

        List<BigDecimal> saldoBerjalan = daftarMutasi.stream()
                .map(MutasiBank::nominal)
                .gather(Gatherers.scan(() -> BigDecimal.ZERO, BigDecimal::add))
                .toList();

        System.out.printf("LazyShortCircuit: sebelum=%d | sesudah=%d (first=%s) | GatherersWindows=%d | SaldoAkhir=%s%n",
                sebelumTerminal, sesudahShortCircuit, pertama, jendela.size(), saldoBerjalan.getLast().toPlainString());

        // 4. Record immutability proof via List.copyOf
        var tagMutable = new ArrayList<>(List.of("PRIORITAS"));
        var ringkasan = new RingkasanNasabah("NSB-01", tagMutable);
        tagMutable.add("MANIPULASI_LUAR");
        boolean kebalMutasi = ringkasan.tag().size() == 1;
        System.out.printf("RecordImmutable: tag=%s | kebalMutasiLuar=%b%n", ringkasan.tag(), kebalMutasi);
    }
}
```

Jalankan verifikasi lengkap dengan JDK 25 menggunakan `pwsh -NoProfile -File .\kode\uji.ps1`. Output standar yang dihasilkan `FungsionalStreamBank`:

```text
=== Bank Rekaan Nusantara — Functional & Stream Gatherers Java ===
LambdaMethodRef: BIAYA_RTGS=25000.00
StreamReduce=1550000.00 | GroupingKliring=650000.00
LazyShortCircuit: sebelum=0 | sesudah=1 (first=TRX-1) | GatherersWindows=2 | SaldoAkhir=1556500.00
RecordImmutable: tag=[PRIORITAS] | kebalMutasiLuar=true
```

Amati pembuktian nyata yang tercetak pada baris ketiga dan keempat:
1. `sebelum=0` membuktikan definisi `.peek(...).filter(...).map(...)` benar-benar malas hingga `findFirst()` memanggil elemen pertama `TRX-1` dan langsung berhenti (`sesudah=1`, sehingga `TRX-2`, `TRX-3`, dan `TRX-4` tidak tersentuh sama sekali).
2. `Gatherers.windowFixed(2)` membagi 4 mutasi ke dalam 2 jendela batch tanpa loop indeks manual, sedangkan `Gatherers.scan(...)` menghitung saldo kumulatif akhir `1556500.00` (yaitu total keempat mutasi termasuk biaya `6500.00`).
3. Pada baris terakhir, sekalipun pemanggil menambahkan `"MANIPULASI_LUAR"` ke `tagMutable`, compact constructor `List.copyOf` menjaga `ringkasan.tag()` tetap berisi satu tag `[PRIORITAS]` (`kebalMutasiLuar=true`).

---

## Konvensi & best practice production

1. **Pertahankan operasi `Stream` agar murni (stateless & non-interfering)**: dilarang keras memodifikasi koleksi sumber atau menulis ke field instance/array luar dari dalam lambda `.map(...)` maupun `.forEach(...)`. Gunakan `.toList()` atau `.collect(...)` untuk membangun struktur hasil baru.
2. **Utamakan method reference (`MutasiBank::nominal`) ketika lambda hanya meneruskan argumen tanpa logika tambahan**, namun tetap pakai lambda ekspresif jika ada lebih dari satu langkah kecil agar niat kode cepat dipahami pembaca.
3. **Selalu tambahkan defensive copy (`List.copyOf`, `Set.copyOf`, `Map.copyOf`) di dalam compact constructor `record`** setiap kali `record` menerima koleksi dari luar.
4. **Manfaatkan `Gatherers.windowFixed(...)` atau `Gatherers.scan(...)` di Java 25** saat memproses batch bulk database atau akumulasi laporan berjalan alih-alih menulis loop berindeks rawan bug off-by-one.
5. **Gunakan `BigDecimal.ZERO` sebagai identitas awal `reduce(..., BigDecimal::add)` dan hindari `Collectors.summingDouble`** ketika mengagregasi uang di sistem finansial.
6. **Gunakan `flatMap(Optional::stream)` dan `Objects::nonNull` saat membersihkan stream dari nilai opsional atau null** sebelum melakukan pengelompokan dengan `Collectors.groupingBy` (ingat: `groupingBy` langsung melempar `NullPointerException` apabila fungsi classifier key mengembalikan `null`!).
7. **Waspadai pemakaian `record` berisi koleksi biasa sebagai kunci `HashMap` atau elemen `HashSet`.** Apabila field list di dalam record tidak dilindungi oleh `List.copyOf(...)` di compact constructor, modifikasi luar akan mengubah nilai `hashCode()` record sesudah dimasukkan ke `HashMap` dan membuat entri tersebut hilang permanen saat lookup!

---

## Kesalahan umum (anti-pattern)

### 1. Memodifikasi list luar di dalam `.forEach` alih-alih menggunakan `.toList()` atau `.collect()`

```java
// Pseudo-code (salah — melanggar prinsip non-interference & rawan race condition di parallel stream!)
List<String> hasil = new ArrayList<>();
daftarMutasi.stream()
    .filter(m -> m.nominal().compareTo(BigDecimal.ZERO) > 0)
    .forEach(m -> hasil.add(m.id()));
```

Mengisi `ArrayList` eksternal lewat `forEach` menghilangkan kejelasan niat kode serta meledakkan bug data hilang bila suatu saat stream diubah menjadi paralel. Ganti seketika menjadi `.map(MutasiBank::id).toList()`.

### 2. Menggunakan `peek()` untuk logika bisnis yang wajib berjalan

Method `.peek(...)` dirancang resmi oleh Javadoc hanya untuk debugging alur stream. Jika tidak ada operasi terminal atau jika optimasi stream seperti `.count()` pada sumber yang ukurannya sudah diketahui (SIZED, seperti `List.of(...).stream().peek(...).count()`) melewatkan elemen intermediate yang tidak mengubah ukuran, kode di dalam `peek()` **sama sekali tidak pernah dijalankan!**

### 3. Menggunakan ulang variabel `Stream` setelah operasi terminal

```java
// Pseudo-code (salah — baris kedua langsung melempar IllegalStateException!)
Stream<MutasiBank> s = daftarMutasi.stream().filter(nominalBesar);
long jumlah = s.count();
List<MutasiBank> isi = s.toList(); // Error: stream has already been operated upon or closed
```

Materialisasikan hasilnya lebih dulu dengan `.toList()` bila perlu menghitung jumlah sekaligus membaca seluruh isinya.

### 4. Mengira `record` melindungi koleksi mutable yang diteruskan lewat constructor

```java
// Pseudo-code (salah — mutasi luar ikut mengubah isi di dalam record!)
public record NasabahRapuh(String id, List<String> peran) {}
```

Tanpa compact constructor `peran = List.copyOf(peran);`, pemanggil dapat memanggil `listAsal.clear()` dan mengosongkan seluruh daftar peran di dalam `NasabahRapuh` setelah objek diciptakan!

### 5. Mengabaikan risiko `IllegalStateException: Duplicate key` pada `Collectors.toMap`

Saat mengubah `Stream<MutasiBank>` menjadi `Map<String, BigDecimal>` menggunakan `Collectors.toMap(MutasiBank::kategori, MutasiBank::nominal)`, kode tampak berjalan mulus di unit test kecil yang hanya memuat satu baris per kategori. Begitu data produksi memiliki dua baris `KLIRING`, aplikasi langsung crash! Selalu sertakan parameter ketiga merge function (`BigDecimal::add`) atau gunakan `Collectors.groupingBy(...)`. Untuk kebutuhan pembacaan lintas thread yang membutuhkan jaminan map keluaran sepenuhnya immutable sekaligus menolak nilai null secara konsisten, Anda juga dapat memakai `Collectors.toUnmodifiableMap(...)` (Java 10+) ataupun meneruskan `Collections.unmodifiableMap(...)` hanya jika memang diperlukan kompatibilitas key khusus.

### 6. Memilih `parallelStream()` tanpa mengukur biaya koordinasi dan thread pool

Mengubah `.stream()` menjadi `.parallelStream()` sering dianggap trik mempercepat aplikasi dengan satu kata kunci, padahal di balik layar ia membagi tugas ke `ForkJoinPool.commonPool()` bersama milik seluruh JVM. Pada koleksi kecil di bawah ribuan elemen atau ketika operasi di dalam lambda berisi panggilan I/O jaringan, biaya pemecahan tugas dan sinkronisasi antar-core justru membuat `parallelStream()` jauh lebih lambat daripada stream sekuensial biasa—dan berpotensi membuat layanan HTTP lain kehabisan thread pekerja paralel.

---

## Di dunia nyata

Dalam arsitektur **Spring Boot 4 / JDK 25** milik **Bank Rekaan Nusantara**, pemrograman fungsional dan Stream API dipakai di titik-titik berikut:

1. **Pelaporan Akhir Hari & Batch Kliring**: Service rekonsiliasi membaca stream mutasi nasabah per jendela 500 baris menggunakan `Gatherers.windowFixed(500)` untuk dikirim sebagai batch SQL ke PostgreSQL tanpa memicu lonjakan heap dari jutaan entitas yang dimuat sekaligus, serta menghitung saldo akhir buku harian memakai `reduce(BigDecimal.ZERO, BigDecimal::add)`.
2. **Transformasi Entity ke Immutable Response DTO**: Di layer service Spring, method memetakan `List<RekeningEntity>` menjadi `List<RekeningDto>` (berbentuk `record` immutable ber-`List.copyOf`) lewat satu alur `.stream().map(mapper::keDto).toList()` sehingga tidak pernah ada mutasi tak sengaja oleh serializer Jackson maupun interceptor respons.
3. **Konfigurasi Strategy Ringan via `Map<JenisBiaya, KalkulatorBiaya>`**: Alih-alih blok `if/else` berulang untuk menentukan perhitungan biaya admin transfer BI-FAST, RTGS, dan SKNBI, tabel lookup map memetakan jenis transaksi ke method reference atau ekspresi lambda murni `KalkulatorBiaya` yang mudah diuji dengan JUnit 5 tanpa perlu menyalakan Spring context penuh.
4. **Streaming Query Database (`Stream<RekeningEntity>` + `try-with-resources`)**: Ketika Spring Data JPA mengembalikan `Stream<MutasiEntity>` untuk mengekspor puluhan ribu baris laporan mutasi ke CSV atau melakukan pemrosesan batch, `Stream` tersebut mengikat cursor koneksi database di bawah kapnya (mengimplementasikan `AutoCloseable`). Wajib bungkus konsumsinya di dalam `@Transactional(readOnly = true)` dan blok `try (Stream<MutasiEntity> s = repo.streamLaporan())` sambil tetap membiarkan `.gather(Gatherers.windowFixed(500))` memotong arus cursor tanpa memicu out-of-memory heap.

```
Sumber Koleksi / Stream JPA (try-with-resources + @Transactional readOnly)
  └─► Operasi Malas: .filter(...) -> .map(...) -> .gather(Gatherers.windowFixed / scan)
        └─► Operasi Terminal Tunggal (.toList / .reduce / .collect(groupingBy))
              └─► Output Record Immutable ber-List.copyOf() aman lintas lapisan
```

Dengan kombinasi fungsional dan immutability ini, seluruh tim developer **Bank Rekaan Nusantara** menikmati kode pengolahan data yang jauh lebih ringkas daripada loop bersarang imperatif, sementara jaminan type-safety dan perlindungan mutasi tetap utuh mulai dari repositori JDBC/JPA sampai ke lapisan controller HTTP.

---

## Latihan

Kerjakan keempat latihan di bawah ini untuk memantapkan keahlian functional programming JDK 25 pada skenario **Bank Rekaan Nusantara**, lalu jalankan verifikasi otomatis memakai `pwsh -NoProfile -File .\kode\uji.ps1`.

1. **Latihan 1 · Functional Interface, Lambda, dan Method Reference (`LambdaMethodRefDemo.java`)**: Buat file single-file `solusi/latihan-1/LambdaMethodRefDemo.java` yang merangkai `Function<String, String>` (`String::trim`) `.andThen(BigDecimal::new)`, menyaring nilai minimal `100000.00`, menambahkan biaya tetap `2500.00` lewat custom `@FunctionalInterface TransformasiSaldo`, lalu menjumlahkan memakai `reduce(BigDecimal.ZERO, BigDecimal::add)`.
   *Kriteria selesai:* Dijalankan lewat `java .\solusi\latihan-1\LambdaMethodRefDemo.java` mencetak tepat `TOTAL_TRANSFORMASI=355000.00`. Pembanding: [Latihan 1](./solusi/latihan-1/LambdaMethodRefDemo.java).

2. **Latihan 2 · Pengelompokan Stream `Collectors.groupingBy` (`StreamCollectorsLaporan`)**: Buat class `com.example.belajar.fungsional.latihan2.StreamCollectorsLaporan` yang mengelompokkan daftar `Transaksi(cabang, jumlah)` ke `TreeMap<String, BigDecimal>` menggunakan `Collectors.groupingBy` dan `Collectors.reducing`.
   *Kriteria selesai:* Output mencetak tepat `BANDUNG=150000.00 | JAKARTA=500000.00`. Pembanding: [Latihan 2](./solusi/latihan-2/src/com/example/belajar/fungsional/latihan2/StreamCollectorsLaporan.java).

3. **Latihan 3 · Bukti Lazy Short-Circuit & JDK 25 `Gatherers` (`LazyDanGatherersDemo`)**: Buat class `com.example.belajar.fungsional.latihan3.LazyDanGatherersDemo` dengan counter `AtomicInteger` di dalam `peek` untuk membuktikan `findFirst()` berhenti di indeks ke-2, lalu bagi 5 elemen string menggunakan `Gatherers.windowFixed(2)` dan akumulasikan nilai dengan `Gatherers.scan`.
   *Kriteria selesai:* Output mencetak tepat `Lazy=0->2 (temu=20) | Windows=3 | ScanLast=175`. Pembanding: [Latihan 3](./solusi/latihan-3/src/com/example/belajar/fungsional/latihan3/LazyDanGatherersDemo.java).

4. **Latihan 4 · Aplikasi CLI Rekap Mutasi Stream (`RekapMutasiCli`)**: Buat aplikasi CLI `com.example.belajar.fungsional.latihan4.RekapMutasiCli` yang membaca argumen `<jenisMutasi>`, memfilter dan menjumlahkan total `BigDecimal` mutasi dengan Stream API, mencetak `REKAP_OK jumlah=... total=...` (exit `0`), atau menulis error ke `System.err` dan keluar dengan kode `2` jika tidak ada kecocokan.
   *Kriteria selesai:* Argumen `KLIRING` mencetak `REKAP_OK jumlah=2 total=750000.00` (exit code `0`), dan `TIDAK_ADA` keluar dengan exit code `2`. Pembanding: [Latihan 4](./solusi/latihan-4/src/com/example/belajar/fungsional/latihan4/RekapMutasiCli.java).

---

## Ringkasan

- Gunakan `@FunctionalInterface`, interface standar `java.util.function` (`Function`, `Predicate`, `Supplier`, `Consumer`), [lambda](../../../05-lampiran/glosarium.md#lambda), dan [method reference](../../../05-lampiran/glosarium.md#method-reference) (`::`) agar kode transformasi ringkas serta terhindar dari duplikasi loop.
- Bangun alur transformasi tanpa efek samping memakai [Stream API](../../../05-lampiran/glosarium.md#stream-api) (`filter`, `map`, `reduce`, `Collectors.groupingBy`), sambil mengingat aturan bahwa satu `Stream` hanya boleh dikonsumsi sekali.
- Manfaatkan sifat [lazy evaluation](../../../05-lampiran/glosarium.md#lazy-evaluation) untuk efisiensi short-circuiting serta fitur JDK 25 **[Stream Gatherers](../../../05-lampiran/glosarium.md#stream-gatherers)** (`Gatherers.windowFixed`, `Gatherers.scan`) untuk memproses batch maupun akumulasi berjalan.
- Lindungi [immutability](../../../05-lampiran/glosarium.md#immutability) `record` dari mutasi luar dengan menyalin koleksi melalui `List.copyOf(...)` di dalam compact constructor.
- Pastikan pula `Stream` hanya dikonsumsi tepat satu kali pada titik terminal (`toList`, `collect`, `reduce`) serta dibungkus `try-with-resources` bersama `@Transactional(readOnly = true)` ketika mengalirkan data cursor database Spring Data JPA.

---

## Referensi resmi

- [Java Tutorials (Dev.java) — Lambda Expressions & Method References](https://dev.java/learn/lambdas/)
- [Java SE 25 Documentation — `java.util.stream` & `Collectors`](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/stream/package-summary.html)
- [Java SE 25 Documentation — `Gatherers` (JEP 485)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/stream/Gatherers.html)
- [Java SE 25 Documentation — Record Classes & Compact Constructors](https://dev.java/learn/records/)
- [Java SE 25 Documentation — Unmodifiable Collections (`List.copyOf`)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/List.html#copyOf(java.util.Collection))

---

← [10 · Generics & null safety](../10-generics-dan-null-safety/README.md) · [Bagian I](../README.md) · [Silabus](../../../SILABUS.md) · [12 · Pattern matching & fitur modern](../12-pattern-matching-dan-fitur-modern/README.md) →
