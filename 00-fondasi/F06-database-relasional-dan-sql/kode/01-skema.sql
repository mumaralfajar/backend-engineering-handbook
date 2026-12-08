-- File: kode/01-skema.sql
-- Skema toko buku fiktif. Aman dijalankan ulang: schema "toko" dihapus lalu dibuat lagi.

DROP SCHEMA IF EXISTS toko CASCADE;
CREATE SCHEMA toko;
SET search_path TO toko;

CREATE TABLE categories (
    id   integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name text    NOT NULL UNIQUE
);

CREATE TABLE books (
    id          integer       GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    category_id integer       NOT NULL REFERENCES categories (id),
    title       text          NOT NULL,
    price       numeric(12,2) NOT NULL CHECK (price > 0),
    stock       integer       NOT NULL CHECK (stock >= 0)
);

CREATE TABLE customers (
    id    integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name  text    NOT NULL,
    email text    NOT NULL UNIQUE,
    city  text    -- boleh NULL: belum diisi
);

CREATE TABLE orders (
    id          integer     GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    customer_id integer     NOT NULL REFERENCES customers (id),
    status      text        NOT NULL CHECK (status IN ('PENDING', 'PAID', 'CANCELLED')),
    created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE order_items (
    order_id   integer       NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
    book_id    integer       NOT NULL REFERENCES books (id),
    quantity   integer       NOT NULL CHECK (quantity > 0),
    unit_price numeric(12,2) NOT NULL CHECK (unit_price > 0),  -- harga saat transaksi
    PRIMARY KEY (order_id, book_id)
);

-- PostgreSQL tidak otomatis membuat index untuk kolom foreign key.
CREATE INDEX books_category_id_idx   ON books (category_id);
CREATE INDEX orders_customer_id_idx  ON orders (customer_id);
CREATE INDEX order_items_book_id_idx ON order_items (book_id);
