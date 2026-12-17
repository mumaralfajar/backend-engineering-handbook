# Modul 28 · Security hardening & kepatuhan

> **Track:** Spring Boot (Java) · **Bagian III:** Production-ready · **Level:** Menengah · **Estimasi:** ±6 jam
>
> **Prasyarat:** [Modul 27 · Authorization](../27-authorization/README.md), [Modul 26 · Authentication](../26-authentication/README.md)

Di dua modul sebelumnya, Anda memastikan bahwa setiap request ke API **Bank Kenari (PT Bank Kenari Nusantara)** diautentikasi memakai [JWT](../../../05-lampiran/glosarium.md#jwt) dan diotorisasi berdasarkan role serta aturan pemisahan tugas. Namun, sistem perbankan yang sudah memiliki login dan kontrol akses tetap dapat runtuh di production akibat tiga celah lain: penyalahgunaan transport dan endpoint (scraping, brute-force, clickjacking, misconfigurasi [CORS](../../../05-lampiran/glosarium.md#cors)), kebocoran data pribadi nasabah di database maupun log aplikasi, serta manipulasi catatan audit oleh pihak internal maupun penyerang yang berhasil masuk ke penyimpanan.

Modul ini melengkapi fondasi keamanan tersebut dengan pendekatan [defense in depth](../../../05-lampiran/glosarium.md#defense-in-depth). Anda akan mengonfigurasi security headers dan kebijakan [stateless](../../../05-lampiran/glosarium.md#stateless) di Spring Security, menerapkan [rate limiting](../../../05-lampiran/glosarium.md#rate-limiting) per aktor terautentikasi beserta kontrak `429 Too Many Requests` dan `Retry-After`, melindungi NIK nasabah (`BR-31`) dengan [authenticated encryption](../../../05-lampiran/glosarium.md#authenticated-encryption) AES-256-GCM dan [blind index](../../../05-lampiran/glosarium.md#blind-index) [HMAC](../../../05-lampiran/glosarium.md#hmac)-SHA256, serta membangun [audit trail](../../../05-lampiran/glosarium.md#audit-trail) berantai hash (`BR-32`) yang diperkuat *signed checkpoint anchor* eksternal.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Memetakan risiko [OWASP](../../../05-lampiran/glosarium.md#owasp) API Security Top 10 serta mengonfigurasi [CORS](../../../05-lampiran/glosarium.md#cors), proteksi [CSRF](../../../05-lampiran/glosarium.md#csrf), header keamanan HTTP, dan mitigasi [XSS](../../../05-lampiran/glosarium.md#xss) pada Spring Security secara terukur.
2. Menerapkan [rate limiting](../../../05-lampiran/glosarium.md#rate-limiting) per aktor terautentikasi (yang kebal terhadap spoofing header) dengan status `429 Too Many Requests`, header `Retry-After`, dan body [Problem Details](../../../05-lampiran/glosarium.md#problem-details) RFC 9457.
3. Mengimplementasikan perlindungan data pribadi NIK nasabah (`BR-31`) menggunakan [enkripsi](../../../05-lampiran/glosarium.md#encryption) AES-256-GCM ber-IV acak 12 byte, blind index HMAC-SHA256 dengan kunci terpisah, serta masking `3171********0001` di layer representasi.
4. Membangun [audit trail](../../../05-lampiran/glosarium.md#audit-trail) append-only berantai hash SHA-256 (`BR-32`) lengkap dengan *signed checkpoint anchor* eksternal untuk mendeteksi mutasi baris, *full-chain rewrite*, maupun *tail truncation*.
5. Menjelaskan batas antara kontrol teknis (enkripsi, masking, audit log) dan kewajiban hukum serta tata kelola dalam UU PDP dan regulasi OJK.

## Konsep

### Masalah yang diselesaikan

Pada sistem core banking **Bank Kenari (PT Bank Kenari Nusantara)**, ada empat masalah keamanan operasional yang sering lolos dari pengujian fungsional biasa karena fitur "berjalan normal" saat diuji satu kali oleh developer:

1. **Pencarian NIK yang membocorkan PII atau tidak bisa di-index:** Customer Service (CS) perlu mengecek apakah calon nasabah dengan NIK tertentu sudah memiliki CIF sebelum membuka rekening baru. Jika NIK disimpan sebagai teks polos di kolom database, kebocoran backup SQL atau akses baca DBA langsung mengekspos seluruh data kependudukan nasabah. Sebaliknya, jika NIK langsung dienkripsi memakai AES-256-GCM dengan *Initialization Vector* (IV) acak, dua enkripsi untuk NIK yang sama menghasilkan ciphertext yang berbeda sehingga query `WHERE nik_enc = ?` selalu gagal menemukan data.
2. **Kebocoran data sensitif melalui URL, access log, dan error response:** Developer terkadang membuat endpoint pencarian seperti `GET /api/v1/customers?nik=3171010101900001` agar "praktis". Akibatnya, NIK tercatat utuh di access log reverse proxy (Nginx/Envoy), riwayat browser, dan sistem monitoring APM, padahal database sudah terenkripsi.
3. **Penyalahgunaan kuota endpoint sensitif dan spoofing identitas rate limit:** Tanpa pembatasan laju request, satu akun CS yang kredensialnya bocor atau script otomatis dapat melakukan enumerasi jutaan NIK dalam hitungan menit. Lebih parah lagi, jika rate limiter membaca identitas dari header custom seperti `X-Actor-Sub` atau hanya dari IP bersama kantor cabang (NAT), penyerang cukup mengganti header untuk melewati batas kuota, atau seluruh teller di satu cabang ikut terblokir karena satu pengguna.
4. **Rantai hash audit yang tampak valid padahal sudah ditulis ulang:** Pencatatan audit berantai hash (`prevHash` + `entryHash`) memang menggagalkan pengubahan satu baris secara diam-diam. Namun, apabila penyerang atau pihak internal yang nakal memiliki akses tulis ke tabel audit, mereka dapat mengubah satu baris historis lalu menghitung ulang seluruh hash setelahnya (*full-chain rewrite*), atau sekadar menghapus beberapa entri terakhir (*tail truncation*). Pemeriksaan rantai internal semata akan tetap menyatakan rantai tersebut valid.

Proyek `kode/bank-security/` menyelesaikan keempat masalah ini dalam layanan Spring Boot 4.2.0 / Java 25 yang dapat dijalankan dan diuji secara otomatis tanpa bergantung pada infrastruktur eksternal.

### Pertahanan lapis HTTP, OWASP API Top 10, dan security headers

Sebelum sebuah request menyentuh logika bisnis atau kriptografi, lapisan HTTP harus membuang lalu lintas yang tidak sah dan menginstruksikan browser agar tidak menyalahgunakan respons API. Dalam konteks **OWASP API Security Top 10** (edisi 2023), modul ini menyentuh langsung beberapa risiko utama: *Broken Authentication* (API2), *Unrestricted Resource Consumption* (API4), *Security Misconfiguration* (API8), dan *Unsafe Consumption / Sensitive Data Exposure* pada payload serta log.

```mermaid
flowchart LR
    C["Client / Portal"] --> H["CORS & Security Headers"]
    H --> J["OAuth2 JWT Resource Server"]
    J --> R["Rate Limit per JWT Subject"]
    R --> V["Bean Validation @Valid"]
    V --> S["Crypto & Audit Service"]
    S --> D["Penyimpanan Terenkripsi & Chain"]
```

Ada tiga mekanisme di lapisan HTTP yang sering disalahpahami oleh tim backend:

- **CORS (Cross-Origin Resource Sharing):** CORS adalah mekanisme kebijakan browser (*Same-Origin Policy*) yang menentukan apakah script JavaScript di origin frontend tertentu (misalnya portal internal `https://portal.kenari.internal`) boleh membaca respons dari domain API Anda. **Penting dipahami:** CORS hanya ditegakkan oleh browser. CORS **sama sekali tidak** menghentikan request dari `curl`, Postman, script Python, atau server lain. Karena itu, CORS bukan pengganti autentikasi maupun otorisasi; ia hanya mencegah situs jahat di tab browser lain membaca data sensitif menggunakan kredensial pengguna yang sedang aktif.
- **CSRF (Cross-Site Request Forgery):** CSRF terjadi ketika browser secara otomatis mengirimkan kredensial ambient (seperti session cookie) bersama request lintas situs. Pada arsitektur API **stateless** yang murni mengandalkan header `Authorization: Bearer <jwt>`, browser tidak pernah mengirimkan header tersebut secara otomatis pada form submission atau tag `<img>` lintas origin. Oleh sebab itu, menonaktifkan proteksi CSRF di `SecurityFilterChain` hanya aman **selama** aplikasi benar-benar stateless (`SessionCreationPolicy.STATELESS`) dan tidak menerima autentikasi berbasis cookie. Jika aplikasi Anda juga memakai cookie sesi atau cookie refresh token tanpa `SameSite=Strict`, proteksi CSRF wajib tetap aktif.
- **Security Headers:** Walaupun API mengembalikan JSON, browser modern tetap bisa salah menafsirkan konten jika header respons tidak ketat. Spring Security memungkinkan kita mengonfigurasi:
  - `X-Content-Type-Options: nosniff` untuk mencegah *MIME-type sniffing* (browser menebak payload sebagai HTML/JS yang dapat dieksekusi, memicu XSS).
  - `X-Frame-Options: DENY` untuk memblokir *clickjacking* (halaman atau respons API tidak boleh dimuat di dalam `<iframe>`).
  - `Referrer-Policy: no-referrer` agar browser tidak membocorkan URL internal maupun parameter ke situs eksternal melalui header `Referer`.
  - Di production di balik TLS/HTTPS, tambahkan juga `Strict-Transport-Security` (HSTS) agar browser menolak koneksi HTTP polos dan `Content-Security-Policy` (CSP) yang ketat.

Berikut konfigurasi filter keamanan dan decoder JWT di `bank-security`:

```java
// File: bank-security/src/main/java/com/example/belajar/security/SecurityConfig.java
@Configuration
public class SecurityConfig {

    @Bean
    SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        return http
                .csrf(AbstractHttpConfigurer::disable)
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .headers(h -> h
                        .contentTypeOptions(Customizer.withDefaults())
                        .frameOptions(f -> f.deny())
                        .referrerPolicy(r -> r.policy(ReferrerPolicyHeaderWriter.ReferrerPolicy.NO_REFERRER)))
                .authorizeHttpRequests(auth -> auth.anyRequest().authenticated())
                .oauth2ResourceServer(oauth2 -> oauth2.jwt(Customizer.withDefaults()))
                .build();
    }

    @Bean
    JwtDecoder jwtDecoder(@Value("${app.auth.jwt-secret}") String secret) {
        if (secret == null || secret.getBytes(StandardCharsets.UTF_8).length < 32) {
            throw new IllegalStateException("app.auth.jwt-secret minimal 32 byte.");
        }
        SecretKey key = new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
        return NimbusJwtDecoder.withSecretKey(key).macAlgorithm(MacAlgorithm.HS256).build();
    }
}
```

Perhatikan pemeriksaan panjang secret `jwtDecoder` saat startup (`< 32` byte langsung melempar `IllegalStateException`). Prinsip *fail-fast* seperti ini mencegah aplikasi berjalan dengan kunci HMAC yang lemah akibat kesalahan konfigurasi environment variable.

### Rate limiting per aktor dan kontrak `429` + `Retry-After`

Pembatasan laju request (**rate limiting**) melindungi API dari *Unrestricted Resource Consumption* (OWASP API4), baik yang disengaja (brute-force, credential stuffing, scraping data nasabah) maupun yang tidak disengaja (bug *retry loop* di aplikasi client).

Dalam perancangan rate limiter, ada dua keputusan arsitektural yang menentukan efektivitasnya:

1. **Algoritma jendela waktu:** Pendekatan paling sederhana adalah *fixed window counter* (menghitung jumlah request per blok waktu tetap, misalnya 60 detik). Kelebihan fixed window adalah penggunaan memori yang sangat kecil (`epochSec` + `count` per aktor) dan logika yang mudah diaudit. Kekurangannya adalah potensi *boundary burst*: jika batas adalah 3 request per menit, client bisa mengirim 3 request pada detik ke-59 dan 3 request lagi pada detik ke-61 (total 6 request dalam 2 detik). Untuk lalu lintas publik ber-burst tinggi, algoritma **token bucket** (seperti yang disediakan library **Bucket4j**) atau *sliding window* lebih halus karena mengisi ulang kuota secara bertahap.
2. **Kunci pembatas (rate-limit key):** Jangan pernah mengandalkan header yang bisa dipalsukan client seperti `X-Actor-Sub`, `X-User-Id`, atau `X-Forwarded-For` mentah tanpa validasi proxy tepercaya. Untuk endpoint terautentikasi, kunci pembatas harus diambil langsung dari klaim `sub` di dalam `@AuthenticationPrincipal Jwt` yang tanda tangannya sudah diverifikasi oleh Spring Security. Untuk endpoint publik (seperti login), gunakan kombinasi IP client yang diekstrak oleh reverse proxy tepercaya dan identifier target (misalnya username) agar satu pengguna nakal tidak mengunci seluruh kantor cabang yang berbagi satu IP NAT.

Selain itu, respons penolakan rate limit harus mengikuti standar HTTP: status **`429 Too Many Requests`**, header **`Retry-After`** dalam satuan detik bulat positif, dan body JSON terstruktur berbasis **Problem Details (RFC 9457)** lewat kelas `ProblemDetail` bawaan Spring Framework. Tanpa header `Retry-After`, client yang baik hati tidak tahu berapa lama harus menunggu dan berisiko melakukan retry terus-menerus (*thundering herd*).

```java
// File: bank-security/src/main/java/com/example/belajar/security/KenariRateBucketService.java
@Service
public class KenariRateBucketService {
    public record RateDecision(boolean allowed, long retryAfterSeconds) {}

    private static final class WindowState {
        long windowEpochSec;
        int count;
    }

    private final Clock clock;
    private final int maxPerWindow;
    private final long windowSeconds;
    private final Map<String, WindowState> buckets = new ConcurrentHashMap<>();

    public KenariRateBucketService() {
        this(Clock.systemUTC(), 3, 60);
    }

    public KenariRateBucketService(Clock clock, int maxPerWindow, long windowSeconds) {
        this.clock = clock;
        this.maxPerWindow = maxPerWindow;
        this.windowSeconds = windowSeconds;
    }

    public synchronized RateDecision tryConsume(String actorKey) {
        long nowSec = Instant.now(clock).getEpochSecond();
        long currentWindow = (nowSec / windowSeconds) * windowSeconds;
        WindowState state = buckets.computeIfAbsent(actorKey, k -> new WindowState());
        if (state.windowEpochSec != currentWindow) {
            state.windowEpochSec = currentWindow;
            state.count = 0;
        }
        if (state.count >= maxPerWindow) {
            long retryAfter = Math.max(1L, (currentWindow + windowSeconds) - nowSec);
            return new RateDecision(false, retryAfter);
        }
        state.count++;
        return new RateDecision(true, 0L);
    }
    // ...
}
```

Perhatikan penyuntikan `java.time.Clock` pada constructor `KenariRateBucketService`. Dengan `Clock`, unit test dapat memajukan waktu secara deterministik tanpa memakai `Thread.sleep()`. Di sisi lain, penggunaan `ConcurrentHashMap` lokal hanya berlaku di dalam satu instance JVM. Ketika aplikasi di-scale menjadi beberapa pod di Kubernetes, state rate limit harus dipindahkan ke penyimpanan terpusat seperti Redis (misalnya menggunakan `bucket4j-redis`) atau ditangani di level API Gateway agar batas kuota berlaku global lintas pod.

### Perlindungan data pribadi NIK: AES-256-GCM, blind index, dan masking (`BR-31`)

Nomor Induk Kependudukan (NIK) terdiri dari 16 digit yang memuat informasi sensitif (kode wilayah, tanggal lahir, jenis kelamin). Dalam aturan bisnis capstone Bank Kenari (`BR-31`), NIK nasabah tidak boleh disimpan sebagai teks polos, harus bisa dicari untuk pencegahan duplikasi CIF, dan hanya boleh ditampilkan dalam bentuk tersamar (`3171********0001`).

```mermaid
flowchart LR
    NIK["NIK Asli 16 Digit"] --> ENC["AES-256-GCM + IV Acak 12 Byte"]
    NIK --> IDX["HMAC-SHA256 Blind Index"]
    NIK --> MSK["Masking 3171********0001"]
    ENC --> DB["Simpan Ciphertext + Tag"]
    IDX --> DB
    MSK --> API["Tampilkan di Respons & Log"]
```

Mengapa kita membutuhkan tiga mekanisme sekaligus, bukan cukup satu saja?

1. **Authenticated Encryption (AES-256-GCM dengan IV acak 12 byte):** Enkripsi bertujuan menjaga kerahasiaan data saat tersimpan (*encryption at rest* di level kolom) sekaligus memungkinkan dekripsi oleh sistem saat dibutuhkan untuk pelaporan regulator atau KYC resmi. Mode **GCM** (*Galois/Counter Mode*) dipilih karena merupakan *Authenticated Encryption with Associated Data* (AEAD): selain mengenkripsi plaintext, GCM menghasilkan *authentication tag* (128 bit di implementasi kita) sehingga setiap modifikasi ciphertext di database otomatis gagal saat didekripsi. Setiap pemanggilan `encryptNik` **wajib** membangkitkan *Initialization Vector* (IV) 12 byte baru menggunakan `SecureRandom`. Dengan IV acak, dua kali enkripsi untuk NIK yang sama menghasilkan ciphertext yang benar-benar berbeda, sehingga penyerang yang melihat isi tabel tidak dapat mengetahui apakah dua baris memiliki NIK yang sama.
2. **Blind Index (HMAC-SHA256 dengan kunci terpisah):** Karena IV pada AES-256-GCM selalu acak, kolom `nik_encrypted` tidak bisa dicari dengan `WHERE nik_encrypted = ?`. Solusinya adalah menghitung **blind index**, yaitu nilai hash bertanda tangan `HMAC-SHA256(kunci_hmac, nik)` yang bersifat deterministik. Karena memakai kunci rahasia di sisi server, penyerang yang hanya mencuri dump database tidak bisa melakukan serangan kamus (*rainbow table*) terhadap seluruh kemungkinan 16 digit NIK tanpa memiliki `kunci_hmac`. Kunci enkripsi AES dan kunci HMAC **wajib berbeda** dan dikelola secara terpisah: jika suatu saat kunci blind index perlu dirotasi, kunci enkripsi data asli tidak ikut terkompromi (dan sebaliknya).
3. **Masking di layer representasi:** Ketika endpoint mengembalikan ringkasan profil nasabah atau mencatat aktivitas ke audit log, sistem tidak perlu mendekripsi NIK. Cukup tampilkan format tersamar `3171********0001` (4 digit awal + 8 tanda bintang + 4 digit akhir). Dan yang terpenting: **`blindIndex` tidak boleh dikembalikan ke client** di payload respons HTTP karena `blindIndex` berfungsi sebagai token korelasi internal di database.

```java
// File: bank-security/src/main/java/com/example/belajar/security/KenariNikCryptoService.java
    public String encryptNik(String nik) {
        try {
            byte[] iv = new byte[IV_LENGTH];
            random.nextBytes(iv);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, aesKey, new GCMParameterSpec(TAG_BITS, iv));
            byte[] cipherBytes = cipher.doFinal(nik.getBytes(StandardCharsets.UTF_8));
            byte[] combined = new byte[iv.length + cipherBytes.length];
            System.arraycopy(iv, 0, combined, 0, iv.length);
            System.arraycopy(cipherBytes, 0, combined, iv.length, cipherBytes.length);
            return Base64.getEncoder().encodeToString(combined);
        } catch (Exception ex) {
            throw new IllegalStateException("Gagal mengenkripsi NIK", ex);
        }
    }

    public String blindIndex(String nik) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(hmacKey);
            byte[] digest = mac.doFinal(nik.getBytes(StandardCharsets.UTF_8));
            return Base64.getUrlEncoder().withoutPadding().encodeToString(digest);
        } catch (Exception ex) {
            throw new IllegalStateException("Gagal menghitung blind index", ex);
        }
    }
```

### Audit trail append-only berantai hash dan signed checkpoint anchor (`BR-32`)

Di industri perbankan, jejak audit (*audit trail*) harus membuktikan siapa melakukan apa dan kapan, serta memastikan catatan historis tidak dimanipulasi. Aturan `BR-32` menerapkan rantai hash SHA-256 (*hash-chained audit log*): setiap entri baru memuat nomor urut `seq`, `actor`, `action`, hash dari entri sebelumnya (`prevHash`), dan `entryHash = SHA-256(prevHash + "|" + seq + "|" + actor + "|" + action)`. Entri pertama memakai `GENESIS_HASH` berupa 64 karakter `"0"`.

Jika seseorang mengubah satu huruf saja pada `action` di entri ke-1 tanpa memperbarui hash, verifikasi `verifyChain()` langsung gagal karena `entryHash` yang dihitung ulang tidak cocok dengan yang tersimpan. Jika ia memperbarui `entryHash` entri ke-1 saja, `prevHash` milik entri ke-2 menjadi tidak cocok.

Namun, pahami **batas threat model** rantai SHA-256 tanpa kunci:

- **Full-chain rewrite:** Jika penyerang atau admin nakal memiliki hak tulis ke tabel audit, ia dapat mengubah baris ke-1 lalu menulis ulang `entryHash` dan `prevHash` untuk baris ke-1, ke-2, hingga baris terakhir. Saat `verifyChain()` dijalankan pada tabel tersebut, seluruh rantai akan terlihat 100% konsisten!
- **Tail truncation:** Jika penyerang cukup menghapus satu atau beberapa baris paling akhir dari tabel audit, seluruh baris yang tersisa tetap membentuk rantai yang valid dari `GENESIS_HASH`.

Untuk menutup kedua celah ini, `KenariAuditChainService` menambahkan mekanisme **Signed Checkpoint Anchor** (`SignedCheckpoint(seq, entryHash, signatureHex)`). Secara berkala (atau setiap akhir batch), sistem menandatangani posisi `seq` dan `entryHash` terakhir memakai kunci rahasia HMAC (`app.audit.checkpoint-hmac-secret`) lalu menyimpan checkpoint tersebut **di luar tabel audit utama**—misalnya ke penyimpanan WORM (*Write-Once-Read-Many*) seperti S3 Object Lock, KMS/HSM, atau log eksternal yang hanya bisa ditambah oleh layanan terpisah.

```java
// File: bank-security/src/main/java/com/example/belajar/security/KenariAuditChainService.java
    public synchronized boolean verifyAgainstCheckpoint(SignedCheckpoint anchor) {
        if (!verifyChain()) {
            return false;
        }
        String expectedSig = signCheckpoint(anchor.seq(), anchor.entryHash());
        if (!MessageDigest.isEqual(
                expectedSig.getBytes(StandardCharsets.UTF_8),
                anchor.signatureHex().getBytes(StandardCharsets.UTF_8))) {
            return false;
        }
        if (anchor.seq() == 0L) {
            return true;
        }
        // Deteksi pemotongan ekor (tail truncation) maupun penulisan ulang seluruh rantai.
        if (entries.size() < anchor.seq()) {
            return false;
        }
        AuditEntry atSeq = entries.get((int) anchor.seq() - 1);
        return atSeq.seq() == anchor.seq() && atSeq.entryHash().equals(anchor.entryHash());
    }
```

Perhatikan dua detail penting pada kode di atas:

1. Tanda tangan checkpoint diverifikasi menggunakan `MessageDigest.isEqual(...)` (perbandingan *constant-time*), bukan `String.equals(...)`, untuk mencegah *timing side-channel attack* saat membandingkan MAC.
2. Pemeriksaan `entries.size() < anchor.seq()` langsung menangkap aksi *tail truncation*, sedangkan `atSeq.entryHash().equals(anchor.entryHash())` langsung menangkap aksi *full-chain rewrite* pada entri sebelum atau tepat di posisi checkpoint.

Selain itu, penting diingat bahwa kontrol teknis seperti enkripsi AES-256-GCM, masking NIK, dan audit trail ber-anchor **bukanlah keseluruhan kepatuhan UU PDP (UU No. 27 Tahun 2022) maupun regulasi OJK**. Pemenuhan regulasi tetap mewajibkan tinjauan hukum dan tata kelola: penetapan dasar pemrosesan data, persetujuan eksplisit atau kontrak nasabah, jadwal retensi dan penghapusan data, pemenuhan hak subjek data, serta prosedur notifikasi insiden pelanggaran data.

## Praktik

Pada bagian ini kita menelusuri implementasi lengkap di folder [`kode/bank-security/`](kode/README.md) langkah demi langkah, lalu menjalankan seluruh pengujian integrasinya.

### Langkah 1 · Memahami struktur dan dependensi `bank-security`

Project `bank-security` menggunakan **Spring Boot 4.2.0** dan **Java 25**. Dependensi inti di `pom.xml` mencakup `spring-boot-starter-webmvc`, `spring-boot-starter-validation`, `spring-boot-starter-security`, dan `spring-boot-starter-oauth2-resource-server` agar aplikasi dapat memvalidasi JWT Bearer secara stateless tanpa menulis parser token manual.

```xml
<!-- File: bank-security/pom.xml -->
    <parent>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-starter-parent</artifactId>
        <version>4.2.0</version>
        <relativePath/>
    </parent>
    <!-- ... -->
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
            <artifactId>spring-boot-starter-security</artifactId>
        </dependency>
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-oauth2-resource-server</artifactId>
        </dependency>
        <!-- ... -->
    </dependencies>
```

Konfigurasi kunci kriptografi dan rahasia JWT ditempatkan di `application.properties` menggunakan placeholder environment variable. Nilai fallback di sebelah kanan titik dua (`:`) hanya diperbolehkan untuk pengembangan lokal dan pengujian otomatis.

```properties
# File: bank-security/src/main/resources/application.properties
# Nilai default hanya untuk pengembangan lokal; di production wajib diisi dari KMS/Vault/environment.
app.auth.jwt-secret=${APP_AUTH_JWT_SECRET:dev-only-bank-security-jwt-32byt!}
app.crypto.aes-key-base64=${APP_CRYPTO_AES_KEY_BASE64:ZGV2LW9ubHktYWVzMjU2LWtleS0zMi1ieXRlcyEhITE=}
app.crypto.hmac-key-base64=${APP_CRYPTO_HMAC_KEY_BASE64:ZGV2LW9ubHktaG1hYzI1Ni1rZXktMzItYnl0ZXMhITI=}
app.audit.checkpoint-hmac-secret=${APP_AUDIT_CHECKPOINT_SECRET:dev-only-audit-checkpoint-32bytes!}
```

### Langkah 2 · Memeriksa validasi panjang kunci di `KenariNikCryptoService`

Saat aplikasi mulai berjalan, constructor `KenariNikCryptoService` langsung mendekode `app.crypto.aes-key-base64` dan `app.crypto.hmac-key-base64` dari Base64 dan memverifikasi bahwa keduanya tepat **32 byte (256 bit)**.

```java
// File: bank-security/src/main/java/com/example/belajar/security/KenariNikCryptoService.java
    public KenariNikCryptoService(
            @Value("${app.crypto.aes-key-base64}") String aesKeyBase64,
            @Value("${app.crypto.hmac-key-base64}") String hmacKeyBase64
    ) {
        byte[] aesBytes = decode32(aesKeyBase64, "app.crypto.aes-key-base64");
        byte[] hmacBytes = decode32(hmacKeyBase64, "app.crypto.hmac-key-base64");
        this.aesKey = new SecretKeySpec(aesBytes, "AES");
        this.hmacKey = new SecretKeySpec(hmacBytes, "HmacSHA256");
    }

    private static byte[] decode32(String b64, String propName) {
        if (b64 == null || b64.isBlank()) {
            throw new IllegalStateException(propName + " wajib diisi dari KMS/Vault/environment.");
        }
        byte[] raw = Base64.getDecoder().decode(b64);
        if (raw.length != 32) {
            throw new IllegalStateException(propName + " harus tepat 32 byte (256-bit).");
        }
        return raw;
    }
```

Method `decryptNik` memisahkan kembali 12 byte pertama sebagai IV dan sisa byte sebagai ciphertext + authentication tag GCM, lalu mendekripsinya. Sedangkan `maskNik` memastikan panjang input tepat 16 digit sebelum menyamarkan 8 digit tengah.

### Langkah 3 · Menggabungkan validasi, rate limit, kriptografi, dan audit di controller

`KenariSecurityController` menyediakan tiga endpoint:

1. `POST /api/v1/customers/nik-register`: menerima `NikRegisterRequest` yang divalidasi dengan `@Valid` (`@NotBlank` untuk `fullName` dan `@Pattern(regexp = "\\d{16}")` untuk `nik`). Identitas aktor diambil langsung dari `jwt.getSubject()`. Setelah lolos `rateBucket.tryConsume(actor)`, layanan mengenkripsi NIK, menghitung blind index untuk kunci penyimpanan, mencatat audit `REGISTER_NIK:<maskedNik>`, dan mengembalikan `fullName` + `maskedNik` tanpa `blindIndex`.
2. `POST /api/v1/customers/lookup-by-nik`: memakai `POST` dengan JSON body (bukan `GET ?nik=...`) agar NIK tidak muncul di URL maupun access log. Pencarian dilakukan dengan menghitung `blindIndex(req.nik())` lalu mencocokkannya ke map penyimpanan.
3. `GET /api/v1/audit/verify`: memanggil `audit.verifyChain()` untuk memeriksa integritas rantai audit internal.

```java
// File: bank-security/src/main/java/com/example/belajar/security/KenariSecurityController.java
    // Identitas actor HANYA berasal dari JWT terautentikasi (@AuthenticationPrincipal), bukan header X-Actor-Sub.
    @PostMapping("/customers/nik-register")
    public ResponseEntity<?> register(
            @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody NikRegisterRequest req
    ) {
        String actor = jwt.getSubject();
        KenariRateBucketService.RateDecision decision = rateBucket.tryConsume(actor);
        if (!decision.allowed()) {
            ProblemDetail pd = ProblemDetail.forStatusAndDetail(HttpStatus.TOO_MANY_REQUESTS, "Batas permintaan terlampaui");
            pd.setTitle("Rate limit terlampaui");
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .header(HttpHeaders.RETRY_AFTER, String.valueOf(decision.retryAfterSeconds()))
                    .body(pd);
        }
        String encrypted = crypto.encryptNik(req.nik());
        String blindIndex = crypto.blindIndex(req.nik());
        String masked = crypto.maskNik(req.nik());
        customersByBlindIndex.put(blindIndex, new StoredCustomer(req.fullName(), encrypted, masked));
        audit.append(actor, "REGISTER_NIK:" + masked);
        // Jangan kembalikan blindIndex ke client; simpan internal saja.
        return ResponseEntity.ok(Map.of("fullName", req.fullName(), "maskedNik", masked));
    }

    // Gunakan POST JSON body (bukan GET ?nik=...) agar PII NIK tidak tercatat di URL / access log.
    @PostMapping("/customers/lookup-by-nik")
    public ResponseEntity<?> findByNik(@Valid @RequestBody NikLookupRequest req) {
        String idx = crypto.blindIndex(req.nik());
        StoredCustomer found = customersByBlindIndex.get(idx);
        if (found == null) {
            return ResponseEntity.notFound().build();
        }
        return ResponseEntity.ok(Map.of("fullName", found.fullName(), "maskedNik", found.maskedNik()));
    }
```

### Langkah 4 · Menelaah skenario pengujian keamanan

`BankSecurityApplicationTests` menguji empat kontrak keamanan kritis secara *end-to-end* menggunakan `MockMvc`:

- **`unauthDitolak401DanNikTidakValidDitolak400`**: memastikan request tanpa Bearer JWT ditolak `401 Unauthorized`, dan NIK yang tidak memenuhi pola 16 digit ditolak `400 Bad Request`.
- **`aesGcmMenghasilkanIvUnikDanBlindIndexCocokTanpaBocorkeResponse`**: membuktikan dua enkripsi NIK yang sama menghasilkan ciphertext berbeda, dekripsi mengembalikan NIK asli, respons API hanya berisi `maskedNik` (`3171********0001`), string `"blindIndex"` tidak pernah muncul di body respons, dan `lookup-by-nik` tetap menemukan nasabah.
- **`auditChainMendeteksiTamperingDanCheckpointMenahanRewriteSertaTruncation`**: membuktikan bahwa mutasi satu baris menggagalkan `verifyChain()`, sementara *full-chain rewrite* (`rewriteEntireChainForTest`) dan *tail truncation* (`truncateTailForTest`) yang lolos `verifyChain()` berhasil ditangkap oleh `verifyAgainstCheckpoint(anchor)`.
- **`rateLimitMengembalikan429DanHeaderPalsuTidakMembypass`**: mengirim 3 request berturut-turut dengan token `cs-rate-test` (sukses), lalu request ke-4 mengirim header palsu `X-Actor-Sub: aktor-palsu-lain` dan membuktikan server tetap membalas `429 Too Many Requests` beserta header `Retry-After`.

### Menjalankan dan menguji

Jalankan suite pengujian dari direktori `kode\bank-security` menggunakan Maven Wrapper di PowerShell:

```powershell
cd kode\bank-security
.\mvnw.cmd test
```

Atau jalankan script verifikasi dari direktori `kode\`:

```powershell
pwsh -NoProfile -File .\uji.ps1
```

Hasil yang diharapkan:

```text
2026-12-18T06:47:13.352+07:00  INFO ... : Started BankSecurityApplicationTests in 4.204 seconds
...
LULUS bank-security
```

## Konvensi & best practice production

1. **Pisahkan siklus hidup kunci AES, HMAC blind index, dan JWT:** Gunakan kunci 256-bit yang berbeda untuk setiap fungsi kriptografi dan simpan di [secret management](../../../05-lampiran/glosarium.md#secret-management) (seperti AWS KMS, HashiCorp Vault, atau Azure Key Vault). Simpan versi kunci (misalnya `v1:base64...`) bersama ciphertext agar rotasi kunci dapat dilakukan secara bertahap tanpa downtime.
2. **Gunakan rate limiter terdistribusi lintas pod:** Implementasi `ConcurrentHashMap` di memori hanya cocok untuk satu instance aplikasi atau latihan. Di lingkungan multi-pod Kubernetes, gunakan **Bucket4j** dengan backend Redis (atau terapkan di layer API Gateway seperti Kong/Envoy) agar kuota per aktor konsisten di seluruh replika.
3. **Kunci tabel audit di level hak akses database:** Selain rantai hash SHA-256 dan *signed checkpoint anchor* yang disimpan di penyimpanan eksternal/WORM, cabut hak `UPDATE` dan `DELETE` pada tabel audit dari role aplikasi (`REVOKE UPDATE, DELETE ON audit_entries FROM app_user`).
4. **Terapkan sanitasi log dan error message:** Pastikan global exception handler (`@RestControllerAdvice`) tidak pernah menyertakan nilai input mentah NIK, nomor rekening sensitif, atau stack trace internal ke dalam body `ProblemDetail` maupun log aplikasi.
5. **Konfigurasikan CORS secara eksplisit per environment:** Jangan pernah memakai `allowedOrigins("*")` bersamaan dengan `allowCredentials(true)`. Daftarkan daftar origin portal yang sah melalui konfigurasi environment.

> [!IMPORTANT]
> **Di production:** Jangan pernah menggunakan nilai default `application.properties` yang ada di repository (`dev-only-...`) atau menonaktifkan verifikasi TLS/signature saat deploy. Pastikan seluruh rahasia kriptografi disuntikkan melalui KMS/Vault saat runtime, checkpoint audit dikirim ke penyimpanan immutable eksternal (WORM), dan rate limiter memakai penyimpanan terpusat seperti Redis agar tidak bisa dilewati melalui load balancer round-robin.

## Kesalahan umum (anti-pattern)

### 1. Memakai IV statis atau kunci yang sama untuk AES-GCM dan blind index

```java
// File: Contoh anti-pattern (salah)
private static final byte[] STATIC_IV = new byte[12]; // Selalu 0x00!

public String encryptWeak(SecretKey sharedKey, String nik) throws Exception {
    Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
    cipher.init(Cipher.ENCRYPT_MODE, sharedKey, new GCMParameterSpec(128, STATIC_IV));
    return Base64.getEncoder().encodeToString(cipher.doFinal(nik.getBytes(StandardCharsets.UTF_8)));
}
```

Akibatnya: Pada AES-GCM, pemakaian ulang pasangan `(key, IV)` yang sama untuk dua pesan berbeda bersifat fatal secara kriptografis: penyerang yang mendapatkan dua ciphertext dapat melakukan operasi XOR untuk memulihkan informasi plaintext sekaligus memalsukan *authentication tag* GCM. Selain itu, NIK yang sama menghasilkan ciphertext identik sehingga pola duplikasi nasabah langsung terbaca.

```java
// File: bank-security/src/main/java/com/example/belajar/security/KenariNikCryptoService.java (benar)
byte[] iv = new byte[IV_LENGTH];
random.nextBytes(iv);
Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
cipher.init(Cipher.ENCRYPT_MODE, aesKey, new GCMParameterSpec(TAG_BITS, iv));
byte[] cipherBytes = cipher.doFinal(nik.getBytes(StandardCharsets.UTF_8));
```

### 2. Mengirim NIK lewat query parameter `GET` atau mencatatnya ke log

```java
// File: Contoh anti-pattern (salah)
@GetMapping("/customers/lookup")
public ResponseEntity<?> findByNik(@RequestParam String nik) {
    log.info("Mencari nasabah dengan NIK {}", nik);
    // ...
    return ResponseEntity.ok().build();
}
```

Akibatnya: Parameter query `?nik=3171010101900001` terekam otomatis di access log Nginx/load balancer, riwayat browser, dan jejak distributed tracing. Pemanggilan `log.info` juga menulis PII mentah ke agregator log terpusat (ELK/Loki) yang sering dibaca oleh lebih banyak engineer daripada database inti.

```java
// File: bank-security/src/main/java/com/example/belajar/security/KenariSecurityController.java (benar)
@PostMapping("/customers/lookup-by-nik")
public ResponseEntity<?> findByNik(@Valid @RequestBody NikLookupRequest req) {
    String idx = crypto.blindIndex(req.nik());
    StoredCustomer found = customersByBlindIndex.get(idx);
    if (found == null) {
        return ResponseEntity.notFound().build();
    }
    return ResponseEntity.ok(Map.of("fullName", found.fullName(), "maskedNik", found.maskedNik()));
}
```

### 3. Mengambil identitas aktor rate limit dari header HTTP yang tidak terverifikasi

```java
// File: Contoh anti-pattern (salah)
@PostMapping("/customers/nik-register")
public ResponseEntity<?> register(
        @RequestHeader("X-Actor-Sub") String actor,
        @Valid @RequestBody NikRegisterRequest req
) {
    if (!rateBucket.tryConsume(actor).allowed()) {
        return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS).build();
    }
    // ...
}
```

Akibatnya: Penyerang dapat mengganti header `X-Actor-Sub` menjadi string acak pada setiap request untuk mendapatkan kuota rate limit baru tanpa batas, sekaligus memalsukan identitas aktor di catatan audit. Selain itu, respons `429` tanpa header `Retry-After` membuat client melakukan retry agresif.

```java
// File: bank-security/src/main/java/com/example/belajar/security/KenariSecurityController.java (benar)
@PostMapping("/customers/nik-register")
public ResponseEntity<?> register(
        @AuthenticationPrincipal Jwt jwt,
        @Valid @RequestBody NikRegisterRequest req
) {
    String actor = jwt.getSubject();
    KenariRateBucketService.RateDecision decision = rateBucket.tryConsume(actor);
    if (!decision.allowed()) {
        ProblemDetail pd = ProblemDetail.forStatusAndDetail(HttpStatus.TOO_MANY_REQUESTS, "Batas permintaan terlampaui");
        pd.setTitle("Rate limit terlampaui");
        return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                .header(HttpHeaders.RETRY_AFTER, String.valueOf(decision.retryAfterSeconds()))
                .body(pd);
    }
    // ...
}
```

### 4. Mengandalkan `verifyChain()` internal tanpa checkpoint anchor eksternal

```java
// File: Contoh anti-pattern (salah)
public boolean auditLooksClean() {
    // Hanya memeriksa konsistensi hash di dalam tabel yang sama
    return auditChainService.verifyChain();
}
```

Akibatnya: Ketika penyerang menghapus 50 baris transaksi terakhir (*tail truncation*) atau menulis ulang seluruh rantai hash setelah mengubah entri lama (*full-chain rewrite*), `verifyChain()` tetap mengembalikan `true`. Tim audit mendapat rasa aman palsu karena tidak ada jangkar eksternal yang membuktikan kondisi rantai pada titik waktu sebelumnya.

```java
// File: bank-security/src/main/java/com/example/belajar/security/KenariAuditChainService.java (benar)
public synchronized boolean verifyAgainstCheckpoint(SignedCheckpoint anchor) {
    if (!verifyChain()) {
        return false;
    }
    String expectedSig = signCheckpoint(anchor.seq(), anchor.entryHash());
    if (!MessageDigest.isEqual(
            expectedSig.getBytes(StandardCharsets.UTF_8),
            anchor.signatureHex().getBytes(StandardCharsets.UTF_8))) {
        return false;
    }
    if (anchor.seq() == 0L) {
        return true;
    }
    if (entries.size() < anchor.seq()) {
        return false;
    }
    AuditEntry atSeq = entries.get((int) anchor.seq() - 1);
    return atSeq.seq() == anchor.seq() && atSeq.entryHash().equals(anchor.entryHash());
}
```

> [!WARNING]
> **Jebakan:** Jangan menganggap enkripsi database (*Transparent Data Encryption* / disk encryption) dari penyedia cloud sudah cukup menggantikan enkripsi level kolom dan masking. Disk encryption hanya melindungi media fisik saat mati; begitu database berjalan, siapa pun yang memiliki akses `SELECT`—termasuk akun backup, replica pembaca, atau celah SQL injection—tetap melihat NIK sebagai teks polos jika tidak dienkripsi di lapisan aplikasi.

## Di dunia nyata

Pada operasional **Bank Kenari (PT Bank Kenari Nusantara)**, alur pendaftaran nasabah dan transaksi harian melibatkan banyak pihak dengan tingkat akses berbeda: Customer Service (CS) di cabang Jakarta, Makassar, dan Jayapura, analis fraud, auditor internal, serta admin sistem. Ketika CS mendaftarkan CIF nasabah baru, layanan backend langsung mengenkripsi NIK memakai AES-256-GCM sebelum menyimpannya, menghitung blind index HMAC-SHA256 untuk memastikan satu NIK tidak terdaftar ganda, lalu hanya mengembalikan `3171********0001` ke antarmuka portal dan file log.

Di akhir hari sebelum proses *End-of-Day* (EOD) dimulai, sistem melakukan verifikasi integritas audit log terhadap *signed checkpoint anchor* yang disimpan terpisah di penyimpanan immutable. Jika suatu saat terjadi insiden keamanan atau audit eksternal oleh OJK, bank dapat membuktikan secara kriptografis bahwa catatan mutasi dan perubahan data nasabah tidak pernah dimanipulasi maupun dipotong sejak checkpoint terakhir. Kontrol teknis ini melengkapi—bukan menggantikan—kewajiban prosedural dalam **UU Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi (UU PDP)** dan ketentuan manajemen risiko TI perbankan, seperti penetapan dasar pemrosesan yang sah, masa retensi data, serta tata kelola persetujuan nasabah.

## Latihan

Setiap latihan di bawah memiliki solusi mandiri yang dapat dijalankan langsung menggunakan `java -ea <NamaFile>.java` di folder masing-masing.

1. **[Dasar] Enkripsi AES-256-GCM dengan IV acak (`solusi/latihan-1/`)**
   Implementasikan `NikAesGcmCipher` yang membangkitkan kunci AES-256 dan mengenkripsi NIK `"3171010101900001"` dua kali menggunakan `SecureRandom` 12-byte IV serta `GCMParameterSpec(128, iv)`.
   - *Kriteria selesai:* `java -ea NikAesGcmCipher.java` di `solusi/latihan-1/` berjalan tanpa error assertion dan mencetak `LULUS NikAesGcmCipher`, membuktikan kedua ciphertext berbeda.
2. **[Dasar] Blind index deterministik HMAC-SHA256 (`solusi/latihan-2/`)**
   Bangun `NikBlindIndex` untuk menghitung HMAC-SHA256 yang di-encode dengan `Base64.getUrlEncoder().withoutPadding()` untuk pencarian NIK tanpa teks polos.
   - *Kriteria selesai:* `java -ea NikBlindIndex.java` di `solusi/latihan-2/` mencetak `LULUS NikBlindIndex`, membuktikan input NIK yang sama menghasilkan index identik dan NIK berbeda menghasilkan index berbeda.
3. **[Menengah] Deteksi manipulasi pada rantai hash audit (`solusi/latihan-3/`)**
   Buat `AuditHashChain` yang menyusun daftar `Entry(prev, data, hash)` dengan `SHA-256` dan method `isValid(List<Entry>)`. Simulasikan perubahan satu karakter pada entri pertama (`OPEN_ACCOUNT` menjadi `OPEN_ACCOUNX`).
   - *Kriteria selesai:* `java -ea AuditHashChain.java` di `solusi/latihan-3/` mencetak `LULUS AuditHashChain`, dengan `isValid` mengembalikan `true` sebelum modifikasi dan `false` setelah modifikasi satu karakter.
4. **[Tantangan] Token bucket per aktor dengan `Retry-After` (`solusi/latihan-4/`)**
   Implementasikan `UserRateBucket` dengan kapasitas terbatas yang melacak sisa token per aktor, menolak request setelah kuota habis, dan mengembalikan nilai tunggu `retryAfterSeconds()` sebesar `60`.
   - *Kriteria selesai:* `java -ea UserRateBucket.java` di `solusi/latihan-4/` mencetak `LULUS UserRateBucket`, dengan dua request pertama diizinkan dan request ketiga ditolak dengan `retryAfterSeconds() == 60`.

## Ringkasan

- **Pertahanan berlapis HTTP:** CORS hanya berlaku di browser dan tidak melindungi API dari client non-browser; API stateless ber-Bearer JWT dapat menonaktifkan CSRF secara terukur, sambil tetap memasang header `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, dan `Referrer-Policy: no-referrer`.
- **Rate limiting anti-spoofing:** Selalu kunci kuota pada identitas terverifikasi (`jwt.getSubject()`)—bukan header yang dapat dipalsukan—dan balas pelanggaran dengan status `429 Too Many Requests`, header `Retry-After`, serta `ProblemDetail` RFC 9457.
- **Perlindungan NIK (`BR-31`):** Kombinasikan AES-256-GCM (IV acak 12 byte) untuk kerahasiaan + integritas, blind index HMAC-SHA256 berkunci terpisah untuk pencarian eksak, serta masking `3171********0001` di respons dan log (jangan pernah mengembalikan `blindIndex` ke client atau menaruh NIK di URL `GET`).
- **Audit trail ber-anchor (`BR-32`):** Rantai hash SHA-256 internal mendeteksi mutasi baris, tetapi hanya *signed checkpoint anchor* eksternal (atau penyimpanan WORM) yang mampu mendeteksi *full-chain rewrite* dan *tail truncation*.
- **Batas kepatuhan regulasi:** Enkripsi, masking, dan audit trail adalah kontrol teknis esensial, namun kepatuhan UU PDP dan OJK tetap menuntut tinjauan hukum atas dasar pemrosesan, retensi data, hak subjek, dan tata kelola organisasi.

## Referensi resmi

- [Spring Security: Cross-Site Request Forgery (CSRF)](https://docs.spring.io/spring-security/reference/servlet/exploits/csrf.html)
- [Spring Security: CORS & Security HTTP Response Headers](https://docs.spring.io/spring-security/reference/servlet/exploits/headers.html)
- [Spring Security: OAuth 2.0 Resource Server JWT](https://docs.spring.io/spring-security/reference/servlet/oauth2/resource-server/jwt.html)
- [OWASP API Security Top 10](https://owasp.org/API-Security/)
- [Bucket4j Documentation](https://bucket4j.com/)
- [RFC 9457: Problem Details for HTTP APIs](https://www.rfc-editor.org/rfc/rfc9457)
- [UU Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi](https://peraturan.bpk.go.id/Details/229798/uu-no-27-tahun-2022)

## Checkpoint capstone

Terapkan modul ini ke [Capstone Mini Core Banking · Milestone M2](../../capstone-core-banking/README.md):

- [ ] Konfigurasi security headers, kebijakan stateless JWT, dan daftar origin CORS portal internal diterapkan di konfigurasi keamanan.
- [ ] Rate limiting per aktor terautentikasi (`jwt.getSubject()`) mengembalikan `429 Too Many Requests`, header `Retry-After`, dan body `ProblemDetail` RFC 9457.
- [ ] Perlindungan NIK nasabah (`BR-31`) memakai AES-256-GCM dengan IV acak 12 byte, blind index HMAC-SHA256 berkunci terpisah, pencarian via `POST` JSON body, dan masking `3171********0001` tanpa membocorkan `blindIndex` maupun NIK ke log/respons.
- [ ] Audit trail append-only berantai hash (`BR-32`) dilengkapi *signed checkpoint anchor* eksternal yang lolos uji deteksi mutasi baris, *full-chain rewrite*, dan *tail truncation*.

---

← [27 · Authorization](../27-authorization/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) · [29 · Testing lanjutan](../29-testing-lanjutan/README.md) →
