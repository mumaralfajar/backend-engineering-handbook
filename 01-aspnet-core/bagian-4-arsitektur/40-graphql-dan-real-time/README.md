# Modul 40 — GraphQL & Real-time di ASP.NET Core

<!-- Prasyarat & target belajar -->
> **Prasyarat:** [Modul 39 — Microservices](../39-microservices/README.md) · **Target:** Membangun endpoint laporan lintas modul [GraphQL](../../../05-lampiran/glosarium.md#graphql) (Hot Chocolate + [DataLoader](../../../05-lampiran/glosarium.md#dataloader)) bebas [N+1 Query](../../../05-lampiran/glosarium.md#n-plus-1), serta notifikasi real-time dashboard gudang & PPIC via SignalR ([WebSocket](../../../05-lampiran/glosarium.md#websocket)) dan [SSE](../../../05-lampiran/glosarium.md#sse).

---

## GraphQL dengan Hot Chocolate & DataLoader Anti-N+1

Analis PT Karya Logam sering membutuhkan laporan Purchase Order lengkap dengan data `Supplier` dan daftar `Lines` dalam satu query fleksibel. Jika resolver memanggil query `Supplier` dan `Lines` per PO satu per satu, 20 PO memicu `1 + 20 + 20 = 41` query SQL!

Dengan **DataLoader** (`BatchDataLoader` di Hot Chocolate), seluruh `SupplierId` dan `PoNumber` dikumpulkan dalam satu eksekusi lalu dimuat dengan tepat **3 query tetap** (PO + batch Supplier + batch Lines), berapa pun jumlah PO-nya.

```mermaid
flowchart LR
    ANALYST["Analis / PPIC"] -- "GraphQL Query (PO + Supplier + Lines)" --> GQL["Hot Chocolate Resolver"]
    GQL -- "1. Query PO + Filter" --> DB["Database ERP"]
    GQL -- "2. BatchDataLoader Supplier" --> DB
    GQL -- "3. BatchDataLoader Lines" --> DB
    INV["Mutasi Stok"] -- "Stok < Reorder Point" --> HUB["SignalR Hub (Group: warehouse:{code})"]
```

---

## SignalR Group, Redis Backplane, & Server-Sent Events (SSE)

1. **SignalR Hub & Group:** Alert stok di bawah *reorder point* dikirim ke grup SignalR `warehouse:{code}` dengan pola [Pub/Sub](../../../05-lampiran/glosarium.md#pub-sub). Pengguna yang hanya punya akses gudang `WH01` dilarang membaca alert gudang `WH02`.
2. **Scale-out dengan Redis Backplane:** Ketika aplikasi berjalan di lebih dari 1 instance, `AddStackExchangeRedis(...)` menyinkronkan pesan grup SignalR antar-instance.
3. **Server-Sent Events (`text/event-stream`):** Alternatif ringan satu arah di ASP.NET Core 10 (`Results.ServerSentEvents` atau stream `data: ...\n\n`) untuk feed status Work Order tanpa handshake WebSocket penuh.

> [!IMPORTANT]
> **Di production:** Selalu validasi klaim gudang pengguna di `OnConnectedAsync` / endpoint langganan grup SignalR dan pasang `BatchDataLoader` untuk setiap relasi nested GraphQL agar lonjakan data tidak memicu badai query ke SQL Server.

> [!WARNING]
> **Jebakan:** Mengirim broadcast SignalR ke `Clients.All` untuk alert gudang membocorkan informasi stok antargudang/cabang ke pengguna yang tidak berhak. Selalu targetkan `Clients.Group($"warehouse:{warehouseCode}")`.

---

## Contoh Kode & Uji Lokal

Proyek [kode/ErpRealtime.slnx](kode/ErpRealtime.slnx) mengimplementasikan:
- [ErpRealtimeServices.cs](kode/src/Belajar.RealtimeApi/ErpRealtimeServices.cs): `PoGraphQlDataLoaderService` (batch load PO + supplier + lines dengan `dbQueryCount == 3` dan filter status) serta `WarehouseSignalRHubService` (group `warehouse:{code}` + otorisasi akses gudang + SSE formatter).
- [Program.cs](kode/src/Belajar.RealtimeApi/Program.cs): Endpoint `POST /api/v1/realtime/graphql/purchase-orders`, `POST /api/v1/realtime/alerts/reorder`, `GET /api/v1/realtime/alerts/warehouse/{warehouseCode}`, dan `GET /api/v1/realtime/events/sse`.
- [RealtimeIntegrationTests.cs](kode/tests/Belajar.RealtimeApi.Tests/RealtimeIntegrationTests.cs): Uji GraphQL bebas N+1 (`dbQueryCount == 3`), otorisasi grup gudang (`200` vs `403`), dan respons `text/event-stream` SSE.

Jalankan pengujian modul ini di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

---

## Hubungan ke Capstone Mini ERP Manufaktur

Pada [Capstone Mini ERP Manufaktur](../../capstone-erp-manufaktur/README.md), pola di modul ini mewujudkan `M3-F06` dan `M3-F07`: laporan GraphQL PO + supplier + lines tanpa N+1 serta alert stok real-time ke pengguna yang berwenang atas gudang terkait.

---

## Latihan Mandiri

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/`, lalu jalankan dengan `dotnet run .\<NamaFile>.cs`:

1. **Latihan 1 — PO DataLoader Batcher:** Muat daftar PO beserta supplier dan lines dalam jumlah query tetap (`<= 3`). (Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md))
2. **Latihan 2 — Warehouse Group Auth Guard:** Tolak akses grup SignalR `warehouse:WH02` jika pengguna hanya memiliki klaim gudang `WH01`. (Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md))
3. **Latihan 3 — Reorder Alert Broadcaster:** Terbitkan alert stok ke grup gudang terkait ketika `Available < ReorderPoint`. (Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md))
4. **Latihan 4 — SSE Event Formatter:** Format event status Work Order menjadi payload SSE valid (`event: wo-status\ndata: ...\n\n`). (Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md))

---

## Checkpoint Capstone

- [x] GraphQL DataLoader anti-N+1 dan SignalR/SSE alert per gudang siap diterapkan pada [Capstone Mini ERP Manufaktur M3](../../capstone-erp-manufaktur/README.md).

---

← [39 · Microservices](../39-microservices/README.md) · [Bagian IV](../README.md) · [Silabus](../../../SILABUS.md) · [41 · Performance & Scalability](../41-performance-dan-scalability/README.md) →
