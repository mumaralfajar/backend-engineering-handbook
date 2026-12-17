# Modul 48 — Integrasi & Modernisasi Legacy di NestJS

<!-- Prasyarat & target belajar -->
> **Prasyarat:** [Modul 47 — Integrasi Layanan Indonesia](../47-integrasi-layanan-indonesia/README.md) · **Target:** Merancang migrasi bertahap dari Express/JavaScript ke NestJS/TypeScript dengan pola [Strangler Fig](../../../05-lampiran/glosarium.md#strangler-fig), membungkus kontrak lama memakai [Anti-Corruption Layer](../../../05-lampiran/glosarium.md#anti-corruption-layer), serta melindungi pemanggilan vendor tidak andal dengan timeout, retry terbatas, dan [Circuit Breaker](../../../05-lampiran/glosarium.md#circuit-breaker).

---

## Pola Strangler Fig: Migrasi Bertahap Express ke NestJS

Membuang sistem Express/JavaScript lama dan menggantinya sekaligus (big-bang rewrite) berisiko tinggi menghentikan widget pelanggan yang sudah berjalan di production. Dengan **Strangler Fig**, endpoint `/api/legacy/*` dicegat oleh gateway atau router NestJS dan dialihkan bertahap per tenant:

1. **Feature Flag per Tenant & Global Kill Switch:** Tenant perintis di-routing ke handler NestJS baru, sedangkan tenant lain tetap ke Express lama. Bila muncul regresi, kill switch global langsung mengembalikan seluruh trafik ke legacy dalam hitungan detik.
2. **Shadow Mode & Parity Check:** Sebelum memutus trafik legacy, respons handler baru dibandingkan dengan respons Express lama di belakang layar untuk memastikan struktur JSON, format tanggal, dan kode status tetap identik.
3. **Contract Test Berkelanjutan:** Setiap endpoint legacy punya contract test yang mengunci bentuk respons lama selama masa transisi.

```mermaid
flowchart LR
    W["Widget Lama"] --> RT["Strangler Router (Flag Tenant)"]
    RT -->|flag OFF / kill switch| EXP["Express/JS Legacy"]
    RT -->|flag ON| ACL["Anti-Corruption Layer"]
    ACL --> NEST["Domain NestJS"]
    NEST --> CB["Circuit Breaker Vendor"]
    CB --> VND["Vendor Eksternal"]
```

---

## Anti-Corruption Layer (ACL) & Integrasi Vendor Tidak Andal

- **Anti-Corruption Layer (ACL):** Sistem legacy sering memakai penamaan snake_case, nominal string seperti `"Rp 85.000"`, format waktu lokal WIB `"17/08/2026 10:00"`, dan kode status numerik (`1` = terkonfirmasi, `9` = batal). ACL menerjemahkan payload tersebut menjadi domain model bersih AntreRapi (`amountIdr` integer/bigint, ISO-8601 UTC, enum status) saat masuk, dan memformat ulang saat keluar agar model domain internal tidak tercemar.
- **Menangani Vendor Tidak Andal:**
  - Tetapkan timeout eksplisit pada setiap panggilan HTTP ke sistem lama atau vendor pihak ketiga.
  - Lakukan retry terbatas dengan exponential backoff hanya untuk error transient (timeout, HTTP `502`/`503`/`504`) dan **hanya** pada operasi idempotent atau yang membawa idempotency key.
  - Gunakan **Circuit Breaker** (`CLOSED`, `OPEN`, `HALF_OPEN`) agar lonjakan error dari vendor tidak menguras worker pool dan memicu kegagalan berantai.

> [!IMPORTANT]
> **Di production:** Jangan pernah melakukan retry otomatis pada `POST` non-idempotent ke sistem legacy ketika mengalami timeout, karena request pertama mungkin sudah diproses di sistem lama dan retry akan menciptakan booking ganda.

> [!WARNING]
> **Jebakan:** Mengimpor tipe atau struktur snake_case legacy langsung ke service domain NestJS membuat perubahan skema legacy merusak seluruh aplikasi. Selalu isolasi terjemahan di dalam ACL.

---

## Contoh Kode & Uji Lokal

Proyek [kode/antrerapi-legacy](kode/antrerapi-legacy/src/legacy-acl.service.ts) memodelkan pola modernisasi legacy:
- [legacy-acl.service.ts](kode/antrerapi-legacy/src/legacy-acl.service.ts) & [legacy-bridge.controller.ts](kode/antrerapi-legacy/src/legacy-bridge.controller.ts): Penerjemah ACL dua arah (inbound legacy -> domain & outbound domain -> kontrak legacy), Strangler Router dengan feature flag per tenant, kill switch global, parity diff checker, serta client vendor dengan circuit breaker.

Jalankan pengujian modul ini di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

---

## Hubungan ke Capstone AntreRapi

Pada [Capstone SaaS Booking](../../capstone-saas-booking/README.md), modul ini mewujudkan Acceptance Criteria M5 untuk endpoint `/api/legacy/*`: membungkus prototipe Express/JavaScript dengan anti-corruption layer, mengalihkan trafik bertahap (strangler fig) dengan feature flag per tenant, dan menjaga kontrak respons lama lewat contract test.

---

## Latihan Mandiri

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/`, lalu jalankan dengan `node --test <NamaFile>.test.ts`:

1. **Latihan 1 — ACL Booking Mapper:** Konversi payload legacy (`nominal_rp: "Rp 85.000"`, `tgl_jam: "17/08/2026 10:00"`, `kode_status: 1`) ke domain model UTC & `amountIdr`. (Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md))
2. **Latihan 2 — Strangler Router:** Terapkan routing legacy vs NestJS berdasarkan feature flag tenant dan global kill switch. (Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md))
3. **Latihan 3 — Legacy Contract Parity:** Bandingkan output shadow handler baru dengan legacy untuk mendeteksi field yang hilang atau berbeda. (Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md))
4. **Latihan 4 — Flaky Vendor Breaker:** Implementasikan circuit breaker 3 state (`CLOSED`, `OPEN`, `HALF_OPEN`) dan retry selektif untuk error transient. (Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md))

---

## Checkpoint Capstone

- [x] Anti-corruption layer untuk `/api/legacy/*`, router Strangler Fig per tenant, contract parity check, dan circuit breaker vendor siap diterapkan pada [Capstone SaaS Booking M5](../../capstone-saas-booking/README.md).

---

← [47 · Integrasi layanan Indonesia](../47-integrasi-layanan-indonesia/README.md) · [Bagian VI](../README.md) · [Silabus](../../../SILABUS.md) · [49 · AI/LLM](../49-ai-llm/README.md) →
