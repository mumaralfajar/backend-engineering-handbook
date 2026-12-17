import java.util.Optional;

public class ElvisNullSafetyBridge {
    static String resolveBranch(String input) {
        return Optional.ofNullable(input).map(String::trim).filter(s -> !s.isEmpty()).orElse("PUSAT");
    }

    public static void main(String[] args) {
        assert "PUSAT".equals(resolveBranch(null));
        assert "PUSAT".equals(resolveBranch("  "));
        assert "BDG".equals(resolveBranch(" BDG "));
        System.out.println("LULUS ElvisNullSafetyBridge");
    }
}
