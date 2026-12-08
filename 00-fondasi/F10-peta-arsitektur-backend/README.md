# F10 · Peta arsitektur backend

> **Bagian:** 00 · Fondasi bersama · **Level:** Pemula · **Estimasi:** ±3 jam
>
> **Prasyarat:** [F09 · Dasar keamanan aplikasi web](../F09-dasar-keamanan-aplikasi-web/README.md) dan modul fondasi sebelumnya. Node.js 26 untuk menjalankan contoh (opsional, lihat [SETUP.md](../../SETUP.md)).

Modul ini merangkai potongan dari modul fondasi sebelumnya menjadi satu peta: komponen apa saja yang ada di sebuah sistem backend, bagaimana mereka berkomunikasi, dan bagaimana sistem tumbuh saat bebannya naik. Peta ini membantu Anda melihat di mana setiap modul di tiga track berada, dan menolak komponen yang tidak Anda butuhkan.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Menjelaskan fungsi API, database, cache, queue, object storage, gateway, dan observability, serta memilih komponen berdasarkan kebutuhan.
2. Membedakan monolith, modular monolith, dan microservices, lalu menuliskan alasan memilih salah satunya.
3. Menentukan kapan sebuah interaksi memakai komunikasi sync (REST atau gRPC) dan kapan async (messaging).
4. Membuat sebuah service kecil menjadi stateless dan membuktikannya dengan test.
5. Menilai sebuah aplikasi terhadap prinsip 12-factor app, terutama konfigurasi, proses, dan log.
6. Menunjukkan di mana F01–F09 dipakai di tiga track dan tiga capstone.

## Konsep

### Masalah yang diselesaikan

Bayangkan Anda membuat aplikasi booking untuk sebuah salon fiktif. Versi pertama berupa satu program di satu server, dengan satu database. Program itu bekerja baik.

Lalu keadaan berubah. Pelanggan mengunggah foto contoh potongan rambut, dan disk server penuh. Server email lambat, sehingga tombol "Booking" berputar sepuluh detik. Menjelang hari raya satu server tidak kuat, jadi seseorang menambah server kedua. Sejak itu pelanggan mengeluh draf booking mereka hilang secara acak. Ketika ada error, tidak ada yang tahu kejadiannya di server mana.

Setiap gejala punya jawaban yang sudah umum dikenal. Kesulitannya bukan menghafal jawaban itu, tetapi tahu **masalah mana** yang dijawab sebuah komponen dan **biaya** apa yang ikut datang.

**Arsitektur** adalah kumpulan keputusan tentang cara sistem dibagi menjadi bagian-bagian, cara bagian itu berkomunikasi, dan di mana data disimpan. Cirinya: keputusan semacam ini mahal untuk diubah belakangan.

### Komponen sistem backend

Diagram berikut adalah peta umum. Jarang ada aplikasi yang membutuhkan semuanya sejak hari pertama. Di seluruh modul ini, **instance** berarti satu salinan aplikasi yang sedang berjalan. Menjalankan program yang sama dua kali menghasilkan dua instance.

```mermaid
flowchart LR
    C[Client] --> GW[Gateway]
    GW --> API[API]
    API --> DB[(Database)]
    API --> CA[(Cache)]
    API --> OS[(Object storage)]
    API --> Q[[Queue]]
    Q --> W[Worker]
    W --> EXT[Layanan luar]
    API -.-> OBS[Observability]
    W -.-> OBS
```

| Komponen | Masalah yang dijawab | Biaya yang ikut datang |
|---|---|---|
| API | Client butuh pintu resmi ke data dan aturan bisnis | Kontrak harus dijaga agar client lama tidak rusak |
| Database | Data harus bertahan dan tetap konsisten | Backup, migration, dan query yang perlu dirawat |
| Cache | Data yang sama dibaca berulang dan mahal diambil | Data bisa basi |
| Queue | Pekerjaan lambat atau rawan gagal menahan request | Hasil tidak langsung, message bisa datang ganda |
| Object storage | File besar membebani disk server dan database | Aturan akses dan siklus hidup file |
| Gateway | Client tidak perlu tahu susunan service di belakang | Satu titik lagi yang bisa gagal atau menjadi bottleneck |
| Observability | Anda tidak bisa memperbaiki yang tidak terlihat | Volume data telemetry dan biayanya |

Dua istilah di tabel itu: **bottleneck** adalah bagian paling sempit yang membatasi kecepatan seluruh sistem, dan **telemetry** adalah data tentang perilaku sistem yang dikirim aplikasi untuk dipantau.

#### API dan worker

**API** di peta ini berarti bagian aplikasi yang menerima request, memeriksa identitas dan hak akses, menjalankan aturan bisnis, lalu mengembalikan response. Desain kontraknya adalah topik [F05](../F05-desain-rest-api/README.md).

**Worker** adalah proses yang tidak melayani request pengguna secara langsung. Ia mengambil pekerjaan dari queue atau berjalan sesuai jadwal. Worker sering berasal dari codebase yang sama dengan API, hanya titik masuknya berbeda.

#### Database

Database biasanya menjadi **source of truth**, yaitu tempat yang dianggap benar bila salinan data berbeda-beda. Untuk kebanyakan aplikasi bisnis, mulai dari database relasional ([F06](../F06-database-relasional-dan-sql/README.md)), karena transaksi dan constraint menjaga aturan seperti "satu slot hanya untuk satu pelanggan". NoSQL ([F07](../F07-nosql-dan-caching/README.md)) ditambahkan bila bentuk data atau pola aksesnya memang menuntut.

#### Cache

Cache menyimpan salinan data di tempat yang lebih cepat dijangkau. Contoh yang cocok: daftar layanan salon yang dibaca ribuan kali dan jarang berubah. Contoh yang buruk: saldo rekening yang dipakai untuk memutuskan boleh tidaknya penarikan. Sebelum menambah cache, tanyakan: apa akibatnya bila pengguna melihat data berumur satu menit? Pola caching dan invalidasinya ada di [F07](../F07-nosql-dan-caching/README.md).

#### Queue dan message broker

**Message broker** adalah server perantara yang menerima message dari satu pihak dan menyerahkannya ke pihak lain, misalnya RabbitMQ atau Apache Kafka. **Queue** adalah antrean message di dalamnya. Pengirim disebut producer, penerima disebut consumer. Keduanya tidak harus hidup pada saat yang sama. Kafka memakai istilah topic dan modelnya berbeda dari queue klasik, tetapi gagasan "menitipkan message" berlaku untuk keduanya.

#### Object storage

**Object storage** adalah layanan penyimpanan file yang diakses lewat API memakai sebuah key, contohnya Amazon S3 atau Azure Blob Storage. Foto, PDF, dan e-statement masuk ke sini, sedangkan database cukup menyimpan key dan metadata-nya. Alasannya: disk lokal sebuah instance tidak terlihat oleh instance lain. Pada container, isi filesystem-nya juga hilang saat container diganti, kecuali disimpan di volume ([F08](../F08-docker-dasar/README.md)).

#### Gateway, load balancer, dan reverse proxy

Reverse proxy dan load balancer dibahas di [F04](../F04-cara-kerja-internet-dan-web/README.md). Ketiga istilah ini sama-sama berdiri di depan aplikasi, tetapi tekanannya berbeda:

- **Reverse proxy** menerima request atas nama server di belakangnya, misalnya untuk mengakhiri TLS.
- **Load balancer** membagi request ke beberapa instance dari aplikasi yang sama.
- **API gateway** menjadi pintu masuk ke beberapa service yang berbeda, dan biasanya ikut mengurus routing, authentication, serta rate limiting.

Satu produk bisa memainkan lebih dari satu peran. Jaga gateway tetap bebas dari aturan bisnis. Begitu gateway tahu cara menghitung diskon, setiap perubahan aturan diskon harus melewatinya.

#### Observability

**Observability** adalah kemampuan memahami apa yang terjadi di dalam sistem dari sinyal yang dikeluarkannya. Tiga sinyal yang paling sering dibahas:

- **Log:** catatan kejadian berwaktu, misalnya "booking bk-001 ditolak karena slot terisi".
- **Metric:** angka yang diukur dari waktu ke waktu, misalnya request per detik, error rate (persentase request yang gagal), atau panjang queue.
- **Trace:** jejak satu request melintasi beberapa komponen, lengkap dengan lama tiap langkah.

OpenTelemetry adalah standar terbuka untuk menghasilkan dan mengirim sinyal-sinyal ini. Setiap track membahasnya di modul observability.

### Monolith, modular monolith, dan microservices

Pertanyaan berikutnya: bagian API tadi satu program atau banyak?

**Monolith** adalah aplikasi yang di-build dan di-deploy sebagai satu unit. Fitur-fiturnya berjalan dalam satu proses dan saling memanggil lewat function call biasa. Monolith tetap boleh dijalankan sebagai beberapa instance.

**Modular monolith** juga satu unit deploy, tetapi kodenya dibagi menjadi modul dengan batas yang tegas. Setiap modul punya interface publik, dan modul lain tidak boleh menyentuh isi dalamnya, termasuk tabelnya.

```text
salon-app/                 (satu unit deploy)
├── booking/
│   ├── public/            boleh dipakai modul lain
│   └── internal/          hanya untuk modul booking
├── billing/
│   ├── public/
│   └── internal/
└── notification/
    ├── public/
    └── internal/
```

Folder saja tidak menegakkan apa pun. Batas itu perlu dijaga alat, misalnya architecture test yang menggagalkan build bila `billing` meng-import `booking/internal`. Di track Spring Boot, Spring Modulith menyediakan verifikasi semacam ini.

**Microservices** memecah sistem menjadi beberapa service kecil yang di-deploy sendiri-sendiri. Tiap service mengurus satu kemampuan bisnis dan **memiliki datanya sendiri**. Service lain meminta data lewat API atau menerima **event** (message yang mengabarkan bahwa sesuatu sudah terjadi, misalnya `BookingCreated`), bukan membaca tabelnya.

| Aspek | Monolith | Modular monolith | Microservices |
|---|---|---|---|
| Unit deploy | Satu | Satu | Banyak |
| Batas antar-bagian | Sering kabur | Ditegakkan di kode | Dipisahkan proses dan jaringan |
| Panggilan antar-bagian | Function call | Function call lewat interface | Jaringan, bisa lambat atau gagal |
| Konsistensi data | Transaksi lokal | Transaksi lokal bila satu database | Sering eventual consistency |
| Scale | Seluruh aplikasi | Seluruh aplikasi | Per service |
| Beban operasional | Rendah | Rendah | Tinggi |

**Eventual consistency** berarti salinan data di beberapa tempat boleh berbeda sebentar, lalu akhirnya sama (dibahas di [F07](../F07-nosql-dan-caching/README.md)). Pada microservices Anda juga akan bertemu **saga**: rangkaian transaksi lokal di beberapa service, dengan langkah kompensasi (tindakan yang membatalkan efek langkah sebelumnya) bila salah satu langkah gagal.

Contohnya begini. Di monolith, "buat booking dan buat tagihan DP" bisa berupa satu transaksi database: dua-duanya jadi atau dua-duanya batal. Setelah `billing` menjadi service dengan database sendiri, jaminan itu hilang. Anda harus menjawab sendiri apa yang terjadi bila booking tersimpan tetapi pembuatan tagihan gagal.

Alasan yang sah untuk microservices umumnya soal **organisasi dan operasi**: beberapa tim perlu rilis tanpa saling menunggu, satu bagian butuh kapasitas yang jauh berbeda, atau satu bagian harus diisolasi dari kegagalan bagian lain. "Supaya rapi" belum cukup, karena kerapian bisa dicapai dengan modul.

Rekomendasi materi ini untuk sistem baru: mulai dari monolith yang terstruktur, perjelas batas modulnya, dan ekstrak service (pindahkan satu modul menjadi service tersendiri) hanya ketika ada alasan yang bisa Anda tulis. Ketiga capstone mengikuti jalur itu.

> [!TIP]
> Catat keputusan seperti ini sebagai **ADR** (Architecture Decision Record): dokumen pendek berisi konteks, pilihan yang dipertimbangkan, keputusan, dan konsekuensinya. Setahun kemudian, tim tahu kenapa sesuatu dipilih dan kapan alasannya tidak berlaku lagi.

### Komunikasi sync dan async

#### Sync: bertanya lalu menunggu

Pada komunikasi **synchronous** (sync), pemanggil mengirim request dan butuh jawaban sebelum bisa melanjutkan alurnya. Dua gaya yang akan Anda temui:

- **REST di atas HTTP:** payload biasanya JSON, mudah dibaca dan dicoba dengan `curl`, umum untuk API publik dan frontend.
- **gRPC:** framework RPC (remote procedure call, memanggil operasi di mesin lain seolah memanggil method). Kontraknya lazim ditulis di file `.proto` memakai Protocol Buffers, lalu kode client dan server di-generate. Payload-nya biner dan dibawa di atas HTTP/2. Sering dipakai antar-service internal. Browser memerlukan varian gRPC-Web, yang umumnya dibantu proxy.

Kata sync di sini berbicara soal **alur interaksi**, bukan soal thread. Kode Anda bisa memakai `async`/`await` untuk menunggu response HTTP tanpa memblokir thread, tetapi secara arsitektur interaksinya tetap sync: tanpa jawaban, request pengguna tidak bisa diselesaikan.

Kelemahan utamanya adalah rantai. Bila A harus memanggil B, request hanya berhasil jika dua-duanya hidup. Dengan asumsi kegagalannya tidak saling berkaitan, dua komponen yang masing-masing tersedia 99% menghasilkan gabungan sekitar 98%. Angka persentase waktu layanan bisa dipakai ini disebut **availability**. Waktu tunggu (latency) panggilan berurutan juga dijumlahkan. Karena itu setiap panggilan lewat jaringan perlu **timeout**, yaitu batas lama menunggu.

#### Async: menitipkan message

Pada komunikasi **asynchronous** (async) lewat messaging, pengirim menaruh message di broker lalu melanjutkan pekerjaannya. Consumer memprosesnya kemudian.

```mermaid
sequenceDiagram
    participant C as Client
    participant A as API booking
    participant Q as Queue
    participant W as Worker
    participant E as Server email
    C->>A: POST /bookings
    A->>Q: publish BookingCreated
    A-->>C: 201 Created
    Q->>W: kirim message
    W->>E: kirim konfirmasi
    W-->>Q: ack
```

Manfaatnya: email yang mati tidak menggagalkan booking, dan lonjakan pekerjaan tertampung di antrean lalu diproses sesuai kemampuan worker. Bila yang ditunda adalah pekerjaan utama request itu sendiri, misalnya membuat laporan besar, API biasanya membalas `202 Accepted` dan menyediakan alamat untuk mengecek statusnya.

Biayanya sama nyatanya:

- **Hasil tidak langsung.** UI harus bisa menampilkan "sedang diproses".
- **Message bisa datang lebih dari sekali.** **Ack** (acknowledgement) adalah tanda dari consumer bahwa message sudah selesai diproses. Bila worker mati sebelum ack sampai, broker mengirim ulang. Jaminan ini disebut **at-least-once delivery**. Consumer harus **idempotent**: memproses message yang sama dua kali tidak menimbulkan efek ganda.
- **Message bisa selalu gagal.** Setelah beberapa percobaan, pindahkan ke **dead-letter queue** (DLQ) agar tidak diulang tanpa akhir, lalu pantau isinya.
- **Urutan tidak selalu terjaga,** terutama bila ada beberapa consumer yang bekerja paralel.
- **Antrean bisa menumpuk.** Bila message terus masuk lebih cepat daripada diproses, antrean makin panjang dan hasil makin lama.

Ada dua pola penyaluran yang perlu dibedakan. Pada **work queue**, satu message dikerjakan oleh salah satu dari beberapa worker. Pada **pub/sub** (publish/subscribe), satu event disalin ke setiap pihak yang berlangganan, misalnya bagian notifikasi dan analitik sama-sama menerima `BookingCreated`.

| Pertanyaan | Condong ke |
|---|---|
| Apakah pengguna butuh jawabannya sekarang? Contoh: slot masih kosong atau tidak | Sync |
| Bolehkah dikerjakan beberapa detik kemudian? Contoh: email konfirmasi | Async |
| Apakah pihak yang dipanggil sering lambat atau mati, dan hasilnya boleh menyusul? | Async |
| Apakah banyak pihak perlu tahu satu kejadian? | Async (pub/sub) |
| Apakah kegagalannya harus langsung membatalkan operasi? | Sync |

### Skalabilitas dan stateless

**Skalabilitas** adalah kemampuan sistem menangani beban yang bertambah dengan menambah sumber daya. Ada dua arah:

- **Vertical scaling** (scale up): memperbesar mesin atau container, dengan CPU dan RAM lebih banyak. Kode biasanya tidak perlu berubah. Ada batas ukuran, dan satu mesin tetap satu titik kegagalan.
- **Horizontal scaling** (scale out): menambah jumlah instance di belakang load balancer. Kapasitas bisa naik turun mengikuti beban, dan satu instance mati tidak langsung mematikan layanan. Syaratnya, aplikasi harus siap.

Syarat itu bernama **stateless**: instance tidak menyimpan data yang dibutuhkan request berikutnya di memory atau disk lokalnya. Datanya tetap ada, hanya pindah ke **backing service**, yaitu layanan pendukung yang diakses lewat jaringan seperti database, Redis, atau object storage. Instance pun bisa saling menggantikan. Stateless di sini menyangkut cara aplikasi menyimpan data, berbeda dari HTTP yang stateless sebagai protokol ([F04](../F04-cara-kerja-internet-dan-web/README.md)).

```mermaid
flowchart LR
    LB[Load balancer] --> A[Instance A]
    LB --> B[Instance B]
    A --> S[(Store bersama)]
    B --> S
```

Contoh state yang sering tertinggal tanpa disadari: session login di memory, penghitung rate limit, file upload di folder lokal, penghitung nomor antrean, dan cache lokal yang diharapkan sama di semua instance. Satu lagi yang mirip: job terjadwal yang jalan di setiap instance sehingga pengingat terkirim dua kali.

Load balancer bisa diatur agar pengguna selalu diarahkan ke instance yang sama (sticky session). Cara ini menutupi gejala, bukan menyembuhkan: saat instance itu mati atau di-deploy ulang, datanya tetap hilang.

Menambah instance API juga memindahkan tekanan ke bawah. Sepuluh instance berarti lebih banyak koneksi dan query ke database yang sama. Memperbesar mesin database sering menjadi langkah awal, sedangkan teknik menyebar bebannya dibahas di modul performance tiap track. Ukur dulu di mana bottleneck-nya sebelum menambah apa pun.

### 12-factor app

**12-factor app** adalah daftar dua belas prinsip untuk membangun aplikasi yang mudah di-deploy dan di-scale. Asalnya dari pengalaman tim di platform Heroku. Perlakukan sebagai daftar periksa, bukan hukum.

| Faktor | Maksudnya dalam bahasa sehari-hari |
|---|---|
| 1. Codebase | Satu codebase di version control, di-deploy ke banyak environment ([F03](../F03-git-dan-github/README.md)) |
| 2. Dependencies | Semua dependency dinyatakan eksplisit, tidak mengandalkan yang kebetulan terpasang |
| 3. Config | Nilai yang berbeda antar-environment disimpan di environment, bukan di kode |
| 4. Backing services | Database, queue, dan cache diperlakukan sebagai sumber daya yang bisa diganti lewat konfigurasi |
| 5. Build, release, run | Tahap build, penggabungan dengan config, dan eksekusi dipisah |
| 6. Processes | Aplikasi berjalan sebagai proses stateless |
| 7. Port binding | Aplikasi membuka port sendiri dan melayani dari sana |
| 8. Concurrency | Kapasitas ditambah dengan menambah proses |
| 9. Disposability | Proses cepat menyala dan berhenti dengan rapi |
| 10. Dev/prod parity | Environment development semirip mungkin dengan production |
| 11. Logs | Log diperlakukan sebagai aliran ke stdout, platform yang mengumpulkannya |
| 12. Admin processes | Tugas seperti migration dijalankan sebagai proses sekali jalan |

Kata **environment** di tabel berarti tempat aplikasi dijalankan beserta pengaturannya, misalnya laptop Anda (development) dan server yang dipakai pelanggan (production).

Faktor 3 paling cepat terasa. Aplikasi membaca konfigurasi dari environment variable ([F02](../F02-terminal-dan-lingkungan-kerja/README.md)) dan **gagal saat start** bila nilainya salah:

```javascript
// File: src/config.mjs
// Konfigurasi dibaca dari environment variable dan divalidasi saat start.
export function readConfig(env) {
  const port = Number(env.PORT ?? '3000');
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`PORT tidak valid: "${env.PORT}"`);
  }
  return { port, instanceName: env.INSTANCE_NAME ?? `instance-${port}` };
}
```

Gagal saat start jauh lebih baik daripada gagal pada request pertama pukul dua pagi. Function ini menerima `env` sebagai parameter, sehingga test tidak perlu mengubah environment sungguhan.

Untuk menilai sebuah aplikasi, periksa faktornya satu per satu dan tunjukkan buktinya di kode. Berikut penilaian server draf yang Anda jalankan di bagian Praktik:

| Faktor | Hasil | Bukti dan alasannya |
|---|---|---|
| 3. Config | Memenuhi | Port dibaca `readConfig` dari environment, sehingga kode yang sama bisa jalan di port berbeda |
| 6. Processes | Belum | `src/main.mjs` menyimpan draf di memory, sehingga hilang saat restart dan tidak terlihat instance lain |
| 11. Logs | Sebagian | Pesan start ditulis ke stdout, jadi aplikasi tidak perlu mengurus file log. Request dan error belum dicatat |

> [!CAUTION]
> **Keamanan:** menaruh konfigurasi di environment tidak otomatis membuat secret aman. Environment variable bisa ikut tercetak di log atau laporan diagnostik. Di production, kelola secret dengan secret manager ([F09](../F09-dasar-keamanan-aplikasi-web/README.md)) dan jangan pernah mencetak seluruh environment.

### Bagaimana fondasi ini dipakai di tiga track

Ketiga track mengajarkan konsep yang sama dengan ekosistem dan domain yang berbeda. Tabel berikut merangkum rencana di spesifikasi tiga capstone: [Mini ERP Manufaktur](../../01-aspnet-core/capstone-erp-manufaktur/README.md) (ASP.NET Core), [Mini Core Banking](../../02-spring-boot/capstone-core-banking/README.md) (Spring Boot), dan [SaaS Booking Multi-tenant](../../03-nestjs/capstone-saas-booking/README.md) (NestJS). Anda tidak perlu memahami semua istilahnya sekarang.

| Fondasi | ERP Manufaktur | Core Banking | SaaS Booking |
|---|---|---|---|
| F01 Komputer & program | Runtime CLR | Runtime JVM, thread | Runtime V8, event loop |
| F02 Terminal | `dotnet` CLI, konfigurasi per environment | Build Java, konfigurasi per profile | `pnpm`, file `.env` lokal |
| F03 Git & GitHub | Pull request, CI, ADR | Pull request, CI, ADR | Pull request, CI, ADR |
| F04 Internet & web | Webhook ekspedisi, gateway YARP | REST, ISO 8583 di atas TCP | Subdomain per tenant, webhook |
| F05 REST API | Dokumen bisnis, `Idempotency-Key` ke PJAP | Transaksi idempotent, Open API | Slot dan booking, `Idempotency-Key` |
| F06 SQL | SQL Server: stok dan transaksi | PostgreSQL: jurnal dan locking | PostgreSQL: constraint anti-bentrok, RLS |
| F07 NoSQL & cache | Redis untuk master data dan stok | Cache parameter produk, saldo tidak di-cache | Redis untuk ketersediaan slot, MongoDB untuk activity log |
| F08 Docker | Container, Azure Container Apps | Container, Kubernetes | Container, Cloud Run |
| F09 Keamanan | SSO, approval, audit trail | Enkripsi NIK, maker-checker | Isolasi data antar-tenant |

Beberapa singkatan: PJAP adalah penyedia jasa aplikasi perpajakan (disimulasikan di capstone), RLS (Row-Level Security) membuat database menyaring baris per tenant, dan maker-checker berarti orang yang mengajukan berbeda dari orang yang menyetujui. Perhatikan bahwa ERP memakai SQL Server, jadi sebagian sintaks SQL berbeda dari latihan PostgreSQL di F06 walaupun konsepnya sama.

Peta komponennya juga sejajar:

| Komponen | ERP Manufaktur | Core Banking | SaaS Booking |
|---|---|---|---|
| Queue atau broker | RabbitMQ lokal, Azure Service Bus di cloud | Apache Kafka | BullMQ di Redis, NATS |
| Object storage | Azure Blob (Azurite lokal) | SeaweedFS (API S3) | SeaweedFS (API S3) |
| Contoh komunikasi sync | gRPC ke service Inventory | REST ke simulator BI-FAST | REST dan GraphQL dari client |
| Arah arsitektur | Modular monolith, satu service diekstrak | Modular monolith, service notifikasi diekstrak | Modular monolith, service notifikasi dan billing diekstrak |

Perhatikan pilihan service pertama yang diekstrak di Core Banking. Notifikasi dipilih karena hanya menerima event, sehingga risikonya paling kecil. Memisahkan rekening dari transaksi justru paling berisiko, karena saldo dan jurnal yang tadinya diubah dalam satu transaksi database akan membutuhkan saga.

## Praktik

Dua simulasi kecil dengan Node.js, tanpa package tambahan. Anda belum perlu menguasai JavaScript: fokus pada perilaku dan keluarannya. Bila Node.js belum terpasang, baca hasilnya dulu dan kembali setelah menyelesaikan [SETUP.md](../../SETUP.md).

### Langkah 1 · Melihat state lokal merusak horizontal scaling

Dari root repository, masuk ke folder kode:

```powershell
Set-Location .\00-fondasi\F10-peta-arsitektur-backend\kode
node --version
```

Server contoh menerima **store** (tempat penyimpanan data) dari luar, tidak membuatnya sendiri. Teknik menerima dependency dari luar ini disebut dependency injection, dan menjadi tulang punggung ketiga framework.

```javascript
// File: src/draft-server.mjs
import { createServer } from 'node:http';

// Store diterima dari luar, sehingga server tidak peduli di mana data disimpan.
export function createDraftServer({ instanceName, store }) {
  // ...
}
```

Demo menyalakan dua server dan mengirim request bergiliran, seperti load balancer round-robin (membagi request secara berurutan ke tiap instance):

```powershell
node .\src\demo-stateless.mjs
```

```text

== Stateful: store di memory tiap instance
POST potong-rambut -> A: potong-rambut
POST creambath -> B: creambath
GET draf -> A: potong-rambut
GET draf -> B: creambath

== Stateless: store dipakai bersama
POST potong-rambut -> A: potong-rambut
POST creambath -> B: potong-rambut, creambath
GET draf -> A: potong-rambut, creambath
GET draf -> B: potong-rambut, creambath
```

Pada percobaan pertama, isi draf bergantung pada instance mana yang kebetulan menjawab. Inilah "data hilang secara acak" dari cerita salon. Pada percobaan kedua, kedua instance memberi jawaban yang sama.

"Store bersama" di demo hanyalah satu object di dalam satu proses. Di aplikasi nyata perannya dipegang database atau Redis.

### Langkah 2 · Dua proses sungguhan

Buka dua terminal di folder `kode`. Di terminal pertama:

```powershell
$env:PORT = '3001'
node .\src\main.mjs
```

```text
{"level":"info","msg":"server siap","instanceName":"instance-3001","port":3001}
```

Di terminal kedua, jalankan hal yang sama dengan `$env:PORT = '3002'`. Kodenya sama, konfigurasinya berbeda. Lalu di terminal ketiga:

```powershell
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:3001/drafts/d1 -ContentType 'application/json' -Body '{"service":"potong-rambut"}' | ConvertTo-Json -Compress
Invoke-RestMethod -Uri http://127.0.0.1:3002/drafts/d1 | ConvertTo-Json -Compress
```

```text
{"instance":"instance-3001","services":["potong-rambut"]}
{"instance":"instance-3002","services":[]}
```

Instance kedua tidak tahu apa-apa soal draf tadi, karena dua proses tidak berbagi memory ([F01](../F01-cara-kerja-komputer-dan-program/README.md)). Hentikan kedua server dengan `Ctrl+C`. Variabel `$env:PORT` bertahan selama terminal terbuka, jadi hapus dengan `Remove-Item Env:PORT` bila perlu. Bila server gagal start dengan error `EADDRINUSE`, port itu sedang dipakai proses lain: pilih angka port lain dan sesuaikan URL-nya.

### Langkah 3 · Sync dibanding async

```javascript
// File: src/booking.mjs
// Dua cara memberi tahu pelanggan setelah booking dibuat.

// Sync: booking menunggu email. Email gagal, request ikut gagal.
export async function createBookingSync({ bookings, emailSender }, booking) {
  bookings.push(booking);
  await emailSender.send(booking.email, `Booking ${booking.id} diterima`);
  return { status: 201 };
}

// Async: booking hanya menaruh message, worker yang mengirim email.
export async function createBookingAsync({ bookings, queue }, booking) {
  bookings.push(booking);
  queue.publish({ id: `evt-${booking.id}`, bookingId: booking.id, email: booking.email });
  return { status: 201 };
}
```

```powershell
node .\src\demo-queue.mjs
```

```text
== Sync, server email mati
request gagal: server email tidak merespons
booking tersimpan: 1 (padahal client melihat error)

== Async, server email mati
response: 201, message di queue: 1
email pulih, worker jalan: 1 email terkirim

== Ack hilang: worker crash setelah email terkirim
email terkirim untuk satu booking: 2
```

Bagian pertama lebih buruk daripada sekadar gagal: booking sudah tersimpan, tetapi pelanggan mengira belum, lalu mencoba lagi. Bagian terakhir menunjukkan harga async: satu booking menghasilkan dua email. Anda memperbaikinya di Latihan 4.

Aturan retry dan DLQ pada queue contoh hanya beberapa baris:

```javascript
// File: src/queue.mjs
// ...
        try {
          await handler(delivery.message, delivery.attempt);
        } catch {
          if (delivery.attempt >= maxAttempts) deadLetters.push(delivery.message);
          else pending.push(delivery);
        }
// ...
```

Queue ini mainan: tidak ada jeda antar-percobaan dan isinya hilang saat proses berhenti.

### Menjalankan dan menguji

```powershell
node --test
```

Hasil yang diharapkan (baris ringkasan di akhir keluaran, sebagian baris dihilangkan):

```text
ℹ tests 9
ℹ pass 9
ℹ fail 0
```

## Konvensi & best practice production

**Mulai dari komponen paling sedikit.** API dan satu database relasional sudah menjawab banyak kebutuhan. Tambahkan cache, queue, atau service baru ketika ada masalah yang terukur, dan tulis alasannya di ADR.

**Beri timeout pada panggilan jaringan.** Retry hanya untuk operasi yang aman diulang, dengan jeda yang makin panjang dan jumlah yang dibatasi. Retry tanpa batas ke service yang sedang kesulitan memperparah keadaan.

**Sediakan health check.** Ini endpoint yang melaporkan kondisi aplikasi untuk load balancer atau orchestrator (alat yang menjalankan, memantau, dan mengganti container secara otomatis, misalnya Kubernetes). Bedakan "proses masih sehat atau perlu di-restart" (liveness) dari "siap menerima trafik" (readiness).

**Bawa correlation ID.** Ini satu ID per request yang diteruskan ke semua log, panggilan, dan message. Tanpanya, menelusuri satu booking lintas API dan worker berarti menebak berdasarkan jam kejadian.

> [!IMPORTANT]
> **Di production:** pasang observability sejak awal, jangan menunggu insiden pertama. Minimal: log terstruktur (tiap catatan punya field tetap, misalnya JSON, sehingga bisa disaring) ke stdout, metric error rate dan latency, panjang queue serta isi DLQ, dan alert yang sampai ke orang yang bisa bertindak.

**Cari single point of failure,** yaitu satu komponen yang bila mati menghentikan seluruh layanan. Dua instance API tidak banyak berarti bila database, broker, atau gateway hanya satu dan tidak ada rencana pemulihan.

**Pastikan message tidak hilang diam-diam.** Queue baru bisa diandalkan bila broker dikonfigurasi menyimpan message secara persisten dan producer menerima konfirmasi bahwa message sudah diterima.

## Kesalahan umum (anti-pattern)

### 1. Menyimpan state di memory instance

```javascript
// File: src/main.mjs
// Sengaja stateful: setiap proses membuat store-nya sendiri.
const server = createDraftServer({ instanceName, store: createDraftStore() });
```

Akibatnya: berjalan sempurna di laptop dengan satu proses, lalu data "hilang acak" setelah ada instance kedua, dan hilang total setiap instance di-restart.

Perbaikannya, instance menerima store yang hidup di luar dirinya:

```javascript
// File: src/demo-stateless.mjs
const sharedStore = createDraftStore();
await run('Stateless: store dipakai bersama', sharedStore, sharedStore);
```

Di production, `sharedStore` diganti implementasi yang memakai database atau Redis dengan method yang sama.

> [!WARNING]
> **Jebakan:** memindahkan state ke Redis atau database belum cukup bila operasinya baca-ubah-tulis dalam dua langkah. Dua instance bisa membaca nilai lama yang sama lalu saling menimpa (race condition, lihat [F01](../F01-cara-kerja-komputer-dan-program/README.md)). Pakai operasi atomik di pemilik data, seperti `INCR`, transaksi dengan locking yang tepat, atau unique constraint.

### 2. Menyimpan data lalu publish sebagai dua langkah terpisah

Function `createBookingAsync` di atas punya celah ini:

```javascript
// File: src/booking.mjs
bookings.push(booking);
queue.publish({ id: `evt-${booking.id}`, bookingId: booking.id, email: booking.email });
```

Akibatnya: bila proses mati atau broker tidak terjangkau setelah booking tersimpan, event tidak pernah terkirim, dan tidak ada yang otomatis mencobanya lagi. Masalah ini disebut dual write.

Perbaikan yang umum adalah **outbox pattern**: event ditulis ke tabel outbox dalam transaksi yang sama dengan data, lalu proses terpisah (disebut relay) meneruskannya ke broker.

```text
// Pseudo-code, tidak untuk dijalankan
BEGIN TRANSACTION
  INSERT booking
  INSERT outbox_event (BookingCreated)
COMMIT
-- proses relay: baca outbox -> publish -> tandai terkirim
```

Relay bisa mengirim event yang sama lebih dari sekali, sehingga consumer tetap harus idempotent.

### 3. Microservices yang tetap terikat (distributed monolith)

```text
// Pseudo-code, tidak untuk dijalankan
POST /bookings
  -> booking-service  HTTP -> customer-service
                      HTTP -> catalog-service
                      HTTP -> billing-service  HTTP -> notification-service
```

Akibatnya: semua service harus hidup agar satu booking berhasil, latency menumpuk, dan perubahan kecil sering menuntut rilis bersamaan. Anda membayar biaya microservices tanpa mendapat manfaatnya.

Perbaikannya: gabungkan bagian yang selalu berubah bersama menjadi modul dalam satu aplikasi, dan ubah pekerjaan yang boleh menyusul, seperti notifikasi, menjadi async.

### 4. Menanam konfigurasi di kode

```javascript
// Pseudo-code, tidak untuk dijalankan
const databaseUrl = 'postgres://salon:ganti-dengan-secret-anda@db.salon.test/salon';
```

Akibatnya: pindah environment berarti mengubah kode, dan password sungguhan yang ditulis begini ikut tersimpan di riwayat Git, tempat yang sulit dibersihkan. Perbaikannya adalah pola `readConfig` di atas: baca dari environment, validasi saat start, dan commit hanya `.env.example` berisi placeholder.

## Di dunia nyata

Di sistem internal korporasi seperti ERP, penggunanya terbatas dan dikenal, sedangkan aturan bisnisnya padat dan saling terkait. Modular monolith sering pas, dengan queue untuk dokumen, email, dan integrasi ke sistem luar atau sistem lama.

Di perbankan, kebenaran data didahulukan daripada pendeknya jalur. Anda akan sering melihat idempotency, audit trail, rekonsiliasi (mencocokkan dua catatan yang seharusnya sama), dan status "belum diketahui" untuk transfer yang timeout. Timeout tidak berarti gagal: pihak lain mungkin sudah memprosesnya.

Di startup SaaS, tim kecil harus bergerak cepat dengan biaya hemat. Godaan yang sering muncul adalah meniru arsitektur perusahaan raksasa. Satu aplikasi stateless di atas layanan terkelola (managed service, yang server-nya diurus penyedia cloud) biasanya membawa Anda cukup jauh.

Dalam design review atau wawancara, jawaban "tergantung" baru bernilai bila diikuti "tergantung pada apa": berapa beban yang diperkirakan, apa akibat data basi, siapa yang akan mengoperasikan, dan seberapa mahal mengubah keputusan ini nanti.

## Latihan

Latihan 1, 2, dan 5 tidak membutuhkan kemampuan menulis JavaScript. Latihan 3 dan 4 membutuhkannya, dan itu tidak diajarkan di modul ini. Bila Anda belum bisa, tulis dulu desainnya dengan kalimat biasa (data apa disimpan di mana, dan apa yang terjadi bila langkahnya gagal), lalu baca solusinya dan jalankan test-nya dengan `node --test` di folder solusi.

Bila ingin mengerjakan kodenya, salin dulu folder `kode` agar contoh asli tetap utuh. Dari folder modul ini:

```powershell
Copy-Item -Recurse .\kode $HOME\latihan-f10
Set-Location $HOME\latihan-f10
```

Pakai file di folder `test` sebagai contoh bentuk test: `test(...)` memberi nama satu skenario, dan `assert.equal(hasil, harapan)` menggagalkannya bila kedua nilai berbeda.

1. **[Dasar]** Klinik gigi fiktif ingin pasien membuat janji temu online tanpa bentrok, admin mengunggah foto rontgen, dan pengingat email terkirim sehari sebelumnya. Hanya satu klinik, puluhan pasien per hari. Gambar peta komponennya di kertas, atau dengan Mermaid (sintaks diagram berbasis teks; contohnya bisa Anda lihat di sumber file materi ini).
   - *Kriteria selesai:* diagram maksimal 12 node (kotak), setiap komponen dikaitkan ke satu kebutuhan, dan minimal satu komponen sengaja tidak dipakai beserta alasannya. Bandingkan dengan [solusi](solusi/latihan-1/README.md).
2. **[Dasar]** Request booking memanggil payment lalu email secara berurutan. Ketiga service (booking, payment, email) masing-masing tersedia 99,9%, dengan latency 40 ms, 300 ms, dan 500 ms. Hitung availability gabungan (kalikan dalam bentuk desimal, misalnya 0,99 × 0,99), menit gangguan per 30 hari ((1 − availability) × 30 × 24 × 60), dan total latency. Ulangi setelah email dipindah ke queue.
   - *Kriteria selesai:* Anda punya dua baris hasil, bisa menjelaskan kenapa angka dikalikan atau dijumlahkan, dan menyebut satu hal yang tidak diperhitungkan rumus itu. Cek di [solusi](solusi/latihan-2/README.md).
3. **[Menengah]** `src/ticket-counter.mjs` menyimpan nomor antrean di memory. Tulis test yang membuktikan dua instance memberi nomor yang sama, lalu ubah desainnya agar stateless.
   - *Kriteria selesai:* 100 pengambilan nomor lewat dua instance menghasilkan 100 nomor unik, dan instance baru melanjutkan urutan. Bandingkan dengan test di [solusi](solusi/latihan-3/README.md).
4. **[Menengah]** Buat handler di `src/notification-handler.mjs` idempotent berdasarkan `message.id`. Bila handler Anda butuh dependency baru (misalnya store pencatat ID), sesuaikan juga pemanggilnya di `src/demo-queue.mjs` dan `test/queue.test.mjs`. Test "handler naif mengirim dua email" memang harus berubah, karena sekarang harapannya satu email.
   - *Kriteria selesai:* message yang sama dua kali hanya mengirim satu email, dan kegagalan kirim tidak menandai message sebagai selesai. Tuliskan juga satu skenario yang masih bisa menghasilkan email hilang atau ganda. Bandingkan dengan [solusi](solusi/latihan-4/README.md).
5. **[Tantangan]** Sebuah koperasi simpan pinjam fiktif punya empat developer, sekitar 200 pengguna internal, serta modul anggota, simpanan, pinjaman, dan laporan. Pencairan pinjaman mengubah dua modul sekaligus, dan laporan akhir bulan memperlambat transaksi harian. Tulis ADR satu halaman: monolith, modular monolith, atau microservices?
   - *Kriteria selesai:* ADR memuat konteks, tiga pilihan, keputusan, konsekuensi negatif dari pilihan Anda, dan syarat terukur untuk meninjaunya lagi. Bandingkan dengan [contoh](solusi/latihan-5/README.md).

## Ringkasan

- Setiap komponen menjawab satu masalah dan membawa biaya. Tambahkan karena kebutuhan, bukan karena populer.
- Database menjadi source of truth, cache adalah salinan yang boleh basi, queue menunda pekerjaan, dan object storage menyimpan file.
- Mulai dari monolith yang terstruktur. Modular monolith memberi batas tegas tanpa biaya jaringan. Microservices dibayar dengan kerumitan operasional dan konsistensi data.
- Sync dipakai bila jawabannya dibutuhkan sekarang. Async melonggarkan keterikatan waktu, tetapi menuntut consumer idempotent, DLQ, dan pemantauan antrean.
- Horizontal scaling membutuhkan proses stateless. State pindah ke backing service dan diubah dengan operasi atomik.
- 12-factor app adalah daftar periksa, antara lain konfigurasi di environment, proses stateless, dan log ke stdout.
- F01–F09 muncul di ketiga track. Yang berbeda adalah ekosistem, domain, dan prioritas trade-off.

## Referensi resmi

- [The Twelve-Factor App](https://12factor.net/)
- [Common web application architectures (Microsoft)](https://learn.microsoft.com/en-us/dotnet/architecture/modern-web-apps-azure/common-web-application-architectures)
- [Microservices architecture style (Azure Architecture Center)](https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/microservices)
- [Spring Modulith: fundamentals](https://docs.spring.io/spring-modulith/reference/fundamentals.html)
- [Gateway Routing pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/gateway-routing)
- [Queue-Based Load Leveling pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/queue-based-load-leveling)
- [Asynchronous Request-Reply pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/asynchronous-request-reply)
- [Saga design pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/saga)
- [Transactional Outbox pattern (contoh dengan Azure Cosmos DB)](https://learn.microsoft.com/en-us/azure/architecture/databases/guide/transactional-out-box-cosmos)
- [RabbitMQ: consumer acknowledgements and publisher confirms](https://www.rabbitmq.com/docs/confirms)
- [Introduction to gRPC](https://grpc.io/docs/what-is-grpc/introduction/)
- [gRPC over HTTP/2: spesifikasi protokol](https://github.com/grpc/grpc/blob/master/doc/PROTOCOL-HTTP2.md)
- [gRPC-Web basics](https://grpc.io/docs/platforms/web/basics/)
- [OpenTelemetry: observability primer](https://opentelemetry.io/docs/concepts/observability-primer/)
- [Kubernetes: horizontal pod autoscaling](https://kubernetes.io/docs/concepts/workloads/autoscaling/horizontal-pod-autoscale/)
- [Kubernetes: liveness, readiness, and startup probes](https://kubernetes.io/docs/concepts/workloads/pods/probes/)
- [Node.js 26: test runner](https://nodejs.org/docs/latest-v26.x/api/test.html)

---

← [F09 · Dasar keamanan aplikasi web](../F09-dasar-keamanan-aplikasi-web/README.md) · [Fondasi](../README.md) · [Silabus](../../SILABUS.md)
