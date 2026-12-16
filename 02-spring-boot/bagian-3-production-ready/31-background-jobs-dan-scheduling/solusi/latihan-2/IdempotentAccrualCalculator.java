import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.Map;

public final class IdempotentAccrualCalculator {
    private final Map<String, BigDecimal> accruals = new HashMap<>();

    public void accrueOnce(String accountNumber, LocalDate businessDate, BigDecimal balance) {
        String key = accountNumber + ":" + businessDate;
        accruals.computeIfAbsent(key, k ->
                balance.multiply(new BigDecimal("0.03"))
                        .divide(new BigDecimal("365"), 2, RoundingMode.HALF_UP)
        );
    }

    public BigDecimal totalAccrued() {
        return accruals.values().stream().reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    public static void main(String[] args) {
        IdempotentAccrualCalculator calc = new IdempotentAccrualCalculator();
        LocalDate d = LocalDate.of(2026, 6, 15);
        calc.accrueOnce("9010000017", d, new BigDecimal("10000000.00"));
        BigDecimal first = calc.totalAccrued();
        calc.accrueOnce("9010000017", d, new BigDecimal("10000000.00"));
        assert first.compareTo(calc.totalAccrued()) == 0 : "Eksekusi kedua pada tanggal sama tidak boleh menggandakan akrual";
        System.out.println("LULUS IdempotentAccrualCalculator");
    }
}
