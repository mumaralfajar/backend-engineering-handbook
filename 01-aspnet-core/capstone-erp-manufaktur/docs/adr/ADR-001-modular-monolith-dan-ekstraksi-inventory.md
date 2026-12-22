# ADR-001 — Modular Monolith & Ekstraksi `inventory-service`

- **Status:** Diterima (Milestone M3)
- **Konteks:** Pada M1–M2, seluruh modul Mini ERP PT Jati Rekaan Furnitama berjalan dalam satu Web API. Pada M3 (`M3-F01`, `M3-F04`), tim perlu menegakkan batas modul serta mengekstrak `Inventory` menjadi service terpisah.

## Keputusan

1. **Modular Monolith untuk Modul Inti:**
   `Purchasing`, `Production`, `Sales`, dan `Finance` dipisahkan secara tegas berdasarkan bounded context dan schema database (`purchasing`, `production`, `sales`, `finance`) tanpa foreign key atau SQL `JOIN` lintas schema.
2. **Ekstraksi Pertama — `inventory-service` (Minimal API + gRPC):**
   `Inventory` diekstrak ke belakang YARP dan dipanggil oleh monolith melalui gRPC (`.proto` dengan contract test) serta outbox Saga untuk konfirmasi Sales Order (`PendingReservation` saat offline -> flush idempoten saat online, kompensasi `ReleaseReservation` saat gagal).
3. **CQRS Ringan untuk Dashboard PPIC (`M3-F03`):**
   Write model tetap relasional, sementara dashboard PPIC membaca read model `PpicDashboardView` yang diperbarui dari domain event.

## Konsekuensi

- Architecture test memverifikasi nol referensi ke namespace `*.Internal` modul lain pada setiap build CI.
- Alert stok di bawah reorder point dikirim via SignalR group `warehouse:{code}` dengan otorisasi per gudang.
