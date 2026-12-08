import java.math.BigDecimal;

public class ClassDanThisChaining {
    private final String kodeNasabah;
    private final String cabang;
    private final BigDecimal limitHarian;

    public ClassDanThisChaining(String kodeNasabah) {
        this(kodeNasabah, "JKT-01", new BigDecimal("10000000"));
    }

    public ClassDanThisChaining(String kodeNasabah, String cabang, BigDecimal limitHarian) {
        this.kodeNasabah = kodeNasabah;
        this.cabang = cabang;
        this.limitHarian = limitHarian;
    }

    public static void main(String[] args) {
        ClassDanThisChaining nas = new ClassDanThisChaining("NAS-01");
        System.out.println(nas.kodeNasabah + " cabang=" + nas.cabang + " limit=" + nas.limitHarian.toPlainString());
    }
}
