<!-- status:draft -->

# Modul 03 · Control flow

**Track:** Spring Boot (Java) · **Bagian I:** Bahasa dari nol (Java) · **Level:** Pemula · **Estimasi:** ±3 jam

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Menulis percabangan yang bersih memakai `if`/`else` dan operator ternary (`?:`), serta menghindari jebakan kesamaan `String`/`BigDecimal` di dalam ekspresi kondisi.
2. Membedakan **`switch` klasik** yang rentan bug fall-through versus **`switch` expression** modern (`->`, multi-label, dan `yield`) di Java 21+/25 yang dijamin completeness/exhaustiveness oleh compiler.
3. Menggunakan empat bentuk perulangan utama Java (`for` klasik, enhanced `for-each`, `while`, dan `do-while`) sesuai kebutuhan iterasi indeks atau koleksi.
4. Mengendalikan alur loop menggunakan `continue`, `break` biasa, serta **`break` berlabel** untuk keluar seketika dari pencarian bersarang multi-dimensi (seperti matriks batch kliring).
5. Merombak validasi beruntun bertingkat memakai pola **guard clause** (early return) yang standar dipakai pada service perbankan Spring Boot.

---

## Konsep

Setiap kali layanan inti **Bank Rekaan Nusantara** memvalidasi instruksi transfer nasabah, menghitung biaya admin kanal BI-FAST vs RTGS, atau memindai matriks batch kliring harian untuk mencari transaksi duplikat, program mengeksekusi cabang keputusan dan perulangan dalam berbagai tingkatan. Kegagalan mengontrol alur ini bisa langsung menimbulkan kerugian operasional: lupa satu pernyataan `break;` pada `switch` klasik menyebabkan nasabah prioritas tetap terkena biaya admin reguler, sedangkan lupa kondisi pengaman di dalam loop memproses mutasi membuat kuota harian terlewati.

Menguasai control flow Java modern—termasuk `switch` expression bebas fall-through serta **guard clause** yang jernih—merupakan langkah kunci sebelum Anda menstrukturkan logika domain ke dalam class dan method Spring Boot.

### `if`/`else`, keamanan perbandingan kondisi, dan operator ternary (`?:`)

Pernyataan `if` di Java hanya menerima nilai atau ekspresi bertipe murni `boolean`—mencoba menulis `if (saldo)` seperti di C atau JavaScript langsung ditolak `javac`. Tiga hal penting yang wajib diperhatikan saat menuliskan kondisi `if` dan ekspresi logika majemuk di backend Java:

1. **Jangan pernah membandingkan `String` dengan `==`:** Gunakan `"DISETUJUI".equals(statusValid)` (menempatkan string konstan di sebelah kiri mencegah `NullPointerException` bila `statusValid` kebetulan bernilai `null`). Apabila tidak sensitif terhadap huruf besar/kecil (misalnya membandingkan kode mata uang `"IDR"` dari header HTTP), pakai `"IDR".equalsIgnoreCase(kode)`.
2. **Untuk `BigDecimal`, selalu pakai `.compareTo(...)`:** Misalnya `nominal.compareTo(new BigDecimal("10000")) < 0` untuk mengecek nominal di bawah Rp 10.000, karena `.equals()` di `BigDecimal` memeriksa kesamaan skala di belakang koma sehingga `"100.0"` dianggap tidak sama dengan `"100.00"`.
3. **Manfaatkan short-circuit `&&` dan `||` dibanding `&` / `|` bitwise:** Pada ekspresi `if (nomorRekening == null || nomorRekening.trim().length() < 8)`, apabila sisi kiri sudah `true`, JVM melompati pemanggilan `.trim()` di sisi kanan sehingga `NullPointerException` tidak terjadi. Menulis operator tunggal `|` atau `&` memaksa kedua sisi dievaluasi dan menghancurkan fungsi penjagaan null tersebut.

Untuk pemilihan dua nilai bertipe sejenis dalam satu ekspresi, gunakan operator **ternary** (`?:`):
`BigDecimal tarif = nasabahPrioritas ? BigDecimal.ZERO : new BigDecimal("2500.00");`
Operator ini sangat membantu menyederhanakan penentuan nilai langsung di dalam return statement atau argumen format slip, tetapi batasi maksimal satu tingkat (hindari menumpuk ternary di dalam ternary karena menyulitkan pembacaan kode review). Perlu diingat pula bahwa kedua cabang nilai ternary harus memiliki tipe yang kompatibel; jangan mencampur hasil bertipe `String` di sisi kiri dan `BigDecimal` di sisi kanan.

### `switch` klasik vs `switch` expression (`->` dan `yield`) di Java 25

Salah satu peningkatan terbesar sintaks bahasa Java dari era Java 8 menuju Java 21–25 adalah hadirnya **switch expression** dengan sintaks tanda panah (`->`), label jamak terpisah koma, dan blok **`yield`**:

| Aspek pembanding | `switch` statement klasik (`case ...: break;`) | `switch` expression modern (`case ... ->` dan `yield`) |
|---|---|---|
| Perilaku default antarcabang | **Fall-through!** Jika lupa menulis `break;`, eksekusi turun ke `case` di bawahnya | **Tidak ada fall-through.** Hanya tepat satu cabang yang dieksekusi |
| Penggabungan beberapa label | Menumpuk `case 8: case 9: case 10:` ke bawah | Cukup koma dalam satu baris: `case "BI_FAST", "QRIS" ->` |
| Mengembalikan nilai hasil | Harus deklarasi variabel luar lalu di-assign di tiap cabang | Langsung menghasilkan nilai return (`return switch (...) { ... };`) |
| Blok logika lebih dari 1 baris | Langsung tulis pernyataan lalu `break;` | Bungkus dalam `{ ... }` lalu keluarkan hasil cabang memakai `yield nilai;` |
| Pemeriksaan kelengkapan cabang | Compiler tidak mewajibkan `default` pada tipe `int`/`String`/`enum` | Wajib mencakup seluruh kemungkinan nilai (exhaustive) agar dapat dikompilasi |

Perhatikan mengapa **blok `yield`** sangat penting pada `switch` expression: bila suatu cabang butuh melakukan validasi bertahap atau penghitungan beberapa baris sebelum mengembalikan nilai (seperti mengecek apakah nominal RTGS memenuhi minimum Rp 100 juta pada Latihan 4, atau menyiapkan tarif `BigDecimal` pada `AlurTransaksi`), Anda menulis blok `{ ... yield hasil; }`. Kata kunci `yield` hanya mengembalikan nilai untuk ekspresi `switch` tersebut, sedangkan `return` tidak boleh dipakai untuk keluar di tengah cabang ekspresi `switch` karena akan membuat `javac` bingung membedakan pengembalian nilai `switch` vs keluar dari method. Selain itu, pastikan tipe nilai yang dihasilkan oleh setiap cabang seragam atau kompatibel sehingga `javac` dapat menyimpulkan tipe kembalian `switch` secara statis.

Dua keunggulan tambahan `switch` di Java 21–25 yang membuatnya jauh lebih aman untuk aplikasi perbankan produksi adalah **completeness atas `enum`** dan **penanganan `case null` eksplisit**:

1. **Exhaustiveness pada tipe `enum`:** Apabila variabel masukan `switch` bertipe `enum` (misalnya status transaksi atau kanal transfer), compiler `javac` memastikan seluruh anggota `enum` telah ditangani. Bila kelak anggota baru ditambahkan tanpa memperbarui `switch`, build langsung gagal dikompilasi. Untuk tipe terbuka seperti `String` atau `int`, Anda tetap wajib menyediakan cabang `default ->`.
2. **Mencegah `NullPointerException` lewat `case null ->`:** Secara historis, melempar variabel referensi bernilai `null` ke dalam `switch (objek)` seketika memicu `NullPointerException` sebelum satu pun cabang sempat dijalankan. Sejak Java 21 hingga Java 25, Anda bisa menulis `case null -> BigDecimal.ZERO;` secara eksplisit (atau menggabungkannya dengan `case null, default ->`) agar masukan `null` dari payload JSON ditangani tanpa crash mendadak.

> [!WARNING]
> **Jebakan:** pada `switch` klasik memakai tanda titik dua `:`, melupakan satu baris `break;` tidak dianggap error oleh compiler—eksekusi langsung "bocor" masuk mengeksekusi cabang berikutnya (fall-through bug). Kecuali Anda memelihara kode warisan lama, selalu gunakan sintaks panah `->` di Java modern.

### Perulangan: `for` klasik, enhanced `for`, `while`, dan `do-while`

Java menawarkan empat mekanisme loop utama yang masing-masing punya peran berbeda di layanan perbankan:

1. **Enhanced `for` (`for (MutasiHarian m : daftarMutasi)`):** Juga disebut for-each loop. Merupakan pilihan pertama ketika Anda menelusuri isi `List`, `Set`, atau array dari awal hingga akhir tanpa memodifikasi struktur koleksi dan tanpa memerlukan indeks integer `i`. Di balik layar untuk koleksi `Iterable`, `javac` menerjemahkannya menggunakan `Iterator` yang aman. Kode jauh lebih ringkas dan mustahil terkena kesalahan indeks `ArrayIndexOutOfBoundsException`.
2. **`for` klasik (`for (int baris = 0; baris < matriksBatch.length; baris++)`):** Dipakai ketika posisi indeks `baris` dan `kolom` dibutuhkan oleh logika (misalnya melacak koordinat baris-kolom temuan duplikat transaksi pada array 2D, mengiterasi rentang mundur `i--`, atau menjalankan langkah kelipatan `i += 2`).
3. **`while` (`while (kondisi)`):** Mengecek kondisi **sebelum** masuk ke blok perulangan—cocok bila sejak awal kondisi bisa sudah bernilai `false` sehingga badan loop boleh berjalan 0 kali (seperti mengonsumsi antrean sisa batch selama sisa saldo/kuota > 0).
4. **`do-while` (`do { ... } while (kondisi);`):** Menjalankan badan blok terlebih dahulu, baru memeriksa kondisi di bagian bawah. Pola ini memastikan blok dijalankan **minimal satu kali**, misalnya alur percobaan verifikasi PIN hingga maksimum 3 kali (`maksPin = 3`). Sama seperti di C#, selalu batasi loop `while` dan `do-while` dengan penghitung batas iterasi agar tidak pernah macet dalam loop tak terbatas saat kondisi eksternal mengalami gangguan.

Tabel ringkasan perbandingan berikut memudahkan pemilihan loop secara cepat saat merancang service transaksi:

| Kebutuhan skenario di backend | Mekanisme loop | Alasan utama & hal yang dihindari |
|---|---|---|
| Menelusuri daftar mutasi atau tagihan tanpa ubah struktur list | Enhanced `for` | Ringkas, aman batas indeks; jangan memanggil `list.remove()` di dalamnya |
| Mencari indeks posisi pada array atau array 2D kliring | `for` klasik | Akses indeks `baris`/`kolom` langsung tersedia |
| Menarik antrean pekerjaan atau halaman API selama data masih tersisa | `while` | Kondisi dicek di pintu masuk; wajib disertai batas iterasi aman |
| Memvalidasi input ulang atau retry koneksi minimal satu kali | `do-while` | Dijamin berjalan minimal satu kali sebelum evaluasi pengulangan |

### `continue`, `break`, dan `break` berlabel (labeled break)

Pada perulangan satu tingkat, **`continue`** langsung melompat ke iterasi berikutnya (misalnya melewati mutasi `TRX-102` yang berstatus gagal agar tidak masuk total akumulasi), sedangkan **`break`** menghentikan loop tersebut seketika ketika batas harian Rp 3.000.000 tercapai.

Lantas bagaimana jika Anda sedang menelusuri loop di dalam loop (matriks 2 dimensi batch kliring antar-cabang) dan ingin langsung menghentikan **keduanya** begitu target duplikat pertama ditemukan? Memanggil `break;` biasa di loop dalam (`kolom`) hanya menghentikan putaran kolom untuk baris tersebut, lalu loop luar (`baris`) tetap lanjut ke baris berikutnya!

Untuk skenario pencarian matriks bersarang seperti itu, Java menyediakan **`break` berlabel**: Anda menaruh penanda label (misalnya `cariBatch:`) tepat di atas loop luar, lalu memanggil `break cariBatch;` dari dalam loop terdalam sehingga kontrol program langsung melompat keluar dari seluruh struktur perulangan matriks tanpa membuang CPU memindai baris sisa. Perlu dicatat bahwa label pada `break` maupun `continue` harus merujuk tepat ke loop yang melingkupinya, dan bila logika pencarian sudah berdiri sendiri sebagai tugas tunggal, memecahnya ke dalam helper method bertipe `return posisi;` sering menghasilkan kode yang lebih bersih tanpa label lompat panjang.

### Guard clause: membebaskan service method dari piramida `if`

Dalam kode bisnis perbankan yang penuh aturan kepatuhan (cek panjang rekening, cek PIN, cek nominal minimum, cek status blokir), penulisan `if` positif bersarang dengan cepat menghasilkan empat tingkat indentasi yang sulit diverifikasi:

```mermaid
flowchart TD
    IN["validasiTransfer(rekening, nominal, pinValid)"] --> G1{"rekening null / < 8 char?"}
    G1 -- Ya --> R1["return DITOLAK: format rekening"]
    G1 -- Tidak --> G2{"!pinValid?"}
    G2 -- Ya --> R2["return DITOLAK: PIN salah"]
    G2 -- Tidak --> G3{"nominal < 10.000?"}
    G3 -- Ya --> R3["return DITOLAK: nominal minimum"]
    G3 -- Tidak --> OK["return DISETUJUI\n(Jalur utama berada di indentasi paling kiri)"]
```

Dengan menempatkan setiap aturan penolakan sebagai **guard clause** di bagian paling atas method yang langsung me-`return` pesan penolakan (atau melempar domain exception di Spring Boot), logika utama berada bersih di level indentasi dasar. Setiap baris kode menjadi swadokumentasi urutan prioritas penolakan yang dievaluasi lebih dulu.

> [!IMPORTANT]
> **Di production:** selalu urutkan guard clause dari pemeriksaan paling murah dan deterministik (null/panjang string input) menuju pemeriksaan yang lebih mahal atau sensitif (status PIN, saldo minimum), dan pastikan pesan penolakan tetap informatif namun tidak membocorkan informasi sensitif kepada pihak tak berwenang.

> [!NOTE]
> **Yang baru di versi berikutnya:** Pada Java 21 LTS hingga Java 25 LTS, `switch` juga mendukung **Pattern Matching for `switch`** dan **Record Patterns** (termasuk mencocokkan tipe sealed interface/record langsung dan menambahkan guard `when`), yang memadukan kekuatan type safety Java dengan ekspresi cabang yang super ringkas saat nanti kita mempelajari OOP dan Sealed Hierarchy.

---

## Praktik

Pada praktik modul ini, kita menjalankan simulasi validasi transfer, penentuan tarif kanal kliring, pemrosesan antrean mutasi berbatas limit harian, retry PIN dengan `do-while`, serta pemindaian matriks duplikat transaksi dengan `break` berlabel pada **Bank Rekaan Nusantara**.

### Langkah 1 · Menelaah dan mengompilasi `AlurTransaksi.java`

Buka berkas `kode/src/com/example/belajar/controlflow/AlurTransaksi.java` dan pastikan isinya sama persis seperti di bawah ini:

```java
// File: src/com/example/belajar/controlflow/AlurTransaksi.java
// Mendemonstrasikan guard clause, if/else & ternary, switch klasik vs switch expression (-> dan yield),
// for, enhanced for, while, do-while, continue, serta break berlabel pada Bank Rekaan Nusantara.

package com.example.belajar.controlflow;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.Locale;

public class AlurTransaksi {
    private static final Locale LOCALE_ID = Locale.of("id", "ID");

    record MutasiHarian(String kodeTrx, String kanal, BigDecimal nominal, boolean gagal) {}

    // Guard clauses: menyingkirkan kondisi tidak sah seawal mungkin agar tidak terjadi piramida if
    public static String validasiTransfer(String nomorRekening, BigDecimal nominal, boolean pinValid) {
        if (nomorRekening == null || nomorRekening.trim().length() < 8) {
            return "DITOLAK: format rekening tujuan minimal 8 karakter.";
        }
        if (!pinValid) {
            return "DITOLAK: PIN transaksi tidak sesuai.";
        }
        if (nominal == null || nominal.compareTo(new BigDecimal("10000")) < 0) {
            return "DITOLAK: nominal transfer minimal Rp 10.000.";
        }
        return "DISETUJUI";
    }

    // Modern switch expression (-> dan blok yield) di Java 21+ / 25
    public static BigDecimal hitungBiayaKanal(String kanal, boolean nasabahPrioritas) {
        return switch (kanal.trim().toUpperCase(Locale.ROOT)) {
            case "BI_FAST", "QRIS" -> {
                BigDecimal tarif = nasabahPrioritas ? BigDecimal.ZERO : new BigDecimal("2500.00");
                yield tarif.setScale(2, RoundingMode.HALF_UP);
            }
            case "RTGS" -> new BigDecimal("30000.00");
            case "INTERNAL" -> BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
            default -> throw new IllegalArgumentException("Kanal transfer tidak dikenal: " + kanal);
        };
    }

    // Contoh switch klasik berisiko fall-through bila lupa menulis break; (sebaiknya dihindari)
    public static String kategoriJamKlasik(int jamWib) {
        String sesi;
        switch (jamWib) {
            case 8:
            case 9:
            case 10:
            case 11:
                sesi = "SESI_KLIRING_PAGI";
                break; // tanpa break ini, eksekusi jatuh (fall-through) ke cabang berikutnya!
            default:
                sesi = "SESI_REGULER";
                break;
        }
        return sesi;
    }

    public static void main(String[] args) {
        IO.println("=== Simulasi Control Flow Transaksi · Bank Rekaan Nusantara ===");

        // 1. Guard clause + ternary
        String statusValid = validasiTransfer("1002-0088-09", new BigDecimal("2500000"), true);
        String label = statusValid.equals("DISETUJUI") ? "[OK]" : "[ERR]";
        IO.println(label + " Validasi dasar: " + statusValid + " (" + kategoriJamKlasik(10) + ")");

        // 2. switch expression + enhanced for (continue & break)
        BigDecimal biayaBiFast = hitungBiayaKanal("BI_FAST", false);
        System.out.printf(LOCALE_ID, "Biaya BI-FAST reguler: Rp %,.2f%n", biayaBiFast);

        List<MutasiHarian> daftarMutasi = List.of(
                new MutasiHarian("TRX-101", "INTERNAL", new BigDecimal("500000"), false),
                new MutasiHarian("TRX-102", "BI_FAST", new BigDecimal("750000"), true),  // gagal -> continue
                new MutasiHarian("TRX-103", "BI_FAST", new BigDecimal("1200000"), false),
                new MutasiHarian("TRX-104", "RTGS", new BigDecimal("4000000"), false)   // melewati limit 3 juta -> break
        );

        BigDecimal limitHarian = new BigDecimal("3000000");
        BigDecimal akumulasiSukses = BigDecimal.ZERO;

        for (MutasiHarian m : daftarMutasi) {
            if (m.gagal()) {
                IO.println("[SKIP] " + m.kodeTrx() + " berstatus gagal (continue).");
                continue;
            }
            if (akumulasiSukses.add(m.nominal()).compareTo(limitHarian) > 0) {
                IO.println("[STOP] " + m.kodeTrx() + " melewati limit harian Rp 3.000.000 (break).");
                break;
            }
            akumulasiSukses = akumulasiSukses.add(m.nominal());
            System.out.printf(LOCALE_ID, "[CATAT] %s (%s) -> Rp %,.2f%n", m.kodeTrx(), m.kanal(), m.nominal());
        }

        // 3. for klasik & do-while bounded PIN retry
        int percobaanPin = 0;
        final int maksPin = 3;
        boolean pinCocok = false;
        do {
            percobaanPin++;
            if (percobaanPin == 2) {
                pinCocok = true; // berhasil di percobaan ke-2
            }
        } while (!pinCocok && percobaanPin < maksPin);
        IO.println("Verifikasi PIN selesai dalam " + percobaanPin + " percobaan (do-while).");

        // 4. break berlabel untuk keluar dari pencarian matriks 2D antar-cabang
        String[][] matriksBatch = {
                {"CAB-JKT-01", "TRX-001", "TRX-002"},
                {"CAB-SBY-02", "TRX-DUP", "TRX-004"}
        };
        String lokasiTemuan = "TIDAK_DITEMUKAN";
        cariBatch:
        for (int baris = 0; baris < matriksBatch.length; baris++) {
            for (int kolom = 0; kolom < matriksBatch[baris].length; kolom++) {
                if ("TRX-DUP".equals(matriksBatch[baris][kolom])) {
                    lokasiTemuan = "baris=" + baris + ",kolom=" + kolom;
                    break cariBatch; // langsung keluar dari loop luar 'cariBatch'
                }
            }
        }
        IO.println("Pencarian matriks labeled break -> " + lokasiTemuan);
        System.out.printf(LOCALE_ID, "Total akumulasi mutasi tercatat: Rp %,.2f%n", akumulasiSukses);
    }
}
```

### Langkah 2 · Menjalankan dan memverifikasi alur eksekusi

Compile berkas Java ke folder output sementara di `%TEMP%` (agar repository tetap bersih dari file `.class`) lalu jalankan dari folder `kode/`:

```powershell
javac -encoding UTF-8 -d $env:TEMP\java-modul-03 .\src\com\example\belajar\controlflow\AlurTransaksi.java
java -cp $env:TEMP\java-modul-03 com.example.belajar.controlflow.AlurTransaksi
```

Amati seluruh baris keluaran:

```text
=== Simulasi Control Flow Transaksi · Bank Rekaan Nusantara ===
[OK] Validasi dasar: DISETUJUI (SESI_KLIRING_PAGI)
Biaya BI-FAST reguler: Rp 2.500,00
[CATAT] TRX-101 (INTERNAL) -> Rp 500.000,00
[SKIP] TRX-102 berstatus gagal (continue).
[CATAT] TRX-103 (BI_FAST) -> Rp 1.200.000,00
[STOP] TRX-104 melewati limit harian Rp 3.000.000 (break).
Verifikasi PIN selesai dalam 2 percobaan (do-while).
Pencarian matriks labeled break -> baris=1,kolom=1
Total akumulasi mutasi tercatat: Rp 1.700.000,00
```

Perhatikan alur eksekusi keempat langkah yang tampil di terminal:

1. **Guard clause & kategori jam:** `validasiTransfer` menyingkirkan pemeriksaan panjang rekening, status PIN, dan nominal minimum terlebih dahulu, baru mengembalikan `"DISETUJUI"`, sedangkan `kategoriJamKlasik(10)` mengelompokkan empat jam kliring pagi (`8..11`) dalam `switch`.
2. **Switch expression & filter antrean:** `hitungBiayaKanal("BI_FAST", false)` memetakan biaya `Rp 2.500,00` lewat blok `yield` bebas fall-through. Dalam loop enhanced `for`, `TRX-102` berstatus gagal langsung dilewati dengan `continue;`, sedangkan `TRX-104` bernilai 4 juta dihentikan lewat `break;` karena bila ditambahkan ke 1,7 juta akan menembus pagu 3 juta harian.
3. **Loop terbatas & pemindaian 2D:** `do-while` memverifikasi PIN pada percobaan ke-2 (masih di bawah batas 3), dan `break cariBatch;` menghentikan kedua tingkat loop matriks kliring seketika di `baris=1,kolom=1`.

Untuk menguji sekaligus seluruh `kode/` dan keempat latihan di `solusi/` (termasuk verifikasi exit code kesalahan untuk RTGS dan blokir PIN), jalankan skrip uji otomatis dari folder `kode/`:

```powershell
pwsh -NoProfile -File .\uji.ps1
```

---

## Konvensi & best practice production

Pada pengembangan codebase Spring Boot korporasi, patuhi lima konvensi control flow berikut:

- **Gunakan `switch` expression (`->`) sebagai standar baru pengganti `switch` klasik:** Anda terbebas dari bahaya fall-through dan memperoleh validasi compiler atas setiap kasus nilai `enum` atau status domain.
- **Tulis `case` default atau cabang error yang melempar exception eksplisit pada data tak terduga:** Jangan pernah mengembalikan angka `0` diam-diam dari cabang `default:` untuk kanal transfer asing; lempar `IllegalArgumentException` agar error segera terdeteksi.
- **Pakai `Objects.equals` atau `"KONSTAN".equals(variabel)` di dalam kondisi `if`:** Ini menyingkirkan kemungkinan `NullPointerException` ketika variabel bernilai `null`.
- **Pertimbangkan memecah loop bersarang ke method terpisah sebagai pengganti atau pendamping `break` berlabel:** Jika logika matriks hanya mencari keberadaan satu elemen, `return posisi;` di dalam method khusus sering kali lebih mudah dibaca daripada label lompat panjang, sementara `break label:` tetap berguna ketika masih ada pekerjaan lanjutan sesudah loop di method yang sama.
- **Jangan pernah memakai `for-each` sambil memanggil `list.remove(...)` di tengah iterasi:** JVM langsung melempar `ConcurrentModificationException`. Pakai `continue` ke koleksi hasil baru atau method koleksi modern (`removeIf`).

---

## Kesalahan umum (anti-pattern)

### 1. Lupa `break;` pada `switch` statement klasik (fall-through bug)

Memakai sintaks titik dua `:` lama lalu lupa menyertakan `break;` di salah satu case:

```java
// Pseudo-code (salah — cabang PRIORITAS ikut tertimpa REGULER!)
BigDecimal biaya;
switch (tier) {
    case "PRIORITAS":
        biaya = BigDecimal.ZERO;
        // Lupa menulis break;! Eksekusi jatuh turun ke case di bawah!
    case "REGULER":
        biaya = new BigDecimal("6500");
        break;
    default:
        biaya = new BigDecimal("10000");
}
```

Tanpa error maupun peringatan kompilasi default, seluruh nasabah `"PRIORITAS"` akan dikenai biaya admin `"REGULER"`. Perbaikannya mutlak memakai `switch` expression panah `->` di Java modern.

### 2. Menggunakan `==` pada pembandingan `String` di dalam kondisi `if` atau `switch`/guard

Menulis `if (status == "LUNAS")` alih-alih `.equals(...)`:

```java
// Pseudo-code (salah — referensi String input Scanner berbeda dengan literal String Pool!)
String statusDariInput = scanner.nextLine().trim();
if (statusDariInput == "LUNAS") {
    // Berpotensi false meskipun teksnya sama persis "LUNAS"!
}
```

Input yang baru dibuat di heap (hasil pembacaan `Scanner`, parsing JSON, atau substring) hampir selalu memiliki referensi objek berbeda dari literal `"LUNAS"` di String Pool. Perbaikannya adalah `"LUNAS".equals(statusDariInput)`.

### 3. Menggabungkan logika bisnis panjang di dalam nested `if` berlapis tanpa guard clause

Menulis validasi rekening, saldo, serta PIN secara bertumpuk ke kanan dan meletakkan pesan error jauh di blok `else` bagian paling bawah menyembunyikan celah keamanan saat kondisi baru ditambahkan. Selalu balik pengecekan menjadi guard clause (`if (...) return ...;`) di awal method.

---

## Di dunia nyata

Pada pembangunan aplikasi **Bank Rekaan Nusantara** dengan Spring Boot di Bagian II hingga akhir kurikula, seluruh teknik control flow ini diterapkan langsung di berbagai lapisan sistem:

- **Service transaksi & validasi kepatuhan:** Setiap method `@Service` seperti `TransferService.execute(...)` selalu dibuka oleh serangkaian guard clause (cek `null`/panjang rekening, verifikasi status pembekuan rekening, cek limit transfer, dan cek saldo cukup) sebelum mengubah entitas JPA di database transaksi (`@Transactional`). Penolakan cepat di guard paling awal mencegah panggilan sia-sia mengunci baris saldo database via `SELECT ... FOR UPDATE`.
- **Switch expression di kalkulator fee dan status settlement:** Perhitungan biaya kanal pembayaran (`BI_FAST`, `RTGS`, `SKNBI`, `QRIS`) serta pemetaan status `enum` ke kode pesan respons ISO 20022 atau SNAP BI memanfaatkan `switch` expression exhaustive sehingga setiap penambahan status baru langsung terdeteksi oleh compiler Maven saat pipeline CI berjalan. Di Java 21–25, Anda bahkan dapat menambahkan cabang `case null ->` secara eksplisit di dalam `switch` sehingga objek bernilai `null` tidak langsung memicu `NullPointerException`.
- **Pemrosesan batch rekonsiliasi & Spring Batch:** Job rekonsiliasi mutasi harian memanfaatkan loop `for-each` dengan `continue` untuk melewati baris yang sudah berstatus settled, serta loop `while` berbatas maksimum iterasi untuk mengonsumsi data halaman demi halaman (`Pageable` atau cursor keyset) tanpa meledakkan memory heap JVM ketika jutaan baris mutasi diproses.

Pada contoh nyata `MesinValidasiTransfer` di `solusi/latihan-4`, Anda melihat bagaimana keempat konsep di atas berpadu dalam satu alur transaksi: guard clause paling awal memblokir nominal di bawah Rp 10.000 (`exit code 1`) sebelum mengevaluasi tarif, blok `switch` dengan `yield` menegakkan batas minimum khusus kanal RTGS (`>= Rp 100.000.000`, atau `exit code 2`), lalu loop `do-while` berbatas tiga percobaan mengeksekusi verifikasi PIN nasabah dan langsung mengunci transfer bila ketiga percobaan meleset. Memahami urutan evaluasi tersebut mencegah kalkulator biaya maupun pengunci PIN berjalan pada input yang sejak awal sudah tidak sah.

---

## Latihan

Kerjakan keempat latihan di bawah ini lalu uji hasil eksekusi Anda dan bandingkan dengan solusi di folder `solusi/`.

1. **[Dasar]** Buat compact source file Java 25 (`KategoriNasabah.java`) yang membaca saldo dari `args[0]` (default `75000000`), menolak saldo `< 0` via guard `if` (`System.exit(1)`), lalu mengelompokkan tier memakai `switch` expression dengan sintaks panah `->` dan blok `yield` (`PRIORITAS_UTAMA`, `REGULER_PLUS`, `REGULER`, `PEMULA`), dilengkapi operator ternary untuk menentukan kebijakan biaya admin.
   - *Kriteria selesai:* `java .\KategoriNasabah.java 75000000` mencetak `Tier: REGULER_PLUS | Kebijakan: BIAYA_NORMAL`, `120000000` mencetak `PRIORITAS_UTAMA | BEBAS_BIAYA_ADMIN`, dan `-5` mengembalikan exit code `1`.
2. **[Menengah]** Buat kelas `ProsesMutasiHarian` di package `com.example.belajar.controlflow.latihan2` yang menerima opsional argumen batas harian (default `5000000`), memakai enhanced `for` atas daftar `Mutasi`, `continue` untuk setiap item berstatus bukan `"LUNAS"`, serta `break` sebelum total melampaui batas harian.
   - *Kriteria selesai:* saat dijalankan tanpa argumen pada daftar uji berisi `TRX-01` (1,2 jt LUNAS), `TRX-02` (3 jt DIBATALKAN), `TRX-03` (2,5 jt LUNAS), `TRX-04` (2 jt LUNAS), program memproses `2` mutasi dengan total `Rp 3.700.000,00`.
3. **[Menengah]** Buat kelas `CariDuplikatBatch` di package `com.example.belajar.controlflow.latihan3` dengan method statis `temukanKodeDiMatriks(String[][] matriks, String targetKode)` yang menggunakan guard clause dan **`break` berlabel** (`break scanBatch;`) untuk langsung berhenti di kemunculan pertama pada matriks kliring 2D.
   - *Kriteria selesai:* memanggil dengan `TRX-DUP-09` pada matriks 3×3 mengembalikan posisi temuan pertama `batch=1,indeks=1` walaupun kode yang sama masih muncul di baris ke-3.
4. **[Tantangan]** Buat program `MesinValidasiTransfer` di package `com.example.belajar.controlflow.latihan4` yang menggabungkan `Scanner(System.in)` / argumen CLI, guard nominal minimum Rp 10.000 (`exit code 1`), `switch` expression `yield` untuk aturan biaya kanal (`BI_FAST`, `RTGS` wajib `>= 100 jt` atau `exit code 2`, `INTERNAL`), serta loop `do-while` berbatas maksimal 3 percobaan PIN (`exit code 2` jika salah semua).
   - *Kriteria selesai:* argumen `BI_FAST 1500000 "111111,246810"` mencetak `[DISETUJUI] PIN VERIFIED:2` dan `Total=Rp 1.502.500,00`, sedangkan `RTGS 5000000 "246810"` maupun percobaan PIN salah 3 kali keluar dengan exit code `2`.

---

## Ringkasan

- Gunakan kondisi `boolean` murni di `if`/`else`; selalu pakai `.equals()` untuk membandingkan `String` dan `.compareTo()` untuk `BigDecimal`.
- Pilih `switch` expression modern (`->` dan `yield`) di Java 21+/25 karena bebas jebakan fall-through dan diperiksa completeness oleh compiler.
- Utamakan enhanced `for` untuk membaca koleksi dan `for` klasik ketika membutuhkan indeks; selalu pasang batas aman iterasi pada `while` dan `do-while`.
- Gunakan `continue` untuk melewati elemen invalid di dalam iterasi, `break` untuk keluar dari loop saat limit terpenuhi, dan `break label:` bila perlu berhenti seketika dari loop bersarang 2D.
- Terapkan pola guard clause (early return) di awal setiap method agar logika utama tetap datar dan mudah diaudit.

---

## Referensi resmi

- [Oracle Java Documentation — Control Flow Statements](https://docs.oracle.com/javase/tutorial/java/nutsandbolts/flow.html)
- [OpenJDK — JEP 361: Switch Expressions (`->` and `yield`)](https://openjdk.org/jeps/361)
- [OpenJDK — JEP 441: Pattern Matching for `switch`](https://openjdk.org/jeps/441)
- [Oracle Java 25 API — `java.util.Locale`](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Locale.html)

---

← [02 · Variabel, tipe data & operator](../02-variabel-tipe-data-dan-operator/README.md) · [Bagian I](../README.md) · [Silabus](../../../SILABUS.md) · [04 · Method & function](../04-method-dan-function/README.md) →
