import java.math.BigDecimal;

public class EodReconciliationGate {
    static String evaluate(BigDecimal subledger, BigDecimal gl) {
        return subledger.compareTo(gl) == 0 ? "COMPLETED" : "COMPLETED_WITH_EXCEPTIONS";
    }

    public static void main(String[] args) {
        assert "COMPLETED".equals(evaluate(new BigDecimal("1000.00"), new BigDecimal("1000.00")));
        assert "COMPLETED_WITH_EXCEPTIONS".equals(evaluate(new BigDecimal("1000.00"), new BigDecimal("990.00")));
        System.out.println("LULUS EodReconciliationGate");
    }
}
