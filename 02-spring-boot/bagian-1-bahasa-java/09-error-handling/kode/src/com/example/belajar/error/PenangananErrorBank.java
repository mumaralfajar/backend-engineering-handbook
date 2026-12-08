// File: src/com/example/belajar/error/PenangananErrorBank.java
package com.example.belajar.error;

import java.io.IOException;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

public final class PenangananErrorBank {
    private static final Locale ID_LOCALE = Locale.of("id", "ID");

    // 1. Checked exception: memaksa pemanggil menangani error format/IO secara eksplisit
    public static final class FormatKliringCheckedException extends Exception {
        public FormatKliringCheckedException(String pesan) {
            super(pesan);
        }
    }

    // 2. Unchecked domain exception + cause chaining
    public static final class IntegrasiKliringException extends RuntimeException {
        private final String kodeError;

        public IntegrasiKliringException(String kodeError, String pesan, Throwable cause) {
            super(pesan, cause);
            this.kodeError = kodeError;
        }

        public String getKodeError() {
            return kodeError;
        }
    }

    // 3. AutoCloseable resource untuk try-with-resources & suppressed exception demo
    static final class KanalAudit implements AutoCloseable {
        private final String nama;
        private final List<String> jejak;
        private final boolean gagalSaatTutup;

        KanalAudit(String nama, List<String> jejak, boolean gagalSaatTutup) {
            this.nama = nama;
            this.jejak = jejak;
            this.gagalSaatTutup = gagalSaatTutup;
        }

        void kirim(String data) {
            jejak.add("KIRIM:" + nama + ":" + data);
        }

        @Override
        public void close() throws IOException {
            jejak.add("CLOSE:" + nama);
            if (gagalSaatTutup) {
                throw new IOException("Gagal menutup stream audit " + nama);
            }
        }
    }

    // 4. Sealed Result pattern untuk penolakan bisnis rutin tanpa stack trace exception
    public sealed interface HasilTransfer<T> permits Berhasil, Gagal {}
    public record Berhasil<T>(T nilai) implements HasilTransfer<T> {}
    public record Gagal<T>(String kode, String alasan) implements HasilTransfer<T> {}

    static HasilTransfer<BigDecimal> prosesTransfer(BigDecimal saldo, BigDecimal nominal) {
        if (nominal == null || nominal.compareTo(BigDecimal.ZERO) <= 0) {
            return new Gagal<>("NOMINAL_INVALID", "Nominal transfer wajib > 0.");
        }
        if (saldo.compareTo(nominal) < 0) {
            return new Gagal<>("SALDO_KURANG", "Saldo tidak mencukupi.");
        }
        return new Berhasil<>(saldo.subtract(nominal));
    }

    static void parseBerkas(String raw) throws FormatKliringCheckedException {
        if (raw == null || !raw.startsWith("KLR-")) {
            throw new FormatKliringCheckedException("Header kliring wajib diawali KLR-");
        }
    }

    static void panggilGatewayRusak() {
        try {
            parseBerkas("RUSAK");
        } catch (FormatKliringCheckedException ex) {
            // Bungkus checked exception dengan cause chaining tanpa kehilangan penyebab asli
            throw new IntegrasiKliringException("KONEKSI_KLR_GAGAL", "Eksekusi batch kliring gagal", ex);
        }
    }

    static String ujiMultiCatch(String nilaiStr, int pembagi) {
        try {
            int angka = Integer.parseInt(nilaiStr);
            int hasil = 100 / pembagi;
            return String.format(ID_LOCALE, "OK=%d", angka + hasil);
        } catch (NumberFormatException | ArithmeticException ex) {
            return "TERTANGKAP_MULTI:" + ex.getClass().getSimpleName();
        }
    }

    public static void main(String[] args) {
        System.out.println("=== Bank Rekaan Nusantara — Error Handling Java ===");

        // 1. Multi-catch NumberFormatException | ArithmeticException
        System.out.println(ujiMultiCatch("bukan-angka", 2) + " | " + ujiMultiCatch("10", 0));

        // 2. Cause chaining custom unchecked exception
        try {
            panggilGatewayRusak();
        } catch (IntegrasiKliringException ex) {
            System.out.println(
                "CauseChaining kode=" + ex.getKodeError()
                    + " | cause=" + ex.getCause().getClass().getSimpleName());
        }

        // 3. try-with-resources normal cleanup + suppressed exception ketika body & close sama-sama throw
        List<String> jejakNormal = new ArrayList<>();
        try (KanalAudit k = new KanalAudit("AUDIT-1", jejakNormal, false)) {
            k.kirim("TRX-01");
        } catch (IOException ex) {
            jejakNormal.add("ERR");
        }
        System.out.println("TryWithResources urut=" + jejakNormal);

        List<String> jejakError = new ArrayList<>();
        try (KanalAudit kErr = new KanalAudit("AUDIT-2", jejakError, true)) {
            kErr.kirim("TRX-02");
            throw new IllegalStateException("Error bisnis di tengah blok try");
        } catch (IllegalStateException | IOException ex) {
            Throwable[] suppressed = ex.getSuppressed();
            System.out.println(
                "Primary=" + ex.getClass().getSimpleName()
                    + " | SuppressedCount=" + suppressed.length
                    + (suppressed.length > 0 ? " (" + suppressed[0].getClass().getSimpleName() + ")" : ""));
        }

        // 4. Sealed Result pattern + switch exhaustive
        HasilTransfer<BigDecimal> rOk = prosesTransfer(new BigDecimal("500000.00"), new BigDecimal("150000.00"));
        HasilTransfer<BigDecimal> rFail = prosesTransfer(new BigDecimal("100000.00"), new BigDecimal("250000.00"));
        System.out.println("Result OK=" + formatHasil(rOk) + " | Gagal=" + formatHasil(rFail));
    }

    private static String formatHasil(HasilTransfer<BigDecimal> h) {
        return switch (h) {
            case Berhasil<BigDecimal>(var sisa) -> "Sisa=" + sisa.toPlainString();
            case Gagal<BigDecimal>(var kode, var _) -> "Ditolak=" + kode;
        };
    }
}
