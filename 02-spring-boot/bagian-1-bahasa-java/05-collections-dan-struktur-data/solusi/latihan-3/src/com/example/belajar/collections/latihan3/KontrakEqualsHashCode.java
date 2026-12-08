package com.example.belajar.collections.latihan3;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public final class KontrakEqualsHashCode {
    static final class KeyTanpaHashCode {
        private final String id;

        KeyTanpaHashCode(String id) {
            this.id = id;
        }

        @Override
        public boolean equals(Object obj) {
            return obj instanceof KeyTanpaHashCode other && this.id.equals(other.id);
        }
    }

    record KeySehat(String cabang, String kode) {}

    public static void main(String[] args) {
        Map<KeyTanpaHashCode, String> rusak = new HashMap<>();
        rusak.put(new KeyTanpaHashCode("A-1"), "Aktif");
        boolean bugNull = rusak.get(new KeyTanpaHashCode("A-1")) == null;

        Map<KeySehat, String> sehat = new HashMap<>();
        sehat.put(new KeySehat("JKT", "A-1"), "Aktif");
        boolean ditemukan = "Aktif".equals(sehat.get(new KeySehat("JKT", "A-1")));

        List<String> beku = List.copyOf(new ArrayList<>(List.of("IDR", "USD")));
        boolean tolak = false;
        try {
            beku.add("EUR");
        } catch (UnsupportedOperationException ex) {
            tolak = true;
        }

        System.out.println("Bug null=" + bugNull + " | Record ditemukan=" + ditemukan + " | CopyOf tolak=" + tolak);
    }
}
