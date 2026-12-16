import java.util.HashSet;
import java.util.Set;

public final class NotificationDeduplicator {
    private final Set<String> sentKeys = new HashSet<>();

    public boolean sendOnce(String notificationKey) {
        return sentKeys.add(notificationKey);
    }

    public static void main(String[] args) {
        NotificationDeduplicator d = new NotificationDeduplicator();
        assert d.sendOnce("ESTMT:2026-06:9010000017");
        assert !d.sendOnce("ESTMT:2026-06:9010000017") : "Notifikasi duplikat tidak boleh terkirim ulang";
        System.out.println("LULUS NotificationDeduplicator");
    }
}
