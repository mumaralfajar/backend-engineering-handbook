# Modul 50 — Multi-tenancy Lanjutan di NestJS

> **Track:** NestJS (TypeScript) · **Bagian VII:** Topik khusus track · **Level:** Lanjut · **Estimasi:** ±6 jam
>
> **Prasyarat:** [Modul 49 · AI/LLM](../../bagian-6-integrasi/49-ai-llm/README.md), [Modul 28 · Security hardening & kepatuhan](../../bagian-3-production-ready/28-security-hardening-dan-kepatuhan/README.md), service `postgres` dari [infra](../../../infra/README.md) (opsional untuk test integrasi RLS nyata)

Di tahap awal **AntreRapi (PT Antre Rapi Nusantara)**, menaruh kolom `tenant_id` pada setiap tabel dan menyaring query di layer service terasa cukup. Begitu ratusan hingga ribuan UMKM jasa seperti salon, barbershop, dan klinik kecantikan berjalan di atas satu klaster database dan pool koneksi bersama, kebocoran data lintas pelanggan, konteks asinkron yang tertukar di Node.js, dan lonjakan trafik satu tenant berubah menjadi risiko arsitektur utama.

Modul ini membedah strategi [multi-tenancy](../../../05-lampiran/glosarium.md#multi-tenancy) tingkat production di NestJS 12: perbandingan model isolasi **shared + RLS**, **schema-per-tenant**, dan **database-per-tenant**, resolusi [tenant](../../../05-lampiran/glosarium.md#tenant) anti-spoofing, konteks per request berbasis [AsyncLocalStorage](../../../05-lampiran/glosarium.md#asynclocalstorage) (dan `nestjs-cls` di capstone), penegakan [Row-Level Security](../../../05-lampiran/glosarium.md#row-level-security) (RLS) PostgreSQL nyata lewat driver `pg` dengan `set_config` lokal transaksi, serta mitigasi noisy neighbor.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Membandingkan trade-off biaya operasional, isolasi, kompleksitas migration, dan beban [connection pooling](../../../05-lampiran/glosarium.md#connection-pooling) antara model shared database + RLS, schema-per-tenant, dan database-per-tenant untuk menyusun keputusan arsitektur (ADR).
2. Merancang mekanisme resolusi tenant dari subdomain maupun header `X-Tenant-Slug` dengan validasi silang terhadap klaim JWT agar kebocoran atau spoofing lintas tenant langsung ditolak (`403 Forbidden`).
3. Menerapkan propagasi konteks per request berbasis `AsyncLocalStorage` (Node.js) agar `tenantId` mengalir aman menembus operasi paralel `Promise.all` tanpa memicu overhead bubbling `Scope.REQUEST` di NestJS.
4. Mengonfigurasi policy `FORCE ROW LEVEL SECURITY` PostgreSQL bersama role aplikasi non-owner tanpa hak `BYPASSRLS`, lalu mengikat konteks tenant per transaksi memakai parameterized `SELECT set_config('app.tenant_id', $1, true)`.
5. Membedakan perilaku kode simulator offline di `TenantContextService` dengan eksekusi transaksi PostgreSQL nyata di `PgMultiTenantRepository` serta memahami cara mengadaptasi pola tersebut ke [Prisma](../../../05-lampiran/glosarium.md#prisma) Client Extension.
6. Merancang mitigasi noisy neighbor berlapis (kuota [rate limiting](../../../05-lampiran/glosarium.md#rate-limiting) per tenant, pembatasan concurrency, dan kuota connection pool) agar lonjakan satu tenant tidak melumpuhkan tenant lain.

## Konsep

### Masalah yang diselesaikan

Platform SaaS B2B seperti **AntreRapi** menghadapi ketegangan fundamental: **efisiensi biaya** menuntut ribuan pelanggan kecil berbagi server aplikasi, Redis, dan klaster PostgreSQL yang sama, sementara **kepercayaan bisnis dan regulasi** (termasuk kewajiban pelindungan data pribadi dalam UU PDP) menuntut data satu usaha tidak pernah terlihat oleh usaha lain dalam kondisi apa pun.

Ada empat kegagalan klasik saat tim hanya mengandalkan disiplin menulis `WHERE tenant_id = ?` secara manual:

1. **Query lupa difilter:** Satu endpoint baru, raw SQL, atau query relasi lupa menyertakan `tenant_id`, sehingga daftar booking Salon Melati Ayu ikut memuat data Klinik Kecantikan Senja.
2. **Tenant spoofing:** Client mengirim `X-Tenant-Slug: klinik-senja`, padahal JWT miliknya hanya berlaku untuk `salon-melati`. Tanpa validasi silang di server, user dapat mengakses data tenant lain.
3. **Konteks bocor di event loop atau pool:** Menyimpan `tenantId` pada field singleton membuat request B menimpa nilai request A saat `await`. Di database, `SET app.tenant_id` tanpa scope transaksi tertinggal pada koneksi pool.
4. **Noisy neighbor:** Satu tenant menjalankan promo besar dan mengirim ribuan request per menit hingga antrean koneksi PostgreSQL habis (`pool.waitingCount` melonjak), membuat Barbershop Kumis Rapi ikut timeout.

Pendekatan [defense in depth](../../../05-lampiran/glosarium.md#defense-in-depth) memasang lapisan pelindung independen: validasi resolusi tenant di pintu masuk HTTP, isolasi konteks via `AsyncLocalStorage`, filter [data scoping](../../../05-lampiran/glosarium.md#data-scoping) di repository/ORM, policy RLS di PostgreSQL, serta pagar kuota per tenant.

### Perbandingan model isolasi: Shared + RLS, Schema-per-tenant, dan Database-per-tenant

Sebelum menulis satu baris kode RLS, Anda perlu memahami tiga model isolasi fisik data yang umum dipakai pada backend PostgreSQL dan kenapa AntreRapi memilih salah satunya sebagai default.

| Dimensi | Shared database + RLS | Schema-per-tenant | Database-per-tenant |
|---|---|---|---|
| Isolasi | Satu schema; baris dipisahkan `tenant_id` + policy PostgreSQL | Satu database; tiap tenant punya schema sendiri | Instance atau logical database terpisah per tenant |
| Biaya infra | Paling hemat; cocok untuk ribuan UMKM | Menengah; katalog `pg_class` membengkak seiring jumlah schema | Tertinggi; koneksi, backup, dan monitoring terpisah |
| Migration | Satu kali `prisma migrate deploy` untuk semua tenant | Diulang per schema; rawan schema drift saat gagal di tengah | Butuh orchestrator rollout dan rollback per database |
| Connection pooling | Paling efisien; satu pool bersama | Boros saat memakai pool atau prepared statement per `search_path` | Paling boros; pool tidak dapat dipakai silang antar-database |
| Restore per tenant | Perlu ekstraksi logis per `tenant_id` | `pg_dump -n schema` bisa per tenant, PITR tetap per klaster | Satu tenant dapat di-restore penuh tanpa menyentuh yang lain |
| Kapan dipakai | SaaS UMKM (AntreRapi, ribuan tenant) | B2B menengah (< 500 tenant) dengan kebutuhan custom schema terbatas | Enterprise besar atau kepatuhan residensi data ketat |

Kelemahan tersembunyi **schema-per-tenant** baru terasa setelah melewati beberapa ratus tenant. Setiap tabel dan index di setiap schema menambah baris pada katalog sistem (`pg_catalog`) dan memperbesar cache metadata tiap backend process. Saat `ALTER TABLE` dijalankan pada 500 schema, lock dan durasi migration meluas, sementara kegagalan di tengah proses meninggalkan sebagian tenant di skema baru dan sebagian di skema lama.

Karena itu, AntreRapi memakai **shared + RLS sebagai fondasi**, lalu menyiapkan jalur **hybrid tiering** (cell-based architecture). Mayoritas pelanggan Free, Pro, dan Business berbagi sel database utama ber-RLS, sedangkan segelintir tenant enterprise dengan kontrak isolasi khusus ditempatkan di sel database terdedikasi melalui routing tenant yang sama.

### Resolusi tenant dan pencegahan spoofing lintas tenant

Resolusi tenant adalah proses menerjemahkan atribut request masuk menjadi satu identitas tenant yang tepercaya (`tenantId` dan `tenantSlug`). Pada aplikasi SaaS, sinyal tenant dapat datang dari tiga sumber yang tingkat kepercayaannya berbeda:

1. **Subdomain (`Host` header):** Contohnya `salon-melati.antrerapi.test`. Cocok untuk halaman booking publik, dashboard web, dan pemisahan origin cookie. Namun, header `Host` tetap bisa dimodifikasi client bila proxy atau ingress tidak memvalidasinya.
2. **Header kustom (`X-Tenant-Slug`):** Praktis untuk widget booking yang ditanam di situs pihak ketiga, mobile app, atau panggilan API integrasi. Header ini dikendalikan penuh oleh pemanggil sehingga berstatus **tidak tepercaya** sebelum dicocokkan dengan kredensial terautentikasi.
3. **Klaim token terverifikasi (JWT) atau lookup server-side:** Untuk user yang sudah login (owner, admin, staff), klaim `tenantId` / `tenantSlug` di dalam JWT yang tanda tangan kriptografinya sudah diverifikasi server adalah sumber kebenaran utama. Untuk webhook pihak ketiga (misalnya WhatsApp Cloud API atau Midtrans), tenant ditentukan dari lookup server-side atas identifier terdaftar (seperti `phone_number_id` atau `order_id`), bukan dari body bebas.

Aturan keamanannya sederhana: **bila ada lebih dari satu sumber identitas tenant pada request terautentikasi, semuanya wajib sepakat**. Jika header `X-Tenant-Slug` menyebut `salon-melati` sementara klaim JWT adalah `klinik-senja`, request tidak boleh memilih salah satunya secara diam-diam—tolak langsung dengan `403 Forbidden` dan catat kejadian itu ke log keamanan.

```mermaid
flowchart LR
    REQ["HTTP Request"] --> PARSE["Ekstrak Host / X-Tenant-Slug"]
    PARSE --> CHK{"Ada tenant dari sumber request?"}
    CHK -- Tidak --> E400["400 Bad Request"]
    CHK -- Ya --> AUTH{"Request terautentikasi (JWT)?"}
    AUTH -- Tidak --> PUB["Mode publik / widget (perlu API key atau lookup)"]
    AUTH -- Ya --> CMP{"JWT tenant == resolved tenant?"}
    CMP -- Tidak --> E403["403 Forbidden (spoofing)"]
    CMP -- Ya --> CLS["Masuk AsyncLocalStorage context"]
```

Pada `kode/antrerapi-multitenancy/src/tenant-context.service.ts`, logika inti pencocokan tersebut diuji dalam method `resolveTenant`:

```typescript
// File: kode/antrerapi-multitenancy/src/tenant-context.service.ts
  resolveTenant(input: { headerSlug?: string; host?: string; jwtTenantSlug?: string }): string {
    const fromHost = input.host?.endsWith('.antrerapi.test')
      ? input.host.replace('.antrerapi.test', '')
      : undefined;
    const resolved = input.headerSlug ?? fromHost;
    if (!resolved) {
      throw new BadRequestException('Tenant tidak dapat diresolusi dari header atau subdomain');
    }
    if (input.jwtTenantSlug && input.jwtTenantSlug !== resolved) {
      throw new ForbiddenException('Tenant pada JWT tidak cocok dengan header/subdomain');
    }
    return resolved;
  }
```

Perhatikan beberapa edge case yang wajib diperketat saat memindahkan fungsi ini ke aplikasi production AntreRapi:

- **Port pada header `Host`:** Di lingkungan lokal atau di balik proxy tertentu, header `Host` bisa berbentuk `salon-melati.antrerapi.test:3000`. Pemotongan string tanpa membersihkan port membuat `endsWith('.antrerapi.test')` gagal. Selalu parse hostname lebih dulu dan ubah ke huruf kecil (`toLowerCase()`).
- **Subdomain bersarang dan reserved slug:** Tolak slug seperti `www`, `api`, `admin`, `app`, atau subdomain bertingkat `a.b.antrerapi.test` sesuai aturan bisnis M1 capstone (`[a-z0-9-]`, panjang 3–40 karakter).
- **Pemetaan slug ke UUID permanen:** Jangan memakai `tenantSlug` sebagai foreign key atau nilai `app.tenant_id` di tabel produksi. Slug dapat berubah ketika usaha berganti merek (rebranding), sedangkan UUID `tenant_id` bersifat immutable. Selesaikan slug menjadi `tenantId` dari tabel `tenant` (atau cache Redis yang terinvalidasi saat tenant diubah/di-suspend).
- **Status tenant:** Tenant berstatus `SUSPENDED` atau `CLOSED` harus ditolak atau dibatasi read-only di lapisan resolusi/guard sebelum mencapai business logic.

### Isolasi konteks per request dengan AsyncLocalStorage dan nestjs-cls

Pertanyaan yang sering muncul di tim NestJS adalah: *mengapa kita tidak memakai `@Injectable({ scope: Scope.REQUEST })` bawaan NestJS untuk menyimpan `tenantId`?*

Jawabannya terletak pada cara NestJS melakukan resolusi dependency injection. Begitu sebuah repository atau helper ditandai `Scope.REQUEST`, **efek riaknya merambat ke atas**: setiap service, guard, dan controller yang meng-inject provider tersebut ikut berubah menjadi request-scoped. Artinya, pada setiap request HTTP yang masuk, NestJS harus membangun ulang seluruh subtree object di container DI lalu membuangnya ke garbage collector setelah respons dikirim. Pada trafik tinggi, alokasi object yang berulang menurunkan throughput secara terukur dan meningkatkan tekanan memori. Lebih merepotkan lagi, request-scoped provider tidak dapat di-inject langsung ke scheduled job, consumer queue BullMQ, atau handler global tertentu tanpa mekanisme `ModuleRef.resolve()` yang canggung.

**AsyncLocalStorage** dari modul inti Node.js (`node:async_hooks`) menyelesaikan masalah tersebut dengan tetap menjaga seluruh provider NestJS sebagai **singleton (`Scope.DEFAULT`)**. `AsyncLocalStorage` menyimpan store yang terikat pada pohon eksekusi asinkron (continuation-local storage), sehingga nilainya mengalir otomatis melewati `await`, `Promise.then`, `setTimeout`, dan callback I/O lain tanpa saling menimpa antar-request paralel.

Di ekosistem NestJS, library **`nestjs-cls`** membungkus `AsyncLocalStorage` dengan API yang terintegrasi rapi ke lifecycle middleware, guard, interceptor, dan type-safety TypeScript. Di proyek lab modul ini, kita langsung menggunakan `AsyncLocalStorage` bawaan Node.js agar mekanisme dasarnya terlihat transparan tanpa sihir tambahan:

```typescript
// File: kode/antrerapi-multitenancy/src/tenant-context.service.ts
export interface TenantClsStore {
  tenantId: string;
  tenantSlug: string;
}

@Injectable()
export class TenantContextService {
  private readonly als = new AsyncLocalStorage<TenantClsStore>();
  // ...

  runInContext<T>(store: TenantClsStore, fn: () => Promise<T>): Promise<T> {
    return this.als.run(store, fn);
  }

  getCurrentTenant(): TenantClsStore | undefined {
    return this.als.getStore();
  }
```

Dua aturan penting saat bekerja dengan `AsyncLocalStorage`:

1. **Utamakan `als.run(store, fn)` daripada `als.enterWith(store)`:** `als.run` membatasi cakupan konteks hanya selama eksekusi callback `fn` dan cabang asinkron yang dibuat di dalamnya. Sebaliknya, `enterWith` mengubah konteks untuk seluruh sisa eksekusi sinkron saat ini, yang pada beberapa arsitektur middleware atau callback event emitter dapat membocorkan store ke kode yang tidak seharusnya.
2. **Waspadai batas keluar proses (cross-process boundary):** `AsyncLocalStorage` hanya hidup di dalam satu proses Node.js. Begitu handler HTTP mendorong job ke BullMQ (Redis) atau mengirim event ke NATS, konteks `AsyncLocalStorage` **tidak ikut menyeberang**. Setiap payload job/event wajib membawa `tenantId` secara eksplisit, dan worker di sisi penerima harus memanggil `runInContext({ tenantId, tenantSlug }, ...)` ulang sebelum menyentuh database.

Hal serupa berlaku untuk connection pool internal atau listener event global (`EventEmitter`): teruskan `tenantId` secara eksplisit atau jalankan callback di dalam konteks yang tepat. Jika `getCurrentTenant()` mengembalikan `undefined`, repository harus bersifat **fail-closed** (langsung melempar `ForbiddenException`), bukan menjalankan query tanpa filter tenant.

### Row-Level Security PostgreSQL, set_config lokal, dan role database

**Row-Level Security (RLS)** memindahkan tanggung jawab akhir isolasi baris dari disiplin kode aplikasi ke mesin database PostgreSQL. Ketika RLS aktif pada tabel `mt_bookings`, bahkan query polos `SELECT id FROM mt_bookings` tanpa klausa `WHERE` hanya akan mengembalikan baris milik tenant yang aktif pada transaksi saat itu—atau nol baris bila konteks tenant tidak dipasang.

```mermaid
flowchart LR
    CTRL["Controller / Service"] --> CLS["AsyncLocalStorage (tenantId)"]
    CLS --> REPO["Repository / Prisma Extension"]
    REPO --> POOL["pg Pool.connect()"]
    POOL --> TX["BEGIN"]
    TX --> CFG["set_config('app.tenant_id', $1, true)"]
    CFG --> SQL["Query SQL / DML"]
    SQL --> RLS["PostgreSQL FORCE RLS Policy"]
    RLS --> END["COMMIT / ROLLBACK & release()"]
```

Mari bedah empat mekanisme penting di dalam file `kode/antrerapi-multitenancy/sql/multitenancy-rls.sql`:

```sql
-- File: kode/antrerapi-multitenancy/sql/multitenancy-rls.sql
-- PostgreSQL RLS setup untuk lab multi-tenancy lanjutan AntreRapi (Modul 50).
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'antrerapi_mt_app') THEN
    CREATE ROLE antrerapi_mt_app LOGIN PASSWORD 'antrerapi_mt_dev' NOSUPERUSER NOBYPASSRLS;
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS mt_bookings (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE mt_bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE mt_bookings FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS mt_bookings_tenant_isolation ON mt_bookings;
CREATE POLICY mt_bookings_tenant_isolation ON mt_bookings
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), ''))
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), ''));

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE mt_bookings TO antrerapi_mt_app;
```

1. **Role aplikasi `NOSUPERUSER NOBYPASSRLS`:** Secara default di PostgreSQL, superuser dan role dengan atribut `BYPASSRLS` **selalu melewati policy RLS**. Aplikasi runtime wajib memakai role khusus dengan hak minimal (`SELECT`, `INSERT`, `UPDATE`, `DELETE`), terpisah dari role migration yang memiliki hak DDL.
2. **`ENABLE` sekaligus `FORCE ROW LEVEL SECURITY`:** Perintah `ENABLE ROW LEVEL SECURITY` saja tidak berlaku bagi pemilik tabel (table owner). Menambahkan `FORCE ROW LEVEL SECURITY` memastikan pemilik tabel (selain superuser / `BYPASSRLS`) ikut tunduk pada policy, sehingga mengurangi risiko salah konfigurasi role.
3. **`USING` dan `WITH CHECK`:** Klausa `USING` menyaring baris yang boleh dibaca atau ditargetkan oleh `SELECT`, `UPDATE`, dan `DELETE`. Klausa `WITH CHECK` memvalidasi baris baru atau hasil perubahan pada `INSERT` dan `UPDATE`. Tanpa `WITH CHECK`, tenant A berisiko menyisipkan baris yang diberi `tenant_id` milik tenant B (blind cross-tenant write).
4. **`NULLIF(current_setting('app.tenant_id', true), '')`:** Argumen kedua `true` pada `current_setting` membuat PostgreSQL mengembalikan `NULL` (bukan error) bila setting belum pernah diatur di sesi itu. Lalu `NULLIF(..., '')` mengubah string kosong `''` menjadi `NULL`—penting karena setelah transaksi berakhir, nilai parameter lokal kadang kembali menjadi string kosong di beberapa pooler/versi sesi. Karena perbandingan SQL `tenant_id = NULL` selalu bernilai `UNKNOWN` (tidak `TRUE`), query tanpa tenant context otomatis menghasilkan **0 baris** (fail-closed) dan `INSERT` tanpa tenant context otomatis ditolak.

Selanjutnya, kenapa `set_config` wajib dipanggil dengan argumen ketiga `true` (`is_local = true`) di dalam blok `BEGIN ... COMMIT`?

Ketika aplikasi memakai **connection pool** (`pg.Pool`) atau **PgBouncer dalam transaction pooling mode**, satu koneksi TCP fisik dipakai bergantian oleh banyak request dari tenant yang berbeda. Jika Anda menjalankan `SET app.tenant_id = 't-melati'` atau `set_config('app.tenant_id', 't-melati', false)`, nilai tersebut menempel pada **sesi koneksi** sampai koneksi ditutup atau ditimpa. Request berikutnya milik `t-senja` yang kebetulan meminjam koneksi sama dapat membaca data `t-melati` bila query-nya tidak menimpa setting tersebut. Dengan `is_local = true` di dalam transaksi eksplisit, PostgreSQL otomatis membatalkan nilai `app.tenant_id` begitu transaksi selesai (`COMMIT` atau `ROLLBACK`).

> [!NOTE]
> Perbedaan `SET LOCAL app.tenant_id = ...` dan `SELECT set_config('app.tenant_id', $1, true)` sangat penting untuk keamanan: perintah DDL/utilitas `SET LOCAL` di PostgreSQL **tidak mendukung parameter bind `$1`**, sehingga rawan memicu kesalahan interpolasi string. Fungsi `set_config` adalah fungsi SQL biasa yang menerima parameter bind `$1` penuh sehingga aman dari [SQL injection](../../../05-lampiran/glosarium.md#sql-injection).

Bagaimana cara menghubungkan pola yang sama dengan [Prisma](../../../05-lampiran/glosarium.md#prisma) Client Extension di capstone AntreRapi? Di Prisma, Anda menggunakan `.$extends(...)` pada level `query` untuk membungkus setiap operasi model ke dalam interactive transaction `$transaction`, menjalankan `set_config('app.tenant_id', ..., true)`, lalu mengeksekusi query di transaksi tersebut. Agar terhindar dari overhead transaksi per query maupun masalah nested transaction, tim biasanya menyediakan helper terpusat `withTenantTransaction(fn)` sehingga beberapa operasi dalam satu use case berbagi satu `BEGIN` dan satu `set_config`.

```typescript
// Pseudo-code, tidak untuk dijalankan (ilustrasi integrasi Prisma Client Extension di capstone M5)
const tenantPrisma = basePrisma.$extends({
  query: {
    $allModels: {
      async $allOperations({ args, query }) {
        const ctx = cls.get('tenant');
        if (!ctx?.tenantId) throw new ForbiddenException('Tenant context kosong');
        const [, result] = await basePrisma.$transaction([
          basePrisma.$executeRaw`SELECT set_config('app.tenant_id', ${ctx.tenantId}, true)`,
          query(args),
        ]);
        return result;
      },
    },
  },
});
```

### Mitigasi noisy neighbor dan keadilan resource

Isolasi kebocoran data menjaga *kerahasiaan*, tetapi **mitigasi noisy neighbor** menjaga *ketersediaan* (availability). Di lingkungan shared multi-tenant, satu pelanggan yang sedang ramai atau salah mengonfigurasi integrasi webhook dapat menguras empat jenis resource bersama:

1. **Kuota request HTTP (API & widget):** Pada spesifikasi AntreRapi (`BR-21`), batas rate limit dibedakan per paket: Free 30 request/menit, Pro 120 request/menit, dan Business 600 request/menit. Hitungan disimpan di Redis (bukan memori lokal proses) memakai algoritma sliding window atau token bucket berawalan key `rl:t:{tenantId}:widget`. Saat batas terlewati, server mengembalikan `429 Too Many Requests` beserta header `Retry-After`.
2. **Connection pool database:** Satu tenant yang menjalankan query laporan berat selama 10 detik bisa menahan seluruh slot koneksi `pg.Pool`. Mitigasinya meliputi `statement_timeout` (misalnya `5s` untuk endpoint OLTP), pembatasan concurrency query per tenant di level aplikasi, serta read replica untuk analitik berat.
3. **Antrean background job (BullMQ):** Jika `salon-melati` memicu 5.000 pengingat promo sekaligus ke satu antrean tunggal FIFO, pengingat booking `kumis-rapi` yang harus terkirim 2 menit lagi ikut tertahan. Solusinya adalah fair scheduling / grouping per tenant atau pemisahan queue berdasarkan prioritas (jalur cepat transaksional vs jalur massal kampanye).
4. **CPU dan event loop Node.js:** Satu request ekspor CSV 100.000 baris yang dimuat seluruhnya ke RAM dapat membekukan event loop semua tenant. Topik streaming dengan backpressure dan deteksi memory leak dibahas mendalam di [Modul 51](../51-nodejs-internals/README.md).

Di kode lab modul ini, `TenantContextService.consumeTenantQuota` memodelkan konsep dasar kuota per tenant secara in-memory (dengan peringatan jelas bahwa versi production wajib memakai Redis agar terbagi di semua instance API dan memiliki reset jendela waktu).

## Praktik

Folder `kode/antrerapi-multitenancy/` pada modul ini sengaja memisahkan dua jenis pengujian agar Anda tetap dapat memverifikasi logika dasar tanpa menyalakan database eksternal, sekaligus dapat menguji penegakan RLS sungguhan terhadap PostgreSQL:

- **Jalur offline (unit + controller HTTP Supertest):** `TenantContextService`, `TenantOpsController`, dan `test/multitenancy.spec.ts`. Di sini, `runWithRlsTransaction` berperan sebagai **simulator kebijakan RLS offline** yang memverifikasi kontrak guard (`dbRoleHasBypassRls`, `forceRowLevelSecurity`, `isLocal`).
- **Jalur PostgreSQL nyata (integration test):** `sql/multitenancy-rls.sql`, `PgMultiTenantRepository`, dan `test/postgres-multitenancy.integration.spec.ts`. Pengujian ini dieksekusi dengan driver `pg` sungguhan ke database PostgreSQL saat environment variable `DATABASE_URL` diisi; jika tidak diisi, Vitest melewatinya (`1 skipped`) secara eksplisit.

### Langkah 1 · Memahami struktur proyek dan dependency

Struktur proyek `kode/antrerapi-multitenancy/` disusun ringkas menggunakan NestJS 12, TypeScript 7 (`strict: true`, ESM `nodenext`), Vitest 5, dan driver `pg` 8.23.1:

```text
kode/
├── uji.ps1
└── antrerapi-multitenancy/
    ├── package.json
    ├── sql/
    │   └── multitenancy-rls.sql
    ├── src/
    │   ├── app.module.ts
    │   ├── main.ts
    │   ├── pg-multitenant.repository.ts
    │   ├── tenant-context.service.ts
    │   └── tenant-ops.controller.ts
    └── test/
        ├── multitenancy.spec.ts
        └── postgres-multitenancy.integration.spec.ts
```

Perhatikan `package.json` memiliki dua script pengujian: `pnpm test` menjalankan seluruh suite (file integrasi otomatis di-skip tanpa `DATABASE_URL`), sedangkan `pnpm run test:pg` menargetkan file integrasi PostgreSQL secara langsung. Semua versi dependency di-pin tanpa wildcard agar build reproducible.

### Langkah 2 · Menyiapkan schema dan policy FORCE RLS di PostgreSQL

File `sql/multitenancy-rls.sql` mendefinisikan tiga hal sekaligus secara idempotent (`IF NOT EXISTS` / `DROP POLICY IF EXISTS`):

1. Pembuatan role runtime `antrerapi_mt_app` dengan atribut `NOSUPERUSER NOBYPASSRLS`.
2. Pembuatan tabel `mt_bookings` beserta `ENABLE ROW LEVEL SECURITY` dan `FORCE ROW LEVEL SECURITY`.
3. Pembuatan policy `mt_bookings_tenant_isolation` dengan klausa `USING` dan `WITH CHECK` berbasis `NULLIF(current_setting('app.tenant_id', true), '')`, lalu pemberian hak DML minimum ke `antrerapi_mt_app`.

Pada environment lokal lab, password `'antrerapi_mt_dev'` dipakai semata untuk container dev terisolasi; di staging dan production, kredensial wajib di-inject melalui secret manager dan diputar secara berkala.

### Langkah 3 · Membangun `TenantContextService`

Buka `kode/antrerapi-multitenancy/src/tenant-context.service.ts`. Service singleton ini menyatukan empat tanggung jawab dasar: resolusi anti-spoofing, pengelolaan `AsyncLocalStorage`, simulasi guard transaksi RLS, dan kuota noisy neighbor in-memory.

```typescript
// File: kode/antrerapi-multitenancy/src/tenant-context.service.ts
import { AsyncLocalStorage } from 'node:async_hooks';
import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';

export interface TenantClsStore {
  tenantId: string;
  tenantSlug: string;
}

@Injectable()
export class TenantContextService {
  private readonly als = new AsyncLocalStorage<TenantClsStore>();
  private readonly tenantBuckets = new Map<string, number>();

  resolveTenant(input: { headerSlug?: string; host?: string; jwtTenantSlug?: string }): string {
    const fromHost = input.host?.endsWith('.antrerapi.test')
      ? input.host.replace('.antrerapi.test', '')
      : undefined;
    const resolved = input.headerSlug ?? fromHost;
    if (!resolved) {
      throw new BadRequestException('Tenant tidak dapat diresolusi dari header atau subdomain');
    }
    if (input.jwtTenantSlug && input.jwtTenantSlug !== resolved) {
      throw new ForbiddenException('Tenant pada JWT tidak cocok dengan header/subdomain');
    }
    return resolved;
  }

  runInContext<T>(store: TenantClsStore, fn: () => Promise<T>): Promise<T> {
    return this.als.run(store, fn);
  }

  getCurrentTenant(): TenantClsStore | undefined {
    return this.als.getStore();
  }

  runWithRlsTransaction<T>(
    options: { dbRoleHasBypassRls: boolean; forceRowLevelSecurity: boolean; isLocal: boolean },
    fn: (tenantId: string) => T,
  ): { setConfigSql: string; result: T } {
    if (options.dbRoleHasBypassRls) {
      throw new ForbiddenException('Role database aplikasi tidak boleh memiliki BYPASSRLS');
    }
    if (!options.forceRowLevelSecurity || !options.isLocal) {
      throw new BadRequestException('RLS wajib FORCE ROW LEVEL SECURITY dan set_config(..., true)');
    }
    const ctx = this.getCurrentTenant();
    if (!ctx) {
      throw new ForbiddenException('Tenant context kosong di dalam transaksi RLS');
    }
    const setConfigSql = `SELECT set_config('app.tenant_id', '${ctx.tenantId}', true)`;
    return { setConfigSql, result: fn(ctx.tenantId) };
  }

  consumeTenantQuota(tenantSlug: string, limitPerWindow = 5): { remaining: number } {
    const used = this.tenantBuckets.get(tenantSlug) ?? 0;
    if (used >= limitPerWindow) {
      throw new HttpException(
        `Noisy neighbor guard: kuota tenant ${tenantSlug} habis`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    this.tenantBuckets.set(tenantSlug, used + 1);
    return { remaining: limitPerWindow - (used + 1) };
  }
}
```

Cermati dua catatan penting tentang kode lab ini yang wajib dibedakan dari kode production:

- Method `runWithRlsTransaction` hanyalah **simulator offline** untuk menguji guard logis di unit test—ia tidak terhubung ke PostgreSQL dan membentuk string `setConfigSql` dengan interpolasi template literal hanya untuk asersi output. Pada query nyata, Anda **tidak boleh** melakukan interpolasi string seperti itu; gunakan parameterized query seperti di Langkah 5.
- Penyimpanan `tenantBuckets` memakai `Map` in-memory tanpa window TTL maupun sinkronisasi antar-pod. Di production, ganti dengan rate limiter berbasis Redis yang terdistribusi dan mendukung reset window otomatis.

### Langkah 4 · Mengekspos endpoint pemeriksaan di `TenantOpsController`

File `src/tenant-ops.controller.ts` merangkai alur resolusi tenant, konsumsi kuota, masuk ke konteks `AsyncLocalStorage`, dan pemanggilan guard transaksi RLS dalam satu endpoint `GET /tenants/rls-check`.

```typescript
// File: kode/antrerapi-multitenancy/src/tenant-ops.controller.ts
import { Controller, Get, Headers } from '@nestjs/common';
import { TenantContextService } from './tenant-context.service.js';

@Controller('tenants')
export class TenantOpsController {
  constructor(private readonly tenantContext: TenantContextService) {}

  @Get('rls-check')
  async rlsCheck(
    @Headers('x-tenant-slug') headerSlug?: string,
    @Headers('host') host?: string,
    @Headers('x-jwt-tenant') jwtTenantSlug?: string,
  ) {
    const slug = this.tenantContext.resolveTenant({ headerSlug, host, jwtTenantSlug });
    this.tenantContext.consumeTenantQuota(slug, 10);

    return this.tenantContext.runInContext(
      { tenantId: `id:${slug}`, tenantSlug: slug },
      async () => {
        const tx = this.tenantContext.runWithRlsTransaction(
          { dbRoleHasBypassRls: false, forceRowLevelSecurity: true, isLocal: true },
          (tenantId) => ({ scopedTenantId: tenantId }),
        );
        return tx;
      },
    );
  }
}
```

> [!CAUTION]
> **Keamanan:** Header `x-jwt-tenant` pada controller lab di atas hanya dipakai sebagai stub simulasi untuk menguji pencocokan anti-spoofing tanpa setup auth server. Di aplikasi production AntreRapi, klaim `tenantSlug`/`tenantId` **tidak pernah** dibaca dari header bebas yang dikirim client—klaim itu harus diambil dari payload JWT yang signature-nya sudah diverifikasi oleh guard autentikasi (misalnya `@nestjs/jwt`).

Sementara itu, `src/app.module.ts` mendaftarkan `TenantOpsController` dan menyediakan `TenantContextService` sebagai provider singleton (serta mengekspornya agar modul lain dapat memakainya). File `src/main.ts` melakukan bootstrap Express standar di `PORT` atau default `3000`.

### Langkah 5 · Mengimplementasikan adapter PostgreSQL nyata di `PgMultiTenantRepository`

Bagian paling krusial di modul ini adalah `kode/antrerapi-multitenancy/src/pg-multitenant.repository.ts`, yang memperagakan pola production sesungguhnya di atas driver `pg` (`Pool` dan `PoolClient`):

```typescript
// File: kode/antrerapi-multitenancy/src/pg-multitenant.repository.ts
import { ForbiddenException } from '@nestjs/common';
import type { Pool, PoolClient } from 'pg';
import type { TenantContextService } from './tenant-context.service.js';

export interface MtBookingRow {
  id: string;
  tenant_id: string;
  customer_name: string;
}

/**
 * Adapter PostgreSQL RLS nyata berbasis AsyncLocalStorage + transaction-local set_config.
 * Setiap transaksi wajib berjalan dengan role aplikasi NOBYPASSRLS agar policy RLS ditegakkan oleh database.
 */
export class PgMultiTenantRepository {
  constructor(
    private readonly pool: Pool,
    private readonly tenantContext: TenantContextService,
  ) {}

  private async withTenantTx<T>(fn: (client: PoolClient, tenantId: string) => Promise<T>): Promise<T> {
    const ctx = this.tenantContext.getCurrentTenant();
    if (!ctx?.tenantId) {
      throw new ForbiddenException('Tenant context kosong: set_config RLS dibatalkan');
    }

    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query("SELECT set_config('app.tenant_id', $1, true)", [ctx.tenantId]);
      const result = await fn(client, ctx.tenantId);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async insertBooking(id: string, customerName: string): Promise<MtBookingRow> {
    return this.withTenantTx(async (client, tenantId) => {
      const res = await client.query<MtBookingRow>(
        'INSERT INTO mt_bookings (id, tenant_id, customer_name) VALUES ($1, $2, $3) RETURNING id, tenant_id, customer_name',
        [id, tenantId, customerName],
      );
      return res.rows[0]!;
    });
  }

  async listBookings(): Promise<MtBookingRow[]> {
    return this.withTenantTx(async (client) => {
      const res = await client.query<MtBookingRow>(
        'SELECT id, tenant_id, customer_name FROM mt_bookings ORDER BY id ASC',
      );
      return res.rows;
    });
  }
}
```

Perhatikan empat detail rekayasa yang membuat `withTenantTx` aman di production:

1. **Fail-closed sebelum meminjam koneksi pool:** Pengecekan `if (!ctx?.tenantId)` dilakukan *sebelum* `await this.pool.connect()`, sehingga request ilegal tanpa konteks tenant tidak ikut membebani antrean koneksi pool.
2. **Satu `PoolClient` untuk seluruh transaksi:** Di `node-postgres`, memanggil `pool.query('BEGIN')` lalu `pool.query('SELECT ...')` adalah kesalahan fatal karena setiap panggilan bisa meminjam koneksi berbeda. `withTenantTx` meminjam satu `client` secara eksplisit dan melewatkannya ke callback `fn`.
3. **Parameterized `set_config` dengan `is_local = true`:** Nilai `ctx.tenantId` dikirim lewat bind parameter `$1` sebagai [parameterized query](../../../05-lampiran/glosarium.md#parameterized-query) sehingga aman dari SQL injection, sekaligus terbatas hanya selama transaksi berjalan.
4. **Blok `try / catch / finally` lengkap:** Bila query di tengah transaksi melempar exception, `ROLLBACK` dijalankan agar koneksi tidak tertinggal dalam status aborted transaction, lalu `client.release()` di `finally` menjamin koneksi selalu dikembalikan ke pool.

### Langkah 6 · Memverifikasi dengan unit test dan test integrasi PostgreSQL

File `test/multitenancy.spec.ts` menguji endpoint `/tenants/rls-check` via Supertest (skenario normal `200`, skenario spoofing `403`, penolakan `BYPASSRLS`, dan batas noisy neighbor per tenant). Sementara itu, `test/postgres-multitenancy.integration.spec.ts` membuktikan isolasi nyata di PostgreSQL:

```typescript
// File: kode/antrerapi-multitenancy/test/postgres-multitenancy.integration.spec.ts
  it('mengisolasi baris antar-tenant memakai FORCE RLS dan set_config lokal di bawah AsyncLocalStorage', async () => {
    await Promise.all([
      tenantCtx.runInContext({ tenantId: 't-melati', tenantSlug: 'salon-melati' }, () =>
        repo.insertBooking('mt-001', 'Siti'),
      ),
      tenantCtx.runInContext({ tenantId: 't-senja', tenantSlug: 'klinik-senja' }, () =>
        repo.insertBooking('mt-002', 'Budi'),
      ),
    ]);

    const melatiRows = await tenantCtx.runInContext(
      { tenantId: 't-melati', tenantSlug: 'salon-melati' },
      () => repo.listBookings(),
    );
    const senjaRows = await tenantCtx.runInContext(
      { tenantId: 't-senja', tenantSlug: 'klinik-senja' },
      () => repo.listBookings(),
    );

    expect(melatiRows.map((r) => r.id)).toEqual(['mt-001']);
    expect(senjaRows.map((r) => r.id)).toEqual(['mt-002']);

    // Query tanpa app.tenant_id mengembalikan 0 baris karena policy NULLIF(current_setting(...), '').
    const empty = await appPool.query('SELECT id FROM mt_bookings');
    expect(empty.rowCount).toBe(0);
  });
```

Perhatikan bagaimana pengujian terakhir (`appPool.query('SELECT id FROM mt_bookings')`) dijalankan tanpa `tenantCtx` maupun klausa `WHERE`, dan tetap menghasilkan `rowCount === 0`. Selain itu, `insertBooking` milik `salon-melati` dan `klinik-senja` dieksekusi bersamaan lewat `Promise.all`—membuktikan bahwa `AsyncLocalStorage` dan `set_config` lokal transaksi tidak saling tercampur meski dua operasi tumpang tindih.

### Menjalankan dan menguji

Jalankan skrip verifikasi otomatis modul dari folder `03-nestjs/bagian-7-topik-khusus/50-multi-tenancy-lanjutan`:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Hasil yang diharapkan (saat `DATABASE_URL` tidak disetel, suite integrasi PostgreSQL dilewati secara eksplisit):

```text
> antrerapi-multitenancy@0.1.0 build ...
> tsc -p tsconfig.build.json

> antrerapi-multitenancy@0.1.0 typecheck ...
> tsc --noEmit

> antrerapi-multitenancy@0.1.0 test ...
> vitest run

 ↓ test/postgres-multitenancy.integration.spec.ts (1 test | 1 skipped)
 ✓ test/multitenancy.spec.ts (2 tests) 461ms

 Test Files  1 passed | 1 skipped (2)
      Tests  2 passed | 1 skipped (3)

LULUS antrerapi-multitenancy
```

Untuk menjalankan test integrasi RLS nyata terhadap PostgreSQL dari [infra](../../../infra/README.md) (sesuaikan kredensial admin dev lokal Anda):

```powershell
Push-Location .\kode\antrerapi-multitenancy
$env:DATABASE_URL = 'postgresql://postgres:ganti-password-lokal@localhost:5432/antrerapi_dev'
pnpm run test:pg
Pop-Location
```

Untuk memverifikasi keempat solusi latihan secara cepat menggunakan test runner bawaan Node.js:

```powershell
node --test .\solusi\latihan-1\tenant-resolution.test.ts .\solusi\latihan-2\cls-tenant-context.test.ts .\solusi\latihan-3\rls-tx-config.test.ts .\solusi\latihan-4\noisy-neighbor-limiter.test.ts
```

Hasil yang diharapkan:

```text
ℹ tests 4
ℹ suites 4
ℹ pass 4
ℹ fail 0
ℹ skipped 0
```

## Konvensi & best practice production

Saat mengangkat arsitektur multi-tenancy dari lab menuju layanan SaaS production seperti **AntreRapi**, tim engineering biasanya membakukan praktik berikut:

- **Pemisahan role database:** Gunakan `migrator` (pemilik tabel, hanya di job migration CI/CD), `app_runtime` (`NOSUPERUSER`, `NOBYPASSRLS`, hak DML minimum), dan `support_readonly` untuk audit tiket. Cek atribut role di CI lewat `SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user`.
- **Kompatibilitas PgBouncer:** Pada mode transaction pooling, `set_config('app.tenant_id', $1, true)` 100% aman karena scope-nya hanya selama transaksi. Hindari `SET` ber-scope sesi maupun `LISTEN`/`NOTIFY` pada pool transaction mode.
- **Composite foreign key:** Referential integrity PostgreSQL melewati RLS. Pasang [composite foreign key](../../../05-lampiran/glosarium.md#composite-foreign-key) `(tenant_id, staff_id) REFERENCES staff (tenant_id, id)` agar relasi lintas tenant mustahil tersimpan.
- **Isolasi di luar PostgreSQL:** Pakai prefix konsisten di semua komponen: key Redis `t:{tenantId}:availability:{date}`, prefix S3/SeaweedFS `tenants/{tenantId}/exports/...`, room Socket.IO `tenant:{tenantId}`, dan payload job BullMQ/NATS yang membawa `tenantId` eksplisit.
- **Kardinalitas metrik:** Jangan taruh `tenantId` sebagai label metrik Prometheus agar tidak meledakkan time series. Catat `tenantId` sebagai atribut structured log (Pino) dan trace span (OpenTelemetry).
- **Index untuk RLS:** Letakkan `tenant_id` di kolom terdepan index bisnis (misalnya `(tenant_id, starts_at)`) agar PostgreSQL tidak jatuh ke sequential scan saat predikat RLS disuntikkan.
- **Audit UU PDP (`BR-34`, `BR-35`, `BR-38`):** Akses lintas tenant oleh platform admin wajib berbasis tiket tertulis, memakai role terbatas, dan tercatat di `AuditEntry` append-only.

> [!IMPORTANT]
> **Di production:** Selalu jalankan `set_config('app.tenant_id', $1, true)` di dalam transaksi eksplisit (`isLocal = true`) dengan parameter bind `$1`. Memakai `SET app.tenant_id` tanpa scope transaksi dapat membocorkan konteks tenant ke request berikutnya yang memakai ulang koneksi dari pool, terlebih saat memakai PgBouncer atau `pg.Pool`.

## Kesalahan umum (anti-pattern)

### 1. Memakai `SET app.tenant_id` (scope sesi) di atas connection pool

```typescript
// Contoh anti-pattern — jangan dijalankan di production
const client = await pool.connect();
try {
  await client.query(`SET app.tenant_id = '${tenantId}'`);
  const res = await client.query('SELECT id FROM mt_bookings');
  return res.rows;
} finally {
  client.release();
}
```

Akibatnya: `SET` tanpa `LOCAL` menempel sepanjang umur sesi koneksi fisik. Saat `client.release()` mengembalikan koneksi ke pool, request berikutnya yang meminjam koneksi yang sama mewarisi `app.tenant_id` milik tenant sebelumnya—kebocoran data lintas tenant yang sangat sulit direproduksi secara lokal karena hanya muncul saat trafik konkuren.

```typescript
// File: kode/antrerapi-multitenancy/src/pg-multitenant.repository.ts
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query("SELECT set_config('app.tenant_id', $1, true)", [ctx.tenantId]);
      const result = await fn(client, ctx.tenantId);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
```

### 2. Menginterpolasi string `tenantId` langsung ke SQL `set_config`

```typescript
// Contoh anti-pattern — jangan dijalankan di production (serupa dengan string simulator di unit test)
const setConfigSql = `SELECT set_config('app.tenant_id', '${tenantId}', true)`;
await client.query(setConfigSql);
```

Akibatnya: jika `tenantId` pernah berisi karakter kutip tunggal atau input berbahaya yang lolos validasi awal (terutama bila berasal dari slug/header), interpolasi langsung membuka celah SQL injection tepat pada baris pertama setiap transaksi database. Di `TenantContextService`, string tersebut hanya dipakai untuk assertion simulator offline; eksekusi driver nyata wajib memakai bind parameter.

```typescript
// File: kode/antrerapi-multitenancy/src/pg-multitenant.repository.ts
await client.query("SELECT set_config('app.tenant_id', $1, true)", [ctx.tenantId]);
```

### 3. Menghubungkan aplikasi memakai role pemilik tabel atau `BYPASSRLS`

```sql
-- Contoh anti-pattern — jangan dijalankan di production
ALTER TABLE mt_bookings ENABLE ROW LEVEL SECURITY;
-- Tidak ada FORCE ROW LEVEL SECURITY, dan aplikasi login sebagai user migration (table owner)
-- atau superuser yang memiliki hak BYPASSRLS.
```

Akibatnya: PostgreSQL melewati seluruh policy RLS secara diam-diam tanpa error maupun peringatan. Seluruh test fungsional tampak hijau, tetapi begitu ada satu query yang lupa filter `WHERE tenant_id`, seluruh data pelanggan langsung bocor.

```sql
-- File: kode/antrerapi-multitenancy/sql/multitenancy-rls.sql
CREATE ROLE antrerapi_mt_app LOGIN PASSWORD 'antrerapi_mt_dev' NOSUPERUSER NOBYPASSRLS;
ALTER TABLE mt_bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE mt_bookings FORCE ROW LEVEL SECURITY;
```

### 4. Menyimpan `tenantId` pada field mutable di service singleton NestJS

```typescript
// Contoh anti-pattern — jangan dijalankan di production
@Injectable()
export class BookingContextService {
  private currentTenantId?: string; // Field bersama di singleton!

  setTenant(tenantId: string) {
    this.currentTenantId = tenantId;
  }

  getTenant() {
    return this.currentTenantId;
  }
}
```

Akibatnya: karena default scope NestJS adalah singleton, request B yang masuk saat request A sedang menunggu `await db.query(...)` akan menimpa `this.currentTenantId`. Saat request A melanjutkan eksekusi, ia membaca dan menulis data menggunakan ID milik tenant B (cross-tenant race condition).

```typescript
// File: kode/antrerapi-multitenancy/src/tenant-context.service.ts
  private readonly als = new AsyncLocalStorage<TenantClsStore>();

  runInContext<T>(store: TenantClsStore, fn: () => Promise<T>): Promise<T> {
    return this.als.run(store, fn);
  }

  getCurrentTenant(): TenantClsStore | undefined {
    return this.als.getStore();
  }
```

### 5. Mempercayai header `X-Tenant-Slug` tanpa pencocokan terhadap JWT terverifikasi

```typescript
// Contoh anti-pattern — jangan dijalankan di production
const tenantSlug = req.headers['x-tenant-slug'] as string;
// Langsung dipakai tanpa mencocokkan dengan klaim JWT user yang sedang login!
return bookingService.findAllForTenant(tenantSlug);
```

Akibatnya: user sah dari tenant `salon-melati` cukup mengubah nilai header `X-Tenant-Slug: klinik-senja` di HTTP client (cURL/Postman/DevTools) untuk membaca seluruh jadwal dan data pelanggan Klinik Kecantikan Senja.

```typescript
// File: kode/antrerapi-multitenancy/src/tenant-context.service.ts
    if (input.jwtTenantSlug && input.jwtTenantSlug !== resolved) {
      throw new ForbiddenException('Tenant pada JWT tidak cocok dengan header/subdomain');
    }
```

> [!WARNING]
> **Jebakan:** Jika aplikasi terhubung ke PostgreSQL memakai role pemilik tabel atau superuser dengan hak `BYPASSRLS`, semua policy RLS akan dilewati secara diam-diam dan test isolasi tampak lulus padahal tidak terlindungi. Selalu sertakan assertion negatif di integration test: jalankan query tanpa `set_config` memakai pool aplikasi dan pastikan hasilnya `0` baris (`rowCount === 0`), bukan seluruh baris seed.

## Di dunia nyata

Di **AntreRapi (PT Antre Rapi Nusantara)**, arsitektur multi-tenancy lanjutan ini langsung terasa dampaknya pada operasional harian lintas ratusan usaha jasa di Indonesia. Tiga tenant fiktif dari data seed capstone menunjukkan variasi beban dan risiko yang sangat nyata:

- **Barbershop Kumis Rapi (`kumis-rapi`, Makassar, paket Free):** Memakai 1 staf dan rata-rata hanya puluhan booking per bulan. Bagi tenant seperti ini, biaya operasional schema-per-tenant atau database terpisah tidak masuk akal secara ekonomi; model shared + RLS memungkinkan AntreRapi menawarkan tier Free dengan margin sehat.
- **Salon Melati Ayu (`salon-melati`, Jakarta, paket Pro):** Memakai widget booking di Instagram link-in-bio (mengirim `X-Tenant-Slug` publik dengan API key) sekaligus dashboard admin (memakai JWT terautentikasi). Di hari gajian atau menjelang libur panjang, trafik widget salon ini dapat melonjak tajam. Kuota rate limit per tenant memastikan lonjakan `salon-melati` mendapat `429` hanya pada dirinya sendiri tanpa membuat booking `kumis-rapi` ikut gagal.
- **Klinik Kecantikan Senja (`klinik-senja`, Jayapura, paket Business):** Mengaktifkan chatbot WhatsApp dengan FAQ RAG di `pgvector`. Di sini berlaku tantangan ekstra: tenant ditentukan dari nomor WhatsApp tujuan (`phone_number_id`), bukan dari output model LLM. Seluruh tabel potongan embedding `faq_chunk` berada di bawah `FORCE ROW LEVEL SECURITY` yang sama agar konteks retrieval AI klinik tidak pernah tercampur dengan FAQ salon lain.

Dari sisi kepatuhan hukum, posisi AntreRapi sebagai **prosesor data pribadi** bagi tenant (`BR-34` berdasarkan UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi) membuat isolasi RLS dan `AuditEntry` menjadi bagian dari nilai jual B2B. Saat pemilik klinik kecantikan enterprise menanyakan jaminan keamanan data pelanggan, tim engineering AntreRapi dapat menunjukkan bukti konkret berupa test integrasi otomatis `FORCE RLS`, pemisahan role `NOBYPASSRLS`, serta mekanisme `set_config` lokal transaksi—bukan sekadar janji di slide presentasi.

## Latihan

Kerjakan empat latihan berjenjang berikut tanpa melihat folder `solusi/` terlebih dahulu. Masing-masing solusi menggunakan test runner bawaan Node.js (`node --test`).

1. **[Dasar] Tenant Resolution Anti-Spoofing (`solusi/latihan-1`):** Implementasikan fungsi `resolveSafeTenant(headerSlug?, host?, jwtTenant?)` yang mengekstrak slug dari subdomain `.antrerapi.test` bila header kosong, menolak bila tidak ada tenant sama sekali, dan melempar error bila klaim JWT berbeda dengan target header/subdomain.
   - *Kriteria selesai:* perintah `node --test .\solusi\latihan-1\tenant-resolution.test.ts` lulus (menerima subdomain konsisten dan melempar `TENANT_SPOOF_DETECTED` pada mismatch).
2. **[Menengah] CLS Tenant Context (`solusi/latihan-2`):** Buat wrapper `AsyncLocalStorage` yang menyimpan `tenantId` untuk dua eksekusi asinkron yang tumpang tindih dengan jeda waktu berbeda (`20 ms` vs `5 ms`) tanpa saling menimpa state.
   - *Kriteria selesai:* perintah `node --test .\solusi\latihan-2\cls-tenant-context.test.ts` lulus dan mengembalikan `['tenant-A', 'tenant-B']` secara konsisten pada `Promise.all`.
3. **[Menengah] RLS Transaction Guard (`solusi/latihan-3`):** Buat guard `buildRlsSetConfig(tenantId, opts)` yang menolak koneksi bila `bypassRls` bernilai `true` atau `isLocal` bernilai `false`, lalu menghasilkan SQL `set_config` ber-scope lokal transaksi.
   - *Kriteria selesai:* perintah `node --test .\solusi\latihan-3\rls-tx-config.test.ts` lulus (melempar `ROLE_HAS_BYPASSRLS` dan `SET_CONFIG_MUST_BE_LOCAL` untuk konfigurasi tidak aman, lalu mengembalikan string SQL dengan argumen ketiga `true`).
4. **[Tantangan] Noisy Neighbor Limiter (`solusi/latihan-4`):** Rancang class `TenantRateLimiter` yang melacak pemakaian kuota secara terpisah per `tenantSlug` sehingga burst request dari `tenant-promo` ditolak saat melampaui batas sementara `tenant-normal` tetap lolos. Sebagai pengayaan mandiri, kembangkan versi dengan reset sliding window per menit berbasis abstraksi clock yang bisa di-inject atau backend Redis.
   - *Kriteria selesai:* perintah `node --test .\solusi\latihan-4\noisy-neighbor-limiter.test.ts` lulus (request ke-3 untuk `tenant-promo` ditolak dengan `false`, sedangkan request pertama `tenant-normal` tetap `true`).

## Ringkasan

- Model **shared database + RLS** paling ekonomis dan mudah dikelola untuk SaaS UMKM berskala ribuan tenant seperti AntreRapi; **schema-per-tenant** menaikkan beban migration dan katalog PostgreSQL saat > 500 tenant, sedangkan **database-per-tenant** cocok hanya untuk kebutuhan enterprise atau regulasi khusus.
- Resolusi tenant dari `X-Tenant-Slug` atau subdomain wajib dicocokkan silang dengan klaim JWT terverifikasi pada endpoint terautentikasi; setiap ketidakcocokan ditolak dengan `403 Forbidden`.
- **`AsyncLocalStorage`** (dan `nestjs-cls`) menjaga konteks `tenantId` tetap terisolasi antar-request paralel tanpa mengubah provider NestJS menjadi `Scope.REQUEST` yang membebani performa.
- Saat melintasi batas proses (BullMQ, NATS), konteks `AsyncLocalStorage` tidak ikut berpindah—kirim `tenantId` secara eksplisit di payload dan buka ulang konteks di worker.
- Penegakan RLS PostgreSQL yang benar membutuhkan tiga syarat sekaligus: `ENABLE` + **`FORCE ROW LEVEL SECURITY`**, role aplikasi `NOSUPERUSER NOBYPASSRLS`, dan policy `USING`/`WITH CHECK` berbasis `NULLIF(current_setting('app.tenant_id', true), '')`.
- Selalu panggil parameterized **`set_config('app.tenant_id', $1, true)`** di dalam transaksi eksplisit (`BEGIN ... COMMIT`) agar konteks tidak bocor ke koneksi lain di connection pool atau PgBouncer.
- Mitigasi **noisy neighbor** membutuhkan batas per tenant di semua resource bersama (rate limit Redis sesuai plan, `statement_timeout`, batas concurrency pool, dan pemisahan queue prioritas).

## Referensi resmi

- [PostgreSQL Documentation — Row Security Policies (DDL Row Security)](https://www.postgresql.org/docs/current/ddl-rowsecurity.html)
- [PostgreSQL Documentation — System Administration Functions (`set_config` & `current_setting`)](https://www.postgresql.org/docs/current/functions-admin.html)
- [Node.js Documentation — Asynchronous context tracking (`AsyncLocalStorage`)](https://nodejs.org/api/async_context.html)
- [NestJS Documentation — Injection scopes (`DEFAULT`, `REQUEST`, `TRANSIENT`)](https://docs.nestjs.com/fundamentals/injection-scopes)
- [nestjs-cls — Official Documentation](https://papooch.github.io/nestjs-cls/)
- [Prisma Documentation — Client Extensions (`$extends`)](https://www.prisma.io/docs/orm/prisma-client/client-extensions)
- [node-postgres (`pg`) — Connection Pooling](https://node-postgres.com/features/pooling)
- [UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi (JDIH BPK)](https://peraturan.bpk.go.id/Details/229798/uu-no-27-tahun-2022)

## Checkpoint capstone

Terapkan konsep modul ini ke [Capstone SaaS Booking M5](../../capstone-saas-booking/README.md) untuk memenuhi Acceptance Criteria multi-tenancy lanjutan:

- [ ] Tenant context memakai `nestjs-cls` (`AsyncLocalStorage`) tanpa menjadikan service/repository utama `Scope.REQUEST`.
- [ ] Prisma Client Extension (atau repository transaction wrapper) menjalankan parameterized `set_config('app.tenant_id', $1, true)` di dalam transaksi dengan role aplikasi `NOBYPASSRLS` dan `FORCE ROW LEVEL SECURITY`.
- [ ] Test integrasi membuktikan query tanpa `app.tenant_id` mengembalikan `0` baris serta menolak spoofing `X-Tenant-Slug` vs klaim JWT (`403 Forbidden`).
- [ ] ADR perbandingan shared + RLS terhadap schema-per-tenant (biaya migration, connection pool, noisy neighbor) terdokumentasi di `docs/adr/`.
- [ ] Batas rate limit per tenant (BR-21) dan `statement_timeout` terpasang untuk mencegah noisy neighbor.

---

← [49 · AI/LLM](../../bagian-6-integrasi/49-ai-llm/README.md) · [Bagian VII](../README.md) · [Silabus](../../../SILABUS.md) · [51 · Node.js internals](../51-nodejs-internals/README.md) →
