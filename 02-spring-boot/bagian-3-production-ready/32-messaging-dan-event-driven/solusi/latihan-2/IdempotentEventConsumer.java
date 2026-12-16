import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.atomic.AtomicInteger;

public final class IdempotentEventConsumer {
    private final Set<String> processed = new HashSet<>();
    private final AtomicInteger emailsSent = new AtomicInteger();

    public void onMessage(String eventId) {
        if (processed.add(eventId)) {
            emailsSent.incrementAndGet();
        }
    }

    public static void main(String[] args) {
        IdempotentEventConsumer consumer = new IdempotentEventConsumer();
        consumer.onMessage("ev-101");
        consumer.onMessage("ev-101");
        assert consumer.emailsSent.get() == 1 : "Duplikat event tidak boleh mengirim email dua kali";
        System.out.println("LULUS IdempotentEventConsumer");
    }
}
