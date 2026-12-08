package com.example.belajar.uangwaktu.latihan4;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

public final class ValidasiReferensiTransferCli {
    private static final Pattern POLA_TRF = Pattern.compile("^TRF-(?<periode>\\d{6})-(?<kode>\\d{6})$");

    public static void main(String[] args) {
        String input = args.length > 0 ? args[0] : "TRF-202608-000001";
        Matcher m = POLA_TRF.matcher(input);
        if (!m.matches()) {
            System.err.println("Referensi tidak valid: " + input);
            System.exit(2);
        }
        System.out.println("SAH periode=" + m.group("periode") + " kode=" + m.group("kode"));
    }
}
