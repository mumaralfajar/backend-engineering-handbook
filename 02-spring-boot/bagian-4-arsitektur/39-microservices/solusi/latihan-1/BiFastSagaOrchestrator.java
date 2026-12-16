import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

public class BiFastSagaOrchestrator {
    static final class AccountWallet {
        BigDecimal balance;
        BigDecimal hold = BigDecimal.ZERO;

        AccountWallet(BigDecimal initial) {
            this.balance = initial;
        }

        void reserve(BigDecimal amount) {
            balance = balance.subtract(amount);
            hold = hold.add(amount);
        }

        void confirm(BigDecimal amount) {
            hold = hold.subtract(amount);
        }

        void releaseHold(BigDecimal amount) {
            hold = hold.subtract(amount);
            balance = balance.add(amount);
        }
    }

    static List<String> runSaga(AccountWallet wallet, BigDecimal amount, boolean gatewayOk) {
        List<String> log = new ArrayList<>();
        wallet.reserve(amount);
        log.add("RESERVE_BALANCE");
        if (gatewayOk) {
            log.add("SEND_BIFAST");
            wallet.confirm(amount);
            log.add("CONFIRM_POSTING");
        } else {
            wallet.releaseHold(amount);
            log.add("RELEASE_HOLD");
        }
        return log;
    }

    public static void main(String[] args) {
        AccountWallet wallet = new AccountWallet(new BigDecimal("5000000"));
        List<String> failedSteps = runSaga(wallet, new BigDecimal("1000000"), false);
        assert failedSteps.equals(List.of("RESERVE_BALANCE", "RELEASE_HOLD"));
        assert wallet.balance.compareTo(new BigDecimal("5000000")) == 0;
        assert wallet.hold.compareTo(BigDecimal.ZERO) == 0;

        List<String> okSteps = runSaga(wallet, new BigDecimal("1000000"), true);
        assert okSteps.equals(List.of("RESERVE_BALANCE", "SEND_BIFAST", "CONFIRM_POSTING"));
        assert wallet.balance.compareTo(new BigDecimal("4000000")) == 0;
        System.out.println("LULUS: BiFastSagaOrchestrator");
    }
}
