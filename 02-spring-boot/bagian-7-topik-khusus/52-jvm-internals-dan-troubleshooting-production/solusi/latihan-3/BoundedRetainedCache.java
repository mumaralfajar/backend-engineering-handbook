import java.util.LinkedHashMap;
import java.util.Map;

public class BoundedRetainedCache {
    public static void main(String[] args) {
        Map<String, String> cache = new LinkedHashMap<>(4, 0.75f, true) {
            @Override
            protected boolean removeEldestEntry(Map.Entry<String, String> eldest) {
                return size() > 2;
            }
        };
        cache.put("a", "1");
        cache.put("b", "2");
        cache.put("c", "3");
        assert cache.size() == 2 && !cache.containsKey("a");
        System.out.println("LULUS BoundedRetainedCache");
    }
}
