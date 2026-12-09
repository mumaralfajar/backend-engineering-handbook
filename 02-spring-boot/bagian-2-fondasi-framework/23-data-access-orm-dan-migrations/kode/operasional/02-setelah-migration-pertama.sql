-- File: kode/operasional/02-setelah-migration-pertama.sql
-- Tabel riwayat ikut menerima default privilege di atas; aplikasi tidak memerlukannya.
REVOKE ALL ON bank_data.flyway_schema_history FROM bank_data_app;
