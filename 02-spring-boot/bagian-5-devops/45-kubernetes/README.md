# Modul 45 — Kubernetes di Spring Boot

> **Track:** Spring Boot (Java) · **Bagian V:** DevOps & operasi · **Level:** Lanjut · **Estimasi:** ±8 jam
>
> **Prasyarat:** [Modul 44 · Observability](../44-observability/README.md), [Modul 42 · Containerization & local development](../42-containerization-dan-local-development/README.md), [Modul 43 · CI/CD & supply chain security](../43-ci-cd-dan-supply-chain-security/README.md)

Di modul sebelumnya, Anda sudah mengemas layanan **Bank Kenari (PT Bank Kenari Nusantara)** ke dalam container, membangun pipeline [CI/CD](../../../05-lampiran/glosarium.md#ci-cd), dan memasang telemetry [OpenTelemetry](../../../05-lampiran/glosarium.md#opentelemetry). Saat beban transaksi cabang Jakarta, Makassar, dan Jayapura melampaui satu host Docker Compose, kita perlu menjalankan banyak [replica](../../../05-lampiran/glosarium.md#replica), merilis versi baru tanpa memutus transfer aktif, melakukan autoscaling, serta menegakkan kebijakan keamanan klaster.

Modul ini membedah arsitektur deployment Spring Boot 4.2.0 (Java 25) di [Kubernetes](../../../05-lampiran/glosarium.md#kubernetes): pemisahan [probe](../../../05-lampiran/glosarium.md#probe) Actuator, [graceful shutdown](../../../05-lampiran/glosarium.md#graceful-shutdown) untuk [rolling update](../../../05-lampiran/glosarium.md#rolling-update) zero-downtime, penyelarasan memori JVM terhadap limit container, penskalaan otomatis dengan [HPA](../../../05-lampiran/glosarium.md#hpa), pengemasan lewat [Helm](../../../05-lampiran/glosarium.md#helm) dan [GitOps](../../../05-lampiran/glosarium.md#gitops) Argo CD, pencegahan eksekusi ganda pada job End of Day (EOD), hingga penyesuaian UID acak pada Red Hat OpenShift. Penting dicatat sejak awal bahwa project di folder `kode/bank-k8s/` dan empat latihan di `solusi/` adalah **simulasi offline** (validator kebijakan berbasis HTTP dan class Java mandiri), sehingga dapat dijalankan di laptop tanpa klaster Kubernetes, sedangkan contoh manifest YAML di bagian Konsep merepresentasikan konfigurasi **infrastruktur production nyata** yang dipakai saat men-deploy ke kind, Docker Desktop Kubernetes, AWS EKS, atau OpenShift.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Membedakan tanggung jawab `livenessProbe`, `readinessProbe`, dan `startupProbe` berbasis grup kesehatan Spring Boot Actuator serta menjelaskan dampak salah konfigurasi terhadap stabilitas klaster.
2. Merancang alur [graceful shutdown](../../../05-lampiran/glosarium.md#graceful-shutdown) dan [rolling update](../../../05-lampiran/glosarium.md#rolling-update) zero-downtime yang menggabungkan `server.shutdown=graceful`, hook `preStop`, `terminationGracePeriodSeconds`, dan Pod Disruption Budget.
3. Menyelaraskan batas memori JVM (`-XX:MaxRAMPercentage`) terhadap `resources.limits.memory` container serta menghitung target jumlah [Pod](../../../05-lampiran/glosarium.md#pod) pada Horizontal Pod Autoscaler (HPA) dalam batas `minReplicas` dan `maxReplicas`.
4. Mengonfigurasi strategi deployment deklaratif menggunakan satu chart [Helm](../../../05-lampiran/glosarium.md#helm) lintas lingkungan (`values-local.yaml` dan `values-eks.yaml`) yang disinkronkan secara otomatis oleh Argo CD ([GitOps](../../../05-lampiran/glosarium.md#gitops)).
5. Menyiapkan image container dan security context agar kompatibel dengan kebijakan Red Hat OpenShift SCC `restricted-v2` yang memaksa arbitrary random non-root UID serta izin tulis grup `0`.
6. Menguji kebijakan deployment Kubernetes dan pencegahan eksekusi ganda batch EOD melalui endpoint validator di `kode/bank-k8s/` dan empat latihan Java single-file di `solusi/`.

## Konsep

### Masalah yang diselesaikan

Saat `corebanking-app` masih berjalan di satu host Docker Compose, setiap rilis menimbulkan downtime singkat ketika container lama mati sebelum instance baru selesai memuat Spring context dan pool HikariCP. Jika JVM mengalami deadlock atau server host rusak, seluruh layanan transaksi ikut lumpuh karena hanya ada satu instance tanpa orchestrator.

Migrasi ke [Kubernetes](../../../05-lampiran/glosarium.md#kubernetes) tetap menyisakan lima kegagalan klasik jika detail control plane dan JVM diabaikan:

- **Restart storm akibat probe tercampur:** memasukkan pengecekan PostgreSQL atau Apache Kafka ke `livenessProbe` membuat seluruh Pod di-restart serentak saat database lambat sesaat.
- **Request terputus saat rollout:** mengirim `SIGTERM` sebelum routing load balancer diperbarui memicu HTTP 502 di tengah transaksi transfer.
- **`OOMKilled` (exit code `137`):** alokasi off-heap (Metaspace, thread stack, direct buffer, GC) tidak diberi headroom sehingga total memori menembus `resources.limits.memory`.
- **Gagal start di OpenShift:** image dengan UID tetap `1000` gagal menulis file sementara ketika platform menyuntikkan UID acak non-root.
- **EOD ganda:** dua replika Pod dengan `@Scheduled` polos sama-sama menjalankan batch pukul 21:00 WIB.

> [!NOTE]
> Lab di [`kode/`](kode/README.md) (`bank-k8s`) adalah **validator kebijakan offline** yang tidak terhubung ke klaster Kubernetes nyata, tidak memakai `spring-boot-starter-actuator` di `pom.xml`, dan tidak menjalankan Helm atau Argo CD. Pengujian dilakukan via `MockMvc` terhadap `POST /api/v1/k8s/validate`. Di lingkungan nyata (kind, Docker Desktop, AWS EKS, OpenShift), seluruh objek YAML dan sinkronisasi GitOps dijalankan control plane klaster.

### Arsitektur workload stateless, Service, dan Ingress / Gateway API

**Kubernetes** adalah platform orkestrasi container deklaratif yang menjaga agar kondisi aktual aplikasi di dalam [cluster](../../../05-lampiran/glosarium.md#cluster) selalu sesuai dengan spesifikasi YAML yang Anda serahkan. Anda tidak menyuruh server satu per satu untuk menyalakan proses; Anda menyatakan keadaan akhir yang diinginkan, misalnya "jalankan 2 replika `corebanking-app` yang sehat", lalu controller di control plane terus membandingkan kondisi aktual dengan target tersebut.

Unit eksekusi terkecil di Kubernetes adalah **[Pod](../../../05-lampiran/glosarium.md#pod)**, yang membungkus satu atau beberapa container yang berbagi jaringan (alamat IP dan port) serta volume lokal. Karena Pod bersifat sementara (*ephemeral*) dan dapat diganti kapan saja dengan IP baru ketika [node](../../../05-lampiran/glosarium.md#node) di-upgrade atau Pod di-restart, layanan [stateless](../../../05-lampiran/glosarium.md#stateless) seperti `corebanking-app` dan `notification-service` tidak dikelola sebagai Pod tunggal, melainkan melalui objek **[Deployment](../../../05-lampiran/glosarium.md#deployment)**. Deployment mengatur pembuatan `ReplicaSet`, menjaga jumlah minimum replika (minimal `2` agar tidak ada single point of failure), serta mengorkestrasi pergantian versi secara bertahap.

Agar client atau service lain tidak perlu melacak IP Pod yang berubah-ubah, objek **`Service`** menyediakan alamat DNS internal yang stabil (misalnya `corebanking-app.corebanking.svc.cluster.local`) dan meneruskan lalu lintas hanya ke Pod yang lolos `readinessProbe` melalui `EndpointSlice`. Di lapisan tepi klaster (edge), lalu lintas eksternal masuk melewati termination [TLS](../../../05-lampiran/glosarium.md#tls) menuju objek **`Ingress`** tradisional atau penerus modernnya, **Gateway API** (`GatewayClass`, `Gateway`, dan `HTTPRoute`). Gateway API memisahkan tanggung jawab tim platform (yang mengelola infrastruktur `Gateway`, listener port, dan [TLS certificate](../../../05-lampiran/glosarium.md#tls-certificate)) dari tim developer aplikasi (yang mendefinisikan aturan routing `HTTPRoute`, header matching, dan canary traffic splitting tanpa bergantung pada anotasi khusus vendor Nginx).

```mermaid
flowchart LR
    CLIENT["Client / Kanal Cabang"] -->|"HTTPS (TLS)"| GW["Gateway API / Ingress"]
    GW --> SVC["Service: corebanking-app"]
    SVC -->|"Ready"| POD1["Pod 1 (corebanking-app)"]
    SVC -->|"Ready"| POD2["Pod 2 (corebanking-app)"]
    HPA["HPA (2..8 replika)"] -. "Ukur CPU & scale" .-> DEP["Deployment"]
    DEP -. "Kelola" .-> POD1
    DEP -. "Kelola" .-> POD2
    POD1 --> DB[("PostgreSQL")]
    POD2 --> DB
```

### Probe Actuator: liveness, readiness, dan startup

Tanpa mekanisme pengecekan kesehatan yang benar, Kubernetes hanya mengetahui apakah proses utama container (PID 1) masih berjalan. Padahal sebuah proses JVM bisa saja tetap hidup sementara thread pool-nya mengalami deadlock total atau koneksi ke database belum siap saat startup. Spring Boot Actuator memodelkan kesiapan aplikasi melalui interface `ApplicationAvailability` dengan dua state internal terpisah, dan Kubernetes membaca keduanya melalui tiga jenis [probe](../../../05-lampiran/glosarium.md#probe) HTTP:

- **`livenessProbe` (`/actuator/health/liveness`):** memetakan `LivenessState` (`CORRECT` atau `BROKEN`). Jika probe ini gagal melewati `failureThreshold`, kubelet menyimpulkan proses internal rusak atau macet sehingga **me-restart container**. Hanya kondisi internal JVM yang bisa sembuh lewat restart yang layak dimasukkan ke liveness.
- **`readinessProbe` (`/actuator/health/readiness`):** memetakan `ReadinessState` (`ACCEPTING_TRAFFIC` atau `REFUSING_TRAFFIC`). Jika probe ini gagal, Kubernetes **tidak me-restart container**, melainkan mencabut IP Pod dari `EndpointSlice` milik `Service` agar request baru berhenti dikirim ke sana sampai kondisinya kembali `UP`. Pengecekan ketergantungan eksternal (seperti `db` atau `kafka`) atau status shutdown seharusnya memengaruhi readiness, bukan liveness.
- **`startupProbe` (`/actuator/health/liveness`):** melindungi aplikasi Java/Spring Boot yang memiliki waktu bootstrap agak lama (misalnya memuat cache konfigurasi produk atau verifikasi Flyway). Selama `startupProbe` belum sukses sekali saja, kubelet menunda evaluasi `livenessProbe` dan `readinessProbe`. Ini jauh lebih bersih daripada memasang `initialDelaySeconds: 120` pada `livenessProbe`, karena Pod bisa menerima trafik segera setelah siap (biasanya 8–15 detik) sekaligus tetap aman dari pembunuhan dini saat node sedang padat.

| Jenis Probe | Path Actuator | Aksi Kubelet saat Gagal | Apakah Boleh Cek DB/Kafka? |
|---|---|---|---|
| `startupProbe` | `/actuator/health/liveness` | Restart container bila melewati batas maksimum waktu startup | Tidak disarankan |
| `livenessProbe` | `/actuator/health/liveness` | Restart container (`CrashLoopBackOff` jika berulang) | **Jangan** — rawan restart storm |
| `readinessProbe` | `/actuator/health/readiness` | Cabut Pod dari `Service` / load balancer tanpa restart | Ya, bila trafik memang butuh koneksi aktif tersebut |

Sebagai ilustrasi produksi (bukan file dari folder `kode/`), konfigurasi Spring Boot untuk mengaktifkan probe dan memisahkan grup kesehatan Actuator terlihat seperti berikut:

```yaml
# Ilustrasi konfigurasi production (application.yml)
management:
  endpoint:
    health:
      probes:
        enabled: true
      group:
        liveness:
          include: livenessState
        readiness:
          include: readinessState,db
```

Di sisi lain, mengapa pengecekan database pada `readinessProbe` tetap perlu dipertimbangkan matang-matang? Jika database PostgreSQL Bank Kenari sempat mengalami failover selama 10 detik, semua Pod akan serentak keluar dari rotasi `Service` dan mengembalikan `503` dari load balancer. Untuk endpoint yang bisa mengembalikan error cepat atau memanfaatkan outbox/circuit breaker ketika Kafka terganggu, tim sering membiarkan `kafka` di luar `readinessProbe` agar transaksi setor-tarik inti tetap berjalan sementara Kafka sedang dipulihkan.

### Graceful shutdown, preStop hook, dan rolling update zero-downtime

Di sistem perbankan, kehilangan satu request transfer di tengah jalan saat tim melakukan rilis rutin adalah hal yang tidak dapat diterima. Mekanisme [rolling update](../../../05-lampiran/glosarium.md#rolling-update) di Kubernetes mengganti Pod lama dengan Pod baru secara bertahap agar kapasitas tetap tersedia. Namun, sifat **asinkron** jaringan Kubernetes menciptakan race condition yang sering luput dari perhatian pemula.

Saat Kubernetes memutuskan menghentikan Pod lama, dua hal terjadi hampir bersamaan di dua komponen berbeda:
1. Control plane memerintahkan kubelet menghentikan Pod (menjalankan hook `preStop`, lalu mengirim sinyal `SIGTERM` ke proses JVM).
2. `EndpointSlice` controller menghapus IP Pod lama dari daftar endpoint `Service`, lalu `kube-proxy` dan Ingress/Gateway controller di setiap node memperbarui aturan routing mereka (membutuhkan waktu beberapa detik untuk menyebar ke seluruh klaster).

Apabila Spring Boot langsung menutup socket HTTP begitu menerima `SIGTERM`, trafik dari node lain yang aturan routing-nya belum selesai diperbarui akan langsung menabrak port tertutup dan menghasilkan error koneksi ditolak (`Connection refused`). Urutan penghentian yang aman harus menggabungkan empat mekanisme sekaligus:

```mermaid
sequenceDiagram
    participant CP as Control Plane
    participant K as Kubelet
    participant EP as EndpointSlice / Gateway
    participant APP as Spring Boot Pod
    CP->>EP: Hapus IP Pod lama dari Service
    CP->>K: Mulai terminasi Pod (grace 45s)
    K->>APP: Jalankan preStop (sleep 5..10s)
    Note over EP,APP: Trafik baru dialihkan ke Pod baru
    K->>APP: Kirim SIGTERM setelah preStop selesai
    APP->>APP: Readiness = REFUSING_TRAFFIC
    APP->>APP: Selesaikan request transfer aktif (timeout 25s)
    APP-->>K: Exit 0 sebelum terminationGracePeriodSeconds habis
```

Pertama, aktifkan `server.shutdown=graceful` dan `spring.lifecycle.timeout-per-shutdown-phase=25s` agar server embedded (Tomcat, Jetty, atau Netty) berhenti menerima koneksi baru sambil menyelesaikan request yang sedang berada di tengah transaksi database. Kedua, tambahkan jeda pendek melalui `lifecycle.preStop` (misalnya `sleep 5` atau `sleep 10` detik pada container yang memiliki shell; atau tunggu melalui helper binary untuk image distroless tanpa shell) agar propagasi `EndpointSlice` tuntas sebelum Tomcat mulai menolak koneksi. Ketiga, atur `terminationGracePeriodSeconds` di manifest Pod lebih besar dari jumlah durasi `preStop` ditambah `timeout-per-shutdown-phase` (minimal `30` detik; untuk contoh `sleep 5` + `25s` lebih aman memasang `45` detik) agar kubelet tidak mengirimkan `SIGKILL` paksa sebelum JVM selesai melakukan cleanup.

Keempat, lindungi kapasitas saat ada gangguan sukarela (misalnya maintenance atau drain node) dengan **`PodDisruptionBudget` (PDB)** serta atur strategi rollout `Deployment` dengan `maxUnavailable: 0` dan `maxSurge: 1` (atau `25%`). Dengan `maxUnavailable: 0`, Kubernetes tidak boleh menghentikan Pod lama sebelum Pod baru berstatus `Ready`.

```yaml
# Ilustrasi manifest production (bukan file di ./kode/)
spec:
  replicas: 2
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxUnavailable: 0
      maxSurge: 1
  template:
    spec:
      terminationGracePeriodSeconds: 45
      containers:
        - name: corebanking-app
          lifecycle:
            preStop:
              exec:
                command: ["sh", "-c", "sleep 10"]
          readinessProbe:
            httpGet:
              path: /actuator/health/readiness
              port: 8080
            periodSeconds: 5
            failureThreshold: 3
          livenessProbe:
            httpGet:
              path: /actuator/health/liveness
              port: 8080
            periodSeconds: 10
            failureThreshold: 3
```

### Resource request/limit, ergonomics memori JVM, dan HPA

Scheduler Kubernetes menempatkan Pod ke [node](../../../05-lampiran/glosarium.md#node) berdasarkan nilai **`resources.requests`**, bukan berdasarkan pemakaian aktual saat ini. Sementara itu, **`resources.limits`** adalah pagar pengaman kernel Linux (cgroup):

- Jika container melebihi `limits.cpu`, kernel tidak membunuh proses, melainkan melakukan **CPU throttling** sehingga latensi p95 dan p99 melonjak tajam (terutama saat startup Spring Boot atau GC pause). Karena alasan ini, banyak tim modern menetapkan `requests.cpu` yang akurat dan mempertimbangkan dengan hati-hati apakah perlu memasang `limits.cpu` terlalu ketat (kecuali diwajibkan oleh kuota multi-tenant klaster).
- Jika container melebihi `limits.memory`, kernel Linux langsung memanggil OOM killer dan mematikan proses tanpa peringatan dengan exit code **`137`** (`OOMKilled`).

Pada Java modern (Java 25), `-XX:+UseContainerSupport` aktif secara default di Linux sehingga JVM membaca batas cgroup container. Namun, default HotSpot hanya mengalokasikan sekitar 25% memori container untuk heap jika `-Xmx` atau `-XX:MaxRAMPercentage` tidak diatur. Pada container 1 GiB, heap 256 MiB memicu GC berulang kali. Sebaliknya, menyetel `-XX:MaxRAMPercentage=95.0` berbahaya karena memori non-heap (Metaspace, Code Cache JIT, thread stack, buffer Tomcat/Netty, driver JDBC, dan struktur G1GC) ikut dihitung cgroup. Untuk container 1–2 GiB, titik awal aman adalah `-XX:MaxRAMPercentage=70.0` hingga `75.0` (di container 512 MiB lebih aman di kisaran 50–60%); selalu validasi RSS container dengan load test agar headroom 20–25% terjaga.

Setelah request CPU dan memori akurat, **[HPA](../../../05-lampiran/glosarium.md#hpa)** (`HorizontalPodAutoscaler`) mengatur jumlah replika secara otomatis berdasarkan rasio utilisasi terhadap `requests.cpu` (atau metrik kustom seperti lag consumer Kafka):

$$\text{desiredReplicas} = \lceil \text{currentReplicas} \times \frac{\text{currentMetricValue}}{\text{targetMetricValue}} \rceil$$

Nilai hasil pembulatan ke atas dijepit dalam rentang `[minReplicas, maxReplicas]`. Contoh: pada `2` replika dengan CPU `140%` dan target `70%`, `desired = ceil(2 * 140 / 70) = 4`. Jendela stabilisasi default saat scale-down (±5 menit) dan toleransi 10% mencegah fluktuasi cepat (*thrashing*). Bila HPA aktif, hindari mengunci `spec.replicas` di `values.yaml` Helm tanpa konfigurasi ignore diff di Argo CD agar keduanya tidak saling menimpa.

Di [`kode/bank-k8s/src/main/java/com/example/belajar/k8s/K8sPolicyController.java`](kode/bank-k8s/src/main/java/com/example/belajar/k8s/K8sPolicyController.java), kebijakan dasar Deployment ini dimodelkan sebagai endpoint validator HTTP agar mudah diuji otomatis sebelum manifest dikirim ke klaster:

```java
// File: kode/bank-k8s/src/main/java/com/example/belajar/k8s/K8sPolicyController.java
        if (spec.replicas() < 2) {
            errors.add("Aplikasi stateless minimal 2 replika");
        }
        if (!"/actuator/health/liveness".equals(spec.livenessPath())) {
            errors.add("livenessProbe wajib ke /actuator/health/liveness");
        }
        if (!"/actuator/health/readiness".equals(spec.readinessPath())) {
            errors.add("readinessProbe wajib ke /actuator/health/readiness");
        }
        if (spec.terminationGracePeriodSeconds() < 30) {
            errors.add("terminationGracePeriodSeconds minimal 30 detik");
        }
        if (!spec.hasResourceLimits() || !spec.runAsNonRoot()) {
            errors.add("Wajib resource limits dan runAsNonRoot");
        }
        if (!spec.openShiftRandomUidReady()) {
            errors.add("Container belum siap arbitrary random UID OpenShift");
        }
```

### Helm chart, GitOps Argo CD, dan kebijakan OpenShift di perbankan

Menyalin dan mengedit file YAML mentah untuk lingkungan `local`, `staging`, `uat`, dan `production` hampir pasti memicu penyimpangan konfigurasi (*configuration drift*). **[Helm](../../../05-lampiran/glosarium.md#helm)** menyelesaikan masalah ini dengan bertindak sebagai package manager Kubernetes: struktur template manifest (`Deployment`, `Service`, `HTTPRoute`, `HPA`, `PDB`, `ServiceAccount`) ditulis satu kali di folder `templates/`, sementara nilai yang berubah per lingkungan disuntikkan melalui file override seperti `values-local.yaml` (untuk kind/Docker Desktop) dan `values-eks.yaml` (untuk AWS EKS).

Urutan prioritas nilai di Helm dimulai dari paling rendah hingga paling tinggi: `values.yaml` bawaan chart, lalu `values.yaml` parent chart (bila dipakai sebagai subchart), diikuti file yang dikirim lewat flag `-f` (misalnya `-f values-eks.yaml`), dan terakhir flag `--set` di command line. Selalu bungkus nilai string bebas dengan fungsi template `quote` agar teks seperti versi atau kode cabang bernilai numerik (`"901"`) tidak salah di-parse menjadi integer YAML.

Untuk menerapkan perubahan ke klaster secara dapat diaudit, pola **[GitOps](../../../05-lampiran/glosarium.md#gitops)** menggunakan **Argo CD** menjadikan repository Git sebagai satu-satunya sumber kebenaran (*single source of truth*). Alih-alih pipeline CI memegang kredensial admin klaster dan menjalankan `helm upgrade` langsung (*push-based*), Argo CD yang berjalan **di dalam** klaster secara berkala menarik (pull) perubahan manifest dari Git dan menyinkronkannya ke klaster.

Dua opsi penting di kebijakan `automated` Argo CD adalah:
- **`prune: true`:** menghapus otomatis resource Kubernetes yang sudah dihapus dari repository Git agar tidak meninggalkan objek yatim.
- **`selfHeal: true`:** mengembalikan otomatis perubahan manual yang dilakukan seseorang langsung via `kubectl edit` (mengatasi drift di luar proses review Git).

Untuk perbankan Indonesia, ada satu realitas operasional penting: banyak bank menjalankan **Red Hat OpenShift Container Platform** on-premise untuk memenuhi tata kelola dan kebijakan penempatan data. Secara default sejak OpenShift 4.11, Security Context Constraint (SCC) **`restricted-v2`** menerapkan strategi **`MustRunAsRange`** untuk `runAsUser`. Artinya, OpenShift **menolak** pod yang memaksa UID tertentu di luar rentang yang dialokasikan namespace (`openshift.io/sa.scc.uid-range`), dan secara otomatis menyuntikkan **arbitrary random non-root UID** (contohnya `1000720000`) saat container berjalan, tetapi dengan **GID utama selalu `0` (`root` group)**.

Perbedaan perilaku ini menjelaskan mengapa image yang berjalan mulus di Docker Desktop atau EKS dapat langsung crash dengan `PermissionDenied` di OpenShift ketika Spring Boot mencoba menulis file sementara ke `/tmp`, cache ke `/app`, atau log file ke disk lokal. Solusinya bukan meminta admin membuka SCC `anyuid` (yang melemahkan keamanan), melainkan menyiapkan direktori tulis milik grup `0` dengan izin `g=u` (`chgrp -R 0 /app /tmp && chmod -R g+rwX /app /tmp`), menghapus hardcode `runAsUser: 1000` pada manifest OpenShift, dan memasang `readOnlyRootFilesystem: true` ditambah volume `emptyDir` untuk `/tmp`.

| Aspek | Kubernetes Standar (kind / EKS) | OpenShift SCC `restricted-v2` |
|---|---|---|
| Kebijakan UID | Bebas sesuai `securityContext.runAsUser` (umumnya UID `1000`/`10001`) | Wajib masuk rentang namespace (`MustRunAsRange`), ditetapkan acak oleh platform |
| GID utama proses | Sesuai konfigurasi image atau `fsGroup` | Selalu masuk grup `0` (`root` group tanpa hak istimewa root UID 0) |
| Hak akses file `/app`, `/tmp` | Milik user aplikasi (`chown 1000:1000`) | Grup `0` wajib punya izin baca/tulis/eksekusi (`chgrp 0` dan `chmod g+rwX`) |
| `allowPrivilegeEscalation` | Disarankan `false` | Diwajibkan `false` |
| Linux capabilities | Disarankan `drop: ["ALL"]` | Diwajibkan `drop: ["ALL"]` (hanya `NET_BIND_SERVICE` opsional) |

### Batch EOD multi-replika: Kubernetes CronJob vs ShedLock

Di **Bank Kenari**, proses End of Day (EOD) menghitung akrual bunga harian (`BR-19`), kapitalisasi bulanan (`BR-20`), pemotongan pajak, biaya administrasi, posting GL, dan rekonsiliasi. Ketika aplikasi dijalankan dengan 2 replika atau lebih di Kubernetes, setiap Pod memiliki scheduler JVM sendiri. Jika jadwal EOD ditulis memakai `@Scheduled` polos di dalam `corebanking-app`, kedua Pod akan bangun bersamaan pada pukul 21:00 WIB dan mencoba memproses tanggal bisnis yang sama—berisiko menyebabkan race condition, saldo bunga ganda, atau duplikasi jurnal.

Ada dua pola arsitektur baku di Kubernetes untuk menyelesaikan masalah ini:

| Pendekatan | Cara Kerja | Kelebihan | Kekurangan / Risiko |
|---|---|---|---|
| **Kubernetes `CronJob`** (`concurrencyPolicy: Forbid`) | Control plane menjadwalkan Pod terpisah khusus batch pada waktu tertentu dan mematikannya setelah selesai | Isolasi memori/CPU penuh dari trafik API online; tidak perlu mengotori pod web dengan beban GC batch | Butuh image/profile khusus batch; jika job gagal lama dan melewati jadwal berikutnya, perlu pemantauan deadline (`startingDeadlineSeconds`) |
| **`@Scheduled` + ShedLock (JDBC)** | Semua replika tetap punya trigger jadwal, tetapi hanya satu replika yang berhasil mengambil [advisory lock](../../../05-lampiran/glosarium.md#advisory-lock) / baris [lock](../../../05-lampiran/glosarium.md#lock) di tabel `shedlock` PostgreSQL | Tidak perlu mengelola manifest `CronJob` terpisah; konfigurasi menyatu di codebase Spring Boot | Beban memori EOD berbagi cgroup dengan trafik transaksi HTTP; wajib memakai `usingDbTime()` agar bebas clock drift antar node |

Bila memakai ShedLock berbasis PostgreSQL, dua parameter yang wajib disetel cermat adalah `lockAtMostFor` (jaring pengaman agar lock otomatis kedaluwarsa apabila Pod pemegang lock mati mendadak) dan `lockAtLeastFor` (durasi minimal lock ditahan agar replika lain dengan jam sedikit berbeda tidak langsung menjalankan ulang job cepat). Di sisi lain, untuk skala core banking nyata dengan ratusan ribu rekening, **Kubernetes `CronJob`** yang mengeksekusi job Spring Batch yang *restartable* ditambah guard unik `business_date` di database memberikan isolasi resource paling bersih.

## Praktik

Pada bagian ini kita menelusuri isi project simulasi offline di [`kode/bank-k8s/`](kode/bank-k8s/pom.xml) dan cara menjalankannya di PowerShell. Ingat bahwa project ini adalah **validator kebijakan HTTP** (menggunakan `spring-boot-starter-webmvc` dan `spring-boot-starter-validation` tanpa cluster Kubernetes nyata maupun dependency Actuator), sehingga seluruh aturan deployment dapat diuji cepat dengan `MockMvc` sebelum Anda menerapkan manifest Helm sungguhan di [capstone M4](../../capstone-core-banking/README.md).

### Langkah 1 · Memahami struktur project dan dependency Maven

Struktur folder modul ini memisahkan project Spring Boot validator dari empat solusi latihan single-file Java:

```text
45-kubernetes/
├── kode/
│   ├── README.md
│   ├── uji.ps1
│   └── bank-k8s/
│       ├── pom.xml
│       ├── mvnw, mvnw.cmd
│       └── src/
│           ├── main/java/com/example/belajar/k8s/
│           │   ├── BankK8sApplication.java
│           │   └── K8sPolicyController.java
│           └── test/java/com/example/belajar/k8s/
│               └── BankK8sApplicationTests.java
└── solusi/
    ├── latihan-1/ (ActuatorProbeValidator.java, README.md)
    ├── latihan-2/ (OpenShiftUidGuard.java, README.md)
    ├── latihan-3/ (HpaReplicaCalculator.java, README.md)
    └── latihan-4/ (EodCronJobSingleRunGuard.java, README.md)
```

Mari periksa `pom.xml` untuk memastikan versi parent Spring Boot 4.2.0 dan Java 25 serta dependency yang benar-benar terpasang:

```xml
// File: kode/bank-k8s/pom.xml
<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0"
         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
         xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
    <modelVersion>4.0.0</modelVersion>

    <parent>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-starter-parent</artifactId>
        <version>4.2.0</version>
        <relativePath/>
    </parent>

    <groupId>com.example.belajar</groupId>
    <artifactId>bank-k8s</artifactId>
    <version>0.1.0-SNAPSHOT</version>
    <name>bank-k8s</name>
    <description>Kubernetes, Helm &amp; OpenShift untuk Bank Kenari</description>

    <properties>
        <java.version>25</java.version>
    </properties>

    <dependencies>
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-webmvc</artifactId>
        </dependency>
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-validation</artifactId>
        </dependency>
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-webmvc-test</artifactId>
            <scope>test</scope>
        </dependency>
    </dependencies>

    <build>
        <plugins>
            <plugin>
                <groupId>org.springframework.boot</groupId>
                <artifactId>spring-boot-maven-plugin</artifactId>
            </plugin>
        </plugins>
    </build>
</project>
```

Perhatikan bagaimana Spring Boot 4 memodularisasi starter web dan testing menjadi `spring-boot-starter-webmvc` dan `spring-boot-starter-webmvc-test`. Entry point aplikasi memakai konfigurasi standar `@SpringBootApplication`:

```java
// File: kode/bank-k8s/src/main/java/com/example/belajar/k8s/BankK8sApplication.java
package com.example.belajar.k8s;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class BankK8sApplication {
    public static void main(String[] args) {
        SpringApplication.run(BankK8sApplication.class, args);
    }
}
```

### Langkah 2 · Membedah endpoint validasi kebijakan Kubernetes

Seluruh logika validasi offline berada di [`K8sPolicyController.java`](kode/bank-k8s/src/main/java/com/example/belajar/k8s/K8sPolicyController.java). Class ini mendefinisikan dua Java `record` (`DeploymentSpec` sebagai input dan `ValidationResponse` sebagai output) serta satu endpoint `POST /api/v1/k8s/validate`:

```java
// File: kode/bank-k8s/src/main/java/com/example/belajar/k8s/K8sPolicyController.java
package com.example.belajar.k8s;

import java.util.ArrayList;
import java.util.List;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/k8s")
public class K8sPolicyController {
    public record DeploymentSpec(
            int replicas,
            String livenessPath,
            String readinessPath,
            int terminationGracePeriodSeconds,
            boolean hasResourceLimits,
            boolean runAsNonRoot,
            boolean openShiftRandomUidReady
    ) {}

    public record ValidationResponse(boolean valid, List<String> errors) {}

    @PostMapping("/validate")
    public ValidationResponse validate(@RequestBody DeploymentSpec spec) {
        List<String> errors = new ArrayList<>();
        if (spec.replicas() < 2) {
            errors.add("Aplikasi stateless minimal 2 replika");
        }
        if (!"/actuator/health/liveness".equals(spec.livenessPath())) {
            errors.add("livenessProbe wajib ke /actuator/health/liveness");
        }
        if (!"/actuator/health/readiness".equals(spec.readinessPath())) {
            errors.add("readinessProbe wajib ke /actuator/health/readiness");
        }
        if (spec.terminationGracePeriodSeconds() < 30) {
            errors.add("terminationGracePeriodSeconds minimal 30 detik");
        }
        if (!spec.hasResourceLimits() || !spec.runAsNonRoot()) {
            errors.add("Wajib resource limits dan runAsNonRoot");
        }
        if (!spec.openShiftRandomUidReady()) {
            errors.add("Container belum siap arbitrary random UID OpenShift");
        }
        return new ValidationResponse(errors.isEmpty(), errors);
    }
}
```

Setiap cabang `if` merepresentasikan satu pagar operasional yang mencegah insiden di klaster production Bank Kenari:

| Field `DeploymentSpec` | Syarat Lulus | Masalah Production yang Dicegah |
|---|---|---|
| `replicas` | `>= 2` | Single point of failure saat node di-drain atau Pod crash |
| `livenessPath` | `"/actuator/health/liveness"` | Restart storm akibat probe liveness menyentuh database/Kafka |
| `readinessPath` | `"/actuator/health/readiness"` | Trafik masuk ke Pod yang belum siap atau sedang graceful shutdown |
| `terminationGracePeriodSeconds` | `>= 30` | `SIGKILL` paksa sebelum request transfer aktif selesai |
| `hasResourceLimits` & `runAsNonRoot` | Keduanya `true` | Noisy neighbor, OOM host, dan risiko eskalasi hak akses root |
| `openShiftRandomUidReady` | `true` | Crash `PermissionDenied` di OpenShift SCC `restricted-v2` |

### Langkah 3 · Memverifikasi pengujian otomatis dengan MockMvc

Perhatikan bahwa di Spring Boot 4, import anotasi `@AutoConfigureMockMvc` berpindah ke package `org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc`. File [`BankK8sApplicationTests.java`](kode/bank-k8s/src/test/java/com/example/belajar/k8s/BankK8sApplicationTests.java) menguji dua skenario sekaligus: payload valid yang mengembalikan `valid: true`, dan payload yang melanggar seluruh 6 aturan sekaligus (`errors.length() == 6`):

```java
// File: kode/bank-k8s/src/test/java/com/example/belajar/k8s/BankK8sApplicationTests.java
package com.example.belajar.k8s;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class BankK8sApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void validatorManifestKubernetesDanOpenShiftBerjalan() throws Exception {
        mockMvc.perform(post("/api/v1/k8s/validate")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "replicas": 2,
                                  "livenessPath": "/actuator/health/liveness",
                                  "readinessPath": "/actuator/health/readiness",
                                  "terminationGracePeriodSeconds": 30,
                                  "hasResourceLimits": true,
                                  "runAsNonRoot": true,
                                  "openShiftRandomUidReady": true
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.valid").value(true));

        mockMvc.perform(post("/api/v1/k8s/validate")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "replicas": 1,
                                  "livenessPath": "/health",
                                  "readinessPath": "/health",
                                  "terminationGracePeriodSeconds": 10,
                                  "hasResourceLimits": false,
                                  "runAsNonRoot": false,
                                  "openShiftRandomUidReady": false
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.valid").value(false))
                .andExpect(jsonPath("$.errors.length()").value(6));
    }
}
```

Cermati satu hal penting pada baris `if (!spec.hasResourceLimits() || !spec.runAsNonRoot())`: kedua kondisi Boolean itu digabung menjadi satu pesan error, sehingga dari 7 field `DeploymentSpec`, jumlah maksimum elemen `errors` adalah `6`.

### Langkah 4 · Menjalankan dan menguji

Dari direktori `02-spring-boot/bagian-5-devops/45-kubernetes`, jalankan skrip [`kode/uji.ps1`](kode/uji.ps1) menggunakan PowerShell untuk menjalankan Maven Wrapper test pada `bank-k8s`:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Hasil yang diharapkan (baris akhir setelah log startup Spring Boot 4.2.0):

```text
Started BankK8sApplicationTests in 4.217 seconds (process running for 11.588)
LULUS bank-k8s
```

Bila Anda ingin menjalankan empat solusi latihan mandiri secara terpisah memakai single-file source launcher Java 25 dengan flag `-ea` (*enable assertions*):

```powershell
$java = Join-Path $env:JAVA_HOME "bin\java.exe"
& $java -ea .\solusi\latihan-1\ActuatorProbeValidator.java
& $java -ea .\solusi\latihan-2\OpenShiftUidGuard.java
& $java -ea .\solusi\latihan-3\HpaReplicaCalculator.java
& $java -ea .\solusi\latihan-4\EodCronJobSingleRunGuard.java
```

Hasil yang diharapkan:

```text
LULUS: ActuatorProbeValidator
LULUS: OpenShiftUidGuard
LULUS: HpaReplicaCalculator
LULUS: EodCronJobSingleRunGuard
```

## Konvensi & best practice production

Menjalankan aplikasi perbankan di klaster Kubernetes membutuhkan disiplin konfigurasi yang konsisten di seluruh microservice agar perilaku saat insiden tetap bisa diprediksi:

1. **Pin image tag immutable:** hindari `:latest` di production; gunakan tag versi semantik atau digest SHA-256 hasil CI (Modul 43) yang ditandatangani cosign.
2. **Hitung anggaran koneksi database dari `maxReplicas` HPA:** jika `maximum-pool-size: 20` dan HPA boleh naik ke `8` replika, satu deployment saja membutuhkan `160` koneksi—belum termasuk `notification-service` dan EOD. Sesuaikan dengan `max_connections` PostgreSQL atau pakai PgBouncer.
3. **Pisahkan konfigurasi dan secret dari image:** sesuai [12-factor app](../../../05-lampiran/glosarium.md#twelve-factor-app), simpan parameter non-rahasia di `ConfigMap` dan kredensial/kunci enkripsi NIK (`BR-31`) di External Secrets Operator, AWS Secrets Manager (IRSA / EKS Pod Identity), atau Vault.
4. **Sebar replika lintas failure domain:** pasang `topologySpreadConstraints` atau `podAntiAffinity` pada `topology.kubernetes.io/zone` dan `kubernetes.io/hostname` agar 2 replika tidak menumpuk di satu node.
5. **Terapkan Pod Security Standards `restricted`:** setel `runAsNonRoot: true`, `allowPrivilegeEscalation: false`, `capabilities.drop: ["ALL"]`, `seccompProfile.type: RuntimeDefault`, dan `readOnlyRootFilesystem: true` dengan `emptyDir` pada `/tmp`.
6. **Pisahkan port management Actuator:** jalankan `/actuator/health/**` dan `/actuator/prometheus` di port `8081` (`management.server.port=8081`) agar `HTTPRoute` publik hanya membuka port `8080`.

> [!IMPORTANT]
> **Di production:** Untuk batch EOD di Kubernetes yang berjalan berdampingan dengan `Deployment` berisi 2 replika atau lebih, **jangan** mengandalkan `@Scheduled` tanpa koordinasi. Gunakan kunci terdistribusi berbasis database (**ShedLock** dengan `usingDbTime()`) atau jalankan sebagai **Kubernetes `CronJob`** dengan `concurrencyPolicy: Forbid` serta unique constraint per `business_date` agar perhitungan bunga harian (`BR-19`) dan posting GL tidak pernah dieksekusi ganda. Selalu pastikan pula anggaran koneksi `HikariCP × maxReplicas` tidak melampaui kapasitas PostgreSQL saat HPA melakukan scale-out.

## Kesalahan umum (anti-pattern)

Berikut lima kesalahan nyata yang paling sering memicu insiden ketika tim mengoperasikan layanan Spring Boot di Kubernetes.

### 1. Menunjuk livenessProbe dan readinessProbe ke `/actuator/health` yang sama

```yaml
# Salah: satu endpoint agregat dipakai untuk kedua probe
livenessProbe:
  httpGet:
    path: /actuator/health
    port: 8080
readinessProbe:
  httpGet:
    path: /actuator/health
    port: 8080
```

Akibatnya: saat PostgreSQL atau Apache Kafka mengalami gangguan jaringan singkat 15 detik, status agregat `/actuator/health` turun menjadi `DOWN`. Kubelet menganggap seluruh Pod `corebanking-app` rusak lalu me-restart semuanya secara bersamaan. Begitu Pod baru hidup kembali, seluruh proses startup Spring Boot menghantam database yang baru saja pulih (*thundering herd*), memperpanjang downtime hingga puluhan menit.

```yaml
# Benar: pisahkan grup liveness, readiness, dan startupProbe
startupProbe:
  httpGet:
    path: /actuator/health/liveness
    port: 8080
  failureThreshold: 30
  periodSeconds: 5
livenessProbe:
  httpGet:
    path: /actuator/health/liveness
    port: 8080
  periodSeconds: 10
readinessProbe:
  httpGet:
    path: /actuator/health/readiness
    port: 8080
  periodSeconds: 5
```

### 2. Mengabaikan anggaran off-heap JVM terhadap `resources.limits.memory`

```yaml
# Salah: batas heap terlalu dekat dengan limit cgroup container (1 GiB)
env:
  - name: JAVA_TOOL_OPTIONS
    value: "-XX:MaxRAMPercentage=95.0"
resources:
  requests:
    memory: "512Mi"
  limits:
    memory: "1Gi"
```

Akibatnya: JVM boleh memperbesar heap hingga ~970 MiB, hanya menyisakan ~50 MiB untuk Metaspace, Code Cache, thread stack, dan direct byte buffer Tomcat/JDBC. Saat terjadi lonjakan trafik atau eksekusi GC, total pemakaian memori proses menembus 1 GiB dan kernel Linux membunuh Pod secara tiba-tiba dengan status `OOMKilled` (exit code `137`) tanpa sempat menulis stack trace atau menyelesaikan transaksi.

```yaml
# Benar: requests = limits (QoS stabil) dan beri ruang 25-30% untuk off-heap
env:
  - name: JAVA_TOOL_OPTIONS
    value: "-XX:InitialRAMPercentage=70.0 -XX:MaxRAMPercentage=70.0 -XX:+ExitOnOutOfMemoryError"
resources:
  requests:
    memory: "1Gi"
  limits:
    memory: "1Gi"
```

### 3. Mematikan Pod tanpa graceful shutdown dan jeda `preStop`

```yaml
# Salah: terminationGracePeriodSeconds pendek tanpa shutdown graceful / preStop
# Di application.yml tidak ada server.shutdown=graceful
spec:
  terminationGracePeriodSeconds: 10
  containers:
    - name: corebanking-app
      image: ghcr.io/example/corebanking-app:1.4.2
```

Akibatnya: saat rolling update berlangsung, kubelet mengirim `SIGTERM` pada detik yang sama ketika `EndpointSlice` masih menyebarkan penghapusan IP Pod ke seluruh node. Koneksi baru yang masih terlanjur dirutekan ke Pod lama langsung gagal, dan request transfer intrabank yang sedang menunggu commit PostgreSQL terpotong paksa setelah 10 detik.

```yaml
# Benar: kombinasikan server.shutdown=graceful, preStop, dan grace period >= 30s
# Di application.yml:
#   server.shutdown: graceful
#   spring.lifecycle.timeout-per-shutdown-phase: 25s
spec:
  terminationGracePeriodSeconds: 45
  containers:
    - name: corebanking-app
      image: ghcr.io/example/corebanking-app:1.4.2
      lifecycle:
        preStop:
          exec:
            command: ["sh", "-c", "sleep 10"]
```

### 4. Memaksa UID tetap `1000` dengan izin milik user tunggal di OpenShift

```dockerfile
# Salah: hanya user 1000 yang bisa menulis ke /app dan /tmp
FROM eclipse-temurin:25-jre-noble
RUN useradd -u 1000 -r appuser
WORKDIR /app
COPY --chown=1000:1000 app.jar /app/app.jar
USER 1000
```

Akibatnya: image ini berjalan lancar di Docker Desktop atau EKS, tetapi langsung ditolak atau crash dengan `PermissionDenied` saat di-deploy ke klaster OpenShift bank yang memakai SCC `restricted-v2`, karena OpenShift menyuntikkan UID acak dari rentang namespace (misalnya `1000720000`) dengan grup utama `0`.

```dockerfile
# Benar: pastikan direktori kerja dan /tmp bisa ditulis grup 0 (tanpa root UID)
FROM eclipse-temurin:25-jre-noble
WORKDIR /app
COPY app.jar /app/app.jar
RUN chgrp -R 0 /app /tmp && chmod -R g+rwX /app /tmp
USER 10001
```

Pada OpenShift, deployment di atas akan dijalankan dengan UID acak milik namespace namun tetap mewarisi grup `0`, sehingga aplikasi dapat berjalan aman tanpa perlu meminta izin khusus `anyuid`.

### 5. Menjalankan `@Scheduled` EOD di Deployment multi-replika tanpa lock terdistribusi

```java
// Salah: tidak ada ShedLock maupun isolasi CronJob
@Component
public class EodScheduler {
    @Scheduled(cron = "0 0 21 * * *", zone = "Asia/Jakarta")
    public void runEndOfDay() {
        eodService.execute(businessDateService.current());
    }
}
```

Akibatnya: ketika `corebanking-app` berjalan pada 2 atau 4 replika di Kubernetes, seluruh replika memicu `runEndOfDay()` pada detik yang sama setiap malam. Akrual bunga atau pemotongan biaya admin berisiko dieksekusi ganda, atau saling mengunci di tabel `business_date_state` sehingga EOD berakhir gagal.

```java
// Benar: lindungi dengan ShedLock berbasis waktu database (atau pindah ke CronJob)
@Component
public class EodScheduler {
    @Scheduled(cron = "0 0 21 * * *", zone = "Asia/Jakarta")
    @SchedulerLock(
        name = "corebanking_eod_job",
        lockAtMostFor = "PT2H",
        lockAtLeastFor = "PT5M"
    )
    public void runEndOfDay() {
        eodService.execute(businessDateService.current());
    }
}
```

> [!WARNING]
> **Jebakan:** Tidak menyelaraskan `-Xmx` atau `-XX:MaxRAMPercentage` dengan `resources.limits.memory` pada container Spring Boot adalah penyebab nomor satu insiden `OOMKilled` (exit code `137`) di Kubernetes. Selalu ingat juga bahwa `kubectl logs` setelah restart hanya menampilkan log dari instance baru—gunakan `kubectl logs <pod> --previous` (atau sentralisasi log Loki dari Modul 44) untuk memeriksa penyebab kematian Pod sebelumnya.

## Di dunia nyata

Di **Bank Kenari (PT Bank Kenari Nusantara)**, trafik cabang Jakarta, Makassar, dan Jayapura melonjak saat jam istirahat dan tanggal gajian. HPA menaikkan replika `corebanking-app` dan `payment-gateway` dari 2 menjadi 6–8 replika saat puncak, lalu menurunkannya kembali pada malam hari.

Saat cut-off pukul 21:00 WIB (`BR-16`), transaksi online tetap berjalan sementara batch EOD menghitung akrual bunga. Di production, tim platform memisahkan beban tersebut: API transaksi tetap di `Deployment` dengan `maxUnavailable: 0`, `PodDisruptionBudget`, dan `graceful shutdown`, sedangkan EOD dieksekusi sebagai Kubernetes `CronJob` terpisah agar GC batch tidak mengganggu latensi p95 endpoint transfer.

Di perbankan Indonesia, core banking dan data nasabah umumnya dijalankan on-premise di atas **Red Hat OpenShift** demi manajemen risiko TI dan kebijakan penempatan data, sementara sandbox atau channel non-inti sering berada di **AWS EKS** ([Modul 46](../46-cloud-deployment-dan-operasi-production/README.md)). Chart Helm yang agnostik lintas `values-*.yaml` dengan kesiapan arbitrary non-root UID sejak awal menjaga portabilitas antar kedua platform.

## Latihan

Kerjakan empat latihan berikut secara berurutan tanpa melihat folder `solusi/`. Semua latihan ditulis sebagai file Java mandiri yang dapat dijalankan langsung dengan launcher Java 25 (`java -ea <NamaFile>.java`).

1. **[Dasar] Actuator Probe Validator** — Buat `ActuatorProbeValidator.isValid(liveness, readiness, graceSec)` yang memeriksa path `/actuator/health/liveness`, `/actuator/health/readiness`, dan `graceSec >= 30`. Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md) ([kode](solusi/latihan-1/ActuatorProbeValidator.java)).
   - *Kriteria selesai:* `java -ea ActuatorProbeValidator.java` meluluskan kasus valid (`30` detik) dan menolak `/actuator/health` (`10` detik), mencetak `LULUS: ActuatorProbeValidator`.
2. **[Menengah] OpenShift UID Guard** — Buat `OpenShiftUidGuard.supportsArbitraryUid(runAsNonRoot, rootGroupWritable, randomUid)` yang mengembalikan `true` hanya bila non-root, grup `0` dapat menulis, dan `randomUid > 0`. Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md) ([kode](solusi/latihan-2/OpenShiftUidGuard.java)).
   - *Kriteria selesai:* `java -ea OpenShiftUidGuard.java` menerima UID `1000720000`, menolak UID `0`, dan mencetak `LULUS: OpenShiftUidGuard`.
3. **[Menengah] HPA Replica Calculator** — Buat `HpaReplicaCalculator.targetReplicas(current, cpuPct, targetPct, min, max)` memakai `Math.ceil(current * (cpuPct / targetPct))` yang dijepit ke `[min, max]`. Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md) ([kode](solusi/latihan-3/HpaReplicaCalculator.java)).
   - *Kriteria selesai:* menghasilkan `4` untuk `(2, 140.0, 70.0, 2, 8)` dan `8` untuk `(6, 200.0, 70.0, 2, 8)`, mencetak `LULUS: HpaReplicaCalculator`.
4. **[Tantangan] EOD Single-Run Guard** — Buat `EodCronJobSingleRunGuard` dengan `ConcurrentHashMap.newKeySet()` untuk mensimulasikan kunci per `businessDate` (di production nyata ganti dengan ShedLock PostgreSQL atau Kubernetes `CronJob` tunggal). Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md) ([kode](solusi/latihan-4/EodCronJobSingleRunGuard.java)).
   - *Kriteria selesai:* panggilan pertama `"2026-12-17"` mengembalikan `true`, panggilan kedua `false`, mencetak `LULUS: EodCronJobSingleRunGuard`.

## Ringkasan

- Layanan Spring Boot [stateless](../../../05-lampiran/glosarium.md#stateless) dijalankan sebagai `Deployment` dengan minimal 2 replika di belakang `Service` serta `Ingress` atau Gateway API (`Gateway` + `HTTPRoute`).
- Pisahkan `livenessProbe` (`/actuator/health/liveness`) dan `readinessProbe` (`/actuator/health/readiness`), lalu lindungi waktu bootstrap dengan `startupProbe`; jangan memasukkan pengecekan DB/Kafka ke liveness.
- Zero-downtime [rolling update](../../../05-lampiran/glosarium.md#rolling-update) membutuhkan kombinasi `server.shutdown=graceful`, jeda `preStop` untuk propagasi `EndpointSlice`, `terminationGracePeriodSeconds` yang memadai (minimal 30 detik), `maxUnavailable: 0`, dan `PodDisruptionBudget`.
- JVM modern membaca limit cgroup lewat `-XX:+UseContainerSupport`; setel `-XX:MaxRAMPercentage` di kisaran 70–75% (bukan 95–100%) agar ruang off-heap tetap aman dan tidak memicu `OOMKilled` (exit code `137`).
- Gunakan satu chart [Helm](../../../05-lampiran/glosarium.md#helm) dengan file override per lingkungan (`values-local.yaml`, `values-eks.yaml`) dan kelola sinkronisasinya secara deklaratif memakai Argo CD ([GitOps](../../../05-lampiran/glosarium.md#gitops)) dengan `prune` dan `selfHeal`.
- Di lingkungan bank berbasis OpenShift SCC `restricted-v2`, image wajib mendukung arbitrary random non-root UID dengan izin grup `0` (`chgrp -R 0` dan `chmod -R g+rwX`) tanpa hardcode `USER 1000`.
- Cegah eksekusi ganda batch EOD pada deployment multi-replika dengan memilih Kubernetes `CronJob` (`concurrencyPolicy: Forbid`) atau `@Scheduled` yang dilindungi ShedLock berbasis waktu database PostgreSQL.

## Referensi resmi

- [Spring Boot Reference: Actuator Endpoints & Kubernetes Probes](https://docs.spring.io/spring-boot/reference/actuator/endpoints.html)
- [Spring Boot Reference: Graceful Shutdown](https://docs.spring.io/spring-boot/reference/web/graceful-shutdown.html)
- [Kubernetes Documentation: Pod Lifecycle & Container Probes](https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/)
- [Kubernetes Documentation: Disruptions & Pod Disruption Budgets](https://kubernetes.io/docs/concepts/workloads/pods/disruptions/)
- [Kubernetes Documentation: Horizontal Pod Autoscaling](https://kubernetes.io/docs/tasks/run-application/horizontal-pod-autoscaling/)
- [Kubernetes Gateway API: Migrating from Ingress](https://gateway-api.sigs.k8s.io/guides/migrating-from-ingress/)
- [Helm Documentation: Chart Template Guide — Values Files](https://helm.sh/docs/chart_template_guide/values_files/)
- [Argo CD Documentation: Automated Sync Policy](https://argo-cd.readthedocs.io/en/stable/user-guide/auto_sync/)
- [Red Hat OpenShift Documentation: Managing Security Context Constraints](https://docs.redhat.com/en/documentation/openshift_container_platform/latest/html/authentication_and_authorization/managing-pod-security-policies)
- [Oracle Java SE 25 Documentation: The `java` Command (`MaxRAMPercentage` & Container Options)](https://docs.oracle.com/en/java/javase/25/docs/specs/man/java.html)
- [ShedLock GitHub Repository](https://github.com/lukas-krecan/ShedLock)

## Checkpoint capstone

Terapkan modul ini ke milestone **M4** pada [Capstone Mini Core Banking](../../capstone-core-banking/README.md):

- [ ] Helm chart tersedia untuk `corebanking-app` dan `notification-service` lengkap dengan `values-local.yaml` dan `values-eks.yaml`.
- [ ] `livenessProbe` dan `readinessProbe` memakai grup kesehatan Actuator terpisah, dilengkapi `startupProbe` bila waktu boot mendekati batas aman.
- [ ] `server.shutdown=graceful`, `preStop`, `terminationGracePeriodSeconds`, `maxUnavailable: 0`, dan `PodDisruptionBudget` aktif sehingga pengujian rollout k6 pada 20 req/detik mencatat 0 request gagal.
- [ ] `resources.requests` dan `resources.limits` diisi beserta konfigurasi `-XX:MaxRAMPercentage` yang diselaraskan; HPA berbasis CPU berjalan dengan `minReplicas >= 2`.
- [ ] Image container mendukung `runAsNonRoot` dan permission grup `0` agar siap di-deploy ke OpenShift SCC `restricted-v2`.
- [ ] Strategi batch EOD (Kubernetes `CronJob` atau ShedLock di PostgreSQL) terdokumentasi di ADR dan diuji agar hanya berjalan satu kali per `business_date`.
- [ ] Sinkronisasi Argo CD (opsional) tersedia di folder `deploy/argocd/`.

---

← [44 · Observability](../44-observability/README.md) · [Bagian V](../README.md) · [Silabus](../../../SILABUS.md) · [46 · Cloud Deployment & Operasi Production](../46-cloud-deployment-dan-operasi-production/README.md) →
