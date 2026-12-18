# Modul 40 · GraphQL & real-time

> **Track:** NestJS (TypeScript) · **Bagian IV:** Arsitektur · **Level:** Menengah-Lanjut · **Estimasi:** ±7 jam
>
> **Prasyarat:** [Modul 24 · Data access 2: relasi & performa query](../../bagian-2-fondasi-framework/24-data-access-relasi-dan-performa-query/README.md), [Modul 39 · Microservices](../39-microservices/README.md)

Di modul sebelumnya, Anda memecah monolith **AntreRapi (PT Antre Rapi Nusantara)** menjadi modular monolith dan mengekstrak service notifikasi serta billing melalui message broker. Begitu arsitektur belakang layar rapi, tantangan berikutnya muncul di lapisan antarmuka API: bagaimana menyajikan dashboard operasional harian untuk resepsionis dan pemilik usaha tanpa membebani database, sekaligus mendorong pembaruan antrean secara real-time ke seluruh tab browser yang terbuka.

Modul ini membahas dua pilar komunikasi modern di NestJS: [GraphQL](../../../05-lampiran/glosarium.md#graphql) code-first yang dipasangkan dengan [DataLoader](../../../05-lampiran/glosarium.md#dataloader) untuk memotong ledakan [N+1 query](../../../05-lampiran/glosarium.md#n-plus-1), serta [WebSocket](../../../05-lampiran/glosarium.md#websocket) multi-instance menggunakan Socket.IO Gateway dan [Redis](../../../05-lampiran/glosarium.md#redis) Pub/Sub adapter dengan isolasi room `tenant:{tenantId}`. Anda juga akan membandingkan secara objektif kapan cukup memakai Server-Sent Events ([SSE](../../../05-lampiran/glosarium.md#sse)) satu arah dibanding WebSocket dua arah.

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Merancang skema dan [resolver](../../../05-lampiran/glosarium.md#resolver) [GraphQL](../../../05-lampiran/glosarium.md#graphql) code-first di NestJS untuk kebutuhan dashboard multi-relasi tanpa membuka celah query bersarang tak terbatas.
2. Menghilangkan masalah [N+1 query](../../../05-lampiran/glosarium.md#n-plus-1) pada field resolver menggunakan [DataLoader](../../../05-lampiran/glosarium.md#dataloader) per-request sehingga pengambilan 50 booking beserta staf, layanan, dan pelanggan berjalan dalam maksimal 4 query SQL.
3. Mengimplementasikan gerbang [WebSocket](../../../05-lampiran/glosarium.md#websocket) dengan autentikasi [token](../../../05-lampiran/glosarium.md#token) saat handshake dan isolasi room `tenant:{tenantId}` yang diturunkan dari klaim token terverifikasi.
4. Menskalakan broadcast real-time lintas beberapa pod aplikasi menggunakan [Redis](../../../05-lampiran/glosarium.md#redis) [pub/sub](../../../05-lampiran/glosarium.md#pub-sub) adapter agar tidak terjadi kehilangan event di balik load balancer.
5. Memilih secara tepat antara WebSocket dua arah, [SSE](../../../05-lampiran/glosarium.md#sse) satu arah, dan HTTP polling berdasarkan pola interaksi, infrastruktur proxy, serta biaya operasional.

---

## Konsep

### Masalah yang diselesaikan

Bayangkan layar dashboard pagi di **AntreRapi** untuk sebuah tenant klinik kecantikan atau barbershop yang sedang ramai. Resepsionis membuka daftar 50 booking hari ini. Setiap baris booking harus menampilkan jam mulai, status reservasi, nama staf yang menangani, nama layanan beserta durasinya, dan nama pelanggan.

Jika tim backend menyelesaikannya dengan REST API konvensional, dua masalah klasik segera muncul secara bergantian:

1. **Under-fetching dan waterfall request:** endpoint `GET /v1/bookings` hanya mengembalikan ID (`staffId`, `serviceId`, `customerId`), sehingga frontend terpaksa menembak `GET /v1/staff/:id`, `GET /v1/services/:id`, dan `GET /v1/customers/:id` berulang kali. Di jaringan seluler kasir UMKM, puluhan round-trip HTTP membuat halaman terasa macet.
2. **Over-fetching di BFF REST:** tim backend lalu membuat endpoint khusus `GET /v1/dashboard/bookings` yang men-join semua tabel dan mengembalikan payload JSON raksasa berisi catatan medis, email lengkap, hingga metadata audit. Begitu aplikasi mobile staf hanya butuh 3 field atau tampilan kalender butuh field berbeda, endpoint REST harus terus ditambah atau diberi parameter `?include=...` yang rapuh.

GraphQL memecahkan masalah fleksibilitas kontrak ini dengan membiarkan client meminta tepat field yang dibutuhkan dalam satu request `POST /graphql`. Namun fleksibilitas itu memindahkan beban ke server: tanpa strategi batching yang benar, GraphQL justru memicu badai N+1 query ke PostgreSQL.

Masalah kedua bersifat temporal. Resepsionis tidak mau menekan tombol refresh setiap sepuluh detik untuk melihat apakah pelanggan baru saja check-in atau melakukan pembayaran DP. Kita butuh kanal real-time. Tetapi begitu AntreRapi dijalankan di dua atau lebih container/pod di belakang load balancer, koneksi WebSocket yang bersifat persisten dan stateful tidak lagi bisa mengandalkan memori lokal satu proses Node.js. Tanpa lapisan sinkronisasi seperti Redis Pub/Sub adapter dan verifikasi tenant pada setiap koneksi, notifikasi bisa hilang di tengah jalan atau bahkan bocor ke tenant lain.

> [!NOTE]
> Proyek latihan di folder `kode/antrerapi-gql-rt` dirancang sebagai **simulasi in-memory deterministik** agar Anda dapat menjalankan build, typecheck, dan integration test Vitest secara offline tanpa menyalakan PostgreSQL, Apollo Server eksternal, atau cluster Redis. Pada bagian Konsep dan Konvensi production, kita membedakan secara jelas antara mekanik inti yang disimulasikan di lab dengan wiring infrastruktur terdistribusi di production.

---

### GraphQL code-first di NestJS: schema, resolver, dan batasannya

NestJS mendukung dua pendekatan saat membangun API GraphQL melalui paket `@nestjs/graphql` dan driver `@nestjs/apollo`: **schema-first** (menulis file `.graphql` SDL secara manual lalu menghasilkan definisi TypeScript) dan **code-first** (menulis class TypeScript dengan decorator seperti `@ObjectType()`, `@Field()`, `@Resolver()`, dan `@Query()`, lalu NestJS menghasilkan SDL secara otomatis).

Untuk ekosistem TypeScript modern seperti AntreRapi, pendekatan **code-first** biasanya lebih produktif karena menjaga satu sumber kebenaran (*single source of truth*): definisi tipe DTO, validasi, dan skema GraphQL berada di bahasa yang sama tanpa langkah sinkronisasi manual antara file `.graphql` dan interface TypeScript. Meski begitu, code-first punya trade-off penting:

- **Keunggulan code-first:** refactoring nama field atau tipe data di TypeScript langsung diperiksa oleh compiler (`tsc --noEmit`) dan langsung tercermin di skema GraphQL yang di-generate. Anda juga dapat menyematkan decorator authorization atau interceptor NestJS standar langsung di method resolver.
- **Kelemahan code-first:** perubahan pada struktur class domain bisa tanpa sengaja mengubah kontrak publik GraphQL (*breaking change*) jika Anda menempelkan `@ObjectType()` langsung pada entity database/Prisma, bukan pada tipe GraphQL khusus. Selain itu, tim frontend atau tim lintas bahasa yang terbiasa meninjau kontrak lewat file SDL tetap perlu meninjau file `schema.gql` hasil generate di setiap pull request.

Dalam arsitektur GraphQL, proses eksekusi query terbagi menjadi dua tingkat resolver:

1. **Root resolver (`@Query()` / `@Mutation()`):** mengambil daftar entitas utama, misalnya 50 baris booking milik `tenantId` yang sedang login.
2. **Field resolver (`@ResolveField()`):** dipanggil oleh engine GraphQL *untuk setiap item* di hasil root query apabila client memang meminta field relasi tersebut (`staff`, `service`, `customer`). Jika client tidak meminta field `customer` dalam query-nya, field resolver `customer` tidak pernah dipanggil sama sekali.

Berbeda dengan REST yang mengembalikan status HTTP `404` atau `500` untuk seluruh respons, GraphQL hampir selalu mengembalikan status HTTP `200 OK` dengan kunci `data` dan array `errors` secara berdampingan. Jika satu field opsional gagal dimuat, field lain tetap bisa dirender (*partial response*), sehingga tim backend wajib memantau metrik error GraphQL di aplikasi dan tidak hanya mengandalkan kode status HTTP 5xx di load balancer.

Di sinilah letak kekuatan sekaligus bahaya GraphQL. Jika field resolver langsung memanggil database secara naif (`prisma.staff.findUnique({ where: { id: booking.staffId } })`), maka untuk 50 booking dengan 3 relasi (`staff`, `service`, `customer`), server akan menjalankan `1 + 50 + 50 + 50 = 151` query SQL hanya untuk satu kali muat halaman dashboard.

---

### Memecahkan masalah N+1 dengan DataLoader per-request

**DataLoader** adalah pola batching dan caching dalam satu siklus eksekusi request yang dipopulerkan oleh tim GraphQL. Cara kerjanya memanfaatkan cara kerja *event loop* JavaScript (Node.js):

1. Ketika root query mengembalikan 50 objek booking, engine GraphQL memanggil field resolver `staff(booking)` sebanyak 50 kali secara sinkron/konkuren dalam tick event loop yang sama.
2. Alih-alih langsung menembak database, setiap pemanggilan hanya memanggil `staffLoader.load(booking.staffId)` yang mengembalikan sebuah `Promise`.
3. DataLoader menampung seluruh key yang diminta selama satu tick (`process.nextTick`), menduplikasi ulang daftar ID unik menggunakan `Set` (misalnya 50 booking ternyata hanya ditangani oleh 5 staf aktif), lalu memanggil fungsi *batch* satu kali: `SELECT * FROM staff WHERE id IN ('stf-1', 'stf-2', ...)`.
4. Setelah hasil kembali dari database, DataLoader memetakan setiap hasil kembali ke posisi key aslinya dan me-resolve seluruh 50 `Promise` secara serentak.

```mermaid
flowchart LR
    GQL["POST /graphql (50 Bookings)"] --> R1["Query 1: SELECT 50 Bookings"]
    R1 --> DL1["DataLoader Staff (Query 2: WHERE id IN ...)"]
    R1 --> DL2["DataLoader Service (Query 3: WHERE id IN ...)"]
    R1 --> DL3["DataLoader Customer (Query 4: WHERE id IN ...)"]
```

Dengan pola ini, berapa pun jumlah booking di halaman dashboard (20, 50, atau 100 baris), jumlah query ke database terkunci secara deterministik pada angka **maksimal 4 query** (1 query root bookings + 3 query batch untuk staf, layanan, dan pelanggan), dan ketiga query batch tersebut bahkan dapat dijalankan paralel melalui `Promise.all`.

Pada proyek lab `kode/antrerapi-gql-rt`, mekanik batching dan deduplikasi ID ini ditunjukkan secara eksplisit di `src/gql-rt.service.ts`:

```typescript
// File: src/gql-rt.service.ts
  async queryDashboardWithDataLoader(count = 50): Promise<{ rows: DashboardBookingRow[]; sqlQueryCount: number }> {
    let sqlQueryCount = 0;

    sqlQueryCount += 1;
    const bookings = Array.from({ length: count }, (_, i) => ({
      id: `bk-${i + 1}`,
      staffId: `stf-${(i % 5) + 1}`,
      serviceId: `srv-${(i % 3) + 1}`,
      customerId: `cust-${(i % 10) + 1}`,
    }));

    const loadBatch = async (ids: string[], prefix: string): Promise<Map<string, string>> => {
      sqlQueryCount += 1;
      const unique = [...new Set(ids)];
      return new Map(unique.map((id) => [id, `${prefix}:${id}`]));
    };

    const [staffMap, serviceMap, customerMap] = await Promise.all([
      loadBatch(bookings.map((b) => b.staffId), 'Staff'),
      loadBatch(bookings.map((b) => b.serviceId), 'Service'),
      loadBatch(bookings.map((b) => b.customerId), 'Customer'),
    ]);

    const rows = bookings.map((b) => ({
      id: b.id,
      staffName: staffMap.get(b.staffId)!,
      serviceName: serviceMap.get(b.serviceId)!,
      customerName: customerMap.get(b.customerId)!,
    }));

    return { rows, sqlQueryCount };
  }
```

Perhatikan dua detail penting yang sering terlewat saat mengimplementasikan DataLoader di NestJS:

- **Siklus hidup per-request (`Scope.REQUEST` atau `GraphQLModule` context factory):** DataLoader memiliki cache internal di memori untuk mencegah pengambilan ulang ID yang sama dalam satu query bersarang (misalnya dua booking merujuk pelanggan yang sama). Jika Anda mendaftarkan instance DataLoader sebagai singleton (`Scope.DEFAULT`), cache tersebut tidak pernah dibersihkan antar-request HTTP. Akibatnya fatal: data milik Tenant A yang masih berada di cache bisa bocor ke Tenant B, atau perubahan nama staf terbaru tidak pernah terbaca. Di production NestJS, selalu buat instance `DataLoader` baru di setiap request (lewat `context` Apollo atau provider `Scope.REQUEST`).
- **Performa DI `Scope.REQUEST`:** Di NestJS, menandai provider dengan `Scope.REQUEST` membuat seluruh rantai dependency yang bergantung padanya ikut di-instansiasi ulang setiap request. Alternatif yang lebih ringan pada beban tinggi adalah membuat `DataLoaderFactory` singleton yang dipanggil di `GraphQLModule.forRootAsync({ context: ... })` untuk merakit object `loaders` segar per request tanpa membebani IoC container.

---

### Socket.IO Gateway multi-instance dan Redis Pub/Sub adapter

Dashboard admin AntreRapi tidak hanya membaca data historis; resepsionis juga perlu melihat perubahan status booking secara langsung ketika pelanggan membayar DP atau melakukan check-in. Di NestJS, fitur ini dibangun dengan `@WebSocketGateway()` berbasis Socket.IO.

Di lingkungan pengembangan lokal yang hanya menjalankan 1 proses Node.js, memanggil `server.to('tenant:ten-a').emit('booking.confirmed', payload)` langsung mengirim pesan ke semua browser admin Tenant A yang terhubung. Namun begitu aplikasi di-scale secara horizontal di Cloud Run atau Kubernetes menjadi dua pod (`pod-1` dan `pod-2`) di belakang load balancer, arsitektur in-memory tersebut langsung patah:

- Koneksi WebSocket milik Admin 1 mendarat di `pod-1`.
- Koneksi WebSocket milik Admin 2 mendarat di `pod-2`.
- Ketika webhook pembayaran masuk ke `pod-1` dan `pod-1` memanggil `emit` ke room `tenant:ten-a` di memori lokalnya, Admin 2 yang terhubung ke `pod-2` **tidak menerima apa-apa**.

```mermaid
sequenceDiagram
    participant C1 as Admin A1 (pod-1)
    participant P1 as Pod 1 (Socket.IO + Redis Adapter)
    participant R as Redis Pub/Sub
    participant P2 as Pod 2 (Socket.IO + Redis Adapter)
    participant C2 as Admin A2 (pod-2)
    participant CB as Admin B1 (pod-2, tenant:ten-b)

    C1->>P1: Handshake (token:ten-a)
    P1-->>C1: Join room tenant:ten-a
    C2->>P2: Handshake (token:ten-a)
    P2-->>C2: Join room tenant:ten-a
    CB->>P2: Handshake (token:ten-b)
    P2-->>CB: Join room tenant:ten-b

    Note over P1: Event booking.confirmed untuk ten-a
    P1->>C1: Emit lokal ke tenant:ten-a
    P1->>R: PUBLISH channel tenant:ten-a
    R->>P2: Deliver message ke subscriber pod-2
    P2->>C2: Emit ke tenant:ten-a
    Note over CB: Tidak menerima (isolasi room)
```

Solusinya di production adalah memasang `@socket.io/redis-adapter` pada `IoAdapter` kustom NestJS. Adapter ini membuka dua koneksi Redis (`pubClient` dan `subClient`). Setiap kali salah satu pod memanggil `server.to('tenant:ten-a').emit(...)`, adapter menerbitkan event tersebut ke Redis Pub/Sub sehingga seluruh pod lain ikut meneruskannya ke client di room `tenant:ten-a` yang terhubung ke masing-masing pod.

Selain distribusi lintas pod, keamanan koneksi real-time bertumpu pada dua aturan mutlak:

1. **Autentikasi saat handshake (`handleConnection`):** Jangan menunggu client mengirim pesan login setelah socket tersambung. Verifikasi [JWT](../../../05-lampiran/glosarium.md#jwt) atau access token saat fase handshake (`client.handshake.auth.token` atau header `Authorization`). Jika token tidak ada, kedaluwarsa, atau signature-nya tidak valid, putuskan koneksi segera.
2. **Isolasi room berbasis klaim server:** Nama room `tenant:{tenantId}` harus dibentuk sepenuhnya di server dari `tenantId` hasil verifikasi token, **bukan** dari argumen event `joinRoom` yang dikirim browser.

Dalam simulasi `src/gql-rt.service.ts`, aturan handshake dan isolasi lintas instance dimodelkan sebagai berikut:

```typescript
// File: src/gql-rt.service.ts
  connectSocket(clientId: string, instanceId: string, accessToken: string | undefined): { room: string } {
    if (!accessToken || !accessToken.startsWith('token:')) {
      throw new UnauthorizedException('Koneksi WebSocket wajib membawa access token');
    }
    const tenantId = accessToken.slice('token:'.length);
    this.roomSubscribers.set(clientId, { instanceId, tenantId, received: [] });
    return { room: `tenant:${tenantId}` };
  }

  broadcastToTenantRoom(tenantId: string, payload: string): { deliveredClients: number } {
    let deliveredClients = 0;
    for (const sub of this.roomSubscribers.values()) {
      if (sub.tenantId === tenantId) {
        sub.received.push(payload);
        deliveredClients += 1;
      }
    }
    return { deliveredClients };
  }
```

Perhatikan bahwa dalam implementasi production dengan Redis Pub/Sub, Redis Pub/Sub bersifat *fire-and-forget* (at-most-once delivery untuk client yang sedang terhubung). Jika jaringan seluler kasir putus selama 15 detik, event yang lewat saat terputus tidak disimpan oleh Redis Pub/Sub. Karena itu, di sisi client dashboard setelah event `reconnect`, frontend harus melakukan sinkronisasi ulang via query GraphQL (atau mengirim `lastEventTimestamp` untuk mengambil delta pembaruan).

---

### Memilih WebSocket vs Server-Sent Events (SSE) vs polling

Tidak semua fitur real-time membutuhkan kompleksitas WebSocket beserta Redis adapter. Di banyak kasus SaaS, memilih teknologi transport yang lebih sederhana justru mengurangi biaya memori server, memperkecil permukaan serangan, dan lebih tahan terhadap firewall kantor atau jaringan seluler.

| Kriteria | WebSocket (Socket.IO) | Server-Sent Events (SSE) | Short / Long Polling (HTTP) |
|---|---|---|---|
| Arah komunikasi | Dua arah (*full-duplex*) | Satu arah (server ke client) | Request-response oleh client |
| Protokol dasar | Upgrade HTTP ke TCP persisten (`ws://` / `wss://`) | HTTP standar (`text/event-stream`) | HTTP standar (`GET`) |
| Multiplexing HTTP/2 | Tidak (satu koneksi TCP per tab) | Ya (berbagi koneksi HTTP/2) | Ya |
| Reconnect otomatis | Perlu library (Socket.IO punya bawaan) | Bawaan browser (`EventSource` + `Last-Event-ID`) | Dikelola timer client |
| Dukungan data biner | Ya (Buffer / ArrayBuffer) | Tidak langsung (UTF-8 text / Base64) | Ya |
| Kompleksitas scaling | Butuh sticky session (untuk polling fallback Socket.IO) + Redis adapter | Butuh koneksi HTTP long-lived & Redis/PubSub jika multi-pod | Stateless penuh di balik load balancer |
| Cocok di AntreRapi untuk | Live queue board multi-admin, chat/kehadiran staf aktif, kolaborasi dua arah | Stream progres ekspor PDF/CSV UU PDP, feed notifikasi satu arah | Cek status pembayaran sesekali di widget publik tanpa koneksi persisten |

Aturan praktisnya sederhana: gunakan **SSE** (`@Sse()` di NestJS) apabila client hanya perlu *mendengarkan* stream pembaruan satu arah dari server (misalnya status job ekspor laporan bulanan atau feed notifikasi pasif) dan tidak perlu mengirim event berfrekuensi tinggi kembali ke server. Pilih **WebSocket** apabila aplikasi membutuhkan komunikasi dua arah berlatensi rendah, manajemen room/presence yang kompleks, atau dukungan payload biner.

---

## Praktik

Pada bagian praktik ini, kita akan membedah proyek `kode/antrerapi-gql-rt` yang mengimplementasikan simulasi end-to-end GraphQL DataLoader budget (`<= 4` query untuk 50 booking) dan hub real-time lintas instance dengan isolasi room `tenant:{tenantId}`.

### Langkah 1 · Memahami struktur proyek dan dependency

Struktur folder `kode/antrerapi-gql-rt/` mengikuti konvensi NestJS modular yang ringkas dengan TypeScript `strict` dan runner test Vitest:

```text
kode/
├── README.md
├── uji.ps1
└── antrerapi-gql-rt/
    ├── package.json
    ├── pnpm-lock.yaml
    ├── tsconfig.json
    ├── tsconfig.build.json
    ├── vitest.config.ts
    ├── src/
    │   ├── app.module.ts
    │   ├── gql-rt.controller.ts
    │   └── gql-rt.service.ts
    └── test/
        └── gql-rt.spec.ts
```

File `kode/antrerapi-gql-rt/package.json` mengunci versi seluruh dependency secara eksplisit:

```json
{
  "name": "antrerapi-gql-rt",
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

Proyek ini memakai ESM (`"type": "module"`) sehingga seluruh import relatif di TypeScript menggunakan ekstensi `.js` (seperti `'./gql-rt.service.js'`) agar kompatibel dengan resolusi modul Node.js dan hasil kompilasi `tsc`.

---

### Langkah 2 · Merakit `AppModule` dan `GqlRtController`

`AppModule` mendaftarkan `GqlRtController` dan `GqlRtService` dalam satu modul NestJS:

```typescript
// File: src/app.module.ts
import { Module } from '@nestjs/common';
import { GqlRtController } from './gql-rt.controller.js';
import { GqlRtService } from './gql-rt.service.js';

@Module({
  controllers: [GqlRtController],
  providers: [GqlRtService],
})
export class AppModule {}
```

`GqlRtController` mengekspos dua endpoint HTTP untuk menguji kedua alur utama: `POST /graphql` untuk simulasi eksekusi dashboard GraphQL dengan DataLoader, serta `POST /v1/rt/broadcast` untuk memicu pengiriman event ke room tenant tertentu:

```typescript
// File: src/gql-rt.controller.ts
import { Body, Controller, Post } from '@nestjs/common';
import { GqlRtService } from './gql-rt.service.js';

@Controller()
export class GqlRtController {
  private readonly svc: GqlRtService;

  constructor(svc: GqlRtService) {
    this.svc = svc;
  }

  @Post('graphql')
  async graphqlDashboard(@Body() body: { count?: number }) {
    return this.svc.queryDashboardWithDataLoader(body.count ?? 50);
  }

  @Post('v1/rt/broadcast')
  broadcast(@Body() body: { tenantId: string; event: string }) {
    return this.svc.broadcastToTenantRoom(body.tenantId, body.event);
  }
}
```

---

### Langkah 3 · Mengimplementasikan batching DataLoader dan tenant room hub

Seluruh logika inti berada di `GqlRtService`. Method `queryDashboardWithDataLoader` menyimulasikan 50 booking yang masing-masing merujuk ke salah satu dari 5 staf, 3 layanan, dan 10 pelanggan. Dengan `loadBatch`, duplikasi ID diringkas memakai `Set`, dan ketiga loader dieksekusi paralel melalui `Promise.all` sehingga total `sqlQueryCount` tepat 4.

Sementara itu, `connectSocket` menegakkan validasi `accessToken` (melempar `UnauthorizedException` bila token kosong atau formatnya tidak valid), mengekstrak `tenantId` dari token, dan mendaftarkan subscriber beserta `instanceId` (`pod-1` atau `pod-2`). Method `broadcastToTenantRoom` mengirim payload hanya kepada subscriber yang memiliki `tenantId` identik tanpa memedulikan di pod mana client tersebut terhubung:

```typescript
// File: src/gql-rt.service.ts
import { Injectable, UnauthorizedException } from '@nestjs/common';

export interface DashboardBookingRow {
  id: string;
  staffName: string;
  serviceName: string;
  customerName: string;
}

@Injectable()
export class GqlRtService {
  private readonly roomSubscribers = new Map<string, { instanceId: string; tenantId: string; received: string[] }>();

  async queryDashboardWithDataLoader(count = 50): Promise<{ rows: DashboardBookingRow[]; sqlQueryCount: number }> {
    let sqlQueryCount = 0;

    sqlQueryCount += 1;
    const bookings = Array.from({ length: count }, (_, i) => ({
      id: `bk-${i + 1}`,
      staffId: `stf-${(i % 5) + 1}`,
      serviceId: `srv-${(i % 3) + 1}`,
      customerId: `cust-${(i % 10) + 1}`,
    }));

    const loadBatch = async (ids: string[], prefix: string): Promise<Map<string, string>> => {
      sqlQueryCount += 1;
      const unique = [...new Set(ids)];
      return new Map(unique.map((id) => [id, `${prefix}:${id}`]));
    };

    const [staffMap, serviceMap, customerMap] = await Promise.all([
      loadBatch(bookings.map((b) => b.staffId), 'Staff'),
      loadBatch(bookings.map((b) => b.serviceId), 'Service'),
      loadBatch(bookings.map((b) => b.customerId), 'Customer'),
    ]);

    const rows = bookings.map((b) => ({
      id: b.id,
      staffName: staffMap.get(b.staffId)!,
      serviceName: serviceMap.get(b.serviceId)!,
      customerName: customerMap.get(b.customerId)!,
    }));

    return { rows, sqlQueryCount };
  }

  connectSocket(clientId: string, instanceId: string, accessToken: string | undefined): { room: string } {
    if (!accessToken || !accessToken.startsWith('token:')) {
      throw new UnauthorizedException('Koneksi WebSocket wajib membawa access token');
    }
    const tenantId = accessToken.slice('token:'.length);
    this.roomSubscribers.set(clientId, { instanceId, tenantId, received: [] });
    return { room: `tenant:${tenantId}` };
  }

  broadcastToTenantRoom(tenantId: string, payload: string): { deliveredClients: number } {
    let deliveredClients = 0;
    for (const sub of this.roomSubscribers.values()) {
      if (sub.tenantId === tenantId) {
        sub.received.push(payload);
        deliveredClients += 1;
      }
    }
    return { deliveredClients };
  }

  getClientMessages(clientId: string): string[] {
    return [...(this.roomSubscribers.get(clientId)?.received ?? [])];
  }
}
```

---

### Langkah 4 · Menulis integration test Vitest untuk budget query dan isolasi room

File `test/gql-rt.spec.ts` memverifikasi dua kontrak kritis modul ini:

1. Request `POST /graphql` dengan `count: 50` harus mengembalikan tepat 50 baris dan `sqlQueryCount <= 4`.
2. `connectSocket` harus menolak koneksi tanpa token, menempatkan client `c-a1` (`pod-1`) dan `c-a2` (`pod-2`) ke room `tenant:ten-a`, menempatkan `c-b1` (`pod-2`) ke `tenant:ten-b`, serta memastikan broadcast ke `ten-a` terkirim ke kedua client `ten-a` lintas pod namun inbox `c-b1` tetap kosong:

```typescript
// File: test/gql-rt.spec.ts
import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { GqlRtService } from '../src/gql-rt.service.js';

describe('Modul 40 · GraphQL DataLoader & Real-Time Multi-Instance', () => {
  it('mengambil 50 booking dashboard dalam <= 4 query menggunakan DataLoader', async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const app = moduleRef.createNestApplication();
    await app.init();

    const res = await request(app.getHttpServer()).post('/graphql').send({ count: 50 }).expect(201);
    expect(res.body.rows).toHaveLength(50);
    expect(res.body.sqlQueryCount).toBeLessThanOrEqual(4);

    await app.close();
  }, 15_000);

  it('menegakkan token WebSocket dan isolasi room tenant:{tenantId} lintas instance', async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const svc = moduleRef.get(GqlRtService);

    expect(() => svc.connectSocket('c-unauth', 'pod-1', undefined)).toThrow();
    expect(svc.connectSocket('c-a1', 'pod-1', 'token:ten-a').room).toBe('tenant:ten-a');
    expect(svc.connectSocket('c-a2', 'pod-2', 'token:ten-a').room).toBe('tenant:ten-a');
    expect(svc.connectSocket('c-b1', 'pod-2', 'token:ten-b').room).toBe('tenant:ten-b');

    const sent = svc.broadcastToTenantRoom('ten-a', 'booking.confirmed:bk-99');
    expect(sent.deliveredClients).toBe(2);
    expect(svc.getClientMessages('c-a1')).toEqual(['booking.confirmed:bk-99']);
    expect(svc.getClientMessages('c-a2')).toEqual(['booking.confirmed:bk-99']);
    expect(svc.getClientMessages('c-b1')).toEqual([]);
  });
});
```

---

### Menjalankan dan menguji

Jalankan skrip verifikasi otomatis dari folder `kode/` menggunakan PowerShell:

```powershell
cd 03-nestjs\bagian-4-arsitektur\40-graphql-dan-real-time\kode
pwsh -NoProfile -File .\uji.ps1
```

Atau jalankan masing-masing tahapan secara manual dari dalam folder `kode\antrerapi-gql-rt`:

```powershell
cd antrerapi-gql-rt
pnpm install --frozen-lockfile
pnpm run build
pnpm run typecheck
pnpm test
```

Hasil yang diharapkan:

```text
> antrerapi-gql-rt@0.1.0 build
> tsc -p tsconfig.build.json

> antrerapi-gql-rt@0.1.0 typecheck
> tsc --noEmit

> antrerapi-gql-rt@0.1.0 test
> vitest run

 ✓ test/gql-rt.spec.ts (2 tests)
   ✓ Modul 40 · GraphQL DataLoader & Real-Time Multi-Instance (2)
     ✓ mengambil 50 booking dashboard dalam <= 4 query menggunakan DataLoader
     ✓ menegakkan token WebSocket dan isolasi room tenant:{tenantId} lintas instance

 Test Files  1 passed (1)
      Tests  2 passed (2)

LULUS antrerapi-gql-rt
```

---

## Konvensi & best practice production

Saat membawa GraphQL dan Socket.IO dari lingkungan belajar ke server production, tim backend perlu memasang pengaman tambahan karena kedua teknologi ini memberi kebebasan lebih besar kepada client dibanding endpoint REST biasa.

- **Batasi kedalaman (*query depth*) dan kompleksitas query GraphQL:** Karena GraphQL memungkinkan relasi bersarang (`booking -> customer -> bookings -> customer -> ...`), penyerang dapat mengirim query sedalam 10 tingkat untuk melumpuhkan CPU dan database dalam satu request HTTP. Pasang aturan validasi `depthLimit` (misalnya maksimal kedalaman 4–5) dan perhitungan skor kompleksitas (*query complexity*) sebelum eksekusi resolver.
- **Matikan introspection di production:** GraphQL introspection (`__schema`, `__type`) sangat membantu saat development untuk menghasilkan dokumentasi dan autocomplete di frontend. Di production, nonaktifkan introspection (`introspection: false`) pada endpoint publik agar struktur skema internal tidak mudah dipetakan pihak luar.
- **Pisahkan model GraphQL dari model database:** Buat class `@ObjectType()` khusus di lapisan presentasi agar perubahan kolom tabel di Prisma/PostgreSQL tidak otomatis mengubah atau membocorkan field sensitif ke skema GraphQL publik.

> [!IMPORTANT]
> **Di production:** Buat instance `DataLoader` baru pada setiap request GraphQL (melalui `Scope.REQUEST` atau context factory Apollo per-request, bukan singleton) agar cache DataLoader tidak membocorkan data antar-tenant atau mengembalikan data basi, dan selalu pasang `@socket.io/redis-adapter` ketika menjalankan lebih dari satu instance Socket.IO di balik load balancer.

- **Terapkan *backpressure* dan *jitter* saat reconnect WebSocket:** Ketika sebuah pod mengalami restart atau deploy ulang, ribuan koneksi client bisa putus bersamaan dan langsung mencoba reconnect di detik yang sama (*thundering herd*). Konfigurasikan backoff eksponensial dengan random jitter di sisi client, dan terapkan `graceful shutdown` di NestJS (`app.enableShutdownHooks()`) agar pod berhenti menerima koneksi baru sambil menutup socket lama secara tertib.
- **Konfigurasikan *sticky session* jika memakai fallback HTTP long-polling Socket.IO:** Socket.IO secara default memulai handshake melalui HTTP long-polling sebelum melakukan upgrade ke WebSocket. Tanpa sticky session di load balancer, request handshake kedua bisa mendarat di pod berbeda dan gagal dengan error `Session ID unknown`. Alternatif yang lebih bersih di arsitektur modern adalah memaksa transport `['websocket']` langsung pada client sehingga koneksi langsung di-upgrade ke satu tunnel TCP tanpa fase polling bertahap.
- **Selalu sertakan `tenantId` di klaim JWT dan query batch DataLoader:** Meskipun `DataLoader` mengelompokkan `WHERE id IN (...)`, tetap sertakan filter `tenantId` pada klaim query (`WHERE tenant_id = $1 AND id = ANY($2)`) atau jalankan di dalam transaksi PostgreSQL RLS milik tenant agar pertahanan berlapis (*defense in depth*) tetap terjaga.

> [!IMPORTANT]
> **Di production:** Untuk komunikasi real-time satu arah seperti progres ekspor data atau stream notifikasi pasif, pilih `@Sse()` daripada WebSocket agar koneksi tetap berjalan di atas HTTP/2 standar tanpa membutuhkan Redis adapter khusus untuk sticky session handshake Socket.IO.

---

## Kesalahan umum (anti-pattern)

### 1. Menjalankan query database di dalam `@ResolveField()` tanpa DataLoader

Kesalahan paling umum saat pertama kali memakai GraphQL di NestJS adalah memanggil service repository langsung di dalam field resolver:

```typescript
// Contoh konseptual (salah) — memicu N+1 query
@ResolveField(() => StaffType)
async staff(@Parent() booking: BookingType) {
  // Dipanggil 50 kali jika ada 50 booking
  return this.staffService.findById(booking.staffId);
}
```

Akibatnya: Untuk 50 baris booking dengan 3 field relasi (`staff`, `service`, `customer`), server mengirim `1 + 50 + 50 + 50 = 151` query SQL terpisah dalam satu request dashboard. Connection pool database cepat habis saat beberapa admin membuka dashboard bersamaan.

```typescript
// Contoh konseptual (benar) — batching via DataLoader per-request
@ResolveField(() => StaffType)
async staff(
  @Parent() booking: BookingType,
  @Context() ctx: GqlContext,
) {
  return ctx.loaders.staffById.load(booking.staffId);
}
```

### 2. Mendaftarkan DataLoader sebagai provider singleton (`Scope.DEFAULT`)

Developer sering lupa bahwa provider NestJS secara default bersifat singleton seumur hidup proses aplikasi:

```typescript
// Contoh konseptual (salah) — singleton menyimpan cache lintas request dan lintas tenant
@Injectable()
export class StaffDataLoader {
  readonly loader = new DataLoader<string, Staff>((ids) => this.repo.findByIds(ids));
}
```

Akibatnya: Hasil query milik Tenant A menetap di cache memori `this.loader`. Request berikutnya dari Tenant B (atau request ulang setelah data staf diubah) bisa menerima data basi atau bahkan data milik tenant lain.

```typescript
// Contoh konseptual (benar) — Scope.REQUEST atau dibuat per-request di context Apollo
@Injectable({ scope: Scope.REQUEST })
export class StaffDataLoader {
  readonly loader: DataLoader<string, Staff>;

  constructor(private readonly repo: StaffRepository) {
    this.loader = new DataLoader<string, Staff>((ids) => this.repo.findByIds(ids));
  }
}
```

### 3. Mempercayai `tenantId` dari payload client saat bergabung ke room WebSocket

Pada implementasi gateway yang terburu-buru, server membiarkan client mengirim nama room yang ingin diikuti:

```typescript
// Contoh konseptual (salah) — celah kebocoran data lintas tenant
@SubscribeMessage('joinTenantRoom')
handleJoin(@ConnectedSocket() client: Socket, @MessageBody() data: { tenantId: string }) {
  client.join(`tenant:${data.tenantId}`);
}
```

Akibatnya: Pengguna nakal dari Tenant B cukup memodifikasi payload WebSocket di browser menjadi `{ tenantId: 'ten-a' }` untuk menyadap seluruh notifikasi booking masuk milik Tenant A secara real-time.

```typescript
// Contoh konseptual (benar) — turunkan room hanya dari token terverifikasi saat handshake
async handleConnection(client: Socket) {
  const token = client.handshake.auth?.token as string | undefined;
  const claims = await this.authService.verifyAccessToken(token);
  if (!claims) {
    client.disconnect(true);
    return;
  }
  await client.join(`tenant:${claims.tenantId}`);
}
```

### 4. Tidak memasang `@socket.io/redis-adapter` pada deployment multi-pod

Saat masih di laptop developer, aplikasi berjalan di 1 proses sehingga `this.server.to('tenant:ten-a').emit(...)` bekerja sempurna tanpa Redis. Ketika di-deploy ke 2 pod atau lebih tanpa adapter Redis, setiap pod memiliki daftar socket sendiri-sendiri.

Akibatnya: Admin yang kebetulan terhubung ke `pod-2` tidak pernah menerima notifikasi booking baru yang diproses oleh `pod-1`, sehingga tampilan antrean antar-kasir tidak sinkron.

> [!WARNING]
> **Jebakan:** Kontrak resmi `DataLoader` mewajibkan fungsi batch mengembalikan array dengan **panjang yang sama dan urutan indeks yang persis sama** dengan array `keys` masukan. Query SQL seperti `WHERE id IN (...)` tidak pernah menjamin urutan baris hasil sesuai urutan array `IN`. Jika Anda langsung mengembalikan hasil query database tanpa memetakannya ulang lewat `Map` (`keys.map((id) => map.get(id) ?? null)`), maka Booking #1 bisa tertukar menampilkan nama staf milik Booking #2 secara diam-diam tanpa error!

---

## Di dunia nyata

Pada platform SaaS reservasi seperti **AntreRapi (PT Antre Rapi Nusantara)**, kombinasi GraphQL + DataLoader dan Socket.IO + Redis adapter menyelesaikan dua pola beban kerja yang sangat kontras di hari Sabtu pagi—saat salon dan barbershop mengalami puncak transaksi:

1. **Beban baca dashboard fleksibel via GraphQL:** Pemilik usaha di `salon-melati.antrerapi.test` membuka halaman rekap 50 booking hari ini dari laptop kasir, sementara seorang stylist membuka daftar jadwal ringkas dari ponselnya. Keduanya memukul endpoint `/graphql` yang sama dengan pilihan field yang berbeda. Berkat DataLoader per-request, query 50 booking beserta nama staf, layanan, dan pelanggan hanya menghasilkan 4 query SQL terindeks ke PostgreSQL.
2. **Sinkronisasi antrean real-time lintas pod via Socket.IO + Redis:** Saat pelanggan mengonfirmasi pembayaran DP lewat webhook Midtrans/Xendit yang diterima oleh `pod-1`, service booking menerbitkan event ke room `tenant:salon-melati` melalui Redis Pub/Sub adapter. Layar resepsionis di `pod-1` dan layar monitor ruang tunggu di `pod-2` langsung berubah warna menjadi *Confirmed* dalam hitungan milidetik, sementara tenant lain seperti `klinik-anggrek.antrerapi.test` di `pod-2` terisolasi sepenuhnya.
3. **Aliran progres satu arah via SSE:** Untuk fitur ekspor data pelanggan UU PDP (yang diproses asinkron oleh worker di latar belakang), AntreRapi cukup membuka endpoint SSE satu arah untuk memberi tahu pemilik usaha saat arsip siap diunduh—tanpa membebani gateway WebSocket.

---

## Latihan

Seluruh latihan berikut memiliki solusi referensi di folder `solusi/latihan-1/` hingga `solusi/latihan-4/` yang dapat dijalankan langsung menggunakan `node --test` (Node.js 26 mendukung eksekusi file TypeScript secara native untuk tipe yang dapat di-strip):

1. **[Dasar] Batching dan deduplikasi ID pada DataLoader** (`solusi/latihan-1/dataloader-batch.test.ts`)
   Implementasikan pengujian yang membuktikan bahwa 50 lookup ID staf (yang hanya berisi 5 ID staf unik berulang) digabungkan menjadi tepat 1 panggilan fungsi batch dengan 5 ID unik.
   - *Kriteria selesai:* Perintah `node --test .\solusi\latihan-1\dataloader-batch.test.ts` lulus dengan 1 test pass (`batchCalls === 1` dan `unique.size === 5`).

2. **[Menengah] Verifikasi budget query SQL GraphQL dashboard** (`solusi/latihan-2/graphql-resolver-budget.test.ts`)
   Buat pengujian yang memverifikasi bahwa skenario pengambilan 50 booking beserta relasi staf, layanan, dan pelanggan tetap berada di dalam budget maksimal 4 query SQL.
   - *Kriteria selesai:* Perintah `node --test .\solusi\latihan-2\graphql-resolver-budget.test.ts` lulus dan menegaskan jumlah query `<= 4`.

3. **[Menengah] Isolasi broadcast room `tenant:{tenantId}` lintas pod** (`solusi/latihan-3/tenant-room-hub.test.ts`)
   Uji simulasi pengiriman event `new-booking` ke room `tenant:ten-a` yang memiliki subscriber di `pod1` dan `pod2`, sementara subscriber `tenant:ten-b` di `pod2` tidak menerima pesan apa pun.
   - *Kriteria selesai:* Perintah `node --test .\solusi\latihan-3\tenant-room-hub.test.ts` lulus dengan kedua subscriber `ten-a` menerima 1 pesan dan subscriber `ten-b` menerima 0 pesan.

4. **[Tantangan] Selektor transport real-time SSE vs WebSocket** (`solusi/latihan-4/sse-vs-ws-selector.test.ts`)
   Implementasikan fungsi pemilih transport (`pickTransport`) yang menentukan apakah sebuah fitur menggunakan `'sse'` (aliran satu arah) atau `'websocket'` (komunikasi dua arah) beserta pengujiannya.
   - *Kriteria selesai:* Perintah `node --test .\solusi\latihan-4\sse-vs-ws-selector.test.ts` lulus untuk kedua skenario (`bidirectional = false -> 'sse'`, `bidirectional = true -> 'websocket'`).

---

## Ringkasan

- **GraphQL code-first** di NestJS menyatukan tipe TypeScript dan skema API dalam satu sumber kebenaran, memungkinkan dashboard meminta tepat field yang dibutuhkan tanpa over-fetching atau waterfall REST.
- **DataLoader per-request (`Scope.REQUEST` atau context factory)** mengumpulkan seluruh key relasi dalam satu tick event loop lalu mengeksekusi query batch `WHERE id IN (...)` yang hasilnya dipetakan ulang sesuai urutan key masukan, memangkas 151 query menjadi maksimal 4 query untuk 50 booking.
- **Jangan pernah menjadikan DataLoader singleton** di aplikasi multi-tenant karena cache internalnya dapat membocorkan data antar-tenant atau menyajikan data basi.
- **Socket.IO + `@socket.io/redis-adapter`** menyinkronkan broadcast room `tenant:{tenantId}` lintas beberapa pod di belakang load balancer.
- **Keamanan real-time** ditegakkan pada fase handshake dengan memverifikasi access token dan menurunkan `tenantId` murni dari klaim server, bukan dari payload client.
- **Pilih SSE (`@Sse()`)** untuk aliran pembaruan satu arah yang ringan di atas HTTP standar, dan **WebSocket** saat membutuhkan komunikasi dua arah atau manajemen room interaktif.

---

## Referensi resmi

- [NestJS Documentation: GraphQL Quick Start](https://docs.nestjs.com/graphql/quick-start)
- [NestJS Documentation: WebSockets Gateways](https://docs.nestjs.com/websockets/gateways)
- [NestJS Documentation: WebSockets Adapters](https://docs.nestjs.com/websockets/adapter)
- [NestJS Documentation: Server-Sent Events](https://docs.nestjs.com/techniques/server-sent-events)
- [GraphQL DataLoader (Official Repository & Contract)](https://github.com/graphql/dataloader)
- [Socket.IO Documentation: Redis Adapter](https://socket.io/docs/v4/redis-adapter/)
- [MDN Web Docs: Using Server-Sent Events](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events)

---

## Checkpoint capstone

Terapkan modul ini ke [Capstone SaaS Booking Multi-tenant (Milestone M3)](../../capstone-saas-booking/README.md):

- [x] Endpoint dashboard GraphQL dengan DataLoader per-request yang membatasi pengambilan 50 booking beserta relasi staf, layanan, dan pelanggan dalam `<= 4` query SQL.
- [x] Gateway WebSocket multi-instance dengan Redis Pub/Sub adapter, verifikasi token saat handshake, dan isolasi ketat room `tenant:{tenantId}` pada Milestone M3.

---

← [39 · Microservices](../39-microservices/README.md) · [Bagian IV](../README.md) · [Silabus](../../../SILABUS.md) · [41 · Performance & scalability](../41-performance-dan-scalability/README.md) →
