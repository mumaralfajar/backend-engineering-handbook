# Infrastruktur Lokal Bersama

Folder ini berisi satu berkas [`docker-compose.yml`](docker-compose.yml) yang menyediakan semua service pendukung untuk ketiga track: database, cache, message broker, identity provider, object storage, SMTP palsu, dan observability.

Kenapa satu berkas bersama? Karena ketiga track memakai service yang sama (PostgreSQL, Redis, Keycloak, dan seterusnya). Dengan satu berkas, versi image, port, dan kredensialnya konsisten di seluruh materi, sehingga connection string di satu modul tetap berlaku di modul lain. Agar mesin Anda tidak terbebani, setiap service dikelompokkan dengan **Compose profile**: Anda hanya menjalankan service yang dibutuhkan modul yang sedang dipelajari.

> [!CAUTION]
> **Keamanan:** konfigurasi ini **hanya untuk belajar di mesin lokal**. Password default sengaja sederhana, Keycloak berjalan dalam mode development, dan Aspire Dashboard bisa diakses tanpa login. Jangan menjalankannya di server yang bisa diakses orang lain.

Daftar isi:

- [Prasyarat](#prasyarat)
- [Profile dan service](#profile-dan-service)
- [Port, URL, dan kredensial default](#port-url-dan-kredensial-default)
- [Menjalankan dan menghentikan](#menjalankan-dan-menghentikan)
- [Reset data](#reset-data)
- [Kebutuhan memori](#kebutuhan-memori)
- [Catatan per service](#catatan-per-service)
- [Troubleshooting](#troubleshooting)
- [Versi image dan lisensi](#versi-image-dan-lisensi)
- [Referensi resmi](#referensi-resmi)

---

## Prasyarat

- Docker Desktop dengan backend WSL 2 dan Docker Compose v2 (perintah `docker compose`, bukan `docker-compose`).
- Semua perintah di README ini dijalankan dari folder `infra/`:

  ```powershell
  Set-Location .\infra
  ```

- Opsional: salin `.env.example` menjadi `.env` bila ingin mengganti password atau port. Tanpa `.env`, nilai default di `docker-compose.yml` sama persis dengan isi `.env.example`.

  ```powershell
  Copy-Item .env.example .env
  ```

  Berkas `.env` diabaikan Git. Jangan meng-commit kredensial sungguhan.

---

## Profile dan service

Setiap service punya minimal satu profile. Ada dua jenis profile:

- **Profile per track** (`aspnet`, `spring`, `nest`): kumpulan service yang paling sering dipakai track tersebut.
- **Profile per service** (`postgres`, `kafka`, `keycloak`, dan lainnya): untuk menyalakan satu service saja.

Menjalankan `docker compose up -d` **tanpa** `--profile` tidak menyalakan apa pun, karena semua service terikat ke profile.

| Profile | Service yang dijalankan |
|---|---|
| `aspnet` | sqlserver, redis, rabbitmq, azurite, mailpit |
| `spring` | postgres, redis, rabbitmq, kafka, kafka-ui, seaweedfs, mailpit |
| `nest` | postgres, mongodb, redis, nats, seaweedfs, mailpit |
| `postgres` | postgres |
| `sqlserver` | sqlserver |
| `mongodb` | mongodb |
| `redis` | redis |
| `rabbitmq` | rabbitmq |
| `kafka` | kafka, kafka-ui |
| `nats` | nats |
| `keycloak` | keycloak |
| `storage` | seaweedfs, azurite |
| `mail` | mailpit |
| `observability` | otel-lgtm |
| `aspire` | aspire-dashboard |

Keycloak, observability, dan Aspire Dashboard sengaja **tidak** dimasukkan ke profile track karena cukup berat dan baru dibutuhkan di modul tertentu (Authentication, Observability). Gabungkan profile bila perlu, misalnya `--profile spring --profile keycloak`.

---

## Port, URL, dan kredensial default

Semua port di bawah adalah port di host (`localhost`) dan bisa diganti lewat `.env`. Port di kolom terakhir dipakai bila aplikasi Anda sendiri berjalan di dalam container pada network `belajar-net`.

| Service | Port host | URL / endpoint dari host | Kredensial default | Dari container lain |
|---|---|---|---|---|
| postgres | 5432 | `localhost:5432`, database `belajar`, `corebanking`, `saasbooking` | `postgres` / `postgres` | `postgres:5432` |
| sqlserver | 1433 | `localhost,1433` | `sa` / `Belajar#Sql2025` | `sqlserver:1433` |
| mongodb | 27017 | `mongodb://localhost:27017` | `mongo` / `mongo` (`authSource=admin`) | `mongodb:27017` |
| redis | 6379 | `localhost:6379` | password `redis` (tanpa username) | `redis:6379` |
| rabbitmq (AMQP) | 5672 | `amqp://localhost:5672` | `guest` / `guest` | `rabbitmq:5672` |
| rabbitmq (UI) | 15672 | http://localhost:15672 | `guest` / `guest` | — |
| kafka | 9092 | `localhost:9092` | tanpa autentikasi | `kafka:29092` |
| kafka-ui | 8085 | http://localhost:8085 | tanpa login | — |
| nats | 4222 | `nats://localhost:4222` | tanpa autentikasi | `nats:4222` |
| nats (monitoring) | 8222 | http://localhost:8222 | — | — |
| keycloak | 8180 | http://localhost:8180 | `admin` / `admin` (realm `master`) | `keycloak:8080` |
| seaweedfs (S3 API) | 8333 | `http://localhost:8333` | access key `belajar`, secret `belajar-secret` | `seaweedfs:8333` |
| seaweedfs (Admin UI) | 12535 | http://localhost:12535 | `admin` / `admin12345` | — |
| azurite | 10000–10002 | Blob `:10000`, Queue `:10001`, Table `:10002` | akun dev bawaan (`UseDevelopmentStorage=true`) | `azurite:10000` dst. |
| mailpit (SMTP) | 1025 | `localhost:1025` | user/password apa pun diterima | `mailpit:1025` |
| mailpit (UI) | 8025 | http://localhost:8025 | tanpa login | — |
| otel-lgtm (Grafana) | 3300 | http://localhost:3300 | `admin` / `admin` | — |
| otel-lgtm (OTLP) | 4317, 4318 | gRPC `http://localhost:4317`, HTTP `http://localhost:4318` | — | `otel-lgtm:4317`, `otel-lgtm:4318` |
| otel-lgtm (Prometheus) | 9090 | http://localhost:9090 | — | — |
| aspire-dashboard (UI) | 18888 | http://localhost:18888 | tanpa login (mode anonymous) | — |
| aspire-dashboard (OTLP) | 18889, 18890 | gRPC `http://localhost:18889`, HTTP `http://localhost:18890` | — | `aspire-dashboard:18889` |

Beberapa pilihan port yang perlu Anda ketahui:

- **Grafana di 3300**, bukan 3000, karena port 3000 adalah port default aplikasi NestJS.
- **Keycloak di 8180 dan Kafka UI di 8085**, bukan 8080, karena 8080 adalah port default Spring Boot dan sering dipakai ASP.NET Core di container.
- **OTLP Aspire Dashboard di 18889/18890**, bukan 4317/4318, agar bisa berjalan berdampingan dengan `otel-lgtm`.

### Contoh connection string

```text
# PostgreSQL
JDBC (Spring Boot) : jdbc:postgresql://localhost:5432/corebanking        (user postgres, password postgres)
URL (Prisma/Node)  : postgresql://postgres:postgres@localhost:5432/saasbooking
Npgsql (.NET)      : Host=localhost;Port=5432;Database=belajar;Username=postgres;Password=postgres

# SQL Server (.NET). TrustServerCertificate=True karena sertifikat container self-signed.
Server=localhost,1433;Database=MiniErp;User Id=sa;Password=Belajar#Sql2025;TrustServerCertificate=True

# MongoDB
mongodb://mongo:mongo@localhost:27017/saasbooking?authSource=admin

# Redis
StackExchange.Redis (.NET) : localhost:6379,password=redis
URL (Spring/Node)          : redis://:redis@localhost:6379

# Azure Storage (Azurite)
UseDevelopmentStorage=true

# S3 (SeaweedFS): endpoint http://localhost:8333, region bebas (mis. us-east-1), aktifkan path-style access
```

---

## Menjalankan dan menghentikan

Perintah berikut ditulis untuk PowerShell, tetapi sama persis di bash.

**Menjalankan satu profile track:**

```powershell
docker compose --profile spring up -d
```

**Menggabungkan beberapa profile:**

```powershell
docker compose --profile nest --profile keycloak --profile observability up -d
```

**Menjalankan satu service saja** (profile per service):

```powershell
docker compose --profile postgres up -d
```

**Melihat status dan health:**

```powershell
docker compose --profile spring ps
```

Kolom `STATUS` menampilkan `(healthy)` bila healthcheck sudah lulus. Beberapa service, terutama SQL Server, Kafka, dan Keycloak, butuh 30–90 detik sampai healthy.

**Melihat log:**

```powershell
# Log satu service, diikuti terus (Ctrl+C untuk berhenti mengikuti)
docker compose --profile spring logs -f kafka

# 100 baris terakhir dari semua service di profile
docker compose --profile spring logs --tail 100
```

**Menghentikan:**

```powershell
# Hentikan dan hapus container, data di volume TETAP aman
docker compose --profile spring down

# Hentikan sementara tanpa menghapus container
docker compose --profile spring stop
```

> [!WARNING]
> **Jebakan:** `down` hanya menyentuh service dari profile yang Anda sebutkan. Kalau tadi Anda menjalankan `--profile spring --profile keycloak`, sebutkan kedua profile itu juga saat `down`, atau pakai `--profile "*"` untuk menghentikan semua service sekaligus:
>
> ```powershell
> docker compose --profile "*" down
> ```

Semua service memakai `restart: unless-stopped`, jadi service yang sedang berjalan akan menyala lagi otomatis saat Docker Desktop start. Service yang Anda hentikan dengan `stop` atau `down` tidak ikut menyala.

**Memeriksa konfigurasi tanpa menjalankan apa pun:**

```powershell
docker compose --profile spring config --quiet   # tanpa output = valid
docker compose --profile spring config --services
```

---

## Reset data

Data setiap service disimpan di **named volume** (nama diawali `belajar-backend_`, misalnya `belajar-backend_postgres-data`), sehingga tetap ada walaupun container dihapus.

> [!CAUTION]
> **Keamanan:** perintah di bagian ini **menghapus data secara permanen** dan tidak bisa dibatalkan: semua tabel, pesan di broker, realm Keycloak, berkas di object storage, dan email di Mailpit untuk service yang terkena. Pastikan tidak ada data yang masih Anda perlukan.

**Reset semua service dalam profile tertentu:**

```powershell
docker compose --profile spring down -v
```

**Reset satu service saja** (contoh: PostgreSQL), tanpa menyentuh service lain:

```powershell
docker compose --profile postgres down
docker volume rm belajar-backend_postgres-data
docker compose --profile postgres up -d
```

Reset diperlukan misalnya saat Anda mengubah `POSTGRES_PASSWORD` atau `MSSQL_SA_PASSWORD`, atau ingin script `postgres/init/` dijalankan ulang. Kredensial dan script init hanya diterapkan saat volume masih kosong.

---

## Kebutuhan memori

Angka berikut adalah **perkiraan kasar** pemakaian RAM saat idle setelah start. Pemakaian sebenarnya bergantung pada beban dan versi image.

| Service | Perkiraan RAM |
|---|---|
| sqlserver | 1,5–2 GB (minimal 2 GB tersedia agar mau start) |
| otel-lgtm | 1–1,5 GB |
| kafka + kafka-ui | 0,8–1,3 GB |
| keycloak | 0,5–0,8 GB |
| mongodb | 0,2–0,4 GB |
| rabbitmq | 0,15–0,3 GB |
| seaweedfs, aspire-dashboard, postgres | masing-masing 0,05–0,2 GB |
| redis, nats, azurite, mailpit | masing-masing di bawah 0,1 GB |

Perkiraan per profile track: `aspnet` sekitar 2–2,5 GB, `spring` sekitar 1,5–2,5 GB, `nest` sekitar 0,7–1 GB. Tambahkan IDE, browser, dan aplikasi yang sedang Anda kembangkan.

Saran:

- **Jalankan seperlunya.** Lihat bagian Prasyarat di setiap modul untuk tahu service yang dipakai. Bagian I (bahasa) di ketiga track tidak memerlukan Docker sama sekali.
- **Pakai profile per service** bila modul hanya butuh satu atau dua service, misalnya `--profile postgres --profile redis`, alih-alih seluruh profile track.
- **Hentikan setelah selesai belajar** dengan `docker compose --profile "*" down`.
- Untuk mesin dengan RAM 8 GB, hindari menjalankan SQL Server, Kafka, Keycloak, dan otel-lgtm bersamaan.

---

## Catatan per service

### PostgreSQL + pgvector

Image `pgvector/pgvector` dipublikasikan oleh proyek pgvector. Image ini dibangun di atas image resmi `postgres` dan sudah berisi ekstensi pgvector. Saat volume masih kosong, script [`postgres/init/01-databases.sql`](postgres/init/01-databases.sql) membuat database `belajar`, `corebanking`, dan `saasbooking`, lalu menjalankan `CREATE EXTENSION vector` di ketiganya.

Sejak PostgreSQL 18, image resmi menyimpan data di `/var/lib/postgresql/<versi-major>/docker`, sehingga volume dipasang di `/var/lib/postgresql`. Saat kelak naik ke versi major berikutnya, data lama tidak otomatis ter-upgrade; Anda perlu `pg_dump`/restore atau `pg_upgrade`.

### SQL Server

Memakai SQL Server 2025 edisi Developer. Dengan `ACCEPT_EULA=Y`, Anda menyetujui lisensi (EULA) Microsoft untuk SQL Server saat menjalankan container ini. SQL Server tidak punya mekanisme script init seperti PostgreSQL; database untuk track ASP.NET Core dibuat oleh migration EF Core di modul terkait.

Untuk masuk ke `sqlcmd` di dalam container:

```powershell
docker compose exec sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa -P "Belajar#Sql2025" -C
```

Opsi `-C` diperlukan karena container memakai sertifikat self-signed.

### Redis

Redis diberi password (`requirepass`) dan persistence AOF. Valkey, fork Redis berlisensi BSD di bawah Linux Foundation, adalah alternatif yang kompatibel di level protokol. Bila ingin memakainya, ganti image menjadi `valkey/valkey` dengan tag yang di-pin; client Redis di ketiga stack tetap bisa dipakai.

### Kafka

Kafka berjalan dalam mode KRaft (tanpa ZooKeeper) dengan satu node yang menjadi broker sekaligus controller. Ada dua listener: `localhost:9092` untuk aplikasi di host dan `kafka:29092` untuk container di network yang sama. Karena hanya satu broker, replication factor semua topic harus 1.

Kafka UI memakai [kafbat/kafka-ui](https://github.com/kafbat/kafka-ui), fork yang aktif dipelihara dari `provectus/kafka-ui` yang sudah tidak dikembangkan.

### NATS

JetStream aktif dan menyimpan data di volume `nats-data`. Endpoint monitoring tersedia di http://localhost:8222 (misalnya `/varz`, `/jsz`, `/healthz`).

### Keycloak

Berjalan dengan `start-dev`: database H2 bawaan (disimpan di volume `keycloak-data`), HTTP tanpa TLS, dan cache lokal. Berkas realm JSON di [`keycloak/realms/`](keycloak/README.md) di-import otomatis saat start. Endpoint health tersedia di management port 9000 di dalam container (tidak dipublikasikan ke host).

> [!IMPORTANT]
> **Di production:** Keycloak dijalankan dengan perintah `start` (bukan `start-dev`), memakai database eksternal seperti PostgreSQL, TLS aktif, dan hostname yang dikonfigurasi. Topik ini dibahas di modul Authentication dan modul Kubernetes.

### Object storage S3: kenapa SeaweedFS, bukan MinIO

Rencana awal materi memakai MinIO. Saat infrastruktur ini disusun (Desember 2026), kondisinya sudah berubah:

- README repository [minio/minio](https://github.com/minio/minio) menyatakan repository tersebut **tidak lagi dipelihara**, edisi community hanya didistribusikan sebagai source code, dan binary lama tidak akan mendapat update. Pengguna diarahkan ke produk komersial AIStor.
- Repository image `minio/minio` di Docker Hub sudah tidak tersedia, sehingga tidak ada image resmi yang bisa di-pin. Image build pihak ketiga tidak dipakai karena asal-usul dan pembaruan keamanannya tidak terjamin.

Penggantinya adalah **SeaweedFS** dengan pertimbangan:

- Berlisensi **Apache License 2.0** dan masih aktif dirilis (versi 4.57 dirilis awal Desember 2026).
- Mode `weed mini` menjalankan master, volume server, filer, gateway S3, dan Admin UI dalam satu container, cocok untuk belajar.
- Mendukung pembuatan access key dan bucket otomatis lewat variabel environment (`AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `S3_BUCKET`). Di `.env`, nilainya diatur lewat `S3_ACCESS_KEY`, `S3_SECRET_KEY`, dan `S3_BUCKETS`.

Alternatif lain yang dipertimbangkan: **Garage** (aktif, tetapi berlisensi AGPLv3) dan **RustFS** (Apache 2.0, implementasi ulang MinIO yang masih relatif baru). Karena kode materi memakai SDK S3 standar (AWS SDK for Java/JavaScript, dan sejenisnya) dengan endpoint yang bisa dikonfigurasi, mengganti object storage cukup dengan mengubah image di `docker-compose.yml`.

> [!WARNING]
> **Jebakan:** sebagian besar S3-compatible storage lokal butuh **path-style access** (`http://localhost:8333/nama-bucket/key`), bukan virtual-host style (`http://nama-bucket.localhost:8333/key`). Aktifkan opsi path-style di SDK S3 yang Anda pakai, misalnya `forcePathStyle: true` di AWS SDK for JavaScript.

### Azurite

Emulator Azure Storage untuk track ASP.NET Core (Blob, Queue, Table). Connection string `UseDevelopmentStorage=true` otomatis memakai akun dan key development bawaan Azurite di port default 10000–10002. Opsi `--skipApiVersionCheck` dipasang agar SDK Azure yang lebih baru dari versi Azurite tetap bisa terhubung.

### Mailpit

Semua email yang dikirim aplikasi ke `localhost:1025` ditangkap dan bisa dilihat di http://localhost:8025. Tidak ada email yang benar-benar terkirim ke luar. Mailpit menyimpan maksimal 5.000 email terakhir.

### Observability: otel-lgtm dan Aspire Dashboard

`grafana/otel-lgtm` menggabungkan OpenTelemetry Collector, Prometheus, Loki, Tempo, Pyroscope, dan Grafana dalam satu image. Arahkan exporter OTLP aplikasi Anda ke `http://localhost:4317` (gRPC) atau `http://localhost:4318` (HTTP), lalu buka Grafana di http://localhost:3300. Image ini ditujukan untuk development, demo, dan test; susunan komponen terpisah yang mendekati production dibahas di modul 44.

Aspire Dashboard standalone menampilkan trace, metric, dan log dari aplikasi apa pun yang mengirim OTLP, termasuk aplikasi Spring Boot dan NestJS. Arahkan exporter ke `http://localhost:18889` (gRPC) atau `http://localhost:18890` (HTTP). Mode anonymous aktif secara default agar tidak perlu login token. Bila ingin mencoba alur login, set `ASPIRE_DASHBOARD_ALLOW_ANONYMOUS=false` di `.env`, lalu ambil URL login (berisi `login?t=`) dari log:

```powershell
docker compose --profile aspire logs aspire-dashboard
```

---

## Troubleshooting

### Port sudah dipakai

Gejala: `Bind for 0.0.0.0:5432 failed: port is already allocated` atau `ports are not available`.

1. Cari proses yang memakai port tersebut:

   ```powershell
   Get-NetTCPConnection -LocalPort 5432 -State Listen | Select-Object LocalPort, OwningProcess, @{ n = 'Process'; e = { (Get-Process -Id $_.OwningProcess).ProcessName } }
   ```

2. Penyebab umum: PostgreSQL atau SQL Server yang terinstal langsung di Windows (service `postgresql-x64-*` atau `MSSQLSERVER`), atau container lain dari project berbeda.
3. Solusinya: hentikan proses atau service tersebut, atau ganti port host lewat `.env`, misalnya `POSTGRES_PORT=5433`. Jangan lupa menyesuaikan connection string aplikasi Anda.

Windows juga bisa mencadangkan rentang port tertentu untuk Hyper-V/WSL sehingga port tidak bisa di-bind walaupun tidak ada proses yang memakainya. Periksa dengan:

```powershell
netsh interface ipv4 show excludedportrange protocol=tcp
```

Bila port yang dibutuhkan masuk rentang itu, pilih port lain lewat `.env`.

### Memori WSL tidak cukup

Gejala: container berhenti dengan exit code 137, Docker Desktop lambat, atau SQL Server dan Kafka gagal start.

Docker Desktop dengan backend WSL 2 memakai batas memori milik WSL, yang secara default sekitar setengah dari RAM fisik. Anda bisa mengatur batasnya di berkas `%UserProfile%\.wslconfig`:

```text
[wsl2]
memory=8GB
```

Setelah menyimpan berkas, jalankan `wsl --shutdown`, lalu start ulang Docker Desktop. Pilih angka yang menyisakan cukup RAM untuk Windows, IDE, dan browser. Cara lain yang lebih ringan: jalankan lebih sedikit service sekaligus (lihat [Kebutuhan memori](#kebutuhan-memori)).

### SQL Server gagal start

Lihat lognya lebih dulu:

```powershell
docker compose --profile sqlserver logs sqlserver
```

Penyebab yang paling sering:

| Gejala di log | Penyebab | Solusi |
|---|---|---|
| `password validation failed` / `does not meet SQL Server password policy` | `MSSQL_SA_PASSWORD` terlalu lemah | Pakai minimal 8 karakter dengan 3 dari 4 jenis (huruf besar, huruf kecil, angka, simbol), lalu reset volume `sqlserver-data` |
| `This program requires a machine with at least 2000 megabytes of memory` | Memori untuk WSL/Docker kurang dari 2 GB | Naikkan memori WSL atau hentikan container lain |
| Container langsung berhenti di mesin Arm (mis. Windows on Arm) | Image SQL Server hanya mendukung x86-64 | Gunakan mesin x86-64 atau Azure SQL Database. Azure SQL Edge bukan pilihan karena sudah dihentikan Microsoft |
| Login `sa` gagal padahal password sudah diganti di `.env` | Password hanya diterapkan saat volume pertama kali dibuat | Reset volume `sqlserver-data`, atau ubah password lewat `ALTER LOGIN` |

### Service tidak pernah `healthy`

Jalankan `docker compose --profile <profile> ps` dan lihat log service tersebut. Untuk melihat hasil healthcheck terakhir secara detail:

```powershell
docker inspect --format "{{json .State.Health}}" (docker compose --profile spring ps -q kafka)
```

### Init script PostgreSQL tidak jalan

Script di `postgres/init/` hanya dieksekusi saat volume data kosong. Bila database `corebanking` atau `saasbooking` belum ada, reset volume PostgreSQL (lihat [Reset data](#reset-data)).

### Aplikasi di container tidak bisa terhubung ke `localhost:...`

Di dalam container, `localhost` adalah container itu sendiri. Pasang container aplikasi Anda ke network `belajar-net` dan pakai nama service sebagai host (kolom "Dari container lain" pada tabel port), misalnya `postgres:5432` atau `kafka:29092`.

---

## Versi image dan lisensi

Semua tag di-pin ke versi spesifik (bukan `latest`) dan diverifikasi ke registry resmi pada 8 Desember 2026. Image Bitnami sengaja tidak dipakai karena katalog gratisnya berubah sejak 2025; semua image berasal dari publisher resmi masing-masing proyek.

| Service | Image | Lisensi software |
|---|---|---|
| postgres | `pgvector/pgvector:0.8.7-pg19-trixie` | PostgreSQL License (PostgreSQL dan pgvector) |
| sqlserver | `mcr.microsoft.com/mssql/server:2025-CU11-ubuntu-24.04` | Komersial Microsoft; edisi Developer gratis untuk development dan test, **tidak boleh untuk production** |
| mongodb | `mongo:9.0.8` | Server Side Public License (SSPL) v1 |
| redis | `redis:8.12.1-alpine` | Pilihan RSALv2, SSPLv1, atau AGPLv3 (sejak Redis 8) |
| rabbitmq | `rabbitmq:4.4.1-management-alpine` | Mozilla Public License 2.0 |
| kafka | `apache/kafka:4.4.0` | Apache License 2.0 |
| kafka-ui | `kafbat/kafka-ui:v1.5.1` | Apache License 2.0 |
| nats | `nats:2.15.3-alpine` | Apache License 2.0 |
| keycloak | `quay.io/keycloak/keycloak:26.8.2` | Apache License 2.0 |
| seaweedfs | `chrislusf/seaweedfs:4.57` | Apache License 2.0 |
| azurite | `mcr.microsoft.com/azure-storage/azurite:3.38.0` | MIT |
| mailpit | `axllent/mailpit:v1.34.1` | MIT |
| otel-lgtm | `grafana/otel-lgtm:0.42.0` | Image: Apache 2.0; Grafana, Loki, Tempo, dan Pyroscope di dalamnya: AGPLv3 |
| aspire-dashboard | `mcr.microsoft.com/aspire/dashboard:13.6.5` | MIT |

Catatan lisensi yang relevan untuk pembelajaran:

- **Lisensi di atas berlaku untuk software di dalam image.** Untuk belajar di mesin sendiri, semuanya boleh dipakai bebas. Pertimbangan lisensi (SSPL, AGPL, RSAL, edisi Developer SQL Server) baru menjadi penting saat Anda men-deploy atau menawarkan software tersebut sebagai layanan.
- **Redis** bukan lagi lisensi BSD sejak versi 7.4; Redis 8 menambahkan opsi AGPLv3. Banyak organisasi memilih Valkey (BSD) karena alasan ini.
- **MongoDB Community Server** memakai SSPL, yang tidak diakui OSI sebagai lisensi open source.
- **MinIO** (AGPLv3) tidak lagi dipakai; lihat [alasannya](#object-storage-s3-kenapa-seaweedfs-bukan-minio).

Image Aspire Dashboard kini dipublikasikan di `mcr.microsoft.com/aspire/dashboard`; lokasi lama `mcr.microsoft.com/dotnet/aspire-dashboard` masih tersedia tetapi hanya sampai seri 13. Materi memakai seri 13 sesuai baseline Aspire 13.x.

> [!NOTE]
> **Yang baru di versi berikutnya:** registry sudah menyediakan tag `17.0.0` untuk Aspire Dashboard. Versi ini belum dipakai karena baseline materi adalah Aspire 13.x.

Saat memperbarui versi, cek tag terbaru di registry resmi masing-masing (Docker Hub, MCR, Quay), baca release note-nya, lalu jalankan `docker compose --profile "*" config --quiet` untuk memastikan berkas tetap valid.

---

## Referensi resmi

- [Docker Docs: Using profiles with Compose](https://docs.docker.com/compose/how-tos/profiles/)
- [Docker Docs: Environment variables in Compose (interpolation)](https://docs.docker.com/compose/how-tos/environment-variables/variable-interpolation/)
- [PostgreSQL official image (Docker Hub)](https://hub.docker.com/_/postgres) dan [pgvector](https://github.com/pgvector/pgvector)
- [Microsoft Learn: Run SQL Server Linux container images with Docker](https://learn.microsoft.com/sql/linux/quickstart-install-connect-docker)
- [MongoDB official image (Docker Hub)](https://hub.docker.com/_/mongo)
- [Redis official image (Docker Hub)](https://hub.docker.com/_/redis) dan [Valkey](https://valkey.io/)
- [RabbitMQ official image (Docker Hub)](https://hub.docker.com/_/rabbitmq)
- [Apache Kafka: Docker image](https://hub.docker.com/r/apache/kafka) dan [kafbat/kafka-ui](https://github.com/kafbat/kafka-ui)
- [NATS: JetStream](https://docs.nats.io/nats-concepts/jetstream) dan [monitoring](https://docs.nats.io/running-a-nats-service/nats_admin/monitoring)
- [Keycloak: Running Keycloak in a container](https://www.keycloak.org/server/containers) dan [Health checks](https://www.keycloak.org/observability/health)
- [SeaweedFS: Quick Start with weed mini](https://github.com/seaweedfs/seaweedfs/wiki/Quick-Start-with-weed-mini) dan [S3 Credentials](https://github.com/seaweedfs/seaweedfs/wiki/S3-Credentials)
- [MinIO repository (status pemeliharaan di README)](https://github.com/minio/minio)
- [Microsoft Learn: Use the Azurite emulator](https://learn.microsoft.com/azure/storage/common/storage-use-azurite)
- [Mailpit documentation](https://mailpit.axllent.org/docs/)
- [grafana/docker-otel-lgtm](https://github.com/grafana/docker-otel-lgtm)
- [Aspire: Standalone dashboard](https://aspire.dev/dashboard/standalone/)
- [Microsoft Learn: WSL advanced settings (.wslconfig)](https://learn.microsoft.com/windows/wsl/wsl-config)
