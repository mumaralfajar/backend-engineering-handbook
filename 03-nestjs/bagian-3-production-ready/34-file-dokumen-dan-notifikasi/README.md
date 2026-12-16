# Modul 34 · File, dokumen & notifikasi

> **Track:** NestJS (TypeScript) · **Bagian III:** Production-ready · **Estimasi:** ±5 jam · **Prasyarat:** Modul 28 & 31 (Keamanan, background jobs)

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Memvalidasi unggahan file (ukuran maksimum, tipe MIME, dan *magic bytes*) menggunakan multer atau [Stream](../../../05-lampiran/glosarium.md#stream) agar file besar tidak memenuhi memori.
2. Menyimpan dokumen dan file ekspor ke [Object storage](../../../05-lampiran/glosarium.md#object-storage) S3-compatible (SeaweedFS lokal atau Google Cloud Storage) dengan key berawalan tenant.
3. Menerbitkan dan memverifikasi [Signed URL](../../../05-lampiran/glosarium.md#signed-url) berumur terbatas (misalnya 24 jam untuk unduhan ekspor data UU PDP) sebelum mengizinkan akses.
4. Mengirim email transaksional (Nodemailer ke Mailpit saat pengembangan) dan pesan template WhatsApp Cloud API dengan pencatatan kuota per tenant serta verifikasi [Webhook](../../../05-lampiran/glosarium.md#webhook) status pesan.

---

## Konsep

### 1. Validasi Upload, Object Storage & Signed URL 24 Jam

Jangan pernah menyimpan file unggahan pengguna di folder lokal container (`./uploads`), karena container di Cloud Run atau Kubernetes bersifat *ephemeral* dan akan hilang saat restart. Simpan ke **Object Storage** (SeaweedFS di `infra/` lokal, Cloud Storage/S3 di production) dengan struktur key terisolasi per tenant (`t/{tenantId}/exports/...`).

```mermaid
flowchart LR
    UP["Upload / Ekspor Data"] --> VAL{"Cek Ukuran + MIME + Magic Bytes"}
    VAL -->|"Tidak valid"| E400["400 Bad Request (RFC 9457)"]
    VAL -->|"Valid"| S3[("SeaweedFS / GCS (t/{tenantId}/...)")]
    S3 --> URL["Terbitkan Signed URL (exp: +24 jam)"]
    URL --> DL{"Verifikasi HMAC + Expiry"}
    DL -->|"Sah & belum kedaluwarsa"| OK["200 Kirim File Ekspor"]
    DL -->|"Kedaluwarsa / dipalsukan"| E403["403 Forbidden"]
```

### 2. Email (Mailpit) & WhatsApp Template Message

- **Email (Nodemailer + Mailpit):** di pengembangan lokal, arahkan transport SMTP Nodemailer ke `mailpit:1025` agar semua email konfirmasi, undangan staf, dan tautan ekspor data dapat diinspeksi lewat UI web Mailpit tanpa mengirim email sungguhan.
- **WhatsApp Cloud API:** pengingat booking (H-1 dan 2 jam sebelum jadwal) dikirim di luar jendela layanan pelanggan 24 jam, sehingga wajib memakai **template message** kategori *utility* (`booking_confirmed`, `booking_reminder_h1`, `booking_reminder_2h`) beserta parameter nama, layanan, dan waktu lokal tenant. Setiap pengiriman mengurangi kuota bulanan plan tenant.

> [!IMPORTANT]
> **Di production:** Gunakan `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner` untuk mengunggah langsung atau menerbitkan *presigned URL* ke SeaweedFS/GCS sehingga trafik unduhan file besar tidak melewati server API NestJS. Untuk upload besar, batasi ukuran di reverse proxy dan proses sebagai stream.

> [!WARNING]
> **Jebakan:** Mempercayai `file.mimetype` atau ekstensi `.png`/`.pdf` dari client saja sangat berbahaya karena mudah dipalsukan. Selalu periksa beberapa byte awal (*magic bytes*, misalnya `89 50 4E 47` untuk PNG atau `%PDF-` untuk PDF) sebelum menyimpan file, dan kembalikan [Problem Details](../../../05-lampiran/glosarium.md#problem-details) (`400`) bila tidak cocok.

---

## Praktik

Folder [`kode/`](kode/README.md) berisi proyek NestJS 12 (`antrerapi-files-notif`) yang mengimplementasikan alur penyimpanan objek, signed URL 24 jam, serta simulator notifikasi email & WhatsApp:

- `StorageService`: memvalidasi MIME, ukuran, dan *magic bytes* (PNG/PDF/JSON), menyimpan objek berawalan `t/{tenantId}/`, menerbitkan dan memverifikasi HMAC signed URL 24 jam dengan `FILES_CLOCK` yang dapat di-override.
- `NotificationService`: simulator outbox email (ala Mailpit) dan pengiriman template WhatsApp (`booking_confirmed`, `booking_reminder_h1`, `booking_reminder_2h`) dengan pengecekan kuota pesan per tenant.
- `FilesNotifController`: `POST /v1/files/upload`, `POST /v1/exports/customer/:id`, `GET /v1/storage/download`, `POST /v1/notifications/send`, dan `GET /v1/notifications/outbox`.

```powershell
cd kode\antrerapi-files-notif
pnpm install
pnpm run build
pnpm run typecheck
pnpm test
```

---

## Konvensi & best practice production

- **Sanitasi nama file & key deterministik:** jangan gunakan nama file mentah dari user sebagai path object storage (*path traversal*); pakai UUID atau key terstruktur `t/{tenantId}/{category}/{uuid}.{ext}`.
- **Signed URL berumur pendek:** gunakan masa berlaku 15 menit untuk lampiran sensitif dan maksimal 24 jam untuk tautan unduh arsip ekspor data UU PDP.
- **Pisahkan pengiriman notifikasi ke worker:** controller cukup mengantrekan permintaan notifikasi ke BullMQ/outbox agar latensi HTTP tetap rendah.

---

## Kesalahan umum (anti-pattern)

| Kesalahan | Dampak | Perbaikan |
|---|---|---|
| Hanya mengecek ekstensi `.pdf`/`.png` tanpa *magic bytes* | File skrip berbahaya lolos sebagai gambar/dokumen | Periksa header *magic bytes* buffer sebelum simpan |
| Menyimpan file upload di disk lokal container | File hilang saat instance Cloud Run/Pod di-scale atau restart | Simpan ke Object Storage S3-compatible (SeaweedFS/GCS) |
| Mengirim teks bebas WhatsApp di luar jendela 24 jam | Pesan ditolak Meta/WhatsApp API | Gunakan template message kategori *utility* yang disetujui |

---

## Di dunia nyata

Pada **AntreRapi (PT Antre Rapi Nusantara)**, saat pelanggan meminta ekspor data pribadinya sesuai UU PDP, worker menghasilkan file JSON ke SeaweedFS dan mengirim email lewat Mailpit berisi tautan bertanda tangan yang aktif tepat 24 jam. Sementara itu, pengingat jadwal potong rambut dikirim menggunakan template WhatsApp `booking_reminder_h1` dan `booking_reminder_2h` sesuai zona waktu lokal cabang.

---

## Latihan

1. **Latihan 1 (`solusi/latihan-1/`):** Implementasikan validator `validateUploadMagicBytes` untuk memeriksa batas ukuran, MIME, dan *magic bytes* PNG/PDF.
2. **Latihan 2 (`solusi/latihan-2/`):** Bangun `SignedUrlSigner` yang membuat tautan bertanda tangan HMAC dengan masa berlaku 24 jam dan menolaknya setelah kedaluwarsa.
3. **Latihan 3 (`solusi/latihan-3/`):** Rancang renderer `renderBookingEmail` yang menghasilkan subjek, isi HTML, dan versi teks polos bebas XSS (*HTML-escaped*).
4. **Latihan 4 (`solusi/latihan-4/`):** Implementasikan `WhatsAppTemplateDispatcher` yang memvalidasi nama template resmi dan menegakkan batas kuota pesan per tenant.

---

## Ringkasan dan Referensi resmi

- **Validasi *magic bytes* + object storage + signed URL** menjaga keamanan dan skalabilitas penyimpanan dokumen.
- **Mailpit + WhatsApp template message** memisahkan mekanisme notifikasi lokal dan production secara bersih.
- Referensi resmi:
  - [NestJS Docs: File Upload](https://docs.nestjs.com/techniques/file-upload)
  - [Nodemailer Documentation](https://nodemailer.com/)
  - [WhatsApp Cloud API: Template Messages](https://developers.facebook.com/docs/whatsapp/cloud-api/guides/send-message-templates)

---

## Checkpoint capstone

- [x] Validasi upload, object storage key per tenant, signed URL 24 jam untuk ekspor data, email simulator (Mailpit), dan template WhatsApp telah diimplementasikan pada [Capstone SaaS Booking Multi-tenant Milestone M2](../../capstone-saas-booking/README.md).

---

← [33 · HTTP client, integrasi pihak ketiga & resilience](../33-http-client-integrasi-pihak-ketiga-dan-resilience/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) · [35 · Arsitektur aplikasi: Layered, Clean, Hexagonal & Vertical Slice](../../bagian-4-arsitektur/35-arsitektur-aplikasi/README.md) →
