# F09 · Dasar keamanan aplikasi web

> **Bagian:** 00 · Fondasi bersama · **Level:** Pemula · **Estimasi:** ±4 jam
>
> **Prasyarat:** [F04 · Cara kerja internet & web](../F04-cara-kerja-internet-dan-web/README.md) (HTTP, header, cookie, HTTPS), dasar SQL dari [F06 · Database relasional & SQL](../F06-database-relasional-dan-sql/README.md), dan Node.js 26 sesuai [SETUP](../../SETUP.md). Tidak perlu Docker.

Modul ini memberi Anda kosakata dan refleks dasar keamanan sebelum menulis backend pertama: apa yang dilindungi, siapa yang boleh melakukan apa, dan alat kriptografi mana yang dipakai untuk masalah apa. Penerapan di tiap framework dibahas di track masing-masing, tetapi prinsipnya sama dan dipelajari di sini.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Menjelaskan CIA triad, least privilege, dan defense in depth dengan contoh dari satu aplikasi.
2. Membedakan authentication dan authorization, lalu menulis serta menguji aturan akses per object.
3. Memilih antara encoding, hashing, encryption simetris, encryption asimetris, HMAC, dan signature untuk sebuah kebutuhan.
4. Membandingkan session dan token, serta menjelaskan apa yang dijamin dan tidak dijamin TLS.
5. Memetakan sebuah celah ke kategori OWASP Top 10:2025 dan menyebutkan pencegahannya.
6. Mengonfigurasi aplikasi agar menerima secret dari luar kode dan repository.

## Konsep

### Masalah yang diselesaikan

Bayangkan sebuah toko online kecil bernama Toko Contoh. Aplikasinya menyimpan akun pelanggan, alamat, dan invoice. Semua fitur berjalan dan semua demo lancar. Lalu beberapa hal ini terjadi:

- Seorang pelanggan mengubah URL `/invoices/1001` menjadi `/invoices/1002` dan melihat belanjaan orang lain.
- Salinan database bocor, dan ternyata password disimpan apa adanya.
- Seseorang mengetik potongan SQL di kolom pencarian dan mendapat daftar semua akun.
- Password database ikut ter-commit ke repository.

Tidak satu pun dari kejadian itu membuat aplikasi crash. Test "fitur berjalan" tetap hijau. Itulah masalahnya: **keamanan banyak berurusan dengan apa yang tidak boleh terjadi**, dan hal seperti itu tidak muncul sendiri saat Anda mencoba aplikasi dengan cara yang wajar. Anda harus memikirkannya dengan sengaja.

### CIA triad: apa yang sebenarnya dilindungi

**CIA triad** adalah tiga tujuan dasar keamanan informasi. Singkatan ini tidak ada hubungannya dengan badan intelijen.

| Tujuan | Pertanyaan | Pelanggaran di Toko Contoh | Contoh pelindung |
|---|---|---|---|
| **Confidentiality** (kerahasiaan) | Siapa yang boleh membaca? | Invoice orang lain terlihat | Authorization, encryption |
| **Integrity** (keutuhan) | Siapa yang boleh mengubah, dan apakah perubahan ketahuan? | Total belanja diubah di tengah jalan | Signature, validasi di server, audit log (catatan siapa mengubah apa) |
| **Availability** (ketersediaan) | Apakah bisa dipakai saat dibutuhkan? | Server tumbang karena dibanjiri request | Rate limiting (membatasi jumlah request), backup, server cadangan |

Gunanya praktis. Saat merancang fitur, ajukan tiga pertanyaan itu satu per satu. Untuk fitur "unduh laporan bulanan", misalnya: siapa yang boleh mengunduh, apakah angkanya bisa dimanipulasi, dan apa yang terjadi bila seribu orang mengunduhnya bersamaan.

Ketiganya bisa saling tarik. Mengunci akun setelah beberapa kali salah password membantu confidentiality, tetapi orang iseng bisa memakainya untuk mengunci akun orang lain, sehingga availability turun. Keamanan jarang punya jawaban tunggal; yang ada adalah trade-off yang disadari.

### Least privilege dan defense in depth

**Least privilege** berarti setiap pengguna, program, dan komponen hanya mendapat hak minimum untuk menyelesaikan tugasnya. Alasannya: Anda perlu berasumsi suatu saat ada bagian yang berhasil dibobol. Pertanyaannya, seberapa jauh kerusakannya?

Contoh konkretnya:

- Aplikasi tidak terhubung ke database sebagai superuser. Ia memakai akun yang hanya bisa membaca dan menulis tabel yang ia perlukan. Kalau ada **SQL injection** (input pengguna ikut dijalankan sebagai perintah SQL), penyerang tidak otomatis bisa menghapus seluruh database. Ia tetap bisa membaca dan mengubah apa pun yang boleh diakses akun itu, jadi celahnya tetap harus ditutup.
- Service pembuat laporan hanya mendapat akses baca.
- Developer baru tidak otomatis mendapat akses ke data production.

**Defense in depth** (pertahanan berlapis) berarti tidak menggantungkan keselamatan pada satu pelindung. Setiap lapisan bisa gagal karena bug atau salah konfigurasi, jadi lapisan lain harus menahan akibatnya.

```mermaid
flowchart LR
    A[Request] --> B[TLS]
    B --> C[Rate limiting]
    C --> D[Authentication]
    D --> E[Validasi input]
    E --> F[Authorization]
    F --> G[Query berparameter]
    G --> H[Akun database terbatas]
```

Urutan persisnya berbeda antar-framework. Yang penting adalah polanya: kalau validasi input meloloskan sesuatu yang aneh, query berparameter atau parameterized query (nilai input dikirim terpisah dari teks SQL) masih menahannya, dan kalau itu pun gagal, akun database yang terbatas membatasi kerusakannya. Ditambah logging, Anda juga tahu bahwa ada yang mencoba.

### Authentication vs authorization

Dua istilah ini sering dicampur karena bunyinya mirip (disingkat authn dan authz).

- **Authentication** menjawab "Anda siapa?". Contohnya login dengan password, kode dari aplikasi authenticator, atau token.
- **Authorization** menjawab "Anda boleh melakukan apa?". Ini diperiksa **setiap kali** ada aksi, terhadap object yang spesifik.

Bandingkan dengan gedung kantor. Menunjukkan kartu identitas di lobi adalah authentication. Fakta bahwa kartu Anda tidak bisa membuka ruang server adalah authorization.

**MFA** (Multi-Factor Authentication) memperkuat authentication dengan meminta bukti dari jenis berbeda: sesuatu yang Anda tahu (password), miliki (ponsel, security key), atau yang melekat pada diri Anda (sidik jari).

Di HTTP, `401 Unauthorized` sebenarnya berarti "belum terautentikasi", sedangkan `403 Forbidden` berarti "server menolak mengizinkan request ini", biasanya karena identitas Anda diketahui tetapi tidak berhak.

Aturan authorization yang sehat menganut **deny by default**: semua ditolak, kecuali ada aturan yang jelas mengizinkan. Dengan begitu, aturan yang lupa ditulis berakhir dengan penolakan, bukan kebocoran.

Contoh kode di modul ini memakai JavaScript, dan Anda cukup bisa membacanya. Selain yang dikenalkan di F01: `function` membungkus langkah yang bisa dipanggil, `return` mengembalikan hasilnya, `export` dan `import` membagikan serta mengambil function antar-file, `throw` melempar error yang ditangkap `try`/`catch`, `await` menunggu pekerjaan selesai (di dalam function `async`), `!` berarti "tidak", `&&` berarti "dan", serta `||` berarti "atau". Di kode contoh:

```javascript
// File: kode/src/access.js
export function canViewInvoice(user, invoice) {
  if (!user || !invoice) return false;
  if (user.tenantId !== invoice.tenantId) return false;
  if (user.role === 'finance') return true;
  return user.role === 'customer' && invoice.ownerId === user.id;
}
```

Perhatikan urutannya. Pengguna dari tenant (organisasi pelanggan) lain ditolak lebih dulu. Role `finance` boleh melihat semua invoice di tenant-nya. Pelanggan hanya boleh melihat miliknya. Role yang tidak dikenal, misalnya role baru yang haknya belum diputuskan, otomatis ditolak. Memberi hak berdasarkan role disebut **RBAC** (Role-Based Access Control); pemeriksaan pemilik object melengkapinya.

### Encoding, hashing, dan encryption

Ketiganya mengubah data menjadi tulisan yang bisa terlihat acak, sehingga pemula sering menukarnya. Bedanya ada pada tujuan dan siapa yang bisa membaliknya.

| | Encoding | Hashing | Encryption |
|---|---|---|---|
| Tujuan | Format agar bisa dikirim/disimpan | Sidik jari data | Kerahasiaan |
| Bisa dibalik? | Ya, oleh siapa pun | Tidak | Ya, dengan key |
| Butuh key? | Tidak | Tidak (HMAC: ya) | Ya |
| Contoh | Base64, URL encoding, UTF-8 | SHA-256, Argon2id | AES-GCM, RSA-OAEP |

Nama di baris terakhir adalah algoritma atau format standar. HMAC dibahas tersendiri di bawah.

**Encoding** hanya mengganti representasi. Base64 menulis byte apa pun dengan huruf, angka, dan beberapa simbol. Tidak ada rahasia di dalamnya. Varian **base64url** mengganti simbol yang bermasalah di URL dan akan sering muncul di modul ini. Ini potongan keluaran `demo.js` yang akan Anda jalankan di bagian Praktik:

```text
--- Encoding, hashing, encryption ---
base64        : c2FsZG89MTUwMDAw
decode        : saldo=150000
```

**Hashing** menghasilkan nilai dengan panjang tetap secara satu arah. Input yang sama selalu menghasilkan hash yang sama, dan perubahan satu karakter menghasilkan nilai yang sama sekali lain. Cocok untuk memeriksa apakah file berubah.

**Encryption** mengunci data dengan **key**. Tanpa key, isinya tidak terbaca; dengan key yang benar, data bisa dikembalikan.

### Password: hashing yang sengaja lambat

Aplikasi tidak perlu tahu password pengguna. Ia hanya perlu memeriksa apakah password yang diketik sama dengan yang didaftarkan. Karena itu password disimpan sebagai hash, bukan di-encrypt: kalau bisa di-decrypt, siapa pun yang mendapat key mendapat semua password.

Tetapi SHA-256 saja tidak cukup. SHA-256 dirancang **cepat**, dan itu menguntungkan penyerang yang memegang salinan database: ia bisa mencoba tebakan dalam jumlah sangat besar. Password butuh algoritma khusus yang sengaja mahal dalam waktu dan memory.

Dua bahan lain:

- **Salt**: nilai acak yang berbeda untuk setiap password, disimpan bersama hash. Dua pengguna dengan password sama mendapat hash berbeda, dan tabel hash hasil hitungan sebelumnya menjadi tidak berguna. Salt bukan rahasia.
- **Pepper** (opsional): secret tambahan yang dipakai bersama oleh banyak password dan disimpan **terpisah** dari database. Ia menambah lapisan bila hanya database yang bocor, dengan biaya pengelolaan secret yang lebih rumit.

**OWASP** (Open Worldwide Application Security Project) adalah komunitas nirlaba yang menerbitkan panduan keamanan aplikasi. Password Storage Cheat Sheet (lembar contekan penyimpanan password) buatannya menganjurkan **Argon2id** (salah satu konfigurasi minimumnya: memory 19 MiB, 2 iterasi, parallelism 1). Bila tidak tersedia, pakai scrypt (misalnya N=2^17, r=8, p=1). bcrypt dianjurkan hanya untuk sistem lama, dan PBKDF2 untuk lingkungan yang mewajibkan kepatuhan FIPS-140 (standar kriptografi pemerintah Amerika Serikat).

Node.js menyediakan scrypt di `node:crypto` dan, sejak versi 24.7, juga Argon2. Kode contoh memakai Argon2id bila ada:

```javascript
// File: kode/src/password.js
export async function hashPassword(password, algorithm = preferredAlgorithm) {
  const salt = crypto.randomBytes(16); // salt baru untuk setiap password
  let params;
  let hash;
  if (algorithm === 'argon2id') {
    params = `m=${ARGON2.memory},t=${ARGON2.passes},p=${ARGON2.parallelism}`;
    hash = await deriveArgon2(password, salt, ARGON2);
  } else if (algorithm === 'scrypt') {
    params = `ln=${SCRYPT.ln},r=${SCRYPT.r},p=${SCRYPT.p}`;
    hash = await deriveScrypt(password, salt, SCRYPT);
  } else {
    throw new Error(`Algoritma tidak dikenal: ${algorithm}`);
  }
  return `$${algorithm}$${params}$${salt.toString('base64url')}$${hash.toString('base64url')}`;
}
```

Hasilnya satu string yang memuat algoritma, parameter, salt, dan hash:

```text
$argon2id$m=19456,t=2,p=1$ts7fiHMNzzWRV1StOIhf7A$dU1FJd5uw8nTlbD7mS8t81iLOeVeYFJxMQyqPqWBRFA
```

Menyimpan parameter di dalam string itu penting: tahun depan Anda bisa menaikkan biayanya, dan hash lama tetap bisa diverifikasi. Saat verifikasi, hash dihitung ulang dengan salt dan parameter yang tersimpan, lalu dibandingkan dengan `timingSafeEqual`. Perbandingan biasa bisa berhenti di byte pertama yang berbeda, sehingga lama prosesnya berpotensi membocorkan informasi.

### Encryption simetris: satu key

Pada **encryption simetris**, key untuk mengunci sama dengan key untuk membuka. Cepat dan cocok untuk data besar: file backup, kolom sensitif di database, isi koneksi TLS.

Pilihan yang lazim adalah **AES-GCM**. GCM tidak hanya merahasiakan, tetapi juga menghasilkan **authentication tag**: kalau ciphertext (data yang sudah di-encrypt) diubah satu bit saja, proses decrypt gagal. Gabungan kerahasiaan dan keutuhan ini disebut **authenticated encryption**.

```javascript
// File: kode/src/aes-gcm.js
export function encrypt(plaintext, key, context = '') {
  const iv = randomBytes(12); // wajib baru setiap kali encrypt dengan key yang sama
  const cipher = createCipheriv(ALGORITHM, key, iv, OPTIONS);
  cipher.setAAD(Buffer.from(context)); // ikut diautentikasi, tidak di-encrypt
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), ciphertext].map((part) => part.toString('base64url')).join('.');
}
```

Hal-hal yang perlu diperhatikan:

- Key 32 byte (AES-256) berasal dari generator acak kriptografis, bukan dari kata yang bisa diingat.
- **IV** (initialization vector, sering disebut nonce) tidak rahasia, tetapi **tidak boleh dipakai dua kali** dengan key yang sama. Pengulangan IV merusak jaminan keamanan GCM.
- Parameter `context` (disebut AAD, additional authenticated data) mengikat ciphertext ke konteksnya. Bila ciphertext milik `user-17` disalin ke baris `user-99` dan aplikasi memakai ID pengguna sebagai context, decrypt akan gagal.

Masalah encryption simetris ada pada distribusi: bagaimana dua pihak yang belum pernah bertemu bisa sepakat memakai key yang sama lewat jaringan yang mungkin disadap?

### Encryption asimetris dan signature: sepasang key

**Encryption asimetris** memakai pasangan key: **public key** boleh disebar, **private key** disimpan sendiri. Yang dikunci dengan public key hanya bisa dibuka dengan private key. Ini menjawab masalah distribusi tadi: public key boleh lewat jaringan yang disadap, karena ia tidak bisa membuka apa pun. Syaratnya, penerima harus yakin public key itu memang milik pihak yang dimaksud.

Pasangan key juga dipakai untuk **signature** (tanda tangan digital): pemilik private key menandatangani, dan siapa pun yang punya public key bisa memeriksa keaslian dan keutuhannya. Signature tidak merahasiakan apa pun.

```javascript
// File: kode/src/asymmetric.js
// Signature: hanya pemilik private key yang bisa menandatangani, siapa pun bisa memeriksa.
export function createSigningKeys() {
  return generateKeyPairSync('ed25519');
}

export const signText = (privateKey, text) => sign(null, Buffer.from(text), privateKey);
export const verifyText = (publicKey, text, signature) =>
  verify(null, Buffer.from(text), publicKey, signature);
```

Contoh ini memakai Ed25519. File yang sama juga berisi contoh encryption RSA-OAEP. Operasi asimetris jauh lebih lambat dan terbatas ukuran datanya, sehingga protokol seperti TLS memakai teknik asimetris untuk menyepakati key dan membuktikan identitas, lalu encryption simetris untuk datanya.

### HMAC: keutuhan dengan secret bersama

**HMAC** adalah kode autentikasi yang dihitung dari pesan dan sebuah secret memakai fungsi hash. Hanya pihak yang tahu secret yang bisa membuat nilai yang benar. Contoh pemakaian umum adalah **webhook**: penyedia pembayaran mengirim notifikasi ke server Anda beserta HMAC dari body-nya, dan Anda menghitung ulang untuk memastikan notifikasi itu tidak palsu.

```javascript
// File: kode/src/hmac.js
export function signMessage(message, secret) {
  return createHmac('sha256', secret).update(message).digest('hex');
}

export function verifyMessage(message, signature, secret) {
  const expected = Buffer.from(signMessage(message, secret));
  const received = Buffer.from(String(signature));
  // timingSafeEqual melempar error bila panjangnya beda, jadi cek panjang dulu.
  return received.length === expected.length && timingSafeEqual(received, expected);
}
```

Bedanya dengan signature asimetris: pada HMAC, pihak yang bisa memeriksa juga bisa membuat. Pada signature, pemeriksa cukup diberi public key.

### Session vs token

HTTP bersifat stateless ([F04](../F04-cara-kerja-internet-dan-web/README.md)): ia tidak mengingat request sebelumnya. Setelah pengguna login, setiap request berikutnya harus membawa bukti. Ada dua pendekatan utama.

**Session**: server membuat ID acak, menyimpan datanya di sisi server, lalu mengirim ID itu sebagai cookie. Browser mengirim cookie secara otomatis. ID-nya sendiri tidak bermakna apa pun.

**Token** yang berdiri sendiri, biasanya **JWT** (JSON Web Token): server membuat paket berisi **claim** (pernyataan seperti siapa pengguna dan kapan token kedaluwarsa), menandatanganinya, lalu client mengirimnya di header `Authorization: Bearer ...`. API cukup memeriksa signature tanpa mencari di penyimpanan. Signature di JWT bisa berupa signature asimetris atau HMAC. Contoh modul ini memakai **HS256**, yaitu HMAC dengan SHA-256.

```mermaid
sequenceDiagram
    participant C as Client
    participant A as API
    participant S as Session store
    C->>A: Login (email, password)
    A->>S: Simpan session
    A-->>C: Cookie session ID
    C->>A: Request + cookie
    A->>S: Cari session ID
    S-->>A: Data pengguna
    A-->>C: Response
```

**Session store** adalah tempat server menyimpan data session. Pada alur token, langkah mencari di session store diganti dengan pemeriksaan signature di API sendiri.

| | Session | Token (JWT) |
|---|---|---|
| State di server | Ada | Tidak perlu untuk memverifikasi |
| Mencabut akses (logout paksa) | Mudah: hapus datanya | Sulit sebelum kedaluwarsa |
| Banyak instance/service | Butuh penyimpanan bersama | Bisa diverifikasi di mana saja yang punya key |
| Risiko khas | CSRF bila cookie tanpa pelindung | Token yang dicuri berlaku sampai habis |

**CSRF** (Cross-Site Request Forgery) adalah serangan yang memanfaatkan kebiasaan browser mengirim cookie otomatis: situs lain memicu request ke aplikasi Anda atas nama pengguna yang sedang login.

Jangan memilih JWT hanya karena terdengar modern. Untuk aplikasi web dengan satu backend, session dengan cookie sering kali lebih sederhana dan lebih mudah diamankan. **Access token** berumur pendek masuk akal bila banyak service atau client non-browser perlu memverifikasi identitas, biasanya dipasangkan dengan **refresh token** (token berumur lebih panjang untuk meminta access token baru) yang bisa dicabut.

Contoh cookie session dengan atribut pengaman:

```javascript
// File: kode/src/session.js
export function sessionCookie(id) {
  return `__Host-session=${id}; Path=/; Secure; HttpOnly; SameSite=Lax`;
}
```

Arti `Secure`, `HttpOnly`, dan `SameSite` sudah dijelaskan di [F04](../F04-cara-kerja-internet-dan-web/README.md). Dua hal tambahan:

- `SameSite=Lax` atau `Strict` mengurangi risiko CSRF. Ini lapisan tambahan, bukan pengganti proteksi CSRF dari framework.
- Prefix `__Host-`: browser hanya menerima cookie ini bila `Secure`, `Path=/`, dan tanpa `Domain`.

Cookie bukan satu-satunya hal yang perlu benar. Session ID harus acak, dibuat baru setelah login (mencegah session fixation, yaitu korban dipancing memakai ID yang sudah diketahui penyerang), punya batas waktu di server, dan dihapus di server saat logout. Lihat `createSessionStore` di `kode/src/session.js`.

Hal yang sering disalahpahami soal JWT: **isinya tidak dirahasiakan**. Bentuk JWT yang umum hanya di-encode dengan base64url lalu ditandatangani. Siapa pun yang memegangnya bisa membaca payload. Verifikasinya harus lengkap dan berurutan:

```javascript
// File: kode/src/jwt.js
// 1. Algoritma ditentukan oleh server, bukan oleh isi token.
let alg;
try {
  alg = decode(header).alg;
} catch {
  throw new JwtError('header tidak bisa dibaca');
}
if (alg !== 'HS256') throw new JwtError('algoritma tidak diizinkan');

// 2. Signature diperiksa sebelum payload dipercaya.
const expected = Buffer.from(hmac(`${header}.${payload}`, secret));
const received = Buffer.from(signature);
if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
  throw new JwtError('signature tidak valid');
}

// 3. Baru klaim di payload diperiksa.
const claims = decode(payload);
if (typeof claims.exp !== 'number' || now >= claims.exp) throw new JwtError('token kedaluwarsa');
if (claims.iss !== issuer) throw new JwtError('issuer tidak cocok');
if (claims.aud !== audience) throw new JwtError('audience tidak cocok');
return claims;
```

Algoritma ditetapkan oleh server, karena header token dikendalikan pengirim. Token dengan `alg: none` atau algoritma tak terduga ditolak. Claim `exp` (kedaluwarsa), `iss` (penerbit), dan `aud` (tujuan) juga diperiksa, supaya token yang sah untuk service lain tidak diterima di sini. Contoh belajar ini disederhanakan: ia tidak memeriksa claim `nbf` (token belum boleh dipakai sebelum waktu tertentu) dan tidak menerima `aud` berbentuk array, padahal keduanya diatur di RFC 7519. Itu salah satu alasan memakai library yang terawat.

### TLS: pengamanan di perjalanan

**TLS** (Transport Layer Security) adalah protokol di balik HTTPS. Untuk data yang sedang berpindah, ia memberi kerahasiaan, integritas, dan bukti identitas server lewat sertifikat. Cara kerja handshake, certificate authority (CA), versi yang masih layak, dan TLS termination sudah dibahas di [F04](../F04-cara-kerja-internet-dan-web/README.md).

Yang **tidak** dijamin TLS sama pentingnya:

- Pemilik server tidak otomatis jujur. Situs penipuan juga bisa punya sertifikat yang sah untuk domainnya sendiri.
- Data yang sudah tiba (di database, log, backup) tidak dilindungi TLS. Itu urusan encryption at rest (data saat disimpan) dan kontrol akses.
- Celah aplikasi tetap ada. SQL injection lewat HTTPS tetap SQL injection.

Header **HSTS** (`Strict-Transport-Security`) memberi tahu browser agar selalu memakai HTTPS untuk domain itu.

### OWASP Top 10:2025

**OWASP Top 10** adalah daftar kategori risiko aplikasi web yang paling penting. Edisi terbaru yang sudah dirilis saat modul ini ditulis adalah **2025**. Pakai sebagai peta kesadaran dan titik awal, bukan daftar periksa lengkap: menutup sepuluh kategori tidak berarti aplikasi pasti aman.

| Kode | Kategori | Contoh di Toko Contoh | Pencegahan awal |
|---|---|---|---|
| A01 | Broken Access Control | Membaca invoice orang lain dengan mengganti ID | Deny by default, cek per object di server |
| A02 | Security Misconfiguration | Password bawaan, halaman error menampilkan stack trace | Konfigurasi aman yang diotomasi, matikan yang tidak dipakai |
| A03 | Software Supply Chain Failures | Dependency disusupi atau punya celah yang sudah diketahui | Pin versi, lockfile, audit dependency, jaga pipeline build |
| A04 | Cryptographic Failures | Password di-hash dengan SHA-256 polos | Algoritma standar, TLS, pengelolaan key |
| A05 | Injection | SQL injection, XSS | Query berparameter, escape output |
| A06 | Insecure Design | Voucher bisa dipakai berkali-kali karena aturannya tidak pernah dirancang | Pikirkan skenario penyalahgunaan sejak desain |
| A07 | Authentication Failures | Tebakan password tanpa batas | MFA, rate limiting, session yang benar |
| A08 | Software or Data Integrity Failures | Aplikasi menerima update atau data tanpa memeriksa keasliannya | Signature, verifikasi sumber |
| A09 | Security Logging and Alerting Failures | Ribuan login gagal dan tidak ada yang tahu | Log event keamanan dan pasang alert |
| A10 | Mishandling of Exceptional Conditions | Pemeriksaan izin error, lalu request diloloskan | Tangani error secara eksplisit, fail closed (bila ragu, tolak) |

Dibanding edisi 2021, A03 diperluas dari soal komponen usang menjadi seluruh rantai pasok software, A10 adalah kategori baru, dan SSRF (Server-Side Request Forgery: server dipancing membuat request ke alamat pilihan penyerang) digabung ke A01.

**XSS** (Cross-Site Scripting) terjadi ketika input pengguna ditampilkan di halaman sebagai kode, sehingga script penyerang berjalan di browser korban. Pencegahan utamanya adalah escape output sesuai konteks (HTML, atribut, JavaScript, URL). Banyak template engine dan framework frontend melakukannya otomatis selama Anda tidak mematikannya.

**SQL injection** punya akar yang sama dengan XSS: data diperlakukan sebagai perintah. Solusinya memisahkan keduanya.

```javascript
// File: kode/src/user-search.js
// SALAH: input pengguna menjadi bagian dari teks SQL. Hanya untuk demonstrasi.
export function findByEmailUnsafe(db, email) {
  return db.prepare(`SELECT id, email, role FROM users WHERE email = '${email}'`).all();
}

// BENAR: SQL tetap, input dikirim terpisah sebagai parameter.
export function findByEmail(db, email) {
  return db.prepare('SELECT id, email, role FROM users WHERE email = ?').all(email);
}
```

Pada versi pertama, input `' OR '1'='1` mengubah arti query menjadi "email kosong **atau** satu sama dengan satu", sehingga semua baris keluar. Pada versi kedua, input yang sama hanyalah nilai email aneh yang tidak cocok dengan siapa pun. ORM (library yang memetakan object ke tabel database) umumnya mengirim parameter dengan cara serupa, selama Anda tidak menyusun SQL mentah dari gabungan string.

### Secret management

**Secret** adalah nilai yang memberi akses bila diketahui: password database, API key, private key, secret penandatangan token. **Secret management** adalah cara menyimpan, membagikan, mengganti, dan mencabutnya.

Aturan dasarnya:

1. Secret tidak ditulis di source code dan tidak di-commit. Riwayat Git tetap menyimpannya, dan setiap clone membawa salinannya.
2. Aplikasi menerima secret dari luar: secret manager, file yang dipasang saat runtime, atau environment variable.
3. Repository hanya berisi contoh (`.env.example`) dengan placeholder.
4. Setiap environment punya secret berbeda, dan setiap aplikasi hanya bisa membaca miliknya (least privilege).
5. Secret bisa diganti (**rotation**) tanpa mengubah kode.

Environment variable lebih baik daripada hard-code, tetapi bukan brankas: nilainya diwariskan ke child process dan bisa ikut tercetak di crash dump atau log. Karena itu production sering memakai secret manager.

## Praktik

Semua langkah memakai project di [`kode/`](./kode/README.md). Tidak ada package yang perlu dipasang. Demo ini bersifat defensif: database ada di memory komputer Anda dan semua datanya fiktif.

### Langkah 1 · Menjalankan test

Dari folder modul ini:

```powershell
Set-Location kode
node --version
node --test
```

`node --version` sebaiknya menampilkan 26.x (minimal 24.7). Test runner bawaan Node.js menemukan file `*.test.js` di folder `test/`. Di bagian akhir keluaran Anda akan melihat ringkasan seperti ini:

```text
ℹ tests 25
ℹ suites 0
ℹ pass 25
ℹ fail 0
```

Buka folder `test/` dan baca nama test-nya. Banyak di antaranya menguji apa yang **harus ditolak**: password salah, token yang diubah, pengguna tenant lain. Itu kebiasaan yang perlu Anda bawa ke semua track.

### Langkah 2 · Mengamati demo

```powershell
node src/demo.js
```

Bagian yang acak atau bergantung waktu (ciphertext, salt, hash, `iat`, `exp`) akan berbeda di komputer Anda. Contoh keluaran mulai dari bagian password:

```text
--- Password hashing ---
$argon2id$m=19456,t=2,p=1$ts7fiHMNzzWRV1StOIhf7A$dU1FJd5uw8nTlbD7mS8t81iLOeVeYFJxMQyqPqWBRFA
$argon2id$m=19456,t=2,p=1$VU19s6tGOrbfTi37z4qHwQ$HijrzLUnBSerO-nsMmQhRP-9C-lbqz6TCIb2eB_yEAU
password benar: true
password salah: false

--- HMAC ---
asli          : true
diubah        : false

--- JWT ---
payload       : {"sub":"user-17","role":"customer","iss":"https://auth.example.com","aud":"toko-api","iat":1796724528,"exp":1796725428}
sub terverifikasi: user-17
token diubah  : signature tidak valid

--- SQL injection (database di memory) ---
gabung string : 3 baris
parameter     : 0 baris
```

Perhatikan tiga hal: dua hash dari password yang sama berbeda (efek salt), payload JWT terbaca tanpa secret, dan mengubah `role` menjadi `admin` membuat signature tidak cocok.

### Langkah 3 · Memeriksa koneksi TLS

Script ini membuka koneksi ke sebuah host di port 443 dan menampilkan hasil handshake. Perlu koneksi internet.

```powershell
node src/tls-info.js example.com
```

Contoh hasil saat modul ini ditulis (penerbit dan tanggal sertifikat berubah dari waktu ke waktu):

```text
protocol  : TLSv1.3
cipher    : TLS_AES_256_GCM_SHA384
subject   : example.com
issuer    : SSL Corporation
berlaku   : Nov 24 23:48:34 2026 GMT - Feb 22 23:53:08 2027 GMT
```

Sekarang coba host publik yang sengaja disediakan dengan sertifikat kedaluwarsa untuk pengujian:

```powershell
node src/tls-info.js expired.badssl.com
```

```text
koneksi gagal: CERT_HAS_EXPIRED
```

Node.js menolak koneksi itu secara default, dan itulah perilaku yang Anda inginkan. Host uji ini milik pihak ketiga dan kadang tidak stabil: bila yang muncul `timeout` atau `ECONNRESET`, jalankan ulang perintahnya. Bila jaringan kantor memakai proxy yang memeriksa TLS, Anda mungkin melihat penerbit yang berbeda atau error sertifikat lain.

### Langkah 4 · Memberi secret dari luar kode

Aplikasi sebaiknya menolak berjalan bila secret kosong atau masih placeholder:

```javascript
// File: kode/src/config.js
// Gagal saat start lebih baik daripada berjalan dengan secret kosong atau bawaan.
export function requireSecret(env, name) {
  const value = env[name];
  if (!value || value === PLACEHOLDER || Buffer.byteLength(value) < 32) {
    throw new Error(`Environment variable ${name} wajib diisi secret acak minimal 32 byte`);
  }
  return value;
}
```

Salin file contoh, lalu jalankan:

```powershell
Copy-Item .env.example .env
node --env-file=.env src/check-config.js
```

```text
Environment variable JWT_SECRET wajib diisi secret acak minimal 32 byte
```

Flag `--env-file` membuat Node.js memuat file itu ke `process.env`. Bila variabel dengan nama sama sudah ada di environment, nilai dari environment yang menang. Sekarang buat nilai acak dan isikan ke file:

```powershell
$secret = node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
(Get-Content .env) -replace 'ganti-dengan-secret-anda', $secret | Set-Content .env
node --env-file=.env src/check-config.js
```

```text
JWT_SECRET terbaca (43 byte)
```

Program hanya mencetak panjangnya, bukan nilainya. File `.env` sudah tercantum di `.gitignore`.

## Konvensi & best practice production

**Jangan membuat kriptografi sendiri.** Algoritma, protokol, dan format token buatan sendiri mudah sekali punya celah yang tidak terlihat oleh pembuatnya. Pakai fitur framework atau library yang terawat, misalnya ASP.NET Core Identity di .NET atau Spring Security di Java. File `jwt.js` dan `session.js` di modul ini ada agar Anda tahu apa yang dikerjakan library, bukan untuk disalin.

> [!IMPORTANT]
> **Di production:** simpan secret di secret manager atau mekanisme setara milik platform Anda, batasi siapa yang bisa membacanya, dan siapkan prosedur rotation sebelum dibutuhkan. Bila sebuah secret bocor, **cabut dan ganti** lebih dulu; menghapusnya di commit berikutnya tidak membuatnya aman kembali.

Kebiasaan lain yang lazim di tim profesional:

- **Authorization di server, di setiap endpoint.** Menyembunyikan tombol di UI hanya soal tampilan. Siapa pun bisa mengirim request langsung.
- **Validasi input di server** dengan aturan positif (apa yang boleh), sebagai pelengkap query berparameter, bukan penggantinya.
- **Log event keamanan** (login gagal, akses ditolak, perubahan role) dengan waktu dan pelaku, tanpa password, token, atau data pribadi yang tidak perlu. Log yang tidak pernah dilihat tidak melindungi siapa pun, jadi pasang alert.
- **Pesan error ke pengguna dibuat umum**, detailnya dicatat di server.
- **Dependency diperiksa**: versi di-pin, lockfile di-commit, serta pemindai celah dan pemindai secret dijalankan di pipeline.
- **Data diminimalkan.** Data yang tidak dikumpulkan tidak bisa bocor. Untuk data pribadi seperti NIK, pelajari kewajiban yang berlaku, termasuk UU Pelindungan Data Pribadi, bersama pihak yang berwenang di organisasi Anda.

## Kesalahan umum (anti-pattern)

Contoh salah nomor 1 sampai 4 ada di `kode/src/anti-patterns.js`, dan test-nya membuktikan akibatnya. Nama function yang salah berawalan `bad` supaya mudah dikenali. Nomor 5 sengaja tidak disertai kode yang bisa dijalankan.

### 1. Menyimpan password dengan hash cepat tanpa salt

```javascript
// File: kode/src/anti-patterns.js
export function badPasswordHash(password) {
  return createHash('sha256').update(password).digest('hex');
}
```

Akibatnya: pengguna dengan password sama punya hash sama, dan tebakan terhadap database yang bocor bisa dilakukan sangat cepat. Perbaikannya adalah `hashPassword` (Argon2id atau scrypt, dengan salt per password).

> [!WARNING]
> **Jebakan:** "password sudah di-encrypt" atau "sudah di-base64" bukan perlindungan password yang memadai. Base64 bisa dibalik siapa saja, dan encryption bisa dibalik oleh siapa pun yang mendapat key.

### 2. Mempercayai isi token tanpa verifikasi

```javascript
// File: kode/src/anti-patterns.js
export function badReadUser(token) {
  // Payload dipercaya tanpa memeriksa signature.
  return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
}
```

Akibatnya: siapa pun bisa menulis sendiri payload dengan `role: "admin"`. Perbaikannya adalah `verifyJwt` (atau library setara): signature, algoritma, `exp`, `iss`, dan `aud` diperiksa sebelum satu claim pun dipakai. Di banyak library JWT, function bernama `decode` tidak memverifikasi apa pun, jadi baca dokumentasinya.

### 3. Menganggap "sudah login" sama dengan "berhak"

```javascript
// File: kode/src/anti-patterns.js
export function badGetInvoice(invoices, user, invoiceId) {
  if (!user) return { status: 401 };
  // Sudah login dianggap berhak atas invoice mana pun.
  return { status: 200, body: invoices.get(invoiceId) };
}
```

Akibatnya: pengguna mana pun bisa membaca invoice mana pun dengan mengganti ID. Celah ini sering disebut **IDOR** (Insecure Direct Object Reference). Perbaikannya adalah memeriksa hak atas object tersebut dengan aturan seperti `canViewInvoice`. ID acak seperti UUID mempersulit tebakan tetapi **bukan** pengganti authorization. Anda akan memperbaikinya di Latihan 2.

### 4. Fail open saat terjadi error

```javascript
// File: kode/src/anti-patterns.js
export async function badIsAllowed(checkPermission, user) {
  try {
    return await checkPermission(user);
  } catch {
    return true; // fail open: saat pemeriksaan rusak, semua orang lolos
  }
}
```

Akibatnya: begitu pemeriksa izin rusak, semua orang diizinkan. Versi yang benar **fail closed**: bila tidak bisa memastikan boleh, tolak.

```javascript
// File: kode/src/anti-patterns.js
export async function isAllowed(checkPermission, user) {
  try {
    return (await checkPermission(user)) === true;
  } catch (error) {
    console.error('pemeriksaan izin gagal:', error.message);
    return false; // fail closed
  }
}
```

### 5. Mematikan verifikasi sertifikat agar error hilang

Saat menghadapi error sertifikat, godaannya adalah menambahkan opsi `rejectUnauthorized: false` atau mengatur environment variable `NODE_TLS_REJECT_UNAUTHORIZED=0`. Identitas server tidak lagi dibuktikan, sehingga pihak di tengah jalan bisa menyamar (lihat contohnya di [F04](../F04-cara-kerja-internet-dan-web/README.md)). Perbaiki sumbernya: perbarui sertifikat, atau percayai CA internal secara eksplisit (di Node.js lewat `NODE_EXTRA_CA_CERTS`).

## Di dunia nyata

Prinsip yang sama muncul dengan bentuk berbeda di ketiga konteks yang akan Anda pelajari:

- **Sistem internal korporasi (track ASP.NET Core).** Login sering terpusat lewat SSO (single sign-on), dan kerumitannya ada di authorization: staf gudang boleh membuat permintaan pembelian, atasannya menyetujui, dan orang yang sama tidak boleh melakukan keduanya. Pemisahan tugas ini adalah least privilege dalam bentuk aturan bisnis.
- **Perbankan (track Spring Boot).** Integritas dan jejak audit mendapat perhatian besar. Request antarlembaga lazim ditandatangani, sebagian integrasi memakai mTLS (kedua pihak menunjukkan sertifikat), dan key sering dikelola dengan perangkat khusus.
- **SaaS multi-tenant (track NestJS).** Risiko khasnya adalah data satu pelanggan terlihat oleh pelanggan lain. Karena itu pemeriksaan `tenantId` seperti di `canViewInvoice` harus ada di setiap jalur akses data, termasuk pencarian, ekspor, dan background job.

Di tim, keamanan bukan tahap terakhir sebelum rilis. Ia muncul saat desain ("bagaimana fitur ini bisa disalahgunakan?"), saat code review ("di mana authorization-nya?"), di pipeline, dan saat insiden.

## Latihan

Latihan ini menuntut Anda menulis JavaScript, yang tidak diajarkan penuh di Fondasi. Bila belum pernah menulis program, baca solusinya, jalankan test-nya (`node --test` dari folder solusi), lalu ubah satu baris dan amati test mana yang gagal. Klasifikasi di Latihan 1 tetap bisa dikerjakan tanpa kode. Tulis sendiri setelah mempelajari dasar bahasa di salah satu track.

Buat folder latihan sendiri di dalam folder modul ini, misalnya `latihan-saya/latihan-1/` berisi `package.json` dengan `"type": "module"`, folder `src/`, dan folder `test/`. Dengan susunan itu, Anda bisa mengimpor kode contoh lewat `../../../kode/src/...`. Tulis test dengan meniru pola file di `kode/test/`, beri nama berakhiran `.test.js`, jalankan `node --test` dari folder latihannya, lalu bandingkan dengan `solusi/`.

1. **[Dasar] Membaca isi JWT dan mengklasifikasi transformasi.** Tulis function `inspectJwt(token)` yang mengembalikan header dan payload tanpa secret, dengan penanda bahwa hasilnya belum diverifikasi. Lalu tentukan encoding, hashing, atau encryption untuk: header `Authorization: Basic ...` (skema login HTTP yang menulis `username:password` dalam base64), password di database, nomor rekening yang harus ditampilkan lagi, checksum file unduhan (nilai untuk memeriksa file tidak rusak atau berubah), dan gambar kecil di dalam JSON.
   - *Kriteria selesai:* test Anda membuktikan email di payload terbaca tanpa secret, string yang bukan tiga bagian ditolak, dan setiap jawaban klasifikasi punya alasan satu kalimat. Solusi: [`solusi/latihan-1`](./solusi/latihan-1/README.md).
2. **[Dasar] Menutup celah akses invoice.** Mulai dari `badGetInvoice`. Tulis `getInvoice(invoices, user, invoiceId)` yang menjawab 401 untuk anonim, 200 untuk yang berhak, dan 404 untuk selainnya. `invoices` adalah `Map` (kumpulan pasangan ID dan data; `invoices.get(id)` mengambil satu).
   - *Kriteria selesai:* pengguna yang tidak berhak mendapat respons yang persis sama untuk invoice milik orang lain dan invoice yang tidak ada. Solusi: [`solusi/latihan-2`](./solusi/latihan-2/README.md).
3. **[Menengah] Rehash saat login.** Database Anda berisi hash scrypt lama. Tulis `needsRehash(stored)` dan `login(user, password)` yang mengganti hash ke Argon2id setelah verifikasi berhasil. Petunjuk: `kode/src/password.js` menyediakan `parseHash`, `verifyPassword`, dan `hashPassword`; `hashPassword(password, 'scrypt')` membuat hash lama untuk test.
   - *Kriteria selesai:* login yang benar mengubah awalan hash menjadi `$argon2id$` dan login berikutnya tetap berhasil; password salah tidak mengubah apa pun. Solusi: [`solusi/latihan-3`](./solusi/latihan-3/README.md).
4. **[Tantangan] Login yang tahan tebak-tebakan.** Buat function login dengan batas percobaan per akun dalam jendela waktu, pesan gagal yang seragam, dan log event. Sumber waktu harus bisa di-inject (diterima sebagai parameter, seperti `now` di `createSessionStore`) agar test tidak perlu menunggu. Petunjuk: selama sebuah request berhenti di `await`, request lain ikut berjalan, jadi pikirkan kapan percobaan dihitung. `Promise.all` menjalankan banyak percobaan sekaligus di test.
   - *Kriteria selesai:* setelah batas tercapai, password benar pun ditolak sampai jendela waktu lewat; sepuluh percobaan paralel tidak melewati batas; log tidak memuat password. Solusi: [`solusi/latihan-4`](./solusi/latihan-4/README.md).

## Ringkasan

- Keamanan menyangkut apa yang tidak boleh terjadi: periksa confidentiality, integrity, dan availability.
- Beri hak seminimal mungkin, dan jangan bergantung pada satu lapisan pertahanan.
- Authentication membuktikan identitas; authorization diperiksa di server untuk setiap aksi dan object, dengan deny by default.
- Encoding bukan pengamanan. Password di-hash dengan Argon2id atau scrypt beserta salt. Data yang harus dibaca lagi di-encrypt dengan authenticated encryption seperti AES-GCM.
- Session mudah dicabut; JWT mudah diverifikasi di banyak tempat, tetapi isinya terbaca dan sulit dicabut sebelum kedaluwarsa.
- TLS melindungi data di perjalanan dan membuktikan nama server, bukan memperbaiki celah aplikasi.
- OWASP Top 10:2025 adalah peta awal risiko, dengan Broken Access Control di urutan pertama.
- Secret berada di luar kode, bisa diganti, dan segera dicabut bila bocor.

## Referensi resmi

- [OWASP Top 10:2025](https://top10.owasp.org/2025) dan [pengantarnya](https://top10.owasp.org/2025/0x00_2025-Introduction/)
- [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)
- [OWASP Authentication Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html)
- [OWASP Authorization Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html)
- [OWASP Session Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)
- [OWASP SQL Injection Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html)
- [OWASP Secrets Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html)
- Node.js 26: [Crypto](https://nodejs.org/docs/latest-v26.x/api/crypto.html), [SQLite](https://nodejs.org/docs/latest-v26.x/api/sqlite.html), [TLS](https://nodejs.org/docs/latest-v26.x/api/tls.html), dan [opsi CLI](https://nodejs.org/docs/latest-v26.x/api/cli.html)
- [RFC 9846 · TLS 1.3](https://www.rfc-editor.org/rfc/rfc9846.html) dan [RFC 8996 · Deprecating TLS 1.0 and TLS 1.1](https://www.rfc-editor.org/rfc/rfc8996.html)
- [RFC 7519 · JSON Web Token](https://www.rfc-editor.org/rfc/rfc7519.html), [RFC 8725 · JWT Best Current Practices](https://www.rfc-editor.org/rfc/rfc8725.html), dan [RFC 7518 · JSON Web Algorithms](https://www.rfc-editor.org/rfc/rfc7518.html)
- [RFC 9106 · Argon2](https://www.rfc-editor.org/rfc/rfc9106.html), [RFC 2104 · HMAC](https://www.rfc-editor.org/rfc/rfc2104.html), dan [RFC 4648 · Base64](https://www.rfc-editor.org/rfc/rfc4648.html)
- [NIST SP 800-38D · GCM](https://csrc.nist.gov/pubs/sp/800/38/d/final)
- [NIST SP 800-12 Rev. 1](https://csrc.nist.gov/pubs/sp/800/12/r1/final) dan glosarium NIST: [least privilege](https://csrc.nist.gov/glossary/term/least_privilege), [defense in depth](https://csrc.nist.gov/glossary/term/defense_in_depth)
- [OWASP Cross Site Scripting Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html) dan [CSRF Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)
- [MDN · Using HTTP cookies](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Cookies)
- [RFC 9110 · HTTP Semantics](https://www.rfc-editor.org/rfc/rfc9110.html) (status 401 dan 403) dan [RFC 6797 · HTTP Strict Transport Security](https://www.rfc-editor.org/rfc/rfc6797.html)
- [UU Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi](https://peraturan.bpk.go.id/Details/229798/uu-no-27-tahun-2022) (JDIH BPK)

---

← [F08 · Docker dasar](../F08-docker-dasar/README.md) · [Fondasi](../README.md) · [Silabus](../../SILABUS.md) · [F10 · Peta arsitektur backend](../F10-peta-arsitektur-backend/README.md) →
