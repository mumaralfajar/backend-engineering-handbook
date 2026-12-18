# Modul 34 · File, dokumen & notifikasi

> **Track:** NestJS (TypeScript) · **Bagian III:** Production-ready · **Level:** Menengah · **Estimasi:** ±5 jam
>
> **Prasyarat:** [Modul 28 · Security hardening & kepatuhan](../28-security-hardening-dan-kepatuhan/README.md), [Modul 31 · Background jobs & scheduling](../31-background-jobs-dan-scheduling/README.md), service `seaweedfs` dan `mailpit` dari [infra](../../../infra/README.md)

Di modul-modul sebelumnya, **AntreRapi (PT Antre Rapi Nusantara)** baru mengelola data terstruktur di database: tenant, jadwal staf, slot booking, serta webhook pembayaran. Pada operasional SaaS reservasi yang sesungguhnya, sistem juga harus menangani file biner dan komunikasi keluar: pemilik salon mengunggah logo usaha atau dokumen verifikasi, pelanggan meminta ekspor data pribadi sesuai UU Pelindungan Data Pribadi (UU PDP), dan sistem mengirimkan konfirmasi serta pengingat jadwal lewat email maupun WhatsApp.

Menangani file dan notifikasi secara naif membuka banyak celah sekaligus. Mengandalkan ekstensi atau header `Content-Type` dari client memungkinkan unggahan skrip berbahaya menyamar sebagai PDF; menyimpan file di disk lokal container membuat data lenyap saat instance di-scale atau di-restart; dan mengirim email atau pesan WhatsApp secara sinkron di dalam request HTTP membuat endpoint booking melambat serta rawan melanggar aturan Meta maupun kuota plan tenant. Modul ini membedah arsitektur validasi unggahan berbasis magic bytes, isolasi [object storage](../../../05-lampiran/glosarium.md#object-storage) per tenant, penerbitan [signed URL](../../../05-lampiran/glosarium.md#signed-url) berumur 24 jam, serta pengiriman email dan template WhatsApp yang aman dan teruji.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Memvalidasi unggahan file berdasarkan ukuran maksimum, tipe MIME, dan header magic bytes serta mengembalikan error berformat [Problem Details](../../../05-lampiran/glosarium.md#problem-details) (RFC 9457) saat tanda tangan byte file tidak cocok.
2. Merancang skema penamaan key [object storage](../../../05-lampiran/glosarium.md#object-storage) yang terisolasi per tenant (`t/{tenantId}/...`) untuk mencegah path traversal dan kebocoran data lintas tenant di SeaweedFS maupun Google Cloud Storage.
3. Menerbitkan dan memverifikasi [signed URL](../../../05-lampiran/glosarium.md#signed-url) berbasis [HMAC](../../../05-lampiran/glosarium.md#hmac)-SHA256 dengan masa berlaku terbatas (24 jam untuk arsip ekspor data UU PDP) menggunakan perbandingan waktu-konstan (`timingSafeEqual`) dan clock yang dapat dikendalikan saat test.
4. Merender email transaksional yang aman dari injeksi HTML/XSS beserta versi teks polosnya, lalu mengintegrasikannya dengan outbox simulator maupun transport SMTP Nodemailer ke Mailpit.
5. Mengirim pesan template WhatsApp kategori utility sesuai jendela aturan Meta dengan validasi nama template resmi, penegakan kuota bulanan per tenant, serta verifikasi [webhook](../../../05-lampiran/glosarium.md#webhook) status pengiriman.

## Konsep

### Masalah yang diselesaikan

Ketika AntreRapi melayani ratusan tenant UMKM jasa seperti Salon Melati dan Barbershop Nusantara, ada empat masalah produksi yang langsung muncul begitu fitur file dan notifikasi diaktifkan.

Pertama, **ancaman file menyamar pada endpoint upload**. Tenant dapat mengunggah gambar PNG untuk logo halaman booking atau dokumen PDF untuk verifikasi legalitas usaha. Jika backend hanya memeriksa akhiran nama file (`.pdf`) atau properti `mimeType` yang dikirim client, penyerang dapat mengirim file HTML atau skrip berbahaya dengan header `application/pdf`. Apabila file tersebut kemudian disajikan kembali dari domain atau bucket yang sama tanpa validasi, browser atau viewer tertentu bisa mengeksekusi muatan berbahaya tersebut.

Kedua, **ketidakcocokan penyimpanan lokal dengan arsitektur container modern**. Di lingkungan pengembangan lokal, developer sering tergoda menulis file ke folder `./uploads` di disk proyek. Begitu aplikasi di-deploy ke Kubernetes atau Google Cloud Run, filesystem container bersifat sementara (ephemeral): setiap kali container di-restart, di-deploy ulang, atau di-scale menjadi dua replika, file yang diunggah di instance A tidak pernah ada di instance B dan langsung hilang saat container mati.

Ketiga, **kebutuhan berbagi arsip ekspor data pribadi secara aman**. Sesuai prinsip hak akses dan portabilitas data pada UU PDP (UU No. 27 Tahun 2022), pelanggan dapat meminta salinan seluruh riwayat booking dan profilnya dalam format JSON. File ekspor ini berisi data pribadi sehingga bucket penyimpanan tidak boleh dibuka ke publik. Di sisi lain, pelanggan mengakses tautan unduhan dari email tanpa harus login dengan password. Sistem membutuhkan mekanisme tautan bertanda tangan yang hanya sah untuk satu objek tertentu, tidak bisa ditebak atau dimodifikasi, dan otomatis hangus setelah 24 jam.

Keempat, **keandalan, kepatuhan, dan biaya notifikasi multi-kanal**. Mengirim email konfirmasi dan pengingat jadwal H-1 serta 2 jam sebelum sesi tidak boleh memblokir transaksi booking utama. Selain itu, WhatsApp Cloud API memberlakukan aturan ketat: pesan teks bebas hanya boleh dikirim dalam jendela 24 jam sejak pelanggan terakhir mengirim pesan ke bisnis. Pengingat H-1 atau pengingat rutin di luar jendela tersebut wajib memakai template kategori utility yang sudah disetujui Meta, dan setiap pengiriman berbayar harus dihitung terhadap kuota bulanan plan tenant (Free, Pro, atau Business).

### Validasi unggahan file: ukuran, MIME, dan magic bytes

Validasi unggahan yang aman berjalan berlapis sebelum satu byte pun ditulis ke object storage. Lapisan pertama adalah **batas ukuran payload** (`MAX_UPLOAD_BYTES`). Tanpa batas eksplisit baik di reverse proxy (seperti Nginx atau Cloud Load Balancer) maupun di aplikasi NestJS, satu request berukuran ratusan megabyte atau gigabyte dapat menghabiskan memori proses Node.js hingga memicu Out of Memory (OOM) crash. Pada proyek contoh modul ini, batas dokumen upload ditetapkan sebesar `2 * 1024 * 1024` byte (2 MB), dan buffer kosong (`0` byte) juga langsung ditolak dengan `400 Bad Request`.

Lapisan kedua adalah **pengecekan tipe MIME** terhadap daftar putih (allowlist) yang diizinkan, bukan daftar hitam (blocklist). Memblokir `.exe` atau `.sh` saja selalu tertinggal karena ada puluhan ekstensi berbahaya lain seperti `.svg` (yang dapat memuat tag `<script>`), `.html`, atau `.mjs`. Dengan allowlist, sistem hanya menerima tipe yang secara eksplisit didukung oleh domain bisnis, misalnya `image/png` dan `application/pdf`.

Lapisan ketiga yang paling krusial adalah **pemeriksaan magic bytes** (file signature). Hampir semua format biner standar memulai file-nya dengan urutan byte tetap di beberapa byte pertama:

| Format file | Tipe MIME resmi | Magic bytes (heksadesimal) | Representasi ASCII |
|---|---|---|---|
| PNG | `image/png` | `89 50 4E 47` (4 byte awal, lengkapnya 8 byte dengan `0D 0A 1A 0A`) | `.PNG` |
| PDF | `application/pdf` | `25 50 44 46 2D` | `%PDF-` |
| JPEG | `image/jpeg` | `FF D8 FF` | — |
| ZIP / DOCX / XLSX | `application/zip` | `50 4B 03 04` | `PK..` |

Perhatikan bahwa client tetap bisa mengirim `mimeType: 'application/pdf'` sambil menyisipkan isi `<script>alert(1)</script>`. Karena itu, `StorageService.uploadDocument` di proyek `antrerapi-files-notif` memeriksa **kombinasi** `mimeType` dan magic bytes buffer-nya secara bersamaan. Jika salah satu tidak cocok, service melempar `BadRequestException` dengan payload terstruktur RFC 9457 Problem Details yang menyertakan `type`, `title`, `status`, dan `detail`.

```typescript
// File: src/storage.service.ts
  uploadDocument(tenantId: string, mimeType: string, contentBase64: string): { objectKey: string; sizeBytes: number } {
    const buf = Buffer.from(contentBase64, 'base64');
    if (buf.length === 0 || buf.length > MAX_UPLOAD_BYTES) {
      throw new BadRequestException('Ukuran file wajib antara 1 byte hingga 2 MB.');
    }

    const isPng = mimeType === 'image/png' && buf.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    const isPdf = mimeType === 'application/pdf' && buf.subarray(0, 5).toString('ascii') === '%PDF-';

    if (!isPng && !isPdf) {
      throw new BadRequestException({
        type: 'https://antrerapi.test/errors/invalid-file-signature',
        title: 'Bad Request',
        status: HttpStatus.BAD_REQUEST,
        detail: 'MIME type atau magic bytes file tidak sesuai (hanya PNG atau PDF valid).',
      });
    }

    const ext = isPng ? 'png' : 'pdf';
    const objectKey = `t/${tenantId}/uploads/${randomUUID()}.${ext}`;
    this.objects.set(objectKey, { key: objectKey, contentType: mimeType, contentBase64 });
    return { objectKey, sizeBytes: buf.length };
  }
```

Untuk unggahan file berukuran besar (misalnya video profil studio atau arsip lampiran puluhan megabyte), membungkus file sebagai string base64 di dalam JSON body sangat tidak efisien karena base64 membengkakkan ukuran data sekitar 33% dan memaksa seluruh payload berada di heap Node.js sekaligus. Di jalur multipart/form-data menggunakan `FileInterceptor` (`multer` bawaan `@nestjs/platform-express`) atau Node.js [Stream](../../../05-lampiran/glosarium.md#stream) (`Readable`), aplikasi dapat membaca 16–64 byte pertama dari stream untuk memverifikasi magic bytes, lalu langsung meneruskan stream ke object storage tanpa menampung seluruh file di RAM.

### Isolasi object storage per tenant dan sifat ephemeral container

Dalam sistem multi-tenant, semua file milik seluruh pelanggan biasanya berada di satu atau beberapa bucket utama pada **object storage** S3-compatible (seperti SeaweedFS di pengembangan lokal atau Amazon S3 / Google Cloud Storage di production). Membuat satu bucket baru untuk setiap tenant yang mendaftar tidak skalabel karena penyedia cloud membatasi jumlah bucket per proyek atau akun. Solusi standarnya adalah **namespace key deterministik per tenant** di dalam satu bucket bersama.

Pada AntreRapi, setiap object key diawali dengan prefiks `t/{tenantId}/` diikuti kategori dokumen dan pengenal acak yang dihasilkan server (`randomUUID()`):

- Dokumen unggahan tenant: `t/{tenantId}/uploads/{uuid}.{ext}`
- Arsip ekspor data pelanggan (UU PDP): `t/{tenantId}/exports/{customerId}-{shortUuid}.json`

Mengapa nama file asli dari user (`file.originalname`) tidak pernah dipakai sebagai bagian dari object key? Ada dua alasan keamanan dan keandalan. Pertama, nama file dari user bisa mengandung karakter `../` yang memicu kerentanan **path traversal** jika suatu saat key tersebut dipetakan ke path lokal atau cache sementara. Kedua, dua staf yang sama-sama mengunggah `logo.png` atau `ktp.pdf` akan saling menimpa objek yang sudah ada. Dengan membangkitkan UUID di server dan menentukan ekstensi dari hasil verifikasi magic bytes (`const ext = isPng ? 'png' : 'pdf'`), sistem menjamin keunikan key, kebersihan karakter, dan isolasi antar-tenant.

Selain itu, prefiks `t/{tenantId}/` memudahkan penerapan kebijakan retensi dan kepatuhan di level storage. Jika suatu tenant menutup akun atau masa retensi arsip ekspor berakhir, lifecycle rule di SeaweedFS atau Google Cloud Storage dapat diarahkan langsung ke prefiks `t/{tenantId}/exports/` untuk menghapus objek yang berumur lebih dari 24 jam atau 7 hari secara otomatis tanpa harus menyapu seluruh database.

### Signed URL berumur terbatas (24 jam) untuk ekspor UU PDP

Saat pelanggan `cust-1` di `salon-melati` meminta ekspor data pribadinya, sistem tidak mengirimkan file JSON mentah sebagai lampiran email (yang ukurannya bisa melebihi batas SMTP dan menyisakan salinan data pribadi selamanya di kotak masuk server email). Sebaliknya, sistem menyimpan file JSON ke object storage di key `t/salon-melati/exports/cust-1-...json`, lalu menerbitkan sebuah **signed URL** yang berlaku selama 24 jam (86.400 detik).

```mermaid
flowchart LR
    UP["Upload atau Ekspor Data"] --> VAL{"Cek Ukuran, MIME, Magic Bytes"}
    VAL -->|"Tidak valid"| E400["400 Bad Request (RFC 9457)"]
    VAL -->|"Valid"| S3[("SeaweedFS atau GCS (t/tenantId/...)")]
    S3 --> URL["Terbitkan Signed URL (exp +24 jam)"]
    URL --> DL{"Verifikasi HMAC dan Expiry"}
    DL -->|"Sah dan belum kedaluwarsa"| OK["200 Kirim File Ekspor"]
    DL -->|"Kedaluwarsa atau dipalsukan"| E403["403 Forbidden"]
```

Bagaimana mekanisme signed URL bekerja di balik layar? Tautan unduhan membawa tiga parameter: `key` (lokasi objek), `exp` (timestamp Unix dalam detik kapan tautan berakhir), dan `sig` (tanda tangan kriptografi HMAC-SHA256 atas gabungan `key` dan `exp` menggunakan `SIGNING_SECRET` milik server).

```typescript
// File: src/storage.service.ts
  createExportSignedUrl(tenantId: string, customerId: string, payload: Record<string, unknown>) {
    const objectKey = `t/${tenantId}/exports/${customerId}-${randomUUID().slice(0, 8)}.json`;
    const jsonBase64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64');
    this.objects.set(objectKey, { key: objectKey, contentType: 'application/json', contentBase64: jsonBase64 });

    const exp = Math.floor(this.clock().getTime() / 1000) + 24 * 60 * 60; // 24 jam
    const sig = this.sign(objectKey, exp);
    return { objectKey, exp, sig, downloadPath: `/v1/storage/download?key=${encodeURIComponent(objectKey)}&exp=${exp}&sig=${sig}` };
  }

  downloadWithSignedUrl(objectKey: string, exp: number, sig: string): StoredObject {
    const expected = this.sign(objectKey, exp);
    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new ForbiddenException('Signature signed URL tidak valid.');
    }

    const nowSec = Math.floor(this.clock().getTime() / 1000);
    if (nowSec > exp) {
      throw new ForbiddenException('Signed URL sudah kedaluwarsa (> 24 jam).');
    }

    const obj = this.objects.get(objectKey);
    if (!obj) {
      throw new NotFoundException('Objek tidak ditemukan di storage.');
    }
    return obj;
  }

  private sign(key: string, exp: number): string {
    return createHmac('sha256', this.secret).update(`${key}:${exp}`).digest('hex');
  }
```

Perhatikan tiga detail teknis penting pada implementasi di atas:

1. **Verifikasi waktu-konstan (`timingSafeEqual`):** Membandingkan string signature dengan operator `===` akan langsung berhenti pada karakter pertama yang berbeda. Secara teoretis, penyerang bisa mengukur selisih waktu respons dalam mikrodetik untuk menebak karakter hex satu per satu (timing attack). Dengan mengubah kedua string menjadi `Buffer`, memeriksa kesamaan panjangnya terlebih dahulu (`a.length !== b.length`), lalu memanggil `timingSafeEqual(a, b)` dari `node:crypto`, waktu perbandingan selalu seragam.
2. **Urutan cek signature sebelum cek expiry atau keberadaan objek:** Memeriksa keabsahan `sig` lebih dulu memastikan bahwa request dengan signature palsu selalu dijawab `403 Forbidden`, baik objeknya ada maupun tidak ada. Dengan begitu, penyerang tidak bisa memetakan (enumerate) `objectKey` mana saja yang eksis di bucket.
3. **Abstraksi waktu (`FILES_CLOCK`):** Menguji masa berlaku 24 jam dengan menunggu waktu nyata atau memakai `sleep` jelas tidak masuk akal. Dengan meng-inject token `FILES_CLOCK` (`() => Date`), test integrasi dapat memajukan waktu simulasi sebesar 25 jam dalam satu baris kode (`fakeNowMs += 25 * 60 * 60 * 1000`) dan langsung membuktikan transisi status dari `200 OK` menjadi `403 Forbidden`.

> [!NOTE]
> Di production dengan SeaweedFS atau Google Cloud Storage, signed URL sebaiknya diterbitkan langsung oleh SDK storage (`@aws-sdk/s3-request-presigner` dengan `getSignedUrl` atau `file.getSignedUrl` di `@google-cloud/storage`) sehingga browser klien mengunduh file besar langsung dari endpoint storage/CDN, bukan melewati server NestJS Anda.

### Notifikasi email transaksional (Nodemailer dan Mailpit)

Email transaksional di AntreRapi melayani tiga kebutuhan utama: tautan verifikasi atau undangan staf baru, konfirmasi booking beserta ringkasan jadwal, dan pengiriman tautan signed URL 24 jam untuk ekspor data UU PDP. Berbeda dengan email marketing, email transaksional diharapkan tiba dalam hitungan detik dan memiliki struktur yang bersih agar tidak masuk ke folder spam.

Saat pengembangan lokal, mengirim email ke alamat sungguhan sangat berisiko dan menyulitkan pengujian otomatis. Karena itu, proyek menggunakan **Mailpit** (termasuk di `infra/`), sebuah server SMTP lokal ringan yang menerima seluruh email pada port `1025` dan menyajikannya di antarmuka web pada port `8025` tanpa pernah meneruskannya ke internet. Aplikasi NestJS cukup mengonfigurasi transport Nodemailer ke host `mailpit` port `1025` saat mode development, lalu menggantinya dengan kredensial SMTP production (seperti Amazon SES, Postmark, atau SendGrid) melalui environment variable saat deployment.

Aspek keamanan yang sering terlewat pada pembuatan email adalah **HTML injection / XSS pada konten dinamis**. Banyak aplikasi merender email menggunakan template string HTML karena ingin menampilkan logo usaha dan format cetak tebal. Jika pelanggan mengisi nama mereka saat booking dengan `<script>alert(1)</script>` atau tag `<a href="https://phishing.test">Klik di sini</a>`, lalu nilai itu disisipkan mentah-mentah ke HTML email, klien email atau webmail yang merender HTML berpotensi menampilkan tautan palsu yang tampak resmi berasal dari AntreRapi. Oleh sebab itu:

- Seluruh parameter dari user (nama pelanggan, catatan booking, nama layanan) wajib di-escape karakter HTML-nya (`&`, `<`, `>`, `"`, `'`) sebelum masuk ke body HTML.
- Setiap email HTML wajib disertai versi `text` (plain text) sebagai fallback agar tetap terbaca oleh klien teks dan membantu skor reputasi anti-spam.

```typescript
// File: src/notification.service.ts
  sendEmail(tenantId: string, to: string, subject: string, textBody: string): NotificationMessage {
    const msg: NotificationMessage = {
      channel: 'EMAIL',
      tenantId,
      recipient: to,
      subjectOrTemplate: subject,
      bodyOrParams: { text: textBody },
    };
    this.outbox.push(msg);
    return msg;
  }
```

Pada `kode/antrerapi-files-notif`, `NotificationService.sendEmail` mencatat pesan ke array `outbox` in-memory agar test E2E bisa memeriksa isi email tanpa bergantung pada container Mailpit yang sedang menyala. Pada implementasi production, bagian `this.outbox.push(msg)` diganti dengan penjadwalan job ke BullMQ (atau langsung memanggil `transporter.sendMail(...)` di dalam worker asinkron).

### WhatsApp Cloud API template message, kuota tenant, dan webhook status

Di Indonesia, tingkat keterbukaan pesan WhatsApp jauh melampaui email, sehingga pengingat booking AntreRapi mengandalkan WhatsApp Cloud API sebagai kanal utama untuk menekan angka pelanggan tidak hadir (no-show). Namun, berintegrasi dengan WhatsApp Cloud API memiliki batasan platform yang sangat berbeda dari email biasa.

Meta membagi percakapan WhatsApp menjadi dua konteks:

1. **Customer service window (24 jam):** Ketika pelanggan mengirim pesan lebih dulu ke nomor WhatsApp bisnis tenant, bisnis bebas membalas dengan pesan teks interaktif selama 24 jam berikutnya.
2. **Business-initiated template message:** Ketika bisnis yang memulai percakapan atau mengirim pesan di luar jendela 24 jam—seperti pengingat booking H-1 (`booking_reminder_h1`) dan 2 jam sebelum jadwal (`booking_reminder_2h`)—pesan **wajib** menggunakan template terdaftar yang sudah disetujui Meta sebelumnya (kategori `UTILITY`), bukan teks bebas.

Setiap pesan template kategori utility dikenakan biaya per percakapan/pesan oleh Meta. Karena AntreRapi adalah platform SaaS dengan beberapa tier langganan (Free, Pro, Business), satu tenant tidak boleh mengirim pesan tanpa batas dan membebani tagihan platform. Oleh sebab itu, sebelum memanggil API eksternal WhatsApp, backend wajib menegakkan dua penjagaan:

1. **Allowlist template terdaftar:** Menolak nama template di luar daftar resmi (`booking_confirmed`, `booking_reminder_h1`, `booking_reminder_2h`).
2. **Penegakan kuota bulanan per tenant:** Memeriksa pemakaian tenant pada bulan berjalan; jika sudah mencapai `monthlyLimit`, permintaan ditolak dengan error RFC 9457 (`400 Bad Request` atau `429 Too Many Requests` / `402` sesuai kontrak API) sebelum request jaringan keluar terjadi.

```typescript
// File: src/notification.service.ts
const VALID_TEMPLATES = new Set<WaTemplateName>([
  'booking_confirmed',
  'booking_reminder_h1',
  'booking_reminder_2h',
]);

@Injectable()
export class NotificationService {
  private readonly outbox: NotificationMessage[] = [];
  private readonly waUsageByTenant = new Map<string, number>();
  private readonly monthlyLimit = 2;

  sendWhatsAppTemplate(
    tenantId: string,
    phone: string,
    template: WaTemplateName,
    params: Record<string, string>,
  ): NotificationMessage {
    if (!VALID_TEMPLATES.has(template)) {
      throw new BadRequestException('Template WhatsApp tidak terdaftar.');
    }

    const used = this.waUsageByTenant.get(tenantId) ?? 0;
    if (used >= this.monthlyLimit) {
      throw new BadRequestException({
        type: 'https://antrerapi.test/errors/wa-quota-exceeded',
        title: 'Quota Exceeded',
        status: HttpStatus.BAD_REQUEST,
        detail: `Kuota pesan WhatsApp tenant ${tenantId} telah mencapai batas.`,
      });
    }

    this.waUsageByTenant.set(tenantId, used + 1);
    const msg: NotificationMessage = {
      channel: 'WHATSAPP',
      tenantId,
      recipient: phone,
      subjectOrTemplate: template,
      bodyOrParams: params,
    };
    this.outbox.push(msg);
    return msg;
  }
```

Selain mengirim pesan keluar, sistem production juga menerima **webhook status pesan** dari Meta (`POST /v1/webhooks/whatsapp`). Ketika WhatsApp API menerima request pengiriman, respons HTTP `200`/`201` hanya berarti pesan masuk ke antrean Meta—belum tentu sampai ke ponsel pelanggan. Meta kemudian mengirimkan webhook secara asinkron dengan status `sent`, `delivered`, `read`, atau `failed` (misalnya nomor tidak terdaftar di WhatsApp). Endpoint webhook ini harus:

- Memverifikasi header `X-Hub-Signature-256` menggunakan App Secret Meta dan `timingSafeEqual` terhadap raw body request.
- Memproses pembaruan status secara idempoten berdasarkan `messageId` dan urutan transisi status agar pengiriman ulang webhook dari Meta tidak memicu log ganda atau menurunkan status `read` kembali ke `delivered`.

### Pemisahan simulator offline vs adapter production

Agar proyek contoh di modul ini dapat di-build, dijalankan, dan diuji secara deterministik di mesin developer maupun CI tanpa menunggu container eksternal atau akun Meta sungguhan, `kode/antrerapi-files-notif` menggunakan implementasi in-memory sebagai **simulator offline**:

| Komponen | Simulator offline (`kode/antrerapi-files-notif`) | Adapter production (Capstone / Lingkungan nyata) |
|---|---|---|
| Object storage | `Map<string, StoredObject>` di dalam `StorageService` | `@aws-sdk/client-s3` mengarah ke SeaweedFS (lokal) atau Google Cloud Storage |
| Signed URL | HMAC-SHA256 lokal diverifikasi endpoint `/v1/storage/download` | `@aws-sdk/s3-request-presigner` (`getSignedUrl`) atau GCS signed URL langsung ke bucket |
| Email | Array `outbox` di dalam `NotificationService` | `nodemailer` ke `mailpit:1025` (lokal) atau SMTP/API provider di worker BullMQ |
| WhatsApp & Kuota | `Map<string, number>` untuk kuota, array `outbox` untuk pesan | HTTP client ke Meta Graph API + kuota atomik di PostgreSQL/Redis + webhook `X-Hub-Signature-256` |

Pola pemisahan melalui interface atau token DI NestJS membuat logika domain—seperti format key `t/{tenantId}/...`, validasi magic bytes, penghitungan expiry 24 jam, dan validasi kuota template—tetap identik dan teruji penuh oleh Vitest, sementara detail transport ke jaringan luar dapat ditukar di level module provider.

> [!NOTE]
> Jika AntreRapi di masa depan perlu menghasilkan dokumen PDF dinamis (misalnya faktur langganan atau bukti pembayaran DP), perhatikan lisensi library yang dipilih. Di ekosistem Node.js/TypeScript, library seperti `pdfkit` atau `pdfmake` berlisensi MIT (bebas dipakai secara komersial), sedangkan beberapa engine PDF komersial atau wrapper SaaS mengenakan biaya lisensi per server/pendapatan. Selalu periksa berkas `LICENSE` sebelum menambahkan dependency pembuat dokumen ke proyek production.

## Praktik

Pada bagian ini kita membedah implementasi lengkap proyek NestJS 12 `antrerapi-files-notif` yang berada di folder [`kode/`](kode/README.md). Proyek ini menggunakan TypeScript strict mode, ESM (`"type": "module"`), Zod untuk validasi request DTO, serta Vitest + Supertest untuk pengujian integrasi HTTP.

### Langkah 1 · Menyiapkan proyek dan memeriksa dependency

Struktur proyek contoh sengaja dibuat ringkas agar fokus pada kontrak penyimpanan dan notifikasi:

```text
kode/
├── README.md
├── uji.ps1
└── antrerapi-files-notif/
    ├── package.json
    ├── tsconfig.json
    ├── tsconfig.build.json
    ├── vitest.config.ts
    ├── src/
    │   ├── app.module.ts
    │   ├── storage.service.ts
    │   ├── notification.service.ts
    │   └── files-notif.controller.ts
    └── test/
        └── files-notif.spec.ts
```

Perhatikan berkas `kode/antrerapi-files-notif/package.json` berikut: seluruh versi dependency di-pin secara eksplisit agar build dapat direproduksi secara konsisten.

```json
{
  "name": "antrerapi-files-notif",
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

### Langkah 2 · Merakit `AppModule` dan `StorageService`

`AppModule` mendaftarkan `StorageService` dan `NotificationService`, sekaligus menyediakan dua provider berbasis `Symbol`: `FILES_CLOCK` untuk abstraksi waktu dan `SIGNING_SECRET` untuk kunci HMAC. Memisahkan kedua nilai tersebut sebagai provider DI membuat unit/integration test dapat mengganti jam sistem tanpa memodifikasi kode produksi.

```typescript
// File: src/app.module.ts
import { Module } from '@nestjs/common';
import { FilesNotifController } from './files-notif.controller.js';
import { NotificationService } from './notification.service.js';
import { FILES_CLOCK, SIGNING_SECRET, StorageService } from './storage.service.js';

@Module({
  controllers: [FilesNotifController],
  providers: [
    StorageService,
    NotificationService,
    {
      provide: FILES_CLOCK,
      useValue: () => new Date(),
    },
    {
      provide: SIGNING_SECRET,
      useValue: 'local-seaweedfs-signing-secret',
    },
  ],
})
export class AppModule {}
```

Di dalam `src/storage.service.ts`, seluruh logika validasi ukuran, pemeriksaan magic bytes PNG/PDF, pembuatan key `t/{tenantId}/...`, pembuatan signed URL 24 jam, dan verifikasi `timingSafeEqual` disatukan dalam `StorageService`:

```typescript
// File: src/storage.service.ts
import { BadRequestException, ForbiddenException, HttpStatus, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';

export const FILES_CLOCK = Symbol('FILES_CLOCK');
export const SIGNING_SECRET = Symbol('SIGNING_SECRET');

interface StoredObject {
  key: string;
  contentType: string;
  contentBase64: string;
}

const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB

@Injectable()
export class StorageService {
  private readonly objects = new Map<string, StoredObject>();

  constructor(
    @Inject(FILES_CLOCK) private readonly clock: () => Date,
    @Inject(SIGNING_SECRET) private readonly secret: string,
  ) {}

  uploadDocument(tenantId: string, mimeType: string, contentBase64: string): { objectKey: string; sizeBytes: number } {
    const buf = Buffer.from(contentBase64, 'base64');
    if (buf.length === 0 || buf.length > MAX_UPLOAD_BYTES) {
      throw new BadRequestException('Ukuran file wajib antara 1 byte hingga 2 MB.');
    }

    const isPng = mimeType === 'image/png' && buf.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    const isPdf = mimeType === 'application/pdf' && buf.subarray(0, 5).toString('ascii') === '%PDF-';

    if (!isPng && !isPdf) {
      throw new BadRequestException({
        type: 'https://antrerapi.test/errors/invalid-file-signature',
        title: 'Bad Request',
        status: HttpStatus.BAD_REQUEST,
        detail: 'MIME type atau magic bytes file tidak sesuai (hanya PNG atau PDF valid).',
      });
    }

    const ext = isPng ? 'png' : 'pdf';
    const objectKey = `t/${tenantId}/uploads/${randomUUID()}.${ext}`;
    this.objects.set(objectKey, { key: objectKey, contentType: mimeType, contentBase64 });
    return { objectKey, sizeBytes: buf.length };
  }

  createExportSignedUrl(tenantId: string, customerId: string, payload: Record<string, unknown>) {
    const objectKey = `t/${tenantId}/exports/${customerId}-${randomUUID().slice(0, 8)}.json`;
    const jsonBase64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64');
    this.objects.set(objectKey, { key: objectKey, contentType: 'application/json', contentBase64: jsonBase64 });

    const exp = Math.floor(this.clock().getTime() / 1000) + 24 * 60 * 60; // 24 jam
    const sig = this.sign(objectKey, exp);
    return { objectKey, exp, sig, downloadPath: `/v1/storage/download?key=${encodeURIComponent(objectKey)}&exp=${exp}&sig=${sig}` };
  }

  downloadWithSignedUrl(objectKey: string, exp: number, sig: string): StoredObject {
    const expected = this.sign(objectKey, exp);
    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new ForbiddenException('Signature signed URL tidak valid.');
    }

    const nowSec = Math.floor(this.clock().getTime() / 1000);
    if (nowSec > exp) {
      throw new ForbiddenException('Signed URL sudah kedaluwarsa (> 24 jam).');
    }

    const obj = this.objects.get(objectKey);
    if (!obj) {
      throw new NotFoundException('Objek tidak ditemukan di storage.');
    }
    return obj;
  }

  private sign(key: string, exp: number): string {
    return createHmac('sha256', this.secret).update(`${key}:${exp}`).digest('hex');
  }
}
```

### Langkah 3 · Membangun `NotificationService`

`NotificationService` menyediakan dua kanal pengiriman: `sendEmail` untuk email transaksional dan `sendWhatsAppTemplate` untuk template utility WhatsApp (`booking_confirmed`, `booking_reminder_h1`, `booking_reminder_2h`). Service juga melacak jumlah pemakaian WhatsApp per `tenantId` terhadap batas `monthlyLimit = 2` (sengaja kecil agar mudah diuji) serta menyediakan `listOutbox()` dan `reset()` untuk isolasi antar-test.

```typescript
// File: src/notification.service.ts
import { BadRequestException, HttpStatus, Injectable } from '@nestjs/common';

export type WaTemplateName = 'booking_confirmed' | 'booking_reminder_h1' | 'booking_reminder_2h';

export interface NotificationMessage {
  channel: 'EMAIL' | 'WHATSAPP';
  tenantId: string;
  recipient: string;
  subjectOrTemplate: string;
  bodyOrParams: Record<string, unknown>;
}

const VALID_TEMPLATES = new Set<WaTemplateName>([
  'booking_confirmed',
  'booking_reminder_h1',
  'booking_reminder_2h',
]);

@Injectable()
export class NotificationService {
  private readonly outbox: NotificationMessage[] = [];
  private readonly waUsageByTenant = new Map<string, number>();
  private readonly monthlyLimit = 2;

  sendEmail(tenantId: string, to: string, subject: string, textBody: string): NotificationMessage {
    const msg: NotificationMessage = {
      channel: 'EMAIL',
      tenantId,
      recipient: to,
      subjectOrTemplate: subject,
      bodyOrParams: { text: textBody },
    };
    this.outbox.push(msg);
    return msg;
  }

  sendWhatsAppTemplate(
    tenantId: string,
    phone: string,
    template: WaTemplateName,
    params: Record<string, string>,
  ): NotificationMessage {
    if (!VALID_TEMPLATES.has(template)) {
      throw new BadRequestException('Template WhatsApp tidak terdaftar.');
    }

    const used = this.waUsageByTenant.get(tenantId) ?? 0;
    if (used >= this.monthlyLimit) {
      throw new BadRequestException({
        type: 'https://antrerapi.test/errors/wa-quota-exceeded',
        title: 'Quota Exceeded',
        status: HttpStatus.BAD_REQUEST,
        detail: `Kuota pesan WhatsApp tenant ${tenantId} telah mencapai batas.`,
      });
    }

    this.waUsageByTenant.set(tenantId, used + 1);
    const msg: NotificationMessage = {
      channel: 'WHATSAPP',
      tenantId,
      recipient: phone,
      subjectOrTemplate: template,
      bodyOrParams: params,
    };
    this.outbox.push(msg);
    return msg;
  }

  listOutbox(): NotificationMessage[] {
    return [...this.outbox];
  }

  reset(): void {
    this.outbox.length = 0;
    this.waUsageByTenant.clear();
  }
}
```

### Langkah 4 · Mengekspos endpoint di `FilesNotifController`

`FilesNotifController` menangani lima endpoint di bawah prefiks `/v1`: upload dokumen, pembuatan signed URL ekspor pelanggan, unduhan dengan signed URL, pengiriman notifikasi, serta pembacaan daftar outbox. Perhatikan penggunaan skema Zod (`UploadSchema` dan `NotifySchema`) untuk memvalidasi bentuk request body sebelum diteruskan ke layer service, serta ekstraksi `x-tenant-slug` dari header request.

```typescript
// File: src/files-notif.controller.ts
import { Body, Controller, Get, Inject, Param, Post, Query, Req } from '@nestjs/common';
import { z } from 'zod';
import { NotificationService, type WaTemplateName } from './notification.service.js';
import { StorageService } from './storage.service.js';

const UploadSchema = z.object({
  mimeType: z.string().min(1),
  contentBase64: z.string().min(1),
});

const NotifySchema = z.object({
  channel: z.enum(['EMAIL', 'WHATSAPP']),
  recipient: z.string().min(3),
  subjectOrTemplate: z.string().min(1),
  params: z.record(z.string(), z.string()).default({}),
});

interface ReqHeaders {
  headers: Record<string, string | string[] | undefined>;
}

@Controller('v1')
export class FilesNotifController {
  constructor(
    @Inject(StorageService) private readonly storage: StorageService,
    @Inject(NotificationService) private readonly notif: NotificationService,
  ) {}

  @Post('files/upload')
  upload(@Body() body: unknown, @Req() req: ReqHeaders) {
    const parsed = UploadSchema.parse(body);
    return this.storage.uploadDocument(this.tenant(req), parsed.mimeType, parsed.contentBase64);
  }

  @Post('exports/customer/:id')
  exportCustomer(@Param('id') id: string, @Req() req: ReqHeaders) {
    return this.storage.createExportSignedUrl(this.tenant(req), id, {
      customerId: id,
      tenantId: this.tenant(req),
      bookings: [{ code: 'MLT-1001', status: 'CONFIRMED' }],
    });
  }

  @Get('storage/download')
  download(@Query('key') key: string, @Query('exp') exp: string, @Query('sig') sig: string) {
    const obj = this.storage.downloadWithSignedUrl(key, Number(exp), sig);
    return {
      key: obj.key,
      contentType: obj.contentType,
      decoded: Buffer.from(obj.contentBase64, 'base64').toString('utf8'),
    };
  }

  @Post('notifications/send')
  send(@Body() body: unknown, @Req() req: ReqHeaders) {
    const parsed = NotifySchema.parse(body);
    const tenantId = this.tenant(req);
    if (parsed.channel === 'EMAIL') {
      return this.notif.sendEmail(tenantId, parsed.recipient, parsed.subjectOrTemplate, parsed.params.text ?? '');
    }
    return this.notif.sendWhatsAppTemplate(
      tenantId,
      parsed.recipient,
      parsed.subjectOrTemplate as WaTemplateName,
      parsed.params,
    );
  }

  @Get('notifications/outbox')
  outbox() {
    return this.notif.listOutbox();
  }

  private tenant(req: ReqHeaders): string {
    const val = req.headers['x-tenant-slug'] ?? 'salon-melati';
    return Array.isArray(val) ? val[0] : val;
  }
}
```

### Langkah 5 · Menguji alur upload, signed URL, dan kuota notifikasi

Suite pengujian di `test/files-notif.spec.ts` membuktikan tiga skenario inti secara end-to-end melalui HTTP server NestJS nyata: penolakan file palsu `<script>alert(1)</script>` yang mengaku PDF, kedaluwarsanya signed URL tepat setelah melewati 24 jam (diuji dengan memajukan `fakeNowMs` 25 jam), serta penegakan batas kuota WhatsApp tenant `salon-melati`.

```typescript
// File: test/files-notif.spec.ts
import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { NotificationService } from '../src/notification.service.js';
import { FILES_CLOCK } from '../src/storage.service.js';

describe('Modul 34 · File, Dokumen & Notifikasi (AntreRapi)', () => {
  let app: INestApplication;
  let notif: NotificationService;
  let fakeNowMs = Date.parse('2026-12-10T10:00:00.000Z');

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(FILES_CLOCK)
      .useValue(() => new Date(fakeNowMs))
      .compile();

    app = moduleRef.createNestApplication();
    notif = moduleRef.get(NotificationService);
    await app.init();
  });

  beforeEach(() => {
    notif.reset();
    fakeNowMs = Date.parse('2026-12-10T10:00:00.000Z');
  });

  afterAll(async () => {
    await app.close();
  });

  it('memvalidasi magic bytes upload PNG/PDF dan menolak file palsu dengan 400', async () => {
    const fakePdf = Buffer.from('<script>alert(1)</script>', 'utf8').toString('base64');
    const bad = await request(app.getHttpServer())
      .post('/v1/files/upload')
      .set('x-tenant-slug', 'salon-melati')
      .send({ mimeType: 'application/pdf', contentBase64: fakePdf });
    expect(bad.status).toBe(400);

    const validPdf = Buffer.from('%PDF-1.7\n%ok', 'utf8').toString('base64');
    const ok = await request(app.getHttpServer())
      .post('/v1/files/upload')
      .set('x-tenant-slug', 'salon-melati')
      .send({ mimeType: 'application/pdf', contentBase64: validPdf });
    expect(ok.status).toBe(201);
    expect(ok.body.objectKey).toMatch(/^t\/salon-melati\/uploads\/.+\.pdf$/);
  });

  it('menerbitkan signed URL 24 jam untuk ekspor pelanggan dan menolaknya setelah kedaluwarsa', async () => {
    const expRes = await request(app.getHttpServer())
      .post('/v1/exports/customer/cust-1')
      .set('x-tenant-slug', 'salon-melati');
    expect(expRes.status).toBe(201);

    const dlOk = await request(app.getHttpServer()).get(expRes.body.downloadPath);
    expect(dlOk.status).toBe(200);
    expect(JSON.parse(dlOk.body.decoded).customerId).toBe('cust-1');

    // Maju 25 jam -> signed URL kedaluwarsa (403)
    fakeNowMs += 25 * 60 * 60 * 1000;
    const dlExpired = await request(app.getHttpServer()).get(expRes.body.downloadPath);
    expect(dlExpired.status).toBe(403);
  });

  it('mengirim email (Mailpit) dan template WhatsApp serta menegakkan kuota bulanan', async () => {
    const emailRes = await request(app.getHttpServer())
      .post('/v1/notifications/send')
      .set('x-tenant-slug', 'salon-melati')
      .send({
        channel: 'EMAIL',
        recipient: 'siti@contoh.test',
        subjectOrTemplate: 'Konfirmasi Booking MLT-1001',
        params: { text: 'Booking Anda dikonfirmasi.' },
      });
    expect(emailRes.status).toBe(201);

    for (let i = 0; i < 2; i += 1) {
      const waOk = await request(app.getHttpServer())
        .post('/v1/notifications/send')
        .set('x-tenant-slug', 'salon-melati')
        .send({
          channel: 'WHATSAPP',
          recipient: '628123456789',
          subjectOrTemplate: i === 0 ? 'booking_confirmed' : 'booking_reminder_h1',
          params: { customerName: 'Siti' },
        });
      expect(waOk.status).toBe(201);
    }

    const waOverQuota = await request(app.getHttpServer())
      .post('/v1/notifications/send')
      .set('x-tenant-slug', 'salon-melati')
      .send({
        channel: 'WHATSAPP',
        recipient: '628123456789',
        subjectOrTemplate: 'booking_reminder_2h',
        params: { customerName: 'Siti' },
      });
    expect(waOverQuota.status).toBe(400);

    const outbox = await request(app.getHttpServer()).get('/v1/notifications/outbox');
    expect(outbox.body).toHaveLength(3);
  });
});
```

### Menjalankan dan menguji

Jalankan perintah berikut di PowerShell dari folder modul untuk memasang dependency, mengompilasi TypeScript, mengecek tipe, dan menjalankan seluruh test Vitest:

```powershell
cd kode\antrerapi-files-notif
pnpm install
pnpm run build
pnpm run typecheck
pnpm test
```

Atau jalankan script verifikasi otomatis dari folder `kode/`:

```powershell
cd kode
pwsh -NoProfile -File .\uji.ps1
```

Hasil yang diharapkan:

```text
 RUN  v5.1.2 C:/Users/mumar/projects/backend-learning/03-nestjs/bagian-3-production-ready/34-file-dokumen-dan-notifikasi/kode/antrerapi-files-notif

 ✓ test/files-notif.spec.ts (3 tests) 531ms

 Test Files  1 passed (1)
      Tests  3 passed (3)
   Start at  15:04:32
   Duration  2.20s (import 71%, tests 27%, transform 2%)

LULUS  Modul 34 NestJS (antrerapi-files-notif)
```

## Konvensi & best practice production

Tim backend profesional menerapkan beberapa konvensi ketat agar fitur file dan notifikasi tidak menjadi sumber kerentanan maupun pemborosan biaya operasional:

1. **Sanitasi dan generasi key deterministik di server:** Jangan pernah memakai `originalname` dari multipart upload sebagai key object storage. Gunakan struktur `t/{tenantId}/{category}/{uuid}.{ext}` dengan ekstensi yang diturunkan dari hasil verifikasi magic bytes, bukan dari nama file kiriman user.
2. **Offload unduhan besar dengan presigned URL storage:** Untuk file ekspor atau lampiran besar, terbitkan presigned URL langsung ke SeaweedFS atau Google Cloud Storage via `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner`. Dengan cara ini, stream byte unduhan mengalir langsung antara klien dan object storage tanpa membebani CPU maupun memori pod NestJS.
3. **Masa berlaku signed URL proporsional terhadap sensitivitas data:** Terapkan masa berlaku singkat (5–15 menit) untuk dokumen identitas atau faktur yang diakses langsung dari dashboard, dan maksimal 24 jam untuk tautan unduh arsip ekspor data UU PDP yang dikirim via email.
4. **Pisahkan pengiriman notifikasi ke antrean asinkron (BullMQ / Outbox):** Controller HTTP untuk pembuatan booking hanya perlu mencatat event atau menjadwalkan job notifikasi. Worker terpisah yang memanggil SMTP/Mailpit atau WhatsApp Cloud API sehingga latensi endpoint booking tetap rendah dan kegagalan provider eksternal bisa di-retry dengan exponential backoff.
5. **Konversi waktu ke zona waktu lokal tenant saat merender pesan:** Database dan scheduler menyimpan seluruh jadwal dalam UTC, namun pesan email dan template WhatsApp (`booking_reminder_h1`, `booking_reminder_2h`) wajib memformat jam sesi ke zona waktu cabang (`Asia/Jakarta` WIB, `Asia/Makassar` WITA, atau `Asia/Jayapura` WIT) agar pelanggan tidak salah datang.
6. **Gunakan `Content-Disposition: attachment` dan `X-Content-Type-Options: nosniff`:** Saat melayani unduhan langsung melalui API, paksa browser mengunduh file alih-alih merendernya inline di tab browser untuk mencegah eksekusi konten aktif.

> [!IMPORTANT]
> **Di production:** Simpan `SIGNING_SECRET`, kredensial SMTP, access key SeaweedFS/GCS, dan token WhatsApp Cloud API di secret manager (seperti Google Secret Manager atau environment variable yang di-inject saat runtime), bukan di kode sumber. Untuk upload besar via HTTP, batasi ukuran body di reverse proxy (`client_max_body_size` di Nginx atau batas Cloud Run) dan proses upload multipart secara streaming agar heap Node.js tidak melonjak.

## Kesalahan umum (anti-pattern)

### 1. Mempercayai MIME type dan ekstensi file dari client

```typescript
// Salah: hanya mengecek ekstensi atau header mimetype dari request
uploadDocument(tenantId: string, file: { originalname: string; mimetype: string; buffer: Buffer }) {
  const allowed = ['image/png', 'application/pdf'];
  if (!allowed.includes(file.mimetype) && !file.originalname.endsWith('.pdf')) {
    throw new BadRequestException('Tipe file tidak didukung');
  }
  const key = `uploads/${file.originalname}`; // rentan path traversal dan file palsu
  return this.save(key, file.buffer);
}
```

Akibatnya: penyerang dapat mengirim file HTML berisi `<script>` dengan menyetel `mimetype: 'application/pdf'` atau menamai file `../../evil.pdf`. Selain itu, pemakaian `file.originalname` berisiko menimpa file milik tenant lain atau memicu path traversal.

```typescript
// File: src/storage.service.ts (benar)
const isPng = mimeType === 'image/png' && buf.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
const isPdf = mimeType === 'application/pdf' && buf.subarray(0, 5).toString('ascii') === '%PDF-';

if (!isPng && !isPdf) {
  throw new BadRequestException({
    type: 'https://antrerapi.test/errors/invalid-file-signature',
    title: 'Bad Request',
    status: HttpStatus.BAD_REQUEST,
    detail: 'MIME type atau magic bytes file tidak sesuai (hanya PNG atau PDF valid).',
  });
}

const ext = isPng ? 'png' : 'pdf';
const objectKey = `t/${tenantId}/uploads/${randomUUID()}.${ext}`;
```

### 2. Menyimpan file upload di filesystem lokal container

```typescript
// Salah: menulis langsung ke disk container
import { writeFileSync } from 'node:fs';

saveLogo(tenantId: string, buf: Buffer) {
  const path = `./uploads/${tenantId}-logo.png`;
  writeFileSync(path, buf);
  return { path };
}
```

Akibatnya: begitu aplikasi di-deploy ke Cloud Run atau Kubernetes dengan lebih dari satu replika, request ke replika kedua akan gagal menemukan file (`ENOENT`). Saat container di-restart untuk deployment baru, seluruh logo dan dokumen tenant yang tersimpan di disk lokal hilang permanen.

```typescript
// Benar: simpan ke object storage S3-compatible dengan key terisolasi per tenant
const objectKey = `t/${tenantId}/uploads/${randomUUID()}.png`;
await this.s3Client.send(
  new PutObjectCommand({
    Bucket: this.bucketName,
    Key: objectKey,
    Body: buf,
    ContentType: 'image/png',
  }),
);
```

### 3. Membandingkan signature HMAC dengan operator `===` dan langsung memeriksa expiry lebih dulu

```typescript
// Salah: rentan timing attack dan membocorkan status objek
function verify(key: string, exp: number, sig: string, nowSec: number, secret: string): boolean {
  if (nowSec > exp) return false;
  const expected = createHmac('sha256', secret).update(`${key}:${exp}`).digest('hex');
  return expected === sig;
}
```

Akibatnya: perbandingan string `===` berhenti lebih cepat ketika byte awal tidak cocok, dan pengecekan `exp` atau keberadaan file sebelum verifikasi signature memungkinkan pihak luar membedakan tautan yang pernah valid tetapi kedaluwarsa dari tautan yang memang palsu.

```typescript
// File: src/storage.service.ts (benar)
const expected = this.sign(objectKey, exp);
const a = Buffer.from(sig, 'utf8');
const b = Buffer.from(expected, 'utf8');
if (a.length !== b.length || !timingSafeEqual(a, b)) {
  throw new ForbiddenException('Signature signed URL tidak valid.');
}

const nowSec = Math.floor(this.clock().getTime() / 1000);
if (nowSec > exp) {
  throw new ForbiddenException('Signed URL sudah kedaluwarsa (> 24 jam).');
}
```

### 4. Menyisipkan input pelanggan mentah ke HTML email atau mengirim teks bebas WhatsApp

```typescript
// Salah: rentan injeksi HTML di email dan ditolak Meta di luar jendela 24 jam
function buildConfirmationEmail(customerName: string, bookingCode: string) {
  return `<p>Halo <strong>${customerName}</strong>, booking ${bookingCode} aktif.</p>`;
}
```

Akibatnya: nama pelanggan berisi karakter HTML seperti `<script>` atau tag markup lain ikut ter-render di email tanpa escaping. Sementara di kanal WhatsApp, mengirim teks bebas di luar jendela 24 jam akan langsung ditolak oleh WhatsApp Cloud API dengan error template policy.

```typescript
// Benar: escape seluruh input dinamis pada HTML email dan sediakan versi teks polos
function escapeHtml(raw: string): string {
  return raw.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

export function renderBookingEmail(customerName: string, bookingCode: string) {
  const safeName = escapeHtml(customerName);
  return {
    subject: `Konfirmasi Booking ${bookingCode}`,
    html: `<p>Halo <strong>${safeName}</strong>, booking ${escapeHtml(bookingCode)} aktif.</p>`,
    text: `Halo ${customerName}, booking ${bookingCode} aktif.`,
  };
}
```

> [!WARNING]
> **Jebakan:** Mengandalkan `buffer.subarray(0, 4)` tanpa mengecek panjang minimum buffer atau tanpa menyandingkannya dengan tipe MIME yang diharapkan dapat menyebabkan salah klasifikasi atau bug validasi. Selain itu, jangan pernah mengirim tautan signed URL ekspor data UU PDP lewat parameter query yang dicatat mentah-mentah di access log publik tanpa masking, karena siapa pun yang membaca log selama 24 jam masa aktif tautan dapat mengunduh arsip pelanggan tersebut.

## Di dunia nyata

Pada **AntreRapi (PT Antre Rapi Nusantara)**, modul file, dokumen, dan notifikasi bekerja berdampingan dengan background job (Modul 31) serta sistem billing/kuota (Modul 33) dalam tiga alur produksi utama:

1. **Permintaan ekspor data pribadi UU PDP:** Pelanggan Salon Melati menekan tombol ekspor data dari tautan profilnya. Controller membuat job asinkron agar request HTTP selesai cepat. Worker mengumpulkan riwayat booking dan profil pelanggan menjadi JSON, mengunggahnya ke SeaweedFS (lokal) atau Google Cloud Storage (production) dengan key `t/salon-melati/exports/{customerId}-{id}.json`, menerbitkan signed URL berumur tepat 24 jam, lalu mengirim email berisi tautan tersebut melalui Mailpit (lokal) atau SMTP production. Setelah 24 jam, akses ke tautan otomatis ditolak (`403 Forbidden`) dan lifecycle policy bucket menghapus objek ekspor tersebut.
2. **Pengingat jadwal otomatis lintas zona waktu:** Setiap pagi dan setiap 15 menit, scheduler memeriksa booking yang akan berlangsung dalam 24 jam (`booking_reminder_h1`) dan 2 jam (`booking_reminder_2h`). Worker terlebih dahulu memeriksa kuota pesan WhatsApp bulanan milik tenant berdasarkan plan langganannya. Jika kuota masih tersedia, sistem memformat jam mulai layanan ke zona waktu cabang (`Asia/Jakarta`, `Asia/Makassar`, atau `Asia/Jayapura`) lalu mengirim template utility resmi WhatsApp Cloud API. Status pengiriman (`sent`, `delivered`, `read`, `failed`) diperbarui lewat webhook Meta yang diverifikasi signature-nya.
3. **Unggahan aset dan dokumen legalitas tenant:** Ketika pemilik barbershop mengunggah logo halaman booking (PNG) atau dokumen pendukung verifikasi usaha (PDF), API memvalidasi ukuran maksimum 2 MB dan memeriksa magic bytes biner sebelum menyimpannya di bawah prefiks `t/{tenantId}/uploads/`. Jika ada pengguna mengunggah file skrip yang diganti ekstensinya menjadi `.pdf`, sistem langsung menolak dengan respons RFC 9457 `400 Bad Request`.

## Latihan

Seluruh latihan di bawah ini dilengkapi berkas uji otomatis di folder `solusi/latihan-1/` hingga `solusi/latihan-4/` yang dapat dijalankan dengan `node --test`.

1. **[Dasar]** Implementasikan fungsi `validateUploadMagicBytes(mime, buf, maxBytes)` di `solusi/latihan-1/upload-validator.test.ts` yang menolak buffer kosong atau melebihi batas ukuran, serta memastikan header byte awal benar-benar cocok dengan PNG (`89 50 4E 47`) atau PDF (`%PDF-`).
   - *Kriteria selesai:* `node --test .\solusi\latihan-1\upload-validator.test.ts` lulus tanpa error, mengembalikan `false` untuk buffer `<html>` yang dikirim dengan MIME `application/pdf`, dan `true` untuk header PNG/PDF valid.
2. **[Menengah]** Implementasikan `signDownloadUrl` dan `verifyDownloadUrl` di `solusi/latihan-2/signed-url.test.ts` menggunakan HMAC-SHA256 yang mengikat `key` dan timestamp `expSec` selama 24 jam (`86_400` detik).
   - *Kriteria selesai:* `node --test .\solusi\latihan-2\signed-url.test.ts` lulus; verifikasi mengembalikan `true` sebelum waktu kedaluwarsa dan `false` ketika `nowSec > expSec`.
3. **[Menengah]** Rancang `renderBookingEmail(customerName, bookingCode)` di `solusi/latihan-3/email-template.test.ts` yang menghasilkan `subject`, `html` yang aman dari XSS (melakukan HTML escape pada `&`, `<`, dan `>`), serta versi `text` polos.
   - *Kriteria selesai:* `node --test .\solusi\latihan-3\email-template.test.ts` lulus; output `html` tidak mengandung tag `<script>` mentah dan menggantinya dengan `&lt;script&gt;`.
4. **[Tantangan]** Bangun `WhatsAppTemplateDispatcher` di `solusi/latihan-4/wa-template-quota.test.ts` yang hanya mengizinkan template kategori utility resmi (`booking_confirmed`, `booking_reminder_h1`, `booking_reminder_2h`) serta menegakkan batas kuota pengiriman per tenant sebelum memanggil API eksternal.
   - *Kriteria selesai:* `node --test .\solusi\latihan-4\wa-template-quota.test.ts` lulus; pengiriman dengan nama template tidak terdaftar (`promo_bebas`) ditolak (`false`), dan pengiriman ke-3 saat limit bernilai `2` ikut ditolak (`false`).

## Ringkasan

- Validasi unggahan wajib memeriksa **ukuran maksimum, daftar putih MIME, dan magic bytes** sekaligus, lalu membalas ketidakcocokan dengan format RFC 9457 Problem Details.
- File unggahan dan hasil ekspor tidak boleh disimpan di disk lokal container yang bersifat ephemeral; simpan di **object storage S3-compatible** (SeaweedFS/GCS) dengan key terisolasi per tenant (`t/{tenantId}/...`) dan nama acak dari server.
- Akses unduhan file privat—seperti arsip ekspor data pribadi UU PDP—menggunakan **signed URL berumur terbatas (24 jam)** yang mengikat `key` dan `exp` dengan HMAC-SHA256 serta diverifikasi memakai `timingSafeEqual`.
- Email transaksional di pengembangan lokal ditangkap oleh **Mailpit (`1025`)** agar aman dari pengiriman tak sengaja, dan konten HTML dinamis wajib di-escape untuk mencegah injeksi HTML.
- Pengingat jadwal di luar jendela 24 jam WhatsApp wajib memakai **template message kategori utility**, ditegakkan terhadap **kuota bulanan per tenant**, dan dipantau statusnya lewat **webhook bertanda tangan**.
- Simulator offline in-memory pada proyek contoh mempermudah pengujian deterministik bersama `FILES_CLOCK`, sedangkan di production digantikan oleh adapter S3/GCS, worker Nodemailer, dan klien WhatsApp Cloud API.

## Referensi resmi

- [NestJS Documentation: File Upload](https://docs.nestjs.com/techniques/file-upload)
- [Node.js Documentation: `crypto.timingSafeEqual`](https://nodejs.org/api/crypto.html#cryptotimingsafeequala-b)
- [AWS SDK for JavaScript v3: `@aws-sdk/s3-request-presigner`](https://docs.aws.amazon.com/AWSJavaScriptSDK/v3/latest/Package/-aws-sdk-s3-request-presigner/)
- [Nodemailer Documentation](https://nodemailer.com/)
- [Mailpit Documentation](https://mailpit.axllent.org/docs/)
- [Meta WhatsApp Cloud API: Template Messages](https://developers.facebook.com/docs/whatsapp/cloud-api/guides/send-message-templates)
- [RFC 9457: Problem Details for HTTP APIs](https://www.rfc-editor.org/rfc/rfc9457)

## Checkpoint capstone

Terapkan modul ini ke [Capstone SaaS Booking Multi-tenant (Milestone M2)](../../capstone-saas-booking/README.md):

- [ ] Endpoint upload dokumen/logo tenant memvalidasi ukuran, MIME allowlist, dan magic bytes sebelum menulis ke object storage dengan key berawalan `t/{tenantId}/`.
- [ ] Alur ekspor data pelanggan (UU PDP) menghasilkan file JSON di SeaweedFS/GCS dan menerbitkan signed URL berumur tepat 24 jam.
- [ ] Pengiriman email konfirmasi dan tautan ekspor berjalan lewat worker asinkron ke Mailpit saat development dan SMTP production saat deploy, dengan template HTML yang ter-escape.
- [ ] Dispatcher WhatsApp hanya mengizinkan template kategori utility (`booking_confirmed`, `booking_reminder_h1`, `booking_reminder_2h`), mencatat pemakaian kuota per tenant, dan memverifikasi signature webhook status pesan.

---

← [33 · HTTP client, integrasi pihak ketiga & resilience](../33-http-client-integrasi-pihak-ketiga-dan-resilience/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) · [35 · Arsitektur aplikasi: Layered, Clean, Hexagonal & Vertical Slice](../../bagian-4-arsitektur/35-arsitektur-aplikasi/README.md) →
