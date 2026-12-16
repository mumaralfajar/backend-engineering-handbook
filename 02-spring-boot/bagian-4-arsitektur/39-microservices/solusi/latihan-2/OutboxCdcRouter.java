import java.util.ArrayList;
import java.util.List;

public class OutboxCdcRouter {
    record OutboxRow(String id, String topic, String payload, boolean published) {}

    private final List<OutboxRow> outbox = new ArrayList<>();
    private final List<String> kafkaLog = new ArrayList<>();
    private boolean cdcPaused = false;

    public void append(String id, String topic, String payload) {
        outbox.add(new OutboxRow(id, topic, payload, false));
        flushIfRunning();
    }

    public void pauseCdc() {
        cdcPaused = true;
    }

    public void resumeCdc() {
        cdcPaused = false;
        flushIfRunning();
    }

    private void flushIfRunning() {
        if (cdcPaused) {
            return;
        }
        for (int i = 0; i < outbox.size(); i++) {
            OutboxRow row = outbox.get(i);
            if (!row.published()) {
                kafkaLog.add(row.topic() + ":" + row.id());
                outbox.set(i, new OutboxRow(row.id(), row.topic(), row.payload(), true));
            }
        }
    }

    public static void main(String[] args) {
        OutboxCdcRouter router = new OutboxCdcRouter();
        router.pauseCdc();
        router.append("EVT-1", "corebanking.transaction.posted.v1", "DEBIT-100K");
        router.append("EVT-2", "corebanking.transaction.posted.v1", "CREDIT-250K");
        assert router.kafkaLog.isEmpty();

        router.resumeCdc();
        assert router.kafkaLog.size() == 2;
        System.out.println("LULUS: OutboxCdcRouter");
    }
}
