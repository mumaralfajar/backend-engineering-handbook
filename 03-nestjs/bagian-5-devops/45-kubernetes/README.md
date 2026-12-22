# Modul 45 — Kubernetes di NestJS

> **Track:** NestJS (TypeScript) · **Bagian V:** DevOps & operasi · **Level:** Lanjut · **Estimasi:** ±8 jam
>
> **Prasyarat:** [Modul 44 · Observability](../44-observability/README.md)

Di Modul 44, **AntreRapi (PT Antre Rapi Nusantara)** sudah memiliki fondasi observability berupa tracing, structured logging, metrik, serta endpoint pemeriksaan kesehatan untuk memantau performa layanan. Langkah berikutnya adalah menjalankan beban kerja tersebut secara andal, dapat di-scale otomatis, dan aman dari gangguan saat rilis baru di-deploy. Tanpa orkestrator, mengelola puluhan container NestJS yang terdiri dari HTTP API publik, worker antrean BullMQ, konfigurasi lintas lingkungan, dan strategi pembaruan tanpa downtime cepat berubah menjadi beban operasional yang rawan kesalahan manusia.

Modul ini membedah bagaimana [Kubernetes](../../../05-lampiran/glosarium.md#kubernetes) mengatur siklus hidup container NestJS secara deklaratif melalui pemisahan `Deployment` API dan worker BullMQ, konfigurasi [probe](../../../05-lampiran/glosarium.md#probe), kontrak [graceful shutdown](../../../05-lampiran/glosarium.md#graceful-shutdown), penentuan `resources.requests` dan `resources.limits`, pengamanan dengan `securityContext`, autoscaling berbasis [HPA](../../../05-lampiran/glosarium.md#hpa) maupun KEDA, pengemasan dengan [Helm](../../../05-lampiran/glosarium.md#helm), serta sinkronisasi [GitOps](../../../05-lampiran/glosarium.md#gitops) menggunakan Argo CD. Untuk latihan praktis di mesin lokal tanpa mewajibkan cluster Kubernetes aktif, folder `kode/antrerapi-k8s/` menyediakan validator NestJS 12 offline yang menguji aturan kebijakan manifest dan Helm chart melalui HTTP dan test otomatis.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Merancang pemisahan arsitektur `Deployment` `antrerapi-api` dan `Deployment` `antrerapi-worker` (BullMQ) beserta alasan operasional, risiko isolasi kegagalan, dan pola penskalaan masing-masing.
2. Mengonfigurasi `startupProbe`, `livenessProbe`, dan `readinessProbe` yang sesuai dengan karakteristik bootstrap NestJS serta menyelaraskannya dengan `terminationGracePeriodSeconds` dan `enableShutdownHooks()`.
3. Menetapkan `resources.requests`, `resources.limits`, kelas QoS, serta `securityContext` (`runAsNonRoot: true`, penurunan Linux capabilities) untuk mencegah kelaparan resource dan memperkecil permukaan serangan container.
4. Menghitung dan mengevaluasi aturan penskalaan [HPA](../../../05-lampiran/glosarium.md#hpa) berbasis CPU serta menjelaskan kapan autoscaling worker harus beralih ke metrik kedalaman antrean Redis dengan KEDA.
5. Mengelola konfigurasi non-sensitif lewat `ConfigMap`, referensi kredensial lewat `Secret`, templating lingkungan lewat [Helm](../../../05-lampiran/glosarium.md#helm) chart, serta alur deployment deklaratif dan migrasi database yang aman pada [GitOps](../../../05-lampiran/glosarium.md#gitops) Argo CD.
6. Memvalidasi kebijakan dasar manifest Helm melalui aplikasi NestJS `kode/antrerapi-k8s/` dan membedakan cakupan validator simulasi offline dari perilaku cluster Kubernetes sungguhan.

## Konsep

### Masalah yang diselesaikan

Pada tahap awal pengembangan **AntreRapi (PT Antre Rapi Nusantara)**, menjalankan proses HTTP API NestJS dan consumer BullMQ di satu container terasa praktis. Namun begitu ratusan tenant UMKM—salon, barbershop, klinik kecantikan, hingga studio yoga—menggelar promosi bersamaan, empat masalah muncul beruntun.

Pertama, lonjakan pengiriman pengingat WhatsApp dan pembuatan ulang invoice memicu lonjakan CPU, memori V8 heap, serta kemacetan event loop Node.js. Karena API dan worker berbagi satu [Pod](../../../05-lampiran/glosarium.md#pod), pengunjung halaman booking ikut terkena latensi tinggi meski trafik HTTP sendiri tidak sedang naik.

Kedua, saat rilis baru di-deploy atau satu [node](../../../05-lampiran/glosarium.md#node) di-restart, terminasi mendadak memutus transaksi booking PostgreSQL dan menghilangkan lock renewal job BullMQ hingga berstatus stalled—memicu risiko duplikasi notifikasi bila job tidak dirancang dengan [idempotency](../../../05-lampiran/glosarium.md#idempotency).

Ketiga, container tanpa batas resource bisa memakan kapasitas node dan memicu OOMKill pada Pod tetangga, sementara tag image `:latest` mengaburkan versi artefak saat insiden. Keempat, menambal YAML manual via `kubectl edit` menciptakan drift konfigurasi antarlingkungan. [Kubernetes](../../../05-lampiran/glosarium.md#kubernetes), [Helm](../../../05-lampiran/glosarium.md#helm), dan [GitOps](../../../05-lampiran/glosarium.md#gitops) mengatasi keempat masalah tersebut secara deklaratif dan dapat diaudit.

### Pemisahan workload: Deployment API dan worker BullMQ

Di dalam ekosistem Kubernetes, unit terkecil yang dijadwalkan ke sebuah node adalah [Pod](../../../05-lampiran/glosarium.md#pod), bukan container tunggal. Namun tim production hampir tidak pernah mengelola Pod secara langsung karena Pod tidak hidup kembali bila node tempatnya berjalan mengalami kegagalan. Kita mendeklarasikan objek [Deployment](../../../05-lampiran/glosarium.md#deployment), yang mengendalikan ReplicaSet untuk menjaga jumlah [replica](../../../05-lampiran/glosarium.md#replica) selalu sesuai target deklaratif sekaligus memfasilitasi strategi [rolling update](../../../05-lampiran/glosarium.md#rolling-update).

Untuk sistem SaaS berbasis NestJS yang memakai [Redis](../../../05-lampiran/glosarium.md#redis) dan BullMQ sebagai mesin [background job](../../../05-lampiran/glosarium.md#background-job), langkah arsitektural pertama yang tidak boleh ditawar adalah memisahkan HTTP API dan [worker](../../../05-lampiran/glosarium.md#worker) ke dalam dua Deployment yang independen. Keduanya boleh di-build dari satu monorepo atau bahkan image container yang sama dengan entrypoint berbeda (`dist/main.js` untuk API dan `dist/worker.js` untuk BullMQ), tetapi keduanya harus dijadwalkan sebagai workload terpisah di dalam [cluster](../../../05-lampiran/glosarium.md#cluster).

```mermaid
flowchart LR
    CLIENT["Client / Widget"] --> ING["Ingress / Gateway API (TLS)"]
    ING --> SVC["Service: antrerapi-api"]
    SVC --> API["Deployment: antrerapi-api (HPA 2..10)"]
    API -- "Query SQL" --> PG["PostgreSQL"]
    API -- "Enqueue Job" --> REDIS["Redis (BullMQ)"]
    WRK["Deployment: antrerapi-worker (HPA/KEDA 1..6)"] -- "Consume Job" --> REDIS
    WRK -- "Update Status" --> PG
    WRK -- "Kirim Pengingat" --> WA["WhatsApp API"]
```

Diagram tersebut memperlihatkan pemisahan jalur trafik sinkron dan asinkron. `Ingress` atau Gateway API mengarahkan koneksi TLS eksternal ke objek `Service` (yang menyediakan [service discovery](../../../05-lampiran/glosarium.md#service-discovery) internal berbasis DNS) lalu menyeimbangkannya ke replika `antrerapi-api`. Sementara itu, `antrerapi-worker` sama sekali tidak membuka port HTTP publik dan tidak didaftarkan ke `Service` eksternal. Ia hanya menarik job dari Redis, memperbarui status di PostgreSQL, dan memanggil API pihak ketiga.

Alasan arsitektural pemisahan ini jelas:

- **Profil beban berbeda:** Endpoint booking sensitif terhadap latensi p95/p99 dan [stateless](../../../05-lampiran/glosarium.md#stateless), sedangkan worker sensitif terhadap throughput antrean dan latensi eksternal (misalnya gateway WhatsApp).
- **Dimensi scaling berbeda:** Pagi hari saat ramai booking, `antrerapi-api` naik ke 6 replika sementara `antrerapi-worker` cukup 2. Pukul 18.00 saat ribuan pengingat H-1 terkirim, arahnya berbalik.
- **Blast radius terkendali:** Kebocoran memori pada job PDF atau retry storm hanya me-restart Pod `antrerapi-worker`, bukan menjatuhkan API publik.
- **Permukaan jaringan sempit:** Tanpa [Ingress](../../../05-lampiran/glosarium.md#ingress), NetworkPolicy dapat membatasi worker hanya mengakses PostgreSQL, Redis, dan egress API WhatsApp.

Trade-off utamanya adalah overhead memori dasar karena minimal dua proses Node.js hidup beserta connection pool database dan Redis masing-masing. Untuk tim SaaS, biaya ini tetap jauh lebih murah dibanding downtime API publik. Hitung ukuran pool koneksi PostgreSQL (atau PgBouncer) dari total `maxReplicas` API ditambah worker agar tidak menembus `max_connections`.

### Lifecycle Pod, Probe, dan Graceful Shutdown di NestJS

Kubernetes menentukan apakah sebuah container sehat, siap menerima trafik, atau harus di-restart bukan dari status proses OS semata, melainkan melalui tiga jenis [probe](../../../05-lampiran/glosarium.md#probe) yang dijalankan berkala oleh `kubelet`:

| Jenis Probe | Tujuan Utama | Tindakan `kubelet` Jika Gagal | Contoh Path pada AntreRapi |
|---|---|---|---|
| `startupProbe` | Melindungi container yang lambat saat cold start agar tidak langsung dibunuh | Menunda `livenessProbe` dan `readinessProbe`; merestart container bila batas `failureThreshold` habis | `GET /health/live` (toleransi awal lebih longgar) |
| `livenessProbe` | Mendeteksi deadlock, event loop macet, atau state proses yang tidak dapat pulih sendiri | Merestart container (menggantinya dengan instance baru) | `GET /health/live` (cek ringan proses hidup) |
| `readinessProbe` | Menentukan apakah Pod siap menerima request dari `Service` | Mencabut IP Pod dari EndpointSlice `Service` sementara, **tanpa** merestart container | `GET /health/ready` (cek koneksi DB dan Redis) |

Pemisahan `livenessProbe` dan `readinessProbe` sangat krusial. Jika PostgreSQL putus 20 detik dan `livenessProbe` ikut mengecek database, `kubelet` me-restart seluruh Pod serentak dan memicu restart storm saat database pulih. Dengan `readinessProbe` yang mengecek database/Redis dan `livenessProbe` ringan (hanya kesehatan proses), Pod cukup ditarik sementara dari load balancer lalu otomatis pulih. Pada **AntreRapi**, integrasi `@nestjs/terminus` dari Modul 44 juga menandai status readiness sebagai tidak siap begitu shutdown [signal](../../../05-lampiran/glosarium.md#signal) diterima.

Alur [graceful shutdown](../../../05-lampiran/glosarium.md#graceful-shutdown) pada Kubernetes tidak terjadi secara instan melainkan bersifat paralel dan asinkron antara control plane, data plane jaringan, dan container. Diagram berikut merangkum urutan kritisnya.

```mermaid
sequenceDiagram
    participant K8S as API Server / Control Plane
    participant EPS as EndpointSlice / kube-proxy
    participant KBL as kubelet
    participant APP as Pod NestJS (API / Worker)

    K8S->>KBL: Tandai Pod sebagai Terminating
    K8S->>EPS: Cabut IP Pod dari Service
    KBL->>APP: Jalankan preStop hook (mis. sleep 5s)
    Note over EPS,APP: Jeda agar propagasi aturan jaringan selesai
    KBL->>APP: Kirim SIGTERM ke PID 1
    APP->>APP: Stop koneksi baru, selesaikan in-flight request/job
    APP->>APP: Tutup pool DB, worker.close(), Redis quit()
    APP-->>KBL: Exit 0 sebelum grace period habis
    KBL->>APP: Jika lewat 30s, kirim SIGKILL paksa
```

Dua detail kritis sering terlewat:

1. **Propagasi jaringan vs `SIGTERM`:** Pencabutan IP dari EndpointSlice berjalan paralel dengan sinyal ke `kubelet`. Tambahkan `preStop` singkat (misalnya `sleep 5`) agar proxy/Ingress selesai memperbarui rute sebelum server HTTP ditutup, mencegah error `502` saat [rolling update](../../../05-lampiran/glosarium.md#rolling-update).
2. **`terminationGracePeriodSeconds` dan `worker.close()`:** Default Kubernetes adalah `30` detik. Di NestJS, `app.enableShutdownHooks()` wajib dipanggil agar `SIGTERM`/`SIGINT` menjalankan hook `onModuleDestroy` dan `onApplicationShutdown`. Pada worker BullMQ, panggil `await worker.close()` untuk berhenti mengambil job baru dan menunggu job aktif tuntas. Karena SDK TypeScript BullMQ tidak punya timeout bawaan pada `close()`, pastikan `terminationGracePeriodSeconds` lebih besar dari durasi `preStop` ditambah estimasi job terlama agar `SIGKILL` tidak memicu job stalled.

### Resource request, limit, QoS class, dan SecurityContext

Setiap container di dalam spesifikasi Pod memiliki dua pasangan parameter [resource](../../../05-lampiran/glosarium.md#resource) untuk CPU dan memori:

- **`resources.requests`:** Jumlah minimal yang dijamin tersedia di node tempat Pod dijadwalkan. `kube-scheduler` memakai nilai ini untuk menentukan apakah node masih muat menampung Pod baru. Selain itu, [HPA](../../../05-lampiran/glosarium.md#hpa) menghitung persentase utilisasi CPU terhadap `requests.cpu`, **bukan** terhadap limit maupun kapasitas seluruh mesin node.
- **`resources.limits`:** Batas atas keras yang diberlakukan kernel Linux (melalui cgroups). Jika container melampaui `limits.cpu`, proses di-throttle sehingga latensi naik tajam tetapi Pod tetap hidup. Sebaliknya, jika container melampaui `limits.memory`, kernel langsung mematikan proses dengan status `OOMKilled` (exit code `137`).

Berdasarkan kombinasi `requests` dan `limits`, Kubernetes mengklasifikasikan setiap Pod ke dalam salah satu dari tiga kelas Quality of Service (QoS) yang menentukan urutan penggusuran (eviction) saat node kehabisan memori:

| Kelas QoS | Kondisi Konfigurasi | Prioritas Bertahan saat Tekanan Memori | Kecocokan untuk AntreRapi |
|---|---|---|---|
| `Guaranteed` | Setiap container menetapkan `requests` = `limits` untuk CPU dan memori | Paling tinggi (paling akhir digusur) | Cocok untuk database stateful atau API transaksi kritis bila anggaran headroom mencukupi |
| `Burstable` | Setidaknya satu container menetapkan `requests` atau `limits`, tidak memenuhi syarat `Guaranteed` | Menengah | Umum dipakai untuk API dan worker Node.js agar dapat meminjam burst CPU saat cold start |
| `BestEffort` | Tidak ada `requests` maupun `limits` sama sekali | Paling rendah (pertama kali dibunuh saat node penuh) | **Dilarang di production**; tidak bisa dipakai oleh HPA berbasis utilisasi CPU |

Di Node.js, memori di luar heap V8 (Buffer, native addon, stack) ikut dihitung dalam total RSS cgroup. Karena itu setel `--max-old-space-size` sekitar 65%–75% dari `limits.memory` (misalnya `384` MB untuk limit `512Mi`) agar garbage collector bekerja sebelum Pod terkena `OOMKilled`.

Selain batas resource, perkeras `securityContext` agar container tidak berjalan sebagai UID `0` (root): aktifkan `runAsNonRoot: true`, `allowPrivilegeEscalation: false`, `capabilities: { drop: ["ALL"] }`, dan `readOnlyRootFilesystem: true` (dengan volume `emptyDir` pada `/tmp` bila diperlukan). Lapisan ini membatasi dampak bila terjadi kerentanan RCE pada dependency, melengkapi praktik [supply chain security](../../../05-lampiran/glosarium.md#supply-chain-security) di Modul 43.

### Autoscaling: HPA berbasis CPU vs queue depth (KEDA)

[HorizontalPodAutoscaler](../../../05-lampiran/glosarium.md#hpa) (HPA) menyesuaikan jumlah replika `Deployment` secara otomatis agar utilisasi metrik mendekati target yang diinginkan. Formula dasarnya pada controller Kubernetes dinyatakan sebagai pembulatan ke atas dari rasio metrik saat ini terhadap metrik target:

$$\text{desiredReplicas} = \left\lceil \text{currentReplicas} \times \frac{\text{currentMetricValue}}{\text{desiredMetricValue}} \right\rceil$$

Hasil perhitungan dijepit ke rentang `minReplicas..maxReplicas`. Contohnya, dengan `2` replika, CPU `140%` terhadap `requests.cpu`, dan target `70%`, HPA menghitung `Math.ceil(2 * (140 / 70)) = 4`; untuk `8` replika dan CPU `150%` pada batas `maxReplicas: 10`, hasil mentah `18` dijepit ke `10`. Toleransi default 10% dan jendela stabilisasi `scaleDown` (default 300 detik) mencegah thrashing saat trafik berfluktuasi sebentar.

Namun HPA berbasis CPU sering gagal untuk `antrerapi-worker` BullMQ karena worker bersifat **I/O-bound**. Saat 10.000 job menunggu respons gateway WhatsApp, CPU bisa bertahan di 15% sehingga HPA justru menurunkan replika di tengah lonjakan antrean. Solusinya adalah **KEDA** memakai scaler `redis` (Redis Lists) yang memantau key antrean `bull:<nama_antrean>:wait`. Bila target `listLength` adalah 5 job per replika dan backlog mencapai 50 job, KEDA menaikkan replika ke 10 dalam batas `minReplicaCount..maxReplicaCount` (pertahankan minimal `1` replika untuk SaaS aktif bila ingin menghindari cold start).

Berikut contoh ilustratif deklarasi `ScaledObject` KEDA untuk antrean pengingat AntreRapi (referensi manifest di luar project simulasi offline `./kode/`):

```yaml
# Contoh konfigurasi deklaratif (referensi di luar lab offline)
apiVersion: keda.sh/v1alpha1
kind: ScaledObject
metadata:
  name: antrerapi-worker-scaler
  namespace: antrerapi-prod
spec:
  scaleTargetRef:
    name: antrerapi-worker
  minReplicaCount: 1
  maxReplicaCount: 6
  pollingInterval: 15
  cooldownPeriod: 300
  triggers:
    - type: redis
      metadata:
        address: redis.antrerapi-prod.svc.cluster.local:6379
        listName: "bull:whatsapp-reminder:wait"
        listLength: "5"
      authenticationRef:
        name: keda-redis-auth
```

Kredensial Redis pada contoh di atas tidak diletakkan sebagai plaintext di manifest `ScaledObject`, melainkan direferensikan lewat `TriggerAuthentication` (`keda-redis-auth`) yang membaca Kubernetes `Secret`. Anda juga tetap perlu membatasi [backpressure](../../../05-lampiran/glosarium.md#backpressure) di sisi worker (opsi `concurrency` dan rate limiter BullMQ) serta menyiapkan mekanisme [retry](../../../05-lampiran/glosarium.md#retry) dan [dead-letter queue](../../../05-lampiran/glosarium.md#dlq) agar penambahan replika worker tidak justru menabrak rate limit API WhatsApp pihak ketiga.

### ConfigMap, Secret, Helm chart, dan GitOps dengan Argo CD

Mengikuti prinsip [12-factor app](../../../05-lampiran/glosarium.md#twelve-factor-app), satu artefak image container yang sama harus bisa di-deploy ke lingkungan lokal, staging, maupun production tanpa di-build ulang. Di Kubernetes, konfigurasi non-sensitif (`NODE_ENV`, `PORT`, `LOG_LEVEL`, zona waktu tampilan default `Asia/Jakarta`) dipisahkan ke `ConfigMap`, sedangkan data rahasia (password database, URI Redis berpassword, master key enkripsi, token WhatsApp) dirujuk lewat `Secret`.

> [!CAUTION]
> **Keamanan:** Objek `Secret` bawaan Kubernetes secara default hanya di-encode dengan **Base64**, bukan dienkripsi kuat. Siapa pun yang memiliki hak baca `Secret` di RBAC cluster (atau akses ke file YAML di Git) dapat langsung membaca nilai aslinya dengan satu perintah decode. Di production, aktifkan enkripsi etcd at-rest, batasi akses dengan [RBAC](../../../05-lampiran/glosarium.md#rbac) prinsip least privilege, dan kelola nilainya melalui sistem [secret management](../../../05-lampiran/glosarium.md#secret-management) eksternal seperti External Secrets Operator (sinkronisasi ke GCP Secret Manager / Vault) alih-alih meng-commit plaintext ke Git.

Saat seluruh manifest—mulai dari `Deployment` API, `Deployment` worker, `Service`, `Ingress`, `ConfigMap`, `HPA`, `PodDisruptionBudget`, hingga `Job` migrasi—tumbuh menjadi belasan file YAML, kita mengemasnya ke dalam sebuah [Helm](../../../05-lampiran/glosarium.md#helm) chart. Helm memisahkan struktur template (`templates/`) dari parameter spesifik lingkungan (`values.yaml`, `values-local.yaml`, `values-prod.yaml`). Pola ini memungkinkan tim menguji manifest yang sama persis di cluster lokal (misalnya `kind` atau Kubernetes bawaan Docker Desktop) dengan sumber daya kecil (`replicas: 1`, tanpa TLS publik) dan di production dengan skala penuh (`hpaMin: 2`, `hpaMax: 10`, domain `api.antrerapi.test`).

Dua mekanisme penting saat memadukan Helm dan Argo CD:

1. **Helm hooks dan [migration](../../../05-lampiran/glosarium.md#migration) database:** Jalankan `prisma migrate deploy` lewat Kubernetes `Job` tunggal beranotasi `helm.sh/hook: pre-upgrade` (atau Argo CD `PreSync` hook) dengan `helm.sh/hook-weight` deterministik dan `helm.sh/hook-delete-policy: before-hook-creation,hook-succeeded`. Gunakan pola expand/contract pada [Prisma Migrate](../../../05-lampiran/glosarium.md#prisma-migrate) agar Pod lama tidak crash selama [zero-downtime deployment](../../../05-lampiran/glosarium.md#zero-downtime-deployment).
2. **[GitOps](../../../05-lampiran/glosarium.md#gitops) Argo CD:** Alih-alih push dari CI memakai kredensial admin, Argo CD menarik state Git, menerapkan manifest berurutan lewat **sync waves** (`argocd.argoproj.io/sync-wave`), dan mengoreksi drift `OutOfSync`.

Selalu pin image memakai [tag](../../../05-lampiran/glosarium.md#tag) versi eksplisit atau [digest](../../../05-lampiran/glosarium.md#digest) SHA-256 bertanda tangan—jangan `:latest`, karena dua Pod berbeda bisa menarik isi image yang tidak sama.

### Batasan lab simulasi offline dibanding cluster production

Sangat penting untuk jujur mengenai apa yang sebenarnya dijalankan oleh project praktik di modul ini. Folder `kode/antrerapi-k8s/` **bukan** cluster Kubernetes sungguhan, tidak menyalakan runtime container Docker Engine/BuildKit, tidak menjalankan binary Helm CLI, serta tidak memanggil controller Argo CD atau KEDA. Project tersebut adalah **lab simulasi validasi kebijakan offline** berbasis NestJS 12 yang memverifikasi kontrak JSON spesifikasi Helm chart lewat HTTP endpoint dan integration test Supertest/Vitest.

| Kemampuan | Lab Offline (`kode/antrerapi-k8s/`) | Infrastruktur Production / Cluster Lokal M4 |
|---|---|---|
| Validasi aturan workload | Mengecek boolean/angka `HelmChartSpec` di memori (`K8sManifestService`) | Admission controller (Kyverno/OPA Gatekeeper), Pod Security Admission, `helm lint` |
| Isolasi API vs worker | Flag `separateFromApi: boolean` | Dua `Deployment` terpisah dengan `Service`, `NetworkPolicy`, dan pool koneksi masing-masing |
| Kesehatan & lifecycle | `app.enableShutdownHooks()` di `src/main.ts` | `kubelet` menjalankan `startupProbe`, `livenessProbe`, `readinessProbe`, `preStop`, `SIGTERM`/`SIGKILL` |
| Autoscaling | Validasi batas angka `hpaMin >= 2` dan `hpaMax >= hpaMin` + fungsi kalkulasi latihan | `HorizontalPodAutoscaler` + Metrics Server (CPU/memori) dan KEDA (`bull:<queue>:wait`) |
| Distribusi & GitOps | Tidak melakukan render YAML atau sinkronisasi Git | `helm template`/`helm upgrade`, Argo CD `Application` + sync waves, registry OCI bertanda tangan Cosign |
| Secret & observabilitas | Tidak memuat secret atau exporter OTLP | External Secrets Operator / Secret Manager, etcd encryption, OpenTelemetry Collector + Grafana stack |

Pemisahan ini disengaja agar Anda dapat menuntaskan seluruh pengujian otomatis di komputer mana pun tanpa hambatan RAM atau konfigurasi cluster, sekaligus tetap paham persis komponen nyata apa saja yang wajib Anda pasang ketika menerapkan kriteria Capstone M4 di `kind`, Kubernetes bawaan Docker Desktop, atau platform cloud terkelola.

## Praktik

Pada bagian ini kita menelusuri seluruh file nyata di `kode/antrerapi-k8s/` agar setiap aturan bisnis validasi dan alur pengujiannya transparan.

### Langkah 1 · Memahami struktur project `antrerapi-k8s`

Struktur direktori modul `45-kubernetes/` adalah sebagai berikut:

```text
45-kubernetes/
├── README.md
├── kode/
│   ├── README.md
│   ├── uji.ps1
│   └── antrerapi-k8s/
│       ├── package.json
│       ├── tsconfig.json
│       ├── tsconfig.build.json
│       ├── vitest.config.ts
│       ├── src/
│       │   ├── app.module.ts
│       │   ├── k8s-manifest.controller.ts
│       │   ├── k8s-manifest.service.ts
│       │   └── main.ts
│       └── test/
│           └── k8s-manifest.spec.ts
└── solusi/
    ├── latihan-1/
    ├── latihan-2/
    ├── latihan-3/
    └── latihan-4/
```

File `kode/antrerapi-k8s/package.json` mem-pin seluruh versi dependency secara eksplisit tanpa wildcard, memakai ESM (`"type": "module"`), `pnpm@10.15.0`, NestJS `12.6.3`, TypeScript `7.0.2`, dan Vitest `5.1.2`:

```json
{
  "name": "antrerapi-k8s",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "packageManager": "pnpm@10.15.0",
  "scripts": {
    "build": "tsc -p tsconfig.build.json",
    "typecheck": "tsc --noEmit",
    "test": "vitest run"
  },
  "dependencies": {
    "@nestjs/common": "12.6.3",
    "@nestjs/core": "12.6.3",
    "@nestjs/platform-express": "12.6.3",
    "reflect-metadata": "0.2.2",
    "rxjs": "7.8.2",
    "zod": "4.6.7"
  },
  "devDependencies": {
    "@nestjs/testing": "12.6.3",
    "@swc/core": "1.16.30",
    "@types/node": "26.6.11",
    "@types/supertest": "7.2.1",
    "supertest": "7.3.2",
    "typescript": "7.0.2",
    "unplugin-swc": "2.0.0",
    "vitest": "5.1.2"
  }
}
```

Perhatikan bahwa TypeScript `tsconfig.json` mengaktifkan `"strict": true`, `"noImplicitOverride": true`, `"module": "nodenext"`, serta `"experimentalDecorators": true` dan `"emitDecoratorMetadata": true` agar metadata decorator NestJS tetap bekerja dengan baik di Vitest melalui `unplugin-swc`. Karena memakai `"module": "nodenext"`, seluruh import relatif antarfile TypeScript menyertakan ekstensi `.js`.

### Langkah 2 · Kontrak validasi dan logika kebijakan di `K8sManifestService`

Inti kebijakan Kubernetes modul ini dikemas di dalam `K8sManifestService`. Service ini mendefinisikan interface `HelmChartSpec` yang memodelkan atribut minimum `apiDeployment` dan `workerDeployment`, lalu mengumpulkan seluruh pelanggaran dalam array `errors` alih-alih berhenti pada kesalahan pertama.

```typescript
// File: src/k8s-manifest.service.ts
import { Injectable } from '@nestjs/common';

export interface HelmChartSpec {
  apiDeployment: {
    replicas: number;
    hasLivenessProbe: boolean;
    hasReadinessProbe: boolean;
    hasResourceLimits: boolean;
    runAsNonRoot: boolean;
    hpaMin: number;
    hpaMax: number;
  };
  workerDeployment: {
    separateFromApi: boolean;
    hasResourceLimits: boolean;
    runAsNonRoot: boolean;
  };
}

@Injectable()
export class K8sManifestService {
  validateHelmSpec(spec: HelmChartSpec): { valid: boolean; errors: string[] } {
    const errors: string[] = [];
    const { apiDeployment: api, workerDeployment: worker } = spec;

    if (!api.hasLivenessProbe || !api.hasReadinessProbe) {
      errors.push('API Deployment wajib memiliki livenessProbe dan readinessProbe');
    }
    if (!api.hasResourceLimits || !worker.hasResourceLimits) {
      errors.push('Semua Deployment wajib menetapkan resource limits');
    }
    if (!api.runAsNonRoot || !worker.runAsNonRoot) {
      errors.push('SecurityContext wajib runAsNonRoot: true');
    }
    if (!worker.separateFromApi) {
      errors.push('Worker BullMQ wajib dipisahkan dari Deployment API');
    }
    if (api.hpaMin < 2 || api.hpaMax < api.hpaMin) {
      errors.push('HPA API minimal 2 replika');
    }

    return { valid: errors.length === 0, errors };
  }
}
```

Mengembalikan daftar penuh `errors` (aliran fail-all, bukan fail-fast) sangat membantu ketika validator dijalankan di tahap CI/CD: engineer dapat memperbaiki seluruh kekurangan spesifikasi sekaligus dalam satu commit tanpa siklus push berulang. Perhatikan juga lima invarian utama yang dijaga:

1. API wajib memiliki `livenessProbe` sekaligus `readinessProbe`.
2. Baik API maupun worker wajib memiliki batas `resources.limits`.
3. Keduanya wajib menetapkan `runAsNonRoot: true`.
4. Worker BullMQ wajib dipisah dari Deployment API (`separateFromApi: true`).
5. `hpaMin` minimal `2` (menghindari single point of failure selama rolling update maupun gangguan satu node) dan `hpaMax` tidak boleh lebih kecil dari `hpaMin`.

Sebagai catatan jujur tentang keterbatasan implementasi lab saat ini: `K8sManifestService` belum memvalidasi nilai `api.replicas` (misalnya bisa saja dikirim `0` atau `-1` sementara `hpaMin: 2`), belum memeriksa `requests` maupun rasio memory limit terhadap `--max-old-space-size`, dan belum memeriksa input runtime menggunakan skema `zod` yang sudah terpasang di `package.json`. Memperkuat validasi runtime dan menambahkan pemeriksaan tag `:latest` atau secret plaintext adalah materi yang baik untuk Anda kembangkan sendiri dan diuji melalui latihan.

### Langkah 3 · Endpoint HTTP dan shutdown hook di bootstrap NestJS

Controller menerima payload JSON pada `POST /v1/k8s/validate-helm` lalu meneruskannya ke `K8sManifestService`. Perhatikan penggunaan `import { type HelmChartSpec, ... }` agar sesuai aturan ESM dan TypeScript strict ketika tipe hanya dipakai saat kompilasi.

```typescript
// File: src/k8s-manifest.controller.ts
import { Body, Controller, Post } from '@nestjs/common';
import { type HelmChartSpec, K8sManifestService } from './k8s-manifest.service.js';

@Controller('v1/k8s')
export class K8sManifestController {
  constructor(private readonly k8s: K8sManifestService) {}

  @Post('validate-helm')
  validate(@Body() spec: HelmChartSpec) {
    return this.k8s.validateHelmSpec(spec);
  }
}
```

Keduanya dirangkai dalam `AppModule`:

```typescript
// File: src/app.module.ts
import { Module } from '@nestjs/common';
import { K8sManifestController } from './k8s-manifest.controller.js';
import { K8sManifestService } from './k8s-manifest.service.js';

@Module({
  controllers: [K8sManifestController],
  providers: [K8sManifestService],
})
export class AppModule {}
```

Pada `src/main.ts`, baris `app.enableShutdownHooks()` adalah kunci agar proses NestJS merespons sinyal `SIGTERM` dari Kubernetes secara benar saat container dihentikan atau di-rollout:

```typescript
// File: src/main.ts
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();
  await app.listen(process.env.PORT ?? 3000);
}
void bootstrap();
```

Tanpa `enableShutdownHooks()`, NestJS tidak akan memanggil hook `onModuleDestroy` atau `onApplicationShutdown` ketika `kubelet` mengirim `SIGTERM`, sehingga koneksi terbuka bisa menggantung sampai `SIGKILL` dijatuhkan. Perlu dicatat juga bahwa `src/main.ts` memakai `process.env.PORT ?? 3000` sehingga port runtime dapat disuntikkan secara fleksibel melalui `ConfigMap` di cluster.

### Langkah 4 · Integration test dengan `TestingModule` dan Supertest

File test menginisialisasi modul NestJS lengkap tanpa membuka port jaringan statis, lalu mengirim dua permintaan ke `POST /v1/k8s/validate-helm`: satu spesifikasi produksi valid dan satu spesifikasi tidak valid yang melanggar semua aturan sekaligus.

```typescript
// File: test/k8s-manifest.spec.ts
import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import { AppModule } from '../src/app.module.js';

describe('Modul 45 · Kubernetes & Helm Validation', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('memvalidasi pemisahan API & worker BullMQ, probe, resource limits, dan HPA', async () => {
    const okRes = await request(app.getHttpServer())
      .post('/v1/k8s/validate-helm')
      .send({
        apiDeployment: {
          replicas: 2,
          hasLivenessProbe: true,
          hasReadinessProbe: true,
          hasResourceLimits: true,
          runAsNonRoot: true,
          hpaMin: 2,
          hpaMax: 8,
        },
        workerDeployment: {
          separateFromApi: true,
          hasResourceLimits: true,
          runAsNonRoot: true,
        },
      })
      .expect(201);
    expect(okRes.body.valid).toBe(true);

    const badRes = await request(app.getHttpServer())
      .post('/v1/k8s/validate-helm')
      .send({
        apiDeployment: {
          replicas: 1,
          hasLivenessProbe: false,
          hasReadinessProbe: false,
          hasResourceLimits: false,
          runAsNonRoot: false,
          hpaMin: 1,
          hpaMax: 3,
        },
        workerDeployment: {
          separateFromApi: false,
          hasResourceLimits: false,
          runAsNonRoot: false,
        },
      })
      .expect(201);
    expect(badRes.body.valid).toBe(false);
    expect(badRes.body.errors.length).toBeGreaterThanOrEqual(4);
  });
});
```

Perhatikan status HTTP yang dikembalikan default `@Post()` di NestJS adalah `201 Created`, dan seluruh lifecycle ditutup rapi melalui `await app.close()` pada `afterAll`.

### Menjalankan dan menguji

Jalankan script verifikasi otomatis dari root folder modul `45-kubernetes/` menggunakan PowerShell. Script `kode/uji.ps1` akan menjalankan `pnpm install --frozen-lockfile`, `pnpm run build`, `pnpm run typecheck`, dan `pnpm test` secara berurutan:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Hasil yang diharapkan:

```text
Lockfile is up to date, resolution step is skipped
Already up to date
Done in 853ms using pnpm v10.15.0

> antrerapi-k8s@0.1.0 build
> tsc -p tsconfig.build.json

> antrerapi-k8s@0.1.0 typecheck
> tsc --noEmit

> antrerapi-k8s@0.1.0 test
> vitest run

 ✓ test/k8s-manifest.spec.ts (1 test)
   ✓ Modul 45 · Kubernetes & Helm Validation (1)
     ✓ memvalidasi pemisahan API & worker BullMQ, probe, resource limits, dan HPA

 Test Files  1 passed (1)
      Tests  1 passed (1)

LULUS antrerapi-k8s
```

Untuk memverifikasi keempat solusi latihan di luar Vitest, Node.js test runner bawaan dapat dijalankan langsung dari root folder modul:

```powershell
node --test .\solusi\latihan-1\deployment-guard.test.ts .\solusi\latihan-2\hpa-scaling-calc.test.ts .\solusi\latihan-3\worker-api-split.test.ts .\solusi\latihan-4\helm-values-validator.test.ts
```

Hasil yang diharapkan:

```text
✔ Deployment Pod wajib memenuhi probe, resource limits, dan runAsNonRoot
✔ HPA menghitung target replika dalam batas min..max
✔ Worker BullMQ harus berada di Deployment terpisah dari HTTP API
✔ Helm values.yaml menolak tag :latest dan secret plaintext
ℹ tests 4
ℹ suites 0
ℹ pass 4
ℹ fail 0
```

## Konvensi & best practice production

Tim platform yang mengoperasikan aplikasi NestJS di Kubernetes biasanya menegakkan sejumlah konvensi ketat agar deployment tetap dapat diprediksi pada skala besar:

- **Pasang `PodDisruptionBudget` (PDB) untuk setiap Deployment kritis.** PDB mencegah gangguan sukarela seperti `kubectl drain` atau upgrade node mematikan terlalu banyak replika sekaligus. Dengan `hpaMin: 2`, atur `minAvailable: 1` (atau `maxUnavailable: 1`) sehingga minimal satu Pod selalu sehat melayani booking selama pemeliharaan node berlangsung. Perlu diingat bahwa PDB melindungi dari Eviction API, bukan dari penghapusan manual `Deployment` ataupun proses rolling update langsung (yang dikontrol oleh `strategy.rollingUpdate.maxSurge` dan `maxUnavailable`).
- **Sebar replika lintas failure domain.** Gunakan `topologySpreadConstraints` berbasis `topology.kubernetes.io/zone` agar dua replika `antrerapi-api` tidak jatuh di satu availability zone yang sama. Tanpa aturan ini, kegagalan satu rak server atau zone dapat membuat dua replika ikut mati serentak meskipun `minReplicas: 2`.
- **Gunakan tag semantik immutable atau digest SHA-256.** Cocokkan artefak yang di-deploy dengan image hasil CI/CD yang telah di-scan dan ditandatangani (seperti alur Cosign dan SBOM di Modul 43). Atur `imagePullPolicy: IfNotPresent` saat menggunakan digest/tag tetap dan hindari `latest`.
- **Pisahkan migrasi database dengan pola expand/contract.** Jalankan migrasi sebagai Kubernetes `Job` tunggal sebelum Deployment diperbarui (Helm `pre-upgrade` hook atau Argo CD `PreSync` hook) lengkap dengan `helm.sh/hook-weight` serta `helm.sh/hook-delete-policy: before-hook-creation,hook-succeeded`.
- **Jangan lupakan observability dan cardinalitas metrik.** Pastikan container mengekspor trace dan metrik ke [OpenTelemetry](../../../05-lampiran/glosarium.md#opentelemetry) Collector (bukan exporter in-memory) serta menyertakan `app.kubernetes.io/name`, `app.kubernetes.io/version`, dan `app.kubernetes.io/component` pada label standar Kubernetes agar metrik per workload (`api` vs `worker`) mudah dikelompokkan di dashboard tanpa memasukkan `tenantId` ke label metrik.
- **Tentukan batas waktu shutdown selaras.** Selaraskan `preStop` hook, `terminationGracePeriodSeconds`, durasi request timeout HTTP/Ingress, dan batas durasi job BullMQ agar tidak ada koneksi atau job terputus di tengah rollout.

> [!IMPORTANT]
> **Di production:** Jangan pernah memakai endpoint `200 OK` statis sebagai `readinessProbe`. Pastikan `GET /health/ready` benar-benar memeriksa konektivitas PostgreSQL dan Redis dengan timeout singkat (misalnya 1–2 detik) sehingga Kubernetes tidak mengirim trafik ke Pod baru sebelum koneksi pool Prisma dan BullMQ benar-benar siap. Sebaliknya, jaga agar `GET /health/live` tetap ringan dan tidak bergantung ke layanan eksternal agar gangguan database sementara tidak memicu restart massal seluruh Pod API.

## Kesalahan umum (anti-pattern)

Berikut empat kesalahan yang paling sering terjadi saat tim pertama kali memindahkan aplikasi NestJS ke Kubernetes.

### 1. Menggabungkan HTTP API dan worker BullMQ dalam satu Pod

```yaml
# Contoh konfigurasi salah (referensi ilustratif)
apiVersion: apps/v1
kind: Deployment
metadata:
  name: antrerapi-all-in-one
spec:
  replicas: 2
  template:
    spec:
      containers:
        - name: api-and-worker
          image: ghcr.io/example/antrerapi:v1.4.0
          env:
            - name: RUN_HTTP_API
              value: "true"
            - name: RUN_BULLMQ_WORKER
              value: "true"
```

Akibatnya: saat antrean pengiriman pengingat WhatsApp melonjak tajam, konsumsi CPU dan memori worker ikut melumpuhkan endpoint booking publik. Tim juga tidak bisa melakukan scaling worker berdasarkan panjang antrean Redis tanpa ikut menggandakan koneksi dan replika HTTP API.

```yaml
# Contoh konfigurasi benar (referensi ilustratif)
apiVersion: apps/v1
kind: Deployment
metadata:
  name: antrerapi-api
spec:
  replicas: 2
  template:
    spec:
      containers:
        - name: api
          image: ghcr.io/example/antrerapi@sha256:0000000000000000000000000000000000000000000000000000000000000001
          command: ["node", "dist/main.js"]
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: antrerapi-worker
spec:
  replicas: 1
  template:
    spec:
      containers:
        - name: worker
          image: ghcr.io/example/antrerapi@sha256:0000000000000000000000000000000000000000000000000000000000000001
          command: ["node", "dist/worker.js"]
```

### 2. Memasang `livenessProbe` dan `readinessProbe` ke pemeriksaan database yang sama

```yaml
# Contoh konfigurasi salah (referensi ilustratif)
livenessProbe:
  httpGet:
    path: /health/ready
    port: 3000
readinessProbe:
  httpGet:
    path: /health/ready
    port: 3000
```

Akibatnya: begitu PostgreSQL mengalami failover 15–30 detik, seluruh Pod `antrerapi-api` gagal pada `livenessProbe` dan di-restart bersamaan oleh `kubelet`. Ketika database kembali sehat, cluster dilanda restart storm dan koneksi dingin yang memperpanjang downtime jauh lebih lama dari gangguan aslinya.

```yaml
# Contoh konfigurasi benar (referensi ilustratif)
startupProbe:
  httpGet:
    path: /health/live
    port: 3000
  failureThreshold: 12
  periodSeconds: 5
livenessProbe:
  httpGet:
    path: /health/live
    port: 3000
  periodSeconds: 10
readinessProbe:
  httpGet:
    path: /health/ready
    port: 3000
  periodSeconds: 5
  timeoutSeconds: 2
```

### 3. Menjalankan `prisma migrate deploy` di entrypoint setiap replika Pod

```dockerfile
# Contoh konfigurasi salah (referensi ilustratif)
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/main.js"]
```

Akibatnya: ketika HPA menambah 5 replika sekaligus atau saat rolling update berjalan, beberapa Pod mengeksekusi migrasi database pada saat yang bersamaan. Hal ini memicu race condition, lock contention pada tabel `_prisma_migrations`, kegagalan startup pod, dan risiko migrasi berhenti di tengah jalan pada tabel transaksi yang besar.

```yaml
# Contoh konfigurasi benar (referensi ilustratif)
apiVersion: batch/v1
kind: Job
metadata:
  name: antrerapi-db-migrate
  annotations:
    "helm.sh/hook": pre-upgrade,pre-install
    "helm.sh/hook-weight": "-5"
    "helm.sh/hook-delete-policy": before-hook-creation,hook-succeeded
spec:
  backoffLimit: 1
  template:
    spec:
      restartPolicy: Never
      securityContext:
        runAsNonRoot: true
      containers:
        - name: migrate
          image: ghcr.io/example/antrerapi-migrator@sha256:0000000000000000000000000000000000000000000000000000000000000002
          command: ["npx", "prisma", "migrate", "deploy"]
```

> [!WARNING]
> **Jebakan:** Menjalankan migrasi database `prisma migrate deploy` di `entrypoint` setiap replika Pod saat startup bukan hanya memicu race condition ketika HPA menambah beberapa Pod bersamaan, tetapi juga membuat setiap container runtime wajib memegang kredensial DDL database berhak tinggi (seperti `ALTER TABLE`). Pisahkan kredensial migrasi di `Job` hook tunggal dan berikan hak minimal (DML saja) kepada `antrerapi-api` dan `antrerapi-worker`.

### 4. Menggunakan tag `:latest` dan menaruh secret plaintext di `values.yaml`

```yaml
# Contoh values.yaml salah (referensi ilustratif)
image:
  repository: ghcr.io/example/antrerapi
  tag: latest
database:
  password: "PasswordRahasia123"
```

Akibatnya: rollback menjadi tidak deterministik karena tag `:latest` dapat berubah isi kapan saja tanpa perubahan Git commit, sementara password database langsung bocor ke riwayat Git dan siapa pun yang memiliki akses clone repository.

```yaml
# Contoh values.yaml benar (referensi ilustratif)
image:
  repository: ghcr.io/example/antrerapi
  tag: v1.4.0
  pullPolicy: IfNotPresent
database:
  existingSecret: antrerapi-db-credentials
  passwordKey: password
```

## Di dunia nyata

Pada platform SaaS reservasi seperti **AntreRapi (PT Antre Rapi Nusantara)**, pola trafik harian cenderung sangat tidak merata. Menjelang akhir pekan atau jam makan siang, ratusan pelanggan salon dan klinik membuka widget booking di `*.antrerapi.test` hampir serentak untuk mengunci slot favorit mereka. Pada pukul 18.00 hingga 19.00 waktu setempat (`Asia/Jakarta`, `Asia/Makassar`, dan `Asia/Jayapura`), scheduler mendorong ribuan job pengingat H-1 ke antrean BullMQ. Jika trafik HTTP dan pengiriman WhatsApp berada di satu Deployment, keterlambatan respons gateway pihak ketiga saat sore hari langsung mengganggu konversi booking pelanggan baru.

Dengan memisahkan `antrerapi-api` (HPA berbasis CPU dengan `minReplicas: 2`) dan `antrerapi-worker` (KEDA berbasis panjang antrean `bull:whatsapp-reminder:wait`), tim kecil AntreRapi dapat menjaga SLO latensi widget sekaligus menghemat biaya compute di luar jam sibuk. Menjelang tanggal rilis fitur baru, perubahan versi cukup masuk melalui pull request ke repository GitOps; Argo CD memicu `PreSync` migration Job menggunakan pola expand/contract, menjalankan rolling update tanpa memutus koneksi pelanggan yang sedang membayar DP, dan bila metrik burn rate alert dari Modul 44 memicu alarm, rollback cukup dilakukan dengan mengembalikan satu commit Git.

Penting juga memahami posisi strategis modul ini pada perjalanan arsitektur: di Capstone M4 Anda menguji Helm chart pada cluster Kubernetes lokal (`kind` atau Docker Desktop) untuk menguasai mekanik orkestrasi standar industri, lalu di Modul 46 Anda akan menimbang kapan layanan startup kecil lebih rasional dijalankan di layanan serverless container terkelola (seperti GCP Cloud Run service + worker pool) dibandingkan menanggung biaya dan kompleksitas operasional cluster Kubernetes penuh.

## Latihan

Kerjakan empat latihan berjenjang berikut tanpa melihat folder `solusi/`, lalu verifikasi implementasi Anda dengan `node --test`:

1. **[Dasar]** Implementasikan fungsi validasi Pod/Deployment di `deployment-guard.test.ts` yang menolak spesifikasi bila salah satu dari `livenessProbe`, `readinessProbe`, `resources.limits`, atau `runAsNonRoot` bernilai `false`. Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md).
   - *Kriteria selesai:* perintah `node --test .\solusi\latihan-1\deployment-guard.test.ts` lulus dan menolak Pod tanpa readiness probe maupun container yang berjalan sebagai root.
2. **[Menengah]** Implementasikan kalkulator target replika [HPA](../../../05-lampiran/glosarium.md#hpa) di `hpa-scaling-calc.test.ts` menggunakan pembulatan ke atas (`Math.ceil`) terhadap rasio utilisasi CPU dan target 70%, lalu jepit hasilnya di rentang `min..max`. Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md).
   - *Kriteria selesai:* test mengembalikan `4` untuk input `(2, 140, 70, 2, 10)`, menjepit hasil ke `10` untuk `(8, 150, 70, 2, 10)`, dan lulus `node --test .\solusi\latihan-2\hpa-scaling-calc.test.ts`.
3. **[Menengah]** Implementasikan pemeriksa pemisahan workload di `worker-api-split.test.ts` yang memastikan tidak ada satu Deployment pun menggabungkan role `http-api` dan `bullmq-worker`. Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md).
   - *Kriteria selesai:* test menerima daftar terpisah `antrerapi-api` dan `antrerapi-worker`, menolak workload `all-in-one` yang membawa kedua role sekaligus, dan lulus `node --test .\solusi\latihan-3\worker-api-split.test.ts`.
4. **[Tantangan]** Implementasikan validator konten teks `values.yaml` Helm di `helm-values-validator.test.ts` yang menolak pemakaian tag `:latest` (baik `tag: latest` maupun akhiran `:latest`) serta menolak kredensial password plaintext, sembari mengizinkan tag versi eksplisit dan referensi `existingSecret`. Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md).
   - *Kriteria selesai:* test menerima konfigurasi dengan `tag: v1.4.0` dan `existingSecret: antrerapi-secrets`, menolak `tag: latest` maupun password plaintext, dan lulus `node --test .\solusi\latihan-4\helm-values-validator.test.ts`.

## Ringkasan

- Memisahkan `Deployment` `antrerapi-api` (HTTP publik, latensi-sensitif) dan `Deployment` `antrerapi-worker` (BullMQ, I/O-bound) mengisolasi blast radius, mempersempit permukaan jaringan, dan memungkinkan dimensi autoscaling yang berbeda.
- Gunakan `startupProbe` untuk container yang lambat menyala, `livenessProbe` ringan untuk mendeteksi proses macet, dan `readinessProbe` yang mengecek koneksi database/Redis agar gangguan dependensi tidak memicu restart storm.
- Selaraskan `app.enableShutdownHooks()` di NestJS, `worker.close()` di BullMQ, `preStop` hook singkat, dan `terminationGracePeriodSeconds` supaya rolling update berlangsung tanpa error `502` maupun job stalled.
- Selalu tetapkan `resources.requests`, `resources.limits` (selaras dengan `--max-old-space-size` Node.js), serta `securityContext` dengan `runAsNonRoot: true`, `allowPrivilegeEscalation: false`, dan drop seluruh Linux capabilities.
- HPA berbasis CPU cocok untuk HTTP API, tetapi worker BullMQ I/O-bound perlu autoscaling berbasis kedalaman antrean Redis (`bull:<queue>:wait`) lewat KEDA.
- Kemas manifest sebagai Helm chart dengan tag versi eksplisit/digest (tanpa `:latest`), pisahkan konfigurasi ke `ConfigMap` dan kredensial ke secret manager eksternal, lalu sinkronkan secara deklaratif lewat Argo CD dengan `PreSync` / `pre-upgrade` hook untuk `prisma migrate deploy`.
- Project `kode/antrerapi-k8s/` adalah lab simulasi validasi offline berbasis NestJS 12—pengujian cluster hidup dilakukan terpisah dengan `kind` atau Kubernetes bawaan Docker Desktop saat menuntaskan Capstone M4.

## Referensi resmi

- [Kubernetes Documentation: Deployments](https://kubernetes.io/docs/concepts/workloads/controllers/deployment/)
- [Kubernetes Documentation: Configure Liveness, Readiness and Startup Probes](https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/)
- [Kubernetes Documentation: Pod Lifecycle and Termination](https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/)
- [Kubernetes Documentation: Managing Compute Resources for Containers](https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/)
- [Kubernetes Documentation: Horizontal Pod Autoscaling](https://kubernetes.io/docs/tasks/run-application/horizontal-pod-autoscaler/)
- [Kubernetes Documentation: Specifying a Disruption Budget for your Application](https://kubernetes.io/docs/tasks/run-application/configure-pdb/)
- [Kubernetes Documentation: Configure a Security Context for a Pod or Container](https://kubernetes.io/docs/tasks/configure-pod-container/security-context/)
- [Helm Documentation: Chart Hooks](https://helm.sh/docs/topics/charts_hooks/)
- [Argo CD Documentation: Sync Phases and Waves](https://argo-cd.readthedocs.io/en/stable/user-guide/sync-waves/)
- [KEDA Documentation: Redis Lists Scaler](https://keda.sh/docs/latest/scalers/redis-lists/)
- [NestJS Documentation: Lifecycle Events](https://docs.nestjs.com/fundamentals/lifecycle-events)
- [NestJS Documentation: Healthchecks (Terminus)](https://docs.nestjs.com/recipes/terminus)
- [BullMQ Documentation: Going to Production — Graceful Shutdown](https://docs.bullmq.io/guide/going-to-production#graceful-shuting-down)

## Checkpoint capstone

Terapkan materi modul ini ke [Capstone SaaS Booking · Milestone M4](../../capstone-saas-booking/README.md):

- [ ] Helm chart memisahkan `Deployment` `antrerapi-api` dan `Deployment` `antrerapi-worker` (BullMQ) tanpa port HTTP publik pada worker.
- [ ] Kedua `Deployment` menetapkan `resources.requests`, `resources.limits`, `securityContext` (`runAsNonRoot: true`, `allowPrivilegeEscalation: false`, drop `ALL` capabilities), serta `PodDisruptionBudget`.
- [ ] `antrerapi-api` mengonfigurasi `startupProbe`, `livenessProbe` (`/health/live`), dan `readinessProbe` (`/health/ready` yang mengecek PostgreSQL dan Redis) serta mengaktifkan `app.enableShutdownHooks()`.
- [ ] `HPA` untuk API memakai `minReplicas >= 2`, dan rencana autoscaling worker berbasis kedalaman antrean (KEDA) serta batas pool koneksi PostgreSQL telah terdokumentasi.
- [ ] `values-local.yaml` dan `values-prod.yaml` bebas tag `:latest` maupun secret plaintext, sementara migrasi Prisma dijalankan lewat `Job` `pre-upgrade` hook tunggal sebelum revisi baru aktif.
- [ ] Helm chart telah dirender dan diuji di cluster Kubernetes lokal (`kind` atau Kubernetes bawaan Docker Desktop) sebagai bagian dari penyelesaian Acceptance Criteria M4.

---

← [44 · Observability](../44-observability/README.md) · [Bagian V](../README.md) · [Silabus](../../../SILABUS.md) · [46 · Cloud Deployment & Operasi Production](../46-cloud-deployment-dan-operasi-production/README.md) →
