# Modul 26 · Authentication

> **Track:** Spring Boot (Java) · **Bagian III:** Production-ready · **Level:** Menengah · **Estimasi:** ±7 jam
>
> **Prasyarat:** [Modul 22 · Request pipeline & cross-cutting concerns](../../bagian-2-fondasi-framework/22-request-pipeline-dan-cross-cutting-concerns/README.md), [Modul 25 · Data access 3: transaksi, concurrency & idempotency](../../bagian-2-fondasi-framework/25-data-access-transaksi-concurrency-dan-idempotency/README.md)

Pada Milestone M1, layanan core banking **Bank Kenari (PT Bank Kenari Nusantara)** masih mengandalkan header mentah `X-User-Id` untuk mengenali teller atau supervisor yang mengirim request. Pendekatan tersebut hanya cocok untuk prototipe lokal karena siapa pun yang memiliki akses jaringan dapat memalsukan identitas dengan mengganti nilai header. Di lingkungan produksi perbankan, setiap request wajib membuktikan identitas pemanggil secara kriptografis sebelum menyentuh logika bisnis transaksi, saldo, maupun jurnal General Ledger.

Modul ini membahas fondasi **authentication** (autentikasi) pada Spring Boot 4.2.0 dan Java 25 menggunakan Spring Security. Anda akan mempelajari cara kerja `SecurityFilterChain` untuk mengamankan endpoint secara [stateless](../../../05-lampiran/glosarium.md#stateless), teknik hashing password yang tahan terhadap serangan brute-force dan timing attack, mekanisme penerbitan serta verifikasi [JWT](../../../05-lampiran/glosarium.md#jwt) berumur pendek dengan rotasi [refresh token](../../../05-lampiran/glosarium.md#refresh-token), hingga integrasi [OAuth 2.0](../../../05-lampiran/glosarium.md#oauth-2-0) Resource Server dengan Keycloak ([OIDC](../../../05-lampiran/glosarium.md#oidc)) dan [MFA](../../../05-lampiran/glosarium.md#mfa) berbasis TOTP.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Menjelaskan alur eksekusi `SecurityFilterChain`, `SessionCreationPolicy.STATELESS`, dan `BearerTokenAuthenticationFilter` pada Spring Security sebelum request mencapai `DispatcherServlet`.
2. Mengimplementasikan penyimpanan kredensial yang aman menggunakan `PasswordEncoder` modern (`BCryptPasswordEncoder` atau [Argon2id](../../../05-lampiran/glosarium.md#argon2id)) serta `PBKDF2WithHmacSHA256` dengan [salt](../../../05-lampiran/glosarium.md#salt) acak dan perbandingan constant-time `MessageDigest.isEqual`.
3. Merancang layanan penerbitan dan rotasi refresh token JWT yang menyuntikkan `java.time.Clock` untuk pengujian deterministik serta mencabut seluruh keluarga token saat pemakaian ulang terdeteksi.
4. Mengonfigurasi Spring Security sebagai OAuth 2.0 Resource Server dengan `JwtDecoder` terkalibrasi, memetakan klaim `sub`, `role`, dan `branchCode`, serta mengembalikan respons `401 Unauthorized` berformat [Problem Details](../../../05-lampiran/glosarium.md#problem-details) (RFC 9457).
5. Menguji seluruh skenario autentikasi—penolakan tanpa token, login gagal, akses `/me` dengan Bearer token, hingga pencabutan keluarga refresh token—menggunakan `MockMvc` dan `Clock` deterministik.

## Konsep

### Masalah yang diselesaikan

Sistem core banking melayani berbagai aktor internal dan eksternal: teller di loket cabang Jakarta (`901`) dan Makassar (`902`), customer service, supervisor penyetuju transaksi di atas limit, analis fraud, hingga auditor. Ada tiga masalah mendasar yang harus diselesaikan oleh lapisan autentikasi sebelum sistem boleh dibuka ke jaringan produksi:

1. **Identitas tidak boleh dipercaya dari input bebas client.** Jika controller membaca header `X-User-Id` atau parameter `branchCode` dari body JSON, penyerang yang bisa mengirim HTTP request langsung ke API dapat menyamar sebagai `SUPERVISOR` cabang lain untuk menyetujui pencairan dana. Identitas harus berasal dari token bertanda tangan digital yang hanya bisa diterbitkan oleh pihak tepercaya.
2. **Sesi stateful di memori server menghambat horizontal scaling.** Jika aplikasi menyimpan `HttpSession` di memori JVM masing-masing instance, load balancer harus memakai sticky session dan restart satu pod akan memutus sesi seluruh teller yang sedang melayani nasabah. Autentikasi stateless memindahkan bukti identitas ke dalam token yang dibawa pada setiap request.
3. **Pencurian kredensial dan token harus dibatasi daya rusaknya.** Menyimpan password dalam plaintext atau hash cepat seperti SHA-256 membuat seluruh akun langsung terbuka bila tabel pengguna bocor. Begitu pula jika access token berlaku terlalu lama atau refresh token tidak dirotasi, token yang bocor dari perangkat cabang dapat dipakai terus-menerus tanpa terdeteksi.

### Arsitektur `SecurityFilterChain` dan alur request stateless

Di Spring Boot berbasis Servlet, setiap request HTTP melewati rantai Servlet Filter sebelum mencapai `DispatcherServlet` dan `@RestController`. Spring Security mendaftarkan `DelegatingFilterProxy` yang meneruskan eksekusi ke `FilterChainProxy`, lalu memilih bean `SecurityFilterChain` yang cocok dengan pola URL request.

```mermaid
flowchart LR
    REQ["HTTP Request"] --> SFC["SecurityFilterChain"]
    SFC -->|"PermitAll: /login, /refresh"| CTRL["AuthController"]
    SFC -->|"Endpoint terproteksi"| BTF["BearerTokenAuthenticationFilter"]
    BTF -->|"Header hilang / token invalid / expired"| EP["AuthenticationEntryPoint 401 ProblemDetail"]
    BTF -->|"Signature & exp valid"| DEC["JwtDecoder (HS256 / JWKS)"]
    DEC --> CTX["SecurityContextHolder (JwtAuthenticationToken)"]
    CTX --> EPCTRL["RestController (@AuthenticationPrincipal Jwt)"]
```

Ada empat keputusan arsitektur penting dalam konfigurasi `SecurityFilterChain` untuk REST API stateless:

1. **Kebijakan sesi `SessionCreationPolicy.STATELESS`:** Spring Security diperintahkan untuk tidak pernah membuat `HttpSession` dan tidak menyimpan `SecurityContext` di antara dua request. Setiap request harus membawa kredensialnya sendiri pada header `Authorization: Bearer <token>`.
2. **Menonaktifkan CSRF secara sadar:** Perlindungan [CSRF](../../../05-lampiran/glosarium.md#csrf) (Cross-Site Request Forgery) dirancang untuk mencegah browser mengirim cookie sesi secara otomatis ke domain target dari situs berbahaya. Karena REST API stateless kita tidak menggunakan cookie untuk autentikasi—melainkan header `Authorization` yang harus disisipkan secara eksplisit oleh kode JavaScript atau klien API—`.csrf(AbstractHttpConfigurer::disable)` aman dilakukan. Sebaliknya, jika Anda memutuskan menyimpan JWT di dalam `HttpOnly` cookie agar tidak bisa dibaca JavaScript, perlindungan CSRF wajib diaktifkan kembali.
3. **Prinsip fail-closed pada otorisasi URL:** Dengan `.anyRequest().authenticated()`, seluruh endpoint baru yang ditambahkan developer di masa depan otomatis terlindungi secara default. Hanya endpoint publik yang benar-benar diperlukan (`/api/v1/auth/login` dan `/api/v1/auth/refresh`, atau `/actuator/health` di produksi) yang dibuka secara eksplisit lewat `.permitAll()`.
4. **Penanganan kegagalan autentikasi di level filter:** Ketika token tidak ada, rusak formatnya, atau sudah kedaluwarsa, eksekusi tidak pernah mencapai `@RestControllerAdvice` karena gagal di dalam filter. Oleh sebab itu, `AuthenticationEntryPoint` khusus dipasang di `SecurityFilterChain` untuk mengembalikan status `401 Unauthorized` dengan `Content-Type: application/problem+json` sesuai RFC 9457 tanpa membocorkan stack trace internal.

Perhatikan implementasi `SecurityConfig.java` pada proyek `bank-auth` berikut ini:

```java
// File: kode/bank-auth/src/main/java/com/example/belajar/auth/SecurityConfig.java
@Configuration
public class SecurityConfig {

    @Bean
    SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        return http
                .csrf(AbstractHttpConfigurer::disable)
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers("/api/v1/auth/login", "/api/v1/auth/refresh").permitAll()
                        .anyRequest().authenticated())
                .exceptionHandling(ex -> ex.authenticationEntryPoint((req, res, authEx) -> {
                    res.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
                    res.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
                    res.getWriter().write("{\"type\":\"https://bankkenari.test/errors/unauthorized\",\"title\":\"Unauthorized\",\"status\":401}");
                }))
                .oauth2ResourceServer(oauth2 -> oauth2.jwt(jwt -> {}))
                .build();
    }
    // ...
}
```

Dengan memanggil `.oauth2ResourceServer(oauth2 -> oauth2.jwt(jwt -> {}))`, Anda tidak perlu menulis filter `OncePerRequestFilter` manual untuk mem-parsing header `Authorization: Bearer ...`. Spring Security secara otomatis memasang `BearerTokenAuthenticationFilter` yang mengekstrak token, menyerahkannya ke `JwtAuthenticationProvider`, memvalidasinya melalui bean `JwtDecoder`, lalu mengisi `SecurityContextHolder` dengan `JwtAuthenticationToken`.

### Kredensial, password hashing, dan perbandingan constant-time

Apabila aplikasi mengelola kredensial lokal (misalnya untuk akun service internal, simulator, atau portal yang belum sepenuhnya didelegasikan ke IdP), password **tidak boleh** disimpan dalam bentuk teks asli maupun di-hash dengan fungsi hash umum seperti SHA-256 atau MD5. Fungsi hash umum dirancang agar berjalan secepat mungkin (miliaran hash per detik di GPU modern), sehingga penyerang dapat melakukan brute-force jutaan kombinasi password dalam hitungan menit jika salinan database bocor.

Untuk penyimpanan password yang aman, gunakan **key derivation function (KDF) yang lambat secara sengaja** dan dilengkapi **salt acak per pengguna**:

- **Salt acak (`SecureRandom`):** Nilai acak unik (minimal 16 byte) yang digabungkan dengan password sebelum di-hash dan disimpan bersama hasil hash. Salt memastikan dua pengguna dengan password yang sama persis tetap menghasilkan string hash yang berbeda, sehingga tabel hash prakomputasi (rainbow table) menjadi tidak berguna.
- **Work factor / memory-hardness:**
  - **Argon2id** (`Argon2PasswordEncoder.defaultsForSpringSecurity_v5_8()`): Pilihan utama rekomendasi OWASP karena bersifat *memory-hard*—memaksa penyerang mengalokasikan RAM dalam jumlah besar per tebakan sehingga akselerasi GPU/ASIC jauh lebih mahal.
  - **BCrypt** (`BCryptPasswordEncoder`): Standar industri yang matang dengan parameter *cost factor* (misalnya `10` atau `12`), di mana setiap kenaikan 1 angka menggandakan jumlah iterasi komputasi. Perhatikan bahwa BCrypt memiliki batas panjang input 72 byte.
  - **PBKDF2 (`PBKDF2WithHmacSHA256`):** Tersedia langsung di pustaka standar JDK (`javax.crypto.SecretKeyFactory`) tanpa dependensi eksternal tambahan dan sering disyaratkan pada lingkungan yang mematuhi standar FIPS-140, dengan syarat jumlah iterasi cukup tinggi (misalnya 120.000 atau lebih sesuai panduan terbaru).

Pada `bank-auth`, `PasswordHasher` membungkus `BCryptPasswordEncoder(10)` melalui interface `PasswordEncoder` milik Spring Security:

```java
// File: kode/bank-auth/src/main/java/com/example/belajar/auth/PasswordHasher.java
package com.example.belajar.auth;

import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

@Component
public class PasswordHasher {
    private final PasswordEncoder encoder = new BCryptPasswordEncoder(10);

    public String hash(String plainPassword) {
        return encoder.encode(plainPassword);
    }

    public boolean verify(String plainPassword, String stored) {
        return encoder.matches(plainPassword, stored);
    }
}
```

Saat memverifikasi hash atau secret secara manual (seperti pada `PBKDF2WithHmacSHA256` atau verifikasi [HMAC](../../../05-lampiran/glosarium.md#hmac) webhook), **jangan pernah** membandingkan dua array byte atau string menggunakan `String.equals()` atau `Arrays.equals()`. Kedua method tersebut berhenti seketika pada byte pertama yang berbeda (*short-circuit*). Penyerang dapat mengukur perbedaan waktu respons dalam skala nanodetik hingga mikrodetik untuk menebak byte secret satu per satu (*timing attack*). Gunakan `MessageDigest.isEqual(actual, expected)` yang selalu memeriksa seluruh panjang array dalam waktu konstan (constant-time).

Ringkasan perbandingan tiga algoritma KDF yang didukung Spring Security membantu Anda memilih konfigurasi sesuai kebutuhan kepatuhan dan infrastruktur:

| Algoritma | Class Spring Security | Keunggulan utama | Catatan operasional |
|---|---|---|---|
| Argon2id | `Argon2PasswordEncoder` | Memory-hard; paling tahan terhadap cracking berbasis GPU/ASIC | Membutuhkan alokasi RAM per verifikasi; atur batas concurrency login agar tidak memicu OOM |
| BCrypt | `BCryptPasswordEncoder` | Matang, teruji luas, parameter tunggal (*cost factor*) | Batas panjang password 72 byte; tidak memory-hard seperti Argon2id |
| PBKDF2-HMAC-SHA256 | `Pbkdf2PasswordEncoder` | Tersedia di JDK standar, memenuhi standar FIPS-140 | Butuh iterasi tinggi (≥120.000); relatif lebih rentan GPU dibanding Argon2id |

Selain salt acak yang disimpan di database, sistem berkeamanan tinggi terkadang menambahkan **pepper**: secret global yang disimpan di secret manager aplikasi (terpisah dari database) dan digabungkan sebelum hashing. Jika hanya salinan database yang bocor melalui SQL injection atau backup tanpa akses ke secret manager, penyerang tetap tidak dapat menjalankan brute-force offline.

### Stateless JWT, `Clock` determinism, dan rotasi refresh token

**JSON Web Token (JWT)** menurut RFC 7519 adalah format token ringkas yang terdiri dari tiga bagian yang dipisahkan titik (`.`): `header.payload.signature`, masing-masing di-encode dengan Base64URL.

- **Header** menyatakan algoritma penandatanganan (`alg`, misalnya `HS256` atau `RS256`) dan tipe token (`JWT`).
- **Payload** berisi daftar **klaim** (claims), yaitu pernyataan tentang entitas pengguna seperti `sub` (subject / ID unik pengguna), `role`, `branchCode`, `iat` (issued at), dan `exp` (expiration time).
- **Signature** dihasilkan dari gabungan `header + "." + payload` yang ditandatangani dengan kunci rahasia (simetris seperti HMAC-SHA256) atau kunci privat (asimetris seperti RSA/ECDSA).

Satu kesalahpahaman paling berbahaya tentang JWT adalah mengira isinya tersembunyi. **JWT standar (JWS) hanya di-encode Base64URL, bukan dienkripsi.** Siapa pun yang mencegat token dapat men-decode bagian payload dan membaca seluruh klaim di dalamnya. Oleh karena itu, jangan pernah menaruh password, NIK, PIN, atau data sensitif nasabah ke dalam payload JWT.

#### Memilih algoritma penandatanganan: HS256 vs RS256/ES256

| Aspek | Simetris (`HS256` / HMAC-SHA256) | Asimetris (`RS256` / `ES256`) |
|---|---|---|
| Kunci | Satu `SecretKey` yang sama untuk menandatangani dan memverifikasi | Kunci privat hanya di Identity Provider; kunci publik (JWKS) dibagikan ke seluruh service |
| Cocok untuk | Monolith atau latihan mandiri dengan penerbit & pemverifikasi yang sama | Arsitektur microservices / perbankan dengan Keycloak atau Authorization Server terpisah |
| Risiko kebocoran | Jika satu service kompromi, penyerang bisa memalsukan token untuk seluruh sistem | Service penerima hanya memegang kunci publik sehingga tidak pernah bisa menerbitkan token palsu |

Pada proyek mandiri `bank-auth`, kita menggunakan `HS256` agar dapat berjalan tanpa server Keycloak eksternal, sedangkan di lingkungan production Bank Kenari kita beralih ke `RS256` melalui JWKS Keycloak.

#### Mengapa access token berumur pendek dan refresh token wajib dirotasi

Karena access token JWT bersifat stateless, server tidak dapat mencabutnya secara instan sebelum waktu `exp` habis kecuali dengan menambahkan daftar hitam (blacklist) terdistribusi yang justru menghilangkan sifat stateless murni. Solusi standarnya adalah membuat **access token berumur pendek** (misalnya 15 menit / `900` detik) dan memasangkannya dengan **refresh token** berumur lebih panjang (misalnya 14 hari) yang disimpan state-nya di server.

Namun, refresh token yang statis masih berisiko jika dicuri: penyerang dan pengguna sah sama-sama bisa memakainya sampai kedaluwarsa. Untuk memitigasi risiko tersebut, kita menerapkan **refresh token rotation dengan reuse detection**:

```mermaid
sequenceDiagram
    participant C as Client
    participant API as AuthController / JwtTokenService
    C->>API: POST /api/v1/auth/login
    API-->>C: accessToken (15m) + rt1 (family fam-1)
    C->>API: POST /api/v1/auth/refresh (rt1)
    API->>API: Tandai rt1 used=true, terbitkan rt2 (fam-1)
    API-->>C: accessToken baru + rt2
    Note over C,API: Penyerang mencoba memakai ulang rt1
    C->>API: POST /api/v1/auth/refresh (rt1)
    API->>API: Deteksi rt1.used == true! Cabut seluruh fam-1 (termasuk rt2)
    API-->>C: 401 Unauthorized
    C->>API: POST /api/v1/auth/refresh (rt2)
    API-->>C: 401 Unauthorized (rt2 ikut dicabut)
```

Setiap kali `POST /api/v1/auth/refresh` dipanggil dengan `rt1` yang sah, `rt1` langsung ditandai `used = true` dan sebuah token baru `rt2` diterbitkan di dalam `familyId` yang sama. Jika di kemudian hari `rt1` dikirim lagi—entah oleh penyerang yang mencuri `rt1` lama, atau oleh client sah setelah pencuri sempat merotasi `rt1` lebih dulu—server langsung mendeteksi anomali (`rec.used || rec.revoked`), mencabut **seluruh token dalam `familyId` tersebut**, dan memaksa pengguna melakukan login ulang penuh.

Perhatikan pula bagaimana `JwtTokenService` dan `JwtTimestampValidator` di `SecurityConfig` sama-sama menerima `java.time.Clock` melalui constructor injection. Jika kode memanggil `Instant.now()` secara langsung, menguji skenario token kedaluwarsa setelah 15 menit membutuhkan penantian nyata atau manipulasi jam sistem operasi. Dengan menyuntikkan `Clock`, unit test dan integration test dapat memajukan waktu secara instan dan deterministik.

### OAuth 2.0 Resource Server, Keycloak OIDC, dan MFA (TOTP)

Pada aplikasi perbankan berskala production, mengelola tabel user, alur lupa password, kebijakan kompleksitas kata sandi, dan multi-factor authentication di dalam setiap microservice core banking merupakan beban operasional dan risiko keamanan yang tidak perlu. Sebagai gantinya, organisasi memisahkan fungsi **Identity Provider (IdP)** ke sistem khusus seperti **Keycloak** atau Microsoft Entra ID, lalu menggunakan protokol standar **OAuth 2.0** dan **OpenID Connect (OIDC)**:

- **OAuth 2.0 Resource Server (`spring-boot-starter-oauth2-resource-server`):** Backend Core Banking bertindak sebagai Resource Server yang menerima Bearer access token dari client. Pada mode production dengan Keycloak, Anda cukup mengonfigurasi properti `spring.security.oauth2.resourceserver.jwt.issuer-uri` (misalnya `https://sso.bankkenari.test/realms/corebanking`). Spring Boot akan otomatis mengunduh metadata OIDC dan kunci publik JWKS dari `jwk-set-uri` untuk memverifikasi signature `RS256` token masuk tanpa perlu menyimpan secret bersama.
- **Pemetaan klaim Keycloak ke `GrantedAuthority`:** Keycloak secara default menaruh daftar role di dalam klaim bersarang `realm_access.roles` (atau klaim datar `roles` bila dikonfigurasi mapper khusus) tanpa prefiks `ROLE_`. Secara default, `JwtAuthenticationConverter` milik Spring Security hanya membaca klaim `scope` atau `scp` dan memberi prefiks `SCOPE_`. Karena itu, Anda perlu memasang `Converter<Jwt, Collection<GrantedAuthority>>` kustom di `JwtAuthenticationConverter` untuk mengekstrak `realm_access.roles` dan menambahkan prefiks `ROLE_` (misalnya `ROLE_TELLER` atau `ROLE_SUPERVISOR`) sehingga anotasi otorisasi seperti `@PreAuthorize("hasRole('SUPERVISOR')")` bekerja mulus (akan dibahas mendalam di Modul 27).
- **OAuth 2.0 Client (`spring-boot-starter-oauth2-client`):** Dipakai ketika aplikasi Spring Boot Anda sendiri bertindak sebagai klien (misalnya Backend-for-Frontend / BFF portal internal) yang mengarahkan browser pengguna ke halaman login Keycloak menggunakan Authorization Code Flow dengan **PKCE** (Proof Key for Code Exchange), menukar authorization code menjadi token, dan mengelolanya di sisi server.
- **Spring Authorization Server:** Framework resmi ekosistem Spring bila organisasi perlu membangun dan mengoperasikan server penerbit token OAuth 2.0 / OIDC sendiri dengan aturan bisnis kustom yang tidak dapat dipenuhi IdP siap pakai.
- **Multi-Factor Authentication (MFA) dengan TOTP:** Untuk akun berisiko tinggi seperti teller cabang dan supervisor yang berwenang menyetujui transaksi bernilai besar, password saja tidak cukup karena rentan phishing atau kebocoran di meja kerja. Keycloak mendukung **TOTP (Time-based One-Time Password, RFC 6238)**: rahasia bersama (*shared secret*) di-enroll ke aplikasi authenticator melalui QR code, lalu setiap 30 detik (`epochSec / 30`) dihitung kode 6 digit menggunakan HMAC. Di produksi, validator TOTP lazim memberi toleransi pergeseran waktu ±1 jendela (30 detik sebelum dan sesudah) untuk mengantisipasi perbedaan jam ponsel pengguna, sekaligus mencatat kode yang sudah dipakai agar tidak dapat di-replay dalam jendela yang sama. Karena TOTP diverifikasi oleh Keycloak sebelum token diterbitkan, backend Core Banking tetap bersih dan cukup memvalidasi klaim `acr` (Authentication Context Class Reference) atau role dari JWT.

## Praktik

Pada bagian praktik, kita akan menelusuri proyek mandiri `bank-auth` di folder [`kode/`](kode/README.md) yang menerapkan seluruh mekanisme inti autentikasi stateless dengan Spring Boot 4.2.0 dan Java 25.

### Langkah 1 · Memeriksa dependensi dan konfigurasi project

Buka `pom.xml` di `kode/bank-auth/`. Proyek ini menggunakan `spring-boot-starter-parent` versi `4.2.0`, `java.version` `25`, serta empat starter utama: `spring-boot-starter-webmvc`, `spring-boot-starter-validation`, `spring-boot-starter-security`, dan `spring-boot-starter-oauth2-resource-server`. Untuk pengujian, tersedia `spring-boot-starter-webmvc-test` dan `spring-security-test`.

Di `application.properties`, secret penandatanganan HS256 dibaca dari environment variable `APP_AUTH_JWT_SECRET` dengan nilai fallback khusus development lokal:

```properties
# File: kode/bank-auth/src/main/resources/application.properties
app.auth.jwt-secret=${APP_AUTH_JWT_SECRET:dev-only-bank-auth-jwt-secret-32byt!}
```

Selanjutnya, `BankAuthApplication.java` mendaftarkan bean `Clock` berbasis UTC sebagai sumber waktu tunggal bagi seluruh komponen autentikasi:

```java
// File: kode/bank-auth/src/main/java/com/example/belajar/auth/BankAuthApplication.java
package com.example.belajar.auth;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;

import java.time.Clock;

@SpringBootApplication
public class BankAuthApplication {
    public static void main(String[] args) {
        SpringApplication.run(BankAuthApplication.class, args);
    }

    @Bean
    Clock systemClock() {
        return Clock.systemUTC();
    }
}
```

### Langkah 2 · Mengamankan password dengan `PasswordHasher`

`PasswordHasher` membungkus `BCryptPasswordEncoder` dengan cost factor `10`. Setiap pemanggilan `hash(plainPassword)` menghasilkan salt acak baru secara internal sehingga string hash yang tersimpan selalu berbeda meski password inputnya sama. Method `verify(plainPassword, stored)` mendelegasikan pemeriksaan ke `encoder.matches(...)` yang menggunakan perbandingan constant-time di balik layar.

### Langkah 3 · Menerbitkan JWT dan rotasi refresh token di `JwtTokenService`

`JwtTokenService` bertanggung jawab menerbitkan pasangan `accessToken` (TTL 15 menit) dan `refreshToken` (TTL 14 hari), serta mengelola rotasi beserta deteksi pemakaian ulang (*reuse detection*):

```java
// File: kode/bank-auth/src/main/java/com/example/belajar/auth/JwtTokenService.java
    private TokenPair issueWithFamily(String sub, String role, String branchCode, String familyId) {
        Instant now = clock.instant();
        Instant exp = now.plusSeconds(ACCESS_TTL_SEC);

        try {
            JWTClaimsSet claimsSet = new JWTClaimsSet.Builder()
                    .subject(sub)
                    .claim("role", role)
                    .claim("branchCode", branchCode)
                    .issueTime(Date.from(now))
                    .expirationTime(Date.from(exp))
                    .build();
            SignedJWT signedJwt = new SignedJWT(new JWSHeader(JWSAlgorithm.HS256), claimsSet);
            signedJwt.sign(new MACSigner(signingKeyBytes));

            String rt = "rt_" + UUID.randomUUID();
            refreshStore.put(rt, new RefreshRecord(familyId, sub, role, branchCode, now.getEpochSecond() + REFRESH_TTL_SEC));
            return new TokenPair(signedJwt.serialize(), rt, ACCESS_TTL_SEC);
        } catch (Exception ex) {
            throw new IllegalStateException("Gagal menandatangani JWT", ex);
        }
    }

    public TokenPair rotateRefresh(String refreshToken) {
        RefreshRecord rec = refreshStore.get(refreshToken);
        if (rec == null) {
            throw new IllegalArgumentException("Refresh token tidak dikenal.");
        }
        if (rec.used || rec.revoked) {
            refreshStore.values().stream()
                    .filter(r -> r.familyId.equals(rec.familyId))
                    .forEach(r -> r.revoked = true);
            throw new IllegalArgumentException("Pemakaian ulang refresh token terdeteksi; keluarga token dicabut.");
        }
        if (clock.instant().getEpochSecond() >= rec.expiresAtEpochSec) {
            rec.revoked = true;
            throw new IllegalArgumentException("Refresh token kedaluwarsa.");
        }
        rec.used = true;
        return issueWithFamily(rec.sub, rec.role, rec.branchCode, rec.familyId);
    }
```

Perhatikan bagaimana `issue(...)` membuat `familyId` unik (`"fam-" + UUID.randomUUID()`), sementara `rotateRefresh(...)` meneruskan `rec.familyId` ke generasi token berikutnya. Saat `rec.used || rec.revoked` bernilai `true`, seluruh entri dengan `familyId` yang sama langsung ditandai `revoked = true` sehingga baik token lama maupun token hasil rotasi terbaru tidak dapat dipakai lagi. Di proyek lab ini, `refreshStore` memakai `ConcurrentHashMap` agar bisa berjalan mandiri tanpa database; pada sistem production, simpan hash refresh token beserta `family_id` dan status `revoked` di PostgreSQL atau Redis agar bertahan saat aplikasi di-restart dan sinkron antar-instance.

### Langkah 4 · Mengonfigurasi `SecurityFilterChain` dan `JwtDecoder`

Pada `SecurityConfig.java`, selain `SecurityFilterChain`, kita mendefinisikan bean `JwtDecoder` yang terhubung ke `Clock` yang disuntikkan:

```java
// File: kode/bank-auth/src/main/java/com/example/belajar/auth/SecurityConfig.java
    @Bean
    JwtDecoder jwtDecoder(@Value("${app.auth.jwt-secret}") String secret, Clock clock) {
        SecretKey key = new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
        NimbusJwtDecoder decoder = NimbusJwtDecoder.withSecretKey(key).macAlgorithm(MacAlgorithm.HS256).build();
        JwtTimestampValidator validator = new JwtTimestampValidator(Duration.ZERO);
        validator.setClock(clock);
        decoder.setJwtValidator(validator);
        return decoder;
    }
```

Penyetelan `JwtTimestampValidator(Duration.ZERO)` menghilangkan toleransi *clock skew* default (60 detik) pada Spring Security, lalu `validator.setClock(clock)` memastikan pemeriksaan `exp` dan `nbf` memakai sumber waktu yang sama dengan `JwtTokenService`.

### Langkah 5 · Membangun `AuthController` dan integration test deterministik

`AuthController` menyediakan tiga endpoint di bawah `/api/v1/auth`:

1. `POST /api/v1/auth/login`: memvalidasi `LoginRequest`, memeriksa username dan `passwordHasher.verify(...)`, lalu mengembalikan `TokenPair` atau melempar `401 Unauthorized` jika kredensial salah. Perhatikan bahwa pesan error sengaja diseragamkan (`"Username atau password salah."`) baik ketika username tidak ditemukan maupun saat password keliru, agar penyerang tidak dapat melakukan *user enumeration* untuk memetakan akun teller mana saja yang aktif.
2. `POST /api/v1/auth/refresh`: memanggil `tokenService.rotateRefresh(req.refreshToken())` dan menerjemahkan `IllegalArgumentException` menjadi `401 Unauthorized`.
3. `GET /api/v1/auth/me`: menyuntikkan `@AuthenticationPrincipal Jwt jwt` yang sudah divalidasi oleh `SecurityFilterChain`, lalu mengekstrak `sub`, `role`, `branchCode`, dan `exp` langsung dari objek `Jwt`:

```java
// File: kode/bank-auth/src/main/java/com/example/belajar/auth/AuthController.java
    @GetMapping("/me")
    public JwtTokenService.Claims me(@AuthenticationPrincipal Jwt jwt) {
        long exp = jwt.getExpiresAt() != null ? jwt.getExpiresAt().getEpochSecond() : 0L;
        return new JwtTokenService.Claims(
                jwt.getSubject(),
                jwt.getClaimAsString("role"),
                jwt.getClaimAsString("branchCode"),
                exp);
    }
```

Di `BankAuthApplicationTests.java`, `@TestConfiguration` menyediakan bean `@Primary Clock` yang membaca `AtomicReference<Instant> NOW`. Penggunaan `AtomicReference` memastikan pembaruan waktu uji aman secara *thread-safe* di dalam konteks `@SpringBootTest`. Satu test end-to-end dengan `MockMvc` memverifikasi enam perilaku berurutan: akses `/me` tanpa token (`401`), login password salah (`401`), login benar (`200` + token), akses `/me` dengan Bearer token (`sub`, `role`, `branchCode` cocok), rotasi `rt1` menjadi `rt2`, lalu membuktikan bahwa memakai ulang `rt1` menghasilkan `401` dan membuat `rt2` ikut ditolak (`401`).

### Menjalankan dan menguji

Dari root folder modul `26-authentication`, jalankan test suite menggunakan PowerShell:

```powershell
cd kode\bank-auth
.\mvnw.cmd test
```

Atau jalankan skrip uji dari folder `kode/`:

```powershell
cd kode
pwsh -NoProfile -File .\uji.ps1
```

Hasil yang diharapkan:

```text
[INFO] Tests run: 1, Failures: 0, Errors: 0, Skipped: 0, Time elapsed: 10.65 s -- in com.example.belajar.auth.BankAuthApplicationTests
[INFO]
[INFO] Results:
[INFO]
[INFO] Tests run: 1, Failures: 0, Errors: 0, Skipped: 0
[INFO]
[INFO] ------------------------------------------------------------------------
[INFO] BUILD SUCCESS
[INFO] ------------------------------------------------------------------------
LULUS  Modul 26 Spring Boot (bank-auth)
```

## Konvensi & best practice production

- **Terapkan fail-closed pada `SecurityFilterChain`:** Selalu akhiri aturan `authorizeHttpRequests` dengan `.anyRequest().authenticated()` dan hanya izinkan endpoint publik secara eksplisit (`/api/v1/auth/login`, `/api/v1/auth/refresh`, atau `/actuator/health`). Jangan pernah memakai `.anyRequest().permitAll()` lalu mengandalkan anotasi di masing-masing controller.
- **Ambil identitas aktor hanya dari principal terverifikasi:** Di Spring Security Resource Server, selalu baca `sub`, `role`, dan `branchCode` dari `@AuthenticationPrincipal Jwt` atau `SecurityContextHolder.getContext().getAuthentication()`. Jangan pernah mempercayai field `makerId`, `userId`, atau `branchCode` yang dikirim di body atau header HTTP bebas.
- **Simpan hash refresh token, bukan teks mentahnya:** Saat memindahkan `refreshStore` ke PostgreSQL atau Redis di production, simpan hash SHA-256 dari refresh token (bukan string mentah `rt_...`), sertakan `family_id`, `used_at`, dan `revoked_at`, serta jalankan rotasi di dalam transaksi atomik agar dua request refresh paralel tidak lolos secara bersamaan (*race condition*).
- **Siapkan rotasi kunci JWT (`kid`):** Untuk token `RS256` dari Keycloak atau `HS256` internal, gunakan header `kid` (Key ID) dan rotasi kunci secara berkala tanpa memutus sesi aktif secara mendadak.
- **Suntikkan `java.time.Clock` secara konsisten:** Setiap logika penerbitan token, pengecekan kedaluwarsa, maupun perhitungan jendela OTP wajib menerima `Clock` lewat dependency injection agar test berjalan cepat dan deterministik.

> [!IMPORTANT]
> **Di production:** Gunakan `spring-boot-starter-security` + `spring-boot-starter-oauth2-resource-server` yang terhubung ke Keycloak (`issuer-uri` / `jwk-set-uri`), pakai `Argon2PasswordEncoder.defaultsForSpringSecurity_v5_8()` untuk password lokal yang wajib dikelola aplikasi, simpan secret penandatanganan di secret manager (bukan `application.properties` yang di-commit), dan pastikan seluruh kegagalan autentikasi mengembalikan [Problem Details](../../../05-lampiran/glosarium.md#problem-details) (`401`) tanpa membocorkan detail internal stack trace.

## Kesalahan umum (anti-pattern)

### 1. Membandingkan hash atau signature dengan `String.equals` / `Arrays.equals`

```java
// Salah: rentan timing attack karena short-circuit pada karakter pertama yang beda
public boolean verifyRaw(String computedHex, String expectedHex) {
    return computedHex.equals(expectedHex);
}
```

Akibatnya: `equals()` berhenti seketika saat menemukan perbedaan karakter pertama. Penyerang yang mengirimkan ribuan request sambil mengukur waktu respons statistik dapat menyimpulkan isi hash atau signature HMAC byte demi byte tanpa menebak seluruh string sekaligus.

```java
// Benar: perbandingan constant-time memakai MessageDigest.isEqual
public boolean verifyConstantTime(byte[] actual, byte[] expected) {
    return java.security.MessageDigest.isEqual(actual, expected);
}
```

### 2. Rotasi refresh token tanpa mencabut seluruh `familyId` saat terjadi reuse

```java
// Salah: hanya menolak token yang sudah dipakai, tidak mencabut token penerusnya
if (rec.used) {
    throw new IllegalArgumentException("Token sudah pernah dipakai.");
}
```

Akibatnya: jika pencuri menyalin `rt1` lalu melakukan refresh lebih dulu sehingga mendapat `rt2`, ketika pengguna sah mencoba memakai `rt1` dan ditolak, `rt2` milik pencuri tetap aktif selama 14 hari ke depan. Pencuri masih bisa terus memperbarui access token tanpa terblokir.

```java
// Benar: deteksi reuse langsung mencabut seluruh rantai familyId
if (rec.used || rec.revoked) {
    refreshStore.values().stream()
            .filter(r -> r.familyId.equals(rec.familyId))
            .forEach(r -> r.revoked = true);
    throw new IllegalArgumentException("Pemakaian ulang refresh token terdeteksi; keluarga token dicabut.");
}
```

### 3. Membaca `role` atau `branchCode` dari header bebas atau request body

```java
// Salah: identitas diambil dari header/body yang bisa dimanipulasi client
@PostMapping("/api/v1/transfers")
public ResponseEntity<?> transfer(
        @RequestHeader("X-User-Id") String userId,
        @RequestHeader("X-Branch-Code") String branchCode) {
    // ...
}
```

Akibatnya: siapa pun yang memanggil API secara langsung dengan `curl` atau Postman dapat mengganti `X-Branch-Code: 902` atau `X-User-Id: spv-1` dan mengeksekusi atau menyetujui transaksi lintas cabang tanpa hak akses sah.

```java
// Benar: ekstrak klaim langsung dari JWT yang telah diverifikasi SecurityFilterChain
@PostMapping("/api/v1/transfers")
public ResponseEntity<?> transfer(@AuthenticationPrincipal Jwt jwt) {
    String makerId = jwt.getSubject();
    String branchCode = jwt.getClaimAsString("branchCode");
    // ...
}
```

### 4. Memanggil `Instant.now()` langsung di service autentikasi

```java
// Salah: bergantung pada jam sistem sehingga test kedaluwarsa tidak deterministik
public boolean isExpired(long expEpochSec) {
    return Instant.now().getEpochSecond() >= expEpochSec;
}
```

Akibatnya: pengujian batas waktu 15 menit (`900` detik) menjadi rapuh, lambat, atau terpaksa dilewati dengan TTL 1 detik khusus test yang tidak mencerminkan perilaku produksi.

```java
// Benar: suntikkan java.time.Clock agar waktu dapat dikendalikan di unit & integration test
public boolean isExpired(long expEpochSec, Clock clock) {
    return clock.instant().getEpochSecond() >= expEpochSec;
}
```

> [!WARNING]
> **Jebakan:** Mengandalkan header mentah seperti `X-User-Id` dari client di lingkungan produksi (yang hanya boleh dipakai sementara di Milestone M1) membuka celah pemalsuan identitas total. Selalu ambil identitas `sub`, `role`, dan `branchCode` dari JWT yang sudah diverifikasi signature-nya oleh `JwtDecoder`.

## Di dunia nyata

Pada **Bank Kenari (PT Bank Kenari Nusantara)**, setiap teller dan supervisor cabang di Jakarta (`901`), Makassar (`902`), maupun Jayapura login melalui portal internal yang terhubung ke **Keycloak** dengan wajib **MFA (TOTP)** sebelum memulai shift. Password karyawan disimpan dan dikelola terpusat di Keycloak beserta kebijakan penguncian akun (*brute-force lockout*), sehingga layanan Core Banking tidak pernah menyentuh kata sandi mentah karyawan.

Backend Core Banking beroperasi sebagai **OAuth 2.0 Resource Server** stateless di belakang API gateway. Setiap request masuk diverifikasi terhadap JWKS Keycloak (`RS256`), lalu klaim `sub` dipakai sebagai identitas permanen `makerId` atau `checkerId` pada aturan pemisahan tugas (`BR-30`), `role` menentukan operasi yang boleh dijalankan, dan `branchCode` membatasi akses operasional ke rekening atau antrean cabang masing-masing. Untuk kepatuhan regulasi seperti **UU PDP** (Perlindungan Data Pribadi), tim engineering Bank Kenari juga memahami bahwa pengamanan teknis (autentikasi kuat, enkripsi, masking log) harus selalu dilengkapi tinjauan hukum dan kebijakan retensi data oleh tim kepatuhan—tidak cukup hanya mengandalkan kontrol teknis di kode.

## Latihan

Kerjakan empat latihan berjenjang berikut untuk menguji pemahaman Anda secara mandiri. Setiap latihan dapat dijalankan langsung menggunakan Java 25 (`java -ea <NamaFile>.java`), dan solusi lengkap beserta penjelasannya tersedia di folder `solusi/`.

1. **[Dasar]** Implementasikan `PasswordHashVerifier` di [`solusi/latihan-1/`](solusi/latihan-1/README.md) menggunakan `PBKDF2WithHmacSHA256` (120.000 iterasi, key length 256 bit), salt acak 16 byte dari `SecureRandom`, dan verifikasi constant-time `MessageDigest.isEqual`.
   - *Kriteria selesai:* `java -ea .\PasswordHashVerifier.java` mencetak `LULUS PasswordHashVerifier` dan membuktikan dua pemanggilan `hash("Kenari2026!")` menghasilkan output yang berbeda.
2. **[Menengah]** Implementasikan `JwtExpiryChecker` di [`solusi/latihan-2/`](solusi/latihan-2/README.md) yang memeriksa apakah klaim `expEpochSec` sudah kedaluwarsa berdasarkan `java.time.Clock` yang disuntikkan.
   - *Kriteria selesai:* `java -ea .\JwtExpiryChecker.java` mencetak `LULUS JwtExpiryChecker` dengan menguji `Clock.fixed(...)` pada detik ke-600 (belum kedaluwarsa) dan detik ke-900 (kedaluwarsa tepat pada batas 15 menit).
3. **[Menengah]** Rancang `KeycloakRoleMapper` di [`solusi/latihan-3/`](solusi/latihan-3/README.md) untuk mengekstrak daftar role dari peta klaim JWT Keycloak (`roles`) dan memetakannya ke format authority Spring Security (`ROLE_TELLER`, `ROLE_SUPERVISOR`).
   - *Kriteria selesai:* `java -ea .\KeycloakRoleMapper.java` mencetak `LULUS KeycloakRoleMapper` dan menghasilkan daftar `["ROLE_TELLER", "ROLE_SUPERVISOR"]`, serta mengembalikan list kosong bila klaim `roles` tidak ada atau bukan `List`.
4. **[Tantangan]** Implementasikan `TotpStepValidator` di [`solusi/latihan-4/`](solusi/latihan-4/README.md) yang menghitung OTP 6 digit berbasis jendela langkah waktu 30 detik (`epochSec / 30`) dengan `HmacSHA256` sesuai prinsip RFC 6238.
   - *Kriteria selesai:* `java -ea .\TotpStepValidator.java` mencetak `LULUS TotpStepValidator`, menghasilkan kode 6 digit yang identik pada detik ke-10 dan ke-20 dalam jendela 30 detik yang sama, serta kode berbeda pada detik ke-45.

## Ringkasan

- **`SecurityFilterChain` + `SessionCreationPolicy.STATELESS`** mengamankan seluruh endpoint sebelum request mencapai controller dengan prinsip fail-closed (`.anyRequest().authenticated()`) dan respons error `401` berformat RFC 9457 `ProblemDetail`.
- **Penyimpanan password aman** wajib memakai KDF lambat dengan salt acak per pengguna (`Argon2id`, `BCrypt`, atau `PBKDF2WithHmacSHA256`) dan perbandingan constant-time (`MessageDigest.isEqual` atau `PasswordEncoder.matches`) untuk mencegah timing attack.
- **JWT hanya di-encode Base64URL, bukan dienkripsi**, sehingga tidak boleh memuat data rahasia nasabah; verifikasi signature `HS256`/`RS256` dan timestamp `exp` harus memakai `java.time.Clock` yang dapat disuntikkan.
- **Access token berumur pendek (15 menit) + rotasi refresh token dengan reuse detection** membatasi dampak kebocoran token dengan mencabut seluruh `familyId` begitu token lama dipakai ulang.
- **OAuth 2.0 Resource Server dengan Keycloak OIDC + MFA (TOTP)** memisahkan manajemen identitas, kebijakan password, dan faktor kedua dari logika inti core banking.

## Referensi resmi

- [Spring Security Reference: Servlet Architecture](https://docs.spring.io/spring-security/reference/servlet/architecture.html)
- [Spring Security: OAuth 2.0 Resource Server JWT](https://docs.spring.io/spring-security/reference/servlet/oauth2/resource-server/jwt.html)
- [Spring Security: Password Storage](https://docs.spring.io/spring-security/reference/features/authentication/password-storage.html)
- [RFC 7519: JSON Web Token (JWT)](https://datatracker.ietf.org/doc/html/rfc7519)
- [RFC 6238: TOTP (Time-Based One-Time Password)](https://datatracker.ietf.org/doc/html/rfc6238)
- [RFC 9457: Problem Details for HTTP APIs](https://datatracker.ietf.org/doc/html/rfc9457)
- [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)

## Checkpoint capstone

Terapkan modul ini ke [Capstone Mini Core Banking Milestone M2](../../capstone-core-banking/README.md):

- [x] `SecurityFilterChain` stateless dengan kebijakan fail-closed dan respons `401 ProblemDetail` (RFC 9457) menggantikan placeholder `X-User-Id` dari Milestone M1.
- [x] Penerbitan & verifikasi JWT stateless (TTL 15 menit) dengan `java.time.Clock` terinjeksi serta ekstraksi klaim `sub`, `role`, dan `branchCode` dari `@AuthenticationPrincipal Jwt`.
- [x] Rotasi refresh token berbasis `familyId` dengan deteksi pemakaian ulang (*reuse detection*) yang mencabut seluruh keluarga token.
- [x] Kesiapan konfigurasi OAuth 2.0 Resource Server (`issuer-uri` / `jwk-set-uri`) untuk validasi token Keycloak OIDC beserta MFA TOTP pada akun teller dan supervisor.

---

← [25 · Data access 3: transaksi, concurrency & idempotency](../../bagian-2-fondasi-framework/25-data-access-transaksi-concurrency-dan-idempotency/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) · [27 · Authorization](../27-authorization/README.md) →
