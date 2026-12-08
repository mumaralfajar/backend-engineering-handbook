// File: solusi/latihan-1/RecordPatternDop.java
import java.math.BigDecimal;

public class RecordPatternDop {
    record Kurs(String mataUang, BigDecimal nilai) {}
    sealed interface Pesanan permits Tunai, Valuta {}
    record Tunai(BigDecimal jumlah) implements Pesanan {}
    record Valuta(Kurs kurs) implements Pesanan {}

    static String ringkas(Pesanan p) {
        return switch (p) {
            case Tunai(var j) -> "IDR:" + j.toPlainString();
            case Valuta(Kurs(var mu, var v)) when mu.equals("EUR") -> "EUR:" + v.toPlainString();
            case Valuta(Kurs(var mu, _)) -> "ASUAL:" + mu;
        };
    }

    public static void main(String[] args) {
        System.out.println(ringkas(new Tunai(new BigDecimal("100000.00"))) + " | "
                + ringkas(new Valuta(new Kurs("EUR", new BigDecimal("250.00")))));
    }
}
