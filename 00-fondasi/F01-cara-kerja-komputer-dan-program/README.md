# F01 · Cara kerja komputer & program

> **Bagian:** 00 · Fondasi bersama · **Level:** Pemula · **Estimasi:** ±3 jam
>
> **Prasyarat:** tidak ada modul sebelumnya. Untuk bagian Praktik, pasang Node.js 26 mengikuti [SETUP.md bagian 6](../../SETUP.md#6-track-nestjs-nodejs-26-dan-pnpm), walaupun Anda tidak berencana mengambil track NestJS. Perintah dan contoh keluaran memakai PowerShell 7 ([SETUP.md bagian 2.2](../../SETUP.md#22-powershell-7)).

Modul ini menjelaskan apa yang terjadi saat sebuah program dijalankan: di mana datanya berada, bagaimana teks dan angka disimpan, bagaimana kode yang Anda tulis sampai ke prosesor, dan siapa yang mengatur semuanya. Dengan bekal ini, pesan error dan keluhan "aplikasinya lambat" bisa Anda baca, bukan Anda tebak.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Menjelaskan peran CPU, RAM, storage, dan sistem operasi saat sebuah program berjalan.
2. Mengonversi angka antara desimal, biner, dan heksadesimal.
3. Menjelaskan perbedaan ASCII, Unicode, dan UTF-8, serta menghitung ukuran byte sebuah teks.
4. Membedakan compiler, interpreter, dan JIT compiler.
5. Menjelaskan apa yang dikerjakan runtime seperti CLR, JVM, dan V8.
6. Membedakan process, thread, stack, dan heap, serta mengamati dampaknya lewat program Node.js.

## Konsep

### Masalah yang diselesaikan

Bayangkan sebuah aplikasi toko kecil. Suatu hari muncul tiga keluhan:

- Nama pelanggan "René" tampil sebagai "RenÃ©" di struk.
- Saat satu orang membuat laporan bulanan, kasir lain tidak bisa menyimpan transaksi.
- Setelah berjalan beberapa hari, aplikasi mati dengan pesan kehabisan memory.

Ketiganya tidak bisa diperbaiki hanya dengan hafal sintaks. Penyebabnya berturut-turut soal encoding teks, thread dan CPU, serta memory. **Framework** adalah kerangka siap pakai untuk membangun aplikasi, misalnya ASP.NET Core, Spring Boot, atau NestJS. Framework apa pun yang Anda pakai nanti, masalah seperti ini tetap ada di bawahnya.

### CPU, RAM, storage, dan sistem operasi

**CPU** (central processing unit) adalah bagian komputer yang menjalankan instruksi. Setiap instruksinya kecil sekali: ambil angka dari memory, jumlahkan, bandingkan, lompat ke instruksi lain. Program yang terlihat rumit adalah miliaran instruksi kecil seperti itu. **Memory** adalah tempat penyimpanan sementara yang dibaca dan ditulis CPU; di modul ini, memory berarti RAM yang dijelaskan sebentar lagi.

CPU modern punya beberapa **core**. Satu core bisa dibayangkan sebagai satu pekerja yang menjalankan satu aliran instruksi pada satu waktu. Sebagian CPU membuat satu core tampil sebagai dua pekerja logis, sehingga jumlah "logical processor" bisa lebih besar daripada jumlah core.

**RAM** (random access memory) adalah meja kerja CPU. Program yang sedang berjalan beserta datanya ditaruh di sini. RAM cepat, tetapi kapasitasnya terbatas dan isinya hilang saat komputer mati.

**Storage** (SSD atau hard disk) adalah lemari arsip. Isinya bertahan tanpa listrik dan kapasitasnya biasanya jauh lebih besar, tetapi aksesnya jauh lebih lambat daripada RAM.

Perbedaan itu menjelaskan banyak keputusan di **backend**, yaitu bagian aplikasi yang berjalan di server dan tidak dilihat langsung oleh pengguna. Backend menerima **request** (permintaan, misalnya "simpan pesanan ini") lalu mengirim **response** (jawaban). Database, program khusus untuk menyimpan data, menulis ke storage agar data pesanan tidak hilang saat listrik padam. Cache menyimpan salinan data yang sering dibaca di RAM agar response lebih cepat.

**Sistem operasi** (OS), misalnya Windows atau Linux, adalah program yang mengelola hardware dan membaginya ke program lain. Tanpa OS, setiap aplikasi harus tahu sendiri cara berbicara dengan SSD dan kartu jaringan, dan satu aplikasi yang bermasalah bisa merusak memory aplikasi lain. OS mengatur giliran CPU, memberi setiap program ruang memory-nya sendiri, dan menyediakan layanan seperti membuka file atau koneksi jaringan.

```mermaid
flowchart TD
    A[Aplikasi Anda] -->|minta layanan| OS[Sistem operasi]
    OS -->|giliran instruksi| CPU
    OS -->|ruang memory| RAM
    OS -->|baca dan tulis file| ST[Storage]
    ST -->|program dimuat| RAM
    RAM <-->|instruksi dan data| CPU
```

Saat Anda menjalankan program, urutannya kira-kira begini: OS membaca file program dari storage, memuatnya ke RAM, lalu menjadwalkan CPU untuk menjalankan instruksinya.

Anda bisa melihat komponen komputer sendiri dari PowerShell. Semua perintah ini hanya membaca informasi.

```powershell
Get-CimInstance Win32_Processor | Select-Object Name, NumberOfCores, NumberOfLogicalProcessors | Format-List
Get-CimInstance Win32_ComputerSystem | ForEach-Object { '{0:N1} GiB RAM' -f ($_.TotalPhysicalMemory / 1GB) }
Get-PSDrive C | ForEach-Object { '{0:N0} GiB terpakai, {1:N0} GiB kosong' -f ($_.Used / 1GB), ($_.Free / 1GB) }
```

Contoh keluaran (milik Anda akan berbeda):

```text
Name                      : 12th Gen Intel(R) Core(TM) i5-12450H
NumberOfCores             : 8
NumberOfLogicalProcessors : 12

31.7 GiB RAM
1,521 GiB terpakai, 386 GiB kosong
```

Pemisah ribuan dan desimal mengikuti pengaturan regional komputer Anda.

### Bit dan byte

Hardware digital bekerja dengan dua keadaan, yang kita tulis sebagai 0 dan 1. Satu angka 0 atau 1 disebut **bit**. Delapan bit disebut satu **byte**, satuan yang dipakai untuk mengukur memory, file, dan data jaringan.

Dengan 1 bit ada 2 kemungkinan, dengan 2 bit ada 4, dan dengan 8 bit ada 256. Jadi satu byte bisa menyimpan angka 0 sampai 255. Untuk angka yang lebih besar, beberapa byte dipakai bersama. Integer (bilangan bulat) 32-bit memakai 4 byte dan punya sekitar 4,3 miliar kemungkinan nilai.

Untuk ukuran besar ada dua kebiasaan yang sering tertukar:

| Desimal | Jumlah byte | Biner | Jumlah byte |
|---|---|---|---|
| 1 kB | 1.000 | 1 KiB | 1.024 |
| 1 MB | 1.000.000 | 1 MiB | 1.048.576 |
| 1 GB | 1.000.000.000 | 1 GiB | 1.073.741.824 |

Produsen storage biasanya memakai satuan desimal, sedangkan Windows menghitung dengan kelipatan 1.024 tetapi menulis labelnya "GB". Itu sebabnya SSD baru terlihat lebih kecil daripada angka di kemasannya.

### Biner dan heksadesimal

Kita terbiasa dengan **desimal** (basis 10): setiap posisi bernilai sepuluh kali posisi di kanannya. **Biner** (basis 2) bekerja sama, hanya saja setiap posisi bernilai dua kali posisi di kanannya.

Untuk satu byte, nilai posisinya dari kiri adalah 128, 64, 32, 16, 8, 4, 2, 1. Angka biner `11001000` berarti 128 + 64 + 8 = 200.

Sebaliknya, untuk mengubah 200 ke biner, tanyakan mulai dari posisi terbesar. Apakah 128 muat? Ya, sisa 72. Apakah 64 muat? Ya, sisa 8. Apakah 32 dan 16 muat? Tidak. Apakah 8 muat? Ya, sisa 0. Posisi 4, 2, dan 1 terisi 0. Hasilnya `11001000`.

Biner jujur terhadap hardware, tetapi melelahkan dibaca. Karena itu programmer memakai **heksadesimal** (basis 16), dengan digit `0` sampai `9` lalu `A` sampai `F` untuk nilai 10 sampai 15. Satu digit heksadesimal mewakili tepat 4 bit, sehingga satu byte selalu menjadi 2 digit. Untuk mengubahnya, potong byte menjadi dua kelompok 4 bit dengan nilai posisi 8, 4, 2, 1. Kelompok `1100` bernilai 8 + 4 = 12, yaitu `C`. Kelompok `1000` bernilai 8. Jadi 200 ditulis `C8`.

Anda akan bertemu heksadesimal di kode warna CSS, commit hash Git, UUID, isi file biner, dan alamat memory. Di kode, awalan `0b` menandai biner dan `0x` menandai heksadesimal.

Contoh kode di modul ini memakai JavaScript. Untuk membacanya, cukup tahu empat hal: `//` mengawali komentar yang tidak dijalankan, `console.log(...)` menampilkan teks di terminal, `const` atau `let` membuat variabel (nama untuk sebuah nilai), dan `===` memeriksa apakah dua nilai sama. Baris `// ...` menandai bagian yang tidak ditampilkan.

```javascript
// File: kode/src/demo-angka.mjs
// ...
console.log('0b11001000 === 200 :', 0b11001000 === 200);
console.log('0xC8 === 200       :', 0xc8 === 200);

// Satu byte hanya muat 0-255. Uint8Array membuang bit di luar 8 bit.
const satuByte = new Uint8Array([255]);
satuByte[0] += 1;
console.log('255 + 1 dalam 1 byte =', satuByte[0]);

// Pecahan desimal tidak selalu bisa disimpan persis dalam biner.
console.log('0.1 + 0.2 =', 0.1 + 0.2);
// ...
```

Perhatikan dua hal. Pertama, tempat penyimpanan punya batas: 255 + 1 di dalam satu byte kembali menjadi 0. Kejadian ini disebut **overflow**, dan perilakunya berbeda-beda antar bahasa dan tipe data. **Tipe data** adalah jenis sebuah nilai, yang menentukan isi yang diperbolehkan dan operasi yang bisa dilakukan, misalnya bilangan bulat atau teks.

Kedua, `0.1 + 0.2` menghasilkan `0.30000000000000004`. Pecahan 0,1 tidak bisa ditulis persis dalam biner, sama seperti 1/3 tidak bisa ditulis persis dalam desimal. Cara menyimpan pecahan dalam biner seperti ini disebut **floating-point**. Cepat dan cocok untuk pengukuran, tetapi hasilnya berupa pendekatan. Karena itu **uang tidak boleh disimpan sebagai floating-point**. Pakai tipe desimal, atau simpan dalam satuan terkecil sebagai bilangan bulat.

### Encoding teks: ASCII, Unicode, dan UTF-8

Komputer hanya menyimpan angka. Agar bisa menyimpan huruf, kita butuh kesepakatan: angka berapa berarti huruf apa, dan bagaimana angka itu disusun menjadi byte. Kesepakatan ini disebut **encoding**.

**ASCII** adalah kesepakatan lama yang memakai 7 bit, sehingga hanya ada 128 karakter: huruf Inggris, angka, tanda baca, dan karakter kontrol seperti baris baru. Huruf `A` bernilai 65 (`41` heksadesimal). Huruf `é`, aksara Jawa, dan emoji tidak ada di sana.

**Unicode** menyelesaikan masalah itu dengan memberi nomor unik untuk karakter dari berbagai sistem tulisan. Nomor itu disebut **code point** dan ditulis seperti `U+00E9` untuk `é`.

Unicode memberi nomor. Cara menyimpan nomor itu sebagai byte ditentukan oleh encoding, dan yang paling umum di web adalah **UTF-8**. UTF-8 memakai panjang yang berubah-ubah, 1 sampai 4 byte per code point:

| Rentang code point | Jumlah byte | Pola bit |
|---|---|---|
| U+0000 sampai U+007F | 1 | `0xxxxxxx` |
| U+0080 sampai U+07FF | 2 | `110xxxxx 10xxxxxx` |
| U+0800 sampai U+FFFF | 3 | `1110xxxx 10xxxxxx 10xxxxxx` |
| U+10000 sampai U+10FFFF | 4 | `11110xxx 10xxxxxx 10xxxxxx 10xxxxxx` |

Posisi `x` diisi bit dari code point. Awalan di byte pertama memberi tahu berapa byte yang membentuk satu karakter. Rancangan ini punya keuntungan besar: teks ASCII murni sudah merupakan UTF-8 yang sah, byte demi byte.

Contoh untuk `é`, code point `U+00E9`. Nilainya 233, di atas 127, jadi butuh 2 byte dengan 11 posisi `x`. Dalam biner, 233 adalah `11101001` (8 bit). Tambahkan nol di depan sampai 11 bit, lalu pisahkan menjadi 5 dan 6 bit sesuai jumlah `x` di tiap byte: `00011 101001`. Masukkan ke pola `110xxxxx 10xxxxxx` menjadi `11000011 10101001`, yaitu `C3 A9`.

Program berikut menampilkan code point dan byte untuk empat karakter dari empat rentang berbeda:

```javascript
// File: kode/src/demo-teks.mjs
// ...
for (const { karakter, codePoint, byte } of rincianUtf8('Aé€😀')) {
  console.log(`${karakter}  ${codePoint.padEnd(7)}  ${byte}`);
}
// ...
```

Keluarannya:

```text
A  U+0041   41
é  U+00E9   C3 A9
€  U+20AC   E2 82 AC
😀  U+1F600  F0 9F 98 80
```

Akibat praktisnya: **jumlah karakter tidak sama dengan jumlah byte**. Di JavaScript ada satu lapisan lagi. **String** adalah tipe data untuk teks, dan `length` adalah property (informasi yang menempel pada sebuah nilai) yang melaporkan panjangnya. Property `length` pada string tidak menghitung byte maupun code point, melainkan unit 16-bit dari encoding UTF-16. Emoji di contoh butuh dua unit.

```text
"Budi": length=4, byte UTF-8=4
"René": length=4, byte UTF-8=5
"Siti 😀": length=7, byte UTF-8=9
```

String di Java dan C# juga berbasis unit UTF-16, jadi kejutan yang sama menunggu di ketiga track.

Sekarang keluhan "RenÃ©" bisa dijelaskan. Huruf `é` disimpan sebagai dua byte, `C3 A9`. Program penerima mengira teks itu memakai encoding lama bernama Latin-1, yang menganggap satu byte adalah satu karakter. `C3` dibaca `Ã` dan `A9` dibaca `©`:

```text
dibaca sebagai utf8  : René
dibaca sebagai latin1: RenÃ©
```

Byte-nya tidak rusak. Yang salah adalah cara membacanya. Teks kacau seperti ini sering disebut **mojibake**.

### Dari source code ke machine code

**Source code** adalah teks yang Anda tulis. CPU tidak mengerti teks itu. CPU hanya menjalankan **machine code**, yaitu instruksi dalam bentuk angka yang khusus untuk arsitektur prosesor tertentu, misalnya x64 atau Arm64. Harus ada penerjemah di antaranya, dan ada tiga pendekatan dasar.

**Compiler** menerjemahkan program ke bentuk lain lebih dulu, sebelum dijalankan, dan hasilnya disimpan sebagai file. C, C++, Go, dan Rust umumnya dikompilasi langsung ke machine code. Programnya cepat sejak awal dan banyak kesalahan ketahuan sebelum jalan. Kekurangannya, hasil kompilasi terikat ke OS dan arsitektur tertentu, dan Anda harus menunggu proses **build** (mengubah source code menjadi hasil yang siap dijalankan).

**Interpreter** membaca program dan langsung mengerjakannya, tanpa menghasilkan file machine code lebih dulu. Perubahan bisa segera dicoba, dan program yang sama bisa jalan di mana pun interpreter tersedia. Kekurangannya, pekerjaan menafsirkan terulang terus selama program berjalan.

**JIT compiler** (just-in-time compiler) mengambil jalan tengah. Ia menerjemahkan ke machine code **saat program berjalan**, untuk bagian yang memang dipakai. Banyak JIT juga mengamati bagian mana yang paling sering dijalankan (disebut hot spot), lalu mengompilasinya ulang dengan optimasi lebih agresif. Biayanya adalah waktu pemanasan di awal dan memory tambahan.

Banyak platform modern memakai dua tahap. Source code diterjemahkan dulu menjadi **bytecode** atau intermediate language: instruksi untuk "mesin khayalan" yang tidak terikat ke prosesor tertentu. Saat program berjalan, bytecode itu ditafsirkan atau di-JIT menjadi machine code. Di .NET, bentuk antara ini bernama CIL (common intermediate language).

```mermaid
flowchart LR
    S1[C#] -->|compiler| IL[CIL]
    S2[Java] -->|compiler| BC[JVM bytecode]
    S3[TypeScript] -->|buang atau ubah tipe| JS[JavaScript]
    IL -->|JIT| M[Machine code]
    BC -->|interpreter lalu JIT| M
    JS -->|V8| V[V8 bytecode]
    V -->|interpreter lalu JIT| M
```

Interpreter sendiri tidak menghasilkan machine code untuk program Anda. Ia program yang mengerjakan perintah bytecode satu per satu, lalu bagian yang panas di-JIT.

"Compiled" dan "interpreted" juga bukan sifat mutlak sebuah bahasa, melainkan sifat cara menjalankannya. C#, misalnya, punya opsi Native AOT (ahead-of-time) yang menghasilkan machine code saat publish (langkah menyiapkan hasil build untuk dipasang di server), sehingga tidak butuh JIT saat berjalan. Imbalannya, beberapa fitur dinamis tidak tersedia.

TypeScript punya posisi khusus. TypeScript adalah JavaScript yang ditambah keterangan tipe, misalnya `jumlah: number` untuk menyatakan bahwa `jumlah` harus berupa angka. Keterangan itu disebut anotasi tipe. V8, mesin yang menjalankan JavaScript (dijelaskan di subbagian berikut), tidak mengerti anotasi tipe TypeScript, jadi tipe harus dibuang atau diterjemahkan menjadi JavaScript dulu. Node.js bisa menjalankan file `.ts` langsung dengan membuang anotasi tipe, tetapi **tanpa memeriksa kebenaran tipenya** dan hanya untuk sintaks yang bisa dibuang begitu saja. Pemeriksaan tipe tetap tugas compiler TypeScript.

### Runtime: CLR, JVM, dan V8

Program yang sedang berjalan butuh lebih dari penerjemah. Ia butuh pengelola memory, penanganan error, cara membuat thread, dan library dasar untuk file serta jaringan. Paket pendukung itu disebut **runtime**. Kata "runtime" juga dipakai untuk "saat program berjalan", seperti pada "runtime error". Bedakan dari konteks kalimatnya.

| Track | Bahasa | Runtime dan mesinnya | Yang diterima mesin |
|---|---|---|---|
| ASP.NET Core | C# | .NET, mesinnya CLR (Common Language Runtime) | CIL, hasil compiler C# |
| Spring Boot | Java | Java, mesinnya JVM (Java Virtual Machine) | Bytecode dalam file `.class` |
| NestJS | TypeScript | Node.js, mesinnya V8 | JavaScript, hasil dari TypeScript |

Node.js dan V8 bukan hal yang sama. **V8** adalah mesin JavaScript yang juga dipakai browser Chrome. Node.js menjalankan V8 di luar browser dan menambahkan **API** (application programming interface, kumpulan perintah yang disediakan untuk dipakai program lain) untuk file, jaringan, thread, dan lainnya.

Kenapa ketiga track memakai runtime semacam ini?

1. **Portabilitas.** Hasil build bisa dibawa dari laptop Windows ke server Linux, selama runtime tersedia di sana dan kode Anda tidak bergantung pada fitur khusus satu OS.
2. **Memory dikelola otomatis.** **Garbage collector** (GC) mencari object yang sudah tidak bisa dijangkau program, lalu membebaskan memory-nya. Anda tidak perlu membebaskannya secara manual, sehingga satu kelompok bug berbahaya berkurang.
3. **Performa yang memadai untuk backend.** JIT bisa mengoptimalkan berdasarkan perilaku program yang sebenarnya.
4. **Alat diagnosis.** Runtime tahu isi memory dan thread, sehingga bisa dipakai untuk profiling, yaitu mengukur bagian mana dari program yang paling banyak memakai waktu atau memory.

Harganya: runtime harus ikut dipasang atau dibawa, butuh memory sendiri, dan waktu start bisa lebih lama daripada program native kecil (program yang sudah berupa machine code sejak di-build).

Anda bisa mengintip bytecode V8. Untuk file berikut:

```javascript
// File: kode/src/demo-bytecode.mjs
function tambah(a, b) {
  return a + b;
}

console.log(tambah(2, 3));
```

jalankan dari folder `kode/`:

```powershell
node --print-bytecode --print-bytecode-filter=tambah src/demo-bytecode.mjs
```

Inti keluarannya, setelah kolom posisi dan alamat memory kita buang:

```text
Ldar a1
Add a0, FBV[0]
Return
```

Bacanya: muat argumen kedua, tambahkan argumen pertama, kembalikan hasil. Ini detail internal V8 yang formatnya bisa berubah antar versi.

Pengaruh JIT juga bisa diukur. Flag `--jitless` membuat V8 hanya memakai interpreter:

```powershell
node src/demo-jit.mjs
node --jitless src/demo-jit.mjs
```

Di komputer penulis:

```text
216816 bilangan prima dalam 464 ms
216816 bilangan prima dalam 5179 ms
```

Hasil hitungnya sama, waktunya berbeda sekitar sepuluh kali. Angka itu hanya berlaku untuk loop hitungan seperti ini. Aplikasi web yang sebagian besar waktunya dipakai menunggu database akan merasakan selisih yang jauh lebih kecil.

### Process, thread, dan memory

**Program** adalah file di storage. **Process** adalah program yang sedang berjalan, lengkap dengan ruang memory-nya sendiri, file yang sedang dibuka, dan nomor identitas (PID). Menjalankan program yang sama dua kali menghasilkan dua process. Memory keduanya terpisah, sehingga crash di satu process tidak otomatis merusak yang lain.

Anda bisa melihat process PowerShell Anda sendiri:

```powershell
Get-Process -Id $PID | Select-Object Id, ProcessName, @{n='Threads';e={$_.Threads.Count}}, @{n='MemoryMB';e={[math]::Round($_.WorkingSet64/1MB)}} | Format-Table -AutoSize
```

Contoh keluaran:

```text
  Id ProcessName Threads MemoryMB
  -- ----------- ------- --------
8396 pwsh             24    94.00
```

**Thread** adalah aliran eksekusi di dalam process. Setiap process punya minimal satu thread. Semua thread dalam satu process berbagi ruang memory yang sama, tetapi masing-masing punya urutan pemanggilan function sendiri. OS menjadwalkan thread ke core. Kalau thread yang siap jalan lebih banyak daripada logical processor, mereka bergantian sangat cepat.

```mermaid
flowchart TD
    OS[Penjadwal OS] -->|giliran CPU| T1
    OS -->|giliran CPU| T2
    subgraph P[Satu process]
        T1[Thread 1 + stack] --> H[Heap bersama]
        T2[Thread 2 + stack] --> H
    end
```

Diagram itu memperlihatkan dua wilayah memory:

- **Stack** menyimpan catatan pemanggilan **function** (potongan kode bernama yang bisa dijalankan berulang): parameter, variabel lokal, dan ke mana harus kembali. Setiap thread punya stack sendiri. Isinya dibersihkan otomatis saat function selesai. Ukurannya terbatas.
- **Heap** menyimpan **object** (kumpulan data bernama, misalnya rekening yang punya pemilik dan saldo). Heap menampung data yang umurnya bisa lebih panjang daripada satu pemanggilan function. Heap inilah yang diurus garbage collector.

Ini model yang disederhanakan. Runtime boleh menaruh data di tempat lain, tetapi model ini cukup untuk sekarang. Variabel yang berisi object sebenarnya memegang **reference**, semacam penunjuk ke object di heap. Menyalin variabel berarti menyalin penunjuknya, bukan object-nya. Ini berbeda dari **nilai primitif** seperti angka biasa, yang nilainya ikut tersalin.

```javascript
// File: kode/src/demo-memory.mjs
// ...
const rekeningA = { pemilik: 'Siti', saldo: 100_000 };
const rekeningB = rekeningA; // bukan salinan
rekeningB.saldo += 50_000;
console.log('object   :', rekeningA.saldo, rekeningB.saldo);
// ...
```

Keluarannya `object   : 150000 150000`. Saldo "A" ikut berubah karena hanya ada satu object.

Dua cara umum kehabisan memory berasal dari dua wilayah tadi. **Rekursi** adalah function yang memanggil dirinya sendiri. Rekursi tanpa henti menghabiskan stack (**stack overflow**). Object yang terus dikumpulkan dan tidak pernah dilepas, misalnya daftar di memory yang bertambah di setiap request, membuat heap penuh. Itu disebut **memory leak**: GC tidak bisa membantu karena object-nya masih bisa dijangkau.

#### Satu thread JavaScript, banyak pekerjaan

Di Node.js, kode JavaScript Anda secara default berjalan di **satu thread**, yang disebut main thread. Node.js tetap bisa melayani banyak request karena sebagian besar waktu backend biasanya dipakai untuk menunggu: menunggu database, file, atau jaringan. Selama menunggu, thread itu mengerjakan hal lain. Pengatur gilirannya disebut **event loop**.

Masalah muncul saat pekerjaannya bukan menunggu, melainkan menghitung. Pekerjaan yang waktunya habis di CPU disebut **CPU-bound**, sedangkan yang habis untuk menunggu disebut **I/O-bound** (I/O: input/output). Selama main thread menghitung, tidak ada kode JavaScript lain yang bisa dikerjakannya. Itulah keluhan "kasir tidak bisa menyimpan saat laporan dibuat".

ASP.NET Core dan Spring Boot biasanya melayani request dengan banyak thread, sehingga satu perhitungan berat tidak langsung menghentikan semua request. Namun core CPU yang dipakai tetap sama, jadi kalau cukup banyak perhitungan berat berjalan bersamaan, masalahnya tetap muncul.

## Praktik

Kita akan menjalankan demo (program contoh kecil) untuk melihat konsep di atas dengan mata sendiri. Fokus pada perilakunya, bukan setiap baris JavaScript.

### Langkah 1 · Menyiapkan terminal

Buka **Windows Terminal** (PowerShell) dari menu Start. Pindah ke folder `kode` milik modul ini. Ganti path contoh dengan lokasi repository di komputer Anda:

```powershell
cd "C:\belajar\materi\00-fondasi\F01-cara-kerja-komputer-dan-program\kode"
node --version
```

Hasil yang diharapkan adalah versi yang diawali `v26`. Terminal dan `cd` dibahas lebih dalam di [F02](../F02-terminal-dan-lingkungan-kerja/README.md).

Tidak ada package yang perlu dipasang, karena demo ini hanya memakai bawaan Node.js.

### Langkah 2 · Angka dan teks

```powershell
node src/demo-angka.mjs
```

Bagian awal keluarannya:

```text
desimal  biner     heks
      0  00000000  00
      1  00000001  01
     10  00001010  0A
     65  01000001  41
    200  11001000  C8
    255  11111111  FF
```

PowerShell juga bisa mengonversi, berguna untuk pengecekan cepat:

```powershell
[Convert]::ToString(200, 2)
'{0:X2}' -f 200
[Convert]::ToInt32('C8', 16)
```

```text
11001000
C8
200
```

Lalu lihat byte sebuah teks:

```powershell
node src/demo-teks.mjs
'René' | Format-Hex
```

Di PowerShell 7, baris byte dari `Format-Hex` berisi `52 65 6E C3 A9`: lima byte untuk empat huruf. Kolom teks di sebelah kanannya menampilkan `RenÃ©` karena kolom itu menerjemahkan byte satu per satu. Di Windows PowerShell 5.1, hasilnya berbeda: `é` menjadi `3F` (tanda tanya) karena teks dianggap ASCII.

### Langkah 3 · Memory

```powershell
node src/demo-memory.mjs
```

Contoh keluaran:

```text
primitif : 100000 150000
object   : 150000 150000
stack    : RangeError: Maximum call stack size exceeded
ukuran buffer      : 50 MiB
tambahan arrayBuffers: 50 MiB
rss sekarang       : 102 MiB
```

Memesan **buffer** (wadah berisi deretan byte) 50 MiB terlihat di baris `arrayBuffers`. Nilai `rss` (resident set size, memory process yang sedang berada di RAM) akan berbeda di komputer Anda.

### Langkah 4 · Main thread dan worker thread

Demo berikut menghitung bilangan prima (bilangan yang hanya habis dibagi 1 dan dirinya sendiri) sambil menjalankan "detak" setiap 100 ms. Detak mewakili pekerjaan lain, misalnya request pengguna lain. **Worker thread** adalah thread tambahan di Node.js untuk menjalankan JavaScript secara paralel (benar-benar bersamaan).

Di potongan berikut ada dua kata baru. Function bertanda `async` boleh memakai `await`, yang berarti "tunggu sampai pekerjaan ini selesai, baru lanjut ke baris berikutnya". `ukur` adalah function di file yang sama yang mencatat lama pekerjaan dan jumlah detaknya.

```javascript
// File: kode/src/demo-thread.mjs
// ...
// Salah: ada kata async, tetapi hitungannya tetap di main thread.
await ukur('di main thread  ', async () => hitungPrima(BATAS));

await ukur('di worker thread', async () => {
  const pesan = await hitungPrimaDiWorker(BATAS);
  console.log(`worker thread: pid=${pesan.pid}, threadId=${pesan.threadId}`);
  return pesan.jumlah;
});
```

```powershell
node src/demo-thread.mjs
```

Contoh keluaran:

```text
main thread: pid=9740, threadId=0
di main thread  : 348513 bilangan prima, 1007 ms, detak=0
worker thread: pid=9740, threadId=1
di worker thread: 348513 bilangan prima, 989 ms, detak=9
```

Baca hasilnya:

- `pid` sama, `threadId` berbeda: satu process, dua thread.
- `detak=0` di main thread: selama sekitar satu detik, program tidak bisa merespons apa pun.
- `detak=9` di worker: perhitungan berjalan di thread lain, main thread tetap bisa bekerja.
- Lama perhitungannya kurang lebih sama. Worker tidak membuat satu hitungan lebih cepat, hanya memindahkannya.

Walaupun satu process, worker di Node.js tidak otomatis berbagi variabel JavaScript. Data dikirim lewat pesan, dan isinya secara default disalin. Berbagi memory harus diminta secara eksplisit, misalnya dengan `SharedArrayBuffer`.

Berbeda dari diagram di bagian Konsep, setiap worker punya mesin V8 dan heap JavaScript sendiri. Di C# dan Java, thread berbagi heap yang sama.

### Langkah 5 · Berbagi memory dan race condition

Demo ini menyuruh 4 worker menambah satu counter (angka penghitung) di memory bersama, masing-masing sejuta kali. Setiap worker menjalankan perulangan di bawah. `data[1]` adalah tempat counter itu disimpan. Ada dua cara menambahnya: cara biasa, dan lewat `Atomics.add`, perintah bawaan JavaScript yang melakukan penambahan secara **atomik**, artinya tidak bisa disela di tengah jalan.

```javascript
// File: kode/src/worker-counter.mjs
// ...
for (let i = 0; i < pengulangan; i++) {
  if (pakaiAtomics) {
    Atomics.add(data, 1, 1); // baca-tambah-tulis sebagai satu langkah utuh
  } else {
    data[1] = data[1] + 1; // tiga langkah yang bisa disela thread lain
  }
}
```

```powershell
node src/demo-race.mjs
```

Contoh keluaran:

```text
seharusnya   : 4000000
tanpa Atomics: 2597952
pakai Atomics: 4000000
```

Baris `data[1] = data[1] + 1` terlihat seperti satu operasi, padahal tiga: baca, tambah, tulis. Dua thread bisa membaca nilai 10 bersamaan, lalu sama-sama menulis 11. Satu penambahan hilang. Bug yang hasilnya bergantung pada urutan giliran seperti ini disebut **race condition**. Angka di baris "tanpa Atomics" berubah-ubah setiap kali dijalankan, dan itulah yang membuatnya sulit di-debug.

### Menjalankan dan menguji

**Test** adalah kode yang menjalankan kode lain lalu memeriksa apakah hasilnya sesuai harapan. Folder `kode/test/` berisi test untuk demo di atas.

```powershell
node --test
```

Hasil yang diharapkan (bagian ringkasan):

```text
ℹ tests 8
ℹ pass 8
ℹ fail 0
```

Test runner bawaan Node.js ini mencari file seperti `*.test.mjs` dan menjalankannya.

## Konvensi & best practice production

**Pakai UTF-8 di semua tempat, dan sebutkan secara eksplisit.** File source, response HTTP, database, dan file CSV sebaiknya sama-sama UTF-8. Masalah encoding sering muncul di perbatasan: saat data berpindah antar sistem yang punya asumsi berbeda.

> [!IMPORTANT]
> **Di production:** saat bertukar file dengan sistem lain (misalnya CSV mutasi atau daftar pelanggan), tuliskan encoding-nya di kontrak integrasi dan set encoding secara eksplisit di kode. Jangan mengandalkan default mesin, karena default laptop developer dan server bisa berbeda.

**Ketahui jenis beban Anda sebelum mengoptimalkan.** Aplikasi bisnis umumnya I/O-bound: waktunya habis menunggu database. Menambah CPU atau thread tidak banyak menolong kalau query-nya yang lambat. Ukur dulu.

**Keluarkan pekerjaan CPU-bound dari jalur request.** Di Node.js, gunakan worker thread yang dikumpulkan dalam worker pool (sekumpulan worker yang dipakai ulang), atau pindahkan ke process lain yang mengambil tugas dari queue (antrean pekerjaan).

**Jangan menyimpan data penting hanya di memory process.** Process bisa mati kapan saja karena deploy (pemasangan versi baru aplikasi), crash, atau server restart. Data yang tidak boleh hilang disimpan ke database. Ini juga memungkinkan aplikasi dijalankan dalam beberapa salinan ([F10](../F10-peta-arsitektur-backend/README.md)).

**Hindari memory bersama bila bisa.** Kirim data antar thread lewat pesan. Kalau harus berbagi, lindungi dengan operasi atomik atau lock (kunci yang membuat thread lain menunggu giliran). Test untuk kode seperti ini bisa lulus secara kebetulan.

**Samakan versi runtime.** Pakai major version yang sama di laptop, CI (server yang otomatis mem-build dan menguji kode), dan server production. Perbedaan versi runtime adalah sumber klasik "di komputer saya jalan".

**Perhitungkan pemanasan JIT.** Jangan menyimpulkan performa dari beberapa pemanggilan pertama setelah start.

## Kesalahan umum (anti-pattern)

### 1. Menganggap panjang string sama dengan jumlah byte

```javascript
// File: kode/src/kesalahan.mjs
// Salah: mengira length sama dengan jumlah byte.
export function muatSalah(teks, maksByte) {
  return teks.length <= maksByte;
}
```

Akibatnya: `muatSalah('René', 4)` menjawab `true`, padahal teks itu 5 byte. Di sistem yang membatasi ukuran dalam byte (format file atau protokol tertentu), data ditolak atau terpotong.

```javascript
// File: kode/src/kesalahan.mjs
export function muatBenar(teks, maksByte) {
  return Buffer.byteLength(teks, 'utf8') <= maksByte;
}
```

Cek dulu satuan batasnya. Ada batas yang dihitung per karakter dan ada yang per byte.

### 2. Menerjemahkan byte per potongan

Data dari file besar atau jaringan datang dalam potongan, dan batas potongan tidak peduli pada batas karakter.

```javascript
// File: kode/src/kesalahan.mjs
// Salah: tiap potongan diterjemahkan sendiri-sendiri.
export function gabungSalah(potongan) {
  return potongan.map((bagian) => bagian.toString('utf8')).join('');
}
```

Akibatnya: karakter yang terbelah berubah menjadi karakter pengganti `U+FFFD` (biasanya tampil sebagai tanda tanya di dalam belah ketupat). Bug ini jarang muncul di test dengan data kecil.

```javascript
// File: kode/src/kesalahan.mjs
// Benar: decoder menyimpan byte yang belum lengkap sampai potongan berikutnya.
export function gabungBenar(potongan) {
  const decoder = new StringDecoder('utf8');
  return potongan.map((bagian) => decoder.write(bagian)).join('') + decoder.end();
}
```

> [!WARNING]
> **Jebakan:** di Windows PowerShell 5.1, `Set-Content` ke file baru memakai code page ANSI (encoding lama sesuai pengaturan regional), sedangkan `>` dan `Out-File` memakai UTF-16LE. PowerShell 7 memakai UTF-8 tanpa BOM (byte order mark, penanda di awal file). File berisi `é` yang dibuat `Set-Content` di 5.1 bisa tampil rusak saat dibaca program yang mengharapkan UTF-8. Pakai PowerShell 7, atau tulis `-Encoding` secara eksplisit. Perlu diingat, `-Encoding utf8` di 5.1 menambahkan BOM.

### 3. Mengira assignment menyalin object

```javascript
// File: kode/src/kesalahan.mjs
// Salah: "salinan" ini masih object yang sama.
export function setorSalah(rekening, jumlah) {
  const baru = rekening;
  baru.saldo += jumlah;
  return baru;
}
```

Akibatnya: data milik pemanggil ikut berubah tanpa ia sadari.

```javascript
// File: kode/src/kesalahan.mjs
// Benar untuk object datar: spread membuat object baru.
export function setorBenar(rekening, jumlah) {
  return { ...rekening, saldo: rekening.saldo + jumlah };
}
```

Spread (`...`) hanya menyalin satu lapis. Object di dalam object masih dibagikan.

### 4. Mengira `async` memindahkan perhitungan ke thread lain

Perhitungan berat di dalam penanganan request membuat request lain menunggu. Banyak pemula mencoba memperbaikinya dengan menambahkan `async`:

```javascript
// File: kode/src/demo-thread.mjs
// ...
// Salah: ada kata async, tetapi hitungannya tetap di main thread.
await ukur('di main thread  ', async () => hitungPrima(BATAS));
```

Akibatnya: hasilnya tetap `detak=0`. `async` membantu mengatur penantian, bukan memindahkan hitungan. Solusinya adalah memindahkan pekerjaannya, seperti yang dilakukan `hitungPrimaDiWorker`:

```javascript
// File: kode/src/demo-thread.mjs
// ...
await ukur('di worker thread', async () => {
  const pesan = await hitungPrimaDiWorker(BATAS);
  console.log(`worker thread: pid=${pesan.pid}, threadId=${pesan.threadId}`);
  return pesan.jumlah;
});
```

## Di dunia nyata

- **Server production tidak Anda tatap layarnya.** Aplikasi berjalan di server atau di dalam container (proses terisolasi yang membawa aplikasi beserta kebutuhannya, dibahas di [F08](../F08-docker-dasar/README.md)). Bekal Anda saat ada masalah adalah angka pemakaian CPU, memory, thread, dan log.
- **Memory yang naik terus** dan tidak turun setelah GC adalah tanda khas memory leak. Restart berkala hanya menutupi gejalanya.
- **CPU rendah dengan response lambat** sering berarti thread sedang menunggu sesuatu, bukan kekurangan tenaga hitung.
- **Data lintas sistem** di ERP, perbankan, dan SaaS sering memuat nama yang bukan ASCII. Uji dengan `é` dan emoji sejak awal.
- **Counter dan stok** adalah korban umum race condition. Di aplikasi nyata bentuknya sering terjadi di database: dua request membaca stok yang sama lalu sama-sama menguranginya. Penanganannya memakai transaksi ([F06](../F06-database-relasional-dan-sql/README.md)).

## Latihan

Kerjakan di folder baru milik Anda, jangan di dalam `solusi/`. Buat file dengan nama yang diminta, salin file `*.test.mjs` dari folder solusi ke folder Anda, lalu jalankan `node --test`. Baca solusi setelah mencoba sendiri. Gunakan `export function` agar test bisa meng-import (mengambil dan memakai) function Anda, seperti di folder `kode/`.

Contoh untuk Latihan 1, dijalankan dari folder `kode/` tempat Anda berada sejak Praktik. Ganti `C:\belajar\latihan-f01` bila Anda ingin lokasi lain:

```powershell
$modul = (Resolve-Path ..).Path
New-Item -ItemType Directory -Force C:\belajar\latihan-f01\latihan-1
cd C:\belajar\latihan-f01\latihan-1
Copy-Item "$modul\solusi\latihan-1\konversi.test.mjs" .
notepad konversi.mjs
```

Setelah file disimpan, jalankan `node --test` di terminal yang sama. Untuk menolak input, tulis `throw new RangeError('pesan')`; ganti `RangeError` dengan jenis error yang diminta soal.

Latihan ini menuntut sedikit JavaScript yang tidak diajarkan penuh di sini. Kalau Anda belum pernah menulis program, kerjakan konversi Latihan 1 di kertas, baca solusinya, jalankan test-nya, dan amati akibat mengubah satu baris. Tulis sendiri setelah mempelajari dasar bahasa di salah satu track.

1. **[Dasar]** Hitung di kertas biner dan heksadesimal dari 13, 100, dan 255. Lalu tulis `konversi.mjs` berisi `dariDesimal(nilai, basis)` dan `keDesimal(teks, basis)` tanpa memakai `parseInt` atau `toString(basis)`. Basis yang dipakai 2 dan 16, dan digit `A` sampai `F` ditulis huruf besar. Lempar `RangeError` untuk digit yang tidak sah, teks kosong, dan nilai negatif. Petunjuk: untuk desimal ke basis lain, bagi berulang dengan basisnya dan kumpulkan sisa bagi (`%`), yang menjadi digit dari kanan.
   - *Kriteria selesai:* jawaban kertas cocok dengan keluaran function Anda, dan test dari [solusi/latihan-1](solusi/latihan-1/README.md) lulus.
2. **[Menengah]** Tulis `utf8.mjs` berisi `encodeCodePoint(cp)` yang mengembalikan array byte UTF-8 sesuai tabel di modul ini, tanpa `TextEncoder` atau `Buffer`. Tolak surrogate (`U+D800` sampai `U+DFFF`, angka yang dicadangkan untuk UTF-16) dan nilai di atas `U+10FFFF` dengan `RangeError`. Petunjuk, karena operator bit belum dibahas: `cp >> 6` membuang 6 bit paling kanan, `cp & 0b00111111` mengambil hanya 6 bit paling kanan, dan `0b10000000 | bit` menempelkan awalan `10` ke bit data tersebut.
   - *Kriteria selesai:* test dari [solusi/latihan-2](solusi/latihan-2/README.md) lulus.
3. **[Menengah]** Tulis `potong.mjs` berisi `potongSesuaiByte(teks, maksByte)` yang memotong teks agar muat dalam batas byte tanpa membelah karakter. Petunjuk: `for (const karakter of teks)` mengambil satu code point utuh di setiap putaran, dan `Buffer.byteLength(karakter, 'utf8')` memberi ukuran byte-nya.
   - *Kriteria selesai:* test dari [solusi/latihan-3](solusi/latihan-3/README.md) lulus, termasuk kasus emoji.
4. **[Menengah]** Ekspresi postfix menulis operator setelah angkanya, misalnya `10 3 -` berarti 10 - 3. Tulis `kalkulator.mjs` berisi `interpretasi(sumber, variabel)` yang langsung menghitung hasil, dan `kompilasi(sumber)` yang mengembalikan function `(variabel) => hasil`. Dukung `+`, `-`, `*`, bilangan bulat tak negatif, dan nama variabel (diawali huruf atau `_`). Lempar `SyntaxError` untuk struktur salah, teks kosong, atau token di luar daftar itu dan `ReferenceError` untuk variabel tak dikenal. Parameter `variabel` adalah object berisi nama dan nilai, misalnya `{ harga: 15000 }`. Petunjuk: pecah teks menjadi token (potongan yang dipisahkan spasi), lalu pakai array sebagai tumpukan. Angka ditaruh di atas tumpukan dengan `push`. Operator mengambil dua nilai teratas dengan `pop`, lalu menaruh hasilnya kembali. Tumpukan ini juga lazim disebut stack, tetapi berbeda dari stack memory milik thread.
   - *Kriteria selesai:* test dari [solusi/latihan-4](solusi/latihan-4/README.md) lulus, dan Anda bisa menjelaskan kapan masing-masing versi menemukan kesalahan.
5. **[Tantangan]** Tulis `paralel.mjs` berisi `hitungPrimaParalel(batas, jumlahWorker)` yang membagi pekerjaan ke beberapa worker thread, dan lempar `RangeError` bila `jumlahWorker` kurang dari 1. Ukur waktu untuk 1, 2, 4, dan 8 worker. Petunjuk: pelajari `kode/src/jalankan-di-worker.mjs` dan `kode/src/worker-prima.mjs` sebagai pola. Function Anda perlu `async`, lalu `await Promise.all([...])` menunggu semua worker selesai. Ukur waktu dengan `performance.now()` seperti di `kode/src/demo-jit.mjs`.
   - *Kriteria selesai:* test dari [solusi/latihan-5](solusi/latihan-5/README.md) lulus (hasil sama berapa pun jumlah worker), dan Anda bisa menjelaskan kenapa percepatannya tidak sebanding dengan jumlah worker.

## Ringkasan

- CPU menjalankan instruksi, RAM menampung yang sedang dikerjakan, storage menyimpan secara permanen, dan sistem operasi membagi semuanya.
- Satu byte adalah 8 bit (0 sampai 255). Heksadesimal meringkas satu byte menjadi 2 digit.
- Teks selalu punya encoding. UTF-8 memakai 1 sampai 4 byte per code point, sehingga jumlah karakter tidak sama dengan jumlah byte.
- Compiler menerjemahkan sebelum jalan, interpreter mengerjakan saat jalan, JIT compiler mengompilasi saat jalan.
- CLR, JVM, dan V8 (di dalam Node.js) menjalankan kode Anda dan mengelola memory lewat garbage collector.
- Process punya memory sendiri. Thread dalam satu process berbagi memory itu, dengan stack masing-masing. Di C# dan Java heap-nya dipakai bersama, sedangkan worker thread Node.js punya heap JavaScript sendiri.
- Pekerjaan CPU-bound di main thread Node.js memblokir pekerjaan lain. Memory yang diubah bersama tanpa perlindungan menimbulkan race condition.

## Referensi resmi

- [RFC 3629: UTF-8](https://www.rfc-editor.org/rfc/rfc3629)
- [RFC 20: format ASCII](https://www.rfc-editor.org/rfc/rfc20)
- [MDN: String length](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/String/length)
- [Microsoft Learn: Processes and threads](https://learn.microsoft.com/en-us/windows/win32/procthread/about-processes-and-threads)
- [Microsoft Learn: Managed execution process (.NET)](https://learn.microsoft.com/en-us/dotnet/standard/managed-execution-process)
- [Microsoft Learn: Compilation settings, termasuk tiered compilation](https://learn.microsoft.com/en-us/dotnet/core/runtime-config/compilation)
- [Microsoft Learn: Native AOT](https://learn.microsoft.com/en-us/dotnet/core/deploying/native-aot/)
- [Microsoft Learn: Fundamentals of garbage collection](https://learn.microsoft.com/en-us/dotnet/standard/garbage-collection/fundamentals)
- [Microsoft Learn: about_Character_Encoding (PowerShell)](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.core/about/about_character_encoding)
- [The Java Virtual Machine Specification, Java SE 25: Introduction](https://docs.oracle.com/javase/specs/jvms/se25/html/jvms-1.html)
- [Oracle: Java Virtual Machine technology overview (Java SE 25)](https://docs.oracle.com/en/java/javase/25/vm/java-virtual-machine-technology-overview.html)
- [V8: Ignition](https://v8.dev/docs/ignition)
- [V8: Maglev dan tingkatan compiler](https://v8.dev/blog/maglev)
- [V8: JIT-less mode](https://v8.dev/blog/jitless)
- [Node.js: Introduction](https://nodejs.org/en/learn/getting-started/introduction-to-nodejs)
- [Node.js: Blocking vs non-blocking](https://nodejs.org/en/learn/asynchronous-work/overview-of-blocking-vs-non-blocking)
- [Node.js 26: Worker threads](https://nodejs.org/docs/latest-v26.x/api/worker_threads.html)
- [Node.js 26: String decoder](https://nodejs.org/docs/latest-v26.x/api/string_decoder.html)
- [Node.js: TypeScript (type stripping)](https://nodejs.org/docs/latest-v26.x/api/typescript.html)

---

[Fondasi](../README.md) · [Silabus](../../SILABUS.md) · [F02 · Terminal & lingkungan kerja](../F02-terminal-dan-lingkungan-kerja/README.md) →
