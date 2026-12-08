package com.example.belajar.collections.latihan4;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;

public final class BenchmarkLookupNasabah {
    public static void main(String[] args) {
        int n = 256;
        if (args.length > 0) {
            try {
                n = Integer.parseInt(args[0]);
            } catch (NumberFormatException ex) {
                System.err.println("Ukuran harus angka bulat.");
                System.exit(2);
            }
            if (n <= 0) {
                System.err.println("Ukuran N harus > 0.");
                System.exit(2);
            }
        }

        List<String> arrayList = new ArrayList<>(n);
        TreeMap<String, Integer> treeMap = new TreeMap<>();
        Map<String, Integer> hashMap = HashMap.newHashMap(n);

        for (int i = 1; i <= n; i++) {
            String key = String.format(Locale.of("id", "ID"), "CIF-%05d", i);
            arrayList.add(key);
            treeMap.put(key, i);
            hashMap.put(key, i);
        }

        String target = String.format(Locale.of("id", "ID"), "CIF-%05d", n);
        int langkahList = 0;
        for (String item : arrayList) {
            langkahList++;
            if (item.equals(target)) break;
        }

        int langkahTree = hitungBinaryKey(new ArrayList<>(treeMap.keySet()), target);
        int langkahHash = hashMap.containsKey(target) ? 1 : 0;

        System.out.println("N=" + n + " -> ArrayList=" + langkahList + ", TreeMap=" + langkahTree + ", HashMap=" + langkahHash);
    }

    private static int hitungBinaryKey(List<String> keys, String target) {
        int l = 0;
        int r = keys.size() - 1;
        int steps = 0;
        while (l <= r) {
            steps++;
            int mid = l + (r - l) / 2;
            int cmp = keys.get(mid).compareTo(target);
            if (cmp == 0) return steps;
            if (cmp < 0) l = mid + 1;
            else r = mid - 1;
        }
        return steps;
    }
}
