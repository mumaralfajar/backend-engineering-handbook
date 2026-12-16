import java.math.BigDecimal;

public class AccountAggregateGuard {
    public record DebitPostedEvent(String accountNumber, BigDecimal amount) {
    }

    public static final class AccountAggregate {
        private static final BigDecimal DAILY_LIMIT = new BigDecimal("10000000");
        private final String accountNumber;
        private BigDecimal balance;
        private BigDecimal dailyDebited = BigDecimal.ZERO;

        public AccountAggregate(String accountNumber, BigDecimal initialBalance) {
            this.accountNumber = accountNumber;
            this.balance = initialBalance;
        }

        public DebitPostedEvent debit(BigDecimal amount) {
            if (amount.compareTo(BigDecimal.ZERO) <= 0) {
                throw new IllegalArgumentException("Nominal harus positif");
            }
            if (dailyDebited.add(amount).compareTo(DAILY_LIMIT) > 0) {
                throw new IllegalStateException("Melebihi limit harian (BR-08)");
            }
            if (balance.compareTo(amount) < 0) {
                throw new IllegalStateException("Saldo tidak mencukupi (BR-04)");
            }
            balance = balance.subtract(amount);
            dailyDebited = dailyDebited.add(amount);
            return new DebitPostedEvent(accountNumber, amount);
        }

        public BigDecimal balance() {
            return balance;
        }
    }

    public static void main(String[] args) {
        AccountAggregate acc = new AccountAggregate("9010000017", new BigDecimal("12000000"));
        DebitPostedEvent ev = acc.debit(new BigDecimal("4000000"));
        assert ev.accountNumber().equals("9010000017");
        assert acc.balance().compareTo(new BigDecimal("8000000")) == 0;

        boolean limitHit = false;
        try {
            acc.debit(new BigDecimal("6500000"));
        } catch (IllegalStateException ex) {
            limitHit = true;
        }
        assert limitHit;
        System.out.println("LULUS: AccountAggregateGuard");
    }
}
