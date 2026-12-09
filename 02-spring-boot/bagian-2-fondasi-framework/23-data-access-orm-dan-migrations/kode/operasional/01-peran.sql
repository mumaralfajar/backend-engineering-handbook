-- File: kode/operasional/01-peran.sql
-- Dijalankan sekali oleh DBA di database aplikasi, sebelum rilis pertama.
-- Password tidak ditulis di file ini: isi lewat \password di psql atau dari secret manager.
CREATE ROLE bank_data_migrator LOGIN;
CREATE ROLE bank_data_app LOGIN;

-- Migrator memiliki schema, sehingga hanya ia (dan superuser) yang bisa menjalankan DDL di dalamnya.
CREATE SCHEMA bank_data AUTHORIZATION bank_data_migrator;
GRANT USAGE ON SCHEMA bank_data TO bank_data_app;

-- Berlaku untuk objek yang KELAK dibuat bank_data_migrator. DELETE sengaja tidak diberikan.
ALTER DEFAULT PRIVILEGES FOR ROLE bank_data_migrator IN SCHEMA bank_data
    GRANT SELECT, INSERT, UPDATE ON TABLES TO bank_data_app;
ALTER DEFAULT PRIVILEGES FOR ROLE bank_data_migrator IN SCHEMA bank_data
    GRANT USAGE ON SEQUENCES TO bank_data_app;
