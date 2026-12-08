package com.example.belajar.controlflow.latihan3;

public class CariDuplikatBatch {
    public static String temukanKodeDiMatriks(String[][] matriks, String targetKode) {
        if (matriks == null || targetKode == null || targetKode.isBlank()) {
            return "INPUT_TIDAK_VALID";
        }

        String targetBersih = targetKode.trim();
        String posisi = "TIDAK_DITEMUKAN";

        scanBatch:
        for (int batch = 0; batch < matriks.length; batch++) {
            if (matriks[batch] == null) {
                continue;
            }
            for (int indeks = 0; indeks < matriks[batch].length; indeks++) {
                if (targetBersih.equals(matriks[batch][indeks])) {
                    posisi = "batch=" + batch + ",indeks=" + indeks;
                    break scanBatch;
                }
            }
        }
        return posisi;
    }

    public static void main(String[] args) {
        String target = args.length > 0 ? args[0] : "TRX-DUP-09";
        String[][] dataKliring = {
                {"TRX-001", "TRX-002", "TRX-003"},
                {"TRX-004", "TRX-DUP-09", "TRX-006"},
                {"TRX-007", "TRX-DUP-09", "TRX-009"}
        };

        String hasil = temukanKodeDiMatriks(dataKliring, target);
        IO.println("Target '" + target + "' -> " + hasil);
    }
}
