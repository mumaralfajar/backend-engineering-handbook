# F06 · Database relasional & SQL

> **Bagian:** 00 · Fondasi bersama · **Level:** Pemula · **Estimasi:** ±8 jam
>
> **Prasyarat:** [F05 · Desain REST API](../F05-desain-rest-api/README.md), service `postgres` dari [infra](../../infra/README.md), Docker Desktop yang sudah terpasang ([SETUP bagian 3.3](../../SETUP.md#33-docker-desktop-dengan-wsl2))

Hampir setiap backend yang akan Anda tulis menyimpan datanya di database relasional. Di modul ini Anda merancang tabel, menulis query SQL, membaca query plan, dan melihat sendiri apa yang terjadi saat dua transaksi berebut data yang sama.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Membuat model relasional dengan ERD, constraint, dan normalisasi sampai 3NF, serta menjelaskan kapan denormalisasi masuk akal.
2. Menulis DDL dan DML, termasuk `JOIN`, agregasi, subquery, CTE, dan window function.
3. Membuat index yang sesuai dengan sebuah query dan membuktikan pemakaiannya lewat `EXPLAIN`.
4. Menjelaskan ACID dan memakai transaksi untuk menjaga data tetap konsisten.
5. Membedakan anomali concurrency dan memilih perbaikannya: query atomik, row lock, atau isolation level.
6. Menjalankan PostgreSQL di container dan bekerja dengan `psql`.

## Konsep

### Masalah yang diselesaikan

Bayangkan sebuah toko buku yang mencatat pesanan di spreadsheet. Setiap baris berisi nama pembeli, kota, judul buku, harga, dan jumlah. Awalnya cukup. Lalu masalahnya muncul:

- Pembeli pindah kota, dan hanya sebagian barisnya yang diperbarui. Sekarang ia tinggal di dua kota.
- Seseorang mengetik judul buku dengan ejaan berbeda, sehingga laporan penjualan terpecah.
- Dua kasir menjual buku terakhir pada saat yang sama.
- Aplikasi mati setelah mencatat pesanan tetapi sebelum mengurangi stok.

**Database relasional** adalah database yang menyimpan data dalam tabel-tabel yang saling berhubungan, dengan aturan yang ditegakkan oleh database itu sendiri. Alasan menaruh aturan di database, bukan hanya di aplikasi: data biasanya hidup lebih lama daripada kode, dan sering ditulis oleh lebih dari satu program (aplikasi web, job terjadwal, script perbaikan data).

**SQL** (Structured Query Language) adalah bahasa untuk mendefinisikan dan mengolah data tersebut. SQL bersifat deklaratif: Anda menyatakan *data apa* yang diinginkan, lalu database memutuskan *cara* mengambilnya. Kita memakai **PostgreSQL**. Sebagian besar konsepnya berlaku juga di database relasional lain, tetapi detailnya bisa berbeda.

### Model relasional dan ERD

Sebuah **tabel** berisi **baris** (satu fakta) dan **kolom** (satu atribut dengan tipe tertentu). Hubungan antar tabel dibangun dengan key:

- **Primary key** (PK): kolom, atau gabungan kolom, yang mengidentifikasi satu baris secara unik.
- **Foreign key** (FK): kolom yang nilainya harus merujuk ke key di tabel lain. Pesanan untuk pelanggan yang tidak ada akan ditolak.
- **Constraint**: aturan yang ditegakkan database, misalnya `NOT NULL`, `UNIQUE`, `CHECK`, PK, dan FK.

**ERD** (entity-relationship diagram) menggambarkan tabel beserta hubungannya. Ini ERD toko buku kita:

```mermaid
erDiagram
    categories ||--o{ books : mengelompokkan
    customers ||--o{ orders : membuat
    orders ||--o{ order_items : berisi
    books ||--o{ order_items : dipesan
```

Simbol `||--o{` dibaca "satu ke nol atau banyak". Hubungan `orders` dengan `books` adalah **many-to-many**: satu pesanan berisi banyak buku, dan satu buku muncul di banyak pesanan. Model relasional menyelesaikannya dengan tabel penghubung, di sini `order_items`.

Begini bentuknya dalam SQL. Cara membacanya: tiap baris di dalam kurung mendefinisikan satu kolom (nama, tipe, lalu aturannya), `;` mengakhiri perintah, dan `--` memulai komentar. Tipe yang dipakai: `integer` (bilangan bulat), `text` (teks), `numeric(12,2)` (angka eksak, maksimal 12 digit dengan 2 di belakang koma), dan `timestamptz` (tanggal dan jam yang mewakili satu titik waktu). `REFERENCES` membuat foreign key.

```sql
-- File: kode/01-skema.sql
CREATE TABLE books (
    id          integer       GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    category_id integer       NOT NULL REFERENCES categories (id),
    title       text          NOT NULL,
    price       numeric(12,2) NOT NULL CHECK (price > 0),
    stock       integer       NOT NULL CHECK (stock >= 0)
);
-- ...
CREATE TABLE order_items (
    order_id   integer       NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
    book_id    integer       NOT NULL REFERENCES books (id),
    quantity   integer       NOT NULL CHECK (quantity > 0),
    unit_price numeric(12,2) NOT NULL CHECK (unit_price > 0),  -- harga saat transaksi
    PRIMARY KEY (order_id, book_id)
);
```

Beberapa keputusan di sini:

- `GENERATED ALWAYS AS IDENTITY` membuat database mengisi nomor `id` sendiri. Nomornya bisa melompat, misalnya setelah `ROLLBACK` (pembatalan perubahan, dibahas di bagian Transaksi), jadi jangan menganggapnya berurutan tanpa celah.
- Harga memakai `numeric(12,2)`, bukan tipe floating-point (angka pecahan yang disimpan sebagai pendekatan), karena uang harus eksak.
- `NOT NULL` ditulis bersama `CHECK`, karena `CHECK` meloloskan nilai `NULL`.
- `ON DELETE CASCADE` menghapus isi pesanan saat pesanannya dihapus. FK dari `order_items` ke `books` sengaja tidak cascade: menghapus buku tidak boleh menghilangkan riwayat penjualan.

**`NULL`** berarti "nilai tidak diketahui", bukan nol dan bukan string kosong. Pelanggan yang belum mengisi kota punya `city` bernilai `NULL`.

### Normalisasi dan denormalisasi

**Normalisasi** adalah proses menyusun tabel agar setiap fakta disimpan di satu tempat saja. Kenapa? Karena fakta yang disalin ke banyak baris cepat atau lambat akan berbeda satu sama lain.

Mulai dari bentuk "lembar Excel", dengan satu kolom `items` berisi `B1 Dasar Pemrograman x1; B2 SQL untuk Pemula x1`. Tiga tahap pertama normalisasi disebut bentuk normal pertama sampai ketiga (1NF, 2NF, 3NF). Dua istilah di tabel berikut: kolom B **bergantung** pada kolom A bila nilai A menentukan nilai B (kode buku menentukan judulnya), dan **kolom non-key** adalah kolom yang bukan bagian dari key.

| Bentuk normal | Aturan singkat | Pelanggaran di toko buku |
|---|---|---|
| **1NF** | Satu sel berisi satu nilai, tidak ada kelompok berulang, setiap baris bisa diidentifikasi | Beberapa buku dijejalkan di kolom `items` |
| **2NF** | 1NF, dan kolom non-key bergantung pada **seluruh** primary key | Dengan PK `(order_no, book_code)`, judul buku hanya bergantung pada `book_code` |
| **3NF** | 2NF, dan kolom non-key tidak bergantung pada kolom non-key lain | Di tabel pesanan, kota ditentukan oleh email pelanggan, bukan langsung oleh nomor pesanan |

Setelah dipecah per buku (1NF), data pelanggan terulang di setiap baris. Akibatnya terlihat jelas saat hanya satu pesanan yang diperbarui:

```sql
-- File: kode/05-normalisasi.sql
UPDATE lines_1nf SET customer_city = 'Bogor' WHERE order_no = 'P-001';

SELECT DISTINCT customer_name, customer_city
FROM lines_1nf
WHERE customer_email = 'budi@example.com'
ORDER BY customer_city;
```

```text
 customer_name | customer_city
---------------+---------------
 Budi Santoso  | Bandung
 Budi Santoso  | Bogor
(2 rows)
```

Ini disebut **update anomaly**. Ada juga insert anomaly (buku baru tidak bisa dicatat sebelum ada yang memesan) dan delete anomaly (menghapus pesanan terakhir ikut menghilangkan data bukunya). Sisa file itu memecah data menjadi empat tabel 3NF:

- `nf_books`: judul, ditentukan kode buku (menyelesaikan pelanggaran 2NF).
- `nf_orders`: pemesan, ditentukan nomor pesanan.
- `nf_customers`: nama dan kota, ditentukan email (menyelesaikan pelanggaran 3NF).
- `nf_order_lines`: jumlah, ditentukan pasangan nomor pesanan dan kode buku.

Datanya dipindahkan dengan `INSERT ... SELECT`, yaitu memasukkan hasil sebuah query ke tabel. `DISTINCT` membuang baris kembar:

```sql
-- File: kode/05-normalisasi.sql
INSERT INTO nf_books SELECT DISTINCT book_code, book_title FROM lines_1nf;
```

Di akhir file, `JOIN` menyusun kembali data semula.

**Denormalisasi** adalah kebalikannya: sengaja menyimpan data yang sebenarnya bisa dihitung atau diambil dari tabel lain, demi mempercepat pembacaan. Contoh: menambah kolom `total_amount` di `orders` agar daftar pesanan tidak perlu menjumlahkan `order_items` setiap kali. Harganya: Anda sekarang wajib menjaga dua tempat tetap sinkron. Lakukan setelah ada bukti pengukuran bahwa query-nya memang lambat.

> [!NOTE]
> `order_items.unit_price` terlihat seperti salinan `books.price`, tetapi bukan denormalisasi. Keduanya fakta yang berbeda: "harga sekarang" dan "harga saat pesanan dibuat". Di data contoh, pesanan 1 mencatat 90.000 padahal harga buku sekarang 95.000.

### DDL dan DML

Perintah SQL biasa dikelompokkan menjadi dua:

- **DDL** (Data Definition Language) mengatur struktur: `CREATE`, `ALTER`, `DROP`.
- **DML** (Data Manipulation Language) mengolah isi: `SELECT`, `INSERT`, `UPDATE`, `DELETE`. Sebagian buku memisahkan `SELECT` sebagai DQL.

Struktur bisa diubah tanpa membuat ulang tabel, misalnya `ALTER TABLE ... ADD COLUMN`. Bentuk dasar `SELECT` menyebut kolom yang diambil, tabel asalnya (`FROM`), syarat baris (`WHERE`), urutan (`ORDER BY`), dan jumlah maksimal (`LIMIT`):

```sql
-- File: kode/03-join-agregasi.sql
SELECT title, price, stock
FROM books
WHERE price < 80000 AND stock > 0
ORDER BY price DESC, title
LIMIT 3;
```

Tanpa `ORDER BY`, urutan baris tidak dijamin, walaupun kelihatannya selalu sama di laptop Anda.

`NULL` punya aturan sendiri. Membandingkannya dengan `=` tidak menghasilkan benar, jadi harus memakai `IS NULL`:

```sql
-- File: kode/03-join-agregasi.sql
SELECT count(*) AS pakai_sama_dengan FROM customers WHERE city = NULL;
SELECT name FROM customers WHERE city IS NULL;
```

Query pertama menghasilkan `0`, query kedua menemukan `Dewi Lestari`.

Untuk mengubah data dipakai `INSERT`, `UPDATE`, dan `DELETE`. PostgreSQL menyediakan klausa `RETURNING` agar Anda langsung melihat baris yang terkena:

```sql
-- File: kode/03-join-agregasi.sql
UPDATE books
SET price = round(price * 1.10, 2)
WHERE category_id = 3
RETURNING title, price;

DELETE FROM orders
WHERE status = 'CANCELLED'
RETURNING id, status;
```

`INSERT` menambah baris, dengan nilai ditulis sesuai urutan kolom yang disebutkan:

```sql
-- File: kode/03-join-agregasi.sql
INSERT INTO customers (name, email, city)
VALUES ('Joko Susilo', 'joko@example.com', 'Jayapura')
RETURNING id, name;
```

Di file contoh, perubahan ini dibatalkan lagi.

### JOIN

Karena data sudah dipecah ke banyak tabel, kita butuh cara menyatukannya lagi saat membaca. `JOIN` memasangkan baris dari dua tabel berdasarkan sebuah kondisi.

```sql
-- File: kode/03-join-agregasi.sql
SELECT o.id AS order_id, c.name AS customer, b.title, oi.quantity, oi.unit_price
FROM orders o
JOIN customers c    ON c.id = o.customer_id
JOIN order_items oi ON oi.order_id = o.id
JOIN books b        ON b.id = oi.book_id
WHERE o.id = 1
ORDER BY b.title;
```

```text
 order_id |   customer   |       title       | quantity | unit_price
----------+--------------+-------------------+----------+------------
        1 | Budi Santoso | Dasar Pemrograman |        1 |   90000.00
        1 | Budi Santoso | SQL untuk Pemula  |        1 |   85000.00
(2 rows)
```

Huruf `o`, `c`, `oi`, dan `b` adalah alias tabel. `JOIN` tanpa kata tambahan berarti **inner join**: hanya pasangan yang cocok yang muncul. **`LEFT JOIN`** mempertahankan semua baris tabel kiri; bila tidak ada pasangan, kolom tabel kanan diisi `NULL`.

```sql
-- File: kode/03-join-agregasi.sql
SELECT c.name AS category, count(b.id) AS jumlah_buku, count(*) AS jumlah_baris
FROM categories c
LEFT JOIN books b ON b.category_id = c.id
GROUP BY c.id, c.name
ORDER BY c.id;
```

```text
  category   | jumlah_buku | jumlah_baris
-------------+-------------+--------------
 Pemrograman |           3 |            3
 Bisnis      |           2 |            2
 Fiksi       |           3 |            3
 Anak        |           0 |            1
(4 rows)
```

Perhatikan baris `Anak`: `count(*)` menghitung baris (termasuk baris berisi `NULL`), sedangkan `count(b.id)` hanya menghitung nilai yang bukan `NULL`.

Ada juga `RIGHT JOIN` (cermin dari `LEFT`), `FULL JOIN` (mempertahankan kedua sisi), dan `CROSS JOIN` (semua kombinasi).

### Agregasi

Fungsi agregat (`count`, `sum`, `avg`, `min`, `max`) meringkas banyak baris menjadi satu. `GROUP BY` menentukan kelompoknya. `WHERE` menyaring baris **sebelum** dikelompokkan, `HAVING` menyaring kelompok **sesudahnya**.

```sql
-- File: kode/03-join-agregasi.sql
SELECT c.name,
       count(DISTINCT o.id)             AS jumlah_pesanan,
       sum(oi.quantity * oi.unit_price) AS total_belanja
FROM customers c
JOIN orders o       ON o.customer_id = c.id
JOIN order_items oi ON oi.order_id = o.id
WHERE o.status = 'PAID'
GROUP BY c.id, c.name
HAVING sum(oi.quantity * oi.unit_price) >= 200000
ORDER BY total_belanja DESC, c.name;
```

```text
     name     | jumlah_pesanan | total_belanja
--------------+----------------+---------------
 Siti Rahayu  |              2 |     420000.00
 Budi Santoso |              2 |     325000.00
 Andi Wijaya  |              1 |     245000.00
(3 rows)
```

`count(DISTINCT o.id)` diperlukan karena setelah di-`JOIN` dengan `order_items`, satu pesanan muncul sebanyak jumlah buku di dalamnya; `DISTINCT` membuat tiap pesanan dihitung sekali.

Satu hal lagi: `sum` atas nol nilai menghasilkan `NULL`, bukan 0. Bila laporan harus menampilkan 0, bungkus dengan `coalesce(sum(...), 0)`. `coalesce` mengembalikan argumen pertama yang bukan `NULL`.

Untuk memahami hasil query, ingat urutan logisnya: `FROM`/`JOIN`, `WHERE`, `GROUP BY`, `HAVING`, window function, `SELECT`, `ORDER BY`, `LIMIT`. Ini urutan makna, bukan urutan eksekusi fisik yang dipilih database.

### Subquery dan CTE

**Subquery** adalah query di dalam query. Ia berguna saat sebuah kondisi bergantung pada hasil query lain.

```sql
-- File: kode/04-subquery-cte-window.sql
SELECT title, price
FROM books
WHERE price > (SELECT avg(price) FROM books)
ORDER BY price DESC;
```

`EXISTS` dan `NOT EXISTS` menanyakan "adakah baris yang cocok?". Isi kolom subquery-nya tidak dipakai, sehingga lazim ditulis `SELECT 1`. Query berikut mencari pelanggan yang belum pernah memesan, dan menemukan Rina:

```sql
-- File: kode/04-subquery-cte-window.sql
SELECT c.name
FROM customers c
WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.id);
```

Saat query mulai bertingkat, membacanya sulit. **CTE** (common table expression), ditulis dengan `WITH`, memberi nama pada hasil antara sehingga query terbaca dari atas ke bawah.

```sql
-- File: kode/04-subquery-cte-window.sql
WITH order_totals AS (
    SELECT o.id, o.customer_id, sum(oi.quantity * oi.unit_price) AS total
    FROM orders o
    JOIN order_items oi ON oi.order_id = o.id
    WHERE o.status = 'PAID'
    GROUP BY o.id, o.customer_id
)
SELECT c.name,
       count(*)             AS jumlah_pesanan,
       round(avg(t.total))  AS rata_rata_pesanan,
       max(t.total)         AS pesanan_terbesar
FROM order_totals t
JOIN customers c ON c.id = t.customer_id
GROUP BY c.id, c.name
ORDER BY c.name;
```

Rata-rata per pesanan butuh dua tahap agregasi (jumlahkan, lalu rata-ratakan), dan CTE membuat keduanya terlihat.

CTE bukan otomatis lebih cepat atau lebih lambat daripada subquery. PostgreSQL bisa meleburkan CTE yang hanya membaca dan dipakai sekali ke query utama, sedangkan CTE yang dirujuk berkali-kali secara default dihitung sekali lalu disimpan sementara.

### Window function

`GROUP BY` melebur banyak baris menjadi satu. Kadang Anda ingin ringkasannya **tanpa** kehilangan barisnya: "tampilkan setiap buku beserta peringkat harganya di kategorinya". Itu tugas **window function**: fungsi yang menghitung atas sekumpulan baris yang berkaitan dengan baris saat ini.

```sql
-- File: kode/04-subquery-cte-window.sql
SELECT c.name AS category,
       b.title,
       b.price,
       rank()       OVER (PARTITION BY b.category_id ORDER BY b.price DESC) AS peringkat,
       max(b.price) OVER (PARTITION BY b.category_id)                       AS termahal
FROM books b
JOIN categories c ON c.id = b.category_id
ORDER BY c.id, peringkat;
```

Tiga baris pertama hasilnya:

```text
  category   |        title         |   price   | peringkat | termahal
-------------+----------------------+-----------+-----------+-----------
 Pemrograman | Arsitektur Backend   | 150000.00 |         1 | 150000.00
 Pemrograman | Dasar Pemrograman    |  95000.00 |         2 | 150000.00
 Pemrograman | SQL untuk Pemula     |  85000.00 |         3 | 150000.00
```

`PARTITION BY` membagi baris per kelompok. `ORDER BY` di dalam `OVER` menentukan urutan di dalam kelompok. Bila `ORDER BY` ada, agregat seperti `sum` menjadi total berjalan (dari awal kelompok sampai baris saat ini, termasuk baris yang nilainya seri). Query Q5 di file yang sama memakainya untuk total belanja kumulatif per pelanggan.

Fungsi lain yang sering dipakai: `row_number` (nomor urut tanpa seri), `dense_rank`, `lag` dan `lead` (nilai baris sebelumnya atau sesudahnya). Window function tidak boleh muncul di `WHERE`. Untuk menyaring hasilnya, bungkus dengan CTE atau subquery.

### Waktu dan zona waktu

Laporan harian atau bulanan bergantung pada zona waktu: tengah malam di Jakarta masih sore hari sebelumnya menurut UTC (waktu acuan dunia). `AT TIME ZONE` mengubah `timestamptz` menjadi jam dinding di zona yang Anda sebut:

```sql
-- File: kode/04-subquery-cte-window.sql
SELECT id,
       created_at AT TIME ZONE 'UTC'          AS waktu_utc,
       created_at AT TIME ZONE 'Asia/Jakarta' AS waktu_jakarta
FROM orders
WHERE id = 8;
```

Untuk mengelompokkan per bulan, ubah hasilnya menjadi teks dengan `to_char(..., 'YYYY-MM')`, lalu pakai di `GROUP BY`.

### Index

Tanpa bantuan, database mencari baris dengan membaca seluruh tabel (**sequential scan**). Untuk 8 buku tidak masalah. Untuk jutaan baris, masalah besar.

**Index** adalah struktur data tambahan yang menyimpan nilai kolom dalam keadaan terurut beserta penunjuk ke barisnya, mirip indeks di belakang buku. Jenis default di PostgreSQL adalah B-tree (struktur pohon yang menjaga nilai tetap terurut), cocok untuk `=`, `<`, `>`, rentang, dan pengurutan.

Index dibuat dengan `CREATE INDEX`, diikuti nama index, tabel, dan kolomnya:

```sql
-- File: kode/06-index-explain.sql
CREATE INDEX stock_movements_book_time_idx
    ON stock_movements (book_id, moved_at);
```

Index tidak gratis. Ia memakai ruang disk dan harus ikut diperbarui saat data ditulis. Karena itu, buat index berdasarkan query yang benar-benar ada.

Hal yang perlu diingat:

- PK dan `UNIQUE` otomatis punya index. **Kolom foreign key tidak.** Itulah alasan `01-skema.sql` membuatnya secara eksplisit.
- Pada **composite index** (index beberapa kolom), urutan kolom penting. Index `(book_id, moved_at)` paling efisien untuk query yang menyaring `book_id`. Query yang hanya menyaring `moved_at` umumnya tidak terbantu. PostgreSQL 18 ke atas punya skip scan (melompati nilai kolom pertama satu per satu di dalam index) yang menolong sebagian kasus, tetapi jangan merancang index dengan mengandalkannya.

### Membaca query plan dengan EXPLAIN

Bagaimana tahu index terpakai? Jangan menebak. **Query plan** adalah rencana eksekusi yang dipilih oleh **planner** (bagian database yang memilih cara termurah menjalankan query). `EXPLAIN` menampilkan rencananya. `EXPLAIN ANALYZE` **benar-benar menjalankan** query lalu menampilkan angka nyata.

> [!CAUTION]
> **Keamanan:** karena `EXPLAIN ANALYZE` mengeksekusi query, memakainya pada `UPDATE` atau `DELETE` akan sungguh mengubah data. Bungkus dengan `BEGIN; ... ROLLBACK;`.

`06-index-explain.sql` membuat tabel `stock_movements` berisi 200.000 baris, lalu menjalankan query "lima pergerakan stok terakhir buku nomor 42":

```sql
-- File: kode/06-index-explain.sql
EXPLAIN (ANALYZE, BUFFERS OFF)
SELECT moved_at, quantity
FROM stock_movements
WHERE book_id = 42
ORDER BY moved_at DESC
LIMIT 5;
```

`BUFFERS OFF` menyembunyikan statistik pembacaan halaman (blok data berukuran tetap, satuan baca database), agar keluarannya ringkas. Tanpa index:

```text
 Limit  (cost=3971.66..3971.68 rows=5 width=12) (actual time=9.384..9.387 rows=5 loops=1)
   ->  Sort  (cost=3971.66..3971.76 rows=40 width=12) (actual time=9.383..9.384 rows=5 loops=1)
         Sort Key: moved_at DESC
         Sort Method: top-N heapsort  Memory: 25kB
         ->  Seq Scan on stock_movements  (cost=0.00..3971.00 rows=40 width=12) (actual time=0.008..9.360 rows=40 loops=1)
               Filter: (book_id = 42)
               Rows Removed by Filter: 199960
 Planning Time: 0.178 ms
 Execution Time: 9.415 ms
```

Setelah dibuat index `stock_movements_book_time_idx` pada `(book_id, moved_at)`:

```text
 Limit  (cost=0.42..21.00 rows=5 width=12) (actual time=0.046..0.052 rows=5 loops=1)
   ->  Index Scan Backward using stock_movements_book_time_idx on stock_movements  (cost=0.42..165.06 rows=40 width=12) (actual time=0.045..0.050 rows=5 loops=1)
         Index Cond: (book_id = 42)
 Planning Time: 0.162 ms
 Execution Time: 0.065 ms
```

Cara membacanya:

- Plan adalah pohon. Setiap **node** (satu langkah kerja, misalnya `Sort`) ditulis di satu baris bertanda `->`, kecuali node teratas. Node yang menjorok paling dalam menyuplai data ke node di atasnya, jadi baca dari dalam ke luar.
- `cost=awal..total` adalah perkiraan planner dalam satuan abstrak, bukan milidetik.
- `rows` pertama adalah perkiraan, `rows` di bagian `actual` adalah kenyataan. Selisih yang jauh sering berarti statistik tabel usang (`ANALYZE` memperbaruinya).
- `loops` adalah berapa kali node dijalankan. `actual time` dan `rows` adalah rata-rata per loop.
- `Index Cond` adalah kondisi yang dipakai untuk mencari di dalam index. `Filter` adalah kondisi yang baru diperiksa setelah baris dibaca.
- `Rows Removed by Filter: 199960` adalah tanda pemborosan: hampir semua baris dibaca lalu dibuang.
- Plan kedua tidak punya node `Sort`, karena index sudah terurut dan bisa dibaca mundur.

> [!NOTE]
> Keluaran di modul ini diambil dengan PostgreSQL 17. Di PostgreSQL 19 (yang dipakai `infra/`) bentuknya bisa sedikit berbeda, misalnya jumlah baris ditulis dengan desimal dan ada informasi tambahan pada node index. Angka waktu pasti berbeda di setiap mesin.

Index juga bisa gagal terpakai. Bandingkan dua query yang maksudnya sama. `::date` mengubah tipe nilai menjadi tanggal, dan `COSTS OFF` menyembunyikan angka perkiraan:

```sql
-- File: kode/06-index-explain.sql
EXPLAIN (COSTS OFF)
SELECT count(*)
FROM stock_movements
WHERE (moved_at AT TIME ZONE 'UTC')::date = date '2026-03-01';

-- Plan 4: kondisi rentang yang setara bisa memakai index
EXPLAIN (COSTS OFF)
SELECT count(*)
FROM stock_movements
WHERE moved_at >= timestamptz '2026-03-01 00:00:00+00'
  AND moved_at <  timestamptz '2026-03-02 00:00:00+00';
```

Dengan index pada `moved_at`, yang pertama tetap menghasilkan `Seq Scan`, sedangkan yang kedua `Index Only Scan` (jawabannya diambil dari index). Index menyimpan nilai `moved_at`, bukan hasil olahannya. Tulis kondisi sehingga kolomnya berdiri sendiri, atau buat expression index (index atas hasil sebuah ekspresi) bila memang perlu.

Terakhir, `Seq Scan` tidak selalu buruk. Untuk `WHERE quantity > 0`, yang cocok dengan sekitar tiga perempat baris, planner tetap memilih `Seq Scan` walaupun ada index. Melompat bolak-balik antara index dan tabel lebih mahal daripada membaca tabel sekali jalan.

### Transaksi dan ACID

Membuat pesanan berarti menambah `orders`, menambah `order_items`, dan mengurangi stok. Bila hanya sebagian yang berhasil, data jadi salah. **Transaksi** adalah sekelompok perintah yang diperlakukan sebagai satu kesatuan: dimulai dengan `BEGIN`, diakhiri `COMMIT` (simpan) atau `ROLLBACK` (batalkan). Jaminannya disingkat **ACID**:

| Huruf | Nama | Artinya di toko buku |
|---|---|---|
| A | Atomicity | Pesanan dan pengurangan stok terjadi semua, atau tidak sama sekali |
| C | Consistency | Transaksi tidak bisa meninggalkan data yang melanggar constraint, misalnya stok negatif |
| I | Isolation | Transaksi lain yang berjalan bersamaan dibatasi dalam melihat pekerjaan yang belum selesai |
| D | Durability | Setelah `COMMIT` berhasil, data bertahan walaupun server mati mendadak, dengan konfigurasi default dan disk yang bekerja semestinya |

Consistency hanya sebatas aturan yang Anda definisikan. Database tidak tahu aturan bisnis yang tidak Anda tulis.

```sql
-- File: kode/07-transaksi.sql
BEGIN;
INSERT INTO orders (customer_id, status) VALUES (5, 'PAID');
UPDATE books SET stock = stock - 100 WHERE id = 1;  -- melanggar CHECK (stock >= 0)
SELECT count(*) FROM orders;                        -- ditolak: transaksi sudah gagal
ROLLBACK;
```

```text
BEGIN
INSERT 0 1
ERROR:  new row for relation "books" violates check constraint "books_stock_check"
DETAIL:  Failing row contains (1, 1, Dasar Pemrograman, 95000.00, -88).
ERROR:  current transaction is aborted, commands ignored until end of transaction block
ROLLBACK
```

Pesanan yang sudah ter-insert ikut dibatalkan. Di PostgreSQL, satu error membuat seluruh transaksi gagal sampai Anda `ROLLBACK`. `SAVEPOINT` memberi titik balik di tengah transaksi bila Anda ingin membatalkan sebagian saja (contohnya di file yang sama).

Tanpa `BEGIN`, setiap statement (satu perintah SQL) adalah transaksi sendiri (**autocommit**).

### Isolation level dan anomalinya

**Concurrency** berarti beberapa transaksi berjalan dalam rentang waktu yang sama dan bisa saling memengaruhi. Isolation yang sempurna mahal, sehingga standar SQL menyediakan beberapa **isolation level**: seberapa ketat sebuah transaksi dipisahkan dari transaksi lain. Level yang longgar membiarkan **anomali** tertentu:

- **Dirty read:** membaca data yang belum di-commit transaksi lain.
- **Non-repeatable read:** membaca baris yang sama dua kali, hasilnya berbeda.
- **Phantom read:** query yang sama mengembalikan himpunan baris yang berbeda, karena ada baris baru atau hilang.
- **Lost update:** dua transaksi membaca nilai yang sama, lalu tulisan yang satu menimpa yang lain.
- **Write skew:** dua transaksi membaca data yang sama, masing-masing mengubah baris berbeda, dan gabungannya melanggar aturan.

Perilaku di PostgreSQL:

| Isolation level | Dirty read | Non-repeatable read | Phantom read | Anomali serialisasi (mis. write skew) |
|---|---|---|---|---|
| `READ UNCOMMITTED` | Tidak (diperlakukan sama dengan `READ COMMITTED`) | Bisa | Bisa | Bisa |
| `READ COMMITTED` (default) | Tidak | Bisa | Bisa | Bisa |
| `REPEATABLE READ` | Tidak | Tidak | Tidak (lebih ketat dari standar) | Bisa |
| `SERIALIZABLE` | Tidak | Tidak | Tidak | Tidak |

PostgreSQL memakai **MVCC** (multiversion concurrency control): perubahan membuat versi baru dari baris, sehingga pembaca biasa tidak memblokir penulis dan sebaliknya. Pada `READ COMMITTED`, setiap statement melihat data yang sudah di-commit saat statement itu mulai. Pada `REPEATABLE READ`, seluruh transaksi melihat satu **snapshot** (potret data) yang sama.

**Lost update** adalah yang paling sering menjebak pemula:

```mermaid
sequenceDiagram
    participant A as Kasir A
    participant D as Database
    participant B as Kasir B
    A->>D: baca stok (10)
    B->>D: baca stok (10)
    A->>D: tulis stok = 9, COMMIT
    B->>D: tulis stok = 9, COMMIT
    Note over D: 2 buku terjual, stok hanya turun 1
```

Pilihan perbaikannya, mulai dari yang paling sederhana:

1. **Update atomik** (baca dan tulis dalam satu perintah yang tidak bisa disela): `SET stock = stock - 1`. Database menghitung dari nilai terbaru.
2. **Row lock** dengan `SELECT ... FOR UPDATE`: **lock** adalah kunci yang membuat transaksi lain harus menunggu. Perintah ini mengunci baris sampai transaksi selesai, sehingga transaksi lain yang ingin mengunci atau mengubahnya menunggu. Pakai bila aplikasi harus berpikir di antara membaca dan menulis.
3. **Naikkan isolation level** ke `REPEATABLE READ` atau `SERIALIZABLE`: transaksi yang kalah ditolak dengan error, dan aplikasi **harus mengulang** seluruh transaksi. Kodenya `40001` (serialization failure).

Ada juga cara tanpa mengunci: tambahkan kolom `version`, lalu tulis dengan syarat `WHERE id = ... AND version = <versi yang dibaca>` sambil menaikkan nilainya. Bila tidak ada baris yang berubah, transaksi lain sudah mendahului. Ini optimistic concurrency, padanan di database untuk `If-Match` di [F05](../F05-desain-rest-api/README.md).

**Write skew** lebih halus. Aturan toko: minimal satu petugas berjaga. Budi dan Siti sama-sama mengecek (ada 2), lalu masing-masing mengubah barisnya sendiri menjadi tidak berjaga. Tidak ada baris yang berebut, sehingga `REPEATABLE READ` meloloskannya. `SERIALIZABLE` mendeteksi bahwa hasilnya mustahil terjadi bila kedua transaksi dijalankan bergantian, lalu menolak salah satunya.

Satu risiko lain dari lock adalah **deadlock**: A menunggu lock yang dipegang B, dan B menunggu lock yang dipegang A. PostgreSQL mendeteksinya dan membatalkan salah satu (error `40P01`). Cegah dengan mengunci baris selalu dalam urutan yang sama dan menjaga transaksi tetap pendek.

## Praktik

Kita jalankan PostgreSQL di container, memuat data, lalu mengamati anomali dengan dua sesi. Ringkasan semua skrip ada di [README folder kode](./kode/README.md).

### Langkah 1 · Menjalankan PostgreSQL

Pastikan Docker Desktop berjalan. Dari folder `infra/`:

```powershell
docker compose --profile postgres up -d
docker compose --profile postgres ps
```

`docker compose` menjalankan service yang didefinisikan di `infra/`, dan `--profile postgres` memilih hanya PostgreSQL. Tunggu sampai status service `postgres` menunjukkan `(healthy)`. **Container** adalah proses terisolasi yang membawa software beserta isinya, sehingga PostgreSQL tidak perlu dipasang di Windows. Detailnya di [F08](../F08-docker-dasar/README.md).

### Langkah 2 · Menyalin skrip dan membuka psql

`psql` adalah client terminal bawaan PostgreSQL. Di bawah, `cp` menyalin folder ke dalam container dan `exec` menjalankan perintah di dalamnya.

```powershell
docker compose --profile postgres cp ..\00-fondasi\F06-database-relasional-dan-sql postgres:/tmp/
docker compose --profile postgres exec postgres psql -U postgres -d belajar
```

Anda akan melihat prompt `belajar=#`.

### Langkah 3 · Membuat skema dan mengisi data

Di dalam `psql`:

```text
\cd /tmp/F06-database-relasional-dan-sql/kode
\i 01-skema.sql
\i 02-seed.sql
```

Semua tabel berada di **schema** `toko` (di PostgreSQL, schema juga berarti namespace, yaitu wadah bernama untuk tabel di dalam satu database). Periksa hasilnya:

```text
\dt toko.*
\d toko.books
SET search_path TO toko;
SELECT count(*) FROM order_items;
```

`\dt` menampilkan daftar tabel, `\d` struktur satu tabel. Query terakhir menghasilkan `13`. `search_path` berlaku per sesi, jadi setiap membuka `psql` baru Anda perlu menyetelnya lagi. Tekan `q` bila hasil yang panjang dibuka di pager (tampilan per layar).

### Langkah 4 · Menjalankan query materi

Jalankan satu per satu. Buka file-nya di editor, dan tebak hasil tiap query sebelum melihatnya.

```text
\i 03-join-agregasi.sql
\i 04-subquery-cte-window.sql
\i 05-normalisasi.sql
\i 06-index-explain.sql
\i 07-transaksi.sql
```

Dua baris `ERROR` dari `07-transaksi.sql` memang disengaja. Perhatikan juga query Q6 di file `04`:

```text
 id |      waktu_utc      |    waktu_jakarta
----+---------------------+---------------------
  8 | 2026-11-30 18:30:00 | 2026-12-01 01:30:00
(1 row)
```

Pesanan yang sama masuk November menurut UTC dan Desember menurut Jakarta. Simpan waktu sebagai `timestamptz` (PostgreSQL menyimpannya dalam UTC), dan tentukan zona waktu secara eksplisit saat membuat laporan.

### Langkah 5 · Mengamati anomali dengan dua sesi

Buka terminal PowerShell kedua, masuk ke folder `infra/`, lalu jalankan `psql` dengan perintah `exec` dari Langkah 2. Sebut kedua terminal A dan B. Dari salah satunya, siapkan data:

```text
\i /tmp/F06-database-relasional-dan-sql/kode/isolation/00-siapkan.sql
```

Buka `kode/isolation/2-lost-update.sql` di editor, lalu salin tiap blok ke terminal sesuai label `[A]` atau `[B]`. Jangan memakai `\i` untuk file skenario. Awal ceritanya:

```sql
-- File: kode/isolation/2-lost-update.sql
-- [A] langkah 1: aplikasi membaca stok
SET search_path TO toko;
BEGIN;
SELECT stock FROM demo_stock WHERE book_id = 1;

-- [B] langkah 2: aplikasi lain membaca stok yang sama
SET search_path TO toko;
BEGIN;
SELECT stock FROM demo_stock WHERE book_id = 1;
```

Yang akan Anda lihat:

| Bagian | Hasil |
|---|---|
| Langkah 1 sampai 4 (`READ COMMITTED`) | Stok akhir `9`, padahal terjual 2 |
| Langkah 6 (`FOR UPDATE`) | Terminal B diam menunggu sampai A `COMMIT` |
| Langkah 8 | Stok akhir `8` |
| Langkah 12 (`REPEATABLE READ`) | `ERROR:  could not serialize access due to concurrent update` |

Prompt `psql` menampilkan `*` (misalnya `belajar=*#`) saat transaksi sedang terbuka. Ulangi dengan `1-non-repeatable-read.sql` dan `3-write-skew.sql`, jalankan `00-siapkan.sql` sebelum masing-masing.

### Menjalankan dan menguji

Setelah mencoba manual, putar ulang anomali dari satu perintah. Skrip ini memakai extension (modul tambahan PostgreSQL) `dblink` untuk membuka dua koneksi dari satu sesi. Ketik `\q` untuk keluar dari `psql`, lalu:

```powershell
docker compose --profile postgres exec postgres psql -U postgres -d belajar -v ON_ERROR_STOP=1 -f /tmp/F06-database-relasional-dan-sql/kode/isolation/demo-otomatis.sql
```

Hasil yang diharapkan (awalan nama file dan baris lain diringkas):

```text
NOTICE:  dirty read        : B membaca 10, bukan 0 yang belum di-commit
NOTICE:  read committed    : 10 lalu 7
NOTICE:  repeatable read   : 7 lalu 7
NOTICE:  lost update       : 2 buku terjual, stok akhir 9
NOTICE:  update atomik     : stok akhir 8
NOTICE:  write skew REPEATABLE READ: petugas tersisa 0, error -
NOTICE:  write skew SERIALIZABLE   : petugas tersisa 1, error 40001
```

`ON_ERROR_STOP=1` membuat `psql` berhenti dan keluar dengan status gagal pada error pertama. Tanpa itu, skrip terus berjalan walaupun sebuah langkah gagal.

## Konvensi & best practice production

- **Penamaan konsisten.** Di modul ini: `snake_case`, huruf kecil, nama tabel jamak berbahasa Inggris, FK berpola `<entitas>_id`. Banyak tim memilih nama tunggal; yang penting satu gaya per database. Identifier tanpa tanda kutip diubah PostgreSQL menjadi huruf kecil.
- **Aturan data di database.** `NOT NULL`, `UNIQUE`, `CHECK`, dan FK adalah pertahanan terakhir saat kode aplikasi punya bug.
- **Perubahan skema lewat migration.** **Migration** adalah file perubahan skema yang berurutan dan di-commit ke Git, dijalankan oleh tool di setiap environment. Skrip `DROP SCHEMA` di modul ini hanya untuk belajar. Tool migration dibahas di track masing-masing.
- **Sebutkan kolom secara eksplisit**, hindari `SELECT *` di kode aplikasi.
- **Transaksi pendek.** Jangan memanggil API luar atau menunggu input pengguna di dalam transaksi: lock tertahan selama itu.
- **Ukur sebelum membuat index**, dengan data yang ukurannya mendekati production.
- **Hak akses seperlunya.** Aplikasi sebaiknya tidak terhubung sebagai superuser `postgres`. Kita memakainya di sini hanya karena ini mesin belajar.

> [!IMPORTANT]
> **Di production:** bila memakai `REPEATABLE READ` atau `SERIALIZABLE`, siapkan retry untuk error `40001` dan `40P01`. Yang diulang adalah seluruh transaksi, termasuk pembacaan dan keputusan di aplikasi, bukan hanya statement yang gagal. Batasi jumlah percobaannya.

> [!IMPORTANT]
> **Di production:** `CREATE INDEX` biasa memblokir penulisan ke tabel selama index dibangun. Untuk tabel besar yang sedang dipakai, PostgreSQL menyediakan `CREATE INDEX CONCURRENTLY`, yang tidak memblokir penulisan tetapi lebih lama dan tidak boleh dijalankan di dalam blok transaksi.

## Kesalahan umum (anti-pattern)

Semua contoh ada di `kode/08-kesalahan-umum.sql`.

### 1. Menyaring tabel kanan LEFT JOIN di WHERE

```sql
-- File: kode/08-kesalahan-umum.sql
SELECT c.name, count(o.id) AS pesanan_paid
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.id
WHERE o.status = 'PAID'
GROUP BY c.id, c.name
ORDER BY c.id;
```

Akibatnya: Rina, yang tidak punya pesanan, hilang dari laporan. `status`-nya `NULL`, sehingga `WHERE` membuangnya. `LEFT JOIN` diam-diam berperilaku seperti inner join. Perbaikan:

```sql
-- File: kode/08-kesalahan-umum.sql
SELECT c.name, count(o.id) AS pesanan_paid
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.id AND o.status = 'PAID'
GROUP BY c.id, c.name
ORDER BY c.id;
```

### 2. Menjumlahkan setelah JOIN menggandakan baris

```sql
-- File: kode/08-kesalahan-umum.sql
SELECT sum(b.stock) AS total_stok
FROM books b
LEFT JOIN order_items oi ON oi.book_id = b.id;
```

Akibatnya: hasilnya `144`, padahal stok sebenarnya `76`. Buku yang muncul di tiga baris pesanan dihitung tiga kali. Perbaikan: jumlahkan di tabel asalnya, atau agregasikan dulu di CTE sebelum `JOIN`.

```sql
-- File: kode/08-kesalahan-umum.sql
SELECT sum(stock) AS total_stok FROM books;
```

> [!WARNING]
> **Jebakan:** angka yang salah karena penggandaan baris tidak menimbulkan error apa pun. Setiap kali memakai agregat setelah `JOIN` satu-ke-banyak, cocokkan hasilnya dengan query sederhana ke tabel asal.

### 3. NOT IN pada data yang bisa NULL

```sql
-- File: kode/08-kesalahan-umum.sql
SELECT count(*) AS hasil
FROM (VALUES ('Bandung'), ('Medan')) AS kota(nama)
WHERE nama NOT IN (SELECT city FROM customers);
```

Akibatnya: hasilnya `0`, padahal Medan tidak ada di data pelanggan. Karena ada `city` yang `NULL`, database tidak bisa memastikan Medan "tidak ada di daftar". Perbaikan:

```sql
-- File: kode/08-kesalahan-umum.sql
SELECT count(*) AS hasil
FROM (VALUES ('Bandung'), ('Medan')) AS kota(nama)
WHERE NOT EXISTS (SELECT 1 FROM customers c WHERE c.city = kota.nama);
```

### 4. Uang sebagai floating-point

```sql
-- File: kode/08-kesalahan-umum.sql
SELECT 0.1::double precision + 0.2::double precision AS pakai_double,
       0.1::numeric + 0.2::numeric                   AS pakai_numeric;
```

Hasilnya `0.30000000000000004` dan `0.3`. Selisih sekecil itu menumpuk di laporan keuangan. Pakai `numeric`, atau simpan satuan terkecil sebagai bilangan bulat.

### 5. UPDATE atau DELETE tanpa WHERE

```sql
-- File: kode/08-kesalahan-umum.sql
BEGIN;
UPDATE books SET price = 99000;   -- SALAH: lupa WHERE
ROLLBACK;                         -- untung masih di dalam transaksi
```

Akibatnya: semua baris berubah (`UPDATE 8`). Saat memperbaiki data secara manual, biasakan: `BEGIN`, jalankan perintah, periksa jumlah baris yang dilaporkan, baru `COMMIT`.

> [!CAUTION]
> **Keamanan:** jangan pernah menyusun SQL dengan menyambung string dari input pengguna. Itu membuka **SQL injection**: input diperlakukan sebagai perintah. Pakai parameterized query (nilai dikirim terpisah dari teks SQL) yang disediakan driver (library penghubung aplikasi ke database) atau ORM (dijelaskan di bagian berikutnya). Pembahasannya ada di [F09](../F09-dasar-keamanan-aplikasi-web/README.md).

## Di dunia nyata

Pola di modul ini muncul di hampir semua sistem bisnis, apa pun framework-nya:

- **ERP:** dua proses tidak boleh mengambil stok gudang yang sama, dan faktur harus menyimpan harga saat transaksi terjadi.
- **Perbankan:** transfer harus atomik, mutasi umumnya dicatat sebagai baris baru alih-alih diubah, dan saldo adalah tempat klasik terjadinya lost update.
- **SaaS booking:** dua pelanggan memesan slot yang sama. Constraint `UNIQUE` pada kombinasi sumber daya dan slot adalah pengaman yang andal.

Di aplikasi, Anda sering memakai **ORM** (object-relational mapper), library yang memetakan tabel ke object. ORM mengurangi kode berulang, tetapi tetap menghasilkan SQL. Saat endpoint lambat, Anda akan melihat SQL yang dihasilkan, menjalankan `EXPLAIN`, dan memakai pengetahuan di modul ini. Laporan rumit sering lebih jelas ditulis dalam SQL.

Kapan memakai database selain relasional dibahas di [F07](../F07-nosql-dan-caching/README.md).

## Latihan

Sebelum setiap latihan, kembalikan data dengan `\i 01-skema.sql` lalu `\i 02-seed.sql` (dari folder `kode/` di container). Kerjakan dulu di file Anda sendiri, baru buka solusinya. Simpan file itu di folder modul (misalnya `jawaban.sql`), ulangi perintah `cp` dari Langkah 2 di terminal PowerShell, lalu jalankan di `psql` dengan `\i ../jawaban.sql`.

1. **[Dasar]** Tulis tiga query: (a) total belanja **semua** pelanggan dari pesanan `PAID`, termasuk yang nol; (b) buku yang belum pernah terjual di pesanan `PAID`; (c) kategori dengan pendapatan minimal 200.000. Solusi: [latihan-1](./solusi/latihan-1/README.md).
   - *Kriteria selesai:* (a) 5 baris, teratas Siti Rahayu 420.000 dan terbawah Rina Kurnia 0; (b) `Mengelola Stok` dan `Peta yang Hilang`; (c) Pemrograman 740.000 dan Fiksi 230.000.
2. **[Dasar]** Muat `latihan-2-data.sql`, lalu pecah tabel `purchase_sheet` menjadi tabel-tabel 3NF lengkap dengan PK, FK, dan `CHECK`. Pindahkan datanya dengan `INSERT ... SELECT`. Solusi: [latihan-2](./solusi/latihan-2/README.md).
   - *Kriteria selesai:* 2 pemasok, 3 purchase order, 4 baris pembelian. Database menolak baris tanpa PO, buku ganda dalam satu PO, dan jumlah 0. Agar bisa memakai `test.sql` dari solusi tanpa mengintip jawabannya, beri nama tabel Anda `suppliers`, `purchase_orders`, dan `purchase_order_lines`, dengan urutan kolom tabel terakhir `po_no`, `book_id`, `quantity`, `unit_cost`.
3. **[Menengah]** Dengan CTE dan window function, buat (a) dua buku terlaris per kategori (seri diurutkan menurut judul) dan (b) pendapatan bulanan pesanan `PAID` menurut kalender Jakarta, beserta total kumulatif dan selisih dari bulan sebelumnya. Solusi: [latihan-3](./solusi/latihan-3/README.md).
   - *Kriteria selesai:* (a) 5 baris; (b) kumulatif 355.000, 625.000, 1.110.000 dengan selisih kosong, -85.000, 215.000.
4. **[Menengah]** Setelah menjalankan `06-index-explain.sql`, ambil total `quantity` per `book_id` untuk gudang `MKS` selama Maret 2026 (UTC). Lihat plan-nya, buat satu index yang lebih tepat, lalu bandingkan. Solusi: [latihan-4](./solusi/latihan-4/README.md).
   - *Kriteria selesai:* plan menyebut index baru Anda, kedua kondisi ada di `Index Cond`, dan baris `Rows Removed by Filter` hilang. `test.sql` memeriksa nama index `stock_movements_warehouse_time_idx`.
5. **[Tantangan]** Buat proses checkout satu eksemplar buku `id = 3` yang tetap benar saat 20 client menyerbu stok 8. Setiap penjualan dicatat sebagai pesanan berstatus `PAID` di `orders` dan `order_items`. Stok tidak boleh dikurangi berdasarkan angka yang sudah basi. Petunjuk: CTE juga boleh berisi `UPDATE` atau `INSERT` dengan `RETURNING`, dan bagian berikutnya dapat memakai hasilnya lewat `INSERT ... SELECT`. Bila `UPDATE` tidak mengenai baris apa pun, hasilnya kosong. Uji dengan `pgbench`, tool uji beban bawaan PostgreSQL. Solusi (termasuk versi salah untuk pembanding): [latihan-5](./solusi/latihan-5/README.md).
   - *Kriteria selesai:* setelah 100 percobaan, tepat 8 eksemplar terjual, sisa stok 0, dan `test.sql` lulus.

   Simpan skrip Anda sebagai `checkout.sql` di folder modul. Tulis nama tabel lengkap dengan schema (misalnya `toko.books`), karena `pgbench` membuka sesi baru. Dengan data seed yang bersih, jalankan dari folder `infra/`. Opsi `-c 20` berarti 20 client, `-t 5` berarti 5 percobaan per client, `-j 4` memakai 4 thread, dan `-n` melewati `VACUUM` bawaan `pgbench`.

   ```powershell
   $f06 = "/tmp/F06-database-relasional-dan-sql"
   docker compose --profile postgres cp ..\00-fondasi\F06-database-relasional-dan-sql postgres:/tmp/
   docker compose --profile postgres exec postgres psql -U postgres -d belajar -v ON_ERROR_STOP=1 -f "$f06/solusi/latihan-5/siapkan.sql"
   docker compose --profile postgres exec postgres pgbench -U postgres -n -c 20 -j 4 -t 5 -f "$f06/checkout.sql" belajar
   docker compose --profile postgres exec postgres psql -U postgres -d belajar -v ON_ERROR_STOP=1 -f "$f06/solusi/latihan-5/test.sql"
   ```

## Ringkasan

- Database relasional menyimpan data dalam tabel yang dihubungkan key, dan menegakkan aturan lewat constraint.
- Normalisasi sampai 3NF membuat setiap fakta tersimpan di satu tempat. Denormalisasi dilakukan sadar, dengan bukti, dan dengan rencana sinkronisasi.
- `JOIN` menyatukan tabel, `GROUP BY` meringkas, CTE membuat query terbaca, window function menghitung tanpa melebur baris.
- Index mempercepat baca dengan biaya tulis dan ruang. Buktikan dengan `EXPLAIN (ANALYZE)`, jangan menebak. Kolom FK tidak otomatis ter-index.
- Transaksi menjamin ACID. Default PostgreSQL adalah `READ COMMITTED`, yang tidak melindungi pola baca lalu tulis.
- Cegah lost update dengan update atomik atau `FOR UPDATE`. Write skew butuh `SERIALIZABLE` atau lock eksplisit.
- Pada level ketat, serialization failure adalah hal normal yang harus di-retry.

## Referensi resmi

- [PostgreSQL: Tutorial](https://www.postgresql.org/docs/current/tutorial.html)
- [PostgreSQL: Constraints](https://www.postgresql.org/docs/current/ddl-constraints.html)
- [PostgreSQL: Numeric Types](https://www.postgresql.org/docs/current/datatype-numeric.html)
- [PostgreSQL: Date/Time Types](https://www.postgresql.org/docs/current/datatype-datetime.html)
- [PostgreSQL: Subquery Expressions](https://www.postgresql.org/docs/current/functions-subquery.html)
- [PostgreSQL: WITH Queries (CTE)](https://www.postgresql.org/docs/current/queries-with.html)
- [PostgreSQL: Window Functions (tutorial)](https://www.postgresql.org/docs/current/tutorial-window.html)
- [PostgreSQL: Multicolumn Indexes](https://www.postgresql.org/docs/current/indexes-multicolumn.html)
- [PostgreSQL: CREATE INDEX](https://www.postgresql.org/docs/current/sql-createindex.html)
- [PostgreSQL: Using EXPLAIN](https://www.postgresql.org/docs/current/using-explain.html)
- [PostgreSQL: Transaction Isolation](https://www.postgresql.org/docs/current/transaction-iso.html)
- [PostgreSQL: Explicit Locking](https://www.postgresql.org/docs/current/explicit-locking.html)
- [PostgreSQL: psql](https://www.postgresql.org/docs/current/app-psql.html)
- [PostgreSQL: pgbench](https://www.postgresql.org/docs/current/pgbench.html)
- [PostgreSQL: dblink](https://www.postgresql.org/docs/current/dblink.html)
- [PostgreSQL: Versioning Policy](https://www.postgresql.org/support/versioning/)

---

← [F05 · Desain REST API](../F05-desain-rest-api/README.md) · [Fondasi](../README.md) · [Silabus](../../SILABUS.md) · [F07 · NoSQL & caching](../F07-nosql-dan-caching/README.md) →
