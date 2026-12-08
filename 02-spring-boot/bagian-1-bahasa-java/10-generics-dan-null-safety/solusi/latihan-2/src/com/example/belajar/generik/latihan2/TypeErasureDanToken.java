package com.example.belajar.generik.latihan2;

import java.util.ArrayList;
import java.util.List;
import java.util.function.Supplier;

public final class TypeErasureDanToken {
    public static <T> T buatDenganToken(Class<T> token) throws Exception {
        return token.getDeclaredConstructor().newInstance();
    }

    public static <T> List<T> isiDaftar(Supplier<T> pabrik, int n) {
        var list = new ArrayList<T>(n);
        for (int i = 0; i < n; i++) {
            list.add(pabrik.get());
        }
        return list;
    }

    public static final class EntriKosong {
        public String label() {
            return "ENTRI_BARU";
        }
    }

    public static void main(String[] args) throws Exception {
        boolean classSama = new ArrayList<String>().getClass() == new ArrayList<Long>().getClass();
        EntriKosong e = buatDenganToken(EntriKosong.class);
        List<EntriKosong> list = isiDaftar(EntriKosong::new, 3);
        System.out.println("ErasureSama=" + classSama + " | Label=" + e.label() + " | Jumlah=" + list.size());
    }
}
