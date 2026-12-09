-- Data muatan fiktif untuk latihan EXPLAIN: 2.000 nasabah, 2.000 rekening, 200.000 mutasi.
-- Aman dijalankan ulang. Nama tabel tanpa schema: atur search_path lebih dulu.
-- Jangan jalankan di database selain database belajar.
INSERT INTO branches (id, code, name, city, timezone, created_at)
VALUES (9001, 'LOAD-01', 'Cabang Data Muatan', 'Jakarta Pusat', 'Asia/Jakarta', TIMESTAMPTZ '2025-01-01T00:00:00Z')
ON CONFLICT DO NOTHING;

INSERT INTO customers (id, cif_number, nik, full_name, kyc_status, created_at)
SELECT md5('load-customer-' || n)::uuid,
       'CIF-9' || lpad(n::text, 7, '0'),
       '9999' || lpad(n::text, 12, '0'),
       'Nasabah Muatan ' || n,
       'VERIFIED',
       TIMESTAMPTZ '2025-01-01T00:00:00Z'
FROM generate_series(1, 2000) AS n
ON CONFLICT DO NOTHING;

INSERT INTO accounts (id, account_number, customer_id, branch_id, product_type, currency, balance, status,
                      opened_at, updated_at)
SELECT md5('load-account-' || n)::uuid,
       '80' || lpad(n::text, 8, '0'),
       md5('load-customer-' || n)::uuid,
       9001,
       'SAVINGS',
       'IDR',
       0.00,
       'ACTIVE',
       TIMESTAMPTZ '2025-01-01T00:00:00Z',
       TIMESTAMPTZ '2025-01-01T00:00:00Z'
FROM generate_series(1, 2000) AS n
ON CONFLICT DO NOTHING;

INSERT INTO account_entries (id, account_id, posted_at, direction, amount, description, reference_number)
SELECT md5('load-entry-' || n)::uuid,
       md5('load-account-' || (1 + n % 2000))::uuid,
       TIMESTAMPTZ '2025-01-01T00:00:00Z' + n * INTERVAL '2 minutes',
       CASE WHEN (n / 2000) % 2 = 0 THEN 'CREDIT' ELSE 'DEBIT' END,
       10000.00,
       'Mutasi muatan',
       'LOAD-' || n
FROM generate_series(1, 200000) AS n
ON CONFLICT DO NOTHING;

ANALYZE branches;
ANALYZE customers;
ANALYZE accounts;
ANALYZE account_entries;
