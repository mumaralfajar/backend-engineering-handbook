-- File: kode/05-normalisasi.sql
-- Memakai temporary table: otomatis hilang saat sesi psql ditutup.

DROP TABLE IF EXISTS sheet, lines_1nf, nf_books, nf_customers, nf_orders, nf_order_lines;

-- Bentuk "lembar Excel": satu sel berisi banyak nilai
CREATE TEMP TABLE sheet (
    order_no       text,
    customer_email text,
    customer_name  text,
    customer_city  text,
    items          text
);

INSERT INTO sheet VALUES
    ('P-001', 'budi@example.com', 'Budi Santoso', 'Bandung',  'B1 Dasar Pemrograman x1; B2 SQL untuk Pemula x1'),
    ('P-002', 'siti@example.com', 'Siti Rahayu',  'Surabaya', 'B2 SQL untuk Pemula x2'),
    ('P-003', 'budi@example.com', 'Budi Santoso', 'Bandung',  'B3 Arsitektur Backend x1');

-- 1NF: satu sel satu nilai, satu baris per buku dalam pesanan
CREATE TEMP TABLE lines_1nf (
    order_no       text,
    book_code      text,
    customer_email text    NOT NULL,
    customer_name  text    NOT NULL,
    customer_city  text    NOT NULL,
    book_title     text    NOT NULL,
    quantity       integer NOT NULL,
    PRIMARY KEY (order_no, book_code)
);

INSERT INTO lines_1nf VALUES
    ('P-001', 'B1', 'budi@example.com', 'Budi Santoso', 'Bandung',  'Dasar Pemrograman',  1),
    ('P-001', 'B2', 'budi@example.com', 'Budi Santoso', 'Bandung',  'SQL untuk Pemula',   1),
    ('P-002', 'B2', 'siti@example.com', 'Siti Rahayu',  'Surabaya', 'SQL untuk Pemula',   2),
    ('P-003', 'B3', 'budi@example.com', 'Budi Santoso', 'Bandung',  'Arsitektur Backend', 1);

-- Update anomaly: Budi pindah kota, tetapi hanya baris satu pesanan yang diubah
BEGIN;
UPDATE lines_1nf SET customer_city = 'Bogor' WHERE order_no = 'P-001';

SELECT DISTINCT customer_name, customer_city
FROM lines_1nf
WHERE customer_email = 'budi@example.com'
ORDER BY customer_city;
ROLLBACK;

-- 2NF: judul hanya bergantung pada book_code, data pelanggan hanya pada order_no
CREATE TEMP TABLE nf_books (
    book_code  text PRIMARY KEY,
    book_title text NOT NULL
);
INSERT INTO nf_books SELECT DISTINCT book_code, book_title FROM lines_1nf;

-- 3NF: nama dan kota bergantung pada pelanggan, bukan pada pesanan
CREATE TEMP TABLE nf_customers (
    customer_email text PRIMARY KEY,
    customer_name  text NOT NULL,
    customer_city  text NOT NULL
);
INSERT INTO nf_customers
SELECT DISTINCT customer_email, customer_name, customer_city FROM lines_1nf;

CREATE TEMP TABLE nf_orders (
    order_no       text PRIMARY KEY,
    customer_email text NOT NULL REFERENCES nf_customers
);
INSERT INTO nf_orders SELECT DISTINCT order_no, customer_email FROM lines_1nf;

CREATE TEMP TABLE nf_order_lines (
    order_no  text    REFERENCES nf_orders,
    book_code text    REFERENCES nf_books,
    quantity  integer NOT NULL CHECK (quantity > 0),
    PRIMARY KEY (order_no, book_code)
);
INSERT INTO nf_order_lines SELECT order_no, book_code, quantity FROM lines_1nf;

-- Data semula bisa disusun kembali dengan JOIN
SELECT o.order_no, c.customer_name, c.customer_city, b.book_title, l.quantity
FROM nf_order_lines l
JOIN nf_orders o    USING (order_no)
JOIN nf_customers c USING (customer_email)
JOIN nf_books b     USING (book_code)
ORDER BY o.order_no, b.book_code;
