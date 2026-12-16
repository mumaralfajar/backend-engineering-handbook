import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

public class StatementReadProjector {
    sealed interface MutationEvent permits Credited, Debited {
        BigDecimal amount();
    }
    record Credited(BigDecimal amount, String note) implements MutationEvent {}
    record Debited(BigDecimal amount, String note) implements MutationEvent {}

    record StatementRow(String kind, BigDecimal amount, BigDecimal runningBalance, String note) {}

    public static List<StatementRow> project(BigDecimal openingBalance, List<MutationEvent> events) {
        BigDecimal running = openingBalance;
        List<StatementRow> rows = new ArrayList<>();
        for (MutationEvent event : events) {
            if (event instanceof Credited c) {
                running = running.add(c.amount());
                rows.add(new StatementRow("CR", c.amount(), running, c.note()));
            } else if (event instanceof Debited d) {
                running = running.subtract(d.amount());
                rows.add(new StatementRow("DB", d.amount(), running, d.note()));
            }
        }
        return rows;
    }

    public static void main(String[] args) {
        List<StatementRow> rows = project(new BigDecimal("1000000"), List.of(
                new Credited(new BigDecimal("500000"), "Gaji"),
                new Debited(new BigDecimal("200000"), "Listrik")
        ));
        assert rows.size() == 2;
        assert rows.get(0).runningBalance().compareTo(new BigDecimal("1500000")) == 0;
        assert rows.get(1).runningBalance().compareTo(new BigDecimal("1300000")) == 0;
        System.out.println("LULUS: StatementReadProjector");
    }
}
