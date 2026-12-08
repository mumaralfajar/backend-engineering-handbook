<!-- status:draft -->

# Modul 14 · Package, build tool & struktur project

> **Track:** Spring Boot (Java) · **Bagian I:** Bahasa dari nol (Java) · **Level:** Pemula · **Estimasi:** ±4 jam

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Membaca serta menyusun berkas [pom.xml](../../../05-lampiran/glosarium.md#pom-xml) untuk **[Maven](../../../05-lampiran/glosarium.md#maven)** meliputi koordinat GAV (`groupId`, `artifactId`, `version`) dan aturan [dependency scope](../../../05-lampiran/glosarium.md#dependency-scope) (`compile`, `test`, `runtime`, `provided`).
2. Menjalankan fase standar Maven lifecycle beserta plugin inti, menyusun struktur project multi-module memakai parent POM, dan mengunci versi Maven tim via [Maven Wrapper](../../../05-lampiran/glosarium.md#maven-wrapper).
3. Membandingkan pendekatan deklaratif XML pada Maven dengan skrip Kotlin DSL milik [Gradle](../../../05-lampiran/glosarium.md#gradle) (`build.gradle.kts`) sehingga familier membaca kedua ekosistem di dunia kerja.
4. Memahami cara kerja arsip [JAR](../../../05-lampiran/glosarium.md#jar), mekanisme [classpath](../../../05-lampiran/glosarium.md#classpath) klasik vs fat JAR Spring Boot, serta enkapsulasi modul melalui Java Platform Module System ([JPMS](../../../05-lampiran/glosarium.md#jpms)).
5. Menerapkan struktur direktori baku `src/main/java` dan `src/test/java` sesuai konvensi Maven untuk fondasi aplikasi **Bank Rekaan Nusantara**.

---

## Konsep

Sampai Modul 13, kita mengompilasi berkas sumber memakai perintah `javac` langsung dan meluncurkan JVM dengan `java -cp`. Cara manual itu bagus untuk memahami proses kompilasi mentah, namun tidak praktis begitu proyek backend **Bank Rekaan Nusantara** bergantung pada puluhan library eksternal (Spring Boot Web, PostgreSQL JDBC driver, Jackson, JUnit Jupiter, Mockito, JaCoCo): Anda harus melacak seluruh dependensi transitif satu per satu, mengunduh file `.jar`, menyinkronkan flag `--release 25`, lalu menyusun arsip distribusi akhir secara manual.

Di ekosistem JVM enterprise, tugas orkestrasi kompilasi, resolusi dependensi dari Maven Central, eksekusi unit test, hingga pengemasan artefak produksi dijalankan otomatis oleh **build tool** seperti **[Maven](../../../05-lampiran/glosarium.md#maven)** atau **[Gradle](../../../05-lampiran/glosarium.md#gradle)**. Untuk jalur Spring Boot pada kurikulum ini, kita memprioritaskan Maven dengan konfigurasi deklaratif `pom.xml`, sembari mempelajari Gradle sebagai pembanding dan mengenal JPMS (`module-info.java`) pada tingkat bahasa Java 25.

```
Ekosistem Build & Kemasan Bank Rekaan Nusantara (JDK 25 + Maven)
   │
   ├──► Project Object Model (pom.xml)
   │       ├─► Koordinat GAV (groupId : artifactId : version)
   │       ├─► Dependency Scope (compile | test | runtime | provided)
   │       └─► Multi-Module Parent (<packaging>pom</packaging> -> bank-domain + bank-app)
   │
   ├──► Standard Directory Layout & Lifecycle
   │       ├─► src/main/java + src/main/resources | src/test/java + target/
   │       └─► clean -> validate -> compile -> test -> package -> verify
   │
   └──► Runtime Packaging & Modularisasi
           ├─► JAR & Classpath klasik vs Spring Boot executable Uber-JAR
           └─► JPMS (module-info.java: exports & requires sejak Java 9–25)
```

### 1. Maven: `pom.xml`, Koordinat GAV, dan Dependency Scope

Setiap project Maven berpusat pada berkas XML bernama **[pom.xml](../../../05-lampiran/glosarium.md#pom-xml)** (Project Object Model). Tiga elemen identitas paling mendasar pada setiap POM disebut **koordinat GAV**:
1. **`<groupId>`**: penamaan organisasi atau namespace terbalik mengikuti domain, misalnya `com.example.belajar` atau `org.springframework.boot`.
2. **`<artifactId>`**: nama unik modul atau library di dalam grup tersebut, misalnya `bank-domain` atau `bank-app`.
3. **`<version>`**: nomor versi [semantic versioning](../../../05-lampiran/glosarium.md#semantic-versioning), misalnya `1.0.0` (rilis stabil final yang immutable di repository) atau `1.0.0-SNAPSHOT` (artefak pengembangan berjalan yang terus diperbarui).

Saat sebuah modul mencantumkan `<dependency>` di `pom.xml`, Maven otomatis menarik library utama beserta seluruh **dependensi transitif** yang dibutuhkannya dari cache lokal (`%USERPROFILE%\.m2\repository` di Windows atau `~/.m2/repository` di Linux/macOS), atau mengunduhnya terlebih dahulu dari Maven Central jika belum ada di cache lokal. Melalui tag `<scope>`, Anda mengatur di fase mana dependensi tersebut muncul pada classpath:

| Dependency Scope | Tersedia Saat Compile & App Runtime? | Tersedia Saat `mvn test`? | Ikut Masuk Bundel Produksi? | Contoh Nyata di Backend Spring Boot |
| :--- | :--- | :--- | :--- | :--- |
| **`compile`** (default) | Ya | Ya | Ya | `bank-domain`, `spring-boot-starter-webmvc`, library validasi |
| **`runtime`** | Tidak saat compile, **Ya saat runtime** | Ya | Ya | Driver JDBC (`org.postgresql:postgresql`) yang dipanggil lewat interface JDBC standar |
| **`test`** | **Tidak** | Ya | **Tidak** | `junit-jupiter`, `mockito-core`, `assertj-core`, `testcontainers` |
| **`provided`** | Ya saat compile | Ya | **Tidak** (disediakan container) | Jakarta Servlet API saat di-deploy ke server Tomcat eksternal |

Memisahkan `test` dan `runtime` dari `compile` sangat bernilai di proyek nyata: kode bisnis di `src/main/java` secara mekanis dicegah memanggil kelas mock pengujian ataupun bergantung pada kelas internal driver PostgreSQL. Ketika dua library pihak ketiga sama-sama menarik dependensi transitif dengan versi berbeda (misalnya versi Jackson berbeda), Maven memakai aturan jarak terpendek (nearest-wins) pada pohon dependensi, dan tim dapat memaksa versi tunggal terpadu di blok **`<dependencyManagement>`** (atau **Bill of Materials / BOM**) pada parent POM supaya seluruh sub-modul memakai versi aman yang teruji bersama tanpa harus mengulang atribut versi berulang kali.

### 2. Maven Lifecycle, Plugin, Multi-Module, dan Maven Wrapper

Berbeda dari skrip build imperatif, Maven bekerja di atas **standard build lifecycle** yang terstruktur rapi. Ketika Anda mengetik **`mvn package`**, Maven otomatis mengeksekusi fase-fase pendahulunya secara berurutan dalam satu aliran:
`validate` -> `compile` -> `test` -> `package` (mengemas `.jar` di folder `target/`). Sedangkan **`mvn clean package`** menjalankan lifecycle `clean` terlebih dahulu untuk menghapus folder `target/` lama agar tidak ada file `.class` yatim tertinggal sebelum build baru berjalan, dan **`mvn verify`** melangkah lebih jauh menjalankan integration test atau verifikasi kualitas kode.

Seluruh pekerjaan nyata di setiap fase dijalankan oleh **Maven plugin** (misalnya `maven-compiler-plugin` di fase `compile`, `maven-surefire-plugin` di fase `test`, `maven-jar-plugin` di fase `package`). Di proyek multi-module seperti `bank-maven-multi`, praktik paling sehat adalah mendefinisikan `<properties>` (`maven.compiler.release=25`) serta mengunci versi seluruh plugin di bagian **`<pluginManagement>`** pada **parent POM** (`<packaging>pom</packaging>`), lalu modul anak (`bank-domain` dan `bank-app`) cukup menunjuk parent lewat tag `<parent>` sehingga versi Java dan versi plugin konsisten di semua sub-modul.

Bagaimana mencegah kasus klasiknya developer memakai Maven 3.9 di mesin A sedangkan CI memakai Maven 3.10 di mesin B? Jawabannya adalah **[Maven Wrapper](../../../05-lampiran/glosarium.md#maven-wrapper)**! Repository project menyimpan skrip `mvnw` / `mvnw.cmd` plus file konfigurasi `.mvn/wrapper/maven-wrapper.properties` yang mengunci URL rilis persis Apache Maven (`3.10.2` di panduan ini). Ketika pengembang mengetik `./mvnw clean test` (atau `.\mvnw.cmd clean test`), wrapper memastikan setiap orang dan runner CI menjalankan versi Maven identik tanpa bergantung pada instalasi PATH global.

### 3. Gradle (Kotlin DSL) sebagai Pembanding

Walau track Spring Boot pada kurikulum ini memakai Maven, Anda hampir pasti menjumpai **[Gradle](../../../05-lampiran/glosarium.md#gradle)** di berbagai perusahaan teknologi, proyek open-source Spring, maupun proyek Kotlin/Android. Berbeda dari Maven yang memakai file XML kaku, Gradle modern memakai **Kotlin DSL (`build.gradle.kts`)** yang bersifat tipe-kuat dan ringkas:

| Dimensi | Apache Maven (`pom.xml`) | Gradle Kotlin DSL (`build.gradle.kts`) |
| :--- | :--- | :--- |
| **Format Konfigurasi** | XML deklaratif sangat ketat (`<dependencies>`, `<plugins>`) | Skrip Kotlin DSL ringkas & bertipe statis (`implementation(...)`) |
| **Model Eksekusi** | Lifecycle fase linier (`compile` -> `test` -> `package`) | Task DAG (Directed Acyclic Graph) dengan build cache & up-to-date check |
| **Kecepatan Build Inkremental** | Standar (butuh ekstensi seperti `mvnd` untuk daemon) | Daemon permanen + incremental task output caching sangat cepat di monorepo besar |
| **Kurva Belajar & Keterbacaan** | Prediktif, konvensi seragam lintas perusahaan | Sangat fleksibel, namun skrip build kompleks butuh disiplin tinggi agar mudah dirawat |

Hal terpenting dari tabel di atas adalah **konsep fundamentalnya tetap sama**: koordinat GAV, resolusi dependensi dari Maven Central, pembagian `implementation` (= `compile` di Maven) vs `testImplementation` (= `test` di Maven), konvensi `src/main/java`, serta wrapper (`./gradlew` = `./mvnw`) persis sejajar antara keduanya.

### 4. JAR, Classpath, dan Pengantar Java Platform Module System (JPMS)

Hasil akhir kompilasi Maven untuk sebuah modul aplikasi atau library adalah arsip **[JAR](../../../05-lampiran/glosarium.md#jar)** (`*.jar`, yang secara internal sebenarnya file ZIP standar berisi struktur package folder `*.class`, file resource konfigurasi, dan berkas metadata `META-INF/MANIFEST.MF`).

Di sinilah pemula Java sering tersandung dua fakta penting mengenai **[classpath](../../../05-lampiran/glosarium.md#classpath)**:
1. Secara klasik, `maven-jar-plugin` hanya mengemas kode milik modul tersebut (thin JAR). Oleh karena itu, ketika `bank-app-1.0.0.jar` memanggil class dari `bank-domain-1.0.0.jar`, Anda tidak bisa sekadar menjalankan `java -cp bank-app-1.0.0.jar ...` karena JVM akan melempar `NoClassDefFoundError` saat mencari `TransaksiKliring`! Seluruh JAR yang dibutuhkan harus tercantum pada **`-cp`** (dipisahkan titik koma `;` di Windows atau titik dua `:` di Linux/macOS).
2. Di samping itu, jika Anda meluncurkan aplikasi dengan **`java -jar aplikasi.jar`**, JVM secara spesifikasi **mengabaikan seluruh flag `-cp` ataupun variabel lingkungan `CLASSPATH`**—hanya memakai kelas di dalam JAR itu atau yang tercantum di header `Class-Path:` `MANIFEST.MF`. Inilah alasan nanti pada Bagian II Anda melihat `spring-boot-maven-plugin` merakit **executable uber-JAR (fat JAR)** yang menyisipkan seluruh dependency JAR ke folder `BOOT-INF/lib/` di dalam satu file tunggal agar dapat dijalankan cukup dengan `java -jar bank-api.jar`.

Melampaui mekanisme classpath datar yang selama 20 tahun mengizinkan siapa saja memanggil kelas `public` internal dari JAR mana pun, sejak Java 9 hingga Java 25 tersedia sistem modul native **[JPMS](../../../05-lampiran/glosarium.md#jpms)** lewat berkas **`module-info.java`**:
- Sebuah modul JPMS secara default **menyembunyikan seluruh package-nya**, bahkan class bertanda `public` sekalipun!
- Modul hanya membuka API resmi kepada modul konsumen lewat pernyataan **`exports com.example.belajar.jpms.inti;`**. Package internal seperti `com.example.belajar.jpms.internal` tidak bisa di-import maupun diakses via reflection oleh modul lain.
- Modul konsumen (`bank.cli`) wajib mendeklarasikan ketergantungan eksplisit **`requires bank.inti;`**. Apabila ada dependensi lupa dicantumkan atau terdapat siklus antar-modul, `javac` langsung menolak kompilasi saat compile time—jauh lebih aman daripada `ClassNotFoundException` mendadak di server produksi!

Di level loader JVM, perhatikan perbedaan antara **`-cp` (`classpath`)** versus **`--module-path`**. Ketika membaca classpath standar (`target/classes` saat development atau gabungan `.jar` saat runtime), JVM mencari berkas `.class` maupun resource seperti konfigurasi SQL/YAML secara berurutan dari entri kiri ke kanan; jika ada dua berkas bernama sama di dua JAR berbeda, entri yang muncul paling awal langsung menang dan berpotensi memicu bug tersembunyi (class shadowing). Sebaliknya, pada `--module-path`, JVM memvalidasi graf modul utuh saat startup dan segera menolak startup apabila dua modul mengekspos package bernama persis sama (split package) atau ada dependensi `requires` yang hilang sebelum sebaris kode bisnis dijalankan.

### 5. Konvensi Direktori `src/main/java` dan `src/test/java`

Maven memperkenalkan **Standard Directory Layout** agar seorang insinyur Java yang baru bergabung bisa langsung memahami tata letak repositori perusahaan baru tanpa harus menebak tempat kode sumber disimpan:
- **`src/main/java/`**: seluruh kode sumber aplikasi produksi (harus serasi mengikuti hirarki folder package, misalnya `com/example/belajar/bank/domain/TransaksiKliring.java`).
- **`src/main/resources/`**: berkas konfigurasi non-Java (`application.yml`, SQL migration Flyway, template) yang otomatis disalin ke root classpath dan ke dalam arsip `.jar`.
- **`src/test/java/`**: seluruh kode pengujian JUnit Jupiter (`*Test.java`) dengan struktur package cerminan `src/main/java/` agar dapat menguji member package-private sekalipun.
- **`src/test/resources/`**: data uji dan konfigurasi test yang tidak pernah ikut dibungkus ke `.jar` produksi.
- **`target/`**: direktori sementara hasil seluruh output kompilasi dan build Maven (`target/classes`, `target/*.jar`), yang wajib selalu tercantum di `.gitignore`.

> [!IMPORTANT]
> **Di production:** Kunci stabilitas build Java berawal dari dua hal sederhana: selalu sertakan **Maven Wrapper** (`mvnw`, `mvnw.cmd`, `.mvn/wrapper/maven-wrapper.properties`) di Git, serta pin **versi eksplisit** seluruh plugin inti Maven (`maven-compiler-plugin`, `maven-jar-plugin`, `maven-surefire-plugin`) di dalam `<pluginManagement>` parent POM. Tanpa pinning plugin dan wrapper, build proyek yang hari ini hijau dapat tiba-tiba gagal enam bulan lagi hanya karena CI mengunduh versi minor plugin terbaru dengan aturan default berbeda.

> [!WARNING]
> **Jebakan:** Mengabaikan pemisahan `<scope>test</scope>` atau meletakkan kelas helper testing di `src/main/java` menyebabkan library pengujian seperti Mockito dan JUnit ikut terbungkus ke arsip `.jar` produksi (memperbesar ukuran container dan membuka celah keamanan komponen non-produksi). Selain itu, ingat bahwa menjalankan `java -jar` dengan argumen `-cp` akan membuat JVM diam-diam membuang isi `-cp`; pakai `-cp ... NamaMainClass` untuk thin JAR multi-file atau gunakan mekanisme repackage Uber-JAR untuk aplikasi Spring Boot!

> [!NOTE]
> **Yang baru di versi berikutnya:** Kombinasi **Apache Maven 3.9–3.10 + JDK 25** mempermudah sinkronisasi target bytecode cukup lewat satu properti standar **`<maven.compiler.release>25</maven.compiler.release>`** (menggantikan pasangan lawas `<source>`/`<target>` karena `--release` juga memvalidasi API kelas standar agar tidak memakai method JDK lebih baru secara tidak sengaja). Pada JDK 25 juga hadir warning keamanan untuk native access pada library Jansi bawaan Maven lawas, yang bersih ditangani dengan variabel `MAVEN_OPTS="--enable-native-access=ALL-UNNAMED"`.

---

## Praktik

Pada latihan utama ini kita membangun dua contoh nyata **Bank Rekaan Nusantara** di dalam folder `02-spring-boot/bagian-1-bahasa-java/14-package-build-tool-dan-struktur-project/kode/`: pertama adalah project multi-module Maven (`bank-maven-multi`) lengkap dengan parent POM dan wrapper config; kedua adalah modul JPMS (`bank-jpms`) yang membuktikan enkapsulasi package kuat di Java 25; ditambah berkas pembanding Kotlin DSL di `gradle-pembanding/`.

Parent POM `kode/bank-maven-multi/pom.xml`:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0"
         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
         xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
    <modelVersion>4.0.0</modelVersion>

    <groupId>com.example.belajar</groupId>
    <artifactId>bank-rekaan-parent</artifactId>
    <version>1.0.0</version>
    <packaging>pom</packaging>

    <modules>
        <module>bank-domain</module>
        <module>bank-app</module>
    </modules>

    <properties>
        <maven.compiler.release>25</maven.compiler.release>
        <project.build.sourceEncoding>UTF-8</project.build.sourceEncoding>
    </properties>

    <build>
        <pluginManagement>
            <plugins>
                <plugin>
                    <groupId>org.apache.maven.plugins</groupId>
                    <artifactId>maven-compiler-plugin</artifactId>
                    <version>3.14.0</version>
                </plugin>
                <plugin>
                    <groupId>org.apache.maven.plugins</groupId>
                    <artifactId>maven-jar-plugin</artifactId>
                    <version>3.4.2</version>
                </plugin>
                <plugin>
                    <groupId>org.apache.maven.plugins</groupId>
                    <artifactId>maven-surefire-plugin</artifactId>
                    <version>3.5.3</version>
                </plugin>
            </plugins>
        </pluginManagement>
    </build>
</project>
```

Konfigurasi Maven Wrapper `kode/bank-maven-multi/.mvn/wrapper/maven-wrapper.properties`:

```properties
wrapperVersion=3.3.2
distributionType=only-script
distributionUrl=https://repo.maven.apache.org/maven2/org/apache/maven/apache-maven/3.10.2/apache-maven-3.10.2-bin.zip
```

POM modul aplikasi `kode/bank-maven-multi/bank-app/pom.xml` yang bergantung pada modul domain dengan scope `compile` serta menetapkan header `Main-Class` pada `META-INF/MANIFEST.MF`:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0"
         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
         xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
    <modelVersion>4.0.0</modelVersion>

    <parent>
        <groupId>com.example.belajar</groupId>
        <artifactId>bank-rekaan-parent</artifactId>
        <version>1.0.0</version>
    </parent>

    <artifactId>bank-app</artifactId>
    <packaging>jar</packaging>

    <dependencies>
        <dependency>
            <groupId>com.example.belajar</groupId>
            <artifactId>bank-domain</artifactId>
            <version>${project.version}</version>
            <scope>compile</scope>
        </dependency>
    </dependencies>

    <build>
        <plugins>
            <plugin>
                <groupId>org.apache.maven.plugins</groupId>
                <artifactId>maven-jar-plugin</artifactId>
                <configuration>
                    <archive>
                        <manifest>
                            <mainClass>com.example.belajar.bank.app.AplikasiKliring</mainClass>
                        </manifest>
                    </archive>
                </configuration>
            </plugin>
        </plugins>
    </build>
</project>
```

### Kode Domain & Aplikasi Multi-Module: `TransaksiKliring.java` dan `AplikasiKliring.java`

```java
// File: bank-maven-multi/bank-domain/src/main/java/com/example/belajar/bank/domain/TransaksiKliring.java
package com.example.belajar.bank.domain;

import java.math.BigDecimal;
import java.math.RoundingMode;

public record TransaksiKliring(String nomorReferensi, BigDecimal nominal, BigDecimal tarifPersen) {
    public BigDecimal hitungBiayaAdmin() {
        if (nominal.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Nominal kliring harus lebih besar dari nol.");
        }
        return nominal
                .multiply(tarifPersen)
                .divide(new BigDecimal("100"), 2, RoundingMode.HALF_UP);
    }
}
```

```java
// File: bank-maven-multi/bank-app/src/main/java/com/example/belajar/bank/app/AplikasiKliring.java
package com.example.belajar.bank.app;

import com.example.belajar.bank.domain.TransaksiKliring;
import java.math.BigDecimal;

public final class AplikasiKliring {
    private AplikasiKliring() {}

    public static void main(String[] args) {
        System.out.println("=== Bank Rekaan Nusantara — Multi-Module Maven Build ===");
        var trx = new TransaksiKliring("KLR-001", new BigDecimal("5000000.00"), new BigDecimal("0.25"));
        BigDecimal biaya = trx.hitungBiayaAdmin();
        System.out.println("Ref=" + trx.nomorReferensi() + " | BiayaAdmin=" + biaya);
    }
}
```

### Enkapsulasi Paket via JPMS: `bank.inti` dan `bank.cli`

Sekarang lihat bagaimana JPMS di `kode/bank-jpms/` mencegah kode konsumen menyentuh class internal `RumusInternal` meskipun class tersebut berstatus `public`, karena `module-info.java` milik `bank.inti` hanya mengekspor package `com.example.belajar.jpms.inti`:

```java
// File: bank-jpms/bank.inti/module-info.java
module bank.inti {
    exports com.example.belajar.jpms.inti;
}
```

```java
// File: bank-jpms/bank.inti/com/example/belajar/jpms/internal/RumusInternal.java
package com.example.belajar.jpms.internal;

import java.math.BigDecimal;
import java.math.RoundingMode;

public final class RumusInternal {
    private RumusInternal() {}

    public static BigDecimal potongAdmin(BigDecimal nominal) {
        return nominal.multiply(new BigDecimal("0.005")).setScale(2, RoundingMode.HALF_UP);
    }
}
```

```java
// File: bank-jpms/bank.inti/com/example/belajar/jpms/inti/TarifKliring.java
package com.example.belajar.jpms.inti;

import com.example.belajar.jpms.internal.RumusInternal;
import java.math.BigDecimal;

public final class TarifKliring {
    private TarifKliring() {}

    public static BigDecimal hitungTarifResmi(BigDecimal nominal) {
        return RumusInternal.potongAdmin(nominal);
    }
}
```

```java
// File: bank-jpms/bank.cli/module-info.java
module bank.cli {
    requires bank.inti;
}
```

```java
// File: bank-jpms/bank.cli/com/example/belajar/jpms/cli/MainJpms.java
package com.example.belajar.jpms.cli;

import com.example.belajar.jpms.inti.TarifKliring;
import java.math.BigDecimal;

public final class MainJpms {
    private MainJpms() {}

    public static void main(String[] args) {
        BigDecimal tarif = TarifKliring.hitungTarifResmi(new BigDecimal("2000000.00"));
        System.out.println("JPMS_OK | TarifResmi=" + tarif);
    }
}
```

### Pembanding Gradle Kotlin DSL: `build.gradle.kts`

Sebagai referensi langsung untuk membandingkan struktur XML Maven di atas, lihat file pembanding `kode/gradle-pembanding/build.gradle.kts` (catatan: Gradle belum diwajibkan terpasang pada lingkungan lokal kita sehingga file ini bersifat referensi side-by-side):

```kotlin
// File: gradle-pembanding/build.gradle.kts
plugins {
    java
    application
}

group = "com.example.belajar"
version = "1.0.0"

java {
    toolchain {
        languageVersion.set(JavaLanguageVersion.of(25))
    }
}

repositories {
    mavenCentral()
}

dependencies {
    implementation(project(":bank-domain"))
    testImplementation("org.junit.jupiter:junit-jupiter:5.11.4")
}

application {
    mainClass.set("com.example.belajar.bank.app.AplikasiKliring")
}

tasks.test {
    useJUnitPlatform()
}
```

Jalankan seluruh verifikasi Maven build, JAR classpath, JPMS module compilation, serta empat latihan melalui `pwsh -NoProfile -File .\kode\uji.ps1`. Output saat mengeksekusi kedua JAR hasil `mvn -q -B clean package` (`bank-app-1.0.0.jar;bank-domain-1.0.0.jar`) bersama `MainJpms`:

```text
=== Bank Rekaan Nusantara — Multi-Module Maven Build ===
Ref=KLR-001 | BiayaAdmin=12500.00
```

Dan eksekusi JPMS via `java --module-path <dir> -m bank.cli/com.example.belajar.jpms.cli.MainJpms` mencetak tepat `JPMS_OK | TarifResmi=10000.00`, membuktikan bahwa compiler serta JVM menghormati batas `exports`/`requires` secara ketat sementara internal package tetap terenkapsulasi penuh.

---

## Konvensi & best practice production

1. **Selalu commit berkas Maven Wrapper (`mvnw`, `mvnw.cmd`, `.mvn/wrapper/maven-wrapper.properties`)** ke Git supaya build di laptop developer dan server GitHub Actions memakai versi Apache Maven identik.
2. **Pin seluruh versi plugin Maven inti di `<pluginManagement>`** (`maven-compiler-plugin`, `maven-surefire-plugin`, `maven-jar-plugin`, `jacoco-maven-plugin`) agar hasil kompilasi bersifat deterministik lintas tahun.
3. **Kunci target kompilasi menggunakan `<maven.compiler.release>25</maven.compiler.release>`** ketimbang `source`/`target` lama supaya compiler ikut menolak pemanggilan API standar JDK yang melebihi versi target.
4. **Gunakan `<scope>` paling sempit untuk setiap dependensi**: `test` bagi library testing agar tidak bocor ke artefak produksi, `runtime` bagi driver JDBC agar modul domain/service tidak terikat langsung pada kelas spesifik vendor database.
5. **Pecah domain murni ke modul Maven tersendiri pada sistem berukuran menengah ke atas** (`bank-domain` vs `bank-app`) untuk menjaga batas arsitektur tetap jernih tanpa siklus ketergantungan.
6. **Pastikan `target/` selalu ada di `.gitignore` dan jalankan `mvn -B verify` di CI**: flag `-B` (`--batch-mode`) mematikan prompt interaktif serta progress bar berlebihan sehingga log build CI jauh lebih bersih dan mudah diaudit.

---

## Kesalahan umum (anti-pattern)

### 1. Menjalankan `java -jar` dengan asumsi flag `-cp` masih dibaca JVM

```powershell
# Salah: JVM MENGABAIKAN -cp saat opsi -jar dipakai!
java -jar bank-app-1.0.0.jar -cp bank-domain-1.0.0.jar
```

Ketika flag `-jar` diberikan, spesifikasi peluncur JVM sengaja mengabaikan opsi `-cp` maupun variabel `CLASSPATH`. Untuk thin JAR hasil `maven-jar-plugin` standar, jalankan menggunakan **`java -cp "bank-app.jar;bank-domain.jar" NamaMainClass`**, atau gunakan Spring Boot Uber-JAR pada Modul 17 yang menyatukan seluruh dependensi ke dalam satu berkas eksekutabel.

### 2. Menggunakan `mvn package` tanpa `clean` saat memindahkan atau menghapus file Java

Meskipun lebih cepat, `mvn package` tanpa `clean` membiarkan file `.class` lama tetap berada di `target/classes/` sesudah Anda menghapus atau memindahkan sebuah file `.java`! Terkadang test masih terlihat lulus karena me-load `.class` sisa build sebelumnya sampai suatu saat gagal di CI fresh clone. Untuk verifikasi rilis atau sebelum push besar, selalu jalankan **`mvn clean verify`**.

### 3. Mengabaikan `<scope>test</scope>` saat menambahkan JUnit, AssertJ, atau Mockito

Lupa menulis `<scope>test</scope>` menjadikan seluruh library unit test berstatus `compile` default, sehingga JAR produksi menggendut puluhan megabyte dan kode aplikasi di `src/main/java` secara tidak sengaja dapat meng-import class milik JUnit.

### 4. Menggunakan versi `SNAPSHOT` di cabang rilis produksi (`main` / tag release)

Versi berakhiran `-SNAPSHOT` bersifat tidak stabil (mutable) dan menyebabkan build produksi bergantung pada unggahan artefak terakhir di repository internal, melanggar prinsip reproducibility. Rilis produksi wajib memakai nomor versi tetap seperti `1.0.0` atau `2.4.1`.

### 5. Lupa memposisikan `JAVA_HOME` ke direktori akar JDK 25

Di mesin developer yang memiliki beberapa JDK (misalnya JDK 17, JDK 21, dan JDK 25 sekaligus), Maven membaca **`JAVA_HOME`**—bukan sekadar urutan `java.exe` di `PATH`. Apabila `JAVA_HOME` mengarah ke JDK 21 atau ke subfolder `\bin` secara keliru, perintah `mvn compile` dengan `<maven.compiler.release>25</maven.compiler.release>` langsung berhenti dengan pesan error compiler tidak mengenal release 25.

---

## Di dunia nyata

Di proyek backend **Spring Boot 4** milik **Bank Rekaan Nusantara**, konsep Maven, scope, multi-module, dan JAR terwujud konkret pada arsitektur build harian tim:

1. **Pewarisan `spring-boot-starter-parent` dan BOM (Bill of Materials)**: Di aplikasi Spring Boot nanti, berkas `pom.xml` aplikasi mewarisi parent resmi Spring Boot yang sudah menyertakan `<dependencyManagement>` ratusan library kompatibel (Jackson, Hibernate, Tomcat, JUnit, Mockito, PostgreSQL JDBC). Developer cukup menyebut `groupId` dan `artifactId` tanpa pusing mencocokkan konflik versi minor antar-library satu per satu.
2. **Multi-Module Backend + Shared Contract**: Modul `bank-contracts` (DTO & event record murni) dipakai bersama oleh service `bank-kliring-api` dan `bank-settlement-worker` dalam satu parent POM `mvn -pl bank-kliring-api -am clean package` (`-am` = also make dependencies), memastikan perubahan skema transaksi langsung tervalidasi di kedua layanan saat compile.
3. **Cache Build Layer di Docker CI**: Saat menyusun container image produksi, langkah pertama Docker menyalin `pom.xml`, `.mvn/`, dan `mvnw` lalu memanggil `./mvnw dependency:go-offline -B` sebelum menyalin folder `src/`. Selama daftar dependensi di `pom.xml` tidak berubah, layer unduhan Maven Central tersimpan utuh di cache runner CI.

```
Alur Build Produksi Bank Rekaan Nusantara (GitHub Actions -> Docker)
  1. ./mvnw -B clean verify         (compile JDK 25 -> JUnit unit & integration test -> JaCoCo check)
  2. spring-boot:repackage           (merakit Executable Uber-JAR bank-api.jar + BOOT-INF/lib/*.jar)
  3. docker build (multi-stage)      (menyalin hanya JAR final ke runtime image Alpine/Distroless JRE 25)
```

Pemahaman mendalam atas koordinat GAV, lifecycle, scope classpath, dan batasan enkapsulasi JPMS memberi Anda kendali penuh setiap kali harus menelusuri error konflik dependensi (`NoSuchMethodError` / `ClassNotFoundException`) di lingkungan produksi maupun membangun proyek uji otomatis pada Modul 15.

---

## Latihan

Kerjakan keempat latihan berikut lalu uji seluruhnya otomatis melalui `pwsh -NoProfile -File .\kode\uji.ps1`.

1. **Latihan 1 · Single-Module Maven & Kemasan JAR (`InfoKoordinat`)**: Buat proyek Maven tunggal di `solusi/latihan-1/` (`pom.xml` berkoordinat `com.example.belajar:latihan1-koordinat:1.2.0` + `maven.compiler.release=25`) dengan class `com.example.belajar.modul14.latihan1.InfoKoordinat`.
   *Kriteria selesai:* `mvn -q -B clean package` menghasilkan JAR di `target/` dan `java -cp ... InfoKoordinat` mencetak tepat `MAVEN_JAR_OK | com.example.belajar:latihan1-koordinat:1.2.0`. Pembanding: [pom.xml](./solusi/latihan-1/pom.xml) dan [InfoKoordinat.java](./solusi/latihan-1/src/main/java/com/example/belajar/modul14/latihan1/InfoKoordinat.java).

2. **Latihan 2 · Multi-Module Maven Parent & Ketergantungan Antar-Modul (`latihan2-multi-parent`)**: Susun parent POM beserta sub-modul `inti` (`record KursBank`) dan `layanan` (`LayananKursCli` yang bergantung pada modul `inti`) di `solusi/latihan-2/`.
   *Kriteria selesai:* `mvn -q -B clean package` dari parent sukses membangun kedua JAR dan eksekusi CLI memakai kedua JAR di `-cp` mencetak `MULTI_MOD_OK | USD=16200.00`. Pembanding: [pom.xml](./solusi/latihan-2/pom.xml) dan [LayananKursCli.java](./solusi/latihan-2/layanan/src/main/java/com/example/belajar/modul14/latihan2/layanan/LayananKursCli.java).

3. **Latihan 3 · Modul JPMS 2 Lapis (`dompet.inti` & `dompet.cli`)**: Buat dua modul Java 25 (`dompet.inti` mengekspor `com.example.belajar.dompet.inti` dan `dompet.cli` memakai `requires dompet.inti`) di `solusi/latihan-3/`.
   *Kriteria selesai:* Kompilasi via `javac --release 25 --module-source-path ...` dan run via `java --module-path ... -m dompet.cli/...` mencetak tepat `DOMPET_JPMS_OK | Total=125000.00`. Pembanding: [module-info.java](./solusi/latihan-3/dompet.cli/module-info.java) dan [AppDompet.java](./solusi/latihan-3/dompet.cli/com/example/belajar/dompet/cli/AppDompet.java).

4. **Latihan 4 · Aplikasi CLI Pemeriksa `pom.xml` & Konvensi Folder (`CekPomDanStrukturCli`)**: Buat program CLI Java 25 di `solusi/latihan-4/` yang mem-parse `pom.xml` memakai DOM parser standar JDK secara aman (`FEATURE_SECURE_PROCESSING`), mengecek keberadaan `src/main/java`, dan mencetak koordinat GAV atau keluar dengan kode `2`.
   *Kriteria selesai:* Dijalankan ke direktori `solusi/latihan-1` mencetak `KOORDINAT=com.example.belajar:latihan1-koordinat:1.2.0 | STRUKTUR_OK` (`exit 0`), sedangkan folder kosong keluar kode `2`. Pembanding: [CekPomDanStrukturCli.java](./solusi/latihan-4/src/com/example/belajar/modul14/latihan4/CekPomDanStrukturCli.java).

---

## Ringkasan

- Gunakan [Maven](../../../05-lampiran/glosarium.md#maven) dan [pom.xml](../../../05-lampiran/glosarium.md#pom-xml) untuk mendefinisikan koordinat GAV, menjaga pemisahan [dependency scope](../../../05-lampiran/glosarium.md#dependency-scope) (`compile`, `test`, `runtime`, `provided`), serta menyatukan proyek multi-module lewat parent POM dan [Maven Wrapper](../../../05-lampiran/glosarium.md#maven-wrapper).
- Kenali kesamaan konsep antara XML Maven dan Kotlin DSL [Gradle](../../../05-lampiran/glosarium.md#gradle) (`implementation` vs `compile`, wrapper `./mvnw` vs `./gradlew`), serta pahami cara kerja arsip [JAR](../../../05-lampiran/glosarium.md#jar), flag [classpath](../../../05-lampiran/glosarium.md#classpath) `-cp`, dan perilaku khusus `java -jar`.
- Manfaatkan [JPMS](../../../05-lampiran/glosarium.md#jpms) (`module-info.java`: `exports`, `requires`) saat membutuhkan enkapsulasi paket keras di level bahasa Java 25, serta selalu ikuti struktur `src/main/java`, `src/test/java`, dan abaikan `target/` di `.gitignore`.

---

## Referensi resmi

- [Apache Maven — Introduction to the Standard Directory Layout & Lifecycle](https://maven.apache.org/guides/introduction/introduction-to-the-standard-directory-layout.html)
- [Apache Maven — POM Reference & Dependency Mechanism](https://maven.apache.org/guides/introduction/introduction-to-dependency-mechanism.html)
- [Apache Maven Wrapper Documentation](https://maven.apache.org/wrapper/)
- [Java SE 25 Documentation — The `jar` Command & Java Platform Module System](https://dev.java/learn/modules/intro/)
- [Gradle User Manual — Building Java Applications (Kotlin DSL)](https://docs.gradle.org/current/userguide/building_java_projects.html)

---

← [13 · Asynchronous & concurrency](../13-asynchronous-dan-concurrency/README.md) · [Bagian I](../README.md) · [Silabus](../../../SILABUS.md) · [15 · Unit testing & TDD dasar](../15-unit-testing-dan-tdd-dasar/README.md) →
