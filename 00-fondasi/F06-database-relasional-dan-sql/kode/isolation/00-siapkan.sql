-- File: kode/isolation/00-siapkan.sql
-- Jalankan sekali sebelum SETIAP skenario, dari satu sesi saja.

SET search_path TO toko;

DROP TABLE IF EXISTS demo_stock, demo_shifts;

CREATE TABLE demo_stock (
    book_id integer PRIMARY KEY,
    stock   integer NOT NULL CHECK (stock >= 0)
);
INSERT INTO demo_stock VALUES (1, 10), (2, 5);

CREATE TABLE demo_shifts (
    staff_name text    PRIMARY KEY,
    on_duty    boolean NOT NULL
);
INSERT INTO demo_shifts VALUES ('Budi', true), ('Siti', true);
