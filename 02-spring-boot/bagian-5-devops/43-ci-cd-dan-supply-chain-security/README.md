# Modul 43 — CI/CD & Supply Chain Security di Spring Boot

> **Track:** Spring Boot (Java) · **Bagian V:** DevOps & operasi · **Level:** Menengah-Lanjut · **Estimasi:** ±6 jam
>
> **Prasyarat:** [Modul 42 — Containerization & Local Development](../42-containerization-dan-local-development/README.md) · opsional akun GitHub dan Docker Desktop untuk mencoba workflow live di repository Anda sendiri

Pada modul sebelumnya, kita mengemas layanan core banking **Bank Kenari (PT Bank Kenari Nusantara)** ke dalam [container](../../../05-lampiran/glosarium.md#container) multi-stage yang ramping dan berjalan sebagai user non-root. Namun, [image](../../../05-lampiran/glosarium.md#image) lokal yang rapi belum menjamin kode di production telah melewati test otomatis, bebas kerentanan library kritis, tidak dimodifikasi di tengah distribusi, dan disetujui pihak berwenang.

Modul ini membahas [pipeline](../../../05-lampiran/glosarium.md#pipeline) [CI/CD](../../../05-lampiran/glosarium.md#ci-cd) GitHub Actions untuk Spring Boot 4 / Java 25 serta [supply chain security](../../../05-lampiran/glosarium.md#supply-chain-security) sampai deployment berbasis [digest](../../../05-lampiran/glosarium.md#digest) `@sha256:`. Project `kode/bank-cicd/` adalah **lab simulasi offline** yang mengevaluasi kebijakan gerbang rilis lewat `POST /api/v1/cicd/evaluate` tanpa token cloud, GHCR, atau instance Fulcio/Rekor live. Pemisahan ini memudahkan Anda memahami kontrak kebijakannya sebelum menghubungkannya ke runner GitHub Actions, Docker Engine, scanner CVE, Cosign, dan Kubernetes pada milestone capstone **M4**.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Merancang [pipeline](../../../05-lampiran/glosarium.md#pipeline) GitHub Actions untuk project Spring Boot berbasis [Maven](../../../05-lampiran/glosarium.md#maven) lengkap dengan pemisahan job, strategi matrix yang aman terhadap rate limit, dan [build cache](../../../05-lampiran/glosarium.md#build-cache) lokal.
2. Mengonfigurasi verifikasi kualitas otomatis dengan [Testcontainers](../../../05-lampiran/glosarium.md#testcontainers) pada runner Linux serta batas coverage [JaCoCo](../../../05-lampiran/glosarium.md#jacoco) minimal 80% untuk package `domain`.
3. Menerapkan pertahanan keamanan berlapis dengan menggabungkan CodeQL (analisis kode milik sendiri), Dependabot (pembaruan dependency otomatis), dan [OWASP](../../../05-lampiran/glosarium.md#owasp) Dependency-Check (`failBuildOnCVSS=7.0`) beserta aturan waiver bertanggal kedaluwarsa.
4. Membedakan peran [SBOM](../../../05-lampiran/glosarium.md#sbom) (CycloneDX/SPDX), signing image keyless berbasis [OIDC](../../../05-lampiran/glosarium.md#oidc) dengan Cosign (Fulcio dan Rekor), serta immutable [digest](../../../05-lampiran/glosarium.md#digest) `@sha256:` terhadap [tag](../../../05-lampiran/glosarium.md#tag) mutable seperti `:latest`.
5. Mengatur tata kelola rilis melalui pemisahan environment `staging` dan `production`, persetujuan manual (approval), autentikasi OIDC tanpa secret jangka panjang, serta [semantic versioning](../../../05-lampiran/glosarium.md#semantic-versioning) `vMAJOR.MINOR.PATCH`.
6. Menguji aturan gerbang supply chain menggunakan aplikasi simulasi Spring Boot di `kode/bank-cicd/` dan empat guard Java mandiri di `solusi/latihan-1/` hingga `solusi/latihan-4/`.

## Konsep

### Masalah yang diselesaikan

Tanpa CI/CD dan supply chain security, tim backend perbankan menghadapi lima kegagalan berulang:

1. **Ketidaksesuaian lingkungan build.** Developer bisa mem-build JAR dengan versi JDK berbeda, cache `~/.m2` lokal basi, atau melewati test lewat `-DskipTests`, sehingga artefak production tidak lagi dapat ditelusuri ke commit Git tertentu.
2. **Regresi logika domain.** Perubahan kecil pada perhitungan saldo tersedia, bunga, atau urutan lock bisa merusak jurnal double-entry. Review manusia saja mudah melewatkan cabang kondisi kritis tanpa gerbang test dan coverage otomatis di setiap [pull request](../../../05-lampiran/glosarium.md#pull-request).
3. **Kerentanan dependency transitif.** Aplikasi Spring Boot menarik puluhan library pihak ketiga; celah ber-skor CVSS tinggi atau kritis di dalamnya langsung menjadi risiko layanan Bank Kenari.
4. **Pergeseran atau pemalsuan artefak.** Tag mutable seperti `:latest` atau `:main` membuat container yang di-pull hari ini bisa berbeda dari image yang lolos uji QA. Tanpa [signature](../../../05-lampiran/glosarium.md#signature) kriptografis dan digest, tag versi pun secara teknis dapat ditimpa.
5. **Secret jangka panjang dan minimnya jejak audit.** Access key cloud permanen atau private key GPG memperbesar dampak kebocoran workflow. Tanpa SBOM dan attestation, pertanyaan auditor tentang asal artefak yang sedang berjalan harus dijawab secara manual.

Pipeline CI/CD beserta kontrol supply chain menjadikan setiap rilis melewati verifikasi otomatis yang dapat diulang dan meninggalkan bukti kriptografis sebelum menyentuh production.

### Arsitektur pipeline CI/CD berbasis GitHub Actions

Di GitHub Actions, **workflow** adalah berkas YAML di `.github/workflows/` yang dipicu event seperti `pull_request`, `push` ke `main`, `schedule`, atau tag `v*.*.*`. Workflow berisi **job** di runner terisolasi (`ubuntu-latest`) yang berjalan paralel secara default kecuali dirangkai dengan `needs`. Tiap job terdiri atas urutan **step**.

Untuk Bank Kenari, pemisahan job menjaga kecepatan sekaligus keamanan. Pada pull request, hanya kompilasi, test, dan JaCoCo yang dijalankan untuk umpan balik cepat. Build image OCI, pembuatan SBOM, push GHCR, dan signing Cosign hanya aktif setelah merge ke `main` atau push tag rilis, sehingga hak tulis registry tidak pernah terbuka bagi pull request sembarangan.

```mermaid
flowchart LR
    PR["Pull Request"] --> BUILD["Build + Test + JaCoCo >= 80%"]
    BUILD --> SAST["CodeQL + OWASP Check (CVSS < 7)"]
    SAST --> MERGE["Merge / Tag SemVer"]
    MERGE --> IMG["Build Image + Push GHCR"]
    IMG --> SBOM["Generate SBOM + Cosign Sign"]
    SBOM --> STG["Deploy Staging (OIDC)"]
    STG --> APR["Manual Approval"]
    APR --> PRD["Deploy Production (@sha256)"]
```

Tiga keputusan desain penting pada pipeline Maven Spring Boot:

- **Gunakan Maven Wrapper (`./mvnw -B`).** Flag `-B` (batch mode) menekan log progress interaktif. Karena `maven-wrapper.properties` mengunci versi Maven (`3.9.3` di `kode/bank-cicd`), runner CI dan mesin lokal memakai tool identik.
- **Aktifkan cache Maven (`cache: 'maven'`).** `actions/setup-java` menyimpan `~/.m2/repository` memakai hash `pom.xml` sebagai key. Trade-off-nya: perubahan kecil di `pom.xml` memicu invalidasi cache, dan dependency `-SNAPSHOT` bisa basi bila terlalu lama di-cache. GitHub mengisolasi cache agar pull request dari fork tidak dapat meracuni cache `main`.
- **Batasi `max-parallel` pada `matrix`.** Terlalu banyak job matrix paralel di runner tanpa cache lokal menembak Maven Central bersamaan dan memicu `HTTP 429 Too Many Requests`. Batasi `max-parallel` (misalnya 2–3), hangatkan cache lebih dulu, atau pakai repository proxy internal (Nexus/Artifactory).

### Build otomatis, Testcontainers, dan quality gate JaCoCo

Pada siklus hidup Maven, `./mvnw -B test` hanya menjalankan unit test Surefire, sedangkan `./mvnw -B verify` ikut mengeksekusi integration test Failsafe serta goal verifikasi kualitas seperti `jacoco:check` dan `dependency-check:check`. Berhenti di `test` membuat gerbang coverage tidak pernah berjalan.

Untuk [integration test](../../../05-lampiran/glosarium.md#integration-test) dengan PostgreSQL, Kafka, atau Keycloak nyata, [Testcontainers](../../../05-lampiran/glosarium.md#testcontainers) langsung berjalan di runner Linux `ubuntu-latest` karena Docker daemon sudah tersedia. Hindari menjalankan image Linux pada runner Windows standar GitHub Actions karena container Linux tidak berjalan native di sana. Gunakan `Clock` dan data terisolasi karena runner GitHub Actions memakai zona waktu UTC.

**[JaCoCo](../../../05-lampiran/glosarium.md#jacoco)** menginstrumentasi bytecode saat test (`prepare-agent`), menyusun laporan (`report`), dan memeriksa batas minimum (`check`). Bank Kenari mewajibkan **line coverage minimal 80% pada package `domain`**, bukan hanya total `BUNDLE`. Aturan `BUNDLE` mudah dimanipulasi oleh DTO, record konfigurasi, atau startup context yang ikut tercover sehingga logika bisnis inti (`domain`) bisa tetap di bawah 50%. Di sisi lain, target 100% hanya mendorong test artifisial atas getter/setter. Ingat pula bahwa coverage baris hanya membuktikan kode *dieksekusi*, bukan *diverifikasi* dengan assertion yang benar.

### Keamanan berlapis: CodeQL, Dependabot, dan OWASP Dependency-Check

Keamanan supply chain mencakup dua area terpisah: **kode milik sendiri** dan **dependency pihak ketiga**. Pipeline Bank Kenari memadukan tiga alat yang saling melengkapi:

- **CodeQL (SAST):** mengompilasi kode Java menjadi database semantik dan melacak aliran data untuk mendeteksi SQL injection, path traversal, SSRF, atau deserialisasi berbahaya. Temuan dikirim sebagai SARIF ke tab *Security* GitHub. Karena butuh kompilasi penuh, tim sering menjalankan query cepat di pull request dan pemindaian penuh di `main` serta jadwal mingguan.
- **Dependabot:** mode *version updates* (via `.github/dependabot.yml`) membuka PR pembaruan berkala untuk `pom.xml` dan GitHub Actions; mode *security updates* langsung mengusulkan upgrade saat GitHub Advisory Database mencatat kerentanan. Demi keamanan, workflow yang dipicu PR Dependabot menerima `GITHUB_TOKEN` read-only dan tidak dapat mengakses secret reguler repositori.
- **OWASP Dependency-Check:** memindai dependency langsung maupun transitif terhadap database NVD berdasarkan skor CVSS (0,0–10,0). Nilai default `<failBuildOnCVSS>` adalah **`11`**, sehingga build **tidak pernah gagal** bila parameter tersebut lupa diubah ke `7.0`.

Saat memblokir CVSS >= 7,0 (High/Critical), kelola dua hal sejak awal. Pertama, **waiver dan false positive** harus disimpan di file suppression XML dalam Git, direview tim keamanan, mencantumkan nomor tiket, justifikasi teknis, dan tanggal kedaluwarsa (`until`) agar tidak menjadi pengecualian permanen. Kedua, unduhan NVD tanpa API key rentan terkena rate limit; gunakan NVD API key di secret CI, cache basis data lokal, atau kombinasikan dengan scanner cepat seperti Trivy pada image container.

### Supply chain security: SBOM, GHCR, Cosign keyless OIDC, dan SLSA

Kode bersih belum cukup bila artefak bisa berubah antara build dan deploy. Empat komponen berikut menjaga integritas distribusi:

- **[SBOM](../../../05-lampiran/glosarium.md#sbom) (CycloneDX/SPDX):** inventaris terstruktur berisi seluruh library, versi, dan lisensi. `cyclonedx-maven-plugin` mencatat dependency Java dari `pom.xml`, sedangkan alat seperti Syft ikut mencatat paket OS di base image (misalnya `openssl`, `glibc`). Arsip SBOM per rilis mempercepat pelacakan dampak saat muncul kerentanan global seperti Log4Shell.
- **GHCR & immutable [digest](../../../05-lampiran/glosarium.md#digest):** GitHub Container Registry (`ghcr.io`) terintegrasi dengan `GITHUB_TOKEN` berizin `packages: write` tanpa PAT pribadi. Setelah push, referensikan image lewat `@sha256:<64-hex>` alih-alih tag `:latest` atau `:v2.1.0`, karena digest mengikat sidik jari seluruh layer dan metadata secara permanen.
- **Cosign keyless signing ([OIDC](../../../05-lampiran/glosarium.md#oidc)):** Cosign menghapus kebutuhan menyimpan private key jangka panjang. Runner meminta OIDC token berumur pendek (`id-token: write`), membuat ephemeral keypair, menukarkan token ke **Fulcio** untuk sertifikat berumur ±10 menit, menandatangani digest di GHCR, lalu mencatat bukti tanda tangan ke transparency log **Rekor** yang append-only sebelum menghancurkan private key.

```mermaid
sequenceDiagram
    participant GHA as GitHub Actions (id-token: write)
    participant GHCR as GHCR Registry
    participant FUL as Fulcio (CA)
    participant REK as Rekor (Transparency Log)
    participant K8S as Verifier / Kubernetes

    GHA->>GHCR: Push image dan dapatkan digest @sha256
    GHA->>FUL: Kirim OIDC token dan ephemeral public key
    FUL-->>GHA: Terbitkan sertifikat berumur pendek
    GHA->>REK: Catat hash signature dan sertifikat
    GHA->>GHCR: Simpan signature untuk @sha256
    K8S->>GHCR: Ambil image dan signature @sha256
    K8S->>REK: Verifikasi keberadaan log dan identitas issuer
```

Saat verifikasi (di pipeline deploy atau admission controller Kubernetes), selalu pin `--certificate-identity` (URI workflow persis) dan `--certificate-oidc-issuer` (`https://token.actions.githubusercontent.com`). Tanpa pinning itu, signature Fulcio dari repository GitHub *milik pihak lain* tetap terlihat valid. Untuk lingkungan teregulasi yang menolak log publik Rekor, organisasi dapat memakai instance Fulcio/Rekor privat atau penandatanganan KMS/HSM internal sebagai trade-off antara kemudahan operasional dan kedaulatan audit.

- **SLSA provenance:** melengkapi signature dengan bukti *asal build* (commit, workflow, dan builder). Bila Cosign menjawab siapa penanda tangannya, provenance SLSA memastikan image tidak di-build manual dari laptop.

### Environment, approval, SemVer, dan release governance

GitHub **Environments** memisahkan aturan `staging` (deploy otomatis saat merge ke `main`) dan `production` (terproteksi):

- **Required reviewers:** menahan deploy production sampai approver selain penulis kode memberi persetujuan (selaras dengan maker-checker).
- **Deployment tags:** membatasi target `production` hanya pada tag rilis `v*.*.*`.
- **Wait timer (opsional):** memberi jeda pembatalan darurat sebelum rollout.
- **[Secret management](../../../05-lampiran/glosarium.md#secret-management) berbasis OIDC:** menukarkan token OIDC satu job ke cloud IAM (misalnya AWS IAM Role dengan trust policy `environment:production`) tanpa access key statis.

Untuk penomoran rilis, gunakan **[semantic versioning](../../../05-lampiran/glosarium.md#semantic-versioning) 2.0.0** berprefiks `v` (`vMAJOR.MINOR.PATCH`): naikkan MAJOR untuk breaking change kontrak API, MINOR untuk fitur baru kompatibel ke belakang, dan PATCH untuk perbaikan bug/hotfix. Versi yang sudah dirilis bersifat immutable dan tidak memakai leading zero (`v2.1.0`, bukan `v02.01.00`). Sufiks pre-release (`v2.1.0-rc.1`) berprioritas lebih rendah daripada versi finalnya. Saat [rolling update](../../../05-lampiran/glosarium.md#rolling-update) menuju [zero-downtime deployment](../../../05-lampiran/glosarium.md#zero-downtime-deployment), Kubernetes selalu menarik digest `@sha256:...` milik tag rilis tersebut.

### Batasan lab offline dibanding infrastruktur production

Agar tidak ada kebingungan saat mempelajari kode di folder `kode/bank-cicd/`, tabel berikut merangkum perbedaan tegas antara simulasi offline di modul ini dan infrastruktur production sesungguhnya:

| Komponen | Di lab offline (`kode/bank-cicd/`) | Di infrastruktur production nyata |
|---|---|---|
| Evaluasi quality gate | Endpoint REST `POST /api/v1/cicd/evaluate` menerima JSON metrik dan mengembalikan `passed` + `reasons` | Gabungan exit code Maven (`jacoco:check`, `dependency-check:check`), GitHub branch protection rules, dan admission controller Kubernetes |
| Coverage JaCoCo | Nilai `double domainCoveragePct` dikirim di payload HTTP | Plugin `jacoco-maven-plugin` menginstrumentasi bytecode JVM saat `mvn verify` dan menggagalkan build bila rasio baris < `0.80` |
| Pemindaian CVE & waiver | Boolean `hasDocumentedWaiver` dan `maxCvssScore` dikirim di JSON | OWASP Dependency-Check / Trivy memindai artefak terhadap NVD + file XML suppression ber-expiry date (`until`) yang direview tim keamanan |
| SBOM & image signing | Boolean `hasSbom`, `cosignSigned`, dan pengecekan substring `@sha256:` | CycloneDX / Syft menghasilkan berkas JSON SBOM; Cosign menandatangani digest di GHCR melalui OIDC, Fulcio, dan Rekor |
| Environment & approval | Dibahas lewat guard SemVer (`solusi/latihan-4`) dan blueprint YAML | GitHub Environments (`staging`, `production`), required reviewers, trust federation OIDC ke cloud IAM/EKS |

## Praktik

Pada bagian ini kita menelusuri seluruh file yang ada di `kode/bank-cicd/` satu per satu, memahami setiap keputusan implementasi dan celah yang masih perlu diperketat untuk production, lalu membandingkannya dengan contoh workflow GitHub Actions referensi.

### Langkah 1 · Memeriksa struktur project dan dependency

Project lab modul ini berada di `kode/bank-cicd/` dengan susunan file yang ringkas:

```text
kode/
├── README.md
├── uji.ps1
└── bank-cicd/
    ├── mvnw / mvnw.cmd
    ├── pom.xml
    ├── .mvn/wrapper/maven-wrapper.properties
    └── src/
        ├── main/java/com/example/belajar/cicd/
        │   ├── BankCicdApplication.java
        │   └── SupplyChainGateController.java
        └── test/java/com/example/belajar/cicd/
            └── BankCicdApplicationTests.java
```

Mari kita lihat `pom.xml` aktual di project `bank-cicd`:

```xml
<!-- File: kode/bank-cicd/pom.xml -->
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
    <artifactId>bank-cicd</artifactId>
    <version>0.1.0-SNAPSHOT</version>
    <name>bank-cicd</name>
    <description>CI/CD &amp; Supply Chain Security untuk Bank Kenari</description>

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

Perhatikan beberapa hal penting pada file ini. Pertama, baseline yang dipakai adalah Spring Boot `4.2.0` dan Java `25`, dengan starter modular Spring Boot 4 (`spring-boot-starter-webmvc` dan `spring-boot-starter-webmvc-test`). Kedua, seluruh versi transitive dependency dikelola secara terpusat oleh `spring-boot-starter-parent` tanpa range terbuka atau wildcard, sehingga build dapat diulang. Ketiga, `spring-boot-starter-validation` sudah tercantum sebagai dependency, tetapi pada controller lab saat ini aturan validasi masih ditulis secara manual agar alur evaluasi kebijakan mudah dibaca; di aplikasi production, Anda dapat menambahkan Jakarta Bean Validation (`@Valid`, `@NotBlank`, `@DecimalMin`, `@DecimalMax`) sebagai lapisan pemeriksaan bentuk input sebelum evaluasi kebijakan berjalan. Keempat, `pom.xml` lab ini sengaja belum memasang plugin `jacoco-maven-plugin`, `dependency-check-maven`, maupun `cyclonedx-maven-plugin` agar test offline berjalan cepat tanpa mengunduh database NVD dari internet.

### Langkah 2 · Memahami entrypoint dan kontrak policy gate

Entrypoint aplikasi berada di `BankCicdApplication.java`:

```java
// File: kode/bank-cicd/src/main/java/com/example/belajar/cicd/BankCicdApplication.java
package com.example.belajar.cicd;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class BankCicdApplication {
    public static void main(String[] args) {
        SpringApplication.run(BankCicdApplication.class, args);
    }
}
```

Seluruh logika simulasi gerbang rilis berada di `SupplyChainGateController.java`:

```java
// File: kode/bank-cicd/src/main/java/com/example/belajar/cicd/SupplyChainGateController.java
package com.example.belajar.cicd;

import java.util.ArrayList;
import java.util.List;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/cicd")
public class SupplyChainGateController {
    public record GateRequest(
            double domainCoveragePct,
            double maxCvssScore,
            boolean hasDocumentedWaiver,
            boolean hasSbom,
            boolean cosignSigned,
            String imageRef
    ) {}

    public record GateResponse(boolean passed, List<String> reasons) {}

    @PostMapping("/evaluate")
    public GateResponse evaluate(@RequestBody GateRequest req) {
        List<String> reasons = new ArrayList<>();
        if (req.domainCoveragePct() < 80.0) {
            reasons.add("Coverage package domain di bawah 80%");
        }
        if (req.maxCvssScore() >= 7.0 && !req.hasDocumentedWaiver()) {
            reasons.add("Ditemukan CVE CVSS >= 7.0 tanpa waiver terdokumentasi");
        }
        if (!req.hasSbom()) {
            reasons.add("SBOM belum dibuat");
        }
        if (!req.cosignSigned()) {
            reasons.add("Image belum ditandatangani dengan cosign");
        }
        if (req.imageRef() == null || !req.imageRef().contains("@sha256:")) {
            reasons.add("Image wajib memakai digest @sha256:");
        }
        return new GateResponse(reasons.isEmpty(), reasons);
    }
}
```

Desain evaluasi pada method `evaluate` memakai pola **akumulasi pelanggaran** (`List<String> reasons`), bukan langsung berhenti (*fail-fast*) pada aturan pertama yang dilanggar. Pendekatan ini jauh lebih ramah untuk developer di CI/CD: ketika sebuah pull request sekaligus gagal di coverage, CVE, dan format digest, satu kali eksekusi langsung menampilkan seluruh alasan penolakan sehingga tim tidak perlu mengulang siklus push–tunggu CI lima kali hanya untuk mengetahui masalah berikutnya.

Perhatikan juga batas-batas validasi yang sengaja disederhanakan pada lab offline ini:

- **`domainCoveragePct() < 80.0`**: untuk nilai normal seperti `79.9`, aturan menolak dengan benar. Namun pada tipe `double` IEEE 754, apabila nilai `NaN` entah bagaimana masuk di kode pemanggil Java, ekspresi `Double.NaN < 80.0` bernilai `false` dan diam-diam lolos. (Kita bahas perbaikannya di bagian Kesalahan umum.)
- **`maxCvssScore() >= 7.0 && !hasDocumentedWaiver()`**: mencerminkan aturan OWASP Dependency-Check `<failBuildOnCVSS>7.0</failBuildOnCVSS>`. Pada lab ini waiver disederhanakan sebagai boolean tanpa nomor tiket maupun pengecekan tanggal kedaluwarsa (`LocalDate`/`Instant` melalui `Clock`).
- **`imageRef().contains("@sha256:")`**: cukup untuk membedakan `ghcr.io/kenari/corebanking:latest` dari `ghcr.io/kenari/corebanking@sha256:abc123` di test lab, tetapi di production Anda harus memvalidasi pola digest lengkap tepat 64 karakter heksadesimal lowercase (`^.+@sha256:[0-9a-f]{64}$`) dan memastikan tidak ada tag atau spasi liar.
- **HTTP status `200 OK` untuk `passed: false`**: endpoint simulasi ini berfungsi sebagai evaluator kebijakan (policy decision point) yang selalu mengembalikan keputusan JSON `{ "passed": ..., "reasons": [...] }`. Jika endpoint seperti ini dipanggil dari script CI, script pemanggil wajib memeriksa field `passed == true` dan keluar dengan exit code non-zero saat `false` — jangan hanya memeriksa kode status HTTP `200`.

### Langkah 3 · Memverifikasi kebijakan dengan MockMvc integration test

File pengujian `BankCicdApplicationTests.java` memastikan kedua jalur utama — payload yang memenuhi semua syarat dan payload yang melanggar seluruh lima syarat — berperilaku sesuai kontrak:

```java
// File: kode/bank-cicd/src/test/java/com/example/belajar/cicd/BankCicdApplicationTests.java
package com.example.belajar.cicd;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class BankCicdApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void gerbangSupplyChainMeluluskanDanMenolakSesuaiKebijakan() throws Exception {
        mockMvc.perform(post("/api/v1/cicd/evaluate")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "domainCoveragePct": 85.0,
                                  "maxCvssScore": 4.3,
                                  "hasDocumentedWaiver": false,
                                  "hasSbom": true,
                                  "cosignSigned": true,
                                  "imageRef": "ghcr.io/kenari/corebanking@sha256:abc123"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.passed").value(true));

        mockMvc.perform(post("/api/v1/cicd/evaluate")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "domainCoveragePct": 72.0,
                                  "maxCvssScore": 8.1,
                                  "hasDocumentedWaiver": false,
                                  "hasSbom": false,
                                  "cosignSigned": false,
                                  "imageRef": "ghcr.io/kenari/corebanking:latest"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.passed").value(false))
                .andExpect(jsonPath("$.reasons.length()").value(5));
    }
}
```

Perhatikan package `@AutoConfigureMockMvc` pada Spring Boot 4.2: berada di `org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc`, bukan lagi `org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc` seperti di Spring Boot 3.x. Penggunaan Java text block (`"""..."""`) membuat payload JSON pengujian mudah dibaca dan bebas escape backslash yang rawan salah ketik.

### Langkah 4 · Menyelaraskan lab lokal dengan blueprint GitHub Actions production

Ketika kebijakan di `SupplyChainGateController` dipindahkan ke pipeline GitHub Actions sesungguhnya untuk Bank Kenari, konfigurasinya terbagi ke dalam tiga bagian utama: plugin verifikasi di `pom.xml`, workflow CI/release di `.github/workflows/`, dan file konfigurasi Dependabot. Potongan berikut adalah **ilustrasi konfigurasi production** (bukan file aktif yang dijalankan di lab offline `kode/`):

```xml
<!-- Ilustrasi konfigurasi production untuk pom.xml (tidak terpasang di kode/bank-cicd) -->
<plugin>
    <groupId>org.jacoco</groupId>
    <artifactId>jacoco-maven-plugin</artifactId>
    <version>0.8.12</version>
    <executions>
        <execution>
            <goals><goal>prepare-agent</goal></goals>
        </execution>
        <execution>
            <id>check-domain</id>
            <goals><goal>check</goal></goals>
            <configuration>
                <rules>
                    <rule>
                        <element>PACKAGE</element>
                        <includes>
                            <include>com.example.corebanking.*.domain</include>
                        </includes>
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
```

Konfigurasi di atas membatasi pemeriksaan `jacoco:check` pada package `domain` sehingga DTO atau kelas infrastruktur tidak mengaburkan tingkat pengujian aturan bisnis inti. Untuk OWASP Dependency-Check dan CycloneDX SBOM, tim menambahkan plugin `org.owasp:dependency-check-maven` dengan `<failBuildOnCVSS>7.0</failBuildOnCVSS>` (menggantikan default `11`) serta `org.cyclonedx:cyclonedx-maven-plugin` (`makeAggregateBom`).

Selanjutnya, potongan YAML berikut mengilustrasikan alur kerja GitHub Actions yang menggabungkan `cache: 'maven'`, izin minimum `permissions`, penandatanganan keyless Cosign berbasis digest, dan gerbang persetujuan environment `production`. Sebelum memakainya di repository nyata, selalu pin setiap action (`uses:`) ke commit SHA penuh dan sesuaikan nama versi patch terbaru:

```yaml
# Ilustrasi konfigurasi production: .github/workflows/ci-release.yml (bukan file aktif di repo lab)
name: CI & Supply Chain Release
on:
  pull_request:
    branches: [main]
  push:
    branches: [main]
    tags: ["v*.*.*"]

permissions:
  contents: read

jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: "25"
          cache: maven
      - name: Build, test, JaCoCo check, and SBOM
        run: ./mvnw -B verify

  build-and-sign:
    needs: verify
    if: github.event_name == 'push'
    runs-on: ubuntu-latest
    permissions:
      contents: read
      packages: write
      id-token: write
    outputs:
      image_ref: ${{ steps.push.outputs.image_ref }}
    steps:
      - uses: actions/checkout@v4
      - name: Build & push image lalu sign digest dengan cosign
        id: push
        run: |
          echo "Push ke ghcr.io, tangkap digest @sha256:..., lalu jalankan:"
          echo "cosign sign --yes ghcr.io/<org>/corebanking@sha256:<digest>"

  deploy-production:
    needs: build-and-sign
    if: startsWith(github.ref, 'refs/tags/v')
    runs-on: ubuntu-latest
    environment: production
    permissions:
      contents: read
      id-token: write
    steps:
      - name: Deploy immutable digest via OIDC
        run: echo "Deploy ${{ needs.build-and-sign.outputs.image_ref }} ke EKS/Kubernetes"
```

Perhatikan tiga detail keamanan pada blueprint di atas:
1. Blok `permissions` di root dikunci ke `contents: read`; izin `packages: write` dan `id-token: write` hanya diberikan ke job yang benar-benar membutuhkannya (*least privilege*).
2. Job `build-and-sign` tidak pernah berjalan pada event `pull_request` (`if: github.event_name == 'push'`).
3. Job `deploy-production` hanya berjalan untuk tag rilis `v*.*.*`, melewati manual approval di GitHub Environment `production`, dan meneruskan `image_ref` ber-digest `@sha256:` dari output job build sehingga image tidak pernah di-build ulang.

### Langkah 5 · Menjalankan dan menguji

Jalankan skrip pengujian otomatis `kode/uji.ps1` serta keempat latihan di `solusi/` menggunakan PowerShell dari folder modul `43-ci-cd-dan-supply-chain-security`:

```powershell
# Jalankan skrip pengujian otomatis dari root modul 43
pwsh -NoProfile -File .\kode\uji.ps1

# Jalankan seluruh file solusi latihan menggunakan single-file launcher Java 25
$java = Join-Path $env:JAVA_HOME "bin\java.exe"
& $java -ea .\solusi\latihan-1\JacocoCoverageGate.java
& $java -ea .\solusi\latihan-2\OwaspCveThresholdCheck.java
& $java -ea .\solusi\latihan-3\CosignSbomVerifier.java
& $java -ea .\solusi\latihan-4\SemVerReleaseGuard.java
```

Hasil yang diharapkan (baris peringatan `sun.misc.Unsafe` dari Jansi/Guava dan dynamic Mockito agent merupakan peringatan runtime JDK 25 yang tidak menggagalkan test):

```text
 :: Spring Boot ::                (v4.2.0)
...
Started BankCicdApplicationTests in 4.089 seconds
LULUS bank-cicd
LULUS: JacocoCoverageGate
LULUS: OwaspCveThresholdCheck
LULUS: CosignSbomVerifier
LULUS: SemVerReleaseGuard
```

Untuk mencoba endpoint HTTP `POST /api/v1/cicd/evaluate` secara interaktif, jalankan aplikasi dari folder `kode/bank-cicd/` di satu terminal PowerShell:

```powershell
Push-Location .\kode\bank-cicd
.\mvnw.cmd spring-boot:run
```

Lalu kirim dua request contoh dari terminal PowerShell kedua:

```powershell
$okBody = @{
    domainCoveragePct   = 85.0
    maxCvssScore        = 4.3
    hasDocumentedWaiver = $false
    hasSbom             = $true
    cosignSigned        = $true
    imageRef            = "ghcr.io/kenari/corebanking@sha256:abc123"
} | ConvertTo-Json

Invoke-RestMethod -Method Post -Uri "http://localhost:8080/api/v1/cicd/evaluate" `
    -ContentType "application/json" -Body $okBody
```

Keluaran yang diharapkan:

```text
passed reasons
------ -------
  True {}
```

Jika Anda mengganti `imageRef` menjadi `ghcr.io/kenari/corebanking:latest` dan menurunkan `domainCoveragePct` menjadi `72.0`, respons mengembalikan `passed: False` beserta daftar alasan penolakan yang relevan. Hentikan aplikasi dengan `Ctrl+C` dan kembalikan direktori terminal dengan `Pop-Location`.

## Konvensi & best practice production

Tim engineering yang mengelola pipeline perbankan dan layanan finansial umumnya menegakkan konvensi berikut:

1. **Prinsip *least privilege* pada token CI.** Setel `permissions: {}` atau `permissions: { contents: read }` di level atas setiap workflow GitHub Actions. Buka izin tambahan (`packages: write`, `id-token: write`, `security-events: write`) hanya di job spesifik yang membutuhkannya. Dengan begitu, bug atau kompromi di job unit test tidak bisa memodifikasi package di GHCR.
2. **Pinning versi secara ketat di seluruh rantai build.** Kunci versi Java, Maven Wrapper, plugin Maven, base image container (sebaiknya dengan digest `@sha256:`), serta action pihak ketiga di GitHub Actions. Di lingkungan keamanan ketat, gunakan **commit SHA penuh 40 karakter** untuk `uses:` daripada tag `@v4` karena tag Git pada repository pihak ketiga dapat dipindahkan jika akun pemiliknya dibobol. Anda dapat memakai Dependabot untuk memperbarui SHA tersebut secara otomatis lewat pull request yang direview.
3. **Build once, promote many.** Image container yang diuji di `staging` wajib berupa digest `@sha256:...` yang **persis sama** dengan image yang dipromosikan ke `production`. Jangan pernah menjalankan `./mvnw package` atau `docker build` ulang khusus saat rilis production, karena perubahan kecil pada base image atau dependency transitif bisa membuat hasil build kedua berbeda dari artefak yang sudah lolos uji.
4. **Pisahkan umpan balik cepat dari pemindaian berat.** Jalankan compile, unit test, dan JaCoCo di setiap pull request. Jadwalkan pemindaian CVE mendalam secara harian (`cron`) juga, walaupun tidak ada commit baru — karena kerentanan zero-day pada library lama bisa diumumkan kapan saja di NVD atau GitHub Advisory Database sementara kode Anda diam tidak berubah.
5. **Kelola pengecualian keamanan sebagai kode yang diaudit.** Setiap suppression CVE harus berada di file XML di dalam Git, melalui pull request yang mendapat persetujuan tim keamanan, mencantumkan ID tiket, penjelasan dampak/mitigasi, dan tanggal kedaluwarsa (`until`) yang pendek (misalnya 14–30 hari).
6. **Gunakan OIDC dibanding secret statis.** Jangan menyimpan password registry, long-lived AWS access key, atau private signing key di GitHub Secrets jika platform tujuan sudah mendukung federasi OIDC. Token OIDC berlaku singkat, hanya sah untuk satu job, dan terikat pada klaim `sub` (repository, branch, atau environment).

> [!IMPORTANT]
> **Di production:** Tetapkan `failBuildOnCVSS=7` pada OWASP Dependency-Check di CI dan catat setiap waiver CVE sementara beserta tanggal kedaluwarsanya di file suppression terverifikasi. Selain itu, wajibkan deployment production memakai digest `@sha256:` yang sudah diverifikasi `cosign` dengan identitas workflow serta issuer OIDC yang di-pin secara eksplisit.

## Kesalahan umum (anti-pattern)

Berikut lima kesalahan nyata yang sering muncul saat tim pertama kali membangun quality gate dan policy evaluator CI/CD di ekosistem Java/Spring Boot.

### 1. Membiarkan ambang CVSS default atau waiver tanpa batas waktu

Pada `pom.xml`, membiarkan `<failBuildOnCVSS>` tidak diisi berarti memakai default `11`, sehingga build tidak pernah gagal. Kesalahan serupa terjadi di kode policy gate ketika waiver diterima selamanya tanpa memeriksa masa berlakunya:

```java
// Salah: waiver boolean permanen dan ambang CVSS terlalu longgar (tidak memeriksa kedaluwarsa)
public boolean allowsDependency(double maxCvssScore, boolean hasWaiver) {
    if (maxCvssScore >= 11.0) { // tidak pernah tercapai karena skor CVSS maksimal 10.0
        return false;
    }
    return maxCvssScore < 7.0 || hasWaiver;
}
```

Akibatnya: dependency dengan CVE High atau Critical (misalnya skor `9.8`) tetap lolos ke production, dan waiver darurat yang dibuat enam bulan lalu tetap membungkam peringatan walaupun patch resminya sudah lama tersedia.

```java
// Benar: ambang eksplisit >= 7.0 dan waiver wajib aktif (belum kedaluwarsa) melalui Clock
import java.time.Clock;
import java.time.LocalDate;

public boolean allowsDependency(double maxCvssScore, LocalDate waiverExpiresOn, Clock clock) {
    if (Double.isNaN(maxCvssScore) || maxCvssScore < 0.0 || maxCvssScore > 10.0) {
        return false; // fail-closed bila data scanner rusak
    }
    if (maxCvssScore < 7.0) {
        return true;
    }
    LocalDate today = LocalDate.now(clock);
    return waiverExpiresOn != null && !waiverExpiresOn.isBefore(today);
}
```

### 2. Mengizinkan tag image mutable atau pengecekan `@sha256:` terlalu longgar

```java
// Salah: menerima :latest atau string "@sha256:" tidak lengkap
public boolean isImmutableRef(String imageRef) {
    return imageRef != null && (imageRef.contains("@sha256:") || imageRef.endsWith(":latest"));
}
```

Akibatnya: deployment `:latest` bisa menarik image berbeda di dua node Kubernetes yang sama (configuration drift), dan pengecekan substring `contains("@sha256:")` semata bisa diloloskan oleh input tidak valid seperti `ghcr.io/kenari/corebanking@sha256:abc`.

```java
// Benar: wajibkan digest SHA-256 tepat 64 karakter heksadesimal lowercase
import java.util.regex.Pattern;

private static final Pattern DIGEST_REF = Pattern.compile("^[a-z0-9./:_-]+@sha256:[0-9a-f]{64}$");

public boolean isImmutableRef(String imageRef) {
    return imageRef != null && DIGEST_REF.matcher(imageRef).matches();
}
```

### 3. Jebakan perbandingan `double` terhadap `NaN` pada gerbang coverage

```java
// Salah: Double.NaN < 80.0 bernilai false sehingga lolos gerbang!
public boolean passesDomainCoverage(double domainCoveragePct) {
    return !(domainCoveragePct < 80.0);
}
```

Akibatnya: jika parser laporan JaCoCo gagal membaca XML (misalnya paket `domain` kosong atau salah nama) dan mengirim nilai `NaN`, kondisi penolakan `< 80.0` tidak terpenuhi sehingga kualitas build tampak lulus padahal coverage tidak pernah terukur.

```java
// Benar: terapkan fail-closed dengan memeriksa Double.isFinite dan rentang 0..100
public boolean passesDomainCoverage(double domainCoveragePct) {
    return Double.isFinite(domainCoveragePct)
            && domainCoveragePct >= 80.0
            && domainCoveragePct <= 100.0;
}
```

### 4. Mempercayai status "cosign signed" tanpa mem-pin identity dan issuer OIDC

```java
// Salah: hanya memeriksa boolean bahwa image punya signature dari siapa pun
public boolean isTrustedSignature(boolean cosignSigned) {
    return cosignSigned;
}
```

Akibatnya: penyerang yang mengunggah image ke registry memakai repository pribadinya sendiri dan menandatanganinya dengan Cosign keyless tetap menghasilkan signature Fulcio/Rekor yang sah secara kriptografis, sehingga image asing berpotensi lolos verifikasi apabila verifier tidak mengunci repository dan issuer asal.

```java
// Benar: wajib cocokkan OIDC issuer dan workflow identity resmi Bank Kenari
private static final String GITHUB_ISSUER = "https://token.actions.githubusercontent.com";
private static final String ALLOWED_IDENTITY =
        "https://github.com/kenari-org/corebanking/.github/workflows/ci-release.yml@refs/tags/";

public boolean isTrustedSignature(boolean cosignSigned, String oidcIssuer, String certIdentity) {
    return cosignSigned
            && GITHUB_ISSUER.equals(oidcIssuer)
            && certIdentity != null
            && certIdentity.startsWith(ALLOWED_IDENTITY);
}
```

### 5. Menjalankan matrix paralel agresif tanpa cache Maven atau memicu `pull_request_target` dengan secret

Saat menambahkan beberapa job matrix Java sekaligus, godaan umum adalah menyetel `max-parallel` tinggi agar seluruh build selesai lebih cepat. Masalahnya juga diperparah bila tim menggunakan trigger `pull_request_target` untuk menjalankan kode PR dari fork sambil membuka secret repository.

```java
// Salah: tidak ada batas paralelisme aman dan mengizinkan secret pada PR dari fork
public boolean canRunWorkflow(String triggerEvent, boolean fromFork, int maxParallel) {
    return maxParallel > 0;
}
```

Akibatnya: puluhan runner CI tanpa cache `~/.m2` mengunduh dependency Maven Central bersamaan dan terkena `HTTP 429 Too Many Requests`, sehingga pipeline flaky dan memakan waktu retry berulang. Lebih berbahaya lagi, `pull_request_target` yang mengeksekusi kode tidak tepercaya dari fork dengan secret aktif membuka celah eksfiltrasi token dan secret production.

```java
// Benar: batasi paralelisme tanpa cache dan tolak secret pada event pull request dari fork
public boolean canRunWithSecrets(String triggerEvent, boolean fromFork, int maxParallel, boolean hasMavenCache) {
    boolean safeParallel = hasMavenCache ? maxParallel <= 6 : maxParallel <= 2;
    boolean safeTrigger = !"pull_request_target".equals(triggerEvent) && !fromFork;
    return safeParallel && safeTrigger;
}
```

> [!WARNING]
> **Jebakan:** Menggunakan `max-parallel` terlalu tinggi pada runner CI Maven tanpa cache lokal berisiko memicu `HTTP 429 Too Many Requests` dari Maven Central saat mengunduh artefak secara bersamaan. Selain itu, hindari memakai trigger `pull_request_target` untuk melakukan checkout dan menjalankan kode dari pull request fork karena workflow tersebut berjalan dalam konteks hak istimewa base repository.

## Di dunia nyata

Di **Bank Kenari (PT Bank Kenari Nusantara)** yang melayani cabang Jakarta, Makassar, dan Jayapura, prinsip kontrol ganda (*maker-checker*) berlaku pula pada pengiriman perangkat lunak, bukan hanya transaksi finansial.

Developer (*maker*) hanya dapat membuka pull request ke `main`. Pipeline bertindak sebagai pemeriksa objektif pertama: Testcontainers menguji transaksi konkuren, JaCoCo memastikan coverage `domain` >= 80%, CodeQL memeriksa kode Java, dan OWASP Dependency-Check menolak CVE >= 7,0. Setelah review rekan kerja lulus dan di-merge, artefak di-build satu kali, dilengkapi SBOM CycloneDX, didorong ke GHCR, lalu di-sign keyless dengan Cosign. Saat manajer rilis (*checker*) menyetujui GitHub Environment `production`, Kubernetes memverifikasi identitas OIDC serta digest `@sha256:` sebelum rolling update berjalan.

Ketika auditor memeriksa tata kelola perubahan atau kesiapan manajemen risiko TI dan UU PDP (konteks edukasi, bukan klaim sertifikasi), arsip approval Environment, SBOM per digest, suppression XML bertanggal kedaluwarsa, dan log Rekor sudah tersedia otomatis. Pada insiden mendesak seperti hotfix `v2.1.1`, gerbang kualitas tidak dimatikan — workflow hotfix hanya diprioritaskan di runner khusus dengan persetujuan manajer on-call agar kecepatan pemulihan tidak mengorbankan integritas rilis.

## Latihan

Kerjakan keempat latihan berjenjang berikut tanpa melihat folder `solusi/` terlebih dahulu. Setiap solusi di `solusi/latihan-N/` berbentuk single-file Java program yang dapat dijalankan langsung menggunakan `java -ea <NamaFile>.java`:

1. **[Dasar]** JaCoCo Coverage Gate — Implementasikan aturan pemeriksaan `passes(double domainLineCoveragePct)` yang meluluskan coverage baris package `domain` minimal `80.0%` dan menolak nilai di bawahnya. Sebagai pengayaan mandiri, coba tambahkan pengujian untuk nilai batas tepat `80.0`, `0.0`, dan `Double.NaN`. Bandingkan implementasi Anda dengan [solusi/latihan-1/JacocoCoverageGate.java](solusi/latihan-1/JacocoCoverageGate.java) dan catat penjelasannya di [solusi/latihan-1/README.md](solusi/latihan-1/README.md).
   - *Kriteria selesai:* menjalankan `java -ea .\solusi\latihan-1\JacocoCoverageGate.java` mencetak `LULUS: JacocoCoverageGate` tanpa `AssertionError` (`82.5` lulus, `79.9` ditolak).
2. **[Menengah]** OWASP CVE Threshold Check — Implementasikan fungsi `shouldFailBuild(double cvssScore, boolean hasWaiver)` yang menggagalkan build CI bila skor CVSS `>= 7.0` dan tidak ada waiver terdokumentasi. Sebagai pengayaan lanjutan, ubah parameter `hasWaiver` menjadi `LocalDate waiverExpiresOn` + `Clock` seperti contoh perbaikan anti-pattern. Bandingkan dengan [solusi/latihan-2/OwaspCveThresholdCheck.java](solusi/latihan-2/OwaspCveThresholdCheck.java) dan [solusi/latihan-2/README.md](solusi/latihan-2/README.md).
   - *Kriteria selesai:* menjalankan `java -ea .\solusi\latihan-2\OwaspCveThresholdCheck.java` mencetak `LULUS: OwaspCveThresholdCheck` (`5.4` tanpa waiver tidak gagal, `7.5` tanpa waiver gagal, `7.5` dengan waiver tidak gagal).
3. **[Menengah]** Cosign & SBOM Verifier — Implementasikan `isTrustedImage(String imageRef, boolean hasSbom, boolean cosignVerified)` yang hanya meluluskan image ber-digest `@sha256:`, memiliki SBOM, dan telah diverifikasi `cosign`. Sebagai pengayaan, perketat validasi menjadi regex 64 karakter heksadesimal lowercase serta tambahkan validasi `null` dan pinning `oidcIssuer`. Bandingkan dengan [solusi/latihan-3/CosignSbomVerifier.java](solusi/latihan-3/CosignSbomVerifier.java) dan [solusi/latihan-3/README.md](solusi/latihan-3/README.md).
   - *Kriteria selesai:* menjalankan `java -ea .\solusi\latihan-3\CosignSbomVerifier.java` mencetak `LULUS: CosignSbomVerifier` (`@sha256:9f86d` dengan SBOM dan Cosign lulus, `:latest` ditolak).
4. **[Tantangan]** SemVer Release Guard — Implementasikan `isValidTag(String tag)` yang memeriksa apakah tag rilis Git mematuhi pola `vMAJOR.MINOR.PATCH` sebelum workflow release diizinkan berjalan. Sebagai tantangan tambahan, perketat regex mengikuti aturan SemVer 2.0.0 penuh: tolak leading zero (seperti `v01.2.3`) dan dukung sufiks pre-release opsional (seperti `v2.3.0-rc.1`). Bandingkan dengan [solusi/latihan-4/SemVerReleaseGuard.java](solusi/latihan-4/SemVerReleaseGuard.java) dan [solusi/latihan-4/README.md](solusi/latihan-4/README.md).
   - *Kriteria selesai:* menjalankan `java -ea .\solusi\latihan-4\SemVerReleaseGuard.java` mencetak `LULUS: SemVerReleaseGuard` (`v2.3.0` lulus, `release-2.3` ditolak).

## Ringkasan

- Pipeline CI/CD GitHub Actions untuk Spring Boot memisahkan umpan balik cepat (compile, Testcontainers pada runner Linux, JaCoCo) dari langkah istimewa (push GHCR, SBOM, signing, deploy production) dengan prinsip *least privilege* pada blok `permissions`.
- Gunakan Maven Wrapper (`./mvnw -B`), `cache: 'maven'` di `actions/setup-java`, dan batasi `max-parallel` agar build tetap deterministik dan tidak memicu `HTTP 429 Too Many Requests` dari Maven Central.
- Ikat verifikasi kualitas ke fase `verify` dan ukur coverage baris JaCoCo minimal 80% pada package `domain` (bukan hanya `BUNDLE` keseluruhan) agar aturan bisnis inti tidak tertutupi oleh DTO.
- Gabungkan CodeQL (analisis kode sendiri), Dependabot (pembaruan dan security update dependency), serta OWASP Dependency-Check dengan `<failBuildOnCVSS>7.0</failBuildOnCVSS>` (default plugin adalah `11`), dan catat setiap waiver CVE dengan tiket dan tanggal kedaluwarsa.
- Lindungi distribusi artefak dengan SBOM (CycloneDX/SPDX), immutable digest `@sha256:...` di GHCR, serta penandatanganan keyless Cosign (OIDC → Fulcio → Rekor) yang diverifikasi dengan pinning `--certificate-identity` dan `--certificate-oidc-issuer`.
- Pisahkan environment `staging` dan `production` dengan required reviewers, federasi OIDC tanpa secret jangka panjang, serta penomoran rilis SemVer 2.0.0 (`vMAJOR.MINOR.PATCH`) dengan prinsip *build once, promote many*.
- Project `kode/bank-cicd/` merupakan lab simulasi HTTP offline untuk mengevaluasi lima syarat gerbang rilis; ia bukan pengganti infrastruktur CI/CD live seperti Docker Engine, GitHub Actions runner, NVD, GHCR, atau Fulcio/Rekor.

## Referensi resmi

- [GitHub Actions Documentation](https://docs.github.com/en/actions)
- [Building and testing Java with Maven — GitHub Docs](https://docs.github.com/en/actions/use-cases-and-examples/building-and-testing/building-and-testing-java-with-maven)
- [Security hardening for GitHub Actions — GitHub Docs](https://docs.github.com/en/actions/how-tos/security-for-github-actions/security-guides/security-hardening-for-github-actions)
- [Managing environments for deployment — GitHub Docs](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments)
- [OpenID Connect in GitHub Actions — GitHub Docs](https://docs.github.com/en/actions/concepts/security/openid-connect)
- [About code scanning with CodeQL — GitHub Docs](https://docs.github.com/en/code-security/code-scanning/introduction-to-code-scanning/about-code-scanning-with-codeql)
- [About Dependabot version updates — GitHub Docs](https://docs.github.com/en/code-security/dependabot/dependabot-version-updates/about-dependabot-version-updates)
- [Automating Dependabot with GitHub Actions — GitHub Docs](https://docs.github.com/en/code-security/dependabot/working-with-dependabot/automating-dependabot-with-github-actions)
- [Working with the Container registry (GHCR) — GitHub Docs](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry)
- [JaCoCo Maven Plugin — `jacoco:check` Goal](https://www.eclemma.org/jacoco/trunk/doc/check-mojo.html)
- [OWASP Dependency-Check Maven Plugin — `check` Goal](https://jeremylong.github.io/DependencyCheck/dependency-check-maven/check-mojo.html)
- [CycloneDX Maven Plugin Documentation](https://cyclonedx.github.io/cyclonedx-maven-plugin/)
- [Sigstore Cosign — Signing with Containers](https://docs.sigstore.dev/cosign/signing/signing_with_containers/)
- [Sigstore Cosign — Verifying Signatures](https://docs.sigstore.dev/cosign/verifying/verify/)
- [SLSA Specification v1.0 — Levels](https://slsa.dev/spec/v1.0/levels)
- [Semantic Versioning 2.0.0 Specification](https://semver.org/)
- [Testcontainers for Java Documentation](https://java.testcontainers.org/)
- [Spring Boot Maven Plugin — Packaging OCI Images](https://docs.spring.io/spring-boot/maven-plugin/build-image.html)

## Checkpoint capstone

Terapkan konsep modul ini ke [Capstone Mini Core Banking M4](../../capstone-core-banking/README.md):

- [ ] Workflow GitHub Actions menjalankan build dan integration test (dengan Testcontainers di runner Linux) memakai `./mvnw -B verify` dan cache Maven.
- [ ] Coverage baris JaCoCo minimal 80% ditegakkan untuk package `domain`.
- [ ] CodeQL, Dependabot (`.github/dependabot.yml`), dan OWASP Dependency-Check (`failBuildOnCVSS=7.0`) aktif dengan file suppression bertanggal kedaluwarsa bila diperlukan waiver sementara.
- [ ] Pipeline menghasilkan SBOM (CycloneDX/SPDX), mendorong image ke GHCR, dan menandatangani digest `@sha256:...` secara keyless menggunakan Cosign (OIDC).
- [ ] Environment `staging` dan `production` dipisahkan dengan aturan persetujuan manual serta rilis berbasis tag SemVer `vMAJOR.MINOR.PATCH` yang mempromosikan digest immutable.

---

← [42 · Containerization & Local Development](../42-containerization-dan-local-development/README.md) · [Bagian V](../README.md) · [Silabus](../../../SILABUS.md) · [44 · Observability](../44-observability/README.md) →
