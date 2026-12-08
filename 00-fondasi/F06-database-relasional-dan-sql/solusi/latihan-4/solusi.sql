-- File: solusi/latihan-4/solusi.sql
-- Jalankan setelah kode/06-index-explain.sql.

SET search_path TO toko;
SET max_parallel_workers_per_gather = 0;

DROP INDEX IF EXISTS stock_movements_warehouse_time_idx;

-- Sebelum
EXPLAIN (ANALYZE, BUFFERS OFF)
SELECT book_id, sum(quantity) AS perubahan
FROM stock_movements
WHERE warehouse_code = 'MKS'
  AND moved_at >= timestamptz '2026-03-01 00:00:00+00'
  AND moved_at <  timestamptz '2026-04-01 00:00:00+00'
GROUP BY book_id;

-- Kolom dengan kondisi "=" di depan, kolom rentang di belakang
CREATE INDEX stock_movements_warehouse_time_idx
    ON stock_movements (warehouse_code, moved_at);

-- Sesudah
EXPLAIN (ANALYZE, BUFFERS OFF)
SELECT book_id, sum(quantity) AS perubahan
FROM stock_movements
WHERE warehouse_code = 'MKS'
  AND moved_at >= timestamptz '2026-03-01 00:00:00+00'
  AND moved_at <  timestamptz '2026-04-01 00:00:00+00'
GROUP BY book_id;
