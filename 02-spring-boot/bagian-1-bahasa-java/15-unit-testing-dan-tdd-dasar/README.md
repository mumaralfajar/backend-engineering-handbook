<!-- status:draft -->

# Modul 15 · Unit testing & TDD dasar

> **Track:** Spring Boot (Java) · **Bagian I:** Bahasa dari nol (Java) · **Level:** Pemula · **Estimasi:** ±4 jam

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Memahami pentingnya verifikasi otomatis dan menyeimbangkan porsi test berdasarkan [piramida test](../../../05-lampiran/glosarium.md#piramida-test).
2. Menulis [unit test](../../../05-lampiran/glosarium.md#unit-test) terisolasi memakai **[JUnit Jupiter](../../../05-lampiran/glosarium.md#junit-jupiter)** (`@Test`, `@ParameterizedTest`, `@CsvSource`) dan library fluent **[AssertJ](../../../05-lampiran/glosarium.md#assertj)** di Java 25 (`isEqualByComparingTo`, `assertThatThrownBy`).
3. Menerapkan struktur [Arrange-Act-Assert](../../../05-lampiran/glosarium.md#arrange-act-assert) pada logika perbankan **Bank Rekaan Nusantara** (`LayananTransfer`, `KalkulatorBungaDeposito`).
4. Mengganti dependensi eksternal serta jam sistem memakai [test double](../../../05-lampiran/glosarium.md#test-double) (Dummy, [Stub](../../../05-lampiran/glosarium.md#stub), [Fake](../../../05-lampiran/glosarium.md#fake), [Spy](../../../05-lampiran/glosarium.md#spy), [Mock](../../../05-lampiran/glosarium.md#mock)) dengan **[Mockito](../../../05-lampiran/glosarium.md#mockito)** (`@ExtendWith(MockitoExtension.class)`, `@Mock`, `when`, `verify`, `verifyNoInteractions`) dan `java.time.Clock`.
5. Mempraktikkan siklus [TDD](../../../05-lampiran/glosarium.md#tdd) Red-Green-Refactor serta mengukur dan menegakkan ambang [code coverage](../../../05-lampiran/glosarium.md#code-coverage) bytecode memakai **[JaCoCo](../../../05-lampiran/glosarium.md#jacoco)** di Maven (`mvn verify`).

---

## Konsep

Dalam sistem perbankan **Bank Rekaan Nusantara**, sebuah kesalahan kecil pada perhitungan saldo terdebit, tarif biaya admin BI-FAST/RTGS, atau bunga deposito bisa menimbulkan kerugian finansial langsung dan selisih rekonsiliasi akuntansi di akhir hari. Menguji layanan tersebut dengan menyalakan database PostgreSQL atau mengetik angka manual satu per satu di `main()` sangat lambat, sulit diulang setelah ratusan perubahan kode, dan rentan terlewat kasus batas seperti saldo yang pas persis sebelum ditambah biaya admin Rp2.500,00.

**Unit testing otomatis** menjamin bahwa setiap aturan bisnis inti di `src/main/java` diuji secara terisolasi di dalam memory dalam hitungan milidetik setiap kali `mvn verify` dijalankan oleh pengembang maupun pipeline CI/CD.

```
Piramida Test Bank Rekaan Nusantara (JDK 25 + Maven) & Siklus TDD

          /\                   Siklus TDD:
         /E2E\   (Sedikit)       [1. RED]      Tulis 1 test @Test/@ParameterizedTest gagal
        /------\                       │
       /Integrasi\ (Secukupnya)        ▼
      /------------\             [2. GREEN]    Tulis implementasi minimal di src/main/java
     /  Unit Test   \  (Banyak &       │
    /________________\  Cepat!)        ▼
                                 [3. REFACTOR] Perjelas kode & konstanta (test tetap hijau)
```

### 1. Piramida Test dan Mengapa Isolasi Menentukan Kecepatan Tim

Berdasarkan prinsip [piramida test](../../../05-lampiran/glosarium.md#piramida-test), portofolio pengujian otomatis backend Spring Boot dibagi ke tiga lapis:
1. **Unit test (70–80%)**: menguji class domain dan service bisnis murni (`LayananTransfer`, `KalkulatorBungaDeposito`) tanpa Spring `ApplicationContext`, tanpa server Tomcat, dan tanpa PostgreSQL. Ribuan unit test JUnit Jupiter selesai dalam 1–3 detik.
2. **Integration test (15–20%)**: memverifikasi kontrak nyata dengan database PostgreSQL (lewat Testcontainers), serialisasi Jackson, atau lapisan web Spring MVC (`MockMvc`), dijalankan lebih selektif pada fase `verify`.
3. **End-to-End / E2E test (5–10%)**: memverifikasi skenario kritis ujung-ke-ujung. Jika porsi E2E terlalu mendominasi, suite uji menjadi lambat (puluhan menit) dan rapuh terhadap gangguan jaringan sesaat.

Untuk memastikan setiap test di lapisan unit dan integrasi bernilai jangka panjang, penamaan metode uji di Java sebaiknya deskriptif mengikuti konvensi `namaMethod_kondisiSkenario_hasilDiharapkan` (seperti `transfer_saldoCukup_memperbaruiSaldoDanMencatatAudit`). Penamaan tiga bagian ini menjadi dokumentasi perilaku hidup: begitu test gagal di runner Maven maupun log GitHub Actions, seluruh tim langsung memahami aturan bisnis mana yang dilanggar tanpa perlu membaca seluruh isi implementasi terlebih dahulu.

Agar investasi pengujian tim **Bank Rekaan Nusantara** tepat sasaran, pastikan setiap unit test mematuhi prinsip kualitas **F.I.R.S.T**:
- **Fast (Cepat)**: unit test murni berjalan sepenuhnya di memory JVM tanpa database sehingga ratusan skenario rampung dalam 1–2 detik setiap kali disimpan.
- **Isolated / Independent (Terisolasi)**: satu metode `@Test` tidak bergantung pada urutan eksekusi atau hasil samping dari `@Test` sebelumnya; kelas test bisa berjalan berurutan maupun paralel secara deterministik.
- **Repeatable (Dapat Diulang)**: test tetap hijau baik di laptop lokal pengembang Windows maupun runner CI container Linux tanpa akses internet luar, serta pada waktu mana pun berkat suntikan `Clock.fixed(...)`.
- **Self-Validating (Otomatis Valid)**: runner JUnit memutuskan status lulus/gagal secara otomatis via assertion, tanpa keharusan developer membaca cetakan konsol secara manual.
- **Timely (Tepat Waktu)**: disusun beriringan atau mendahului penulisan fitur bisnis (seperti alur Red-Green-Refactor pada TDD) untuk membimbing desain interface yang bersih sejak awal.

### 2. JUnit Jupiter (`@Test`, `@ParameterizedTest`) dan Fluent AssertJ

Di ekosistem Java modern, **[JUnit Jupiter](../../../05-lampiran/glosarium.md#junit-jupiter)** (API JUnit 5/6) mengelola eksekusi dan siklus hidup test:
- **`@Test`**: menandai satu metode uji tunggal (`void` package-private—tidak perlu modifier `public` sebagaimana di JUnit 4 lawas!). Sama seperti xUnit di .NET, JUnit Jupiter menciptakan instance class test baru untuk setiap metode uji secara default agar antar-test terisolasi.
- **`@ParameterizedTest`** dipadukan dengan **`@CsvSource`**: menjalankan satu metode logika berulang kali memakai tabel input CSV yang ringkas—sangat ampuh untuk menguji skema tenor deposito 3, 6, dan 12 bulan tanpa menyalin kode test tiga kali!

Untuk bagian pemeriksaan (assertions), dibandingkan menulis `assertEquals(new BigDecimal("102500.00"), total)` milik JUnit standar (yang terkenal menjebak bagi `BigDecimal` karena `102500.00.equals(102500)` mengembalikan `false` akibat skala desimal berbeda!), komunitas Spring Boot memilih **[AssertJ](../../../05-lampiran/glosarium.md#assertj)**:
- `assertThat(bunga).isEqualByComparingTo("120000.00")` membandingkan nilai numerik `BigDecimal` via `.compareTo(...) == 0` secara persis tanpa terjebak perbedaan `.00` vs `.0`.
- `assertThatThrownBy(() -> ...).isInstanceOf(IllegalStateException.class).hasMessageContaining("Saldo")` menguji exception beserta pesan bisnisnya dalam satu rantai ekspresi yang super-jelas dan type-safe.

### 3. Pola Arrange-Act-Assert (`AAA`) pada Domain Finansial

Setiap method test sebaiknya disusun tegas mengikuti pola **[Arrange-Act-Assert](../../../05-lampiran/glosarium.md#arrange-act-assert)**:
1. **Arrange**: siapkan objek rekening (`RekeningNasabah`), jam sistem beku (`Clock.fixed(...)`), serta stub/fake/mock (`@Mock RekeningRepository`).
2. **Act**: panggil tepat satu aksi utama pada System Under Test (`sut.transfer(...)`).
3. **Assert**: periksa keluaran nilai (`BigDecimal`) dengan AssertJ dan verifikasi efek samping keluar ke `AuditTransferGateway`.

Di sistem perbankan dengan entitas transaksi yang memiliki banyak field wajib (misalnya `nomorReferensi`, `kodeCabang`, `mataUang`, `saldo`, `aktif`), hindari mengulang konstruksi panjang `new RekeningNasabah(...)` di dua puluh metode test berbeda! Buatlah method builder atau pabrik data uji lokal seperti `rekeningAktifBersaldo(String saldo)` sehingga setiap test hanya menonjolkan data yang relevan dengan skenario tersebut dan kode test tetap tahan banting terhadap penambahan field baru di domain. Selain itu, usahakan menuliskan tepat satu aksi `Act` dan mengelompokkan asersi logisnya untuk skenario tunggal itu; bila terdapat berbagai variasi input yang alur logikanya persis sama (seperti menguji tenor 3, 6, dan 12 bulan), langsung ubah ke **`@ParameterizedTest`** + **`@CsvSource`**.

### 4. Test Double, `java.time.Clock`, dan Mockito di JDK 25

Agar `LayananTransfer` bisa diuji deterministik pada pukul 11:00 WIB maupun 22:00 WIB kapan pun server GitHub Actions berjalan, constructor `LayananTransfer` menerima interface **`RekeningRepository`**, **`AuditTransferGateway`**, serta kelas standar JDK **`java.time.Clock`** (bukan memanggil `ZonedDateTime.now()` statis langsung di dalam method!). Pada saat test, kita cukup meneruskan `Clock.fixed(Instant.parse("2026-06-01T04:00:00Z"), ZoneOffset.UTC)`.

Bandingkan lima jenis **[test double](../../../05-lampiran/glosarium.md#test-double)** di Java:

| Jenis Test Double | Tugas Utama | Kapan Dipakai | Wujud Praktis di Java + Mockito |
| :--- | :--- | :--- | :--- |
| **Dummy** | Pelengkap argumen parameter agar ter-compile | Parameter tidak ikut tersentuh di skenario uji | Field `@Mock` yang dibiarkan tanpa setup `when(...)` |
| **[Stub](../../../05-lampiran/glosarium.md#stub)** | Menjawab pemanggilan dengan nilai balikan preset | Menyiapkan skenario data dari repository atau gateway kurs | `when(mockRepo.cariBerdasarkanNomor("1001")).thenReturn(Optional.of(...))` |
| **[Fake](../../../05-lampiran/glosarium.md#fake)** | Implementasi ringan berfungsi di memory (`Map`) | Menyederhanakan uji alur baca+tulis state tanpa database | `FakeRekeningRepository` berbasis `HashMap` + `Clock.fixed(...)` |
| **[Spy](../../../05-lampiran/glosarium.md#spy)** | Membungkus objek asli agar logic nyatanya tetap jalan sambil mencatat panggilan | Jarang dibutuhkan; hanya bila perlu verifikasi panggilan di objek konkret | Anotasi `@Spy` atau wrapper sederhana |
| **[Mock](../../../05-lampiran/glosarium.md#mock)** | Memverifikasi **apakah** method dipanggil dan dengan argumen apa | Memastikan audit log, event transfer, atau email benar-benar dikirim | `verify(mockAudit).catat(...)` atau `verifyNoInteractions(mockAudit)` |

Dua opsi konfigurasi penting saat memakai **[Mockito](../../../05-lampiran/glosarium.md#mockito)** bersama **JDK 25**:
1. Aktifkan **`@ExtendWith(MockitoExtension.class)`** di atas class test: anotasi ini otomatis menginisialisasi field `@Mock` sebelum tiap test **sekaligus menjalankan validasi strict stubbing** yang akan menggagalkan test apabila ada stubbing `when(...)` mubazir yang sebenarnya tidak pernah dipanggil oleh kode Anda! Strict stubbing mencegah penumpukan setup test mati ("phantom stub") saat kode produksi direfaktor.
2. Perhatikan kompatibilitas agen JVM di JDK 25: pada `maven-surefire-plugin`, sertakan konfigurasi `<argLine>@{argLine} -XX:+EnableDynamicAgentLoading -Dnet.bytebuddy.experimental=true</argLine>`. Flag `-XX:+EnableDynamicAgentLoading` mengizinkan agen inline Mockito secara bersih pada Java modern, `-Dnet.bytebuddy.experimental=true` mengizinkan Byte Buddy mentransformasi bytecode kelas versi 69 (Java 25), dan placeholder **`@{argLine}`** sangat krusial supaya Surefire tidak menimpa argumen agent milik **JaCoCo**!

Perhatikan pula kapan memakai **`FakeRekeningRepository`** versus **`@Mock RekeningRepository`**: ketika menguji skenario yang fokusnya memeriksa perubahan state di repository atau penolakan saldo kurang tanpa harus membatasi pemanggilan query baca tertentu, `FakeRekeningRepository` berbasis `HashMap` terasa jauh lebih alami dan tidak rapuh terhadap cara `LayananTransfer` memanggil repository. Sebaliknya, gunakan **`verify(mockAudit).catat(...)`** atau **`verifyNoInteractions(mockAudit)`** untuk memastikan efek samping eksternal yang kritikal—seperti pengiriman pencatatan audit kliring—benar-benar dieksekusi pada jalur sukses dan mutlak tidak pernah dikirim ketika validasi gagal di awal!

### 5. Siklus TDD Red-Green-Refactor dan Code Coverage dengan JaCoCo

Pada penerapan **[TDD](../../../05-lampiran/glosarium.md#tdd)** di Java, misalnya saat merancang `KalkulatorBungaDeposito`:
1. **Red**: buat test `@ParameterizedTest` `@CsvSource` untuk tenor 3, 6, 12 bulan serta kasus error tenor invalid di `KalkulatorBungaDepositoTest.java`. Jalankan `mvn test` dan lihat error kompilasi / kegagalan asersi yang jelas.
2. **Green**: tulis `switch expression` minimal di `KalkulatorBungaDeposito.java` memakai `BigDecimal` dari `String` serta `RoundingMode.HALF_UP` sampai seluruh baris hijau.
3. **Refactor**: rapikan konstanta dan cek konsistensi skala angka; pastikan test tetap lulus dalam hitungan milidetik.

Setelah itu, **[JaCoCo](../../../05-lampiran/glosarium.md#jacoco)** (`jacoco-maven-plugin`) mengukur **[code coverage](../../../05-lampiran/glosarium.md#code-coverage)** secara akurat pada tingkat bytecode melalui tiga goal Maven berurutan:
- `prepare-agent` (saat inisialisasi): menyematkan agen Java JaCoCo ke `@{argLine}` Surefire untuk merekam baris & cabang bytecode yang tereksekusi ke `target/jacoco.exec`.
- `report` (fase `verify`): menghasilkan laporan HTML interaktif manusia di `target/site/jacoco/index.html` dan XML `jacoco.xml` untuk dibaca CI/SonarQube.
- `check` (fase `verify`): menetapkan pagar kualitas otomatis di `pom.xml` (misalnya rasio `LINE` minimum `0.80` atau `0.85`), sehingga perintah **`mvn verify`** langsung gagalkan build jika cakupan logika turun di bawah batas!

Di dalam laporan HTML JaCoCo (`target/site/jacoco/index.html`), kode diberi penanda warna sangat intuitif: hijau menandakan semua cabang pada baris itu dieksekusi, kuning menandakan **sebagian cabang terlewat** (misalnya kondisi `if (jamWib < 8 || jamWib >= 20)` baru diuji salah satu ujungnya, bukan keduanya!), dan merah menandakan baris belum pernah disentuh oleh satu tes pun. Memahami pembedaan metrik **line coverage** vs **branch coverage** membantu tim menghindari rasa aman palsu: sebuah fungsi dengan banyak kondisi `&&`/`||` dapat mencapai 90% cakupan baris sementara separuh jalur percabangan error-nya masih terbuka lebar. Selain itu, selalu ingat bahwa coverage hanya mengecek apakah bytecode tereksekusi—kualitas sebenarnya tetap bergantung pada kekuatan asersi AssertJ (`isEqualByComparingTo`, `hasMessageContaining`) dan ketajaman kasus batas (`0.00`, `-1.00`, tepat di ambang batas saldo).

> [!IMPORTANT]
> **Di production:** Jangan pernah menghilangkan placeholder **`@{argLine}`** pada konfigurasi `<argLine>` di `maven-surefire-plugin` ketika memakai JaCoCo bersama Mockito di JDK 25! Jika Anda menulis `<argLine>-XX:+EnableDynamicAgentLoading ...</argLine>` tanpa `@{argLine}`, Maven Surefire menimpa properti agen JaCoCo sehingga seluruh laporan coverage `jacoco.exec` kosong `0%` diam-diam.

> [!WARNING]
> **Jebakan:** Menggunakan `assertEquals(expectedBigDecimal, actualBigDecimal)` bawaan JUnit atau memanggil `Clock.systemDefaultZone()` di dalam class domain merupakan dua biang bug klasik pengujian Java. `BigDecimal("100.0").equals(new BigDecimal("100.00"))` bernilai **`false`** walaupun nominal uangnya identik! Gunakan `assertThat(actual).isEqualByComparingTo("100.00")` milik AssertJ serta suntikkan `java.time.Clock` lewat constructor di setiap service yang sensitif waktu.

> [!NOTE]
> **Yang baru di versi berikutnya:** Pada **Spring Boot 4 + JDK 25**, ekosistem testing Maven memadukan **JUnit Jupiter 5.13/6.x**, **AssertJ 3.27+**, **Mockito 5.25+**, serta **JaCoCo 0.8.16** yang resmi membawa dukungan full Java 25 bytecode lewat ASM 9.11. Perhatikan pula kebutuhan `-Dnet.bytebuddy.experimental=true` bagi versi Byte Buddy yang masih mencantumkan batas dukungan formal ke Java 24 sampai pembaruan minor berikutnya rilis.

---

## Praktik

Pada latihan utama ini kita membangun project Maven **`bank-testing`** di `02-spring-boot/bagian-1-bahasa-java/15-unit-testing-dan-tdd-dasar/kode/bank-testing/` untuk menguji transfer kliring dan kalkulasi bunga deposito **Bank Rekaan Nusantara** memakai JUnit Jupiter, AssertJ, Mockito, `FakeRekeningRepository`, `Clock.fixed`, dan gerbang kualitas JaCoCo `>= 80%`.

Konfigurasi `kode/bank-testing/pom.xml` (perhatikan penggabungan `@{argLine}`, `-Dnet.bytebuddy.experimental=true`, dan aturan `jacoco:check`):

```xml
<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0"
         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
         xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
    <modelVersion>4.0.0</modelVersion>

    <groupId>com.example.belajar</groupId>
    <artifactId>bank-testing</artifactId>
    <version>1.0.0</version>
    <packaging>jar</packaging>

    <properties>
        <maven.compiler.release>25</maven.compiler.release>
        <project.build.sourceEncoding>UTF-8</project.build.sourceEncoding>
    </properties>

    <dependencies>
        <dependency>
            <groupId>org.junit.jupiter</groupId>
            <artifactId>junit-jupiter</artifactId>
            <version>5.13.4</version>
            <scope>test</scope>
        </dependency>
        <dependency>
            <groupId>org.assertj</groupId>
            <artifactId>assertj-core</artifactId>
            <version>3.27.3</version>
            <scope>test</scope>
        </dependency>
        <dependency>
            <groupId>org.mockito</groupId>
            <artifactId>mockito-junit-jupiter</artifactId>
            <version>5.25.0</version>
            <scope>test</scope>
        </dependency>
    </dependencies>

    <build>
        <plugins>
            <plugin>
                <groupId>org.apache.maven.plugins</groupId>
                <artifactId>maven-compiler-plugin</artifactId>
                <version>3.14.0</version>
            </plugin>
            <plugin>
                <groupId>org.apache.maven.plugins</groupId>
                <artifactId>maven-surefire-plugin</artifactId>
                <version>3.5.3</version>
                <configuration>
                    <argLine>@{argLine} -XX:+EnableDynamicAgentLoading -Dnet.bytebuddy.experimental=true</argLine>
                </configuration>
            </plugin>
            <plugin>
                <groupId>org.jacoco</groupId>
                <artifactId>jacoco-maven-plugin</artifactId>
                <version>0.8.16</version>
                <executions>
                    <execution>
                        <goals>
                            <goal>prepare-agent</goal>
                        </goals>
                    </execution>
                    <execution>
                        <id>report</id>
                        <phase>verify</phase>
                        <goals>
                            <goal>report</goal>
                        </goals>
                    </execution>
                    <execution>
                        <id>jacoco-check</id>
                        <phase>verify</phase>
                        <goals>
                            <goal>check</goal>
                        </goals>
                        <configuration>
                            <rules>
                                <rule>
                                    <element>BUNDLE</element>
                                    <limits>
                                        <limit>
                                            <counter>LINE</counter>
                                            <value>COVEREDRATIO</value>
                                            <minimum>0.80</minimum>
                                        </limit>
                                    </limits>
                                </rule>
                            </rules>
                        </configuration>
                    </execution>
                </executions>
            </plugin>
        </plugins>
    </build>
</project>
```

### Kode Domain & Service yang Terisolasi: `LayananTransfer.java` dan `KalkulatorBungaDeposito.java`

```java
// File: bank-testing/src/main/java/com/example/belajar/testing/RekeningNasabah.java
package com.example.belajar.testing;

import java.math.BigDecimal;

public record RekeningNasabah(String nomorRekening, BigDecimal saldo, boolean aktif) {}
```

```java
// File: bank-testing/src/main/java/com/example/belajar/testing/RekeningRepository.java
package com.example.belajar.testing;

import java.util.Optional;

public interface RekeningRepository {
    Optional<RekeningNasabah> cariBerdasarkanNomor(String nomorRekening);

    void simpan(RekeningNasabah rekening);
}
```

```java
// File: bank-testing/src/main/java/com/example/belajar/testing/AuditTransferGateway.java
package com.example.belajar.testing;

import java.math.BigDecimal;

public interface AuditTransferGateway {
    void catat(String dariRekening, String keRekening, BigDecimal totalDidebit);
}
```

```java
// File: bank-testing/src/main/java/com/example/belajar/testing/LayananTransfer.java
package com.example.belajar.testing;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.ZoneId;
import java.time.ZonedDateTime;

public final class LayananTransfer {
    private static final BigDecimal BIAYA_ADMIN = new BigDecimal("2500.00");
    private static final ZoneId ZONA_WIB = ZoneId.of("Asia/Jakarta");

    private final RekeningRepository repository;
    private final AuditTransferGateway auditGateway;
    private final Clock clock;

    public LayananTransfer(
            RekeningRepository repository, AuditTransferGateway auditGateway, Clock clock) {
        this.repository = repository;
        this.auditGateway = auditGateway;
        this.clock = clock;
    }

    public BigDecimal transfer(String sumberNo, String tujuanNo, BigDecimal nominal) {
        if (nominal.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Nominal transfer harus lebih dari nol.");
        }

        int jamWib = ZonedDateTime.now(clock).withZoneSameInstant(ZONA_WIB).getHour();
        if (jamWib < 8 || jamWib >= 20) {
            throw new IllegalStateException("Kliring hanya beroperasi pukul 08:00-20:00 WIB.");
        }

        RekeningNasabah asal = repository
                .cariBerdasarkanNomor(sumberNo)
                .orElseThrow(() -> new IllegalArgumentException("Rekening tidak ditemukan: " + sumberNo));

        if (!asal.aktif()) {
            throw new IllegalStateException("Rekening tidak aktif: " + sumberNo);
        }

        BigDecimal totalDidebit = nominal.add(BIAYA_ADMIN);
        if (asal.saldo().compareTo(totalDidebit) < 0) {
            throw new IllegalStateException("Saldo tidak mencukupi termasuk biaya admin.");
        }

        repository.simpan(new RekeningNasabah(asal.nomorRekening(), asal.saldo().subtract(totalDidebit), true));
        auditGateway.catat(sumberNo, tujuanNo, totalDidebit);
        return totalDidebit;
    }
}
```

```java
// File: bank-testing/src/main/java/com/example/belajar/testing/KalkulatorBungaDeposito.java
package com.example.belajar.testing;

import java.math.BigDecimal;
import java.math.RoundingMode;

public final class KalkulatorBungaDeposito {
    private KalkulatorBungaDeposito() {}

    public static BigDecimal hitungImbalHasil(BigDecimal pokok, int tenorBulan) {
        if (pokok.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Pokok deposito harus positif.");
        }
        BigDecimal sukuTahunan = switch (tenorBulan) {
            case 3 -> new BigDecimal("0.04");
            case 6 -> new BigDecimal("0.05");
            case 12 -> new BigDecimal("0.06");
            default -> throw new IllegalArgumentException("Tenor tidak didukung: " + tenorBulan);
        };
        return pokok
                .multiply(sukuTahunan)
                .multiply(BigDecimal.valueOf(tenorBulan))
                .divide(BigDecimal.valueOf(12), 2, RoundingMode.HALF_UP);
    }
}
```

### Suite Pengujian JUnit Jupiter + AssertJ + Mockito + Fake: `LayananTransferTest.java` & `KalkulatorBungaDepositoTest.java`

```java
// File: bank-testing/src/test/java/com/example/belajar/testing/LayananTransferTest.java
package com.example.belajar.testing;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class LayananTransferTest {

    private static final Clock JAM_SIANG_WIB =
            Clock.fixed(Instant.parse("2026-06-01T04:00:00Z"), ZoneOffset.UTC); // 11:00 WIB

    @Mock
    RekeningRepository mockRepo;

    @Mock
    AuditTransferGateway mockAudit;

    @Test
    void transfer_saldoCukup_memperbaruiSaldoDanMencatatAudit() {
        // Arrange
        var rekAsal = new RekeningNasabah("1001", new BigDecimal("500000.00"), true);
        when(mockRepo.cariBerdasarkanNomor("1001")).thenReturn(Optional.of(rekAsal));
        var sut = new LayananTransfer(mockRepo, mockAudit, JAM_SIANG_WIB);

        // Act
        BigDecimal totalDidebit = sut.transfer("1001", "2002", new BigDecimal("100000.00"));

        // Assert
        assertThat(totalDidebit).isEqualByComparingTo("102500.00");
        verify(mockRepo).simpan(new RekeningNasabah("1001", new BigDecimal("397500.00"), true));
        verify(mockAudit).catat("1001", "2002", new BigDecimal("102500.00"));
    }

    @Test
    void transfer_saldoKurang_melemparExceptionDanTidakMencatatAudit() {
        // Arrange
        var fakeRepo = new FakeRekeningRepository();
        fakeRepo.simpan(new RekeningNasabah("1009", new BigDecimal("50000.00"), true));
        var sut = new LayananTransfer(fakeRepo, mockAudit, JAM_SIANG_WIB);

        // Act & Assert
        assertThatThrownBy(() -> sut.transfer("1009", "2002", new BigDecimal("50000.00")))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("Saldo tidak mencukupi");
        verifyNoInteractions(mockAudit);
    }

    @Test
    void transfer_diLuarJamOperasional_menolakTransaksiTanpaSentuhRepository() {
        // Arrange
        Clock jamMalam = Clock.fixed(Instant.parse("2026-06-01T15:00:00Z"), ZoneOffset.UTC); // 22:00 WIB
        var sut = new LayananTransfer(mockRepo, mockAudit, jamMalam);

        // Act & Assert
        assertThatThrownBy(() -> sut.transfer("1001", "2002", new BigDecimal("10000.00")))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("08:00-20:00");
        verifyNoInteractions(mockRepo, mockAudit);
    }

    private static final class FakeRekeningRepository implements RekeningRepository {
        private final Map<String, RekeningNasabah> penyimpanan = new HashMap<>();

        @Override
        public Optional<RekeningNasabah> cariBerdasarkanNomor(String nomorRekening) {
            return Optional.ofNullable(penyimpanan.get(nomorRekening));
        }

        @Override
        public void simpan(RekeningNasabah rekening) {
            penyimpanan.put(rekening.nomorRekening(), rekening);
        }
    }
}
```

```java
// File: bank-testing/src/test/java/com/example/belajar/testing/KalkulatorBungaDepositoTest.java
package com.example.belajar.testing;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class KalkulatorBungaDepositoTest {

    @ParameterizedTest
    @CsvSource({
        "12000000.00, 3, 120000.00",
        "12000000.00, 6, 300000.00",
        "12000000.00, 12, 720000.00"
    })
    void hitungImbalHasil_tenorValid_sesuaiTarifTahunan(String pokok, int tenor, String harapan) {
        // Arrange
        var nominalPokok = new BigDecimal(pokok);

        // Act
        BigDecimal bunga = KalkulatorBungaDeposito.hitungImbalHasil(nominalPokok, tenor);

        // Assert
        assertThat(bunga).isEqualByComparingTo(harapan);
    }

    @Test
    void hitungImbalHasil_tenorTidakDidukung_melemparIllegalArgumentException() {
        assertThatThrownBy(() -> KalkulatorBungaDeposito.hitungImbalHasil(new BigDecimal("1000000.00"), 9))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Tenor tidak didukung");
    }
}
```

Jalankan seluruh verifikasi Maven (`mvn -B clean verify` beserta JaCoCo dan empat latihan) via `pwsh -NoProfile -File .\kode\uji.ps1`. Output `mvn -B clean verify` di `bank-testing`:

```text
[INFO] Running com.example.belajar.testing.KalkulatorBungaDepositoTest
[INFO] Tests run: 4, Failures: 0, Errors: 0, Skipped: 0, Time elapsed: 0.487 s -- in com.example.belajar.testing.KalkulatorBungaDepositoTest
[INFO] Running com.example.belajar.testing.LayananTransferTest
[INFO] Tests run: 3, Failures: 0, Errors: 0, Skipped: 0, Time elapsed: 1.525 s -- in com.example.belajar.testing.LayananTransferTest
[INFO] Tests run: 7, Failures: 0, Errors: 0, Skipped: 0
[INFO] BUILD SUCCESS
```

Ketujuh test JUnit Jupiter lulus penuh, Mockito memverifikasi kontrak keluar maupun ketiadaan interaksi dengan `verifyNoInteractions`, dan plugin JaCoCo mengonfirmasi rasio coverage baris memenuhi syarat `>= 80%`.

Mari cermati tiga teknik kunci dari suite `LayananTransferTest` dan `KalkulatorBungaDepositoTest` di atas agar langsung terpatri:
1. **Perpaduan `@Mock` vs `FakeRekeningRepository`**: pada skenario sukses `transfer_saldoCukup`, kita memalsukan `RekeningRepository` dengan stub `when(...).thenReturn(...)` lalu memverifikasi bahwa method `simpan(...)` menerima saldo akhir tepat `397500.00` (berkurang nominal + biaya admin `2500.00`) sekaligus audit dicatat ke `mockAudit`. Sementara pada skenario `transfer_saldoKurang`, memakai `FakeRekeningRepository` berbasis `HashMap` di memory terasa jauh lebih alami karena kita cukup menyetor rekening bersaldo `50000.00` lalu membuktikan bahwa permintaan transfer `50000.00` gagal akibat biaya admin, disertai `verifyNoInteractions(mockAudit)` untuk menjamin gateway audit tidak pernah menerima entri palsu!
2. **Isolasi Waktu Memakai `Clock.fixed(...)`**: pada skenario penolakan jam malam (`22:00 WIB`), kita tidak memakai `Thread.sleep` ataupun mengutak-atik jam komputer. Cukup lewatkan `Clock.fixed(Instant.parse("2026-06-01T15:00:00Z"), ZoneOffset.UTC)` sehingga `LayananTransfer` langsung gagal deterministik dengan `verifyNoInteractions(mockRepo, mockAudit)` karena validasi waktu berhasil memblokir akses sebelum query repository sama sekali.
3. **Verifikasi Angka Keuangan & Tenor via `@CsvSource`**: seluruh skenario deposito 3, 6, dan 12 bulan ditulis dalam satu template `@ParameterizedTest` memakai `assertThat(bunga).isEqualByComparingTo(harapan)`, menyingkirkan puluhan baris boilerplate pengulangan test.

---

## Konvensi & best practice production

1. **Letakkan seluruh test di `src/test/java` dengan package yang sama** seperti kelas targetnya di `src/main/java` (bisa memakai visibilitas package-private yang rapi tanpa harus mempublikasikan detail constructor internal hanya demi test).
2. **Utamakan AssertJ (`isEqualByComparingTo`, `containsExactly`, `assertThatThrownBy`)** ketimbang `assertEquals` JUnit standar saat menguji angka finansial `BigDecimal`, koleksi, maupun pesan error.
3. **Suntikkan `java.time.Clock` secara konsisten** di setiap service berbasis tanggal/jam agar seluruh unit test terbebas dari perbedaan zona waktu laptop pengembang dan runner CI Linux UTC.
4. **Aktifkan `@ExtendWith(MockitoExtension.class)`** untuk memanfaatkan strict stubbing bawaan Mockito, serta pisahkan pemakaian fake memory (`FakeRekeningRepository`) dari verifikasi mock interaksi eksternal.
5. **Pasang `jacoco:check` pada fase `mvn verify` dengan batas realistis (misalnya `0.80`–`0.85` pada paket domain & service)** sambil mengecualikan kelas konfigurasi boilerplate atau DTO polos yang tidak mengandung cabang logika.
6. **Jaga kecepatan suite unit test tetap di bawah beberapa detik**: begitu sebuah test membutuhkan container Docker PostgreSQL atau Kafka, pindahkan ke folder/suffix integration test (`*IT.java` / Maven Failsafe plugin) agar siklus feedback harian TDD tetap instan.

---

## Kesalahan umum (anti-pattern)

### 1. Membandingkan `BigDecimal` memakai `assertEquals` JUnit polos

```java
// Salah: gagal walaupun nilai ekonominya persis sama!
assertEquals(new BigDecimal("120000"), bunga); // actual = 120000.00 -> skala berbeda!
```

Method `.equals()` pada `BigDecimal` membandingkan nilai sekaligus angka belakang koma (`scale`). Selalu pakai `assertThat(bunga).isEqualByComparingTo("120000.00")` dari AssertJ!

### 2. Memanggil `when(...)` namun stubbing tidak pernah dipakai (Strict Stubbing Error)

Pada Mockito 5 dengan `@ExtendWith(MockitoExtension.class)`, menulis `when(mockRepo.cariBerdasarkanNomor("X")).thenReturn(...)` lalu test keluar lebih dulu di validasi awal sebelum menyentuh `mockRepo` akan langsung gagal dengan **`UnnecessaryStubbingException`**. Fitur ini sengaja melindungi kebersihan test Anda: hanya setup stub yang benar-benar diperlukan skenario uji tersebut!

### 3. Menguji dengan Spring `@SpringBootTest` untuk logika matematika murni

Menyalakan seluruh Spring Boot `ApplicationContext` beserta koneksi Hibernate hanya untuk menguji rumus `KalkulatorBungaDeposito` menambah waktu tunggu puluhan detik per eksekusi test. Gunakan **plain JUnit + Mockito/Fake** untuk seluruh logika domain dan service tanpa kerangka web, lalu simpan `@SpringBootTest` khusus untuk integrasi lapisan web & database (Bagian II–IV).

### 4. Mem-mock `List`, `Map`, atau Value Record sederhana (`RekeningNasabah`)

Tidak ada gunanya menulis `@Mock RekeningNasabah rek; when(rek.saldo()).thenReturn(...)`. Record dan POJO imutabel lebih ringkas, aman, dan jujur dibuat langsung lewat `new RekeningNasabah(...)`! Mock hanya digunakan untuk boundary I/O atau layanan berinteraksi eksternal seperti repository dan gateway.

### 5. Lupa menambahkan `@{argLine}` dan flag agent JDK 25 di `maven-surefire-plugin`

Tanpa `@{argLine}`, agen instrumentation JaCoCo terhapus oleh setting manual `<argLine>` sehingga laporan coverage kosong `0%`. Sementara di JDK 25 tanpa `-XX:+EnableDynamicAgentLoading -Dnet.bytebuddy.experimental=true`, Mockito inline mock langsung melempar exception `Byte Buddy` class file version `69`.

---

## Di dunia nyata

Dalam pipeline pengembangan **Bank Rekaan Nusantara** di atas **Spring Boot 4** dan **JDK 25**, prinsip modul ini langsung menjadi standar teknis setiap Pull Request:

1. **Suite Test Domain Super-Cepat Saat Koding Harian**: setiap kali developer memperbaiki logika kliring BIFAST/RTGS atau perhitungan bunga deposito berjangka, mereka menjalankan `mvn test -Dtest=KalkulatorBungaDepositoTest` yang selesai di bawah satu detik dengan umpan balik AssertJ terperinci. Pemisahan aturan inti bisnis ke kelas Java polos tanpa ketergantungan framework Web maupun JPA memungkinkan seluruh logika perbankan diuji tuntas bahkan di mesin lokal tanpa Docker.
2. **Integrasi Mockito + `Clock.fixed` untuk Audit & Rekonsiliasi**: seluruh pemeriksaan cut-off akhir hari kliring (pukul 17:00 atau 20:00 WIB) memakai bean `Clock.system(ZoneId.of("Asia/Jakarta"))` saat produksi, lalu di-inject `Clock.fixed(...)` saat unit test supaya skenario jam batas (`19:59` vs `20:00`) terverifikasi tanpa risiko gagal di server CI UTC. Setiap kali tim CS melaporkan anomali bunga atau selisih biaya admin di produksi, insinyur mereproduksi skenario tersebut sebagai `@ParameterizedTest` baru merah (Red) sebelum mengubah sebaris pun logika produksi, menjaga suite regresi tetap hidup dan relevan sepanjang usia sistem.
3. **Quality Gate Maven `verify` & JaCoCo di CI**: setiap PR wajib melewati `mvn -B clean verify` di GitHub Actions sebelum boleh di-merge, di mana plugin **JaCoCo** memverifikasi cakupan line domain tidak turun di bawah target tim (`>= 80%`). Laporan HTML JaCoCo juga diarsipkan otomatis sebagai artefak build CI sehingga reviewer langsung dapat melihat cabang kode kritis mana pada fitur baru yang mungkin masih perlu ditambah test edge case.

```
Pipeline Verifikasi Bank Rekaan Nusantara (Maven + JDK 25)
  mvn -B clean verify
    ├─► 1. jacoco:prepare-agent     -> menyuntikkan JVM bytecode instrumentation via @{argLine}
    ├─► 2. surefire:test            -> JUnit Jupiter + AssertJ + Mockito (@Mock) + Clock.fixed
    ├─► 3. jacoco:report            -> target/site/jacoco/jacoco.xml + index.html
    └─► 4. jacoco:check             -> gagalkan CI otomatis jika rasio LINE < minimum kebijakan tim
```

Dengan menguasai JUnit Jupiter, AssertJ, Mockito, siklus TDD, dan JaCoCo di sini, kode Java Anda kini siap dipelajari lebih dalam dari sisi desain objek yang bersih dan bebas ketergantungan kaku pada **Modul 16 · Clean code, SOLID & design patterns**.

---

## Latihan

Kerjakan keempat latihan di bawah ini lalu uji seluruhnya otomatis melalui `pwsh -NoProfile -File .\kode\uji.ps1`.

1. **Latihan 1 · JUnit Jupiter `@ParameterizedTest` + AssertJ (`TarifBiayaKliringTest`)**: Buat class `TarifBiayaKliring` dan test JUnit 5/6 di `solusi/latihan-1/` memverifikasi biaya `BIFAST` (`2500.00`), `RTGS` (`30000.00`), dan `SKN` (`0.1%` dari nominal) lewat `@CsvSource` + AssertJ `isEqualByComparingTo`, serta exception jalur tak dikenal.
   *Kriteria selesai:* `mvn clean verify` di `solusi/latihan-1/` lulus 4 test tanpa gagal. Pembanding: [TarifBiayaKliring.java](./solusi/latihan-1/src/main/java/com/example/belajar/modul15/latihan1/TarifBiayaKliring.java) dan [TarifBiayaKliringTest.java](./solusi/latihan-1/src/test/java/com/example/belajar/modul15/latihan1/TarifBiayaKliringTest.java).

2. **Latihan 2 · Stub & Verifikasi Interaksi Mockito (`ProsesValasTest`)**: Implementasikan `ProsesValas` dengan `KursGateway` dan `NotifPencairanGateway` di `solusi/latihan-2/`, lalu uji memakai `@ExtendWith(MockitoExtension.class)`, stubbing `when(...).thenReturn(...)`, `verify(...)`, dan `verifyNoInteractions(...)`.
   *Kriteria selesai:* Kedua test pada `ProsesValasTest` lulus di JDK 25. Pembanding: [ProsesValas.java](./solusi/latihan-2/src/main/java/com/example/belajar/modul15/latihan2/ProsesValas.java) dan [ProsesValasTest.java](./solusi/latihan-2/src/test/java/com/example/belajar/modul15/latihan2/ProsesValasTest.java).

3. **Latihan 3 · Siklus TDD Limit Transfer (`ValidatorLimitTransferTest`)**: Ikuti siklus Red-Green-Refactor di `solusi/latihan-3/` untuk memvalidasi batas transfer tier `SILVER` (`25jt`), `GOLD` (`100jt`), dan `PRIORITAS` (`500jt`), plus menolak nominal `<= 0` dan tier asing.
   *Kriteria selesai:* Enam kasus uji di `ValidatorLimitTransferTest` seluruhnya hijau lewat `mvn clean verify`. Pembanding: [ValidatorLimitTransfer.java](./solusi/latihan-3/src/main/java/com/example/belajar/modul15/latihan3/ValidatorLimitTransfer.java) dan [ValidatorLimitTransferTest.java](./solusi/latihan-3/src/test/java/com/example/belajar/modul15/latihan3/ValidatorLimitTransferTest.java).

4. **Latihan 4 · Quality Gate JaCoCo >= 85% (`PoinLoyalitasTest`)**: Buat proyek Maven lengkap dengan `jacoco-maven-plugin` di `solusi/latihan-4/` yang menegakkan batas cakupan `LINE >= 0.85` atas logika `PoinLoyalitas` (`1 poin` tiap kelipatan `Rp10.000`, digandakan saat akhir pekan).
   *Kriteria selesai:* `mvn clean verify` sukses melewati tahap `jacoco:check` (>= 85%). Pembanding: [pom.xml](./solusi/latihan-4/pom.xml) dan [PoinLoyalitasTest.java](./solusi/latihan-4/src/test/java/com/example/belajar/modul15/latihan4/PoinLoyalitasTest.java).

---

## Ringkasan

- Susun strategi pengujian proporsional menurut [piramida test](../../../05-lampiran/glosarium.md#piramida-test) dan bangun fondasi [unit test](../../../05-lampiran/glosarium.md#unit-test) terstruktur pola [Arrange-Act-Assert](../../../05-lampiran/glosarium.md#arrange-act-assert) memakai **[JUnit Jupiter](../../../05-lampiran/glosarium.md#junit-jupiter)** dan **[AssertJ](../../../05-lampiran/glosarium.md#assertj)**.
- Isolasi logika bisnis dari DB dan jam OS memakai `java.time.Clock` serta [test double](../../../05-lampiran/glosarium.md#test-double) yang tepat ([Fake](../../../05-lampiran/glosarium.md#fake) memory untuk state, **[Mockito](../../../05-lampiran/glosarium.md#mockito)** `when`/`verify` untuk interaksi batas keluar).
- Terapkan siklus [TDD](../../../05-lampiran/glosarium.md#tdd) Red-Green-Refactor serta jadikan **[JaCoCo](../../../05-lampiran/glosarium.md#jacoco)** (`jacoco:check`) sebagai pengawal kualitas [code coverage](../../../05-lampiran/glosarium.md#code-coverage) otomatis di pipeline `mvn verify`.

---

## Referensi resmi

- [JUnit 5 User Guide — Writing Tests & Parameterized Tests](https://junit.org/junit5/docs/current/user-guide/)
- [AssertJ — Fluent Assertions for Java & `BigDecimal`](https://assertj.github.io/doc/)
- [Mockito Reference Documentation — Stubbing, Verification & Strictness](https://javadoc.io/doc/org.mockito/mockito-core/latest/org/mockito/Mockito.html)
- [JaCoCo Maven Plugin Documentation — `prepare-agent`, `report`, `check`](https://www.jacoco.org/jacoco/trunk/doc/maven.html)

---

← [14 · Package, build tool & struktur project](../14-package-build-tool-dan-struktur-project/README.md) · [Bagian I](../README.md) · [Silabus](../../../SILABUS.md) · [16 · Clean code, SOLID & design patterns](../16-clean-code-solid-dan-design-patterns/README.md) →
