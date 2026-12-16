import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

public class EventPublicationRegistry {
    enum Status { PENDING, COMPLETED }

    record Publication(String eventId, String listenerId, Status status) {
    }

    private final Map<String, Publication> store = new LinkedHashMap<>();

    public void register(String eventId, String listenerId) {
        store.put(eventId + ":" + listenerId, new Publication(eventId, listenerId, Status.PENDING));
    }

    public void markCompleted(String eventId, String listenerId) {
        String key = eventId + ":" + listenerId;
        Publication current = store.get(key);
        if (current != null) {
            store.put(key, new Publication(eventId, listenerId, Status.COMPLETED));
        }
    }

    public List<Publication> incompletePublications() {
        return store.values().stream().filter(p -> p.status() == Status.PENDING).toList();
    }

    public static void main(String[] args) {
        EventPublicationRegistry registry = new EventPublicationRegistry();
        registry.register("EVT-01", "audit-listener");
        registry.register("EVT-01", "notification-listener");
        registry.markCompleted("EVT-01", "audit-listener");

        List<Publication> pending = registry.incompletePublications();
        assert pending.size() == 1;
        assert pending.getFirst().listenerId().equals("notification-listener");
        System.out.println("LULUS: EventPublicationRegistry");
    }
}
