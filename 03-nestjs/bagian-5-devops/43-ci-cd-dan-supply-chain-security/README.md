# Modul 43 — CI/CD & Supply Chain Security di NestJS

<!-- Prasyarat & target belajar -->
> **Prasyarat:** [Modul 42 — Containerization & Local Development](../42-containerization-dan-local-development/README.md) · **Target:** Membangun pipeline [CI/CD](../../../05-lampiran/glosarium.md#ci-cd) GitHub Actions dengan matrix, cache pnpm, coverage gate, pemindaian kerentanan, serta [Supply Chain Security](../../../05-lampiran/glosarium.md#supply-chain-security) ([SBOM](../../../05-lampiran/glosarium.md#sbom) & image signing dengan cosign).

---

## Pipeline CI/CD & Quality Gate Otomatis

Setiap pull request pada AntreRapi harus melewati gerbang otomatis sebelum diizinkan merge ke `main`:
1. **Lint, Typecheck, & Test Matrix:** Menjalankan `pnpm install --frozen-lockfile`, `tsc --noEmit`, unit test, dan integration test (Testcontainers) dengan cache store pnpm agar build cepat.
2. **Coverage Gate (>= 70%):** Modul kritis `booking` dan `billing` wajib memiliki cakupan baris minimal 70%.

```mermaid
flowchart LR
    PR["Pull Request"] --> TEST["Lint + Typecheck + Test (Coverage >= 70%)"]
    TEST --> SEC["CodeQL + pnpm audit + Secret Scan"]
    SEC --> ART["Build Image + Generate SBOM + Sign Cosign"]
    ART --> ENV["Environment Approval -> Production"]
```

---

## Supply Chain Security: CodeQL, Dependabot, SBOM, & Cosign

- **CodeQL & `pnpm audit`:** Mendeteksi pola kode berbahaya (SQL injection, XSS) serta CVE pada dependency npm. CVE berderajat `high`/`critical` tanpa waiver terdokumentasi langsung menggagalkan pipeline.
- **Dependabot:** Membuka PR pembaruan dependency secara berkala agar versi library tidak usang.
- **[SBOM](../../../05-lampiran/glosarium.md#sbom) & Image Signing (cosign):** Setelah image didorong ke GHCR (*GitHub Container Registry*), pipeline menghasilkan daftar komponen (SPDX/CycloneDX SBOM) dan menandatangani digest image menggunakan `cosign` (*keyless OIDC*) agar cluster production hanya menjalankan image asli buatan CI.
- **Environment Approval & Versioning:** Deploy ke production memakai GitHub Environments (*manual reviewer*), [Secret Management](../../../05-lampiran/glosarium.md#secret-management) via OIDC/Workload Identity tanpa static key, dan tag semver (`v1.4.0`).

> [!IMPORTANT]
> **Di production:** Jangan pernah menggunakan tag mutable seperti `:latest` saat deploy dari CI ke Kubernetes/Cloud Run. Gunakan digest SHA-256 (`ghcr.io/org/antrerapi@sha256:...`) yang sudah ditandatangani oleh `cosign`.

> [!WARNING]
> **Jebakan:** Menyimpan token GHCR atau cloud service account JSON jangka panjang di GitHub Secrets meningkatkan risiko kebocoran. Gunakan `id-token: write` (OIDC federation) agar token hanya berumur beberapa menit.

---

## Contoh Kode & Uji Lokal

Proyek [kode/antrerapi-cicd](kode/antrerapi-cicd/src/cicd-gate.service.ts) memodelkan evaluasi gerbang CI/CD:
- [cicd-gate.service.ts](kode/antrerapi-cicd/src/cicd-gate.service.ts) & [cicd-gate.controller.ts](kode/antrerapi-cicd/src/cicd-gate.controller.ts): Memeriksa coverage modul `booking` & `billing` (`>= 70%`), audit CVE `critical`/`high`, keberadaan SBOM + signature `cosign`, serta deteksi secret hardcoded.

Jalankan pengujian modul ini di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

---

## Hubungan ke Capstone AntreRapi

Pada [Capstone SaaS Booking](../../capstone-saas-booking/README.md), pola di modul ini mewujudkan Acceptance Criteria M4: pipeline GitHub Actions dengan coverage `>= 70%` untuk Booking & Billing, CodeQL, `pnpm audit`, SBOM, push ke GHCR, dan signature cosign.

---

## Latihan Mandiri

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/`, lalu jalankan dengan `node --test <NamaFile>.test.ts`:

1. **Latihan 1 — Coverage Gate:** Tolak pipeline jika coverage modul `booking` atau `billing` di bawah `70%`. (Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md))
2. **Latihan 2 — Audit CVE Policy:** Gagal otomatis jika terdapat CVE `high` atau `critical` yang belum memiliki waiver valid. (Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md))
3. **Latihan 3 — SBOM & Cosign Verify:** Pastikan setiap artefak rilis memiliki file SBOM dan signature `cosign` dengan referensi digest `sha256:`. (Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md))
4. **Latihan 4 — SemVer Release Tag:** Validasi format tag rilis `vMAJOR.MINOR.PATCH` sebelum menerbitkan release notes. (Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md))

---

## Checkpoint Capstone

- [x] Gerbang coverage >= 70%, audit CVE, SBOM, dan verifikasi cosign siap diterapkan pada [Capstone SaaS Booking M4](../../capstone-saas-booking/README.md).

---

← [42 · Containerization & Local Development](../42-containerization-dan-local-development/README.md) · [Bagian V](../README.md) · [Silabus](../../../SILABUS.md) · [44 · Observability](../44-observability/README.md) →
