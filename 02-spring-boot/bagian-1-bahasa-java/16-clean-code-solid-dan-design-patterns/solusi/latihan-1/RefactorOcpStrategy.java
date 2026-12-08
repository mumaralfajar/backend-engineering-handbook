import java.math.BigDecimal;
import java.math.RoundingMode;

public final class RefactorOcpStrategy {
    interface StrategiTarif {
        String nama();
        BigDecimal biaya(BigDecimal nominal);
    }

    static BigDecimal hitungTotal(BigDecimal nominal, StrategiTarif strategi) {
        return nominal.add(strategi.biaya(nominal)).setScale(2, RoundingMode.HALF_UP);
    }

    public static void main(String[] args) {
        StrategiTarif s = args.length > 0 && args[0].equals("SKN")
                ? new StrategiTarif() {
                    public String nama() { return "SKN"; }
                    public BigDecimal biaya(BigDecimal n) { return new BigDecimal("2900.00"); }
                }
                : new StrategiTarif() {
                    public String nama() { return "BIFAST"; }
                    public BigDecimal biaya(BigDecimal n) { return new BigDecimal("2500.00"); }
                };
        System.out.println("JAVA_STRATEGY_OK | " + s.nama() + "=" + hitungTotal(new BigDecimal("100000.00"), s));
    }
}
