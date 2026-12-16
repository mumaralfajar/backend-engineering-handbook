import java.util.Set;

public final class CachePolicyClassifier {
    private static final Set<String> CACHEABLE_DOMAINS = Set.of("PRODUCT_PARAM", "HOLIDAY_CALENDAR");

    public static boolean isCacheAllowed(String domainType) {
        return CACHEABLE_DOMAINS.contains(domainType);
    }

    public static void main(String[] args) {
        assert isCacheAllowed("PRODUCT_PARAM");
        assert isCacheAllowed("HOLIDAY_CALENDAR");
        assert !isCacheAllowed("ACCOUNT_BALANCE") : "Saldo tidak boleh di-cache";
        assert !isCacheAllowed("ACCOUNT_HOLD") : "Hold tidak boleh di-cache";
        assert !isCacheAllowed("JOURNAL_ENTRY") : "Jurnal tidak boleh di-cache";
        System.out.println("LULUS CachePolicyClassifier");
    }
}
