-- File: kode/operasional/V3__index_accounts_opened_at.sql
-- Contoh migration non-transaksional. Butuh spring.flyway.postgresql.transactional-lock=false.
-- DROP lebih dulu membuang sisa index dari percobaan yang gagal atau terputus.
DROP INDEX CONCURRENTLY IF EXISTS idx_accounts_opened_at;
CREATE INDEX CONCURRENTLY idx_accounts_opened_at ON accounts (opened_at);
