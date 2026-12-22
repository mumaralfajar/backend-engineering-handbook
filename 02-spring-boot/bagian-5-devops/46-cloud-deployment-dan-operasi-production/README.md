# Modul 46 — Cloud Deployment & Operasi Production di Spring Boot

> **Track:** Spring Boot (Java) · **Bagian V:** DevOps & operasi · **Level:** Lanjut · **Estimasi:** ±8 jam
>
> **Prasyarat:** [Modul 45 · Kubernetes](../45-kubernetes/README.md), Java 25, dan Maven Wrapper (akun AWS bersifat opsional dan berbiaya)

Di modul 45, layanan **Bank Kenari (PT Bank Kenari Nusantara)** sudah berjalan di Kubernetes lokal. Namun, aplikasi di laptop belum siap melayani nasabah cabang Jakarta (`901`), Makassar (`902`), dan Jayapura (`903`) selama 24 jam. Di cluster production—baik on-prem seperti Red Hat OpenShift maupun cloud terkelola seperti AWS—tantangan utama bergeser ke rilis tanpa downtime, secret management tanpa file `.env` statis, koordinasi batch akhir hari (EOD), dan pemulihan bencana yang terukur.

Modul ini membahas arsitektur AWS (EKS, ECS sebagai alternatif, RDS PostgreSQL, Amazon MSK, Secrets Manager, IAM role), Terraform beserta disiplin biaya, [zero-downtime deployment](../../../05-lampiran/glosarium.md#zero-downtime-deployment), migrasi [expand/contract](../../../05-lampiran/glosarium.md#expand-contract), [feature flag](../../../05-lampiran/glosarium.md#feature-flag), PITR, runbook, dan incident response. Folder [kode/](kode/README.md) menyediakan laboratorium simulasi HTTP offline (Spring Boot 4.2.0 / Java 25) untuk menguji kontrak operasional secara lokal sebelum menerapkannya pada infrastruktur nyata di milestone M4.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Membandingkan arsitektur cloud AWS (EKS, ECS, RDS PostgreSQL, MSK, Secrets Manager) terhadap Kubernetes on-prem perbankan sesuai ketentuan OJK.
2. Merancang provisioning deklaratif Terraform, membedakan IRSA dan EKS Pod Identity untuk [secret management](../../../05-lampiran/glosarium.md#secret-management), serta menerapkan `terraform destroy`.
3. Memilih strategi [zero-downtime deployment](../../../05-lampiran/glosarium.md#zero-downtime-deployment) ([rolling update](../../../05-lampiran/glosarium.md#rolling-update), [blue-green](../../../05-lampiran/glosarium.md#blue-green-deployment), [canary](../../../05-lampiran/glosarium.md#canary-release)) beserta [graceful shutdown](../../../05-lampiran/glosarium.md#graceful-shutdown) dan [rollback](../../../05-lampiran/glosarium.md#rollback).
4. Memvalidasi migrasi [expand/contract](../../../05-lampiran/glosarium.md#expand-contract), koordinasi tunggal batch EOD multi-replika (ShedLock/CronJob), dan rollout bertahap via [feature flag](../../../05-lampiran/glosarium.md#feature-flag).
5. Mengevaluasi kepatuhan RPO/RTO dari restore drill PITR serta menyusun runbook kegagalan EOD dan gangguan Apache Kafka.
6. Menjalankan verifikasi offline project `bank-cloud` dan keempat solusi latihan Java di PowerShell.

## Konsep

### Masalah yang diselesaikan

Ada lima kegagalan klasik saat layanan core banking naik ke production:

1. **Infrastruktur manual via konsol web** tidak dapat direproduksi, menyebabkan drift antara staging dan production serta menghilangkan jejak audit Git.
2. **Credential statis di `.env` atau ConfigMap** tidak kedaluwarsa otomatis sehingga satu kebocoran langsung membuka akses jangka panjang ke database atau broker pesan.
3. **Migrasi skema tidak sinkron dengan rolling update.** Saat Pod lama dan baru hidup berdampingan, `DROP COLUMN` atau `RENAME COLUMN` langsung memicu `PSQLException` pada Pod lama.
4. **Batch `@Scheduled` tanpa lock terdistribusi.** Di Kubernetes multi-replika, setiap Pod mengeksekusi EOD pukul 21:00 WIB sehingga akrual bunga dan penutupan tanggal bisnis berisiko ganda.
5. **Backup yang tidak pernah diuji restore.** Tim baru sadar arsip WAL putus atau izin KMS gagal ketika insiden nyata terjadi.

### Arsitektur cloud AWS (EKS, ECS, RDS, MSK, Secrets Manager) dan regulasi perbankan on-prem

Di perbankan Indonesia, arsitektur production tidak selalu berjalan penuh di public cloud. **POJK Nomor 11/POJK.03/2022** tentang Penyelenggaraan Teknologi Informasi oleh Bank Umum mewajibkan tata kelola TI, manajemen risiko pihak ketiga, rencana pemulihan bencana (Disaster Recovery Plan) yang diuji berkala, serta ketentuan penempatan sistem elektronik dan pelindungan data pribadi. Karena itu, banyak bank umum tetap menjalankan core banking di pusat data on-prem berbasis Kubernetes enterprise seperti Red Hat OpenShift, sementara AWS dipakai untuk kanal digital terisolasi, sandbox pengujian, atau pembelajaran cloud-native.

**Managed cloud service** menyerahkan instalasi, patching OS, dan replikasi dasar ke penyedia cloud agar tim engineering fokus pada aplikasi:

| Komponen lokal / on-prem | Padanan AWS terkelola | Peran untuk Bank Kenari | Catatan trade-off |
|---|---|---|---|
| Cluster kind / OpenShift | Amazon EKS (atau Amazon ECS) | Orkestrasi container `corebanking-app` dan `notification-service` | EKS portabel lintas on-prem dan cloud via [Helm](../../../05-lampiran/glosarium.md#helm), tetapi operasional control plane dan upgrade versi Kubernetes lebih kompleks dibanding ECS |
| PostgreSQL container / StatefulSet | Amazon RDS PostgreSQL | Penyimpanan ACID untuk CIF, rekening, jurnal double-entry, dan tabel outbox | Multi-AZ dan automated backup hingga 35 hari mengurangi beban DBA, tetapi biaya berjalan konstan per jam dan tetap butuh desain skema serta indeks yang baik |
| Apache Kafka container / Strimzi | Amazon MSK (Managed Streaming for Apache Kafka) | Backbone event `corebanking.transaction.posted.v1` dan alert fraud | Menghilangkan kerumitan operasi ZooKeeper/KRaft manual, namun konfigurasi VPC, security group, dan estimasi kapasitas broker perlu direncanakan hati-hati |
| Kubernetes Secret / HashiCorp [Vault](../../../05-lampiran/glosarium.md#vault) | AWS Secrets Manager | Menyimpan kredensial DB, kunci enkripsi NIK, dan kredensial mitra SNAP | Mendukung rotasi terjadwal dan audit AWS CloudTrail, tetapi menambah latency pemanggilan API jika aplikasi tidak meng-cache secret secara terkontrol |
| Docker Desktop / env file | AWS IAM Role (IRSA / EKS Pod Identity) | Identitas kriptografis sementara untuk setiap Pod | Menghilangkan access key statis, tetapi butuh disiplin prinsip [least privilege](../../../05-lampiran/glosarium.md#least-privilege) pada policy IAM |

**Amazon ECS** (dengan Fargate) lebih ringkas bila tim hanya menjalankan beberapa service Spring Boot di AWS tanpa kebutuhan portabilitas ke OpenShift atau ekosistem Kubernetes (CRD, Argo CD untuk [GitOps](../../../05-lampiran/glosarium.md#gitops)). Pada capstone Bank Kenari kita memilih Amazon EKS agar chart Helm dan manifest yang sama bisa dipakai di kind lokal, OpenShift on-prem, maupun AWS.

```mermaid
flowchart LR
    DEV["Terraform (IaC)"] --> VPC["VPC Private Subnet"]
    VPC --> EKS["Amazon EKS (IRSA / Pod Identity)"]
    EKS --> RDS["Amazon RDS PostgreSQL (PITR)"]
    EKS --> MSK["Amazon MSK (Apache Kafka)"]
    SM["AWS Secrets Manager"] -. "IAM Role" .-> EKS
    EKS -. "Audit & Metrik" .-> OBS["OpenTelemetry / CloudWatch"]
```

Diagram di atas menekankan isolasi jaringan: RDS PostgreSQL dan broker MSK selalu ditempatkan di **private subnet** tanpa IP publik. Hanya load balancer atau Ingress terdepan yang menerima koneksi dari luar setelah melewati TLS termination dan firewall (WAF).

### Infrastructure as Code dengan Terraform dan disiplin biaya

**Infrastructure as Code (IaC)** adalah praktik mendefinisikan jaringan, cluster, database, message broker, dan aturan keamanan dalam file kode deklaratif yang disimpan di Git. Dengan IaC, perubahan infrastruktur melewati alur review pull request yang sama seperti perubahan kode Java.

Terraform dari HashiCorp bekerja dalam siklus kerja yang dapat diprediksi:

1. **Inisialisasi (`terraform init`):** mengunduh provider (seperti `hashicorp/aws`) dan menyiapkan backend penyimpanan state.
2. **Perencanaan (`terraform plan`):** membandingkan konfigurasi saat ini dengan **state file** serta kondisi aktual di cloud, lalu menampilkan daftar resource yang akan dibuat, diubah, atau dihancurkan sebelum satu perubahan pun terjadi.
3. **Penerapan (`terraform apply`):** mengeksekusi rencana yang sudah ditinjau agar kondisi cloud sesuai definisi kode.
4. **Penghancuran (`terraform destroy`):** menghapus seluruh resource yang dikelola oleh konfigurasi tersebut begitu eksperimen selesai.

Dalam tim multi-developer, **remote state** (misalnya disimpan di bucket S3 terenkripsi dengan locking agar dua pipeline tidak menjalankan `apply` bersamaan) menjadi syarat wajib. Tanpa locking, dua perubahan simultan dapat merusak state file dan memicu kondisi infrastruktur yang tidak lagi sinkron dengan kode. Selain itu, state file Terraform berpotensi menyimpan atribut sensitif secara plaintext, sehingga bucket penyimpanan state wajib dienkripsi, diaktifkan versioning-nya, dan dibatasi akses IAM-nya.

> [!NOTE]
> Amazon EKS control plane, node EC2, Amazon RDS PostgreSQL, Amazon MSK, dan NAT Gateway dikenai biaya per jam selama aktif walau tanpa traffic. Untuk latihan AWS, pakai ukuran instance terkecil, aktifkan billing alert, dan selalu jalankan `terraform destroy` begitu eksperimen selesai.

### Secret management tanpa credential statis: IRSA vs EKS Pod Identity

Setiap aplikasi Spring Boot yang terhubung ke database, object storage, atau Secrets Manager membutuhkan identitas agar layanan tujuan tahu siapa pemanggilnya. Cara lama — menaruh `AWS_ACCESS_KEY_ID` dan `AWS_SECRET_ACCESS_KEY` di environment variable deployment atau file `.env` — merupakan risiko besar karena kunci tersebut tidak kedaluwarsa otomatis dan mudah bocor lewat log debug, screenshot, atau commit yang keliru.

Pada Amazon EKS, AWS menyediakan dua mekanisme resmi untuk memberikan **credential sementara (short-lived)** langsung ke level Kubernetes `ServiceAccount` sehingga Pod menjalankan prinsip [least privilege](../../../05-lampiran/glosarium.md#least-privilege):

- **IRSA (IAM Roles for Service Accounts):** menghubungkan cluster EKS ke sebuah OIDC (OpenID Connect) identity provider. Kubernetes menyuntikkan token JWT bertanda tangan ke dalam Pod melalui projected volume. AWS SDK di dalam aplikasi Spring Boot menukar JWT tersebut ke AWS STS (`AssumeRoleWithWebIdentity`) untuk memperoleh token akses sementara. Trust policy di IAM role terikat ke URL OIDC spesifik milik cluster tersebut dan pasangan `namespace:service-account`.
- **EKS Pod Identity:** pendekatan yang lebih baru dan direkomendasikan AWS untuk workload baru. Mekanisme ini memakai add-on **EKS Pod Identity Agent** (DaemonSet) yang berjalan di setiap node. Pemetaan antara cluster, namespace, service account, dan IAM role dikonfigurasi melalui API asosiasi EKS, sementara trust policy IAM role cukup mempercayai service principal generik `pods.eks.amazonaws.com`.

| Kriteria | IRSA | EKS Pod Identity |
|---|---|---|
| Prasyarat cluster | Perlu membuat OIDC provider per cluster EKS | Perlu memasang add-on EKS Pod Identity Agent |
| Trust policy IAM | Spesifik per URL OIDC cluster | Generik (`pods.eks.amazonaws.com`), mudah dipakai ulang lintas cluster |
| Pemakaian ulang role lintas cluster | Perlu mendaftarkan banyak URL OIDC di trust policy | Lebih ringkas lewat API asosiasi tanpa mengubah trust policy berulang kali |
| Koeksistensi & migrasi | Dapat berjalan berdampingan dengan Pod Identity di cluster yang sama | Dapat diadopsi bertahap per workload tanpa cutover serentak |

Satu hal yang sering terlewat: baik IRSA maupun EKS Pod Identity **tidak menghapus IAM role milik EC2 node**. Jika sebuah Pod tidak memakai `ServiceAccount` yang tepat, SDK bisa jatuh kembali (fallback) ke instance profile node dan mewarisi izin berlebih. Selalu batasi node role seminimal mungkin dan buat `ServiceAccount` khusus per service.

### Strategi zero-downtime deployment: rolling update, blue-green, canary, dan graceful shutdown

**[Zero-downtime deployment](../../../05-lampiran/glosarium.md#zero-downtime-deployment)** adalah kemampuan merilis versi baru `corebanking-app` tanpa memutus transaksi teller, transfer BI-FAST, atau pembayaran QRIS yang sedang berlangsung. Tiga strategi utama yang dipakai di production memiliki profil risiko dan biaya berbeda:

| Strategi | Cara kerja | Kecepatan rollback | Kebutuhan kapasitas ekstra | Cocok untuk |
|---|---|---|---|---|
| [Rolling update](../../../05-lampiran/glosarium.md#rolling-update) | Mengganti Pod lama satu per satu sesuai `maxSurge` dan `maxUnavailable` | Menengah (rollout ulang revisi lama) | Rendah (biasanya +25% atau +1 Pod) | Rilis rutin harian yang kompatibel ke belakang |
| [Blue-green deployment](../../../05-lampiran/glosarium.md#blue-green-deployment) | Menyiapkan dua lingkungan identik (`blue` aktif, `green` versi baru), lalu memindahkan traffic sekaligus | Sangat cepat (arahkan kembali router ke `blue`) | Tinggi (2× kapasitas sementara) | Perubahan besar yang butuh verifikasi smoke test penuh sebelum switch traffic |
| [Canary release](../../../05-lampiran/glosarium.md#canary-release) | Mengirim porsi kecil traffic (mis. 5%) ke versi baru, pantau [SLI/SLO](../../../05-lampiran/glosarium.md#sli-slo), lalu naikkan bertahap ke 100% | Cepat (alihkan bobot kembali ke 0% pada versi baru) | Rendah–menengah | Fitur berisiko tinggi pada transaksi pembayaran atau perubahan performa |

Apa pun strateginya, **zero-downtime tidak akan tercapai** tanpa kerja sama antara Kubernetes dan [graceful shutdown](../../../05-lampiran/glosarium.md#graceful-shutdown) di Spring Boot. Ketika Pod lama diperintahkan berhenti selama rollout:

1. Kubernetes mengirim sinyal `SIGTERM` ke proses JVM sekaligus mulai mencabut IP Pod tersebut dari Endpoints/EndpointSlice Service.
2. Kedua langkah ini berjalan **asinkron**. Ada jeda singkat (sering beberapa ratus milidetik hingga detik) ketika `kube-proxy` atau Ingress masih mengirimkan request baru ke Pod yang sudah menerima `SIGTERM`.
3. Pada **Spring Boot 4** (sejak 3.4), **graceful shutdown aktif default** (`server.shutdown=graceful`) pada Tomcat, Jetty, dan Reactor Netty. Saat menerima `SIGTERM`, Spring menolak request baru dan menunggu request in-flight selesai hingga `spring.lifecycle.timeout-per-shutdown-phase` (misalnya `20s`–`30s`).
4. Agar tidak ada request baru yang terlempar gagal selama propagation delay jaringan Kubernetes, konfigurasi `lifecycle.preStop` (misalnya jeda singkat `sleep 5` atau `sleep 10`) sering dipadukan dengan `terminationGracePeriodSeconds` yang **lebih besar** daripada jumlah waktu `preStop` ditambah `timeout-per-shutdown-phase` (contoh: `preStop` 10s + shutdown phase 30s → `terminationGracePeriodSeconds: 50`).

```mermaid
flowchart LR
    K8S["Rollout: Terminating Pod Lama"] --> EP["Cabut Pod dari Endpoints"]
    K8S --> PRE["preStop hook (tunggu propagation)"]
    PRE --> SIG["Kirim SIGTERM ke JVM"]
    SIG --> DRAIN["Spring Boot drain request in-flight"]
    DRAIN --> STOP["JVM keluar bersih (exit 0)"]
```

Catatan penting bagi layanan berbasis Apache Kafka: graceful shutdown web server hanya melindungi HTTP request. Consumer Kafka juga harus menyelesaikan pemrosesan batch record yang sudah diambil dan melakukan commit offset sebelum JVM benar-benar berhenti agar pesan tidak diproses ulang secara tidak perlu saat Pod pengganti mengambil alih partisi.

### Migrasi database expand/contract dan koordinasi batch EOD dengan ShedLock

Karena strategi deployment zero-downtime membuat dua versi kode menyentuh satu database bersamaan, skema database wajib kompatibel ke belakang. Pola [expand/contract](../../../05-lampiran/glosarium.md#expand-contract) (parallel change) memecah perubahan destruktif menjadi beberapa rilis terpisah.

Ambil contoh nyata dari capstone Bank Kenari: memecah kolom `full_name` pada tabel `customers` menjadi `first_name` dan `last_name`:

```mermaid
flowchart LR
    R1["Rilis 1 · Expand: Tambah kolom nullable + dual-write"] --> BF["Backfill data historis secara bertahap"]
    BF --> R2["Rilis 2 · Read Switch: Baca kolom baru, tetap kompatibel"]
    R2 --> R3["Rilis 3 · Contract: Hapus full_name setelah Pod lama berhenti"]
```

- **Tahap 1 — Expand:** Tambah kolom `first_name` dan `last_name` sebagai nullable. Deploy aplikasi baru yang melakukan dual-write ke kolom lama dan baru. Pod lama tetap normal karena `full_name` tidak diubah.
- **Tahap 2 — Backfill & Validasi:** Isi baris lama dalam batch kecil (1.000–5.000 baris/transaksi) agar tidak memicu bloat WAL atau lock panjang. Bila perlu `NOT NULL` di PostgreSQL, gunakan `CHECK (...) NOT VALID` diikuti `VALIDATE CONSTRAINT`.
- **Tahap 3 — Switch Read:** Deploy aplikasi yang membaca dari `first_name` dan `last_name` tanpa bergantung pada `full_name`.
- **Tahap 4 — Contract:** Setelah semua Pod lama berhenti dan jendela rollback selesai, baru jalankan `ALTER TABLE customers DROP COLUMN full_name;`.

Selain perubahan skema, aplikasi perbankan yang [stateless](../../../05-lampiran/glosarium.md#stateless) dan di-scale ke banyak replika juga menghadapi tantangan **koordinasi batch EOD**. Ketika dua Pod `corebanking-app` aktif bersamaan pada pukul 21:00 WIB, hanya boleh ada **satu** eksekusi job EOD untuk `businessDate` tertentu. Dalam arsitektur production, terdapat dua pilihan populer:

1. **Kubernetes CronJob:** memisahkan eksekusi batch dari Pod API sehingga jadwal diatur langsung oleh Kubernetes dengan `concurrencyPolicy: Forbid`. Keuntungannya, lonjakan memori heap saat memproses 100.000 rekening tidak mengganggu latency endpoint transaksi online.
2. **Spring `@Scheduled` + ShedLock:** pustaka ShedLock memakai lock terdistribusi (biasanya via tabel database PostgreSQL `shedlock` menggunakan transaksi SQL atau Redis) sehingga saat replika pertama berhasil mengunci nama tugas dan `businessDate`, replika kedua melihat lock sedang aktif dan langsung melewati eksekusi.

Pada laboratorium simulasi offline di `kode/bank-cloud/src/main/java/com/example/belajar/cloud/CloudOpsController.java`, guard SQL Expand/Contract dan lock EOD disimulasikan secara ringkas di memori agar Anda dapat memahami kontrak API dan assertion perilakunya tanpa PostgreSQL:

```java
// File: kode/bank-cloud/src/main/java/com/example/belajar/cloud/CloudOpsController.java
    @PostMapping("/migrations/check")
    public Map<String, Object> checkMigration(@RequestBody SqlCheckRequest req) {
        boolean destructive = req.sql().matches("(?is).*\\b(DROP\\s+COLUMN|RENAME\\s+COLUMN)\\b.*");
        return Map.of("safe", !destructive);
    }

    @PostMapping("/eod/lock")
    public Map<String, Object> acquireEodLock(@RequestParam String businessDate) {
        boolean acquired = eodLocks.add(businessDate);
        return Map.of("businessDate", businessDate, "acquired", acquired);
    }
```

Perhatikan bagaimana simulasi `eodLocks` berbasis `ConcurrentHashMap.newKeySet()` hanya berlaku **di dalam satu JVM**. Di cluster Kubernetes nyata dengan 2 atau lebih replika Pod, struktur memori lokal tidak dibagi lintas Pod—sehingga di production Anda **wajib** menggantinya dengan lock eksternal persisten (seperti ShedLock JDBC provider di PostgreSQL, [advisory lock](../../../05-lampiran/glosarium.md#advisory-lock), atau Kubernetes `CronJob` dengan `concurrencyPolicy: Forbid`). Demikian pula, regex `DROP COLUMN|RENAME COLUMN` adalah saringan dasar edukatif; pada CI production, Anda sebaiknya melengkapinya dengan SQL linter/parser yang mampu menangkap perubahan destruktif lain seperti `ALTER COLUMN ... TYPE` yang menulis ulang tabel, `DROP TABLE`, atau penambahan `NOT NULL` langsung tanpa strategi aman.

### Feature flags untuk rollout bertahap dan mitigasi risiko

**[Feature flag](../../../05-lampiran/glosarium.md#feature-flag)** (feature toggle) memisahkan momen **deployment kode** dari momen **aktivasi fitur**. Tim Bank Kenari dapat men-deploy `bifast-v2` dalam kondisi mati, mengaktifkannya hanya untuk cabang pilot Jakarta (`901`), memantau error dan latency di Grafana, lalu memperluas ke Makassar (`902`) dan Jayapura (`903`) tanpa build ulang atau rolling update Pod.

Empat jenis flag yang umum dipakai:

- **Release toggle:** menyembunyikan fitur belum selesai di trunk-based development; wajib dihapus setelah stabil.
- **Ops toggle / kill switch:** mematikan fitur non-inti dengan cepat saat insiden beban puncak.
- **Permission / targeting toggle:** membatasi fitur ke segmen tertentu seperti cabang pilot `901`.
- **Experiment toggle:** mendukung A/B testing alur bisnis.

Keunggulan utamanya adalah waktu pemulihan (MTTR) dalam hitungan detik tanpa memutus sesi aktif. Kelemahannya, flag yang menumpuk menggandakan jalur pengujian; karena itu tiap flag wajib punya owner, sunset date, dan tiket pembersihan.

### Backup, disaster recovery, RPO/RTO, runbook, dan incident response

Dalam operasi perbankan, kegagalan bukan soal "jika", melainkan "kapan". **Disaster recovery (DR)** adalah rangkaian strategi teknis dan prosedural untuk memulihkan layanan serta data ke kondisi layak beroperasi setelah gangguan besar seperti kerusakan database, penghapusan data tak sengaja, kegagalan Availability Zone, atau bencana pusat data.

Dua metrik bisnis menjadi kontrak utama yang menentukan arsitektur backup Anda:

- **RPO (Recovery Point Objective):** batas maksimal kehilangan data yang masih dapat diterima bisnis, diukur dalam satuan waktu mundur dari momen kejadian bencana. Target latihan Bank Kenari adalah **RPO ≤ 15 menit**, yang menuntut pengarsipan WAL (Write-Ahead Log) PostgreSQL secara kontinu (atau automated backup RDS dengan transaksi log yang terus dikirim ke storage tahan banting). Backup harian pukul 02:00 WIB **tidak** memenuhi RPO 15 menit karena insiden pukul 14:00 WIB akan menghilangkan 12 jam transaksi nasabah.
- **RTO (Recovery Time Objective):** batas maksimal waktu pemulihan sejak bencana terdeteksi hingga layanan kembali normal dan menerima transaksi. Target latihan Bank Kenari adalah **RTO ≤ 60 menit** (1 jam). Jika waktu restore snapshot ditambah replay WAL, penggantian endpoint DNS/ConfigMap, restart Pod, dan smoke test memakan waktu 95 menit, berarti target RTO gagal — sekalipun data tidak hilang satu byte pun.

Pada PostgreSQL, **Point-in-Time Recovery (PITR)** menggabungkan base backup dengan arsip WAL kontinu agar database bisa dipulihkan ke detik tertentu sebelum insiden. Di Amazon RDS, PITR **selalu membuat instance DB baru** dengan endpoint berbeda, bukan menimpa instance lama.

Tiga **runbook** utama pada milestone M4 capstone Bank Kenari:

1. **Restore PITR PostgreSQL:** hentikan writer transaksi, restore instance baru ke timestamp target, verifikasi jurnal (`Σ debit == Σ kredit`) serta subledger vs GL `2-1000`, alihkan Secret/DNS, hidupkan ulang aplikasi, dan catat RPO/RTO aktual.
2. **EOD gagal di tengah jalan:** tindak lanjuti alert lewat 23:30 WIB, cek apakah ada stale lock ShedLock atau Pod EOD menggantung, cari step gagal lewat `businessDate` dan `traceId` di log JSON, pastikan transaksi online tetap masuk ke `businessDate` berikutnya (`BR-16`), lalu restart job Spring Batch dari step gagal dan cek rekonsiliasi.
3. **Apache Kafka tidak tersedia:** verifikasi metrik error producer dan lag consumer, pastikan [outbox pattern](../../../05-lampiran/glosarium.md#outbox-pattern) menampung event di tabel `outbox_event` agar transaksi inti tetap berjalan (graceful degradation), pantau ruang disk PostgreSQL, dan awasi replay Debezium CDC saat Kafka pulih tanpa kehilangan event maupun duplikasi (`processed_event`).

Setiap insiden ditutup dengan **blameless postmortem** yang mengubah akar masalah sistem menjadi perbaikan konkret di repositori.

## Praktik

### Batasan lab simulasi offline dibanding infrastruktur production

Sebelum menjalankan kode, penting untuk membedakan secara jujur antara apa yang disediakan oleh folder `kode/` dan apa yang berjalan di lingkungan production sesungguhnya:

| Aspek | Lab simulasi offline (`kode/bank-cloud`) | Infrastruktur production (M4 / bank nyata) |
|---|---|---|
| Provisioning cloud | Tidak ada (tanpa akun AWS / tagihan) | Terraform (VPC, EKS, RDS PostgreSQL, MSK, Secrets Manager + `terraform destroy`) |
| Secret management | Tidak terhubung AWS | IAM Role via IRSA atau EKS Pod Identity (tanpa static key) |
| Validator Expand/Contract | Regex sederhana di endpoint HTTP `/migrations/check` | Pipeline CI + parser SQL / linting migrasi Flyway + review DBA |
| Lock EOD multi-replika | `ConcurrentHashMap.newKeySet()` di dalam 1 JVM | ShedLock dengan tabel JDBC PostgreSQL atau Kubernetes `CronJob` |
| Feature flag | `ConcurrentHashMap` statis berisi `bifast-v2 = true` | Config eksternal / layanan feature flag (tertarget per cabang, audit perubahan) |
| Pemeriksaan DR RPO/RTO | Endpoint komparasi angka `<= 15` dan `<= 60` | Restore drill PITR nyata ke instance DB baru + validasi rekonsiliasi jurnal |

Dengan pemisahan ini, Anda dapat melatih kontrak logika operasional secara cepat dan deterministik di Windows/PowerShell, sambil tetap memahami persis komponen apa yang menggantikannya di Kubernetes dan AWS.

### Langkah 1 · Meninjau struktur project dan dependency di pom.xml

Struktur folder modul ini terdiri dari satu aplikasi Spring Boot 4.2.0 (`kode/bank-cloud/`) sebagai simulasi API operasional dan empat skrip Java mandiri di `solusi/latihan-1/` sampai `solusi/latihan-4/`. Buka `kode/bank-cloud/pom.xml` untuk melihat dependency minimal yang digunakan:

```xml
<!-- File: kode/bank-cloud/pom.xml -->
    <parent>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-starter-parent</artifactId>
        <version>4.2.0</version>
        <relativePath/>
    </parent>

    <groupId>com.example.belajar</groupId>
    <artifactId>bank-cloud</artifactId>
    <version>0.1.0-SNAPSHOT</version>
    <name>bank-cloud</name>
    <description>Cloud EKS, RDS &amp; Operasi Production untuk Bank Kenari</description>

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
```

Perhatikan penggunaan starter Spring Boot 4 (`spring-boot-starter-webmvc` dan `spring-boot-starter-webmvc-test`) dengan baseline `<java.version>25</java.version>`. Dependency sengaja dijaga ringan agar verifikasi lokal tidak membutuhkan Docker Desktop, Testcontainers, atau koneksi ke cloud.

### Langkah 2 · Memahami entrypoint Spring Boot di BankCloudApplication.java

Class utama mengikuti struktur standar package `com.example.belajar.cloud`:

```java
// File: kode/bank-cloud/src/main/java/com/example/belajar/cloud/BankCloudApplication.java
package com.example.belajar.cloud;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class BankCloudApplication {
    public static void main(String[] args) {
        SpringApplication.run(BankCloudApplication.class, args);
    }
}
```

### Langkah 3 · Membangun guard operasional di CloudOpsController.java

Seluruh simulasi kontrak operasional modul ini ditempatkan di `CloudOpsController` di bawah prefix `/api/v1/cloud`:

```java
// File: kode/bank-cloud/src/main/java/com/example/belajar/cloud/CloudOpsController.java
package com.example.belajar.cloud;

import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/cloud")
public class CloudOpsController {
    private final Set<String> eodLocks = ConcurrentHashMap.newKeySet();
    private final Map<String, Boolean> flags = new ConcurrentHashMap<>(Map.of("bifast-v2", true));

    public record SqlCheckRequest(String sql) {}

    @PostMapping("/migrations/check")
    public Map<String, Object> checkMigration(@RequestBody SqlCheckRequest req) {
        boolean destructive = req.sql().matches("(?is).*\\b(DROP\\s+COLUMN|RENAME\\s+COLUMN)\\b.*");
        return Map.of("safe", !destructive);
    }

    @PostMapping("/eod/lock")
    public Map<String, Object> acquireEodLock(@RequestParam String businessDate) {
        boolean acquired = eodLocks.add(businessDate);
        return Map.of("businessDate", businessDate, "acquired", acquired);
    }

    @GetMapping("/dr/check-rpo-rto")
    public Map<String, Object> checkDr(@RequestParam int rpoMinutes, @RequestParam int rtoMinutes) {
        boolean compliant = rpoMinutes <= 15 && rtoMinutes <= 60;
        return Map.of("rpoMinutes", rpoMinutes, "rtoMinutes", rtoMinutes, "compliant", compliant);
    }

    @GetMapping("/flags/{key}")
    public Map<String, Object> getFlag(@PathVariable String key) {
        return Map.of("key", key, "enabled", flags.getOrDefault(key, false));
    }
}
```

Mari bedah empat endpoint tersebut satu per satu:

1. **`POST /api/v1/cloud/migrations/check`:** menerima JSON `SqlCheckRequest`. Flag regex `(?is)` aktif agar deteksi case-insensitive dan multi-baris menolak `DROP COLUMN` / `RENAME COLUMN` dengan `{"safe": false}`.
2. **`POST /api/v1/cloud/eod/lock?businessDate=YYYY-MM-DD`:** memakai `ConcurrentHashMap.newKeySet().add(...)` yang atomik dalam satu JVM (mengembalikan `true` sekali, lalu `false` pada duplikat).
3. **`GET /api/v1/cloud/dr/check-rpo-rto`:** memeriksa `rpoMinutes <= 15 && rtoMinutes <= 60`.
4. **`GET /api/v1/cloud/flags/{key}`:** mengembalikan status flag secara fail-closed (`false`) bila key belum terdaftar.

### Langkah 4 · Menulis integration test otomatis di BankCloudApplicationTests.java

Pengujian otomatis menggunakan `@SpringBootTest` dan `@AutoConfigureMockMvc` (perhatikan package baru di Spring Boot 4: `org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc`) untuk memverifikasi keempat kontrak sekaligus:

```java
// File: kode/bank-cloud/src/test/java/com/example/belajar/cloud/BankCloudApplicationTests.java
package com.example.belajar.cloud;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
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
class BankCloudApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void expandContractShedLockDanDrComplianceBerjalan() throws Exception {
        mockMvc.perform(post("/api/v1/cloud/migrations/check")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"sql\":\"ALTER TABLE customers ADD COLUMN first_name TEXT;\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.safe").value(true));

        mockMvc.perform(post("/api/v1/cloud/migrations/check")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"sql\":\"ALTER TABLE customers DROP COLUMN full_name;\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.safe").value(false));

        mockMvc.perform(post("/api/v1/cloud/eod/lock").param("businessDate", "2026-12-17"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.acquired").value(true));

        mockMvc.perform(post("/api/v1/cloud/eod/lock").param("businessDate", "2026-12-17"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.acquired").value(false));

        mockMvc.perform(get("/api/v1/cloud/dr/check-rpo-rto").param("rpoMinutes", "10").param("rtoMinutes", "45"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.compliant").value(true));

        mockMvc.perform(get("/api/v1/cloud/flags/bifast-v2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.enabled").value(true));
    }
}
```

### Langkah 5 · Menjalankan verifikasi offline dan latihan CLI

Script PowerShell `kode/uji.ps1` membungkus pemanggilan Maven Wrapper (`mvnw.cmd -B -q test`) agar build dan test dapat dijalankan konsisten dari root modul:

```powershell
# File: kode/uji.ps1
$ErrorActionPreference = 'Stop'
Push-Location (Join-Path $PSScriptRoot 'bank-cloud')
try {
    & .\mvnw.cmd -B -q test
    if ($LASTEXITCODE -ne 0) { throw "Test gagal pada bank-cloud" }
    Write-Host "LULUS bank-cloud"
} finally {
    Pop-Location
}
```

### Menjalankan dan menguji

Dari direktori `02-spring-boot/bagian-5-devops/46-cloud-deployment-dan-operasi-production/`, jalankan pengujian proyek Spring Boot dan keempat skrip solusi latihan Java dengan perintah PowerShell berikut:

```powershell
# 1. Jalankan integration test Spring Boot (offline simulation lab)
pwsh -NoProfile -File .\kode\uji.ps1

# 2. Jalankan keempat solusi latihan mandiri dengan Java 25 single-file launcher
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea .\solusi\latihan-1\ExpandContractMigrationGuard.java
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea .\solusi\latihan-2\ShedLockEodCoordinator.java
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea .\solusi\latihan-3\RpoRtoComplianceCheck.java
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea .\solusi\latihan-4\FeatureFlagRolloutGuard.java
```

Hasil yang diharapkan (baris peringatan JVM dari Maven/Mockito dapat muncul di atas output `LULUS`):

```text
LULUS bank-cloud
LULUS: ExpandContractMigrationGuard
LULUS: ShedLockEodCoordinator
LULUS: RpoRtoComplianceCheck
LULUS: FeatureFlagRolloutGuard
```

Jika Anda ingin mencoba endpoint secara interaktif dengan `Invoke-RestMethod`, jalankan aplikasi terlebih dahulu dengan `.\kode\bank-cloud\mvnw.cmd -f .\kode\bank-cloud\pom.xml spring-boot:run`, lalu kirim request ke `http://localhost:8080/api/v1/cloud/flags/bifast-v2`.

## Konvensi & best practice production

Di lingkungan perbankan maupun sistem transaksi skala besar, disiplin operasional sama pentingnya dengan kerapian kode domain:

1. **Pisahkan deployment aplikasi dari perubahan destruktif database.** Semua migrasi Flyway wajib lolos review kompatibilitas ke belakang sebelum merge.
2. **Gunakan identitas ephemeral dan [least privilege](../../../05-lampiran/glosarium.md#least-privilege).** Beri tiap service `ServiceAccount` dan IAM role sendiri (EKS Pod Identity/IRSA) tanpa wildcard `*` pada Secrets Manager.
3. **Selaraskan timeout shutdown.** Pastikan `terminationGracePeriodSeconds` lebih besar dari `preStop` ditambah `spring.lifecycle.timeout-per-shutdown-phase`.
4. **Tetapkan [SLI dan SLO](../../../05-lampiran/glosarium.md#sli-slo) sebelum canary.** Pada capstone M4, targetnya 99,5% posting sukses dan p95 latency ≤ 300 ms per jendela 1 jam.
5. **Uji restore drill secara berkala.** Catat durasi restore, validasi neraca saldo (`Σ debit == Σ kredit`), dan waktu switching endpoint.
6. **Gunakan tag biaya Terraform** (`Environment`, `Owner`, `ManagedBy=terraform`) dan tetapkan sunset date untuk setiap feature flag agar kode tetap bersih.

> [!IMPORTANT]
> **Di production:** Latih restore drill PostgreSQL ke titik waktu tertentu (Point-in-Time Recovery) secara berkala dan simpan hasilnya di `docs/operations/`. Backup yang tidak pernah diuji restore-nya sama dengan tidak punya backup, karena kegagalan permission KMS, arsip WAL yang putus, atau skrip restore yang usang hanya akan ketahuan saat bencana sungguhan terjadi.

> [!CAUTION]
> **Keamanan:** Jangan pernah menaruh `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, private key RSA, atau password RDS ke repositori Git, file `values-eks.yaml`, maupun image Docker. Gunakan AWS Secrets Manager yang diakses melalui EKS Pod Identity atau IRSA, dan pastikan remote state Terraform dienkripsi serta dibatasi aksesnya.

## Kesalahan umum (anti-pattern)

### 1. Menjalankan `DROP COLUMN` atau `RENAME COLUMN` pada fase Expand

```sql
-- Pseudo-code migrasi Flyway (salah)
-- V12__split_customer_name.sql
ALTER TABLE customers ADD COLUMN first_name VARCHAR(100);
ALTER TABLE customers ADD COLUMN last_name VARCHAR(100);
ALTER TABLE customers DROP COLUMN full_name;
```

Akibatnya: Saat rolling update berjalan, Pod versi lama masih menjalankan `SELECT id, full_name FROM customers` atau `INSERT` ke kolom `full_name`. Begitu migrasi V12 diterapkan sebelum seluruh Pod lama berhenti, request nasabah langsung gagal dengan `PSQLException: ERROR: column "full_name" does not exist`.

```sql
-- Pseudo-code migrasi Flyway (benar)
-- Rilis 1 (Expand) — V12__add_split_customer_name.sql
ALTER TABLE customers ADD COLUMN first_name VARCHAR(100);
ALTER TABLE customers ADD COLUMN last_name VARCHAR(100);

-- (Setelah backfill selesai, seluruh Pod baru aktif, dan jendela rollback aman)
-- Rilis 2 (Contract) — V13__drop_legacy_full_name.sql
ALTER TABLE customers DROP COLUMN full_name;
```

### 2. Menggunakan lock in-memory untuk pekerjaan EOD di cluster multi-replika

```java
// File: kode/bank-cloud/src/main/java/com/example/belajar/cloud/CloudOpsController.java (salah jika disalin ke multi-Pod production)
private final Set<String> eodLocks = ConcurrentHashMap.newKeySet();

public Map<String, Object> acquireEodLock(String businessDate) {
    // Hanya mengunci di dalam satu proses JVM!
    boolean acquired = eodLocks.add(businessDate);
    return Map.of("businessDate", businessDate, "acquired", acquired);
}
```

Akibatnya: Di lab satu JVM seperti `CloudOpsController`, lock ini bekerja sesuai harapan. Namun jika kode tersebut langsung dipakai di Kubernetes dengan 2 replika `corebanking-app`, masing-masing Pod memiliki `ConcurrentHashMap` terpisah di memorinya sendiri. Kedua Pod menganggap dirinya berhasil memperoleh lock pukul 21:00 WIB, sehingga batch EOD tereksekusi dua kali bersamaan.

```java
// Pseudo-code, tidak untuk dijalankan: pola produksi dengan ShedLock / lock terdistribusi
@Scheduled(cron = "0 0 21 * * *", zone = "Asia/Jakarta")
@SchedulerLock(name = "corebanking_eod_job", lockAtMostFor = "PT2H", lockAtLeastFor = "PT5M")
public void runDailyEod() {
    // ShedLock menyimpan baris lock di PostgreSQL (JdbcTemplateLockProvider)
    // sehingga hanya 1 Pod di seluruh cluster yang dapat mengeksekusi blok ini.
    eodJobLauncher.launchForCurrentBusinessDate();
}
```

### 3. Mengaktifkan feature flag dengan default `true` saat key belum terdaftar

```java
// Pseudo-code (salah)
boolean enabled = flags.getOrDefault(key, true);
```

Akibatnya: Saat terjadi salah ketik nama flag di kode pemanggil (misalnya `"bifast-v20"` alih-alih `"bifast-v2"`) atau ketika konfigurasi flag gagal dimuat saat jaringan bermasalah, fitur yang belum siap otomatis menyala untuk 100% nasabah di semua cabang.

```java
// File: kode/bank-cloud/src/main/java/com/example/belajar/cloud/CloudOpsController.java (benar)
    @GetMapping("/flags/{key}")
    public Map<String, Object> getFlag(@PathVariable String key) {
        return Map.of("key", key, "enabled", flags.getOrDefault(key, false));
    }
```

### 4. Menyimpan static AWS credential di ConfigMap atau Deployment YAML

```yaml
# Pseudo-code manifest Kubernetes (salah)
env:
  - name: AWS_ACCESS_KEY_ID
    valueFrom:
      secretKeyRef:
        name: aws-static-creds
        key: access-key
  - name: AWS_SECRET_ACCESS_KEY
    valueFrom:
      secretKeyRef:
        name: aws-static-creds
        key: secret-key
```

Akibatnya: Credential jangka panjang sulit dirotasi tanpa me-restart seluruh Deployment, rawan tersebar ke lingkungan lain, dan memperbesar risiko kebocoran akses IAM ke seluruh resource akun AWS.

```yaml
# Pseudo-code manifest Kubernetes (benar — gunakan ServiceAccount terhubung EKS Pod Identity / IRSA)
spec:
  serviceAccountName: corebanking-app-sa
  containers:
    - name: corebanking-app
      image: ghcr.io/example/corebanking-app:1.4.2
      # AWS SDK otomatis mengambil token sementara melalui EKS Pod Identity Agent atau OIDC projected token.
```

### 5. Lupa menyelaraskan `terminationGracePeriodSeconds` dengan graceful shutdown Spring Boot

```yaml
# Pseudo-code manifest Kubernetes (salah)
spec:
  terminationGracePeriodSeconds: 10
  containers:
    - name: corebanking-app
      env:
        - name: SPRING_LIFECYCLE_TIMEOUT_PER_SHUTDOWN_PHASE
          value: "30s"
```

Akibatnya: Kubernetes hanya menunggu 10 detik setelah mengirim `SIGTERM`, lalu menembakkan `SIGKILL` yang langsung mematikan JVM di tengah proses penulisan jurnal transaksi. Konfigurasi timeout 30 detik di Spring Boot menjadi sia-sia.

```yaml
# Pseudo-code manifest Kubernetes (benar)
spec:
  terminationGracePeriodSeconds: 50
  containers:
    - name: corebanking-app
      lifecycle:
        preStop:
          exec:
            command: ["sh", "-c", "sleep 10"]
      env:
        - name: SPRING_LIFECYCLE_TIMEOUT_PER_SHUTDOWN_PHASE
          value: "30s"
```

> [!WARNING]
> **Jebakan:** Menjalankan `DROP COLUMN full_name` pada rilis yang sama saat kode baru masih berdampingan dengan Pod versi lama selama rolling update akan langsung menyebabkan `PSQLException` pada Pod versi lama. Demikian pula, mengira `ConcurrentHashMap` lokal cukup untuk mengunci job EOD di Kubernetes multi-replika akan menyebabkan double-processing pada jam tutup hari.

## Di dunia nyata

Di **Bank Kenari (PT Bank Kenari Nusantara)** yang mengoperasikan tiga cabang di zona waktu berbeda—Jakarta (`901`, `Asia/Jakarta`), Makassar (`902`, `Asia/Makassar`), dan Jayapura (`903`, `Asia/Jayapura`)—deployment dan operasi production tidak boleh bergantung pada jam lembur semata. Saat tim meluncurkan fitur `bifast-v2`, cabang Jakarta (`901`) dipilih sebagai cabang pilot melalui feature flag. Jika terjadi anomali respons dari simulator atau mitra pembayaran, tim operasi cukup mematikan flag tersebut dalam hitungan detik tanpa menyentuh transaksi cabang Makassar dan Jayapura yang sudah tutup hari lebih awal.

Di sisi regulasi perbankan Indonesia, arsitektur tidak selalu all-in public cloud. Mengacu pada tata kelola TI, risiko pihak ketiga, dan penempatan pusat data/DRC di bawah pengawasan OJK (`POJK Nomor 11/POJK.03/2022`), ledger inti bank umum lazim berjalan di Kubernetes on-prem (seperti Red Hat OpenShift), sementara AWS EKS, RDS PostgreSQL, MSK, dan Secrets Manager menjadi rujukan cloud terkelola bagi kanal digital, sandbox, maupun pembelajaran lintas vendor.

Saat broker Kafka terganggu, [outbox pattern](../../../05-lampiran/glosarium.md#outbox-pattern) memastikan transaksi setor/tarik/transfer intrabank tetap tercatat di PostgreSQL. Runbook memandu operator memantau pertumbuhan tabel `outbox_event`, menjaga ruang disk RDS, mengawasi replay Debezium CDC setelah Kafka pulih, dan memverifikasi kecocokan subledger tabungan terhadap GL `2-1000`.

## Latihan

Kerjakan empat latihan berikut secara mandiri, lalu uji dengan single-file launcher Java 25 (`java -ea <NamaFile>.java`):

1. **[Dasar]** Implementasikan `ExpandContractMigrationGuard.isSafeExpandSql(String sql)` untuk menolak `DROP COLUMN` dan `RENAME COLUMN` pada fase Expand (case-insensitive, multi-baris). (Pembanding: [solusi/latihan-1](solusi/latihan-1/README.md))
   - *Kriteria selesai:* `java -ea ExpandContractMigrationGuard.java` keluar kode `0` dan mencetak `LULUS: ExpandContractMigrationGuard`.
2. **[Menengah]** Implementasikan `ShedLockEodCoordinator.tryLockEod(String businessDate)` agar hanya satu pemanggil memperoleh lock `"eod:" + businessDate`. (Pembanding: [solusi/latihan-2](solusi/latihan-2/README.md))
   - *Kriteria selesai:* panggilan pertama `"2026-12-17"` mengembalikan `true`, kedua `false`, dan mencetak `LULUS: ShedLockEodCoordinator`.
3. **[Menengah]** Implementasikan `RpoRtoComplianceCheck.meetsDrTarget(int rpoMinutes, int rtoMinutes)` untuk target `RPO <= 15` dan `RTO <= 60`. (Pembanding: [solusi/latihan-3](solusi/latihan-3/README.md))
   - *Kriteria selesai:* kasus `(10, 45)` lulus, `(20, 45)` dan `(10, 90)` ditolak, serta mencetak `LULUS: RpoRtoComplianceCheck`.
4. **[Tantangan]** Implementasikan `FeatureFlagRolloutGuard.isEnabledForBranch(String branchCode)` secara fail-closed khusus cabang pilot Jakarta (`901`). (Pembanding: [solusi/latihan-4](solusi/latihan-4/README.md))
   - *Kriteria selesai:* `"901"` mengembalikan `true`, `"902"`/`"903"` mengembalikan `false`, dan mencetak `LULUS: FeatureFlagRolloutGuard`.

## Ringkasan

- Perbankan inti di Indonesia umumnya memakai Kubernetes on-prem (seperti OpenShift) sesuai regulasi OJK (`POJK 11/POJK.03/2022`), sementara AWS EKS/ECS, RDS PostgreSQL, MSK, dan Secrets Manager menjadi rujukan cloud terkelola.
- Terraform mendefinisikan infrastruktur secara deklaratif di Git dan wajib disertai disiplin `terraform destroy` pada lingkungan latihan berbiaya.
- Akses AWS Secrets Manager dari Pod EKS memakai identitas sementara via **EKS Pod Identity** atau **IRSA**, tanpa static `AWS_ACCESS_KEY_ID`.
- Zero-downtime deployment (rolling, blue-green, canary) membutuhkan graceful shutdown Spring Boot 4 (default aktif), `preStop` hook, dan `terminationGracePeriodSeconds` yang memadai.
- Migrasi [expand/contract](../../../05-lampiran/glosarium.md#expand-contract) mencegah `PSQLException` saat Pod lama dan baru berdampingan; `DROP COLUMN full_name` baru dijalankan setelah Pod lama berhenti.
- EOD multi-replika membutuhkan lock eksternal (ShedLock JDBC atau Kubernetes CronJob `concurrencyPolicy: Forbid`), dan feature flag memisahkan rilis kode dari aktivasi per cabang pilot (`901`).
- Target DR Bank Kenari adalah **RPO ≤ 15 menit** dan **RTO ≤ 60 menit**, dibuktikan dengan restore drill PITR serta runbook restore DB, EOD gagal, dan Kafka mati.

## Referensi resmi

- [Spring Boot Reference: Graceful Shutdown](https://docs.spring.io/spring-boot/reference/web/graceful-shutdown.html)
- [AWS Documentation: Amazon EKS Pod Identity](https://docs.aws.amazon.com/eks/latest/userguide/pod-identities.html)
- [AWS Documentation: IAM Roles for Service Accounts (IRSA)](https://docs.aws.amazon.com/eks/latest/userguide/iam-roles-for-service-accounts.html)
- [AWS Documentation: Restoring a DB instance to a specified time (RDS PITR)](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_PIT.html)
- [HashiCorp Terraform CLI: `destroy` Command](https://developer.hashicorp.com/terraform/cli/commands/destroy)
- [PostgreSQL Official Documentation: Continuous Archiving and Point-in-Time Recovery (PITR)](https://www.postgresql.org/docs/current/continuous-archiving.html)
- [ShedLock Official Repository (Distributed Lock for Scheduled Tasks)](https://github.com/lukas-krecan/ShedLock)
- [Otoritas Jasa Keuangan: POJK Nomor 11/POJK.03/2022 tentang Penyelenggaraan Teknologi Informasi oleh Bank Umum](https://www.ojk.go.id/id/regulasi/Pages/Penyelenggaraan-Teknologi-Informasi-oleh-Bank-Umum.aspx)

## Checkpoint capstone

Terapkan konsep modul ini ke [Capstone Mini Core Banking M4](../../capstone-core-banking/README.md):

- [ ] Seluruh pengujian simulasi offline modul ini lulus (`pwsh -NoProfile -File .\kode\uji.ps1` dan keempat solusi latihan Java).
- [ ] Strategi rolling update zero-downtime terverifikasi dengan beban k6 (20 request/detik, 0 request gagal) beserta graceful shutdown dan `terminationGracePeriodSeconds` yang sesuai.
- [ ] Satu migrasi skema nyata (seperti pemecahan `full_name` menjadi `first_name` dan `last_name`) dilakukan dengan pola expand/contract dua rilis dan terdokumentasi di runbook.
- [ ] Keputusan arsitektur batch EOD (Kubernetes CronJob vs `@Scheduled` + ShedLock JDBC) dicatat di ADR dan dibuktikan hanya berjalan satu kali per `businessDate` walau terdapat 2 replika Pod.
- [ ] *(Opsional, berbiaya)* Manifest Terraform untuk VPC, EKS, RDS PostgreSQL, MSK, dan Secrets Manager (dengan akses IAM via EKS Pod Identity atau IRSA) dilengkapi peringatan biaya dan perintah `terraform destroy` di README.
- [ ] Runbook operasi di `docs/operations/` mencakup prosedur restore PITR (verifikasi target RPO ≤ 15 menit dan RTO ≤ 60 menit), langkah saat EOD gagal di tengah jalan, serta langkah saat Kafka tidak tersedia.

---

← [45 · Kubernetes](../45-kubernetes/README.md) · [Bagian V](../README.md) · [Silabus](../../../SILABUS.md) · [47 · Integrasi Layanan Indonesia](../../bagian-6-integrasi/47-integrasi-layanan-indonesia/README.md) →
