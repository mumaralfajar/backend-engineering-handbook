import java.util.HashMap;
import java.util.Map;

public final class CacheEvictionGuard {
    private final Map<String, Long> source = new HashMap<>(Map.of("TAB-KENARI", 50_000_000L));
    private final Map<String, Long> cache = new HashMap<>();

    public long getLimit(String code) {
        return cache.computeIfAbsent(code, source::get);
    }

    public void updateLimit(String code, long newLimit) {
        source.put(code, newLimit);
        cache.remove(code);
    }

    public static void main(String[] args) {
        CacheEvictionGuard guard = new CacheEvictionGuard();
        assert guard.getLimit("TAB-KENARI") == 50_000_000L;
        guard.updateLimit("TAB-KENARI", 80_000_000L);
        assert guard.getLimit("TAB-KENARI") == 80_000_000L : "Nilai setelah evict harus terbaru";
        System.out.println("LULUS CacheEvictionGuard");
    }
}
