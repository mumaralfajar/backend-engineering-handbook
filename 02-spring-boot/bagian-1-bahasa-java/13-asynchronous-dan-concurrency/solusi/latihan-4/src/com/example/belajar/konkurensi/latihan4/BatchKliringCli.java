package com.example.belajar.konkurensi.latihan4;

import java.util.ArrayList;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

public final class BatchKliringCli {
    public static void main(String[] args) throws Exception {
        if (args.length < 1) {
            System.err.println("Pemakaian: <jumlahItem>");
            System.exit(2);
        }
        int jumlah;
        try {
            jumlah = Integer.parseInt(args[0].trim());
        } catch (NumberFormatException _) {
            System.err.println("ANGKA_INVALID");
            System.exit(2);
            return;
        }
        if (jumlah <= 0 || jumlah > 500) {
            System.err.println("JUMLAH_DILUAR_BATAS=" + jumlah);
            System.exit(2);
        }

        int sukses = 0;
        try (var exec = Executors.newVirtualThreadPerTaskExecutor()) {
            var futures = new ArrayList<Future<Integer>>(jumlah);
            for (int i = 0; i < jumlah; i++) {
                futures.add(exec.submit(() -> 1));
            }
            for (var f : futures) {
                sukses += f.get();
            }
        }
        System.out.println("KLIRING_SELESAI=" + sukses);
    }
}
