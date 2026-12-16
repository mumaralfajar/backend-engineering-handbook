import java.util.ArrayList;
import java.util.List;

public final class ExponentialBackoffQueue {
    private final List<String> dlq = new ArrayList<>();

    public static long backoffMillis(long baseMs, int attempt) {
        return baseMs * (1L << Math.max(0, attempt));
    }

    public void process(String item, int maxAttempts, boolean alwaysFail) {
        for (int attempt = 0; attempt < maxAttempts; attempt++) {
            if (!alwaysFail) {
                return;
            }
        }
        dlq.add(item);
    }

    public static void main(String[] args) {
        assert backoffMillis(500, 0) == 500;
        assert backoffMillis(500, 1) == 1000;
        assert backoffMillis(500, 2) == 2000;
        ExponentialBackoffQueue q = new ExponentialBackoffQueue();
        q.process("ACC-9010000017", 3, true);
        assert q.dlq.size() == 1 : "Item yang selalu gagal harus masuk DLQ";
        System.out.println("LULUS ExponentialBackoffQueue");
    }
}
