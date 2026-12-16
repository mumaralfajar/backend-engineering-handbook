# ADR-002 — Modular Monolith & Ekstraksi `notification-service`

- **Status:** Diterima (Milestone M3)
- **Konteks:** Pada Milestone M1–M2, seluruh modul inti perbankan Bank Kenari berjalan dalam satu monolith Spring Boot. Pada M3, tim perlu mempertegas batas domain tanpa mengorbankan konsistensi transaksi ACID antara saldo rekening dan jurnal pembukuan.

## Keputusan

1. **Restrukturisasi ke 8 Modul Spring Modulith:**
   `customer`, `account`, `transaction` (termasuk General Ledger), `approval`, `audit`, `paymentgateway`, `batch`, serta `shared` (`M3Money`, `M3AccountNumber`, `BusinessDate`).
2. **Ekstraksi Pertama — `notification-service`:**
   Modul `notification` dipisahkan menjadi service terpisah karena hanya mengonsumsi event dari topic `corebanking.transaction.posted.v1` melalui Outbox + Debezium CDC.
3. **Menjaga `account` dan `transaction` Tetap Satu Service:**
   Pemisahan `account` dan `transaction` menjadi service terpisah berisiko tinggi (`J-19`): perubahan saldo dan pencatatan jurnal tidak lagi berada dalam satu transaksi database lokal, sehingga membutuhkan Saga dan kompensasi yang kompleks.

## Konsekuensi

- Komunikasi antarmodul di dalam monolith wajib lewat API publik modul atau Domain Event (`TransactionPosted`, `CustomerUpdated`) yang tercatat di Event Publication Registry.
- Batas modul diverifikasi otomatis oleh test (`verifyModuleBoundaries`) pada setiap build CI.
