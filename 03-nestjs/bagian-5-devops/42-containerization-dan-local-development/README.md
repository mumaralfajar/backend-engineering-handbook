# Modul 42 — Containerization & Local Development di NestJS

> **Track:** NestJS (TypeScript) · **Bagian V:** DevOps & operasi · **Level:** Menengah · **Estimasi:** ±5 jam
>
> **Prasyarat:** [Modul 41 · Performance & Scalability](../../bagian-4-arsitektur/41-performance-dan-scalability/README.md), konsep dasar di [F08 · Docker dasar](../../../00-fondasi/F08-docker-dasar/README.md), dan service dari [infra](../../../infra/README.md) (saat menjalankan orkestrasi lokal penuh)

Di modul sebelumnya, Anda mengukur performa aplikasi NestJS memakai k6 dan profiling. Di Bagian V, kita mengemas aplikasi itu agar berjalan konsisten di laptop, CI, dan production lewat [Dockerfile](../../../05-lampiran/glosarium.md#dockerfile) [multi-stage build](../../../05-lampiran/glosarium.md#multi-stage-build) Node.js + pnpm, pemilihan base [image](../../../05-lampiran/glosarium.md#image), user non-root, `.dockerignore`, [Docker Compose](../../../05-lampiran/glosarium.md#docker-compose), [health check](../../../05-lampiran/glosarium.md#health-check), dan [graceful shutdown](../../../05-lampiran/glosarium.md#graceful-shutdown).

Pola ini langsung diterapkan pada **AntreRapi (PT Antre Rapi Nusantara)** untuk mengemas `api`, `worker`, `notification-service`, dan `billing-service` di Milestone M4 (image API < 250 MB). Lab di `kode/` adalah **simulasi offline** tanpa daemon Docker, berbeda dari infrastruktur live (BuildKit, GHCR/Artifact Registry, pemindai CI, dan Cloud Run/Kubernetes).

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Merancang [Dockerfile](../../../05-lampiran/glosarium.md#dockerfile) [multi-stage build](../../../05-lampiran/glosarium.md#multi-stage-build) untuk aplikasi NestJS dan pnpm yang memisahkan stage `builder` dan `runner`, memanfaatkan [build cache](../../../05-lampiran/glosarium.md#build-cache), serta mengunci versi dependency lewat [lockfile](../../../05-lampiran/glosarium.md#lockfile) (`--frozen-lockfile`).
2. Mengevaluasi trade-off pemilihan base image (`node:*-bookworm-slim`, `node:*-alpine`, dan distroless `:nonroot`) berdasarkan ukuran image, kompatibilitas library native (`glibc` vs `musl`), permukaan serangan, dan kemudahan debugging.
3. Menyusun `.dockerignore` untuk memangkas ukuran [build context](../../../05-lampiran/glosarium.md#build-context) dan mencegah kebocoran secret lokal (seperti `.env`) maupun artefak `.git` ke dalam [layer](../../../05-lampiran/glosarium.md#layer) image.
4. Mengonfigurasi file [Docker Compose](../../../05-lampiran/glosarium.md#docker-compose) untuk lingkungan development lokal lengkap dengan `healthcheck`, `depends_on` berbasis `condition: service_healthy`, [bind mount](../../../05-lampiran/glosarium.md#bind-mount) kode sumber, dan [port publishing](../../../05-lampiran/glosarium.md#port-publishing).
5. Menerapkan hook [graceful shutdown](../../../05-lampiran/glosarium.md#graceful-shutdown) (`app.enableShutdownHooks()` dan `OnModuleDestroy`) serta membedakan kontrak endpoint liveness (`/health/live`) dan readiness (`/health/ready`).
6. Memvalidasi kepatuhan kebijakan containerisasi secara otomatis lewat unit/integration test di Vitest dan Supertest, sekaligus menjelaskan perbedaan antara audit statis offline tersebut dan pemeriksaan live pada Docker Engine serta pipeline CI.

## Konsep

### Masalah yang diselesaikan

Tim **AntreRapi (PT Antre Rapi Nusantara)** menjalankan empat runtime terpisah: `api` (REST, GraphQL, Socket.IO), `worker` (BullMQ), `notification-service`, dan `billing-service`. Tanpa containerisasi yang disiplin, tiga masalah muncul berulang kali:

1. **Environment drift.** Versi minor Node.js lokal berbeda dari CI Linux, sementara instalasi tanpa [lockfile](../../../05-lampiran/glosarium.md#lockfile) terkunci menarik patch dependency berbeda dan memicu bug yang sulit direproduksi.
2. **Image gemuk dan berisiko.** Image tunggal seperti `node:24` yang memuat `devDependencies` (TypeScript, Vitest, SWC), source `.ts`, `.git`, bahkan `.env` lewat `COPY . .` mudah melampaui 1 GB, memperlambat cold start Cloud Run, dan berjalan sebagai `root`.
3. **Startup rapuh dan request terputus.** API langsung crash (`ECONNREFUSED`) karena menyala sebelum PostgreSQL siap menerima koneksi, atau memutus transaksi booking aktif saat orchestrator mengirim `SIGTERM`.

### Multi-stage build untuk Node.js dan pnpm

Prinsip inti containerisasi untuk TypeScript adalah memisahkan **lingkungan build** dari **lingkungan runtime**. TypeScript tidak dijalankan langsung oleh engine produksi Node.js tanpa kompilasi (atau transpilation) dalam pola build standar NestJS. Artinya, `typescript`, `vitest`, `unplugin-swc`, dan `@nestjs/testing` hanya diperlukan untuk mengubah folder `src/` menjadi berkas JavaScript di `dist/` dan menjalankan pengujian. Setelah `dist/` terbentuk, seluruh perkakas build tersebut tidak lagi memiliki nilai di server produksi—hanya menjadi beban ukuran dan daftar potensi kerentanan CVE.

Dengan [multi-stage build](../../../05-lampiran/glosarium.md#multi-stage-build), kita menuliskan beberapa instruksi `FROM` di dalam satu [Dockerfile](../../../05-lampiran/glosarium.md#dockerfile). Setiap `FROM` memulai tahap (stage) baru dengan filesystem bersih, dan kita dapat menamainya secara eksplisit dengan `AS <nama-stage>`. Stage `builder` bertanggung jawab memasang seluruh dependency, mengompilasi TypeScript ke `dist/`, lalu memangkas `devDependencies` dengan `pnpm prune --prod`. Stage `runner` dimulai ulang dari base image yang ramping, lalu menyalin hanya tiga hal dari `builder` memakai `COPY --from=builder`: `package.json`, `node_modules` produksi, dan `dist/`.

```mermaid
flowchart LR
    CTX["Build context bersih"] --> B1["Stage builder: copy manifest + lockfile"]
    B1 --> B2["pnpm install --frozen-lockfile"]
    B2 --> B3["Copy tsconfig + src, run build & prune --prod"]
    B3 -- "COPY --from=builder" --> R1["Stage runner: node:24-alpine"]
    R1 --> R2["USER node + EXPOSE 3000"]
    R2 --> R3["HEALTHCHECK + CMD node dist/main.js"]
```

Mari kita lihat implementasi nyata pada project lab di folder `kode/antrerapi-docker/`.

```dockerfile
# File: kode/antrerapi-docker/Dockerfile
FROM node:24-alpine AS builder
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@10.15.0 --activate

COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN pnpm run build && pnpm prune --prod

FROM node:24-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder --chown=node:node /app/package.json ./
COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/dist ./dist

USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s \
  CMD node -e "fetch('http://localhost:3000/health/live').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"
CMD ["node", "dist/main.js"]
```

Poin penting dari `Dockerfile` tersebut:

- **Nama stage eksplisit (`AS builder`, `AS runner`)**: Menghindari indeks rapuh seperti `--from=0` saat Anda menyisipkan stage perantara baru, dan memungkinkan BuildKit menargetkan stage tertentu lewat `docker build --target builder`.
- **`corepack` + `--frozen-lockfile`**: Mengunci `pnpm@10.15.0` sesuai `packageManager` di `package.json`, serta memaksa build gagal bila `pnpm-lock.yaml` tidak sinkron. Untuk monorepo berkecepatan tinggi, dokumentasi pnpm menyarankan stage `prod-deps` terpisah dan cache mount `--mount=type=cache,id=pnpm,target=/pnpm/store`.
- **`pnpm prune --prod`**: Menghapus `devDependencies` sambil menjaga symlink store `node_modules/.pnpm` tetap konsisten sebelum disalin ke `runner`.
- **`ENV NODE_ENV=production`**: Mematikan mode debug verbose di NestJS/Express dan mengaktifkan optimasi memori runtime.

> [!NOTE]
> File `./kode/antrerapi-docker/Dockerfile` memakai `node:24-alpine`, sedangkan baseline kurikulum NestJS menargetkan Node.js 26 LTS. Saat menaikkan versi di capstone, cek kembali ketersediaan Corepack (alternatifnya `npm install -g pnpm@10.15.0`). Perhatikan pula `HEALTHCHECK` berbasis `node -e "fetch(...)"` praktis di Alpine tanpa `curl`, tetapi memicu proses Node.js tambahan tiap 30 detik.

### Layer caching, build context, dan `.dockerignore`

Setiap instruksi yang memodifikasi filesystem (`RUN`, `COPY`, `ADD`) di dalam `Dockerfile` menghasilkan satu [layer](../../../05-lampiran/glosarium.md#layer) immutable. BuildKit menyimpan hasil tiap layer di dalam [build cache](../../../05-lampiran/glosarium.md#build-cache). Saat Anda membangun ulang image setelah mengubah kode, Docker memeriksa dari atas ke bawah: selama instruksi dan konten inputnya identik dengan build sebelumnya, layer diambil langsung dari cache dalam hitungan milidetik. Begitu satu layer berubah (**cache invalidation**), **semua layer di bawahnya wajib dijalankan ulang**.

Inilah alasan urutan instruksi `COPY` sangat krusial. Apabila Anda menulis `COPY . .` sebelum `RUN pnpm install --frozen-lockfile`, setiap perubahan satu huruf di file `src/container-policy.service.ts` akan membatalkan cache instalasi dependency. Build yang seharusnya selesai dalam 5 detik berubah menjadi 60–120 detik karena mengunduh dan menautkan ratusan paket berulang-ulang. Sebaliknya, dengan menyalin `package.json` dan `pnpm-lock.yaml` lebih dulu, layer `pnpm install` hanya dijalankan ulang ketika dependency benar-benar berubah.

```mermaid
flowchart TD
    L1["Layer 1: FROM node:24-alpine"] --> L2["Layer 2: corepack enable pnpm"]
    L2 --> L3["Layer 3: COPY package.json pnpm-lock.yaml"]
    L3 --> L4["Layer 4: RUN pnpm install --frozen-lockfile (berat, jarang berubah)"]
    L4 --> L5["Layer 5: COPY tsconfig + src (sering berubah)"]
    L5 --> L6["Layer 6: RUN pnpm run build && prune --prod"]
```

Efisiensi build tidak hanya bergantung pada cache layer, tetapi juga pada **build context**. [Build context](../../../05-lampiran/glosarium.md#build-context) adalah seluruh isi direktori yang dikirim dari Docker client ke daemon Docker/BuildKit sebelum instruksi pertama di `Dockerfile` dieksekusi. Tanpa penyaringan, folder `node_modules` (bisa ratusan MB), folder `dist`, laporan `coverage`, dan direktori `.git` akan ikut dikemas dan dikirim pada setiap build.

File `.dockerignore` bekerja mirip `.gitignore`, tetapi khusus mengatur apa yang dikecualikan dari build context. Lihat berkas aktual di lab kita:

```text
# File: kode/antrerapi-docker/.dockerignore
node_modules
dist
coverage
.git
.env
.env.*
*.log
```

Alasan tiap entri pengecualian utama:

1. **`.env` dan `.env.*`**: Mencegah kredensial lokal masuk ke layer image jika ada `COPY . .`. Menghapus file dengan `RUN rm .env` di layer berikutnya **tidak menghapusnya**—konten tetap tersimpan di layer sebelumnya.
2. **`.git`**: Menghindari masuknya riwayat commit lama (potensi secret historis) dan memangkas ukuran context.
3. **`node_modules` dan `dist`**: Mencegah binary native Windows/macOS menimpa filesystem Linux di container.

Tambahkan `!.env.example` di bawah `.env.*` bila berkas template dokumentasi tersebut ingin tetap ikut disalin.

### Memilih base image: Debian, Alpine, dan Distroless

Memilih base image adalah keputusan arsitektur yang menukar antara **ukuran dan keamanan** di satu sisi dengan **kompatibilitas dan kemudahan debugging** di sisi lain. Tidak ada satu base image yang selalu menang untuk semua beban kerja Node.js. Berikut perbandingan objektif empat keluarga image yang umum dipakai di ekosistem NestJS:

| Base image | C library & OS | Perkiraan ukuran image dasar | Shell & package manager | Cocok untuk |
|---|---|---|---|---|
| `node:24` (Debian bookworm full) | `glibc` | ~1,1 GB | Ada (`bash`, `apt`) | Jarang disarankan untuk runtime; terlalu besar dan penuh utilitas tidak perlu |
| `node:24-bookworm-slim` | `glibc` | ~220 MB | Ada (`sh`, `apt`) | Aplikasi yang memakai native addon (`sharp`, `argon2`, `prisma` engine, `onnxruntime`) dengan kompatibilitas biner penuh |
| `node:24-alpine` | `musl` (Alpine Linux) | ~135–160 MB | Ada (`sh`, `apk`) | Layanan API/worker ringan tanpa ketergantungan biner `glibc` khusus; mudah di-debug dengan `sh` |
| `gcr.io/distroless/nodejs24-debian13:nonroot` | `glibc` (minimal) | ~130–165 MB | Tidak ada | Workload production berkeamanan tinggi yang mematuhi kebijakan `runAsNonRoot` dan nol shell |

Tiga trade-off utama untuk **AntreRapi**:

- **`glibc` vs `musl`**: Prebuilt native addon (`.node`) biasanya dikompilasi untuk `glibc` Debian. Di Alpine (`musl`), sebagian paket bisa gagal dimuat atau memicu kompilasi ulang C++ (`python3`, `make`, `g++`). Jika service memakai library native berat, pilih `*-slim` atau distroless Debian.
- **Distroless dan `ENTRYPOINT`**: Tag `gcr.io/distroless/nodejs24-debian13:nonroot` menghapus shell dan package manager sehingga permukaan serangan minimal serta berjalan sebagai UID `65532`. Karena `ENTRYPOINT` sudah mengarah ke `node`, cukup tulis `CMD ["dist/main.js"]`. Untuk debugging darurat di staging, pakai tag `:debug-nonroot` atau ephemeral debug container.
- **`HEALTHCHECK` di orchestrator**: Kubernetes dan Cloud Run mengabaikan `HEALTHCHECK` Dockerfile dan memakai HTTP probe manifest (`livenessProbe`/`readinessProbe`). Di target M4 AntreRapi (< 250 MB), baik Alpine maupun distroless `:nonroot` memenuhi anggaran ukuran selama `devDependencies` sudah dipangkas.

### Eksekusi non-root, hak file, dan determinisme lockfile

Tanpa instruksi `USER`, container berjalan sebagai `root` (UID `0`). Standar keamanan container mewajibkan proses berjalan sebagai user non-root. Image resmi Node.js sudah menyediakan user `node` (UID/GID `1000`):

1. **Gunakan `--chown=node:node` pada `COPY --from=builder`:** Menjalankan `RUN chown -R node:node /app` di layer terpisah menduplikasi seluruh `node_modules` ke layer baru dan menggandakan ukuran image.
2. **Tulis `USER node` sebelum `CMD`:** Pastikan aplikasi mendengarkan port non-privileged (`3000`/`8080`), bukan `80`/`443`.
3. **Siapkan root filesystem read-only:** Sesuai prinsip [12-factor app](../../../05-lampiran/glosarium.md#twelve-factor-app), aplikasi [stateless](../../../05-lampiran/glosarium.md#stateless) menulis log ke `stdout`/`stderr` dan file upload ke object storage.

Untuk determinisme, kunci dependency via `pnpm install --frozen-lockfile` dan pin tag base image (idealnya dengan digest SHA-256 di CI production), jangan pernah memakai `:latest`.

### Docker Compose untuk local development dan readiness dependency

Di lingkungan produksi, setiap service dikelola oleh Cloud Run atau Kubernetes. Di laptop developer, kita membutuhkan cara cepat untuk menyalakan API beserta backing service (PostgreSQL, Redis, MongoDB, NATS, Mailpit, SeaweedFS) dengan satu perintah yang dapat diulang siapa saja di tim. Itulah peran [Docker Compose](../../../05-lampiran/glosarium.md#docker-compose).

Lihat contoh ringkas pada `kode/antrerapi-docker/compose.dev.yaml`:

```yaml
# File: kode/antrerapi-docker/compose.dev.yaml
services:
  postgres:
    image: postgres:17-alpine
    environment:
      POSTGRES_USER: antrerapi
      POSTGRES_PASSWORD: devpassword
      POSTGRES_DB: antrerapi
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U antrerapi"]
      interval: 5s
      timeout: 3s
      retries: 5

  api:
    build:
      context: .
      target: builder
    command: pnpm run build --watch
    ports:
      - "3000:3000"
    volumes:
      - ./src:/app/src
    depends_on:
      postgres:
        condition: service_healthy
```

Tiga hal kunci pada konfigurasi tersebut:

- **`build.target: builder`**: Memakai ulang stage `builder` dari `Dockerfile` yang sama sehingga versi Node dan pnpm tidak melenceng antara dev dan production.
- **`healthcheck` + `condition: service_healthy`**: `depends_on` polos hanya menunggu container `postgres` hidup, bukan siap melayani koneksi TCP `5432`. Memeriksa `pg_isready -U antrerapi` (dan `-d <db>` bila perlu) mencegah `ECONNREFUSED` saat startup API.
- **[Bind mount](../../../05-lampiran/glosarium.md#bind-mount) dan file watching**: `pnpm run build --watch` hanya mengompilasi ulang TypeScript ke `dist/`; untuk reload proses otomatis, pasangkan dengan `node --watch dist/main.js` atau `nest start --watch`. Di Windows, simpan repo di filesystem WSL2 Linux atau pakai `develop.watch` agar event file cepat dan stabil. Tambahkan named [volume](../../../05-lampiran/glosarium.md#volume) (`postgres_data:/var/lib/postgresql/data`) agar data seed bertahan saat restart.

### Health check, graceful shutdown, dan batas simulasi lab offline

Container tidak berjalan selamanya. Saat Anda men-deploy versi baru, melakukan autoscaling down, atau node Kubernetes sedang di-drain untuk pembaruan kernel, orchestrator tidak langsung mematikan proses dengan `SIGKILL`. Ia mengirim sinyal terminasi sopan **`SIGTERM`**, lalu menunggu selama masa tenggang (*termination grace period*, default **10 detik** di Docker dan **30 detik** di Kubernetes) sebelum mengirim `SIGKILL` paksa.

Agar sinyal `SIGTERM` benar-benar sampai ke proses Node.js, baris terakhir `Dockerfile` **harus** memakai *exec form* (`CMD ["node", "dist/main.js"]`), bukan *shell form* (`CMD node dist/main.js`). Pada *shell form*, Docker membungkus perintah di dalam `/bin/sh -c`, sehingga shell menjadi PID 1 dan tidak selalu meneruskan `SIGTERM` ke child process Node.js. Akibatnya, aplikasi diam saja selama masa tenggang hingga akhirnya dibunuh paksa oleh `SIGKILL`.

```mermaid
sequenceDiagram
    participant ORCH as Orchestrator (Docker / K8s)
    participant LB as Load Balancer / Ingress
    participant APP as NestJS API (PID 1)
    participant DB as PostgreSQL / Redis

    ORCH->>APP: Kirim SIGTERM
    APP->>APP: Trigger onModuleDestroy() -> shuttingDown = true
    LB->>APP: GET /health/ready
    APP-->>LB: Status draining (idealnya HTTP 503 di production)
    LB-->>LB: Hentikan trafik baru ke instance ini
    APP->>APP: Selesaikan request HTTP aktif (in-flight)
    APP->>DB: Tutup pool koneksi & consumer
    APP-->>ORCH: Exit code 0 (sebelum grace period habis)
```

Prinsip dua [probe](../../../05-lampiran/glosarium.md#probe) kesehatan yang wajib dipisah:

- **Liveness (`/health/live`)**: Hanya mengecek responsivitas event loop. Jangan memeriksa database atau Redis agar gangguan sementara tidak memicu restart massal (crash loop).
- **Readiness (`/health/ready`)**: Mengecek status draining dan dependency inti (di production dengan `@nestjs/terminus`, Modul 44) agar load balancer menghentikan trafik baru ke instance yang sedang shutdown.

**Batas simulasi lab offline:** Folder `kode/antrerapi-docker/` menguji aturan `Dockerfile`/`.dockerignore` via regex di memori dan endpoint HTTP lokal tanpa Docker daemon. Di production, jangan pernah membaca `Dockerfile` lewat endpoint publik; jalankan audit di CI memakai Hadolint, Trivy/Docker Scout, dan build nyata di BuildKit.

## Praktik

Pada bagian ini kita menelusuri seluruh berkas nyata di `kode/antrerapi-docker/` secara bertahap. Perhatikan bahwa kode contoh ini sudah lengkap, lulus kompilasi TypeScript 7 (`tsc`), typecheck ketat (`strict: true`), dan pengujian Vitest + Supertest.

### Langkah 1 · Meninjau struktur project dan dependency terkunci

Seluruh artifact containerisasi dan layanan validasinya berada dalam satu project NestJS 12 ESM (`"type": "module"`). Semua versi dependency di-pin tanpa simbol caret (`^`) atau tilde (`~`) untuk menjamin build yang deterministik.

Isi berkas `kode/antrerapi-docker/package.json`:

```json
{
  "name": "antrerapi-docker",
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

Perhatikan pemisahan `tsconfig.json` (untuk typecheck seluruh source + test + konfigurasi Vitest) dan `tsconfig.build.json` (hanya mengompilasi `src/**/*.ts` ke `dist/` sehingga file test tidak ikut ter-copy ke image produksi).

Isi berkas `kode/antrerapi-docker/tsconfig.build.json`:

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

### Langkah 2 · Membedah `Dockerfile` multi-stage dan `.dockerignore`

Project menyimpan berkas `Dockerfile` dan `.dockerignore` tepat di root `kode/antrerapi-docker/` sehingga direktori tersebut sekaligus berfungsi sebagai build context mandiri. Kita sudah menampilkan isi penuh kedua berkas pada bagian Konsep di atas:

- `Dockerfile` mendefinisikan dua stage: `builder` (mengaktifkan `pnpm@10.15.0` via Corepack, menjalankan `pnpm install --frozen-lockfile`, mengompilasi `src/` ke `dist/`, lalu memangkas `devDependencies` dengan `pnpm prune --prod`) dan `runner` (`ENV NODE_ENV=production`, menyalin `package.json`, `node_modules`, dan `dist` dengan `--chown=node:node`, berpindah ke `USER node`, memaparkan port `3000`, memasang `HEALTHCHECK` berbasis `fetch` Node.js, dan menjalankan `CMD ["node", "dist/main.js"]` dalam exec form).
- `.dockerignore` mengecualikan `node_modules`, `dist`, `coverage`, `.git`, `.env`, `.env.*`, dan `*.log`.

### Langkah 3 · Mengonfigurasi `compose.dev.yaml` dengan health check

File `compose.dev.yaml` menyalakan dua service: `postgres` (`postgres:17-alpine`) dengan health check `pg_isready -U antrerapi` (interval 5 detik, timeout 3 detik, 5 retry) dan `api` yang menargetkan stage `builder` dari `Dockerfile` yang sama, mem-publish port `3000:3000`, memasang bind mount `./src:/app/src`, dan menunggu PostgreSQL sehat lewat `condition: service_healthy`.

Kredensial `devpassword` pada `compose.dev.yaml` hanyalah nilai placeholder khusus lingkungan lokal di laptop developer, bukan secret sungguhan. Pada repository tim, selalu simpan variabel sensitif di file `.env` yang dikecualikan oleh `.gitignore` dan `.dockerignore`, lalu sediakan `.env.example` sebagai panduan bagi engineer baru.

### Langkah 4 · Menulis `ContainerPolicyService` dan hook `OnModuleDestroy`

Service ini memiliki dua tanggung jawab: melacak status draining saat NestJS memulai shutdown lewat interface `OnModuleDestroy`, serta menjalankan pemeriksaan kebijakan statis terhadap teks `Dockerfile` dan `.dockerignore`.

```typescript
// File: kode/antrerapi-docker/src/container-policy.service.ts
import { Injectable, OnModuleDestroy } from '@nestjs/common';

export interface ContainerAuditResult {
  multiStage: boolean;
  nonRootUser: boolean;
  frozenLockfile: boolean;
  noLatestTag: boolean;
  ignoresEnvAndNodeModules: boolean;
  compliant: boolean;
}

@Injectable()
export class ContainerPolicyService implements OnModuleDestroy {
  private shuttingDown = false;

  onModuleDestroy() {
    this.shuttingDown = true;
  }

  isShuttingDown(): boolean {
    return this.shuttingDown;
  }

  auditContainerFiles(dockerfile: string, dockerignore: string): ContainerAuditResult {
    const multiStage = /FROM\s+.+\s+AS\s+builder/i.test(dockerfile) && /FROM\s+.+\s+AS\s+runner/i.test(dockerfile);
    const nonRootUser = /USER\s+node/i.test(dockerfile);
    const frozenLockfile = dockerfile.includes('--frozen-lockfile');
    const noLatestTag = !/FROM\s+[^\s]+:latest/i.test(dockerfile);
    const ignoresEnvAndNodeModules =
      dockerignore.includes('node_modules') && dockerignore.includes('.env') && dockerignore.includes('.git');

    return {
      multiStage,
      nonRootUser,
      frozenLockfile,
      noLatestTag,
      ignoresEnvAndNodeModules,
      compliant: multiStage && nonRootUser && frozenLockfile && noLatestTag && ignoresEnvAndNodeModules,
    };
  }
}
```

Perhatikan bagaimana interface `OnModuleDestroy` bekerja: selama server normal berjalan, `isShuttingDown()` bernilai `false`. Begitu NestJS menerima `SIGTERM` (atau `app.close()` dipanggil), framework memanggil `onModuleDestroy()` dan membalik nilai menjadi `true`. Catatan jujur untuk keterbatasan regex pada `auditContainerFiles`: pengecekan `dockerignore.includes('.env')` juga akan cocok dengan baris komentar seperti `# jangan masukkan .env`, dan `USER\s+node` tidak mendeteksi tag distroless `:nonroot` yang tidak menulis baris `USER` eksplisit. Untuk gate keamanan CI sungguhan, gunakan parser AST Dockerfile seperti Hadolint dan evaluasi policy berbasis OPA/Conftest.

### Langkah 5 · Menambahkan endpoint health dan audit lokal di controller

Controller memaparkan tiga route HTTP GET: `/health/live`, `/health/ready`, dan `/v1/docker/audit`.

```typescript
// File: kode/antrerapi-docker/src/container-policy.controller.ts
import { Controller, Get } from '@nestjs/common';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ContainerPolicyService } from './container-policy.service.js';

@Controller()
export class ContainerPolicyController {
  constructor(private readonly policyService: ContainerPolicyService) {}

  @Get('health/live')
  live() {
    return { status: 'ok' };
  }

  @Get('health/ready')
  ready() {
    return {
      status: this.policyService.isShuttingDown() ? 'draining' : 'ready',
    };
  }

  @Get('v1/docker/audit')
  auditLocalArtifacts() {
    const root = process.cwd();
    const dockerfile = readFileSync(join(root, 'Dockerfile'), 'utf8');
    const dockerignore = readFileSync(join(root, '.dockerignore'), 'utf8');
    return this.policyService.auditContainerFiles(dockerfile, dockerignore);
  }
}
```

Di production, perhatikan dua perbaikan wajib dibandingkan controller lab ini: pertama, saat `isShuttingDown()` bernilai `true`, endpoint `/health/ready` harus mengembalikan **HTTP status `503 Service Unavailable`** (misalnya melempar `ServiceUnavailableException({ status: 'draining' })`), bukan sekadar HTTP `200` dengan body JSON `'draining'`, karena probe Kubernetes dan load balancer menilai status kode HTTP (`2xx–3xx` = sehat, selain itu = tidak siap). Kedua, hindari `readFileSync` di jalur request HTTP karena operasi disk sinkron memblokir event loop Node.js.

### Langkah 6 · Mengaktifkan `enableShutdownHooks()` di `main.ts` dan mendaftarkan module

Agar `onModuleDestroy()` di `ContainerPolicyService` benar-benar dipanggil saat sinyal OS (`SIGTERM`/`SIGINT`) datang, Anda **wajib** memanggil `app.enableShutdownHooks()` di `main.ts`. Secara default di NestJS, listener shutdown hook dimatikan untuk menghemat resource proses dan mencegah warning ketika banyak instance aplikasi dibuka paralel saat test.

```typescript
// File: kode/antrerapi-docker/src/app.module.ts
import { Module } from '@nestjs/common';
import { ContainerPolicyController } from './container-policy.controller.js';
import { ContainerPolicyService } from './container-policy.service.js';

@Module({
  controllers: [ContainerPolicyController],
  providers: [ContainerPolicyService],
})
export class AppModule {}
```

```typescript
// File: kode/antrerapi-docker/src/main.ts
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();
  await app.listen(process.env.PORT ?? 3000);
}
void bootstrap();
```

Perlu dicatat sebuah detail platform dari dokumentasi resmi NestJS: pada **Windows**, sinyal `SIGTERM` tidak dapat diintersep oleh aplikasi karena penghentian proses dari Task Manager bersifat tidak bersyarat. Sinyal `SIGINT` (saat menekan `Ctrl+C`) dan `SIGBREAK` tetap didukung di Windows, sementara pengujian `SIGTERM` yang sesungguhnya terjadi di dalam container Linux (termasuk Docker Desktop WSL2, CI Linux, Cloud Run, dan Kubernetes).

### Langkah 7 · Menguji kontrak dengan Vitest dan Supertest

Berkas pengujian membuka aplikasi NestJS di memori menggunakan `@nestjs/testing`, lalu memverifikasi ketiga endpoint dengan Supertest. Perhatikan bahwa `beforeAll` sengaja **tidak** memanggil `app.enableShutdownHooks()` agar test runner tidak menumpuk listener sinyal OS; saat `afterAll` memanggil `await app.close()`, NestJS tetap mengeksekusi `onModuleDestroy()` secara eksplisit.

```typescript
// File: kode/antrerapi-docker/test/container-policy.spec.ts
import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import { AppModule } from '../src/app.module.js';

describe('Modul 42 · Containerization & Health Check', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('memverifikasi Dockerfile multi-stage non-root, .dockerignore, dan health endpoints', async () => {
    const live = await request(app.getHttpServer()).get('/health/live').expect(200);
    expect(live.body.status).toBe('ok');

    const ready = await request(app.getHttpServer()).get('/health/ready').expect(200);
    expect(ready.body.status).toBe('ready');

    const audit = await request(app.getHttpServer()).get('/v1/docker/audit').expect(200);
    expect(audit.body.compliant).toBe(true);
    expect(audit.body.multiStage).toBe(true);
    expect(audit.body.nonRootUser).toBe(true);
  });
});
```

### Menjalankan dan menguji

Jalankan skrip verifikasi utama modul (menginstal dependency dengan `--frozen-lockfile`, build TypeScript, typecheck, dan test Vitest) dari folder modul `42-containerization-dan-local-development`:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Hasil yang diharapkan (baris inti output):

```text
Lockfile is up to date, resolution step is skipped
Already up to date
Done in 1.7s using pnpm v10.15.0

> antrerapi-docker@0.1.0 build
> tsc -p tsconfig.build.json

> antrerapi-docker@0.1.0 typecheck
> tsc --noEmit

> antrerapi-docker@0.1.0 test
> vitest run

 ✓ test/container-policy.spec.ts (1 test)

 Test Files  1 passed (1)
      Tests  1 passed (1)

LULUS antrerapi-docker
```

Untuk memverifikasi keempat solusi latihan mandiri memakai test runner bawaan Node.js (`node --test`):

```powershell
node --test .\solusi\latihan-1\dockerfile-linter.test.ts .\solusi\latihan-2\dockerignore-audit.test.ts .\solusi\latihan-3\compose-healthcheck.test.ts .\solusi\latihan-4\graceful-shutdown.test.ts
```

Hasil yang diharapkan:

```text
✔ Dockerfile multi-stage non-root lolos linter
✔ .dockerignore wajib mengecualikan node_modules, .env, .git, dan dist
✔ Compose dev wajib mendefinisikan healthcheck dan depends_on service_healthy
✔ Graceful shutdown menunggu request aktif selesai sebelum status STOPPED
ℹ tests 4
ℹ suites 0
ℹ pass 4
ℹ fail 0
```

Bila Docker Engine/BuildKit aktif di mesin Anda (opsional, di luar skrip offline `uji.ps1`), Anda juga dapat membangun image produksi nyata, memeriksa ukurannya agar tetap di bawah 250 MB, memastikan container berjalan sebagai user `node`, dan menyalakan stack Compose lokal:

```powershell
# Opsional: memerlukan Docker Engine aktif
Push-Location .\kode\antrerapi-docker
docker build -t antrerapi-docker:local .
docker images antrerapi-docker:local
docker run --rm antrerapi-docker:local id
docker compose -f compose.dev.yaml up --build
Pop-Location
```

## Konvensi & best practice production

Standar berikut dipakai tim engineering backend untuk menjaga image tetap kecil, cepat di-build, dan aman saat di-deploy:

- **Satu proses per container:** Pisahkan API, worker BullMQ, dan scheduler agar masing-masing di-scale sesuai metrik bebannya.
- **Pin versi & digest:** Hindari `:latest` di Dockerfile maupun Compose; gunakan digest SHA-256 di pipeline CI (Modul 43).
- **Konfigurasi eksternal (12-factor):** Promosikan image yang sama dari staging ke production; suntikkan konfigurasi via [environment variable](../../../05-lampiran/glosarium.md#environment-variable) dan [secret manager](../../../05-lampiran/glosarium.md#secret-management).
- **BuildKit cache & CVE gate:** Pasang cache mount store pnpm, jalankan `hadolint` + `trivy`/`docker scout`, dan jaga ukuran image API < 250 MB sebagai gate PR.
- **Exec form & log stdout:** Pakai `CMD ["node", "dist/main.js"]` dan arahkan log JSON Pino ke `stdout`/`stderr`.

> [!IMPORTANT]
> **Di production:** Targetkan ukuran image API NestJS **di bawah 250 MB**, wajib gunakan `pnpm install --frozen-lockfile`, jalankan proses sebagai user non-root (`USER node` pada Alpine/Slim atau tag `:nonroot` UID `65532` pada distroless), kembalikan HTTP `503` pada `/health/ready` saat proses memasuki fase draining, dan **jangan pernah** menanam secret atau file `.env` di dalam layer image. Gunakan `docker history <image>` dan scanner CI untuk memverifikasi isi layer sebelum image di-push ke [registry](../../../05-lampiran/glosarium.md#registry).

## Kesalahan umum (anti-pattern)

### 1. Satu stage `FROM node:latest` yang gemuk dan tidak deterministik

```dockerfile
# File: Dockerfile (salah — single-stage + :latest + tanpa frozen lockfile)
FROM node:latest
WORKDIR /app
COPY . .
RUN pnpm install
RUN pnpm run build
CMD npm run start:prod
```

Akibatnya: Image akhir membengkak di atas 1 GB karena memuat base Debian penuh, source TypeScript, `devDependencies`, cache build, serta file test. Tag `:latest` membuat build hari ini bisa menarik versi mayor Node.js yang berbeda dari minggu lalu sehingga aplikasi tiba-tiba gagal start. Selain itu, `COPY . .` sebelum `pnpm install` menghancurkan cache layer setiap kali satu file di `src/` diubah, dan `CMD npm run start:prod` (shell form) menaruh shell di PID 1 sehingga `SIGTERM` tertahan.

```dockerfile
# File: kode/antrerapi-docker/Dockerfile (benar — multi-stage + versi ter-pin + exec form)
FROM node:24-alpine AS builder
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@10.15.0 --activate

COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN pnpm run build && pnpm prune --prod

FROM node:24-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder --chown=node:node /app/package.json ./
COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/dist ./dist

USER node
CMD ["node", "dist/main.js"]
```

### 2. Lupa menambahkan `.env` dan `node_modules` ke `.dockerignore`

```text
# File: .dockerignore (salah — hanya mengabaikan log)
*.log
```

Akibatnya: Saat `docker build` berjalan, seluruh folder `node_modules` lokal (ratusan MB) dan `.git` ikut dikirim sebagai build context sehingga waktu build melambat drastis dan binary OS host berisiko mengotori filesystem Linux container. Lebih fatal lagi, bila ada instruksi `COPY . .`, file `.env` lokal yang berisi kredensial database atau API key gateway ikut terbakar ke dalam layer image dan bisa dibaca siapa saja melalui `docker history` atau ekstraksi layer.

```text
# File: kode/antrerapi-docker/.dockerignore (benar)
node_modules
dist
coverage
.git
.env
.env.*
*.log
```

### 3. Menjalankan container sebagai `root` dan memakai `chown -R` di layer terpisah

```dockerfile
# File: Dockerfile (salah — layer membengkak atau proses tetap root)
FROM node:24-alpine AS runner
WORKDIR /app
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
# Layer baru menduplikasi seluruh file node_modules!
RUN chown -R node:node /app
# Lupa menulis USER node, sehingga aplikasi tetap berjalan sebagai root (UID 0)
CMD ["node", "dist/main.js"]
```

Akibatnya: Instruksi `RUN chown -R node:node /app` menduplikasi seluruh isi `node_modules` ke dalam layer baru sehingga ukuran image hampir berlipat ganda. Karena lupa baris `USER node`, proses Node.js tetap berjalan sebagai `root` dan memperbesar dampak eksploitasi jika terjadi celah eksekusi kode atau kesalahan mount volume.

```dockerfile
# File: kode/antrerapi-docker/Dockerfile (benar — chown langsung saat COPY + USER node)
FROM node:24-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder --chown=node:node /app/package.json ./
COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/dist ./dist

USER node
CMD ["node", "dist/main.js"]
```

### 4. Memakai `depends_on` polos di Docker Compose tanpa `healthcheck`

```yaml
# File: compose.dev.yaml (salah — hanya menunggu container start, bukan DB ready)
services:
  postgres:
    image: postgres:17-alpine
    environment:
      POSTGRES_USER: antrerapi
      POSTGRES_PASSWORD: devpassword
      POSTGRES_DB: antrerapi
  api:
    build: .
    depends_on:
      - postgres
```

Akibatnya: Docker Compose langsung menyalakan container `api` sepersekian detik setelah proses container `postgres` lahir, padahal PostgreSQL masih menjalankan inisialisasi awal dan belum membuka koneksi TCP `5432`. Aplikasi API gagal start dengan error `ECONNREFUSED` sehingga developer harus berulang kali menjalankan ulang Compose secara manual.

```yaml
# File: kode/antrerapi-docker/compose.dev.yaml (benar — menunggu condition service_healthy)
services:
  postgres:
    image: postgres:17-alpine
    environment:
      POSTGRES_USER: antrerapi
      POSTGRES_PASSWORD: devpassword
      POSTGRES_DB: antrerapi
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U antrerapi"]
      interval: 5s
      timeout: 3s
      retries: 5

  api:
    build:
      context: .
      target: builder
    command: pnpm run build --watch
    ports:
      - "3000:3000"
    volumes:
      - ./src:/app/src
    depends_on:
      postgres:
        condition: service_healthy
```

### 5. Tidak mengaktifkan `enableShutdownHooks()` dan membalas HTTP 200 saat draining

```typescript
// File: main.ts (salah — tanpa enableShutdownHooks)
async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  await app.listen(process.env.PORT ?? 3000);
}
void bootstrap();
```

Akibatnya: Ketika orchestrator mengirim `SIGTERM` saat [zero-downtime deployment](../../../05-lampiran/glosarium.md#zero-downtime-deployment), hook `OnModuleDestroy` tidak pernah dipanggil. Koneksi PostgreSQL, Redis, dan consumer NATS tidak ditutup secara bersih, dan request HTTP aktif yang sedang menulis transaksi booking diputus kasar oleh `SIGKILL` setelah grace period habis. Kesalahan pendampingnya adalah membiarkan `/health/ready` tetap mengembalikan HTTP `200` dengan payload `{ "status": "draining" }` di production—load balancer tidak membaca isi JSON dan tetap mengalirkan trafik baru ke container yang hampir mati.

```typescript
// File: kode/antrerapi-docker/src/main.ts (benar — mengaktifkan shutdown hooks)
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();
  await app.listen(process.env.PORT ?? 3000);
}
void bootstrap();
```

Di production, pasangkan `enableShutdownHooks()` dengan exception HTTP `503 Service Unavailable` pada `/health/ready` ketika `isShuttingDown()` bernilai `true`.

> [!WARNING]
> **Jebakan:** Menghapus file `.env` dengan `RUN rm -f .env` di baris bawah `Dockerfile` setelah sebelumnya menjalankan `COPY . .` **tidak** menghapus kredensial dari image. Setiap layer Docker bersifat immutable dan hanya menyimpan penanda penghapusan (whiteout file) di layer atas; isi `.env` tetap utuh di layer sebelumnya dan dapat diekstrak dengan `docker save`. Satu-satunya pencegahan yang sah adalah mengecualikannya sejak awal di `.dockerignore` dan memakai BuildKit `--mount=type=secret` bila proses build benar-benar membutuhkan token privat sementara (misalnya akses npm registry internal).

## Di dunia nyata

Pada platform SaaS **AntreRapi (PT Antre Rapi Nusantara)**, strategi containerisasi tidak berhenti di satu container API tunggal. Arsitektur Milestone M3–M4 memisahkan beban kerja menjadi empat artefak container mandiri yang seluruhnya dibangun dari pola multi-stage yang sama:

- **`api`**: Melayani REST, GraphQL, dan Socket.IO di port `3000` dengan target startup ≤ 5 detik dan footprint memori idle < 200 MB RSS. Karena API di-deploy ke **Cloud Run service** (yang dapat melakukan scale-to-zero di lingkungan staging dan scale-out cepat di jam sibuk akhir pekan salon/barbershop), ukuran image di bawah 250 MB berdampak langsung pada kecepatan cold start.
- **`worker`**: Menjalankan consumer **BullMQ** untuk kedaluwarsa hold DP 15 menit, pengingat WhatsApp H-1/2 jam, dan penagihan dunning. Worker tidak melayani trafik HTTP; di GCP ia di-deploy sebagai **Cloud Run worker pool** (atau Cloud Run service dengan minimal 1 instance dan CPU selalu aktif), sehingga grace period saat `SIGTERM` harus cukup panjang agar job yang sedang mengirim webhook/notifikasi tidak terpotong di tengah jalan.
- **`notification-service` dan `billing-service`**: Microservice berbasis transport **NATS** yang juga tidak bergantung pada request HTTP masuk. Pada Compose lokal penuh, keduanya berjalan bersama PostgreSQL, Redis, MongoDB, NATS, Mailpit, SeaweedFS (object storage S3-compatible dari [infra](../../../infra/README.md)), serta simulator payment gateway dan WhatsApp—masing-masing dengan health check sehingga engineer baru dapat menyalakan seluruh ekosistem AntreRapi dari satu perintah.

Tim operasional AntreRapi juga secara ketat membedakan proses verifikasi di tiga lapis. Di **laptop developer**, test unit/kontrak cepat berjalan secara offline tanpa daemon Docker (seperti `kode/uji.ps1` di modul ini), sementara `compose.dev.yaml` dipakai saat integrasi lokal penuh. Di **pipeline CI** (Modul 43), BuildKit membangun image Linux sesungguhnya, Hadolint dan Trivy memeriksa `Dockerfile` serta CVE, lalu image bertanda tangan Cosign di-push ke GHCR atau Artifact Registry. Di **production** (Modul 45–46), Kubernetes dan Cloud Run mengelola probe HTTP, batas CPU/memori, dan rotasi secret—tanpa pernah membaca file `Dockerfile` lewat endpoint runtime.

## Latihan

Kerjakan empat latihan berjenjang berikut tanpa melihat folder `solusi/`. Setiap solusi berupa berkas tes TypeScript mandiri yang dapat langsung dijalankan dengan `node --test <nama-file>.test.ts`.

1. **[Dasar] Dockerfile linter** — Tulis fungsi `lintDockerfile(content: string): string[]` yang memvalidasi agar sebuah `Dockerfile` wajib memiliki multi-stage `AS builder`, menjalankan user non-root `USER node`, dan tidak memakai tag `:latest`. Uji pada kasus valid (`node:24-alpine` dengan dua stage dan `USER node`) serta kasus buruk (`FROM node:latest`). Bandingkan pendekatan Anda dengan [solusi/latihan-1](solusi/latihan-1/README.md).
   - *Kriteria selesai:* Fungsi mengembalikan array kosong untuk Dockerfile yang patuh dan melaporkan tepat 3 pesan error untuk kasus yang melanggar ketiga aturan; pengujian `node --test` lulus seluruhnya.
2. **[Dasar] Audit `.dockerignore`** — Tulis fungsi `hasRequiredIgnores(content: string): boolean` yang memisahkan baris dengan aman terhadap line ending Windows (`\r\n`) dan Linux (`\n`), lalu memastikan entri `node_modules`, `.env`, `.git`, dan `dist` seluruhnya tercantum. Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md).
   - *Kriteria selesai:* Mengembalikan `true` saat keempat entri ada (tidak peduli urutan baris atau CRLF/LF) dan `false` saat salah satu entri hilang; pengujian `node --test` lulus seluruhnya.
3. **[Menengah] Verifikasi Compose health check** — Tulis fungsi `verifyComposeHealthcheck(yamlText: string): boolean` yang memeriksa bahwa berkas Compose mendefinisikan blok `healthcheck:` untuk backing service sekaligus `condition: service_healthy` pada `depends_on` API. Sebagai pengembangan mandiri, pertimbangkan cara mengecek setiap service satu per satu menggunakan parser YAML sungguhan. Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md).
   - *Kriteria selesai:* Mengembalikan `true` untuk konfigurasi Compose yang memiliki health check dan `service_healthy`, serta `false` untuk konfigurasi tanpa keduanya; pengujian `node --test` lulus seluruhnya.
4. **[Tantangan] Simulasi graceful shutdown hook** — Tulis pengujian asinkron yang menyimulasikan proses menerima sinyal shutdown saat masih ada request aktif (`activeRequests = 1`). Verifikasi bahwa state segera berpindah dari `RUNNING` ke `DRAINING`, menunggu hingga `activeRequests` turun menjadi `0`, baru berpindah ke `STOPPED`. Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md).
   - *Kriteria selesai:* State teramati `DRAINING` sebelum request aktif tuntas dan menjadi `STOPPED` hanya setelah `activeRequests === 0`; pengujian `node --test` lulus tanpa menggantung.

## Ringkasan

- **Multi-stage memisahkan build dan runtime:** Stage `builder` memasang dependency, mengompilasi TypeScript, lalu `pnpm prune --prod`; stage `runner` hanya menyalin `package.json`, `node_modules` produksi, dan `dist/` (< 250 MB).
- **Urutan `COPY` menjaga cache:** Salin manifest + `pnpm-lock.yaml` dan jalankan `--frozen-lockfile` sebelum menyalin `src/`.
- **`.dockerignore` melindungi build & secret:** Kecualikan `node_modules`, `dist`, `coverage`, `.git`, `.env`, dan `.env.*`.
- **Pilih base image sesuai kebutuhan:** `alpine` ringan dan punya `sh`, `bookworm-slim` aman untuk native addon `glibc`, dan distroless `:nonroot` punya permukaan serangan terkecil.
- **Non-root tanpa duplikasi layer:** Pakai `COPY --from=builder --chown=node:node` sebelum `USER node`.
- **Compose menunggu readiness:** Pasangkan `healthcheck` (`pg_isready`) dengan `depends_on.condition: service_healthy`.
- **Graceful shutdown lengkap:** Pakai exec form `CMD ["node", "dist/main.js"]`, aktifkan `app.enableShutdownHooks()`, dan pisahkan `/health/live` dari `/health/ready` (HTTP `503` saat draining di production).

## Referensi resmi

- [Docker Docs · Multi-stage builds](https://docs.docker.com/build/building/multi-stage/)
- [Docker Docs · Build context and `.dockerignore`](https://docs.docker.com/build/concepts/context/)
- [Docker Docs · Dockerfile reference (`COPY`, `USER`, `HEALTHCHECK`)](https://docs.docker.com/reference/dockerfile/)
- [Docker Docs · Control startup and shutdown order in Compose](https://docs.docker.com/compose/how-tos/startup-order/)
- [pnpm Docs · Using pnpm with Docker](https://pnpm.io/docker)
- [NestJS Docs · Lifecycle events & `enableShutdownHooks()`](https://docs.nestjs.com/fundamentals/lifecycle-events)
- [GoogleContainerTools · Distroless container images](https://github.com/GoogleContainerTools/distroless)

## Checkpoint capstone

Terapkan modul ini ke [Capstone SaaS Booking — Milestone M4](../../capstone-saas-booking/README.md):

- [ ] Tersedia `Dockerfile` multi-stage berbasis pnpm (`--frozen-lockfile`) dan user non-root untuk keempat app (`api`, `worker`, `notification-service`, `billing-service`), dengan ukuran image `api` terverifikasi < 250 MB.
- [ ] Setiap konteks build memiliki `.dockerignore` yang mengecualikan `node_modules`, `dist`, `coverage`, `.git`, `.env`, dan `.env.*`.
- [ ] `docker compose up` menjalankan seluruh app bersama PostgreSQL, Redis, MongoDB, NATS, Mailpit, SeaweedFS (lihat [infra/README.md](../../../infra/README.md)), dan simulator lokal lengkap dengan `healthcheck` serta `condition: service_healthy`.
- [ ] Setiap app memakai exec form `CMD ["node", "dist/main.js"]`, memanggil `app.enableShutdownHooks()`, dan (untuk `api`) memisahkan `/health/live` dari `/health/ready`.

---

← [41 · Performance & Scalability](../../bagian-4-arsitektur/41-performance-dan-scalability/README.md) · [Bagian V](../README.md) · [Silabus](../../../SILABUS.md) · [43 · CI/CD & Supply Chain Security](../43-ci-cd-dan-supply-chain-security/README.md) →
