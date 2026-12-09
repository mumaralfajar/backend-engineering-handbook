-- Repeatable dev seed idempoten (hanya dimuat di profil dev & test, tidak di production)
INSERT INTO branches (id, code, name, city, timezone, created_at)
VALUES
    (1, 'JKT-01', 'Cabang Utama Jakarta Pusat', 'Jakarta Pusat', 'Asia/Jakarta', TIMESTAMPTZ '2026-01-05T02:00:00Z'),
    (2, 'MKS-01', 'Cabang Regional Makassar', 'Makassar', 'Asia/Makassar', TIMESTAMPTZ '2026-01-05T02:00:00Z')
ON CONFLICT (code) DO NOTHING;

-- last_value ikut dibandingkan agar sequence tidak pernah mundur saat skrip dijalankan ulang.
SELECT setval('branches_seq', GREATEST(
    (SELECT COALESCE(MAX(id), 1) FROM branches),
    (SELECT last_value FROM branches_seq),
    51), true);

INSERT INTO customers (id, cif_number, nik, full_name, kyc_status, created_at)
VALUES
    ('01950100-0000-7000-8000-000000000001', 'CIF-20260001', '3171000000000001', 'Budi Santoso', 'VERIFIED', TIMESTAMPTZ '2026-01-10T03:00:00Z'),
    ('01950100-0000-7000-8000-000000000002', 'CIF-20260002', '7371000000000002', 'Siti Rahmawati', 'VERIFIED', TIMESTAMPTZ '2026-01-11T04:00:00Z')
ON CONFLICT (cif_number) DO NOTHING;

INSERT INTO accounts (
    id,
    account_number,
    customer_id,
    branch_id,
    product_type,
    currency,
    balance,
    daily_transfer_limit,
    status,
    opened_at,
    updated_at
)
VALUES
    (
        '01950200-0000-7000-8000-000000000001',
        '9010000017',
        '01950100-0000-7000-8000-000000000001',
        1,
        'SAVINGS',
        'IDR',
        15000000.00,
        25000000.00,
        'ACTIVE',
        TIMESTAMPTZ '2026-01-10T03:05:00Z',
        TIMESTAMPTZ '2026-01-10T03:05:00Z'
    ),
    (
        '01950200-0000-7000-8000-000000000002',
        '9020000015',
        '01950100-0000-7000-8000-000000000002',
        2,
        'GIRO',
        'IDR',
        8500000.00,
        50000000.00,
        'ACTIVE',
        TIMESTAMPTZ '2026-01-11T04:10:00Z',
        TIMESTAMPTZ '2026-01-11T04:10:00Z'
    )
ON CONFLICT (account_number) DO NOTHING;

INSERT INTO digital_services (code, name)
VALUES
    ('E_STATEMENT', 'Rekening koran elektronik'),
    ('MOBILE_BANKING', 'Mobile banking'),
    ('SMS_NOTIFICATION', 'Notifikasi SMS')
ON CONFLICT (code) DO NOTHING;

INSERT INTO account_services (account_id, service_code)
VALUES
    ('01950200-0000-7000-8000-000000000001', 'E_STATEMENT'),
    ('01950200-0000-7000-8000-000000000001', 'MOBILE_BANKING'),
    ('01950200-0000-7000-8000-000000000002', 'E_STATEMENT')
ON CONFLICT (account_id, service_code) DO NOTHING;

INSERT INTO customer_contacts (id, customer_id, contact_type, contact_value)
VALUES
    ('01950300-0000-7000-8000-000000000001', '01950100-0000-7000-8000-000000000001', 'EMAIL', 'budi.santoso@example.com'),
    ('01950300-0000-7000-8000-000000000002', '01950100-0000-7000-8000-000000000001', 'PHONE', '+620000000001'),
    ('01950300-0000-7000-8000-000000000003', '01950100-0000-7000-8000-000000000002', 'EMAIL', 'siti.rahmawati@example.com')
ON CONFLICT (id) DO NOTHING;

-- Untuk tiap rekening, total CREDIT dikurangi total DEBIT sama dengan saldonya.
INSERT INTO account_entries (id, account_id, posted_at, direction, amount, description, reference_number)
VALUES
    ('01950400-0000-7000-8000-000000000001', '01950200-0000-7000-8000-000000000001',
     TIMESTAMPTZ '2026-01-10T03:05:00Z', 'CREDIT', 20000000.00, 'Setoran awal', 'TRX-SEED-0001'),
    ('01950400-0000-7000-8000-000000000002', '01950200-0000-7000-8000-000000000001',
     TIMESTAMPTZ '2026-02-02T01:15:00Z', 'DEBIT', 3000000.00, 'Tarik tunai', 'TRX-SEED-0002'),
    ('01950400-0000-7000-8000-000000000003', '01950200-0000-7000-8000-000000000001',
     TIMESTAMPTZ '2026-02-28T17:30:00Z', 'DEBIT', 2000000.00, 'Transfer keluar', 'TRX-SEED-0003'),
    ('01950400-0000-7000-8000-000000000004', '01950200-0000-7000-8000-000000000002',
     TIMESTAMPTZ '2026-01-11T04:10:00Z', 'CREDIT', 8500000.00, 'Setoran awal', 'TRX-SEED-0004')
ON CONFLICT (id) DO NOTHING;
