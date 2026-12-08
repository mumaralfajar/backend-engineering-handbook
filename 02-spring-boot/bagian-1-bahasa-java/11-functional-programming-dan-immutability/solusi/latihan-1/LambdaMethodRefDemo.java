// File: solusi/latihan-1/LambdaMethodRefDemo.java
import java.math.BigDecimal;
import java.util.List;
import java.util.function.Function;
import java.util.function.Predicate;

public class LambdaMethodRefDemo {
    @FunctionalInterface
    interface TransformasiSaldo {
        BigDecimal terapkan(BigDecimal nilai);
    }

    public static void main(String[] args) {
        var daftar = List.of(" 100000.00 ", "50000.00", " 250000.00");
        Function<String, String> rapikan = String::trim;
        Function<String, BigDecimal> keDecimal = BigDecimal::new;
        Predicate<BigDecimal> minimalSeratus = x -> x.compareTo(new BigDecimal("100000.00")) >= 0;
        TransformasiSaldo tambahFee = x -> x.add(new BigDecimal("2500.00"));

        BigDecimal total = daftar.stream()
                .map(rapikan.andThen(keDecimal))
                .filter(minimalSeratus)
                .map(tambahFee::terapkan)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        System.out.println("TOTAL_TRANSFORMASI=" + total.toPlainString());
    }
}
