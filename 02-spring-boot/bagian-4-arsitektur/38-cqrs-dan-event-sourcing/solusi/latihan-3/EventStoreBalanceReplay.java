import java.math.BigDecimal;
import java.util.List;

public class EventStoreBalanceReplay {
    sealed interface AccountEvent permits Opened, Credited, Debited {}
    record Opened(BigDecimal initialBalance) implements AccountEvent {}
    record Credited(BigDecimal amount) implements AccountEvent {}
    record Debited(BigDecimal amount) implements AccountEvent {}

    static BigDecimal replay(List<AccountEvent> stream) {
        BigDecimal balance = BigDecimal.ZERO;
        for (AccountEvent event : stream) {
            if (event instanceof Opened o) {
                balance = o.initialBalance();
            } else if (event instanceof Credited c) {
                balance = balance.add(c.amount());
            } else if (event instanceof Debited d) {
                balance = balance.subtract(d.amount());
            }
        }
        return balance;
    }

    public static void main(String[] args) {
        BigDecimal finalBalance = replay(List.of(
                new Opened(new BigDecimal("1000000")),
                new Credited(new BigDecimal("750000")),
                new Debited(new BigDecimal("250000"))
        ));
        assert finalBalance.compareTo(new BigDecimal("1500000")) == 0;
        System.out.println("LULUS: EventStoreBalanceReplay");
    }
}
