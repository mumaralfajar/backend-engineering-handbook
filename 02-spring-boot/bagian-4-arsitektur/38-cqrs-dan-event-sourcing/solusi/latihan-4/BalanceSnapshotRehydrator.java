import java.math.BigDecimal;
import java.util.List;

public class BalanceSnapshotRehydrator {
    record StoredEvent(long version, BigDecimal delta) {}
    record Snapshot(long version, BigDecimal balance) {}

    static BigDecimal rehydrate(Snapshot snapshot, List<StoredEvent> events) {
        BigDecimal balance = snapshot.balance();
        int replayedCount = 0;
        for (StoredEvent event : events) {
            if (event.version() > snapshot.version()) {
                balance = balance.add(event.delta());
                replayedCount++;
            }
        }
        assert replayedCount == 1 : "Hanya event setelah snapshot yang boleh diputar ulang";
        return balance;
    }

    public static void main(String[] args) {
        Snapshot snap = new Snapshot(2L, new BigDecimal("2500000"));
        List<StoredEvent> stream = List.of(
                new StoredEvent(1L, new BigDecimal("1000000")),
                new StoredEvent(2L, new BigDecimal("1500000")),
                new StoredEvent(3L, new BigDecimal("-400000"))
        );
        BigDecimal result = rehydrate(snap, stream);
        assert result.compareTo(new BigDecimal("2100000")) == 0;
        System.out.println("LULUS: BalanceSnapshotRehydrator");
    }
}
