# Modul 45 — Kubernetes di NestJS

<!-- Prasyarat & target belajar -->
> **Prasyarat:** [Modul 44 — Observability](../44-observability/README.md) · **Target:** Men-deploy aplikasi NestJS ke [Kubernetes](../../../05-lampiran/glosarium.md#kubernetes) dengan pemisahan Deployment API dan worker BullMQ, [Probe](../../../05-lampiran/glosarium.md#probe), resource request/limit, [HPA](../../../05-lampiran/glosarium.md#hpa), [Helm](../../../05-lampiran/glosarium.md#helm), dan [GitOps](../../../05-lampiran/glosarium.md#gitops) Argo CD.

---

## Arsitektur Cluster, Deployment API vs Worker BullMQ, & Probe

Pada sistem produksi AntreRapi, menjalankan HTTP API dan worker antrean BullMQ di dalam satu [Pod](../../../05-lampiran/glosarium.md#pod) yang sama membuat lonjakan job pengiriman pengingat WhatsApp ikut membebani CPU/memori endpoint booking publik.

Oleh karena itu, manifest [Kubernetes](../../../05-lampiran/glosarium.md#kubernetes) memisahkan keduanya:
1. **Deployment `antrerapi-api`:** Melayani trafik HTTP via Service + Ingress/Gateway API, dilengkapi `livenessProbe` (`/health/live`), `readinessProbe` (`/health/ready`), dan [HPA](../../../05-lampiran/glosarium.md#hpa) berdasarkan CPU/request.
2. **Deployment `antrerapi-worker`:** Menjalankan consumer BullMQ secara terpisah tanpa membuka port HTTP publik, di-scale berdasarkan kedalaman antrean (*queue depth*) atau CPU.

```mermaid
flowchart LR
    ING["Ingress / Gateway API (TLS)"] --> SVC["Service: antrerapi-api"]
    SVC --> API["Deployment: antrerapi-api (HPA 2..10)"]
    API -- "Enqueue Job" --> REDIS["Redis (BullMQ)"]
    WRK["Deployment: antrerapi-worker (HPA 1..6)"] -- "Consume Job" --> REDIS
```

---

## ConfigMap, Secret, Resource Limits, Helm, & Argo CD

- **ConfigMap & Secret:** Variabel non-sensitif (`NODE_ENV`, `PORT`) masuk ke `ConfigMap`, sedangkan kredensial database dan master key disimpan di `Secret` (atau disinkronkan dari Secret Manager).
- **Resource Request/Limit & SecurityContext:** Wajib menetapkan `resources.requests` dan `resources.limits` (mencegah satu pod menghabiskan memori node) serta `runAsNonRoot: true`.
- **[Rolling Update](../../../05-lampiran/glosarium.md#rolling-update) & [Graceful Shutdown](../../../05-lampiran/glosarium.md#graceful-shutdown):** Atur `terminationGracePeriodSeconds: 30` agar pod sempat menyelesaikan request/job sebelum dimatikan.
- **[Helm](../../../05-lampiran/glosarium.md#helm) & [GitOps](../../../05-lampiran/glosarium.md#gitops) (Argo CD):** Kemas manifest menjadi Helm chart dengan `values-local.yaml` dan `values-prod.yaml`, lalu biarkan Argo CD menyinkronkan perubahan deklaratif dari Git.

> [!IMPORTANT]
> **Di production:** Jangan lupa mengatur `readinessProbe` pada endpoint yang benar-benar mengecek koneksi database (`GET /health/ready`). Jika hanya mengembalikan `200 OK` statis, Kubernetes akan mengirim trafik ke pod baru sebelum koneksi Prisma/Redis siap.

> [!WARNING]
> **Jebakan:** Menjalankan migrasi database `prisma migrate deploy` di `entrypoint` setiap replika pod saat startup memicu race condition ketika HPA menambah 5 pod bersamaan. Jalankan migrasi sebagai Kubernetes `Job` atau `Helm pre-upgrade hook` tunggal.

---

## Contoh Kode & Uji Lokal

Proyek [kode/antrerapi-k8s](kode/antrerapi-k8s/src/k8s-manifest.service.ts) menyediakan validator konfigurasi Kubernetes & Helm:
- [k8s-manifest.service.ts](kode/antrerapi-k8s/src/k8s-manifest.service.ts) & [k8s-manifest.controller.ts](kode/antrerapi-k8s/src/k8s-manifest.controller.ts): Memeriksa pemisahan workload `api` vs `worker`, keberadaan `livenessProbe`/`readinessProbe`, `resources.limits`, `runAsNonRoot: true`, dan batas `HPA` (`minReplicas >= 2`).

Jalankan pengujian modul ini di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

---

## Hubungan ke Capstone AntreRapi

Pada [Capstone SaaS Booking](../../capstone-saas-booking/README.md), modul ini mewujudkan Acceptance Criteria M4: Helm chart yang memisahkan Deployment API dan worker BullMQ beserta probe, resource request/limit, dan HPA.

---

## Latihan Mandiri

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/`, lalu jalankan dengan `node --test <NamaFile>.test.ts`:

1. **Latihan 1 — Deployment Guard:** Validasi spesifikasi Pod/Deployment agar wajib punya `livenessProbe`, `readinessProbe`, `resources.limits`, dan `runAsNonRoot: true`. (Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md))
2. **Latihan 2 — HPA Scaling Calculator:** Hitung target replika HPA berdasarkan rata-rata utilisasi CPU terhadap target 70% dalam batas `minReplicas..maxReplicas`. (Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md))
3. **Latihan 3 — Worker & API Split:** Tolak konfigurasi jika worker BullMQ berjalan di dalam container yang sama dengan API publik. (Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md))
4. **Latihan 4 — Helm Values Validator:** Validasi `values.yaml` agar tidak mengizinkan tag `:latest` maupun secret plaintext. (Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md))

---

## Checkpoint Capstone

- [x] Pemisahan Deployment API & worker BullMQ, probe, HPA, dan Helm values siap diterapkan pada [Capstone SaaS Booking M4](../../capstone-saas-booking/README.md).

---

← [44 · Observability](../44-observability/README.md) · [Bagian V](../README.md) · [Silabus](../../../SILABUS.md) · [46 · Cloud Deployment & Operasi Production](../46-cloud-deployment-dan-operasi-production/README.md) →
