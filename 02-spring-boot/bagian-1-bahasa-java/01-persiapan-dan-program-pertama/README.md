<!-- status:draft -->
# Modul 01 · Persiapan & program pertama

> **Track:** Spring Boot (Java) · **Bagian I:** Bahasa dari nol (Java) · **Level:** Pemula · **Estimasi:** ±3 jam
>
> **Prasyarat:** [F01 · Cara kerja komputer & program](../../../00-fondasi/F01-cara-kerja-komputer-dan-program/README.md), [F02 · Terminal & lingkungan kerja](../../../00-fondasi/F02-terminal-dan-lingkungan-kerja/README.md), serta instalasi JDK 25 LTS dan IDE sesuai [SETUP.md bagian 5](../../../SETUP.md#5-track-spring-boot-jdk-25-dan-maven).

Modul ini menuntun Anda menyiapkan JDK 25, memahami peran JVM dan bytecode di balik eksekusi program Java, menggunakan JShell untuk eksperimen cepat, serta menulis dan men-debug program perbankan sederhana baik dalam gaya ringkas Java 25 (*compact source file*) maupun struktur class ber-package standar industri. Pemahaman ini menjadi fondasi wajib sebelum Anda mempelajari sintaks Java mendalam maupun menjalankan aplikasi Spring Boot nanti.

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Memeriksa konsistensi instalasi JDK 25 (`java`, `javac`, dan `JAVA_HOME`) di Windows serta memilih IDE antara IntelliJ IDEA dan VS Code.
2. Membedakan fungsi JDK, JRE, dan JVM dalam ekosistem Java modern.
3. Menjelaskan alur kompilasi dan eksekusi Java: source code `.java` → `javac` → bytecode `.class` → JVM → HotSpot JIT compiler, serta menginspeksi bytecode lewat `javap -c`.
4. Menjalankan kode Java melalui tiga cara: `javac -d` + `java -cp`, eksekusi langsung file sumber tunggal atau multi-file, dan sesi interaktif JShell.
5. Membedakan penggunaan *compact source file* serta *instance `main` method* (Java 25) dengan class penuh ber-package untuk project tim.
6. Memasang breakpoint dan memeriksa nilai variabel melalui debugger IDE.

---

## Konsep

### Masalah yang diselesaikan

Bayangkan Anda masuk ke tim *digital banking* atau *payment hub* **Bank Rekaan Nusantara** yang membangun backend menggunakan Java dan Spring Boot. Pada hari pertama, Anda mendapat kode yang ditulis oleh banyak insinyur: ada berkas `src/main/java/com/example/.../*.java`, build memakai Maven Wrapper, skrip diagnostik kecil tanpa deklarasi `class`, serta pesan kesalahan di mesin CI yang menyebut ketidaksesuaian versi bytecode `class file version 69.0`.

Jika Anda langsung menyalin kode Spring Boot tanpa paham lapisan dasar Java, empat kendala berikut hampir selalu menghambat Anda:

- **Jebakan versi Java tidak sinkron di Windows:** Di laptop banyak developer Windows, perintah `java -version` menampilkan Java 8 dari installer Oracle lama sementara `JAVA_HOME` menunjuk ke JDK 21 atau 25. Akibatnya program yang berhasil di-compile di IDE justru gagal dijalankan di terminal.
- **Bingung perbedaan `.java` vs `.class` dan peran `-cp`:** Anda menyalin file `.java` mentah atau mencoba menjalankan `java File.java` di project penuh padahal struktur package membutuhkan kompilasi ke direktori terpisah dan pengaturan classpath yang benar.
- **Menghabiskan waktu mengompilasi ulang hanya untuk menguji rumus kecil:** Untuk mencoba perhitungan bunga harian dengan `BigDecimal` atau memformat zona waktu `Asia/Jakarta`, developer pemula kerap membuat class lengkap berulang kali padahal Java sudah menyediakan JShell serta *compact source file*.
- **Kesulitan membaca kode gaya lama vs Java 25:** Tutorial modern memakai `void main()` tanpa `public static`, sedangkan codebase perbankan tetap memakai `public static void main(String[] args)` beserta deklarasi `package`.

Modul ini merapikan seluruh fondasi tersebut dengan **Java 25 LTS** (Eclipse Temurin) sebagai baseline utama.

### Menyiapkan JDK 25 LTS dan memilih IDE

Di dunia Java, pemilihan distribusi JDK menentukan lisensi maupun kestabilan dukungan jangka panjang di server. Kita memakai **Eclipse Temurin 25 LTS** karena open source, diuji melalui TCK (Technology Compatibility Kit) resmi Java, dan aman dipakai di server production komersial tanpa biaya lisensi per prosesor.

Ikuti panduan instalasi lengkap dan perbaikan `JAVA_HOME` / `PATH` di [SETUP.md bagian 5](../../../SETUP.md#5-track-spring-boot-jdk-25-dan-maven), lalu verifikasi ketiga perintah berikut di PowerShell 7:

```powershell
$env:JAVA_HOME
java --version
javac --version
```

Ketiganya wajib merujuk ke versi **25** yang sama (bukan Java 8, 17, atau 21). Mengapa ketiganya harus selalu diperiksa bersamaan? Karena di Windows, folder `java.exe` pertama di System `PATH` bisa mengalahkan `JAVA_HOME`, sementara Maven (`mvn`) dan Gradle membaca `JAVA_HOME`. Bila ketiganya berbeda versi, build dan eksekusi akan membingungkan.

Untuk lingkungan pengembang, tersedia dua pilihan solid di Windows:

| IDE | Keunggulan untuk Java & Spring Boot | Catatan penggunaan |
|---|---|---|
| **IntelliJ IDEA (Community / Ultimate)** | Pemahaman tipe, refactoring kode Java, inspeksi stream/nullable, serta integrasi debugger dan Maven paling matang di industri Java. | Versi gratis (Community) sudah sangat cukup untuk Bagian I sampai seluruh materi Spring Boot dasar. |
| **VS Code + Extension Pack for Java** | Ringan, konsisten dengan dua track lain dalam materi ini, mudah berpindah antara terminal PowerShell, SQL, dan Docker. | Pastikan setting `java.jdt.ls.java.home` atau `JAVA_HOME` menunjuk ke JDK 25 agar language server tidak salah mendeteksi SDK. |

### JDK vs JRE vs JVM

Tiga singkatan yang mirip ini sering tertukar bahkan di kalangan programmer berpengalaman. Memahami batasannya membantu Anda saat merakit image Docker di Bagian V nanti:

1. **JVM (Java Virtual Machine):** Mesin abstrak eksekusi yang memuat bytecode `.class`, memverifikasi keamanan memori, menjalankan Garbage Collector untuk membersihkan object yang tidak terpakai, serta meng-compile kode ke instruksi mesin spesifik CPU.
2. **JRE (Java Runtime Environment):** Paket yang dulunya berisi **JVM ditambah library standar kelas Java** (seperti `java.lang`, `java.math`, `java.time`, `java.net`) tanpa compiler `javac`. Sejak Java 11, Oracle dan vendor OpenJDK **tidak lagi merilis installer JRE terpisah untuk desktop**. Sebagai gantinya, saat membuat container production yang ramping, developer dapat memakai tool **`jlink`** di dalam JDK untuk merangkai runtime custom yang hanya menyertakan modul Java yang benar-benar dibutuhkan aplikasi.
3. **JDK (Java Development Kit):** Paket lengkap berisi seluruh isi runtime (JVM + standard library) ditambah alat pengembangan: compiler `javac`, debugger `jdb`, disassembler bytecode `javap`, tool interaktif `jshell`, serta pembangun runtime `jlink`. Sebagai developer, Anda selalu menginstal **JDK**.

### Source → `javac` → Bytecode → JVM → HotSpot JIT

Sama seperti prinsip di [F01 · Cara kerja komputer & program](../../../00-fondasi/F01-cara-kerja-komputer-dan-program/README.md), Java memadukan kompilasi statis lebih awal dengan optimasi adaptif saat program benar-benar berjalan.

```mermaid
flowchart LR
    JAVA["File Sumber Java<br/>RingkasanRekening.java"] --> JAVAC["Compiler javac<br/>Cek sintaks & tipe"]
    JAVAC --> BC["Bytecode portabel<br/>RingkasanRekening.class"]
    BC --> CL["JVM ClassLoader<br/>& Bytecode Verifier"]
    CL --> HS["HotSpot Execution<br/>Interpreter → C1/C2 JIT"]
    HS --> CPU["Instruksi Mesin Asli<br/>x64 / ARM64 di CPU"]
```

Mari telusuri langkah demi langkah dari kiri ke kanan:

1. **Kompilasi dengan `javac`:** Compiler membaca teks `.java`, memeriksa aturan tata bahasa dan kecocokan tipe data (misalnya mencegah teks dijumlahkan langsung dengan `BigDecimal`), lalu mengeluarkan berkas **bytecode** biner berekstensi `.class`. Setiap berkas `.class` diawali empat byte ajaib `0xCA 0xFE 0xBA 0xBE` (*magic number*) beserta angka versi bytecode (`69` untuk Java 25). Prinsip legendaris *"Write Once, Run Anywhere"* lahir di tahap ini: bytecode `.class` yang di-compile di Windows x64 dapat berjalan identik di container Linux ARM64.
2. **Memuat dan Memverifikasi di JVM:** Saat perintah `java` dijalankan, **ClassLoader** mencari file `.class` di folder atau berkas `.jar` yang terdaftar dalam *classpath*. Sebelum satu baris pun dijalankan, **Bytecode Verifier** memastikan instruksi stack dan tipe di dalam `.class` valid sehingga tidak merusak memory JVM.
3. **Eksekusi Hibrida oleh HotSpot JIT:** Implementasi JVM standar yang kita pakai di Temurin bernama **HotSpot**. Pada ratusan pemanggilan pertama, HotSpot menjalankan instruksi bytecode lewat **interpreter** agar aplikasi cepat menyala tanpa menunggu waktu kompilasi awal yang lama, sambil mencatat method mana yang paling sering dieksekusi (*hot spot*). Ketika sebuah method dipanggil berulang ribuan kali (misalnya loop validasi mutasi rekening), compiler **Just-In-Time (JIT)** meng-compile method tersebut menjadi instruksi mesin asli lewat dua tingkat (**C1** cepat untuk optimasi dasar, lalu **C2** agresif untuk performa puncak jangka panjang).

Untuk membuktikan bahwa bytecode bukanlah mitos, Anda dapat membongkar isi berkas `.class` dengan disassembler bawaan JDK: `javap -c`. Perintah tersebut menampilkan daftar instruksi rendah JVM seperti `aload_0`, `invokespecial`, dan `invokevirtual` yang dipahami mesin virtual.

### `javac`, `java`, multi-file source launcher, dan JShell

Dalam pekerjaan sehari-hari di Bagian I sampai nanti masuk Maven di Modul 14, ada tiga cara utama berinteraksi dengan kode Java:

1. **Mode klasik (`javac -d` + `java -cp`):** Anda menjalankan compiler secara eksplisit untuk menyimpan file `.class` hasil kompilasi ke direktori terpisah (misalnya `-d out`), lalu menjalankan class utama memakai opsi `-cp` (*classpath*) dengan menyebut nama lengkap package plus nama class (`com.example.belajar.persiapan.RingkasanRekening`). Memisahkan output kompilasi ke folder khusus sangat penting agar direktori kode sumber tetap bersih.
2. **Eksekusi source code langsung (single-file & multi-file):** Sejak Java 11, perintah `java Halo.java` dapat mengeksekusi satu berkas sumber langsung ke memory tanpa perlu mengetik `javac` terpisah atau menyisakan `.class` di disk. Sejak **Java 22 (JEP 458)** dan berlanjut penuh di Java 25, kemampuan ini diperluas mendukung **program multi-file**: selama file utama merujuk ke file `.java` lain di pohon sumber yang sama (misalnya `SimulasiSetoran.java` memanggil `FormatRupiah.java`), JVM meng-compile file yang dibutuhkan di memory secara otomatis saat startup.
3. **JShell (Java Shell REPL):** Hadir sejak Java 9, JShell menyediakan sesi **REPL (Read-Eval-Print Loop)** interaktif. Anda mengetik ekspresi Java, deklarasi variabel `BigDecimal`, atau percobaan method `Instant` satu baris demi satu baris dan langsung melihat hasilnya tanpa membuat file `.java` terlebih dahulu. Ini cara tercepat untuk menguji perilaku API baru di library standar JDK.

### *Compact source files* & *instance main method* (Java 25 / JEP 512)

Selama hampir tiga dekade, program Java terkecil selalu memaksa pemula menyalin lima baris pembungkus yang terasa asing sebelum mempelajari logika apa pun: `public class ...`, `public static void main(String[] args)`, dan `System.out.println(...)`.

Mulai **Java 25 (JEP 512 — fitur resmi GA)**, Java menyederhanakan langkah awal lewat dua fitur yang bekerja bersama:

1. **Compact source files:** Di dalam satu file `.java` mandiri tanpa deklarasi `package` maupun pembungkus `class`, Anda cukup menulis variabel dan method langsung di level file. Di balik layar compiler menciptakan sebuah *implicit class* anonim untuk file tersebut.
2. **Instance `main` method & kelas `java.lang.IO`:** Method masuk tidak lagi wajib `public`, `static`, atau menerima parameter `(String[] args)` bila tidak memakainya. Cukup `void main()` saja, dan untuk mencetak ke konsol tersedia kelas baru `java.lang.IO` (`IO.println(...)`, `IO.print(...)`, `IO.readln(...)`) yang otomatis diimpor tanpa perlu menulis `import` atau `System.out`.

```java
// File: compact/HaloNasabah.java
// Compact source file (Java 25 / JEP 512): tanpa deklarasi class dan memakai java.lang.IO.

import java.math.BigDecimal;
import java.text.NumberFormat;
import java.util.Locale;

void main() {
    String namaNasabah = "Siti Rahmawati";
    String nomorRekening = "1001-0001-01";
    BigDecimal saldoAwal = new BigDecimal("2500000");
    BigDecimal setoran = new BigDecimal("750000");
    BigDecimal saldoAkhir = saldoAwal.add(setoran);

    NumberFormat rupiah = NumberFormat.getCurrencyInstance(Locale.of("id", "ID"));
    IO.println("=== Ringkasan Tabungan · Bank Rekaan Nusantara ===");
    IO.println("Nasabah : " + namaNasabah);
    IO.println("Rekening: " + nomorRekening);
    IO.println("Saldo   : " + rupiah.format(saldoAkhir));
}
```

Kapan memakai gaya ringkas vs gaya klasik? **Compact source file** ideal untuk belajar konsep dasar di satu berkas, membuat skrip utilitas internal satu file, atau prototipe cepat. Sebaliknya, begitu sebuah aplikasi tumbuh melebihi satu file yang perlu di-import oleh kelas lain, diuji dengan JUnit, atau di-package menjadi aplikasi Spring Boot, Anda **harus** memakai deklarasi `package` dan `class` eksplisit yang jelas batas visibilitasnya.

### Debugging dasar di IntelliJ IDEA dan VS Code

Membaca kode yang berjalan langkah demi langkah jauh lebih cepat menemukan akar bug dibanding menebar `System.out.println` ke puluhan file:

- **IntelliJ IDEA:** Klik margin kiri sebelah nomor baris untuk menyalakan titik merah (**breakpoint**), klik ikon serangga hijau (*Debug*) sebelah method `main`, lalu pakai **F8 (*Step Over*)** untuk maju satu baris, **F7 (*Step Into*)** untuk masuk ke method yang dipanggil, **F9 (*Resume*)** untuk melanjut ke breakpoint berikutnya, serta **Alt+F8 (*Evaluate Expression*)** guna mencoba perhitungan ekspresi `saldo.add(setoran)` tepat di tengah status jeda saat runtime.
- **VS Code (Extension Pack for Java):** Klik margin kiri untuk memasang breakpoint (`F9`), tekan **F5** pada berkas `.java` (atau klik lens *Debug* di atas method `main`), lalu pantau panel **Variables** dan **Call Stack** dengan pintasan **F10** (*Step Over*) dan **F11** (*Step Into*).

---

## Praktik

Semua berkas contoh modul ini tersedia lengkap di folder [kode/](kode/README.md). Ketik ulang berkas contoh di direktori latihan Anda masing-masing agar terbiasa dengan sintaks Java dan perintah terminal, baru cocokkan dengan `kode/`.

### Langkah 1 · Memastikan JDK 25 aktif di sesi terminal

Jalankan pemeriksaan berikut di PowerShell 7 untuk memastikan compiler, runtime, dan `JAVA_HOME` menunjuk ke JDK 25:

```powershell
$env:JAVA_HOME
java --version
javac --version
```

> [!NOTE]
> Jika `$env:JAVA_HOME` sudah menunjuk ke JDK 25 tetapi `java --version` masih menampilkan versi lama akibat entri Oracle `javapath` di System `PATH`, jalankan langkah perbaikan permanen di [SETUP.md bagian 5.6](../../../SETUP.md#56-jebakan-folder-oracle-javapath-mendahului-path-user), atau untuk sementara di sesi PowerShell aktif saja ketik: `$env:Path = "$env:JAVA_HOME\bin;$env:Path"`.

### Langkah 2 · Menjalankan program Java 25 (*compact source file*)

Simpan berkas `compact/HaloNasabah.java` seperti yang sudah Anda lihat di bagian Konsep sebelumnya. Perhatikan kita tetap memodelkan saldo rekening memakai `BigDecimal` dari string literal (`new BigDecimal("2500000")`) untuk menjaga presisi angka perbankan. Jalankan file tersebut langsung dari terminal tanpa memanggil `javac`:

```powershell
java .\compact\HaloNasabah.java
```

Hasil yang diharapkan:

```text
=== Ringkasan Tabungan · Bank Rekaan Nusantara ===
Nasabah : Siti Rahmawati
Rekening: 1001-0001-01
Saldo   : Rp3.250.000,00
```

### Langkah 3 · Kompilasi ber-package dengan `javac` dan mengintip bytecode `javap`

Sekarang buat file `klasik/src/com/example/belajar/persiapan/RingkasanRekening.java` dengan struktur `package` penuh yang akan Anda temui di seluruh project backend Java:

```java
// File: klasik/src/com/example/belajar/persiapan/RingkasanRekening.java
// Struktur class klasik ber-package yang dipakai pada project tim dan Spring Boot.

package com.example.belajar.persiapan;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;

public final class RingkasanRekening {
    private static final ZoneId ZONA_WIB = ZoneId.of("Asia/Jakarta");
    private static final DateTimeFormatter FORMAT_WAKTU =
        DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");

    public static void main(String[] args) {
        String nomorRekening = args.length > 0 ? args[0] : "1001-0001-01";
        BigDecimal saldo = new BigDecimal("5250000.00");
        Instant waktuUtc = Instant.now();
        String waktuWib = waktuUtc.atZone(ZONA_WIB).format(FORMAT_WAKTU);

        System.out.println("Nomor Rekening : " + nomorRekening);
        System.out.println("Saldo (IDR)    : " + saldo.toPlainString());
        System.out.println("Runtime Java   : " + System.getProperty("java.version"));
        System.out.println("Waktu UTC      : " + waktuUtc);
        System.out.println("Waktu WIB      : " + waktuWib + " WIB");
    }
}
```

Compile source ke folder output terpisah (`out`), jalankan class-nya dengan menyebut nama package lengkap, lalu periksa bytecode hasil kompilasinya dengan `javap -c`:

```powershell
mkdir out -Force | Out-Null
javac -d .\out .\klasik\src\com\example\belajar\persiapan\RingkasanRekening.java
java -cp .\out com.example.belajar.persiapan.RingkasanRekening 1009-8888-01
javap -c -cp .\out com.example.belajar.persiapan.RingkasanRekening
```

Pada keluaran `javap -c`, Anda akan melihat daftar instruksi bytecode yang dihasilkan oleh `javac` untuk method `main` (seperti `new java/math/BigDecimal`, `ldc`, dan `invokestatic`).

### Langkah 4 · Eksekusi multi-file langsung dan sesi JShell

Untuk menguji program multi-file tanpa build tool terlebih dahulu, siapkan dua file di `multi-file/src/`: `FormatRupiah.java` dan `SimulasiSetoran.java`:

```java
// File: multi-file/src/FormatRupiah.java

import java.math.BigDecimal;
import java.text.NumberFormat;
import java.util.Locale;

public final class FormatRupiah {
    private FormatRupiah() {}

    public static String format(BigDecimal nominal) {
        NumberFormat formatter = NumberFormat.getCurrencyInstance(Locale.of("id", "ID"));
        return formatter.format(nominal);
    }
}
```

```java
// File: multi-file/src/SimulasiSetoran.java
// Sejak Java 22 (JEP 458), menjalankan file utama ini otomatis men-compile FormatRupiah.java.

import java.math.BigDecimal;

public final class SimulasiSetoran {
    public static void main(String[] args) {
        BigDecimal saldo = new BigDecimal("1500000");
        BigDecimal setoran = args.length > 0 ? new BigDecimal(args[0]) : new BigDecimal("500000");
        BigDecimal saldoBaru = saldo.add(setoran);

        System.out.println("Saldo awal : " + FormatRupiah.format(saldo));
        System.out.println("Setoran    : " + FormatRupiah.format(setoran));
        System.out.println("Saldo akhir: " + FormatRupiah.format(saldoBaru));
    }
}
```

Jalankan langsung `SimulasiSetoran.java` beserta argumen nominal `250000`:

```powershell
java .\multi-file\src\SimulasiSetoran.java 250000
```

Selanjutnya, uji **JShell** dengan menjalankan berkas skrip `jshell-demo.jsh` (atau ketik `jshell` tanpa argumen untuk mode interaktif lalu keluar memakai `/exit`):

```java
// File: jshell-demo.jsh
// Skrip contoh untuk sesi interaktif JShell (Java 25).
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.ZoneId;

var pokok = new BigDecimal("10000000");
var bungaTahunan = new BigDecimal("0.0365");
var bungaHarian = pokok.multiply(bungaTahunan).divide(new BigDecimal("365"), 2, RoundingMode.HALF_UP);
IO.println("Bunga harian (10jt @ 3.65%/thn): Rp " + bungaHarian.toPlainString());
IO.println("Zona WIB sekarang: " + Instant.now().atZone(ZoneId.of("Asia/Jakarta")));
/exit
```

```powershell
jshell .\jshell-demo.jsh
```

### Menjalankan dan menguji

Dari folder `kode/` modul ini, jalankan `uji.ps1` yang secara otomatis mencari JDK 25, mengompilasi ke direktori sementara, dan memverifikasi keempat contoh di `kode/` serta keempat solusi di `solusi/`:

```powershell
pwsh -NoProfile -File .\uji.ps1
```

Keluaran yang diharapkan:

```text
LULUS  kode/compact/HaloNasabah.java (JEP 512 + IO.println)
LULUS  kode/klasik (javac + java + javap -c)
LULUS  kode/multi-file/SimulasiSetoran.java (JEP 458)
LULUS  kode/jshell-demo.jsh
LULUS  solusi/latihan-1 (KartuNasabah.java compact)
LULUS  solusi/latihan-2 (KalkulatorBungaHarian)
LULUS  solusi/latihan-3 (RekapMutasi multi-file)
LULUS  solusi/latihan-4 (ValidasiPembukaanRekening)
SEMUA LULUS (8/8 pemeriksaan Modul 01 Java).
```

---

## Konvensi & best practice production

1. **Pisahkan direktori sumber (`src/`) dari direktori hasil kompilasi (`out/` atau `target/`).** Jangan pernah menjalankan `javac` di folder yang sama dengan file `.java` tanpa `-d`, karena file `.class` akan berserakan di antara kode sumber dan rawan ikut ter-commit ke Git. Di project Maven (dibahas di Modul 14), seluruh bytecode otomatis masuk ke folder `target/`.
2. **Nama folder wajib mengikuti hierarki `package` dan nama file publik wajib sama persis dengan nama `class`.** Class `public final class RingkasanRekening` di `package com.example.belajar.persiapan;` wajib disimpan di jalur `com/example/belajar/persiapan/RingkasanRekening.java`. Aturan ini menjaga navigasi codebase besar tetap seragam lintas IDE dan CI.
3. **Gunakan `BigDecimal` dari `String` untuk seluruh kalkulasi keuangan perbankan dan `Instant` (UTC) untuk stempel waktu.** Meskipun `new BigDecimal(0.1)` tampak ringkas, literal `0.1` adalah `double` biner yang sudah cacat presisinya sebelum sempat diterima konstruktor `BigDecimal`! Selalu tulis `new BigDecimal("0.1")`.
4. **Pastikan build CI mengunci versi target bytecode dan memakai Maven Wrapper (`./mvnw`).** Seperti dijelaskan di [SETUP.md](../../../SETUP.md#maven-wrapper), mengunci versi JDK di CI dan memakai wrapper menghindari kasus *"jalan di laptop saya, gagal di server CI"*.

> [!IMPORTANT]
> **Di production:** server build dan container Docker tidak mengandalkan `PATH` manual laptop Anda. Image runtime memakai base JDK/JRE spesifik yang di-pin (misalnya Eclipse Temurin JDK 25 untuk build stage dan runtime minimal non-root untuk final stage), sementara berkas `.class` hasil kompilasi dikemas bersama dependency ke dalam JAR/artefak yang tidak pernah di-edit langsung di server.

> [!NOTE]
> **Yang baru di versi berikutnya:** Java 27 (rilis non-LTS September 2026) membawa pembaruan tambahan setelah Java 25. Karena ekosistem perbankan dan enterprise menuntut dukungan jangka panjang serta kestabilan upgrade lintas tahun, seluruh materi inti di track Spring Boot tetap memakai **Java 25 LTS** sebagai baseline utama.

---

## Kesalahan umum (anti-pattern)

### 1. Menjalankan `java RingkasanRekening.class` atau lupa nama package saat `-cp`

Pemula yang baru beralih dari C/Python kerap menyertakan akhiran `.class` atau jalur folder file saat memanggil JVM setelah kompilasi.

```powershell
# Salah: menyertakan path folder & ekstensi .class, atau tidak menyertakan nama package lengkap
java .\out\com\example\belajar\persiapan\RingkasanRekening.class
java -cp .\out RingkasanRekening
```

Akibatnya, JVM melempar error klasik `Error: Could not find or load main class ...` (`ClassNotFoundException` atau `NoClassDefFoundError`), karena argumen setelah `-cp` haruslah **nama class lengkap termasuk package-nya** memakai pemisah titik `.`.

```powershell
# Benar: arahkan classpath ke root folder output lalu panggil <package>.<NamaClass> tanpa .class
java -cp .\out com.example.belajar.persiapan.RingkasanRekening
```

### 2. Mengirim angka `double` ke konstruktor `BigDecimal`

Kesalahan ini terlihat sepele saat kompilasi (karena sama-sama lolos build tanpa warning!), namun merusak akurasi angka transaksi tabungan atau suku bunga.

```java
// Pseudo-code (salah): memasukkan literal double ke BigDecimal!
BigDecimal sukuBunga = new BigDecimal(0.0365);
```

Akibatnya, nilai di memori menjadi `0.036500000000000002164934898019055356271564960479736328125` sebelum operasi perkalian pertama pun dimulai.

```java
// Benar: konstruktor BigDecimal wajib menerima String literal eksak
BigDecimal sukuBunga = new BigDecimal("0.0365");
```

### 3. Menganggap *compact source file* bisa di-import dari class lain atau mencampur dua `main` berbenturan

Sebagian pengembang baru mencoba memakai file tanpa deklarasi class (`HaloNasabah.java`) lalu memanggilnya dari class ber-package di project multi-file.

```java
// Pseudo-code (salah): menaruh `package` di compact source file lalu berharap bebas deklarasi class
package com.example.belajar;
void main() { IO.println("Tidak valid!"); }
```

Akibatnya, compiler menolak (`class, interface, enum, or record expected`): *compact source file* JEP 512 secara spesifikasi tidak boleh memiliki deklarasi `package` dan class implisitnya tidak dimaksudkan untuk di-import oleh berkas eksternal.

```java
// Benar: bila file butuh package atau ingin dipakai ulang oleh file lain, tulis class & package eksplisit
package com.example.belajar.persiapan;

public final class LayananSaldo {
    public static void cetak() {
        System.out.println("Saldo valid");
    }
}
```

> [!WARNING]
> **Jebakan:** di Windows, jangan biarkan folder `Oracle\Java\javapath` atau `java8path` tertinggal di System `PATH` sementara Anda merasa sudah menyetel `JAVA_HOME` ke JDK 25! Anda akan berhadapan dengan pesan misterius `UnsupportedClassVersionError: ... class file version 69.0, this version of the Java Runtime only recognizes class file versions up to 52.0` (`52.0` = Java 8, `69.0` = Java 25). Selalu cocokkan ketiga perintah `java --version`, `javac --version`, dan `$env:JAVA_HOME`.

---

## Di dunia nyata

Dalam ekosistem perbankan, telekomunikasi, dan BUMN di Indonesia, kestabilan platform Java bertumpu pada arsitektur JVM dan disiplin tooling ini:

- **Peran `javap` dan kesesuaian versi bytecode:** Saat terjadi masalah upgrade library di pipeline korporasi (misalnya dependency pihak ketiga menargetkan Java 21 sementara project memakai Java 25), memahami angka *class file version* di bytecode mempercepat diagnosis tanpa perlu menerka.
- **Standar ketelitian uang dan waktu sejak hari pertama:** Layanan *payment hub*, *loan origination*, dan *core ledger* selalu memaksakan `BigDecimal` (dengan `RoundingMode` eksplisit sesuai aturan akuntansi bank) serta penyimpanan UTC (`Instant`) di backend sebelum ditampilkan menurut zona nasabah. Membiasakan tipe ini sejak program baris pertama membuat transisi ke domain perbankan di Spring Boot terasa alami.
- **JShell & file tunggal untuk investigasi:** Engineer senior kerap menggunakan JShell untuk memverifikasi pola `DateTimeFormatter` standar ISO/BI atau perilaku encoding karakter pesan ISO 8583 sebelum menuliskan kode unit test penuh di dalam project Maven.

---

## Latihan

Kerjakan seluruh latihan di folder pribadi Anda di luar folder `kode/` dan `solusi/`. Setelah selesai mencoba dan memverifikasi hasilnya, bandingkan dengan solusi referensi di [solusi/latihan-1/](solusi/latihan-1/README.md) sampai `latihan-4/`.

1. **[Dasar]** Tulis program *compact source file* (`KartuNasabah.java`) memakai fitur Java 25 (`void main()` dan `IO.println`) tanpa deklarasi `class` atau `package` yang menyimpan nama nasabah fiktif, jenis produk `Tabungan Rencana`, rekening `1002-0045-12`, dan saldo `BigDecimal`, lalu mencetak status `[AKTIF]` bila saldo `>= 500000` atau `[DI BAWAH MINIMUM]` jika kurang.
   - *Kriteria selesai:* perintah `java .\KartuNasabah.java` berjalan langsung tanpa error dan mencetak `[AKTIF]` pada saldo `3750000`.
2. **[Menengah]** Buat program ber-package `com.example.belajar.persiapan.KalkulatorBungaHarian` yang di-compile dengan `javac -d` dan dijalankan lewat `java -cp`. Program menerima 2 argumen CLI (`<saldo>` dan `<sukuBungaPersen>`), lalu menghitung bunga harian `(saldo * (persen / 100)) / 365` memakai `BigDecimal` dengan pembulatan eksplisit `RoundingMode.HALF_UP` hingga 2 angka di belakang koma. Tolak argumen kurang, negatif, atau bukan angka dengan pesan ke `System.err` dan `System.exit(1)`.
   - *Kriteria selesai:* memanggil `10000000 3.65` menghasilkan bunga harian tepat `1000.00`; memanggil tanpa argumen mengembalikan exit code `1`.
3. **[Menengah]** Buat program multi-file ber-package (`Mutasi.java` berupa `record` dan `RekapMutasi.java`) yang menghitung saldo akhir tabungan dari daftar mutasi KREDIT/DEBIT menggunakan `BigDecimal`, serta mengonversi stempel waktu `Instant` (UTC) setiap mutasi ke waktu `Asia/Jakarta` (WIB) saat dicetak.
   - *Kriteria selesai:* kedua file di-compile ke folder output terpisah (`javac -d`) dan eksekusi `RekapMutasi` mencetak saldo akhir `Rp 2325000.00` beserta jam WIB yang benar (+7 jam dari UTC).
4. **[Tantangan]** Buat validator CLI pembukaan rekening `ValidasiPembukaanRekening` (`package com.example.belajar.persiapan`) yang menerima `<nikFiktif16Digit>` dan `<setoranAwal>`. Program wajib memakai exit code deterministik: `1` jika NIK bukan tepat 16 digit angka atau format setoran invalid, `2` jika setoran awal di bawah minimum `Rp 100000`, dan `0` jika lolos seluruh syarat. Jalankan `javap -c` pada hasil `.class`-nya untuk melihat instruksi bytecode yang memanggil method `BigDecimal.compareTo`.
   - *Kriteria selesai:* `3171` menghasilkan exit code `1`, `3171000000000001 50000` menghasilkan exit code `2`, `3171000000000001 250000` mencetak `DISETUJUI:` dengan exit code `0`, dan `javap -c` berhasil menampilkan bytecode kelas.

---

## Ringkasan

- **JDK** menyatukan **JVM**, library standar, dan tool developer (`javac`, `javap`, `jshell`, `jlink`). Developer wajib memasang JDK (dalam kurikulum ini **Eclipse Temurin 25 LTS**).
- `javac` mengompilasi `.java` ke **bytecode** portabel `.class`, lalu **HotSpot JVM** memuatnya melalui ClassLoader dan meng-compile *hot path* ke kode mesin native melalui JIT compiler (`C1`/`C2`).
- Java 25 GA menghadirkan *compact source files* dan `java.lang.IO` untuk eksperimen cepat, sementara aplikasi multi-file, testable, dan Spring Boot tetap memakai deklarasi `package` serta `class` eksplisit.
- `javac -d` memisahkan berkas `.class` dari `.java`, dan `java -cp` wajib menerima nama package plus nama class lengkap.
- Nilai uang sejak hari pertama memakai `BigDecimal` dari `String`, dan waktu dihitung dari `Instant` (UTC).

---

## Referensi resmi

- [JDK 25 documentation](https://docs.oracle.com/en/java/javase/25/)
- [JEP 512: Compact Source Files and Instance Main Methods (Java 25)](https://openjdk.org/jeps/512)
- [JEP 458: Launch Multi-File Source-Code Programs](https://openjdk.org/jeps/458)
- [JShell User's Guide](https://docs.oracle.com/en/java/javase/25/jshell/)
- [The `javac`, `java`, and `javap` Command Reference (JDK 25)](https://docs.oracle.com/en/java/javase/25/docs/specs/man/index.html)

---

[Bagian I](../README.md) · [Silabus](../../../SILABUS.md) · [02 · Variabel, tipe data & operator](../02-variabel-tipe-data-dan-operator/README.md) →
