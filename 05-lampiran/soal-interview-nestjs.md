# Bank soal interview: NestJS

> **Bagian:** 05 · Lampiran · 24 pertanyaan teknis bertingkat (Junior, Mid, Senior/Staff) + 2 studi kasus system design untuk persiapan interview backend TypeScript / NestJS di Indonesia.

← [Lampiran](README.md) · [Silabus](../SILABUS.md)

---

## Bagian A — Level Junior (8 soal)

1. **Jelaskan peran `@Module()` (`imports`, `providers`, `controllers`, `exports`) di NestJS.**
   - **Jawaban kunci:** `@Module()` adalah unit enkapsulasi di NestJS. `providers` hanya privat untuk modul tersebut; agar service bisa dipakai modul lain, ia harus masuk ke `exports` lalu modul pemakai memasukkannya ke `imports`.

2. **Sebutkan urutan eksekusi lengkap Request Lifecycle di NestJS.**
   - **Jawaban kunci:** Middleware → Guards (`canActivate`) → Interceptors (before) → Pipes (transformasi & validasi) → Route Handler → Interceptors (after) → Exception Filters (jika terjadi error).

3. **Apa fungsi `ValidationPipe` dengan opsi `whitelist: true` dan `forbidNonWhitelisted: true`?**
   - **Jawaban kunci:** `whitelist: true` membuang properti JSON yang tidak ada di DTO (mencegah Mass Assignment); `forbidNonWhitelisted: true` langsung menolak request dengan HTTP 400 jika ada properti asing.

4. **Apa perbedaan Middleware dan Guard di NestJS? Kapan memakai masing-masing?**
   - **Jawaban kunci:** Middleware berjalan sebelum routing handler diketahui dan tidak punya `ExecutionContext` (cocok untuk correlation ID, raw body, atau logging HTTP mentah). Guard punya akses `ExecutionContext` dan `Reflector` untuk membaca metadata `@Roles()` / `@Public()`, sehingga tepat untuk autentikasi dan otorisasi.

5. **Apa perbedaan `PrismaClient` `$transaction([...])` array vs interactive callback `async (tx) => ...`?**
   - **Jawaban kunci:** Bentuk array menjalankan daftar operasi secara berurutan tanpa logika kondisional TypeScript di tengahnya; bentuk interactive callback mengizinkan query, pengecekan bisnis, dan mutasi lanjutan dalam satu koneksi transaksi yang sama.

6. **Mengapa `async`/`await` di Node.js tetap bisa membuat aplikasi hang?**
   - **Jawaban kunci:** `async`/`await` hanya non-blocking untuk operasi I/O. Jika di dalam fungsi `async` ada operasi CPU-bound sinkron (loop raksasa, `JSON.parse` payload 100 MB, `bcrypt.hashSync`, regex ReDoS), Event Loop V8 terblokir dan seluruh request user lain ikut terhenti.

7. **Apa perbedaan Express adapter (default) vs Fastify adapter di NestJS?**
   - **Jawaban kunci:** Fastify memiliki overhead routing dan serialisasi JSON (`fast-json-stringify`) yang jauh lebih ringan dan cepat dibanding Express, serta mendukung schema validation bawaan. Migrasi dari Express ke `@nestjs/platform-fastify` umumnya meningkatkan throughput secara signifikan.

8. **Bagaimana cara mengelola circular dependency antar dua modul di NestJS dan cara terbaik menghindarinya?**
   - **Jawaban kunci:** Jangka pendek memakai `forwardRef(() => OtherModule)`, tetapi solusi arsitektural terbaik adalah mengekstrak shared module ketiga atau memakai domain event (`EventEmitter2`) agar graf modul tetap asiklik.

---

## Bagian B — Level Mid (8 soal)

9. **Jelaskan bahaya `Scope.REQUEST` di NestJS dan alternatif yang lebih efisien.**
   - **Jawaban kunci:** Jika satu provider paling bawah diberi `Scope.REQUEST`, seluruh rantai provider hingga Controller yang meng-inject-nya ikut menjadi request-scoped (di-instantiate ulang tiap HTTP request), menurunkan throughput drastis. Alternatif terbaik: pertahankan provider tetap `Scope.DEFAULT` (singleton) dan simpan konteks request/tenant di `AsyncLocalStorage`.

10. **Bagaimana cara memverifikasi signature HMAC-SHA256 webhook di NestJS ketika global JSON parser aktif?**
    - **Jawaban kunci:** Aktifkan `rawBody: true` di `NestFactory.create(AppModule, { rawBody: true })`, ambil `req.rawBody` (`Buffer`), lalu bandingkan hash HMAC dengan `crypto.timingSafeEqual` agar aman dari timing attack.

11. **Bagaimana mencegah N+1 dan over-fetching di Prisma?**
    - **Jawaban kunci:** Gunakan `select` untuk hanya mengambil kolom yang dibutuhkan, hindari query di dalam loop `for`/`Promise.all` (gunakan `in` filter atau `include`), dan pakai cursor pagination (`cursor` + `take`) untuk dataset besar.

12. **Mengapa interactive transaction di Prisma (`prisma.$transaction`) tidak boleh berisi panggilan HTTP eksternal (payment gateway / LLM)?**
    - **Jawaban kunci:** Transaksi menahan satu koneksi database dari pool selama callback berjalan dan punya batas `timeout` (default 5 detik). Panggilan HTTP lambat menyebabkan koneksi pool habis dan transaksi gagal timeout. Pola yang benar: selesaikan HTTP atau simpan status `PENDING` terlebih dahulu, baru commit transaksi singkat.

13. **Bagaimana cara memindahkan tugas CPU-bound berat dari Event Loop utama di Node.js / NestJS?**
    - **Jawaban kunci:** Untuk beban singkat terisolasi, gunakan `worker_threads` (atau pool seperti Piscina); untuk tugas asinkron berskala besar (generate PDF, resize gambar, panggil AI), dorong ke queue **BullMQ** (Redis) agar diproses oleh worker process terpisah.

14. **Bagaimana merancang unit test dan integration test NestJS yang cepat?**
    - **Jawaban kunci:** Unit test service murni sebaiknya langsung `new BookingService(mockRepo)` tanpa overhead `Test.createTestingModule()` (jauh lebih cepat). Gunakan `Test.createTestingModule()` + Supertest hanya untuk integration test HTTP/Guard/Pipe/Filter yang terhubung ke database uji riil (Testcontainers).

15. **Bagaimana menerapkan multi-tenancy aman di PostgreSQL bersama Prisma dan NestJS?**
    - **Jawaban kunci:** Aktifkan Row-Level Security (RLS) di tabel PostgreSQL lewat raw SQL migration, lalu di setiap transaksi Prisma jalankan `SELECT set_config('app.tenant_id', tenantId, true)` (`SET LOCAL`) agar isolasi dijamin langsung oleh engine database (fail-closed).

16. **Apa perbedaan microtask (`Promise.then`, `process.nextTick`) dan macrotask (`setTimeout`, `setImmediate`) di Event Loop Node.js?**
    - **Jawaban kunci:** `process.nextTick` dan Promise microtask queue dikuras habis di antara setiap fase Event Loop sebelum berpindah ke timer (`setTimeout`) atau `check` (`setImmediate`). Looping rekursif `process.nextTick` dapat membuat I/O starvation.

---

## Bagian C — Level Senior / Staff (8 soal)

17. **Bagaimana mencegah double-booking slot jadwal pada jam yang sama tanpa race condition di NestJS + PostgreSQL?**
    - **Jawaban kunci:** Jangan hanya mengandalkan `findFirst` lalu `create` di aplikasi. Gunakan constraint database `EXCLUDE USING gist (resource_id WITH =, tstzrange(start_at, end_at) WITH &&)` di PostgreSQL (atau `SELECT ... FOR UPDATE` / advisory lock), dan tangkap error kode PostgreSQL `23P01` menjadi HTTP `409 Conflict` RFC 9457.

18. **Bagaimana mengelola graceful shutdown di NestJS agar request aktif dan worker BullMQ tidak terpotong saat rolling deploy Kubernetes?**
    - **Jawaban kunci:** Panggil `app.enableShutdownHooks()`, dengarkan `OnModuleDestroy` / `OnApplicationShutdown`, tutup HTTP server terlebih dahulu (stop menerima koneksi baru), tunggu transaksi/job yang sedang berjalan selesai (dibatasi `terminationGracePeriodSeconds`), lalu tutup koneksi Prisma dan Redis.

19. **Bagaimana mendeteksi Event Loop lag dan memory leak di aplikasi NestJS production?**
    - **Jawaban kunci:** Pantau metric `monitorEventLoopDelay()` (`perf_hooks`) / Prometheus `nodejs_eventloop_lag_p99_seconds` dan heap used trend. Jika Event Loop lag melonjak tanpa CPU 100%, cek operasi sinkron atau libuv pool (`UV_THREADPOOL_SIZE`); jika heap naik terus pasca-GC, ambil heap snapshot (`v8.writeHeapSnapshot`) untuk mencari closure atau cache Map tanpa batas.

20. **Bagaimana mengatur arsitektur monorepo (Turborepo / Nx) untuk backend NestJS dan frontend Next.js tanpa membocorkan kode server ke client?**
    - **Jawaban kunci:** Pisahkan package `shared-contracts` yang hanya berisi tipe TypeScript murni dan skema Zod (tanpa meng-import `@nestjs/*`, `prisma`, atau `node:crypto`). Gunakan ESLint boundary rule dan build terpisah agar bundle frontend tidak pernah menarik dependensi server.

21. **Kapan `AsyncLocalStorage` bisa kehilangan konteks di Node.js dan bagaimana mengatasinya?**
    - **Jawaban kunci:** Pada callback library lama yang tidak memakai `AsyncResource` atau antrean event manual internal. Solusinya membungkus entry callback dengan `AsyncLocalStorage.bind()` atau meneruskan konteks secara eksplisit lewat payload job BullMQ.

22. **Bagaimana merancang RBAC + ABAC dinamis dengan CASL di NestJS tanpa mengotori controller?**
    - **Jawaban kunci:** Buat `AbilityFactory` yang memetakan role + `tenantId` user menjadi aturan CASL, gabungkan dengan decorator `@CheckPolicies(...)` dan `PoliciesGuard` global untuk akses tingkat route, serta cek `ability.can('update', subject('Booking', record))` untuk kepemilikan level resource.

23. **Bagaimana mengoptimalkan NestJS untuk deployment Serverless (Cloud Run / AWS Lambda) agar cold start rendah?**
    - **Jawaban kunci:** Gunakan `NestFactory.createApplicationContext` jika tanpa HTTP server, atau bundling dengan `esbuild`/`swc` untuk memangkas resolusi ribuan file `node_modules`, aktifkan lazy loading module (`LazyModuleLoader`) untuk fitur jarang dipakai, dan atur koneksi database via PgBouncer / Prisma Accelerate.

24. **Bagaimana merancang idempotent BullMQ webhook dispatcher dengan exponential backoff dan dead-letter handling?**
    - **Jawaban kunci:** Set `jobId` deterministik (mis. `webhook:${eventId}`) untuk deduplikasi antrean, atur `attempts: 5` dengan `backoff: { type: 'exponential', delay: 2000 }`, validasi URL tujuan terhadap private IP CIDR (anti-SSRF) sebelum `fetch`, dan simpan kegagalan permanen di dead-letter log untuk replay manual.

---

## Bagian D — 2 Studi Kasus System Design Mini

1. **Kasus 1 (SaaS Booking Multi-Tenant AntreRapi):** Rancang sistem pemesanan jadwal untuk 2.000 klinik yang berbagi satu database PostgreSQL. Jelaskan bagaimana RLS bekerja bersama connection pooling PgBouncer, pencegahan bentrok slot jadwal (`EXCLUDE USING gist`), dan isolasi cache Redis per tenant.
2. **Kasus 2 (Offloading AI Chatbot & PDF Receipt di NestJS):** Saat 500 tenant meminta ringkasan kunjungan AI dan unduh kuitansi PDF bersamaan, API utama melambat 5 detik. Jelaskan desain pemisahan jalur HTTP (Fastify) vs BullMQ worker, streaming SSE progres ke client, serta mitigasi prompt injection dan batas biaya token LLM.

> [!IMPORTANT]
> **Di production:** Pertanyaan paling membedakan engineer NestJS pemula vs senior adalah pemahaman tentang Event Loop blocking, bahaya `Scope.REQUEST` bubble-up, dan disiplin menutup celah race condition di level database (bukan sekadar `if (!exists)` di JavaScript).

> [!WARNING]
> **Jebakan:** Menggunakan `tsconfig` path alias tanpa konfigurasi bundler/resolver yang benar atau menaruh `class-validator` tanpa `whitelist: true`, sehingga field sensitif seperti `role: "ADMIN"` atau `tenantId` ikut tersimpan saat spread `...dto` ke Prisma `create()`.

---

← [Lampiran](README.md) · [Silabus](../SILABUS.md)
