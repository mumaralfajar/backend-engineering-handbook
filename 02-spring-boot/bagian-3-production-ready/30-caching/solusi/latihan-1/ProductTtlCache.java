import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.Map;

public final class ProductTtlCache {
    record Entry(String value, Instant expiresAt) {}

    private final Map<String, Entry> map = new HashMap<>();
    private final Duration ttl = Duration.ofMinutes(5);
    private Clock clock;

    public ProductTtlCache(Clock clock) {
        this.clock = clock;
    }

    public void put(String key, String value) {
        map.put(key, new Entry(value, Instant.now(clock).plus(ttl)));
    }

    public String get(String key) {
        Entry e = map.get(key);
        if (e == null || !Instant.now(clock).isBefore(e.expiresAt())) {
            map.remove(key);
            return null;
        }
        return e.value();
    }

    public static void main(String[] args) {
        Instant t0 = Instant.parse("2026-06-15T08:00:00Z");
        ProductTtlCache cache = new ProductTtlCache(Clock.fixed(t0, ZoneOffset.UTC));
        cache.put("TAB-KENARI", "limit=50000000");
        assert "limit=50000000".equals(cache.get("TAB-KENARI"));
        cache.clock = Clock.fixed(t0.plusSeconds(301), ZoneOffset.UTC);
        assert cache.get("TAB-KENARI") == null : "Entri melewati 5 menit harus kedaluwarsa";
        System.out.println("LULUS ProductTtlCache");
    }
}
