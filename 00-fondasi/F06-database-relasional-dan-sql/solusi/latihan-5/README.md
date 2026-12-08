# Solusi · Latihan 5 · Checkout tanpa oversell

Jawaban untuk Latihan 5 di [materi modul ini](../../README.md).

## Prasyarat

Service `postgres` dari `infra/` berjalan dan folder modul sudah disalin ke container (lihat [cara menjalankan](../../kode/README.md#menjalankan)). Data seed harus bersih: jalankan `\i 01-skema.sql` dan `\i 02-seed.sql` di `psql`, lalu keluar dengan `\q`.

## Menjalankan dan menguji

Dari PowerShell di folder `infra/`. `pgbench` mensimulasikan 20 client yang masing-masing mencoba membeli 5 kali (100 percobaan) saat stok hanya 8.

```powershell
$f06 = "/tmp/F06-database-relasional-dan-sql/solusi/latihan-5"
docker compose --profile postgres exec postgres psql -U postgres -d belajar -v ON_ERROR_STOP=1 -f "$f06/siapkan.sql"
docker compose --profile postgres exec postgres pgbench -U postgres -n -c 20 -j 4 -t 5 -f "$f06/aman.sql" belajar
docker compose --profile postgres exec postgres psql -U postgres -d belajar -v ON_ERROR_STOP=1 -f "$f06/test.sql"
```

Hasil yang diharapkan dari perintah terakhir (diringkas):

```text
 sisa_stok | terjual
-----------+---------
         0 |       8
(1 row)

NOTICE:  Latihan 5 LULUS
```

Untuk melihat masalahnya, ulangi ketiga perintah `docker compose` dengan `salah.sql` menggantikan `aman.sql`. `test.sql` akan **gagal**. Pada satu kali percobaan penulis, 100 eksemplar terjual padahal stok awal 8, dan sisa stok tercatat 3. Angka Anda bisa berbeda.

## Kenapa solusinya begini

- **Pengecekan dan pengurangan stok terjadi di satu `UPDATE`.** Pada `READ COMMITTED`, `UPDATE` kedua menunggu yang pertama selesai lalu mengevaluasi ulang `stock >= 1` terhadap nilai terbaru.
- **Pesanan dibuat dari `RETURNING`.** Bila tidak ada baris yang di-update, `reserved` kosong sehingga tidak ada pesanan. Aplikasi mengecek jumlah baris yang ter-insert untuk memberi tahu pembeli bahwa stok habis.
- **Satu statement bersifat atomik**, jadi tidak perlu `BEGIN`/`COMMIT` eksplisit.
- **Alternatif:** `SELECT ... FOR UPDATE` di dalam transaksi. Pilih itu bila keputusan membutuhkan logika aplikasi di antara membaca dan menulis. Konsekuensinya, lock ditahan lebih lama.
- `CHECK (stock >= 0)` tidak menyelamatkan versi salah, karena yang ditulis adalah angka basi yang tidak pernah negatif.
