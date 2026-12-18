# Modul 33 · HTTP client, integrasi pihak ketiga & resilience

> **Track:** Spring Boot (Java) · **Bagian III:** Production-ready · **Level:** Menengah · **Estimasi:** ±6 jam
>
> **Prasyarat:** [Modul 20 · REST API: routing, DTO, pagination & versioning](../../bagian-2-fondasi-framework/20-rest-api-routing-dto-pagination-dan-versioning/README.md) dan [Modul 25 · Data access: transaksi, concurrency & idempotency](../../bagian-2-fondasi-framework/25-data-access-transaksi-concurrency-dan-idempotency/README.md)

Di sistem perbankan, aplikasi Anda tidak pernah hidup sendirian. **Bank Kenari (PT Bank Kenari Nusantara)** harus berbicara dengan jaringan switching BI-FAST untuk transfer antarbank, menerima callback status transaksi melalui [webhook](../../../05-lampiran/glosarium.md#webhook), serta memanggil layanan pihak ketiga lain lewat HTTP. Berbeda dengan pemanggilan method di dalam satu proses JVM yang hampir selalu berhasil atau langsung melempar exception dalam hitungan mikrodetik, panggilan jaringan bisa melambat tanpa batas waktu, terputus di tengah jalan setelah server tujuan memproses dana, atau gagal beruntun hingga melumpuhkan seluruh thread pool aplikasi Anda.

Modul ini membahas cara membangun integrasi HTTP yang tangguh di Spring Boot 4.2.0 dan Java 25: mulai dari merancang client modern dengan `RestClient` dan `@HttpExchange`, menetapkan [timeout](../../../05-lampiran/glosarium.md#timeout) koneksi dan baca secara eksplisit, melindungi sistem dari kegagalan berantai lewat [circuit breaker](../../../05-lampiran/glosarium.md#circuit-breaker), [retry](../../../05-lampiran/glosarium.md#retry) selektif, dan bulkhead, hingga menegakkan mesin status transfer BI-FAST (`BR-35`) serta verifikasi signature webhook HMAC-SHA256 secara constant-time.

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Merancang HTTP client sinkron di Spring Boot menggunakan `RestClient` dan interface deklaratif `@HttpExchange` dengan pemisahan `connectTimeout` dan `readTimeout` yang eksplisit.
2. Menerapkan pola [resilience](../../../05-lampiran/glosarium.md#resilience) (circuit breaker berbasis sliding window, retry selektif dengan [backoff](../../../05-lampiran/glosarium.md#backoff) dan jitter, serta bulkhead) agar gangguan satu mitra eksternal tidak merambat ke endpoint internal lain.
3. Mengimplementasikan siklus status transfer antarbank BI-FAST (`BR-35`) yang memperlakukan timeout sebagai `UNKNOWN`, menahan dana di rekening penampungan `2-3000`, dan menyelesaikan status lewat inquiry hingga batas 30 kali sebelum berstatus `INVESTIGATION`.
4. Menjaga [idempotency](../../../05-lampiran/glosarium.md#idempotency) panggilan eksternal menggunakan `Idempotency-Key` serta membedakan error transient yang layak di-retry dari error validasi yang harus ditolak langsung.
5. Memverifikasi keaslian payload webhook menggunakan `HMAC-SHA256` dan `MessageDigest.isEqual` untuk mencegah pemalsuan pesan maupun serangan timing attack.

---

## Konsep

### Masalah yang diselesaikan

Ketika Bank Kenari hanya melayani transaksi intrabank di dalam satu database PostgreSQL, kegagalan bersifat biner: transaksi database berhasil di-commit atau di-rollback. Begitu sistem terhubung ke layanan eksternal seperti simulator BI-FAST (`bifast-simulator`), muncul empat masalah nyata yang tidak bisa diselesaikan hanya dengan blok `try-catch` biasa:

1. **Thread pool habis akibat mitra lambat.** Jika `bifast-simulator` mengalami gangguan jaringan sehingga tidak merespons, HTTP client tanpa timeout akan membuat thread request menunggu tanpa batas waktu. Dalam hitungan detik, ratusan request teller dan mobile banking menumpuk, thread server habis, dan fitur intrabank maupun cek saldo ikut mati total.
2. **Kegagalan berantai (cascading failure).** Saat mitra eksternal sedang down, terus-menerus mengirim request baru hanya memperburuk antrean di kedua sisi. Aplikasi membutuhkan mekanisme untuk mendeteksi tingkat kegagalan yang tinggi dan langsung menolak request baru secara cepat (fail-fast) dengan respons [Problem Details](../../../05-lampiran/glosarium.md#problem-details) `503 Service Unavailable`.
3. **Status ambigu saat timeout transaksi uang.** Jika panggilan HTTP transfer keluar mengalami `SocketTimeoutException`, ada dua kemungkinan yang tidak bisa dibedakan dari sisi pengirim: request tidak pernah sampai ke switching, atau request sudah sampai dan dana sudah dikreditkan ke bank penerima tetapi respons `202 ACCEPTED` hilang di jaringan. Menganggap timeout sebagai `FAILED` lalu langsung mengembalikan saldo nasabah berisiko menciptakan kerugian ganda.
4. **Webhook palsu dan replay attack.** Callback status asinkron dari mitra dikirim ke endpoint publik aplikasi Anda. Tanpa verifikasi signature kriptografis yang aman, pihak tidak berwenang dapat mengirim request palsu yang menyatakan transfer gagal atau sukses.

Untuk memfokuskan pembelajaran pada logika inti tanpa bergantung pada container eksternal saat menjalankan unit dan integration test, project contoh di [`kode/bank-resilience`](kode/README.md) memisahkan model eksekusi menjadi simulator in-memory (`KenariBiFastGatewayService` berbasis `ConcurrentHashMap` dan `ArrayDeque`). Pada bagian Konsep berikut, kita membahas arsitektur HTTP client produksi (`RestClient`, `@HttpExchange`, Resilience4j) terlebih dahulu, lalu melihat bagaimana aturan domain yang sama (`BR-35`, sliding-window circuit breaker, dan HMAC-SHA256) diimplementasikan dan diuji secara deterministik di `kode/bank-resilience`.

### `RestClient`, `@HttpExchange`, dan anatomi timeout

Pada ekosistem Spring Boot 4, `RestClient` adalah HTTP client sinkron standar yang menggantikan `RestTemplate` (yang kini berstatus maintenance mode). `RestClient` menawarkan fluent API yang ringkas seperti `WebClient`, tetapi tetap berjalan di atas model blocking I/O standar Spring MVC sehingga Anda tidak perlu menarik stack reaktif WebFlux jika aplikasi Anda berbasis Servlet atau Virtual Threads Java 25.

Kapan memilih `RestClient` dibandingkan `WebClient`? Untuk mayoritas service perbankan yang memakai Spring MVC, JPA/JDBC, dan Virtual Threads, `RestClient` jauh lebih sederhana di-debug karena stack trace tetap linear, transaksi database terikat ke thread pemanggil, dan tidak ada risiko kebocoran operator reaktif yang ter-block. `WebClient` hanya tepat dipilih bila seluruh arsitektur service Anda memang reaktif end-to-end dengan WebFlux dan R2DBC.

Di atas `RestClient`, Spring menyediakan HTTP Interface client melalui anotasi `@HttpExchange` (bersama turunannya `@GetExchange`, `@PostExchange`, dan lainnya). Alih-alih menulis kode boilerplate pembentukan URI, header, dan serialisasi body di setiap method service, Anda cukup mendefinisikan sebuah interface Java, lalu Spring menghasilkan implementasi proxy-nya lewat `HttpServiceProxyFactory`. Pendekatan ini menjaga kontrak integrasi tetap bersih, mudah di-mock saat unit test, dan konsisten dengan gaya Spring Data repository.

Berikut adalah ilustrasi konfigurasi produksi untuk menggabungkan `RestClient`, factory request berbasis `java.net.http.HttpClient`, timeout eksplisit, dan `@HttpExchange`:

```java
// Pseudo-code, tidak untuk dijalankan (pola wiring produksi dengan spring-boot-starter-restclient)
@Configuration
public class BiFastClientConfig {

    @Bean
    BiFastHttpClient biFastHttpClient(RestClient.Builder builder, BiFastProperties props) {
        HttpClient jdkClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(2))
                .build();

        JdkClientHttpRequestFactory requestFactory = new JdkClientHttpRequestFactory(jdkClient);
        requestFactory.setReadTimeout(Duration.ofSeconds(5));

        RestClient restClient = builder
                .baseUrl(props.baseUrl())
                .requestFactory(requestFactory)
                .defaultHeader("X-Bank-Code", "990")
                .build();

        RestClientAdapter adapter = RestClientAdapter.create(restClient);
        HttpServiceProxyFactory factory = HttpServiceProxyFactory.builderFor(adapter).build();
        return factory.createClient(BiFastHttpClient.class);
    }
}

public interface BiFastHttpClient {
    @PostExchange("/api/v1/transfers")
    BiFastTransferResponse sendTransfer(
            @RequestHeader("Idempotency-Key") String idempotencyKey,
            @RequestBody BiFastTransferRequest request
    );

    @GetExchange("/api/v1/transfers/{endToEndId}")
    BiFastTransferResponse inquireStatus(@PathVariable String endToEndId);
}
```

Mengapa `connectTimeout` dan `readTimeout` harus dipisahkan? Keduanya melindungi fase jaringan yang berbeda:

- **`connectTimeout` (misalnya 2 detik):** batas waktu untuk menyelesaikan TCP three-way handshake (dan TLS handshake bila menggunakan HTTPS). Jika host mitra mati atau firewall membuang paket SYN, kegagalan terdeteksi cepat dalam 2 detik sehingga thread tidak terbuang menunggu koneksi yang tidak pernah terbentuk.
- **`readTimeout` (misalnya 5 detik):** batas waktu menunggu paket data berikutnya setelah koneksi berhasil dibuka. Pada sistem perbankan, pemrosesan di switching mitra biasanya memakan waktu beberapa ratus milidetik hingga beberapa detik. Jika lewat dari 5 detik tidak ada respons, client memutus penantian dengan `ResourceAccessException` (yang membungkus `HttpTimeoutException` atau `SocketTimeoutException`).

> [!NOTE]
> **Yang baru di versi berikutnya:** Pada Spring Framework 7 / Spring Boot 4, dukungan HTTP Interface Client semakin terintegrasi lewat `@ImportHttpServices` untuk registrasi deklaratif beberapa grup client eksternal secara otomatis beserta konfigurasi `RestClient` per grup, serta anotasi resilience bawaan seperti `@Retryable` dan `@ConcurrencyLimit` di core framework untuk kasus sederhana di luar Resilience4j.

Jika Anda membutuhkan kontrol pool koneksi tingkat lanjut (seperti batas total koneksi per route `maxConnPerRoute`, idle connection eviction, atau keep-alive kustom), gunakan `HttpComponentsClientHttpRequestFactory` yang dibackup oleh Apache HttpClient 5 sebagai pengganti `JdkClientHttpRequestFactory`. Apa pun library transport yang dipilih, aturan dasarnya sama: nilai default bawaan JDK atau library pihak ketiga sering kali bernilai tak terbatas (`0` atau tidak diset), sehingga Anda wajib menentukannya secara eksplisit di konfigurasi.

### Circuit breaker, retry selektif, backoff + jitter, dan bulkhead

Timeout membatasi durasi kegagalan per request, tetapi belum menghentikan banjir request ke layanan yang sudah jelas bermasalah. Di sinilah pola [resilience](../../../05-lampiran/glosarium.md#resilience) bekerja bersama secara berlapis.

#### 1. Circuit breaker (pemutus sirkuit)

Seperti sekring listrik di rumah, **circuit breaker** memantau rasio kegagalan panggilan ke suatu layanan eksternal dan memutus aliran request sementara ketika tingkat kegagalan melewati ambang batas. Circuit breaker memiliki tiga state utama:

```mermaid
stateDiagram-v2
    [*] --> CLOSED
    CLOSED --> OPEN : Rasio gagal >= 50% pada jendela panggilan
    OPEN --> HALF_OPEN : Durasi tunggu open berakhir
    HALF_OPEN --> CLOSED : Panggilan uji coba berhasil
    HALF_OPEN --> OPEN : Panggilan uji coba gagal
```

- **`CLOSED` (Normal):** Semua request diteruskan ke layanan mitra. Setiap hasil (sukses atau gagal) dicatat dalam sebuah **sliding window** (jendela geser). Ada dua jenis sliding window di Resilience4j: *count-based* (misalnya 20 panggilan terakhir) dan *time-based* (misalnya panggilan dalam 60 detik terakhir).
- **`OPEN` (Terbuka):** Begitu jumlah panggilan minimal terpenuhi (`minimumNumberOfCalls`) dan persentase kegagalan mencapai ambang (`failureRateThreshold`, misalnya 50%), sirkuit terbuka. Selama durasi tertentu (`waitDurationInOpenState`, misalnya 30 detik), setiap panggilan baru **langsung ditolak cepat** tanpa menyentuh jaringan sama sekali, biasanya dengan melempar `CallNotPermittedException` yang dipetakan controller menjadi HTTP `503 Service Unavailable`.
- **`HALF_OPEN` (Setengah Terbuka):** Setelah waktu tunggu habis, sirkuit mengizinkan sejumlah kecil panggilan percobaan (`permittedNumberOfCallsInHalfOpenState`, misalnya 3 panggilan) untuk menguji apakah mitra sudah pulih. Jika berhasil, sirkuit kembali ke `CLOSED`; jika gagal, sirkuit kembali ke `OPEN`.

Mengapa `minimumNumberOfCalls` sangat penting? Bayangkan di pagi hari baru ada 1 request masuk dan kebetulan gagal karena glitch sesaat. Tanpa batas minimal sampel, rasio kegagalan langsung terbaca `1/1 = 100%`, sehingga circuit langsung terbuka padahal sistem sebenarnya sehat.

Di proyek `kode/bank-resilience`, mekanisme sliding window count-based diimplementasikan secara ringkas menggunakan `ArrayDeque<Boolean>` dengan ukuran jendela `windowSize = 4` dan ambang kegagalan `>= 50%` (`failures * 2 >= windowSize`):

```java
// File: kode/bank-resilience/src/main/java/com/example/belajar/resilience/KenariBiFastGatewayService.java
    private void recordOutcome(boolean success) {
        recentOutcomes.addLast(success);
        if (recentOutcomes.size() > windowSize) {
            recentOutcomes.removeFirst();
        }
        if (recentOutcomes.size() == windowSize) {
            long failures = recentOutcomes.stream().filter(ok -> !ok).count();
            if (failures * 2 >= windowSize) {
                circuitOpen = true;
            }
        }
    }
```

Implementasi in-memory di atas sengaja menjaga fokus pada logika jendela geser 4 panggilan agar mudah diverifikasi di integration test. Di aplikasi production dengan `resilience4j-spring-boot3`, Anda cukup mengonfigurasi properti `resilience4j.circuitbreaker.instances.bifast` di `application.yml` sehingga transisi `OPEN -> HALF_OPEN -> CLOSED` berbasis waktu berjalan otomatis secara thread-safe tanpa mengunci method dengan `synchronized`.

#### 2. Retry selektif, exponential backoff, dan jitter

[Retry](../../../05-lampiran/glosarium.md#retry) berguna untuk mengatasi kegagalan sementara (*transient fault*) seperti gangguan jaringan sesaat atau HTTP `502 Bad Gateway`, `503 Service Unavailable`, dan `504 Gateway Timeout`. Namun, retry yang sembrono justru sangat berbahaya karena dua alasan:

1. **Tidak semua error boleh di-retry.** Error klien seperti `400 Bad Request`, `401 Unauthorized`, `403 Forbidden`, atau `422 Unprocessable Entity` bersifat deterministik. Mengulang request dengan payload yang sama tidak akan pernah membuatnya berhasil dan hanya membuang sumber daya.
2. **Operasi non-idempoten tidak boleh di-retry tanpa `Idempotency-Key`.** Jika Anda melakukan `POST /transfers` tanpa kunci idempotensi lalu me-retry karena timeout, Anda berisiko mengirim dana dua kali ke rekening tujuan.

Saat retry memang aman dilakukan, jangan pernah mengulang langsung tanpa jeda (`0 ms`). Jika ratusan instance aplikasi sama-sama langsung mengulang panggilan pada milidetik yang sama, layanan mitra yang baru mencoba pulih akan kembali tumbang oleh fenomena *thundering herd*. Gunakan **exponential backoff** (jeda membesar secara eksponensial, misalnya 500 ms, 1.000 ms, 2.000 ms) yang ditambah **jitter** (variasi acak kecil, misalnya ±20%) agar beban ulang tersebar merata.

#### 3. Bulkhead (sekat kedap air)

Istilah **bulkhead** berasal dari sekat kedap air pada lambung kapal: jika satu kompartemen bocor, air tidak membanjiri seluruh kapal. Pada backend Bank Kenari, bulkhead membatasi jumlah panggilan konkuren maksimum yang boleh mengantre ke satu layanan eksternal tertentu (misalnya maksimal 20 panggilan paralel ke `bifast-simulator`).

Resilience4j menyediakan dua tipe bulkhead:
- **Semaphore Bulkhead:** membatasi jumlah thread yang boleh masuk secara bersamaan menggunakan `Semaphore`. Ringan dan cocok untuk panggilan sinkron `RestClient` di Tomcat atau Virtual Threads.
- **Thread Pool Bulkhead:** memindahkan eksekusi ke thread pool terpisah dengan antrean terbatas, cocok untuk operasi asinkron yang mengembalikan `CompletableFuture`.

Ketika memakai Resilience4j secara bersamaan (`@Retry`, `@CircuitBreaker`, `@Bulkhead`), perhatikan urutan eksekusinya. Secara default, `Retry` berada di lapisan luar membungkus `CircuitBreaker` (`Retry -> CircuitBreaker -> HTTP Call`). Artinya, setiap percobaan retry dicatat oleh circuit breaker; bila di tengah percobaan retry sirkuit terbuka, percobaan berikutnya langsung gagal cepat dengan `CallNotPermittedException` tanpa menembak jaringan lagi.

### Mesin status BI-FAST (`BR-35`), idempotency, dan rekening penampungan `2-3000`

Dalam sistem pembayaran nyata, aturan bisnis sering kali lebih krusial daripada konfigurasi teknis library. Pada Capstone Mini Core Banking Bank Kenari, transfer antarbank via BI-FAST diatur oleh aturan **`BR-35`**:

```mermaid
flowchart LR
    APP["Core Banking Service"] --> CB{"Circuit Breaker CLOSED?"}
    CB -->|"OPEN (gagal >= 50%)"| FAST["Tolak Cepat 503 ProblemDetail"]
    CB -->|"CLOSED"| HTTP["RestClient / @HttpExchange + Timeout"]
    HTTP -->|"202 ACCEPTED"| SENT["SENT -> Inquiry Status"]
    HTTP -->|"Timeout / Ambigu"| UNK["UNKNOWN (Hold di 2-3000)"]
    UNK -->|"Job Inquiry <= 30x"| RES["SUCCESS / FAILED / INVESTIGATION"]
```

Mengapa alur ini dirancang demikian? Mari kita telusuri dampak akuntansinya pada jurnal double-entry Bank Kenari:

1. **Tahap inisiasi (`INITIATED` -> `SENT` atau `UNKNOWN`):** Ketika nasabah mengirim transfer BI-FAST sebesar Rp1.500.000 (ditambah biaya Rp2.500), saldo tabungan pengirim (`2-1000`) langsung didebit dan dana sebesar Rp1.500.000 dipindahkan ke **rekening penampungan transfer keluar (`2-3000`)**, sementara biaya dicatat ke pendapatan biaya (`4-1100`). Jika panggilan ke switching BI-FAST mengembalikan `202 ACCEPTED`, status menjadi `SENT`. Jika panggilan mengalami **timeout**, status wajib menjadi **`UNKNOWN`**, bukan `FAILED`. Dana tetap aman tertahan di rekening penampungan `2-3000` (`refunded = false`).
2. **Tahap konfirmasi via Inquiry (`BR-35`):** Job terjadwal (seperti yang dibahas di Modul 31 dengan ShedLock) memanggil endpoint inquiry status ke BI-FAST setiap 1 menit, maksimal 30 kali percobaan:
   - Jika hasil inquiry adalah **`SUCCESS`**, transfer final berhasil; jurnal penyelesaian mendebit rekening penampungan `2-3000` dan mengkredit `1-2000` (Giro pada BI).
   - Jika hasil inquiry adalah **`FAILED`**, barulah sistem aman membalik dana (`refunded = true`) dari `2-3000` kembali ke rekening tabungan pengirim `2-1000` beserta jurnal reversal biaya.
   - Jika hingga percobaan **ke-30** (`attempt >= 30`) switching masih belum memberi kepastian (`UNKNOWN`/`TIMEOUT`), status berubah menjadi **`INVESTIGATION`** agar tim back office dapat menindaklanjutinya lewat rekonsiliasi manual.
3. **Kewajiban `Idempotency-Key`:** Pada setiap pengiriman transfer keluar maupun pengulangan koneksi, client menyertakan header `Idempotency-Key` (atau `endToEndId` unik per instruksi transfer). Dengan begitu, jika switching sebenarnya sudah menerima permintaan pertama sebelum putus jaringan, permintaan ulang dengan kunci yang sama tidak akan memotong giro bank dua kali.

Perhatikan bagaimana aturan `BR-35` ini diimplementasikan di `KenariBiFastGatewayService`:

```java
// File: kode/bank-resilience/src/main/java/com/example/belajar/resilience/KenariBiFastGatewayService.java
    public synchronized TransferState initiateTransfer(String endToEndId, long amount, String simulatedMode) {
        if (circuitOpen) {
            throw new IllegalStateException("Circuit breaker BI-FAST terbuka: layanan sementara ditolak cepat");
        }
        if ("TIMEOUT".equals(simulatedMode)) {
            recordOutcome(false);
            TransferState state = new TransferState(endToEndId, amount, "2-3000", TransferStatus.UNKNOWN, 0, false);
            transfers.put(endToEndId, state);
            return state;
        }
        if ("ERROR".equals(simulatedMode)) {
            recordOutcome(false);
            TransferState state = new TransferState(endToEndId, amount, "2-3000", TransferStatus.FAILED, 0, true);
            transfers.put(endToEndId, state);
            return state;
        }
        recordOutcome(true);
        TransferState state = new TransferState(endToEndId, amount, "2-3000", TransferStatus.SENT, 0, false);
        transfers.put(endToEndId, state);
        return state;
    }

    public synchronized TransferState inquire(String endToEndId, String simulatedResult) {
        TransferState current = transfers.get(endToEndId);
        if (current == null) {
            throw new IllegalArgumentException("Transfer tidak ditemukan: " + endToEndId);
        }
        int nextAttempts = current.inquiryAttempts() + 1;
        TransferStatus nextStatus = current.status();
        boolean refunded = current.refunded();

        if ("SUCCESS".equals(simulatedResult)) {
            nextStatus = TransferStatus.SUCCESS;
        } else if ("FAILED".equals(simulatedResult)) {
            nextStatus = TransferStatus.FAILED;
            refunded = true;
        } else if (nextAttempts >= 30) {
            nextStatus = TransferStatus.INVESTIGATION;
        } else {
            nextStatus = TransferStatus.UNKNOWN;
        }
        TransferState updated = new TransferState(endToEndId, current.amount(), current.escrowAccount(), nextStatus, nextAttempts, refunded);
        transfers.put(endToEndId, updated);
        return updated;
    }
```

### Verifikasi webhook HMAC-SHA256 dan perlindungan timing attack

Selain melakukan inquiry aktif (pull), mitra switching atau payment gateway sering mengirimkan pembaruan status secara asinkron (push) ke endpoint webhook aplikasi kita (`POST /api/v1/bifast/webhook`). Karena endpoint webhook harus bisa diakses dari jaringan eksternal mitra, kita wajib memverifikasi dua hal: keaslian pengirim (authenticity) dan keutuhan payload (integrity).

Standar industri yang umum dipakai adalah **HMAC-SHA256** (Hash-based Message Authentication Code dengan fungsi hash SHA-256). Pengirim menghitung hash kriptografis dari raw body JSON menggunakan `webhookSecret` yang hanya diketahui oleh mitra dan Bank Kenari, lalu mengirimkannya dalam format heksadesimal melalui header `X-Signature`.

Di sisi penerima, kita menghitung ulang HMAC dari raw request body yang diterima, lalu membandingkannya dengan nilai header `X-Signature`. Namun, **cara membandingkan kedua string signature tersebut sangat menentukan keamanan**.

Jika Anda menggunakan `expected.equals(actual)`, implementasi standar perbandingan string di Java akan langsung berhenti dan mengembalikan `false` pada karakter pertama yang tidak cocok (*short-circuit*). Penyerang dapat mengukur perbedaan waktu respons dalam hitungan nanodetik/mikrodetik untuk menebak signature yang valid satu karakter demi satu karakter (*timing side-channel attack*).

Solusinya adalah menggunakan **`MessageDigest.isEqual(byte[] a, byte[] b)`**, yang melakukan perbandingan **constant-time**: seluruh byte selalu diperiksa tanpa keluar lebih awal meskipun byte pertama sudah berbeda.

```java
// File: kode/bank-resilience/src/main/java/com/example/belajar/resilience/KenariBiFastGatewayService.java
    public boolean verifyWebhookSignature(String payload, String providedHex) {
        if (providedHex == null) {
            return false;
        }
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(webhookSecret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            byte[] expected = HexFormat.of().formatHex(mac.doFinal(payload.getBytes(StandardCharsets.UTF_8))).getBytes(StandardCharsets.UTF_8);
            byte[] actual = providedHex.getBytes(StandardCharsets.UTF_8);
            return MessageDigest.isEqual(expected, actual);
        } catch (Exception ex) {
            return false;
        }
    }
```

Perhatikan pula bahwa signature harus dihitung dari **raw body** persis seperti yang diterima di HTTP request, bukan dari hasil deserialisasi ulang objek Java ke JSON. Perbedaan satu spasi atau urutan key JSON saja sudah menghasilkan digest HMAC yang sama sekali berbeda.

---

## Praktik

Pada bagian praktik ini, kita akan menelusuri proyek `kode/bank-resilience` yang sudah disiapkan dengan Spring Boot 4.2.0 dan Java 25, memahami struktur file dan dependensinya, lalu menjalankan seluruh pengujian integrasi.

### Langkah 1 · Memahami struktur project dan dependensi

Proyek contoh berada di `02-spring-boot/bagian-3-production-ready/33-http-client-integrasi-pihak-ketiga-dan-resilience/kode/bank-resilience`. Mari periksa `pom.xml` untuk melihat versi baseline dan dependensi yang digunakan:

```xml
<!-- File: kode/bank-resilience/pom.xml -->
    <parent>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-starter-parent</artifactId>
        <version>4.2.0</version>
        <relativePath/>
    </parent>

    <groupId>com.example.belajar</groupId>
    <artifactId>bank-resilience</artifactId>
    <version>0.1.0-SNAPSHOT</version>
    <name>bank-resilience</name>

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

Proyek latihan ini sengaja menjaga dependensi tetap minimal (`spring-boot-starter-webmvc`, `spring-boot-starter-validation`, dan `spring-boot-starter-webmvc-test`) agar simulator in-memory dapat berjalan cepat dan deterministik tanpa memerlukan Docker atau server HTTP eksternal. Ketika Anda mengintegrasikan ke layanan HTTP nyata di capstone, tambahkan `spring-boot-starter-restclient` serta `io.github.resilience4j:resilience4j-spring-boot3` (pin versi stabil yang kompatibel dengan Spring Boot 4.2.0).

Entrypoint aplikasinya standar tanpa konfigurasi tambahan:

```java
// File: kode/bank-resilience/src/main/java/com/example/belajar/resilience/BankResilienceApplication.java
package com.example.belajar.resilience;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class BankResilienceApplication {
    public static void main(String[] args) {
        SpringApplication.run(BankResilienceApplication.class, args);
    }
}
```

### Langkah 2 · Meninjau layanan gateway dan mesin status BI-FAST

Buka `KenariBiFastGatewayService.java`. Kelas `@Service` ini memodelkan tiga tanggung jawab utama:
- Menyimpan state transfer per `endToEndId` dengan record `TransferState` (`endToEndId`, `amount`, `escrowAccount`, `status`, `inquiryAttempts`, `refunded`) dan enum `TransferStatus` (`INITIATED`, `SENT`, `SUCCESS`, `FAILED`, `UNKNOWN`, `INVESTIGATION`). Penggunaan `ConcurrentHashMap` memastikan penyimpanan state aman diakses secara konkuren, sementara method `initiateTransfer`, `inquire`, dan `isCircuitOpen` diberi `synchronized` agar pembaruan `ArrayDeque<Boolean> recentOutcomes` dan flag `circuitOpen` berlangsung atomik.
- Menjalankan logika `initiateTransfer` yang langsung melempar `IllegalStateException` jika `circuitOpen == true`, mengubah mode `"TIMEOUT"` menjadi `UNKNOWN` dengan `escrowAccount = "2-3000"` dan `refunded = false`, serta mencatat setiap hasil ke `recordOutcome` untuk mengevaluasi ambang kegagalan 50% pada jendela 4 panggilan terakhir.
- Menyediakan `inquire` untuk mensimulasikan pengecekan status berkala hingga maksimal 30 kali (`INVESTIGATION`), serta `verifyWebhookSignature` dan `signForTest` untuk verifikasi HMAC-SHA256.

Pada implementasi ini, `webhookSecret` ditulis langsung sebagai konstanta `"kenari-bifast-webhook-secret"` khusus untuk simulasi lokal. Di lingkungan nyata, nilai secret wajib dibaca dari environment variable atau secret manager lewat `@ConfigurationProperties`.

### Langkah 3 · Mengekspos endpoint REST dan penanganan error `ProblemDetail`

Selanjutnya, `KenariResilienceController` membungkus `KenariBiFastGatewayService` ke dalam tiga endpoint REST di bawah prefix `/api/v1/bifast`:

```java
// File: kode/bank-resilience/src/main/java/com/example/belajar/resilience/KenariResilienceController.java
package com.example.belajar.resilience;

import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/bifast")
public class KenariResilienceController {
    private final KenariBiFastGatewayService gateway;

    public KenariResilienceController(KenariBiFastGatewayService gateway) {
        this.gateway = gateway;
    }

    public record TransferRequest(String endToEndId, long amount, String mode) {}

    @PostMapping("/transfers")
    public KenariBiFastGatewayService.TransferState transfer(@RequestBody TransferRequest body) {
        String mode = body.mode() != null ? body.mode() : "OK";
        return gateway.initiateTransfer(body.endToEndId(), body.amount(), mode);
    }

    @PostMapping("/transfers/{id}/inquire")
    public KenariBiFastGatewayService.TransferState inquire(
            @PathVariable String id,
            @RequestParam(defaultValue = "UNKNOWN") String result
    ) {
        return gateway.inquire(id, result);
    }

    @PostMapping("/webhook")
    public ResponseEntity<?> webhook(
            @RequestHeader(value = "X-Signature", required = false) String signature,
            @RequestBody String payload
    ) {
        if (!gateway.verifyWebhookSignature(payload, signature)) {
            ProblemDetail pd = ProblemDetail.forStatusAndDetail(HttpStatus.UNAUTHORIZED, "Signature webhook tidak valid");
            pd.setTitle("Webhook ditolak");
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(pd);
        }
        return ResponseEntity.ok(Map.of("accepted", true));
    }

    @ExceptionHandler(IllegalStateException.class)
    @ResponseStatus(HttpStatus.SERVICE_UNAVAILABLE)
    public ProblemDetail handleCircuitOpen(IllegalStateException ex) {
        ProblemDetail pd = ProblemDetail.forStatusAndDetail(HttpStatus.SERVICE_UNAVAILABLE, ex.getMessage());
        pd.setTitle("Layanan eksternal sementara tidak tersedia");
        return pd;
    }
}
```

Perhatikan bagaimana controller memetakan dua kegagalan integrasi ke format standar RFC 9457 `ProblemDetail`:
1. Saat signature webhook pada header `X-Signature` tidak cocok atau kosong, endpoint `/webhook` mengembalikan `401 Unauthorized` dengan `ProblemDetail`.
2. Saat circuit breaker dalam kondisi terbuka (`IllegalStateException`), `@ExceptionHandler` menangkapnya dan mengembalikan `503 Service Unavailable` agar klien tahu layanan sedang dalam mode perlindungan sementara.

### Langkah 4 · Memverifikasi perilaku lewat test `MockMvc`

File `BankResilienceApplicationTests.java` menguji dua skenario kritis end-to-end melalui `MockMvc`:

```java
// File: kode/bank-resilience/src/test/java/com/example/belajar/resilience/BankResilienceApplicationTests.java
    @Test
    void timeoutMenjadiUnknownBukanFailedLaluDiselesaikanInquiry() throws Exception {
        mockMvc.perform(post("/api/v1/bifast/transfers")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"endToEndId\":\"E2E-100\",\"amount\":1500000,\"mode\":\"TIMEOUT\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UNKNOWN"))
                .andExpect(jsonPath("$.escrowAccount").value("2-3000"))
                .andExpect(jsonPath("$.refunded").value(false));

        mockMvc.perform(post("/api/v1/bifast/transfers/E2E-100/inquire").param("result", "SUCCESS"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("SUCCESS"));
    }

    @Test
    void circuitBreakerTerbukaSaatKegagalanMelewatiAmbangDanWebhookDiverifikasi() throws Exception {
        for (int i = 1; i <= 4; i++) {
            mockMvc.perform(post("/api/v1/bifast/transfers")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"endToEndId\":\"E2E-ERR-" + i + "\",\"amount\":500000,\"mode\":\"TIMEOUT\"}"))
                    .andExpect(status().isOk());
        }

        mockMvc.perform(post("/api/v1/bifast/transfers")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"endToEndId\":\"E2E-BLOCKED\",\"amount\":500000,\"mode\":\"OK\"}"))
                .andExpect(status().isServiceUnavailable());

        String body = "{\"endToEndId\":\"E2E-100\",\"status\":\"SUCCESS\"}";
        String sig = gateway.signForTest(body);

        mockMvc.perform(post("/api/v1/bifast/webhook")
                        .header("X-Signature", "invalid-sig")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/v1/bifast/webhook")
                        .header("X-Signature", sig)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accepted").value(true));
    }
```

### Menjalankan dan menguji

Buka terminal PowerShell, masuk ke folder proyek `kode/bank-resilience`, lalu jalankan Maven Wrapper:

```powershell
cd 02-spring-boot\bagian-3-production-ready\33-http-client-integrasi-pihak-ketiga-dan-resilience\kode\bank-resilience
.\mvnw.cmd test
```

Atau jalankan skrip verifikasi langsung dari folder `kode/`:

```powershell
cd 02-spring-boot\bagian-3-production-ready\33-http-client-integrasi-pihak-ketiga-dan-resilience\kode
pwsh -NoProfile -File .\uji.ps1
```

Hasil yang diharapkan dari `.\mvnw.cmd test`:

```text
[INFO] -------------------------------------------------------
[INFO]  T E S T S
[INFO] -------------------------------------------------------
[INFO] Running com.example.belajar.resilience.BankResilienceApplicationTests
...
[INFO] Tests run: 2, Failures: 0, Errors: 0, Skipped: 0, Time elapsed: 7.457 s -- in com.example.belajar.resilience.BankResilienceApplicationTests
[INFO]
[INFO] Results:
[INFO]
[INFO] Tests run: 2, Failures: 0, Errors: 0, Skipped: 0
[INFO]
[INFO] ------------------------------------------------------------------------
[INFO] BUILD SUCCESS
[INFO] ------------------------------------------------------------------------
```

---

## Konvensi & best practice production

Tim engineering backend di industri perbankan dan fintech menerapkan standar ketat berikut pada setiap integrasi eksternal:

1. **Pisahkan timeout koneksi dan baca per mitra:** Setiap downstream service punya karakteristik latensi berbeda. Layanan inquiry saldo internal mungkin butuh `connectTimeout = 1s` dan `readTimeout = 2s`, sedangkan switching transfer antarbank butuh `connectTimeout = 2s` dan `readTimeout = 5s`. Simpan angka ini di file konfigurasi (`application.yml`), bukan hardcode di kode Java.
2. **Isolasi pool dan bulkhead per mitra:** Jangan gunakan satu instance `RestClient` atau connection pool yang sama untuk semua pihak ketiga. Jika layanan notifikasi email eksternal melambat, bulkhead-nya harus menahan antrean notifikasi tanpa mengganggu kuota koneksi milik transfer BI-FAST.
3. **Catat raw status eksternal dan correlation ID:** Selalu simpan kode respons asli dari mitra (misalnya `RC-68`, `TIMEOUT`, atau HTTP status asli) bersama `endToEndId` dan `traceId` OpenTelemetry di tabel audit/log. Tim rekonsiliasi EOD membutuhkan kode mentah tersebut untuk mencocokkan laporan selisih dengan pihak switching.
4. **Pantau metrik circuit breaker secara real-time:** Ekspor metrik Resilience4j (`resilience4j_circuitbreaker_state`, `resilience4j_circuitbreaker_failure_rate`, `resilience4j_retry_calls_total`) ke Prometheus/Grafana agar tim operasi mendapat alert begitu circuit breaker berubah ke `OPEN`.
5. **Validasi payload dan replay protection pada webhook:** Selain memeriksa `HMAC-SHA256`, periksa juga header timestamp (misalnya tolak pesan yang lebih tua dari 5 menit) dan catat ID event webhook di tabel `processed_event` agar pengiriman ulang webhook dari mitra tidak memicu jurnal ganda.

> [!IMPORTANT]
> **Di production:** Gunakan `spring-boot-starter-restclient` bersama `io.github.resilience4j:resilience4j-spring-boot3`, pasang `connectTimeout` dan `readTimeout` eksplisit pada setiap HTTP client, dan jangan pernah mengaktifkan retry otomatis pada operasi non-idempoten tanpa header `Idempotency-Key`.

---

## Kesalahan umum (anti-pattern)

### 1. Menganggap timeout transfer sebagai `FAILED` dan langsung melakukan refund

```java
// Pseudo-code, tidak untuk dijalankan (salah)
try {
    biFastClient.sendTransfer(request);
    markSuccess(transferId);
} catch (ResourceAccessException ex) {
    // Salah: menganggap timeout jaringan pasti berarti gagal di sisi BI-FAST
    markFailed(transferId);
    refundCustomerSavings(transferId);
}
```

Akibatnya: Jika timeout terjadi setelah server switching BI-FAST sebenarnya berhasil memproses transfer dan mengkredit rekening tujuan, Bank Kenari akan mengembalikan saldo nasabah pengirim sementara penerima di bank lain juga menerima uang tersebut. Uang "tercipta" dan bank menanggung kerugian finansial langsung.

```java
// Pseudo-code, tidak untuk dijalankan (benar)
try {
    biFastClient.sendTransfer(idempotencyKey, request);
    markSentAndScheduleInquiry(transferId);
} catch (ResourceAccessException ex) {
    // Benar: tandai UNKNOWN, tahan dana di rekening penampungan 2-3000
    markUnknownAndHoldEscrow(transferId, "2-3000");
}
```

### 2. Membuat `RestClient` tanpa `connectTimeout` dan `readTimeout`

```java
// Pseudo-code, tidak untuk dijalankan (salah)
RestClient client = RestClient.builder()
        .baseUrl("https://bifast-simulator.internal")
        .build();
```

Akibatnya: Saat `bifast-simulator` mengalami hang atau paket TCP tidak dijawab, thread caller menunggu sangat lama hingga berujung pada habisnya worker thread aplikasi dan kegagalan massal di seluruh endpoint REST.

```java
// Pseudo-code, tidak untuk dijalankan (benar)
HttpClient jdkClient = HttpClient.newBuilder()
        .connectTimeout(Duration.ofSeconds(2))
        .build();
JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(jdkClient);
factory.setReadTimeout(Duration.ofSeconds(5));

RestClient client = RestClient.builder()
        .baseUrl("https://bifast-simulator.internal")
        .requestFactory(factory)
        .build();
```

### 3. Mengaktifkan retry otomatis pada error 4xx atau tanpa `Idempotency-Key`

```java
// Pseudo-code, tidak untuk dijalankan (salah)
// Mengulang setiap HTTP error termasuk 400/422 dan tanpa Idempotency-Key
if (response.getStatusCode().isError()) {
    return retryCall(request);
}
```

Akibatnya: Error validasi bisnis (`400` atau `422`) diulang berkali-kali padahal hasilnya pasti tetap ditolak, membuang kuota thread dan log. Lebih parah lagi, jika panggilan `POST /transfers` pertama sebenarnya berhasil lalu timeout di respons dan di-retry tanpa `Idempotency-Key`, nasabah berisiko terpotong dua kali.

```java
// Pseudo-code, tidak untuk dijalankan (benar)
// Lihat implementasi lengkap pada solusi/latihan-4/SelectiveRetryPolicy.java
private static final Set<Integer> TRANSIENT_CODES = Set.of(502, 503, 504);

public static boolean shouldRetry(int httpStatus, boolean hasIdempotencyKey) {
    return hasIdempotencyKey && TRANSIENT_CODES.contains(httpStatus);
}
```

### 4. Membandingkan signature webhook dengan `String.equals()`

```java
// Pseudo-code, tidak untuk dijalankan (salah)
String expectedHex = computeHmacSha256Hex(secret, rawPayload);
return expectedHex.equals(providedSignatureHex);
```

Akibatnya: `String.equals()` berhenti segera setelah menemukan byte yang berbeda, sehingga membuka celah *timing attack* bagi penyerang yang mengukur perbedaan waktu respons server untuk menebak karakter signature secara bertahap.

```java
// File: kode/bank-resilience/src/main/java/com/example/belajar/resilience/KenariBiFastGatewayService.java (benar)
byte[] expected = HexFormat.of().formatHex(mac.doFinal(payload.getBytes(StandardCharsets.UTF_8))).getBytes(StandardCharsets.UTF_8);
byte[] actual = providedHex.getBytes(StandardCharsets.UTF_8);
return MessageDigest.isEqual(expected, actual);
```

> [!WARNING]
> **Jebakan:** Mengembalikan saldo nasabah seketika saat request transfer BI-FAST mengalami `SocketTimeoutException` adalah salah satu bug paling mahal di sistem pembayaran, karena timeout jaringan tidak pernah membuktikan bahwa transaksi gagal di sisi penerima.

---

## Di dunia nyata

Pada operasional **Bank Kenari (PT Bank Kenari Nusantara)**, nasabah melakukan transfer antarbank BI-FAST sebesar Rp1.500.000 dengan biaya admin Rp2.500 (sebagai catatan edukasi dari FAQ Bank Indonesia, batas maksimal nominal BI-FAST adalah Rp250.000.000 per transaksi dan biaya maksimal ke nasabah Rp2.500; sementara spesifikasi resmi BI-FAST menggunakan ISO 20022 dan di capstone ini disimulasikan lewat REST JSON). Saat request dikirim ke gateway switching dengan `Idempotency-Key` dan batas waktu baca 5 detik, saldo tabungan nasabah didebit terlebih dahulu dan dana diparkir di rekening penampungan `2-3000`.

Ketika jaringan switching mengalami lonjakan latensi pada jam sibuk sehingga koneksi timeout, sistem tidak membatalkan transaksi maupun melakukan refund. Status transaksi dicatat sebagai `UNKNOWN` dan dijadwalkan untuk dicek oleh job inquiry setiap 1 menit. Pada saat yang sama, jika gangguan switching berlanjut dan menyebabkan 50% atau lebih panggilan dalam jendela evaluasi gagal, circuit breaker langsung berpindah ke status `OPEN`. Permintaan transfer BI-FAST baru dari channel teller maupun mobile banking ditolak cepat dengan `503 Service Unavailable` yang jelas, sementara layanan internal Bank Kenari seperti setor tunai, cek saldo, dan transfer intrabank tetap berjalan normal tanpa kehabisan thread.

---

## Latihan

Seluruh latihan di bawah ini dilengkapi referensi solusi yang dapat dijalankan langsung dengan Java 25 (`java -ea <NamaFile>.java`) di folder [`solusi/`](solusi/latihan-1/README.md).

1. **[Dasar]** Buat kelas `BiFastStateMachine` di `solusi/latihan-1/BiFastStateMachine.java` yang mengimplementasikan aturan `BR-35`: mempertahankan status `UNKNOWN` hingga percobaan inquiry ke-29 apabila status eksternal belum pasti, dan mengubahnya menjadi `INVESTIGATION` pada percobaan ke-30 atau lebih, sementara status `"SUCCESS"` dan `"FAILED"` langsung dikembalikan apa adanya.
   - *Kriteria selesai:* Perintah `java -ea BiFastStateMachine.java` di folder `solusi/latihan-1/` berjalan tanpa `AssertionError` dan mencetak `LULUS BiFastStateMachine`.
2. **[Menengah]** Buat kelas `SlidingWindowCircuitBreaker` di `solusi/latihan-2/SlidingWindowCircuitBreaker.java` yang mencatat hasil panggilan dalam jendela ukuran tetap `windowSize` dan membuka sirkuit (`isOpen() == true`) begitu rasio kegagalan mencapai minimal 50% saat jendela penuh.
   - *Kriteria selesai:* Perintah `java -ea SlidingWindowCircuitBreaker.java` di folder `solusi/latihan-2/` lulus seluruh assertion (tetap tertutup pada 3 panggilan pertama dan terbuka saat panggilan ke-4 membuat rasio gagal 2/4) dan mencetak `LULUS SlidingWindowCircuitBreaker`.
3. **[Menengah]** Buat kelas `WebhookHmacVerifier` di `solusi/latihan-3/WebhookHmacVerifier.java` yang menghasilkan signature `HMAC-SHA256` dalam format heksadesimal serta memverifikasinya secara constant-time menggunakan `MessageDigest.isEqual`.
   - *Kriteria selesai:* Perintah `java -ea WebhookHmacVerifier.java` di folder `solusi/latihan-3/` memverifikasi payload valid sebagai `true`, payload yang diubah sebagai `false`, dan mencetak `LULUS WebhookHmacVerifier`.
4. **[Tantangan]** Buat kelas `SelectiveRetryPolicy` di `solusi/latihan-4/SelectiveRetryPolicy.java` yang hanya mengizinkan retry apabila request memiliki `Idempotency-Key` dan kode status HTTP termasuk error transient (`502`, `503`, `504`), serta menolak retry untuk `400` maupun request tanpa `Idempotency-Key`.
   - *Kriteria selesai:* Perintah `java -ea SelectiveRetryPolicy.java` di folder `solusi/latihan-4/` lulus seluruh assertion dan mencetak `LULUS SelectiveRetryPolicy`.

---

## Ringkasan

- Gunakan `RestClient` dan interface deklaratif `@HttpExchange` sebagai standar HTTP client sinkron di Spring Boot 4, serta selalu pasang `connectTimeout` dan `readTimeout` secara eksplisit.
- Terapkan **circuit breaker** (berbasis sliding window) agar gangguan pada layanan pihak ketiga langsung ditolak cepat (`503 ProblemDetail`) dan **bulkhead** agar thread pool layanan internal tidak ikut terkuras.
- Batasi **retry** (dengan exponential backoff dan jitter) hanya untuk kegagalan transient (`502`, `503`, `504`) dan wajib disertai `Idempotency-Key`; jangan pernah me-retry error klien `4xx`.
- Dalam transaksi keuangan sesuai aturan **`BR-35`**, timeout jaringan berarti status **`UNKNOWN`**, bukan `FAILED`: tahan dana di rekening penampungan `2-3000`, selesaikan lewat job inquiry hingga maksimal 30 kali, dan eskalasikan ke `INVESTIGATION` jika masih belum pasti.
- Amankan endpoint **webhook** dengan verifikasi `HMAC-SHA256` atas raw request body menggunakan perbandingan constant-time `MessageDigest.isEqual`.

---

## Referensi resmi

- [Spring Framework Reference · REST Clients (`RestClient` & HTTP Interface `@HttpExchange`)](https://docs.spring.io/spring-framework/reference/integration/rest-clients.html)
- [Spring Boot Reference · Calling REST Services](https://docs.spring.io/spring-boot/reference/io/rest-client.html)
- [Resilience4j Documentation · CircuitBreaker, Retry, and Bulkhead](https://resilience4j.readme.io/docs)
- [RFC 9457 · Problem Details for HTTP APIs](https://www.rfc-editor.org/rfc/rfc9457)
- [Bank Indonesia · FAQ BI-FAST](https://www.bi.go.id/id/fungsi-utama/sistem-pembayaran/ritel/infrastruktur/Documents/FAQ_BI-FAST.pdf)

---

## Checkpoint capstone

Terapkan konsep dan pola dari modul ini ke [Capstone Mini Core Banking · Milestone M2](../../capstone-core-banking/README.md):

- [ ] Panggilan keluar ke simulator BI-FAST menggunakan `RestClient` / `@HttpExchange` dengan `connectTimeout` dan `readTimeout` eksplisit serta menyertakan `Idempotency-Key`.
- [ ] Aturan `BR-35` terpenuhi: timeout menghasilkan status `UNKNOWN` dengan dana tertahan di akun penampungan `2-3000`, lalu diselesaikan oleh job inquiry setiap 1 menit (maksimal 30 kali sebelum berubah menjadi `INVESTIGATION`).
- [ ] Circuit breaker Resilience4j terbuka saat rasio kegagalan melewati ambang batas (`>= 50%` pada jendela panggilan) dan menolak request baru secara cepat dengan `503 ProblemDetail`.
- [ ] Endpoint webhook memverifikasi signature `HMAC-SHA256` menggunakan `MessageDigest.isEqual` dan menolak signature tidak valid dengan `401 Unauthorized`.

---

← [32 · Messaging & event-driven](../32-messaging-dan-event-driven/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) · [34 · File, dokumen & notifikasi](../34-file-dokumen-dan-notifikasi/README.md) →
