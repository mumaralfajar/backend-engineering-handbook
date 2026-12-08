package com.example.belajar.generik.latihan4;

import java.util.Map;
import java.util.Optional;

public final class CariNasabahCli {
    private static final Map<String, String> DATA = Map.of(
            "NSB-100", "Siti Rahma",
            "NSB-200", "Hendro Kusumo"
    );

    public static Optional<String> cari(String kode) {
        if (kode == null || kode.isBlank()) {
            return Optional.empty();
        }
        return Optional.ofNullable(DATA.get(kode.trim()));
    }

    public static void main(String[] args) {
        if (args.length < 1) {
            System.err.println("Pemakaian: <kodeNasabah>");
            System.exit(2);
        }
        Optional<String> hasil = cari(args[0]);
        if (hasil.isPresent()) {
            System.out.println("NASABAH_OK=" + hasil.get());
        } else {
            System.err.println("TIDAK_DITEMUKAN=" + args[0]);
            System.exit(2);
        }
    }
}
