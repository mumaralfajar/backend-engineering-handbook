<!-- status:draft -->
# Modul 23 · Data access 1: ORM & migrations

> **Track:** NestJS (TypeScript) · **Bagian II:** Fondasi framework · **Level:** Menengah · **Estimasi:** ±6 jam
>
> **Prasyarat:** [Modul 22 · Request pipeline & cross-cutting concerns](../22-request-pipeline-dan-cross-cutting-concerns/README.md), Node.js 26 LTS, container PostgreSQL di [`infra/`](../../../infra/README.md)

Aplikasi pemesanan antrean SaaS PT Antre Rapi Nusantara (AntreRapi) harus menyimpan daftar [tenant](../../../05-lampiran/glosarium.md#tenant) salon dan klinik, lokasi outlet, serta katalog layanan dalam rupiah utuh (`bigint`) ke PostgreSQL 19, terisolasi per tenant, tanpa membiarkan schema database bergeser antar-developer. Modul ini membedah akses data di NestJS 12 ESM: [Prisma](../../../05-lampiran/glosarium.md#prisma) 7 dan operasi [CRUD](../../../05-lampiran/glosarium.md#crud), [migration](../../../05-lampiran/glosarium.md#migration) dan [seeding](../../../05-lampiran/glosarium.md#seeding) yang memenuhi sifat [idempotency](../../../05-lampiran/glosarium.md#idempotency), integrasi `PrismaService` ke [dependency injection](../../../05-lampiran/glosarium.md#dependency-injection) NestJS, [TypeORM](../../../05-lampiran/glosarium.md#typeorm) 1.1.4 sebagai pembanding, serta koneksi ke container PostgreSQL.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Memetakan model domain multi-tenant dan harga IDR berbasis `BigInt` di `schema.prisma`, menghasilkan client ESM Prisma 7 lewat `prisma.config.ts`, serta mengonfigurasi driver adapter `@prisma/adapter-pg`.
2. Membuat dan menerapkan migration (`prisma migrate dev` dan `migrate deploy`), membaca riwayat `_prisma_migrations`, dan menulis skrip seeding berbasis `upsert` yang aman diulang.
3. Mengintegrasikan `PrismaService` ke NestJS 12 (`OnModuleInit` dan `OnApplicationShutdown`), melakukan projection kolom dengan `select`, serta menerjemahkan error Prisma `P2002` dan `P2025` menjadi status HTTP yang tepat.
4. Membandingkan pendekatan schema-first Prisma 7 dengan pola Data Mapper TypeORM (`@Entity`, `ValueTransformer`, `Repository<T>`, dan `MigrationInterface` dengan `synchronize: false`).
5. Menghubungkan aplikasi NestJS dan test Vitest ke PostgreSQL 19 container [`infra/`](../../../infra/README.md) memakai schema terisolasi, tanpa menaruh kredensial di repository.

## Konsep

### Masalah yang diselesaikan

Menulis SQL mentah dengan library `pg` memberi kendali penuh, tetapi di aplikasi bisnis TypeScript cepat muncul tiga celah. Saat seseorang mengganti nama kolom, compiler (`tsc --noEmit`) tetap diam sampai query gagal di runtime. Riwayat perubahan schema antar-laptop kacau bila file `.sql` dijalankan manual tanpa catatan. Setiap module juga mengulang konversi row database menjadi object domain, dan di situ salah ketik mudah lolos.

[ORM](../../../05-lampiran/glosarium.md#orm) atau query client bertipe menutup celah itu dengan kontrak tipe yang mengikuti tabel, ditambah mekanisme migration terversi. Harganya: Anda tetap harus memahami SQL yang dihasilkan, dan alat-alat ini punya perilaku default yang perlu diperiksa. Di ekosistem NestJS ada dua pendekatan utama: **Prisma 7**, generator client bertipe statis dari satu file schema, dan **TypeORM 1.1.4**, ORM berbasis class TypeScript ber-[decorator](../../../05-lampiran/glosarium.md#decorator).

### Prisma 7: `prisma.config.ts`, `schema.prisma`, dan `@prisma/adapter-pg`

Prisma 7 mengubah arsitektur dibanding Prisma 6 ke bawah. Binary query engine Rust yang terpisah tidak lagi dipakai. Query dikompilasi oleh modul WebAssembly yang ikut di client hasil generate, lalu dieksekusi lewat driver JavaScript `pg` melalui [driver adapter](../../../05-lampiran/glosarium.md#driver-adapter) `@prisma/adapter-pg` di atas `pg.Pool`.

```mermaid
flowchart LR
    Config["schema.prisma + prisma.config.ts"] -->|prisma generate| Gen["Client ESM di src/generated/prisma"]
    Svc["CatalogService"] --> Ps["PrismaService"]
    Gen --> Ps
    Ps --> Adapter["PrismaPg (+ opsi schema)"]
    Adapter --> Pool["pg.Pool"]
    Pool --> Pg["PostgreSQL 19"]
```

Tiga perubahan yang wajib Anda tahu agar tidak mengikuti tutorial usang:

1. **URL database pindah dari `schema.prisma` ke `prisma.config.ts`.** Blok `datasource` di schema hanya menyebut `provider`.
2. **Generator `prisma-client` dengan `output` eksplisit.** Generator lama `prisma-client-js` menulis ke dalam `node_modules`. Generator baru menulis ke source tree Anda, dan `moduleFormat = "esm"` serta `importFileExtension = "js"` membuat hasilnya cocok dengan `moduleResolution: "nodenext"`.
3. **Driver adapter dibuat eksplisit.** `new PrismaClient({ adapter })` menerima instance `PrismaPg`.

Perubahan keempat sering mengejutkan: **Prisma 7 tidak lagi memuat `.env` secara otomatis**. Baris `import 'dotenv/config'` harus ada di setiap pintu masuk yang membaca `DATABASE_URL`, yaitu `prisma.config.ts` (untuk Prisma CLI), `main.ts`, `smoke.ts`, dan skrip seed. Vitest juga tidak mengisi `process.env` dari `.env`, sehingga [`vitest.config.ts`](kode/antrerapi-data/vitest.config.ts) memuat `dotenv/config` lewat `setupFiles`.

```typescript
// File: antrerapi-data/prisma.config.ts
import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'node dist/prisma/seed.js',
  },
  datasource: {
    url:
      process.env.DATABASE_URL ??
      'postgresql://postgres:placeholder@localhost:5432/belajar?schema=m23_demo',
  },
});
```

URL placeholder di akhir bukan kredensial sungguhan. Ia ada agar `prisma generate`, yang tidak membuka koneksi, tetap jalan di mesin build tanpa `DATABASE_URL`.

Model domainnya ada di [`prisma/schema.prisma`](kode/antrerapi-data/prisma/schema.prisma):

```prisma
// File: antrerapi-data/prisma/schema.prisma
generator client {
  provider            = "prisma-client"
  output              = "../src/generated/prisma"
  moduleFormat        = "esm"
  importFileExtension = "js"
}

datasource db {
  provider = "postgresql"
}

enum TenantPlan {
  STARTER
  PRO
  ENTERPRISE
}

model Tenant {
  id           String        @id @default(uuid(7)) @db.Uuid
  slug         String        @unique @db.VarChar(60)
  businessName String        @map("business_name") @db.VarChar(120)
  plan         TenantPlan    @default(STARTER)
  timezone     String        @default("Asia/Jakarta") @db.VarChar(40)
  createdAt    DateTime      @default(now()) @map("created_at") @db.Timestamptz(6)
  outlets      Outlet[]
  services     ServiceItem[]

  @@map("tenants")
}
// ... model Outlet dan ServiceItem
```

Beberapa pilihan pemodelan:

- **`@default(uuid(7)) @db.Uuid`**: Prisma membangkitkan UUID versi 7 di sisi client dan menyimpannya sebagai tipe `UUID` 16 byte. ID-nya terurut menurut waktu, sehingga ramah untuk index B-Tree.
- **`@@map` dan `@map`**: kode TypeScript memakai `camelCase` (`priceIdr`, `createdAt`), tabel dan kolom PostgreSQL memakai `snake_case` (`service_items`, `price_idr`).
- **Uang IDR memakai `BigInt`**, yang di PostgreSQL menjadi `BIGINT`. Nominal rupiah tidak pernah disimpan sebagai float. Di DTO JSON, nilainya diubah eksplisit menjadi string karena `JSON.stringify` melempar `TypeError` bila bertemu `bigint`.

### CRUD Prisma Client, projection `select`, dan terjemahan error

Biasakan memakai `select`. Teknik [projection](../../../05-lampiran/glosarium.md#projection) ini membuat PostgreSQL hanya mengirim kolom yang dibutuhkan [DTO](../../../05-lampiran/glosarium.md#dto), dan field internal tidak ikut bocor. Pembuatan data di [`catalog.service.ts`](kode/antrerapi-data/src/catalog/catalog.service.ts):

```typescript
// File: antrerapi-data/src/catalog/catalog.service.ts
const serviceSelection = {
  id: true,
  code: true,
  name: true,
  durationMinutes: true,
  bufferMinutes: true,
  priceIdr: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} as const;
// ...
  public async create(tenantSlug: string, input: CreateServiceInput): Promise<ServiceItemDto> {
    const tenant = await this.requireTenantBySlug(tenantSlug);
    const normalizedCode = input.code.trim().toUpperCase();
    try {
      const created = await this.prisma.serviceItem.create({
        data: {
          tenantId: tenant.id,
          code: normalizedCode,
          name: input.name,
          durationMinutes: input.durationMinutes,
          bufferMinutes: input.bufferMinutes,
          priceIdr: BigInt(input.priceIdr),
        },
        select: serviceSelection,
      });
      return toServiceItemDto(tenant.slug, created);
    } catch (error: unknown) {
      mapPrismaErrorToHttp(error, `Layanan ${normalizedCode}`);
    }
  }
```

Baca, daftar, dan hapus memakai pola yang sama. Perhatikan bahwa **setiap query menyertakan `tenantId`**:

```typescript
// File: antrerapi-data/src/catalog/catalog.service.ts
// ...
    const rows = await this.prisma.serviceItem.findMany({
      where: { tenantId: tenant.id, isActive: true },
      orderBy: { code: 'asc' },
      select: serviceSelection,
    });
// ...
    const row = await this.prisma.serviceItem.findUnique({
      where: { tenantId_code: { tenantId: tenant.id, code: normalizedCode } },
      select: serviceSelection,
    });
// ...
      await this.prisma.serviceItem.delete({
        where: { tenantId_code: { tenantId: tenant.id, code: normalizedCode } },
      });
// ...
```

`tenantId_code` adalah nama yang Prisma berikan untuk `@@unique([tenantId, code])`. Mencari hanya berdasarkan `code` akan membuat satu tenant bisa membaca, mengubah, atau menghapus layanan tenant lain. Karena kebocoran seperti ini tidak terlihat saat data uji hanya milik satu tenant, test E2E modul ini memanggil layanan `salon-melati` lewat URL `klinik-sehat`, mengharapkan `404`, lalu memastikan datanya tidak berubah.

`findMany` di atas tidak memakai `take`, sehingga `GET .../services` mengembalikan seluruh layanan aktif milik tenant tanpa batas. Endpoint ini belum layak production sebelum diberi [pagination](../../../05-lampiran/glosarium.md#pagination) seperti di [Modul 20](../20-rest-api-routing-dto-pagination-dan-versioning/README.md). Pagination yang efisien dengan Prisma dibahas di [Modul 24](../24-data-access-relasi-dan-performa-query/README.md).

`update` hanya mengirim field yang ada di body, lewat spread bersyarat seperti `...(input.name !== undefined ? { name: input.name } : {})`. SQL-nya hanya mengubah kolom yang dikirim dan `updated_at`.

Itu belum mencegah [lost update](../../../05-lampiran/glosarium.md#lost-update). Dua admin melihat harga yang sama, lalu masing-masing mengirim `PATCH` berisi harga baru: keduanya mendapat `200`, dan yang datang belakangan menimpa yang pertama tanpa peringatan. Membungkus `update` dengan transaksi tidak menolong, karena harga basi itu dibaca client di request sebelumnya. Untuk perubahan relatif, `{ increment: 5000n }` membuat database yang menghitung dari nilai terkini. Pada pembanding TypeORM di bawah, `updatePrice` lebih rawan: `save()` menulis setiap kolom yang berbeda dari isi database saat itu, sehingga nama yang diubah request lain di antara `findOneBy` dan `save()` kembali ke nama lama. Penangkalnya, misalnya [optimistic locking](../../../05-lampiran/glosarium.md#optimistic-locking) dengan kolom `version`, dibahas di [Modul 25](../25-data-access-transaksi-concurrency-dan-idempotency/README.md).

Jangan biarkan error database mentah lolos menjadi `500 Internal Server Error`. Helper [`mapPrismaErrorToHttp`](kode/antrerapi-data/src/prisma/prisma-errors.ts) memeriksa `Prisma.PrismaClientKnownRequestError`: kode **`P2002`** (pelanggaran constraint unik, misalnya duplikat `(tenant_id, code)`) menjadi `409 Conflict`, sedangkan **`P2025`** (baris target `update` atau `delete` tidak ada) menjadi `404 Not Found`.

Sebagian besar kegagalan seharusnya dicegah sebelum menyentuh database. Schema [Zod](../../../05-lampiran/glosarium.md#zod) di [`catalog.dto.ts`](kode/antrerapi-data/src/catalog/catalog.dto.ts) menolak hal-hal yang akan membuat PostgreSQL melempar error: harga di atas batas `BIGINT`, karakter NUL di teks, dan kode di luar pola.

```typescript
// File: antrerapi-data/src/catalog/catalog.dto.ts
// Batas atas kolom BIGINT PostgreSQL (int8).
const MAX_BIGINT = 9223372036854775807n;

const codeSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9-]{2,32}$/, 'Kode harus 2-32 karakter: huruf, angka, atau tanda hubung.');

const nameSchema = z
  .string()
  .trim()
  .min(2)
  .max(120)
  // PostgreSQL menolak karakter NUL di kolom teks.
  .refine((value) => !value.includes('\u0000'), 'Nama tidak boleh berisi karakter NUL.');

const priceIdrSchema = z.union(
  [
    z.string().refine((value) => /^\d{1,19}$/.test(value) && BigInt(value) <= MAX_BIGINT),
    z.number().int().nonnegative(),
  ],
  { error: 'Harga harus bilangan bulat rupiah dari 0 sampai batas BIGINT.' },
);
```

Pola kode diperiksa sebelum `toUpperCase()`, karena mengubah huruf bisa memanjangkan string (`ß` menjadi `SS`). Parameter path juga input: `GET .../services/%00` dijawab `404` oleh pemeriksaan di service, bukan diteruskan ke query.

### `prisma migrate` dan seeding idempoten

[Prisma Migrate](../../../05-lampiran/glosarium.md#prisma-migrate) menyimpan skrip SQL di `prisma/migrations/<timestamp>_<nama>/migration.sql` dan mencatat yang sudah dijalankan di tabel `_prisma_migrations`.

- **Development (`prisma migrate dev`)**: Prisma memutar ulang riwayat migration di [shadow database](../../../05-lampiran/glosarium.md#shadow-database) sementara, mendeteksi drift (database yang berbeda dari riwayatnya), lalu menulis file SQL baru. User database-nya harus boleh membuat database.
- **CI/CD, test, dan production (`prisma migrate deploy`)**: Prisma hanya menjalankan file di `prisma/migrations/` yang belum tercatat. Tidak ada shadow database dan tidak ada pembuatan file baru.

Karena migration adalah SQL biasa, Anda bisa menambahkan `CHECK` constraint yang tidak bisa dinyatakan di `schema.prisma`:

```sql
-- File: antrerapi-data/prisma/migrations/20261209000002_add_service_buffer_minutes/migration.sql
ALTER TABLE "service_items"
    ADD COLUMN "buffer_minutes" INTEGER NOT NULL DEFAULT 0
    CHECK ("buffer_minutes" >= 0);
```

Perhatikan `DEFAULT 0` di SQL itu. Tanpa default, PostgreSQL menolak menambah kolom `NOT NULL` ke tabel yang sudah berisi baris. Migration seperti itu lolos di database kosong milik test, lalu gagal di production. Karena itu, uji migration juga terhadap data yang menyerupai data asli. Untuk kolom yang tidak punya default masuk akal, pecah menjadi beberapa rilis: tambah kolom yang boleh `NULL`, isi datanya, baru jadikan `NOT NULL`.

Bila sebuah migration gagal di tengah deploy, `migrate deploy` berikutnya berhenti dengan `P3009` dan tidak menerapkan apa pun sampai kegagalan itu diselesaikan. Baca pesan error aslinya, periksa apakah ada statement yang sudah telanjur diterapkan, rapikan, lalu tandai dengan `prisma migrate resolve --rolled-back <nama_migration>`. Setelah SQL-nya diperbaiki, jalankan `deploy` lagi. Menyunting file di sini sah karena migration itu belum pernah berhasil diterapkan di mana pun; bila sudah berhasil di environment lain, tulis migration baru.

Deploy yang berjalan bersamaan dijaga [advisory lock](../../../05-lampiran/glosarium.md#advisory-lock). `migrate deploy` (juga `migrate dev` dan `migrate resolve`) menunggu lock itu paling lama 10 detik, dan batasnya tidak bisa diatur. Bila proses lain masih memegangnya, misalnya karena migration-nya berjalan lama, perintah gagal dengan `P1002` dan exit code 1 tanpa menerapkan atau mencatat apa pun. Ulangi setelah proses pertama selesai. Pesan pembukanya menyebut database timeout; penyebab aslinya ada di baris `Context`: `Timed out trying to acquire a postgres advisory lock`. Lock tetap diminta walaupun tidak ada migration tertunda, dan satu lock berlaku untuk seluruh database, bukan per schema. Karena itu, jalankan `migrate deploy` sebagai satu job deploy, bukan di skrip start setiap replika. Lock bisa dimatikan dengan environment variable `PRISMA_SCHEMA_DISABLE_ADVISORY_LOCK`, tetapi sesudah itu tidak ada lagi yang mencegah dua proses menerapkan migration sekaligus.

Di Prisma 7, **`migrate dev` dan `migrate reset` tidak lagi menjalankan seed**. Panggil `prisma db seed` (atau `pnpm run prisma:seed`) secara eksplisit. Skrip [`seed.ts`](kode/antrerapi-data/src/prisma/seed.ts) memakai `upsert`: baris dicari lewat kunci unik, diperbarui bila ada, dibuat bila belum ada. Menjalankannya dua kali tidak menggandakan data.

```typescript
// File: antrerapi-data/src/prisma/seed.ts
// ...
  await prisma.outlet.upsert({
    where: { tenantId_code: { tenantId: salon.id, code: 'KMG-01' } },
    update: { name: 'Cabang Kemang', address: 'Jl. Kemang Raya No. 12, Jakarta Selatan' },
    create: {
      tenantId: salon.id,
      code: 'KMG-01',
      name: 'Cabang Kemang',
      address: 'Jl. Kemang Raya No. 12, Jakarta Selatan',
    },
  });
// ...
```

Di production, perubahan schema bersifat **forward-only**. Prisma Migrate hanya menyimpan SQL maju. Bila sebuah rilis ternyata keliru, tim menulis migration baru yang memperbaikinya, bukan me-reset database.

File migration yang sudah diterapkan **tidak boleh disunting**, dan jangan berharap alat menjaganya untuk Anda. `_prisma_migrations` memang menyimpan checksum tiap file, tetapi `migrate deploy` tetap menjawab `No pending migrations to apply.` dengan exit code 0 walaupun isi migration lama sudah berubah. SQL tambahannya tidak pernah dijalankan, `migrate status` tetap menyatakan schema mutakhir, dan aplikasi tidak memeriksa apa pun saat start. Yang mendeteksinya adalah `migrate dev` di mesin developer: ia melaporkan migration `was modified after it was applied` lalu meminta reset, yang menghapus data. Pasang penjaga sendiri di CI, misalnya gagal bila migration yang sudah ada di `main` diubah, dihapus, atau diganti nama:

```powershell
git diff --exit-code --diff-filter=MDR origin/main...HEAD -- prisma/migrations
```

Soal drift, bedakan dua perintah. `prisma migrate status` hanya membandingkan **riwayat**: ada migration tertunda atau gagal atau tidak. Kolom yang ditambah manual tidak terlihat olehnya. Untuk membandingkan **isi database** dengan `schema.prisma`, pakai:

```powershell
pnpm exec prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code
```

Exit code 0 berarti tidak ada selisih, 2 berarti ada. Batasannya: `CHECK` constraint tidak ikut dibandingkan, sehingga `CHECK` yang dihapus manual tetap lolos. Itu sebabnya constraint penting juga diuji dengan test.

### Integrasi Prisma di NestJS (`PrismaService` dan `PrismaModule`)

Setiap `PrismaClient` dengan adapter punya pool koneksi sendiri. Membuat instance baru per request, atau per module, cepat menghabiskan koneksi database. Karena itu kita membungkusnya dalam satu provider singleton, [`PrismaService`](kode/antrerapi-data/src/prisma/prisma.service.ts), dan mengeksposnya lewat module `@Global()` bernama `PrismaModule`:

```typescript
// File: antrerapi-data/src/prisma/prisma.service.ts
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnApplicationShutdown {
  private readonly pool: Pool;

  public constructor(@Optional() @Inject(DATABASE_URL_TOKEN) configuredUrl?: string) {
    const connectionString = configuredUrl ?? process.env.DATABASE_URL;
    if (!connectionString || connectionString.trim().length === 0) {
      throw new Error('DATABASE_URL wajib diisi lewat .env atau environment variable.');
    }
    const connection = createPrismaPgConnection(connectionString);
    super({ adapter: connection.adapter });
    this.pool = connection.pool;
  }

  public async onModuleInit(): Promise<void> {
    // Dengan driver adapter pg, $connect() tidak membuka koneksi. Query nyata membuat
    // password salah atau database mati ketahuan saat startup, bukan saat request pertama.
    await this.$queryRaw`SELECT 1`;
  }

  // Dipanggil setelah server HTTP ditutup. Di onModuleDestroy() server masih melayani
  // request, sehingga menutup pool di sana membuat request yang sedang berjalan gagal.
  public async onApplicationShutdown(): Promise<void> {
    await this.$disconnect();
    await this.pool.end();
  }
}
```

Dua keputusan di sini layak diperhatikan.

**Fail-fast saat start.** Banyak contoh hanya memanggil `await this.$connect()`. Dengan `@prisma/adapter-pg`, panggilan itu berhasil walaupun password salah, port mati, atau database tidak ada, karena `pg.Pool` baru membuka koneksi saat ada query. Aplikasi lalu start dengan tampilan sehat dan menjawab `500` pada request pertama. `SELECT 1` memaksa satu koneksi nyata, dan test lifecycle membuktikan `init()` menolak password salah.

**Urutan [graceful shutdown](../../../05-lampiran/glosarium.md#graceful-shutdown).** Saat `app.close()` berjalan, NestJS memanggil `onModuleDestroy()`, lalu `beforeApplicationShutdown()`, menutup server HTTP, dan terakhir `onApplicationShutdown()`. Resource yang masih dibutuhkan request harus ditutup di hook terakhir. Bila `pool.end()` dipanggil di `onModuleDestroy()`, request yang sedang diproses saat deploy gagal dengan `Cannot use a pool after calling end on the pool`. [Test lifecycle](kode/antrerapi-data/test/prisma-lifecycle.spec.ts) menirukannya: tabel `tenants` dikunci agar satu request tertahan di database, `app.close()` dipanggil, kunci dilepas, lalu response-nya harus tetap `200`. Agar hook ini juga jalan saat proses menerima sinyal seperti `SIGTERM`, [`create-app.ts`](kode/antrerapi-data/src/create-app.ts) memanggil `app.enableShutdownHooks()`:

```typescript
// File: antrerapi-data/src/create-app.ts
export async function createApp(
  databaseUrl?: string,
  options: NestApplicationOptions = {},
): Promise<INestApplication> {
  const app = await NestFactory.create(AppModule.forRoot(databaseUrl), options);
  // Tanpa baris ini SIGTERM mematikan proses tanpa memanggil onApplicationShutdown().
  app.enableShutdownHooks();
  return app;
}
```

Constructor-nya tidak memakai [parameter properties](../../../05-lampiran/glosarium.md#parameter-properties), mengikuti konvensi track ini: field dideklarasikan eksplisit, selaras dengan `erasableSyntaxOnly`. `super()` dipanggil sebelum `this.pool` diisi karena class turunan JavaScript (sejak ES2015) melarang akses `this` sebelum `super()`.

### TypeORM 1.1.4 sebagai pembanding: entity, repository, dan migration

Banyak codebase NestJS memakai TypeORM lewat `@nestjs/typeorm`. Prisma menaruh definisi data di `schema.prisma`, sedangkan TypeORM menaruhnya pada class [entity](../../../05-lampiran/glosarium.md#entity). TypeORM mendukung pola [Data Mapper](../../../05-lampiran/glosarium.md#data-mapper) dan [Active Record](../../../05-lampiran/glosarium.md#active-record).

```mermaid
flowchart TB
    subgraph PrismaSide["Schema-first: Prisma 7"]
        P1["schema.prisma + migration.sql"] --> P2["prisma generate"]
        P2 --> P3["PrismaService + select"]
    end
    subgraph TypeormSide["Decorator class: TypeORM 1.1.4"]
        T1["Class @Entity + MigrationInterface"] --> T2["DataSource"]
        T2 --> T3["Repository di service"]
    end
```

Entity layanan di [`service-item.entity.ts`](kode/antrerapi-data/src/typeorm-compare/service-item.entity.ts):

```typescript
// File: antrerapi-data/src/typeorm-compare/service-item.entity.ts
@Entity({ name: 'typeorm_service_items' })
@Unique('uq_typeorm_service_tenant_code', ['tenantId', 'code'])
// Tanpa @Check, synchronize atau migration:generate menganggap constraint ini harus dihapus.
@Check('ck_typeorm_service_duration', '"duration_minutes" > 0')
@Check('ck_typeorm_service_price', '"price_idr" >= 0')
export class TypeormServiceItemEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;
// ...
  @Column({
    name: 'price_idr',
    type: 'bigint',
    transformer: bigintTransformer,
  })
  priceIdr!: bigint;
// ...
}
```

Migration TypeORM adalah class dengan `up()` dan `down()` ([file lengkap](kode/antrerapi-data/src/typeorm-compare/migrations/1765238400001-CreateTypeormServiceItems.ts)):

```typescript
// File: antrerapi-data/src/typeorm-compare/migrations/1765238400001-CreateTypeormServiceItems.ts
export class CreateTypeormServiceItems1765238400001 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const schema = resolveTargetSchema(queryRunner);
    await queryRunner.query(`
      CREATE TABLE "${schema}"."typeorm_service_items" (
        "id" UUID NOT NULL DEFAULT gen_random_uuid(),
// ... kolom dan constraint
      );
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const schema = resolveTargetSchema(queryRunner);
    await queryRunner.query(`DROP TABLE IF EXISTS "${schema}"."typeorm_service_items";`);
  }
}
```

Migration dijalankan eksplisit lewat `runMigrations()`, yang mencatat riwayatnya di tabel `migrations`. Project ini memanggilnya dari test:

```typescript
// File: antrerapi-data/test/typeorm-comparison.spec.ts
// ...
    const migrationDataSource = new DataSource(createTypeormPostgresOptions(ctx.schemaUrl));
    await migrationDataSource.initialize();
    try {
      await migrationDataSource.runMigrations();
    } finally {
      await migrationDataSource.destroy();
    }
// ...
```

Di NestJS, [`TypeormCompareModule`](kode/antrerapi-data/src/typeorm-compare/typeorm-compare.module.ts) mendaftarkan koneksi dengan `forRoot` dan repository dengan `forFeature`:

```typescript
// File: antrerapi-data/src/typeorm-compare/typeorm-compare.module.ts
// ...
      imports: [
        TypeOrmModule.forRoot(createTypeormPostgresOptions(connectionString)),
        TypeOrmModule.forFeature([TypeormServiceItemEntity]),
      ],
// ...
```

Service lalu menerima [repository](../../../05-lampiran/glosarium.md#repository-pattern) lewat `@InjectRepository` ([`typeorm-catalog.service.ts`](kode/antrerapi-data/src/typeorm-compare/typeorm-catalog.service.ts)):

```typescript
// File: antrerapi-data/src/typeorm-compare/typeorm-catalog.service.ts
// ...
  public constructor(
    @InjectRepository(TypeormServiceItemEntity)
    repository: Repository<TypeormServiceItemEntity>,
  ) {
    this.repository = repository;
  }

  public async listByTenant(tenantId: string): Promise<TypeormServiceItemEntity[]> {
    return this.repository.find({
      where: { tenantId, isActive: true },
      order: { code: 'ASC' },
    });
  }
// ...
    existing.priceIdr = newPriceIdr;
    return this.repository.save(existing);
// ...
```

Hal yang perlu diperhatikan saat memakai TypeORM:

- **`bigint` butuh dua hal.** Driver `pg` mengembalikan `BIGINT` sebagai `string`, jadi [`bigintTransformer`](kode/antrerapi-data/src/typeorm-compare/bigint.transformer.ts) mengonversinya dua arah. `type: 'bigint'` juga wajib ditulis, karena tipe yang terbaca dari metadata TypeScript adalah `BigInt`, yang ditolak dengan `DataTypeNotSupportedError`.
- **Tipe kolom lain sebaiknya eksplisit.** Tanpa `type`, `string` menjadi `character varying` dan `Date` menjadi `timestamp without time zone`. Itu tidak error, tetapi `timestamptz`, `uuid`, atau panjang `varchar` yang Anda maksud tidak akan terpakai.
- **`synchronize: false` belum berarti tanpa DDL.** Bila ada entity ber-`@PrimaryGeneratedColumn('uuid')`, TypeORM 1.1.4 secara default menjalankan `CREATE EXTENSION IF NOT EXISTS "uuid-ossp"` saat connect. [`typeorm-data-source.ts`](kode/antrerapi-data/src/typeorm-compare/typeorm-data-source.ts) mematikannya dengan `installExtensions: false`. Opsi `uuidExtension: 'pgcrypto'` membuat TypeORM memakai `gen_random_uuid()` bawaan PostgreSQL, sama dengan migration-nya.
- **Entity harus sepakat dengan migration.** `dataSource.driver.createSchemaBuilder().log()` menunjukkan SQL yang akan dijalankan `synchronize`. Test memastikan daftarnya kosong.
- **Error unik berupa SQLSTATE PostgreSQL**, yaitu `23505`, bukan kode seperti `P2002`.
- **Data Mapper lewat `@InjectRepository`** membuat entity bebas dari method database, dan repository-nya bisa diganti lewat DI saat test. Active Record (`extends BaseEntity`) mencampur keduanya.

| Aspek | Prisma 7 (`7.10.1`) | TypeORM (`1.1.4`) |
|---|---|---|
| Sumber definisi schema | File `schema.prisma` | Class ber-decorator `@Entity` dan `@Column` |
| Tipe hasil query | `select` dan `include` bertipe otomatis setelah `prisma generate` | Class entity penuh secara default; query builder sering perlu tipe manual |
| Migration | File SQL (`migrate dev`, `migrate deploy`) | Class `MigrationInterface` (`up`/`down`) |
| Kebutuhan build | Client ESM hasil generate | `reflect-metadata`, `experimentalDecorators`, `emitDecoratorMetadata` |
| Cocok untuk | Project baru dan tim yang nyaman membaca SQL | Codebase yang sudah mapan dengan TypeORM |

Untuk **AntreRapi** dan capstone, kita memakai **Prisma 7** sebagai jalur utama karena tipe hasil query-nya ketat dan migration SQL-nya mudah diaudit.

### Koneksi ke PostgreSQL di container

Container `postgres` di [`infra/`](../../../infra/README.md) membuka PostgreSQL 19 di port `5432`. Skrip init-nya membuat tiga database: `belajar` untuk contoh modul, `corebanking`, dan `saasbooking` untuk capstone track ini. Contoh modul sengaja memakai database `belajar` dengan schema `m23_demo`, agar tabel latihan dan riwayat migration-nya tidak mengotori database capstone. Password default-nya `postgres`, kecuali Anda mengubahnya di `infra/.env`.

Aplikasi membaca `DATABASE_URL` dari environment atau file `.env` yang masuk `.gitignore`. [Connection pooling](../../../05-lampiran/glosarium.md#connection-pooling) diatur di `pg.Pool` dengan `max: 10` dan `connectionTimeoutMillis: 5000`.

> [!IMPORTANT]
> **Di production:** jangan menyalakan `synchronize: true` di TypeORM atau menjalankan `prisma db push` terhadap database staging atau production. Keduanya mengubah tabel tanpa riwayat migration yang bisa ditinjau dan bisa menghapus data. Pakai `prisma migrate deploy` atau `runMigrations()`.

> [!WARNING]
> **Jebakan:** parameter `?schema=` pada `DATABASE_URL` dibaca Prisma CLI, tetapi **tidak dibaca driver `pg`**. Bila aplikasi atau test memakai schema selain `public`, teruskan `{ schema }` sebagai argumen kedua `new PrismaPg(pool, { schema })`.

## Praktik

Project contoh ada di [`kode/antrerapi-data`](kode/README.md). Semua perintah memakai PowerShell 7.

### Langkah 1 · Nyalakan PostgreSQL 19

Dari folder `infra/`:

```powershell
docker compose --profile postgres up -d
docker compose --profile postgres ps
```

Hasil yang diharapkan: service `postgres` berstatus `healthy`.

### Langkah 2 · Pasang dependency dan generate client

Masuk ke `kode\antrerapi-data`. Salin `.env.example` menjadi `.env`, lalu ganti placeholder password dengan password PostgreSQL Anda (default `infra/`: `postgres`).

```powershell
Copy-Item .env.example .env
pnpm install
pnpm run prisma:generate
```

Semua versi di [`package.json`](kode/antrerapi-data/package.json) di-pin tanpa `^`. Hasil yang diharapkan: pesan `Generated Prisma Client (7.10.1)` dan folder `src/generated/prisma/` terisi.

### Langkah 3 · Terapkan migration dan seed

```powershell
pnpm run prisma:migrate:deploy
pnpm run build
pnpm run prisma:seed
pnpm exec prisma migrate status
```

Hasil yang diharapkan: `migrate deploy` menerapkan dua migration (`init_antrerapi` dan `add_service_buffer_minutes`), dan `migrate status` menjawab `Database schema is up to date!`. Seed mengisi 2 tenant, 2 outlet, dan 3 layanan. Urutan `build` sebelum seed penting karena `prisma db seed` menjalankan `dist/prisma/seed.js`.

Lihat riwayat yang dicatat Prisma:

```powershell
docker exec belajar-backend-postgres-1 psql -U postgres -d belajar -c "SELECT migration_name, finished_at IS NOT NULL AS selesai, left(checksum, 12) AS checksum FROM m23_demo._prisma_migrations ORDER BY started_at;"
```

Anda akan melihat dua baris dengan `selesai` bernilai `t`. Baris dengan `finished_at` kosong menandakan migration yang gagal di tengah jalan.

### Langkah 4 · Jalankan aplikasi dan panggil endpoint

```powershell
pnpm start
```

Di terminal lain:

```powershell
curl.exe http://localhost:3000/api/v1/tenants/salon-melati/services
curl.exe -i -X POST http://localhost:3000/api/v1/tenants/salon-melati/services -H 'Content-Type: application/json' -d '{"code":"creambath","name":"Duplikat","durationMinutes":30,"priceIdr":"1000"}'
```

Request pertama mengembalikan dua layanan, terurut menurut `code` (dipersingkat):

```text
[{"code":"CREAMBATH",...,"priceIdr":"120000",...},{"code":"POTONG-RAMBUT",...,"priceIdr":"75000",...}]
```

Request kedua ditolak karena kode itu sudah dipakai tenant tersebut:

```text
HTTP/1.1 409 Conflict
...
{"message":"Layanan CREAMBATH sudah terdaftar (duplikasi constraint unik).","error":"Conflict","statusCode":409}
```

Hentikan server dengan `Ctrl+C`.

### Langkah 5 · Buat migration Anda sendiri

Langkah ini menyiapkan project latihan kosong. Buat folder baru dengan `package.json` berisi `{ "name": "belajar-latihan-data", "private": true, "type": "module" }`, lalu pasang dependency yang sama dengan project contoh:

```powershell
pnpm add @nestjs/common@12.6.3 @nestjs/core@12.6.3 @nestjs/platform-express@12.6.3 @nestjs/typeorm@12.0.3 @prisma/adapter-pg@7.10.1 @prisma/client@7.10.1 dotenv@18.0.10 pg@8.23.1 reflect-metadata@0.2.2 rxjs@7.8.2 typeorm@1.1.4 zod@4.6.7
pnpm add -D @nestjs/testing@12.6.3 @swc/core@1.16.30 @types/node@26.6.11 @types/pg@8.23.1 @types/supertest@7.2.1 prisma@7.10.1 supertest@7.3.2 typescript@7.0.2 unplugin-swc@2.0.0 vitest@5.1.2
```

Salin `prisma.config.ts`, `tsconfig.json`, `vitest.config.ts`, `.gitignore`, dan `.env.example` (menjadi `.env`) dari project contoh. Di `.env`, ganti schema menjadi `?schema=m23_latihan`. Buat `prisma/schema.prisma` dengan blok `generator` dan `datasource` seperti di atas, ditambah model Anda. Lalu:

```powershell
pnpm exec prisma migrate dev --create-only --name init
```

`--create-only` hanya menulis file SQL tanpa menerapkannya. Buka `prisma/migrations/<timestamp>_init/migration.sql` dan tambahkan constraint, misalnya `CHECK ("price_idr" >= 0)` di akhir definisi kolom. Untuk schema selain `public`, Prisma juga menulis `CREATE SCHEMA IF NOT EXISTS` di bagian atas; biarkan saja untuk latihan lokal, tetapi hapus baris tersebut bila Anda menjalankan `migrate deploy` dengan role least-privilege seperti di Konvensi #6. Setelah isinya benar:

```powershell
pnpm exec prisma migrate dev
pnpm exec prisma generate
```

Hasil yang diharapkan: `migrate dev` melaporkan migration diterapkan, dan `generate` menulis client. Di Prisma 7, `migrate dev` tidak menjalankan `generate` untuk Anda. Bila dijalankan sekali lagi tanpa perubahan, jawabannya `Already in sync`.

### Langkah 6 · Pelajari wiring module dan isolasi test

Di [`AppModule`](kode/antrerapi-data/src/app.module.ts), `PrismaModule.forRoot()` mendaftarkan `PrismaService` sebagai provider global. [`CatalogController`](kode/antrerapi-data/src/catalog/catalog.controller.ts) memvalidasi body dengan Zod sebelum memanggil `CatalogService`, sehingga harga negatif, durasi nol, atau kode kosong ditolak dengan `400`.

Test tidak menyentuh `m23_demo`. Helper [`createEphemeralSchema`](kode/antrerapi-data/test/pg-schema-helper.ts) membuat schema acak `m23_nest_*` per file test, menjalankan `migrate deploy` ke sana, lalu menghapusnya dengan `CASCADE` di `afterAll`. `smoke.ts` membuat dan menghapus schema `m23_nest_smoke_*` sendiri, karena kode di `src/` tidak mengimpor dari `test/`.

```typescript
// File: antrerapi-data/test/pg-schema-helper.ts
export function runPrismaMigrateDeploy(appRoot: string, schemaUrl: string): void {
  const prismaBin = path.join(appRoot, 'node_modules', 'prisma', 'build', 'index.js');
  execFileSync(process.execPath, [prismaBin, 'migrate', 'deploy'], {
    cwd: appRoot,
    env: { ...process.env, DATABASE_URL: schemaUrl },
    stdio: 'pipe',
  });
}
```

`afterAll` ditulis dengan `app?.close()` di dalam `try` dan penghapusan schema di `finally`. Bila `beforeAll` gagal, misalnya karena migration yang sedang Anda ubah rusak, schema sementara tetap dibuang.

### Langkah 7 · Jalankan seluruh verifikasi

Dari folder `kode/`:

```powershell
pwsh -NoProfile -File .\uji.ps1
```

Skrip menjalankan typecheck, build, audit gaya ESM, smoke test HTTP (termasuk `prisma db seed`), 27 test `antrerapi-data`, 14 test solusi latihan, dan memastikan tidak ada schema sementara tersisa. Hasil yang diharapkan:

```text
SEMUA LULUS (9/9 pemeriksaan Modul 23 NestJS).
```

## Konvensi & best practice production

Pegang enam konvensi data access berikut:

1. **Pin versi eksak dan kompilasi ESM murni.** `package.json` tanpa rentang versi, `module: "nodenext"`, `strict: true`, import relatif berakhiran `.js` (termasuk `importFileExtension = "js"`), tanpa `any` dan tanpa parameter properties.
2. **Rahasia koneksi hanya ada di environment.** Jangan menaruh password di `prisma.config.ts` atau `.env` yang di-commit. Aplikasi harus gagal start bila `DATABASE_URL` kosong atau database tidak bisa dihubungi.
3. **`BigInt` untuk rupiah, DTO eksplisit di batas HTTP.** Simpan sebagai `BIGINT`, batasi nilainya di validasi, dan ubah ke string di mapper sebelum dikirim.
4. **Batasi pool dan tutup di hook yang benar.** Tetapkan `max` dan `connectionTimeoutMillis`, panggil `app.enableShutdownHooks()`, dan tutup `$disconnect()` serta `pool.end()` di `onApplicationShutdown()`. Untuk TypeORM, `@nestjs/typeorm` juga menutup `DataSource` di hook tersebut.
5. **Uji migration, constraint, dan isolasi tenant ke PostgreSQL nyata.** Jangan menggantinya dengan mock in-memory atau SQLite: `UUID`, enum, `BIGINT`, dan `CHECK` hanya berperilaku asli di PostgreSQL.
6. **Pisahkan akun migration dari akun aplikasi** ([least privilege](../../../05-lampiran/glosarium.md#least-privilege)). Role `antrerapi_migrator` memiliki schema beserta tabelnya, dan connection string-nya hanya diberikan ke job `migrate deploy`. Container API memakai `antrerapi_app`, yang boleh membaca dan menulis baris tetapi tidak bisa `CREATE`, `ALTER`, `DROP`, atau `TRUNCATE` tabel.

```sql
-- File: antrerapi-data/sql/least-privilege.sql
-- Dijalankan sekali oleh administrator di database tujuan, sebelum deploy pertama.
-- Password sengaja tidak ditulis di sini: isi lewat \password atau secret manager.
CREATE ROLE antrerapi_migrator LOGIN;
CREATE ROLE antrerapi_app LOGIN;

CREATE SCHEMA antrerapi AUTHORIZATION antrerapi_migrator;
GRANT USAGE ON SCHEMA antrerapi TO antrerapi_app;

-- Tabel dan sequence yang kelak dibuat migrator otomatis bisa dipakai aplikasi.
ALTER DEFAULT PRIVILEGES FOR ROLE antrerapi_migrator IN SCHEMA antrerapi
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO antrerapi_app;
ALTER DEFAULT PRIVILEGES FOR ROLE antrerapi_migrator IN SCHEMA antrerapi
    GRANT USAGE ON SEQUENCES TO antrerapi_app;
```

`DATABASE_URL` kedua akun memakai `?schema=antrerapi`. Default privileges di atas juga mengenai tabel riwayat, jadi sesudah deploy pertama cabut aksesnya dengan `REVOKE ALL ON antrerapi._prisma_migrations FROM antrerapi_app;`. Perhatikan juga interaksi dengan `prisma migrate dev`: bila file `migration.sql` masih memuat `CREATE SCHEMA IF NOT EXISTS "antrerapi"` dari perintah dev sebelumnya, hapus baris tersebut sebelum menjalankannya dengan `antrerapi_migrator`, sebab PostgreSQL tetap memeriksa hak `CREATE` di level database pada pernyataan `CREATE SCHEMA` walau schema sudah dibuat administrator. Pemisahan ini untuk environment bersama; di laptop, `migrate dev` tetap butuh akun yang boleh membuat database.

## Kesalahan umum (anti-pattern)

### 1. Menyalakan `synchronize: true` di TypeORM pada environment bersama

```typescript
// File: antrerapi-data/src/typeorm-compare/typeorm-data-source.ts (salah)
// Pseudo-code, tidak untuk dijalankan
export const badOptions = {
  type: 'postgres',
  synchronize: true, // BAHAYA: bisa DROP kolom secara diam-diam!
};
```

Akibatnya: saat server menyala, TypeORM menyamakan tabel dengan class entity tanpa bertanya. Property yang terhapus (misalnya karena merge yang keliru) menjadi `ALTER TABLE ... DROP COLUMN`, beserta datanya. Mengubah tipe atau panjang kolom menghasilkan `DROP COLUMN` lalu `ADD`, bukan konversi data. Efeknya tidak selalu mudah ditebak: mengganti nama property `priceIdr` pada entity di atas tidak mengubah apa pun karena `name: 'price_idr'` ditulis eksplisit. Perbaikannya adalah `synchronize: false` dan migration eksplisit:

```typescript
// File: antrerapi-data/src/typeorm-compare/typeorm-data-source.ts
    // Selalu matikan synchronize di production; perubahan tabel dikendalikan via MigrationInterface.
    synchronize: false,
    migrationsRun: false,
```

### 2. Mengabaikan opsi `{ schema }` dan lupa menutup `pg.Pool`

```typescript
// File: antrerapi-data/src/prisma/prisma-pg-factory.ts (salah)
// Pseudo-code, tidak untuk dijalankan
const pool = new Pool({ connectionString }); // ?schema=m23_demo tidak dibaca di sini
return new PrismaPg(pool);
```

Akibatnya: query Prisma menyasar `public`, sehingga muncul error tabel tidak ada, atau lebih buruk, data schema lain yang terbaca. Bila `pg.Pool` juga tidak ditutup, koneksi tidak dilepas dengan bersih dan proses tertahan sekitar 10 detik (idle timeout bawaan pool) sebelum keluar. Perbaikannya:

```typescript
// File: antrerapi-data/src/prisma/prisma-pg-factory.ts
export function createPrismaPgConnection(connectionString: string): PrismaPgConnection {
  const schema = extractSchemaName(connectionString);
  const pool = new Pool({
    connectionString,
    max: 10,
    connectionTimeoutMillis: 5000,
  });
  const adapter = new PrismaPg(pool, schema ? { schema } : undefined);
  return { pool, adapter };
}
```

### 3. Mengembalikan object berisi `bigint` langsung dari controller

```typescript
// File: antrerapi-data/src/catalog/catalog.dto.ts (salah)
// Pseudo-code, tidak untuk dijalankan
return await this.prisma.serviceItem.findMany(); // priceIdr bertipe bigint
```

Akibatnya: serialisasi gagal (`Do not know how to serialize a BigInt`) dan client menerima `500`. Mengubahnya ke `number` juga salah, karena nilai di atas `Number.MAX_SAFE_INTEGER` kehilangan presisi. Petakan ke string lewat [`toServiceItemDto`](kode/antrerapi-data/src/catalog/catalog.dto.ts):

```typescript
// File: antrerapi-data/src/catalog/catalog.dto.ts
export function toServiceItemDto(tenantSlug: string, row: ServiceItemRow): ServiceItemDto {
  return {
    id: row.id,
    tenantSlug,
    code: row.code,
    name: row.name,
    durationMinutes: row.durationMinutes,
    bufferMinutes: row.bufferMinutes,
    // bigint tidak bisa diserialisasi langsung oleh JSON.stringify, ubah eksplisit ke string.
    priceIdr: row.priceIdr.toString(),
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
```

### 4. Sintaks Prisma 6 dan migration TypeORM yang mengabaikan schema

```prisma
// File: antrerapi-data/prisma/schema.prisma (salah)
// Pseudo-code, tidak untuk dijalankan
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL") // Prisma 7 menolak url di schema.prisma
}
```

Akibatnya: Prisma 7 gagal memvalidasi schema. Perbaikannya adalah menaruh `datasource.url` di `prisma.config.ts`, seperti file yang ditampilkan di bagian Konsep.

Kesalahan sejenis di TypeORM: menulis `CREATE TABLE "nama_tabel"` polos di migration membuat tabel muncul di `public` walaupun `DataSource` mengarah ke schema lain. Baca nama schema dari `queryRunner.dataSource` (`queryRunner.connection` sudah deprecated sejak TypeORM 1.0), lalu validasi sebelum disisipkan ke SQL:

```typescript
// File: antrerapi-data/src/typeorm-compare/migrations/1765238400001-CreateTypeormServiceItems.ts
function resolveTargetSchema(queryRunner: QueryRunner): string {
  const options = queryRunner.dataSource.options as { schema?: unknown };
  const schema =
    typeof options.schema === 'string' && options.schema.trim().length > 0
      ? options.schema.trim()
      : 'public';
  if (!/^[a-zA-Z0-9_]+$/.test(schema)) {
    throw new Error(`Nama schema PostgreSQL tidak valid: ${schema}`);
  }
  return schema;
}
```

## Di dunia nyata

Pemisahan akun di bagian Konvensi lazimnya berpasangan dengan urutan deploy: satu langkah menjalankan DDL, baru container API versi baru menerima traffic. Pipeline CI biasanya melakukan dua pemeriksaan yang saling melengkapi. Pertama, `migrate deploy` ke database kosong, untuk membuktikan seluruh riwayat bisa dibangun dari nol. Kedua, pemeriksaan `git diff` atas `prisma/migrations` seperti di bagian Konsep, karena database kosong tidak punya checksum lama sehingga tidak mungkin tahu ada file yang disunting.

Sistem lama yang bermigrasi bertahap kadang menjalankan TypeORM dan Prisma bersamaan. Pisahkan keduanya **per schema PostgreSQL** (atau per database), tidak cukup dengan nama tabel yang berbeda. Bila berbagi satu schema, Prisma menganggap tabel milik TypeORM, termasuk tabel riwayat `migrations`, sebagai drift: `migrate dev` meminta reset yang menghapus seluruh data, dan SQL hasil `migrate diff` atau `db push` berisi `DROP TABLE` untuk tabel-tabel itu.

Kapasitas pool juga menentukan stabilitas. Setiap proses Node.js punya `pg.Pool` sendiri. Delapan replika dengan `max: 10` berarti hingga delapan puluh koneksi serentak dari satu service saja, padahal `max_connections` PostgreSQL secara default hanya 100. Karena itu ukuran pool per replika dijaga moderat, atau koneksi lewat pooler seperti PgBouncer, dengan jumlah koneksi aktif dipantau sejak awal.

## Latihan

Kerjakan di project yang Anda siapkan pada Langkah 5 sebelum membuka `solusi/`. Test solusi memakai database `belajar` dengan schema sementara.

### Latihan 1 · Schema Prisma 7, `BookingPackage`, dan `P2002`

**[Dasar]** Buat `schema.prisma` dengan generator `prisma-client` untuk model `CustomerProfile` (`phone` unik) dan `BookingPackage` (`tenantSlug`, `code`, `name`, `priceIdr BigInt`, `isActive`, unik `(tenantSlug, code)`), migration ber-`CHECK (price_idr >= 0)`, dan `PackageService`.

*Kriteria selesai:* 3 test Vitest lulus: `135000n` keluar sebagai DTO string `'135000'`, daftar hanya berisi paket aktif terurut menurut `code`, dan `P2002` menjadi `ConflictException`. Rujukan: [`solusi/latihan-1`](solusi/latihan-1/README.md).

### Latihan 2 · Migration dua versi dan seeding

**[Menengah]** Buat `VoucherCode` lewat dua migration (`init_vouchers` dengan `CHECK (discount_idr >= 0)`, lalu `add_duration_days` dengan `CHECK (duration_days > 0)`), dan tulis `seedVouchers(prisma)` berbasis `upsert`.

*Kriteria selesai:* `_prisma_migrations` mencatat dua migration selesai berurutan, dua kali `seedVouchers` tetap menyisakan 2 voucher, dan `INSERT` dengan `discount_idr` negatif ditolak database. Rujukan: [`solusi/latihan-2`](solusi/latihan-2/README.md).

### Latihan 3 · `PrismaService` dan controller REST

**[Menengah]** Bungkus `PrismaClient` dan `PrismaPg` dalam service dengan `OnModuleInit` dan `OnApplicationShutdown`, lalu buat `OutletController` (`GET` dan `POST /api/v1/outlets`, `PATCH /api/v1/outlets/:code`) yang memvalidasi input.

*Kriteria selesai:* 5 test lulus: `POST` sukses `201`, duplikat `409`, `PATCH` outlet tak dikenal `404`, body kosong atau nilai tidak sah `400` tanpa mengubah data, dan startup gagal bila password database salah. Rujukan: [`solusi/latihan-3`](solusi/latihan-3/README.md).

### Latihan 4 · Entity, migration, dan repository TypeORM

**[Tantangan]** Buat `StaffProfileEntity` dengan `ValueTransformer` untuk `base_rate_idr`, `MigrationInterface` yang menghormati opsi `schema`, dan `StaffService` dengan `@InjectRepository`.

*Kriteria selesai:* 3 test membuktikan `runMigrations()` membuat tabel tanpa `synchronize` dan tanpa selisih terhadap entity, nilai `bigint` utuh setelah dibaca ulang (termasuk di atas `Number.MAX_SAFE_INTEGER`) tanpa tercampur tenant lain, dan SQLSTATE `23505` menjadi `ConflictException`. Rujukan: [`solusi/latihan-4`](solusi/latihan-4/README.md).

## Ringkasan

- **Prisma 7** menaruh URL di `prisma.config.ts`, tidak memuat `.env` sendiri, menghasilkan client ESM ke `output` eksplisit, dan terhubung lewat `PrismaPg(pool, { schema })`.
- **Prisma Migrate**: `migrate dev` untuk menulis migration, `migrate deploy` untuk menerapkannya. Migration lama yang disunting tidak ditolak `deploy`, jadi jaga lewat CI. Drift dicek dengan `migrate diff`, bukan `migrate status`. Deploy bersamaan gagal dengan `P1002` bila lock tidak didapat dalam 10 detik.
- **PrismaService**: `SELECT 1` di `onModuleInit` untuk fail-fast, penutupan pool di `onApplicationShutdown`, projection `select`, `bigint` menjadi string, `P2002`/`P2025` menjadi `409`/`404`.
- **Isolasi tenant** berasal dari `tenantId` di setiap query, dan dibuktikan dengan test lintas tenant.
- **TypeORM 1.1.4** memakai entity, `Repository<T>`, dan `MigrationInterface` dengan `synchronize: false`; jaga entity tetap selaras dengan migration.

## Referensi resmi

- [Prisma · Upgrade ke Prisma 7](https://www.prisma.io/docs/orm/more/upgrade-guides/upgrading-versions/upgrading-to-prisma-7)
- [Prisma · PostgreSQL dan driver adapter](https://www.prisma.io/docs/orm/overview/databases/postgresql)
- [Prisma Migrate · Development dan production](https://www.prisma.io/docs/orm/prisma-migrate/workflows/development-and-production)
- [NestJS · Recipe Prisma](https://docs.nestjs.com/recipes/prisma)
- [NestJS · Lifecycle events](https://docs.nestjs.com/fundamentals/lifecycle-events)
- [TypeORM · Migrations](https://typeorm.io/migrations)
- [node-postgres · Pool](https://node-postgres.com/apis/pool)

## Checkpoint capstone

Terapkan modul ini ke [capstone SaaS Booking](../../capstone-saas-booking/README.md). Di [peta checkpoint per modul](../../capstone-saas-booking/README.md#96-peta-checkpoint-per-modul), modul 23 menambahkan `schema.prisma` awal, migration, dan seed dari bagian 14, sebagai bagian dari milestone M1. Capstone memakai database `saasbooking`.

Nama di capstone berbeda dari contoh modul. Ikuti [glosarium domain](../../capstone-saas-booking/README.md#6-glosarium-domain) dan [model domain awal](../../capstone-saas-booking/README.md#7-model-domain-awal): `Service` (bukan `ServiceItem`), `Tenant.name` (bukan `businessName`), `Tenant.timeZone` (bukan `timezone`), dan plan `FREE`, `PRO`, `BUSINESS`. Capstone juga tidak punya `Outlet`, karena multi-cabang di luar ruang lingkupnya.

- [ ] `prisma.config.ts` dan `schema.prisma` memakai generator ESM `prisma-client`, dengan minimal `Tenant`, `Service`, dan `Staff` sesuai bagian 7, nama tabel `snake_case`, dan `tenantId` di tabel bisnis.
- [ ] Migration pertama di-commit, dibuat dengan `--create-only` lalu dilengkapi `CHECK` untuk harga, durasi, dan jeda.
- [ ] Seed bagian 14 (lima tenant fiktif beserta layanan dan stafnya) memakai `upsert` dan aman dijalankan dua kali.
- [ ] `PrismaService` gagal start bila database tidak bisa dihubungi dan menutup pool di `onApplicationShutdown()`.
- [ ] Uang disimpan sebagai `BIGINT`, waktu sebagai `TIMESTAMPTZ`, dan `P2002` menjadi `409`.
- [ ] Ada test yang membuktikan satu tenant tidak bisa membaca atau mengubah data tenant lain.
- [ ] CI menolak perubahan pada migration yang sudah di-merge.

Modul 24 melanjutkan dengan relasi, N+1, pagination, `$queryRaw` dan TypedSQL, index, serta `EXPLAIN ANALYZE`; di capstone hasilnya adalah query availability yang efisien.

---

← [22 · Request pipeline & cross-cutting concerns](../22-request-pipeline-dan-cross-cutting-concerns/README.md) · [Bagian II](../README.md) · [Silabus](../../../SILABUS.md) · [24 · Data access 2: relasi & performa query](../24-data-access-relasi-dan-performa-query/README.md) →
