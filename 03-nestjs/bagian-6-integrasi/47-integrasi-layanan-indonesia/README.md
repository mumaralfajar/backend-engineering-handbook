# Modul 47 — Integrasi Layanan Indonesia di NestJS

<!-- Prasyarat & target belajar -->
> **Prasyarat:** [Modul 46 — Cloud Deployment & Operasi Production](../../bagian-5-devops/46-cloud-deployment-dan-operasi-production/README.md) · **Target:** Mengintegrasikan payment gateway Midtrans dan Xendit melalui port [Adapter](../../../05-lampiran/glosarium.md#adapter), memverifikasi [Webhook](../../../05-lampiran/glosarium.md#webhook) dengan [HMAC](../../../05-lampiran/glosarium.md#hmac) serta [Idempotency](../../../05-lampiran/glosarium.md#idempotency), mengirim template message WhatsApp Cloud API, dan mengelola email transaksional.

---

## Arsitektur Payment Gateway Indonesia & State Machine

Pada SaaS AntreRapi, setiap tenant memakai akun payment gateway miliknya sendiri (bukan platform menampung dana tenant). Aplikasi memanggil provider di balik satu port `PaymentGateway` dengan tiga adapter: simulator lokal, Midtrans Snap, dan Xendit Invoice.

1. **Midtrans (Snap & Notifikasi):**
   - Checkout memakai `POST /snap/v1/transactions` yang mengembalikan token dan `redirect_url`.
   - Notifikasi HTTP membawa `order_id`, `status_code`, `gross_amount`, `transaction_status`, dan `signature_key`.
   - `signature_key` adalah hasil SHA-512 dari gabungan string `order_id + status_code + gross_amount + server_key`, memakai nilai string `gross_amount` persis seperti yang diterima (misalnya `"56000.00"`), lalu dibandingkan secara constant-time (`crypto.timingSafeEqual`).
   - Status akhir selalu dikonfirmasi ulang lewat `GET /v2/{order_id}/status` sebelum mengubah status booking atau invoice.
2. **Xendit (Invoice & Callback):**
   - Checkout memakai `POST /v2/invoices` yang mengembalikan `invoice_url`.
   - Callback memverifikasi header `x-callback-token` dengan `crypto.timingSafeEqual` terhadap token verifikasi tenant.
3. **State Machine Satu Arah:**
   - Status provider dipetakan ke status internal (`PENDING`, `PAID`, `EXPIRED`, `FAILED`, `REFUNDED`, `PARTIALLY_REFUNDED`).
   - Notifikasi yang datang tidak berurutan (misalnya `EXPIRED` tiba setelah `PAID`) wajib ditolak atau diabaikan tanpa memundurkan status.

```mermaid
flowchart LR
    T["Tenant App"] --> PG["Port PaymentGateway"]
    PG --> MID["Midtrans Snap"]
    PG --> XEN["Xendit Invoice"]
    MID -->|webhook SHA-512| WH["Webhook Verifier"]
    XEN -->|x-callback-token| WH
    WH --> SM["State Machine Satu Arah"]
    SM --> CONF["Konfirmasi Status API"]
```

---

## WhatsApp Business Platform & Email Transaksional

- **WhatsApp Cloud API:** Pengingat booking (`booking_reminder_h1`, `booking_reminder_2h`, `booking_confirmed`) dikirim memakai template message kategori utility karena dikirim di luar customer service window 24 jam.
- **Verifikasi Webhook WhatsApp:**
  - `GET /webhooks/whatsapp`: mencocokkan `hub.mode === 'subscribe'` dan `hub.verify_token`, lalu mengembalikan `hub.challenge`.
  - `POST /webhooks/whatsapp`: menghitung HMAC-SHA256 atas raw body memakai app secret dan membandingkannya dengan header `X-Hub-Signature-256` (`sha256=...`) secara constant-time.
- **Pemetaan Tenant:** Tenant Business dapat memakai `phone_number_id` sendiri (wajib untuk chatbot), sedangkan tenant Pro memakai nomor bersama platform. Status `sent`, `delivered`, `read`, dan `failed` dicatat ke log notifikasi.
- **Email Transaksional:** Pengiriman SMTP (Mailpit di lokal) memakai template HTML dan teks polos dengan idempotency key agar retry queue tidak mengirim email ganda.

> [!IMPORTANT]
> **Di production:** Simpan `rawBody` buffer sebelum parser JSON mengubah spasi atau urutan field, dan hitung signature webhook dari raw body tersebut dengan `crypto.timingSafeEqual` agar terhindar dari timing attack.

> [!WARNING]
> **Jebakan:** Jangan mem-parse `gross_amount` Midtrans menjadi angka desimal lalu memformatnya ulang sebelum menghitung SHA-512. `"56000.00"` yang diubah menjadi `"56000"` akan membuat verifikasi `signature_key` selalu gagal di production.

---

## Contoh Kode & Uji Lokal

Proyek [kode/antrerapi-indo](kode/antrerapi-indo/src/payment-gateway.service.ts) memodelkan integrasi layanan Indonesia:
- [payment-gateway.service.ts](kode/antrerapi-indo/src/payment-gateway.service.ts) & [indo-integration.controller.ts](kode/antrerapi-indo/src/indo-integration.controller.ts): Verifikator signature Midtrans SHA-512, verifikator Xendit `x-callback-token`, state machine pembayaran satu arah, verifikasi webhook serta pengiriman template WhatsApp Cloud API, dan layanan email transaksional idempotent.

Jalankan pengujian modul ini di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

---

## Hubungan ke Capstone AntreRapi

Pada [Capstone SaaS Booking](../../capstone-saas-booking/README.md), modul ini mewujudkan Acceptance Criteria M5 untuk tiga adapter `PaymentGateway` (simulator, Midtrans, Xendit) yang lolos contract test seragam, verifikasi webhook constant-time + re-query status, serta pengingat template message WhatsApp Cloud API kategori utility.

---

## Latihan Mandiri

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/`, lalu jalankan dengan `node --test <NamaFile>.test.ts`:

1. **Latihan 1 — Midtrans Signature:** Verifikasi `signature_key` SHA-512 dengan `gross_amount` string persis dan `timingSafeEqual`. (Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md))
2. **Latihan 2 — Xendit Callback Guard:** Validasi `x-callback-token` constant-time serta deduplikasi `idempotencyKey`. (Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md))
3. **Latihan 3 — Payment State Machine:** Tolak transisi mundur (`PAID -> EXPIRED`) dan izinkan transisi valid (`PENDING -> PAID -> PARTIALLY_REFUNDED`). (Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md))
4. **Latihan 4 — WhatsApp Webhook Verify:** Tangani verifikasi challenge `GET` dan HMAC-SHA256 `X-Hub-Signature-256` atas raw body `POST`. (Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md))

---

## Checkpoint Capstone

- [x] Adapter Midtrans dan Xendit, state machine pembayaran anti out-of-order, webhook WhatsApp Cloud API, dan email transaksional siap diintegrasikan pada [Capstone SaaS Booking M5](../../capstone-saas-booking/README.md).

---

## Referensi resmi

- [Midtrans Docs — HTTP Notifications & Signature](https://docs.midtrans.com/)
- [Xendit Developers — Invoices & Webhook Verification](https://developers.xendit.co/)
- [Meta WhatsApp Cloud API — Webhooks](https://developers.facebook.com/docs/whatsapp/cloud-api/webhooks)
- [RFC 2104 — HMAC: Keyed-Hashing for Message Authentication](https://datatracker.ietf.org/doc/html/rfc2104)

---

← [46 · Cloud deployment & operasi production](../../bagian-5-devops/46-cloud-deployment-dan-operasi-production/README.md) · [Bagian VI](../README.md) · [Silabus](../../../SILABUS.md) · [48 · Integrasi & modernisasi legacy](../48-integrasi-dan-modernisasi-legacy/README.md) →
