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
