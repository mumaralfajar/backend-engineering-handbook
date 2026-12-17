# Modul 45 — Kubernetes di ASP.NET Core

<!-- Prasyarat & target belajar -->
> **Prasyarat:** [Modul 44 — Observability](../44-observability/README.md) · **Target:** Men-deploy monolith Mini ERP dan `inventory-service` ke [Kubernetes](../../../05-lampiran/glosarium.md#kubernetes) lokal (`kind` / Docker Desktop) dengan [Helm](../../../05-lampiran/glosarium.md#helm) chart, [Probe](../../../05-lampiran/glosarium.md#probe), [HPA](../../../05-lampiran/glosarium.md#hpa), [Rolling Update](../../../05-lampiran/glosarium.md#rolling-update) tanpa downtime, serta [GitOps](../../../05-lampiran/glosarium.md#gitops) Argo CD.

---

## Arsitektur Kubernetes, Probe, HPA, & Rolling Update

Pada klaster [Kubernetes](../../../05-lampiran/glosarium.md#kubernetes), setiap service (monolith `minierp-api` dan `inventory-service`) dijalankan sebagai `Deployment` di dalam [Pod](../../../05-lampiran/glosarium.md#pod) non-root dengan:
1. **`livenessProbe` & `readinessProbe`:** Mengarah ke `/health/live` dan `/health/ready`.
2. **Resource Request & Limit:** Mencegah OOMKilled atau noisy neighbor di node lokal.
3. **[Rolling Update](../../../05-lampiran/glosarium.md#rolling-update) (`maxUnavailable: 0`, `maxSurge: 1`) & [Graceful Shutdown](../../../05-lampiran/glosarium.md#graceful-shutdown):** Memastikan Pod baru berstatus `Ready` terlebih dahulu sebelum Pod lama dimatikan (`error rate < 1%` selama load test).
4. **[HPA](../../../05-lampiran/glosarium.md#hpa):** Menskalakan jumlah replika (`minReplicas >= 2`) saat beban CPU naik.

```mermaid
flowchart LR
    ING["Ingress / YARP"] --> SVC1["Service: minierp-api"]
    ING --> SVC2["Service: inventory-service"]
    SVC1 --> P1["Pod minierp-api (Probe + HPA)"]
    SVC2 --> P2["Pod inventory-service (Probe + HPA)"]
```

---

## Helm Chart, Argo CD, & Aspire ke Kubernetes

- **ConfigMap & Secret:** Konfigurasi umum disimpan di `ConfigMap`, sedangkan connection string dan secret key masuk ke `Secret` (bukan plaintext di `values.yaml`).
- **[Helm](../../../05-lampiran/glosarium.md#helm) & [GitOps](../../../05-lampiran/glosarium.md#gitops) Argo CD:** Manifest Mini ERP dikemas dalam Helm chart (`values-local.yaml` untuk `kind`/Docker Desktop) lalu disinkronkan oleh Argo CD.
- **Publish dari Aspire ke Kubernetes:** Alat seperti `aspirate` atau `azd` dapat men-generate manifest Kubernetes langsung dari definisi `AppHost`.

> [!IMPORTANT]
> **Di production:** Tetapkan `maxUnavailable: 0` dan `readinessProbe` yang akurat pada Deployment Kubernetes agar rolling update tidak pernah menjatuhkan request yang sedang masuk.

> [!WARNING]
> **Jebakan:** Menggunakan `imagePullPolicy: Always` dengan image lokal di `kind` atau tag `:latest` akan memicu `ErrImagePull` karena Kubernetes mencoba menarik image dari Docker Hub alih-alih memakai image yang sudah di-load ke cluster.

---

## Contoh Kode & Uji Lokal

Proyek [kode/ErpK8s.slnx](kode/ErpK8s.slnx) mengimplementasikan:
- [Program.cs](kode/src/Belajar.K8sApi/Program.cs): Endpoint `POST /api/v1/k8s/validate` untuk memverifikasi probe `/health/live` & `/health/ready`, `maxUnavailable == 0`, `resources.limits`, `runAsNonRoot`, dan `minReplicas >= 2`.
- [K8sIntegrationTests.cs](kode/tests/Belajar.K8sApi.Tests/K8sIntegrationTests.cs): Uji validasi manifest yang memenuhi syarat vs manifest tidak aman.

Jalankan pengujian modul ini di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

---

## Hubungan ke Capstone Mini ERP Manufaktur

Pada [Capstone Mini ERP Manufaktur](../../capstone-erp-manufaktur/README.md), modul ini mewujudkan `M4-F04`: Helm chart untuk cluster Kubernetes lokal (`kind`/Docker Desktop) serta rolling update dengan error rate < 1%.

---

## Latihan Mandiri

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/`, lalu jalankan dengan `dotnet run .\<NamaFile>.cs`:

1. **Latihan 1 — Probe & Limit Guard:** Validasi `livenessProbe`, `readinessProbe`, dan `resources.limits`. (Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md))
2. **Latihan 2 — Rolling Update Error Budget:** Verifikasi bahwa tingkat error saat rolling update tetap `< 1%`. (Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md))
3. **Latihan 3 — HPA Target Replica Calc:** Hitung target replika HPA dalam batas `2..8`. (Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md))
4. **Latihan 4 — Helm Chart Security Lint:** Pastikan `values.yaml` memakai `runAsNonRoot: true` dan digest `@sha256:`. (Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md))

---

## Checkpoint Capstone

- [x] Helm chart, probe, HPA, dan strategi rolling update siap diterapkan pada [Capstone Mini ERP Manufaktur M4](../../capstone-erp-manufaktur/README.md).

---

← [44 · Observability](../44-observability/README.md) · [Bagian V](../README.md) · [Silabus](../../../SILABUS.md) · [46 · Cloud Deployment & Operasi Production](../46-cloud-deployment-dan-operasi-production/README.md) →
