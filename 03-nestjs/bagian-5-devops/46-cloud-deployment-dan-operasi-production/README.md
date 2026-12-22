# Modul 46 — Cloud Deployment & Operasi Production di NestJS

> **Track:** NestJS (TypeScript) · **Bagian V:** DevOps & operasi · **Level:** Lanjut · **Estimasi:** ±8 jam
>
> **Prasyarat:** [Modul 45 · Kubernetes](../45-kubernetes/README.md)

Di modul sebelumnya Anda mengemas aplikasi ke container, mengamankan supply chain lewat CI/CD, memasang OpenTelemetry, dan menguji orkestrasi di Kubernetes lokal. Kini kita membawa **AntreRapi** milik **PT Antre Rapi Nusantara** ke Google Cloud Platform (GCP): Cloud Run untuk API dan worker, Cloud SQL PostgreSQL, Memorystore Redis, messaging (NATS atau Pub/Sub), Secret Manager, serta Terraform.

Men-deploy versi pertama hanyalah awal. Tantangan sebenarnya muncul saat merilis perubahan skema database ketika pelanggan memesan slot, me-rollback revisi bermasalah dalam hitungan detik, atau merespons insiden kebocoran data dalam batas **3 × 24 jam** sesuai UU PDP. Modul ini membahas [zero-downtime deployment](../../../05-lampiran/glosarium.md#zero-downtime-deployment), migrasi [expand/contract](../../../05-lampiran/glosarium.md#expand-contract), [feature flag](../../../05-lampiran/glosarium.md#feature-flag), [secret management](../../../05-lampiran/glosarium.md#secret-management), backup/disaster recovery, serta simulasi operasi di proyek `antrerapi-cloud`.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Membedakan peran Cloud Run service, worker pool, Job, dan Cloud Run functions untuk API, consumer queue, migrasi, dan webhook.
2. Merancang Infrastructure as Code dengan Terraform sambil mengamankan risiko state plaintext.
3. Menerapkan [zero-downtime deployment](../../../05-lampiran/glosarium.md#zero-downtime-deployment) (rolling update, blue-green, canary) dan [rollback](../../../05-lampiran/glosarium.md#rollback) revisi immutable.
4. Memvalidasi migrasi [expand/contract](../../../05-lampiran/glosarium.md#expand-contract) agar skema PostgreSQL tetap kompatibel dengan revisi lama.
5. Mengonfigurasi [feature flag](../../../05-lampiran/glosarium.md#feature-flag) per tenant, masking kredensial `BR-40`, dan [graceful shutdown](../../../05-lampiran/glosarium.md#graceful-shutdown) NestJS.
6. Menetapkan target PITR, RPO, RTO, serta runbook insiden `BR-38`.

## Konsep

### Masalah yang diselesaikan

Tim kecil **AntreRapi (PT Antre Rapi Nusantara)** perlu menjaga biaya cloud tetap rendah saat jumlah tenant masih puluhan, tetapi siap menahan lonjakan booking akhir pekan. Mengelola cluster Kubernetes penuh di cloud sering menyedot waktu operasional sebelum skala bisnis membenarkannya.

Di cloud terkelola, ada empat masalah produksi yang menuntut desain sadar:

1. **Karakter workload berbeda:** API bersifat request-driven, sedangkan `worker` BullMQ, `notification-service`, dan `billing-service` bersifat pull-based kontinu. Menempatkan consumer di service HTTP yang scale-to-zero membuat job macet saat trafik sepi.
2. **Transisi skema database:** saat `rev-002` menggantikan `rev-001`, keduanya berjalan bersamaan. Perintah `DROP COLUMN` atau `RENAME COLUMN` langsung menjatuhkan request milik `rev-001`.
3. **Blast radius dan secret tenant:** merilis fitur ke seluruh tenant sekaligus memperbesar risiko gangguan global. Selain itu, kredensial gateway tenant (`BR-40`) tidak boleh bocor lewat API, log, maupun state Terraform.
4. **Kesiapan insiden:** tanpa rollback cepat, Point-in-Time Recovery (PITR) teruji, dan runbook (`BR-38`), gangguan kecil berubah menjadi downtime panjang dan risiko pelanggaran UU PDP.

### Arsitektur GCP: Cloud Run service, worker pool, Cloud SQL, Memorystore, dan Pub/Sub

Cloud Run menjalankan image container dari [Modul 42](../42-containerization-dan-local-development/README.md) tanpa pengelolaan VM. Primitif GCP dipisah sesuai karakter beban kerja agar biaya hemat dan isolasi kegagalan jelas.

```mermaid
flowchart LR
    USR["Pengguna / Widget"] --> CRS["Cloud Run Service (api)"]
    GW["Payment / WA Webhook"] --> CRF["Cloud Run Functions (opsional)"]
    CRF --> PS["Pub/Sub / NATS"]
    CRS --> SQL["Cloud SQL PostgreSQL"]
    CRS --> MEM["Memorystore Redis"]
    CRS --> PS
    JOB["Cloud Run Job (migrate deploy)"] -. "Pre-rollout" .-> SQL
    PS --> WP["Cloud Run Worker Pool"]
    WP --> MEM
    WP --> SQL
    SM["Secret Manager (BR-40)"] -. "Inject secret" .-> CRS
    SM -. "Inject secret" .-> WP
```

| Komponen AntreRapi | Primitif GCP | Karakter & catatan rilis |
|---|---|---|
| `api` (REST, GraphQL, Socket.IO) | **Cloud Run service** | Request-driven, listen di `$PORT`. Pakai traffic splitting, session affinity, dan `min_instances = 1` di demo production |
| `worker`, `notification-service`, `billing-service` | **Cloud Run worker pool** | Pull-based kontinu tanpa URL publik. Memakai **instance splitting**, bukan traffic splitting |
| Migrasi database (`prisma migrate deploy`) | **Cloud Run Job** | Tugas satu kali (exit `0`). Wajib sukses **sebelum** revisi baru menerima trafik |
| Webhook gateway (opsional) | **Cloud Run functions** | Scale-to-zero untuk lonjakan HTTP ringan; verifikasi signature lalu teruskan ke queue |
| Database utama | **Cloud SQL PostgreSQL** | Automated backup + PITR; mendukung `btree_gist` (`BR-10`) dan `pgvector` (M5) |
| Cache, rate limit, BullMQ | **Memorystore Redis** | Via VPC privat; pilih tier **Standard** untuk high availability lintas zona |
| Event bus antar-service | **Pub/Sub** atau **NATS** | Pub/Sub fully managed (at-least-once); NATS menjaga paritas lokal tetapi butuh VM/GKE kecil |

Untuk Socket.IO di **Cloud Run service**, koneksi WebSocket tetap tunduk pada request timeout (default 5 menit, dapat dinaikkan hingga 60 menit) dan pergantian instance saat autoscaling. **Session affinity** hanya bersifat *best-effort* berbasis cookie (TTL 30 hari): Cloud Run mencoba mengarahkan ulang client yang reconnect ke instance lama bila masih tersedia, tetapi akan memindahkannya jika instance penuh atau sudah dimatikan. Karena itu, aplikasi harus [stateless](../../../05-lampiran/glosarium.md#stateless): aktifkan Redis adapter di Memorystore untuk broadcast room `tenant:{tenantId}` dan siapkan reconnect dengan backoff di client.

Selain pemilihan primitif, ada dua keputusan teknis penting saat menjalankan runtime Node.js/NestJS di Cloud Run:

- **Alokasi CPU dan concurrency:** secara default, Cloud Run service hanya mengalokasikan CPU selama ada HTTP request aktif (*CPU throttling*), dan menetapkan concurrency request paralel per instance. Karena event loop Node.js bersifat single-threaded, operasi I/O-bound (Prisma, Redis, HTTP eksternal) dapat berbagi concurrency tinggi dengan nyaman, tetapi operasi CPU-bound seperti hashing password Argon2id atau generasi PDF laporan berisiko menunda request lain di instance yang sama. Uji nilai concurrency dengan load test k6 (Modul 41) sebelum menaikkannya di production.
- **Konektivitas privat ke Cloud SQL dan Memorystore:** jangan membuka port PostgreSQL (`5432`) atau Redis (`6379`) ke internet publik. Memorystore selalu diakses melalui jaringan VPC privat (menggunakan Serverless VPC Access atau Direct VPC Egress), sedangkan Cloud SQL diakses lewat private IP atau Cloud SQL Auth Proxy yang menangani enkripsi TLS dan otentikasi IAM secara otomatis tanpa manajemen sertifikat manual.

Pemilihan **Pub/Sub** vs **NATS** adalah trade-off operasional yang harus dicatat di ADR M4: Pub/Sub menghapus tugas patching broker serta otomatis melakukan scaling dari nol hingga jutaan pesan per detik, tetapi mengharuskan custom transporter NestJS dan emulator lokal di CI. Sebaliknya, menjalankan NATS sendiri pada VM atau GKE kecil mempertahankan paritas penuh dengan kode transport M3 dan test lokal, namun menambah beban operasional patching OS, backup/monitoring, dan ketersediaan broker.

### Serverless untuk webhook dan implikasi cold start

Webhook payment gateway dan WhatsApp datang tidak merata—sepi malam hari, melonjak ratusan request saat promo. Target NFR AntreRapi mewajibkan respons ≤ 2 detik agar pengirim tidak mengulangi pengiriman.

**Cloud Run functions** (sebelumnya Google Cloud Functions) dibangun di atas fondasi Cloud Run dan cocok sebagai penerima webhook tipis. Alurnya hanya mengerjakan tiga langkah cepat: membaca raw body lalu memverifikasi signature kriptografi (SHA-512 Midtrans, `x-callback-token` Xendit, atau HMAC-SHA256 WhatsApp), menolak payload tidak valid dengan `401 Unauthorized` tanpa menyentuh database, lalu menerbitkan event terverifikasi ke Pub/Sub dan segera membalas `200 OK`.

Karena Pub/Sub menjamin pengiriman *at-least-once*, consumer di Cloud Run worker pool wajib bersifat [idempotent](../../../05-lampiran/glosarium.md#idempotency) (menggunakan tabel `WebhookInbox` atau unique constraint `eventId`). Jika signature palsu menyerbu endpoint saat serangan DDoS atau salah konfigurasi vendor, database transaksional Cloud SQL tetap terlindungi karena fungsi webhook tidak membuka koneksi database sama sekali.

Risiko utamanya adalah **[cold start](../../../05-lampiran/glosarium.md#cold-start)**: jeda menyalakan container baru dari nol ketika trafic baru muncul setelah periode idle. Pada Node.js/NestJS, durasi cold start membengkak bila ukuran image besar atau handler meng-import seluruh `AppModule` beserta Prisma, MongoDB, dan BullMQ. Bandingkan dua pendekatan berikut:

- **Cloud Run functions terpisah:** isolasi blast radius paling baik dan bundle sangat tipis (hanya validator signature + publisher Pub/Sub), tetapi menambah satu artefak deployment dan konfigurasi jaringan VPC terpisah.
- **Endpoint webhook di dalam Cloud Run service `api`:** memakai ulang infrastruktur dan dependency yang sudah hangat (`min_instances = 1`), tetapi lonjakan webhook yang berat dapat berebut event loop dengan trafik booking pelanggan jika tidak dibatasi rate limit dan diproses cepat ke queue.

Apa pun pilihannya, ukur latensi p99 saat instance dingin maupun hangat agar target respons webhook ≤ 2 detik selalu terpenuhi.

### Terraform sebagai Infrastructure as Code dan risiko state

Mengklik resource manual di console cloud memicu *configuration drift* antar-lingkungan dan menghilangkan jejak review. **Terraform** menyatakan infrastruktur secara deklaratif di file `.tf`: perubahan ditinjau lewat `terraform plan` sebelum diterapkan lewat `terraform apply`.

Risiko keamanan terbesar Terraform ada pada **state (`terraform.tfstate`)**: file state dan plan menyimpan nilai sensitif secara plaintext. Memberi `sensitive = true` pada `variable` atau `output` **hanya** menyembunyikan nilai dari log CLI—isinya tetap plaintext di JSON state.

Terapkan lima pagar pengaman Terraform di production:

- **Gunakan remote backend terenkripsi dengan state locking** (misalnya bucket Cloud Storage privat dengan object versioning, enkripsi, dan IAM ketat). Remote backend mengunci state selama proses `apply` sehingga dua pipeline CI yang berjalan bersamaan tidak menimpa state satu sama lain dan merusak pemetaan resource.
- **Pisahkan state per lingkungan:** letakkan state `staging` dan `production` di prefix/bucket terpisah (atau folder root module terpisah), bukan sekadar satu file state besar. Kesalahan `terraform destroy` atau perubahan IAM di staging tidak boleh pernah menyentuh resource Cloud SQL production.
- **Autentikasi tanpa key statis:** pakai Workload Identity Federation (OIDC GitHub Actions) daripada menyimpan JSON service account key berumur panjang di secret repository.
- **Pisahkan nilai secret dari state:** buat wadah `google_secret_manager_secret` dan IAM binding lewat Terraform, lalu kelola nilai secret di luar state (lewat CLI operator, rotasi KMS, atau ephemeral resource pada versi Terraform modern).
- **Pin versi provider dan deteksi drift:** kunci constraint versi provider Google Cloud agar `terraform plan` deterministik, lalu jadwalkan pengecekan `terraform plan -detailed-exitcode` secara berkala di CI untuk menangkap perubahan manual (*drift*) yang dilakukan langsung dari GCP Console.

```hcl
# Ilustrasi produksi (di luar project simulasi ./kode/)
resource "google_cloud_run_v2_service" "api" {
  name     = "antrerapi-api"
  location = "asia-southeast2"

  template {
    service_account = google_service_account.api_runtime.email
    scaling {
      min_instance_count = 1
      max_instance_count = 10
    }
    session_affinity = true
    containers {
      image = var.api_image_digest # pin digest @sha256:...
      env {
        name = "DATABASE_URL"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.db_url.secret_id
            version = "1" # pin versi spesifik untuk env var
          }
        }
      }
    }
  }
}
```

Region `asia-southeast2` (Jakarta) menekan latensi bagi UMKM Indonesia. Versi secret di-pin (`"1"`) karena env var hanya di-resolve saat container startup; memakai `latest` membuat instance lama dan baru memakai kredensial berbeda tanpa jejak revisi.

### Zero-downtime deployment: rolling update, blue-green, canary, dan rollback revisi

Menghentikan versi lama sebelum menyalakan versi baru memutus transaksi DP. **[Zero-downtime deployment](../../../05-lampiran/glosarium.md#zero-downtime-deployment)** menjaga layanan tetap aktif selama transisi:

| Strategi | Cara kerja | Kelebihan | Trade-off |
|---|---|---|---|
| **[Rolling update](../../../05-lampiran/glosarium.md#rolling-update)** | Mengganti instance satu per satu | Hemat kapasitas; bawaan Kubernetes | Kontrol persentase trafik kasar |
| **[Blue-green](../../../05-lampiran/glosarium.md#blue-green-deployment)** | Siapkan revisi baru penuh, lalu alihkan 100% trafik | Rollback instan; mudah smoke test | Bug di beban penuh langsung mengenai 100% trafik |
| **[Canary release](../../../05-lampiran/glosarium.md#canary-release)** | Kirim trafik kecil (5%–10%) dulu, pantau SLO, lalu naikkan | Blast radius minimal | Butuh observability per revisi dan skema kompatibel |

Setiap deploy Cloud Run service menghasilkan **revisi immutable** (`antrerapi-api-0001`, `0002`). Deploy revisi baru dengan `--no-traffic --tag=staging` untuk smoke test, geser trafik secara canary (`90/10`), dan alihkan 100% kembali ke `0001` jika alert error 5xx menyala.

```mermaid
stateDiagram-v2
    [*] --> Rev1_100: rev-0001 stabil (100%)
    Rev1_100 --> Canary: Deploy rev-0002 (--no-traffic) lalu split 90/10
    Canary --> Rev2_100: SLO sehat (promosi 100%)
    Canary --> Rollback: Error 5xx naik
    Rollback --> Rev1_100: Alihkan 100% ke rev-0001
    Rev2_100 --> Rollback: Regresi tertunda
```

Pada **worker pool**, perpindahan revisi memakai **instance splitting** (persentase jumlah instance antar revisi, bukan traffic splitting HTTP). Transisi tidak seinstan HTTP traffic switch karena task BullMQ atau pesan NATS yang sedang diproses oleh instance lama diberi kesempatan selesai secara graceful sebelum instance tersebut dihentikan.

Berikut ilustrasi perintah operasional `gcloud` untuk alur canary, rollback service, dan rollback worker pool (dijalankan oleh pipeline CI/CD atau operator pada GCP live, bukan di lab offline `./kode/`):

```powershell
# Ilustrasi produksi (di luar project simulasi ./kode/)
# 1. Deploy revisi baru tanpa trafik publik, beri tag URL pengujian
gcloud run deploy antrerapi-api --image $IMAGE_DIGEST --no-traffic --tag staging --region asia-southeast2

# 2. Geser 10% trafik ke revisi baru (canary)
gcloud run services update-traffic antrerapi-api --to-revisions antrerapi-api-0001=90,antrerapi-api-0002=10 --region asia-southeast2

# 3. Rollback instan 100% ke revisi stabil bila alert burn rate error 5xx berbunyi
gcloud run services update-traffic antrerapi-api --to-revisions antrerapi-api-0001=100 --region asia-southeast2

# 4. Rollback Cloud Run worker pool dengan instance splitting
gcloud run worker-pools update-instance-split antrerapi-worker --to-revisions antrerapi-worker-0001=100 --region asia-southeast2
```

Saat mengevaluasi canary, perhatikan interaksi antara **session affinity** dan persentase trafik: client yang sudah membawa cookie affinity ke revisi lama bisa tetap menempel di `antrerapi-api-0001` selama instance tersebut tersedia, sehingga trafik canary 10% mungkin baru terlihat signifikan dari client baru. Pantau jumlah request per `K_REVISION` di metrik sebelum menyimpulkan bahwa revisi baru sudah bebas bug.

### Migrasi database expand/contract dan operasi DDL aman di PostgreSQL

**Rollback kode tidak membatalkan migrasi database.** Karena revisi lama dan baru berbagi PostgreSQL yang sama saat rilis, pola **[expand/contract](../../../05-lampiran/glosarium.md#expand-contract)** memecah perubahan destruktif menjadi tiga fase yang menjaga [backward compatibility](../../../05-lampiran/glosarium.md#backward-compatibility):

1. **Expand:** jalankan Cloud Run Job (`prisma migrate deploy`) untuk menambah kolom nullable atau ber-default aman (`ADD COLUMN display_name TEXT NULL`). Revisi lama mengabaikannya.
2. **Migrate:** rilis kode baru dengan dual-write/fallback baca, lalu backfill data dalam batch kecil agar I/O dan WAL tidak melonjak.
3. **Contract:** setelah revisi lama tidak lagi berjalan dan jendela rollback tertutup, baru jalankan `DROP COLUMN legacy_name` di rilis terpisah.

Kendalikan juga table [lock](../../../05-lampiran/glosarium.md#lock) PostgreSQL saat DDL dijalankan di tabel produksi yang ramai:

- Pakai `CREATE INDEX CONCURRENTLY` pada tabel besar agar tidak memblokir `INSERT`/`UPDATE`/`DELETE`. Ingat dua aturan resmi PostgreSQL: **tidak boleh** berada di dalam blok transaksi (`BEGIN ... COMMIT`), dan bila gagal ia meninggalkan index `INVALID` yang wajib di-`DROP` sebelum dibuat ulang.
- Pecah `CHECK`/`FOREIGN KEY` besar menjadi `ADD CONSTRAINT ... NOT VALID` diikuti `VALIDATE CONSTRAINT ...` agar lock eksklusif hanya berlangsung sesaat pada metadata tabel, bukan selama pemindaian penuh jutaan baris.
- **Pasang `lock_timeout` dan `statement_timeout` pada sesi migrasi:** sebuah perintah `ALTER TABLE` yang tampak instan sekalipun membutuhkan lock `ACCESS EXCLUSIVE` sesaat. Jika tepat sebelumnya ada query analitik panjang yang masih berjalan, `ALTER TABLE` akan menunggu di antrean lock—dan semua query `SELECT`/`INSERT` baru yang datang sesudahnya ikut mengantre di belakang `ALTER TABLE` (*lock queue pileup*), melumpuhkan API seketika. Dengan `SET lock_timeout = '5s';`, migrasi gagal cepat secara aman agar Anda bisa menyelidiki query penghambat lalu mencoba ulang.
- Prisma Migrate memakai [advisory lock](../../../05-lampiran/glosarium.md#advisory-lock) (timeout default 10 detik) untuk mencegah tabrakan migrasi ganda; tetap jalankan migrasi sebagai satu Cloud Run Job tunggal.
- **Menangani hotfix darurat dan schema drift:** jika dalam insiden kritis DBA terpaksa menambahkan index langsung ke Cloud SQL production, selaraskan kembali `schema.prisma` dan riwayat migrasi dengan membuat file migrasi lokal lalu menandainya sudah diterapkan di production lewat `prisma migrate resolve --applied <nama_migrasi>` agar `prisma migrate deploy` berikutnya tidak gagal.

```sql
-- Ilustrasi produksi (di luar project simulasi ./kode/)
ALTER TABLE bookings ADD COLUMN display_name TEXT NULL;

CREATE INDEX CONCURRENTLY idx_bookings_tenant_display_name
  ON bookings (tenant_id, display_name);
```

### Feature flags per tenant dan kill switch operasional

**[Feature flag](../../../05-lampiran/glosarium.md#feature-flag)** memisahkan *deployment* dari *release*. Di AntreRapi, flag per `tenantSlug` memungkinkan uji coba fitur baru (seperti bot WhatsApp atau aturan DP khusus) pada tenant pilot sambil menjaga fallback default global `false`. Saat layanan pihak ketiga bermasalah, operator cukup mematikan flag sebagai **kill switch** tanpa menunggu build ulang image atau rollback revisi container.

Pilih media penyimpanan flag sesuai skala arsitektur:

- **`Map` di memori (seperti simulasi `./kode/`):** hanya berlaku untuk satu proses dan hilang saat restart. Cocok untuk unit test dan lab lokal, bukan multi-instance Cloud Run.
- **PostgreSQL + cache Redis (TTL pendek 30–60 detik):** praktis untuk SaaS tahap awal karena tanpa biaya vendor tambahan dan konsisten antar instance setelah TTL berakhir atau invalidasi pub/sub Redis.
- **Platform flag terkelola (OpenFeature / LaunchDarkly / Unleash):** relevan ketika tim produk membutuhkan audit perubahan flag, persentase rollout otomatis, dan UI non-engineering.

Selalu tentukan nilai default *fail-safe* (`false` untuk fitur eksperimental berisiko) bila cache flag gagal dibaca agar gangguan store flag tidak mematikan seluruh alur booking. Waspadai juga *flag debt*: setiap flag menambah cabang `if/else` yang harus diuji di test otomatis. Beri tanggal kedaluwarsa dan bersihkan kode flag setelah fitur stabil 100% selama beberapa minggu.

### Secret management, envelope encryption (BR-40), dan backup/disaster recovery (PITR, RPO, RTO)

AntreRapi memisahkan dua lapis rahasia agar manajemen kuota, audit, dan rotasi tetap bersih:

- **Secret platform** (password DB, master key, JWT secret): simpan di **Secret Manager** dengan IAM *least privilege* (`roles/secretmanager.secretAccessor`). Pin versi eksplisit untuk env var (karena env var hanya dibaca saat startup); mount secret sebagai volume file bila Anda membutuhkan pembacaan ulang dinamis saat rotasi tanpa restart instance.
- **Secret tenant (`BR-40`)** (kunci Midtrans/Xendit tiap UMKM): menyimpan ribuan secret tenant sebagai entri terpisah di Secret Manager tidak efisien dan mudah membentur batas operasional. Gunakan **envelope encryption** dengan hierarki dua tingkat: setiap tenant memiliki Data Encryption Key (DEK) unik yang mengenkripsi kredensial gateway memakai [authenticated encryption](../../../05-lampiran/glosarium.md#authenticated-encryption) (misalnya AES-256-GCM dengan IV acak unik yang **tidak pernah** dipakai ulang untuk key yang sama, beserta auth tag untuk mendeteksi manipulasi ciphertext), lalu DEK tersebut dibungkus oleh Key Encryption Key (KEK / master key) yang disimpan di Cloud KMS atau Secret Manager. Saat merotasi KEK, Anda cukup mendekripsi dan membungkus ulang DEK tanpa menyentuh ciphertext data gateway tenant. Di batas API, kredensial asli **tidak pernah** dikembalikan—hanya 4 karakter terakhir (`*************4321`).

Untuk **disaster recovery**, capstone M4 menetapkan **RPO ≤ 15 menit** (batas maksimal kehilangan data) dan **RTO ≤ 4 jam** (batas maksimal waktu pemulihan layanan):

- Cloud SQL mengaktifkan automated backup harian ditambah **PITR** berbasis pengarsipan Write-Ahead Log (WAL) ke Cloud Storage sehingga database dapat dipulihkan hingga ke detik tertentu.
- PITR Cloud SQL **selalu membuat instance clone baru** (tidak menimpa instance live secara *in-place*). Selain itu, read replica tidak ikut tersalin otomatis dan IP instance baru akan berbeda. Karena itu, prosedur pemulihan di runbook wajib mencakup: membuat clone pada timestamp sebelum insiden, memvalidasi jumlah baris tabel kritis (`booking`, `deposit_payment`, `audit_entry`), memperbarui `DATABASE_URL` di Secret Manager, melakukan rollout ulang Cloud Run service/worker agar semua koneksi mengarah ke instance baru, membuat ulang read replica bila ada, serta memverifikasi `/health/ready`.

> [!NOTE]
> Backup yang belum pernah diuji restore bukan backup. Latih restore PITR ke clone staging minimal sekali dan catat durasi aktualnya di runbook.

## Praktik

> [!NOTE]
> **Simulasi offline di `./kode/`:** Proyek [`kode/antrerapi-cloud`](kode/README.md) adalah lab simulasi offline berbasis NestJS 12, TypeScript 7, dan Vitest 5. Validator SQL regex, pointer rollback di memori, `Map` feature flag, dan masking `BR-40` dijalankan lokal tanpa koneksi ke GCP, Docker Engine, Cloud SQL, Secret Manager, atau Terraform state. Pada capstone M4, pola ini dipetakan ke infrastruktur live (Cloud Run Jobs, Terraform, KMS, serta GitHub Actions OIDC/Cosign/SBOM).

### Langkah 1 · Konfigurasi proyek dan graceful shutdown

Dependency di-pin eksak pada `kode/antrerapi-cloud/package.json`:

```json
{
  "name": "antrerapi-cloud",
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

File `src/main.ts` mengaktifkan shutdown hooks dan membaca `PORT` dari Cloud Run:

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

Secara default, NestJS tidak mendengarkan `SIGTERM`/`SIGINT`. Memanggil `app.enableShutdownHooks()` memastikan lifecycle hook `onModuleDestroy()` dan `onApplicationShutdown()` berjalan saat Cloud Run menghentikan instance. Modul akar `src/app.module.ts` mendaftarkan controller dan service:

```typescript
// File: src/app.module.ts
import { Module } from '@nestjs/common';
import { CloudOpsController } from './cloud-ops.controller.js';
import { CloudOpsService } from './cloud-ops.service.js';

@Module({
  controllers: [CloudOpsController],
  providers: [CloudOpsService],
})
export class AppModule {}
```

### Langkah 2 · Logika operasi production di CloudOpsService

Empat guard utama diimplementasikan pada `src/cloud-ops.service.ts`:

```typescript
// File: src/cloud-ops.service.ts
import { Injectable } from '@nestjs/common';

@Injectable()
export class CloudOpsService {
  private activeRevision = 'antrerapi-api-0002';
  private previousRevision = 'antrerapi-api-0001';
  private readonly tenantFlags = new Map<string, Set<string>>();

  validateExpandContractSql(sql: string): { safe: boolean; reason?: string } {
    if (/\b(DROP\s+COLUMN|RENAME\s+COLUMN)\b/i.test(sql)) {
      return {
        safe: false,
        reason: 'Migrasi destruktif (DROP/RENAME COLUMN) dilarang sebelum fase Contract terpisah',
      };
    }
    return { safe: true };
  }

  rollbackRevision(): { activeRevision: string; rolledBackFrom: string } {
    const failed = this.activeRevision;
    this.activeRevision = this.previousRevision;
    return { activeRevision: this.activeRevision, rolledBackFrom: failed };
  }

  setFeatureFlag(tenantSlug: string, flag: string, enabled: boolean) {
    const flags = this.tenantFlags.get(tenantSlug) ?? new Set<string>();
    if (enabled) flags.add(flag);
    else flags.delete(flag);
    this.tenantFlags.set(tenantSlug, flags);
    return { tenantSlug, flag, enabled };
  }

  isFlagEnabled(tenantSlug: string, flag: string): boolean {
    return this.tenantFlags.get(tenantSlug)?.has(flag) ?? false;
  }

  maskGatewaySecret(rawSecret: string): string {
    if (rawSecret.length <= 4) return '****';
    return '*'.repeat(rawSecret.length - 4) + rawSecret.slice(-4);
  }
}
```

- **`validateExpandContractSql`:** menolak `DROP COLUMN` dan `RENAME COLUMN`. Di CI nyata, lengkapi dengan parser AST SQL PostgreSQL untuk memeriksa `ALTER COLUMN ... TYPE` serta `CREATE INDEX` tanpa `CONCURRENTLY`.
- **`rollbackRevision`:** simulasi perpindahan pointer revisi. Di production, operasi ini dijalankan lewat Cloud Run traffic splitting (`gcloud run services update-traffic`).
- **`setFeatureFlag` / `isFlagEnabled`:** isolasi flag per `tenantSlug`. Di multi-instance production, simpan di PostgreSQL/Redis agar konsisten lintas replica.
- **`maskGatewaySecret`:** menerapkan `BR-40`; input ≤ 4 karakter dikembalikan `'****'` penuh agar tidak membocorkan karakter asli.

### Langkah 3 · Endpoint HTTP di CloudOpsController

```typescript
// File: src/cloud-ops.controller.ts
import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { CloudOpsService } from './cloud-ops.service.js';

@Controller('v1/cloud')
export class CloudOpsController {
  constructor(private readonly cloud: CloudOpsService) {}

  @Post('migrations/validate')
  validateMigration(@Body() body: { sql: string }) {
    return this.cloud.validateExpandContractSql(body.sql);
  }

  @Post('rollback')
  rollback() {
    return this.cloud.rollbackRevision();
  }

  @Post('flags')
  setFlag(@Body() body: { tenantSlug: string; flag: string; enabled: boolean }) {
    return this.cloud.setFeatureFlag(body.tenantSlug, body.flag, body.enabled);
  }

  @Get('flags/:tenantSlug/:flag')
  getFlag(@Param('tenantSlug') tenantSlug: string, @Param('flag') flag: string) {
    return { tenantSlug, flag, enabled: this.cloud.isFlagEnabled(tenantSlug, flag) };
  }

  @Get('secrets/mask')
  mask(@Query('value') value = '') {
    return { masked: this.cloud.maskGatewaySecret(value) };
  }
}
```

Pada production, endpoint operasional wajib dilindungi autentikasi platform admin, audit trail (`AuditEntry`), dan validasi Zod—dan secret asli tidak boleh dikirim melalui query string URL.

### Langkah 4 · Test integrasi dengan Vitest dan Supertest

```typescript
// File: test/cloud-ops.spec.ts
import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import { AppModule } from '../src/app.module.js';

describe('Modul 46 · Cloud Ops, Expand/Contract, Rollback & BR-40', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('memvalidasi migrasi expand/contract, rollback Cloud Run, feature flag, dan masking BR-40', async () => {
    const safeSql = await request(app.getHttpServer())
      .post('/v1/cloud/migrations/validate')
      .send({ sql: 'ALTER TABLE bookings ADD COLUMN display_name TEXT NULL;' })
      .expect(201);
    expect(safeSql.body.safe).toBe(true);

    const dropSql = await request(app.getHttpServer())
      .post('/v1/cloud/migrations/validate')
      .send({ sql: 'ALTER TABLE bookings DROP COLUMN legacy_name;' })
      .expect(201);
    expect(dropSql.body.safe).toBe(false);

    const rb = await request(app.getHttpServer()).post('/v1/cloud/rollback').expect(201);
    expect(rb.body.activeRevision).toBe('antrerapi-api-0001');

    await request(app.getHttpServer())
      .post('/v1/cloud/flags')
      .send({ tenantSlug: 'salon-cantik', flag: 'whatsapp-bot', enabled: true })
      .expect(201);

    const flag = await request(app.getHttpServer()).get('/v1/cloud/flags/salon-cantik/whatsapp-bot').expect(200);
    expect(flag.body.enabled).toBe(true);

    const masked = await request(app.getHttpServer()).get('/v1/cloud/secrets/mask?value=sk_live_987654321').expect(200);
    expect(masked.body.masked).toBe('*************4321');
  });
});
```

### Menjalankan dan menguji

Dari folder `03-nestjs/bagian-5-devops/46-cloud-deployment-dan-operasi-production/`, jalankan [`kode/uji.ps1`](kode/uji.ps1):

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Hasil yang diharapkan:

```text
> antrerapi-cloud@0.1.0 build
> tsc -p tsconfig.build.json

> antrerapi-cloud@0.1.0 typecheck
> tsc --noEmit

> antrerapi-cloud@0.1.0 test
> vitest run

 ✓ test/cloud-ops.spec.ts (1 test)
   ✓ Modul 46 · Cloud Ops, Expand/Contract, Rollback & BR-40 (1)
     ✓ memvalidasi migrasi expand/contract, rollback Cloud Run, feature flag, dan masking BR-40

 Test Files  1 passed (1)
      Tests  1 passed (1)

LULUS antrerapi-cloud
```

## Konvensi & best practice production

> [!IMPORTANT]
> **Di production:** Jalankan `prisma migrate deploy` sebagai Cloud Run Job terpisah sebelum mengalihkan trafik ke revisi baru, dan verifikasi setiap skrip migrasi aman terhadap kode versi sebelumnya yang masih melayani trafik. Jangan menjalankan migrasi otomatis saat `bootstrap()` container `api` karena autoscaling akan memicu perebutan advisory lock dan memperlambat cold start.

Lima praktik operasi tambahan:

1. **Pin image dengan digest SHA-256**, bukan `:latest`, agar rollback selalu deterministik dan terverifikasi Cosign (Modul 43).
2. **Sediakan tiga runbook tertulis** di `docs/runbook/`:

   | Runbook | Isi minimum |
   |---|---|
   | **Restore Cloud SQL (PITR)** | Perintah `gcloud sql instances clone`, cek integritas data, update `DATABASE_URL`, smoke test, dan catatan waktu RTO ≤ 4 jam |
   | **Rotasi secret & master key** | Dual-versioning Secret Manager (tambah versi → rollout → verifikasi → disable versi lama) dan re-enkripsi DEK (`BR-40`) |
   | **Insiden data (`BR-38`)** | Isolasi akses, kumpulkan bukti `trace_id`/`AuditEntry`, dan template notifikasi ke tenant terdampak dalam batas **3 × 24 jam** UU PDP |

3. **Fail fast dengan validasi Zod:** bila secret IAM hilang saat startup, container wajib crash sehingga Cloud Run membatalkan pengalihan trafik.
4. **Sertakan `K_REVISION` di log dan trace:** mempercepat pemilahan apakah lonjakan error berasal dari revisi baru atau database bersama.
5. **Hitung budget koneksi database:** pastikan `(max_instances × pool_size) + koneksi_worker < max_connections` Cloud SQL melalui pooling yang ketat.

## Kesalahan umum (anti-pattern)

### 1. Migrasi destruktif satu rilis

```sql
-- Ilustrasi produksi (salah)
ALTER TABLE bookings DROP COLUMN legacy_name;
```

Akibatnya: saat `rev-0002` sedang canary atau `rev-0001` masih menguras request aktif, query lama gagal dengan error PostgreSQL `42703` (HTTP 500) dan data kolom hilang permanen sehingga rollback tidak membantu.

```sql
-- Ilustrasi produksi (benar): Expand aditif dulu
ALTER TABLE bookings ADD COLUMN display_name TEXT NULL;
```

### 2. Menaruh consumer BullMQ/NATS di Cloud Run service scale-to-zero

```hcl
# Ilustrasi produksi (salah)
resource "google_cloud_run_v2_service" "worker" {
  name = "antrerapi-worker"
  template { scaling { min_instance_count = 0 } }
}
```

Akibatnya: tanpa trafik HTTP, instance tidur atau CPU dicabut. Job hold DP (`BR-11`) dan pengingat WhatsApp (`BR-31`) berhenti di luar jam sibuk.

```hcl
# Ilustrasi produksi (benar)
resource "google_cloud_run_v2_worker_pool" "worker" {
  name     = "antrerapi-worker"
  location = "asia-southeast2"
  template { scaling { manual_instance_count = 1 } }
}
```

### 3. Mengembalikan secret mentah atau mengirimnya via query string

```typescript
// Pseudo-code, tidak untuk dijalankan (salah)
@Get('tenants/:slug/gateway')
async getGateway(@Param('slug') slug: string) {
  return { serverKey: await this.secrets.decryptForTenant(slug) };
}
```

Akibatnya: secret bocor ke browser, proxy, dan log APM—melanggar `BR-40`. Mengirim secret lewat query string (`?value=...`) juga berisiko tercatat di access log proxy.

```typescript
// File: src/cloud-ops.service.ts (benar)
maskGatewaySecret(rawSecret: string): string {
  if (rawSecret.length <= 4) return '****';
  return '*'.repeat(rawSecret.length - 4) + rawSecret.slice(-4);
}
```

> [!WARNING]
> **Jebakan:** Atribut `sensitive = true` di Terraform **tidak** mengenkripsi `terraform.tfstate`. State lokal di Git atau bucket remote tanpa IAM ketat tetap membocorkan seluruh kredensial dalam bentuk plaintext.

### 4. Melupakan `enableShutdownHooks()` di NestJS

```typescript
// Pseudo-code, tidak untuk dijalankan (salah)
async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  await app.listen(process.env.PORT ?? 3000);
}
```

Akibatnya: sinyal `SIGTERM` dari Cloud Run memutus koneksi DB dan Redis secara kasar tanpa menjalankan `onApplicationShutdown()`, memicu lonjakan 502/503 saat deploy atau rollback.

```typescript
// File: src/main.ts (benar)
async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();
  await app.listen(process.env.PORT ?? 3000);
}
```

## Di dunia nyata

Di **AntreRapi (PT Antre Rapi Nusantara)**, pelanggan UMKM tersebar dari **WIB (`Asia/Jakarta`)**, **WITA (`Asia/Makassar`)**, hingga **WIT (`Asia/Jayapura`)**. Jendela maintenance tengah malam tidak pernah seragam untuk semua zona waktu: pukul 02:00 WIB sudah pukul 04:00 WIT di Jayapura ketika cron pengingat dan persiapan buka toko segera dimulai. Rilis zero-downtime dan migrasi expand/contract memungkinkan tim di Bandung merilis fitur pada jam kerja dengan dukungan engineer penuh tanpa memaksa jadwal lembur tengah malam.

Biaya operasional tetap terkendali untuk startup tahap awal karena `min_instances = 1` hanya dipasang pada service `api` production di region `asia-southeast2` (staging dan preview PR tetap `0`), sementara worker pool menjaga kelancaran job pengingat (`BR-31`) dan kedaluwarsa hold DP (`BR-11`). Saat promo akhir pekan atau tanggal kembar menaikkan trafik salon dan klinik kecantikan secara serentak, autoscaler menambah instance `api` dan Redis adapter pada Memorystore menjaga dashboard Socket.IO tetap sinkron tanpa kehilangan event.

Untuk kepatuhan **UU PDP (UU No. 27 Tahun 2022)**, tenant berperan sebagai pengendali data pribadi sedangkan AntreRapi adalah prosesor data pribadi (`BR-34`). Saat terjadi insiden keamanan—misalnya kebocoran kredensial atau indikasi akses lintas tenant—tim menjalankan urutan respons terukur sesuai runbook `BR-38`:

1. **Deteksi dan isolasi (T+0 s.d. T+1 jam):** cabut token/secret yang dicurigai, matikan fitur terdampak lewat feature flag kill switch, dan amankan bukti log.
2. **Pemetaan dampak (T+1 s.d. T+6 jam):** telusuri `AuditEntry`, `trace_id` OpenTelemetry, dan log akses database untuk memastikan daftar tenant serta data subjek yang benar-benar terdampak—bukan menebak.
3. **Pemberitahuan tertulis (secepatnya, jauh sebelum T+72 jam):** kirim ringkasan kronologi, jenis data terdampak, dan langkah mitigasi kepada pemilik tenant terdampak agar tenant sebagai pengendali dapat memenuhi kewajiban pemberitahuan **3 × 24 jam** kepada subjek data dan lembaga berwenang sesuai Pasal 46 ayat (1) UU PDP.

## Latihan

Kerjakan mandiri tanpa melihat `solusi/`, lalu jalankan dengan `node --test <NamaFile>.test.ts`:

1. **[Dasar] Expand/Contract Guard** ([solusi/latihan-1](solusi/latihan-1/README.md)): buat `isExpandOnlySql(sql)` yang menolak `DROP COLUMN` dan `RENAME COLUMN` (case-insensitive) serta menerima `ADD COLUMN ... NULL`.
   - *Kriteria selesai:* `node --test .\expand-contract-guard.test.ts` lulus seluruh asersi.
2. **[Dasar] Tenant Feature Flag** ([solusi/latihan-2](solusi/latihan-2/README.md)): buat `isFeatureEnabled(globalDefault, overrides, tenantSlug)` yang memprioritaskan override tenant dengan fallback default global.
   - *Kriteria selesai:* `node --test .\tenant-feature-flag.test.ts` lulus untuk `salon-vip` (`true`) dan `salon-reguler` (`false`).
3. **[Menengah] Cloud Run Rollback** ([solusi/latihan-3](solusi/latihan-3/README.md)): buat `rollbackTraffic(revisions, current)` yang mengalihkan 100% trafik ke revisi stabil sebelumnya dan melempar `Error` jika tidak ada revisi sebelumnya.
   - *Kriteria selesai:* `node --test .\cloudrun-rollback.test.ts` lulus dengan output `{ active: 'rev-001', trafficPct: 100 }`.
4. **[Tantangan] Envelope Secret Mask (`BR-40`)** ([solusi/latihan-4](solusi/latihan-4/README.md)): buat `maskSecret(secret)` yang menyamarkan semua karakter kecuali 4 terakhir, atau mengembalikan `'****'` bila panjang ≤ 4.
   - *Kriteria selesai:* `node --test .\envelope-secret-mask.test.ts` lulus untuk `'SB-Mid-server-9876'` dan `'1234'`.

## Ringkasan

- Pisahkan workload GCP: Cloud Run service (`api`), worker pool (`worker`/consumer), Job (migrasi satu kali), dan Cloud Run functions (webhook opsional).
- Session affinity Cloud Run bersifat *best-effort*; Socket.IO wajib memakai Redis adapter (Memorystore) dan client reconnect.
- Simpan state Terraform di remote backend terenkripsi; `sensitive = true` tidak mengenkripsi `terraform.tfstate`.
- Gunakan revisi immutable untuk canary/rollback (traffic splitting di service, instance splitting di worker pool) serta aktifkan `app.enableShutdownHooks()`.
- Jalankan migrasi **expand/contract** lewat Cloud Run Job sebelum menggeser trafik; gunakan `CREATE INDEX CONCURRENTLY` dan `NOT VALID` di PostgreSQL.
- Pisahkan Secret Manager (platform, pin versi env var) dari envelope encryption & masking 4 karakter terakhir (`BR-40`) untuk secret tenant.
- Uji restore PITR Cloud SQL (selalu menghasilkan clone baru) dan siapkan runbook insiden `BR-38` (3 × 24 jam UU PDP).

## Referensi resmi

- [Google Cloud Run: Overview](https://cloud.google.com/run/docs/overview/what-is-cloud-run) dan [Deploy worker pools](https://cloud.google.com/run/docs/deploy-worker-pools)
- [Google Cloud Run: Revisions, traffic splitting & rollbacks](https://cloud.google.com/run/docs/managing/revisions) dan [Worker pool rollouts](https://cloud.google.com/run/docs/rollouts-rollbacks-traffic-migration)
- [Google Cloud Run: Secrets from Secret Manager](https://cloud.google.com/run/docs/configuring/services/secrets)
- [Google Cloud Run: WebSockets](https://cloud.google.com/run/docs/triggering/websockets) dan [Session affinity](https://cloud.google.com/run/docs/configuring/session-affinity)
- [Cloud SQL for PostgreSQL: PITR](https://cloud.google.com/sql/docs/postgres/backup-recovery/perform-pitr)
- [Memorystore for Redis: Overview](https://cloud.google.com/memorystore/docs/redis/redis-overview)
- [Cloud Pub/Sub: Overview](https://cloud.google.com/pubsub/docs/overview)
- [Terraform: Sensitive data in state](https://developer.hashicorp.com/terraform/language/state/sensitive-data) dan [Backend](https://developer.hashicorp.com/terraform/language/backend)
- [PostgreSQL: `CREATE INDEX CONCURRENTLY`](https://www.postgresql.org/docs/current/sql-createindex.html)
- [Prisma Migrate: Patching & hotfixing](https://www.prisma.io/docs/orm/prisma-migrate/workflows/patching-and-hotfixing)
- [NestJS: Lifecycle events (`enableShutdownHooks`)](https://docs.nestjs.com/fundamentals/lifecycle-events)
- [UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi (JDIH BPK)](https://peraturan.bpk.go.id/Details/229798/uu-no-27-tahun-2022)

## Checkpoint capstone

Terapkan pada [Capstone SaaS Booking — Milestone M4](../../capstone-saas-booking/README.md):

- [ ] Terraform membuat Cloud Run service (`api`, `min_instances = 1`, session affinity), worker pool (`worker`, `notification-service`, `billing-service`), Cloud SQL PostgreSQL, Memorystore Redis, Secret Manager, dan Artifact Registry tanpa secret di Git/state.
- [ ] Migrasi expand/contract berjalan sebagai Cloud Run Job sebelum trafik digeser; ADR mencatat pilihan NATS vs Pub/Sub.
- [ ] Demo rollback revisi Cloud Run dan `app.enableShutdownHooks()` terverifikasi.
- [ ] Secret gateway tenant menerapkan envelope encryption dan masking 4 karakter terakhir (`BR-40`).
- [ ] Runbook restore PITR (RPO ≤ 15 menit, RTO ≤ 4 jam), rotasi secret, dan insiden `BR-38` (3 × 24 jam) tersedia.

---

← [45 · Kubernetes](../45-kubernetes/README.md) · [Bagian V](../README.md) · [Silabus](../../../SILABUS.md) · [47 · Integrasi Layanan Indonesia](../../bagian-6-integrasi/47-integrasi-layanan-indonesia/README.md) →
