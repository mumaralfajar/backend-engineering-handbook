# Track NestJS (TypeScript)

> **Profil industri:** Startup teknologi, SaaS, agensi digital, software house · **Capstone:** [SaaS Booking Multi-tenant](capstone-saas-booking/README.md) · **Estimasi:** ±392 jam (track + capstone), ±435 jam termasuk fondasi

Track ini membawa Anda dari nol, bahkan sebelum pernah menulis TypeScript, sampai mampu membangun, mengamankan, mengoperasikan, dan men-deploy backend SaaS multi-tenant yang siap production dengan NestJS. Anda tidak perlu membaca track ASP.NET Core atau Spring Boot lebih dulu.

---

## Apa itu NestJS

**NestJS** adalah framework backend untuk Node.js yang ditulis dengan TypeScript. Node.js sendiri hanyalah runtime: ia menjalankan JavaScript di luar browser, tetapi tidak menentukan bagaimana aplikasi besar sebaiknya disusun. Library minimalis seperti Express memberi kebebasan penuh, dan kebebasan itu sering berakhir dengan struktur project yang berbeda di setiap tim, bahkan di setiap folder.

NestJS hadir untuk mengisi kekosongan itu. Ia **opinionated**: menyediakan struktur baku berupa module, controller, dan provider, dilengkapi dependency injection (DI), decorator, dan request pipeline yang jelas (middleware, guard, interceptor, pipe, exception filter). Developer yang pernah memakai Angular, Spring, atau ASP.NET Core akan merasa familier, karena memang konsep-konsep itulah yang dibawa ke ekosistem Node.js.

### Sejarah singkat

- **2017:** NestJS dirilis sebagai project open source berlisensi MIT oleh Kamil Myśliwiec. Arsitekturnya banyak terinspirasi Angular, terutama module dan dependency injection berbasis decorator.
- **Tahun-tahun berikutnya:** ekosistem resmi tumbuh menjadi paket `@nestjs/*` untuk configuration, GraphQL, WebSocket, microservices, CQRS, scheduling, testing, dan Swagger/OpenAPI. Selain Express sebagai platform default, NestJS mendukung Fastify lewat adapter.
- **NestJS 12 (baseline materi ini):** core beralih ke ESM dengan tetap menjaga kompatibilitas CommonJS, mendukung validasi berbasis Standard Schema (mis. Zod), dan memakai Vitest sebagai test runner default untuk project ESM.

### Posisi di ekosistem Node.js

Di dunia Node.js ada spektrum pilihan. Di satu sisi ada library minimalis seperti Express, Fastify, dan Hono yang ringan tetapi membiarkan Anda menyusun semuanya sendiri. Di sisi lain ada framework terstruktur, dan di kategori inilah NestJS menjadi salah satu pilihan paling populer untuk backend TypeScript. NestJS tidak menggantikan Express atau Fastify. Ia berjalan **di atas** keduanya dan menambahkan struktur, DI, serta konvensi.

> [!NOTE]
> NestJS bukan satu-satunya cara serius membangun backend di Node.js. Banyak tim production tetap memakai Express atau Fastify langsung. Track ini memilih NestJS karena strukturnya cocok untuk mengajarkan konvensi, arsitektur, dan kerja tim, dan karena polanya mudah dibandingkan dengan dua track lain.

---

## Profil industri dan peran pekerjaan

NestJS banyak dijumpai di **startup teknologi, perusahaan SaaS, agensi digital, dan software house**. Alasannya praktis: satu bahasa (TypeScript) dipakai di frontend dan backend, sehingga tim kecil bisa bergerak cepat, berbagi type, dan memindahkan developer antar-project dengan mudah. Software house dan agensi yang menggarap banyak project klien juga diuntungkan oleh struktur NestJS yang seragam, karena project yang diserahterimakan tetap mudah dipahami tim berikutnya.

Ada dua nuansa penting:

- **Korporasi besar juga memakai NestJS**, terutama sebagai **BFF (Backend for Frontend)**, yaitu lapisan API khusus yang melayani satu jenis client (aplikasi mobile atau web) dan menggabungkan data dari banyak service di belakangnya. NestJS juga dipakai untuk layanan integrasi ringan. Sistem inti di korporasi tersebut sering tetap berjalan di Java atau .NET.
- **Node.js unggul untuk beban I/O-bound** seperti API, real-time, dan integrasi yang banyak menunggu database atau layanan lain. Untuk **beban CPU-bound** berat (pemrosesan gambar, kalkulasi besar, kompresi), event loop bisa tersumbat. Materi membahas worker threads dan kapan beban seperti itu lebih baik dipindahkan ke layanan atau bahasa lain.

Pembagian industri di atas adalah kecenderungan pasar di Indonesia, bukan aturan.

**Peran yang relevan dengan track ini:**

| Peran | Fokus pekerjaan sehari-hari |
|---|---|
| Backend Engineer (Node.js/NestJS) | REST/GraphQL API, database, queue, integrasi pihak ketiga |
| Fullstack Engineer (TypeScript) | Backend NestJS bersama frontend React/Next.js atau sejenisnya |
| BFF / API Engineer | Lapisan API untuk aplikasi mobile/web di atas service internal |
| Integration Engineer di agensi/software house | Payment gateway, WhatsApp, webhook, sistem klien yang sudah ada |
| Product Engineer di SaaS | Multi-tenancy, billing berlangganan, fitur per plan, real-time dashboard |

---

## Apa yang Anda kuasai di akhir track

Setelah menyelesaikan track ini beserta capstone-nya, Anda mampu:

1. Menulis TypeScript dengan `strict: true` tanpa bergantung pada `any`, termasuk generics, discriminated union, dan async/await, serta menjelaskan cara kerja event loop.
2. Membangun REST API NestJS lengkap dengan validasi (Standard Schema/Zod dan class-validator), format error RFC 9457, dokumentasi OpenAPI, dan versioning.
3. Memodelkan data dengan Prisma di PostgreSQL, menulis migration, menghindari N+1, dan menangani transaksi serta concurrency, termasuk mencegah double-booking dengan constraint database.
4. Mengamankan API dengan JWT, refresh token rotation, Keycloak (OIDC), dan otorisasi berbasis role/atribut per tenant dengan CASL.
5. Menerapkan multi-tenancy dengan PostgreSQL Row-Level Security dan menjelaskan trade-off-nya terhadap schema-per-tenant.
6. Menjalankan background job dan pesan asinkron dengan BullMQ dan Nest microservices transport, lengkap dengan retry, outbox, dan idempotent consumer.
7. Menulis unit test dan integration test dengan Vitest, Supertest, dan Testcontainers yang berjalan di CI.
8. Menyusun aplikasi sebagai modular monolith, lalu mengekstrak service saat memang dibutuhkan.
9. Mengemas aplikasi ke container, menyiapkan pipeline CI/CD, memasang observability (OpenTelemetry, Pino), dan men-deploy ke Kubernetes serta GCP Cloud Run (termasuk serverless).
10. Mengintegrasikan Midtrans/Xendit, WhatsApp Business Platform, dan fitur AI (tool calling, RAG) ke dalam aplikasi.

---

## Stack dan versi

Versi persis dicek ulang di awal setiap fase penulisan. Fitur dari versi setelah baseline dibahas dalam callout *Yang baru di versi berikutnya*.

| Aspek | Pilihan di track ini | Dokumentasi resmi |
|---|---|---|
| Runtime | Node.js 26 LTS | [nodejs.org/docs](https://nodejs.org/docs/latest/api/) |
| Bahasa | TypeScript (versi stabil terbaru) | [typescriptlang.org/docs](https://www.typescriptlang.org/docs/) |
| Framework | NestJS 12 (platform Express; adapter Fastify) | [docs.nestjs.com](https://docs.nestjs.com/) |
| Package manager | pnpm | [pnpm.io](https://pnpm.io/) |
| Validasi | Standard Schema (Zod) untuk kode baru; class-validator untuk codebase lama | [standardschema.dev](https://standardschema.dev/) · [zod.dev](https://zod.dev/) |
| Database utama | PostgreSQL (+ Row-Level Security) | [postgresql.org/docs](https://www.postgresql.org/docs/current/) |
| Database dokumen | MongoDB (activity log & analitik) | [mongodb.com/docs](https://www.mongodb.com/docs/) |
| Data access | Prisma 7 (utama), TypeORM (pembanding) | [prisma.io/docs](https://www.prisma.io/docs) · [typeorm.io](https://typeorm.io/) |
| Cache | Redis | [redis.io/docs](https://redis.io/docs/latest/) |
| Background job & queue | BullMQ, `@nestjs/schedule` | [docs.bullmq.io](https://docs.bullmq.io/) |
| Messaging | Nest microservices transport (NATS/RabbitMQ) | [docs.nats.io](https://docs.nats.io/) · [rabbitmq.com/docs](https://www.rabbitmq.com/docs) |
| Auth | Passport/JWT, Keycloak, CASL | [passportjs.org](https://www.passportjs.org/) · [keycloak.org](https://www.keycloak.org/documentation) · [casl.js.org](https://casl.js.org/) |
| HTTP client & resilience | `fetch` bawaan Node, `@nestjs/axios`, cockatiel | [cockatiel (GitHub)](https://github.com/connor4312/cockatiel) |
| Real-time | Socket.IO gateway + Redis adapter, SSE | [socket.io/docs](https://socket.io/docs/v4/) |
| GraphQL | `@nestjs/graphql` (code-first) | [docs.nestjs.com/graphql](https://docs.nestjs.com/graphql/quick-start) |
| gRPC & gateway | Nest microservices transport gRPC, API gateway ringan dengan NestJS | [docs.nestjs.com/microservices/grpc](https://docs.nestjs.com/microservices/grpc) |
| Testing | Vitest, Supertest, Testcontainers | [vitest.dev](https://vitest.dev/) · [supertest (npm)](https://www.npmjs.com/package/supertest) · [node.testcontainers.org](https://node.testcontainers.org/) |
| Observability | OpenTelemetry, Pino | [opentelemetry.io (JS)](https://opentelemetry.io/docs/languages/js/) · [getpino.io](https://getpino.io/) |
| Local dev | Docker Compose | [docs.docker.com/compose](https://docs.docker.com/compose/) |
| Cloud | GCP: Cloud Run, Cloud SQL, Pub/Sub, Secret Manager; Terraform; serverless | [cloud.google.com/run/docs](https://cloud.google.com/run/docs) · [Terraform](https://developer.hashicorp.com/terraform/docs) |
| AI/LLM | Vercel AI SDK / LangChain.js | [ai-sdk.dev](https://ai-sdk.dev/docs) · [LangChain.js](https://docs.langchain.com/oss/javascript/langchain/overview) |
| Integrasi lokal | Midtrans/Xendit, WhatsApp Business Platform | [docs.midtrans.com](https://docs.midtrans.com/) · [docs.xendit.co](https://docs.xendit.co/) · [WhatsApp Business Platform](https://developers.facebook.com/docs/whatsapp) |
| Legacy | Migrasi bertahap Express/JavaScript → NestJS/TypeScript | [expressjs.com](https://expressjs.com/) |
| IDE | VS Code atau WebStorm | [code.visualstudio.com/docs](https://code.visualstudio.com/docs) |

---

## Peta track

| Bagian | Modul | Estimasi | Fase penulisan |
|---|---|---|---|
| [00 · Fondasi bersama](../00-fondasi/README.md) (lintas track) | 10 (F01–F10) | ±43 jam | Fase 1 |
| [Bagian I · Bahasa dari nol (TypeScript)](bagian-1-bahasa-typescript/README.md) | 16 (01–16) | ±69 jam | Fase 2 |
| [Bagian II · Fondasi framework](bagian-2-fondasi-framework/README.md) | 9 (17–25) | ±45 jam | Fase 3 |
| [Bagian III · Production-ready](bagian-3-production-ready/README.md) | 9 (26–34) | ±54 jam | Fase 4 |
| [Bagian IV · Arsitektur](bagian-4-arsitektur/README.md) | 7 (35–41) | ±54 jam | Fase 5 |
| [Bagian V · DevOps & operasi](bagian-5-devops/README.md) | 5 (42–46) | ±33 jam | Fase 6 |
| [Bagian VI · Integrasi](bagian-6-integrasi/README.md) | 3 (47–49) | ±24 jam | Fase 7 |
| [Bagian VII · Topik khusus track](bagian-7-topik-khusus/README.md) | 4 (50–53) | ±23 jam | Fase 7 |
| [Capstone · SaaS Booking Multi-tenant](capstone-saas-booking/README.md) | 5 milestone (M1–M5) | ±90 jam | Fase 3–7 (bertahap) |
| **Total** | 63 modul (10 fondasi + 53 track) + capstone | **±435 jam** (±392 jam tanpa fondasi) | |

Bagian VII khas track ini: multi-tenancy lanjutan (RLS, schema-per-tenant, tenant context dengan AsyncLocalStorage), Node.js internals (event loop, libuv, streams, memory leak), monorepo & shared library, serta serverless NestJS. Daftar modul lengkap ada di [SILABUS](../SILABUS.md).

### Peta belajar

```mermaid
flowchart LR
    F["00 · Fondasi bersama"] --> B1["I · Bahasa TypeScript"]
    B1 --> B2["II · Fondasi framework"]
    B2 --> M1(["M1 · Domain inti & persistence"])
    M1 --> B3["III · Production-ready"]
    B3 --> M2(["M2 · Security, job, messaging"])
    M2 --> B4["IV · Arsitektur"]
    B4 --> M3(["M3 · Modular monolith & real-time"])
    M3 --> B5["V · DevOps & operasi"]
    B5 --> M4(["M4 · Container, CI/CD, cloud"])
    M4 --> B6["VI · Integrasi"]
    B6 --> B7["VII · Topik khusus"]
    B7 --> M5(["M5 · Integrasi lokal, AI, hardening"])
```

Kotak berbentuk kapsul pada diagram adalah milestone capstone. Setiap milestone dikerjakan setelah bagian sebelumnya selesai, sehingga aplikasi capstone tumbuh seiring materi.

---

## Cara belajar track ini

**Ikuti urutannya.** Bagian I sampai VII disusun berjenjang, dan setiap modul mulai Bagian II memakai domain capstone sebagai contoh. Melompat langsung ke Bagian III tanpa Bagian II akan membuat contoh kode terasa asing. Pengecualiannya: bila Anda sudah fasih TypeScript, Anda boleh membaca cepat Bagian I dan mengerjakan latihannya saja sebagai tes.

**Tips khusus TypeScript dan NestJS:**

- **Pahami JavaScript di balik TypeScript.** Type hanya ada saat compile. Di runtime yang berjalan adalah JavaScript biasa, jadi data dari request tetap harus divalidasi walaupun type-nya terlihat benar.
- **Kuasai async/await dan event loop sebelum masuk framework.** Sebagian besar bug Node.js di production berasal dari Promise yang tidak di-`await`, error async yang tidak tertangkap, atau kode sinkron berat yang memblokir event loop.
- **Jangan menghafal decorator.** Pahami dulu konsep DI dan request pipeline. Decorator NestJS hanyalah cara menuliskannya.
- **Perhatikan ESM vs CommonJS.** NestJS 12 berbasis ESM, sedangkan banyak contoh di internet masih CommonJS. Materi menjelaskan perbedaannya agar Anda tidak bingung saat menyalin contoh lama.
- **Ketik ulang kodenya.** Membaca saja memberi rasa paham yang palsu. Jalankan test di folder `kode/` dan kerjakan latihan sebelum membuka `solusi/`.

> [!WARNING]
> **Jebakan:** banyak tutorial NestJS di internet ditulis untuk versi lama (CommonJS, Jest, class-validator saja). Kodenya sering masih berjalan, tetapi tidak mengikuti default terbaru. Bila contoh di luar materi berbeda dengan materi, cek versi yang dipakai tutorial tersebut.

**Contoh rencana belajar.** Total track ini ±392 jam (Bagian I–VII + capstone), atau ±435 jam bila termasuk fondasi.

| Ritme | Dengan fondasi (±435 jam) | Tanpa fondasi (±392 jam) |
|---|---|---|
| 10 jam/minggu | ±44 minggu (±10 bulan) | ±40 minggu (±9 bulan) |
| 15 jam/minggu | ±29 minggu (±7 bulan) | ±26 minggu (±6 bulan) |
| 20 jam/minggu | ±22 minggu (±5 bulan) | ±20 minggu (±4,5 bulan) |

Contoh pembagian untuk ritme 10 jam/minggu: dua sesi malam hari kerja masing-masing 2 jam untuk membaca dan mengetik ulang contoh, lalu satu sesi akhir pekan 6 jam untuk latihan dan milestone capstone. Estimasi ini adalah rata-rata. Modul yang terasa sulit boleh memakan waktu lebih lama, dan itu wajar.

---

## Prasyarat dan tools

Tidak ada prasyarat pengalaman programming. Yang Anda butuhkan adalah komputer (materi ditulis untuk Windows 11 dengan PowerShell; perbedaan untuk Bash disebutkan bila ada) dan kesediaan mengetik di terminal. Bila konsep seperti HTTP, SQL, Git, atau Docker masih baru, kerjakan [00 · Fondasi bersama](../00-fondasi/README.md) lebih dulu.

Tools khusus track ini:

| Tool | Kegunaan |
|---|---|
| Node.js 26 LTS (disarankan lewat version manager seperti nvm) | Runtime |
| pnpm | Package manager untuk semua project di track ini |
| Nest CLI | Membuat project dan men-generate module, controller, provider |
| Docker Desktop + Docker Compose | Menjalankan PostgreSQL, Redis, dan service lain secara lokal |
| VS Code (extension Oxc untuk oxlint, Prettier, Prisma) atau WebStorm | Editor. Template `nest new` terbaru memakai oxlint; ESLint masih banyak dijumpai di codebase lama |
| Bruno atau file `.http` | Mencoba endpoint |

Langkah instalasi dan troubleshooting di Windows ada di [SETUP.md](../SETUP.md). Infrastruktur lokal (database, broker, Keycloak, observability) disediakan oleh satu `docker-compose` bersama di folder [infra](../infra/README.md). Untuk track ini, jalankan **profile `nest`**, yang menyiapkan service yang dibutuhkan stack NestJS seperti PostgreSQL, MongoDB, dan Redis. Daftar service persisnya dan perintah menjalankannya ada di README infra.

> [!TIP]
> Cek versi tools sebelum mulai: `node --version`, `pnpm --version`, dan `docker compose version`. Bila Anda memakai beberapa versi Node.js, pastikan versi aktif di terminal adalah Node.js 26.

---

## Capstone: SaaS Booking Multi-tenant

Capstone track ini adalah platform reservasi untuk UMKM seperti salon, barbershop, klinik kecantikan, dan studio. Setiap usaha menjadi tenant dengan subdomain sendiri, data terisolasi lewat PostgreSQL Row-Level Security (dibandingkan dengan schema-per-tenant), serta user dan role per tenant. Pelanggan memesan slot layanan lewat widget booking publik (REST), dengan jaminan anti double-booking memakai exclusion constraint, sementara pemilik usaha memantau dashboard admin berbasis GraphQL dan Socket.IO. Aplikasi menangani subscription plan dan billing lewat Midtrans/Xendit (webhook, dunning, limit fitur per plan), DP booking dan refund, pengingat WhatsApp via BullMQ delayed job, activity log dan analitik di MongoDB, serta chatbot booking via WhatsApp (tool calling untuk cek slot dan membuat booking) dan FAQ per tenant berbasis RAG. Di akhir, notification-service dan billing-service diekstrak menjadi dua microservice ringan dan semuanya di-deploy ke GCP Cloud Run dengan Cloud SQL.

Spesifikasi lengkap dan pembagian milestone ada di [capstone-saas-booking/README.md](capstone-saas-booking/README.md).

---

## Navigasi

- [Silabus lengkap](../SILABUS.md)
- [Beranda repository](../README.md)
- [00 · Fondasi bersama](../00-fondasi/README.md)
- Mulai track: [Bagian I · Bahasa dari nol (TypeScript)](bagian-1-bahasa-typescript/README.md)
