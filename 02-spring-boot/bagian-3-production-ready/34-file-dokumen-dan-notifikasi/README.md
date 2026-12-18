# Modul 34 · File, dokumen & notifikasi

> **Track:** Spring Boot (Java) · **Bagian III:** Production-ready · **Level:** Menengah · **Estimasi:** ±5 jam
>
> **Prasyarat:** [Modul 31 · Background jobs & scheduling](../31-background-jobs-dan-scheduling/README.md), [Modul 32 · Messaging & event-driven](../32-messaging-dan-event-driven/README.md), service `seaweedfs` dan `mailpit` dari [infra](../../../infra/README.md) (untuk simulasi production)

Pada sistem inti **Bank Kenari (PT Bank Kenari Nusantara)**, transaksi keuangan tidak berhenti pada pembaruan saldo di tabel ledger. Setiap akhir bulan setelah proses End-of-Day (EOD) selesai, bank wajib menerbitkan e-statement PDF untuk setiap rekening aktif, menerima dokumen pendukung KYC seperti KTP atau NPWP dari nasabah secara aman, dan mengirimkan notifikasi transaksi maupun tautan unduhan melalui email tanpa risiko pengiriman ganda. Jika penanganan file masih memercayai ekstensi nama file, memuat seluruh dokumen ke memori `byte[]`, atau menyimpan file langsung di disk lokal kontainer, aplikasi akan rentan terhadap serangan upload berbahaya, `OutOfMemoryError`, dan hilangnya dokumen saat pod di-restart.

Modul ini membahas arsitektur production-ready untuk mengelola siklus hidup file, dokumen PDF, dan notifikasi email pada Spring Boot 4.2.0 / Java 25. Anda akan memvalidasi payload biner memakai magic-byte dan [stream](../../../05-lampiran/glosarium.md#stream) I/O, merancang penyimpanan stateless di [object storage](../../../05-lampiran/glosarium.md#object-storage) S3-compatible (SeaweedFS) dengan [signed URL](../../../05-lampiran/glosarium.md#signed-url) berumur 15 menit, menjaga privasi data nasabah agar NIK mentah tidak pernah tercetak pada e-statement PDF, serta membangun mekanisme notifikasi email yang [idempoten](../../../05-lampiran/glosarium.md#idempotency).

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Memvalidasi file upload berdasarkan magic-byte biner (`%PDF-` dan `\x89PNG`) serta menyalurkan unduhan berukuran besar melalui [stream](../../../05-lampiran/glosarium.md#stream) I/O (`StreamingResponseBody`) tanpa memuat seluruh payload ke heap JVM.
2. Merancang penyimpanan dokumen stateless ke [object storage](../../../05-lampiran/glosarium.md#object-storage) S3-compatible (SeaweedFS) dengan konvensi key terstruktur `statements/{yyyy}/{MM}/{accountNumber}.pdf` dan menerbitkan [signed URL](../../../05-lampiran/glosarium.md#signed-url) bertanda tangan HMAC-SHA256 berumur 15 menit yang dapat diuji secara deterministik menggunakan `Clock`.
3. Menerapkan sanitasi privasi pada dokumen e-statement PDF agar pola 16 digit NIK mentah tidak pernah bocor ke dalam dokumen yang dikirimkan ke nasabah, sekaligus memilih library PDF berlisensi ramah komersial (Apache PDFBox atau OpenPDF).
4. Membangun layanan notifikasi email yang [idempoten](../../../05-lampiran/glosarium.md#idempotency) berbasis `notificationKey` agar mekanisme retry pada job EOD atau consumer Kafka tidak memicu pengiriman email ganda ke nasabah.
5. Mengimplementasikan respons error standar [Problem Details](../../../05-lampiran/glosarium.md#problem-details) (`403 Forbidden`) untuk tautan unduhan yang kedaluwarsa atau memiliki signature tidak valid, serta membedakan simulasi in-memory lokal dari adapter SeaweedFS dan Mailpit di production.

## Konsep

### Masalah yang diselesaikan

Dalam operasional perbankan harian di **Bank Kenari (PT Bank Kenari Nusantara)**, tim backend menghadapi empat masalah klasik ketika menangani file dan notifikasi di lingkungan terdistribusi:

1. **Penyimpanan lokal membuat aplikasi stateful dan rapuh:** Menyimpan file PDF e-statement atau berkas KYC ke folder lokal seperti `/var/data/statements` bekerja di mesin pengembang, tetapi gagal begitu aplikasi di-deploy ke lebih dari satu instance kontainer di belakang load balancer. Permintaan download yang jatuh ke pod berbeda akan menghasilkan `404 Not Found`, dan seluruh dokumen hilang ketika kontainer di-redeploy.
2. **Buffer memori `byte[]` memicu kehabisan memori:** Jika 200 nasabah mengunduh e-statement berukuran 5 MB secara bersamaan dan controller membaca seluruh isi file ke `byte[]` sebelum mengirim respons HTTP, JVM membutuhkan sekitar 1 GB heap tambahan hanya untuk buffer sementara. Lonjakan trafik di awal bulan dapat langsung memicu `OutOfMemoryError` dan menjatuhkan pod.
3. **Validasi berbasis ekstensi dan `Content-Type` mudah dipalsukan:** Penyerang dapat mengganti nama file skrip HTML atau executable menjadi `ktp-nasabah.pdf` dan mengirimkan header `Content-Type: application/pdf`. Jika backend tidak memeriksa byte pembuka (magic-byte) di isi file dan tidak memasang header `X-Content-Type-Options: nosniff`, browser atau sistem internal bisa mengeksekusi konten berbahaya tersebut.
4. **Kebocoran NIK dan notifikasi ganda merusak kepercayaan nasabah:** E-statement sering kali diteruskan nasabah ke pihak ketiga untuk keperluan pengajuan kredit atau pelaporan pajak. Apabila 16 digit NIK mentah ikut tercetak di PDF, risiko penyalahgunaan identitas meningkat tajam. Di sisi lain, apabila job pengiriman email di-retry karena gangguan jaringan sementara atau rebalance consumer Kafka, nasabah dapat menerima lima email identik untuk satu transaksi yang sama.

Keempat masalah tersebut menuntut arsitektur yang memisahkan penyimpanan biner ke object storage, membatasi akses dengan tautan bertanda tangan berumur pendek, menyaring data pribadi sebelum rendering PDF, dan mencatat kunci deduplikasi untuk setiap notifikasi.

```mermaid
flowchart LR
    EOD["Job EOD Akhir Bulan"] --> GEN["Generate E-Statement PDF (Bebas NIK)"]
    GEN --> S3["Simpan ke SeaweedFS: statements/yyyy/MM/acc.pdf"]
    S3 --> SIGN["Terbitkan Presigned URL (TTL 15 Menit)"]
    SIGN --> DEDUP["Cek notificationKey (Idempoten)"]
    DEDUP -->|"Baru"| MAIL["Kirim Email via Mailpit / SMTP"]
    DEDUP -->|"Duplikat"| SKIP["Lewati Pengiriman Ulang"]
    MAIL --> DL["Nasabah Klik Tautan Unduh"]
    DL -->|"TTL <= 15 Menit & Signature Valid"| STREAM["Stream PDF + nosniff"]
    DL -->|"Kedaluwarsa / Signature Palsu"| E403["403 Forbidden (ProblemDetail)"]
```

### Stream I/O, batas ukuran, dan validasi magic-byte

Ketika client meng-upload berkas atau men-download dokumen, ada dua aspek yang harus dikendalikan sejak lapisan transport HTTP: konsumsi memori dan keaslian format biner.

Pada sisi **download**, memanggil `Files.readAllBytes(...)` atau menampung seluruh respons dari object storage ke dalam `byte[]` memang praktis untuk dokumen uji berukuran beberapa kilobyte. Namun di production, dokumen rekening koran tahunan atau lampiran audit dapat berukuran puluhan megabyte. Cara yang aman adalah menyalurkan byte secara bertahap menggunakan **stream** I/O. **Stream** dalam konteks I/O adalah aliran data sekuensial yang dibaca dan ditulis dalam potongan buffer kecil (misalnya 8 KB atau 64 KB) tanpa pernah memuat seluruh isi berkas ke memori utama sekaligus. Di Spring MVC, mekanisme ini diwakili oleh `StreamingResponseBody`, di mana kita menyalin `InputStream` dari object storage langsung ke `OutputStream` respons HTTP di dalam thread terpisah yang dikelola Spring. Alternatif yang lebih hemat bandwidth aplikasi adalah mengembalikan HTTP `302 Found` atau memberikan presigned URL SeaweedFS secara langsung kepada client sehingga trafik biner mengalir langsung antara client dan object storage tanpa melewati JVM.

Pada sisi **upload**, batas ukuran harus ditegakkan sebelum payload memenuhi disk sementara atau memori server. Di Spring Boot, kita mengonfigurasi `spring.servlet.multipart.max-file-size` (misalnya `5MB` untuk dokumen KYC) dan `spring.servlet.multipart.max-request-size` (misalnya `10MB`), serta menetapkan batas ukuran body pada reverse proxy (Nginx atau Ingress) agar payload raksasa ditolak di pinggir jaringan sebelum menyentuh aplikasi.

Setelah ukuran lolos, backend tidak boleh memercayai nama file atau header `Content-Type` dari client karena keduanya adalah input bebas yang dapat dimanipulasi. Sebagai gantinya, kita membaca beberapa byte pertama dari stream file untuk mencocokkan **magic-byte** (file signature), yaitu deretan byte tetap di awal berkas yang ditetapkan oleh spesifikasi format tersebut:

| Format Dokumen | Magic-byte (Hex) | Representasi ASCII / Catatan | Panjang Minimal |
|---|---|---|---|
| PDF | `25 50 44 46 2D` | `%PDF-` (diikuti nomor versi seperti `1.4` atau `1.7`) | 5 byte |
| PNG | `89 50 4E 47` | `\x89PNG` (sering dilanjutkan `0D 0A 1A 0A`) | 4 byte |
| JPEG | `FF D8 FF` | Penanda Start of Image (`SOI`) diikuti marker segmen | 3 byte |

Selain validasi magic-byte, perhatikan dua kontrol keamanan pelengkap saat menyajikan atau menyimpan file:

- **Sanitasi nama file (cegah path traversal):** Jangan pernah menggabungkan `MultipartFile.getOriginalFilename()` langsung ke path penyimpanan. Nama file seperti `../../etc/passwd` dapat menimpa berkas sistem jika disimpan ke filesystem. Selalu generate object key baru secara deterministik di sisi server (misalnya UUID atau format `statements/{yyyy}/{MM}/{accountNumber}.pdf`).
- **Header respons HTTP yang aman:** Saat backend melayani unduhan langsung, selalu sertakan `X-Content-Type-Options: nosniff` agar browser tidak melakukan MIME-sniffing dan mengeksekusi payload sebagai HTML/JavaScript, serta `Content-Disposition: attachment; filename="..."` untuk memaksa browser mengunduh berkas alih-alih me-render skrip aktif di origin aplikasi.

Berikut implementasi pemeriksaan magic-byte pada proyek `kode/bank-files-notif`:

```java
// File: bank-files-notif/src/main/java/com/example/belajar/filesnotif/KenariStatementNotifService.java
    public boolean isValidMagicByte(byte[] bytes, String expectedType) {
        if (bytes == null || bytes.length < 5) {
            return false;
        }
        if ("PDF".equals(expectedType)) {
            return bytes[0] == '%' && bytes[1] == 'P' && bytes[2] == 'D' && bytes[3] == 'F' && bytes[4] == '-';
        }
        if ("PNG".equals(expectedType)) {
            return (bytes[0] & 0xFF) == 0x89 && bytes[1] == 'P' && bytes[2] == 'N' && bytes[3] == 'G';
        }
        return false;
    }
```

Perhatikan penggunaan masker bit `(bytes[0] & 0xFF) == 0x89` pada pengecekan PNG. Tipe `byte` di Java bersifat signed (`-128` hingga `127`), sehingga nilai heksadesimal `0x89` (desimal `137`) akan terbaca sebagai `-119` jika tidak di-mask dengan `0xFF` sebelum dibandingkan dengan literal `0x89` bertipe `int`.

### Object storage S3-compatible (SeaweedFS) dan presigned URL

**Object storage** adalah sistem penyimpanan data tidak terstruktur yang mengelola berkas sebagai object (terdiri atas data biner, metadata, dan kunci pengenal unik) di dalam bucket datar, bukan hierarki direktori sistem file POSIX. Protokol de facto untuk mengakses object storage di ekosistem cloud adalah Amazon S3 API. Di lingkungan pengembangan lokal pada repositori ini (`infra/`), kita memakai **SeaweedFS** karena ringan dijalankan lewat Docker Compose dan menyediakan endpoint S3-compatible sehingga kode Java yang memakai AWS SDK v2 (`S3Client` dan `S3Presigner`) dapat berjalan identik baik ke SeaweedFS lokal maupun ke Amazon S3 atau GCS/MinIO di cloud.

Mengapa tidak membuka bucket menjadi publik agar nasabah bisa langsung mengunduh e-statement? Karena rekening koran memuat data finansial sensitif (nomor rekening, nama nasabah, dan saldo akhir). Jika bucket bersifat publik, siapa pun yang menebak pola URL `statements/2026/06/9010000017.pdf` dapat mengunduh rekening koran nasabah lain.

Solusinya adalah menerbitkan **presigned URL** (atau [signed URL](../../../05-lampiran/glosarium.md#signed-url)), yaitu URL sementara yang memuat parameter kedaluwarsa (`exp`) dan tanda tangan kriptografis berbasis [HMAC](../../../05-lampiran/glosarium.md#hmac) (`sig`). HMAC (Hash-based Message Authentication Code) menghitung digest dari kombinasi `objectKey` dan timestamp kedaluwarsa memakai secret key yang hanya diketahui oleh server penerbit (atau SeaweedFS/S3). Ketika permintaan download masuk, server menghitung ulang HMAC untuk parameter yang diterima dan membandingkan hasilnya.

Tiga detail desain penting pada implementasi presigned URL di modul ini:

1. **TTL singkat (15 menit):** Tautan unduhan e-statement berisiko tersimpan di riwayat email, log proxy, atau aplikasi pesan nasabah. Membatasi masa berlaku menjadi 15 menit (900 detik) memperkecil jendela eksploitasi apabila tautan tersebut bocor.
2. **Perbandingan signature constant-time:** Di `KenariStatementNotifService`, verifikasi signature memakai `MessageDigest.isEqual(...)`, bukan `String.equals(...)`. `String.equals` berhenti seketika pada karakter pertama yang berbeda, sehingga secara teoritis membuka celah timing attack untuk menebak signature byte demi byte. `MessageDigest.isEqual` memeriksa seluruh array byte dalam waktu konstan.
3. **Abstraksi `Clock` untuk waktu UTC:** Semua perhitungan kedaluwarsa menggunakan `Instant.now(clock)` dalam zona UTC, bukan `LocalDateTime.now()`. Dengan meng-inject `java.time.Clock`, unit test dapat membekukan waktu di `2026-06-30T17:00:00Z`, memverifikasi tautan masih sah pada detik ke-899, lalu memajukan `Clock` ke detik ke-901 dan membuktikan server menolak dengan `403 Forbidden` tanpa perlu memanggil `Thread.sleep()`.

> [!NOTE]
> **Simulasi in-memory vs adapter S3 SeaweedFS:** Proyek contoh `kode/bank-files-notif` sengaja menyimpan payload PDF di dalam `ConcurrentHashMap<String, byte[]>` (`storage`) dan menandatangani URL internal `/api/v1/statements/download` dengan `Mac.getInstance("HmacSHA256")` agar seluruh skenario dapat dijalankan dan diuji secara offline tanpa ketergantungan Docker atau jaringan. Pada sistem production Bank Kenari (Capstone M2), `storage.put(...)` diganti dengan `S3Client.putObject(...)` dan penerbitan URL memakai `S3Presigner.presignGetObject(...)` yang mengarah ke endpoint SeaweedFS.

```java
// File: bank-files-notif/src/main/java/com/example/belajar/filesnotif/KenariStatementNotifService.java
    public byte[] downloadStatement(String key, long expEpochSec, String sig) {
        if (Instant.now(clock).getEpochSecond() > expEpochSec) {
            throw new SecurityException("Presigned URL sudah kedaluwarsa melewati 15 menit");
        }
        String expected = signKeyAndExpiry(key, expEpochSec);
        if (sig == null || !MessageDigest.isEqual(expected.getBytes(StandardCharsets.UTF_8), sig.getBytes(StandardCharsets.UTF_8))) {
            throw new SecurityException("Signature presigned URL tidak valid");
        }
        byte[] data = storage.get(key);
        if (data == null) {
            throw new IllegalArgumentException("Dokumen tidak ditemukan: " + key);
        }
        return data;
    }
```

### Generasi e-statement PDF dan perlindungan privasi

Pada akhir bulan, proses batch EOD Bank Kenari menghasilkan dokumen e-statement untuk setiap rekening tabungan yang aktif dengan konvensi object key `statements/{yyyy}/{MM}/{accountNumber}.pdf`. Mengapa format key ini dipilih? Karena pengelompokan berdasarkan tahun (`yyyy`) dan bulan (`MM`) memudahkan penerapan retention policy atau lifecycle rule di object storage (misalnya memindahkan arsip di atas 2 tahun ke tier penyimpanan dingin atau menghapus berkas setelah masa retensi regulasi berakhir), sekaligus mencegah satu direktori/prefix menampung jutaan file sekaligus.

Dari sisi kepatuhan dan perlindungan data pribadi (selaras prinsip UU Pelindungan Data Pribadi / UU PDP), dokumen e-statement yang dikirim lewat email tidak boleh mencantumkan informasi identitas kependudukan penuh seperti **16 digit NIK**. Jika nasabah meneruskan file PDF rekening koran ke pihak luar (misalnya agen properti atau vendor) untuk verifikasi penghasilan, pencantuman NIK lengkap memperbesar risiko pencurian identitas. Oleh karena itu, layanan generasi e-statement di Bank Kenari hanya menampilkan nomor rekening (10 digit, misalnya `9010000017`), nama nasabah, dan ringkasan saldo/mutasi. Sebagai lapisan pengaman tambahan (defense in depth), service menerapkan pemeriksaan regex `Pattern.compile("\\b\\d{16}\\b")` sebelum menyimpan atau menyusun dokumen, dan langsung menggagalkan proses dengan `IllegalStateException` bila pola 16 digit NIK terdeteksi di konten teks.

```java
// File: bank-files-notif/src/main/java/com/example/belajar/filesnotif/KenariStatementNotifService.java
    private static final Pattern RAW_NIK_PATTERN = Pattern.compile("\\b\\d{16}\\b");
// ...
    public StatementResult generateStatement(String yyyy, String mm, String accountNumber, String customerName, long endingBalance) {
        String key = "statements/" + yyyy + "/" + mm + "/" + accountNumber + ".pdf";
        String bodyText = "BANK KENARI E-STATEMENT | REK=" + accountNumber + " | NAMA=" + customerName + " | SALDO=" + endingBalance;
        if (RAW_NIK_PATTERN.matcher(bodyText).find()) {
            throw new IllegalStateException("NIK mentah dilarang muncul di e-statement PDF");
        }
        byte[] pdfBytes = ("%PDF-1.4\n% " + bodyText + "\n%%EOF\n").getBytes(StandardCharsets.UTF_8);
        storage.put(key, pdfBytes);

        long exp = Instant.now(clock).plus(Duration.ofMinutes(15)).getEpochSecond();
        String sig = signKeyAndExpiry(key, exp);
        String url = "/api/v1/statements/download?key=" + key + "&exp=" + exp + "&sig=" + sig;
        return new StatementResult(key, url, exp);
    }
```

Ketika beralih dari generator PDF minimal di atas ke dokumen PDF multi-halaman dengan tabel mutasi, logo bank, dan tipografi di production, pemilihan library Java perlu mempertimbangkan **aspek lisensi komersial**:

- **Apache PDFBox** (lisensi Apache 2.0) dan **OpenPDF** (lisensi LGPL / MPL, fork dari iText versi awal sebelum perubahan lisensi) aman dipakai untuk proyek komersial dan internal tanpa biaya lisensi per server atau kewajiban membuka source code aplikasi Anda.
- **iText 7/8/9 (iText Core)** memakai skema dual-license **AGPL v3** dan lisensi komersial berbayar. Jika Anda memakai versi AGPL pada layanan SaaS atau aplikasi bank tertutup tanpa membeli lisensi komersial, Anda terikat kewajiban mendistribusikan source code aplikasi. Karena itu, di jalur utama kurikulum ini kita merekomendasikan OpenPDF atau Apache PDFBox (atau JasperReports untuk template laporan kompleks yang berlisensi LGPL), dan mencatat iText hanya sebagai opsi apabila perusahaan memang memiliki kontrak lisensi komersial.

### Notifikasi email idempoten dan pemisahan jalur offline vs SMTP/Mailpit

Notifikasi perbankan (peringatan transaksi debit/kredit maupun pengiriman tautan e-statement bulanan) hampir selalu dipicu secara asinkron dari consumer Kafka (Modul 32) atau step Spring Batch (Modul 31). Dalam arsitektur pesan terdistribusi yang menjamin *at-least-once delivery*, pesan yang sama dapat dikirim ulang oleh broker atau job yang di-restart setelah kegagalan parsial.

Tanpa mekanisme **idempotency**, nasabah akan menerima email ganda atau berkali-kali untuk satu event yang sama. Solusinya adalah mewajibkan setiap permintaan notifikasi membawa `notificationKey` yang deterministik dan unik untuk satu konteks bisnis—misalnya `ESTMT:2026-06:9010000017` untuk notifikasi e-statement bulan Juni 2026 pada rekening `9010000017`, atau `TXN:<transactionId>:EMAIL` untuk notifikasi transaksi.

Pada proyek contoh `kode/bank-files-notif`, deduplikasi dan pengiriman email disimulasikan secara in-memory agar test berjalan instan tanpa server SMTP eksternal:

```java
// File: bank-files-notif/src/main/java/com/example/belajar/filesnotif/KenariStatementNotifService.java
    private final Set<String> sentNotificationKeys = ConcurrentHashMap.newKeySet();
    private final List<String> mailpitOutbox = Collections.synchronizedList(new ArrayList<>());
// ...
    public boolean sendNotificationOnce(String notificationKey, String recipientEmail, String subject) {
        if (!sentNotificationKeys.add(notificationKey)) {
            return false;
        }
        mailpitOutbox.add(recipientEmail + "|" + subject);
        return true;
    }
```

Penting untuk memahami perbedaan tegas antara simulasi offline ini dengan implementasi production di Capstone M2:

| Komponen | Simulasi Offline (`kode/bank-files-notif`) | Production / Capstone M2 |
|---|---|---|
| Penyimpanan kunci deduplikasi | `ConcurrentHashMap.newKeySet()` di memori JVM (hilang saat restart) | Tabel PostgreSQL `processed_event` atau `notification_log` dengan `UNIQUE(notification_key)` |
| Pengiriman email | Menambah string ke `List<String> mailpitOutbox` | `JavaMailSender` (`spring-boot-starter-mail`) ke Mailpit SMTP (dev/staging) atau SMTP relay terenkripsi TLS (production) |
| Object storage PDF | `ConcurrentHashMap<String, byte[]>` di memori | SeaweedFS S3 API (lokal/staging) atau AWS S3 via `S3Client` & `S3Presigner` |

Di production, penyisipan `notificationKey` ke tabel `notification_log` dengan constraint `UNIQUE` (atau pola `INSERT ... ON CONFLICT DO NOTHING`) memastikan bahwa bahkan jika dua instance `notification-service` menerima event Kafka yang sama dalam milidetik yang identik, hanya satu instance yang berhasil mencatat kunci tersebut dan mengirimkan email via `JavaMailSender`.

## Praktik

Pada bagian ini kita menelusuri seluruh struktur proyek `bank-files-notif` di folder [`kode/`](kode/README.md) dan memverifikasi perilakunya dengan Maven test runner.

### Langkah 1 · Menyiapkan project dan dependency

Struktur folder proyek `bank-files-notif` mengikuti konvensi standar Spring Boot Maven dengan pemisahan paket `com.example.belajar.filesnotif`:

```text
kode/
├── README.md
├── uji.ps1
└── bank-files-notif/
    ├── pom.xml
    ├── mvnw.cmd
    └── src/
        ├── main/java/com/example/belajar/filesnotif/
        │   ├── BankFilesNotifApplication.java
        │   ├── KenariFilesNotifController.java
        │   └── KenariStatementNotifService.java
        └── test/java/com/example/belajar/filesnotif/
            └── BankFilesNotifApplicationTests.java
```

Periksa `pom.xml` untuk memastikan proyek memakai Spring Boot 4.2.0 dan Java 25 dengan dependency web MVC serta validasi:

```xml
<!-- File: bank-files-notif/pom.xml -->
    <parent>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-starter-parent</artifactId>
        <version>4.2.0</version>
        <relativePath/>
    </parent>

    <groupId>com.example.belajar</groupId>
    <artifactId>bank-files-notif</artifactId>
    <version>0.1.0-SNAPSHOT</version>

    <properties>
        <java.version>25</java.version>
    </properties>

    <dependencies>
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-webmvc</artifactId>
        </dependency>
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-validation</artifactId>
        </dependency>
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-webmvc-test</artifactId>
            <scope>test</scope>
        </dependency>
    </dependencies>
```

Entrypoint aplikasi berada di `BankFilesNotifApplication.java` yang mengaktifkan auto-configuration Spring Boot:

```java
// File: bank-files-notif/src/main/java/com/example/belajar/filesnotif/BankFilesNotifApplication.java
package com.example.belajar.filesnotif;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class BankFilesNotifApplication {
    public static void main(String[] args) {
        SpringApplication.run(BankFilesNotifApplication.class, args);
    }
}
```

### Langkah 2 · Implementasi service: magic-byte, sanitasi NIK, presigned URL, dan notifikasi

Seluruh logika bisnis modul ini dikemas di `KenariStatementNotifService`. Perhatikan adanya dua constructor: constructor default dengan `@Autowired` yang memakai `Clock.systemUTC()` untuk runtime Spring Boot, dan constructor berparameter `Clock` (serta method `setClockForTest`) agar pengujian dapat mengendalikan waktu tanpa menunggu 15 menit secara nyata.

Berikut kode lengkap `KenariStatementNotifService.java`:

```java
// File: bank-files-notif/src/main/java/com/example/belajar/filesnotif/KenariStatementNotifService.java
package com.example.belajar.filesnotif;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;

@Service
public class KenariStatementNotifService {
    private static final Pattern RAW_NIK_PATTERN = Pattern.compile("\\b\\d{16}\\b");

    public record StatementResult(String objectKey, String presignedUrl, long expiresAtEpochSec) {}

    private Clock clock;
    private final Map<String, byte[]> storage = new ConcurrentHashMap<>();
    private final Set<String> sentNotificationKeys = ConcurrentHashMap.newKeySet();
    private final List<String> mailpitOutbox = Collections.synchronizedList(new ArrayList<>());
    private final String urlSecret = "kenari-presign-secret-key";

    @Autowired
    public KenariStatementNotifService() {
        this(Clock.systemUTC());
    }

    public KenariStatementNotifService(Clock clock) {
        this.clock = clock;
    }

    public boolean isValidMagicByte(byte[] bytes, String expectedType) {
        if (bytes == null || bytes.length < 5) {
            return false;
        }
        if ("PDF".equals(expectedType)) {
            return bytes[0] == '%' && bytes[1] == 'P' && bytes[2] == 'D' && bytes[3] == 'F' && bytes[4] == '-';
        }
        if ("PNG".equals(expectedType)) {
            return (bytes[0] & 0xFF) == 0x89 && bytes[1] == 'P' && bytes[2] == 'N' && bytes[3] == 'G';
        }
        return false;
    }

    public StatementResult generateStatement(String yyyy, String mm, String accountNumber, String customerName, long endingBalance) {
        String key = "statements/" + yyyy + "/" + mm + "/" + accountNumber + ".pdf";
        String bodyText = "BANK KENARI E-STATEMENT | REK=" + accountNumber + " | NAMA=" + customerName + " | SALDO=" + endingBalance;
        if (RAW_NIK_PATTERN.matcher(bodyText).find()) {
            throw new IllegalStateException("NIK mentah dilarang muncul di e-statement PDF");
        }
        byte[] pdfBytes = ("%PDF-1.4\n% " + bodyText + "\n%%EOF\n").getBytes(StandardCharsets.UTF_8);
        storage.put(key, pdfBytes);

        long exp = Instant.now(clock).plus(Duration.ofMinutes(15)).getEpochSecond();
        String sig = signKeyAndExpiry(key, exp);
        String url = "/api/v1/statements/download?key=" + key + "&exp=" + exp + "&sig=" + sig;
        return new StatementResult(key, url, exp);
    }

    public byte[] downloadStatement(String key, long expEpochSec, String sig) {
        if (Instant.now(clock).getEpochSecond() > expEpochSec) {
            throw new SecurityException("Presigned URL sudah kedaluwarsa melewati 15 menit");
        }
        String expected = signKeyAndExpiry(key, expEpochSec);
        if (sig == null || !MessageDigest.isEqual(expected.getBytes(StandardCharsets.UTF_8), sig.getBytes(StandardCharsets.UTF_8))) {
            throw new SecurityException("Signature presigned URL tidak valid");
        }
        byte[] data = storage.get(key);
        if (data == null) {
            throw new IllegalArgumentException("Dokumen tidak ditemukan: " + key);
        }
        return data;
    }

    public boolean sendNotificationOnce(String notificationKey, String recipientEmail, String subject) {
        if (!sentNotificationKeys.add(notificationKey)) {
            return false;
        }
        mailpitOutbox.add(recipientEmail + "|" + subject);
        return true;
    }

    public List<String> getMailpitOutbox() {
        return List.copyOf(mailpitOutbox);
    }

    public void setClockForTest(Clock clock) {
        this.clock = clock;
    }

    public void resetForTest() {
        this.clock = Clock.systemUTC();
        storage.clear();
        sentNotificationKeys.clear();
        mailpitOutbox.clear();
    }

    private String signKeyAndExpiry(String key, long exp) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(urlSecret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            String payload = key + "|" + exp;
            return HexFormat.of().formatHex(mac.doFinal(payload.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception ex) {
            throw new IllegalStateException(ex);
        }
    }
}
```

Perhatikan bagaimana `signKeyAndExpiry` menggabungkan `key + "|" + exp` sebelum di-sign dengan `HmacSHA256` dan dikonversi ke hex string memakai `HexFormat.of().formatHex(...)` (API standar sejak Java 17). Karena `key` dan `exp` sama-sama masuk ke dalam payload HMAC, mengubah `exp` atau mengganti `key` ke rekening nasabah lain pada URL akan langsung menghasilkan signature yang berbeda dan ditolak oleh `downloadStatement`.

### Langkah 3 · Endpoint REST dan respons Problem Details

`KenariFilesNotifController` mengekspos tiga endpoint di bawah `/api/v1`:

1. `POST /api/v1/statements/generate` — menerima `GenerateRequest` (Java `record`), membuat PDF bebas NIK, menyimpannya ke storage, dan mengembalikan `StatementResult` berisi `objectKey`, `presignedUrl`, dan `expiresAtEpochSec`.
2. `GET /api/v1/statements/download` — memverifikasi `key`, `exp`, dan `sig`, lalu mengembalikan byte PDF dengan header `Content-Type: application/pdf` dan `X-Content-Type-Options: nosniff`.
3. `POST /api/v1/notifications/send` — memanggil `sendNotificationOnce` dan mengembalikan status `sent` (`true` untuk pengiriman pertama, `false` untuk duplikat) beserta jumlah pesan di `outboxSize`.

Apabila `downloadStatement` melempar `SecurityException` (karena kedaluwarsa atau signature palsu), `@ExceptionHandler(SecurityException.class)` menerjemahkannya menjadi HTTP `403 Forbidden` dalam format [Problem Details](../../../05-lampiran/glosarium.md#problem-details) (RFC 9457):

```java
// File: bank-files-notif/src/main/java/com/example/belajar/filesnotif/KenariFilesNotifController.java
package com.example.belajar.filesnotif;

import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/v1")
public class KenariFilesNotifController {
    private final KenariStatementNotifService service;

    public KenariFilesNotifController(KenariStatementNotifService service) {
        this.service = service;
    }

    public record GenerateRequest(String yyyy, String mm, String accountNumber, String customerName, long endingBalance) {}
    public record NotifyRequest(String notificationKey, String recipientEmail, String subject) {}

    @PostMapping("/statements/generate")
    public KenariStatementNotifService.StatementResult generate(@RequestBody GenerateRequest body) {
        return service.generateStatement(body.yyyy(), body.mm(), body.accountNumber(), body.customerName(), body.endingBalance());
    }

    @GetMapping("/statements/download")
    public ResponseEntity<byte[]> download(
            @RequestParam String key,
            @RequestParam long exp,
            @RequestParam String sig
    ) {
        byte[] pdf = service.downloadStatement(key, exp, sig);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_TYPE, MediaType.APPLICATION_PDF_VALUE)
                .header("X-Content-Type-Options", "nosniff")
                .body(pdf);
    }

    @PostMapping("/notifications/send")
    public Map<String, Object> send(@RequestBody NotifyRequest body) {
        boolean sent = service.sendNotificationOnce(body.notificationKey(), body.recipientEmail(), body.subject());
        return Map.of("sent", sent, "outboxSize", service.getMailpitOutbox().size());
    }

    @ExceptionHandler(SecurityException.class)
    @ResponseStatus(HttpStatus.FORBIDDEN)
    public ProblemDetail handleForbidden(SecurityException ex) {
        ProblemDetail pd = ProblemDetail.forStatusAndDetail(HttpStatus.FORBIDDEN, ex.getMessage());
        pd.setTitle("Akses dokumen ditolak");
        return pd;
    }
}
```

### Langkah 4 · Menguji seluruh alur dengan MockMvc dan Clock

`BankFilesNotifApplicationTests` menguji integrasi penuh controller dan service lewat `MockMvc` tanpa menjalankan server eksternal. Pada test pertama (`pdfTanpaNikDanPresignedUrlKedaluwarsaSetelah15Menit`), kita memanggil `generate`, mengunduh dokumen melalui `presignedUrl` yang dikembalikan, memverifikasi header `Content-Type: application/pdf` serta magic-byte `%PDF-`, memastikan 16 digit NIK contoh tidak ada di isi PDF, lalu menggeser `Clock` sebesar `901` detik (`15 menit + 1 detik`) dan memastikan unduhan kedua ditolak dengan status `403 Forbidden`.

Test kedua (`magicByteDanNotifikasiIdempotenBerjalanBenar`) memverifikasi penolakan payload HTML yang menyamar sebagai PDF, penerimaan header biner PNG, serta deduplikasi `POST /api/v1/notifications/send` dengan `notificationKey` yang sama:

```java
// File: bank-files-notif/src/test/java/com/example/belajar/filesnotif/BankFilesNotifApplicationTests.java
package com.example.belajar.filesnotif;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class BankFilesNotifApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private KenariStatementNotifService service;

    @BeforeEach
    void reset() {
        service.resetForTest();
    }

    @Test
    void pdfTanpaNikDanPresignedUrlKedaluwarsaSetelah15Menit() throws Exception {
        Instant t0 = Instant.parse("2026-06-30T17:00:00Z");
        service.setClockForTest(Clock.fixed(t0, ZoneOffset.UTC));

        MvcResult res = mockMvc.perform(post("/api/v1/statements/generate")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"yyyy\":\"2026\",\"mm\":\"06\",\"accountNumber\":\"9010000017\",\"customerName\":\"Budi Santoso\",\"endingBalance\":10000000}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.objectKey").value("statements/2026/06/9010000017.pdf"))
                .andReturn();

        String json = res.getResponse().getContentAsString();
        Matcher m = Pattern.compile("\"presignedUrl\":\"([^\"]+)\"").matcher(json);
        assertTrue(m.find());
        String url = m.group(1);

        byte[] downloaded = mockMvc.perform(get(url))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Type", "application/pdf"))
                .andReturn()
                .getResponse()
                .getContentAsByteArray();

        assertTrue(service.isValidMagicByte(downloaded, "PDF"));
        assertFalse(new String(downloaded, StandardCharsets.UTF_8).contains("3171010101900001"));

        service.setClockForTest(Clock.fixed(t0.plusSeconds(901), ZoneOffset.UTC));
        mockMvc.perform(get(url))
                .andExpect(status().isForbidden());
    }

    @Test
    void magicByteDanNotifikasiIdempotenBerjalanBenar() throws Exception {
        assertFalse(service.isValidMagicByte("<html>not-pdf</html>".getBytes(StandardCharsets.UTF_8), "PDF"));
        assertTrue(service.isValidMagicByte(new byte[]{(byte) 0x89, 'P', 'N', 'G', 0x0D}, "PNG"));

        mockMvc.perform(post("/api/v1/notifications/send")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"notificationKey\":\"ESTMT:2026-06:9010000017\",\"recipientEmail\":\"budi@contoh.id\",\"subject\":\"E-Statement Juni\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sent").value(true))
                .andExpect(jsonPath("$.outboxSize").value(1));

        mockMvc.perform(post("/api/v1/notifications/send")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"notificationKey\":\"ESTMT:2026-06:9010000017\",\"recipientEmail\":\"budi@contoh.id\",\"subject\":\"E-Statement Juni\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sent").value(false))
                .andExpect(jsonPath("$.outboxSize").value(1));
    }
}
```

### Menjalankan dan menguji

Jalankan suite test menggunakan Maven Wrapper di PowerShell dari folder modul `34-file-dokumen-dan-notifikasi`:

```powershell
cd kode\bank-files-notif
.\mvnw.cmd test
```

Atau jalankan skrip verifikasi `uji.ps1` dari folder `kode/`:

```powershell
cd kode
pwsh -NoProfile -File .\uji.ps1
```

Hasil yang diharapkan pada terminal:

```text
[INFO] Tests run: 2, Failures: 0, Errors: 0, Skipped: 0, Time elapsed: 5.043 s -- in com.example.belajar.filesnotif.BankFilesNotifApplicationTests
[INFO] 
[INFO] Results:
[INFO] 
[INFO] Tests run: 2, Failures: 0, Errors: 0, Skipped: 0
[INFO] 
[INFO] ------------------------------------------------------------------------
[INFO] BUILD SUCCESS
[INFO] ------------------------------------------------------------------------
```

Jika Anda menjalankan `.\uji.ps1`, baris terakhir akan mencetak `LULUS bank-files-notif`.

## Konvensi & best practice production

1. **Struktur object key yang deterministik dan aman:** Pakai pola seperti `statements/{yyyy}/{MM}/{accountNumber}.pdf` atau `kyc/{customerId}/{uuid}.pdf` yang sepenuhnya disusun oleh backend. Jangan pernah menaruh nama file asli dari client atau data pribadi sensitif (seperti NIK atau nomor KTP) di dalam object key karena key object storage sering tercatat di access log server, metric, dan header HTTP.
2. **Externalize secret dan kredensial S3:** Pada proyek contoh di atas, `urlSecret` ditulis hardcoded untuk keperluan pembelajaran offline. Di production, secret HMAC, kredensial S3 (`accessKey` / `secretKey` atau IAM Role / IRSA di Kubernetes), dan password SMTP wajib disuntikkan melalui environment variable atau secret manager (misalnya Vault / AWS Secrets Manager) dan di-rotate secara berkala.
3. **Batasi TTL presigned URL sesuai sensitivitas dokumen:** Tautan e-statement yang dikirim lewat email atau ditampilkan di portal nasabah dibatasi maksimal 15 menit. Jika nasabah membuka email keesokan harinya, aplikasi portal harus menyediakan tombol "Unduh ulang e-statement" yang memicu penerbitan presigned URL baru setelah nasabah melewati autentikasi ulang.
4. **Sertakan header keamanan saat serving file:** Setiap endpoint backend yang mengembalikan konten biner wajib memasang `X-Content-Type-Options: nosniff` dan `Content-Disposition: attachment; filename="statement-2026-06.pdf"`. Jika dokumen berisi data privat, tambahkan juga `Cache-Control: no-store` agar proxy perantara atau browser bersama tidak men-cache file PDF di disk lokal.
5. **Gunakan streaming I/O untuk file besar:** Saat meng-upload atau men-download file berukuran di atas beberapa megabyte melalui backend, gunakan `StreamingResponseBody` atau `InputStream` berbuffer alih-alih `byte[]`. Lebih baik lagi bila client mengunduh langsung dari SeaweedFS/S3 melalui presigned URL agar beban I/O jaringan tidak membebani pod Spring Boot.
6. **Persistensikan log notifikasi ke database:** Ganti `Set<String>` in-memory dengan tabel database relasional yang memiliki constraint `UNIQUE(notification_key)` serta status pengiriman (`PENDING`, `SENT`, `FAILED`). Gabungkan dengan `JavaMailSender` yang mengarah ke Mailpit saat development dan SMTP relay terenkripsi TLS (dengan konfigurasi SPF, DKIM, dan DMARC domain bank) di production.

> [!IMPORTANT]
> **Di production:** Gunakan AWS SDK for Java v2 (`S3Client` + `S3Presigner`) yang diarahkan ke endpoint SeaweedFS (`s3.endpoint`) dengan `forcePathStyle(true)` bila dibutuhkan oleh setup S3 lokal, serta `spring-boot-starter-mail` (`JavaMailSender`) untuk pengiriman email ke Mailpit atau SMTP relay. Untuk generasi dokumen PDF nyata, pilih library open-source berlisensi permisif seperti Apache PDFBox (Apache 2.0) atau OpenPDF (LGPL/MPL) agar tidak terbentur kewajiban lisensi komersial/AGPL seperti pada iText versi terbaru.

## Kesalahan umum (anti-pattern)

### 1. Memercayai ekstensi file atau header `Content-Type` dari client

Developer sering mengecek `file.getOriginalFilename().endsWith(".pdf")` atau `MediaType.APPLICATION_PDF_VALUE.equals(file.getContentType())` sebagai satu-satunya syarat upload dokumen KYC.

```java
// Pseudo-code, tidak untuk dijalankan (salah)
public void uploadKycDocument(MultipartFile file) {
    String name = file.getOriginalFilename();
    if (name == null || !name.toLowerCase().endsWith(".pdf")) {
        throw new IllegalArgumentException("Harus file PDF");
    }
    storage.put("kyc/" + name, file.getBytes());
}
```

Akibatnya: Penyerang cukup mengganti nama file HTML berisi skrip XSS atau payload berbahaya menjadi `npwp.pdf` dengan header `Content-Type: application/pdf`. Selain itu, menggabungkan `name` langsung ke path membuka celah path traversal (`../../...`).

Periksa magic-byte asli pada awal stream file sebelum menyimpan, dan buat nama key baru di sisi server:

```java
// File: bank-files-notif/src/main/java/com/example/belajar/filesnotif/KenariStatementNotifService.java (benar)
    public boolean isValidMagicByte(byte[] bytes, String expectedType) {
        if (bytes == null || bytes.length < 5) {
            return false;
        }
        if ("PDF".equals(expectedType)) {
            return bytes[0] == '%' && bytes[1] == 'P' && bytes[2] == 'D' && bytes[3] == 'F' && bytes[4] == '-';
        }
        if ("PNG".equals(expectedType)) {
            return (bytes[0] & 0xFF) == 0x89 && bytes[1] == 'P' && bytes[2] == 'N' && bytes[3] == 'G';
        }
        return false;
    }
```

### 2. Memuat seluruh file besar ke `byte[]` saat melayani unduhan

Mengembalikan `ResponseEntity<byte[]>` dengan membaca seluruh objek dari S3/SeaweedFS ke dalam memori JVM tampak sederhana saat diuji dengan file contoh 100 byte.

```java
// Pseudo-code, tidak untuk dijalankan (salah)
@GetMapping("/reports/download")
public ResponseEntity<byte[]> downloadLargeAuditReport(@RequestParam String key) {
    byte[] allBytes = s3Client.getObjectAsBytes(r -> r.bucket("audit").key(key)).asByteArray();
    return ResponseEntity.ok()
            .contentType(MediaType.APPLICATION_PDF)
            .body(allBytes);
}
```

Akibatnya: Saat beberapa auditor atau ratusan nasabah mengunduh berkas berukuran puluhan megabyte secara bersamaan di jam sibuk, alokasi `byte[]` raksasa memenuhi heap JVM, memicu pause Garbage Collector yang panjang, dan berakhir pada `OutOfMemoryError`.

Gunakan `StreamingResponseBody` agar data mengalir melalui buffer kecil langsung ke socket respons HTTP, atau arahkan client ke presigned URL S3:

```java
// Pseudo-code, tidak untuk dijalankan (benar)
@GetMapping("/reports/download")
public ResponseEntity<StreamingResponseBody> downloadLargeAuditReport(@RequestParam String key) {
    StreamingResponseBody body = outputStream -> {
        try (InputStream in = s3Client.getObject(r -> r.bucket("audit").key(key))) {
            in.transferTo(outputStream);
        }
    };
    return ResponseEntity.ok()
            .header(HttpHeaders.CONTENT_TYPE, MediaType.APPLICATION_PDF_VALUE)
            .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"report.pdf\"")
            .header("X-Content-Type-Options", "nosniff")
            .body(body);
}
```

> [!WARNING]
> **Jebakan:** Membaca seluruh isi file PDF ke `byte[]` di memori untuk ratusan unduhan serentak dapat memicu `OutOfMemoryError`. Gunakan `StreamingResponseBody` untuk streaming dari backend atau arahkan unduhan langsung ke presigned URL object storage (SeaweedFS/S3).

### 3. Mencetak NIK mentah pada e-statement PDF atau tidak memberi TTL pada tautan

Memasukkan seluruh atribut tabel `customers` termasuk 16 digit NIK ke template e-statement PDF, lalu membagikan URL statis tanpa masa berlaku.

```java
// Pseudo-code, tidak untuk dijalankan (salah)
String bodyText = "E-STATEMENT | REK=" + accountNumber + " | NIK=" + rawNik + " | SALDO=" + endingBalance;
String url = "/api/v1/statements/download?key=" + key; // Tanpa exp & sig
```

Akibatnya: Siapa pun yang memperoleh tautan unduhan dapat mengakses dokumen tanpa batas waktu, dan siapa pun yang menerima salinan PDF dari nasabah langsung mengetahui NIK lengkap nasabah tersebut—melanggar prinsip minimisasi data pribadi.

Saring konten dokumen agar bebas 16 digit NIK (hanya tampilkan nomor rekening atau NIK termasking bila memang diwajibkan regulasi tertentu) dan terbitkan presigned URL berumur 15 menit yang diverifikasi secara constant-time:

```java
// File: bank-files-notif/src/main/java/com/example/belajar/filesnotif/KenariStatementNotifService.java (benar)
        String key = "statements/" + yyyy + "/" + mm + "/" + accountNumber + ".pdf";
        String bodyText = "BANK KENARI E-STATEMENT | REK=" + accountNumber + " | NAMA=" + customerName + " | SALDO=" + endingBalance;
        if (RAW_NIK_PATTERN.matcher(bodyText).find()) {
            throw new IllegalStateException("NIK mentah dilarang muncul di e-statement PDF");
        }
```

### 4. Mengirim email notifikasi tanpa `notificationKey` yang idempoten

Memanggil `mailSender.send(...)` secara langsung setiap kali endpoint atau listener Kafka menerima pesan tanpa memeriksa apakah notifikasi tersebut sudah pernah dikirim sebelumnya.

```java
// Pseudo-code, tidak untuk dijalankan (salah)
@KafkaListener(topics = "statement.generated")
public void onStatementGenerated(StatementGeneratedEvent event) {
    mailSender.send(buildEmail(event.email(), event.presignedUrl()));
}
```

Akibatnya: Ketika terjadi retry consumer Kafka, timeout jaringan setelah email terkirim, atau operator me-restart job EOD yang sempat gagal di tengah jalan, nasabah menerima email yang sama berulang kali. Di sistem perbankan, notifikasi transaksi ganda membuat nasabah panik karena mengira saldonya terpotong dua kali.

Selalu wajibkan `notificationKey` unik per event bisnis dan periksa keberadaannya sebelum mengirim email:

```java
// File: bank-files-notif/src/main/java/com/example/belajar/filesnotif/KenariStatementNotifService.java (benar)
    public boolean sendNotificationOnce(String notificationKey, String recipientEmail, String subject) {
        if (!sentNotificationKeys.add(notificationKey)) {
            return false;
        }
        mailpitOutbox.add(recipientEmail + "|" + subject);
        return true;
    }
```

## Di dunia nyata

Pada arsitektur **Bank Kenari (PT Bank Kenari Nusantara)**, modul file, dokumen, dan notifikasi bekerja sebagai mata rantai terakhir dari proses tutup buku akhir hari dan akhir bulan (EOD). Setiap tanggal 1 dini hari setelah step akrual bunga, kapitalisasi, pemotongan pajak bunga, biaya administrasi, dan rekonsiliasi General Ledger dinyatakan lulus, job Spring Batch memicu generasi e-statement PDF untuk seluruh rekening tabungan aktif.

Dokumen PDF yang dihasilkan oleh library open-source (seperti Apache PDFBox atau OpenPDF) tidak pernah disimpan di filesystem server batch, melainkan langsung diunggah ke cluster object storage **SeaweedFS** dengan struktur key `statements/2026/06/9010000017.pdf`. Selama proses rendering, sanitizer memastikan 16 digit NIK nasabah tidak ikut tercetak—hanya nomor rekening, nama nasabah, ringkasan saldo, dan mutasi periode berjalan.

Setelah unggahan ke SeaweedFS berhasil, modul batch menerbitkan event ke Kafka yang dikonsumsi oleh layanan notifikasi. Consumer mencatat `notificationKey` berformat `ESTMT:2026-06:9010000017` ke tabel deduplikasi PostgreSQL, lalu mengirimkan email pemberitahuan berisi tautan unduhan melalui SMTP relay (atau **Mailpit** di lingkungan pengembangan lokal). Ketika nasabah mengklik tautan tersebut dari portal atau emailnya dalam jendela waktu 15 menit, backend memverifikasi signature HMAC-SHA256 secara constant-time dan menyalurkan berkas PDF melalui stream atau presigned URL SeaweedFS dengan header `X-Content-Type-Options: nosniff`. Apabila tautan dibuka setelah menit ke-15, sistem menolaknya dengan respons RFC 9457 `ProblemDetail` berstatus `403 Forbidden` dan meminta nasabah menerbitkan tautan baru lewat portal yang terautentikasi.

## Latihan

Keempat latihan berikut memperkuat masing-masing komponen inti secara terisolasi. Solusi lengkap beserta perintah verifikasinya tersedia di folder `solusi/latihan-1/` hingga `solusi/latihan-4/`.

1. **[Dasar]** Bangun class `MagicByteValidator` dengan dua method statis: `isPdf(byte[] data)` yang memvalidasi header `%PDF-` (minimal 5 byte) dan `isPng(byte[] data)` yang memvalidasi header `\x89PNG` (minimal 4 byte dengan masking `0xFF`). Bandingkan hasilnya dengan file teks HTML palsu yang berpura-pura menjadi PDF.
   - *Kriteria selesai:* `java -ea MagicByteValidator.java` di `solusi/latihan-1/` berjalan tanpa `AssertionError` dan mencetak `LULUS MagicByteValidator`.
2. **[Menengah]** Implementasikan `PresignedUrlSigner` menggunakan `java.time.Clock` untuk menerbitkan timestamp kedaluwarsa 15 menit ke depan (`issueExpiry(Clock)`) dan memverifikasi validitasnya (`isValidAt(Clock, long)`). Uji perilaku pada detik ke-899 (harus valid) dan detik ke-901 (harus kedaluwarsa) memakai `Clock.fixed(...)`.
   - *Kriteria selesai:* `java -ea PresignedUrlSigner.java` di `solusi/latihan-2/` lulus seluruh assertion dan mencetak `LULUS PresignedUrlSigner`.
3. **[Menengah]** Buat `StatementPdfSanitizer` yang mendeteksi pola 16 digit NIK (`\b\d{16}\b`) pada string dokumen e-statement dan menggantinya dengan `[NIK-DISENSOR]`, sambil memastikan nomor rekening 10 digit (seperti `9010000017`) tetap tampil utuh.
   - *Kriteria selesai:* `java -ea StatementPdfSanitizer.java` di `solusi/latihan-3/` lulus assertion dan mencetak `LULUS StatementPdfSanitizer`.
4. **[Tantangan]** Implementasikan `NotificationDeduplicator` dengan method `sendOnce(String notificationKey)` yang mengembalikan `true` pada pengiriman pertama dan `false` pada pengiriman ulang dengan kunci yang sama (misalnya `ESTMT:2026-06:9010000017`). Setelah berhasil di memori, rancangkan skema DDL PostgreSQL (`UNIQUE` constraint) yang akan Anda pakai di Capstone M2 agar deduplikasi bertahan saat pod aplikasi di-restart.
   - *Kriteria selesai:* `java -ea NotificationDeduplicator.java` di `solusi/latihan-4/` lulus assertion dan mencetak `LULUS NotificationDeduplicator`.

## Ringkasan

- **Validasi biner berbasis magic-byte** (`%PDF-`, `\x89PNG`) mencegah file skrip atau executable menyamar lewat ekstensi `.pdf` atau header `Content-Type` palsu, sementara nama file client tidak pernah dipakai langsung sebagai object key.
- **Stream I/O (`StreamingResponseBody`) dan presigned URL object storage** menjaga konsumsi heap JVM tetap datar saat banyak pengguna mengunduh dokumen besar secara bersamaan.
- **SeaweedFS + presigned URL bertanda tangan HMAC-SHA256 berumur 15 menit** membuat pod aplikasi tetap stateless, mencegah akses publik ke bucket sensitif, dan dapat diuji secara deterministik menggunakan `Clock` serta perbandingan `MessageDigest.isEqual`.
- **Sanitasi privasi pada e-statement PDF** melarang 16 digit NIK mentah tercetak di dokumen, dan di production menggunakan library PDF ramah komersial seperti Apache PDFBox atau OpenPDF (menghindari kewajiban AGPL/komersial iText).
- **Idempotency notifikasi berbasis `notificationKey`** melindungi nasabah dari email ganda saat job EOD atau consumer Kafka melakukan retry, dengan simulasi in-memory di `kode/` dan tabel PostgreSQL + `JavaMailSender` (Mailpit/SMTP) di production.
- **Respons error RFC 9457 `ProblemDetail`** dengan status `403 Forbidden` memberikan kontrak API yang konsisten ketika presigned URL kedaluwarsa atau signature dimodifikasi.

## Referensi resmi

- [Spring Framework Reference: HTTP Streaming (`StreamingResponseBody`)](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-ann-async/mvc-ann-async-http-streaming.html)
- [Spring Boot Reference: Sending Email (`JavaMailSender`)](https://docs.spring.io/spring-boot/reference/io/email.html)
- [Spring Framework Reference: Error Responses (`ProblemDetail` / RFC 9457)](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-ann-rest-exceptions.html)
- [AWS SDK for Java 2.x: Work with Amazon S3 Presigned URLs (`S3Presigner`)](https://docs.sdk.amazonaws.com/sdk-for-java/latest/developer-guide/examples-s3-presign.html)
- [SeaweedFS Wiki: Amazon S3 API Compatibility](https://github.com/seaweedfs/seaweedfs/wiki/Amazon-S3-API)
- [OWASP Cheat Sheet: File Upload Security](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html)
- [Apache PDFBox Documentation](https://pdfbox.apache.org/)

## Checkpoint capstone

Terapkan pola pada modul ini ke [Capstone Mini Core Banking · Milestone M2](../../capstone-core-banking/README.md#m2--production-ready-setelah-modul-2634-20-jam):

- [ ] Generasi e-statement PDF bulanan (`statements/{yyyy}/{MM}/{accountNumber}.pdf`) berjalan setelah EOD akhir bulan dan bebas dari 16 digit NIK mentah.
- [ ] Penyimpanan PDF terhubung ke object storage S3-compatible (`seaweedfs` di `infra/`) dengan unduhan melalui presigned URL berumur maksimal 15 menit (atau streaming aman dengan header `X-Content-Type-Options: nosniff`).
- [ ] Upload dokumen KYC memvalidasi magic-byte asli dan membatasi ukuran file lewat konfigurasi multipart Spring Boot.
- [ ] Pengiriman notifikasi transaksi dan e-statement lewat `JavaMailSender` (ke `mailpit` di lokal) bersifat idempoten memakai `notificationKey` yang tersimpan di database sehingga tidak mengirim email ganda saat retry.

---

← [33 · HTTP client, integrasi pihak ketiga & resilience](../33-http-client-integrasi-pihak-ketiga-dan-resilience/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) →
