package com.example.belajar.ddd;

import com.example.belajar.ddd.BankingValueObjects.AccountNumber;
import com.example.belajar.ddd.BankingValueObjects.Money;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

public final class BankingAggregates {
    private BankingAggregates() {
    }

    public record DebitPostedEvent(String eventId, String accountNumber, BigDecimal amount, Instant occurredAt) {
    }

    public static final class AccountAggregate {
        private static final Money DAILY_DEBIT_LIMIT = Money.idr(10_000_000L);

        private final AccountNumber accountNumber;
        private Money balance;
        private Money dailyDebited;

        public AccountAggregate(AccountNumber accountNumber, Money initialBalance) {
            this.accountNumber = Objects.requireNonNull(accountNumber);
            this.balance = Objects.requireNonNull(initialBalance);
            this.dailyDebited = Money.idr(0L);
        }

        public DebitPostedEvent debit(Money amount) {
            if (amount.amount().compareTo(BigDecimal.ZERO) <= 0) {
                throw new IllegalArgumentException("Nominal debit harus lebih dari nol");
            }
            Money projectedDaily = dailyDebited.add(amount);
            if (projectedDaily.isGreaterThan(DAILY_DEBIT_LIMIT)) {
                throw new IllegalStateException("Melebihi limit debit harian Rp 10.000.000 (BR-08)");
            }
            this.balance = this.balance.subtract(amount);
            this.dailyDebited = projectedDaily;
            return new DebitPostedEvent(UUID.randomUUID().toString(), accountNumber.value(), amount.amount(), Instant.now());
        }

        public void credit(Money amount) {
            if (amount.amount().compareTo(BigDecimal.ZERO) <= 0) {
                throw new IllegalArgumentException("Nominal credit harus lebih dari nol");
            }
            this.balance = this.balance.add(amount);
        }

        public AccountNumber accountNumber() {
            return accountNumber;
        }

        public Money balance() {
            return balance;
        }

        public Money dailyDebited() {
            return dailyDebited;
        }
    }

    public enum EntrySide {
        DEBIT,
        CREDIT
    }

    public record JournalLine(AccountNumber accountNumber, EntrySide side, Money amount) {
    }

    public record JournalEntryAggregate(String journalId, List<JournalLine> lines) {
        public static JournalEntryAggregate balanced(String journalId, List<JournalLine> lines) {
            if (lines == null || lines.size() < 2) {
                throw new IllegalArgumentException("Jurnal minimal memiliki 2 baris (debit & credit)");
            }
            BigDecimal debitTotal = BigDecimal.ZERO;
            BigDecimal creditTotal = BigDecimal.ZERO;
            for (JournalLine line : lines) {
                if (line.side() == EntrySide.DEBIT) {
                    debitTotal = debitTotal.add(line.amount().amount());
                } else {
                    creditTotal = creditTotal.add(line.amount().amount());
                }
            }
            if (debitTotal.compareTo(creditTotal) != 0) {
                throw new IllegalStateException("Jurnal tidak seimbang: debit=" + debitTotal + ", credit=" + creditTotal);
            }
            return new JournalEntryAggregate(journalId, List.copyOf(lines));
        }
    }
}
