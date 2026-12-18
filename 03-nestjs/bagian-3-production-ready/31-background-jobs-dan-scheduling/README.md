# Modul 31 · Background jobs & scheduling

> **Track:** NestJS (TypeScript) · **Bagian III:** Production-ready · **Level:** Menengah · **Estimasi:** ±5 jam
>
> **Prasyarat:** [Modul 25 · Data access 3: transaksi, concurrency, & idempotency](../../bagian-2-fondasi-framework/25-data-access-transaksi-concurrency-dan-idempotency/README.md), [Modul 30 · Caching](../30-caching/README.md), service `redis` dari [infra](../../../infra/README.md) (untuk deployment BullMQ)

Pada aplikasi booking SaaS seperti **AntreRapi (PT Antre Rapi Nusantara)**, tidak semua pekerjaan boleh selesai di dalam siklus request-response HTTP. Ketika pelanggan membuat booking dengan uang muka (DP), sistem harus memberi waktu 15 menit untuk menyelesaikan pembayaran sebelum slot dikembalikan ke jadwal yang tersedia; ketika pelanggan menjadwal ulang janji temu, pengingat otomatis H-1 dan 2 jam sebelumnya harus ikut diganti; dan ketika tagihan langganan tenant jatuh tempo, sistem harus menjalankan penagihan ulang (dunning) secara berkala tanpa memblokir endpoint pengguna.

Modul ini membahas cara merancang, menjadwalkan, dan mengoperasikan [background job](../../../05-lampiran/glosarium.md#background-job) serta tugas berkala di NestJS 12 secara aman untuk lingkungan production. Anda akan membandingkan penjadwalan in-process (`@nestjs/schedule`) dengan [queue](../../../05-lampiran/glosarium.md#queue) persisten berbasis [Redis](../../../05-lampiran/glosarium.md#redis) (BullMQ via `@nestjs/bullmq`), menerapkan `jobId` deterministik untuk pembatalan saat reschedule, menghitung [retry](../../../05-lampiran/glosarium.md#retry) dengan exponential [backoff](../../../05-lampiran/glosarium.md#backoff) hingga pemindahan ke [Dead-Letter Queue (DLQ)](../../../05-lampiran/glosarium.md#dlq), serta memastikan [graceful shutdown](../../../05-lampiran/glosarium.md#graceful-shutdown) agar tidak ada job yang terputus di tengah eksekusi saat deployment.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Membedakan kasus penggunaan [scheduler](../../../05-lampiran/glosarium.md#scheduler) berkala (`@nestjs/schedule` dengan [cron expression](../../../05-lampiran/glosarium.md#cron-expression)) dan antrean job persisten (BullMQ di atas Redis) berdasarkan kebutuhan ketahanan restart, delay per item, dan skalabilitas multi-instance.
2. Merancang delayed job dan pembatalan job yang aman saat reschedule menggunakan `jobId` deterministik agar pelanggan tidak menerima notifikasi ganda atau notifikasi untuk jadwal yang sudah dibatalkan.
3. Mengimplementasikan mekanisme retry dengan exponential backoff, batas percobaan (`maxAttempts`), dan pemindahan otomatis ke DLQ ketika kegagalan permanen terjadi.
4. Menerapkan abstraksi clock yang dapat disuntikkan (`JOB_CLOCK`) untuk menguji logika penjadwalan, kedaluwarsa hold DP, dan backoff secara deterministik tanpa menunggu waktu nyata.
5. Mengonfigurasi pemantauan antrean dan lifecycle shutdown (`OnApplicationShutdown` serta `enableShutdownHooks`) untuk melindungi konsistensi job saat container dimatikan atau di-restart.

## Konsep

### Masalah yang diselesaikan

Bayangkan alur pembuatan booking di **AntreRapi** untuk tenant `salon-melati.antrerapi.test`. Seorang pelanggan memilih layanan potong rambut dengan DP 30% dan menekan tombol konfirmasi pada pukul 09:00 WIB. Endpoint `POST /v1/bookings` harus langsung merespons dalam puluhan milidetik dengan status `PENDING_PAYMENT` dan instruksi pembayaran QRIS atau virtual account. Endpoint tersebut tidak boleh menunggu 15 menit sambil menahan koneksi HTTP tetap terbuka, karena koneksi akan timeout di load balancer dan menghabiskan kapasitas server.

Di balik layar, ada tiga jenis pekerjaan asinkron yang harus berjalan andal:

1. **Kedaluwarsa hold DP (`deposit.hold.expire`):** tepat 15 menit setelah booking dibuat, jika statusnya masih `PENDING_PAYMENT`, sistem harus mengubah status menjadi `EXPIRED` dan melepaskan slot agar pelanggan lain bisa memesan jam tersebut.
2. **Pengingat terjadwal (`booking.reminder`):** setelah pembayaran DP lunas, sistem menjadwalkan pengingat H-1 dan 2 jam sebelum jadwal. Jika pelanggan melakukan reschedule dari pukul 10:00 ke pukul 14:00, pengingat lama wajib dibatalkan sebelum pengingat baru dibuat.
3. **Penagihan ulang langganan (`dunning`):** setiap jam atau setiap pagi pukul 09:00 WIB, sistem memeriksa invoice langganan tenant yang melewati tenggat dan mencoba menagih ulang melalui payment gateway atau mengirim peringatan grace period.

Pendekatan naif di Node.js biasanya menggunakan `setTimeout()` di dalam service untuk menunda eksekusi 15 menit, atau langsung menaruh `@Cron()` di controller/service API tanpa koordinasi antar-instance. Kedua pendekatan itu gagal di production: timer `setTimeout()` lenyap seketika saat container di-restart atau di-deploy ulang, sehingga ratusan slot terkunci selamanya dalam status `PENDING_PAYMENT`. Sementara itu, `@Cron()` yang berjalan di empat replika API sekaligus akan mengeksekusi penagihan dunning sebanyak empat kali untuk invoice yang sama.

### Memilih antara `@nestjs/schedule` dan queue persisten (BullMQ)

Di ekosistem NestJS, terdapat dua mekanisme utama untuk pekerjaan di luar request HTTP: **`@nestjs/schedule`** (pembungkus library `cron` di Node.js) dan **`@nestjs/bullmq`** (integrasi resmi NestJS dengan BullMQ di atas Redis). Keduanya menyelesaikan masalah yang berbeda dan sering dipakai berdampingan dalam satu sistem.

`@nestjs/schedule` bekerja di dalam memori proses Node.js menggunakan decorator seperti `@Cron()`, `@Interval()`, dan `@Timeout()`. Mekanisme ini cocok untuk tugas pemeliharaan ringan yang sifatnya periodik berdasarkan waktu kalender (misalnya sweep database setiap jam atau membersihkan file sementara setiap tengah malam) selama Anda memastikan hanya ada satu eksekutor aktif. Namun, `@nestjs/schedule` tidak menyimpan daftar tugas per item ke storage persisten. Jika proses Node.js crash pada menit ke-10 dari delay 15 menit, jadwal itu hilang tanpa jejak.

Sebaliknya, **BullMQ** menyimpan setiap job, payload, timestamp eksekusi (`delay`), status percobaan (`attempts`), dan riwayat error di Redis. Ketika server API atau [worker](../../../05-lampiran/glosarium.md#worker) mengalami restart, semua delayed job tetap utuh di Redis dan akan diambil oleh worker yang tersedia segera setelah waktunya tiba. BullMQ juga menyediakan pengaturan concurrency per worker, retry otomatis dengan backoff, serta mekanisme locking bawaan sehingga satu job hanya diproses oleh satu worker pada satu waktu.

| Kriteria | `@nestjs/schedule` (In-process) | BullMQ / `@nestjs/bullmq` (Redis-backed) |
|---|---|---|
| Penyimpanan state | Memori proses Node.js | Persisten di Redis (Sorted Set & Hash) |
| Ketahanan saat restart | Hilang saat proses mati | Bertahan dan dilanjutkan saat worker hidup kembali |
| Delay spesifik per item | Tidak cocok (`@Timeout` statis) | Sangat cocok (`delay` dinamis per bookingId) |
| Pembatalan per item | Sulit dilacak lintas instance | Mudah via `jobId` deterministik (`job.remove()`) |
| Retry & backoff | Harus ditulis manual di dalam handler | Bawaan (`attempts`, `backoff: exponential`) |
| Eksekusi multi-replika | Berjalan di setiap replika kecuali dikunci | Terdistribusi otomatis antar-worker via Redis |

> [!NOTE]
> **Batasan lab offline vs adapter infrastruktur live:** Proyek contoh di folder `kode/antrerapi-jobs/` mengimplementasikan `JobQueueService` secara in-memory dengan abstraksi `JOB_CLOCK` yang dapat disuntikkan. Pemisahan ini disengaja agar Anda dapat menguji mekanik antrean—mulai dari delay 15 menit, pembatalan deterministik, exponential backoff, DLQ, hingga graceful shutdown drain—secara cepat dan deterministik lewat Vitest tanpa bergantung pada server Redis atau container eksternal. Di lingkungan staging dan production, mekanik yang sama dijalankan di atas Redis menggunakan `@nestjs/bullmq` dan `Worker` terpisah, sebagaimana di modul 30 Anda membedakan `InMemoryTtlCacheStore` untuk lab unit test dari `RedisTtlCacheStore` (`ioredis`) untuk infrastruktur nyata.

Satu detail krusial pada penjadwalan berbasis cron adalah **zona waktu**. Server cloud umumnya berjalan dalam UTC (`Etc/UTC`), sedangkan operasional bisnis di Indonesia mengacu pada WIB (`Asia/Jakarta`, UTC+7), WITA (`Asia/Makassar`, UTC+8), atau WIT (`Asia/Jayapura`, UTC+9). Cron `0 9 * * *` tanpa konfigurasi `timeZone: 'Asia/Jakarta'` akan berjalan pada pukul 09:00 UTC atau **16:00 WIB**—terlambat tujuh jam dari jadwal pengiriman pengingat pagi untuk pemilik usaha. Selalu simpan timestamp di database dalam UTC, lalu tentukan zona waktu secara eksplisit saat mengevaluasi window cron atau mengonfigurasi opsi `timeZone` pada `@Cron()`.

### Siklus hidup delayed job dan deterministic `jobId`

Saat sebuah delayed job masuk ke antrean, job tersebut tidak langsung dieksekusi oleh worker. Job berada dalam status `DELAYED` hingga waktu target (`runAtMs = now + delayMs`) tercapai. Pada BullMQ, Redis menyimpan job tertunda di dalam sorted set berdasarkan skor timestamp eksekusi; ketika waktu sekarang melewati skor tersebut, job dipindahkan ke daftar siap eksekusi (`waiting`) untuk diambil oleh worker.

```mermaid
flowchart LR
    API["AntreRapi API"] -->|"enqueueDelayed (15m)"| Q["Delayed Queue (Redis / BullMQ)"]
    Q -->|"Waktu tiba"| W["Worker Process (concurrency)"]
    W -->|"Handler sukses"| DONE["Completed"]
    W -->|"Error sementara"| RET["Retry + Exponential Backoff"]
    RET -->|"Jadwal baru"| Q
    W -->|"Attempts habis"| DLQ["Dead-Letter Queue (DLQ)"]
```

Dalam skenario bisnis seperti AntreRapi, satu entitas `Booking` sering mengalami perubahan status sebelum delayed job-nya berjalan. Ada dua kasus paling umum:

1. **Pelanggan membayar DP sebelum 15 menit habis:** Handler webhook pembayaran yang menandai booking sebagai `CONFIRMED` sebaiknya langsung membatalkan job `hold:${bookingId}` (atau handler job memeriksa status terbaru di database sebelum melepaskan slot).
2. **Pelanggan melakukan reschedule:** Jika job pengingat dibuat dengan ID acak seperti UUID, sistem tidak tahu ID job mana yang harus dihapus ketika pelanggan memindahkan jadwal dari jam 10:00 ke 14:00. Akibatnya, dua pengingat berjalan untuk satu booking.

Solusinya adalah menggunakan **`jobId` deterministik** yang diturunkan langsung dari domain key, misalnya `hold:${bookingId}` atau `reminder:${bookingId}`. Selain memudahkan pembatalan lewat `cancelJob(jobId)` sebelum menjadwalkan ulang, `jobId` deterministik juga memberikan perlindungan [idempotency](../../../05-lampiran/glosarium.md#idempotency) pada level antrean: jika request HTTP untuk menjadwalkan pengingat terkirim dua kali akibat retry klien, ID yang sama mencegah penumpukan job duplikat untuk fase yang sama.

Berikut implementasi mekanik penyimpanan, `runAtMs`, dan pembatalan job di `JobQueueService`:

```typescript
// File: kode/antrerapi-jobs/src/job-queue.service.ts
  enqueueDelayed(input: {
    id: string;
    name: string;
    payload: Record<string, unknown>;
    delayMs: number;
    maxAttempts?: number;
    baseDelayMs?: number;
  }): QueuedJob {
    if (this.shuttingDown) {
      throw new Error('Worker sedang shutdown; job baru ditolak.');
    }
    const job: QueuedJob = {
      id: input.id,
      name: input.name,
      payload: input.payload,
      runAtMs: this.clock().getTime() + input.delayMs,
      attempts: 0,
      maxAttempts: input.maxAttempts ?? 3,
      baseDelayMs: input.baseDelayMs ?? 1000,
      status: 'DELAYED',
    };
    this.jobs.set(job.id, job);
    return job;
  }

  cancelJob(jobId: string): boolean {
    const job = this.jobs.get(jobId);
    if (!job || job.status !== 'DELAYED') return false;
    job.status = 'CANCELLED';
    this.jobs.delete(jobId);
    return true;
  }
```

Perhatikan bagaimana `enqueueDelayed` membaca waktu melalui `this.clock().getTime()`, bukan memanggil `Date.now()` secara langsung. Dengan menyuntikkan provider `JOB_CLOCK`, kode produksi dan kode pengujian menggunakan jalur logika yang persis sama, sementara test dapat memajukan waktu simulasi 15 menit secara instan dalam hitungan milidetik.

### Retry, exponential backoff, jitter, dan Dead-Letter Queue (DLQ)

Kegagalan pada background job terbagi menjadi dua kategori besar:

- **Transient fault (kegagalan sementara):** gateway WhatsApp mengalami timeout 5 detik, koneksi Redis terputus sesaat, atau API payment gateway mengembalikan HTTP `503 Service Unavailable`. Pekerjaan ini besar kemungkinannya berhasil jika dicoba ulang beberapa saat kemudian.
- **Permanent error (kegagalan permanen):** nomor telepon tujuan tidak valid, template pesan belum terdaftar, payload JSON rusak, atau bug null reference di kode handler. Mengulang job ini 100 kali tidak akan membuatnya berhasil; justru memboroskan resource worker dan memenuhi log error.

Jika worker langsung mencoba ulang tanpa jeda (immediate retry) saat gateway eksternal sedang lambat, ribuan job yang gagal akan membanjiri layanan eksternal secara serentak dan memperparah gangguan (*retry storm*). Karena itu, strategi standar di production adalah **exponential backoff**: jeda antar-percobaan digandakan setiap kali gagal mengikuti rumus:

`backoffMs = baseDelayMs * 2^(attempt - 1)`

Dengan `baseDelayMs = 1000` (1 detik), percobaan ulang terjadi pada detik ke-1, ke-2, ke-4, ke-8, ke-16, dan seterusnya. Di lingkungan dengan trafik tinggi, tim juga menambahkan **batas atas (`maxCapMs`)** agar jeda tidak membengkak menjadi berjam-jam, serta **jitter** (variasi acak kecil pada delay) agar ratusan job yang gagal bersamaan pada pukul 10:00:00 tidak bangun pada milidetik yang persis sama (*thundering herd*).

Ketika jumlah percobaan mencapai batas `maxAttempts`, job tidak boleh dibuang diam-diam. Job harus dipindahkan ke **Dead-Letter Queue (DLQ)** atau status `failed` permanen yang menyimpan `lastError`, `payload`, dan jumlah `attempts`. Dari DLQ, engineer dapat memasang alert ke Slack atau sistem monitoring, memeriksa penyebab kegagalan, memperbaiki bug atau data yang cacat, lalu melakukan replay job secara terkendali.

Lihat bagaimana `tickDueJobs` di `JobQueueService` mengimplementasikan siklus retry, perhitungan backoff eksponensial, dan eskalasi ke DLQ:

```typescript
// File: kode/antrerapi-jobs/src/job-queue.service.ts
  tickDueJobs(handler: (job: QueuedJob) => void): { executed: string[]; retried: string[]; movedToDlq: string[] } {
    const now = this.clock().getTime();
    const executed: string[] = [];
    const retried: string[] = [];
    const movedToDlq: string[] = [];

    for (const job of Array.from(this.jobs.values())) {
      if (job.status !== 'DELAYED' || job.runAtMs > now) continue;

      job.attempts += 1;
      try {
        handler(job);
        job.status = 'COMPLETED';
        this.completedIds.push(job.id);
        this.jobs.delete(job.id);
        executed.push(job.id);
      } catch (err) {
        job.lastError = err instanceof Error ? err.message : 'Unknown error';
        if (job.attempts >= job.maxAttempts) {
          job.status = 'DLQ';
          this.dlq.push({ ...job });
          this.jobs.delete(job.id);
          movedToDlq.push(job.id);
        } else {
          const backoffMs = job.baseDelayMs * 2 ** (job.attempts - 1);
          job.runAtMs = now + backoffMs;
          retried.push(job.id);
        }
      }
    }

    return { executed, retried, movedToDlq };
  }
```

### Concurrency worker, idempotency, dan graceful shutdown

Di production, performa dan keamanan worker bergantung pada tiga properti operasional:

1. **Batas concurrency (`concurrency`):** Satu worker BullMQ tidak seharusnya memproses jumlah job tak terbatas secara paralel. Jika satu job pengiriman pesan atau pembuatan laporan PDF memakan 50 MB RAM dan Anda tidak membatasi concurrency, lonjakan antrean dapat memicu *Out-Of-Memory (OOM)* crash. Tetapkan nilai `concurrency` sesuai profil CPU/I/O job (misalnya `5`–`20` untuk panggilan HTTP eksternal, `1`–`2` untuk pemrosesan PDF/gambar yang berat).
2. **Idempotency pada handler:** Sistem antrean terdistribusi menjamin *at-least-once delivery*, bukan *exactly-once*. Jika worker sempat mengirim pesan WhatsApp tetapi prosesnya crash sebelum sempat mengirim sinyal `ACK` ke Redis, worker lain akan mengambil job yang sama setelah lock-nya kedaluwarsa. Karena itu, setiap handler job wajib idempotent: periksa dulu di database apakah aksi sudah pernah tercatat (misalnya kolom `reminderSentAt` atau tabel `outbox`/`notification_logs` dengan unique constraint), atau kirim [idempotency key](../../../05-lampiran/glosarium.md#idempotency-key) ke API eksternal.
3. **Graceful shutdown:** Saat Kubernetes atau Cloud Run melakukan rolling update, container menerima sinyal `SIGTERM` dan diberi waktu tunggu (default Kubernetes adalah 30 detik) sebelum dipaksa mati dengan `SIGKILL`. Tanpa graceful shutdown, job yang sedang memproses transaksi DP atau mengirim notifikasi akan terpotong di tengah jalan. Di NestJS, Anda mengaktifkan `app.enableShutdownHooks()` di `main.ts` dan mengimplementasikan lifecycle hook `OnApplicationShutdown` (atau memanggil `worker.close()` pada BullMQ). Saat shutdown dimulai, worker berhenti mengambil job baru dari antrean, menolak enqueue baru jika berasal dari proses yang sama (`this.shuttingDown = true`), dan menunggu job yang sedang aktif selesai dengan tuntas sebelum proses keluar.
4. **Job lock dan deteksi stalled job:** Pada worker BullMQ di atas Redis, setiap job yang sedang aktif (`active`) dikunci oleh worker selama durasi tertentu (`lockDuration`, default 30 detik). Selama handler masih berjalan normal, worker memperpanjang lock tersebut secara berkala di latar belakang. Jika proses worker tiba-tiba mati karena *OOM kill* atau terputus dari jaringan sebelum sempat memperpanjang lock, job tersebut otomatis terdeteksi sebagai *stalled job* dan dikembalikan ke antrean agar diambil oleh worker lain yang sehat—karena itulah sifat idempotent pada poin kedua menjadi syarat mutlak.

## Praktik

Di bagian ini kita akan membedah proyek `antrerapi-jobs` di folder [`kode/`](kode/README.md) langkah demi langkah. Proyek ini dibangun dengan NestJS 12, TypeScript ESM, validasi payload menggunakan Zod, dan diuji menggunakan Vitest + Supertest.

### Langkah 1 · Menyiapkan struktur proyek dan konfigurasi dependency

Buka `kode/antrerapi-jobs/package.json` untuk melihat dependency dan script yang digunakan. Proyek ini memakai `"type": "module"` (ESM), sehingga setiap import relatif antar-file TypeScript di dalam `src/` dan `test/` memakai ekstensi `.js` agar kompatibel dengan output kompilasi ESM (`NodeNext` / `ESNext`).

Isi berkas `kode/antrerapi-jobs/package.json`:

```json
{
  "name": "antrerapi-jobs",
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

Selanjutnya, periksa `AppModule` yang mendaftarkan `JobsController`, `JobQueueService`, dan provider token `JOB_CLOCK`. Dengan mendefinisikan `JOB_CLOCK` sebagai `Symbol` di `AppModule`, default-nya mengembalikan `() => new Date()` saat aplikasi berjalan normal, tetapi mudah di-override pada modul pengujian NestJS.

```typescript
// File: kode/antrerapi-jobs/src/app.module.ts
import { Module } from '@nestjs/common';
import { JOB_CLOCK, JobQueueService } from './job-queue.service.js';
import { JobsController } from './jobs.controller.js';

@Module({
  controllers: [JobsController],
  providers: [
    JobQueueService,
    {
      provide: JOB_CLOCK,
      useValue: () => new Date(),
    },
  ],
})
export class AppModule {}
```

### Langkah 2 · Merancang `JobQueueService` dengan clock yang bisa disuntikkan

`JobQueueService` adalah inti dari manajemen antrean di lab ini. Service ini menyimpan daftar job aktif/tertunda di `Map<string, QueuedJob>`, daftar ID yang sudah sukses di `completedIds`, serta daftar job gagal permanen di `dlq`. Perhatikan bahwa `JobQueueService` mengimplementasikan interface `OnApplicationShutdown` dari `@nestjs/common` sehingga NestJS otomatis memanggil `onApplicationShutdown()` ketika `app.close()` atau sinyal shutdown sistem dijalankan.

```typescript
// File: kode/antrerapi-jobs/src/job-queue.service.ts
import { Inject, Injectable, type OnApplicationShutdown } from '@nestjs/common';

export const JOB_CLOCK = Symbol('JOB_CLOCK');

export interface QueuedJob {
  id: string;
  name: string;
  payload: Record<string, unknown>;
  runAtMs: number;
  attempts: number;
  maxAttempts: number;
  baseDelayMs: number;
  status: 'DELAYED' | 'COMPLETED' | 'DLQ' | 'CANCELLED';
  lastError?: string;
}

@Injectable()
export class JobQueueService implements OnApplicationShutdown {
  private readonly jobs = new Map<string, QueuedJob>();
  private readonly completedIds: string[] = [];
  private readonly dlq: QueuedJob[] = [];
  private shuttingDown = false;

  constructor(@Inject(JOB_CLOCK) private readonly clock: () => Date) {}
```

Pada method `tickDueJobs`, kita mengiterasi salinan `Array.from(this.jobs.values())` agar aman melakukan `this.jobs.delete(job.id)` di dalam loop saat job selesai atau dipindahkan ke `dlq`. Jika handler melempar error, `attempts` bertambah satu; selama `job.attempts < job.maxAttempts`, `runAtMs` digeser ke `now + baseDelayMs * 2 ** (job.attempts - 1)`. Begitu `job.attempts >= job.maxAttempts`, status berubah menjadi `'DLQ'` dan salinan objek job disimpan ke `this.dlq` lengkap dengan `lastError` untuk keperluan audit.

Perhatikan juga dua method pendukung di `JobQueueService`: `getSummary()` mengembalikan salinan array (`[...this.completedIds]`, `[...this.dlq]`) agar pemanggil dari luar tidak bisa memodifikasi state internal antrean secara tidak sengaja, sedangkan `reset()` disediakan khusus untuk membersihkan state di antara test case (`beforeEach`) tanpa harus membangun ulang seluruh container DI NestJS pada setiap skenario uji.

### Langkah 3 · Mengekspos endpoint manajemen job lewat `JobsController`

`JobsController` menyediakan lima endpoint di bawah prefix `/v1/jobs` untuk mensimulasikan alur antrean secara menyeluruh melalui HTTP:

- `POST /v1/jobs/deposit-hold`: menjadwalkan kedaluwarsa hold DP dengan default delay 15 menit (`15 * 60 * 1000` ms) dan ID deterministik `hold:${parsed.bookingId}`.
- `POST /v1/jobs/reminders`: menjadwalkan pengingat booking dengan ID deterministik `reminder:${parsed.bookingId}`, `maxAttempts` default `3`, serta opsi `simulateFail` untuk menguji skenario kegagalan gateway WhatsApp.
- `DELETE /v1/jobs/:id`: membatalkan job tertunda berdasarkan ID (misalnya saat pelanggan membayar DP lebih awal atau menjadwal ulang booking).
- `POST /v1/jobs/tick`: memicu pengecekan job yang sudah jatuh tempo terhadap `JOB_CLOCK` saat ini.
- `GET /v1/jobs/summary`: melihat snapshot antrean (`delayed`, `completedIds`, `dlq`, dan `shuttingDown`).

```typescript
// File: kode/antrerapi-jobs/src/jobs.controller.ts
import { Body, Controller, Delete, Get, Inject, Param, Post } from '@nestjs/common';
import { z } from 'zod';
import { JobQueueService } from './job-queue.service.js';

const DepositHoldSchema = z.object({
  bookingId: z.string().min(1),
  delayMs: z.number().int().nonnegative().default(15 * 60 * 1000),
});

const ReminderSchema = z.object({
  bookingId: z.string().min(1),
  delayMs: z.number().int().nonnegative(),
  simulateFail: z.boolean().optional(),
  maxAttempts: z.number().int().positive().optional(),
});

@Controller('v1/jobs')
export class JobsController {
  constructor(@Inject(JobQueueService) private readonly queue: JobQueueService) {}

  @Post('deposit-hold')
  scheduleDepositHold(@Body() body: unknown) {
    const parsed = DepositHoldSchema.parse(body);
    return this.queue.enqueueDelayed({
      id: `hold:${parsed.bookingId}`,
      name: 'deposit.hold.expire',
      payload: { bookingId: parsed.bookingId },
      delayMs: parsed.delayMs,
    });
  }

  @Post('reminders')
  scheduleReminder(@Body() body: unknown) {
    const parsed = ReminderSchema.parse(body);
    return this.queue.enqueueDelayed({
      id: `reminder:${parsed.bookingId}`,
      name: 'booking.reminder',
      payload: { bookingId: parsed.bookingId, simulateFail: Boolean(parsed.simulateFail) },
      delayMs: parsed.delayMs,
      maxAttempts: parsed.maxAttempts ?? 3,
      baseDelayMs: 1000,
    });
  }

  @Delete(':id')
  cancel(@Param('id') id: string) {
    return { cancelled: this.queue.cancelJob(id) };
  }

  @Post('tick')
  tick() {
    return this.queue.tickDueJobs((job) => {
      if (job.payload.simulateFail === true) {
        throw new Error('Gateway WhatsApp timeout');
      }
    });
  }

  @Get('summary')
  summary() {
    return this.queue.getSummary();
  }
}
```

### Langkah 4 · Menguji delayed job, pembatalan, dan eskalasi DLQ dengan Vitest

Pada `test/jobs.spec.ts`, kita menyuntikkan clock palsu (`fakeNowMs`) dengan `overrideProvider(JOB_CLOCK)` saat membangun `TestingModule`. Dengan teknik ini, ketiga skenario kritis—hold DP 15 menit, pembatalan saat reschedule, dan retry exponential backoff `1000ms` → `2000ms` → `DLQ`—berjalan dalam kurang dari satu detik tanpa `sleep`.

```typescript
// File: kode/antrerapi-jobs/test/jobs.spec.ts
import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { JOB_CLOCK, JobQueueService } from '../src/job-queue.service.js';

describe('Modul 31 · Background Jobs & Scheduling (AntreRapi)', () => {
  let app: INestApplication;
  let queue: JobQueueService;
  let fakeNowMs = Date.parse('2026-12-10T09:00:00.000Z');

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(JOB_CLOCK)
      .useValue(() => new Date(fakeNowMs))
      .compile();

    app = moduleRef.createNestApplication();
    queue = moduleRef.get(JobQueueService);
    await app.init();
  });

  beforeEach(() => {
    queue.reset();
    fakeNowMs = Date.parse('2026-12-10T09:00:00.000Z');
  });

  afterAll(async () => {
    await app.close();
  });

  it('menjalankan delayed job hold DP tepat setelah clock maju 15 menit', async () => {
    await request(app.getHttpServer())
      .post('/v1/jobs/deposit-hold')
      .send({ bookingId: 'bkg-1', delayMs: 15 * 60 * 1000 });

    const beforeTick = await request(app.getHttpServer()).post('/v1/jobs/tick');
    expect(beforeTick.body.executed).toEqual([]);

    fakeNowMs += 15 * 60 * 1000;
    const afterTick = await request(app.getHttpServer()).post('/v1/jobs/tick');
    expect(afterTick.body.executed).toEqual(['hold:bkg-1']);
  });
```

Pada skenario ketiga di `test/jobs.spec.ts`, perhatikan bagaimana waktu dimajukan secara presisi sesuai formula backoff eksponensial: pada `tick` pertama (`t1`), `attempts` menjadi `1` lalu gagal, sehingga `runAtMs` diset ke `+1000 ms`. Setelah `fakeNowMs += 1000`, `tick` kedua (`t2`) menaikkan `attempts` menjadi `2` lalu gagal lagi, sehingga `runAtMs` diset ke `+2000 ms`. Setelah `fakeNowMs += 2000`, `tick` ketiga (`t3`) mencapai `maxAttempts = 3` dan memindahkan `reminder:bkg-fail` ke `dlq`.

### Menjalankan dan menguji

Jalankan build, typecheck, dan seluruh test dari direktori modul menggunakan PowerShell:

```powershell
cd 03-nestjs\bagian-3-production-ready\31-background-jobs-dan-scheduling\kode\antrerapi-jobs
pnpm install
pnpm run build
pnpm run typecheck
pnpm test
```

Atau jalankan script verifikasi otomatis dari folder `kode/`:

```powershell
cd 03-nestjs\bagian-3-production-ready\31-background-jobs-dan-scheduling\kode
pwsh -NoProfile -File .\uji.ps1
```

Hasil yang diharapkan:

```text
> antrerapi-jobs@0.1.0 build C:\Users\mumar\projects\backend-learning\03-nestjs\bagian-3-production-ready\31-background-jobs-dan-scheduling\kode\antrerapi-jobs
> tsc -p tsconfig.build.json

> antrerapi-jobs@0.1.0 typecheck C:\Users\mumar\projects\backend-learning\03-nestjs\bagian-3-production-ready\31-background-jobs-dan-scheduling\kode\antrerapi-jobs
> tsc --noEmit

> antrerapi-jobs@0.1.0 test C:\Users\mumar\projects\backend-learning\03-nestjs\bagian-3-production-ready\31-background-jobs-dan-scheduling\kode\antrerapi-jobs
> vitest run

 ✓ test/jobs.spec.ts (3 tests) 453ms

 Test Files  1 passed (1)
      Tests  3 passed (3)
```

## Konvensi & best practice production

Saat membawa sistem antrean dan penjadwalan dari lingkungan belajar ke server production, ikuti konvensi yang diterapkan tim backend profesional:

- **Pisahkan proses API HTTP dari proses worker:** Jalankan proses HTTP API dan proses worker BullMQ pada container atau deployment terpisah (misalnya satu `Dockerfile` dengan entrypoint berbeda `node dist/main.js` vs `node dist/worker.js`). Pemisahan ini memastikan lonjakan antrean pengiriman ribuan notifikasi pagi tidak mencuri CPU atau event loop dari endpoint booking pelanggan.
- **Kirim payload ringkas, bukan seluruh objek entity:** Simpan hanya identifier seperti `{ tenantId, bookingId }` di payload job Redis, lalu baca state terbaru dari PostgreSQL saat worker mengeksekusi job. Selain menghemat memori Redis, membaca ulang dari database mencegah worker bertindak berdasarkan data usang (misalnya mengirim pengingat untuk booking yang baru saja dibatalkan satu menit sebelumnya).
- **Konfigurasikan `removeOnComplete` dan `removeOnFail` secara eksplisit di BullMQ:** Secara default, menyimpan semua job selesai di Redis tanpa batas akan memenuhi RAM Redis seiring waktu. Simpan sejumlah kecil riwayat terbaru (misalnya `removeOnComplete: { count: 1000, age: 86400 }`) sementara job yang masuk DLQ atau gagal permanen disimpan lebih lama (`removeOnFail: { count: 5000 }`) atau disalin ke tabel audit database.
- **Lindungi dashboard antrean (Bull Board):** Jika Anda memasang `@bull-board/nestjs` untuk memantau status waiting, active, delayed, dan failed job lewat browser, wajib pasang guard autentikasi admin dan batasi akses jaringannya. Dashboard queue sering menampilkan payload job yang bisa memuat nomor telepon atau metadata pelanggan.
- **Aktifkan `enableShutdownHooks()` di `main.ts`:** Tanpa pemanggilan `app.enableShutdownHooks()`, NestJS tidak akan memicu hook `OnModuleDestroy` maupun `OnApplicationShutdown` ketika container menerima `SIGTERM` dari Kubernetes, Docker Compose, atau Cloud Run.

> [!IMPORTANT]
> **Di production:** Jangan pernah mengandalkan `@nestjs/schedule` (`@Cron`) tanpa koordinasi jika aplikasi berjalan lebih dari satu replika. Gunakan distributed lock di Redis (misalnya Redlock atau `SET key val NX PX ttl`) atau pindahkan seluruh tugas cron ke satu deployment scheduler/repeatable job BullMQ yang terpisah agar proses dunning, rekonsiliasi pembayaran, atau tutup hari tidak berjalan ganda.

## Kesalahan umum (anti-pattern)

### 1. Memakai `setTimeout()` di memori Node.js untuk delay bisnis

Banyak developer pemula menggunakan `setTimeout()` karena terasa cepat ditulis tanpa perlu setup Redis atau queue.

```typescript
// Contoh anti-pattern — jangan dijalankan di production
async createBookingWithDeposit(bookingId: string) {
  await this.bookingRepo.markPendingPayment(bookingId);
  setTimeout(async () => {
    await this.bookingRepo.expireIfStillPending(bookingId);
  }, 15 * 60 * 1000);
}
```

Akibatnya: setiap kali aplikasi di-deploy ulang, crash, atau di-scale down oleh orchestrator, seluruh timer `setTimeout()` di memori RAM langsung musnah. Booking dengan status `PENDING_PAYMENT` akan terkunci selamanya, tidak pernah berubah menjadi `EXPIRED`, dan slot tidak pernah kembali tersedia bagi pelanggan lain. Selain itu, bila booking dibayar pada menit ke-3, timer tetap hidup di heap Node.js sampai menit ke-15.

```typescript
// File: kode/antrerapi-jobs/src/jobs.controller.ts (pola benar lewat queue persisten)
    return this.queue.enqueueDelayed({
      id: `hold:${parsed.bookingId}`,
      name: 'deposit.hold.expire',
      payload: { bookingId: parsed.bookingId },
      delayMs: parsed.delayMs,
    });
```

Di production, panggil `await this.bookingQueue.add('deposit.hold.expire', { bookingId }, { jobId: \`hold:\${bookingId}\`, delay: 15 * 60 * 1000 })` pada BullMQ sehingga jadwal tersimpan di Redis dan tetap aman melewati restart.

### 2. Tidak menghapus atau mengganti job lama saat reschedule

Saat pelanggan menggeser jadwal booking, pengembang sering hanya memanggil fungsi penjadwalan ulang dengan ID acak atau mengabaikan job pengingat yang sudah terlanjur masuk antrean.

```typescript
// Contoh anti-pattern — memicu notifikasi ganda
async rescheduleBooking(bookingId: string, newDelayMs: number) {
  await this.reminderQueue.add('booking.reminder', { bookingId }, { delay: newDelayMs });
}
```

Akibatnya: pada jam jadwal lama, pelanggan tetap menerima pesan WhatsApp "Janji Anda 2 jam lagi", padahal jadwal sudah dipindah ke besok sore. Hal ini membingungkan pelanggan dan menurunkan kepercayaan terhadap akurasi sistem.

```typescript
// File: kode/antrerapi-jobs/src/jobs.controller.ts (batalkan dulu via jobId deterministik)
  @Delete(':id')
  cancel(@Param('id') id: string) {
    return { cancelled: this.queue.cancelJob(id) };
  }
```

Gunakan `jobId` deterministik (`reminder:${bookingId}`), panggil penghapusan job lama (`cancelJob` atau `const existing = await queue.getJob(jobId); await existing?.remove()` di BullMQ), baru kemudian daftarkan delayed job dengan waktu baru.

### 3. Menjalankan `@Cron` di banyak replika API tanpa distributed lock

Di tahap awal proyek, API biasanya berjalan sebagai satu instance tunggal sehingga `@Cron('0 9 * * *', { timeZone: 'Asia/Jakarta' })` tampak bekerja sempurna. Masalah muncul ketika trafik naik dan tim menaikkan jumlah replika API menjadi tiga atau empat pod.

```typescript
// Contoh anti-pattern — berjalan 3x jika ada 3 pod API
@Injectable()
export class DunningCronService {
  @Cron('0 9 * * *', { timeZone: 'Asia/Jakarta' })
  async runDailyDunning() {
    await this.billingService.chargeOverdueInvoices();
  }
}
```

Akibatnya: ketiga pod menembak `chargeOverdueInvoices()` pada detik yang sama. Jika modul billing belum memiliki guard idempotency yang ketat, tenant bisa tertagih tiga kali lipat atau menerima tiga email peringatan jatuh tempo yang identik secara bersamaan.

```typescript
// Contoh pola benar — lindungi cron dengan distributed lock atau BullMQ Job Scheduler
@Injectable()
export class DunningCronService {
  @Cron('0 9 * * *', { timeZone: 'Asia/Jakarta' })
  async runDailyDunning() {
    const acquired = await this.redisLock.tryAcquire('lock:cron:dunning:2026-12-10', 55_000);
    if (!acquired) return;
    await this.billingService.chargeOverdueInvoices();
  }
}
```

> [!WARNING]
> **Jebakan:** Menggunakan `tryAcquire` dengan TTL yang lebih pendek dari durasi eksekusi job (misalnya lock TTL 10 detik untuk batch dunning yang berjalan 45 detik) membuat pod kedua masuk ke proses yang sama sebelum pod pertama selesai. Pastikan TTL lock lebih panjang dari batas waktu eksekusi atau gunakan mekanisme perpanjangan lock (lock renewal / BullMQ Job Scheduler).

### 4. Retry tanpa batas dan melupakan `enableShutdownHooks()`

Mengonfigurasi retry tanpa batas atas atau membiarkan error validasi data diulang terus-menerus akan menyumbat antrean. Di sisi lain, mematikan aplikasi tanpa shutdown hook memutus job yang sedang berjalan.

```typescript
// Contoh anti-pattern — shutdown hooks mati dan retry tanpa batas
async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  // Lupa app.enableShutdownHooks()!
  await app.listen(3000);
}
```

Akibatnya: saat deployment baru digulirkan, proses Node.js langsung keluar tanpa memanggil `onApplicationShutdown()`. Worker yang sedang memproses pembaruan status hold DP atau mengirim bukti bayar terputus di tengah jalan, berpotensi meninggalkan state setengah jadi.

```typescript
// Contoh pola benar — aktifkan shutdown hooks dan tangani drain di service/worker
async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();
  await app.listen(3000);
}
```

Pada level service antrean, pastikan `onApplicationShutdown()` menandai state `shuttingDown = true` untuk menolak pekerjaan baru dan menunggu pekerjaan aktif selesai sebelum aplikasi keluar.

## Di dunia nyata

Pada arsitektur SaaS multi-tenant seperti **AntreRapi (PT Antre Rapi Nusantara)**, background job adalah tulang punggung keandalan operasional bagi ratusan usaha jasa kecil—mulai dari barbershop, klinik kecantikan, hingga bengkel. Saat sebuah tenant seperti `salon-melati.antrerapi.test` menerima lonjakan booking akhir pekan:

- **Aturan bisnis hold DP (`BR-11`):** Setiap booking yang mewajibkan DP langsung menempatkan job `hold:${bookingId}` dengan delay 15 menit di antrean. Begitu webhook pembayaran sukses masuk lebih awal, job tersebut dibatalkan; jika pelanggan batal transfer hingga menit ke-15, worker otomatis mengubah status ke `EXPIRED` dan membuka kembali slot kalender.
- **Pengingat omnichannel dan toleransi gangguan:** Pengiriman pengingat WhatsApp H-1 dan 2 jam sebelum janji temu bergantung pada API pihak ketiga yang sesekali mengalami lonjakan latensi. Dengan exponential backoff dan batas `maxAttempts`, kegagalan sementara sembuh otomatis tanpa intervensi manual, sementara nomor pelanggan yang salah masuk ke DLQ untuk ditandai di dashboard admin tenant.
- **Penagihan langganan tenant (`BR-26`):** Siklus dunning harian berjalan di worker terpisah dengan zona waktu `Asia/Jakarta` dan lock terdistribusi, memastikan invoice yang jatuh tempo ditagih tepat satu kali dan masuk masa tenggang (grace period) secara konsisten.

## Latihan

Seluruh latihan berikut memiliki solusi referensi yang dapat dijalankan langsung dengan Node.js (`node --test`) di folder `solusi/latihan-1/` hingga `solusi/latihan-4/`.

1. **[Dasar]** Buat fungsi `isCronMinuteMatchWib(utcIso, targetHour, targetMinute)` yang mengonversi timestamp UTC ke zona waktu WIB (`+07:00`) dan memeriksa kecocokan jam serta menit eksekusi cron harian. Lihat referensi di [solusi/latihan-1](solusi/latihan-1/README.md).
   - *Kriteria selesai:* `node --test .\solusi\latihan-1\cron-window.test.ts` lulus untuk kasus `2026-12-10T02:00:00.000Z` yang cocok dengan `09:00` WIB dan menolak `03:00` UTC.
2. **[Dasar]** Implementasikan fungsi `computeExponentialBackoffMs(baseMs, attempt, maxCapMs)` yang menghitung delay retry eksponensial `baseMs * 2^(attempt - 1)` dengan batas atas `maxCapMs`. Lihat referensi di [solusi/latihan-2](solusi/latihan-2/README.md).
   - *Kriteria selesai:* `node --test .\solusi\latihan-2\backoff-calculator.test.ts` lulus memverifikasi penggandaan delay (`1000`, `2000`, `4000`) dan pemotongan pada batas `30_000` ms.
3. **[Menengah]** Rancang kelas `DelayedReminderQueue` yang menjadwalkan pengingat dengan `jobId` deterministik `reminder:${bookingId}` dan mendukung pembatalan saat pelanggan melakukan reschedule. Lihat referensi di [solusi/latihan-3](solusi/latihan-3/README.md).
   - *Kriteria selesai:* `node --test .\solusi\latihan-3\delayed-job-cancel.test.ts` lulus memverifikasi `has()` menjadi `false` setelah `cancel('bkg-1')` dipanggil.
4. **[Tantangan]** Implementasikan kelas `GracefulWorkerDrainer` yang melacak jumlah job aktif, menolak job baru begitu `beginShutdown()` dipanggil, dan melaporkan sisa job aktif hingga mencapai nol setelah `finishJob()`. Lihat referensi di [solusi/latihan-4](solusi/latihan-4/README.md).
   - *Kriteria selesai:* `node --test .\solusi\latihan-4\graceful-drain.test.ts` lulus memverifikasi `tryStartJob()` mengembalikan `false` setelah shutdown dimulai dan `activeRemaining` turun dari `1` ke `0`.

## Ringkasan

- Gunakan `@nestjs/schedule` untuk tugas periodik ringan dengan jaminan eksekutor tunggal (distributed lock), dan gunakan antrean persisten berbasis Redis seperti BullMQ (`@nestjs/bullmq`) untuk delayed job per entitas bisnis yang tidak boleh hilang saat restart.
- Selalu gunakan `jobId` deterministik (misalnya `hold:${bookingId}` dan `reminder:${bookingId}`) agar pembatalan saat pembayaran lunas atau reschedule berjalan bersih tanpa menyisakan notifikasi ganda.
- Rancang retry dengan exponential backoff, batas atas (`maxCapMs`), dan pemindahan ke Dead-Letter Queue (DLQ) setelah `maxAttempts` habis, serta bedakan transient fault dari permanent error.
- Pastikan seluruh handler background job bersifat idempotent karena sistem antrean terdistribusi menjamin pengiriman *at-least-once*.
- Suntikkan abstraksi clock (`JOB_CLOCK`) agar seluruh logika delay, cron window WIB, dan backoff dapat diuji secara instan tanpa menunggu waktu nyata.
- Aktifkan `app.enableShutdownHooks()` dan implementasikan `OnApplicationShutdown` agar worker menolak tugas baru dan menyelesaikan job aktif dengan rapi sebelum container dimatikan.

## Referensi resmi

- [NestJS Documentation · Task Scheduling](https://docs.nestjs.com/techniques/task-scheduling)
- [NestJS Documentation · Queues (BullMQ)](https://docs.nestjs.com/techniques/queues)
- [NestJS Documentation · Lifecycle Events](https://docs.nestjs.com/fundamentals/lifecycle-events)
- [BullMQ Documentation · Retrying Failing Jobs](https://docs.bullmq.io/guide/retrying-failing-jobs)
- [BullMQ Documentation · Graceful Shutdown](https://docs.bullmq.io/guide/workers/graceful-shutdown)

## Checkpoint capstone

Terapkan modul ini ke [Capstone SaaS Booking Multi-tenant (Milestone M2)](../../capstone-saas-booking/README.md):

- [x] Delayed job hold DP 15 menit (`BR-11`) berjalan dengan `jobId` deterministik dan dibatalkan otomatis saat pembayaran DP sukses.
- [x] Pembatalan delayed job pengingat H-1 dan 2 jam sebelumnya berjalan konsisten setiap kali pelanggan melakukan reschedule.
- [x] Penagihan ulang langganan tenant / dunning (`BR-26`) terjadwal dengan zona waktu `Asia/Jakarta`, retry eksponensial, eskalasi ke DLQ, dan graceful shutdown aktif.

---

← [30 · Caching](../30-caching/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) · [32 · Messaging & event-driven](../32-messaging-dan-event-driven/README.md) →
