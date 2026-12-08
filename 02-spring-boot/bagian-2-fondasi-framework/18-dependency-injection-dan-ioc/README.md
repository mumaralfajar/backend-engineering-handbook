<!-- status:draft -->
# Modul 18 · Dependency Injection & IoC

> **Track:** Spring Boot (Java) · **Bagian II:** Fondasi framework · **Level:** Menengah · **Estimasi:** ±5 jam
>
> **Prasyarat:** [Modul 17 · Mengenal framework & anatomi project](../17-mengenal-framework-dan-anatomi-project/README.md)

Pada Modul 17 kita melihat `@SpringBootApplication` memindai paket fitur dan menyalakan `Embedded Tomcat 11`. Namun kekuatan sesungguhnya dari Spring Boot berakar pada **IoC container (`ApplicationContext`)** yang merangkai ratusan komponen bisnis **PT Bank Kenari Contoh** (**Bank Kenari**) tanpa ketergantungan kaku antar implementasi. Di modul ini kita membedah cara kerja `ApplicationContext`, perbedaan stereotype component scanning (`@Component`, `@Service`, `@Repository`), penggunaan `@Configuration` + `@Bean`, kenapa **constructor injection** wajib menggantikan field injection, bagaimana mengelola bean scope bersama `@Qualifier` dan `@Primary`, serta mengatur `@Profile`, conditional bean, dan lifecycle callback `@PostConstruct` serta `@PreDestroy`.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Menjelaskan cara kerja [IoC container](../../../05-lampiran/glosarium.md#ioc-container) dan peran `ApplicationContext` dalam mengelola seluruh [bean](../../../05-lampiran/glosarium.md#bean) aplikasi Spring Boot.
2. Membedakan registrasi otomatis berbasis [component scanning](../../../05-lampiran/glosarium.md#component-scanning) (`@Component`, `@Service`, `@Repository`) dengan deklarasi eksplisit lewat `@Configuration` (`proxyBeanMethods`) dan `@Bean`.
3. Menerapkan [constructor injection](../../../05-lampiran/glosarium.md#constructor-injection) menggunakan field `final` serta menjelaskan tiga kerugian teknis dari field injection (`@Autowired` pada field).
4. Menyelesaikan konflik lebih dari satu bean untuk interface yang sama memakai `@Primary` dan [qualifier](../../../05-lampiran/glosarium.md#qualifier) (`@Qualifier`).
5. Memilih bean scope (`singleton`, `prototype`, `request`) secara tepat serta mencegah captive prototype menggunakan `ObjectProvider<T>`.
6. Mengatur [conditional bean](../../../05-lampiran/glosarium.md#conditional-bean) melalui `@Profile` serta `@ConditionalOnProperty` dan mengendalikan [bean lifecycle](../../../05-lampiran/glosarium.md#bean-lifecycle) lewat `@PostConstruct` dan `@PreDestroy`.

## Konsep

### Masalah yang diselesaikan

Dalam sistem perbankan **Bank Kenari**, layanan transfer membutuhkan notifikasi ke nasabah (`TransferNotifier`), jam transaksi terpusat (`Clock`), kebijakan audit (`AuditPolicy`), dan saluran eksternal BI-FAST (`PaymentChannel`). Bayangkan jika setiap controller atau layanan transaksi menciptakan dependensinya sendiri memakai kata kunci `new`, atau menanamkan logika `if (env.equals("prod")) new ProductionChannel() else new SimulatorChannel()` di puluhan metode bisnis.

Pertama, unit test mustahil dijalankan tanpa memanggil gateway jaringan asli atau memodifikasi kode produksi. Kedua, kapan sebuah kelas konfigurasi atau cache nasabah harus dibuka dan ditutup dengan aman saat server Kubernetes dimatikan? Ketiga, bagaimana membedakan dua implementasi interface `TransferNotifier` (Email dan SMS) agar tidak terjadi tabrakan? `ApplicationContext` di Spring menyelesaikan seluruh persoalan tersebut dengan menjadi pengelola terpusat penciptaan, penyuntikan, seleksi bersyarat, dan penutupan objek.

### IoC Container dan `ApplicationContext`

Pada inti Spring Framework terdapat interface `BeanFactory` (pabrik penyedia bean paling dasar) dan sub-interface-nya yang lebih lengkap, **`ApplicationContext`**. Saat `SpringApplication.run(...)` berjalan, Spring Boot membangun `ApplicationContext` yang bertugas melewati tahapan terstruktur berikut:

1. Memuat seluruh definisi metadata bean (`BeanDefinition`) baik hasil component scanning maupun hasil metode `@Bean` dan kelas auto-configuration.
2. Mengevaluasi syarat kondisi (`@Profile`, `@ConditionalOnProperty`, `@ConditionalOnMissingBean`) dan membuang bean yang syaratnya tidak terpenuhi.
3. Menganalisis graf ketergantungan constructor seluruh bean yang tersisa, mendeteksi siklus ketergantungan sedini startup, lalu membuat instans bean singleton.
4. Menyuntikkan dependency, menjalankan callback inisialisasi (`@PostConstruct`), dan menyimpannya di dalam registry konteks hingga server ditutup (`@PreDestroy`).

```mermaid
flowchart LR
    AC["ApplicationContext Startup"] --> SCAN["@ComponentScan<br/>(@Service / @Component / @Repository)"]
    AC --> CFG["@Configuration<br/>(Metode @Bean + @ConditionalOnProperty)"]
    SCAN --> REG["BeanDefinition Registry"]
    CFG --> REG
    REG -->|"Resolve @Primary / @Qualifier"| WIRE["Constructor Injection (final fields)"]
    WIRE --> INIT["@PostConstruct Init Callback"]
    INIT --> RUN["Runtime Endpoints & ObjectProvider<T>"]
    RUN -->|"SIGTERM / close()"| STOP["@PreDestroy Cleanup"]
```

> [!NOTE]
> **Yang baru di versi berikutnya:** Pada **Spring Framework 7** dan **Spring Boot 4.2**, container IoC tetap mempertahankan keunggulan pemrosesan **Ahead-of-Time (AOT)** serta integrasi ketat dengan null-safety annotation JSpecify (`@Nullable` pada parameter constructor opsional). Selain itu, proyek Spring Boot modern dianjurkan memakai `@Configuration(proxyBeanMethods = false)` secara default bila bean tidak saling memanggil langsung antar metode `@Bean`, sehingga startup menjadi lebih ringan tanpa pembuatan subclass proxy CGLIB tambahan yang tidak perlu.

### Component Scanning: `@Component`, `@Service`, dan `@Repository`

Untuk mendaftarkan class buatan Anda sendiri ke `ApplicationContext`, Spring menyediakan mekanisme **[component scanning](../../../05-lampiran/glosarium.md#component-scanning)**. Anda cukup menaruh salah satu stereotype annotation pada class di bawah root package `@SpringBootApplication`:

| Anotasi | Makna Semantik & Lapisan | Perilaku Tambahan Khusus |
|---|---|---|
| **`@Component`** | Anotasi stereotype umum untuk helper, adapter, atau komponen utilitas | Hanya menandai kelas agar didaftarkan sebagai bean |
| **`@Service`** | Menandai layanan lapisan logika bisnis / domain (mis. `NotificationGateway`, `TicketDispenser`) | Menegaskan peran domain service secara eksplisit kepada engineer dan arsitek |
| **`@Repository`** | Menandai kelas akses database / DAO | Otomatis mengaktifkan **persistence exception translation** ke hierarki `DataAccessException` Spring |
| **`@RestController`** | Gabungan `@Controller` + `@ResponseBody` untuk lapisan endpoint HTTP | Mengenalkan handler endpoint HTTP JSON ke `DispatcherServlet` MVC |

Walaupun secara dasar ketiganya sama-sama turunan dari `@Component`, membedakan `@Service`, `@Repository`, dan `@Component` tetap menjadi disiplin penting. Selain meningkatkan kejelasan arsitektur lapisan, `@Repository` secara aktif membungkus exception mentah vendor database agar konsisten lintas database, dan aturan Architecture Test (ArchUnit di Modul 29) sangat sering mengandalkan anotasi stereotype tersebut untuk menegakkan batas ketergantungan antar-layer.

### `@Configuration` dan `@Bean`

Component scanning hanya bisa menempelkan anotasi pada class yang source code-nya Anda tulis sendiri. Bagaimana jika Anda ingin mendaftarkan objek dari library standar JDK atau SDK pihak ketiga—misalnya **`java.time.Clock`**, `RestClient`, `ObjectMapper`/`JsonMapper`, atau class DTO konfigurasi yang dibangun bersyarat (`AuditPolicy`)?

Solusinya adalah membuat kelas beranotasi **`@Configuration`** dengan metode beranotasi **`@Bean`**:

- Nilai kembalian metode `@Bean` otomatis didaftarkan ke `ApplicationContext` sebagai bean dengan nama bean default sesuai nama metodenya (`systemClock`).
- Parameter metode `@Bean` otomatis disuntikkan oleh container Spring tanpa Anda perlu memanggil metode lain secara manual.
- Pengaturan `@Configuration(proxyBeanMethods = false)` menandakan mode lite: metode `@Bean` tidak dibungkus proxy CGLIB sehingga startup lebih hemat memori dan cepat; gunakan default `proxyBeanMethods = true` hanya bila sebuah metode `@Bean` memanggil metode `@Bean` lain secara langsung di class yang sama dan membutuhkan semantik singleton.

### Constructor Injection vs Field Injection

Spring mendukung tiga cara menyuntikkan dependency: constructor injection, setter injection, dan field injection (`@Autowired private TransferNotifier notifier;`). Dalam pengembangan modern—dan wajib dalam seluruh kode modul ini—**constructor injection adalah satu-satunya pilihan standar produksi**.

Mengapa field injection dianggap anti-pattern?

1. **Menyembunyikan objek tidak utuh (`final` tidak bisa dipakai)**: field yang disuntikkan via reflection sesudah constructor selesai memaksa field non-final dan membuka peluang `NullPointerException` bila kelas di-new biasa saat test.
2. **Menyulitkan unit test murni**: saat menguji `BalanceNoticeService` tanpa menyalakan `SpringBootTest`, field injection memaksa Anda memakai reflection hacks (`ReflectionTestUtils`), sedangkan dengan constructor injection Anda cukup memanggil `new BalanceNoticeService(fakeFormatter, fixedClock)` dalam seperseribu detik!
3. **Menutupi sinyal pelanggaran SRP**: constructor yang tumbuh menjadi tujuh parameter langsung memperingatkan Anda bahwa class memikul terlalu banyak tanggung jawab; field injection menyembunyikan pembengkakan itu di balik tujuh anotasi `@Autowired` terpisah.

Kabar baiknya di Spring Framework modern: jika suatu bean hanya memiliki **satu constructor**, Anda bahkan **tidak perlu lagi menulis `@Autowired`** di atas constructor tersebut—Spring otomatis menyuntikkan seluruh parameternya.

### Bean Scope, `@Qualifier`, dan `@Primary`

Secara default, hampir semua bean di Spring Boot memiliki scope **`singleton`** (satu instans per `ApplicationContext` aplikasi, berbeda dari pola GoF Singleton klasik yang statis per classloader). Karena singleton di-share di seluruh virtual threads request bersamaan, **bean singleton wajib stateless**.

Selain `singleton`, Spring menyediakan dua scope utama lain yang penting Anda kenal:

- **`prototype`** (`@Scope(ConfigurableBeanFactory.SCOPE_PROTOTYPE)`): Spring membuat instans objek baru setiap kali bean diminta dari container. Perhatian: jika Anda meng-inject bean `prototype` ke constructor bean `singleton` secara langsung, prototype tersebut hanya diminta **satu kali** saat singleton dibuat dan terjebak hidup selamanya (mirip captive dependency)! Solusi resminya di Spring adalah menyuntikkan **`ObjectProvider<PrototypeTicket>`** lalu memanggil `ticketProvider.getObject()` setiap kali butuh tiket baru.
- **`request`** (`@WebApplicationContext.SCOPE_REQUEST` / `@RequestScope`): membuat satu instans baru per permintaan HTTP, lazim digantikan parameter metode controller atau `ScopedValue` Java 25 untuk konteks ringan.

Sementara itu, ketika ada dua implementasi interface `TransferNotifier` sekaligus (`EmailNotifier` dan `SmsNotifier`), penyuntikan constructor polos `TransferNotifier notifier` akan gagal saat startup dengan **`NoUniqueBeanDefinitionException`**. Ada dua mekanisme resmi untuk menyelesaikannya:

- **`@Primary`**: menandai salah satu implementasi (`EmailNotifier`) sebagai kandidat default utama bila pemanggil tidak menyebutkan pilihan spesifik.
- **`@Qualifier("smsNotifier")`**: ditaruh langsung pada parameter constructor untuk meminta bean dengan nama atau identitas qualifier tertentu secara eksplisit, mengalahkan `@Primary` pada titik pemanggilan tersebut.

### `@Profile`, Conditional Bean, dan Bean Lifecycle

Aplikasi perbankan seperti **Bank Kenari** tidak selalu menyalakan konfigurasi yang sama di laptop developer, server QA, dan klaster production:

- **`@Profile`**: membatasi registrasi class atau metode `@Bean` agar aktif hanya ketika profil tertentu menyala (`@Profile("prod")` vs `@Profile("!prod")` untuk simulator lokal). Profil diaktifkan lewat properti `spring.profiles.active`, flag CLI `--spring.profiles.active=prod`, environment variable `SPRING_PROFILES_ACTIVE=prod`, atau anotasi `@ActiveProfiles("prod")` pada kelas integrasi test.
- **Conditional Annotations (`@ConditionalOnProperty`, `@ConditionalOnMissingBean`)**: memberikan kendali granular di tingkat properti YAML dan komposisi modul—misalnya `@ConditionalOnProperty(name = "bank.audit.mode", havingValue = "strict", matchIfMissing = true)` menyalakan mode audit ketat secara default kecuali properti `bank.audit.mode=relaxed` dipasang secara sadar. Pasangannya, `@ConditionalOnMissingBean(AuditPolicy.class)`, adalah tulang punggung auto-configuration Spring Boot: bean bawaan baru didaftarkan apabila tim aplikasi belum menyediakan implementasi kustomnya sendiri di `ApplicationContext`.
- **Bean Lifecycle (`@PostConstruct` dan `@PreDestroy`)**: bila bean singleton perlu menyiapkan struktur lookup awal atau melepaskan koneksi secara bersih sebelum proses JVM mati, gunakan anotasi Jakarta standar `jakarta.annotation.PostConstruct` (dijalankan sekali tepat sesudah constructor dan seluruh penyuntikan selesai) serta `jakarta.annotation.PreDestroy` (dijalankan ketika `ApplicationContext.close()` dipicu saat server menerima sinyal `SIGTERM` Kubernetes dengan `server.shutdown=graceful`).

### Perbandingan Pilihan Desain IoC & Pencegahan Circular Dependency

Ketika merancang arsitektur paket di Spring Boot, pengembang sering menghadapi dua pertanyaan desain: kapan memilih `@Component`/`@Service` dibanding `@Bean`, dan bagaimana mencegah ketergantungan melingkar (**[circular dependency](../../../05-lampiran/glosarium.md#circular-dependency)**).

| Kriteria Keputusan | Stereotype (`@Component` / `@Service` / `@Repository`) | Metode `@Bean` di `@Configuration` |
|---|---|---|
| **Pemilik source code** | Class domain/layanan yang Anda tulis langsung di repository | Class JDK (`Clock`), client HTTP eksternal, atau SDK pihak ketiga |
| **Fleksibilitas konstruksi** | Mengandalkan constructor tunggal class tersebut | Bebas menyusun builder, argumen properti, atau seleksi kondisional |
| **Proxy & performa startup** | Langsung didaftarkan via pemindaian `BeanDefinition` | Cepat tanpa subclass CGLIB bila memakai `proxyBeanMethods = false` |
| **Kapan dipilih** | Untuk 90% komponen bisnis (**Service**, adapter, validator) | Untuk komponen infrastruktur, adapter eksternal, dan konfigurasi |

Selain itu, sejak Spring Boot 2.6 ke atas hingga Spring Boot 4.2, **circular dependency ditolak secara default saat startup** (`spring.main.allow-circular-references=false`). Apabila `TransferService` meminta `FraudAlertService` di constructor dan `FraudAlertService` meminta kembali `TransferService`, container langsung menghentikan startup dengan pesan `BeanCurrentlyInCreationException` (`The dependencies of some of the beans in the application context form a cycle`). Hindari jalan pintas menyalakan flag pengizinan atau memakai `@Lazy`: pindahkan logika yang dipakai bersama ke komponen ketiga yang terpisah, atau komunikasikan alur sekunder melalui event domain (`ApplicationEventPublisher`) agar graf ketergantungan tetap berbentuk DAG (Directed Acyclic Graph) yang mudah diuji.

### Ringkasan Mekanisme Resolusi Conflict & Scope

Saat menghadapi beberapa implementasi interface atau kebutuhan lifetime per permintaan, gunakan aturan keputusan berikut:

1. **Satu implementasi aktif per environment** -> Gunakan `@Profile("prod")` dan `@Profile("!prod")` agar hanya satu `BeanDefinition` yang masuk ke registry pada satu waktu.
2. **Dua implementasi sama-sama hidup bersamaan di runtime** -> Beri `@Primary` pada kandidat utama (`EmailNotifier`) agar parameter polos mendapat default aman, dan gunakan `@Qualifier("smsNotifier")` pada parameter constructor yang meminta varian sekunder.
3. **Semua implementasi harus dijalankan berurutan** -> Suntikkan `List<FeeCalculator>` atau `Map<String, TransferNotifier>`; Spring Boot menyusun koleksi secara otomatis berdasarkan urutan `@Order` atau bean name tanpa `if/else`.
4. **Singleton perlu instans baru berulang kali** -> Suntikkan `ObjectProvider<PrototypeTicket>` lalu panggil `getObject()` per permintaan, jangan menyuntikkan `PrototypeTicket` secara langsung ke constructor singleton.

---

## Praktik

Pada praktik ini, kita merakit project **Spring Boot 4.2.0** (`Java 25`) bernama `bank-di` untuk domain **Bank Kenari**, mendemonstrasikan seluruh mekanisme inti DI & IoC container bersama pengujian `@SpringBootTest`, `@ActiveProfiles`, `ApplicationContextRunner`, dan uji siklus hidup konteks.

> [!NOTE]
> Seluruh berkas lengkap beserta solusi empat latihan berjenjang tersedia pada `./kode/bank-di` dan `./solusi/`. Gunakan skrip verifikasi otomatis PowerShell di akhir bagian ini untuk mengecek semua project.

### Langkah 1 · Menyiapkan manifest `pom.xml`, Maven Wrapper, dan `application.yml`

Langkah pertama menetapkan pondasi build agar project bisa dijalankan di mesin mana pun tanpa mengasumsikan versi Maven global tertentu. Kita menyiapkan parent **Spring Boot 4.2.0**, dependency `spring-boot-starter-webmvc` (penggerak servlet REST & Jackson JSON), serta `spring-boot-starter-webmvc-test` (paket pengujian ringkas yang membawa `MockMvc` dan JUnit 5) di atas target kompilasi Java 25.

Siapkan struktur direktori package-by-feature di PowerShell 7:

```powershell
mkdir bank-di\src\main\java\com\example\belajar\di\config -Force
mkdir bank-di\src\main\java\com\example\belajar\di\notification -Force
mkdir bank-di\src\main\java\com\example\belajar\di\scope -Force
mkdir bank-di\src\main\java\com\example\belajar\di\lifecycle -Force
mkdir bank-di\src\main\java\com\example\belajar\di\gateway -Force
mkdir bank-di\src\main\java\com\example\belajar\di\api -Force
mkdir bank-di\src\main\resources -Force
mkdir bank-di\src\test\java\com\example\belajar\di -Force
Set-Location bank-di
```

Tulis file konfigurasi Maven `bank-di/pom.xml`:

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
    <artifactId>bank-di</artifactId>
    <version>0.1.0-SNAPSHOT</version>
    <name>bank-di</name>
    <description>Contoh Dependency Injection dan IoC Container di Spring Boot 4.2.0 untuk Bank Kenari</description>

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

Bangkitkan skrip Maven Wrapper ringan dan simpan `bank-di/src/main/resources/application.yml`:

```powershell
mvn -N wrapper:wrapper -Dtype=only-script
```

```yaml
spring:
  application:
    name: bank-kenari-di
  threads:
    virtual:
      enabled: true

bank:
  audit:
    mode: strict
```

### Langkah 2 · Menyusun `@Configuration` + Conditional Bean & `@Primary`/`@Qualifier`

Pada langkah ini kita menggabungkan dua pola produksi terpenting dalam wiring `ApplicationContext`. Pertama, `BankCoreConfig` memakai `@Configuration(proxyBeanMethods = false)` karena metode `systemClock()`, `strictAuditPolicy()`, dan `fallbackAuditPolicy()` berdiri sendiri dan tidak saling memanggil langsung—peniadaan proxy CGLIB mengurangi pekerjaan refleksi saat startup. Di dalam kelas yang sama, kombinasi `@ConditionalOnProperty` dan `@ConditionalOnMissingBean` menjamin kebijakan audit dapat dikendalikan melalui konfigurasi YAML tanpa menulis cabang `if/else` di kode domain. Kedua, kita mendaftarkan dua implementasi `TransferNotifier` (`EmailNotifier` sebagai `@Primary` dan `SmsNotifier` dengan bean name eksplisit `"smsNotifier"`) guna mendemonstrasikan penyelesaian konflik di `NotificationGateway`.

Buat `BankCoreConfig.java` guna mendefinisikan `Clock` pusat serta seleksi bersyarat `AuditPolicy` memakai `@ConditionalOnProperty` dan `@ConditionalOnMissingBean`:

```java
// File: bank-di/src/main/java/com/example/belajar/di/config/BankCoreConfig.java
package com.example.belajar.di.config;

import java.time.Clock;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration(proxyBeanMethods = false)
public class BankCoreConfig {

    @Bean
    Clock systemClock() {
        return Clock.systemUTC();
    }

    @Bean
    @ConditionalOnProperty(name = "bank.audit.mode", havingValue = "strict", matchIfMissing = true)
    AuditPolicy strictAuditPolicy() {
        return new AuditPolicy("STRICT", true);
    }

    @Bean
    @ConditionalOnMissingBean(AuditPolicy.class)
    AuditPolicy relaxedAuditPolicy() {
        return new AuditPolicy("RELAXED", false);
    }
}
```

Selanjutnya bangun paket fitur `notification/` untuk menunjukkan resolusi konflik dua implementasi interface `TransferNotifier` memakai `@Primary` (`EmailNotifier`) dan `@Qualifier("smsNotifier")` di dalam `NotificationGateway`:

```java
// File: bank-di/src/main/java/com/example/belajar/di/notification/EmailNotifier.java
package com.example.belajar.di.notification;

import java.math.BigDecimal;
import org.springframework.context.annotation.Primary;
import org.springframework.stereotype.Service;

@Service("emailNotifier")
@Primary
public class EmailNotifier implements TransferNotifier {

    @Override
    public String channelName() {
        return "email";
    }

    @Override
    public String sendReceipt(String refNumber, BigDecimal amount) {
        return "[EMAIL KENARI] " + refNumber + " sebesar Rp" + amount.toPlainString();
    }
}
```

```java
// File: bank-di/src/main/java/com/example/belajar/di/notification/SmsNotifier.java
package com.example.belajar.di.notification;

import java.math.BigDecimal;
import org.springframework.stereotype.Service;

@Service("smsNotifier")
public class SmsNotifier implements TransferNotifier {

    @Override
    public String channelName() {
        return "sms";
    }

    @Override
    public String sendReceipt(String refNumber, BigDecimal amount) {
        return "[SMS KENARI] " + refNumber + " Rp" + amount.toPlainString();
    }
}
```

```java
// File: bank-di/src/main/java/com/example/belajar/di/notification/NotificationGateway.java
package com.example.belajar.di.notification;

import java.math.BigDecimal;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Service;

@Service
public class NotificationGateway {

    private final TransferNotifier primaryNotifier;
    private final TransferNotifier secondaryNotifier;

    // Constructor injection dengan field final: @Primary terpilih otomatis, @Qualifier memilih bean spesifik.
    public NotificationGateway(
            TransferNotifier primaryNotifier,
            @Qualifier("smsNotifier") TransferNotifier secondaryNotifier) {
        this.primaryNotifier = primaryNotifier;
        this.secondaryNotifier = secondaryNotifier;
    }

    public NotificationReport dispatchPreview(String refNumber, BigDecimal amount) {
        return new NotificationReport(
                primaryNotifier.channelName(),
                primaryNotifier.sendReceipt(refNumber, amount),
                secondaryNotifier.channelName(),
                secondaryNotifier.sendReceipt(refNumber, amount)
        );
    }

    public record NotificationReport(
            String primaryChannel,
            String primaryReceipt,
            String secondaryChannel,
            String secondaryReceipt
    ) {
    }
}
```

Perhatikan constructor `NotificationGateway`: parameter pertama tidak memiliki `@Qualifier` sehingga otomatis mendapat bean `@Primary` (`EmailNotifier`), sedangkan parameter kedua menyertakan `@Qualifier("smsNotifier")` sehingga selalu mendapat `SmsNotifier`. Seluruh field bertipe `final` dan diinisialisasi tuntas di constructor, sehingga kelas ini langsung dapat dipakai dalam unit test biasa menggunakan kata kunci `new` maupun via container Spring.

### Langkah 3 · Menyusun Prototype `ObjectProvider`, Lifecycle Callback, dan Controller API

Pada langkah ketiga ini kita mengatasi dua kebutuhan stateful/eksternal yang sering salah diterapkan di aplikasi Spring Boot. Pertama, `PrototypeTicket` bertipe `prototype` menyimpan UUID unik per penciptaan; jika disuntikkan mentah ke singleton `TicketDispenser`, tiket akan terjebak identik seumur proses aplikasi. Dengan membungkusnya ke dalam `ObjectProvider<PrototypeTicket>`, setiap panggilan `issueFreshPair()` mengambil instans segar dari container. Kedua, `CatalogWarmupTracker` mencatat jejak fase startup dan shutdown dengan `@PostConstruct` dan `@PreDestroy`, sementara `PaymentChannel` mendemonstrasikan pertukaran implementasi berdasarkan `@Profile("!prod")` versus `@Profile("prod")`.

Buat paket `scope/` yang memperlihatkan cara aman mengakses bean `@Scope("prototype")` dari dalam service singleton menggunakan `ObjectProvider<PrototypeTicket>`:

```java
// File: bank-di/src/main/java/com/example/belajar/di/scope/PrototypeTicket.java
package com.example.belajar.di.scope;

import java.util.UUID;
import org.springframework.beans.factory.config.ConfigurableBeanFactory;
import org.springframework.context.annotation.Scope;
import org.springframework.stereotype.Component;

@Component
@Scope(ConfigurableBeanFactory.SCOPE_PROTOTYPE)
public class PrototypeTicket {

    private final UUID ticketId = UUID.randomUUID();

    public UUID getTicketId() {
        return ticketId;
    }
}
```

```java
// File: bank-di/src/main/java/com/example/belajar/di/scope/TicketDispenser.java
package com.example.belajar.di.scope;

import java.util.UUID;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Service;

@Service
public class TicketDispenser {

    private final ObjectProvider<PrototypeTicket> ticketProvider;

    // Memakai ObjectProvider mencegah prototype bean terperangkap menjadi singleton semu.
    public TicketDispenser(ObjectProvider<PrototypeTicket> ticketProvider) {
        this.ticketProvider = ticketProvider;
    }

    public UUID issueNewTicket() {
        return ticketProvider.getObject().getTicketId();
    }
}
```

Tambahkan juga `BankCacheWarmup.java` di `lifecycle/` untuk mengobservasi `@PostConstruct` dan `@PreDestroy`, plus komponen `gateway/` (`SimulatorChannel` beranotasi `@Profile("!prod")` vs `ProductionChannel` beranotasi `@Profile("prod")`), lalu sambungkan seluruhnya ke `DiDemoController`:

```java
// File: bank-di/src/main/java/com/example/belajar/di/lifecycle/BankCacheWarmup.java
package com.example.belajar.di.lifecycle;

import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import org.springframework.stereotype.Component;

@Component
public class BankCacheWarmup {

    private final List<String> events = new CopyOnWriteArrayList<>();
    private volatile String state = "CREATED";

    @PostConstruct
    void init() {
        this.state = "READY";
        events.add("POST_CONSTRUCT");
    }

    @PreDestroy
    void cleanup() {
        this.state = "STOPPED";
        events.add("PRE_DESTROY");
    }

    public String getState() {
        return state;
    }

    public List<String> getEvents() {
        return List.copyOf(events);
    }
}
```

```java
// File: bank-di/src/main/java/com/example/belajar/di/api/DiDemoController.java
package com.example.belajar.di.api;

import com.example.belajar.di.config.AuditPolicy;
import com.example.belajar.di.gateway.PaymentChannel;
import com.example.belajar.di.lifecycle.BankCacheWarmup;
import com.example.belajar.di.notification.NotificationGateway;
import com.example.belajar.di.notification.NotificationGateway.NotificationReport;
import com.example.belajar.di.scope.TicketDispenser;
import java.math.BigDecimal;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/di")
public class DiDemoController {

    private final NotificationGateway notificationGateway;
    private final TicketDispenser ticketDispenser;
    private final PaymentChannel paymentChannel;
    private final AuditPolicy auditPolicy;
    private final BankCacheWarmup warmup;

    public DiDemoController(
            NotificationGateway notificationGateway,
            TicketDispenser ticketDispenser,
            PaymentChannel paymentChannel,
            AuditPolicy auditPolicy,
            BankCacheWarmup warmup) {
        this.notificationGateway = notificationGateway;
        this.ticketDispenser = ticketDispenser;
        this.paymentChannel = paymentChannel;
        this.auditPolicy = auditPolicy;
        this.warmup = warmup;
    }

    @GetMapping("/notify")
    public NotificationReport previewNotification() {
        return notificationGateway.dispatchPreview("TRF-990-01", new BigDecimal("250000.00"));
    }

    @GetMapping("/tickets")
    public TicketPair issueTwoTickets() {
        UUID first = ticketDispenser.issueNewTicket();
        UUID second = ticketDispenser.issueNewTicket();
        return new TicketPair(first, second, !first.equals(second));
    }

    @GetMapping("/channel")
    public ChannelStatus channelInfo() {
        return new ChannelStatus(paymentChannel.channelMode(), auditPolicy.mode(), warmup.getState());
    }

    public record TicketPair(UUID first, UUID second, boolean distinctInstances) {
    }

    public record ChannelStatus(String channelMode, String auditMode, String warmupState) {
    }
}
```

### Langkah 4 · Menulis Test `@SpringBootTest`, `@ActiveProfiles`, dan `ApplicationContextRunner`

Pengujian DI yang baik tidak hanya memeriksa bahwa server dapat menyala, melainkan membuktikan empat kontrak container secara terpisah: resolusi `@Primary` vs `@Qualifier`, keunikan instans `ObjectProvider<PrototypeTicket>`, pergantian cabang `@ConditionalOnProperty`, dan urutan callback `@PostConstruct`/`@PreDestroy`. Untuk menguji variasi properti tanpa menghidupkan `Embedded Tomcat 11` berulang kali, **Spring Boot** menyediakan **`ApplicationContextRunner`**—sebuah helper ringan yang merakit dan menutup mini `ApplicationContext` terisolasi di memori hanya dalam puluhan milidetik, lalu memvalidasi keberadaan bean dan langsung memanggil `PreDestroy` ketika blok konteks selesai. Untuk memverifikasi profil `prod`, kita memisahkan kelas test kedua (`DiBankProdProfileTests`) dengan `@ActiveProfiles("prod")` agar Spring test context cache tidak mencampur konfigurasi antar skenario profil.

Tulis kedua file test di bawah `src/test/java/com/example/belajar/di/` guna membuktikan resolusi `@Primary`/`@Qualifier`, keunikan prototype dari `ObjectProvider`, conditional bean `AuditPolicy`, urutan `@PostConstruct` dan `@PreDestroy`, serta pergantian `@Profile("prod")`:

```java
// File: bank-di/src/test/java/com/example/belajar/di/DiBankApplicationTests.java
package com.example.belajar.di;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.example.belajar.di.config.AuditPolicy;
import com.example.belajar.di.config.BankCoreConfig;
import com.example.belajar.di.lifecycle.BankCacheWarmup;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class DiBankApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void primaryDanQualifier_MemilihImplementasiSesuaiAnottasi() throws Exception {
        mockMvc.perform(get("/api/v1/di/notify"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.primaryChannel").value("email"))
                .andExpect(jsonPath("$.primaryReceipt").value("[EMAIL KENARI] TRF-990-01 sebesar Rp250000.00"))
                .andExpect(jsonPath("$.secondaryChannel").value("sms"));
    }

    @Test
    void objectProvider_MenghasilkanPrototypeBaruSetiapDipanggil() throws Exception {
        mockMvc.perform(get("/api/v1/di/tickets"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.distinctInstances").value(true));
    }

    @Test
    void defaultProfileDanLifecycle_MemuatSimulatorDanStatusReady() throws Exception {
        mockMvc.perform(get("/api/v1/di/channel"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.channelMode").value("BI-FAST-SIMULATOR"))
                .andExpect(jsonPath("$.auditMode").value("STRICT"))
                .andExpect(jsonPath("$.warmupState").value("READY"));
    }

    @Test
    void conditionalOnProperty_MenggantiPolicySaatModeRelaxed() {
        new ApplicationContextRunner()
                .withUserConfiguration(BankCoreConfig.class)
                .withPropertyValues("bank.audit.mode=relaxed")
                .run(context -> {
                    AuditPolicy policy = context.getBean(AuditPolicy.class);
                    assertThat(policy.mode()).isEqualTo("RELAXED");
                    assertThat(policy.enforceDualControl()).isFalse();
                });
    }

    @Test
    void lifecycleCallbacks_MenjalankanPostConstructDanPreDestroy() {
        AnnotationConfigApplicationContext ctx = new AnnotationConfigApplicationContext(BankCacheWarmup.class);
        BankCacheWarmup bean = ctx.getBean(BankCacheWarmup.class);
        assertThat(bean.getState()).isEqualTo("READY");
        assertThat(bean.getEvents()).containsExactly("POST_CONSTRUCT");

        ctx.close();
        assertThat(bean.getState()).isEqualTo("STOPPED");
        assertThat(bean.getEvents()).containsExactly("POST_CONSTRUCT", "PRE_DESTROY");
    }
}
```

```java
// File: bank-di/src/test/java/com/example/belajar/di/DiBankProdProfileTests.java
package com.example.belajar.di;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("prod")
class DiBankProdProfileTests {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void activeProfileProd_MemilihProductionChannel() throws Exception {
        mockMvc.perform(get("/api/v1/di/channel"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.channelMode").value("BI-FAST-PRODUCTION"));
    }
}
```

### Langkah 5 · Menjalankan dan Menguji Keseluruhan Modul

Jalankan penguji otomatis untuk `kode/bank-di` dan keempat solusi latihan melalui PowerShell 7:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Hasil yang diharapkan:

```text
=== Menguji kode Modul 18 Spring Boot 4.2.0 ===
LULUS  kode/bank-di (mvnw test)
LULUS  solusi/latihan-1 (mvn test)
LULUS  solusi/latihan-2 (mvn test)
LULUS  solusi/latihan-3 (mvn test)
LULUS  solusi/latihan-4 (mvn test)
SEMUA LULUS (5/5 pemeriksaan Modul 18 Spring Boot).
```

---

## Konvensi & best practice production

1. **Selalu pakai constructor injection dengan field `private final`**: hindari `@Autowired` pada field di seluruh codebase produksi maupun test agar dependensi eksplisit, dapat diuji dengan `new`, serta aman terhadap immutability pada virtual threads.
2. **Aktifkan `@Configuration(proxyBeanMethods = false)` untuk konfigurasi tanpa inter-bean call**: konfigurasi lebih hemat refleksi/proxy CGLIB, cepat saat startup, dan ramah Native AOT maupun Spring Boot 4 modular.
3. **Pastikan bean `singleton` tetap stateless**: jangan pernah menaruh mutable field per transaksi nasabah (misalnya `private String currentAccountNumber;`) pada `@Service` atau `@Repository` karena objek tunggal itu dipakai bersama ribuan virtual thread.
4. **Gunakan `@Primary` + `@Qualifier` untuk kontrak jamak dan dokumentasikan maksudnya**: `@Primary` menandai pilihan default aman (mis. simulator atau saluran utama), sedangkan `@Qualifier` menuntut implementasi spesifik secara eksplisit agar tidak terjadi kejutan ketika tim menambah implementasi baru kelak.
5. **Hindari pekerjaan jaringan lambat di `@PostConstruct`**: blok `@PostConstruct` berjalan sinkron selama startup `ApplicationContext`; jika pemanggilan eksternal lambat atau gagal di dalamnya, seluruh pod gagal menyala (`CrashLoopBackOff` di Kubernetes). Gunakan health probe terpisah atau mekanisme lazy/background warm-up bila operasi melibatkan layanan luar.

> [!IMPORTANT]
> **Di production:** Jangan mengandalkan `@Profile("dev")` atau default fallback bean tanpa mengamankan jalur default ketika profil kosong (`!prod` vs `prod`)! Jika seseorang lupa menetapkan `SPRING_PROFILES_ACTIVE=prod` di cluster staging atau production, bean bertanda `@Profile("!prod")` bisa aktif diam-diam bersama simulator palsu! Di sistem perbankan nyata, selalu pisahkan file konfigurasi eksplisit untuk production dan terapkan startup assertion yang memeriksa properti penting sudah terisi penuh.

---

## Kesalahan umum (anti-pattern)

### 1. Memakai Field Injection yang Memaksa Reflection saat Unit Test

```java
// Salah: tidak bisa membuat instance secara aman dengan new BalanceNoticeService(...).
@Service
public class BrokenFieldInjectionService {
    @Autowired
    private Clock clock;
}
```

Akibatnya: saat pengembang menulis unit test JUnit biasa dengan `new BrokenFieldInjectionService()`, field `clock` bernilai `null` dan langsung melempar `NullPointerException`, memaksa tim memperlambat test suite dengan menghidupkan seluruh konteks Spring.

```java
// Benar: pakai constructor injection dan modifier final.
@Service
public class CleanConstructorService {
    private final Clock clock;

    public CleanConstructorService(Clock clock) {
        this.clock = clock;
    }
}
```

### 2. Meng-inject Bean `@Scope("prototype")` Langsung ke Constructor Singleton

```java
// Salah: prototype hanya dibuat sekali saat singleton TicketDispenser lahir!
@Service
public class CaptiveDispenser {
    private final PrototypeTicket singleCapturedTicket;

    public CaptiveDispenser(PrototypeTicket singleCapturedTicket) {
        this.singleCapturedTicket = singleCapturedTicket;
    }
}
```

Akibatnya: pemanggil mengira setiap panggilan endpoint menghasilkan tiket baru, padahal UUID tiket selalu sama identik untuk seluruh request selamanya. Pakailah `ObjectProvider<PrototypeTicket>` sebagaimana dicontohkan di `TicketDispenser`.

### 3. Mendaftarkan Dua Implementasi Interface Tanpa `@Primary` ataupun `@Qualifier`

Tanpa salah satu penentu prioritas, aplikasi gagal melakukan bootstrap dengan pesan `Parameter 0 of constructor in ... required a single bean, but 2 were found`. Selalu beri `@Primary` untuk pilihan utama dan `@Qualifier("...")` saat meminta varian non-default, atau suntikkan `List<T>` apabila seluruh implementasi memang hendak dijalankan sebagai rantai proses.

### 4. Menyimpan Mutable State Transaksi pada Bean Singleton

```java
// Salah: satu instans CounterService dipakai ribuan virtual thread bersamaan!
@Service
public class UnsafeTransferContext {
    private String lastAccountNumber; // race condition antar nasabah!
}
```

Akibatnya: di bawah beban transfer serentak, nilai `lastAccountNumber` milik nasabah A tertimpa oleh request nasabah B hanya beberapa mikrodetik kemudian. Pertahankan seluruh bean `@Service` dan `@Repository` agar **stateless** (hanya memegang dependensi `private final` dan konfigurasi baca-saja), lalu kirimkan data per transaksi melalui parameter metode atau record lokal.

> [!WARNING]
> **Jebakan:** Anotasi `@PreDestroy` pada bean ber-scope **`prototype`** **tidak pernah dipanggil** oleh `ApplicationContext`! Container Spring hanya menginstansiasi prototype bean lalu melepaskannya ke tangan pemanggil; ia tidak menyimpan referensi prototype agar tidak menimbulkan kebocoran memori. Bila prototype object memegang sumber daya yang harus ditutup, pemanggilnya sendirilah yang wajib membersihkannya lewat `AutoCloseable` atau memakai `singleton` terkelola.

---

## Di dunia nyata

Dalam layanan **Mini Core Banking PT Bank Kenari Contoh** yang terus berkembang menuju M2 dan M3, pola DI Spring Boot muncul di seluruh jantung transaksi:

1. **Swap Aman Channel Pembayaran via `@Profile` & `@ConditionalOnProperty`**: ketika developer menguji transfer antarbank atau pembayaran QRIS di laptop maupun CI, `ApplicationContext` menyambungkan `SimulatorBiFastGateway` berkat properti dan profil aktif; ketika image diterapkan ke lingkungan uji terintegrasi mitra, implementasi HTTP client produksi aktif otomatis tanpa mengotak-atik `TransferService`.
2. **Resolusi Strategi Biaya & Akrual Berbasis Kumpulan Bean**: selain `@Qualifier`, Spring mengizinkan constructor menyuntikkan **`List<FeeCalculator>`** atau **`Map<String, TransferNotifier>`**—otomatis mengumpulkan seluruh bean bertipe interface tersebut ke dalam koleksi tanpa satu pun `if/else` manual! Teknik ini sangat sering dipakai pada engine validation berlapis dan aturan fraud velocity perbankan, dan dapat dikombinasikan dengan anotasi `@Order` untuk menentukan urutan eksekusi strategi.
3. **Pelacakan Audit Bean di Production via Actuator**: pada Modul 44 kelak, endpoint Spring Boot Actuator `/actuator/beans` dan `/actuator/conditions` mengekspos graf wiring lengkap dan laporan evaluasi `@Conditional...` (`positiveMatches` dan `negativeMatches`) langsung secara terstruktur guna mendiagnosis masalah konfigurasi saat deployment klaster.
4. **Kesiapan Native Image & Ahead-of-Time (AOT)**: sejak Spring Framework 6/7 dan Spring Boot 4.2, graf bean yang eksplisit (constructor injection + `@Configuration(proxyBeanMethods = false)` + conditional standar) memudahkan mesin AOT membangkitkan kode inisialisasi konteks statis pada waktu build sehingga cold start kontainer turun drastis tanpa refleksi runtime berat.

```text
Arsitektur DI Bank Kenari (Spring Boot 4.2 + Java 25)
  ApplicationContext
    ├─► Config (@Bean Clock, @ConditionalOnProperty AuditPolicy)
    ├─► Notification (@Primary EmailNotifier vs @Qualifier("smsNotifier"))
    ├─► Scope & Lifecycle (ObjectProvider<PrototypeTicket>, @PostConstruct)
    └─► Profile Switch (@Profile("!prod") Simulator vs @Profile("prod") Prod)
```

---

## Latihan

Kerjakan keempat latihan di bawah ini lalu uji otomatis menggunakan `pwsh -NoProfile -File .\kode\uji.ps1`:

1. **[Dasar] Refaktor Field Injection ke Constructor Injection (`solusi/latihan-1`)**: Tulis class `BalanceNoticeService` yang menerima `ReceiptFormatter` dan `Clock` melalui constructor (`private final`), lalu uji sepenuhnya menggunakan unit test JUnit murni (`new BalanceNoticeService(fakeFormatter, fixedClock)`) tanpa menyalakan `SpringApplication`.
   *Kriteria selesai:* `BalanceNoticeServiceTest` lulus dan memverifikasi hasil format `9010000017|Rp150000.00|2026-12-08T10:00:00Z` dengan `Clock.fixed(...)`. Pembanding: [BalanceNoticeService.java](./solusi/latihan-1/src/main/java/com/example/belajar/latihan1/BalanceNoticeService.java) dan [penjelasan solusi](./solusi/latihan-1/README.md).

2. **[Menengah] Mengatasi `NoUniqueBeanDefinitionException` (`solusi/latihan-2`)**: Daftarkan dua implementasi `FeeCalculator` (`BifastFeeCalculator` beranotasi `@Primary` bernilai `2500.00` dan `RtgsFeeCalculator` bernama `"rtgsFee"` bernilai `30000.00`), lalu suntikkan keduanya ke `TransferFeeCoordinator` menggunakan default `@Primary` dan `@Qualifier("rtgsFee")`.
   *Kriteria selesai:* `TransferFeeCoordinatorTest` di atas `@SpringBootTest` memverifikasi biaya default `2500.00` dan biaya RTGS `30000.00`. Pembanding: [Latihan2Application.java](./solusi/latihan-2/src/main/java/com/example/belajar/latihan2/Latihan2Application.java) dan [penjelasan solusi](./solusi/latihan-2/README.md).

3. **[Menengah] Pengendalian Gateway via `@Profile` & `@ConditionalOnProperty` (`solusi/latihan-3`)**: Buat konfigurasi `GatewayProfileConfig` dengan dua bean `BiFastGateway` (`@Profile("dev")` vs `@Profile("prod")`) serta `RetryPolicy` berbasis `@ConditionalOnProperty` + `@ConditionalOnMissingBean`, lalu verifikasi memakai `ApplicationContextRunner`.
   *Kriteria selesai:* `GatewayProfileConfigTest` membuktikan profil `dev` dan `prod` memilih URL endpoint yang tepat serta `bank.audit`/`bank.bifast.retry-enabled=false` menonaktifkan kebijakan retry menjadi `maxAttempts == 1`. Pembanding: [GatewayProfileConfig.java](./solusi/latihan-3/src/main/java/com/example/belajar/latihan3/GatewayProfileConfig.java) dan [penjelasan solusi](./solusi/latihan-3/README.md).

4. **[Tantangan] Prototype `ObjectProvider` & Verifikasi `@PostConstruct`/`@PreDestroy` (`solusi/latihan-4`)**: Buat komponen `@Scope("prototype")` `AuditSessionToken` dan singleton `AuditJobRunner` yang meng-inject `ObjectProvider<AuditSessionToken>` bersama callback `@PostConstruct` (`INIT`) dan `@PreDestroy` (`DESTROY`).
   *Kriteria selesai:* `PrototypeLifecycleConfigTest` memverifikasi dua panggilan `nextTokenId()` menghasilkan `UUID` berbeda serta log lifecycle mencatat `["INIT"]` sebelum `ctx.close()` dan `["INIT", "DESTROY"]` sesudahnya. Pembanding: [PrototypeLifecycleConfig.java](./solusi/latihan-4/src/main/java/com/example/belajar/latihan4/PrototypeLifecycleConfig.java) dan [penjelasan solusi](./solusi/latihan-4/README.md).

---

## Ringkasan

- **[IoC container](../../../05-lampiran/glosarium.md#ioc-container)** `ApplicationContext` menyatukan hasil **[component scanning](../../../05-lampiran/glosarium.md#component-scanning)** (`@Component`, `@Service`, `@Repository`) dan definisi manual `@Configuration(proxyBeanMethods = false)` + `@Bean`.
- Selalu pilih **[constructor injection](../../../05-lampiran/glosarium.md#constructor-injection)** dengan field `final` agar dependency wajib sejak lahir, aman concurrency, dan dapat di-unit-test tanpa menghidupkan konteks Spring.
- Pecahkan ambiguitas beberapa implementasi interface lewat `@Primary` dan **[qualifier](../../../05-lampiran/glosarium.md#qualifier)** (`@Qualifier`), jaga bean `singleton` tetap stateless, serta gunakan `ObjectProvider<T>` saat singleton memerlukan bean ber-scope `prototype`.
- Kendalikan wiring lingkungan memakai `@Profile` bersama anotasi **[conditional bean](../../../05-lampiran/glosarium.md#conditional-bean)** (`@ConditionalOnProperty`, `@ConditionalOnMissingBean`), dan atur **[bean lifecycle](../../../05-lampiran/glosarium.md#bean-lifecycle)** secara bersih memakai `@PostConstruct` dan `@PreDestroy`.

---

## Referensi resmi

- [Spring Framework Reference — Core Technologies: The IoC Container, Scopes & Lifecycle](https://docs.spring.io/spring-framework/reference/core/beans.html)
- [Spring Framework Reference — Annotation-based Container Configuration (`@Primary`, `@Qualifier`, `@PostConstruct`)](https://docs.spring.io/spring-framework/reference/core/beans/annotation-config.html)
- [Spring Boot Reference Documentation — Auto-Configuration Condition Annotations & Profiles](https://docs.spring.io/spring-boot/reference/features/developing-auto-configuration.html)
- [Spring Boot Reference Documentation — Testing with `ApplicationContextRunner`](https://docs.spring.io/spring-boot/reference/features/developing-auto-configuration.html#features.developing-auto-configuration.testing)

---

## Checkpoint capstone

Terapkan pola DI & IoC Modul 18 ke arsitektur [Capstone Mini Core Banking (M1)](../../capstone-core-banking/README.md#9-fitur-per-milestone) milik **PT Bank Kenari Contoh**:

- [ ] Pastikan seluruh komponen di paket `customer/`, `account/`, `transaction/`, dan `product/` hanya menggunakan **constructor injection** dengan field `private final` tanpa `@Autowired` pada field.
- [ ] Pisahkan bean infrastruktur pusat (`Clock`, formatter, kebijakan saldo/limit) ke kelas `@Configuration(proxyBeanMethods = false)` terstruktur.
- [ ] Siapkan `@Profile` dan `@ConditionalOnProperty` untuk membedakan komponen simulator eksternal lokal dari implementasi sandbox/production pada tahap integrasi nanti.
- [ ] Tambahkan test konteks berbasis `ApplicationContextRunner` atau `@ActiveProfiles` agar pergantian implementasi serta verifikasi graph bean otomatis dijalankan di Maven test.

---

← [17 · Mengenal framework & anatomi project](../17-mengenal-framework-dan-anatomi-project/README.md) · [Bagian II](../README.md) · [Silabus](../../../SILABUS.md) · [19 · Configuration & environment](../19-configuration-dan-environment/README.md) →
