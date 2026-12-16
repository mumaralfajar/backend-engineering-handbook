package com.example.belajar.arch;

import java.math.BigDecimal;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

public final class PostingPorts {
    private PostingPorts() {}

    public record WithdrawCommand(String accountNumber, BigDecimal amount) {}
    public record WithdrawOutcome(boolean success, String responseCode, BigDecimal remainingBalance) {}

    public interface LedgerAccountPort {
        BigDecimal getBalance(String accountNumber);
        void saveBalance(String accountNumber, BigDecimal newBalance);
    }

    public static final class InMemoryLedgerPort implements LedgerAccountPort {
        private final Map<String, BigDecimal> balances = new ConcurrentHashMap<>(Map.of(
                "9010000017", new BigDecimal("1000000.00")
        ));

        @Override
        public BigDecimal getBalance(String accountNumber) {
            BigDecimal bal = balances.get(accountNumber);
            if (bal == null) throw new IllegalArgumentException("Rekening tidak ditemukan");
            return bal;
        }

        @Override
        public void saveBalance(String accountNumber, BigDecimal newBalance) {
            balances.put(accountNumber, newBalance);
        }
    }

    public static final class Iso8583AtmAclAdapter {
        private final WithdrawCashUseCase useCase;

        public Iso8583AtmAclAdapter(WithdrawCashUseCase useCase) {
            this.useCase = useCase;
        }

        public WithdrawOutcome handleIso0200(String de3ProcessingCode, String de4Amount12Digits, String de102Account) {
            if (!"011000".equals(de3ProcessingCode)) {
                return new WithdrawOutcome(false, "12", BigDecimal.ZERO);
            }
            BigDecimal amount = new BigDecimal(Long.parseLong(de4Amount12Digits));
            return useCase.execute(new WithdrawCommand(de102Account, amount));
        }
    }
}
