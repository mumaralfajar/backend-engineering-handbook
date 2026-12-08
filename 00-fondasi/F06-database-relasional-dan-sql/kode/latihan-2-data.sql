-- File: kode/latihan-2-data.sql
-- Bahan Latihan 2: lembar pembelian stok yang belum ternormalisasi.

SET search_path TO toko;

DROP TABLE IF EXISTS purchase_sheet;
CREATE TABLE purchase_sheet (
    po_no         text,
    po_date       date,
    supplier_code text,
    supplier_name text,
    supplier_city text,
    book_id       integer,
    book_title    text,
    quantity      integer,
    unit_cost     numeric(12,2)
);

INSERT INTO purchase_sheet VALUES
    ('PO-01', '2026-10-01', 'SUP-A', 'Pemasok Contoh Satu', 'Bandung',  1, 'Dasar Pemrograman',  10, 60000.00),
    ('PO-01', '2026-10-01', 'SUP-A', 'Pemasok Contoh Satu', 'Bandung',  2, 'SQL untuk Pemula',    5, 52000.00),
    ('PO-02', '2026-10-15', 'SUP-B', 'Pemasok Contoh Dua',  'Surabaya', 6, 'Hujan di Kota Lama', 20, 30000.00),
    ('PO-03', '2026-11-02', 'SUP-A', 'Pemasok Contoh Satu', 'Bandung',  2, 'SQL untuk Pemula',    8, 55000.00);
