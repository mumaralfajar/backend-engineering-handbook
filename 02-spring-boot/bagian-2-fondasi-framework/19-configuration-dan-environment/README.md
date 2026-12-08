<!-- status:draft -->
# Modul 19 · Configuration & environment

> **Track:** Spring Boot (Java) · **Bagian II:** Fondasi framework · **Level:** Menengah · **Estimasi:** ±4 jam
>
> **Prasyarat:** [Modul 18 · Dependency Injection & IoC](../18-dependency-injection-dan-ioc/README.md)

Di Modul 18 kita melihat bagaimana `ApplicationContext` di Spring Boot 4.2 merangkai komponen layanan transfer **PT Bank Kenari Contoh** (**Bank Kenari**) lewat `@Configuration`, `@Profile`, dan `@ConditionalOnProperty`. Namun, aplikasi perbankan nyata tidak sekadar menyala-matikan bean—ia memikul puluhan parameter kebijakan keuangan (`minTransferIdr`, `maxDailyLimitIdr`, `flatIdr`), alamat endpoint gateway BI-FAST yang berbeda di tiap klaster, hingga kunci API rahasia yang wajib dipisahkan dari kode sumber agar satu artefak `.jar` atau Docker image yang persis sama dapat dipromosikan dari laptop developer, QA, hingga klaster Kubernetes production. Di modul ini kita mendalami **[externalized configuration](../../../05-lampiran/glosarium.md#externalized-configuration)** Spring Boot 4.2.0: perbandingan `application.yml` vs `.properties`, pengelolaan profil multi-environment, urutan prioritas properti termasuk `configtree:`, penyusunan **[ConfigurationProperties](../../../05-lampiran/glosarium.md#configuration-properties)** berbasis Java `record` immutable lengkap dengan **[relaxed binding](../../../05-lampiran/glosarium.md#relaxed-binding)** serta validasi **[fail-fast](../../../05-lampiran/glosarium.md#fail-fast)**, keterbatasan `@Value`, hingga strategi **[secret management](../../../05-lampiran/glosarium.md#secret-management)** lewat environment variable dan pengantar **[Vault](../../../05-lampiran/glosarium.md#vault)**.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Memilih format `application.yml` secara tepat dibandingkan `.properties` serta memahami aturan kutipan string desimal dan struktur hierarkinya.
2. Memisahkan setelan lokal, staging, dan production memakai **[profile](../../../05-lampiran/glosarium.md#profile)** (`application-{profile}.yml`, `spring.profiles.active`, `@ActiveProfiles`) sesuai disiplin **[Twelve-Factor App](../../../05-lampiran/glosarium.md#twelve-factor-app)**.
3. Menjelaskan urutan prioritas resmi properti Spring Boot mulai dari berkas internal JAR hingga **[environment variable](../../../05-lampiran/glosarium.md#environment-variable)** (`SystemEnvironmentPropertySource`), argumen CLI, dan import `configtree:`.
4. Mengganti injeksi `@Value` yang rapuh menjadi Java `record` beranotasi **`@ConfigurationProperties`** beserta `@Validated`, `@DecimalMin`, `@AssertTrue`, dan `@ConfigurationPropertiesScan` agar konfigurasi rusak berhenti seketika saat startup.
5. Mengelola rahasia aplikasi secara aman tanpa membocorkannya ke YAML maupun Git melalui environment placeholder `${...}`, volume secret `configtree:`, serta memahami alur kerja **HashiCorp Vault**.

## Konsep

### Masalah yang diselesaikan

Sistem perbankan **Bank Kenari** mengatur batas minimum transfer BI-FAST (`10000.00` IDR), batas harian transaksi (`250000000.00` IDR di production vs `50000000.00` IDR di dev), tarif biaya administrasi (`2500.00` IDR), timeout HTTP ke mitra, dan `apiKey` otentikasi gateway eksternal. Apabila setiap `@Service` mengambil nilainya dengan `@Value("${bank.transfer.min-transfer-idr}")` atau menaruh `https://bifast.bankkenari.example` di dalam kode Java, tiga kegagalan produksi segera terjadi:

1. **Kesalahan konfigurasi baru terdeteksi terlambat**: typo nama properti pada salah satu service tidak selalu terlihat saat build; lebih berbahaya lagi bila `minTransferIdr` terisi lebih besar daripada `maxDailyLimitIdr` tetapi aplikasi tetap menyala lalu menolak seluruh transfer nasabah secara acak di jam sibuk.
2. **Duplikasi file build per lingkungan**: bila alamat database atau endpoint gateway ditanam di dalam kode, tim terpaksa membangun ulang `.jar` berbeda untuk QA dan Production sehingga apa yang diuji di Staging belum tentu identik dengan biner yang naik ke Production.
3. **Rahasia terbocor ke repositori Git atau citra Docker**: menulis kunci API mitra atau sandi kliring ke dalam `application.yml` berarti siapa pun yang memiliki akses baca ke Git repository atau artefak build otomatis memiliki akses penuh ke kanal transaksi produksi.

Spring Boot memecahkan seluruh masalah di atas lewat **Environment Abstraction** yang menyatukan berbagai sumber properti menurut hierarki prioritas baku serta mesin **Binder** yang mengikatkan nilai tersebut ke objek Java bertipe kuat dan tervalidasi sebelum port HTTP dibuka.

### `application.yml` vs `application.properties`

Spring Boot mendukung dua format bawaan di `src/main/resources/`: `application.properties` (pasangan datar `kunci=nilai`) dan **`application.yml`** (YAML hierarkis). Keduanya diproses ke struktur tree internal `PropertySource` yang setara, namun untuk konfigurasi berukuran menengah ke atas **YAML (`application.yml`) menjadi standar industri** karena menghilangkan pengulangan prefix berkali-kali, membuat pengelompokan daftar (`list`) dan objek bersarang (`bank.transfer.fee.flat-idr`) mudah dipindai mata, serta mendukung dokumen multi-profile di dalam satu file dengan pemisah tiga tanda hubung (`---`) bila dibutuhkan.

Ada dua kehati-hatian khusus saat menulis YAML di sistem perbankan:
- **Jangan pernah memakai karakter tab (`\t`) untuk indentasi YAML**: selalu gunakan dua spasi konsisten agar parser SnakeYAML tidak melempar syntax error saat startup.
- **Bungkus nilai uang desimal atau kode berawalan nol dengan tanda kutip (`"10000.00"`, `"0019"`)**: YAML mentah bisa menafsirkan `0019` sebagai bilangan oktal atau membuang nol di belakang koma pada `10000.00` menjadi `double` sebelum diikat ke `BigDecimal`. Mengutipnya sebagai string memastikan `BigDecimal` dikonversi persis dari teks `"10000.00"` tanpa kehilangan skala presisi.

### Urutan Prioritas Properti & Externalized Configuration

Saat `SpringApplication.run(...)` memulai server, Spring Boot mengumpulkan seluruh `PropertySource` ke dalam `ConfigurableEnvironment`. **Sumber yang berada lebih tinggi dalam rantai mengalahkan sumber di bawahnya**, sehingga tim operasional selalu bisa menimpa konfigurasi aplikasi dari luar JAR tanpa membongkar kode.

```mermaid
flowchart LR
    S1["1. application.yml<br/>(Default dalam JAR)"] --> S2["2. application-{profile}.yml<br/>(dev / staging / prod)"]
    S2 --> S3["3. External Config Import<br/>(configtree: / Vault / file luar JAR)"]
    S3 --> S4["4. OS Environment Variables<br/>(SystemEnvironmentPropertySource)"]
    S4 --> S5["5. Java System Properties (-D)<br/>& CLI Args (--key=val)"]
    S5 -->|"Relaxed Binding + Bean Validation"| CP["@ConfigurationProperties Record<br/>Siap di-inject ke @Service & Controller"]
```

Berikut urutan prioritas praktis yang wajib dikuasai setiap developer Spring Boot (diurutkan dari yang **paling lemah** ke yang **paling kuat** menimpa nilai di bawahnya):

| Lapis Prioritas | Sumber Properti | Contoh Penggunaan Nyata |
|---|---|---|
| **1 (Paling Lemah)** | Default argumen di `@ConfigurationProperties` atau `application.yml` di dalam JAR | Batas timeout default `5000` ms, currency `IDR`, konfigurasi aman tanpa rahasia |
| **2** | File spesifik profil `application-{profile}.yml` (internal lalu eksternal) | Endpoint sandbox `localhost:8090` pada `application-dev.yml` vs domain produksi pada `application-prod.yml` |
| **3** | Externalized file / **`spring.config.import`** (`file:./config/`, `configtree:`, `vault://`) | Volume Kubernetes Secret mount `/vault/secrets/` atau berkas override operasional di luar container |
| **4** | **OS Environment Variables** | `BANK_TRANSFER_MAX_DAILY_LIMIT_IDR=750000000.00` dan `BANK_GATEWAY_API_KEY=...` di klaster production |
| **5** | Java System Properties (`-D...`) & `@SpringBootTest(properties = ...)` | Override cepat saat meluncurkan JVM atau mengisolasi nilai skenario spesifik di test integrasi |
| **6 (Paling Kuat)** | **Command-line Arguments** (`--server.port=8081`) | Penyesuaian darurat sesekali saat menjalankan biner `.jar` di terminal |

Perhatikan cara kerja **environment variable** di Spring Boot lewat `SystemEnvironmentPropertySource` bersama **[relaxed binding](../../../05-lampiran/glosarium.md#relaxed-binding)**. Di Linux dan Kubernetes, nama environment variable hanya boleh memakai huruf kapital, angka, dan underscore (`_`). Karena itu Spring Boot memetakan berbagai variasi penulisan key ke properti Java yang sama:
- Kebab-case YAML: `bank.transfer.max-daily-limit-idr`
- Camel-case JSON/Java: `bank.transfer.maxDailyLimitIdr`
- Environment variable OS: `BANK_TRANSFER_MAX_DAILY_LIMIT_IDR`

Satu jebakan penting ketika menulis test memakai `ApplicationContextRunner`: helper `.withPropertyValues(...)` memasukkan properti ke `InlinedTestProperties` (`MapPropertySource` biasa), bukan ke `SystemEnvironmentPropertySource`! Karena itu, apabila Anda ingin menguji konversi huruf besar + underscore gaya environment variable OS (`BANK_TRANSFER_MAX_DAILY_LIMIT_IDR`), daftarkan sumber `new SystemEnvironmentPropertySource(...)` melalui `.withInitializer(...)` seperti yang kita praktikkan pada test Modul 19 agar pengujian mencerminkan perilaku runtime OS sebenarnya.

> [!NOTE]
> **Yang baru di versi berikutnya:** Pada **Spring Boot 3.4 hingga 4.2** (`Java 25`), pemrosesan `spring.config.import` makin terstruktur dengan dukungan validasi dini file import yang hilang (fail-fast default tanpa harus menyembunyikan error kecuali ditandai awalan eksplisit `optional:`), dukungan profil berlapis **Profile Groups** (`spring.profiles.group.prod-id`), serta kompilasi **Ahead-of-Time (AOT)** yang membangkitkan metadata binding `@ConfigurationProperties` statis pada waktu build agar Native Image menyala dalam hitungan milidetik.

### Profiles: Memisahkan `dev`, `staging`, dan `prod` Tanpa Duplikasi Binary

Fitur **`Profile`** mengizinkan satu biner `.jar` mengubah konfigurasi aktif secara bersih cukup dengan mengganti satu nilai lingkungan (`SPRING_PROFILES_ACTIVE=prod` di production atau `@ActiveProfiles("dev")` pada test integrasi). Ketika profil `dev` menyala, Spring Boot memuat `application.yml` terlebih dahulu, lalu menimpa kunci-kunci yang didefinisikan di `application-dev.yml` sementara kunci lain yang tidak disebut di file profil tetap diwarisi dari `application.yml`.

Di proyek nyata Bank Kenari, hindari memakai terlalu banyak profil mikro yang bertumpuk membingungkan. Biasakan cukup tiga profil lingkungan standar (`local`/`dev`, `staging`, `prod`) dan gunakan **`Profile Groups`** apabila beberapa modul fitur perlu ikut aktif bersama satu profil klaster utama (misalnya grup `prod` otomatis mengaktifkan sub-profil `prod-metrics` dan `prod-audit`).

### `@ConfigurationProperties` + Bean Validation vs `@Value`

Di aplikasi legacy Java sering kita temui injeksi properti memakai anotasi `@Value`:

```java
// Rapuh: jika salah satu key terlewat atau berantai kompleks, test unit dan validasi jadi repot.
@Value("${bank.transfer.min-transfer-idr}")
private BigDecimal minTransferIdr;
```

Mengapa `@ConfigurationProperties` dengan Java `record` lebih unggul daripada `@Value` untuk kode produksi?

| Aspek Desain | `@Value("${...}")` | `@ConfigurationProperties` (`record` + `@Validated`) |
|---|---|---|
| **Immutability & Constructor** | Memaksa field terpisah atau constructor panjang dengan banyak argumen bertipe sama (`String`, `BigDecimal`) | Mengelompokkan satu domain properti menjadi **`record` immutable** yang ringkas dan dapat langsung dibuat dengan `new` saat unit test |
| **Relaxed Binding** | **Tidak didukung** — nama placeholder `${...}` harus persis sama karakter demi karakter | Mendukung penuh `kebab-case`, `camelCase`, dan `UPPER_SNAKE_CASE` OS env var |
| **Nested Structure & List** | Sangat kaku untuk map/list atau nested schedule (`fee.flatIdr`) | Mengikat struktur bersarang dan `record` turunan secara native + `@Valid` bertingkat |
| **Validasi Startup & IDE Metadata** | Baru gagal saat binding tipe; validasi lintas-field sulit diungkapkan | Terintegrasi dengan Jakarta Bean Validation (`@NotBlank`, `@DecimalMin`, `@AssertTrue`) dan fail-fast via `BindValidationException` |

Ketika `@ConfigurationPropertiesScan` ditaruh pada kelas utama `@SpringBootApplication`, Spring Boot otomatis memindai seluruh class/record `@ConfigurationProperties` di bawah package akar tanpa perlu mendaftarkan `@EnableConfigurationProperties(...)` satu per satu. Saat dikombinasikan dengan dependency `spring-boot-starter-validation` (Hibernate Validator) dan anotasi **`@Validated`**, container mengevaluasi seluruh constraint deklaratif tepat ketika aplikasi startup (`BindValidationException`)—menerapkan prinsip **[fail-fast](../../../05-lampiran/glosarium.md#fail-fast)** 100% deterministik.

### Secrets: Environment Variable, `configtree:`, dan Pengantar HashiCorp Vault

Bagaimana cara aman memasok rahasia (`apiKey` BI-FAST, password PostgreSQL, secret JWT) ke Spring Boot? Dalam arsitektur perbankan **Bank Kenari**, tidak ada satu pun kredensial asli yang disimpan ke file `application-prod.yml` di repository Git. Ada tiga jalur pasokan rahasia yang lazim dipakai sesuai skala tim dan regulasi audit infrastruktur:

1. **Environment Variable dengan Placeholder Default Kosong (`${BANK_GATEWAY_API_KEY:}`)**: file `application-prod.yml` boleh ditulis dengan ekspresi placeholder `${BANK_GATEWAY_API_KEY:}` tanpa menyimpan nilainya. Bila operator lupa menyuntikkan variabel `BANK_GATEWAY_API_KEY` di deployment klaster, `@NotBlank` pada `BankGatewayProperties` otomatis memicu `BindValidationException` dan menggagalkan pod sebelum melayani lalu lintas!
2. **Mounted Secret Directory (`spring.config.import=configtree:/run/secrets/`)**: beberapa tim keamanan menghindari menaruh rahasia di environment variable (karena kadang terbaca lewat crash dump `/proc/<pid>/environ` atau perintah diagnostik `env` kontainer). Kubernetes Secrets dan Vault Agent Injector dapat memasang setiap rahasia sebagai file individu di disk memory-backed (`tmpfs`), misalnya berkas `/vault/secrets/bank/gateway/api-key`. Dengan menulis `spring.config.import=configtree:/vault/secrets/` (perhatikan tanda garis miring `/` di akhir jalur!), Spring Boot memetakan struktur direktori langsung ke nama properti berhierarki titik sekaligus membersihkan newline penutup di akhir file secara otomatis.
3. **Pengantar **[Vault](../../../05-lampiran/glosarium.md#vault)** (HashiCorp Vault)**: pada skala multi-layanan enterprise (dibahas tuntas pada Modul 41 Security & Observability lanjut), **Spring Cloud Vault** memungkinkan aplikasi melakukan otentikasi ke klaster HashiCorp Vault memakai identitas Kubernetes ServiceAccount saat startup (`spring.config.import=vault://`), mengambil rahasia terenkripsi dari memori tanpa pernah mendarat ke disk lokal, serta **merotasi kredensial database secara dinamis** dengan TTL pendek agar kebocoran rahasia tidak berlaku selamanya.

Selain ketiga jalur tersebut, saat menjalankan aplikasi di laptop lokal selama pengembangan aktif, tim sering memanfaatkan Spring Boot `spring.config.import=optional:file:./.env.local.yml` yang dimasukkan ke `.gitignore`, atau meluncurkan JAR memakai flag CLI eksternal agar konfigurasi sensitif tidak ikut ter-commit ke branch Git.

### Alur Resolusi Konfigurasi Saat Boot Aplikasi

Ketika JVM menjalankan `BankConfigApplication.main(...)`, urutan langkah internal Spring Boot dalam menyiapkan konfigurasi terlihat rapi:
1. `ConfigDataEnvironmentPostProcessor` membaca `application.yml`, mengaktifkan daftar `spring.profiles.active`, memuat `application-{profile}.yml`, lalu mengimpor `configtree:` atau `vault://` sebelum bean aplikasi pertama diciptakan.
2. `SystemEnvironmentPropertySource` membaca variabel lingkungan OS dan mengizinkan **relaxed binding** antara underscore huruf kapital dan nama field Java `record`.
3. `ConfigurationPropertiesBindingPostProcessor` beserta `ConfigurationPropertiesValidator` mengikat seluruh properti ke record immutable dan langsung mengeksekusi Hibernate Validator sebelum endpoint `ConfigDemoController` menerima satu permintaan pun.

---

## Praktik

Pada praktik ini, kita merakit project **Spring Boot 4.2.0** (`Java 25`) bernama `bank-config` untuk sistem kliring **Bank Kenari**, mempraktikkan profil multi-environment `dev`/`prod`, `@ConfigurationProperties` Java `record` immutable bersarang dengan validasi `BigDecimal` + `@AssertTrue`, placeholder secret yang aman, mocking MockMvc + `@ActiveProfiles("dev")`, serta pengujian relaxed binding OS env var menggunakan `SystemEnvironmentPropertySource` di `ApplicationContextRunner`.

> [!NOTE]
> Seluruh kode aplikasi dan empat solusi latihan berjenjang tersedia lengkap pada `./kode/bank-config` dan `./solusi/`. Jalankan `pwsh -NoProfile -File .\kode\uji.ps1` untuk mengeksekusi seluruh rangkaian Maven test secara otomatis.

### Langkah 1 · Menyiapkan `pom.xml`, Maven Wrapper, dan Konfigurasi YAML Multi-Profil

Pada manifest `pom.xml`, sertakan **`spring-boot-starter-validation`** di samping `spring-boot-starter-webmvc` agar mesin Jakarta Bean Validation aktif mengawal setiap `@ConfigurationProperties` beranotasi `@Validated`. Tanpa starter validasi ini di classpath, anotasi `@DecimalMin`, `@NotBlank`, dan `@AssertTrue` pada bean konfigurasi akan terlewati diam-diam tanpa memicu penolakan saat startup!

Buat `kode/bank-config/pom.xml`:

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
    <artifactId>bank-config</artifactId>
    <version>0.1.0-SNAPSHOT</version>
    <name>bank-config</name>
    <description>Contoh Configuration dan Externalized Config di Spring Boot 4.2.0 untuk Bank Kenari</description>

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

Sekarang siapkan tiga berkas YAML di `src/main/resources/`: `application.yml` sebagai konfigurasi dasar netral (mengandalkan placeholder `${BANK_GATEWAY_API_KEY:}` sehingga tanpa environment variable atau profil `dev`, secret dianggap kosong dan ditolak oleh validator), `application-dev.yml` untuk pengembangan lokal yang memakai simulator endpoint `localhost:8090`, dan `application-prod.yml` untuk klaster production:

```yaml
spring:
  application:
    name: bank-config-api
  threads:
    virtual:
      enabled: true

bank:
  transfer:
    currency: IDR
    min-transfer-idr: "10000.00"
    max-daily-limit-idr: "250000000.00"
    fee:
      flat-idr: "2500.00"
  gateway:
    endpoint-url: https://bifast.bankkenari.example
    timeout-ms: 5000
    api-key: ${BANK_GATEWAY_API_KEY:}
```

```yaml
bank:
  transfer:
    max-daily-limit-idr: "50000000.00"
  gateway:
    endpoint-url: http://localhost:8090/bifast-sim
    timeout-ms: 1500
    api-key: dev-local-placeholder-token
```

```yaml
bank:
  transfer:
    max-daily-limit-idr: "1000000000.00"
    fee:
      flat-idr: "2500.00"
  gateway:
    endpoint-url: https://bifast.bankkenari.example
    timeout-ms: 4000
    api-key: ${BANK_GATEWAY_API_KEY:}
```

Perhatikan bagaimana di `application-dev.yml` dan `application-prod.yml`, seluruh angka nominal (`"50000000.00"`, `"1000000000.00"`, `"2500.00"`) ditulis terbungkus kutip string agar YAML tidak pernah mengonversinya menjadi bilangan floating-point `double` biner sebelum masuk ke converter `BigDecimal` Spring Boot.

### Langkah 2 · Menyusun Entrypoint & Record `@ConfigurationProperties` Tervalidasi

Buat `BankConfigApplication.java` lengkap dengan `@ConfigurationPropertiesScan` dan bean `Clock.systemUTC()`, lalu definisikan dua record immutable (`BankTransferProperties` dan `BankGatewayProperties`) di bawah paket `props/`. Notice bagaimana `FeeSchedule` sebagai record bersarang ikut divalidasi berkat `@Valid @NotNull FeeSchedule fee`, sementara metode `@AssertTrue isLimitRangeValid()` memastikan batas harian transaksi tidak pernah jatuh lebih rendah daripada nominal minimal transfer!

```java
// File: bank-config/src/main/java/com/example/belajar/configdemo/BankConfigApplication.java
package com.example.belajar.configdemo;

import java.time.Clock;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;
import org.springframework.context.annotation.Bean;

@SpringBootApplication
@ConfigurationPropertiesScan
public class BankConfigApplication {

    public static void main(String[] args) {
        SpringApplication.run(BankConfigApplication.class, args);
    }

    @Bean
    public Clock systemClock() {
        return Clock.systemUTC();
    }
}
```

```java
// File: bank-config/src/main/java/com/example/belajar/configdemo/props/BankTransferProperties.java
package com.example.belajar.configdemo.props;

import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

@ConfigurationProperties(prefix = "bank.transfer")
@Validated
public record BankTransferProperties(
        @NotBlank String currency,
        @NotNull @DecimalMin("10000.00") BigDecimal minTransferIdr,
        @NotNull @DecimalMin("100000.00") BigDecimal maxDailyLimitIdr,
        @Valid @NotNull FeeSchedule fee
) {
    public record FeeSchedule(
            @NotNull @DecimalMin("0.00") BigDecimal flatIdr
    ) {
    }

    @AssertTrue(message = "maxDailyLimitIdr harus lebih besar atau sama dengan minTransferIdr")
    public boolean isLimitRangeValid() {
        return minTransferIdr == null
                || maxDailyLimitIdr == null
                || maxDailyLimitIdr.compareTo(minTransferIdr) >= 0;
    }
}
```

```java
// File: bank-config/src/main/java/com/example/belajar/configdemo/props/BankGatewayProperties.java
package com.example.belajar.configdemo.props;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

@ConfigurationProperties(prefix = "bank.gateway")
@Validated
public record BankGatewayProperties(
        @NotBlank String endpointUrl,
        @Min(100) @Max(30000) int timeoutMs,
        @NotBlank String apiKey
) {
    public boolean hasConfiguredApiKey() {
        return apiKey != null && !apiKey.isBlank();
    }
}
```

Perhatikan guard `minTransferIdr == null || maxDailyLimitIdr == null` di dalam `isLimitRangeValid()`: pola pertahanan kecil ini mencegah `NullPointerException` apabila salah satu properti kebetulan kosong saat Bean Validation mengevaluasi semua constraint secara paralel—kegagalan properti kosong tetap dilaporkan bersih oleh anotasi `@NotNull`.

### Langkah 3 · Menyusun Service Kalkulasi `BigDecimal` & Endpoint REST Masking Rahasia

Di langkah ini kita menyuntikkan kedua bean `@ConfigurationProperties` bersama `Clock` ke `TransferQuoteService` dan `ConfigDemoController`. Perhatikan bagaimana `ConfigSummary` tidak pernah menyertakan field `apiKey` secara langsung, melainkan hanya memanggil `gatewayProps.hasConfiguredApiKey()` sebagai boolean aman.

```java
// File: bank-config/src/main/java/com/example/belajar/configdemo/service/TransferQuoteService.java
package com.example.belajar.configdemo.service;

import com.example.belajar.configdemo.props.BankTransferProperties;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Instant;
import org.springframework.stereotype.Service;

@Service
public class TransferQuoteService {

    private final BankTransferProperties transferProps;
    private final Clock clock;

    public TransferQuoteService(BankTransferProperties transferProps, Clock clock) {
        this.transferProps = transferProps;
        this.clock = clock;
    }

    public TransferQuote calculateQuote(BigDecimal amountIdr) {
        if (amountIdr.compareTo(transferProps.minTransferIdr()) < 0) {
            throw new IllegalArgumentException(
                    "Nominal transfer di bawah batas minimum: " + transferProps.minTransferIdr());
        }
        if (amountIdr.compareTo(transferProps.maxDailyLimitIdr()) > 0) {
            throw new IllegalArgumentException(
                    "Nominal transfer melebihi batas harian: " + transferProps.maxDailyLimitIdr());
        }

        BigDecimal fee = transferProps.fee().flatIdr().setScale(2, RoundingMode.HALF_UP);
        BigDecimal totalDebit = amountIdr.setScale(2, RoundingMode.HALF_UP).add(fee);

        return new TransferQuote(
                transferProps.currency(),
                amountIdr.setScale(2, RoundingMode.HALF_UP),
                fee,
                totalDebit,
                Instant.now(clock)
        );
    }

    public record TransferQuote(
            String currency,
            BigDecimal principalIdr,
            BigDecimal feeIdr,
            BigDecimal totalDebitIdr,
            Instant quotedAtUtc
    ) {
    }
}
```

```java
// File: bank-config/src/main/java/com/example/belajar/configdemo/api/ConfigDemoController.java
package com.example.belajar.configdemo.api;

import com.example.belajar.configdemo.props.BankGatewayProperties;
import com.example.belajar.configdemo.props.BankTransferProperties;
import com.example.belajar.configdemo.service.TransferQuoteService;
import com.example.belajar.configdemo.service.TransferQuoteService.TransferQuote;
import java.math.BigDecimal;
import org.springframework.core.env.Environment;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/config")
public class ConfigDemoController {

    private final BankTransferProperties transferProps;
    private final BankGatewayProperties gatewayProps;
    private final TransferQuoteService quoteService;
    private final Environment environment;

    public ConfigDemoController(
            BankTransferProperties transferProps,
            BankGatewayProperties gatewayProps,
            TransferQuoteService quoteService,
            Environment environment
    ) {
        this.transferProps = transferProps;
        this.gatewayProps = gatewayProps;
        this.quoteService = quoteService;
        this.environment = environment;
    }

    @GetMapping("/summary")
    public ConfigSummary getSummary() {
        return new ConfigSummary(
                environment.getActiveProfiles(),
                transferProps.currency(),
                transferProps.minTransferIdr(),
                transferProps.maxDailyLimitIdr(),
                transferProps.fee().flatIdr(),
                gatewayProps.endpointUrl(),
                gatewayProps.timeoutMs(),
                gatewayProps.hasConfiguredApiKey()
        );
    }

    @GetMapping("/quote")
    public ResponseEntity<Object> calculateQuote(@RequestParam BigDecimal amountIdr) {
        try {
            TransferQuote quote = quoteService.calculateQuote(amountIdr);
            return ResponseEntity.ok(quote);
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(new ErrorBody(ex.getMessage()));
        }
    }

    public record ConfigSummary(
            String[] activeProfiles,
            String currency,
            BigDecimal minTransferIdr,
            BigDecimal maxDailyLimitIdr,
            BigDecimal flatFeeIdr,
            String gatewayEndpoint,
            int timeoutMs,
            boolean hasApiKey
    ) {
    }

    public record ErrorBody(String error) {
    }
}
```

Perhatikan dua mekanisme penting di dalam controller dan service di atas:
- **Validasi runtime vs startup**: aturan global yang bergantung pada konfigurasi (`minTransferIdr <= maxDailyLimitIdr` dan keberadaan `apiKey`) sudah diverifikasi satu kali di startup lewat `@Validated` agar bean rusak ditolak sebelum server menyala. Sebaliknya, batas dinamis terhadap input pengguna (`amountIdr` per transaksi HTTP `/quote`) tetap diperiksa di method domain `calculateQuote(...)` dan mengembalikan respons HTTP `400 Bad Request` yang ramah ketika melanggar limit profil aktif.
- **Masking di lapisan transport DTO**: `ConfigSummary` sama sekali tidak memiliki field `String apiKey`; hanya status kesiapan boolean `hasApiKey` yang diekspos sehingga operator dapat memastikan secret sudah terpasang tanpa pernah membuka isi kredensial ke jaringan atau log JSON HTTP.

### Langkah 4 · Menulis Pengujian `@SpringBootTest`, `@ActiveProfiles`, Relaxed Binding, dan `BindValidationException`

Pada kelas pengujian `BankConfigApplicationTests`, perhatikan dua teknik krusial Spring Boot 4.2:
1. Ketika kelas test memuat inner `@Configuration static class PropertiesOnlyTestConfig` untuk kebutuhan `ApplicationContextRunner`, kita wajib menulis **`@SpringBootTest(classes = BankConfigApplication.class)`** secara eksplisit agar `@SpringBootTest` tidak mengira `PropertiesOnlyTestConfig` sebagai pengganti komponen aplikasi utama (yang akan mengakibatkan controller `ConfigDemoController` tidak ter-scan).
2. Saat menyimulasikan environment variable OS (`BANK_TRANSFER_MAX_DAILY_LIMIT_IDR`), gunakan **`SystemEnvironmentPropertySource`** di `runner.withInitializer(...)` agar mesin relaxed binding Spring Boot menerjemahkan underscore kapital menjadi properti hierarki persis seperti saat berjalan di Linux/Docker.

```java
// File: bank-config/src/test/java/com/example/belajar/configdemo/BankConfigApplicationTests.java
package com.example.belajar.configdemo;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.example.belajar.configdemo.props.BankGatewayProperties;
import com.example.belajar.configdemo.props.BankTransferProperties;
import java.math.BigDecimal;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.context.properties.bind.validation.BindValidationException;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.SystemEnvironmentPropertySource;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest(classes = BankConfigApplication.class)
@AutoConfigureMockMvc
@ActiveProfiles("dev")
class BankConfigApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Configuration
    @EnableConfigurationProperties({BankTransferProperties.class, BankGatewayProperties.class})
    static class PropertiesOnlyTestConfig {
    }

    private final ApplicationContextRunner runner = new ApplicationContextRunner()
            .withUserConfiguration(PropertiesOnlyTestConfig.class);

    @Test
    void devProfile_MengaktifkanOverrideDanMenyembunyikanNilaiSecret() throws Exception {
        String responseBody = mockMvc.perform(get("/api/v1/config/summary"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.activeProfiles[0]").value("dev"))
                .andExpect(jsonPath("$.currency").value("IDR"))
                .andExpect(jsonPath("$.maxDailyLimitIdr").value(50000000.00))
                .andExpect(jsonPath("$.gatewayEndpoint").value("http://localhost:8090/bifast-sim"))
                .andExpect(jsonPath("$.hasApiKey").value(true))
                .andReturn()
                .getResponse()
                .getContentAsString();

        assertThat(responseBody).doesNotContain("dev-local-placeholder-token");
    }

    @Test
    void quoteEndpoint_MenghitungBiayaFlatBigDecimalDenganBatasProfilAktif() throws Exception {
        mockMvc.perform(get("/api/v1/config/quote").param("amountIdr", "500000.00"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.feeIdr").value(2500.00))
                .andExpect(jsonPath("$.totalDebitIdr").value(502500.00));

        mockMvc.perform(get("/api/v1/config/quote").param("amountIdr", "9000.00"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").exists());
    }

    @Test
    void relaxedBindingDanValidasiStartup_MemeriksaRentangDanSecretWajib() {
        runner.withInitializer(ctx -> ctx.getEnvironment().getPropertySources().addFirst(
                        new SystemEnvironmentPropertySource(
                                "simulatedOsEnv",
                                Map.of("BANK_TRANSFER_MAX_DAILY_LIMIT_IDR", "750000000.00"))))
                .withPropertyValues(
                        "bank.transfer.currency=IDR",
                        "bank.transfer.minTransferIdr=10000.00",
                        "bank.transfer.fee.flat-idr=2500.00",
                        "bank.gateway.endpoint-url=https://bifast.bankkenari.example",
                        "bank.gateway.timeout-ms=3500",
                        "bank.gateway.api-key=vault-live-token-xyz"
                ).run(ctx -> {
                    assertThat(ctx).hasNotFailed();
                    BankTransferProperties transfer = ctx.getBean(BankTransferProperties.class);
                    assertThat(transfer.maxDailyLimitIdr()).isEqualByComparingTo(new BigDecimal("750000000.00"));
                });

        runner.withPropertyValues(
                "bank.transfer.currency=IDR",
                "bank.transfer.min-transfer-idr=500000.00",
                "bank.transfer.max-daily-limit-idr=150000.00",
                "bank.transfer.fee.flat-idr=2500.00",
                "bank.gateway.endpoint-url=https://bifast.bankkenari.example",
                "bank.gateway.timeout-ms=3500",
                "bank.gateway.api-key="
        ).run(ctx -> {
            assertThat(ctx).hasFailed();
            assertThat(ctx.getStartupFailure()).hasRootCauseInstanceOf(BindValidationException.class);
        });
    }
}
```

### Langkah 5 · Menjalankan Verifikasi Penuh dengan `uji.ps1`

Pada berkas test `BankConfigApplicationTests` di atas, ada tiga jenis pengujian terpadu yang berjalan dalam satu siklus Maven: integrasi `@SpringBootTest` + `MockMvc` dengan profil `dev` aktif untuk memeriksa respons HTTP endpoint `/summary` dan `/quote`, verifikasi relaxed binding huruf besar OS via `SystemEnvironmentPropertySource`, dan pengujian negatif yang mengonfirmasi startup konteks gagal dengan `BindValidationException` begitu `minTransferIdr` melewati batas harian atau `apiKey` dibiarkan kosong. Selain itu, perintah `.\mvnw.cmd -B test` memakai script-only Maven Wrapper yang menjamin seluruh mahasiswa dan pipeline CI/CD menjalankan versi Maven yang konsisten tanpa harus memasang arsip biner `.jar` wrapper ke Git.

Jalankan skrip penguji PowerShell 7 dari folder modul untuk menguji `kode/bank-config` bersama seluruh keempat solusi latihan Maven secara otomatis:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Hasil yang diharapkan:

```text
=== Menguji kode Modul 19 Spring Boot 4.2.0 ===
LULUS  kode/bank-config (mvnw test)
LULUS  solusi/latihan-1 (mvn test)
LULUS  solusi/latihan-2 (mvn test)
LULUS  solusi/latihan-3 (mvn test)
LULUS  solusi/latihan-4 (mvn test)
SEMUA LULUS (5/5 pemeriksaan Modul 19 Spring Boot).
```

---

## Konvensi & best practice production

1. **Gunakan `@ConfigurationProperties` bertipe `record` immutable dan `@ConfigurationPropertiesScan`**: hindari menyebarkan `@Value("${...}")` ke banyak kelas layanan bisnis supaya kontrak konfigurasi terpusat, constructor tetap ringkas, dan pengujian cukup merakit record menggunakan `new`.
2. **Pasang `@Validated` bersama `spring-boot-starter-validation` pada setiap properti wajib**: pastikan container gagal startup via `BindValidationException` seketika apabila rahasia kosong atau rentang angka melanggar aturan bisnis.
3. **Pisahkan konfigurasi publik vs rahasia via placeholder `${...}` atau `configtree:`**: simpan seluruh default aman di `application.yml` yang tercatat di Git, dan pasok nilai kredensial secara murni melalui environment variable klaster atau volume rahasia yang dimuat dari luar biner JAR.
4. **Kutip nilai angka desimal uang di YAML (`"10000.00"`) dan hindari tab**: mencegah pergeseran tipe ke floating-point atau kesalahan parsing SnakeYAML saat mengikat ke `BigDecimal`.
5. **Uji semua skenario profil (`dev`, `prod`) dalam test terotomasi**: pastikan profil `prod` juga diuji melalui `ApplicationContextRunner` agar ketiadaan key wajib terdeteksi di pipeline CI sebelum deployment.

> [!IMPORTANT]
> **Di production:** Jangan pernah menyalakan profil `dev` secara default di `application.yml` (misalnya `spring.profiles.active: dev`), dan jangan pula mengisi nilai fallback rahasia sungguhan atau token sandbox aktif di belakang titik dua `${BANK_GATEWAY_API_KEY:rahasia-asli}`! Bila operator lupa mengatur `SPRING_PROFILES_ACTIVE=prod` saat meluncurkan kontainer baru, aplikasi berisiko menyambung ke simulator lokal atau membeberkan endpoint pengembangan. Pastikan `application.yml` dasar memakai nilai aman yang netral serta membiarkan placeholder secret wajib (`${BANK_GATEWAY_API_KEY:}`) bernilai kosong agar validasi fail-fast langsung menahan startup.

---

## Kesalahan umum (anti-pattern)

### 1. Memakai `@Value` Tanpa Default atau Menyebarkannya ke Mana-Mana

```java
// Salah: bila nama properti berganti di YAML atau typo satu huruf, failure baru muncul acak
// atau tidak memiliki validasi lintas-field antar limit minimum dan limit harian.
@Service
public class FragileFeeCalculator {
    @Value("${bank.transfer.fee.flat}") // Seharusnya flat-idr!
    private BigDecimal flatFee;
}
```

Akibatnya: `IllegalArgumentException: Could not resolve placeholder` atau constructor service bertambah panjang tak terkendali. Ganti menjadi injeksi `BankTransferProperties` yang beranotasi `@ConfigurationProperties` dan `@Validated`.

### 2. Lupa Menambahkan `@Validated` atau `spring-boot-starter-validation`

Menaruh `@DecimalMin("10000.00")` di atas komponen `@ConfigurationProperties` **tidak menjalankan validasi sama sekali** kecuali kelas/record itu diberi anotasi `@Validated` dan `spring-boot-starter-validation` hadir di `pom.xml`. Selalu buat unit/context test negatif yang membuktikan `BindValidationException` benar-benar dilempar ketika properti invalid dimasukkan!

### 3. Menguji `UPPER_SNAKE_CASE` Env Var Lewat `runner.withPropertyValues(...)`

Seperti terlihat pada langkah praktik, `TestPropertyValues` (`withPropertyValues`) memperlakukan string persis seperti property file biasa sehingga `BANK_TRANSFER_MAX_DAILY_LIMIT_IDR` tidak mengalami konversi underscore ke titik. Selalu bungkus simulasi environment OS ke dalam `SystemEnvironmentPropertySource` saat mengetes relaxed binding berbasis underscore di test Java.

### 4. Lupa Memberi Tanda Garis Miring Penutup pada `configtree:` atau Mengubah Property di `@ConfigurationProperties` Setelah Startup

Saat menggunakan volume secret `spring.config.import=configtree:/vault/secrets/`, **garis miring penutup (`/`) di akhir path wajib ada**; tanpanya Spring Boot memperlakukan path tersebut sebagai berkas tunggal alih-alih direktori tree kunci-nilai. Di sisi lain, pastikan komponen `@ConfigurationProperties` dimodelkan sebagai Java `record` immutable tanpa metode setter yang dapat diubah-ubah kode aplikasi secara sembarangan sesudah startup agar konfigurasi konsisten sepanjang masa hidup pod.

> [!WARNING]
> **Jebakan:** Di **Spring Boot**, hati-hati bila Anda menulis nested inner class beranotasi `@Configuration` di dalam kelas test `@SpringBootTest` tanpa menuliskan `classes = BankConfigApplication.class`! Spring Test Framework memiliki konvensi khusus: keberadaan static inner `@Configuration` otomatis menggantikan pencarian otomatis `@SpringBootApplication`, menyebabkan seluruh controller dan service produksi tidak dimuat dan endpoint MockMvc tiba-tiba mengembalikan HTTP **`404 Not Found`**!

---

## Di dunia nyata

Dalam ekosistem **Mini Core Banking PT Bank Kenari Contoh** maupun layanan perbankan Spring Boot modern di production:

1. **Integrasi Kubernetes Secret Mount dengan `configtree:`**: pada deployment klaster produksi, sidecar Vault Agent Injector menulis password database serta token kliring ke `/vault/secrets/bank/gateway/api-key`; aplikasi cukup menambahkan `spring.config.import=optional:configtree:/vault/secrets/` tanpa mengubah satu baris kode pun di `@Service` bisnis.
2. **Inspeksi Aman Properti via Actuator `/actuator/env` (Modul 44)**: pada lingkungan produksi, endpoint Spring Boot Actuator `/actuator/env` dan `/actuator/configprops` otomatis menyensor (masking) nilai kunci bertema `password`, `secret`, `key`, atau `token` menjadi `"******"` sambil tetap menampilkan sumber `PropertySource` pemenang agar tim SRE dapat mendiagnosis konflik properti tanpa membocorkan kredensial.
3. **Kombinasi HashiCorp Vault Leasing & Rotasi Kredensial**: ketika Spring Cloud Vault diaktifkan (`spring.config.import=vault://`), Spring Boot tidak hanya mengambil API key statis saat startup, melainkan juga dapat memperpanjang masa berlaku (lease renewal) kredensial database secara otomatis di belakang layar.

```text
Alur Externalized Configuration Bank Kenari (Spring Boot 4.2 + Java 25)
  application.yml ─► application-{profile}.yml ─► configtree: / Vault ─► OS Env (SYSTEM_ENV)
                                                                                 │
                                           Relaxed Binding + Jakarta Validation ─┘
                                                         ▼
                       [BankTransferProperties / BankGatewayProperties (@Validated record)]
                                                         │
                                                         ▼
                           TransferQuoteService & ConfigDemoController (BigDecimal + Clock)
```

---

## Latihan

Kerjakan keempat latihan di bawah ini lalu uji otomatis menggunakan `pwsh -NoProfile -File .\kode\uji.ps1`:

1. **[Dasar] Migrasi `@Value` ke `@ConfigurationProperties` Record (`solusi/latihan-1`)**: Rancang record immutable `ClearingWindowProperties` dengan prefix `bank.clearing` (`cutoffWib`, `maxBatchIdr`, `autoRetryEnabled`), lalu buktikan binding tiga gaya nama (`kebab-case`, `camelCase`, dan `UPPER_SNAKE_CASE` melalui `SystemEnvironmentPropertySource`).
   *Kriteria selesai:* `ClearingWindowPropertiesTest` lulus dan membuktikan nilai `maxBatchIdr` bernilai `500000000.00` meski berasal dari variabel OS uppercase. Pembanding: [ClearingWindowProperties.java](./solusi/latihan-1/src/main/java/com/example/belajar/latihan1/ClearingWindowProperties.java) dan [penjelasan solusi](./solusi/latihan-1/README.md).

2. **[Menengah] Fail-Fast Startup via `@Validated` Bean Validation (`solusi/latihan-2`)**: Buat `VaultGuardProperties` beranotasi `@Validated` yang menolak `routingCode` kosong, `minReserveIdr < 10000.00`, serta menguji aturan `@AssertTrue ceilingReserveIdr >= minReserveIdr`.
   *Kriteria selesai:* `VaultGuardPropertiesTest` memverifikasi konteks gagal menyala dan root cause kegagalan adalah `BindValidationException`. Pembanding: [VaultGuardProperties.java](./solusi/latihan-2/src/main/java/com/example/belajar/latihan2/VaultGuardProperties.java) dan [penjelasan solusi](./solusi/latihan-2/README.md).

3. **[Menengah] Multi-Profile YAML & Prioritas Properti (`solusi/latihan-3`)**: Sediakan `application.yml` dan `application-staging.yml`, nyalakan profil `staging` di test `@SpringBootTest(properties = "bank.profiledemo.timeout-ms=750")`, lalu verifikasi properti mana yang diwarisi vs ditimpa.
   *Kriteria selesai:* `ProfileAppTest` membuktikan `modeName == "staging-partner"`, `rateIdr == 2500.00` dari YAML base, dan `timeoutMs == 750` menang menimpa YAML profil. Pembanding: [ProfileApp.java](./solusi/latihan-3/src/main/java/com/example/belajar/latihan3/ProfileApp.java) dan [penjelasan solusi](./solusi/latihan-3/README.md).

4. **[Tantangan] Externalized Secret Mount dengan `configtree:` (`solusi/latihan-4`)**: Simulasikan direktori rahasia Kubernetes berisi file `bank/settlement/api-key` dan `bank/settlement/signing-key` di dalam `@TempDir` JUnit 5, lalu jalankan `SpringApplicationBuilder` dengan `spring.config.import=configtree:.../`.
   *Kriteria selesai:* `ConfigTreeSecretAppTest` membuktikan kedua secret terbaca utuh ke `SettlementSecretProps` lengkap dengan pemangkasan newline penutup secara otomatis. Pembanding: [ConfigTreeSecretApp.java](./solusi/latihan-4/src/main/java/com/example/belajar/latihan4/ConfigTreeSecretApp.java) dan [penjelasan solusi](./solusi/latihan-4/README.md).

---

## Ringkasan

- **[Externalized configuration](../../../05-lampiran/glosarium.md#externalized-configuration)** Spring Boot memisahkan konfigurasi dari biner `.jar` lewat urutan prioritas terstruktur: `application.yml`, `application-{profile}.yml`, import eksternal (`configtree:` / Vault), OS **[environment variable](../../../05-lampiran/glosarium.md#environment-variable)**, dan argumen CLI.
- Gunakan Java `record` immutable beranotasi **[ConfigurationProperties](../../../05-lampiran/glosarium.md#configuration-properties)** dan `@Validated` daripada `@Value` supaya **[relaxed binding](../../../05-lampiran/glosarium.md#relaxed-binding)** serta validasi **[fail-fast](../../../05-lampiran/glosarium.md#fail-fast)** startup berjalan serempak.
- Kendalikan perilaku lokal vs klaster memakai **[profile](../../../05-lampiran/glosarium.md#profile)** (`dev`, `staging`, `prod`) dan pastikan placeholder secret di produksi memicu penolakan startup apabila kosong.
- Terapkan praktik **[secret management](../../../05-lampiran/glosarium.md#secret-management)** lewat placeholder `${...}`, volume secret `configtree:`, atau integrasi terpusat **[Vault](../../../05-lampiran/glosarium.md#vault)** tanpa menaruh kredensial nyata di Git.

---

## Referensi resmi

- [Spring Boot Reference Documentation — Externalized Configuration & Property Precedence](https://docs.spring.io/spring-boot/reference/features/external-config.html)
- [Spring Boot Reference Documentation — Type-safe `@ConfigurationProperties` & Validation](https://docs.spring.io/spring-boot/reference/features/external-config.html#features.external-config.typesafe-configuration-properties)
- [Spring Boot Reference Documentation — Profiles (`application-{profile}.yml`)](https://docs.spring.io/spring-boot/reference/features/profiles.html)
- [Spring Cloud Vault Reference Documentation — Externalized Secrets with HashiCorp Vault](https://docs.spring.io/spring-cloud-vault/reference/html/)

---

## Checkpoint capstone

Terapkan pola konfigurasi Modul 19 ke arsitektur [Capstone Mini Core Banking (M1)](../../capstone-core-banking/README.md#9-fitur-per-milestone) milik **PT Bank Kenari Contoh**:

- [ ] Pindahkan seluruh batas limit transfer, tarif biaya `BigDecimal`, timeout kliring BI-FAST, dan URL gateway ke record `@ConfigurationProperties` beranotasi `@Validated` beserta `@ConfigurationPropertiesScan`.
- [ ] Siapkan `application.yml`, `application-dev.yml`, dan `application-prod.yml` tanpa menaruh nilai API key atau sandi database production di dalam Git (pakai placeholder `${...}` + validasi `@NotBlank`).
- [ ] Pastikan tidak ada bean bisnis ataupun controller diagnostik yang mengekspos nilai rahasia atau mengandalkan `@Value` berulang pada constructor layanan transaksi.
- [ ] Sertakan uji konteks `ApplicationContextRunner` atau `@SpringBootTest` yang mengonfirmasi kegagalan startup (`BindValidationException`) saat konfigurasi penting tidak valid.

---

← [18 · Dependency Injection & IoC](../18-dependency-injection-dan-ioc/README.md) · [Bagian II](../README.md) · [Silabus](../../../SILABUS.md) · [20 · REST API: routing, DTO, pagination & versioning](../20-rest-api-routing-dto-pagination-dan-versioning/README.md) →
