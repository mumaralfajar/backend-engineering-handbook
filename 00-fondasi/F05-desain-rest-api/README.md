# F05 · Desain REST API

> **Bagian:** 00 · Fondasi bersama · **Level:** Pemula · **Estimasi:** ±5 jam
>
> **Prasyarat:** [F04 · Cara kerja internet & web](../F04-cara-kerja-internet-dan-web/README.md) (request, response, method, header), Node.js 26 dan PowerShell 7 sesuai [SETUP](../../SETUP.md)

**API** (Application Programming Interface) di modul ini berarti pintu yang disediakan sebuah server agar program lain bisa meminta data atau aksi lewat HTTP. Satu pasangan method dan alamat, misalnya `GET /v1/products`, disebut **endpoint**.

Di modul ini Anda belajar merancang API yang bisa dipakai orang lain tanpa harus bertanya kepada pembuatnya, dan tetap aman saat jaringan bermasalah. Kita memakai sebuah **mock** API toko kecil (server tiruan untuk belajar, datanya hanya di memory) tanpa dependency atau package tambahan, sehingga seluruh perhatian bisa ke HTTP-nya, bukan ke framework. Aturannya sama di ketiga track.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Merancang URI berbasis resource untuk sebuah domain kecil.
2. Membedakan method yang safe, idempotent, dan bukan keduanya, lalu memilih method dan status code yang tepat.
3. Membuat response error yang konsisten dengan format Problem Details (RFC 9457).
4. Merancang pagination (offset dan cursor), filtering, sorting, serta strategi versioning, beserta trade-off-nya.
5. Menerapkan idempotency key dan ETag untuk mencegah data ganda dan data yang saling menimpa.
6. Menguji API dengan curl, file `.http`, dan `node:test`, serta membaca dokumen OpenAPI.

## Konsep

### Masalah yang diselesaikan

Bayangkan sebuah toko online kecil. Backend-nya dipakai aplikasi mobile, halaman admin, dan sistem gudang milik mitra. Developer pertama membuat endpoint seperti ini:

```text
GET  /getProducts
POST /product_update
GET  /deleteProduct?id=7
POST /order            -> selalu 200, gagal ditandai {"success": false}
```

Semuanya "jalan". Masalahnya muncul belakangan:

- Sinyal ponsel pembeli putus tepat setelah menekan tombol bayar. Aplikasi mengirim ulang, dan sekarang ada dua pesanan.
- Dua admin membuka produk yang sama. Yang satu mengubah harga, yang lain mengubah stok. Perubahan yang disimpan terakhir menghapus perubahan sebelumnya tanpa peringatan.
- Mitra tidak bisa membedakan "data Anda salah" dari "server kami rusak" karena keduanya dibalas `200`.
- Sebuah crawler (program penjelajah web, misalnya milik mesin pencari) atau fitur prefetch (browser memuat tautan sebelum diklik) membuka tautan `/deleteProduct?id=7`, dan produknya hilang.

HTTP sudah punya aturan untuk semua situasi itu. Banyak di antaranya ditulis dalam **RFC**, dokumen spesifikasi internet yang diterbitkan oleh IETF. API yang dirancang mengikuti aturan tersebut bisa dipahami oleh client, proxy, cache, dan tool monitoring yang tidak pernah membaca dokumentasi Anda.

### Resource, representasi, dan REST

**REST** (Representational State Transfer) adalah gaya arsitektur yang dirumuskan Roy Fielding dalam disertasinya tahun 2000. Di antara batasannya: client dan server terpisah, setiap request membawa semua informasi yang dibutuhkan (**stateless**), response bisa ditandai boleh atau tidak boleh di-cache, dan interface-nya seragam.

Konsep pusatnya adalah **resource**: sesuatu yang bisa diberi alamat, misalnya satu produk, daftar pesanan, atau profil pelanggan. Yang berpindah lewat jaringan adalah **representasi** dari resource itu, biasanya dokumen JSON. Resource "produk prd-001" tetap sama walaupun harganya berubah; yang berubah adalah representasinya.

Satu catatan jujur: definisi Fielding juga mensyaratkan hypermedia, yaitu server memberi tahu client aksi berikutnya lewat tautan di response (sering disebut HATEOAS). Banyak API yang disebut "REST API" di industri tidak melakukannya, atau hanya sebagian, misalnya tautan halaman berikutnya. Modul ini membahas praktik yang umum tersebut.

### Mendesain URI

**URI** adalah alamat resource. URL yang Anda kenal dari F04 adalah bentuk URI yang juga menyebut cara mencapainya. Dalam `/v1/products?limit=2`, bagian sebelum `?` disebut **path** dan sesudahnya **query string**. Awalan `v1` adalah nomor versi API, dibahas di bagian Versioning. Resource yang berisi banyak resource sejenis, seperti daftar produk, disebut **collection**.

Aturan praktis yang membuat URI mudah ditebak:

| Aturan | Hindari | Pakai |
|---|---|---|
| Kata benda, bukan kata kerja (kata kerjanya sudah ada di method) | `/getProducts` | `GET /v1/products` |
| Collection memakai bentuk jamak | `/v1/product/7` | `/v1/products/7` |
| Huruf kecil, kata dipisah tanda hubung | `/Purchase_Orders` | `/purchase-orders` |
| Hierarki untuk hubungan kepemilikan | `/getItemsByOrder?id=9` | `/v1/orders/9/items` |
| Filter di query string, identitas di path | `/products/category/minuman` | `/products?category=minuman` |
| Tanpa data sensitif di URI | `/customers/3171000000000001` (NIK) | `/customers/cus-8f2a` |

Soal baris terakhir: URI biasanya tercatat di access log, history browser, dan alat monitoring. Data pribadi atau token di URI akan tersebar ke tempat yang sulit dibersihkan.

Batasi kedalaman hierarki. `/customers/7/orders/9/items/2/product` memaksa client mengetahui seluruh silsilah. Kalau sebuah resource punya ID unik sendiri, alamatkan langsung: `/v1/order-items/2`.

Bagaimana dengan aksi yang tidak terasa seperti CRUD (create, read, update, delete: empat operasi dasar pada data), misalnya "batalkan pesanan"? Pilihan yang umum adalah memodelkannya sebagai resource baru: `POST /v1/orders/9/cancellations`. Pembatalan itu memang punya data sendiri (alasan, waktu, siapa). Sebagian tim memilih `POST /v1/orders/9/cancel`. Itu menyimpang dari aturan kata benda, tetapi masih bisa diterima bila dipakai konsisten dan didokumentasikan.

### Method: safe dan idempotent

Dua sifat method, yang didefinisikan di spesifikasi semantik HTTP (RFC 9110), menentukan apa yang boleh dilakukan client, proxy, dan cache. Keduanya sudah dikenalkan di [F04](../F04-cara-kerja-internet-dan-web/README.md); di sini kita memakainya untuk merancang. Istilah **state** di bawah berarti keadaan data di server pada suatu saat.

- **Safe**: client tidak meminta perubahan state apa pun; sifatnya hanya membaca. Server boleh saja mencatat log, tetapi itu bukan sesuatu yang diminta client.
- **Idempotent**: efek yang diinginkan dari mengirim request yang sama berkali-kali sama dengan mengirimnya sekali.

| Method | Arti | Safe | Idempotent |
|---|---|---|---|
| `GET` | Ambil representasi | Ya | Ya |
| `HEAD` | Seperti `GET`, tanpa body | Ya | Ya |
| `OPTIONS` | Tanyakan kemampuan komunikasi | Ya | Ya |
| `PUT` | Buat atau ganti seluruh isi resource di URI itu | Tidak | Ya |
| `DELETE` | Hapus resource | Tidak | Ya |
| `POST` | Proses data sesuai aturan resource tujuan (sering untuk membuat) | Tidak | Tidak |
| `PATCH` | Ubah sebagian | Tidak | Tidak dijamin |

Kenapa ini penting? Karena jaringan tidak bisa dipercaya. Saat response tidak sampai, client tidak tahu apakah server sempat memproses request. Request yang idempotent boleh diulang otomatis. Request yang tidak idempotent tidak boleh diulang begitu saja, dan RFC 9110 bahkan melarang proxy mengulangnya.

Tiga hal yang sering disalahpahami:

1. **Idempotent bukan berarti response-nya selalu sama.** `DELETE` pertama bisa dibalas `204`, yang kedua `404`. State server setelah keduanya sama: produk sudah tidak ada.
2. **Sifat itu adalah kontrak, bukan sihir.** HTTP tidak mencegah Anda menghapus data di dalam `GET`. Server Anda yang wajib menepatinya.
3. **`PATCH` tergantung isinya.** "Set stok menjadi 10" aman diulang. "Kurangi stok 1" tidak.

`PUT` dan `PATCH` berbeda di cakupan. `PUT` mengirim representasi lengkap pengganti; field yang tidak dikirim dianggap bagian dari penggantian, bukan "biarkan saja". `PATCH` hanya mengirim perubahan, dengan format yang disebut di `Content-Type`. Mock API kita memakai JSON Merge Patch (`application/merge-patch+json`, RFC 7396): field yang dikirim diganti, field lain dibiarkan. Dalam format ini `null` berarti "hapus field", dan array diganti utuh, tidak digabung. Mock kita menolak `null` karena semua field produk wajib ada.

### Status code yang tepat

Angka pertama menentukan kelompoknya: `2xx` berhasil, `3xx` pengalihan atau "pakai yang sudah Anda punya", `4xx` masalah di request client, `5xx` masalah di server. Anda tidak perlu hafal semuanya. Daftar berikut mencakup sebagian besar kebutuhan:

| Code | Kapan dipakai |
|---|---|
| `200 OK` | Berhasil, ada isi |
| `201 Created` | Resource baru dibuat; sertakan header `Location` |
| `202 Accepted` | Diterima, diproses belakangan (belum tentu berhasil) |
| `204 No Content` | Berhasil, tanpa isi |
| `304 Not Modified` | Versi yang dipegang client masih terbaru |
| `400 Bad Request` | Request rusak: JSON tidak bisa di-parse, parameter salah bentuk |
| `401 Unauthorized` | Belum terautentikasi (identitas belum terbukti) |
| `403 Forbidden` | Identitas diketahui, tetapi tidak berhak |
| `404 Not Found` | Resource tidak ada (atau sengaja disembunyikan) |
| `405 Method Not Allowed` | Path ada, method tidak; sertakan header `Allow` |
| `409 Conflict` | Bentrok dengan state sekarang, misalnya SKU sudah dipakai |
| `412 Precondition Failed` | Syarat seperti `If-Match` tidak terpenuhi |
| `415 Unsupported Media Type` | `Content-Type` tidak didukung |
| `422 Unprocessable Content` | Bentuknya benar, isinya melanggar aturan |
| `428 Precondition Required` | Server mewajibkan request bersyarat |
| `429 Too Many Requests` | Kena rate limiting; `Retry-After` memberi tahu kapan mencoba lagi |
| `500 Internal Server Error` | Kesalahan tak terduga di server |
| `503 Service Unavailable` | Sementara tidak bisa melayani |

Batas `400` dan `422` sering diperdebatkan, dan sebagian API memakai `400` untuk keduanya. Yang penting: pilih satu aturan, tulis, dan terapkan di semua endpoint. (Node.js masih menulis teks lama "Unprocessable Entity" untuk `422`; angkanya sama.)

### Format error: Problem Details

Status code memberi kategori, tetapi client sering butuh detail: field mana yang salah? Tanpa standar, setiap endpoint cenderung punya bentuk sendiri, dan client harus menulis penanganan error berkali-kali.

**Problem Details** (RFC 9457, pengganti RFC 7807) adalah format JSON standar dengan media type `application/problem+json`. **Media type** adalah label jenis isi yang ditulis di header `Content-Type`. Anggota bakunya:

- `type`: URI yang mengidentifikasi jenis masalah. Inilah yang sebaiknya dipakai kode client untuk bercabang. Bila tidak ada, nilainya dianggap `about:blank`.
- `title`: ringkasan singkat jenis masalah.
- `status`: status code HTTP.
- `detail`: penjelasan untuk kejadian ini, ditujukan agar client bisa memperbaikinya. Jangan di-parse oleh program.
- `instance`: URI yang menunjuk kejadian spesifik ini.

Anda boleh menambah anggota sendiri (extension), dan client wajib mengabaikan yang tidak dikenalnya. Contoh nyata dari mock kita, saat sebuah idempotency key (penanda unik satu operasi, dibahas di bawah) dipakai ulang untuk data berbeda:

```json
{"type":"https://api.example.com/problems/idempotency-key-reused","title":"Idempotency-Key sudah dipakai","status":422,"detail":"Key ini sudah dipakai untuk body yang berbeda. Buat key baru untuk operasi baru.","instance":"/v1/orders"}
```

Di kode, semua error lewat satu function, sehingga formatnya tidak mungkin berbeda antar-endpoint:

```javascript
// File: src/problem.mjs
export function sendProblem(res, problem, instance) {
  const body = {
    type: `https://api.example.com/problems/${problem.slug}`,
    title: problem.title,
    status: problem.status,
    detail: problem.detail,
    instance,
    ...problem.extensions,
  };
  res.writeHead(problem.status, {
    'Content-Type': 'application/problem+json',
    ...problem.headers,
  });
  res.end(JSON.stringify(body));
}
```

Untuk validasi, mock menambah extension `errors` berisi daftar `field` dan `message`, supaya form di client bisa menandai semua kolom yang salah sekaligus.

> [!CAUTION]
> **Keamanan:** jangan memasukkan stack trace, query SQL, path file server, atau versi library ke response error. Informasi itu membantu penyerang. Tulis detailnya di log server, dan kirim pesan umum ke client untuk `500`.

### ETag dan request bersyarat

Kembali ke dua admin yang saling menimpa. Masalah ini disebut **lost update**. Solusinya: server memberi "sidik jari" versi pada setiap representasi, lewat header **ETag**. Client lalu bisa membuat **request bersyarat**:

- `If-None-Match: <etag>` pada `GET`: "kirim hanya kalau sudah berubah". Kalau belum, server menjawab `304` tanpa body, sehingga hemat bandwidth (jumlah data yang dikirim lewat jaringan).
- `If-Match: <etag>` pada `PATCH`, `PUT`, atau `DELETE`: "ubah hanya kalau masih versi yang saya lihat". Kalau sudah berubah, server menjawab `412`.

```mermaid
sequenceDiagram
    participant A as Admin A
    participant S as Server
    participant B as Admin B
    A->>S: GET produk
    S-->>A: 200, ETag v1
    B->>S: GET produk
    S-->>B: 200, ETag v1
    A->>S: PATCH harga, If-Match v1
    S-->>A: 200, ETag v2
    B->>S: PATCH stok, If-Match v1
    S-->>B: 412, ambil versi terbaru
```

```javascript
// File: src/routes/products.mjs
export function requireCurrentVersion(req, current) {
  const ifMatch = req.headers['if-match'];
  if (ifMatch === undefined) {
    throw new ProblemError(428, 'precondition-required', 'If-Match wajib',
      'Ambil resource dengan GET, lalu kirim nilai ETag-nya di header If-Match.');
  }
  if (!matchesIfMatch(ifMatch, etagOf(current))) {
    throw new ProblemError(412, 'precondition-failed', 'Resource sudah berubah',
      'ETag tidak cocok. Ambil versi terbaru, gabungkan perubahan Anda, lalu kirim ulang.');
  }
}
```

Pendekatan "periksa saat menyimpan, tanpa mengunci lebih dulu" ini disebut optimistic concurrency. Pemeriksaan dan penulisan harus terjadi secara **atomik**, artinya sebagai satu langkah utuh yang tidak bisa diselingi request lain. Di mock, itu dijamin karena tidak ada `await` di antaranya dalam satu proses Node.js. Dengan database, syaratnya harus ikut di query tulisnya, misalnya `UPDATE ... WHERE id = ? AND version = ?`. Artinya, perubahan hanya terjadi bila nomor versinya masih sama (SQL dibahas di F06).

### Pagination

Mengembalikan seluruh isi tabel bekerja saat datanya 20 baris, lalu menjatuhkan server saat 2 juta. **Pagination** membagi hasil menjadi halaman. Selalu beri nilai default dan batas maksimum untuk `limit`.

**Offset pagination** memakai `?limit=20&offset=40`: lewati 40 baris, ambil 20. Kelebihannya, mudah dibuat dan bisa lompat ke halaman mana pun. Kelemahannya dua. Database tetap harus menelusuri baris yang dilewati, sehingga halaman yang jauh makin lambat. Dan bila data bertambah atau terhapus di antara dua request, posisi bergeser.

**Cursor pagination** memakai `?limit=20&after=<cursor>`. Cursor menandai baris terakhir yang sudah dibaca, dan server mengambil baris sesudahnya. Di database, teknik di baliknya sering disebut keyset pagination. Jalankan demo di folder `kode/` untuk melihat bedanya saat satu pesanan baru masuk:

```powershell
npm run demo:pagination
```

```text
offset  halaman 1: ord-0005, ord-0004
offset  halaman 2: ord-0004, ord-0003
cursor  halaman 1: ord-0005, ord-0004
cursor  halaman 2: ord-0003, ord-0002
```

Dengan offset, `ord-0004` muncul dua kali. Bila yang terjadi penghapusan, sebaliknya: ada baris yang terlewat.

```javascript
// File: src/pagination.mjs
export function paginateByCursor(items, { limit, after }) {
  const sorted = [...items].sort(newestFirst);
  // "Ambil baris yang posisinya sesudah cursor", bukan "lewati N baris".
  const position = after ? decodeCursor(after) : null;
  const remaining = position ? sorted.filter((item) => newestFirst(item, position) > 0) : sorted;
  const data = remaining.slice(0, limit);
  const hasMore = remaining.length > limit;
  return {
    data,
    page: { limit, hasMore, nextCursor: hasMore ? encodeCursor(data.at(-1)) : null },
  };
}
```

Dua detail yang menentukan benar tidaknya:

- Urutan harus **unik**. Banyak pesanan bisa punya `createdAt` yang sama, jadi `id` ikut menjadi penentu (tie-breaker).
- Cursor sebaiknya **opaque**: client memperlakukannya sebagai teks tak bermakna, sehingga server bebas mengubah isinya. Base64 bukan enkripsi, dan server tetap harus memvalidasi cursor yang masuk.

Trade-off-nya: cursor tidak bisa "lompat ke halaman 50", dan menghitung total sering dihilangkan karena mahal. Pakai offset untuk tabel admin yang kecil dengan nomor halaman. Pakai cursor untuk feed, riwayat transaksi, dan data besar yang terus bertambah.

Mock kita memakai keduanya: offset untuk `/v1/products`, cursor untuk `/v1/orders`. Endpoint pesanan juga mengirim header `Link` dengan `rel="next"` (RFC 8288), sehingga client bisa mengikuti tautan tanpa menyusun URL sendiri.

### Filtering dan sorting

**Filtering** mempersempit daftar ke baris yang memenuhi syarat. **Sorting** menentukan urutannya. Keduanya dikerjakan server karena client hanya memegang sebagian data. Parameternya dikirim lewat query string:

```http
GET /v1/products?maxPrice=30000&sort=priceIdr,-name&limit=2
```

Request di atas berarti: ambil produk berharga maksimal 30.000, urutkan dari yang termurah, bila harganya sama urutkan nama dari Z ke A, dan kirim dua saja. Konvensi di sini: `sort` berisi daftar field dipisah koma, dan awalan `-` berarti menurun. HTTP tidak mengatur ini; yang penting konsisten di seluruh API.

Yang tidak boleh ditawar adalah **allowlist**: server hanya menerima parameter dan field sort yang terdaftar.

```javascript
// File: src/routes/products.mjs
function parseSort(value) {
  return value.split(',').map((term) => {
    const direction = term.startsWith('-') ? -1 : 1;
    const field = term.replace(/^-/, '');
    if (!SORT_FIELDS.includes(field)) {
      throw badQuery(`Tidak bisa sort berdasarkan "${field}". Pilihan: ${SORT_FIELDS.join(', ')}.`);
    }
    return { field, direction };
  });
}
```

Alasannya tiga: mencegah SQL injection (teks kiriman client ikut dijalankan sebagai perintah database) lewat nama kolom, mencegah client mengurutkan berdasarkan field rahasia (urutannya bisa membocorkan nilainya), dan mencegah sort pada kolom tanpa index (struktur bantu agar database bisa mencari dan mengurutkan dengan cepat) yang membuat database berat.

Endpoint produk di mock juga menolak parameter yang tidak dikenal. Tujuannya agar salah ketik seperti `?catgory=bumbu` tidak diam-diam mengembalikan semua produk. Ada API yang memilih mengabaikannya demi kelonggaran; apa pun pilihannya, dokumentasikan.

### Versioning

API adalah janji. Begitu dipakai orang lain, mengubahnya bisa merusak aplikasi mereka, apalagi aplikasi mobile yang tidak bisa Anda paksa update.

**Breaking change** adalah perubahan yang bisa membuat client lama gagal: menghapus atau mengganti nama field, mengubah tipe, menambah field wajib di request, atau mengubah arti sebuah nilai. Menambah field opsional atau endpoint baru umumnya tidak breaking, asalkan client diminta mengabaikan field yang tidak dikenal.

Prioritas pertama adalah berubah secara additive (hanya menambah, tanpa mengubah atau menghapus yang lama) agar tidak perlu versi baru. Bila terpaksa, ada tiga cara umum. Cara ketiga memakai **content negotiation**, mekanisme HTTP ketika client menyebut format yang diinginkan lewat header seperti `Accept`.

| Cara | Contoh | Kelebihan | Kekurangan |
|---|---|---|---|
| Di path | `/v2/products` | Terlihat jelas, mudah di-route dan diuji | URI berubah padahal resource-nya sama |
| Di header | `Api-Version: 2` | URI tetap | Tidak terlihat; cache harus diberi tahu lewat `Vary` |
| Di media type | `Accept: application/vnd.example.v2+json` | Sesuai content negotiation | Paling rumit untuk client |

Pada cara "Di header", `Vary: Api-Version` memberi tahu cache bahwa response berbeda untuk tiap nilai header itu.

Mock memakai versi di path karena paling mudah dipahami. Saat mematikan versi lama, umumkan jauh hari. Header `Deprecation` (RFC 9745) menyatakan kapan resource dianggap usang, dan `Sunset` (RFC 8594) kapan diperkirakan berhenti melayani.

### Idempotency key

`POST` tidak idempotent, padahal justru `POST` yang sering paling berbahaya bila ganda: pesanan, pembayaran, transfer. **Idempotency key** menambal celah itu. Client membuat ID unik untuk satu *niat* operasi (misalnya **UUID**, ID acak 128-bit yang praktis tidak pernah kembar), mengirimnya di header `Idempotency-Key`, dan memakai ID yang sama setiap kali mengulang.

```mermaid
flowchart TD
    A[POST + Idempotency-Key] --> B{Key ada?}
    B -- tidak dikirim --> C[400]
    B -- baru --> D[Reservasi key, proses]
    D --> E[201, simpan response]
    B -- sudah dikenal --> F{Body sama?}
    F -- beda --> G[422]
    F -- sama --> H{Sudah selesai?}
    H -- belum --> I[409]
    H -- sudah --> J[Putar ulang response]
```

Header ini belum menjadi standar final. Saat modul ini ditulis (Desember 2026), ia masih Internet-Draft IETF, yaitu rancangan yang belum menjadi RFC (`draft-ietf-httpapi-idempotency-key-header`, versi 09). Draft tersebut menyarankan `400`, `422`, dan `409` seperti pada diagram, dan menulis nilainya sebagai string berkutip (mock menerima dengan atau tanpa kutip, dan contoh di bawah tanpa kutip). Banyak API yang sudah memakai header ini dengan variasi sendiri, jadi baca dokumentasi API yang Anda panggil.

Di mock, aturan pada diagram dipegang sebuah idempotency store dengan tiga method:

- `begin(key, fingerprint)` mereservasi key baru, lalu mengembalikan `state` berisi `new`, `mismatch` (body beda), `in-progress` (belum selesai), atau `replay` (sudah selesai, beserta response tersimpan).
- `complete(key, response)` menyimpan response setelah operasi berhasil.
- `release(key)` menghapus reservasi setelah operasi gagal.

Potongan berikut berjalan setelah `begin` mengembalikan `new`:

```javascript
// File: src/routes/orders.mjs
  try {
    validateOrder(value, store.products);
    await sleep(processingDelayMs); // meniru pekerjaan lambat (payment gateway, database)
    const order = buildOrder(value, store, clock);
    store.orders.push(order);
    const headers = { Location: `/v1/orders/${order.id}` };
    idempotency.complete(key, { status: 201, body: order, headers });
    sendJson(res, 201, order, headers);
  } catch (error) {
    idempotency.release(key); // gagal: client boleh mencoba lagi dengan key yang sama
    throw error;
  }
```

Keputusan desain yang perlu Anda sadari:

- **Fingerprint body.** Server menyimpan hash body (sidik jari pendek yang dihitung dari isinya), sehingga key yang terpakai ulang untuk data berbeda ketahuan, bukan diam-diam dibalas dengan hasil lama. Mock menghitung hash dari teks mentah, jadi perbedaan spasi pun dianggap body berbeda.
- **Key direservasi sebelum diproses**, bukan sesudahnya. Kalau tidak, dua request yang datang bersamaan sama-sama lolos.
- **Kegagalan melepas key.** Ini aman di mock karena kegagalan terjadi sebelum ada data tersimpan. Di sistem nyata, bila kegagalan terjadi *setelah* uang berpindah atau hasilnya tidak diketahui (timeout dari payment gateway), melepas key justru berbahaya.

### Dokumentasi dengan OpenAPI

Dokumentasi yang ditulis bebas cepat basi. **OpenAPI** adalah spesifikasi untuk mendeskripsikan HTTP API dalam YAML atau JSON yang bisa dibaca mesin: path, method, parameter, schema, dan response. Dari satu dokumen itu, tool bisa membuat halaman dokumentasi, client code, mock, dan pemeriksaan kontrak.

```yaml
# File: openapi.yaml
  /orders/{id}:
    parameters:
      - $ref: '#/components/parameters/Id'
    get:
      summary: Ambil satu pesanan
      operationId: getOrder
      responses:
        '200':
          description: Pesanan
          content:
            application/json:
              schema: { $ref: '#/components/schemas/Order' }
        '404': { $ref: '#/components/responses/Problem' }
```

Cara membacanya: di level teratas ada `openapi` (versi spesifikasi), `info` (judul dan versi API), `servers` (alamat dasar, di sini sudah memuat `/v1`), `paths`, dan `components`. Di bawah `paths`, setiap path memuat method-nya. Setiap operasi menjelaskan ringkasan (`summary`), nama unik (`operationId`), dan kemungkinan response per status code. Potongan di atas berarti `GET /orders/{id}` membalas `200` berisi `Order`, atau `404` berisi error.

`$ref` merujuk definisi bersama di bagian `components`, sehingga schema error cukup ditulis sekali. Ada dua pendekatan: **design-first** (tulis OpenAPI, sepakati, baru menulis kode) dan **code-first** (dokumen di-generate dari kode, seperti yang dilakukan tool di ketiga track). Design-first membantu tim frontend dan backend bekerja paralel; code-first lebih sulit melenceng dari implementasi.

Versi spesifikasi terbaru saat modul ini ditulis adalah 3.2.1. File contoh memakai 3.1.2; sebelum naik versi, pastikan tool yang Anda pakai sudah mendukungnya.

### Tools untuk memanggil API

- **curl**: client command line yang tersedia di Windows. Tulis `curl.exe`, karena di Windows PowerShell 5.1 kata `curl` adalah alias untuk `Invoke-WebRequest`. Opsi yang sering dipakai: `-i` (tampilkan header response), `-s` (tanpa progress), `-X` (method), `-H` (header), `--data-binary "@file.json"` (body dari file).
- **File `.http`**: request ditulis sebagai teks, disimpan di repository, dan dijalankan dari editor. Di VS Code pakai extension REST Client (`humao.rest-client`).
- **Bruno**: aplikasi API client berbasis GUI yang menyimpan collection sebagai file di folder Anda (format YAML atau BRU), sehingga bisa di-commit ke Git. Bruno juga bisa mengimpor dokumen OpenAPI. Pemakaiannya opsional di modul ini. Bila sudah terpasang, impor `kode/openapi.yaml` sebagai collection baru, jalankan `npm start`, buka request daftar produk, pastikan alamatnya mengarah ke `http://localhost:3000/v1`, lalu kirim. Anda seharusnya mendapat `200`. Nama menu bisa berbeda antar-versi.

## Praktik

Semua file ada di [`kode/`](kode/README.md). Tidak perlu `npm install` karena hanya memakai modul bawaan Node.js.

### Langkah 1 · Menjalankan test

Dari root repository:

```powershell
Set-Location 00-fondasi\F05-desain-rest-api\kode
node --version
npm test
```

Versi harus `v26.x`, dan ringkasan di akhir keluaran test:

```text
ℹ tests 17
ℹ suites 6
ℹ pass 17
ℹ fail 0
```

### Langkah 2 · Menjalankan server

```powershell
npm start
```

```text
API jalan di http://localhost:3000/v1/products (Ctrl+C untuk berhenti)
```

Bila muncul error `EADDRINUSE`, port 3000 sedang dipakai program lain. Jalankan `$env:PORT = '3100'; npm start` dan ganti angka port di perintah berikutnya.

Biarkan terminal ini hidup. Buka terminal PowerShell 7 **kedua** di folder `kode/`. Data disimpan di memory, jadi restart server mengembalikan data awal. Lakukan restart sebelum memulai bila Anda sudah pernah bereksperimen.

### Langkah 3 · Membaca dengan filter dan sort

```powershell
curl.exe -si "http://localhost:3000/v1/products?maxPrice=30000&sort=priceIdr,-name&limit=2"
```

URL dikutip karena `&` punya arti khusus di PowerShell. Hasilnya (header `Date`, `Connection`, dan sejenisnya dihilangkan di semua contoh):

```text
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8

{"data":[{"id":"prd-002","name":"Teh Melati 100 g","category":"minuman","priceIdr":18000,"stock":120},{"id":"prd-005","name":"Keripik Singkong 200 g","category":"camilan","priceIdr":18000,"stock":90}],"page":{"limit":2,"offset":0,"total":3}}
```

Harga ditulis `priceIdr` sebagai bilangan bulat rupiah. Uang tidak disimpan sebagai floating-point.

### Langkah 4 · ETag: hemat bandwidth dan cegah lost update

Ambil ETag dengan `HEAD` (opsi `-I`), lalu pakai untuk membaca bersyarat:

```powershell
$etag = (curl.exe -sI http://localhost:3000/v1/products/prd-001 | Select-String '^ETag: (.+)$').Matches.Groups[1].Value
curl.exe -si http://localhost:3000/v1/products/prd-001 -H "If-None-Match: $etag"
```

```text
HTTP/1.1 304 Not Modified
ETag: "qELWEUA1_7d2iHAZ"
Cache-Control: no-cache
```

Sekarang ubah harga dua kali dengan ETag yang sama:

```powershell
curl.exe -si -X PATCH http://localhost:3000/v1/products/prd-001 -H "Content-Type: application/merge-patch+json" -H "If-Match: $etag" --data-binary "@contoh/ubah-harga.json"
curl.exe -si -X PATCH http://localhost:3000/v1/products/prd-001 -H "Content-Type: application/merge-patch+json" -H "If-Match: $etag" --data-binary "@contoh/ubah-harga.json"
```

Yang pertama dibalas `200 OK` dengan ETag baru, yang kedua `412 Precondition Failed` dalam format Problem Details.

> [!WARNING]
> **Jebakan:** nilai ETag mengandung tanda kutip ganda. Windows PowerShell 5.1 merusak kutip di argumen untuk program seperti `curl.exe`, sehingga `If-None-Match` di atas menghasilkan `200` (bukan `304`) dan `PATCH` pertama langsung `412`. Jalankan contoh ini di PowerShell 7 (`pwsh`). Cek dengan `$PSVersionTable.PSVersion`.

### Langkah 5 · Idempotency key

Kirim pesanan yang sama dua kali:

```powershell
curl.exe -si -X POST http://localhost:3000/v1/orders -H "Content-Type: application/json" -H "Idempotency-Key: pesanan-001" --data-binary "@contoh/pesanan.json"
curl.exe -si -X POST http://localhost:3000/v1/orders -H "Content-Type: application/json" -H "Idempotency-Key: pesanan-001" --data-binary "@contoh/pesanan.json"
```

Response kedua (nilai `createdAt` di mesin Anda akan berbeda):

```text
HTTP/1.1 201 Created
Content-Type: application/json; charset=utf-8
Location: /v1/orders/ord-0006
Idempotency-Replayed: true

{"id":"ord-0006","customerName":"Budi Santoso","items":[{"productId":"prd-001","quantity":2}],"totalIdr":140000,"createdAt":"2026-12-08T10:11:09.599Z"}
```

Tidak ada `ord-0007`. Header `Idempotency-Replayed` adalah tambahan milik mock ini, bukan bagian dari draft. Perhatikan juga bahwa client tidak mengirim harga: server yang menghitung `totalIdr`.

Sekarang pakai key yang sama untuk body berbeda (`contoh/pesanan-beda.json`):

```powershell
curl.exe -si -X POST http://localhost:3000/v1/orders -H "Content-Type: application/json" -H "Idempotency-Key: pesanan-001" --data-binary "@contoh/pesanan-beda.json"
```

Anda mendapat `422`. Di aplikasi sungguhan, buat key dengan generator UUID, misalnya `[guid]::NewGuid()` di PowerShell, dan simpan bersama niat operasinya sebelum mengirim.

### Langkah 6 · Cursor pagination dan 405

```powershell
curl.exe -si "http://localhost:3000/v1/orders?limit=2"
curl.exe -si -X DELETE http://localhost:3000/v1/orders/ord-0001
```

Response pertama membawa `nextCursor` dan header `Link`. Untuk mengambil halaman berikutnya, salin path di antara `<` dan `>`, tambahkan `http://localhost:3000` di depannya, lalu panggil dengan `curl.exe -si` (URL tetap dikutip). Response kedua:

```text
HTTP/1.1 405 Method Not Allowed
Content-Type: application/problem+json
Allow: GET, HEAD

{"type":"https://api.example.com/problems/method-not-allowed","title":"Method tidak diizinkan","status":405,"detail":"DELETE tidak tersedia di /v1/orders/ord-0001.","instance":"/v1/orders/ord-0001"}
```

### Langkah 7 · File .http

Buka `requests.http` di VS Code, lalu klik **Send Request** di atas sebuah request (atau tekan `Ctrl+Alt+R`). `###` memisahkan request, `@base` adalah variabel, dan `# @name` membuat response bisa dirujuk request lain:

```http
# File: requests.http
### 2. Ambil satu produk (catat header ETag)
# @name produk
GET {{base}}/products/prd-001

### 3. Conditional GET: harapkan 304
GET {{base}}/products/prd-001
If-None-Match: {{produk.response.headers.etag}}
```

Jalankan request bernama itu lebih dulu; kalau tidak, referensinya belum punya nilai.

### Langkah 8 · Membaca cara route disusun

Latihan 2 sampai 4 meminta Anda menambah perilaku ke mock, jadi kenali dulu bentuknya. Satu **route** adalah object berisi `method`, `path`, dan `handler`, yaitu function yang dipanggil saat request cocok:

```javascript
// File: src/routes/orders.mjs
function getOrder({ res, store, params }) {
  const order = store.orders.find((o) => o.id === params.id);
  if (!order) throw notFound(`Pesanan ${params.id}`);
  sendJson(res, 200, order);
}
// ...
export const orderRoutes = [
  // ...
  { method: 'GET', path: '/v1/orders/{id}', handler: getOrder },
];
```

Handler menerima satu object. Isinya antara lain `req` dan `res` (request dan response bawaan Node.js), `url` (query string ada di `url.searchParams`), `store` (data di memory), dan `params` (nilai `{id}` dari path). Function bantu yang bisa Anda pakai ulang:

| Function | File di `src/` | Gunanya |
|---|---|---|
| `readJson(req)` | `http-utils.mjs` | Membaca body; dipanggil dengan `await`, hasilnya `{ value }` |
| `sendJson(res, status, body, headers)` | `http-utils.mjs` | Mengirim response JSON |
| `validationFailed(errors)`, `badQuery(detail)` | `problem.mjs` | Membuat error `422` atau `400`; lempar dengan `throw` |
| `readInteger(params, name, opsi)` | `pagination.mjs` | Membaca angka dari query string beserta batasnya |
| `findProduct`, `requireCurrentVersion`, `validateProductFields`, `PRODUCT_RULES` | `routes/products.mjs` | Mencari produk, memeriksa `If-Match`, dan aturan field |
| `etagOf(object)` | `etag.mjs` | Menghitung ETag |

Route buatan Anda diberikan lewat `createApp({ extraRoutes: [ruteAnda] })`. File test latihan menyalakan servernya sendiri.

### Menjalankan dan menguji

Test di `test/api.test.mjs` menyalakan server di port acak dengan data baru untuk setiap test, sehingga tidak bergantung pada server yang Anda jalankan manual. Test terakhir membaca `openapi.yaml` dan memastikan setiap operasi yang didokumentasikan benar-benar ada. Itu bentuk paling sederhana dari **contract test**. Ia tidak memeriksa schema; untuk itu dibutuhkan validator OpenAPI.

Mock ini sengaja kecil: tidak ada authentication, database, rate limiting, atau HTTPS. Jangan men-deploy-nya.

## Konvensi & best practice production

- **Konsisten lebih penting daripada "paling benar".** Samakan gaya nama field (`camelCase`), format waktu (ISO 8601 dalam UTC, seperti `2026-01-05T03:00:00.000Z`), bentuk pagination, dan bentuk error di seluruh API. Tulis sebagai panduan API tim.
- **Jangan mengekspos tabel database apa adanya.** Representasi API adalah kontrak publik; schema database harus bebas berubah. Di track nanti ini diwujudkan dengan DTO (Data Transfer Object), object yang khusus menggambarkan data yang keluar masuk API.
- **Bungkus daftar dalam object** (`{ "data": [], "page": {} }`), bukan array di level teratas, agar metadata bisa ditambah tanpa breaking change.
- **Batasi semua input**: ukuran body, `limit`, panjang string. Mock menolak body di atas 16 KB dengan `413`.
- **Review dokumen OpenAPI seperti kode**, dan periksa breaking change di CI (Continuous Integration, pemeriksaan otomatis setiap kali kode dikirim ke repository).
- **Sertakan ID untuk penelusuran** (correlation ID, lihat [F10](../F10-peta-arsitektur-backend/README.md)) di log dan di extension error, agar keluhan pengguna bisa dicocokkan dengan log.

> [!IMPORTANT]
> **Di production:** simpan idempotency key di penyimpanan bersama yang tahan restart (biasanya database), dengan unique constraint (aturan database yang menolak baris kembar) atas gabungan identitas client, operasi, dan key. Tulis key dalam transaksi yang sama dengan datanya bila memungkinkan, tetapkan masa berlaku, dan dokumentasikan. `Map` di memory seperti di mock tidak berfungsi begitu Anda menjalankan lebih dari satu instance di belakang load balancer.

> [!IMPORTANT]
> **Di production:** identitas pemilik idempotency key harus berasal dari authentication yang terverifikasi. Tanpa pemisahan per client, satu client bisa menerima response milik client lain hanya karena memakai key yang sama.

## Kesalahan umum (anti-pattern)

### 1. Gagal tetapi dibalas 200

```javascript
// Pseudo-code, tidak untuk dijalankan (salah)
if (!product) sendJson(res, 200, { success: false, message: 'tidak ada' });
```

Akibatnya: monitoring menganggap semuanya sehat, cache bisa menyimpan error, dan setiap client harus membaca body untuk tahu hasilnya.

```javascript
// File: src/routes/products.mjs
export function findProduct(store, id) {
  const product = store.products.find((p) => p.id === id);
  if (!product) throw notFound(`Produk ${id}`);
  return product;
}
```

### 2. Mengubah data lewat GET

```javascript
// Pseudo-code, tidak untuk dijalankan (salah)
if (method === 'GET' && path === '/deleteProduct') hapus(url.searchParams.get('id'));
```

Akibatnya: apa pun yang membuka tautan (crawler, prefetch, pratinjau tautan di aplikasi chat) ikut menghapus data. Perbaikannya, daftarkan operasi itu pada method yang tepat:

```javascript
// File: src/routes/products.mjs
  { method: 'DELETE', path: '/v1/products/{id}', handler: deleteProduct },
```

### 3. Meneruskan error mentah ke client

```javascript
// Pseudo-code, tidak untuk dijalankan (salah)
catch (error) { sendJson(res, 500, { message: error.message, stack: error.stack }); }
```

Akibatnya: struktur internal bocor. Yang benar:

```javascript
// File: src/app.mjs
      console.error(error); // detail lengkap hanya di log server, tidak dikirim ke client
      sendProblem(res, new ProblemError(500, 'internal-error', 'Kesalahan di server',
        'Terjadi kesalahan yang tidak terduga.'), pathname);
```

### 4. Membuat key baru setiap retry

```javascript
// Pseudo-code, tidak untuk dijalankan (salah)
for (let i = 0; i < 3; i++) await kirim(order, { 'Idempotency-Key': crypto.randomUUID() });
```

Akibatnya: server melihat tiga operasi berbeda, sehingga perlindungannya hilang. Buat key **sekali** per niat operasi, di luar loop, lalu pakai ulang.

> [!WARNING]
> **Jebakan:** offset pagination tanpa urutan yang unik. Bila Anda mengurutkan hanya berdasarkan harga dan dua produk berharga sama, database boleh menukar posisi keduanya antar-request, sehingga satu produk muncul dua kali dan yang lain hilang. Selalu tambahkan tie-breaker seperti `id`.

## Di dunia nyata

- **Pembayaran dan perbankan.** Operasi yang memindahkan uang hampir selalu punya mekanisme anti-duplikasi, baik lewat header seperti `Idempotency-Key` maupun nomor referensi unik dari client. Pelajari spesifikasi mitra Anda; nama dan aturannya berbeda-beda.
- **Sistem internal perusahaan (ERP, gudang).** Banyak pengguna mengubah dokumen yang sama, sehingga optimistic concurrency (ETag atau kolom versi) menjadi kebutuhan sehari-hari.
- **SaaS dengan integrasi pelanggan.** API publik hidup bertahun-tahun. Perubahan additive, jadwal deprecation, dan dokumen OpenAPI yang akurat lebih berharga daripada URI yang sempurna.
- **API lama.** Anda akan bertemu endpoint berbentuk kata kerja dan error `200`. Jangan memecahkan client yang ada demi kerapian; terapkan aturan baik pada endpoint baru atau versi baru.

REST juga bukan satu-satunya pilihan. gRPC sering dipakai antar-service internal, dan GraphQL ketika client butuh keleluasaan memilih data. Keduanya dibahas di bagian lain materi.

## Latihan

Kerjakan di folder `solusi-saya/latihan-N/` di dalam folder modul ini (sejajar dengan `kode/`), supaya import seperti `../../kode/src/app.mjs` berlaku. Setiap latihan sudah punya file test di `solusi/latihan-N/`. Salin **hanya** file test itu, tulis kode Anda sendiri dengan nama file dan export yang diminta, lalu jalankan. Contoh untuk Latihan 1, dari folder modul:

```powershell
New-Item -ItemType Directory -Force solusi-saya\latihan-1
Copy-Item solusi\latihan-1\rute.test.mjs solusi-saya\latihan-1\
Set-Location solusi-saya\latihan-1
node --test
```

Setelah lulus, bandingkan dengan solusi.

1. **[Dasar]** Rancang ulang API perpustakaan: `GET /getAllBooks`, `POST /createBook`, `GET /book?id=7`, `POST /updateBookTitle`, `GET /deleteBook?id=7`, `GET /Members/7/Loan_History`, `POST /returnBook`. Tulis `rute.mjs` yang meng-export array `rute`, berisi satu object per endpoint lama: `lama` (teks persis seperti di atas), `method`, `path` (diawali `/v1`), dan `sukses` (status code).
   - *Kriteria selesai:* `rute.test.mjs` lulus.
2. **[Menengah]** Tambahkan `PUT /v1/products/{id}` lewat opsi `extraRoutes` pada `createApp`. Seluruh field produk selain `id` wajib dikirim, dan `If-Match` diwajibkan. Tulis di `put-product.mjs` dan export route-nya sebagai `putRoute`.
   - *Kriteria selesai:* `PUT` yang sama dua kali (dengan ETag terbaru) menghasilkan state dan ETag yang sama; tanpa `If-Match` dibalas `428`; ETag basi `412`; body tidak lengkap `422` dengan `errors` berisi field yang hilang, berurutan seperti di `PRODUCT_RULES`. `put-product.test.mjs` lulus.
3. **[Menengah]** Ubah daftar produk menjadi cursor pagination (`limit` dan `after`, response berisi `page.nextCursor`) yang diurutkan berdasarkan harga termurah. Pasang juga lewat `extraRoutes`; route dengan method dan path yang sama menggantikan route bawaan. Tulis di `products-cursor.mjs` dan export sebagai `cursorRoute`. Pelajari dulu `src/pagination.mjs`: cursor Anda perlu menyimpan harga dan `id`.
   - *Kriteria selesai:* menelusuri semua halaman dengan `limit=2`, sambil menambah dan menghapus produk di tengah jalan, tidak menghasilkan duplikat atau produk awal yang terlewat (selain yang memang dihapus sebelum terbaca). Dua produk berharga sama tidak hilang di batas halaman, dan cursor rusak dibalas `400`. `products-cursor.test.mjs` lulus.
4. **[Tantangan]** Buat idempotency store dengan masa berlaku 24 jam, dan pisahkan key per client. Gunakan clock yang bisa di-inject agar test tidak menunggu sehari. `createApp` menerima opsi `idempotency` (store dengan method `begin`, `complete`, `release`, lihat `src/idempotency.mjs`) dan `idempotencyScope` (function dari request ke identitas client). Tulis di `expiring-store.mjs` dengan dua export: `createExpiringStore({ ttlMs, clock })`, dengan `clock` mengembalikan waktu dalam milidetik, dan `scopeByClient(req)`, yang membaca header `X-Client-Id` (cukup untuk latihan, tidak aman untuk production). **TTL** (time to live) adalah lama sebuah data dianggap berlaku; hitung sejak `complete` dipanggil.
   - *Kriteria selesai:* sebelum 24 jam response diputar ulang, sesudahnya diproses baru; dua client dengan key sama tidak bertabrakan. `expiring-store.test.mjs` lulus.

## Ringkasan

- URI menunjuk resource (kata benda), method menyatakan aksinya.
- Safe berarti hanya membaca. Idempotent berarti mengulang tidak menambah efek, dan itu menentukan apakah request boleh di-retry.
- Status code harus jujur, dan error memakai satu format: Problem Details (RFC 9457).
- ETag dengan `If-None-Match` menghemat transfer; dengan `If-Match` mencegah lost update.
- Offset mudah dan bisa lompat halaman; cursor stabil dan cocok untuk data besar. Keduanya butuh urutan unik dan batas `limit`.
- Utamakan perubahan additive; naikkan versi hanya untuk breaking change.
- Idempotency key melindungi `POST` dari duplikasi, asalkan key sama untuk setiap retry dan disimpan secara tahan lama.
- OpenAPI adalah kontrak yang bisa dibaca mesin; uji agar tidak melenceng dari implementasi.

## Referensi resmi

- [RFC 9110: HTTP Semantics](https://www.rfc-editor.org/rfc/rfc9110.html) (method, status code, ETag, request bersyarat)
- [RFC 9457: Problem Details for HTTP APIs](https://www.rfc-editor.org/rfc/rfc9457.html)
- [RFC 5789: PATCH Method for HTTP](https://www.rfc-editor.org/rfc/rfc5789.html)
- [RFC 7396: JSON Merge Patch](https://www.rfc-editor.org/rfc/rfc7396.html)
- [RFC 6585: Additional HTTP Status Codes](https://www.rfc-editor.org/rfc/rfc6585.html) (428, 429)
- [RFC 8288: Web Linking](https://www.rfc-editor.org/rfc/rfc8288.html)
- [RFC 9745: The Deprecation HTTP Response Header Field](https://www.rfc-editor.org/rfc/rfc9745.html)
- [RFC 8594: The Sunset HTTP Header Field](https://www.rfc-editor.org/rfc/rfc8594.html)
- [IETF draft: The Idempotency-Key HTTP Header Field](https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/) (masih draft, cek status terbaru)
- [Roy Fielding, disertasi bab 5: REST](https://roy.gbiv.com/pubs/dissertation/rest_arch_style.htm)
- [OpenAPI Specification (versi terbaru)](https://spec.openapis.org/oas/latest.html)
- [REST Client untuk VS Code](https://github.com/Huachao/vscode-restclient)
- [Dokumentasi Bruno](https://docs.usebruno.com/)

---

← [F04 · Cara kerja internet & web](../F04-cara-kerja-internet-dan-web/README.md) · [Fondasi](../README.md) · [Silabus](../../SILABUS.md) · [F06 · Database relasional & SQL](../F06-database-relasional-dan-sql/README.md) →
