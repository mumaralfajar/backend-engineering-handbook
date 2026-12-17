# Modul 46 — Cloud Deployment & Operasi Production di NestJS

<!-- Prasyarat & target belajar -->
> **Prasyarat:** [Modul 45 — Kubernetes](../45-kubernetes/README.md) · **Target:** Men-deploy AntreRapi ke GCP Cloud Run + Cloud SQL dengan Terraform, melakukan [Zero-Downtime Deployment](../../../05-lampiran/glosarium.md#zero-downtime-deployment) dan migrasi [Expand/Contract](../../../05-lampiran/glosarium.md#expand-contract), [Rollback](../../../05-lampiran/glosarium.md#rollback), [Secret Management](../../../05-lampiran/glosarium.md#secret-management), serta menyiapkan runbook insiden.

---

## Arsitektur Cloud Run, Cloud SQL, & Terraform

Untuk startup seperti PT Antre Rapi Nusantara, **GCP Cloud Run** menawarkan biaya mendekati nol saat idle (*scale-to-zero* atau `min_instances = 1` untuk API) dan pemisahan beban:
- **Cloud Run Service:** Menjalankan `api` (HTTP + WebSocket/SSE dengan session affinity).
- **Cloud Run Worker Pool:** Menjalankan `worker` BullMQ, `notification-service`, dan `billing-service` yang terhubung ke Memorystore Redis, Cloud SQL PostgreSQL, serta Pub/Sub/NATS.
- **Terraform & Secret Manager:** Seluruh infrastruktur dideklarasikan sebagai kode (*Infrastructure as Code*), sedangkan kredensial dibaca dari Secret Manager—tidak pernah di-commit ke Git atau Terraform state plaintext.

```mermaid
flowchart LR
    USR["Pengguna / Widget"] --> CR["Cloud Run Service (API)"]
    CR --> SQL["Cloud SQL (PostgreSQL)"]
    CR --> MEM["Memorystore (Redis)"]
    WP["Cloud Run Worker Pool"] --> MEM
    SM["Secret Manager (BR-40)"] -. "Inject Secret" .-> CR
    SM -. "Inject Secret" .-> WP
```

---

## Zero-Downtime, Expand/Contract, Feature Flags, & Runbook Insiden

1. **Migrasi Database [Expand/Contract](../../../05-lampiran/glosarium.md#expand-contract):**
   - **Expand:** Tambah kolom baru (nullable/default) dan jalankan job migrasi **sebelum** revisi Cloud Run baru menerima trafik.
   - **Migrate:** Backfill data lama dan dual-write bila perlu.
   - **Contract:** Hapus kolom lama baru setelah seluruh revisi lama dihentikan. Jangan pernah me-`DROP COLUMN` atau `RENAME COLUMN` langsung di satu rilis!
2. **[Blue-Green Deployment](../../../05-lampiran/glosarium.md#blue-green-deployment) / [Canary Release](../../../05-lampiran/glosarium.md#canary-release) & [Rollback](../../../05-lampiran/glosarium.md#rollback):** Cloud Run menyimpan revisi immutable (`rev-001`, `rev-002`). Jika error rate naik, trafik langsung dialihkan 100% kembali ke revisi sebelumnya dalam hitungan detik.
3. **Feature Flags & Secret Tenant (`BR-40`):** Nyalakan fitur baru per tenant tanpa redeploy; kredensial gateway tenant dienkripsi dengan envelope encryption dan API hanya mengembalikan 4 karakter terakhir (`****1234`).
4. **Runbook & Incident Response (`BR-38`):** Siapkan prosedur tertulis untuk restore Cloud SQL, rotasi master key, dan notifikasi kebocoran data maksimal **3 × 24 jam** sesuai UU PDP.

> [!IMPORTANT]
> **Di production:** Jalankan `prisma migrate deploy` sebagai Cloud Run Job terpisah sebelum mengalihkan trafik ke revisi baru, dan verifikasi setiap skrip migrasi aman terhadap kode versi sebelumnya yang masih melayani trafik.

> [!WARNING]
> **Jebakan:** Melakukan `DROP COLUMN` atau mengubah tipe kolom secara destruktif sebelum revisi aplikasi lama berhenti akan langsung memicu error 500 pada request yang sedang berjalan menuju revisi lama.

---

## Contoh Kode & Uji Lokal

Proyek [kode/antrerapi-cloud](kode/antrerapi-cloud/src/cloud-ops.service.ts) memodelkan operasi production:
- [cloud-ops.service.ts](kode/antrerapi-cloud/src/cloud-ops.service.ts) & [cloud-ops.controller.ts](kode/antrerapi-cloud/src/cloud-ops.controller.ts): Validator migrasi Expand/Contract, manajemen revisi Cloud Run + rollback instan, feature flag per tenant, serta masking kredensial gateway `BR-40`.

Jalankan pengujian modul ini di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

---

## Hubungan ke Capstone AntreRapi

Pada [Capstone SaaS Booking](../../capstone-saas-booking/README.md), modul ini mewujudkan Acceptance Criteria M4: Terraform Cloud Run + worker pool + Cloud SQL + Secret Manager, migrasi expand/contract sebagai job terpisah, demo rollback revisi Cloud Run, serta runbook restore, rotasi secret, dan insiden `BR-38`.

---

## Latihan Mandiri

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/`, lalu jalankan dengan `node --test <NamaFile>.test.ts`:

1. **Latihan 1 — Expand/Contract Guard:** Tolak SQL migrasi destruktif (`DROP COLUMN`, `RENAME COLUMN`) pada fase rilis aktif. (Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md))
2. **Latihan 2 — Tenant Feature Flag:** Evaluasi flag fitur bertahap per tenant (`tenantSlug`) dengan fallback global. (Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md))
3. **Latihan 3 — Cloud Run Rollback:** Simulasikan pengalihan trafik 100% dari revisi bermasalah kembali ke revisi stabil sebelumnya. (Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md))
4. **Latihan 4 — Envelope Secret Mask (`BR-40`):** Masking kredensial gateway agar API hanya mengembalikan 4 karakter terakhir. (Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md))

---

## Checkpoint Capstone

- [x] Migrasi expand/contract, rollback Cloud Run, masking secret `BR-40`, dan runbook insiden `BR-38` siap diterapkan pada [Capstone SaaS Booking M4](../../capstone-saas-booking/README.md).

---

← [45 · Kubernetes](../45-kubernetes/README.md) · [Bagian V](../README.md) · [Silabus](../../../SILABUS.md) · [47 · Integrasi Layanan Indonesia](../../bagian-6-integrasi/47-integrasi-layanan-indonesia/README.md) →
