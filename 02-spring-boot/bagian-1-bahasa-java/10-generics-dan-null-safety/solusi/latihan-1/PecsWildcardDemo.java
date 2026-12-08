// File: solusi/latihan-1/PecsWildcardDemo.java
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

public class PecsWildcardDemo {
    sealed interface Akun permits Tabungan {}
    record Tabungan(String no, BigDecimal saldo) implements Akun {}

    static BigDecimal jumlahkan(List<? extends Akun> sumber) {
        BigDecimal total = BigDecimal.ZERO;
        for (var a : sumber) {
            if (a instanceof Tabungan t) {
                total = total.add(t.saldo());
            }
        }
        return total;
    }

    static void tambahkanTabungan(List<? super Tabungan> tujuan, Tabungan item) {
        tujuan.add(item);
    }

    public static void main(String[] args) {
        List<Akun> gabungan = new ArrayList<>();
        tambahkanTabungan(gabungan, new Tabungan("T-1", new BigDecimal("250000.00")));
        tambahkanTabungan(gabungan, new Tabungan("T-2", new BigDecimal("150000.00")));
        System.out.println("PECS_TOTAL=" + jumlahkan(gabungan).toPlainString());
    }
}
