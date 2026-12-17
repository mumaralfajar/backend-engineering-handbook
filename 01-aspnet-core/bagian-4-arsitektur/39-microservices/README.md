# Modul 39 — Microservices di ASP.NET Core

<!-- Prasyarat & target belajar -->
> **Prasyarat:** [Modul 38 — CQRS & Event Sourcing](../38-cqrs-dan-event-sourcing/README.md) · **Target:** Mengekstrak modul menjadi [Microservices](../../../05-lampiran/glosarium.md#microservices) dengan gRPC, [API Gateway](../../../05-lampiran/glosarium.md#api-gateway) YARP, [Service Discovery](../../../05-lampiran/glosarium.md#service-discovery) Aspire, serta menangani transaksi terdistribusi dengan [Saga](../../../05-lampiran/glosarium.md#saga) dan [Outbox Pattern](../../../05-lampiran/glosarium.md#outbox-pattern).

---

## Dekomposisi Bertahap: Ekstraksi Service `Inventory`

Pada sistem Mini ERP PT Karya Logam, modul `Inventory` adalah kandidat pertama untuk diekstrak dari Modular Monolith menjadi service terpisah (Minimal APIs + gRPC) di belakang YARP (*Yet Another Reverse Proxy*), sementara modul lain (`Purchasing`, `Sales`, `Production`) tetap berada di monolith.

```mermaid
flowchart LR
    CLIENT["Client / Staf Sales"] --> YARP["YARP API Gateway"]
    YARP -- "/api/v1/sales/**" --> MONO["MiniErp Monolith"]
    YARP -- "/api/v1/inventory/**" --> INV["Inventory Service (Minimal API + gRPC)"]
    MONO -- "gRPC ReserveStock (.proto)" --> INV
    MONO -- "Outbox + Eventual Consistency" --> INV
```

---

## gRPC, YARP, Aspire Service Discovery, & Saga

1. **gRPC (`Grpc.AspNetCore`, Protobuf):** Komunikasi internal antara Monolith (`Sales`) dan `Inventory` memakai kontrak `.proto` yang diuji di kedua sisi dengan contract test agar skema pesan selalu sinkron.
2. **YARP & .NET Aspire:** YARP menjadi reverse proxy/API gateway terintegrasi di .NET, sedangkan .NET Aspire menyatukan orkestrasi lokal (`AppHost`), health check, dan [Service Discovery](../../../05-lampiran/glosarium.md#service-discovery) (`http+https://inventory-service`) tanpa hardcode port.
3. **[Saga](../../../05-lampiran/glosarium.md#saga) & [Eventual Consistency](../../../05-lampiran/glosarium.md#eventual-consistency):**
   - Jika service `Inventory` sedang mati saat Sales Order dikonfirmasi, SO masuk ke status `PendingReservation` dan disimpan di outbox. Begitu `Inventory` hidup kembali, outbox di-flush dengan [Idempotency Key](../../../05-lampiran/glosarium.md#idempotency-key) sehingga tidak terjadi reservasi ganda.
   - Jika reservasi di `Inventory` berhasil tetapi langkah finalisasi SO gagal, Saga menjalankan kompensasi `ReleaseReservation` sehingga SO berstatus `ReservationFailed`.

> [!IMPORTANT]
> **Di production:** Jangan melakukan pemanggilan sinkron berantai tanpa timeout dan outbox. Selalu simpan intensi Saga beserta `Idempotency-Key` di database lokal sebelum mengirim pesan ke service lain.

> [!WARNING]
> **Jebakan:** Menggunakan protokol HTTP/gRPC tanpa contract test pada file `.proto` membuat perubahan field di `Inventory` diam-diam merusak deserialisasi di monolith saat deploy terpisah.

---

## Contoh Kode & Uji Lokal

Proyek [kode/ErpMicro.slnx](kode/ErpMicro.slnx) mengimplementasikan:
- [ErpMicroServices.cs](kode/src/Belajar.MicroApi/ErpMicroServices.cs): `SalesReservationSagaService` (status `PendingReservation` saat `Inventory` offline + replay idempoten saat online, kompensasi `ReleaseReservation` -> `ReservationFailed` saat konfirmasi gagal) dan `YarpRoutePolicy`.
- [Program.cs](kode/src/Belajar.MicroApi/Program.cs): Endpoint `/api/v1/micro/inventory/toggle`, `/api/v1/micro/sales-orders/confirm`, `/api/v1/micro/outbox/flush`, dan `/api/v1/micro/yarp/resolve`.
- [MicroIntegrationTests.cs](kode/tests/Belajar.MicroApi.Tests/MicroIntegrationTests.cs): Uji skenario offline-then-flush (tepat 1x reservasi), kompensasi Saga, dan YARP routing.

Jalankan pengujian modul ini di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

---

## Hubungan ke Capstone Mini ERP Manufaktur

Pada [Capstone Mini ERP Manufaktur](../../capstone-erp-manufaktur/README.md), pola di modul ini mewujudkan `M3-F04` dan `M3-F05`: ekstraksi `Inventory` di belakang YARP, komunikasi gRPC, Saga konfirmasi SO dengan kompensasi, dan outbox ketika `Inventory` mati.

---

## Latihan Mandiri

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/`, lalu jalankan dengan `dotnet run .\<NamaFile>.cs`:

1. **Latihan 1 — Sales Order Reservation Saga:** Implementasikan Saga konfirmasi SO dengan kompensasi `ReleaseReservation` -> `ReservationFailed` bila langkah lanjutan gagal. (Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md))
2. **Latihan 2 — Offline Inventory Outbox:** Simpan permintaan reservasi ke outbox saat `Inventory` mati (`PendingReservation`), lalu flush secara idempoten saat service kembali online. (Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md))
3. **Latihan 3 — YARP Gateway Router:** Petakan prefix route `/api/v1/inventory/**` dan `/api/v1/sales/**` ke cluster tujuan masing-masing. (Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md))
4. **Latihan 4 — gRPC Proto Contract Check:** Validasi kompatibilitas field kontrak `.proto` (`sku`, `qty`, `idempotency_key`) antara monolith dan `inventory-service`. (Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md))

---

## Checkpoint Capstone

- [x] Dekomposisi service `Inventory`, YARP, gRPC contract, dan Saga kompensasi siap diterapkan pada [Capstone Mini ERP Manufaktur M3](../../capstone-erp-manufaktur/README.md).

---

← [38 · CQRS & Event Sourcing](../38-cqrs-dan-event-sourcing/README.md) · [Bagian IV](../README.md) · [Silabus](../../../SILABUS.md) · [40 · GraphQL & Real-time](../40-graphql-dan-real-time/README.md) →
