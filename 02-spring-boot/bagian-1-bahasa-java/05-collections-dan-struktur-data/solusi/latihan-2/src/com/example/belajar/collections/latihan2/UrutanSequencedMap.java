package com.example.belajar.collections.latihan2;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.SequencedMap;

public final class UrutanSequencedMap {
    public static void main(String[] args) {
        SequencedMap<String, BigDecimal> urutan = new LinkedHashMap<>();
        urutan.put("REG-01", new BigDecimal("1000000.00"));
        urutan.put("REG-02", new BigDecimal("2500000.00"));
        urutan.putFirst("VIP-00", new BigDecimal("15000000.00"));

        System.out.println(
            "Pertama=" + urutan.firstEntry().getKey()
                + " | Terakhir=" + urutan.lastEntry().getKey());
        System.out.println("Terbalik=" + urutan.reversed().keySet());
    }
}
