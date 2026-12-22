# Modul 48 — Integrasi & Modernisasi Legacy di Spring Boot

> **Track:** Spring Boot (Java) · **Bagian VI:** Integrasi · **Level:** Lanjut · **Estimasi:** ±8 jam
>
> **Prasyarat:** [Modul 47 · Integrasi layanan Indonesia](../47-integrasi-layanan-indonesia/README.md)

Di modul 47, **Bank Kenari (PT Bank Kenari Nusantara)** sudah terhubung ke layanan pembayaran modern seperti SNAP BI, BI-FAST, dan QRIS. Di perbankan nyata, proyek modernisasi jarang dimulai dari nol. Mesin ATM dan EDC masih memakai **ISO 8583**, aplikasi cabang lama masih memanggil **SOAP XML**, dan rekonsiliasi settlement harian masih datang sebagai file CSV via **SFTP**. Mematikan sistem lama sekaligus (big bang rewrite) berisiko menghentikan transaksi nasabah.

Modul ini membahas integrasi layanan Spring Boot ke protokol legacy tanpa mencemari model domain core banking. Anda akan mempelajari pesan ISO 8583 (`MTI`, bitmap, Data Element), idempotency dan reversal `0420` saat timeout ATM, masking PAN dan redaksi PIN block, SOAP contract-first, rekonsiliasi batch SFTP, serta migrasi bertahap lewat [Anti-Corruption Layer](../../../05-lampiran/glosarium.md#anti-corruption-layer) (ACL) dan [Strangler Fig](../../../05-lampiran/glosarium.md#strangler-fig).

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Menjelaskan struktur pesan ISO 8583 (`MTI`, bitmap, `DE2`–`DE102`) dan membedakan simulasi REST lokal dari koneksi socket jPOS di production.
2. Mengimplementasikan pemrosesan transaksi ATM `0200` ke `0210` serta reversal `0420` ke `0430` yang [idempotent](../../../05-lampiran/glosarium.md#idempotency), termasuk orphan reversal sesuai `BR-14`.
3. Menerapkan masking nomor kartu (`DE2` PAN) dan redaksi penuh PIN block (`DE52`) sebelum data masuk ke log atau trace OpenTelemetry.
4. Memetakan adapter SOAP XML inquiry saldo dan rekonsiliasi CSV SFTP berbasis `BigDecimal`, sekaligus mengidentifikasi risiko XXE dan keterbatasan regex.
5. Merancang batas [Anti-Corruption Layer](../../../05-lampiran/glosarium.md#anti-corruption-layer) dan routing [Strangler Fig](../../../05-lampiran/glosarium.md#strangler-fig) per kode cabang menuju core banking Spring Boot.
6. Menguji seluruh alur integrasi legacy lokal memakai `MockMvc` dan empat latihan mandiri tanpa switching ATM atau server SFTP eksternal.

## Konsep

### Masalah yang diselesaikan

Saat tim **Bank Kenari (PT Bank Kenari Nusantara)** membangun core banking baru, tiga kendala langsung muncul. Pertama, jaringan ATM dan EDC tetap mengirim pesan ISO 8583. Jika respons `0210` hilang karena timeout, mesin ATM mengirim reversal `0420` agar saldo nasabah tidak terdebet saat uang tidak keluar.

Kedua, aplikasi teller cabang masih mengandalkan kontrak SOAP XML lama untuk inquiry saldo. Ketiga, tutup buku harian membutuhkan pencocokan ledger internal dengan file CSV settlement via SFTP. File itu bisa terlambat, dikirim ulang, atau memiliki selisih nominal.

Jika kode `DE39`, namespace SOAP, dan format CSV masuk ke class `Account` atau `JournalEntry`, setiap perubahan vendor merusak inti pembukuan. Solusinya adalah ACL di tepi sistem, router Strangler Fig untuk migrasi bertahap, serta disiplin keamanan data kartu dan idempotency.

```mermaid
flowchart LR
    ATM["ATM / EDC (ISO 8583)"] --> ACL["Anti-Corruption Layer"]
    SOAP["Sistem Cabang (SOAP XML)"] --> ACL
    SFTP["File CSV SFTP (Spring Integration)"] --> ACL
    ACL --> STR["Strangler Fig Router"]
    STR -->|"CAB-BDG-01 (canary)"| CORE["Core Banking Spring Boot"]
    STR -->|"Cabang lain"| LEG["Core Legacy"]
```

Ketiga channel berhenti di lapisan ACL. Router Strangler Fig hanya meneruskan request yang sudah diterjemahkan ke bahasa domain internal.

> [!NOTE]
> **Simulasi offline vs integrasi live:** Project `kode/bank-legacy/` sengaja dibuat mandiri memakai Spring Boot 4.2.0 dan Java 25 agar lulus build dan test tanpa infrastruktur eksternal. Dependency jPOS, Spring Web Services, dan Spring Integration SFTP tidak dipasang di `pom.xml` simulasi. ISO 8583 disimulasikan lewat REST JSON, SOAP XML diparsing dengan regex sederhana, dan CSV SFTP dikirim sebagai array JSON. Setiap subbagian berikut membedakan simulasi lokal dari implementasi production.

### ISO 8583 untuk channel ATM/EDC (simulasi vs jPOS production)

**ISO 8583** adalah standar internasional untuk pertukaran pesan transaksi kartu. Berbeda dari JSON yang menyertakan nama field di setiap payload, ISO 8583 mengemas data secara ringkas agar hemat bandwidth jaringan switching.

Setiap pesan ISO 8583 terdiri dari tiga bagian:

1. **MTI (Message Type Indicator):** Empat digit penanda versi standar (`0` untuk 1987, `1` untuk 1993, `2` untuk 2003), kelas, fungsi, dan asal pesan. Di perbankan Indonesia, kombinasi utamanya adalah `0200` (financial request), `0210` (financial response), `0420` (reversal advice saat timeout), `0430` (reversal response), `0400`/`0410` (reversal request/response), dan `0800`/`0810` (echo test/sign-on).
2. **Bitmap:** Rangkaian 64 bit (primer, plus opsional 64 bit sekunder) yang menandai elemen mana saja yang hadir. Setiap bit berurutan dari kiri ke kanan mewakili `DE1` sampai `DE64`: jika bit ke-1 bernilai `1`, maka bitmap sekunder ikut dikirim untuk menampung `DE65` sampai `DE128` (seperti `DE102` nomor rekening). Misalnya, jika hanya `DE2`, `DE3`, `DE4`, `DE11`, dan `DE39` yang dikirim, maka hanya bit tersebut yang menyala bernilai `1` di header 8 byte biner (atau 16 karakter heksadesimal). Parser seperti jPOS membutuhkan definisi packager (misalnya file XML) yang disepakati dengan pihak switching.
3. **Data Element (DE):** Nilai berurutan bernomor 1 sampai 128 sesuai bitmap. Elemen bertipe tetap (fixed-length) seperti `DE3` selalu tepat 6 digit, sedangkan elemen variabel seperti `DE2` PAN memakai awalan panjang (`LLVAR`, artinya dua digit pertama menunjukkan panjang isi). Satu pesan hanya membawa elemen yang diperlukan transaksi tersebut.

| Elemen | Nama / fungsi | Catatan di Bank Kenari & capstone M5 |
|---|---|---|
| `DE2` | PAN (Primary Account Number) | Nomor kartu fiktif (BIN `999999` atau `627412`). Wajib di-mask di log dan trace. |
| `DE3` | Processing Code | `011000` tarik tunai tabungan, `311000` cek saldo tabungan. |
| `DE4` | Transaction Amount | 12 digit numerik tanpa desimal (sesuai kesepakatan skala switching). |
| `DE7` | Transmission Date & Time | Waktu transmisi UTC (`MMDDhhmmss`). Bagian kunci idempotency `BR-14`. |
| `DE11` | STAN | 6 digit nomor urut audit per terminal; berputar kembali ke `000000` setelah `999999`. |
| `DE37` | RRN | Referensi 12 karakter untuk pelacakan lintas switching dan sengketa. |
| `DE39` | Response Code | `00` sukses, `12` tidak valid, `51` saldo kurang, `55` PIN salah, `61` lewat limit, `91` issuer down. |
| `DE41` | Terminal ID | ID mesin ATM/EDC (8 karakter). Bagian kunci idempotency `BR-14`. |
| `DE52` | PIN Block | Blok PIN terenkripsi (ISO 9564). Dilarang keras dicatat di log atau trace. |
| `DE54` | Additional Amounts | Saldo yang dikembalikan pada respons cek saldo (`311000`). |
| `DE102` | Account Identification 1 | Nomor rekening hasil mapping kartu. |

Di production Java, tim perbankan memilih **jPOS** agar tidak menulis parser byte manual. Encoding BCD vs ASCII, panjang variabel `LLVAR`/`LLLVAR`, framing TCP/IP (misalnya 2-byte length header agar batas antar-frame terbaca jelas di stream TCP), multiplexing koneksi (`QMUX`), dan heartbeat `0800`/`0810` rawan bug satu byte yang menggeser seluruh field berikutnya.

Selain parsing, koneksi socket ATM bersifat persisten dan asinkron: puluhan request `0200` dapat berada di udara pada satu koneksi TCP yang sama. `QMUX` di jPOS mencocokkan setiap balasan `0210` ke request asalnya memakai kombinasi field seperti `DE11` (STAN) dan `DE41` (Terminal ID). Jika echo test `0800` tidak dijawab `0810` dalam batas waktu yang disepakati, switching langsung memutus link dan menandai bank Anda sebagai tidak tersedia (`DE39 = "91"`). Dengan jPOS, komponen `ISOMsg` dan `ISOPackager` mengisolasi semua detail byte tersebut sehingga adapter Anda cukup menerjemahkan `ISOMsg` menjadi command domain `WithdrawCash` atau `InquireBalance`.

Dalam simulasi offline `kode/bank-legacy`, `processIso8583(...)` fokus memperlihatkan aturan validasi MTI dan kode respons `DE39`:

```java
// File: kode/bank-legacy/src/main/java/com/example/belajar/LegacyBankingAclService.java
        if (!pinValid) {
            return Map.of("mti", "0210", "de2Masked", maskedPan, "de11Stan", stan, "de39", "55", "pinLogged", false);
        }
        if ("311000".equals(processingCode)) {
            long bal = panBalances.getOrDefault(pan, 0L);
            return Map.of("mti", "0210", "de2Masked", maskedPan, "de39", "00", "balanceIdr", bal, "pinLogged", false);
        }
        if ("011000".equals(processingCode)) {
            if (amountIdr > 2_500_000L) {
                return Map.of("mti", "0210", "de2Masked", maskedPan, "de39", "61", "pinLogged", false);
            }
            long current = panBalances.getOrDefault(pan, 0L);
            if (current < amountIdr) {
                return Map.of("mti", "0210", "de2Masked", maskedPan, "de39", "51", "pinLogged", false);
            }
            panBalances.put(pan, current - amountIdr);
            debitedByStan.put(stan, amountIdr);
            return Map.of("mti", "0210", "de2Masked", maskedPan, "de11Stan", stan, "de39", "00", "pinLogged", false);
        }
        return Map.of("mti", "0210", "de2Masked", maskedPan, "de39", "12", "pinLogged", false);
```

PIN (`DE39 = "55"`) diperiksa paling awal sebelum limit atau saldo. Tujuannya mencegah kebocoran informasi saldo kepada pihak yang belum lolos autentikasi kartu.

Perhatikan dua penyederhanaan simulasi dibanding production:

1. Parameter `boolean pinValid` menggantikan verifikasi `DE52` melalui HSM fisik. Core banking nyata tidak pernah menerima flag `pinValid` dari caller.
2. Saldo memakai `ConcurrentHashMap<String, Long>` untuk kemudahan lokal. Di production, uang wajib memakai `BigDecimal` (`NUMERIC(19,2)`) dengan transaksi database, locking (`FOR UPDATE` atau `@Version`), dan jurnal double-entry. Pola `getOrDefault` lalu `put` di atas memiliki celah [race condition](../../../05-lampiran/glosarium.md#race-condition) bila dua penarikan masuk bersamaan.

### Idempotency dan reversal 0420 saat timeout ATM

Pada ATM, respons yang hilang sangat berisiko. Misalkan **Bank Kenari (PT Bank Kenari Nusantara)** sudah mendebet Rp500.000 dan mengirim `0210` (`DE39 = "00"`), tetapi koneksi putus sebelum paket sampai ke ATM. ATM tidak mengeluarkan uang dan langsung mengirim **reversal advice `0420`**.

Pesan advice `0420` akan terus di-retry oleh switching sampai dibalas `0430`. Tanpa [idempotency](../../../05-lampiran/glosarium.md#idempotency), retry kedua akan mengkredit balik Rp500.000 untuk kedua kalinya.

```mermaid
sequenceDiagram
    participant ATM as ATM / Switching
    participant ACL as ACL Service
    participant DB as Ledger / State

    ATM->>ACL: 0200 (011000, Rp500.000, STAN 000101)
    ACL->>DB: Debet saldo Rp500.000 & simpan STAN
    ACL--xATM: 0210 (DE39=00) hilang / timeout
    Note over ATM: Uang tidak keluar, ATM kirim reversal
    ATM->>ACL: 0420 (STAN 000101)
    ACL->>DB: Tandai STAN reversed & kredit balik Rp500.000
    ACL-->>ATM: 0430 (DE39=00)
    ATM->>ACL: 0420 duplikat (retry switching)
    ACL->>DB: STAN sudah di-reverse (no-op)
    ACL-->>ATM: 0430 (DE39=00)
```

Berikut implementasi cabang reversal di `LegacyBankingAclService.java`:

```java
// File: kode/bank-legacy/src/main/java/com/example/belajar/LegacyBankingAclService.java
        if ("0420".equals(mti)) {
            if (reversedStans.add(stan)) {
                Long debited = debitedByStan.getOrDefault(stan, 0L);
                if (debited > 0) {
                    panBalances.merge(pan, debited, Long::sum);
                }
            }
            return Map.of(
                    "mti", "0430",
                    "de2Masked", maskedPan,
                    "de11Stan", stan,
                    "de39", "00",
                    "pinLogged", false);
        }
```

Tiga aturan penting yang perlu dicatat:

- **Orphan reversal tetap dibalas `0430` `DE39 = "00"`.** Jika `0200` awal memang tidak pernah sampai, menolak `0420` hanya memicu badai retry dari switching. Sesuai `BR-14`, server membalas `00` dan mencatat kejadian itu untuk rekonsiliasi.
- **Jurnal lama tidak dihapus.** Di simulasi, saldo ditambah langsung. Di production, pembalikan dibuat sebagai jurnal reversal baru (`reverses_entry_id`) agar jejak audit tetap append-only.
- **Kunci `stan` tunggal tidak cukup di production.** Karena `DE11` hanya 6 digit, `BR-14` mewajibkan kunci komposit `(DE41 terminalId, DE11 stan, DE7 transmissionDateTime)` — sering dilengkapi `DE37 rrn` — dengan unique constraint database agar aman lintas pod. Pada arsitektur multi-pod di Kubernetes, `ConcurrentHashMap` lokal milik satu pod tidak terlihat oleh pod lain: bila request `0200` mendarat di pod A dan retry `0420` diarahkan load balancer ke pod B, hanya state terpusat di PostgreSQL yang dapat menjamin reversal berjalan tepat satu kali.
- **Reversal setelah cut-off `21:00 WIB` (`BR-16`).** Bila nasabah menarik tunai pukul 20:59 WIB (masuk `business_date` hari ini) lalu timeout memicu `0420` pukul 21:01 WIB (saat hari baru atau status `EOD_IN_PROGRESS`), jurnal reversal tetap menyimpan referensi ke jurnal debit asal (`reverses_entry_id`) sambil mencatat `business_date` dan `posted_at` aktual dari `Clock`. Dengan demikian jejak neraca harian tetap seimbang dan dapat diaudit tanpa memanipulasi hari yang sudah ditutup.
- **State transaksi yang eksplisit.** Di database production, setiap pesan ATM mengikuti mesin status sederhana (`RECEIVED` → `POSTED` → `REVERSED`, atau `DECLINED` bila `DE39` selain `00`). Menyimpan `0420` yang tiba sebelum `0200` selesai di-commit mencegah race condition di mana reversal selesai sebagai orphan sementara `0200` justru berhasil memotong saldo satu detik kemudian.

### Perlindungan data kartu: masking PAN dan redaksi PIN block

Data kartu (`DE2` PAN) dan PIN block (`DE52`) diatur ketat oleh standar PCI DSS dan UU PDP. Kebocoran paling sering justru terjadi di log aplikasi, stack trace, atau span [OpenTelemetry](../../../05-lampiran/glosarium.md#opentelemetry).

Aturan tampilan PCI DSS membolehkan maksimal **6 digit awal** dan **4 digit akhir** PAN terlihat, dengan digit tengah diganti `*`. Sementara `DE52` (PIN block) wajib diredaksi penuh (`[REDACTED]`), bukan di-mask sebagian.

```java
// File: kode/bank-legacy/src/main/java/com/example/belajar/LegacyBankingAclService.java
    public static String maskPan(String pan) {
        if (pan == null || pan.length() < 10) {
            return "****";
        }
        return pan.substring(0, 6) + "*".repeat(pan.length() - 10) + pan.substring(pan.length() - 4);
    }
```

Untuk `6274120000001234`, hasilnya `627412******1234`. Pemeriksaan `pan == null || pan.length() < 10` mencegah `StringIndexOutOfBoundsException` saat menerima payload rusak. Bandingkan dengan `solusi/latihan-2/PanPinLogMasker.java` yang fokus pada logika inti tanpa guard panjang input; di production, guard panjang dan unit test kasus tepi wajib ada.

> [!NOTE]
> **Sanitasi berlapis:** Jangan hanya mengandalkan panggilan `maskPan()` manual di setiap controller. Pasang converter/filter di Logback dan span processor OpenTelemetry untuk menyaring pola PAN serta field `de52`/`pinBlock` secara otomatis.

### SOAP contract-first dengan Spring Web Services

Layanan **SOAP XML** masih banyak dipakai oleh aplikasi cabang dan core vendor lama karena kontraknya ketat lewat **XSD** dan **WSDL**, serta mendukung WS-Security.

Pendekatan resmi **Spring Web Services** adalah **contract-first**: rancang file `.xsd` terlebih dahulu, publikasikan WSDL via `MessageDispatcherServlet` dan `DefaultWsdl11Definition`, pasang `PayloadValidatingInterceptor` untuk memvalidasi setiap XML masuk terhadap schema, lalu arahkan request lewat `@Endpoint` dan `@PayloadRoot`. Dengan begitu, refactor class Java internal tidak merusak kontrak XML klien cabang.

Saat terjadi kegagalan bisnis di SOAP (misalnya rekening tidak ditemukan atau diblokir), respons tidak memakai format `ProblemDetail` JSON seperti REST API, melainkan elemen standar `<soapenv:Fault>` berisi `faultcode`, `faultstring`, dan detail terstruktur. Kapan Anda tetap memilih mempertahankan SOAP dibanding menulis ulang ke REST atau gRPC? Pertahankan adapter SOAP selama jumlah klien cabang legacy masih banyak atau biaya regresi klien melebihi biaya memelihara wrapper tipis. Setelah seluruh klien bermigrasi ke REST/gRPC dengan kontrak yang teruji, endpoint SOAP baru dapat dipensiunkan secara terukur.

Project offline `kode/bank-legacy` belum memasang `spring-ws` atau XSD; method `handleSoapBalanceInquiry` menyimulasikan envelope respons SOAP:

```java
// File: kode/bank-legacy/src/main/java/com/example/belajar/LegacyBankingAclService.java
    public String handleSoapBalanceInquiry(String soapXml) {
        Matcher m = Pattern.compile("<AccountNumber>([^<]+)</AccountNumber>").matcher(soapXml);
        String acc = m.find() ? m.group(1).trim() : "UNKNOWN";
        BigDecimal balance = "1001001".equals(acc) ? new BigDecimal("5000000.00") : BigDecimal.ZERO;
        return """
                <soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/">
                  <soapenv:Body>
                    <BalanceInquiryResponse>
                      <AccountNumber>%s</AccountNumber>
                      <AvailableBalance>%s</AvailableBalance>
                    </BalanceInquiryResponse>
                  </soapenv:Body>
                </soapenv:Envelope>
                """.formatted(acc, balance.toPlainString());
    }
```

Pendekatan regex ini **hanya untuk simulasi**. Di production, ada tiga risiko nyata: regex gagal membaca prefix namespace (`<ken:AccountNumber>`), `.formatted(...)` tanpa XML escaping membuka celah XML injection, dan parser XML standar Java yang membiarkan DTD aktif rentan terhadap serangan **XXE (XML External Entity)**.

### Rekonsiliasi file batch SFTP dengan Spring Integration

Pada akhir hari (EOD), switching mengunggah file CSV settlement ke server SFTP. **Bank Kenari (PT Bank Kenari Nusantara)** mencocokkan setiap referensi dan nominal terhadap ledger internal untuk menemukan tiga kemungkinan selisih: nominal berbeda (amount mismatch), ada di internal tetapi belum di file SFTP (unsettled), atau ada di file SFTP tetapi tidak ada di internal (orphan settlement).

```java
// File: kode/bank-legacy/src/main/java/com/example/belajar/LegacyBankingAclService.java
    public Map<String, Object> reconcileSftpCsv(
            Map<String, BigDecimal> internalLedger, List<String> sftpCsvLines) {
        Map<String, BigDecimal> sftpMap = new HashMap<>();
        for (String line : sftpCsvLines) {
            if (line.isBlank() || line.startsWith("ref,")) {
                continue;
            }
            String[] parts = line.split(",");
            sftpMap.put(parts[0].trim(), new BigDecimal(parts[1].trim()));
        }
        List<String> mismatches = new ArrayList<>();
        for (var entry : internalLedger.entrySet()) {
            BigDecimal remote = sftpMap.get(entry.getKey());
            if (remote == null || remote.compareTo(entry.getValue()) != 0) {
                mismatches.add(entry.getKey());
            }
        }
        for (String ref : sftpMap.keySet()) {
            if (!internalLedger.containsKey(ref)) {
                mismatches.add(ref);
            }
        }
        return Map.of(
                "matched", mismatches.isEmpty(),
                "status", mismatches.isEmpty() ? "MATCHED" : "COMPLETED_WITH_EXCEPTIONS",
                "mismatches", mismatches);
    }
```

Perhatikan pemakaian `compareTo(...) == 0` (bukan `.equals(...)`, karena `100000.00` dan `100000` berbeda scale) serta status parsial `COMPLETED_WITH_EXCEPTIONS` agar satu baris selisih tidak menghentikan seluruh proses tutup buku.

Untuk **SFTP live**, gunakan **Spring Integration SFTP**: `DefaultSftpSessionFactory` dengan SSH key dan `known_hosts`, `SftpInboundFileSynchronizer` yang menunggu file penanda `.done`/`.sha256`, serta `AcceptOnceFileListFilter` berbasis JDBC agar file yang di-retry tidak diproses dua kali.

Perhatikan juga aspek operasional file settlement di bank:

- **T+0 vs T+1 dan file terlambat:** Transaksi yang terjadi tepat sebelum cut-off bisa saja baru masuk di file settlement keesokan harinya (`T+1`). Jangan langsung membalik transaksi hanya karena belum muncul satu malam; beri status tunggu (`UNSETTLED_AGING`) dan eskalasi ke tim operasi bila melewati ambang SLA.
- **Volume besar dan duplikat CSV:** Simulasi `sftpMap.put(...)` menimpa referensi duplikat dalam satu CSV secara diam-diam dan memuat seluruh baris ke memori heap. Di production, duplikat referensi wajib dicatat sebagai exception `DUPLICATE_REFERENCE` sebelum pencocokan, sementara file berisi ratusan ribu baris diproses streaming per chunk memakai Spring Batch dengan status restartable.
- **Arsip file terverifikasi:** Simpan salinan asli file CSV (di object storage terenkripsi dengan retensi audit), nilai hash SHA-256, nama file, dan waktu unduh UTC agar bila terjadi sengketa dengan pihak switching di kemudian hari, bukti mentah tetap utuh.

### Anti-Corruption Layer (ACL) dan Strangler Fig per cabang

Dua pola arsitektur menjaga risiko modernisasi tetap terkendali:

- **[Anti-Corruption Layer](../../../05-lampiran/glosarium.md#anti-corruption-layer) (ACL):** Menerjemahkan format luar (`DE39`, tag SOAP, kolom CSV) di perbatasan [bounded context](../../../05-lampiran/glosarium.md#bounded-context) sehingga domain core banking tetap bersih.
- **[Strangler Fig](../../../05-lampiran/glosarium.md#strangler-fig):** Memindahkan traffic secara bertahap lewat router dan [feature flag](../../../05-lampiran/glosarium.md#feature-flag) berdasarkan kode cabang, mengikuti prinsip [canary release](../../../05-lampiran/glosarium.md#canary-release).

```java
// File: kode/bank-legacy/src/main/java/com/example/belajar/LegacyBankingAclService.java
    private final Set<String> canaryBranches = new HashSet<>(Set.of("CAB-BDG-01"));

    public String resolveStranglerRoute(String branchCode) {
        return canaryBranches.contains(branchCode) ? "spring-boot-core" : "legacy-core";
    }
```

Cabang `CAB-BDG-01` diarahkan ke `spring-boot-core`, sementara cabang lain tetap di `legacy-core`. Dalam migrasi nyata, ada tiga tantangan besar yang perlu Anda rancang sejak awal:

1. **Dual-run (shadow traffic) sebelum pengalihan penuh:** Untuk operasi read-only seperti inquiry saldo SOAP, salinan request cabang dapat dikirim ke sistem baru di latar belakang lalu hasilnya dibandingkan dengan sistem lama tanpa memengaruhi pengguna. Langkah ini membongkar perbedaan logika saldo tersedia (hold atau saldo minimum) sebelum traffic tulis benar-benar dialihkan.
2. **Menghindari split-brain lintas cabang:** Nasabah **Bank Kenari (PT Bank Kenari Nusantara)** yang membuka rekening di cabang canary `CAB-BDG-01` bisa saja menarik uang di ATM Makassar atau bertransaksi lewat teller Jakarta. Karena itu, kepemilikan data saldo (system of record) untuk setiap rekening harus tunggal dan tegas — jangan pernah membiarkan kedua core menulis saldo rekening yang sama secara bebas tanpa protokol sinkronisasi yang jelas.
3. **Kriteria keluar (exit criteria) yang terukur:** Tetapkan syarat objektif sebelum memperluas canary ke cabang berikutnya, misalnya tujuh hari kerja berturut-turut tanpa selisih trial balance, tingkat kegagalan `DE39 = "91"` di bawah ambang SLO, serta latihan rollback via feature flag yang terbukti berhasil dalam hitungan menit.

```mermaid
flowchart TD
    REQ["Request Transaksi Cabang"] --> ROUTER{"Kode cabang canary?"}
    ROUTER -->|"Ya (CAB-BDG-01)"| NEW["Spring Boot Core Banking"]
    ROUTER -->|"Tidak"| OLD["Core Banking Legacy"]
    NEW --> PARITY["Parity Check Harian"]
    OLD --> PARITY
    PARITY -->|"Saldo cocok"| EXPAND["Perluas cabang canary"]
    PARITY -->|"Anomali"| ROLLBACK["Matikan flag (rollback)"]
```

## Praktik

Kita akan menelusuri berkas aktual di `kode/bank-legacy/` lalu menjalankan pengujian otomatis dan panggilan HTTP lokal.

### Langkah 1 · Meninjau struktur project dan dependency offline

```text
48-integrasi-dan-modernisasi-legacy/
├── kode/
│   ├── uji.ps1
│   └── bank-legacy/
│       ├── mvnw, mvnw.cmd, pom.xml
│       └── src/
│           ├── main/java/com/example/belajar/
│           │   ├── BankLegacyApplication.java
│           │   ├── LegacyBankingAclService.java
│           │   └── LegacyBankingController.java
│           └── test/java/com/example/belajar/
│               └── BankLegacyApplicationTests.java
└── solusi/
    ├── latihan-1/ (Iso8583AtmProcessor.java)
    ├── latihan-2/ (PanPinLogMasker.java)
    ├── latihan-3/ (SoapBalanceAclAdapter.java)
    └── latihan-4/ (SftpSettlementReconciler.java)
```

Berikut isi utama `pom.xml` dengan baseline **Spring Boot 4.2.0** dan **Java 25**:

```xml
<!-- File: kode/bank-legacy/pom.xml -->
    <parent>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-starter-parent</artifactId>
        <version>4.2.0</version>
        <relativePath/>
    </parent>

    <groupId>com.example.belajar</groupId>
    <artifactId>bank-legacy</artifactId>
    <version>0.1.0-SNAPSHOT</version>
    <name>bank-legacy</name>
    <description>Integrasi ISO 8583, SOAP, SFTP &amp; Strangler Fig untuk Bank Kenari</description>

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

Spring Boot 4 memakai starter `spring-boot-starter-webmvc` dan `spring-boot-starter-webmvc-test`. Dependency `spring-boot-starter-validation` sudah tersedia jika Anda ingin memperketat input controller memakai Jakarta Bean Validation.

```java
// File: kode/bank-legacy/src/main/java/com/example/belajar/BankLegacyApplication.java
package com.example.belajar;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class BankLegacyApplication {
    public static void main(String[] args) {
        SpringApplication.run(BankLegacyApplication.class, args);
    }
}
```

### Langkah 2 · Membedah state dan pemrosesan ISO 8583 di ACL service

```java
// File: kode/bank-legacy/src/main/java/com/example/belajar/LegacyBankingAclService.java
@Service
public class LegacyBankingAclService {

    private final Map<String, Long> panBalances = new ConcurrentHashMap<>(Map.of(
            "6274120000001234", 2_000_000L));
    private final Map<String, Long> debitedByStan = new ConcurrentHashMap<>();
    private final Set<String> reversedStans = ConcurrentHashMap.newKeySet();
    private final Set<String> canaryBranches = new HashSet<>(Set.of("CAB-BDG-01"));
```

Kartu fiktif `6274120000001234` dimulai dengan saldo Rp2.000.000. Tarik tunai `0200` (`011000`) Rp500.000 dengan `stan = "000101"` dan `pinValid = true` akan me-mask PAN menjadi `627412******1234`, mengecek PIN, limit `2_500_000L`, dan saldo, lalu memotong saldo ke `1_500_000L`. Reversal `0420` pertama untuk STAN `000101` mengembalikan Rp500.000; reversal duplikat dengan STAN sama menjadi no-op dan tetap membalas `0430` `de39 = "00"`. Nominal di atas `2_500_000L` menghasilkan `61`, saldo kurang menghasilkan `51`, dan `processingCode` tidak dikenal menghasilkan `12`.

### Langkah 3 · Memeriksa SOAP XML, rekonsiliasi SFTP, dan Strangler Fig

Di file `LegacyBankingAclService.java` yang sama:

- `handleSoapBalanceInquiry` mengekstrak `<AccountNumber>`, mengembalikan saldo `5000000.00` untuk rekening `"1001001"` atau `0` untuk rekening lain, memakai `balance.toPlainString()` agar bebas notasi ilmiah.
- `reconcileSftpCsv` mengabaikan baris kosong serta header `ref,`, mengonversi nominal ke `BigDecimal`, lalu mencocokkan dua arah. Hasilnya `MATCHED` bila kosong selisih atau `COMPLETED_WITH_EXCEPTIONS` lengkap dengan daftar `mismatches`.
- `resolveStranglerRoute` mengembalikan `"spring-boot-core"` untuk `CAB-BDG-01` dan `"legacy-core"` untuk cabang lain.

### Langkah 4 · Mengekspos endpoint via controller

```java
// File: kode/bank-legacy/src/main/java/com/example/belajar/LegacyBankingController.java
@RestController
@RequestMapping("/api/legacy")
public class LegacyBankingController {

    private final LegacyBankingAclService service;

    public LegacyBankingController(LegacyBankingAclService service) {
        this.service = service;
    }

    @PostMapping("/iso8583")
    public Map<String, Object> iso8583(@RequestBody Map<String, Object> req) {
        return service.processIso8583(
                String.valueOf(req.get("mti")),
                String.valueOf(req.getOrDefault("processingCode", "")),
                String.valueOf(req.get("pan")),
                ((Number) req.getOrDefault("amountIdr", 0)).longValue(),
                String.valueOf(req.get("stan")),
                Boolean.TRUE.equals(req.get("pinValid")));
    }

    @PostMapping(value = "/soap/balance", consumes = MediaType.APPLICATION_XML_VALUE, produces = MediaType.APPLICATION_XML_VALUE)
    public String soapBalance(@RequestBody String soapXml) {
        return service.handleSoapBalanceInquiry(soapXml);
    }

    @PostMapping("/sftp/reconcile")
    public Map<String, Object> reconcile(@RequestBody Map<String, Object> req) {
        @SuppressWarnings("unchecked")
        Map<String, Object> rawInternal = (Map<String, Object>) req.get("internal");
        Map<String, BigDecimal> internal = new java.util.HashMap<>();
        rawInternal.forEach((k, v) -> internal.put(k, new BigDecimal(String.valueOf(v))));
        @SuppressWarnings("unchecked")
        List<String> csvLines = (List<String>) req.get("csvLines");
        return service.reconcileSftpCsv(internal, csvLines);
    }

    @GetMapping("/strangler/{branchCode}")
    public Map<String, String> strangler(@PathVariable String branchCode) {
        return Map.of("branchCode", branchCode, "target", service.resolveStranglerRoute(branchCode));
    }
}
```

Endpoint `/soap/balance` menetapkan `consumes` dan `produces` `MediaType.APPLICATION_XML_VALUE` sehingga request JSON ditolak `415 Unsupported Media Type`. Pada `/sftp/reconcile`, konversi `new BigDecimal(String.valueOf(v))` menghindari galat floating-point.

### Langkah 5 · Memverifikasi dengan MockMvc test

`BankLegacyApplicationTests.java` memakai `@AutoConfigureMockMvc` dari paket Spring Boot 4 (`org.springframework.boot.webmvc.test.autoconfigure`):

```java
// File: kode/bank-legacy/src/test/java/com/example/belajar/BankLegacyApplicationTests.java
@SpringBootTest
@AutoConfigureMockMvc
class BankLegacyApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void iso8583TarikTunaiReversalDanMaskingPanBerfungsi() throws Exception {
        mockMvc.perform(post("/api/legacy/iso8583")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"mti\":\"0200\",\"processingCode\":\"011000\",\"pan\":\"6274120000001234\",\"amountIdr\":500000,\"stan\":\"000101\",\"pinValid\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mti").value("0210"))
                .andExpect(jsonPath("$.de39").value("00"))
                .andExpect(jsonPath("$.de2Masked").value("627412******1234"))
                .andExpect(jsonPath("$.pinLogged").value(false));

        // Reversal 0420 membalik saldo
        mockMvc.perform(post("/api/legacy/iso8583")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"mti\":\"0420\",\"processingCode\":\"011000\",\"pan\":\"6274120000001234\",\"amountIdr\":500000,\"stan\":\"000101\",\"pinValid\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mti").value("0430"))
                .andExpect(jsonPath("$.de39").value("00"));

        // Cek saldo kembali 2_000_000
        mockMvc.perform(post("/api/legacy/iso8583")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"mti\":\"0200\",\"processingCode\":\"311000\",\"pan\":\"6274120000001234\",\"amountIdr\":0,\"stan\":\"000102\",\"pinValid\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.balanceIdr").value(2_000_000));
    }

    @Test
    void soapBalanceSftpReconcileDanStranglerRouteBerfungsi() throws Exception {
        mockMvc.perform(post("/api/legacy/soap/balance")
                        .contentType(MediaType.APPLICATION_XML)
                        .content("<Envelope><Body><AccountNumber>1001001</AccountNumber></Body></Envelope>"))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("<AvailableBalance>5000000.00</AvailableBalance>")));

        mockMvc.perform(post("/api/legacy/sftp/reconcile")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"internal\":{\"REF-1\":\"100000.00\"},\"csvLines\":[\"ref,amount\",\"REF-1,95000.00\"]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("COMPLETED_WITH_EXCEPTIONS"));

        mockMvc.perform(get("/api/legacy/strangler/CAB-BDG-01"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.target").value("spring-boot-core"));
    }
}
```

### Menjalankan dan menguji

Dari folder modul `48-integrasi-dan-modernisasi-legacy/`, jalankan:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Hasil yang diharapkan:

```text
 :: Spring Boot ::                (v4.2.0)
...
Started BankLegacyApplicationTests in ... seconds
LULUS bank-legacy
```

Untuk mencoba endpoint secara manual:

```powershell
Push-Location .\kode\bank-legacy
.\mvnw.cmd spring-boot:run
```

Di jendela PowerShell lain:

```powershell
Invoke-RestMethod -Method Post -Uri "http://localhost:8080/api/legacy/soap/balance" `
  -ContentType "application/xml" `
  -Body "<Envelope><Body><AccountNumber>1001001</AccountNumber></Body></Envelope>"

Invoke-RestMethod -Uri "http://localhost:8080/api/legacy/strangler/CAB-BDG-01"
```

Responsnya menampilkan `<AvailableBalance>5000000.00</AvailableBalance>` dan `target : spring-boot-core`.

## Konvensi & best practice production

Tabel berikut merangkum celah yang harus ditutup saat berpindah dari simulasi lokal ke environment production:

| Area | Simulasi lokal (`kode/bank-legacy`) | Production |
|---|---|---|
| ISO 8583 | REST JSON + `ConcurrentHashMap` | jPOS (`ISOMsg`, `ISOPackager`, `QMUX`, TCP/TLS), echo `0800`/`0810`, HSM untuk `DE52` |
| Idempotency ATM | `Set<String>` berbasis `DE11` | Unique constraint DB `(DE41, DE11, DE7)` (+ `DE37`), `BR-14` |
| Saldo & jurnal | `Long` in-memory | `BigDecimal` (`NUMERIC(19,2)`), lock DB, jurnal reversal double-entry |
| Waktu & cut-off | Tanpa `Clock` | Inject `java.time.Clock` + `BusinessDateService` (`BR-15`, `BR-16` 21:00 WIB) |
| SOAP XML | Regex + text block | Spring Web Services contract-first (XSD/WSDL), JAXB/StAX anti-XXE, WS-Security |
| Batch SFTP | Array JSON + `HashMap` | Spring Integration SFTP (SSH key + `known_hosts`, file `.done` + SHA-256, `AcceptOnceFileListFilter` JDBC) |
| Validasi | `Map<String, Object>` | Java `record` DTO + `@Valid` + `ProblemDetail` |
| Strangler routing | `HashSet` `CAB-BDG-01` | Feature flag / API gateway, parity check, rollback cepat |

> [!IMPORTANT]
> **Di production:** Jangan pernah mencatat `DE52` (PIN block) atau nomor kartu penuh `DE2` (PAN) ke log aplikasi maupun trace OpenTelemetry. Selalu lakukan masking PAN (`6 digit awal + ****** + 4 digit akhir`) dan redaksi total PIN block sebelum logging, lalu tambahkan sanitizer di appender Logback sebagai pertahanan berlapis.

Tambahan disiplin operasional untuk tim production:

1. **Jaga domain tetap steril.** Adapter menerjemahkan kode protokol ke `WithdrawCash`, `InquireBalance`, dan `Money` di tepi sistem.
2. **Audit trail append-only.** Catat semua transaksi sukses, ditolak, maupun orphan reversal dengan `STAN`, `RRN`, `terminalId`, PAN ter-mask, dan waktu UTC dari `Clock`.
3. **Pastikan integritas file SFTP.** Baca hanya file yang selesai ditulis (via atomic rename atau file `.done` ber-hash SHA-256) dan simpan checksum beserta business date.
4. **Jangan auto-retry debit `0200` saat read timeout.** Gunakan reversal `0420` atau inquiry status untuk mencegah debit ganda.
5. **Pantau metrik channel.** Lacak rasio `DE39`, lonjakan reversal `0420`, jumlah orphan reversal, usia file SFTP terakhir, dan kasus `COMPLETED_WITH_EXCEPTIONS`.

## Kesalahan umum (anti-pattern)

### 1. Memproses reversal `0420` tanpa idempotency

```java
// Contoh salah: menambah saldo setiap kali 0420 masuk
if ("0420".equals(mti)) {
    long current = panBalances.getOrDefault(pan, 0L);
    panBalances.put(pan, current + amountIdr);
    return Map.of("mti", "0430", "de39", "00");
}
```

Akibatnya: retry `0420` dari switching saat jaringan lambat akan mengkredit saldo dua kali (double refund). Nominal pun rawan selisih bila diambil mentah dari `0420` tanpa mencocokkan nilai yang terdebet.

```java
// File: kode/bank-legacy/src/main/java/com/example/belajar/LegacyBankingAclService.java
        if ("0420".equals(mti)) {
            if (reversedStans.add(stan)) {
                Long debited = debitedByStan.getOrDefault(stan, 0L);
                if (debited > 0) {
                    panBalances.merge(pan, debited, Long::sum);
                }
            }
            return Map.of(
                    "mti", "0430",
                    "de2Masked", maskedPan,
                    "de11Stan", stan,
                    "de39", "00",
                    "pinLogged", false);
        }
```

Di production, simpan kunci unik `(terminal_id, stan, transmission_date_time)` di database dan balik saldo memakai jurnal reversal baru.

> [!WARNING]
> **Jebakan:** Mengabaikan pesan reversal `0420` setelah ATM mengalami timeout akan membuat saldo nasabah terdebet padahal uang tunai tidak keluar dari mesin ATM. Reversal `0420` wajib idempotent berdasarkan STAN/RRN (dan di production digabung dengan `DE41` serta `DE7` sesuai `BR-14`).

### 2. Mencatat PAN penuh atau PIN block `DE52` di log

```java
// Contoh salah: dump data kartu mentah ke log
log.info("ISO 8583 masuk: pan={}, pinBlock={}, stan={}", pan, pinBlock, stan);
```

Akibatnya: data kartu sensitif menyebar ke file log, aggregator seperti Loki/Elasticsearch, dan backup arsip — melanggar PCI DSS dan UU PDP.

```java
// Contoh benar: mask PAN dan redaksi penuh PIN block
String maskedPan = LegacyBankingAclService.maskPan(pan);
String safePin = (pinBlock == null) ? "NONE" : "[REDACTED]";
log.info("ISO 8583 masuk: mti={}, de2={}, de11={}, de52={}", mti, maskedPan, stan, safePin);
```

### 3. Parser XML default yang rentan XXE

```java
// Contoh salah: DocumentBuilderFactory tanpa mematikan DTD/external entities
DocumentBuilderFactory factory = DocumentBuilderFactory.newInstance();
Document doc = factory.newDocumentBuilder().parse(new InputSource(new StringReader(soapXml)));
```

Akibatnya: payload SOAP berisi `<!DOCTYPE>` dan entity eksternal dapat membaca file lokal server atau memicu DoS ekspansi entity.

```java
// Contoh benar: matikan DTD dan external entity
DocumentBuilderFactory factory = DocumentBuilderFactory.newInstance();
factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
factory.setFeature("http://xml.org/sax/features/external-general-entities", false);
factory.setFeature("http://xml.org/sax/features/external-parameter-entities", false);
factory.setXIncludeAware(false);
factory.setExpandEntityReferences(false);
```

### 4. Membandingkan nominal rekonsiliasi dengan `BigDecimal.equals`

```java
// Contoh salah: berbeda scale dianggap tidak sama
boolean cocok = new BigDecimal("100000.00").equals(new BigDecimal("100000")); // false
```

Akibatnya: transaksi yang nilainya identik memenuhi laporan `mismatches` sebagai false positive.

```java
// File: kode/bank-legacy/src/main/java/com/example/belajar/LegacyBankingAclService.java
            BigDecimal remote = sftpMap.get(entry.getKey());
            if (remote == null || remote.compareTo(entry.getValue()) != 0) {
                mismatches.add(entry.getKey());
            }
```

## Di dunia nyata

Di **Bank Kenari (PT Bank Kenari Nusantara)** yang melayani cabang Jakarta, Makassar, dan Jayapura, modernisasi berjalan bertahap per cabang percontohan — seperti `CAB-BDG-01` di simulasi — tanpa satu malam cut-over berisiko tinggi.

Ketika jaringan ATM di salah satu daerah terputus sebentar, switching mengirim gelombang reversal `0420`. Karena ACL memproses reversal secara idempotent, mencatat orphan reversal, dan menjaga jurnal append-only, saldo nasabah kembali tepat tanpa sengketa.

Setelah cut-off pukul 21:00 WIB, job EOD menarik CSV settlement BI-FAST dan ATM via SFTP. Jika muncul status `COMPLETED_WITH_EXCEPTIONS` karena satu baris selisih, operator EOD menindaklanjuti daftar `mismatches` tanpa menahan penutupan hari. Laporan trial balance cabang canary dibandingkan dengan core legacy setiap pagi sebelum tim memperluas daftar cabang.

Saat insiden terjadi — misalnya tiga transaksi ATM gagal dicocokkan karena file CSV switching terlambat datang atau ada duplikat referensi — tim operasi tidak perlu membuka log berisi PAN penuh atau mengedit tabel saldo secara manual. Jejak `STAN`, `RRN`, PAN ter-mask, dan hash file settlement cukup untuk menelusuri akar masalah dan membuat jurnal koreksi berpersetujuan maker-checker di keesokan paginya.

## Latihan

Kerjakan empat latihan mandiri di folder terpisah tanpa membuka `solusi/`, lalu jalankan dengan JDK 25 di `$env:JAVA_HOME`:

1. **[Dasar] ISO 8583 ATM Processor:** Tangani `0200` (`011000`, `311000`) ke `0210` (`DE39` `00`/`51`/`55`/`61`) dan reversal `0420` ke `0430` idempotent. Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md).
   - *Kriteria selesai:* `& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea Iso8583AtmProcessor.java` lulus dan mencetak `LULUS Iso8583AtmProcessor`.
2. **[Dasar] PAN & PIN Log Masker:** Mask `DE2` PAN (6 awal, 4 akhir) dan redaksi penuh `DE52` PIN block. Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md).
   - *Kriteria selesai:* `& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea PanPinLogMasker.java` lulus, hasil memuat `627412******9999`, tidak memuat `A1B2C3D4E5F60708`, dan mencetak `LULUS PanPinLogMasker`.
3. **[Menengah] SOAP Balance ACL Adapter:** Parse `<AccountNumber>` dari XML request dan bentuk `<BalanceInquiryResponse>`. Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md).
   - *Kriteria selesai:* `& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea SoapBalanceAclAdapter.java` lulus dan mencetak `LULUS SoapBalanceAclAdapter`.
4. **[Tantangan] SFTP Settlement Reconciler:** Cocokkan baris CSV settlement terhadap `Map<String, BigDecimal>` memakai `compareTo` dan laporkan referensi yang selisih atau tidak ada di internal. Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md).
   - *Kriteria selesai:* `& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea SftpSettlementReconciler.java` lulus, mengembalikan `["R2"]`, dan mencetak `LULUS SftpSettlementReconciler`.

## Ringkasan

- Tiga protokol legacy utama di perbankan Indonesia adalah **ISO 8583** (jPOS), **SOAP XML** (Spring Web Services contract-first), dan **batch CSV SFTP** (Spring Integration).
- Periksa validasi PIN (`DE39 = "55"`) sebelum mengecek limit (`61`) atau saldo (`51`) agar tidak membocorkan kondisi rekening.
- Reversal `0420` wajib idempotent dan membalas `0430` `DE39 = "00"` termasuk untuk orphan reversal (`BR-14`); production memakai kunci komposit `(DE41, DE11, DE7)`.
- Mask `DE2` PAN maksimal 6 digit awal dan 4 akhir; redaksi total `DE52` PIN block di log dan OpenTelemetry.
- Di production, ganti parser regex SOAP dengan contract-first XSD/WSDL dan parser anti-XXE.
- Gunakan `BigDecimal.compareTo`, pemeriksaan dua arah, deteksi duplikat referensi, dan status `COMPLETED_WITH_EXCEPTIONS` pada rekonsiliasi SFTP.
- Kombinasi **ACL** dan **Strangler Fig** menjaga domain core banking bersih dan memungkinkan migrasi bertahap per cabang.

## Referensi resmi

- [ISO 8583 Maintenance Agency Online Repository](https://standards.iso.org/iso/8583) — Standar struktur pesan dan data element ISO 8583.
- [jPOS Official Website & Documentation Hub](https://jpos.org/) — Framework Java untuk ISO 8583.
- [Spring Web Services Reference Documentation](https://docs.spring.io/spring-ws/docs/current/reference/html/) — Panduan SOAP contract-first, XSD/WSDL, dan WS-Security.
- [Spring Integration SFTP Reference Guide](https://docs.spring.io/spring-integration/reference/sftp.html) — `DefaultSftpSessionFactory`, `SftpInboundFileSynchronizer`, dan Java DSL SFTP.
- [Spring Boot Reference Documentation](https://docs.spring.io/spring-boot/reference/) — Dokumentasi Spring Boot 4.x.
- [PCI Security Standards Council (PCI SSC)](https://www.pcisecuritystandards.org/) — Standar masking PAN dan perlindungan PIN block.
- [OWASP XML External Entity Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/XML_External_Entity_Prevention_Cheat_Sheet.html) — Pencegahan serangan XXE di parser XML Java.
- [Martin Fowler — Strangler Fig Application](https://martinfowler.com/bliki/StranglerFigApplication.html) — Pola migrasi sistem legacy bertahap.

## Checkpoint capstone

Terapkan ke milestone **M5** pada [Capstone Mini Core Banking](../../capstone-core-banking/README.md):

- [ ] Adapter ATM ISO 8583 memproses `0200` (`011000`, `311000`) ke `0210` dengan `DE39` `00`, `51`, `55`, `61` (dan `91` saat issuer tidak tersedia).
- [ ] Reversal `0420` idempotent dengan kunci `(DE41, DE11, DE7)` sesuai `BR-14` dan membalas `0430` `DE39 = "00"` termasuk orphan reversal.
- [ ] Test membuktikan PAN penuh (`DE2`) dan PIN block (`DE52`) tidak pernah muncul di log maupun trace OpenTelemetry.
- [ ] Rekonsiliasi SFTP BI-FAST (Spring Integration) atau endpoint SOAP inquiry saldo (Spring Web Services) terisolasi di balik ACL.
- [ ] Routing Strangler Fig per kode cabang memisahkan traffic cabang canary tanpa membocorkan istilah protokol lama ke `account` dan `transaction`.

---

← [47 · Integrasi layanan Indonesia](../47-integrasi-layanan-indonesia/README.md) · [Bagian VI](../README.md) · [Silabus](../../../SILABUS.md) · [49 · AI/LLM](../49-ai-llm/README.md) →
