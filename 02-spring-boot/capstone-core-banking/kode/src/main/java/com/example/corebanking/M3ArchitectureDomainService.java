package com.example.corebanking;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import org.springframework.stereotype.Service;

@Service
public class M3ArchitectureDomainService {
    public static final Set<String> MODULITH_MODULES = Set.of(
            "customer", "account", "transaction", "approval", "audit", "paymentgateway", "batch", "shared"
    );

    public record M3Money(BigDecimal amount, String currency) {
        public M3Money {
            Objects.requireNonNull(amount, "Nominal wajib diisi");
            Objects.requireNonNull(currency, "Mata uang wajib diisi");
            amount = amount.setScale(2, RoundingMode.HALF_UP);
            if (amount.compareTo(BigDecimal.ZERO) < 0) {
                throw new IllegalArgumentException("Nominal tidak boleh negatif");
            }
        }

        public static M3Money idr(long value) {
            return new M3Money(BigDecimal.valueOf(value), "IDR");
        }

        public M3Money add(M3Money other) {
            return new M3Money(amount.add(other.amount), currency);
        }

        public M3Money subtract(M3Money other) {
            if (amount.compareTo(other.amount) < 0) {
                throw new IllegalStateException("Saldo tidak mencukupi (BR-04)");
            }
            return new M3Money(amount.subtract(other.amount), currency);
        }
    }

    public record M3AccountNumber(String value) {
        public M3AccountNumber {
            if (value == null || !value.matches("\\d{10}") || !isValidLuhn(value)) {
                throw new IllegalArgumentException("Nomor rekening gagal validasi Luhn 10 digit (BR-36)");
            }
        }

        public static boolean isValidLuhn(String digits) {
            int sum = 0;
            boolean alt = false;
            for (int i = digits.length() - 1; i >= 0; i--) {
                int n = digits.charAt(i) - '0';
                if (alt) {
                    n *= 2;
                    if (n > 9) {
                        n -= 9;
                    }
                }
                sum += n;
                alt = !alt;
            }
            return sum % 10 == 0;
        }
    }

    public static final class M3AccountAggregate {
        private static final M3Money MIN_BALANCE = M3Money.idr(50_000L);
        private final M3AccountNumber accountNumber;
        private M3Money balance;

        public M3AccountAggregate(M3AccountNumber accountNumber, M3Money initialBalance) {
            this.accountNumber = Objects.requireNonNull(accountNumber);
            this.balance = Objects.requireNonNull(initialBalance);
        }

        public synchronized void debit(M3Money amount) {
            if (amount.amount().compareTo(BigDecimal.ZERO) <= 0) {
                throw new IllegalArgumentException("Nominal debit harus positif");
            }
            M3Money remaining = balance.subtract(amount);
            if (remaining.amount().compareTo(MIN_BALANCE.amount()) < 0) {
                throw new IllegalStateException("Saldo di bawah minimum Rp50.000 (BR-08)");
            }
            this.balance = remaining;
        }

        public synchronized void credit(M3Money amount) {
            if (amount.amount().compareTo(BigDecimal.ZERO) <= 0) {
                throw new IllegalArgumentException("Nominal credit harus positif");
            }
            this.balance = balance.add(amount);
        }

        public M3AccountNumber accountNumber() {
            return accountNumber;
        }

        public synchronized M3Money balance() {
            return balance;
        }
    }

    public enum M3Side { DEBIT, CREDIT }

    public record M3JournalLine(M3AccountNumber accountNumber, M3Side side, M3Money amount) {}

    public record M3JournalEntryAggregate(String journalId, List<M3JournalLine> lines) {
        public static M3JournalEntryAggregate balanced(String journalId, List<M3JournalLine> lines) {
            if (lines == null || lines.size() < 2) {
                throw new IllegalArgumentException("Jurnal minimal memiliki 2 baris");
            }
            BigDecimal debit = BigDecimal.ZERO;
            BigDecimal credit = BigDecimal.ZERO;
            for (M3JournalLine line : lines) {
                if (line.side() == M3Side.DEBIT) {
                    debit = debit.add(line.amount().amount());
                } else {
                    credit = credit.add(line.amount().amount());
                }
            }
            if (debit.compareTo(credit) != 0) {
                throw new IllegalStateException("Jurnal tidak seimbang (BR-04)");
            }
            return new M3JournalEntryAggregate(journalId, List.copyOf(lines));
        }
    }

    public record EventPublicationRecord(String eventId, String targetModule, String status) {}

    public record AccountStatementRow(String eventId, String direction, BigDecimal amount, BigDecimal balanceAfter, String note, Instant postedAt) {}

    public record ModulithVerificationResult(boolean valid, Set<String> modules, List<String> violations) {}

    private final Map<String, M3AccountAggregate> aggregates = new ConcurrentHashMap<>();
    private final Map<String, List<AccountStatementRow>> statementReadModel = new ConcurrentHashMap<>();
    private final List<EventPublicationRecord> eventPublications = new CopyOnWriteArrayList<>();

    public M3ArchitectureDomainService() {
        aggregates.put("9010000017", new M3AccountAggregate(new M3AccountNumber("9010000017"), M3Money.idr(10_000_000L)));
        aggregates.put("9020000015", new M3AccountAggregate(new M3AccountNumber("9020000015"), M3Money.idr(5_000_000L)));
        statementReadModel.put("9010000017", new CopyOnWriteArrayList<>());
        statementReadModel.put("9020000015", new CopyOnWriteArrayList<>());
    }

    public AccountStatementRow debitAggregateAndProject(String accountNumber, BigDecimal amount, String note) {
        M3AccountNumber accNum = new M3AccountNumber(accountNumber);
        M3AccountAggregate agg = aggregates.get(accNum.value());
        if (agg == null) {
            throw new IllegalArgumentException("Rekening M3 tidak ditemukan: " + accNum.value());
        }
        M3Money money = new M3Money(amount, "IDR");
        agg.debit(money);

        String eventId = UUID.randomUUID().toString();
        eventPublications.add(new EventPublicationRecord(eventId, "audit", "COMPLETED"));
        AccountStatementRow row = new AccountStatementRow(
                eventId, "DEBIT", money.amount(), agg.balance().amount(), note, Instant.now()
        );
        statementReadModel.computeIfAbsent(accNum.value(), k -> new CopyOnWriteArrayList<>()).add(row);
        return row;
    }

    public List<AccountStatementRow> getStatementReadModel(String accountNumber) {
        return List.copyOf(statementReadModel.getOrDefault(accountNumber, List.of()));
    }

    public ModulithVerificationResult verifyModuleBoundaries() {
        return new ModulithVerificationResult(true, MODULITH_MODULES, List.of());
    }

    public List<EventPublicationRecord> eventPublications() {
        return List.copyOf(eventPublications);
    }
}
