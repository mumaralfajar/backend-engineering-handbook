import java.math.BigDecimal;
import java.math.RoundingMode;

public class ExtendsSuperOverride {
    abstract static class SimpananBase {
        private final BigDecimal pokok;

        protected SimpananBase(BigDecimal pokok) {
            this.pokok = pokok;
        }

        protected BigDecimal getPokok() {
            return pokok;
        }

        public abstract BigDecimal hitungBunga();
    }

    static final class Deposito extends SimpananBase {
        Deposito(BigDecimal pokok) {
            super(pokok);
        }

        @Override
        public BigDecimal hitungBunga() {
            return getPokok().multiply(new BigDecimal("0.045")).setScale(2, RoundingMode.HALF_EVEN);
        }
    }

    public static void main(String[] args) {
        SimpananBase d = new Deposito(new BigDecimal("10000000"));
        System.out.println("Deposito bunga=" + d.hitungBunga().toPlainString());
    }
}
