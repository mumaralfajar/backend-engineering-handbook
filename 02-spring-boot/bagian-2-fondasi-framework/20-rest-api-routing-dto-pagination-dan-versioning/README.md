<!-- status:draft -->
# Modul 20 · REST API: routing, DTO, pagination & versioning

> **Track:** Spring Boot (Java) · **Bagian II:** Fondasi framework · **Level:** Menengah · **Estimasi:** ±5 jam
>
> **Prasyarat:** [Modul 19 · Configuration & environment](../19-configuration-dan-environment/README.md)

Di Modul 18 dan Modul 19 kita merakit IoC container serta konfigurasi eksternal yang divalidasi saat startup untuk **PT Bank Kenari Contoh** (**Bank Kenari**). Kini kita membangun lapisan terluar aplikasi: kontrak **[REST](../../../05-lampiran/glosarium.md#rest)** API HTTP JSON yang melayani aplikasi mobile nasabah, dashboard operator cabang, serta sistem mitra kliring. Endpoint perbankan yang rapi dan tangguh tidak cukup hanya menaruh anotasi `@RestController` dan mengembalikan daftar entitas mentah. Anda perlu menguasai pengikatan parameter (`@PathVariable`, `@RequestParam`, `@RequestBody`), kontrol presisi status kode serta header lewat **[ResponseEntity](../../../05-lampiran/glosarium.md#responseentity)**, pemisahan skema memakai **[DTO](../../../05-lampiran/glosarium.md#dto)** berbasis Java `record` dengan strategi **[mapping](../../../05-lampiran/glosarium.md#mapping)** manual versus **[MapStruct](../../../05-lampiran/glosarium.md#mapstruct)**, serialisasi modern **[Jackson 3](../../../05-lampiran/glosarium.md#jackson-3)** bawaan Spring Boot 4 (`tools.jackson.databind.*`), perbandingan **[offset pagination](../../../05-lampiran/glosarium.md#offset-pagination)** dengan `Pageable` versus **[cursor pagination](../../../05-lampiran/glosarium.md#cursor-pagination)** ([keyset pagination](../../../05-lampiran/glosarium.md#keyset-pagination)), hingga fitur baru **[API versioning](../../../05-lampiran/glosarium.md#api-versioning)** bawaan **Spring Framework 7** (`ApiVersionConfigurer` dan `@GetMapping(version = ...)`).

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Memetakan endpoint REST memakai `@RestController`, `@RequestMapping`, `@GetMapping`, `@PostMapping`, `@PathVariable`, `@RequestParam`, `@RequestBody`, dan mengembalikan status serta header HTTP presisi lewat **[ResponseEntity](../../../05-lampiran/glosarium.md#responseentity)**.
2. Mencegah **[mass assignment](../../../05-lampiran/glosarium.md#mass-assignment)** dan kebocoran data sensitif (`internalRiskScore`) memakai **[DTO](../../../05-lampiran/glosarium.md#dto)** berbasis Java `record`, **[mapping](../../../05-lampiran/glosarium.md#mapping)** manual eksplisit, dan menimbang kapan **[MapStruct](../../../05-lampiran/glosarium.md#mapstruct)** layak ditambahkan.
3. Mengonfigurasi **[Jackson 3](../../../05-lampiran/glosarium.md#jackson-3)** (`tools.jackson.databind.json.JsonMapper`) di Spring Boot 4.2 agar serialisasi `BigDecimal`, `Instant` ISO-8601, dan penyaringan nilai `null` (`non_null`) berjalan seragam.
4. Mengimplementasikan **`Pageable`** (**[offset pagination](../../../05-lampiran/glosarium.md#offset-pagination)** dengan batas `maxPageSize` dan sorting ber-allow-list) serta **[cursor pagination](../../../05-lampiran/glosarium.md#cursor-pagination)** (`Base64Url` ID cursor) sesuai beban dataset transaksi perbankan.
5. Mengaktifkan **[API versioning](../../../05-lampiran/glosarium.md#api-versioning)** native milik **Spring Framework 7** (`ApiVersionConfigurer`) baik melalui header (`API-Version`) maupun path segment (`/api/{version}/...`) sambil mengujinya lewat `MockMvc`.

## Konsep

### Masalah yang diselesaikan

Layanan ledger transaksi **Bank Kenari** harus menyajikan histori mutasi rekening secara cepat kepada tiga pihak sekaligus: aplikasi mobile nasabah (`v1`), portal korporat multi-mata-uang (`v2`), dan worker rekonsiliasi malam hari. Apabila pengembang mengekspose entity domain langsung dari `@RestController`, tiga bahaya produksi langsung menghadang:

1. **Skor risiko internal dan kolom sensitif bocor ke respons JSON**: ketika `LedgerEntity` memiliki komponen `internalRiskScore` atau catatan audit internal, mengembalikan entity mentah membuat detail rahasia itu ikut terkirim ke ponsel pengguna!
2. **Halaman mutasi ke-10.000 melumpuhkan sistem**: tanpa pembatasan `size` pada `Pageable` maupun dukungan cursor pagination untuk daftar transaksi panjang, klien nakal bisa meminta `?size=500000` atau memaksa database melakukan pemindaian offset ratusan ribu baris berulang kali.
3. **Evolusi format respons mematahkan integrasi mitra**: bila integrasi korporat meminta struktur `amount: { valueIdr, currency }` pada `v2` sementara mobile lama masih membaca `amountIdr` datar pada `v1`, menduplikasi URL endpoint tanpa sistem versioning memicu percabangan `if/else` rumit di seluruh controller.

### `@RestController`, Parameter Binding, dan `ResponseEntity`

Di Spring Boot MVC, anotasi **`@RestController`** menggabungkan `@Controller` dan `@ResponseBody`—menginstruksikan `DispatcherServlet` menulis objek nilai kembalian langsung sebagai JSON respons HTTP lewat `HttpMessageConverter` tanpa mencari halaman HTML template.

Tiga sumber input utama pada method `@GetMapping`/`@PostMapping` diikat lewat anotasi khusus:
- **`@PathVariable`**: mengekstrak segmen identitas dari path URI seperti `/api/ledger/{entryId}`. Apabila nama parameter method berbeda dari nama placeholder path, tuliskan `@PathVariable("entryId")`, namun pada kompilasi Java 25 dengan flag `-parameters` aktif bawaan Maven Spring Boot Anda cukup menulis `@PathVariable long entryId`.
- **`@RequestParam`**: mengikat parameter query string opsional maupun wajib (`@RequestParam(required = false) EntryType type`, `@RequestParam(defaultValue = "3") int limit`). Spring MVC otomatis mengonversi `"CREDIT"` menjadi enum `EntryType.CREDIT` serta string angka ke `BigDecimal`.
- **`@RequestBody`**: membaca payload JSON body menjadi DTO permintaan immutable seperti `CreateLedgerRequest` melalui `JacksonJsonHttpMessageConverter`.

Selain ketiga anotasi di atas, pada endpoint otentikasi atau audit Anda juga dapat mengekstrak nilai header spesifik dengan `@RequestHeader("X-Request-Id")`. Sementara itu, membungkus hasil method ke dalam **`ResponseEntity<T>`** memberi kendali utuh atas status code dan header respons yang tidak bisa diekspresikan hanya lewat return objek DTO polos:
- Pembuatan data baru (`POST`) mengembalikan **`ResponseEntity.created(location).header("X-Ledger-Version", "1.0").body(dto)`** (HTTP `201 Created` beserta header `Location` menuju URI resource yang baru terbentuk).
- Pencarian yang tidak menemukan ID mengembalikan **`ResponseEntity.notFound().build()`** (HTTP `404 Not Found`).
- Input sort liar atau parameter tidak sah mengembalikan **`ResponseEntity.badRequest().body(new ApiErrorDto(...))`** (HTTP `400 Bad Request`).
- Penghapusan sumber daya atau konfirmasi perintah tanpa isi respons mengembalikan `ResponseEntity.noContent().build()` (HTTP `204 No Content`).

Bandingkan fleksibilitas itu dengan mengembalikan record POJO polos secara langsung: saat controller hanya mengembalikan `LedgerEntryV1`, Spring MVC memancarkan `200 OK` tanpa status `201`, tidak punya header `Location`, dan apabila terjadi kondisi tidak ketemu atau parameter salah Anda terpaksa melempar exception khusus hanya untuk memicu `404`/`400`. Memakai `ResponseEntity` menjadikan setiap cabang jalur sukses maupun error eksplisit langsung di dalam tanda tangan dan isi method controller.

```mermaid
flowchart LR
    REQ["HTTP Request<br/>Header: API-Version: 2.0 / URI"] --> AV["Spring Framework 7<br/>ApiVersionStrategy"]
    AV -->|"Match @GetMapping(version='2.0')"| CTL["LedgerController<br/>@PathVariable / @RequestParam / Pageable"]
    CTL -->|"Allow-list Sort & Filter"| ST["LedgerStore (BigDecimal + Clock)"]
    ST -->|"Manual Mapper"| DTO["Java Record DTO<br/>(LedgerEntryV1 / V2)"]
    DTO -->|"Jackson 3 (JsonMapper)<br/>NON_NULL + ISO-8601"| RES["ResponseEntity<T><br/>200 OK / 201 Created + Location / 404"]
```

### DTO Java `record` dan Mapping Manual vs MapStruct

Di Java 25, **`record`** merupakan pasangan ideal bagi DTO Request dan Response: deklarasi satu baris langsung memberi komponen `final` immutable, constructor kanonik bersih, serta `equals`/`hashCode` otomatis tanpa kode boilerplate getter/setter.

Ada dua strategi **[mapping](../../../05-lampiran/glosarium.md#mapping)** dari `LedgerEntity` internal menuju `LedgerEntryV1` / `LedgerEntryV2`:
1. **Mapping manual eksplisit (`LedgerDtos.toV1(entity)`)**: menjadi rekomendasi utama di seluruh modul buku ini. Setiap kolom keluar ditulis tangan di satu method statis berkecepatan instruksi JVM murni (`zero reflection`), diperiksa 100% oleh compiler `javac`, dan membuat mustahil kolom internal seperti `internalRiskScore` ikut tersalin secara tidak sengaja! Selain itu, ketika format kontrak API versi baru berubah menjadi bertingkat (`amount: { valueIdr, currency }` pada `LedgerEntryV2`), logika transformasinya langsung terbaca jelas tanpa menyembunyikan aturan di balik konfigurasi anotasi eksternal.
2. **[MapStruct](../../../05-lampiran/glosarium.md#mapstruct)**: generator kode annotation processor pada waktu kompilasi yang menghasilkan class implementasi Java datar tanpa refleksi runtime. Alat bantu ini layak dipertimbangkan **hanya jika** aplikasi Anda kelak memiliki puluhan DTO berukuran sangat lebar (misalnya 30+ field datar serupa antar-lapisan), tetap dengan kewaspadaan mengecek seluruh field yang diabaikan secara eksplisit agar tidak terjadi bug pemetaan diam-diam dan selalu menyertakan parameter `-Amapstruct.unmappedTargetPolicy=ERROR` di `pom.xml`.

### Jackson 3 (`tools.jackson.databind.*`) dan Konvensi JSON Spring Boot 4

**Spring Boot 4.0–4.2** resmi bermigrasi ke generasi utama terbaru Jackson: **[Jackson 3](../../../05-lampiran/glosarium.md#jackson-3)**. Perubahan penting yang langsung menyentuh kode Anda adalah pemindahan nama paket inti dari `com.fasterxml.jackson.databind.*` menjadi **`tools.jackson.databind.*`** (sementara anotasi umum seperti `@JsonInclude` dan `@JsonProperty` tetap tinggal di `com.fasterxml.jackson.annotation.*` demi kompatibilitas model domain!).

Melalui **`JsonMapper`** yang baru dan builder immutable (`JsonMapper.builder()`), **Jackson 3** membawa beberapa peningkatan baku yang sangat cocok untuk API keuangan:
- Dukungan tipe `java.time` (`Instant`, `LocalDate`, `ZonedDateTime`) kini built-in secara native tanpa perlu memasang modul tambahan `jackson-datatype-jsr310`, dan selalu menulis `Instant` sebagai teks **ISO-8601** standar (`"2026-12-01T08:01:00Z"`) daripada angka timestamp epoch mentah.
- Properti `spring.jackson.default-property-inclusion: non_null` di `application.yml` menghilangkan key JSON yang bernilai `null` (`remarks = null`) secara global supaya payload ringkas.
- Kustomisasi terprogram di container cukup mendaftarkan bean `JsonMapperBuilderCustomizer` jika suatu layanan memerlukan aturan serialisasi tambahan.
- Perubahan sifat exception dan builder immutable: di Jackson 3, pembacaan/penulisan JSON membungkus kesalahan menjadi unchecked `JacksonException` serta mencegah mutasi konfigurasi `JsonMapper` sesudah instans dibangun—menjadikannya benar-benar thread-safe di bawah virtual threads Java 25!

### Pagination (`Pageable` Offset vs Cursor/Keyset)

Kelas **`Pageable`** dan **`Page<T>`** dari **`spring-data-commons`** sangat nyaman karena langsung mengikat query parameter standar `?page=0&size=2&sort=amountIdr,desc` (perhatikan di Spring Data: indeks **`page` dimulai dari angka `0`**!) tanpa mengharuskan Anda bergantung pada database JPA sekalipun. Dengan mendaftarkan **`PageableHandlerMethodArgumentResolver`** di `WebMvcConfigurer` dan menyetel `pageableResolver.setMaxPageSize(50)`, aplikasi langsung terlindungi dari klien yang mengirim `?size=999999`!

Meski demikian, pahami batas skalabilitas antara dua pendekatan **[pagination](../../../05-lampiran/glosarium.md#pagination)**:

| Aspek Teknis | Offset Pagination (`Pageable`) | Cursor / Keyset Pagination (`cursor`, `limit`) |
|---|---|---|
| **Cara Kerja** | Melompati `page * size` baris awal (`page` berawal `0` di Spring) | Menyaring baris dengan kunci lebih besar dari ID cursor terakhir (`e.id() > threshold`) |
| **Biaya Halaman Dalam** | Melambat linear saat offset makin besar + memicu hitung total elemen | Tetap konstan **`O(log N)`** dengan `limit + 1` tanpa menghitung `totalElements` |
| **Stabilitas Terhadap Sisipan Data** | Bisa mengulang/melewatkan baris bila transaksi masuk di sela request | Tahan pergeseran halaman karena terikat identitas baris (`id` terurut) |
| **Sertakan Allow-List Sort?** | **Wajib!** Petakan properti `Sort.Order` ke allow-list kolom aman | Tetap terikat indeks pengurutan deterministik (`Comparator.comparingLong(LedgerEntity::id)`) |

### API Versioning Bawaan Spring Framework 7 (`Spring Boot 4.2`)

Salah satu fitur unggulan paling ditunggu pada **Spring Framework 7** (`Spring Boot 4.x`) adalah **dukungan API Versioning kelas satu langsung di `@RequestMapping` dan `@GetMapping`/`@PostMapping`** tanpa harus menulis header matching manual atau library eksternal!

Cukup implementasikan `WebMvcConfigurer.configureApiVersioning(ApiVersionConfigurer configurer)` dan pilih salah satu dari empat pembaca versi resmi:
- `configurer.useRequestHeader("API-Version")`: membaca versi dari header permintaan (misalnya `API-Version: 2.0`), disertai `setDefaultVersion("1.0")` bila `setVersionRequired(false)`.
- `configurer.usePathSegment(1)`: membaca versi langsung dari segmen path URI seperti `/api/{version}/rates` (indeks `0` = `api`, indeks `1` = `1.0` atau `2.0`).
- `configurer.useQueryParameter("api-version")`: membaca versi dari query parameter `?api-version=2.0`.
- `configurer.useMediaTypeParameter(MediaType.APPLICATION_JSON, "v")`: membaca versi dari parameter media type HTTP `Accept`.

Setelah itu, di `@RestController` Anda cukup menaruh atribut **`version = "1.0"`** vs **`version = "2.0"`** langsung pada `@GetMapping(path = "/{entryId}", version = "2.0")`! `SemanticApiVersionParser` bawaan Spring Framework 7 otomatis menyinkronkan resolusi rute, memilih handler tepat, dan menolak versi tak terdaftar seperti `3.0` dengan HTTP **`400 Bad Request`** (`InvalidApiVersionException`). Sebagai alternatif konfigurasi cepat tanpa membuat kelas `@Configuration` terpisah, **Spring Boot 4.2** juga mengekspos properti terstruktur di `application.yml` di bawah prefix **`spring.mvc.apiversion.*`** (`use.header`, `use.path-segment`, `default-version`, `supported`).

Berikut perbandingan singkat keempat strategi `ApiVersionConfigurer` pada arsitektur layanan **Bank Kenari**:

| Metode Konfigurasi | Contoh Request Klien | Kapan Paling Tepat Dipilih |
|---|---|---|
| **`useRequestHeader("API-Version")`** | `API-Version: 2.0` pada `/api/ledger/2` | Integrasi mitra/internal yang ingin menjaga URL resource murni tanpa perubahan path |
| **`usePathSegment(1)`** | `GET /api/2.0/rates` | API publik yang mengandalkan cache CDN/browser serta mudah dilihat langsung pada log HTTP |
| **`useQueryParameter("api-version")`** | `GET /api/rates?api-version=2.0` | Endpoint pelaporan atau debugging ad-hoc lewat browser |
| **`useMediaTypeParameter(..., "v")`** | `Accept: application/json;v=2.0` | Arsitektur REST berbasis content negotiation ketat |

> [!NOTE]
> **Yang baru di versi berikutnya:** **Spring Framework 7 + Spring Boot 4.2** tidak lagi memakai Jackson 2 (`com.fasterxml.jackson.databind.ObjectMapper`) secara default melainkan beralih ke **Jackson 3** (`tools.jackson.databind.json.JsonMapper`), sekaligus memperkenalkan **`ApiVersionConfigurer`** native pada MVC maupun WebFlux serta `DeprecationHandler` bawaan untuk menyematkan header deprecation standar RFC saat versi lama (`v1.0`) memasuki masa tenggang.

---

## Praktik

Pada praktik ini kita merakit project **Spring Boot 4.2.0** (`Java 25`) bernama `bank-rest` untuk layanan mutasi ledger **Bank Kenari**, memanfaatkan native Spring Framework 7 API versioning (`useRequestHeader("API-Version")`), Jackson 3 `NON_NULL` + ISO-8601, DTO Java `record` yang menyembunyikan `internalRiskScore`, `PageableHandlerMethodArgumentResolver` dengan allow-list sort dan batas `50`, cursor pagination `Base64Url`, `ResponseEntity` `201 Created` + header `Location`, serta pengujian MockMvc.

> [!NOTE]
> Seluruh kode sumber dan empat solusi latihan berjenjang tersedia di `./kode/bank-rest` dan `./solusi/`. Jalankan `pwsh -NoProfile -File .\kode\uji.ps1` untuk mengeksekusi semua pemeriksaan Maven secara otomatis.

### Langkah 1 · Menyiapkan `pom.xml`, `application.yml`, dan Entrypoint

Pada `pom.xml`, kita cukup menyertakan `spring-boot-starter-webmvc` dan **`spring-data-commons`** (yang menyediakan interface `Pageable`, `Page<T>`, dan `Sort` secara ringan tanpa memerlukan driver database atau Hibernate sekalipun!). Di `application.yml`, nyalakan `spring.jackson.default-property-inclusion: non_null` agar Jackson 3 otomatis membuang field JSON bernilai `null`. Memakai `spring-data-commons` pada proyek REST tanpa database memperlihatkan pemisahan arsitektur yang bersih: kontrak query pagination dari Spring Data siap dipakai di layer web sambil menunggu integrasi PostgreSQL pada Bagian III kelak.

Buat `kode/bank-rest/pom.xml` dan `src/main/resources/application.yml`:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0"
         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
         xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
    <modelVersion>4.0.0</modelVersion>

    <parent>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-starter-parent</artifactId>
        <version>4.2.0</version>
        <relativePath/>
    </parent>

    <groupId>com.example.belajar</groupId>
    <artifactId>bank-rest</artifactId>
    <version>0.1.0-SNAPSHOT</version>
    <name>bank-rest</name>
    <description>Contoh REST API, Jackson 3, Pageable Pagination, dan API Versioning Spring Framework 7 untuk Bank Kenari</description>

    <properties>
        <java.version>25</java.version>
    </properties>

    <dependencies>
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-webmvc</artifactId>
        </dependency>
        <dependency>
            <groupId>org.springframework.data</groupId>
            <artifactId>spring-data-commons</artifactId>
        </dependency>
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-webmvc-test</artifactId>
            <scope>test</scope>
        </dependency>
    </dependencies>

    <build>
        <plugins>
            <plugin>
                <groupId>org.springframework.boot</groupId>
                <artifactId>spring-boot-maven-plugin</artifactId>
            </plugin>
        </plugins>
    </build>
</project>
```

```yaml
spring:
  application:
    name: bank-rest-api
  threads:
    virtual:
      enabled: true
  jackson:
    default-property-inclusion: non_null
```

```java
// File: bank-rest/src/main/java/com/example/belajar/rest/BankRestApplication.java
package com.example.belajar.rest;

import java.time.Clock;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;

@SpringBootApplication
public class BankRestApplication {

    public static void main(String[] args) {
        SpringApplication.run(BankRestApplication.class, args);
    }

    @Bean
    public Clock systemClock() {
        return Clock.systemUTC();
    }
}
```

### Langkah 2 · Mengonfigurasi `ApiVersionConfigurer` dan `PageableHandlerMethodArgumentResolver`

Buat `config/WebApiConfig.java` guna mengaktifkan versioning native Spring Framework 7 lewat header `API-Version` (default `"1.0"`, mendukung `"1.0"` dan `"2.0"`) sekaligus mendaftarkan `PageableHandlerMethodArgumentResolver` yang membatasi ukuran halaman maksimal ke `50` dengan ukuran default `3`. Memisahkan kedua konfigurasi transport ini di satu kelas `WebMvcConfigurer` khusus menjaga controller domain tetap bersih dari detail parsing query maupun header versi.

Perhatikan pula pilihan `setVersionRequired(false)` bersama `setDefaultVersion("1.0")` pada contoh ini: ia memudahkan transisi klien yang belum mencantumkan header `API-Version` agar langsung dilayani oleh handler `v1.0`, sedangkan bila Anda membangun greenfield API ber-segmen URL seperti pada Latihan 4 (`/api/{version}/rates`), menyetel `setVersionRequired(true)` menjamin setiap permintaan tanpa versi eksplisit langsung ditolak pada level framework.

```java
// File: bank-rest/src/main/java/com/example/belajar/rest/config/WebApiConfig.java
package com.example.belajar.rest.config;

import java.util.List;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.web.PageableHandlerMethodArgumentResolver;
import org.springframework.data.web.SortHandlerMethodArgumentResolver;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.servlet.config.annotation.ApiVersionConfigurer;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
public class WebApiConfig implements WebMvcConfigurer {

    @Override
    public void configureApiVersioning(ApiVersionConfigurer configurer) {
        configurer
                .useRequestHeader("API-Version")
                .setDefaultVersion("1.0")
                .addSupportedVersions("1.0", "2.0")
                .setVersionRequired(false);
    }

    @Override
    public void addArgumentResolvers(List<HandlerMethodArgumentResolver> resolvers) {
        SortHandlerMethodArgumentResolver sortResolver = new SortHandlerMethodArgumentResolver();
        PageableHandlerMethodArgumentResolver pageableResolver =
                new PageableHandlerMethodArgumentResolver(sortResolver);
        pageableResolver.setMaxPageSize(50);
        pageableResolver.setFallbackPageable(PageRequest.of(0, 3));
        resolvers.add(pageableResolver);
    }
}
```

### Langkah 3 · Menyusun Domain Store (`Pageable` + Cursor `Base64Url`) dan DTO Java `record`

Buat `domain/LedgerStore.java` beserta `dto/LedgerDtos.java`. Perhatikan bagaimana `LedgerStore` menyandikan token cursor memakai `Base64.getUrlEncoder().withoutPadding()` sehingga karakter aman bagi URL tanpa encoding tambahan (`-` dan `_` menggantikan `+` dan `/`), sekaligus memeriksa setiap properti `Sort.Order` terhadap `ALLOWED_SORTS` agar permintaan seperti `?sort=internalRiskScore,desc` ditolak seketika sebelum menyentuh data.

Selain itu, perhatikan teknik pengambilan `boundedLimit + 1L` pada `queryCursor`: dengan meminta satu baris ekstra di atas batas halaman, server langsung mengetahui nilai pasti `hasMore` (`fetched.size() > boundedLimit`) lalu membuang item ekstra tersebut sebelum mengembalikan DTO ke pemanggil—meniadakan query tambahan hanya untuk menghitung total baris di seluruh tabel ledger.

```java
// File: bank-rest/src/main/java/com/example/belajar/rest/domain/LedgerStore.java
package com.example.belajar.rest.domain;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.util.Base64;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Repository;

@Repository
public class LedgerStore {

    public enum EntryType {
        CREDIT,
        DEBIT
    }

    public record LedgerEntity(
            long id,
            String accountNumber,
            EntryType type,
            BigDecimal amountIdr,
            int internalRiskScore,
            String remarks,
            Instant createdAtUtc
    ) {
    }

    public record CursorSlice(
            List<LedgerEntity> items,
            String nextCursor,
            boolean hasMore
    ) {
    }

    private static final Set<String> ALLOWED_SORTS = Set.of("id", "amountIdr", "createdAtUtc");

    private final Map<Long, LedgerEntity> store = new ConcurrentHashMap<>();
    private final AtomicLong seq = new AtomicLong(0);
    private final Clock clock;

    public LedgerStore(Clock clock) {
        this.clock = clock;
        Instant base = Instant.parse("2026-12-01T08:00:00Z");
        seed("9010000017", EntryType.CREDIT, new BigDecimal("1500000.00"), 12, "Setoran awal kliring", base.plusSeconds(60));
        seed("9010000017", EntryType.DEBIT, new BigDecimal("250000.00"), 18, null, base.plusSeconds(120));
        seed("9010000028", EntryType.CREDIT, new BigDecimal("4750000.00"), 8, "Pembayaran invoice vendor", base.plusSeconds(180));
        seed("9010000039", EntryType.DEBIT, new BigDecimal("820000.00"), 41, "Transfer BI-FAST", base.plusSeconds(240));
        seed("9010000017", EntryType.CREDIT, new BigDecimal("3100000.00"), 5, null, base.plusSeconds(300));
        seed("9010000041", EntryType.DEBIT, new BigDecimal("95000.00"), 22, "Biaya administrasi", base.plusSeconds(360));
    }

    private void seed(
            String account,
            EntryType type,
            BigDecimal amount,
            int risk,
            String remarks,
            Instant atUtc
    ) {
        long id = seq.incrementAndGet();
        store.put(id, new LedgerEntity(id, account, type, amount.setScale(2, RoundingMode.HALF_UP), risk, remarks, atUtc));
    }

    public LedgerEntity findById(long id) {
        return store.get(id);
    }

    public LedgerEntity create(String accountNumber, EntryType type, BigDecimal amountIdr, String remarks) {
        long id = seq.incrementAndGet();
        String cleanRemarks = (remarks == null || remarks.isBlank()) ? null : remarks.trim();
        LedgerEntity created = new LedgerEntity(
                id,
                accountNumber.trim(),
                type,
                amountIdr.setScale(2, RoundingMode.HALF_UP),
                10,
                cleanRemarks,
                Instant.now(clock)
        );
        store.put(id, created);
        return created;
    }

    public Page<LedgerEntity> queryOffset(
            Pageable pageable,
            EntryType type,
            BigDecimal minAmountIdr
    ) {
        Comparator<LedgerEntity> comparator = buildComparator(pageable.getSort());

        List<LedgerEntity> filtered = store.values().stream()
                .filter(e -> type == null || e.type() == type)
                .filter(e -> minAmountIdr == null || e.amountIdr().compareTo(minAmountIdr) >= 0)
                .sorted(comparator)
                .toList();

        int start = Math.min((int) pageable.getOffset(), filtered.size());
        int end = Math.min(start + pageable.getPageSize(), filtered.size());
        return new PageImpl<>(filtered.subList(start, end), pageable, filtered.size());
    }

    public CursorSlice queryCursor(String cursor, int limit, EntryType type) {
        long afterId = 0L;
        if (cursor != null && !cursor.isBlank()) {
            try {
                String decoded = new String(Base64.getUrlDecoder().decode(cursor), StandardCharsets.UTF_8);
                if (!decoded.startsWith("id:")) {
                    throw new IllegalArgumentException("Format cursor tidak valid.");
                }
                afterId = Long.parseLong(decoded.substring(3));
            } catch (IllegalArgumentException ex) {
                throw new IllegalArgumentException("Format cursor tidak valid.", ex);
            }
        }

        int boundedLimit = Math.clamp(limit, 1, 50);
        long threshold = afterId;

        List<LedgerEntity> fetched = store.values().stream()
                .filter(e -> e.id() > threshold)
                .filter(e -> type == null || e.type() == type)
                .sorted(Comparator.comparingLong(LedgerEntity::id))
                .limit(boundedLimit + 1L)
                .toList();

        boolean hasMore = fetched.size() > boundedLimit;
        List<LedgerEntity> items = hasMore ? fetched.subList(0, boundedLimit) : fetched;
        String nextCursor = (hasMore && !items.isEmpty())
                ? Base64.getUrlEncoder().withoutPadding()
                        .encodeToString(("id:" + items.getLast().id()).getBytes(StandardCharsets.UTF_8))
                : null;

        return new CursorSlice(items, nextCursor, hasMore);
    }

    private Comparator<LedgerEntity> buildComparator(Sort sort) {
        if (sort.isUnsorted()) {
            return Comparator.comparingLong(LedgerEntity::id);
        }

        Comparator<LedgerEntity> combined = null;
        for (Sort.Order order : sort) {
            String prop = order.getProperty();
            if (!ALLOWED_SORTS.contains(prop)) {
                throw new IllegalArgumentException("Kolom sort tidak diizinkan: " + prop);
            }
            Comparator<LedgerEntity> current = switch (prop) {
                case "amountIdr" -> Comparator.comparing(LedgerEntity::amountIdr);
                case "createdAtUtc" -> Comparator.comparing(LedgerEntity::createdAtUtc);
                default -> Comparator.comparingLong(LedgerEntity::id);
            };
            if (order.isDescending()) {
                current = current.reversed();
            }
            combined = (combined == null) ? current : combined.thenComparing(current);
        }
        return combined.thenComparingLong(LedgerEntity::id);
    }
}
```

```java
// File: bank-rest/src/main/java/com/example/belajar/rest/dto/LedgerDtos.java
package com.example.belajar.rest.dto;

import com.example.belajar.rest.domain.LedgerStore.EntryType;
import com.example.belajar.rest.domain.LedgerStore.LedgerEntity;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public final class LedgerDtos {

    private LedgerDtos() {
    }

    public record CreateLedgerRequest(
            String accountNumber,
            EntryType type,
            BigDecimal amountIdr,
            String remarks
    ) {
    }

    public record LedgerEntryV1(
            long id,
            String accountNumber,
            EntryType type,
            BigDecimal amountIdr,
            String remarks,
            Instant createdAtUtc
    ) {
    }

    public record MonetaryAmountV2(BigDecimal valueIdr, String currency) {
    }

    public record LedgerEntryV2(
            long id,
            String accountNumber,
            EntryType type,
            MonetaryAmountV2 amount,
            String remarks,
            Instant recordedAtUtc
    ) {
    }

    public record OffsetPageDto<T>(
            List<T> items,
            long totalElements,
            int page,
            int size,
            boolean hasNext
    ) {
    }

    public record CursorPageDto<T>(
            List<T> items,
            String nextCursor,
            boolean hasMore
    ) {
    }

    public record ApiErrorDto(String error) {
    }

    public static LedgerEntryV1 toV1(LedgerEntity entity) {
        return new LedgerEntryV1(
                entity.id(),
                entity.accountNumber(),
                entity.type(),
                entity.amountIdr(),
                entity.remarks(),
                entity.createdAtUtc()
        );
    }

    public static LedgerEntryV2 toV2(LedgerEntity entity) {
        return new LedgerEntryV2(
                entity.id(),
                entity.accountNumber(),
                entity.type(),
                new MonetaryAmountV2(entity.amountIdr(), "IDR"),
                entity.remarks(),
                entity.createdAtUtc()
        );
    }
}
```

Perhatikan bagaimana di dalam `LedgerDtos`, kontrak `LedgerEntryV1` memiliki `amountIdr` datar sedangkan `LedgerEntryV2` mengelompokkannya menjadi `MonetaryAmountV2(valueIdr, "IDR")` serta mengganti nama timestamp menjadi `recordedAtUtc` tanpa menyinggung `internalRiskScore`. Selain itu, penambahan `.thenComparingLong(LedgerEntity::id)` di `buildComparator` memastikan tidak pernah ada dua entri dengan `amountIdr` identik yang bertukar urutan antar-halaman!

### Langkah 4 · Menyusun `LedgerController` dan Suite Pengujian `MockMvc` + `JsonMapper`

Buat `api/LedgerController.java` yang memetakan `@GetMapping(version = "1.0")` dan `@GetMapping(version = "2.0")` di atas jalur `/api/ledger/{entryId}`, lalu lengkapi dengan `BankRestApplicationTests.java` yang menggunakan **`tools.jackson.databind.json.JsonMapper`** (Jackson 3) untuk menguji payload v1 vs v2, penyensoran field null, penolakan kolom sort liar, traversal cursor dua halaman tanpa bergantung pada urutan eksekusi metode test, serta respons `201 Created` + header `Location`.

```java
// File: bank-rest/src/main/java/com/example/belajar/rest/api/LedgerController.java
package com.example.belajar.rest.api;

import com.example.belajar.rest.domain.LedgerStore;
import com.example.belajar.rest.domain.LedgerStore.CursorSlice;
import com.example.belajar.rest.domain.LedgerStore.EntryType;
import com.example.belajar.rest.domain.LedgerStore.LedgerEntity;
import com.example.belajar.rest.dto.LedgerDtos;
import com.example.belajar.rest.dto.LedgerDtos.ApiErrorDto;
import com.example.belajar.rest.dto.LedgerDtos.CreateLedgerRequest;
import com.example.belajar.rest.dto.LedgerDtos.CursorPageDto;
import com.example.belajar.rest.dto.LedgerDtos.LedgerEntryV1;
import com.example.belajar.rest.dto.LedgerDtos.LedgerEntryV2;
import com.example.belajar.rest.dto.LedgerDtos.OffsetPageDto;
import java.math.BigDecimal;
import java.net.URI;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

@RestController
@RequestMapping("/api/ledger")
public class LedgerController {

    private final LedgerStore store;

    public LedgerController(LedgerStore store) {
        this.store = store;
    }

    @GetMapping(version = "1.0")
    public ResponseEntity<Object> listOffsetV1(
            Pageable pageable,
            @RequestParam(required = false) EntryType type,
            @RequestParam(required = false) BigDecimal minAmountIdr
    ) {
        try {
            Page<LedgerEntity> page = store.queryOffset(pageable, type, minAmountIdr);
            return ResponseEntity.ok(new OffsetPageDto<>(
                    page.getContent().stream().map(LedgerDtos::toV1).toList(),
                    page.getTotalElements(),
                    page.getNumber(),
                    page.getSize(),
                    page.hasNext()
            ));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(new ApiErrorDto(ex.getMessage()));
        }
    }

    @GetMapping(path = "/cursor", version = "1.0")
    public ResponseEntity<Object> listCursorV1(
            @RequestParam(required = false) String cursor,
            @RequestParam(defaultValue = "3") int limit,
            @RequestParam(required = false) EntryType type
    ) {
        try {
            CursorSlice slice = store.queryCursor(cursor, limit, type);
            return ResponseEntity.ok(new CursorPageDto<>(
                    slice.items().stream().map(LedgerDtos::toV1).toList(),
                    slice.nextCursor(),
                    slice.hasMore()
            ));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(new ApiErrorDto(ex.getMessage()));
        }
    }

    @GetMapping(path = "/{entryId}", version = "1.0")
    public ResponseEntity<LedgerEntryV1> getByIdV1(@PathVariable long entryId) {
        LedgerEntity found = store.findById(entryId);
        return (found == null)
                ? ResponseEntity.notFound().build()
                : ResponseEntity.ok(LedgerDtos.toV1(found));
    }

    @GetMapping(path = "/{entryId}", version = "2.0")
    public ResponseEntity<LedgerEntryV2> getByIdV2(@PathVariable long entryId) {
        LedgerEntity found = store.findById(entryId);
        return (found == null)
                ? ResponseEntity.notFound().build()
                : ResponseEntity.ok(LedgerDtos.toV2(found));
    }

    @PostMapping(version = "1.0")
    public ResponseEntity<Object> createV1(@RequestBody CreateLedgerRequest request) {
        if (request.accountNumber() == null
                || request.accountNumber().isBlank()
                || request.amountIdr() == null
                || request.amountIdr().compareTo(BigDecimal.ZERO) <= 0) {
            return ResponseEntity.badRequest().body(new ApiErrorDto("accountNumber dan amountIdr positif wajib diisi."));
        }

        LedgerEntity created = store.create(
                request.accountNumber(),
                request.type(),
                request.amountIdr(),
                request.remarks()
        );
        URI location = ServletUriComponentsBuilder.fromCurrentRequest()
                .path("/{id}")
                .buildAndExpand(created.id())
                .toUri();

        return ResponseEntity.created(location)
                .header("X-Ledger-Version", "1.0")
                .body(LedgerDtos.toV1(created));
    }
}
```

```java
// File: bank-rest/src/test/java/com/example/belajar/rest/BankRestApplicationTests.java
package com.example.belajar.rest;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

@SpringBootTest
@AutoConfigureMockMvc
class BankRestApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JsonMapper jsonMapper;

    @Test
    void nativeApiVersioning_MembedakanHeaderV1DefaultDanV2SertaMenyembunyikanRiskScore() throws Exception {
        String v1Body = mockMvc.perform(get("/api/ledger/2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.type").value("DEBIT"))
                .andExpect(jsonPath("$.amountIdr").value(250000.0))
                .andExpect(jsonPath("$.remarks").doesNotExist())
                .andReturn()
                .getResponse()
                .getContentAsString();

        assertThat(v1Body).doesNotContain("internalRiskScore");

        mockMvc.perform(get("/api/ledger/2").header("API-Version", "2.0"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.amount.valueIdr").value(250000.0))
                .andExpect(jsonPath("$.amount.currency").value("IDR"))
                .andExpect(jsonPath("$.recordedAtUtc").exists());
    }

    @Test
    void pageablePaginationSortAllowListDanCursorTraversal_BekerjaKonsisten() throws Exception {
        mockMvc.perform(get("/api/ledger").param("sort", "internalRiskScore,desc"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").exists());

        mockMvc.perform(get("/api/ledger")
                        .param("type", "CREDIT")
                        .param("minAmountIdr", "1500000.00")
                        .param("sort", "amountIdr,desc")
                        .param("page", "0")
                        .param("size", "2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(3))
                .andExpect(jsonPath("$.items[0].amountIdr").value(4750000.0))
                .andExpect(jsonPath("$.hasNext").value(true));

        String cursorPage1 = mockMvc.perform(get("/api/ledger/cursor").param("limit", "4"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.hasMore").value(true))
                .andReturn()
                .getResponse()
                .getContentAsString();

        JsonNode page1Node = jsonMapper.readTree(cursorPage1);
        long firstLastId = page1Node.get("items").get(3).get("id").asLong();
        String nextCursor = page1Node.get("nextCursor").asText();

        String cursorPage2 = mockMvc.perform(get("/api/ledger/cursor").param("limit", "4").param("cursor", nextCursor))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.hasMore").value(false))
                .andReturn()
                .getResponse()
                .getContentAsString();

        JsonNode page2Items = jsonMapper.readTree(cursorPage2).get("items");
        assertThat(page2Items.size()).isBetween(2, 3);
        assertThat(page2Items.get(0).get("id").asLong()).isGreaterThan(firstLastId);
    }

    @Test
    void postLedger_Mengembalikan201CreatedLocationDanHeaderVersi() throws Exception {
        String body = """
                {
                  "accountNumber": "9010000099",
                  "type": "CREDIT",
                  "amountIdr": "1250000.00",
                  "remarks": "Setoran transfer antarbank"
                }
                """;

        mockMvc.perform(post("/api/ledger")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isCreated())
                .andExpect(header().exists("Location"))
                .andExpect(header().string("X-Ledger-Version", "1.0"))
                .andExpect(jsonPath("$.accountNumber").value("9010000099"))
                .andExpect(jsonPath("$.amountIdr").value(1250000.0));
    }
}
```

### Langkah 5 · Menjalankan Verifikasi Penuh dengan `uji.ps1`

Perhatikan bagaimana di `BankRestApplicationTests.java` seluruh skenario didesain agar deterministik dan bebas ketergantungan urutan eksekusi JUnit: filter `minAmountIdr=1500000.00` memisahkan data seed dari entri `1250000.00` yang ditambahkan oleh test `POST`, sementara traversal cursor memastikan halaman kedua meneruskan tepat sesudah `firstLastId` halaman pertama. Di sisi verifikasi JSON, kita menginjeksikan bean `JsonMapper` milik Jackson 3 langsung ke kelas test untuk mengurai respons string secara akurat tanpa menulis parser sementara maupun mengimpor library JSON eksternal lain. Di dalam controller maupun test, setiap pemetaan hasil DTO tetap memakai mapping eksplisit tanpa kode ajaib sehingga seluruh lapisan transport mudah ditelusuri langsung saat debugging produksi maupun saat mereview kontrak API bersama tim integrator.

Selain itu, penggunaan script-only Maven Wrapper (`mvnw` / `mvnw.cmd`) bersama resolver JDK 25 di skrip penguji menjamin hasil kompilasi, bytecode target Java 25, serta perilaku Jackson 3 identik di laptop pengembang maupun di runner CI otomatis.

Jalankan skrip penguji PowerShell 7 dari folder modul untuk mengeksekusi `mvnw test` di `kode/bank-rest` bersama keempat proyek latihan:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Hasil yang diharapkan:

```text
=== Menguji kode Modul 20 Spring Boot 4.2.0 ===
LULUS  kode/bank-rest (mvnw test)
LULUS  solusi/latihan-1 (mvn test)
LULUS  solusi/latihan-2 (mvn test)
LULUS  solusi/latihan-3 (mvn test)
LULUS  solusi/latihan-4 (mvn test)
SEMUA LULUS (5/5 pemeriksaan Modul 20 Spring Boot).
```

---

## Konvensi & best practice production

1. **Pisahkan total Model Domain dari DTO Request/Response**: jangan menaruh anotasi validasi HTTP atau jackson view rumit langsung ke kelas entity database; gunakan Java `record` ringkas khusus layer transport API dan mapper statis eksplisit.
2. **Batasi ukuran maksimal halaman `Pageable` (`setMaxPageSize`) dan terapkan allow-list sort**: melindungi klaster database dan heap JVM dari query tak terhingga ataupun manipulasi nama properti privat melalui parameter `sort`.
3. **Gunakan `ResponseEntity.created(uri)` untuk `POST` pembuatan resource**: selalu bangun URI `Location` relatif terhadap request saat ini lewat `ServletUriComponentsBuilder.fromCurrentRequest()`.
4. **Migrasi impor paket Jackson ke `tools.jackson.databind.*` di Spring Boot 4**: jangan mencampur dependensi Jackson 2 (`com.fasterxml.jackson.databind.ObjectMapper`) secara paralel agar auto-configuration `JsonMapper` berjalan mulus dan ramah kompilasi AOT.
5. **Dokumentasikan strategi versi di `WebMvcConfigurer.configureApiVersioning`**: tetapkan secara sadar daftar versi yang didukung (`addSupportedVersions(...)`) dan kapan sebuah versi ditolak atau dideprekasi di level kontrak API.

> [!IMPORTANT]
> **Di production:** Jangan menggunakan **Offset Pagination (`Pageable`)** untuk mengekspor puluhan ribu baris rekonsiliasi transaksi perbankan atau histori mutasi harian ber-tahun-tahun! Pada tabel PostgreSQL berukuran 50 juta baris, `OFFSET 1000000` tetap memaksa eksekutor SQL membaca lalu membuang satu juta baris lebih dahulu di tiap permintaan halaman, mengunci buffer cache, dan menyebabkan lonjakan latency. Sediakan selalu endpoint **Cursor / Keyset Pagination** berindeks untuk integrasi volume besar!

---

## Kesalahan umum (anti-pattern)

### 1. Mengembalikan `Page<Entity>` Langsung Tanpa Pembungkus DTO Terstruktur

```java
// Salah: mengembalikan Page<LedgerEntity> langsung membocorkan field internalRiskScore
// serta mengikat klien JSON langsung ke struktur internal org.springframework.data.domain.Page!
@GetMapping
public Page<LedgerEntity> rawList(Pageable pageable) {
    return store.queryOffset(pageable, null, null);
}
```

Akibatnya: saat upgrade Spring Data atau kebutuhan perubahan struktur JSON, kontrak API ikut pecah secara massal (di Spring Data JPA/Commons modern sendiri serialisasi mentah `PageImpl` memancarkan peringatan karena strukturnya tidak stabil). Selalu petakan hasilnya ke record DTO khusus seperti `OffsetPageDto<LedgerEntryV1>`.

### 2. Mengimpor Paket Jackson 2 Lama (`com.fasterxml.jackson.databind.ObjectMapper`) di Spring Boot 4

Di Spring Boot 4.x yang memakai **Jackson 3**, mengimpor `com.fasterxml.jackson.databind.JsonNode` atau menyuntikkan `ObjectMapper` lama gagal kompilasi kecuali paket jembatan usang sengaja ditambahkan. Gunakan **`tools.jackson.databind.json.JsonMapper`** dan **`tools.jackson.databind.JsonNode`**, sambil mempertahankan `com.fasterxml.jackson.annotation.*` hanya untuk anotasi metadata seperti `@JsonInclude`.

### 3. Menganggap Indeks Halaman `Pageable` Dimulai dari `1`

Berbeda dari sebagian konvensi REST UI yang menulis `page=1`, parameter **`Pageable` Spring Data secara default 0-indexed (`page=0` adalah halaman pertama)**! Jika tim frontend mengirim `?page=1` sambil berharap menerima data paling awal, halaman ke-0 justru terlewat diam-diam. Konsisten mendokumentasikan `0-indexed` di kontrak API (atau menyetel `oneIndexedParameters = true` pada resolver bila sepakat memakai basis 1).

### 4. Membiarkan `MockMvc` Tes Bergantung pada Mutasi State Bersama Tanpa Isolasi

Bila satu kelas `@SpringBootTest` berbagi `LedgerStore` singleton di memori, metode `POST` dapat menambah baris baru sebelum metode `GET` pagination dijalankan oleh JUnit secara tak terprediksi. Selalu pakai kriteria filter yang terisolasi atau asersi relasional deterministik.

> [!WARNING]
> **Jebakan:** Di **Jackson 3** dan JSON keuangan Java, meskipun `BigDecimal` menghindari error pembulatan biner di sisi server, nilai angka JSON sangat besar tetap berpotensi kehilangan ketelitian apabila dibaca oleh klien JavaScript sebagai tipe `Number` standar (`> 2^53 - 1`, sekitar 9 kuadriliun)! Untuk nominal sangat ekstrem atau kebutuhan format persis `"250000.00"` (mempertahankan dua nol di belakang koma dalam string), pertimbangkan anotasi `@JsonFormat(shape = JsonFormat.Shape.STRING)` pada field terkait di kontrak DTO publik sesuai kesepakatan mitra kliring.

---

## Di dunia nyata

Pada sistem **Mini Core Banking PT Bank Kenari Contoh** di Modul 24–46:

1. **Endpoint Mutasi Rekening & Buku Besar Nasabah**: aplikasi mobile memakai `/api/ledger/cursor` untuk infinite scroll riwayat transaksi cepat tanpa total count berbiaya tinggi, sementara dashboard operator cabang menggunakan `Pageable` dengan cap `maxPageSize = 50` agar operator dapat memeriksa daftar harian halaman per halaman.
2. **Transisi Skema Korporat via `API-Version` Header**: saat korporat membutuhkan rincian nilai tukar mata uang dan nama field `recordedAtUtc` di `v2.0`, nasabah ritel di `v1.0` tetap berjalan tanpa perlu pembaruan paksa di app store berkat `@GetMapping(version = "2.0")` bawaan Spring Framework 7.
3. **Kontrak DTO Bersih Menuju Dokumentasi OpenAPI (Modul 21)**: karena seluruh `@GetMapping` dan `@PostMapping` mengembalikan Java `record` yang jelas (`LedgerEntryV1`, `OffsetPageDto`, `CursorPageDto`), pembangkitan skema OpenAPI 3.1 pada Modul 21 langsung mencerminkan struktur tepat payload JSON produksi.
4. **Kepatuhan Audit & Non-Repudiation Timestamp UTC**: setiap entri baru mencatat `createdAtUtc` memakai bean `Clock` terpusat alih-alih `Instant.now()` statis di tengah handler, sehingga replay pengujian audit regresi selalu menghasilkan stempel waktu ISO-8601 yang persis dapat direproduksi hingga milidetik. Praktik pencatatan seragam berstandar UTC ini juga mencegah pergeseran batas laporan harian antarcabang bank yang berada di zona WIB, WITA, dan WIT sekaligus memudahkan audit forensik oleh regulator keuangan nasional.

```text
Alur REST API Bank Kenari (Spring Boot 4.2 + Spring Framework 7)
  HTTP Request ─► WebApiConfig (Header API-Version & Pageable max=50)
                        │
          ┌─────────────┴──────────────┐
          ▼                            ▼
    @GetMapping(v1.0)           @GetMapping(v2.0)
          │                            │
    LedgerDtos::toV1            LedgerDtos::toV2
          └─────────────┬──────────────┘
                        ▼
      Jackson 3 JsonMapper (NON_NULL, ISO-8601 Instant, BigDecimal)
```

---

## Latihan

Kerjakan keempat latihan di bawah ini lalu uji otomatis menggunakan `pwsh -NoProfile -File .\kode\uji.ps1`:

1. **[Dasar] `@RestController`, `ResponseEntity`, dan Parameter Binding (`solusi/latihan-1`)**: Bangun `AccountController` pada path `/api/accounts` dengan endpoint `POST` yang mengembalikan `ResponseEntity.created(location).header("X-Bank-Branch", "PUSAT-01")`, serta `GET /{accountId}` bersama `@RequestParam(defaultValue = "false") boolean includeMaskedTier`.
   *Kriteria selesai:* `AccountApiAppTest` mengonfirmasi ID tidak ditemukan mendapat `404 NotFound` serta pembuatan rekening baru mengembalikan `201 Created`, header `Location`, dan opsi masking `tier`. Pembanding: [AccountApiApp.java](./solusi/latihan-1/src/main/java/com/example/belajar/latihan1/AccountApiApp.java) dan [penjelasan solusi](./solusi/latihan-1/README.md).

2. **[Menengah] Mapping DTO Record & Jackson 3 `JsonMapper` (`solusi/latihan-2`)**: Buat `LoanMapping.toPublicDto` yang menyaring `internalCreditNote` dan `costOfFundRate` dari `LoanEntity`, lalu serialize memakai `tools.jackson.databind.json.JsonMapper` dengan aturan `JsonInclude.Include.NON_NULL`.
   *Kriteria selesai:* `LoanMappingTest` membuktikan JSON keluaran mencantumkan `contractNo` dan timestamp ISO-8601 sambil mengecualikan field rahasia dan `customerMemo` yang bernilai `null`. Pembanding: [LoanMapping.java](./solusi/latihan-2/src/main/java/com/example/belajar/latihan2/LoanMapping.java) dan [penjelasan solusi](./solusi/latihan-2/README.md).

3. **[Menengah] `Pageable` Offset vs `Base64Url` Cursor Pagination (`solusi/latihan-3`)**: Konfigurasikan `PageableHandlerMethodArgumentResolver` dengan `setMaxPageSize(20)` dan bangun dua endpoint di `/api/mutations` (`/offset` vs `/cursor`) atas 5 entri mutasi `BigDecimal`.
   *Kriteria selesai:* `PaginationAppTest` membuktikan parameter `?size=999` terpotong otomatis ke batas aman `20`, sementara pemanggilan dua kali `/cursor?limit=3` menyusuri seluruh lima mutasi tepat berurutan. Pembanding: [PaginationApp.java](./solusi/latihan-3/src/main/java/com/example/belajar/latihan3/PaginationApp.java) dan [penjelasan solusi](./solusi/latihan-3/README.md).

4. **[Tantangan] Path Segment Versioning Native Spring Framework 7 (`solusi/latihan-4`)**: Daftarkan `configurer.usePathSegment(1).addSupportedVersions("1.0", "2.0").setVersionRequired(true)` pada controller `/api/{version}/rates` dengan handler terpisah `version = "1.0"` dan `version = "2.0"`.
   *Kriteria selesai:* `PathVersionApiAppTest` mengonfirmasi `/api/1.0/rates` menyajikan v1, `/api/2.0/rates` menyajikan v2 dengan `tenorLabel` dan `currency`, serta `/api/3.0/rates` ditolak framework dengan HTTP `400 Bad Request`. Pembanding: [PathVersionApiApp.java](./solusi/latihan-4/src/main/java/com/example/belajar/latihan4/PathVersionApiApp.java) dan [penjelasan solusi](./solusi/latihan-4/README.md).

---

## Ringkasan

- Gunakan `@RestController`, `@PathVariable`, `@RequestParam`, `@RequestBody`, dan **[ResponseEntity](../../../05-lampiran/glosarium.md#responseentity)** untuk memancarkan status HTTP (`201 Created` + header `Location`, `404 Not Found`, `400 Bad Request`) secara eksplisit.
- Lindungi batas domain memakai **[DTO](../../../05-lampiran/glosarium.md#dto)** berbasis Java `record` dan **[mapping](../../../05-lampiran/glosarium.md#mapping)** manual (atau **[MapStruct](../../../05-lampiran/glosarium.md#mapstruct)** bila jumlah field besar), disertai serializer **[Jackson 3](../../../05-lampiran/glosarium.md#jackson-3)** (`tools.jackson.databind.*`, `non_null`, dan ISO-8601 bawaan).
- Terapkan **[offset pagination](../../../05-lampiran/glosarium.md#offset-pagination)** lewat `Pageable` yang dibatasi `maxPageSize` dan allow-list `Sort` untuk tabel admin, serta **[cursor pagination](../../../05-lampiran/glosarium.md#cursor-pagination)** ([keyset pagination](../../../05-lampiran/glosarium.md#keyset-pagination)) untuk daftar mutasi skala besar.
- Manfaatkan **[API versioning](../../../05-lampiran/glosarium.md#api-versioning)** native milik **Spring Framework 7** (`ApiVersionConfigurer` dan atribut `version` di `@GetMapping`) guna mendukung evolusi kontrak API yang bersih.

---

## Referensi resmi

- [Spring Framework 7 Reference — Web MVC Annotated Controllers & Native API Versioning](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-config/api-version.html)
- [Spring Boot Reference Documentation — Jackson 3 Integration & JSON Customization](https://docs.spring.io/spring-boot/reference/features/json.html)
- [Spring Data Commons Reference — `Pageable` & Web Support (`PageableHandlerMethodArgumentResolver`)](https://docs.spring.io/spring-data/commons/reference/repositories/core-extensions.html#core.web)
- [MapStruct Reference Guide — Type-Safe Bean Mapping](https://mapstruct.org/documentation/stable/reference/html/)

---

## Checkpoint capstone

Terapkan pola REST API Modul 20 ke arsitektur [Capstone Mini Core Banking (M1)](../../capstone-core-banking/README.md#9-fitur-per-milestone) milik **PT Bank Kenari Contoh**:

- [ ] Definisikan endpoint `/api/customers`, `/api/accounts`, dan `/api/transactions` sebagai `@RestController` yang menerima dan mengembalikan Java `record` DTO terpisah dari entity domain internal.
- [ ] Terapkan `ResponseEntity.created(location)` pada semua operasi pembuatan resource dan verifikasi tidak ada field sensitif/audit internal yang bocor ke respons JSON Jackson 3 (`non_null`).
- [ ] Tambahkan `Pageable` dengan batas `maxPageSize` serta sort allow-list atau endpoint cursor pagination pada histori mutasi transaksi `BigDecimal`.
- [ ] Aktifkan `ApiVersionConfigurer` pada konfigurasi WebMVC untuk menandai minimal versi `1.0` pada kontrak awal endpoint mutasi dan uji responsnya memakai `MockMvc`.

---

← [19 · Configuration & environment](../19-configuration-dan-environment/README.md) · [Bagian II](../README.md) · [Silabus](../../../SILABUS.md) · [21 · Validation, error handling & dokumentasi API](../21-validation-error-handling-dan-dokumentasi-api/README.md) →
