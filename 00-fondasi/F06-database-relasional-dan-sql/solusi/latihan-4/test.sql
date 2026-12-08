-- File: solusi/latihan-4/test.sql
-- Memeriksa bahwa planner benar-benar memakai index baru.

SET search_path TO toko;

DO $$
DECLARE
    plan json;
BEGIN
    EXECUTE $q$
        EXPLAIN (FORMAT JSON)
        SELECT book_id, sum(quantity)
        FROM stock_movements
        WHERE warehouse_code = 'MKS'
          AND moved_at >= timestamptz '2026-03-01 00:00:00+00'
          AND moved_at <  timestamptz '2026-04-01 00:00:00+00'
        GROUP BY book_id
    $q$ INTO plan;

    ASSERT plan::text LIKE '%stock_movements_warehouse_time_idx%',
        'index (warehouse_code, moved_at) belum dipakai';
    RAISE NOTICE 'Latihan 4 LULUS';
END
$$;
