-- File: kode/isolation/3-write-skew.sql
-- Jangan di-\i. Salin tiap blok ke terminal sesuai labelnya, berurutan dari atas.
-- Aturan toko: minimal satu petugas harus tetap berjaga.

-- [A] langkah 1: Budi minta izin pulang, aplikasi mengecek dulu
SET search_path TO toko;
BEGIN ISOLATION LEVEL REPEATABLE READ;
SELECT count(*) FROM demo_shifts WHERE on_duty;

-- [B] langkah 2: Siti melakukan hal yang sama
SET search_path TO toko;
BEGIN ISOLATION LEVEL REPEATABLE READ;
SELECT count(*) FROM demo_shifts WHERE on_duty;

-- [A] langkah 3: "masih ada 2, saya boleh pulang"
UPDATE demo_shifts SET on_duty = false WHERE staff_name = 'Budi';
COMMIT;

-- [B] langkah 4: baris yang diubah berbeda, jadi tidak ada konflik
UPDATE demo_shifts SET on_duty = false WHERE staff_name = 'Siti';
COMMIT;
SELECT count(*) FROM demo_shifts WHERE on_duty;

-- Ulangi dengan SERIALIZABLE.

-- [A] langkah 5
UPDATE demo_shifts SET on_duty = true;
BEGIN ISOLATION LEVEL SERIALIZABLE;
SELECT count(*) FROM demo_shifts WHERE on_duty;

-- [B] langkah 6
BEGIN ISOLATION LEVEL SERIALIZABLE;
SELECT count(*) FROM demo_shifts WHERE on_duty;

-- [A] langkah 7
UPDATE demo_shifts SET on_duty = false WHERE staff_name = 'Budi';
COMMIT;

-- [B] langkah 8: ditolak, di UPDATE atau di COMMIT
UPDATE demo_shifts SET on_duty = false WHERE staff_name = 'Siti';
COMMIT;
SELECT count(*) FROM demo_shifts WHERE on_duty;
