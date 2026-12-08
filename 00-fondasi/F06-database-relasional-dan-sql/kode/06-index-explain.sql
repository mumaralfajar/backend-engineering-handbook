-- File: kode/06-index-explain.sql
-- Membuat 200.000 baris riwayat pergerakan stok, lalu membandingkan query plan.

SET search_path TO toko;
SET max_parallel_workers_per_gather = 0;  -- hanya agar plan lebih mudah dibaca

DROP TABLE IF EXISTS stock_movements;
CREATE TABLE stock_movements (
    id             integer     GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    book_id        integer     NOT NULL,   -- tanpa foreign key: data uji performa
    warehouse_code text        NOT NULL,
    moved_at       timestamptz NOT NULL,
    quantity       integer     NOT NULL
);

INSERT INTO stock_movements (book_id, warehouse_code, moved_at, quantity)
SELECT g % 5000 + 1,
       CASE WHEN g % 100 = 0 THEN 'MKS'   -- gudang kecil: 1% baris
            WHEN g % 2 = 0 THEN 'SBY'
            ELSE 'JKT'
       END,
       timestamptz '2026-01-01 00:00:00+00' + g * interval '2 minutes',
       CASE WHEN g % 4 = 0 THEN -1 ELSE 2 END
FROM generate_series(1, 200000) AS g;

ANALYZE stock_movements;  -- perbarui statistik untuk planner

-- Plan 1: tanpa index yang cocok
EXPLAIN (ANALYZE, BUFFERS OFF)
SELECT moved_at, quantity
FROM stock_movements
WHERE book_id = 42
ORDER BY moved_at DESC
LIMIT 5;

CREATE INDEX stock_movements_book_time_idx
    ON stock_movements (book_id, moved_at);

-- Plan 2: query yang sama, setelah ada index
EXPLAIN (ANALYZE, BUFFERS OFF)
SELECT moved_at, quantity
FROM stock_movements
WHERE book_id = 42
ORDER BY moved_at DESC
LIMIT 5;

CREATE INDEX stock_movements_moved_at_idx ON stock_movements (moved_at);

-- Plan 3: function pada kolom membuat index biasa tidak terpakai
EXPLAIN (COSTS OFF)
SELECT count(*)
FROM stock_movements
WHERE (moved_at AT TIME ZONE 'UTC')::date = date '2026-03-01';

-- Plan 4: kondisi rentang yang setara bisa memakai index
EXPLAIN (COSTS OFF)
SELECT count(*)
FROM stock_movements
WHERE moved_at >= timestamptz '2026-03-01 00:00:00+00'
  AND moved_at <  timestamptz '2026-03-02 00:00:00+00';

-- Plan 5: kondisi yang cocok dengan sebagian besar baris tetap Seq Scan
CREATE INDEX stock_movements_quantity_idx ON stock_movements (quantity);

EXPLAIN (COSTS OFF)
SELECT count(*), max(moved_at)
FROM stock_movements
WHERE quantity > 0;

DROP INDEX stock_movements_quantity_idx;
