<!-- status:draft -->
# Modul 05 · Collections & struktur data

> **Track:** Spring Boot (Java) · **Bagian I:** Bahasa dari nol (Java) · **Level:** Pemula · **Estimasi:** ±5 jam

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda diharapkan mampu:

1. Memilih antara [array](#array-primitif-dan-referensi-di-java) primitif/referensi berkapasitas tetap dengan struktur dinamis Java Collections Framework (`List`, `Set`, `Map`, `Deque`) untuk layanan **Bank Rekaan Nusantara**.
2. Membedakan implementasi utama — `ArrayList` vs `LinkedList`, `HashSet` vs `TreeSet`, `HashMap` vs `LinkedHashMap` vs `TreeMap`, serta `ArrayDeque` sebagai FIFO Queue maupun LIFO Stack.
3. Menggunakan [Sequenced collections](../../../05-lampiran/glosarium.md#sequenced-collections) (`SequencedCollection`, `SequencedSet`, `SequencedMap`) sejak Java 21 hingga Java 25 untuk mengambil elemen pertama, terakhir, serta tampilan terbalik secara seragam.
4. Menerapkan [immutable collection](../../../05-lampiran/glosarium.md#immutable-collection) (`List.of`, `Set.of`, `Map.of`, `List.copyOf`) dan menghindari jebakan mutasi live view dari `Collections.unmodifiableList`.
5. Menegakkan kontrak [equals](../../../05-lampiran/glosarium.md#equals) dan [hashCode](../../../05-lampiran/glosarium.md#hashcode) pada object kunci serta membaca kompleksitas [Big-O notation](../../../05-lampiran/glosarium.md#big-o) (`O(1)`, `O(log n)`, `O(n)`, `O(n^2)`).

---

## Konsep

Sebuah layanan Spring Boot perbankan nyaris tidak pernah bekerja pada satu rekening tunggal. Setiap permintaan kliring memvalidasi ribuan nomor rekening terhadap daftar blokir, mengumpulkan kurs valuta asing per cabang, menyortir ringkasan saldo nasabah berdasarkan rentang kode cabang, dan memproses antrean notifikasi transfer. Apabila pemilihan struktur data dilakukan sembarangan — misalnya menaruh seluruh 50.000 nomor CIF terblokir di dalam `ArrayList` lalu memanggil `.contains()` berulang di dalam loop — latensi transaksi yang seharusnya rampung dalam 2 milidetik membengkak menjadi ratusan milidetik akibat pemindaian linear yang tidak perlu.

### Analogi struktur data di operasional Bank Rekaan Nusantara

Bayangkan operasional harian di **Bank Rekaan Nusantara**:

- **Array `T[]` / `int[][]`** ibarat deretan loker deposit cabang atau papan matriks jumlah transaksi `2` kantor x `2` periode. Jumlah slotnya dikunci sejak dibuat dan diakses seketika lewat indeks angka `0..n-1`.
- **`ArrayList`** ibarat map arsip slip setor yang selalu bertambah di belakang dan muatannya diperbesar otomatis setiap kali map penuh; mengambil lembar ke-12 langsung ketemu, tetapi menyisip lembar baru di urutan paling depan memaksa seluruh lembar di belakangnya bergeser satu posisi.
- **`LinkedList`** ibarat rangkaian kartu berantai di mana tiap kartu memegang alamat kartu sebelumnya dan sesudahnya. Menarik kepala atau ekor berurutan cepat, namun mencari kartu di tengah menuntut penelusuran berantai yang boros memori dan merusak cache prosesor.
- **`HashMap` dan `HashSet`** ibarat mesin indeks elektronik berbasis rumus hash. Anda memasukkan nomor rekening atau kode mata uang sebagai key, mesin langsung melompat ke laci (bucket) bersangkutan tanpa membaca rekening nasabah lain satu per satu.
- **`LinkedHashMap` dan `TreeMap`** melampaui `HashMap` dalam hal keteraturan: `LinkedHashMap` menjaga persis urutan penyisipan nasabah, sedangkan `TreeMap` menata key selalu terurut alfabetis/numerik menggunakan pohon seimbang Red-Black tree sehingga mendukung pencarian rentang kode cabang seperti `"BDG"` hingga `"SBY"`.
- **`ArrayDeque`** ibarat ban pengumpan dokumen dua pintu: dipakai dari ujung masuk ke keluar untuk antrean kliring FIFO, atau dari ujung yang sama untuk tumpukan log undo audit LIFO tanpa beban sinkronisasi legacy `java.util.Stack`.

### Array primitif dan referensi di Java

[Array](../../../05-lampiran/glosarium.md#array) di Java bersifat tetap ukurannya begitu dialokasikan dengan `new String[3]` atau literal `{"JKT-01", "BDG-02", "SBY-03"}`. Keistimewaan penting array Java dibandingkan collection framework (`List<Integer>`, `Set<Long>`) adalah array mampu menyimpan **nilai primitif murni** (`int[]`, `long[]`, `double[]`) secara rata bersebelahan di memori tanpa overhead object header maupun proses autoboxing ke wrapper `Integer` atau `Long`.

Untuk operasi penyalinan dan pencetakan isi array, selalu gunakan helper standar di `java.util.Arrays`:

- `Arrays.copyOf(cabangAwal, 4)` untuk membuat salinan array berkapasitas lebih besar atau melakukan defensive copy ketika menerima array dari pemanggil luar.
- `Arrays.toString(arr)` untuk array 1D dan `Arrays.deepToString(matriks)` untuk array 2D. Memanggil `arr.toString()` langsung pada instance array hanya menghasilkan representasi hash identitas seperti `[Ljava.lang.String;@3f99bd52`, bukan elemen isinya.

Karena Java bersifat kovarian pada tipe array (`String[]` bisa ditugaskan ke `Object[]`), mencoba memasukkan tipe salah saat runtime ke dalam referensi `Object[]` akan melempar `ArrayStoreException`. Dalam kode aplikasi bisnis sehari-hari, jadikan `List<T>` sebagai default untuk kumpulan data dinamis dan simpan array untuk buffer I/O, array primitif numerik berkinerja tinggi, atau interop varargs.

### Collections Framework: List, Set, Map, dan Deque

Java Collections Framework (JCF) memisahkan **interface kontrak** (`List`, `Set`, `Map`, `Queue`, `Deque`) dari **implementasi struktur datanya**. Biasakan mendeklarasikan variabel maupun tipe kembalian method memakai interface, lalu baru menyebut class implementasinya saat instansiasi:

1. **`ArrayList` vs `LinkedList` (`List<E>`)**: pilih `ArrayList` dalam 99% kebutuhan daftar terurut. `ArrayList` menyimpan seluruh referensi elemen bersebelahan dalam satu array internal (`O(1)` akses indeks acak via `get(i)` dan ramah cache CPU L1/L2). Saat kapasitas penuh, array membesar `1,5x`; karena itu pre-sizing melalui `new ArrayList<>(expectedSize)` menghilangkan alokasi salinan berulang. `LinkedList` mengalokasikan objek node terpisah untuk setiap elemen (24+ byte overhead per item ditambah pointer sebelum/sesudah) sehingga lebih berat untuk garbage collector.
2. **`HashSet` vs `LinkedHashSet` vs `TreeSet` (`Set<E>`)**: `HashSet` mengandalkan `HashMap` internal untuk menjamin keunikan elemen dengan `contains` dan `add` rata-rata `O(1)` tanpa jaminan urutan. `LinkedHashSet` menambah daftar berantai tipis agar urutan penyisipan terjaga tetap deterministik dengan `O(1)`. `TreeSet` menyimpan elemen unik dalam Red-Black tree terurut (`O(log n)` per akses), sangat bermanfaat ketika membutuhkan elemen selalu tersortir atau pencarian batas seperti `ceiling`, `floor`, maupun irisan rentang `subSet`.
3. **`HashMap` vs `LinkedHashMap` vs `TreeMap` (`Map<K, V>`)**:
   - **`HashMap`**: default untuk kamus key-value rata-rata `O(1)`. Sejak Java 19 (termasuk Java 25), hindari jebakan rumus `loadFactor = 0.75` pada `new HashMap<>(100)` yang diam-diam me-resize saat elemen ke-76 masuk; gunakan factory method `HashMap.newHashMap(100)` (atau `HashSet.newHashSet(100)`) yang otomatis menghitung kapasitas bucket `ceil(100 / 0.75) = 134` agar bebas rehash.
   - **`LinkedHashMap`**: menjaga urutan penyisipan (atau urutan akses terakhir untuk mode cache LRU) sambil tetap `O(1)`.
   - **`TreeMap`**: menjaga key selalu terurut secara alami (`Comparable`) atau melalui `Comparator`, dengan biaya `O(log n)` dan fitur rentang seperti `subMap("B", true, "S", false)`.
4. **`ArrayDeque` sebagai `Queue` dan `Deque` (LIFO/FIFO)**: [Deque](../../../05-lampiran/glosarium.md#deque) adalah antrean dua ujung berbasis circular resizable array tanpa alokasi node per elemen dan tanpa mengizinkan elemen `null`. Gunakan `.offer()` + `.poll()` untuk antrean FIFO, serta `.push()` + `.pop()` untuk stack LIFO. Jangan gunakan class peninggalan JDK 1.0 `java.util.Stack` karena mewarisi `Vector` dan mengunci seluruh method dengan `synchronized` secara paksa pada setiap panggilan.

| Interface kontrak | Implementasi pilihan | Kompleksitas akses / cari | Keterurutan | Catatan produksi JDK 25 |
| :--- | :--- | :--- | :--- | :--- |
| `List<E>` | `ArrayList<E>` | Indeks `O(1)`, cari `O(n)` | Urutan sisip | Default tercepat, pre-size jika jumlah diketahui |
| `List<E>` | `LinkedList<E>` | Cari/indeks `O(n)` | Urutan sisip | Jarang unggul karena cache miss tinggi |
| `Set<E>` | `HashSet<E>` | `O(1)` rata-rata | Tidak dijamin | Pakai `HashSet.newHashSet(n)` untuk pre-sizing |
| `Set<E>` | `TreeSet<E>` | `O(log n)` | Terurut (`Comparator`) | Mendukung `subSet`, `first`, `last` |
| `Map<K, V>` | `HashMap<K, V>` | `O(1)` rata-rata | Tidak dijamin | Pakai `HashMap.newHashMap(n)`; key butuh `equals`+`hashCode` |
| `Map<K, V>` | `LinkedHashMap<K, V>` | `O(1)` rata-rata | Urutan sisip | Cocok untuk payload JSON deterministik & `SequencedMap` |
| `Map<K, V>` | `TreeMap<K, V>` | `O(log n)` | Terurut berdasarkan key | Pencarian rentang `subMap` / batas tanggal/kode |
| `Deque<E>` | `ArrayDeque<E>` | Ujung `O(1)` amortisasi | FIFO & LIFO | Selalu pilih ini dibanding `java.util.Stack` |

### Sequenced Collections sejak Java 21 hingga Java 25

Sebelum Java 21, mengambil elemen paling akhir atau membalik urutan koleksi terasa inkonsisten: di `List` harus menulis `list.get(list.size() - 1)`, di `Deque` harus memanggil `getLast()`, sementara di `LinkedHashSet` tidak ada cara bersih mengambil elemen terakhir tanpa melakukan iterasi seluruh isi himpunan dari awal!

Hierarki [Sequenced collection](../../../05-lampiran/glosarium.md#sequenced-collections) (`SequencedCollection<E>`, `SequencedSet<E>`, `SequencedMap<K, V>`) menyeragamkan seluruh collection yang memiliki urutan encounter jelas (`List`, `Deque`, `LinkedHashSet`, `TreeSet`, `LinkedHashMap`, `TreeMap`):

- **`getFirst()` / `getLast()`**: langsung mengintip elemen pertama dan terakhir secara konsisten (melempar `NoSuchElementException` jika kosong).
- **`addFirst(e)` / `addLast(e)` / `removeFirst()` / `removeLast()`**: menyisipkan dan menghapus di kedua ujung pada collection yang mendukung mutasi ujung (misalnya `LinkedHashSet` dan `Deque`; pada `TreeSet` akan melempar `UnsupportedOperationException` karena posisinya ditentukan oleh comparator).
- **`reversed()`**: mengembalikan live view berurutan terbalik tanpa menyalin ulang seluruh array atau list ke memori, sangat hemat untuk loop terbalik dengan `for (var item : daftar.reversed())`.
- **`SequencedMap`**: menyediakan `firstEntry()`, `lastEntry()`, `pollFirstEntry()`, `pollLastEntry()`, serta `putFirst(k, v)` pada `LinkedHashMap` (memindahkan atau menempatkan key langsung di posisi paling awal).

### Immutable collections: List.of, copyOf, dan jebakan unmodifiableList

Sejak Java 9 dan terus dipakai secara luas di proyek Spring Boot modern, factory method `List.of(...)`, `Set.of(...)`, dan `Map.of(...)` (serta `Map.ofEntries(...)` untuk lebih dari 10 entri) menciptakan struktur data **unmodifiable dan benar-benar terisolasi**. Berbeda dengan `Collections.unmodifiableList(sumberMutable)`, perhatikan tiga karakteristik kunci dari keluarga `.of` dan `.copyOf`:

1. **Menolak `null` secara ketat**: memanggil `List.of("IDR", null)` atau `Map.of("USD", null)` langsung gagal seketika dengan `NullPointerException`, mencegah bug null-reference menyebar ke layer bisnis.
2. **Menolak mutasi dengan `UnsupportedOperationException`**: semua method pengubah seperti `.add()`, `.remove()`, atau `.set()` melempar exception saat dipanggil.
3. **`List.copyOf(sumber)` memutus ikatan ke sumber asli**: jika Anda sekadar membungkus `Collections.unmodifiableList(listAsli)`, kode lain yang masih memegang referensi ke `listAsli` tetap dapat menambah atau menghapus elemen dan perubahan itu langsung menembus view tersebut! Sebaliknya, `List.copyOf(listAsli)` membuat salinan independen (jika `listAsli` sudah immutable hasil `List.of`, tidak ada alokasi ulang sama sekali!).

> [!IMPORTANT]
> **Di production:** Gunakan `List.copyOf(...)` dan `Map.copyOf(...)` pada constructor entity atau record DTO Spring Boot setiap kali menyimpan daftar yang diterima dari layer luar (defensive copy), serta pakai `List.of()` kosong untuk return value ketika hasil query kosong — jangan pernah mengembalikan `null` untuk tipe collection.

### Kontrak equals dan hashCode

Setiap struktur data berbasis hash di Java (`HashMap`, `HashSet`, `LinkedHashMap`) bekerja dalam dua fase ketika `map.get(kunciCari)` dipanggil:

1. Menghitung `kunciCari.hashCode()` untuk menentukan nomor bucket dalam array tabel hash secara `O(1)`.
2. Membandingkan isi object di dalam bucket sasaran memakai `kunciCari.equals(kunciTersimpan)` untuk membedakan key sesungguhnya bila kebetulan dua object berbeda jatuh ke nomor bucket yang sama (hash collision).

Jika Anda membuat class key custom lalu meng-override `equals(Object)` **tanpa** meng-override `hashCode()`, method `hashCode()` tetap memakai implementasi bawaan `Object` yang diturunkan dari alamat identitas masing-masing instance di memori. Akibatnya, dua instance `new KunciTanpaHashCode("NAS-01")` dan `new KunciTanpaHashCode("NAS-01")` memiliki `hashCode()` yang berbeda dan diarahkan ke bucket berbeda sehingga `map.get(...)` diam-diam mengembalikan `null` walaupun menurut logika `equals` keduanya identik!

Jebakan kedua yang tak kalah fatal adalah **mutable key**: apabila sebuah field yang ikut menghitung `hashCode()` diubah nilainya setelah object dimasukkan ke dalam `HashMap` atau `HashSet`, entri tersebut kini duduk di bucket lama yang nilai hash-nya tidak lagi cocok dengan kondisi baru — object seolah lenyap dari map namun tetap menyita memori selamanya (memory leak halus). Untuk key komposit, pakai Java `record` (`record KunciRekening(String kodeCabang, String nomor) {}`) yang seluruh komponennya `final` serta otomatis menghasilkan `equals`, `hashCode`, dan `toString` yang konsisten dan aman dari bug boilerplate.

> [!WARNING]
> **Jebakan:** Jangan pernah memakai tipe mutable seperti `ArrayList` atau POJO ber-setter sebagai key di `HashMap` atau elemen `HashSet`, dan jangan mengandalkan `Objects.hash(...)` di dalam inner loop jutaan iterasi karena `Objects.hash` bersifat varargs dan mengalokasikan `Object[]` sementara setiap kali dipanggil — di kode hot-path pakailah Java `record` (yang memakai `invokedynamic` ObjectMethods tanpa alokasi array varargs) atau tulislah rumus hash non-varargs.

> [!NOTE]
> **Yang baru di versi berikutnya:** Sejak Java 21–25, pola `SequencedCollection` dan `Map.Entry` bersama Java `record` memungkinkan integrasi rapi dengan `Pattern Matching` (`switch` di `SequencedMap.Entry`) serta optimasi VM seperti Compact Object Headers (JEP 519 di Java 25) yang memangkas ukuran header setiap instance node `HashMap.Node` atau elemen terbungkus di heap sehingga jejak RAM aplikasi Spring Boot berkapasitas besar turun signifikan.

---

## Praktik

Pada contoh berikut kita membangun program konsol `KoleksiBank.java` milik **Bank Rekaan Nusantara** untuk membuktikan perilaku array 1D/2D, `ArrayList` vs `LinkedList`, `TreeSet`, `TreeMap.subMap`, `ArrayDeque` (FIFO & LIFO), `SequencedSet`/`SequencedMap`, `List.of` vs `Collections.unmodifiableList`, bug `equals` tanpa `hashCode` vs Java `record`, serta penghitungan langkah Big-O secara deterministik. Semua format uang menggunakan `BigDecimal` dari `String` dan `Locale.of("id", "ID")`.

```java
// File: src/com/example/belajar/collections/KoleksiBank.java
package com.example.belajar.collections;

import java.math.BigDecimal;
import java.text.NumberFormat;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Deque;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.LinkedList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.SequencedCollection;
import java.util.SequencedMap;
import java.util.Set;
import java.util.TreeMap;
import java.util.TreeSet;

public final class KoleksiBank {
    private static final Locale ID_LOCALE = Locale.of("id", "ID");

    record KunciRekening(String kodeCabang, String nomor) {}

    // Anti-pattern key untuk demo: hanya override equals tanpa hashCode
    static final class KunciTanpaHashCode {
        private final String kode;

        KunciTanpaHashCode(String kode) {
            this.kode = kode;
        }

        @Override
        public boolean equals(Object obj) {
            return obj instanceof KunciTanpaHashCode other && this.kode.equals(other.kode);
        }
    }

    static String formatRupiah(BigDecimal nilai) {
        NumberFormat fmt = NumberFormat.getCurrencyInstance(ID_LOCALE);
        return fmt.format(nilai);
    }

    public static void main(String[] args) {
        System.out.println("=== Bank Rekaan Nusantara — Collections Framework ===");

        // 1. Array 1D & 2D serta Arrays.copyOf
        String[] cabangAwal = {"JKT-01", "BDG-02", "SBY-03"};
        String[] cabangEkspansi = Arrays.copyOf(cabangAwal, 4);
        cabangEkspansi[3] = "SMG-04";
        int[][] matriksTransaksi = {
            {120, 85},
            {95, 110}
        };
        int totalMatriks = 0;
        for (int[] baris : matriksTransaksi) {
            for (int val : baris) {
                totalMatriks += val;
            }
        }
        System.out.println("Array cabang=" + Arrays.toString(cabangEkspansi) + " | matriks=" + totalMatriks);

        // 2. ArrayList vs LinkedList, HashSet vs TreeSet, HashMap vs LinkedHashMap vs TreeMap
        List<String> antreanList = new ArrayList<>(8);
        antreanList.add("TRX-01");
        antreanList.add("TRX-02");
        LinkedList<String> logSisipan = new LinkedList<>(antreanList);
        logSisipan.addFirst("TRX-PRIORITAS");

        Set<String> setAcak = new HashSet<>(List.of("1001-03", "1001-01", "1001-02", "1001-01"));
        TreeSet<String> setUrut = new TreeSet<>(setAcak);
        System.out.println("TreeSet terurut (" + setUrut.size() + " unik): " + setUrut);

        Map<String, BigDecimal> kursPreSized = HashMap.newHashMap(4);
        kursPreSized.put("USD", new BigDecimal("16250.00"));
        kursPreSized.put("SGD", new BigDecimal("12100.00"));

        TreeMap<String, BigDecimal> saldoCabang = new TreeMap<>();
        saldoCabang.put("BDG-02", new BigDecimal("15000000.00"));
        saldoCabang.put("JKT-01", new BigDecimal("42000000.00"));
        saldoCabang.put("SBY-03", new BigDecimal("28500000.00"));
        System.out.println("TreeMap rentang B..S: " + saldoCabang.subMap("B", true, "S", false).keySet());

        // 3. ArrayDeque sebagai FIFO Queue & LIFO Stack
        Deque<String> antreanKliring = new ArrayDeque<>();
        antreanKliring.offer("KLR-101");
        antreanKliring.offer("KLR-102");
        antreanKliring.offer("KLR-103");
        String fifoPertama = antreanKliring.poll();

        Deque<String> stackAudit = new ArrayDeque<>();
        stackAudit.push("UBAH-LIMIT-1");
        stackAudit.push("UBAH-LIMIT-2");
        String lifoTerakhir = stackAudit.pop();
        System.out.println("ArrayDeque FIFO=" + fifoPertama + " | LIFO=" + lifoTerakhir);

        // 4. Sequenced Collections (Java 21+)
        SequencedCollection<String> sequencedSet = new LinkedHashSet<>(List.of("CAB-A", "CAB-B", "CAB-C"));
        SequencedMap<String, BigDecimal> sequencedMap = new LinkedHashMap<>();
        sequencedMap.put("1001", new BigDecimal("5000000.00"));
        sequencedMap.put("1002", new BigDecimal("8500000.00"));
        sequencedMap.putFirst("1000", new BigDecimal("12000000.00"));
        System.out.println(
            "SequencedSet first=" + sequencedSet.getFirst()
                + ", reversed=" + sequencedSet.reversed()
                + " | SequencedMap firstKey=" + sequencedMap.firstEntry().getKey()
                + ", lastKey=" + sequencedMap.lastEntry().getKey());

        // 5. Immutable collections (List.of / copyOf vs unmodifiableList live view)
        List<String> produkBeku = List.of("TABUNGAN-PLUS", "DEPOSITO-3B");
        boolean ditolakMutasi = false;
        try {
            produkBeku.add("GIRO");
        } catch (UnsupportedOperationException ex) {
            ditolakMutasi = true;
        }
        List<String> sumberMutable = new ArrayList<>(List.of("ITEM-A"));
        List<String> viewSaja = Collections.unmodifiableList(sumberMutable);
        List<String> salinanBeku = List.copyOf(sumberMutable);
        sumberMutable.add("ITEM-B");
        System.out.println(
            "List.of ditolakMutasi=" + ditolakMutasi
                + " | unmodifiableList ikut berubah=" + viewSaja.size()
                + " vs List.copyOf tetap=" + salinanBeku.size());

        // 6. Kontrak equals & hashCode pada key Map
        Map<KunciTanpaHashCode, String> mapRusak = new HashMap<>();
        mapRusak.put(new KunciTanpaHashCode("NAS-01"), "Rama Rekaan");
        String hasilRusak = mapRusak.get(new KunciTanpaHashCode("NAS-01"));

        Map<KunciRekening, String> mapSehat = new HashMap<>();
        mapSehat.put(new KunciRekening("JKT-01", "1001-01"), "Rama Rekaan");
        String hasilSehat = mapSehat.get(new KunciRekening("JKT-01", "1001-01"));
        System.out.println("Kontrak hashCode: tanpaHashCode=" + hasilRusak + " | record=" + hasilSehat);

        // 7. Big-O deterministik untuk 1024 rekening (target item terakhir)
        int n = 1024;
        List<String> daftar = new ArrayList<>(n);
        HashSet<String> setO1 = HashSet.newHashSet(n);
        for (int i = 1; i <= n; i++) {
            String rek = String.format(ID_LOCALE, "REK-%05d", i);
            daftar.add(rek);
            setO1.add(rek);
        }
        String target = "REK-01024";
        int langkahLinear = 0;
        for (String item : daftar) {
            langkahLinear++;
            if (item.equals(target)) break;
        }
        int langkahBinary = hitungLangkahBinary(daftar, target);
        int langkahHash = setO1.contains(target) ? 1 : 0;
        System.out.println(
            "Big-O 1024 rekening: Linear O(n)=" + langkahLinear
                + ", Binary O(log n)=" + langkahBinary
                + ", HashSet O(1)=" + langkahHash
                + " | Kurs USD=" + formatRupiah(kursPreSized.get("USD")));
    }

    private static int hitungLangkahBinary(List<String> urut, String target) {
        int kiri = 0;
        int kanan = urut.size() - 1;
        int langkah = 0;
        while (kiri <= kanan) {
            langkah++;
            int tengah = kiri + (kanan - kiri) / 2;
            int cmp = urut.get(tengah).compareTo(target);
            if (cmp == 0) return langkah;
            if (cmp < 0) kiri = tengah + 1;
            else kanan = tengah - 1;
        }
        return langkah;
    }
}
```

Jalankan pengujian otomatis dengan `pwsh -NoProfile -File .\kode\uji.ps1` (yang menggunakan `Resolve-Jdk25Bin` serta meng-compile class sementara di direktori `%TEMP%` agar repositori bebas file `.class`). Hasil output konsol program utama `KoleksiBank` adalah:

```text
=== Bank Rekaan Nusantara — Collections Framework ===
Array cabang=[JKT-01, BDG-02, SBY-03, SMG-04] | matriks=410
TreeSet terurut (3 unik): [1001-01, 1001-02, 1001-03]
TreeMap rentang B..S: [BDG-02, JKT-01]
ArrayDeque FIFO=KLR-101 | LIFO=UBAH-LIMIT-2
SequencedSet first=CAB-A, reversed=[CAB-C, CAB-B, CAB-A] | SequencedMap firstKey=1000, lastKey=1002
List.of ditolakMutasi=true | unmodifiableList ikut berubah=2 vs List.copyOf tetap=1
Kontrak hashCode: tanpaHashCode=null | record=Rama Rekaan
Big-O 1024 rekening: Linear O(n)=1024, Binary O(log n)=11, HashSet O(1)=1 | Kurs USD=Rp16.250,00
```

Tampak jelas perbedaan nyata dari dua demo kritis di atas: membungkus list yang masih bisa dimutasi memakai `Collections.unmodifiableList` ikut melompat ukurannya menjadi `2` ketika sumbernya berubah, sedangkan `List.copyOf` tetap `1`. Selain itu, `KunciTanpaHashCode` gagal ditemukan di `HashMap` (`null`), sementara `record KunciRekening` berhasil ditemukan seketika berkat implementasi otomatis `equals` dan `hashCode`.

---

## Konvensi & best practice production

1. **Deklarasikan tipe variabel dan return type memakai interface (`List`, `Set`, `Map`, `SequencedMap`) daripada concrete class (`ArrayList`, `HashMap`).** Membatasi kontrak eksternal pada interface memungkinkan Anda menukar implementasi internal — misalnya mengganti `HashMap` menjadi `TreeMap` atau `List.copyOf` — tanpa merusak pemanggil di service maupun controller Spring Boot lain.
2. **Selalu lakukan pre-sizing pada `HashMap` dan `HashSet` lewat `HashMap.newHashMap(expectedSize)` dan `HashSet.newHashSet(expectedSize)`.** Menghindari formula manual kapasitas dan load factor mencegah kesalahan klasik rehash tidak perlu ketika ukuran input sudah diketahui dari jumlah baris query database.
3. **Pakai `ArrayDeque` untuk antrean FIFO dan stack LIFO satu thread.** Jangan memakai `java.util.Stack` (terikat sinkronisasi legacy `Vector`) ataupun `LinkedList` untuk sekadar queue/stack berkapasitas kecil hingga besar.
4. **Lindungi field collection di entity atau configuration properties dengan `List.copyOf()`, `Set.copyOf()`, dan `Map.copyOf()`.** Defensive copy memastikan tidak ada kode pemanggil yang diam-diam menyelipkan elemen tambahan ke list internal setelah objek dibuat, sekaligus menjamin seluruh elemen bebas `null`.
5. **Gunakan `record` untuk key komposit pada `HashMap` dan `HashSet`.** Seluruh field komponen `record` bersifat final dan immutable; compiler otomatis men-generate `equals` dan `hashCode` sehingga risiko kunci hilang dari bucket akibat mutasi maupun kelalaian override menjadi nol.
6. **Berikan `List.of()` atau `Map.of()` untuk hasil kosong, jangan pernah mengembalikan `null` untuk collection.** Kontrak return non-null menyederhanakan controller REST maupun service aggregator tanpa harus membumbui kode dengan pengecekan defensif `if (hasil != null)`.
7. **Pilih `Collections.emptyList()` vs `List.of()` secara sadar: `List.of()` menolak `contains(null)` dengan `NullPointerException`, dan konsisten sebagai immutable modern sejak Java 9+.** Ketika memang perlu struktur thread-safe untuk konkurensi tinggi lintas thread di backend, pakai `ConcurrentHashMap` alih-alih `Collections.synchronizedMap`.

---

## Kesalahan umum (anti-pattern)

1. **Menggunakan `Arrays.asList(...)` dengan asumsi menghasilkan `ArrayList` penuh yang bisa ditambah atau immutable penuh.** `Arrays.asList` hanya mengembalikan fixed-size wrapper di atas array asalnya: memanggil `.add()` melempar `UnsupportedOperationException`, namun memanggil `.set(0, ...)` diam-diam berhasil mengubah isi array asal sekaligus mengizinkan `null`. Pilih `new ArrayList<>(List.of(...))` untuk mutable, atau `List.of(...)` untuk immutable murni.

```java
// Pseudo-code (salah — jebakan fixed-size & mutasi tersembunyi via array asal)
String[] awal = {"IDR", "USD"};
List<String> kurs = Arrays.asList(awal);
kurs.set(0, "SGD"); // Mengubah awal[0] menjadi "SGD"!
kurs.add("EUR");    // Melempar UnsupportedOperationException
```

2. **Menyimpan POJO ber-setter sebagai key di `HashMap` lalu mengubah field pembentuk hash setelah dimasukkan.** Begitu atribut berubah, hash bucket key bergeser; `map.get(obj)` maupun `map.remove(obj)` akan mengembalikan `null` walaupun objek masih tertanam di memori tabel hash.

```java
// Pseudo-code (salah — mutable key merusak lokasi bucket HashMap)
class KeyMutable {
    String kode;
    // override equals & hashCode memakai this.kode
}
KeyMutable k = new KeyMutable("KODE-1");
map.put(k, "Data");
k.kode = "KODE-2"; // Nilai hashCode berubah! Map tidak dapat menemukan k lagi.
```

3. **Memanggil `list.remove(index)` inside forward `for-each` loop (`ConcurrentModificationException`).** `ArrayList` mendeteksi perubahan `modCount` di luar iterator dan langsung menggagalkan iterasi dengan `ConcurrentModificationException`. Gunakan `list.removeIf(item -> ...)` atau `Iterator.remove()` secara eksplisit.
4. **Menganggap `Collections.unmodifiableList(sumber)` sudah cukup menjadi salinan immutable.** Seperti dibuktikan di contoh praktik di atas, pemegang referensi asli `sumber` tetap bisa mengubah isi list di balik layar. Gunakan `List.copyOf(sumber)`.
5. **Memakai `HashMap.containsKey` diikuti `HashMap.get` berulang untuk menginisialisasi counter atau list grup.** Alih-alih melakukan dua lookup hash terpisah dan memeriksa `null` manual, manfaatkan `map.merge(key, 1, Integer::sum)` atau `map.computeIfAbsent(key, _ -> new ArrayList<>()).add(item)` yang lebih ringkas, atomik pada `ConcurrentHashMap`, dan hanya satu kali menelusuri bucket.

---

## Di dunia nyata

Pada layanan rekonsiliasi transaksi harian **Bank Rekaan Nusantara**, modul pemrosesan batch menarik ribuan catatan mutasi dari tabel staging lalu mengelompokkannya per kode cabang tanpa mengeksekusi query database tambahan di dalam loop. Seluruh daftar kode cabang valid dimuat ke dalam `Set.copyOf(...)` sebagai bean singleton yang ringan dan bebas mutasi lintas thread request HTTP.

Saat agregator menjumlahkan nominal setoran setiap nasabah, key komposit `(kodeCabang, tanggalBisnis, kodeMataUang)` dimodelkan menggunakan Java `record` sehingga kontrak `equals` dan `hashCode` otomatis benar sejak awal tanpa boilerplate. Daftar pasangan ringkasan kemudian disimpan dalam `TreeMap` jika laporan CSV/PDF wajib urut menaik sesuai kode cabang, atau `LinkedHashMap` bila endpoint REST mengandalkan urutan penyisipan asal untuk serialisasi JSON yang rapi. Ketika daftar histori transaksi perlu dibaca dari transaksi paling baru tanpa menyalin ulang isi array ribuan elemen ke list baru, service cukup melakukan iterasi langsung di atas `transaksi.reversed()` dari API `SequencedCollection`.

---

## Latihan

Seluruh latihan memakai skenario layanan **Bank Rekaan Nusantara**. Kerjakan mandiri terlebih dahulu sebelum mencocokkan dengan folder `solusi/`, lalu jalankan `pwsh -NoProfile -File .\kode\uji.ps1` untuk menguji seluruh solusi menggunakan JDK 25 tanpa meninggalkan file `.class` di folder kerja.

### Latihan 1 · ArrayDeque FIFO/LIFO dan dedup terurut TreeSet

Buat file Java single-file `solusi/latihan-1/AntreanDanSetRekening.java` (dapat dijalankan langsung lewat `java AntreanDanSetRekening.java`) yang memakai `ArrayDeque` untuk mengantrekan `"NAS-01"`, `"NAS-02"`, `"NAS-03"` lalu menarik item pertama secara FIFO, melakukan `push` `"BATAL-1"` dan `"BATAL-2"` lalu `pop` LIFO, serta mengubah daftar `List.of("1001-C", "1001-A", "1001-B", "1001-A")` menjadi `HashSet` lalu `TreeSet` terurut.

- *Kriteria selesai:* Program mencetak tepat `FIFO=NAS-01 | LIFO=BATAL-2` dan `TreeSet urut=[1001-A, 1001-B, 1001-C]`.

### Latihan 2 · SequencedMap untuk antrean VIP di depan

Buat class `com.example.belajar.collections.latihan2.UrutanSequencedMap` di `solusi/latihan-2/src/.../UrutanSequencedMap.java` yang mengisi `SequencedMap<String, BigDecimal>` berbasis `LinkedHashMap` dengan `"REG-01"` (`1000000.00`), `"REG-02"` (`2500000.00`), lalu menyisipkan `"VIP-00"` (`15000000.00`) paling depan memakai `putFirst`. Cetak key pertama, key terakhir, dan hasil `reversed().keySet()`.

- *Kriteria selesai:* Output mencetak tepat `Pertama=VIP-00 | Terakhir=REG-02` dan `Terbalik=[REG-02, REG-01, VIP-00]`.

### Latihan 3 · Bukti bug equals tanpa hashCode dan List.copyOf

Buat class `com.example.belajar.collections.latihan3.KontrakEqualsHashCode` yang membuktikan kegagalan lookup pada `KeyTanpaHashCode` (mengembalikan `null`), keberhasilan lookup menggunakan `record KeySehat(String cabang, String kode)`, serta memverifikasi bahwa `List.copyOf` menolak penambahan elemen dengan `UnsupportedOperationException`.

- *Kriteria selesai:* Output menampilkan tepat `Bug null=true | Record ditemukan=true | CopyOf tolak=true`.

### Latihan 4 · Benchmark deterministik Big-O CLI (ArrayList vs TreeMap vs HashMap)

Buat class CLI `com.example.belajar.collections.latihan4.BenchmarkLookupNasabah` yang menerima argumen opsional jumlah rekening `N` (default `256`; keluar dengan exit code `2` bila bukan angka bulat atau `<= 0`). Isi `ArrayList`, `TreeMap`, dan `HashMap.newHashMap(n)` dengan kode `CIF-%05d`, lalu hitung jumlah langkah mencari item paling belakang antara scan linear `ArrayList`, binary search key `TreeMap`, dan lookup `HashMap`.

- *Kriteria selesai:* Menjalankan argumen `512` mencetak `N=512 -> ArrayList=512, TreeMap=10, HashMap=1`, dan argumen `0` berhenti dengan exit code `2`.

---

## Ringkasan

- Gunakan **array primitif** untuk data numerik fixed-size bebas autoboxing, dan **`ArrayList`** sebagai default daftar urutan di aplikasi Spring Boot.
- Pilih implementasi JCF secara tepat guna: **`HashMap` / `HashSet`** (`O(1)` dengan `HashMap.newHashMap(n)`) untuk lookup acak, **`LinkedHashMap`** saat urutan sisip penting, **`TreeMap` / `TreeSet`** (`O(log n)`) untuk key terurut serta pencarian rentang, dan **`ArrayDeque`** untuk queue FIFO maupun stack LIFO.
- Manfaatkan **`SequencedCollection` dan `SequencedMap`** sejak Java 21–25 (`getFirst`, `getLast`, `putFirst`, `reversed`) demi akses ujung dan pembacaan balik tanpa boilerplate atau salinan memori berlebih.
- Lindungi data dengan **`List.of`, `Map.of`, `List.copyOf`** (bebas `null` serta terputus dari mutasi sumber asli, berbeda dengan `Collections.unmodifiableList`).
- Jaga kontrak **`equals` dan `hashCode`** setiap kali merancang key `HashMap` / `HashSet` dengan memilih Java **`record`** yang immutable secara default.

---

## Referensi resmi

- [Java Collections Framework Overview (Oracle JDK 25 Docs)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/doc-files/coll-overview.html)
- [Sequenced Collections — JEP 431 Specification](https://openjdk.org/jeps/431)
- [Interface SequencedMap (Java SE 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/SequencedMap.html)
- [Immutable List, Set, and Map Static Factory Methods (Java SE 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/List.html#unmodifiable)
- [Object.hashCode() Contract (Java SE 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Object.html#hashCode())

---

← [04 · Method & function](../04-method-dan-function/README.md) · [Bagian I](../README.md) · [Silabus](../../../SILABUS.md) · [06 · String, tanggal-waktu, angka & uang](../06-string-tanggal-waktu-angka-dan-uang/README.md) →
