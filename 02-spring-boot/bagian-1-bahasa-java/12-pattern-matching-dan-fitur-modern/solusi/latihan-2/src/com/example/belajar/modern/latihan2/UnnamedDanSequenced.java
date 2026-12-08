package com.example.belajar.modern.latihan2;

import java.util.List;

public final class UnnamedDanSequenced {
    record EntriLog(String waktu, String pesan) {}

    public static void main(String[] args) {
        var daftar = List.of(new EntriLog("08:00", "BUKA"), new EntriLog("17:00", "TUTUP"));
        int valid = 0;
        for (var e : daftar) {
            if (e instanceof EntriLog(_, var pesan)) {
                if (!pesan.isBlank()) valid++;
            }
        }
        String nomorStatus = "ABC";
        String hasilCatch;
        try {
            hasilCatch = String.valueOf(Integer.parseInt(nomorStatus));
        } catch (NumberFormatException _) {
            hasilCatch = "SALAH_FORMAT";
        }
        System.out.println("Valid=" + valid + " | Akhir=" + daftar.reversed().getFirst().pesan() + " | Catch=" + hasilCatch);
    }
}
