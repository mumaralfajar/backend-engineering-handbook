-- File: infra/postgres/init/01-databases.sql
--
-- Dijalankan otomatis oleh image postgres HANYA saat volume data masih kosong
-- (pertama kali container dibuat, atau setelah `docker compose down -v`).
-- Script dijalankan lewat psql, sehingga meta-command seperti \gexec dan \connect bisa dipakai.
--
-- Database per track:
--   belajar      -> contoh modul (semua track)
--   corebanking  -> capstone Spring Boot (Mini Core Banking)
--   saasbooking  -> capstone NestJS (SaaS Booking multi-tenant)

-- CREATE DATABASE tidak punya IF NOT EXISTS, jadi buat secara kondisional.
SELECT 'CREATE DATABASE belajar'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'belajar') \gexec

SELECT 'CREATE DATABASE corebanking'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'corebanking') \gexec

SELECT 'CREATE DATABASE saasbooking'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'saasbooking') \gexec

-- Ekstensi pgvector (nama ekstensinya `vector`) untuk modul AI/RAG.
\connect belajar
CREATE EXTENSION IF NOT EXISTS vector;

\connect corebanking
CREATE EXTENSION IF NOT EXISTS vector;

\connect saasbooking
CREATE EXTENSION IF NOT EXISTS vector;
