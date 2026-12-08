# F07 · NoSQL & caching

> **Bagian:** 00 · Fondasi bersama · **Level:** Pemula · **Estimasi:** ±4 jam
>
> **Prasyarat:** [F06 · Database relasional & SQL](../F06-database-relasional-dan-sql/README.md), Docker Desktop yang sudah berjalan ([SETUP bagian 3.3](../../SETUP.md#33-docker-desktop-dengan-wsl2)), Node.js 26

Di modul ini Anda mengenal database di luar model relasional, mencoba Redis dan MongoDB langsung dari terminal, lalu membangun cache kecil dengan Node.js yang bisa dites. Tujuannya bukan mengganti PostgreSQL, melainkan tahu kapan alat lain memang membantu, dan apa harga yang harus dibayar.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Membedakan database key-value, document, column-family, dan graph, serta memilih salah satunya (atau tetap relasional) untuk sebuah kebutuhan.
2. Menjelaskan CAP theorem dan eventual consistency dengan contoh skenario, tanpa slogan "pilih dua dari tiga".
3. Memakai struktur data Redis (string, hash, list, set, sorted set) dan mengatur TTL.
4. Menerapkan dan menguji cache-aside, write-through, dan invalidasi, serta menunjukkan di mana data bisa basi.
5. Menyimpan, mencari, memperbarui, dan mengindeks document di MongoDB.

## Konsep

### Masalah yang diselesaikan

Bayangkan sebuah toko online fiktif. Datanya disimpan di database relasional seperti yang Anda pelajari di F06, dan semuanya baik-baik saja. Lalu muncul tiga keluhan.

Pertama, halaman produk populer dibuka ribuan kali per menit. Setiap kali dibuka, database menjalankan query yang sama dan menghasilkan jawaban yang sama. Pekerjaan itu terbuang.

Kedua, setiap kategori produk punya atribut berbeda. Keyboard punya jenis switch, kopi punya tanggal kedaluwarsa, baju punya ukuran. Memaksakan semuanya ke satu tabel menghasilkan puluhan kolom yang sebagian besar kosong.

Ketiga, toko membuka server database di dua kota. Suatu hari sambungan antarkota putus. Apakah kedua server tetap menerima pesanan, dengan risiko stok yang sama terjual dua kali? Atau salah satunya menolak?

Keluhan pertama dijawab dengan caching (menyimpan salinan jawaban di tempat yang lebih cepat), keluhan kedua dengan model data yang berbeda, dan keluhan ketiga tidak punya jawaban ajaib: Anda harus memilih. CAP theorem menjelaskan pilihan itu.

### Apa itu NoSQL

**NoSQL** adalah sebutan untuk database yang model datanya bukan tabel relasional. Namanya bisa menyesatkan: sebagian punya bahasa query yang mirip SQL, dan NoSQL bukan satu teknologi. Yang umum di antara mereka adalah kecenderungan merancang penyimpanan berdasarkan **cara data diakses**, bukan berdasarkan normalisasi.

Konsekuensinya penting. Di database relasional, Anda memodelkan data lebih dulu, lalu bebas menulis berbagai query dengan JOIN. Di banyak database NoSQL urutannya terbalik: Anda daftarkan dulu query yang dibutuhkan, lalu membentuk data agar query itu murah. Query yang tidak Anda rencanakan bisa menjadi sangat mahal.

### Empat jenis utama

**Key-value.** Seperti kamus raksasa: Anda menyimpan value di bawah sebuah key, lalu mengambilnya dengan key itu. Sangat cepat untuk "ambil sesi `abc123`", buruk untuk "cari semua sesi milik staf". Contoh: Redis, Valkey.

**Document.** Setiap record adalah **document** mirip JSON yang boleh bersarang, berisi object dan array. Database bisa mencari berdasarkan field di dalamnya. Cocok untuk data yang secara alami dibaca sebagai satu kesatuan, misalnya produk beserta atributnya. Contoh: MongoDB.

**Column-family** (sering juga disebut wide-column). Data dikelompokkan ke dalam partisi berdasarkan **partition key**, dan partisi itu disebar ke banyak server. Cocok untuk volume tulis yang sangat besar dengan pola baca yang sudah pasti, misalnya "semua pembacaan sensor mesin 7 pada hari ini". Contoh: Apache Cassandra, yang tidak mendukung JOIN sehingga data sering diduplikasi ke beberapa tabel, satu per query. Jangan tertukar dengan database kolumnar untuk analitik, yang menyimpan data per kolom demi mempercepat agregasi.

**Graph.** Data berupa **node** (benda) dan **relationship** (hubungan berarah antar-node), keduanya boleh punya property. Cocok saat pertanyaannya adalah menelusuri hubungan berlapis, misalnya "temukan rekening yang terhubung lewat tiga perantara" atau rekomendasi "pembeli barang ini juga membeli itu". Contoh: Neo4j.

| Jenis | Bentuk data | Kuat untuk | Lemah untuk |
|---|---|---|---|
| Key-value | key ke value | sesi, cache, counter | mencari berdasarkan isi |
| Document | JSON bersarang | katalog, profil, konten | relasi banyak-ke-banyak yang rumit |
| Column-family | partisi berisi baris | tulis sangat banyak, data berurut waktu | query dadakan dan JOIN |
| Graph | node dan relationship | penelusuran hubungan | agregasi massal sederhana |

Tabel ini gambaran umum, bukan hukum. Produk modern sering merangkap beberapa kemampuan. Modul ini hanya mempraktikkan dua yang paling sering Anda temui: Redis dan MongoDB.

> [!TIP]
> Kalau ragu, mulai dengan database relasional. PostgreSQL bisa menyimpan JSON lewat tipe `jsonb`, sehingga atribut yang bervariasi belum tentu butuh database baru. Setiap database tambahan berarti satu hal lagi yang harus di-backup, dipantau, diamankan, dan dipahami tim.

### Sistem terdistribusi dan replikasi

Satu server database punya dua batas: ia bisa mati, dan kapasitasnya terbatas. Karena itu data sering disalin ke beberapa server. Setiap salinan disebut **replica**. Masing-masing server dalam kelompok itu disebut node, dan keseluruhannya adalah sistem terdistribusi.

Salinan membawa pertanyaan baru: setelah data ditulis di satu node, kapan node lain tahu? Server bisa menunggu replica mengonfirmasi sebelum menjawab (lebih aman, lebih lambat), atau langsung menjawab dan menyalin belakangan. Cara kedua disebut **asynchronous replication**: lebih cepat, tetapi replica bisa tertinggal. Redis secara default memakai cara ini. Dokumentasinya menyatakan terang-terangan bahwa penulisan yang sudah dikonfirmasi masih bisa hilang saat terjadi failover, yaitu saat replica diangkat menggantikan server utama yang gagal.

### CAP theorem

**CAP theorem** membicarakan tiga sifat sistem terdistribusi:

- **Consistency (C):** setiap pembacaan melihat penulisan terakhir yang berhasil, seolah datanya hanya punya satu salinan. Istilah resminya linearizability. Ini berbeda dari C pada ACID, yang berbicara soal aturan integritas data.
- **Availability (A):** setiap request ke node yang hidup akhirnya mendapat jawaban yang berhasil, bukan error atau menunggu tanpa akhir.
- **Partition tolerance (P):** sistem tetap memenuhi jaminannya walaupun jaringan antar-node kehilangan pesan. Putusnya komunikasi ini disebut **network partition**.

Intinya: **ketika network partition terjadi**, sistem tidak bisa menjamin C dan A sekaligus. Kembali ke toko dua kota:

```mermaid
flowchart LR
    U1[Pembeli Jakarta] --> J[(Node Jakarta<br/>stok = 1)]
    U2[Pembeli Surabaya] --> S[(Node Surabaya<br/>stok = 1)]
    J x--x|jaringan putus| S
```

Dua pembeli memesan barang terakhir. Pilihannya:

- **Utamakan C:** node yang tidak bisa memastikan datanya terbaru menolak penulisan. Tidak ada penjualan ganda, tetapi sebagian pembeli melihat error.
- **Utamakan A:** kedua node menerima pesanan. Semua pembeli senang sesaat, lalu saat jaringan pulih Anda harus menyelesaikan konflik, misalnya membatalkan satu pesanan dan meminta maaf.

Tidak ada pilihan yang selalu benar. Saldo rekening biasanya memilih C. Jumlah "suka" pada ulasan produk biasanya memilih A.

Slogan "pilih dua dari tiga" menyesatkan. Di sistem terdistribusi Anda tidak bisa memilih untuk tidak mengalami partition, karena jaringan memang bisa putus. Dan selama tidak ada partition, sistem boleh konsisten sekaligus tersedia. Eric Brewer, pencetus gagasan ini, juga menulis bahwa pilihannya tidak harus satu untuk seluruh sistem: operasi yang berbeda boleh memilih berbeda. Karena itu, hati-hati dengan label seperti "database X adalah AP". Perilakunya sering bergantung pada konfigurasi.

### Eventual consistency

**Eventual consistency** berarti: kalau tidak ada penulisan baru, semua salinan pada akhirnya akan sama. Perhatikan apa yang *tidak* dijanjikan: berapa lama "pada akhirnya" itu, dan nilai apa yang Anda baca sebelum itu tercapai. Lawannya adalah **strong consistency**, saat pembacaan setelah penulisan selalu melihat nilai terbaru.

Gejala yang paling terasa oleh pengguna: ia mengubah nama profil, halaman dimuat ulang, nama lama masih muncul. Penulisan masuk ke node utama, sedangkan pembacaan datang dari replica yang tertinggal. MongoDB, misalnya, secara default membaca dari node utama (primary). Kalau Anda mengubah konfigurasi agar boleh membaca dari node secondary (replica), Anda menerima kemungkinan data basi.

Pertanyaan yang berguna saat merancang fitur bukan "apakah eventual consistency boleh?", melainkan "apa akibatnya kalau data ini basi 5 detik? 5 menit?". Basi 5 menit pada deskripsi produk tidak apa-apa. Basi 5 detik pada hak akses karyawan yang baru diberhentikan bisa jadi masalah.

Anda tidak perlu cluster untuk mengalami hal ini. **Setiap cache adalah salinan data**, jadi cache membawa masalah yang sejenis. Anda akan melihatnya sendiri di demo nanti.

### Redis: data di memori

**Redis** menyimpan data di memori (RAM), sehingga sangat cepat. Ia bisa menulis data ke disk (persistence) lewat snapshot berkala atau append-only file yang mencatat setiap perubahan. Namun untuk cache, rancang aplikasi dengan anggapan isinya boleh hilang kapan saja.

Redis lebih dari sekadar `Map` karena value-nya punya struktur, dan operasi pada struktur itu dikerjakan di server:

| Struktur | Isi | Contoh pemakaian | Perintah inti |
|---|---|---|---|
| String | teks, angka, atau byte | cache JSON, counter | `SET`, `GET`, `INCR` |
| Hash | pasangan field-value | data sesi, satu object | `HSET`, `HGET`, `HGETALL` |
| List | deretan terurut menurut penyisipan | antrean sederhana | `RPUSH`, `LPOP`, `LRANGE` |
| Set | anggota unik tanpa urutan | tag, daftar unik | `SADD`, `SISMEMBER` |
| Sorted set | anggota unik dengan skor | peringkat | `ZADD`, `ZINCRBY`, `ZRANGE` |

Redis punya tipe lain (misalnya stream), tetapi lima ini cukup untuk memulai.

Satu perintah Redis bersifat atomik: perintah dari client lain tidak menyelip di tengahnya. Karena itu `INCR` aman dipakai banyak instance aplikasi sekaligus, sedangkan "`GET`, tambah satu di aplikasi, lalu `SET`" tidak aman.

Redis tidak mewajibkan bentuk nama key tertentu. Konvensi yang umum adalah memisahkan bagian dengan titik dua, misalnya `product:KB-01` atau `session:abc123`.

### TTL: data yang kedaluwarsa sendiri

**TTL** (time to live) adalah sisa umur sebuah key. Setelah habis, Redis menghapusnya. TTL cocok untuk kode OTP (kode sekali pakai, misalnya yang dikirim lewat SMS), sesi login, dan entri cache.

Perintah `TTL` mengembalikan sisa umur dalam detik, `-1` bila key ada tetapi tidak punya batas umur, dan `-2` bila key tidak ada. Satu perilaku sering mengejutkan: `SET` pada key yang sudah ada **menghapus TTL lama**, kecuali Anda menambahkan opsi `KEEPTTL`. Perintah yang hanya mengubah isi, seperti `INCR` atau `HSET`, membiarkan TTL apa adanya.

TTL berbeda dari **eviction**, yaitu penghapusan paksa saat memori mencapai batas `maxmemory`. TTL adalah aturan Anda tentang kesegaran data. Eviction adalah cara Redis bertahan saat penuh, mengikuti `maxmemory-policy`, misalnya `allkeys-lru` yang membuang key yang paling lama tidak dipakai.

### Pola caching

**Cache** adalah salinan data di tempat yang lebih cepat daripada sumbernya. Sumber aslinya disebut **source of truth**: kalau cache dan database berbeda, database yang benar. Saat data yang dicari ada di cache, itu **cache hit**. Saat tidak ada, itu **cache miss**.

**Cache-aside** adalah pola yang paling umum. Aplikasi sendiri yang mengatur cache:

```mermaid
sequenceDiagram
    participant App as Aplikasi
    participant C as Cache
    participant DB as Database
    App->>C: get product:KB-01
    C-->>App: tidak ada (miss)
    App->>DB: SELECT produk KB-01
    DB-->>App: data produk
    App->>C: set product:KB-01 (TTL 60 detik)
    Note over App,C: request berikutnya berhenti di cache (hit)
```

Kelebihannya: hanya data yang benar-benar diminta yang masuk cache, dan kalau cache mati, aplikasi masih bisa membaca database (asalkan kodenya menangani error dari cache, dan database sanggup menampung lonjakannya). Kekurangannya: pembacaan pertama selalu lambat, dan Anda yang bertanggung jawab atas kesegaran data.

**Write-through** mengubah jalur tulis: setiap perubahan ditulis ke database dan ke cache dalam satu operasi aplikasi, sehingga pembacaan berikutnya langsung hit dengan nilai baru. Harganya: penulisan menjadi lebih lambat, data yang mungkin tidak pernah dibaca ikut memenuhi cache, dan dua penulisan itu tidak atomik. Kalau database berhasil tetapi cache gagal, cache masih berisi nilai lama. Pada sebagian produk cache, write-through dikerjakan oleh cache itu sendiri. Di contoh modul ini, aplikasilah yang menulis ke keduanya.

Ada juga **write-behind** (write-back): tulis ke cache dulu, database menyusul. Cepat, tetapi data bisa hilang sebelum sampai ke database. Pakai hanya bila Anda sengaja menerima risiko itu.

**Invalidasi** adalah membuang atau memperbarui entri cache yang sudah tidak sesuai dengan sumbernya. Dua alat utamanya:

1. **TTL**, sebagai jaring pengaman. Data basi bertahan paling lama kira-kira selama TTL.
2. **Hapus saat menulis.** Setelah database berubah, hapus key terkait.

Urutannya penting: **tulis database dulu, baru hapus cache.** Kalau dibalik, request lain bisa menyelip, mengalami miss, membaca nilai lama dari database yang belum berubah, lalu menyimpannya ke cache. Urutan yang benar pun masih punya celah yang lebih sempit, yang akan Anda tangani di Latihan 5.

Kenapa menghapus, bukan memperbarui? Kalau dua penulisan berjalan bersamaan dan keduanya memperbarui cache, nilai bisa sampai di cache dengan urutan yang terbalik dari urutan di database. Entri yang dihapus tidak punya nilai yang bisa salah urut. Ini juga trade-off yang harus Anda timbang saat memilih write-through.

### MongoDB dasar

**MongoDB** adalah document database. Padanan istilahnya dengan dunia relasional:

| Relasional | MongoDB |
|---|---|
| database | database |
| tabel | collection |
| baris | document |
| kolom | field |
| primary key | `_id` |

Document disimpan dalam **BSON**, bentuk biner mirip JSON dengan tipe tambahan seperti tanggal dan `Decimal128` untuk angka desimal. Setiap document di collection biasa punya `_id` yang unik, dan ukuran satu document dibatasi 16 MiB.

Keputusan desain terbesar adalah **embed atau reference**. Embed berarti menyimpan data terkait di dalam document yang sama, misalnya item di dalam pesanan. Reference berarti menyimpan `_id` yang menunjuk document lain. Patokan dari dokumentasi MongoDB: embed data yang dibaca dan diubah bersama. Pakai reference bila datanya besar, bertambah tanpa batas, atau diubah sendiri-sendiri.

Penulisan pada **satu document bersifat atomik**, termasuk ketika mengubah banyak field di dalamnya. Perubahan lintas document bisa dibungkus transaksi (butuh replica set, yaitu kelompok server yang saling menyalin data, atau sharded cluster, yaitu data yang dibagi ke banyak server; karena itu tidak bisa dicoba di container tunggal modul ini), tetapi biayanya lebih tinggi. Desain document yang baik sering membuat transaksi tidak diperlukan.

"Skema fleksibel" berarti database tidak mewajibkan bentuk tertentu sejak awal, bukan berarti data Anda tidak punya skema. Skemanya pindah ke kode aplikasi, kecuali Anda menegakkannya dengan **schema validation**.

## Praktik

Semua file ada di folder [`kode/`](kode/README.md). Komentar di kode ditulis dalam bahasa Indonesia agar mudah dipelajari; di banyak tim, komentar ditulis dalam bahasa Inggris.

### Langkah 1 · Menjalankan Redis dan MongoDB

Docker baru dibahas di F08. Untuk sekarang, cukup tahu bahwa **container** adalah cara menjalankan sebuah program lengkap dengan lingkungannya tanpa memasangnya di Windows, dan **image** adalah cetakannya. `docker run -d` membuat container dari image lalu menjalankannya di latar belakang, `--name` memberinya nama, dan `docker exec` menjalankan perintah di dalam container yang sudah berjalan. Jalankan di PowerShell:

```powershell
docker run -d --name belajar-f07-redis redis:7-alpine
docker run -d --name belajar-f07-mongo mongo:7
```

Pada pemakaian pertama, Docker mengunduh image-nya (image MongoDB berukuran sekitar 1 GB). Tidak ada port yang dibuka ke Windows: kita menjalankan client dari dalam container dengan `docker exec`. Tunggu beberapa detik, lalu cek:

```powershell
docker exec belajar-f07-redis redis-cli ping
docker exec belajar-f07-mongo mongosh --quiet --eval "db.adminCommand('ping').ok"
```

Hasil yang diharapkan adalah `PONG` dan `1`.

> [!NOTE]
> Perintah dan keluaran di modul ini diuji dengan Redis 7.4 dan MongoDB 7.0. Folder [`infra/`](../../infra/README.md) yang dipakai F06, F08, dan modul-modul track memakai versi yang lebih baru dan mewajibkan password. Soal lisensi: Redis 7.4 berlisensi RSALv2 atau SSPLv1, sedangkan mulai Redis 8 ada tambahan pilihan AGPLv3. Valkey adalah turunan open source berlisensi BSD.

### Langkah 2 · Struktur data Redis

Masuk ke `redis-cli` secara interaktif:

```powershell
docker exec -it belajar-f07-redis redis-cli
```

Ketik perintah satu per satu (teks sebelum `>` adalah prompt, tidak diketik). Mulai dari string dan counter:

```text
127.0.0.1:6379> SET product:KB-01:name "Keyboard"
OK
127.0.0.1:6379> GET product:KB-01:name
"Keyboard"
127.0.0.1:6379> INCR product:KB-01:views
(integer) 1
127.0.0.1:6379> INCR product:KB-01:views
(integer) 2
```

`INCR` pada key yang belum ada menganggap nilai awalnya 0. Lalu hash, untuk satu object dengan beberapa field:

```text
127.0.0.1:6379> HSET product:KB-01 name "Keyboard" priceIdr 250000 stock 12
(integer) 3
127.0.0.1:6379> HINCRBY product:KB-01 stock -1
(integer) 11
127.0.0.1:6379> HGETALL product:KB-01
1) "name"
2) "Keyboard"
3) "priceIdr"
4) "250000"
5) "stock"
6) "11"
```

Berikutnya list sebagai antrean (masuk dari kanan, keluar dari kiri), dan set yang menolak duplikat:

```text
127.0.0.1:6379> RPUSH queue:email order-1001 order-1002
(integer) 2
127.0.0.1:6379> LPOP queue:email
"order-1001"
127.0.0.1:6379> SADD product:KB-01:tags elektronik promo elektronik
(integer) 2
127.0.0.1:6379> SISMEMBER product:KB-01:tags promo
(integer) 1
```

Angka `2` pada `SADD` berarti hanya dua anggota yang benar-benar ditambahkan walaupun Anda mengirim tiga. Terakhir, sorted set untuk peringkat produk terlaris:

```text
127.0.0.1:6379> ZADD bestseller 5 KB-01 12 MS-02 8 MN-03
(integer) 3
127.0.0.1:6379> ZINCRBY bestseller 10 KB-01
"15"
127.0.0.1:6379> ZRANGE bestseller 0 1 REV WITHSCORES
1) "KB-01"
2) "15"
3) "MS-02"
4) "12"
```

Opsi `REV` membalik urutan sehingga skor terbesar tampil lebih dulu (tersedia sejak Redis 6.2). Di banyak tutorial lama Anda akan menemukan `ZREVRANGE`; perintah itu masih jalan, tetapi sudah berstatus deprecated.

Setiap key hanya punya satu tipe. Coba perlakukan hash sebagai string:

```text
127.0.0.1:6379> GET product:KB-01
(error) WRONGTYPE Operation against a key holding the wrong kind of value
127.0.0.1:6379> TYPE product:KB-01
hash
```

### Langkah 3 · TTL

```text
127.0.0.1:6379> SET otp:budi 481516 EX 300
OK
127.0.0.1:6379> TTL otp:budi
(integer) 300
127.0.0.1:6379> TTL product:KB-01:name
(integer) -1
127.0.0.1:6379> TTL tidak:ada
(integer) -2
127.0.0.1:6379> SET otp:budi 234200
OK
127.0.0.1:6379> TTL otp:budi
(integer) -1
```

Sisa TTL bergantung pada jeda Anda mengetik, jadi angka sedikit di bawah 300 itu normal. Perhatikan bahwa `SET` kedua membuat OTP itu hidup tanpa batas. Pasang lagi TTL, lalu pertahankan saat menimpa:

```text
127.0.0.1:6379> EXPIRE otp:budi 300
(integer) 1
127.0.0.1:6379> SET otp:budi 108000 KEEPTTL
OK
127.0.0.1:6379> TTL otp:budi
(integer) 300
```

Bagaimana kalau value dan TTL tidak bisa dipasang dalam satu perintah, misalnya `HSET` lalu `EXPIRE`? Kirim `MULTI`, lalu kedua perintah itu, lalu `EXEC`. Perintah di antaranya diantrekan (dijawab `QUEUED`) dan baru dijalankan berurutan saat `EXEC`, tanpa disela client lain. Ini bukan transaksi seperti di F06: tidak ada rollback bila salah satu perintah gagal saat dijalankan.

Ketik `exit` untuk keluar. Perintah-perintah tadi juga tersedia sebagai skrip di `kode/redis/dasar.redis`. Skrip itu diawali `FLUSHDB`, yang **menghapus semua key** di database aktif, jadi jalankan hanya di container latihan. Pakai PowerShell 7 (lihat [SETUP bagian 2.2](../../SETUP.md#22-powershell-7)); Windows PowerShell 5.1 bisa mengirim teks pipeline dengan encoding lain sehingga perintah pertama gagal dikenali:

```powershell
# dari folder kode/
Get-Content ./redis/dasar.redis | Where-Object { $_ -and $_ -notmatch '^#' } | docker exec -i belajar-f07-redis redis-cli --no-raw
```

### Langkah 4 · MongoDB dengan mongosh

`mongosh` adalah shell MongoDB, dan bahasanya JavaScript. Skrip [`kode/mongo/dasar.js`](kode/mongo/dasar.js) mengerjakan beberapa hal secara berurutan. Salin ke container lalu jalankan:

```powershell
# dari folder kode/
docker cp ./mongo/dasar.js belajar-f07-mongo:/tmp/dasar.js
docker exec belajar-f07-mongo mongosh --quiet /tmp/dasar.js
```

Di dalam skrip, `shop` adalah database latihan. Database dan collection dibuat otomatis saat pertama kali diisi.

**Insert.** Perhatikan bahwa ketiga produk punya field berbeda:

```javascript
// File: mongo/dasar.js
shop.products.insertMany([
  {
    _id: 'KB-01', name: 'Keyboard', priceIdr: 250000, stock: 12,
    tags: ['elektronik', 'promo'], specs: { layout: 'TKL', switchType: 'red' },
  },
  { _id: 'MS-02', name: 'Mouse', priceIdr: 120000, stock: 40, tags: ['elektronik'] },
  { _id: 'KP-03', name: 'Kopi bubuk', priceIdr: 45000, stock: 0, expiresOn: ISODate('2027-06-30') },
]);
```

**Query.** Argumen pertama `find` adalah filter, argumen kedua projection (field yang diambil). Filter `{ tags: 'elektronik' }` cocok bila array `tags` memuat nilai itu, dan notasi titik seperti `'specs.layout'` menjangkau sub-document.

**Update atomik.** Kata berawalan `$` adalah operator MongoDB: `$gte` berarti lebih besar atau sama dengan, `$inc` menambah nilai field (angka negatif berarti mengurangi), dan `$set` menggantinya. Syarat "stok cukup" dan pengurangannya dikirim sebagai satu operasi:

```javascript
// File: mongo/dasar.js
const take = (qty) =>
  shop.products.updateOne({ _id: 'KB-01', stock: { $gte: qty } }, { $inc: { stock: -qty } });
print('ambil 10:', take(10).modifiedCount);
print('ambil 10 lagi:', take(10).modifiedCount);
print('sisa stok:', shop.products.findOne({ _id: 'KB-01' }).stock);
```

Keluarannya:

```text
ambil 10: 1
ambil 10 lagi: 0
sisa stok: 2
```

Percobaan kedua tidak mengubah apa pun karena filternya tidak cocok. Aplikasi memeriksa `modifiedCount` untuk tahu apakah pengambilan berhasil.

**Index.** Sama seperti di F06, tanpa index yang sesuai database memeriksa semua data. Skrip membaca query plan sebelum dan sesudah `createIndex({ name: 1 })`:

```text
tanpa index: COLLSCAN
dengan index: FETCH <- IXSCAN
```

`COLLSCAN` berarti seluruh collection dipindai. `IXSCAN` berarti index dipakai, lalu `FETCH` mengambil document-nya.

**Validasi skema.** Skrip sengaja salah mengetik `stock` menjadi `stcok`. MongoDB menerimanya tanpa protes. Setelah validator `$jsonSchema` dipasang, document yang sama ditolak:

```text
produk tanpa field stock: 1
ditolak: Document failed validation
```

### Langkah 5 · Cache-aside dengan Node.js

Sekarang kita buat sisi aplikasinya. Agar fokus pada pola, tidak ada package yang dipasang: cache-nya `Map` dengan TTL, dan "database"-nya object di memori yang menghitung berapa kali dibaca. Object pengganti database itu disebut repository (bagian kode yang mengurus akses data). Logika cache ada di service, yang memakai repository dan cache. Setiap produk dikenali dari SKU (kode unik barang), misalnya `KB-01`.

Anda akan melihat `async` dan `await`. Membaca database butuh waktu, sehingga method-nya mengembalikan **Promise**, object yang mewakili hasil yang belum tersedia. `await` menunggu hasil itu, dan hanya boleh dipakai di dalam function `async` atau di level teratas file `.mjs`. **Class** adalah cetakan untuk membuat object, function di dalamnya disebut method, dan `constructor` adalah method yang dijalankan saat object dibuat. Nama berawalan `#` adalah field private, hanya bisa diakses dari dalam class-nya.

Inti cache ada di `get`. Jam (`clock`) di-inject, artinya diberikan dari luar lewat constructor, supaya test bisa memajukan waktu tanpa menunggu sungguhan:

```javascript
// File: src/ttl-cache.mjs
  get(key) {
    const entry = this.#entries.get(key);
    if (entry === undefined) return undefined;

    if (this.#clock() >= entry.expiresAt) {
      this.#entries.delete(key); // dibuang saat diakses (lazy expiration)
      return undefined;
    }
    // Kembalikan salinan, supaya pemanggil tidak bisa mengubah isi cache diam-diam.
    return structuredClone(entry.value);
  }
```

Lazy expiration berarti entri kedaluwarsa baru dibuang saat ada yang mencarinya. Redis juga melakukan itu, ditambah pembersihan berkala. Cache buatan kita tidak punya pembersihan berkala maupun batas ukuran, jadi **bukan untuk production**: entri yang tidak pernah dibaca lagi akan menumpuk.

Ketiga pola ada di service:

```javascript
// File: src/product-service.mjs
  // Cache-aside: cek cache, kalau miss baca database lalu isi cache.
  async getBySku(sku) {
    const key = keyOf(sku);

    const cached = this.#cache.get(key);
    if (cached !== undefined) return cached;

    const product = await this.#repository.findBySku(sku);
    if (product !== null) {
      this.#cache.set(key, product, TTL_MS);
    }
    return product;
  }

  // Invalidasi: tulis database dulu, baru hapus entri cache.
  async changePrice(sku, priceIdr) {
    const updated = await this.#repository.updatePrice(sku, priceIdr);
    this.#cache.delete(keyOf(sku));
    return updated;
  }

  // Write-through: tulis database, lalu langsung isi cache dengan nilai baru.
  async changePriceWriteThrough(sku, priceIdr) {
    const updated = await this.#repository.updatePrice(sku, priceIdr);
    this.#cache.set(keyOf(sku), updated, TTL_MS);
    return updated;
  }
```

Harga disimpan sebagai rupiah utuh (integer), bukan floating-point.

### Menjalankan dan menguji

```powershell
# dari folder kode/
node demo.mjs
node --test
```

Keluaran demo:

```text
--- cache-aside ---
A baca ke-1: harga 250000 (MISS, dari database)
A baca ke-2: harga 250000 (HIT, dari cache)
B baca ke-1: harga 250000 (MISS, dari database)
--- A mengubah harga lalu invalidasi cache miliknya ---
A baca: harga 275000 (MISS, dari database)
B baca: harga 250000 (HIT, dari cache)
--- 60 detik berlalu, TTL di B habis ---
B baca: harga 275000 (MISS, dari database)
```

Perhatikan baris `B baca: harga 250000`. Demo menjalankan dua instance aplikasi, masing-masing dengan cache lokal sendiri. A menghapus cache miliknya, tetapi tidak bisa menjangkau cache B. B menyajikan harga lama sampai TTL habis: data basi yang baru konsisten belakangan, dalam skala kecil. Cache bersama seperti Redis menghilangkan masalah *ini*, karena semua instance membaca dan menghapus key yang sama.

`node --test` harus melaporkan 9 test lulus. Buka `test/product-service.test.mjs` dan lihat bagaimana `readCount` dipakai untuk membuktikan hit atau miss, bukan dengan mengukur waktu.

Setelah selesai dengan modul ini dan latihannya, hapus container latihan. Opsi `-v` ikut menghapus volume datanya:

```powershell
docker rm -f -v belajar-f07-redis belajar-f07-mongo
```

## Konvensi & best practice production

**Beri setiap entri cache TTL.** Invalidasi lewat kode bisa terlewat: ada jalur update baru yang lupa menghapus key, atau seseorang mengubah data langsung di database. TTL membatasi kerusakannya.

**Samakan pola nama key**, misalnya `layanan:entity:versi:id`. Kalau bentuk data yang di-cache berubah di rilis baru, naikkan versinya (`toko:product:v2:KB-01`) agar kode baru tidak membaca bentuk lama.

**Pasang batas memori dan eviction policy.** Di container latihan tadi, perintah `CONFIG GET maxmemory maxmemory-policy` menunjukkan `0` (tanpa batas) dan `noeviction`. Untuk cache, tetapkan `maxmemory` dan policy seperti `allkeys-lru`. Pisahkan instance cache dari instance yang menyimpan data yang tidak boleh hilang.

**Tambahkan jitter pada TTL.** Kalau ribuan key dibuat bersamaan dengan TTL sama persis, semuanya kedaluwarsa bersamaan dan database diserbu. **Jitter** adalah selisih acak kecil, misalnya TTL 60 detik ditambah 0 sampai 10 detik.

**Lindungi database dari cache stampede.** **Cache stampede** terjadi saat satu key populer kedaluwarsa dan banyak request serentak membangunnya ulang. Latihan 4 menunjukkan satu pencegahannya.

**Ukur hit ratio**, yaitu persentase pembacaan yang hit. Cache yang jarang hit hanya menambah satu perjalanan jaringan dan satu tempat data bisa basi. Redis menyediakan angka `keyspace_hits` dan `keyspace_misses` lewat perintah `INFO stats`.

**Di MongoDB, buat index sesuai query nyata dan pasang validator** untuk field yang wajib benar.

> [!IMPORTANT]
> **Di production:** anggap cache bisa mati atau kosong kapan saja. Pasang timeout pendek pada panggilan ke cache, tangani error-nya dengan membaca database, dan pastikan database sanggup menahan beban saat cache baru dinyalakan dan masih kosong.

> [!CAUTION]
> **Keamanan:** jangan mengekspos Redis atau MongoDB ke internet, aktifkan autentikasi, dan jangan menyimpan data sensitif di cache tanpa alasan kuat. Key cache untuk data milik pengguna harus memuat identitas pemiliknya (dan tenant-nya). Key `invoice-terakhir` tanpa ID pengguna akan menampilkan invoice orang lain.

## Kesalahan umum (anti-pattern)

### 1. Entri cache tanpa TTL

```text
127.0.0.1:6379> SET cache:product:KB-01 data
OK
127.0.0.1:6379> TTL cache:product:KB-01
(integer) -1
```

Akibatnya: kalau satu invalidasi terlewat, data basi itu hidup terus, dan memori terus bertambah. Perbaikannya:

```text
127.0.0.1:6379> SET cache:product:KB-01 data EX 300
OK
```

Pasang TTL di perintah `SET` yang sama. Kalau `SET` lalu `EXPIRE` dikirim terpisah, aplikasi yang mati di antaranya meninggalkan key tanpa batas umur.

### 2. Menghapus cache sebelum menulis database

```javascript
// File: test/urutan-invalidasi.test.mjs
  // Versi SALAH, dengan request baca yang menyelip di tengah.
  cache.delete('product:KB-01');
  await service.getBySku('KB-01'); // request lain: miss, mengisi harga lama
  await repository.updatePrice('KB-01', 275_000);
```

Akibatnya: cache berisi harga lama sampai TTL habis, walaupun database sudah benar. Test di file itu membuktikannya. Perbaikannya adalah urutan yang dipakai `changePrice`:

```javascript
// File: src/product-service.mjs
    const updated = await this.#repository.updatePrice(sku, priceIdr);
    this.#cache.delete(keyOf(sku));
```

### 3. Baca, hitung di aplikasi, lalu tulis

```javascript
// File: mongo/lost-update.js
const readByAni = shop.stocks.findOne({ _id: 'KB-01' }).stock;
const readByBudi = shop.stocks.findOne({ _id: 'KB-01' }).stock;
shop.stocks.updateOne({ _id: 'KB-01' }, { $set: { stock: readByAni - 3 } });
shop.stocks.updateOne({ _id: 'KB-01' }, { $set: { stock: readByBudi - 4 } });
```

Akibatnya: stok awal 10, terjual 7, tetapi sisanya tercatat 6. Pengurangan milik Ani tertimpa (lost update, anomali yang sama dengan di [F06](../F06-database-relasional-dan-sql/README.md)). Perbaikannya:

```javascript
// File: mongo/lost-update.js
shop.stocks.updateOne({ _id: 'KB-01', stock: { $gte: 3 } }, { $inc: { stock: -3 } });
shop.stocks.updateOne({ _id: 'KB-01', stock: { $gte: 4 } }, { $inc: { stock: -4 } });
```

Hasilnya 3. Jalankan skripnya dengan cara yang sama seperti `dasar.js`.

> [!WARNING]
> **Jebakan:** atomik per perintah atau per document tidak membuat *rangkaian* perintah menjadi atomik. Begitu keputusan diambil di aplikasi berdasarkan data yang dibaca sebelumnya, data itu bisa sudah berubah.

### 4. Memakai `KEYS` di kode aplikasi

`KEYS product:*` terasa praktis untuk mencari semua cache produk. Perintah itu memindai seluruh keyspace (kumpulan semua key) dalam sekali jalan, sehingga di database besar request lain ikut tertahan. Dokumentasi Redis memperingatkan agar tidak memakainya di kode aplikasi. Pakai `SCAN`, yang memindai bertahap:

```text
127.0.0.1:6379> SCAN 0 MATCH product:* COUNT 100
1) "0"
2) 1) "product:KB-01:views"
   2) "product:KB-01:name"
   3) "product:KB-01:tags"
   4) "product:KB-01"
```

Angka pertama adalah cursor, penanda posisi pemindaian. Ulangi `SCAN` dengan cursor yang dikembalikan sampai nilainya `0`. Urutan hasilnya tidak dijamin, dan sebuah key bisa muncul lebih dari sekali, jadi kode Anda harus tahan terhadap duplikat. Lebih baik lagi, rancang agar Anda tahu persis key mana yang harus dihapus.

### 5. Memakai cache untuk menutupi query yang lambat

Query yang butuh 3 detik karena tidak punya index tetap butuh 3 detik pada setiap miss. Periksa query plan dan index lebih dulu, baru pertimbangkan cache.

## Di dunia nyata

**Satu aplikasi, beberapa penyimpanan.** Susunan yang umum: database relasional sebagai source of truth untuk transaksi, Redis untuk cache, sesi, dan rate limiting, lalu penyimpanan lain hanya bila ada kebutuhan yang jelas. Rate limiting berarti membatasi jumlah request dalam rentang waktu tertentu. Memakai beberapa jenis database dalam satu sistem disebut polyglot persistence. Setiap tambahan berarti ada data yang harus disinkronkan.

**ERP dan sistem internal.** Data referensi seperti daftar satuan, kategori barang, atau kurs harian sering dibaca dan jarang berubah, sehingga cocok di-cache. Stok yang menentukan boleh tidaknya barang keluar tetap dibaca dari database di dalam transaksi.

**Perbankan.** Saldo dan mutasi membutuhkan transaksi yang kuat, sehingga keputusan debit tidak diambil dari cache. Cache cocok untuk hal seperti konfigurasi produk, daftar kode bank, atau pembatasan percobaan OTP.

**SaaS dan startup.** Document database menarik untuk data yang bentuknya berbeda per tenant (satu organisasi pelanggan di aplikasi yang dipakai bersama), misalnya form booking dengan field kustom. Di sini disiplin yang paling penting adalah menyertakan tenant ID di setiap query, index, dan key cache.

Perhatikan polanya: pertanyaan yang diajukan bukan "database mana yang paling cepat", melainkan "data ini boleh basi berapa lama, boleh hilang atau tidak, dan dibaca dengan cara apa".

## Latihan

Untuk Latihan 3 sampai 5, salin folder `kode/` ke folder baru, ubah salinannya, dan tulis test dengan meniru pola di `test/product-service.test.mjs`. Jalankan dengan `node --test`, lalu bandingkan dengan solusinya.

1. **[Dasar]** Dengan `redis-cli`, simpan sesi login sebagai hash berumur 30 menit, buat counter rate limit (penghitung request untuk membatasi jumlahnya) berjendela 60 detik per pengguna yang umurnya tidak diperpanjang oleh request berikutnya, dan tampilkan tiga produk terlaris dari sorted set. Petunjuk: pakai `MULTI` dari Langkah 3, dan opsi `NX` pada `EXPIRE` yang memasang TTL hanya bila key belum punya TTL. [Solusi](solusi/latihan-1/README.md).
   - *Kriteria selesai:* `TTL` sesi mendekati 1800; setelah enam `INCR` nilai counter 6 dan `TTL`-nya tidak lebih dari 60; tiga anggota dengan skor tertinggi tampil terurut dari yang terbesar.
2. **[Dasar]** Di MongoDB, buat collection `orders` dengan item yang di-embed, cari pesanan yang berisi SKU tertentu, hitung total belanja per pelanggan dengan `aggregate` (rangkaian tahap pengolahan: `$unwind` memecah array menjadi satu document per elemen, lalu `$group` mengelompokkan dan menjumlahkan dengan `$sum`; contoh sintaksnya ada di [dokumentasi aggregation](https://www.mongodb.com/docs/manual/core/aggregation-pipeline/)), lalu tambahkan index pada `customer`. [Solusi](solusi/latihan-2/README.md).
   - *Kriteria selesai:* total per pelanggan cocok dengan hitungan tangan Anda, query plan berubah dari `COLLSCAN` ke `IXSCAN`, dan Anda bisa menjelaskan dalam satu kalimat kenapa item di-embed.
3. **[Menengah]** SKU yang tidak ada selalu menembus ke database. Tambahkan **negative caching**: simpan hasil "tidak ada" dengan TTL 5 detik. [Solusi](solusi/latihan-3/README.md).
   - *Kriteria selesai:* test membuktikan dua pencarian SKU yang sama hanya sekali membaca database, dan setelah 5 detik database dibaca lagi.
4. **[Menengah]** Buat 100 pemanggilan `getBySku` serentak saat cache kosong, periksa `readCount`, lalu perbaiki agar hanya satu yang membaca database. Teknik ini disebut single-flight. Petunjuk: `Promise.all` menunggu banyak Promise sekaligus; simpan Promise pembacaan yang sedang berjalan di sebuah `Map` per key. [Solusi](solusi/latihan-4/README.md).
   - *Kriteria selesai:* `readCount` bernilai 1 untuk 100 pemanggilan serentak, dan satu kegagalan database tidak membuat key itu macet.
5. **[Tantangan]** Reproduksi race condition (hasil yang salah karena urutan dua pekerjaan yang berjalan bersamaan) ini dalam test: pembacaan lambat mengambil harga lama, harga diubah dan cache diinvalidasi, lalu pembacaan lambat selesai dan menyimpan harga lama. Perbaiki. Petunjuk: buat repository turunan yang menahan hasil baca pertama sampai Anda melepasnya, dengan bantuan `Promise.withResolvers()`. [Solusi](solusi/latihan-5/README.md).
   - *Kriteria selesai:* test gagal pada kode awal dan lulus setelah perbaikan, dan Anda bisa menjelaskan kenapa perbaikan Anda belum cukup bila aplikasi berjalan lebih dari satu instance.

## Ringkasan

- NoSQL mencakup model yang berbeda: key-value, document, column-family, dan graph. Pilih berdasarkan pola akses, dan jangan menambah database tanpa alasan.
- CAP: saat network partition terjadi, sistem harus mengorbankan consistency atau availability. Tanpa partition, keduanya bisa dimiliki.
- Eventual consistency menjanjikan salinan akan sama pada akhirnya, tanpa menjanjikan kapan. Cache adalah salinan, jadi bisa basi.
- Redis menyediakan struktur data di memori. `SET` biasa menghapus TTL lama.
- Cache-aside: baca cache, kalau miss baca database dan isi cache. Saat menulis, ubah database dulu lalu hapus key.
- Write-through membuat cache langsung segar, tetapi dua penulisannya tidak atomik.
- Tetap beri TTL walaupun sudah ada invalidasi.
- MongoDB: embed data yang dibaca bersama, manfaatkan atomisitas per document, dan tegakkan skema dengan validator.

## Referensi resmi

- [Redis · Data types](https://redis.io/docs/latest/develop/data-types/)
- [Redis · Perintah SET](https://redis.io/docs/latest/commands/set/)
- [Redis · Perintah EXPIRE](https://redis.io/docs/latest/commands/expire/)
- [Redis · Perintah KEYS](https://redis.io/docs/latest/commands/keys/)
- [Redis · Perintah SCAN](https://redis.io/docs/latest/commands/scan/)
- [Redis · Perintah ZRANGE](https://redis.io/docs/latest/commands/zrange/)
- [Redis · Key eviction](https://redis.io/docs/latest/develop/reference/eviction/)
- [Redis · Persistence](https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/)
- [Redis · Replication](https://redis.io/docs/latest/operate/oss_and_stack/management/replication/)
- [Redis · Licenses](https://redis.io/legal/licenses/)
- [MongoDB · Documents](https://www.mongodb.com/docs/manual/core/document/)
- [MongoDB · Atomicity and transactions](https://www.mongodb.com/docs/manual/core/write-operations-atomicity/)
- [MongoDB · Data modeling best practices (embed vs reference)](https://www.mongodb.com/docs/manual/data-modeling/best-practices/)
- [MongoDB · Aggregation pipeline](https://www.mongodb.com/docs/manual/core/aggregation-pipeline/)
- [MongoDB · Schema validation](https://www.mongodb.com/docs/manual/core/schema-validation/)
- [MongoDB · Explain results](https://www.mongodb.com/docs/manual/reference/explain-results/)
- [MongoDB · Read preference](https://www.mongodb.com/docs/manual/core/read-preference/)
- [Apache Cassandra · Data modeling](https://cassandra.apache.org/doc/latest/cassandra/developing/data-modeling/intro.html)
- [Neo4j · Graph database concepts](https://neo4j.com/docs/getting-started/appendix/graphdb-concepts/)
- [Azure Architecture Center · Cache-Aside pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/cache-aside)
- [Gilbert & Lynch · Brewer's conjecture (pembuktian CAP, 2002)](https://www.comp.nus.edu.sg/~gilbert/pubs/BrewersConjecture-SigAct.pdf)

Bacaan lanjutan: [Eric Brewer · CAP Twelve Years Later](https://www.infoq.com/articles/cap-twelve-years-later-how-the-rules-have-changed/).

---

← [F06 · Database relasional & SQL](../F06-database-relasional-dan-sql/README.md) · [Fondasi](../README.md) · [Silabus](../../SILABUS.md) · [F08 · Docker dasar](../F08-docker-dasar/README.md) →
