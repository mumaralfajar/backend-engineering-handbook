<!-- status:draft -->
# Modul 06 · String, tanggal-waktu, angka & uang

> **Track:** Spring Boot (Java) · **Bagian I:** Bahasa dari nol (Java) · **Level:** Pemula · **Estimasi:** ±5 jam

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda diharapkan mampu:

1. Memahami sifat immutable pada `String`, memakai [StringBuilder](../../../05-lampiran/glosarium.md#stringbuilder) secara efisien untuk perakitan teks panjang, serta memformat angka dan teks ber-parameter [Locale](../../../05-lampiran/glosarium.md#locale) Indonesia (`Locale.of("id", "ID")`) pada sistem **Bank Rekaan Nusantara**.
2. Menghindari kesalahan presisi [floating-point](../../../05-lampiran/glosarium.md#floating-point) dengan selalu memakai [BigDecimal](../../../05-lampiran/glosarium.md#bigdecimal) dari constructor `String`, menetapkan `scale` dan [RoundingMode](../../../05-lampiran/glosarium.md#rounding-mode) secara eksplisit, serta memahami jebakan `equals` vs `compareTo`.
3. Membedakan empat tipe utama `java.time`: `LocalDate`, `LocalDateTime`, [Instant](../../../05-lampiran/glosarium.md#instant), dan [ZonedDateTime](../../../05-lampiran/glosarium.md#zoneddatetime) beserta penggunaan pengidentifikasi [IANA timezone](../../../05-lampiran/glosarium.md#iana-timezone) Indonesia (`Asia/Jakarta`, `Asia/Makassar`, `Asia/Jayapura`).
4. Menyuntikkan abstraksi [Clock](../../../05-lampiran/glosarium.md#clock) (`Clock.fixed`) ke service layer agar aturan bisnis berbasis waktu seperti cut-off kliring dapat diuji secara deterministik.
5. Menerapkan `Pattern` dan `Matcher` ([Regex](../../../05-lampiran/glosarium.md#regex)) ber-named capture group untuk validasi format nomor rekening maupun referensi transfer secara thread-safe.

---

## Konsep

Sebagian besar insiden produksi bernilai rupiah di aplikasi enterprise bukan disebabkan algoritma rumit, melainkan dua kesalahan mendasar saat membaca dan menghitung: memperlakukan angka uang dengan `double` hingga terjadi kebocoran pembulatan biner, serta memperlakukan timestamp transaksi dengan `java.util.Date` lama atau tanpa zona waktu eksplisit sehingga laporan kliring harian bergeser tujuh jam di server cloud bersetelan UTC. Paket standar JDK 25 sudah menyediakan pondasi lengkap untuk menangani keduanya dengan disiplin — mulai dari `BigDecimal`, paket modern `java.time`, injeksi `Clock`, hingga mesin regex terkompilasi `Pattern`.

### Analogi di lingkungan operasional Bank Rekaan Nusantara

Bayangkan aktivitas harian di unit operasional dan treasury **Bank Rekaan Nusantara**:

- **`String` vs `StringBuilder`** mirip buku cetak sertifikat deposito tersegel berbanding kertas buram pengumpul antrean mutasi. Mengubah satu huruf di sertifikat memaksa cetak lembar baru seutuhnya, sedangkan menyusun laporan ratusan baris kliring jauh lebih hemat dikerjakan di atas kertas buram `StringBuilder` sebelum dicetak menjadi satu string final.
- **`BigDecimal` (`new BigDecimal("0.1")`) vs `double`** mirip timbangan akurat digit basis-10 berbanding penggaris konversi biner. Mengubah angka pecahan biner ke desimal (`new BigDecimal(0.1)`) langsung memindahkan residu biner `0.1000000000000000055511...` masuk ke dalam buku besar akuntansi!
- **`Instant`, `LocalDate`, `LocalDateTime`, dan `ZonedDateTime`** ibarat empat sudut pandang waktu transaksi perbankan: `Instant` mencatat detak atomik UTC terjadinya transfer; `LocalDate` mencatat tanggal jatuh tempo bilyet giro (`2026-08-31`); `LocalDateTime` hanya mencerminkan angka jam dinding pada formulir kertas tanpa kepastian wilayah; dan `ZonedDateTime` mengikat momen UTC tersebut pada zona kalender cabang (`Asia/Jakarta` WIB, `Asia/Makassar` WITA, atau `Asia/Jayapura` WIT).
- **`Clock`** mirip jam master ruang testing yang bisa dikunci pada pukul `14:55 WIB` atau `15:15 WIB` lewat `Clock.fixed(...)` agar pengujian validasi batas cut-off kliring RTGS selalu memberi hasil persis sama kapan pun pipeline CI/CD dijalankan.

### String immutability, StringBuilder, dan Locale

Di JVM, `java.lang.String` bersifat **immutable** — nilai internal byte array-nya (Compact Strings UTF-8/LATIN1 sejak Java 9 hingga Java 25) tidak dapat dimodifikasi sesudah objek dibuat. Literal string seperti `"TRX-202608"` ditempatkan di String Pool pada heap agar dapat dibagikan hemat memori, sedangkan setiap pemanggilan `.concat()`, `.trim()`, atau `+` dinamis mengalokasikan objek string baru (`refSama == false`).

Untuk penggabungan berjumlah kecil dan tetap di satu ekspresi (`"BRN-" + cabang + "-" + urut`), compiler Java modern memanfaatkan `invokedynamic` (`StringConcatFactory`) yang sangat cepat tanpa objek intermediate berlebih. Sebaliknya, ketika menyambung teks di dalam `for` loop (seperti membangun CSV mutasi nasabah sebanyak 500 baris), wajib gunakan `StringBuilder` dengan memperkirakan kapasitas awal (`new StringBuilder(512)`): operasi `+=` di dalam loop membuat `O(n^2)` penyalinan byte array sementara. Selain itu, bedakan `StringBuffer` (legacy tersinkronisasi per method, lambat) dan `StringBuilder` (tanpa kunci thread, standar tunggal di hampir semua kasus). Memahami perbedaan sifat Compact Strings (1 byte per karakter untuk ASCII/LATIN1 vs 2 byte UTF-16 untuk karakter non-Latin) pada JDK 9–25 juga membantu Anda membaca profil memori heap dump lebih presisi saat aplikasi memproses jutaan catatan log transaksi.

Aspek penting lain pada manipulasi teks Java adalah kehati-hatian memanggil `.toUpperCase()` dan `.toLowerCase()` tanpa parameter `Locale`: misalnya pada komputer ber-locale Turki, `"invoice".toUpperCase()` mengubah huruf `'i'` kecil menjadi `'İ'` (huruf I kapital bertitik), sehingga mencocokkan header atau kode transaksi akan gagal secara misterius. Untuk identifier protokol, SKU, maupun kode rekening perbankan, selalu panggil `.toUpperCase(Locale.ROOT)` atau `.toLowerCase(Locale.ROOT)`.

Saat mengubah angka dan nominal menjadi teks, selalu lewatkan **`Locale`** secara eksplisit:

- Untuk **pengguna Indonesia**: gunakan `Locale.of("id", "ID")` (API modern Java 19+, menggantikan constructor `new Locale("id", "ID")` yang sudah deprecated sejak JDK 19). Pemformatan `NumberFormat.getNumberInstance(ID_LOCALE)` otomatis menghasilkan pemisah ribuan titik dan desimal koma (`2.450.500,00`), sedangkan format invariant mesin memakai `BigDecimal.toPlainString()` atau `Locale.ROOT`.
- Tidak pernah boleh memanggil `String.format("%.2f", nilai)` tanpa argumen `Locale` di aplikasi Spring Boot: jika server lokal ber-locale Indonesia dan pod Kubernetes ber-locale `en-US`, output CSV atau validasi log akan berbeda bentuk koma vs titik!

### BigDecimal untuk uang: constructor String, scale, dan RoundingMode

Di Java, standar mutlak untuk uang, suku bunga, dan kurs valuta adalah **`java.math.BigDecimal`**. Tipe primitif `double` atau `float` memiliki galat presisi basis-2 (IEEE 754) yang tidak boleh menyentuh saldo maupun perhitungan PPN bank.

Empat aturan keras penggunaan `BigDecimal` di produksi:

1. **Selalu konstruksi dari `String` atau `BigDecimal.valueOf(double)` (untuk angka literal terbatas), jangan pernah `new BigDecimal(double)`!** Constructor `new BigDecimal(0.1)` menangkap persis ketidakakuratan biner `double` (`0.1000000000000000055511151231257827021181583404541015625`), sedangkan `new BigDecimal("0.1")` menghasilkan tepat sepersepuluh.
2. **Sertakan `RoundingMode` secara sadar saat `.setScale(...)` dan `.divide(...)`.** Memanggil `new BigDecimal("1000000").divide(new BigDecimal("3"))` tanpa pembulatan akan melempar **`ArithmeticException: Non-terminating decimal expansion`** di runtime karena hasil baginya berulang tak berujung! Selalu sebutkan skala dan mode pembulatan seperti `.divide(new BigDecimal("3"), 2, RoundingMode.HALF_UP)`.
3. **Pahami perbedaan `RoundingMode.HALF_UP` vs `RoundingMode.HALF_EVEN`**:

| Strategi `RoundingMode` | Contoh `12.5` | Contoh `13.5` | Penggunaan di operasional Bank Rekaan Nusantara |
| :--- | :--- | :--- | :--- |
| `RoundingMode.HALF_UP` | `13` | `14` | Pajak PPN, biaya administrasi, dan pembulatan faktur ritel umum |
| `RoundingMode.HALF_EVEN` | `12` | `14` | Agregasi bunga harian massal / akuntansi perbankan guna menekan akumulasi bias pembulatan ("banker's rounding") |
| `RoundingMode.CEILING` / `DOWN` | `13` / `12` | `14` / `13` | Pemotongan poin atau pembulatan naik cicilan agar total pelunasan tidak kurang |

4. **Gunakan `.compareTo(lain) == 0` untuk kesetaraan nilai uang, bukan `.equals(lain)`!** Pada `BigDecimal`, method `.equals()` membandingkan nilai sekaligus **jumlah angka di belakang koma (`scale`)**! Jadi `new BigDecimal("100.0").equals(new BigDecimal("100.00"))` mengembalikan **`false`** karena scale-nya berbeda (`1` vs `2`), padahal `compareTo(...) == 0` mengembalikan `true` yang bernilai sama secara matematis.

Sebagai tambahan keamanan, saat merangkai operasi bunga majemuk atau rasio valuta berangkai pada `BigDecimal`, pahami pula perbedaan antara **`setScale(jumlahDesimal, RoundingMode)`** dengan **`MathContext`** (`new MathContext(precision, RoundingMode)`): `setScale` mengunci tepat jumlah digit **di belakang titik desimal** (ideal untuk uang seperti 2 digit desimal Rupiah/USD), sedangkan `MathContext` membatasi **total digit signifikan keseluruhan** dari depan hingga belakang sehingga cocok untuk faktor kurs tengah atau perhitungan rasio persentase sebelum dibulatkan ke skala mata uang akhir. Selain itu, gunakan konstanta bawaan seperti `BigDecimal.ZERO`, `BigDecimal.ONE`, dan `BigDecimal.TEN` yang sudah di-cache oleh JDK daripada berulang kali membuat objek baru `new BigDecimal("0")`, serta ingat bahwa `BigDecimal` sepenuhnya immutable — panggilan `.add(...)` atau `.setScale(...)` selalu mengembalikan instance baru sehingga nilai return-nya wajib ditampung ke variabel.

> [!WARNING]
> **Jebakan:** Selain `equals` vs `compareTo`, jangan pernah memakai `BigDecimal` dengan skala berbeda-beda ke dalam `HashSet` atau sebagai key `HashMap` karena `hashCode` `BigDecimal` memperhitungkan `scale` sehingga `100.0` dan `100.00` ditempatkan di bucket hash berbeda. Normalisasikan scale terlebih dahulu memakai `.stripTrailingZeros()` atau konversikan ke tipe terdefinisi tetap (seperti `setScale(2, RoundingMode.HALF_UP)`).

### java.time: Instant, LocalDate, LocalDateTime, ZonedDateTime, dan Clock

Sejak Java 8 (dan kian solid sampai Java 25), paket `java.time` (JSR-310) sepenuhnya menggantikan `java.util.Date`, `java.util.Calendar`, dan `SimpleDateFormat` yang terkenal mutable, membingungkan (tahun mulai `1900`, bulan mulai `0`), dan **tidak thread-safe**! Semua kelas utama di `java.time` bersifat immutable, bernilai aman dibagikan antar-thread REST controller Spring Boot, dan jelas semantiknya:

| Tipe `java.time` | Menyimpan apa? | Zona / offset | Contoh kasus di Bank Rekaan Nusantara |
| :--- | :--- | :--- | :--- |
| `Instant` | Titik waktu tunggal UTC presisi nanodetik | UTC eksak | Timestamp transaksi kliring di database, audit log, event webhook |
| `LocalDate` | Tanggal kalender (Tahun–Bulan–Tanggal) | Tidak ada | Tanggal jatuh tempo deposito, tanggal lahir nasabah, libur kliring BI |
| `LocalTime` | Jam dinding (Jam–Menit–Detik) | Tidak ada | Jam mulai/cut-off layanan transaksi harian |
| `LocalDateTime` | Tanggal + jam tanpa zona waktu | Tidak ada | Nilai sementara formulir sebelum dipasangkan zona, jadwal lokal statis |
| `ZonedDateTime` | `Instant` + aturan wilayah IANA | Penuh (`Asia/Jakarta`) | Menentukan apakah transfer UTC `08:15Z` sudah lewat pukul `15:00 WIB` |

Seluruh wilayah geografis Indonesia wajib direpresentasikan lewat pengidentifikasi **IANA**: `ZoneId.of("Asia/Jakarta")` (WIB `+07:00`), `ZoneId.of("Asia/Makassar")` (WITA `+08:00`), dan `ZoneId.of("Asia/Jayapura")` (WIT `+09:00`).

Untuk menjamin aplikasi Spring Boot Anda dapat diuji tanpa ketergantungan pada jam CPU mesin penguji, hindari memanggil `Instant.now()` atau `LocalDate.now()` tanpa argumen secara langsung di dalam business logic! Sebagai gantinya, deklarasikan dependency **`java.time.Clock`** di bean service Anda (pada konfigurasi Spring Boot produksi cukup sediakan `@Bean Clock clock() { return Clock.systemUTC(); }`). Di dalam unit test JUnit, cukup lewatkan **`Clock.fixed(Instant.parse("2026-08-17T08:15:00Z"), ZoneId.of("Asia/Jakarta"))`** untuk menguji perilaku cut-off transaksi pukul `15:15 WIB` dengan kepastian 100% deterministik.

Saat menghitung selisih atau menambah satuan waktu pada `java.time`, bedakan pula dua kelas durasi yang kerap tertukar:

1. **`java.time.Duration`**: menghitung waktu berbasis mesin dalam satuan detik dan nanodetik (cocok untuk menghitung berapa menit lagi menuju batas cut-off antar dua `Instant` atau menetapkan `timeout` panggilan HTTP). Karena menganggap satu hari tepat `86.400` detik secara konstan, pakai `Duration` untuk jarak momen eksak.
2. **`java.time.Period`**: menghitung jarak kalender berbasis manusia dalam tahun, bulan, dan hari (misalnya `Period.between(tanggalTerbit, jatuhTempo)` antar dua `LocalDate`). `Period` otomatis memperhitungkan bulan berisi 28, 29 (tahun kabisat), 30, maupun 31 hari sehingga penambahan tenor kredit 1 bulan atau jatuh tempo `plusDays(14)` selalu selaras dengan kalender operasional bank.

Dalam urusan formatting maupun parsing string tanggal-waktu, gunakan konstanta pre-built **`DateTimeFormatter`** (`DateTimeFormatter.ISO_INSTANT`, `DateTimeFormatter.ISO_LOCAL_DATE`, atau pola kustom seperti `DateTimeFormatter.ofPattern("dd MMMM yyyy", ID_LOCALE)`). Seluruh instance `DateTimeFormatter` di `java.time.format` bersifat immutable dan sepenuhnya thread-safe sehingga sangat ideal dideklarasikan sebagai `private static final` di seluruh service maupun mapper DTO tanpa sinkronisasi lock.

> [!IMPORTANT]
> **Di production:** Simpan waktu kejadian bisnis sebagai `Instant` (dipetakan ke kolom `timestamptz` PostgreSQL melalui Spring Data JDBC / JPA), simpan tanggal jatuh tempo sebagai `LocalDate` (`date`), dan lakukan konversi `momenInstant.atZone(ZoneId.of("Asia/Jakarta"))` hanya di batas tampilan laporan atau saat mengeksekusi aturan bisnis yang bergantung pada kalender jam kantor wilayah tertentu. Jangan pernah mengandalkan zona waktu default JVM (`ZoneId.systemDefault()`) karena perilakunya bisa berubah saat berpindah antar host maupun container.

### Regex dasar dengan Pattern, Matcher, dan Named Groups

Validasi format nomor rekening, referensi transfer, maupun NIK di backend Java memakai `java.util.regex.Pattern` dan `java.util.regex.Matcher`. Hindari memanggil `String.matches("pola")` di dalam endpoint atau loop karena di balik layar `String.matches` memanggil `Pattern.compile(pola)` berulang kali setiap eksekusi dan mengecek seluruh string tanpa reuse state kompilasi.

Sebagai gantinya:

- Deklarasikan pola regex sebagai **`private static final Pattern`** sehingga regex hanya di-compile satu kali selama umur JVM. Instance `Pattern` bersifat thread-safe dan immutable penuh, sedangkan `Matcher` dibuat ringan per pemanggilan (`POLA_REK.matcher(input)` — `Matcher` tidak thread-safe sehingga jangan pernah dibagi lintas thread!).
- Manfaatkan **named capture groups** `(?<cabang>\d{4})` untuk mengekstrak bagian bermakna tanpa bergantung pada angka indeks grup rapuh seperti `group(1)` atau `group(2)`.
- Jaga pola tetap sederhana tanpa nested quantifier bersarang (seperti `(a+)+`) untuk mencegah kelumpuhan CPU akibat backtracking panjang ([ReDoS](../../../05-lampiran/glosarium.md#redos)) saat menerima payload teks acak dari jaringan publik.

> [!NOTE]
> **Yang baru di versi berikutnya:** Pada Java 25, pemformatan teks serta `Pattern`/`Matcher` terus diperkuat bersama String Pool dan `Compact Strings`, sementara JDK 21+ juga sudah memudahkan pembacaan locale modern melalui `Locale.of("id", "ID")` serta API `java.time` tanpa penambahan library pihak ketiga seperti Joda-Time yang kini sepenuhnya usang untuk proyek baru.

---

## Praktik

Pada bagian ini kita membangun contoh konsol `FakturDanWaktuBank.java` milik **Bank Rekaan Nusantara** untuk mendemonstrasikan lima topik inti secara terpadu: imutabilitas `String` vs `StringBuilder`, format `Locale.of("id", "ID")` vs invariant, jebakan `BigDecimal(0.1)` vs `new BigDecimal("0.1")`, `RoundingMode` + `compareTo` vs `equals`, konversi `Instant` ke zona WIB/WITA/WIT dengan `Clock.fixed`, serta validasi `Pattern`/`Matcher` named groups.

```java
// File: src/com/example/belajar/uangwaktu/FakturDanWaktuBank.java
package com.example.belajar.uangwaktu;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.text.NumberFormat;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public final class FakturDanWaktuBank {
    private static final Locale ID_LOCALE = Locale.of("id", "ID");
    private static final ZoneId WIB_ZONE = ZoneId.of("Asia/Jakarta");
    private static final ZoneId WITA_ZONE = ZoneId.of("Asia/Makassar");
    private static final ZoneId WIT_ZONE = ZoneId.of("Asia/Jayapura");

    // Pattern di-compile sekali sebagai constant agar hemat CPU dan aman multithread
    private static final Pattern POLA_REK =
        Pattern.compile("^BRN-(?<cabang>\\d{4})-(?<urut>\\d{6})$");

    static boolean cekSetelahCutOff(Clock clock, LocalTime batasWib) {
        ZonedDateTime sekarangWib = ZonedDateTime.now(clock).withZoneSameInstant(WIB_ZONE);
        return sekarangWib.toLocalTime().isAfter(batasWib);
    }

    public static void main(String[] args) {
        System.out.println("=== Bank Rekaan Nusantara — String, Waktu, Angka & Uang ===");

        // 1. String immutability vs StringBuilder & String.format Locale id-ID
        String awal = "TRX-202608";
        String sesudah = awal.concat("-01");
        boolean refSama = (awal == sesudah);

        StringBuilder sb = new StringBuilder(64);
        sb.append(sesudah).append(" | ").append("KLIRING-RTGS");
        System.out.println("String refSamaSetelahConcat=" + refSama + " | StringBuilder='" + sb + "'");

        BigDecimal pokok = new BigDecimal("2450500.00");
        NumberFormat fmtId = NumberFormat.getNumberInstance(ID_LOCALE);
        fmtId.setMinimumFractionDigits(2);
        fmtId.setMaximumFractionDigits(2);
        String msg = String.format(ID_LOCALE, "Format id-ID=Rp %s | Invariant=%s", fmtId.format(pokok), pokok.toPlainString());
        System.out.println(msg);

        // 2. BigDecimal dari String vs jebakan double, RoundingMode, divide & compareTo vs equals
        BigDecimal dariDouble = new BigDecimal(0.1);
        BigDecimal dariString = new BigDecimal("0.1");
        BigDecimal pajakHalfUp = new BigDecimal("1250005").multiply(new BigDecimal("0.11"))
            .setScale(0, RoundingMode.HALF_UP);
        BigDecimal bulatEven = new BigDecimal("12.5").setScale(0, RoundingMode.HALF_EVEN);
        BigDecimal bulatUp = new BigDecimal("12.5").setScale(0, RoundingMode.HALF_UP);
        BigDecimal bagiCicilan = new BigDecimal("1000000").divide(new BigDecimal("3"), 2, RoundingMode.HALF_UP);

        BigDecimal a = new BigDecimal("100.0");
        BigDecimal b = new BigDecimal("100.00");
        System.out.println(
            "BigDecimal(0.1) eksak=" + dariDouble.toString().equals("0.1")
                + ", String eksak=" + dariString.toString().equals("0.1")
                + " | 12.5 HALF_EVEN=" + bulatEven
                + ", HALF_UP=" + bulatUp
                + " | PPN=" + pajakHalfUp
                + " | 1jt/3=" + bagiCicilan);
        System.out.println("Scale compare: equals(100.0,100.00)=" + a.equals(b) + " vs compareTo==0 -> " + (a.compareTo(b) == 0));

        // 3. java.time: Instant (UTC), LocalDate, LocalDateTime, ZonedDateTime (WIB/WITA/WIT)
        Instant momenUtc = Instant.parse("2026-08-17T08:15:00Z");
        DateTimeFormatter fmtWaktu = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm z");
        ZonedDateTime wib = momenUtc.atZone(WIB_ZONE);
        ZonedDateTime wita = momenUtc.atZone(WITA_ZONE);
        ZonedDateTime wit = momenUtc.atZone(WIT_ZONE);

        LocalDate jatuhTempo = wib.toLocalDate().plusDays(14);
        LocalDateTime waktuForm = LocalDateTime.of(2026, 8, 17, 15, 15);
        System.out.println("Instant -> WIB=" + wib.format(fmtWaktu) + " | WITA=" + wita.format(fmtWaktu) + " | WIT=" + wit.format(fmtWaktu));
        System.out.println("LocalDate tempo=" + jatuhTempo + " | LocalDateTime form=" + waktuForm);

        // 4. Clock.fixed untuk pengujian deterministik cut-off 15:00 WIB
        Clock sebelumCutoff = Clock.fixed(Instant.parse("2026-08-17T07:55:00Z"), WIB_ZONE); // 14:55 WIB
        Clock sesudahCutoff = Clock.fixed(Instant.parse("2026-08-17T08:15:00Z"), WIB_ZONE); // 15:15 WIB
        LocalTime batas = LocalTime.of(15, 0);
        System.out.println("Clock.fixed 14:55 lewatCutoff=" + cekSetelahCutOff(sebelumCutoff, batas)
            + " | 15:15 lewatCutoff=" + cekSetelahCutOff(sesudahCutoff, batas));

        // 5. Pattern & Matcher named groups
        Matcher matcherSah = POLA_REK.matcher("BRN-1001-045821");
        if (matcherSah.matches()) {
            System.out.println("Regex rekening sah -> cabang=" + matcherSah.group("cabang") + ", urut=" + matcherSah.group("urut"));
        }
        boolean invalidOk = POLA_REK.matcher("BRN-10-45").matches();
        System.out.println("Regex rekening invalid diterima=" + invalidOk);
    }
}
```

Jalankan pengujian lengkap menggunakan `pwsh -NoProfile -File .\kode\uji.ps1`. Output konsol program utama `FakturDanWaktuBank` yang tampil adalah:

```text
=== Bank Rekaan Nusantara — String, Waktu, Angka & Uang ===
String refSamaSetelahConcat=false | StringBuilder='TRX-202608-01 | KLIRING-RTGS'
Format id-ID=Rp 2.450.500,00 | Invariant=2450500.00
BigDecimal(0.1) eksak=false, String eksak=true | 12.5 HALF_EVEN=12, HALF_UP=13 | PPN=137501 | 1jt/3=333333.33
Scale compare: equals(100.0,100.00)=false vs compareTo==0 -> true
Instant -> WIB=2026-08-17 15:15 WIB | WITA=2026-08-17 16:15 WITA | WIT=2026-08-17 17:15 WIT
LocalDate tempo=2026-08-31 | LocalDateTime form=2026-08-17T15:15
Clock.fixed 14:55 lewatCutoff=false | 15:15 lewatCutoff=true
Regex rekening sah -> cabang=1001, urut=045821
Regex rekening invalid diterima=false
```

Lihat poin-poin penting dari eksekusi nyata di atas: `new BigDecimal(0.1)` gagal bernilai eksak `"0.1"` (`false`), `equals(100.0, 100.00)` menghasilkan `false` sementara `compareTo == 0` bernilai `true`, dan `1.000.000 / 3` langsung terhenti di dua angka belakang koma (`333333.33`) berkat argumen eksplisit `RoundingMode.HALF_UP`.

Lebih jauh lagi, perhatikan baris zona waktu pada output di atas: dari satu objek tunggal `Instant.parse("2026-08-17T08:15:00Z")`, method `.atZone(...)` menurunkannya secara paralel ke tiga zona Indonesia — `15:15 WIB`, `16:15 WITA`, dan `17:15 WIT` — tanpa menggeser atau memutasi titik waktu UTC asalnya sedikit pun. Kemampuan memisahkan waktu penyimpanan (`Instant` di database) dari proyeksi jam kantor lokal (`ZonedDateTime`) inilah yang mencegah bug perbedaan tanggal jatuh tempo (`2026-08-31`) antar kantor cabang pusat di Jakarta dengan cabang operasional di Makassar maupun Jayapura. Sedangkan pada skenario `Clock.fixed`, metode `cekSetelahCutOff` tidak perlu menunggu jam dinding komputer benar-benar menunjukkan pukul 14:55 atau 15:15 untuk membuktikan transisi batas cut-off kliring; cukup dua objek `Clock.fixed` statis di memori yang menguji kedua sisi batas dalam mikrodetik.

---

## Konvensi & best practice production

1. **Konstruksi `BigDecimal` selalu dari literal string (`new BigDecimal("0.1")`) dan paksa argumen `RoundingMode` pada setiap operasi `.setScale` maupun `.divide`.** Mencegah galat biner sejak hulu serta membasmi `ArithmeticException` mendadak ketika hasil pembagian tidak berhenti seperti cicilan dibagi 3.
2. **Bandingkan kesetaraan dua `BigDecimal` memakai `.compareTo(...) == 0` daripada `.equals(...)`.** Mengabaikan hal ini sering menggagalkan validasi kecocokan nominal pembayaran ketika satu sisi menyimpan skala `2` (`"150000.00"`) sedangkan sisi lain menyimpan skala `0` (`"150000"`).
3. **Kunci `Locale.of("id", "ID")` untuk presentasi UI/PDF nasabah dan `Locale.ROOT` / `.toPlainString()` untuk format log, SQL, maupun protokol API JSON/CSV.** Jangan memanggil `String.format` tanpa argumen `Locale` jika aplikasi dapat dijalankan pada beragam environment OS maupun container.
4. **Suntikkan `java.time.Clock` di setiap service Spring Boot dan simpan waktu event sebagai `Instant` UTC.** Menjaga batas zona wilayah konversi (`ZoneId.of("Asia/Jakarta")`) terisolasi di lapisan presentasi atau aturan kalender cabang membuat kode mudah dites paralel dan bebas ketergantungan host timezone.
5. **Simpan regex sebagai `static final Pattern` dengan named capture group `(?<nama>...)`, jangan gunakan `String.matches()` di hot path maupun `java.util.Date` lama.** Setiap panggilan `String.matches` mengulang kompilasi pola regex tanpa henti sehingga boros alokasi memori dan CPU.

---

## Kesalahan umum (anti-pattern)

1. **Menciptakan `BigDecimal` langsung dari nilai `double` (`new BigDecimal(0.1)`).** Nilai desimal `"0.1"` yang sudah rusak saat ditulis sebagai `double` akan dikonversi menjadi representasi panjang `0.10000000000000000555...` di dalam objek `BigDecimal`.

```java
// Pseudo-code (salah — mewarisi galat biner IEEE 754 ke dalam BigDecimal)
BigDecimal tarif = new BigDecimal(0.1);
```

2. **Menguji apakah saldo nol dengan `saldo.equals(BigDecimal.ZERO)` atau mencocokkan dua nilai tagihan dengan `.equals()`.** Jika `saldo` bernilai `"0.00"`, `equals(BigDecimal.ZERO)` mengembalikan `false` dan membuat transaksi yang mestinya lunas dianggap masih memiliki sisa tagihan! Pakailah `saldo.compareTo(BigDecimal.ZERO) == 0`.
3. **Memakai kelas jadul `SimpleDateFormat` sebagai field `static final` di controller/service multi-thread.** `SimpleDateFormat` menyimpan state internal yang **tidak thread-safe**: dua thread request yang memanggil `.format()` atau `.parse()` secara bersamaan diam-diam mencampur tanggal transaksi dua nasabah yang berbeda tanpa error maupun stack trace! Gunakan `DateTimeFormatter` dari `java.time.format` yang sepenuhnya immutable dan thread-safe.

```java
// Pseudo-code (salah — SimpleDateFormat static rusak parah saat diakses multi-thread)
private static final SimpleDateFormat FORMATTER = new SimpleDateFormat("yyyy-MM-dd");
```

4. **Memanggil `BigDecimal.divide(divisor)` tanpa `RoundingMode`.** Selama uji coba memakai angka kelipatan 2 atau 4 (seperti `1.000.000 / 4`), program berjalan aman. Begitu produksi memproses cicilan `1.000.000 / 3`, endpoint seketika jatuh dengan `ArithmeticException: Non-terminating decimal expansion`.
5. **Menggunakan `LocalDateTime.now()` untuk menyimpan waktu kejadian ke database.** `LocalDateTime` membuang informasi zona waktu; memindahkan server atau menjalankan worker di region berbeda mengubah arti historis waktu transaksi yang sama secara permanen. Simpan `Instant`.

---

## Di dunia nyata

Pada modul transfer antarbank RTGS di **Bank Rekaan Nusantara**, peraturan operasional menetapkan batas kliring hari yang sama adalah pukul `15:00 WIB`. Pengolahan jadwal di layanan Spring Boot menyuntikkan `Clock` ke dalam service validasi cut-off: saat request transfer tiba dengan stempel `Instant` dari API gateway dalam UTC, service mengonversinya dengan `.withZoneSameInstant(ZoneId.of("Asia/Jakarta"))` lalu membandingkan jam lokal WIB terhadap `LocalTime.of(15, 0)`. Ketika bank membuka cabang baru di Makassar (`Asia/Makassar`) dan Jayapura (`Asia/Jayapura`), cabang tetap berpatokan pada batas kliring pusat WIB tanpa pernah terkecoh oleh perbedaan jam lokal server maupun jam klien browser pengguna!

Di saat bersamaan, modul kalkulasi biaya admin dan pajak bunga memakai `BigDecimal` yang diinisialisasi murni dari string konfigurasi atau kolom `NUMERIC(18, 2)` PostgreSQL dengan strategi `RoundingMode.HALF_EVEN` untuk perhitungan bunga harian nasabah serta `RoundingMode.HALF_UP` untuk komponen biaya ritel. Seluruh nomor rekening dan kode referensi eksternal disaring di batas masuk memakai konstanta `Pattern` pre-compiled bernama group sebelum menyentuh database.

---

## Latihan

Kerjakan seluruh latihan berikut pada skenario operasional **Bank Rekaan Nusantara**, lalu jalankan verifikasi otomatis dengan `pwsh -NoProfile -File .\kode\uji.ps1` di JDK 25.

### Latihan 1 · String immutability, StringBuilder, dan Locale id-ID

Buat file Java single-file `solusi/latihan-1/FormatSlipLocale.java` yang menguji `("SLIP" == "SLIP" + "-001")` (`false`), memformat `new BigDecimal("5750250.00")` dengan `NumberFormat.getCurrencyInstance(Locale.of("id", "ID"))`, dan menyusun string akhir memakai `StringBuilder`.

- *Kriteria selesai:* Output mencetak tepat `refSama=false | SLIP-001 -> Rp5.750.250,00` saat dijalankan via `java .\solusi\latihan-1\FormatSlipLocale.java`.

### Latihan 2 · RoundingMode BigDecimal dan compareTo

Buat class `com.example.belajar.uangwaktu.latihan2.HitungBungaBigDecimal` yang membulatkan `"2.5"` memakai `RoundingMode.HALF_EVEN` dan `RoundingMode.HALF_UP`, membagi `1_000_000 / 3` berskala `2` menggunakan `RoundingMode.CEILING`, serta membandingkan `"500.0"` vs `"500.00"` memakai `compareTo(...) == 0`.

- *Kriteria selesai:* Program mencetak tepat `HALF_EVEN=2 | HALF_UP=3 | Cicilan=333333.34 | compareToSama=true`.

### Latihan 3 · Konversi zona waktu IANA dan Clock.fixed deterministik

Buat class `com.example.belajar.uangwaktu.latihan3.ZonaWaktuDanClockBank` yang memakai `Clock.fixed` pada `"2026-08-17T08:05:00Z"` di zona `Asia/Jakarta`, mengonversinya ke `Asia/Jayapura` lewat `withZoneSameInstant`, dan mengecek apakah sudah melewati pukul `15:00` WIB.

- *Kriteria selesai:* Program mencetak tepat `WIB=2026-08-17 15:05 | WIT=2026-08-17 17:05 | LewatCutoff=true`.

### Latihan 4 · Validator CLI referensi transfer dengan Pattern dan named groups

Buat class CLI `com.example.belajar.uangwaktu.latihan4.ValidasiReferensiTransferCli` yang memeriksa argumen pertama terhadap pola `^TRF-(?<periode>\d{6})-(?<kode>\d{6})$` dan berhenti dengan `System.exit(2)` bila format tidak valid.

- *Kriteria selesai:* Argumen `'TRF-202608-990123'` mencetak `SAH periode=202608 kode=990123` (exit code `0`), dan `'INVALID'` keluar dengan kode status `2`.

---

## Ringkasan

- **`String`** bersifat immutable di heap; manfaatkan **`StringBuilder`** untuk penyusunan teks dalam loop serta sertakan **`Locale.of("id", "ID")`** atau `Locale.ROOT` secara sadar saat memformat angka.
- Wajib gunakan **`BigDecimal`** dari constructor `String` untuk uang, tentukan **`RoundingMode`** eksplisit pada pembagian maupun pemotongan skala, dan bandingkan nilai numerik dengan **`compareTo(...) == 0`**.
- Terapkan **`Instant`** untuk timestamp UTC di database, **`LocalDate`** untuk tanggal kalender jatuh tempo, serta **`ZonedDateTime`** bersama pengidentifikasi IANA (`Asia/Jakarta`, `Asia/Makassar`, `Asia/Jayapura`) saat mengolah zona lokal.
- Injeksi **`java.time.Clock`** (dan **`Clock.fixed`** di unit test) membuat seluruh logika batas waktu deterministik dan bebas ketergantungan terhadap jam komputer penguji.
- Deklarasikan **`static final Pattern`** pre-compiled dengan named groups (`(?<nama>...)`) daripada `String.matches()` berulang atau `SimpleDateFormat` yang tidak thread-safe.

---

## Referensi resmi

- [Class String & StringBuilder (Java SE 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/StringBuilder.html)
- [Class BigDecimal & RoundingMode (Java SE 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/math/BigDecimal.html)
- [Package java.time — Date-Time API Overview (Java SE 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/time/package-summary.html)
- [Class Clock (Java SE 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/time/Clock.html)
- [Class Pattern — Regular Expressions (Java SE 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/regex/Pattern.html)

---

← [05 · Collections & struktur data](../05-collections-dan-struktur-data/README.md) · [Bagian I](../README.md) · [Silabus](../../../SILABUS.md) · [07 · OOP 1: class, object & encapsulation](../07-oop-class-object-dan-encapsulation/README.md) →
