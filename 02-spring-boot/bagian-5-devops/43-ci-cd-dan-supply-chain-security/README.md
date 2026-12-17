# Modul 43 — CI/CD & Supply Chain Security di Spring Boot

<!-- Prasyarat & target belajar -->
> **Prasyarat:** [Modul 42 — Containerization & Local Development](../42-containerization-dan-local-development/README.md) · **Target:** Membangun pipeline [CI/CD](../../../05-lampiran/glosarium.md#ci-cd) GitHub Actions untuk Spring Boot (cache Maven, JaCoCo coverage, OWASP Dependency-Check, CodeQL, Dependabot) serta [Supply Chain Security](../../../05-lampiran/glosarium.md#supply-chain-security) dengan [SBOM](../../../05-lampiran/glosarium.md#sbom) dan `cosign`.

---

## Pipeline CI/CD & Quality Gate Bank Kenari

Pada proyek perbankan seperti Bank Kenari, setiap pull request harus melewati verifikasi otomatis:
1. **Build, Test, & Coverage JaCoCo:** Jalankan `./mvnw -B test` dengan `cache: 'maven'` dan pastikan coverage baris untuk package `domain` minimal **>= 80%**.
2. **CodeQL & Dependabot:** Memindai kerentanan statis di kode Java serta membuka PR pembaruan dependency secara otomatis.
3. **OWASP Dependency-Check (`failBuildOnCVSS=7`):** Pipeline wajib gagal apabila ditemukan dependency dengan skor CVSS >= 7 tanpa waiver terdokumentasi.

```mermaid
flowchart LR
    PR["Pull Request"] --> TEST["Maven Test + JaCoCo >= 80%"]
    TEST --> SCAN["CodeQL + OWASP Dependency-Check (CVSS < 7)"]
    SCAN --> SIGN["Build Image + SBOM + Sign Cosign"]
    SIGN --> REL["Environment Approval -> Deploy"]
```

---

## SBOM, GHCR, Cosign, & Environment Approval

- **[SBOM](../../../05-lampiran/glosarium.md#sbom) & Cosign:** Setelah image didorong ke GHCR, pipeline membuat SBOM (CycloneDX/SPDX) dan menandatangani digest image menggunakan `cosign` (*keyless OIDC*).
- **Environment & Approval:** Pemisahan environment `staging` dan `production` di GitHub Actions dengan persetujuan manual serta [Secret Management](../../../05-lampiran/glosarium.md#secret-management) berbasis OIDC.
- **Versioning & Release:** Gunakan tag SemVer (`v2.1.0`) dan immutable digest saat memicu [Rolling Update](../../../05-lampiran/glosarium.md#rolling-update).

> [!IMPORTANT]
> **Di production:** Tetapkan `failBuildOnCVSS=7` pada OWASP Dependency-Check di CI dan catat setiap waiver CVE sementara beserta tanggal kedaluwarsanya di file suppression terverifikasi.

> [!WARNING]
> **Jebakan:** Menggunakan `max-parallel` terlalu tinggi pada runner CI Maven tanpa cache lokal berisiko memicu `HTTP 429 Too Many Requests` dari Maven Central saat mengunduh artefak secara bersamaan.

---

## Contoh Kode & Uji Lokal

Proyek [kode/bank-cicd](kode/bank-cicd/src/main/java/com/example/belajar/cicd/SupplyChainGateController.java) menyediakan endpoint evaluasi gerbang rilis:
- [SupplyChainGateController.java](kode/bank-cicd/src/main/java/com/example/belajar/cicd/SupplyChainGateController.java): Endpoint `POST /api/v1/cicd/evaluate` yang memvalidasi `domainCoveragePct >= 80`, `maxCvssScore < 7` (atau ada waiver), `hasSbom`, `cosignSigned`, dan digest `@sha256:`.

Jalankan pengujian modul ini di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

---

## Hubungan ke Capstone Bank Kenari

Pada [Capstone Core Banking](../../capstone-core-banking/README.md), modul ini mewujudkan Acceptance Criteria M4: pipeline GitHub Actions dengan Testcontainers, coverage, CodeQL, Dependabot, OWASP Dependency-Check (CVSS >= 7 gagal), SBOM, push ke GHCR, dan signature cosign.

---

## Latihan Mandiri

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/`, lalu jalankan dengan Java single-file launcher (`java -ea <NamaFile>.java`):

1. **Latihan 1 — JaCoCo Coverage Gate:** Pastikan coverage package `domain` >= 80% sebelum rilis diizinkan. (Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md))
2. **Latihan 2 — OWASP CVE Threshold Check:** Tolak build jika ada CVE dengan skor CVSS >= 7 tanpa waiver valid. (Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md))
3. **Latihan 3 — Cosign & SBOM Verifier:** Validasi keberadaan SBOM, signature cosign, dan referensi digest `@sha256:`. (Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md))
4. **Latihan 4 — SemVer Release Guard:** Periksa format tag rilis `vMAJOR.MINOR.PATCH` untuk release pipeline. (Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md))

---

## Checkpoint Capstone

- [x] Gerbang coverage domain >= 80%, OWASP CVSS < 7, SBOM, dan cosign siap diterapkan pada [Capstone Mini Core Banking M4](../../capstone-core-banking/README.md).

---

← [42 · Containerization & Local Development](../42-containerization-dan-local-development/README.md) · [Bagian V](../README.md) · [Silabus](../../../SILABUS.md) · [44 · Observability](../44-observability/README.md) →
