# Modul 40 — GraphQL & Real-time di Spring Boot

<!-- Prasyarat & target belajar -->
> **Prasyarat:** [Modul 39 — Microservices](../39-microservices/README.md) · **Target:** Membangun endpoint audit [GraphQL](../../../05-lampiran/glosarium.md#graphql) bebas [N+1 Query](../../../05-lampiran/glosarium.md#n-plus-1) dengan [DataLoader](../../../05-lampiran/glosarium.md#dataloader), serta notifikasi real-time dashboard supervisor via [SSE](../../../05-lampiran/glosarium.md#sse) dan [WebSocket](../../../05-lampiran/glosarium.md#websocket) STOMP.

---

## Kapan Memakai GraphQL, SSE, atau WebSocket?

Di Bank Kenari, kebutuhan pembacaan dan pembaruan data sangat beragam:
1. **Audit & Eksplorasi Relasi ([GraphQL](../../../05-lampiran/glosarium.md#graphql)):** Auditor atau supervisor ingin mengambil data `account(accountNumber)` beserta `customer` dan `entries(first, after)` dalam satu request fleksibel.
2. **Pembaruan Dashboard Satu Arah ([SSE](../../../05-lampiran/glosarium.md#sse)):** Dashboard antrean approval supervisor hanya perlu menerima dorongan event dari server (`SseEmitter`) melalui HTTP standar.
3. **Komunikasi Dua Arah / Topik Cabang ([WebSocket](../../../05-lampiran/glosarium.md#websocket) STOMP):** Broker pesan ringan `/topic/approvals/{branch}` dengan pola [Pub/Sub](../../../05-lampiran/glosarium.md#pub-sub) untuk menyiarkan pembaruan ke seluruh layar supervisor cabang terkait.

```mermaid
flowchart LR
    AUD["Auditor / Supervisor"] -- "POST /graphql (BatchMapping)" --> GQL["GraphQL Audit Resolver"]
    GQL -- "1 query batch customer" --> DB["Account & Customer Store"]
    SPV["Dashboard Supervisor"] -- "GET /approvals/stream (SSE)" --> HUB["SupervisorStreamService"]
    TX["Approval Event"] --> HUB
```

---

## Mencegah N+1 Query dengan `@BatchMapping` & Cursor Pagination

Jika query GraphQL meminta 10 rekening beserta pemiliknya (`customer`), resolver `@SchemaMapping` biasa akan memicu 1 query daftar rekening + 10 query nasabah terpisah (masalah [N+1 Query](../../../05-lampiran/glosarium.md#n-plus-1)). Di Spring for GraphQL, `@BatchMapping` (didukung [DataLoader](../../../05-lampiran/glosarium.md#dataloader)) mengumpulkan seluruh ID nasabah terlebih dahulu lalu mengambilnya dalam **1 batch query** (`WHERE id IN (...)`).

Untuk daftar mutasi `entries(first, after)`, **cursor pagination** menjaga konsistensi halaman meskipun ada transaksi baru masuk di bagian atas, berbeda dengan `OFFSET` yang rentan menggeser baris.

> [!IMPORTANT]
> **Di production:** Selalu batasi kedalaman dan kompleksitas query GraphQL (`maxQueryDepth`), wajibkan pagination pada koleksi (`first <= 50`), dan terapkan otorisasi ketat (misalnya hanya role `AUDITOR` atau `SUPERVISOR` yang boleh mengakses endpoint audit `/graphql`).

> [!WARNING]
> **Jebakan:** Menggunakan `SseEmitter` tanpa batas timeout atau tanpa membersihkan emitter yang sudah terputus (`onCompletion`, `onTimeout`, `onError`) akan membocorkan memori dan koneksi HTTP di production.

---

## Contoh Kode & Uji Lokal

Proyek [kode/bank-realtime](kode/bank-realtime/src/main/java/com/example/belajar/realtime/AuditGraphQlService.java) mengimplementasikan:
- [AuditGraphQlService.java](kode/bank-realtime/src/main/java/com/example/belajar/realtime/AuditGraphQlService.java): Query audit dengan cursor pagination (`first`, `after`) dan batch customer loader yang menghitung jumlah query (`dbQueryCount <= 2` untuk banyak rekening).
- [SupervisorStreamService.java](kode/bank-realtime/src/main/java/com/example/belajar/realtime/SupervisorStreamService.java): Hub `SseEmitter` sekaligus pencatat broadcast topik `/topic/approvals/{branch}`.
- [RealtimeController.java](kode/bank-realtime/src/main/java/com/example/belajar/realtime/RealtimeController.java): Endpoint `/api/v1/realtime/graphql` (validasi role `AUDITOR`/`SUPERVISOR`), `/api/v1/realtime/approvals/stream`, dan `/api/v1/realtime/approvals/publish`.

Jalankan pengujian modul ini di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

---

## Hubungan ke Capstone Bank Kenari

Pada [Capstone Core Banking](../../capstone-core-banking/README.md), pola di modul ini dipakai pada endpoint audit `/graphql` khusus role `AUDITOR`/`SUPERVISOR` dengan cursor pagination dan `@BatchMapping`, serta stream SSE/STOMP antrean approval untuk dashboard supervisor.

---

## Latihan Mandiri

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/`, lalu jalankan dengan Java single-file launcher (`java -ea <NamaFile>.java`):

1. **Latihan 1 — GraphQL Batch Loader:** Implementasikan batch loader untuk 10 rekening yang memastikan total pemanggilan data store maksimal 2 kali (`1` rekening + `1` batch customer). (Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md))
2. **Latihan 2 — Cursor Pagination Encoder:** Buat fungsi encode/decode cursor Base64 untuk pagination `entries(first, after)` yang stabil. (Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md))
3. **Latihan 3 — SSE Approval Hub:** Simulasikan registrasi `SseEmitter`/subscriber per cabang, pengiriman event, dan pembersihan subscriber yang putus. (Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md))
4. **Latihan 4 — STOMP Topic ACL Guard:** Validasi langganan topik `/topic/approvals/{branch}` agar supervisor cabang `901` tidak bisa mengintip antrean cabang `902`. (Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md))

---

## Checkpoint Capstone

- [x] Endpoint GraphQL audit bebas N+1 dan stream real-time approval dashboard siap diterapkan pada [Capstone Mini Core Banking Milestone M3](../../capstone-core-banking/README.md).

---

← [39 · Microservices](../39-microservices/README.md) · [Bagian IV](../README.md) · [Silabus](../../../SILABUS.md) · [41 · Performance & Scalability](../41-performance-dan-scalability/README.md) →
