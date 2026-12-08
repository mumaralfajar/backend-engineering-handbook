// File: src/com/example/belajar/modern/PolaModernBank.java
package com.example.belajar.modern;

import java.math.BigDecimal;
import java.util.List;
import java.util.Locale;

public final class PolaModernBank {

    public record Uang(BigDecimal nominal, String mataUang) {}

    // Data-Oriented Programming: data immutable + sealed interface + exhaustive switch
    public sealed interface InstruksiBayar
            permits TransferLokal, TransferValas, PembayaranTagihan {}

    public record TransferLokal(String kode, BigDecimal nominal) implements InstruksiBayar {}

    public record TransferValas(String kode, Uang uang, String negaraTujuan) implements InstruksiBayar {}

    public record PembayaranTagihan(String kode, String biller, BigDecimal nominal) implements InstruksiBayar {}

    private PolaModernBank() {}

    // 1. Pattern matching switch + nested record pattern + 'when' guard + unnamed variable '_'
    public static String evaluasiInstruksi(InstruksiBayar instruksi) {
        return switch (instruksi) {
            case TransferLokal(var kode, var nominal)
                    when nominal.compareTo(new BigDecimal("100000000.00")) >= 0 ->
                "LOKAL_RTGS:" + kode;
            case TransferLokal(var kode, _) -> "LOKAL_BIFAST:" + kode;
            case TransferValas(var kode, Uang(var nominal, var mataUang), var negara)
                    when mataUang.equals("USD") && nominal.compareTo(new BigDecimal("1000.00")) >= 0 ->
                "VALAS_PRIORITAS:" + kode + "->" + negara;
            case TransferValas(var kode, _, _) -> "VALAS_REGULER:" + kode;
            case PembayaranTagihan(var kode, var biller, _) -> "TAGIHAN:" + biller + "#" + kode;
        };
    }

    // 2. Pattern matching instanceof + unnamed variable '_' di blok catch & lambda
    public static String parseNominalAman(Object kandidat) {
        if (kandidat instanceof String teks && !teks.isBlank()) {
            try {
                BigDecimal angka = new BigDecimal(teks.trim());
                return "PARSED:" + angka.toPlainString();
            } catch (NumberFormatException _) {
                return "ANGKA_TIDAK_VALID";
            }
        }
        return "BUKAN_STRING_VALID";
    }

    public static void main(String[] args) {
        System.out.println("=== Bank Rekaan Nusantara — Pattern Matching & DOP Java 25 ===");

        // 1. Data-oriented programming: exhaustive switch + nested record pattern + '_'
        var i1 = new TransferLokal("TX-01", new BigDecimal("250000000.00"));
        var i2 = new TransferValas("VX-09", new Uang(new BigDecimal("2500.00"), "USD"), "SG");
        var i3 = new PembayaranTagihan("BL-02", "PLN", new BigDecimal("450000.00"));
        System.out.printf("DOPSwitch: %s | %s | %s%n",
                evaluasiInstruksi(i1), evaluasiInstruksi(i2), evaluasiInstruksi(i3));

        // 2. Pattern matching instanceof + catch unnamed '_' + SequencedCollection + Text block
        String hasilSalah = parseNominalAman("BUKAN_ANGKA");
        List<String> antrean = List.of("TX-01", "VX-09", "BL-02");
        String struk = """
                Bank=%s
                Pertama=%s
                Terakhir=%s""".formatted("Bank Rekaan Nusantara", antrean.getFirst(), antrean.reversed().getFirst());
        System.out.printf(Locale.ROOT, "InstanceofCatchUnderscore=%s | Sequenced=%s->%s | TextBlockLines=%d%n",
                hasilSalah, antrean.getFirst(), antrean.reversed().getFirst(), struk.split("\n").length);
    }
}
