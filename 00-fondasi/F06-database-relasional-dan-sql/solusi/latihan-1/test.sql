-- File: solusi/latihan-1/test.sql
-- Mengandaikan data seed bersih dan solusi.sql sudah dijalankan.

SET search_path TO toko;

DO $$
BEGIN
    ASSERT (SELECT string_agg(name || '=' || total::int, ', ' ORDER BY total DESC, name)
            FROM ex1_customer_spending)
         = 'Siti Rahayu=420000, Budi Santoso=325000, Andi Wijaya=245000, Dewi Lestari=120000, Rina Kurnia=0',
        'a: total belanja salah';
    ASSERT (SELECT string_agg(title, ', ' ORDER BY title) FROM ex1_unsold_books)
         = 'Mengelola Stok, Peta yang Hilang',
        'b: daftar buku salah';
    ASSERT (SELECT string_agg(name || '=' || revenue::int, ', ' ORDER BY revenue DESC)
            FROM ex1_category_revenue)
         = 'Pemrograman=740000, Fiksi=230000',
        'c: pendapatan kategori salah';
    RAISE NOTICE 'Latihan 1 LULUS';
END
$$;
