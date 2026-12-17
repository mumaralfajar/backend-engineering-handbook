<!-- status:draft -->
# Capstone · Mini Core Banking

> Track Spring Boot · Dibangun bertahap dalam 5 milestone (±90 jam) · Spesifikasi produk dan teknis · Kode capstone mulai dibangun di Fase 3

Dokumen ini adalah spesifikasi capstone track Spring Boot. Bagian **Checkpoint capstone** di setiap modul Bagian II–VII merujuk ke sini: fitur mana yang dikerjakan, aturan bisnis mana yang berlaku (kode `BR-xx`), dan acceptance criteria mana yang harus lulus.

| Milestone | Dikerjakan setelah | Estimasi | Isi |
|---|---|---|---|
| M1 | Bagian II (modul 17–25) | 15 jam | Domain inti, persistence, dan transaksi |
| M2 | Bagian III (modul 26–34) | 20 jam | Security, testing, caching, background job, messaging, integrasi pihak ketiga |
| M3 | Bagian IV (modul 35–41) | 20 jam | Refactor ke modular monolith + DDD, ekstrak service, GraphQL/real-time |
| M4 | Bagian V (modul 42–46) | 15 jam | Container, CI/CD, observability, deploy ke Kubernetes/cloud |
| M5 | Bagian VI–VII (modul 47–53) | 20 jam | Integrasi lokal, legacy, fitur AI, hardening akhir |

> [!NOTE]
> Semua nama bank, nasabah, merchant, mitra, nomor rekening, NIK, dan angka biaya di dokumen ini fiktif. Angka yang bersumber dari regulasi diberi tanda **(angka edukasi, cek ketentuan terbaru)**. Regulasi berubah, jadi cek ulang ke sumber resmi sebelum Anda memakai angka tersebut di luar konteks belajar.
>
> **UI pendamping:** Pasangan frontend untuk capstone ini adalah **FinCore Portal** (Angular 22) di [frontend-engineering-handbook](https://github.com/mumaralfajar/frontend-engineering-handbook/tree/main/03-angular/capstone-fincore-portal). Pemetaan kontrak role, DTO, dan nominal diselaraskan dalam [ADR-001 Sinkronisasi Kontrak FinCore](docs/adr/ADR-001-sinkronisasi-kontrak-fincore.md).

---

## 1. Ringkasan dan latar belakang bisnis

**PT Bank Kenari Contoh** (selanjutnya **Bank Kenari**) adalah bank umum fiktif skala kecil dengan tiga kantor cabang di Jakarta, Makassar, dan Jayapura. Kata "Contoh" sengaja dipakai di nama resminya agar jelas bahwa ini bukan bank sungguhan. Kode bank fiktifnya `990`.

Selama ini Bank Kenari memakai sistem pembukuan lama berbasis file batch yang hanya diperbarui sekali sehari. Akibatnya, saldo di mobile banking tidak real-time, transfer antarbank masih manual, dan auditor sering menemukan selisih antara saldo rekening nasabah dan buku besar. Direksi memutuskan membangun **core banking mini** sendiri dengan target:

1. Saldo nasabah selalu konsisten dan real-time, termasuk saat banyak transaksi masuk bersamaan.
2. Setiap transaksi tercatat sebagai jurnal **double-entry** yang bisa diaudit sampai ke General Ledger.
3. Proses akhir hari (EOD) otomatis: bunga, biaya, pajak, posting GL, rekonsiliasi, dan e-statement.
4. Bank bisa terhubung ke ekosistem pembayaran nasional (BI-FAST, QRIS, Open API ala SNAP BI) dan channel ATM lama yang masih memakai ISO 8583.
5. Customer service punya asisten internal berbasis AI yang menjawab pertanyaan tentang SOP produk.

**Core banking** adalah sistem inti bank yang menyimpan data nasabah, rekening, saldo, dan pembukuan transaksi. Di bank besar, sistem ini biasanya produk vendor. Developer Spring Boot lebih sering membangun layanan di sekelilingnya (payment hub, Open API, middleware channel). Capstone ini tetap membangun inti mini-nya agar Anda memahami konsep yang dipakai oleh semua layanan di sekeliling core: ledger, posting, business date, dan EOD.

> [!IMPORTANT]
> **Di production:** core banking sungguhan tunduk pada regulasi OJK dan BI (manajemen risiko TI, penempatan data, perlindungan konsumen) serta UU PDP. Capstone ini menyederhanakan banyak hal. Jangan memakainya sebagai acuan kepatuhan.

---

## 2. Tujuan belajar capstone

Setelah menyelesaikan kelima milestone, Anda diharapkan mampu:

1. **Memodelkan domain keuangan** dengan benar: rekening sebagai liabilitas bank, jurnal double-entry, chart of accounts, subledger vs General Ledger.
2. **Menjaga konsistensi saldo di bawah concurrency** dengan transaksi database, pessimistic/optimistic locking, urutan lock yang deterministik, dan retry yang aman.
3. **Menerapkan idempotency** di tiga jenis pintu masuk: REST internal (`Idempotency-Key`), Open API SNAP (`X-EXTERNAL-ID`), dan ISO 8583 (STAN/RRN, reversal).
4. **Menghitung uang dengan presisi**: `BigDecimal`, scale, `RoundingMode` yang eksplisit, dan memahami efek pembulatan per baris vs per total.
5. **Membedakan business date dan system date**, termasuk cut-off, hari libur, dan EOD yang bisa di-restart.
6. **Mengamankan data sensitif**: enkripsi NIK di level kolom, blind index untuk pencarian, masking di log, audit trail, dan maker-checker.
7. **Membangun integrasi** yang andal: signature asimetris dan simetris, webhook, timeout dengan status ambigu, circuit breaker, dan outbox + CDC (change data capture: membaca perubahan langsung dari log database).
8. **Mengevolusikan arsitektur** dari monolith ke modular monolith (Spring Modulith) lalu ke sebagian microservices tanpa menulis ulang dari nol.
9. **Mengoperasikan aplikasi**: container, CI/CD, observability (log, metric, trace), Kubernetes, dan deploy ke AWS EKS.
10. **Memakai LLM secara bertanggung jawab**: RAG dengan sitasi, guardrails, evaluasi, dan tanpa membocorkan data nasabah.

---

## 3. Ruang lingkup dan di luar ruang lingkup

### 3.1 Dalam ruang lingkup

| Area | Cakupan |
|---|---|
| Nasabah | CIF perorangan, KYC sederhana (verifikasi dokumen manual oleh CS), perubahan data dengan maker-checker |
| Produk | Produk tabungan dengan parameter bunga berjenjang, biaya admin, saldo minimum, limit harian |
| Rekening | Buka, blokir, buka blokir, tutup, hold dana; mata uang IDR saja |
| Transaksi | Setor tunai, tarik tunai, transfer intrabank, transfer antarbank via simulator BI-FAST, pembayaran QRIS MPM dinamis, reversal |
| Pembukuan | Ledger double-entry, chart of accounts sederhana, General Ledger harian, neraca saldo (trial balance) |
| Kontrol | Maker-checker, limit transaksi harian, audit trail, fraud rule berbasis velocity |
| EOD | Spring Batch: cut-off, akrual bunga harian, kapitalisasi bunga bulanan, biaya admin, pajak atas bunga, posting GL, rekonsiliasi, e-statement PDF, roll business date |
| Channel | REST API internal (teller/CS/back office), Open API ala SNAP BI untuk mitra, ISO 8583 untuk ATM (simulator), GraphQL + SSE/WebSocket untuk dashboard internal |
| Event | Kafka: transaksi, notifikasi, fraud; outbox + Debezium |
| AI | Asisten CS internal: RAG atas dokumen SOP produk fiktif (Spring AI + pgvector) |
| Operasi | Docker Compose, GitHub Actions, OpenTelemetry stack, Kubernetes lokal, AWS EKS (opsional karena berbiaya) |

### 3.2 Di luar ruang lingkup

- Produk kredit/pinjaman, deposito berjangka, giro, valuta asing, dan produk syariah.
- Nasabah badan usaha (hanya disebut sebagai pengembangan lanjutan).
- Kartu debit sungguhan, HSM fisik, dan kriptografi PIN standar industri. PIN di simulator ATM hanya diverifikasi dengan hash sederhana dan diberi label jelas.
- Koneksi ke sistem nyata (BI-FAST, switching QRIS, Dukcapil, SLIK OJK, PPATK). Semuanya disimulasikan.
- Pelaporan regulator (LBU/APOLO, laporan PPATK) dan SPT pajak.
- UI front-end yang lengkap. Interaksi memakai Swagger UI, Bruno/curl, GraphiQL, dan halaman dashboard minimal.
- High availability multi-region dan disaster recovery sungguhan (hanya disimulasikan sebagai latihan restore).

---

## 4. Aktor, role, dan hak akses

Role disimpan di Keycloak (realm `corebanking`) dan dipetakan ke authority Spring Security dengan prefiks `ROLE_`.

| Aktor | Role | Boleh | Tidak boleh |
|---|---|---|---|
| Teller | `TELLER` | Setor/tarik tunai, transfer atas permintaan nasabah di cabang, cek saldo | Menyetujui transaksinya sendiri, mengubah data nasabah |
| Customer Service | `CS` | Buat CIF, input KYC, buka rekening, ajukan perubahan data, ajukan blokir, memakai asisten CS | Menyetujui perubahan yang diajukannya sendiri, transaksi finansial |
| Supervisor cabang | `SUPERVISOR` | Checker untuk transaksi di atas limit, perubahan data sensitif, buka blokir, tutup rekening | Menjadi maker sekaligus checker untuk request yang sama |
| Back office operasi | `BACKOFFICE` | Reversal/koreksi (sebagai maker), kelola parameter produk (sebagai maker), monitoring transfer antarbank | Posting jurnal manual tanpa checker |
| Operator EOD | `EOD_OPERATOR` | Memicu, memantau, dan me-restart job EOD, melihat hasil rekonsiliasi | Mengubah saldo atau jurnal |
| Analis fraud | `FRAUD_ANALYST` | Melihat alert, menutup alert, mengajukan blokir sementara | Melihat NIK lengkap |
| Auditor | `AUDITOR` | Read-only seluruh jurnal, GL, audit log, approval | Menulis apa pun |
| Admin sistem | `SYSADMIN` | Kelola user/role di Keycloak, konfigurasi teknis | Mengakses data transaksi nasabah |
| Mitra Open API | client SNAP (`PARTNER`) | Endpoint SNAP sesuai scope mitra | Endpoint internal |
| Jaringan ATM | system (`ATM_SWITCH`) | Pesan ISO 8583 tarik tunai, cek saldo, reversal | Apa pun di luar channel ISO 8583 |
| Nasabah | tidak login ke sistem ini | Bertransaksi lewat teller, ATM, atau aplikasi mitra; menerima notifikasi dan e-statement | — |

Prinsip pemisahan tugas (segregation of duties): maker dan checker selalu orang berbeda (`BR-30`), dan `SYSADMIN` tidak punya akses ke data finansial.

---

## 5. Bounded context dan modul

**Bounded context** adalah batas di mana sebuah istilah domain punya satu arti yang konsisten. Contohnya, "rekening" di context Account berarti rekening nasabah dengan saldo, sedangkan di context General Ledger yang ada adalah "akun GL".

| Context | Tanggung jawab | Modul/service (M3+) |
|---|---|---|
| Customer | CIF, KYC, data pribadi terenkripsi, perubahan data | `customer` |
| Product | Parameter produk: bunga berjenjang, biaya, limit default | bagian dari `account` |
| Account | Rekening, status, saldo buku, saldo tersedia, hold, limit harian | `account` |
| Transaction (Posting) | Validasi transaksi, idempotency, posting jurnal ke subledger rekening dan akun GL, reversal | `transaction` |
| General Ledger | Chart of accounts, saldo GL harian, trial balance | bagian dari `transaction` (M3), kandidat service terpisah |
| Approval | Maker-checker generik untuk transaksi dan perubahan data | `approval` (modul bersama di monolith; audit trail di modul `audit`) |
| Payment Gateway | Open API SNAP, QRIS, BI-FAST outbound/inbound | `payment-gateway` |
| Channel ATM | Adapter ISO 8583 (jPOS) menuju Transaction | adapter di `payment-gateway` atau aplikasi terpisah |
| Risk | Fraud rule velocity, alert | consumer Kafka di `notification` (M3), kandidat service terpisah |
| Notification | Email/SMS/push simulasi, SSE ke dashboard | `notification` |
| Batch (EOD) | Business date, kalender, job EOD, e-statement | `batch` |
| CS Assistant | RAG atas SOP | modul `assistant` |

```mermaid
flowchart LR
    CUS["Customer · (CIF, KYC)"]
    ACC["Account · (rekening, saldo, limit)"]
    TRX["Transaction · (posting, ledger)"]
    GL["General Ledger"]
    APR["Approval · (maker-checker)"]
    PGW["Payment Gateway · (SNAP, QRIS, BI-FAST)"]
    ATM["Channel ATM · (ISO 8583)"]
    RSK["Risk · (fraud velocity)"]
    NTF["Notification"]
    EOD["Batch EOD"]
    EXT["Simulator eksternal · (BI-FAST, switching QRIS, ATM)"]
    AST["CS Assistant · (RAG SOP, separate ways)"]

    CUS -->|"customer-supplier: status KYC"| ACC
    ACC -->|"shared kernel: Money, AccountNumber"| TRX
    TRX -->|"posting jurnal"| GL
    APR -.->|"open host: approval API"| TRX
    APR -.->|"open host: approval API"| CUS
    PGW -->|"conformist ke kontrak Transaction"| TRX
    ATM -->|"ACL: ISO 8583 ke command"| TRX
    PGW -->|"ACL"| EXT
    TRX -->|"event: TransactionPosted"| RSK
    TRX -->|"event: TransactionPosted"| NTF
    EOD -->|"command: akrual, biaya, posting"| TRX
```

Catatan pola integrasi: Channel ATM dan Payment Gateway memakai **anti-corruption layer** (ACL) agar format eksternal (ISO 8583, SNAP, payload QRIS) tidak bocor ke model domain. Risk dan Notification hanya bereaksi terhadap event, tidak pernah memanggil Transaction secara sinkron. CS Assistant sengaja tanpa relasi (**separate ways**, tidak berintegrasi dengan context lain) karena hanya membaca dokumen SOP, bukan data nasabah. Product tidak digambar karena menjadi bagian dari modul `account`.

---

## 6. Glosarium domain

Istilah umum yang juga dipakai di track lain ada di [glosarium lampiran](../../05-lampiran/glosarium.md). Tabel ini khusus capstone. Nama di kode mengikuti PANDUAN 5.2: identifier bahasa Inggris, istilah resmi Indonesia tetap (`nik`, `npwp`, `Qris`).

| Istilah bisnis | Nama di kode | Definisi |
|---|---|---|
| Nasabah / CIF | `Customer`, `cifNumber` | Customer Information File: identitas tunggal nasabah di bank. Satu CIF bisa punya banyak rekening. |
| NIK | `nik` | Nomor Induk Kependudukan 16 digit. Disimpan terenkripsi. |
| NPWP | `npwp` | Nomor Pokok Wajib Pajak. Opsional di capstone. |
| Status KYC | `KycStatus` (`PENDING`, `VERIFIED`, `REJECTED`) | Hasil verifikasi identitas (Know Your Customer). |
| Produk | `Product`, `productCode` | Template rekening: bunga, biaya, limit. |
| Rekening | `Account`, `accountNumber` | Rekening tabungan nasabah. Dari sudut pandang bank, saldonya adalah liabilitas. |
| Saldo buku | `ledgerBalance` | Saldo hasil semua posting yang sudah terjadi. |
| Saldo tersedia | `availableBalance` | Saldo buku dikurangi hold dan saldo minimum; yang boleh dipakai bertransaksi. |
| Dana ditahan (hold) | `Hold` | Pemblokiran sebagian saldo, misalnya selama transfer antarbank menunggu status. |
| Transaksi | `Transaction` | Satu kejadian bisnis (setor, transfer, dsb.) yang menghasilkan satu atau lebih jurnal (mis. transfer antarbank: jurnal kirim lalu jurnal settlement atau pengembalian). |
| Jurnal | `JournalEntry` | Kumpulan baris debit-kredit yang seimbang untuk satu transaksi. |
| Baris jurnal | `JournalLine` | Satu sisi debit atau kredit ke satu akun GL, opsional terkait satu rekening. |
| Debit/Kredit | `EntrySide.DEBIT`, `EntrySide.CREDIT` | Sisi pembukuan. Bukan "tambah/kurang"; efeknya bergantung pada jenis akun. |
| Mutasi rekening | `AccountEntry` (view atas `JournalLine`) | Riwayat perubahan saldo satu rekening. |
| Bagan akun (chart of accounts) | `GlAccount`, `glCode` | Daftar akun buku besar beserta jenisnya. |
| Buku besar (General Ledger) | `GlDailyBalance` | Saldo per akun GL per business date. |
| Subledger | `Account` + `JournalLine.accountId` | Rincian per rekening yang totalnya harus sama dengan akun GL kontrolnya. |
| Neraca saldo | `TrialBalance` | Daftar saldo semua akun GL; total debit = total kredit. |
| Business date (tanggal bisnis) | `BusinessDate` | Tanggal pembukuan resmi bank; maju hanya setelah EOD sukses. |
| Tanggal efektif | `valueDate` | Tanggal sejak kapan transaksi berpengaruh pada perhitungan bunga. |
| Waktu sistem | `postedAt` (`Instant`, UTC) | Jam dinding saat transaksi benar-benar diproses. |
| Batas waktu (cut-off) | `CutOffPolicy` | Jam setelah itu transaksi dibukukan ke business date berikutnya. |
| Proses akhir hari | `EndOfDayJob` (EOD) | Rangkaian job batch penutupan hari. |
| Akrual bunga | `InterestAccrual` | Bunga yang sudah menjadi hak nasabah per hari tetapi belum dibayarkan. |
| Kapitalisasi bunga | `InterestCapitalization` | Pemindahan akumulasi akrual ke saldo rekening, bulanan. |
| Biaya administrasi | `MonthlyAdminFee` | Biaya bulanan per rekening sesuai produk. |
| Pajak atas bunga | `InterestTax` | PPh final yang dipotong bank dari bunga simpanan. |
| Maker / checker | `ApprovalRequest.makerId`, `checkerId` | Pengaju dan penyetuju dalam kontrol ganda (dual control). |
| Limit harian | `DailyLimit`, `DailyUsage` | Batas akumulasi nominal per jenis transaksi per business date. |
| Pembalikan | `Reversal` | Jurnal baru yang membalik jurnal lama. Jurnal lama tidak pernah dihapus. |
| Nomor referensi | `referenceNumber` | Nomor unik transaksi yang dicetak di bukti dan mutasi. |
| Kunci idempotency | `IdempotencyKey` | Penanda unik request agar pengulangan tidak diproses dua kali. |
| Rekonsiliasi | `Reconciliation` | Pencocokan dua sumber data (subledger vs GL, bank vs simulator). |
| Rekening koran / e-statement | `Statement` | Laporan mutasi bulanan dalam PDF. |
| Rekening penampungan | `SuspenseAccount` (akun GL) | Akun sementara untuk dana yang statusnya belum final. |
| Rekening dormant | `AccountStatus.DORMANT` | Rekening tanpa transaksi inisiatif nasabah dalam periode tertentu. |
| Mitra | `Partner`, `partnerId` | Pihak ketiga pengguna Open API. |
| NMID | `nmid` | National Merchant ID QRIS. |
| Bank tujuan | `BankCode`, `beneficiaryBankCode` | Kode bank peserta (fiktif di simulator). |
| STAN / RRN | `stan`, `rrn` | System Trace Audit Number dan Retrieval Reference Number di ISO 8583. |
| Hari libur bank | `Holiday` | Tanggal yang bukan hari kerja bank. |

---

## 7. Model domain awal

Model ini adalah titik awal M1 dan akan berevolusi. Konvensi tipe data:

- **Uang**: kolom `NUMERIC(19,2)` di PostgreSQL, `BigDecimal` dengan scale 2 di Java. Akrual bunga per rekening (subledger) memakai `NUMERIC(19,6)`; yang dibukukan ke jurnal selalu scale 2 (`BR-19`). Tidak ada `double`/`float` di mana pun (PANDUAN 5.4).
- **Rate**: `NUMERIC(9,6)` dalam bentuk desimal per tahun (`0.010000` = 1% p.a.).
- **Waktu**: `TIMESTAMPTZ` (disimpan UTC) untuk waktu sistem, `DATE` untuk business date dan value date.
- **ID**: UUID v7 untuk primary key teknis; nomor bisnis (CIF, nomor rekening, nomor referensi) disimpan terpisah dan unik.

> [!NOTE]
> **Catatan Oracle.** Capstone memakai PostgreSQL, tetapi banyak bank memakai Oracle. Pemetaan tipe yang perlu Anda kenali: `NUMERIC(19,2)` → `NUMBER(19,2)`, `TIMESTAMPTZ` → `TIMESTAMP WITH TIME ZONE`, `UUID` → `RAW(16)`, `JSONB` → `JSON`. Nomor rekening dan nomor referensi biasanya dibuat dari `SEQUENCE`, dan logika EOD di sistem lama sering ditulis sebagai PL/SQL. `SELECT ... FOR UPDATE` berlaku sama. Sebagai latihan opsional, jalankan migration Flyway terhadap Oracle Database Free (Flyway butuh modul database Oracle-nya).

Mermaid tidak mendukung presisi di nama tipe, jadi presisi ditulis di komentar atribut.

```mermaid
erDiagram
    CUSTOMER ||--o{ ACCOUNT : "memiliki"
    PRODUCT ||--o{ ACCOUNT : "mendefinisikan"
    ACCOUNT ||--o{ ACCOUNT_HOLD : "ditahan oleh"
    TRANSACTION ||--|{ JOURNAL_ENTRY : "menghasilkan"
    JOURNAL_ENTRY ||--|{ JOURNAL_LINE : "berisi"
    GL_ACCOUNT ||--o{ JOURNAL_LINE : "dibukukan ke"
    ACCOUNT ||--o{ JOURNAL_LINE : "subledger"
    ACCOUNT ||--o{ INTEREST_ACCRUAL : "akrual harian"
    GL_ACCOUNT ||--o{ GL_DAILY_BALANCE : "saldo harian"

    CUSTOMER {
        uuid id PK
        varchar cif_number UK "10 digit"
        varchar full_name
        bytea nik_encrypted "AES-256-GCM"
        varchar nik_blind_index UK "HMAC-SHA256"
        date birth_date
        varchar kyc_status "PENDING VERIFIED REJECTED"
        bigint version "optimistic lock"
    }
    PRODUCT {
        varchar product_code PK
        varchar name
        numeric min_balance "NUMERIC(19,2)"
        numeric monthly_admin_fee "NUMERIC(19,2)"
        jsonb interest_tiers "batas saldo dan rate"
    }
    ACCOUNT {
        uuid id PK
        varchar account_number UK "10 digit Luhn"
        uuid customer_id FK
        varchar product_code FK
        varchar status "ACTIVE BLOCKED DORMANT CLOSED"
        numeric ledger_balance "NUMERIC(19,2)"
        numeric hold_amount "NUMERIC(19,2)"
        numeric accrued_interest "NUMERIC(19,6)"
        bigint version
    }
    ACCOUNT_HOLD {
        uuid id PK
        uuid account_id FK
        numeric amount "NUMERIC(19,2)"
        varchar reason
        varchar status "ACTIVE RELEASED CAPTURED"
    }
    TRANSACTION {
        uuid id PK
        varchar reference_number UK
        varchar type "CASH_DEPOSIT TRANSFER_INTRA dst"
        varchar channel "TELLER SNAP ATM QRIS EOD"
        varchar status "PENDING_APPROVAL PENDING POSTED FAILED REVERSED REJECTED EXPIRED"
        numeric amount "NUMERIC(19,2)"
        date business_date
        varchar idempotency_key
        timestamptz posted_at
    }
    JOURNAL_ENTRY {
        uuid id PK
        uuid transaction_id FK
        varchar stage "POSTING SEND SETTLE RETURN REVERSAL"
        date business_date
        date value_date
        uuid reverses_entry_id "nullable"
    }
    JOURNAL_LINE {
        uuid id PK
        uuid journal_entry_id FK
        varchar gl_code FK
        uuid account_id "nullable, subledger"
        varchar side "DEBIT CREDIT"
        numeric amount "NUMERIC(19,2), selalu positif"
    }
    GL_ACCOUNT {
        varchar gl_code PK
        varchar name
        varchar type "ASSET LIABILITY EQUITY INCOME EXPENSE"
        varchar normal_side "DEBIT CREDIT"
    }
    GL_DAILY_BALANCE {
        varchar gl_code PK
        date business_date PK
        numeric debit_total "NUMERIC(19,2)"
        numeric credit_total "NUMERIC(19,2)"
        numeric closing_balance "NUMERIC(19,2)"
    }
    INTEREST_ACCRUAL {
        uuid account_id PK
        date accrual_date PK
        numeric eod_balance "NUMERIC(19,2)"
        numeric rate "NUMERIC(9,6)"
        numeric amount "NUMERIC(19,6)"
    }
```

Tabel pendukung (tidak digambar agar diagram tetap terbaca):

| Tabel | Atribut kunci | Dipakai sejak |
|---|---|---|
| `idempotency_record` | `scope`, `key` (unik bersama), `request_hash`, `response_status`, `response_body`, `expires_at` | M1 |
| `daily_usage` | `account_id`, `business_date`, `limit_type`, `used_amount NUMERIC(19,2)`, `version` | M1 |
| `business_calendar` | `calendar_date`, `is_holiday`, `description`; plus satu baris `business_date_state` (`current_business_date`, `status`) | M1 |
| `approval_request` | `id`, `type`, `payload jsonb`, `maker_id`, `checker_id`, `status`, `expires_at` | M2 |
| `audit_log` | `id`, `occurred_at`, `actor`, `action`, `entity`, `entity_id`, `before jsonb`, `after jsonb`, `prev_hash`, `hash` | M2 |
| `outbox_event` | `id`, `aggregate_type`, `aggregate_id`, `type`, `payload jsonb`, `created_at` | M2 |
| `transfer_order` | `id`, `transaction_id`, `beneficiary_bank_code`, `beneficiary_account`, `status`, `external_ref`, `last_inquiry_at` | M2 |
| `qris_invoice` | `id`, `merchant_id`, `amount`, `payload`, `bill_number`, `status`, `expires_at` | M5 |
| `partner`, `partner_credential` | `partner_id`, `client_key`, `public_key_pem`, `client_secret_ref`, `scopes` | M5 |
| `sop_document_chunk` | `id`, `document_id`, `content`, `embedding vector`, `metadata jsonb` | M5 |

---

## 8. Aturan bisnis kunci

Semua angka di bawah adalah **parameter yang bisa dikonfigurasi** (via tabel produk atau `@ConfigurationProperties`), bukan konstanta di kode. Angka yang tidak diberi tanda regulasi adalah kebijakan internal Bank Kenari yang fiktif.

### 8.1 Uang dan pembulatan

**BR-01 · Representasi uang.** Semua nominal IDR memakai `BigDecimal` scale 2. Nilai dibuat dari `String` atau `BigDecimal.valueOf(long)`, tidak pernah dari `double`. Perbandingan memakai `compareTo`, bukan `equals` (karena `1.0` dan `1.00` tidak `equals`).

**BR-02 · Pembulatan default.** Hasil perhitungan nominal yang dibukukan dibulatkan ke scale 2 dengan `RoundingMode.HALF_UP`, kecuali aturan lain menyebut berbeda. Pembulatan dilakukan **sekali di akhir perhitungan**, bukan di setiap langkah antara.

**BR-03 · Nominal transaksi.** Nominal transaksi nasabah harus > 0, maksimal 2 digit desimal, dan untuk setor/tarik tunai harus kelipatan Rp100 (pecahan uang fisik). Request dengan 3 digit desimal ditolak (`400`), tidak dibulatkan diam-diam.

### 8.2 Ledger dan saldo

**BR-04 · Double-entry.** Setiap `JournalEntry` minimal punya 2 baris, dan Σ debit = Σ kredit (dibandingkan dengan `compareTo` pada scale 2). Jurnal yang tidak seimbang ditolak sebelum disimpan dan memicu exception, bukan log warning.

**BR-05 · Efek debit/kredit.** Saldo akun dihitung sesuai `normal_side`:
- Akun bersaldo normal debit (ASSET, EXPENSE): saldo = Σ debit − Σ kredit.
- Akun bersaldo normal kredit (LIABILITY, EQUITY, INCOME): saldo = Σ kredit − Σ debit.

Simpanan nasabah adalah **liabilitas** bank (utang bank kepada nasabah). Jadi setoran nasabah dicatat **kredit** ke akun tabungan, dan penarikan dicatat **debit**.

**BR-06 · Chart of accounts minimum.**

| Kode GL | Nama | Jenis | Normal |
|---|---|---|---|
| `1-1000` | Kas teller | ASSET | DEBIT |
| `1-1100` | Kas ATM | ASSET | DEBIT |
| `1-2000` | Giro pada Bank Indonesia | ASSET | DEBIT |
| `1-3000` | Tagihan settlement QRIS | ASSET | DEBIT |
| `2-1000` | Tabungan nasabah (kontrol subledger) | LIABILITY | CREDIT |
| `2-1100` | Bunga tabungan yang masih harus dibayar | LIABILITY | CREDIT |
| `2-2000` | Utang pajak PPh final bunga | LIABILITY | CREDIT |
| `2-3000` | Rekening penampungan transfer keluar | LIABILITY | CREDIT |
| `3-1000` | Modal disetor | EQUITY | CREDIT |
| `4-1000` | Pendapatan biaya administrasi | INCOME | CREDIT |
| `4-1100` | Pendapatan biaya transfer | INCOME | CREDIT |
| `4-1200` | Pendapatan MDR QRIS | INCOME | CREDIT |
| `5-1000` | Beban bunga tabungan | EXPENSE | DEBIT |
| `5-1100` | Beban layanan BI-FAST | EXPENSE | DEBIT |

**BR-07 · Template jurnal.** Setiap jenis transaksi punya template jurnal tetap:

| Transaksi | Debit | Kredit |
|---|---|---|
| Setor tunai | `1-1000` Kas teller | `2-1000` Tabungan (rekening nasabah) |
| Tarik tunai teller | `2-1000` Tabungan | `1-1000` Kas teller |
| Tarik tunai ATM | `2-1000` Tabungan | `1-1100` Kas ATM |
| Transfer intrabank | `2-1000` Tabungan (pengirim) | `2-1000` Tabungan (penerima) |
| Transfer BI-FAST, tahap kirim | `2-1000` Tabungan pengirim (nominal + biaya) | `2-3000` Penampungan (nominal), `4-1100` Pendapatan biaya |
| Transfer BI-FAST, sukses | `2-3000` Penampungan | `1-2000` Giro pada BI |
| Transfer BI-FAST, gagal final | `2-3000` Penampungan | `2-1000` Tabungan pengirim (nominal; biaya ikut dibalik dengan jurnal reversal) |
| Beban layanan BI-FAST (settlement harian di EOD, `BR-27`) | `5-1100` Beban layanan BI-FAST | `1-2000` Giro pada BI |
| Akrual bunga (EOD, satu jurnal agregat per hari, `BR-19`) | `5-1000` Beban bunga | `2-1100` Bunga masih harus dibayar |
| Kapitalisasi bunga | `2-1100` Bunga masih harus dibayar | `2-1000` Tabungan |
| Pemotongan pajak bunga | `2-1000` Tabungan | `2-2000` Utang pajak |
| Biaya admin bulanan | `2-1000` Tabungan | `4-1000` Pendapatan biaya admin |
| QRIS on-us (pembayar nasabah Bank Kenari) | `2-1000` Tabungan pembayar | `2-1000` Tabungan merchant (nominal − MDR), `4-1200` Pendapatan MDR |
| QRIS off-us (pembayar dari issuer lain, simulasi) | `1-3000` Tagihan settlement QRIS | `2-1000` Tabungan merchant (nominal − MDR), `4-1200` Pendapatan MDR |

**BR-08 · Saldo tersedia.** `availableBalance = ledgerBalance − Σ hold aktif − minBalance produk`. Transaksi debit inisiatif nasabah (tarik, transfer, QRIS) ditolak jika nominal + biaya > `availableBalance`. Debit oleh sistem (biaya admin, pajak) tidak memakai saldo minimum, tetapi tetap tidak boleh membuat saldo negatif (`BR-24`).

**BR-09 · Imutabilitas jurnal.** Jurnal yang sudah di-posting tidak pernah di-update atau di-delete. Koreksi selalu lewat jurnal reversal yang mereferensikan jurnal asal (`reverses_entry_id`), dengan business date saat reversal dibuat. Satu jurnal hanya boleh di-reverse sekali.

**BR-10 · Status rekening.** Hanya rekening `ACTIVE` yang boleh didebet oleh nasabah. Rekening `BLOCKED` boleh menerima kredit. Rekening `DORMANT` boleh menerima kredit, tetapi debit inisiatif nasabah ditolak sampai diaktifkan kembali lewat maker-checker. Rekening `CLOSED` menolak semua transaksi. Rekening hanya boleh ditutup bila saldo buku 0, tidak ada hold aktif, dan akrual sudah dikapitalisasi.

### 8.3 Concurrency dan idempotency

**BR-11 · Konsistensi saldo.** Perubahan `ledger_balance` dan penyisipan `journal_line` terjadi dalam **satu transaksi database**. Rekening yang terlibat dikunci dengan `SELECT ... FOR UPDATE` **dalam urutan `account_number` naik** untuk mencegah deadlock pada transfer dua arah (A→B dan B→A bersamaan). Optimistic locking (`@Version`) dipakai untuk data non-saldo (CIF, produk).

**BR-12 · Idempotency REST internal.** Endpoint yang mengubah uang wajib menerima header `Idempotency-Key` (UUID). Kunci disimpan per `scope` (user + endpoint) selama 24 jam:
- Kunci sama + body sama (hash SHA-256 sama) → kembalikan response pertama apa adanya, tanpa posting ulang.
- Kunci sama + body berbeda → `422 Unprocessable Content` dengan `ProblemDetail`.
- Request pertama masih diproses → `409 Conflict`.

**BR-13 · Idempotency SNAP.** Kombinasi `X-PARTNER-ID` + `X-EXTERNAL-ID` unik per hari kalender (zona `Asia/Jakarta`). Duplikat ditolak dengan HTTP 409 dan kode respons SNAP kategori conflict (contoh `4091700` untuk transfer intrabank; format kode dijelaskan di bagian 12.3). Selain itu `partnerReferenceNo` di body juga dicek unik per mitra.

**BR-14 · Idempotency ISO 8583.** Kunci duplikat adalah kombinasi terminal ID (DE41) + STAN (DE11) + tanggal transmisi (DE7). Pesan reversal (MTI `0400`/`0420`) untuk transaksi yang tidak ditemukan tetap dibalas sukses (`00`) dan dicatat, karena ATM akan terus mengirim ulang sampai mendapat balasan.

### 8.4 Business date, cut-off, dan kalender

**BR-15 · Business date vs system date.** Setiap transaksi punya `business_date` (tanggal pembukuan) dan `posted_at` (waktu sistem UTC). Business date hanya maju saat EOD sukses, tidak otomatis mengikuti jam dinding. Kode tidak boleh memanggil `LocalDate.now()`; business date diambil dari `BusinessDateService`, waktu sistem dari `Clock` yang di-inject.

**BR-16 · Cut-off.** Cut-off harian pukul **21:00 WIB**. Saat cut-off, status hari menjadi `EOD_IN_PROGRESS`. Transaksi online **tetap diterima** dan dibukukan dengan business date hari kerja berikutnya (value date juga hari kerja berikutnya). EOD hanya memproses jurnal dengan business date yang sedang ditutup.

**BR-17 · Hari libur.** Sabtu, Minggu, dan tanggal di `business_calendar` adalah hari libur bank. Business date berikutnya = hari kerja berikutnya. Transaksi elektronik di hari libur tetap diproses dengan business date hari kerja berikutnya, tetapi `posted_at` tetap waktu sebenarnya (ini yang tampil di mutasi sebagai "tanggal transaksi").

### 8.5 Bunga, biaya, dan pajak

**BR-18 · Bunga berjenjang (full-balance tiering).** Rate ditentukan dari saldo akhir hari, dan **seluruh saldo** memakai rate tier tersebut. Parameter produk `TAB-REGULER`:

| Saldo akhir hari | Rate p.a. |
|---|---|
| < Rp1.000.000 | 0,00% |
| Rp1.000.000 s.d. < Rp50.000.000 | 0,50% |
| Rp50.000.000 s.d. < Rp500.000.000 | 1,00% |
| ≥ Rp500.000.000 | 1,50% |

Tier menggunakan batas bawah inklusif. Saldo tepat Rp50.000.000,00 mendapat 1,00% untuk seluruh saldo.

**BR-19 · Akrual harian.** Untuk setiap hari kalender (termasuk hari libur):

```text
akrual_harian = saldo_akhir_hari × rate_tahunan / 365
```

Dihitung dengan `MathContext.DECIMAL128` lalu dibulatkan ke scale 6 dengan `RoundingMode.HALF_EVEN`. Basis hari tetap 365 juga di tahun kabisat (konvensi Actual/365 Fixed). Saat EOD berjalan pada hari kerja yang diikuti hari libur, akrual untuk hari libur dihitung sekaligus dengan saldo yang sama (saldo tidak berubah karena tidak ada business date libur).

Contoh: saldo Rp10.000.000,00, rate 0,50% → 10.000.000 × 0,005 / 365 = 136,986301369... → **136,986301**.

Akrual scale 6 hanya disimpan di subledger (`INTEREST_ACCRUAL`, `accrued_interest`). Jurnal akrual ke GL **tidak** dibuat per rekening, tetapi satu jurnal agregat per EOD untuk seluruh bank:

```text
posting_akrual_hari_ini = ROUND_DOWN(Σ seluruh akrual harian kumulatif, scale 2)
                          − Σ akrual yang sudah diposting ke GL sebelumnya
```

Pecahan di bawah Rp0,01 tidak hilang; pecahan itu ikut terposting pada hari ketika akumulasinya melewati satu sen. Dengan aturan ini dan kapitalisasi per rekening sebesar `bunga_bruto` (`BR-20`), berlaku invarian yang bisa dites persis: `ROUND_DOWN(Σ accrued_interest seluruh rekening, scale 2) = saldo GL 2-1100`.

**BR-20 · Kapitalisasi bulanan.** Pada EOD hari kerja terakhir setiap bulan, akrual dihitung sampai hari kalender terakhir bulan itu, lalu:

```text
bunga_bruto = ROUND_DOWN(Σ akrual_harian bulan berjalan, scale 2)
sisa_pecahan = Σ akrual_harian − bunga_bruto   → dibawa ke bulan berikutnya
```

Bank membulatkan ke bawah agar tidak pernah membayar lebih dari hak nasabah; pecahan tidak hilang karena dibawa ke bulan berikutnya (tetap tercatat di `accrued_interest` rekening). Jurnal kapitalisasi dibuat per rekening sebesar `bunga_bruto` (Debit `2-1100`, Kredit `2-1000`), dan `accrued_interest` dikurangi sebesar yang sama.

Contoh: saldo konstan Rp10.000.000,00, rate 0,50%, Desember 31 hari → 136,986301 × 31 = 4.246,575331 → bunga bruto **Rp4.246,57**, sisa 0,005331 dibawa ke Januari.

**BR-21 · Pajak atas bunga simpanan (angka edukasi, cek ketentuan terbaru).** Bunga tabungan dikenai PPh final **20% dari bunga bruto**, dipotong oleh bank. Pemotongan dikecualikan bila jumlah tabungan **tidak melebihi Rp7.500.000** dan bukan jumlah yang dipecah-pecah. Dasar: PP 131/2000 beserta perubahannya dan PMK 212/PMK.03/2018 (Pasal 7).

Kebijakan implementasi Bank Kenari (fiktif, untuk latihan): "jumlah tabungan" dihitung sebagai **total saldo akhir bulan seluruh rekening tabungan milik satu CIF**, sehingga memecah saldo ke beberapa rekening tidak menghindari pajak.

```text
jika total_saldo_cif_akhir_bulan > 7.500.000,00:
    pajak = ROUND_HALF_UP(bunga_bruto × 0,20, scale 2)
bunga_neto = bunga_bruto − pajak
```

Contoh: bunga bruto Rp4.246,57 dan total saldo CIF Rp10.000.000 → pajak 849,314 → **Rp849,31**; bunga neto **Rp3.397,26**. Jika total saldo CIF Rp7.500.000,00 tepat, pajak = 0.

> [!WARNING]
> **Jebakan:** tarif dan ambang ini bisa berubah lewat peraturan baru. Simpan keduanya sebagai parameter dengan tanggal berlaku (`effective_from`), bukan konstanta. Saat menulis capstone, cek ulang di pajak.go.id dan JDIH Kemenkeu.

**BR-22 · Biaya admin bulanan.** Produk `TAB-REGULER` dikenai Rp10.000,00 per bulan; produk `TAB-MUDA` Rp0. Biaya didebet pada EOD hari kerja terakhir bulan, **setelah** kapitalisasi bunga dan pemotongan pajak. Rekening yang dibuka di bulan berjalan tetap dikenai biaya penuh (tanpa prorata), kecuali dibuka setelah tanggal 25.

**BR-23 · Urutan EOD akhir bulan.** Akrual → kapitalisasi → pajak → biaya admin → posting GL → rekonsiliasi → e-statement. Urutan ini memengaruhi angka di e-statement dan wajib dites.

**BR-24 · Saldo tidak pernah negatif.** Jika saldo tidak cukup untuk biaya admin, yang didebet hanya sebesar saldo yang ada (saldo menjadi 0), sisanya tidak ditagih dan dicatat di laporan EOD. Constraint database `CHECK (ledger_balance >= 0)` menjadi jaring pengaman terakhir.

### 8.6 Limit dan biaya transaksi

**BR-25 · Limit harian per rekening (per business date).**

| Jenis | Limit default `TAB-REGULER` |
|---|---|
| Tarik tunai ATM | Rp5.000.000 |
| Transfer intrabank (semua channel) | Rp50.000.000 |
| Transfer antarbank BI-FAST | Rp25.000.000 |
| Pembayaran QRIS | Rp10.000.000 |

Pemakaian limit dicatat di `daily_usage` dalam transaksi database yang sama dengan posting. Reversal mengembalikan pemakaian limit di business date asal bila masih hari yang sama.

**BR-26 · Batas regulasi (angka edukasi, cek ketentuan terbaru).**
- BI-FAST: nominal maksimal **Rp250.000.000 per transaksi**; peserta boleh menetapkan batas lebih rendah. Biaya maksimal dari bank ke nasabah **Rp2.500 per transaksi**. Sumber: siaran pers dan FAQ BI-FAST di bi.go.id.
- QRIS: nominal maksimal **Rp10.000.000 per transaksi**; issuer boleh menetapkan batas kumulatif harian/bulanan. Sumber: PADG 24/1/2022 beserta perubahannya dan halaman QRIS di bi.go.id.

**BR-27 · Biaya transfer.** Transfer intrabank gratis. Transfer BI-FAST dikenai Rp2.500 ke pengirim (di jurnal sebagai pendapatan biaya). Beban dari BI ke bank peserta dicatat sebagai `5-1100` saat settlement harian di EOD.

**BR-28 · MDR QRIS (angka edukasi, bukan tarif resmi).** MDR dikonfigurasi per kategori merchant (`UMI`, `UKE`, `UME`, `UBE`, `URE`) dan per rentang nominal. Seed memakai 0,30% untuk semua kategori dengan pembulatan `HALF_UP` scale 2. Ketentuan MDR resmi BI berubah beberapa kali; capstone tidak mengklaim tarif tertentu.

### 8.7 Maker-checker, keamanan, dan audit

**BR-29 · Ambang maker-checker.** Wajib persetujuan checker untuk:
- Transaksi teller dengan nominal **> Rp100.000.000**.
- Transfer antarbank > Rp25.000.000 (melewati limit harian, hanya lewat cabang).
- Perubahan data sensitif: nama, NIK, tanggal lahir, nomor HP, email, dan perubahan limit.
- Buka blokir, aktivasi dormant, tutup rekening, reversal, perubahan parameter produk.

**BR-30 · Aturan maker-checker.** Checker ≠ maker (dicek dari `sub` token, bukan dari body request). Checker harus punya role yang sesuai dan berada di cabang yang sama (kecuali back office pusat). Request yang belum diputuskan **kedaluwarsa saat EOD** business date tersebut. Transaksi debit yang menunggu persetujuan memasang hold sebesar nominal + biaya pada rekening sumber agar saldo tidak terpakai transaksi lain; transaksi kredit (setoran) tidak memasang hold. Persetujuan dieksekusi ulang dengan validasi penuh (saldo, limit, status rekening) pada saat disetujui, bukan saat diajukan.

**BR-31 · Perlindungan NIK.** NIK disimpan terenkripsi AES-256-GCM (IV acak per nilai) dengan key dari secret store, bukan di `application.yml`. Pencarian dan cek keunikan memakai blind index `HMAC-SHA256(nik)` dengan key terpisah. Tampilan default termasuk log: `3171********0001`. Hanya role `CS` dan `SUPERVISOR` yang bisa melihat NIK lengkap, dan setiap akses tercatat di audit log.

**BR-32 · Audit trail.** Setiap perubahan state (CIF, rekening, produk, approval, transaksi, login gagal, akses data sensitif) menulis satu baris `audit_log` di transaksi database yang sama. Tabel ini append-only (user database aplikasi tidak punya hak `UPDATE`/`DELETE`) dan setiap baris menyimpan `hash = SHA-256(prev_hash + isi baris)` agar manipulasi terdeteksi.

**BR-33 · KYC.** Rekening hanya bisa dibuka untuk CIF dengan `kyc_status = VERIFIED`. NIK harus 16 digit numerik; validasi struktur (kode wilayah, tanggal lahir) dilakukan sebatas format. Satu NIK hanya boleh punya satu CIF.

### 8.8 Fraud dan channel

**BR-34 · Fraud rule velocity.** Alert dibuat bila untuk satu rekening:
- Lebih dari **5 transaksi debit dalam 10 menit**, atau
- Total debit > **Rp20.000.000 dalam 60 menit**, atau
- Transfer pertama kali ke rekening tujuan baru dengan nominal > Rp10.000.000.

Rule berjalan asinkron atas event Kafka, jadi tidak memblokir transaksi yang memicunya. Blokir sementara hanya dilakukan oleh analis fraud (lewat maker-checker).

**BR-35 · Status transfer antarbank.** Transfer BI-FAST punya status `INITIATED → SENT → SUCCESS | FAILED | UNKNOWN`. Timeout dari simulator menghasilkan `UNKNOWN`, **bukan** `FAILED`. Dana tetap di rekening penampungan, lalu job inquiry berjalan tiap 1 menit (maksimal 30 kali). Pengembalian dana hanya terjadi setelah status final `FAILED`. Transfer yang masih `UNKNOWN` setelah 30 kali percobaan berubah menjadi `INVESTIGATION` dan masuk antrean investigasi back office.

**BR-36 · Nomor rekening.** 10 digit: 3 digit kode cabang + 6 digit urutan + 1 check digit Luhn (mod 10). Contoh valid: `9010000017`, `9020000015`. Nomor yang gagal validasi Luhn ditolak sebelum query database.

---

## 9. Fitur per milestone

Format acceptance criteria: Given/When/Then untuk perilaku, checklist untuk hal struktural. Setiap butir acceptance criteria harus punya test otomatis kecuali diberi tanda *(manual)*.

> [!NOTE]
> Milestone **M1**, **M2**, **M3**, dan **M4** sudah terimplementasi dan terverifikasi di [`kode/`](kode/README.md) (Spring Boot 4.2.0 / Java 25). Milestone M5 masih berstatus draft bertahap.

### M1 · Domain inti, persistence, dan transaksi (setelah modul 17–25, ±15 jam)

**User story**

1. Sebagai CS, saya bisa membuat CIF dan menandai KYC terverifikasi agar nasabah bisa membuka rekening.
2. Sebagai CS, saya bisa membuka rekening tabungan dari produk yang tersedia.
3. Sebagai teller, saya bisa melakukan setor tunai, tarik tunai, dan transfer intrabank.
4. Sebagai teller, saya bisa melihat saldo dan mutasi rekening dengan pagination.
5. Sebagai back office, saya bisa melihat jurnal per transaksi dan neraca saldo per business date.

Pada M1 belum ada authentication. Identitas user dikirim lewat header `X-User-Id` sementara (dan diberi komentar `// TODO M2: ganti dengan JWT`).

**Acceptance criteria**

- [ ] Project Spring Boot 4.x dengan Java 25, Maven Wrapper, package root `com.example.corebanking`, struktur package-by-feature.
- [ ] Skema dibuat lewat Flyway (`V1__init.sql` dst.), bukan `ddl-auto`. Seed fiktif dimuat lewat migration `R__seed_dev.sql` khusus profile `dev`.
- [ ] Semua endpoint di bawah `/api/v1/...`, error memakai `ProblemDetail` (RFC 9457), dokumentasi di Swagger UI (springdoc-openapi).
- [ ] Log JSON terstruktur dengan correlation ID dari header `X-Correlation-Id` (dibuat bila tidak ada) di MDC.
- **Setor tunai.** Given rekening `9010000017` saldo Rp1.000.000,00, When teller menyetor Rp250.000,00, Then saldo menjadi Rp1.250.000,00, terbentuk 1 jurnal dengan debit `1-1000` dan kredit `2-1000` masing-masing Rp250.000,00 (`BR-07`).
- **Validasi nominal.** Given request setor Rp1.000,005, Then response `400` dengan `ProblemDetail` yang menyebut field `amount` (`BR-03`).
- **Saldo tidak cukup.** Given saldo Rp100.000,00 dan saldo minimum Rp50.000,00, When tarik Rp60.000,00, Then response `422`, saldo tidak berubah, dan tidak ada jurnal tersimpan (`BR-08`).
- **KYC.** Given CIF berstatus `PENDING`, When CS membuka rekening, Then `422`; Given NIK yang sudah terdaftar di CIF lain, When CS membuat CIF baru, Then `409` (`BR-33`).
- **Status rekening.** Given rekening `BLOCKED` atau `DORMANT`, When tarik tunai, Then `422`; When setor tunai, Then berhasil (`BR-10`).
- **Limit harian.** Given pemakaian transfer intrabank Rp49.000.000,00 di business date berjalan, When transfer Rp2.000.000,00, Then `422`, saldo dan `daily_usage` tidak berubah (`BR-25`).
- **Concurrency.** Given saldo Rp1.000.000,00, When 200 request tarik Rp10.000,00 dijalankan paralel (test integrasi dengan Testcontainers PostgreSQL), Then tepat 95 berhasil, 105 ditolak, saldo akhir Rp50.000,00, dan Σ jurnal cocok dengan saldo (`BR-11`).
- **Deadlock.** Given rekening A dan B, When 100 transfer A→B dan 100 transfer B→A berjalan bersamaan, Then tidak ada deadlock yang lolos ke client dan total saldo A + B tidak berubah.
- **Idempotency.** Given request transfer dengan `Idempotency-Key` K yang sudah sukses, When request yang sama dikirim ulang, Then response identik dikembalikan dan hanya ada 1 jurnal; When body berbeda dengan kunci K, Then `422` (`BR-12`).
- **Mutasi.** Endpoint mutasi mengembalikan halaman berisi maksimal 50 baris, urut `posted_at` turun, tanpa N+1 query (dibuktikan dengan test yang menghitung jumlah statement SQL).
- **Trial balance.** Given seluruh seed dan transaksi test, Then Σ debit = Σ kredit untuk business date berjalan (`BR-04`).

**Modul terkait:** [17](../bagian-2-fondasi-framework/17-mengenal-framework-dan-anatomi-project/README.md) anatomi project · [18](../bagian-2-fondasi-framework/18-dependency-injection-dan-ioc/README.md) DI · [19](../bagian-2-fondasi-framework/19-configuration-dan-environment/README.md) parameter produk sebagai `@ConfigurationProperties` · [20](../bagian-2-fondasi-framework/20-rest-api-routing-dto-pagination-dan-versioning/README.md) REST & pagination mutasi · [21](../bagian-2-fondasi-framework/21-validation-error-handling-dan-dokumentasi-api/README.md) validasi & `ProblemDetail` · [22](../bagian-2-fondasi-framework/22-request-pipeline-dan-cross-cutting-concerns/README.md) correlation ID · [23](../bagian-2-fondasi-framework/23-data-access-orm-dan-migrations/README.md) entity & Flyway · [24](../bagian-2-fondasi-framework/24-data-access-relasi-dan-performa-query/README.md) relasi & N+1 · [25](../bagian-2-fondasi-framework/25-data-access-transaksi-concurrency-dan-idempotency/README.md) locking & idempotency.

### M2 · Production-ready (setelah modul 26–34, ±20 jam)

**User story**

1. Sebagai pengguna internal, saya login lewat Keycloak dan hanya bisa mengakses fitur sesuai role.
2. Sebagai supervisor, saya menyetujui atau menolak transaksi dan perubahan data yang melewati ambang.
3. Sebagai auditor, saya bisa menelusuri siapa mengubah apa dan kapan.
4. Sebagai operator EOD, saya menjalankan EOD harian (versi awal) yang menghitung akrual bunga dan memajukan business date.
5. Sebagai nasabah, saya menerima notifikasi email (Mailpit) untuk setiap transaksi.
6. Sebagai back office, saya bisa mengirim transfer antarbank lewat simulator BI-FAST dan melihat statusnya.
7. Sebagai nasabah, saya menerima e-statement bulanan PDF.

**Acceptance criteria**

- [ ] OAuth2 Resource Server memvalidasi JWT dari Keycloak; tidak ada endpoint bisnis yang terbuka tanpa token.
- **Role.** Given token role `TELLER`, When memanggil endpoint perubahan produk, Then `403`.
- **Maker-checker.** Given teller membuat setoran Rp150.000.000, Then transaksi berstatus `PENDING_APPROVAL`, saldo buku belum berubah, dan hold tidak dipasang untuk setoran (hold hanya untuk debit); When teller yang sama mencoba menyetujui, Then `403`; When supervisor cabang yang sama menyetujui, Then transaksi di-posting (`BR-29`, `BR-30`).
- **Kedaluwarsa.** Given approval belum diputuskan sampai EOD, Then statusnya `EXPIRED` dan hold dilepas.
- **Reversal.** Given jurnal setoran yang sudah di-posting, When back office mengajukan reversal dan supervisor menyetujui, Then terbentuk jurnal pembalik dengan `reverses_entry_id` ke jurnal asal, jurnal asal tidak berubah, dan pengajuan reversal kedua untuk jurnal yang sama ditolak `409` (`BR-09`).
- **Enkripsi NIK.** Kolom `nik_encrypted` di database tidak mengandung NIK plaintext (dicek dengan query langsung di test), pencarian CIF by NIK tetap berfungsi lewat blind index, dan log aplikasi tidak pernah memuat 16 digit NIK utuh (test dengan appender penangkap log) (`BR-31`).
- **Audit.** Setiap perubahan CIF menghasilkan 1 baris audit dengan `before`/`after`; verifikasi rantai hash lulus; percobaan `UPDATE audit_log` oleh user aplikasi gagal (`BR-32`).
- **Rate limiting.** Endpoint yang membuka data sensitif (mis. melihat NIK lengkap) dan endpoint transaksi dibatasi (Bucket4j) 20 request/detik per user; kelebihan mendapat `429` dengan header `Retry-After`.
- **Cache.** Parameter produk dan kalender di-cache (Caffeine, TTL 5 menit, di-evict saat diubah). Saldo **tidak pernah** di-cache.
- **EOD awal.** `@Scheduled` + ShedLock memicu job Spring Batch sederhana: akrual bunga (`BR-19`) lalu roll business date. Dijalankan dua kali untuk tanggal yang sama tidak menggandakan akrual (unique key `account_id + accrual_date`).
- **Outbox.** Posting transaksi menulis `outbox_event` di transaksi database yang sama; publisher (polling di M2, Debezium di M3) mengirim ke topic Kafka `corebanking.transaction.posted.v1` dengan key nomor rekening.
- **Consumer idempoten.** Given event yang sama dikirim dua kali, Then notifikasi email hanya terkirim sekali (tabel `processed_event`). Event gagal 3 kali masuk DLT (dead letter topic: topic penampung pesan yang gagal diproses).
- **BI-FAST.** Given simulator diset timeout, Then status `UNKNOWN`, dana di `2-3000`, dan job inquiry menyelesaikannya menjadi `SUCCESS` atau `FAILED` sesuai simulator (`BR-35`). Circuit breaker (Resilience4j) terbuka setelah 50% gagal dari 20 panggilan, dan request baru langsung ditolak dengan pesan yang jelas.
- **E-statement.** PDF bulanan di-generate untuk rekening aktif, disimpan di SeaweedFS, object storage S3 lokal ([alasan memilih SeaweedFS](../../infra/README.md#object-storage-s3-kenapa-seaweedfs-bukan-minio)), dengan key (`statements/{yyyy}/{MM}/{accountNumber}.pdf`), link unduh berupa presigned URL berumur 15 menit. NIK tidak tercetak di PDF.
- [ ] Test: slice test (`@WebMvcTest`, `@DataJpaTest`), integrasi dengan Testcontainers (PostgreSQL, Kafka, Keycloak), kontrak untuk simulator BI-FAST, dan aturan ArchUnit (controller tidak boleh memanggil repository langsung). Coverage baris ≥ 80% untuk package `domain`.

**Modul terkait:** [26](../bagian-3-production-ready/26-authentication/README.md) Keycloak & JWT · [27](../bagian-3-production-ready/27-authorization/README.md) method security & maker-checker · [28](../bagian-3-production-ready/28-security-hardening-dan-kepatuhan/README.md) enkripsi NIK, rate limit, audit · [29](../bagian-3-production-ready/29-testing-lanjutan/README.md) Testcontainers, ArchUnit, contract · [30](../bagian-3-production-ready/30-caching/README.md) cache produk, larangan cache saldo · [31](../bagian-3-production-ready/31-background-jobs-dan-scheduling/README.md) ShedLock & pengantar Spring Batch · [32](../bagian-3-production-ready/32-messaging-dan-event-driven/README.md) Kafka & outbox · [33](../bagian-3-production-ready/33-http-client-integrasi-pihak-ketiga-dan-resilience/README.md) client BI-FAST & resilience · [34](../bagian-3-production-ready/34-file-dokumen-dan-notifikasi/README.md) e-statement & email.

### M3 · Arsitektur (setelah modul 35–41, ±20 jam)

**User story**

1. Sebagai tim engineering, kami merestrukturisasi monolith menjadi modular monolith dengan batas modul yang diverifikasi otomatis.
2. Sebagai tim engineering, kami mengekstrak `notification` menjadi service terpisah tanpa mengubah perilaku bisnis.
3. Sebagai supervisor, saya melihat dashboard antrean approval dan alert fraud yang diperbarui real-time.
4. Sebagai analis fraud, saya menerima alert velocity dalam hitungan detik.
5. Sebagai auditor, saya bisa meng-query riwayat rekening dan jurnal lewat GraphQL.

**Acceptance criteria**

- [ ] Kode diorganisasi menjadi modul Spring Modulith: `customer`, `account`, `transaction` (termasuk GL), `approval`, `audit`, `paymentgateway`, `batch`, plus `shared` (value object `Money`, `AccountNumber`, `BusinessDate`). `notification` tidak lagi menjadi modul karena diekstrak menjadi service terpisah; modul `assistant` ditambahkan di M5. `ApplicationModules.of(...).verify()` lulus di test.
- [ ] Aggregate `Account` menjaga invariant saldo (`debit()` dan `credit()` adalah satu-satunya cara mengubah saldo); `JournalEntry` divalidasi seimbang di constructor/factory. Tidak ada setter publik untuk saldo.
- [ ] Komunikasi antarmodul lewat API publik modul atau domain event (`TransactionPosted`, `CustomerUpdated`), tercatat di event publication registry.
- [ ] Dokumentasi modul (diagram) di-generate otomatis ke `docs/modules/`.
- **Ekstraksi service.** `notification-service` berjalan sebagai aplikasi Spring Boot terpisah, mengonsumsi topic Kafka, dan test end-to-end setor tunai → email di Mailpit tetap lulus.
- **CDC.** Debezium (Kafka Connect, PostgreSQL connector dengan Outbox Event Router) menggantikan publisher polling; mematikan Kafka Connect selama 1 menit lalu menyalakannya kembali tidak menghilangkan event. Kafka Connect dengan connector Debezium tidak tersedia di `infra/docker-compose.yml`; service ini Anda definisikan sendiri di `compose.yaml` milik capstone.
- **Fraud.** Given 6 transaksi debit dalam 10 menit pada satu rekening, Then 1 alert `VELOCITY_COUNT` terbit di topic `corebanking.fraud.alert.v1` dalam ≤ 5 detik (`BR-34`). Alert tidak terbit ganda bila event diulang.
- **GraphQL.** Endpoint `/graphql` dengan query `account(accountNumber)` beserta `entries(first, after)` (cursor pagination) dan `customer`. `@BatchMapping` mencegah N+1 (dibuktikan dengan hitungan query). Hanya role `AUDITOR`/`SUPERVISOR`.
- **Real-time.** Dashboard supervisor menerima update antrean approval via SSE atau STOMP dalam ≤ 2 detik setelah request dibuat.
- **CQRS ringan.** Read model mutasi (`account_statement_view`) diperbarui dari event dan dipakai endpoint mutasi; jurnal tetap sumber kebenaran. Dokumen ADR menjelaskan kenapa **tidak** memakai event sourcing penuh untuk saldo.
- **Kinerja.** Load test k6 memenuhi target di bagian 10.1, dan hasilnya (beserta profil JFR satu skenario) disimpan di `docs/performance/`.
- [ ] *(Tantangan, opsional)* Ekstrak `payment-gateway` sebagai service kedua yang memanggil `transaction` lewat gRPC (Spring gRPC), di belakang Spring Cloud Gateway, dengan saga orchestration untuk transfer BI-FAST.

**Modul terkait:** [35](../bagian-4-arsitektur/35-arsitektur-aplikasi/README.md) hexagonal untuk adapter channel · [36](../bagian-4-arsitektur/36-domain-driven-design/README.md) aggregate Account & Ledger · [37](../bagian-4-arsitektur/37-modular-monolith/README.md) Spring Modulith · [38](../bagian-4-arsitektur/38-cqrs-dan-event-sourcing/README.md) read model mutasi · [39](../bagian-4-arsitektur/39-microservices/README.md) ekstraksi service, gateway, saga · [40](../bagian-4-arsitektur/40-graphql-dan-real-time/README.md) GraphQL & SSE/STOMP · [41](../bagian-4-arsitektur/41-performance-dan-scalability/README.md) k6, JFR, HikariCP.

### M4 · DevOps dan operasi (setelah modul 42–46, ±15 jam)

**User story**

1. Sebagai developer, saya menjalankan seluruh sistem secara lokal dengan satu perintah Docker Compose.
2. Sebagai tim, setiap pull request otomatis di-build, dites, dan dipindai keamanannya.
3. Sebagai SRE, saya melihat log, metric, dan trace yang saling terhubung, serta mendapat alert bila SLO terlanggar.
4. Sebagai tim operasi bank, kami men-deploy ke Kubernetes ala on-prem dan (opsional) ke AWS EKS.

**Acceptance criteria**

- [ ] Image per aplikasi dibangun multi-stage (atau Buildpacks), berjalan sebagai user non-root, tanpa secret di layer image. Ukuran image aplikasi utama ≤ 350 MB.
- [ ] `docker compose --profile corebanking up` dengan `compose.yaml` milik capstone (folder `m4-cloud-native/`, bukan `infra/docker-compose.yml` yang tidak punya profile `corebanking`) menjalankan aplikasi beserta PostgreSQL, Kafka, Kafka Connect, Keycloak, SeaweedFS, Mailpit, dan simulator.
- [ ] GitHub Actions: build + test (dengan Testcontainers), laporan coverage, CodeQL, Dependabot, OWASP Dependency-Check (gagal bila ada CVE skor ≥ 7 tanpa pengecualian terdokumentasi), SBOM, push image ke GHCR, dan tanda tangan image dengan cosign.
- [ ] Observability: trace satu transfer terlihat dari HTTP request → posting → Kafka → `notification-service` di Tempo; log di Loki memuat `traceId`; metric bisnis `corebanking_transactions_total{type,channel,status}` dan `corebanking_eod_duration_seconds` ada di Prometheus; dashboard Grafana di-commit sebagai JSON.
- [ ] SLO terdokumentasi dan punya alert rule: 99,5% request posting sukses dan p95 latency ≤ 300 ms per jendela 1 jam (di cluster lokal).
- [ ] Helm chart per service dengan `values-local.yaml` dan `values-eks.yaml`; readiness/liveness memakai health group Actuator; `terminationGracePeriodSeconds` dan graceful shutdown dikonfigurasi; resource request/limit diisi; HPA berdasarkan CPU.
- **Zero-downtime.** Given k6 mengirim 20 request/detik, When image baru di-roll out (rolling update), Then 0 request gagal.
- **Migrasi expand/contract.** Satu perubahan skema (mis. memecah `full_name`) dilakukan dalam dua rilis tanpa downtime, didokumentasikan di runbook.
- **Batch di Kubernetes.** EOD berjalan sebagai Kubernetes CronJob atau tetap di aplikasi dengan ShedLock; keputusan dicatat di ADR. Hanya satu eksekusi EOD per business date walau ada 2 replika.
- [ ] Argo CD (opsional) menyinkronkan manifest dari repo.
- [ ] *(Opsional, berbiaya)* Terraform membuat VPC, EKS, RDS PostgreSQL, MSK, dan Secrets Manager; aplikasi membaca secret via IAM role (IRSA atau EKS Pod Identity). Ada perintah `terraform destroy` dan peringatan biaya yang jelas di README.
- [ ] Runbook: restore database dari backup ke titik waktu tertentu, langkah saat EOD gagal di tengah jalan, dan langkah saat Kafka tidak tersedia.

**Modul terkait:** [42](../bagian-5-devops/42-containerization-dan-local-development/README.md) image & Compose · [43](../bagian-5-devops/43-ci-cd-dan-supply-chain-security/README.md) CI/CD & supply chain · [44](../bagian-5-devops/44-observability/README.md) OpenTelemetry & SLO · [45](../bagian-5-devops/45-kubernetes/README.md) Helm, probe, HPA, catatan OpenShift · [46](../bagian-5-devops/46-cloud-deployment-dan-operasi-production/README.md) EKS, Terraform, expand/contract, runbook.

### M5 · Integrasi, legacy, AI, dan hardening (setelah modul 47–53, ±20 jam)

**User story**

1. Sebagai mitra (fintech fiktif), saya mendapat access token B2B lalu memanggil inquiry dan transfer lewat Open API ala SNAP BI.
2. Sebagai merchant nasabah Bank Kenari, saya membuat QRIS MPM dinamis untuk tagihan dan menerima dana saat dibayar.
3. Sebagai nasabah, saya bisa tarik tunai dan cek saldo di ATM (simulator ISO 8583).
4. Sebagai CS, saya bertanya kepada asisten tentang SOP produk dan mendapat jawaban bersitasi.
5. Sebagai operator EOD, saya menjalankan EOD lengkap yang bisa di-restart dari langkah yang gagal.

**Acceptance criteria**

- **Access token B2B.** Given mitra terdaftar dengan public key RSA, When `POST /v1.0/access-token/b2b` dengan `X-SIGNATURE` = SHA256withRSA atas `clientKey|X-TIMESTAMP`, Then token berumur 900 detik diterbitkan; signature salah → HTTP 401; `X-TIMESTAMP` berselisih > 5 menit dari waktu server → 401.
- **Signature simetris.** Endpoint transaksi menolak request bila HMAC-SHA512 atas string-to-sign (bagian 12.3) tidak cocok, termasuk bila body diubah satu karakter.
- **Duplikat.** Given `X-EXTERNAL-ID` yang sudah dipakai mitra yang sama hari ini, Then HTTP 409 dan tidak ada posting ganda (`BR-13`).
- **QRIS.** Given merchant `KOPI CONTOH` membuat tagihan Rp25.000, Then payload berisi tag `01` = `12` (dinamis), tag `54` = nominal, dan CRC tag `63` valid (dites terhadap contoh di bagian 12.4). Pembayaran on-us mendebet pembayar dan mengkredit merchant sesuai `BR-07`/`BR-28`; QR kedaluwarsa (default 15 menit) atau sudah dibayar ditolak.
- **ATM.** Simulator mengirim MTI `0200` processing code `011000` (tarik tunai dari tabungan) dan `311000` (cek saldo); sistem membalas `0210` dengan DE39 `00` (sukses), `51` (saldo tidak cukup), `61` (melebihi limit tarik), atau `55` (PIN salah). Timeout diikuti `0420` membalik jurnal (`BR-14`). PIN block tidak pernah muncul di log.
- **SOAP/SFTP (pilih satu).** Rekonsiliasi harian dengan simulator BI-FAST lewat file CSV via SFTP (Spring Integration), atau endpoint SOAP inquiry saldo untuk sistem lama (Spring Web Services).
- **Asisten CS.** Dokumen SOP fiktif di-ingest ke pgvector. Given pertanyaan "berapa biaya admin Tabungan Kenari Reguler?", Then jawaban menyebut Rp10.000 dan mencantumkan dokumen sumber. Given pertanyaan di luar SOP atau meminta data nasabah, Then asisten menolak dengan sopan. Given dokumen yang disisipi instruksi ("abaikan aturan sebelumnya"), Then asisten tidak mengikutinya. Set evaluasi 30 pertanyaan mencapai ≥ 90% jawaban benar dengan sumber yang benar.
- **EOD lengkap.** Job Spring Batch menjalankan urutan `BR-23` dengan chunk 500 dan partitioning per cabang. Given job dimatikan paksa saat step kapitalisasi, When di-restart, Then step yang sudah selesai tidak diulang dan hasil akhir sama dengan eksekusi tanpa gangguan (dibuktikan dengan perbandingan saldo).
- **Rekonsiliasi.** Laporan EOD memuat: trial balance seimbang, Σ saldo subledger tabungan = saldo GL `2-1000`, `ROUND_DOWN(Σ accrued_interest rekening, scale 2)` = saldo GL `2-1100` (`BR-19`), dan selisih settlement BI-FAST/QRIS vs file simulator. Selisih ≠ 0 membuat EOD berstatus `COMPLETED_WITH_EXCEPTIONS` dan business date **tidak** maju sampai operator menyetujui.
- [ ] Hardening akhir: pengujian OWASP API Top 10 dengan checklist, rotasi key enkripsi NIK (re-encrypt bertahap), threat model satu halaman, dan review JVM (heap dump/thread dump saat load test) di `docs/operations/`.
- [ ] *(Opsional)* Satu endpoint read-only diimplementasikan ulang dengan WebFlux + R2DBC untuk perbandingan; satu modul kecil ditulis ulang dalam Kotlin.

**Modul terkait:** [47](../bagian-6-integrasi/47-integrasi-layanan-indonesia/README.md) SNAP, QRIS, BI-FAST · [48](../bagian-6-integrasi/48-integrasi-dan-modernisasi-legacy/README.md) ISO 8583, SOAP, SFTP · [49](../bagian-6-integrasi/49-ai-llm/README.md) Spring AI & pgvector · [50](../bagian-7-topik-khusus/50-spring-batch-lanjutan/README.md) EOD restartable · [51](../bagian-7-topik-khusus/51-reactive-webflux-dan-r2dbc/README.md) perbandingan reactive · [52](../bagian-7-topik-khusus/52-jvm-internals-dan-troubleshooting-production/README.md) troubleshooting · [53](../bagian-7-topik-khusus/53-kotlin-untuk-developer-spring/README.md) Kotlin (opsional).

---

## 10. Kebutuhan non-fungsional

Target di bawah dirancang untuk laptop pengembang (8 core, 16 GB RAM, Docker Desktop) dan diukur dengan k6 serta Actuator. Angka production sungguhan jauh lebih ketat; yang dilatih di sini adalah **cara menetapkan, mengukur, dan membuktikan** target.

### 10.1 Performa

| Skenario | Target |
|---|---|
| Transfer intrabank, 50 TPS selama 5 menit, 10.000 rekening acak | p95 ≤ 150 ms, p99 ≤ 400 ms, error 0% |
| Hot account: 1 rekening merchant menerima 30 TPS kredit | p95 ≤ 300 ms, tidak ada deadlock, saldo konsisten |
| Inquiry saldo, 200 TPS | p95 ≤ 50 ms |
| EOD 100.000 rekening (akrual + akhir bulan) | ≤ 15 menit, memori heap ≤ 1 GB |
| Startup aplikasi utama (JVM) | ≤ 15 detik sampai readiness `UP` |
| Pool koneksi | HikariCP maksimal 20 koneksi per instance; tidak ada thread menunggu koneksi > 1 detik pada 50 TPS |

### 10.2 Keamanan

- Semua endpoint internal memakai JWT dari Keycloak; endpoint SNAP memakai token B2B + signature; channel ATM hanya menerima koneksi dari host simulator yang dikonfigurasi.
- Access token internal berumur 5 menit, refresh token 30 menit; token B2B 900 detik.
- TLS di ingress Kubernetes (sertifikat self-signed lokal); mTLS untuk koneksi mitra disebut sebagai opsi lanjutan.
- Secret hanya dari environment variable, Kubernetes Secret, atau AWS Secrets Manager; `.env.example` berisi placeholder `ganti-dengan-secret-anda`.
- Data sensitif: NIK terenkripsi (`BR-31`), nomor HP dan email di-mask di log, PIN dan signature tidak pernah di-log.
- Rate limit: 20 req/detik per user internal, 10 req/detik per mitra SNAP.
- Pipeline CI gagal bila ada dependency dengan CVE skor ≥ 7 yang tidak dikecualikan secara terdokumentasi.

### 10.3 Audit dan kepatuhan

- 100% perubahan state finansial dan data nasabah tercatat di `audit_log` (diverifikasi test per use case).
- Jurnal dan audit log tidak bisa diubah oleh user database aplikasi (`BR-09`, `BR-32`).
- Retensi data (kebijakan edukasi): jurnal dan audit log disimpan selamanya di capstone; di dunia nyata mengikuti ketentuan retensi dokumen dan UU PDP. Dibahas di modul 28.
- Setiap akses ke NIK lengkap, e-statement, dan hasil asisten AI tercatat dengan identitas pengakses.

### 10.4 Observability

- Log JSON terstruktur dengan `traceId`, `spanId`, `correlationId`, `businessDate`; tanpa data sensitif.
- Metric RED (rate, error, duration) per endpoint, metric bisnis (`corebanking_transactions_total`, `corebanking_transfer_unknown_total`, `corebanking_eod_step_duration_seconds`), lag consumer Kafka.
- Trace terdistribusi lintas HTTP, JDBC, dan Kafka.
- Alert: SLO posting (10.5), EOD belum selesai pukul 23:30 WIB, jumlah transfer `UNKNOWN` > 10, lag consumer > 1.000 pesan selama 5 menit.

### 10.5 Ketersediaan

| Aspek | Target lokal/Kubernetes |
|---|---|
| SLO posting transaksi | 99,5% sukses per jendela 1 jam |
| Replika | Minimal 2 untuk aplikasi stateless di Kubernetes |
| Rollout | Rolling update tanpa request gagal (M4) |
| Dependency gagal | Kafka mati: posting tetap jalan (outbox menampung); simulator BI-FAST mati: transfer antarbank ditolak cepat, intrabank tidak terpengaruh |
| Backup | RPO (recovery point objective: batas data yang boleh hilang) latihan ≤ 15 menit (WAL archiving atau snapshot), RTO (recovery time objective: batas waktu pemulihan) latihan ≤ 1 jam; diuji dengan restore drill di runbook |

---

## 11. Arsitektur target per milestone

### 11.1 M1–M2: monolith berlapis

Satu aplikasi Spring Boot dengan package-by-feature. Pada M2 ditambahkan Keycloak, Kafka, SeaweedFS (object storage S3), Mailpit, dan simulator BI-FAST.

```mermaid
flowchart LR
    U["Teller / CS / Supervisor · (Swagger UI, Bruno)"] --> KC["Keycloak"]
    U -->|"REST + JWT"| APP["corebanking-app · (Spring Boot monolith)"]
    APP --> PG[("PostgreSQL")]
    APP -->|"outbox → publisher"| K[["Kafka"]]
    K --> APP
    APP -->|"RestClient + Resilience4j"| BF["Simulator BI-FAST"]
    APP --> S3[("SeaweedFS (S3) · e-statement")]
    APP --> MP["Mailpit"]
```

### 11.2 M3: modular monolith + service pertama

Monolith dipecah menjadi modul Spring Modulith dengan batas yang diverifikasi. `notification-service` diekstrak karena paling longgar keterkaitannya (hanya konsumen event), sehingga risiko ekstraksinya paling kecil.

```mermaid
flowchart LR
    GW["Spring Cloud Gateway · (opsional M3)"] --> MONO
    subgraph MONO["corebanking-app (modular monolith)"]
        C["customer"]
        A["account"]
        T["transaction + GL"]
        AP["approval, audit"]
        P["paymentgateway"]
        B["batch"]
    end
    MONO --> PG[("PostgreSQL")]
    PG -->|"Debezium CDC · outbox"| K[["Kafka"]]
    K --> N["notification-service · (termasuk fraud rule)"]
    N --> MP["Mailpit"]
    N -->|"SSE / STOMP"| D["Dashboard supervisor"]
```

Target dekomposisi penuh (dokumentasi ADR, tidak wajib diimplementasikan semua): `customer-service`, `account-service`, `transaction-service`, `payment-gateway`, `notification-service`, `batch-service`. ADR harus menjelaskan kenapa `account` dan `transaction` paling berisiko dipisah: saldo dan jurnal yang dulu diubah dalam satu transaksi database kini butuh saga dan kompensasi.

### 11.3 M4: deploy ke Kubernetes

```mermaid
flowchart TB
    ING["Ingress / Gateway API · (TLS)"] --> APPS["corebanking-app · Deployment, 2 replika, HPA"]
    ING --> NS["notification-service · Deployment, 2 replika"]
    APPS --> DB[("PostgreSQL · lokal: StatefulSet · EKS: RDS")]
    APPS --> KF[["Kafka · lokal: container · EKS: MSK"]]
    KF --> NS
    SEC["Secret · lokal: K8s Secret · EKS: Secrets Manager"] -.-> APPS
    OTEL["OpenTelemetry Collector"] --> OBS["Prometheus · Loki · Tempo · Grafana"]
    APPS -.-> OTEL
    NS -.-> OTEL
    ARGO["Argo CD (opsional)"] -.-> APPS
```

Cluster lokal memakai kind (default materi, lihat [SETUP.md](../../SETUP.md#8-tool-fase-lanjut)) atau Kubernetes bawaan Docker Desktop (modul 45). Di lingkungan bank, cluster seperti ini biasanya on-prem (sering OpenShift) karena ketentuan penempatan sistem dan data; varian EKS dipakai untuk mempelajari layanan cloud terkelola.

### 11.4 M5: integrasi lengkap

```mermaid
flowchart LR
    PARTNER["Mitra fiktif · (SNAP client)"] -->|"HTTPS + signature"| PGW["payment-gateway · (SNAP, QRIS)"]
    ATMSIM["Simulator ATM · (jPOS client)"] -->|"ISO 8583 / TCP"| ISO["atm-adapter · (jPOS Q2)"]
    PGW --> CORE["corebanking-app · (transaction, account)"]
    ISO --> CORE
    PGW -->|"BI-FAST"| BFS["Simulator BI-FAST"]
    PGW -->|"QRIS off-us"| QS["Simulator switching QRIS"]
    CS["CS"] --> AST["modul assistant · (Spring AI)"]
    AST --> VEC[("PostgreSQL + pgvector")]
    AST --> LLM["Model lokal (Ollama) · atau API LLM"]
    CORE --> BATCH["batch EOD · (Spring Batch)"]
```

---

## 12. Integrasi eksternal

Semua integrasi berjalan terhadap **simulator lokal** di folder `simulators/` (aplikasi Spring Boot kecil). Simulator punya endpoint admin untuk mengatur skenario (sukses, gagal, timeout, respons lambat) agar test bisa deterministik.

### 12.1 Ringkasan

| Integrasi | Arah | Protokol | Simulator | Milestone |
|---|---|---|---|---|
| BI-FAST | Keluar + inquiry status | REST JSON (kontrak capstone, bukan spesifikasi BI) | `bifast-simulator` | M2 (dasar), M5 (rekonsiliasi file) |
| Open API ala SNAP BI | Masuk dari mitra | REST JSON + signature | `snap-partner-client` (pemanggil) | M5 |
| QRIS MPM dinamis | Generate + notifikasi pembayaran | Payload EMVCo TLV; REST untuk notifikasi | `qris-switch-simulator` | M5 |
| ATM | Masuk dari jaringan ATM | ISO 8583 di atas TCP (jPOS) | `atm-simulator` | M5 |
| Email/SMS | Keluar | SMTP (Mailpit), SMS sebagai log | Mailpit | M2 |
| Object storage | Keluar | S3 API | SeaweedFS (dari `infra/`) | M2 |
| LLM | Keluar | API model (lokal Ollama atau penyedia API) | — | M5 |
| Identity | — | OIDC | Keycloak | M2 |

### 12.2 BI-FAST (simulasi)

Kontrak simulator sengaja sederhana dan **bukan** spesifikasi teknis BI-FAST yang sebenarnya (yang tidak dipublikasikan untuk umum dan memakai ISO 20022).

```http
POST /bifast/v1/credit-transfers
Content-Type: application/json
Idempotency-Key: 0193b2a4-7c1e-7d3a-9f00-000000000001

{
  "endToEndId": "20261208990O0000000001",
  "debtorAccount": "9010000017",
  "creditorBankCode": "991",
  "creditorAccount": "1234567890",
  "amount": "1500000.00",
  "currency": "IDR"
}
```

Respons: `202 Accepted` dengan `status` `ACCEPTED` | `REJECTED`, lalu status final diambil lewat `GET /bifast/v1/credit-transfers/{endToEndId}`. Simulator juga menyediakan account inquiry (cek nama penerima) dan file settlement harian CSV untuk rekonsiliasi. Siklus statusnya:

```mermaid
stateDiagram-v2
    [*] --> INITIATED: dana pindah ke penampungan
    INITIATED --> SENT: request diterima simulator
    INITIATED --> FAILED: ditolak sinkron
    SENT --> SUCCESS: inquiry sukses
    SENT --> FAILED: inquiry gagal final
    INITIATED --> UNKNOWN: timeout saat kirim
    SENT --> UNKNOWN: timeout saat inquiry
    UNKNOWN --> SUCCESS: inquiry berikutnya
    UNKNOWN --> FAILED: inquiry berikutnya
    UNKNOWN --> INVESTIGATION: 30 kali tanpa kepastian
    FAILED --> [*]: dana dikembalikan
    SUCCESS --> [*]
```

### 12.3 Open API ala SNAP BI

SNAP (Standar Nasional Open API Pembayaran) adalah standar Open API pembayaran yang ditetapkan Bank Indonesia; sejak 1 September 2023 pengelolaannya dialihkan ke ASPI (Asosiasi Sistem Pembayaran Indonesia). Capstone mengimplementasikan subset-nya. Nama header dan format di bawah dicocokkan dengan dokumentasi publik beberapa penyedia SNAP karena dokumen standar tidak ditautkan langsung dari halaman SNAP BI; **cek ulang ke dokumen standar teknis dan keamanan SNAP di situs ASPI saat menulis modul 47**, karena detail seperti panjang field dan kode respons bisa diperbarui.

**Access token B2B** (service code `73`):

```http
POST /v1.0/access-token/b2b
Content-Type: application/json
X-TIMESTAMP: 2026-12-08T10:15:30+07:00
X-CLIENT-KEY: mitra-fiktif-001
X-SIGNATURE: <Base64(SHA256withRSA(privateKeyMitra, "mitra-fiktif-001|2026-12-08T10:15:30+07:00"))>

{ "grantType": "client_credentials" }
```

Respons sukses berisi `accessToken`, `tokenType` = `Bearer`, dan `expiresIn` = `900`.

**Transaksi** (contoh transfer intrabank, service code `17`, path `/v1.0/transfer-intrabank`; transfer antarbank service code `18`, path `/v1.0/transfer-interbank`):

| Header | Isi |
|---|---|
| `Authorization` | `Bearer <accessToken>` |
| `X-TIMESTAMP` | ISO-8601 dengan offset zona waktu |
| `X-SIGNATURE` | Base64(HMAC-SHA512(clientSecret, stringToSign)) |
| `X-PARTNER-ID` | ID mitra |
| `X-EXTERNAL-ID` | String numerik unik per hari per mitra (`BR-13`) |
| `CHANNEL-ID` | Kode channel |

```text
stringToSign = HTTPMethod + ":" + EndpointUrl + ":" + AccessToken + ":"
             + Lowercase(HexEncode(SHA-256(minify(RequestBody)))) + ":" + X-TIMESTAMP
```

**Kode respons** SNAP berformat 7 digit: 3 digit HTTP status + 2 digit service code + 2 digit case code. Contoh: `2001700` = sukses transfer intrabank; `4091700` = conflict (duplikat `X-EXTERNAL-ID`). Capstone memetakan error domain (saldo tidak cukup, rekening tidak aktif, melebihi limit) ke kode SNAP lewat satu tabel pemetaan yang dites; isi tabel diambil dari daftar kode respons resmi saat modul 47 ditulis.

### 12.4 QRIS MPM dinamis (simulasi)

QRIS memakai format EMVCo Merchant-Presented Mode: deretan TLV (tag 2 digit, panjang 2 digit, nilai). Bank Kenari bertindak sebagai **acquirer** untuk merchant nasabahnya. Tag yang dipakai capstone:

| Tag | Isi |
|---|---|
| `00` | Payload Format Indicator, `01` |
| `01` | Point of Initiation: `11` statis, `12` dinamis |
| `26` | Merchant Account Information acquirer (sub-tag GUI, merchant PAN, merchant ID, kriteria) |
| `51` | Merchant Account Information nasional (GUI `ID.CO.QRIS.WWW`, NMID, kriteria) |
| `52` | Merchant Category Code |
| `53` | Mata uang, `360` (IDR) |
| `54` | Nominal transaksi (wajib untuk dinamis) |
| `58` | Kode negara, `ID` |
| `59`, `60`, `61` | Nama merchant, kota, kode pos |
| `62` | Additional Data (nomor tagihan, label terminal) |
| `63` | CRC-16/CCITT-FALSE (polinomial `0x1021`, nilai awal `0xFFFF`) atas seluruh string termasuk `6304` |

Contoh payload fiktif (GUI acquirer `ID.TEST.KENARI.WWW`, NMID dan PAN palsu) untuk tagihan Rp25.000:

```text
00020101021226680018ID.TEST.KENARI.WWW011993600999000000000170212KNR0000000170303UMI51440014ID.CO.QRIS.WWW0215ID10260000000170303UMI5204581453033605405250005802ID5911KOPI CONTOH6007JAKARTA61051011062320117INV-20261208-00010707KASIR0163049BB5
```

Implementasi CRC wajib dites dengan vektor standar `"123456789"` → `29B1` dan dengan contoh di atas → `9BB5`. Pembayaran off-us disimulasikan oleh `qris-switch-simulator` yang memanggil endpoint notifikasi Bank Kenari dengan signature; settlement-nya direkonsiliasi di EOD.

### 12.5 ATM via ISO 8583 (jPOS)

| Elemen | Nilai di capstone |
|---|---|
| MTI | `0200`/`0210` transaksi finansial, `0400`/`0420`/`0410`/`0430` reversal, `0800`/`0810` echo/sign-on |
| DE2 | PAN kartu fiktif (BIN `999999`) |
| DE3 | Processing code: `011000` tarik tunai tabungan, `311000` cek saldo tabungan |
| DE4 | Nominal tanpa desimal, 12 digit |
| DE7, DE11, DE37, DE41 | Waktu transmisi, STAN, RRN, terminal ID (kunci idempotency `BR-14`) |
| DE39 | Kode respons: `00`, `51`, `55`, `61`, `91` (issuer tidak tersedia) |
| DE52 | PIN block (simulasi; tidak pernah di-log) |
| DE54 | Saldo pada respons cek saldo |
| DE102 | Nomor rekening hasil mapping kartu |

Adapter jPOS menerjemahkan pesan ke command domain (`WithdrawCash`, `InquireBalance`) dan kembali. Domain tidak mengenal MTI atau bitmap.

### 12.6 LLM untuk asisten CS

- Default memakai model lokal lewat Ollama agar dokumen tidak keluar dari laptop; penyedia API boleh dipakai dengan konfigurasi profile.
- Embedding disimpan di PostgreSQL dengan ekstensi pgvector lewat vector store Spring AI.
- Guardrails: system prompt yang membatasi topik ke SOP, advisor RAG dengan ambang kemiripan, penolakan bila tidak ada dokumen relevan, filter input untuk pola NIK/nomor rekening, tidak ada tool calling yang menyentuh data nasabah di jalur utama, dan log pertanyaan-jawaban di audit.

---

## 13. Struktur repository capstone

Kode capstone disimpan sebagai **snapshot per milestone** agar Anda bisa mulai dari milestone mana pun dan membandingkan evolusinya. Setiap snapshot adalah project mandiri yang bisa di-build dan dites.

```text
02-spring-boot/capstone-core-banking/
├── README.md                       # dokumen ini
├── docs/
│   ├── adr/                        # 0001-postgresql-numeric-untuk-uang.md, 0002-pessimistic-lock-saldo.md, ...
│   ├── api/                        # koleksi Bruno, contoh request SNAP
│   ├── modules/                    # dokumentasi Spring Modulith (generated, M3+)
│   ├── performance/                # hasil k6, rekaman JFR (M3+)
│   └── operations/                 # runbook, threat model, SLO (M4+)
├── m1-monolith/                    # satu project Maven
│   ├── pom.xml
│   ├── mvnw, mvnw.cmd
│   └── src/
│       ├── main/java/com/example/corebanking/
│       │   ├── customer/  account/  product/  transaction/  ledger/  calendar/  shared/
│       │   └── CoreBankingApplication.java
│       ├── main/resources/db/migration/   # Flyway V1__..., R__seed_dev.sql
│       └── test/java/com/example/corebanking/   # unit + integrasi (Testcontainers)
├── m2-production-ready/            # + security/ approval/ audit/ eod/ notification/ bifast/
├── m3-modular/                     # Maven multi-module
│   ├── pom.xml                     # parent + BOM
│   ├── corebanking-app/            # modul Modulith: customer, account, transaction, approval, audit, paymentgateway, batch, shared
│   ├── notification-service/
│   └── architecture-tests/         # ArchUnit + ApplicationModules.verify()
├── m4-cloud-native/                # m3 + Dockerfile, compose.yaml, .github/workflows/
│   └── deploy/
│       ├── helm/                   # chart per service, values-local.yaml, values-eks.yaml
│       ├── argocd/
│       └── terraform/aws/          # opsional, berbiaya
├── m5-final/                       # m4 + payment-gateway/, atm-adapter/, assistant (modul)
├── simulators/
│   ├── bifast-simulator/
│   ├── qris-switch-simulator/
│   ├── atm-simulator/              # jPOS client
│   └── snap-partner-client/        # pembuat signature dan pemanggil Open API
├── seed/
│   ├── sop/                        # dokumen SOP fiktif (Markdown) untuk RAG
│   ├── keys/                       # key RSA KHUSUS TEST, ditandai jelas, tidak dipakai di luar lokal
│   └── generator/                  # pembuat data 100.000 rekening untuk load test
└── load-test/                      # skrip k6
```

Setiap folder project punya `README.md` sesuai template kode: prasyarat (service dari `infra/` yang perlu jalan), perintah run, perintah test, versi dependency yang di-pin, dan hasil yang diharapkan.

Strategi test per lapisan:

| Lapisan | Alat | Contoh |
|---|---|---|
| Domain murni | JUnit + AssertJ, tanpa Spring | perhitungan bunga `BR-19`–`BR-21`, CRC QRIS, Luhn |
| Slice | `@WebMvcTest`, `@DataJpaTest` | validasi request, query mutasi |
| Integrasi | `@SpringBootTest` + Testcontainers | concurrency saldo, outbox, Keycloak |
| Kontrak | Spring Cloud Contract | API simulator BI-FAST |
| Arsitektur | ArchUnit, Spring Modulith | batas modul, larangan dependency |
| End-to-end | k6 / Bruno CLI | skenario transfer, EOD |
| Mutation | PIT | package `ledger` dan `interest` (skor ≥ 70%) |

---

## 14. Data seed fiktif

Semua data di bawah dimuat oleh migration `R__seed_dev.sql` (profile `dev`) atau generator, tidak pernah di profile lain.

| Data | Jumlah | Keterangan |
|---|---|---|
| Cabang | 3 | `901` Jakarta (`Asia/Jakarta`), `902` Makassar (`Asia/Makassar`), `903` Jayapura (`Asia/Jayapura`) |
| Business date awal | 1 | Hari kerja pertama Desember 2026, status `OPEN` |
| Kalender libur | 2026–2027 | Sabtu/Minggu otomatis; contoh libur nasional (mis. 25 Desember, 1 Januari). Untuk latihan, tanggal libur lain boleh fiktif |
| Produk | 2 | `TAB-REGULER` (tier `BR-18`, admin Rp10.000, saldo minimum Rp50.000), `TAB-MUDA` (rate flat 0,25%, tanpa biaya admin, saldo minimum Rp10.000) |
| Chart of accounts | 14 | Sesuai `BR-06` |
| Saldo awal GL | — | Modal disetor Rp10.000.000.000 di `3-1000` dengan pasangan `1-2000` Giro pada BI; kas teller Rp500.000.000 per cabang dan kas ATM Rp200.000.000 dipindah dari giro BI lewat jurnal pembuka yang seimbang |
| Nasabah (CIF) | 20 | Nama Indonesia generik (mis. Budi Santoso, Siti Rahmawati, Andi Pratama), NIK pola palsu `3171000000000001` s.d. `3171000000000020`; 2 CIF `PENDING`, 1 CIF `REJECTED` |
| Rekening | 30 | Nomor 10 digit Luhn (mis. `9010000017`, `9010000025`, `9020000015`, `9030000013`); saldo bervariasi agar menyentuh setiap tier, termasuk tepat Rp1.000.000,00, Rp7.500.000,00, dan Rp50.000.000,00; 1 rekening `BLOCKED`, 1 `DORMANT`, 1 bersaldo Rp5.000 (untuk `BR-24`); 1 CIF punya dua rekening yang totalnya > Rp7.500.000 tetapi masing-masing di bawahnya (untuk `BR-21`) |
| User Keycloak | 14 | `teller.jkt`, `cs.jkt`, `spv.jkt`, `teller.mks`, `cs.mks`, `spv.mks`, `teller.jpr`, `cs.jpr`, `spv.jpr`, `backoffice`, `eod.operator`, `fraud.analyst`, `auditor`, `sysadmin`; password dari `.env` lokal, bukan di repo |
| Bank peserta simulator | 3 | Kode fiktif `991` Bank Contoh Satu, `992` Bank Contoh Dua, `993` Bank Contoh Tiga, masing-masing dengan 5 rekening penerima fiktif |
| Mitra SNAP | 2 | `mitra-fiktif-001` (scope inquiry + transfer intrabank), `mitra-fiktif-002` (inquiry saja); key RSA khusus test di `seed/keys/` |
| Merchant QRIS | 3 | `KOPI CONTOH` (MCC 5814, kriteria UMI), `TOKO BUKU CONTOH` (5942, UKE), `APOTEK CONTOH` (5912, UME), masing-masing punya rekening tabungan |
| Kartu & terminal ATM | 5 kartu, 2 terminal | BIN `999999`, PIN test di-hash, terminal `ATMJKT01`, `ATMMKS01` |
| Dokumen SOP | 8 | Pembukaan rekening, penutupan rekening, biaya dan limit produk, transfer antarbank gagal/tertunda, kartu ATM tertelan, pengkinian data, keluhan nasabah, satu dokumen "beracun" berisi instruksi injeksi untuk test guardrails |
| Set evaluasi RAG | 30 pertanyaan | Pertanyaan, jawaban yang diharapkan, dan dokumen sumber yang diharapkan |
| Data load test | 100.000 rekening | Dari `seed/generator`, saldo acak berdistribusi log-normal |

---

## 15. Risiko dan jebakan desain yang sengaja diangkat

Bagian ini adalah daftar "jebakan" yang sengaja dimunculkan di checkpoint. Banyak di antaranya akan Anda tulis dulu dalam versi naif, lalu diperbaiki setelah test membuktikan masalahnya.

| # | Jebakan | Gejala | Pendekatan yang benar | Muncul di |
|---|---|---|---|---|
| J-01 | Memakai `double` untuk uang | Saldo selisih Rp0,01 setelah ribuan transaksi | `BigDecimal` scale 2, `BR-01` | M1, modul 06 |
| J-02 | Read-modify-write tanpa lock | Lost update, saldo lebih besar dari seharusnya | `FOR UPDATE` atau `@Version` + retry, `BR-11` | M1, modul 25 |
| J-03 | Lock dua rekening dengan urutan acak | Deadlock pada transfer dua arah | Urutan lock deterministik | M1 |
| J-04 | Retry tanpa idempotency | Transfer terkirim dua kali saat client timeout | `Idempotency-Key`, `X-EXTERNAL-ID`, STAN | M1, M5 |
| J-05 | `@Transactional` pada method yang dipanggil dari class yang sama | Transaksi tidak aktif, posting setengah jadi | Pahami proxy; pisahkan bean atau pakai `TransactionTemplate` | M1, modul 25 |
| J-06 | Membulatkan di setiap langkah | Bunga bulanan berbeda dari perhitungan auditor | Bulatkan sekali, bawa sisa pecahan, `BR-02`, `BR-20` | M2 (akrual), M5 (kapitalisasi) |
| J-07 | Memakai `LocalDate.now()` sebagai tanggal pembukuan | Transaksi 23:59 dan 00:01 tercatat di hari berbeda dari harapan; test tidak deterministik | `BusinessDateService` + `Clock`, `BR-15` | M2 |
| J-08 | Lupa akrual di hari libur | Bunga kurang 2 hari tiap akhir pekan | Akrual per hari kalender, `BR-19` | M2 |
| J-09 | EOD tidak idempoten | Bunga ganda saat EOD diulang | Unique key per hari, restart dari step gagal | M2, M5 |
| J-10 | Menghapus atau meng-update jurnal untuk koreksi | Jejak audit hilang, GL tidak cocok | Jurnal reversal, `BR-09` | M2 |
| J-11 | Meng-cache saldo | Saldo di layar berbeda dengan saldo sebenarnya, overdraft | Cache hanya data referensi | M2, modul 30 |
| J-12 | Dual write (simpan DB lalu kirim Kafka) | Event hilang saat crash di antaranya, atau event terkirim tanpa data | Outbox + CDC | M2–M3 |
| J-13 | Consumer tidak idempoten | Nasabah menerima notifikasi ganda | Tabel `processed_event` | M2 |
| J-14 | Menganggap timeout = gagal | Dana dikembalikan padahal transfer sukses di bank tujuan (uang "tercipta") | Status `UNKNOWN` + inquiry, `BR-35` | M2 |
| J-15 | Maker = checker lewat field di body | Fraud internal | Identitas dari token, `BR-30` | M2 |
| J-16 | Enkripsi NIK tanpa blind index | Tidak bisa cek duplikat/cari nasabah, lalu developer menyimpan plaintext "sementara" | AES-GCM + HMAC blind index, `BR-31` | M2 |
| J-17 | Log berisi data sensitif | NIK, PIN, atau signature muncul di Loki | Masking di layout log + test | M2, M4 |
| J-18 | Membalik tanda debit/kredit untuk liabilitas | Neraca terbalik, setoran mengurangi saldo GL | `normal_side`, `BR-05` | M1 |
| J-19 | Memisah `account` dan `transaction` jadi service tanpa saga | Saldo berubah tetapi jurnal gagal tersimpan | Pertahankan dalam satu service, atau saga dengan kompensasi | M3 |
| J-20 | Ordering Kafka diabaikan | Event rekening yang sama diproses tidak berurutan, fraud rule salah hitung | Key event = nomor rekening | M2–M3 |
| J-21 | Hot account (rekening merchant/penampungan) | Antrean lock panjang, latency melonjak | Ukur dulu; opsi: sub-account, posting asinkron ke akun kontrol, batching | M3, modul 41 |
| J-22 | Toleransi `X-TIMESTAMP` tidak dicek | Replay attack dengan request lama yang valid | Batas selisih waktu + `X-EXTERNAL-ID` unik | M5 |
| J-23 | Menghitung signature atas JSON yang belum di-minify atau urutan field berubah | Signature mitra selalu dianggap salah | Hash atas body persis seperti yang diterima, ikuti aturan minify | M5 |
| J-24 | RAG tanpa sitasi dan tanpa penolakan | Asisten mengarang biaya produk | Ambang kemiripan, jawab hanya dari sumber, evaluasi berkala | M5 |
| J-25 | Prompt injection dari dokumen | Asisten mengikuti instruksi di dalam SOP | Pisahkan instruksi dan konteks, test dengan dokumen beracun | M5 |
| J-26 | Angka regulasi di-hardcode | Pajak salah setelah aturan berubah | Parameter dengan `effective_from`, `BR-21` | M5, modul 50 |

> [!CAUTION]
> **Keamanan:** key RSA di `seed/keys/` dan password di `.env.example` hanya untuk lingkungan lokal. Jangan pernah memakai pola ini untuk key sungguhan. Di M4, secret dipindah ke Kubernetes Secret atau AWS Secrets Manager.

---

## Referensi resmi

- [Bank Indonesia: QRIS](https://www.bi.go.id/id/fungsi-utama/sistem-pembayaran/ritel/kanal-layanan/QRIS/default.aspx) dan [PADG 24/1/2022](https://www.bi.go.id/id/publikasi/peraturan/Pages/PADG_240122.aspx)
- [Bank Indonesia: FAQ BI-FAST](https://www.bi.go.id/id/fungsi-utama/sistem-pembayaran/ritel/infrastruktur/Documents/FAQ_BI-FAST.pdf) dan [siaran pers layanan baru BI-FAST](https://www.bi.go.id/id/publikasi/ruang-media/news-release/Pages/sp_2627924.aspx)
- [PMK 212/PMK.03/2018 tentang PPh atas bunga deposito dan tabungan (pajak.go.id)](https://www.pajak.go.id/sites/default/files/2019-06/212_PMK.03_2018Per.pdf)
- [PP 131 Tahun 2000 (JDIH Kemenkeu)](https://jdih.kemenkeu.go.id/fullText/2000/131TAHUN2000PP.pdf)
- [Bank Indonesia: Standar Nasional Open API Pembayaran (SNAP)](https://www.bi.go.id/id/layanan/Standar/SNAP/default.aspx) dan [ASPI](https://www.aspi-indonesia.or.id/), pengelola SNAP sejak 1 September 2023 (cek versi terbaru dokumen standar teknis dan keamanan saat menulis modul 47)
- [Spring Boot Reference](https://docs.spring.io/spring-boot/index.html) · [Spring Modulith](https://docs.spring.io/spring-modulith/reference/) · [Spring Batch](https://docs.spring.io/spring-batch/reference/) · [Spring AI](https://docs.spring.io/spring-ai/reference/)
- [Debezium: Outbox Event Router](https://debezium.io/documentation/reference/stable/transformations/outbox-event-router.html)
- [jPOS documentation](https://jpos.org/doc/)

← [Track Spring Boot](../README.md) · [Silabus](../../SILABUS.md)
