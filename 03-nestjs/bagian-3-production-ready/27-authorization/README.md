# Modul 27 · Authorization

> **Track:** NestJS (TypeScript) · **Bagian III:** Production-ready · **Level:** Menengah · **Estimasi:** ±5 jam
>
> **Prasyarat:** [Modul 26 · Authentication](../26-authentication/README.md)

Di Modul 26, Anda telah memastikan bahwa setiap request yang masuk ke API membawa identitas yang terverifikasi lewat [JWT](../../../05-lampiran/glosarium.md#jwt). Namun autentikasi baru menjawab pertanyaan *"siapa Anda?"*. Begitu aplikasi SaaS multi-tenant seperti **AntreRapi (PT Antre Rapi Nusantara)** melayani puluhan salon dan barbershop sekaligus, sistem harus menjawab pertanyaan yang jauh lebih tajam: *"apakah identitas ini boleh melakukan aksi ini pada data milik tenant ini?"* Tanpa lapisan [authorization](../../../05-lampiran/glosarium.md#authorization) yang ketat, staf biasa bisa mengintip tagihan langganan pemilik usaha, kasir satu salon bisa mengubah jadwal salon kompetitor, atau kapster bisa membatalkan booking milik rekannya sendiri.

Modul ini memandu Anda membangun arsitektur otorisasi berlapis di NestJS 12: mulai dari [RBAC](../../../05-lampiran/glosarium.md#rbac) berbasis [decorator](../../../05-lampiran/glosarium.md#decorator) `@Roles()` dan [guard](../../../05-lampiran/glosarium.md#guard) `RolesGuard`, evaluasi [ABAC](../../../05-lampiran/glosarium.md#abac) melalui `AbilityFactory` terpusat untuk memeriksa kepemilikan resource, hingga isolasi batas tenant yang mencegah kebocoran eksistensi data lintas usaha dengan mengembalikan `404 Not Found` dalam format [Problem Details](../../../05-lampiran/glosarium.md#problem-details) (RFC 9457).

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Membedakan tanggung jawab [authentication](../../../05-lampiran/glosarium.md#authentication) dan [authorization](../../../05-lampiran/glosarium.md#authorization) dalam pipeline request NestJS, serta mengurutkan eksekusi `JwtAuthGuard` dan `RolesGuard` secara tepat.
2. Menerapkan guard berbasis role ([RBAC](../../../05-lampiran/glosarium.md#rbac)) menggunakan custom decorator `@Roles()` dan `Reflector.getAllAndOverride()` dengan perilaku [fail-closed](../../../05-lampiran/glosarium.md#fail-closed).
3. Merancang kebijakan berbasis atribut ([ABAC](../../../05-lampiran/glosarium.md#abac)) dalam satu `AbilityFactory` terpusat untuk mengevaluasi kepemilikan resource (`booking.staffId === user.staffId`) dan konteks tenant.
4. Menegakkan batas otorisasi per tenant di layer query dan domain untuk mencegah celah [IDOR](../../../05-lampiran/glosarium.md#idor) / Broken Object Level Authorization (BOLA), sekaligus mengembalikan `404 Not Found` agar ID milik tenant lain tidak terekspos.
5. Menguji seluruh matriks hak akses `OWNER`, `ADMIN`, dan `STAFF` beserta skenario header palsu dan akses lintas tenant menggunakan Vitest dan Supertest.

## Konsep

### Masalah yang diselesaikan

Pada backend SaaS multi-tenant seperti **AntreRapi (PT Antre Rapi Nusantara)**, satu instance aplikasi dan satu skema database melayani banyak penyewa (tenant) seperti `salon-melati` dan `barber-jaya`. Di dalam setiap tenant, terdapat tiga peran utama pengguna internal dengan batas kewenangan yang berbeda jauh: `OWNER` (pemilik usaha), `ADMIN` (resepsionis atau manajer operasional), dan `STAFF` (kapster, terapis, atau fotografer).

Mengandalkan autentikasi saja jelas tidak cukup. Begitu token JWT dinyatakan valid oleh `JwtAuthGuard`, ada tiga kelas kerentanan otorisasi yang langsung mengancam aplikasi jika tidak ditangani secara sistematis:

1. **Vertical privilege escalation:** pengguna dengan role rendah mencoba mengakses endpoint administratif. Contohnya, seorang `STAFF` atau `ADMIN` memanggil `GET /v1/billing/subscription` untuk melihat tagihan dan paket langganan milik `OWNER`, atau `STAFF` memanggil `POST /v1/services` untuk mengubah katalog layanan dan harga.
2. **Horizontal privilege escalation (BOLA / IDOR):** pengguna dengan role yang sah mencoba memanipulasi data milik pengguna lain pada level yang sama. Di AntreRapi, `STAFF` memang diizinkan memanggil `PATCH /v1/bookings/:id` untuk menandai pelanggan sudah check-in. Namun jika endpoint hanya memeriksa role `STAFF` tanpa memeriksa atribut `staffId` pada record booking, Kapster Sari (`stf-sari`) dapat mengubah status booking milik Kapster Dani (`stf-dani`). Dalam daftar OWASP API Security Top 10, celah ini dikenal sebagai Broken Object Level Authorization (BOLA) atau [IDOR](../../../05-lampiran/glosarium.md#idor).
3. **Cross-tenant data leakage:** pengguna dari tenant `salon-melati`—bahkan yang memegang role `OWNER`—mencoba mengakses atau mengubah booking `bkg-3` yang sebenarnya milik `barber-jaya`. Jika sistem lupa menyaring `tenantId` dari klaim JWT yang terverifikasi, atau membocorkan status `403 Forbidden` saat ID tersebut ada di tenant lain, penyerang dapat memetakan keberadaan data kompetitor.

Selain ketiga risiko keamanan tersebut, ada masalah arsitektural yang sering muncul seiring bertambahnya modul: aturan hak akses yang tercecer. Ketika developer menulis logika `if (user.role === 'STAFF' && booking.staffId !== user.staffId)` langsung di dalam setiap controller dan service, perubahan satu aturan bisnis memaksa tim menyunting belasan file. Satu saja endpoint yang terlewat akan membuka celah keamanan di production.

### RBAC dengan decorator `@Roles()` dan `Reflector`

Role-Based Access Control ([RBAC](../../../05-lampiran/glosarium.md#rbac)) adalah garis pertahanan pertama setelah autentikasi. RBAC menjawab pertanyaan yang sifatnya statis terhadap identitas endpoint: *"apakah role pengguna ini boleh menyentuh rute ini sama sekali?"*

Di NestJS, pendekatan idiomatis untuk RBAC memisahkan deklarasi izin dari logika pemeriksaannya menggunakan dua komponen:

1. **Custom decorator `@Roles(...)`:** menempelkan metadata daftar role yang diizinkan ke method handler atau class controller melalui `SetMetadata`.
2. **`RolesGuard`:** membaca metadata tersebut saat runtime menggunakan `Reflector`, membandingkannya dengan `req.user.role` yang sudah diekstrak oleh `JwtAuthGuard`, lalu meloloskan atau menolak request.

Mengapa memakai `Reflector.getAllAndOverride()` alih-alih `Reflector.get()`? Karena dalam aplikasi nyata, Anda sering memasang `@Roles('OWNER', 'ADMIN')` di level class controller untuk memproteksi seluruh resource administratif, lalu mengecualikan satu handler tertentu dengan `@Roles('OWNER')`—misalnya khusus untuk penghapusan permanen atau akses billing. Method `getAllAndOverride(ROLES_KEY, [context.getHandler(), context.getClass()])` memeriksa metadata di level handler terlebih dahulu; jika tidak ada, barulah ia membaca metadata di level class.

Urutan eksekusi guard juga krusial. Pada `@UseGuards(JwtAuthGuard, RolesGuard)`, NestJS menjalankan guard dari kiri ke kanan:

- `JwtAuthGuard` berjalan lebih dulu untuk memverifikasi tanda tangan dan masa berlaku Bearer JWT, lalu mengisi `req.user`. Jika header `Authorization` tidak ada atau token tidak valid, `JwtAuthGuard` langsung melempar `401 Unauthorized`.
- `RolesGuard` berjalan sesudahnya karena ia membutuhkan `req.user` yang sudah terisi. Jika `req.user` tidak ditemukan (misalnya karena developer lupa memasang `JwtAuthGuard`), `RolesGuard` tetap menerapkan prinsip [fail-closed](../../../05-lampiran/glosarium.md#fail-closed) dengan melempar `401 Unauthorized`.
- Apabila endpoint memiliki metadata `@Roles(...)` dan `user.role` tidak termasuk di dalamnya, `RolesGuard` melempar `403 Forbidden` dengan payload RFC 9457 [Problem Details](../../../05-lampiran/glosarium.md#problem-details).

```mermaid
flowchart TD
    R["Request masuk ke Endpoint"] --> A{"JwtAuthGuard: Bearer JWT valid?"}
    A -->|"Tidak"| E401["401 Unauthorized (RFC 9457)"]
    A -->|"Ya (isi req.user)"| RB{"RolesGuard: Role memenuhi @Roles()?"}
    RB -->|"Tidak"| E403A["403 Forbidden Role (RFC 9457)"]
    RB -->|"Ya"| T{"Query dengan filter tenantId ditemukan?"}
    T -->|"Tidak (ID tidak ada / milik tenant lain)"| E404["404 Not Found (Anti-Enumeration)"]
    T -->|"Ya"| AB{"AbilityFactory: Lolos aturan ABAC?"}
    AB -->|"Tidak (mis. bukan staff pemilik)"| E403B["403 Forbidden Ownership (RFC 9457)"]
    AB -->|"Ya"| OK["200 / 201 Eksekusi Handler"]
```

Perhatikan satu detail penting pada `RolesGuard` di proyek contoh `antrerapi-authz`: ketika sebuah route yang dipasangi `RolesGuard` tidak memiliki decorator `@Roles()` sama sekali (`!requiredRoles || requiredRoles.length === 0`), guard mengembalikan `true` agar endpoint yang memang terbuka untuk semua role terautentikasi (misalnya `GET /v1/me`) tetap bisa diakses. Namun di controller sensitif, tim production sering memasang guard default atau memastikan setiap handler secara eksplisit mendeklarasikan `@Roles(...)` agar tidak ada endpoint baru yang tidak sengaja terbuka bagi semua role.

```typescript
// File: src/roles.decorator.ts
import { SetMetadata } from '@nestjs/common';
import type { Role } from './authz.types.js';

export const ROLES_KEY = 'roles';
export const Roles = (...roles: Role[]): ReturnType<typeof SetMetadata> => SetMetadata(ROLES_KEY, roles);
```

### ABAC dan batas kepemilikan resource

RBAC bekerja sangat baik untuk memblokir endpoint berdasarkan jenis peran, tetapi RBAC buta terhadap data. `RolesGuard` berjalan *sebelum* method controller dieksekusi dan *sebelum* data booking diambil dari database. Artinya, `RolesGuard` tidak mungkin tahu apakah booking `bkg-2` ditugaskan kepada `stf-sari` atau `stf-dani`.

Di sinilah Attribute-Based Access Control ([ABAC](../../../05-lampiran/glosarium.md#abac)) mengambil alih. ABAC mengevaluasi hubungan antara atribut **subjek** (`user.role`, `user.tenantId`, `user.staffId`), **aksi** (`read`, `create`, `update`, `manage`, `billing`), dan **objek resource** (`booking.tenantId`, `booking.staffId`, bahkan di skenario lanjutan bisa mencakup `booking.status` atau waktu mulai slot).

Mengapa ABAC tidak bisa dipaksakan seluruhnya ke dalam NestJS `Guard` sebelum controller berjalan? Ada dua alasan teknis:

1. **Menghindari double query ke database:** untuk mengecek apakah `booking.staffId === user.staffId`, guard harus melakukan `SELECT` ke tabel `bookings` lebih dulu. Lalu ketika request lolos ke controller/service, service melakukan `SELECT` lagi untuk mengambil data yang sama guna diproses. Memeriksa ABAC tepat setelah entity diambil di layer service atau controller menghindari query ganda dan race condition di antara dua pembacaan.
2. **Kejelasan error lintas tenant vs kepemilikan:** `RolesGuard` yang gagal hanya bisa mengembalikan `403 Forbidden`. Padahal untuk kasus ID milik tenant lain, respons yang aman adalah `404 Not Found` setelah query terfilter `tenantId`, bukan `403`.

Di proyek `antrerapi-authz`, `AbilityFactory` mendemonstrasikan pola ABAC yang ringkas dan eksplisit tanpa ketergantungan eksternal agar mekaniknya transparan:

```typescript
// File: src/ability.factory.ts
import { Injectable } from '@nestjs/common';
import type { Action, AuthUser, BookingRecord } from './authz.types.js';

export interface AppAbility {
  canBooking(action: Action, booking: BookingRecord): boolean;
  canBilling(): boolean;
  canManageServices(): boolean;
}

@Injectable()
export class AbilityFactory {
  defineAbilityFor(user: AuthUser): AppAbility {
    return {
      canBooking: (action: Action, booking: BookingRecord): boolean => {
        if (booking.tenantId !== user.tenantId) {
          return false;
        }
        if (user.role === 'OWNER' || user.role === 'ADMIN') {
          return action === 'read' || action === 'update' || action === 'create' || action === 'manage';
        }
        if (user.role === 'STAFF') {
          return Boolean(user.staffId) && booking.staffId === user.staffId && (action === 'read' || action === 'update');
        }
        return false;
      },
      canBilling: (): boolean => user.role === 'OWNER',
      canManageServices: (): boolean => user.role === 'OWNER' || user.role === 'ADMIN',
    };
  }
}
```

Perhatikan baris `Boolean(user.staffId) && booking.staffId === user.staffId`. Penjagaan `Boolean(user.staffId)` mencegah bug klasik JavaScript ketika keduanya kebetulan `undefined` (`undefined === undefined` menghasilkan `true`!). Jika seorang pengguna ber-role `STAFF` belum ditautkan ke profil staf (`staffId` kosong) dan kebetulan bertemu record korup tanpa `staffId`, pengecekan ini memastikan hasilnya tetap `false` (fail-closed).

Di aplikasi production berskala lebih besar, tim NestJS umumnya memakai library `@casl/ability` dengan `AbilityBuilder` untuk mendefinisikan aturan deklaratif seperti `can('update', 'Booking', { staffId: user.staffId, tenantId: user.tenantId })`. Keunggulan `@casl/ability` adalah kemampuannya mengekspresikan kondisi berbasis field secara seragam untuk puluhan entitas sekaligus (misalnya `Booking`, `Service`, `Invoice`, `Customer`) serta mengintegrasikan aturan tersebut ke filter query atau serializer field-level. Namun prinsip intinya identik dengan `AbilityFactory` di atas: setiap keputusan izin dihitung dari profil `AuthUser` yang terverifikasi.

### Isolasi otorisasi per tenant dan anti-IDOR (`404` vs `403`)

Salah satu keputusan desain yang sering salah kaprah saat membangun API multi-tenant adalah memilih status kode HTTP ketika seorang pengguna mengakses ID milik tenant lain. Sekilas, mengembalikan `403 Forbidden` tampak masuk akal karena pengguna tersebut memang tidak berhak mengaksesnya.

Namun, mengembalikan `403 Forbidden` menciptakan kebocoran informasi (*oracle* untuk ID enumeration). Jika penyerang dari `salon-melati` menebak `PATCH /v1/bookings/bkg-3` dan mendapat `403 Forbidden`, sementara untuk `PATCH /v1/bookings/bkg-999` ia mendapat `404 Not Found`, maka penyerang baru saja mengetahui secara pasti bahwa ID `bkg-3` eksis di sistem (milik tenant lain). Apabila ID bersifat sequential integer (`101`, `102`, `103`), penyerang bahkan bisa menghitung volume transaksi harian kompetitor hanya dari perbedaan respons `403` dan `404`.

Oleh karena itu, standar keamanan API multi-tenant (sejalan dengan rekomendasi OWASP API1:2023) adalah:

1. **Selalu ikat query pencarian dengan `tenantId` dari JWT**, bukan dari parameter URL atau header yang bisa dimanipulasi klien: `bookings.find((b) => b.id === id && b.tenantId === user.tenantId)`.
2. **Kembalikan `404 Not Found` apabila kombinasi `(id, tenantId)` tidak ditemukan**, meskipun baris dengan `id` tersebut sebenarnya ada di tenant lain. Bagi tenant `salon-melati`, semesta data yang ada hanyalah data milik `salon-melati`; resource milik `barber-jaya` secara logis memang tidak ada di semesta tersebut.
3. **Kembalikan `403 Forbidden` hanya ketika resource tersebut memang berada di tenant yang sama**, tetapi atribut atau role pengguna tidak memenuhi syarat—contohnya `stf-sari` di `salon-melati` mencoba mengubah `bkg-2` milik `stf-dani` yang juga berada di `salon-melati`.

Sebagai pertahanan berlapis (*defense-in-depth*), pengecekan tenant di layer aplikasi (`AbilityFactory` dan filter `WHERE tenant_id = $1`) tidak seharusnya berdiri sendiri. Di Modul 28 (Security hardening & kepatuhan), isolasi tenant diperkuat hingga ke level database menggunakan PostgreSQL [Row-Level Security](../../../05-lampiran/glosarium.md#row-level-security) (RLS) dengan `SET LOCAL app.current_tenant_id`, sehingga meskipun seorang developer lupa menulis klausa `WHERE tenant_id = ...` pada sebuah query baru, PostgreSQL tetap memblokir baris milik tenant lain. Untuk konteks belajar lokal, modul terkait seperti Modul 25 dan Modul 28 menyediakan baik mode mock in-memory offline maupun lab integrasi PostgreSQL langsung.

### Policy factory terpusat sebagai single source of truth

Mengapa seluruh aturan `canBooking`, `canBilling`, dan `canManageServices` dikumpulkan di `AbilityFactory`, alih-alih diletakkan sebagai method pada `BookingService` atau `BookingController`?

Jawabannya adalah **konsistensi lintas titik masuk** (*single source of truth*). Di arsitektur NestJS yang berkembang (seperti menuju Milestone M3 di capstone AntreRapi), sebuah aksi bisnis tidak hanya dipicu lewat REST controller. Aksi yang sama bisa dipicu lewat resolver GraphQL untuk dashboard, gateway WebSocket untuk update real-time, atau background job/webhook handler. Jika aturan kepemilikan hidup di `BookingController`, maka resolver GraphQL bisa memiliki aturan yang berbeda atau bahkan lupa mengecek kepemilikan.

Tabel berikut merangkum matriks kebijakan dasar AntreRapi yang dikelola terpusat oleh `AbilityFactory` dan `RolesGuard`:

| Aksi / Subjek | `OWNER` | `ADMIN` | `STAFF` |
|---|---|---|---|
| Lihat/ubah billing & langganan (`/v1/billing/subscription`) | Ya (`200`) | Tidak (`403`) | Tidak (`403`) |
| Kelola layanan & harga (`/v1/services`) | Ya (`201`) | Ya (`201`) | Tidak (`403`) |
| Ubah booking di tenant sendiri (`/v1/bookings/:id`) | Ya (`200`) | Ya (`200`) | Hanya milik sendiri (`staffId` cocok) |
| Akses booking milik tenant lain | Tidak (`404`) | Tidak (`404`) | Tidak (`404`) |

Dalam memilih mekanisme policy, ada spektrum trade-off yang perlu Anda pertimbangkan sesuai skala tim:

- **Inline `if/else` di controller:** cepat ditulis untuk prototipe 2–3 endpoint, tetapi cepat rapuh, sulit diuji secara terisolasi tanpa menyalakan HTTP server, dan rawan inkonsistensi.
- **Centralized `AbilityFactory` / `@casl/ability` di dalam aplikasi (pilihan modul ini):** aturan terpusat di satu class TypeScript yang dapat di-unit-test dalam hitungan milidetik, zero network latency, dan sangat cocok untuk aplikasi monolith maupun modular monolith seperti NestJS.
- **External policy engine (misalnya Open Policy Agent / Cedar):** berguna ketika kebijakan otorisasi harus dipakai ulang lintas banyak microservice dengan bahasa pemrograman berbeda (Go, Java, TypeScript) dan diubah dinamis tanpa deploy ulang aplikasi, namun menambah kompleksitas infrastruktur, latensi jaringan, dan beban operasional.

## Praktik

Pada bagian praktik ini, kita membedah proyek `kode/antrerapi-authz` langkah demi langkah untuk melihat bagaimana seluruh komponen RBAC, ABAC, dan isolasi tenant saling terhubung dan diuji secara otomatis.

### Langkah 1 · Struktur proyek dan dependency `antrerapi-authz`

Proyek `antrerapi-authz` memakai NestJS 12 dengan TypeScript strict mode (`module: "NodeNext"`), Zod untuk validasi payload, `@nestjs/jwt` untuk verifikasi token, serta Vitest + Supertest untuk pengujian integrasi HTTP. Perhatikan isi `kode/antrerapi-authz/package.json` berikut:

```json
{
  "name": "antrerapi-authz",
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
    "@nestjs/jwt": "12.0.5",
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

Semua dependency di-pin pada versi eksplisit tanpa range terbuka (`^` atau `~`) agar hasil build dan test deterministik. Konfigurasi TypeScript di `tsconfig.json` mengaktifkan `strict: true`, `noImplicitOverride: true`, `module: "nodenext"`, serta `experimentalDecorators` dan `emitDecoratorMetadata` yang dibutuhkan NestJS untuk membaca metadata decorator. Sementara itu, `vitest.config.ts` memasang plugin `unplugin-swc` agar eksekusi test ESM dengan decorator berjalan cepat tanpa perlu kompilasi penuh ke `dist/` terlebih dahulu. Di `src/app.module.ts`, `JwtModule.register` dikonfigurasi dengan fallback secret khusus development lokal; di production, secret wajib disuntikkan melalui environment variable atau secret manager tanpa nilai fallback keras.

```typescript
// File: src/app.module.ts
import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AbilityFactory } from './ability.factory.js';
import { BookingController } from './booking.controller.js';
import { JwtAuthGuard, RolesGuard } from './roles.guard.js';

@Module({
  imports: [
    JwtModule.register({
      secret: process.env.JWT_SECRET ?? 'dev-only-antrerapi-authz-secret-32b!',
      signOptions: { expiresIn: '15m' },
    }),
  ],
  controllers: [BookingController],
  providers: [AbilityFactory, JwtAuthGuard, RolesGuard],
})
export class AppModule {}
```

### Langkah 2 · Mendefinisikan kontrak tipe otorisasi

Sebelum menulis guard atau policy, kita mendefinisikan tipe domain otorisasi di `src/authz.types.ts`. Memakai union type `Role` dan `Action` membuat compiler TypeScript langsung menangkap salah ketik seperti `@Roles('OWNR')` saat kompilasi, bukan menunggu bug muncul di runtime.

```typescript
// File: src/authz.types.ts
export type Role = 'OWNER' | 'ADMIN' | 'STAFF';
export type Action = 'manage' | 'read' | 'update' | 'create' | 'billing';

export interface AuthUser {
  userId: string;
  tenantId: string;
  role: Role;
  staffId?: string;
}

export interface BookingRecord {
  id: string;
  tenantId: string;
  staffId: string;
  customerName: string;
  status: 'CONFIRMED' | 'CHECKED_IN';
}
```

Perhatikan bahwa `staffId` pada `AuthUser` bersifat opsional (`staffId?: string`). Ini mencerminkan kenyataan di domain AntreRapi: seorang `OWNER` atau `ADMIN` tidak selalu merangkap sebagai penyedia jasa (`STAFF`) yang memiliki jadwal layanan sendiri, sedangkan seorang `STAFF` wajib memiliki `staffId` yang tertaut.

### Langkah 3 · Membuat decorator `@Roles()`

Di `src/roles.decorator.ts`, kita membungkus `SetMetadata` dari `@nestjs/common` dengan konstanta `ROLES_KEY = 'roles'`. Menggunakan konstanta tunggal yang diimpor bersama oleh decorator dan `RolesGuard` mencegah ketidakcocokan string kunci metadata.

```typescript
// File: src/roles.decorator.ts
import { SetMetadata } from '@nestjs/common';
import type { Role } from './authz.types.js';

export const ROLES_KEY = 'roles';
export const Roles = (...roles: Role[]): ReturnType<typeof SetMetadata> => SetMetadata(ROLES_KEY, roles);
```

### Langkah 4 · Mengimplementasikan `JwtAuthGuard` dan `RolesGuard`

File `src/roles.guard.ts` berisi dua guard yang bekerja berurutan: `JwtAuthGuard` untuk memverifikasi token dan membangun `req.user`, lalu `RolesGuard` untuk memeriksa kecocokan role terhadap metadata `@Roles()`. Keduanya mengembalikan format error terstruktur bergaya RFC 9457 Problem Details (`type`, `title`, `status`, `detail`) agar klien frontend (seperti AntreRapi Console) bisa membedakan kegagalan autentikasi, kegagalan role, dan kegagalan kepemilikan secara presisi.

```typescript
// File: src/roles.guard.ts
import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  HttpStatus,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { AuthUser, Role } from './authz.types.js';
import { ROLES_KEY } from './roles.decorator.js';

export interface AuthzRequest {
  headers: Record<string, string | string[] | undefined>;
  user?: AuthUser;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(@Inject(JwtService) private readonly jwtService: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthzRequest>();
    const rawAuth = req.headers.authorization;
    const authHeader = Array.isArray(rawAuth) ? rawAuth[0] : rawAuth;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException({
        type: 'https://antrerapi.test/errors/unauthorized',
        title: 'Unauthorized',
        status: HttpStatus.UNAUTHORIZED,
        detail: 'Bearer JWT wajib disertakan.',
      });
    }

    const token = authHeader.slice('Bearer '.length).trim();
    try {
      const payload = await this.jwtService.verifyAsync<{
        sub: string;
        tenantId: string;
        role: Role;
        staffId?: string;
      }>(token);
      req.user = {
        userId: payload.sub,
        tenantId: payload.tenantId,
        role: payload.role,
        staffId: payload.staffId,
      };
      return true;
    } catch {
      throw new UnauthorizedException({
        type: 'https://antrerapi.test/errors/invalid-token',
        title: 'Unauthorized',
        status: HttpStatus.UNAUTHORIZED,
        detail: 'JWT tidak valid atau kedaluwarsa.',
      });
    }
  }
}

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(@Inject(Reflector) private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<AuthzRequest>();
    const user = req.user;
    if (!user) {
      throw new UnauthorizedException('User belum terautentikasi.');
    }

    const requiredRoles = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    if (!requiredRoles.includes(user.role)) {
      throw new ForbiddenException({
        type: 'https://antrerapi.test/errors/forbidden-role',
        title: 'Forbidden',
        status: HttpStatus.FORBIDDEN,
        detail: `Role ${user.role} tidak memiliki izin untuk mengakses resource ini.`,
      });
    }
    return true;
  }
}
```

Perhatikan penggunaan decorator `@Inject(JwtService)` dan `@Inject(Reflector)` pada parameter constructor. Pada proyek yang memakai ESM dengan kompilator cepat seperti SWC (`unplugin-swc` di Vitest), menyertakan `@Inject(...)` secara eksplisit memastikan dependency injection NestJS tetap berjalan mulus walaupun metadata tipe TypeScript (`emitDecoratorMetadata`) tidak selalu identik dengan `tsc` standar.

### Langkah 5 · Membangun `AbilityFactory` terpusat

Di `src/ability.factory.ts`, kita telah melihat bagaimana `defineAbilityFor(user)` mengembalikan objek `AppAbility` yang mengikat konteks `user` (termasuk `tenantId`, `role`, dan `staffId`). Karena `AbilityFactory` didekorasi `@Injectable()`, ia dapat di-inject ke controller, service, maupun resolver GraphQL mana pun tanpa membuat ulang logika otorisasi.

Jika ditelusuri cabang per cabang, `AppAbility` mengevaluasi tiga kemampuan utama secara deterministik:

- `canBilling()` hanya mengembalikan `true` untuk `OWNER`, memastikan `ADMIN` maupun `STAFF` tidak pernah bisa mengakses data langganan atau tagihan tenant.
- `canManageServices()` mengizinkan `OWNER` dan `ADMIN` untuk mengelola katalog layanan dan harga, sementara `STAFF` ditolak.
- `canBooking(action, booking)` menerapkan tiga lapis filter berurutan: menolak lebih dulu apabila `booking.tenantId !== user.tenantId`, mengizinkan `OWNER` dan `ADMIN` untuk aksi `'read'`, `'update'`, `'create'`, dan `'manage'`, membatasi `STAFF` hanya pada aksi `'read'` atau `'update'` untuk record dengan `booking.staffId === user.staffId`, serta mengembalikan `false` secara default untuk kombinasi lain (fail-closed).

### Langkah 6 · Menerapkan guard dan policy di `BookingController`

Sekarang kita lihat bagaimana seluruh lapisan bersatu di `src/booking.controller.ts`. Controller ini memasang `@UseGuards(JwtAuthGuard, RolesGuard)` di level class sehingga seluruh endpoint di dalamnya otomatis terlindungi.

```typescript
// File: src/booking.controller.ts
import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpStatus,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
import { AbilityFactory } from './ability.factory.js';
import type { BookingRecord } from './authz.types.js';
import { Roles } from './roles.decorator.js';
import { type AuthzRequest, JwtAuthGuard, RolesGuard } from './roles.guard.js';

const UpdateBookingSchema = z.object({
  status: z.enum(['CONFIRMED', 'CHECKED_IN']),
});

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('v1')
export class BookingController {
  private readonly bookings: BookingRecord[] = [
    { id: 'bkg-1', tenantId: 'salon-melati', staffId: 'stf-sari', customerName: 'Budi', status: 'CONFIRMED' },
    { id: 'bkg-2', tenantId: 'salon-melati', staffId: 'stf-dani', customerName: 'Dewi', status: 'CONFIRMED' },
    { id: 'bkg-3', tenantId: 'barber-jaya', staffId: 'stf-andi', customerName: 'Eko', status: 'CONFIRMED' },
  ];

  constructor(@Inject(AbilityFactory) private readonly abilityFactory: AbilityFactory) {}

  @Roles('OWNER')
  @Get('billing/subscription')
  getSubscription(@Req() req: AuthzRequest) {
    return { tenantId: req.user!.tenantId, plan: 'PRO', monthlyPriceIdr: 149000 };
  }

  @Roles('OWNER', 'ADMIN')
  @Post('services')
  createService(@Req() req: AuthzRequest, @Body() body: { name?: string }) {
    return { tenantId: req.user!.tenantId, name: body?.name ?? 'Potong Rambut', created: true };
  }

  @Roles('OWNER', 'ADMIN', 'STAFF')
  @Patch('bookings/:id')
  updateBooking(@Param('id') id: string, @Body() body: unknown, @Req() req: AuthzRequest) {
    const parsed = UpdateBookingSchema.parse(body);
    const user = req.user!;
    const booking = this.bookings.find((b) => b.id === id && b.tenantId === user.tenantId);

    if (!booking) {
      throw new NotFoundException({
        type: 'https://antrerapi.test/errors/booking-not-found',
        title: 'Not Found',
        status: HttpStatus.NOT_FOUND,
        detail: `Booking ${id} tidak ditemukan pada tenant ${user.tenantId}.`,
      });
    }

    const ability = this.abilityFactory.defineAbilityFor(user);
    if (!ability.canBooking('update', booking)) {
      throw new ForbiddenException({
        type: 'https://antrerapi.test/errors/forbidden-booking-ownership',
        title: 'Forbidden',
        status: HttpStatus.FORBIDDEN,
        detail: 'Anda hanya boleh mengubah booking yang ditugaskan kepada Anda sendiri.',
      });
    }

    booking.status = parsed.status;
    return booking;
  }
}
```

Perhatikan urutan operasi di `updateBooking`:

1. Validasi body dengan `UpdateBookingSchema.parse(body)` (Zod) agar payload tidak valid ditolak lebih awal.
2. Pencarian data dilakukan dengan filter ganda `b.id === id && b.tenantId === user.tenantId`. Jika `OWNER` dari `salon-melati` mencoba mengakses `bkg-3` (yang milik `barber-jaya`), pencarian menghasilkan `undefined` dan langsung melempar `404 Not Found`.
3. Setelah record ditemukan dalam tenant yang tepat, `this.abilityFactory.defineAbilityFor(user)` mengevaluasi `ability.canBooking('update', booking)`. Jika `STAFF` mencoba mengubah booking rekan kerjanya di tenant yang sama, endpoint melempar `403 Forbidden` dengan tipe error spesifik `forbidden-booking-ownership`.

### Langkah 7 · Menguji matriks otorisasi dengan Vitest dan Supertest

Suite pengujian di `test/authz.spec.ts` tidak mem-mock guard atau policy—ia menjalankan aplikasi NestJS penuh lewat `Test.createTestingModule({ imports: [AppModule] })` dan menembakkan request HTTP nyata menggunakan `supertest` serta JWT yang ditandatangani oleh `JwtService`.

```typescript
// File: test/authz.spec.ts
import { type INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import type { Role } from '../src/authz.types.js';

describe('Modul 27 · Authorization RBAC + ABAC (AntreRapi)', () => {
  let app: INestApplication;
  let jwtService: JwtService;

  const signToken = (payload: { sub: string; tenantId: string; role: Role; staffId?: string }) =>
    jwtService.sign(payload);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
    jwtService = moduleRef.get(JwtService);
  });

  afterAll(async () => {
    await app.close();
  });

  it('menolak request tanpa JWT (401) dan mengabaikan header x-mock-role palsu', async () => {
    const unauth = await request(app.getHttpServer()).get('/v1/billing/subscription');
    expect(unauth.status).toBe(401);

    const staffToken = signToken({ sub: 'usr-sari', tenantId: 'salon-melati', role: 'STAFF', staffId: 'stf-sari' });
    const spoofed = await request(app.getHttpServer())
      .get('/v1/billing/subscription')
      .set('Authorization', `Bearer ${staffToken}`)
      .set('x-mock-role', 'OWNER')
      .set('x-tenant-slug', 'barber-jaya');
    expect(spoofed.status).toBe(403);
  });

  it('OWNER bisa melihat billing, ADMIN dan STAFF ditolak 403', async () => {
    const ownerToken = signToken({ sub: 'usr-rina', tenantId: 'salon-melati', role: 'OWNER' });
    const ownerRes = await request(app.getHttpServer())
      .get('/v1/billing/subscription')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(ownerRes.status).toBe(200);
    expect(ownerRes.body.plan).toBe('PRO');

    const adminToken = signToken({ sub: 'usr-admin', tenantId: 'salon-melati', role: 'ADMIN' });
    const adminRes = await request(app.getHttpServer())
      .get('/v1/billing/subscription')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminRes.status).toBe(403);
    expect(adminRes.body.status).toBe(403);
  });

  it('ADMIN bisa membuat layanan baru dan mengubah booking mana saja di tenant-nya', async () => {
    const adminToken = signToken({ sub: 'usr-admin', tenantId: 'salon-melati', role: 'ADMIN' });
    const svcRes = await request(app.getHttpServer())
      .post('/v1/services')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Creambath' });
    expect(svcRes.status).toBe(201);

    const patchRes = await request(app.getHttpServer())
      .patch('/v1/bookings/bkg-2')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'CHECKED_IN' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.status).toBe('CHECKED_IN');
  });

  it('STAFF hanya boleh mengubah booking miliknya sendiri dan ditolak 403 untuk staf lain', async () => {
    const staffToken = signToken({ sub: 'usr-sari', tenantId: 'salon-melati', role: 'STAFF', staffId: 'stf-sari' });
    const ownBooking = await request(app.getHttpServer())
      .patch('/v1/bookings/bkg-1')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ status: 'CHECKED_IN' });
    expect(ownBooking.status).toBe(200);

    const otherStaffBooking = await request(app.getHttpServer())
      .patch('/v1/bookings/bkg-2')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ status: 'CHECKED_IN' });
    expect(otherStaffBooking.status).toBe(403);
    expect(otherStaffBooking.body.type).toContain('forbidden-booking-ownership');
  });

  it('akses booking milik tenant lain mengembalikan 404 tanpa membocorkan eksistensi', async () => {
    const ownerToken = signToken({ sub: 'usr-rina', tenantId: 'salon-melati', role: 'OWNER' });
    const crossTenant = await request(app.getHttpServer())
      .patch('/v1/bookings/bkg-3')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ status: 'CHECKED_IN' });
    expect(crossTenant.status).toBe(404);
  });
});
```

Lima skenario uji di atas memverifikasi seluruh spektrum otorisasi: penolakan unauthenticated (`401`), kekebalan terhadap header spoofing (`x-mock-role` dan `x-tenant-slug`), pembatasan RBAC pada billing dan layanan, pembatasan ABAC kepemilikan booking untuk `STAFF`, serta pencegahan enumerasi lintas tenant (`404`).

### Menjalankan dan menguji

Jalankan perintah berikut di PowerShell dari folder modul `27-authorization`:

```powershell
cd kode\antrerapi-authz
pnpm install
pnpm run build
pnpm run typecheck
pnpm test
```

Atau jalankan script verifikasi otomatis dari folder `kode/`:

```powershell
pwsh -NoProfile -File .\uji.ps1
```

Hasil yang diharapkan:

```text
> antrerapi-authz@0.1.0 build
> tsc -p tsconfig.build.json

> antrerapi-authz@0.1.0 typecheck
> tsc --noEmit

> antrerapi-authz@0.1.0 test
> vitest run

 RUN  v5.1.2 .../antrerapi-authz

 ✓ test/authz.spec.ts (5 tests) 662ms

 Test Files  1 passed (1)
      Tests  5 passed (5)

LULUS  Modul 27 NestJS (antrerapi-authz)
```

## Konvensi & best practice production

Tim backend NestJS yang membangun aplikasi multi-tenant di production menerapkan aturan berikut agar otorisasi tetap kokoh saat basis kode tumbuh:

- **Terapkan prinsip fail-closed di setiap lapisan:** apabila role tidak dikenali, `req.user` kosong, atau tidak ada aturan eksplisit yang mengizinkan aksi pada resource tertentu, sistem harus selalu menolak akses (`403 Forbidden` atau `401 Unauthorized`). Jangan pernah menulis fallback `return true` untuk role yang belum terdaftar.
- **Pisahkan RBAC di Guard dari ABAC pada resource:** gunakan `RolesGuard` bersama `@Roles()` untuk memblokir akses tingkat endpoint secara cepat (misalnya modul billing yang hanya boleh dibuka oleh `OWNER`), lalu gunakan `AbilityFactory` begitu record domain diambil dari repository untuk mengevaluasi kepemilikan (`staffId`), status dokumen, atau batas kuota.
- **Jangan membocorkan eksistensi ID lintas tenant:** selalu sertakan `tenantId` dari klaim JWT ke dalam klausa `WHERE` repository dan kembalikan `404 Not Found` apabila tidak ditemukan, meskipun ID tersebut valid milik tenant lain.
- **Jadikan klaim JWT (atau sesi server) satu-satunya sumber identitas:** abaikan header `x-mock-role`, `x-user-id`, atau parameter body seperti `tenantId` saat mengambil keputusan otorisasi. Untuk endpoint publik yang memang menerima `X-Tenant-Slug` (seperti widget booking pelanggan), validasikan secara eksplisit bahwa endpoint tersebut tidak membocorkan data internal tenant.
- **Rekam perubahan hak akses dan aksi sensitif ke audit trail:** di sistem production, setiap penolakan akses berulang, perubahan role staf, atau aksi sensitif milik `OWNER` dicatat ke audit log. Bila audit log memakai hash chain untuk mendeteksi manipulasi, ingat bahwa hash chain internal saja tetap rentan terhadap penulisan ulang seluruh rantai (*full-chain rewrite*) atau pemotongan ujung ekor (*tail truncation*) oleh pihak yang memegang akses database—karena itu production memerlukan jangkar eksternal seperti checkpoint bertanda tangan (*external signed checkpoint anchor*) atau penyimpanan WORM (*Write-Once-Read-Many*).

> [!IMPORTANT]
> **Di production:** Gunakan `@casl/ability` bersama `CaslAbilityFactory` dan pisahkan pembatasan tenant ke layer database (PostgreSQL Row-Level Security di Modul 28). Jika sebuah resource milik tenant lain, kembalikan `404 Not Found` (bukan `403`) agar attacker tidak bisa menebak keberadaan ID milik usaha lain (enumeration).

## Kesalahan umum (anti-pattern)

### 1. Hanya mengecek `@Roles()` tanpa memeriksa kepemilikan resource

Developer sering mengira memasang `@Roles('OWNER', 'ADMIN', 'STAFF')` di endpoint `PATCH /v1/bookings/:id` sudah cukup untuk mengamankan endpoint tersebut.

```typescript
// File: src/booking.controller.ts (salah)
@Roles('OWNER', 'ADMIN', 'STAFF')
@Patch('bookings/:id')
updateBooking(@Param('id') id: string, @Body() body: unknown, @Req() req: AuthzRequest) {
  const parsed = UpdateBookingSchema.parse(body);
  const booking = this.bookings.find((b) => b.id === id && b.tenantId === req.user!.tenantId);
  if (!booking) throw new NotFoundException();
  // Tidak ada pengecekan apakah STAFF ini pemilik booking!
  booking.status = parsed.status;
  return booking;
}
```

Akibatnya: staf A (`stf-sari`) dapat mengubah atau membatalkan booking milik staf B (`stf-dani`) di tenant yang sama (celah BOLA/IDOR horizontal).

```typescript
// File: src/booking.controller.ts (benar)
const ability = this.abilityFactory.defineAbilityFor(user);
if (!ability.canBooking('update', booking)) {
  throw new ForbiddenException({
    type: 'https://antrerapi.test/errors/forbidden-booking-ownership',
    title: 'Forbidden',
    status: HttpStatus.FORBIDDEN,
    detail: 'Anda hanya boleh mengubah booking yang ditugaskan kepada Anda sendiri.',
  });
}
```

### 2. Mengembalikan `403 Forbidden` untuk ID milik tenant lain

Sebagian developer mencari record berdasarkan `id` terlebih dahulu, lalu memeriksa `booking.tenantId !== user.tenantId` dan melempar `403 Forbidden`.

```typescript
// File: src/booking.controller.ts (salah)
const booking = this.bookings.find((b) => b.id === id);
if (!booking) {
  throw new NotFoundException();
}
if (booking.tenantId !== req.user!.tenantId) {
  throw new ForbiddenException('Booking ini milik tenant lain.');
}
```

Akibatnya: penyerang yang menebak UUID atau ID booking akan mendapat respons berbeda antara ID yang tidak ada (`404`) dan ID yang ada di tenant lain (`403`), sehingga kebocoran eksistensi data lintas tenant (*enumeration*) terjadi.

```typescript
// File: src/booking.controller.ts (benar)
const booking = this.bookings.find((b) => b.id === id && b.tenantId === user.tenantId);
if (!booking) {
  throw new NotFoundException({
    type: 'https://antrerapi.test/errors/booking-not-found',
    title: 'Not Found',
    status: HttpStatus.NOT_FOUND,
    detail: `Booking ${id} tidak ditemukan pada tenant ${user.tenantId}.`,
  });
}
```

### 3. Mengambil `role` atau `tenantId` dari header request atau body

Saat development awal untuk memudahkan pengujian manual di Postman atau cURL, developer terkadang membaca role atau tenant dari header kustom seperti `x-mock-role` atau field `tenantId` di body JSON, lalu lupa menghapusnya sebelum deploy.

```typescript
// File: src/roles.guard.ts (salah)
const req = context.switchToHttp().getRequest<AuthzRequest>();
const roleFromHeader = req.headers['x-mock-role'] as Role | undefined;
const effectiveRole = roleFromHeader ?? req.user?.role;
```

Akibatnya: pengguna dengan akun `STAFF` biasa cukup menyisipkan header `x-mock-role: OWNER` pada request HTTP untuk mengambil alih seluruh endpoint billing dan manajemen tenant (*privilege escalation*).

```typescript
// File: src/roles.guard.ts (benar)
const req = context.switchToHttp().getRequest<AuthzRequest>();
const user = req.user; // Selalu berasal dari JwtAuthGuard setelah jwtService.verifyAsync()
if (!user) {
  throw new UnauthorizedException('User belum terautentikasi.');
}
if (!requiredRoles.includes(user.role)) {
  throw new ForbiddenException({
    type: 'https://antrerapi.test/errors/forbidden-role',
    title: 'Forbidden',
    status: HttpStatus.FORBIDDEN,
    detail: `Role ${user.role} tidak memiliki izin untuk mengakses resource ini.`,
  });
}
```

### 4. Menyebar logika `if (user.role === ...)` di banyak controller

Menulis cabang `if/else` otorisasi langsung di tiap controller terasa cepat saat endpoint masih sedikit, namun berubah menjadi utang teknis berbahaya saat fitur bertambah.

```typescript
// File: src/booking.controller.ts (salah)
if (user.role === 'STAFF' && booking.staffId !== user.staffId) {
  throw new ForbiddenException('Ditolak.');
}
// Di controller lain (mis. CheckInController), developer lupa syarat staffId!
if (user.role === 'STAFF' || user.role === 'ADMIN') {
  // Lolos tanpa cek kepemilikan!
}
```

Akibatnya: aturan hak akses antar-endpoint cepat tidak sinkron; perubahan kebijakan bisnis (misalnya `STAFF` boleh membaca jadwal rekannya tetapi tidak boleh mengubahnya) berisiko tinggi menyisakan celah di endpoint yang terlewat.

```typescript
// File: src/booking.controller.ts (benar)
// Seluruh controller cukup memanggil AbilityFactory yang terpusat.
const ability = this.abilityFactory.defineAbilityFor(user);
if (!ability.canBooking('update', booking)) {
  throw new ForbiddenException({
    type: 'https://antrerapi.test/errors/forbidden-booking-ownership',
    title: 'Forbidden',
    status: HttpStatus.FORBIDDEN,
    detail: 'Anda hanya boleh mengubah booking yang ditugaskan kepada Anda sendiri.',
  });
}
```

> [!WARNING]
> **Jebakan:** Menulis logika `if (user.role === 'STAFF' && ...)` secara berulang dan berbeda-beda di setiap controller membuat aturan cepat tidak sinkron. Selalu pusatkan pengecekan kepemilikan di policy factory.

## Di dunia nyata

Pada **AntreRapi (PT Antre Rapi Nusantara)**, batas otorisasi mencerminkan pembagian kerja nyata di UMKM jasa Indonesia. Di tenant `salon-melati`, pemilik usaha (`OWNER`, misalnya Rina) bertanggung jawab atas paket langganan SaaS, penarikan data pelanggan, dan penetapan harga. Seorang kasir atau resepsionis (`ADMIN`) mengelola operasional harian: membuat layanan baru seperti `Creambath`, menerima walk-in, dan menjadwal ulang booking milik semua kapster—tetapi ia diblokir `403 Forbidden` saat mencoba membuka `GET /v1/billing/subscription`.

Sementara itu, kapster seperti Sari (`STAFF`, `stf-sari`) dan Dani (`STAFF`, `stf-dani`) membutuhkan akses cepat dari ponsel mereka untuk menandai pelanggan telah tiba (`CHECKED_IN`) pada jadwal mereka sendiri. Membuka akses `STAFF` ke semua booking tanpa ABAC akan membuat Sari bisa mengubah atau membatalkan jadwal Dani, yang langsung memicu sengketa komisi dan kekacauan antrean. Di saat yang sama, `salon-melati` dan kompetitornya `barber-jaya` berbagi infrastruktur database yang sama; isolasi `tenantId` + respons `404` memastikan pemilik `salon-melati` sekalipun tidak pernah bisa mengintip transaksi `barber-jaya`. Untuk kepatuhan data pelanggan seperti UU PDP, enkripsi, masking, dan otorisasi teknis ini tetap harus dilengkapi kajian hukum serta kebijakan retensi data di luar kode aplikasi.

## Latihan

Empat latihan berikut tersedia beserta solusinya di folder `solusi/latihan-1/` hingga `solusi/latihan-4/`. Anda dapat menjalankannya langsung dengan `node --test`.

1. **[Dasar]** Bangun fungsi evaluator RBAC `hasRequiredRole(userRole, allowedRoles)` pada `solusi/latihan-1/role-matrix.test.ts` yang menerapkan perilaku fail-closed ketika daftar `allowedRoles` kosong atau `userRole` tidak dikenal (seperti `'GUEST'`).
   - *Kriteria selesai:* `node --test .\solusi\latihan-1\role-matrix.test.ts` lulus seluruh asersi tanpa kegagalan.
2. **[Menengah]** Implementasikan fungsi ABAC `canModifyBooking(user, booking)` pada `solusi/latihan-2/booking-ownership.test.ts` yang memverifikasi kecocokan `tenantId` terlebih dahulu, mengizinkan `OWNER`/`ADMIN` di tenant yang sama, dan membatasi `STAFF` hanya pada booking dengan `staffId` miliknya sendiri.
   - *Kriteria selesai:* `node --test .\solusi\latihan-2\booking-ownership.test.ts` lulus dan menolak `STAFF` dengan `staffId` berbeda maupun `OWNER` dari tenant lain.
3. **[Menengah]** Buat penjaga batas tenant `findTenantScopedRecord(records, tenantId, id)` pada `solusi/latihan-3/tenant-boundary.test.ts` yang menyaring berdasarkan `id` dan `tenantId` sekaligus serta melempar error `404_NOT_FOUND` jika record berada di tenant lain.
   - *Kriteria selesai:* `node --test .\solusi\latihan-3\tenant-boundary.test.ts` lulus untuk kasus record ditemukan di tenant sendiri dan melempar `404_NOT_FOUND` untuk ID milik tenant lain.
4. **[Tantangan]** Rancang `POLICY_MATRIX` dan fungsi `evaluatePolicy(role, subject)` pada `solusi/latihan-4/policy-composer.test.ts` untuk memetakan izin subjek `billing`, `service`, dan `audit` bagi `OWNER`, `ADMIN`, dan `STAFF` secara terpusat dengan perilaku fail-closed.
   - *Kriteria selesai:* `node --test .\solusi\latihan-4\policy-composer.test.ts` lulus memverifikasi seluruh kombinasi role dan subjek sesuai matriks AntreRapi.

## Ringkasan

- **Autentikasi dan otorisasi terpisah tugas:** `JwtAuthGuard` memverifikasi identitas (`401` jika gagal) dan mengisi `req.user`, sedangkan `RolesGuard` serta `AbilityFactory` memverifikasi izin (`403` jika ditolak).
- **RBAC (`@Roles()` + `Reflector`):** menyaring akses level endpoint berdasarkan peran pengguna dengan `getAllAndOverride()` sehingga aturan di handler dapat meng-override aturan di class.
- **ABAC (`AbilityFactory`):** mengevaluasi atribut instance resource (seperti `booking.staffId === user.staffId` dan `booking.tenantId === user.tenantId`) tepat setelah data diambil agar aman dari celah BOLA/IDOR.
- **Isolasi tenant mengembalikan `404`, bukan `403`:** query harus selalu menyertakan `tenantId` dari klaim JWT yang terverifikasi; data milik tenant lain dianggap tidak ada guna mencegah ID enumeration.
- **Policy terpusat adalah single source of truth:** menyatukan aturan di `AbilityFactory` mencegah logika otorisasi yang tercecer dan tidak sinkron di banyak controller atau service.
- **Semua klaim berasal dari token terverifikasi:** header atau body kiriman klien seperti `x-mock-role` tidak boleh pernah memengaruhi keputusan otorisasi.

## Referensi resmi

- [NestJS Docs: Authorization](https://docs.nestjs.com/security/authorization)
- [CASL Docs: Ability in TypeScript](https://casl.js.org/v6/en/guide/intro)
- [OWASP API Security Top 10: API1:2023 Broken Object Level Authorization](https://owasp.org/API-Security/editions/2023/en/0xa1-broken-object-level-authorization/)
- [RFC 9457: Problem Details for HTTP APIs](https://www.rfc-editor.org/rfc/rfc9457)
- [PostgreSQL Documentation: Row Security Policies](https://www.postgresql.org/docs/current/ddl-rowsecurity.html)

## Checkpoint capstone

Terapkan modul ini ke [Capstone SaaS Booking Multi-tenant — Milestone M2](../../capstone-saas-booking/README.md):

- [x] Guard `@Roles()`, kebijakan RBAC + ABAC (CASL / `AbilityFactory`) untuk `OWNER`, `ADMIN`, dan `STAFF`, serta isolasi otorisasi per tenant telah diimplementasikan pada Milestone M2.
- [ ] Seluruh endpoint baru yang mengelola resource milik tenant selalu menyertakan `tenantId` dari klaim JWT di query repository dan mengembalikan `404 Not Found` (RFC 9457) untuk ID lintas tenant.
- [ ] Suite uji integrasi memverifikasi akses lintas tenant, kepemilikan `STAFF`, serta penolakan header role palsu.

---

← [26 · Authentication](../26-authentication/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) · [28 · Security hardening & kepatuhan](../28-security-hardening-dan-kepatuhan/README.md) →
