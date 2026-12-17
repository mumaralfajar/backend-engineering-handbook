# Modul 28 · Security hardening & kepatuhan

> **Track:** NestJS (TypeScript) · **Bagian III:** Production-ready · **Level:** Menengah · **Estimasi:** ±6 jam
>
> **Prasyarat:** [Modul 26 · Authentication](../26-authentication/README.md), [Modul 27 · Authorization](../27-authorization/README.md), service `postgres` dari [infra](../../../infra/README.md) (opsional untuk lab RLS nyata)

Pada modul sebelumnya, Anda sudah membangun autentikasi berbasis JWT dan otorisasi peran pada **AntreRapi (PT Antre Rapi Nusantara)**. Namun aplikasi SaaS multi-tenant yang siap production tidak cukup hanya memeriksa "siapa user ini" dan "apakah role-nya boleh mengakses endpoint ini". Begitu API dibuka ke internet dan widget booking publik ditanam di situs web pemilik salon, barbershop, atau klinik kecantikan, permukaan serangannya meluas: situs pihak ketiga bisa mencoba membaca respons widget lewat browser, satu tenant yang dibanjiri bot dapat menghabiskan kapasitas seluruh server, payload JSON liar bisa menyisipkan field tersembunyi seperti `role` atau `tenantId`, dan satu query yang lupa menyaring `tenant_id` berisiko membocorkan data pelanggan antar-usaha.

Modul ini membahas lapisan pertahanan berlapis (*defense in depth*) untuk menutup celah-celah tersebut sekaligus memenuhi prinsip akuntabilitas serta pelindungan data pribadi. Anda akan menelusuri implementasi nyata di proyek `antrerapi-security` yang memiliki dua lapis verifikasi: suite unit dan HTTP test offline berbasis mock in-memory (`test/security.spec.ts`) serta lab integrasi PostgreSQL Row-Level Security (RLS) dan tabel audit append-only nyata (`test/postgres-rls.integration.spec.ts`).

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Memetakan risiko OWASP API Security Top 10—khususnya Broken Object Level Authorization (BOLA), Broken Authentication, Broken Object Property Level Authorization (mass assignment), dan Unrestricted Resource Consumption—ke kontrol teknis yang terukur di NestJS.
2. Mengonfigurasi header keamanan HTTP (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Content-Security-Policy`) serta memvalidasi [CORS](../../../05-lampiran/glosarium.md#cors) `allowedOrigins` per API key widget sambil membedakan batas kebijakan browser dari kontrol akses API.
3. Mengimplementasikan [rate limiting](../../../05-lampiran/glosarium.md#rate-limiting) per tenant dengan clock yang dapat di-inject untuk pengujian deterministik, serta mengembalikan respons `429 Too Many Requests` berformat [Problem Details](../../../05-lampiran/glosarium.md#problem-details) lengkap dengan header `Retry-After`.
4. Mencegah mass assignment dan pemalsuan identitas tenant melalui validasi skema ketat (`z.strictObject`), verifikasi `JwtAuthGuard`, serta isolasi data tingkat database menggunakan PostgreSQL Row-Level Security (`SET LOCAL` per transaksi dan role `NOBYPASSRLS`).
5. Merancang [audit trail](../../../05-lampiran/glosarium.md#audit-trail) bersifat append-only beserta strategi integritas jangka panjangnya, serta menerapkan skenario ilustratif masking PII, ekspor data, dan anonimisasi sesuai prinsip UU Pelindungan Data Pribadi ([UU No. 27 Tahun 2022](https://peraturan.bpk.go.id/Details/229798/uu-no-27-tahun-2022)).

## Konsep

### Masalah yang diselesaikan

Pada tahap awal pengembangan **AntreRapi**, logika keamanan sering kali hanya mengandalkan satu guard di controller. Pendekatan tunggal seperti itu rapuh ketika menghadapi empat skenario kegagalan nyata di SaaS multi-tenant:

1. **Penyalahgunaan widget publik dan serangan sisi browser:** Setiap tenant seperti `salon-melati` menanam widget booking AntreRapi di situs webnya (`https://salonmelati.co.id`). Jika server mengembalikan header `Access-Control-Allow-Origin: *`, situs web berbahaya mana pun yang dibuka oleh browser pelanggan dapat menembak endpoint widget dan membaca responsnya atas nama pengunjung tersebut. Sebaliknya, tim yang terburu-buru sering mengira membatasi `Origin` saja sudah cukup untuk menghentikan bot—padahal `curl` atau skrip otomatis bisa mengirim header `Origin` palsu dengan bebas.
2. **Efek noisy neighbor pada kuota API:** Jika rate limiter hanya menghitung jumlah request per alamat IP global atau per aplikasi secara keseluruhan, lonjakan trafik atau serangan spam pada satu tenant (misalnya `barber-jaya`) akan membuat tenant lain seperti `salon-melati` ikut terkena `429 Too Many Requests`. Di Indonesia, banyak pelanggan juga mengakses internet dari balik IP NAT seluler bersama, sehingga pembatasan berbasis IP saja rentan memblokir pengguna yang sah.
3. **Mass assignment dan kebocoran konteks tenant:** Ketika endpoint menerima `req.body` tanpa penyaringan field yang ketat, penyerang bisa menyelipkan properti tambahan seperti `role: "OWNER"` atau `tenantId: "tenant-lain"`. Selain itu, jika handler mempercayai header `x-tenant-slug` dari client untuk operasi internal yang sudah ber-JWT, pelaku dengan token sah dari satu tenant bisa mencoba memanipulasi atau mencatat aktivitas atas nama tenant lain.
4. **Kegagalan isolasi di lapisan database dan hilangnya jejak forensik:** Aplikasi yang hanya menyaring `WHERE tenant_id = $1` di kode TypeScript tetap berisiko mengalami kebocoran lintas tenant apabila ada satu query baru yang lupa menyertakan klausa `WHERE`, atau bila sesi variabel PostgreSQL pada connection pool terbawa ke request berikutnya. Di sisi lain, jika tabel `audit_entry` mengizinkan `UPDATE` atau `DELETE` oleh role aplikasi, pihak yang berhasil mengeksploitasi bug aplikasi dapat menghapus jejak perubahan harga layanan atau penghapusan data.

### Lapisan pertahanan berlapis (Defense in Depth) & OWASP API Security Top 10

Prinsip *defense in depth* menyatakan bahwa keamanan sistem tidak boleh bergantung pada satu gerbang pertahanan saja. Bila satu lapisan gagal atau terlewati—misalnya seorang developer lupa menambahkan filter `tenant_id` pada sebuah query—lapisan berikutnya di tingkat database tetap menahan dampak kerusakan agar tidak meluas.

```mermaid
flowchart LR
    REQ["Request + Origin + ApiKey"] --> HDR["Security Headers & Origin Allowlist"]
    HDR --> RL["Rate Limiter per Tenant (429 + Retry-After)"]
    RL --> AUTH["JwtAuthGuard (Claims Terverifikasi)"]
    AUTH --> VAL["Zod z.strictObject (Anti Mass Assignment)"]
    VAL --> RLS["Aplikasi + PostgreSQL RLS (app.tenant_id)"]
    RLS --> AUD["Append-Only AuditEntry"]
```

Dalam konteks **OWASP API Security Top 10**, arsitektur berlapis di AntreRapi memitigasi risiko utama berikut:

- **API1:2023 Broken Object Level Authorization (BOLA):** Dicegah dengan memaksa seluruh identitas tenant (`tenantId`) dan aktor (`sub`) berasal dari klaim JWT yang terverifikasi—bukan dari header client—lalu diperkuat oleh PostgreSQL RLS yang memblokir baris milik tenant lain di level engine database.
- **API2:2023 Broken Authentication:** Dicegah dengan `JwtAuthGuard` yang menolak request tanpa prefix `Bearer ` atau dengan token yang kedaluwarsa/tidak valid menggunakan respons `401 Unauthorized` terstruktur.
- **API3:2023 Broken Object Property Level Authorization (termasuk Mass Assignment):** Dicegah dengan menolak properti asing di payload melalui `z.strictObject(...)` serta mengembalikan proyeksi DTO yang hanya memuat field yang memang boleh dilihat atau dimasking.
- **API4:2023 Unrestricted Resource Consumption:** Dicegah dengan `RateLimitGuard` per tenant yang mengembalikan `429 Too Many Requests`, header `X-RateLimit-Remaining`, dan `Retry-After`.

### Security headers HTTP, XSS, CSRF, dan batas nyata CORS allowlist widget

Browser modern menerapkan *Same-Origin Policy* (SOP) yang melarang JavaScript dari satu origin (kombinasi skema, host, dan port) membaca respons HTTP dari origin lain, kecuali server tujuan secara eksplisit mengizinkannya melalui header [CORS](../../../05-lampiran/glosarium.md#cors). Di samping itu, header keamanan HTTP membantu browser mencegah serangan [XSS](../../../05-lampiran/glosarium.md#xss) (*Cross-Site Scripting*), *clickjacking*, dan *MIME sniffing*.

Mengapa kita tidak langsung memasang `Access-Control-Allow-Origin: *` pada endpoint widget AntreRapi? Karena meskipun endpoint ketersediaan slot bersifat publik, setiap tenant memiliki kuota API dan reputasi domain masing-masing. Dengan memeriksa pasangan `x-api-key` dan `origin` terhadap daftar `allowedOrigins`, browser pengunjung akan menolak eksekusi JavaScript dari situs peniru yang mencoba menumpang widget tenant lain.

Perhatikan implementasi `SecurityHeadersMiddleware` pada proyek contoh:

```typescript
// File: src/security-headers.middleware.ts
import { ForbiddenException, HttpStatus, Injectable, type NestMiddleware } from '@nestjs/common';

interface ApiKeyPolicy {
  tenantId: string;
  allowedOrigins: string[];
}

interface HttpRequestLike {
  headers: Record<string, string | string[] | undefined>;
}

interface HttpResponseLike {
  setHeader(name: string, value: string): void;
}

// Catatan keamanan: CORS hanya mengatur kebijakan browser (apakah browser mengizinkan JS membaca response).
// CORS BUKAN autentikasi maupun kontrol akses API: client non-browser (curl/script) bebas mengirim header Origin
// palsu, dan API key widget yang tertanam di HTML/JS browser bersifat publik (bukan secret).
@Injectable()
export class SecurityHeadersMiddleware implements NestMiddleware {
  private readonly widgetKeys = new Map<string, ApiKeyPolicy>([
    [
      'wk_melati_live',
      {
        tenantId: 'salon-melati',
        allowedOrigins: ['https://salonmelati.co.id', 'https://widget.antrerapi.test'],
      },
    ],
  ]);

  use(req: HttpRequestLike, res: HttpResponseLike, next: () => void): void {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', "default-src 'self'");

    const rawKey = req.headers['x-api-key'];
    const apiKey = Array.isArray(rawKey) ? rawKey[0] : rawKey;
    const rawOrigin = req.headers.origin;
    const origin = Array.isArray(rawOrigin) ? rawOrigin[0] : rawOrigin;

    if (apiKey) {
      const policy = this.widgetKeys.get(apiKey);
      if (!policy || !origin || !policy.allowedOrigins.includes(origin)) {
        throw new ForbiddenException({
          type: 'https://antrerapi.test/errors/origin-not-allowed',
          title: 'Forbidden',
          status: HttpStatus.FORBIDDEN,
          detail: 'Origin browser tidak terdaftar pada allowedOrigins CORS widget.',
        });
      }
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }

    next();
  }
}
```

Ada beberapa detail teknis penting pada middleware di atas:

1. **Header `Vary: Origin` wajib disertakan:** Ketika server mengembalikan `Access-Control-Allow-Origin` secara dinamis sesuai origin yang diizinkan (bukan `*`), CDN atau reverse proxy yang melakukan cache harus membedakan cache berdasarkan header `Origin`. Tanpa `Vary: Origin`, respons yang di-cache untuk `https://salonmelati.co.id` bisa terkirim ke request dari origin lain.
2. **Makna masing-masing header keamanan:** `X-Content-Type-Options: nosniff` mencegah browser menebak tipe MIME yang bisa mengubah file teks menjadi eksekusi skrip; `X-Frame-Options: DENY` mencegah halaman dibungkus dalam `<iframe>` (*clickjacking*); `Referrer-Policy: no-referrer` mencegah URL sensitif (misalnya token pada tautan pelanggan) bocor lewat header `Referer`; dan `Content-Security-Policy: default-src 'self'` membatasi sumber skrip yang boleh dijalankan oleh browser.
3. **Batas nyata CORS dan kaitan dengan [CSRF](../../../05-lampiran/glosarium.md#csrf):** CORS **bukan** autentikasi maupun pencegah penyalahgunaan API. Client non-browser seperti `curl`, Postman, atau bot Python dapat memalsukan header `Origin` sesuka hati, dan `wk_melati_live` yang tertanam di HTML/JS browser bersifat publik—bukan secret. Oleh karena itu, proteksi kuota dan anti-abuse tetap harus ditegakkan oleh rate limiter per tenant, kuota plan, dan mekanisme anti-bot bila diperlukan. Sementara itu, untuk endpoint internal yang memakai `Authorization: Bearer <token>`, risiko CSRF berbasis cookie otomatis tidak berlaku karena browser tidak mengirim header `Authorization` secara otomatis seperti halnya cookie sesi; namun jika aplikasi Anda juga memakai cookie (`HttpOnly`), Anda tetap wajib memasang atribut `SameSite=Lax`/`Strict` dan token CSRF.

### Rate limiting per tenant dengan clock injectable dan Problem Details

Mengapa kita membuat `RateLimiterService` memisahkan counter berdasarkan `tenantKey` alih-alih satu counter global? Dalam model SaaS multi-tenant, trafik tiap tenant bersifat independen. Jika `barber-jaya` menerima ratusan request dari skrip booking otomatis, kita hanya ingin membatasi `barber-jaya`, sementara pelanggan `salon-melati` harus tetap bisa melihat slot yang tersedia tanpa gangguan.

Di `antrerapi-security`, kita memakai implementasi *fixed-window counter* in-memory berbasis `Map` agar suite test offline berjalan cepat tanpa ketergantungan Redis eksternal, sekaligus menyuntikkan token `SECURITY_CLOCK` agar waktu jendela dapat dikendalikan secara deterministik di dalam test:

```typescript
// File: src/rate-limiter.service.ts
import { Inject, Injectable } from '@nestjs/common';

export const SECURITY_CLOCK = Symbol('SECURITY_CLOCK');

interface WindowCounter {
  count: number;
  resetAtMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

@Injectable()
export class RateLimiterService {
  private readonly windows = new Map<string, WindowCounter>();

  constructor(@Inject(SECURITY_CLOCK) private readonly clock: () => Date) {}

  consume(tenantKey: string, limit: number, windowMs: number): RateLimitResult {
    const now = this.clock().getTime();
    const existing = this.windows.get(tenantKey);

    if (!existing || now >= existing.resetAtMs) {
      const resetAtMs = now + windowMs;
      this.windows.set(tenantKey, { count: 1, resetAtMs });
      return {
        allowed: true,
        remaining: Math.max(0, limit - 1),
        retryAfterSeconds: 0,
      };
    }

    if (existing.count >= limit) {
      const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAtMs - now) / 1000));
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds,
      };
    }

    existing.count += 1;
    return {
      allowed: true,
      remaining: Math.max(0, limit - existing.count),
      retryAfterSeconds: 0,
    };
  }
}
```

Selanjutnya, `RateLimitGuard` memanggil layanan ini, menulis header `X-RateLimit-Remaining` di setiap respons, dan ketika kuota terlampaui ia menambahkan header `Retry-After` serta melempar `HttpException` dengan status `429` berformat RFC 9457 ([Problem Details](../../../05-lampiran/glosarium.md#problem-details)):

```typescript
// File: src/rate-limit.guard.ts
import {
  type CanActivate,
  type ExecutionContext,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
} from '@nestjs/common';
import { RateLimiterService } from './rate-limiter.service.js';

interface HttpReq {
  headers: Record<string, string | string[] | undefined>;
}

interface HttpRes {
  setHeader(name: string, value: string): void;
}

@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(@Inject(RateLimiterService) private readonly limiter: RateLimiterService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<HttpReq>();
    const res = context.switchToHttp().getResponse<HttpRes>();

    const rawTenant = req.headers['x-tenant-slug'] ?? req.headers['x-tenant'] ?? 'anonymous';
    const tenantKey = Array.isArray(rawTenant) ? rawTenant[0] : rawTenant;

    const result = this.limiter.consume(tenantKey, 3, 60_000);
    res.setHeader('X-RateLimit-Remaining', String(result.remaining));

    if (!result.allowed) {
      res.setHeader('Retry-After', String(result.retryAfterSeconds));
      throw new HttpException(
        {
          type: 'https://antrerapi.test/errors/rate-limit-exceeded',
          title: 'Too Many Requests',
          status: HttpStatus.TOO_MANY_REQUESTS,
          detail: `Batas request untuk tenant ${tenantKey} terlampaui.`,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    return true;
  }
}
```

**Trade-off algoritma dan penyimpanan rate limit:**
- *Fixed-window counter* seperti di atas sangat hemat memori (satu entri per kunci per jendela), tetapi memiliki kelemahan di perbatasan jendela (*boundary burst*): jika batasnya 60 request per menit, client dapat mengirim 60 request pada detik ke-59 dan 60 request lagi pada detik ke-61. Untuk trafik yang lebih halus, *sliding window log/counter* atau *token bucket* menghindari lonjakan ganda di perbatasan waktu.
- Penyimpanan `Map` in-memory di dalam Node.js hanya berlaku lokal untuk satu instance proses dan akan hilang saat restart. Jika AntreRapi berjalan di beberapa container atau pod sekaligus (misalnya Cloud Run atau Kubernetes), setiap instance akan punya kuota sendiri-sendiri. Karena itu, di production Anda wajib menggantinya dengan storage terpusat seperti Redis melalui `@nestjs/throttler` dan `@nest-lab/throttler-storage-redis`.

### Validasi ketat anti mass assignment dengan Zod

*Mass assignment* terjadi ketika payload request dari client langsung diteruskan ke model domain atau query ORM (`prisma.service.update({ data: req.body })`). Jika seorang admin atau pengguna yang terautentikasi mengirim `{ "priceIdr": 85000, "role": "OWNER", "tenantId": "tenant-lain" }`, skema validasi standar seperti `z.object(...)` pada Zod secara default akan *menghapus diam-diam* field asing (*strip*) tanpa memberi tahu client, atau lebih buruk lagi jika tanpa validasi, field asing itu langsung menimpa kolom database.

Di endpoint yang sensitif terhadap kepatuhan dan keamanan, penolakan eksplisit sering kali lebih baik daripada diam-diam membuang field asing. Dengan `z.strictObject(...)`, keberadaan properti apa pun di luar skema yang diizinkan langsung menghasilkan kegagalan validasi (`400 Bad Request`), sehingga upaya manipulasi field dapat terdeteksi di log maupun monitoring API.

Perhatikan juga sumber `tenantId` dan `actorId` pada `SecurityController`:

```typescript
// File: src/security.controller.ts
import { BadRequestException, Body, Controller, Get, HttpStatus, Inject, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { AuditTrailService } from './audit-trail.service.js';
import { JwtAuthGuard, type TenantAuthenticatedRequest } from './jwt-auth.guard.js';
import { PrivacyService } from './privacy.service.js';
import { RateLimitGuard } from './rate-limit.guard.js';

const UpdateServicePriceSchema = z.strictObject({
  priceIdr: z.number().int().positive(),
});

@Controller('v1')
export class SecurityController {
  private currentPriceIdr = 75000;

  constructor(
    @Inject(AuditTrailService) private readonly audit: AuditTrailService,
    @Inject(PrivacyService) private readonly privacy: PrivacyService,
  ) {}

  // Endpoint widget publik: dilindungi rate limiter per tenant, bukan autentikasi pengguna.
  @UseGuards(RateLimitGuard)
  @Get('widget/availability')
  widgetAvailability() {
    return { ok: true, slots: ['10:00', '11:00'] };
  }

  // Endpoint internal tenant: wajib JWT terverifikasi (tenantId & actorId berasal dari claims, bukan header client).
  @UseGuards(JwtAuthGuard)
  @Patch('services/potong-cuci')
  updateServicePrice(@Body() body: unknown, @Req() req: TenantAuthenticatedRequest) {
    const parsed = UpdateServicePriceSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        type: 'https://antrerapi.test/errors/validation-failed',
        title: 'Bad Request',
        status: HttpStatus.BAD_REQUEST,
        detail: 'Payload ditolak karena mengandung field terlarang atau tidak valid.',
      });
    }

    const user = req.user!;
    const beforePrice = this.currentPriceIdr;
    this.currentPriceIdr = parsed.data.priceIdr;

    const entry = this.audit.append({
      tenantId: user.tenantId,
      actorId: user.sub,
      action: 'SERVICE_PRICE_UPDATED',
      before: { priceIdr: beforePrice },
      after: { priceIdr: this.currentPriceIdr },
    });

    return { priceIdr: this.currentPriceIdr, auditId: entry.id };
  }
  // ... endpoint audit-entries, privacy export, dan anonymize
}
```

Perhatikan bagaimana `JwtAuthGuard` mengekstrak `sub`, `tenantId`, dan `role` dari JWT yang sudah diverifikasi tanda tangannya oleh `JwtService.verifyAsync`, lalu menempelkannya ke `req.user`:

```typescript
// File: src/jwt-auth.guard.ts
import {
  CanActivate,
  ExecutionContext,
  HttpStatus,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

export interface AuthenticatedTenantUser {
  sub: string;
  tenantId: string;
  role: string;
}

export interface TenantAuthenticatedRequest {
  headers: Record<string, string | string[] | undefined>;
  user?: AuthenticatedTenantUser;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(@Inject(JwtService) private readonly jwtService: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<TenantAuthenticatedRequest>();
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
      const payload = await this.jwtService.verifyAsync<AuthenticatedTenantUser>(token);
      req.user = {
        sub: payload.sub,
        tenantId: payload.tenantId,
        role: payload.role,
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
```

Jika seorang user dari `salon-melati` mengirim `PATCH /v1/services/potong-cuci` sambil menyisipkan header `x-tenant-slug: barber-jaya`, `SecurityController` mengabaikan header tersebut dan tetap mencatat `tenantId: "salon-melati"` dari `req.user.tenantId`. Prinsip dasarnya: header `x-tenant-slug` hanya dipakai untuk mengidentifikasi tenant pada endpoint publik atau pra-autentikasi (seperti widget atau routing subdomain), bukan sebagai sumber kebenaran otorisasi pada operasi internal yang sudah ber-JWT.

### Isolasi database dengan PostgreSQL Row-Level Security (RLS) dan SET LOCAL

Mengapa filter `WHERE tenant_id = $1` di aplikasi saja tidak cukup untuk sistem multi-tenant? Karena manusia dan tim bisa berbuat salah. Cukup satu query laporan baru, satu raw SQL, atau satu endpoint admin yang lupa menambahkan filter `tenant_id`, seluruh data booking milik semua salon langsung terbuka. PostgreSQL **Row-Level Security (RLS)** memindahkan pagar isolasi tersebut ke dalam engine database sendiri.

Agar RLS benar-benar bekerja dan tidak diam-diam dilewati, ada tiga syarat wajib di skema PostgreSQL (`sql/rls-setup.sql`):

```sql
-- File: sql/rls-setup.sql
-- Setup skema & role PostgreSQL RLS untuk lab Modul 28 (AntreRapi).
-- Role aplikasi non-owner & NOBYPASSRLS agar policy RLS selalu ditegakkan.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'antrerapi_app') THEN
    CREATE ROLE antrerapi_app LOGIN PASSWORD 'antrerapi_app_dev' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS booking (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  status TEXT NOT NULL
);

ALTER TABLE booking ENABLE ROW LEVEL SECURITY;
ALTER TABLE booking FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS booking_tenant_isolation ON booking;
CREATE POLICY booking_tenant_isolation ON booking
  USING (tenant_id = current_setting('app.tenant_id', true))
  WITH CHECK (tenant_id = current_setting('app.tenant_id', true));

CREATE TABLE IF NOT EXISTS audit_entry (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  action TEXT NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

GRANT USAGE ON SCHEMA public TO antrerapi_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON booking TO antrerapi_app;
-- Audit trail bersifat append-only: role aplikasi hanya boleh INSERT dan SELECT.
REVOKE ALL ON audit_entry FROM antrerapi_app;
GRANT SELECT, INSERT ON audit_entry TO antrerapi_app;
```

Mari kita bedah mengapa setiap baris SQL di atas krusial:

1. **Role non-owner & `NOBYPASSRLS`:** Di PostgreSQL, superuser dan role dengan atribut `BYPASSRLS` selalu melewati semua policy RLS. Bahkan pemilik tabel (*table owner*) secara default juga melewati RLS kecuali Anda menambahkan `ALTER TABLE ... FORCE ROW LEVEL SECURITY`. Dengan membuat role terpisah `antrerapi_app` (`NOSUPERUSER ... NOBYPASSRLS`) yang bukan pemilik tabel, aplikasi tidak punya jalan pintas untuk melewati policy.
2. **`current_setting('app.tenant_id', true)`:** Argumen kedua `true` (*missing_ok*) membuat PostgreSQL mengembalikan `NULL` (bukan error) jika variabel sesi `app.tenant_id` belum di-set. Karena perbandingan `tenant_id = NULL` menghasilkan `UNKNOWN` (dianggap salah oleh policy), query tanpa konteks tenant akan mengembalikan **0 baris**, bukan seluruh isi tabel! Ini disebut prinsip *fail-closed*.
3. **Klausa `USING` dan `WITH CHECK`:** `USING` menyaring baris yang boleh dibaca (`SELECT`), diubah (`UPDATE`), atau dihapus (`DELETE`), sedangkan `WITH CHECK` memastikan baris baru yang dimasukkan (`INSERT`) atau hasil perubahan (`UPDATE`) memiliki `tenant_id` yang cocok dengan konteks tenant saat itu.

Lalu bagaimana cara mengirim `app.tenant_id` dari NestJS saat memakai **connection pool** (`pg.Pool`)? Inilah titik yang paling sering memicu bug kebocoran data lintas tenant: jika Anda menjalankan `SET app.tenant_id = 'salon-melati'` di luar transaksi, nilai tersebut menempel pada koneksi TCP sampai koneksi ditutup. Saat koneksi itu dikembalikan ke `pg.Pool` dan dipakai ulang untuk request tenant berikutnya yang kebetulan lupa men-set konteks, tenant kedua akan membaca data `salon-melati`.

Solusinya adalah `SELECT set_config('app.tenant_id', $1, true)` (parameter ketiga `true` setara dengan `SET LOCAL`) di dalam blok `BEGIN ... COMMIT`:

```typescript
// File: src/pg-rls.repository.ts
import type { Pool } from 'pg';

export interface RlsBookingRow {
  id: string;
  tenant_id: string;
  customer_name: string;
  status: string;
}

export class PgRlsRepository {
  constructor(private readonly pool: Pool) {}

  async listBookingsForTenant(tenantId: string): Promise<RlsBookingRow[]> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      // SET LOCAL (is_local = true) memastikan konteks tenant otomatis hilang saat COMMIT/ROLLBACK
      // sehingga koneksi di pool aman dipakai ulang oleh tenant lain.
      await client.query("SELECT set_config('app.tenant_id', $1, true)", [tenantId]);
      const result = await client.query<RlsBookingRow>(
        'SELECT id, tenant_id, customer_name, status FROM booking ORDER BY id',
      );
      await client.query('COMMIT');
      return result.rows;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }
  // ...
}
```

Begitu `COMMIT` atau `ROLLBACK` dieksekusi, PostgreSQL otomatis mereset `app.tenant_id` ke kosong sebelum `client.release()` mengembalikan koneksi ke pool. Pada `test/postgres-rls.integration.spec.ts`, hal ini diuji secara ketat dengan `max: 1` pada `pg.Pool`—memaksa kedua tenant memakai satu koneksi fisik yang persis sama secara bergantian, lalu memverifikasi bahwa query tanpa konteks mengembalikan `[]`.

### Audit trail append-only, integritas rantai hash, dan skenario ilustratif UU PDP

Ketika terjadi insiden atau sengketa bisnis—misalnya pemilik salon mempertanyakan siapa yang mengubah harga layanan "Potong Cuci" dari Rp75.000 menjadi Rp90.000—log aplikasi biasa (`console.log` / stdout) sering kali tidak cukup terstruktur atau sudah ter-rotasi. Anda memerlukan **audit trail** yang mencatat *siapa* (`actorId`), *untuk tenant mana* (`tenantId`), *aksi apa* (`action`), *kapan* (`occurredAt`), serta *nilai sebelum dan sesudah* (`before` dan `after`).

Pada versi offline di `AuditTrailService`, sifat tidak dapat diubah (*immutable*) diilustrasikan dengan `Object.freeze(...)` pada setiap entri beserta objek `before` dan `after`-nya:

```typescript
// File: src/audit-trail.service.ts
import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';

export interface AuditEntry {
  readonly id: string;
  readonly tenantId: string;
  readonly actorId: string;
  readonly action: string;
  readonly before: Record<string, unknown>;
  readonly after: Record<string, unknown>;
  readonly occurredAt: string;
}

@Injectable()
export class AuditTrailService {
  private readonly entries: AuditEntry[] = [];

  append(input: Omit<AuditEntry, 'id' | 'occurredAt'>): AuditEntry {
    const entry: AuditEntry = Object.freeze({
      id: randomUUID(),
      tenantId: input.tenantId,
      actorId: input.actorId,
      action: input.action,
      before: Object.freeze({ ...input.before }),
      after: Object.freeze({ ...input.after }),
      occurredAt: new Date().toISOString(),
    });
    this.entries.push(entry);
    return entry;
  }

  listByTenant(tenantId: string): readonly AuditEntry[] {
    return Object.freeze(this.entries.filter((e) => e.tenantId === tenantId));
  }
}
```

Di PostgreSQL (`sql/rls-setup.sql`), sifat append-only ditegakkan melalui hak akses database: `REVOKE ALL ON audit_entry FROM antrerapi_app;` diikuti `GRANT SELECT, INSERT ON audit_entry TO antrerapi_app;`. Jika ada kode aplikasi yang mencoba menjalankan `UPDATE` atau `DELETE`, PostgreSQL langsung menolaknya dengan SQLSTATE `42501` (*insufficient_privilege*).

**Catatan penting tentang batas jaminan append-only dan rantai hash:**
Hak akses `REVOKE UPDATE, DELETE` melindungi tabel dari bug aplikasi atau SQL injection lewat role aplikasi. Namun bila sebuah sistem memakai rantai hash (*hash chain*) di dalam database yang sama untuk mendeteksi manipulasi, perlu diingat bahwa rantai hash di database saja **tidak kebal** terhadap penyerang yang memegang hak DBA/superuser atau akses ke backup: penyerang bisa menulis ulang seluruh rantai hash (*full-chain rewrite*) atau memotong baris-baris terakhir (*tail truncation*) sehingga verifikasi internal tetap terlihat konsisten. Untuk kebutuhan forensik atau kepatuhan tingkat tinggi, padukan tabel append-only dengan **external signed checkpoint anchor** (mengirim root hash/checkpoint berkala yang ditandatangani ke sistem eksternal terpisah) atau penyimpanan **WORM** (*Write-Once-Read-Many*, seperti object storage dengan Object Lock).

Selanjutnya, terkait pelindungan data pribadi (**UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi / UU PDP**), sistem perlu menerapkan prinsip minimalisasi data, hak akses salinan data subjek, dan mekanisme penghapusan/anonimisasi. Pada `PrivacyService`, Anda melihat contoh ilustratif untuk masking email/nomor telepon, ekspor data pelanggan, dan anonimisasi PII:

```typescript
// File: src/privacy.service.ts
import { Injectable } from '@nestjs/common';

export interface CustomerRecord {
  id: string;
  tenantId: string;
  name: string;
  email: string;
  phone: string;
  anonymized: boolean;
}

@Injectable()
export class PrivacyService {
  private readonly customers = new Map<string, CustomerRecord>([
    [
      'cust-1',
      {
        id: 'cust-1',
        tenantId: 'salon-melati',
        name: 'Siti Aminah',
        email: 'siti.aminah@contoh.test',
        phone: '081234567890',
        anonymized: false,
      },
    ],
  ]);

  maskEmail(email: string): string {
    const [local, domain] = email.split('@');
    if (!local || !domain) return '***';
    return `${local.slice(0, 2)}***@${domain}`;
  }

  maskPhone(phone: string): string {
    if (phone.length < 4) return '****';
    return `${phone.slice(0, 4)}****${phone.slice(-2)}`;
  }

  exportCustomer(customerId: string): CustomerRecord | undefined {
    const rec = this.customers.get(customerId);
    return rec ? { ...rec } : undefined;
  }

  anonymizeCustomer(customerId: string): CustomerRecord | undefined {
    const rec = this.customers.get(customerId);
    if (!rec) return undefined;
    rec.name = 'Pelanggan Terhapus';
    rec.email = `deleted-${rec.id}@anonim.antrerapi.test`;
    rec.phone = '0000000000';
    rec.anonymized = true;
    return { ...rec };
  }
}
```

Mengapa pada contoh di atas kita memilih menganonimkan kolom PII pelanggan alih-alih menjalankan `DELETE FROM customer`? Karena pada aplikasi reservasi seperti AntreRapi, baris `Booking` dan pembayaran terhubung ke data pelanggan untuk keperluan laporan omzet harian, komisi staf, dan pembukuan pajak tenant. Menghapus baris secara fisik akan merusak integritas foreign key atau mengacaukan total laporan historis.

Namun perlu ditegaskan bahwa contoh `PrivacyService` di atas adalah **skenario ilustratif** untuk mempraktikkan mekanisme teknis—bukan keputusan kepatuhan hukum universal. Dalam implementasi production UU PDP, keputusan antara penghapusan penuh, retensi terbatas, atau anonimisasi harus melalui kajian hukum mengenai dasar pemrosesan data, kewajiban retensi pajak/akuntansi, penghapusan data terkait di log/backup/search index, serta evaluasi risiko identifikasi ulang (misalnya, sekadar mengganti nilai dengan hash atau pseudonimisasi **tidak** otomatis menjadikan data berstatus anonim jika individu masih dapat diidentifikasi kembali lewat kombinasi data lain).

## Praktik

Pada bagian ini kita akan menelusuri proyek `kode/antrerapi-security` langkah demi langkah, memahami bagaimana seluruh modul dirangkai di `AppModule`, lalu menjalankan verifikasi otomatis baik untuk mode offline (mock in-memory) maupun mode integrasi PostgreSQL RLS nyata.

### Langkah 1 · Menyiapkan proyek dan memahami struktur berkas

Masuklah ke direktori `kode/antrerapi-security` dan periksa konfigurasi paketnya. Proyek ini memakai NestJS 12, TypeScript dengan ESM (`"type": "module"`), Zod v4 (`z.strictObject`), `@nestjs/jwt`, `pg`, dan Vitest + Supertest untuk pengujian HTTP.

Berikut berkas `package.json` proyek (berlokasi di `kode/antrerapi-security/package.json`):

```json
{
  "name": "antrerapi-security",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "packageManager": "pnpm@10.15.0",
  "scripts": {
    "build": "tsc -p tsconfig.build.json",
    "typecheck": "tsc --noEmit",
    "test": "vitest run test/security.spec.ts",
    "test:rls": "vitest run test/postgres-rls.integration.spec.ts"
  },
  "dependencies": {
    "@nestjs/common": "12.6.3",
    "@nestjs/core": "12.6.3",
    "@nestjs/jwt": "12.0.5",
    "@nestjs/platform-express": "12.6.3",
    "helmet": "9.0.0",
    "pg": "8.23.1",
    "reflect-metadata": "0.2.2",
    "rxjs": "7.8.2",
    "zod": "4.6.7"
  }
}
```

Perhatikan pemisahan dua skrip test:
- `pnpm test` menjalankan `test/security.spec.ts` secara offline penuh (menggunakan mock in-memory untuk `RateLimiterService`, `AuditTrailService`, dan `PrivacyService`).
- `pnpm run test:rls` menjalankan `test/postgres-rls.integration.spec.ts` yang terhubung ke PostgreSQL nyata ketika variabel lingkungan `DATABASE_URL` tersedia.

### Langkah 2 · Merangkai modul, JWT, clock, dan middleware global

Buka `src/app.module.ts`. Di sini kita mendaftarkan `JwtModule.register(...)` dengan secret dari `process.env.JWT_SECRET` (fallback hanya untuk development lokal), menyuntikkan provider `SECURITY_CLOCK` agar `RateLimiterService` dapat di-override di test, serta menerapkan `SecurityHeadersMiddleware` ke seluruh route (`forRoutes('*')`).

```typescript
// File: src/app.module.ts
import { type MiddlewareConsumer, Module, type NestModule } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuditTrailService } from './audit-trail.service.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { PrivacyService } from './privacy.service.js';
import { RateLimitGuard } from './rate-limit.guard.js';
import { RateLimiterService, SECURITY_CLOCK } from './rate-limiter.service.js';
import { SecurityController } from './security.controller.js';
import { SecurityHeadersMiddleware } from './security-headers.middleware.js';

@Module({
  imports: [
    JwtModule.register({
      secret: process.env.JWT_SECRET ?? 'dev-only-antrerapi-security-secret-32b!',
      signOptions: { expiresIn: '15m' },
    }),
  ],
  controllers: [SecurityController],
  providers: [
    JwtAuthGuard,
    RateLimiterService,
    RateLimitGuard,
    AuditTrailService,
    PrivacyService,
    {
      provide: SECURITY_CLOCK,
      useValue: () => new Date(),
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(SecurityHeadersMiddleware).forRoutes('*');
  }
}
```

### Langkah 3 · Memeriksa alur uji HTTP offline (`test/security.spec.ts`)

Di dalam `test/security.spec.ts`, `AppModule` di-compile melalui `Test.createTestingModule` dengan `SECURITY_CLOCK` di-override ke waktu tetap `2026-12-01T10:00:00.000Z`. Keempat skenario uji berikut memverifikasi seluruh lapisan pertahanan:

1. Header keamanan HTTP (`X-Content-Type-Options: nosniff`) terpasang, origin `https://salonmelati.co.id` untuk `wk_melati_live` mendapat status `200` + `Access-Control-Allow-Origin`, sedangkan `https://evil-site.example` ditolak `403`.
2. Tenant `barber-jaya` diizinkan 3 request berturut-turut, dan request ke-4 menerima `429` dengan header `Retry-After` > 0 dan body RFC 9457 (`status: 429`).
3. Endpoint `PATCH /v1/services/potong-cuci` menolak request tanpa JWT (`401`), menolak payload dengan field asing `role: "OWNER"` (`400`), serta mengabaikan header `x-tenant-slug: barber-jaya` palsu karena `AuditEntry` selalu mencatat `tenantId` milik `melatiToken` (`salon-melati`).
4. Endpoint ekspor dan anonimisasi PII mengembalikan `maskedEmail` (`si***@contoh.test`), `maskedPhone` (`0812****90`), dan memperbarui status `anonymized: true` pada `PrivacyService`.

### Langkah 4 · Menyiapkan lab PostgreSQL RLS nyata (opsional, butuh Docker/PostgreSQL)

Untuk membuktikan bahwa isolasi database dan kebijakan append-only tidak hanya bekerja di memori, `test/postgres-rls.integration.spec.ts` menggunakan `describe.runIf(Boolean(databaseUrl))`. Saat `DATABASE_URL` diisi:

1. `beforeAll` membaca `sql/rls-setup.sql` menggunakan koneksi admin, membuat role `antrerapi_app` (`NOBYPASSRLS`), mengaktifkan `ENABLE` + `FORCE ROW LEVEL SECURITY` pada tabel `booking`, dan mencabut hak `UPDATE`/`DELETE` pada tabel `audit_entry`.
2. Pool aplikasi (`appPool`) dibuat dengan kredensial `antrerapi_app` dan `max: 1` untuk membuktikan satu koneksi tunggal yang dipakai bergantian antara `salon-melati` dan `barber-jaya` tetap terisolasi berkat `SELECT set_config('app.tenant_id', $1, true)`.
3. Query langsung `UPDATE audit_entry ...` maupun `DELETE FROM audit_entry ...` melalui `appPool` diverifikasi melempar error PostgreSQL berkode `42501`.

### Menjalankan dan menguji

Jalankan perintah berikut di PowerShell dari root repository atau langsung di dalam folder proyek `kode\antrerapi-security`:

```powershell
cd 03-nestjs\bagian-3-production-ready\28-security-hardening-dan-kepatuhan\kode\antrerapi-security
pnpm install
pnpm run build
pnpm run typecheck
pnpm test
```

Hasil yang diharapkan saat seluruh build, typecheck, dan test offline lulus:

```text
> antrerapi-security@0.1.0 build ...\kode\antrerapi-security
> tsc -p tsconfig.build.json

> antrerapi-security@0.1.0 typecheck ...\kode\antrerapi-security
> tsc --noEmit

> antrerapi-security@0.1.0 test ...\kode\antrerapi-security
> vitest run test/security.spec.ts

 RUN  v5.1.2 .../kode/antrerapi-security

 ✓ test/security.spec.ts (4 tests) 778ms

 Test Files  1 passed (1)
      Tests  4 passed (4)
```

Jika Anda sudah menyalakan service PostgreSQL lokal (misalnya lewat `infra/docker-compose.yml` dengan profile `postgres`), Anda juga dapat menjalankan lab integrasi RLS nyata:

```powershell
$env:DATABASE_URL="postgres://postgres:postgres@localhost:5432/belajar"
pnpm run test:rls
```

## Konvensi & best practice production

1. **Gunakan `helmet()` dan pembatasan ukuran body di `main.ts`:** Di luar middleware kustom untuk CORS widget, pasang `helmet()` untuk mengelola header keamanan HTTP secara lengkap dan atur batas ukuran payload JSON (misalnya `100kb` untuk API reguler) guna mencegah serangan *denial of service* melalui payload raksasa.
2. **Simpan rate limit di Redis untuk arsitektur multi-instance:** Jangan mengandalkan `Map` in-memory di production. Gunakan `@nestjs/throttler` bersama adapter Redis (`@nest-lab/throttler-storage-redis`) agar seluruh pod atau container berbagi counter yang sama secara atomik.
3. **Pisahkan role migrasi dari role runtime database:** Jalankan migrasi skema (DDL) dengan role pemilik tabel di pipeline CI/CD, sedangkan aplikasi NestJS yang berjalan di runtime wajib memakai role non-owner dengan `NOBYPASSRLS` dan izin minimal (*least privilege*).
4. **Lindungi secret dan bersihkan log dari data sensitif:** Jangan pernah mencatat header `Authorization`, `x-api-key`, password, atau token refresh ke dalam log aplikasi maupun respons error RFC 9457.
5. **Validasi input di batas terluar dengan skema ketat:** Gunakan `z.strictObject(...)` pada DTO yang menerima mutasi data bisnis atau konfigurasi sensitif agar properti tak terduga langsung ditolak sejak di layer validasi.

> [!IMPORTANT]
> **Di production:** Pasang `helmet()` di `main.ts`, gunakan `@nestjs/throttler` dengan storage Redis (`@nest-lab/throttler-storage-redis`), dan muat seluruh secret (JWT secret, kunci enkripsi kredensial gateway) melalui Secret Manager atau environment variable terenkripsi—jangan pernah menulis secret di repository maupun menaruh fallback secret hardcoded di kode production.

## Kesalahan umum (anti-pattern)

### 1. Mengandalkan CORS sebagai autentikasi API

Banyak developer mengira bahwa karena `allowedOrigins` sudah memblokir domain asing di `SecurityHeadersMiddleware`, endpoint widget sudah aman dari penyalahgunaan skrip otomatis.

```typescript
// Pseudo-code, tidak untuk dijalankan (salah)
// Mengandalkan origin saja tanpa rate limit untuk melindungi endpoint publik
@Get('widget/availability')
widgetAvailability(@Headers('origin') origin: string) {
  if (origin !== 'https://salonmelati.co.id') {
    throw new ForbiddenException();
  }
  return { slots: ['10:00', '11:00'] };
}
```

Akibatnya: Penyerang yang memakai `curl` atau skrip Node.js tetap bisa mengirim header `Origin: https://salonmelati.co.id` secara manual dan membanjiri endpoint tanpa batas karena tidak ada browser yang menegakkan *Same-Origin Policy*.

```typescript
// File: src/security.controller.ts (benar)
  // Endpoint widget publik: dilindungi rate limiter per tenant, bukan autentikasi pengguna.
  @UseGuards(RateLimitGuard)
  @Get('widget/availability')
  widgetAvailability() {
    return { ok: true, slots: ['10:00', '11:00'] };
  }
```

### 2. Meneruskan `req.body` mentah atau memakai skema longgar (*mass assignment*)

Menyalin objek request langsung ke layer penyimpanan membuka peluang bagi client untuk menyuntikkan field internal seperti `role`, `isAdmin`, atau `tenantId`.

```typescript
// Pseudo-code, tidak untuk dijalankan (salah)
@Patch('services/potong-cuci')
async updateService(@Body() body: Record<string, unknown>) {
  // Jika body berisi { priceIdr: 1000, tenantId: 'tenant-lain' }, field asing ikut terproses
  return this.repo.update(body);
}
```

Akibatnya: Pengguna yang sah dapat memodifikasi atribut hak akses atau memanipulasi data milik tenant lain jika query tidak mengunci field yang diizinkan secara eksplisit.

```typescript
// File: src/security.controller.ts (benar)
const UpdateServicePriceSchema = z.strictObject({
  priceIdr: z.number().int().positive(),
});

// ... di dalam controller:
    const parsed = UpdateServicePriceSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        type: 'https://antrerapi.test/errors/validation-failed',
        title: 'Bad Request',
        status: HttpStatus.BAD_REQUEST,
        detail: 'Payload ditolak karena mengandung field terlarang atau tidak valid.',
      });
    }
```

> [!WARNING]
> **Jebakan:** Menggunakan `z.object(...)` tanpa `.strict()` atau `z.strictObject(...)` akan membuang field tak dikenal secara diam-diam. Pada endpoint sensitif, lebih aman menolak request yang membawa properti terlarang dengan `400 Bad Request` agar percobaan manipulasi langsung terlihat saat pengujian maupun di monitoring.

### 3. Mengatur `app.tenant_id` di luar transaksi (`SET` sesi) pada connection pool

Saat memakai `pg.Pool`, koneksi PostgreSQL dipakai ulang oleh banyak request dari tenant yang berbeda secara bergantian.

```typescript
// Pseudo-code, tidak untuk dijalankan (salah)
async listBookings(tenantId: string) {
  // SET tanpa LOCAL bertahan selama koneksi TCP hidup di dalam pool!
  await this.pool.query("SELECT set_config('app.tenant_id', $1, false)", [tenantId]);
  const res = await this.pool.query('SELECT * FROM booking');
  return res.rows;
}
```

Akibatnya: Jika query berikutnya pada koneksi pool yang sama lupa men-set `app.tenant_id`, atau dijalankan sebelum `set_config` baru selesai, tenant berikutnya berisiko membaca atau menulis baris milik tenant sebelumnya.

```typescript
// File: src/pg-rls.repository.ts (benar)
  async listBookingsForTenant(tenantId: string): Promise<RlsBookingRow[]> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      // SET LOCAL (is_local = true) memastikan konteks tenant otomatis hilang saat COMMIT/ROLLBACK
      // sehingga koneksi di pool aman dipakai ulang oleh tenant lain.
      await client.query("SELECT set_config('app.tenant_id', $1, true)", [tenantId]);
      const result = await client.query<RlsBookingRow>(
        'SELECT id, tenant_id, customer_name, status FROM booking ORDER BY id',
      );
      await client.query('COMMIT');
      return result.rows;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }
```

### 4. Membiarkan tabel audit bisa di-`UPDATE` atau menghapus baris `Booking` secara fisik

Memberikan hak `ALL PRIVILEGES` kepada role aplikasi pada tabel `audit_entry` membuat jejak audit tidak lebih kuat daripada tabel biasa. Demikian pula, langsung menjalankan `DELETE` pada baris pelanggan ketika ada permintaan penghapusan data akan memutus relasi transaksi historis.

```sql
-- Pseudo-code, tidak untuk dijalankan (salah)
GRANT SELECT, INSERT, UPDATE, DELETE ON audit_entry TO antrerapi_app;
```

Akibatnya: Bug di aplikasi atau celah SQL injection memungkinkan penyerang menghapus atau memalsukan catatan audit (`UPDATE audit_entry SET action = 'FORGED'`).

```sql
-- File: sql/rls-setup.sql (benar)
-- Audit trail bersifat append-only: role aplikasi hanya boleh INSERT dan SELECT.
REVOKE ALL ON audit_entry FROM antrerapi_app;
GRANT SELECT, INSERT ON audit_entry TO antrerapi_app;
```

## Di dunia nyata

Pada operasional **AntreRapi (PT Antre Rapi Nusantara)**, tim engineering menghadapi kasus nyata ketika sebuah situs aggregator tidak resmi menyalin cuplikan HTML widget booking milik `salon-melati` dan menanamnya di domain pihak ketiga. Berkat konfigurasi `allowedOrigins` pada `SecurityHeadersMiddleware`, browser pengunjung di situs aggregator tersebut langsung menolak membaca respons API widget. Di saat yang sama, karena `RateLimitGuard` membatasi trafik berdasarkan `tenantKey` dan bukan hanya IP global, lonjakan scraping yang diarahkan ke API key `wk_melati_live` hanya memicu `429` + `Retry-After` bagi widget tersebut tanpa mengganggu reservasi pelanggan di `barber-jaya`.

Di sisi internal dashboard, saat salah satu admin mengubah harga layanan dan mencoba mengirim field tambahan lewat skrip uji internal, `z.strictObject` langsung menolak payload tersebut, sementara perubahan harga yang sah selalu tercatat di `AuditEntry` menggunakan `tenantId` dari klaim JWT yang terverifikasi. Untuk kepatuhan data pelanggan, AntreRapi memadukan masking PII di tampilan ringkasan dengan proses anonimisasi terstruktur yang dikonsultasikan bersama peninjau kepatuhan agar sesuai dengan kewajiban retensi pembukuan dan ketentuan UU PDP.

## Latihan

Seluruh latihan berikut memiliki kerangka solusi dan test otomatis yang dapat dijalankan dengan `node --test` di folder [`solusi/`](solusi/latihan-1/README.md).

1. **[Dasar]** Implementasikan fungsi `isOriginAllowed(apiKey, origin, registry)` untuk memvalidasi apakah sebuah `origin` browser terdaftar pada daftar `allowedOrigins` milik API key widget tertentu ([solusi/latihan-1](solusi/latihan-1/README.md)).
   - *Kriteria selesai:* `node --test .\origin-allowlist.test.ts` lulus dengan 3 asersi (origin terdaftar bernilai `true`, origin asing bernilai `false`, API key tidak dikenal bernilai `false`).
2. **[Menengah]** Bangun class `TenantRateLimiter` dengan jendela waktu terukur, isolasi counter per `tenantId`, dan perhitungan `retryAfterSeconds` menggunakan pembulatan ke atas (`Math.ceil`) saat kuota terlampaui ([solusi/latihan-2](solusi/latihan-2/README.md)).
   - *Kriteria selesai:* `node --test .\tenant-rate-limit.test.ts` lulus dan membuktikan bahwa pemblokiran `salon-melati` tidak memengaruhi kuota `barber-jaya`.
3. **[Menengah]** Rancang fungsi `createImmutableAuditEntry(tenantId, actorId, before, after)` yang membekukan objek entri beserta objek `before` dan `after` menggunakan `Object.freeze` untuk menegakkan sifat append-only di memori ([solusi/latihan-3](solusi/latihan-3/README.md)).
   - *Kriteria selesai:* `node --test .\audit-diff.test.ts` lulus dengan `Object.isFrozen(entry)` dan `Object.isFrozen(entry.before)` bernilai `true`, serta percobaan mutasi `actorId` melempar error.
4. **[Tantangan]** Implementasikan `maskEmail(email)` dan `anonymizeCustomerPii(customer)` untuk menyamarkan data pribadi pada tampilan umum sekaligus mengganti PII pelanggan saat permintaan anonimisasi tanpa menghapus identitas agregat transaksi ([solusi/latihan-4](solusi/latihan-4/README.md)).
   - *Kriteria selesai:* `node --test .\uu-pdp-anonymizer.test.ts` lulus dengan hasil masking `bu***@contoh.test` dan seluruh field PII pada objek hasil anonimisasi terganti aman.

## Ringkasan

- **Defense in depth** melindungi API NestJS dari hulu ke hilir: mulai dari security headers & CORS allowlist, rate limiting per tenant, autentikasi JWT, validasi skema ketat, hingga RLS di database.
- **CORS hanyalah kebijakan browser (*Same-Origin Policy* relaxation)**—bukan autentikasi atau pelindung kuota terhadap bot/skrip non-browser; proteksi API publik tetap wajib mengandalkan rate limiting dan kontrol anti-abuse.
- **Rate limiting per tenant** mencegah masalah noisy neighbor dan harus mengembalikan `429 Too Many Requests` (RFC 9457) beserta header `Retry-After`, dengan storage terpusat (Redis) saat berjalan multi-instance.
- **Zod `z.strictObject` + klaim JWT terverifikasi** mencegah mass assignment dan mengabaikan header tenant palsu (`x-tenant-slug`) pada endpoint internal.
- **PostgreSQL RLS** memerlukan role non-owner ber-atribut `NOBYPASSRLS`, `FORCE ROW LEVEL SECURITY`, dan `SELECT set_config('app.tenant_id', $1, true)` (`SET LOCAL`) di dalam transaksi agar koneksi pool aman dipakai ulang.
- **Audit trail append-only (`REVOKE UPDATE, DELETE`) dan skenario ilustratif UU PDP** menjaga jejak perubahan dan privasi pelanggan, sambil tetap memperhatikan kebutuhan external signed checkpoint anchor/WORM untuk integritas forensik serta kajian hukum/retensi untuk kepatuhan UU PDP.

## Referensi resmi

- [OWASP API Security Top 10](https://owasp.org/API-Security/)
- [NestJS Docs: Security — Helmet, CORS, Rate Limiting](https://docs.nestjs.com/security/helmet)
- [MDN Web Docs: Cross-Origin Resource Sharing (CORS)](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS)
- [PostgreSQL Docs: Row Security Policies](https://www.postgresql.org/docs/current/ddl-rowsecurity.html)
- [RFC 9457: Problem Details for HTTP APIs](https://www.rfc-editor.org/rfc/rfc9457)
- [UU Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi](https://peraturan.bpk.go.id/Details/229798/uu-no-27-tahun-2022)

## Checkpoint capstone

Terapkan modul ini ke [Capstone SaaS Booking Multi-tenant Milestone M2](../../capstone-saas-booking/README.md):

- [ ] Header keamanan HTTP (`helmet`) dan validasi `allowedOrigins` CORS per API key widget terpasang pada endpoint publik AntreRapi.
- [ ] Rate limiting per tenant mengembalikan `429 Too Many Requests` berformat RFC 9457 lengkap dengan header `Retry-After` (menggunakan Redis di environment multi-instance).
- [ ] Seluruh endpoint mutasi internal memakai `z.strictObject` dan mengambil `tenantId` serta `actorId` hanya dari JWT yang terverifikasi.
- [ ] PostgreSQL RLS aktif (`ENABLE` + `FORCE ROW LEVEL SECURITY`) dengan role runtime `NOBYPASSRLS` dan `SET LOCAL` per transaksi, disertai tabel `audit_entry` append-only (`INSERT`, `SELECT` saja) serta endpoint masking/ekspor/anonimisasi PII.

---

← [27 · Authorization](../27-authorization/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) · [29 · Testing lanjutan](../29-testing-lanjutan/README.md) →
