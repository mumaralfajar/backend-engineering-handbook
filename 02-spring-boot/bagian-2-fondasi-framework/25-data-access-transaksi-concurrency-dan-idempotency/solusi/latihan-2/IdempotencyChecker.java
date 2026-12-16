import java.util.Map;

public final class IdempotencyChecker {
    public static String evaluate(Map<String, String> store, String key, String hash) {
        String existing = store.get(key);
        if (existing == null) {
            store.put(key, hash);
            return "NEW";
        }
        return existing.equals(hash) ? "REPLAY" : "CONFLICT";
    }
}
