# Modul 42 — Containerization & Local Development di NestJS

<!-- Prasyarat & target belajar -->
> **Prasyarat:** [Modul 41 — Performance & Scalability](../../bagian-4-arsitektur/41-performance-dan-scalability/README.md) · **Target:** Mengemas aplikasi NestJS ke dalam [Container](../../../05-lampiran/glosarium.md#container) yang ramping dan aman menggunakan [Dockerfile](../../../05-lampiran/glosarium.md#dockerfile) multi-stage Node + pnpm, user non-root, `.dockerignore`, serta orkestrasi lokal dengan [Docker Compose](../../../05-lampiran/glosarium.md#docker-compose).

---

## Mengapa Image Node Tunggal Sering Bengkak & Berisiko?

Jika kita langsung memakai `FROM node:24` lalu menjalankan `pnpm install` dan `pnpm run build` di satu stage saja, hasilnya adalah image berukuran > 1 GB yang penuh dengan `devDependencies` (TypeScript compiler, Vitest, source `.ts`), berjalan sebagai `root`, dan lambat di-deploy.

Dengan **multi-stage build** di [Dockerfile](../../../05-lampiran/glosarium.md#dockerfile):
1. **Stage `builder`:** Menginstal semua dependency, mengompilasi TypeScript ke `dist/`, lalu membuang `devDependencies` (`pnpm prune --prod`).
2. **Stage `runner`:** Berbasis `node:24-alpine` (atau distroless), hanya menyalin `dist/` dan `node_modules` produksi, lalu berpindah ke `USER node` (non-root) agar kompromi aplikasi tidak langsung memberi akses root pada container.

```mermaid
flowchart LR
    SRC["Source + pnpm-lock.yaml"] --> BUILD["Stage 1: builder (Install + tsc + prune --prod)"]
    BUILD -- "Copy dist/ & prod node_modules" --> RUN["Stage 2: runner (node:24-alpine + USER node)"]
    RUN --> HEALTH["Health Check (/health/live & /health/ready)"]
```

---

## `.dockerignore`, Docker Compose Dev, & Graceful Shutdown

- **`.dockerignore`:** Wajib mengecualikan `node_modules`, `dist`, `.git`, `.env`, dan `coverage` agar build context Docker tetap kecil (< beberapa KB) dan secret `.env` lokal tidak pernah ter-copy ke layer image.
- **Docker Compose Dev (`compose.dev.yaml`):** Mengaktifkan *hot reload* dengan bind mount sumber kode + `HEALTHCHECK` untuk PostgreSQL, Redis, dan NATS agar API baru menyala setelah dependency siap ([Health Check](../../../05-lampiran/glosarium.md#health-check)).
- **[Graceful Shutdown](../../../05-lampiran/glosarium.md#graceful-shutdown):** Panggil `app.enableShutdownHooks()` di `main.ts` agar saat Docker/Kubernetes mengirim sinyal `SIGTERM`, NestJS menunggu request aktif selesai sebelum menutup koneksi database.

> [!IMPORTANT]
> **Di production:** Targetkan ukuran image API NestJS **< 250 MB**, jalankan sebagai user non-root (`USER node`), dan gunakan `pnpm install --frozen-lockfile` agar build 100% deterministik.

> [!WARNING]
> **Jebakan:** Lupa menambahkan `.env` ke `.dockerignore` lalu menaruh `COPY . .` di `Dockerfile` akan membocorkan kredensial lokal ke dalam layer image Docker yang bisa dibaca siapa saja dengan `docker history`.

---

## Contoh Kode & Uji Lokal

Proyek [kode/antrerapi-docker](kode/antrerapi-docker/Dockerfile) menyertakan artefak container nyata beserta layanan validasinya:
- [Dockerfile](kode/antrerapi-docker/Dockerfile) & [.dockerignore](kode/antrerapi-docker/.dockerignore) & [compose.dev.yaml](kode/antrerapi-docker/compose.dev.yaml).
- [container-policy.service.ts](kode/antrerapi-docker/src/container-policy.service.ts) & [container-policy.controller.ts](kode/antrerapi-docker/src/container-policy.controller.ts): Memeriksa kelengkapan multi-stage, `USER node`, `.dockerignore`, serta menyediakan `/health/live` dan `/health/ready`.

Jalankan pengujian modul ini di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

---

## Hubungan ke Capstone AntreRapi

Pada [Capstone SaaS Booking](../../capstone-saas-booking/README.md), pola di modul ini diterapkan di Milestone M4: Dockerfile multi-stage non-root (< 250 MB) untuk `api`, `worker`, `notification-service`, dan `billing-service` serta Docker Compose dengan healthcheck.

---

## Latihan Mandiri

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/`, lalu jalankan dengan `node --test <NamaFile>.test.ts`:

1. **Latihan 1 — Dockerfile Linter:** Validasi teks `Dockerfile` agar wajib punya multi-stage `AS builder`, `USER node`, dan tidak memakai tag `:latest`. (Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md))
2. **Latihan 2 — `.dockerignore` Audit:** Pastikan `.dockerignore` mengecualikan `node_modules`, `.env`, `.git`, dan `dist`. (Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md))
3. **Latihan 3 — Compose Healthcheck:** Verifikasi setiap backing service di `compose` punya definisi `healthcheck` dan API memakai `condition: service_healthy`. (Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md))
4. **Latihan 4 — Graceful Shutdown Hook:** Simulasikan penerimaan `SIGTERM` yang menunggu task aktif selesai sebelum status berubah menjadi `STOPPED`. (Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md))

---

## Checkpoint Capstone

- [x] Dockerfile multi-stage non-root, `.dockerignore`, dan healthcheck Compose siap diterapkan pada [Capstone SaaS Booking M4](../../capstone-saas-booking/README.md).

---

← [41 · Performance & Scalability](../../bagian-4-arsitektur/41-performance-dan-scalability/README.md) · [Bagian V](../README.md) · [Silabus](../../../SILABUS.md) · [43 · CI/CD & Supply Chain Security](../43-ci-cd-dan-supply-chain-security/README.md) →
