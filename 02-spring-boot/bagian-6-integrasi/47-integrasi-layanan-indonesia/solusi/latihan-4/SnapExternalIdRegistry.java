import java.time.LocalDate;
import java.util.HashSet;
import java.util.Set;

public class SnapExternalIdRegistry {
    private final Set<String> seen = new HashSet<>();

    String register(String partnerId, LocalDate date, String externalId) {
        return seen.add(partnerId + ":" + date + ":" + externalId) ? "2001700" : "4091701";
    }

    public static void main(String[] args) {
        var reg = new SnapExternalIdRegistry();
        LocalDate d1 = LocalDate.of(2026, 12, 17);
        assert "2001700".equals(reg.register("p1", d1, "EXT-1"));
        assert "4091701".equals(reg.register("p1", d1, "EXT-1"));
        assert "2001700".equals(reg.register("p1", d1.plusDays(1), "EXT-1"));
        System.out.println("LULUS SnapExternalIdRegistry");
    }
}
