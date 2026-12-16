# Modul 39 — Microservices di Spring Boot

<!-- Prasyarat & target belajar -->
> **Prasyarat:** [Modul 38 — CQRS & Event Sourcing](../38-cqrs-dan-event-sourcing/README.md) · **Target:** Memahami kapan dan bagaimana memecah modular monolith menjadi [Microservices](../../../05-lampiran/glosarium.md#microservices) dengan [API Gateway](../../../05-lampiran/glosarium.md#api-gateway), [Service Discovery](../../../05-lampiran/glosarium.md#service-discovery), [Saga](../../../05-lampiran/glosarium.md#saga), dan [Outbox Pattern](../../../05-lampiran/glosarium.md#outbox-pattern).

---

## Mengapa Tidak Langsung Memulai dengan Microservices?

Memecah `account` dan `transaction` terlalu dini menjadi dua service terpisah menimbulkan risiko besar (`J-19`): saldo rekening dan jurnal pembukuan yang sebelumnya di-commit dalam satu transaksi ACID lokal kini terpisah oleh jaringan. Jika debit saldo berhasil tetapi pencatatan jurnal gagal di service lain, neraca bank menjadi tidak seimbang.

Di Bank Kenari, dekomposisi dilakukan bertahap dari Modular Monolith:
1. **Kandidat ekstraksi pertama (`notification-service`):** Keterkaitannya paling longgar—hanya menjadi konsumen event transaksi dari Kafka/Outbox CDC.
2. **Pintu masuk tunggal ([API Gateway](../../../05-lampiran/glosarium.md#api-gateway)):** Spring Cloud Gateway meneruskan `/api/v1/notifications/**` ke `notification-service` dan `/api/v1/transfers/**` ke `corebanking-app`, sekaligus menyuntikkan `X-Trace-Id` untuk distributed tracing.

```mermaid
flowchart LR
    CLIENT["Client / Teller"] --> GW["Spring Cloud Gateway"]
    GW -- "/api/v1/transfers/**" --> CORE["corebanking-app (Account + Transaction)"]
    GW -- "/api/v1/notifications/**" --> NOTIF["notification-service"]
    CORE -- "Outbox + Debezium CDC" --> KAFKA["Kafka"]
    KAFKA --> NOTIF
    CORE -- "Saga + Circuit Breaker" --> BIFAST["BI-FAST Simulator"]
```

---

## Service Discovery, Config, gRPC, dan Saga

- **[Service Discovery](../../../05-lampiran/glosarium.md#service-discovery) & Config:** Di Kubernetes, DNS internal Service (`http://notification-service:8080`) dan ConfigMap/Secret menggantikan Eureka dan Spring Cloud Config Server agar arsitektur lebih ramping.
- **Spring gRPC vs REST:** Komunikasi sinkron internal berlatensi rendah (misalnya `payment-gateway` ke `transaction`) dapat memakai gRPC berbasis Protobuf, sementara API publik tetap memakai REST JSON.
- **[Saga](../../../05-lampiran/glosarium.md#saga) (Orchestration vs Choreography):** Pada transfer antarbank BI-FAST, orchestrator menjalankan langkah `RESERVE_BALANCE -> SEND_BIFAST -> CONFIRM_POSTING`. Jika pengiriman BI-FAST gagal definitif, orchestrator menjalankan kompensasi `RELEASE_HOLD` agar saldo nasabah kembali utuh.

> [!IMPORTANT]
> **Di production:** Selalu gunakan [Outbox Pattern](../../../05-lampiran/glosarium.md#outbox-pattern) (Debezium CDC atau polling) dan [Idempotency Key](../../../05-lampiran/glosarium.md#idempotency-key) pada setiap langkah Saga. Jangan melakukan *dual write* (simpan DB lalu panggil Kafka langsung) karena crash di antara keduanya menyebabkan kehilangan event permanen (`J-12`).

> [!WARNING]
> **Jebakan:** Menganggap timeout jaringan ke BI-FAST sebagai kegagalan (`FAILED`) lalu langsung mengembalikan dana nasabah dapat "menciptakan uang" jika transaksi ternyata sukses di bank tujuan (`BR-35`, `J-14`). Gunakan status `UNKNOWN` + rekonsiliasi inquiry, serta lindungi jalur keluar dengan [Circuit Breaker](../../../05-lampiran/glosarium.md#circuit-breaker).

---

## Contoh Kode & Uji Lokal

Proyek [kode/bank-micro](kode/bank-micro/src/main/java/com/example/belajar/micro/BiFastTransferSagaService.java) mendemonstrasikan:
- [BiFastTransferSagaService.java](kode/bank-micro/src/main/java/com/example/belajar/micro/BiFastTransferSagaService.java): Saga orchestration transfer BI-FAST dengan kompensasi otomatis saat gagal, pembuatan event `outbox`, dan propagasi `traceId`.
- [GatewayRoutePolicy.java](kode/bank-micro/src/main/java/com/example/belajar/micro/GatewayRoutePolicy.java): Simulasi routing Spring Cloud Gateway beserta injeksi `X-Trace-Id`.
- [MicroController.java](kode/bank-micro/src/main/java/com/example/belajar/micro/MicroController.java): Endpoint `/api/v1/micro/saga/bifast`, `/api/v1/micro/outbox`, dan `/api/v1/micro/gateway/resolve`.

Jalankan pengujian modul ini di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

---

## Hubungan ke Capstone Bank Kenari

Pada [Capstone Core Banking](../../capstone-core-banking/README.md), pola di modul ini menjadi dasar ekstraksi `notification-service`, penggantian polling outbox dengan simulasi Debezium CDC, serta dokumentasi ADR risiko pemisahan `account` dan `transaction`.

---

## Latihan Mandiri

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/`, lalu jalankan dengan Java single-file launcher (`java -ea <NamaFile>.java`):

1. **Latihan 1 — Saga Orchestrator dengan Kompensasi:** Implementasikan langkah `RESERVE_BALANCE -> SEND_BIFAST -> CONFIRM_POSTING` yang memicu `RELEASE_HOLD` bila `SEND_BIFAST` gagal. (Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md))
2. **Latihan 2 — Outbox CDC Router:** Simulasikan jeda (*pause*) pada Debezium CDC sehingga event tetap aman di tabel outbox lalu terkirim lengkap saat CDC aktif kembali. (Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md))
3. **Latihan 3 — Gateway Path Router & Trace ID:** Rancang router path yang memetakan prefix URL ke service tujuan dan menambahkan `X-Trace-Id` jika belum ada. (Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md))
4. **Latihan 4 — Guard Dekomposisi Service:** Buat validator arsitektur yang menolak pemisahan `account` dan `transaction` jika belum ada mekanisme kompensasi saga. (Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md))

---

## Checkpoint Capstone

- [x] Pemahaman dekomposisi `notification-service`, Outbox CDC, API Gateway, dan Saga kompensasi siap diterapkan pada [Capstone Mini Core Banking Milestone M3](../../capstone-core-banking/README.md).

---

← [38 · CQRS & Event Sourcing](../38-cqrs-dan-event-sourcing/README.md) · [Bagian IV](../README.md) · [Silabus](../../../SILABUS.md) · [40 · GraphQL & Real-time](../40-graphql-dan-real-time/README.md) →
