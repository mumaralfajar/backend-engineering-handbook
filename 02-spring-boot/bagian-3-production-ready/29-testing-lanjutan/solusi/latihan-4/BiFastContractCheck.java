import java.util.Map;
import java.util.Set;

public final class BiFastContractCheck {
    private static final Set<String> REQUIRED = Set.of("endToEndId", "sourceAccount", "targetAccount", "amount", "status");

    public static boolean matches(Map<String, Object> response) {
        for (String key : REQUIRED) {
            if (!response.containsKey(key) || response.get(key) == null) {
                return false;
            }
        }
        return response.get("amount") instanceof Number n && n.longValue() > 0;
    }

    public static void main(String[] args) {
        assert matches(Map.of(
                "endToEndId", "E2E-1",
                "sourceAccount", "9010000017",
                "targetAccount", "9020000015",
                "amount", 500_000L,
                "status", "SETTLED"
        ));
        assert !matches(Map.of("endToEndId", "E2E-1", "amount", 0L));
        System.out.println("LULUS BiFastContractCheck");
    }
}
