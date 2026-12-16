# Diagram Modul Spring Modulith — Bank Kenari (M3)

Berikut peta 8 modul Spring Modulith pada `corebanking-app` dan integrasinya dengan `notification-service` yang telah diekstrak:

```mermaid
flowchart LR
    GW["API Gateway"] --> TX["transaction"]
    TX --> ACC["account"]
    TX --> AUD["audit"]
    TX --> APR["approval"]
    ACC --> CUST["customer"]
    PGW["paymentgateway"] --> TX
    BATCH["batch"] --> ACC
    TX -- "Outbox + CDC" --> KAFKA["Kafka"]
    KAFKA --> NOTIF["notification-service (Eksternal)"]
```

## Aturan Batas Modul

1. Modul lain hanya boleh memanggil API publik modul (`account`, `customer`, `transaction`, dll.), bukan package `internal`.
2. Seluruh modul dapat menggunakan value object netral di `shared` (`M3Money`, `M3AccountNumber`).
3. `notification` tidak lagi berada di dalam monolith karena telah diekstrak sebagai service independen.
