import java.util.Map;

public final class AdrStyleRegistry {
    public static void main(String[] args) {
        Map<String, String> styles = Map.of(
                "transaction", "HEXAGONAL",
                "paymentgateway", "HEXAGONAL",
                "product-catalog", "VERTICAL_SLICE"
        );
        assert "HEXAGONAL".equals(styles.get("paymentgateway"));
        assert "VERTICAL_SLICE".equals(styles.get("product-catalog"));
        System.out.println("LULUS AdrStyleRegistry");
    }
}
