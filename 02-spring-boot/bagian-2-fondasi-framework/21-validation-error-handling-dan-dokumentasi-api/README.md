<!-- status:draft -->
# Modul 21 · Validation, error handling & dokumentasi API

> **Track:** Spring Boot (Java) · **Bagian II:** Fondasi framework · **Level:** Menengah · **Estimasi:** ±5 jam

Pada modul sebelumnya kamu sudah membangun endpoint REST dengan `@RestController`, `ResponseEntity`, konversi DTO menggunakan Jackson 3 serta `BigDecimal` tanpa pembulatan, pagination `Pageable`, dan API versioning bawaan Spring Framework 7. Di lingkungan produksi perbankan, endpoint tidak hanya menerima payload ideal. Nasabah atau sistem mitra dapat mengirim format nomor rekening yang keliru, menukar rekening asal dan tujuan dengan nomor yang sama, mengirim nominal transfer di bawah batas minimum atau dengan lebih dari dua digit desimal, maupun memicu kondisi domain seperti saldo tidak mencukupi dan duplikasi idempotency key.

Studi kasus **PT Bank Kenari Contoh (Bank Kenari)** pada modul ini mendemonstrasikan bagaimana Jakarta [Bean Validation](../../../05-lampiran/glosarium.md#bean-validation) memeriksa kontrak input sejak lapisan controller, bagaimana `@RestControllerAdvice` bersama `ResponseEntityExceptionHandler` menyatukan seluruh kegagalan validasi maupun error bisnis menjadi respons standar [Problem Details](../../../05-lampiran/glosarium.md#problem-details) ([RFC 9457](../../../05-lampiran/glosarium.md#rfc-9457)), serta bagaimana `springdoc-openapi` menerbitkan kontrak [OpenAPI](../../../05-lampiran/glosarium.md#openapi) dan [Swagger UI](../../../05-lampiran/glosarium.md#swagger-ui) langsung dari kode sumber.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, kamu mampu:

1. Menerapkan aturan Jakarta [Bean Validation](../../../05-lampiran/glosarium.md#bean-validation) pada Java `record` DTO (`@NotBlank`, `@Pattern`, `@NotNull`, `@DecimalMin`, `@Digits`, `@Size`) serta parameter `@PathVariable` menggunakan `@Validated` dan `@Valid`.
2. Merancang custom constraint annotation beserta `ConstraintValidator` baik untuk satu field (`@BankAccountNumber`) maupun validasi lintas-field pada level objek (`@DifferentAccounts`).
3. Membangun penanganan error terpusat dengan `@RestControllerAdvice` dan `ResponseEntityExceptionHandler` untuk menghasilkan respons [RFC 9457](../../../05-lampiran/glosarium.md#rfc-9457) (`application/problem+json`) yang konsisten pada status kode `400`, `404`, `409`, `422`, dan `500` tersanitasi.
4. Menyuntikkan `Clock` ke handler error dan service domain agar seluruh timestamp audit (`timestamp`, `processedAtUtc`) mudah diuji secara deterministik.
5. Menghasilkan spesifikasi OpenAPI 3 dan halaman Swagger UI pada Spring Boot 4.2.0 memakai `springdoc-openapi-starter-webmvc-ui` versi `3.2.1` serta anotasi `@Tag`, `@Operation`, `@ApiResponses`, dan `@Schema`.

## Konsep

### 1. Batas validasi sintaktis vs invariant perbankan

Setiap permintaan HTTP ke sistem inti perbankan harus melewati penyaringan bertahap sebelum diizinkan menyentuh saldo rekening maupun tabel transaksi. Membiarkan logika domain menebak atau memperbaiki data mentah hanya mencampuradukkan tanggung jawab protokol HTTP dengan integritas pembukuan:

- **Tahap 1 — Parsing HTTP dan Jackson 3**: memetakan badan JSON ke Java `record` `TransferRequest` (`BigDecimal`, `String`). Ketika klien mengirim payload JSON yang sintaksisnya cacat, kutip tidak tertutup, atau teks huruf ke field `BigDecimal`, `ResponseEntityExceptionHandler` menangkap `HttpMessageNotReadableException` di batas adapter web sebelum controller dipanggil dan mengubahnya menjadi `ProblemDetail` (`400 Bad Request`).
- **Tahap 2 — Jakarta Bean Validation (`@Valid` dan `@Validated`)**: mengevaluasi seluruh constraint anotasi secara deklaratif — baik constraint standar (`@NotBlank`, `@Pattern`, `@DecimalMin`, `@Digits`) maupun constraint buatan sendiri (`@BankAccountNumber`, `@DifferentAccounts`). Pemeriksaan ini murni statis terhadap isi objek request sehingga tidak menyentuh koneksi database maupun saldo rekening. Jika ada pelanggaran, Spring melempar `MethodArgumentNotValidException` (untuk `@RequestBody`) atau `HandlerMethodValidationException` / `ConstraintViolationException` (untuk `@PathVariable`, `@RequestParam`, atau method service).
- **Tahap 3 — Invariant bisnis domain**: dijalankan di dalam `TransferService` terhadap state rekening saat itu. Contohnya menolak rekening asal atau tujuan yang belum terdaftar (`404 Not Found`), idempotency `referenceId` yang sudah pernah diproses (`409 Conflict`), atau saldo rekening sumber lebih kecil daripada `amountIdr` (`422 Unprocessable Content`).

```mermaid
flowchart TD
  Client["Client HTTP JSON"] --> Jackson["Jackson 3 Deserializer"]
  Jackson -- "JSON rusak / tipe salah" --> Advice["@RestControllerAdvice (ResponseEntityExceptionHandler)"]
  Jackson -- "Valid JSON" --> BV{"Jakarta Bean Validation (@Valid / @Validated)"}
  BV -- "Gagal @BankAccountNumber / @DifferentAccounts" --> PD400["400 ProblemDetail + errors + timestamp"]
  BV -- "Lolos" --> Service["TransferService (BigDecimal + Clock)"]
  Service -- "Throw BankingDomainException" --> Advice
  Advice -- "ACCOUNT_NOT_FOUND" --> PD404["404 ProblemDetail (ACCOUNT_NOT_FOUND)"]
  Advice -- "DUPLICATE_REFERENCE" --> PD409["409 ProblemDetail (DUPLICATE_REFERENCE)"]
  Advice -- "INSUFFICIENT_BALANCE" --> PD422["422 ProblemDetail (INSUFFICIENT_BALANCE)"]
  Advice -- "Exception tak terduga" --> PD500["500 ProblemDetail tersanitasi"]
  Service -- "Sukses" --> Created201["201 Created + Location + TransferResponse"]
```

### 2. Jakarta Bean Validation pada Java record dan custom constraint

Pada Java 25, kontrak DTO hampir selalu dimodelkan sebagai `record` yang bersifat immutable dan ringkas. Jakarta Bean Validation versi modern mendukung penempatan anotasi validasi langsung pada komponen record (seperti `@NotBlank @BankAccountNumber String sourceAccount`), selama definisi `@Target` pada custom annotation mencantumkan `ElementType.RECORD_COMPONENT` di samping `ElementType.FIELD` dan `ElementType.PARAMETER`. Tanpa `ElementType.RECORD_COMPONENT`, anotasi validasi pada komponen record tidak dikenali secara konsisten, sementara ketiadaan `ElementType.PARAMETER` menghalangi pemakaiannya langsung di `@PathVariable` controller seperti `getAccount(@PathVariable @BankAccountNumber String accountNumber)`.

Ketika menulis `ConstraintValidator` untuk sebuah field tunggal seperti `@BankAccountNumber`, konvensi baku Jakarta Bean Validation mewajibkan `isValid(null, ctx)` (dan sering juga string kosong bila dipasangkan dengan `@NotBlank`) mengembalikan `true`. Tanggung jawab menolak nilai kosong atau null diserahkan sepenuhnya kepada anotasi `@NotBlank` atau `@NotNull` agar pesan error tidak ganda, tetap mudah dikomposisi, serta memberi fleksibilitas apabila suatu endpoint memiliki field opsional yang tetap harus cocok pola bila diisi.

Untuk aturan yang membandingkan lebih dari satu kolom sekaligus — seperti memastikan `sourceAccount` dan `targetAccount` tidak boleh identik pada transfer Bank Kenari — validasi tingkat field tidak memadai karena validator field hanya melihat satu `String` tanpa akses ke kolom sebelahnya. Karena itu, kita meletakkan anotasi `@DifferentAccounts` pada deklarasi tipe (`ElementType.TYPE`) tepat di atas definisi record `TransferRequest`. Di dalam `DifferentAccountsValidator`, pemanggilan `context.disableDefaultConstraintViolation()` lalu `.addPropertyNode("targetAccount").addConstraintViolation()` memetakan error tingkat objek ke nama properti spesifik `targetAccount`, sehingga respons JSON `errors` tetap seragam dengan error per field lain untuk disorot oleh komponen formulir frontend.

### 3. Perbedaan MethodArgumentNotValidException, HandlerMethodValidationException, dan ConstraintViolationException

Salah satu sumber kebingungan paling sering ketika membangun error handler di Spring Boot 4 adalah munculnya tiga jenis exception validasi berbeda bergantung pada letak parameter serta mekanisme aktivasi Bean Validation:

1. **`MethodArgumentNotValidException`**: dilempar oleh `RequestResponseBodyMethodProcessor` ketika objek `@RequestBody` gagal melewati `@Valid`. Rinciannya tersimpan rapi pada `ex.getBindingResult().getFieldErrors()` dan `getGlobalErrors()`.
2. **`HandlerMethodValidationException`**: mekanisme bawaan Spring Framework 6.1/7 untuk memvalidasi langsung parameter metode controller (`@PathVariable`, `@RequestParam`, `@RequestHeader`) tanpa perlu membuat AOP proxy penuh di sekitar bean controller. Saat `@PathVariable @BankAccountNumber String accountNumber` menerima string `"INVALID-ACC"`, exception inilah yang dilempar terlebih dahulu bila `@Validated` tidak memaksanya lewat AOP proxy klasik.
3. **`ConstraintViolationException`**: muncul ketika kelas controller atau service diberi `@Validated` sehingga interceptor AOP `MethodValidationInterceptor` mencegat pemanggilan method atau saat validasi dilakukan secara programatik melalui `jakarta.validation.Validator`.

Dengan menimpa `handleMethodArgumentNotValid` maupun `handleHandlerMethodValidationException` di dalam subclass `ResponseEntityExceptionHandler`, serta menambahkan `@ExceptionHandler(ConstraintViolationException.class)`, aplikasi Bank Kenari menjamin ketiga jalur validasi selalu menghasilkan payload `ProblemDetail` dengan struktur properti `type`, `title`, `status`, `errors`, dan `timestamp` yang identik tanpa celah format.

### 4. ProblemDetail RFC 9457 dan @RestControllerAdvice di Spring Boot 4

Mengaktifkan `spring.mvc.problemdetails.enabled: true` pada `application.yml` membuat Spring MVC menginstruksikan `DefaultHandlerExceptionResolver` / `ResponseEntityExceptionHandler` memformat seluruh exception internal framework (seperti `405 Method Not Allowed`, `415 Unsupported Media Type`, atau `404` rute statis) memakai objek `org.springframework.http.ProblemDetail` beserta media type `application/problem+json`. Untuk menyatukan error validasi, aturan bisnis perbankan, dan error infrastruktur tak terduga di satu tempat, kita mendeklarasikan kelas `@RestControllerAdvice` yang mewarisi `ResponseEntityExceptionHandler`.

Perhatikan empat prinsip desain penting pada `@RestControllerAdvice` untuk Bank Kenari:

- **Gunakan `sealed` domain exception**: mendeklarasikan `public sealed abstract class BankingDomainException permits AccountNotFoundException, DuplicateReferenceException, InsufficientBalanceException` membatasi subkelas exception domain secara ketat pada tingkat compiler sehingga tidak ada subkelas liar tanpa pemetaan status HTTP yang jelas.
- **Status kode `422` modern sesuai RFC 9110**: di Spring Framework 7 / Boot 4, istilah lama "Unprocessable Entity" digantikan standar RFC 9110 menjadi "Unprocessable Content". Memakai `HttpStatusCode.valueOf(422)` (atau `HttpStatus.UNPROCESSABLE_CONTENT`) menjaga kode bebas dari peringatan deprecation sekaligus tetap bernilai numerik `422`.
- **Sertakan `errorCode` dan `timestamp` deterministik**: properti ekstensi `problem.setProperty("errorCode", ex.getErrorCode())` memampukan klien seluler serta gateway partner menentukan langkah mitigasi (misalnya memberi tahu nasabah bahwa saldo kurang atau mengajukan retry aman pada referensi berbeda), sementara `Instant.now(clock)` memungkinkan bean `@Primary Clock` pada pengujian memverifikasi nilai `timestamp` persis hingga milidetik.
- **Sanitasi error `500` dan logging terstruktur**: handler `@ExceptionHandler(Exception.class)` menjadi pengaman akhir untuk `IllegalStateException`, kegagalan driver database, atau null error tak terduga. Stack trace dan pesan detail sistem (`CORE-LEDGER-DB-02`) hanya dicatat lewat `SLF4J Logger`, sedangkan respons HTTP hanya membalas detail netral yang aman bagi publik.

> [!NOTE]
> **Yang baru di versi berikutnya:** Pada Spring Boot 4 / Spring Framework 7, keluarga `ProblemDetail` bawaan bekerja langsung dengan encoder Jackson 3 (`tools.jackson.databind`) dan mengikuti konvensi RFC 9110 untuk status HTTP `422`. Untuk dokumentasi API interaktif, pastikan proyek Spring Boot 4 memakai `springdoc-openapi-starter-webmvc-ui` cabang `3.x` (di modul ini versi `3.2.1`), karena cabang `2.x` yang ditujukan bagi Spring Boot 3 masih mencari kelas Jackson 2 atau paket autoconfigure lama yang memicu `NoClassDefFoundError` saat startup.

### 5. Dokumentasi API otomatis dengan springdoc-openapi dan Swagger UI

Integrasi `springdoc-openapi-starter-webmvc-ui` memindai controller Spring MVC (`@RestController`, `@RequestMapping`, `@GetMapping`, `@PostMapping`), membaca aturan Jakarta Bean Validation (`@NotBlank`, `@Pattern`, `@DecimalMin`, `@Digits`, `@Size`), serta menggabungkan anotasi deklaratif `@Tag`, `@Operation`, `@ApiResponses`, dan `@Schema` untuk menghasilkan dokumen spesifikasi OpenAPI 3.1 pada `/v3/api-docs` serta halaman interaktif di `/swagger-ui.html`. Di proyek Spring Boot modern, setiap skema respons error `400`, `409`, dan `422` pada `@ApiResponse` ditautkan ke `content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class))` sehingga pengembang klien mengetahui persis format error RFC 9457 tanpa menebak-nebak.

Menggabungkan Bean Validation dengan OpenAPI memberikan satu sumber kebenaran (single source of truth yang terdokumentasi langsung dari kode): batas minimum `1000.00`, format `^TRX-\d{4}-\d{3}$`, dan panjang maksimal catatan `120` karakter langsung masuk ke definisi `components.schemas.TransferRequest`. Bila tim backend mengubah panjang maksimal atau pola regex di record `TransferRequest`, dokumen `/v3/api-docs` dan UI Swagger langsung ikut terbarukan pada kompilasi berikutnya. Untuk kebutuhan publikasi ke gateway API eksternal maupun pemeriksaan breaking change sebelum deployment, endpoint JSON OpenAPI juga dapat diunduh langsung dalam pipeline CI guna dibandingkan dengan spesifikasi rilis produksi sebelumnya secara otomatis.

| Aspek | Bean Validation (`@Valid`) | Domain Invariant (`TransferService`) |
| :--- | :--- | :--- |
| Scope pemeriksaan | Format field, rentang angka, korelasi properti input | Keberadaan rekening, saldo aktual, duplikasi referensi |
| Ketergantungan DB | Tidak ada (berjalan di memori terhadap DTO masuk) | Ya (membaca state saldo dan riwayat referensi) |
| Status kode kegagalan | `400 Bad Request` | `404 Not Found`, `409 Conflict`, `422 Unprocessable Content` |
| Lokasi definisi | Record DTO dan parameter `@PathVariable` / `@RequestParam` | Service domain beserta `sealed BankingDomainException` |

## Praktik

Mari bangun aplikasi perbankan **bank-validation** untuk **PT Bank Kenari Contoh (Bank Kenari)** berbasis Spring Boot `4.2.0` dan Java `25` yang menggunakan `BigDecimal` pada seluruh nominal uang serta `Clock` terinjeksi untuk seluruh stempel waktu audit.

### Langkah 1: Konfigurasi Maven pom.xml dan application.yml

Buat konfigurasi build pada [pom.xml](kode/bank-validation/pom.xml) dengan parent `spring-boot-starter-parent` `4.2.0`, starter validasi (`spring-boot-starter-validation` yang menyertakan Hibernate Validator serta Expression Language), dan `springdoc-openapi-starter-webmvc-ui` versi `3.2.1` yang sudah terkompilasi bagi ekosistem Jackson 3 dan Spring Framework 7:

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
    <artifactId>bank-validation</artifactId>
    <version>0.1.0-SNAPSHOT</version>
    <name>bank-validation</name>
    <description>Jakarta Bean Validation, ProblemDetail RFC 9457, dan OpenAPI Spring Boot 4 untuk Bank Kenari</description>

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
            <groupId>org.springdoc</groupId>
            <artifactId>springdoc-openapi-starter-webmvc-ui</artifactId>
            <version>3.2.1</version>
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

Aktifkan dukungan `ProblemDetail` bawaan Spring MVC bersama jalur endpoint OpenAPI pada [application.yml](kode/bank-validation/src/main/resources/application.yml):

```yaml
spring:
  application:
    name: bank-validation
  mvc:
    problemdetails:
      enabled: true

springdoc:
  api-docs:
    path: /v3/api-docs
  swagger-ui:
    path: /swagger-ui.html
```

Lalu daftarkan bean `Clock` serta metadata judul dan deskripsi `OpenAPI` di [OpenApiConfig.java](kode/bank-validation/src/main/java/com/example/belajar/validation/config/OpenApiConfig.java) bersama kelas utama [BankValidationApplication.java](kode/bank-validation/src/main/java/com/example/belajar/validation/BankValidationApplication.java):

```java
// File: bank-validation/src/main/java/com/example/belajar/validation/config/OpenApiConfig.java
package com.example.belajar.validation.config;

import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import java.time.Clock;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class OpenApiConfig {

    @Bean
    public Clock systemClock() {
        return Clock.systemUTC();
    }

    @Bean
    public OpenAPI bankKenariOpenApi() {
        return new OpenAPI()
                .info(new Info()
                        .title("PT Bank Kenari Contoh — Transfer & Account Validation API")
                        .version("v1")
                        .description("API transfer antar rekening Bank Kenari dengan Jakarta Bean Validation, ProblemDetail RFC 9457, dan springdoc-openapi 3."));
    }
}
```

### Langkah 2: Custom constraint annotation dan cross-field validator

Buat constraint field `@BankAccountNumber` di [BankAccountNumber.java](kode/bank-validation/src/main/java/com/example/belajar/validation/validation/BankAccountNumber.java) dan implementasinya di [BankAccountNumberValidator.java](kode/bank-validation/src/main/java/com/example/belajar/validation/validation/BankAccountNumberValidator.java). Perhatikan `ElementType.PARAMETER` dan `ElementType.RECORD_COMPONENT` disertakan agar anotasi berlaku baik di DTO record maupun pada parameter path controller. Di dalam `BankAccountNumberValidator`, pola regex `^KN-0[1-9]\d{6}$` membatasi nomor rekening khusus kode cabang resmi `01` sampai `09` yang diawali delapan karakter numerik, sekaligus memanggil `.trim()` terlebih dahulu sebelum pencocokan supaya spasi ujung yang tidak disengaja di formulir tidak mengacaukan pemeriksaan saat pengujian. Sementara itu, kembalian `true` ketika `value == null || value.isBlank()` memastikan `@BankAccountNumber` tetap bersifat modular dan menyerahkan pemeriksaan nilai wajib kepada `@NotBlank` pada komponen record terkait:

```java
// File: bank-validation/src/main/java/com/example/belajar/validation/validation/BankAccountNumber.java
package com.example.belajar.validation.validation;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;
import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

@Documented
@Constraint(validatedBy = BankAccountNumberValidator.class)
@Target({ ElementType.FIELD, ElementType.PARAMETER, ElementType.RECORD_COMPONENT })
@Retention(RetentionPolicy.RUNTIME)
public @interface BankAccountNumber {

    String message() default "Nomor rekening wajib berformat KN-<01..09><6 digit>, contoh KN-01000001.";

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};
}
```

```java
// File: bank-validation/src/main/java/com/example/belajar/validation/validation/BankAccountNumberValidator.java
package com.example.belajar.validation.validation;

import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import java.util.regex.Pattern;

public class BankAccountNumberValidator
        implements ConstraintValidator<BankAccountNumber, String> {

    private static final Pattern ACCOUNT_PATTERN = Pattern.compile("^KN-0[1-9]\\d{6}$");

    @Override
    public boolean isValid(String value, ConstraintValidatorContext context) {
        if (value == null || value.isBlank()) {
            return true;
        }
        return ACCOUNT_PATTERN.matcher(value.trim()).matches();
    }
}
```

Selanjutnya bangun constraint level kelas `@DifferentAccounts` pada [DifferentAccounts.java](kode/bank-validation/src/main/java/com/example/belajar/validation/validation/DifferentAccounts.java) beserta [DifferentAccountsValidator.java](kode/bank-validation/src/main/java/com/example/belajar/validation/validation/DifferentAccountsValidator.java) yang menempelkan pesan pelanggaran tepat ke field `targetAccount`:

```java
// File: bank-validation/src/main/java/com/example/belajar/validation/validation/DifferentAccounts.java
package com.example.belajar.validation.validation;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;
import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

@Documented
@Constraint(validatedBy = DifferentAccountsValidator.class)
@Target(ElementType.TYPE)
@Retention(RetentionPolicy.RUNTIME)
public @interface DifferentAccounts {

    String message() default "Rekening asal dan rekening tujuan transfer tidak boleh sama.";

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};
}
```

```java
// File: bank-validation/src/main/java/com/example/belajar/validation/validation/DifferentAccountsValidator.java
package com.example.belajar.validation.validation;

import com.example.belajar.validation.dto.TransferDtos.TransferRequest;
import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;

public class DifferentAccountsValidator
        implements ConstraintValidator<DifferentAccounts, TransferRequest> {

    @Override
    public boolean isValid(TransferRequest value, ConstraintValidatorContext context) {
        if (value == null || value.sourceAccount() == null || value.targetAccount() == null) {
            return true;
        }
        boolean distinct = !value.sourceAccount().trim().equalsIgnoreCase(value.targetAccount().trim());
        if (!distinct) {
            context.disableDefaultConstraintViolation();
            context.buildConstraintViolationWithTemplate(context.getDefaultConstraintMessageTemplate())
                    .addPropertyNode("targetAccount")
                    .addConstraintViolation();
        }
        return distinct;
    }
}
```

### Langkah 3: DTO BigDecimal, domain exception tertutup, dan TransferService

Deklarasikan `TransferDtos` pada [TransferDtos.java](kode/bank-validation/src/main/java/com/example/belajar/validation/dto/TransferDtos.java) dengan kombinasi Bean Validation dan anotasi `@Schema` untuk OpenAPI. Nominal `amountIdr` menggunakan `BigDecimal` dengan batas minimum `1000.00` dan maksimum dua angka desimal via `@Digits(integer = 14, fraction = 2)`:

```java
// File: bank-validation/src/main/java/com/example/belajar/validation/dto/TransferDtos.java
package com.example.belajar.validation.dto;

import com.example.belajar.validation.validation.BankAccountNumber;
import com.example.belajar.validation.validation.DifferentAccounts;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;

public final class TransferDtos {

    private TransferDtos() {}

    @DifferentAccounts
    @Schema(description = "Payload permintaan transfer antar rekening Bank Kenari")
    public record TransferRequest(
            @Schema(example = "TRX-2026-001", description = "ID referensi unik untuk idempotency")
            @NotBlank(message = "ReferenceId wajib diisi.")
            @Pattern(regexp = "^TRX-\\d{4}-\\d{3}$", message = "Format referenceId wajib 'TRX-YYYY-NNN'.")
            String referenceId,

            @Schema(example = "KN-01000001")
            @NotBlank(message = "Rekening asal wajib diisi.")
            @BankAccountNumber
            String sourceAccount,

            @Schema(example = "KN-02000002")
            @NotBlank(message = "Rekening tujuan wajib diisi.")
            @BankAccountNumber
            String targetAccount,

            @Schema(example = "150000.00", description = "Nominal transfer dalam rupiah BigDecimal")
            @NotNull(message = "Nominal transfer wajib diisi.")
            @DecimalMin(value = "1000.00", message = "Nominal transfer minimal Rp 1.000,00.")
            @Digits(integer = 14, fraction = 2, message = "Format nominal maksimal 14 digit bulat dan 2 digit desimal.")
            BigDecimal amountIdr,

            @Schema(example = "Pembayaran bahan bangunan cabang")
            @Size(max = 120, message = "Catatan maksimal 120 karakter.")
            String note) {}

    public record TransferResponse(
            String referenceId,
            String sourceAccount,
            String targetAccount,
            BigDecimal amountIdr,
            BigDecimal remainingBalanceIdr,
            Instant processedAtUtc) {}

    public record AccountSummaryResponse(
            String accountNumber,
            BigDecimal balanceIdr,
            String currency) {}
}
```

Definisikan hierarki `sealed` domain exception pada [BankingDomainException.java](kode/bank-validation/src/main/java/com/example/belajar/validation/domain/BankingDomainException.java) dan logika saldo rekening pada [TransferService.java](kode/bank-validation/src/main/java/com/example/belajar/validation/domain/TransferService.java). Perhatikan bahwa bila transfer gagal akibat saldo tidak mencukupi (`sourceBalance.compareTo(request.amountIdr()) < 0`), `referenceId` dicabut kembali dari `processedReferences` agar klien dapat memperbaiki nominal atau menambah saldo terlebih dahulu:

```java
// File: bank-validation/src/main/java/com/example/belajar/validation/domain/BankingDomainException.java
package com.example.belajar.validation.domain;

public sealed abstract class BankingDomainException extends RuntimeException
        permits AccountNotFoundException,
                DuplicateReferenceException,
                InsufficientBalanceException {

    private final String errorCode;

    protected BankingDomainException(String errorCode, String message) {
        super(message);
        this.errorCode = errorCode;
    }

    public String getErrorCode() {
        return errorCode;
    }
}

final class AccountNotFoundException extends BankingDomainException {
    AccountNotFoundException(String accountNumber) {
        super(
                "ACCOUNT_NOT_FOUND",
                "Rekening '" + accountNumber + "' tidak terdaftar di Bank Kenari.");
    }
}

final class DuplicateReferenceException extends BankingDomainException {
    DuplicateReferenceException(String referenceId) {
        super(
                "DUPLICATE_REFERENCE",
                "Referensi transfer '" + referenceId + "' sudah pernah diproses.");
    }
}

final class InsufficientBalanceException extends BankingDomainException {
    InsufficientBalanceException(String sourceAccount) {
        super(
                "INSUFFICIENT_BALANCE",
                "Saldo rekening '" + sourceAccount + "' tidak mencukupi untuk nominal transfer ini.");
    }
}
```

```java
// File: bank-validation/src/main/java/com/example/belajar/validation/domain/TransferService.java
package com.example.belajar.validation.domain;

import com.example.belajar.validation.dto.TransferDtos.AccountSummaryResponse;
import com.example.belajar.validation.dto.TransferDtos.TransferRequest;
import com.example.belajar.validation.dto.TransferDtos.TransferResponse;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Service;

@Service
public class TransferService {

    private final Clock clock;
    private final Map<String, BigDecimal> balances = new ConcurrentHashMap<>(Map.of(
            "KN-01000001", new BigDecimal("25000000.00"),
            "KN-02000002", new BigDecimal("7500000.00"),
            "KN-03000003", new BigDecimal("500000.00")
    ));
    private final Set<String> processedReferences = ConcurrentHashMap.newKeySet();

    public TransferService(Clock clock) {
        this.clock = clock;
    }

    public synchronized TransferResponse executeTransfer(TransferRequest request) {
        String source = request.sourceAccount().trim().toUpperCase();
        String target = request.targetAccount().trim().toUpperCase();
        String ref = request.referenceId().trim().toUpperCase();

        BigDecimal sourceBalance = balances.get(source);
        if (sourceBalance == null) {
            throw new AccountNotFoundException(source);
        }
        if (!balances.containsKey(target)) {
            throw new AccountNotFoundException(target);
        }
        if (!processedReferences.add(ref)) {
            throw new DuplicateReferenceException(ref);
        }
        if (sourceBalance.compareTo(request.amountIdr()) < 0) {
            processedReferences.remove(ref);
            throw new InsufficientBalanceException(source);
        }

        BigDecimal nextSource = sourceBalance.subtract(request.amountIdr());
        balances.put(source, nextSource);
        balances.computeIfPresent(target, (_, current) -> current.add(request.amountIdr()));

        return new TransferResponse(
                ref,
                source,
                target,
                request.amountIdr(),
                nextSource,
                Instant.now(clock));
    }

    public AccountSummaryResponse getAccount(String accountNumber) {
        String key = accountNumber.trim().toUpperCase();
        BigDecimal balance = balances.get(key);
        if (balance == null) {
            throw new AccountNotFoundException(key);
        }
        return new AccountSummaryResponse(key, balance, "IDR");
    }
}
```

### Langkah 4: Controller beranotasi OpenAPI dan @RestControllerAdvice terpusat

Bangun [TransferController.java](kode/bank-validation/src/main/java/com/example/belajar/validation/api/TransferController.java) dengan `@Validated`, `@Tag`, `@Operation`, `@ApiResponses`, validasi path parameter `@BankAccountNumber`, dan endpoint simulasi crash untuk menguji sanitasi error `500`:

```java
// File: bank-validation/src/main/java/com/example/belajar/validation/api/TransferController.java
package com.example.belajar.validation.api;

import com.example.belajar.validation.domain.TransferService;
import com.example.belajar.validation.dto.TransferDtos.AccountSummaryResponse;
import com.example.belajar.validation.dto.TransferDtos.TransferRequest;
import com.example.belajar.validation.dto.TransferDtos.TransferResponse;
import com.example.belajar.validation.validation.BankAccountNumber;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.net.URI;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@Validated
@RestController
@RequestMapping("/api/v1")
@Tag(name = "Transfer Bank Kenari", description = "Endpoint transfer dan saldo rekening PT Bank Kenari Contoh")
public class TransferController {

    private final TransferService transferService;

    public TransferController(TransferService transferService) {
        this.transferService = transferService;
    }

    @PostMapping("/transfers")
    @Operation(summary = "Menjalankan transfer antar rekening dengan Bean Validation")
    @ApiResponses({
        @ApiResponse(responseCode = "201", description = "Transfer berhasil diproses"),
        @ApiResponse(
                responseCode = "400",
                description = "Input gagal Bean Validation",
                content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class))),
        @ApiResponse(
                responseCode = "409",
                description = "Duplikasi referenceId",
                content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class))),
        @ApiResponse(
                responseCode = "422",
                description = "Saldo rekening asal tidak mencukupi",
                content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    })
    public ResponseEntity<TransferResponse> transfer(@Valid @RequestBody TransferRequest request) {
        TransferResponse created = transferService.executeTransfer(request);
        return ResponseEntity
                .created(URI.create("/api/v1/transfers/" + created.referenceId()))
                .body(created);
    }

    @GetMapping("/accounts/{accountNumber}")
    @Operation(summary = "Memeriksa saldo rekening dengan validasi parameter path @BankAccountNumber")
    public ResponseEntity<AccountSummaryResponse> getAccount(
            @PathVariable @BankAccountNumber String accountNumber) {
        return ResponseEntity.ok(transferService.getAccount(accountNumber));
    }

    @PostMapping("/diagnostics/crash")
    @Operation(summary = "Simulasi error server untuk verifikasi ProblemDetail 500 tersanitasi")
    public ResponseEntity<Void> simulateCrash() {
        throw new IllegalStateException("Koneksi internal CORE-LEDGER-DB-02 gagal (rahasia).");
    }
}
```

Selanjutnya selesaikan handler terpusat pada [GlobalProblemExceptionHandler.java](kode/bank-validation/src/main/java/com/example/belajar/validation/api/GlobalProblemExceptionHandler.java) yang menangani validasi `@RequestBody`, validasi method atau path parameter, `BankingDomainException`, serta fallback `Exception.class`. Di dalam `handleMethodArgumentNotValid`, seluruh `FieldError` dan `ObjectError` dikumpulkan ke struktur `Map<String, List<String>>` terurut (`LinkedHashMap`) lalu ditempel ke properti `errors` di `ProblemDetail`. Memanggil `handleExceptionInternal(...)` milik kelas induk `ResponseEntityExceptionHandler` memastikan Spring otomatis menggunakan media type `application/problem+json` serta mempertahankan header HTTP yang relevan.

Demikian pula pada `handleBankingDomainException`, pola switch expression Java modern memetakan tiga subkelas `sealed` domain exception secara tepat ke `404 Not Found`, `409 Conflict`, atau `HttpStatusCode.valueOf(422)` tanpa menyisakan celah penanganan tak terduga. Sementara itu, `handleUnexpectedException` mencatat rincian exception lengkap beserta stack trace ke logger SLF4J di server dan hanya mengirim pesan netral yang aman ke klien sehingga topologi sistem perbankan (`CORE-LEDGER-DB-02`) tetap rahasia. Properti `timestamp` yang diambil dari bean `Clock` ikut ditulis ke seluruh kategori respons agar audit log gateway dan frontend memiliki acuan waktu UTC yang seragam:

```java
// File: bank-validation/src/main/java/com/example/belajar/validation/api/GlobalProblemExceptionHandler.java
package com.example.belajar.validation.api;

import com.example.belajar.validation.domain.BankingDomainException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.ConstraintViolationException;
import java.net.URI;
import java.time.Clock;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.FieldError;
import org.springframework.validation.ObjectError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

@RestControllerAdvice
public class GlobalProblemExceptionHandler extends ResponseEntityExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalProblemExceptionHandler.class);
    private final Clock clock;

    public GlobalProblemExceptionHandler(Clock clock) {
        this.clock = clock;
    }

    @Override
    protected ResponseEntity<Object> handleMethodArgumentNotValid(
            MethodArgumentNotValidException ex,
            HttpHeaders headers,
            HttpStatusCode status,
            WebRequest request) {

        Map<String, List<String>> errors = new LinkedHashMap<>();
        for (FieldError fieldError : ex.getBindingResult().getFieldErrors()) {
            errors.computeIfAbsent(fieldError.getField(), _ -> new java.util.ArrayList<>())
                    .add(fieldError.getDefaultMessage());
        }
        for (ObjectError globalError : ex.getBindingResult().getGlobalErrors()) {
            errors.computeIfAbsent(globalError.getObjectName(), _ -> new java.util.ArrayList<>())
                    .add(globalError.getDefaultMessage());
        }

        ProblemDetail problem = ProblemDetail.forStatusAndDetail(
                HttpStatus.BAD_REQUEST,
                "Permintaan gagal melewati Jakarta Bean Validation.");
        problem.setType(URI.create("https://errors.bankkenari.id/validation-failed"));
        problem.setTitle("Validasi input gagal");
        problem.setProperty("timestamp", Instant.now(clock));
        problem.setProperty("errors", errors);

        return handleExceptionInternal(ex, problem, headers, HttpStatus.BAD_REQUEST, request);
    }

    @Override
    protected ResponseEntity<Object> handleHandlerMethodValidationException(
            HandlerMethodValidationException ex,
            HttpHeaders headers,
            HttpStatusCode status,
            WebRequest request) {

        List<String> messages = ex.getParameterValidationResults().stream()
                .flatMap(r -> r.getResolvableErrors().stream())
                .map(err -> err.getDefaultMessage() != null ? err.getDefaultMessage() : "Parameter tidak valid.")
                .toList();

        ProblemDetail problem = ProblemDetail.forStatusAndDetail(
                HttpStatus.BAD_REQUEST,
                "Parameter endpoint tidak memenuhi syarat validasi.");
        problem.setType(URI.create("https://errors.bankkenari.id/validation-failed"));
        problem.setTitle("Validasi parameter gagal");
        problem.setProperty("timestamp", Instant.now(clock));
        problem.setProperty("errors", Map.of("parameter", messages));

        return handleExceptionInternal(ex, problem, headers, HttpStatus.BAD_REQUEST, request);
    }

    @ExceptionHandler(ConstraintViolationException.class)
    public ProblemDetail handleConstraintViolation(
            ConstraintViolationException ex,
            HttpServletRequest request) {

        Map<String, List<String>> errors = new LinkedHashMap<>();
        ex.getConstraintViolations().forEach(violation ->
                errors.computeIfAbsent(
                                violation.getPropertyPath().toString(),
                                _ -> new java.util.ArrayList<>())
                        .add(violation.getMessage()));

        ProblemDetail problem = ProblemDetail.forStatusAndDetail(
                HttpStatus.BAD_REQUEST,
                "Constraint validasi method tidak terpenuhi.");
        problem.setType(URI.create("https://errors.bankkenari.id/validation-failed"));
        problem.setTitle("Validasi parameter gagal");
        problem.setInstance(URI.create(request.getRequestURI()));
        problem.setProperty("timestamp", Instant.now(clock));
        problem.setProperty("errors", errors);
        return problem;
    }

    @ExceptionHandler(BankingDomainException.class)
    public ProblemDetail handleBankingDomainException(
            BankingDomainException ex,
            HttpServletRequest request) {

        HttpStatusCode status = switch (ex.getErrorCode()) {
            case "ACCOUNT_NOT_FOUND" -> HttpStatus.NOT_FOUND;
            case "DUPLICATE_REFERENCE" -> HttpStatus.CONFLICT;
            case "INSUFFICIENT_BALANCE" -> HttpStatusCode.valueOf(422);
            default -> HttpStatus.BAD_REQUEST;
        };

        ProblemDetail problem = ProblemDetail.forStatusAndDetail(status, ex.getMessage());
        problem.setType(URI.create("https://errors.bankkenari.id/" + ex.getErrorCode().toLowerCase()));
        problem.setTitle("Aturan perbankan tidak terpenuhi");
        problem.setInstance(URI.create(request.getRequestURI()));
        problem.setProperty("errorCode", ex.getErrorCode());
        problem.setProperty("timestamp", Instant.now(clock));
        return problem;
    }

    @ExceptionHandler(Exception.class)
    public ProblemDetail handleUnexpectedException(
            Exception ex,
            HttpServletRequest request) {

        log.error("Kegagalan tak terduga pada {} {}", request.getMethod(), request.getRequestURI(), ex);

        // Detail internal sengaja disembunyikan dari respons publik.
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(
                HttpStatus.INTERNAL_SERVER_ERROR,
                "Terjadi kegagalan tak terduga pada sistem perbankan. Hubungi tim operasi Bank Kenari.");
        problem.setType(URI.create("https://errors.bankkenari.id/internal-error"));
        problem.setTitle("Kesalahan internal server");
        problem.setInstance(URI.create(request.getRequestURI()));
        problem.setProperty("timestamp", Instant.now(clock));
        return problem;
    }
}
```

### Langkah 5: Pengujian MockMvc untuk Bean Validation, ProblemDetail, dan OpenAPI

Tulis rangkaian test integrasi lengkap di [BankValidationApplicationTests.java](kode/bank-validation/src/test/java/com/example/belajar/validation/BankValidationApplicationTests.java) dengan `@TestConfiguration` `@Primary Clock` agar timestamp tetap deterministik di setiap eksekusi CI, lalu uji validasi `400`, status domain `404`/`409`/`422`, error internal tersanitasi `500`, `/v3/api-docs`, serta `/swagger-ui/index.html`:

```java
// File: bank-validation/src/test/java/com/example/belajar/validation/BankValidationApplicationTests.java
package com.example.belajar.validation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class BankValidationApplicationTests {

    @TestConfiguration
    static class FixedClockConfig {
        @Bean
        @Primary
        Clock fixedTestClock() {
            return Clock.fixed(Instant.parse("2026-04-20T09:15:00Z"), ZoneOffset.UTC);
        }
    }

    @Autowired
    private MockMvc mockMvc;

    @Test
    void menolakBeanValidationDanCustomConstraintSebagaiProblemDetail400() throws Exception {
        String invalidJson = """
                {
                  "referenceId": "BAD-REF",
                  "sourceAccount": "XX-999",
                  "targetAccount": "XX-999",
                  "amountIdr": 500.00,
                  "note": "Uji error"
                }
                """;

        mockMvc.perform(post("/api/v1/transfers")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(invalidJson))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.errors.referenceId").isArray())
                .andExpect(jsonPath("$.errors.sourceAccount").isArray())
                .andExpect(jsonPath("$.errors.amountIdr").isArray())
                .andExpect(jsonPath("$.timestamp").value("2026-04-20T09:15:00Z"));
    }

    @Test
    void menolakRekeningAsalDanTujuanKembarDenganDifferentAccounts() throws Exception {
        String sameAccountsJson = """
                {
                  "referenceId": "TRX-2026-011",
                  "sourceAccount": "KN-01000001",
                  "targetAccount": "KN-01000001",
                  "amountIdr": 10000.00
                }
                """;

        mockMvc.perform(post("/api/v1/transfers")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(sameAccountsJson))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.errors.targetAccount[0]")
                        .value("Rekening asal dan rekening tujuan transfer tidak boleh sama."));
    }

    @Test
    void menolakParameterPathInvalidDengan400ProblemDetail() throws Exception {
        mockMvc.perform(get("/api/v1/accounts/INVALID-ACC"))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.errors").exists());
    }

    @Test
    void memprosesTransferValidLaluMemetakan404_409_422_Dan500Tersanitasi() throws Exception {
        String validJson = """
                {
                  "referenceId": "TRX-2026-101",
                  "sourceAccount": "KN-01000001",
                  "targetAccount": "KN-02000002",
                  "amountIdr": 250000.00,
                  "note": "Setoran cabang"
                }
                """;

        mockMvc.perform(post("/api/v1/transfers")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(validJson))
                .andExpect(status().isCreated())
                .andExpect(header().string("Location", "/api/v1/transfers/TRX-2026-101"))
                .andExpect(jsonPath("$.processedAtUtc").value("2026-04-20T09:15:00Z"))
                .andExpect(jsonPath("$.remainingBalanceIdr").value(24750000.00));

        // 409 Duplikat referenceId
        mockMvc.perform(post("/api/v1/transfers")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(validJson))
                .andExpect(status().isConflict())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.errorCode").value("DUPLICATE_REFERENCE"));

        // 422 Saldo tidak cukup
        String overdraftJson = """
                {
                  "referenceId": "TRX-2026-102",
                  "sourceAccount": "KN-03000003",
                  "targetAccount": "KN-02000002",
                  "amountIdr": 900000.00
                }
                """;
        mockMvc.perform(post("/api/v1/transfers")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(overdraftJson))
                .andExpect(status().is(422))
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.errorCode").value("INSUFFICIENT_BALANCE"));

        // 404 Rekening tidak terdaftar
        mockMvc.perform(get("/api/v1/accounts/KN-09999999"))
                .andExpect(status().isNotFound())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.errorCode").value("ACCOUNT_NOT_FOUND"));

        // 500 Tersanitasi tanpa kebocoran pesan internal
        String crashBody = mockMvc.perform(post("/api/v1/diagnostics/crash"))
                .andExpect(status().isInternalServerError())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andReturn()
                .getResponse()
                .getContentAsString();
        assertThat(crashBody).doesNotContain("CORE-LEDGER-DB-02");
    }

    @Test
    void menyajikanDokumenOpenApiDanSwaggerUi() throws Exception {
        mockMvc.perform(get("/v3/api-docs"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.info.title").value("PT Bank Kenari Contoh — Transfer & Account Validation API"))
                .andExpect(jsonPath("$.paths['/api/v1/transfers']").exists())
                .andExpect(jsonPath("$.components.schemas.TransferRequest").exists());

        mockMvc.perform(get("/swagger-ui/index.html"))
                .andExpect(status().isOk());
    }
}
```

Jalankan verifikasi Maven wrapper untuk proyek utama beserta keempat modul latihan melalui PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Skrip [uji.ps1](kode/uji.ps1) memeriksa proyek utama `bank-validation` serta solusi `latihan-1..4`, memastikan JDK 25 terdeteksi melalui `Resolve-Jdk25Bin`, lalu membersihkan folder `target` di setiap subproyek secara otomatis agar artefak `.class` dan `.jar` tidak tertinggal di pohon Git. Saat menjalankan aplikasi secara lokal (`.\mvnw.cmd spring-boot:run`), buka `http://localhost:8080/swagger-ui.html` untuk menguji payload secara interaktif lewat Swagger UI atau unduh kontrak JSON di `http://localhost:8080/v3/api-docs` guna melihat seluruh constraint Bean Validation yang telah diterjemahkan menjadi skema OpenAPI 3.

Pada rangkaian pengujian integrasi `BankValidationApplicationTests`, bean `Clock.fixed(...)` didaftarkan memakai `@Primary` di dalam `@TestConfiguration` agar timestamp audit `processedAtUtc` dan `timestamp` pada `ProblemDetail` bernilai konstan `2026-04-20T09:15:00Z`. Setiap pengujian memverifikasi baik status HTTP, media type `application/problem+json`, daftar properti `errors`, header `Location` pada `201 Created`, sanitasi kebocoran string `CORE-LEDGER-DB-02` pada `500`, maupun kelengkapan skema `TransferRequest` dan operasi transfer di `/v3/api-docs`. Dalam skenario CI tim backend Bank Kenari, cara pengujian terpadu ini memastikan aturan validasi, pesan error terstandar, dan dokumentasi API selalu diuji bersama sebagai satu kesatuan kontrak rilis.

## Konvensi & best practice production

1. **Bedakan validasi input DTO (`400`) dari pelanggaran aturan domain (`422` / `409`)**: jangan membungkus validasi format string atau pola rekening ke dalam logika service, dan sebaliknya jangan memaksa pemeriksaan saldo atau pengecekan unik database berjalan di Bean Validation yang seharusnya murni memeriksa bentuk input statis.
2. **Warisi `ResponseEntityExceptionHandler` pada `@RestControllerAdvice`**: membiarkan exception MVC standar (seperti method `DELETE` pada rute `POST`-only, parameter hilang, atau payload JSON rusak) otomatis ikut menghasilkan `ProblemDetail` RFC 9457 tanpa perlu menulis puluhan handler duplikat di proyek.
3. **Kembalikan `true` untuk nilai `null` pada `ConstraintValidator` khusus field**: biarkan `@NotBlank` atau `@NotNull` yang memeriksa keberadaan nilai agar pesan error konsisten dan komposisional bila suatu hari sebuah field dibuat opsional atau dipakai ulang pada DTO pembaruan parsial.
4. **Sertakan `errorCode` stabil dan `timestamp` UTC terstandar**: selain field baku `type`, `title`, `status`, `detail`, dan `instance`, tambahan properti `errorCode` menjaga klien seluler tetap berfungsi meski teks pesan diubah tim produk, sedangkan `timestamp` dari bean `Clock` memudahkan audit rekonsiliasi serta testing deterministik tanpa bergantung pada jam OS server pengujian.
5. **Nonaktifkan Swagger UI pada profil production publik untuk API internal**: atur `springdoc.swagger-ui.enabled=false` dan `springdoc.api-docs.enabled=false` pada profil `prod` di API privat agar peta seluruh endpoint tidak terekspos secara bebas di internet, sementara artefak OpenAPI untuk mitra diterbitkan lewat pipeline CI/CD setelah peninjauan rilis.
6. **Gunakan `BigDecimal` dengan `@Digits` dan `@DecimalMin` sejak kontrak request**: menolak nominal yang memiliki pecahan sub-sen berlebih atau nilai kurang dari batas transfer minimum mencegah anomali pembulatan sebelum memasuki pembukuan ledger maupun perhitungan komisi harian.
7. **Tetapkan bahasa dan kunci error konsisten lintas microservice**: pastikan seluruh layanan perbankan memakai pola nama properti tambahan seragam (`errors`, `errorCode`, `timestamp`) serta awalan URI `type` terorganisasi supaya portal pengembang dan library interceptor klien bisa membaca respons error tanpa logika khusus per layanan.

> [!IMPORTANT]
> **Di production:** Jangan aktifkan `server.error.include-stacktrace=always` atau `server.error.include-message=always` pada lingkungan production. Pengaturan tersebut memaparkan struktur paket internal, versi library, dan pesan pengecekan SQL ketika kegagalan `500` terjadi, yang langsung dimanfaatkan pemindai kerentanan otomatis untuk memetakan celah sistem backend.

## Kesalahan umum (anti-pattern)

1. **Lupa menyertakan `ElementType.RECORD_COMPONENT` pada custom constraint untuk Java `record`**: tanpa target tersebut, anotasi validasi hanya terpasang pada parameter constructor atau gagal dikenali oleh refleksi Hibernate Validator, sehingga validator tidak pernah berjalan di runtime.
2. **Menggunakan `@Valid` pada parameter `@PathVariable` tanpa memeriksa baik `HandlerMethodValidationException` maupun `ConstraintViolationException`**: pada Spring Boot 4 / Spring Framework 7, kegagalan validasi parameter path memicu `HandlerMethodValidationException` secara bawaan; jika handler hanya mendengarkan `ConstraintViolationException`, respons kembali ke `500` atau format bawaan tanpa properti `errors`.
3. **Menangkap `Exception.class` di `@RestControllerAdvice` tanpa mewarisi `ResponseEntityExceptionHandler`**: penangkap catch-all yang naif akan menelan error framework seperti `HttpRequestMethodNotSupportedException` (`405`) atau `NoResourceFoundException` (`404`) lalu membalasnya sebagai `500 Internal Server Error`!
4. **Menaruh `@Min` atau `@Max` untuk memvalidasi presisi desimal `BigDecimal`**: `@Min` hanya mengecek nilai minimum integer, sedangkan aturan batas atas pecahan dua digit di pembukuan rupiah wajib memakai `@DecimalMin` bersama `@Digits(integer = 14, fraction = 2)`.
5. **Memakai `springdoc-openapi` v2 pada proyek Spring Boot 4**: memicu konflik biner Jackson 3 (`tools.jackson`) dengan kelas Jackson 2 (`com.fasterxml.jackson`) saat konteks Spring melakukan startup.
6. **Menelan exception atau lupa mencabut kunci idempotency saat terjadi rollback domain**: bila `processedReferences.add(ref)` tetap dipertahankan padahal transfer ditolak karena saldo kurang (`422`), percobaan ulang klien setelah mengisi saldo akan keliru ditolak sebagai `409 Conflict`.

> [!WARNING]
> **Jebakan:** Di dalam validator level objek `@DifferentAccounts`, jika kamu lupa memanggil `context.disableDefaultConstraintViolation()` beserta `.addPropertyNode("targetAccount")`, Jakarta Bean Validation melaporkan kesalahan ke `getGlobalErrors()` dengan kunci nama objek `transferRequest`, bukan di bawah kunci field `targetAccount`. Selalu arahkan property node secara eksplisit agar frontend dapat menyorot input field yang benar.

## Di dunia nyata

Pendekatan validasi deklaratif, error RFC 9457, dan spesifikasi OpenAPI pada modul ini menjadi tulang punggung integrasi sistem keuangan modern:

- **Standar Open Banking (BI SNAP & PSD2 Eropa)**: mensyaratkan payload error konsisten berisikan kode error bisnis mesin-baca (`errorCode` / response code terstandar), stempel waktu presisi ISO 8601 UTC (`Clock`), serta spesifikasi OpenAPI tervalidasi agar ratusan bank mitra dan penyedia dompet digital dapat melakukan sertifikasi integrasi otomatis di lingkungan sandbox sebelum produksi.
- **Sistem Core Banking & Payment Switch Skala Besar**: menerapkan idempotency guard (`DUPLICATE_REFERENCE` `409 Conflict`) di depan pencatatan ledger `BigDecimal`, memakai custom validator untuk format nomor rekening antar cabang (`@BankAccountNumber`), serta memastikan kegagalan sistem seperti timeout clearing bank selalu direkam lengkap ke log terpusat sementara mitra hanya menerima status `500` atau `503` terstruktur tanpa kebocoran rincian jaringan internal.
- **Platform Keuangan Perusahaan seperti PT Bank Kenari Contoh**: mempublikasikan dokumen `/v3/api-docs` sebagai kontrak tunggal antara tim backend Java 25, tim QA otomatisasi API, dan tim frontend web/mobile sehingga perubahan syarat minimal transfer atau aturan format nomor rekening langsung terlihat pada pengujian integrasi CI maupun Swagger UI dan mencegah ketidaksesuaian integrasi antartim. Selain itu, penggunaan `Clock` sebagai bean Spring menjamin seluruh tim mampu mereproduksi skenario keterlambatan atau pemotongan tanggal transaksi lintas zona waktu dengan presisi hingga milidetik, termasuk saat melakukan audit pencocokan ledger malam hari dan verifikasi pesan error berkode stabil lintas lingkungan pengembangan hingga produksi.

## Latihan

Kerjakan keempat latihan bertahap di direktori `solusi/` dan bandingkan desainmu dengan pembahasannya:

1. **[Dasar] Bean Validation standar untuk setoran `BigDecimal`** — Bangun endpoint `POST /deposits` yang memvalidasi pola kode slip (`DEP-NNNN`) serta nominal rupiah menggunakan `@DecimalMin("10000.00")` dan `@Digits(integer = 14, fraction = 2)`. Bandingkan desainmu dengan [pembahasan solusi latihan 1](solusi/latihan-1/README.md).
2. **[Menengah] Custom constraint `@BranchCode` dan class-level `@ValidPeriod`** — Implementasikan dua constraint kustom untuk query laporan mutasi rekening cabang `JKT`/`BDG`/`SBY` beserta validasi rentang tanggal `toDate >= fromDate`. Pelajari alasannya di [pembahasan solusi latihan 2](solusi/latihan-2/README.md).
3. **[Menengah] `@RestControllerAdvice` menghasilkan `ProblemDetail` RFC 9457** — Buat handler terpusat untuk `DailyLimitException` berstatus `422` (`HttpStatusCode.valueOf(422)`) dan fallback `500` tanpa membocorkan string internal `Secret vault`. Bandingkan dengan [pembahasan solusi latihan 3](solusi/latihan-3/README.md).
4. **[Tantangan] `springdoc-openapi` 3.2.1 terverifikasi via MockMvc** — Tambahkan anotasi `@Tag`, `@Operation`, dan `@Schema` pada endpoint informasi produk tabungan, lalu pastikan `/v3/api-docs` menghasilkan komponen skema `SavingsProduct` beserta path yang benar. Tinjau penjelasannya di [pembahasan solusi latihan 4](solusi/latihan-4/README.md).

## Ringkasan

- Jakarta Bean Validation memvalidasi struktur dan batasan format input pada Java `record` DTO via `@Valid` maupun parameter controller via `@Validated` sebelum logika bisnis berjalan.
- Custom constraint annotation membutuhkan `ElementType.RECORD_COMPONENT` dan `ElementType.PARAMETER` agar kompatibel dengan Java 25 record dan parameter `@PathVariable`, mengembalikan `true` saat nilai bernilai `null`, serta mengarahkan `.addPropertyNode(...)` untuk validasi lintas-field supaya kunci pesan tetap jelas di properti `errors`.
- Mewarisi `ResponseEntityExceptionHandler` di `@RestControllerAdvice` menyatukan error validasi (`MethodArgumentNotValidException`, `HandlerMethodValidationException`, dan `ConstraintViolationException`), error domain tertutup (`404`, `409`, `422`), error MVC standar, dan fallback `500` tersanitasi ke format `ProblemDetail` RFC 9457 dengan media type `application/problem+json`.
- `springdoc-openapi-starter-webmvc-ui` versi `3.2.1` kompatibel penuh dengan Spring Boot `4.2.0` serta Jackson 3 dan membangkitkan spesifikasi `/v3/api-docs` maupun Swagger UI langsung dari kode controller, `@Schema`, dan constraint validasi sehingga kontrak API tetap sinkron sepanjang siklus pengembangan.

## Referensi resmi

- [Spring Framework Documentation — MVC Problem Details (RFC 9457)](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-ann-rest-exceptions.html)
- [Spring Framework Documentation — Validation](https://docs.spring.io/spring-framework/reference/core/validation/beanvalidation.html)
- [Spring Boot Reference Documentation — Error Handling](https://docs.spring.io/spring-boot/reference/web/servlet.html#web.servlet.spring-mvc.error-handling)
- [springdoc-openapi Official Documentation](https://springdoc.org/)
- [Jakarta Bean Validation Specification](https://beanvalidation.org/)

## Checkpoint capstone

Penerapan Jakarta Bean Validation pada nominal `BigDecimal`, custom constraint rekening bank, `ProblemDetail` RFC 9457 via `@RestControllerAdvice`, dan dokumentasi `springdoc-openapi` pada modul ini menyempurnakan kontrak API milestone pertama pada [Capstone Mini Core Banking (M1)](../../capstone-core-banking/README.md#9-fitur-per-milestone). Sebelum melangkah ke Modul 22 untuk mempelajari request pipeline dan cross-cutting concerns (Filter, HandlerInterceptor, AOP, dan observability HTTP), pastikan sistem inti perbankanmu memenuhi seluruh kriteria kualitas berikut di lingkungan lokal maupun CI, termasuk konsistensi seluruh format `ProblemDetail` pada error validasi maupun bisnis serta kelengkapan metadata OpenAPI dan sanitasi error tak terduga agar kontrak layanan tetap aman dan mudah diaudit.

*Kriteria selesai:* setiap endpoint transfer dan rekening sudah memvalidasi format rekening, nominal `BigDecimal`, dan aturan lintas-field via Bean Validation; seluruh kegagalan (`400`, `404`, `409`, `422`, `500`) mengembalikan media type `application/problem+json` lengkap dengan `errorCode` dan `timestamp` UTC tanpa membocorkan stack trace; dokumen `/v3/api-docs` dan `/swagger-ui/index.html` aktif sempurna; dan seluruh 5 pemeriksaan di `kode/uji.ps1` lulus tanpa error.

---

← [20 · REST API: routing, DTO, pagination & versioning](../20-rest-api-routing-dto-pagination-dan-versioning/README.md) · [Bagian II](../README.md) · [Silabus](../../../SILABUS.md) · [22 · Request pipeline & cross-cutting concerns](../22-request-pipeline-dan-cross-cutting-concerns/README.md) →
