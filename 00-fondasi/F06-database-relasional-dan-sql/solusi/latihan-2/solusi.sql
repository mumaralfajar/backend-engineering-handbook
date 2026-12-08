-- File: solusi/latihan-2/solusi.sql
-- Jalankan setelah kode/latihan-2-data.sql.

SET search_path TO toko;

DROP TABLE IF EXISTS purchase_order_lines, purchase_orders, suppliers;

CREATE TABLE suppliers (
    code text PRIMARY KEY,
    name text NOT NULL,
    city text NOT NULL
);

CREATE TABLE purchase_orders (
    po_no         text PRIMARY KEY,
    po_date       date NOT NULL,
    supplier_code text NOT NULL REFERENCES suppliers (code)
);

CREATE TABLE purchase_order_lines (
    po_no     text          NOT NULL REFERENCES purchase_orders (po_no) ON DELETE CASCADE,
    book_id   integer       NOT NULL REFERENCES books (id),
    quantity  integer       NOT NULL CHECK (quantity > 0),
    unit_cost numeric(12,2) NOT NULL CHECK (unit_cost > 0),
    PRIMARY KEY (po_no, book_id)
);

BEGIN;
INSERT INTO suppliers
SELECT DISTINCT supplier_code, supplier_name, supplier_city FROM purchase_sheet;

INSERT INTO purchase_orders
SELECT DISTINCT po_no, po_date, supplier_code FROM purchase_sheet;

INSERT INTO purchase_order_lines
SELECT po_no, book_id, quantity, unit_cost FROM purchase_sheet;
COMMIT;
