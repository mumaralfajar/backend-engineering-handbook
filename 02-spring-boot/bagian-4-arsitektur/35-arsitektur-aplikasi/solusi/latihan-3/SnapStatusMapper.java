import java.util.Map;

public final class SnapStatusMapper {
    private static final Map<String, String> CODES = Map.of(
            "OK", "2001700",
            "INSUFFICIENT_FUNDS", "4031714",
            "DUPLICATE", "4091700"
    );

    public static String toSnapCode(String domainOutcome) {
        return CODES.getOrDefault(domainOutcome, "5001700");
    }

    public static void main(String[] args) {
        assert "2001700".equals(toSnapCode("OK"));
        assert "4091700".equals(toSnapCode("DUPLICATE"));
        System.out.println("LULUS SnapStatusMapper");
    }
}
