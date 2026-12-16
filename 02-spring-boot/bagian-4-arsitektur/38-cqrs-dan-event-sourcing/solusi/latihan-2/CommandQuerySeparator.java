import java.math.BigDecimal;
import java.util.HashMap;
import java.util.Map;

public class CommandQuerySeparator {
    record DepositCommand(String accountNumber, BigDecimal amount) {}
    record BalanceQuery(String accountNumber) {}

    static final class LedgerStore {
        private final Map<String, BigDecimal> writeStore = new HashMap<>(Map.of("9010000017", new BigDecimal("2000000")));
        private final Map<String, BigDecimal> readStore = new HashMap<>(writeStore);

        void handle(DepositCommand cmd) {
            BigDecimal next = writeStore.get(cmd.accountNumber()).add(cmd.amount());
            writeStore.put(cmd.accountNumber(), next);
            readStore.put(cmd.accountNumber(), next);
        }

        BigDecimal handle(BalanceQuery query) {
            return readStore.get(query.accountNumber());
        }
    }

    public static void main(String[] args) {
        LedgerStore store = new LedgerStore();
        store.handle(new DepositCommand("9010000017", new BigDecimal("500000")));
        BigDecimal balance = store.handle(new BalanceQuery("9010000017"));
        assert balance.compareTo(new BigDecimal("2500000")) == 0;
        System.out.println("LULUS: CommandQuerySeparator");
    }
}
