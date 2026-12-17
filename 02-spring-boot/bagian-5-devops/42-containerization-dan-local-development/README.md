# Modul 42 — Containerization & Local Development di Spring Boot

<!-- Prasyarat & target belajar -->
> **Prasyarat:** [Modul 41 — Performance & Scalability](../../bagian-4-arsitektur/41-performance-dan-scalability/README.md) · **Target:** Mengemas aplikasi Spring Boot ke dalam [Container](../../../05-lampiran/glosarium.md#container) yang kecil dan aman memakai [Dockerfile](../../../05-lampiran/glosarium.md#dockerfile) multi-stage layered JAR, Buildpacks/Jib, user non-root, serta pengembangan lokal dengan [Docker Compose](../../../05-lampiran/glosarium.md#docker-compose) dan [Testcontainers](../../../05-lampiran/glosarium.md#testcontainers).

---

## Dockerfile Multi-Stage, Layered JAR, Buildpacks, & Jib

Menyalin satu fat JAR raksasa ke dalam image Docker menyebabkan seluruh layer berukuran puluhan megabyte harus di-build dan di-push ulang setiap kali ada perubahan satu baris kode Java.

Di Spring Boot 4:
1. **Layered JAR (`-Djarmode=tools extract --layers`):** Memisahkan JAR menjadi empat layer berurutan dari yang paling jarang berubah hingga paling sering berubah (`dependencies`, `spring-boot-loader`, `snapshot-dependencies`, `application`) sehingga layer cache Docker sangat efisien.
2. **Buildpacks (`./mvnw spring-boot:build-image`) & Jib:** Alternatif tanpa menulis `Dockerfile` manual yang otomatis membuat image OCI non-root yang teroptimasi.
3. **User Non-Root & Ukuran Image <= 350 MB:** Gunakan base image JRE ramping (`eclipse-temurin:25-jre-alpine`), buat user `appuser`, dan pastikan ukuran akhir image utama **<= 350 MB**.

```mermaid
flowchart LR
    SRC["Source + pom.xml"] --> BUILD["Stage 1: builder (Maven package + extract layers)"]
    BUILD -- "Copy dependencies -> loader -> application" --> RUN["Stage 2: runner (temurin:25-jre-alpine + USER appuser)"]
    RUN --> HEALTH["Health Check (/actuator/health/liveness)"]
```

---

## Docker Compose, `.dockerignore`, & Testcontainers Dev

- **`.dockerignore`:** Kecualikan `target/`, `.git/`, `.env`, dan file IDE agar build context tetap bersih serta tidak membocorkan secret lokal.
- **Spring Boot Docker Compose Support & `compose.yaml`:** Mengorkestrasi PostgreSQL, Kafka, dan Keycloak lokal dengan healthcheck dan [Graceful Shutdown](../../../05-lampiran/glosarium.md#graceful-shutdown) (`server.shutdown=graceful`).
- **[Testcontainers](../../../05-lampiran/glosarium.md#testcontainers) saat Development:** Memakai `@ServiceConnection` untuk menyalakan container PostgreSQL/Kafka secara otomatis saat `TestApplication.main` dijalankan.

> [!IMPORTANT]
> **Di production:** Jangan jalankan container JVM sebagai `root`, jangan simpan secret di `ENV`/`ARG` Dockerfile, dan pasang [Health Check](../../../05-lampiran/glosarium.md#health-check) pada `/actuator/health/liveness`.

> [!WARNING]
> **Jebakan:** Menggunakan image `jdk` penuh di stage runtime menambah ukuran image > 200 MB tanpa manfaat dan memperluas *attack surface* dengan tools kompilasi yang tidak dibutuhkan di production.

---

## Contoh Kode & Uji Lokal

Proyek [kode/bank-docker](kode/bank-docker/Dockerfile) menyertakan artefak container nyata:
- [Dockerfile](kode/bank-docker/Dockerfile), [.dockerignore](kode/bank-docker/.dockerignore), dan [compose.yaml](kode/bank-docker/compose.yaml).
- [DockerPolicyController.java](kode/bank-docker/src/main/java/com/example/belajar/docker/DockerPolicyController.java): Endpoint `/actuator/health/liveness`, `/actuator/health/readiness`, dan `/api/v1/docker/audit` untuk memvalidasi kepatuhan Dockerfile & `.dockerignore`.

Jalankan pengujian modul ini di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

---

## Hubungan ke Capstone Bank Kenari

Pada [Capstone Core Banking](../../capstone-core-banking/README.md), modul ini mewujudkan Acceptance Criteria M4: image non-root multi-stage <= 350 MB tanpa secret di layer image, serta `m4-cloud-native/compose.yaml` dengan profile `corebanking`.

---

## Latihan Mandiri

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/`, lalu jalankan dengan Java single-file launcher (`java -ea <NamaFile>.java`):

1. **Latihan 1 — Layered Dockerfile Auditor:** Validasi bahwa Dockerfile memiliki stage `builder` & `runner`, ekstrak layer Spring Boot, dan `USER` non-root. (Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md))
2. **Latihan 2 — Image Size Budget Guard:** Verifikasi ukuran image hasil build memenuhi batas `<= 350 MB`. (Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md))
3. **Latihan 3 — `.dockerignore` Policy Check:** Pastikan `.dockerignore` mengecualikan `target/`, `.env`, dan `.git`. (Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md))
4. **Latihan 4 — Graceful Shutdown Simulator:** Simulasikan penerimaan `SIGTERM` yang menunggu transaksi aktif selesai sebelum berhenti. (Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md))

---

## Checkpoint Capstone

- [x] Dockerfile multi-stage layered JAR non-root (<= 350 MB) dan `compose.yaml` siap diterapkan pada [Capstone Mini Core Banking M4](../../capstone-core-banking/README.md).

---

← [41 · Performance & Scalability](../../bagian-4-arsitektur/41-performance-dan-scalability/README.md) · [Bagian V](../README.md) · [Silabus](../../../SILABUS.md) · [43 · CI/CD & Supply Chain Security](../43-ci-cd-dan-supply-chain-security/README.md) →
