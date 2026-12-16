import java.math.BigDecimal;

public final class AtomicBalanceCheck {
    public static void ensureSufficient(BigDecimal balance, BigDecimal debitAmount) {
        if (balance.compareTo(debitAmount) < 0) {
            throw new IllegalStateException("Saldo tidak cukup, rollback transaksi.");
        }
    }
}
