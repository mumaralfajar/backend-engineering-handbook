-- File: solusi/latihan-3/test.sql
-- Mengandaikan data seed bersih dan solusi.sql sudah dijalankan.

SET search_path TO toko;

DO $$
BEGIN
    ASSERT (SELECT string_agg(category || ':' || title || '=' || qty, ', ' ORDER BY category, pos)
            FROM ex3_top_books)
         = 'Bisnis:Akuntansi Warung=2, Fiksi:Hujan di Kota Lama=3, Fiksi:Surat dari Pelabuhan=1, '
        || 'Pemrograman:SQL untuk Pemula=3, Pemrograman:Arsitektur Backend=2',
        'a: buku terlaris salah';
    ASSERT (SELECT string_agg(concat_ws('/', bulan, pendapatan::int, kumulatif::int,
                                        coalesce(selisih::int::text, 'NULL')), ', ' ORDER BY bulan)
            FROM ex3_monthly_revenue)
         = '2026-09/355000/355000/NULL, 2026-10/270000/625000/-85000, 2026-11/485000/1110000/215000',
        'b: pendapatan bulanan salah';
    RAISE NOTICE 'Latihan 3 LULUS';
END
$$;
