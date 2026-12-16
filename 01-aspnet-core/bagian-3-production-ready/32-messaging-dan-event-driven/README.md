# Modul 32 · Messaging & event-driven

> **Track:** ASP.NET Core (.NET 10) · **Bagian III:** Production-ready · **Estimasi:** ±6 jam · **Prasyarat:** Modul 25 & 31 (Transaksi, background jobs)

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Merancang komunikasi asinkron berbasis [event](../../../05-lampiran/glosarium.md#event) ([domain event](../../../05-lampiran/glosarium.md#domain-event), pola [pub-sub](../../../05-lampiran/glosarium.md#pub-sub), dan [eventual consistency](../../../05-lampiran/glosarium.md#eventual-consistency)).
2. Mengintegrasikan [message broker](../../../05-lampiran/glosarium.md#message-broker) (RabbitMQ di lokal, Azure Service Bus di cloud) menggunakan MassTransit atau Wolverine.
3. Menerapkan [outbox pattern](../../../05-lampiran/glosarium.md#outbox-pattern) (`OutboxMessage`) agar event GR yang di-posting tetap terkirim menjadi jurnal otomatis (`M2-F07`) meski broker sempat mati saat transaksi berlangsung.
4. Membangun [idempotent consumer](../../../05-lampiran/glosarium.md#idempotent-consumer) menghadapi pengiriman [at-least-once](../../../05-lampiran/glosarium.md#at-least-once) dan mengarahkan pesan yang gagal diproses 5 kali ke [DLQ](../../../05-lampiran/glosarium.md#dlq) (dead-letter queue).

---

## Konsep

### 1. MassTransit / Wolverine, RabbitMQ / Azure Service Bus & Outbox Pattern

```mermaid
flowchart LR
    GR["Goods Receipt (GR) Posted"] --> DB[("SQL Server: GR + OutboxMessage")]
    DB -->|"Broker Hidup -> Dispatch Outbox"| BRK["RabbitMQ / Azure Service Bus"]
    BRK --> CON["Idempotent Consumer (ProcessedEvents)"]
    CON -->|"Sukses"| JRN["Buat Jurnal Persediaan 1x"]
    CON -->|"Gagal 5x"| DLQ["Dead-Letter Queue (DLQ)"]
```

- **MassTransit & Wolverine:** kedua framework messaging .NET ini menyediakan abstraksi transport yang sama untuk RabbitMQ (pengembangan lokal) dan Azure Service Bus (produksi Azure), lengkap dengan EF Core Outbox (`AddEntityFrameworkOutbox`) dan retry policy.
- **Tahan broker mati:** ketika Goods Receipt (GR) di-posting saat RabbitMQ/Service Bus sedang mati, `OutboxMessage` tetap tersimpan atomik bersama baris GR. Begitu broker pulih, relay mengirim ulang pesan sehingga jurnal otomatis tetap tercipta tepat satu kali.

### 2. Idempotent Consumer & Dead-Letter Queue (5x Gagal)

- **Idempotent consumer:** simpan `EventId` pada tabel `ProcessedEvents` dengan unique constraint. Pengiriman ulang at-least-once tidak akan menciptakan jurnal ganda.
- **Dead-letter queue (DLQ):** sesuai acceptance criteria M2, pesan yang gagal diproses sebanyak 5 kali berturut-turut dipindahkan ke DLQ dan dicatat sebagai error untuk investigasi.

> [!IMPORTANT]
> **Di production:** Aktifkan `AddEntityFrameworkOutbox<ErpDbContext>(o => o.UseBusOutbox())` di MassTransit, gunakan `UseMessageRetry(r => r.Exponential(5, ...))`, dan pasang alert pada jumlah pesan di error/dead-letter queue Azure Service Bus.

> [!WARNING]
> **Jebakan:** Mengirim pesan ke RabbitMQ di dalam blok `try` sebelum `SaveChangesAsync()` selesai membuat consumer membaca data GR yang belum ter-commit atau bahkan menerima event palsu jika `SaveChangesAsync()` gagal rollback.

---

## Praktik

Folder [`kode/`](kode/README.md) berisi proyek .NET 10 (`ErpMessaging.slnx`) untuk ERP **PT Jati Rekaan Furnitur (`JRF`)**:

- `ErpOutboxBrokerService`: menyimpan `OutboxMessage` saat GR di-posting (termasuk saat `BrokerOnline = false`), melakukan replay saat broker pulih, menegakkan consumer idempoten (`ProcessedEventIds`) agar hanya tercipta 1 jurnal meski pesan dikirim dua kali, serta memindahkan pesan gagal 5x ke DLQ.
- `Program.cs`: `POST /api/v1/gr/post-outbox`, `POST /api/v1/broker/status`, `POST /api/v1/outbox/dispatch`, dan `GET /api/v1/messaging/stats`.
- `MessagingIntegrationTests`: menguji skenario broker mati saat GR di-posting -> broker pulih -> jurnal tercipta tepat 1x (termasuk saat duplicate delivery), serta pesan gagal 5x masuk DLQ.

```powershell
dotnet test kode\ErpMessaging.slnx
```

---

## Konvensi & best practice production

- **Gunakan kontrak event terversi:** misalnya `GoodsReceiptPostedV1` dengan `EventId`, `CompanyCode`, `GrNumber`, dan `TotalValue`.
- **Bersihkan tabel `OutboxMessage` yang sudah terkirim** secara berkala agar indeks tetap ramping.
- **Pisahkan DLQ per jenis antrean** supaya pesan rusak mudah di-replay setelah perbaikan bug.

---

## Kesalahan umum (anti-pattern)

| Kesalahan | Dampak | Perbaikan |
|---|---|---|
| Publish event langsung tanpa outbox saat broker mati | Jurnal otomatis hilang dan stok vs GL selisih | Simpan ke `OutboxMessage` dalam transaksi DB yang sama |
| Consumer tidak mengecek `EventId` yang sudah diproses | Jurnal persediaan tercipta ganda saat redelivery | Catat `EventId` di `ProcessedEvents` secara idempoten |
| Retry tak terbatas pada poison message | Antrean macet memblokir pesan sehat di belakangnya | Batasi 5 kali retry lalu pindahkan ke DLQ |

---

## Di dunia nyata

Pada **PT Jati Rekaan Furnitur (`JRF`)**, saat Staf Gudang Jepara mencatat Goods Receipt 5 m3 papan jati, sistem menyimpan dokumen GR dan `OutboxMessage` dalam satu transaksi. Meskipun broker pesan sempat restart selama 30 detik, begitu broker kembali hidup, modul Finance otomatis membukukan jurnal persediaan tepat satu kali tanpa campur tangan manual.

---

## Latihan

1. **Latihan 1 (`solusi/latihan-1/`):** Implementasikan `OutboxDispatcher` yang hanya mengirim pesan berstatus `Pending` dan menandainya `Published` saat broker online.
2. **Latihan 2 (`solusi/latihan-2/`):** Bangun `IdempotentJournalConsumer` agar event duplikat tidak menggandakan jurnal persediaan.
3. **Latihan 3 (`solusi/latihan-3/`):** Buat `FiveRetryDeadLetter` yang memindahkan pesan ke DLQ tepat pada kegagalan ke-5.
4. **Latihan 4 (`solusi/latihan-4/`):** Implementasikan `EventEnvelopeValidator` untuk memeriksa `EventId`, `CompanyCode`, dan `OccurredAtUtc`.

---

## Ringkasan dan Referensi resmi

- **Outbox pattern + MassTransit/Wolverine** menjamin event transaksi GR tidak hilang walau broker sedang gangguan.
- **Idempotent consumer + DLQ 5x** menjaga akurasi pembukuan dan ketahanan antrean.
- Referensi resmi:
  - [MassTransit Transactional Outbox](https://masstransit.io/documentation/patterns/transactional-outbox)
  - [Wolverine Durable Outbox & Messaging](https://wolverinefx.net/guide/durability/)

---

## Checkpoint capstone

- [x] Outbox GR -> jurnal otomatis saat broker pulih (`M2-F07`), consumer idempoten, dan DLQ 5x gagal telah diterapkan pada [Capstone Mini ERP Manufaktur Milestone M2](../../capstone-erp-manufaktur/README.md).

---

← [31 · Background jobs & scheduling](../31-background-jobs-dan-scheduling/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) · [33 · HTTP client, integrasi pihak ketiga & resilience](../33-http-client-integrasi-pihak-ketiga-dan-resilience/README.md) →
