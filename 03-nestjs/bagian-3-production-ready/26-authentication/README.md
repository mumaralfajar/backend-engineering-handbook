# Modul 26 · Authentication

> **Track:** NestJS (TypeScript) · **Bagian III:** Production-ready · **Level:** Menengah · **Estimasi:** ±7 jam
>
> **Prasyarat:** [Modul 22 · Request pipeline & cross-cutting concerns](../../bagian-2-fondasi-framework/22-request-pipeline-dan-cross-cutting-concerns/README.md), [Modul 25 · Data access 3: transaksi, concurrency & idempotency](../../bagian-2-fondasi-framework/25-data-access-transaksi-concurrency-dan-idempotency/README.md)

Di Bagian II, endpoint reservasi **AntreRapi (PT Antre Rapi Nusantara)** sudah mampu menjaga integritas slot dan mencegah double-booking lewat transaksi PostgreSQL. Namun di dunia nyata, sistem tersebut masih terbuka lebar: siapa pun yang mengetahui URL endpoint bisa membaca jadwal atau membatalkan booking milik outlet lain. Modul ini membangun lapisan **authentication** (verifikasi identitas) berstandar production di NestJS 12: mulai dari password hashing tahan brute-force dengan [Argon2id](../../../05-lampiran/glosarium.md#argon2id) atau `scrypt`, access token [JWT](../../../05-lampiran/glosarium.md#jwt) berumur pendek, mekanisme [refresh token](../../../05-lampiran/glosarium.md#refresh-token) rotation dengan reuse detection, guard global berbasis `APP_GUARD`, hingga pengikatan klaim `tenantId` aktif untuk skenario multi-tenant SaaS.

Selain menjaga endpoint API tenant, modul ini juga memetakan bagaimana sistem autentikasi memisahkan jalur masuk pengguna bisnis (pemilik salon, admin resepsionis, staf, dan integrasi [OAuth 2.0](../../../05-lampiran/glosarium.md#oauth-2-0)) dari jalur masuk operator internal platform lewat [OIDC](../../../05-lampiran/glosarium.md#oidc) [Keycloak](../../../05-lampiran/glosarium.md#keycloak). Seluruh komponen inti tersebut kita bangun dan uji secara deterministik pada proyek mandiri `antrerapi-auth` tanpa bergantung pada waktu nyata maupun layanan eksternal.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Mengamankan kredensial pengguna menggunakan algoritma password [hashing](../../../05-lampiran/glosarium.md#hashing) modern ([Argon2id](../../../05-lampiran/glosarium.md#argon2id) atau `scrypt`) dengan salt acak per pengguna dan perbandingan constant-time (`timingSafeEqual`).
2. Mengimplementasikan penerbitan dan verifikasi access token [JWT](../../../05-lampiran/glosarium.md#jwt) berumur pendek (15 menit) menggunakan `@nestjs/jwt` serta token `CLOCK` yang dapat di-inject agar kedaluwarsa token teruji secara deterministik.
3. Menerapkan [refresh token](../../../05-lampiran/glosarium.md#refresh-token) sekali pakai berumur 14 hari dengan rotation per `familyId` dan reuse detection yang otomatis mencabut seluruh keluarga token saat token lama dipakai ulang.
4. Mengonfigurasi `AuthGuard` secara global lewat `APP_GUARD`, mengecualikan endpoint publik dengan dekorator `@Public()`, dan mengembalikan error `401 Unauthorized` berformat [Problem Details](../../../05-lampiran/glosarium.md#problem-details) (RFC 9457).
5. Mengikat klaim `tenantId` dan `role` aktif ke dalam token serta membangun alur `switch-tenant` yang memverifikasi keanggotaan resmi di server sebelum menerbitkan pasangan token baru.
6. Membedakan alur login pengguna tenant (email/password dan Google OAuth 2.0) dari alur autentikasi platform admin berbasis Keycloak OIDC realm terpisah lengkap dengan validasi `state`, `nonce`, dan PKCE.

## Konsep

### Masalah yang diselesaikan

Pada aplikasi SaaS multi-tenant seperti **AntreRapi**, autentikasi bukan sekadar memeriksa apakah email dan password cocok lalu mengembalikan string acak. Ada lima masalah nyata yang harus diselesaikan sejak hari pertama sebelum aplikasi dibuka ke pelanggan UMKM:

1. **Kebocoran database kredensial:** jika tabel `users` bocor akibat SQL injection di modul lain atau salah konfigurasi backup, password yang disimpan sebagai plain text atau hash cepat seperti SHA-256 bisa dipecahkan dalam hitungan jam menggunakan GPU modern.
2. **Perangkat bersama di meja resepsionis:** tablet kasir di salon atau barbershop sering dipakai bergantian oleh beberapa staf, atau terhubung ke jaringan Wi-Fi publik. Jika access token berlaku berhari-hari, pencurian satu token memberi penyerang akses panjang tanpa bisa dibatalkan dengan mudah di arsitektur stateless. Sebaliknya, jika refresh token bersifat statis selama 14 hari tanpa rotasi, token yang tersalin dari browser bisa dipakai diam-diam berdampingan dengan pemilik asli.
3. **Endpoint baru lupa dipasang guard:** saat tim berkembang dan menambah controller baru (misalnya endpoint ekspor laporan pendapatan), memasang `@UseGuards(AuthGuard)` secara manual di tiap controller sangat rawan terlewat saat code review. Satu endpoint yang lupa diberi guard langsung membuka celah kebocoran data lintas tenant.
4. **Satu pengguna, banyak usaha dan banyak peran:** pemilik usaha jasa di Indonesia sering mengelola lebih dari satu outlet, atau merangkap sebagai `OWNER` di `salon-melati` sekaligus `STAFF` di `barber-jaya`. Jika hak akses hanya dibaca dari header `X-Tenant-Slug` tanpa mengikat `tenantId` ke dalam token yang ditandatangani server, pengguna bisa memalsukan header tersebut untuk melompat ke outlet asing.
5. **Pemisahan otoritas platform dan tenant:** operator internal PT Antre Rapi Nusantara yang menangani tiket support tidak boleh memakai tabel akun yang sama dengan pengguna tenant. Jika satu akun kompromi, dampaknya lintas seluruh pelanggan SaaS.

Pendekatan di modul ini menyelesaikan kelima masalah tersebut secara bertahap. Proyek latihan di `kode/antrerapi-auth` memakai store in-memory dan `node:crypto` (`scryptSync`, `timingSafeEqual`, plus `@nestjs/jwt`) agar seluruh skenario autentikasi dapat dijalankan dan diuji secara offline tanpa menunggu PostgreSQL, Redis, atau Keycloak aktif; sedangkan bagian konvensi production memetakan padanan infrastrukturnya saat di-deploy ke server nyata.

### Password hashing modern: Argon2id, `scrypt`, dan verifikasi constant-time

Mengapa kita tidak boleh memakai SHA-256 atau SHA-512 untuk menyimpan password? Karena fungsi hash kriptografis umum dirancang untuk **cepat**. Satu GPU konsumen modern mampu menghitung miliaran hash SHA-256 per detik. Bagi sistem verifikasi integritas file, kecepatan itu keunggulan; bagi penyimpanan password, kecepatan itu bencana karena mempermudah serangan brute-force dan dictionary attack secara offline.

Solusinya adalah **Key Derivation Function (KDF)** yang sengaja dibuat mahal secara komputasi dan memori, serta dipadukan dengan **salt** unik per pengguna:

- **Salt acak per pengguna (minimal 16 byte):** mencegah attacker memakai precomputed table (rainbow table) dan memastikan dua pengguna yang kebetulan memakai password identik tetap menghasilkan string hash yang berbeda di database.
- **Argon2id:** rekomendasi utama OWASP untuk sistem baru karena bersifat *memory-hard* (membutuhkan RAM dalam jumlah besar per percobaan sehingga sangat mahal dijalankan di GPU atau ASIC). Di ekosistem Node.js/NestJS production, library yang umum dipakai adalah `argon2`.
- **`scrypt`:** algoritma *memory-hard* lain yang sudah tersedia langsung di modul standar `node:crypto` (`scryptSync` atau versi asinkron `scrypt`) tanpa memerlukan kompilasi native addon C++. Pada proyek `antrerapi-auth`, kita memakai `scryptSync` agar proyek langsung berjalan di Windows maupun Linux tanpa ketergantungan build tools native.

Selain pemilihan algoritma, cara membandingkan hasil hash saat login juga krusial. Operator `===` pada string atau `Buffer.equals` berhenti seketika pada byte pertama yang tidak cocok. Perbedaan waktu eksekusi dalam skala mikrodetik tersebut bisa dimanfaatkan penyerang melalui **timing side-channel attack** untuk menebak byte demi byte nilai hash atau signature. Fungsi `timingSafeEqual` dari `node:crypto` memastikan seluruh byte dibandingkan dalam waktu konstan (syaratnya panjang kedua buffer harus sama terlebih dahulu).

```typescript
// File: src/password.hasher.ts
import { Injectable } from '@nestjs/common';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

@Injectable()
export class PasswordHasher {
  hash(plainText: string): string {
    const salt = randomBytes(16).toString('hex');
    const derived = scryptSync(plainText, salt, 64).toString('hex');
    return `scrypt$${salt}$${derived}`;
  }

  verify(plainText: string, storedHash: string): boolean {
    const parts = storedHash.split('$');
    if (parts.length !== 3 || parts[0] !== 'scrypt') {
      return false;
    }
    const [, salt, expectedHex] = parts;
    if (!salt || !expectedHex) {
      return false;
    }
    const derived = scryptSync(plainText, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) {
      return false;
    }
    return timingSafeEqual(derived, expected);
  }
}
```

Perhatikan format penyimpanan `scrypt$<salt>$<derived>`. Menyimpan nama algoritma dan salt di dalam satu kolom string mempermudah migrasi algoritma di masa depan: ketika aplikasi beralih ke Argon2id atau menaikkan parameter biaya (`cost`), `verify()` tetap bisa mengenali hash lama berawalan `scrypt$`, lalu setelah login berhasil, aplikasi melakukan *re-hash* transparan ke format terbaru tanpa memaksa pengguna melakukan reset password massal.

### Access token JWT, Passport strategy, dan `JwtService`

Setelah kredensial diverifikasi saat login, server tidak ingin memaksa pengguna mengirim email dan password di setiap request berikutnya. Sebagai gantinya, server menerbitkan **access token** berformat [JWT](../../../05-lampiran/glosarium.md#jwt) (RFC 7519) yang dikirim client lewat header `Authorization: Bearer <token>`.

JWT terdiri atas tiga bagian yang dipisah titik: `header.payload.signature`. Header menyimpan metadata algoritma (misalnya `HS256` atau `RS256`), payload menyimpan klaim identitas (`sub`, `email`, `tenantId`, `role`, `iat`, `exp`), dan signature menjamin bahwa isi header serta payload tidak diubah oleh pihak luar. Hal yang wajib diingat: **JWT standar hanya di-encode dengan Base64URL, bukan dienkripsi.** Siapa pun yang memegang token dapat men-decode payload-nya. Karena itu, jangan pernah menaruh password, nomor KTP/NIK, atau secret lain di dalam klaim JWT.

Mengapa masa berlaku access token dibuat pendek (15 menit / 900 detik)? Karena sifat dasar JWT adalah *stateless*: server bisa memvalidasi signature-nya tanpa perlu query database di setiap request. Konsekuensinya, jika sebuah access token bocor ke pihak ketiga, server tidak bisa langsung mencabut token tersebut sebelum masa berlakunya habis kecuali menambah daftar pencabutan (blocklist) di Redis yang justru mengorbankan sifat stateless penuh. Dengan TTL 15 menit, jendela risiko apabila token bocor otomatis terbatas.

Di NestJS, ada dua pola utama untuk mengimplementasikan verifikasi token dan kredensial:

1. **Pola `@nestjs/passport` (`PassportStrategy`):** memisahkan logika validasi kredensial (`LocalStrategy`) dan ekstraksi/verifikasi Bearer token (`JwtStrategy` dari `passport-jwt`) ke dalam kelas strategi tersendiri yang otomatis terhubung ke `AuthGuard('jwt')`. Pola ini sangat berguna ketika aplikasi membutuhkan banyak strategi autentikasi paralel (misalnya Local + JWT + Google OAuth 2.0 + SAML).
2. **Pola `JwtService` + `CanActivate` Guard langsung:** menggunakan `@nestjs/jwt` secara eksplisit di dalam `TokenService` dan memanggilnya dari `AuthGuard` kustom. Pola ini lebih ringkas, tidak menyembunyikan alur eksekusi di balik callback Passport, dan memudahkan penyuntikan dependency seperti `CLOCK` untuk menguji kedaluwarsa token tanpa memalsukan waktu sistem global (`vi.useFakeTimers`).

Pada proyek `antrerapi-auth`, kita memakai pola kedua dengan `JwtService` dan token DI `CLOCK` agar Anda melihat seluruh mekanisme verifikasi signature, pengecekan `exp`, serta penyusunan respons error RFC 9457 secara transparan:

```typescript
// File: src/token.service.ts
  issuePair(input: { sub: string; email: string; tenantId: string; role: string }, existingFamilyId?: string): TokenPair {
    const nowSec = Math.floor(this.clock().getTime() / 1000);
    const payload: AccessTokenPayload = {
      sub: input.sub,
      email: input.email,
      tenantId: input.tenantId,
      role: input.role,
      iat: nowSec,
      exp: nowSec + ACCESS_TTL_SECONDS,
    };

    const accessToken = this.jwtService.sign(payload);
    const refreshToken = `rt_${randomBytes(24).toString('hex')}`;
    const familyId = existingFamilyId ?? `fam_${randomBytes(12).toString('hex')}`;

    this.refreshStore.set(refreshToken, {
      familyId,
      userId: input.sub,
      tenantId: input.tenantId,
      used: false,
      revoked: false,
      expiresAtMs: this.clock().getTime() + REFRESH_TTL_MS,
    });

    return {
      accessToken,
      refreshToken,
      expiresInSeconds: ACCESS_TTL_SECONDS,
    };
  }

  verifyAccessToken(token: string): AccessTokenPayload {
    let decoded: AccessTokenPayload;
    try {
      decoded = this.jwtService.verify<AccessTokenPayload>(token, { ignoreExpiration: true });
    } catch {
      throw this.unauthorized('Token JWT tidak valid.');
    }

    const nowSec = Math.floor(this.clock().getTime() / 1000);
    if (decoded.exp <= nowSec) {
      throw this.unauthorized('Access token sudah kedaluwarsa.');
    }
    return decoded;
  }
```

Perhatikan bagaimana `verifyAccessToken` memanggil `this.jwtService.verify(..., { ignoreExpiration: true })` lalu memeriksa `decoded.exp <= nowSec` secara eksplisit memakai `this.clock()`. Ini disengaja: `jsonwebtoken` di balik `@nestjs/jwt` membaca `Date.now()` bawaan runtime Node.js jika `ignoreExpiration` tidak dimatikan. Dengan menyerahkan evaluasi kedaluwarsa ke `CLOCK` yang di-inject, test integrasi bisa memajukan waktu 16 menit hanya dengan mengubah satu variabel angka.

### Refresh token rotation dan reuse detection

Jika access token habis setiap 15 menit, apakah staf salon harus memasukkan email dan password ulang setiap 15 menit? Tentu tidak. Pengalaman pengguna tetap mulus berkat **refresh token** yang berumur panjang (misalnya 14 hari). Berbeda dengan access token yang stateless, refresh token bersifat **stateful** (disimpan di database atau Redis) dan hanya dikirim ke satu endpoint khusus (`POST /v1/auth/refresh`), bukan di setiap request API.

Namun, refresh token berumur 14 hari menimbulkan risiko baru jika sifatnya statis: apabila attacker mencuri refresh token `RT1`, attacker bisa terus meminta access token baru selama 14 hari penuh, bahkan jika pengguna sah juga masih aktif. Untuk menutup celah tersebut, standar modern (seperti OAuth 2.0 Security Best Current Practice) mewajibkan **refresh token rotation** dengan **reuse detection**:

1. Saat login pertama kali, server membuat satu pengenal sesi bernama `familyId` dan menerbitkan `RT1` dengan status `used = false`, `revoked = false`.
2. Ketika client memanggil `POST /v1/auth/refresh` dengan `RT1`, server menandai `RT1` sebagai `used = true`, lalu menerbitkan pasangan baru (`accessToken` baru + `RT2`) di bawah `familyId` yang sama.
3. Jika suatu saat `RT1` yang sudah berstatus `used = true` dikirim kembali—baik oleh attacker yang mencuri `RT1` sebelum client sah melakukan refresh, maupun oleh client sah setelah attacker lebih dulu memutar `RT1` menjadi `RT2`—server langsung mendeteksi anomali **reuse** dan mencabut (`revoked = true`) **seluruh token** yang tergabung dalam `familyId` tersebut. Akibatnya, baik attacker maupun sesi yang terkompromi langsung terblokir dengan `401 Unauthorized` dan pengguna diminta login ulang.

```mermaid
sequenceDiagram
    participant C as Client
    participant A as AntreRapi API
    participant S as RefreshTokenStore

    C->>A: POST /v1/auth/login (email, password)
    A->>S: Simpan familyId + RT1 (used=false)
    A-->>C: accessToken (15m) + RT1 (14d)

    C->>A: POST /v1/auth/refresh (RT1)
    A->>S: Tandai RT1 used=true, terbitkan RT2 dalam familyId sama
    A-->>C: accessToken baru + RT2

    Note over C,S: Jika attacker atau client mengirim ulang RT1 yang sudah terpakai
    C->>A: POST /v1/auth/refresh (RT1)
    A->>S: Deteksi reuse -> REVOKE seluruh familyId
    A-->>C: 401 Unauthorized (RFC 9457)
```

Di `TokenService`, logika rotasi dan pencabutan keluarga token terlihat seperti berikut:

```typescript
// File: src/token.service.ts
  rotateRefreshToken(
    refreshToken: string,
    lookupUser: (userId: string, tenantId: string) => { email: string; role: string } | undefined,
  ): TokenPair {
    const record = this.refreshStore.get(refreshToken);
    if (!record) {
      throw this.unauthorized('Refresh token tidak dikenali.');
    }

    if (record.used || record.revoked) {
      this.revokeFamily(record.familyId);
      throw this.unauthorized('Pemakaian ulang refresh token terdeteksi; seluruh sesi keluarga token dicabut.');
    }

    if (this.clock().getTime() >= record.expiresAtMs) {
      record.revoked = true;
      throw this.unauthorized('Refresh token sudah kedaluwarsa.');
    }

    const member = lookupUser(record.userId, record.tenantId);
    if (!member) {
      this.revokeFamily(record.familyId);
      throw this.unauthorized('Keanggotaan tenant tidak lagi aktif.');
    }

    record.used = true;
    return this.issuePair(
      {
        sub: record.userId,
        email: member.email,
        tenantId: record.tenantId,
        role: member.role,
      },
      record.familyId,
    );
  }
```

Perhatikan satu kasus tepi (*edge case*) penting pada sistem nyata: bagaimana jika sebuah browser membuka dua tab sekaligus yang sama-sama memanggil `/v1/auth/refresh` dengan `RT1` pada milidetik yang hampir bersamaan, atau client mobile mengalami putus koneksi tepat sebelum menerima `RT2` lalu melakukan retry otomatis? Tanpa penanganan atomik di database (`UPDATE ... WHERE token_hash = $1 AND used = false RETURNING *`) dan koordinasi single-flight di sisi client (atau *leeway* singkat beberapa detik untuk token yang baru saja diputar), tab kedua bisa keliru memicu pencabutan seluruh sesi. Selain itu, perhatikan juga bahwa sebelum menerbitkan token baru, `rotateRefreshToken` memanggil `lookupUser(record.userId, record.tenantId)`: jika keanggotaan staf tersebut baru saja dicabut oleh pemilik salon, sesi refresh langsung ditolak meskipun masa berlaku 14 hari belum habis.

### Global `APP_GUARD`, dekorator `@Public()`, dan klaim `tenantId` multi-tenant

Dalam arsitektur keamanan, prinsip **secure by default** berarti setiap route secara bawaan tertutup bagi pengguna anonim, dan hanya rute tertentu yang dibuka secara sadar. Di NestJS, prinsip ini diwujudkan dengan mendaftarkan `AuthGuard` menggunakan token provider `APP_GUARD` di root module (`AppModule`), bukan menempelkan `@UseGuards(AuthGuard)` satu per satu di setiap controller.

Agar endpoint publik seperti `POST /v1/auth/login`, `POST /v1/auth/refresh`, atau endpoint widget booking publik tetap bisa diakses tanpa Bearer token, kita membuat dekorator kustom `@Public()` berbasis `SetMetadata`. Saat sebuah request masuk, `AuthGuard` membaca metadata tersebut lewat `Reflector.getAllAndOverride` dengan urutan prioritas method handler lebih tinggi daripada class controller:

```typescript
// File: src/public.decorator.ts
import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';
export const Public = (): ReturnType<typeof SetMetadata> => SetMetadata(IS_PUBLIC_KEY, true);
```

```typescript
// File: src/auth.guard.ts
import { CanActivate, ExecutionContext, HttpStatus, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from './public.decorator.js';
import { type AccessTokenPayload, TokenService } from './token.service.js';

export interface AuthenticatedRequest {
  headers: Record<string, string | string[] | undefined>;
  user?: AccessTokenPayload;
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(TokenService) private readonly tokenService: TokenService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const rawAuth = request.headers.authorization;
    const authHeader = Array.isArray(rawAuth) ? rawAuth[0] : rawAuth;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException({
        type: 'https://antrerapi.test/errors/unauthorized',
        title: 'Unauthorized',
        status: HttpStatus.UNAUTHORIZED,
        detail: 'Header Authorization Bearer wajib disertakan.',
      });
    }

    const token = authHeader.slice('Bearer '.length).trim();
    request.user = this.tokenService.verifyAccessToken(token);
    return true;
  }
}
```

Untuk aplikasi SaaS multi-tenant seperti AntreRapi, autentikasi juga harus menjawab pertanyaan: **"Sedang bekerja di tenant mana pengguna ini?"** Satu akun pengguna (`usr-rina`, `rina@salonmelati.test`) memiliki daftar keanggotaan (`memberships`): ia adalah `OWNER` di `salon-melati`, tetapi hanya `STAFF` di `barber-jaya`. Karena itu, access token tidak hanya membawa `sub` dan `email`, tetapi juga mengunci satu `tenantId` aktif dan `role` pada tenant tersebut.

Ketika Rina ingin berpindah dashboard dari `salon-melati` ke `barber-jaya`, aplikasi frontend tidak boleh sekadar mengganti nilai header `X-Tenant-Slug` sambil terus memakai JWT lama yang mengklaim `OWNER` di `salon-melati`. Sebaliknya, frontend memanggil `POST /v1/auth/switch-tenant` dengan `{ tenantId: 'barber-jaya' }`. Server mengambil `req.user.sub` dari token terverifikasi, memeriksa keanggotaan resmi Rina di `barber-jaya`, menolak dengan `403 Forbidden` jika bukan anggota, dan hanya jika terdaftar barulah server menerbitkan pasangan token baru dengan `tenantId: 'barber-jaya'` dan `role: 'STAFF'`. Pemisahan antara identifikasi tenant aktif dan pemeriksaan izin per-aksi ini akan dilanjutkan lebih dalam bersama RBAC/CASL dan Row-Level Security pada [Modul 27 · Authorization](../27-authorization/README.md).

### Integrasi OAuth 2.0 social login dan Keycloak OIDC untuk platform admin

Tidak semua pengguna ingin mengingat password baru untuk setiap aplikasi SaaS, dan tidak semua aktor berada di lapisan otoritas yang sama. Pada arsitektur lengkap AntreRapi, terdapat dua jalur autentikasi eksternal yang memanfaatkan standar industri:

1. **OAuth 2.0 Social Login (misalnya Google) untuk pengguna tenant:** alurnya menggunakan *Authorization Code Flow* dengan **PKCE (Proof Key for Code Exchange)**. Server atau client membuat `code_verifier` acak dan mengirim hash-nya (`code_challenge`) beserta parameter `state` acak ke penyedia OAuth. Ketika penyedia mengarahkan kembali pengguna dengan `code`, backend menukar `code` + `code_verifier` secara *back-channel* dan memvalidasi kecocokan `state` untuk mencegah serangan CSRF (*Cross-Site Request Forgery*) pada callback login. Setelah email terverifikasi dari penyedia, server AntreRapi tetap menerbitkan pasangan access token dan refresh token internalnya sendiri yang membawa klaim `tenantId` dan `role`.
2. **OIDC via Keycloak realm terpisah untuk Platform Admin:** operator internal AntreRapi yang berhak melakukan *suspend* tenant atau inspeksi tiket support masuk melalui realm Keycloak khusus platform admin yang mewajibkan MFA (Multi-Factor Authentication). Pada protokol OIDC, selain memvalidasi `state` dan PKCE, backend wajib memvalidasi parameter `nonce` pada **ID Token** (untuk mencegah replay token) serta memverifikasi signature ID Token atau Access Token menggunakan JWKS (*JSON Web Key Set*) milik Keycloak realm admin. Memisahkan realm Keycloak admin dari basis pengguna tenant memastikan kredensial atau celah reset password di sisi tenant tidak pernah dapat mengeskalasi hak akses ke level operator platform.

## Praktik

Folder [`kode/`](kode/README.md) berisi proyek NestJS 12 (`antrerapi-auth`) yang mandiri (berjalan 100% offline dengan `node:crypto`, `@nestjs/jwt`, `zod`, dan store in-memory) sehingga Anda bisa memverifikasi setiap alur tanpa perlu menyalakan container database atau Redis terlebih dahulu.

### Langkah 1 · Menyiapkan project dan memahami struktur `antrerapi-auth`

Masuk ke direktori proyek dan lihat susunan berkasnya:

```text
kode/
├── README.md
├── uji.ps1
└── antrerapi-auth/
    ├── package.json
    ├── tsconfig.json
    ├── tsconfig.build.json
    ├── vitest.config.ts
    ├── src/
    │   ├── app.module.ts
    │   ├── auth.controller.ts
    │   ├── auth.guard.ts
    │   ├── auth.service.ts
    │   ├── password.hasher.ts
    │   ├── public.decorator.ts
    │   └── token.service.ts
    └── test/
        └── auth.spec.ts
```

Pada `package.json`, proyek mengunci versi dependency secara eksplisit: `@nestjs/common`, `@nestjs/core`, `@nestjs/platform-express`, dan `@nestjs/testing` di versi `12.6.3`, `@nestjs/jwt` di `12.0.5`, `zod` di `4.6.7`, `typescript` di `7.0.2`, serta `vitest` di `5.1.2`.

### Langkah 2 · Password hashing dengan `scryptSync` dan `timingSafeEqual`

Di `src/password.hasher.ts`, `PasswordHasher` menyediakan dua method publik: `hash(plainText)` yang menghasilkan salt acak 16 byte dan menurunkan kunci sepanjang 64 byte dengan `scryptSync`, serta `verify(plainText, storedHash)` yang memvalidasi format `scrypt$<salt>$<derived>`, menghitung ulang derived key dengan salt yang tersimpan, dan membandingkan hasilnya secara constant-time lewat `timingSafeEqual`. Pastikan pengecekan panjang buffer (`derived.length !== expected.length`) dilakukan sebelum `timingSafeEqual`, karena `timingSafeEqual` akan melempar `RangeError` jika panjang kedua buffer berbeda.

### Langkah 3 · Access token JWT 15 menit dan refresh token rotation

Di `src/token.service.ts`, kita mendefinisikan simbol DI `CLOCK` (`export const CLOCK = Symbol('CLOCK')`) agar seluruh pembacaan waktu saat menandatangani `iat`/`exp` (15 menit = `15 * 60` detik), mengecek kedaluwarsa access token, dan menentukan `expiresAtMs` refresh token (14 hari) dapat dikendalikan dari luar saat pengujian.

Selain method `issuePair`, `verifyAccessToken`, dan `rotateRefreshToken` yang sudah dibahas di bagian Konsep, `TokenService` juga menyediakan helper `revokeFamily(familyId)` yang menandai seluruh entri refresh token dengan `familyId` sama menjadi `revoked = true`, serta helper `unauthorized(detail)` yang mengemas error `401` sesuai format Problem Details RFC 9457 (`type`, `title`, `status`, `detail`).

### Langkah 4 · Global `AuthGuard`, dekorator `@Public()`, dan `AppModule`

Setelah `Public` (`src/public.decorator.ts`) dan `AuthGuard` (`src/auth.guard.ts`) siap, keduanya dirangkai di `src/app.module.ts`:

```typescript
// File: src/app.module.ts
import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth.controller.js';
import { AuthGuard } from './auth.guard.js';
import { AuthService } from './auth.service.js';
import { PasswordHasher } from './password.hasher.js';
import { CLOCK, TokenService } from './token.service.js';

@Module({
  imports: [
    JwtModule.register({
      secret: process.env.JWT_SECRET ?? 'dev-only-antrerapi-auth-secret-32b!',
    }),
  ],
  controllers: [AuthController],
  providers: [
    PasswordHasher,
    TokenService,
    AuthService,
    {
      provide: CLOCK,
      useValue: () => new Date(),
    },
    {
      provide: APP_GUARD,
      useClass: AuthGuard,
    },
  ],
})
export class AppModule {}
```

Pada `AppModule`, `JwtModule.register(...)` di-import dengan fallback secret khusus development (`dev-only-antrerapi-auth-secret-32b!`), `CLOCK` secara default mengembalikan `() => new Date()`, dan `APP_GUARD` mengikat `AuthGuard` ke seluruh aplikasi. Di production, `JwtModule.registerAsync` dipakai bersama `ConfigService` agar aplikasi gagal startup jika `JWT_SECRET` (atau private/public key asimetris) belum disetel.

### Langkah 5 · `AuthService` dan `AuthController` untuk login, refresh, dan `switch-tenant`

Di `src/auth.service.ts`, `AuthService` menyimpan contoh user `usr-rina` (`rina@salonmelati.test`) yang memiliki dua keanggotaan: `OWNER` di `salon-melati` dan `STAFF` di `barber-jaya`. Metode `login` memverifikasi password lewat `PasswordHasher`, memilih tenant pertama jika `preferredTenantId` tidak dikirim (atau menolak dengan `403 Forbidden` jika user meminta tenant yang bukan miliknya), lalu menerbitkan pasangan token.

```typescript
// File: src/auth.service.ts
  switchTenant(userId: string, targetTenantId: string): TokenPair & { tenantId: string; role: string } {
    const user = this.users.find((u) => u.id === userId);
    const membership = user?.memberships.find((m) => m.tenantId === targetTenantId);
    if (!user || !membership) {
      throw new ForbiddenException({
        type: 'https://antrerapi.test/errors/forbidden-tenant',
        title: 'Forbidden',
        status: HttpStatus.FORBIDDEN,
        detail: `Anda bukan anggota tenant ${targetTenantId}.`,
      });
    }

    const pair = this.tokenService.issuePair({
      sub: user.id,
      email: user.email,
      tenantId: membership.tenantId,
      role: membership.role,
    });

    return { ...pair, tenantId: membership.tenantId, role: membership.role };
  }
```

Di `src/auth.controller.ts`, setiap request body divalidasi dengan skema Zod (`LoginSchema`, `RefreshSchema`, `SwitchTenantSchema`). Endpoint `POST /v1/auth/login` dan `POST /v1/auth/refresh` diberi dekorator `@Public()`, sedangkan `POST /v1/auth/switch-tenant` dan `GET /v1/auth/me` otomatis dilindungi oleh `AuthGuard` global dan membaca identitas pengguna dari `req.user!`.

```typescript
// File: src/auth.controller.ts
@Controller('v1/auth')
export class AuthController {
  constructor(@Inject(AuthService) private readonly authService: AuthService) {}

  @Public()
  @Post('login')
  login(@Body() body: unknown) {
    const parsed = LoginSchema.parse(body);
    return this.authService.login(parsed.email, parsed.password, parsed.tenantId);
  }

  @Public()
  @Post('refresh')
  refresh(@Body() body: unknown) {
    const parsed = RefreshSchema.parse(body);
    return this.authService.refresh(parsed.refreshToken);
  }

  @Post('switch-tenant')
  switchTenant(@Req() req: AuthenticatedRequest, @Body() body: unknown) {
    const parsed = SwitchTenantSchema.parse(body);
    return this.authService.switchTenant(req.user!.sub, parsed.tenantId);
  }

  @Get('me')
  me(@Req() req: AuthenticatedRequest) {
    return {
      userId: req.user!.sub,
      email: req.user!.email,
      tenantId: req.user!.tenantId,
      role: req.user!.role,
    };
  }
}
```

### Menjalankan dan menguji

Jalankan build, typecheck, dan seluruh test integrasi di `test/auth.spec.ts` menggunakan PowerShell:

```powershell
cd kode\antrerapi-auth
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
> antrerapi-auth@0.1.0 build C:\Users\mumar\projects\backend-learning\03-nestjs\bagian-3-production-ready\26-authentication\kode\antrerapi-auth
> tsc -p tsconfig.build.json

> antrerapi-auth@0.1.0 typecheck C:\Users\mumar\projects\backend-learning\03-nestjs\bagian-3-production-ready\26-authentication\kode\antrerapi-auth
> tsc --noEmit

> antrerapi-auth@0.1.0 test C:\Users\mumar\projects\backend-learning\03-nestjs\bagian-3-production-ready\26-authentication\kode\antrerapi-auth
> vitest run

 RUN  v5.1.2 C:/Users/mumar/projects/backend-learning/03-nestjs/bagian-3-production-ready/26-authentication/kode/antrerapi-auth

 ✓ test/auth.spec.ts (5 tests) 1280ms

 Test Files  1 passed (1)
      Tests  5 passed (5)
   Start at  06:47:07
   Duration  3.49s (import 57%, tests 40%, transform 2%)

LULUS  Modul 26 NestJS (antrerapi-auth)
```

Kelima skenario di `test/auth.spec.ts` memverifikasi kontrak end-to-end lewat `supertest`: akses `/v1/auth/me` tanpa token ditolak `401`, login valid mengembalikan klaim `salon-melati` dan `OWNER` sedangkan password salah ditolak `401`, pemakaian ulang `rt1` setelah rotasi ke `rt2` mencabut seluruh keluarga token sehingga `rt2` pun ditolak `401`, `switch-tenant` ke `barber-jaya` berhasil menjadi `STAFF` sedangkan tenant asing `klinik-asing` ditolak `403`, dan menggeser `CLOCK` sebanyak `16 * 60 * 1000` ms membuat access token langsung ditolak `401`.

## Konvensi & best practice production

Saat membawa implementasi dari proyek latihan `antrerapi-auth` ke lingkungan production, tim backend profesional menerapkan konvensi berikut:

- **Gunakan Argon2id untuk password baru:** di server Linux/container production, pasang package `argon2` dengan parameter minimal yang direkomendasikan OWASP (misalnya memori 19 MiB atau lebih, 2 iterasi, paralelisme 1). Tetap simpan prefix algoritma pada string hash agar proses rotasi parameter atau migrasi dari `scrypt` berjalan tanpa memutus akses pengguna lama.
- **Simpan hanya hash refresh token di database atau Redis:** proyek latihan menyimpan raw token `rt_...` di `Map` memori agar alurnya ringkas. Di production, jika tabel `refresh_tokens` di PostgreSQL bocor (misalnya lewat dump backup), attacker tidak boleh bisa memakai refresh token tersebut. Simpan hasil `SHA-256` dari refresh token di database (karena refresh token memiliki entropi acak 192-bit, hash cepat `SHA-256` sudah aman dan cepat di-index) dan kembalikan nilai mentahnya hanya sekali saat diterbitkan.
- **Kirim refresh token melalui cookie `HttpOnly; Secure; SameSite=Lax` di aplikasi web:** menyimpan refresh token di `localStorage` atau `sessionStorage` membuatnya rentan dicuri jika aplikasi frontend terkena serangan XSS (*Cross-Site Scripting*). Untuk aplikasi mobile native, simpan refresh token di Keychain (iOS) atau EncryptedSharedPreferences/Keystore (Android).
- **Gunakan penandatanganan asimetris (`RS256` atau `EdDSA`) dan rotasi kunci via `kid`:** pada arsitektur yang kelak memisahkan service (seperti ekstraksi `notification-service` dan `billing-service` di Milestone M3), hanya `IdentityModule` yang memegang *private key* untuk menandatangani JWT, sementara service lain cukup memverifikasi dengan *public key* (lewat JWKS endpoint). Sertakan header `kid` (*Key ID*) agar rotasi kunci berkala berjalan mulus tanpa memutus seluruh pengguna aktif sekaligus.
- **Redaksi data sensitif di logger dan tangani PII sesuai regulasi:** pastikan interceptor logging (seperti Pino/Winston redact) selalu menyamarkan field `password`, `refreshToken`, serta header `Authorization` dan `Cookie`. Selain itu, perlu diingat bahwa CORS hanyalah mekanisme pembatasan browser dan tidak pernah menggantikan autentikasi/otorisasi di server; serta pemenuhan kepatuhan UU PDP atas akun, kredensial, dan log sesi tetap memerlukan tinjauan hukum dan kebijakan retensi data di luar sekadar enkripsi atau masking teknis.
- **Kembalikan error `401` dan `403` yang seragam tanpa membocorkan informasi berlebih:** saat login gagal, jangan beri tahu apakah email terdaftar atau tidak (cukup `"Email atau password tidak sesuai."`) untuk mencegah serangan enumerasi akun.

> [!IMPORTANT]
> **Di production:** Gunakan **Argon2id** (`argon2` npm package) untuk password hashing, tanda tangani JWT dengan algoritma asimetris (`RS256`/`EdDSA`) atau secret acak minimal 256-bit dari Secret Manager tanpa fallback literal di kode, simpan hash refresh token di store persisten dengan pembaruan atomik saat rotasi, dan kirim refresh token lewat cookie `HttpOnly; Secure; SameSite=Lax` untuk aplikasi web. Untuk integrasi social login OAuth 2.0 dan Keycloak OIDC (realm terpisah untuk platform admin), selalu validasi `state`, `nonce`, dan PKCE di server.

## Kesalahan umum (anti-pattern)

### 1. Membandingkan hash atau signature dengan operator `===`

```typescript
// Salah: perbandingan berhenti di karakter pertama yang berbeda
function verifySignature(expected: string, actual: string): boolean {
  return expected === actual;
}
```

Akibatnya: penyerang dapat mengukur selisih waktu respons dalam skala mikrodetik secara statistik (timing attack) untuk menyimpulkan panjang prefix yang cocok dan menebak nilai hash atau signature secara bertahap.

```typescript
// Benar: konversi ke Buffer, samakan panjang, lalu pakai timingSafeEqual
import { timingSafeEqual } from 'node:crypto';

function verifySignature(expectedHex: string, actualHex: string): boolean {
  const expected = Buffer.from(expectedHex, 'hex');
  const actual = Buffer.from(actualHex, 'hex');
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
```

### 2. Menerbitkan refresh token statis tanpa rotation dan reuse detection

```typescript
// Salah: refresh token yang sama bisa dipakai berulang kali selama 14 hari
async function refreshStatic(refreshToken: string) {
  const session = await store.findActive(refreshToken);
  if (!session) throw new UnauthorizedException();
  return { accessToken: signAccessToken(session.user), refreshToken };
}
```

Akibatnya: jika refresh token tersebut bocor dari perangkat bersama atau log proxy, attacker memiliki akses berkelanjutan hingga masa berlaku habis, dan server tidak pernah tahu bahwa satu sesi dipakai oleh dua pihak sekaligus.

```typescript
// Benar: sekali pakai per rotasi dan cabut seluruh keluarga jika dipakai ulang
if (record.used || record.revoked) {
  this.revokeFamily(record.familyId);
  throw this.unauthorized('Pemakaian ulang refresh token terdeteksi; seluruh sesi keluarga token dicabut.');
}
record.used = true;
return this.issuePair(claims, record.familyId);
```

### 3. Memasang `AuthGuard` hanya per controller, bukan global via `APP_GUARD`

```typescript
// Salah: bergantung pada ingatan developer di setiap controller baru
@Controller('v1/reports')
export class ReportsController {
  // Lupa menambahkan @UseGuards(AuthGuard) di sini!
  @Get('revenue')
  getRevenue() {
    return this.reportService.getAllRevenue();
  }
}
```

Akibatnya: setiap controller baru secara default terbuka untuk publik. Satu kelalaian saat pengembangan fitur baru dapat mengekspos data sensitif seluruh tenant tanpa autentikasi apa pun.

```typescript
// Benar: daftarkan AuthGuard secara global lewat APP_GUARD dan kecualikan yang publik
providers: [
  {
    provide: APP_GUARD,
    useClass: AuthGuard,
  },
];
```

### 4. Memercayai `tenantId` dari request body atau header `X-Tenant-Slug` tanpa verifikasi keanggotaan

```typescript
// Salah: langsung menerbitkan token untuk tenantId yang diminta client
@Post('switch-tenant')
switchTenant(@Req() req: AuthenticatedRequest, @Body() body: { tenantId: string }) {
  return this.tokenService.issuePair({
    sub: req.user!.sub,
    email: req.user!.email,
    tenantId: body.tenantId,
    role: req.user!.role,
  });
}
```

Akibatnya: pengguna jahat yang sudah login di `salon-melati` dapat mengirim `{ "tenantId": "klinik-kompetitor" }` dan langsung memperoleh JWT sah berisi `tenantId: "klinik-kompetitor"` dengan peran `OWNER`, menembus isolasi multi-tenant.

```typescript
// Benar: verifikasi keanggotaan di server dan ambil role resmi dari database
const membership = user?.memberships.find((m) => m.tenantId === targetTenantId);
if (!user || !membership) {
  throw new ForbiddenException({
    type: 'https://antrerapi.test/errors/forbidden-tenant',
    title: 'Forbidden',
    status: HttpStatus.FORBIDDEN,
    detail: `Anda bukan anggota tenant ${targetTenantId}.`,
  });
}
```

> [!WARNING]
> **Jebakan:** Menyimpan daftar tenant di body request atau langsung memercayai header `X-Tenant-Slug` tanpa mencocokkannya dengan klaim `tenantId` di dalam JWT yang terverifikasi membuat attacker bisa memalsukan konteks tenant milik usaha lain. Selalu verifikasi keanggotaan di server sebelum menandatangani token baru, dan pastikan endpoint bisnis membaca `tenantId` dari `req.user` (bukan dari input mentah client).

## Di dunia nyata

Pada **AntreRapi (PT Antre Rapi Nusantara)**, skenario multi-tenant dan rotasi token terjadi setiap hari di lapangan. Rina adalah pemilik sekaligus pengelola dua usaha yang sama-sama berlangganan AntreRapi: ia menjadi `OWNER` di `salon-melati`, sekaligus membantu rekannya sebagai `STAFF` di `barber-jaya`.

Pagi hari, Rina login dari laptop pribadinya menggunakan email dan password yang tersimpan sebagai hash Argon2id di database. Server memeriksa tabel keanggotaan dan menerbitkan access token 15 menit yang terikat pada `tenantId: 'salon-melati'` dengan `role: 'OWNER'`, serta refresh token berumur 14 hari yang disimpan di cookie `HttpOnly`. Siang harinya, ketika Rina membuka dropdown di dashboard untuk memantau jadwal potong rambut di `barber-jaya`, frontend memanggil `POST /v1/auth/switch-tenant`. Server menolak jika ada permintaan ke tenant asing, memverifikasi keanggotaan Rina di `barber-jaya`, lalu menerbitkan pasangan token baru dengan `role: 'STAFF'` sehingga ia hanya bisa melihat jadwal kerjanya sendiri tanpa akses ke pengaturan billing `barber-jaya`.

Sementara itu, tablet resepsionis di lobi salon memakai mekanisme refresh token rotation: setiap 15 menit di latar belakang, tablet menukar `RT1` dengan `RT2`. Jika tablet tersebut sempat terhubung ke hotspot tidak aman dan salinan `RT1` dicuri oleh pihak luar, percobaan kedua memakai `RT1` akan langsung memicu *reuse detection* yang mencabut seluruh keluarga token sesi tablet tersebut dan memaksa kasir login ulang. Di sisi lain, pelanggan akhir salon tidak pernah dibuatkan akun password—mereka mengakses status reservasi lewat tautan bertanda tangan (*signed link*) dari pengingat WhatsApp, sedangkan tim support PT Antre Rapi Nusantara masuk lewat realm Keycloak OIDC terpisah dengan audit log lengkap.

## Latihan

Seluruh latihan berikut dilengkapi solusi dan unit test mandiri berbasis `node:test` di folder [`solusi/`](solusi/).

1. **[Dasar]** Implementasikan fungsi `hashPassword` dan `verifyPassword` di `solusi/latihan-1/` menggunakan `scryptSync` dengan salt acak 16 byte dan perbandingan `timingSafeEqual`.
   - *Kriteria selesai:* `node --test .\password-hash.test.ts` pada [`solusi/latihan-1/`](solusi/latihan-1/README.md) lulus dan membuktikan dua pemanggilan `hashPassword` dengan input sama menghasilkan hash berbeda.
2. **[Menengah]** Bangun fungsi `signJwt` dan `verifyJwt` HS256 di `solusi/latihan-2/` yang menerima parameter waktu `nowSec` agar kedaluwarsa access token 15 menit (900 detik) dapat diuji secara deterministik.
   - *Kriteria selesai:* `node --test .\jwt-expiry.test.ts` pada [`solusi/latihan-2/`](solusi/latihan-2/README.md) lulus untuk skenario valid pada `now + 600` dan melempar error kedaluwarsa pada `now + 901`.
3. **[Menengah]** Implementasikan kelas `RefreshFamilyStore` di `solusi/latihan-3/` yang menandai token lama `used = true` saat rotasi dan mencabut seluruh token dalam `familyId` yang sama saat pemakaian ulang terdeteksi.
   - *Kriteria selesai:* `node --test .\refresh-family.test.ts` pada [`solusi/latihan-3/`](solusi/latihan-3/README.md) lulus dengan membuktikan `rt-1` yang dipakai ulang membatalkan `rt-2`.
4. **[Tantangan]** Buat fungsi `switchTenantClaim` di `solusi/latihan-4/` yang memvalidasi daftar keanggotaan resmi pengguna sebelum mengembalikan pasangan `{ tenantId, role }` baru.
   - *Kriteria selesai:* `node --test .\tenant-switch.test.ts` pada [`solusi/latihan-4/`](solusi/latihan-4/README.md) lulus untuk tenant terdaftar dan melempar error akses ditolak untuk `tenant-asing`.

## Ringkasan

- Password wajib di-hash dengan algoritma *memory-hard* seperti Argon2id atau `scrypt` disertai salt acak per pengguna dan diverifikasi memakai `timingSafeEqual` untuk mencegah brute-force dan timing attack.
- Access token JWT berumur pendek (15 menit) membatasi dampak kebocoran token karena sifatnya yang stateless, dan menyuntikkan provider `CLOCK` membuat pengujian kedaluwarsa token sepenuhnya deterministik.
- Refresh token berumur 14 hari harus memakai pola one-time rotation per `familyId` dengan reuse detection sehingga token curian yang dipakai ulang otomatis mencabut seluruh sesi terkait.
- Mendaftarkan `AuthGuard` secara global lewat `APP_GUARD` dipadukan dengan dekorator `@Public()` menjamin prinsip *secure by default* bagi setiap endpoint baru.
- Pada SaaS multi-tenant, `tenantId` dan `role` aktif wajib diikat di dalam JWT terverifikasi serta divalidasi ulang terhadap daftar keanggotaan resmi saat `switch-tenant`.
- Jalur masuk pengguna tenant (email/password atau Google OAuth 2.0 dengan PKCE + `state`) harus dipisahkan dari jalur operator platform admin (realm Keycloak OIDC terpisah dengan validasi `nonce`).

## Referensi resmi

- [NestJS Documentation · Authentication](https://docs.nestjs.com/security/authentication)
- [RFC 7519 · JSON Web Token (JWT)](https://datatracker.ietf.org/doc/html/rfc7519)
- [RFC 9457 · Problem Details for HTTP APIs](https://www.rfc-editor.org/rfc/rfc9457)
- [OWASP Authentication Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html)
- [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)
- [Node.js Documentation · Crypto (`scryptSync`, `timingSafeEqual`)](https://nodejs.org/api/crypto.html)
- [OpenID Connect Core 1.0 Specification](https://openid.net/specs/openid-connect-core-1_0.html)

## Checkpoint capstone

Terapkan modul ini ke [Capstone SaaS Booking Multi-tenant (Milestone M2)](../../capstone-saas-booking/README.md):

- [ ] Password pengguna tenant di-hash dengan Argon2id (atau `scrypt` pada lab offline) dan diverifikasi secara constant-time.
- [ ] Access token JWT berumur 15 menit membawa klaim `sub`, `email`, `tenantId`, dan `role`, sedangkan refresh token berumur 14 hari menerapkan rotation dan reuse detection per `familyId`.
- [ ] `AuthGuard` terpasang secara global melalui `APP_GUARD`, endpoint login/refresh/widget publik ditandai `@Public()`, dan kegagalan autentikasi mengembalikan RFC 9457 `401`.
- [ ] Endpoint `POST /v1/auth/switch-tenant` memvalidasi tabel `Membership` di server sebelum menerbitkan token baru untuk tenant tujuan.
- [ ] Login operator platform admin dipisahkan menggunakan realm Keycloak OIDC tersendiri.

---

← [25 · Data access 3: transaksi, concurrency & idempotency](../../bagian-2-fondasi-framework/25-data-access-transaksi-concurrency-dan-idempotency/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) · [27 · Authorization](../27-authorization/README.md) →
