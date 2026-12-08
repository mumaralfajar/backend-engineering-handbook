-- File: kode/isolation/demo-otomatis.sql
-- Memutar ulang anomali di atas dari SATU terminal, sekaligus mengujinya.
-- Extension dblink (bawaan PostgreSQL) membuka dua koneksi tambahan: "a" dan "b".
-- Jalankan dengan -v ON_ERROR_STOP=1 setelah 01-skema.sql.

SET search_path TO toko, public;
CREATE EXTENSION IF NOT EXISTS dblink SCHEMA public;

DROP TABLE IF EXISTS demo_stock, demo_shifts;
CREATE TABLE demo_stock (book_id integer PRIMARY KEY, stock integer NOT NULL CHECK (stock >= 0));
CREATE TABLE demo_shifts (staff_name text PRIMARY KEY, on_duty boolean NOT NULL);
INSERT INTO demo_stock VALUES (1, 10);
INSERT INTO demo_shifts VALUES ('Budi', true), ('Siti', true);

SELECT dblink_connect('a', 'dbname=' || current_database() || ' user=' || current_user);
SELECT dblink_connect('b', 'dbname=' || current_database() || ' user=' || current_user);
SELECT dblink_exec('a', 'SET search_path TO toko');
SELECT dblink_exec('b', 'SET search_path TO toko');

DO $$
DECLARE
    v1 integer;
    v2 integer;
BEGIN
    -- 1. Dirty read: READ UNCOMMITTED di PostgreSQL berperilaku seperti READ COMMITTED
    PERFORM dblink_exec('a', 'BEGIN');
    PERFORM dblink_exec('a', 'UPDATE demo_stock SET stock = 0 WHERE book_id = 1');
    PERFORM dblink_exec('b', 'BEGIN ISOLATION LEVEL READ UNCOMMITTED');
    SELECT s INTO v1 FROM dblink('b', 'SELECT stock FROM demo_stock WHERE book_id = 1') AS t(s integer);
    PERFORM dblink_exec('b', 'COMMIT');
    PERFORM dblink_exec('a', 'ROLLBACK');
    ASSERT v1 = 10, 'dirty read seharusnya tidak terjadi';
    RAISE NOTICE 'dirty read        : B membaca %, bukan 0 yang belum di-commit', v1;

    -- 2. Non-repeatable read pada READ COMMITTED vs REPEATABLE READ
    PERFORM dblink_exec('a', 'BEGIN ISOLATION LEVEL READ COMMITTED');
    SELECT s INTO v1 FROM dblink('a', 'SELECT stock FROM demo_stock WHERE book_id = 1') AS t(s integer);
    PERFORM dblink_exec('b', 'UPDATE demo_stock SET stock = 7 WHERE book_id = 1');
    SELECT s INTO v2 FROM dblink('a', 'SELECT stock FROM demo_stock WHERE book_id = 1') AS t(s integer);
    PERFORM dblink_exec('a', 'COMMIT');
    ASSERT v1 = 10 AND v2 = 7, 'READ COMMITTED seharusnya melihat nilai baru';
    RAISE NOTICE 'read committed    : % lalu %', v1, v2;

    PERFORM dblink_exec('a', 'BEGIN ISOLATION LEVEL REPEATABLE READ');
    SELECT s INTO v1 FROM dblink('a', 'SELECT stock FROM demo_stock WHERE book_id = 1') AS t(s integer);
    PERFORM dblink_exec('b', 'UPDATE demo_stock SET stock = 3 WHERE book_id = 1');
    SELECT s INTO v2 FROM dblink('a', 'SELECT stock FROM demo_stock WHERE book_id = 1') AS t(s integer);
    PERFORM dblink_exec('a', 'COMMIT');
    ASSERT v1 = 7 AND v2 = 7, 'REPEATABLE READ seharusnya konsisten';
    RAISE NOTICE 'repeatable read   : % lalu %', v1, v2;

    -- 3. Lost update pada READ COMMITTED
    UPDATE demo_stock SET stock = 10 WHERE book_id = 1;
    COMMIT;
    PERFORM dblink_exec('a', 'BEGIN');
    PERFORM dblink_exec('b', 'BEGIN');
    SELECT s INTO v1 FROM dblink('a', 'SELECT stock FROM demo_stock WHERE book_id = 1') AS t(s integer);
    SELECT s INTO v2 FROM dblink('b', 'SELECT stock FROM demo_stock WHERE book_id = 1') AS t(s integer);
    PERFORM dblink_exec('a', format('UPDATE demo_stock SET stock = %s WHERE book_id = 1', v1 - 1));
    PERFORM dblink_exec('a', 'COMMIT');
    PERFORM dblink_exec('b', format('UPDATE demo_stock SET stock = %s WHERE book_id = 1', v2 - 1));
    PERFORM dblink_exec('b', 'COMMIT');
    SELECT stock INTO v1 FROM demo_stock WHERE book_id = 1;
    ASSERT v1 = 9, 'lost update seharusnya terjadi';
    RAISE NOTICE 'lost update       : 2 buku terjual, stok akhir %', v1;
    COMMIT;

    -- 4. Perbaikan: UPDATE atomik
    UPDATE demo_stock SET stock = 10 WHERE book_id = 1;
    COMMIT;
    PERFORM dblink_exec('a', 'UPDATE demo_stock SET stock = stock - 1 WHERE book_id = 1');
    PERFORM dblink_exec('b', 'UPDATE demo_stock SET stock = stock - 1 WHERE book_id = 1');
    SELECT stock INTO v1 FROM demo_stock WHERE book_id = 1;
    ASSERT v1 = 8, 'UPDATE atomik seharusnya benar';
    RAISE NOTICE 'update atomik     : stok akhir %', v1;
END
$$;

-- 5. Write skew: lolos di REPEATABLE READ, ditolak di SERIALIZABLE
DO $$
DECLARE
    lvl  text;
    sisa bigint;
    err  text;
BEGIN
    FOREACH lvl IN ARRAY ARRAY['REPEATABLE READ', 'SERIALIZABLE'] LOOP
        UPDATE demo_shifts SET on_duty = true;
        COMMIT;
        PERFORM dblink_exec('a', 'BEGIN ISOLATION LEVEL ' || lvl);
        PERFORM dblink_exec('b', 'BEGIN ISOLATION LEVEL ' || lvl);
        PERFORM * FROM dblink('a', 'SELECT count(*) FROM demo_shifts WHERE on_duty') AS t(n bigint);
        PERFORM * FROM dblink('b', 'SELECT count(*) FROM demo_shifts WHERE on_duty') AS t(n bigint);
        err := NULL;
        PERFORM dblink_exec('a', 'UPDATE demo_shifts SET on_duty = false WHERE staff_name = ''Budi''');
        PERFORM dblink_exec('a', 'COMMIT');
        BEGIN
            PERFORM dblink_exec('b', 'UPDATE demo_shifts SET on_duty = false WHERE staff_name = ''Siti''');
            PERFORM dblink_exec('b', 'COMMIT');
        EXCEPTION WHEN serialization_failure THEN
            err := SQLSTATE;
        END;
        PERFORM dblink_exec('b', 'ROLLBACK');
        SELECT count(*) INTO sisa FROM demo_shifts WHERE on_duty;
        IF lvl = 'REPEATABLE READ' THEN
            ASSERT sisa = 0 AND err IS NULL, 'write skew seharusnya lolos';
        ELSE
            ASSERT sisa = 1 AND err = '40001', 'SERIALIZABLE seharusnya menolak';
        END IF;
        RAISE NOTICE 'write skew %: petugas tersisa %, error %', rpad(lvl, 15), sisa, coalesce(err, '-');
        COMMIT;
    END LOOP;
END
$$;

SELECT dblink_disconnect('a');
SELECT dblink_disconnect('b');
DROP TABLE demo_stock, demo_shifts;
