# Modul 43 — CI/CD & Supply Chain Security di NestJS

> **Track:** NestJS (TypeScript) · **Bagian V:** DevOps & operasi · **Level:** Menengah-Lanjut · **Estimasi:** ±6 jam
>
> **Prasyarat:** [Modul 42 · Containerization & Local Development](../42-containerization-dan-local-development/README.md)

Di Modul 42, Anda mengemas layanan **AntreRapi (PT Antre Rapi Nusantara)** ke dalam [container](../../../05-lampiran/glosarium.md#container) multi-stage berbasis pnpm dan user non-root. Namun container yang rapi tetap rentan jika build, pengujian, pemindaian kerentanan, dan rilis masih manual dari laptop atau memakai token permanen. Satu push tanpa typecheck, satu dependency npm terkompromi, atau satu [deployment](../../../05-lampiran/glosarium.md#deployment) bertag `:latest` yang tertimpa dapat menjatuhkan booking banyak tenant sekaligus.

Modul ini memandu Anda membangun gerbang [CI/CD](../../../05-lampiran/glosarium.md#ci-cd) dan [supply chain security](../../../05-lampiran/glosarium.md#supply-chain-security) dari kode sumber hingga artefak rilis: GitHub Actions dengan matrix dan cache pnpm, coverage gate `booking` serta `billing`, CodeQL, Dependabot, `pnpm audit`, [SBOM](../../../05-lampiran/glosarium.md#sbom), signing keyless Cosign lewat [OIDC](../../../05-lampiran/glosarium.md#oidc), approval environment, dan SemVer. Kita juga membedah lab NestJS 12 di [kode/antrerapi-cicd](kode/README.md) serta batasnya dibanding infrastruktur produksi sungguhan.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Merancang arsitektur [pipeline](../../../05-lampiran/glosarium.md#pipeline) GitHub Actions untuk monorepo atau layanan NestJS dengan job terpisah, matrix pengujian, cache store [pnpm](../../../05-lampiran/glosarium.md#pnpm), pembatalan run duplikat, dan izin token berprinsip [least privilege](../../../05-lampiran/glosarium.md#least-privilege).
2. Menerapkan quality gate otomatis berbasis [code coverage](../../../05-lampiran/glosarium.md#code-coverage) terarah pada modul berisiko tinggi (`booking` dan `billing`) serta menjelaskan mengapa angka rata-rata global sering menipu saat review [pull request](../../../05-lampiran/glosarium.md#pull-request).
3. Membedakan peran CodeQL (analisis statis semantik), Dependabot (pembaruan dependency dan workflow), dan `pnpm audit` (pemindaian advisory CVE), termasuk tata kelola waiver yang berbatas waktu.
4. Menyusun strategi [supply chain security](../../../05-lampiran/glosarium.md#supply-chain-security) dengan membandingkan standar [SBOM](../../../05-lampiran/glosarium.md#sbom) SPDX dan CycloneDX, provenance SLSA, referensi image berbasis [digest](../../../05-lampiran/glosarium.md#digest) `@sha256:`, serta signing keyless Cosign melalui Fulcio dan Rekor.
5. Mengonfigurasi GitHub Environments dengan reviewer manual, federasi identitas [OIDC](../../../05-lampiran/glosarium.md#oidc) (`id-token: write`) tanpa static secret jangka panjang, serta validasi [tag](../../../05-lampiran/glosarium.md#tag) rilis SemVer (`vMAJOR.MINOR.PATCH`).
6. Menguji, mengevaluasi trade-off implementasi, dan mengidentifikasi celah keamanan nyata pada layanan evaluator gerbang rilis `CicdGateService` di proyek lokal `antrerapi-cicd`, termasuk validasi runtime dan ketegasan pola digest.

## Konsep

### Masalah yang diselesaikan

Saat startup SaaS seperti AntreRapi masih kecil, rilis sering dilakukan dari laptop developer. Pola itu runtuh ketika fitur booking, uang muka (DP), webhook pembayaran, dan isolasi multi-tenant bertambah. Lima risiko nyata diselesaikan di modul ini:

1. **Regresi lolos ke `main`:** developer melewatkan typecheck atau hanya menguji controller baru, sementara modul `booking` dan `billing` kehilangan cakupan test.
2. **Build tidak konsisten:** install tanpa [lockfile](../../../05-lampiran/glosarium.md#lockfile) beku menggeser versi dependency sehingga bug hanya muncul di server.
3. **Serangan rantai pasok:** paket transitif membawa kerentanan `high`/`critical`, lifecycle script berbahaya berjalan saat install, atau workflow CI memegang izin tulis penuh.
4. **Artefak produksi tidak terverifikasi:** image memakai tag `:latest` tanpa SBOM dan tanpa tanda tangan, sehingga cluster tidak dapat memastikan asalnya dari CI resmi.
5. **Kredensial statis & rilis liar:** service account JSON atau token registry disimpan permanen di secret tanpa rotasi, approval manual, maupun nomor versi untuk [rollback](../../../05-lampiran/glosarium.md#rollback).

Gerbang otomatis berikut membuat kegagalan muncul sedini mungkin (fail-fast) saat biaya perbaikan masih murah.

### Arsitektur pipeline GitHub Actions: workflow, job, matrix, dan cache pnpm

**CI/CD pipeline** mengotomatiskan build, pengujian, pemindaian, pengemasan, dan rilis setiap kali ada event Git (`push`, `pull_request`, atau tag rilis). Di GitHub Actions, setiap workflow di `.github/workflows/` memecah tugas ke **job** terisolasi pada runner ephemeral.

Pemisahan job membentuk batas keamanan. Job lint dan test cukup diberi `contents: read` tanpa akses registry atau cloud. Job build-and-sign baru berjalan setelah semua gerbang lulus dengan tambahan `packages: write` dan `id-token: write`. Jika kode dependency di dalam test disusupi, token signing dan kredensial produksi tetap berada di luar jangkauannya.

```mermaid
flowchart LR
    PR["Pull Request atau Tag Rilis"] --> LINT["Job Lint, Typecheck, dan Unit Test"]
    PR --> INT["Job Integration Test (Testcontainers)"]
    PR --> SEC["Job Security Scan (CodeQL, Audit, Secret)"]
    LINT --> GATE{"Coverage >= 70% dan Audit Lulus?"}
    INT --> GATE
    SEC --> GATE
    GATE -->|"Gagal"| STOP["Blokir Merge ke main"]
    GATE -->|"Lulus"| BUILD["Job Build Image, SBOM, dan Sign Cosign"]
    BUILD --> ENV["Environment Approval (Manual Reviewer)"]
    ENV --> PROD["Deploy via Digest sha256 ke Production"]
```

Empat mekanisme kunci pada workflow Node.js/NestJS modern:

- **Reproducibility (`pnpm install --frozen-lockfile` / `pnpm ci`):** mode frozen lockfile otomatis aktif di CI agar build gagal bila `pnpm-lock.yaml` tidak sinkron. Pada **pnpm 10**, script lifecycle (`postinstall`, dll.) diblokir default hingga diizinkan via `pnpm approve-builds`—perlindungan langsung terhadap malware npm. Peringatan `Ignored build scripts: @swc/core` akan kita lihat di bagian Praktik.
- **Cache store pnpm:** jangan meng-cache folder `node_modules` karena symlink pnpm rapuh lintas runner. Gunakan `actions/setup-node` dengan `cache: 'pnpm'` yang memakai hash `pnpm-lock.yaml` untuk meng-cache global store pnpm.
- **Matrix build:** `strategy.matrix` menjalankan job paralel lintas variasi versi Node.js (misalnya 26 LTS dan canary minor berikutnya) atau shard test suite ([Testcontainers](../../../05-lampiran/glosarium.md#testcontainers) dan e2e). Trade-off-nya adalah menit runner: jalankan matrix penuh pada `main` atau jadwal nightly, bukan setiap commit kecil PR.
- **Concurrency cancellation:** set `cancel-in-progress: true` untuk pull request agar run usang langsung dihentikan saat ada push baru, tetapi **matikan** (`false`) pada job deployment agar migrasi database atau rollout tidak terputus di tengah jalan.

Contoh YAML berikut adalah referensi arsitektur GitHub Actions (tidak dijalankan di lab offline `./kode`):

```yaml
# Referensi konfigurasi GitHub Actions (tidak dijalankan di lab offline ./kode)
name: ci-and-release

on:
  pull_request:
    branches: [main]
  push:
    branches: [main]
    tags: ['v*.*.*']

# Default least privilege: seluruh job mulai tanpa izin tulis
permissions:
  contents: read

concurrency:
  group: ${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: ${{ github.event_name == 'pull_request' }}

jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '26'
          cache: 'pnpm'
      - run: pnpm install --frozen-lockfile
      - run: pnpm run typecheck
      - run: pnpm run build
      - run: pnpm test

  audit:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '26'
          cache: 'pnpm'
      - run: pnpm install --frozen-lockfile
      - run: pnpm audit --audit-level=high
```

> [!TIP]
> Pin setiap GitHub Action (`actions/checkout`, `pnpm/action-setup`) memakai SHA commit 40 karakter penuh alih-alih tag mutable `@v4`, lalu biarkan Dependabot membuka PR pembaruannya secara berkala.

Memisahkan `verify` dan `audit` secara paralel memangkas waktu tunggu developer dengan biaya install ulang dari cache hangat. Pada monorepo sangat besar, Anda bisa mempertimbangkan artifact build bersama hanya bila waktu restore cache mulai mendominasi durasi job.

### Gerbang kualitas otomatis dan coverage gate modul kritis

**Quality gate** adalah ambang otomatis penentu apakah perubahan boleh di-merge atau dirilis. Kesalahan paling umum adalah memakai satu target [code coverage](../../../05-lampiran/glosarium.md#code-coverage) global. Kode DTO, bootstrap, dan utilitas mudah mencapai 95%, sehingga mampu menutupi modul paling berisiko—**`booking`** (anti double-booking, buffer time, reschedule) dan **`billing`** (langganan, kuota, invoice, webhook DP)—yang merosot ke 40%.

Sesuai kriteria penerimaan capstone M4 AntreRapi, gerbang ditegakkan **per modul kritis**: `bookingCoveragePct >= 70` dan `billingCoveragePct >= 70`. Di Vitest, Anda menetapkannya lewat `coverage.thresholds` berbasis glob (`src/booking/**`, `src/billing/**`). Tetap perhatikan tiga keterbatasan ini:

- **Coverage bukan bukti kebenaran:** sebuah [unit test](../../../05-lampiran/glosarium.md#unit-test) dapat mengeksekusi 100% baris tanpa memverifikasi pembulatan rupiah atau status konflik `409`; tetap butuh [integration test](../../../05-lampiran/glosarium.md#integration-test) database nyata.
- **Target terlalu tinggi memicu test rapuh:** memaksa 95% mendorong mocking berlebih terhadap detail internal. Angka 70% pada modul kritis memberi keseimbangan pragmatis antara keamanan regresi dan kecepatan iterasi.
- **Kumpulkan semua alasan gagal:** seperti `CicdGateService`, evaluator mengumpulkan seluruh pelanggaran ke array `reasons` alih-alih berhenti di error pertama, sehingga developer memperbaiki semua masalah dalam satu siklus push.

### Analisis keamanan rantai pasok: CodeQL, Dependabot, dan `pnpm audit`

Pertahanan berlapis memadukan empat pemindai berbeda karena tiap alat mengamati risiko yang berlainan:

| Alat | Jenis | Apa yang ditangkap | Contoh di NestJS | Keterbatasan |
|---|---|---|---|---|
| **CodeQL** | SAST semantik | Taint flow dari input user ke sink sensitif | [SQL injection](../../../05-lampiran/glosarium.md#sql-injection), [XSS](../../../05-lampiran/glosarium.md#xss), SSRF, path traversal | Tidak menangkap bug isolasi multi-tenant atau salah konfigurasi cloud |
| **Dependabot** | Otomasi dependency | Versi npm / GitHub Action usang atau ber-advisory | PR patch `@nestjs/core`, `zod`, atau SHA `actions/checkout` | Berisik jika update tidak dikelompokkan (`groups`) |
| **`pnpm audit`** | SCA lockfile | CVE/GHSA pada dependency langsung & transitif | Parser HTTP atau YAML rentan DoS (`high`/`critical`) | Tidak menilai reachability kode rentan di runtime |
| **Secret scanning** | Pola & entropi | Token API, private key, DSN database ter-commit | Key payment gateway sandbox atau SA JSON di file test | Potensi false positive pada fixture acak |

- **CodeQL** membangun database semantik TypeScript untuk melacak aliran data lintas fungsi. Mode analisis tanpa compile biner (`none`/`autobuild`) cocok untuk NestJS; unggah hasil SARIF ke tab Security GitHub memakai izin `security-events: write` khusus pada job tersebut.
- **Dependabot** idealnya mengaktifkan *security updates* sekaligus *version updates* via `.github/dependabot.yml` (ekosistem `npm` dan `github-actions`) dengan jadwal mingguan dan grouping minor/patch. Perlakukan setiap PR Dependabot seperti contributor biasa yang wajib lulus CI penuh—jangan auto-merge update major.
- **`pnpm audit --audit-level=high`** mengembalikan exit code `1` bila ada CVE `high`/`critical`. Jika patch belum tersedia untuk `devDependencies` yang tidak masuk image runtime, jangan mematikan audit total. Gunakan **waiver terdokumentasi**: catat ID GHSA, alasan non-reachability/mitigasi, nama reviewer, dan **tanggal kedaluwarsa** (14–30 hari) melalui `--ignore GHSA-...` atau `audit.ignore` di `pnpm-workspace.yaml` agar melewati code review PR. Untuk blocker runtime, padukan dengan `pnpm audit --prod --audit-level=high`.

### SBOM (SPDX & CycloneDX), SLSA provenance, dan image signing dengan Cosign

**[SBOM](../../../05-lampiran/glosarium.md#sbom) (Software Bill of Materials)** adalah inventaris terstruktur (JSON/XML) seluruh komponen, versi, dan lisensi di dalam image container final—termasuk library OS seperti OpenSSL atau glibc, bukan sekadar `package.json`. Saat CVE kritis diumumkan, SBOM memungkinkan tim langsung melacak image produksi terdampak tanpa membuka container satu per satu.

| Aspek | SPDX (ISO/IEC 5962) | CycloneDX (Ecma-424 / OWASP) |
|---|---|---|
| Tata kelola | Linux Foundation | OWASP Foundation |
| Kekuatan utama | Kepatuhan lisensi & audit legal file-level | Keamanan aplikasi, dependency graph, VEX, dan CBOM |
| Fokus pemilihan | Audit lisensi enterprise formal | Manajemen kerentanan API/SaaS di CI/CD |

SBOM menjawab *"apa isinya?"*, sedangkan **SLSA** dan **Cosign** menjawab *"apakah build-nya tepercaya dan belum diubah?"*:

- **SLSA Provenance (`slsa.dev/provenance/v1`):** attestation `in-toto` yang mencatat commit sumber, parameter build, dan identitas builder. Build Track **Level 1** mendokumentasikan provenance; **Level 2** mewajibkan tanda tangan dari hosted CI; **Level 3** menambah isolasi build ephemeral tahan manipulasi; **Level 4** menuntut review multi-pihak dan build hermetik/reproducible.
- **Digest `@sha256:` vs tag mutable:** berbeda dengan `:latest` atau `:v1.4.0` yang dapat dipindahkan, [digest](../../../05-lampiran/glosarium.md#digest) SHA-256 bersifat immutable. Satu byte berubah berarti digest berubah.
- **Cosign keyless (Sigstore):** tanpa menyimpan kunci privat jangka panjang di CI, Cosign memanfaatkan token OIDC GitHub (`id-token: write`) dan kunci ephemeral di memori. **Fulcio** menerbitkan sertifikat pendek (±10 menit) yang terikat ke identitas workflow, **Rekor** mencatat tanda tangan ke transparency log append-only, lalu [signature](../../../05-lampiran/glosarium.md#signature) disimpan bersama image di GHCR.

Saat verifikasi di cluster atau pipeline deploy, wajib sertakan `--certificate-identity` dan `--certificate-oidc-issuer`. Tanpa kedua flag itu, image bertanda tangan akun GitHub acak tetap dapat lolos karena sama-sama dipercaya Fulcio.

```bash
# Referensi perintah Cosign pada pipeline GitHub Actions / verifikasi admission
# 1. Tandatangani image berdasarkan digest immutable (bukan tag :latest)
cosign sign --yes ghcr.io/antrerapi/api@sha256:<DIGEST_64_HEX>

# 2. Verifikasi tanda tangan beserta issuer dan identitas workflow sumber
cosign verify \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com \
  --certificate-identity "https://github.com/antrerapi/platform/.github/workflows/release.yml@refs/tags/v1.4.0" \
  ghcr.io/antrerapi/api@sha256:<DIGEST_64_HEX>
```

### GitHub Environments, OIDC federation, dan strategi versioning rilis

**GitHub Environments** (`staging`, `production`) memisahkan hak rilis dengan protection rules: *required reviewers* (menahan deploy hingga disetujui manusia kedua), pembatasan branch/tag (`main` atau `v*.*.*`), serta konfigurasi per [environment](../../../05-lampiran/glosarium.md#environment).

Untuk autentikasi cloud, ganti file JSON statis dengan **OIDC Federation (Workload Identity Federation)** sebagai bagian dari [secret management](../../../05-lampiran/glosarium.md#secret-management):

```mermaid
sequenceDiagram
    participant GHA as GitHub Actions (env: production)
    participant OIDC as GitHub OIDC Provider
    participant IAM as Cloud IAM (Workload Identity)
    participant CR as Registry / Cloud Run

    GHA->>OIDC: Minta JWT (permission id-token: write)
    OIDC-->>GHA: JWT berumur pendek (sub: repo + environment:production)
    GHA->>IAM: Tukar JWT dengan credential sementara
    IAM->>IAM: Validasi issuer, aud, dan claim sub
    IAM-->>GHA: Access token sementara (hitungan menit)
    GHA->>CR: Deploy digest sha256 terverifikasi
```

Trust policy IAM cloud **wajib** memeriksa repository sekaligus claim `environment` (`repo:org/repo:environment:production`) di dalam `sub`, agar workflow di branch fitur tidak dapat menukar JWT menjadi token produksi.

Sementara itu, **SemVer** (`vMAJOR.MINOR.PATCH`) menyatukan tag Git, catatan rilis, dan digest GHCR: **MAJOR** untuk perubahan breaking API, **MINOR** untuk fitur kompatibel baru, dan **PATCH** untuk perbaikan bug/keamanan. Saat insiden terjadi, operator dapat langsung rollback ke digest tag rilis sebelumnya yang sudah ditandatangani.

### Peta arsitektur lab simulasi lokal vs infrastruktur production

Agar tidak rancu antara pengujian offline dan sistem produksi, tabel berikut memetakan batas tegas antara lab `./kode/` dan infrastruktur **Capstone M4**:

| Komponen | Lab simulasi lokal (`kode/antrerapi-cicd` & `solusi/`) | Infrastruktur produksi (M4) |
|---|---|---|
| Evaluasi gate | `POST /v1/cicd/evaluate` memeriksa 6 aturan dari payload JSON | GitHub Actions YAML + branch protection |
| Coverage | Angka simulasi `bookingCoveragePct` / `billingCoveragePct` | Laporan Vitest/Istanbul dari unit + Testcontainers |
| Keamanan kode | Field `criticalOrHighCves` & `shouldFailAudit` (`latihan-2`) | CodeQL, Dependabot, secret scan, `pnpm audit` |
| SBOM & Signing | Boolean `hasSbom`, `cosignSigned`, substring `@sha256:` | BuildKit, Syft/`cdxgen`, GHCR, Cosign (Fulcio/Rekor) |
| Auth & Approval | Tidak memanggil cloud API eksternal | OIDC (`id-token: write`), Cloud WIF, GitHub Environments |

## Praktik

Pada bagian praktik ini, kita membedah proyek nyata di [kode/antrerapi-cicd](kode/README.md) file demi file, memahami alasan setiap konfigurasi, lalu menjalankan skrip verifikasi otomatis dan keempat latihan mandiri.

### Langkah 1 · Memeriksa konfigurasi proyek, TypeScript 7, dan Vitest

Proyek `antrerapi-cicd` memakai NestJS `12.6.3`, TypeScript `7.0.2`, pnpm `10.15.0`, dan Vitest `5.1.2` dengan `type: "module"` (ESM). Semua versi dependency di-pin secara eksak tanpa tanda `^` atau `~` untuk mencegah pergeseran versi tak terduga saat install.

Mari kita periksa `kode/antrerapi-cicd/package.json`:

```json
{
  "name": "antrerapi-cicd",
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

Perhatikan field `"packageManager": "pnpm@10.15.0"` yang mengunci versi package manager agar Corepack atau CI menggunakan perilaku pnpm yang identik. Perhatikan pula pemisahan script `build` (memakai `tsconfig.build.json` yang mengecualikan folder `test/`) dan `typecheck` (memakai `tsc --noEmit` terhadap seluruh `src/`, `test/`, dan `vitest.config.ts`). Pemisahan ini memastikan file test tetap diperiksa ketatnya oleh compiler TypeScript tanpa ikut masuk ke artefak produksi di `dist/`.

Berikut isi `tsconfig.json` dan `tsconfig.build.json`:

```json
// File: kode/antrerapi-cicd/tsconfig.json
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

```json
// File: kode/antrerapi-cicd/tsconfig.build.json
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

Karena `module` memakai `nodenext`, setiap import lokal di file `.ts` menggunakan ekstensi `.js` (seperti `'./cicd-gate.service.js'`) sesuai resolusi ESM standar Node.js. Sementara itu, `vitest.config.ts` mendaftarkan `unplugin-swc` agar dekorator dan metadata TypeScript (`emitDecoratorMetadata`) milik NestJS ditranspilasi dengan benar selama pengujian:

```typescript
// File: kode/antrerapi-cicd/vitest.config.ts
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

### Langkah 2 · Membedah logika kebijakan di `CicdGateService`

Inti domain modul ini berada di [cicd-gate.service.ts](kode/antrerapi-cicd/src/cicd-gate.service.ts). Service ini menerima objek `PipelineEvaluationInput` dan mengembalikan `PipelineGateResult` yang memuat boolean `passed` serta daftar lengkap `reasons`.

```typescript
// File: src/cicd-gate.service.ts
import { Injectable } from '@nestjs/common';

export interface PipelineEvaluationInput {
  bookingCoveragePct: number;
  billingCoveragePct: number;
  criticalOrHighCves: number;
  hasSbom: boolean;
  cosignSigned: boolean;
  imageRef: string;
}

export interface PipelineGateResult {
  passed: boolean;
  reasons: string[];
}

@Injectable()
export class CicdGateService {
  evaluate(input: PipelineEvaluationInput): PipelineGateResult {
    const reasons: string[] = [];
    if (input.bookingCoveragePct < 70) {
      reasons.push('Coverage modul Booking di bawah 70%');
    }
    if (input.billingCoveragePct < 70) {
      reasons.push('Coverage modul Billing di bawah 70%');
    }
    if (input.criticalOrHighCves > 0) {
      reasons.push(`Ditemukan ${input.criticalOrHighCves} CVE high/critical`);
    }
    if (!input.hasSbom) {
      reasons.push('SBOM belum dibuat');
    }
    if (!input.cosignSigned) {
      reasons.push('Image belum ditandatangani dengan cosign');
    }
    if (!input.imageRef.includes('@sha256:')) {
      reasons.push('Referensi image wajib memakai digest @sha256:');
    }

    return { passed: reasons.length === 0, reasons };
  }
}
```

Beberapa keputusan desain dan edge case penting yang patut Anda cermati dari kode di atas:

- **Semua pemeriksaan dievaluasi (collecting parameter):** ketimbang langsung `return { passed: false, ... }` pada syarat pertama yang gagal, service mengumpulkan seluruh pelanggaran ke array `reasons`. Pendekatan ini jauh lebih ramah bagi developer di pull request karena seluruh perbaikan bisa dikerjakan sekaligus dalam satu iterasi.
- **Pemisahan `bookingCoveragePct` dan `billingCoveragePct`:** tidak ada penggabungan rata-rata. Jika Booking `99%` tetapi Billing `69%`, gerbang tetap menolak rilis.
- **Batas validasi `imageRef.includes('@sha256:')`:** untuk lab dasar, pengecekan substring sudah membedakan tag mutable `:latest` dari referensi digest. Namun di produksi, pengecekan ini **belum cukup ketat**: string seperti `ghcr.io/antrerapi/api@sha256:pendek` atau `evil.example/api@sha256:abc` akan tetap lolos. Di sistem nyata, gunakan regex digest SHA-256 penuh (`/@sha256:[a-f0-9]{64}$/`) sekaligus whitelist registry resmi (`ghcr.io/antrerapi/`).
- **Ketiadaan penanganan nilai `NaN` atau negatif:** bila input `bookingCoveragePct` berupa `NaN` (karena bug parsing laporan coverage) atau `criticalOrHighCves` berupa `-1`, kondisi `< 70` dan `> 0` di JavaScript bernilai `false` sehingga diam-diam meloloskan rilis! Inilah mengapa validasi schema runtime di controller sangat krusial.

### Langkah 3 · Memeriksa controller HTTP, module, dan bootstrap

[cicd-gate.controller.ts](kode/antrerapi-cicd/src/cicd-gate.controller.ts) mengekspos evaluator lewat endpoint `POST /v1/cicd/evaluate`. Perhatikan juga `app.module.ts` yang mendaftarkan controller dan service ke DI container NestJS, serta `main.ts` yang mengaktifkan `enableShutdownHooks()` agar proses NestJS menangani sinyal `SIGTERM` dari container runtime dengan bersih.

```typescript
// File: src/cicd-gate.controller.ts
import { Body, Controller, Post } from '@nestjs/common';
import { CicdGateService, type PipelineEvaluationInput } from './cicd-gate.service.js';

@Controller('v1/cicd')
export class CicdGateController {
  constructor(private readonly gateService: CicdGateService) {}

  @Post('evaluate')
  evaluate(@Body() body: PipelineEvaluationInput) {
    return this.gateService.evaluate(body);
  }
}
```

```typescript
// File: src/app.module.ts
import { Module } from '@nestjs/common';
import { CicdGateController } from './cicd-gate.controller.js';
import { CicdGateService } from './cicd-gate.service.js';

@Module({
  controllers: [CicdGateController],
  providers: [CicdGateService],
})
export class AppModule {}
```

```typescript
// File: src/main.ts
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

Cermati dua detail praktis pada `CicdGateController`:

1. **Status HTTP default `201 Created`:** di NestJS, method `@Post()` mengembalikan status `201` secara default. Karena endpoint ini melakukan evaluasi kebijakan (bukan membuat resource baru di database), banyak tim menambahkan dekorator `@HttpCode(200)` pada endpoint RPC-style agar semantik HTTP lebih akurat. Pada proyek lab ini, kita tetap mempertahankan default `201` agar konsisten dengan test suite yang ada.
2. **Import tipe dengan `type` keyword (`import { ..., type PipelineEvaluationInput }`):** diwajibkan oleh aturan ESM modern dan TypeScript agar bundler/compiler tahu bahwa `PipelineEvaluationInput` hanya ada saat compile-time. Hal ini sekaligus mengingatkan kita bahwa saat runtime JSON diterima dari HTTP, TypeScript interface sudah terhapus total—kita membahas cara menutup celah ini dengan `zod` (yang sudah tersedia di `package.json`) pada bagian Kesalahan umum.

### Langkah 4 · Menelaah integration test HTTP dengan Vitest dan Supertest

File [cicd-gate.spec.ts](kode/antrerapi-cicd/test/cicd-gate.spec.ts) menggunakan `@nestjs/testing` dan `supertest` untuk memuat `AppModule` secara utuh di memori dan menguji dua skenario kontras: rilis yang memenuhi semua syarat vs rilis yang melanggar beberapa kebijakan sekaligus.

```typescript
// File: test/cicd-gate.spec.ts
import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import { AppModule } from '../src/app.module.js';

describe('Modul 43 · CI/CD & Supply Chain Gate', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('meluluskan rilis yang memenuhi coverage >= 70%, 0 CVE, SBOM, dan cosign digest', async () => {
    const passRes = await request(app.getHttpServer())
      .post('/v1/cicd/evaluate')
      .send({
        bookingCoveragePct: 78,
        billingCoveragePct: 74,
        criticalOrHighCves: 0,
        hasSbom: true,
        cosignSigned: true,
        imageRef: 'ghcr.io/antrerapi/api@sha256:abc123',
      })
      .expect(201);
    expect(passRes.body.passed).toBe(true);

    const failRes = await request(app.getHttpServer())
      .post('/v1/cicd/evaluate')
      .send({
        bookingCoveragePct: 62,
        billingCoveragePct: 75,
        criticalOrHighCves: 1,
        hasSbom: false,
        cosignSigned: false,
        imageRef: 'ghcr.io/antrerapi/api:latest',
      })
      .expect(201);
    expect(failRes.body.passed).toBe(false);
    expect(failRes.body.reasons.length).toBeGreaterThanOrEqual(4);
  });
});
```

Pada skenario kedua (`failRes`), input sengaja melanggar lima aturan sekaligus (`bookingCoveragePct: 62`, `criticalOrHighCves: 1`, `hasSbom: false`, `cosignSigned: false`, dan `imageRef: '...:latest'`). `expect(failRes.body.reasons.length).toBeGreaterThanOrEqual(4)` memverifikasi bahwa evaluator tidak berhenti dini. Di proyek produksi, Anda sebaiknya memperketat assertion menjadi `toHaveLength(5)` serta memeriksa isi tiap pesan error dan boundary value (`69.99` vs `70`, `0` vs `1` CVE) agar tidak ada syarat yang hilang secara diam-diam.

### Langkah 5 · Membedah skrip otomatisasi `kode/uji.ps1`

Untuk meniru urutan gerbang CI lokal secara konsisten di Windows PowerShell, [uji.ps1](kode/uji.ps1) menggabungkan empat tahap berurutan dengan `$ErrorActionPreference = 'Stop'` dan pemeriksaan eksplisit `$LASTEXITCODE` setelah setiap perintah native:

```powershell
# File: kode/uji.ps1
$ErrorActionPreference = 'Stop'
Push-Location (Join-Path $PSScriptRoot 'antrerapi-cicd')
try {
    pnpm install --frozen-lockfile
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    pnpm run build
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    pnpm run typecheck
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    pnpm test
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    Write-Host 'LULUS antrerapi-cicd'
} finally {
    Pop-Location
}
```

Pemeriksaan `$LASTEXITCODE -ne 0` sangat penting di PowerShell karena `$ErrorActionPreference = 'Stop'` hanya otomatis menghentikan exception cmdlet PowerShell, bukan selalu exit code non-zero dari executable eksternal seperti `pnpm` atau `tsc`. Pola fail-fast dengan `try ... finally { Pop-Location }` juga memastikan direktori kerja terminal Anda selalu kembali rapi walau salah satu tahap gagal.

### Menjalankan dan menguji

Dari direktori modul `03-nestjs/bagian-5-devops/43-ci-cd-dan-supply-chain-security`, jalankan skrip pengujian proyek NestJS dan seluruh test solusi latihan menggunakan PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Hasil yang diharapkan:

```text
Lockfile is up to date, resolution step is skipped
Already up to date

╭ Warning ─────────────────────────────────────────────────────────────────────╮
│                                                                              │
│   Ignored build scripts: @swc/core.                                          │
│   Run "pnpm approve-builds" to pick which dependencies should be allowed     │
│   to run scripts.                                                            │
│                                                                              │
╰──────────────────────────────────────────────────────────────────────────────╯

Done in 968ms using pnpm v10.15.0

> antrerapi-cicd@0.1.0 build ...\kode\antrerapi-cicd
> tsc -p tsconfig.build.json


> antrerapi-cicd@0.1.0 typecheck ...\kode\antrerapi-cicd
> tsc --noEmit


> antrerapi-cicd@0.1.0 test ...\kode\antrerapi-cicd
> vitest run


 RUN  v5.1.2 .../kode/antrerapi-cicd

 ✓ test/cicd-gate.spec.ts (1 test) 3061ms
   ✓ Modul 43 · CI/CD & Supply Chain Gate (1)
     ✓ meluluskan rilis yang memenuhi coverage >= 70%, 0 CVE, SBOM, dan cosign digest 312ms

 Test Files  1 passed (1)
      Tests  1 passed (1)
   Start at  03:36:19
   Duration  19.95s (import 83%, tests 16%, transform 1%)

LULUS antrerapi-cicd
```

Perhatikan pesan peringatan `Ignored build scripts: @swc/core` dari pnpm 10.15.0: ini adalah bukti nyata perlindungan supply chain aktif secara default. Karena paket `@swc/core` sudah menyertakan binary terkompilasi lewat optional dependencies platform, test tetap lulus tanpa menjalankan skrip install arbitrer.

Untuk menjalankan keempat test solusi latihan dengan test runner bawaan Node.js 26:

```powershell
node --test .\solusi\latihan-1\coverage-gate.test.ts .\solusi\latihan-2\audit-cve-policy.test.ts .\solusi\latihan-3\sbom-cosign-verify.test.ts .\solusi\latihan-4\semver-release-tag.test.ts
```

Hasil yang diharapkan:

```text
✔ Coverage gate mewajibkan >= 70% untuk modul Booking dan Billing (1.105ms)
✔ Audit CVE gagal bila ada high/critical tanpa waiver (1.4306ms)
✔ Artefak rilis wajib punya digest sha256, SBOM, dan cosign (0.9285ms)
✔ Tag rilis harus mengikuti pola SemVer vMAJOR.MINOR.PATCH (1.0436ms)
ℹ tests 4
ℹ suites 0
ℹ pass 4
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 192.2098
```

## Konvensi & best practice production

Tim backend dan platform engineering profesional menerapkan seperangkat aturan baku agar pipeline CI/CD tetap aman sekaligus cepat di-debug ketika jumlah service bertambah:

1. **Prinsip least privilege pada `permissions` workflow:** selalu mulai dengan `permissions: contents: read` (atau bahkan `permissions: {}`) di tingkat workflow, lalu tambahkan izin tulis hanya pada job yang benar-benar membutuhkannya (`packages: write` untuk push image, `id-token: write` untuk OIDC/Cosign, `security-events: write` untuk unggah SARIF CodeQL).
2. **Pinning dependency dan GitHub Action:** kunci seluruh versi package aplikasi di `pnpm-lock.yaml` (dan selalu jalankan `--frozen-lockfile` atau `pnpm ci`). Untuk GitHub Action pihak ketiga di workflow produksi, pin menggunakan SHA commit 40 karakter penuh disertai komentar versi (mis. `# v4.x.x`) dan biarkan Dependabot mengurus pembaruan rutinnya.
3. **Pemisahan artefak build dan deployment (build once, deploy many):** bangun image container tepat satu kali pada commit rilis, pindai SBOM serta CVE pada image itu, tandatangani digest-nya dengan Cosign, lalu promosikan **digest yang sama** dari `staging` ke `production`. Jangan pernah me-rebuild ulang image khusus untuk produksi karena isi dependency transitif atau base OS image bisa berubah diam-diam di antara dua waktu build.
4. **Kontrol skrip install pnpm 10:** kelola daftar dependency yang boleh menjalankan `postinstall` secara sadar menggunakan `pnpm approve-builds` / konfigurasi workspace. Menolak skrip lifecycle secara default menutup vektor serangan supply chain populer pada ekosistem npm.
5. **Tata kelola waiver CVE berbatas waktu:** setiap pengecualian `high`/`critical` wajib memuat ID GHSA/CVE, alasan reachability atau kompensasi kontrol, nama reviewer yang menyetujui, dan tanggal kedaluwarsa maksimal 14–30 hari. Jadikan waiver yang sudah kedaluwarsa sebagai kegagalan otomatis di CI.
6. **Gunakan reusable workflow dan branch protection:** di monorepo atau multi-service (seperti `api`, `worker`, `notification-service`, dan `billing-service` di AntreRapi), ekstrak logika build/SBOM/sign ke reusable workflow (`.github/workflows/_build-and-sign.yml`). Aktifkan branch protection pada `main` yang mewajibkan minimal 1 approval review manusia dan seluruh status check kritis berstatus hijau sebelum tombol merge dapat ditekan.
7. **Pisahkan eksekusi migrasi database dari rollout aplikasi:** sebelum container baru ber-digest `@sha256:` menerima trafik pengguna, jalankan migrasi skema dengan pola expand/contract sebagai job terpisah (dibahas lebih lanjut di Modul 46) agar rollback revisi aplikasi tetap aman tanpa merusak data.

> [!IMPORTANT]
> **Di production:** Jangan pernah menggunakan tag mutable seperti `:latest` saat deploy dari CI ke Kubernetes atau Cloud Run. Gunakan digest SHA-256 (`ghcr.io/org/antrerapi@sha256:...`) yang sudah ditandatangani oleh `cosign` dan diverifikasi beserta `--certificate-identity` dan `--certificate-oidc-issuer`.

## Kesalahan umum (anti-pattern)

Berikut lima kesalahan nyata yang kerap ditemui pada pipeline CI/CD layanan Node.js dan NestJS, lengkap dengan akibat serta perbaikannya.

### 1. Menerima tag mutable `:latest` atau substring digest lemah

Pada [cicd-gate.service.ts](kode/antrerapi-cicd/src/cicd-gate.service.ts), pengecekan sederhana `.includes('@sha256:')` memang menolak `:latest`, tetapi tetap menerima input cacat atau digest yang tidak lengkap. Versi yang lebih parah adalah tidak memeriksa digest sama sekali:

```typescript
// Pseudo-code anti-pattern (salah)
function isDeployableImage(imageRef: string): boolean {
  return imageRef.startsWith('ghcr.io/antrerapi/') && imageRef.length > 0;
}
```

Akibatnya: pipeline dapat men-deploy `ghcr.io/antrerapi/api:latest` atau `:main`. Jika registry tertimpa oleh push berikutnya atau terjadi rollback parsial antar-node Kubernetes, dua pod dari deployment yang sama dapat menjalankan versi kode yang berbeda tanpa jejak jelas. String digest yang tidak valid seperti `@sha256:abc` juga dapat menyamarkan kesalahan templating variable di CI.

```typescript
// Contoh perbaikan dengan validasi digest SHA-256 penuh (benar)
const IMMUTABLE_IMAGE_RE = /^ghcr\.io\/antrerapi\/[a-z0-9-]+@sha256:[a-f0-9]{64}$/;

function isDeployableImage(imageRef: string): boolean {
  return IMMUTABLE_IMAGE_RE.test(imageRef);
}
```

### 2. Mengandalkan TypeScript `interface` tanpa validasi runtime pada controller gate

Perhatikan implementasi di [cicd-gate.controller.ts](kode/antrerapi-cicd/src/cicd-gate.controller.ts) saat ini:

```typescript
// File: src/cicd-gate.controller.ts (terbatas untuk produksi — tanpa validasi runtime)
@Post('evaluate')
evaluate(@Body() body: PipelineEvaluationInput) {
  return this.gateService.evaluate(body);
}
```

Akibatnya: setelah dikompilasi ke JavaScript, `interface PipelineEvaluationInput` lenyap sepenuhnya. Jika pemanggil mengirim `{ "bookingCoveragePct": "bukan-angka", "criticalOrHighCves": -1, "hasSbom": true, "cosignSigned": true, "imageRef": "ghcr.io/antrerapi/api@sha256:..." }`, evaluasi `"bukan-angka" < 70` dan `-1 > 0` di JavaScript sama-sama menghasilkan `false` sehingga gerbang keamanan **diam-diam meluluskan rilis berbahaya (fail-open)**. Perbaikannya adalah memvalidasi payload menggunakan Zod (sudah terpasang di `package.json` proyek ini) sebelum masuk ke `CicdGateService`:

```typescript
// Contoh perbaikan validasi runtime dengan Zod (benar)
import { BadRequestException, Body, Controller, Post } from '@nestjs/common';
import { z } from 'zod';
import { CicdGateService } from './cicd-gate.service.js';

const pipelineInputSchema = z.object({
  bookingCoveragePct: z.number().min(0).max(100),
  billingCoveragePct: z.number().min(0).max(100),
  criticalOrHighCves: z.number().int().min(0),
  hasSbom: z.boolean(),
  cosignSigned: z.boolean(),
  imageRef: z.string().regex(/^ghcr\.io\/antrerapi\/[a-z0-9-]+@sha256:[a-f0-9]{64}$/),
});

@Controller('v1/cicd')
export class CicdGateController {
  constructor(private readonly gateService: CicdGateService) {}

  @Post('evaluate')
  evaluate(@Body() body: unknown) {
    const parsed = pipelineInputSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    return this.gateService.evaluate(parsed.data);
  }
}
```

### 3. Menyimpan token GHCR atau credential cloud jangka panjang di GitHub Secrets

```yaml
# Referensi konfigurasi anti-pattern (salah)
jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - name: Auth GCP dengan JSON statis
        run: echo '${{ secrets.GCP_SA_KEY_JSON }}' > key.json
      - name: Push dengan PAT permanen
        run: echo '${{ secrets.GHCR_PAT }}' | docker login ghcr.io -u bot --password-stdin
```

Akibatnya: kunci privat dan token permanen tidak memiliki masa kedaluwarsa pendek. Apabila workflow pihak ketiga bocor, log tidak tersensor, atau satu runner self-hosted disusupi, penyerang memperoleh akses terus-menerus sampai tim menyadari dan merotasi secret secara manual.

```yaml
# Referensi konfigurasi dengan OIDC federation (benar)
jobs:
  deploy:
    runs-on: ubuntu-latest
    environment: production
    permissions:
      contents: read
      id-token: write
      packages: write
    steps:
      - uses: actions/checkout@v4
      - uses: google-github-actions/auth@v2
        with:
          workload_identity_provider: ${{ vars.GCP_WIF_PROVIDER }}
          service_account: ${{ vars.GCP_DEPLOY_SA }}
```

> [!WARNING]
> **Jebakan:** Menyimpan token GHCR atau cloud service account JSON jangka panjang di GitHub Secrets meningkatkan risiko kebocoran dan memperluas dampak kompromi runner. Gunakan `id-token: write` (OIDC federation) agar token hanya berumur beberapa menit dan terikat ke repository serta environment tertentu.

### 4. Memakai rata-rata coverage global untuk menyembunyikan celah modul kritis

```typescript
// Pseudo-code anti-pattern (salah)
function passesCoverage(totalLinesCovered: number, totalLines: number): boolean {
  return (totalLinesCovered / totalLines) * 100 >= 70;
}
```

Akibatnya: misalkan modul utilitas memiliki 800 baris dengan coverage 95%, sementara modul `booking` hanya 200 baris dengan coverage 25%. Rata-rata global tetap menunjukkan 81% (`lulus`), padahal alur kunci reservasi dan pencegahan double-booking nyaris tidak terlindungi oleh test.

```typescript
// Contoh perbaikan berbasis modul kritis (benar)
function passesModuleCoverage(bookingPct: number, billingPct: number): boolean {
  return bookingPct >= 70 && billingPct >= 70;
}
```

### 5. Mengabaikan CVE tanpa waiver terdokumentasi dan batas kedaluwarsa

```typescript
// Pseudo-code anti-pattern (salah)
function shouldFailAudit(advisories: Array<{ severity: string }>): boolean {
  // Dimatikan sementara agar rilis Jumat sore cepat lewat
  return false;
}
```

Akibatnya: "pengecualian sementara" berubah menjadi kebutaan permanen. Patch keamanan kritis untuk library HTTP atau parser token bisa terlewat berbulan-bulan tanpa diketahui tim keamanan maupun auditor.

```typescript
// Contoh perbaikan dengan waiver berbatas waktu (benar)
interface AdvisoryWithExpiry {
  id: string;
  severity: 'low' | 'moderate' | 'high' | 'critical';
  waivedUntilIso?: string;
}

function shouldFailAudit(advisories: AdvisoryWithExpiry[], now: Date): boolean {
  return advisories.some((a) => {
    if (a.severity !== 'high' && a.severity !== 'critical') return false;
    if (!a.waivedUntilIso) return true;
    return new Date(a.waivedUntilIso).getTime() <= now.getTime();
  });
}
```

Perhatikan penggunaan parameter `now: Date` agar fungsi tetap deterministik saat diuji dengan clock palsu di unit test—selaras dengan prinsip pengujian waktu di panduan track ini.

## Di dunia nyata

Pada platform SaaS multi-tenant seperti **AntreRapi (PT Antre Rapi Nusantara)** di Bandung, satu cluster atau revisi Cloud Run melayani ratusan salon, barbershop, klinik kecantikan, dan studio secara bersamaan. Konsekuensi dari kegagalan CI/CD atau serangan rantai pasok di bisnis B2B SaaS berlipat ganda karena **blast radius-nya lintas tenant**:

- **Dampak kepercayaan dan bisnis UMKM:** jika bug di modul `billing` atau `booking` lolos ke `main` pada Jumat siang menjelang akhir pekan, ratusan usaha jasa mengalami jadwal bentrok atau tagihan langganan salah hitung secara serentak. Karena itu coverage gate spesifik pada kedua modul tersebut jauh lebih bernilai daripada mengejar angka global 90% di kode boilerplate.
- **Kewajiban pelindungan data pribadi (UU PDP):** tenant mempercayakan nama, nomor WhatsApp, riwayat kunjungan, dan data transaksi pelanggan mereka ke AntreRapi. Bila sebuah paket npm terkompromi atau token GHCR bocor lalu menyuntikkan backdoor ke image API, seluruh data pelanggan lintas tenant berisiko terdampak dan memicu kewajiban notifikasi insiden kebocoran data.
- **Kesiapan audit pelanggan enterprise dan mitra payment gateway:** saat startup berkembang menawarkan paket Business atau terintegrasi dengan penyedia payment gateway, tim keamanan mitra sering meminta bukti praktik SDLC yang matang: siapa yang menyetujui rilis produksi (GitHub Environments), daftar komponen perangkat lunak terbaru (SBOM), dan bukti tidak ada kerentanan kritis tak tertangani (`pnpm audit` + waiver bertanggal). Pipeline yang rapi sejak awal membuat proses audit ini menjadi ekspor laporan rutin, bukan proyek darurat berminggu-minggu.
- **Keseimbangan kecepatan vs keamanan:** di startup kecil, gerbang CI yang terlalu lambat (misalnya 35 menit per pull request) akan mendorong developer mencari jalan pintas atau melakukan merge di luar aturan. Dengan memisahkan check cepat (`lint`, `typecheck`, `unit test`), menjalankan `audit` serta `CodeQL` paralel, meng-cache store pnpm, dan membatalkan run PR usang lewat `concurrency`, feedback harian tetap selesai dalam hitungan beberapa menit sambil tetap mempertahankan keamanan tingkat produksi.

## Latihan

Kerjakan keempat latihan berjenjang berikut secara mandiri sebelum membuka folder `solusi/`. Jalankan masing-masing test memakai test runner bawaan Node.js (`node --test <path-file>`).

1. **[Dasar] Coverage Gate (`solusi/latihan-1`)**
   Buat fungsi `passesCoverageGate(bookingPct, billingPct)` yang memastikan coverage modul `booking` dan `billing` masing-masing minimal `70%`. Bandingkan implementasi Anda dengan [solusi/latihan-1/README.md](solusi/latihan-1/README.md) dan `solusi/latihan-1/coverage-gate.test.ts`.
   - *Kriteria selesai:* perintah `node --test .\solusi\latihan-1\coverage-gate.test.ts` lulus; input `(72, 70)` mengembalikan `true` dan `(68, 85)` mengembalikan `false`.

2. **[Menengah] Audit CVE Policy (`solusi/latihan-2`)**
   Buat fungsi `shouldFailAudit(advisories)` yang menerima daftar advisory bertipe `{ id, severity, waived }` dan mengembalikan `true` bila ada minimal satu kerentanan `high` atau `critical` dengan `waived === false`. Advisory `moderate` atau `low`, serta advisory yang sudah memiliki waiver valid, tidak boleh menggagalkan pipeline. Bandingkan dengan [solusi/latihan-2/README.md](solusi/latihan-2/README.md) dan `solusi/latihan-2/audit-cve-policy.test.ts`.
   - *Kriteria selesai:* perintah `node --test .\solusi\latihan-2\audit-cve-policy.test.ts` lulus untuk kasus `moderate` tanpa waiver (`false`), `critical` tanpa waiver (`true`), dan `high` dengan waiver (`false`).

3. **[Menengah] SBOM & Cosign Verify (`solusi/latihan-3`)**
   Buat fungsi `verifyReleaseArtifact(imageRef, sbomFormat, cosignVerified)` yang memvalidasi bahwa artefak rilis merujuk digest `@sha256:`, memakai format SBOM `spdx` atau `cyclonedx`, dan telah lolos verifikasi `cosign`. Bandingkan dengan [solusi/latihan-3/README.md](solusi/latihan-3/README.md) dan `solusi/latihan-3/sbom-cosign-verify.test.ts`.
   - *Kriteria selesai:* perintah `node --test .\solusi\latihan-3\sbom-cosign-verify.test.ts` lulus; `ghcr.io/antrerapi/api@sha256:9f86d` dengan `cyclonedx` dan `cosignVerified = true` mengembalikan `true`, sedangkan tag `:latest` mengembalikan `false`.

4. **[Tantangan] SemVer Release Tag (`solusi/latihan-4`)**
   Buat fungsi `isValidReleaseTag(tag)` yang memvalidasi tag rilis Git sesuai pola SemVer `vMAJOR.MINOR.PATCH` sebelum workflow diizinkan membangun rilis dan menerbitkan release notes. Sebagai latihan pengayaan mandiri tambahan, coba perluas fungsi ini secara lokal agar menerima tag pra-rilis seperti `v1.4.0-rc.1` dan perketat regex `@sha256:` di `CicdGateService` menjadi 64 karakter heksadesimal penuh. Bandingkan versi dasar dengan [solusi/latihan-4/README.md](solusi/latihan-4/README.md) dan `solusi/latihan-4/semver-release-tag.test.ts`.
   - *Kriteria selesai:* perintah `node --test .\solusi\latihan-4\semver-release-tag.test.ts` lulus; `'v1.4.0'` mengembalikan `true` dan `'release-1.4'` mengembalikan `false`.

## Ringkasan

- Pisahkan job GitHub Actions berdasarkan tingkat risiko dan izin (`permissions: contents: read` sebagai default); jalankan `pnpm install --frozen-lockfile` (atau `pnpm ci`) dengan cache store pnpm serta `concurrency` untuk membatalkan run pull request yang usang.
- Tetapkan coverage gate per modul kritis (`booking` dan `billing` >= 70%), bukan hanya rata-rata global yang mudah dimanipulasi oleh kode boilerplate berisiko rendah.
- Kombinasikan CodeQL (SAST), Dependabot (pembaruan dependency dan GitHub Actions), secret scanning, serta `pnpm audit --audit-level=high`; setiap waiver CVE wajib terdokumentasi dengan tanggal kedaluwarsa dan review pull request.
- Hasilkan SBOM (SPDX untuk kepatuhan lisensi formal atau CycloneDX untuk manajemen kerentanan aplikasi dan VEX) dari image container final, bukan sekadar dari `package.json`.
- Bangun sekali lalu deploy digest immutable (`@sha256:...`), bukan tag mutable `:latest`, dan tandatangani digest tersebut dengan Cosign keyless OIDC (Fulcio + Rekor); saat verifikasi, selalu kunci `--certificate-identity` dan `--certificate-oidc-issuer`.
- Gunakan GitHub Environments (required reviewers + batasan branch/tag) bersama federasi OIDC (`id-token: write`) sehingga tidak ada static cloud key atau PAT permanen di GitHub Secrets, lalu ikat setiap rilis ke tag SemVer (`vMAJOR.MINOR.PATCH`).
- Pastikan evaluator gerbang produksi memvalidasi schema runtime (mis. Zod) serta format digest 64-hex penuh agar kegagalan input tidak pernah menghasilkan perilaku fail-open.

## Referensi resmi

- [GitHub Actions — Workflow Syntax & Reference](https://docs.github.com/en/actions/using-workflows/workflow-syntax-for-github-actions)
- [GitHub Actions — Security Hardening & OIDC Federation](https://docs.github.com/en/actions/security-for-github-actions/security-hardening-your-deployments/about-security-hardening-with-openid-connect)
- [GitHub Actions — Managing Environments for Deployment](https://docs.github.com/en/actions/managing-workflow-runs-and-deployments/managing-deployments/managing-environments-for-deployment)
- [GitHub Docs — Code Scanning with CodeQL](https://docs.github.com/en/code-security/code-scanning/introduction-to-code-scanning/about-code-scanning-with-codeql)
- [GitHub Docs — About Dependabot Alerts & Updates](https://docs.github.com/en/code-security/dependabot)
- [Sigstore — Cosign Signing & Verification Documentation](https://docs.sigstore.dev/cosign/signing/overview/)
- [pnpm — `pnpm audit` CLI Documentation](https://pnpm.io/cli/audit)
- [pnpm — Continuous Integration & Frozen Lockfile](https://pnpm.io/continuous-integration)
- [SLSA — Supply-chain Levels for Software Artifacts Specification](https://slsa.dev/)
- [OWASP CycloneDX — Official Standard & Specification](https://cyclonedx.org/)
- [SPDX — Software Package Data Exchange Specifications](https://spdx.dev/)
- [Semantic Versioning 2.0.0 Specification](https://semver.org/)
- [NestJS Documentation — Testing & Application Lifecycle](https://docs.nestjs.com/fundamentals/testing)
- [Vitest Documentation — Configuration & Coverage](https://vitest.dev/config/)

## Checkpoint capstone

Terapkan pola modul ini pada [Capstone SaaS Booking](../../capstone-saas-booking/README.md) untuk memenuhi kriteria penerimaan **Milestone M4 (DevOps dan operasi)**:

- [ ] Workflow GitHub Actions menjalankan lint, typecheck, unit test, dan integration test (Testcontainers) dengan `pnpm install --frozen-lockfile`, cache store pnpm, dan `permissions: contents: read` sebagai default.
- [ ] Coverage gate otomatis menegakkan cakupan >= 70% secara terpisah untuk modul `booking` dan `billing`.
- [ ] CodeQL, Dependabot (ekosistem npm & GitHub Actions), secret scanning, dan `pnpm audit --audit-level=high` aktif sebagai gerbang keamanan pull request.
- [ ] Pipeline menghasilkan SBOM (SPDX atau CycloneDX), mendorong image ke GHCR, dan menandatangani digest `@sha256:` secara keyless memakai Cosign (`id-token: write`).
- [ ] Deployment ke environment `production` memakai GitHub Environments (manual reviewer), federasi OIDC tanpa static cloud key, referensi digest `@sha256:`, dan tag rilis SemVer `vMAJOR.MINOR.PATCH`.
- [ ] Seluruh pengujian lokal di `kode/uji.ps1` dan empat latihan di `solusi/latihan-1..4/` lulus tanpa error.

---

← [42 · Containerization & Local Development](../42-containerization-dan-local-development/README.md) · [Bagian V](../README.md) · [Silabus](../../../SILABUS.md) · [44 · Observability](../44-observability/README.md) →
