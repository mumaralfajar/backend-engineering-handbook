-- Index mutasi per rekening, urut terbaru dulu. CONCURRENTLY tidak memblokir penulisan ke tabel,
-- tetapi tidak boleh berjalan dalam transaksi, jadi file ini hanya berisi dua statement ini.
-- DROP lebih dulu membuang index INVALID sisa percobaan yang gagal.
DROP INDEX CONCURRENTLY IF EXISTS idx_account_entries_account_posted;
CREATE INDEX CONCURRENTLY idx_account_entries_account_posted
    ON account_entries (account_id, posted_at DESC, id DESC);
