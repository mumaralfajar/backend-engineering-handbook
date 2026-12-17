# Modul 45 — Kubernetes di Spring Boot

<!-- Prasyarat & target belajar -->
> **Prasyarat:** [Modul 44 — Observability](../44-observability/README.md) · **Target:** Men-deploy aplikasi Spring Boot ke [Kubernetes](../../../05-lampiran/glosarium.md#kubernetes) dengan probe Actuator, resource request/limit, [HPA](../../../05-lampiran/glosarium.md#hpa), [Helm](../../../05-lampiran/glosarium.md#helm) chart, [GitOps](../../../05-lampiran/glosarium.md#gitops) Argo CD, serta memahami kebijakan OpenShift di perbankan.

---

## Arsitektur Kubernetes, Probe Actuator, & Graceful Shutdown

Pada klaster [Kubernetes](../../../05-lampiran/glosarium.md#kubernetes), aplikasi Spring Boot stateless dijalankan sebagai `Deployment` dengan minimal 2 replika [Pod](../../../05-lampiran/glosarium.md#pod) di belakang `Service` dan `Ingress` / Gateway API (TLS):
1. **[Probe](../../../05-lampiran/glosarium.md#probe) Actuator:**
   - `livenessProbe`: `/actuator/health/liveness` (restart Pod bila JVM macet/deadlock).
   - `readinessProbe`: `/actuator/health/readiness` (cabut Pod dari Service load balancer bila PostgreSQL/Kafka tidak siap atau Pod sedang shutdown).
2. **[Graceful Shutdown](../../../05-lampiran/glosarium.md#graceful-shutdown) & [Rolling Update](../../../05-lampiran/glosarium.md#rolling-update):** Set `server.shutdown=graceful` dan `terminationGracePeriodSeconds: 30` agar saat rolling update, request transfer yang sedang berjalan selesai tuntas tanpa error ke client.
3. **Resource Request/Limit & [HPA](../../../05-lampiran/glosarium.md#hpa):** Tetapkan batas memori JVM (`-XX:MaxRAMPercentage=75.0`) selaras dengan `resources.limits.memory` container agar tidak terkena *OOMKilled*.

```mermaid
flowchart LR
    ING["Ingress / Gateway API (TLS)"] --> SVC["Service: corebanking-app"]
    SVC --> POD1["Pod 1 (Readiness + Liveness)"]
    SVC --> POD2["Pod 2 (Readiness + Liveness)"]
    HPA["HPA (Min 2..Max 8 Replika)"] -. "Scale CPU" .-> POD2
```

---

## Helm Chart, Argo CD GitOps, & Catatan OpenShift Bank

- **[Helm](../../../05-lampiran/glosarium.md#helm) & [GitOps](../../../05-lampiran/glosarium.md#gitops):** Gunakan satu Helm chart dengan `values-local.yaml` (kind/Docker Desktop) dan `values-eks.yaml`, lalu sinkronkan secara deklaratif memakai Argo CD.
- **Catatan OpenShift untuk Lingkungan Bank:** Banyak bank di Indonesia menjalankan Red Hat OpenShift on-prem karena regulasi penempatan data. Di OpenShift, SCC `restricted-v2` menjalankan container dengan **arbitrary random non-root UID** (bukan UID tetap `1000`). Pastikan direktori kerja `/app` dan `/tmp` memiliki permission grup `0` (`chmod g+rwX`) agar proses JVM tetap bisa menulis file temporary.

> [!IMPORTANT]
> **Di production:** Untuk batch EOD di Kubernetes yang berjalan pada 2 replika atau lebih, pastikan ada kunci terdistribusi (ShedLock) atau jalankan sebagai Kubernetes `CronJob` tunggal agar bunga harian tidak pernah dihitung ganda.

> [!WARNING]
> **Jebakan:** Tidak menyelaraskan `-Xmx` / `MaxRAMPercentage` dengan `resources.limits.memory` pada container Spring Boot sering memicu *OOMKilled* saat GC atau lonjakan beban karena JVM mengira ia memiliki seluruh RAM node host.

---

## Contoh Kode & Uji Lokal

Proyek [kode/bank-k8s](kode/bank-k8s/src/main/java/com/example/belajar/k8s/K8sPolicyController.java) menyediakan validator manifest Kubernetes:
- [K8sPolicyController.java](kode/bank-k8s/src/main/java/com/example/belajar/k8s/K8sPolicyController.java): Endpoint `POST /api/v1/k8s/validate` yang memeriksa minimal `2` replika, probe Actuator liveness & readiness, `terminationGracePeriodSeconds >= 30`, `runAsNonRoot`, `resources.limits`, serta dukungan random UID OpenShift.

Jalankan pengujian modul ini di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

---

## Hubungan ke Capstone Bank Kenari

Pada [Capstone Core Banking](../../capstone-core-banking/README.md), modul ini mewujudkan Acceptance Criteria M4: Helm chart `values-local.yaml` & `values-eks.yaml`, probe Actuator, `terminationGracePeriodSeconds`, HPA, rolling update zero-downtime, dan catatan OpenShift.

---

## Latihan Mandiri

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/`, lalu jalankan dengan Java single-file launcher (`java -ea <NamaFile>.java`):

1. **Latihan 1 — Actuator Probe Validator:** Validasi bahwa liveness dan readiness memakai endpoint Actuator terpisah serta `terminationGracePeriodSeconds >= 30`. (Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md))
2. **Latihan 2 — OpenShift UID Guard:** Verifikasi konfigurasi permission grup `0` dan `runAsNonRoot` untuk kompatibilitas SCC OpenShift. (Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md))
3. **Latihan 3 — HPA Replica Calculator:** Hitung target replika HPA dalam batas `minReplicas >= 2` hingga `maxReplicas`. (Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md))
4. **Latihan 4 — EOD Single-Run Guard:** Pastikan hanya satu eksekusi EOD per `businessDate` walau ada 2 replika Pod aktif. (Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md))

---

## Checkpoint Capstone

- [x] Helm chart, probe Actuator, graceful shutdown, HPA, dan kompatibilitas OpenShift siap diterapkan pada [Capstone Mini Core Banking M4](../../capstone-core-banking/README.md).

---

← [44 · Observability](../44-observability/README.md) · [Bagian V](../README.md) · [Silabus](../../../SILABUS.md) · [46 · Cloud Deployment & Operasi Production](../46-cloud-deployment-dan-operasi-production/README.md) →
