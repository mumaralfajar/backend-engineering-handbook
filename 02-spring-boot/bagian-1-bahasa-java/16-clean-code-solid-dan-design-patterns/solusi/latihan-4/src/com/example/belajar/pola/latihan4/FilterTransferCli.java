package com.example.belajar.pola.latihan4;

import java.math.BigDecimal;

public final class FilterTransferCli {
    @FunctionalInterface
    interface Next {
        int lanjut(StringBuilder out);
    }

    @FunctionalInterface
    interface Filter {
        int proses(String token, BigDecimal nominal, StringBuilder out, Next next);
    }

    public static void main(String[] args) {
        if (args.length != 2) {
            System.err.println("Pemakaian: FilterTransferCli <token> <nominal>");
            System.exit(2);
        }

        String token = args[0];
        BigDecimal nominal;
        try {
            nominal = new BigDecimal(args[1]);
        } catch (NumberFormatException ex) {
            System.err.println("Nominal tidak valid: " + args[1]);
            System.exit(2);
            return;
        }

        Filter authFilter = (t, n, sb, next) -> {
            if (!t.startsWith("BANK-")) {
                sb.append("Token ditolak");
                return 2;
            }
            return next.lanjut(sb);
        };
        Filter limitFilter = (t, n, sb, next) -> {
            if (n.compareTo(BigDecimal.ZERO) <= 0 || n.compareTo(new BigDecimal("100000000.00")) > 0) {
                sb.append("Nominal di luar batas 1..100000000");
                return 2;
            }
            return next.lanjut(sb);
        };

        var msg = new StringBuilder();
        int code = authFilter.proses(token, nominal, msg, sb ->
                limitFilter.proses(token, nominal, sb, out -> {
                    out.append("TRANSFER_LOLOS | nominal=").append(nominal);
                    return 0;
                }));

        if (code == 0) {
            System.out.println(msg);
        } else {
            System.err.println(msg);
        }
        System.exit(code);
    }
}
