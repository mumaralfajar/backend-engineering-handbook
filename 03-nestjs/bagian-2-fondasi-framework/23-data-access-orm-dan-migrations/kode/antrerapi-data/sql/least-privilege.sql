-- File: antrerapi-data/sql/least-privilege.sql
-- Dijalankan sekali oleh administrator di database tujuan, sebelum deploy pertama.
-- Password sengaja tidak ditulis di sini: isi lewat \password atau secret manager.
CREATE ROLE antrerapi_migrator LOGIN;
CREATE ROLE antrerapi_app LOGIN;

CREATE SCHEMA antrerapi AUTHORIZATION antrerapi_migrator;
GRANT USAGE ON SCHEMA antrerapi TO antrerapi_app;

-- Tabel dan sequence yang kelak dibuat migrator otomatis bisa dipakai aplikasi.
ALTER DEFAULT PRIVILEGES FOR ROLE antrerapi_migrator IN SCHEMA antrerapi
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO antrerapi_app;
ALTER DEFAULT PRIVILEGES FOR ROLE antrerapi_migrator IN SCHEMA antrerapi
    GRANT USAGE ON SEQUENCES TO antrerapi_app;
