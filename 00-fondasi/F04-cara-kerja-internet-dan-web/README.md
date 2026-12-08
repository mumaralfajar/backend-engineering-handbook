# F04 · Cara kerja internet & web

> **Bagian:** 00 · Fondasi bersama · **Level:** Pemula · **Estimasi:** ±4 jam
>
> **Prasyarat:** [F03 · Git & GitHub](../F03-git-dan-github/README.md), PowerShell 7 dan Node.js 26 sesuai [panduan setup](../../SETUP.md)

Setiap aplikasi backend yang akan Anda buat di ketiga track pada dasarnya melakukan satu hal: menerima request lewat jaringan, lalu mengirim response. Modul ini menelusuri perjalanan request itu lapis demi lapis, sehingga saat sesuatu gagal Anda tahu lapisan mana yang harus diperiksa.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Menjelaskan peran IP, DNS, port, TCP, dan UDP, serta memeriksanya dari PowerShell.
2. Membaca dan membuat HTTP request/response, termasuk method, status code, header, dan cookie.
3. Membedakan HTTP/1.1, HTTP/2, dan HTTP/3 berdasarkan masalah yang diselesaikan masing-masing.
4. Menjelaskan apa yang dijamin HTTPS, bagaimana sertifikat diverifikasi, dan men-debug error sertifikat tanpa mematikan verifikasi.
5. Menjelaskan peran reverse proxy, load balancer, dan CDN, serta menguji perilakunya dengan program kecil.

## Konsep

### Masalah yang diselesaikan

Bayangkan sebuah aplikasi booking. Pelanggan membuka aplikasi di ponsel, lalu menekan tombol "Pesan jadwal". Ponsel itu harus menemukan komputer yang tepat di antara miliaran perangkat, mengirim data tanpa rusak di perjalanan, memastikan tidak ada pihak lain yang membaca atau mengubahnya, dan mendapat jawaban yang bisa dimengerti.

Tidak ada satu teknologi yang mengerjakan semuanya. Pekerjaannya dibagi ke beberapa **protokol**, yaitu kesepakatan format dan urutan pesan antara dua pihak. Tiap protokol mengurus satu masalah dan menumpang di atas protokol di bawahnya.

| Pertanyaan | Yang menjawab |
|---|---|
| Komputer tujuannya di mana? | DNS dan IP |
| Program mana di komputer itu? | Port |
| Bagaimana datanya sampai? | TCP atau QUIC (di atas UDP) |
| Bagaimana supaya tidak bisa disadap atau diubah? | TLS |
| Apa yang diminta dan apa jawabannya? | HTTP |

Pihak yang memulai permintaan disebut **client** (browser, aplikasi ponsel, `curl` yaitu program terminal untuk mengirim request, atau service lain). Pihak yang menunggu dan melayani disebut **server**. Ini adalah peran, bukan jenis mesin: backend Anda berperan sebagai server bagi browser, sekaligus client bagi database.

```mermaid
sequenceDiagram
    participant C as Client
    participant D as DNS resolver
    participant S as Server
    C->>D: Alamat IP untuk api.example.com?
    D-->>C: 203.0.113.10
    C->>S: Buka koneksi TCP ke port 443
    C->>S: TLS handshake
    S-->>C: Sertifikat dan kunci sesi disepakati
    C->>S: GET /jadwal (HTTP, terenkripsi)
    S-->>C: 200 OK beserta data
```

Diagram di atas menggambarkan HTTPS lewat TCP. Kita bahas tiap langkahnya.

### IP address: alamat perangkat

**IP address** adalah alamat sebuah network interface (misalnya kartu Wi-Fi) di jaringan. Data dipecah menjadi **packet**, yaitu potongan kecil yang masing-masing membawa alamat asal dan tujuan. **Router**, perangkat penghubung antarjaringan, ada di sepanjang jalan. Ia membaca alamat tujuan lalu meneruskan packet selangkah lebih dekat. IP sendiri tidak menjamin packet sampai, tidak menjamin urutannya, dan tidak mencegah duplikat.

Ada dua versi yang dipakai berdampingan:

- **IPv4**: 32 bit, ditulis empat angka seperti `203.0.113.10`. Jumlahnya terbatas, dan persediaan alamat barunya praktis sudah habis.
- **IPv6**: 128 bit, ditulis heksadesimal seperti `2001:db8::10`. Dibuat untuk mengatasi keterbatasan IPv4.

Beberapa alamat punya arti khusus yang akan sering Anda temui:

| Alamat | Arti |
|---|---|
| `127.0.0.1`, `::1` | **Loopback**: komputer Anda sendiri. Nama `localhost` mengarah ke sini |
| `10.x.x.x`, `172.16.x.x` sampai `172.31.x.x`, `192.168.x.x` | **Private**: hanya berlaku di jaringan lokal, tidak bisa dituju langsung dari internet |
| `0.0.0.0` | Saat server mendengarkan di alamat ini, artinya "semua interface IPv4" |
| `192.0.2.x`, `198.51.100.x`, `203.0.113.x` | Dicadangkan untuk dokumentasi, seperti contoh di modul ini |

Laptop di rumah biasanya punya alamat private. Router mengganti alamat itu dengan alamat miliknya saat packet keluar, teknik yang disebut **NAT** (Network Address Translation). Karena itu teman Anda di internet tidak bisa begitu saja membuka server yang berjalan di laptop Anda. Untuk melihat alamat milik komputer Anda, jalankan `Get-NetIPAddress -AddressFamily IPv4`.

> [!CAUTION]
> **Keamanan:** server yang mendengarkan di `0.0.0.0` bisa diakses perangkat lain di jaringan yang sama (selama **firewall**, penyaring lalu lintas jaringan, mengizinkan). Untuk latihan, pakai `127.0.0.1` agar hanya komputer Anda yang bisa mengaksesnya. Semua contoh di modul ini begitu.

### DNS: dari nama ke alamat

Manusia mengingat nama seperti `example.com` (disebut **domain**), sedangkan jaringan membutuhkan alamat IP. **DNS** (Domain Name System) adalah database terdistribusi yang menerjemahkan nama menjadi alamat dan informasi lain. Nama juga membuat pemilik layanan bisa pindah server tanpa memberi tahu client: cukup ubah catatan DNS-nya.

Komputer Anda tidak mencari jawabannya sendiri. Ia bertanya ke **resolver** (biasanya milik penyedia internet atau ISP, kantor, atau layanan DNS publik). Bila resolver belum menyimpan jawabannya, ia bertanya berjenjang: ke root server, lalu ke server `.com`, lalu ke **authoritative name server** milik `example.com`, yaitu server yang memegang data resmi domain tersebut.

Satu catatan di DNS disebut **record**. Jenis yang perlu Anda kenal:

| Record | Isi |
|---|---|
| `A` | Nama ke alamat IPv4 |
| `AAAA` | Nama ke alamat IPv6 |
| `CNAME` | Nama ini alias dari nama lain |
| `MX` | Server penerima email domain |
| `TXT` | Teks bebas, sering untuk verifikasi kepemilikan domain |
| `NS` | Authoritative name server domain |

Setiap record punya **TTL** (time to live): berapa detik jawaban boleh disimpan di cache. TTL panjang mengurangi query tetapi membuat perubahan lambat terasa. Itulah sebabnya tim operasional biasanya menurunkan TTL beberapa waktu sebelum memindahkan server.

Selain DNS, Windows juga membaca file `C:\Windows\System32\drivers\etc\hosts`, tempat pemetaan nama ke IP bisa ditulis manual. Kalau sebuah nama mengarah ke alamat yang aneh hanya di komputer Anda, periksa file ini.

### Port: memilih program di sebuah komputer

Satu komputer menjalankan banyak program yang memakai jaringan. **Port** adalah angka 16 bit (sampai 65535) yang membedakannya. Alamat IP ibarat alamat gedung, port ibarat nomor ruangan.

Server **mendengarkan** (listen) di port tertentu. Client memakai port sementara yang dipilih sistem operasi, agar response bisa kembali ke koneksi yang benar. Beberapa port sudah lazim:

| Port | Layanan |
|---|---|
| 80 | HTTP |
| 443 | HTTPS |
| 22 | SSH |
| 5432 | PostgreSQL |
| 6379 | Redis |

Saat development, aplikasi web biasa memakai port seperti 3000, 8080, atau 8443. Umumnya hanya satu program yang bisa listen pada kombinasi alamat, port, dan protokol yang sama. Kalau port sudah dipakai, Node.js gagal dengan error `EADDRINUSE`. Cari pemiliknya dengan `Get-NetTCPConnection -State Listen -LocalPort 3000`.

### TCP dan UDP: cara mengantar data

IP hanya mengantar packet sebisanya. Dua protokol di atasnya memberi pilihan berbeda.

**TCP** (Transmission Control Protocol) berorientasi koneksi. Sebelum mengirim data, kedua pihak melakukan **handshake** (salam pembuka tiga langkah). Setelah itu TCP menyampaikan byte secara berurutan, mengirim ulang yang hilang, dan memperlambat pengiriman bila jaringan padat. Bila pengiriman tetap gagal, koneksi putus dengan error. Namun error itu bisa datang terlambat, dan data yang sudah dikirim belum tentu diproses aplikasi di seberang. Karena itu jawaban dari aplikasi tetap diperlukan, begitu juga **timeout** (batas waktu menunggu sebelum menyerah).

**UDP** (User Datagram Protocol) mengirim **datagram** (pesan lepas) tanpa koneksi, tanpa jaminan sampai, tanpa urutan. Kelihatannya buruk, tetapi berguna bila data lama lebih baik dibuang daripada ditunggu (suara dan video langsung), untuk pertanyaan pendek yang bisa diulang (kebanyakan query DNS), atau sebagai fondasi protokol yang mengatur keandalannya sendiri (QUIC).

Perbedaannya bisa dilihat dengan mengirim ke port yang tidak ada pendengarnya:

```javascript
// File: kode/tcp-udp.mjs
// UDP: langsung kirim tanpa koneksi. "Terkirim" tidak berarti diterima.
const udp = dgram.createSocket('udp4');
udp.send('halo', port, '127.0.0.1', (error) => {
  console.log(error ? `UDP: gagal (${error.code})` : 'UDP: terkirim, tanpa tahu apakah diterima');
  udp.close();
});
```

TCP akan menjawab `ECONNREFUSED`, sedangkan UDP melaporkan berhasil mengirim walau tidak ada yang menerima.

### HTTP: request dan response

**HTTP** (Hypertext Transfer Protocol) adalah bahasa percakapan web. Client mengirim **request**, server membalas dengan **response**. Dalam HTTP/1.1 keduanya berupa teks yang bisa Anda baca:

```text
POST /jadwal HTTP/1.1
Host: localhost:3000
Content-Type: application/json
Content-Length: 41

{"pelanggan":"Siti Aminah","jam":"10:30"}
```

```text
HTTP/1.1 201 Created
Content-Type: application/json; charset=utf-8
Content-Length: 48
Location: /jadwal/2

{"id":2,"pelanggan":"Siti Aminah","jam":"10:30"}
```

Susunannya selalu sama: satu baris pembuka (method dan path pada request, status code pada response), lalu header, satu baris kosong, lalu **body** (isi pesan) yang boleh kosong. Body contoh di atas berformat **JSON**, format teks untuk data berupa pasangan nama dan nilai di dalam `{ }`.

**URL** menyatakan tujuan request. Pada `https://api.example.com:8443/jadwal?tanggal=2026-12-08#catatan`, `https` adalah scheme, `api.example.com` host, `8443` port, `/jadwal` path, `tanggal=2026-12-08` query string, dan `catatan` fragment. Fragment dipakai browser saja dan tidak ikut dikirim ke server.

HTTP bersifat **stateless**: setiap request berdiri sendiri, server tidak otomatis tahu bahwa dua request datang dari orang yang sama. Ini memudahkan menambah server, tetapi berarti identitas harus disertakan di setiap request.

### Method dan status code

**Method** menyatakan niat client:

| Method | Niat | Safe | Idempotent |
|---|---|---|---|
| `GET` | Ambil data | Ya | Ya |
| `HEAD` | Seperti `GET` tanpa body | Ya | Ya |
| `POST` | Proses data, sering untuk membuat sesuatu | Tidak | Tidak |
| `PUT` | Ganti seluruh isi resource | Tidak | Ya |
| `PATCH` | Ubah sebagian | Tidak | Tidak dijamin |
| `DELETE` | Hapus | Tidak | Ya |
| `OPTIONS` | Tanya apa yang didukung | Ya | Ya |

**Resource** adalah "benda" yang dituju URL, misalnya satu jadwal. **Safe** berarti client tidak meminta perubahan data. **Idempotent** berarti mengirim request yang sama berkali-kali berefek sama dengan sekali. Ini bukan sekadar teori: client, perantara di jaringan (**proxy**), dan library boleh mengulang request idempotent setelah koneksi putus. Mengulang `POST` bisa membuat dua pesanan. Method hanyalah janji, server Anda yang harus menepatinya.

**Status code** adalah tiga digit yang merangkum hasil:

| Kelompok | Arti | Contoh |
|---|---|---|
| 2xx | Berhasil | `200 OK`, `201 Created`, `204 No Content` |
| 3xx | Pengalihan atau pakai salinan lama | `301 Moved Permanently`, `304 Not Modified` |
| 4xx | Kesalahan di request | `400`, `401` (belum terautentikasi), `403` (tidak boleh), `404`, `429` (terlalu banyak request) |
| 5xx | Kesalahan di server atau perantara | `500`, `502 Bad Gateway`, `503 Service Unavailable`, `504 Gateway Timeout` |

Pilihan status code dan method dibahas mendalam di [F05 · Desain REST API](../F05-desain-rest-api/README.md).

### Header

**Header** adalah pasangan nama dan nilai berisi informasi tentang request atau response. Nama header tidak membedakan huruf besar dan kecil.

| Header | Arah | Fungsi |
|---|---|---|
| `Host` | Request | Nama yang dituju, sehingga satu IP bisa melayani banyak domain |
| `Content-Type` | Keduanya | Format body, misalnya `application/json` |
| `Accept` | Request | Format response yang diinginkan client |
| `Authorization` | Request | Kredensial, misalnya token |
| `Location` | Response | Alamat resource baru atau tujuan redirect |
| `Cache-Control` | Keduanya | Aturan caching |
| `ETag` | Response | Penanda versi isi |

Dua header terakhir menghemat banyak lalu lintas. `Cache-Control: public, max-age=60` mengizinkan response disimpan dan dipakai ulang selama 60 detik, termasuk oleh perantara. `private` berarti hanya boleh disimpan cache milik pengguna itu, `no-store` berarti jangan disimpan sama sekali. Setelah 60 detik, client bisa bertanya "masih sama?" dengan `If-None-Match: <etag>`. Kalau sama, server menjawab `304 Not Modified` tanpa body.

Semua yang dikirim client bisa dipalsukan, termasuk header. Jangan percaya nilainya tanpa verifikasi.

### Cookie

Karena HTTP stateless, bagaimana server tahu Anda sudah login? Tanpa jawaban, Anda harus mengirim password di setiap request. Salah satu jawabannya **cookie**: data kecil yang diminta server untuk disimpan browser lewat header `Set-Cookie`, lalu otomatis dikirim balik lewat header `Cookie` pada request berikutnya.

```text
Set-Cookie: sesi=e6895de2-...; Path=/; Max-Age=3600; HttpOnly; SameSite=Lax
```

Nilai `sesi` di sini hanyalah ID acak. Data penggunanya tetap di server. Pola ini disebut **session** (sehari-hari juga ditulis "sesi").

| Attribute | Pengaruh |
|---|---|
| `Max-Age` / `Expires` | Umur cookie. Tanpa keduanya, cookie berumur sesi browser. `Max-Age=0` meminta browser menghapusnya |
| `Path`, `Domain` | Ke mana cookie dikirim. Tanpa `Domain`, hanya ke host yang membuatnya |
| `HttpOnly` | JavaScript di halaman tidak bisa membacanya |
| `Secure` | Hanya dikirim lewat HTTPS (browser memberi pengecualian untuk `localhost`) |
| `SameSite` | `Strict`, `Lax`, atau `None`: boleh tidaknya ikut request yang berasal dari situs lain |

Default `SameSite` tidak sama di semua browser, jadi tulis secara eksplisit. Contoh server kita belum memakai `Secure` karena berjalan lewat HTTP biasa. Di aplikasi sungguhan, cookie sesi wajib `Secure`. Serangan yang berkaitan dengan cookie dibahas di [F09 · Dasar keamanan aplikasi web](../F09-dasar-keamanan-aplikasi-web/README.md).

### HTTP/1.1, HTTP/2, dan HTTP/3

Method, status code, dan header punya makna yang **sama** di ketiga versi. Yang berbeda adalah cara pesannya dikirim lewat jaringan. Kode backend Anda umumnya tidak perlu berubah.

**HTTP/1.1** mengirim pesan sebagai teks. Koneksi bisa dipakai ulang (**keep-alive**), tetapi satu koneksi praktis melayani satu request pada satu waktu. Request lambat menahan semua yang antre di belakangnya, disebut **head-of-line blocking**. Browser mengakalinya dengan membuka beberapa koneksi paralel ke satu domain, umumnya enam.

**HTTP/2** mengubah format menjadi biner dan memecah komunikasi menjadi **stream**, yaitu jalur percakapan terpisah (satu per request) di dalam satu koneksi. Banyak request berjalan bersamaan di satu koneksi (**multiplexing**), dan header dikompresi. Namun semuanya masih di atas satu koneksi TCP: bila satu packet hilang, TCP menahan seluruh data setelahnya, sehingga semua stream ikut menunggu. Browser hanya memakai HTTP/2 lewat TLS.

**HTTP/3** mengganti TCP dengan **QUIC**, protokol di atas UDP yang membawa keandalan, multiplexing, dan enkripsi TLS 1.3 sekaligus. Packet yang hilang hanya menahan stream pemiliknya. Server bisa memberi tahu dukungannya lewat header `alt-svc`, lalu client mencobanya. Bila UDP diblokir jaringan, client kembali ke TCP.

| | HTTP/1.1 | HTTP/2 | HTTP/3 |
|---|---|---|---|
| Transport | TCP | TCP | QUIC (UDP) |
| Format | Teks | Biner | Biner |
| Banyak request per koneksi sekaligus | Praktis tidak | Ya | Ya |
| Packet hilang menahan | Antrean di koneksi itu | Semua stream | Stream terkait saja |

Versi yang lebih baru tidak otomatis membuat aplikasi cepat. Query database yang butuh dua detik tetap dua detik.

### HTTPS, TLS, dan sertifikat

HTTP biasa dikirim apa adanya. Siapa pun yang berada di jalur (Wi-Fi publik, perantara jaringan) bisa membaca password dan cookie, bahkan mengubah isinya. **HTTPS** adalah HTTP yang dijalankan di atas **TLS** (Transport Layer Security). TLS memberi tiga jaminan:

1. **Kerahasiaan:** isi dienkripsi, yaitu diacak sehingga hanya pemegang kunci yang bisa membacanya.
2. **Integritas:** perubahan di tengah jalan terdeteksi.
3. **Autentikasi server:** Anda benar-benar bicara dengan pemilik nama tersebut.

Jaminan ketiga penting. Enkripsi ke pihak yang salah tidak ada gunanya. Di sinilah **sertifikat** berperan: dokumen digital berisi nama domain, public key, masa berlaku, dan tanda tangan digital penerbitnya (bukti matematis bahwa penerbit mengesahkan isinya). **Public key** boleh diketahui siapa saja. Pasangannya, **private key**, hanya dimiliki server. Saat **TLS handshake**, server menunjukkan sertifikat dan membuktikan bahwa ia memegang private key-nya, lalu kedua pihak menyepakati kunci sementara untuk mengenkripsi data.

Penerbit sertifikat disebut **CA** (Certificate Authority). Client menyimpan daftar **root CA** yang dipercaya. Root CA biasanya tidak menandatangani sertifikat server secara langsung, melainkan lewat intermediate CA. Rangkaiannya disebut **chain of trust**:

```mermaid
flowchart TD
    R[Root CA, ada di daftar kepercayaan client] -->|menandatangani| I[Intermediate CA]
    I -->|menandatangani| S[Sertifikat server api.example.com]
    S --> V{Client memeriksa}
    V -->|chain sampai root tepercaya, nama cocok, masih berlaku| OK[Koneksi dilanjutkan]
    V -->|salah satu gagal| X[Koneksi ditolak]
```

Nama yang dicocokkan diambil dari bagian **SAN** (Subject Alternative Name) sertifikat. Client juga bisa memeriksa apakah sertifikat sudah dicabut (**revocation**).

Versi yang layak dipakai sekarang adalah TLS 1.2 dan TLS 1.3. TLS 1.0 dan 1.1 sudah dinyatakan usang. Masa berlaku sertifikat publik juga makin pendek: maksimal 200 hari untuk yang diterbitkan sejak 15 Maret 2026, turun menjadi 100 hari pada 15 Maret 2027 dan 47 hari pada 15 Maret 2029. Akibatnya, perpanjangan perlu otomatis, misalnya lewat protokol ACME yang dipakai Let's Encrypt.

HTTPS tidak berarti situsnya jujur atau aplikasinya aman. Ia hanya melindungi jalur antara client dan server pemilik nama itu. Alamat IP tujuan, dan umumnya juga nama host yang dikirim di awal handshake, tetap terlihat oleh jaringan.

### Reverse proxy, load balancer, dan CDN

Di production, client jarang berbicara langsung dengan proses aplikasi Anda. Ada perantara di tengah.

```mermaid
flowchart LR
    C[Client] --> CDN[CDN]
    CDN --> LB[Reverse proxy atau load balancer]
    LB --> A1[Aplikasi 1]
    LB --> A2[Aplikasi 2]
    A1 --> DB[(Database)]
    A2 --> DB
```

**Reverse proxy** menerima request atas nama server di belakangnya lalu meneruskannya. Ia tempat yang pas untuk urusan bersama: mengurus TLS (disebut **TLS termination**), membatasi ukuran request, kompresi, dan merutekan path ke service berbeda. Contohnya Nginx, Traefik, dan YARP. (Kebalikannya, **forward proxy**, mewakili client, misalnya proxy kantor.)

**Load balancer** membagi request ke beberapa instance (salinan aplikasi yang sedang berjalan). Strategi paling sederhana **round-robin** (bergiliran), ada juga yang memilih instance dengan koneksi paling sedikit. Ia memeriksa kesehatan instance (**health check**) agar tidak mengirim ke yang mati. Dengan begitu satu instance bisa mati atau di-deploy ulang tanpa layanan berhenti. Syaratnya, aplikasi tidak menyimpan **state** (data yang harus diingat antar-request) yang penting di memory sendiri. Server contoh kita menyimpan sesi di memory, jadi bila dijalankan dua instance, pengguna bisa mendadak dianggap belum login. Solusi umumnya menaruh sesi di penyimpanan bersama seperti Redis ([F07](../F07-nosql-dan-caching/README.md)).

**CDN** (Content Delivery Network) adalah jaringan server di banyak lokasi yang menyimpan salinan konten dekat pengguna. Server asal disebut **origin**. Jarak dari Jakarta ke server di benua lain menimbulkan waktu tempuh yang tidak bisa dihilangkan dengan menambah CPU, sedangkan salinan di lokasi terdekat memangkasnya. CDN cocok untuk file statis dan response publik, mengikuti aturan seperti `Cache-Control`.

Load balancer HTTP biasanya juga reverse proxy, dan CDN pada dasarnya reverse proxy yang tersebar dan pandai caching. Bedakan berdasarkan fungsinya, bukan nama produknya.

## Praktik

Semua program ada di [`kode/`](kode/README.md), hanya memakai modul bawaan Node.js, tanpa instalasi package. Buka PowerShell 7 di folder `kode`.

### Langkah 1 · Bertanya ke DNS dan mengetuk port

Langkah ini membutuhkan koneksi internet. `example.com` adalah domain yang dicadangkan untuk contoh.

```powershell
Resolve-DnsName example.com -Type A -DnsOnly
```

```text
Name        Type TTL Section IPAddress
----        ---- --- ------- ---------
example.com A    219 Answer  104.20.23.154
example.com A    219 Answer  172.66.147.243
```

IP dan TTL di komputer Anda bisa berbeda. Dua baris berarti satu nama punya dua alamat. Jalankan lagi beberapa detik kemudian dan perhatikan TTL: nilainya yang menyusut menandakan jawaban berasal dari cache. Coba juga `Resolve-DnsName nama.invalid`, yang gagal dengan pesan `DNS name does not exist.`

```powershell
Test-NetConnection example.com -Port 443 | Select-Object ComputerName, RemotePort, TcpTestSucceeded
```

```text
ComputerName RemotePort TcpTestSucceeded
------------ ---------- ----------------
example.com         443             True
```

`True` berarti nama berhasil diterjemahkan, jaringan tersambung, dan ada program yang menerima koneksi TCP di port itu.

Lalu bandingkan TCP dan UDP:

```powershell
node tcp-udp.mjs
```

```text
TCP: gagal (ECONNREFUSED)
UDP: terkirim, tanpa tahu apakah diterima
```

### Langkah 2 · Menjalankan server HTTP

Server di `kode/server-http.mjs` menangani beberapa **route**, yaitu pasangan method dan path yang dikenali server. Anda tidak perlu menguasai JavaScript untuk mengikutinya. Cukup baca alurnya: `req` adalah request, `res` response, dan `kirimJson` mengirim status code beserta data JSON. Bagian untuk daftar dan pembuatan jadwal:

```javascript
// File: kode/server-http.mjs
    if (pathname === '/jadwal') {
      if (req.method === 'GET') return kirimJson(res, 200, jadwal);
      if (req.method === 'POST') {
        const data = await bacaJson(req, res);
        if (!data) return;
        if (typeof data.pelanggan !== 'string' || typeof data.jam !== 'string') {
          return kirimJson(res, 400, { pesan: 'Field pelanggan dan jam wajib berupa teks' });
        }
        const baru = { id: jadwal.length + 1, pelanggan: data.pelanggan, jam: data.jam };
        jadwal.push(baru);
        return kirimJson(res, 201, baru, { Location: `/jadwal/${baru.id}` });
      }
      return kirimJson(res, 405, { pesan: 'Method tidak didukung' }, { Allow: 'GET, POST' });
    }
```

Jalankan di terminal pertama, dan biarkan terbuka:

```powershell
node server-http.mjs
```

```text
Server HTTP berjalan di http://localhost:3000
```

Di terminal kedua, lihat percakapan lengkapnya. Kita menulis `curl.exe` agar jelas yang dipanggil adalah program curl (di Windows PowerShell 5.1, `curl` adalah alias `Invoke-WebRequest`). Opsi `-v` menampilkan detail, `-s` menyembunyikan progress meter.

```powershell
curl.exe -sv http://localhost:3000/halo
```

Keluaran yang diringkas:

```text
* Host localhost:3000 was resolved.
* IPv6: ::1
* IPv4: 127.0.0.1
*   Trying [::1]:3000...
* connect to ::1 port 3000 ... failed: Connection refused
*   Trying 127.0.0.1:3000...
* Established connection to localhost (127.0.0.1 port 3000) ...
> GET /halo HTTP/1.1
> Host: localhost:3000
> User-Agent: curl/8.23.0
> Accept: */*
>
< HTTP/1.1 200 OK
< Content-Type: text/plain; charset=utf-8
...
Halo dari server
```

Baris `>` dikirim client, `<` diterima dari server, `*` catatan curl. Perhatikan bahwa `localhost` punya dua alamat. curl mencoba `::1` (IPv6) dulu, gagal karena server hanya listen di `127.0.0.1`, lalu berhasil lewat IPv4.

Sekarang buat data dengan `POST`. Opsi `--json` mengisi body sekaligus header `Content-Type`, dan `-i` menampilkan header response.

```powershell
curl.exe -i --json '{"pelanggan":"Siti Aminah","jam":"10:30"}' http://localhost:3000/jadwal
```

```text
HTTP/1.1 201 Created
Content-Type: application/json; charset=utf-8
Content-Length: 48
Location: /jadwal/2
...

{"id":2,"pelanggan":"Siti Aminah","jam":"10:30"}
```

Coba juga `curl.exe -i -X PUT http://localhost:3000/jadwal`. Hasilnya `405 Method Not Allowed` dengan header `Allow: GET, POST`.

> [!TIP]
> File [`kode/request.http`](kode/request.http) berisi request serupa dalam format yang bisa disimpan di Git. Extension REST Client untuk VS Code menambahkan tombol "Send Request" di atas tiap blok.

### Langkah 3 · Cookie dan cache

`-c` menyimpan cookie ke file, `-b` mengirimnya kembali.

```powershell
curl.exe -i -c cookie.txt --json '{"nama":"Siti Aminah"}' http://localhost:3000/masuk
curl.exe -i -b cookie.txt http://localhost:3000/profil
curl.exe -i http://localhost:3000/profil
```

Request pertama membalas `200` dengan `Set-Cookie`, kedua `200` berisi `{"nama":"Siti Aminah"}`, dan ketiga `401 Unauthorized` karena tidak membawa cookie. Server mengenali Anda hanya dari cookie itu. Hapus file `cookie.txt` setelah selesai.

Untuk cache, minta katalog lalu pakai nilai `ETag` yang muncul di request kedua:

```powershell
curl.exe -i http://localhost:3000/katalog
curl.exe -i -H 'If-None-Match: "4b539bdb714523d1"' http://localhost:3000/katalog
```

```text
HTTP/1.1 304 Not Modified
Cache-Control: public, max-age=60
ETag: "4b539bdb714523d1"
...
```

Tidak ada body: client diminta memakai salinannya sendiri.

### Langkah 4 · HTTPS dengan CA lokal

Kita butuh sertifikat untuk `localhost`. CA publik tidak menerbitkannya, jadi kita buat CA sendiri memakai `openssl` yang ikut terpasang bersama Git for Windows. Skrip tidak memasang apa pun ke daftar kepercayaan Windows, dan private key CA langsung dihapus setelah dipakai. Hentikan server HTTP dengan `Ctrl+C`, lalu:

```powershell
node buat-sertifikat.mjs
```

Hasilnya folder `.sertifikat/` berisi `ca.crt`, `server.crt`, dan `server.key`. Folder ini tercantum di `.gitignore` karena berisi private key. Berikutnya jalankan server:

```powershell
node server-https.mjs
```

Intinya adalah memberi key dan sertifikat ke server HTTP/2:

```javascript
// File: kode/server-https.mjs
  const opsi = {
    key: readFileSync(join(folderSertifikat, 'server.key')),
    cert: readFileSync(join(folderSertifikat, 'server.crt')),
    allowHTTP1: true, // client yang tidak mendukung HTTP/2 tetap dilayani
  };
```

Di terminal lain (masih di folder `kode`), akses tanpa memberi tahu curl soal CA kita:

```powershell
curl.exe https://localhost:8443/halo
```

```text
curl: (60) schannel: SEC_E_UNTRUSTED_ROOT (0x80090325) - The certificate chain was issued by an authority that is not trusted.
...
```

Penolakan ini benar: CA kita tidak ada di daftar tepercaya. (`schannel` adalah implementasi TLS bawaan Windows.) Beri tahu curl CA mana yang dipercaya **untuk request ini saja**:

```powershell
curl.exe --cacert .sertifikat/ca.crt --ssl-revoke-best-effort https://localhost:8443/halo
```

```text
{"path":"/halo","versiHttp":"1.1"}
```

`--ssl-revoke-best-effort` diperlukan karena CA mainan kita tidak menyediakan informasi pencabutan. Tanpa opsi itu Schannel menolak dengan `the revocation status is unknown`.

Buktikan juga pemeriksaan nama. `--resolve` memaksa nama `api.contoh.test` mengarah ke komputer Anda:

```powershell
curl.exe --cacert .sertifikat/ca.crt --ssl-revoke-best-effort --resolve api.contoh.test:8443:127.0.0.1 https://api.contoh.test:8443/halo
```

Hasilnya gagal dengan pesan bahwa hostname tidak cocok dengan nama di sertifikat. CA-nya dipercaya, tetapi sertifikat itu bukan untuk nama tersebut.

### Langkah 5 · Membandingkan HTTP/1.1 dan HTTP/2

curl bawaan Windows yang dipakai saat menulis tidak mendukung HTTP/2, karena itu `versiHttp` di atas bernilai `1.1`. Kita pakai client Node.js. Program `bandingkan-versi.mjs` mengirim tiga request ke `/lambat` (server menunda 500 ms) lewat satu koneksi saja.

```powershell
node bandingkan-versi.mjs
```

```text
HTTP/1.1, 1 koneksi: 1569 ms
Hasil ALPN: h2, TLS: TLSv1.3
HTTP/2,   1 koneksi: 517 ms
```

Angkanya sedikit berbeda di tiap mesin, tetapi polanya sama: HTTP/1.1 mengantre (tiga kali 500 ms), HTTP/2 mengerjakan ketiganya bersamaan. **ALPN** (Application-Layer Protocol Negotiation) adalah bagian TLS handshake tempat client dan server menyepakati protokol, di sini `h2`.

HTTP/3 tidak dijalankan secara lokal di modul ini karena tool yang kita pakai tidak mendukungnya. Anda bisa melihat server publik mengiklankannya:

```powershell
curl.exe -sI https://example.com/
```

```text
HTTP/1.1 200 OK
...
Age: 7
cf-cache-status: HIT
...
alt-svc: h3=":443"; ma=86400
```

Header ini juga memperlihatkan CDN: `Age` menunjukkan salinan sudah berumur 7 detik di cache, dan `cf-cache-status: HIT` (header khusus penyedia CDN yang melayaninya) berarti response tidak diambil dari origin. `alt-svc: h3=":443"` mengumumkan HTTP/3 di port 443. Header dari server pihak lain bisa berubah sewaktu-waktu.

### Langkah 6 · Reverse proxy dan load balancer

`kode/proxy.mjs` menjalankan dua backend (port 4001 dan 4002) dan satu proxy di port 8080. Pemilihan backend ada di awal handler (function yang dijalankan untuk setiap request). Variabel `giliran` maju satu setiap request dan kembali ke 0 setelah backend terakhir:

```javascript
// File: kode/proxy.mjs
  return http.createServer((req, res) => {
    const port = portBackend[giliran];
    giliran = (giliran + 1) % portBackend.length;
```

```powershell
node proxy.mjs
```

Di terminal lain:

```powershell
curl.exe -s http://localhost:8080/jadwal
curl.exe -s http://localhost:8080/jadwal
curl.exe -s -H "X-Forwarded-For: 203.0.113.9" http://localhost:8080/
```

```text
{"dilayaniOleh":"backend-A","path":"/jadwal","host":"127.0.0.1:4001","xForwardedFor":"127.0.0.1","xForwardedHost":"localhost:8080"}
{"dilayaniOleh":"backend-B","path":"/jadwal","host":"127.0.0.1:4002","xForwardedFor":"127.0.0.1","xForwardedHost":"localhost:8080"}
{"dilayaniOleh":"backend-A","path":"/","host":"127.0.0.1:4001","xForwardedFor":"127.0.0.1","xForwardedHost":"localhost:8080"}
```

Backend menerima koneksi dari proxy, bukan dari client. Informasi asli diteruskan lewat header `X-Forwarded-For`, `X-Forwarded-Host`, dan `X-Forwarded-Proto` (ada pula header standar `Forwarded`). Pada request ketiga, client mencoba memalsukan alamatnya, dan proxy menimpanya.

### Menjalankan test

Hentikan semua server dengan `Ctrl+C`. **npm** ikut terpasang bersama Node.js, dan `npm test` menjalankan perintah test yang didaftarkan di file `package.json`:

```powershell
npm test
```

Hasil yang diharapkan diakhiri ringkasan yang memuat baris berikut:

```text
ℹ tests 8
ℹ suites 0
ℹ pass 8
ℹ fail 0
```

## Konvensi & best practice production

- **HTTPS di semua jalur publik.** Port HTTP biasa hanya me-redirect ke HTTPS. Header `Strict-Transport-Security` (HSTS) meminta browser selalu memakai HTTPS untuk domain itu.
- **Selesaikan TLS di perantara, dengan sadar.** TLS termination di load balancer menyederhanakan pengelolaan sertifikat, tetapi lalu lintas ke aplikasi menjadi tidak terenkripsi kecuali Anda mengenkripsinya lagi. Lingkungan yang diatur ketat sering mewajibkan enkripsi ulang.
- **Percayai `X-Forwarded-*` hanya dari proxy milik Anda.** Header ini bisa diisi siapa saja. Framework di ketiga track punya konfigurasi untuk ini. Konfigurasikan proxy mana yang dipercaya, jangan percaya semua sumber.
- **Pasang timeout di setiap panggilan jaringan.** Server yang diam lebih berbahaya daripada yang menolak, karena request menumpuk menunggu.
- **Hormati semantik method.** Jangan membuat `GET` yang mengubah data. Crawler (program mesin pencari), prefetch (browser mengambil halaman sebelum diklik), dan cache menganggap `GET` aman.
- **Tentukan `Cache-Control` dengan sengaja.** Data per pengguna pakai `private` atau `no-store`.
- **Jangan taruh data rahasia di URL.** Path dan query string lazim tercatat di log server, proxy, dan riwayat browser, sekalipun koneksinya HTTPS.

> [!IMPORTANT]
> **Di production:** otomatiskan perpanjangan sertifikat dan pasang alert untuk sertifikat yang mendekati kedaluwarsa. Sertifikat kedaluwarsa membuat client menolak koneksi sekaligus, walaupun aplikasinya sehat. Alert tetap perlu karena otomatisasi pun bisa gagal diam-diam.

## Kesalahan umum (anti-pattern)

### 1. Mematikan verifikasi sertifikat agar error hilang

```javascript
// Pseudo-code, tidak untuk dijalankan (salah)
https.get(url, { rejectUnauthorized: false }, tanganiResponse);
```

Akibatnya: koneksi tetap terenkripsi, tetapi Anda tidak tahu dengan siapa. Penyerang di tengah jalur cukup menyodorkan sertifikat apa saja. Hal yang sama berlaku untuk `curl.exe -k`. Perbaikannya adalah memercayai CA yang benar:

```javascript
// File: kode/bandingkan-versi.mjs
const ca = readFileSync(join(import.meta.dirname, '.sertifikat', 'ca.crt'));
```

`ca` itu lalu diberikan sebagai opsi koneksi (`{ agent, ca }` pada HTTP/1.1, `{ ca }` pada HTTP/2). Di Node.js, opsi `ca` menggantikan daftar CA bawaan untuk koneksi tersebut.

### 2. JSON rusak karena aturan kutip shell

Perintah `POST` di Langkah 2 berhasil di PowerShell 7.3 ke atas. Di Windows PowerShell 5.1 (`powershell.exe`), tanda kutip ganda di dalam argumen untuk program eksternal hilang, sehingga server menerima teks tanpa kutip dan menjawab:

```text
{"pesan":"Body bukan JSON object yang valid"}
```

Perbaikannya: jalankan perintah yang sama di PowerShell 7 (`pwsh`), versi 7.3 atau lebih baru. Isi perintahnya tidak perlu diubah.

> [!WARNING]
> **Jebakan:** kalau server menolak JSON yang di layar tampak benar, periksa dulu versi shell dengan `$PSVersionTable.PSVersion`, lalu lihat apa yang sebenarnya sampai di server. Jangan langsung menyalahkan kode server.

### 3. Server hanya listen di loopback lalu dibungkus container

```javascript
// File: kode/server-http.mjs
  buatServer().listen(port, '127.0.0.1', () => {
```

Ini benar untuk latihan lokal. Masalah muncul bila dibawa apa adanya ke container: loopback milik container terpisah dari komputer host, sehingga port yang dipublikasikan tidak bisa mencapai server. Di container, server perlu listen di `0.0.0.0` dan akses dibatasi lewat konfigurasi jaringan. Karena itu, buat alamat listen bisa dikonfigurasi, dengan loopback sebagai default:

```javascript
// Pseudo-code, tidak untuk dijalankan (benar)
server.listen(port, process.env.HOST ?? '127.0.0.1');
```

Di container, isi `HOST` dengan `0.0.0.0`. Detail container ada di [F08 · Docker dasar](../F08-docker-dasar/README.md).

### 4. Response pribadi diberi cache publik

```javascript
// Pseudo-code, tidak untuk dijalankan (salah)
res.writeHead(200, { 'Cache-Control': 'public, max-age=300' });
res.end(JSON.stringify(profilPengguna));
```

Akibatnya: CDN atau proxy boleh menyimpan profil milik satu pengguna lalu menyajikannya ke pengguna lain. Route `/profil` di server kita memakai `no-store`:

```javascript
// File: kode/server-http.mjs
      return kirimJson(res, 200, { nama }, { 'Cache-Control': 'no-store' });
```

## Di dunia nyata

Saat ada laporan "API tidak bisa diakses", periksa dari lapisan bawah ke atas:

| Gejala | Kemungkinan lapisan | Periksa dengan |
|---|---|---|
| Nama tidak ditemukan | DNS | `Resolve-DnsName` |
| Timeout | Jaringan atau firewall | `Test-NetConnection -Port` |
| Connection refused | Tidak ada yang listen di port itu | Status aplikasi |
| Error sertifikat | TLS | `curl.exe -v`, masa berlaku, nama |
| `502` atau `504` | Proxy tidak mendapat jawaban yang valid atau tepat waktu dari backend | Log proxy dan aplikasi |
| `500` | Kode aplikasi | Log aplikasi |

Pola umum di sistem internal perusahaan: nama internal yang hanya dikenal DNS kantor, CA internal yang harus dipercaya tiap mesin dan container, serta proxy yang memotong request lama atau upload besar. Di SaaS, satu aplikasi sering melayani banyak subdomain pelanggan, sehingga header `Host` ikut menentukan data mana yang dibuka dan harus divalidasi. Di sistem yang menangani transaksi, aturan idempotent menjadi penting karena jaringan bisa putus tepat setelah server memproses tetapi sebelum client menerima jawaban.

## Latihan

Latihan 2 sampai 5 meminta Anda menulis JavaScript, lebih banyak daripada yang diajarkan sejauh ini. Tiru pola di `kode/` dan ikuti petunjuknya. Kalau buntu, membaca solusi, menjalankan `npm test` di folder solusi, lalu menjelaskan ulang alasannya dengan kata-kata sendiri juga latihan yang sah. Anda boleh kembali menulisnya sendiri setelah Bagian I salah satu track.

1. **[Dasar]** Telusuri satu request ke `example.com`: alamat IP-nya, apakah port 443 terbuka, protokol hasil ALPN, dan tiga header response beserta artinya. Petunjuk: `curl.exe -v https://example.com/` menampilkan baris `* ALPN` dan header response.
   - *Kriteria selesai:* Anda punya catatan berisi empat jawaban tersebut dan perintah yang menghasilkannya. Bandingkan dengan [solusi](solusi/latihan-1/README.md).
2. **[Dasar]** Tambahkan `DELETE /jadwal/{id}` ke salinan `server-http.mjs` (di folder `kode`: `Copy-Item server-http.mjs server-latihan.mjs`). Petunjuk: tiru blok `cocok`, buang item dengan `jadwal.splice(posisi, 1)`, dan kirim response tanpa body dengan `res.writeHead(204)` lalu `res.end()`.
   - *Kriteria selesai:* penghapusan pertama membalas `204`, penghapusan kedua `404`, dan jadwal baru tidak memakai ulang ID mana pun. Pikirkan kenapa `jadwal.length + 1` sekarang bermasalah. [Solusi](solusi/latihan-2/README.md).
3. **[Menengah]** Tambahkan `POST /keluar` yang mengakhiri sesi. Petunjuk: hapus ID dari `sesi` dengan `sesi.delete(...)`, lalu kirim `Set-Cookie` bernama dan ber-`Path` sama dengan `Max-Age=0`.
   - *Kriteria selesai:* response `204` menghapus cookie di client, dan cookie lama yang dikirim ulang secara manual mendapat `401`. [Solusi](solusi/latihan-3/README.md).
4. **[Menengah]** Buat load balancer tetap melayani `GET` saat satu backend mati atau menggantung. Petunjuk: mulai dari salinan `proxy.mjs`. Backend mati memicu event `error` pada `keBackend`. Untuk yang menggantung, beri opsi `timeout` pada `http.request`, lalu panggil `keBackend.destroy(new Error('timeout'))` di event `timeout`.
   - *Kriteria selesai:* `GET` dialihkan ke backend sehat, `POST` tidak diulang, dan semua backend mati menghasilkan `502`. [Solusi](solusi/latihan-4/README.md).
5. **[Tantangan]** Buat "CDN mini": proxy yang menyimpan response sesuai `Cache-Control` dan menandainya dengan header `X-Cache`: `HIT` bila dijawab dari simpanan, `MISS` bila diambil dari origin. Petunjuk: simpan response di `Map` beserta waktunya, dan jadikan function pembaca waktu (`Date.now`) sebagai parameter agar test bisa memalsukannya.
   - *Kriteria selesai:* response `public, max-age=10` menjadi `HIT` pada request kedua dan `MISS` lagi setelah 10 detik. Response `private` atau ber-`Set-Cookie` tidak pernah disimpan. Test tidak menunggu 10 detik sungguhan. [Solusi](solusi/latihan-5/README.md).

## Ringkasan

- DNS mengubah nama menjadi IP, IP mengantar packet ke komputer, port memilih programnya.
- TCP menyampaikan data berurutan atau gagal dengan error. UDP tidak menjamin apa pun, dan QUIC membangun keandalannya sendiri di atas UDP.
- HTTP terdiri dari request dan response: baris pembuka, header, baris kosong, body. HTTP stateless, dan cookie adalah salah satu cara membawa identitas.
- Method punya janji (safe, idempotent) yang memengaruhi apakah request boleh diulang.
- HTTP/2 menambah multiplexing di atas TCP. HTTP/3 memindahkannya ke QUIC agar packet hilang tidak menahan semua stream. Makna HTTP tetap sama.
- TLS memberi kerahasiaan, integritas, dan autentikasi server lewat sertifikat. Jangan mematikan verifikasinya.
- Reverse proxy mewakili server, load balancer membagi beban, CDN menyimpan salinan dekat pengguna.
- Debug dari lapisan bawah: DNS, TCP, TLS, baru HTTP.

## Referensi resmi

- [RFC 9293 · Transmission Control Protocol](https://www.rfc-editor.org/rfc/rfc9293.html) dan [RFC 768 · User Datagram Protocol](https://www.rfc-editor.org/rfc/rfc768.html)
- [RFC 1034](https://www.rfc-editor.org/rfc/rfc1034.html) dan [RFC 1035 · Domain Name System](https://www.rfc-editor.org/rfc/rfc1035.html)
- [RFC 1918 · Alamat private](https://www.rfc-editor.org/rfc/rfc1918.html), [RFC 5737 · Alamat untuk dokumentasi](https://www.rfc-editor.org/rfc/rfc5737.html), [RFC 6761 · Nama khusus seperti `.test` dan `localhost`](https://www.rfc-editor.org/rfc/rfc6761.html)
- [RFC 9110 · HTTP Semantics](https://www.rfc-editor.org/rfc/rfc9110.html) dan [RFC 9111 · HTTP Caching](https://www.rfc-editor.org/rfc/rfc9111.html)
- [RFC 9112 · HTTP/1.1](https://www.rfc-editor.org/rfc/rfc9112.html), [RFC 9113 · HTTP/2](https://www.rfc-editor.org/rfc/rfc9113.html), [RFC 9114 · HTTP/3](https://www.rfc-editor.org/rfc/rfc9114.html), [RFC 9000 · QUIC](https://www.rfc-editor.org/rfc/rfc9000.html)
- [RFC 9846 · TLS 1.3](https://www.rfc-editor.org/rfc/rfc9846.html), [RFC 8996 · Penghentian TLS 1.0 dan 1.1](https://www.rfc-editor.org/rfc/rfc8996.html), [RFC 9525 · Verifikasi nama pada sertifikat](https://www.rfc-editor.org/rfc/rfc9525.html)
- [CA/Browser Forum · Baseline Requirements](https://cabforum.org/working-groups/server/baseline-requirements/requirements/) (masa berlaku sertifikat, bagian 6.3.2)
- [Let's Encrypt · How it works](https://letsencrypt.org/how-it-works/)
- [MDN · Set-Cookie](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie) dan [MDN · Connection management in HTTP/1.x](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Connection_management_in_HTTP_1.x)
- [Node.js · HTTP](https://nodejs.org/api/http.html), [HTTP/2](https://nodejs.org/api/http2.html), [TLS](https://nodejs.org/api/tls.html)
- [Microsoft Learn · Resolve-DnsName](https://learn.microsoft.com/en-us/powershell/module/dnsclient/resolve-dnsname) dan [Test-NetConnection](https://learn.microsoft.com/en-us/powershell/module/nettcpip/test-netconnection)
- [curl · Manual](https://curl.se/docs/manpage.html) dan [SSL certificate verification](https://curl.se/docs/sslcerts.html)

---

← [F03 · Git & GitHub](../F03-git-dan-github/README.md) · [Fondasi](../README.md) · [Silabus](../../SILABUS.md) · [F05 · Desain REST API](../F05-desain-rest-api/README.md) →
