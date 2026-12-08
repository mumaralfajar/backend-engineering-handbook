<!-- status:draft -->
# Modul 17 · Mengenal framework & anatomi project

> **Track:** Spring Boot (Java) · **Bagian II:** Fondasi framework · **Level:** Menengah · **Estimasi:** ±3 jam
>
> **Prasyarat:** [Modul 16 · Clean code, SOLID & design patterns](../../bagian-1-bahasa-java/16-clean-code-solid-dan-design-patterns/README.md) dan seluruh Bagian I Bahasa Java

Setelah menyelesaikan enam belas modul bahasa Java 25 dari dasar hingga design patterns, kini Anda memasuki dunia framework enterprise dengan **Spring Boot 4.2** (berjalan di atas Spring Framework 7.1, Jakarta EE 11, dan JDK 25 LTS). Pada modul pertama Bagian II ini, kita mengupas perbedaan mendasar antara Spring Framework murni dengan Spring Boot, membaca anatomi project hasil **Spring Initializr**, melihat cara kerja **auto-configuration** dan modularisasi **starter** pada Spring Boot 4, membedah `@SpringBootApplication` bersama **embedded Tomcat 11** dan virtual threads, memanfaatkan **DevTools** secara bijak, serta menata kode menurut gaya **package-by-feature**.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Membedakan peran inti **Spring Framework** (container DI dan modul-modul fondasi) dengan **Spring Boot** (konvensi, starter modular, auto-configuration, dan [embedded server](../../../05-lampiran/glosarium.md#embedded-server)).
2. Membuat dan membaca struktur project Maven dari [Spring Initializr](../../../05-lampiran/glosarium.md#spring-initializr) beserta fungsi Maven Wrapper (`mvnw`, `mvnw.cmd`).
3. Menjelaskan mekanisme kerja [auto-configuration](../../../05-lampiran/glosarium.md#auto-configuration) serta memilih starter modular Spring Boot 4 (`spring-boot-starter-webmvc`, `spring-boot-starter-webmvc-test`) secara tepat.
4. Menguraikan fungsi gabungan `@SpringBootApplication` dan peran **embedded Tomcat 11** yang menjalankan virtual threads Java 25.
5. Menjelaskan cara kerja [DevTools](../../../05-lampiran/glosarium.md#devtools) saat development lokal dan alasan ia otomatis mati di artefak produksi.
6. Menerapkan struktur [package-by-feature](../../../05-lampiran/glosarium.md#package-by-feature) dibanding package-by-layer agar kode **Mini Core Banking Bank Kenari** siap berevolusi menjadi modular monolith.

## Konsep

### Masalah yang diselesaikan

Pada modul-modul Java murni di Bagian I, setiap program dimulai dari method `main` yang merakit objek layanan secara manual (`new Repository()`, `new Service(repo)`), tidak memiliki web server HTTP bawaan, tidak membaca berkas YAML bertingkat per environment, dan langsung berhenti begitu instruksi terakhir selesai. Untuk membangun layanan perbankan seperti **PT Bank Kenari Contoh** (**Bank Kenari**, kode bank `990`) dengan cabang di Jakarta (`901`), Makassar (`902`), dan Jayapura (`903`), tim membutuhkan jauh lebih dari sekadar logika perhitungan `BigDecimal`.

Sebuah aplikasi perbankan harus menyalakan HTTP server yang tangguh di port tertentu, menerjemahkan JSON permintaan nasabah ke Java `record`, mengelola ratusan request serentak memakai virtual threads, mengikat konfigurasi eksternal, menyediakan pemutusan koneksi aman ([graceful shutdown](../../../05-lampiran/glosarium.md#graceful-shutdown)) saat deployment bergulir, dan tetap mudah diuji dalam isolasi. Menulis seluruh integrasi Tomcat, Jackson JSON mapper, validasi servlet, dan IoC container dari nol dengan XML ratusan baris seperti di awal era Java EE jelas membuang berminggu-minggu waktu tim. Spring Boot menyelesaikan persoalan infrastruktur tersebut lewat konvensi yang masuk akal sejak detik pertama.

### Spring Framework vs Spring Boot

Istilah "Spring" sering dipakai secara longgar, padahal ada dua lapisan berbeda di balik proyek yang Anda bangun:

- **Spring Framework (versi 7.1 pada seri Spring Boot 4.2)**: adalah fondasi inti berisi [IoC container](../../../05-lampiran/glosarium.md#ioc-container) (`ApplicationContext`), mekanisme AOP proxy yang sudah Anda praktikkan di Modul 16, abstraksi transaksi (`@Transactional`), Spring Web MVC (`DispatcherServlet`, `@RestController`), serta utilitas data (`JdbcClient`). Apabila hanya memakai Spring Framework murni tanpa Spring Boot, pengembang harus merakit sendiri daftar versi library yang kompatibel (Tomcat, Jackson, SLF4J, Logback, JUnit), mengonfigurasi `DispatcherServlet`, serta memelihara integrasi servlet container secara manual.
- **Spring Boot (versi 4.2.0)**: adalah lapisan akselerasi berpendapat tegas (opinionated) yang berdiri **di atas** Spring Framework. Spring Boot mengotomatiskan pemilihan versi dependensi yang teruji kompatibel melalui `spring-boot-dependencies` BOM, membundel **embedded server** (Tomcat 11), serta mendaftarkan bean standar berdasarkan kondisi classpath saat runtime. Spring Boot **bukan** pengganti Spring Framework, melainkan penyusun otomatis agar aplikasi Spring produksi dapat dinyalakan dalam satu perintah `main`.

Singkatnya, Spring Framework bertanggung jawab atas model pemrograman (dependency injection, MVC routing, deklarasi transaksi, validasi data), sedangkan Spring Boot bertugas merangkai komponen-komponen tersebut menjadi layanan berdiri sendiri tanpa puluhan file konfigurasi XML. Saat Anda memperbarui kode controller di laptop, setiap anotasi `@GetMapping`, `@PostMapping`, atau `@RestController` sebenarnya milik Spring Framework, sedangkan kemampuan mengemas aplikasi menjadi satu fat JAR lengkap dengan metrik startup milik Spring Boot.

> [!NOTE]
> **Yang baru di versi berikutnya:** Pada lini **Spring Boot 4** (berbasis Spring Framework 7 dan baseline minimal Java 17 dengan dukungan penuh Java 25), tim Spring memecah jar monolitik lama `spring-boot-autoconfigure` menjadi puluhan modul kecil per teknologi. Dampaknya langsung terasa: starter web klasik `spring-boot-starter-web` digantikan oleh starter modular eksplisit `spring-boot-starter-webmvc` (beserta pasangan pengujiannya `spring-boot-starter-webmvc-test`), Jackson dinaikkan ke seri **Jackson 3**, JUnit Jupiter ke **6.x**, dan dukungan server bawaan difokuskan pada Tomcat 11 serta Jetty (dukungan embedded Undertow resmi dihapus dari Spring Boot 4).

### Spring Initializr dan Struktur Project

Di dunia Java modern, pengembang jarang menyusun folder `pom.xml` serta skrip wrapper dari layar kosong. Kita memakai **[Spring Initializr](../../../05-lampiran/glosarium.md#spring-initializr)**—baik lewat UI web `start.spring.io`, curl API, atau plugin IntelliJ IDEA maupun VS Code—untuk menghasilkan kerangka awal project yang sudah pin versinya:

```text
bank-anatomi/
├── .mvn/
│   └── wrapper/
│       └── maven-wrapper.properties      # Mengunci versi Maven yang diunduh wrapper
├── mvnw                                  # Skrip Maven Wrapper untuk Linux/macOS/WSL
├── mvnw.cmd                              # Skrip Maven Wrapper untuk Windows PowerShell/CMD
├── pom.xml                               # Parent BOM Spring Boot 4.2.0 & daftar starter
└── src/
    ├── main/
    │   ├── java/com/example/belajar/anatomi/
    │   │   ├── AnatomiBankApplication.java
    │   │   ├── health/                   # Fitur health check bank
    │   │   ├── product/                  # Fitur katalog produk tabungan
    │   │   └── branch/                   # Fitur daftar cabang & zona waktu
    │   └── resources/
    │       └── application.yml           # Konfigurasi aplikasi terpusat
    └── test/
        └── java/com/example/belajar/anatomi/
            ├── AnatomiBankApplicationTests.java
            └── product/ProductControllerWebTest.java
```

Perhatikan kehadiran berkas `mvnw` dan `mvnw.cmd`. Seperti dibahas di Modul 14 dan [SETUP.md](../../../SETUP.md), **Maven Wrapper** menjamin seluruh developer di tim **Bank Kenari** maupun runner GitHub Actions memakai versi Maven yang sama persis tanpa harus mewajibkan instalasi Maven global berversi identik di setiap laptop. Mode `only-script` hanya menyimpan skrip teks ringan (`mvnw`, `mvnw.cmd`, `maven-wrapper.properties`) di Git tanpa mencemari repository dengan file biner `.jar`.

Selain itu, perhatikan pula konvensi standar Maven yang memisahkan kode sumber produksi (`src/main/java`), berkas konfigurasi serta skrip migrasi (`src/main/resources`), kode test otomatis (`src/test/java`), dan sumber daya khusus lingkungan uji coba (`src/test/resources`). Pemisahan fisik tersebut memastikan test fixture atau konfigurasi mock tidak pernah bocor ke dalam fat JAR yang dijalankan di server produksi.

### Auto-Configuration dan Starter

Ketika melihat `pom.xml` aplikasi Spring Boot, Anda cukup mendeklarasikan satu baris **[starter](../../../05-lampiran/glosarium.md#starter)** seperti `spring-boot-starter-webmvc` alih-alih mendaftar dua puluh lima artifact Jackson, Tomcat, Servlet API, logging Logback, dan Spring MVC satu per satu dengan nomor versinya masing-masing. Starter berperan sebagai descriptor paket terverifikasi yang seluruh versinya dikunci oleh parent POM `spring-boot-starter-parent:4.2.0`.

Setelah dependensi terpasang di classpath, mekanisme **[auto-configuration](../../../05-lampiran/glosarium.md#auto-configuration)** bekerja saat aplikasi dinyalakan:

1. Spring Boot membaca daftar kelas konfigurasi otomatis yang didaftarkan di berkas metadata `META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports` milik modul-modul starter yang ada di classpath.
2. Setiap kelas auto-configuration mengevaluasi anotasi bersyarat seperti `@ConditionalOnClass` (apakah class `DispatcherServlet` atau Tomcat tersedia?), `@ConditionalOnProperty` (apakah suatu properti YAML aktif?), dan yang terpenting `@ConditionalOnMissingBean`.
3. Berkat `@ConditionalOnMissingBean`, Spring Boot baru mendaftarkan bean bawaan jika Anda **belum** mendefinisikan bean bertipe tersebut sendiri. Begitu Anda menulis bean kustom (misalnya bean `ObjectMapper` / `JsonMapper` atau provider khusus di package Anda), auto-configuration bawaan langsung mengalah dengan tenang tanpa bentrokan!

Bila suatu hari Anda penasaran mengapa sebuah konfigurasi aktif atau justru tidak jalan, nyalakan aplikasi dengan flag `--debug`: Spring Boot akan mencetak **ConditionEvaluationReport** ke konsol berisi daftar positif matches (bean otomatis yang aktif) dan negative matches (yang dilewati beserta alasannya). Kemampuan introspeksi transparan inilah yang membedakan auto-configuration terstruktur Spring Boot dari skrip kerangka sihir yang sulit di-debug saat terjadi konflik konfigurasi di environment staging maupun production.

### `@SpringBootApplication` dan Embedded Tomcat

Lihat kelas titik masuk `AnatomiBankApplication.java`. Satu anotasi `@SpringBootApplication` sebenarnya merupakan komposisi ringkas dari tiga anotasi fundamental Spring:

- **`@SpringBootConfiguration`**: menandai kelas ini sebagai sumber definisi `@Bean` utama milik konteks Spring aplikasi (varian khusus `@Configuration`). Berbeda dari `@Configuration` biasa yang bisa tersebar di banyak modul, hanya ada satu `@SpringBootConfiguration` utama per aplikasi agar test slice seperti `@WebMvcTest` dan `@SpringBootTest` otomatis menemukan titik akar konteks tanpa konfigurasi path tambahan.
- **`@EnableAutoConfiguration`**: menginstruksikan Spring Boot mengaktifkan pemindaian kondisi seluruh auto-configuration dari jar-jar starter pada classpath.
- **`@ComponentScan`**: menyuruh Spring memindai seluruh class beranotasi `@Component`, `@Service`, `@Repository`, `@RestController`, maupun `@Configuration` dimulai dari **package tempat kelas `@SpringBootApplication` berada beserta seluruh sub-package di bawahnya**.

```mermaid
flowchart LR
    M["main() -> SpringApplication.run"] --> CTX["IoC Container<br/>(ApplicationContext)"]
    CTX --> AC["Auto-Configuration<br/>(@ConditionalOnMissingBean)"]
    CTX --> CS["Component Scan<br/>(com.example.belajar.anatomi.*)"]
    AC --> T["Embedded Tomcat 11<br/>(HTTP :8080 + Virtual Threads)"]
    C["Client HTTP"] --> T
    T --> DS["DispatcherServlet"]
    DS --> CTRL["Feature Controllers<br/>(health / product / branch)"]
```

Saat `SpringApplication.run(...)` dipanggil pada aplikasi web MVC, Spring Boot menyalakan **[embedded server](../../../05-lampiran/glosarium.md#embedded-server)** **Apache Tomcat 11** secara internal di dalam proses JVM yang sama. Berbeda dari gaya jadul mengemas berkas `.war` lalu mengunggahnya ke server Tomcat eksternal yang berdiri sendiri, pendekatan embedded server membalik model operasi menjadi **single runnable fat JAR**: container Docker Anda cukup menyalin satu berkas `.jar` hasil `mvnw package` dan mengeksekusi `java -jar app.jar`.

Dengan Java 25, mengaktifkan satu properti `spring.threads.virtual.enabled: true` di `application.yml` membuat Tomcat memproses setiap permintaan HTTP yang masuk menggunakan **virtual thread** ringan (Project Loom), bukan lagi terbatas oleh ukuran thread pool OS tradisional sekitar 200 thread! Bagi aplikasi perbankan yang banyak menunggu respons I/O ke database PostgreSQL maupun simulator BI-FAST, dukungan bawaan ini mendongkrak kapasitas request serentak tanpa memaksa tim beralih ke kode reaktif yang kompleks. Sebagai pengingat penting, di atas JDK 25 juga sudah teratasi masalah thread pinning pada blok `synchronized` lawas (JEP 491) sehingga driver JDBC maupun library eksternal klasik jauh lebih ramah terhadap virtual threads.

### DevTools untuk Iterasi Pengembangan

Selama mengutak-atik controller atau layanan di laptop, melakukan compile ulang dan mematikan lalu menghidupkan proses JVM penuh setiap sepuluh detik terasa melelahkan. Menambahkan modul opsional **`spring-boot-devtools`** di `pom.xml` memberi dua percepatan utama:

- **Restart cepat via dua ClassLoader**: DevTools memisahkan semua jar dependensi pihak ketiga (Spring, Tomcat, Jackson) yang jarang berubah ke **base classloader**, sementara kode yang sedang Anda sunting diletakkan di **restart classloader**. Setiap kali Anda melakukan build ulang di IDE (`Build Project` atau simpan file dengan auto-build aktif), DevTools hanya membuang dan memuat ulang restart classloader berisi kode aplikasi Anda—jauh lebih cepat ketimbang mem-boot ulang seluruh JVM dari nol.
- **Konfigurasi lokal nyaman secara otomatis**: DevTools mematikan cache template view selama development dan menyalakan opsi diagnostik yang membantu developer. Selain itu, saat berjalan di lokal, Anda juga dapat memanfaatkan integrasi LiveReload maupun pemicu restart berbasis trigger file agar server tidak restart setengah jalan ketika IDE sedang menyalin belasan file sekaligus. Dan yang terpenting: saat Anda mengemas aplikasi dengan `spring-boot-maven-plugin` (`./mvnw.cmd package`), DevTools secara otomatis **dikecualikan dari fat JAR produksi** agar tidak pernah berjalan di server nyata!

### Package-by-Feature vs Package-by-Layer

Seiring tumbuhnya aplikasi dari tiga endpoint menjadi tiga puluh fitur di **Mini Core Banking Bank Kenari**, penataan package menjadi keputusan arsitektur krusial sejak hari pertama. Bandingkan dua pendekatan utama:

| Kriteria | Package-by-Layer (`controllers/`, `services/`, `models/`) | Package-by-Feature (`health/`, `product/`, `branch/`) |
|---|---|---|
| Navigasi saat mengerjakan satu fitur | Harus melompat antar empat atau lima folder yang berjauhan | Semua controller, service, dan model fitur berkumpul di satu folder |
| Pengendalian akses internal modul | Semua class terpaksa berstatus `public` karena dipanggil lintas package layer | Helper internal (misalnya store atau mapper) cukup **package-private** tanpa `public` |
| Risiko konflik saat jumlah fitur besar | Folder `services/` dan `controllers/` membengkak berisi ratusan file | Batas fitur tetap ramping serta mudah dipetakan ke bounded context DDD |
| Kesiapan menuju modular monolith | Sangat sulit karena seluruh domain tercampur di satu layer teknis | Siap langsung dikunci dengan **Spring Modulith** di Bagian IV |

Karena Java memiliki access modifier default **package-private** (tanpa kata kunci `public`), menata kode dengan gaya **[package-by-feature](../../../05-lampiran/glosarium.md#package-by-feature)** memberi keuntungan arsitektural gratis: Anda dapat membiarkan detail implementasi internal di dalam `com.example.belajar.anatomi.product` tersembunyi dari package fitur lain tanpa menulis konfigurasi ekstra apa pun! Misalnya saat fitur `transaction/` kelak membutuhkan tarif biaya admin tabungan, ia wajib memanggil service kontrak publik di `product/` alih-alih menyentuh kelas penyimpanan mentah di dalam folder `product/`, sehingga batas antar-fitur terjaga otomatis pada waktu kompilasi.

Keuntungan kedua terasa saat menguji aplikasi memakai test slice. Pada proyek **Bank Kenari**, Anda tidak harus menyalakan seluruh puluhan service dan koneksi database hanya untuk memverifikasi perilaku HTTP di `ProductController`: cukup panggil `@WebMvcTest(ProductController.class)` agar Spring Boot hanya memuat komponen web layer milik fitur `product/` bersama stub service yang ringan.

---

## Praktik

Pada bagian praktik ini, kita akan menyusun project **Bank Kenari** `bank-anatomi` menggunakan **Spring Boot 4.2.0** dan **Java 25 LTS** berarsitektur package-by-feature (`health`, `product`, `branch`), menyiapkan Maven Wrapper `only-script`, lalu mengujinya baik lewat suite terintegrasi (`@SpringBootTest` + `@AutoConfigureMockMvc`) maupun test slice terisolasi (`@WebMvcTest`).

> [!NOTE]
> Seluruh berkas project lengkap tersedia di folder `./kode/bank-anatomi` dan solusi latihan di `./solusi/latihan-1` hingga `./solusi/latihan-4`. Gunakan skrip PowerShell penguji pada akhir bagian ini untuk menjalankan seluruh verifikasi sekaligus.

### Langkah 1 · Menyiapkan struktur folder dan `pom.xml`

Siapkan struktur direktori package-by-feature pada terminal PowerShell 7:

```powershell
mkdir bank-anatomi\src\main\java\com\example\belajar\anatomi\health -Force
mkdir bank-anatomi\src\main\java\com\example\belajar\anatomi\product -Force
mkdir bank-anatomi\src\main\java\com\example\belajar\anatomi\branch -Force
mkdir bank-anatomi\src\main\resources -Force
mkdir bank-anatomi\src\test\java\com\example\belajar\anatomi\product -Force
Set-Location bank-anatomi
```

Simpan deskriptor build Maven `bank-anatomi/pom.xml` dengan daftar dependensi modular Spring Boot 4 berikut:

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
    <artifactId>bank-anatomi</artifactId>
    <version>0.1.0-SNAPSHOT</version>
    <name>bank-anatomi</name>
    <description>Contoh struktur dasar Spring Boot 4.2.0 untuk PT Bank Kenari Contoh</description>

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
            <artifactId>spring-boot-devtools</artifactId>
            <scope>runtime</scope>
            <optional>true</optional>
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

Kemudian hasilkan skrip Maven Wrapper ringan tanpa menyimpan binary `.jar` ke repository menggunakan:

```powershell
mvn -N wrapper:wrapper -Dtype=only-script
```

Selanjutnya tulislah file konfigurasi `bank-anatomi/src/main/resources/application.yml`:

```yaml
spring:
  application:
    name: bank-kenari-anatomi
  threads:
    virtual:
      enabled: true

server:
  port: 8080
  shutdown: graceful
```

### Langkah 2 · Menulis entry point `@SpringBootApplication` dan bean `Clock`

Tuliskan kelas utama `bank-anatomi/src/main/java/com/example/belajar/anatomi/AnatomiBankApplication.java`. Selain menyalakan `SpringApplication.run(...)`, kelas ini mendaftarkan `@Bean Clock systemClock()` sesuai aturan capstone (`BR-15`) agar tidak ada satu pun fitur yang memanggil waktu sistem secara liar tanpa bisa diganti saat test:

```java
// File: bank-anatomi/src/main/java/com/example/belajar/anatomi/AnatomiBankApplication.java
package com.example.belajar.anatomi;

import java.time.Clock;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;

@SpringBootApplication
public class AnatomiBankApplication {

    public static void main(String[] args) {
        SpringApplication.run(AnatomiBankApplication.class, args);
    }

    // Menyediakan Clock UTC agar seluruh komponen waktu mudah diuji secara deterministik.
    @Bean
    Clock systemClock() {
        return Clock.systemUTC();
    }
}
```

### Langkah 3 · Menulis fitur `health`, `product`, dan `branch` (Package-by-Feature)

Mulailah dari paket fitur kesehatan sistem `health/`. Buat DTO respons `HealthResponse.java` dan controller `HealthController.java` yang meng-inject `Clock` melalui constructor injection:

```java
// File: bank-anatomi/src/main/java/com/example/belajar/anatomi/health/HealthResponse.java
package com.example.belajar.anatomi.health;

import java.time.Instant;

public record HealthResponse(
        String bankName,
        String bankCode,
        String status,
        Instant timestampUtc
) {
}
```

```java
// File: bank-anatomi/src/main/java/com/example/belajar/anatomi/health/HealthController.java
package com.example.belajar.anatomi.health;

import java.time.Clock;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/health")
public class HealthController {

    private final Clock clock;

    public HealthController(Clock clock) {
        this.clock = clock;
    }

    @GetMapping
    public HealthResponse cekKesehatan() {
        return new HealthResponse(
                "PT Bank Kenari Contoh",
                "990",
                "UP",
                clock.instant()
        );
    }
}
```

Berikutnya susun paket fitur produk tabungan `product/` dengan presisi nominal `BigDecimal` dari `String` sesuai aturan finansial capstone (`BR-01`). Konstruksi dari literal string (`new BigDecimal("50000.00")`) wajib dipertahankan karena `new BigDecimal(double)` berisiko membawa representasi biner tidak akurat, sedangkan Jackson 3 pada endpoint controller langsung melakukan serialization nilai numerik desimal ke payload JSON secara konsisten:

```java
// File: bank-anatomi/src/main/java/com/example/belajar/anatomi/product/SavingsProduct.java
package com.example.belajar.anatomi.product;

import java.math.BigDecimal;

public record SavingsProduct(
        String code,
        String name,
        BigDecimal minBalance,
        BigDecimal monthlyAdminFee
) {
}
```

```java
// File: bank-anatomi/src/main/java/com/example/belajar/anatomi/product/ProductService.java
package com.example.belajar.anatomi.product;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import org.springframework.stereotype.Service;

@Service
public class ProductService {

    private final List<SavingsProduct> catalog = List.of(
            new SavingsProduct(
                    "TAB-REGULER",
                    "Tabungan Kenari Reguler",
                    new BigDecimal("50000.00"),
                    new BigDecimal("10000.00")
            ),
            new SavingsProduct(
                    "TAB-MUDA",
                    "Tabungan Kenari Muda",
                    new BigDecimal("10000.00"),
                    new BigDecimal("0.00")
            )
    );

    public List<SavingsProduct> semuaProduk() {
        return catalog;
    }

    public Optional<SavingsProduct> cariBerdasarkanKode(String code) {
        return catalog.stream()
                .filter(p -> p.code().equalsIgnoreCase(code))
                .findFirst();
    }
}
```

```java
// File: bank-anatomi/src/main/java/com/example/belajar/anatomi/product/ProductController.java
package com.example.belajar.anatomi.product;

import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/products")
public class ProductController {

    private final ProductService productService;

    public ProductController(ProductService productService) {
        this.productService = productService;
    }

    @GetMapping
    public List<SavingsProduct> daftarProduk() {
        return productService.semuaProduk();
    }

    @GetMapping("/{code}")
    public ResponseEntity<SavingsProduct> detailProduk(@PathVariable String code) {
        return productService.cariBerdasarkanKode(code)
                .map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.notFound().build());
    }
}
```

Terakhir, siapkan paket fitur cabang `branch/` (`BranchInfo.java` dan `BranchController.java`) yang menyajikan tiga zona waktu operasional Indonesia milik **Bank Kenari** (`Asia/Jakarta`, `Asia/Makassar`, `Asia/Jayapura`). Anda dapat melihat berkas lengkapnya langsung pada `kode/bank-anatomi/src/main/java/com/example/belajar/anatomi/branch/`.

### Langkah 4 · Menulis Pengujian `@SpringBootTest` dan `@WebMvcTest` (Spring Boot 4)

Perhatikan perubahan lokasi package anotasi test di **Spring Boot 4**: `@AutoConfigureMockMvc` dan `@WebMvcTest` kini berada pada package modular **`org.springframework.boot.webmvc.test.autoconfigure.*`** (disediakan otomatis oleh `spring-boot-starter-webmvc-test`). Mari tulis pengujian integrasi penuh beserta slice test web MVC-nya:

```java
// File: bank-anatomi/src/test/java/com/example/belajar/anatomi/AnatomiBankApplicationTests.java
package com.example.belajar.anatomi;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class AnatomiBankApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void healthEndpoint_MengembalikanIdentitasBankKenari() throws Exception {
        mockMvc.perform(get("/api/v1/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.bankName").value("PT Bank Kenari Contoh"))
                .andExpect(jsonPath("$.bankCode").value("990"))
                .andExpect(jsonPath("$.status").value("UP"))
                .andExpect(jsonPath("$.timestampUtc").isNotEmpty());
    }

    @Test
    void productsEndpoint_MengembalikanDaftarDanDetailProduk() throws Exception {
        mockMvc.perform(get("/api/v1/products"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].code").value("TAB-REGULER"))
                .andExpect(jsonPath("$[0].minBalance").value(50000.00));

        mockMvc.perform(get("/api/v1/products/TAB-MUDA"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.monthlyAdminFee").value(0.00));

        mockMvc.perform(get("/api/v1/products/TIDAK-ADA"))
                .andExpect(status().isNotFound());
    }

    @Test
    void branchesEndpoint_MengembalikanTigaZonaWaktuIndonesia() throws Exception {
        mockMvc.perform(get("/api/v1/branches"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(3))
                .andExpect(jsonPath("$[0].timeZone").value("Asia/Jakarta"))
                .andExpect(jsonPath("$[1].timeZone").value("Asia/Makassar"))
                .andExpect(jsonPath("$[2].timeZone").value("Asia/Jayapura"));
    }
}
```

```java
// File: bank-anatomi/src/test/java/com/example/belajar/anatomi/product/ProductControllerWebTest.java
package com.example.belajar.anatomi.product;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(ProductController.class)
@Import(ProductService.class)
class ProductControllerWebTest {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void sliceWebMvc_HanyaMemuatLayerWebProduk() throws Exception {
        mockMvc.perform(get("/api/v1/products/TAB-REGULER"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value("TAB-REGULER"))
                .andExpect(jsonPath("$.minBalance").value(50000.00));
    }
}
```

### Langkah 5 · Menjalankan dan Menguji Project

Untuk menyalakan server embedded Tomcat 11 memakai Maven Wrapper di PowerShell (pastikan `$env:JAVA_HOME` menunjuk ke JDK 25):

```powershell
.\mvnw.cmd spring-boot:run
```

Jika ingin menguji seluruh kode contoh dan keempat solusi latihan Modul 17 sekaligus secara otomatis:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Hasil yang diharapkan:

```text
=== Menguji kode Modul 17 Spring Boot 4.2.0 ===
LULUS  kode/bank-anatomi (mvnw test)
LULUS  solusi/latihan-1 (mvn test)
LULUS  solusi/latihan-2 (mvn test)
LULUS  solusi/latihan-3 (mvn test)
LULUS  solusi/latihan-4 (mvn test)
SEMUA LULUS (5/5 pemeriksaan Modul 17 Spring Boot).
```

---

## Konvensi & best practice production

1. **Selalu sertakan dan gunakan Maven Wrapper (`mvnw` / `mvnw.cmd`)**: kunci versi build tool tim melalui `.mvn/wrapper/maven-wrapper.properties` dan jangan meng-commit biner `.jar` wrapper (`mvn -N wrapper:wrapper -Dtype=only-script`).
2. **Gunakan starter modular Spring Boot 4 secara spesifik**: nyatakan `spring-boot-starter-webmvc` dan `spring-boot-starter-webmvc-test` (atau modul test spesifik lain seperti `spring-boot-starter-data-jpa-test` nanti) agar classpath serta gambar native AOT tetap rampung ramping dan startup cepat.
3. **Konfigurasikan `server.shutdown: graceful`**: tanpa graceful shutdown, container yang menerima sinyal `SIGTERM` saat deploy bergulir langsung memutus transaksi atau transfer yang sedang berlangsung di tengah eksekusi. Graceful shutdown menunggu permintaan aktif selesai sampai batas waktu tertentu sebelum mematikan konteks aplikasi.
4. **Suntikkan `java.time.Clock` sebagai `@Bean` pusat**: di perbankan, pemisahan antara tanggal bisnis (`BusinessDate`) dan waktu sistem mutlak terpusat. Menghindari pemanggilan `Instant.now()` mentah mempermudah simulasi cut-off pukul 21:00 WIB dan tanggal tutup buku akhir bulan pada test.
5. **Adopsi package-by-feature sejak modul pertama**: letakkan model internal, validator, dan store dalam visibilitas package-private agar antar fitur hanya berkomunikasi lewat kontrak service publik.

> [!IMPORTANT]
> **Di production:** Jangan pernah mengaktifkan DevTools atau mengandalkan fitur restart classloader pada lingkungan produksi. Ketika Anda mengemas aplikasi dengan `./mvnw.cmd package`, `spring-boot-maven-plugin` otomatis menyingkirkan `spring-boot-devtools` selama dependency tersebut diberi `<optional>true</optional>`. Selain itu, hindari memakai flag `--debug` secara permanen di server produksi karena laporan evaluasi kondisi bisa membanjiri log startup saat autoscaling mendadak.

---

## Kesalahan umum (anti-pattern)

### 1. Meletakkan kelas `@SpringBootApplication` di luar root package (atau di default package tanpa nama)

```java
// Salah: kelas Main berada di com.example.belajar.anatomi.bootstrap, sehingga fitur lain tidak ter-scan!
package com.example.belajar.anatomi.bootstrap;

@SpringBootApplication
public class AnatomiBankApplication { ... }
```

Akibatnya: `@ComponentScan` bawaan hanya memindai `com.example.belajar.anatomi.bootstrap` dan sub-package-nya saja. Controller serta service yang tinggal di `com.example.belajar.anatomi.product` atau `.health` sama sekali tidak didaftarkan menjadi bean, lalu seluruh panggilan endpoint berujung `404 Not Found`.

```java
// Benar: letakkan @SpringBootApplication tepat di root package aplikasi agar memayungi semua fitur.
package com.example.belajar.anatomi;

@SpringBootApplication
public class AnatomiBankApplication { ... }
```

### 2. Mengimpor paket test annotation Spring Boot 3 pada proyek Spring Boot 4

```java
// Salah: di Spring Boot 4, package lama ...boot.test.autoconfigure.web.servlet sudah dipindah!
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
```

Akibatnya: kompilasi gagal dengan error `package org.springframework.boot.test.autoconfigure.web.servlet does not exist` walaupun Anda sudah menambahkan `spring-boot-starter-test`.

```java
// Benar: pakai starter dan package modular baru milik Spring Boot 4.
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
```

### 3. Menggunakan `Package-by-Layer` serba `public` yang memicu spaghetti dependency

Ketika tim menumpuk 40 file di `controller/`, 40 file di `service/`, dan 40 file di `repository/`, setiap kelas terpaksa diberi modifier `public`. Lama-kelamaan developer menulis jalan pintas menyuntikkan `AccountRepository` milik modul sebelah langsung ke `LoanController` karena tidak ada batasan kompiler, menghancurkan kohesi arsitektur sebelum sistem sempat berkembang jauh.

> [!WARNING]
> **Jebakan:** Di mesin Windows yang memiliki beberapa versi JDK terpasang (misalnya JDK 21 di System PATH serta Temurin JDK 25 di `.jdks`), menjalankan `mvn` atau `.\mvnw.cmd` memakai `JAVA_HOME` yang masih menunjuk JDK lama akan memicu error kompilasi `Fatal error compiling: invalid target release: 25`. Selalu verifikasi kedua variabel dengan perintah `.\mvnw.cmd -v` dan pastikan baris `Java version:` dan `runtime:` menunjuk ke **JDK 25**.

---

## Di dunia nyata

Pada industri perbankan, dompet digital, dan BUMN keuangan Indonesia yang mengandalkan Java serta Spring Boot—serupa konteks **Mini Core Banking PT Bank Kenari Contoh**—pemilihan struktur project yang tepat sejak awal menghemat ratusan jam refactoring kelak:

1. **Startup Cepat & Hemat Memori di Cluster Kubernetes**: pemecahan auto-configuration di **Spring Boot 4** menurunkan jumlah class yang dipindai saat boot dan memangkas konsumsi memori kontainer secara nyata, sementara Java 25 virtual threads menjaga biaya pod tetap rendah saat menerima lonjakan notifikasi payment gateway SNAP BI atau BI-FAST secara bersamaan. Pengurangan ukuran classpath juga membuat build AOT cache maupun GraalVM native image semakin efisien bila tim membutuhkan skala burst instan.
2. **Pemisahan Fitur Demi Audit Bank & OJK**: penataan **package-by-feature** (`customer/`, `account/`, `transaction/`, `audit/`, `approval/`) membuat auditor TI dan engineer baru dapat menginspeksi seluruh aturan bisnis maker-checker atau pencatatan jurnal double-entry di satu paket terkurung tanpa tersesat menyusuri ratusan kelas serba campur di satu folder raksasa.
3. **Fondasi Evolusi ke Spring Modulith**: saat monolith Bank Kenari berkembang menjadi puluhan konteks bisnis di Bagian IV, kode yang sejak Modul 17 menghormati batas package-private per fitur dapat langsung diaudit konsistensinya memakai tes modul otomatis Spring Modulith sebelum ada satu pun service yang perlu dipecah ke jaringan terpisah.
4. **Standarisasi Platform Engineering Internal**: tim perbankan skala menengah biasanya menerbitkan starter internal organisasi sendiri di Maven registry privat yang mengemas konfigurasi log JSON, header korelasi transaksi, batas timeout embedded Tomcat, dan metrik kesehatan standar memakai prinsip `@ConditionalOnMissingBean` yang Anda pelajari pada latihan modul ini.

Tambahan pula, ketika perusahaan menerapkan pipeline CI/CD untuk merilis pembaruan core banking, struktur folder yang bersih sejak hari pertama mempercepat tahap build, test, dan keamanan statis: test unit serta test slice `@WebMvcTest` berjalan dalam hitungan detik pada setiap pull request, sementara test integrasi penuh `@SpringBootTest` memastikan seluruh konfigurasi bean dan jalur endpoint benar-benar menyatu sebelum image kontainer dipromosikan ke lingkungan staging.

```text
Alur Boot & Request Bank Kenari (Spring Boot 4.2 + Java 25)
  mvnw package / run -> AnatomiBankApplication (@SpringBootApplication)
                          ├─► Auto-Configuration (WebMvc, Jackson 3, Clock)
                          └─► Embedded Tomcat 11 (:8080, Virtual Threads)
                                └─► DispatcherServlet -> health / product / branch
```

---

## Latihan

Kerjakan keempat latihan berjenjang di bawah ini dan uji hasilnya otomatis via `pwsh -NoProfile -File .\kode\uji.ps1`:

1. **[Dasar] Filter Cabang Berdasarkan Zona Waktu (`solusi/latihan-1`)**: Bangun endpoint `GET /api/v1/branches` pada struktur package-by-feature `branch/` yang menerima `@RequestParam(required = false) String timeZone` (mengembalikan seluruh tiga cabang jika kosong, atau menyaring secara case-insensitive bila parameter dikirim), lalu uji menggunakan `@WebMvcTest(BranchController.class)`.
   *Kriteria selesai:* `mvn -B test` di folder `solusi/latihan-1` membuktikan panggilan tanpa parameter mengembalikan 3 item dan `?timeZone=Asia/Makassar` mengembalikan cabang `902` Makassar. Pembanding: [BranchController.java](./solusi/latihan-1/src/main/java/com/example/belajar/latihan1/branch/BranchController.java) dan [penjelasan solusi](./solusi/latihan-1/README.md).

2. **[Menengah] Simulasi `@ConditionalOnMissingBean` (`solusi/latihan-2`)**: Buat interface `BankBannerProvider` dan kelas `@AutoConfiguration` `BankBannerAutoConfiguration` yang menyediakan implementasi default `"BANK-KENARI-DEFAULT"` hanya ketika belum ada bean lain bertipe sama (`@ConditionalOnMissingBean`), lalu buktikan kedua kasus memakai `ApplicationContextRunner`.
   *Kriteria selesai:* Kedua skenario test pada `BankBannerAutoConfigurationTest` lulus: mengembalikan default saat bean pengguna kosong, dan otomatis digantikan ketika `@Configuration` kustom hadir. Pembanding: [BankBannerAutoConfiguration.java](./solusi/latihan-2/src/main/java/com/example/belajar/latihan2/banner/BankBannerAutoConfiguration.java) dan [penjelasan solusi](./solusi/latihan-2/README.md).

3. **[Menengah] Embedded Tomcat, Context Path & Virtual Threads (`solusi/latihan-3`)**: Konfigurasikan `server.servlet.context-path=/core` dan `spring.threads.virtual.enabled=true` di `application.yml`, buat endpoint `/api/v1/runtime-info` yang melaporkan `Thread.currentThread().isVirtual()`, serta uji memakai Tomcat port acak nyata (`@SpringBootTest(webEnvironment = RANDOM_PORT)` + `RestClient`).
   *Kriteria selesai:* `TomcatVirtualThreadsTest` sukses memanggil `http://localhost:{port}/core/api/v1/runtime-info` dan menegaskan `virtualThread` bernilai `true`. Pembanding: [Latihan3Application.java](./solusi/latihan-3/src/main/java/com/example/belajar/latihan3/Latihan3Application.java) dan [penjelasan solusi](./solusi/latihan-3/README.md).

4. **[Tantangan] Enkapsulasi Package-Private pada Package-by-Feature (`solusi/latihan-4`)**: Susun komponen internal `ProductCatalogStore` tanpa modifier `public` (package-private) di dalam paket `product/` yang hanya diakses lewat service publik `ProductCatalogService`, lalu uji menggunakan `Modifier.isPublic(...)` pada unit test konteks Spring.
   *Kriteria selesai:* Test memverifikasi `ProductCatalogStore` tidak berstatus `public`, `ProductCatalogService` berstatus `public`, dan service tetap berhasil memuat daftar produk tabungan Bank Kenari. Pembanding: [ProductCatalogStore.java](./solusi/latihan-4/src/main/java/com/example/belajar/latihan4/product/ProductCatalogStore.java) dan [penjelasan solusi](./solusi/latihan-4/README.md).

---

## Ringkasan

- **Spring Framework 7.1** menyediakan container DI, Web MVC, dan abstraksi inti, sementara **Spring Boot 4.2** menambahkan **[starter](../../../05-lampiran/glosarium.md#starter)** modular (`spring-boot-starter-webmvc`, `spring-boot-starter-webmvc-test`), **[auto-configuration](../../../05-lampiran/glosarium.md#auto-configuration)** berbasis kondisi, dan **[embedded server](../../../05-lampiran/glosarium.md#embedded-server)** Tomcat 11 siap jalan.
- Project modern dibentuk memakai **[Spring Initializr](../../../05-lampiran/glosarium.md#spring-initializr)** beserta skrip ringan Maven Wrapper (`mvnw`, `mvnw.cmd`) agar seluruh tim dan CI memakai versi build tool konsisten.
- Satu anotasi `@SpringBootApplication` menggabungkan `@SpringBootConfiguration`, `@EnableAutoConfiguration`, serta `@ComponentScan` yang memindai seluruh sub-package di bawah package root, sementara virtual threads Java 25 langsung aktif lewat `spring.threads.virtual.enabled: true`.
- **[DevTools](../../../05-lampiran/glosarium.md#devtools)** mempercepat iterasi lokal dengan pemisahan classloader dan otomatis nonaktif di fat JAR produksi, sedangkan gaya **[package-by-feature](../../../05-lampiran/glosarium.md#package-by-feature)** menjaga batas akses internal modul menggunakan visibilitas package-private Java.

---

## Referensi resmi

- [Spring Boot Reference Documentation — Developing with Spring Boot & Build Systems](https://docs.spring.io/spring-boot/reference/using/index.html)
- [Spring Boot Reference Documentation — Auto-Configuration & `@SpringBootApplication`](https://docs.spring.io/spring-boot/reference/using/auto-configuration.html)
- [Spring Boot Reference Documentation — Embedded Servlet Web Server & Virtual Threads](https://docs.spring.io/spring-boot/reference/web/servlet.html)
- [Spring Boot Reference Documentation — Developer Tools (`spring-boot-devtools`)](https://docs.spring.io/spring-boot/reference/using/devtools.html)
- [Spring Boot 4 Migration Notes & Modular Starters](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.0-Migration-Guide)

---

## Checkpoint capstone

Terapkan konsep anatomi project Modul 17 ke fondasi [Capstone Mini Core Banking (M1)](../../capstone-core-banking/README.md#9-fitur-per-milestone) milik **PT Bank Kenari Contoh**:

- [ ] Hasilkan kerangka project Spring Boot `4.2.0` + Java `25` (`com.example.corebanking`) lengkap dengan Maven Wrapper `only-script` (`mvnw`, `mvnw.cmd`, `.mvn/wrapper/maven-wrapper.properties`).
- [ ] Gunakan starter modular `spring-boot-starter-webmvc` dan `spring-boot-starter-webmvc-test`, aktifkan `spring.threads.virtual.enabled: true` serta `server.shutdown: graceful` di `application.yml`.
- [ ] Tata struktur package secara **package-by-feature** (`customer/`, `account/`, `transaction/`, `product/`, `health/`) di bawah root package `com.example.corebanking` dengan kelas aplikasi utama di root tersebut.
- [ ] Daftarkan bean `Clock` pusat di kelas aplikasi utama dan sediakan test boot `@SpringBootTest` + `@AutoConfigureMockMvc` yang memastikan endpoint awal `/api/v1/health` mengembalikan status `UP` sebelum melangkah ke Modul 18.

---

← [16 · Clean code, SOLID & design patterns](../../bagian-1-bahasa-java/16-clean-code-solid-dan-design-patterns/README.md) · [Bagian II](../README.md) · [Silabus](../../../SILABUS.md) · [18 · Dependency Injection & IoC](../18-dependency-injection-dan-ioc/README.md) →
