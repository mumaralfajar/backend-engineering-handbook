<!-- status:draft -->

# Modul 04 · Method & function

**Track:** Spring Boot (Java) · **Bagian I:** Bahasa dari nol (Java) · **Level:** Pemula · **Estimasi:** ±4 jam

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Merancang method Java beserta tipe nilai kembali yang tepat (`void`, primitif, `BigDecimal`, dan record) serta memahami bagaimana setiap pemanggilan membentuk frame tersendiri di dalam JVM Call Stack.
2. Membuktikan secara empiris bahwa Java 100% **pass-by-value** (baik untuk tipe primitif maupun untuk nilai alamat referensi objek), sehingga Anda memahami perbedaan antara mengubah state objek di heap versus me-reassign variabel parameter lokal.
3. Menerapkan method overloading untuk menyediakan variasi parameter bersih tanpa duplikasi rumus bisnis, serta memanfaatkan **varargs** (`BigDecimal...`) dengan aturan posisi dan keamanan terhadap overload ambiguity.
4. Membedakan peran **`static` method** (utilitas atau factory independen) dengan **instance method** (perilaku yang bergantung pada state objek lewat `this`).
5. Membangun fungsi **rekursi** dengan base case dan pembatas kedalaman (`maxDepth`) guna mencegah `StackOverflowError`, serta mengelola variable **scope** dan **shadowing** secara aman dengan `this.field`.

---

## Konsep

Ketika arsitektur backend **Bank Rekaan Nusantara** menangani puluhan operasi berulang—mulai dari menghitung bunga harian pada berbagai basis kalender (365 hari versus 360 hari komersial), menjumlahkan setoran bertahap dari batch kasir, hingga menggabungkan cadangan kas likuiditas dari struktur wilayah, cabang KCU, sampai unit KCP pembantu—menumpuk semua pernyataan di dalam `main` membuat kode mustahil diuji per unit dan rawan duplikasi rumus.

Di dalam ekosistem Java berorientasi objek, seluruh unit logika yang dapat dipanggil ulang dikemas sebagai **method** di dalam sebuah class. Memahami mekanisme pemindahan parameter pass-by-value Java, aturan `static` vs instance, varargs, overloading, dan batas aman rekursi sangat krusial agar Anda tidak terjebak asumsi keliru yang terbawa dari bahasa seperti C++ atau Python.

### Anatomi method dan tipe kembalian (`return type`)

Setiap deklarasi method Java terdiri dari modifier visibilitas (`public`, `private`, atau package-private), modifier tambahan opsional (`static` / `final`), **return type** (`void` bila hanya menjalankan efek samping seperti mencetak slip atau memutasi saldo, atau tipe eksak seperti `BigDecimal`, `boolean`, maupun `record`), nama method berkonvensi `camelCase`, dan daftar parameter bertipe statis di dalam tanda kurung.

Dalam aplikasi finansial Spring Boot, dua konvensi pengembalian nilai berikut sangat menentukan kualitas desain method:

- **Kembalikan nilai baru ketimbang mengubah argumen tersembunyi untuk perhitungan murni:** Helper penghitung bunga `hitungBunga(...)` wajib bertipe kembali `BigDecimal` baru (karena `BigDecimal` bersifat immutable!) alih-alih menerima wadah penampung untuk dimutasi.
- **Jangan pernah membiarkan cabang method berakhir tanpa `return` bila return type bukan `void`:** Compiler `javac` langsung memblokir kompilasi apabila terdapat satu saja jalur kondisional `if`/`else` yang belum mengembalikan nilai sesuai tipe deklarasi.

### Pass-by-value: bagaimana Java memperlakukan primitif dan referensi objek

Ini adalah konsep Java paling sering disalahpahami di wawancara insinyur maupun saat men-debug sistem produksi: **Java bersifat 100% pass-by-value—Java TIDAK memiliki pass-by-reference!** Mengapa muncul kebingungan bahwa objek diteruskan secara pass-by-reference? Mari amati peta memory saat `ujiPassByValue(rekUtama, new BigDecimal("250000.00"))` dipanggil:

```mermaid
flowchart LR
    subgraph CALLER["Stack Frame main()"]
        A["rekUtama = alamat #A10"]
    end

    subgraph CALLEE["Stack Frame ujiPassByValue()"]
        B1["salinanReferensi (awal) = #A10"]
        B2["salinanReferensi (setelah new) = #B99"]
    end

    subgraph HEAP["JVM Heap"]
        H1["Objek #A10\nnomor='1001-0001-01'\nsaldo=5.250.000,00 (Berubah!)"]
        H2["Objek #B99\nnomor='REK-BARU-999'\nsaldo=99.999.999"]
    end

    A --> H1
    B1 -. disalin by-value .- H1
    B2 --> H2
```

Saat argumen masuk ke method `ujiPassByValue`, mekanisme stack Java melakukan hal yang persis sama untuk primitif maupun objek:

1. **Jika parameter primitif (`int`):** Nilai angkanya disalin utuh ke variabel lokal parameter di stack frame method baru. Mengubah parameter di dalam method sama sekali tidak memengaruhi variabel pemanggil.
2. **Jika parameter reference type (`RekeningTabungan`):** Yang disalin **by-value** ke dalam parameter `salinanReferensi` adalah **nilai alamat pointer menuju objek di heap (`#A10`)**—bukan objeknya dan bukan referensi ke variabel `rekUtama` itu sendiri!
   - Karena `salinanReferensi` memegang salinan alamat `#A10` yang menunjuk objek `RekeningTabungan` yang sama di heap, pemanggilan `salinanReferensi.setor(bonus)` benar-benar memutasi saldo di `#A10`, sehingga pemanggil melihat saldo berubah menjadi `5.250.000,00`.
   - Akan tetapi, begitu di baris berikutnya kode menulis `salinanReferensi = new RekeningTabungan("REK-BARU-999", ...)`, Anda hanya mengganti isi kotak lokal `salinanReferensi` di stack frame method agar menunjuk alamat baru `#B99`. Variabel asli `rekUtama` milik pemanggil di frame `main()` tetap menunjuk alamat `#A10`!

Itulah mengapa bahasa seperti C# menyediakan kata kunci eksplisit `ref` / `out` untuk benar-benar mengikat variabel asli pemanggil, sedangkan Java secara desain tidak mengizinkan method me-reassign variabel referensi milik pemanggil—bila Anda butuh mengembalikan dua nilai atau objek pengganti di Java, kembalikan saja lewat `return` bertipe objek/record baru!

> [!IMPORTANT]
> **Di production:** hindari memodifikasi argumen parameter koleksi (`List<T>`) atau objek entitas secara diam-diam di dalam method pembantu kecuali memang tugas utamanya adalah mutator state berdokumentasi jelas; biasakan method mengembalikan objek/record hasil baru sehingga alur transformasi data tetap mudah diprediksi.

### Method overloading dan varargs (`Type... nama`)

Java mendukung **method overloading** dengan aturan tegas: dua atau lebih method di dalam satu class (atau hierarki turunan) boleh memiliki nama persis sama asalkan daftar **jumlah atau tipe parameternya** berbeda. Contoh klasiknya di domain perbankan adalah `hitungBunga(pokok, sukuTahun, tenorHari)` yang mendelegasikan perhitungannya dengan nilai default `365` kepada overload empat parameter `hitungBunga(pokok, sukuTahun, tenorHari, basisHariTahun)`. Memanggil overload singkat ke versi paling lengkap menghindarkan duplikasi rumus dan disebut method delegation.

Berbeda dari C#, Java **tidak** memiliki fitur optional parameter (`int basis = 365`) maupun named parameter (`tenorHari: 30`)—bahkan secara historis Java Language Design sengaja menghindarinya demi menjaga binary compatibility saat file library `.jar` di-upgrade tanpa mengompilasi ulang seluruh pemanggil! Oleh karena itu, method overloading di Java menjadi teknik wajib untuk mensimulasikan parameter opsional secara aman tipe. Ketika parameter melampaui tiga atau empat buah, developer Java memakai Builder Pattern atau membungkus argumen menjadi satu objek `record` input.

Di samping overloading, Java menyediakan **varargs** (variable-length arguments) memakai tanda elipsis `...` seperti `BigDecimal... daftarNominal`. Di balik layar, compiler membungkus seluruh argumen yang dikirim menjadi sebuah array `BigDecimal[]` sehingga Anda dapat mengiterasinya dengan enhanced `for`. Dua aturan wajib varargs yang tidak boleh dilanggar:

1. **Varargs harus selalu berada di posisi parameter paling terakhir:** Menulis `(BigDecimal... nominal, String labelBatch)` langsung ditolak compiler karena `javac` tidak tahu di mana daftar argumen panjang tak tentu berakhir.
2. **Waspadai ambiguitas overload bila memadukan overload biasa dengan varargs:** Misalnya memiliki `proses(String a, int b)` bersamaan dengan `proses(String a, int... c)` atau dua method varargs bertipe tumpang tindih. Apabila pemanggilan `proses("X", 1)` cocok dengan keduanya atau menyebabkan resolusi membingungkan, perancang API sebaiknya membedakan nama method atau mewajibkan minimal satu argumen eksplisit `(String pertama, BigDecimal... sisanya)`.

Tabel panduan memilih variasi kontrak parameter di backend Java berikut meringkas pilihan praktisnya:

| Skenario desain method | Solusi idiomatik Java | Catatan penerapan di layanan bank |
|---|---|---|
| 1–2 parameter opsional bernilai bawaan tetap | Overloading + method delegation | Overload ringkas memanggil overload lengkap; rumus hanya ditulis satu kali |
| Daftar argumen dengan panjang bervariasi (`0..N`) | Varargs (`Type...`) di posisi terakhir | Cocok untuk helper penjumlahan batch atau `List.of(...)` |
| Lebih dari 4 parameter atau kombinasi kompleks | Parameter objek `record` atau Builder | Menjaga urutan parameter tetap aman dari tertukar di call site |

### `static` vs instance method

Memahami perbedaan `static` dan instance method menentukan desain class service maupun entity domain di Java:

| Dimensi perbandingan | `static` method (`public static BigDecimal bulatkan(...)`) | Instance method (`void setor(BigDecimal jumlah)`) |
|---|---|---|
| Pemilik & cara panggil | Milik **class**, dipanggil lewat `NamaClass.namaMethod(...)` | Milik **objek instance**, dipanggil lewat `rekUtama.setor(...)` |
| Akses terhadap state objek | **Tidak punya referensi `this`**; tidak bisa langsung mengakses field instance atau method non-static | **Punya referensi `this`**; dapat membaca serta mengubah field milik objek bersangkutan (`this.saldo`) |
| Kasus penggunaan terbaik | Fungsi utilitas murni, rumus matematika tanpa state, static factory method (`BigDecimal.valueOf(...)`, `List.of(...)`) | Perilaku domain yang melekat pada entitas beridentitas (`RekeningTabungan.setor`, `tarik`), atau bean Spring `@Service` |

Pada arsitektur Spring Boot nanti, hampir semua method logika bisnis di class `@Service` dan `@Repository` sebenarnya merupakan **instance method** (bukan `static`), bukan karena setiap request membuat objek service baru, melainkan karena Spring DI Container meng-inject dependency (seperti koneksi database atau konfigurasi tarif) ke dalam field instance bean tersebut sehingga unit test mudah menyuntikkan objek tiruan (mock). Sebaliknya, gunakan `static` di Java khusus untuk fungsi utilitas murni tak ber-state (`bulatkan`, `validasiFormatNik`) dan factory ringan.

### Rekursi dengan `maxDepth` guard dan variable scope (`shadowing`)

Java menyimpan ruang eksekusi setiap pemanggilan method—berikut variabel lokal dan alamat kembalinya—di dalam sebuah frame pada **JVM Call Stack** milik thread tersebut. Ketika sebuah fungsi memanggil dirinya sendiri (**rekursi**), seperti menelusuri hierarki wilayah -> KCU -> KCP bank atau menghitung bunga majemuk bertahap selama `n` bulan, tiap langkah mendorong satu frame baru ke stack sebelum akhirnya melipat kembali ke atas begitu menyentuh **base case** (`if (sisaBulan <= 0) return bulatkan(saldoSaatIni);`).

Jika base case salah ditulis (misalnya `sisaBulan` tidak berkurang menuju nol) atau hierarki cabang mengandung siklus induk-anak melingkar, ukuran Call Stack thread cepat habis (~512 KB–1 MB default di JVM x64) dan melempar **`java.lang.StackOverflowError`**. Perhatikan kata terakhirnya: `Error`, bukan `Exception`! Aplikasi backend tidak seharusnya menangkap `Error` untuk memulihkan diri—melainkan wajib **mencegahnya** sejak pintu masuk memakai guard parameter kedalaman (`if (kedalaman > maksKedalaman) throw new IllegalStateException(...);`). Untuk perhitungan finansial sederhana yang murni linier tanpa percabangan pohon seperti bunga majemuk beribu periode, iterasi `for` tetap jauh lebih hemat memori stack dibanding rekursi; simpan rekursi khusus untuk penelusuran struktur pohon hierarkis atau grafik berbatas aman.

Terakhir, perhatikan aturan **scope** dan **variable shadowing** di Java:

- Variabel yang dideklarasikan di dalam blok `{ ... }` (seperti di dalam loop `for` atau `if`) hanya terlihat di dalam blok tersebut dan musnah begitu blok ditutup.
- Java **melarang** mendeklarasikan dua variabel lokal bernama sama di scope bersarang (misalnya mendeklarasikan `int x` di luar `for` lalu menulis lagi `int x` di dalam `for`)—tidak seperti C di beberapa aturan lama.
- Namun, parameter method maupun variabel lokal **diizinkan** memiliki nama yang sama dengan **field milik class** (contohnya parameter `BigDecimal saldo` di method `hitungSimulasiDenganParameterShadow` menutupi field instance `private BigDecimal saldo`). Kondisi ini disebut **shadowing**: merujuk `saldo` tanpa awalan mengambil nilai parameter lokal, sedangkan menulis **`this.saldo`** secara eksplisit membaca field milik instance objek.

> [!WARNING]
> **Jebakan:** melupakan awalan `this.` ketika parameter constructor atau setter memiliki nama identik dengan field class (misalnya menulis `saldo = saldo;` alih-alih `this.saldo = saldo;`) membuat method hanya mengisi parameter lokal itu sendiri dan membiarkan field objek tetap `null` tanpa ada error kompilasi! Aktifkan warning IDE untuk mendeteksi self-assignment atau gunakan awalan `this.` secara konsisten.

---

## Praktik

Pada praktik ini, kita menelaah dan menjalankan `LayananMethodBank.java` yang membuktikan mekanisme pass-by-value referensi, method overloading, varargs, `static` vs instance method dengan shadowing `this.saldo`, serta rekursi berbatas aman pada skenario **Bank Rekaan Nusantara**.

### Langkah 1 · Membedah kelas `LayananMethodBank.java`

Buka berkas `kode/src/com/example/belajar/method/LayananMethodBank.java` dan pastikan isinya sama persis seperti di bawah ini:

```java
// File: src/com/example/belajar/method/LayananMethodBank.java
// Mendemonstrasikan return type, pass-by-value (primitif & copy referensi object), overloading,
// varargs, static vs instance method, rekursi berbatas maxDepth, dan variable scope di Java 25.

package com.example.belajar.method;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Locale;

public class LayananMethodBank {
    private static final Locale LOCALE_ID = Locale.of("id", "ID");

    static final class RekeningTabungan {
        private final String nomor;
        private BigDecimal saldo; // field instance

        RekeningTabungan(String nomor, BigDecimal saldo) {
            this.nomor = nomor;
            this.saldo = saldo;
        }

        // Instance method membaca & mengubah state milik objek ini (this.saldo)
        void setor(BigDecimal jumlah) {
            if (jumlah == null || jumlah.compareTo(BigDecimal.ZERO) <= 0) {
                throw new IllegalArgumentException("Setoran harus > 0.");
            }
            this.saldo = this.saldo.add(jumlah);
        }

        // Demonstrasi scope & shadowing: parameter 'saldo' menutupi field 'this.saldo'
        BigDecimal hitungSimulasiDenganParameterShadow(BigDecimal saldo) {
            // 'saldo' merujuk ke parameter lokal method, sedangkan 'this.saldo' adalah field instance!
            return this.saldo.add(saldo);
        }

        String nomor() { return this.nomor; }
        BigDecimal saldo() { return this.saldo; }
    }

    // 1. static method utilitas yang tidak bergantung pada state instance tertentu
    public static BigDecimal bulatkan(BigDecimal angka) {
        return angka.setScale(2, RoundingMode.HALF_UP);
    }

    // 2. Pembuktian pass-by-value di Java (bukan pass-by-reference):
    // Mengubah isi objek lewat salinan referensi tetap tampak di pemanggil,
    // tetapi me-reassign parameter referensi ke 'new RekeningTabungan(...)' TIDAK mengubah variabel pemanggil!
    public static void ujiPassByValue(RekeningTabungan salinanReferensi, BigDecimal bonus) {
        salinanReferensi.setor(bonus); // Mutasi state objek yang sama di heap -> terlihat di pemanggil!
        salinanReferensi = new RekeningTabungan("REK-BARU-999", new BigDecimal("99999999")); // Hanya mengubah variabel lokal
        IO.println("  Di dalam method setelah reassign -> " + salinanReferensi.nomor() + " saldo=" + salinanReferensi.saldo());
    }

    // 3. Overloading #1: bunga tahunan default 365 hari
    public static BigDecimal hitungBunga(BigDecimal pokok, BigDecimal sukuTahunanPersen, int tenorHari) {
        return hitungBunga(pokok, sukuTahunanPersen, tenorHari, 365);
    }

    // Overloading #2: menyertakan basis hari kustom (365 vs 360 komersial)
    public static BigDecimal hitungBunga(BigDecimal pokok, BigDecimal sukuTahunanPersen, int tenorHari, int basisHariTahun) {
        if (basisHariTahun <= 0) {
            throw new IllegalArgumentException("Basis hari tahun wajib > 0.");
        }
        return pokok
                .multiply(sukuTahunanPersen.divide(new BigDecimal("100"), 8, RoundingMode.HALF_UP))
                .multiply(BigDecimal.valueOf(tenorHari))
                .divide(BigDecimal.valueOf(basisHariTahun), 2, RoundingMode.HALF_UP);
    }

    // 4. Varargs (wajib berada di posisi parameter paling akhir)
    public static BigDecimal jumlahkanSetoran(String labelBatch, BigDecimal... daftarNominal) {
        BigDecimal total = BigDecimal.ZERO;
        for (BigDecimal item : daftarNominal) {
            total = total.add(item);
        }
        System.out.printf(LOCALE_ID, "Batch %-12s (%d item) -> Rp %,.2f%n", labelBatch, daftarNominal.length, total);
        return bulatkan(total);
    }

    // 5. Rekursi bunga majemuk bulanan dengan base case & maxDepth guard
    public static BigDecimal proyeksiMajemukRekursif(BigDecimal saldoSaatIni, BigDecimal rasioBulan, int sisaBulan, int kedalaman) {
        final int maksKedalaman = 60;
        if (kedalaman > maksKedalaman) {
            throw new IllegalArgumentException("Tenor proyeksi melebihi batas rekursi aman 60 bulan.");
        }
        if (sisaBulan <= 0) {
            return bulatkan(saldoSaatIni); // Base case: hentikan pemanggilan rekursif
        }
        BigDecimal saldoBerikut = saldoSaatIni.multiply(BigDecimal.ONE.add(rasioBulan));
        return proyeksiMajemukRekursif(saldoBerikut, rasioBulan, sisaBulan - 1, kedalaman + 1);
    }

    public static void main(String[] args) {
        IO.println("=== Demo Method & Function · Bank Rekaan Nusantara ===");

        var rekUtama = new RekeningTabungan("1001-0001-01", new BigDecimal("5000000.00"));
        IO.println("Sebelum ujiPassByValue -> " + rekUtama.nomor() + " saldo=" + rekUtama.saldo());
        ujiPassByValue(rekUtama, new BigDecimal("250000.00"));
        IO.println("Sesudah ujiPassByValue -> " + rekUtama.nomor() + " saldo=" + rekUtama.saldo());

        BigDecimal bunga365 = hitungBunga(new BigDecimal("10000000"), new BigDecimal("4.50"), 30);
        BigDecimal bunga360 = hitungBunga(new BigDecimal("10000000"), new BigDecimal("4.50"), 30, 360);
        System.out.printf(LOCALE_ID, "Overload bunga -> basis 365: Rp %,.2f | basis 360: Rp %,.2f%n", bunga365, bunga360);

        jumlahkanSetoran("CAB-JKT-01", new BigDecimal("1500000"), new BigDecimal("2250000"), new BigDecimal("750000"));

        BigDecimal hasilShadow = rekUtama.hitungSimulasiDenganParameterShadow(new BigDecimal("100000.00"));
        System.out.printf(LOCALE_ID, "Shadowing this.saldo + param -> Rp %,.2f%n", hasilShadow);

        BigDecimal akhir3Bulan = proyeksiMajemukRekursif(new BigDecimal("10000000.00"), new BigDecimal("0.005"), 3, 0);
        System.out.printf(LOCALE_ID, "Rekursi majemuk 3 bulan (0,5%%/bln) -> Rp %,.2f%n", akhir3Bulan);
    }
}
```

### Langkah 2 · Kompilasi ke `%TEMP%` dan pengamatan keluaran

Compile kode ke direktori `%TEMP%` lalu jalankan program utama dari folder `kode/`:

```powershell
javac -encoding UTF-8 -d $env:TEMP\java-modul-04 .\src\com\example\belajar\method\LayananMethodBank.java
java -cp $env:TEMP\java-modul-04 com.example.belajar.method.LayananMethodBank
```

Output yang tampil di terminal:

```text
=== Demo Method & Function · Bank Rekaan Nusantara ===
Sebelum ujiPassByValue -> 1001-0001-01 saldo=5000000.00
  Di dalam method setelah reassign -> REK-BARU-999 saldo=99999999
Sesudah ujiPassByValue -> 1001-0001-01 saldo=5250000.00
Overload bunga -> basis 365: Rp 36.986,30 | basis 360: Rp 37.500,00
Batch CAB-JKT-01   (3 item) -> Rp 4.500.000,00
Shadowing this.saldo + param -> Rp 5.350.000,00
Rekursi majemuk 3 bulan (0,5%/bln) -> Rp 10.150.751,25
```

Perhatikan tiga baris pertama keluaran di atas: meskipun di dalam `ujiPassByValue` parameter `salinanReferensi` diarahkan ulang ke rekening baru `REK-BARU-999`, begitu kembali ke `main()`, variabel `rekUtama` tetap memegang rekening `1001-0001-01`—sementara mutasi `setor(250000)` sebelum re-assignment benar-benar menaikkan saldo rekening tersebut menjadi `5250000.00`.

Untuk menguji sekaligus seluruh `kode/` dan keempat latihan di `solusi/` (termasuk pembuktian batas kedalaman rekursi cabang dan pemisahan `static` vs instance method pada `RekeningStaticVsInstance`), jalankan skrip uji otomatis dari folder `kode/`:

```powershell
pwsh -NoProfile -File .\uji.ps1
```

---

## Konvensi & best practice production

Pada pengembangan backend **Bank Rekaan Nusantara** dengan Java dan Spring Boot, ikuti panduan desain method berikut:

- **Pertahankan single responsibility pada setiap method:** Satu method hanya mengerjakan satu tugas kohesif yang mudah diberi nama deskriptif (`hitungBunga`, bukan `prosesDanCetakDanSimpan`).
- **Terapkan method delegation saat overloading:** Bila memiliki beberapa overload, buat overload bersignature lebih singkat memanggil overload terlengkap dengan nilai default, sehingga rumus inti hanya ditulis di satu lokasi saja.
- **Jangan pernah menggabungkan validasi dengan efek samping tak terduga di method query/kalkulasi:** Method dengan nama seperti `hitung...` atau `lihat...` harus bersih dari efek samping mengubah saldo atau menulis ke database.
- **Gunakan `this.` secara eksplisit pada constructor maupun mutator saat parameter memiliki nama sama dengan field:** Kebiasaan sederhana ini memberantas bug self-assignment saat code review.
- **Sertakan pembatas kedalaman (`maxDepth`) atau ubah menjadi loop iteratif untuk data skala besar:** JVM tidak mendukung tail-call optimization (TCO) otomatis pada bytecode Java standar; setiap tingkat rekursi benar-benar memakai satu frame di stack hingga batas `StackOverflowError` tercapai.
- **Pahami isi tiap stack frame saat debugging di IntelliJ/VS Code:** Setiap pemanggilan method di JVM menciptakan satu frame berisi local variable array (parameter termasuk `this` + variabel lokal), operand stack, serta return address. Ketika bug muncul di metode terdalam, panel Call Stack di debugger memperlihatkan tumpukan frame tersebut secara kronologis untuk menelusuri nilai parameter dari pemanggil terluar hingga titik kegagalan.
- **Pertimbangkan membalik rekursi linier menjadi iterasi `for` pada kasus non-pohon:** Ketika menghitung bunga majemuk untuk ribuan hari atau memproses antrean mutasi berurutan, iterasi biasa berjalan dalam memori konstan `O(1)` tanpa risiko menumpuk ribuan frame di call stack JVM. Simpan teknik rekursi khusus bagi struktur data bercabang banyak seperti pohon cabang organisasi atau struktur direktori.

---

## Kesalahan umum (anti-pattern)

### 1. Mengira me-reassign parameter objek di dalam method mengganti variabel pemanggil

Developer menyangka Java mendukung pass-by-reference seperti C# `ref`:

```java
// Pseudo-code (salah — re-assignment hanya mengenai variabel parameter lokal di stack!)
void tukarRekening(Rekening a, Rekening b) {
    Rekening tmp = a;
    a = b;
    b = tmp; // Setelah method berakhir, variabel milik pemanggil tetap tidak tertukar!
}
```

Karena yang diterima hanyalah salinan alamat objek, `a = b` sama sekali tidak menukar variabel di caller. Bila memang perlu mengembalikan pasangan nilai atau menukar state, kembalikan record berisi dua komponen tersebut atau bungkus dalam objek berwrapper.

### 2. Lupa aturan posisi varargs atau memicu overload ambiguity

Menulis varargs sebelum parameter biasa langsung ditolak compile oleh `javac`, sedangkan mencampur overload yang melibatkan autoboxing dengan varargs bisa memicu ambiguitas ketika argumen dikirim:

```java
// Pseudo-code (salah — varargs bukan parameter terakhir dan overload tumpang tindih!)
void catatBatch(BigDecimal... angka, String label) { } // Gagal kompilasi: varargs harus paling kanan!
void prosesNominal(int... angka) { }
void prosesNominal(Integer... angka) { } // Memanggil prosesNominal(1, 2) ambigu bagi compiler!
```

Aturan praktisnya: selalu letakkan parameter varargs (`...`) tepat di ujung paling kanan daftar parameter, dan pastikan dua versi method overload tidak memiliki jenis argumen yang saling tumpang tindih lewat autoboxing maupun pewarisan tipe.

### 3. Rekursi mendalam pada ribuan periode atau hierarki tak dibatasi

Menggunakan rekursi untuk memproses data linier ribuan baris transaksi atau mengabaikan pembatas kedalaman pada pohon organisasi bank:

```java
// Pseudo-code (salah — tanpa base case maupun maksKedalaman!)
BigDecimal agregasiTakTerbatas(UnitCabang unit) {
    BigDecimal total = unit.cadanganLokal();
    for (UnitCabang anak : unit.subUnit()) {
        total = total.add(agregasiTakTerbatas(anak)); // Memicu StackOverflowError bila ada siklus data!
    }
    return total;
}
```

Menggunakan rekursi untuk memproses data linier 50.000 baris transaksi (alih-alih loop `for`) menyebabkan Call Stack penuh dan melempar `StackOverflowError` karena Java tidak memiliki optimasi tail recursion. Gunakan loop untuk pemrosesan sekuensial dan selalu batasi rekursi dengan `maksKedalaman` pada penelusuran struktur pohon agar kesalahan konfigurasi cabang langsung tertangkap rapi oleh `IllegalStateException`.

---

## Di dunia nyata

Ketika memasuki pengembangan aplikasi **Bank Rekaan Nusantara** memakai Spring Boot di Bagian II ke depan, setiap konsep modul ini muncul berulang kali:

- **Service Bean & Instance Methods (`@Service`):** Logika transfer dan kredit dikemas dalam instance method di dalam bean Spring karena membutuhkan state dependency (`AccountRepository`, `LedgerClient`), sementara helper konversi atau pembuat DTO statis seperti `TransferResult.berhasil(...)` ditulis sebagai `static` factory method.
- **Varargs di API dan Logging Terstruktur:** API standar seperti `List.of(a, b, c)`, `String.format(...)`, maupun logger SLF4J (`log.info("Transfer {} sebesar {}", rek, nominal)`) memakai parameter varargs (`Object... arguments`) untuk menyederhanakan pemanggilan di kode aplikasi.
- **Penelusuran hierarki rekening buku besar (Chart of Accounts):** Laporan konsolidasi neraca dari sub-akun operasional menuju akun induk korporasi memadukan method rekursif terproteksi `maxDepth` atau query CTE rekursif di PostgreSQL. Pada `HierarkiCabangRekursif` (`solusi/latihan-4`), Anda dapat mengamati bagaimana struktur `UnitCabang` memakai `record` dengan varargs komponen anak (`UnitCabang... subUnit`) untuk menggabungkan total cadangan kas `Rp 235.000.000,00` lintas tiga tingkatan organisasi bank (`Wilayah Jakarta` -> `KCU` -> `KCP`), sekaligus menggagalkan struktur melampaui kedalaman `1` secara aman menggunakan `exit code 2`.
- **Pembuktian model memori di unit test:** Ketika melempar objek `Dompet` antar-layer layanan (seperti didemonstrasikan di `BuktiPassByValue` pada `solusi/latihan-2`), memahami bahwa Java hanya menyalin alamat pointer objek secara pass-by-value menyelamatkan tim dari kebingungan mengapa perubahan field objek bertahan sementara penugasan ulang parameter di dalam helper tidak berefek pada variabel pemanggil.
- **Pemisahan `static` factory / utility dan method instance pada DTO serta Controller:** Method statis seperti `LocalDate.now(...)`, `BigDecimal.valueOf(...)`, atau helper pembulatan `LayananMethodBank.bulatkan(...)` tidak membutuhkan state objek sehingga bisa dipanggil langsung tanpa instansiasi class, sedangkan method instance di bean `@Service` menjaga kejelasan dependensi saat diuji lewat mocking di JUnit. Dengan merancang signature method yang konsisten, bebas efek samping tak terduga pada fungsi kalkulasi murni, dan membatasi kedalaman rekursi di setiap pohon data eksternal, kode backend Java tetap tangguh menghadapi lonjakan trafik harian.

---

## Latihan

Kerjakan keempat latihan di bawah ini lalu uji hasil program Anda dan bandingkan terhadap solusi di folder `solusi/`.

1. **[Dasar]** Buat compact source file Java 25 (`OverloadBunga.java`) berisi dua overload `hitungBunga(BigDecimal pokok, BigDecimal persenTahun)` (default 12 bulan) dan `hitungBunga(BigDecimal pokok, BigDecimal persenTahun, int bulan)` serta method varargs `jumlahkanSetoran(BigDecimal... daftarSetoran)` menggunakan pembulatan `RoundingMode.HALF_UP`.
   - *Kriteria selesai:* `java .\OverloadBunga.java` mencetak total varargs `Rp 5.000.000,00`, bunga 12 bulan `Rp 240.000,00`, serta bunga 6 bulan `Rp 120.000,00`.
2. **[Menengah]** Buat kelas `BuktiPassByValue` di package `com.example.belajar.method.latihan2` yang mendemonstrasikan tiga efek sekaligus: primitif `int` tidak berubah setelah dimodifikasi di dalam method, mutasi field `referensi.saldo` objek di heap terbaca oleh pemanggil, namun re-assignment `referensi = new Dompet(...)` tidak mengubah variabel pemanggil.
   - *Kriteria selesai:* keluaran mencetak `Primitif sesudah dipanggil -> 50`, `Dalam method setelah reassign -> DOMPET_PALSU`, dan `Objek pemanggil -> label=DOMPET_ASLI, saldo=600000.00`.
3. **[Menengah]** Buat kelas `RekeningStaticVsInstance` di package `com.example.belajar.method.latihan3` yang memisahkan `static BigDecimal hitungBiayaAdmin(String jenisKanal)` dari method instance `boolean tarik(BigDecimal nominal, String kanal)` dengan penggunaan `this.saldo` eksplisit.
   - *Kriteria selesai:* penarikan `400000` pada saldo `1000000` (kanal `BI_FAST` biaya `2500`) berhasil menyisakan `Rp 597.500,00`, sedangkan penarikan `200000` dari saldo `200000` gagal (`false`) sehingga saldo tetap `Rp 200.000,00`.
4. **[Tantangan]** Buat kelas `HierarkiCabangRekursif` di package `com.example.belajar.method.latihan4` memakai `record UnitCabang(String kode, String nama, BigDecimal cadanganLokal, UnitCabang... subUnit)` dan method rekursif `agregasiCadanganKas(UnitCabang unit, int kedalaman, int maksKedalaman)` yang menampung argumen CLI batas kedalaman dan mengembalikan `exit code 2` bila kedalaman struktur wilayah -> KCU -> KCP melebihi batas.
   - *Kriteria selesai:* eksekusi standar mencetak total cadangan Wilayah Jakarta `Rp 235.000.000,00`, sedangkan argumen kedalaman `1` mencetak error ke `System.err` dan keluar dengan `exit code 2`.

---

## Ringkasan

- Java 100% **pass-by-value**: baik nilai primitif maupun alamat referensi objek disalin ke frame method baru; mengubah state objek di heap memengaruhi objek asli, tetapi me-reassign parameter referensi tidak mengubah variabel pemanggil.
- **Method overloading** menyimulasikan parameter opsional di Java lewat method delegation, sedangkan **varargs** (`Type...`) wajib ditaruh di posisi parameter terakhir.
- Pilih **`static` method** untuk utilitas/factory tanpa state objek, dan **instance method** untuk perilaku yang mengakses atau memutasi field lewat `this`.
- Gunakan **`this.field`** untuk mengatasi shadowing nama parameter, dan lindungi setiap algoritma **rekursi** dengan base case pasti serta batas **kedalaman maksimum (`maxDepth`)** guna mencegah `StackOverflowError`.

---

## Referensi resmi

- [Oracle Java Documentation — Defining Methods & Passing Information](https://docs.oracle.com/javase/tutorial/java/javaOO/methods.html)
- [Oracle Java Language Specification — Method Invocation & Overloading](https://docs.oracle.com/javase/specs/jls/se25/html/jls-15.html#jls-15.12)
- [Oracle Java 25 API — `java.math.BigDecimal`](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/math/BigDecimal.html)

---

← [03 · Control flow](../03-control-flow/README.md) · [Bagian I](../README.md) · [Silabus](../../../SILABUS.md) · [05 · Collections & struktur data](../05-collections-dan-struktur-data/README.md) →
