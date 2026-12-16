import java.math.BigDecimal;
import java.util.HashMap;
import java.util.Map;

public class ModuleApiFacade {
    static final class InternalAccountTable {
        private final Map<String, BigDecimal> rows = new HashMap<>(Map.of("9010000017", new BigDecimal("5000000")));

        BigDecimal read(String acc) {
            return rows.get(acc);
        }

        void write(String acc, BigDecimal balance) {
            rows.put(acc, balance);
        }
    }

    public static final class AccountPublicFacade {
        private final InternalAccountTable table = new InternalAccountTable();

        public boolean debitIfSufficient(String accountNumber, BigDecimal amount) {
            BigDecimal current = table.read(accountNumber);
            if (current == null || current.compareTo(amount) < 0) {
                return false;
            }
            table.write(accountNumber, current.subtract(amount));
            return true;
        }

        public BigDecimal checkBalance(String accountNumber) {
            return table.read(accountNumber);
        }
    }

    public static void main(String[] args) {
        AccountPublicFacade api = new AccountPublicFacade();
        assert api.debitIfSufficient("9010000017", new BigDecimal("1500000"));
        assert api.checkBalance("9010000017").compareTo(new BigDecimal("3500000")) == 0;
        assert !api.debitIfSufficient("9010000017", new BigDecimal("9000000"));
        System.out.println("LULUS: ModuleApiFacade");
    }
}
