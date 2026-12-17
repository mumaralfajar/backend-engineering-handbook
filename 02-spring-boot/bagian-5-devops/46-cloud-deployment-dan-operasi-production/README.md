# Modul 46 — Cloud Deployment & Operasi Production di Spring Boot

<!-- Prasyarat & target belajar -->
> **Prasyarat:** [Modul 45 — Kubernetes](../45-kubernetes/README.md) · **Target:** Men-deploy aplikasi Spring Boot ke AWS EKS + RDS PostgreSQL + MSK + Secrets Manager via Terraform, memahami regulasi on-prem perbankan OJK, serta menerapkan [Zero-Downtime Deployment](../../../05-lampiran/glosarium.md#zero-downtime-deployment), migrasi [Expand/Contract](../../../05-lampiran/glosarium.md#expand-contract), dan runbook Disaster Recovery.

---

## AWS EKS, Terraform, IAM Role, & Regulasi Perbankan On-Prem

Di industri perbankan Indonesia, klaster production inti umumnya berjalan on-prem (seperti OpenShift) mengikuti ketentuan penempatan data & sistem elektronik OJK/BI, sementara AWS EKS + RDS PostgreSQL + MSK + Secrets Manager dipakai sebagai lingkungan cloud terkelola:
- **Terraform & Peringatan Biaya:** Terraform mendefinisikan VPC, EKS, RDS, MSK, dan Secrets Manager secara deklaratif. Selalu sertakan perintah `terraform destroy` pada panduan latihan cloud agar biaya lab tidak membengkak.
- **[Secret Management](../../../05-lampiran/glosarium.md#secret-management) via IAM Role:** Pod di EKS membaca secret dari AWS Secrets Manager menggunakan **IRSA** (*IAM Roles for Service Accounts*) atau **EKS Pod Identity**—tanpa static `AWS_ACCESS_KEY_ID` di `.env`.

```mermaid
flowchart LR
    EKS["AWS EKS (IRSA / Pod Identity)"] --> RDS["RDS PostgreSQL (PITR Backup)"]
    EKS --> MSK["Amazon MSK (Kafka)"]
    SM["AWS Secrets Manager"] -. "IAM Role" .-> EKS
```

---

## Zero-Downtime, Expand/Contract, Feature Flags, & Disaster Recovery

1. **Migrasi Database [Expand/Contract](../../../05-lampiran/glosarium.md#expand-contract):** Saat memecah kolom `full_name` menjadi `first_name` dan `last_name` di tabel nasabah:
   - **Rilis 1 (Expand):** Tambah `first_name` & `last_name` (nullable), aplikasi menulis ke kedua kolom.
   - **Rilis 2 (Contract):** Baru hapus `full_name` setelah seluruh replika lama berhenti.
2. **[Blue-Green Deployment](../../../05-lampiran/glosarium.md#blue-green-deployment) / [Canary Release](../../../05-lampiran/glosarium.md#canary-release) & [Rollback](../../../05-lampiran/glosarium.md#rollback):** Pastikan [Graceful Shutdown](../../../05-lampiran/glosarium.md#graceful-shutdown) aktif di setiap rollout.
3. **Feature Flags:** Aktifkan fitur baru secara bertahap per cabang tanpa redeploy.
4. **Backup, DR, & Runbook:** Target Bank Kenari adalah **RPO <= 15 menit** (WAL archiving/snapshot) dan **RTO <= 1 jam**, diverifikasi dengan *restore drill* dan runbook untuk skenario EOD gagal maupun Kafka mati.

> [!IMPORTANT]
> **Di production:** Latih *restore drill* PostgreSQL ke titik waktu tertentu (*Point-in-Time Recovery*) secara berkala; backup yang tidak pernah diuji restore-nya sama dengan tidak punya backup.

> [!WARNING]
> **Jebakan:** Menjalankan `DROP COLUMN full_name` pada rilis yang sama saat kode baru masih berdampingan dengan Pod versi lama selama rolling update akan langsung menyebabkan `PSQLException` pada Pod versi lama.

---

## Contoh Kode & Uji Lokal

Proyek [kode/bank-cloud](kode/bank-cloud/src/main/java/com/example/belajar/cloud/CloudOpsController.java) mengimplementasikan:
- [CloudOpsController.java](kode/bank-cloud/src/main/java/com/example/belajar/cloud/CloudOpsController.java): Endpoint `/api/v1/cloud/migrations/check` (validator Expand/Contract), `/api/v1/cloud/eod/lock` (ShedLock per `businessDate`), `/api/v1/cloud/dr/check-rpo-rto` (`RPO <= 15m`, `RTO <= 60m`), dan `/api/v1/cloud/flags/{key}`.

Jalankan pengujian modul ini di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

---

## Hubungan ke Capstone Bank Kenari

Pada [Capstone Core Banking](../../capstone-core-banking/README.md), modul ini mewujudkan Acceptance Criteria M4: Terraform AWS (EKS, RDS, MSK, Secrets Manager + `terraform destroy`), migrasi expand/contract `full_name`, batch EOD tunggal di Kubernetes, serta runbook restore PITR, EOD gagal, dan Kafka mati.

---

## Latihan Mandiri

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/`, lalu jalankan dengan Java single-file launcher (`java -ea <NamaFile>.java`):

1. **Latihan 1 — Expand/Contract Migration Guard:** Tolak SQL destruktif (`DROP COLUMN`, `RENAME COLUMN`) pada fase Expand. (Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md))
2. **Latihan 2 — ShedLock EOD Coordinator:** Pastikan dua replika aplikasi tidak menjalankan EOD pada `businessDate` yang sama. (Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md))
3. **Latihan 3 — RPO & RTO Compliance Check:** Validasi metrik latihan restore drill terhadap target RPO <= 15 menit dan RTO <= 60 menit. (Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md))
4. **Latihan 4 — Feature Flag Rollout Guard:** Evaluasi aktivasi fitur berdasarkan cabang pilot Bank Kenari (`901`). (Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md))

---

## Checkpoint Capstone

- [x] Migrasi expand/contract, ShedLock EOD, verifikasi RPO/RTO, dan runbook operasi siap diterapkan pada [Capstone Mini Core Banking M4](../../capstone-core-banking/README.md).

---

← [45 · Kubernetes](../45-kubernetes/README.md) · [Bagian V](../README.md) · [Silabus](../../../SILABUS.md) · [47 · Integrasi Layanan Indonesia](../../bagian-6-integrasi/47-integrasi-layanan-indonesia/README.md) →
