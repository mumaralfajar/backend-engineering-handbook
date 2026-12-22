# Modul 45 — Kubernetes di ASP.NET Core

> **Track:** ASP.NET Core (C#) · **Bagian V:** DevOps & operasi · **Level:** Lanjut · **Estimasi:** ±8 jam
>
> **Prasyarat:** [Modul 44 · Observability](../44-observability/README.md)

Di modul sebelumnya, Anda sudah menyiapkan aplikasi **PT Jati Rekaan Furnitama** agar bisa diamati lewat log, metric, trace, dan endpoint health check terpisah (`/health/live` serta `/health/ready`). Sekarang tantangannya bergeser ke operasi harian: bagaimana menjalankan monolith `minierp-api` dan `inventory-service` secara konsisten di lebih dari satu [replica](../../../05-lampiran/glosarium.md#replica), mengganti versi image tanpa memutus transaksi pembelian atau reservasi stok yang sedang berjalan, menambah kapasitas otomatis saat beban melonjak, dan mengelola seluruh konfigurasi itu secara deklaratif agar tidak bergantung pada ingatan satu engineer.

Modul ini membedah arsitektur [Kubernetes](../../../05-lampiran/glosarium.md#kubernetes) dari sudut pandang backend developer ASP.NET Core .NET 10: anatomi `Deployment`, [Pod](../../../05-lampiran/glosarium.md#pod), `Service`, dan [Ingress](../../../05-lampiran/glosarium.md#ingress); peran ketiga [probe](../../../05-lampiran/glosarium.md#probe); pembatasan CPU/memori dan container non-root; mekanisme [rolling update](../../../05-lampiran/glosarium.md#rolling-update) beserta [graceful shutdown](../../../05-lampiran/glosarium.md#graceful-shutdown); perhitungan [HPA](../../../05-lampiran/glosarium.md#hpa); pengemasan manifest dengan [Helm](../../../05-lampiran/glosarium.md#helm) dan [GitOps](../../../05-lampiran/glosarium.md#gitops) Argo CD; hingga jalur publikasi dari [Aspire](../../../05-lampiran/glosarium.md#aspire). Perlu dicatat sejak awal bahwa folder `kode/` dan `solusi/` di modul ini adalah **lab simulasi offline** (validator HTTP berbasis Minimal API dan skrip C# mandiri), bukan cluster Kubernetes hidup. Pemisahan antara simulasi lokal dan infrastruktur production akan kita tegaskan di sepanjang materi.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Merancang topologi dasar workload ASP.NET Core (`minierp-api` dan `inventory-service`) di Kubernetes yang mencakup `Deployment`, `Service`, `Ingress`, `ConfigMap`, dan `Secret` beserta alasan pemisahan setiap resource.
2. Membedakan fungsi `startupProbe`, `livenessProbe`, dan `readinessProbe` pada image .NET chiseled non-root, serta mencegah restart loop akibat pengecekan dependency eksternal di `livenessProbe`.
3. Menentukan `resources.requests`, `resources.limits`, `securityContext` non-root, dan strategi `RollingUpdate` (`maxUnavailable: 0`, `maxSurge: 1`) yang menjaga tingkat error di bawah `1%` selama pergantian versi.
4. Menghitung target replika [HPA](../../../05-lampiran/glosarium.md#hpa) berdasarkan rasio utilisasi CPU dan batas `minReplicas`–`maxReplicas`, sekaligus mengidentifikasi bottleneck di luar Pod seperti connection pool database.
5. Menjelaskan alur pengemasan manifest dengan Helm chart (`values-local.yaml` vs lingkungan production), rekonsiliasi deklaratif lewat Argo CD, serta opsi generate manifest dari Aspire.
6. Menguji aturan keamanan dan ketersediaan spesifikasi Kubernetes secara otomatis menggunakan endpoint validator dan integration test di [kode/ErpK8s.slnx](kode/ErpK8s.slnx) serta empat skrip latihan mandiri.

## Konsep

### Masalah yang diselesaikan

Saat **PT Jati Rekaan Furnitama** hanya menjalankan satu container `minierp-api` di satu mesin, tiga masalah cepat muncul: deploy versi baru memutus permintaan Goods Receipt (GR) dengan `502 Bad Gateway`, beban puncak pagi hari membuat CPU mentok sementara kapasitas malam menganggur, dan proses yang macet tidak otomatis diganti.

Kubernetes mengatasinya lewat model **desired state** dan loop rekonsiliasi. Tim mendeklarasikan kondisi akhir dalam manifest YAML atau Helm chart — misalnya dua replica `minierp-api` non-root dari digest tertentu dengan batas memori jelas dan readiness probe aktif — lalu control plane terus menjaga agar kondisi aktual cluster cocok dengan deklarasi tersebut.

### Batas lab offline vs infrastruktur production

Penting untuk membedakan kode yang dieksekusi di repositori ini dari infrastruktur cluster sungguhan:

| Aspek | Lab offline (`kode/` & `solusi/`) | Infrastruktur live / production |
|---|---|---|
| Validasi | Endpoint `POST /api/v1/k8s/validate` di `Belajar.K8sApi` menguji rule JSON (`K8sDeploymentSpec`) | `kube-apiserver`, Pod Security Admission, Kyverno, OPA Gatekeeper |
| Runtime | Hanya butuh .NET 10 SDK (tanpa Docker/Kubernetes) | Cluster lokal (`kind` / Docker Desktop) atau AKS, EKS, GKE |
| Packaging & CD | `HelmChartSecurityLint.cs` memeriksa teks YAML minimal | `helm lint`, `helm template`, `helm upgrade --install`, Argo CD |
| Load & HPA | Rumus deterministik `HpaTargetReplicaCalc.cs` & `RollingUpdateErrorBudget.cs` | Metrics Server, Prometheus Adapter/KEDA, load generator k6 |
| Observability & Secret | Di luar lab ini (dibahas di Modul 44 & 46) | OTLP Collector / Grafana LGTM, External Secrets / Key Vault |

Dengan pemisahan ini, seluruh automated test repositori tetap cepat dan deterministik di laptop tanpa cloud subscription. Setelah aturan dasarnya kuat, Anda menerapkannya ke cluster lokal atau cloud terkelola di [Modul 46](../46-cloud-deployment-dan-operasi-production/README.md).

### Arsitektur Deployment, Pod, Service, dan Ingress

Di Kubernetes, Anda hampir tidak pernah membuat [Pod](../../../05-lampiran/glosarium.md#pod) secara langsung untuk aplikasi web. Pod bersifat fana (ephemeral): saat [node](../../../05-lampiran/glosarium.md#node) mengalami restart atau image diperbarui, Pod lama dihapus dan Pod baru dibuat dengan alamat IP berbeda. Karena itu, aplikasi [stateless](../../../05-lampiran/glosarium.md#stateless) seperti `minierp-api` dan `inventory-service` dibungkus ke dalam [Deployment](../../../05-lampiran/glosarium.md#deployment). Deployment mengelola `ReplicaSet` di belakang layar untuk menjaga jumlah Pod tetap sesuai target dan mengatur pergantian versi secara bertahap.

Agar client atau service lain tidak perlu melacak IP Pod yang selalu berubah, Kubernetes menyediakan resource `Service` (umumnya bertipe `ClusterIP` untuk trafik internal). `Service` memberi nama DNS stabil (misalnya `inventory-service.minierp.svc.cluster.local`) dan alamat IP virtual yang memetakan trafik ke seluruh Pod sehat sesuai label selector. Daftar IP Pod tujuan itu disimpan dalam objek `EndpointSlice` yang diperbarui secara dinamis setiap kali status readiness Pod berubah. Di pintu masuk terluar [cluster](../../../05-lampiran/glosarium.md#cluster), [Ingress](../../../05-lampiran/glosarium.md#ingress) (atau Gateway API modern) serta reverse proxy seperti YARP mengarahkan permintaan HTTP/HTTPS eksternal berdasarkan host atau path menuju `Service` yang tepat.

```mermaid
flowchart LR
    C["Client ERP"] --> ING["Ingress / YARP"]
    ING --> SVC1["Service: minierp-api"]
    ING --> SVC2["Service: inventory-service"]
    SVC1 --> P1["Pod minierp-api (Probe + HPA)"]
    SVC2 --> P2["Pod inventory-service (Probe + HPA)"]
    CFG["ConfigMap & Secret"] -.->|"env / mount"| P1
    CFG -.->|"env / mount"| P2
    ARGO["Argo CD (GitOps)"] -.->|"sync Helm chart"| SVC1
    ARGO -.->|"sync Helm chart"| SVC2
```

Pisahkan workload berdasarkan [namespace](../../../05-lampiran/glosarium.md#namespace) (misalnya `minierp-dev`, `minierp-staging`, dan `minierp-prod` bila berbagi cluster non-production, atau cluster terpisah penuh untuk production). Namespace memberi batas logis bagi penamaan `Service`, hak akses RBAC, dan kuota resource (`ResourceQuota`), walaupun secara default bukan isolasi jaringan keras sampai Anda menambahkan `NetworkPolicy`.

### Health probe untuk ASP.NET Core chiseled

Kubernetes `kubelet` memantau kesehatan container memakai tiga jenis [probe](../../../05-lampiran/glosarium.md#probe) dengan tanggung jawab yang tidak boleh dicampur aduk. Jika Anda mencampurnya, satu gangguan kecil di SQL Server bisa berubah menjadi pemadaman total seluruh aplikasi.

| Jenis probe | Pertanyaan yang dijawab | Akibat saat gagal beruntun | Endpoint yang disarankan |
|---|---|---|---|
| `startupProbe` | Apakah aplikasi sudah selesai inisialisasi awal? | `kubelet` membunuh dan me-restart container; selama belum lulus, `livenessProbe` dan `readinessProbe` ditahan | `/health/live` atau `/health/startup` |
| `livenessProbe` | Apakah proses masih hidup dan tidak deadlock? | `kubelet` membunuh dan me-restart container sesuai `restartPolicy` | `/health/live` (ringan, hanya cek proses) |
| `readinessProbe` | Apakah Pod siap menerima trafik saat ini? | Pod dicabut dari `EndpointSlice` milik `Service`; container **tidak** di-restart | `/health/ready` (cek dependency kritis seperti DB) |

Mengapa `/health/live` dan `/health/ready` wajib terpisah? Bayangkan SQL Server restart selama 20 detik. Bila `livenessProbe` ikut mengecek database, seluruh Pod langsung dianggap mati dan di-restart serentak. Saat SQL Server pulih, lonjakan koneksi cold-start dari semua Pod baru justru memperpanjang gangguan. Dengan memisahkan probe, `/health/ready` mengembalikan `503 Service Unavailable` untuk menahan trafik sementara `/health/live` tetap `200 OK` sehingga Pod langsung pulih begitu database siap.

Pada image .NET chiseled (distroless) dari [Modul 42](../42-containerization-dan-local-development/README.md), tidak ada shell maupun `curl`. Karena probe `httpGet` dieksekusi oleh `kubelet` dari luar container melalui jaringan ke port `8080`, Anda tetap dapat memakai ketiga probe tanpa menambah utilitas apa pun ke image. Di sisi ASP.NET Core, daftarkan check dengan tag terpisah (`live` dan `ready`) agar setiap route hanya menjalankan validasi yang sesuai.

> [!NOTE]
> Untuk startup .NET yang agak lambat, pasang `startupProbe` dengan batas longgar (misalnya `failureThreshold: 30`, `periodSeconds: 5`), lalu jaga `livenessProbe` tetap ringan. Probe yang terlalu agresif saat beban CPU tinggi dapat memicu **restart storm**: Pod timeout, di-restart, beban berpindah ke Pod tersisa, lalu seluruh replica tumbang berantai.

### Resource request, limit, QoS class, dan keamanan non-root

Di cluster Kubernetes bersama, satu Pod yang tidak punya batas memori atau CPU adalah ancaman bagi tetangganya (**noisy neighbor**). Kubernetes membedakan dua angka penting pada setiap container:

- **`requests`** adalah jumlah CPU dan memori yang *dijamin* dan dipakai `kube-scheduler` untuk menentukan di node mana Pod boleh ditempatkan.
- **`limits`** adalah plafon maksimum yang diizinkan cgroup kernel Linux saat runtime.

Perilaku saat batas dilampaui sangat berbeda antara CPU dan memori. **CPU bersifat compressible**: bila Pod melampaui `limits.cpu`, kernel tidak membunuh proses, melainkan melakukan CPU throttling sehingga latensi p95 API melonjak tajam. Sebaliknya, **memori bersifat incompressible**: bila heap .NET, unmanaged buffer, atau cache dalam proses melampaui `limits.memory`, kernel memicu **OOMKiller** (`Exit Code 137`, status `OOMKilled`) dan container langsung mati seketika. Pada .NET runtime di dalam container, runtime otomatis membaca batas memori cgroup agar garbage collector (GC) bekerja lebih agresif mendekati plafon tersebut — syaratnya, `limits.memory` memang harus dipasang.

Kombinasi `requests` dan `limits` juga menentukan **Quality of Service (QoS) class** yang dipakai `kubelet` saat node kehabisan memori:

| QoS class | Syarat | Prioritas saat node memory pressure |
|---|---|---|
| `Guaranteed` | Setiap container menetapkan `requests` = `limits` untuk CPU dan memori | Paling akhir dievakuasi (cocok untuk service kritis atau database) |
| `Burstable` | Minimal satu container menetapkan `requests` < `limits` (atau hanya salah satu) | Dievakuasi setelah `BestEffort` habis |
| `BestEffort` | Tidak ada `requests` maupun `limits` sama sekali | Pertama kali dievakuasi saat node sesak |

Banyak tim menyamakan `requests.memory` dan `limits.memory` agar GC .NET punya anggaran pasti dan terhindar dari eviction mendadak. Untuk `limits.cpu`, sebagian tim melonggarkannya agar lonjakan singkat JIT/GC tidak langsung terkena throttling, selama `requests.cpu` realistis dan `ResourceQuota` aktif. Di lab validator `Belajar.K8sApi`, kita menegakkan aturan ketat: `hasResourceLimits` wajib `true`.

Dari sisi `securityContext`, aktifkan empat perlindungan inti untuk memperkecil dampak bila terjadi kerentanan aplikasi:

- `runAsNonRoot: true` menolak container UID `0` (image .NET 10 non-root/chiseled memakai UID non-root bawaan seperti `1654`).
- `allowPrivilegeEscalation: false` mencegah proses anak naik hak akses lewat mekanisme `setuid`.
- `capabilities: { drop: ["ALL"] }` mencabut hak kernel tambahan karena Kestrel berjalan di port `8080`, bukan `80`.
- `readOnlyRootFilesystem: true` mengunci filesystem image; mount `emptyDir` kecil di `/tmp` bila aplikasi memerlukan scratch file.

Pinning image production wajib memakai **digest SHA-256** (`ghcr.io/org/minierp-api@sha256:...`) agar artifact identik dengan hasil scan dan tanda tangan CI/CD ([Modul 43](../43-ci-cd-dan-supply-chain-security/README.md)), bukan tag mutable seperti `:latest`.

### Rolling update, graceful shutdown, dan error budget

Tujuan utama deployment di jam kerja pabrik adalah [zero-downtime deployment](../../../05-lampiran/glosarium.md#zero-downtime-deployment): pergantian dari versi lama (`v1`) ke versi baru (`v2`) tanpa menjatuhkan request yang sedang diproses, dengan target error rate `< 1%` pada pengujian beban (bahkan idealnya `0%` untuk request idempotent dan normal).

Pada strategi `RollingUpdate`, dua parameter utama mengendalikan kecepatan dan keamanan transisi:

- **`maxUnavailable: 0`** memastikan jumlah Pod `Ready` tidak pernah turun di bawah jumlah `replicas` yang diinginkan. Kubernetes tidak boleh mulai mematikan Pod lama sebelum ada Pod baru yang berstatus `Ready`.
- **`maxSurge: 1`** mengizinkan Kubernetes sementara membuat satu Pod ekstra di atas `replicas` (misalnya dari `2` menjadi `3` selama rollout).
- **`minReadySeconds`** memberi jeda verifikasi setelah Pod lulus `readinessProbe` agar Pod yang crash beberapa detik sesudah startup tidak langsung dianggap sukses.

Namun, `maxUnavailable: 0` saja belum cukup bila terjadi race condition saat mematikan Pod lama! Ketika Kubernetes memutuskan menghentikan Pod `v1`, dua proses terjadi **secara paralel** (asinkron): (1) control plane menghapus IP Pod `v1` dari `EndpointSlice` lalu `kube-proxy`/Ingress controller memperbarui aturan routing, dan (2) `kubelet` mengirim sinyal `SIGTERM` ke container. Jika Kestrel langsung berhenti menerima koneksi baru milidetik setelah `SIGTERM` tiba, sementara aturan `kube-proxy` atau Ingress masih mengirim paket selama 2–5 detik ke IP lama, client akan menerima error koneksi ditolak (`ECONNREFUSED` / `502`).

```mermaid
sequenceDiagram
    participant DEP as Deployment
    participant P2 as Pod v2 (Baru)
    participant P1 as Pod v1 (Lama)
    participant EP as EndpointSlice / Ingress
    participant CLI as Client

    DEP->>P2: Buat Pod v2 (maxSurge: 1)
    P2-->>DEP: startupProbe & readinessProbe OK
    DEP->>EP: Tambah IP Pod v2
    DEP->>EP: Cabut IP Pod v1
    DEP->>P1: Jalankan preStop hook (sleep 5-10s)
    CLI->>EP: Request baru diarahkan ke Pod v2
    EP-->>P1: Sisa trafik in-flight selesai
    DEP->>P1: Kirim SIGTERM (setelah preStop)
    P1->>P1: Kestrel graceful shutdown & drain
    P1-->>DEP: Exit 0 sebelum terminationGracePeriodSeconds
```

Tiga pengaturan berikut menutup celah asinkron tersebut:

1. `lifecycle.preStop` delay beberapa detik agar propagasi `EndpointSlice` tuntas sebelum `SIGTERM` memutus listener. Untuk image chiseled tanpa `/bin/sh`, gunakan `sleep` action native Kubernetes (1.30+) atau delay terkelola di host lifetime ASP.NET Core.
2. [Graceful shutdown](../../../05-lampiran/glosarium.md#graceful-shutdown) Kestrel yang berhenti menerima koneksi baru saat `ApplicationStopping` dipicu dan menyelesaikan request in-flight hingga `HostOptions.ShutdownTimeout`.
3. `terminationGracePeriodSeconds` lebih besar dari jumlah durasi `preStop` dan `ShutdownTimeout` (misalnya `5s + 25s` → `40s`) agar `SIGKILL` paksa pada detik ke-30 tidak memotong transaksi.

Tambahkan `PodDisruptionBudget` (`minAvailable: 1`) untuk melindungi ketersediaan selama upgrade node atau `kubectl drain`.

### Horizontal Pod Autoscaler (HPA) dan batas kapasitas

[HPA](../../../05-lampiran/glosarium.md#hpa) menyesuaikan jumlah replica `Deployment` secara otomatis berdasarkan metrik terukur (seperti rata-rata utilisasi CPU, memori, atau metrik kustom melalui Prometheus Adapter/KEDA). Rumus dasar yang dipakai kontroler HPA Kubernetes (disederhanakan untuk CPU) adalah:

$$\text{desiredReplicas} = \left\lceil \text{currentReplicas} \times \frac{\text{currentMetricValue}}{\text{desiredMetricValue}} \right\rceil$$

Hasil perhitungan ini kemudian dibatasi dalam rentang `[minReplicas, maxReplicas]`. Sebagai contoh nyata yang juga diuji di `solusi/latihan-3`: jika saat ini berjalan `2` replica, utilisasi CPU rata-rata mencapai `140%` terhadap target `70%`, maka HPA menghitung `ceil(2 * (140 / 70)) = 4` replica. Jika `6` replica menghadapi `200%` CPU dengan target `70%`, hasil mentahnya adalah `ceil(6 * 2.857) = 18`, tetapi karena `maxReplicas: 8`, HPA membatasi penskalaan tepat di `8` replica.

Tiga hal wajib diperhatikan saat memakai HPA:

1. **Rasio CPU dihitung dari `resources.requests.cpu`.** Tanpa `requests.cpu`, HPA menampilkan `<unknown>` dan gagal melakukan scaling.
2. **Gunakan `minReplicas >= 2` di production.** Satu replica adalah single point of failure; gabungkan dengan `topologySpreadConstraints` atau `podAntiAffinity` agar replica tersebar di node berbeda.
3. **Waspadai bottleneck stateful.** Scale-up dari `2` ke `8` replica ikut melipatgandakan koneksi SQL Server maksimum (`Max Pool Size` × jumlah Pod), jadi batasi pool per Pod.

> [!TIP]
> Di cluster production, atur `behavior.scaleUp` agar responsif saat beban naik tajam (misalnya cooldown pendek), tetapi buat `behavior.scaleDown.stabilizationWindowSeconds` lebih konservatif (default Kubernetes adalah `300` detik / 5 menit). Pendekatan asimetris ini mencegah efek **flapping** atau thrashing, yaitu Pod terus dibuat dan dihapus setiap menit ketika trafik berfluktuasi tipis di sekitar ambang batas.

### ConfigMap, Secret, Helm chart, GitOps Argo CD, dan jalur dari Aspire

Konfigurasi di Kubernetes dipisahkan dari image sesuai prinsip [externalized configuration](../../../05-lampiran/glosarium.md#externalized-configuration) (12-factor app) sehingga satu image digest yang sama bisa dipromosikan dari dev, staging, hingga production tanpa di-build ulang:

- **`ConfigMap`** menyimpan konfigurasi non-rahasia seperti `ASPNETCORE_ENVIRONMENT`, URL internal `inventory-service`, `Logging__LogLevel__Default`, atau flag fitur.
- **`Secret`** menyimpan nilai sensitif seperti connection string SQL Server, password broker, atau signing key. Di Kubernetes standar, data `Secret` di etcd secara default hanya di-encode Base64 (**bukan dienkripsi!**). Karena itu, jangan pernah meng-commit `Secret` plaintext ke repository Git; aktifkan encryption at rest di control plane (atau KMS provider di cloud) dan kelola injeksi secret lewat External Secrets Operator, Sealed Secrets, atau Azure Key Vault CSI driver.

Saat jumlah resource Kubernetes bertambah (Deployment, Service, Ingress, ConfigMap, HPA, PodDisruptionBudget, ServiceAccount) dan harus di-deploy ke beberapa lingkungan, menyalin file YAML mentah secara manual cepat menimbulkan drift. Di sinilah [Helm](../../../05-lampiran/glosarium.md#helm) berperan sebagai package manager dan templating engine: Anda mendefinisikan satu struktur chart (`Chart.yaml` dan folder `templates/`), lalu menyuntikkan perbedaan antarlingkungan lewat file `values-*.yaml` — misalnya `values-local.yaml` untuk `kind`/Docker Desktop (`replicas: 2`, `imagePullPolicy: IfNotPresent`) dan `values-prod.yaml` untuk cluster production (`digest` SHA-256 wajib, batas resource lebih besar, Ingress TLS).

Berikut contoh ilustratif ringkas struktur values dan manifest `Deployment` untuk menggambarkan keterkaitan konsep di atas (bukan file yang dieksekusi oleh `uji.ps1`):

```yaml
# Contoh manifest ilustratif, tidak ada di folder kode/ dan tidak dijalankan oleh uji.ps1
apiVersion: apps/v1
kind: Deployment
metadata:
  name: minierp-api
spec:
  replicas: 2
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxUnavailable: 0
      maxSurge: 1
  minReadySeconds: 10
  selector:
    matchLabels:
      app: minierp-api
  template:
    metadata:
      labels:
        app: minierp-api
    spec:
      securityContext:
        runAsNonRoot: true
        runAsUser: 1654
        seccompProfile:
          type: RuntimeDefault
      terminationGracePeriodSeconds: 40
      containers:
        - name: minierp-api
          image: ghcr.io/org/minierp-api@sha256:ganti-dengan-digest-rilis
          imagePullPolicy: IfNotPresent
          ports:
            - containerPort: 8080
          securityContext:
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
            capabilities:
              drop: ["ALL"]
          resources:
            requests:
              cpu: "250m"
              memory: "256Mi"
            limits:
              cpu: "1000m"
              memory: "512Mi"
          startupProbe:
            httpGet:
              path: /health/live
              port: 8080
            periodSeconds: 5
            failureThreshold: 30
          livenessProbe:
            httpGet:
              path: /health/live
              port: 8080
            periodSeconds: 15
            failureThreshold: 3
          readinessProbe:
            httpGet:
              path: /health/ready
              port: 8080
            periodSeconds: 5
            failureThreshold: 2
```

Pada model [GitOps](../../../05-lampiran/glosarium.md#gitops), **Argo CD** membalik pola push CI/CD: pipeline CI cukup meng-commit pembaruan digest image ke Git, lalu Argo CD di dalam cluster menarik (pull) perubahan dan mendeteksi drift manual secara otomatis. Rollback pun cukup lewat `git revert`. Bila memakai [Aspire](../../../05-lampiran/glosarium.md#aspire) ([Modul 42](../42-containerization-dan-local-development/README.md)), alat seperti `aspirate` atau dukungan manifest/deployment Aspire (serta `azd` untuk Azure) dapat membuat manifest awal dari `AppHost`, namun hasil generasinya tetap perlu ditinjau untuk probe, `PodDisruptionBudget`, `maxUnavailable: 0`, dan pemisahan `Secret`.

### Membedah validator manifest di proyek `kode/`

Agar seluruh syarat penting di atas dapat diuji secara otomatis sebagai kode yang dikompilasi dan di-test, proyek `Belajar.K8sApi` di folder `kode/` menyediakan endpoint validator `POST /api/v1/k8s/validate`. Kontrak input `K8sDeploymentSpec` merepresentasikan enam invarian inti: path liveness, path readiness, `maxUnavailable`, keberadaan resource limits, status `runAsNonRoot`, dan `hpaMinReplicas`.

```csharp
// File: src/Belajar.K8sApi/Program.cs
var builder = WebApplication.CreateBuilder(args);
var app = builder.Build();

app.MapPost("/api/v1/k8s/validate", (K8sDeploymentSpec spec) =>
{
    List<string> errors = [];
    if (spec.LivenessPath != "/health/live") errors.Add("livenessProbe wajib ke /health/live");
    if (spec.ReadinessPath != "/health/ready") errors.Add("readinessProbe wajib ke /health/ready");
    if (spec.MaxUnavailable != 0) errors.Add("RollingUpdate wajib maxUnavailable = 0");
    if (!spec.HasResourceLimits || !spec.RunAsNonRoot) errors.Add("Wajib resource limits dan runAsNonRoot");
    if (spec.HpaMinReplicas < 2) errors.Add("HPA minimal 2 replika");

    return Results.Ok(new { Valid = errors.Count == 0, Errors = errors });
});

app.Run();

public sealed record K8sDeploymentSpec(
    string LivenessPath,
    string ReadinessPath,
    int MaxUnavailable,
    bool HasResourceLimits,
    bool RunAsNonRoot,
    int HpaMinReplicas);

public partial class Program;
```

Perhatikan satu detail desain yang cerdas di baris terakhir: `public partial class Program;`. Pada Minimal API .NET dengan top-level statement, class `Program` yang dihasilkan compiler bersifat `internal` secara default. Menambahkannya sebagai `public partial` membuka akses bagi `WebApplicationFactory<Program>` di proyek test agar integration test bisa menembak endpoint HTTP secara in-memory tanpa menyalakan server Kestrel di port TCP tertentu. Perhatikan pula bahwa validasi pada lab ini mengembalikan `200 OK` dengan payload `{ "valid": false, "errors": [...] }` berisi daftar lengkap pelanggaran sekaligus (bukan gagal di error pertama), sehingga operator atau pipeline CI bisa memperbaiki semua masalah dalam satu siklus.

## Praktik

Pada bagian praktik ini, kita menelusuri setiap file nyata di [kode/](kode/README.md) langkah demi langkah lalu menjalankan seluruh pengujian secara lokal di PowerShell. Ingat, seluruh perintah berikut berjalan sepenuhnya offline menggunakan .NET 10 SDK tanpa memerlukan Docker Desktop atau cluster `kind`.

### Langkah 1 · Memeriksa struktur solution dan konfigurasi proyek

Struktur folder modul ini memisahkan proyek aplikasi validator dan proyek integration test dalam format solution XML modern (`.slnx`), disertai skrip verifikasi `uji.ps1` serta empat folder solusi latihan:

```text
45-kubernetes/
├── README.md
├── kode/
│   ├── ErpK8s.slnx
│   ├── README.md
│   ├── uji.ps1
│   ├── src/Belajar.K8sApi/
│   │   ├── Belajar.K8sApi.csproj
│   │   └── Program.cs
│   └── tests/Belajar.K8sApi.Tests/
│       ├── Belajar.K8sApi.Tests.csproj
│       └── K8sIntegrationTests.cs
└── solusi/
    ├── latihan-1/
    │   ├── K8sProbeAndLimitGuard.cs
    │   └── README.md
    ├── latihan-2/
    │   ├── RollingUpdateErrorBudget.cs
    │   └── README.md
    ├── latihan-3/
    │   ├── HpaTargetReplicaCalc.cs
    │   └── README.md
    └── latihan-4/
        ├── HelmChartSecurityLint.cs
        └── README.md
```

Lihat isi `ErpK8s.slnx` dan `Belajar.K8sApi.csproj`. Kedua file mengaktifkan `net10.0`, `Nullable` reference types, dan `TreatWarningsAsErrors` sehingga peringatan compiler langsung menghentikan build:

```xml
<!-- File: kode/ErpK8s.slnx -->
<Solution>
  <Project Path="src/Belajar.K8sApi/Belajar.K8sApi.csproj" />
  <Project Path="tests/Belajar.K8sApi.Tests/Belajar.K8sApi.Tests.csproj" />
</Solution>
```

```xml
<!-- File: kode/src/Belajar.K8sApi/Belajar.K8sApi.csproj -->
<Project Sdk="Microsoft.NET.Sdk.Web">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
</Project>
```

### Langkah 2 · Meninjau dependency proyek test

Proyek test `Belajar.K8sApi.Tests.csproj` mengunci (pin) versi dependency secara eksplisit tanpa wildcard, termasuk `Microsoft.AspNetCore.Mvc.Testing` (`10.0.15`) untuk hosting in-memory dan `xunit` (`2.9.3`):

```xml
<!-- File: kode/tests/Belajar.K8sApi.Tests/Belajar.K8sApi.Tests.csproj -->
<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
    <IsPackable>false</IsPackable>
    <IsTestProject>true</IsTestProject>
  </PropertyGroup>
  <ItemGroup>
    <ProjectReference Include="..\..\src\Belajar.K8sApi\Belajar.K8sApi.csproj" />
    <PackageReference Include="Microsoft.AspNetCore.Mvc.Testing" Version="10.0.15" />
    <PackageReference Include="Microsoft.NET.Test.Sdk" Version="18.12.1" />
    <PackageReference Include="xunit" Version="2.9.3" />
    <PackageReference Include="xunit.runner.visualstudio" Version="3.1.5" />
  </ItemGroup>
</Project>
```

### Langkah 3 · Menelusuri aturan validasi dan integration test

Kita sudah membaca implementasi lengkap `Program.cs` pada bagian Konsep. Perhatikan bagaimana lima blok `if` memetakan langsung ke kelima syarat keamanan dan ketersediaan:

1. `spec.LivenessPath != "/health/live"` → mencegah liveness mengarah ke endpoint gabungan seperti `/ping`.
2. `spec.ReadinessPath != "/health/ready"` → memastikan kesiapan trafik dipisah dari kesehatan proses.
3. `spec.MaxUnavailable != 0` → menegakkan zero-downtime capacity selama rolling update.
4. `!spec.HasResourceLimits || !spec.RunAsNonRoot` → menggabungkan syarat batas cgroup dan non-root menjadi satu error validasi.
5. `spec.HpaMinReplicas < 2` → menjaga redundansi minimum dua replica.

Integration test di `K8sIntegrationTests.cs` memverifikasi dua skenario berlawanan sekaligus: payload sehat (`valid: true`) dan payload yang melanggar semua aturan (`valid: false` dengan tepat `5` item di array `errors`). Perhatikan bahwa JSON yang dikembalikan memakai penamaan properti camelCase default ASP.NET Core (`valid` dan `errors`):

```csharp
// File: tests/Belajar.K8sApi.Tests/K8sIntegrationTests.cs
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Belajar.K8sApi.Tests;

public sealed class K8sIntegrationTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task ValidatorManifestKubernetesMemeriksaProbeLimitsDanRollingUpdate()
    {
        using var client = factory.CreateClient();

        var okRes = await client.PostAsJsonAsync("/api/v1/k8s/validate", new
        {
            livenessPath = "/health/live",
            readinessPath = "/health/ready",
            maxUnavailable = 0,
            hasResourceLimits = true,
            runAsNonRoot = true,
            hpaMinReplicas = 2
        });
        Assert.Equal(HttpStatusCode.OK, okRes.StatusCode);
        using var okDoc = JsonDocument.Parse(await okRes.Content.ReadAsStringAsync());
        Assert.True(okDoc.RootElement.GetProperty("valid").GetBoolean());

        var badRes = await client.PostAsJsonAsync("/api/v1/k8s/validate", new
        {
            livenessPath = "/ping",
            readinessPath = "/ping",
            maxUnavailable = 1,
            hasResourceLimits = false,
            runAsNonRoot = false,
            hpaMinReplicas = 1
        });
        using var badDoc = JsonDocument.Parse(await badRes.Content.ReadAsStringAsync());
        Assert.False(badDoc.RootElement.GetProperty("valid").GetBoolean());
        Assert.Equal(5, badDoc.RootElement.GetProperty("errors").GetArrayLength());
    }
}
```

### Langkah 4 · Memeriksa skrip otomatisasi `uji.ps1`

Skrip `kode/uji.ps1` menyederhanakan eksekusi test dari mana saja dengan mengubah lokasi sementara ke direktori skrip (`$PSScriptRoot`), menjalankan `dotnet test` konfigurasi `Release`, memeriksa `$LASTEXITCODE`, lalu mengembalikan direktori semula di blok `finally`:

```powershell
# File: kode/uji.ps1
$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    dotnet test ErpK8s.slnx -c Release
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    Write-Host 'LULUS ErpK8s.slnx'
} finally {
    Pop-Location
}
```

### Menjalankan dan menguji

Dari direktori `01-aspnet-core/bagian-5-devops/45-kubernetes`, jalankan perintah berikut di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Anda juga bisa menjalankan langsung perintah `dotnet test` dari dalam folder `kode/`:

```powershell
dotnet test .\kode\ErpK8s.slnx -c Release
```

Hasil yang diharapkan:

```text
  Determining projects to restore...
  All projects are up-to-date for restore.
  Belajar.K8sApi -> ...\kode\src\Belajar.K8sApi\bin\Release\net10.0\Belajar.K8sApi.dll
  Belajar.K8sApi.Tests -> ...\kode\tests\Belajar.K8sApi.Tests\bin\Release\net10.0\Belajar.K8sApi.Tests.dll
Test run for ...\kode\tests\Belajar.K8sApi.Tests\bin\Release\net10.0\Belajar.K8sApi.Tests.dll (.NETCoreApp,Version=v10.0)
A total of 1 test files matched the specified pattern.

Passed!  - Failed:     0, Passed:     1, Skipped:     0, Total:     1, Duration: 631 ms - Belajar.K8sApi.Tests.dll (net10.0)
LULUS ErpK8s.slnx
```

Jika nanti Anda menyiapkan cluster lokal (`kind` atau Docker Desktop dengan Kubernetes aktif) serta `helm` CLI untuk mempraktikkan milestone capstone `M4-F04`, alur kerja umumnya adalah membangun image lokal, memuatnya ke cluster `kind` (`kind load docker-image ...`), memvalidasi chart dengan `helm lint` dan `helm template`, lalu memasangnya lewat `helm upgrade --install`. Untuk produksi, gantikan langkah load lokal itu dengan pull image digest dari GHCR/registry privat melalui GitOps Argo CD.

## Konvensi & best practice production

Saat workload ASP.NET Core berpindah dari mesin lokal ke cluster bersama atau production, tim platform dan backend umumnya menyepakati standar berikut:

- **Pinning image dengan digest SHA-256.** Gunakan format `repository@sha256:...` di manifest rilis atau `values-prod.yaml` agar setiap node menarik artifact byte-per-byte identik dengan hasil pemindaian keamanan dan penandatanganan Cosign di CI.
- **Standarisasi securityContext Pod Security Standards (`restricted`).** Pasang `runAsNonRoot: true`, `allowPrivilegeEscalation: false`, `capabilities.drop: ["ALL"]`, `seccompProfile.type: RuntimeDefault`, dan usahakan `readOnlyRootFilesystem: true` dengan `emptyDir` khusus direktori sementara.
- **Disiplin konfigurasi dan label.** Beri label konsisten (`app.kubernetes.io/name`, `app.kubernetes.io/version`, `app.kubernetes.io/component`, `app.kubernetes.io/part-of`) untuk memudahkan filtering log, metric Prometheus, dan policy admission.
- **Pemisahan `requests` dan `limits` berbasis data profiling.** Jangan menebak angka CPU/memori secara acak; mulai dari pengukuran beban nyata (p95 working set memori dan penggunaan CPU di staging), tambahkan headroom wajar (misalnya 30–50% di atas puncak stabil), lalu tinjau berkala setelah rilis besar.
- **Sebaran topologi dan PDB.** Untuk setiap `Deployment` dengan `minReplicas >= 2`, pasangkan `PodDisruptionBudget` (`minAvailable: 1`) serta `topologySpreadConstraints` atau `podAntiAffinity` agar semua replica tidak menumpuk di satu host fisik yang sama.
- **Validasi otomatis di pipeline CI.** Jalankan `helm lint`, `helm template` + validator skema (`kubeconform`), dan policy check (Kyverno/Conftest/admission policy) pada setiap pull request sebelum perubahan menyentuh repository GitOps.

> [!IMPORTANT]
> **Di production:** Tetapkan `maxUnavailable: 0` dan `readinessProbe` yang akurat pada Deployment Kubernetes agar rolling update tidak pernah menjatuhkan request yang sedang masuk, serta lengkapi dengan `preStop` sleep dan `terminationGracePeriodSeconds` yang lebih panjang daripada timeout graceful shutdown Kestrel.

> [!CAUTION]
> **Keamanan:** Objek `Secret` bawaan Kubernetes hanya di-encode Base64 secara default, bukan dienkripsi. Jangan pernah meng-commit `Secret` asli atau connection string plaintext ke dalam `values.yaml` di Git; gunakan External Secrets Operator, Sealed Secrets, atau integrasi KMS/Key Vault cloud, dan aktifkan encryption at rest pada cluster production.

## Kesalahan umum (anti-pattern)

Berikut lima kesalahan nyata yang sering muncul saat tim pertama kali men-deploy service ASP.NET Core ke Kubernetes. Potongan kode berikut memakai kontrak `K8sDeploymentSpec` dan konfigurasi ilustratif untuk menyoroti dampaknya.

### 1. Menyatukan `livenessProbe` dan `readinessProbe` ke satu endpoint yang mengecek database

```csharp
// Pseudo-code ilustratif (salah)
var spec = new K8sDeploymentSpec(
    LivenessPath: "/ping",
    ReadinessPath: "/ping",
    MaxUnavailable: 0,
    HasResourceLimits: true,
    RunAsNonRoot: true,
    HpaMinReplicas: 2);
```

Akibatnya: saat `/ping` tidak mengecek kesiapan database, Pod menerima trafik walaupun SQL Server belum tersambung sehingga pengguna menerima error `500`. Sebaliknya, jika `/ping` ikut mengecek database lalu dipakai sebagai `livenessProbe`, restart singkat di SQL Server memicu restart massal seluruh Pod aplikasi secara serentak.

```csharp
// Pseudo-code ilustratif (benar)
var spec = new K8sDeploymentSpec(
    LivenessPath: "/health/live",   // hanya cek kesehatan proses Kestrel
    ReadinessPath: "/health/ready", // cek dependency kritis seperti SQL Server
    MaxUnavailable: 0,
    HasResourceLimits: true,
    RunAsNonRoot: true,
    HpaMinReplicas: 2);
```

### 2. Mengatur `maxUnavailable: 1` pada deployment dua replica

```csharp
// Pseudo-code ilustratif (salah)
var spec = new K8sDeploymentSpec(
    LivenessPath: "/health/live",
    ReadinessPath: "/health/ready",
    MaxUnavailable: 1,
    HasResourceLimits: true,
    RunAsNonRoot: true,
    HpaMinReplicas: 2);
```

Akibatnya: kapasitas aktif langsung terpotong 50% (dari dua Pod tinggal satu) tepat saat rollout berlangsung. Jika trafik puncak sedang tinggi, satu Pod yang tersisa kewalahan dan latensi melonjak atau terjadi error timeout. Lebih parah lagi, bila Pod baru ternyata gagal boot, seluruh layanan bertumpu pada satu Pod tunggal tanpa redundansi.

```csharp
// Pseudo-code ilustratif (benar)
var spec = new K8sDeploymentSpec(
    LivenessPath: "/health/live",
    ReadinessPath: "/health/ready",
    MaxUnavailable: 0, // tunggu Pod baru Ready sebelum Pod lama dihentikan
    HasResourceLimits: true,
    RunAsNonRoot: true,
    HpaMinReplicas: 2);
```

### 3. Melepas `resources.limits` dan membiarkan container berjalan sebagai `root`

```csharp
// Pseudo-code ilustratif (salah)
var spec = new K8sDeploymentSpec(
    LivenessPath: "/health/live",
    ReadinessPath: "/health/ready",
    MaxUnavailable: 0,
    HasResourceLimits: false,
    RunAsNonRoot: false,
    HpaMinReplicas: 2);
```

Akibatnya: Pod masuk kategori QoS `BestEffort` sehingga menjadi korban pertama eviction saat node kekurangan memori, sekaligus berpotensi menghabiskan RAM node lain bila terjadi kebocoran memori. Tanpa `runAsNonRoot: true`, bug remote code execution di aplikasi langsung memberikan hak akses root di dalam container dan memperbesar risiko container escape.

```csharp
// Pseudo-code ilustratif (benar)
var spec = new K8sDeploymentSpec(
    LivenessPath: "/health/live",
    ReadinessPath: "/health/ready",
    MaxUnavailable: 0,
    HasResourceLimits: true,
    RunAsNonRoot: true,
    HpaMinReplicas: 2);
```

### 4. Memakai tag `:latest` dan `imagePullPolicy: Always` tanpa digest

```csharp
// Pseudo-code ilustratif (salah)
const string valuesYaml = """
runAsNonRoot: false
image: ghcr.io/org/minierp-api:latest
imagePullPolicy: Always
""";
```

Akibatnya: di cluster production, rollback menjadi tidak deterministik karena tag `:latest` bisa berubah kapan saja di registry dan memicu drift versi antar-node. Di cluster lokal `kind`, Kubernetes gagal menemukan image yang baru saja di-load secara lokal karena dipaksa menarik ulang dari internet dan berakhir dengan status `ErrImagePull`.

```csharp
// Pseudo-code ilustratif (benar)
const string valuesYaml = """
runAsNonRoot: true
image: ghcr.io/org/minierp-api@sha256:ganti-dengan-digest-rilis
imagePullPolicy: IfNotPresent
""";
```

> [!WARNING]
> **Jebakan:** Menggunakan `imagePullPolicy: Always` dengan image lokal di `kind` atau tag `:latest` akan memicu `ErrImagePull` karena Kubernetes mencoba menarik image dari Docker Hub alih-alih memakai image yang sudah di-load ke cluster.

### 5. Mengatur `hpaMinReplicas: 1` tanpa memperhitungkan koneksi database

```csharp
// Pseudo-code ilustratif (salah)
var spec = new K8sDeploymentSpec(
    LivenessPath: "/health/live",
    ReadinessPath: "/health/ready",
    MaxUnavailable: 0,
    HasResourceLimits: true,
    RunAsNonRoot: true,
    HpaMinReplicas: 1);
```

Akibatnya: aplikasi menjadi single point of failure (SPOF). Saat terjadi node maintenance, OOMKilled, atau patch kernel, seluruh layanan `minierp-api` mati hingga Pod pengganti selesai startup dan lulus `readinessProbe`. Di sisi sebaliknya, menaikkan `maxReplicas` terlalu tinggi tanpa menghitung batas koneksi SQL Server bisa melumpuhkan database ketika scale-up terjadi saat puncak beban.

```csharp
// Pseudo-code ilustratif (benar)
var spec = new K8sDeploymentSpec(
    LivenessPath: "/health/live",
    ReadinessPath: "/health/ready",
    MaxUnavailable: 0,
    HasResourceLimits: true,
    RunAsNonRoot: true,
    HpaMinReplicas: 2);
```

## Di dunia nyata

Di lingkungan ERP manufaktur seperti **PT Jati Rekaan Furnitama** (pabrik dan gudang bahan baku di Jepara serta gudang distribusi di Surabaya), kebutuhan operasional sangat dipengaruhi ritme jam kerja dan transaksi batch. Pada pukul 08.00–10.00 WIB, staf gudang mencatat puluhan Goods Receipt secara paralel sementara bagian sales mengonfirmasi Sales Order untuk proyek hotel dan toko mebel; beban `minierp-api` dan `inventory-service` melonjak tajam. Di malam hari setelah pukul 22.00 WIB, trafik API turun jauh, tetapi job MRP berjalan memproses BOM multi-level dan memperbarui rencana pembelian. Dengan Kubernetes, `minierp-api` dan `inventory-service` dapat memakai HPA untuk menyesuaikan kapasitas API pada jam sibuk tanpa mengorbankan ketersediaan `minReplicas: 2`, sementara tim backend dapat merilis perbaikan darurat pada siang hari lewat rolling update (`maxUnavailable: 0`) tanpa menyuruh operator gudang berhenti memindai barang.

Namun, pengalaman tim industri juga jujur tentang **biaya operasional Kubernetes**. Untuk satu perusahaan menengah dengan dua hingga tiga service ASP.NET Core dan tim IT kecil, mengoperasikan cluster Kubernetes self-managed sendiri (upgrade control plane, patch node Linux, rotasi sertifikat, Ingress controller, storage driver, dan kebijakan jaringan) sering kali membawa kompleksitas jauh lebih besar daripada manfaatnya. Karena alasan inilah banyak organisasi di Indonesia memilih salah satu dari dua jalan realistis: memakai managed Kubernetes (AKS/EKS/GKE) jika memang punya tim platform dan puluhan microservice, atau beralih ke platform serverless container terkelola seperti **Azure Container Apps** (yang memakai Envoy, KEDA, dan revision rolling update di balik layar tanpa memaksa developer mengurus node). Perbandingan dan penerapan praktis jalur managed cloud inilah yang akan Anda pelajari langsung di [Modul 46 · Cloud Deployment & Operasi Production](../46-cloud-deployment-dan-operasi-production/README.md).

## Latihan

Kerjakan empat latihan berjenjang berikut tanpa melihat folder `solusi/` terlebih dahulu. Masing-masing solusi merupakan file C# mandiri (.NET 10 file-based app) yang bisa dijalankan langsung dengan `dotnet run .\<NamaFile>.cs` dari dalam foldernya.

1. **[Dasar]** Buat fungsi `IsValid(string live, string ready, bool hasLimits)` pada file `K8sProbeAndLimitGuard.cs` yang hanya mengembalikan `true` bila `livenessProbe` mengarah ke `/health/live`, `readinessProbe` mengarah ke `/health/ready`, dan container menetapkan `resources.limits`. Tambahkan assertion `Debug.Assert` untuk kasus valid dan tidak valid (bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md)).
   - *Kriteria selesai:* perintah `dotnet run .\K8sProbeAndLimitGuard.cs` lulus tanpa `AssertionException` dan mencetak `LULUS: K8sProbeAndLimitGuard`.
2. **[Menengah]** Buat fungsi `WithinRollingErrorBudget(int total, int failed)` pada `RollingUpdateErrorBudget.cs` untuk memeriksa apakah tingkat error selama rolling update masih di bawah `1%` (`< 1.0`). Tangani kasus batas `total <= 0` agar mengembalikan `false` alih-alih menghasilkan `NaN` atau pembagian nol (bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md)).
   - *Kriteria selesai:* untuk `(1000, 3)` mengembalikan `true`, untuk `(1000, 15)` mengembalikan `false`, dan perintah `dotnet run .\RollingUpdateErrorBudget.cs` mencetak `LULUS: RollingUpdateErrorBudget`.
3. **[Menengah]** Buat fungsi `ComputeTarget(int current, double cpuPct, double targetPct, int min, int max)` pada `HpaTargetReplicaCalc.cs` yang mengimplementasikan rumus `ceil(current * (cpuPct / targetPct))` dan membatasinya ke rentang `[min, max]` dengan `Math.Clamp` (bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md)).
   - *Kriteria selesai:* `ComputeTarget(2, 140.0, 70.0, 2, 8)` menghasilkan `4`, `ComputeTarget(6, 200.0, 70.0, 2, 8)` terpotong di `8`, dan `dotnet run .\HpaTargetReplicaCalc.cs` mencetak `LULUS: HpaTargetReplicaCalc`.
4. **[Tantangan]** Buat fungsi `IsSecureValues(string valuesYaml)` pada `HelmChartSecurityLint.cs` untuk menolak konfigurasi Helm yang belum memakai `runAsNonRoot: true` dan referensi digest `sha256:` (bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md)). Sebagai pengayaan opsional di proyek lokal Anda, perluas pemeriksa agar ikut menolak kata kunci `:latest` dan `imagePullPolicy: Always`.
   - *Kriteria selesai:* input `runAsNonRoot: true` + `digest: sha256:abc` menghasilkan `true`, input `runAsNonRoot: false` + `tag: latest` menghasilkan `false`, dan `dotnet run .\HelmChartSecurityLint.cs` mencetak `LULUS: HelmChartSecurityLint`.

## Ringkasan

- Kubernetes mengelola workload `minierp-api` dan `inventory-service` melalui model deklaratif `Deployment`, `Service`, dan `Ingress`, memisahkan siklus hidup Pod fana dari alamat jaringan stabil.
- Pisahkan selalu `livenessProbe` (`/health/live`) dan `readinessProbe` (`/health/ready`), serta tambahkan `startupProbe` bila inisialisasi butuh waktu lama; probe `httpGet` bekerja tanpa `curl` atau shell pada image .NET chiseled.
- `requests` menentukan penjadwalan dan dasar perhitungan CPU HPA, sedangkan `limits.cpu` memicu throttling dan `limits.memory` memicu `OOMKilled` (`Exit Code 137`) jika terlampaui.
- Rolling update tanpa downtime membutuhkan kombinasi `maxUnavailable: 0`, `maxSurge: 1`, `minReadySeconds`, `preStop` sleep, graceful shutdown ASP.NET Core, dan `terminationGracePeriodSeconds` yang lebih panjang dari durasi shutdown aplikasi.
- HPA menghitung `ceil(current * (cpuPct / targetPct))` di dalam batas `[minReplicas, maxReplicas]` dengan `minReplicas >= 2`; selalu hitung juga dampaknya terhadap batas connection pool database.
- `Secret` Kubernetes standar hanya di-encode Base64; simpan secret di luar Git (External Secrets/Key Vault), kemas manifest ke Helm chart per lingkungan (`values-local.yaml` vs `values-prod.yaml`), pin image dengan digest `sha256:`, dan sinkronkan deklaratif dengan GitOps Argo CD.
- Proyek `kode/ErpK8s.slnx` dan empat skrip di `solusi/` adalah lab simulasi offline yang memvalidasi aturan desain tersebut tanpa membutuhkan cluster hidup; lanjutkan ke `kind`/Docker Desktop untuk membuktikan perilaku rollout nyata.

## Referensi resmi

- [Kubernetes Documentation — Deployments](https://kubernetes.io/docs/concepts/workloads/controllers/deployment/)
- [Kubernetes Documentation — Configure Liveness, Readiness and Startup Probes](https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/)
- [Kubernetes Documentation — Horizontal Pod Autoscaling](https://kubernetes.io/docs/tasks/run-application/horizontal-pod-autoscale/)
- [Kubernetes Documentation — Resource Management for Pods and Containers](https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/)
- [Kubernetes Documentation — Pod Security Standards](https://kubernetes.io/docs/concepts/security/pod-security-standards/)
- [Kubernetes Documentation — Secrets](https://kubernetes.io/docs/concepts/configuration/secret/)
- [Microsoft Learn — Health checks in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/host-and-deploy/health-checks)
- [Microsoft Learn — Containerize a .NET app (including non-root & chiseled images)](https://learn.microsoft.com/en-us/dotnet/core/docker/introduction)
- [Helm Documentation](https://helm.sh/docs/)
- [Argo CD Documentation](https://argo-cd.readthedocs.io/)
- [kind Documentation — Kubernetes IN Docker](https://kind.sigs.k8s.io/docs/)
- [Aspire Documentation](https://aspire.dev/)

## Checkpoint capstone

Terapkan modul ini ke [Capstone Mini ERP Manufaktur — Milestone M4 (`M4-F04`)](../../capstone-erp-manufaktur/README.md):

- [ ] Helm chart untuk `minierp-api` dan `inventory-service` lengkap dengan `values-local.yaml` (`kind` atau Kubernetes bawaan Docker Desktop) dan pemisahan `ConfigMap`/`Secret` tanpa credential plaintext di Git.
- [ ] Setiap Deployment memakai image non-root (digest `sha256:` di production, `IfNotPresent` di `kind`), `resources.requests`/`limits`, `livenessProbe` ke `/health/live`, `readinessProbe` ke `/health/ready`, `startupProbe` bila perlu, dan `PodDisruptionBudget`.
- [ ] Strategi `RollingUpdate` dikonfigurasi dengan `maxUnavailable: 0`, `maxSurge: 1`, `preStop` sleep, serta `terminationGracePeriodSeconds` yang selaras dengan graceful shutdown Kestrel; teruji dengan error rate `< 1%` selama rolling update.
- [ ] HPA terpasang dengan `minReplicas >= 2` dan batas `maxReplicas` yang aman terhadap kapasitas connection pool SQL Server.
- [x] Seluruh unit/integration test validator offline (`pwsh -NoProfile -File .\kode\uji.ps1`) dan keempat skrip latihan di `solusi/` lulus.

---

← [44 · Observability](../44-observability/README.md) · [Bagian V](../README.md) · [Silabus](../../../SILABUS.md) · [46 · Cloud Deployment & Operasi Production](../46-cloud-deployment-dan-operasi-production/README.md) →
