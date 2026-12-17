# Modul 27 · Authorization

> **Track:** Spring Boot (Java) · **Bagian III:** Production-ready · **Level:** Menengah · **Estimasi:** ±5 jam
>
> **Prasyarat:** [Modul 26 · Authentication](../26-authentication/README.md)

Di Modul 26, sistem core banking **Bank Kenari (PT Bank Kenari Nusantara)** sudah memastikan siapa pemanggil API melalui token [JWT](../../../05-lampiran/glosarium.md#jwt) yang diverifikasi secara kriptografis. Namun, mengetahui identitas pemanggil saja belum cukup untuk melindungi dana nasabah. Seorang teller di cabang Jakarta (`901`) yang sudah login sah tetap tidak boleh mengubah parameter limit produk tabungan, menyetujui transfer bernilai besar yang ia ajukan sendiri, atau mengintip dan menyetujui antrean transaksi milik cabang Makassar (`902`).

Modul ini membahas **authorization** (otorisasi) pada Spring Boot 4.2.0 dan Java 25 menggunakan Spring Security. Anda akan merancang pertahanan berlapis dari tingkat URL pada `SecurityFilterChain`, otorisasi tingkat method dengan `@EnableMethodSecurity` dan `@PreAuthorize`, pemodelan [RBAC](../../../05-lampiran/glosarium.md#rbac) dan [ABAC](../../../05-lampiran/glosarium.md#abac) termasuk pola `PermissionEvaluator`, hingga implementasi aturan kontrol ganda **maker-checker** (`BR-29` dan `BR-30`), isolasi lingkup data antar-cabang, dan kedaluwarsa transaksi pada akhir hari (End of Day / EOD).

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Mengonfigurasi pembatasan akses tingkat URL pada `SecurityFilterChain` dengan prinsip fail-closed (`anyRequest().authenticated()`) serta memetakan klaim `role` dari JWT menjadi `GrantedAuthority` berprefiks `ROLE_`.
2. Menerapkan otorisasi tingkat method menggunakan `@EnableMethodSecurity`, `@PreAuthorize`, ekspresi SpEL, dan `PermissionEvaluator` untuk menggabungkan aturan berbasis peran ([RBAC](../../../05-lampiran/glosarium.md#rbac)) dan atribut domain ([ABAC](../../../05-lampiran/glosarium.md#abac)).
3. Mengimplementasikan alur kontrol ganda **maker-checker** (`BR-29` dan `BR-30`) yang membaca identitas aktor langsung dari `@AuthenticationPrincipal Jwt`, menolak self-approval (`makerSub == checkerSub`), serta membedakan penempatan hold saldo antara transaksi debit dan setoran kredit.
4. Menegakkan otorisasi lingkup data (data-level authorization) antar-cabang (`901` vs `902`) guna mencegah serangan [IDOR](../../../05-lampiran/glosarium.md#idor) sekaligus mengakomodasi peran `AUDITOR` lintas cabang secara read-only.
5. Menulis pengujian integrasi otorisasi berbasis `MockMvc` dan JWT bertanda tangan HMAC-SHA256 untuk memverifikasi status `401 Unauthorized`, `403 Forbidden` berformat [Problem Details](../../../05-lampiran/glosarium.md#problem-details), dan skenario maker-checker dengan `Clock` deterministik.

## Konsep

### Masalah yang diselesaikan

Ketika aplikasi sudah melewati tahap autentikasi, banyak tim pemula menganggap keamanan sudah selesai hanya dengan menambahkan `authenticated()` pada semua endpoint. Di sistem perbankan seperti **Bank Kenari (PT Bank Kenari Nusantara)**, pendekatan tersebut menyisakan empat celah kritis yang langsung berdampak pada integritas keuangan dan kepatuhan regulasi:

1. **Eskalasi hak akses vertikal (vertical privilege escalation).** Tanpa pemisahan otorisasi per peran, setiap pegawai yang memiliki token JWT valid—termasuk `TELLER` atau `CS`—dapat memanggil endpoint sensitif seperti `PUT /api/v1/products/TAB-KENARI` untuk menaikkan limit harian produk tabungan. Endpoint administratif dan perubahan parameter produk wajib dibatasi hanya untuk `BACK_OFFICE`.
2. **Penipuan internal oleh satu aktor (single-actor fraud).** Jika satu orang bisa membuat pengajuan transfer bernilai besar lalu menyetujuinya sendiri, kontrol internal lumpuh. Kasus klasik terjadi ketika developer hanya menyembunyikan tombol "Approve" di frontend atau membaca `makerId` dan `checkerId` dari payload JSON. Pelaku yang mengirim request langsung lewat `curl` atau Postman bisa menyamar sebagai penyetuju lain dan meloloskan transaksi fiktif.
3. **Pelanggaran batas cabang dan IDOR (horizontal privilege escalation).** Bank Kenari memiliki beberapa kantor cabang, seperti cabang `901` (Jakarta) dan cabang `902` (Makassar). Seorang `SUPERVISOR` dari cabang `902` memiliki role yang sama dengan supervisor di cabang `901`, tetapi ia **tidak boleh** menyetujui atau memodifikasi pengajuan transaksi milik nasabah cabang `901`. Mengecek role saja tanpa memeriksa atribut `branch` pada objek domain membuka celah [IDOR](../../../05-lampiran/glosarium.md#idor).
4. **Ketidakonsistenan hold dana dan pengajuan menggantung.** Pada transaksi debit bernilai besar (`TRANSFER_DEBIT > Rp25.000.000`), saldo nasabah harus langsung ditahan (hold) agar tidak dipakai dua kali sebelum supervisor menyetujui. Sebaliknya, pada setoran tunai (`DEPOSIT > Rp100.000.000`), dana belum boleh masuk ke saldo tersedia sebelum disetujui dan tidak boleh memasang hold negatif pada rekening. Selain itu, pengajuan yang tidak diputuskan hingga tutup hari (EOD) tidak boleh disetujui keesokan harinya dengan kondisi saldo atau kurs yang sudah berubah.

Keempat masalah ini menuntut arsitektur otorisasi yang mengevaluasi **siapa** pemanggilnya (role dan identitas `sub`), **apa** operasinya, dan **objek mana** yang disentuh (cabang, pembuat awal, status, dan tanggal bisnis).

### Lapisan otorisasi Spring Security: FilterChain vs Method Security

Dalam arsitektur Spring Security, otorisasi bekerja mengikuti prinsip [defense in depth](../../../05-lampiran/glosarium.md#defense-in-depth) di dua lapisan utama: lapisan filter HTTP (`SecurityFilterChain`) dan lapisan pemanggilan method (`MethodSecurity`). Memahami perbedaan posisi eksekusi keduanya membantu Anda menempatkan aturan di tempat yang paling tepat.

Pada lapisan pertama, request HTTP masuk ke rantai servlet filter sebelum menyentuh `DispatcherServlet` atau controller. Setelah `BearerTokenAuthenticationFilter` memverifikasi signature dan masa berlaku JWT melalui `JwtDecoder`, `JwtAuthenticationConverter` mengubah klaim JWT menjadi `Authentication` berisi daftar `GrantedAuthority`. Selanjutnya, `AuthorizationFilter` mengevaluasi aturan pada `authorizeHttpRequests(...)`.

Di `bank-authz`, `SecurityConfig` mengonfigurasi aplikasi sebagai OAuth 2.0 Resource Server yang [stateless](../../../05-lampiran/glosarium.md#stateless):

```java
// File: bank-authz/src/main/java/com/example/belajar/authz/SecurityConfig.java
@Configuration
@EnableMethodSecurity
public class SecurityConfig {

    @Bean
    SecurityFilterChain securityFilterChain(HttpSecurity http, JwtAuthenticationConverter converter) throws Exception {
        return http
                .csrf(AbstractHttpConfigurer::disable)
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth.anyRequest().authenticated())
                .oauth2ResourceServer(oauth2 -> oauth2.jwt(jwt -> jwt.jwtAuthenticationConverter(converter)))
                .build();
    }
```

Perhatikan tiga keputusan desain pada konfigurasi di atas:

- **Default fail-closed dengan `anyRequest().authenticated()`.** Semua endpoint tanpa pengecualian wajib membawa token JWT yang sah. Tidak ada endpoint yang secara tidak sengaja terbuka karena lupa didaftarkan di matcher URL.
- **Konversi klaim `role` menjadi authority `ROLE_<NAMA>`.** Spring Security membedakan antara *authority* mentah dan *role*. Ekspresi `hasRole('BACK_OFFICE')` secara otomatis menambahkan prefiks `ROLE_` di belakang layar, sehingga mencari authority bernama `ROLE_BACK_OFFICE`. Jika token JWT membawa klaim `"role": "BACK_OFFICE"`, `JwtAuthenticationConverter` harus menambahkan prefiks `"ROLE_"` secara eksplisit; tanpa prefiks ini, `hasRole('BACK_OFFICE')` akan selalu mengembalikan `false` dan menolak request dengan `403 Forbidden`.
- **CSRF dimatikan secara sadar.** Karena API ini bersifat stateless dan hanya menerima Bearer token pada header `Authorization` (bukan cookie sesi browser), serangan Cross-Site Request Forgery tidak berlaku.

Lapisan kedua adalah **Method Security** yang diaktifkan melalui anotasi `@EnableMethodSecurity` pada kelas `@Configuration` (di Spring Security 6+ dan Spring Boot 4, `@EnableMethodSecurity` menggantikan `@EnableGlobalMethodSecurity` yang sudah deprecated, dan secara default mengaktifkan `prePostEnabled = true`). Dengan `@EnableMethodSecurity`, Spring AOP membungkus bean controller atau service dengan proxy yang mencegat pemanggilan method beranotasi `@PreAuthorize`, `@PostAuthorize`, `@Secured`, atau `@RolesAllowed`.

Mengapa kita tetap membutuhkan Method Security jika sudah ada `authorizeHttpRequests` di `SecurityFilterChain`? Ada tiga alasan praktis:

| Aspek | URL-level (`authorizeHttpRequests`) | Method-level (`@PreAuthorize`) |
|---|---|---|
| Titik eksekusi | Di `AuthorizationFilter`, sebelum `DispatcherServlet` dan binding parameter | Di AOP proxy, tepat sebelum atau sesudah method dijalankan |
| Akses ke argumen domain | Hanya melihat HTTP method, path, header, dan `Authentication` | Dapat mengakses parameter method (`#code`, `#id`), return value (`returnObject`), dan Spring bean (`@guard`) |
| Perlindungan pemanggilan internal | Hanya melindungi request HTTP masuk | Melindungi method service meskipun dipanggil dari scheduler, consumer Kafka, atau controller lain |
| Risiko salah konfigurasi | Rentan path mismatch (misalnya trailing slash atau path traversal jika aturan tidak konsisten) | Menempel langsung pada kontrak method bisnis sehingga sulit terlewat saat refactor routing |

Trade-off dari kombinasi keduanya cukup jelas: aturan kasar berbasis pola URL (seperti membuka `/actuator/health` untuk probe Kubernetes atau membatasi seluruh grup `/api/v1/admin/**` untuk `SYSADMIN`) paling bersih ditaruh di `SecurityFilterChain` agar request yang tidak berhak langsung ditolak sebelum parsing JSON terjadi. Sebaliknya, aturan yang bergantung pada peran spesifik per operasi atau atribut objek domain diletakkan di `@PreAuthorize` dan domain service.

### RBAC, ABAC, dan SpEL / PermissionEvaluator

Model otorisasi paling umum di aplikasi enterprise adalah **Role-Based Access Control ([RBAC](../../../05-lampiran/glosarium.md#rbac))**, di mana hak akses dikelompokkan ke dalam peran seperti `TELLER`, `CS`, `SUPERVISOR`, `BACK_OFFICE`, dan `AUDITOR`. RBAC sangat mudah diaudit karena auditor cukup memeriksa matriks peran-ke-izin. Namun, RBAC murni memiliki batas yang cepat terasa di sistem perbankan: RBAC hanya menjawab *"apakah role ini boleh menyetujui transaksi?"*, bukan *"apakah supervisor ini boleh menyetujui transaksi milik cabang 901 yang dibuat oleh dirinya sendiri?"*.

Untuk menjawab pertanyaan kedua, kita memadukan RBAC dengan **Attribute-Based Access Control ([ABAC](../../../05-lampiran/glosarium.md#abac))**. Keputusan ABAC mengevaluasi atribut dari tiga sisi:

1. **Atribut subjek (aktor):** `sub` (identitas unik pengguna), `role`, dan `branch` yang diekstrak dari klaim JWT terverifikasi.
2. **Atribut resource (objek domain):** `branchCode`, `makerSub`, `status`, dan `businessDate` milik pengajuan transaksi (`ApprovalItem`).
3. **Atribut lingkungan/konteks:** tanggal bisnis berjalan (`LocalDate.now(clock)`), batas nominal (`DEPOSIT_THRESHOLD`, `TRANSFER_THRESHOLD`), dan tipe transaksi (`DEPOSIT` vs `TRANSFER_DEBIT`).

Di Spring Security, ada dua cara mengimplementasikan aturan ABAC bersama `@PreAuthorize`:

1. **Custom Spring Bean di SpEL:** Anda mendefinisikan bean bernama misalnya `branchGuard` dengan method `boolean sameBranch(String approvalId, Authentication auth)`, lalu memanggilnya di anotasi: `@PreAuthorize("hasRole('SUPERVISOR') and @branchGuard.sameBranch(#approvalId, authentication)")`. Keunggulannya adalah sintaks yang ringkas dan dapat langsung menyuntikkan repository atau service lain ke bean guard tersebut.
2. **Implementasi `PermissionEvaluator`:** Anda mengimplementasikan interface `org.springframework.security.access.PermissionEvaluator` dengan method `hasPermission(Authentication auth, Object targetDomainObject, Object permission)` dan `hasPermission(Authentication auth, Serializable targetId, String targetType, Object permission)`, lalu mendaftarkannya melalui `MethodSecurityExpressionHandler`. Di `@PreAuthorize`, ekspresinya menjadi `@PreAuthorize("hasPermission(#id, 'ApprovalItem', 'APPROVE')")`.

Keduanya memiliki trade-off penting yang perlu Anda pertimbangkan sebelum memilih:

- **Ekspresi SpEL adalah string.** Kesalahan ketik pada nama parameter (`#id` vs `#approvalId`) atau nama method bean baru ketahuan saat runtime ketika endpoint dipanggil—kecuali Anda memiliki integration test yang menyentuh seluruh cabang `@PreAuthorize`.
- **Pesan error generik dari filter/AOP.** Jika `@PreAuthorize` mengembalikan `false`, Spring Security melempar `AuthorizationDeniedException` (subkelas `AccessDeniedException`) dengan pesan umum *"Access Denied"*. Di sistem perbankan, teller atau supervisor sering perlu tahu *mengapa* aksinya ditolak di audit log maupun UI: apakah karena rolenya bukan `SUPERVISOR`, karena ia mencoba menyetujui pengajuannya sendiri (`maker == checker`), atau karena cabang berbeda (`901` vs `902`).

Karena itulah `bank-authz` memakai pendekatan pragmatis: `@PreAuthorize("hasRole('BACK_OFFICE')")` dipakai di `AuthzController` untuk penjagaan RBAC yang statis dan tegas pada endpoint produk, sementara aturan ABAC multi-kondisi (maker vs checker, kecocokan cabang, tipe transaksi, dan kedaluwarsa EOD) ditegakkan secara eksplisit di dalam `ApprovalWorkflowService` dengan tipe domain yang kuat, pesan error spesifik, dan pengujian unit maupun integrasi yang deterministik.

### Kontrol ganda maker-checker (`BR-29` dan `BR-30`)

Pada spesifikasi capstone Bank Kenari, aturan bisnis **BR-29** dan **BR-30** mengatur kapan transaksi membutuhkan persetujuan dua orang (dual control / four-eyes principle) dan bagaimana validasinya dijalankan.

```mermaid
flowchart TD
    REQ["Request Transaksi atau Approval (JWT sub, role, branch)"] --> RB{"Role diizinkan?"}
    RB -->|"Tidak (mis. TELLER ubah produk)"| E403A["403 Forbidden (ProblemDetail)"]
    RB -->|"Ya"| MC{"Nominal melewati ambang BR-29?"}
    MC -->|"Di bawah atau sama dengan ambang"| POST1["Langsung POSTED"]
    MC -->|"DEPOSIT > 100 jt atau TRANSFER_DEBIT > 25 jt"| PEND["Simpan PENDING_APPROVAL"]
    PEND --> HOLD{"Tipe TRANSFER_DEBIT?"}
    HOLD -->|"Ya"| HYES["Pasang holdPlaced = true"]
    HOLD -->|"Tidak (DEPOSIT)"| HNO["Tanpa hold (holdPlaced = false)"]
    HYES --> CHK{"Checker SUPERVISOR, checker != maker, cabang sama, belum lewat EOD?"}
    HNO --> CHK
    CHK -->|"Tidak memenuhi"| E403B["403 Forbidden atau EXPIRED"]
    CHK -->|"Memenuhi semua"| APP["Lepas hold, validasi ulang, status POSTED"]
```

Mari kita bedah setiap detail aturan pada diagram alur di atas dan bagaimana `ApprovalWorkflowService` mewujudkannya:

1. **Ambang persetujuan (`BR-29`).** Tidak semua transaksi cabang harus menunggu supervisor karena antrean akan menumpuk dan memperlambat layanan nasabah. `ApprovalWorkflowService` menetapkan dua ambang eksplisit: `DEPOSIT_THRESHOLD = 100_000_000L` (Rp100.000.000) untuk setoran dan `TRANSFER_THRESHOLD = 25_000_000L` (Rp25.000.000) untuk transfer debit. Nominal yang berada di bawah atau tepat sama dengan ambang langsung berstatus `POSTED`.
2. **Hanya `TELLER` dan `SUPERVISOR` yang boleh mengajukan transaksi cabang.** Peran lain seperti `BACK_OFFICE` atau `CS` yang mencoba memanggil `submitTransaction` langsung ditolak dengan `SecurityException` (yang dipetakan menjadi `403 Forbidden`). Catatan menarik: seorang `SUPERVISOR` *boleh* bertindak sebagai maker untuk mengajukan transaksi cabang, tetapi begitu ia menjadi maker atas item tersebut, ia tetap dilarang menjadi checker bagi item yang sama.
3. **Pemisahan hold debit vs setoran kredit (`BR-30`).** Ketika `TRANSFER_DEBIT` melewati Rp25.000.000, `holdPlaced` bernilai `true`. Mengapa? Karena dana keluar harus segera dikunci dari *available balance* nasabah agar tidak ditarik lagi melalui ATM atau transfer lain selama menunggu persetujuan supervisor. Sebaliknya, pada `DEPOSIT` di atas Rp100.000.000, `holdPlaced` wajib `false`! Memasang hold pada transaksi kredit adalah bug klasik yang justru mengunci saldo nasabah yang sudah ada saat ia hendak menyetor uang.
4. **Identitas aktor selalu dari JWT terverifikasi.** Pada `AuthzController`, nilai `sub`, `role`, dan `branch` diambil dari `@AuthenticationPrincipal Jwt jwt` (`jwt.getSubject()`, `jwt.getClaimAsString("role")`, `jwt.getClaimAsString("branch")`). Aplikasi sama sekali tidak membaca header seperti `X-Actor-Role` atau field `makerId`/`checkerId` dari body JSON.
5. **Validasi saat approval (`approve`).** Ketika supervisor menekan tombol setuju, service memeriksa empat syarat berurutan:
   - Pengajuan harus ada di store.
   - Aktor penyetuju wajib memiliki role `SUPERVISOR`.
   - `item.makerSub().equals(checkerSub)` harus bernilai `false` (menolak self-approval).
   - `item.branchCode().equals(checkerBranch)` harus bernilai `true` (menolak lintas cabang).
   - Tanggal saat ini (`LocalDate.now(clock)`) tidak boleh melewati `item.businessDate()`. Jika sudah melewati EOD (`today.isAfter(item.businessDate())`), status item diperbarui menjadi `EXPIRED`, `holdPlaced` dilepas (`false`), dan eksekusi melempar `IllegalStateException`.
6. **Re-validasi penuh di production.** Pada implementasi capstone penuh (Milestone M2), saat checker menyetujui transaksi `PENDING_APPROVAL`, sistem tidak boleh berasumsi saldo dan status rekening masih sama seperti saat maker mengajukan. Rekening bisa saja sudah diblokir (`FROZEN`/`CLOSED`), limit harian sudah terpakai oleh channel ATM, atau terjadi perubahan parameter produk di tengah hari. Validasi ulang saldo, limit, dan status rekening wajib dijalankan ulang di dalam satu transaksi database bersama pelepasan hold dan posting jurnal.

### Isolasi lingkup data cabang dan pencegahan IDOR

Otorisasi berbasis peran sering kali gagal bukan pada endpoint administratif, melainkan pada endpoint operasional yang menerima ID resource seperti `/api/v1/approvals/{id}/approve` atau `/api/v1/accounts/{accountNumber}`. Jika endpoint hanya memeriksa `@PreAuthorize("hasRole('SUPERVISOR')")`, maka siapa pun yang berstatus supervisor—termasuk supervisor dari cabang `902`—dapat menebak atau menyalin UUID pengajuan dari cabang `901` lalu menyetujuinya. Inilah kerentanan **Insecure Direct Object Reference ([IDOR](../../../05-lampiran/glosarium.md#idor))**, yang menempati peringkat teratas dalam OWASP API Security Top 10 (Broken Object Level Authorization / BOLA).

Pencegahan IDOR di Bank Kenari dilakukan melalui **data-level scope**:

- **Pada operasi tulis/approval:** `ApprovalWorkflowService.approve(...)` membandingkan `item.branchCode()` dengan `checkerBranch` yang berasal dari klaim `branch` pada JWT penyetuju. Jika berbeda (`"901"` vs `"902"`), akses langsung ditolak `403 Forbidden`.
- **Pada operasi baca/antrean (query scoping):** Di aplikasi production yang terhubung ke PostgreSQL, daftar antrean approval (`GET /api/v1/approvals`) wajib menyaring query SQL dengan `WHERE branch_code = :actorBranch` secara otomatis di lapisan service/repository. Filter cabang tidak boleh dikirim sebagai query parameter `?branch=901` yang bisa diubah oleh client.
- **Pengecualian terukur untuk `AUDITOR` dan `BACK_OFFICE` pusat:** Peran `AUDITOR` memerlukan akses baca lintas seluruh cabang untuk kebutuhan audit jurnal dan General Ledger, namun tetap **read-only** (tidak boleh menulis atau menyetujui transaksi). Pola ini terlihat pada `BranchScopeEvaluator` di Latihan 3, di mana `AUDITOR` diizinkan mengakses data cabang mana pun sementara peran operasional tetap terkunci pada `actorBranch.equals(targetBranch)`.

> [!NOTE]
> **Trade-off `403 Forbidden` vs `404 Not Found` pada kasus IDOR:** Untuk endpoint internal pegawai bank seperti `bank-authz`, mengembalikan `403 Forbidden` membantu tim operasional dan audit log membedakan antara typo ID (`404`) dengan percobaan akses lintas cabang (`403`). Sebaliknya, pada API publik yang menghadap nasabah eksternal, banyak tim memilih mengembalikan `404 Not Found` untuk resource milik nasabah lain agar penyerang tidak dapat melakukan enumerasi apakah sebuah ID atau nomor rekening eksis di sistem.

### Respons error otorisasi berformat Problem Details

Spring Boot 4 mendukung standar **RFC 9457 ([Problem Details](../../../05-lampiran/glosarium.md#problem-details))** secara bawaan melalui kelas `org.springframework.http.ProblemDetail`. Dalam konteks keamanan, membedakan respons error secara konsisten antara `401` dan `403` sangat penting bagi frontend maupun tim monitoring:

- **`401 Unauthorized`:** Pemanggil belum terautentikasi—header `Authorization` tidak ada, format Bearer salah, signature JWT tidak valid, atau token sudah kedaluwarsa (`exp`). Di `SecurityConfig`, `oauth2ResourceServer` menangani kegagalan ini di level filter sebelum mencapai controller.
- **`403 Forbidden`:** Pemanggil *sudah* terautentikasi (JWT sah), tetapi tidak memiliki izin untuk operasi atau resource tersebut—misalnya `TELLER` memanggil endpoint `BACK_OFFICE`, atau `SUPERVISOR` cabang `902` mencoba menyetujui item cabang `901`.

Pada `AuthzController`, penolakan domain yang melempar `SecurityException` ditangani oleh `@ExceptionHandler(SecurityException.class)` dan dikembalikan sebagai `ProblemDetail` dengan status `403 Forbidden` dan `title` `"Akses ditolak"`. Di aplikasi production yang lebih besar, Anda juga perlu memastikan `AccessDeniedHandler` pada `SecurityFilterChain` dan `@RestControllerAdvice` untuk `AuthorizationDeniedException` (dari `@PreAuthorize`) menghasilkan struktur `ProblemDetail` yang seragam tanpa membocorkan stack trace atau detail internal kelas Java ke client.

## Praktik

Project contoh lengkap untuk modul ini berada di folder [`kode/bank-authz/`](kode/bank-authz/pom.xml) dan menggunakan Spring Boot `4.2.0` serta Java `25`. Mari kita telusuri setiap file utama secara bertahap agar Anda melihat bagaimana konsep di atas tersusun menjadi kode yang teruji.

### Langkah 1 · Meninjau struktur project dan dependensi

Buka `kode/bank-authz/pom.xml` untuk melihat starter apa saja yang dibutuhkan. Selain `spring-boot-starter-webmvc` dan `spring-boot-starter-validation`, otorisasi berbasis JWT Resource Server mengandalkan `spring-boot-starter-security` dan `spring-boot-starter-oauth2-resource-server`:

```xml
<!-- File: bank-authz/pom.xml -->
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
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-webmvc-test</artifactId>
            <scope>test</scope>
        </dependency>
        <dependency>
            <groupId>org.springframework.security</groupId>
            <artifactId>spring-security-test</artifactId>
            <scope>test</scope>
        </dependency>
    </dependencies>
```

Perhatikan bahwa di Spring Boot 4, starter web MVC bernama `spring-boot-starter-webmvc` (dan starter test-nya `spring-boot-starter-webmvc-test`), bukan lagi `spring-boot-starter-web`. Sementara itu, konfigurasi secret JWT diletakkan di `application.properties` dengan mekanisme environment variable fallback yang aman untuk pengembangan lokal:

```properties
# File: bank-authz/src/main/resources/application.properties
# Nilai default hanya untuk pengembangan lokal; di production wajib diisi via environment variable.
app.auth.jwt-secret=${APP_AUTH_JWT_SECRET:dev-only-bank-authz-jwt-secret-32b!}
```

Entry point aplikasi berada di `BankAuthzApplication.java` dengan anotasi standar `@SpringBootApplication`.

### Langkah 2 · Mengonfigurasi `SecurityFilterChain`, `JwtDecoder`, dan konversi role

Buka `SecurityConfig.java`. Kelas ini memasang `@EnableMethodSecurity` agar anotasi `@PreAuthorize` aktif di seluruh bean Spring, lalu mendefinisikan tiga bean penting: `SecurityFilterChain`, `JwtDecoder`, dan `JwtAuthenticationConverter`.

```java
// File: bank-authz/src/main/java/com/example/belajar/authz/SecurityConfig.java
package com.example.belajar.authz;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.web.SecurityFilterChain;

import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.util.List;

@Configuration
@EnableMethodSecurity
public class SecurityConfig {

    @Bean
    SecurityFilterChain securityFilterChain(HttpSecurity http, JwtAuthenticationConverter converter) throws Exception {
        return http
                .csrf(AbstractHttpConfigurer::disable)
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth.anyRequest().authenticated())
                .oauth2ResourceServer(oauth2 -> oauth2.jwt(jwt -> jwt.jwtAuthenticationConverter(converter)))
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

    @Bean
    JwtAuthenticationConverter jwtAuthenticationConverter() {
        JwtAuthenticationConverter converter = new JwtAuthenticationConverter();
        converter.setJwtGrantedAuthoritiesConverter(jwt -> {
            String role = jwt.getClaimAsString("role");
            return role == null ? List.of() : List.of(new SimpleGrantedAuthority("ROLE_" + role));
        });
        return converter;
    }
}
```

Perhatikan validasi panjang key pada `jwtDecoder`: untuk algoritma HMAC-SHA256 (`HS256`), key minimal harus berukuran 32 byte (256 bit). Jika konfigurasi kosong atau terlalu pendek, aplikasi langsung gagal saat startup (`fail-fast`) alih-alih berjalan dengan secret lemah. Di production bersama Keycloak atau Identity Provider lain, `JwtDecoder` biasanya dikonfigurasi menggunakan `jwk-set-uri` (asimetris RS256/ES256) alih-alih symmetric key `HS256`.

### Langkah 3 · Mengimplementasikan aturan maker-checker dan lingkup cabang

Buka `ApprovalWorkflowService.java`. Service ini menyimpan state pengajuan di `ConcurrentHashMap` (sebagai penyederhanaan in-memory dari tabel `approval_request` di database) dan menyuntikkan `java.time.Clock` agar logika EOD dapat diuji secara deterministik.

```java
// File: bank-authz/src/main/java/com/example/belajar/authz/ApprovalWorkflowService.java
package com.example.belajar.authz;

import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.LocalDate;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class ApprovalWorkflowService {
    public static final long DEPOSIT_THRESHOLD = 100_000_000L;
    public static final long TRANSFER_THRESHOLD = 25_000_000L;

    public enum TxType { DEPOSIT, TRANSFER_DEBIT }
    public enum Status { POSTED, PENDING_APPROVAL, EXPIRED }

    public record ApprovalItem(
            String id,
            TxType type,
            long amount,
            String branchCode,
            String makerSub,
            boolean holdPlaced,
            LocalDate businessDate,
            Status status,
            String checkerSub
    ) {}

    private final Clock clock;
    private final Map<String, ApprovalItem> store = new ConcurrentHashMap<>();
    private final Map<String, Long> productLimits = new ConcurrentHashMap<>(Map.of("TAB-KENARI", 50_000_000L));

    public ApprovalWorkflowService() {
        this(Clock.systemUTC());
    }

    public ApprovalWorkflowService(Clock clock) {
        this.clock = clock;
    }

    public long updateProductLimit(String actorRole, String productCode, long newLimit) {
        if (!"BACK_OFFICE".equals(actorRole)) {
            throw new SecurityException("Hanya BACK_OFFICE yang boleh mengubah parameter produk");
        }
        productLimits.put(productCode, newLimit);
        return newLimit;
    }

    public ApprovalItem submitTransaction(String makerSub, String makerRole, String branchCode, TxType type, long amount) {
        if (!"TELLER".equals(makerRole) && !"SUPERVISOR".equals(makerRole)) {
            throw new SecurityException("Role tidak berwenang mengajukan transaksi cabang");
        }
        boolean needsApproval = (type == TxType.DEPOSIT && amount > DEPOSIT_THRESHOLD)
                || (type == TxType.TRANSFER_DEBIT && amount > TRANSFER_THRESHOLD);
        String id = UUID.randomUUID().toString();
        boolean holdPlaced = needsApproval && type == TxType.TRANSFER_DEBIT;
        Status status = needsApproval ? Status.PENDING_APPROVAL : Status.POSTED;
        ApprovalItem item = new ApprovalItem(
                id, type, amount, branchCode, makerSub, holdPlaced, LocalDate.now(clock), status, null
        );
        store.put(id, item);
        return item;
    }

    public ApprovalItem approve(String id, String checkerSub, String checkerRole, String checkerBranch) {
        ApprovalItem item = store.get(id);
        if (item == null) {
            throw new IllegalArgumentException("Pengajuan approval tidak ditemukan");
        }
        if (!"SUPERVISOR".equals(checkerRole)) {
            throw new SecurityException("Hanya SUPERVISOR yang dapat menyetujui transaksi");
        }
        if (item.makerSub().equals(checkerSub)) {
            throw new SecurityException("Maker tidak boleh menyetujui pengajuannya sendiri");
        }
        if (!item.branchCode().equals(checkerBranch)) {
            throw new SecurityException("Supervisor berbeda cabang tidak diizinkan menyetujui");
        }
        LocalDate today = LocalDate.now(clock);
        if (today.isAfter(item.businessDate())) {
            ApprovalItem expired = new ApprovalItem(
                    item.id(), item.type(), item.amount(), item.branchCode(),
                    item.makerSub(), false, item.businessDate(), Status.EXPIRED, null
            );
            store.put(id, expired);
            throw new IllegalStateException("Pengajuan sudah kedaluwarsa melewati EOD");
        }
        ApprovalItem posted = new ApprovalItem(
                item.id(), item.type(), item.amount(), item.branchCode(),
                item.makerSub(), false, item.businessDate(), Status.POSTED, checkerSub
        );
        store.put(id, posted);
        return posted;
    }
}
```

Cermati bagaimana `ApprovalItem` menggunakan Java `record` yang immutable. Setiap transisi status (`PENDING_APPROVAL` -> `EXPIRED` atau `PENDING_APPROVAL` -> `POSTED`) membuat instance `ApprovalItem` baru dengan `holdPlaced` direset menjadi `false`, sehingga tidak ada mutasi parsial yang bisa meninggalkan hold tersangkut. Selain itu, constructor default `ApprovalWorkflowService()` memakai `Clock.systemUTC()` untuk runtime Spring, sementara constructor `ApprovalWorkflowService(Clock clock)` tersedia untuk pengujian unit.

### Langkah 4 · Mengekspos endpoint terproteksi dan Problem Details

Buka `AuthzController.java`. Controller ini menghubungkan HTTP request dengan `ApprovalWorkflowService` dan memastikan seluruh atribut keamanan dibaca dari `@AuthenticationPrincipal Jwt jwt`:

```java
// File: bank-authz/src/main/java/com/example/belajar/authz/AuthzController.java
package com.example.belajar.authz;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Positive;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/v1")
public class AuthzController {
    private final ApprovalWorkflowService workflow;

    public AuthzController(ApprovalWorkflowService workflow) {
        this.workflow = workflow;
    }

    public record ProductUpdateRequest(@Positive long dailyLimit) {}
    public record HighValueTxRequest(ApprovalWorkflowService.TxType type, @Positive long amount) {}

    // Role, sub, dan branch HANYA dibaca dari JWT terverifikasi — bukan dari header X-Actor-*.
    @PutMapping("/products/{code}")
    @PreAuthorize("hasRole('BACK_OFFICE')")
    public Map<String, Object> updateProduct(
            @PathVariable String code,
            @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody ProductUpdateRequest body
    ) {
        String role = jwt.getClaimAsString("role");
        long updated = workflow.updateProductLimit(role, code, body.dailyLimit());
        return Map.of("productCode", code, "dailyLimit", updated);
    }

    @PostMapping("/transfers/high-value")
    public ApprovalWorkflowService.ApprovalItem submitHighValue(
            @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody HighValueTxRequest body
    ) {
        String sub = jwt.getSubject();
        String role = jwt.getClaimAsString("role");
        String branch = jwt.getClaimAsString("branch");
        return workflow.submitTransaction(sub, role, branch, body.type(), body.amount());
    }

    @PostMapping("/approvals/{id}/approve")
    public ApprovalWorkflowService.ApprovalItem approve(
            @PathVariable String id,
            @AuthenticationPrincipal Jwt jwt
    ) {
        String sub = jwt.getSubject();
        String role = jwt.getClaimAsString("role");
        String branch = jwt.getClaimAsString("branch");
        return workflow.approve(id, sub, role, branch);
    }

    @ExceptionHandler(SecurityException.class)
    @ResponseStatus(HttpStatus.FORBIDDEN)
    public ProblemDetail handleForbidden(SecurityException ex) {
        ProblemDetail pd = ProblemDetail.forStatusAndDetail(HttpStatus.FORBIDDEN, ex.getMessage());
        pd.setTitle("Akses ditolak");
        return pd;
    }
}
```

Perhatikan bagaimana `updateProduct` menerapkan defense in depth: `@PreAuthorize("hasRole('BACK_OFFICE')")` sudah memblokir role selain `BACK_OFFICE` sebelum method controller dieksekusi, dan di dalam `ApprovalWorkflowService.updateProductLimit`, pengecekan `"BACK_OFFICE".equals(actorRole)` tetap dipertahankan sebagai pengaman lapis kedua bila service dipanggil dari luar controller.

### Langkah 5 · Menulis test integrasi otorisasi dengan `MockMvc` dan JWT bertanda tangan

Buka `BankAuthzApplicationTests.java`. Test suite ini tidak mem-mock `SecurityFilterChain`, melainkan benar-benar menandatangani token JWT menggunakan `MACSigner` (Nimbus JOSE+JWT) dan mengirimkannya lewat header `Authorization: Bearer ...` ke `MockMvc`:

```java
// File: bank-authz/src/test/java/com/example/belajar/authz/BankAuthzApplicationTests.java
    @Test
    void unauthenticatedDitolak401DanHeaderPalsuDiabaikan() throws Exception {
        mockMvc.perform(put("/api/v1/products/TAB-KENARI")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"dailyLimit\":75000000}"))
                .andExpect(status().isUnauthorized());

        // Teller mengirim header palsu X-Actor-Role=BACK_OFFICE -> tetap 403!
        mockMvc.perform(put("/api/v1/products/TAB-KENARI")
                        .header(HttpHeaders.AUTHORIZATION, bearer("teller-1", "TELLER", "901"))
                        .header("X-Actor-Role", "BACK_OFFICE")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"dailyLimit\":75000000}"))
                .andExpect(status().isForbidden());
    }
```

Empat skenario kritis yang diuji dalam `BankAuthzApplicationTests`:
1. `unauthenticatedDitolak401DanHeaderPalsuDiabaikan`: request tanpa token ditolak `401`, dan header palsu `X-Actor-Role: BACK_OFFICE` yang dikirim oleh `TELLER` tetap ditolak `403`.
2. `tellerDitolakUbahProdukSementaraBackOfficeBerhasil`: memastikan RBAC pada `PUT /api/v1/products/TAB-KENARI`.
3. `makerCheckerDanIsolasiCabangDitegakkan`: `spv-901-a` mengajukan `TRANSFER_DEBIT` Rp30.000.000 (`PENDING_APPROVAL`, `holdPlaced: true`), lalu ditolak `403` saat `spv-901-a` mencoba menyetujui sendiri, ditolak `403` saat `spv-902-b` (beda cabang) mencoba menyetujui, dan baru berhasil `POSTED` saat `spv-901-b` (beda akun, cabang `901` yang sama) menyetujui.
4. `setoranKreditBesarTidakMemasangHold`: memastikan setoran `DEPOSIT` Rp150.000.000 berstatus `PENDING_APPROVAL` dengan `holdPlaced: false`.

### Menjalankan dan menguji

Jalankan test suite menggunakan Maven Wrapper di PowerShell dari folder `kode\bank-authz` atau langsung melalui skrip `uji.ps1` di folder `kode`:

```powershell
cd 02-spring-boot\bagian-3-production-ready\27-authorization\kode\bank-authz
.\mvnw.cmd test
```

Atau dari folder `kode`:

```powershell
pwsh -NoProfile -File .\uji.ps1
```

Hasil yang diharapkan:

```text
[INFO] -------------------------------------------------------
[INFO]  T E S T S
[INFO] -------------------------------------------------------
[INFO] Running com.example.belajar.authz.BankAuthzApplicationTests
...
[INFO] Tests run: 4, Failures: 0, Errors: 0, Skipped: 0, Time elapsed: 7.867 s -- in com.example.belajar.authz.BankAuthzApplicationTests
[INFO]
[INFO] Results:
[INFO]
[INFO] Tests run: 4, Failures: 0, Errors: 0, Skipped: 0
[INFO]
[INFO] ------------------------------------------------------------------------
[INFO] BUILD SUCCESS
[INFO] ------------------------------------------------------------------------
LULUS  Modul 27 Spring Boot (bank-authz)
```

## Konvensi & best practice production

Tim backend perbankan menerapkan konvensi ketat berikut agar aturan otorisasi tidak mudah bocor saat fitur bertambah:

1. **Default fail-closed di `SecurityFilterChain`.** Akhiri selalu konfigurasi `authorizeHttpRequests` dengan `.anyRequest().authenticated()` atau `.anyRequest().denyAll()` pada endpoint sensitif. Jangan pernah memakai `.anyRequest().permitAll()` lalu mengandalkan ingatan developer untuk menambahkan `@PreAuthorize` pada setiap controller baru.
2. **Terapkan [least privilege](../../../05-lampiran/glosarium.md#least-privilege) dan segregation of duties.** Di Bank Kenari, `SYSADMIN` mengelola user dan role di Keycloak, tetapi tidak punya akses ke endpoint transaksi nasabah. `TELLER` tidak bisa menyetujui transaksinya sendiri, dan `AUDITOR` hanya memiliki hak baca (`GET`) lintas cabang tanpa hak mutasi (`POST`/`PUT`/`DELETE`).
3. **Pisahkan mekanisme otorisasi transport dan domain.** Gunakan `authorizeHttpRequests` dan `@PreAuthorize` untuk pemeriksaan peran statis, lalu letakkan aturan berbasis relasi data (`maker != checker`, `branchCode` cocok, status transaksi, tanggal bisnis) di domain service atau `PermissionEvaluator` yang mudah diuji tanpa HTTP server.
4. **Re-validasi seluruh invariant saat checker menyetujui.** Jeda antara pengajuan maker dan persetujuan checker bisa berlangsung beberapa menit hingga berjam-jam. Saat checker menekan tombol approve, jalankan ulang pemeriksaan saldo tersedia, status rekening (aktif/terblokir), dan limit harian di dalam transaksi database yang mengunci baris rekening (`PESSIMISTIC_WRITE` / urutan lock deterministik).
5. **Audit trail wajib mencatat aktor, cabang, dan alasan.** Setiap keputusan persetujuan maupun penolakan—termasuk percobaan akses `403` pada endpoint sensitif—harus dicatat di tabel audit log yang tidak bisa diubah (append-only). Sebagai catatan keamanan penting: jika audit log memakai hash chain di database, hash chain saja tidak cukup melawan penyerang yang memiliki akses tulis ke database (karena ia dapat menulis ulang seluruh rantai atau memangkas ekornya); di production, simpan checkpoint anchor bertanda tangan di penyimpanan eksternal yang bersifat Write-Once-Read-Many (WORM).

> [!IMPORTANT]
> **Di production:** Aktifkan `@EnableMethodSecurity` pada kelas konfigurasi keamanan, ambil seluruh atribut aktor (`sub`, `role`, `branch`) secara eksklusif dari klaim JWT yang sudah diverifikasi `JwtDecoder`, dan selalu lakukan validasi saldo, limit, serta status rekening ulang pada saat checker menyetujui transaksi—bukan hanya saat maker mengajukan.

## Kesalahan umum (anti-pattern)

Berikut empat kesalahan otorisasi yang paling sering muncul saat review kode di sistem perbankan dan transaksi keuangan:

### 1. Mempercayai header `X-Actor-*` atau `checkerId` dari JSON body

```java
// File: Contoh anti-pattern (salah)
@PostMapping("/approvals/{id}/approve")
public ApprovalItem approve(
        @PathVariable String id,
        @RequestHeader("X-Actor-Sub") String checkerSub,
        @RequestHeader("X-Actor-Role") String checkerRole,
        @RequestHeader("X-Actor-Branch") String checkerBranch
) {
    return workflow.approve(id, checkerSub, checkerRole, checkerBranch);
}
```

Akibatnya: header HTTP maupun body JSON dapat dimanipulasi bebas oleh client. Seorang `TELLER` di cabang `901` yang baru saja mengajukan transfer besar tinggal mengirim header `X-Actor-Sub: spv-901-b` dan `X-Actor-Role: SUPERVISOR` untuk menyetujui transaksinya sendiri tanpa diketahui siapa pelaku aslinya.

```java
// File: bank-authz/src/main/java/com/example/belajar/authz/AuthzController.java (benar)
    @PostMapping("/approvals/{id}/approve")
    public ApprovalWorkflowService.ApprovalItem approve(
            @PathVariable String id,
            @AuthenticationPrincipal Jwt jwt
    ) {
        String sub = jwt.getSubject();
        String role = jwt.getClaimAsString("role");
        String branch = jwt.getClaimAsString("branch");
        return workflow.approve(id, sub, role, branch);
    }
```

> [!WARNING]
> **Jebakan:** Membaca ID maker, role, atau kode cabang dari header kustom (`X-Actor-*`) atau JSON request body membuat seluruh aturan maker-checker runtuh seketika. Selalu ambil identitas dan atribut aktor dari `@AuthenticationPrincipal Jwt` yang sudah diverifikasi tanda tangan digitalnya oleh `JwtDecoder`.

### 2. Mengecek role saja tanpa memeriksa `makerSub` vs `checkerSub` dan kesamaan cabang

```java
// File: Contoh anti-pattern (salah)
public ApprovalItem approve(String id, String checkerSub, String checkerRole, String checkerBranch) {
    ApprovalItem item = store.get(id);
    if (!"SUPERVISOR".equals(checkerRole)) {
        throw new SecurityException("Hanya SUPERVISOR yang dapat menyetujui");
    }
    // Lupa memeriksa item.makerSub().equals(checkerSub) dan item.branchCode().equals(checkerBranch)!
    return postTransaction(item, checkerSub);
}
```

Akibatnya: dua celah terbuka sekaligus. Pertama, seorang `SUPERVISOR` bisa mengajukan transaksi bernilai besar lalu menyetujui pengajuannya sendiri (self-approval). Kedua, `SUPERVISOR` dari cabang `902` bisa menyetujui pengajuan milik cabang `901`, melanggar batas otoritas cabang dan memicu temuan audit kepatuhan.

```java
// File: bank-authz/src/main/java/com/example/belajar/authz/ApprovalWorkflowService.java (benar)
        if (!"SUPERVISOR".equals(checkerRole)) {
            throw new SecurityException("Hanya SUPERVISOR yang dapat menyetujui transaksi");
        }
        if (item.makerSub().equals(checkerSub)) {
            throw new SecurityException("Maker tidak boleh menyetujui pengajuannya sendiri");
        }
        if (!item.branchCode().equals(checkerBranch)) {
            throw new SecurityException("Supervisor berbeda cabang tidak diizinkan menyetujui");
        }
```

### 3. Memasang hold saldo pada setoran kredit (`DEPOSIT`)

```java
// File: Contoh anti-pattern (salah)
boolean needsApproval = (type == TxType.DEPOSIT && amount > DEPOSIT_THRESHOLD)
        || (type == TxType.TRANSFER_DEBIT && amount > TRANSFER_THRESHOLD);
boolean holdPlaced = needsApproval; // Salah: DEPOSIT ikut dipasang hold!
```

Akibatnya: ketika nasabah menyetor tunai Rp150.000.000, sistem justru menahan saldo nasabah yang sudah ada sebesar Rp150.000.000 atau menolak setoran karena saldo dianggap tidak cukup untuk di-hold. Sesuai aturan `BR-30`, hanya transaksi keluar (`TRANSFER_DEBIT`) yang memasang hold saldo sementara menunggu approval.

```java
// File: bank-authz/src/main/java/com/example/belajar/authz/ApprovalWorkflowService.java (benar)
        boolean needsApproval = (type == TxType.DEPOSIT && amount > DEPOSIT_THRESHOLD)
                || (type == TxType.TRANSFER_DEBIT && amount > TRANSFER_THRESHOLD);
        String id = UUID.randomUUID().toString();
        boolean holdPlaced = needsApproval && type == TxType.TRANSFER_DEBIT;
        Status status = needsApproval ? Status.PENDING_APPROVAL : Status.POSTED;
```

### 4. Memakai `LocalDate.now()` langsung tanpa `Clock` dan membiarkan prefiks `ROLE_` tidak sinkron

```java
// File: Contoh anti-pattern (salah)
// 1) Di SecurityConfig:
converter.setJwtGrantedAuthoritiesConverter(jwt -> {
    String role = jwt.getClaimAsString("role");
    return role == null ? List.of() : List.of(new SimpleGrantedAuthority(role)); // Tanpa "ROLE_"
});

// 2) Di ApprovalWorkflowService:
LocalDate today = LocalDate.now(); // Bergantung pada jam sistem OS
if (today.isAfter(item.businessDate())) { ... }
```

Akibatnya: tanpa prefiks `"ROLE_"`, ekspresi `@PreAuthorize("hasRole('BACK_OFFICE')")` akan selalu gagal dengan `403 Forbidden` meskipun token JWT berisi `"role": "BACK_OFFICE"`. Sementara itu, pemanggilan `LocalDate.now()` tanpa abstraksi `Clock` membuat skenario kedaluwarsa EOD mustahil diuji secara deterministik di unit test tanpa mengubah jam sistem operasi.

```java
// File: bank-authz/src/main/java/com/example/belajar/authz/SecurityConfig.java & ApprovalWorkflowService.java (benar)
// 1) Tambahkan prefiks "ROLE_" saat memetakan klaim role JWT:
return role == null ? List.of() : List.of(new SimpleGrantedAuthority("ROLE_" + role));

// 2) Suntikkan Clock untuk pengecekan businessDate yang deterministik:
LocalDate today = LocalDate.now(clock);
if (today.isAfter(item.businessDate())) { ... }
```

> [!CAUTION]
> **Keamanan:** Mematikan proteksi endpoint saat debugging (misalnya mengubah `.anyRequest().authenticated()` menjadi `.anyRequest().permitAll()` atau menonaktifkan `@EnableMethodSecurity`) lalu lupa mengembalikannya sebelum merge ke branch utama adalah insiden yang sering terjadi. Selalu sertakan negative test (`401` tanpa token dan `403` untuk role yang tidak berhak) di CI pipeline agar regresi konfigurasi langsung menggagalkan build.

## Di dunia nyata

Pada operasional **Bank Kenari (PT Bank Kenari Nusantara)** yang memiliki cabang Jakarta (`901`), Makassar (`902`), Jayapura (`903`), serta unit kantor pusat (`000`), otorisasi bukan sekadar fitur teknis, melainkan bagian dari kerangka manajemen risiko operasional perbankan.

Bayangkan skenario nyata di loket cabang Jakarta (`901`): seorang nasabah korporasi datang membawa setoran tunai Rp150.000.000. Teller `teller-901-1` memproses setoran tersebut melalui portal internal. Karena nominal melewati Rp100.000.000 (`BR-29`), sistem tidak langsung mengkreditkan dana ke saldo tersedia nasabah, melainkan menyimpannya sebagai `PENDING_APPROVAL` tanpa memasang hold (`holdPlaced = false`). Antrean ini hanya muncul di daftar tugas supervisor cabang `901`.

Ketika `spv-901-b` (supervisor cabang `901` yang berbeda akun dari pembuat) membuka detail pengajuan, melakukan verifikasi fisik slip setoran, lalu menekan tombol setuju, `ApprovalWorkflowService` memastikan empat hal sekaligus: pemanggil memiliki role `SUPERVISOR`, `sub` penyetuju berbeda dari `teller-901-1`, kode cabang pada token sama-sama `901`, dan hari bisnis belum melewati EOD. Jika `spv-902-b` dari cabang Makassar mencoba memanggil endpoint approval untuk ID transaksi tersebut, sistem menolaknya dengan `403 Forbidden` berformat Problem Details. Sementara itu, bila tidak ada supervisor yang menyetujui hingga proses tutup hari (EOD), pengajuan otomatis berubah menjadi `EXPIRED` dan tidak dapat diposting keesokan harinya.

## Latihan

Empat latihan berikut tersedia beserta implementasi solusinya di folder `solusi/latihan-1/` hingga `solusi/latihan-4/`. Jalankan masing-masing file solusi dengan `java -ea <NamaFile>.java` untuk memverifikasi asersi.

1. **[Dasar]** Buat kelas `RoleAccessMatrix` (`solusi/latihan-1/RoleAccessMatrix.java`) yang memetakan izin untuk `TELLER`, `CS`, `SUPERVISOR`, dan `BACK_OFFICE` secara fail-closed (`getOrDefault(..., Set.of())`) sehingga role yang tidak dikenal selalu menghasilkan `false`.
   - *Kriteria selesai:* `java -ea RoleAccessMatrix.java` mencetak `LULUS RoleAccessMatrix` tanpa error asersi, dengan `TELLER` ditolak untuk `PRODUCT_WRITE` dan role `GUEST` ditolak untuk `ACCOUNT_READ`.
2. **[Menengah]** Buat kelas `MakerCheckerGuard` (`solusi/latihan-2/MakerCheckerGuard.java`) yang mengevaluasi ambang `BR-29` dan `BR-30` untuk `DEPOSIT` (> Rp100.000.000, tanpa hold) dan `TRANSFER_DEBIT` (> Rp25.000.000, dengan hold), serta method `assertCanApprove(makerSub, checkerSub)` yang melempar `SecurityException` jika `makerSub` sama dengan `checkerSub` atau bernilai `null`.
   - *Kriteria selesai:* `java -ea MakerCheckerGuard.java` mencetak `LULUS MakerCheckerGuard` dan memastikan self-approval (`spv-901-a` menyetujui pengajuan `spv-901-a`) melempar `SecurityException`.
3. **[Menengah]** Buat kelas `BranchScopeEvaluator` (`solusi/latihan-3/BranchScopeEvaluator.java`) yang menegakkan isolasi lingkup data cabang (`901` vs `902`) sambil memberi pengecualian akses baca lintas cabang bagi peran `AUDITOR`.
   - *Kriteria selesai:* `java -ea BranchScopeEvaluator.java` mencetak `LULUS BranchScopeEvaluator`, di mana `SUPERVISOR` cabang `902` ditolak mengakses data cabang `901` sedangkan `AUDITOR` diizinkan.
4. **[Tantangan]** Buat kelas `ApprovalExpiryChecker` (`solusi/latihan-4/ApprovalExpiryChecker.java`) yang menandai status `PENDING_APPROVAL` menjadi `EXPIRED` apabila `currentDate` sudah melewati `businessDate` (EOD), namun mempertahankan status `POSTED` tanpa perubahan.
   - *Kriteria selesai:* `java -ea ApprovalExpiryChecker.java` mencetak `LULUS ApprovalExpiryChecker` untuk skenario hari yang sama (`PENDING_APPROVAL`), hari berikutnya (`EXPIRED`), dan transaksi yang sudah `POSTED`.

## Ringkasan

- **Pertahanan berlapis (`SecurityFilterChain` + `@EnableMethodSecurity`):** Gunakan `authorizeHttpRequests` dengan default fail-closed `.anyRequest().authenticated()` untuk pengamanan tingkat transport, dan `@PreAuthorize` untuk pengamanan tingkat method.
- **Mapping klaim JWT ke authority:** `JwtAuthenticationConverter` wajib menambahkan prefiks `"ROLE_"` pada klaim `role` agar ekspresi `hasRole('...')` bekerja sesuai konvensi Spring Security.
- **Gabungkan RBAC dan ABAC:** Role saja tidak cukup untuk sistem perbankan; aturan objek domain (`makerSub != checkerSub`, `branchCode` cocok, dan `businessDate`) harus dievaluasi secara eksplisit untuk mencegah [IDOR](../../../05-lampiran/glosarium.md#idor) dan penipuan internal.
- **Sumber identitas tunggal:** Selalu baca `sub`, `role`, dan `branch` dari `@AuthenticationPrincipal Jwt` yang sudah diverifikasi signature-nya, bukan dari header kustom `X-Actor-*` atau JSON body.
- **Aturan `BR-29` dan `BR-30`:** Hanya transaksi debit di atas ambang yang memasang hold saldo (`holdPlaced = true`), setoran kredit besar tidak memasang hold, dan pengajuan yang melewati EOD otomatis berstatus `EXPIRED`.
- **Respons standar dan determinisme uji:** Kembalikan penolakan otorisasi dalam format [Problem Details](../../../05-lampiran/glosarium.md#problem-details) (`403 Forbidden`), suntikkan `Clock` untuk menguji logika EOD, dan uji seluruh alur dengan `MockMvc` serta JWT bertanda tangan nyata.

## Referensi resmi

- [Spring Security Reference · Authorize HTTP Requests](https://docs.spring.io/spring-security/reference/servlet/authorization/authorize-http-requests.html)
- [Spring Security Reference · Method Security (`@EnableMethodSecurity` & `@PreAuthorize`)](https://docs.spring.io/spring-security/reference/servlet/authorization/method-security.html)
- [Spring Security Reference · OAuth 2.0 Resource Server JWT](https://docs.spring.io/spring-security/reference/servlet/oauth2/resource-server/jwt.html)
- [Spring Framework Reference · Error Responses (Problem Details RFC 9457)](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-ann-rest-exceptions.html)
- [OWASP API Security Top 10 · API1:2023 Broken Object Level Authorization](https://owasp.org/API-Security/editions/2023/en/0xa1-broken-object-level-authorization/)

## Checkpoint capstone

Terapkan dan verifikasi materi modul ini pada [Capstone Mini Core Banking · Milestone M2](../../capstone-core-banking/README.md):

- [x] Pembatasan akses berbasis role (`TELLER`, `CS`, `SUPERVISOR`, `BACKOFFICE`, `AUDITOR`, `SYSADMIN`) ditegakkan secara fail-closed pada `SecurityFilterChain` dan `@PreAuthorize`.
- [x] Aturan ambang maker-checker (`BR-29`) dan pemisahan kontrol ganda (`BR-30`: `checker != maker` dari klaim `sub` JWT, isolasi cabang, hold hanya untuk transaksi debit, re-validasi penuh saat approval, dan kedaluwarsa EOD) berjalan serta lulus pengujian integrasi pada Milestone M2.

---

← [26 · Authentication](../26-authentication/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) · [28 · Security hardening & kepatuhan](../28-security-hardening-dan-kepatuhan/README.md) →
