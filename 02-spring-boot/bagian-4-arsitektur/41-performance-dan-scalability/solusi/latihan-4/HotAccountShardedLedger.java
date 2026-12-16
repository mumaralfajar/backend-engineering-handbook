import java.math.BigDecimal;
import java.util.concurrent.Executors;
import java.util.concurrent.locks.ReentrantLock;
import java.util.stream.IntStream;

public class HotAccountShardedLedger {
    private static final int SHARDS = 8;
    private final BigDecimal[] buckets = new BigDecimal[SHARDS];
    private final ReentrantLock[] locks = new ReentrantLock[SHARDS];

    public HotAccountShardedLedger() {
        for (int i = 0; i < SHARDS; i++) {
            buckets[i] = BigDecimal.ZERO;
            locks[i] = new ReentrantLock();
        }
    }

    public void credit(int key, BigDecimal amount) {
        int idx = Math.floorMod(key, SHARDS);
        locks[idx].lock();
        try {
            buckets[idx] = buckets[idx].add(amount);
        } finally {
            locks[idx].unlock();
        }
    }

    public BigDecimal total() {
        BigDecimal sum = BigDecimal.ZERO;
        for (int i = 0; i < SHARDS; i++) {
            locks[i].lock();
            try {
                sum = sum.add(buckets[i]);
            } finally {
                locks[i].unlock();
            }
        }
        return sum;
    }

    public static void main(String[] args) throws Exception {
        HotAccountShardedLedger ledger = new HotAccountShardedLedger();
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            var futures = IntStream.range(0, 30)
                    .mapToObj(i -> executor.submit(() -> ledger.credit(i, new BigDecimal("25000"))))
                    .toList();
            for (var f : futures) {
                f.get();
            }
        }
        assert ledger.total().compareTo(new BigDecimal("750000")) == 0;
        System.out.println("LULUS: HotAccountShardedLedger");
    }
}
