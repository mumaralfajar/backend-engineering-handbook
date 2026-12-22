# Modul 47 — Integrasi Layanan Indonesia di Spring Boot

> **Track:** Spring Boot (Java) · **Bagian VI:** Integrasi · **Level:** Lanjut · **Estimasi:** ±8 jam
>
> **Prasyarat:** [Modul 46 · Cloud deployment & operasi production](../../bagian-5-devops/46-cloud-deployment-dan-operasi-production/README.md) · Tidak memerlukan service eksternal dari `infra/` untuk simulasi lokal (seluruh integrasi pembayaran dimodelkan secara offline in-memory)

Pada **Bank Kenari (PT Bank Kenari Nusantara)**, transaksi perbankan tidak lagi hidup di dalam satu jaringan cabang internal. Nasabah dan mitra fintech menuntut transfer intrabank lewat Open API berstandar nasional, pembayaran merchant menggunakan QR code dinamis di meja kasir, serta transfer antarbank real-time 24/7 yang tetap aman saat koneksi jaringan terputus di tengah jalan. Di Indonesia, ketiga jalur tersebut bertemu pada ekosistem **SNAP BI** (Standar Nasional Open API Pembayaran), **QRIS** (Quick Response Code Indonesian Standard) berbasis spesifikasi EMVCo, dan **BI-FAST** (Bank Indonesia Fast Payment).

Modul ini membedah arsitektur integrasi tersebut di Spring Boot 4.2.0 (Java 25): verifikasi [signature](../../../05-lampiran/glosarium.md#signature) asimetris `SHA256withRSA` untuk [access token](../../../05-lampiran/glosarium.md#access-token) B2B, [HMAC](../../../05-lampiran/glosarium.md#hmac) `HMAC-SHA512` atas raw request body, [idempotency](../../../05-lampiran/glosarium.md#idempotency) `X-EXTERNAL-ID` dengan deteksi konflik fingerprint (`409 Conflict`), payload TLV QRIS MPM dinamis dengan CRC-16/CCITT-FALSE, serta simulasi BI-FAST. Seluruh kode di `kode/bank-indo` berjalan **offline in-memory** (`ConcurrentHashMap`, tanpa koneksi langsung ke ASPI, BI-FAST, QRIS, maupun PostgreSQL/Redis) agar setiap skenario dapat diuji deterministik di laptop Anda.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Merancang alur autentikasi Open API ala [SNAP BI](../../../05-lampiran/glosarium.md#istilah-domain-dan-regulasi-indonesia) dua tahap: penerbitan access token B2B dengan signature asimetris `SHA256withRSA` serta verifikasi transaksi dengan signature simetris `HMAC-SHA512` yang dibandingkan secara constant-time.
2. Mengonfigurasi injeksi [Clock](../../../05-lampiran/glosarium.md#clock) UTC untuk memvalidasi toleransi `X-TIMESTAMP` (±5 menit), masa berlaku token 900 detik, dan tanggal kalender bisnis secara deterministik pada unit test maupun integration test.
3. Menerapkan hash SHA-256 atas raw request body sebelum parsing JSON agar verifikasi `X-SIGNATURE` kebal terhadap perbedaan whitespace atau urutan field serializer.
4. Mengimplementasikan mekanisme [idempotency](../../../05-lampiran/glosarium.md#idempotency) `X-EXTERNAL-ID` per mitra dan per hari bisnis, termasuk membedakan replay identik (`200 OK`) dari konflik payload berbeda (`409 Conflict`) dengan kode respons 7 digit.
5. Membangun generator dan validator payload QRIS MPM dinamis berformat Tag-Length-Value (TLV) lengkap dengan tag `26`, `51`, `54`, dan checksum CRC-16/CCITT-FALSE pada tag `63`.
6. Membedakan batasan simulasi offline (`bank-indo`) terhadap kebutuhan sistem production nyata, khususnya pada persistensi ledger idempotency, penggunaan [BigDecimal](../../../05-lampiran/glosarium.md#bigdecimal), timezone `Asia/Jakarta`, manajemen secret/HSM, dan protokol rekonsiliasi BI-FAST.

## Konsep

### Masalah yang diselesaikan

Ketika **Bank Kenari (PT Bank Kenari Nusantara)** membuka kanal pembayaran bagi mitra eksternal, empat kegagalan nyata muncul bila aplikasi hanya memakai pola REST API internal:

1. **Replay attack.** Tanpa toleransi waktu (`X-TIMESTAMP`) dan pengikatan token ke `partnerId`, penyerang dapat mengirim ulang request lama yang tersadap untuk menerbitkan token atau memindahkan dana.
2. **Signature gagal akibat serialisasi ulang JSON.** Men-deserialize body ke DTO lalu men-serialize ulang dengan Jackson sebelum hash SHA-256 membuat perubahan spasi atau urutan field menggagalkan verifikasi (`401 Unauthorized`).
3. **Transfer ganda dan manipulasi payload saat retry.** Saat [timeout](../../../05-lampiran/glosarium.md#timeout) terjadi setelah bank memproses request, retry tanpa `X-EXTERNAL-ID` menggandakan debit. Sebaliknya, memakai ulang kunci yang sama untuk nominal berbeda tanpa cek fingerprint menimbulkan selisih rekonsiliasi.
4. **Payload QRIS korup.** Format EMVCo tidak memakai delimiter. Satu kesalahan hitung panjang byte UTF-8 atau checksum CRC-16 membuat seluruh QR ditolak aplikasi mobile banking.

Karena spesifikasi teknis penuh ASPI dan BI-FAST (ISO 20022) bersifat tertutup/berkembang, seluruh integrasi di modul ini dibatasi di balik [anti-corruption layer](../../../05-lampiran/glosarium.md#anti-corruption-layer) dan ditandai `simulationMode: true` agar jelas terpisah dari switching nasional.

### Arsitektur lapisan integrasi dan batas simulasi

Di proyek `kode/bank-indo`, seluruh alur masuk dari mitra, kasir QRIS, dan permintaan transfer antarbank dirangkum ke dalam satu service inti (`IndoPaymentService`) dan satu controller (`IndoPaymentController`). Diagram berikut memetakan jalur request dari mitra hingga ke mekanisme kontrol internal di modul ini:

```mermaid
flowchart LR
    MIT["Mitra Fintech"] -->|"SHA256withRSA"| TOK["POST /v1.0/access-token/b2b"]
    TOK -->|"Token 900s + Clock UTC"| REG["Registry Token In-Memory"]
    MIT -->|"Bearer + HMAC-SHA512"| TRX["POST /v1.0/transfer-intrabank"]
    TRX --> HASH["SHA-256 Raw Body"]
    HASH --> EXT["Cek X-EXTERNAL-ID Harian"]
    EXT --> CORE["Simulasi Ledger Intrabank"]
    MIT -->|"Bearer + Timestamp"| BIF["POST /v1.0/bifast/transfer"]
    BIF --> FP["Cek Fingerprint Payload"]
    KAS["POS Merchant"] -->|"Merchant + Nominal"| QRS["POST /v1.0/qris/dynamic"]
    QRS --> TLV["EMVCo TLV + CRC-16"]
```

Sebelum masuk ke detail masing-masing algoritma, tabel berikut membandingkan secara eksplisit apa yang dijalankan secara **offline/simulasi** di `kode/bank-indo` dengan padanan **live service** yang wajib ada saat di-deploy ke production Bank Kenari:

| Komponen | Implementasi di `kode/bank-indo` (offline) | Kebutuhan di production Bank Kenari |
|---|---|---|
| Registrasi key dan secret mitra | `ConcurrentHashMap` in-memory (`partnerKeys`, `partnerSecrets`) | HSM / Vault / KMS + rotasi key terjadwal tanpa restart |
| Penyimpanan `issuedTokens` | `ConcurrentHashMap<String, IssuedToken>` | Redis terenkripsi atau token JWT bertanda tangan dengan JWKS/revocation list |
| Registry `X-EXTERNAL-ID` dan BI-FAST ledger | `Set` / `Map` in-memory (hilang saat restart, tidak aman multi-pod) | Tabel PostgreSQL dengan constraint `UNIQUE` + transaksi ACID atau Redis atomik |
| Tipe nominal uang | `long` bilangan bulat IDR (`amountIdr`) | [BigDecimal](../../../05-lampiran/glosarium.md#bigdecimal) scale 2 (`NUMERIC(19,2)`) dengan `RoundingMode` eksplisit |
| Zona waktu tanggal bisnis | `LocalDate.now(clock)` dengan `Clock.systemUTC()` | `BusinessDateService` dan kalender zona `Asia/Jakarta` sesuai `BR-13` |
| Koneksi BI-FAST dan switching QRIS | Respons langsung `simulationMode: true` (`SETTLED`) | Client HTTP + mTLS + ISO 20022/switching resmi + state `UNKNOWN` dan rekonsiliasi EOD |
| Autentikasi endpoint QRIS & BI-FAST | `/qris/dynamic` tanpa auth; `/bifast/transfer` cek token + timestamp | Semua endpoint mitra wajib OAuth/token B2B, `HMAC-SHA512`, scope, dan rate limiting |

Memahami jurang ini sejak awal membantu Anda menghindari jebakan menyalin kode prototipe langsung ke layanan finansial yang melayani nasabah sungguhan. Setiap potongan kode di modul ini mengajarkan mekanika protokol yang benar sambil meminimalkan beban infrastruktur lokal.

### SNAP BI: access token B2B dengan signature asimetris

Standar Nasional Open API Pembayaran (**SNAP BI**) ditetapkan oleh Bank Indonesia dan sejak 1 September 2023 pengelolaannya dialihkan ke ASPI (Asosiasi Sistem Pembayaran Indonesia). Pada arsitektur B2B SNAP, mitra tidak pernah mengirim password atau `clientSecret` langsung ke endpoint penerbitan token. Sebagai gantinya, tahap pertama (`POST /v1.0/access-token/b2b`, service code `73`) menggunakan kriptografi **asimetris** `SHA256withRSA`:

- **Mitra** menyimpan **private key** di lingkungan mereka yang terisolasi dan menandatangani string `clientKey + "|" + X-TIMESTAMP`.
- **Bank Kenari** hanya menyimpan **public key** mitra yang telah didaftarkan saat proses onboarding.

Mengapa tahap token memakai kriptografi asimetris, sedangkan tahap transaksi memakai kriptografi simetris? Alasannya adalah kombinasi keamanan dan performa. Pertukaran token terjadi relatif jarang (sekali tiap ±15 menit per mitra karena `expiresIn` bernilai `900` detik), sehingga biaya komputasi verifikasi RSA 2048-bit sangat kecil dibandingkan manfaat keamanannya: walaupun database public key bank bocor, penyerang tetap tidak bisa memalsukan token karena tidak memiliki private key mitra. Sebaliknya, request transaksi terjadi ratusan hingga ribuan kali per detik, sehingga algoritma simetris `HMAC-SHA512` memberi latensi yang jauh lebih rendah sekaligus membuktikan integritas body JSON.

Urutan interaksi dua tahap tersebut terlihat pada sequence diagram berikut:

```mermaid
sequenceDiagram
    participant M as Mitra Fintech
    participant C as IndoPaymentController
    participant S as IndoPaymentService
    participant K as Clock (UTC)

    M->>C: POST /v1.0/access-token/b2b (X-CLIENT-KEY, X-TIMESTAMP, X-SIGNATURE)
    C->>S: issueB2bToken(clientKey, timestamp, signature)
    S->>K: clock.instant()
    S->>S: Validasi |reqTime - serverNow| <= 300 detik
    S->>S: Verifikasi SHA256withRSA(clientKey + "|" + timestamp)
    S-->>C: 200 OK (responseCode 2007300, accessToken, expiresIn 900)
    M->>C: POST /v1.0/transfer-intrabank (Bearer token, X-TIMESTAMP, X-SIGNATURE, X-EXTERNAL-ID)
    C->>S: validateAccessTokenAndTimestamp(partnerId, token, timestamp)
    C->>S: verifySymmetricSignature(..., rawBody, ...)
    C->>S: processTransferWithExternalId(partnerId, LocalDate.now(clock), externalId, amountIdr)
    S-->>C: 200 OK (2001700) atau 409 Conflict (4091701)
```

Di dalam `IndoPaymentService`, kita sengaja menyuntikkan `java.time.Clock` melalui constructor sehingga waktu server tidak dikunci ke `Instant.now()`. Perhatikan bagaimana method `issueB2bToken` dan `validateAccessTokenAndTimestamp` memanfaatkan `clock` tersebut:

```java
// File: kode/bank-indo/src/main/java/com/example/belajar/IndoPaymentService.java
    public Map<String, Object> issueB2bToken(
            String clientKey, String timestampIso, String signatureBase64) {
        return issueB2bToken(clientKey, timestampIso, signatureBase64, clock.instant());
    }

    public Map<String, Object> issueB2bToken(
            String clientKey, String timestampIso, String signatureBase64, Instant serverNow) {
        Instant reqTime = Instant.parse(timestampIso);
        long diffSeconds = Math.abs(Duration.between(reqTime, serverNow).getSeconds());
        if (diffSeconds > 300) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "4017300: X-TIMESTAMP melebihi toleransi 5 menit");
        }
        PublicKey pk = partnerKeys.get(clientKey);
        if (pk == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "4017300: Client key tidak terdaftar");
        }
        try {
            Signature sig = Signature.getInstance("SHA256withRSA");
            sig.initVerify(pk);
            sig.update((clientKey + "|" + timestampIso).getBytes(StandardCharsets.UTF_8));
            boolean valid = sig.verify(Base64.getDecoder().decode(signatureBase64));
            if (!valid) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "4017300: Signature asimetris tidak valid");
            }
        } catch (ResponseStatusException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "4017300: Gagal memverifikasi signature");
        }
        String token = "snap-b2b-" + clientKey + "-" + UUID.randomUUID();
        issuedTokens.put(token, new IssuedToken(clientKey, serverNow.plusSeconds(900)));
        return Map.of(
                "responseCode", "2007300",
                "accessToken", token,
                "tokenType", "Bearer",
                "expiresIn", 900);
    }

    public void validateAccessTokenAndTimestamp(String partnerId, String accessToken, String timestampIso) {
        IssuedToken tok = issuedTokens.get(accessToken);
        Instant now = clock.instant();
        if (tok == null || !tok.partnerId().equals(partnerId) || now.isAfter(tok.expiresAt())) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "4011700: Access token tidak valid atau kedaluwarsa");
        }
        Instant reqTime = Instant.parse(timestampIso);
        if (Math.abs(Duration.between(reqTime, now).getSeconds()) > 300) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "4011700: X-TIMESTAMP melebihi toleransi 5 menit");
        }
    }
```

Ada beberapa detail penting dan edge case di blok kode di atas yang patut dicermati:

- **Toleransi `±300` detik (`Math.abs`):** Menolak timestamp terlalu lampau (replay) maupun terlalu maju (clock skew). Di production, sinkronisasi NTP wajib aktif.
- **Pengikatan token ke `partnerId`:** `record IssuedToken(String partnerId, Instant expiresAt)` mencegah confused deputy saat `partner-01` memakai token milik `partner-02`.
- **Format `timestampIso`:** `Instant.parse` hanya menerima [UTC](../../../05-lampiran/glosarium.md#utc) berakhiran `Z`. Standar publik SNAP umumnya memakai offset zona waktu (misalnya `+07:00`), jadi di production gunakan `OffsetDateTime.parse(...).toInstant()` dan tangkap `DateTimeParseException` sebagai `400`/`401`.
- **Token dan rotasi key:** Demo memakai `UUID.randomUUID()`. Di production, gunakan token `SecureRandom` (≥256-bit) di Redis atau JWT/JWKS, serta dukung daftar public key aktif sementara saat rotasi sertifikat mitra.

### SNAP BI: signature simetris transaksi dan raw request body

Setelah memperoleh token B2B, setiap pemanggilan endpoint transaksi seperti `POST /v1.0/transfer-intrabank` wajib membawa header `Authorization: Bearer <accessToken>`, `X-TIMESTAMP`, `X-PARTNER-ID`, `X-EXTERNAL-ID`, dan `X-SIGNATURE` simetris. Format `stringToSign` mengikuti urutan tetap lima komponen yang dipisahkan tanda titik dua (`:`):

```text
stringToSign = HTTPMethod + ":" + RelativePath + ":" + AccessToken + ":"
             + Lowercase(Hex(SHA-256(MinifiedBody))) + ":" + X-TIMESTAMP
```

Signature dihitung sebagai `Base64(HMAC-SHA512(clientSecret, stringToSign))`. Perhatikan mengapa body HTTP di-hash lebih dulu menggunakan SHA-256 lalu dikonversi menjadi heksadesimal huruf kecil sebelum masuk ke `HMAC-SHA512`:

1. **Menjaga ukuran input HMAC tetap ringkas dan seragam**, walaupun payload transfer massal (bulk transfer) berukuran puluhan kilobyte.
2. **Menjamin integritas end-to-end seluruh isi request**: mengubah satu digit saja pada field `amount` akan menghasilkan hash SHA-256 yang sama sekali berbeda (efek avalanche) dan membatalkan `HMAC-SHA512`.

Implementasi di `IndoPaymentService.verifySymmetricSignature` menunjukkan tiga prinsip keamanan kriptografi yang esensial:

```java
// File: kode/bank-indo/src/main/java/com/example/belajar/IndoPaymentService.java
    public boolean verifySymmetricSignature(
            String method,
            String relativePath,
            String accessToken,
            String minifiedBody,
            String timestampIso,
            String clientSecret,
            String providedSignatureBase64) {
        try {
            MessageDigest sha256 = MessageDigest.getInstance("SHA-256");
            byte[] bodyHash = sha256.digest(minifiedBody.getBytes(StandardCharsets.UTF_8));
            String bodyHashHex = HexFormat.of().formatHex(bodyHash).toLowerCase();
            String stringToSign = method.toUpperCase() + ":" + relativePath + ":" + accessToken
                    + ":" + bodyHashHex + ":" + timestampIso;

            Mac hmac = Mac.getInstance("HmacSHA512");
            hmac.init(new SecretKeySpec(clientSecret.getBytes(StandardCharsets.UTF_8), "HmacSHA512"));
            String expectedBase64 = Base64.getEncoder()
                    .encodeToString(hmac.doFinal(stringToSign.getBytes(StandardCharsets.UTF_8)));

            return MessageDigest.isEqual(
                    expectedBase64.getBytes(StandardCharsets.UTF_8),
                    providedSignatureBase64.getBytes(StandardCharsets.UTF_8));
        } catch (Exception ex) {
            return false;
        }
    }
```

Perhatikan `MessageDigest.isEqual(...)` alih-alih `String.equals()`. Pembandingan biasa berhenti pada karakter pertama yang berbeda sehingga berisiko membuka celah timing side-channel attack. `MessageDigest.isEqual` berjalan constant-time terhadap panjang array byte.

Aspek kritis berikutnya terletak pada cara `IndoPaymentController` menerima request body:

```java
// File: kode/bank-indo/src/main/java/com/example/belajar/IndoPaymentController.java
    private static final Pattern AMOUNT_PATTERN = Pattern.compile("\"amount\"\\s*:\\s*(\\d+)");
    // ...
    @PostMapping("/transfer-intrabank")
    public Map<String, Object> transferIntrabank(
            @RequestHeader("Authorization") String authHeader,
            @RequestHeader("X-TIMESTAMP") String timestamp,
            @RequestHeader("X-SIGNATURE") String signature,
            @RequestHeader("X-EXTERNAL-ID") String externalId,
            @RequestHeader(value = "X-PARTNER-ID", defaultValue = "partner-01") String partnerId,
            @RequestBody String rawBody) {
        String token = authHeader.replaceFirst("(?i)^Bearer\\s+", "");
        service.validateAccessTokenAndTimestamp(partnerId, token, timestamp);
        String secret = service.getPartnerSecret(partnerId);
        boolean ok = service.verifySymmetricSignature(
                "POST",
                "/v1.0/transfer-intrabank",
                token,
                rawBody,
                timestamp,
                secret,
                signature);
        if (!ok) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "4011700: Signature simetris tidak valid");
        }
        long amountIdr = parseAmount(rawBody);
        return service.processTransferWithExternalId(partnerId, LocalDate.now(clock), externalId, amountIdr);
    }
```

Dengan `@RequestBody String rawBody`, signature diverifikasi sebelum payload masuk ke Jackson (prinsip verify-before-parse). Trade-off regex `AMOUNT_PATTERN` pada demo: ia hanya membaca integer datar seperti `{"amount":350000}`, gagal pada angka desimal (`"350000.00"`), objek bersarang SNAP (`{"amount":{"value":"350000.00","currency":"IDR"}}`), atau teks catatan yang memuat kata `"amount"`. Di production, setelah `rawBody` terverifikasi, parse ke `record` DTO beranotasi `@Valid` bertipe [BigDecimal](../../../05-lampiran/glosarium.md#bigdecimal).

### Idempotency `X-EXTERNAL-ID`, fingerprint payload, dan kode respons 7 digit

Di ekosistem pembayaran Indonesia, kunci [idempotency](../../../05-lampiran/glosarium.md#idempotency) SNAP bernama `X-EXTERNAL-ID`. Satu transaksi yang gagal menerima respons akibat gangguan jaringan tidak boleh dianggap batal begitu saja oleh mitra; mitra perlu mengirim ulang request atau melakukan status inquiry. Namun, ada dua semantik idempotency yang berbeda yang sengaja diperlihatkan oleh `IndoPaymentService`:

1. **Penolakan duplikat harian pada `transfer-intrabank` (`processTransferWithExternalId`).** Kunci gabungan `partnerId + ":" + businessDate + ":" + externalId` disimpan pada `usedExternalIds`. Pengiriman ulang dengan `X-EXTERNAL-ID` sama pada tanggal bisnis yang sama langsung ditolak dengan HTTP `409 Conflict` (`4091701`). Pendekatan ini mengikuti aturan SNAP yang mewajibkan mitra menghasilkan `X-EXTERNAL-ID` unik setiap hari kalender per mitra.
2. **Idempotent replay dengan deteksi konflik fingerprint pada `bifast/transfer` (`simulateBiFastTransfer`).** `biFastLedger` memetakan `externalId` ke `record BiFastEntry(String fingerprint, Map<String, Object> response)` dengan fingerprint `fromAcc + "|" + toBank + "|" + amountIdr`. Bila request retry membawa `externalId` dan fingerprint yang **persis sama**, server mengembalikan respons cached (`200 OK`, `SETTLED`) tanpa mengeksekusi debit ulang. Sebaliknya, bila `externalId` yang sama dipakai ulang dengan `amountIdr`, `fromAccount`, atau `toBankCode` berbeda, server langsung menolak dengan HTTP `409 Conflict` (`4091701`).

```java
// File: kode/bank-indo/src/main/java/com/example/belajar/IndoPaymentService.java
    public Map<String, Object> processTransferWithExternalId(
            String partnerId, LocalDate businessDate, String externalId, long amountIdr) {
        String key = partnerId + ":" + businessDate + ":" + externalId;
        if (!usedExternalIds.add(key)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "4091701: X-EXTERNAL-ID duplikat hari ini");
        }
        return Map.of(
                "responseCode", "2001700",
                "externalId", externalId,
                "amountIdr", amountIdr,
                "status", "SUCCESS");
    }

    public Map<String, Object> simulateBiFastTransfer(String externalId, String fromAcc, String toBank, long amountIdr) {
        String fp = fromAcc + "|" + toBank + "|" + amountIdr;
        BiFastEntry created = new BiFastEntry(fp, Map.of(
                "simulationMode", true,
                "externalId", externalId,
                "fromAccount", fromAcc,
                "toBankCode", toBank,
                "amountIdr", amountIdr,
                "status", "SETTLED"));
        BiFastEntry existing = biFastLedger.putIfAbsent(externalId, created);
        if (existing != null && !existing.fingerprint().equals(fp)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "4091701: X-EXTERNAL-ID dipakai ulang dengan payload berbeda");
        }
        return existing != null ? existing.response() : created.response();
    }
```

Perhatikan satu catatan ketidakselarasan halus antara demo `bank-indo` dan spesifikasi penuh [Capstone Mini Core Banking](../../capstone-core-banking/README.md) (`BR-13`):

- Di `bank-indo`, `LocalDate.now(clock)` memakai `Clock.systemUTC()` yang berarti pergantian tanggal terjadi pada pukul **00:00 UTC (07:00 WIB)**. Pada `BR-13` capstone Bank Kenari, tanggal keunikan `X-EXTERNAL-ID` mengikuti kalender bisnis zona **`Asia/Jakarta`**, dan pada production Anda harus menuliskan `LocalDate.now(clock.withZone(ZoneId.of("Asia/Jakarta")))` atau mengambilnya dari `BusinessDateService`.
- Selain itu, `biFastLedger` di demo ini menggunakan `externalId` polos sebagai key map tanpa memisahkan `partnerId` dan `businessDate`. Di sistem multi-mitra production, dua mitra berbeda bisa saja secara kebetulan memilih nomor `BIF-01` yang sama, sehingga scope key wajib mencakup `(partnerId, businessDate, externalId)`.
- Terakhir, `ResponseStatusException` dipakai di sini agar ringkas, padahal dalam `BR-12`/kontrak SNAP nyata, body error harus mengikuti format terstruktur ([Problem Details](../../../05-lampiran/glosarium.md#problem-details) RFC 9457 untuk API internal, atau objek `{"responseCode": "4091701", "responseMessage": "..."}` untuk Open API SNAP).

Kode respons 7 digit pada SNAP BI menyatukan tiga informasi dalam satu string numerik agar mudah dipetakan oleh sistem monitoring lintas bank:

| Bagian | Jumlah digit | Contoh (`2001700`) | Contoh (`4091701`) | Contoh (`4017300`) |
|---|---|---|---|---|
| HTTP Status Code | 3 digit | `200` (OK) | `409` (Conflict) | `401` (Unauthorized) |
| Service Code | 2 digit | `17` (Transfer Intrabank) | `17` (Transfer Intrabank) | `73` (Access Token B2B) |
| Case Code | 2 digit | `00` (Sukses) | `01` (Konflik `X-EXTERNAL-ID` demo) | `00` (Unauthorized) |

Catatan penting: `bank-indo` memakai `4091701` untuk menandai konflik `X-EXTERNAL-ID`, sedangkan `capstone-core-banking/README.md` mencontohkan `4091700` sebagai kategori conflict umum. Saat membangun integrasi nyata dengan bank atau switching tertentu, **wajib** merujuk daftar case code resmi pada portal dokumentasi ASPI terbaru karena penetapan digit akhir bisa berbeda per layanan.

Untuk transfer antarbank **BI-FAST**, simulasi `bank-indo` langsung mengembalikan status `SETTLED` karena tidak ada jaringan switching nyata. Namun di sistem production Bank Kenari (`BR-35`), transfer BI-FAST tidak boleh mengasumsikan bahwa timeout jaringan berarti transaksi gagal. Diagram state berikut merangkum siklus status yang aman agar bank tidak pernah mengembalikan dana sementara bank tujuan ternyata sudah menerima uang:

```mermaid
stateDiagram-v2
    [*] --> INITIATED : Dana ditahan di rekening penampungan
    INITIATED --> SENT : Request diterima simulator BI-FAST
    INITIATED --> FAILED : Ditolak sinkron sebelum diproses
    INITIATED --> UNKNOWN : Timeout jaringan saat kirim
    SENT --> SUCCESS : Hasil inquiry sukses
    SENT --> FAILED : Hasil inquiry gagal final
    SENT --> UNKNOWN : Timeout saat status inquiry
    UNKNOWN --> SUCCESS : Inquiry ulang sukses
    UNKNOWN --> FAILED : Inquiry ulang gagal final
    UNKNOWN --> INVESTIGATION : Batas retry tercapai (masuk antrean back office)
    FAILED --> [*] : Jurnal reversal dan dana kembali ke pengirim
    SUCCESS --> [*] : Settlement final terhadap giro pada BI
```

### QRIS EMVCo MPM: struktur TLV dan checksum CRC-16/CCITT-FALSE

Berbeda dari JSON yang fleksibel namun memakan banyak karakter, **QRIS MPM** (Merchant Presented Mode) harus muat di dalam QR code yang cepat dipindai kamera ponsel berkualitas rendah sekalipun. Standar EMVCo memecahkan kebutuhan ini menggunakan pengodean **Tag-Length-Value (TLV)**: setiap elemen disusun berurutan sebagai `2 digit Tag` + `2 digit Panjang (desimal 00–99)` + `Nilai`. Tidak ada spasi, tanda kutip, ataupun separator di antara field.

Contohnya, potongan `010212` berarti Tag `01` (Point of Initiation Method), panjang `02` byte, dengan nilai `12` (QR dinamis — satu tagihan untuk satu nominal). Potongan `540525000` berarti Tag `54` (Transaction Amount), panjang `05` byte, dengan nilai `25000` (Rp25.000).

Pada metode `generateDynamicQrisPayload`, kita juga menyertakan sub-TLV bersarang di dalam Tag `26` (informasi merchant acquirer) dan Tag `51` (identitas nasional QRIS):

| Tag | Nama EMVCo | Nilai di `bank-indo` | Keterangan |
|---|---|---|---|
| `00` | Payload Format Indicator | `01` | Versi spesifikasi payload EMVCo |
| `01` | Point of Initiation | `12` | `11` untuk statis, `12` untuk dinamis |
| `26` | Merchant Account Info (Acquirer) | Sub-TLV: `00`=`ID.CO.QRIS.WWW`, `01`=`936009140000000001`, `03`=`UMI` | Identitas merchant pada acquirer |
| `51` | Merchant Account Info (Nasional) | Sub-TLV: `00`=`ID.CO.QRIS.WWW`, `02`=`ID1020000000001`, `03`=`UMI` | Berisi NMID nasional dan kriteria merchant |
| `52` | Merchant Category Code (MCC) | `5812` | Kategori usaha (restoran/makan minum, edukasi) |
| `53` | Transaction Currency | `360` | Kode ISO 4217 untuk Rupiah (IDR) |
| `54` | Transaction Amount | `String.valueOf(amountIdr)` | Nominal wajib terisi untuk QRIS dinamis |
| `58` | Country Code | `ID` | Kode negara ISO 3166-1 alpha-2 |
| `59` | Merchant Name | Parameter `merchantName` | Nama merchant yang tampil di layar aplikasi nasabah |
| `60` | Merchant City | `BANDUNG` | Kota lokasi merchant |
| `63` | CRC | `6304` + 4 hex uppercase | Checksum CRC-16/CCITT-FALSE atas seluruh string termasuk `6304` |

Perhatikan cara `IndoPaymentService` membangun TLV dan menghitung checksum CRC-16/CCITT-FALSE (polynomial `0x1021`, nilai awal `0xFFFF`, tanpa refleksi input/output, tanpa XOR akhir):

```java
// File: kode/bank-indo/src/main/java/com/example/belajar/IndoPaymentService.java
    // Simulasi edukasi EMVCo MPM / QRIS TLV (menyertakan tag 26, 51, 54, dan CRC-16 tag 63).
    public String generateDynamicQrisPayload(String merchantName, long amountIdr) {
        String mai26 = tlv("00", "ID.CO.QRIS.WWW") + tlv("01", "936009140000000001") + tlv("03", "UMI");
        String nmid51 = tlv("00", "ID.CO.QRIS.WWW") + tlv("02", "ID1020000000001") + tlv("03", "UMI");
        String base = tlv("00", "01")
                + tlv("01", "12")
                + tlv("26", mai26)
                + tlv("51", nmid51)
                + tlv("52", "5812")
                + tlv("53", "360")
                + tlv("54", String.valueOf(amountIdr))
                + tlv("58", "ID")
                + tlv("59", merchantName)
                + tlv("60", "BANDUNG")
                + "6304";
        return base + computeCrc16Ccitt(base);
    }

    public boolean verifyQrisCrc16(String payload) {
        if (payload == null || payload.length() < 8) {
            return false;
        }
        String withoutCrc = payload.substring(0, payload.length() - 4);
        String providedCrc = payload.substring(payload.length() - 4);
        return computeCrc16Ccitt(withoutCrc).equalsIgnoreCase(providedCrc);
    }

    private static String tlv(String tag, String value) {
        int len = value.getBytes(StandardCharsets.UTF_8).length;
        if (len > 99) {
            throw new IllegalArgumentException("Panjang nilai TLV melebihi 99 byte untuk tag " + tag);
        }
        return tag + String.format("%02d", len) + value;
    }

    public static String computeCrc16Ccitt(String input) {
        int crc = 0xFFFF;
        for (byte b : input.getBytes(StandardCharsets.UTF_8)) {
            crc ^= (b & 0xFF) << 8;
            for (int i = 0; i < 8; i++) {
                if ((crc & 0x8000) != 0) {
                    crc = ((crc << 1) ^ 0x1021) & 0xFFFF;
                } else {
                    crc = (crc << 1) & 0xFFFF;
                }
            }
        }
        return String.format("%04X", crc);
    }
```

Tiga detail teknis membuat helper `tlv(...)` dan `computeCrc16Ccitt(...)` di atas tahan banting:

1. **Hitung byte UTF-8, bukan `String.length()`.** Method `tlv` memakai `getBytes(StandardCharsets.UTF_8).length` dan menolak nilai >`99` byte agar karakter multibyte tidak menggeser offset parser aplikasi pembayaran.
2. **Sertakan `"6304"` saat menghitung CRC.** Spesifikasi EMVCo mewajibkan tag checksum dan panjangnya ikut diproses sebelum 4 digit hex hasil CRC ditempel di akhir.
3. **Vektor uji dan masa berlaku.** Input `"123456789"` wajib menghasilkan `"29B1"`. Di sistem kasir nyata, QRIS dinamis diberi kedaluwarsa (default 15 menit) dan status atomik (`PENDING` → `PAID`/`EXPIRED`) untuk mencegah pembayaran ganda.

## Praktik

Pada bagian ini kita menelusuri satu per satu berkas nyata di `kode/bank-indo` agar Anda mengetahui alasan di balik setiap konfigurasi dan baris kode, lalu menjalankan pengujian otomatis di PowerShell.

### Langkah 1 · Meninjau struktur project dan konfigurasi

Project contoh menggunakan **Spring Boot 4.2.0** dengan **Java 25** dan Maven Wrapper (`mvnw.cmd`). Perhatikan `pom.xml` hanya menarik dependency minimal yang dibutuhkan untuk API web dan validasi — sengaja tidak memasang driver database, Redis, atau broker agar modul ini dapat langsung dijalankan di mana saja tanpa container tambahan:

```xml
<!-- File: kode/bank-indo/pom.xml -->
    <parent>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-starter-parent</artifactId>
        <version>4.2.0</version>
        <relativePath/>
    </parent>

    <groupId>com.example.belajar</groupId>
    <artifactId>bank-indo</artifactId>
    <version>0.1.0-SNAPSHOT</version>
    <name>bank-indo</name>
    <description>Integrasi SNAP BI, QRIS EMVCo &amp; BI-FAST untuk Bank Kenari</description>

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

Konfigurasi aplikasi berada di `kode/bank-indo/src/main/resources/application.properties`:

```properties
# File: kode/bank-indo/src/main/resources/application.properties
app.snap.default-client-secret=${APP_SNAP_DEFAULT_CLIENT_SECRET:dev-only-snap-client-secret-32b!}
```

Fallback `dev-only-snap-client-secret-32b!` memudahkan start lokal tanpa konfigurasi tambahan. Di staging dan production, hapus default tersebut dan wajibkan injection dari secret manager (`Kubernetes Secret`, `AWS Secrets Manager`, atau `Vault`) agar aplikasi fail fast saat secret tidak tersedia.

### Langkah 2 · Menyuntikkan `Clock` UTC pada bootstrap aplikasi

Pada `BankIndoApplication.java`, kita mendaftarkan satu bean `Clock` berbasis UTC. Semua service dan controller yang membutuhkan waktu saat ini maupun tanggal bisnis akan menerima bean ini lewat constructor injection:

```java
// File: kode/bank-indo/src/main/java/com/example/belajar/BankIndoApplication.java
package com.example.belajar;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;

import java.time.Clock;

@SpringBootApplication
public class BankIndoApplication {

    public static void main(String[] args) {
        SpringApplication.run(BankIndoApplication.class, args);
    }

    @Bean
    Clock systemClock() {
        return Clock.systemUTC();
    }
}
```

Mengapa langkah kecil ini sangat bernilai? Di dalam unit test maupun test slice, Anda cukup meneruskan `Clock.fixed(Instant.parse("2026-12-23T01:00:00Z"), ZoneOffset.UTC)` ke constructor `IndoPaymentService`. Tanpa menunggu jam dinding nyata selama 15 menit, Anda dapat menguji kedaluwarsa token `900` detik, penolakan `X-TIMESTAMP` di detik ke-301, dan pergantian `businessDate` tepat pada batas tengah malam.

### Langkah 3 · Memeriksa state in-memory dan constructor `IndoPaymentService`

Mari perhatikan bagian atas `IndoPaymentService.java` untuk melihat bagaimana dependency dan struktur state in-memory dirakit:

```java
// File: kode/bank-indo/src/main/java/com/example/belajar/IndoPaymentService.java
@Service
public class IndoPaymentService {

    private record IssuedToken(String partnerId, Instant expiresAt) {}
    private record BiFastEntry(String fingerprint, Map<String, Object> response) {}

    private final Clock clock;
    private final String defaultPartnerSecret;
    private final Map<String, PublicKey> partnerKeys = new ConcurrentHashMap<>();
    private final Map<String, String> partnerSecrets = new ConcurrentHashMap<>();
    private final Map<String, IssuedToken> issuedTokens = new ConcurrentHashMap<>();
    private final Set<String> usedExternalIds = ConcurrentHashMap.newKeySet();
    private final Map<String, BiFastEntry> biFastLedger = new ConcurrentHashMap<>();

    @Autowired
    public IndoPaymentService(
            Clock clock,
            @Value("${app.snap.default-client-secret}") String defaultPartnerSecret) {
        this.clock = clock;
        this.defaultPartnerSecret = defaultPartnerSecret;
    }

    public IndoPaymentService() {
        this(Clock.systemUTC(), "dev-only-snap-client-secret-32b!");
    }
```

Anotasi `@Autowired` di constructor dua parameter diperlukan agar Spring Boot tidak bingung memilih antara constructor untuk DI dan constructor tanpa argumen (yang disediakan sebagai kenyamanan bila Anda ingin menginstansiasi service secara manual di unit test cepat). Seluruh koleksi memakai `ConcurrentHashMap` dan `ConcurrentHashMap.newKeySet()` sehingga operasi `add` pada `usedExternalIds` serta `putIfAbsent` pada `biFastLedger` bersifat **atomik dan thread-safe** di dalam satu JVM.

### Langkah 4 · Mengekspos endpoint SNAP, QRIS, dan BI-FAST di `IndoPaymentController`

Selain `transferIntrabank` yang sudah kita bedah pada bagian Konsep, `IndoPaymentController` juga menyediakan endpoint token B2B, generator QRIS dinamis, dan simulasi BI-FAST:

```java
// File: kode/bank-indo/src/main/java/com/example/belajar/IndoPaymentController.java
    @PostMapping("/access-token/b2b")
    public Map<String, Object> accessTokenB2b(
            @RequestHeader("X-CLIENT-KEY") String clientKey,
            @RequestHeader("X-TIMESTAMP") String timestamp,
            @RequestHeader("X-SIGNATURE") String signature) {
        return service.issueB2bToken(clientKey, timestamp, signature);
    }

    @PostMapping("/qris/dynamic")
    public Map<String, Object> createDynamicQris(@RequestBody Map<String, Object> req) {
        String merchant = String.valueOf(req.getOrDefault("merchantName", "KOPI CONTOH"));
        long amount = ((Number) req.getOrDefault("amountIdr", 25000)).longValue();
        String payload = service.generateDynamicQrisPayload(merchant, amount);
        return Map.of("simulationMode", true, "payload", payload, "crcValid", service.verifyQrisCrc16(payload));
    }

    @PostMapping("/bifast/transfer")
    public Map<String, Object> biFastTransfer(
            @RequestHeader("Authorization") String authHeader,
            @RequestHeader("X-TIMESTAMP") String timestamp,
            @RequestHeader(value = "X-PARTNER-ID", defaultValue = "partner-01") String partnerId,
            @RequestHeader("X-EXTERNAL-ID") String externalId,
            @RequestBody Map<String, Object> req) {
        String token = authHeader.replaceFirst("(?i)^Bearer\\s+", "");
        service.validateAccessTokenAndTimestamp(partnerId, token, timestamp);
        String fromAcc = String.valueOf(req.getOrDefault("fromAccount", "1001001"));
        String toBank = String.valueOf(req.getOrDefault("toBankCode", "BMRIIDJA"));
        long amount = ((Number) req.getOrDefault("amountIdr", 100_000)).longValue();
        return service.simulateBiFastTransfer(externalId, fromAcc, toBank, amount);
    }
```

Perhatikan dua penyederhanaan sadar yang ada di controller demo ini dan harus diperketat ketika Anda memindahkannya ke arsitektur capstone atau production:

1. `/v1.0/qris/dynamic` sengaja tidak diberi autentikasi agar mudah diuji dengan satu request JSON saat mempelajari struktur TLV dan CRC-16. Di production, endpoint pembentuk QRIS wajib dilindungi autentikasi mitra/merchant agar pihak asing tidak bisa membuat tagihan atas nama merchant nasabah.
2. `/v1.0/bifast/transfer` memvalidasi `accessToken` dan `X-TIMESTAMP`, tetapi belum memverifikasi `X-SIGNATURE` simetris `HMAC-SHA512` atas `rawBody` seperti `/v1.0/transfer-intrabank`. Di production, seluruh endpoint transaksi yang mengubah saldo wajib memakai verifikasi signature simetris dan filter `rawBody` yang seragam.
3. Parameter `X-PARTNER-ID` memiliki `defaultValue = "partner-01"` untuk kenyamanan pengujian lokal; di production, header identitas mitra wajib bersifat eksplisit dan divalidasi kesesuaiannya dengan klaim pada token OAuth/B2B.

### Langkah 5 · Memverifikasi seluruh alur melalui `BankIndoApplicationTests`

Test integrasi berbasis `MockMvc` di `BankIndoApplicationTests.java` tidak menggunakan mock palsu untuk kriptografi: ia membangkitkan key pair RSA 2048-bit sungguhan, menandatangani request token B2B, menghitung digest SHA-256 + `HMAC-SHA512`, dan menguji penolakan timestamp lama, token palsu, duplikat `X-EXTERNAL-ID`, serta konflik fingerprint payload BI-FAST.

```java
// File: kode/bank-indo/src/test/java/com/example/belajar/BankIndoApplicationTests.java
        // Token palsu yang tidak pernah diterbitkan ditolak 401
        mockMvc.perform(post("/v1.0/transfer-intrabank")
                        .header("Authorization", "Bearer tok-palsu")
                        .header("X-PARTNER-ID", "partner-01")
                        .header("X-TIMESTAMP", nowIso)
                        .header("X-SIGNATURE", symSig)
                        .header("X-EXTERNAL-ID", "EXT-47-00")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/v1.0/transfer-intrabank")
                        .header("Authorization", "Bearer " + token)
                        .header("X-PARTNER-ID", "partner-01")
                        .header("X-TIMESTAMP", nowIso)
                        .header("X-SIGNATURE", symSig)
                        .header("X-EXTERNAL-ID", "EXT-47-01")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.responseCode").value("2001700"))
                .andExpect(jsonPath("$.amountIdr").value(350000));

        // Duplikat X-EXTERNAL-ID ditolak 409
        mockMvc.perform(post("/v1.0/transfer-intrabank")
                        .header("Authorization", "Bearer " + token)
                        .header("X-PARTNER-ID", "partner-01")
                        .header("X-TIMESTAMP", nowIso)
                        .header("X-SIGNATURE", symSig)
                        .header("X-EXTERNAL-ID", "EXT-47-01")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isConflict());
```

Pada test kedua (`qrisDinamisMemuatTag26Dan51SertaBiFastMenolakPayloadBerbeda`), assertion memastikan payload QRIS mengandung `ID.CO.QRIS.WWW` dengan `crcValid: true`, replay BI-FAST identik tetap `200 OK`, dan pemakaian ulang `X-EXTERNAL-ID` `BIF-01` dengan nominal `999000` (berbeda dari `100000`) ditolak dengan HTTP `409 Conflict`.

### Menjalankan dan menguji

Dari root folder modul `02-spring-boot/bagian-6-integrasi/47-integrasi-layanan-indonesia`, jalankan skrip pengujian PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Hasil yang diharapkan di terminal:

```text
:: Spring Boot ::                (v4.2.0)
...
Started BankIndoApplicationTests in ... seconds
LULUS bank-indo
```

Jika Anda ingin menyalakan server HTTP lokal untuk mengeksplorasi endpoint `/v1.0/qris/dynamic` secara interaktif memakai `Invoke-RestMethod` atau Bruno, jalankan:

```powershell
Push-Location .\kode\bank-indo
.\mvnw.cmd spring-boot:run
Pop-Location
```

Pada jendela PowerShell lain, Anda bisa mengirim request simulasi QRIS dinamis:

```powershell
Invoke-RestMethod -Method Post `
  -Uri "http://localhost:8080/v1.0/qris/dynamic" `
  -ContentType "application/json" `
  -Body '{"merchantName":"KOPI CONTOH","amountIdr":25000}'
```

Hasil JSON yang diharapkan memuat flag `"simulationMode": true`, string TLV diawali `"000201010212..."` yang memuat tag `26`, `51`, `540525000`, serta `"crcValid": true`.

## Konvensi & best practice production

Saat membawa pola integrasi layanan Indonesia dari sandbox lokal ke layanan pembayaran **Bank Kenari (PT Bank Kenari Nusantara)** yang melayani lalu lintas nasabah nyata, terapkan prinsip-prinsip berikut:

1. **Persistensi ACID untuk idempotency.** Pada multi-pod Kubernetes, `ConcurrentHashMap` tidak terbagi dan hilang saat restart. Simpan record `(partner_id, business_date, external_id)` + hash payload di PostgreSQL (`UNIQUE`) atau Redis (`SET NX EX`).
2. **Filter `rawBody` terpusat.** Ganti pola `@RequestBody String` + regex dengan satu `OncePerRequestFilter` terbatas ukuran untuk `/v1.0/**` yang menyalin raw bytes untuk verifikasi `HMAC-SHA512`, lalu meneruskannya ke DTO `record` (`@Valid`).
3. **Secret per mitra & rotasi.** Hapus `defaultPartnerSecret` bersama; simpan public key RSA dan `clientSecret` terenkripsi per mitra di Vault/HSM dengan pemisahan kredensial sandbox dan production.
4. **[Audit trail](../../../05-lampiran/glosarium.md#audit-trail) & masking.** Catat kegagalan signature, timestamp, dan `409` beserta `X-PARTNER-ID`, `X-EXTERNAL-ID`, correlation ID, dan kode 7 digit—tanpa pernah mencatat `accessToken`, `clientSecret`, `X-SIGNATURE`, NIK, atau nomor rekening penuh.
5. **[TLS](../../../05-lampiran/glosarium.md#tls) 1.3 & mTLS.** Signature menjaga integritas, bukan kerahasiaan; wajibkan HTTPS/TLS 1.3, mTLS, dan IP allowlisting untuk koneksi mitra dan switching.
6. **`BigDecimal` & parameter regulasi.** Gunakan `BigDecimal` scale 2 (`NUMERIC(19,2)`) dan simpan batas nominal, TTL token, toleransi timestamp, serta MDR di tabel bertanggal efektif (`effective_from`).

> [!IMPORTANT]
> **Di production:** Selalu validasi selisih `X-TIMESTAMP` dengan toleransi maksimal ±5 menit memakai `Clock` yang tersinkronisasi NTP, hitung hash SHA-256 atas raw request body persis seperti yang diterima di jaringan sebelum di-parse atau di-reformat oleh serializer JSON, dan simpan keunikan `X-EXTERNAL-ID` secara atomik di database atau cache terdistribusi sesuai tanggal kalender bisnis `Asia/Jakarta`.

> [!CAUTION]
> **Keamanan:** Nilai placeholder `dev-only-snap-client-secret-32b!` di `application.properties` dan key RSA yang dibangkitkan di dalam test hanya untuk simulasi lokal. Jangan pernah menaruh `clientSecret` atau private key sungguhan di dalam repository Git, file konfigurasi default, maupun image Docker.

## Kesalahan umum (anti-pattern)

Berikut lima kesalahan nyata yang paling sering terjadi saat tim backend mengintegrasikan SNAP BI, QRIS, dan BI-FAST di Spring Boot:

### 1. Menghitung SHA-256 atas JSON hasil serialisasi ulang DTO

```java
// Contoh salah — ilustrasi, tidak untuk dijalankan
@PostMapping("/v1.0/transfer-intrabank")
public Map<String, Object> transfer(
        @RequestHeader("X-SIGNATURE") String sig,
        @RequestBody TransferRequest req) throws Exception {
    // Jackson bisa mengubah urutan field, format angka 100.00 -> 100.0, atau menghapus spasi
    String reserialized = objectMapper.writeValueAsString(req);
    boolean valid = service.verifySymmetricSignature("POST", "/v1.0/transfer-intrabank", token, reserialized, ts, secret, sig);
    // ...
}
```

Akibatnya: Request yang sah dari mitra gagal lolos verifikasi `X-SIGNATURE` dengan HTTP `401 Unauthorized` setiap kali urutan properti JSON, spasi, atau representasi desimal berbeda antara library JSON mitra dan Jackson. Lebih buruk lagi, payload tidak tepercaya sudah di-parse menjadi object Java sebelum identitas pengirim terverifikasi.

```java
// File: kode/bank-indo/src/main/java/com/example/belajar/IndoPaymentController.java
    @PostMapping("/transfer-intrabank")
    public Map<String, Object> transferIntrabank(
            @RequestHeader("Authorization") String authHeader,
            @RequestHeader("X-TIMESTAMP") String timestamp,
            @RequestHeader("X-SIGNATURE") String signature,
            @RequestHeader("X-EXTERNAL-ID") String externalId,
            @RequestHeader(value = "X-PARTNER-ID", defaultValue = "partner-01") String partnerId,
            @RequestBody String rawBody) {
        String token = authHeader.replaceFirst("(?i)^Bearer\\s+", "");
        service.validateAccessTokenAndTimestamp(partnerId, token, timestamp);
        String secret = service.getPartnerSecret(partnerId);
        boolean ok = service.verifySymmetricSignature(
                "POST",
                "/v1.0/transfer-intrabank",
                token,
                rawBody,
                timestamp,
                secret,
                signature);
        if (!ok) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "4011700: Signature simetris tidak valid");
        }
        long amountIdr = parseAmount(rawBody);
        return service.processTransferWithExternalId(partnerId, LocalDate.now(clock), externalId, amountIdr);
    }
```

### 2. Membandingkan nilai signature HMAC dengan `String.equals()`

```java
// Contoh salah — ilustrasi, tidak untuk dijalankan
String expectedBase64 = Base64.getEncoder()
        .encodeToString(hmac.doFinal(stringToSign.getBytes(StandardCharsets.UTF_8)));
return expectedBase64.equals(providedSignatureBase64);
```

Akibatnya: `String.equals()` berhenti pada byte pertama yang berbeda sehingga membuka celah *timing attack*. Meski eksploitasi melalui internet publik memerlukan analisis statistik banyak sampel, pada jaringan internal berlatensi rendah atau API ber-traffic tinggi kebiasaan ini tetap melanggar standar audit keamanan perbankan.

```java
// File: kode/bank-indo/src/main/java/com/example/belajar/IndoPaymentService.java
            String expectedBase64 = Base64.getEncoder()
                    .encodeToString(hmac.doFinal(stringToSign.getBytes(StandardCharsets.UTF_8)));

            return MessageDigest.isEqual(
                    expectedBase64.getBytes(StandardCharsets.UTF_8),
                    providedSignatureBase64.getBytes(StandardCharsets.UTF_8));
```

### 3. Memanggil `Instant.now()` dan `LocalDate.now()` langsung tanpa `Clock`

```java
// Contoh salah — ilustrasi, tidak untuk dijalankan
public void validateTimestampAndDate(String timestampIso, String externalId) {
    Instant reqTime = Instant.parse(timestampIso);
    if (Math.abs(Duration.between(reqTime, Instant.now()).getSeconds()) > 300) {
        throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Expired");
    }
    String key = externalId + ":" + LocalDate.now();
    // Tidak bisa diuji deterministik pada batas tengah malam atau expiry 900s!
}
```

Akibatnya: Pengujian otomatis untuk masa berlaku token 900 detik dan batas pergantian hari bisnis menjadi rapuh (*flaky*) atau membutuhkan `Thread.sleep()`. Selain itu, di lingkungan container dengan timezone default UTC, `LocalDate.now()` berganti hari pada pukul 07:00 WIB sehingga jendela keunikan `X-EXTERNAL-ID` meleset tujuh jam dari kalender bisnis Indonesia.

```java
// File: kode/bank-indo/src/main/java/com/example/belajar/IndoPaymentService.java
    @Autowired
    public IndoPaymentService(
            Clock clock,
            @Value("${app.snap.default-client-secret}") String defaultPartnerSecret) {
        this.clock = clock;
        this.defaultPartnerSecret = defaultPartnerSecret;
    }
```

Pada pemanggilan produksi di Indonesia, kombinasikan bean `Clock` tersebut dengan zona eksplisit `ZoneId.of("Asia/Jakarta")` (atau `BusinessDateService` milik core banking) saat membentuk kunci harian `X-EXTERNAL-ID`.

### 4. Menggunakan ulang `X-EXTERNAL-ID` tanpa validasi fingerprint payload

```java
// Contoh salah — ilustrasi, tidak untuk dijalankan
BiFastEntry existing = biFastLedger.putIfAbsent(externalId, created);
// Langsung kembalikan response lama tanpa memeriksa apakah nominal & tujuan sama!
return existing != null ? existing.response() : created.response();
```

Akibatnya: Jika klien yang mengalami bug atau pihak tak berwenang mengirim `X-EXTERNAL-ID` lama (`BIF-01`) untuk transfer baru bernominal Rp999.000 (sementara request awal hanya Rp100.000), server diam-diam mengembalikan `200 OK SETTLED` dengan data lama. Rekonsiliasi mitra dan bank akan selisih besar karena mitra mengira Rp999.000 telah terkirim.

```java
// File: kode/bank-indo/src/main/java/com/example/belajar/IndoPaymentService.java
        BiFastEntry existing = biFastLedger.putIfAbsent(externalId, created);
        if (existing != null && !existing.fingerprint().equals(fp)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "4091701: X-EXTERNAL-ID dipakai ulang dengan payload berbeda");
        }
        return existing != null ? existing.response() : created.response();
```

### 5. Menghitung panjang TLV QRIS dengan `value.length()` dan melupakan `"6304"` pada CRC-16

```java
// Contoh salah — ilustrasi, tidak untuk dijalankan
String tlvSalah = tag + String.format("%02d", value.length()) + value;
String payloadTanpaHeaderCrc = tlvSalah;
String crcSalah = computeCrc16Ccitt(payloadTanpaHeaderCrc);
return payloadTanpaHeaderCrc + "6304" + crcSalah;
```

Akibatnya: Untuk nama merchant berisi karakter multibyte UTF-8, jumlah karakter Java (`char` UTF-16) tidak sama dengan jumlah byte UTF-8 sehingga parser QRIS bergeser dan gagal membaca tag berikutnya. Selain itu, mengecualikan `"6304"` dari perhitungan CRC-16 membuat seluruh aplikasi mobile banking menolak QR code dengan pesan format tidak valid.

```java
// File: kode/bank-indo/src/main/java/com/example/belajar/IndoPaymentService.java
    private static String tlv(String tag, String value) {
        int len = value.getBytes(StandardCharsets.UTF_8).length;
        if (len > 99) {
            throw new IllegalArgumentException("Panjang nilai TLV melebihi 99 byte untuk tag " + tag);
        }
        return tag + String.format("%02d", len) + value;
    }
```

> [!WARNING]
> **Jebakan:** Menghitung hash SHA-256 dari JSON yang di-serialize ulang dengan urutan field berbeda atau spasi tambahan akan membuat verifikasi `X-SIGNATURE` simetris mitra selalu gagal dengan HTTP `401`. Selalu simpan dan hash raw request body persis sebelum masuk ke deserialisasi DTO, dan pastikan `"6304"` ikut masuk ke perhitungan CRC-16/CCITT-FALSE QRIS.

## Di dunia nyata

Di **Bank Kenari (PT Bank Kenari Nusantara)** yang memiliki operasional cabang di tiga zona waktu — Jakarta (`Asia/Jakarta`), Makassar (`Asia/Makassar`), dan Jayapura (`Asia/Jayapura`) — integrasi pembayaran tidak pernah ditaruh di dalam class core ledger. Tim arsitektur menempatkannya di modul terpisah (`payment-gateway`) yang bertindak sebagai **anti-corruption layer**: semua kontrak eksternal seperti header `X-EXTERNAL-ID`, signature `HMAC-SHA512`, tag TLV `26`/`51`/`63`, dan kode respons 7 digit berhenti di batas gateway. Core ledger di belakangnya hanya menerima command domain murni seperti `PostIntrabankTransfer` atau `SettleQrisPayment` dengan `BigDecimal` scale 2 dan `businessDate` resmi bank.

Saat onboarding mitra fintech baru, tim keamanan dan operasional Bank Kenari menjalankan proses bertahap di lingkungan sandbox sebelum berpindah ke production: penukaran sertifikat RSA 2048-bit, pendaftaran IP egress mitra untuk mTLS, pengujian kasus batas seperti clock skew ±301 detik, replay `X-EXTERNAL-ID` pada tanggal sama vs hari berikutnya, serta uji payload QRIS lintas aplikasi mobile banking. Pada malam hari ketika proses EOD (End of Day) berjalan setelah cut-off pukul 21:00 WIB, tim back office juga mengunduh file rekonsiliasi settlement dari switching BI-FAST dan QRIS untuk dicocokkan terhadap jurnal akun penampungan (`2-3000`) dan tagihan settlement (`1-3000`). Setiap selisih satu rupiah pun langsung masuk antrean investigasi sebelum tanggal bisnis dinaikkan ke hari kerja berikutnya.

## Latihan

Kerjakan keempat latihan mandiri berikut tanpa melihat folder `solusi/` terlebih dahulu. Masing-masing solusi berupa satu file Java mandiri yang dapat dijalankan langsung menggunakan Java 25 (`$env:JAVA_HOME`) dengan flag `-ea` untuk mengaktifkan `assert`.

1. **[Dasar]** **Latihan 1 — SNAP Asymmetric Token Verifier:** Buat class `SnapAsymmetricTokenVerifier` yang menerima `clientKey`, `Instant timestamp`, `sigB64`, `PublicKey`, dan `Instant serverNow`. Validasi bahwa selisih absolut waktu tidak melebihi `300` detik lalu verifikasi signature `SHA256withRSA` atas string `clientKey + "|" + timestamp`. (Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md))
   - *Kriteria selesai:* Perintah `& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea SnapAsymmetricTokenVerifier.java` di folder `solusi/latihan-1` meloloskan assertion selisih `+60` detik, menolak selisih `+400` detik, dan mencetak `LULUS SnapAsymmetricTokenVerifier`.
2. **[Menengah]** **Latihan 2 — SNAP Symmetric HMAC Guard:** Buat class `SnapSymmetricHmacGuard` yang menyusun `stringToSign` dengan hash SHA-256 lowercase hex dari `minifiedBody`, menghitung `HMAC-SHA512` dalam Base64, dan membandingkan signature secara constant-time menggunakan `MessageDigest.isEqual`. (Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md))
   - *Kriteria selesai:* Perintah `& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea SnapSymmetricHmacGuard.java` di folder `solusi/latihan-2` membuktikan payload `{"amt":10000}` cocok dengan signature-nya dan berbeda dari `{"amt":10001}`, lalu mencetak `LULUS SnapSymmetricHmacGuard`.
3. **[Menengah]** **Latihan 3 — QRIS EMVCo CRC-16 Generator:** Buat class `QrisEmvcoCrc16Generator` yang menyusun payload TLV QRIS dinamis (`00=01`, `01=12`, `54=25000`, `59=KOPI CONTOH`, diikuti `"6304"`) beserta 4 digit hex CRC-16/CCITT-FALSE (polynomial `0x1021`, init `0xFFFF`). Sebagai pengayaan tambahan, pastikan fungsi CRC Anda mengembalikan `29B1` untuk input `"123456789"` dan gunakan panjang byte UTF-8 pada helper `tlv`. (Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md))
   - *Kriteria selesai:* Perintah `& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea QrisEmvcoCrc16Generator.java` di folder `solusi/latihan-3` meloloskan assertion keberadaan `010212`, `540525000`, validitas checksum 4 karakter terakhir, dan mencetak `LULUS QrisEmvcoCrc16Generator`.
4. **[Tantangan]** **Latihan 4 — SNAP External ID Registry:** Buat class `SnapExternalIdRegistry` yang menegakkan keunikan `X-EXTERNAL-ID` per `(partnerId, businessDate)` dan mengembalikan kode respons 7 digit `"2001700"` untuk request baru atau `"4091701"` untuk duplikat di hari bisnis yang sama. Sebagai tantangan lanjutan, modifikasi registry agar thread-safe memakai `ConcurrentHashMap` dan simpan fingerprint payload seperti `biFastLedger` di `IndoPaymentService`. (Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md))
   - *Kriteria selesai:* Perintah `& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea SnapExternalIdRegistry.java` di folder `solusi/latihan-4` memastikan `(p1, d1, EXT-1)` mengembalikan `"2001700"`, pemanggilan ulang mengembalikan `"4091701"`, hari berikutnya `(p1, d1+1, EXT-1)` kembali `"2001700"`, dan mencetak `LULUS SnapExternalIdRegistry`.

## Ringkasan

- **SNAP BI** memisahkan autentikasi menjadi dua tahap: `SHA256withRSA` asimetris untuk token B2B (`900` detik) dan `HMAC-SHA512` simetris atas hash SHA-256 raw request body untuk transaksi.
- Bean `Clock` ter-inject menjaga validasi `X-TIMESTAMP` (±`300` detik), expiry token, dan tanggal bisnis (`Asia/Jakarta` di production) bebas flaky test.
- Verifikasi signature dilakukan sebelum parsing DTO dengan `MessageDigest.isEqual` (constant-time) agar kebal timing attack dan beda format JSON.
- `X-EXTERNAL-ID` mencegah double-posting saat timeout; validasi fingerprint payload menolak pemakaian ulang ID dengan nominal atau tujuan berbeda (`409 Conflict`).
- Kode respons 7 digit SNAP menggabungkan HTTP status (3 digit), service code (2 digit), dan case code (2 digit).
- QRIS EMVCo MPM memakai TLV panjang byte UTF-8 (tag `01=12`, `26`, `51`, `54`, `6304`) dan CRC-16/CCITT-FALSE (`0x1021`, init `0xFFFF`).
- `kode/bank-indo` adalah simulasi offline in-memory (`simulationMode: true`); production membutuhkan PostgreSQL/Redis, `BigDecimal`, Vault/HSM, mTLS, dan rekonsiliasi EOD BI-FAST (`UNKNOWN`).

## Referensi resmi

- [ASPI — Developer Portal Standar Nasional Open API Pembayaran (SNAP BI)](https://apidevportal.aspi-indonesia.or.id/)
- [ASPI — Asosiasi Sistem Pembayaran Indonesia (pengelola SNAP)](https://www.aspi-indonesia.or.id/)
- [Bank Indonesia — Sistem Pembayaran, QRIS & BI-FAST](https://www.bi.go.id/id/fungsi-utama/sistem-pembayaran/default.aspx)
- [Bank Indonesia — Standar Nasional Open API Pembayaran (SNAP)](https://www.bi.go.id/id/layanan/Standar/SNAP/default.aspx)
- [Bank Indonesia — Halaman Resmi QRIS](https://www.bi.go.id/id/fungsi-utama/sistem-pembayaran/ritel/kanal-layanan/QRIS/default.aspx)
- [Bank Indonesia — Siaran Pers Layanan BI-FAST](https://www.bi.go.id/id/publikasi/ruang-media/news-release/Pages/sp_2627924.aspx)
- [EMVCo — QR Code Specification](https://www.emvco.com/emv-technologies/qr-codes/)
- [Spring Boot Reference Documentation](https://docs.spring.io/spring-boot/index.html)

## Checkpoint capstone

Terapkan pola dari modul ini ke [Capstone Mini Core Banking](../../capstone-core-banking/README.md) pada milestone **M5** (modul `payment-gateway`):

- [ ] Verifikator access token B2B SNAP (`POST /v1.0/access-token/b2b`) memakai `SHA256withRSA`, toleransi `X-TIMESTAMP` ±5 menit dengan `Clock` ter-inject, dan TTL token `900` detik (`service code 73`).
- [ ] Endpoint transaksi SNAP memverifikasi `HMAC-SHA512` atas `rawBody` dengan `MessageDigest.isEqual` dan memakai filter caching body sebelum deserialisasi DTO `BigDecimal`.
- [ ] Registry `X-EXTERNAL-ID` dipersistensikan di PostgreSQL unik per `(X-PARTNER-ID, business_date_jakarta, X-EXTERNAL-ID)` beserta fingerprint payload (`BR-13`), mengembalikan HTTP `409` saat konflik.
- [ ] Generator QRIS MPM dinamis menyertakan tag `01=12`, `26`, `51`, `54`, kedaluwarsa 15 menit, pembayaran tunggal atomik, serta lulus vektor uji CRC-16 `"123456789"` → `29B1` (`BR-26`, `BR-28`).
- [ ] Alur transfer BI-FAST mempertahankan status `UNKNOWN` saat timeout jaringan dan melakukan inquiry ulang serta rekonsiliasi EOD tanpa mengembalikan dana sebelum status final `FAILED` (`BR-35`).

---

← [46 · Cloud deployment & operasi production](../../bagian-5-devops/46-cloud-deployment-dan-operasi-production/README.md) · [Bagian VI](../README.md) · [Silabus](../../../SILABUS.md) · [48 · Integrasi & modernisasi legacy](../48-integrasi-dan-modernisasi-legacy/README.md) →
