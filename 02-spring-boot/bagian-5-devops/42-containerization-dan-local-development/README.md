# Modul 42 — Containerization & Local Development di Spring Boot

> **Track:** Spring Boot (Java) · **Bagian V:** DevOps & operasi · **Level:** Menengah · **Estimasi:** ±5 jam
>
> **Prasyarat:** [Modul 41 · Performance & Scalability](../../bagian-4-arsitektur/41-performance-dan-scalability/README.md), service `postgres` dari [infra](../../../infra/README.md) (bila menjalankan simulasi Compose nyata di Docker Desktop)

Di lingkungan pengembangan **Bank Kenari (PT Bank Kenari Nusantara)**, satu aplikasi core banking berjalan mulus di laptop seorang engineer tetapi gagal saat dipindahkan ke staging karena perbedaan patch JDK, file konfigurasi lokal yang ikut terbawa, atau ukuran artefak yang memperlambat setiap siklus rilis. Modul ini membahas cara mengemas aplikasi Spring Boot 4.2.0 (Java 25) ke dalam [container](../../../05-lampiran/glosarium.md#container) yang ramping, deterministik, aman, dan cepat di-build ulang menggunakan [Dockerfile](../../../05-lampiran/glosarium.md#dockerfile) multi-stage dengan layered JAR, Cloud Native Buildpacks, serta Jib.

Selain pengemasan image, kita menstandarkan lingkungan pengembangan lokal melalui [Docker Compose](../../../05-lampiran/glosarium.md#docker-compose), `.dockerignore`, serta [Testcontainers](../../../05-lampiran/glosarium.md#testcontainers) pada fase development dengan `@ServiceConnection`. Proyek di [kode/README.md](kode/README.md) merupakan **lab simulasi dan audit kebijakan offline** berbasis Spring Boot 4.2.0: endpoint health probe dan auditor Dockerfile berjalan tanpa daemon Docker aktif, dan dipisahkan tegas dari Docker Engine, BuildKit, registry, serta cluster Kubernetes di production.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Merancang [Dockerfile](../../../05-lampiran/glosarium.md#dockerfile) multi-stage yang memisahkan stage kompilasi [JDK](../../../05-lampiran/glosarium.md#jdk) dari stage runtime [JRE](../../../05-lampiran/glosarium.md#jre) serta memanfaatkan layered JAR (`-Djarmode=tools extract --layers`) untuk memaksimalkan efisiensi cache Docker.
2. Membandingkan trade-off antara penulisan `Dockerfile` manual, Cloud Native Buildpacks (`./mvnw spring-boot:build-image`), dan Jib berdasarkan kontrol konfigurasi, kecepatan build di CI, serta ketergantungan pada daemon Docker.
3. Menerapkan kontrol keamanan dan ukuran image production: menjalankan proses [JVM](../../../05-lampiran/glosarium.md#jvm) sebagai user non-root, mengelola sinyal `SIGTERM` pada [PID 1](../../../05-lampiran/glosarium.md#pid-1), menjaga ukuran image utama `<= 350 MB`, dan mengecualikan file sensitif melalui `.dockerignore`.
4. Mengonfigurasi orkestrasi layanan pendukung lokal (PostgreSQL, Apache Kafka, dan Keycloak) memakai `compose.yaml`, healthcheck, dan [graceful shutdown](../../../05-lampiran/glosarium.md#graceful-shutdown) (`server.shutdown=graceful`), sekaligus membedakan kapan memakai Docker Compose support atau Testcontainers saat development.
5. Mengaudit kepatuhan artefak containerisasi pada proyek `kode/bank-docker` menggunakan endpoint `/api/v1/docker/audit`, memvalidasi simulasi [health check](../../../05-lampiran/glosarium.md#health-check) liveness dan readiness, serta menjalankan empat utilitas verifikasi di `solusi/`.
6. Mengidentifikasi dan memperbaiki kesalahan umum containerization Java seperti memakai JDK penuh di stage runtime, menyalin fat JAR tunggal tanpa layering, membocorkan secret melalui `ARG`/`ENV`, serta memicu shell wrapper yang menelan sinyal `SIGTERM`.

## Konsep

### Masalah yang diselesaikan

Sebelum containerisasi distandarkan, tim backend Bank Kenari menghadapi empat masalah berulang. Pertama, perbedaan lingkungan antar laptop dan staging menimbulkan gejala "jalan di mesin saya": versi patch Java 25 berbeda, environment variable residual tertinggal, atau dependensi sistem tidak seragam, sehingga waktu habis mendiagnosis OS saat uji integrasi gagal.

Kedua, menyalin satu fat JAR ke satu layer image membuat setiap perubahan satu baris kode Java membatalkan cache layer tersebut. Pipeline CI harus mengunggah ulang seluruh library Spring, driver PostgreSQL, dan serializer JSON ke registry setiap rilis.

Ketiga, image yang memakai base image [JDK](../../../05-lampiran/glosarium.md#jdk) penuh dan berjalan sebagai `root` menambah lebih dari 200 MB biner compiler yang tidak dibutuhkan di runtime serta memperluas permukaan serangan bila terjadi celah eksekusi kode jarak jauh.

Keempat, menyiapkan PostgreSQL, Apache Kafka, dan Keycloak secara manual di laptop developer baru rawan selisih versi. Tanpa `compose.yaml` atau Testcontainers yang terikat ke kode Java, pengujian lokal kehilangan paritas dengan perilaku production — termasuk perilaku shutdown saat menerima sinyal terminasi orkestrator.

### Anatomi image container dan arsitektur multi-stage

Sebuah [image](../../../05-lampiran/glosarium.md#image) container OCI tersusun dari tumpukan [layer](../../../05-lampiran/glosarium.md#layer) filesystem read-only yang diidentifikasi digest kriptografis. Setiap `RUN`, `COPY`, atau `ADD` membentuk layer baru. Saat container berjalan, Docker menambahkan [writable layer](../../../05-lampiran/glosarium.md#writable-layer) tipis yang hilang ketika container dihapus kecuali diarahkan ke [volume](../../../05-lampiran/glosarium.md#volume).

Cache layer Docker berantai dari atas ke bawah: begitu satu instruksi berubah, seluruh layer di bawahnya gugur dan wajib di-build ulang. Karena itu, urutan instruksi `Dockerfile` menentukan apakah build harian selesai dalam hitungan detik atau beberapa menit.

Pada **multi-stage build**, kita memakai lebih dari satu blok `FROM`. Stage `builder` memuat JDK, Maven Wrapper, dan source code untuk kompilasi serta ekstraksi artefak. Stage `runner` dimulai dari base image [JRE](../../../05-lampiran/glosarium.md#jre) yang ramping lalu menyalin hanya hasil ekstraksi lewat `COPY --from=builder`. Compiler `javac`, cache Maven, source `.java`, dan dependensi `test` tidak pernah masuk ke image akhir.

```mermaid
flowchart LR
    SRC["Source + pom.xml"] --> BUILD["Stage 1: builder (Maven package + extract layers)"]
    BUILD -- "Copy dependencies -> loader -> snapshot -> application" --> RUN["Stage 2: runner (temurin:25-jre-alpine + USER appuser)"]
    RUN --> HEALTH["Health Check (/actuator/health/liveness)"]
```

Pemilihan base image pada stage `runner` melibatkan trade-off teknis yang perlu ditimbang secara sadar:

| Basis image | Ukuran perkiraan | Karakteristik pustaka C | Kelebihan utama | Risiko / batasan |
|---|---|---|---|---|
| `eclipse-temurin:25-jdk-alpine` | Sangat besar (di atas 350 MB bersama app) | `musl libc` | Berisi compiler dan perkakas lengkap untuk build | Tidak layak untuk runtime production; memperluas attack surface |
| `eclipse-temurin:25-jre-alpine` | Ramping (umumnya 180–260 MB bersama app) | `musl libc` | Ukuran kecil, mendukung `wget`/`sh` untuk troubleshooting lokal | Periksa kompatibilitas pustaka native JNI (glibc vs musl) |
| `eclipse-temurin:25-jre-noble` / Debian slim | Sedang (260–340 MB bersama app) | `glibc` | Kompatibilitas luas dengan library native dan sertifikat | Lebih besar daripada Alpine; paket OS perlu rutin di-patch |
| Distroless / Chiseled JRE | Paling ramping | Bervariasi (minimal) | Tanpa shell atau package manager; attack surface sangat kecil | Tidak ada `wget`/`curl`/`sh` di dalam container untuk debug atau `HEALTHCHECK` berbasis CLI |

Untuk aplikasi Java murni, `eclipse-temurin:25-jre-alpine` menyeimbangkan anggaran ukuran `<= 350 MB` dan kemudahan inspeksi. Bila suatu modul memuat library native berbasis `glibc`, pilih Debian slim atau Ubuntu chiseled dibandingkan Alpine.

### Layered JAR di Spring Boot 4 (`-Djarmode=tools`)

Secara default, `spring-boot-maven-plugin` menghasilkan fat JAR yang membungkus bytecode aplikasi, dependensi `BOOT-INF/lib/`, dan class loader Spring Boot dalam satu arsip. Satu perubahan validasi mengubah checksum seluruh arsip sehingga `COPY target/*.jar app.jar` membatalkan cache layer dependensi.

Spring Boot 4 (melanjutkan lini 3.3+) menyediakan indeks `layers.idx` dan mode `-Djarmode=tools` untuk memisahkan isi JAR berdasarkan frekuensi perubahannya:

```mermaid
flowchart TB
    L1["1. dependencies (library rilis stabil, paling jarang berubah)"]
    L2["2. spring-boot-loader (class bootstrap JarLauncher)"]
    L3["3. snapshot-dependencies (library versi SNAPSHOT)"]
    L4["4. application (class & resource milik kita, paling sering berubah)"]
    L1 --> L2 --> L3 --> L4
```

Library rilis stabil hanya berubah saat versi dependency di `pom.xml` dinaikkan, sedangkan layer `application` berubah puluhan kali sehari. Menyalin keempat direktori dengan empat instruksi `COPY` terpisah membuat Docker cukup me-rebuild dan mengunggah ulang layer terakhir.

> [!NOTE]
> Mode `-Djarmode=tools` menggantikan `-Djarmode=layertools`. Saat memakai `extract --layers`, perhatikan dua tata letak:
> - **Tanpa `--launcher`:** menghasilkan `dependencies/` (`lib/`) dan `application/` berisi thin JAR yang dijalankan dengan `java -jar application.jar`.
> - **Dengan `--launcher`:** mempertahankan struktur `BOOT-INF/` klasik untuk `org.springframework.boot.loader.launch.JarLauncher` (paket `.launch.` berlaku sejak Spring Boot 3.2).
>
> `kode/bank-docker/Dockerfile` memakai `-Djarmode=tools ... extract --layers --destination extracted` bersama `JarLauncher` sebagai artefak audit. Saat menjalankan `docker build` nyata di Spring Boot 4.2.0, tambahkan `--launcher` bila tetap memakai `JarLauncher`, atau ganti `ENTRYPOINT` ke `java -jar` untuk tata letak default.

Di `kode/bank-docker/Dockerfile`, `src` ikut disalin sebelum `./mvnw -B -DskipTests package`. Pada CI berskala besar, pisahkan langkah unduh dependensi (`dependency:go-offline`) atau pakai BuildKit cache mount (`RUN --mount=type=cache,target=/root/.m2`) agar perubahan source tidak memicu unduh ulang `.m2`. Mode `-Djarmode=tools` juga menyediakan `list-layers` dan `sbom` untuk mengekstrak [SBOM](../../../05-lampiran/glosarium.md#sbom) jika plugin SBOM aktif (dibahas di modul 43).

### Alternatif tanpa Dockerfile: Cloud Native Buildpacks dan Jib

Menulis `Dockerfile` manual memberi kendali penuh, tetapi membebankan pembaruan base image, layering, user non-root, dan tuning memori JVM ke setiap tim. Dua alternatif tanpa `Dockerfile` yang populer di Spring Boot adalah **Cloud Native Buildpacks (Paketo Buildpacks)** dan **Jib**.

**Cloud Native Buildpacks** berjalan lewat `./mvnw spring-boot:build-image` (atau `build-image-no-fork` di lifecycle Maven). Plugin terhubung ke daemon Docker, memakai Paketo builder dan `layers.idx`, memasang JRE kompatibel, mengaktifkan user non-root, serta menghasilkan image OCI reproducible yang peka terhadap cgroup container.

```xml
<!-- Contoh konfigurasi referensi Buildpacks di pom.xml (tidak dijalankan di lab offline) -->
<plugin>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-maven-plugin</artifactId>
    <configuration>
        <image>
            <name>ghcr.io/bank-kenari/${project.artifactId}:${project.version}</name>
            <env>
                <BP_JVM_VERSION>25</BP_JVM_VERSION>
            </env>
        </image>
    </configuration>
</plugin>
```

**Jib** (`jib-maven-plugin` dari GoogleContainerTools) merakit layer OCI langsung dari class terkompilasi dan dependensi Maven tanpa daemon Docker saat push ke registry (`./mvnw compile jib:build`). Untuk daemon lokal tersedia `./mvnw compile jib:dockerBuild`, dan untuk tarball tersedia `jib:buildTar`.

```xml
<!-- Contoh konfigurasi referensi Jib di pom.xml (tidak dijalankan di lab offline) -->
<plugin>
    <groupId>com.google.cloud.tools</groupId>
    <artifactId>jib-maven-plugin</artifactId>
    <version>3.5.4</version>
    <configuration>
        <to>
            <image>ghcr.io/bank-kenari/${project.artifactId}:${project.version}</image>
        </to>
        <container>
            <user>10001:10001</user>
            <ports>
                <port>8080</port>
            </ports>
        </container>
    </configuration>
</plugin>
```

Perbandingan ketiga pendekatan ini membantu tim menentukan standar arsitektur yang tepat:

| Kriteria | Dockerfile multi-stage | Buildpacks (`spring-boot:build-image`) | Jib (`jib-maven-plugin`) |
|---|---|---|---|
| Kendali atas OS & tool | Sangat tinggi (custom paket, sertifikat, font PDF) | Sedang (dibatasi buildpack & env `BP_*`) | Terbatas (tidak bisa menjalankan `RUN apt/apk`) |
| Memerlukan daemon Docker | Ya (BuildKit / Docker Engine) | Ya (daemon Docker / Podman kompatibel) | Tidak wajib untuk `jib:build` langsung ke registry |
| Layer caching Spring Boot | Manual via `-Djarmode=tools` | Otomatis berbasis `layers.idx` | Otomatis (dependencies, resources, classes) |
| Default user non-root | Harus didefinisikan manual (`USER appuser`) | Ya, aktif secara default | Dapat diatur via `<user>` / default base image |
| Kurva adopsi & perawatan | Tim harus memelihara Dockerfile di tiap repo | Standar organisasi terpusat di builder | Minimal, cukup konfigurasi Maven/Gradle |
| Dukungan Native Image | Bisa, tetapi Dockerfile panjang | Terintegrasi via profil `-Pnative` | Terbatas (fokus pada JVM bytecode) |

Kapan Anda sebaiknya memilih masing-masing? Pakai **Dockerfile multi-stage** jika aplikasi membutuhkan kustomisasi sistem operasi spesifik — misalnya font tertentu untuk membuat PDF e-statement rekening atau sertifikat internal tambahan — serta saat tim membutuhkan transparansi audit baris demi baris untuk kepatuhan regulator. Pakai **Buildpacks** jika organisasi ingin menyeragamkan image standar lintas puluhan service Java dengan usaha perawatan minimal dan dukungan kalkulator memori JVM otomatis. Pakai **Jib** jika runner CI Anda tidak memiliki akses ke daemon Docker (lingkungan container tanpa privileged mode) dan aplikasi murni berupa bytecode JVM standar.

### Keamanan image, user non-root, PID 1, dan anggaran ukuran

Menjalankan proses container sebagai `root` (UID `0`) berisiko eskalasi hak akses: tanpa user namespace remapping, UID `0` di container tetap terpetakan ke UID `0` di host. Buat grup dan pengguna sistem tanpa login shell di stage `runner`, lalu beralih lewat `USER appuser`. Untuk kebijakan Kubernetes `runAsNonRoot: true`, gunakan UID numerik (`USER 10001:10001`) agar kubelet dapat memverifikasi secara statis tanpa membaca `/etc/passwd`.

Perhatikan pula [PID 1](../../../05-lampiran/glosarium.md#pid-1). Saat Kubernetes menghentikan pod atau `docker stop` dijalankan, runtime mengirim `SIGTERM` lalu menunggu (default 10 detik di Docker, 30 detik di Kubernetes) sebelum mengirim `SIGKILL`. Karena itu, **bentuk exec array** `ENTRYPOINT ["java", ...]` wajib dipakai dibandingkan bentuk shell `ENTRYPOINT java ...`: pada exec array, `java` langsung menjadi PID 1 dan memicu shutdown hook Spring Boot, sedangkan pada bentuk shell, `/bin/sh -c` sering tidak meneruskan `SIGTERM` ke proses anak sehingga transaksi terputus paksa oleh `SIGKILL`.

Sejak Spring Boot 3.4 (berlaku di 4.2.0), `server.shutdown` untuk embedded web server aktif ke `graceful` secara default. Saat [graceful shutdown](../../../05-lampiran/glosarium.md#graceful-shutdown) berjalan, server menolak request baru sambil memberi masa tenggang (`spring.lifecycle.timeout-per-shutdown-phase`, default `30s`) agar request aktif tuntas. Menulis `server.shutdown=graceful` secara eksplisit tetap membantu audit. Anggaran ukuran image `<= 350 MB` juga mempercepat autoscaling (cold pull lebih singkat), menekan biaya egress registry, dan memperkecil daftar paket yang perlu di-patch.

### `.dockerignore`, Docker Compose Support, dan Testcontainers saat development

Saat `docker build .` dijalankan, Docker client mengirim seluruh **build context** ke daemon. Tanpa `.dockerignore`, direktori `target/`, `.git/`, `.idea/`, dan file `.env` ikut terkirim serta berisiko tersalin lewat `COPY . .`. Pola `.dockerignore` dievaluasi berurutan dan baris cocok terakhir menang, jadi pengecualian seperti `!.env.example` ditaruh setelah `.env*`.

Untuk dependency lokal seperti PostgreSQL, Apache Kafka, dan Keycloak, Spring Boot menawarkan dua pendekatan resmi:

**1. Docker Compose Support.** Dengan `spring-boot-docker-compose` (`runtime`, `optional=true`), Spring Boot mendeteksi `compose.yaml`, menjalankan layanan pendukung, menunggu healthcheck, dan mengisi `ConnectionDetails` secara otomatis tanpa menyalin port atau kredensial ke `application.properties`. Siklus hidup container dapat diatur lewat `spring.docker.compose.lifecycle-management`.

**2. Testcontainers saat development.** Modul `spring-boot-testcontainers` dengan anotasi `@ServiceConnection` memungkinkan container dideklarasikan di `@TestConfiguration` Java dan dijalankan lewat `mvn spring-boot:test-run` atau `SpringApplication.from(Application::main).with(...).run(args)`.

```java
// Contoh konfigurasi referensi Testcontainers dev-time (tidak dijalankan di lab offline)
@TestConfiguration(proxyBeanMethods = false)
public class DevContainersConfig {

    @Bean
    @ServiceConnection
    PostgreSQLContainer<?> postgresContainer() {
        return new PostgreSQLContainer<>("postgres:17-alpine");
    }
}
```

> [!TIP]
> Bila proyek memakai Spring Boot DevTools agar aplikasi me-restart konteks secara cepat setiap kali kode di-save, tambahkan `@RestartScope` di atas bean container `@ServiceConnection`. Tanpa anotasi itu, container database berpotensi ikut dimatikan dan dinyalakan ulang setiap kali DevTools memicu reload.

Bagaimana memilih antara Docker Compose dan Testcontainers saat development? Gunakan **Docker Compose** ketika satu stack besar (PostgreSQL, Kafka, Kafka Connect, Keycloak, SeaweedFS, Mailpit, dan simulator) perlu dipakai bersama lintas beberapa microservice maupun alat eksternal seperti Bruno atau pgAdmin, karena state container mudah dipertahankan antar restart aplikasi. Gunakan **Testcontainers** ketika tim ingin setiap developer dan pipeline CI mendapatkan instance bersih yang terisolasi langsung dari kode Java dengan konfigurasi port acak tanpa konflik port lokal.

## Praktik

Pada bagian praktik ini, kita menelusuri seluruh berkas aktual di dalam folder [kode/bank-docker](kode/README.md). Proyek ini menggunakan Spring Boot `4.2.0` dan Java `25`, namun dirancang sebagai **lab simulasi dan audit kebijakan offline**: endpoint `/actuator/health/liveness` dan `/actuator/health/readiness` diimplementasikan langsung oleh `DockerPolicyController` tanpa menambahkan dependensi `spring-boot-starter-actuator`, sehingga pengujian Maven (`uji.ps1`) dapat berjalan tanpa Docker Engine maupun registry eksternal. Di sistem production nyata, kedua endpoint tersebut wajib disediakan oleh Spring Boot Actuator asli beserta Kubernetes health group.

### Langkah 1 · Memeriksa konfigurasi proyek (`pom.xml`)

Kita mulai dari definisi proyek dan dependensi di `kode/bank-docker/pom.xml`. Versi parent di-pin secara eksplisit ke `4.2.0` dan bahasa dikunci ke Java `25`, sementara dependensi dijaga tetap ramping (`webmvc`, `validation`, dan `webmvc-test`) mengikuti konvensi [PANDUAN-PENULISAN.md](../../../PANDUAN-PENULISAN.md).

```xml
<!-- File: kode/bank-docker/pom.xml -->
    <parent>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-starter-parent</artifactId>
        <version>4.2.0</version>
        <relativePath/>
    </parent>

    <groupId>com.example.belajar</groupId>
    <artifactId>bank-docker</artifactId>
    <version>0.1.0-SNAPSHOT</version>
    <name>bank-docker</name>
    <description>Containerization &amp; Layered JAR untuk Bank Kenari</description>

    <properties>
        <java.version>25</java.version>
    </properties>
```

Pada proyek capstone production yang menjalankan Compose support dan Testcontainers nyata, kita akan menambahkan `spring-boot-docker-compose` (`<scope>runtime</scope>`, `<optional>true</optional>`), `spring-boot-starter-actuator`, serta `spring-boot-testcontainers` (`<scope>test</scope>`). Ketiganya sengaja belum dipasang di `bank-docker` agar unit test kebijakan tetap cepat dan portabel di lingkungan offline.

### Langkah 2 · Membedah `Dockerfile` multi-stage layered JAR

File `kode/bank-docker/Dockerfile` menunjukkan kerangka multi-stage yang memisahkan proses kompilasi dari image runtime:

```dockerfile
# File: kode/bank-docker/Dockerfile
FROM eclipse-temurin:25-jdk-alpine AS builder
WORKDIR /workspace
COPY mvnw pom.xml ./
COPY .mvn .mvn
COPY src src
RUN ./mvnw -B -DskipTests package \
 && java -Djarmode=tools -jar target/bank-docker-0.1.0-SNAPSHOT.jar extract --layers --destination extracted

FROM eclipse-temurin:25-jre-alpine AS runner
WORKDIR /app
RUN addgroup -S appgroup && adduser -S appuser -G appgroup

COPY --from=builder /workspace/extracted/dependencies/ ./
COPY --from=builder /workspace/extracted/spring-boot-loader/ ./
COPY --from=builder /workspace/extracted/snapshot-dependencies/ ./
COPY --from=builder /workspace/extracted/application/ ./

USER appuser
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=15s \
  CMD wget -qO- http://localhost:8080/actuator/health/liveness || exit 1
ENTRYPOINT ["java", "org.springframework.boot.loader.launch.JarLauncher"]
```

Poin kunci `Dockerfile` di atas:
- Stage `builder` memakai JDK 25 untuk `./mvnw -B -DskipTests package` (asumsi test sudah lulus di tahap CI sebelumnya).
- `java -Djarmode=tools -jar ... extract --layers --destination extracted` membongkar fat JAR menjadi empat direktori berdasarkan `layers.idx`.
- Stage `runner` beralih ke `eclipse-temurin:25-jre-alpine`, membuat pengguna non-root `appuser`, lalu memasang `USER appuser`.
- `HEALTHCHECK` memeriksa `/actuator/health/liveness` dengan `--start-period=15s` agar waktu startup JVM tidak ditandai gagal.
- `ENTRYPOINT` berbentuk exec array memanggil `org.springframework.boot.loader.launch.JarLauncher` sebagai PID 1.

Catatan: saat membangun image Spring Boot 4.2.0 secara nyata dengan Docker Engine, tambahkan `--launcher` bila tetap memakai `JarLauncher` (atau beralih ke `java -jar` untuk tata letak thin JAR default) dan pin digest SHA-256 base image untuk rilis production.

### Langkah 3 · Mengamankan build context dengan `.dockerignore`

File `.dockerignore` berada tepat di samping `Dockerfile` agar Docker client membuang berkas lokal sebelum membangun context:

```text
# File: kode/bank-docker/.dockerignore
target/
.git/
.env
.env.*
*.log
.idea/
```

Pengecualian `target/` mencegah binari hasil kompilasi laptop menimpa atau membengkakkan proses build; `.git/` menghilangkan seluruh riwayat repositori; `.env` dan `.env.*` mencegah secret lokal terbaca pada layer build; sedangkan `*.log` dan `.idea/` membersihkan artefak diagnostik dan konfigurasi IDE pribadi.

### Langkah 4 · Menyiapkan layanan pendukung lokal dengan `compose.yaml`

File `kode/bank-docker/compose.yaml` mendefinisikan PostgreSQL 17 berbasis Alpine lengkap dengan healthcheck sehingga aplikasi atau layanan lain dapat memastikan database siap menerima koneksi sebelum mengirim query migrasi:

```yaml
# File: kode/bank-docker/compose.yaml
services:
  postgres:
    image: postgres:17-alpine
    environment:
      POSTGRES_DB: corebanking
      POSTGRES_USER: kenari
      POSTGRES_PASSWORD: devpassword
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U kenari"]
      interval: 5s
      timeout: 3s
      retries: 5
```

Perhatikan dua hal yang sengaja disederhanakan pada lab minimal ini: pertama, kata sandi `devpassword` hanya untuk database development lokal (bukan kredensial sungguhan); kedua, `ports` belum di-publish ke port host tetap karena Spring Boot Docker Compose support membaca alamat container secara dinamis atau Anda bisa menambahkan `ports: ["5432:5432"]` saat memerlukan koneksi dari tool GUI seperti DBeaver. Pada stack capstone M4 (`m4-cloud-native/compose.yaml`), file Compose ini diperluas dengan Apache Kafka, Kafka Connect, Keycloak, SeaweedFS, Mailpit, dan simulator eksternal.

### Langkah 5 · Menelusuri aplikasi dan controller audit kebijakan

Entrypoint standar berada di `BankDockerApplication.java`:

```java
// File: kode/bank-docker/src/main/java/com/example/belajar/docker/BankDockerApplication.java
package com.example.belajar.docker;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class BankDockerApplication {
    public static void main(String[] args) {
        SpringApplication.run(BankDockerApplication.class, args);
    }
}
```

Logika endpoint simulasi health probe dan auditor statis Dockerfile/dockerignore berada di `DockerPolicyController.java`:

```java
// File: kode/bank-docker/src/main/java/com/example/belajar/docker/DockerPolicyController.java
package com.example.belajar.docker;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class DockerPolicyController {
    @GetMapping("/actuator/health/liveness")
    public Map<String, String> liveness() {
        return Map.of("status", "UP");
    }

    @GetMapping("/actuator/health/readiness")
    public Map<String, String> readiness() {
        return Map.of("status", "UP");
    }

    @GetMapping("/api/v1/docker/audit")
    public Map<String, Object> auditDockerFiles() throws IOException {
        String dockerfile = Files.readString(Path.of("Dockerfile"));
        String dockerignore = Files.readString(Path.of(".dockerignore"));

        boolean multiStage = dockerfile.contains("AS builder") && dockerfile.contains("AS runner");
        boolean layeredJar = dockerfile.contains("-Djarmode=tools") && dockerfile.contains("extract --layers");
        boolean nonRoot = dockerfile.contains("USER appuser");
        boolean jreRunner = dockerfile.contains("eclipse-temurin:25-jre-alpine");
        boolean ignoreClean = dockerignore.contains("target/") && dockerignore.contains(".env");

        return Map.of(
                "multiStage", multiStage,
                "layeredJar", layeredJar,
                "nonRoot", nonRoot,
                "jreRunner", jreRunner,
                "ignoreClean", ignoreClean,
                "compliant", multiStage && layeredJar && nonRoot && jreRunner && ignoreClean
        );
    }
}
```

Perhatikan batasan desain yang jujur dari lab simulasi ini: `auditDockerFiles()` memeriksa teks statis `Dockerfile` dan `.dockerignore` dengan `String.contains(...)` dari working directory proses. Ini sangat efektif untuk memvalidasi kebijakan dasar secara cepat tanpa daemon Docker, tetapi **bukan pengganti** linter container penuh seperti Hadolint, scanner kerentanan seperti Trivy/Grype, atau pemeriksaan image hasil build dengan `docker history` dan `docker image inspect` di pipeline CI.

### Langkah 6 · Memverifikasi dengan `BankDockerApplicationTests`

Pengujian otomatis menggunakan `@SpringBootTest` dan `@AutoConfigureMockMvc` (perhatikan paket Spring Boot 4: `org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc`):

```java
// File: kode/bank-docker/src/test/java/com/example/belajar/docker/BankDockerApplicationTests.java
package com.example.belajar.docker;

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
class BankDockerApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void healthProbesDanAuditDockerfileMemenuhiStandar() throws Exception {
        mockMvc.perform(get("/actuator/health/liveness"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"));

        mockMvc.perform(get("/actuator/health/readiness"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"));

        mockMvc.perform(get("/api/v1/docker/audit"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.compliant").value(true))
                .andExpect(jsonPath("$.layeredJar").value(true))
                .andExpect(jsonPath("$.nonRoot").value(true));
    }
}
```

### Menjalankan dan menguji

Skrip `kode/uji.ps1` mengarahkan eksekusi Maven Wrapper ke dalam direktori `kode/bank-docker` sehingga working directory cocok dengan pembacaan relatif `Path.of("Dockerfile")`:

```powershell
# Jalankan dari root folder modul 42
pwsh -NoProfile -File .\kode\uji.ps1
```

Hasil yang diharapkan (baris peringatan native-access/Mockito dari JDK 25 dapat muncul sebelum banner Spring Boot):

```text
 :: Spring Boot ::                (v4.2.0)

... BankDockerApplicationTests : Started BankDockerApplicationTests in ... seconds
LULUS bank-docker
```

Jika Docker Desktop aktif di mesin Anda dan ingin menguji build serta ukuran image secara langsung (di luar pengujian offline `uji.ps1`), jalankan perintah berikut dari dalam `kode/bank-docker`:

```powershell
# Opsional: uji Compose lokal dan inspeksi Docker Engine nyata
docker compose config
docker compose up -d postgres
docker compose ps
```

Perintah `docker compose config` memvalidasi sintaks YAML tanpa menarik image, sedangkan `docker compose ps` memastikan container `postgres` mencapai status `healthy`.

## Konvensi & best practice production

Ketika aplikasi Spring Boot melangkah dari laptop pengembang menuju staging dan production, tim platform profesional memberlakukan standar berikut secara konsisten:

1. **Pisahkan liveness dan readiness [probe](../../../05-lampiran/glosarium.md#probe).** `/actuator/health/liveness` hanya memeriksa kesehatan proses JVM; jangan menautkannya ke PostgreSQL atau Kafka agar blip jaringan tidak memicu badai restart. Pakai `/actuator/health/readiness` untuk menghentikan trafik sementara saat dependency belum siap.
2. **Pin base image dan dependency.** Hindari tag `latest`; gunakan tag versi eksplisit (`eclipse-temurin:25-jre-alpine`) dan kunci digest SHA-256 (`@sha256:...`) di pipeline rilis.
3. **Tuning JVM berbasis cgroup.** Java 25 mengaktifkan `-XX:+UseContainerSupport`. Injeksikan `-XX:MaxRAMPercentage=75.0` lewat `JAVA_TOOL_OPTIONS` alih-alih hardcode `-Xmx` agar sisa 25% tetap aman untuk metaspace, thread stack, dan direct buffer.
4. **Satu container, satu proses utama.** Pisahkan Spring Boot dari reverse proxy atau cron script agar scaling, log ke `stdout`/`stderr`, dan [graceful shutdown](../../../05-lampiran/glosarium.md#graceful-shutdown) mengikuti prinsip [12-factor app](../../../05-lampiran/glosarium.md#twelve-factor-app).
5. **Filesystem immutable.** Aktifkan `readOnlyRootFilesystem: true` di Kubernetes/OpenShift dan mount `emptyDir` khusus pada `/tmp` bila diperlukan.

> [!IMPORTANT]
> **Di production:** Jangan jalankan container JVM sebagai `root`, jangan simpan secret di `ENV`/`ARG` Dockerfile, dan pasang [health check](../../../05-lampiran/glosarium.md#health-check) pada `/actuator/health/liveness` menggunakan Spring Boot Actuator asli. Suntikkan kredensial database, signing key, serta token integrasi saat runtime melalui mekanisme [secret management](../../../05-lampiran/glosarium.md#secret-management) (Kubernetes Secret terenkripsi, HashiCorp Vault, atau Cloud Secrets Manager).

> [!CAUTION]
> **Keamanan:** Setiap nilai yang dikirim lewat `ARG` selama `docker build` dapat tetap terlihat pada metadata riwayat image melalui perintah `docker history --no-trunc`. Jangan pernah meneruskan password database, private key, atau personal access token sebagai `ARG` maupun `ENV` di `Dockerfile`; gunakan BuildKit secret mount (`RUN --mount=type=secret,id=...`) jika memang diperlukan kredensial sementara saat tahap build (misalnya mengambil artefak dari private Maven repository).

## Kesalahan umum (anti-pattern)

### 1. Memakai image JDK penuh di stage runtime

```dockerfile
# File: Dockerfile (salah — contoh ilustrasi)
FROM eclipse-temurin:25-jdk
WORKDIR /app
COPY target/bank-docker-0.1.0-SNAPSHOT.jar app.jar
ENTRYPOINT ["java", "-jar", "app.jar"]
```

Akibatnya: image akhir membengkak lebih dari 200 MB di atas kebutuhan karena membawa compiler `javac`, header C, serta perkakas JDK yang tidak pernah dipakai saat aplikasi melayani trafik HTTP. Selain itu, permukaan serangan membesar jika penyerang memperoleh eksekusi perintah di dalam container.

```dockerfile
# File: kode/bank-docker/Dockerfile (benar — diringkas)
FROM eclipse-temurin:25-jdk-alpine AS builder
# ... compile dan extract layers ...

FROM eclipse-temurin:25-jre-alpine AS runner
WORKDIR /app
RUN addgroup -S appgroup && adduser -S appuser -G appgroup
# ... salin layer hasil ekstraksi ...
USER appuser
```

> [!WARNING]
> **Jebakan:** Menggunakan image `jdk` penuh di stage runtime menambah ukuran image > 200 MB tanpa manfaat dan memperluas attack surface dengan tools kompilasi yang tidak dibutuhkan di production.

### 2. Menyalin fat JAR tunggal tanpa pemisahan layer

```dockerfile
# File: Dockerfile (salah — contoh ilustrasi)
FROM eclipse-temurin:25-jre-alpine
WORKDIR /app
COPY target/bank-docker-0.1.0-SNAPSHOT.jar app.jar
ENTRYPOINT ["java", "-jar", "app.jar"]
```

Akibatnya: perubahan satu karakter di pesan validasi controller mengubah checksum seluruh fat JAR. Cache Docker langsung gugur, sehingga setiap build di CI mengemas ulang dan mengunggah ulang puluhan megabyte dependensi yang tidak berubah, memperlambat hotfix saat insiden.

```dockerfile
# File: kode/bank-docker/Dockerfile (benar — diringkas)
COPY --from=builder /workspace/extracted/dependencies/ ./
COPY --from=builder /workspace/extracted/spring-boot-loader/ ./
COPY --from=builder /workspace/extracted/snapshot-dependencies/ ./
COPY --from=builder /workspace/extracted/application/ ./
```

### 3. Menjalankan proses container sebagai `root`

```dockerfile
# File: Dockerfile (salah — contoh ilustrasi)
FROM eclipse-temurin:25-jre-alpine AS runner
WORKDIR /app
COPY --from=builder /workspace/extracted/application/ ./
# Tanpa instruksi USER -> otomatis berjalan sebagai root (UID 0)
ENTRYPOINT ["java", "org.springframework.boot.loader.launch.JarLauncher"]
```

Akibatnya: proses aplikasi berjalan dengan hak istimewa penuh di dalam container. Selain memperbesar risiko jika terjadi container escape, deployment langsung ditolak oleh Pod Security Standards (`restricted`) maupun kebijakan keamanan bank yang mewajibkan `runAsNonRoot`.

```dockerfile
# File: kode/bank-docker/Dockerfile (benar — diringkas)
RUN addgroup -S appgroup && adduser -S appuser -G appgroup
# ... salin layer ...
USER appuser
```

### 4. Memakai `ENTRYPOINT` bentuk shell sehingga `SIGTERM` tertelan

```dockerfile
# File: Dockerfile (salah — contoh ilustrasi)
ENTRYPOINT java -XX:MaxRAMPercentage=75.0 org.springframework.boot.loader.launch.JarLauncher
```

Akibatnya: Docker membungkus perintah di dalam `/bin/sh -c "..."`, sehingga shell yang menempati PID 1, bukan JVM. Saat pod dihentikan selama rolling update ([zero-downtime deployment](../../../05-lampiran/glosarium.md#zero-downtime-deployment)), sinyal `SIGTERM` sering tidak diteruskan ke Spring Boot, transaksi aktif terputus paksa oleh `SIGKILL`, dan nasabah menerima error HTTP 502.

```dockerfile
# File: kode/bank-docker/Dockerfile (benar — disederhanakan)
ENTRYPOINT ["java", "org.springframework.boot.loader.launch.JarLauncher"]
```

Untuk menambahkan flag JVM dinamis tanpa merusak exec form, gunakan environment variable `JAVA_TOOL_OPTIONS` di manifest deployment dibandingkan menyisipkan shell wrapper.

### 5. Mengabaikan `.dockerignore` sehingga build context membengkak dan membocorkan `.env`

```dockerfile
# File: Dockerfile (salah — contoh ilustrasi, tanpa .dockerignore)
FROM eclipse-temurin:25-jdk-alpine AS builder
WORKDIR /workspace
COPY . .
RUN ./mvnw -B -DskipTests package
```

Akibatnya: folder `target/`, `.git/`, dan file rahasia lokal `.env` dikirim ke daemon dan tersalin ke layer stage `builder`. Selain memperlambat build hingga beberapa kali lipat, file kredensial development tetap berada di dalam cache layer lokal maupun cache registry CI.

```text
# File: kode/bank-docker/.dockerignore (benar)
target/
.git/
.env
.env.*
*.log
.idea/
```

## Di dunia nyata

Di lingkungan perbankan seperti **Bank Kenari (PT Bank Kenari Nusantara)**, containerization bukan semata persoalan kenyamanan developer, melainkan prasyarat operasional untuk tata kelola perubahan dan audit regulator. Setiap layanan di sekeliling core banking — mulai dari `corebanking-app`, `payment-gateway`, hingga `notification-service` — harus dapat ditelusuri artefak binary-nya secara pasti ke satu commit Git tertentu. Image yang dibangun ulang secara deterministik dengan base image yang di-pin, bebas dari compiler di runtime, dan berukuran di bawah anggaran `350 MB` memudahkan tim keamanan melakukan pemindaian CVE berkala serta mempercepat proses pemulihan node ketika terjadi gangguan pusat data.

Pada fase M4 [Capstone Mini Core Banking](../../capstone-core-banking/README.md), pola dari modul ini menjadi fondasi sebelum kita menambahkan pipeline CI/CD bertanda tangan (modul 43), telemetri OpenTelemetry (modul 44), serta orkestrasi Helm di Kubernetes/OpenShift (modul 45). Di perbankan Indonesia, cluster production umumnya dijalankan di jaringan internal on-premise (seperti Red Hat OpenShift) yang menerapkan kebijakan keamanan sangat ketat secara default — termasuk mewajibkan UID non-root acak dan membatasi akses rootless — sehingga membiasakan diri menulis image non-root dan mendukung graceful shutdown sejak hari pertama menghindarkan tim dari penulisan ulang besar menjelang go-live.

Di sisi pengalaman developer, memadukan `compose.yaml` (untuk infrastruktur bersama seperti PostgreSQL, Apache Kafka, Keycloak, SeaweedFS, dan Mailpit) dengan Testcontainers (untuk integration test otomatis) memangkas waktu onboarding engineer baru dari hitungan hari menjadi kurang dari satu jam, sambil tetap menjaga isolasi antara simulasi lokal dan sistem production nyata.

## Latihan

Kerjakan 4 latihan mandiri berikut tanpa melihat folder `solusi/` terlebih dahulu. Masing-masing latihan dijalankan memakai Java single-file launcher (`& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea <NamaFile>.java`) dan mencerminkan kebijakan audit yang dipakai pada M4 Bank Kenari:

1. **[Dasar] Layered Dockerfile Auditor (`solusi/latihan-1`)**
   Buat program `LayeredDockerfileAuditor.java` dengan method `static boolean isCompliant(String dockerfile)` yang memeriksa keberadaan stage `AS builder`, stage `AS runner`, ekstraksi layer `-Djarmode=tools`, serta user non-root `USER appuser`. Uji dengan satu contoh Dockerfile patuh dan satu contoh Dockerfile JDK tunggal tanpa multi-stage.
   - *Kriteria selesai:* perintah `& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea LayeredDockerfileAuditor.java` lulus seluruh `assert` dan mencetak `LULUS: LayeredDockerfileAuditor` (bandingkan dengan [solusi/latihan-1/README.md](solusi/latihan-1/README.md)).

2. **[Menengah] Image Size Budget Guard (`solusi/latihan-2`)**
   Buat program `ImageSizeBudgetGuard.java` dengan method `static boolean withinBudgetMb(double actualSizeMb, double maxSizeMb)` untuk menegakkan anggaran ukuran image aplikasi utama `<= 350 MB` sekaligus menolak nilai tidak valid (`<= 0`). Uji batas `285.4` MB (lolos) dan `410.0` MB (ditolak).
   - *Kriteria selesai:* perintah `& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea ImageSizeBudgetGuard.java` lulus seluruh `assert` dan mencetak `LULUS: ImageSizeBudgetGuard` (bandingkan dengan [solusi/latihan-2/README.md](solusi/latihan-2/README.md)).

3. **[Menengah] `.dockerignore` Policy Check (`solusi/latihan-3`)**
   Buat program `DockerIgnorePolicyCheck.java` dengan method `static boolean isClean(String dockerignore)` yang mem-parsing baris per baris (mengabaikan spasi tepi) dan memastikan direktori `target/`, `.git/`, serta file `.env` semuanya masuk daftar pengecualian.
   - *Kriteria selesai:* perintah `& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea DockerIgnorePolicyCheck.java` lulus seluruh `assert` dan mencetak `LULUS: DockerIgnorePolicyCheck` (bandingkan dengan [solusi/latihan-3/README.md](solusi/latihan-3/README.md)).

4. **[Tantangan] Graceful Shutdown Simulator (`solusi/latihan-4`)**
   Buat program `GracefulShutdownSimulator.java` dengan method `static String drainAndStop(int activeRequests)` yang memodelkan perilaku `server.shutdown=graceful`: ketika sinyal `SIGTERM` datang, seluruh request aktif dituntaskan hingga `remaining == 0` sebelum mengembalikan status `"STOPPED"` (atau `"FORCED_KILL"` jika masih tersisa).
   - *Kriteria selesai:* perintah `& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea GracefulShutdownSimulator.java` lulus seluruh `assert` dan mencetak `LULUS: GracefulShutdownSimulator` (bandingkan dengan [solusi/latihan-4/README.md](solusi/latihan-4/README.md)).

## Ringkasan

- Multi-stage `Dockerfile` memisahkan JDK (build) dari JRE ramping `eclipse-temurin:25-jre-alpine` (runtime) agar image tetap `<= 350 MB`.
- Layered JAR (`-Djarmode=tools extract --layers`) membagi arsip ke `dependencies`, `spring-boot-loader`, `snapshot-dependencies`, dan `application` untuk efisiensi cache.
- Pada Spring Boot 4.x nyata, tambahkan `--launcher` bila memakai `org.springframework.boot.loader.launch.JarLauncher`, atau jalankan thin JAR default dengan `java -jar`.
- Cloud Native Buildpacks (`./mvnw spring-boot:build-image`) dan Jib menyediakan build tanpa `Dockerfile` dengan layering otomatis dan dukungan non-root.
- Pakai `USER appuser` (UID numerik di Kubernetes), `ENTRYPOINT` exec array untuk `PID 1`/`SIGTERM`, dan `server.shutdown=graceful`.
- `.dockerignore` mengecualikan `target/`, `.git/`, `.env`, `.env.*`, `*.log`, dan `.idea/` untuk menjaga build context dan mencegah kebocoran secret.
- Kombinasikan `spring-boot-docker-compose` dan Testcontainers `@ServiceConnection` untuk lokal, serta pisahkan lab audit offline `kode/bank-docker` dari runtime production.

## Referensi resmi

- [Spring Boot Reference — Efficient Container Images](https://docs.spring.io/spring-boot/reference/packaging/container-images/efficient-images.html)
- [Spring Boot Reference — Dockerfiles](https://docs.spring.io/spring-boot/reference/packaging/container-images/dockerfiles.html)
- [Spring Boot Reference — Cloud Native Buildpacks](https://docs.spring.io/spring-boot/reference/packaging/container-images/cloud-native-buildpacks.html)
- [Spring Boot Reference — Docker Compose Support](https://docs.spring.io/spring-boot/reference/features/docker-compose.html)
- [Spring Boot Reference — Development-time Services (Testcontainers)](https://docs.spring.io/spring-boot/reference/features/dev-services.html)
- [Spring Boot Reference — Graceful Shutdown](https://docs.spring.io/spring-boot/reference/web/graceful-shutdown.html)
- [Docker Docs — Building best practices](https://docs.docker.com/build/building/best-practices/)
- [Docker Docs — Multi-stage builds](https://docs.docker.com/build/building/multi-stage/)
- [Docker Docs — Docker Compose](https://docs.docker.com/compose/)
- [GoogleContainerTools — Jib Maven Plugin](https://github.com/GoogleContainerTools/jib/tree/master/jib-maven-plugin)
- [Paketo Buildpacks — Java Reference](https://paketo.io/docs/reference/java-reference/)
- [Testcontainers Documentation](https://testcontainers.com/)

## Checkpoint capstone

Terapkan pola dari modul ini pada **Milestone M4** di [Capstone Mini Core Banking](../../capstone-core-banking/README.md):

- [ ] Setiap aplikasi dibangun dengan `Dockerfile` multi-stage layered JAR (atau Buildpacks/Jib), berjalan sebagai user non-root, tanpa secret di layer image, dan ukuran image aplikasi utama `<= 350 MB`.
- [ ] File `.dockerignore` mengecualikan `target/`, `.git/`, `.env`, `.env.*`, `*.log`, dan konfigurasi IDE lokal.
- [ ] `m4-cloud-native/compose.yaml` mendukung `docker compose --profile corebanking up` lengkap dengan healthcheck untuk PostgreSQL, Kafka, Kafka Connect, Keycloak, SeaweedFS, Mailpit, dan simulator.
- [ ] `ENTRYPOINT` memakai exec array dan `server.shutdown=graceful` (beserta `spring.lifecycle.timeout-per-shutdown-phase`) terverifikasi bersama health group `/actuator/health/liveness` dan `/actuator/health/readiness` dari Spring Boot Actuator asli.

---

← [41 · Performance & Scalability](../../bagian-4-arsitektur/41-performance-dan-scalability/README.md) · [Bagian V](../README.md) · [Silabus](../../../SILABUS.md) · [43 · CI/CD & Supply Chain Security](../43-ci-cd-dan-supply-chain-security/README.md) →
