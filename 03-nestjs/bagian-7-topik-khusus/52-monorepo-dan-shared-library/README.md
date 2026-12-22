# Modul 52 — Monorepo & Shared Library di NestJS

> **Track:** NestJS (TypeScript) · **Bagian VII:** Topik khusus track · **Level:** Lanjut · **Estimasi:** ±6 jam
>
> **Prasyarat:** [Modul 51 · Node.js internals](../51-nodejs-internals/README.md)

Di milestone M1–M2 capstone **AntreRapi (PT Antre Rapi Nusantara)**, backend berjalan sebagai satu aplikasi NestJS dengan worker dari codebase yang sama. Pada M3–M5, arsitektur berkembang menjadi empat aplikasi (`apps/api`, `apps/worker`, `apps/notification-service`, `apps/billing-service`), dua simulator lokal (`payment-sim`, `whatsapp-sim`), dan prototipe legacy Express. Tanpa [monorepo](../../../05-lampiran/glosarium.md#monorepo) yang disiplin, perubahan satu skema event NATS atau rumus rupiah memicu duplikasi file, drift [dependency](../../../05-lampiran/glosarium.md#dependency), dan rebuild seluruh layanan untuk perubahan kecil.

Modul ini membandingkan Nest monorepo mode, [pnpm](../../../05-lampiran/glosarium.md#pnpm) workspace, dan Nx/Turborepo, lalu merancang shared library (`contracts`, `domain-kit`, `testing`) berbatas tegas. Kita juga membedah simulasi tata kelola offline di `kode/antrerapi-monorepo/` untuk validasi arah dependency, deteksi [circular dependency](../../../05-lampiran/glosarium.md#circular-dependency), perhitungan app terdampak, dan validasi event envelope berbasis [Zod](../../../05-lampiran/glosarium.md#zod).

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Membandingkan trade-off antara Nest monorepo mode, pnpm workspace, serta Nx atau Turborepo berdasarkan skala repository, keragaman stack, kebutuhan remote [build cache](../../../05-lampiran/glosarium.md#build-cache), dan beban operasional tim.
2. Merancang pembagian shared library (`libs/contracts`, `libs/domain-kit`, dan `libs/testing`) yang bebas dari kebocoran entity ORM, konfigurasi database, serta dependency khusus pengujian di bundle production.
3. Menegakkan enkapsulasi package lewat field `exports` pada `package.json`, aturan arah dependency `apps/*` ke `libs/*`, dan pemeriksaan otomatis agar terhindar dari circular dependency antar-library.
4. Menerapkan algoritma deteksi siklus berbasis DFS serta perhitungan transitive affected app dari graph workspace untuk menentukan layanan mana yang wajib di-build dan di-deploy ulang di pipeline [CI/CD](../../../05-lampiran/glosarium.md#ci-cd).
5. Memvalidasi kontrak event envelope lintas service menggunakan skema Zod bersama yang mencakup versi kontrak, identitas tenant, dan stempel waktu UTC sebelum pesan diterbitkan atau diproses consumer.
6. Menguji seluruh aturan tata kelola monorepo di `kode/antrerapi-monorepo/` memakai Vitest, Supertest, serta empat suite latihan mandiri berbasis `node:test`.

## Konsep

### Masalah yang diselesaikan

Saat produk SaaS memecah [modular monolith](../../../05-lampiran/glosarium.md#modular-monolith) menjadi [microservices](../../../05-lampiran/glosarium.md#microservices), muncul tiga gesekan harian. Pertama, duplikasi kontrak: di AntreRapi, `apps/api` menerbitkan `booking.confirmed` lewat [outbox pattern](../../../05-lampiran/glosarium.md#outbox-pattern) ke NATS untuk `apps/notification-service` dan `apps/billing-service`, sementara rumus `bigint` rupiah dan rentang slot `[startsAt, blockedUntil)` dipakai lintas service. Di polyrepo, satu perubahan field menuntut tiga pull request dengan urutan rilis ketat.

Kedua, monorepo tanpa batas cepat berubah menjadi *big ball of mud*: library utilitas mengimpor `apps/api`, dua library saling mengimpor hingga `.d.ts` gagal dikompilasi, dan satu typo di `apps/notification-service` memicu rebuild seluruh aplikasi. Ketiga, resolusi dependency terpisah memunculkan perbedaan versi `zod` atau `typescript` antara laptop dan CI. Satu lockfile terpadu, batas package eksplisit, dan build selektif berbasis graph menyelesaikan ketiganya sekaligus.

### Nest monorepo mode vs pnpm workspace vs Nx dan Turborepo

Tidak ada satu tool monorepo yang paling tepat untuk setiap ukuran tim. Memilih orchestrator yang terlalu berat di tim kecil menambah beban konfigurasi tanpa penghematan nyata, sedangkan bertahan di mode paling sederhana saat repository sudah berisi belasan package membuat CI melambat drastis.

| Aspek | Nest Monorepo Mode (`nest-cli.json`) | pnpm Workspace (`pnpm-workspace.yaml`) | Nx / Turborepo |
|---|---|---|---|
| **Mekanisme utama** | Satu `package.json` root, app/lib dipetakan di `nest-cli.json` | Store global berbasis hash, symlink ketat, protokol `workspace:*` | Task graph paralel, remote [build cache](../../../05-lampiran/glosarium.md#build-cache), deteksi affected |
| **Setup awal** | Minimal (`nest generate app` / `library`) | Ringan (`pnpm-workspace.yaml` dan script root) | Sedang (`turbo.json` atau `nx.json` + CI) |
| **Keragaman stack** | Hanya proyek NestJS CLI | Netral framework (NestJS, worker, Express, SDK) | Netral framework (Nx punya plugin lintas bahasa) |
| **Isolasi dependency** | Lemah karena berbagi satu `dependencies` root | Kuat; mencegah phantom dependency | Kuat di atas pnpm workspace |
| **Build selektif** | Manual dengan skrip kustom | Bawaan via `pnpm --filter ...[origin/main]` | Otomatis hingga level task |
| **Kapan dipakai** | Tim kecil homogen NestJS | Proyek TS campuran seperti AntreRapi M3–M5 | Monorepo besar (> 10 package) |

**Nest monorepo mode** cepat terasa sempit di production karena seluruh app berbagi satu `dependencies` root. Saat membangun image Docker untuk `apps/notification-service`, sulit memastikan ia tidak ikut menarik dependency GraphQL atau Prisma milik `apps/api`. Simulator `payment-sim`, `whatsapp-sim`, dan aplikasi Express legacy juga tidak memakai Nest CLI.

**pnpm workspace** menjadi fondasi paling pas untuk AntreRapi. Content-addressable store menyimpan tiap versi package sekali di disk, sementara struktur `node_modules` non-datar mencegah *phantom dependency* (bug ketika app berhasil mengimpor package yang hanya ter-hoist dari app lain, lalu crash di container). Fitur Catalogs di `pnpm-workspace.yaml` menyatukan versi bersama (`typescript`, `vitest`, `zod`), dan `--filter ...[origin/main]` membangun hanya package berubah beserta dependent-nya.

> [!TIP]
> Pola yang paling sehat adalah memakai **pnpm workspace** sebagai fondasi manajemen package, lalu menambahkan **Turborepo** atau **Nx** saat jumlah package melewati ±10 unit atau waktu CI tanpa cache mulai mengganggu ritme merge tim.

**Turborepo** fokus pada kesederhanaan task pipeline dan remote caching melalui `turbo.json`, sedangkan **Nx** menawarkan code generator, `@nx/enforce-module-boundaries`, visualisasi graph, dan eksekusi terdistribusi dengan kurva belajar lebih tinggi. Untuk empat app dan tiga library, pnpm workspace plus `dependency-cruiser` memberi nilai tertinggi tanpa beban tooling berlebih.

### Merancang shared library yang bersih

Keberhasilan monorepo tidak ditentukan oleh seberapa banyak kode yang berhasil dipindahkan ke folder `libs/`, melainkan oleh seberapa tepat Anda menarik garis batas antar-library. Setiap library bersama menciptakan *coupling* (keterikatan): semakin banyak aplikasi yang bergantung pada satu library, semakin besar blast radius setiap perubahan di dalamnya. Karena itu, AntreRapi membagi shared layer ke dalam tiga package dengan tanggung jawab yang sempit dan disengaja.

```mermaid
flowchart LR
    API["apps/api"] --> CON["libs/contracts (DTO & Event Zod)"]
    WRK["apps/worker"] --> CON
    NOTIF["apps/notification-service"] --> CON
    API --> DOM["libs/domain-kit (Money, TimeRange)"]
    BIL["apps/billing-service"] --> DOM
    TEST["libs/testing (FakeClock, Fixture)"] -. "devOnly" .-> API
```

Mari kita bedah peran masing-masing library beserta apa yang secara tegas **dilarang** masuk ke dalamnya:

1. **`libs/contracts` — Bahasa bersama lintas batas proses.** Berisi skema [Zod](../../../05-lampiran/glosarium.md#zod) untuk envelope event NATS (`booking.confirmed`, `booking.rescheduled`, `billing.invoice.paid`), definisi tipe [DTO](../../../05-lampiran/glosarium.md#dto) yang benar-benar melintasi batas antar-service, dan konstanta nama subject/queue. Library ini tidak boleh membawa koneksi database, ORM entity (seperti tipe yang di-generate Prisma), modul HTTP NestJS, atau kredensial. Tujuannya agar `apps/notification-service` cukup tahu *bentuk pesan* yang diterimanya tanpa ikut terikat pada struktur tabel PostgreSQL milik `apps/api`.
2. **`libs/domain-kit` — Kernel domain murni bebas framework.** Berisi [value object](../../../05-lampiran/glosarium.md#value-object) dan utilitas deterministik yang tidak bergantung pada NestJS, Express, Prisma, maupun driver jaringan: misalnya `Money` (aritmetika rupiah utuh berbasis `bigint` agar terhindar dari galat floating-point), `TimeRange` (perhitungan irisan rentang waktu `[startsAt, blockedUntil)` lintas zona waktu `Asia/Jakarta`, `Asia/Makassar`, dan `Asia/Jayapura`), serta tipe `Result` untuk penanganan kegagalan bisnis eksplisit. Karena bebas framework, `libs/domain-kit` bisa dipakai di backend NestJS, script migrasi, maupun simulator lokal dengan beban startup hampir nol.
3. **`libs/testing` — Peralatan uji khusus development.** Berisi [fake](../../../05-lampiran/glosarium.md#fake) seperti `FakeClock`, factory pembuat data seed tenant fiktif, serta helper assertion kontrak. Library ini hanya boleh masuk ke `devDependencies` (`devOnly`). Jika sampai ikut tercantum di `dependencies` production, helper pengujian dan fixture data bisa membengkakkan container image serta—lebih parah lagi—membuka celah ketika skrip fake atau bypass autentikasi ikut ter-bundle ke lingkungan live.

Untuk menjaga agar batas library benar-benar ditegakkan oleh Node.js dan TypeScript (bukan sekadar kesepakatan lisan di Slack), setiap library wajib mendeklarasikan field `exports` di `package.json` sebagai public entrypoint tunggal. Pada Node.js modern, keberadaan `exports` mengaktifkan enkapsulasi ketat: upaya mengimpor subpath yang tidak didaftarkan di `exports` langsung ditolak runtime dengan `ERR_PACKAGE_PATH_NOT_EXPORTED`.

Berikut contoh ilustratif struktur `package.json` sebuah shared library (contoh konfigurasi untuk capstone M5, tidak ada sebagai subfolder terpisah di `./kode/`):

```json
{
  "name": "@antrerapi/contracts",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "import": "./dist/index.js"
    },
    "./events": {
      "types": "./dist/events/index.d.ts",
      "import": "./dist/events/index.js"
    }
  },
  "files": ["dist"]
}
```

Di sisi kompilasi TypeScript, **Project References** melengkapi enkapsulasi runtime tersebut. Dengan menyalakan `"composite": true` pada `tsconfig.json` setiap library dan mendaftarkan `"references": [{ "path": "../../libs/contracts" }]` di `apps/api/tsconfig.json`, compiler dapat dijalankan dengan mode `tsc -b`. TypeScript mencatat cap waktu serta hash deklarasi di file `.tsbuildinfo` dan membangun project mengikuti urutan topologis. Lebih penting lagi, jika perubahan internal di `libs/domain-kit` tidak mengubah signature publik `.d.ts`, TypeScript bisa melewatkan type-checking ulang pada dependent app yang berat.

### Menegakkan arah dependency satu arah dan deteksi siklus

Aturan arsitektur monorepo paling fundamental bersifat asimetris: **`apps/*` boleh mengimpor `libs/*`, namun `libs/*` dilarang keras mengimpor `apps/*`**, dan antar-library tidak boleh terbentuk siklus (`A -> B -> A`). Jika sebuah library bergantung balik pada `apps/api`, library tersebut otomatis kehilangan portabilitasnya—setiap aplikasi lain yang memakai library itu secara tidak langsung menarik seluruh aplikasi `api`.

Masalah kedua yang sama berbahayanya adalah circular dependency pada level package. Di dalam satu aplikasi NestJS, circular dependency antar-class kadang disembunyikan sementara dengan `forwardRef()`, walaupun itu sendiri sudah menjadi bau arsitektur. Di level **package workspace**, tidak ada `forwardRef()` yang menyelamatkan Anda: package manager dan build orchestrator membentuk DAG (*directed acyclic graph*) untuk menentukan urutan kompilasi. Begitu `libs/contracts` mengimpor `libs/domain-kit` sekaligus `libs/domain-kit` mengimpor `libs/contracts`, build dari nol (`clean build`) mengalami kebuntuan karena masing-masing menunggu file `.d.ts` milik lawannya selesai di-compile.

Di dalam proyek contoh `kode/antrerapi-monorepo/`, class `MonorepoGraphService` memodelkan dua pemeriksaan statis ini secara eksplisit. Pemeriksaan pertama memindai seluruh edge pada adjacency list `WorkspaceGraph` dan mencatat setiap ketergantungan dari prefix `libs/` menuju prefix `apps/`:

```typescript
// File: kode/antrerapi-monorepo/src/monorepo-graph.service.ts
  validateDependencyBoundaries(graph: WorkspaceGraph): string[] {
    const violations: string[] = [];
    for (const [pkg, deps] of Object.entries(graph)) {
      if (pkg.startsWith('libs/')) {
        for (const dep of deps) {
          if (dep.startsWith('apps/')) {
            violations.push(`${pkg} tidak boleh bergantung pada ${dep}`);
          }
        }
      }
    }
    return violations;
  }
```

Kompleksitas fungsi `validateDependencyBoundaries` adalah `O(V + E)` di mana `V` jumlah package dan `E` jumlah edge dependency. Di pipeline CI nyata, aturan semacam ini tidak cukup berhenti di `package.json`—ia perlu dipadukan dengan alat analisis statis tingkat file seperti `dependency-cruiser` (yang sudah diwajibkan pada capstone M3) atau aturan [linter](../../../05-lampiran/glosarium.md#linter) agar impor ilegal yang menyelip lewat path relatif tetap tertangkap meski tidak ditulis di `dependencies`.

Pemeriksaan kedua mendeteksi circular dependency menggunakan DFS (*depth-first search*) dengan dua himpunan terpisah: `visited` (semua node yang pernah dikunjungi sepanjang traversal) dan `stack` (node yang sedang aktif pada jalur rekursi saat ini):

```typescript
// File: kode/antrerapi-monorepo/src/monorepo-graph.service.ts
  detectCycles(graph: WorkspaceGraph): string[][] {
    const visited = new Set<string>();
    const stack = new Set<string>();
    const cycles: string[][] = [];

    const dfs = (node: string, path: string[]) => {
      visited.add(node);
      stack.add(node);
      for (const dep of graph[node] ?? []) {
        if (stack.has(dep)) {
          cycles.push([...path, dep]);
        } else if (!visited.has(dep)) {
          dfs(dep, [...path, dep]);
        }
      }
      stack.delete(node);
    };

    for (const node of Object.keys(graph)) {
      if (!visited.has(node)) {
        dfs(node, [node]);
      }
    }
    return cycles;
  }
```

Perhatikan mengapa satu himpunan `visited` saja tidak cukup: dalam graph berbentuk berlian (*diamond DAG*) seperti `apps/api -> libs/contracts -> libs/primitives` dan `apps/api -> libs/domain-kit -> libs/primitives`, node `libs/primitives` akan dikunjungi dua kali. Karena ia sudah keluar dari `stack` ketika jalur kedua tiba, kondisi `stack.has(dep)` bernilai `false` sehingga tidak memicu false positive. Siklus sejati hanya terjadi ketika sebuah edge menunjuk kembali ke node yang masih berada di jalur rekursi aktif (`stack`).

Sebagai catatan jujur soal edge case pada implementasi ringkas di atas: pertama, ketika sebuah siklus dimulai di tengah jalur (misalnya `apps/api -> libs/a -> libs/b -> libs/a`), nilai yang di-push `[...path, dep]` menyertakan prefix `apps/api` di depan siklus sebenarnya. Kedua, karena node yang sudah selesai diperiksa tetap ditandai di `visited`, beberapa siklus terpisah yang berbagi node penghubung tertentu tidak semuanya dilaporkan—hanya back-edge pertama yang ditemukan. Untuk gerbang CI yang cukup memblokir merge saat `cycles.length > 0`, perilaku ini sudah aman dan cepat (`O(V + E)`). Jika Anda ingin menampilkan seluruh *elementary cycle* dalam laporan audit arsitektur, gunakan algoritma Tarjan (*strongly connected components*) atau potong slice path mulai dari `path.indexOf(dep)`.

Perlu dicatat pula kasus *type-only circular import* di TypeScript (`import type { ... }`). Meski runtime Node.js menghapus impor tipe saat kompilasi sehingga tidak crash saat dieksekusi, di level package TypeScript tetap memperlakukan `references` siklik sebagai error arsitektur. Jadi solusi terbaik saat dua library tampak saling membutuhkan tipe adalah mengekstrak tipe dasar bersama ke library ketiga yang berada di lapisan lebih bawah, bukan mencari celah di bundler.

### Build selektif, graph affected, dan kontrak event bersama

Nilai ekonomi terbesar dari monorepo yang sehat muncul di pipeline CI/CD. Tanpa build selektif, mengganti satu kalimat template WhatsApp di `apps/notification-service` memaksa GitHub Actions menjalankan build, unit test, dan push container image untuk empat aplikasi. Dengan build selektif, pipeline hanya bekerja pada app yang benar-benar terdampak oleh diff Git.

```mermaid
flowchart LR
    DIFF["Git diff (origin/main..HEAD)"] --> MAP["Peta file ke package berubah"]
    MAP --> REV["Reverse transitive closure di WorkspaceGraph"]
    REV --> FLT{"Ada apps/* terdampak?"}
    FLT -->|Ya: hanya notification-service| B1["Build & deploy notification-service"]
    FLT -->|Ya: libs/contracts berubah| B2["Build & deploy api, worker, notification-service"]
    FLT -->|Tidak: hanya docs| SKIP["Lewati deploy container"]
```

Logika penentuan app terdampak bekerja berlawanan arah dari dependency. Jika `apps/api` bergantung pada `libs/contracts`, maka perubahan di `libs/contracts` merambat naik ke `apps/api`. Di `MonorepoGraphService`, proses *reverse transitive closure* ini ditulis memakai loop fixpoint hingga tidak ada lagi package baru yang ikut kotor (`dirty`):

```typescript
// File: kode/antrerapi-monorepo/src/monorepo-graph.service.ts
  computeAffectedApps(graph: WorkspaceGraph, changedPackages: string[]): string[] {
    const changed = new Set(changedPackages);
    let added = true;
    while (added) {
      added = false;
      for (const [pkg, deps] of Object.entries(graph)) {
        if (!changed.has(pkg) && deps.some((d) => changed.has(d))) {
          changed.add(pkg);
          added = true;
        }
      }
    }
    return Array.from(changed).filter((pkg) => pkg.startsWith('apps/')).sort();
  }
```

Algoritma fixpoint ini mudah dibaca dan kebal terhadap infinite loop meskipun graph kebetulan mengandung siklus (karena setiap iterasi hanya menambahkan node baru ke `Set` `changed`). Dari sisi kompleksitas, worst-case untuk rantai library sedalam `V` adalah `O(V × (V + E))`. Untuk workspace berukuran puluhan package (seperti AntreRapi), angka ini berjalan dalam mikrodetik. Saat workspace membengkak menjadi ratusan package, ubahlah graph menjadi reverse adjacency list (`dep -> dependents[]`) lalu lakukan BFS mulai dari `changedPackages` agar kompleksitas turun menjadi `O(V + E)`.

Satu detail operasional penting: resolver package saja **tidak cukup** menangkap perubahan konfigurasi root. Ketika seorang developer memodifikasi `pnpm-lock.yaml`, `tsconfig.json` dasar, versi Node.js di `.nvmrc`, atau `Dockerfile` template bersama, tidak ada file di dalam `apps/*` maupun `libs/*` yang tersentuh, namun hampir seluruh app berpotensi berubah perilakunya. Pipeline CI harus memperlakukan perubahan file root global tersebut sebagai *blast radius penuh* yang memicu build ulang semua aplikasi.

Sementara build selektif menjaga kecepatan rilis, shared contract menjaga agar app yang di-deploy secara terpisah tetap bisa berkomunikasi tanpa crash. Pada arsitektur event-driven AntreRapi, setiap pesan NATS dibungkus envelope standar yang divalidasi oleh `SharedEventEnvelopeSchema` berbasis Zod:

```typescript
// File: kode/antrerapi-monorepo/src/monorepo-graph.service.ts
export const SharedEventEnvelopeSchema = z.object({
  eventId: z.string().min(10),
  type: z.string().regex(/^[a-z]+\.[a-z0-9.-]+$/),
  version: z.number().int().positive(),
  tenantId: z.string().min(1),
  occurredAt: z.string().datetime(),
  payload: z.record(z.string(), z.unknown()),
});
```

Dan parsing-nya di service membungkus kegagalan validasi menjadi HTTP `400 Bad Request` lewat `BadRequestException`:

```typescript
// File: kode/antrerapi-monorepo/src/monorepo-graph.service.ts
  parseSharedEventEnvelope(input: unknown) {
    const parsed = SharedEventEnvelopeSchema.safeParse(input);
    if (!parsed.success) {
      throw new BadRequestException('Event envelope tidak sesuai kontrak libs/contracts');
    }
    return parsed.data;
  }
```

Mengapa validasi runtime dengan Zod ini tetap penting padahal TypeScript sudah memeriksa tipe saat kompilasi? Karena TypeScript lenyap saat runtime. Saat `apps/api` sudah di-deploy ke versi baru sementara `apps/worker` masih berjalan di versi lama—atau saat ada pesan basi yang mengendap di queue/outbox sebelum deployment—payload yang diterima consumer adalah data `unknown` dari jaringan. Field `eventId` menjamin idempotency di sisi consumer (consumer mencatat `eventId` yang sudah diproses agar pengiriman ulang tidak menggandakan pesan WhatsApp). Field `type` mengikuti konvensi `{context}.{event}` berhuruf kecil (misalnya `booking.confirmed`), sementara `version` bertipe integer positif memberi ruang evolusi skema yang terkendali: penambahan field opsional bersifat *backward-compatible*, sedangkan penghapusan atau perubahan tipe field wajib menaikkan `version` dan dirilis dengan pola expand/contract (consumer mendukung versi lama dan baru lebih dulu sebelum producer beralih ke versi baru).

### Distribusi, versioning, dan batas offline vs live

Di dalam satu monorepo privat, tim jarang perlu mem-publish `libs/contracts` atau `libs/domain-kit` ke npm registry internal. Protokol `workspace:*` dari pnpm menautkan dependency langsung ke folder lokal saat development, sehingga perubahan langsung aktif tanpa siklus publish manual. Baru ketika shared library harus dipakai oleh **repository di luar monorepo** (misalnya SDK publik untuk mitra eksternal atau mobile app di repo terpisah), barulah Anda menerapkan [semantic versioning](../../../05-lampiran/glosarium.md#semantic-versioning) dan automasi rilis seperti Changesets untuk mem-publish versi ter-tag ke private registry.

Untuk deployment container (Docker) per aplikasi, jebakan terbesar di monorepo adalah menyalin seluruh folder repository ke dalam build context lalu menjalankan `pnpm install` penuh untuk setiap image. Hal itu membuang cache layer Docker dan memperbesar ukuran image. Strategi yang rapi di pnpm workspace adalah memakai `pnpm deploy --filter @antrerapi/notification-service --prod /out` (atau `turbo prune @antrerapi/notification-service --docker` bila sudah memakai Turborepo) di tahap builder multi-stage sehingga image akhir hanya berisi artefak `dist/` serta dependency production milik satu aplikasi tersebut.

Perlu ditegaskan batas proyek contoh di modul ini: **`kode/antrerapi-monorepo/` adalah aplikasi simulasi tata kelola monorepo NestJS 12 yang berjalan offline**, bukan multi-package workspace lengkap dengan empat container dan broker NATS aktif. Seluruh pemeriksaan batas layer, deteksi siklus, kalkulasi affected apps, dan validasi envelope dijalankan di memori terhadap payload JSON `WorkspaceGraph` dan diuji memakai Vitest + Supertest tanpa membutuhkan Docker, PostgreSQL, Redis, maupun Git remote. Pendekatan ini memungkinkan Anda menguji setiap aturan arsitektur secara deterministik dalam hitungan milidetik sebelum menerapkannya ke repository capstone AntreRapi M5 yang sesungguhnya.

## Praktik

Pada bagian ini kita menelusuri seluruh file nyata di folder `kode/antrerapi-monorepo/` dan empat latihan mandiri di `solusi/`, lalu menjalankannya di PowerShell untuk memverifikasi hasil aktual.

### Langkah 1 · Memahami struktur dan konfigurasi TypeScript ESM

Struktur folder modul ini disusun sebagai berikut:

```text
52-monorepo-dan-shared-library/
├── README.md
├── kode/
│   ├── uji.ps1
│   └── antrerapi-monorepo/
│       ├── package.json
│       ├── pnpm-lock.yaml
│       ├── tsconfig.json
│       ├── tsconfig.build.json
│       ├── vitest.config.ts
│       ├── src/
│       │   ├── app.module.ts
│       │   ├── main.ts
│       │   ├── monorepo-graph.service.ts
│       │   └── monorepo.controller.ts
│       └── test/
│           └── monorepo.spec.ts
└── solusi/
    ├── latihan-1/   # affected-apps.test.ts + README.md
    ├── latihan-2/   # workspace-cycle-detector.test.ts + README.md
    ├── latihan-3/   # shared-layer-boundary.test.ts + README.md
    └── latihan-4/   # shared-contract-envelope.test.ts + README.md
```

Seluruh versi dependency di `kode/antrerapi-monorepo/package.json` di-pin secara eksplisit tanpa karakter range (`^` atau `~`) agar build deterministik di setiap mesin:

```json
{
  "name": "antrerapi-monorepo",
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

Perhatikan `"type": "module"` yang menandakan project ini berjalan dalam mode [ESM](../../../05-lampiran/glosarium.md#esm) murni dengan NestJS `12.6.3`, Zod `4.6.7`, TypeScript `7.0.2`, dan Vitest `5.1.2`. Field `"packageManager": "pnpm@10.15.0"` memastikan Corepack atau tooling CI mengetahui versi pnpm persis yang digunakan saat menyusun `pnpm-lock.yaml`.

Konfigurasi di `kode/antrerapi-monorepo/tsconfig.json` mengaktifkan mode strict dan resolusi modul `nodenext`:

```json
{
  "compilerOptions": {
    "target": "es2024",
    "module": "nodenext",
    "moduleResolution": "nodenext",
    "outDir": "./dist",
    "rootDir": ".",
    "strict": true,
    "noImplicitOverride": true,
    "experimentalDecorators": true,
    "emitDecoratorMetadata": true,
    "skipLibCheck": true,
    "esModuleInterop": true,
    "types": ["node"]
  },
  "include": ["src/**/*.ts", "test/**/*.ts", "vitest.config.ts"]
}
```

Sementara `kode/antrerapi-monorepo/tsconfig.build.json` mempersempit `rootDir` dan `include` ke `./src` saja agar file pengujian di `test/` tidak ikut masuk ke folder artefak production `dist/`:

```json
{
  "extends": "./tsconfig.json",
  "compilerOptions": {
    "rootDir": "./src",
    "outDir": "./dist"
  },
  "include": ["src/**/*.ts"],
  "exclude": ["test", "dist", "node_modules"]
}
```

Untuk menjalankan test NestJS yang bergantung pada decorator metadata (`emitDecoratorMetadata`), `vitest.config.ts` memasang plugin `unplugin-swc` dengan target modul ES6 karena transpiler default esbuild/oxc tidak memancarkan metadata tipe constructor untuk DI container NestJS:

```typescript
// File: kode/antrerapi-monorepo/vitest.config.ts
import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [
    swc.vite({
      module: { type: 'es6' },
    }),
  ],
  test: {
    include: ['test/**/*.spec.ts'],
  },
});
```

### Langkah 2 · Meninjau layanan graph dan kontrak di `MonorepoGraphService`

File `src/monorepo-graph.service.ts` menyimpan empat operasi inti yang dipakai controller maupun pengujian langsung: `validateDependencyBoundaries`, `detectCycles`, `computeAffectedApps`, dan `parseSharedEventEnvelope`. Seluruhnya menerima `WorkspaceGraph` yang didefinisikan sebagai `Record<string, string[]>`, yaitu peta dari nama package ke array package yang di-import-nya.

Pada bagian atas file, `SharedEventEnvelopeSchema` memakai `z.string().datetime()` untuk memastikan `occurredAt` berformat ISO 8601 UTC yang sah, `z.string().regex(/^[a-z]+\.[a-z0-9.-]+$/)` untuk format subject NATS `{context}.{event}`, `z.number().int().positive()` untuk versi kontrak mulai dari `1`, serta `z.record(z.string(), z.unknown())` untuk `payload` agar metadata envelope dapat diperiksa tanpa mengunci detail bisnis tiap bounded context. Di sistem nyata, tiap consumer melanjutkan parsing field `payload` menggunakan skema spesifik event (misalnya `BookingConfirmedPayloadSchema` untuk `booking.confirmed`).

### Langkah 3 · Meninjau HTTP layer dan wiring NestJS

`MonorepoController` mengekspos dua endpoint `POST` yang memanggil `MonorepoGraphService`:

```typescript
// File: kode/antrerapi-monorepo/src/monorepo.controller.ts
import { Body, Controller, Post } from '@nestjs/common';
import { MonorepoGraphService, type WorkspaceGraph } from './monorepo-graph.service.js';

@Controller('monorepo')
export class MonorepoController {
  constructor(private readonly service: MonorepoGraphService) {}

  @Post('affected')
  affected(@Body() body: { graph: WorkspaceGraph; changedPackages: string[] }) {
    return {
      violations: this.service.validateDependencyBoundaries(body.graph),
      cycles: this.service.detectCycles(body.graph),
      affectedApps: this.service.computeAffectedApps(body.graph, body.changedPackages),
    };
  }

  @Post('envelope/validate')
  validateEnvelope(@Body() body: unknown) {
    return this.service.parseSharedEventEnvelope(body);
  }
}
```

Perhatikan tiga hal teknis pada file tersebut:

1. **Ekstensi `.js` pada impor lokal** (`./monorepo-graph.service.js`) wajib ditulis karena kombinasi `"type": "module"` dan `"moduleResolution": "nodenext"` mengikuti aturan resolusi ESM resmi Node.js.
2. **Status HTTP default `@Post()` di NestJS adalah `201 Created`.** Itu sebabnya pengujian `monorepo.spec.ts` memeriksa `expect(res.status).toBe(201)`. Pada endpoint query murni seperti `/monorepo/affected` atau `/monorepo/envelope/validate` di API production, tim biasanya menambahkan `@HttpCode(200)` agar semantik HTTP lebih akurat.
3. **Validasi runtime pada `/monorepo/affected` belum dipasang.** Tipe parameter `body: { graph: WorkspaceGraph; changedPackages: string[] }` hanya berlaku saat compile time. Berbeda dengan `/monorepo/envelope/validate` yang sudah aman karena melewati `SharedEventEnvelopeSchema.safeParse`, endpoint `/monorepo/affected` di aplikasi production wajib diberi pipe validasi Zod agar request tanpa `graph` tidak memicu `TypeError` (`500`).

Wiring modul di `src/app.module.ts` mendaftarkan controller dan mengekspor `MonorepoGraphService`, sementara `src/main.ts` memakai guard `if (import.meta.url === ...)` sehingga file entrypoint tetap aman bila kebetulan di-import oleh test runner:

```typescript
// File: kode/antrerapi-monorepo/src/app.module.ts
import { Module } from '@nestjs/common';
import { MonorepoGraphService } from './monorepo-graph.service.js';
import { MonorepoController } from './monorepo.controller.js';

@Module({
  controllers: [MonorepoController],
  providers: [MonorepoGraphService],
  exports: [MonorepoGraphService],
})
export class AppModule {}
```

### Langkah 4 · Membaca pengujian otomatis di Vitest dan Supertest

File `test/monorepo.spec.ts` menjalankan dua skenario: skenario HTTP end-to-end dengan Supertest untuk graph yang bersih dan event envelope valid, serta skenario unit langsung pada `MonorepoGraphService` untuk graph yang melanggar batas layer sekaligus membentuk siklus antara `libs/contracts` dan `libs/domain-kit`:

```typescript
// File: kode/antrerapi-monorepo/test/monorepo.spec.ts
  it('menghitung affected apps dan memvalidasi kontrak envelope bersama', async () => {
    const graph = {
      'apps/api': ['libs/contracts', 'libs/domain-kit'],
      'apps/worker': ['libs/contracts'],
      'apps/billing-service': ['libs/domain-kit'],
      'libs/contracts': [],
      'libs/domain-kit': [],
    };

    const res = await request(app.getHttpServer())
      .post('/monorepo/affected')
      .send({ graph, changedPackages: ['libs/contracts'] });

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      violations: [],
      cycles: [],
      affectedApps: ['apps/api', 'apps/worker'],
    });

    const envRes = await request(app.getHttpServer())
      .post('/monorepo/envelope/validate')
      .send({
        eventId: '01JF8Z6Q4M9W2C7T5R3N1K0BXA',
        type: 'booking.confirmed',
        version: 1,
        tenantId: 't-1',
        occurredAt: '2026-12-10T02:15:00Z',
        payload: { bookingId: 'b-1' },
      });
    expect(envRes.status).toBe(201);
    expect(envRes.body.type).toBe('booking.confirmed');
  });

  it('mendeteksi pelanggaran layer dan circular dependency', () => {
    const badGraph = {
      'libs/contracts': ['apps/api', 'libs/domain-kit'],
      'libs/domain-kit': ['libs/contracts'],
      'apps/api': ['libs/contracts'],
    };
    expect(service.validateDependencyBoundaries(badGraph)).toHaveLength(1);
    expect(service.detectCycles(badGraph).length).toBeGreaterThan(0);
  });
```

Perhatikan bagaimana skenario pertama membuktikan manfaat build selektif secara nyata: saat hanya `libs/contracts` yang berubah, `apps/billing-service` **tidak** masuk daftar `affectedApps` karena ia hanya bergantung pada `libs/domain-kit`.

### Menjalankan dan menguji

Dari folder modul `03-nestjs/bagian-7-topik-khusus/52-monorepo-dan-shared-library`, jalankan skrip `kode/uji.ps1` di PowerShell. Skrip ini mengeksekusi `pnpm install --frozen-lockfile`, `pnpm run build`, `pnpm run typecheck`, dan `pnpm test` secara berurutan dengan `$ErrorActionPreference = 'Stop'`:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Hasil yang diharapkan:

```text
Lockfile is up to date, resolution step is skipped
Already up to date

Done in 918ms using pnpm v10.15.0

> antrerapi-monorepo@0.1.0 build ...\kode\antrerapi-monorepo
> tsc -p tsconfig.build.json

> antrerapi-monorepo@0.1.0 typecheck ...\kode\antrerapi-monorepo
> tsc --noEmit

> antrerapi-monorepo@0.1.0 test ...\kode\antrerapi-monorepo
> vitest run

 RUN  v5.1.2 .../kode/antrerapi-monorepo

 ✓ test/monorepo.spec.ts (2 tests) 309ms

 Test Files  1 passed (1)
      Tests  2 passed (2)
   Duration  1.33s

LULUS antrerapi-monorepo
```

Jika Anda melihat peringatan `Ignored build scripts: @swc/core` dari pnpm v10 pada mesin baru, hal itu wajar selama `@swc/core` sudah memakai binary prebuilt yang sesuai platform Anda; untuk mengizinkan skrip build secara eksplisit bila diperlukan, jalankan `pnpm approve-builds` di dalam folder proyek.

Setelah proyek utama lulus, jalankan keempat test solusi secara langsung menggunakan runner bawaan Node.js 26 (mendukung eksekusi TypeScript native tanpa transpiler tambahan):

```powershell
node --test .\solusi\latihan-1\affected-apps.test.ts .\solusi\latihan-2\workspace-cycle-detector.test.ts .\solusi\latihan-3\shared-layer-boundary.test.ts .\solusi\latihan-4\shared-contract-envelope.test.ts
```

Hasil yang diharapkan:

```text
▶ Latihan 1 — Affected Apps Resolver
  ✔ hanya memilih app yang terdampak perubahan library (0.8827ms)
✔ Latihan 1 — Affected Apps Resolver (1.5716ms)
▶ Latihan 2 — Workspace Cycle Detector
  ✔ mendeteksi siklus antar-library (0.5326ms)
✔ Latihan 2 — Workspace Cycle Detector (1.2067ms)
▶ Latihan 3 — Shared Layer Boundary
  ✔ melarang libs/* mengimpor apps/* (0.8957ms)
✔ Latihan 3 — Shared Layer Boundary (1.65ms)
▶ Latihan 4 — Shared Contract Envelope
  ✔ menerima envelope valid dan menolak versi atau type tidak valid (0.511ms)
✔ Latihan 4 — Shared Contract Envelope (1.0993ms)
ℹ tests 4
ℹ suites 4
ℹ pass 4
ℹ fail 0
ℹ duration_ms 143.8078
```

## Konvensi & best practice production

Di tim backend profesional, disiplin monorepo dijaga lewat otomasi, bukan mengandalkan ketelitian reviewer saat membaca pull request:

- **Satu public entrypoint per library via `exports`.** Setiap package di `libs/*` hanya mengekspos API publik lewat `package.json` `exports` dan file barrel `src/index.ts` yang kurasi isinya disengaja. Hindari *catch-all* re-export (`export * from './internal/...'`) yang membocorkan helper privat.
- **Kunci dependency bersama dengan pnpm Catalogs dan `--frozen-lockfile`.** Di CI, selalu jalankan `pnpm install --frozen-lockfile` agar lockfile yang tidak sinkron langsung menggagalkan pipeline alih-alih diam-diam mengunduh versi minor baru. Kelompokkan versi `typescript`, `zod`, `vitest`, dan `@nestjs/*` di bagian `catalog:` pada `pnpm-workspace.yaml` agar tidak muncul dua versi berbeda di workspace.
- **Pasang gerbang batas arsitektur di CI.** Gabungkan aturan `exports` Node.js dengan `dependency-cruiser` (atau ESLint `no-restricted-imports` / Nx module boundaries) untuk memastikan tiga hal di setiap PR: tidak ada impor dari `libs/*` ke `apps/*`, tidak ada impor silang ke file internal package lain, dan nol circular dependency.
- **Perlakukan file root sebagai trigger build penuh.** Konfigurasi pipeline GitHub Actions harus mengenali perubahan pada `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `tsconfig.base.json`, dan skrip CI global untuk memicu build dan test seluruh app, bukan hanya filter affected.
- **Jangan menciptakan satu `libs/utils` atau `libs/common` raksasa.** Library "tempat sampah" seperti `common` cepat berubah menjadi sumber coupling terparah di monorepo: setiap perubahan satu helper kecil memaksa seluruh app di-build dan di-deploy ulang. Pecah library berdasarkan *alasan berubah* (kontrak protokol, kernel domain murni, peralatan uji).
- **Sediakan `CODEOWNERS` untuk shared library.** Karena perubahan di `libs/contracts` dan `libs/domain-kit` memengaruhi banyak app sekaligus, lindungi folder tersebut dengan review wajib dari tech lead atau pemilik domain terkait.
- **Pisahkan kontrak dari implementasi framework.** Sebelum menambahkan dependency baru ke `libs/contracts`, tanyakan: "Apakah simulator Express atau worker ringan benar-benar butuh dependency ini?" Jika jawabannya tidak, dependency itu salah tempat.

> [!IMPORTANT]
> **Di production:** Jangan menaruh entity ORM atau konfigurasi database di `libs/contracts`. Perubahan schema internal satu service tidak boleh memaksa service lain ikut recompile.

## Kesalahan umum (anti-pattern)

Berikut empat kesalahan nyata yang sering muncul saat tim mulai membangun monorepo NestJS, beserta akibat dan perbaikannya.

### 1. Menaruh entity ORM atau client database di `libs/contracts`

```typescript
// Pseudo-code, tidak untuk dijalankan (salah)
// libs/contracts/src/booking-event.ts
import { Prisma } from '@prisma/client';

export interface BookingConfirmedEvent {
  booking: Prisma.BookingGetPayload<{ include: { customer: true; staff: true } }>;
}
```

Akibatnya: setiap kali `apps/api` menambah satu kolom internal baru (misalnya `internalAuditNote`) pada tabel `booking` di `schema.prisma`, seluruh consumer seperti `apps/notification-service` ikut terikat pada schema database privat `apps/api`, wajib memasang `@prisma/client` dan menjalankan `prisma generate`, serta berpotensi membocorkan kolom sensitif pelanggan ke payload event NATS.

```typescript
// Pseudo-code, tidak untuk dijalankan (benar)
// libs/contracts/src/booking-event.ts
import { z } from 'zod';

export const BookingConfirmedPayloadSchema = z.object({
  bookingId: z.string().uuid(),
  startsAt: z.string().datetime(),
  customerId: z.string().uuid(),
});
```

### 2. Impor relatif menembus entrypoint `exports` library

```typescript
// Pseudo-code, tidak untuk dijalankan (salah)
// apps/billing-service/src/invoice.service.ts
import { roundRupiahInternal } from '../../../libs/domain-kit/src/internal/money-math';
```

Akibatnya: impor relatif melewati batas public API di `package.json` (`exports`), mengikat `apps/billing-service` langsung pada struktur folder internal `libs/domain-kit`, menggagalkan build ketika image Docker dipangkas per package, serta mengacaukan deteksi package terdampak pada tooling seperti pnpm `--filter`, Turborepo, atau Nx.

```typescript
// Pseudo-code, tidak untuk dijalankan (benar)
// apps/billing-service/src/invoice.service.ts
import { Money } from '@antrerapi/domain-kit';
```

> [!WARNING]
> **Jebakan:** Mengimpor file internal library secara relatif (`../../libs/domain-kit/src/internal`) memotong public entrypoint `package.json` (`exports`) dan mengacaukan deteksi affected package di CI.

### 3. Circular dependency antar-shared library

```typescript
// Pseudo-code, tidak untuk dijalankan (salah)
// Graph dependency: libs/contracts <-> libs/domain-kit
const workspaceGraph = {
  'libs/contracts': ['libs/domain-kit'],
  'libs/domain-kit': ['libs/contracts'],
  'apps/api': ['libs/contracts'],
};
```

Akibatnya: build dari kondisi bersih (`tsc -b`) tidak dapat menentukan urutan kompilasi yang valid, `.d.ts` saling menunggu satu sama lain, dan perubahan kecil di satu library memicu invalidasi cache serta rebuild berulang di kedua package.

```typescript
// Pseudo-code, tidak untuk dijalankan (benar)
// Pisahkan arah dependency secara tegas menjadi DAG satu arah
const workspaceGraph = {
  'libs/domain-kit': [],
  'libs/contracts': ['libs/domain-kit'],
  'apps/api': ['libs/contracts', 'libs/domain-kit'],
};
```

### 4. Memasukkan `libs/testing` ke `dependencies` production

```json
{
  "name": "@antrerapi/api",
  "dependencies": {
    "@antrerapi/contracts": "workspace:*",
    "@antrerapi/domain-kit": "workspace:*",
    "@antrerapi/testing": "workspace:*"
  }
}
```

Akibatnya: helper pengujian seperti `FakeClock` dan factory seed tenant ikut ter-deploy di dalam container production lewat `pnpm deploy --prod`. Ukuran image membengkak, dan lebih berbahaya lagi, risiko programmer tidak sengaja mengimpor fixture atau fake credential di jalur runtime production meningkat tajam.

Pindahkan `@antrerapi/testing` ke `devDependencies`:

```json
{
  "name": "@antrerapi/api",
  "dependencies": {
    "@antrerapi/contracts": "workspace:*",
    "@antrerapi/domain-kit": "workspace:*"
  },
  "devDependencies": {
    "@antrerapi/testing": "workspace:*"
  }
}
```

## Di dunia nyata

Pada **AntreRapi (PT Antre Rapi Nusantara)** di Bandung, tim engineering memulai produk dari satu aplikasi monolith NestJS di milestone M1 dan M2 agar kecepatan rilis ke tenant awal (`salon-melati`, `kumis-rapi`, `klinik-senja`) maksimal. Memecah repository menjadi banyak repo atau memasang orchestrator kompleks pada tahap ini hanya akan memperlambat iterasi fitur booking dan billing.

Transisi menuju monorepo berbasis **pnpm workspace** baru terjadi saat tim mengekstrak `notification-service` dan `billing-service` di M3 serta mengelola `payment-sim`, `whatsapp-sim`, dan prototipe Express legacy pada M5. Dengan empat aplikasi dan tiga shared library (`contracts`, `domain-kit`, `testing`), masalah nyata sehari-hari yang paling terasa adalah waktu CI dan risiko drift kontrak event NATS. Saat tim meluncurkan pembaruan template pengingat WhatsApp di `apps/notification-service`, deployment selektif menjaga `apps/api` dan `apps/billing-service` tetap tidak disentuh, menghindari restart instance API yang tidak perlu di jam ramai booking. Sebaliknya, ketika kontrak `booking.confirmed` di `libs/contracts` mendapat field baru, satu pull request memperbarui producer, consumer, serta [contract test](../../../05-lampiran/glosarium.md#contract-test) sekaligus, dan pipeline otomatis membangun ulang seluruh app yang bergantung padanya.

Kapan tim AntreRapi perlu naik kelas dari pnpm workspace murni ke Turborepo atau Nx? Bukan karena tren, melainkan ketika metrik operasional memberi sinyal jelas: misalnya jumlah package sudah melebihi 10–15 unit (bertambah web dashboard, worker analitik, SDK partner, dan package konfigurasi bersama), atau waktu CI rata-rata per pull request mulai melewati 8–10 menit karena build serta test berulang tanpa remote cache.

## Latihan

Kerjakan keempat latihan berikut secara mandiri tanpa melihat isi folder `solusi/`. Masing-masing solusi menggunakan `node:test` dan `node:assert/strict` sehingga bisa dijalankan langsung dengan `node --test <NamaFile>.test.ts`.

1. **[Dasar] Affected Apps Resolver** — Implementasikan fungsi `affectedApps(graph, changed)` yang menerima adjacency list dependency workspace serta daftar package berubah, lalu mengembalikan array terurut berisi hanya package berawalan `apps/` yang terdampak secara langsung maupun transitif. Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md).
   - *Kriteria selesai:* `node --test .\solusi\latihan-1\affected-apps.test.ts` lulus; saat `libs/domain-kit` berubah pada graph contoh, hanya `['apps/billing-service']` yang dikembalikan (tidak menyertakan `apps/api` maupun `apps/notification-service` yang hanya bergantung pada `libs/contracts`).
2. **[Menengah] Workspace Cycle Detector** — Implementasikan fungsi `hasCycle(graph)` berbasis DFS dengan himpunan `visited` dan `stack` untuk mendeteksi circular dependency pada graph package workspace sebelum proses build dimulai. Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md).
   - *Kriteria selesai:* `node --test .\solusi\latihan-2\workspace-cycle-detector.test.ts` lulus; graph siklik `libs/a <-> libs/b` mengembalikan `true` sedangkan DAG `apps/api -> libs/a` mengembalikan `false`.
3. **[Menengah] Shared Layer Boundary** — Implementasikan fungsi `findBoundaryViolations(graph)` yang mengembalikan daftar pelanggaran berformat `"<pkg>-><dep>"` setiap kali package di `libs/*` bergantung pada package di `apps/*`. Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md).
   - *Kriteria selesai:* `node --test .\solusi\latihan-3\shared-layer-boundary.test.ts` lulus; graph yang berisi `libs/domain-kit -> apps/api` menghasilkan `['libs/domain-kit->apps/api']` sementara arah sah `apps/api -> libs/domain-kit` diabaikan.
4. **[Tantangan] Shared Contract Envelope** — Implementasikan fungsi `isValidEnvelope(evt)` untuk memvalidasi empat field inti envelope event NATS lintas service: `eventId` (string minimal 10 karakter), `type` (pola `/^[a-z]+\.[a-z0-9.-]+$/`), `version` (number `>= 1`), dan `tenantId` (string tidak kosong). Sebagai pembanding, versi Zod lengkap `SharedEventEnvelopeSchema` di `kode/antrerapi-monorepo/src/monorepo-graph.service.ts` menambahkan pemeriksaan `occurredAt` (format ISO datetime) dan `payload` (object record) serta memastikan `version` berupa integer positif. Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md).
   - *Kriteria selesai:* `node --test .\solusi\latihan-4\shared-contract-envelope.test.ts` lulus; envelope valid `booking.confirmed` mengembalikan `true`, sedangkan envelope dengan `eventId` terlalu pendek, `type` huruf kapital, `version: 0`, dan `tenantId` kosong mengembalikan `false`.

## Ringkasan

- Pilih orchestrator sesuai skala: Nest monorepo mode untuk tim kecil homogen NestJS, **pnpm workspace** untuk proyek TS campuran seperti AntreRapi M3–M5, dan **Turborepo/Nx** saat waktu CI menuntut remote build cache.
- Pisahkan shared library berdasarkan alasan berubah: `libs/contracts` (skema Zod bebas ORM/DB), `libs/domain-kit` (value object murni bebas framework), dan `libs/testing` (`devDependencies` saja).
- Tegakkan batas publik lewat `exports` di `package.json`, isolasi `node_modules` pnpm, serta TypeScript Project References (`composite` + `tsc -b`).
- Jaga arah dependency satu arah (`apps/* -> libs/*`) dan bebas siklus; validasi otomatis dengan DFS dan `dependency-cruiser` di CI.
- Gunakan reverse transitive closure untuk build/deploy selektif, namun anggap perubahan file root (`pnpm-lock.yaml`, `tsconfig.base.json`) sebagai trigger build penuh.
- Validasi runtime envelope event (`eventId`, `type`, `version`, `tenantId`, `occurredAt`, `payload`) dengan Zod untuk mencegah crash akibat perbedaan versi producer dan consumer.
- Project `kode/antrerapi-monorepo/` adalah simulasi offline NestJS 12 (Vitest 5, Supertest, Zod 4) tanpa koneksi broker NATS atau CI live.

## Referensi resmi

- [NestJS Documentation — CLI Workspaces (Monorepo Mode)](https://docs.nestjs.com/cli/monorepo)
- [pnpm Documentation — Workspaces](https://pnpm.io/workspaces)
- [pnpm Documentation — Filtering](https://pnpm.io/filtering)
- [Turborepo Documentation — Running Tasks](https://turborepo.dev/docs/crafting-your-repository/running-tasks)
- [Nx Documentation — Run Only Affected Projects](https://nx.dev/ci/features/affected)
- [TypeScript Handbook — Project References](https://www.typescriptlang.org/docs/handbook/project-references.html)
- [Node.js Documentation — Package Entry Points (`exports`)](https://nodejs.org/api/packages.html)
- [Zod — TypeScript-first Schema Validation](https://zod.dev)
- [dependency-cruiser — Validate and Visualize Dependencies](https://github.com/sverweij/dependency-cruiser)

## Checkpoint capstone

Terapkan konsep modul ini ke [Capstone SaaS Booking (M5)](../../capstone-saas-booking/README.md):

- [ ] Repository capstone memakai `pnpm-workspace.yaml` dengan empat app (`apps/api`, `apps/worker`, `apps/notification-service`, `apps/billing-service`) dan tiga shared library (`libs/contracts`, `libs/domain-kit`, `libs/testing`).
- [ ] Setiap library mendeklarasikan public entrypoint lewat `exports` di `package.json`, bebas impor menuju `apps/*`, dan tidak memuat entity ORM maupun konfigurasi database di `libs/contracts`.
- [ ] `libs/testing` hanya tercantum pada `devDependencies` dan tidak ikut masuk ke image Docker production.
- [ ] Pipeline CI mendeteksi circular dependency serta pelanggaran batas layer, dan hanya membangun ulang serta men-deploy app yang terdampak perubahan (kecuali saat konfigurasi root global berubah).

---

← [51 · Node.js internals](../51-nodejs-internals/README.md) · [Bagian VII](../README.md) · [Silabus](../../../SILABUS.md) · [53 · Serverless NestJS](../53-serverless-nestjs/README.md) →
