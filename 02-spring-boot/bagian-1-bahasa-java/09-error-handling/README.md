<!-- status:draft -->
# Modul 09 · Error handling

> **Track:** Spring Boot (Java) · **Bagian I:** Bahasa dari nol (Java) · **Level:** Pemula · **Estimasi:** ±4 jam

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda diharapkan mampu:

1. Memahami hierarki [Throwable](../../../05-lampiran/glosarium.md#throwable) di Java (`Error`, [checked exception](../../../05-lampiran/glosarium.md#checked-exception), dan [unchecked exception](../../../05-lampiran/glosarium.md#unchecked-exception)) beserta cara memilihnya secara tepat di aplikasi Spring Boot **Bank Rekaan Nusantara**.
2. Menulis penanganan error terstruktur dengan `try`/`catch`/`finally` dan sintaks **multi-catch** (`catch (A | B ex)`).
3. Menerapkan manajemen resource deterministik memakai [try-with-resources](../../../05-lampiran/glosarium.md#try-with-resources) dan [AutoCloseable](../../../05-lampiran/glosarium.md#autocloseable) serta memahami bagaimana Java menyimpan **suppressed exceptions**.
4. Merancang custom exception lengkap dengan [cause chaining](../../../05-lampiran/glosarium.md#cause-chaining) (`super(pesan, cause)`) supaya akar penyebab masalah dari layer infrastruktur tetap terekam saat diubah menjadi error bisnis.
5. Membandingkan kapan memakai exception vs [Result pattern](../../../05-lampiran/glosarium.md#result-pattern) (`sealed interface` + `switch` exhaustive di Java 25) untuk menolak transaksi rutin tanpa overhead [stack trace](../../../05-lampiran/glosarium.md#stack-trace).

---

## Konsep

Java terkenal sebagai salah satu bahasa pemrograman pertama yang mempopulerkan gagasan **checked exception** secara langsung di compiler `javac`. Selama hampir tiga dekade ekosistem enterprise (termasuk Spring Boot, Hibernate/JPA, dan berbagai library Java modern) belajar keras dari praktik lapangan kapan compiler check benar-benar menolong reliabilitas dan kapan justru menciptakan boilerplate beracun yang membuat developer meletakkan blok `catch (Exception ignored) {}` kosong di mana-mana! Memahami hierarki `Throwable`, penanganan resource deterministik `try-with-resources`, cause chaining, dan kombinasi `sealed interface` Result di JDK 25 akan membuat penanganan kegagalan aplikasi perbankan Anda kokoh sekaligus enak dibaca.

### Analogi penanganan insiden di Bank Rekaan Nusantara

Bayangkan protokol keamanan dan pelayanan loket **Bank Rekaan Nusantara**:

- **`Result<T>` (`sealed interface HasilTransfer<T>`)** ibarat teller memberi slip penolakan halus saat saldo nasabah memang kurang atau nominal transfer bernilai nol (`SALDO_KURANG`). Itu merupakan bagian wajar dari aturan perbankan harian — bukan keadaan darurat server, sehingga cukup dikembalikan lewat tipe hasil eksplisit yang memaksa pemanggil menangani `Berhasil` maupun `Gagal`.
- **Unchecked domain exception (`IntegrasiKliringException`)** ibarat tombol alarm darurat di balik meja ketika jalur jaringan ke gateway Bank Indonesia tiba-tiba putus. Method di tengah transaksi tidak mampu memperbaikinya sendiri; ia membungkus laporan gangguan teknis awal (`FormatKliringCheckedException` / `IOException`) sebagai `cause` ke dalam alarm terstruktur agar pos kontrol global (`@RestControllerAdvice` di Spring Boot) mencatat seluruh penyebab hingga ke detail log.
- **`try-with-resources` (`AutoCloseable`)** ibarat brankas berpintu pegas otomatis: begitu petugas selesai mengakses atau mendadak pingsan terganggu di tengah pekerjaan, brankas dijamin langsung terkunci kembali tanpa mengorbankan catatan kesalahan utama.

### Hierarki Throwable: Error, Checked, dan Unchecked Exception

Akar seluruh struktur pelaporan masalah di JVM adalah kelas `java.lang.Throwable`, yang bercabang tepat menjadi dua keluarga besar:

| Cabang `Throwable` | Superclass | Wajib ditangkap / `throws` di compile time? | Contoh & perlakuan di produksi Spring Boot |
| :--- | :--- | :--- | :--- |
| **`Error`** | `java.lang.Error` | Tidak (unchecked) | `OutOfMemoryError`, `StackOverflowError`, `NoClassDefFoundError` — kondisi fatal JVM; **jangan ditangkap rutin**, biarkan proses log lalu restart |
| **Checked Exception** | `Exception` (kecuali `RuntimeException`) | **Ya** (dipaksa `javac`) | `IOException`, `FormatKliringCheckedException` — cocok hanya saat pemanggil langsung bisa memilih alternatif/retry bermakna |
| **Unchecked Exception** | `RuntimeException` | Tidak (unchecked) | `IllegalArgumentException`, `IllegalStateException`, `IntegrasiKliringException` — standar exception bisnis di Spring Boot (`DataAccessException`, `ResponseStatusException`) |

Mengapa Spring Framework sejak awal berdiri memilih **unchecked exception (`RuntimeException`)** daripada checked exception tradisional JDBC (`SQLException`)? Karena ketika layer service memanggil interface repository `RekeningRepo`, membocorkan `throws SQLException` ke interface bisnis merusak abstraksi enkapsulasi (interface bisnis jadi terikat implementasi SQL!) dan memaksa puluhan controller menulis `try/catch` identik padahal tidak ada satu pun controller yang sanggup memperbaiki kesalahan sintaks SQL saat runtime! Karena itu di Spring Boot modern, exception infrastruktur tingkat rendah dibungkus menjadi unchecked runtime exception ber-cause chaining lalu ditangani sekali di `@RestControllerAdvice`.

### try/catch/finally dan Multi-Catch

Dalam blok `try/catch`, tangkap exception mulai dari subclass paling spesifik hingga superclass lebih luas. Blok `finally` dijamin selalu dieksekusi meskipun di dalam `try` atau `catch` terdapat statement `return` — exception hanya bisa tidak dieksekusi jika JVM mati paksa lewat `System.exit(...)` atau proses dibunuh SIGKILL. Satu larangan mutlak yang wajib dipatuhi: jangan pernah meletakkan statement `return` maupun `throw` baru di dalam blok `finally`! Menulis `return` di dalam `finally` akan membungkam exception yang sedang menyebar keluar dari `try`/`catch` dan mengembalikan nilai palsu ke pemanggil, seolah operasi berakhir normal tanpa kegagalan sedikit pun.

Aturan serupa berlaku saat memilih antara checked exception dan unchecked exception di arsitektur layanan Java modern. Compiler `javac` memeriksa aturan `catch or specify` secara ketat bagi seluruh turunan `Exception` di luar `RuntimeException`: jika method Anda memanggil `Files.readString(...)` (`IOException`), Anda wajib menanganinya dengan `try/catch` atau mendeklarasikan `throws IOException` pada tanda tangan method. Kontrak ini sangat membantu untuk kondisi yang benar-benar bisa dipulihkan pemanggil langsung (seperti mencoba membaca berkas cadangan bila berkas utama tidak ada). Namun untuk kegagalan infrastruktur di belakang interface repository—seperti kegagalan jaringan atau query SQL rusak—menyematkan `throws SQLException` di interface domain justru melanggar prinsip enkapsulasi karena memaksa layer bisnis dan controller mengetahui detail teknologi penyimpanannya. Karena itulah Spring Boot secara konsisten menerjemahkan exception teknis menjadi turunan unchecked `RuntimeException` (seperti hierarki `DataAccessException`) sambil melampirkan penyebab asli pada properti `cause`.

Sejak Java 7 hingga Java 25, apabila dua atau lebih tipe exception berbeda memerlukan **aksi pemulihan yang persis sama** (misalnya keduanya mengembalikan pesan `"Input angka tidak sah"`), jangan mengulang dua blok `catch` berisi kode duplikat! Pakai **multi-catch** dengan tanda pipa tunggal `|`:

```java
try {
    int angka = Integer.parseInt(nilaiStr);
    int hasil = 100 / pembagi;
    return String.format(ID_LOCALE, "OK=%d", angka + hasil);
} catch (NumberFormatException | ArithmeticException ex) {
    return "TERTANGKAP_MULTI:" + ex.getClass().getSimpleName();
}
```

Aturan compiler untuk multi-catch penting diingat: seluruh tipe exception di dalam satu `catch (A | B ex)` tidak boleh berada dalam hubungan parent–child satu sama lain (karena redundan), dan parameter `ex` bersifat `final` implisit sehingga tidak dapat ditugasi ulang di dalam body catch.

### try-with-resources, AutoCloseable, dan Suppressed Exceptions

Sebelum Java 7, menutup stream file atau koneksi JDBC di blok `finally` sering menyimpan jebakan fatal yang menyembunyikan bug produksi paling parah: apabila kode di dalam blok `try` melempar `IllegalStateException` lalu di dalam blok `finally` panggilan `kanal.close()` ikut melempar `IOException`, maka exception `IOException` terakhir langsung **menimpa dan menghapus total** `IllegalStateException` asli dari log!

Sintaks **[try-with-resources](../../../05-lampiran/glosarium.md#try-with-resources)** menyelesaikan kedua masalah sekaligus secara elegan untuk semua class yang mengimplementasikan **`AutoCloseable`** (`void close() throws Exception`):

1. **Penutupan otomatis terbalik**: setiap resource yang dideklarasikan di dalam tanda kurung `try (A a = ...; B b = ...) { ... }` (atau variabel `final`/`effectively final` seperti `try (ref)`) dijamin ditutup terbalik (`b.close()` lalu `a.close()`) begitu blok berakhir, baik sukses maupun dilempar exception.
2. **Menjaga exception primer + `getSuppressed()`**: apabila blok utama `try` melempar `IllegalStateException` DAN pemanggilan otomatis `close()` ikut melempar `IOException`, Java mempertahankan `IllegalStateException` sebagai **exception utama (primary)** agar tidak hilang, lalu menempelkan `IOException` ke dalam array `ex.getSuppressed()` supaya kedua error sama-sama terekam di audit log!

### Custom Exception dan Cause Chaining

Saat aplikasi Anda membungkus error teknis tingkat rendah (seperti `FormatKliringCheckedException` atau `SocketTimeoutException`) agar sesuai abstraksi layer atas (`IntegrasiKliringException`), aturan mutlaknya adalah selalu meneruskan exception asli sebagai argumen kedua ke constructor **`super(pesan, cause)`**.

Mengapa [cause chaining](../../../05-lampiran/glosarium.md#cause-chaining) krusial? Tanpa `cause`, log produksi hanya mencatat `"Eksekusi batch kliring gagal"` tanpa tahu sama sekali apakah masalahnya berasal dari header berkas rusak, DNS gagal resolve, atau sertifikat TLS gateway kedaluwarsa. Selain itu, dengan adanya `cause`, operator log maupun method `ex.printStackTrace()` menampilkan seluruh rantai `Caused by: ...` dari ujung aplikasi hingga baris paling dasar penyebab kerusakan.

### Kapan Exception vs Result pattern di Java 25

Di Java modern (Java 21–25), perpaduan **`sealed interface` + `record` + pattern matching `switch`** menghadirkan cara ekspresif memodelkan **[Result pattern](../../../05-lampiran/glosarium.md#result-pattern)** tanpa memerlukan library eksternal seperti Vavr:

```java
public sealed interface HasilTransfer<T> permits Berhasil, Gagal {}
public record Berhasil<T>(T nilai) implements HasilTransfer<T> {}
public record Gagal<T>(String kode, String alasan) implements HasilTransfer<T> {}
```

Kapan memilih `Result` (`HasilTransfer<T>`) berbanding `RuntimeException` dan checked exception? Tabel keputusan berikut merangkum kontrak per lapisannya:

| Jenis mekanisme | Tingkat kegagalan | Contoh kasus di Bank Rekaan Nusantara | Kelebihan utama & posisi penanganan |
| :--- | :--- | :--- | :--- |
| **`Result<T>` (`sealed interface`)** | Penolakan domain rutin & terduga | `SALDO_KURANG`, `LIMIT_TERLAMPAUI`, rekening terblokir | Nol biaya stack trace; compiler paksa exhaustive `switch`; ditangani langsung di caller / controller |
| **Unchecked (`RuntimeException`)** | Gangguan infrastruktur, kontrak batal, rollback wajib | Koneksi kliring putus, deadlock SQL, bug argumen ilegal | Tidak mencemari interface; memicu rollback otomatis `@Transactional`; ditangkap terpusat di `@RestControllerAdvice` |
| **Checked (`Exception`)** | Kondisi eksternal terpulihkan lokal di boundary modul | Parsing file mitra gagal di tahap rendah (`FormatKliringCheckedException`) | Memaksa developer modul adaptor langsung membungkusnya dengan context bisnis + cause chaining ke `RuntimeException` |

- **Pakai `Result` (`HasilTransfer`)** untuk **penolakan aturan bisnis yang rutin dan diharapkan ditangani oleh pemanggil langsung** (saldo tidak cukup, limit transaksi harian terlampaui, nomor rekening tujuan terblokir). Tidak ada alokasi objek stack trace yang mahal di JVM, dan pemanggil langsung diingatkan compiler via `switch` exhaustive untuk menangani kasus gagal!
- **Pakai `RuntimeException` (custom unchecked exception)** untuk **pelanggaran kontrak tak terduga atau gangguan infrastruktur luar** (timeout gateway RTGS, database mati, bug argumen `null`) di mana alur eksekusi harus seketika di-rollback (misalnya oleh `@Transactional` Spring!) dan diteruskan hingga `@RestControllerAdvice`.

### Interaksi dengan `@RestControllerAdvice` dan Thread Background

Di luar jalur request sinkron controller, aplikasi Spring Boot sering menjalankan task terjadwal (`@Scheduled`) atau worker executor asinkron (`CompletableFuture` / Virtual Threads). Perhatikan perbedaan penanganannya:

1. **Jalur HTTP Controller (`@RestControllerAdvice`)**: Exception unchecked yang naik menembus `@Service` dan `@RestController` ditangkap oleh class beranotasi `@RestControllerAdvice` beserta method `@ExceptionHandler(IntegrasiKliringException.class)`. Di sinilah exception bisnis diterjemahkan menjadi respons RFC 9457 `ProblemDetail` standar Spring Framework 6/7 (berisi `type`, `title`, `status`, dan `instance` tanpa membocorkan stack trace internal), sembari mencatat log terstruktur beserta `traceId` ke observability pipeline.
2. **Thread Latar Belakang & `UncaughtExceptionHandler`**: Jika sebuah thread worker biasa atau tugas `CompletableFuture.runAsync(...)` melempar `RuntimeException` tanpa ditangani via `.exceptionally(...)` atau `try/catch` di dalam blok tugasnya, `@RestControllerAdvice` **tidak akan menangkapnya** karena proses tersebut berjalan di luar konteks servlet request! Selalu pasang penanganan error eksplisit di boundary tugas async serta konfigurasi `Thread.setDefaultUncaughtExceptionHandler` atau bean `AsyncUncaughtExceptionHandler` di Spring supaya bug thread background tidak hilang tanpa jejak.

> [!IMPORTANT]
> **Di production:** Waspadai interaksi antara `Result` pattern dengan **`@Transactional`** di Spring Boot! Secara default, anotasi transaksi Spring hanya melakukan **rollback otomatis apabila method melempar unchecked `RuntimeException` (atau `Error`)** — jika method service mengembalikan objek `new Gagal(...)` tanpa melempar `RuntimeException` padahal baru saja mengeksekusi sebagian pernyataan `INSERT`/`UPDATE` sebelumnya, transaksi database bisa tetap ter-commit! Karena itu, validasi awal dengan `Result` dilakukan **sebelum** mutasi database dimulai, atau panggil `TransactionAspectSupport.currentTransactionStatus().setRollbackOnly()` saat mengembalikan hasil gagal di tengah transaksi.

> [!WARNING]
> **Jebakan:** Jangan pernah membuat catch kosong atau hanya `catch (Exception e) { e.printStackTrace(); }`! `e.printStackTrace()` mencetak langsung ke standar error tidak terstruktur (`System.err`), memutus correlation ID log SLF4J/JSON, dan membiarkan eksekusi pemanggil melanjutkan alur seolah operasi baru saja sukses! Selalu tangani, bungkus dengan cause chaining ke logger terstruktur, atau biarkan naik ke handler global.

> [!NOTE]
> **Yang baru di versi berikutnya:** Pada Java 25, kombinasi **`sealed interface`**, **`record`**, **Record Patterns dalam `switch`**, dan **Unnamed Variables `_`** (`case Gagal<BigDecimal>(var kode, var _) -> ...` untuk mengabaikan field alasan yang tidak dipakai) menjadikan Result pattern resmi di Java sangat ringkas dan seaman bahasa pemrograman fungsional tanpa menyentuh exception stack trace sedikit pun.

---

## Praktik

Pada direktori `kode/src/com/example/belajar/error/`, aplikasi konsol `PenangananErrorBank.java` milik **Bank Rekaan Nusantara** membuktikan lima mekanisme utama sekaligus di atas JDK 25: multi-catch `NumberFormatException | ArithmeticException`, pembungkusan checked ke unchecked exception via cause chaining, cleanup `AutoCloseable` normal maupun skenario suppressed exception (`getSuppressed()`), serta `sealed interface HasilTransfer<T>` dengan pattern matching.

```java
// File: src/com/example/belajar/error/PenangananErrorBank.java
package com.example.belajar.error;

import java.io.IOException;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

public final class PenangananErrorBank {
    private static final Locale ID_LOCALE = Locale.of("id", "ID");

    // 1. Checked exception: memaksa pemanggil menangani error format/IO secara eksplisit
    public static final class FormatKliringCheckedException extends Exception {
        public FormatKliringCheckedException(String pesan) {
            super(pesan);
        }
    }

    // 2. Unchecked domain exception + cause chaining
    public static final class IntegrasiKliringException extends RuntimeException {
        private final String kodeError;

        public IntegrasiKliringException(String kodeError, String pesan, Throwable cause) {
            super(pesan, cause);
            this.kodeError = kodeError;
        }

        public String getKodeError() {
            return kodeError;
        }
    }

    // 3. AutoCloseable resource untuk try-with-resources & suppressed exception demo
    static final class KanalAudit implements AutoCloseable {
        private final String nama;
        private final List<String> jejak;
        private final boolean gagalSaatTutup;

        KanalAudit(String nama, List<String> jejak, boolean gagalSaatTutup) {
            this.nama = nama;
            this.jejak = jejak;
            this.gagalSaatTutup = gagalSaatTutup;
        }

        void kirim(String data) {
            jejak.add("KIRIM:" + nama + ":" + data);
        }

        @Override
        public void close() throws IOException {
            jejak.add("CLOSE:" + nama);
            if (gagalSaatTutup) {
                throw new IOException("Gagal menutup stream audit " + nama);
            }
        }
    }

    // 4. Sealed Result pattern untuk penolakan bisnis rutin tanpa stack trace exception
    public sealed interface HasilTransfer<T> permits Berhasil, Gagal {}
    public record Berhasil<T>(T nilai) implements HasilTransfer<T> {}
    public record Gagal<T>(String kode, String alasan) implements HasilTransfer<T> {}

    static HasilTransfer<BigDecimal> prosesTransfer(BigDecimal saldo, BigDecimal nominal) {
        if (nominal == null || nominal.compareTo(BigDecimal.ZERO) <= 0) {
            return new Gagal<>("NOMINAL_INVALID", "Nominal transfer wajib > 0.");
        }
        if (saldo.compareTo(nominal) < 0) {
            return new Gagal<>("SALDO_KURANG", "Saldo tidak mencukupi.");
        }
        return new Berhasil<>(saldo.subtract(nominal));
    }

    static void parseBerkas(String raw) throws FormatKliringCheckedException {
        if (raw == null || !raw.startsWith("KLR-")) {
            throw new FormatKliringCheckedException("Header kliring wajib diawali KLR-");
        }
    }

    static void panggilGatewayRusak() {
        try {
            parseBerkas("RUSAK");
        } catch (FormatKliringCheckedException ex) {
            // Bungkus checked exception dengan cause chaining tanpa kehilangan penyebab asli
            throw new IntegrasiKliringException("KONEKSI_KLR_GAGAL", "Eksekusi batch kliring gagal", ex);
        }
    }

    static String ujiMultiCatch(String nilaiStr, int pembagi) {
        try {
            int angka = Integer.parseInt(nilaiStr);
            int hasil = 100 / pembagi;
            return String.format(ID_LOCALE, "OK=%d", angka + hasil);
        } catch (NumberFormatException | ArithmeticException ex) {
            return "TERTANGKAP_MULTI:" + ex.getClass().getSimpleName();
        }
    }

    public static void main(String[] args) {
        System.out.println("=== Bank Rekaan Nusantara — Error Handling Java ===");

        // 1. Multi-catch NumberFormatException | ArithmeticException
        System.out.println(ujiMultiCatch("bukan-angka", 2) + " | " + ujiMultiCatch("10", 0));

        // 2. Cause chaining custom unchecked exception
        try {
            panggilGatewayRusak();
        } catch (IntegrasiKliringException ex) {
            System.out.println(
                "CauseChaining kode=" + ex.getKodeError()
                    + " | cause=" + ex.getCause().getClass().getSimpleName());
        }

        // 3. try-with-resources normal cleanup + suppressed exception ketika body & close sama-sama throw
        List<String> jejakNormal = new ArrayList<>();
        try (KanalAudit k = new KanalAudit("AUDIT-1", jejakNormal, false)) {
            k.kirim("TRX-01");
        } catch (IOException ex) {
            jejakNormal.add("ERR");
        }
        System.out.println("TryWithResources urut=" + jejakNormal);

        List<String> jejakError = new ArrayList<>();
        try (KanalAudit kErr = new KanalAudit("AUDIT-2", jejakError, true)) {
            kErr.kirim("TRX-02");
            throw new IllegalStateException("Error bisnis di tengah blok try");
        } catch (IllegalStateException | IOException ex) {
            Throwable[] suppressed = ex.getSuppressed();
            System.out.println(
                "Primary=" + ex.getClass().getSimpleName()
                    + " | SuppressedCount=" + suppressed.length
                    + (suppressed.length > 0 ? " (" + suppressed[0].getClass().getSimpleName() + ")" : ""));
        }

        // 4. Sealed Result pattern + switch exhaustive
        HasilTransfer<BigDecimal> rOk = prosesTransfer(new BigDecimal("500000.00"), new BigDecimal("150000.00"));
        HasilTransfer<BigDecimal> rFail = prosesTransfer(new BigDecimal("100000.00"), new BigDecimal("250000.00"));
        System.out.println("Result OK=" + formatHasil(rOk) + " | Gagal=" + formatHasil(rFail));
    }

    private static String formatHasil(HasilTransfer<BigDecimal> h) {
        return switch (h) {
            case Berhasil<BigDecimal>(var sisa) -> "Sisa=" + sisa.toPlainString();
            case Gagal<BigDecimal>(var kode, var _) -> "Ditolak=" + kode;
        };
    }
}
```

Jalankan pengujian otomatis dengan `pwsh -NoProfile -File .\kode\uji.ps1` di JDK 25. Output konsol program utama `PenangananErrorBank` adalah:

```text
=== Bank Rekaan Nusantara — Error Handling Java ===
TERTANGKAP_MULTI:NumberFormatException | TERTANGKAP_MULTI:ArithmeticException
CauseChaining kode=KONEKSI_KLR_GAGAL | cause=FormatKliringCheckedException
TryWithResources urut=[KIRIM:AUDIT-1:TRX-01, CLOSE:AUDIT-1]
Primary=IllegalStateException | SuppressedCount=1 (IOException)
Result OK=Sisa=350000.00 | Gagal=Ditolak=SALDO_KURANG
```

Cermati baris keempat dari output tersebut: saat blok `try` melempar `IllegalStateException` dan penutupan otomatis `KanalAudit.close()` ikut melempar `IOException`, mekanisme `try-with-resources` tetap mempertahankan `IllegalStateException` sebagai error primer sekaligus melampirkan `IOException` di `ex.getSuppressed()` (`SuppressedCount=1`), memastikan tidak satu pun petunjuk kegagalan terbuang. Urutan penutupan pada baris ketiga (`KIRIM:AUDIT-1:TRX-01` diikuti `CLOSE:AUDIT-1`) juga menegaskan bahwa resource dilepaskan secara deterministik tepat pada batas akhir blok `try`, bukan menunggu siklus Garbage Collector yang tidak dapat diprediksi waktunya di JVM.

Demikian pula pada baris kedua (`CauseChaining`), metode pembungkus `IntegrasiKliringException` menyembunyikan detail pengecekan checked `FormatKliringCheckedException` di balik unchecked runtime exception bermakna bisnis (`KONEKSI_KLR_GAGAL`), sambil menjaga referensi asli via `getCause()`. Pattern pembungkusan ini memungkinkan layer service maupun test verifikasi memeriksa kode domain tanpa harus menyebarkan klausa `throws` ke seluruh tanda tangan method interface perbankan.

---

## Konvensi & best practice production

1. **Gunakan unchecked custom exception (`extends RuntimeException`) ber-cause chaining untuk error layanan di Spring Boot**, lalu tangani semuanya terpusat via `@RestControllerAdvice` dan `ProblemDetail` agar controller tidak penuh blok `try/catch` identik.
2. **Bungkus seluruh file stream, HTTP body reader, dan koneksi manual ke dalam `try-with-resources` (`AutoCloseable`)**; jangan pernah mengandalkan blok `finally { resource.close(); }` jadul yang berisiko menutupi exception utama.
3. **Pertahankan selalu objek penyebab asli saat menerjemahkan exception antar layer melalui constructor `super(pesan, cause)`.** Membaca `getCause()` adalah garis penyelamat tercepat tim on-call saat terjadi insiden jaringan atau database di production.
4. **Manfaatkan `sealed interface` Result pattern untuk validasi atau penolakan bisnis rutin** (`SALDO_KURANG`, `LIMIT_TERLAMPAUI`), dan pastikan logika validasi tersebut dieksekusi sebelum mutasi database transaksi `@Transactional`.
5. **Terapkan multi-catch (`catch (A | B ex)`) untuk mereduksi duplikasi handler identik**, namun pisahkan kembali `catch` jika kedua exception membutuhkan logging level atau kode status HTTP yang berbeda.
6. **Gunakan logging berparameter terstruktur (SLF4J `log.error("Transfer gagal trxId={}", id, ex)`) ketimbang konkatenasi string atau `System.out.println`.** Meneruskan objek `ex` sebagai argumen terakhir di SLF4J memastikan seluruh stack trace dan rantai `Caused by:` terekam dalam format JSON satu baris di log aggregator tanpa terpecah menjadi puluhan baris acak.
7. **Jangan memasukkan data sensitif nasabah (PIN, token sesi, NIK, atau nomor rekening utuh) ke dalam pesan exception.** Exception sering terindeks otomatis oleh agen APM, platform observability, atau log aggregator internal; tampilkan hanya ID korelasi atau referensi transaksi yang disamarkan.

---

## Kesalahan umum (anti-pattern)

1. **Menelan exception atau sekadar memanggil `e.printStackTrace()` tanpa meneruskannya.** Selain menghilangkan error di sistem log terpusat SLF4J/ELK, program tetap melanjutkan baris berikutnya dalam keadaan data rusak atau transaksi setengah jalan.

```java
// Pseudo-code (salah — exception ditelan & stack trace dibuang ke console stderr mentah)
try {
    kirimBatchKliring();
} catch (Exception e) {
    e.printStackTrace();
}
```

2. **Membungkus exception dengan pesan teks saja tanpa mewariskan `cause` (`throw new IntegrasiException(ex.getMessage());`).** Menghapus `ex` sebagai `cause` memotong seluruh stack trace asli lapisan bawah dan menyulitkan diagnosa saat masalah terjadi pada dependency pihak ketiga.
3. **Menangkap `Throwable` atau `Error` secara sembarangan (`catch (Throwable t)`).** Menangkap `OutOfMemoryError` atau `StackOverflowError` membuat aplikasi terus berjalan zombie dalam keadaan memori JVM rusak dan gagal menjawab health check secara tak terduga.
4. **Mengembalikan `null` untuk menandakan gagal mencari entri atau validasi bisnis tanpa kontrak jelas.** Pemanggil lupa memeriksa `null` hingga memicu `NullPointerException` berantai jauh di modul lain; pilih `Optional<T>` untuk pencarian opsional atau `sealed interface Result` jika ingin menyampaikan alasan penolakan.

```java
// Pseudo-code (salah — finally manual menelan IllegalStateException jika close() gagal!)
KanalAudit k = new KanalAudit("AUDIT", log, true);
try {
    throw new IllegalStateException("Asli");
} finally {
    k.close(); // IOException dari close() menghapus IllegalStateException! Pakai try-with-resources!
}
```

5. **Menangkap `Exception` di loop batch scheduler tanpa batas ulang atau dead-letter handling.** Apabila satu baris transfer pada batch malam selalu gagal validasi format dan terus diulang tanpa diisolasi, keseluruhan job kliring dapat macet berjam-jam. Catat baris bermasalah ke antrean gagal terpisah lalu lanjutkan pemrosesan baris nasabah lain yang valid.
6. **Mengembalikan objek `ProblemDetail` dengan detail internal SQL atau nama kelas Java mentah kepada pengguna luar.** Pastikan konfigurasi Spring Boot production (`server.error.include-stacktrace=never`, `include-message=never`) selalu memfilter pesan internal sebelum dikirim ke browser maupun aplikasi mobile.

---

## Di dunia nyata

Dalam layanan transaksi kliring **Bank Rekaan Nusantara** di Spring Boot, lapisan pemrosesan menerapkan pemisahan tegas antara penolakan aturan transaksi dan kegagalan integrasi. Saat nasabah mengajukan transfer, method `prosesTransfer` mengevaluasi limit dan kecukupan saldo lalu mengembalikan `sealed interface HasilTransfer<T>` (`Berhasil` atau `Gagal`). Controller REST cukup menulis satu `switch` ekspresif atas `HasilTransfer` untuk memetakan `SALDO_KURANG` menjadi status HTTP `422 Unprocessable Entity` dengan kode bisnis konsisten — cepat dan tanpa menyita CPU untuk menghasilkan ratusan stack trace per detik saat puncak jam sibuk.

Sebaliknya, saat batch scheduler malam memproses file kliring dari sistem mitra dan menemukan header korup atau soket gateway terputus, parser membungkus `FormatKliringCheckedException` maupun `IOException` memakai `cause chaining` ke dalam `IntegrasiKliringException` (unchecked `RuntimeException`). Setiap stream berkas dan koneksi audit dibuka di dalam blok `try-with-resources`, sehingga baik ketika pemrosesan sukses maupun ketika error mendadak memicu pembatalan transaksi database, seluruh handle I/O tertutup otomatis serta error penutupan sekunder tercatat aman via `getSuppressed()` dalam log observabilitas Spring Boot.

Alur lengkap pemetaan error di arsitektur Spring Boot **Bank Rekaan Nusantara** tergambar sebagai berikut:

```
HTTP Request POST /api/transfer
  └─► @RestController (validasi Bean Validation DTO)
        └─► @Service (@Transactional) -> prosesTransfer(...)
              ├─ Penolakan aturan (SALDO_KURANG) sebelum mutasi DB
              │     └─► return HasilTransfer.Gagal (0 biaya stack trace)
              │           └─► Controller switch exhaustive -> HTTP 422 ProblemDetail
              └─ Error IO / Kliring / RuntimeException
                    ├─ try-with-resources otomatis menutup stream & mencatat getSuppressed()
                    ├─ @Transactional otomatis rollback mutasi SQL parsial
                    └─► @RestControllerAdvice (@ExceptionHandler)
                          ├─ Log SLF4J penuh + seluruh rantai getCause() + correlationId
                          └─► HTTP 502 / 500 ProblemDetail aman tanpa stack trace internal
```

Pemisahan tegas antara jalur penolakan bisnis berbasis `Result` dan jalur insiden sistem berbasis unchecked exception ini membawa dampak langsung ke kestabilan produksi: garbage collector JVM tidak lagi dibebani ratusan alokasi array `StackTraceElement` setiap detik hanya karena nasabah salah memasukkan nominal transfer, sementara seluruh engineer operasional tetap memiliki bukti forensik lengkap mulai dari endpoint HTTP hingga baris paling dasar `Caused by:` ketika gateway eksternal mengalami gangguan.

---

## Latihan

Kerjakan keempat latihan di bawah ini untuk skenario **Bank Rekaan Nusantara**, lalu jalankan verifikasi lengkap di JDK 25 memakai `pwsh -NoProfile -File .\kode\uji.ps1`.

### Latihan 1 · Multi-catch dan cause chaining

Buat file single-file `solusi/latihan-1/MultiCatchDanCause.java` yang menangkap `ArithmeticException | NumberFormatException` lewat satu blok multi-catch, dan membungkus `IllegalArgumentException` ke custom `BankGatewayException` sambil menyimpan penyebab asli (`getCause()`).

- *Kriteria selesai:* Dijalankan lewat `java .\solusi\latihan-1\MultiCatchDanCause.java` mencetak tepat `Multi=ArithmeticException | Cause=IllegalArgumentException`.

### Latihan 2 · try-with-resources dan bukti Suppressed Exception

Buat class `com.example.belajar.error.latihan2.TryWithResourcesSuppressed` dengan class `AutoCloseable` `SesiCloseRusak` yang mengeset `closed = true` lalu melempar `IOException` di dalam `close()`, sementara blok `try (ref)` melempar `IllegalStateException`.

- *Kriteria selesai:* Output membuktikan resource tetap ditutup dan exception penutupan tersimpan di `getSuppressed()` (`Closed=true | Suppressed=IOException`).

### Latihan 3 · Sealed Result pattern & exhaustive switch

Buat class `com.example.belajar.error.latihan3.SealedResultTransfer` dengan `sealed interface Hasil<T> permits Ok, Err`, memeriksa limit `50000000.00` terhadap input `"400000.00"` dan `"99000000.00"`, lalu memformat output memakai `switch` tanpa cabang `default`.

- *Kriteria selesai:* Output mencetak tepat `OK=400000.00 | Gagal=LIMIT_TERLAMPAUI`.

### Latihan 4 · Simulator CLI Result transfer dengan exit code 2

Buat aplikasi CLI `com.example.belajar.error.latihan4.TransferResultCli` yang menerima argumen `<saldo> <nominal>`, mengevaluasi `transfer(s, n)` lewat `sealed interface Hasil`, mencetak `TRANSFER_OK sisa=...` bila sukses (exit `0`) atau menulis alasan ke `System.err` dan keluar dengan kode `2` bila nominal `<= 0`, saldo kurang, atau angka invalid.

- *Kriteria selesai:* Argumen `'500000' '100000'` mencetak `TRANSFER_OK sisa=400000.00` (exit `0`), dan `'50000' '999999'` keluar dengan exit code `2`.

---

## Ringkasan

- Pahami peta **`Throwable`**: hindari menangkap **`Error`** fatal JVM, pilih **unchecked exception (`RuntimeException`)** dengan **`super(pesan, cause)`** untuk error layanan Spring Boot daripada checked exception yang mengotori interface.
- Pakai **multi-catch (`catch (A | B ex)`)** untuk mengurangi duplikasi handler identik, dan wajib pakai **`try-with-resources` (`AutoCloseable`)** supaya resource selalu tertutup deterministik serta exception penutupan aman tercatat via `getSuppressed()`.
- Terapkan **`sealed interface Result` + `record` + `switch` exhaustive** untuk penolakan validasi domain rutin tanpa membebani JVM dengan stack trace, dan selalu berhati-hati mengeksekusinya sebelum mutasi `@Transactional`.
- Jangan pernah menelan exception atau sekadar memanggil `e.printStackTrace()` tanpa meneruskannya ke logger terstruktur maupun global exception handler.

---

## Referensi resmi

- [Exceptions (The Java Tutorials — Dev.java)](https://dev.java/learn/exceptions/)
- [The try-with-resources Statement (Java SE 25 Guide)](https://docs.oracle.com/javase/tutorial/essential/exceptions/tryResourceClose.html)
- [Catching Multiple Exception Types & Rethrowing (Java Guide)](https://docs.oracle.com/javase/tutorial/essential/exceptions/catch.html)
- [Interface AutoCloseable (Java SE 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/AutoCloseable.html)
- [Throwable.getSuppressed() & getCause() (Java SE 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Throwable.html)

---

← [08 · OOP 2: inheritance, polymorphism & interface](../08-oop-inheritance-polymorphism-dan-interface/README.md) · [Bagian I](../README.md) · [Silabus](../../../SILABUS.md) · [10 · Generics & null safety](../10-generics-dan-null-safety/README.md) →
