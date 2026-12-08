-- File: solusi/latihan-2/test.sql

SET search_path TO toko;

DO $$
BEGIN
    ASSERT (SELECT count(*) FROM suppliers) = 2, 'harus ada 2 pemasok';
    ASSERT (SELECT count(*) FROM purchase_orders) = 3, 'harus ada 3 PO';
    ASSERT (SELECT count(*) FROM purchase_order_lines) = 4, 'harus ada 4 baris PO';

    BEGIN
        INSERT INTO purchase_order_lines VALUES ('PO-99', 1, 1, 1000);
        RAISE EXCEPTION 'baris tanpa PO seharusnya ditolak';
    EXCEPTION WHEN foreign_key_violation THEN
        NULL;
    END;

    BEGIN
        INSERT INTO purchase_order_lines VALUES ('PO-01', 1, 1, 1000);
        RAISE EXCEPTION 'buku ganda dalam satu PO seharusnya ditolak';
    EXCEPTION WHEN unique_violation THEN
        NULL;
    END;

    BEGIN
        INSERT INTO purchase_order_lines VALUES ('PO-02', 1, 0, 1000);
        RAISE EXCEPTION 'quantity 0 seharusnya ditolak';
    EXCEPTION WHEN check_violation THEN
        NULL;
    END;

    RAISE NOTICE 'Latihan 2 LULUS';
END
$$;
