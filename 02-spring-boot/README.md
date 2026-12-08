# Track Spring Boot (Java)

> **Profil industri:** Perbankan, telekomunikasi, BUMN, e-commerce skala besar · **Capstone:** [Mini Core Banking](capstone-core-banking/README.md) · **Estimasi:** ±435 jam termasuk fondasi

Track ini membawa Anda dari nol, bahkan dari belum pernah menulis Java, sampai mampu membangun, menguji, dan men-deploy layanan backend Spring Boot yang layak masuk production di lingkungan seperti perbankan. Anda tidak perlu membaca track ASP.NET Core atau NestJS lebih dulu.

---

## Apa itu Spring Boot

**Spring Boot** adalah framework untuk membangun aplikasi Java, terutama backend dan web API, di atas **Spring Framework**. Spring Framework menyediakan fondasinya: IoC container untuk dependency injection, abstraksi akses data dan transaksi, serta Spring MVC untuk web. Spring Boot menambahkan tiga hal yang membuat fondasi itu praktis dipakai:

- **Auto-configuration**: Spring Boot mengonfigurasi bean secara otomatis berdasarkan library yang ada di classpath. Begitu driver PostgreSQL dan Spring Data JPA ditambahkan, `DataSource` dan `EntityManager` sudah tersedia tanpa konfigurasi XML.
- **Starter**: paket dependency yang dikurasi (mis. `spring-boot-starter-webmvc`; tutorial lama memakai nama `spring-boot-starter-web`) sehingga Anda tidak perlu mencocokkan versi puluhan library satu per satu.
- **Embedded server**: aplikasi dikemas sebagai satu file JAR yang membawa server-nya sendiri (Tomcat secara default), lalu dijalankan dengan `java -jar`. Ini cocok dengan pola container dan Kubernetes.

### Sejarah singkat

| Tahun | Peristiwa |
|---|---|
| 2002 | Rod Johnson menerbitkan buku *Expert One-on-One J2EE Design and Development* yang memuat kode cikal bakal Spring, sebagai alternatif dari J2EE/EJB yang dianggap terlalu berat. |
| 2004 | Spring Framework 1.0 dirilis. |
| 2014 | Spring Boot 1.0 dirilis (April) untuk mengurangi konfigurasi berulang di project Spring. |
| 2009–2023 | Pengelola Spring berpindah: VMware mengakuisisi SpringSource (2009), Spring dipindah ke Pivotal (2013), kembali ke VMware setelah VMware mengakuisisi Pivotal (akhir 2019), lalu Broadcom setelah mengakuisisi VMware (akhir 2023). Spring tetap open source dengan lisensi Apache 2.0. |
| 2022 | Spring Boot 3.0: minimum Java 17 dan migrasi namespace `javax.*` ke `jakarta.*` (Jakarta EE). |
| 2025 | Spring Boot 4.0 di atas Spring Framework 7: null safety dengan JSpecify, API versioning bawaan, Jackson 3, dan modularisasi auto-configuration. |

Saat ini lini 4.x terus mendapat rilis minor. Track ini memakai versi GA terbaru Spring Boot 4.x saat setiap fase ditulis. Cek versi aktual di [Spring Initializr](https://start.spring.io/).

### Posisi di ekosistem

Spring Boot adalah pintu masuk ke keluarga project Spring yang besar: Spring Data, Spring Security, Spring Batch, Spring for Apache Kafka, Spring Cloud, Spring Modulith, Spring AI, dan lainnya. Semuanya mengikuti gaya konfigurasi yang sama, jadi begitu Anda paham satu, yang lain terasa familier.

Di dunia Java sendiri ada alternatif seperti Quarkus, Micronaut, dan Jakarta EE murni. Alternatif ini lebih unggul di beberapa aspek, misalnya waktu startup. Namun untuk lowongan backend Java di Indonesia, Spring Boot adalah yang paling sering diminta. Kelemahannya juga perlu Anda ketahui sejak awal: "magic" auto-configuration bisa membingungkan saat terjadi masalah, dan konsumsi memory JVM lebih besar dibanding Go atau Node.js. Kedua hal ini dibahas jujur di modul-modul terkait.

---

## Profil industri dan peran pekerjaan

Java dan Spring Boot kuat di **perbankan, telekomunikasi, BUMN, dan e-commerce skala besar**. Alasannya: ekosistem yang matang, dukungan jangka panjang (LTS), tooling observability dan profiling yang kaya, serta ketersediaan talenta. Ada beberapa nuansa yang perlu Anda pahami agar ekspektasinya tepat.

**Sistem core banking biasanya produk vendor.** Di bank besar, sistem core banking (pembukuan rekening, posting, EOD) umumnya memakai produk vendor, misalnya Temenos, Oracle FLEXCUBE, atau Finacle. Developer Spring Boot lebih sering membangun layanan *di sekeliling* core:

- backend mobile banking dan internet banking,
- payment hub (transfer antarbank, QRIS, BI-FAST),
- Open API untuk mitra mengikuti standar SNAP BI,
- loan origination system (pengajuan dan persetujuan kredit),
- middleware dan integration layer yang menggantikan ESB lama.

Capstone Mini Core Banking tetap relevan. Dengan membangun versi mininya, Anda memahami konsep yang dipakai sehari-hari oleh layanan-layanan di sekelilingnya: ledger, posting, saldo, cut-off, dan EOD.

**Go juga banyak dipakai.** Di e-commerce dan perusahaan teknologi skala besar, Java kuat, tetapi banyak layanan high-throughput ditulis dengan Go. Menguasai Spring Boot tidak menutup pintu ke sana. Konsep di track ini (transaksi, messaging, observability, Kubernetes) berlaku lintas bahasa.

**Banyak bank berjalan di data center sendiri.** Karena ketentuan OJK soal penempatan sistem elektronik dan data, banyak bank menjalankan aplikasinya di data center atau private cloud, sering dengan Kubernetes atau OpenShift on-premise (on-prem). Karena itu track ini membahas Kubernetes on-prem selain AWS.

Peran pekerjaan yang biasanya terbuka untuk lulusan track ini:

| Peran | Fokus pekerjaan |
|---|---|
| Backend Engineer (Java) | API untuk channel digital, integrasi antarsistem |
| Integration / Middleware Engineer | Payment hub, ISO 8583, SOAP, migrasi dari ESB |
| Batch / EOD Engineer | Spring Batch, rekonsiliasi, laporan regulator |
| Platform / DevOps Engineer | Container, Kubernetes on-prem, CI/CD, observability |
| Tech Lead / Solution Architect | Desain layanan, modular monolith vs microservices, keamanan |

---

## Apa yang Anda kuasai di akhir track

Setelah menyelesaikan track ini, Anda mampu:

1. Menulis Java modern (Java 25): record, sealed class, pattern matching, Stream API, virtual threads, dan perhitungan uang dengan `BigDecimal` tanpa kesalahan pembulatan.
2. Membangun REST API Spring Boot lengkap dengan validasi, error handling ProblemDetail (RFC 9457), dokumentasi OpenAPI, dan versioning.
3. Mengelola data PostgreSQL dengan Spring Data JPA, JdbcClient, dan Flyway, serta menjaga saldo tetap konsisten di bawah concurrency tinggi (locking, `@Version`, idempotency key).
4. Mengamankan API dengan Spring Security, OAuth2 Resource Server, dan Keycloak, termasuk otorisasi maker-checker dan audit trail.
5. Menulis test berlapis: unit test (JUnit, Mockito, AssertJ), integration test dengan Testcontainers, dan architecture test dengan ArchUnit.
6. Membangun sistem event-driven dengan Apache Kafka, outbox pattern, dan idempotent consumer, serta batch EOD dengan Spring Batch.
7. Menerapkan arsitektur Hexagonal, DDD, dan modular monolith dengan Spring Modulith, lalu mengekstrak satu service saat memang dibutuhkan.
8. Mengemas aplikasi ke container, menyusun pipeline CI/CD, memasang observability (Micrometer, OpenTelemetry, Grafana), dan men-deploy ke Kubernetes serta AWS.
9. Mengintegrasikan layanan khas Indonesia (SNAP BI, QRIS, simulasi BI-FAST), sistem legacy (ISO 8583, SOAP, SFTP batch), dan fitur AI dengan Spring AI.
10. Membaca heap dump, thread dump, dan GC log untuk men-debug masalah di production.

---

## Stack dan versi

Prinsipnya, runtime memakai versi **LTS**. Fitur dari versi yang lebih baru (mis. Java 27) dibahas dalam callout *Yang baru di versi berikutnya*. Versi patch dicek ulang di awal setiap fase penulisan.

| Aspek | Pilihan di track ini | Dokumentasi resmi |
|---|---|---|
| Runtime & bahasa | Java 25 LTS (JDK Temurin atau distribusi OpenJDK lain) | [OpenJDK JDK 25](https://openjdk.org/projects/jdk/25/) · [Java SE 25 API](https://docs.oracle.com/en/java/javase/25/) |
| Framework | Spring Boot 4.x di atas Spring Framework 7 | [Spring Boot](https://docs.spring.io/spring-boot/) · [Spring Framework](https://docs.spring.io/spring-framework/reference/) |
| Build | Maven (utama), Gradle (pembanding) | [Maven](https://maven.apache.org/guides/) · [Gradle](https://docs.gradle.org/) |
| IDE | IntelliJ IDEA atau VS Code + Extension Pack for Java | [IntelliJ IDEA](https://www.jetbrains.com/help/idea/) · [Java di VS Code](https://code.visualstudio.com/docs/java/java-tutorial) |
| Web API | Spring MVC + virtual threads (WebFlux sebagai topik khusus) | [Spring MVC](https://docs.spring.io/spring-framework/reference/web/webmvc.html) |
| Database | PostgreSQL (+ catatan Oracle Database Free) | [PostgreSQL](https://www.postgresql.org/docs/) · [Oracle Database Free](https://www.oracle.com/database/free/) |
| Data access | Spring Data JPA (Hibernate), JdbcClient, Flyway | [Spring Data JPA](https://docs.spring.io/spring-data/jpa/reference/) · [Hibernate ORM](https://hibernate.org/orm/documentation/) · [Flyway](https://documentation.red-gate.com/flyway) |
| Cache | Redis, Spring Cache | [Spring Cache](https://docs.spring.io/spring-framework/reference/integration/cache.html) · [Redis](https://redis.io/docs/) |
| Messaging | Apache Kafka (+ Debezium CDC), RabbitMQ | [Spring for Apache Kafka](https://docs.spring.io/spring-kafka/reference/) · [Debezium](https://debezium.io/documentation/) · [Spring AMQP](https://docs.spring.io/spring-amqp/reference/) |
| Batch & scheduling | Spring Batch, `@Scheduled` + ShedLock | [Spring Batch](https://docs.spring.io/spring-batch/reference/) · [ShedLock](https://github.com/lukas-krecan/ShedLock) |
| Security | Spring Security, OAuth2 Resource Server, Keycloak, mTLS | [Spring Security](https://docs.spring.io/spring-security/reference/) · [Keycloak](https://www.keycloak.org/documentation) |
| HTTP client & resilience | RestClient, HTTP Interface, Resilience4j / resilience bawaan Spring Framework 7 | [REST clients](https://docs.spring.io/spring-framework/reference/integration/rest-clients.html) · [Resilience4j](https://resilience4j.readme.io/) |
| Arsitektur | Spring Modulith, Spring Cloud Gateway, Spring gRPC, Spring for GraphQL | [Spring Modulith](https://docs.spring.io/spring-modulith/reference/) · [Spring Cloud Gateway](https://docs.spring.io/spring-cloud-gateway/reference/) · [Spring gRPC](https://docs.spring.io/spring-grpc/reference/) · [Spring for GraphQL](https://docs.spring.io/spring-graphql/reference/) |
| Testing | JUnit, Mockito, AssertJ, Testcontainers, ArchUnit | [JUnit](https://junit.org/) · [Mockito](https://site.mockito.org/) · [AssertJ](https://assertj.github.io/doc/) · [Testcontainers for Java](https://java.testcontainers.org/) · [ArchUnit](https://www.archunit.org/) |
| Observability | Micrometer + OpenTelemetry, Spring Boot Actuator | [Actuator](https://docs.spring.io/spring-boot/reference/actuator/index.html) · [Micrometer](https://docs.micrometer.io/micrometer/reference/) · [OpenTelemetry Java](https://opentelemetry.io/docs/languages/java/) |
| Local dev | Docker Compose + Testcontainers | [Docker Compose](https://docs.docker.com/compose/) |
| Cloud | AWS (EKS, RDS, MSK, Secrets Manager; Terraform) + Kubernetes on-prem | [Amazon EKS](https://docs.aws.amazon.com/eks/) · [Terraform](https://developer.hashicorp.com/terraform/docs) · [Kubernetes](https://kubernetes.io/docs/) |
| AI/LLM | Spring AI 2.0 | [Spring AI](https://docs.spring.io/spring-ai/reference/) |
| Integrasi lokal | SNAP BI, QRIS, BI-FAST (simulasi), ISO 8583 | Rujukan regulator dicantumkan di modul 47 |
| Legacy | ISO 8583 (jPOS), SOAP (Spring Web Services), SFTP batch (Spring Integration) | [jPOS](https://jpos.org/) · [Spring Web Services](https://spring.io/projects/spring-ws) · [Spring Integration](https://docs.spring.io/spring-integration/reference/) |

---

## Peta track

| Bagian | Modul | Estimasi | Fase penulisan |
|---|---|---|---|
| [00 · Fondasi bersama](../00-fondasi/README.md) (sekali untuk semua track) | F01–F10 (10) | ±43 jam | 1 |
| [I · Bahasa dari nol (Java)](bagian-1-bahasa-java/README.md) | 01–16 (16) | ±69 jam | 2 |
| [II · Fondasi framework](bagian-2-fondasi-framework/README.md) | 17–25 (9) | ±45 jam | 3 |
| [III · Production-ready](bagian-3-production-ready/README.md) | 26–34 (9) | ±54 jam | 4 |
| [IV · Arsitektur](bagian-4-arsitektur/README.md) | 35–41 (7) | ±54 jam | 5 |
| [V · DevOps & operasi](bagian-5-devops/README.md) | 42–46 (5) | ±33 jam | 6 |
| [VI · Integrasi](bagian-6-integrasi/README.md) | 47–49 (3) | ±24 jam | 7 |
| [VII · Topik khusus track](bagian-7-topik-khusus/README.md) | 50–53 (4) | ±23 jam | 7 |
| [Capstone · Mini Core Banking](capstone-core-banking/README.md) | M1–M5 (5 milestone) | ±90 jam | 3–7 |
| **Total** | 63 modul (10 fondasi + 53 track) + capstone | **±435 jam** (±392 jam tanpa fondasi) | |

Status penulisan setiap modul (belum ditulis, draft, selesai) bisa Anda lihat di [SILABUS.md](../SILABUS.md).

### Peta belajar

```mermaid
flowchart TD
    F[00 · Fondasi bersama] --> B1[I · Bahasa Java]
    B1 --> B2[II · Fondasi framework]
    B2 --> M1([Capstone M1<br/>domain, persistence, transaksi])
    M1 --> B3[III · Production-ready]
    B3 --> M2([Capstone M2<br/>security, test, Kafka, integrasi])
    M2 --> B4[IV · Arsitektur]
    B4 --> M3([Capstone M3<br/>modular monolith + DDD])
    M3 --> B5[V · DevOps & operasi]
    B5 --> M4([Capstone M4<br/>container, CI/CD, Kubernetes])
    M4 --> B6[VI · Integrasi]
    M4 --> B7[VII · Topik khusus]
    B6 --> M5([Capstone M5<br/>SNAP/QRIS, ISO 8583, AI, hardening])
    B7 --> M5
```

---

## Cara belajar track ini

**Urutan.** Ikuti bagian secara berurutan. Bagian I sengaja panjang karena Spring sangat bergantung pada konsep Java seperti interface, generics, annotation, dan exception. Kalau konsep itu belum kuat, perilaku Spring akan terasa seperti sihir. Bagian VI dan VII boleh dikerjakan dalam urutan apa pun setelah Bagian V. Modul 53 (Kotlin) bersifat opsional.

**Kalau Anda sudah bisa Java.** Kerjakan latihan bertanda Tantangan di setiap modul Bagian I. Kalau lancar, lompat ke modul berikutnya. Tetap baca modul 06 (`BigDecimal` dan `java.time`) dan modul 13 (virtual threads) karena keduanya krusial di domain perbankan.

**Tips khusus Java dan Spring:**

- **Ketik ulang kodenya, jangan hanya membaca.** Java cukup verbose. Dengan mengetik, Anda lebih cepat hafal pola umum dan terbiasa membaca pesan error dari compiler.
- **Pelajari IDE sejak awal.** Navigasi ke definisi, refactor rename, dan debugger dengan breakpoint akan menghemat banyak waktu. Debugger juga cara terbaik memahami alur auto-configuration.
- **Biasakan membaca stack trace dengan benar.** Baris paling atas menunjukkan exception yang terakhir dilempar. Akar masalahnya biasanya ada di baris `Caused by:` yang paling bawah.
- **Jangan takut pada "magic".** Setiap kali sesuatu terjadi otomatis, tanyakan bean apa yang dibuat dan kenapa. Endpoint `/actuator/conditions` dan `/actuator/beans` (dibahas di Bagian V, modul 44) menunjukkan jawabannya.
- **Hati-hati dengan tutorial lama.** Banyak artikel di internet masih memakai `javax.*`, `WebSecurityConfigurerAdapter`, atau `RestTemplate`. Paket Java EE `javax.*` (mis. `javax.servlet`, `javax.persistence`) sudah diganti `jakarta.*` sejak Spring Boot 3, dan `WebSecurityConfigurerAdapter` dihapus sejak Spring Security 6. Paket JDK seperti `javax.sql` tetap ada. Sementara itu, `RestTemplate` tidak lagi dianjurkan untuk kode baru. Utamakan dokumentasi resmi.

> [!WARNING]
> **Jebakan:** di Windows, perintah `java` di terminal bisa menunjuk ke JDK lama (mis. Java 8 dari installer Oracle) walaupun JDK 25 sudah terpasang. Selalu cek `java -version` dan `mvn -version`, lalu pastikan keduanya memakai JDK 25. Caranya dijelaskan di [SETUP.md](../SETUP.md).

**Contoh rencana belajar.** Totalnya sekitar 435 jam termasuk fondasi.

| Waktu per minggu | Perkiraan durasi | Catatan |
|---|---|---|
| 5 jam | ±87 minggu (±20 bulan) | Realistis bila sambil bekerja penuh |
| 10 jam | ±44 minggu (±10 bulan) | Mis. 1 jam per hari kerja + 5 jam di akhir pekan |
| 20 jam | ±22 minggu (±5 bulan) | Ritme intensif, cocok saat sedang pindah karier |

Kalau Anda sudah menguasai fondasi, kurangi sekitar 43 jam. Angka di atas adalah rata-rata. Modul yang berat, misalnya transaksi dan concurrency (25), messaging (32), dan microservices (39), wajar memakan waktu lebih lama.

---

## Prasyarat dan tools

Tidak ada prasyarat pemrograman. Yang Anda butuhkan adalah laptop yang mampu menjalankan Docker (RAM 16 GB dianjurkan karena Kafka, PostgreSQL, dan Keycloak berjalan bersamaan) dan kemauan mengikuti latihan.

Tools khusus track ini:

- **JDK 25** (mis. Eclipse Temurin)
- **Maven** (atau Maven Wrapper `mvnw` yang dibawa setiap project)
- **IntelliJ IDEA** (satu installer; fitur inti gratis, fitur Ultimate seperti dukungan Spring yang lengkap memerlukan langganan) atau **VS Code** dengan Extension Pack for Java
- **Docker Desktop** dengan Docker Compose
- **Git**, serta client HTTP seperti Bruno atau file `.http`

Langkah instalasi dan verifikasi lengkap ada di [SETUP.md](../SETUP.md).

Infrastruktur bersama (database, broker, Keycloak, observability) ada di folder [`infra/`](../infra/README.md). Track ini memakai profile `spring`, yang menjalankan PostgreSQL, Redis, Kafka (+ Kafka UI), RabbitMQ, Mailpit, dan object storage (SeaweedFS). Keycloak dan stack observability ada di profile terpisah (`keycloak` dan `observability`): Keycloak dibutuhkan mulai modul 26, observability di modul 44. Daftar persisnya ada di README infra.

```powershell
# Jalankan dari folder infra/
docker compose --profile spring up -d

# Mulai modul 26 (Keycloak) dan modul 44 (observability), tambahkan profile-nya
docker compose --profile spring --profile keycloak --profile observability up -d
```

> [!TIP]
> Anda tidak perlu menjalankan semua layanan sejak awal. Bagian I tidak memerlukan Docker sama sekali. PostgreSQL baru dipakai mulai modul 23.

---

## Capstone: Mini Core Banking

Capstone track ini adalah sistem core banking mini untuk bank fiktif. Fiturnya mencakup data nasabah (CIF) dan KYC sederhana, rekening tabungan, setor, tarik, dan transfer, serta **ledger double-entry** yang selalu seimbang. Anda juga membangun alur **maker-checker**, **batch EOD** (bunga harian, biaya admin, posting GL, rekonsiliasi, e-statement), Open API ala SNAP BI untuk mitra, simulasi BI-FAST dan QRIS, notifikasi dan fraud rule via Kafka, channel ATM legacy lewat ISO 8583, serta asisten CS internal berbasis RAG. Penekanannya ada pada hal yang membedakan sistem keuangan dari CRUD biasa: konsistensi saldo di bawah concurrency, idempotency, audit trail, presisi `BigDecimal`, serta perbedaan business date dan system date. Capstone dibangun bertahap dalam lima milestone sejak Bagian II.

Spesifikasi lengkapnya: [capstone-core-banking/README.md](capstone-core-banking/README.md).

---

## Navigasi

- [Silabus lengkap](../SILABUS.md)
- [README utama repository](../README.md)
- [00 · Fondasi bersama](../00-fondasi/README.md), titik awal yang dianjurkan
- [Mulai Bagian I · Bahasa dari nol (Java)](bagian-1-bahasa-java/README.md)
