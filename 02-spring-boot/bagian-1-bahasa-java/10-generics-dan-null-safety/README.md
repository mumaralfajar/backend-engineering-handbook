<!-- status:draft -->

# Modul 10 · Generics & null safety

> **Track:** Spring Boot (Java) · **Bagian I:** Bahasa dari nol (Java) · **Level:** Pemula · **Estimasi:** ±5 jam

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Merancang class dan method [generic](../../../05-lampiran/glosarium.md#generic) (`KotakRespon<T>`, `<T extends Comparable<T>>`) di Java 25 untuk menghindari cast manual berbahaya sekaligus memusatkan logika utilitas perbankan.
2. Menerapkan bounded type parameter (`extends`) dan [wildcard](../../../05-lampiran/glosarium.md#wildcard) `? extends` / `? super` mengikuti aturan **PECS** (Producer Extends, Consumer Super) saat membaca maupun mengisi koleksi bertipe anak-induk.
3. Menjelaskan mekanisme [type erasure](../../../05-lampiran/glosarium.md#type-erasure) di JVM beserta implikasinya (`List<String>.class == List<Integer>.class`), serta mengatasinya dengan token `Class<T>` atau pabrik `Supplier<T>`.
4. Mendiagnosis penyebab [null pointer exception](../../../05-lampiran/glosarium.md#null-safety) melalui fitur **Helpful `NullPointerException`** di JDK 25 dan menerapkan pola pemrograman defensif `Objects.requireNonNull`.
5. Menggunakan container [Optional](../../../05-lampiran/glosarium.md#optional) (`orElseGet` lazy vs `orElse` eager) secara tepat untuk nilai balik query sekaligus mengenali anti-pattern ketika `Optional` tidak boleh dipakai (field entitas, parameter method, dan koleksi kosong).
6. Menerapkan spesifikasi [JSpecify](../../../05-lampiran/glosarium.md#jspecify) (`@NullMarked` dan `@Nullable` dari `org.jspecify.annotations`) sebagaimana standar resmi Spring Framework 7 dan Spring Boot 4 untuk menjaga keamanan null di seluruh lapisan layanan.

---

## Konsep

Bayangkan tim inti **Bank Rekaan Nusantara** membangun mesin agregasi portofolio nasabah serta endpoint pencarian profil nasabah prioritas. Dua persoalan klasik Java langsung muncul pada proyek skala menengah:

1. **Koleksi generik tidak sefleksibel pewarisan kelas biasa**: meskipun `AkunTabungan` mengimplementasikan `AkunDasar`, method bertanda tangan `hitungTotalSaldo(List<AkunDasar> sumber)` ternyata **ditolak oleh `javac`** apabila Anda menyerahkan `List<AkunTabungan>`! Tanpa memahami variance wildcard, developer pemula sering menyerah lalu menggantinya dengan raw type `List` tanpa parameter tipe yang menghilangkan seluruh proteksi compiler.
2. **Bom waktu `NullPointerException` (disebut "kesalahan bernilai satu miliar dolar")**: hampir setiap pemanggilan repository atau payload DTO mengandung nilai yang bisa absen. Sebagian programmer menutupinya dengan memeriksa `!= null` berlapis-lapis hingga logika bisnis tenggelam, sementara yang lain menyebarluaskan `Optional<T>` sampai ke field JPA entity atau membungkus `List` ke `Optional<List<T>>`.

Java 25 bersama standar baru JSpecify yang diadopsi **Spring Framework 7** menjawab kedua tantangan tersebut dengan sangat terstruktur: generics menjamin kontrak koleksi sedini kompilasi, sedangkan kombinasi `Optional<T>` di return type pencarian plus `@NullMarked`/`@Nullable` menjaga kontrak non-null antar-layer tanpa membanjiri kode dengan pemeriksaan manual berulang.

```
Perlindungan tipe & null di Spring Boot / Java 25 (Bank Rekaan Nusantara)
   │
   ├──► Polimorfisme koleksi yang kaku (List<Anak> != List<Induk>)
   │       └─► Wildcard PECS: ? extends T (baca/producer) | ? super T (tulis/consumer)
   │           └─► Batas JVM: Type Erasure di runtime -> gunakan Class<T> / Supplier<T>
   │
   └──► Nilai bisa kosong / tidak ditemukan
           ├─► Return pencarian tunggal opsional ─► Optional<T> (+ .orElseGet() lazy!)
           ├─► Return koleksi tanpa hasil        ─► List.of() kosong (JANGAN Optional<List>)
           └─► Kontrak seluruh service & DTO     ─► JSpecify (@NullMarked & @Nullable)
```

### 1. Generic Class, Generic Method, dan Bounded Type Parameter

Sebelum Java 5, `List` menyimpan semuanya sebagai `Object` dan memaksa pemanggil menulis `(AkunTabungan) daftar.get(0)`—yang baru meledak `ClassCastException` saat runtime jika ada yang menyelipkan `String`. Dengan **generics**, tipe elemen diikat sebagai parameter tipe (`<T>`) sehingga kesalahan tipe tertangkap saat `javac` dijalankan:

- **Generic class (`KotakRespon<T>`)**: tipe `T` menjadi bagian dari kelas pembungkus API agar pemanggil langsung mendapatkan `AkunTabungan` utuh lewat `respon.data()` tanpa casting.
- **Generic method dengan bounded type (`<T extends Comparable<T>> T cariNilaiTertinggi(List<T> daftar)`)**: tanda `T extends Comparable<T>` membatasi bahwa `T` tidak boleh sembarang kelas; hanya tipe yang mengimplementasikan `Comparable<T>` (seperti `BigDecimal`, `String`, atau entitas terurut) yang sah diproses oleh method tersebut. Di Java, kata kunci `extends` dipakai di dalam bound baik ketika batasnya berupa class maupun interface.

### 2. Wildcard dan Hukum PECS (Producer Extends, Consumer Super)

Mengapa `List<AkunTabungan>` bukan subtype dari `List<AkunDasar>`, meskipun `AkunTabungan` adalah anak dari `AkunDasar`? Di Java, generics bersifat **invariant**. Bayangkan apabila `List<AkunDasar> umum = daftarTabungan;` diizinkan: lewat variabel `umum`, kita bisa menuliskan `umum.add(new AkunGiro(...))` sehingga `daftarTabungan` tiba-tiba kemasukan `AkunGiro` yang jelas ilegal! (Uniknya, array Java `AkunDasar[] arr = new AkunTabungan[2];` dulu dibuat covariant pada Java 1.0 sebelum generics ada dan mengandalkan pemeriksaan `ArrayStoreException` saat runtime—itu alasan arsitektural mengapa `List<T>` lebih aman!).

Untuk memulihkan fleksibilitas subtyping koleksi secara aman saat compile time, kita memakai **[wildcard](../../../05-lampiran/glosarium.md#wildcard) `?`** mengikuti aturan emas dari Joshua Bloch dalam buku klasik Effective Java, yaitu **PECS**:

| Aturan PECS | Sintaks Java | Peran Koleksi di Method | Apa yang Boleh & Dilarang Compiler |
| :--- | :--- | :--- | :--- |
| **Producer Extends** ([covariance](../../../05-lampiran/glosarium.md#covariance)) | `List<? extends AkunDasar>` | Sumber **hanya dibaca** | Boleh memanggil `get()` sebagai `AkunDasar`; **DILARANG** memanggil `.add(...)` (kecuali `null`) |
| **Consumer Super** ([contravariance](../../../05-lampiran/glosarium.md#contravariance)) | `List<? super AkunTabungan>` | Wadah **hanya ditulisi** | Boleh memanggil `.add(new AkunTabungan(...))`; pembacaan `.get()` hanya bertipe `Object` |
| **Unbounded** | `List<?>` | Hanya perlu ukuran / hapus / cetak | Tidak bergantung jenis tipe (`list.size()`, `list.clear()`) |

Perhatikan mengapa aturan ini brilian pada `salinAkunTabunganKe(List<AkunTabungan> sumber, List<? super AkunTabungan> tujuan)`: tujuan boleh berupa `List<AkunTabungan>`, `List<AkunDasar>`, bahkan `List<Object>`, karena semua wadah induk tersebut aman menampung objek `AkunTabungan` yang dimasukkan! Contoh nyata lain langsung di library standar JDK? Lihat tanda tangan `Collections.copy(List<? super T> dest, List<? extends T> src)`—parameter `src` memproduksi elemen bertipe `T` (`extends`), sedangkan `dest` mengonsumsi elemen tersebut (`super`). Apabila suatu parameter koleksi harus **sekaligus dibaca dan ditulisi** isinya, jangan pakai wildcard; deklarasikan tipe invariant `List<T>`.

### 3. Type Erasure dan Cara Mengatasinya di Runtime

Di balik layar kompilasi JVM, agar bytecode Java 5+ tetap kompatibel mundur dengan library dan JVM generasi lama, compiler Java menerapkan **[type erasure](../../../05-lampiran/glosarium.md#type-erasure)**: semua argumen tipe `<T>` dihapus (diganti menjadi `Object` atau upper bound-nya seperti `Comparable`), serta disisipkan bytecode cast secara otomatis di titik pemanggilan.

Konsekuensi nyata dari type erasure wajib dipahami setiap programmer Java:

1. **Tidak ada perbedaan kelas di runtime**: `new ArrayList<String>().getClass() == new ArrayList<Integer>().getClass()` selalu bernilai **`true`** (keduanya `java.util.ArrayList`).
2. **Operasi yang dilarang di dalam body generik**: Anda tidak boleh menulis `new T()`, `new T[10]`, `obj instanceof List<String>`, ataupun menangkap `catch (GenericException<T> e)`.
3. **Solusi idiomatik**: Bila method atau factory butuh membuat instance bertipe `T` atau mengecek kelas runtime (seperti `ObjectMapper.readValue(json, AkunTabungan.class)` di Spring/Jackson), teruskan **type token `Class<T>`** atau pabrik fungsional **`Supplier<T>`** sebagai parameter argumen!

### 4. `null`, Helpful `NullPointerException`, dan Defensive Guards

Ketika referensi bernilai `null` diakses field atau dipanggil method-nya, JVM melempar `NullPointerException` (NPE). Dulu sebelum JDK 14, pesan NPE hanya menulis `java.lang.NullPointerException` dengan nomor baris saja—membuat developer bingung ekspresi berantai mana (`a.getB().getC().length()`) yang sebenarnya bernilai `null`!

Di Java 14 hingga Java 25, **Helpful `NullPointerException`** aktif bawaan di JVM. Saat `kontak.email().length()` gagal karena `email()` mengembalikan `null`, JVM memeriksa bytecode tepat pada instruksi gagal lalu merangkai pesan presisi seperti `Cannot invoke "String.length()" because the return value of "...KontakOpsional.email()" is null`. Meskipun sangat membantu diagnostik log, pencegahan terbaik tetap validasi dini di batas constructor atau service dengan `Objects.requireNonNull(data, "data wajib diisi")` sehingga kegagalan muncul cepat dengan pesan konteks jelas.

### 5. `Optional<T>`: Kekuatan `orElseGet` dan Batasan Penggunaannya

Kelas `java.util.Optional<T>` diperkenalkan sejak Java 8 untuk memodelkan hasil kembalian query yang sah bernilai kosong tanpa mengembalikan `null` telanjang. Namun `Optional` memiliki dua jebakan pemula paling sering terjadi di Spring Boot:

1. **Perangkap evaluasi eager `orElse(...)` vs lazy `orElseGet(...)`**:
   - Pada `layanan.cariNama("NSB-01").orElse(hitungCadangan())`, argumen di dalam kurung `orElse(...)` dievaluasi oleh Java **sebelum** method `orElse` dipanggil—artinya `hitungCadangan()` tetap dieksekusi meskipun `Optional` sebenarnya berisi nilai `"Rina Kusuma"`! Jika fallback-nya berupa query database atau HTTP call eksternal, beban server terbuang sia-sia pada setiap request sukses.
   - Sebaliknya, `orElseGet(() -> hitungCadangan())` hanya memanggil lambda `Supplier` ketika `Optional` benar-benar kosong (`isEmpty()`). Gunakan `orElse(...)` **hanya** untuk konstanta statis yang sudah ada di memori (misalnya `orElse("TAMU")`), dan selalu pakai `orElseGet(...)` untuk perhitungan atau I/O!
2. **Kapan JANGAN menggunakan `Optional<T>`**:
   - **Jangan dipakai sebagai tipe field class/entity/record**: `Optional` bukan `Serializable` dan menambah satu objek wrapper ekstra di heap. Untuk field opsional di record/entity atau JSON DTO, nyatakan dengan tipe biasa bertanda `@Nullable`.
   - **Jangan dipakai sebagai parameter method**: memaksa pemanggil menulis `cari(Optional.of("x"), Optional.empty())` terasa kikuk; pilih method overloading atau anotasi `@Nullable`.
   - **Jangan membungkus koleksi (`Optional<List<T>>`)**: dua tingkat ketiadaan (`empty` vs list kosong) membingungkan caller. Selalu kembalikan **`List.of()`** kosong langsung.

### 6. JSpecify (`@NullMarked` dan `@Nullable`) di Spring Framework 7

Selama bertahun-tahun ekosistem Java terpecah memakai banyak anotasi nullability tidak kompatibel (`javax.annotation.Nullable`, `org.jetbrains.annotations.Nullable`, `org.springframework.lang.Nullable`). Kini di generasi **Spring Framework 7 / Spring Boot 4**, seluruh framework resmi beralih ke standar tunggal **[JSpecify](../../../05-lampiran/glosarium.md#jspecify)** (`org.jspecify.annotations.*`) yang mengadopsi prinsip **non-null by default**:

- Letakkan `@NullMarked` pada `package-info.java` atau pada deklarasi class/interface layanan. Artinya, **seluruh** tipe parameter, field, dan return value di dalam cakupan tersebut dianggap wajib **non-null** oleh IDE (IntelliJ IDEA, VS Code) serta static analyzer build (NullAway / Error Prone) tanpa perlu menaburkan `@NonNull` berulang-ulang di setiap baris.
- Beri penanda **`@Nullable`** **hanya** pada kondisi khusus yang memang sah bernilai `null` (misalnya parameter query opsional `@Nullable String kodeNasabah` atau properti opsional record `@Nullable String email`).
- Berbeda dari anotasi non-standar lawas yang menempel di deklarasi method saja, `@Nullable` dari JSpecify menggunakan `@Target(ElementType.TYPE_USE)`. Artinya Anda juga dapat mengekspresikan perbedaan tajam antara `List<@Nullable String>` (daftar non-null yang elemennya boleh `null`) vs `@Nullable List<String>` (variabel daftar itu sendiri boleh `null`, sedangkan isinya selalu `String` non-null).

Dalam kode Spring Framework 7 / Spring Boot 4 di Maven/Gradle nyata, deklarasi paket dan service JSpecify terlihat sebagai berikut:

```java
// Contoh gaya JSpecify di Spring Framework 7 (membutuhkan dependency org.jspecify:jspecify)
import org.jspecify.annotations.NullMarked;
import org.jspecify.annotations.Nullable;

@NullMarked
public class LayananNasabahService {
    public String formatSapaan(String namaWajib, @Nullable String gelarOpsional) {
        return gelarOpsional != null ? gelarOpsional + " " + namaWajib : namaWajib;
    }
}
```

Ketika kontrak `@NullMarked` dikombinasikan bersama plugin build seperti NullAway di proyek Maven/Gradle perbankan, setiap percobaan memanggil `formatSapaan(null, "Ibu")` atau mengembalikan `null` dari method tanpa `@Nullable` langsung ditolak pada fase kompilasi Gradle/Maven—menjembatani kesenjangan tradisional Java yang sebelumnya tidak memiliki pembedaan tipe nullable di level bahasa seperti C# atau TypeScript.

> [!IMPORTANT]
> **Di production:** Gunakan `Optional<T>` khusus sebagai nilai balik pencarian atau query repository yang boleh kosong (`findByNomorRekening(...)`), dan kembalikan `List.of()` kosong bila hasil berupa koleksi. Terapkan `@NullMarked` pada level package `package-info.java` layanan Spring Boot 4 Anda supaya analyzer build CI langsung menandai setiap kembalian `null` tak disengaja sebelum kode di-merge.

> [!WARNING]
> **Jebakan:** Jangan pernah memanggil `.get()` langsung pada `Optional<T>` tanpa memeriksa `isPresent()` atau tanpa memakai `orElseThrow(...)`, `orElseGet(...)`, maupun `map(...)`! Memanggil `opt.get()` sembarangan hanya mengganti `NullPointerException` dengan `NoSuchElementException` tanpa perlindungan tambahan sama sekali.

> [!NOTE]
> **Yang baru di versi berikutnya:** Spring Framework 7.0 dan Spring Boot 4.0 memigrasikan seluruh API publik internalnya (`JdbcClient`, `RestClient`, `ResponseEntity`, hingga Spring Data) memakai anotasi `org.jspecify.annotations.@NullMarked` dan `@Nullable` (termasuk type-use nullability pada elemen generik seperti `List<@Nullable String>`), sembari mempertahankan dukungan Java 25 Helpful NPE serta pattern matching modern pada tipe generik `sealed interface`.

---

## Praktik

Pada latihan utama ini kita menyusun program Java 25 mandiri `GenerikDanNullBank.java` di direktori `02-spring-boot/bagian-1-bahasa-java/10-generics-dan-null-safety/kode/src/com/example/belajar/generik/` tanpa dependency JAR eksternal sehingga bisa langsung dikompilasi dan diuji dengan JDK 25 murni. Agar kontrak non-null dan opsional gaya JSpecify tetap terlihat nyata di kode standalone, kelas ini memakai anotasi penanda kontrak lokal `@NullMarkedKontrak` dan `@NullableKontrak` yang memodelkan semantik identik dengan JSpecify `org.jspecify.annotations.*`.

```java
// File: src/com/example/belajar/generik/GenerikDanNullBank.java
package com.example.belajar.generik;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Supplier;

public final class GenerikDanNullBank {

    // Penanda gaya JSpecify (di Spring Framework 7 / Spring Boot 4 gunakan org.jspecify.annotations.NullMarked & Nullable)
    @Target({ElementType.TYPE, ElementType.PACKAGE})
    @Retention(RetentionPolicy.RUNTIME)
    @interface NullMarkedKontrak {}

    @Target({ElementType.TYPE_USE, ElementType.PARAMETER, ElementType.METHOD})
    @Retention(RetentionPolicy.RUNTIME)
    @interface NullableKontrak {}

    public sealed interface AkunDasar permits AkunTabungan, AkunGiro {
        String nomor();
        BigDecimal saldo();
    }

    public record AkunTabungan(String nomor, BigDecimal saldo) implements AkunDasar {}
    public record AkunGiro(String nomor, BigDecimal saldo, BigDecimal plafon) implements AkunDasar {}
    public record KontakOpsional(String nomor, @NullableKontrak String email) {}

    // 1. Generic class dengan bounded type + method generic
    public static final class KotakRespon<T> {
        private final T data;
        private final String kodeStatus;

        public KotakRespon(T data, String kodeStatus) {
            this.data = Objects.requireNonNull(data, "data wajib diisi");
            this.kodeStatus = Objects.requireNonNull(kodeStatus, "kodeStatus wajib diisi");
        }

        public T data() {
            return data;
        }

        public String kodeStatus() {
            return kodeStatus;
        }
    }

    public static <T extends Comparable<T>> T cariNilaiTertinggi(List<T> daftar) {
        if (daftar.isEmpty()) {
            throw new IllegalArgumentException("Daftar tidak boleh kosong");
        }
        T maksimal = daftar.getFirst();
        for (int i = 1; i < daftar.size(); i++) {
            T kandidat = daftar.get(i);
            if (kandidat.compareTo(maksimal) > 0) {
                maksimal = kandidat;
            }
        }
        return maksimal;
    }

    // 2. PECS (Producer Extends, Consumer Super)
    // Sumber hanya dibaca (Producer) -> ? extends AkunDasar
    public static BigDecimal hitungTotalSaldo(List<? extends AkunDasar> sumberAkun) {
        BigDecimal total = BigDecimal.ZERO;
        for (AkunDasar akun : sumberAkun) {
            total = total.add(akun.saldo());
        }
        return total;
    }

    // Tujuan hanya ditulisi objek AkunTabungan (Consumer) -> ? super AkunTabungan
    public static void salinAkunTabunganKe(
            List<AkunTabungan> sumber,
            List<? super AkunTabungan> tujuan) {
        tujuan.addAll(sumber);
    }

    // 3. Mengatasi Type Erasure dengan Supplier<T> / Class<T> token
    public static <T> List<T> buatDaftarSampel(Supplier<T> pabrik, int jumlah) {
        List<T> hasil = new ArrayList<>(jumlah);
        for (int i = 0; i < jumlah; i++) {
            hasil.add(pabrik.get());
        }
        return hasil;
    }

    // 4. Layanan gaya @NullMarked (JSpecify): seluruh tipe non-null secara default kecuali bertanda @NullableKontrak
    @NullMarkedKontrak
    public static final class LayananNasabahNullSafe {
        private final Map<String, String> indeksNasabah = Map.of(
                "NSB-01", "Rina Kusuma",
                "NSB-02", "Bambang Wijaya"
        );

        public Optional<String> cariNama(@NullableKontrak String kodeNasabah) {
            if (kodeNasabah == null || kodeNasabah.isBlank()) {
                return Optional.empty();
            }
            return Optional.ofNullable(indeksNasabah.get(kodeNasabah.trim().toUpperCase(Locale.ROOT)));
        }

        // Kembalikan List.of() kosong alih-alih Optional<List<String>>!
        public List<String> cariTagAktif(@NullableKontrak String kodeNasabah) {
            if (kodeNasabah == null || !indeksNasabah.containsKey(kodeNasabah)) {
                return List.of();
            }
            return List.of("PRIORITAS", "KLIRING_CEPAT");
        }
    }

    private GenerikDanNullBank() {}

    public static void main(String[] args) {
        System.out.println("=== Bank Rekaan Nusantara — Generics & Null Safety Java ===");

        // 1. Generic class & bounded method
        var tab1 = new AkunTabungan("TAB-01", new BigDecimal("1250000.00"));
        var giro1 = new AkunGiro("GIR-01", new BigDecimal("5500000.00"), new BigDecimal("2000000.00"));
        var respon = new KotakRespon<>(tab1, "OK_DITEMUKAN");
        BigDecimal tertinggi = cariNilaiTertinggi(List.of(tab1.saldo(), giro1.saldo()));
        System.out.printf(Locale.ROOT, "GenericKotak=%s (%s) | Tertinggi=%s%n",
                respon.data().nomor(), respon.kodeStatus(), tertinggi.toPlainString());

        // 2. PECS wildcards
        List<AkunTabungan> daftarTabungan = List.of(tab1);
        List<AkunDasar> portofolioCampuran = new ArrayList<>();
        portofolioCampuran.add(giro1);
        salinAkunTabunganKe(daftarTabungan, portofolioCampuran); // ? super AkunTabungan menerima List<AkunDasar>
        BigDecimal totalSemua = hitungTotalSaldo(portofolioCampuran); // ? extends AkunDasar menerima List<AkunTabungan> & List<AkunDasar>
        System.out.printf(Locale.ROOT, "PECS TotalSaldo=%s (jumlahAkun=%d)%n",
                totalSemua.toPlainString(), portofolioCampuran.size());

        // 3. Type erasure runtime proof
        List<String> listStr = new ArrayList<>();
        List<Integer> listInt = new ArrayList<>();
        boolean terhapusSaatRuntime = listStr.getClass() == listInt.getClass();
        List<AkunTabungan> duplikat = buatDaftarSampel(() -> new AkunTabungan("TMP-00", BigDecimal.ZERO), 2);
        System.out.printf("TypeErasure SamaClass=%b | PabrikSupplier=%d%n", terhapusSaatRuntime, duplikat.size());

        // 4. Optional orElse (eager) vs orElseGet (lazy) + anti-null JSpecify style
        var layanan = new LayananNasabahNullSafe();
        AtomicInteger hitungEager = new AtomicInteger(0);
        AtomicInteger hitungLazy = new AtomicInteger(0);

        String viaOrElse = layanan.cariNama("NSB-01").orElse(hitungCadangan(hitungEager));
        String viaOrElseGet = layanan.cariNama("NSB-01").orElseGet(() -> hitungCadangan(hitungLazy));
        System.out.printf("Optional: hasil=%s | eagerDipanggil=%d | lazyDipanggil=%d%n",
                viaOrElse.equals(viaOrElseGet) ? viaOrElse : "BEDA",
                hitungEager.get(), hitungLazy.get());

        // 5. Null aman & empty collection + Helpful NPE message check (JDK 14+)
        List<String> tagKosong = layanan.cariTagAktif(null);
        String pesanNpe = "";
        try {
            var kontak = new KontakOpsional("NSB-03", null);
            kontak.email().length();
        } catch (NullPointerException ex) {
            pesanNpe = ex.getMessage() != null && ex.getMessage().contains("KontakOpsional.email()")
                    ? "HELPFUL_NPE_TERCATAT"
                    : "NPE_BIASA";
        }
        System.out.printf("JSpecifyStyle tagKosong=%d | HelpfulNPE=%s%n", tagKosong.size(), pesanNpe);
    }

    private static String hitungCadangan(AtomicInteger penghitung) {
        penghitung.incrementAndGet();
        return "TAMU_ANONIM";
    }
}
```

Kompilasi dengan `-g -encoding UTF-8` ke direktori sementara atau jalankan verifikator otomatis `pwsh -NoProfile -File .\kode\uji.ps1` dari folder modul. Output `GenerikDanNullBank`:

```text
=== Bank Rekaan Nusantara — Generics & Null Safety Java ===
GenericKotak=TAB-01 (OK_DITEMUKAN) | Tertinggi=5500000.00
PECS TotalSaldo=6750000.00 (jumlahAkun=2)
TypeErasure SamaClass=true | PabrikSupplier=2
Optional: hasil=Rina Kusuma | eagerDipanggil=1 | lazyDipanggil=0
JSpecifyStyle tagKosong=0 | HelpfulNPE=HELPFUL_NPE_TERCATAT
```

Cermati baris `Optional` pada hasil di atas: meskipun `layanan.cariNama("NSB-01")` sebenarnya menemukan `"Rina Kusuma"`, panggilan `.orElse(hitungCadangan(hitungEager))` tetap mengeksekusi method cadangan satu kali (`eagerDipanggil=1`), sementara `.orElseGet(() -> hitungCadangan(hitungLazy))` melompatinya bersih (`lazyDipanggil=0`). Dan pada baris terakhir, Helpful NPE dari JVM 25 secara akurat melaporkan bahwa nilai kembalian `KontakOpsional.email()` bernilai `null`.

Amati pula pembuktian pada tiga baris pertama output: `KotakRespon<>(tab1, ...)` memanfaatkan diamond operator `<>` sehingga `javac` menyimpulkan tipe `AkunTabungan` secara otomatis dan memvalidasi `data` serta `kodeStatus` melalui `Objects.requireNonNull` saat konstruksi objek. Pada baris kedua, `salinAkunTabunganKe` sukses menyalin isi `List<AkunTabungan>` ke dalam `List<AkunDasar>` berkat consumer wildcard `? super AkunTabungan`, sebelum `hitungTotalSaldo` menjumlahkan seluruh elemennya melalui producer wildcard `? extends AkunDasar`. Sementara pada baris ketiga, `listStr.getClass() == listInt.getClass()` mengembalikan `true`—membuktikan bahwa setelah kompilasi `javac` usai, kedua koleksi berbagi representasi kelas bytecode tunggal `ArrayList` dan membutuhkan `Supplier<T>` untuk menciptakan objek baru bertipe generik secara type-safe.

---

## Konvensi & best practice production

1. **Hapus seluruh raw type (`List`, `Map` tanpa `<...>`) dari codebase.** Gunakan wildcard berbatas (`List<? extends AkunDasar>`) pada parameter method publik atau library agar API Anda bersahabat terhadap subtype entitas tanpa memaksa pemanggil membuat salinan list baru.
2. **Gunakan `Optional.orElseGet(...)` atau `orElseThrow(...)` untuk seluruh fallback yang membuat objek baru, menghitung nilai, atau memanggil I/O.** Cadangkan `orElse(konstanta)` hanya untuk nilai konstan murah yang sudah diinisialisasi.
3. **Kembalikan koleksi kosong (`List.of()`, `Set.of()`, `Map.of()`) sebagai pengganti `null` maupun `Optional<List<T>>`.** Dengan jaminan koleksi hasil repository tidak pernah `null`, seluruh pemanggil di service dapat langsung melakukan iterasi `for-each` atau `.stream()` tanpa pengecekan null defensif.
4. **Pasang `@NullMarked` (JSpecify) pada `package-info.java` di modul layanan Spring Boot 4**, lalu tandai hanya argumen atau properti opsional yang sah bernilai kosong memakai `@Nullable`.
5. **Lindungi constructor domain model dan entity non-nullable memakai `Objects.requireNonNull(arg, "pesan")`.** Fail-fast saat pembuatan objek jauh lebih mudah dilacak daripada membiarkan objek dengan field `null` diam-diam tersimpan ke memori lalu gagal ratusan baris kemudian.
6. **Gunakan `List<?>` (unbounded wildcard) daripada raw type `List` ketika implementasi method benar-benar tidak peduli tipe elemen di dalamnya**, dan hindari membuat dua method overload yang tanda tangan runtime-nya bentrok akibat type erasure (misalnya `proses(List<String>)` dan `proses(List<Integer>)`, yang langsung ditolak compiler `javac` karena keduanya terhapus menjadi `proses(List)`).
7. **Batasi `@SuppressWarnings("unchecked")` hanya pada baris atau deklarasi lokal terkecil yang memang telah dibuktikan keamanannya** (disertai komentar alasan pembuktian), agar warning keamanan tipe di sisa file tidak ikut tersapu dan tertutupi tanpa sengaja.

---

## Kesalahan umum (anti-pattern)

### 1. Memakai `Optional<T>` di field entity, record, atau parameter method

```java
// Pseudo-code (salah — Optional tidak Serializable & memperumit API setter/getter)
public record NasabahSalah(String id, Optional<String> email) {}
```

`Optional` dirancang khusus oleh tim JDK sebagai tipe nilai balik query untuk mengingatkan pemanggil bahwa hasil mungkin kosong. Menaruhnya di field class/record melanggar aturan serialisasi Java/Jackson standar serta mengalokasikan wrapper objek berulang di memori. Simpan field sebagai `@Nullable String email` dan paparkan method accessor `Optional<String> emailOpsional()` bila diperlukan.

### 2. Memanggil `.orElse(panggilGatewayEksternal())` saat `Optional` sudah terisi

```java
// Pseudo-code (salah — panggilGatewayEksternal() TETAP dipanggil tiap kali cache hit!)
String profil = cariDiCache(id).orElse(panggilGatewayEksternal(id));
```

Java mengevaluasi seluruh argumen method sebelum method `.orElse(...)` berjalan. Pada traffic tinggi **Bank Rekaan Nusantara**, bug satu baris ini menyebabkan 100% cache hit tetap menembakkan permintaan database atau HTTP ke layanan lain! Ganti seketika menjadi `.orElseGet(() -> panggilGatewayEksternal(id))`.

### 3. Menganggap `List<AkunDasar>` otomatis kompatibel dengan `List<AkunTabungan>` atau memakai `Object` cast mentah

Menuliskan `salin(List<AkunDasar> target)` membuat pemanggil yang memegang `List<AkunTabungan>` tidak dapat menggunakannya secara langsung, sedangkan mengakali via `(List) daftar` (unchecked raw cast) dapat memasukkan objek salah tipe yang baru meledak `ClassCastException` berjam-jam kemudian di laporan rekonsiliasi. Terapkan hukum PECS `? extends` untuk sumber baca dan `? super` untuk wadah tujuan tulis.

### 4. Memanggil `optional.get()` tanpa `isPresent()`

Panggilan `.get()` pada `Optional.empty()` melempar `NoSuchElementException`, yang sama sekali tidak memberi konteks bisnis apa pun kepada lapisan penanganan error atas maupun tim observability. Jika ketiadaan data menandakan kondisi domain gagal, gunakan `.orElseThrow(() -> new NasabahTidakDitemukanException(kode))`; bila nilai opsional ingin ditransformasikan lebih lanjut secara aman, rangkai menggunakan `.map(String::trim).filter(s -> !s.isEmpty()).orElseGet(...)` atau `ifPresentOrElse(...)` agar alur sukses dan kosong sama-sama eksplisit terbaca di satu ekspresi fungsional.

### 5. Membungkus hasil query daftar dengan `Optional<List<T>>` alih-alih `List.of()`

Mengembalikan `Optional<List<MutasiRekening>>` memaksa pemanggil membongkar dua lapisan cangkang sebelum bisa memanggil iterasi sederhana, padahal daftar transaksi kosong sudah terwakili sempurna oleh list berpanjang nol. Di Spring Data JPA maupun repository JDBC manual **Bank Rekaan Nusantara**, jaga kontrak bahwa method pengembali koleksi (`List`, `Set`, `Map`) selalu bersifat non-null dan memulangkan `List.of()` yang hemat memori ketika hasil query tidak menemukan satu baris pun.

---

## Di dunia nyata

Di backend produksi **Spring Boot 4** (yang berjalan di atas **Spring Framework 7** dan **JDK 25**) milik **Bank Rekaan Nusantara**, seluruh konsep modul ini membentuk garis pertahanan berlapis terhadap bug tipe dan `NullPointerException`:

1. **Integrasi Spring Data JPA & `JdbcClient`**: Method repository query tunggal seperti `findByNomorRekening(String nomor)` mengembalikan `Optional<RekeningEntity>`, lalu service menggunakan `.orElseThrow(...)` untuk menerjemahkan entitas absen menjadi domain exception atau `Result` gagal. Sementara itu, method query daftar mutasi selalu mengembalikan `List<Mutasi>` kosong (`List.of()`) ketika nasabah belum memiliki transaksi bulan berjalan.
2. **Adopsi Resmi JSpecify di Spring Framework 7**: Setiap paket layanan utama menyertakan berkas `package-info.java` beranotasi `@NullMarked` dari `org.jspecify.annotations`. Dengan plugin **NullAway** terpasang di pipeline Gradle/Maven, compiler langsung menolak build apabila ada method dalam layanan yang menerima parameter non-null namun dikirimi ekspresi `@Nullable` tanpa pemeriksaan cabang terlebih dahulu, atau jika controller REST lupa memeriksa atribut `@Nullable` sebelum memformat respons JSON.
3. **Generics + Type Token di Serialisasi JSON (Jackson 3) & `RestClient`**: Saat memanggil API kliring mitra via `RestClient`, type erasure diatasi dengan meneruskan `ParameterizedTypeReference<KotakRespon<List<AkunTabungan>>>` atau `Class<T>` token kepada parser Jackson sehingga seluruh objek terdeserialisasi lengkap dengan keamanan tipe penuh tanpa `Map<String, Object>` yang rawan cast error.

```
HTTP GET /api/nasabah/{kode}/portofolio (package-info.java @NullMarked)
  └─► @RestController (terima parameter wajib + @Nullable filterCabang)
        └─► LayananNasabahService
              ├─ Query tunggal ─► repository.findByKode(kode) -> Optional<Nasabah>
              │     └─► .orElseThrow(...) / .orElseGet(() -> defaultLazy())
              ├─ Query daftar  ─► mutasiRepo.findMutasi(kode) -> List<Mutasi> (atau List.of())
              └─ Agregasi PECS ─► hitungTotalSaldo(List<? extends AkunDasar>)
                    └─► HTTP 200 KotakRespon<RingkasanPortofolio> aman null
```

Melalui kombinasi `Optional` untuk pencarian tunggal, `List.of()` untuk daftar kosong, wildcard PECS untuk algoritma agregasi saldo lintas jenis rekening, serta anotasi JSpecify sebagai jaring pengaman statis, codebase **Bank Rekaan Nusantara** terbebas dari badai `NullPointerException` dan raw cast berbahaya saat beban kliring memuncak.

---

## Latihan

Kerjakan keempat latihan mandiri di bawah ini pada skenario **Bank Rekaan Nusantara**, lalu jalankan pemeriksaan otomatis lengkap di JDK 25 memakai `pwsh -NoProfile -File .\kode\uji.ps1`.

1. **Latihan 1 · Penerapan Wildcard PECS (`PecsWildcardDemo.java`)**: Buat program single-file `solusi/latihan-1/PecsWildcardDemo.java` dengan hierarki `sealed interface Akun permits Tabungan` serta dua method: `jumlahkan(List<? extends Akun> sumber)` sebagai producer reader dan `tambahkanTabungan(List<? super Tabungan> tujuan, Tabungan item)` sebagai consumer writer.
   *Kriteria selesai:* Dijalankan lewat `java .\solusi\latihan-1\PecsWildcardDemo.java` mencetak tepat `PECS_TOTAL=400000.00`. Pembanding: [Latihan 1](./solusi/latihan-1/PecsWildcardDemo.java).

2. **Latihan 2 · Pembuktian Type Erasure & Type Token `Class<T>` + `Supplier<T>` (`TypeErasureDanToken`)**: Buat class `com.example.belajar.generik.latihan2.TypeErasureDanToken` yang membuktikan kesamaan kelas runtime `ArrayList<String>` vs `ArrayList<Long>` dan membuat instance baru lewat `Class<T>.getDeclaredConstructor().newInstance()` maupun `Supplier<T>`.
   *Kriteria selesai:* Output mencetak tepat `ErasureSama=true | Label=ENTRI_BARU | Jumlah=3`. Pembanding: [Latihan 2](./solusi/latihan-2/src/com/example/belajar/generik/latihan2/TypeErasureDanToken.java).

3. **Latihan 3 · `Optional.orElse` vs `orElseGet` dan Koleksi Kosong (`OptionalLazyDanAntiPattern`)**: Buat class `com.example.belajar.generik.latihan3.OptionalLazyDanAntiPattern` dengan counter `AtomicInteger` untuk membuktikan `orElse(...)` memanggil method cadangan walaupun `Optional` terisi sedangkan `orElseGet(...)` tidak, dan method query koleksi mengembalikan `List.of()` kosong.
   *Kriteria selesai:* Output mencetak tepat `A=NASABAH_PRIORITAS | B=NASABAH_PRIORITAS | Eager=1 | Lazy=0 | KosongSize=0`. Pembanding: [Latihan 3](./solusi/latihan-3/src/com/example/belajar/generik/latihan3/OptionalLazyDanAntiPattern.java).

4. **Latihan 4 · Aplikasi CLI Pencarian Nasabah Null-Safe (`CariNasabahCli`)**: Buat class `com.example.belajar.generik.latihan4.CariNasabahCli` yang mengembalikan `Optional<String> cari(String kode)` dengan membersihkan input blank/null, mencetak `NASABAH_OK=<nama>` (exit code `0`) saat ketemu, atau menulis ke `System.err` dan keluar dengan kode `2` saat kosong.
   *Kriteria selesai:* Argumen `NSB-100` mencetak `NASABAH_OK=Siti Rahma` (exit `0`), sedangkan `NSB-999` keluar dengan exit code `2`. Pembanding: [Latihan 4](./solusi/latihan-4/src/com/example/belajar/generik/latihan4/CariNasabahCli.java).

---

## Ringkasan

- Gunakan generics dan bounded type parameter (`<T extends ...>`) untuk keamanan tipe di compile time, serta patuhi aturan **PECS** (`? extends` untuk membaca dari producer, `? super` untuk menulis ke consumer).
- Karena JVM menghapus argumen tipe lewat [type erasure](../../../05-lampiran/glosarium.md#type-erasure), gunakan token `Class<T>` atau `Supplier<T>` setiap kali kode generik perlu membuat instance atau membaca tipe runtime.
- Pilih `Optional<T>` khusus pada nilai balik pencarian tunggal yang boleh kosong sambil selalu memilih `.orElseGet(...)` alih-alih `.orElse(...)` untuk operasi fallback, dan kembalikan `List.of()` kosong untuk query koleksi.
- Manfaatkan **Helpful `NullPointerException`** JDK 25 bersama validasi `Objects.requireNonNull` serta standar [JSpecify](../../../05-lampiran/glosarium.md#jspecify) (`@NullMarked`, `@Nullable`) yang menjadi fondasi null safety **Spring Framework 7 / Spring Boot 4**.

---

## Referensi resmi

- [Java Tutorials (Dev.java) — Generics & Wildcards](https://dev.java/learn/generics/)
- [Java SE 25 Documentation — `Optional` Class API](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Optional.html)
- [JEP 358 — Helpful NullPointerExceptions](https://openjdk.org/jeps/358)
- [JSpecify User Guide — `@NullMarked` & `@Nullable`](https://jspecify.dev/docs/user-guide/)
- [Spring Framework 7 Reference — Null-safety with JSpecify](https://docs.spring.io/spring-framework/reference/core/null-safety.html)

---

← [09 · Error handling](../09-error-handling/README.md) · [Bagian I](../README.md) · [Silabus](../../../SILABUS.md) · [11 · Functional programming & immutability](../11-functional-programming-dan-immutability/README.md) →
