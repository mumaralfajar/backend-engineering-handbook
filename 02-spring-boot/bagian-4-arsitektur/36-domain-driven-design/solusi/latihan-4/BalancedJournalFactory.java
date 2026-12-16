import java.math.BigDecimal;
import java.util.List;

public class BalancedJournalFactory {
    enum Side { DEBIT, CREDIT }

    record Line(String accountNumber, Side side, BigDecimal amount) {
    }

    record JournalEntry(String journalId, List<Line> lines) {
        static JournalEntry balanced(String journalId, List<Line> lines) {
            if (lines == null || lines.size() < 2) {
                throw new IllegalArgumentException("Minimal 2 baris jurnal");
            }
            BigDecimal debit = BigDecimal.ZERO;
            BigDecimal credit = BigDecimal.ZERO;
            for (Line line : lines) {
                if (line.side() == Side.DEBIT) {
                    debit = debit.add(line.amount());
                } else {
                    credit = credit.add(line.amount());
                }
            }
            if (debit.compareTo(credit) != 0) {
                throw new IllegalStateException("Debit dan credit tidak seimbang");
            }
            return new JournalEntry(journalId, List.copyOf(lines));
        }
    }

    public static void main(String[] args) {
        JournalEntry ok = JournalEntry.balanced("JRN-1", List.of(
                new Line("9010000017", Side.DEBIT, new BigDecimal("500000")),
                new Line("9020000015", Side.CREDIT, new BigDecimal("500000"))
        ));
        assert ok.lines().size() == 2;

        boolean unbalancedThrown = false;
        try {
            JournalEntry.balanced("JRN-2", List.of(
                    new Line("9010000017", Side.DEBIT, new BigDecimal("500000")),
                    new Line("9020000015", Side.CREDIT, new BigDecimal("400000"))
            ));
        } catch (IllegalStateException ex) {
            unbalancedThrown = true;
        }
        assert unbalancedThrown;
        System.out.println("LULUS: BalancedJournalFactory");
    }
}
